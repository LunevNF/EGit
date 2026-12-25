//! Desktop OAuth. The browser and the UI never receive bearer or refresh tokens.
mod profile;
mod vault;
use crate::i18n::{format_message, hosting::*, text};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
pub(crate) use profile::{Account, Profile};
use reqwest::{blocking::Client, Url};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{
    collections::HashMap,
    env,
    io::{BufRead, BufReader, Read, Write},
    net::TcpListener,
    sync::{LazyLock, Mutex},
    thread::sleep,
    time::{Duration, Instant},
};
pub(crate) use vault::{connected, session};

const REDIRECT: &str = "http://127.0.0.1:48127/callback";
#[derive(Clone)]
struct Device {
    code: String,
    until: Instant,
    interval: u64,
    started: Instant,
}
static DEVICES: LazyLock<Mutex<HashMap<String, Device>>> = LazyLock::new(Default::default);
static ACTIVE: LazyLock<Mutex<HashMap<String, String>>> = LazyLock::new(Default::default);

struct Attempt<'a> {
    key: &'a str,
    value: String,
}

impl<'a> Attempt<'a> {
    fn start(key: &'a str, prefix: &str) -> Result<Self, String> {
        let value = nonce()?;
        let mut active = ACTIVE.lock().unwrap();
        let (name, _) = key.split_once('@').ok_or(text(AUTH_CHANGED))?;
        let account = Account::parse(name)?;
        let current = Profile::load(account, prefix)?;
        if (account.named() && !current.custom) || key != account.key(&current) {
            return Err(text(AUTH_CHANGED).into());
        }
        DEVICES.lock().unwrap().remove(key);
        active.insert(key.into(), value.clone());
        Ok(Self { key, value })
    }
}

impl Drop for Attempt<'_> {
    fn drop(&mut self) {
        let mut active = ACTIVE.lock().unwrap();
        if active.get(self.key) == Some(&self.value) {
            active.remove(self.key);
        }
    }
}

pub(crate) fn change_profile(
    key: &str,
    change: impl FnOnce() -> Result<String, String>,
) -> Result<String, String> {
    let mut active = ACTIVE.lock().unwrap();
    if connected(key) {
        return Err(text(LOGOUT_FIRST).into());
    }
    let result = change()?;
    active.remove(key);
    DEVICES.lock().unwrap().remove(key);
    Ok(result)
}
fn active(key: &str, attempt: &str) -> Result<(), String> {
    if ACTIVE
        .lock()
        .unwrap()
        .get(key)
        .is_some_and(|v| v == attempt)
    {
        Ok(())
    } else {
        Err(text(AUTH_CANCEL).into())
    }
}
fn nonce() -> Result<String, String> {
    let mut bytes = [0; 32];
    getrandom::fill(&mut bytes).map_err(|e| e.to_string())?;
    Ok(URL_SAFE_NO_PAD.encode(bytes))
}

