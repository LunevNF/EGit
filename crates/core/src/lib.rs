mod audit_model;
pub use audit_model::audit_project;
pub mod catalog;
mod git;
pub mod i18n;
pub mod shell;
pub mod themes;
pub use git::*;

// A zero patch is valid for releases. Only CI supplies the release marker.
pub const APP_VERSION: &str = match option_env!("EGIT_RELEASE_VERSION") {
    Some(_) => env!("CARGO_PKG_VERSION"),
    None => concat!(env!("CARGO_PKG_VERSION"), "-dev"),
};

mod ops;
pub use ops::{history_action, validate_remote};
mod accounts;
pub use accounts::{bind_account, repo_account, repo_profile, RepoProfile};
mod ai;
pub fn action(path: &str, op: &str, value: &str) -> Result<String, String> {
    match op {
        "suggest" | "ai-server" => ai::suggest(path, op == "ai-server"),
        _ => ops::action(path, op, value),
    }
}
mod hosting;
pub use hosting::{
    cached_avatar, commit_avatar, hosting, remote_catalog, RemoteCatalog, RemoteRepo,
};
mod workflow;
pub use workflow::seed;
mod oauth;

/// Open only the published support contact, never a URL supplied by a repository.
pub fn open_telegram() -> Result<(), String> {
    webbrowser::open("https://t.me/LNF777").map_err(|error| error.to_string())
}

fn hex(bytes: &[u8]) -> String {
    use std::fmt::Write;
    bytes
        .iter()
        .fold(String::with_capacity(bytes.len() * 2), |mut s, b| {
            let _ = write!(s, "{b:02x}");
            s
        })
}
