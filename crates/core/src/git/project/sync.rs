//! Bulk actions are narrower than the normal, interactive Git workflow.
use super::{inspect, name_ok, run, runner, Destination, ProjectStatus, Settings};
use crate::i18n::{client, text};
use std::{
    collections::{HashMap, HashSet},
    fs, io,
    path::Path,
    time::{Duration, Instant},
};

#[derive(Default)]
pub(super) struct Safety {
    merges: HashMap<String, Vec<String>>,
    push_remotes: HashMap<String, String>,
    push_default: Option<String>,
    custom_push: HashSet<String>,
    blocked: bool,
    rewrite_push: bool,
}

impl Safety {
    pub(super) fn observe(&mut self, scope: &str, key: &str, value: &str) {
        if matches!(key, "merge.verifysignatures" | "push.gpgsign")
            && !matches!(value, "false" | "off" | "no" | "0")
        {
            self.blocked = true;
        }
        if scope == "command" {
            return;
        }
        if matches!(
            key,
            "core.hookspath" | "core.worktree" | "receive.procreceiverefs" | "push.pushoption"
        ) || key.starts_with("hook.")
            || key.ends_with(".mergeoptions")
        {
            self.blocked = true;
        } else if key == "remote.pushdefault" {
            self.push_default = Some(value.into());
        } else if let Some((branch, field)) =
            key.strip_prefix("branch.").and_then(|k| k.rsplit_once('.'))
        {
            if field == "merge" {
                self.merges
                    .entry(branch.into())
                    .or_default()
                    .push(value.into());
            } else if field == "pushremote" {
                self.push_remotes.insert(branch.into(), value.into());
            }
        } else if let Some((name, field)) =
            key.strip_prefix("remote.").and_then(|k| k.rsplit_once('.'))
        {
            if matches!(field, "push" | "pushurl" | "receivepack")
                || (field == "mirror" && !matches!(value, "false" | "off" | "no" | "0"))
            {
                self.custom_push.insert(name.into());
            }
        } else if key.starts_with("url.") && key.ends_with(".pushinsteadof") {
            self.rewrite_push = true;
        }
    }
}

fn absent(path: &Path) -> bool {
    matches!(path.symlink_metadata(),Err(e) if e.kind()==io::ErrorKind::NotFound)
}

fn hooks_clear(common: &Path) -> bool {
    let dir = common.join("hooks");
    if absent(&dir) {
        return true;
    }
    if !dir
        .symlink_metadata()
        .is_ok_and(|m| m.is_dir() && !crate::catalog::linked(&m))
    {
        return false;
    }
    fs::read_dir(dir).is_ok_and(|mut list| {
        list.all(|entry| {
            entry.is_ok_and(|e| {
                e.file_name()
                    .to_str()
                    .is_some_and(|s| s.ends_with(".sample"))
            })
        })
    })
}

fn idle(git: &Path, common: &Path) -> bool {
    [
        "MERGE_HEAD",
        "MERGE_AUTOSTASH",
        "AUTO_MERGE",
        "REBASE_HEAD",
        "CHERRY_PICK_HEAD",
        "REVERT_HEAD",
        "BISECT_LOG",
        "BISECT_START",
        "sequencer",
        "rebase-merge",
        "rebase-apply",
        "index.lock",
        "HEAD.lock",
    ]
    .iter()
    .all(|name| absent(&git.join(name)))
        && ["config.lock", "packed-refs.lock", "info/grafts"]
            .iter()
            .all(|name| absent(&common.join(name)))
        && hooks_clear(common)
}

#[derive(Hash)]
pub(super) struct Plan {
    pub(super) action: &'static str,
    head: String,
    upstream: String,
    server_ref: String,
    tracking: String,
    drivers: Vec<String>,
}

