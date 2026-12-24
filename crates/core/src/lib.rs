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
