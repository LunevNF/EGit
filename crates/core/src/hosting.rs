use reqwest::{blocking::Client, redirect::Policy};
use serde_json::{json, Value};
use std::{env, io::Read, time::Duration};

mod review;

struct Request {
    route: String,
    body: Option<Value>,
}

fn request(
    provider: &str,
    project: &str,
    op: &str,
    value: &str,
    base: &str,
    head: &str,
) -> Result<Request, String> {
    let gl = provider == "gitlab";
    let parts = project.split('/').collect::<Vec<_>>();
    if parts.iter().any(|s| {
        s.is_empty()
            || matches!(*s, "." | "..")
            || !s
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
    }) {
        return Err("Проверьте имя проекта и владельца".into());
    }
    if matches!(op, "repo" | "public-repo") {
        let private = op == "repo";
        if parts.len() > 2 {
            return Err("Укажите имя или владельца и имя".into());
        }
        let name = parts.last().unwrap();
        let org = (parts.len() == 2).then_some(parts[0]);
        let (route, body) = if gl {
            let mut data = json!({"name":name,"visibility":if private{"private"}else{"public"},"initialize_with_readme":false});
            if let Some(id) = org {
                data["namespace_id"] = json!(id
                    .parse::<u64>()
                    .map_err(|_| "Для группы GitLab укажите числовой namespace_id")?);
            }
            ("projects".into(), data)
        } else {
            (
                org.map_or("user/repos".into(), |o| format!("orgs/{o}/repos")),
                json!({"name":name,"private":private,"auto_init":false}),
            )
        };
        return Ok(Request {
            route,
            body: Some(body),
        });
    }
    if parts.len() < 2 || (!gl && parts.len() != 2) {
        return Err("Укажите владельца и проект через /".into());
    }
    let path = if gl {
        format!("projects/{}", project.replace('/', "%2F"))
    } else {
        format!("repos/{project}")
    };
    let pulls = if gl { "merge_requests" } else { "pulls" };
    let sha = |v: &str| matches!(v.len(), 40 | 64) && v.bytes().all(|b| b.is_ascii_hexdigit());
    if matches!(
        op,
        "detail" | "comment" | "merge" | "review-diff" | "approve" | "comments"
    ) && !head.parse::<u64>().is_ok_and(|n| n > 0)
    {
        return Err("Укажите номер PR или MR".into());
    }
    let (route, body) = match op {
        "review-diff" => (
            if gl {
                format!("{path}/{pulls}/{head}/diffs")
            } else if provider == "forgejo" {
                format!("{path}/pulls/{head}.diff")
            } else {
                format!("{path}/pulls/{head}")
            },
            None,
        ),
        "comments" => (
            if gl {
                format!("{path}/{pulls}/{head}/notes")
            } else {
                format!("{path}/issues/{head}/comments")
            },
            None,
        ),
        "approve" if sha(value) => {
            if gl {
                (
                    format!("{path}/{pulls}/{head}/approve"),
                    Some(json!({"sha":value})),
                )
            } else {
                (
                    format!("{path}/pulls/{head}/reviews"),
                    Some(json!({"event":"APPROVE","commit_id":value,"body":"Approved"})),
                )
            }
        }
        #[cfg(feature = "acceptance")]
        "test-fixture"
            if gl
                && parts.len() == 2
                && parts[1].starts_with("egit-test-")
                && matches!(head, "main" | "feature/check") =>
        {
            let first = head == "main";
            let mut payload = json!({"branch":head,"commit_message":"Проверка EGit","actions":[{"action":if first{"create"}else{"update"},"file_path":"README.md","content":if first{"Временный проект EGit"}else{"Проверка MR - удалить после теста"}}]});
            if !first {
                payload["start_branch"] = json!("main");
            }
            (format!("{path}/repository/commits"), Some(payload))
        }
        "detail" => (format!("{path}/{pulls}/{head}"), None),
        "comment" if !value.trim().is_empty() => {
            let route = if gl {
                format!("{path}/{pulls}/{head}/notes")
            } else {
                format!("{path}/issues/{head}/comments")
            };
            (route, Some(json!({"body":value})))
        }
        "merge" if sha(value) => {
            let body = if provider == "forgejo" {
                json!({"Do":"merge","head_commit_id":value})
            } else {
                json!({"sha":value})
            };
            (format!("{path}/{pulls}/{head}/merge"), Some(body))
        }
        "checks" if sha(head) => {
            let route = if gl {
                format!("{path}/repository/commits/{head}/statuses")
            } else if provider == "github" {
                format!("{path}/commits/{head}/check-runs")
            } else {
                format!("{path}/statuses/{head}")
            };
            (route, None)
        }
        "list" | "reviews" => (
            format!(
                "{path}/{pulls}?state={}",
                if gl { "opened" } else { "open" }
            ),
            None,
        ),
        "releases" => (format!("{path}/releases"), None),
        "create"
            if !head.is_empty() && !base.is_empty() && head != base && !value.trim().is_empty() =>
        {
            let data = if gl {
                json!({"title":value,"source_branch":head,"target_branch":base})
            } else {
                json!({"title":value,"head":head,"base":base})
            };
            (format!("{path}/{pulls}"), Some(data))
        }
        "release" if !head.is_empty() && !value.trim().is_empty() => (
            format!("{path}/releases"),
            Some(if gl {
                json!({"tag_name":head,"name":value,"description":value,"ref":if base.is_empty(){head}else{base}})
            } else {
                json!({"tag_name":head,"name":value,"body":value})
            }),
        ),
        _ => return Err("Проверьте операцию, заголовок и ветки или тег".into()),
    };
    Ok(Request { route, body })
}

