//! Read-only project summaries and separately confirmed synchronization.
mod cache;
pub use cache::cached_statuses;
mod runner;
mod sync;
use super::{bare, parse_status};
use crate::i18n::{client, text};
use runner::run;
use serde::Serialize;
use std::{
    collections::{BTreeSet, HashMap},
    hash::{BuildHasher, RandomState},
    path::Path,
    sync::{
        atomic::{AtomicU64, Ordering},
        OnceLock,
    },
    time::{Duration, Instant},
};
pub use sync::{branch_sync, project_sync};
mod branches;
pub use branches::{branch_refs, BranchRef};

#[derive(Clone, Debug, Serialize)]
pub struct ProjectStatus {
    /// Unix seconds for a display-only snapshot. Live checks return None.
    pub cached_at: Option<u64>,
    pub branch: String,
    pub changed: usize,
    pub activity: u64,
    pub other_branches: Vec<BranchActivity>,
    pub conflicts: usize,
    pub ahead: usize,
    pub behind: usize,
    pub upstream: Option<String>,
    pub upstream_gone: bool,
    pub remote: Option<String>,
    pub has_remote: Option<bool>,
    pub fetch_id: Option<String>,
    pub pull_id: Option<String>,
    pub push_id: Option<String>,
    pub filters_disabled: bool,
}

#[derive(Default)]
struct Settings {
    filters: BTreeSet<String>,
    local_filter: bool,
    rewrites: Vec<String>,
    branches: HashMap<String, String>,
    remotes: HashMap<String, Vec<String>>,
    mappings: HashMap<String, Vec<String>>,
    blocked: bool,
    safety: sync::Safety,
}

fn name_ok(name: &str) -> bool {
    !name.is_empty()
        && !name.starts_with('-')
        && !name.contains("..")
        && name.split('/').all(|part| {
            !part.is_empty()
                && !part.starts_with('.')
                && !part.ends_with('.')
                && !part.ends_with(".lock")
        })
        && name
            .chars()
            .all(|c| c.is_alphanumeric() || "._-/".contains(c))
}

impl Settings {
    fn read(path: &str, deadline: Instant) -> Result<Self, String> {
        // Include color.ui (set on the command line) so no matches is never
        // confused with a failure to load repository settings.
        let config = run(
            path,
            &[
                "config",
                "--null",
                "--show-scope",
                "--get-regexp",
                r"^(color\.ui|branch\..*\.(remote|merge|mergeoptions|pushremote)|remote\..*\.(url|fetch|vcs|uploadpack|receivepack|mirror|push|pushurl)|remote\.pushdefault|url\..*\.(insteadof|pushinsteadof)|filter\..*\.(clean|smudge|process)|credential(\..*)?\.helper|core\.(hookspath|worktree)|hook\..*|merge\.verifysignatures|push\.(gpgsign|pushoption)|receive\.procreceiverefs)$",
            ],
            deadline,
            false,
        )?;
        let config = std::str::from_utf8(&config).map_err(|_| text(client::STATUS_FORMAT))?;
        let mut settings = Self::default();
        let mut fields = config.split_terminator('\0');
        while let Some(scope) = fields.next() {
            let item = fields.next().ok_or(text(client::STATUS_FORMAT))?;
            let (key, value) = item.split_once('\n').unwrap_or((item, ""));
            settings.safety.observe(scope, key, value);
            if key.starts_with("hook.") {
                settings.blocked = true;
            }
            if let Some(key) = key
                .strip_prefix("branch.")
                .and_then(|k| k.strip_suffix(".remote"))
            {
                settings.branches.insert(key.into(), value.into());
            } else if let Some((name, field)) =
                key.strip_prefix("remote.").and_then(|k| k.rsplit_once('.'))
            {
                match field {
                    "url" => settings
                        .remotes
                        .entry(name.into())
                        .or_default()
                        .push(value.into()),
                    "fetch" => settings
                        .mappings
                        .entry(name.into())
                        .or_default()
                        .push(value.into()),
                    "vcs" | "uploadpack" => settings.blocked = true,
                    _ => {}
                }
            } else if let Some((driver, _)) =
                key.strip_prefix("filter.").and_then(|k| k.rsplit_once('.'))
            {
                if !name_ok(driver) {
                    return Err(text(client::STATUS_FORMAT).into());
                }
                if !value.is_empty() {
                    settings.filters.insert(driver.into());
                    settings.local_filter |= matches!(scope, "local" | "worktree");
                }
            } else if key.starts_with("url.") && key.ends_with(".insteadof") {
                settings.rewrites.push(value.into());
            } else if key.starts_with("credential.") && matches!(scope, "local" | "worktree") {
                settings.blocked = true;
            }
        }
        Ok(settings)
    }

