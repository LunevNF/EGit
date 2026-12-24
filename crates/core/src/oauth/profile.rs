use reqwest::Url;
use serde::{Deserialize, Serialize};
use std::{env, fs, io::Write, path::PathBuf};

#[derive(Serialize, Deserialize)]
pub(crate) struct Profile {
    pub host: String,
    pub id: String,
    #[serde(skip)]
    pub managed: bool,
    #[serde(skip)]
    pub custom: bool,
}

fn builtin(provider: &str) -> (&'static str, &'static str) {
    match provider {
        "github" => ("https://github.com", "Ov23liLTlCxVegybjVgz"),
        "gitlab" => (
            "https://gitlab.com",
            "9ac387f40c9bf4a5df2efb4f0be5f49ed6c08a654bc0e8df1f8dc78e68d228d8",
        ),
        "forgejo" => (
            option_env!("EGIT_DEFAULT_FORGEJO_URL").unwrap_or(""),
            option_env!("EGIT_DEFAULT_FORGEJO_CLIENT_ID").unwrap_or(""),
        ),
        _ => ("", ""),
    }
}

fn file(provider: &str) -> Result<PathBuf, String> {
    Ok(crate::shell::directory()
        .ok_or("Недоступен профиль")?
        .join(format!("{provider}.json")))
}

fn validate(raw: &str) -> Result<String, String> {
    let url = Url::parse(raw.trim()).map_err(|_| "Укажите HTTPS-адрес сервера")?;
    if url.scheme() != "https"
        || url.host_str().is_none()
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
        || raw.contains('\\')
    {
        return Err("Нужен адрес HTTPS без данных входа и параметров".into());
    }
    Ok(url.as_str().trim_end_matches('/').to_owned())
}

impl Profile {
    pub fn load(provider: &str, prefix: &str) -> Result<Self, String> {
        let (default, public_id) = builtin(provider);
        let setting = |k: &str| {
            env::var(format!("{prefix}_{k}"))
                .ok()
                .filter(|v| !v.is_empty())
        };
        let host = setting("URL");
        let id = setting("CLIENT_ID");
        let managed = host.is_some() || id.is_some() || setting("TOKEN").is_some();
        if !managed {
            if let Ok(path) = file(provider) {
                match fs::read(&path) {
                    Ok(bytes) => {
                        let mut p: Self = serde_json::from_slice(&bytes)
                            .map_err(|_| "Не удалось прочитать профиль сервера")?;
                        p.host = validate(&p.host)?;
                        p.custom = true;
                        return Ok(p);
                    }
                    Err(e) if e.kind() == std::io::ErrorKind::NotFound => (),
                    Err(e) => return Err(e.to_string()),
                }
            }
        }
        let host = host.unwrap_or_else(|| default.into());
        let host = if host.is_empty() {
            host
        } else {
            validate(&host)?
        };
        let id = id.unwrap_or_else(|| {
            if host == default {
                public_id.into()
            } else {
                String::new()
            }
        });
        Ok(Self {
            host,
            id,
            managed,
            custom: false,
        })
    }

    pub fn change(&self, provider: &str, op: &str, host: &str, id: &str) -> Result<String, String> {
        if self.managed {
            return Err("Сервер задан через переменные окружения".into());
        }
        let path = file(provider)?;
        if op == "reset-profile" {
            if path.exists() {
                fs::remove_file(path).map_err(|e| e.to_string())?;
            }
            return Ok("Восстановлены настройки поставки".into());
        }
        let host = validate(host)?;
        let id = id.trim();
        if id.is_empty()
            || id.len() > 256
            || !id
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || b"-_.".contains(&c))
        {
            return Err("Укажите открытый Client ID приложения".into());
        }
        let dir = path.parent().ok_or("Нет папки настроек")?;
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        let mut tmp = tempfile::NamedTempFile::new_in(dir).map_err(|e| e.to_string())?;
        write!(tmp, "{}", serde_json::json!({"host":host,"id":id})).map_err(|e| e.to_string())?;
        tmp.persist(path).map_err(|e| e.to_string())?;
        Ok("Профиль сохранён".into())
    }
}
#[test]
fn strict_server_address() {
    for s in [
        "http://test.org",
        "https://name:pass@test.org",
        "https://a.org/?url=b",
        "https://a.org/#other",
    ] {
        assert!(validate(s).is_err());
    }
    assert_eq!(
        validate("https://EXAMPLE.org:9443/git/").unwrap(),
        "https://example.org:9443/git"
    );
}
