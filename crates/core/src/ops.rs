use crate::git::{repo, run};
use std::{collections::HashSet, path::Path};

mod preview;
mod rebase;

pub fn validate_remote(url: &str) -> Result<(), String> {
    let bad = "Укажите HTTPS без пароля и токена, SSH, git@host:path или абсолютный путь к локальному репозиторию";
    if url.chars().any(char::is_control) {
        return Err(bad.into());
    }
    let path = Path::new(url);
    if path.is_absolute() && !url.starts_with("//") && !url.starts_with(r"\\") && path.is_dir() {
        return Ok(());
    }
    if url.contains(['?', '#', '\\', '%']) || url.chars().any(char::is_whitespace) {
        return Err(bad.into());
    }
    let (host, project) = if let Some(web) = url.strip_prefix("https://") {
        web.split_once('/').ok_or(bad)?
    } else if let Some(ssh) = url.strip_prefix("ssh://") {
        let (authority, project) = ssh.split_once('/').ok_or(bad)?;
        let host = if let Some((user, host)) = authority.split_once('@') {
            if !identifier(user) {
                return Err(bad.into());
            }
            host
        } else {
            authority
        };
        (host, project)
    } else {
        url.strip_prefix("git@")
            .and_then(|s| s.split_once(':'))
            .ok_or(bad)?
    };
    let host = if let Some((name, port)) = host.split_once(':') {
        if !port.parse::<u16>().is_ok_and(|n| n > 0) {
            return Err(bad.into());
        }
        name
    } else {
        host
    };
    if !identifier(host) || project.trim_matches('/').is_empty() || project.starts_with('-') {
        return Err(bad.into());
    }
    Ok(())
}

fn identifier(value: &str) -> bool {
    !value.is_empty()
        && !value.starts_with('-')
        && value
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || b"._-".contains(&c))
}

fn clone_into(path: &str, url: &str) -> Result<String, String> {
    validate_remote(url)?;
    let target = std::path::absolute(path).map_err(|e| e.to_string())?;
    if path.is_empty() || target.file_name().is_none() {
        return Err("Укажите целевую папку".into());
    }
    let parent = target
        .parent()
        .and_then(Path::to_str)
        .ok_or("Недоступен путь к папке")?;
    run(
        parent,
        &["clone", "--", url, target.to_str().ok_or("Неверный путь")?],
    )
}

fn validate_name(path: &str, name: &str, namespace: &str) -> Result<(), String> {
    if name.is_empty() || name.starts_with('-') || name == "HEAD" || name.contains('\0') {
        return Err("Некорректное имя ветки или тега".into());
    }
    run(
        path,
        &["check-ref-format", &format!("refs/{namespace}/{name}")],
    )?;
    Ok(())
}

fn local_branch(path: &str, name: &str) -> Result<String, String> {
    let reference = format!("refs/heads/{name}");
    run(path, &["show-ref", "--verify", "--quiet", &reference])
        .map_err(|_| format!("Нужна локальная ветка {name}"))?;
    Ok(reference)
}

fn clean(path: &str) -> Result<(), String> {
    if !run(
        path,
        &["status", "--porcelain=v1", "--untracked-files=normal"],
    )?
    .is_empty()
    {
        return Err("Сначала зафиксируйте изменения или уберите их в stash".into());
    }
    Ok(())
}

// Three-way merge may replace ignored files despite --no-overwrite-ignore.
// In a clean checkout, new paths in the destination tree must be vacant.
fn check_incoming(path: &str, target: &str) -> Result<(), String> {
    check_added_paths(path, target, |_| true)
}

fn check_added_paths(
    path: &str,
    target: &str,
    affected: impl Fn(&str) -> bool,
) -> Result<(), String> {
    let additions = run(
        path,
        &[
            "diff",
            "--no-ext-diff",
            "--no-renames",
            "--name-only",
            "--diff-filter=A",
            "-z",
            "HEAD",
            target,
            "--",
        ],
    )?;
    for file in additions
        .split_terminator('\0')
        .filter(|file| affected(file))
    {
        crate::git::check_file(file)?;
        let mut dest = Path::new(path).to_owned();
        let mut parts = Path::new(file).components().peekable();
        while let Some(part) = parts.next() {
            dest.push(part);
            match dest.symlink_metadata() {
                Err(e) if e.kind()==std::io::ErrorKind::NotFound=>break,
                Err(e)=>return Err(format!("Не удалось проверить {file} - {e}")),
                Ok(m) if parts.peek().is_some() && m.is_dir() && !crate::catalog::linked(&m)=>(),
                Ok(_)=> return Err(format!("Новый путь {file} пересекается с локальными данными. Сначала сохраните их в другом месте.")),
            }
        }
    }
    Ok(())
}

