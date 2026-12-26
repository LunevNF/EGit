//! User-wide preferences for Tauri and Ratatui.
use crate::i18n::{client, text};
use crate::themes::EXTRA_THEMES;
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

/// Navigation is kept apart from account and Git settings.
#[derive(Clone, Debug, Default, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct TerminalLocation {
    pub root: String,
    pub path: String,
    pub sha: String,
    pub file: String,
    pub mode: String,
    pub panel: usize,
    pub history: bool,
    pub page: usize,
}

pub fn terminal_navigation() -> String {
    let Some(path) = directory().map(|dir| dir.join("terminal-navigation.json")) else {
        return String::new();
    };
    if !fs::metadata(&path).is_ok_and(|m| m.is_file() && m.len() <= 1024 * 1024) {
        return String::new();
    }
    fs::read_to_string(path).unwrap_or_default()
}

pub fn save_terminal_navigation(value: &str) -> Result<(), String> {
    let dir = directory().ok_or(text(client::PROFILE))?;
    write_setting(&dir, "terminal-navigation.json", value)
}

fn setting(directory: &Path, key: &str) -> Option<String> {
    let path = directory.join(key);
    let meta = fs::metadata(&path).ok()?;
    if !meta.is_file() || meta.len() > 64 {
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
        return Err(text(client::UNKNOWN_SHELL).into());
    }
    write_setting(directory, "default-shell", shell)
}

pub(crate) fn write_setting(directory: &Path, key: &str, value: &str) -> Result<(), String> {
    fs::create_dir_all(directory).map_err(|e| e.to_string())?;
    let mut tmp = NamedTempFile::new_in(directory).map_err(|e| e.to_string())?;
    writeln!(tmp, "{value}").map_err(|e| e.to_string())?;
    let dest = directory.join(key);
    // Windows may briefly deny atomic replacement while another process
    // scans the file. Retry the same temporary file without unlinking data.
    #[cfg(windows)]
    for delay in [10, 30, 80] {
        match tmp.persist(&dest) {
            Ok(_) => return Ok(()),
            Err(e) if matches!(e.error.raw_os_error(), Some(5 | 32 | 33)) => {
                tmp = e.file;
                std::thread::sleep(std::time::Duration::from_millis(delay));
            }
            Err(e) => return Err(e.to_string()),
        }
    }
    tmp.persist(dest).map(drop).map_err(|e| e.to_string())
}

pub fn default_shell() -> String {
    directory().as_deref().map(read).unwrap_or("gui").into()
}

mod explorer;
#[cfg(windows)]
pub use explorer::set_project_root;
pub use explorer::{explorer_load, explorer_save, Explorer, ExplorerMode, ExplorerOrder};

fn read_file_view(dir: &Path) -> &'static str {
    if setting(dir, "file-view").as_deref() == Some("tree") {
        "tree"
    } else {
        "list"
    }
}

fn save_file_view(dir: &Path, mode: &str) -> Result<(), String> {
    const UNKNOWN_FILE_VIEW: crate::i18n::Message = [
        "Unknown file view",
        "Неизвестный вид файлов",
        "未知文件视图",
        "Unbekannte Dateiansicht",
        "Vue de fichiers inconnue",
        "عرض ملفات غير معروف",
        "Vista de archivos desconocida",
    ];
    if !matches!(mode, "list" | "tree") {
        return Err(text(UNKNOWN_FILE_VIEW).into());
    }
    write_setting(dir, "file-view", mode)
}

pub fn file_view() -> String {
    directory()
        .as_deref()
        .map(read_file_view)
        .unwrap_or("list")
        .into()
}

pub fn set_file_view(mode: &str) -> Result<(), String> {
    save_file_view(&directory().ok_or(text(client::PROFILE))?, mode)
}

#[test]
fn file_view_is_validated_and_replaceable() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path();
    assert_eq!(read_file_view(path), "list");
    save_file_view(path, "tree").unwrap();
    assert!(save_file_view(path, "../bad").is_err());
    assert_eq!(read_file_view(path), "tree");
    save_file_view(path, "list").unwrap();
    assert_eq!(read_file_view(path), "list");
    write_setting(path, "file-view", "bad").unwrap();
    assert_eq!(read_file_view(path), "list");
}

pub const LANGUAGES: [&str; 7] = ["en", "ru", "zh", "de", "fr", "ar", "es"];

mod locale;
pub use locale::{language, language_choice, set_language, startup_language};

pub fn set_default(shell: &str) -> Result<(), String> {
    save(&directory().ok_or(text(client::PROFILE))?, shell)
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

pub const CLASSIC_THEMES: [&str; 4] = ["cyber", "matrix", "black-white", "white-black"];
pub const THEME_COUNT: usize = CLASSIC_THEMES.len() + EXTRA_THEMES.len();

fn theme_id(index: usize) -> Option<&'static str> {
    if let Some(name) = CLASSIC_THEMES.get(index) {
        return Some(name);
    }
    EXTRA_THEMES
        .get(index - CLASSIC_THEMES.len())
        .map(|theme| theme.0)
}

fn read_theme(dir: &Path) -> usize {
    setting(dir, "terminal-theme")
        .and_then(|name| (0..THEME_COUNT).find(|&index| theme_id(index) == Some(&name)))
        .unwrap_or_default()
}

fn save_theme(dir: &Path, theme: usize) -> Result<(), String> {
    let name = theme_id(theme).ok_or(text(client::UNKNOWN_THEME))?;
    write_setting(dir, "terminal-theme", name)
}

pub fn terminal_theme() -> usize {
    directory().as_deref().map(read_theme).unwrap_or_default()
}

pub fn set_terminal_theme(theme: usize) -> Result<(), String> {
    save_theme(&directory().ok_or(text(client::PROFILE))?, theme)
}

#[test]
fn theme_survives_reload_without_changing_shell() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path();
    save(path, "console").unwrap();
    assert_eq!(read_theme(path), 0);
    for theme in 0..THEME_COUNT {
        save_theme(path, theme).unwrap();
        assert_eq!(read_theme(path), theme);
    }
    assert!(save_theme(path, usize::MAX).is_err());
    assert_eq!(read_theme(path), THEME_COUNT - 1);
    write_setting(path, "terminal-theme", "unknown").unwrap();
    assert_eq!(read_theme(path), 0);
    assert_eq!(read(path), "console");
}
