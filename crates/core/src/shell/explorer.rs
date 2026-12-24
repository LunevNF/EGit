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

#[derive(Default, Debug, Serialize, Deserialize)]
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

pub fn explorer_load() -> Option<Explorer> {
    read(&directory()?)
}

pub fn explorer_save(settings: &Explorer) -> Result<(), String> {
    save(&directory().ok_or(text(client::PROFILE))?, settings)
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
