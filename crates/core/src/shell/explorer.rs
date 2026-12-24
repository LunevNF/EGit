use super::{client, directory, fs, text, write_setting, Path};
use serde::{Deserialize, Serialize};

const FILE: &str = "project-explorer.json";
const MAX_BYTES: usize = 2 * 1024 * 1024;

#[derive(Default, Debug, Clone, Copy, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ExplorerMode {
    #[default]
    Folders,
    Roots,
    Stars,
}

#[derive(Default, Debug, Clone, Copy, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ExplorerOrder {
    #[default]
    Name,
    Recent,
    Feed,
}

#[derive(Default, Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Explorer {
    pub roots: Vec<String>,
    pub stars: Vec<String>,
    pub folded: Vec<String>,
    pub closed: Vec<String>,
    pub order: ExplorerOrder,
    pub mode: ExplorerMode,
}

fn read(dir: &Path) -> Option<Explorer> {
    let path = dir.join(FILE);
    let meta = fs::metadata(&path).ok()?;
    if !meta.is_file() || meta.len() > MAX_BYTES as u64 {
        return None;
    }
    serde_json::from_slice(&fs::read(path).ok()?).ok()
}

fn save(dir: &Path, settings: &Explorer) -> Result<(), String> {
    let value = serde_json::to_string(settings).map_err(|e| e.to_string())?;
    if value.len() >= MAX_BYTES {
        return Err(text(client::PROFILE).into());
    }
    write_setting(dir, FILE, &value)
}

// Each window only owns its changes to the set of project roots. In
// particular, saving a sort order must not undo changes made in Explorer.
static LAST_ROOTS: std::sync::Mutex<Vec<String>> = std::sync::Mutex::new(Vec::new());

pub fn explorer_load() -> Option<Explorer> {
    let mut baseline = LAST_ROOTS.lock().ok()?;
    let settings = read(&directory()?);
    *baseline = settings
        .as_ref()
        .map(|p| p.roots.clone())
        .unwrap_or_default();
    settings
}

fn root_key(path: &str) -> String {
    #[cfg(windows)]
    return path
        .replace('/', "\\")
        .trim_start_matches(r"\\?\")
        .trim_end_matches('\\')
        .to_lowercase();
    #[cfg(not(windows))]
    path.trim_end_matches('/').to_owned()
}

fn merge_roots(disk: &mut Vec<String>, before: &[String], after: &[String]) {
    use std::collections::HashSet;
    let keys = |paths: &[String]| paths.iter().map(|p| root_key(p)).collect::<HashSet<_>>();
    let old = keys(before);
    let new = keys(after);
    disk.retain(|p| !old.contains(&root_key(p)) || new.contains(&root_key(p)));
    let mut present = keys(disk);
    for path in after {
        let key = root_key(path);
        if !old.contains(&key) && present.insert(key) {
            disk.push(path.clone());
        }
    }
}

fn update(dir: &Path, change: impl FnOnce(&mut Explorer)) -> Result<(), String> {
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let lock = fs::OpenOptions::new()
        .create(true)
        .truncate(false)
        .read(true)
        .write(true)
        .open(dir.join("project-explorer.lock"))
        .map_err(|e| e.to_string())?;
    lock.lock().map_err(|e| e.to_string())?;
    let mut settings = match read(dir) {
        Some(settings) => settings,
        None if !dir.join(FILE).exists() => Explorer::default(),
        None => return Err(text(client::PROFILE).into()),
    };
    change(&mut settings);
    save(dir, &settings)?;
    #[cfg(windows)]
    super::locale::explorer::refresh(&super::language(), &settings.roots);
    Ok(())
}

pub fn explorer_save(settings: &Explorer) -> Result<(), String> {
    let dir = directory().ok_or(text(client::PROFILE))?;
    let mut baseline = LAST_ROOTS.lock().map_err(|_| text(client::PROFILE))?;
    update(&dir, |stored| {
        let mut roots = std::mem::take(&mut stored.roots);
        merge_roots(&mut roots, &baseline, &settings.roots);
        *stored = settings.clone();
        stored.roots = roots;
    })?;
    baseline.clone_from(&settings.roots);
    Ok(())
}

#[cfg(windows)]
pub fn set_project_root(path: &Path, mark: Option<bool>) -> Result<(), String> {
    if !path.is_absolute() || !path.is_dir() {
        return Err(text(client::LOCAL_FOLDER).into());
    }
    let path = path.to_str().ok_or(text(client::PATH_ENCODING))?;
    update(&directory().ok_or(text(client::PROFILE))?, |stored| {
        let key = root_key(path);
        let count = stored.roots.len();
        stored.roots.retain(|p| root_key(p) != key);
        if mark.unwrap_or(count == stored.roots.len()) {
            stored.roots.push(path.into());
        }
    })
}

#[cfg(any(windows, test))]
pub(super) fn root_condition(roots: &[String]) -> String {
    roots
        .iter()
        .filter(|s| !s.is_empty() && !s.contains('"') && !s.chars().any(char::is_control))
        .map(|s| {
            format!(
                "System.ItemPathDisplay:=\"{}\"",
                s.replace('/', "\\").trim_start_matches(r"\\?\")
            )
        })
        .collect::<Vec<_>>()
        .join(" OR ")
}

#[test]
fn shell_edits_survive_another_windows_preference_save() {
    let before = vec!["A".into(), "B".into()];
    let mut disk = vec!["B".into(), "C".into()];
    merge_roots(&mut disk, &before, &["A".into(), "D".into()]);
    assert_eq!(disk, ["C", "D"]);
    assert_eq!(
        root_condition(&["D:/Пример A".into(), "bad\"path".into(), "D:/B".into()]),
        r#"System.ItemPathDisplay:="D:\Пример A" OR System.ItemPathDisplay:="D:\B""#
    );
}

#[test]
fn shared_explorer_prefs_recover_from_invalid_files() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path();
    write_setting(path, FILE, r#"{"order":"broken"}"#).unwrap();
    assert!(read(path).is_none());
    let mut prefs = Explorer {
        mode: ExplorerMode::Stars,
        order: ExplorerOrder::Feed,
        ..Default::default()
    };
    prefs.stars.push("D:/测试".into());
    save(path, &prefs).unwrap();
    prefs.stars.push("x".repeat(MAX_BYTES));
    assert!(save(path, &prefs).is_err());
    let fresh = read(path).unwrap();
    assert_eq!(fresh.mode, ExplorerMode::Stars);
    assert_eq!(fresh.stars, ["D:/测试"]);
    assert_eq!(fresh.order, ExplorerOrder::Feed);
}