    fn destination(&self, path: &str, branch: &str, deadline: Instant) -> Option<Destination> {
        if self.blocked {
            return None;
        }
        let name = if let Some(name) = self.branches.get(branch) {
            name.as_str()
        } else if self.remotes.contains_key("origin") {
            "origin"
        } else if self.remotes.len() == 1 {
            self.remotes.keys().next()?
        } else {
            return None;
        };
        let urls = self.remotes.get(name)?;
        if !name_ok(name)
            || urls.len() != 1
            || urls[0].is_empty()
            || urls[0].chars().any(char::is_control)
        {
            return None;
        }
        let url = String::from_utf8(
            run(
                path,
                &["remote", "get-url", "--all", "--", name],
                deadline,
                false,
            )
            .ok()?,
        )
        .ok()?;
        let url = url.strip_suffix('\n')?.trim_end_matches('\r');
        // get-url expands insteadOf once. Never fetch an already expanded URL
        // that Git would rewrite a second time to a different endpoint.
        if self.rewrites.iter().any(|prefix| url.starts_with(prefix)) {
            return None;
        }
        crate::validate_remote(url).ok()?;
        let prefix = format!("refs/remotes/{name}/");
        let specs = self
            .mappings
            .get(name)
            .cloned()
            .unwrap_or_else(|| vec![format!("+refs/heads/*:{prefix}*")]);
        // Don't permit a mirror or a custom mapping to update local branches or tags.
        for spec in &specs {
            let (source, target) = spec.trim_start_matches('+').split_once(':')?;
            if !source.starts_with("refs/heads/")
                || !target.starts_with(&prefix)
                || spec.contains("..")
                || spec.chars().any(char::is_control)
            {
                return None;
            }
        }
        Some(Destination {
            name: name.into(),
            url: url.into(),
            specs,
            plan: None,
        })
    }

    fn warn_filters(&self, path: &str, raw: &[u8], deadline: Instant) -> bool {
        if self.local_filter || self.filters.is_empty() {
            return self.local_filter;
        }
        // System-wide Git LFS registration is common. Warn only if a working
        // tree difference could actually depend on a disabled global driver.
        let mut args = vec!["check-attr", "-z", "filter", "--"];
        let mut bytes = 0;
        for line in raw.split(|b| *b == 0).skip(1) {
            if line.len() < 4 || !matches!(line[1], b'M' | b'T' | b'U') {
                continue;
            }
            let Ok(file) = std::str::from_utf8(&line[3..]) else {
                return true;
            };
            bytes += file.len();
            if bytes > 8192 || args.len() > 128 {
                return true;
            }
            args.push(file);
        }
        if args.len() == 4 {
            return false;
        }
        let Ok(data) = run(path, &args, deadline, false) else {
            return true;
        };
        data.split(|b| *b == 0).skip(2).step_by(3).any(|value| {
            std::str::from_utf8(value).is_ok_and(|driver| self.filters.contains(driver))
        })
    }
}

#[derive(Hash)]
struct Destination {
    name: String,
    url: String,
    specs: Vec<String>,
    plan: Option<sync::Plan>,
}

impl Destination {
    // Process-local change detector, not a credential. Bind each confirmation to
    // the displayed checkout and resolved URL without sending either URL or any
    // history of old selections to the UI. No session table survives a scan.
    fn ticket(&self, path: &str, status: &ProjectStatus, nonce: u64, action: &str) -> String {
        static KEY: OnceLock<RandomState> = OnceLock::new();
        let hash = KEY.get_or_init(RandomState::new).hash_one((
            nonce,
            path,
            &status.branch,
            &status.upstream,
            &self.url,
            &self.name,
            &self.specs,
            action,
            if action == "fetch" {
                None
            } else {
                self.plan.as_ref()
            },
        ));
        format!("{nonce:016x}{hash:016x}")
    }
}

#[derive(Clone, Debug, Serialize, serde::Deserialize)]
pub struct BranchActivity {
    pub name: String,
    pub author: String,
    pub time: u64,
    pub behind: Option<usize>,
    #[serde(default)]
    pub ahead: usize,
    pub local: Option<String>,
}

