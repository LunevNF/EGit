//! Single-file worktree commands. Never stage, unstage or follow an editor
//! association for the selected file. Backups stay private to this checkout.
use crate::{
    catalog::linked,
    git::{check_file, run},
};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::{
    fs::{self, Metadata},
    io::ErrorKind,
    path::{Path, PathBuf},
    process::{Command, Stdio},
};

const UNSAFE: &str = "EGIT_FILE_UNSAFE";
const STALE: &str = "EGIT_FILE_STALE";
const IO: &str = "EGIT_FILE_IO";
const EDITOR: &str = "EGIT_FILE_EDITOR";

#[derive(Deserialize)]
struct Recovery {
    file: String,
    backup: PathBuf,
}

fn plain(path: &Path) -> Result<Option<Metadata>, String> {
    match path.symlink_metadata() {
        Ok(meta) if !linked(&meta) => Ok(Some(meta)),
        Ok(_) => Err(UNSAFE.into()),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(_) => Err(IO.into()),
    }
}

fn directory(path: &Path) -> Result<(), String> {
    if path
        .ancestors()
        .any(|p| !plain(p).is_ok_and(|m| m.is_some_and(|m| m.is_dir())))
    {
        return Err(UNSAFE.into());
    }
    Ok(())
}

fn invalid_part(part: &str) -> bool {
    if part.is_empty() || matches!(part, "." | "..") || part.eq_ignore_ascii_case(".git") {
        return true;
    }
    // Git paths always use slash separators. Reject Windows aliases, alternate
    // data streams and devices even if the UI was given a hand-built path.
    #[cfg(windows)]
    {
        let stem = part
            .split('.')
            .next()
            .unwrap_or("")
            .trim_end()
            .to_ascii_uppercase();
        if part.ends_with([' ', '.'])
            || part.contains([':', '\\', '<', '>', '"', '|', '?', '*'])
            || matches!(
                stem.as_str(),
                "CON" | "AUX" | "NUL" | "PRN" | "CONIN$" | "CONOUT$" | "GIT~1"
            )
            || (stem.starts_with("COM") || stem.starts_with("LPT"))
                && stem.chars().count() == 4
                && stem.chars().last().is_some_and(char::is_numeric)
        {
            return true;
        }
    }
    false
}

pub(super) fn target(root: &Path, file: &str) -> Result<(PathBuf, bool), String> {
    check_file(file).map_err(|_| UNSAFE)?;
    if file.split('/').any(invalid_part) {
        return Err(UNSAFE.into());
    }
    directory(root)?;
    if plain(&root.join(".git"))?.is_none() {
        return Err(UNSAFE.into());
    }
    let mut path = root.to_path_buf();
    let mut parts = file.split('/').peekable();
    while let Some(part) = parts.next() {
        path.push(part);
        if parts.peek().is_none() {
            return match plain(&path)? {
                Some(meta) if meta.is_file() => Ok((path, true)),
                None => Ok((path, false)),
                _ => Err(UNSAFE.into()),
            };
        }
        if plain(&path)?.is_some_and(|m| !m.is_dir()) || plain(&path.join(".git"))?.is_some() {
            return Err(UNSAFE.into());
        }
    }
    Err(UNSAFE.into())
}

fn trash(path: &str) -> Result<PathBuf, String> {
    let dir = run(path, &["rev-parse", "--absolute-git-dir"]).map_err(|_| IO)?;
    let dir = Path::new(dir.trim_end_matches(['\r', '\n']));
    if !dir.is_absolute() {
        return Err(UNSAFE.into());
    }
    directory(dir)?;
    let trash = dir.join("egit-trash");
    match fs::create_dir(&trash) {
        Ok(()) => (),
        Err(e) if e.kind() == ErrorKind::AlreadyExists => (),
        Err(_) => return Err(IO.into()),
    }
    directory(&trash)?;
    Ok(trash)
}

fn prefix(file: &str) -> String {
    format!(
        "{}-",
        URL_SAFE_NO_PAD.encode(&Sha256::digest(file.as_bytes())[..15])
    )
}

fn archive(path: &str, file: &str, source: &Path) -> Result<PathBuf, String> {
    let trash = trash(path)?;
    let temp = tempfile::Builder::new()
        .prefix(&prefix(file))
        .rand_bytes(12)
        .tempdir_in(trash)
        .map_err(|_| IO)?;
    let destination = temp.path().join(source.file_name().ok_or(UNSAFE)?);
    destination.to_str().ok_or(UNSAFE)?;
    // Atomic on the same volume. A cross-volume worktree must fail closed.
    fs::rename(source, &destination).map_err(|_| IO)?;
    let _ = temp.keep();
    Ok(destination)
}

// A hard link publishes all bytes at once and never replaces an existing path.
// If unlink fails, retaining a redundant backup is preferable to losing data.
fn put_back(backup: &Path, destination: &Path) -> Result<(), String> {
    fs::hard_link(backup, destination).map_err(|e| {
        if e.kind() == ErrorKind::AlreadyExists {
            STALE
        } else {
            IO
        }
    })?;
    if fs::remove_file(backup).is_ok() {
        if let Some(parent) = backup.parent() {
            let _ = fs::remove_dir(parent);
        }
    }
    Ok(())
}