fn callback(request: &str, state: &str) -> Option<Result<String, &'static str>> {
    let path = request
        .strip_prefix("GET /callback?")?
        .split_whitespace()
        .next()?;
    let mut args = HashMap::new();
    for (name, value) in Url::parse(&format!("{REDIRECT}?{path}"))
        .ok()?
        .query_pairs()
        .into_owned()
    {
        if args.insert(name, value).is_some() {
            return None;
        }
    }
    if args.get("state")? != state {
        return None;
    }
    match (args.remove("code"), args.remove("error").as_deref()) {
        (Some(c), None) if !c.is_empty() => Some(Ok(c)),
        (None, Some("access_denied")) => Some(Err(text(USER_DENIED))),
        (None, Some(_)) => Some(Err(text(SERVER_DENIED))),
        _ => None,
    }
}
fn receive(listener: TcpListener, state: &str, key: &str) -> Result<String, String> {
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    let start = Instant::now();
    while start.elapsed() < Duration::from_secs(180) {
        active(key, state)?;
        match listener.accept() {
            Ok((mut stream, _)) => {
                stream.set_nonblocking(false).map_err(|e| e.to_string())?;
                stream
                    .set_read_timeout(Some(Duration::from_secs(3)))
                    .map_err(|e| e.to_string())?;
                let mut line = String::new();
                if BufReader::new((&stream).take(8192))
                    .read_line(&mut line)
                    .is_err()
                {
                    continue;
                }
                let code = callback(&line, state);
                let (status, message) = if matches!(code, Some(Ok(_))) {
                    ("200 OK", text(CALLBACK_RECEIVED))
                } else {
                    ("400 Bad Request", text(CALLBACK_INVALID))
                };
                let _ = write!(stream, "HTTP/1.1 {status}\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nEGit: {message}");
                if let Some(code) = code {
                    active(key, state)?;
                    return code.map_err(String::from);
                }
            }
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                sleep(Duration::from_millis(80))
            }
            Err(e) => return Err(e.to_string()),
        }
    }
    Err(text(AUTH_TIMEOUT).into())
}
fn exchange(client: &Client, url: &str, fields: &[(&str, &str)]) -> Result<Value, String> {
    let res = client
        .post(url)
        .header("Accept", "application/json")
        .form(fields)
        .send()
        .map_err(|e| e.without_url().to_string())?;
    if !res.status().is_success() {
        return Err(format!("OAuth HTTP {}", res.status()));
    }
    serde_json::from_reader(res.take(65536)).map_err(|_| text(AUTH_RESPONSE).into())
}
fn wait_device(
    client: &Client,
    host: &str,
    id: &str,
    key: &str,
    device: &Device,
) -> Result<Value, String> {
    let mut seconds = device.interval;
    let mut last = device.started;
    loop {
        active(key, &device.code)?;
        if Instant::now() >= device.until {
            return Err(text(CODE_EXPIRED).into());
        }
        if last.elapsed() < Duration::from_secs(seconds) {
            sleep(Duration::from_millis(150));
            continue;
        }
        let data = exchange(
            client,
            &format!("{host}/login/oauth/access_token"),
            &[
                ("client_id", id),
                ("device_code", &device.code),
                ("grant_type", "urn:ietf:params:oauth:grant-type:device_code"),
            ],
        )?;
        last = Instant::now();
        match data["error"].as_str() {
            Some("authorization_pending") => continue,
            Some("slow_down") => {
                seconds = seconds
                    .saturating_add(5)
                    .max(data["interval"].as_u64().unwrap_or(0))
            }
            Some("access_denied") => return Err(text(DENIED).into()),
            Some("expired_token") => return Err(text(TOKEN_EXPIRED).into()),
            Some(_) => return Err(text(GITHUB_DENIED).into()),
            None => return Ok(data),
        }
    }
}

