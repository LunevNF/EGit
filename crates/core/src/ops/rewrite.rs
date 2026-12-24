use super::{rebasing, run, validate_name, validate_remote};
use crate::git::{execute, oid};
use serde::{Deserialize, Serialize};
use std::path::Path;

const STALE: &str = "EGIT_REWRITE_STALE";
const UNSUPPORTED: &str = "EGIT_REWRITE_UNSUPPORTED";
const INVALID: &str = "EGIT_REWRITE_INVALID";

#[derive(Serialize, Deserialize, PartialEq)]
struct Plan {
    branch: String,
    head: String,
    target: String,
    count: usize,
    author: String,
    email: String,
    message: String,
    index: Option<String>,
    staged: Vec<String>,
    upstream: Option<Upstream>,
}

#[derive(Serialize, Deserialize, PartialEq)]
struct Upstream {
    remote: String,
    branch: String,
    url: String,
    expected: String,
}

#[derive(Deserialize)]
struct Change {
    plan: Plan,
    author: String,
    email: String,
    message: String,
    include_index: bool,
}

#[derive(Serialize, Deserialize)]
struct Receipt {
    branch: String,
    old: String,
    head: String,
    backup: String,
    upstream: Option<Upstream>,
}

fn current(path: &str) -> Result<(String, String), String> {
    let dir = run(path, &["rev-parse", "--absolute-git-dir"])?;
    if rebasing(path)?
        || [
            "MERGE_HEAD",
            "CHERRY_PICK_HEAD",
            "REVERT_HEAD",
            "sequencer",
            "BISECT_LOG",
        ]
        .iter()
        .any(|name| Path::new(dir.trim_end()).join(name).exists())
        || run(path, &["rev-parse", "--is-inside-work-tree"])?.trim() != "true"
        || !run(path, &["ls-files", "-u", "-z"])?.is_empty()
        || !run(path, &["replace", "-l"])?.is_empty()
        || run(path, &["config", "--bool", "commit.gpgSign"])
            .unwrap_or_default()
            .trim()
            == "true"
    {
        return Err(UNSUPPORTED.into());
    }
    let reference = run(path, &["symbolic-ref", "HEAD"])?;
    let branch = reference
        .trim_end()
        .strip_prefix("refs/heads/")
        .ok_or(UNSUPPORTED)?;
    validate_name(path, branch, "heads")?;
    Ok((
        branch.to_owned(),
        run(path, &["rev-parse", "HEAD"])?.trim().to_owned(),
    ))
}

// Only a previously observed tracking tip contained in the old local history
// is eligible. Never fetch to refresh the lease between preview and push.
fn upstream(path: &str, branch: &str, old: &str) -> Option<Upstream> {
    let get = |args: &[&str]| run(path, args).ok().map(|s| s.trim_end().to_owned());
    let data = get(&[
        "for-each-ref",
        "--format=%(upstream:remotename)%00%(upstream:remoteref)%00%(upstream)",
        &format!("refs/heads/{branch}"),
    ])?;
    let mut parts = data.split('\0');
    let remote = parts.next()?;
    let dest = parts.next()?.strip_prefix("refs/heads/")?;
    let tracking = parts.next()?;
    if !super::identifier(remote)
        || remote == "."
        || remote.starts_with('-')
        || tracking != format!("refs/remotes/{remote}/{dest}")
    {
        return None;
    }
    validate_name(path, dest, "heads").ok()?;
    let url = get(&["remote", "get-url", "--push", "--all", remote])?;
    validate_remote(&url).ok()?;
    if get(&["remote", "get-url", "--all", remote])? != url {
        return None;
    }
    let expected = get(&["rev-parse", "--verify", tracking])?;
    oid(&expected).ok()?;
    get(&["merge-base", "--is-ancestor", &expected, old])?;
    Some(Upstream {
        remote: remote.into(),
        branch: dest.into(),
        url,
        expected,
    })
}

fn plan(path: &str, target: &str) -> Result<(Plan, Vec<String>), String> {
    oid(target)?;
    let (branch, head) = current(path)?;
    let chain = run(
        path,
        &["rev-list", "--first-parent", "--max-count=300", &head, "--"],
    )?;
    let mut hashes: Vec<_> = chain.lines().collect();
    let count = hashes
        .iter()
        .position(|s| *s == target)
        .ok_or(UNSUPPORTED)?
        + 1;
    hashes.truncate(count);
    let mut commits = Vec::new();
    for hash in hashes.into_iter().rev() {
        let raw = run(path, &["cat-file", "commit", hash])?;
        let (headers, _) = raw.split_once("\n\n").ok_or(INVALID)?;
        // Do not discard signatures, merge metadata or unknown encodings.
        if headers.lines().any(|h| {
            !["tree ", "parent ", "author ", "committer "]
                .iter()
                .any(|k| h.starts_with(k))
        }) || headers.lines().filter(|h| h.starts_with("parent ")).count() > 1
        {
            return Err(UNSUPPORTED.into());
        }
        commits.push(raw);
    }
    let (headers, message) = commits[0].split_once("\n\n").ok_or(INVALID)?;
    let ident = headers
        .lines()
        .find_map(|s| s.strip_prefix("author "))
        .ok_or(INVALID)?;
    let (author, tail) = ident.rsplit_once(" <").ok_or(INVALID)?;
    let email = tail.split_once('>').ok_or(INVALID)?.0;
    let staged = if count == 1 {
        run(path, &["diff", "--cached", "--name-only", "-z", "--"])?
            .split_terminator('\0')
            .map(String::from)
            .collect()
    } else {
        vec![]
    };
    let index = if staged.is_empty() {
        None
    } else {
        Some(run(path, &["write-tree"])?.trim().to_owned())
    };
    let upstream = upstream(path, &branch, &head)
        .filter(|u| run(path, &["merge-base", "--is-ancestor", target, &u.expected]).is_ok());
    Ok((
        Plan {
            branch,
            head,
            target: target.into(),
            count,
            author: author.into(),
            email: email.into(),
            message: message.into(),
            index,
            staged,
            upstream,
        },
        commits,
    ))
}

