use super::{clean, local_branch, rebasing, run, validate_name};
use crate::git::rebase_sequence;
use crate::i18n::{format_message, ops::*, text};
use serde::{Deserialize, Serialize};
use std::{collections::HashSet, io::Write};
use tempfile::NamedTempFile;

pub(super) fn amend(path: &str, message: &str) -> Result<String, String> {
    let gitdir = run(path, &["rev-parse", "--absolute-git-dir"])?;
    let marker = std::path::Path::new(gitdir.trim_end()).join("rebase-merge/amend");
    let expected = std::fs::read_to_string(marker).map_err(|_| text(NO_EDIT))?;
    let head = run(path, &["rev-parse", "HEAD"])?;
    if expected.trim_end() != head.trim_end() {
        return Err(text(ALREADY_EDITED).into());
    }
    if message.trim().is_empty() {
        run(path, &["commit", "--amend", "--no-edit"])
    } else {
        run(path, &["commit", "--amend", "-m", message])
    }
}

#[derive(Serialize, Deserialize)]
struct Plan {
    branch: String,
    head: String,
    base: String,
    onto: String,
    steps: Vec<Step>,
}

#[derive(Serialize, Deserialize)]
struct Step {
    sha: String,
    title: String,
    action: String,
}

fn plan(path: &str, base: &str) -> Result<Plan, String> {
    if rebasing(path)? {
        return Err(text(FINISH_REBASE).into());
    }
    clean(path)?;
    validate_name(path, base, "heads")?;
    let target = local_branch(path, base)?;
    let current = run(path, &["symbolic-ref", "HEAD"])?;
    let branch = current
        .trim_end()
        .strip_prefix("refs/heads/")
        .ok_or(text(LOCAL_REQUIRED))?;
    if base == branch {
        return Err(text(DIFFERENT_BASE).into());
    }
    let head = run(path, &["rev-parse", "--verify", "HEAD"])?
        .trim_end()
        .to_owned();
    let onto = run(path, &["rev-parse", "--verify", &target])?
        .trim_end()
        .to_owned();
    run(path, &["merge-base", &head, &onto]).map_err(|_| text(NO_MERGE_BASE))?;
    let range = format!("{onto}..{head}");
    // NUL keeps commit titles separate even when they contain tabs.
    let rows = run(
        path,
        &[
            "log",
            "--reverse",
            "--format=%H%x00%P%x00%s",
            "-z",
            &range,
            "--",
        ],
    )?;
    let mut fields = rows.split_terminator('\0');
    let mut steps = Vec::new();
    while let Some(sha) = fields.next() {
        let parents = fields.next().ok_or(text(NO_PARENTS))?;
        if parents.split_ascii_whitespace().count() != 1 {
            return Err(text(MERGES_IN_RANGE).into());
        }
        let title = fields.next().ok_or(text(MISSING_TITLE))?;
        steps.push(Step {
            sha: sha.into(),
            title: title.into(),
            action: "pick".into(),
        });
    }
    if steps.is_empty() {
        return Err(text(NO_REBASE_COMMITS).into());
    }
    Ok(Plan {
        branch: branch.into(),
        head,
        base: base.into(),
        onto,
        steps,
    })
}

pub(super) fn preview(path: &str, base: &str) -> Result<String, String> {
    serde_json::to_string(&plan(path, base)?).map_err(|e| e.to_string())
}

pub(super) fn apply(path: &str, value: &str) -> Result<String, String> {
    let desired: Plan = serde_json::from_str(value).map_err(|_| text(INVALID_PLAN))?;
    let current = plan(path, &desired.base)?;
    if current.head != desired.head
        || current.branch != desired.branch
        || current.onto != desired.onto
    {
        return Err(text(STALE_PLAN).into());
    }
    let mut expected: HashSet<_> = current.steps.iter().map(|s| s.sha.as_str()).collect();
    let mut todo = NamedTempFile::new().map_err(|e| e.to_string())?;
    let mut kept = false;
    let mut edit = false;
    for step in &desired.steps {
        if !expected.remove(step.sha.as_str()) {
            return Err(text(EXTRA_COMMIT).into());
        }
        match step.action.as_str() {
            "pick" | "edit" => {
                kept = true;
                edit |= step.action == "edit";
            }
            "drop" => (),
            "squash" | "fixup" if kept => (),
            "squash" | "fixup" => return Err(text(NO_PREVIOUS).into()),
            _ => return Err(text(UNKNOWN_REBASE).into()),
        }
        // Never feed user-supplied commit titles or raw todo commands to Git.
        writeln!(todo, "{} {}", step.action, step.sha).map_err(|e| e.to_string())?;
    }
    if !expected.is_empty() || !kept {
        return Err(text(INCOMPLETE_PLAN).into());
    }
    let branch = format!("refs/heads/{}", current.branch);
    super::check_incoming(path, &current.onto)?;
    rebase_sequence(
        path,
        &[
            "rebase",
            "--interactive",
            "--no-autostash",
            "--no-update-refs",
            "--no-autosquash",
            "--no-rebase-merges",
            "--reapply-cherry-picks",
            "--empty=keep",
            &current.onto,
        ],
        todo.path(),
        &branch,
        &current.head,
    )?;
    if edit && rebasing(path)? {
        Ok(text(EDIT_PAUSE).into())
    } else {
        Ok(format_message(REBASED, &[&current.branch, &current.base]))
    }
}
