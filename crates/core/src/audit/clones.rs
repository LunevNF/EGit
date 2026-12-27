//! Compare checkouts by primary fetch destination, never by folder name.
//! Only relative paths and counts cross the report boundary.
use super::Query;
use crate::audit_model::{ClonePair, Kind, Repo, Report};
use std::{
    collections::{BTreeMap, HashSet},
    path::{Path, PathBuf},
    sync::atomic::{AtomicBool, Ordering},
};

pub(super) fn compare(
    paths: &[PathBuf],
    executable: &Path,
    cancel: &AtomicBool,
    report: &mut Report,
) {
    let mut groups = BTreeMap::<String, Vec<(&str, Query<'_>)>>::new();
    let repos = report.repos.iter().filter(|r| r.kind != Kind::Folder);
    for (dir, repo) in paths.iter().zip(repos) {
        if cancel.load(Ordering::Relaxed) {
            return;
        }
        if !matches!(repo.kind, Kind::Root | Kind::Nested) {
            continue;
        }
        let query = Query {
            dir,
            executable,
            cancel,
        };
        if let Some(key) = remote_key(&query, repo) {
            groups.entry(key).or_default().push((&repo.path, query));
        }
    }
    for copies in groups.into_values().filter(|v| v.len() > 1) {
        let ((left, base), others) = copies.split_first().unwrap();
        let base_head = head(base);
        for (right, peer) in others {
            if cancel.load(Ordering::Relaxed) {
                return;
            }
            let difference = base_head
                .as_ref()
                .zip(head(peer))
                .and_then(|(a, b)| delta(base, a, peer, &b));
            report.clones.push(ClonePair {
                left: (*left).to_owned(),
                right: (*right).to_owned(),
                difference,
            });
        }
    }
}

fn remote_key(q: &Query<'_>, repo: &Repo) -> Option<String> {
    // Sharing an upstream across forks does not make their origins identical.
    let remote = match repo.remotes.as_slice() {
        [one] => one,
        many => many.iter().find(|r| *r == "origin").or_else(|| {
            many.iter()
                .filter(|r| {
                    repo.upstream
                        .strip_prefix(r.as_str())
                        .is_some_and(|s| s.starts_with('/'))
                })
                .max_by_key(|r| r.len())
        })?,
    };
    let raw = q.run(&["remote", "get-url", "--", remote]).ok()?;
    let value = std::str::from_utf8(&raw)
        .ok()?
        .trim_end_matches(['\r', '\n']);
    key(q.dir, value)
}

fn key(dir: &Path, value: &str) -> Option<String> {
    if value.is_empty() || value.chars().any(char::is_control) {
        return None;
    }
    let url = if value.contains("://") {
        crate::accounts::remote_url(value)?
    } else if let Some((authority, path)) = value
        .split_once(':')
        .filter(|(s, _)| s.len() > 1 && !s.contains(['/', '\\']))
    {
        if path.starts_with(':') {
            return None;
        }
        reqwest::Url::parse(&format!(
            "ssh://{authority}/{}",
            path.trim_start_matches('/')
        ))
        .ok()?
    } else {
        // Do not stat a remote directory or follow symlinks. Interpret relative
        // origins in their own working copies, not in the EGit process directory.
        let base = reqwest::Url::from_directory_path(dir).ok()?;
        reqwest::Url::from_file_path(value)
            .or_else(|_| base.join(value))
            .ok()?
    };
    if url.scheme() == "file" {
        let path = url.to_file_path().ok()?;
        return Some(format!("file:{}", path.display()));
    }
    if !matches!(url.scheme(), "http" | "https" | "git" | "ssh") {
        return None;
    }
    let host = url.host_str()?.to_ascii_lowercase();
    let port = match (url.scheme(), url.port()) {
        ("ssh", Some(22)) | ("git", Some(9418)) | (_, None) => String::new(),
        (_, Some(p)) => format!(":{p}"),
    };
    let path = url.path().trim_matches('/');
    let path = path.strip_suffix(".git").unwrap_or(path);
    (!path.is_empty()).then(|| format!("remote:{host}{port}/{path}"))
}

struct Head {
    id: String,
    shallow: bool,
}

fn head(q: &Query<'_>) -> Option<Head> {
    let raw = q
        .run(&["rev-parse", "--is-shallow-repository", "--verify", "HEAD"])
        .ok()?;
    let mut lines = std::str::from_utf8(&raw).ok()?.lines();
    let shallow = lines.next()?.parse().ok()?;
    let id = lines.next()?;
    (matches!(id.len(), 40 | 64) && id.bytes().all(|c| c.is_ascii_hexdigit())).then(|| Head {
        id: id.to_owned(),
        shallow,
    })
}

fn delta(left: &Query<'_>, a: &Head, right: &Query<'_>, b: &Head) -> Option<(usize, usize)> {
    if a.id == b.id {
        return Some((0, 0));
    }
    if a.id.len() != b.id.len() {
        return None;
    }
    let range = format!("{}...{}", a.id, b.id);
    // Either checkout may already contain both tips. Shallow boundaries can
    // truncate a symmetric difference, so prefer a complete local database.
    for (q, h) in [(left, a), (right, b)] {
        if h.shallow {
            continue;
        }
        if let Ok(raw) = q.run(&["rev-list", "--left-right", "--count", &range, "--"]) {
            let (l, r) = std::str::from_utf8(&raw).ok()?.trim().split_once('\t')?;
            return Some((l.parse().ok()?, r.parse().ok()?));
        }
    }
    if a.shallow || b.shallow {
        return None;
    }
    // For independent local commits neither side necessarily knows the other
    // tip. Compare reachable IDs in memory without importing any objects.
    let left_history = left.run(&["rev-list", &a.id, "--"]).ok()?;
    let right_history = right.run(&["rev-list", &b.id, "--"]).ok()?;
    let mut unique = HashSet::new();
    for oid in left_history
        .split(|&v| v == b'\n')
        .filter(|s| !s.is_empty())
    {
        if left.cancel.load(Ordering::Relaxed) {
            return None;
        }
        unique.insert(oid);
    }
    let mut extra = 0;
    for oid in right_history
        .split(|&v| v == b'\n')
        .filter(|s| !s.is_empty())
    {
        if right.cancel.load(Ordering::Relaxed) {
            return None;
        }
        if !unique.remove(oid) {
            extra += 1;
        }
    }
    Some((unique.len(), extra))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn resolves_relative_fetch_paths_per_checkout() {
        let root = std::env::temp_dir();
        let a = root.join("alpha");
        let b = root.join("beta");
        let origin = root.join("repository.git");
        let uri = reqwest::Url::from_file_path(&origin).unwrap();
        let expected = key(&a, uri.as_str());
        assert!(expected.is_some());
        assert_eq!(key(&a, "../repository.git"), expected);
        assert_eq!(key(&b, origin.to_str().unwrap()), expected);
        assert_ne!(key(&a, "./repository.git"), key(&b, "./repository.git"));
    }

    #[test]
    fn compares_transport_variants_but_not_different_paths_or_ports() {
        let dir = Path::new(".");
        let normal = key(dir, "https://host/team/demo");
        assert_eq!(normal.as_deref(), Some("remote:host/team/demo"));
        for url in [
            "git@HOST:team/demo.git",
            "ssh://git@host:22/team/demo",
            "https://user:secret@host/team/demo.git/?token=hidden",
        ] {
            assert_eq!(key(dir, url), normal);
        }
        for url in [
            "ssh://host:2022/team/demo",
            "https://host/other/demo",
            "https://another/team/demo",
        ] {
            assert_ne!(key(dir, url), normal);
        }
    }
}