// A picked commit may come from an unrelated branch. Only paths changed by
// that commit can be installed. Reverting restores its parent's versions.
fn check_patch(path: &str, sha: &str, revert: bool) -> Result<(), String> {
    let parents = run(path, &["rev-list", "--parents", "-n1", sha, "--"])?;
    let Some(parent) = parents.split_whitespace().nth(1) else {
        return if revert {
            Ok(())
        } else {
            check_incoming(path, sha)
        };
    };
    let changed = run(
        path,
        &[
            "diff",
            "--no-ext-diff",
            "--no-renames",
            "--name-only",
            "-z",
            parent,
            sha,
            "--",
        ],
    )?;
    let paths = changed.split_terminator('\0').collect::<HashSet<_>>();
    check_added_paths(path, if revert { parent } else { sha }, |file| {
        paths.contains(file)
    })
}

fn pull(path: &str, expected: &str) -> Result<String, String> {
    // pull does not forward --no-overwrite-ignore. Fetch the configured
    // upstream, verify its identity, then fast-forward without replacing local files.
    let head = run(path, &["symbolic-ref", "HEAD"])?;
    let target = run(path, &["rev-parse", "--abbrev-ref", "@{upstream}"])?;
    if !expected.is_empty() && target.trim_end() != expected {
        return Err("Отслеживаемая ветка изменилась. Обновите проект.".into());
    }
    run(path, &["fetch"])?;
    let upstream = run(path, &["rev-parse", "--verify", "@{upstream}"])?;
    let fetched = run(path, &["rev-parse", "--verify", "FETCH_HEAD"])?;
    if fetched != upstream
        || run(path, &["rev-parse", "--abbrev-ref", "@{upstream}"])? != target
        || run(path, &["symbolic-ref", "HEAD"])? != head
    {
        return Err(
            "Полученная ветка не совпадает с отслеживаемой. Проверьте настройки ветки.".into(),
        );
    }
    run(
        path,
        &[
            "merge",
            "--ff-only",
            "--no-overwrite-ignore",
            "--no-autostash",
            upstream.trim_end(),
        ],
    )
}

fn push(path: &str, expected: &str) -> Result<String, String> {
    let head = run(path, &["symbolic-ref", "HEAD"])?;
    let source = head.trim_end();
    let branch = source
        .strip_prefix("refs/heads/")
        .ok_or("Выберите локальную ветку")?;
    // Resolve both fields through Git. A remote name can contain a slash and
    // custom fetch mappings need not preserve the server-side branch name.
    let data = run(
        path,
        &[
            "for-each-ref",
            "--format=%(upstream:remotename)%00%(upstream:remoteref)%00%(upstream)",
            source,
        ],
    )?;
    let mut fields = data.trim_end().split('\0');
    let (remote, dest, tracking) = match (fields.next(), fields.next(), fields.next()) {
        (Some(""), Some(""), Some("")) => ("origin", source, None),
        (Some(remote), Some(dest), Some(tracking)) if !remote.is_empty() && remote != "." => {
            (remote, dest, Some(tracking))
        }
        _ => return Err("Проверьте отслеживаемую ветку и наличие коммитов.".into()),
    };
    let dest_branch = dest
        .strip_prefix("refs/heads/")
        .ok_or("Проверьте ветку назначения")?;
    let target = format!("{remote}/{dest_branch}");
    let default = format!("origin/{branch}");
    let confirmed = if expected.is_empty() {
        &default
    } else {
        expected
    };
    if target != confirmed || tracking.is_some_and(|name| name != format!("refs/remotes/{target}"))
    {
        return Err(format!(
            "Проверьте назначение отправки {target} и обновите проект."
        ));
    }
    if let Some(name) = tracking {
        run(path, &["rev-parse", "--verify", name])
            .map_err(|_| "Отслеживаемая ветка отсутствует. Проверьте настройки ветки.")?;
    }
    let urls = run(
        path,
        &["remote", "get-url", "--push", "--all", "--", remote],
    )?;
    if urls.lines().count() != 1 {
        return Err("Для отправки нужен один адрес сервера.".into());
    }
    let refspec = format!("{source}:{dest}");
    let mut args = vec!["push", "--no-follow-tags"];
    if tracking.is_none() {
        args.push("--set-upstream");
    }
    args.extend(["--", remote, &refspec]);
    run(path, &args)
}

