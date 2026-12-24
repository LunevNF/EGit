use egit_core::{action, status, validate_remote};
use std::fs;
use std::process::Command;
use tempfile::{tempdir, TempDir};

fn git(root: &str, args: &[&str]) -> String {
    let output = Command::new("git")
        .current_dir(root)
        .args(args)
        .output()
        .unwrap();
    assert!(
        output.status.success(),
        "{args:?} {}",
        String::from_utf8_lossy(&output.stderr)
    );
    String::from_utf8(output.stdout)
        .unwrap()
        .trim_end()
        .to_owned()
}

fn setup() -> (TempDir, String) {
    let dir = tempdir().unwrap();
    let root = dir.path().to_str().unwrap().to_string();
    git(&root, &["init", "-b", "main"]);
    for (key, value) in [
        ("user.email", "tests@example.invalid"),
        ("user.name", "EGit Tests"),
        ("commit.gpgsign", "false"),
        ("tag.gpgsign", "false"),
    ] {
        git(&root, &["config", "--local", key, value]);
    }
    git(
        &root,
        &["commit", "--allow-empty", "-m", "Начальная версия"],
    );
    (dir, root)
}

fn commit(root: &str, file: &str, text: &str) -> String {
    fs::write(std::path::Path::new(root).join(file), text).unwrap();
    git(root, &["add", "--", file]);
    git(root, &["commit", "-m", text]);
    git(root, &["rev-parse", "HEAD"])
}

#[test]
fn forecast_preserves_index_worktree_and_refs() {
    let (dir, path) = setup();
    let file = "общий файл.txt";
    let initial = commit(&path, file, "initial");
    git(&path, &["switch", "-c", "topic"]);
    let topic = commit(&path, file, "topic");
    git(&path, &["switch", "main"]);
    let forecast = |base: &str, head: &str, remote: bool| {
        let value = serde_json::json!({"base":base,"head":head,"remote":remote});
        action(&path, "merge-preview", &value.to_string())
            .map(|s| serde_json::from_str::<serde_json::Value>(&s).unwrap())
    };
    let fast = forecast("HEAD", "refs/heads/topic", false).unwrap();
    assert_eq!(fast["clean"], true);
    assert_eq!(fast["files"], serde_json::json!([]));
    let main = commit(&path, file, "main");
    fs::write(dir.path().join(file), "index").unwrap();
    git(&path, &["add", "--", file]);
    fs::write(dir.path().join(file), "working copy").unwrap();
    let conflicted = forecast("main", "topic", false).unwrap();
    assert_eq!(conflicted["base"], main);
    assert_eq!(conflicted["head"], topic);
    assert_eq!(conflicted["clean"], false);
    assert_eq!(conflicted["files"], serde_json::json!([file]));
    assert_eq!(git(&path, &["show", &format!(":{file}")]), "index");
    assert_eq!(
        fs::read_to_string(dir.path().join(file)).unwrap(),
        "working copy"
    );
    assert_eq!(git(&path, &["rev-parse", "HEAD"]), main);
    assert!(git(&path, &["ls-files", "-u"]).is_empty());
    assert!(!dir.path().join(".git/MERGE_HEAD").exists());
    assert!(forecast("main", "topic", true).is_err());
    git(&path, &["update-ref", "refs/remotes/origin/main", &initial]);
    git(&path, &["update-ref", "refs/remotes/origin/topic", &topic]);
    assert_eq!(forecast("main", "topic", true).unwrap(), fast);
    assert_eq!(forecast(&initial, &topic, false).unwrap(), fast);
    for bad in ["--help", "main..topic", "HEAD~1", "unknown", "topic\nmain"] {
        assert!(forecast("HEAD", bad, false).is_err());
    }
}