impl Plan {
    pub(super) fn prepare(
        path: &str,
        status: &ProjectStatus,
        dest: &Destination,
        settings: &Settings,
        deadline: Instant,
        current: bool,
    ) -> Option<Self> {
        let safety = &settings.safety;
        if safety.blocked
            || settings.local_filter
            || status.conflicts > 0
            || status.upstream_gone
            || !name_ok(&status.branch)
        {
            return None;
        }
        let action = match (status.ahead, status.behind) {
            (0, 1..) if status.changed == 0 => "pull",
            (1.., 0) => "push",
            _ => return None,
        };
        let [server_ref] = safety.merges.get(&status.branch)?.as_slice() else {
            return None;
        };
        let server_branch = server_ref.strip_prefix("refs/heads/")?;
        if !name_ok(server_branch) || settings.branches.get(&status.branch) != Some(&dest.name) {
            return None;
        }
        let shown = format!("{}/{server_branch}", dest.name);
        let tracking = format!("refs/remotes/{shown}");
        if status.upstream.as_ref() != Some(&shown) || dest.specs.len() != 1 {
            return None;
        }
        let spec = dest.specs[0].trim_start_matches('+');
        if spec != format!("refs/heads/*:refs/remotes/{}/*", dest.name)
            && spec != format!("{server_ref}:{tracking}")
        {
            return None;
        }
        if action == "push"
            && (safety.custom_push.contains(&dest.name)
                || safety.rewrite_push
                || safety
                    .push_remotes
                    .get(&status.branch)
                    .or(safety.push_default.as_ref())
                    .is_some_and(|configured| configured != &dest.name))
        {
            return None;
        }
        let local = format!("refs/heads/{}", status.branch);
        let (source, target) = if current {
            ("HEAD", "@{upstream}")
        } else {
            (local.as_str(), tracking.as_str())
        };
        let refs = run(
            path,
            &[
                "rev-parse",
                "--absolute-git-dir",
                "--git-common-dir",
                source,
                target,
                "--symbolic-full-name",
                source,
                target,
            ],
            deadline,
            false,
        )
        .ok()?;
        let refs = std::str::from_utf8(&refs).ok()?.lines().collect::<Vec<_>>();
        let [git, common, head, upstream, local_ref, upstream_ref] = refs.as_slice() else {
            return None;
        };
        crate::git::oid(head).ok()?;
        crate::git::oid(upstream).ok()?;
        if *local_ref != format!("refs/heads/{}", status.branch)
            || *upstream_ref != tracking
            || !idle(Path::new(git), &Path::new(path).join(common))
        {
            return None;
        }
        // Local transports can execute receive hooks on this machine. Do not
        // override server policy or execute an untrusted repository's code.
        if Path::new(&dest.url).is_absolute() {
            let remote = Path::new(&dest.url);
            let dir = if super::bare(remote) {
                remote.to_owned()
            } else {
                remote.join(".git")
            };
            if !dir.is_dir() || !hooks_clear(&dir) {
                return None;
            }
            let server = Settings::read(&dest.url, deadline).ok()?;
            if server.blocked || server.safety.blocked || server.local_filter {
                return None;
            }
        }
        Some(Self {
            action,
            head: (*head).into(),
            upstream: (*upstream).into(),
            tracking,
            server_ref: server_ref.clone(),
            drivers: settings.filters.iter().cloned().collect(),
        })
    }
}

fn refused() -> String {
    text(client::PROJECT_SYNC).into()
}

fn confirmed(
    path: &str,
    action: &str,
    id: &str,
    deadline: Instant,
) -> Result<(Destination, Plan), String> {
    let nonce = id
        .get(..16)
        .and_then(|s| u64::from_str_radix(s, 16).ok())
        .ok_or_else(refused)?;
    let (status, destination) = inspect(path, deadline)?;
    let mut dest = destination.ok_or_else(refused)?;
    if id != dest.ticket(path, &status, nonce, action) {
        return Err(refused());
    }
    let plan = dest.plan.take().ok_or_else(refused)?;
    if plan.action != action {
        return Err(refused());
    }
    Ok((dest, plan))
}

fn safe_checkout(path: &str, plan: &Plan, deadline: Instant) -> Result<(), String> {
    let files = run(
        path,
        &[
            "diff",
            "--no-ext-diff",
            "--no-textconv",
            "--no-renames",
            "--name-status",
            "-z",
            &plan.head,
            &plan.upstream,
            "--",
        ],
        deadline,
        false,
    )?;
    let paths = std::str::from_utf8(&files)
        .map_err(|_| refused())?
        .split_terminator('\0')
        .collect::<Vec<_>>();
    if paths.len() % 2 != 0 {
        return Err(refused());
    }
    let mut check = vec!["check-attr", "-z", "filter", "--"];
    let mut bytes = 0;
    for pair in paths.chunks_exact(2) {
        let (mode, file) = (pair[0], pair[1]);
        crate::git::check_file(file)?;
        if !plan.drivers.is_empty() {
            if Path::new(file)
                .file_name()
                .is_some_and(|n| n.eq_ignore_ascii_case(".gitattributes"))
            {
                return Err(refused());
            }
            if bytes + file.len() > 8000 || check.len() >= 128 {
                check_attributes(path, &check, deadline)?;
                check.truncate(4);
                bytes = 0;
            }
            bytes += file.len();
            check.push(file);
        }
        if mode == "A" {
            // Even ignored files must not be overwritten by a fast-forward.
            let mut dest = Path::new(path).to_owned();
            let mut parts = Path::new(file).components().peekable();
            while let Some(part) = parts.next() {
                dest.push(part);
                match dest.symlink_metadata() {
                    Err(e) if e.kind() == io::ErrorKind::NotFound => break,
                    Ok(m)
                        if parts.peek().is_some() && m.is_dir() && !crate::catalog::linked(&m) => {}
                    _ => return Err(refused()),
                }
            }
        }
    }
    if check.len() > 4 {
        check_attributes(path, &check, deadline)?;
    }
    Ok(())
}

