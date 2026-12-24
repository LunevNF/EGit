//! Persistent credentials are isolated by provider, exact instance and OAuth client.
use super::exchange;
use reqwest::blocking::Client;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    collections::HashMap,
    sync::{Arc, LazyLock, Mutex},
    time::{SystemTime, UNIX_EPOCH},
};

#[derive(Clone, Serialize, Deserialize)]
struct Grant {
    token: String,
    refresh: Option<String>,
    expires: u64,
    #[serde(skip)]
    persistent: bool,
}
#[derive(Default)]
enum Slot {
    #[default]
    System,
    Transient(Grant),
    Blocked,
}

impl Slot {
    fn read(&self, key: &str) -> Option<Grant> {
        match self {
            Self::System => os::load(key),
            Self::Transient(g) => Some(g.clone()),
            Self::Blocked => None,
        }
    }

    fn clear(&mut self, removed: bool) -> Result<String, String> {
        *self = if removed { Self::System } else { Self::Blocked };
        if !removed {
            return Err("Сеанс заблокирован до перезапуска. Удалите запись в хранилище ОС и отзовите доступ у провайдера.".into());
        }
        Ok(
            "Сеанс удалён на этом устройстве. Для отзыва разрешения используйте настройки сервера."
                .into(),
        )
    }
}

// Serialize rotating refresh tokens for one profile without blocking unrelated servers.
type ProfileSlot = Arc<Mutex<Slot>>;
static SESSIONS: LazyLock<Mutex<HashMap<String, ProfileSlot>>> = LazyLock::new(Default::default);
fn slot(key: &str) -> ProfileSlot {
    SESSIONS
        .lock()
        .unwrap()
        .entry(key.into())
        .or_default()
        .clone()
}
fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}
impl Grant {
    fn parse(data: &Value) -> Result<Self, String> {
        let token = data["access_token"]
            .as_str()
            .filter(|v| !v.is_empty())
            .ok_or("Сервер не подтвердил вход. Повторите авторизацию.")?;
        let refresh = data["refresh_token"]
            .as_str()
            .filter(|v| !v.is_empty())
            .map(str::to_owned);
        let expires = data["expires_in"]
            .as_u64()
            .map(|t| now().saturating_add(t))
            .unwrap_or(u64::MAX);
        Ok(Self {
            token: token.to_owned(),
            refresh,
            expires,
            persistent: false,
        })
    }
}
#[cfg(any(windows, target_os = "linux"))]
mod os {
    use super::*;
    use base64::Engine;
    use keyring::{Entry, Error};
    use sha2::{Digest, Sha256};
    fn entry(key: &str) -> Result<Entry, Error> {
        Entry::new(
            "MySoft.EGit",
            &super::super::URL_SAFE_NO_PAD.encode(Sha256::digest(key.as_bytes())),
        )
    }
    pub(super) fn load(key: &str) -> Option<Grant> {
        let mut grant: Grant = serde_json::from_str(&entry(key).ok()?.get_password().ok()?).ok()?;
        grant.persistent = true;
        Some(grant)
    }
    pub(super) fn save(key: &str, g: &Grant) -> bool {
        entry(key)
            .and_then(|e| e.set_password(&serde_json::to_string(g).unwrap()))
            .is_ok()
    }
    pub(super) fn remove(key: &str) -> bool {
        matches!(
            entry(key).and_then(|e| e.delete_credential()),
            Ok(()) | Err(Error::NoEntry)
        )
    }
}
#[cfg(not(any(windows, target_os = "linux")))]
mod os {
    use super::*;
    pub(super) fn load(_: &str) -> Option<Grant> {
        None
    }
    pub(super) fn save(_: &str, _: &Grant) -> bool {
        false
    }
    pub(super) fn remove(_: &str) -> bool {
        true
    }
}
pub fn store(key: &str, data: &Value, remember: bool) -> Result<String, String> {
    let mut grant = Grant::parse(data)?;
    let profile = slot(key);
    let mut current = profile.lock().unwrap();
    grant.persistent = remember && os::save(key, &grant);
    let status = if grant.persistent {
        "Вход выполнен - сохранено в хранилище ОС"
    } else if remember {
        "Хранилище ОС недоступно - вход только до закрытия EGit"
    } else {
        "Вход выполнен до завершения приложения"
    };
    *current = if grant.persistent {
        Slot::System
    } else {
        Slot::Transient(grant)
    };
    Ok(status.into())
}
pub fn clear(key: &str) -> Result<String, String> {
    slot(key).lock().unwrap().clear(os::remove(key))
}
pub fn connected(key: &str) -> bool {
    slot(key)
        .lock()
        .unwrap()
        .read(key)
        .is_some_and(|g| g.expires > now() || g.refresh.is_some())
}
pub fn session(
    client: &Client,
    key: &str,
    host: &str,
    prefix: &str,
    id: &str,
) -> Result<Option<String>, String> {
    let profile = slot(key);
    let mut current = profile.lock().unwrap();
    let Some(mut grant) = current.read(key) else {
        return Ok(None);
    };
    if grant.expires > now().saturating_add(30) {
        return Ok(Some(grant.token));
    }
    let Some(refresh) = grant.refresh.as_deref() else {
        return Err("Сеанс истёк. Войдите заново".into());
    };
    let route = if prefix == "EGIT_GITLAB" {
        "/oauth/token"
    } else {
        "/login/oauth/access_token"
    };
    let data = exchange(
        client,
        &format!("{host}{route}"),
        &[
            ("grant_type", "refresh_token"),
            ("client_id", id),
            ("refresh_token", refresh),
        ],
    )?;
    let mut new = Grant::parse(&data)?;
    if new.refresh.is_none() {
        new.refresh = grant.refresh.take()
    }
    if grant.persistent && !os::save(key, &new) {
        *current = Slot::Transient(new);
        return Err("Не удалось сохранить обновлённый сеанс в хранилище ОС".into());
    }
    if !grant.persistent {
        *current = Slot::Transient(new.clone());
    }
    Ok(Some(new.token))
}
#[test]
fn failed_removal_blocks_implicit_reload() {
    let mut state =
        Slot::Transient(Grant::parse(&serde_json::json!({"access_token":"sample"})).unwrap());
    assert!(state.clear(false).is_err());
    assert!(matches!(state, Slot::Blocked));
    assert!(state.read("unused").is_none());
    assert!(state.clear(true).is_ok());
    assert!(matches!(state, Slot::System));
}
#[test]
fn grants_require_access_token() {
    assert!(Grant::parse(&serde_json::json!({"error":"denied"})).is_err());
    let g = Grant::parse(&serde_json::json!({"access_token":"sample","expires_in":120})).unwrap();
    assert!(g.expires > now());
    assert!(!g.persistent);
}
