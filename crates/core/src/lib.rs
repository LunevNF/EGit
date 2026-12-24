pub mod catalog;
mod git;
pub mod i18n;
pub mod shell;
pub mod themes;
pub use git::*;

mod ops;
pub use ops::validate_remote;
mod ai;
pub fn action(path: &str, op: &str, value: &str) -> Result<String, String> {
    match op {
        "suggest" | "ai-server" => ai::suggest(path, op == "ai-server"),
        _ => ops::action(path, op, value),
    }
}
mod hosting;
pub use hosting::hosting;
mod workflow;
pub use workflow::seed;
mod oauth;

/// Open only the published support contact, never a URL supplied by a repository.
pub fn open_telegram() -> Result<(), String> {
    webbrowser::open("https://t.me/LNF777").map_err(|error| error.to_string())
}