fn check_attributes(path: &str, args: &[&str], deadline: Instant) -> Result<(), String> {
    let values = run(path, args, deadline, false)?;
    if values
        .split(|c| *c == 0)
        .skip(2)
        .step_by(3)
        .any(|driver| !matches!(driver, b"unspecified" | b"unset"))
    {
        return Err(refused());
    }
    Ok(())
}

fn pull(
    path: &str,
    dest: &Destination,
    plan: &Plan,
    id: &str,
    deadline: Instant,
) -> Result<(), String> {
    let spec = format!("{}:{}", plan.server_ref, plan.tracking);
    run(
        path,
        &[
            "fetch",
            "--quiet",
            "--no-tags",
            "--no-prune",
            "--no-prune-tags",
            "--no-auto-gc",
            "--no-recurse-submodules",
            "--refmap=",
            "--",
            &dest.url,
            &spec,
        ],
        deadline,
        true,
    )?;
    // A changed upstream needs fresh user confirmation before touching the checkout.
    let (_, fresh) = confirmed(path, "pull", id, deadline)?;
    safe_checkout(path, &fresh, deadline)?;
    let overrides = fresh
        .drivers
        .iter()
        .flat_map(|driver| {
            ["clean=", "smudge=", "process=", "required=false"]
                .map(|field| format!("filter.{driver}.{field}"))
        })
        .collect::<Vec<_>>();
    let mut args = overrides
        .iter()
        .flat_map(|item| ["-c", item.as_str()])
        .collect::<Vec<_>>();
    args.extend([
        "merge",
        "--ff-only",
        "--no-edit",
        "--no-autostash",
        "--no-overwrite-ignore",
        &fresh.upstream,
    ]);
    run(path, &args, deadline, false)?;
    Ok(())
}

// The hook checks the actual old SHA advertised by receive-pack. A separate
// ls-remote check could race a branch deletion and accidentally create a ref.
const GUARD: &str = r#"#!/bin/sh
if [ "$#" = 1 ] && [ "$1" = egit-check ]; then exit 0; fi
[ "$#" = 2 ] && [ "$1" = "$EGIT_REMOTE" ] && [ "$2" = "$EGIT_DEST" ] || exit 1
read -r local_ref new remote_ref old || exit 1
[ "$remote_ref" = "$EGIT_REF" ] && [ "$old" = "$EGIT_OLD" ] && [ "$new" = "$EGIT_NEW" ] || exit 1
if read -r extra; then exit 1; fi
exit 0
"#;

fn push(path: &str, dest: &Destination, plan: &Plan, deadline: Instant) -> Result<(), String> {
    let hooks = tempfile::tempdir().map_err(|_| refused())?;
    let hook = hooks.path().join("pre-push");
    fs::write(&hook, GUARD).map_err(|_| refused())?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&hook, fs::Permissions::from_mode(0o700)).map_err(|_| refused())?;
    }
    let option = format!(
        "core.hooksPath={}",
        hooks
            .path()
            .to_str()
            .ok_or_else(refused)?
            .replace('\\', "/")
    );
    // Older Git releases without the hook builtin must fail closed instead of
    // expanding a repository-defined alias into a shell command.
    run(
        path,
        &[
            "-c",
            &option,
            "-c",
            "alias.hook=",
            "hook",
            "run",
            "pre-push",
            "--",
            "egit-check",
        ],
        deadline,
        false,
    )?;
    let spec = format!("{}:{}", plan.head, plan.server_ref);
    runner::execute(
        path,
        &[
            "-c",
            &option,
            "push",
            "--verify",
            "--no-force",
            "--no-mirror",
            "--no-follow-tags",
            "--recurse-submodules=no",
            "--",
            &dest.name,
            &spec,
        ],
        deadline,
        true,
        &[
            ("EGIT_REMOTE", &dest.name),
            ("EGIT_DEST", &dest.url),
            ("EGIT_REF", &plan.server_ref),
            ("EGIT_NEW", &plan.head),
            ("EGIT_OLD", &plan.upstream),
        ],
    )?;
    Ok(())
}

