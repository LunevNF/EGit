use super::{authorize, Account, Server};
use base64::{engine::general_purpose::STANDARD, Engine};
use reqwest::{
    blocking::{Client, RequestBuilder},
    redirect::Policy,
    Url,
};
use rusqlite::{params, Connection};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{io::Read, time::Duration};

fn read(call: RequestBuilder, limit: u64) -> Option<Vec<u8>> {
    let response = call.timeout(Duration::from_secs(6)).send().ok()?;
    if !response.status().is_success() || response.content_length().is_some_and(|n| n > limit) {
        return None;
    }
    let mut bytes = vec![];
    response.take(limit + 1).read_to_end(&mut bytes).ok()?;
    (bytes.len() as u64 <= limit).then_some(bytes)
}

fn avatar_url(host: &str, value: &str) -> Option<Url> {
    let base = Url::parse(host).ok()?;
    let url = base.join(value).ok()?;
    let github = host == "https://github.com"
        && url.host_str() == Some("avatars.githubusercontent.com")
        && url.port().is_none();
    (url.scheme() == "https"
        && url.username().is_empty()
        && url.password().is_none()
        && (url.origin() == base.origin() || github))
        .then_some(url)
}

fn image_kind(bytes: &[u8]) -> Option<&'static str> {
    let kind = if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        "png"
    } else if bytes.starts_with(b"\xff\xd8\xff") {
        "jpeg"
    } else if bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WEBP") {
        "webp"
    } else if bytes.starts_with(b"GIF89a") || bytes.starts_with(b"GIF87a") {
        "gif"
    } else {
        return None;
    };
    Some(kind)
}

fn image(bytes: &[u8]) -> Option<String> {
    let kind = image_kind(bytes)?;
    Some(format!(
        "data:image/{kind};base64,{}",
        STANDARD.encode(bytes)
    ))
}

const WEEK: i64 = 7 * 86400;

fn cache_key(path: &str, email: &str, hash: &str, gravatar: bool) -> String {
    let email = email.trim().to_lowercase();
    let author = if email.is_empty() { hash } else { &email };
    crate::hex(&Sha256::digest(format!(
        "direct-v2\0{path}\0{gravatar}\0{author}"
    )))
}

fn database() -> Option<Connection> {
    let dir = crate::catalog::cache_dir()?;
    std::fs::create_dir_all(&dir).ok()?;
    open_cache(&dir.join("avatars.sqlite3"))
}

fn open_cache(file: &std::path::Path) -> Option<Connection> {
    let db = Connection::open(file).ok()?;
    db.busy_timeout(Duration::from_millis(300)).ok()?;
    db.execute_batch(
        "CREATE TABLE IF NOT EXISTS photos (
        id TEXT PRIMARY KEY, photo BLOB NOT NULL, saved INTEGER NOT NULL
    )",
    )
    .ok()?;
    Some(db)
}

