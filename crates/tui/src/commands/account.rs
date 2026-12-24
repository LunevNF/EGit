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
        ("github", "login") => "GitHub запросит repo - чтение и запись, включая закрытые репозитории. Введите код только на странице GitHub в браузере.",
        ("gitlab", "login") => "GitLab запросит api - полный доступ к API в рамках ваших прав. Проверьте адрес сервера и разрешения в браузере.",
        (_, "login") => "Forgejo может предоставить чтение и запись в рамках ваших прав. Проверьте адрес сервера и разрешения в браузере.",
        ("github", "configure") => "Проверьте адрес сервера. Для приложения GitHub должен быть включён Device Flow.",
        (_, "configure") => "Проверьте адрес сервера. Для публичного приложения OAuth укажите Redirect URI http://127.0.0.1:48127/callback",
        (_, "reset-profile") => "Удалить локальные настройки подключения для этого сервиса?",
        (_, "logout") => "Завершить сеанс в EGit? Чтобы отозвать доступ приложения, откройте настройки аккаунта на сервере.",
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
            progress.send(response).map_err(|_| "Окно входа закрыто")?;
            host(provider, "", "oauth-wait", "", "", "")
        }
        "whoami" => Ok(format!("Подключено - {provider} - {response}")),
        "profile" => profile(&response),
        _ => Ok(response),
    }
}

fn profile(response: &str) -> Result<String, String> {
    let invalid = "Не удалось прочитать профиль сервера";
    let data: serde_json::Value = serde_json::from_str(response).map_err(|_| invalid)?;
    let host = data["host"].as_str().ok_or(invalid)?;
    let host = if host.is_empty() {
        "не указан"
    } else {
        host
    };
    let flag = |name: &str| data[name].as_bool().ok_or(invalid);
    let status = if flag("connected")? {
        "Подключено - whoami для проверки"
    } else {
        "Нет подключения - login для входа"
    };
    let config = if flag("configured")? {
        "Настроен"
    } else {
        "Не настроен - configure для настройки"
    };
    let managed = if data["externalToken"] == true {
        "Токен задан в окружении - logout не удаляет его"
    } else if flag("managed")? {
        "Сервер задан в окружении"
    } else if data["custom"] == false {
        "Настройки поставки"
    } else {
        "Локальный профиль"
    };
    Ok(format!(
        "Сервер - {host}\nOAuth - {config}\n{managed}\n{status}"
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
        assert!(text.contains("https://git.example") && text.contains("Нет подключения"));
        assert!(!text.contains("private"));
        assert!(profile("{}").is_err());
    }
}
