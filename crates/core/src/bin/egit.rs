use egit_core::i18n::{client, text};
use egit_core::{
    action, catalog, commit, diff, file_history, history, hosting, hunk, init, locate, stage,
    status,
};
use serde_json::{json, Value};

const HELP: &str = "egit --version
egit git-info | git-check FILE | git-save FILE | git-auto
egit scan|cached|locate|status|history PATH [FILE]
egit diff PATH MODE [A B FILE]
egit init|stage|unstage|commit PATH VALUE
egit hunk PATH FILE stage|unstage INDEX < diff.patch
egit action PATH OP [VALUE]
egit hosting PROVIDER PROJECT OP [VALUE BASE HEAD]";

fn execute() -> Result<Value, String> {
    let argv = std::env::args().skip(1).collect::<Vec<_>>();
    let a = |i: usize| argv.get(i).map(String::as_str).unwrap_or("");
    let path = if a(1).is_empty() { "." } else { a(1) };
    let result = match a(0) {
        "git-info" => json!(egit_core::git_info()?),
        "git-check" if argv.len() == 2 => json!(egit_core::git_check(a(1))?),
        "git-save" if argv.len() == 2 && !a(1).is_empty() => json!(egit_core::git_save(a(1))?),
        "git-auto" if argv.len() == 1 => json!(egit_core::git_save("")?),
        "scan" => json!(catalog::indexed_scan(path)?),
        "cached" => json!(catalog::cached(path)?),
        "locate" => json!(locate(path)?),
        "status" => json!(status(path)?),
        "history" if !a(2).is_empty() => json!(file_history(path, a(2))?),
        "history" => json!(history(path)?),
        "diff" => json!(diff(path, a(2), a(3), a(4), a(5))?),
        "init" => {
            init(path, if a(2).is_empty() { "main" } else { a(2) })?;
            json!(true)
        }
        "stage" | "unstage" => {
            stage(path, a(2), a(0) == "stage")?;
            json!(true)
        }
        "hunk" if matches!(a(3), "stage" | "unstage") => {
            use std::io::{self, Read};
            let index = a(4).parse().map_err(|_| text(client::HUNK_NUMBER))?;
            let patch = io::read_to_string(io::stdin().take(16 * 1024 * 1024 + 1))
                .map_err(|e| e.to_string())?;
            hunk(path, a(2), a(3) == "stage", &patch, index)?;
            json!(true)
        }
        "commit" => {
            commit(path, a(2))?;
            json!(true)
        }
        "action" => json!(action(path, a(2), a(3))?),
        "hosting" if a(1) == "github" && a(3) == "login" => {
            eprintln!("{}", hosting("github", "", "login", "", "", "")?);
            json!(hosting("github", "", "oauth-wait", "", "", "")?)
        }
        "hosting" => json!(hosting(a(1), a(2), a(3), a(4), a(5), a(6))?),
        "--help" | "-h" | "" => json!(HELP),
        _ => return Err(text(client::COMMAND).into()),
    };
    Ok(result)
}
fn main() {
    if std::env::args_os().skip(1).eq(["--version"]) {
        println!("{}", egit_core::APP_VERSION);
        return;
    }
    match execute() {
        Ok(v) => println!("{v}"),
        Err(e) => {
            eprintln!("{}", json!({"error":e}));
            std::process::exit(1)
        }
    }
}