#[test]
fn interactive_rebase_reorders_validates_and_stops() {
    let (_dir, path) = setup();
    git(&path, &["switch", "-c", "topic"]);
    let a = commit(&path, "a", "Первый");
    commit(&path, "b", "Второй");
    let last = commit(&path, "c", "Третий");
    let preview = || -> serde_json::Value {
        serde_json::from_str(&action(&path, "rebase-plan", "main").unwrap()).unwrap()
    };
    let apply = |p: &serde_json::Value| action(&path, "rebase-apply", &p.to_string());
    let original = preview();
    assert_eq!(original["steps"][0]["sha"], a);
    for (field, value) in [
        ("action", "exec anything"),
        ("action", "squash"),
        ("action", "pick\nexec bad"),
        ("sha", last.as_str()),
    ] {
        let mut bad = original.clone();
        bad["steps"][0][field] = value.into();
        assert!(apply(&bad).is_err());
    }
    let mut stale = original.clone();
    stale["onto"] = last.clone().into();
    assert!(apply(&stale).is_err());
    assert_eq!(git(&path, &["rev-parse", "HEAD"]), last);
    let mut edit = original.clone();
    edit["steps"][0]["action"] = "edit".into();
    assert!(apply(&edit).unwrap().contains("edit"));
    action(&path, "rebase-amend", "Обновлённый первый").unwrap();
    assert_eq!(
        git(&path, &["log", "-1", "--format=%s"]),
        "Обновлённый первый"
    );
    assert!(action(&path, "rebase-amend", "Другое").is_err());
    action(&path, "abort", "").unwrap();
    assert_eq!(git(&path, &["rev-parse", "HEAD"]), last);
    let mut valid = original.clone();
    valid["steps"].as_array_mut().unwrap().swap(0, 1);
    valid["steps"][1]["action"] = "fixup".into();
    valid["steps"][2]["action"] = "drop".into();
    apply(&valid).unwrap();
    assert_eq!(git(&path, &["log", "-1", "--format=%s"]), "Второй");
    assert_eq!(git(&path, &["ls-files"]), "a\nb");
    assert_eq!(git(&path, &["rev-list", "--count", "main..HEAD"]), "1");
    assert!(apply(&original).is_err());
}

#[test]
fn local_switch_does_not_overwrite_ignored_files() {
    let (dir, path) = setup();
    git(&path, &["switch", "-c", "other"]);
    commit(&path, "config", "Файл из другой ветки");
    git(&path, &["switch", "main"]);
    commit(&path, ".gitignore", "config");
    fs::write(dir.path().join("config"), "Настройки").unwrap();
    assert!(action(&path, "switch", "other").is_err());
    assert!(action(&path, "merge", "other").is_err());
    assert_eq!(git(&path, &["branch", "--show-current"]), "main");
    assert_eq!(
        fs::read_to_string(dir.path().join("config")).unwrap(),
        "Настройки"
    );
}

#[test]
fn picks_and_fast_forward_preserve_ignored_local_files() {
    let (dir, path) = setup();
    let file = dir.path().join("config");
    commit(&path, ".gitignore", "config");
    git(&path, &["switch", "-c", "upstream"]);
    fs::write(&file, "upstream").unwrap();
    git(&path, &["add", "-f", "config"]);
    git(&path, &["commit", "-m", "Добавление конфигурации"]);
    let add = git(&path, &["rev-parse", "HEAD"]);
    let other = commit(&path, "other", "unrelated");
    git(&path, &["switch", "main"]);
    git(&path, &["branch", "--set-upstream-to=upstream", "main"]);
    let head = git(&path, &["rev-parse", "HEAD"]);
    fs::write(&file, "local").unwrap();
    assert!(action(&path, "pull", "").is_err());
    assert!(action(&path, "cherry-pick", &add).is_err());
    assert_eq!(git(&path, &["rev-parse", "HEAD"]), head);
    action(&path, "cherry-pick", &other).unwrap();
    assert_eq!(fs::read_to_string(&file).unwrap(), "local");

    fs::remove_file(&file).unwrap();
    git(&path, &["switch", "upstream"]);
    git(&path, &["rm", "config"]);
    git(&path, &["commit", "-m", "Удаление конфигурации"]);
    let remove = git(&path, &["rev-parse", "HEAD"]);
    fs::write(&file, "local").unwrap();
    assert!(action(&path, "revert", &remove).is_err());
    assert_eq!(fs::read_to_string(&file).unwrap(), "local");
    assert_eq!(git(&path, &["rev-parse", "HEAD"]), remove);
}

#[test]
fn flow_and_stash_preserve_distinct_staged_and_working_versions() {
    let (dir, path) = setup();
    let file = dir.path().join("page");
    commit(&path, "page", "original");
    action(&path, "branch", "develop").unwrap();
    action(&path, "feature", "draft").unwrap();
    fs::write(&file, "staged only").unwrap();
    git(&path, &["add", "page"]);
    fs::write(&file, "working only").unwrap();
    assert!(action(&path, "finish", "").is_err());
    assert_eq!(git(&path, &["branch", "--show-current"]), "feature/draft");
    action(&path, "stash", "Черновик").unwrap();
    assert_eq!(fs::read_to_string(&file).unwrap(), "original");
    action(&path, "pop", "").unwrap();
    assert_eq!(git(&path, &["show", ":page"]), "staged only");
    assert_eq!(fs::read_to_string(&file).unwrap(), "working only");
    assert!(git(&path, &["stash", "list"]).is_empty());
}

