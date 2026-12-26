use crate::git::run;
use crate::i18n::{ops::*, text};
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use tempfile::NamedTempFile;

fn downloads() -> Result<PathBuf, String> {
    let home = std::env::home_dir().ok_or(text(PATH_UNAVAILABLE))?;
    let dir = home.join("Downloads");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn safe_name(value: &str) -> String {
    value
        .chars()
        .take(80)
        .map(|c| {
            if c.is_alphanumeric() || matches!(c, '-' | '_' | '.') {
                c
            } else {
                '_'
            }
        })
        .collect()
}

// Git writes binary output directly. Only publish complete files, never clobber
// existing downloads even if two windows request the same name concurrently.
fn write(path: &str, args: Vec<&str>, target: &Path, auto: bool) -> Result<String, String> {
    let dir = target.parent().ok_or(text(INVALID_PATH))?;
    let mut tmp = NamedTempFile::new_in(dir).map_err(|e| e.to_string())?;
    let arg = format!(
        "--output={}",
        tmp.path().to_str().ok_or(text(INVALID_PATH))?
    );
    let mut args = args;
    args.insert(1, &arg);
    run(path, &args)?;
    let mut dest = target.to_owned();
    for n in 1..=1000 {
        match tmp.persist_noclobber(&dest) {
            Ok(_) => return Ok(dest.display().to_string()),
            Err(e) if auto && e.error.kind() == ErrorKind::AlreadyExists => {
                tmp = e.file;
                let stem = target
                    .file_stem()
                    .ok_or(text(INVALID_PATH))?
                    .to_string_lossy();
                let ext = target
                    .extension()
                    .ok_or(text(INVALID_PATH))?
                    .to_string_lossy();
                dest = dir.join(format!("{stem} ({n}).{ext}"));
            }
            Err(e) => return Err(e.error.to_string()),
        }
    }
    Err(text(INVALID_PATH).into())
}

pub(super) fn patch(path: &str, hash: &str, value: &str) -> Result<String, String> {
    let dest = if value.is_empty() {
        downloads()?.join(format!("EGit-{}.patch", &hash[..12]))
    } else {
        let file = Path::new(value);
        if !file.is_absolute()
            || !file.extension().is_some_and(|ext| {
                ext.eq_ignore_ascii_case("patch") || ext.eq_ignore_ascii_case("diff")
            })
        {
            return Err(text(INVALID_PATH).into());
        }
        file.to_owned()
    };
    write(
        path,
        vec![
            "diff-tree",
            "--root",
            "--no-commit-id",
            "--diff-merges=first-parent",
            "--no-ext-diff",
            "--no-textconv",
            "-p",
            "--binary",
            hash,
            "--",
        ],
        &dest,
        value.is_empty(),
    )
}

pub(super) fn archive(path: &str, hash: &str, name: &str) -> Result<String, String> {
    archive_in(path, hash, name, &downloads()?)
}

pub(super) fn archive_in(path: &str, hash: &str, name: &str, dir: &Path) -> Result<String, String> {
    let project = Path::new(path)
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("source");
    let base = format!("{}-{}", safe_name(project), safe_name(name));
    let dest = dir.join(format!("{base}.zip"));
    write(
        path,
        vec![
            "archive",
            "--format=zip",
            &format!("--prefix={base}/"),
            hash,
        ],
        &dest,
        true,
    )
}