fn version_tag(name: &str) -> String {
    if name.starts_with('v') {
        name.to_owned()
    } else {
        format!("v{name}")
    }
}

fn available_tag(path: &str, tag: &str) -> Result<(), String> {
    validate_name(path, tag, "tags")?;
    if !run(path, &["tag", "--list", tag])?.is_empty() {
        return Err(format!("Тег {tag} уже существует"));
    }
    Ok(())
}

fn start(path: &str, kind: &str, name: &str) -> Result<String, String> {
    clean(path)?;
    validate_name(path, name, "heads")?;
    if kind != "feature" {
        available_tag(path, &version_tag(name))?;
    }
    let base = local_branch(path, if kind == "hotfix" { "main" } else { "develop" })?;
    run(
        path,
        &[
            "switch",
            "--no-overwrite-ignore",
            "--no-track",
            "-c",
            &format!("{kind}/{name}"),
            &base,
        ],
    )
}

fn merge_to(path: &str, target: &str, source: &str) -> Result<(), String> {
    run(
        path,
        &["switch", "--no-overwrite-ignore", "--no-guess", target],
    )?;
    check_incoming(path, source)?;
    run(
        path,
        &[
            "merge",
            "--no-overwrite-ignore",
            "--no-ff",
            "--no-edit",
            source,
        ],
    )?;
    Ok(())
}

// Local Git Flow only. Every completed step is kept if a subsequent one fails.
// Preserve the original branch for review and recovery.
fn finish(path: &str) -> Result<String, String> {
    clean(path)?;
    let current = run(path, &["symbolic-ref", "--short", "HEAD"])?;
    let branch = current.trim_end();
    let (kind, name) = branch
        .split_once('/')
        .ok_or("Выберите feature, release или hotfix")?;
    if !matches!(kind, "feature" | "release" | "hotfix") {
        return Err("Выберите feature, release или hotfix".into());
    }
    let source = local_branch(path, branch)?;
    local_branch(path, "develop")?;
    let mut progress = String::new();
    if kind != "feature" {
        local_branch(path, "main")?;
        let tag = version_tag(name);
        available_tag(path, &tag)?;
        merge_to(path, "main", &source).map_err(|e| format!("{branch} -> main: {e}"))?;
        let sha = run(path, &["rev-parse", "HEAD"])?;
        run(path, &["tag", &tag, sha.trim_end()])
            .map_err(|e| format!("Слияние с main выполнено, тег {tag} не создан: {e}"))?;
        progress = format!("{branch} -> main, тег {tag}. ");
    }
    merge_to(path, "develop", &source)
        .map_err(|e| format!("{progress}{branch} -> develop: {e}"))?;
    Ok(format!(
        "{progress}{branch} -> develop. Ветка {branch} сохранена."
    ))
}

fn sequence(path: &str, flag: &str) -> Result<String, String> {
    if rebasing(path)? {
        return run(path, &["rebase", flag]);
    }
    for (marker, op) in [
        ("CHERRY_PICK_HEAD", "cherry-pick"),
        ("REVERT_HEAD", "revert"),
        ("MERGE_HEAD", "merge"),
    ] {
        if run(path, &["rev-parse", "--verify", "--quiet", marker]).is_ok() {
            return run(path, &[op, flag]);
        }
    }
    Err("Нет незавершённых merge, cherry-pick или revert".into())
}

fn rebasing(path: &str) -> Result<bool, String> {
    let gitdir = run(path, &["rev-parse", "--absolute-git-dir"])?;
    Ok(["rebase-merge", "rebase-apply"]
        .iter()
        .any(|key| Path::new(gitdir.trim_end()).join(key).is_dir()))
}

