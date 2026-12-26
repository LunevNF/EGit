//! Operations anchored to the commit selected in history, including detached commits.
use super::{check_incoming, clean, files, preview, validate_name};
use crate::git::{execute, oid, repo, run};
use crate::i18n::{client, ops::*, text};
use serde_json::json;
use std::{collections::HashSet, path::Path};

mod export;
mod tags;
#[cfg(test)]
mod tests;

pub fn history_action(path: &str, op: &str, hash: &str, value: &str) -> Result<String, String> {
    repo(path)?;
    if op == "head" {
        return Ok(run(path, &["rev-parse", "--verify", "HEAD"])?
            .trim_end()
            .to_owned());
    }
    oid(hash)?;
    if run(
        path,
        &["rev-parse", "--verify", &format!("{hash}^{{commit}}")],
    )?
    .trim_end()
        != hash
    {
        return Err(text(client::COMMIT_ID).into());
    }
    match op {
        "tag" => {
            validate_name(path, value, "tags")?;
            run(path, &["tag", value, hash])
        }
        "tag-risk" | "remove-safe-tag" | "remove-tag" | "push-tag" | "previous-tag" | "release"
        | "archive" => tags::action(path, op, hash, value),
        "branch" => {
            validate_name(path, value, "heads")?;
            run(path, &["branch", "--no-track", value, hash])
        }
        "contains" => run(
            path,
            &[
                "for-each-ref",
                "--format=%(if)%(symref)%(then)%(else)%(refname:strip=2)%(end)",
                "--contains",
                hash,
                "refs/heads/",
                "refs/remotes/",
            ],
        )
        .map(|s| {
            s.lines()
                .filter(|l| !l.is_empty())
                .collect::<Vec<_>>()
                .join("\n")
        }),
        "outside-ids" => run(path, &["rev-list", &format!("HEAD..{hash}"), "--"]),
        "outside" => run(
            path,
            &[
                "log",
                "--no-show-signature",
                "--format=%h %s",
                &format!("HEAD..{hash}"),
                "--",
            ],
        ),
        "merge-preview" => preview::predict(path, &json!({"head":hash,"base":"HEAD"}).to_string()),
        "merge" | "merge-checked" | "merge-ff" => {
            clean(path)?;
            check_incoming(path, hash)?;
            if op != "merge" && history_action(path, "head", "", "")? != value {
                return Err(text(STALE_PLAN).into());
            }
            let mut args = vec!["merge", "--no-overwrite-ignore", "--no-edit"];
            if op == "merge-ff" {
                args.push("--ff-only");
            }
            args.push(hash);
            run(path, &args)
        }
        "worktree" => {
            let target = Path::new(value);
            if !target.is_absolute()
                || target.symlink_metadata().is_ok()
                || !target.parent().is_some_and(Path::is_dir)
            {
                return Err(text(ABSOLUTE_NEW_FOLDER).into());
            }
            run(path, &["worktree", "add", "--detach", "--", value, hash])
        }
        "patch" => export::patch(path, hash, value),
        "restore-list" => Ok(json!(restorable(path, hash)?).to_string()),
        "restore" => restore(path, hash, value),
        _ => Err(text(UNKNOWN_OP).into()),
    }
}

fn restorable(path: &str, hash: &str) -> Result<Vec<String>, String> {
    let changes = run(
        path,
        &[
            "diff-tree",
            "--root",
            "--diff-merges=first-parent",
            "--no-commit-id",
            "--no-renames",
            "-r",
            "--raw",
            "-z",
            "--diff-filter=AMT",
            hash,
            "--",
        ],
    )?;
    let records = changes.split_terminator('\0').collect::<Vec<_>>();
    Ok(records
        .chunks_exact(2)
        .filter_map(|row| {
            // Skip symlinks and submodules, including type changes into either.
            let mode = row[0].split_whitespace().nth(1)?;
            matches!(mode, "100644" | "100755").then(|| row[1].to_owned())
        })
        .collect())
}

fn restore(path: &str, hash: &str, value: &str) -> Result<String, String> {
    let selected: Vec<String> =
        serde_json::from_str(value).map_err(|_| text(client::INVALID_FILE))?;
    if selected.is_empty() {
        return Err(text(client::INVALID_FILE).into());
    }
    let allowed: HashSet<_> = restorable(path, hash)?.into_iter().collect();
    let mut input = String::new();
    let tracked = run(path, &["ls-files", "--cached", "-z"])?;
    let tracked: HashSet<_> = tracked.split_terminator('\0').collect();
    let dirty = run(
        path,
        &[
            "diff",
            "--no-ext-diff",
            "--name-only",
            "--no-renames",
            "-z",
            "--",
        ],
    )?;
    let dirty: HashSet<_> = dirty.split_terminator('\0').collect();
    for file in selected {
        if !allowed.contains(&file) {
            return Err(text(client::INVALID_FILE).into());
        }
        let (_, exists) = files::target(Path::new(path), &file)?;
        // Never overwrite an untracked or modified file. A staged version stays in the index.
        if exists && (!tracked.contains(file.as_str()) || dirty.contains(file.as_str())) {
            return Err(text(CLEAN_FIRST).into());
        }
        input.push_str(&file);
        input.push('\0');
    }
    execute(
        path,
        &[
            "--literal-pathspecs",
            "restore",
            "--worktree",
            &format!("--source={hash}"),
            "--pathspec-from-file=-",
            "--pathspec-file-nul",
        ],
        false,
        Some(&input),
        None,
    )
}
