use super::{authorize, Account, Server};
use crate::i18n::{format_message, hosting::*, text};
use crate::validate_remote;
use reqwest::{header::HeaderMap, StatusCode};
use serde::Serialize;
use serde_json::Value;
use std::{collections::BTreeSet, io::Read};

#[derive(Debug, Serialize)]
pub struct RemoteRepo {
    pub path: String,
    /// Empty when the host only offers a supported SSH transport.
    pub https: String,
    /// Empty when the host only offers a supported HTTPS transport.
    pub ssh: String,
}

#[derive(Debug, Serialize)]
pub struct RemoteCatalog {
    pub repos: Vec<RemoteRepo>,
    pub groups: Vec<String>,
    pub more: bool,
}

const LIMIT: usize = 30;

#[derive(Default)]
struct Page {
    rows: Vec<Value>,
    more: bool,
}

fn has_more(headers: &HeaderMap, page: u32, count: usize) -> bool {
    if let Some(next) = headers.get("x-next-page") {
        return !next.is_empty();
    }
    // Never use a server-supplied URL with the current credentials.
    if headers.contains_key("link") {
        return headers.get_all("link").iter().any(|value| {
            value.to_str().is_ok_and(|links| {
                links
                    .split([',', ';'])
                    .any(|s| matches!(s.trim(), "rel=\"next\"" | "rel=next"))
            })
        });
    }
    if let Some(total) = headers
        .get("x-total-count")
        .and_then(|v| v.to_str().ok()?.parse::<u64>().ok())
    {
        return (u64::from(page) - 1) * LIMIT as u64 + (count as u64) < total && count > 0;
    }
    count >= LIMIT
}

fn routes(provider: &str, page: u32) -> Result<(String, String), String> {
    if page == 0 {
        return Err(text(INVALID_REQUEST).into());
    }
    let params = format!("page={page}&per_page={LIMIT}");
    Ok(match provider {
        "github" => (
            format!("user/repos?affiliation=owner,collaborator,organization_member&sort=full_name&direction=asc&{params}"),
            format!("user/orgs?{params}"),
        ),
        "gitlab" => (
            format!("projects?membership=true&order_by=id&sort=asc&{params}"),
            format!("groups?all_available=false&order_by=id&sort=asc&{params}"),
        ),
        "forgejo" => (
            format!("user/repos?order_by=id&page={page}&limit={LIMIT}"),
            format!("user/orgs?page={page}&limit={LIMIT}"),
        ),
        _ => return Err(text(UNKNOWN_HOST).into()),
    })
}

fn name(value: &Value) -> Option<&str> {
    value.as_str().filter(|s| {
        !s.contains('\\')
            && !s.chars().any(|c| c.is_control() || c.is_whitespace())
            && s.split('/').all(|part| !matches!(part, "" | "." | ".."))
    })
}

fn clone_url(value: &Value, ssh: bool) -> String {
    value
        .as_str()
        .filter(|s| {
            let allowed = if ssh {
                s.starts_with("git@") || s.starts_with("ssh://")
            } else {
                s.starts_with("https://")
            };
            allowed && validate_remote(s).is_ok()
        })
        .unwrap_or_default()
        .to_owned()
}

fn catalog(provider: &str, projects: Page, orgs: Page) -> RemoteCatalog {
    let (path_key, https_key, ssh_key) = if provider == "gitlab" {
        ("path_with_namespace", "http_url_to_repo", "ssh_url_to_repo")
    } else {
        ("full_name", "clone_url", "ssh_url")
    };
    let mut groups = BTreeSet::new();
    for org in &orgs.rows {
        let label = match provider {
            "gitlab" => name(&org["full_path"]),
            "forgejo" => name(&org["name"]).or_else(|| name(&org["username"])),
            _ => name(&org["login"]),
        };
        if let Some(group) = label {
            groups.insert(group.to_owned());
        }
    }
    let mut repos = Vec::new();
    for project in &projects.rows {
        let Some(path) = name(&project[path_key]) else {
            continue;
        };
        let Some((owner, _)) = path.rsplit_once('/') else {
            continue;
        };
        // Restricted tokens may list repositories but not organization memberships.
        if project["owner"]["type"] == "Organization" || project["namespace"]["kind"] == "group" {
            groups.insert(owner.to_owned());
        }
        let https = clone_url(&project[https_key], false);
        let ssh = clone_url(&project[ssh_key], true);
        if !https.is_empty() || !ssh.is_empty() {
            repos.push(RemoteRepo {
                path: path.to_owned(),
                https,
                ssh,
            });
        }
    }
    RemoteCatalog {
        repos,
        groups: groups.into_iter().collect(),
        more: projects.more || orgs.more,
    }
}

fn parse_page(
    status: StatusCode,
    headers: HeaderMap,
    body: impl Read,
    page: u32,
    membership: bool,
) -> Result<Page, String> {
    if membership && status == StatusCode::FORBIDDEN {
        return Ok(Page::default());
    }
    if !status.is_success() {
        return Err(format_message(SERVER_ERROR, &[&status]));
    }
    let rows: Vec<Value> =
        serde_json::from_reader(body.take(8 * 1024 * 1024)).map_err(|_| text(API_RESPONSE))?;
    let more = has_more(&headers, page, rows.len());
    Ok(Page { rows, more })
}