pub fn auth(
    client: &Client,
    host: &str,
    prefix: &str,
    op: &str,
    key: &str,
    id: &str,
) -> Result<String, String> {
    if matches!(op, "logout" | "oauth-cancel") {
        let mut active = ACTIVE.lock().unwrap();
        active.remove(key);
        DEVICES.lock().unwrap().remove(key);
        drop(active);
        return if op == "logout" {
            vault::clear(key)
        } else {
            Ok(text(AUTH_CANCEL).into())
        };
    }
    if id.is_empty() {
        return Err(format_message(SET_CLIENT_ID, &[&REDIRECT]));
    }
    let attempt;
    let data = if prefix == "EGIT_GITHUB" {
        if matches!(op, "oauth" | "login" | "device-login") {
            let start = Attempt::start(key, prefix)?;
            let res = exchange(
                client,
                &format!("{host}/login/device/code"),
                &[("client_id", id), ("scope", "repo")],
            )?;
            let code = res["device_code"]
                .as_str()
                .ok_or(text(ENABLE_DEVICE))?
                .to_owned();
            let user = res["user_code"].as_str().ok_or(text(NO_CODE))?;
            let device = Device {
                code: code.clone(),
                started: Instant::now(),
                until: Instant::now()
                    + Duration::from_secs(res["expires_in"].as_u64().unwrap_or(900).min(3600)),
                interval: res["interval"].as_u64().unwrap_or(5).max(1),
            };
            {
                let mut active = ACTIVE.lock().unwrap();
                if active.get(key) != Some(&start.value) {
                    return Err(text(AUTH_CANCEL).into());
                }
                active.insert(key.into(), code);
                DEVICES.lock().unwrap().insert(key.into(), device);
            }
            let url = format!("{host}/login/device");
            if op != "oauth" && env::var_os("EGIT_MANUAL_LOGIN").is_none() {
                let _ = webbrowser::open(&url);
            }
            if op == "device-login" {
                return Ok(serde_json::json!({"userCode": user, "url": url}).to_string());
            }
            return Ok(format_message(DEVICE_CODE, &[&user, &url]));
        }
        let device = DEVICES
            .lock()
            .unwrap()
            .remove(key)
            .ok_or(text(START_GITHUB))?;
        attempt = Attempt {
            key,
            value: device.code.clone(),
        };
        wait_device(client, host, id, key, &device)?
    } else {
        let gitlab = prefix == "EGIT_GITLAB";
        let (login, token) = if gitlab {
            ("/oauth/authorize", "/oauth/token")
        } else {
            ("/login/oauth/authorize", "/login/oauth/access_token")
        };
        let listener = TcpListener::bind("127.0.0.1:48127").map_err(|_| text(PORT_BUSY))?;
        attempt = Attempt::start(key, prefix)?;
        let state = attempt.value.clone();
        let verifier = nonce()?;
        let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
        let mut url = Url::parse(&format!("{host}{login}")).map_err(|e| e.to_string())?;
        url.query_pairs_mut().extend_pairs([
            ("client_id", id),
            ("response_type", "code"),
            ("redirect_uri", REDIRECT),
            ("state", &state),
            ("code_challenge", &challenge),
            ("code_challenge_method", "S256"),
        ]);
        if gitlab {
            url.query_pairs_mut().append_pair("scope", "api");
        }
        if env::var_os("EGIT_MANUAL_LOGIN").is_some() {
            eprintln!("{url}");
        } else {
            webbrowser::open(url.as_str()).map_err(|_| text(BROWSER_ERROR))?;
        }
        let code = receive(listener, &state, key)?;
        exchange(
            client,
            &format!("{host}{token}"),
            &[
                ("client_id", id),
                ("code", &code),
                ("redirect_uri", REDIRECT),
                ("grant_type", "authorization_code"),
                ("code_verifier", &verifier),
            ],
        )?
    };
    let mut active = ACTIVE.lock().unwrap();
    if active.get(key) != Some(&attempt.value) {
        return Err(text(AUTH_CANCEL).into());
    }
    active.remove(key);
    vault::store(key, &data, matches!(op, "login" | "oauth-wait"))
}
#[cfg(test)]
mod tests {
    use super::*;

    fn pending(key: &str, code: &str) -> Device {
        let started = Instant::now();
        let device = Device {
            code: code.into(),
            started,
            until: started + Duration::from_secs(10),
            interval: 5,
        };
        ACTIVE.lock().unwrap().insert(key.into(), code.into());
        DEVICES.lock().unwrap().insert(key.into(), device.clone());
        device
    }

    #[test]
    fn cancellation_only_affects_the_exact_instance_and_client() {
        let client = Client::new();
        let host = "https://egit.invalid";
        let keys = [
            "github@https://egit.invalid#one",
            "github@https://egit.invalid#two",
            "github:work@https://egit.invalid#one",
            "github@https://egit.invalid/git#one",
            "gitlab@https://egit.invalid#one",
        ];
        let first = pending(keys[0], "first");
        for key in &keys[1..] {
            pending(key, "other");
        }
        let cancel = |key| auth(&client, host, "EGIT_GITHUB", "oauth-cancel", key, "one").unwrap();
        cancel(keys[0]);
        cancel(keys[0]);
        assert!(active(keys[0], "first").is_err());
        assert!(!DEVICES.lock().unwrap().contains_key(keys[0]));
        assert_eq!(
            wait_device(&client, "", "one", keys[0], &first).unwrap_err(),
            text(AUTH_CANCEL)
        );
        for key in &keys[1..] {
            assert!(active(key, "other").is_ok());
            assert!(DEVICES.lock().unwrap().contains_key(*key));
            cancel(key);
        }
    }