fn lookup(db: &Connection, key: &str) -> Option<(String, bool)> {
    let (bytes, age): (Vec<u8>, i64) = db
        .query_row(
            "SELECT photo, unixepoch()-saved FROM photos WHERE id=?1 AND length(photo)<=524288",
            [key],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .ok()?;
    Some((image(&bytes)?, !(0..WEEK).contains(&age)))
}

pub fn cached_avatar(
    path: &str,
    email: &str,
    hash: &str,
    gravatar: bool,
) -> Option<(String, bool)> {
    lookup(&database()?, &cache_key(path, email, hash, gravatar))
}

fn save(db: &Connection, key: &str, bytes: &[u8]) -> rusqlite::Result<()> {
    let tx = db.unchecked_transaction()?;
    tx.execute(
        "INSERT OR REPLACE INTO photos VALUES (?1,?2,unixepoch())",
        params![key, bytes],
    )?;
    // Keep stale photos available offline, bounding disk use by age of insertion.
    tx.execute("DELETE FROM photos WHERE rowid IN (SELECT rowid FROM photos ORDER BY rowid DESC LIMIT -1 OFFSET 512)", [])?;
    tx.commit()
}

// Resolve the linked account by SHA, without sending local author names or emails.
pub fn commit_avatar(path: &str, hash: &str, gravatar: bool) -> Option<String> {
    let commit = crate::commit_details(path, hash).ok()?;
    if commit.hash != hash {
        return None;
    }
    let mut client = None;
    resolve_avatar(
        path,
        &commit,
        gravatar,
        database().as_ref(),
        |email, direct| {
            direct
                .then(|| provider_avatar(path, hash))
                .flatten()
                .or_else(|| {
                    primary_commit(path, email)
                        .filter(|id| id != hash)
                        .and_then(|id| provider_avatar(path, &id))
                })
                .or_else(|| {
                    if !gravatar {
                        return None;
                    }
                    let url = gravatar_url(email)?;
                    if client.is_none() {
                        client = Client::builder().redirect(Policy::none()).build().ok();
                    }
                    let bytes = read(client.as_ref()?.get(url), 512 * 1024)?;
                    image_kind(&bytes)?;
                    Some(bytes)
                })
        },
    )
}

fn resolve_avatar(
    path: &str,
    commit: &crate::Commit,
    gravatar: bool,
    db: Option<&Connection>,
    mut fetch: impl FnMut(&str, bool) -> Option<Vec<u8>>,
) -> Option<String> {
    let hash = &commit.hash;
    let original = if commit.original_email.is_empty() {
        &commit.email
    } else {
        &commit.original_email
    };
    let mut stale = None;
    for email in std::iter::once(original).chain(&commit.linked_emails) {
        let direct = email == original;
        let key = cache_key(path, email, hash, gravatar);
        // Only explicitly global groups may reuse an address's photo across checkouts.
        let shared = commit
            .global_profile
            .then(|| cache_key("\0global", email, hash, gravatar));
        if let Some(db) = db {
            for id in std::iter::once(&key).chain(shared.iter()) {
                if let Some((src, expired)) = lookup(db, id) {
                    if !expired {
                        return Some(src);
                    }
                    if stale.is_none() {
                        stale = Some(src)
                    }
                }
            }
        }
        if let Some(bytes) = fetch(email, direct) {
            if let Some(db) = db {
                let _ = save(db, &key, &bytes);
                if let Some(shared) = shared {
                    let _ = save(db, &shared, &bytes);
                }
            }
            return image(&bytes);
        }
        if stale.is_some() {
            return stale;
        }
    }
    None
}

fn primary_commit(path: &str, email: &str) -> Option<String> {
    if email.is_empty() || email.len() > 512 || email.contains(['<', '>', '\n', '\r']) {
        return None;
    }
    let pattern = format!("--author=<{email}>");
    let id = crate::git::run(
        path,
        &[
            "log",
            "--remotes",
            "--no-use-mailmap",
            "--fixed-strings",
            "--regexp-ignore-case",
            &pattern,
            "-1",
            "--format=%H",
            "--",
        ],
    )
    .ok()?;
    let id = id.trim();
    (!id.is_empty()).then(|| id.to_owned())
}

fn gravatar_url(email: &str) -> Option<String> {
    let email = email.trim().to_lowercase();
    let (name, domain) = email.split_once('@')?;
    if name.is_empty() || domain.is_empty() || email.contains(char::is_whitespace) {
        return None;
    }
    let hash = crate::hex(&Sha256::digest(email.as_bytes()));
    Some(format!("https://gravatar.com/avatar/{hash}?s=64&d=404"))
}

fn provider_avatar(path: &str, hash: &str) -> Option<Vec<u8>> {
    let repo = crate::repo_profile(path).ok()?;
    let account = Account::parse(&repo.provider).ok()?;
    let server = Server::load(account).ok()?;
    if repo.project.is_empty() {
        return None;
    }
    let client = server.client().ok()?;
    let (oauth, token) = server.credentials(&client).ok()?;
    let host = &server.profile.host;
    let api = &server.api;
    let project = &repo.project;
    let (call, pointer) = match account.provider {
        "gitlab" => {
            let query = "query Avatar($path: ID!, $sha: String!) {
              project(fullPath: $path) { repository { commit(ref: $sha) { author { avatarUrl } } } }
            }";
            let call = client.post(format!("{host}/api/graphql")).json(&json!({
                "query":query,"variables":{"path":project,"sha":hash}
            }));
            (call, "/data/project/repository/commit/author/avatarUrl")
        }
        "github" | "forgejo" => {
            if project.split('/').count() != 2
                || project.split('/').any(|p| {
                    p.is_empty()
                        || matches!(p, "." | "..")
                        || !p
                            .bytes()
                            .all(|c| c.is_ascii_alphanumeric() || b"-_.".contains(&c))
                })
            {
                return None;
            }
            let route = if account.provider == "github" {
                "commits"
            } else {
                "git/commits"
            };
            let call = client
                .get(format!("{api}/repos/{project}/{route}/{hash}"))
                .query(&[("per_page", "1"), ("stat", "false"), ("files", "false")]);
            (call, "/author/avatar_url")
        }
        _ => return None,
    };
    let bytes = read(
        authorize(call, account.provider, oauth, &token),
        2 * 1024 * 1024,
    )?;
    let data: Value = serde_json::from_slice(&bytes).ok()?;
    let mut url = avatar_url(host, data.pointer(pointer)?.as_str()?)?;
    if url.host_str() == Some("avatars.githubusercontent.com") {
        url.query_pairs_mut().append_pair("s", "64");
    }
    // Never forward API credentials to image endpoints or follow redirects.
    let bytes = read(client.get(url), 512 * 1024)?;
    image_kind(&bytes)?;
    Some(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn address_priority_and_cache_isolation() {
        let dir = tempfile::tempdir().unwrap();
        let db = open_cache(&dir.path().join("avatars")).unwrap();
        let c = crate::Commit {
            hash: "abc".into(),
            original_email: "old@example.org".into(),
            email: "main@example.org".into(),
            linked_emails: vec!["main@example.org".into(), "third@example.org".into()],
            global_profile: true,
            author: String::new(),
            original_author: String::new(),
            mapped_email: String::new(),
            date: String::new(),
            refs: String::new(),
            parents: vec![],
            title: String::new(),
            lane: 0,
            edges: vec![],
        };
        let main = b"GIF89amain";
        let own = b"GIF89aown";
        let first = resolve_avatar("a", &c, true, Some(&db), |email, direct| {
            assert_eq!(direct, email == c.original_email);
            (email == c.email).then(|| main.to_vec())
        });
        assert_eq!(first, image(main));
        assert!(lookup(&db, &cache_key("a", &c.original_email, &c.hash, true)).is_none());
        let next = resolve_avatar("b", &c, true, Some(&db), |_, direct| {
            assert!(direct);
            Some(own.to_vec())
        });
        assert_eq!(next, image(own));
        assert_eq!(
            resolve_avatar("b", &c, true, Some(&db), |_, _| panic!()),
            image(own)
        );
        assert_eq!(
            resolve_avatar("b", &c, false, None, |email, _| (email
                == "third@example.org")
                .then(|| main.to_vec())),
            image(main)
        );
    }

    #[test]
    fn persistent_photo_expiry_and_isolation() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("test.db");
        let db = open_cache(&file).unwrap();
        let key = cache_key("repo", " A@B ", "1", true);
        assert_eq!(key, cache_key("repo", "a@b", "2", true));
        assert_ne!(key, cache_key("repo", "a@b", "1", false));
        assert_ne!(key, cache_key("repo", "secondary@b", "1", true));
        assert_ne!(key, cache_key("other", "a@b", "1", true));
        let photo = b"GIF89atest";
        save(&db, &key, photo).unwrap();
        drop(db);
        let db = open_cache(&file).unwrap();
        assert_eq!(lookup(&db, &key), Some((image(photo).unwrap(), false)));
        db.execute("UPDATE photos SET saved=saved-604800", [])
            .unwrap();
        assert_eq!(lookup(&db, &key), Some((image(photo).unwrap(), true)));
        save(&db, &key, b"bad").unwrap();
        assert!(lookup(&db, &key).is_none());
    }

    #[test]
    fn gravatar_normalizes_email_and_requests_no_placeholder() {
        let url = gravatar_url(" Example@Example.Org ").unwrap();
        assert_eq!(Some(url.clone()), gravatar_url("example@example.org"));
        assert!(!url.contains("example"));
        assert!(url.ends_with("?s=64&d=404"));
        assert!(gravatar_url("").is_none());
    }
    #[test]
    fn restrict_avatar_sources_and_formats() {
        let host = "https://git.example.org";
        assert!(avatar_url(host, "/uploads/42.png").is_some());
        assert!(avatar_url(host, "//other.example.org/avatar").is_none());
        assert!(avatar_url(host, "http://git.example.org/photo").is_none());
        assert!(avatar_url(host, "https://user@git.example.org/image").is_none());
        let cdn = "https://avatars.githubusercontent.com/u/42";
        assert!(avatar_url("https://github.com", cdn).is_some());
        assert!(avatar_url(host, cdn).is_none());
        assert!(image(b"<svg></svg>").is_none());
        assert!(image(b"\xff\xd8\xff")
            .unwrap()
            .starts_with("data:image/jpeg;base64,"));
    }
}
