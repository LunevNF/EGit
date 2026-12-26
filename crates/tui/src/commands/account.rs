use crate::i18n::Label as L;
use std::sync::mpsc::Sender;

pub const PROVIDERS: [&str; 3] = ["github", "gitlab", "forgejo"];

#[derive(Clone, Debug)]
pub struct Profile {
    pub id: String,
    pub host: String,
    pub connected: bool,
}

impl Profile {
    pub fn caption(&self) -> &str {
        if self.host.is_empty() {
            return &self.id;
        }
        self.id.split_once(':').map_or_else(
            || {
                self.host
                    .trim_start_matches("https://")
                    .trim_end_matches('/')
            },
            |(_, alias)| alias,
        )
    }

    pub fn server_hint(&self) -> &str {
        if self.id.contains(':') {
            &self.host
        } else {
            ""
        }
    }
}

fn parse_profiles(value: &str, base: &str) -> Vec<Profile> {
    let rows: Vec<serde_json::Value> = serde_json::from_str(value).unwrap_or_default();
    rows.into_iter()
        .filter_map(|row| {
            let id = row["provider"].as_str()?;
            if id.split(':').next() != Some(base) {
                return None;
            }
            Some(Profile {
                id: id.into(),
                host: row["host"].as_str().unwrap_or_default().into(),
                connected: row["connected"].as_bool().unwrap_or_default(),
            })
        })
        .collect()
}

pub fn profiles() -> Vec<Profile> {
    let mut list = Vec::new();
    let mut aliases = Vec::new();
    for base in PROVIDERS {
        let response = egit_core::hosting(base, "", "profiles", "", "", "").unwrap_or_default();
        let data = parse_profiles(&response, base);
        list.push(
            data.iter()
                .find(|row| row.id == base)
                .cloned()
                .unwrap_or(Profile {
                    id: base.into(),
                    host: String::new(),
                    connected: false,
                }),
        );
        aliases.extend(data.into_iter().filter(|row| row.id != base));
    }
    list.extend(aliases);
    list
}

pub fn alias_id(base: &str, alias: &str, profiles: &[Profile]) -> Option<String> {
    let alias = alias.trim();
    let id = format!("{base}:{alias}");
    if !(1..=48).contains(&alias.len())
        || !alias.bytes().enumerate().all(|(i, c)| {
            c.is_ascii_lowercase() || c.is_ascii_digit() || (i > 0 && matches!(c, b'-' | b'_'))
        })
        || profiles.iter().any(|p| p.id.eq_ignore_ascii_case(&id))
    {
        return None;
    }
    Some(id)
}

pub fn handles(op: &str) -> bool {
    matches!(
        op,
        "login" | "whoami" | "profile" | "configure" | "reset-profile" | "logout"
    )
}

pub fn notice(provider: &str, op: &str) -> &'static str {
    match (provider.split(':').next().unwrap_or(provider), op) {
        ("github", "login") => L::GithubConsent.get(),
        ("gitlab", "login") => L::GitlabConsent.get(),
        (_, "login") => L::ForgejoConsent.get(),
        ("github", "configure") => L::Device.get(),
        (_, "configure") => L::Callback.get(),
        (_, "reset-profile") => L::DeleteLocal.get(),
        (_, "logout") => L::EndSession.get(),
        _ => "",
    }
}

pub fn run(
    provider: &str,
    op: &str,
    value: &str,
    base: &str,
    progress: Sender<String>,
    mut host: impl FnMut(&str, &str, &str, &str, &str, &str) -> Result<String, String>,
) -> Result<String, String> {
    let response = host(provider, "", op, value.trim(), base.trim(), "")?;
    match op {
        "login" if provider.split(':').next() == Some("github") => {
            progress.send(response).map_err(|_| L::LoginClosed.get())?;
            host(provider, "", "oauth-wait", "", "", "")
        }
        "whoami" => Ok(format!("{}: {provider}  {response}", L::Connected)),
        "profile" => profile(&response),
        _ => Ok(response),
    }
}

