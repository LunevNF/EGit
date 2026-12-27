//! Display-only status snapshots. Never store operation tickets, remote URLs,
//! file lists or error output. A missing or unreadable cache is a cache miss.
use super::ProjectStatus;
use crate::catalog::cache_dir;
use rusqlite::{params, Connection, OpenFlags};
use std::fs;
use std::path::Path;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

fn key(path: &str) -> Option<String> {
    let path = std::path::absolute(path).ok()?;
    let text = path.to_str()?;
    #[cfg(windows)]
    return Some(
        text.replace('/', "\\")
            .trim_end_matches('\\')
            .to_lowercase(),
    );
    #[cfg(not(windows))]
    Some(text.to_owned())
}

fn open(dir: &Path, write: bool) -> Option<Connection> {
    let flags = if write {
        let mut builder = fs::DirBuilder::new();
        #[cfg(unix)]
        {
            use std::os::unix::fs::DirBuilderExt;
            builder.mode(0o700);
        }
        builder.recursive(true).create(dir).ok()?;
        OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_CREATE
    } else {
        OpenFlags::SQLITE_OPEN_READ_ONLY
    };
    let file = dir.join("status.sqlite3");
    if fs::symlink_metadata(&file).is_ok_and(|m| !m.is_file() || crate::catalog::linked(&m)) {
        return None;
    }
    let db = Connection::open_with_flags(file, flags | OpenFlags::SQLITE_OPEN_NOFOLLOW).ok()?;
    db.busy_timeout(Duration::from_millis(if write { 250 } else { 40 }))
        .ok()?;
    Some(db)
}

pub(super) fn remember(path: &str, status: &ProjectStatus, started: SystemTime) {
    if let Some(dir) = cache_dir() {
        let _ = store(&dir, path, status, started);
    }
}

fn store(dir: &Path, path: &str, s: &ProjectStatus, started: SystemTime) -> Option<()> {
    let id = key(path)?;
    let timestamp = i64::try_from(started.duration_since(UNIX_EPOCH).ok()?.as_micros()).ok()?;
    let db = open(dir, true)?;
    db.execute_batch(
        "CREATE TABLE IF NOT EXISTS summary (
        path TEXT PRIMARY KEY, checked INTEGER NOT NULL, branch TEXT NOT NULL,
        changed INTEGER, activity INTEGER, conflicts INTEGER, ahead INTEGER,
        behind INTEGER, upstream TEXT, gone INTEGER, filters INTEGER
    ) WITHOUT ROWID;",
    )
    .ok()?;
    if db.prepare("SELECT branches FROM summary LIMIT 0").is_err() {
        db.execute_batch("ALTER TABLE summary ADD COLUMN branches TEXT")
            .ok()?;
    }
    if db
        .prepare("SELECT has_remote FROM summary LIMIT 0")
        .is_err()
    {
        db.execute_batch("ALTER TABLE summary ADD COLUMN has_remote INTEGER")
            .ok()?;
    }
    // A slow check from another window must not overwrite a newer result.
    db.execute(
        "INSERT INTO summary VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(path) DO UPDATE SET checked=excluded.checked, branch=excluded.branch,
        changed=excluded.changed, activity=excluded.activity, conflicts=excluded.conflicts,
        ahead=excluded.ahead, behind=excluded.behind, upstream=excluded.upstream,
        gone=excluded.gone, filters=excluded.filters, branches=excluded.branches, has_remote=excluded.has_remote WHERE excluded.checked >= summary.checked",
        params![
            id,
            timestamp,
            s.branch,
            s.changed as i64,
            s.activity as i64,
            s.conflicts as i64,
            s.ahead as i64,
            s.behind as i64,
            s.upstream,
            s.upstream_gone,
            s.filters_disabled, serde_json::to_string(&s.other_branches).ok()?, s.has_remote
        ],
    )
    .ok()?;
    Some(())
}