fn describe(v: &Value) -> String {
    let id = v
        .get("iid")
        .or_else(|| v.get("number"))
        .map(|id| format!("#{id} "))
        .unwrap_or_default();
    let label = ["title", "name", "tag_name"]
        .iter()
        .find_map(|k| v[*k].as_str())
        .unwrap_or_default();
    let link = v["html_url"]
        .as_str()
        .or_else(|| v["web_url"].as_str())
        .or_else(|| v["_links"]["self"].as_str())
        .unwrap_or_default();
    format!("{id}{label}  {link}")
        .chars()
        .filter(|c| !c.is_control())
        .collect()
}

pub fn hosting(
    provider: &str,
    project: &str,
    op: &str,
    value: &str,
    base: &str,
    head: &str,
) -> Result<String, String> {
    let suffix = match provider {
        "github" => "api/v3",
        "gitlab" => "api/v4",
        "forgejo" => "api/v1",
        _ => return Err("Неизвестный сервер".into()),
    };
    let prefix = format!("EGIT_{}", provider.to_uppercase());
    let profile = crate::oauth::Profile::load(provider, &prefix)?;
    let host = profile.host.as_str();
    let key = format!("{provider}@{host}#{}", profile.id);
    let fallback = env::var(format!("{prefix}_TOKEN")).unwrap_or_default();
    if op == "profile" {
        return Ok(
            json!({"host":host,"configured":!profile.id.is_empty() && !host.is_empty(),
            "connected":!fallback.is_empty()||crate::oauth::connected(&key),
            "managed":profile.managed,"custom":profile.custom,"externalToken":!fallback.is_empty()})
            .to_string(),
        );
    }
    if matches!(op, "configure" | "reset-profile") {
        return crate::oauth::change_profile(&key, || {
            let current = crate::oauth::Profile::load(provider, &prefix)?;
            if current.host != profile.host || current.id != profile.id {
                return Err("Настройки изменились. Откройте профиль заново".into());
            }
            current.change(provider, op, value, base)
        });
    }
    if host.is_empty() {
        return Err("Откройте «Аккаунты» и укажите адрес сервера и Client ID".into());
    }
    let api = if provider == "github" && host == "https://github.com" {
        "https://api.github.com".to_owned()
    } else {
        format!("{host}/{suffix}")
    };
    let client = Client::builder()
        .user_agent("MySoft-EGit/0.1")
        .redirect(Policy::none())
        .timeout(Duration::from_secs(30))
        .build()
        .map_err(|e| e.to_string())?;
    if matches!(
        op,
        "login" | "oauth" | "logout" | "oauth-confirm" | "oauth-wait" | "oauth-cancel"
    ) {
        if !matches!(op, "logout" | "oauth-cancel") && !fallback.is_empty() {
            return Err("Задан токен окружения. Уберите его для входа через браузер".into());
        }
        if provider != "github" && matches!(op, "oauth-confirm" | "oauth-wait") {
            return Err("Device Flow доступен только на GitHub".into());
        }
        return crate::oauth::auth(&client, host, &prefix, op, &key, &profile.id);
    }
    if op == "server" {
        let mode = if !fallback.is_empty() {
            "токен окружения"
        } else if crate::oauth::connected(&key) {
            "OAuth"
        } else {
            "без токена"
        };
        return Ok(format!("{host} - {mode}"));
    }
    let session = if fallback.is_empty() {
        crate::oauth::session(&client, &key, host, &prefix, &profile.id)?
    } else {
        None
    };
    let oauth = session.is_some();
    let token = session.unwrap_or(fallback);
    if op == "whoami" {
        if token.is_empty() {
            return Err("Войдите на сервер".into());
        }
        let response = authorize(client.get(format!("{api}/user")), provider, oauth, &token)
            .send()
            .map_err(|e| e.without_url().to_string())?;
        if !response.status().is_success() {
            return Err(format!("Проверка входа - HTTP {}", response.status()));
        }
        let user: Value = serde_json::from_reader(response.take(1024 * 1024))
            .map_err(|_| "Не удалось прочитать профиль")?;
        let name = if provider == "gitlab" {
            "username"
        } else {
            "login"
        };
        return user[name]
            .as_str()
            .filter(|v| !v.is_empty())
            .map(str::to_owned)
            .ok_or("Сервер не вернул имя".into());
    }
    #[cfg(feature = "acceptance")]
    if op == "test-fixture" && provider == "github" && host == "https://github.com" && oauth {
        return github_fixture(&client, &token, project, head, base);
    }
    let req = if matches!(op, "review-context" | "line-comment" | "line-comments") {
        let detail = request(provider, project, "detail", "", "", head)?;
        let read = |route: &str| {
            let call = authorize(
                client.get(format!("{api}/{route}")),
                provider,
                oauth,
                &token,
            );
            let response = call.send().map_err(|e| e.without_url().to_string())?;
            if !response.status().is_success() {
                return Err(format!("Ошибка чтения ревью - {}", response.status()));
            }
            serde_json::from_reader(response.take(4 * 1024 * 1024))
                .map_err(|_| "Невозможно прочитать данные ревью".to_string())
        };
        if op == "line-comments" {
            return review::comments(provider, &detail.route, read);
        }
        let refs = review::Refs::parse(provider, &read(&detail.route)?)?;
        if op == "review-context" {
            let patch = hosting(provider, project, "review-diff", "", "", head)?;
            let latest = review::Refs::parse(provider, &read(&detail.route)?)?;
            return refs.context(&latest, &patch);
        }
        refs.comment(provider, &detail.route, value, base)?
    } else {
        request(provider, project, op, value, base, head)?
    };
    let endpoint = format!("{api}/{}", req.route);
    let mut call = if let Some(body) = req.body {
        if token.is_empty() {
            return Err(format!("Для записи задайте {prefix}_TOKEN"));
        }
        if op == "merge" && provider != "forgejo" {
            client.put(endpoint)
        } else {
            client.post(endpoint)
        }
        .json(&body)
    } else {
        client.get(endpoint)
    };
    call = authorize(call, provider, oauth, &token);
    if op == "review-diff" && provider == "github" {
        call = call.header("Accept", "application/vnd.github.diff");
    }
    if op == "review-diff" && provider == "gitlab" {
        return gitlab_diff(call);
    }
    let response = call.send().map_err(|e| e.without_url().to_string())?;
    if !response.status().is_success() {
        return Err(format!(
            "Ответ сервера {}. Проверьте проект, права и состояние на сервере перед повтором.",
            response.status()
        ));
    }
    if op == "merge" && provider == "forgejo" {
        return Ok("Запрос принят. Обновите состояние PR.".into());
    }
    if op == "approve" {
        return Ok("Одобрение отправлено".into());
    }
    if op == "review-diff" && provider != "gitlab" {
        let mut patch = String::new();
        response
            .take(16 * 1024 * 1024 + 1)
            .read_to_string(&mut patch)
            .map_err(|_| "Патч не в UTF-8")?;
        if patch.len() > 16 * 1024 * 1024 || (!patch.is_empty() && !patch.starts_with("diff --")) {
            return Err("Патч слишком большой или имеет неизвестный формат".into());
        }
        return Ok(patch);
    }
    let v: Value = serde_json::from_reader(response.take(4 * 1024 * 1024))
        .map_err(|_| "Невозможно прочитать ответ API. Проверьте результат на сервере.")?;
    if matches!(op, "repo" | "public-repo") {
        let private = op == "repo";
        if !(v["private"] == private
            || v["visibility"] == if private { "private" } else { "public" })
        {
            return Err("Сервер не подтвердил видимость. Проверьте настройки проекта.".into());
        }
        return v[if provider == "gitlab" {
            "http_url_to_repo"
        } else {
            "clone_url"
        }]
        .as_str()
        .map(str::to_owned)
        .ok_or("Сервер не вернул URL".into());
    }
    if matches!(op, "comments" | "reviews") {
        let rows = v.as_array().ok_or("Неверный ответ сервера")?;
        let field = |item: &Value, key: &str| {
            item.pointer(key)
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_owned()
        };
        if op == "comments" {
            return Ok(rows
                .iter()
                .map(|r| {
                    format!(
                        "{}{} - {}",
                        field(r, "/author/username"),
                        field(r, "/user/login"),
                        field(r, "/body")
                    )
                })
                .collect::<Vec<_>>()
                .join("\n\n"));
        }
        if op == "reviews" {
            return Ok(Value::Array(rows.iter().map(|r|json!({
       "number":r.get("number").unwrap_or(&r["iid"]),"title":r["title"],"status":r["state"],
       "from":r.pointer("/head/ref").unwrap_or(&r["source_branch"]),"to":r.pointer("/base/ref").unwrap_or(&r["target_branch"]),
       "sha":r.pointer("/head/sha").unwrap_or(&r["sha"]),"author":r.pointer("/user/login").unwrap_or(&r["author"]["username"])
     })).collect()).to_string());
        }
    }
    if op == "detail" {
        let field = |key: &str| v[key].as_str().unwrap_or_default();
        let sha = v["head"]["sha"].as_str().unwrap_or_else(|| field("sha"));
        return Ok(format!(
            "{}\n{} - {}\n{}",
            describe(&v),
            field("state"),
            sha,
            if provider == "gitlab" {
                field("description")
            } else {
                field("body")
            }
        )
        .chars()
        .filter(|c| !c.is_control() || *c == '\n')
        .collect());
    }
    if op == "merge" {
        return if v["merged"] == true || v["state"] == "merged" {
            Ok("Изменения объединены".into())
        } else {
            Err("Сервер не подтвердил слияние. Обновите PR/MR.".into())
        };
    }
    if matches!(op, "comment" | "line-comment") {
        return Ok("Комментарий отправлен".into());
    }
    if op == "checks" {
        let checks = v
            .as_array()
            .or_else(|| v["check_runs"].as_array())
            .ok_or("Недоступны проверки")?;
        if checks.is_empty() {
            return Ok("Нет проверок".into());
        }
        return Ok(checks
            .iter()
            .map(|item| {
                let first =
                    |keys: &[&str]| keys.iter().find_map(|k| item[*k].as_str()).unwrap_or("—");
                format!(
                    "{} - {}  {}",
                    first(&["name", "context"]),
                    first(&["conclusion", "status", "state"]),
                    first(&["html_url", "target_url"])
                )
                .chars()
                .filter(|c| !c.is_control())
                .collect::<String>()
            })
            .collect::<Vec<_>>()
            .join("\n"));
    }
    if let Some(items) = v.as_array() {
        if items.is_empty() {
            return Ok("Список пуст".into());
        }
        return Ok(items.iter().map(describe).collect::<Vec<_>>().join("\n"));
    }
    Ok(describe(&v))
}

