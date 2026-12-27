//! Discovery reads only directory entries and bounded local Git metadata. It never runs Git.
//! A cached project is a navigation hint, not permission to execute commands.
mod exclusions;
pub use exclusions::Exclusions;
mod providers;
use crate::i18n::{client, format_message, text};
use providers::Providers;
use rusqlite::{params, Connection, OpenFlags};
use serde::Serialize;
use std::env;
use std::fs::{self, File, Metadata};
use std::io::{self, Read};
use std::path::{Component, Path, PathBuf};
use std::sync::{
    atomic::{AtomicBool, AtomicUsize, Ordering},
    mpsc,
};
use std::thread;
use std::time::{Duration, Instant};

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Project {
    pub name: String,
    pub path: String,
    pub branch: String,
    pub kind: String,
    pub activity: u64,
    pub provider: Option<String>,
}

pub(crate) fn linked(meta: &Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        // FILE_ATTRIBUTE_REPARSE_POINT also covers junctions.
        if meta.file_attributes() & 0x400 != 0 {
            return true;
        }
    }
    meta.is_symlink()
}

fn plain(path: &Path) -> Option<Metadata> {
    fs::symlink_metadata(path).ok().filter(|m| !linked(m))
}

fn directory(path: &Path) -> bool {
    plain(path).is_some_and(|m| m.is_dir())
}

fn regular(path: &Path) -> bool {
    plain(path).is_some_and(|m| m.is_file())
}

fn plain_chain(path: &Path) -> bool {
    // Check ancestors from the volume down, not the other way around.
    let mut prefix = PathBuf::new();
    for part in path.components() {
        prefix.push(part);
        if !matches!(part, Component::Prefix(_)) && !directory(&prefix) {
            return false;
        }
    }
    true
}

fn local_path(path: &Path) -> Option<PathBuf> {
    let mut result = PathBuf::new();
    for part in path.components() {
        match part {
            #[cfg(windows)]
            Component::Prefix(prefix)
                if !matches!(
                    prefix.kind(),
                    std::path::Prefix::Disk(_) | std::path::Prefix::VerbatimDisk(_)
                ) =>
            {
                return None
            }
            Component::ParentDir => {
                result.pop();
            }
            Component::CurDir => {}
            other => result.push(other),
        }
    }
    result.is_absolute().then_some(result)
}

fn root_path(root: &str) -> Result<PathBuf, String> {
    if root.is_empty() {
        return Err(text(client::SEARCH_ROOT).into());
    }
    let path = std::path::absolute(root).map_err(|e| e.to_string())?;
    let path = local_path(&path).ok_or(text(client::LOCAL_FOLDER))?;
    if path.iter().any(|name| name.eq_ignore_ascii_case(".git")) {
        return Err(text(client::DOT_GIT).into());
    }
    Ok(path)
}

pub(crate) fn folder_parent(parent: &str) -> Result<PathBuf, String> {
    let path = root_path(parent)?;
    if !plain_chain(&path) {
        return Err(format_message(client::FOLDER_LINK, &[&path.display()]));
    }
    Ok(path)
}

/// Read one level on demand, independently of repository discovery.
pub fn folders(parent: &str) -> Result<Vec<String>, String> {
    let path = folder_parent(parent)?;
    let mut result = Vec::new();
    for entry in fs::read_dir(path).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        if entry.file_name().eq_ignore_ascii_case(".git")
            || !entry.file_type().is_ok_and(|t| t.is_dir())
            || !directory(&entry.path())
        {
            continue;
        }
        if let Ok(path) = entry.path().into_os_string().into_string() {
            result.push(path);
        }
    }
    result.sort_unstable();
    Ok(result)
}

