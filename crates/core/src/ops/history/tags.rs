use super::export;
use crate::accounts::remote_url;
use crate::git::run;
use crate::i18n::{ops::*, text};
use crate::oauth::{Account, Profile};
use crate::ops::{action as repo_action, validate_name};
use reqwest::Url;
use serde::Serialize;
use serde_json::json;
use std::collections::{HashMap, HashSet, VecDeque};

#[derive(Serialize)]
struct Tag {
    tag: String,
    hash: String,
}

// Keep unrelated release lines out of the ancestor search. Peel annotated
// tags in the same pass, resolving only nested annotations separately.
fn refs(path: &str, hash: &str) -> Result<Vec<Tag>, String> {
    let output = run(
        path,
        &[
            "for-each-ref",
            "--merged",
            hash,
            "--sort=-version:refname",
            "--format=%(refname:strip=2) %(objecttype) %(objectname) %(*objecttype) %(*objectname)",
            "refs/tags/",
        ],
    )?;
    let mut tags = Vec::new();
    for line in output.lines() {
        let fields = line.split(' ').collect::<Vec<_>>();
        let [name, kind, object, peeled_kind, peeled] = fields.as_slice() else {
            return Err(text(INVALID_REF).into());
        };
        let hash = match (*kind, *peeled_kind) {
            ("commit", _) => object.to_string(),
            ("tag", "commit") => peeled.to_string(),
            ("tag", "tag") => {
                let reference = format!("refs/tags/{name}^{{}}");
                let target = run(path, &["rev-parse", "--verify", &reference])?;
                if run(path, &["cat-file", "-t", target.trim_end()])?.trim_end() != "commit" {
                    continue;
                }
                target.trim_end().to_owned()
            }
            _ => continue,
        };
        tags.push(Tag {
            tag: name.to_string(),
            hash,
        });
    }
    Ok(tags)
}

fn stable(name: &str) -> bool {
    let mut parts = name.strip_prefix('v').unwrap_or(name).split('.');
    (0..3).all(|_| {
        parts
            .next()
            .is_some_and(|p| !p.is_empty() && p.bytes().all(|c| c.is_ascii_digit()))
    }) && parts.next().is_none()
}

// Select the closest strict ancestor in graph distance. Dates and release
// numbers from parallel development lines are not a valid ordering.
fn previous(path: &str, hash: &str) -> Result<String, String> {
    let mut releases = HashMap::new();
    for tag in refs(path, hash)? {
        if tag.hash != hash && stable(&tag.tag) {
            releases.entry(tag.hash.clone()).or_insert(tag);
        }
    }
    if releases.is_empty() {
        return Ok("null".into());
    }
    let mut seen = HashSet::new();
    let mut frontier = VecDeque::from([hash.to_owned()]);
    let mut parents = HashMap::new();
    let mut offset = 0;
    const PAGE: usize = 8192;
    while let Some(node) = frontier.pop_front() {
        if !seen.insert(node.clone()) {
            continue;
        }
        if let Some(tag) = releases.get(&node) {
            return Ok(json!(tag).to_string());
        }
        while !parents.contains_key(&node) {
            let rows = run(
                path,
                &[
                    "rev-list",
                    "--parents",
                    &format!("--skip={offset}"),
                    &format!("--max-count={PAGE}"),
                    hash,
                    "--",
                ],
            )?;
            if rows.is_empty() {
                return Err(text(INVALID_REF).into());
            }
            for row in rows.lines() {
                let mut fields = row.split_whitespace();
                let id = fields.next().ok_or(text(INVALID_REF))?;
                parents.insert(id.to_owned(), fields.map(str::to_owned).collect::<Vec<_>>());
                offset += 1;
            }
        }
        frontier.extend(parents.remove(&node).unwrap_or_default());
    }
    Ok("null".into())
}

pub(super) fn release_url(origin: &str, tag: &str) -> Result<Url, String> {
    let remote = remote_url(origin).ok_or(text(NO_ORIGIN))?;
    let domain = remote.host_str().ok_or(text(NO_ORIGIN))?;
    let mut url = match remote.scheme() {
        "https" => remote.clone(),
        "ssh" => Url::parse(&format!("https://{domain}")).map_err(|e| e.to_string())?,
        _ => return Err(text(HTTPS_REQUIRED).into()),
    };
    let project = remote.path().trim_end_matches('/').trim_end_matches(".git");
    let mut gitlab = domain == "gitlab.com" || domain.starts_with("gitlab.");
    let mut longest = None;
    for provider in ["github", "gitlab", "forgejo"] {
        let base = Account::parse(provider)?;
        let aliases = base.aliases()?;
        let prefix = format!("EGIT_{}", provider.to_uppercase());
        for key in std::iter::once(provider).chain(aliases.iter().map(String::as_str)) {
            let Ok(profile) = Profile::load(Account::parse(key)?, &prefix) else {
                continue;
            };
            let Ok(host) = Url::parse(&profile.host) else {
                continue;
            };
            let path = host.path().trim_end_matches('/');
            if host.host_str() == Some(domain)
                && host.scheme() == "https"
                && (remote.scheme() == "ssh" || host.origin() == remote.origin())
                && project
                    .strip_prefix(path)
                    .is_some_and(|p| p.starts_with('/'))
                && longest.is_none_or(|n| n < path.len())
            {
                longest = Some(path.len());
                gitlab = provider == "gitlab";
                url = host;
            }
        }
    }
    url.set_path(project);
    let mut parts = url.path_segments_mut().map_err(|_| text(NO_ORIGIN))?;
    if gitlab {
        parts.extend(["-", "releases", tag]);
    } else {
        parts.extend(["releases", "tag", tag]);
    }
    drop(parts);
    Ok(url)
}

pub(super) fn action(path: &str, op: &str, hash: &str, name: &str) -> Result<String, String> {
    validate_name(path, name, "tags")?;
    let reference = format!("refs/tags/{name}");
    let object = run(path, &["rev-parse", "--verify", &reference])?;
    let object = object.trim_end();
    if run(
        path,
        &["rev-parse", "--verify", &format!("{object}^{{commit}}")],
    )?
    .trim_end()
        != hash
    {
        return Err(text(STALE_PLAN).into());
    }
    if matches!(op, "tag-risk" | "remove-safe-tag") {
        let annotated = object != hash;
        let refs = run(
            path,
            &[
                "for-each-ref",
                "--contains",
                hash,
                "--format=%(refname)",
                "refs/heads/",
                "refs/remotes/",
                "refs/tags/",
            ],
        )?;
        let unique = !refs.lines().any(|r| r != reference);
        if op == "tag-risk" {
            return Ok(json!({"annotated":annotated,"unique":unique}).to_string());
        }
        if annotated || unique {
            return Err(text(STALE_PLAN).into());
        }
    }
    match op {
        "previous-tag" => previous(path, hash),
        "remove-tag" | "remove-safe-tag" => run(
            path,
            &["update-ref", "--no-deref", "-d", &reference, object],
        ),
        "push-tag" => run(
            path,
            &[
                "push",
                "--no-follow-tags",
                "origin",
                &format!("{object}:{reference}"),
            ],
        ),
        "archive" => export::archive(path, hash, name),
        "release" => {
            let url = release_url(&repo_action(path, "origin", "")?, name)?;
            webbrowser::open(url.as_str()).map_err(|e| e.to_string())?;
            Ok(url.to_string())
        }
        _ => Err(text(UNKNOWN_OP).into()),
    }
}