fn recover(path: &str, request: &Recovery, destination: &Path) -> Result<(), String> {
    let trash = trash(path)?;
    let name = request
        .backup
        .parent()
        .and_then(Path::file_name)
        .and_then(|s| s.to_str())
        .ok_or(UNSAFE)?;
    let suffix = name.strip_prefix(&prefix(&request.file)).ok_or(UNSAFE)?;
    if suffix.len() != 12 || !suffix.bytes().all(|b| b.is_ascii_alphanumeric()) {
        return Err(UNSAFE.into());
    }
    let dir = trash.join(name);
    let backup = dir.join(destination.file_name().ok_or(UNSAFE)?);
    if request.backup != backup {
        return Err(UNSAFE.into());
    }
    directory(&dir)?;
    if !plain(&backup)?.is_some_and(|m| m.is_file()) {
        return Err(UNSAFE.into());
    }
    put_back(&backup, destination)
}

fn editor() -> Option<PathBuf> {
    #[cfg(windows)]
    {
        let root = PathBuf::from(std::env::var_os("SystemRoot")?);
        let app = root.join("System32").join("notepad.exe");
        (app.is_absolute() && app.is_file()).then_some(app)
    }
    #[cfg(not(windows))]
    {
        [
            "gnome-text-editor",
            "gedit",
            "kate",
            "kwrite",
            "mousepad",
            "xed",
            "pluma",
            "leafpad",
            "geany",
        ]
        .iter()
        .map(|name| Path::new("/usr/bin").join(name))
        .find(|p| p.is_file())
    }
}

fn edit(file: &Path) -> Result<(), String> {
    let executable = editor().ok_or(EDITOR)?;
    let mut cmd = Command::new(&executable);
    for key in [
        "EGIT_AI_TOKEN",
        "EGIT_GITLAB_TOKEN",
        "EGIT_GITHUB_TOKEN",
        "EGIT_FORGEJO_TOKEN",
    ] {
        cmd.env_remove(key);
    }
    let mut child = cmd
        .arg(file)
        .current_dir(executable.parent().ok_or(EDITOR)?)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|_| EDITOR)?;
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}

fn change(path: &str, file: &str) -> Result<[u8; 2], String> {
    let data = run(
        path,
        &[
            "--literal-pathspecs",
            "status",
            "--porcelain=v1",
            "-z",
            "--untracked-files=all",
            "--no-renames",
            "--",
            file,
        ],
    )
    .map_err(|_| IO)?;
    if data.as_bytes().get(2) != Some(&b' ') || data[3..].strip_suffix('\0') != Some(file) {
        return Err(STALE.into());
    }
    let code = [data.as_bytes()[0], data.as_bytes()[1]];
    if code.contains(&b'U') || matches!(&code, b"AA" | b"DD") {
        return Err(STALE.into());
    }
    Ok(code)
}

pub(super) fn action(path: &str, op: &str, value: &str) -> Result<String, String> {
    let recovery: Option<Recovery> = if op == "file-recover" {
        Some(serde_json::from_str(value).map_err(|_| UNSAFE)?)
    } else {
        None
    };
    let file = recovery.as_ref().map_or(value, |r| r.file.as_str());
    let root = std::path::absolute(path).map_err(|_| UNSAFE)?;
    let (dest, exists) = target(&root, file)?;
    if let Some(recovery) = recovery {
        if exists {
            return Err(STALE.into());
        }
        recover(path, &recovery, &dest)?;
        return Ok(String::new());
    }
    if op == "file-edit" {
        if !exists {
            return Err(STALE.into());
        }
        edit(&dest)?;
        return Ok(String::new());
    }
    let code = change(path, file)?;
    if op == "file-delete" && exists {
        return Ok(archive(path, file, &dest)?.to_string_lossy().into_owned());
    }
    if op != "file-discard" || code[1] != if exists { b'M' } else { b'D' } {
        return Err(STALE.into());
    }
    // Only a regular stage-0 index entry is a valid source. Do not copy a
    // submodule, a symlink or an unmerged side into the worktree.
    let entry = run(path, &["ls-files", "--stage", "-z", "--", file]).map_err(|_| IO)?;
    if !entry.starts_with("100644 ") && !entry.starts_with("100755 ")
        || !entry.ends_with(&format!(" 0\t{file}\0"))
    {
        return Err(UNSAFE.into());
    }
    let backup = if exists {
        Some(archive(path, file, &dest)?)
    } else {
        None
    };
    // checkout-index without --force refuses a newly arrived file. Git also
    // applies the repository's checkout filters and executable mode.
    if run(path, &["checkout-index", "--", file]).is_err() {
        if let Some(copy) = backup {
            if put_back(&copy, &dest).is_err() {
                return Err(format!("{IO}\n{}", copy.display()));
            }
        }
        return Err(IO.into());
    }
    Ok(backup
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_default())
}