/// Detect new repositories when navigating an old index, without running a recursive scan.
pub fn folder_listing(parent: &str) -> Result<(Vec<String>, Vec<Project>), String> {
    let path = folder_parent(parent)?;
    let paths = folders(parent)?;
    let hosts = Providers::load();
    let mut found = Vec::new();
    for dir in std::iter::once(path.as_path()).chain(paths.iter().map(Path::new)) {
        if let Some((kind, branch, activity, provider)) = identify_git(dir, &path, &hosts) {
            found.push(Project {
                name: dir
                    .file_name()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .into_owned(),
                path: dir.to_string_lossy().into_owned(),
                branch: branch.unwrap_or_else(|| "?".into()),
                kind: kind.into(),
                activity: activity.max(modified(dir)),
                provider,
            });
        }
    }
    Ok((paths, found))
}

pub fn create_folder(parent: &str, name: &str) -> Result<String, String> {
    let parent = folder_parent(parent)?;
    if name.trim().is_empty()
        || name.ends_with(['.', ' '])
        || name.contains(['/', '\\', ':'])
        || name.chars().any(char::is_control)
        || name.eq_ignore_ascii_case(".git")
        || !matches!(
            Path::new(name).components().next(),
            Some(Component::Normal(_))
        )
    {
        return Err(text(client::LOCAL_FOLDER).into());
    }
    let path = parent.join(name);
    fs::create_dir(&path).map_err(|e| e.to_string())?;
    Ok(path.display().to_string())
}

fn marker(path: &Path) -> Option<String> {
    if !regular(path) {
        return None;
    }
    let mut line = String::new();
    File::open(path)
        .ok()?
        .take(4097)
        .read_to_string(&mut line)
        .ok()?;
    if line.len() > 4096 || line.contains('\0') {
        return None;
    }
    line.truncate(line.trim_end_matches(['\r', '\n']).len());
    Some(line)
}

fn branch(path: &Path) -> Option<String> {
    let head = marker(&path.join("HEAD"))?;
    if let Some(name) = head.strip_prefix("ref: refs/heads/") {
        if !name.is_empty() && !name.chars().any(|c| c.is_control() || c.is_whitespace()) {
            return Some(name.to_string());
        }
    }
    if matches!(head.len(), 40 | 64) && head.bytes().all(|c| c.is_ascii_hexdigit()) {
        return Some(format!("@{}", &head[..12]));
    }
    None
}

fn database(path: &Path) -> bool {
    directory(&path.join("objects")) && directory(&path.join("refs"))
}

fn modified(path: &Path) -> u64 {
    plain(path)
        .and_then(|m| m.modified().ok())
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map_or(0, |d| d.as_secs())
}

fn head_activity(git: &Path) -> u64 {
    let logs = git.join("logs");
    let head = modified(&git.join("HEAD"));
    if directory(&logs) {
        head.max(modified(&logs.join("HEAD")))
    } else {
        head
    }
}

pub(crate) fn repository_activity(root: &Path, bare: bool) -> u64 {
    let git = if bare {
        root.to_path_buf()
    } else {
        root.join(".git")
    };
    let activity = modified(root);
    if directory(&git) {
        activity.max(head_activity(&git))
    } else {
        activity
    }
}

pub(crate) fn file_activity(root: &Path, relative: &[u8], deleted: bool) -> u64 {
    let Ok(name) = std::str::from_utf8(relative) else {
        return 0;
    };
    let mut path = root.to_path_buf();
    for component in Path::new(name).components() {
        let Component::Normal(part) = component else {
            return 0;
        };
        if !directory(&path) {
            return 0;
        }
        path.push(part);
        if deleted
            && fs::symlink_metadata(&path).is_err_and(|e| e.kind() == io::ErrorKind::NotFound)
        {
            path.pop();
            return modified(&path);
        }
    }
    modified(&path)
}

