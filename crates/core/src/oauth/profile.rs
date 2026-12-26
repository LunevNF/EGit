use crate::i18n::{hosting::*, text};
use reqwest::Url;
use serde::{Deserialize, Serialize};
use std::{env, fs, io::Write, path::Path};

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

#[derive(Clone, Copy)]
pub(crate) struct Account<'a> {
    pub name: &'a str,
    pub provider: &'a str,
}

impl<'a> Account<'a> {
    pub fn applications_path(&self) -> &'static str {
        match self.provider {
            "github" => "/settings/developers",
            "gitlab" => "/-/user_settings/applications",
            "forgejo" => "/user/settings/applications",
            _ => unreachable!("validated provider"),
        }
    }

    pub fn applications_url(&self, server: &str) -> Result<String, String> {
        let server = server.trim();
        if !server.to_ascii_lowercase().starts_with("https://")
            || server.chars().any(char::is_whitespace)
            || server[8..].starts_with('/')
            || server[8..]
                .split('/')
                .next()
                .is_some_and(|host| host.contains('@'))
        {
            return Err(text(CLEAN_URL).into());
        }
        Ok(format!("{}{}", validate(server)?, self.applications_path()))
    }

    pub fn parse(name: &'a str) -> Result<Self, String> {
        let provider = if let Some((provider, alias)) = name.split_once(':') {
            if alias.is_empty()
                || alias.len() > 48
                || alias.starts_with(['-', '_'])
                || !alias.bytes().all(|c| {
                    c.is_ascii_lowercase() || c.is_ascii_digit() || matches!(c, b'-' | b'_')
                })
            {
                return Err(text(INVALID_REQUEST).into());
            }
            provider
        } else {
            name
        };
        if !matches!(provider, "github" | "gitlab" | "forgejo") {
            return Err(text(UNKNOWN_HOST).into());
        }
        Ok(Self { name, provider })
    }

    pub fn named(self) -> bool {
        self.provider != self.name
    }

    pub fn key(self, profile: &Profile) -> String {
        format!("{}@{}#{}", self.name, profile.host, profile.id)
    }

    pub fn setting(self, prefix: &str, key: &str) -> Option<String> {
        if self.named() {
            return None;
        }
        env::var(format!("{prefix}_{key}"))
            .ok()
            .filter(|v| !v.is_empty())
    }

    fn file_name(self) -> String {
        format!("{}.json", self.name.replace(':', "."))
    }

    pub fn aliases(self) -> Result<Vec<String>, String> {
        let Some(dir) = crate::shell::directory() else {
            return Ok(Vec::new());
        };
        self.aliases_in(&dir)
    }

    fn aliases_in(self, dir: &Path) -> Result<Vec<String>, String> {
        let entries = match fs::read_dir(dir) {
            Ok(entries) => entries,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
            Err(e) => return Err(e.to_string()),
        };
        let prefix = format!("{}.", self.provider);
        let mut aliases = Vec::new();
        for entry in entries {
            let entry = entry.map_err(|e| e.to_string())?;
            let file = entry.file_name();
            if let Some(alias) = file
                .to_str()
                .and_then(|s| s.strip_prefix(&prefix)?.strip_suffix(".json"))
            {
                let name = format!("{}:{alias}", self.provider);
                if Account::parse(&name).is_ok()
                    && entry.file_type().map_err(|e| e.to_string())?.is_file()
                {
                    aliases.push(name);
                }
            }
        }
        aliases.sort_unstable();
        Ok(aliases)
    }
}

fn validate(raw: &str) -> Result<String, String> {
    let url = Url::parse(raw.trim()).map_err(|_| text(HTTPS_REQUIRED))?;
    if url.scheme() != "https"
        || url.host_str().is_none()
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
        || raw.contains('\\')
    {
        return Err(text(CLEAN_URL).into());
    }
    Ok(url.as_str().trim_end_matches('/').to_owned())
}

impl Profile {
    pub fn load(account: Account<'_>, prefix: &str) -> Result<Self, String> {
        Self::load_in(account, prefix, crate::shell::directory().as_deref())
    }