pub fn project_sync(path: &str, action: &str, sync_id: &str) -> Result<ProjectStatus, String> {
    if !matches!(action, "pull" | "push") {
        return Err(refused());
    }
    let deadline = Instant::now() + Duration::from_secs(60);
    let (dest, plan) = confirmed(path, action, sync_id, deadline)?;
    if action == "pull" {
        pull(path, &dest, &plan, sync_id, deadline)?;
    } else {
        push(path, &dest, &plan, deadline)?;
    }
    super::check_and_remember(path, deadline)
}

/// Refresh one configured upstream. Never switch branches or push a different
/// commit than the one the user approved in the history menu.
pub fn branch_sync(
    path: &str,
    branch: &str,
    upstream: &str,
    head: &str,
    action: &str,
) -> Result<(), String> {
    if action == "track" {
        let deadline = Instant::now() + Duration::from_secs(10);
        let settings = Settings::read(path, deadline)?;
        let valid = settings
            .remotes
            .keys()
            .any(|name| name_ok(name) && upstream == format!("{name}/{branch}"));
        if !valid
            || !name_ok(branch)
            || settings.blocked
            || settings.safety.blocked
            || !super::branch_refs(path)?
                .iter()
                .any(|r| r.remote && r.name == upstream && r.hash == head)
        {
            return Err(refused());
        }
        run(
            path,
            &[
                "branch",
                "--track",
                "--",
                branch,
                &format!("refs/remotes/{upstream}"),
            ],
            deadline,
            false,
        )?;
        return Ok(());
    }
    if !matches!(action, "sync" | "pull" | "push")
        || !name_ok(branch)
        || super::bare(Path::new(path))
    {
        return Err(refused());
    }
    let deadline = Instant::now() + Duration::from_secs(60);
    let resolve = || {
        let settings = Settings::read(path, deadline)?;
        let dest = settings
            .destination(path, branch, deadline)
            .ok_or_else(refused)?;
        let name = upstream
            .strip_prefix(&format!("{}/", dest.name))
            .filter(|n| name_ok(n))
            .ok_or_else(refused)?;
        let server = format!("refs/heads/{name}");
        if settings.branches.get(branch) != Some(&dest.name)
            || settings.safety.merges.get(branch).map(Vec::as_slice)
                != Some(std::slice::from_ref(&server))
        {
            return Err(refused());
        }
        Ok((settings, dest, server))
    };
    let (_, original, server) = resolve()?;
    let spec = format!("{server}:refs/remotes/{upstream}");
    run(
        path,
        &[
            "fetch",
            "--quiet",
            "--no-tags",
            "--no-prune",
            "--no-prune-tags",
            "--no-auto-gc",
            "--no-recurse-submodules",
            "--refmap=",
            "--",
            &original.url,
            &spec,
        ],
        deadline,
        true,
    )?;
    let (settings, dest, _) = resolve()?;
    if dest.url != original.url || dest.specs != original.specs {
        return Err(refused());
    }
    let (mut status, _) = inspect(path, deadline)?;
    let current = status.branch == branch;
    let row = super::branch_refs(path)?
        .into_iter()
        .find(|r| {
            !r.remote
                && r.name == branch
                && r.hash == head
                && r.upstream.as_deref() == Some(upstream)
                && !r.gone
        })
        .ok_or_else(refused)?;
    if row.behind == 0 && row.ahead == 0 {
        return Ok(());
    }
    if !current {
        status.branch = branch.into();
        status.upstream = Some(upstream.into());
        status.upstream_gone = false;
        status.changed = 0;
    }
    status.ahead = row.ahead;
    status.behind = row.behind;
    let plan =
        Plan::prepare(path, &status, &dest, &settings, deadline, current).ok_or_else(refused)?;
    if plan.head != head || (action != "sync" && action != plan.action) {
        return Err(refused());
    }
    if plan.action == "push" {
        push(path, &dest, &plan, deadline)?;
    } else if current {
        let mut target = dest;
        target.plan = Some(plan);
        let id = target.ticket(path, &status, 0, "pull");
        project_sync(path, "pull", &id)?;
    } else {
        if settings
            .rewrites
            .iter()
            .any(|prefix| ".".starts_with(prefix))
        {
            return Err(refused());
        }
        // Git refuses non-fast-forwards and branches checked out in any worktree.
        let spec = format!("{}:refs/heads/{branch}", plan.upstream);
        run(
            path,
            &[
                "fetch",
                "--no-write-fetch-head",
                "--no-tags",
                "--no-prune",
                "--no-prune-tags",
                "--no-recurse-submodules",
                "--refmap=",
                "--",
                ".",
                &spec,
            ],
            deadline,
            false,
        )?;
    }
    Ok(())
}
