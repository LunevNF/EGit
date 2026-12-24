use crate::shell;
use serde::Serialize;
use std::{
    env, fs,
    io::{ErrorKind, Read},
    path::{Path, PathBuf},
    process::Stdio,
    time::{Duration, Instant},
};

const KEY: &str = "git-path";
const NAME: &str = if cfg!(windows) { "git.exe" } else { "git" };

#[derive(Debug, Serialize)]
pub struct GitInfo {
    pub path: String,
    pub version: String,
    pub source: String,
}

fn usable(path: &Path) -> bool {
    if !path.is_absolute() || !path.is_file() {
        return false;
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        if !path
            .metadata()
            .is_ok_and(|m| m.permissions().mode() & 0o111 != 0)
        {
            return false;
        }
    }
    true
}

type Selection = (PathBuf, &'static str);

fn automatic() -> Result<Selection, String> {
    // Ignore relative PATH entries, including the current repository.
    let mut paths: Vec<_> = env::split_paths(&env::var_os("PATH").unwrap_or_default())
        .filter(|dir| dir.is_absolute())
        .map(|dir| dir.join(NAME))
        .collect();
    #[cfg(windows)]
    for (var, dir) in [
        ("ProgramFiles", "Git"),
        ("ProgramW6432", "Git"),
        ("ProgramFiles(x86)", "Git"),
        ("LOCALAPPDATA", r"Programs\Git"),
        ("LOCALAPPDATA", r"Atlassian\SourceTree\git_local"),
    ] {
        if let Some(root) = env::var_os(var) {
            let prefix = PathBuf::from(root).join(dir);
            for sub in ["cmd", "bin"] {
                paths.push(prefix.join(sub).join(NAME));
            }
        }
    }
    #[cfg(unix)]
    paths.extend(
        [
            "/usr/bin/git",
            "/usr/local/bin/git",
            "/opt/homebrew/bin/git",
            "/bin/git",
        ]
        .map(PathBuf::from),
    );
    paths
        .into_iter()
        .find(|p| usable(p))
        .map(|p| (p, "auto"))
        .ok_or_else(|| "Git не найден. Установите Git или выберите файл в настройках.".into())
}

fn candidate(path: &str) -> Result<Selection, String> {
    if path.is_empty() {
        return automatic();
    }
    let file = Path::new(path);
    if path.chars().any(char::is_control)
        || !file
            .file_name()
            .is_some_and(|s| s.eq_ignore_ascii_case(NAME))
        || !usable(file)
    {
        return Err(format!(
            "Укажите абсолютный путь к исполняемому файлу {NAME}."
        ));
    }
    Ok((file.to_owned(), "custom"))
}

pub(super) fn selected() -> Result<Selection, String> {
    if let Some(value) = env::var_os("EGIT_GIT").filter(|s| !s.is_empty()) {
        let file = PathBuf::from(value);
        return if usable(&file) {
            Ok((file, "env"))
        } else {
            Err("Проверьте путь в EGIT_GIT".into())
        };
    }
    if let Some(dir) = shell::directory() {
        match fs::read_to_string(dir.join(KEY)) {
            Ok(saved) => return candidate(saved.trim_end_matches(['\r', '\n'])),
            Err(e) if e.kind() == ErrorKind::NotFound => {}
            Err(e) => return Err(format!("Не удалось прочитать путь Git. {e}")),
        }
    }
    automatic()
}

fn probe((file, source): Selection) -> Result<GitInfo, String> {
    let path = file.to_str().ok_or("Путь к Git не в UTF-8")?;
    let mut child = super::process::command(&file)
        .current_dir(env::temp_dir())
        .arg("--version")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| format!("Не удалось запустить Git. {e}"))?;
    let start = Instant::now();
    let status = loop {
        if let Some(status) = child.try_wait().map_err(|e| e.to_string())? {
            break status;
        }
        if start.elapsed() >= Duration::from_secs(5) {
            let _ = child.kill();
            let _ = child.wait();
            return Err("Git не ответил за 5 секунд".into());
        }
        std::thread::sleep(Duration::from_millis(20));
    };
    let mut output = String::new();
    child
        .stdout
        .take()
        .unwrap()
        .take(512)
        .read_to_string(&mut output)
        .map_err(|e| e.to_string())?;
    let version = output.trim().strip_prefix("git version ").unwrap_or("");
    if !status.success()
        || !version.starts_with(|c: char| c.is_ascii_digit())
        || version.chars().any(char::is_control)
    {
        return Err("Не удалось определить версию Git".into());
    }
    Ok(GitInfo {
        path: path.into(),
        version: version.into(),
        source: source.into(),
    })
}

pub fn git_info() -> Result<GitInfo, String> {
    let selection = selected()?;
    let external = selection.1 == "env";
    probe(selection).map_err(|e| {
        if external {
            format!("EGIT_GIT - {e}")
        } else {
            e
        }
    })
}

pub fn git_check(path: &str) -> Result<GitInfo, String> {
    probe(candidate(path)?)
}

pub fn git_save(path: &str) -> Result<GitInfo, String> {
    if env::var_os("EGIT_GIT").is_some_and(|v| !v.is_empty()) {
        return Err(
            "Путь задан через EGIT_GIT. Уберите переменную для изменения настройки.".into(),
        );
    }
    let info = git_check(path)?;
    let dir = shell::directory().ok_or("Недоступен профиль пользователя")?;
    shell::write_setting(&dir, KEY, path)?;
    Ok(info)
}
