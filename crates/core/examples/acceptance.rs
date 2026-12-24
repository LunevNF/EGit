//! Explicit opt-in only. Creates a private scratch project on the selected server.
use egit_core::{action, commit, hosting, init, stage};
use std::fs;

fn main() -> Result<(), String> {
    let args = std::env::args().skip(1).collect::<Vec<_>>();
    let [service, name, permission] = args.as_slice() else {
        return Err("provider egit-test-XXX --create-private-test".into());
    };
    if permission != "--create-private-test"
        || !name.starts_with("egit-test-")
        || !name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
    {
        return Err("Проверьте параметры тестового проекта".into());
    }
    let call = |project: &str, op: &str, value: &str, base: &str, head: &str| {
        hosting(service, project, op, value, base, head)
    };
    println!("{}", call("", "server", "", "", "")?);
    println!("{}", call("", "oauth", "", "", "")?);
    if service == "github" {
        println!("После подтверждения на GitHub нажмите Enter");
        let mut answer = String::new();
        if std::io::stdin()
            .read_line(&mut answer)
            .map_err(|e| e.to_string())?
            == 0
        {
            return Err("Для Device Flow нужен интерактивный терминал".into());
        }
        println!("{}", call("", "oauth-confirm", "", "", "")?);
    }
    let remote = call(name, "repo", "", "", "")?;
    egit_core::validate_remote(&remote)?;
    let parsed = reqwest::Url::parse(&remote).map_err(|e| e.to_string())?;
    let segments = parsed
        .path()
        .trim_matches('/')
        .trim_end_matches(".git")
        .split('/')
        .collect::<Vec<_>>();
    if segments.len() < 2 || segments.last() != Some(&name.as_str()) {
        return Err("Неожиданный проект".into());
    }
    let project = segments[segments.len() - 2..].join("/");
    println!("DELETE AFTER ACCEPTANCE: {project}");
    let folder = tempfile::tempdir().map_err(|e| e.to_string())?;
    let path = folder.path().to_str().ok_or("Недопустимый путь")?;
    init(path, "main")?;
    let git = |op: &str, value: &str| action(path, op, value);
    git("identity", "EGit Test <egit@example.invalid>")?;
    git("remote", &remote)?;
    let mut base_sha = String::new();
    for (branch, text) in [
        ("main", "Проверка EGit"),
        ("feature/check", "Проверка ревью EGit"),
    ] {
        if matches!(service.as_str(), "gitlab" | "github") {
            base_sha = call(&project, "test-fixture", "", &base_sha, branch)?;
            if branch == "main" {
                println!(
                    "{}",
                    call(
                        &project,
                        "release",
                        "Тестовый релиз EGit",
                        "main",
                        "v0.0.1-test"
                    )?
                );
            }
            continue;
        }
        if branch != "main" {
            git("branch", branch)?;
        }
        fs::write(
            folder.path().join("README.md"),
            format!("# {text}\n\nВременный тест. Удалить после проверки.\n"),
        )
        .map_err(|e| e.to_string())?;
        stage(path, "README.md", true)?;
        commit(path, text)?;
        git("push", "")?;
        println!("Push {branch} OK");
        if branch == "main" {
            git("tag", "v0.0.1-test")?;
            git("push-tag", "v0.0.1-test")?;
            println!(
                "{}",
                call(
                    &project,
                    "release",
                    "Тестовый релиз EGit",
                    "",
                    "v0.0.1-test"
                )?
            );
        }
    }
    println!(
        "{}",
        call(
            &project,
            "create",
            "Тестовый запрос EGit",
            "main",
            "feature/check"
        )?
    );
    let list: serde_json::Value =
        serde_json::from_str(&call(&project, "reviews", "", "", "")?).map_err(|e| e.to_string())?;
    let id = list[0]["number"]
        .as_u64()
        .ok_or("PR не найден")?
        .to_string();
    let patch = call(&project, "review-diff", "", "", &id)?;
    if !patch.contains("README.md") {
        return Err("Нет файла в патче".into());
    }
    println!("Контрольное чтение патча OK - {}", patch.len());
    if service == "github" {
        let ctx: serde_json::Value =
            serde_json::from_str(&call(&project, "review-context", "", "", &id)?)
                .map_err(|e| e.to_string())?;
        if ctx["sha"] != base_sha {
            return Err("Изменился тестовый PR".into());
        }
        let body = "Проверка комментария EGit. Удалить вместе с тестовым проектом.";
        let comment = serde_json::json!({"path":"README.md","side":"RIGHT","line":1,"body":body,
            "expectedBase":ctx["base"],"expectedStart":ctx["start"]});
        call(
            &project,
            "line-comment",
            &comment.to_string(),
            &base_sha,
            &id,
        )?;
        if !call(&project, "line-comments", "", "", &id)?.contains(body) {
            return Err("Не подтверждён комментарий".into());
        }
        println!("Построчный комментарий подтверждён");
    }
    println!("{}", call(&project, "releases", "", "", "")?);
    Ok(())
}