pub fn action(path: &str, op: &str, value: &str) -> Result<String, String> {
    if op == "clone" {
        return clone_into(path, value);
    }
    repo(path)?;
    match op {
        "merge-preview" => preview::predict(path, value),
        "conflicts" | "conflict" | "resolve" => crate::workflow::conflict(path, op, value),
        "pick-into" => pick_into(path, value),
        "builds" => {
            let origin = action(path, "origin", "")?;
            let web = if let Some(s) = origin.strip_prefix("git@") {
                format!("https://{}", s.replacen(':', "/", 1))
            } else {
                origin.replacen("ssh://", "https://", 1)
            };
            let url = reqwest::Url::parse(&web).map_err(|e| e.to_string())?;
            if url.scheme() != "https" {
                return Err("Нужен адрес HTTPS".into());
            }
            let configured = std::env::var("EGIT_GITLAB_URL")
                .ok()
                .and_then(|v| reqwest::Url::parse(&v).ok());
            let suffix = if configured.is_some_and(|v| v.origin() == url.origin())
                || url.host_str().unwrap_or_default().contains("gitlab")
            {
                "/-/pipelines"
            } else {
                "/actions"
            };
            let dest = format!(
                "{}{suffix}",
                web.trim_end_matches('/').trim_end_matches(".git")
            );
            webbrowser::open(&dest).map_err(|e| e.to_string())?;
            Ok(dest)
        }
        "origin" => {
            let url = run(path, &["remote", "get-url", "origin"])?;
            let url = url.trim();
            if let Ok(mut parsed) = reqwest::Url::parse(url) {
                if !matches!(parsed.scheme(), "http" | "https" | "ssh") {
                    return Err("Нет сетевого origin".into());
                }
                let _ = parsed.set_password(None);
                let _ = parsed.set_username("");
                parsed.set_query(None);
                parsed.set_fragment(None);
                Ok(parsed.to_string())
            } else if url.starts_with("git@") {
                validate_remote(url)?;
                Ok(url.into())
            } else {
                Err("Нет сетевого origin".into())
            }
        }
        "paths" => run(
            path,
            &[
                "log",
                "--all",
                "--topo-order",
                "-300",
                "--pretty=%H",
                "--name-only",
            ],
        ),
        "rebase-plan" => rebase::preview(path, value),
        "rebase-apply" => rebase::apply(path, value),
        "rebase-amend" => rebase::amend(path, value),
        "rebase" | "rebase-merges" | "rebase-autosquash" => {
            clean(path)?;
            validate_name(path, value, "heads")?;
            let target = local_branch(path, value)?;
            let branch = run(path, &["symbolic-ref", "HEAD"])?;
            if target == branch.trim_end() {
                return Err("Выберите другую базовую ветку".into());
            }
            let mut args = vec!["rebase", "--no-autostash", "--no-update-refs"];
            check_incoming(path, &target)?;
            if op == "rebase-merges" {
                args.push("--rebase-merges")
            }
            if op == "rebase-autosquash" {
                args.extend(["-i", "--autosquash"])
            }
            args.push(&target);
            run(path, &args)
        }
        "rebase-skip" if rebasing(path)? => run(path, &["rebase", "--skip"]),
        "blame" => {
            crate::git::check_file(value)?;
            run(path, &["blame", "-w", "--date=short", "HEAD", "--", value])
        }
        "worktrees" => run(path, &["worktree", "list"]),
        "worktree" => {
            let target = Path::new(value);
            if !target.is_absolute()
                || target.symlink_metadata().is_ok()
                || !target.parent().is_some_and(Path::is_dir)
            {
                return Err(
                    "Укажите абсолютный путь к новой папке внутри существующего каталога".into(),
                );
            }
            run(path, &["worktree", "add", "--detach", "--", value, "HEAD"])
        }
        "identity" => {
            let (name, email) = value
                .strip_suffix('>')
                .and_then(|v| v.rsplit_once('<'))
                .ok_or("Введите Имя <email>")?;
            let name = name.trim();
            if name.is_empty()
                || name.contains(['<', '>'])
                || value.chars().any(char::is_control)
                || email.contains(['<', '>', ' '])
                || !email
                    .split_once('@')
                    .is_some_and(|(a, b)| !a.is_empty() && !b.is_empty())
            {
                return Err("Проверьте имя и почту".into());
            }
            run(path, &["config", "--local", "user.name", name])?;
            run(path, &["config", "--local", "user.email", email])
                .map_err(|e| format!("Имя сохранено, адрес не записан. {e}"))
        }
        "push-tag" => {
            validate_name(path, value, "tags")?;
            let tag = format!("refs/tags/{value}");
            run(path, &["push", "origin", &format!("{tag}:{tag}")])
        }
        "branches" => run(
            path,
            &["for-each-ref", "--format=%(refname:strip=2)", "refs/heads/"],
        ),
        "stashes" => run(path, &["stash", "list"]),
        "tags" => run(path, &["tag", "--list", "--sort=-version:refname"]),
        "remotes" => run(path, &["remote"]),
        "branch" | "switch" | "merge" => {
            validate_name(path, value, "heads")?;
            if op == "branch" {
                return run(path, &["switch", "-c", value]);
            }
            let reference = local_branch(path, value)?;
            if op == "switch" {
                run(
                    path,
                    &["switch", "--no-overwrite-ignore", "--no-guess", value],
                )
            } else {
                clean(path)?;
                check_incoming(path, &reference)?;
                run(
                    path,
                    &["merge", "--no-overwrite-ignore", "--no-edit", &reference],
                )
            }
        }
        "cherry-pick" | "revert" => {
            if !(4..=64).contains(&value.len()) || !value.bytes().all(|b| b.is_ascii_hexdigit()) {
                return Err("Укажите SHA одного коммита".into());
            }
            clean(path)?;
            let sha = run(
                path,
                &["rev-parse", "--verify", &format!("{value}^{{commit}}")],
            )?;
            let sha = sha.trim_end();
            check_patch(path, sha, op == "revert")?;
            run(path, &[op, "--no-edit", sha])
        }
        "stash" if value.is_empty() => run(path, &["stash", "push", "--include-untracked"]),
        "stash" => run(path, &["stash", "push", "--include-untracked", "-m", value]),
        "pop" => {
            clean(path)?;
            check_patch(path, "refs/stash", false)?;
            check_patch(path, "refs/stash^2", false)?;
            run(path, &["stash", "pop", "--index"])
        }
        "remote" => {
            validate_remote(value)?;
            run(path, &["remote", "add", "origin", value])
        }
        "fetch" => run(path, &["fetch"]),
        "pull" => pull(path, value),
        "push" => push(path, value),
        "tag" => {
            validate_name(path, value, "tags")?;
            run(path, &["tag", value])
        }
        "feature" | "release" | "hotfix" => start(path, op, value),
        "finish" => finish(path),
        "abort" => sequence(path, "--abort"),
        "continue" => sequence(path, "--continue"),
        _ => Err("Неизвестная операция Git".into()),
    }
}