#[test]
fn local_flow() {
    let (_dir, path) = setup();
    let run = |op, v| {
        action(&path, op, v)
            .unwrap_or_else(|e| panic!("{op}: {e}: {}", git(&path, &["status", "--short"])))
    };
    assert!(action(&path, "feature", "missing").is_err());
    run("branch", "develop");
    run("feature", "test");
    let feature = commit(&path, "a", "Задача");
    run("finish", "");
    git(&path, &["merge-base", "--is-ancestor", &feature, "develop"]);
    run("release", "1.0");
    let release = commit(&path, "b", "Релиз");
    run("finish", "");
    for target in ["main", "develop", "v1.0"] {
        git(&path, &["merge-base", "--is-ancestor", &release, target]);
    }
    assert!(action(&path, "release", "1.0").is_err());
    run("hotfix", "v1.1");
    assert_eq!(
        git(&path, &["rev-parse", "HEAD"]),
        git(&path, &["rev-parse", "main"])
    );
    commit(&path, "c", "Исправление");
    run("finish", "");
    assert_eq!(
        run("tags", "").lines().collect::<Vec<_>>(),
        ["v1.1", "v1.0"]
    );
    assert!(run("branches", "").lines().any(|b| b == "feature/test"));
}

#[test]
fn patch_conflict_abort_and_stash() {
    let (dir, path) = setup();
    let run = |op, v| {
        action(&path, op, v)
            .unwrap_or_else(|e| panic!("{op}: {e}: {}", git(&path, &["status", "--short"])))
    };
    run("branch", "source");
    let sha = commit(&path, "a", "Новый файл");
    run("switch", "main");
    run("cherry-pick", &sha[..12]);
    let picked = git(&path, &["rev-parse", "HEAD"]);
    run("revert", &picked);
    assert!(!dir.path().join("a").exists());
    let tip = commit(&path, "a", "Конфликт");
    assert!(action(&path, "cherry-pick", &sha).is_err());
    run("abort", "");
    assert_eq!(git(&path, &["rev-parse", "HEAD"]), tip);
    assert!(action(&path, "cherry-pick", &sha).is_err());
    fs::write(dir.path().join("a"), "Разрешено").unwrap();
    egit_core::stage(&path, "a", true).unwrap();
    run("continue", "");
    assert_ne!(git(&path, &["rev-parse", "HEAD"]), tip);
    fs::write(dir.path().join("draft"), "черновик").unwrap();
    assert!(action(&path, "merge", "source").is_err());
    run("stash", "Черновик");
    assert!(run("stashes", "").contains("Черновик"));
    run("pop", "");
    assert_eq!(
        fs::read_to_string(dir.path().join("draft")).unwrap(),
        "черновик"
    );
}

#[test]
fn local_clone_and_publish() {
    let (_dir, path) = setup();
    let store = tempdir().unwrap();
    let remote = store.path().to_str().unwrap();
    git(remote, &["init", "--bare", "-b", "main"]);
    action(&path, "remote", remote).unwrap();
    assert_eq!(action(&path, "remotes", "").unwrap().trim(), "origin");
    action(&path, "push", "").unwrap();
    action(&path, "identity", "Автор <test@example.invalid>").unwrap();
    assert_eq!(git(&path, &["config", "--local", "user.name"]), "Автор");
    action(&path, "tag", "v1").unwrap();
    action(&path, "push-tag", "v1").unwrap();
    assert_eq!(git(remote, &["tag", "--list"]), "v1");
    let other = tempdir().unwrap();
    let target = other.path().join("Копия проекта");
    let dst = target.to_str().unwrap();
    action(dst, "clone", remote).unwrap();
    let tip = commit(&path, "f", "Вторая версия");
    action(&path, "push", "").unwrap();
    action(dst, "fetch", "").unwrap();
    action(dst, "pull", "").unwrap();
    assert_eq!(git(dst, &["rev-parse", "HEAD"]), tip);
}