// Compare each upstream with its own local branch. Without a local pair,
// show remote tips not yet merged into HEAD. Never sum across branches.
fn branch_activity(
    path: &str,
    current: &str,
    deadline: Instant,
) -> Option<(u64, Vec<BranchActivity>)> {
    let output = run(path, &["for-each-ref", "--sort=-committerdate",
        "--format=%(refname)%00%(symref)%00%(committerdate:unix)%00%(authorname)%00%(upstream)%00%(upstream:track,nobracket)",
        "refs/heads", "refs/remotes"], deadline, false).ok()?;
    let text = String::from_utf8_lossy(&output);
    let mut pairs = BTreeSet::new();
    let mut branches = Vec::new();
    let mut tips = Vec::new();
    let mut latest = 0;
    for line in text.lines() {
        let mut fields = line.split('\0');
        let name = fields.next()?;
        if !fields.next()?.is_empty() {
            continue;
        }
        let Ok(time) = fields.next()?.parse::<u64>() else {
            continue;
        };
        latest = latest.max(time);
        let author = fields.next()?;
        if let Some(remote) = name.strip_prefix("refs/remotes/") {
            tips.push((remote, author, time));
        } else if let Some(remote) = fields.next()?.strip_prefix("refs/remotes/") {
            pairs.insert(remote);
            let local = name.strip_prefix("refs/heads/")?;
            if local == current {
                continue;
            }
            let track = fields.next()?;
            let (ahead, behind) = branches::counts(track);
            if ahead + behind > 0 {
                branches.push(BranchActivity {
                    name: remote.to_owned(),
                    local: Some(local.to_owned()),
                    author: author.to_owned(),
                    time,
                    behind: Some(behind),
                    ahead,
                });
            }
        }
    }
    if latest == 0 {
        return None;
    }
    let mut unmerged = BTreeSet::new();
    if tips.iter().any(|(name, _, _)| !pairs.contains(name)) {
        if let Ok(raw) = run(
            path,
            &[
                "for-each-ref",
                "--no-merged=HEAD",
                "--format=%(refname:strip=2)",
                "refs/remotes",
            ],
            deadline,
            false,
        ) {
            unmerged.extend(String::from_utf8_lossy(&raw).lines().map(String::from));
        }
    }
    let refs: HashMap<_, _> = tips
        .into_iter()
        .map(|(name, author, time)| (name, (author, time)))
        .collect();
    for branch in &mut branches {
        if branch.behind != Some(0) {
            if let Some(&(author, time)) = refs.get(branch.name.as_str()) {
                branch.time = time;
                branch.author = author.to_owned();
            }
        }
    }
    for (name, (author, time)) in refs {
        if !pairs.contains(name) && unmerged.contains(name) {
            branches.push(BranchActivity {
                name: name.to_owned(),
                local: None,
                author: author.to_owned(),
                time,
                behind: None,
                ahead: 0,
            });
        }
    }
    branches.sort_by(|a, b| b.time.cmp(&a.time).then_with(|| a.name.cmp(&b.name)));
    Some((latest, branches))
}