#[cfg(feature = "acceptance")]
fn github_fixture(
    client: &Client,
    token: &str,
    project: &str,
    branch: &str,
    base: &str,
) -> Result<String, String> {
    use base64::{engine::general_purpose::STANDARD, Engine};
    let (owner, name) = project.split_once('/').ok_or("Нужен тестовый проект")?;
    if !name.starts_with("egit-test-")
        || owner.is_empty()
        || ![name, owner]
            .iter()
            .all(|s| s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-'))
    {
        return Err("Разрешены только тестовые проекты".into());
    }
    let api = format!("https://api.github.com/repos/{project}");
    let send = |call: reqwest::blocking::RequestBuilder| -> Result<Value, String> {
        call.bearer_auth(token)
            .send()
            .and_then(|r| r.error_for_status())
            .and_then(|r| r.json())
            .map_err(|e| e.without_url().to_string())
    };
    let info = send(client.get(&api))?;
    if info["private"] != true || info["owner"]["type"] != "User" || info["full_name"] != project {
        return Err("Нужен личный приватный тестовый проект".into());
    }
    let first = branch == "main";
    if !first {
        if branch != "feature/check"
            || base.len() != 40
            || !base.bytes().all(|b| b.is_ascii_hexdigit())
        {
            return Err("Проверьте тестовую ветку и SHA".into());
        }
        send(
            client
                .post(format!("{api}/git/refs"))
                .json(&json!({"ref":"refs/heads/feature/check","sha":base})),
        )?;
    }
    let file = if first { "NOTICE.md" } else { "README.md" };
    let mut body = json!({"message":"Проверка EGit","content":STANDARD.encode("Временная проверка EGit. Удалить после теста.\n")});
    if !first {
        body["branch"] = json!(branch);
    }
    let result = send(client.put(format!("{api}/contents/{file}")).json(&body))?;
    if first && info["default_branch"] != "main" {
        return Err("Основная ветка отличается от main. Проверьте проект".into());
    }
    result["commit"]["sha"]
        .as_str()
        .map(str::to_owned)
        .ok_or("Нет SHA тестового коммита".into())
}

fn authorize(
    call: reqwest::blocking::RequestBuilder,
    provider: &str,
    oauth: bool,
    token: &str,
) -> reqwest::blocking::RequestBuilder {
    match provider {
        _ if token.is_empty() => call,
        _ if oauth => call.bearer_auth(token),
        "gitlab" => call.header("PRIVATE-TOKEN", token),
        "forgejo" => call.header("Authorization", format!("token {token}")),
        _ => call.bearer_auth(token),
    }
}

// Paginate only the original trusted API URL. Never follow a server-supplied link with credentials.
fn gitlab_diff(call: reqwest::blocking::RequestBuilder) -> Result<String, String> {
    let mut patch = String::new();
    for page in 1..=50 {
        let res = call
            .try_clone()
            .ok_or("Недоступен запрос патча")?
            .query(&[("page", page), ("per_page", 100)])
            .send()
            .and_then(|r| r.error_for_status())
            .map_err(|e| e.without_url().to_string())?;
        let next = res
            .headers()
            .get("x-next-page")
            .and_then(|v| v.to_str().ok())
            .map(str::to_owned);
        let rows: Vec<Value> = serde_json::from_reader(res.take(16 * 1024 * 1024))
            .map_err(|_| "Не удалось получить полный патч GitLab")?;
        append_changes(&mut patch, &rows)?;
        match next.as_deref() {
            Some("") => return Ok(patch),
            None if rows.len() < 100 => return Ok(patch),
            Some(n) if n.parse::<u32>().ok() != Some(page + 1) => {
                return Err("Неполная последовательность страниц diff".into())
            }
            _ => (),
        }
    }
    Err("В MR слишком много файлов. Проверьте полный патч на сервере.".into())
}
fn append_changes(patch: &mut String, rows: &[Value]) -> Result<(), String> {
    for r in rows {
        let name = |key: &str| {
            r[key]
                .as_str()
                .filter(|v| !v.contains(['\n', '\r']))
                .ok_or("Неоднозначный путь в патче")
        };
        let a = name("old_path")?;
        let b = name("new_path")?;
        if r["collapsed"] == true || r["too_large"] == true || r["diff"].as_str().is_none() {
            return Err(format!(
                "GitLab не отдал полный патч файла {b}. Проверьте запрос на сервере."
            ));
        }
        let text = r["diff"].as_str().unwrap_or_default();
        patch.push_str(&format!("diff --git a/{a} b/{b}\n--- a/{a}\n+++ b/{b}\n"));
        if text.is_empty() {
            patch.push_str("Нет текстового патча. Проверьте файл на сервере.\n")
        } else {
            patch.push_str(text);
        }
        if !patch.ends_with('\n') {
            patch.push('\n')
        }
        if patch.len() > 16 * 1024 * 1024 {
            return Err("Патч больше 16 МиБ".into());
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_partial_mr() {
        let mut out = String::new();
        for key in ["collapsed", "too_large"] {
            let row = json!({"old_path":"a","new_path":"b","diff":"",key:true});
            assert!(append_changes(&mut out, &[row]).is_err());
        }
        assert!(out.is_empty());
    }
    #[test]
    fn routes() {
        for p in ["github", "forgejo", "gitlab"] {
            let r = request(p, "user/repo", "create", "Title", "main", "dev").unwrap();
            let data = r.body.unwrap();
            if p == "gitlab" {
                assert_eq!(r.route, "projects/user%2Frepo/merge_requests");
                assert_eq!(data["source_branch"], "dev");
            } else {
                assert_eq!(r.route, "repos/user/repo/pulls");
                assert_eq!(data["head"], "dev");
            }
            let sha = "a".repeat(40);
            let merge = request(p, "user/repo", "merge", &sha, "", "15")
                .unwrap()
                .body
                .unwrap();
            assert_eq!(
                merge[if p == "forgejo" {
                    "head_commit_id"
                } else {
                    "sha"
                }],
                sha
            );
            assert!(request(p, "user/repo", "merge", "HEAD", "", "15").is_err());
            assert!(request(p, "user/repo", "comment", "test", "", "../15").is_err());
            assert!(request(p, "../repo", "list", "", "", "").is_err());
            let r = request(p, "123/repo", "repo", "", "", "")
                .unwrap()
                .body
                .unwrap();
            assert!(r["private"] == true || r["visibility"] == "private");
        }
        assert_eq!(
            request("gitlab", "a/b/c", "list", "", "", "")
                .unwrap()
                .route,
            "projects/a%2Fb%2Fc/merge_requests?state=opened"
        );
    }
}