type GitIdentity = (&'static str, Option<String>, u64, Option<String>);

fn identify_git(path: &Path, root: &Path, hosts: &Providers) -> Option<GitIdentity> {
    let git = path.join(".git");
    if directory(&git) {
        return database(&git).then(|| {
            (
                "repository",
                branch(&git),
                head_activity(&git),
                hosts.detect(&git),
            )
        });
    }
    let data = marker(&git)?;
    let pointer = data.strip_prefix("gitdir: ")?;
    if pointer.trim().is_empty() || pointer.contains(['\n', '\r']) {
        return None;
    }
    let target = local_path(&path.join(pointer))?;
    let kind = if target.parent()?.ends_with("worktrees") {
        "worktree"
    } else if target.iter().any(|p| p == "modules") {
        "submodule"
    } else {
        "gitfile"
    };
    // Preserve the worktree even when its private Git directory is outside
    // this user's search root. Do not follow such a pointer to read HEAD.
    let trusted = target.starts_with(root)
        && plain_chain(&target)
        && (database(&target)
            || (kind == "worktree"
                && regular(&target.join("commondir"))
                && regular(&target.join("gitdir"))));
    Some(if trusted {
        let config_dir = if kind == "worktree" {
            target.parent()?.parent()?
        } else {
            &target
        };
        (
            kind,
            branch(&target),
            head_activity(&target),
            config_dir
                .starts_with(root)
                .then(|| hosts.detect(config_dir))
                .flatten(),
        )
    } else {
        (kind, None, 0, None)
    })
}

#[derive(Debug, Default, Serialize)]
pub struct Scan {
    pub projects: Vec<Project>,
    pub visited: usize,
    pub skipped: usize,
    pub cancelled: bool,
}

impl Scan {
    fn complete(&self) -> bool {
        !self.cancelled && self.skipped == 0
    }
}

#[derive(Default)]
struct Batch {
    children: Vec<PathBuf>,
    projects: Vec<Project>,
    skipped: usize,
    visited: usize,
}

impl Batch {
    fn read(
        &mut self,
        path: &Path,
        root: &Path,
        entries: fs::ReadDir,
        cancel: &AtomicBool,
        hosts: &Providers,
    ) {
        self.visited += 1;
        let boundary = self.children.len();
        let mut git = false;
        let mut head = false;
        for entry in entries {
            if cancel.load(Ordering::Relaxed) {
                return;
            }
            let Ok(entry) = entry else {
                self.skipped += 1;
                continue;
            };
            let name = entry.file_name();
            if name.eq_ignore_ascii_case(".git") {
                git = true;
                continue;
            }
            head |= name == "HEAD";
            match entry.file_type() {
                Ok(t) if t.is_dir() => {
                    #[cfg(windows)]
                    match entry.metadata() {
                        Ok(m) if linked(&m) => continue,
                        Err(_) => {
                            self.skipped += 1;
                            continue;
                        }
                        _ => {}
                    }
                    self.children.push(entry.path());
                }
                Err(_) => self.skipped += 1,
                _ => {}
            }
        }
        let repo = if git {
            identify_git(path, root, hosts)
        } else {
            None
        };
        let (kind, branch, activity, provider) = if let Some(info) = repo {
            info
        } else if head && database(path) {
            let Some(name) = branch(path) else {
                return;
            };
            self.children.truncate(boundary);
            ("bare", Some(name), head_activity(path), hosts.detect(path))
        } else {
            return;
        };
        // A lossy path cannot safely identify a repository to the UI.
        let Some(full) = path.to_str() else {
            self.skipped += 1;
            return;
        };
        self.projects.push(Project {
            name: path
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or(full)
                .to_string(),
            path: full.to_string(),
            branch: branch.unwrap_or_else(|| "?".into()),
            kind: kind.to_string(),
            activity: activity.max(modified(path)),
            provider,
        });
    }
}

fn walk(
    rules: &Exclusions,
    root: &Path,
    cancel: &AtomicBool,
    mut progress: impl FnMut(&[Project], usize, usize, usize),
) -> Result<Scan, String> {
    if !plain_chain(root) {
        return Err(format_message(client::FOLDER_LINK, &[&root.display()]));
    }
    let hosts = &Providers::load();
    let mut result = Scan::default();
    let mut pending = vec![root.to_path_buf()];
    let mut reported = 0;
    let mut last = Instant::now();
    let parallelism = thread::available_parallelism()
        .map_or(2, usize::from)
        .min(8);
    while !pending.is_empty() && !cancel.load(Ordering::Relaxed) {
        // Only one depth is in flight. Work discovered inside a repository
        // belongs to the next level, including ignored and generated folders.
        let level = std::mem::take(&mut pending);
        let workers = parallelism.min(level.len());
        let mut accept = |batch: Batch| {
            pending.extend(batch.children.into_iter().filter(|p| {
                rules.show
                    || !p
                        .file_name()
                        .and_then(|v| v.to_str())
                        .is_some_and(|n| rules.skip(n))
            }));
            result.visited += batch.visited;
            result.skipped += batch.skipped;
            result.projects.extend(
                batch
                    .projects
                    .into_iter()
                    .filter(|p| rules.show || !rules.hidden(&p.path)),
            );
            let found = result.projects.len();
            if (reported == 0 && found > 0)
                || found - reported >= 64
                || last.elapsed() >= Duration::from_millis(100)
            {
                progress(
                    &result.projects[reported..],
                    result.visited,
                    result.skipped,
                    found,
                );
                reported = found;
                last = Instant::now();
            }
        };
        if level.len() == 1 {
            let path = &level[0];
            let mut batch = Batch::default();
            match fs::read_dir(path) {
                Ok(entries) => batch.read(path, root, entries, cancel, hosts),
                Err(err) if path == root => return Err(format!("{}: {err}", path.display())),
                Err(_) => batch.skipped += 1,
            }
            accept(batch);
            continue;
        }
        let next = AtomicUsize::new(0);
        let chunk = (level.len() / (workers * 4)).clamp(1, 32);
        thread::scope(|scope| {
            let (send, receive) = mpsc::sync_channel(workers);
            for _ in 0..workers {
                let (send, level, next) = (send.clone(), &level, &next);
                scope.spawn(move || loop {
                    let start = next.fetch_add(chunk, Ordering::Relaxed);
                    if start >= level.len() || cancel.load(Ordering::Relaxed) {
                        break;
                    }
                    let mut batch = Batch::default();
                    for path in &level[start..(start + chunk).min(level.len())] {
                        if cancel.load(Ordering::Relaxed) {
                            break;
                        }
                        match fs::read_dir(path) {
                            Ok(entries) => batch.read(path, root, entries, cancel, hosts),
                            Err(_) => batch.skipped += 1,
                        }
                    }
                    if send.send(batch).is_err() {
                        break;
                    }
                });
            }
            drop(send);
            for batch in receive {
                accept(batch);
            }
        });
    }
    progress(
        &result.projects[reported..],
        result.visited,
        result.skipped,
        result.projects.len(),
    );
    result.cancelled = cancel.load(Ordering::Relaxed);
    result.projects.sort_unstable_by(|a, b| a.path.cmp(&b.path));
    if result.skipped > 0 {
        eprintln!("{}", format_message(client::SKIPPED, &[&result.skipped]));
    }
    Ok(result)
}

/// Read-only discovery. Progress carries new projects followed by the cumulative
/// counts of visited directories, inaccessible entries and discovered projects.
pub fn scan_progress(
    root: &str,
    cancel: &AtomicBool,
    progress: impl FnMut(&[Project], usize, usize, usize),
) -> Result<Scan, String> {
    walk(
        &Exclusions {
            show: true,
            ..Default::default()
        },
        &root_path(root)?,
        cancel,
        progress,
    )
}

/// Enumerate local repositories without opening or updating the cache.
pub fn scan(root: &str) -> Result<Vec<Project>, String> {
    Ok(scan_progress(root, &AtomicBool::new(false), |_, _, _, _| {})?.projects)
}

pub(crate) fn cache_dir() -> Option<PathBuf> {
    let absolute = |key| {
        env::var_os(key)
            .map(PathBuf::from)
            .filter(|p| p.is_absolute())
    };
    if let Some(path) = absolute("EGIT_CACHE_DIR") {
        return Some(path);
    }
    #[cfg(windows)]
    let base = absolute("LOCALAPPDATA");
    #[cfg(target_os = "macos")]
    let base = absolute("HOME").map(|p| p.join("Library/Caches"));
    #[cfg(not(any(windows, target_os = "macos")))]
    let base = absolute("XDG_CACHE_HOME").or_else(|| absolute("HOME").map(|p| p.join(".cache")));
    base.map(|path| path.join("MySoft").join("EGit"))
}

fn update(
    folder: &Path,
    root: &str,
    projects: &[Project],
) -> Result<(), Box<dyn std::error::Error>> {
    let mut dir = fs::DirBuilder::new();
    #[cfg(unix)]
    {
        use std::os::unix::fs::DirBuilderExt;
        dir.mode(0o700);
    }
    dir.recursive(true).create(folder)?;
    let file = folder.join("catalog.sqlite3");
    if fs::symlink_metadata(&file).is_ok_and(|m| linked(&m) || !m.is_file()) {
        return Err(text(client::CACHE_TYPE).into());
    }
    let mut db =
        Connection::open_with_flags(file, OpenFlags::default() | OpenFlags::SQLITE_OPEN_NOFOLLOW)?;
    db.busy_timeout(Duration::from_millis(350))?;
    let tx = db.transaction()?;
    tx.execute_batch(
        "CREATE TABLE IF NOT EXISTS projects (
            root TEXT NOT NULL, path TEXT NOT NULL, name TEXT NOT NULL,
            branch TEXT NOT NULL, kind TEXT NOT NULL, activity INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(root, path)
        ) WITHOUT ROWID;",
    )?;
    if !tx
        .prepare("SELECT * FROM projects LIMIT 0")?
        .column_names()
        .any(|name| name == "activity")
    {
        tx.execute_batch("ALTER TABLE projects ADD COLUMN activity INTEGER NOT NULL DEFAULT 0")?;
    }
    if !tx
        .prepare("SELECT * FROM projects LIMIT 0")?
        .column_names()
        .any(|name| name == "provider")
    {
        tx.execute_batch("ALTER TABLE projects ADD COLUMN provider TEXT")?;
    }
    tx.execute("DELETE FROM projects WHERE root = ?1", [root])?;
    {
        let mut insert = tx.prepare(
            "INSERT INTO projects(root, path, name, branch, kind, activity, provider) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        )?;
        for p in projects {
            insert.execute(params![
                root,
                p.path,
                p.name,
                p.branch,
                p.kind,
                p.activity as i64,
                p.provider
            ])?;
        }
    }
    tx.commit()?;
    Ok(())
}

/// Return live results even if SQLite is locked or unavailable. Never replace
/// the last complete cache with a partial scan of an inaccessible disk.
pub fn indexed_scan_progress(
    root: &str,
    cancel: &AtomicBool,
    progress: impl FnMut(&[Project], usize, usize, usize),
) -> Result<Scan, String> {
    let root = root_path(root)?;
    let result = walk(&Exclusions::load(), &root, cancel, progress)?;
    if result.complete() {
        if let (Some(folder), Some(key)) = (cache_dir(), root.to_str()) {
            if let Err(e) = update(&folder, key, &result.projects) {
                eprintln!("{}", format_message(client::CACHE_UPDATE, &[&e]));
            }
        }
    }
    Ok(result)
}

pub fn indexed_scan(root: &str) -> Result<Vec<Project>, String> {
    Ok(indexed_scan_progress(root, &AtomicBool::new(false), |_, _, _, _| {})?.projects)
}

/// Only retire a checkout if the directory is accessible and its Git
/// markers are definitely absent. Keep broken worktrees and offline paths
/// so their last known state and diagnostics remain available.
pub fn removed_checkout(path: &str) -> bool {
    let Some(root) = local_path(Path::new(path)) else {
        return false;
    };
    let absent = |name: &str| matches!(fs::symlink_metadata(root.join(name)), Err(e) if e.kind() == io::ErrorKind::NotFound);
    plain_chain(&root) && absent(".git") && absent("HEAD") && fs::read_dir(root).is_ok()
}

/// A historic snapshot may be available even when the drive is disconnected.
/// Reading the cache never creates it or traverses the search root.
pub fn cached(root: &str) -> Result<Vec<Project>, String> {
    let root = root_path(root)?;
    let Some(folder) = cache_dir() else {
        return Ok(Vec::new());
    };
    let file = folder.join("catalog.sqlite3");
    match fs::symlink_metadata(&file) {
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(e.to_string()),
        Ok(meta) if !meta.is_file() || linked(&meta) => return Err(text(client::CACHE_TYPE).into()),
        Ok(_) => {}
    }
    let db = Connection::open_with_flags(
        file,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NOFOLLOW,
    )
    .map_err(|e| e.to_string())?;
    db.busy_timeout(Duration::from_millis(100))
        .map_err(|e| e.to_string())?;
    let mut statement = db
        .prepare("SELECT * FROM projects WHERE root = ?1 ORDER BY path")
        .map_err(|e| e.to_string())?;
    let rows = statement
        .query_map([root.to_str().ok_or(text(client::PATH_ENCODING))?], |row| {
            Ok(Project {
                name: row.get("name")?,
                path: row.get("path")?,
                branch: row.get("branch")?,
                kind: row.get("kind")?,
                provider: row.get("provider").ok(),
                activity: row.get::<_, i64>("activity").unwrap_or_default().max(0) as u64,
            })
        })
        .map_err(|e| e.to_string())?;
    let rules = Exclusions::load();
    let base = root.to_string_lossy();
    rows.filter(|r| rules.show || !r.as_ref().is_ok_and(|p| rules.excluded(&base, &p.path)))
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn deleted_marker_retires_only_the_checkout_not_children_or_offline_paths() {
        let temp = tempdir().unwrap();
        let root = temp.path();
        let child = root.join("child");
        fs::create_dir(&child).unwrap();
        fs::write(child.join(".git"), "gitdir: ../metadata").unwrap();
        let removed = |p: &Path| removed_checkout(p.to_str().unwrap());
        fs::create_dir(root.join(".git")).unwrap();
        assert!(!removed(root));
        fs::remove_dir(root.join(".git")).unwrap();
        assert!(removed(root));
        assert!(!removed(&child));
        assert!(!removed(&root.join("offline")));
        fs::write(root.join("HEAD"), "ref: refs/heads/main").unwrap();
        assert!(!removed(root));
    }

    #[test]
    fn folders_without_repositories_are_browsable() {
        let temp = tempdir().unwrap();
        let parent = temp.path().to_str().unwrap();
        fs::create_dir(temp.path().join(".git")).unwrap();
        let first = create_folder(parent, "New project").unwrap();
        assert_eq!(folders(parent).unwrap(), std::slice::from_ref(&first));
        assert!(folders(&first).unwrap().is_empty());
        let next = create_folder(&first, "вложенная").unwrap();
        assert_eq!(folders(parent).unwrap(), std::slice::from_ref(&first));
        assert_eq!(folders(&first).unwrap(), [next]);
        for invalid in [
            "",
            ".",
            "..",
            ".Git",
            ".git ",
            "../escape",
            r"a\b",
            "C:test",
            "New project",
        ] {
            assert!(create_folder(parent, invalid).is_err());
        }
    }

    fn repo(path: &Path) {
        fs::create_dir_all(path.join(".git/objects")).unwrap();
        fs::create_dir(path.join(".git/refs")).unwrap();
        fs::write(path.join(".git/HEAD"), "ref: refs/heads/dev\n").unwrap();
    }

    #[test]
    fn new_checkout_appears_in_parent_and_own_listing() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("app");
        fs::create_dir(&path).unwrap();
        fs::write(path.join(".gitignore"), "bin/").unwrap();
        assert!(folder_listing(temp.path().to_str().unwrap())
            .unwrap()
            .1
            .is_empty());
        repo(&path);
        fs::write(
            path.join(".git/config"),
            "[remote \"origin\"]\nurl = git@github.com:org/app.git",
        )
        .unwrap();
        for dir in [temp.path(), path.as_path()] {
            let (_, found) = folder_listing(dir.to_str().unwrap()).unwrap();
            assert_eq!(found.len(), 1);
            assert_eq!(found[0].provider.as_deref(), Some("github"));
        }
    }

    #[test]
    fn old_cache_retains_other_roots_when_activity_is_added() {
        let temp = tempdir().unwrap();
        let file = temp.path().join("catalog.sqlite3");
        let db = Connection::open(&file).unwrap();
        db.execute_batch("CREATE TABLE projects(root TEXT,path TEXT,name TEXT,branch TEXT,kind TEXT,PRIMARY KEY(root,path)) WITHOUT ROWID;
            INSERT INTO projects VALUES('old','old/a','a','dev','repository');").unwrap();
        let project = Project {
            name: "b".into(),
            path: "new/b".into(),
            branch: "main".into(),
            kind: "repository".into(),
            activity: 42,
            provider: Some("github".into()),
        };
        update(temp.path(), "new", &[project]).unwrap();
        let values = db
            .prepare("SELECT activity FROM projects ORDER BY activity")
            .unwrap()
            .query_map([], |r| r.get::<_, i64>(0))
            .unwrap()
            .collect::<Result<Vec<_>, _>>()
            .unwrap();
        assert_eq!(values, [0, 42]);
    }

    #[test]
    fn activity_from_nested_files_stays_inside_the_worktree() {
        let temp = tempdir().unwrap();
        let root = temp.path().join("repo");
        fs::create_dir_all(root.join("src")).unwrap();
        fs::write(root.join("src/test"), "test").unwrap();
        fs::write(temp.path().join("outside"), "test").unwrap();
        assert!(file_activity(&root, b"src/test", false) > 0);
        assert!(file_activity(&root, b"src/gone", true) > 0);
        assert_eq!(file_activity(&root, b"../outside", false), 0);
    }

    #[test]
    fn breadth_first_deltas_include_ignored_and_nested_repositories_once() {
        let temp = tempdir().unwrap();
        let root = temp.path();
        repo(root);
        fs::write(root.join(".gitignore"), "target/\nnode_modules/\n").unwrap();
        repo(&root.join("target/nested"));
        repo(&root.join("node_modules/pkg/src"));
        repo(&root.join("shallow"));
        let mut names = Vec::new();
        let mut previous = 0;
        let result = scan_progress(
            root.to_str().unwrap(),
            &AtomicBool::new(false),
            |projects, visited, skipped, found| {
                assert!(visited >= previous);
                previous = visited;
                assert_eq!(skipped, 0);
                names.extend(projects.iter().map(|p| p.name.clone()));
                assert_eq!(names.len(), found);
            },
        )
        .unwrap();
        assert_eq!(&names[1..], ["shallow", "nested", "src"]);
        assert_eq!(result.visited, 7);
        assert_eq!(previous, result.visited);
        assert!(!result.cancelled);
        assert_eq!(result.projects, scan(root.to_str().unwrap()).unwrap());
        assert!(result.projects.windows(2).all(|p| p[0].path < p[1].path));
    }

    #[test]
    fn cancelled_or_incomplete_scans_are_not_cacheable() {
        let temp = tempdir().unwrap();
        let root = temp.path();
        repo(root);
        repo(&root.join("child"));
        let cancel = AtomicBool::new(false);
        let result = scan_progress(root.to_str().unwrap(), &cancel, |_, _, _, found| {
            if found == 1 {
                cancel.store(true, Ordering::Relaxed);
            }
        })
        .unwrap();
        assert!(result.cancelled);
        assert_eq!(result.projects.len(), 1);
        assert_eq!(result.visited, 1);
        assert!(!result.complete());
        let before = scan_progress(root.to_str().unwrap(), &cancel, |_, _, _, _| {}).unwrap();
        assert!(before.cancelled);
        assert!(before.projects.is_empty());
        assert_eq!(before.visited, 0);
        let incomplete = Scan {
            skipped: 1,
            ..Scan::default()
        };
        assert!(!incomplete.complete());
    }
}
