use super::{directory, setting, write_setting, LANGUAGES};
use std::path::Path;

fn choice(dir: &Path) -> String {
    setting(dir, "language")
        .filter(|value| LANGUAGES.contains(&value.as_str()))
        .unwrap_or_else(|| "auto".into())
}

pub fn language_choice() -> String {
    directory()
        .as_deref()
        .map(choice)
        .unwrap_or_else(|| "auto".into())
}

#[cfg(any(not(windows), test))]
fn locale_code(value: &str) -> Option<&'static str> {
    let code = value.trim().split(['-', '_', '.', '@']).next()?;
    LANGUAGES
        .iter()
        .copied()
        .find(|lang| lang.eq_ignore_ascii_case(code))
}

#[cfg(not(windows))]
fn system_language() -> &'static str {
    let locale = ["LANGUAGE", "LC_ALL", "LC_MESSAGES", "LANG"]
        .into_iter()
        .filter_map(|name| std::env::var(name).ok())
        .find(|value| !value.trim().is_empty())
        .unwrap_or_default();
    locale.split(':').find_map(locale_code).unwrap_or("en")
}

#[cfg(windows)]
fn system_language() -> &'static str {
    // SAFETY: no parameters or pointers. The lower ten bits identify the primary language.
    let id = unsafe { windows_sys::Win32::Globalization::GetUserDefaultUILanguage() };
    match id & 0x03ff {
        0x19 => "ru",
        0x04 => "zh",
        0x07 => "de",
        0x0c => "fr",
        0x01 => "ar",
        0x0a => "es",
        _ => "en",
    }
}

pub fn language() -> String {
    let selected = language_choice();
    if selected == "auto" {
        system_language().into()
    } else {
        selected
    }
}

pub fn startup_language() -> String {
    let lang = language();
    #[cfg(windows)]
    explorer::refresh(&lang, &super::explorer_load().unwrap_or_default().roots);
    lang
}

pub fn set_language(lang: &str) -> Result<(), String> {
    if lang != "auto" && !LANGUAGES.contains(&lang) {
        return Err("Unsupported language".into());
    }
    write_setting(
        &directory().ok_or("User profile unavailable")?,
        "language",
        lang,
    )?;
    crate::i18n::update(&startup_language());
    #[cfg(target_os = "linux")]
    if std::env::current_exe().is_ok_and(|exe| exe.starts_with("/usr/bin")) {
        // Only refresh existing system-package integrations, never run a script from the repository.
        let _ = std::process::Command::new("/usr/bin/egit-desktop")
            .arg("refresh")
            .output();
    }
    Ok(())
}

#[cfg(windows)]
pub(super) mod explorer {
    use super::LANGUAGES;
    use winreg::{
        enums::{HKEY_CURRENT_USER, KEY_READ, KEY_SET_VALUE},
        RegKey,
    };

    // Reuse the installer vocabulary as data. Never execute the registration script.
    const LABELS: &str = include_str!("../../../../scripts/context-menu.ps1");

    fn translation(id: &str, column: usize) -> Option<&'static str> {
        LABELS
            .lines()
            .filter_map(|line| line.split_once('|'))
            .find(|(key, _)| *key == id)?
            .1
            .split('|')
            .nth(column)
    }

    #[test]
    fn explorer_labels_match_profile() {
        assert_eq!(translation("Open", 1), Some("Открыть в EGit"));
        assert_eq!(translation("Open", 0), Some("Open in EGit"));
        assert_eq!(translation("Stage", 7), None);
    }

    pub(in crate::shell) fn refresh(lang: &str, roots: &[String]) {
        let condition = super::super::explorer::root_condition(roots);
        let Some(column) = LANGUAGES.iter().position(|code| *code == lang) else {
            return;
        };
        let Ok(exe) = std::env::current_exe() else {
            return;
        };
        let Some(bin) = exe.parent() else { return };
        let owner = bin.join("egit-gui.exe");
        let user = RegKey::predef(HKEY_CURRENT_USER);
        for group in ["*", "Directory", r"Directory\Background"] {
            let path = format!(r"Software\Classes\{group}\shell\MySoft.EGit");
            let Ok(root) = user.open_subkey(path) else {
                continue;
            };
            if !root
                .get_value::<String, _>("Icon")
                .is_ok_and(|v| v.eq_ignore_ascii_case(&owner.to_string_lossy()))
            {
                continue;
            }
            let Ok(items) = root.open_subkey("shell") else {
                continue;
            };
            let icons = bin.join("menu-icons");
            for key in items.enum_keys().flatten() {
                let Ok(item) = items.open_subkey_with_flags(&key, KEY_READ | KEY_SET_VALUE) else {
                    continue;
                };
                let Ok(icon) = item.get_value::<String, _>("Icon") else {
                    continue;
                };
                let Some(id) = std::path::Path::new(&icon)
                    .file_stem()
                    .and_then(|v| v.to_str())
                else {
                    continue;
                };
                if !id.chars().all(|c| c.is_ascii_alphabetic())
                    || !icon
                        .eq_ignore_ascii_case(&icons.join(format!("{id}.ico")).to_string_lossy())
                {
                    continue;
                }
                let id = match (id, key.as_str()) {
                    ("Projects", "13") if group == r"Directory\Background" => {
                        let _ = item.delete_value("AppliesTo");
                        "ToggleRoot"
                    }
                    ("Projects", "13") => {
                        if condition.is_empty() {
                            let _ = item.delete_value("AppliesTo");
                        } else {
                            let _ = item.set_value("AppliesTo", &format!("NOT ({condition})"));
                        }
                        "MarkRoot"
                    }
                    ("Projects", "14") => {
                        let query = if condition.is_empty() {
                            "System.ItemPathDisplay:=\"\""
                        } else {
                            condition.as_str()
                        };
                        let _ = item.set_value("AppliesTo", &query);
                        "UnmarkRoot"
                    }
                    _ => id,
                };
                let Some(label) = translation(id, column) else {
                    continue;
                };
                if item.get_value::<String, _>("").as_deref().ok() != Some(label) {
                    let _ = item.set_value("", &label);
                }
            }
        }
    }
}

#[test]
fn preference_and_regional_locales() {
    let dir = tempfile::tempdir().unwrap();
    assert_eq!(choice(dir.path()), "auto");
    for lang in LANGUAGES {
        write_setting(dir.path(), "language", lang).unwrap();
        assert_eq!(choice(dir.path()), lang);
    }
    for value in ["auto", "unknown"] {
        write_setting(dir.path(), "language", value).unwrap();
        assert_eq!(choice(dir.path()), "auto");
    }
    assert!(set_language("unknown").is_err());
    assert_eq!(locale_code("RU_ru.UTF-8"), Some("ru"));
    assert_eq!(locale_code("zh-Hans"), Some("zh"));
    assert_eq!(locale_code("ar_EG"), Some("ar"));
    assert_eq!(locale_code("it_IT"), None);
}