#[test]
fn tracking_counts_and_confirmed_push_follow_the_selected_branch() {
    let (_dir, path) = setup();
    let store = tempdir().unwrap();
    let remote = store.path().to_str().unwrap();
    git(remote, &["init", "--bare", "-b", "stable"]);
    git(&path, &["remote", "add", "team", remote]);
    git(&path, &["config", "status.aheadBehind", "false"]);
    assert_eq!(status(&path).unwrap().upstream, None);
    git(&path, &["push", "-u", "team", "main:stable"]);
    let check = |ahead, behind, gone| {
        let s = status(&path).unwrap();
        assert_eq!(s.upstream.as_deref(), Some("team/stable"));
        assert_eq!((s.ahead, s.behind, s.upstream_gone), (ahead, behind, gone));
    };
    check(0, 0, false);
    let tip = commit(&path, "first", "outgoing");
    check(1, 0, false);
    for wrong in ["", "origin/main", "team/main"] {
        assert!(action(&path, "push", wrong).is_err());
    }
    assert_ne!(git(remote, &["rev-parse", "stable"]), tip);
    action(&path, "push", "team/stable").unwrap();
    assert_eq!(git(remote, &["rev-parse", "stable"]), tip);
    assert_eq!(git(remote, &["branch", "--list", "main"]), "");
    check(0, 0, false);
    git(&path, &["switch", "-c", "incoming"]);
    commit(&path, "second", "incoming");
    git(&path, &["push", "team", "incoming:stable"]);
    git(&path, &["switch", "main"]);
    git(&path, &["update-ref", "refs/remotes/team/stable", &tip]);
    action(&path, "fetch", "").unwrap();
    check(0, 1, false);
    assert!(action(&path, "pull", "origin/main").is_err());
    commit(&path, "third", "local");
    commit(&path, "fourth", "local");
    check(2, 1, false);
    assert!(action(&path, "pull", "team/stable").is_err());
    assert!(action(&path, "push", "team/stable").is_err());
    check(2, 1, false);
    git(&path, &["update-ref", "-d", "refs/remotes/team/stable"]);
    check(0, 0, true);
    assert!(action(&path, "push", "team/stable").is_err());
    git(&path, &["switch", "--detach"]);
    assert!(action(&path, "push", "").is_err());
}

#[test]
fn refuse_options_credentials_and_ranges() {
    for url in [
        "https://example.org:3000/a/b",
        "ssh://git@localhost:22/u/r",
        "git@host:x/y.git",
    ] {
        validate_remote(url).unwrap();
    }
    for url in [
        "-u",
        "https://user:secret@example.org/x",
        "ext::foo",
        "ssh://-p/x",
        "git@-o:x",
        "https://host/foo?token=bar",
        "git@host:a\nb",
    ] {
        assert!(validate_remote(url).is_err(), "{url}");
    }
    let (_dir, path) = setup();
    for (op, val) in [
        ("switch", "-"),
        ("branch", "@{-1}"),
        ("tag", "--delete"),
        ("merge", "-Xours"),
        ("cherry-pick", "HEAD..main"),
        ("revert", "--abort"),
        ("remote", "-f"),
    ] {
        assert!(action(&path, op, val).is_err(), "{op} {val}");
    }
    assert_eq!(git(&path, &["branch", "--show-current"]), "main");
}
#[test]
fn linked_worktree_and_blame() {
    let (_repo, path) = setup();
    commit(&path, "test.txt", "Текст");
    let folder = tempdir().unwrap();
    let p = folder.path().join("Просмотр");
    let target = p.to_str().unwrap();
    action(&path, "worktree", target).unwrap();
    assert!(action(&path, "worktrees", "").unwrap().contains("Просмотр"));
    assert!(action(target, "blame", "test.txt")
        .unwrap()
        .contains("Текст"));
    assert!(action(target, "blame", "../.git/config").is_err());
    assert_eq!(git(&path, &["branch", "--show-current"]), "main");
    assert!(git(target, &["branch", "--show-current"]).is_empty());
}
#[test]
fn custom_conflict_markers_and_external_edits_are_not_staged() {
    let (dir, path) = setup();
    git(&path, &["config", "merge.conflictStyle", "diff3"]);
    commit(&path, ".gitattributes", "page conflict-marker-size=9");
    commit(&path, "page", "base");
    git(&path, &["switch", "-c", "topic"]);
    commit(&path, "page", "theirs");
    git(&path, &["switch", "main"]);
    commit(&path, "page", "ours");
    assert!(action(&path, "merge", "topic").is_err());
    let file = dir.path().join("page");
    let original = fs::read_to_string(&file).unwrap();
    assert!(original.contains("||||||||| "));
    let snapshot: serde_json::Value =
        serde_json::from_str(&action(&path, "conflict", "page").unwrap()).unwrap();
    assert_eq!(snapshot["markerSize"], 9);
    assert!(egit_core::stage(&path, "page", true).is_err());
    assert!(egit_core::stage(&path, "page", false).is_err());
    let save = |result: &str| {
        let payload = serde_json::json!({"file":"page","original":original,"result":result});
        action(&path, "resolve", &payload.to_string())
    };
    for edited in [
        &original[..],
        "ours\n||||||||| base\n",
        "ours\n=========\ntheirs",
    ] {
        assert!(save(edited).is_err());
        assert_eq!(fs::read_to_string(&file).unwrap(), original);
    }
    fs::write(&file, "external").unwrap();
    assert!(save("resolved").is_err());
    assert_eq!(fs::read_to_string(&file).unwrap(), "external");
    assert_eq!(action(&path, "conflicts", "").unwrap(), "page");
}

