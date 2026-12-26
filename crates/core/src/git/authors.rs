//! Map only presentation data. Cached Git records and commit objects stay unchanged.
use super::{repo, run, Commit};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::path::Path;

#[derive(Debug, Serialize, Deserialize)]
pub struct AuthorProfile {
    name: String,
    email: String,
    aliases: Vec<String>,
}

#[derive(Serialize)]
pub struct AuthorBook {
    version: i64,
    profiles: Vec<AuthorProfile>,
    pub authors: Vec<(String, String, usize)>,
}

fn key(path: &str) -> Result<String, String> {
    std::fs::canonicalize(path)
        .map(|p| p.to_string_lossy().into_owned())
        .map_err(|e| e.to_string())
}

fn database(file: &Path) -> Result<Connection, String> {
    let db = Connection::open(file).map_err(|e| e.to_string())?;
    db.execute_batch("CREATE TABLE IF NOT EXISTS authors(repo TEXT PRIMARY KEY, version INTEGER NOT NULL, profiles TEXT NOT NULL)").map_err(|e|e.to_string())?;
    Ok(db)
}

// Canonical repository paths are absolute and cannot collide with this key.
const GLOBAL: &str = "global";

fn scope_key(path: &str, global: bool) -> Result<String, String> {
    if global {
        Ok(GLOBAL.into())
    } else {
        key(path)
    }
}

fn load(path: &str, global: bool) -> Result<(i64, Vec<AuthorProfile>), String> {
    let Some(dir) = crate::shell::directory() else {
        return Ok((0, vec![]));
    };
    let file = dir.join("authors.sqlite3");
    if !file.exists() {
        return Ok((0, vec![]));
    }
    let db = database(&file)?;
    read_profiles(&db, &scope_key(path, global)?)
}

