use crate::i18n::Label as L;
use std::sync::mpsc::Sender;

pub const PROVIDERS: [&str; 3] = ["github", "gitlab", "forgejo"];

pub fn handles(op: &str) -> bool {
    matches!(
        op,
        "login" | "whoami" | "profile" | "configure" | "reset-profile" | "logout"
    )
}

pub fn notice(provider: &str, op: &str) -> &'static str {
    match (provider, op) {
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
        "login" if provider == "github" => {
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
