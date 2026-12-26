use crate::git::{merge_tree, oid, run};
use crate::i18n::{format_message, ops::*, text};
use serde::Deserialize;
use serde_json::json;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Request {
    base: String,
    head: String,
    #[serde(default)]
    remote: bool,
}

fn resolve(path: &str, name: &str, remote: bool) -> Result<String, String> {
    // Never let a local branch stand in for a missing server snapshot.
    let reference = if remote {
        super::validate_name(path, name, "heads")?;
        format!("refs/remotes/origin/{name}")
    } else if name == "HEAD" || oid(name).is_ok() {
        name.to_owned()
    } else if name.starts_with("refs/heads/") || name.starts_with("refs/remotes/") {
        run(path, &["check-ref-format", name])?;
        name.to_owned()
    } else {
        super::validate_name(path, name, "heads")?;
        if name.starts_with("origin/") {
            format!("refs/remotes/{name}")
        } else {
            format!("refs/heads/{name}")
        }
    };
    let sha = run(
        path,
        &["rev-parse", "--verify", &format!("{reference}^{{commit}}")],
    )
    .map_err(|_| format_message(NO_COMMIT, &[&reference]))?;
    let sha = sha.trim_end();
    oid(sha)?;
    Ok(sha.to_owned())
}

pub(super) fn predict(path: &str, value: &str) -> Result<String, String> {
    let req: Request = serde_json::from_str(value).map_err(|_| text(PREVIEW_BRANCHES))?;
    let base = resolve(path, &req.base, req.remote)?;
    let head = resolve(path, &req.head, req.remote)?;
    let (clean, output) =
        merge_tree(path, &base, &head).map_err(|e| format_message(NO_PREVIEW, &[&e]))?;
    let mut fields = output.split_terminator('\0');
    let tree = fields.next().ok_or(text(NO_TREE))?;
    oid(tree)?;
    let files: Vec<_> = fields.filter(|name| !name.is_empty()).collect();
    let fast_forward = clean && run(path, &["merge-base", "--is-ancestor", &base, &head]).is_ok();
    Ok(json!({"base":base, "head":head, "clean":clean, "files":files, "fast_forward":fast_forward}).to_string())
}
