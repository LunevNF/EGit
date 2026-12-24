//! User-wide preferences for Tauri and Ratatui.
use std::{
    env, fs,
    io::Write,
    path::{Path, PathBuf},
};
use tempfile::NamedTempFile;

pub(crate) fn directory() -> Option<PathBuf> {
    let absolute = |key| {
        env::var_os(key)
            .map(PathBuf::from)
            .filter(|p| p.is_absolute())
    };
    #[cfg(windows)]
    let base = absolute("APPDATA");
    #[cfg(target_os = "macos")]
    let base = absolute("HOME").map(|p| p.join("Library/Application Support"));
    #[cfg(not(any(windows, target_os = "macos")))]
    let base = absolute("XDG_CONFIG_HOME").or_else(|| absolute("HOME").map(|p| p.join(".config")));
    base.map(|path| path.join("MySoft").join("EGit"))
}

fn setting(directory: &Path, key: &str) -> Option<String> {
    let path = directory.join(key);
    let meta = fs::metadata(&path).ok()?;
    if !meta.is_file() || meta.len() > 16 {
        return None;
    }
    fs::read_to_string(path)
        .ok()
        .map(|value| value.trim().to_owned())
}

fn read(directory: &Path) -> &'static str {
    if setting(directory, "default-shell").as_deref() == Some("console") {
        "console"
    } else {
        "gui"
    }
}

fn save(directory: &Path, shell: &str) -> Result<(), String> {
    if !matches!(shell, "gui" | "console") {
        return Err("Неизвестная оболочка".into());
    }
    write_setting(directory, "default-shell", shell)
}

fn write_setting(directory: &Path, key: &str, value: &str) -> Result<(), String> {
    fs::create_dir_all(directory).map_err(|e| e.to_string())?;
    let mut tmp = NamedTempFile::new_in(directory).map_err(|e| e.to_string())?;
    writeln!(tmp, "{value}").map_err(|e| e.to_string())?;
    tmp.persist(directory.join(key))
        .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn default_shell() -> String {
    directory().as_deref().map(read).unwrap_or("gui").into()
}

pub fn set_default(shell: &str) -> Result<(), String> {
    save(
        &directory().ok_or("Недоступен профиль пользователя")?,
        shell,
    )
}

#[test]
fn preference_is_validated_and_replaceable() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path();
    assert_eq!(read(path), "gui");
    save(path, "console").unwrap();
    assert!(save(path, "console --stage").is_err());
    assert_eq!(read(path), "console");
    save(path, "gui").unwrap();
    assert_eq!(read(path), "gui");
}

pub const TERMINAL_THEMES: [&str; 4] = ["cyber", "matrix", "black-white", "white-black"];

fn read_theme(dir: &Path) -> usize {
    setting(dir, "terminal-theme")
        .and_then(|name| TERMINAL_THEMES.iter().position(|&id| id == name))
        .unwrap_or_default()
}

fn save_theme(dir: &Path, theme: usize) -> Result<(), String> {
    let name = TERMINAL_THEMES.get(theme).ok_or("Неизвестная тема")?;
    write_setting(dir, "terminal-theme", name)
}

pub fn terminal_theme() -> usize {
    directory().as_deref().map(read_theme).unwrap_or_default()
}

pub fn set_terminal_theme(theme: usize) -> Result<(), String> {
    save_theme(
        &directory().ok_or("Недоступен профиль пользователя")?,
        theme,
    )
}

#[test]
fn theme_survives_reload_without_changing_shell() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path();
    save(path, "console").unwrap();
    assert_eq!(read_theme(path), 0);
    for theme in 0..TERMINAL_THEMES.len() {
        save_theme(path, theme).unwrap();
        assert_eq!(read_theme(path), theme);
    }
    assert!(save_theme(path, usize::MAX).is_err());
    assert_eq!(read_theme(path), 3);
    write_setting(path, "terminal-theme", "unknown").unwrap();
    assert_eq!(read_theme(path), 0);
    assert_eq!(read(path), "console");
}
