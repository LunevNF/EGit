use crate::i18n::{format_message, hosting::*, text};
use crate::oauth::{Account, Profile};
use reqwest::{blocking::Client, redirect::Policy};
use serde::Serialize;
use serde_json::{json, Value};
use std::{io::Read, time::Duration};

mod avatars;
pub use avatars::{cached_avatar, commit_avatar};
mod catalog;
mod review;
pub use catalog::{remote_catalog, RemoteCatalog, RemoteRepo};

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
        return Err(text(PROJECT_NAME).into());
    }
    if matches!(op, "repo" | "public-repo") {
        let private = op == "repo";
        if parts.len() > 2 {
            return Err(text(NAME_REQUIRED).into());
        }
        let name = parts.last().unwrap();
        let org = (parts.len() == 2).then_some(parts[0]);
        let (route, body) = if gl {
            let mut data = json!({"name":name,"visibility":if private{"private"}else{"public"},"initialize_with_readme":false});
            if let Some(id) = org {
                data["namespace_id"] = json!(id.parse::<u64>().map_err(|_| text(NAMESPACE))?);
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
        return Err(text(OWNER_REQUIRED).into());
    }
    let path = if gl {
        format!("projects/{}", project.replace('/', "%2F"))
    } else {
        format!("repos/{project}")
    };
    let pulls = if gl { "merge_requests" } else { "pulls" };
    if matches!(op, "create-described" | "release-described") {
        let payload: Value = serde_json::from_str(value).map_err(|_| text(INVALID_REQUEST))?;
        let title = payload["title"].as_str().ok_or(text(INVALID_REQUEST))?;
        let description = payload["body"].as_str().ok_or(text(INVALID_REQUEST))?;
        let command = if op == "create-described" {
            "create"
        } else {
            "release"
        };
        let mut req = request(provider, project, command, title, base, head)?;
        let body = req.body.as_mut().ok_or(text(INVALID_REQUEST))?;
        if command == "release" && !payload["draft"].is_null() {
            let draft = payload["draft"].as_bool().ok_or(text(INVALID_REQUEST))?;
            if draft && gl {
                return Err(text(INVALID_REQUEST).into());
            }
            if !gl {
                body["draft"] = json!(draft);
            }
        }
        if !description.is_empty() || command == "create" {
            body[if gl { "description" } else { "body" }] = json!(description);
        }
        return Ok(req);
    }
    let sha = |v: &str| matches!(v.len(), 40 | 64) && v.bytes().all(|b| b.is_ascii_hexdigit());
    let op = if op == "review-state" { "detail" } else { op };
    if matches!(
        op,
        "detail" | "comment" | "merge" | "review-diff" | "approve" | "comments"
    ) && !head.parse::<u64>().is_ok_and(|n| n > 0)
    {
        return Err(text(REQUEST_NUMBER).into());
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
        "reviews-closed" | "reviews-merged" | "release-list" | "reviews" => {
            let (resource, filter) = match op {
                "release-list" => ("releases", ""),
                "reviews-closed" => (pulls, "state=closed&"),
                "reviews-merged" if gl => (pulls, "state=merged&"),
                "reviews-merged" => return Err(text(INVALID_REQUEST).into()),
                _ => (pulls, if gl { "state=opened&" } else { "state=open&" }),
            };
            let page = if value.is_empty() {
                1
            } else {
                value
                    .parse::<u32>()
                    .ok()
                    .filter(|n| *n > 0)
                    .ok_or(text(INVALID_REQUEST))?
            };
            let size = if provider == "forgejo" {
                "limit"
            } else {
                "per_page"
            };
            (
                format!("{path}/{resource}?{filter}page={page}&{size}=30"),
                None,
            )
        }
        "list" => (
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
        _ => return Err(text(INVALID_REQUEST).into()),
    };
    Ok(Request { route, body })
}

fn review_state(v: &Value, provider: &str) -> Value {
    // Missing server support is not evidence that automatic merging is off.
    let automatic = match provider {
        "github" => v.get("auto_merge").map(|mode| !mode.is_null()),
        "gitlab" => v["merge_when_pipeline_succeeds"].as_bool(),
        _ => None,
    };
    json!({
        "sha":v["head"]["sha"].as_str().or_else(||v["sha"].as_str()),
        "from":v["head"]["ref"].as_str().or_else(||v["source_branch"].as_str()),
        "to":v["base"]["ref"].as_str().or_else(||v["target_branch"].as_str()),
        "automatic":automatic,
        "open":matches!(v["state"].as_str(),Some("open"|"opened")) && v["merged"] != true
    })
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

struct Server {
    profile: Profile,
    prefix: String,
    key: String,
    fallback: String,
    api: String,
}

impl Server {
    fn load(account: Account<'_>) -> Result<Self, String> {
        let provider = account.provider;
        let suffix = match provider {
            "github" => "api/v3",
            "gitlab" => "api/v4",
            "forgejo" => "api/v1",
            _ => return Err(text(UNKNOWN_HOST).into()),
        };
        let prefix = format!("EGIT_{}", provider.to_uppercase());
        let profile = Profile::load(account, &prefix)?;
        let host = profile.host.as_str();
        let key = account.key(&profile);
        let fallback = account.setting(&prefix, "TOKEN").unwrap_or_default();
        let api = if provider == "github" && host == "https://github.com" {
            "https://api.github.com".to_owned()
        } else {
            format!("{host}/{suffix}")
        };
        Ok(Self {
            profile,
            prefix,
            key,
            fallback,
            api,
        })
    }

    fn client(&self) -> Result<Client, String> {
        if self.profile.host.is_empty() {
            return Err(text(SET_CLIENT).into());
        }
        Client::builder()
            .user_agent(concat!("EGit/", env!("CARGO_PKG_VERSION"), " (LunevNF)"))
            .redirect(Policy::none())
            .timeout(Duration::from_secs(30))
            .build()
            .map_err(|e| e.to_string())
    }

    fn credentials(&self, client: &Client) -> Result<(bool, String), String> {
        if !self.fallback.is_empty() {
            return Ok((false, self.fallback.clone()));
        }
        let session = crate::oauth::session(
            client,
            &self.key,
            &self.profile.host,
            &self.prefix,
            &self.profile.id,
        )?;
        Ok((session.is_some(), session.unwrap_or_default()))
    }
}

#[derive(Clone, Debug, Serialize)]
pub(crate) struct AccountSummary {
    pub provider: String,
    pub host: String,
    pub connected: bool,
}

pub(crate) fn account_profiles(provider: &str) -> Result<Vec<AccountSummary>, String> {
    let account = Account::parse(provider)?;
    let aliases = account.aliases()?;
    let mut rows = Vec::with_capacity(aliases.len() + 1);
    for name in std::iter::once(account.provider).chain(aliases.iter().map(String::as_str)) {
        let item = Account::parse(name)?;
        let server = Server::load(item)?;
        if item.named() && !server.profile.custom {
            continue;
        }
        rows.push(AccountSummary {
            provider: name.to_owned(),
            host: server.profile.host,
            connected: !server.fallback.is_empty() || crate::oauth::connected(&server.key),
        });
    }
    Ok(rows)
}

pub fn hosting(
    provider: &str,
    project: &str,
    op: &str,
    value: &str,
    base: &str,
    head: &str,
) -> Result<String, String> {
    if op == "profiles" {
        return serde_json::to_string(&account_profiles(provider)?).map_err(|e| e.to_string());
    }
    let account = Account::parse(provider)?;
    if op == "open-applications" {
        webbrowser::open(&account.applications_url(value)?).map_err(|_| text(BROWSER_ERROR))?;
        return Ok(String::new());
    }
    let provider = account.provider;
    let server = Server::load(account)?;
    let profile = &server.profile;
    let host = profile.host.as_str();
    if op == "profile" {
        let available = !account.named() || profile.custom;
        return Ok(
            json!({"host":host,"applicationsPath":account.applications_path(),"configured":available && !profile.id.is_empty() && !host.is_empty(),
            "connected":available && (!server.fallback.is_empty()||crate::oauth::connected(&server.key)),
            "managed":profile.managed,"custom":profile.custom,"externalToken":!server.fallback.is_empty()})
            .to_string(),
        );
    }
    if matches!(op, "configure" | "reset-profile") {
        return crate::oauth::change_profile(&server.key, || {
            let current = Profile::load(account, &server.prefix)?;
            if current.host != profile.host
                || current.id != profile.id
                || current.custom != profile.custom
            {
                return Err(text(PROFILE_CHANGED).into());
            }
            current.change(account, op, value, base)
        });
    }
    if account.named() && !profile.custom {
        return Err(text(SET_CLIENT).into());
    }
    let client = server.client()?;
    if matches!(
        op,
        "login"
            | "device-login"
            | "oauth"
            | "logout"
            | "oauth-confirm"
            | "oauth-wait"
            | "oauth-cancel"
    ) {
        if !matches!(op, "logout" | "oauth-cancel") && !server.fallback.is_empty() {
            return Err(text(UNSET_TOKEN).into());
        }
        if provider != "github" && matches!(op, "device-login" | "oauth-confirm" | "oauth-wait") {
            return Err(text(DEVICE_ONLY).into());
        }
        return crate::oauth::auth(&client, host, &server.prefix, op, &server.key, &profile.id);
    }
    if op == "server" {
        let mode = if !server.fallback.is_empty() {
            text(ENV_TOKEN)
        } else if crate::oauth::connected(&server.key) {
            "OAuth"
        } else {
            text(NO_TOKEN)
        };
        return Ok(format!("{host}  {mode}"));
    }
    let (oauth, token) = server.credentials(&client)?;
    let api = &server.api;
    if op == "whoami" {
        if token.is_empty() {
            return Err(text(SIGN_IN).into());
        }
        let response = authorize(client.get(format!("{api}/user")), provider, oauth, &token)
            .send()
            .map_err(|e| e.without_url().to_string())?;
        if !response.status().is_success() {
            return Err(format_message(LOGIN_HTTP, &[&response.status()]));
        }
        let user: Value =
            serde_json::from_reader(response.take(1024 * 1024)).map_err(|_| text(READ_PROFILE))?;
        let name = if provider == "gitlab" {
            "username"
        } else {
            "login"
        };
        return user[name]
            .as_str()
            .filter(|v| !v.is_empty())
            .map(str::to_owned)
            .ok_or(text(MISSING_NAME).into());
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
                return Err(format_message(READ_REVIEW_STATUS, &[&response.status()]));
            }
            serde_json::from_reader(response.take(4 * 1024 * 1024))
                .map_err(|_| text(READ_REVIEW).to_string())
        };
        if op == "line-comments" {
            return review::comments(provider, &detail.route, read);
        }
        let refs = review::Refs::parse(provider, &read(&detail.route)?)?;
        if op == "review-context" {
            let patch = hosting(account.name, project, "review-diff", "", "", head)?;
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
            return Err(format_message(TOKEN_REQUIRED, &[&server.prefix]));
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
        return Err(format_message(SERVER_ERROR, &[&response.status()]));
    }
    if op == "merge" && provider == "forgejo" {
        return Ok(text(ACCEPTED).into());
    }
    if op == "approve" {
        return Ok(text(APPROVED).into());
    }
    if op == "review-diff" && provider != "gitlab" {
        let mut patch = String::new();
        response
            .take(16 * 1024 * 1024 + 1)
            .read_to_string(&mut patch)
            .map_err(|_| text(PATCH_UTF8))?;
        if patch.len() > 16 * 1024 * 1024 || (!patch.is_empty() && !patch.starts_with("diff --")) {
            return Err(text(PATCH_FORMAT).into());
        }
        return Ok(patch);
    }
    let v: Value =
        serde_json::from_reader(response.take(4 * 1024 * 1024)).map_err(|_| text(API_RESPONSE))?;
    if matches!(op, "repo" | "public-repo") {
        let private = op == "repo";
        if !(v["private"] == private
            || v["visibility"] == if private { "private" } else { "public" })
        {
            return Err(text(VISIBILITY).into());
        }
        return v[if provider == "gitlab" {
            "http_url_to_repo"
        } else {
            "clone_url"
        }]
        .as_str()
        .map(str::to_owned)
        .ok_or(text(MISSING_URL).into());
    }
    if matches!(
        op,
        "comments" | "reviews" | "reviews-closed" | "reviews-merged" | "release-list"
    ) {
        let rows = v.as_array().ok_or(text(INVALID_RESPONSE))?;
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
                        "{}{}: {}",
                        field(r, "/author/username"),
                        field(r, "/user/login"),
                        field(r, "/body")
                    )
                })
                .collect::<Vec<_>>()
                .join("\n\n"));
        }
        return Ok(Value::Array(
            rows.iter()
                .map(|r| library_entry(r, op == "release-list"))
                .collect(),
        )
        .to_string());
    }
    if op == "review-state" {
        return Ok(review_state(&v, provider).to_string());
    }
    if op == "detail" {
        let field = |key: &str| v[key].as_str().unwrap_or_default();
        let sha = v["head"]["sha"].as_str().unwrap_or_else(|| field("sha"));
        return Ok(format!(
            "{}\n{}  {}\n{}",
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
            Ok(text(MERGED).into())
        } else {
            Err(text(UNCONFIRMED).into())
        };
    }
    if matches!(op, "comment" | "line-comment") {
        return Ok(text(COMMENT_SENT).into());
    }
    if op == "checks" {
        let checks = v
            .as_array()
            .or_else(|| v["check_runs"].as_array())
            .ok_or(text(CHECKS_UNAVAILABLE))?;
        if checks.is_empty() {
            return Ok(text(NO_CHECKS).into());
        }
        return Ok(checks
            .iter()
            .map(|item| {
                let first = |keys: &[&str]| {
                    keys.iter()
                        .find_map(|k| item[*k].as_str())
                        .unwrap_or_default()
                };
                format!(
                    "{}: {}  {}",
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
            return Ok(text(EMPTY_LIST).into());
        }
        return Ok(items.iter().map(describe).collect::<Vec<_>>().join("\n"));
    }
    Ok(describe(&v))
}

fn library_entry(r: &Value, release: bool) -> Value {
    let body = r["body"]
        .as_str()
        .or_else(|| r["description"].as_str())
        .unwrap_or_default();
    if release {
        return json!({
            "title": r["name"].as_str().filter(|s| !s.is_empty()).unwrap_or_else(||r["tag_name"].as_str().unwrap_or_default()),
            "tag":r["tag_name"], "body":body,
            "date":r["published_at"].as_str().or_else(||r["released_at"].as_str()).or_else(||r["created_at"].as_str()),
            "author":r["author"]["login"].as_str().or_else(||r["author"]["username"].as_str()),
            "draft":r["draft"]==true, "prerelease":r["prerelease"]==true
        });
    }
    json!({
        "number":r.get("number").unwrap_or(&r["iid"]), "title":r["title"],"body":body,
        "status":if r["merged"]==true || !r["merged_at"].is_null() { "merged" } else { r["state"].as_str().unwrap_or_default() },
        "from":r.pointer("/head/ref").unwrap_or(&r["source_branch"]),
        "to":r.pointer("/base/ref").unwrap_or(&r["target_branch"]),
        "sha":r.pointer("/head/sha").unwrap_or(&r["sha"]),
        "author":r.pointer("/user/login").unwrap_or(&r["author"]["username"])
    })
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
    let (owner, name) = project.split_once('/').ok_or(text(TEST_PROJECT))?;
    if !name.starts_with("egit-test-")
        || owner.is_empty()
        || ![name, owner]
            .iter()
            .all(|s| s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-'))
    {
        return Err(text(TEST_ONLY).into());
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
        return Err(text(PRIVATE_TEST).into());
    }
    let first = branch == "main";
    if !first {
        if branch != "feature/check"
            || base.len() != 40
            || !base.bytes().all(|b| b.is_ascii_hexdigit())
        {
            return Err(text(TEST_BRANCH).into());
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
        return Err(text(NON_MAIN).into());
    }
    result["commit"]["sha"]
        .as_str()
        .map(str::to_owned)
        .ok_or(text(NO_TEST_SHA).into())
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
            .ok_or(text(PATCH_REQUEST))?
            .query(&[("page", page), ("per_page", 100)])
            .send()
            .and_then(|r| r.error_for_status())
            .map_err(|e| e.without_url().to_string())?;
        let next = res
            .headers()
            .get("x-next-page")
            .and_then(|v| v.to_str().ok())
            .map(str::to_owned);
        let rows: Vec<Value> =
            serde_json::from_reader(res.take(16 * 1024 * 1024)).map_err(|_| text(GITLAB_PATCH))?;
        append_changes(&mut patch, &rows)?;
        match next.as_deref() {
            Some("") => return Ok(patch),
            None if rows.len() < 100 => return Ok(patch),
            Some(n) if n.parse::<u32>().ok() != Some(page + 1) => {
                return Err(text(PAGE_SEQUENCE).into())
            }
            _ => (),
        }
    }
    Err(text(TOO_MANY_FILES).into())
}
fn append_changes(patch: &mut String, rows: &[Value]) -> Result<(), String> {
    for r in rows {
        let name = |key: &str| {
            r[key]
                .as_str()
                .filter(|v| !v.contains(['\n', '\r']))
                .ok_or(text(AMBIGUOUS_PATH))
        };
        let a = name("old_path")?;
        let b = name("new_path")?;
        if r["collapsed"] == true || r["too_large"] == true || r["diff"].as_str().is_none() {
            return Err(format_message(TRUNCATED, &[&b]));
        }
        let diff = r["diff"].as_str().unwrap_or_default();
        patch.push_str(&format!("diff --git a/{a} b/{b}\n--- a/{a}\n+++ b/{b}\n"));
        if diff.is_empty() {
            patch.push_str(text(NO_PATCH))
        } else {
            patch.push_str(diff);
        }
        if !patch.ends_with('\n') {
            patch.push('\n')
        }
        if patch.len() > 16 * 1024 * 1024 {
            return Err(text(PATCH_LIMIT).into());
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
    fn library_routes_and_payloads() {
        for p in ["github", "forgejo", "gitlab"] {
            let r = request(p, "a/b", "reviews-closed", "2", "", "").unwrap();
            assert!(r.route.contains("state=closed&page=2&"));
            assert!(request(p, "a/b", "release-list", "1&state=all", "", "").is_err());
            let payload = json!({"title":"Title","body":"More\ntext"}).to_string();
            for op in ["create-described", "release-described"] {
                let data = request(p, "a/b", op, &payload, "main", "dev")
                    .unwrap()
                    .body
                    .unwrap();
                assert_eq!(
                    data[if p == "gitlab" { "description" } else { "body" }],
                    "More\ntext"
                );
            }
        }
        let gitlab = library_entry(
            &json!({"tag_name":"v1","description":"body","released_at":"today"}),
            true,
        );
        assert_eq!(gitlab["title"], "v1");
        assert_eq!(gitlab["date"], "today");
        assert_eq!(
            library_entry(&json!({"state":"closed","merged_at":"date"}), false)["status"],
            "merged"
        );
    }
    #[test]
    fn release_drafts_and_auto_merge_guards() {
        for p in ["github", "gitlab", "forgejo"] {
            let data = json!({"title":"Build","body":"","draft":true}).to_string();
            let req = request(p, "a/b", "release-described", &data, "", "v1");
            if p == "gitlab" {
                assert!(req.is_err());
            } else {
                assert_eq!(req.unwrap().body.unwrap()["draft"], true);
            }
            assert!(request(p, "a/b", "review-state", "", "", "invalid").is_err());
            assert!(review_state(&json!({}), p)["automatic"].is_null());
        }
        assert_eq!(
            review_state(&json!({"auto_merge":null}), "github")["automatic"],
            false
        );
        assert_eq!(
            review_state(&json!({"auto_merge":{}}), "github")["automatic"],
            true
        );
        assert_eq!(
            review_state(&json!({"merge_when_pipeline_succeeds":true}), "gitlab")["automatic"],
            true
        );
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