fn pick_into(path: &str, value: &str) -> Result<String, String> {
    #[derive(serde::Deserialize)]
    struct Pick {
        branch: String,
        hash: String,
    }
    let Pick { branch, hash } =
        serde_json::from_str(value).map_err(|_| "Нужны целевая ветка и SHA")?;
    validate_name(path, &branch, "heads")?;
    local_branch(path, &branch)?;
    if !matches!(hash.len(), 40 | 64) || !hash.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err("Нужен полный SHA".into());
    }
    let tmp = tempfile::Builder::new()
        .prefix("egit-pick-")
        .tempdir()
        .map_err(|e| e.to_string())?;
    let target = tmp
        .path()
        .to_str()
        .ok_or("Недоступен путь UTF-8")?
        .to_owned();
    run(
        path,
        &[
            "worktree",
            "add",
            "--no-guess-remote",
            "--",
            &target,
            &branch,
        ],
    )?;
    // Never implicitly remove conflict resolutions or changes made by hooks.
    let _ = tmp.keep();
    let result = run(&target, &["cherry-pick", "--no-edit", &hash]);
    if result.is_err() {
        let _ = run(&target, &["cherry-pick", "--abort"]);
    }
    let cleanup = run(path, &["worktree", "remove", "--", &target]);
    if let Err(e) = cleanup {
        return Err(format!(
            "{}\nРабочая копия сохранена в {target}. {e}",
            result.unwrap_or_else(|e| e)
        ));
    }
    result.map(|_| format!("Коммит перенесён в {branch}"))
}
