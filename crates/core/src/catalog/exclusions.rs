use crate::{
    i18n::{client, text},
    shell,
};
use serde::{Deserialize, Serialize};
use std::fs;

const FILE: &str = "catalog-exclusions.json";

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Exclusions {
    pub names: Vec<String>,
    pub hidden: Vec<String>,
    pub show: bool,
}
impl Default for Exclusions {
    fn default() -> Self {
        Self {
            names: [
                "node_modules",
                "obj",
                "target",
                "build",
                "dist",
                ".cache",
                ".venv",
                "__pycache__",
                ".gradle",
                ".next",
                ".work",
            ]
            .map(String::from)
            .into(),
            hidden: vec![],
            show: false,
        }
    }
}
fn key(path: &str) -> String {
    let p = path.replace('\\', "/");
    let p = p.strip_prefix("//?/").unwrap_or(&p).trim_end_matches('/');
    if cfg!(windows) {
        p.to_lowercase()
    } else {
        p.into()
    }
}
impl Exclusions {
    pub fn load() -> Self {
        shell::directory()
            .and_then(|d| fs::read(d.join(FILE)).ok())
            .and_then(|b| serde_json::from_slice(&b).ok())
            .unwrap_or_default()
    }
    pub fn save(&self) -> Result<(), String> {
        if self.names.iter().any(|s| {
            s.trim().is_empty() || s.contains(['/', '\\', '\0']) || matches!(s.as_str(), "." | "..")
        }) {
            return Err(text(client::PROFILE).into());
        }
        let dir = shell::directory().ok_or(text(client::PROFILE))?;
        shell::write_setting(
            &dir,
            FILE,
            &serde_json::to_string(self).map_err(|e| e.to_string())?,
        )
    }
    pub(super) fn skip(&self, name: &str) -> bool {
        self.names.iter().any(|n| {
            if cfg!(windows) {
                n.eq_ignore_ascii_case(name)
            } else {
                n == name
            }
        })
    }
    pub fn hidden(&self, path: &str) -> bool {
        if self.hidden.is_empty() {
            return false;
        }
        let id = key(path);
        self.hidden.iter().any(|v| key(v) == id)
    }
    pub fn excluded(&self, root: &str, path: &str) -> bool {
        self.hidden(path)
            || key(path)
                .strip_prefix(&key(root))
                .and_then(|s| s.strip_prefix('/'))
                .is_some_and(|s| s.split('/').any(|n| self.skip(n)))
    }
    pub fn toggle(&mut self, path: &str) {
        let id = key(path);
        let before = self.hidden.len();
        self.hidden.retain(|v| key(v) != id);
        if self.hidden.len() == before {
            self.hidden.push(path.into())
        }
    }
}
#[test]
fn explicit_hiding_does_not_hide_children() {
    let mut rules = Exclusions::default();
    let r = "/obj/root";
    assert!(!rules.excluded(r, r));
    assert!(rules.excluded(r, "/obj/root/obj/test"));
    assert!(!rules.excluded(r, "/obj/root/object/test"));
    rules.toggle("/obj/root/api");
    assert!(rules.excluded(r, "/obj/root/api/"));
    assert!(!rules.excluded(r, "/obj/root/api/child"));
    rules.toggle("/obj/root/api/");
    assert!(!rules.excluded(r, "/obj/root/api"));
}