/// Lists one 1-based page of the signed-in user's repositories and memberships.
/// Merge groups by full path across pages, including groups inferred from repositories.
pub fn remote_catalog(provider: &str, page: u32) -> Result<RemoteCatalog, String> {
    let account = Account::parse(provider)?;
    let provider = account.provider;
    let (projects, orgs) = routes(provider, page)?;
    let server = Server::load(account)?;
    if account.named() && !server.profile.custom {
        return Err(text(SET_CLIENT).into());
    }
    let client = server.client()?;
    let (oauth, token) = server.credentials(&client)?;
    if token.is_empty() {
        return Err(text(SIGN_IN).into());
    }
    let read = |route: &str, membership: bool| -> Result<Page, String> {
        let request = client.get(format!("{}/{route}", server.api));
        let response = authorize(request, provider, oauth, &token)
            .send()
            .map_err(|e| e.without_url().to_string())?;
        parse_page(
            response.status(),
            response.headers().clone(),
            response,
            page,
            membership,
        )
    };
    let repos = read(&projects, false)?;
    Ok(catalog(provider, repos, read(&orgs, true)?))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn page(rows: Value) -> Page {
        parse_page(
            StatusCode::OK,
            HeaderMap::new(),
            rows.to_string().as_bytes(),
            1,
            false,
        )
        .unwrap()
    }

    #[test]
    fn catalog_requests_include_memberships() {
        let (repo, org) = routes("github", 2).unwrap();
        assert!(repo.contains("owner,collaborator,organization_member"));
        assert_eq!(org, "user/orgs?page=2&per_page=30");
        let (repo, org) = routes("gitlab", 3).unwrap();
        assert!(repo.starts_with("projects?membership=true&"));
        assert!(org.starts_with("groups?all_available=false&"));
        assert!(repo.ends_with("page=3&per_page=30"));
        let (repo, org) = routes("forgejo", 4).unwrap();
        assert!(repo.ends_with("page=4&limit=30"));
        assert_eq!(org, "user/orgs?page=4&limit=30");
        assert!(remote_catalog("github", 0).is_err());
        assert!(remote_catalog("other", 1).is_err());
    }

    #[test]
    fn github_repo_scope_can_list_repos_even_when_read_org_is_missing() {
        let repos = page(json!([
            {"full_name":"studio/api","owner":{"type":"Organization"},"clone_url":"https://github.com/studio/api.git","ssh_url":"git@github.com:studio/api.git"},
            {"full_name":"alex/api","owner":{"type":"User"},"clone_url":"https://github.com/alex/api.git"}
        ]));
        let denied = |membership| {
            parse_page(
                StatusCode::FORBIDDEN,
                HeaderMap::new(),
                "denied".as_bytes(),
                1,
                membership,
            )
        };
        assert!(denied(false).is_err());
        let result = catalog("github", repos, denied(true).unwrap());
        assert_eq!(result.repos.len(), 2);
        assert_eq!(result.groups, ["studio"]);
        assert_eq!(result.repos[0].ssh, "git@github.com:studio/api.git");
        assert_eq!(result.repos[1].ssh, "");
        assert!(!result.more);
    }

    #[test]
    fn gitlab_namespaces_and_empty_groups_are_preserved() {
        let mut orgs = page(json!([{"full_path":"studio/backend"},{"full_path":"studio/empty"}]));
        orgs.more = true;
        let result = catalog(
            "gitlab",
            page(json!([{
                "path_with_namespace":"studio/backend/api","namespace":{"kind":"group"},
                "http_url_to_repo":"https://git.example/studio/backend/api.git",
                "ssh_url_to_repo":"ssh://git@git.example:2222/studio/backend/api.git"
            }])),
            orgs,
        );
        assert_eq!(result.groups, ["studio/backend", "studio/empty"]);
        assert!(result.more);
        assert_eq!(result.repos[0].path, "studio/backend/api");
        assert_eq!(
            result.repos[0].https,
            "https://git.example/studio/backend/api.git"
        );
        assert_eq!(
            result.repos[0].ssh,
            "ssh://git@git.example:2222/studio/backend/api.git"
        );
    }

    #[test]
    fn forgejo_org_aliases_and_unsafe_clone_urls() {
        let result = catalog(
            "forgejo",
            page(json!([
                {"full_name":"demo/a","clone_url":"https://user:token@git.example/demo/a.git","ssh_url":"git@git.example:demo/a.git"},
                {"full_name":"demo/b","clone_url":"file:///tmp/b","ssh_url":"ext::invalid"},
                {"full_name":"demo/../c","clone_url":"https://git.example/c"},
                {"full_name":"demo/d","clone_url":"https://git.example/d?access_token=test"}
            ])),
            page(json!([{"name":"demo"},{"username":"studio"}])),
        );
        assert_eq!(result.groups, ["demo", "studio"]);
        assert_eq!(result.repos.len(), 1);
        assert!(result.repos[0].https.is_empty());
        assert_eq!(result.repos[0].ssh, "git@git.example:demo/a.git");
    }

    #[test]
    fn pagination_honors_server_headers_even_for_full_last_pages() {
        let mut headers = HeaderMap::new();
        assert!(has_more(&headers, 1, LIMIT));
        assert!(!has_more(&headers, 1, LIMIT - 1));
        headers.insert("x-total-count", "60".parse().unwrap());
        assert!(has_more(&headers, 1, LIMIT));
        assert!(!has_more(&headers, 2, LIMIT));
        headers.insert(
            "link",
            r#"<https://other.invalid/>; rel="next", <https://other.invalid/>; rel="last""#
                .parse()
                .unwrap(),
        );
        assert!(has_more(&headers, 2, 1));
        headers.insert("link", r#"</previous>; rel="prev""#.parse().unwrap());
        assert!(!has_more(&headers, 2, LIMIT));
        headers.insert("x-next-page", "3".parse().unwrap());
        assert!(has_more(&headers, 2, 1));
        headers.insert("x-next-page", "".parse().unwrap());
        assert!(!has_more(&headers, 2, LIMIT));
        assert!(parse_page(StatusCode::OK, headers, "{}".as_bytes(), 1, false).is_err());
    }
}
