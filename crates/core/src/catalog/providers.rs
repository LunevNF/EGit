//! Presentation hints only. Never invoke Git, follow includes or return remote URLs.
use super::{regular, File, Path, Read};
use crate::oauth::{Account, Profile};
use reqwest::Url;

pub(super) struct Providers(Vec<(&'static str, String)>);

impl Providers {
    pub fn load() -> Self {
        let mut hosts = vec![
            ("github", "https://github.com".into()),
            ("gitlab", "https://gitlab.com".into()),
            ("forgejo", "https://codeberg.org".into()),
        ];
        for provider in ["github", "gitlab", "forgejo"] {
            let Ok(base) = Account::parse(provider) else {
                continue;
            };
            let aliases = base.aliases().unwrap_or_default();
            let prefix = format!("EGIT_{}", provider.to_uppercase());
            for name in std::iter::once(provider).chain(aliases.iter().map(String::as_str)) {
                if let Ok(profile) = Account::parse(name).and_then(|a| Profile::load(a, &prefix)) {
                    if !profile.host.is_empty()
                        && !hosts.iter().any(|(_, host)| host == &profile.host)
                    {
                        hosts.push((provider, profile.host));
                    }
                }
            }
        }
        Self(hosts)
    }

    pub fn detect(&self, git: &Path) -> Option<String> {
        let path = git.join("config");
        if !regular(&path) {
            return None;
        }
        let mut data = String::new();
        const LIMIT: u64 = 256 * 1024;
        if File::open(path)
            .ok()?
            .take(LIMIT + 1)
            .read_to_string(&mut data)
            .ok()?
            > LIMIT as usize
        {
            return None;
        }
        let url = crate::accounts::remote_url(remote(&data)?)?;
        if !matches!(url.scheme(), "http" | "https" | "ssh" | "git") {
            return None;
        }
        let domain = url.host_str()?.to_ascii_lowercase();
        let configured = self
            .0
            .iter()
            .filter_map(|(provider, host)| {
                let base = Url::parse(host).ok()?;
                let prefix = base.path().trim_end_matches('/');
                let path = url.path().strip_prefix(prefix)?.strip_prefix('/')?;
                (base.host_str() == Some(domain.as_str()) && path.contains('/'))
                    .then_some((prefix.len(), *provider))
            })
            .max_by_key(|(length, _)| *length);
        if let Some((_, provider)) = configured {
            return Some(provider.into());
        }
        // A service subdomain is a visual hint only, never an account binding.
        let (service, suffix) = domain.split_once('.')?;
        if suffix.starts_with("com.") || !url.path().trim_start_matches('/').contains('/') {
            return None;
        }
        matches!(service, "github" | "gitlab" | "forgejo").then(|| service.to_owned())
    }
}

// Prefer origin. Other names are safe to display only when the remote is unique.
fn remote(config: &str) -> Option<&str> {
    let mut section = None;
    let mut origin = None;
    let mut other = None;
    let mut ambiguous = false;
    for line in config.lines().map(str::trim) {
        if line.starts_with('[') {
            section = line
                .strip_prefix('[')
                .and_then(|s| s.split_once(']'))
                .and_then(|(header, _)| header.split_once(char::is_whitespace))
                .filter(|(kind, _)| kind.eq_ignore_ascii_case("remote"))
                .map(|(_, name)| name.trim().trim_matches('"'));
            continue;
        }
        let Some(name) = section else { continue };
        let Some((key, value)) = line.split_once('=') else {
            continue;
        };
        if !key.trim().eq_ignore_ascii_case("url") {
            continue;
        }
        let url = value.trim().trim_matches('"');
        if name == "origin" {
            if origin.replace(url).is_some() {
                return None;
            }
        } else if other.replace(url).is_some() {
            ambiguous = true;
        }
    }
    origin.or(if ambiguous { None } else { other })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_a_provider_leaves_the_scanner() {
        let temp = tempfile::tempdir().unwrap();
        let hosts = Providers(vec![
            ("forgejo", "https://git.example".into()),
            ("github", "https://github.com".into()),
            ("gitlab", "https://gitlab.com".into()),
        ]);
        for (url, expected) in [
            ("git@git.example:org/repo.git", Some("forgejo")),
            ("ssh://git@git.example:2222/org/repo.git", Some("forgejo")),
            (
                "https://user:example@github.com/org/repo.git",
                Some("github"),
            ),
            ("https://gitlab.com/group/sub/repo", Some("gitlab")),
            ("https://github.com.example/org/repo", None),
            ("git@gitlab.company.example:org/repo.git", Some("gitlab")),
            ("https://forgejo.example:4443/org/repo", Some("forgejo")),
            ("https://host.example/gitlab.org/repo", None),
            ("../local", None),
        ] {
            std::fs::write(temp.path().join("config"),format!("[remote \"backup\"]\nurl = git@git.example:a/b\n[remote \"origin\"]\n URL = \"{url}\"\n[include]\npath = ./other")).unwrap();
            assert_eq!(hosts.detect(temp.path()).as_deref(), expected);
        }
        assert_eq!(remote("[remote \"a\"]\nurl=x\n[remote \"b\"]\nurl=y"), None);
    }
}
