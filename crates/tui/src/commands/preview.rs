use egit_core as git;
use serde_json::{json, Value};

fn target(rows: &str, number: &str, sha: &str) -> Result<(String, String), String> {
    let rows: Vec<Value> = serde_json::from_str(rows).map_err(|_| "Нет списка PR / MR")?;
    let number = number
        .parse::<u64>()
        .map_err(|_| "Проверьте номер PR / MR")?;
    let row = rows
        .iter()
        .find(|r| r["number"].as_u64() == Some(number))
        .ok_or("PR / MR не найден среди открытых")?;
    if row["sha"] != sha {
        return Err("Исходный коммит PR / MR изменился. Обновите данные сервера.".into());
    }
    let base = row["to"].as_str().ok_or("Нет целевой ветки")?;
    let head = row["from"].as_str().ok_or("Нет исходной ветки")?;
    Ok((base.into(), head.into()))
}

fn predict(path: &str, host: bool, op: &str, fields: &[String; 5]) -> Result<String, String> {
    if path.is_empty() {
        return Err("Откройте локальный репозиторий для проверки.".into());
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
        _ => return Err("Неизвестный вид проверки".into()),
    };
    let request = json!({"base":base,"head":head,"remote":host});
    let report = git::action(path, "merge-preview", &request.to_string())?;
    if host && op == "merge" {
        let value: Value = serde_json::from_str(&report).map_err(|_| "Некорректный ответ Git")?;
        if value["head"] != title.as_str() {
            return Err("Исходный коммит origin отличается от PR / MR.".into());
        }
    }
    Ok(report)
}

fn describe(result: Result<String, String>, host: bool) -> Result<String, String> {
    let source = if host {
        "Локальный снимок origin. Проверьте проект и обновите ссылки через fetch."
    } else {
        "Локальная проверка. Рабочие файлы и индекс не менялись."
    };
    let parsed = result.and_then(|data| {
        let report: Value = serde_json::from_str(&data).map_err(|_| "Некорректный ответ Git")?;
        let (Some(clean), Some(files), Some(base), Some(head)) = (
            report["clean"].as_bool(),
            report["files"].as_array(),
            report["base"].as_str(),
            report["head"].as_str(),
        ) else {
            return Err("Нет данных проверки".into());
        };
        let details = format!("{source}\nЦель {base}\nИсточник {head}");
        if clean && files.is_empty() {
            return Ok((format!("Конфликтов не найдено\n{details}"), false));
        }
        let list = files
            .iter()
            .filter_map(Value::as_str)
            .map(|s| s.replace(['\n', '\r'], " "))
            .collect::<Vec<_>>()
            .join("\n");
        Ok((
            format!(
                "Обнаружены конфликты. Файлов {}\n{details}\n{list}",
                files.len()
            ),
            true,
        ))
    });
    match parsed {
        Ok((text, false)) => Ok(text),
        Ok((text, true)) => Err(text),
        Err(error) => Err(format!("Проверка не выполнена\n{source}\n{error}")),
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
        _ => return Err("Для завершения Git Flow выберите feature, release или hotfix.".into()),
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