fn apply(path: &str, change: Change) -> Result<Receipt, String> {
    let (plan, commits) = plan(path, &change.plan.target)?;
    if plan != change.plan {
        return Err(STALE.into());
    }
    if (!change.include_index
        && change.message.trim_end() == plan.message.trim_end()
        && change.author.trim() == plan.author
        && change.email.trim() == plan.email)
        || change.message.trim().is_empty()
        || change.message.contains('\0')
        || [&change.author, &change.email].iter().any(|v| {
            v.trim().is_empty() || v.contains(['<', '>']) || v.chars().any(char::is_control)
        })
        || change.email.chars().any(char::is_whitespace)
        || (change.include_index && plan.index.is_none())
    {
        return Err(INVALID.into());
    }
    let committer = run(path, &["var", "GIT_COMMITTER_IDENT"])?;
    let mut head = String::new();
    for (i, raw) in commits.iter().enumerate() {
        let (headers, body) = raw.split_once("\n\n").ok_or(INVALID)?;
        let mut next = String::new();
        for line in headers.lines() {
            let (field, value) = line.split_once(' ').ok_or(INVALID)?;
            let updated = match field {
                "tree" if i == 0 && change.include_index => plan.index.clone().ok_or(INVALID)?,
                "parent" if i > 0 => head.clone(),
                "author" if i == 0 => format!(
                    "{} <{}>{}",
                    change.author.trim(),
                    change.email.trim(),
                    value.rsplit_once('>').ok_or(INVALID)?.1
                ),
                "committer" => committer.trim_end().to_owned(),
                _ => value.to_owned(),
            };
            next.push_str(&format!("{field} {updated}\n"));
        }
        next.push('\n');
        if i == 0 && change.message.trim_end() != body.trim_end() {
            next.push_str(change.message.trim_end());
            next.push('\n');
        } else {
            next.push_str(body);
        }
        head = execute(
            path,
            &["hash-object", "-t", "commit", "-w", "--stdin"],
            false,
            Some(&next),
            None,
        )?
        .trim()
        .to_owned();
        oid(&head)?;
    }
    if head == plan.head {
        return Err(INVALID.into());
    }
    let backup = format!("refs/egit/undo/{head}");
    if current(path)? != (plan.branch.clone(), plan.head.clone()) {
        return Err(STALE.into());
    }
    let transaction = format!(
        "create {backup} {}\nupdate refs/heads/{} {head} {}\n",
        plan.head, plan.branch, plan.head
    );
    execute(
        path,
        &["update-ref", "-m", "EGit: edit commit", "--stdin"],
        false,
        Some(&transaction),
        None,
    )?;
    Ok(Receipt {
        branch: plan.branch,
        old: plan.head,
        head,
        backup,
        upstream: plan.upstream,
    })
}

fn publish(path: &str, r: Receipt) -> Result<String, String> {
    oid(&r.head)?;
    oid(&r.old)?;
    let backup = format!("refs/egit/undo/{}", r.head);
    let u = r.upstream.ok_or(STALE)?;
    if current(path)? != (r.branch.clone(), r.head.clone())
        || r.backup != backup
        || run(path, &["rev-parse", "--verify", &backup])?.trim() != r.old
        || upstream(path, &r.branch, &r.old).as_ref() != Some(&u)
    {
        return Err(STALE.into());
    }
    let dest = format!("refs/heads/{}", u.branch);
    let lease = format!("--force-with-lease={dest}:{}", u.expected);
    let spec = format!("{}:{dest}", r.head);
    let result = run(
        path,
        &[
            "-c",
            "push.followTags=false",
            "push",
            "--no-follow-tags",
            "--recurse-submodules=no",
            &lease,
            "--",
            &u.url,
            &spec,
        ],
    )?;
    // A concurrent fetch must never be overwritten by this local update.
    let tracking = format!("refs/remotes/{}/{}", u.remote, u.branch);
    let _ = run(path, &["update-ref", &tracking, &r.head, &u.expected]);
    Ok(result)
}

pub(super) fn action(path: &str, op: &str, value: &str) -> Result<String, String> {
    match op {
        "rewrite-plan" => serde_json::to_string(&plan(path, value)?.0),
        "rewrite-apply" => serde_json::to_string(&apply(
            path,
            serde_json::from_str(value).map_err(|_| INVALID)?,
        )?),
        "rewrite-publish" => {
            return publish(path, serde_json::from_str(value).map_err(|_| INVALID)?)
        }
        _ => return Err(INVALID.into()),
    }
    .map_err(|e| e.to_string())
}