fn profile(response: &str) -> Result<String, String> {
    let invalid = L::ProfileError.get();
    let data: serde_json::Value = serde_json::from_str(response).map_err(|_| invalid)?;
    let host = data["host"].as_str().ok_or(invalid)?;
    let host = if host.is_empty() {
        L::Unset.get()
    } else {
        host
    };
    let flag = |name: &str| data[name].as_bool().ok_or(invalid);
    let status = if flag("connected")? {
        L::ConnectedHint.get()
    } else {
        L::Disconnected.get()
    };
    let config = if flag("configured")? {
        L::Configured.get()
    } else {
        L::NotConfigured.get()
    };
    let managed = if data["externalToken"] == true {
        L::ExternalToken.get()
    } else if flag("managed")? {
        L::ExternalHost.get()
    } else if data["custom"] == false {
        L::Defaults.get()
    } else {
        L::LocalProfile.get()
    };
    Ok(format!(
        "{}: {host}\nOAuth: {config}\n{managed}\n{status}",
        L::Server.get().trim()
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::mpsc;

    #[test]
    fn github_displays_code_before_wait_and_propagates_cancellation() {
        let (tx, rx) = mpsc::channel();
        let result = run(
            "github",
            "login",
            "",
            "",
            tx,
            |_, _, op, _, _, _| match op {
                "login" => Ok("AAAA-BBBB".into()),
                "oauth-wait" => {
                    assert_eq!(rx.try_recv().unwrap(), "AAAA-BBBB");
                    Err("Вход отменён".into())
                }
                _ => panic!("unexpected operation {op}"),
            },
        );
        assert_eq!(result.unwrap_err(), "Вход отменён");
    }

    #[test]
    fn other_hosts_finish_without_device_wait() {
        for provider in ["gitlab", "forgejo"] {
            let (tx, rx) = mpsc::channel();
            let result = run(provider, "login", "", "", tx, |p, project, op, _, _, _| {
                assert_eq!((p, project, op), (provider, "", "login"));
                Ok("ok".into())
            });
            assert_eq!(result.unwrap(), "ok");
            assert!(rx.try_recv().is_err());
        }
    }

    #[test]
    fn configure_keeps_project_empty_and_uses_public_client_id() {
        let (tx, _) = mpsc::channel();
        let result = run(
            "forgejo",
            "configure",
            " https://git.example ",
            " public-id ",
            tx,
            |p, project, op, value, base, head| {
                assert_eq!(
                    (p, project, op, value, base, head),
                    (
                        "forgejo",
                        "",
                        "configure",
                        "https://git.example",
                        "public-id",
                        ""
                    )
                );
                Ok("ok".into())
            },
        );
        assert!(result.is_ok());
    }

    #[test]
    fn profile_uses_only_public_fields() {
        let text = profile(r#"{"host":"https://git.example","configured":true,"managed":false,"connected":false,"extra":"private"}"#).unwrap();
        assert!(text.contains("https://git.example") && text.contains("Disconnected"));
        assert!(!text.contains("private"));
        assert!(profile("{}").is_err());
    }
}

#[cfg(test)]
mod multi_tests {
    use super::*;
    use std::sync::mpsc;

    #[test]
    fn namespaced_github_login_preserves_account_and_oauth_wait() {
        let (tx, rx) = mpsc::channel();
        let result = run("github:office", "login", "", "", tx, |p, _, op, _, _, _| {
            assert_eq!(p, "github:office");
            match op {
                "login" => Ok("device".into()),
                "oauth-wait" => {
                    assert_eq!(rx.try_recv().unwrap(), "device");
                    Ok("ok".into())
                }
                _ => panic!(),
            }
        });
        assert_eq!(result.unwrap(), "ok");
        assert_eq!(notice("github:office", "login"), notice("github", "login"));
    }

    #[test]
    fn new_names_are_bounded_and_existing_profiles_cannot_be_overwritten() {
        let items = parse_profiles(
            r#"[{"provider":"gitlab:work","host":"https://git.example","connected":true},{"provider":"github:other"}]"#,
            "gitlab",
        );
        assert_eq!(items.len(), 1);
        assert!(items[0].connected);
        for id in [
            "work",
            "Work",
            "_start",
            "-x",
            "..",
            "bad/path",
            "x:y",
            "",
            "a b",
            &"b".repeat(49),
        ] {
            assert!(alias_id("gitlab", id, &items).is_none());
        }
        assert_eq!(
            alias_id("gitlab", "my_team-1", &items).unwrap(),
            "gitlab:my_team-1"
        );
    }
}