fn read_profiles(db: &Connection, scope: &str) -> Result<(i64, Vec<AuthorProfile>), String> {
    let row: Option<(i64, String)> = db
        .query_row(
            "SELECT version,profiles FROM authors WHERE repo=?1",
            [scope],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()
        .map_err(|e| e.to_string())?;
    match row {
        None => Ok((0, vec![])),
        Some((version, json)) => Ok((
            version,
            serde_json::from_str(&json).map_err(|e| e.to_string())?,
        )),
    }
}

fn save(
    db: &Connection,
    repo: &str,
    version: i64,
    profiles: &[AuthorProfile],
) -> Result<(), String> {
    let mut seen = HashSet::new();
    for p in profiles {
        if p.name.trim().is_empty()
            || p.name.contains(['<', '>'])
            || p.name.chars().any(char::is_control)
            || p.aliases.is_empty()
        {
            return Err("invalid_profile".into());
        }
        for address in std::iter::once(&p.email).chain(&p.aliases) {
            if address.is_empty()
                || address.contains(['<', '>'])
                || address.chars().any(|c| c.is_control() || c.is_whitespace())
                || !seen.insert(address.to_lowercase())
            {
                return Err("invalid_profile".into());
            }
        }
    }
    let json = serde_json::to_string(profiles).map_err(|e| e.to_string())?;
    let changed = if version == 0 {
        db.execute(
            "INSERT OR IGNORE INTO authors VALUES (?1,1,?2)",
            params![repo, json],
        )
    } else {
        db.execute(
            "UPDATE authors SET profiles=?2,version=version+1 WHERE repo=?1 AND version=?3",
            params![repo, json, version],
        )
    }
    .map_err(|e| e.to_string())?;
    if changed == 0 {
        return Err("authors_changed".into());
    }
    Ok(())
}

pub fn save_authors(
    path: &str,
    global: bool,
    version: i64,
    profiles: Vec<AuthorProfile>,
) -> Result<(), String> {
    repo(path)?;
    let dir = crate::shell::directory().ok_or("authors_storage")?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    save(
        &database(&dir.join("authors.sqlite3"))?,
        &scope_key(path, global)?,
        version,
        &profiles,
    )
}

fn contact(line: &str) -> Option<(&str, &str)> {
    let (name, email) = line.strip_suffix('>')?.rsplit_once('<')?;
    Some((name.trim_end(), email))
}

pub fn author_book(path: &str, global: bool) -> Result<AuthorBook, String> {
    repo(path)?;
    let (version, profiles) = load(path, global)?;
    let log = run(
        path,
        &[
            "shortlog",
            "-sne",
            "--exclude=refs/egit/undo/*",
            "--all",
            "--",
        ],
    )?;
    let authors = log
        .lines()
        .filter_map(|line| {
            let (count, author) = line.split_once('\t')?;
            let (name, email) = contact(author)?;
            Some((name.into(), email.into(), count.trim().parse().ok()?))
        })
        .collect();
    Ok(AuthorBook {
        version,
        profiles,
        authors,
    })
}

pub(super) fn apply(path: &str, rows: &mut [Commit]) -> Result<(), String> {
    if rows.is_empty() {
        return Ok(());
    }
    // Git resolves name-specific entries, mailmap.file and mailmap.blob.
    // Batch distinct identities within the Windows command line limit.
    let mut contacts = HashMap::new();
    for c in rows.iter() {
        let id = format!("{} <{}>", c.author, c.email);
        if !c.email.is_empty() && id.len() < 4096 && !id.contains(['\n', '\r']) {
            contacts.entry(id).or_insert(None);
        }
    }
    let mut ids = contacts
        .keys()
        .cloned()
        .collect::<Vec<_>>()
        .into_iter()
        .peekable();
    while ids.peek().is_some() {
        let mut batch = vec![];
        let mut size = 0;
        while let Some(id) = ids.next_if(|id| size + id.len() < 12000) {
            size += id.len() + 3;
            batch.push(id);
        }
        let mut args = vec!["check-mailmap", "--"];
        args.extend(batch.iter().map(String::as_str));
        let out = run(path, &args)?;
        for (id, line) in batch.into_iter().zip(out.lines()) {
            contacts.insert(id, contact(line).map(|(n, e)| (n.to_owned(), e.to_owned())));
        }
    }
    let (_, global) = load(path, true).unwrap_or_default();
    let (_, local) = load(path, false).unwrap_or_default();
    resolve(rows, &contacts, &global, &local);
    Ok(())
}

fn resolve(
    rows: &mut [Commit],
    contacts: &HashMap<String, Option<(String, String)>>,
    global: &[AuthorProfile],
    local: &[AuthorProfile],
) {
    let mut members = HashMap::new();
    // A local exception replaces a conflicting group as a whole; never join
    // unrelated groups transitively through an overlapping address.
    for (is_global, profiles) in [(false, local), (true, global)] {
        for p in profiles {
            let addresses = std::iter::once(&p.email).chain(&p.aliases);
            if is_global
                && addresses
                    .clone()
                    .any(|e| members.contains_key(&e.to_lowercase()))
            {
                continue;
            }
            for email in addresses {
                members.insert(email.to_lowercase(), (is_global, p));
            }
        }
    }
    for c in rows {
        let id = format!("{} <{}>", c.author, c.email);
        let (name, email) = contacts
            .get(&id)
            .and_then(Option::as_ref)
            .map(|(n, e)| (n, e))
            .unwrap_or((&c.author, &c.email));
        let owner = members
            .get(&email.to_lowercase())
            .or_else(|| members.get(&c.email.to_lowercase()));
        let (name, primary) = owner
            .map(|(_, p)| (&p.name, &p.email))
            .unwrap_or((name, email));
        let mut seen = HashSet::from([c.email.to_lowercase()]);
        if let Some((is_global, p)) = owner {
            c.global_profile = *is_global;
            for address in std::iter::once(&p.email).chain(&p.aliases) {
                let k = address.to_lowercase();
                if seen.insert(k) {
                    c.linked_emails.push(address.clone());
                }
            }
        }
        if seen.insert(email.to_lowercase()) {
            c.linked_emails.push(email.clone());
        }
        if name != &c.author || primary != &c.email {
            c.mapped_email = email.clone();
            let (name, primary) = (name.clone(), primary.clone());
            c.original_author = std::mem::replace(&mut c.author, name);
            c.original_email = std::mem::replace(&mut c.email, primary);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn global_rules_survive_reopen_and_local_overrides_are_isolated() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("authors.db");
        let db = database(&file).unwrap();
        let profile = |email: &str| AuthorProfile {
            name: "Alex".into(),
            email: email.into(),
            aliases: vec!["old@example.org".into()],
        };
        save(&db, GLOBAL, 0, &[profile("main@example.org")]).unwrap();
        save(&db, "repo-a", 0, &[profile("work@example.org")]).unwrap();
        drop(db);
        let db = database(&file).unwrap();
        let (_, global) = read_profiles(&db, GLOBAL).unwrap();
        for (repo, expected) in [
            ("repo-a", "work@example.org"),
            ("repo-b", "main@example.org"),
        ] {
            let (_, local) = read_profiles(&db, repo).unwrap();
            let mut rows = super::super::parse_commits(
                "aaa\0\0Raw\0date\0title\0\0OLD@example.org\0",
                "",
                &mut vec![],
            );
            resolve(&mut rows, &HashMap::new(), &global, &local);
            assert_eq!(rows[0].original_email, "OLD@example.org");
            assert_eq!(rows[0].linked_emails, [expected]);
            assert_eq!(rows[0].global_profile, repo == "repo-b");
        }
    }
    #[test]
    fn local_profiles_override_mapped_contacts_without_changing_original() {
        let db = Connection::open_in_memory().unwrap();
        db.execute_batch(
            "CREATE TABLE authors(repo TEXT PRIMARY KEY, version INTEGER, profiles TEXT)",
        )
        .unwrap();
        let mut profiles = vec![AuthorProfile {
            name: "Primary".into(),
            email: "main@test".into(),
            aliases: vec!["alias@test".into()],
        }];
        save(&db, "repo", 0, &profiles).unwrap();
        assert!(save(&db, "repo", 0, &profiles).is_err());
        let mut rows =
            super::super::parse_commits("aaa\0\0Raw\0date\0title\0\0old@test\0", "", &mut vec![]);
        resolve(
            &mut rows,
            &HashMap::from([(
                "Raw <old@test>".into(),
                Some(("Mapped".into(), "Alias@test".into())),
            )]),
            &[],
            &profiles,
        );
        assert_eq!(rows[0].email, "main@test");
        assert_eq!(rows[0].original_email, "old@test");
        assert_eq!(rows[0].mapped_email, "Alias@test");
        profiles[0].aliases.push("MAIN@test".into());
        assert!(save(&db, "repo", 1, &profiles).is_err());
        save(&db, "repo", 1, &[]).unwrap();
    }
}