    #[test]
    fn superseded_and_expired_attempts_stop_before_exchange() {
        let key = "github@https://egit.invalid#expiry";
        let client = Client::new();
        let old = pending(key, "old");
        let mut current = pending(key, "new");
        assert_eq!(
            wait_device(&client, "", "expiry", key, &old).unwrap_err(),
            text(AUTH_CANCEL)
        );
        assert!(active(key, "new").is_ok());
        current.until = Instant::now();
        assert_eq!(
            wait_device(&client, "", "expiry", key, &current).unwrap_err(),
            text(CODE_EXPIRED)
        );
        auth(&client, "", "EGIT_GITHUB", "oauth-cancel", key, "expiry").unwrap();
    }

    #[test]
    fn missing_client_and_missing_device_are_local_errors() {
        let client = Client::new();
        let key = "github@https://egit.invalid#missing";
        assert!(auth(&client, "", "EGIT_GITHUB", "login", key, "")
            .unwrap_err()
            .contains("Client ID"));
        assert!(
            auth(&client, "", "EGIT_GITHUB", "oauth-wait", key, "missing")
                .unwrap_err()
                .contains("GitHub")
        );
        assert!(!ACTIVE.lock().unwrap().contains_key(key));
    }

    #[test]
    fn profile_change_invalidates_pending_device_only_after_save() {
        let key = "github@https://egit.invalid#changing";
        // Keep this test entirely in memory, including the expired grant.
        vault::store(
            key,
            &serde_json::json!({"access_token":"sample","expires_in":0}),
            false,
        )
        .unwrap();
        pending(key, "changing");
        assert!(change_profile(key, || Err("save failed".into())).is_err());
        assert!(active(key, "changing").is_ok());
        change_profile(key, || Ok("saved".into())).unwrap();
        assert!(active(key, "changing").is_err());
        assert!(!DEVICES.lock().unwrap().contains_key(key));
        vault::store(key, &serde_json::json!({"access_token":"sample"}), false).unwrap();
        assert!(change_profile(key, || panic!("must sign out first")).is_err());
    }

    #[test]
    fn only_own_attempt_is_removed_on_failure() {
        let key = "github@https://egit.invalid#failure";
        let attempt = Attempt {
            key,
            value: "first".into(),
        };
        ACTIVE.lock().unwrap().insert(key.into(), "next".into());
        drop(attempt);
        assert!(active(key, "next").is_ok());
        drop(Attempt {
            key,
            value: "next".into(),
        });
        assert!(!ACTIVE.lock().unwrap().contains_key(key));
    }

    #[test]
    fn reject_ambiguous_callback_and_only_accept_exact_denial() {
        for query in [
            "code=a&code=b&state=s",
            "code=a&state=bad&state=s",
            "error=access_denied&state=stale",
            "code=ok&error=access_denied&state=s",
            "code=&state=s",
        ] {
            assert!(callback(&format!("GET /callback?{query} HTTP/1.1"), "s").is_none());
        }
        assert!(matches!(
            callback("GET /callback?state=s&error=access_denied HTTP/1.1", "s"),
            Some(Err(_))
        ));
    }

    #[test]
    fn state_is_required() {
        assert_eq!(
            super::callback("GET /callback?code=ok&state=x HTTP/1.1", "x"),
            Some(Ok("ok".into()))
        );
        assert!(super::callback("GET /callback?code=ok&state=y HTTP/1.1", "x").is_none());
        assert!(super::callback("GET /callback?code=ok HTTP/1.1", "x").is_none());
    }
}
