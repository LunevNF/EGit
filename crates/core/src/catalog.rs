//! Discovery reads only directory entries, gitfiles and HEAD. It never runs Git.
//! A cached project is a navigation hint, not permission to execute commands.
use rusqlite::{params, Connection, OpenFlags};
use serde::Serialize;
use std::env;
use std::fs::{self, File, Metadata};
use std::io::{self, Read};
use std::path::{Component, Path, PathBuf};
use std::time::Duration;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Project {
    pub name: String,
    pub path: String,
    pub branch: String,
    pub kind: String,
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
        return Err("Не указана папка поиска".into());
    }
    let path = std::path::absolute(root).map_err(|e| e.to_string())?;
    let path = local_path(&path).ok_or("Укажите локальную папку")?;
    if path.iter().any(|name| name.eq_ignore_ascii_case(".git")) {
        return Err("Служебную папку .git нельзя использовать как корень поиска".into());
    }
    Ok(path)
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

fn identify_git(path: &Path, root: &Path) -> Option<(&'static str, Option<String>)> {
    let git = path.join(".git");
    if directory(&git) {
        return database(&git).then(|| ("repository", branch(&git)));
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
    Some((kind, if trusted { branch(&target) } else { None }))
}

struct Scan {
    projects: Vec<Project>,
    skipped: usize,
}

fn walk(root: &Path) -> Result<Scan, String> {
    if !plain_chain(root) {
        return Err(format!(
            "Папка недоступна или является ссылкой: {}",
            root.display()
        ));
    }
    let mut pending = vec![root.to_path_buf()];
    let mut projects = Vec::new();
    let mut skipped = 0;
    while let Some(path) = pending.pop() {
        let entries = match fs::read_dir(&path) {
            Ok(entries) => entries,
            Err(err) if path == root => return Err(format!("{}: {err}", path.display())),
            Err(_) => {
                skipped += 1;
                continue;
            }
        };
        let boundary = pending.len();
        let mut git = false;
        let mut head = false;
        for entry in entries {
            let Ok(entry) = entry else {
                skipped += 1;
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
                    if !entry.metadata().is_ok_and(|m| !linked(&m)) {
                        continue;
                    }
                    pending.push(entry.path());
                }
                Err(_) => skipped += 1,
                _ => {}
            }
        }
        let repo = if git { identify_git(&path, root) } else { None };
        let (kind, branch) = if let Some(info) = repo {
            info
        } else if head && database(&path) {
            let Some(name) = branch(&path) else {
                continue;
            };
            pending.truncate(boundary);
            ("bare", Some(name))
        } else {
            continue;
        };
        // A lossy path cannot safely identify a repository to the UI.
        let Some(full) = path.to_str() else {
            skipped += 1;
            continue;
        };
        projects.push(Project {
            name: path
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or(full)
                .to_string(),
            path: full.to_string(),
            branch: branch.unwrap_or_else(|| "?".into()),
            kind: kind.to_string(),
        });
    }
    projects.sort_unstable_by(|a, b| a.path.cmp(&b.path));
    if skipped > 0 {
        eprintln!("EGit: пропущено недоступных записей при поиске: {skipped}");
    }
    Ok(Scan { projects, skipped })
}

/// Enumerate local repositories without opening or updating the cache.
pub fn scan(root: &str) -> Result<Vec<Project>, String> {
    Ok(walk(&root_path(root)?)?.projects)
}

fn cache_dir() -> Option<PathBuf> {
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
        return Err("Неверный тип файла кэша".into());
    }
    let mut db =
        Connection::open_with_flags(file, OpenFlags::default() | OpenFlags::SQLITE_OPEN_NOFOLLOW)?;
    db.busy_timeout(Duration::from_millis(350))?;
    let tx = db.transaction()?;
    tx.execute_batch(
        "CREATE TABLE IF NOT EXISTS projects (
            root TEXT NOT NULL, path TEXT NOT NULL, name TEXT NOT NULL,
            branch TEXT NOT NULL, kind TEXT NOT NULL, PRIMARY KEY(root, path)
        ) WITHOUT ROWID;",
    )?;
    tx.execute("DELETE FROM projects WHERE root = ?1", [root])?;
    {
        let mut insert = tx.prepare(
            "INSERT INTO projects(root, path, name, branch, kind) VALUES (?1, ?2, ?3, ?4, ?5)",
        )?;
        for p in projects {
            insert.execute(params![root, p.path, p.name, p.branch, p.kind])?;
        }
    }
    tx.commit()?;
    Ok(())
}

/// Return live results even if SQLite is locked or unavailable. Never replace
/// the last complete cache with a partial scan of an inaccessible disk.
pub fn indexed_scan(root: &str) -> Result<Vec<Project>, String> {
    let root = root_path(root)?;
    let result = walk(&root)?;
    if result.skipped == 0 {
        if let (Some(folder), Some(key)) = (cache_dir(), root.to_str()) {
            if let Err(e) = update(&folder, key, &result.projects) {
                eprintln!("EGit: не удалось обновить кэш проектов: {e}");
            }
        }
    }
    Ok(result.projects)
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
        Ok(meta) if !meta.is_file() || linked(&meta) => {
            return Err("Неверный тип файла кэша".into())
        }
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
        .prepare("SELECT name, path, branch, kind FROM projects WHERE root = ?1 ORDER BY path")
        .map_err(|e| e.to_string())?;
    let rows = statement
        .query_map(
            [root.to_str().ok_or("Путь не представим в UTF-8")?],
            |row| {
                Ok(Project {
                    name: row.get(0)?,
                    path: row.get(1)?,
                    branch: row.get(2)?,
                    kind: row.get(3)?,
                })
            },
        )
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())
}