    fn load_in(account: Account<'_>, prefix: &str, dir: Option<&Path>) -> Result<Self, String> {
        let (default, public_id) = builtin(account.provider);
        let host = account.setting(prefix, "URL");
        let id = account.setting(prefix, "CLIENT_ID");
        let managed = host.is_some() || id.is_some() || account.setting(prefix, "TOKEN").is_some();
        if !managed {
            if let Some(path) = dir.map(|d| d.join(account.file_name())) {
                match fs::read(&path) {
                    Ok(bytes) => {
                        let mut p: Self =
                            serde_json::from_slice(&bytes).map_err(|_| text(PROFILE_INVALID))?;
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

    pub fn change(
        &self,
        account: Account<'_>,
        op: &str,
        host: &str,
        id: &str,
    ) -> Result<String, String> {
        let dir = crate::shell::directory().ok_or(text(NO_PROFILE))?;
        self.change_in(account, op, host, id, &dir)
    }

    fn change_in(
        &self,
        account: Account<'_>,
        op: &str,
        host: &str,
        id: &str,
        dir: &Path,
    ) -> Result<String, String> {
        if self.managed {
            return Err(text(MANAGED).into());
        }
        let path = dir.join(account.file_name());
        if op == "reset-profile" {
            if path.exists() {
                fs::remove_file(path).map_err(|e| e.to_string())?;
            }
            return Ok(text(RESTORED).into());
        }
        let (default, public_id) = builtin(account.provider);
        let host = validate(if account.named() && host.trim().is_empty() {
            default
        } else {
            host
        })?;
        let id = if id.trim().is_empty() && host == default {
            public_id
        } else {
            id.trim()
        };
        if id.is_empty()
            || id.len() > 256
            || !id
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || b"-_.".contains(&c))
        {
            return Err(text(PUBLIC_ID).into());
        }
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        let mut tmp = tempfile::NamedTempFile::new_in(dir).map_err(|e| e.to_string())?;
        write!(tmp, "{}", serde_json::json!({"host":host,"id":id})).map_err(|e| e.to_string())?;
        tmp.persist(path).map_err(|e| e.to_string())?;
        Ok(text(SAVED).into())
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

#[test]
fn alias_names_cannot_escape_profile_folder_or_change_case() {
    for name in [
        "github:",
        "github:A",
        "github:-dev",
        "gitlab:_main",
        "forgejo:../server",
        "github:a:b",
        "github:user@host",
        "gitlab:one.two",
        "github:a\\b",
        "other:work",
    ] {
        assert!(Account::parse(name).is_err(), "{name}");
    }
    assert!(Account::parse(&format!("gitlab:{}", "a".repeat(49))).is_err());
    let account = Account::parse("forgejo:work_2-x").unwrap();
    assert_eq!(account.provider, "forgejo");
    assert_eq!(account.file_name(), "forgejo.work_2-x.json");
}

#[test]
fn account_files_and_keys_are_isolated_and_aliases_do_not_read_env() {
    let dir = tempfile::tempdir().unwrap();
    let dir = dir.path();
    let primary = Account::parse("github").unwrap();
    let work = Account::parse("github:work").unwrap();
    let second = Account::parse("github:other").unwrap();
    let load = |account| Profile::load_in(account, "EGIT_UNIT_TEST_LOCAL", Some(dir)).unwrap();
    let default = load(primary);
    assert_eq!(primary.file_name(), "github.json");
    assert_eq!(
        primary.key(&default),
        format!("github@https://github.com#{}", default.id)
    );
    assert_ne!(work.key(&default), primary.key(&default));
    assert_ne!(work.key(&default), second.key(&default));
    assert_eq!(work.setting("CARGO", "PKG_NAME"), None);
    default.change_in(work, "configure", "", "", dir).unwrap();
    let saved = load(work);
    assert!(saved.custom && !saved.managed);
    assert_eq!(saved.host, default.host);
    assert_eq!(saved.id, default.id);
    assert!(default
        .change_in(second, "configure", "https://enterprise.example", "", dir)
        .is_err());
    default
        .change_in(
            second,
            "configure",
            "https://enterprise.example",
            "custom-id",
            dir,
        )
        .unwrap();
    fs::write(dir.join("github.bad.name.json"), "{}").unwrap();
    fs::write(dir.join("gitlab.work.json"), "{}").unwrap();
    assert_eq!(
        primary.aliases_in(dir).unwrap(),
        ["github:other", "github:work"]
    );
    saved.change_in(work, "reset-profile", "", "", dir).unwrap();
    assert!(!load(work).custom);
    assert!(!load(primary).custom);
    assert_eq!(load(second).host, "https://enterprise.example");
    assert_eq!(load(second).id, "custom-id");
    assert_eq!(primary.aliases_in(dir).unwrap(), ["github:other"]);
}

#[test]
fn gitlab_alias_uses_builtin_client_only_for_its_public_host() {
    let dir = tempfile::tempdir().unwrap();
    let account = Account::parse("gitlab:team").unwrap();
    let load = || Profile::load_in(account, "EGIT_GITLAB", Some(dir.path())).unwrap();
    let profile = load();
    profile
        .change_in(account, "configure", "https://GITLAB.com/", "", dir.path())
        .unwrap();
    assert_eq!(load().id, builtin("gitlab").1);
    assert!(profile
        .change_in(
            account,
            "configure",
            "https://gitlab.com/group",
            "",
            dir.path()
        )
        .is_err());
    assert_eq!(load().host, "https://gitlab.com");
}

#[test]
fn application_settings_keep_prefix_and_reject_credentials() {
    let a = Account::parse("gitlab:work").unwrap();
    assert_eq!(
        a.applications_url("https://git.example:8443/team/")
            .unwrap(),
        "https://git.example:8443/team/-/user_settings/applications"
    );
    for bad in [
        "http://git.example",
        "https://user@git.example",
        "https://git.example?token=x",
        "https:///path",
        "https://git.example/#x",
        "https://git.example/a b",
    ] {
        assert!(a.applications_url(bad).is_err());
    }
    assert_eq!(
        Account::parse("github").unwrap().applications_path(),
        "/settings/developers"
    );
    assert_eq!(
        Account::parse("forgejo").unwrap().applications_path(),
        "/user/settings/applications"
    );
}