fn inspect(path: &str, deadline: Instant) -> Result<(ProjectStatus, Option<Destination>), String> {
    let root = Path::new(path);
    let is_bare = bare(root);
    if !is_bare
        && !root
            .join(".git")
            .symlink_metadata()
            .is_ok_and(|m| !crate::catalog::linked(&m))
    {
        return Err(text(client::GIT_ROOT).into());
    }
    let prefix = run(path, &["rev-parse", "--show-prefix"], deadline, false)?;
    if prefix != b"\n" && prefix != b"\r\n" {
        return Err(text(client::OUTSIDE_ROOT).into());
    }
    let settings = Settings::read(path, deadline)?;
    let mut overrides = Vec::new();
    for driver in &settings.filters {
        for field in ["process=", "clean=", "smudge=", "required=false"] {
            overrides.push(format!("filter.{driver}.{field}"));
        }
    }
    let mut args: Vec<_> = overrides
        .iter()
        .flat_map(|key| ["-c", key.as_str()])
        .collect();
    if is_bare {
        args.extend(["symbolic-ref", "--short", "HEAD"]);
    } else {
        args.extend([
            "status",
            "--porcelain=v1",
            "-z",
            "--branch",
            "--ahead-behind",
            "--no-renames",
            "--untracked-files=all",
            "--ignore-submodules=dirty",
        ]);
    }
    let raw = run(path, &args, deadline, false)?;
    let mut lines = raw.split(|&v| v == 0);
    let header = std::str::from_utf8(lines.next().unwrap_or_default())
        .map_err(|_| text(client::STATUS_FORMAT))?;
    let header = if is_bare {
        header.trim_end()
    } else {
        header
            .strip_prefix("## ")
            .ok_or(text(client::STATUS_FORMAT))?
    };
    let status = parse_status(header, vec![]);
    let (mut activity, other_branches) = branch_activity(path, &status.branch, deadline)
        .unwrap_or_else(|| {
            (
                crate::catalog::repository_activity(root, is_bare),
                Vec::new(),
            )
        });
    let metadata_deadline = deadline.min(Instant::now() + std::time::Duration::from_millis(100));
    let mut changed = 0;
    let mut conflicts = 0;
    for line in lines.filter(|s| !s.is_empty()) {
        if line.get(2) != Some(&b' ') {
            return Err(text(client::STATUS_FORMAT).into());
        }
        changed += 1;
        // Bound optional metadata lookups for large or slow worktrees.
        if changed <= 1024 && Instant::now() < metadata_deadline {
            activity = activity.max(crate::catalog::file_activity(
                root,
                &line[3..],
                line[..2].contains(&b'D'),
            ));
        }
        if matches!(
            &line[..2],
            b"DD" | b"AU" | b"UD" | b"UA" | b"DU" | b"AA" | b"UU"
        ) {
            conflicts += 1;
        }
    }
    let mut destination = settings.destination(path, &status.branch, deadline);
    let mut result = ProjectStatus {
        cached_at: None,
        branch: status.branch,
        changed,
        activity,
        other_branches,
        conflicts,
        ahead: status.ahead,
        behind: status.behind,
        upstream: status.upstream,
        upstream_gone: status.upstream_gone,
        filters_disabled: settings.warn_filters(path, &raw, deadline),
        has_remote: Some(!settings.remotes.is_empty()),
        remote: destination.as_ref().map(|d| d.name.clone()),
        fetch_id: None,
        pull_id: None,
        push_id: None,
    };
    static NEXT: AtomicU64 = AtomicU64::new(1);
    if let Some(dest) = destination.as_mut() {
        let nonce = NEXT.fetch_add(1, Ordering::Relaxed);
        result.fetch_id = Some(dest.ticket(path, &result, nonce, "fetch"));
        if !is_bare {
            dest.plan = sync::Plan::prepare(path, &result, dest, &settings, deadline, true);
            if let Some(plan) = &dest.plan {
                let ticket = Some(dest.ticket(path, &result, nonce, plan.action));
                if plan.action == "pull" {
                    result.pull_id = ticket;
                } else {
                    result.push_id = ticket;
                }
            }
        }
    }
    Ok((result, destination))
}

pub fn project_status(path: &str) -> Result<ProjectStatus, String> {
    check_and_remember(path, Instant::now() + Duration::from_secs(10))
}

fn check_and_remember(path: &str, deadline: Instant) -> Result<ProjectStatus, String> {
    let started = std::time::SystemTime::now();
    let (status, _) = inspect(path, deadline)?;
    cache::remember(path, &status, started);
    Ok(status)
}

pub fn project_fetch(path: &str, remote: &str, fetch_id: &str) -> Result<ProjectStatus, String> {
    let changed = text(client::PROJECT_CHANGED);
    let nonce = fetch_id
        .get(..16)
        .and_then(|s| u64::from_str_radix(s, 16).ok())
        .ok_or(changed)?;
    let deadline = Instant::now() + Duration::from_secs(45);
    let (current, destination) = inspect(path, deadline)?;
    let dest = destination.ok_or(changed)?;
    if remote != dest.name || fetch_id != dest.ticket(path, &current, nonce, "fetch") {
        return Err(changed.into());
    }
    // Pin the validated URL and explicit tracking destinations. Never pass the
    // caller's string as a URL, a refspec or an option.
    let mut args = vec![
        "fetch",
        "--quiet",
        "--no-tags",
        "--no-prune",
        "--no-prune-tags",
        "--no-auto-gc",
        "--no-recurse-submodules",
        "--refmap=",
        "--",
        dest.url.as_str(),
    ];
    args.extend(dest.specs.iter().map(String::as_str));
    run(path, &args, deadline, true)?;
    check_and_remember(path, deadline)
}

#[cfg(test)]
mod tests;
