use super::{authorize, Account, Server};
use base64::{engine::general_purpose::STANDARD, Engine};
use reqwest::{
    blocking::{Client, RequestBuilder},
    redirect::Policy,
    Url,
};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{io::Read, time::Duration};

fn read(call: RequestBuilder, limit: u64) -> Option<Vec<u8>> {
    let response = call.timeout(Duration::from_secs(6)).send().ok()?;
    if !response.status().is_success() || response.content_length().is_some_and(|n| n > limit) {
        return None;
    }
    let mut bytes = vec![];
    response.take(limit + 1).read_to_end(&mut bytes).ok()?;
    (bytes.len() as u64 <= limit).then_some(bytes)
}

fn avatar_url(host: &str, value: &str) -> Option<Url> {
    let base = Url::parse(host).ok()?;
    let url = base.join(value).ok()?;
    let github = host == "https://github.com"
        && url.host_str() == Some("avatars.githubusercontent.com")
        && url.port().is_none();
    (url.scheme() == "https"
        && url.username().is_empty()
        && url.password().is_none()
        && (url.origin() == base.origin() || github))
        .then_some(url)
}

fn image(bytes: &[u8]) -> Option<String> {
    let kind = if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        "png"
    } else if bytes.starts_with(b"\xff\xd8\xff") {
        "jpeg"
    } else if bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WEBP") {
        "webp"
    } else if bytes.starts_with(b"GIF89a") || bytes.starts_with(b"GIF87a") {
        "gif"
    } else {
        return None;
    };
    Some(format!(
        "data:image/{kind};base64,{}",
        STANDARD.encode(bytes)
    ))
}

// Resolve the linked account by SHA, without sending local author names or emails.
pub fn commit_avatar(path: &str, hash: &str, gravatar: bool) -> Option<String> {
    let commit = crate::commit_details(path, hash).ok()?;
    if commit.hash != hash {
        return None;
    }
    provider_avatar(path, hash).or_else(|| {
        if !gravatar {
            return None;
        }
        let url = gravatar_url(&commit.email)?;
        let client = Client::builder().redirect(Policy::none()).build().ok()?;
        image(&read(client.get(url), 512 * 1024)?)
    })
}

fn gravatar_url(email: &str) -> Option<String> {
    let email = email.trim().to_lowercase();
    let (name, domain) = email.split_once('@')?;
    if name.is_empty() || domain.is_empty() || email.contains(char::is_whitespace) {
        return None;
    }
    let hash = crate::hex(&Sha256::digest(email.as_bytes()));
    Some(format!("https://gravatar.com/avatar/{hash}?s=64&d=404"))
}

fn provider_avatar(path: &str, hash: &str) -> Option<String> {
    let repo = crate::repo_profile(path).ok()?;
    let account = Account::parse(&repo.provider).ok()?;
    let server = Server::load(account).ok()?;
    if repo.project.is_empty() {
        return None;
    }
    let client = server.client().ok()?;
    let (oauth, token) = server.credentials(&client).ok()?;
    let host = &server.profile.host;
    let api = &server.api;
    let project = &repo.project;
    let (call, pointer) = match account.provider {
        "gitlab" => {
            let query = "query Avatar($path: ID!, $sha: String!) {
              project(fullPath: $path) { repository { commit(ref: $sha) { author { avatarUrl } } } }
            }";
            let call = client.post(format!("{host}/api/graphql")).json(&json!({
                "query":query,"variables":{"path":project,"sha":hash}
            }));
            (call, "/data/project/repository/commit/author/avatarUrl")
        }
        "github" | "forgejo" => {
            if project.split('/').count() != 2
                || project.split('/').any(|p| {
                    p.is_empty()
                        || matches!(p, "." | "..")
                        || !p
                            .bytes()
                            .all(|c| c.is_ascii_alphanumeric() || b"-_.".contains(&c))
                })
            {
                return None;
            }
            let route = if account.provider == "github" {
                "commits"
            } else {
                "git/commits"
            };
            let call = client
                .get(format!("{api}/repos/{project}/{route}/{hash}"))
                .query(&[("per_page", "1"), ("stat", "false"), ("files", "false")]);
            (call, "/author/avatar_url")
        }
        _ => return None,
    };
    let bytes = read(
        authorize(call, account.provider, oauth, &token),
        2 * 1024 * 1024,
    )?;
    let data: Value = serde_json::from_slice(&bytes).ok()?;
    let mut url = avatar_url(host, data.pointer(pointer)?.as_str()?)?;
    if url.host_str() == Some("avatars.githubusercontent.com") {
        url.query_pairs_mut().append_pair("s", "64");
    }
    // Never forward API credentials to image endpoints or follow redirects.
    image(&read(client.get(url), 512 * 1024)?)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn gravatar_normalizes_email_and_requests_no_placeholder() {
        let url = gravatar_url(" Example@Example.Org ").unwrap();
        assert_eq!(Some(url.clone()), gravatar_url("example@example.org"));
        assert!(!url.contains("example"));
        assert!(url.ends_with("?s=64&d=404"));
        assert!(gravatar_url("").is_none());
    }
    #[test]
    fn restrict_avatar_sources_and_formats() {
        let host = "https://git.example.org";
        assert!(avatar_url(host, "/uploads/42.png").is_some());
        assert!(avatar_url(host, "//other.example.org/avatar").is_none());
        assert!(avatar_url(host, "http://git.example.org/photo").is_none());
        assert!(avatar_url(host, "https://user@git.example.org/image").is_none());
        let cdn = "https://avatars.githubusercontent.com/u/42";
        assert!(avatar_url("https://github.com", cdn).is_some());
        assert!(avatar_url(host, cdn).is_none());
        assert!(image(b"<svg></svg>").is_none());
        assert!(image(b"\xff\xd8\xff")
            .unwrap()
            .starts_with("data:image/jpeg;base64,"));
    }
}