/// Return one entry per path in input order without opening repositories.
pub fn cached_statuses(paths: &[String]) -> Vec<Option<ProjectStatus>> {
    cache_dir()
        .and_then(|dir| load(&dir, paths))
        .unwrap_or_else(|| vec![None; paths.len()])
}

fn load(dir: &Path, paths: &[String]) -> Option<Vec<Option<ProjectStatus>>> {
    let db = open(dir, false)?;
    let tx = db.unchecked_transaction().ok()?;
    let remote = if tx.prepare("SELECT has_remote FROM summary LIMIT 0").is_ok() {
        "has_remote"
    } else {
        "NULL"
    };
    let branches = if tx.prepare("SELECT branches FROM summary LIMIT 0").is_ok() {
        "branches"
    } else {
        "NULL"
    };
    let mut query = tx
        .prepare(&format!(
            "SELECT checked,branch,changed,activity,conflicts,ahead,
        behind,upstream,gone,filters,{branches},{remote} FROM summary WHERE path=?"
        ))
        .ok()?;
    Some(
        paths
            .iter()
            .map(|path| {
                query
                    .query_row([key(path)?], |row| {
                        Ok(ProjectStatus {
                            cached_at: Some(row.get::<_, i64>(0)?.max(0) as u64 / 1_000_000),
                            branch: row.get(1)?,
                            changed: row.get::<_, u32>(2)? as usize,
                            other_branches: row
                                .get::<_, Option<String>>(10)?
                                .and_then(|v| serde_json::from_str(&v).ok())
                                .unwrap_or_default(),
                            activity: row.get::<_, i64>(3)?.max(0) as u64,
                            conflicts: row.get::<_, u32>(4)? as usize,
                            ahead: row.get::<_, u32>(5)? as usize,
                            behind: row.get::<_, u32>(6)? as usize,
                            upstream: row.get(7)?,
                            upstream_gone: row.get(8)?,
                            filters_disabled: row.get(9)?,
                            remote: None,
                            has_remote: row.get(11)?,
                            fetch_id: None,
                            pull_id: None,
                            push_id: None,
                        })
                    })
                    .ok()
            })
            .collect(),
    )
}

#[test]
fn offline_status_is_ordered_display_only_and_never_regresses() {
    let dir = tempfile::tempdir().unwrap();
    let paths = vec!["other".into(), "пример".into(), "пример".into()];
    assert!(load(dir.path(), &paths).is_none());
    let mut s = ProjectStatus {
        cached_at: None,
        branch: "feature/a".into(),
        changed: 3,
        activity: 100,
        other_branches: vec![],
        conflicts: 1,
        ahead: 2,
        behind: 4,
        upstream: Some("origin/a".into()),
        upstream_gone: false,
        remote: Some("private".into()),
        has_remote: Some(true),
        fetch_id: Some("fetch-ticket".into()),
        pull_id: Some("pull-ticket".into()),
        push_id: Some("push-ticket".into()),
        filters_disabled: true,
    };
    store(
        dir.path(),
        &paths[1],
        &s,
        UNIX_EPOCH + Duration::from_secs(123),
    )
    .unwrap();
    s.changed = 99;
    store(
        dir.path(),
        &paths[1],
        &s,
        UNIX_EPOCH + Duration::from_secs(122),
    )
    .unwrap();
    let rows = load(dir.path(), &paths).unwrap();
    assert!(rows[0].is_none());
    for r in rows[1..].iter().map(|v| v.as_ref().unwrap()) {
        assert_eq!(r.has_remote, Some(true));
        assert_eq!(r.cached_at, Some(123));
        assert_eq!((r.changed, r.conflicts, r.ahead, r.behind), (3, 1, 2, 4));
        assert_eq!(r.branch, s.branch);
        assert!(
            r.remote.is_none()
                && r.fetch_id.is_none()
                && r.pull_id.is_none()
                && r.push_id.is_none()
        );
    }
    assert!(
        !String::from_utf8_lossy(&fs::read(dir.path().join("status.sqlite3")).unwrap())
            .contains("ticket")
    );
}
