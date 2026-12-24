//! Per-checkout API profile. Never read an OAuth profile name from repository config.
use crate::action;
use crate::hosting::{account_profiles, AccountSummary as Profile};
use crate::i18n::{hosting::NO_CONFIG, text};
use reqwest::Url;
use rusqlite::{Connection, OptionalExtension};
use serde::Serialize;
use std::fs;

#[derive(Default, Serialize)]
pub struct RepoProfile {
    pub provider: String,
    pub project: String,
    pub explicit: bool,
}

fn profiles() -> Result<Vec<Profile>, String> {
    let mut list = Vec::new();
    for kind in ["github", "gitlab", "forgejo"] {
        list.extend(account_profiles(kind)?);
    }
    Ok(list)
}

pub(crate) fn remote_url(origin: &str) -> Option<Url> {
    let remote = if let Some(s) = origin.strip_prefix("git@") {
        let (domain, path) = s.split_once(':')?;
        Url::parse(&format!("ssh://{domain}/{path}")).ok()?
    } else {
        Url::parse(origin).ok()?
    };
    Some(remote)
}

fn project(origin: &str, host: &str) -> Option<String> {
    let host = Url::parse(host).ok()?;
    let remote = remote_url(origin)?;
    if remote.host_str() != host.host_str()
        || !(remote.scheme() == "ssh" || remote.origin() == host.origin())
    {
        return None;
    }
    let path = remote
        .path()
        .strip_prefix(host.path().trim_end_matches('/'))?
        .strip_prefix('/')?;
    let path = path.strip_suffix(".git").unwrap_or(path);
    (path.contains('/') && !path.starts_with('/')).then(|| path.to_owned())
}

fn store() -> Result<Connection, String> {
    let dir = crate::shell::directory().ok_or(text(NO_CONFIG))?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let db = Connection::open(dir.join("accounts.sqlite3")).map_err(|e| e.to_string())?;
    db.execute_batch("CREATE TABLE IF NOT EXISTS bindings (path TEXT PRIMARY KEY, origin TEXT NOT NULL, provider TEXT NOT NULL, host TEXT NOT NULL)").map_err(|e|e.to_string())?;
    Ok(db)
}

fn checkout(path: &str) -> Result<String, String> {
    crate::git::repo(path)?;
    let id = fs::canonicalize(path)
        .map_err(|e| e.to_string())?
        .display()
        .to_string();
    Ok(if cfg!(windows) { id.to_lowercase() } else { id })
}

pub fn bind_account(path: &str, provider: &str) -> Result<(), String> {
    let id = checkout(path)?;
    let db = store()?;
    if provider.is_empty() {
        db.execute("DELETE FROM bindings WHERE path=?1", [id])
            .map_err(|e| e.to_string())?;
        return Ok(());
    }
    let origin = action(path, "origin", "")?;
    let profile = profiles()?
        .into_iter()
        .find(|p| p.provider == provider && project(&origin, &p.host).is_some())
        .ok_or(text([
            "Account server does not match origin",
            "Сервер аккаунта не совпадает с origin",
            "账户服务器与 origin 不匹配",
            "Kontoserver passt nicht zu origin",
            "Serveur différent de celui d’origin",
            "خادم الحساب لا يطابق origin",
            "El servidor no coincide con origin",
        ]))?;
    db.execute(
        "INSERT OR REPLACE INTO bindings VALUES(?1,?2,?3,?4)",
        [&id, &origin, provider, &profile.host],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

fn resolve(origin: &str, profiles: Vec<Profile>, saved: Option<(String, String)>) -> RepoProfile {
    let mut choices = profiles
        .into_iter()
        .filter_map(|p| Some((project(origin, &p.host)?, p)))
        .collect::<Vec<_>>();
    if let Some((id, server)) = &saved {
        choices.retain(|(_, p)| &p.provider == id && &p.host == server);
    } else if choices.len() > 1 {
        choices.retain(|(_, p)| p.connected);
    }
    if choices.len() != 1 {
        return RepoProfile::default();
    }
    let (project, p) = choices.remove(0);
    RepoProfile {
        provider: p.provider,
        project,
        explicit: saved.is_some(),
    }
}

pub fn repo_profile(path: &str) -> Result<RepoProfile, String> {
    let id = checkout(path)?;
    let Ok(origin) = action(path, "origin", "") else {
        return Ok(RepoProfile::default());
    };
    let saved = store()?
        .query_row(
            "SELECT provider,host FROM bindings WHERE path=?1 AND origin=?2",
            [&id, &origin],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()
        .map_err(|e| e.to_string())?;
    Ok(resolve(&origin, profiles()?, saved))
}

pub fn repo_account(path: &str) -> Result<String, String> {
    Ok(repo_profile(path)?.provider)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn exact_origin_and_ambiguous_accounts() {
        let host = "https://git.example/git";
        assert_eq!(
            project("https://git.example/git/a/b/c.git", host).as_deref(),
            Some("a/b/c")
        );
        for other in [
            "https://git.example.evil/git/a/b",
            "https://git.example:9443/git/a/b",
            "https://git.example/git2/a/b",
        ] {
            assert!(project(other, host).is_none());
        }
        let origin = "git@git.example:git/a/b.git";
        let options = || {
            ["gitlab", "gitlab:work"]
                .map(|id| Profile {
                    provider: id.into(),
                    host: host.into(),
                    connected: true,
                })
                .to_vec()
        };
        assert_eq!(resolve(origin, options(), None).provider, "");
        let account = resolve(origin, options(), Some(("gitlab:work".into(), host.into())));
        assert_eq!(account.provider, "gitlab:work");
        assert!(account.explicit);
        assert_eq!(account.project, "a/b");
    }
}