#[test]
fn conflict_editor_and_rebase_continue() {
    let (dir, path) = setup();
    commit(&path, "value.txt", "База");
    action(&path, "branch", "topic").unwrap();
    commit(&path, "value.txt", "Тема");
    action(&path, "switch", "main").unwrap();
    commit(&path, "value.txt", "Основа");
    action(&path, "switch", "topic").unwrap();
    assert!(action(&path, "rebase", "main").is_err());
    assert_eq!(action(&path, "conflicts", "").unwrap(), "value.txt");
    let snapshot: serde_json::Value =
        serde_json::from_str(&action(&path, "conflict", "value.txt").unwrap()).unwrap();
    assert_eq!(snapshot["base"], "База");
    assert_eq!(snapshot["ours"], "Основа");
    assert_eq!(snapshot["theirs"], "Тема");
    let payload = |original: &str| {
        serde_json::json!({"file":"value.txt","original":original,"result":"Готово"}).to_string()
    };
    assert!(action(&path, "resolve", &payload("stale")).is_err());
    action(
        &path,
        "resolve",
        &payload(snapshot["result"].as_str().unwrap()),
    )
    .unwrap();
    action(&path, "continue", "").unwrap();
    assert_eq!(
        fs::read_to_string(dir.path().join("value.txt")).unwrap(),
        "Готово"
    );
    assert_eq!(git(&path, &["branch", "--show-current"]), "topic");
    assert_eq!(
        git(&path, &["rev-parse", "HEAD^"]),
        git(&path, &["rev-parse", "main"])
    );
}
#[test]
fn target_branch_pick_preserves_workspace() {
    let (dir, path) = setup();
    action(&path, "branch", "topic").unwrap();
    let sha = commit(&path, "file", "Контроль");
    fs::write(dir.path().join("file"), "Черновик").unwrap();
    let request = serde_json::json!({"branch":"main","hash":sha}).to_string();
    action(&path, "pick-into", &request).unwrap();
    assert_eq!(git(&path, &["show", "main:file"]), "Контроль");
    assert_eq!(
        fs::read_to_string(dir.path().join("file")).unwrap(),
        "Черновик"
    );
    assert_eq!(git(&path, &["worktree", "list"]).lines().count(), 1);
    assert_eq!(git(&path, &["branch", "--show-current"]), "topic");
}
#[test]
fn init_template_is_additive() {
    let (dir, path) = setup();
    fs::write(dir.path().join("README.md"), "Сохранить").unwrap();
    assert_eq!(egit_core::seed(&path, "Rust").unwrap(), ".gitignore");
    assert_eq!(egit_core::seed(&path, "Python").unwrap(), "");
    assert_eq!(
        fs::read_to_string(dir.path().join("README.md")).unwrap(),
        "Сохранить"
    );
    assert!(fs::read_to_string(dir.path().join(".gitignore"))
        .unwrap()
        .contains("/target/"));
}

#[test]
fn hub_uses_tracking_branch_and_configured_author() {
    let (_dir, path) = setup();
    assert_eq!(
        action(&path, "author", "").unwrap(),
        "EGit Tests\ntests@example.invalid"
    );
    git(&path, &["branch", "peer"]);
    git(&path, &["branch", "--set-upstream-to=peer"]);
    git(&path, &["commit", "--allow-empty", "-m", "out"]);
    git(&path, &["switch", "peer"]);
    git(&path, &["commit", "--allow-empty", "-m", "in"]);
    git(&path, &["switch", "main"]);
    for (mode, subject) in [("incoming", "in"), ("outgoing", "out")] {
        let log = action(&path, "hub-log", mode).unwrap();
        assert_eq!(log.lines().count(), 1);
        assert_eq!(log.split('\0').nth(1), Some(subject));
    }
    assert!(action(&path, "hub-log", "--all").is_err());
}
