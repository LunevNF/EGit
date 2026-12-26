use crate::i18n::Label as L;
use egit_core as git;
use serde_json::{json, Value};

/// Capture the checked tips and checkout before any user interaction.
pub(super) struct MergePlan {
    branch: String,
    base: String,
    head: String,
    pub fast_forward: bool,
}
impl MergePlan {
    pub fn from_report(data: &Value, branch: &str) -> Option<Self> {
        Some(Self {
            branch: branch.into(),
            base: data["base"].as_str()?.into(),
            head: data["head"].as_str()?.into(),
            fast_forward: data["clean"] == true
                && data["files"].as_array()?.is_empty()
                && data["fast_forward"] == true,
        })
    }

    pub fn apply(plan: Option<Self>, path: &str) -> Result<String, String> {
        let plan = plan.ok_or_else(|| L::MissingReport.to_string())?;
        if git::status(path)?.branch != plan.branch {
            return Err(L::Mismatch.to_string());
        }
        let op = if plan.fast_forward {
            "merge-ff"
        } else {
            "merge-checked"
        };
        git::history_action(path, op, &plan.head, &plan.base)
    }
}

fn target(rows: &str, number: &str, sha: &str) -> Result<(String, String), String> {
    let rows: Vec<Value> = serde_json::from_str(rows).map_err(|_| L::NoPrs.get())?;
    let number = number.parse::<u64>().map_err(|_| L::CheckNumber.get())?;
    let row = rows
        .iter()
        .find(|r| r["number"].as_u64() == Some(number))
        .ok_or(L::MissingPr.get())?;
    if row["sha"] != sha {
        return Err(L::HeadChanged.get().into());
    }
    let base = row["to"].as_str().ok_or(L::NoTarget.get())?;
    let head = row["from"].as_str().ok_or(L::NoSource.get())?;
    Ok((base.into(), head.into()))
}

pub(super) fn predict(
    path: &str,
    host: bool,
    op: &str,
    fields: &[String; 5],
) -> Result<String, String> {
    if path.is_empty() {
        return Err(L::OpenLocal.get().into());
    }
    let [first, second, title, base, head] = fields;
    let remote_target;
    let local;
    let (base, head) = match (host, op) {
        (false, "merge") => {
            local = format!("refs/heads/{first}");
            ("HEAD", local.as_str())
        }
        (false, "merge-preview") => (first.as_str(), second.as_str()),
        (true, "create") => (base.as_str(), head.as_str()),
        (true, "merge") => {
            let rows = git::hosting(first, second, "reviews", "", "", "")?;
            remote_target = target(&rows, base, title)?;
            (remote_target.0.as_str(), remote_target.1.as_str())
        }
        _ => return Err(L::UnknownCheck.get().into()),
    };
    let request = json!({"base":base,"head":head,"remote":host});
    let report = git::action(path, "merge-preview", &request.to_string())?;
    if host && op == "merge" {
        let value: Value = serde_json::from_str(&report).map_err(|_| L::GitResponse.get())?;
        if value["head"] != title.as_str() {
            return Err(L::Mismatch.get().into());
        }
    }
    Ok(report)
}

pub(super) fn describe(result: Result<String, String>, host: bool) -> Result<String, String> {
    let source = if host {
        L::Snapshot.get()
    } else {
        L::DryRun.get()
    };
    let parsed = result.and_then(|data| {
        let report: Value = serde_json::from_str(&data).map_err(|_| L::GitResponse.get())?;
        let (Some(clean), Some(files), Some(base), Some(head)) = (
            report["clean"].as_bool(),
            report["files"].as_array(),
            report["base"].as_str(),
            report["head"].as_str(),
        ) else {
            return Err(L::MissingReport.get().into());
        };
        let details = format!("{source}\n{}: {base}\n{}: {head}", L::Target, L::Source);
        if clean && files.is_empty() {
            return Ok((format!("{}\n{details}", L::CleanMerge), false));
        }
        let list = files
            .iter()
            .filter_map(Value::as_str)
            .map(|s| s.replace(['\n', '\r'], " "))
            .collect::<Vec<_>>()
            .join("\n");
        Ok((
            format!(
                "{}. {}: {}\n{details}\n{list}",
                L::ConflictFound,
                L::Files,
                files.len()
            ),
            true,
        ))
    });
    match parsed {
        Ok((text, false)) => Ok(text),
        Ok((text, true)) => Err(text),
        Err(error) => Err(format!("{}\n{source}\n{error}", L::CheckFailed)),
    }
}

pub(super) fn run(
    path: &str,
    branch: &str,
    host: bool,
    op: &str,
    fields: &[String; 5],
) -> Result<String, String> {
    if op != "finish" {
        return describe(predict(path, host, op, fields), host);
    }
    let targets: &[&str] = match branch.split_once('/') {
        Some(("feature", _)) => &["develop"],
        Some(("release" | "hotfix", _)) => &["main", "develop"],
        _ => return Err(L::FlowRequired.get().into()),
    };
    let mut reports = Vec::new();
    let mut risk = false;
    for target in targets {
        let payload = json!({"base": format!("refs/heads/{target}"), "head":"HEAD"});
        let report = describe(
            git::action(path, "merge-preview", &payload.to_string()),
            false,
        );
        risk |= report.is_err();
        reports.push(format!(
            "{branch} -> {target}\n{}",
            report.unwrap_or_else(|s| s)
        ));
    }
    let text = reports.join("\n\n");
    if risk {
        Err(text)
    } else {
        Ok(text)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn remote_preview_matches_number_and_current_sha() {
        let rows = r#"[{"number":12,"sha":"abc","to":"develop","from":"feature"}]"#;
        assert_eq!(
            target(rows, "12", "abc").unwrap(),
            ("develop".into(), "feature".into())
        );
        assert!(target(rows, "15", "abc").is_err());
        assert!(target(rows, "12", "old").is_err());
    }
}
