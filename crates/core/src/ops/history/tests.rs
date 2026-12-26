use super::*;
use std::fs;
use tempfile::{tempdir, TempDir};

fn repository() -> (TempDir, String, String) {
    let temp = tempdir().unwrap();
    let path = temp.path().join("repo");
    fs::create_dir(&path).unwrap();
    let path = path.to_str().unwrap().to_string();
    let git = |args: &[&str]| run(&path, args).unwrap();
    git(&["init", "--initial-branch=main"]);
    git(&["config", "user.name", "Test"]);
    git(&["config", "user.email", "demo@example.org"]);
    git(&["config", "commit.gpgSign", "false"]);
    git(&["config", "tag.gpgSign", "false"]);
    fs::write(Path::new(&path).join("[a].txt"), "first").unwrap();
    git(&["add", "--", "."]);
    git(&["commit", "-m", "Первый"]);
    let first = history_action(&path, "head", "", "").unwrap();
    fs::write(Path::new(&path).join("[a].txt"), "second").unwrap();
    git(&["commit", "-am", "Второй"]);
    (temp, path, first)
}

#[test]
fn guarded_merges_and_tag_risk_follow_the_current_refs() {
    let (_temp, path, first) = repository();
    let op = |name: &str, hash: &str, value: &str| history_action(&path, name, hash, value);
    let head = op("head", "", "").unwrap();
    let preview = |target: &str| {
        let raw = op("merge-preview", target, "").unwrap();
        serde_json::from_str::<serde_json::Value>(&raw).unwrap()
    };
    op("branch", &first, "side").unwrap();
    run(&path, &["switch", "side"]).unwrap();
    assert_eq!(preview(&head)["fast_forward"], true);
    assert_eq!(op("outside-ids", &head, "").unwrap().trim(), head);
    assert!(op("merge-ff", &head, &head).is_err());
    assert!(op("merge-checked", &head, &head).is_err());
    op("merge-ff", &head, &first).unwrap();
    assert_eq!(op("head", "", "").unwrap(), head);
    run(&path, &["commit", "--allow-empty", "-m", "Новый"]).unwrap();
    let side = op("head", "", "").unwrap();
    run(&path, &["switch", "main"]).unwrap();
    run(&path, &["commit", "--allow-empty", "-m", "Другой"]).unwrap();
    let main = op("head", "", "").unwrap();
    assert_eq!(preview(&side)["fast_forward"], false);
    assert!(op("merge-ff", &side, &main).is_err());
    op("tag", &side, "unmerged").unwrap();
    run(&path, &["branch", "-D", "side"]).unwrap();
    let risk = |name: &str| {
        let raw = op("tag-risk", &side, name).unwrap();
        serde_json::from_str::<serde_json::Value>(&raw).unwrap()
    };
    assert_eq!(risk("unmerged")["unique"], true);
    assert!(op("remove-safe-tag", &side, "unmerged").is_err());
    op("merge-checked", &side, &main).unwrap();
    assert_eq!(risk("unmerged")["unique"], false);
    op("remove-safe-tag", &side, "unmerged").unwrap();
    run(&path, &["tag", "-a", "note", "-m", "Описание", &side]).unwrap();
    assert_eq!(risk("note")["annotated"], true);
    assert!(op("remove-safe-tag", &side, "note").is_err());
}

#[test]
fn previous_release_is_an_ancestor_and_local_deletion_preserves_origin() {
    let (temp, path, first) = repository();
    let head = history_action(&path, "head", "", "").unwrap();
    let op = |name, hash, value| history_action(&path, name, hash, value);
    run(&path, &["tag", "-a", "v1.0.0", "-m", "Релиз", &first]).unwrap();
    op("tag", &head, "v1.1.0").unwrap();
    op("tag", &head, "v1.1.1").unwrap();
    let detail = crate::commit_details(&path, &head).unwrap();
    assert_eq!(detail.parents.as_slice(), std::slice::from_ref(&first));
    assert!(detail.refs.contains("tag: v1.1.1"));
    assert!(crate::commit_details(&path, "--all").is_err());
    op("branch", &first, "side").unwrap();
    run(&path, &["switch", "side"]).unwrap();
    run(
        &path,
        &["commit", "--allow-empty", "-m", "Параллельная ветка"],
    )
    .unwrap();
    let side = op("head", "", "").unwrap();
    op("tag", &side, "v2.0.0").unwrap();
    let previous = op("previous-tag", &head, "v1.1.1").unwrap();
    assert_eq!(previous, json!({"tag":"v1.0.0","hash":first}).to_string());
    assert_eq!(op("previous-tag", &first, "v1.0.0").unwrap(), "null");
    assert!(op("remove-tag", &head, "v1.0.0").is_err());
    let origin = temp.path().join("origin");
    let origin = origin.to_str().unwrap();
    run(&path, &["init", "--bare", origin]).unwrap();
    run(&path, &["remote", "add", "origin", origin]).unwrap();
    op("push-tag", &first, "v1.0.0").unwrap();
    assert_eq!(run(origin, &["tag"]).unwrap().trim(), "v1.0.0");
    assert_eq!(
        run(origin, &["rev-parse", "v1.0.0"]).unwrap(),
        run(&path, &["rev-parse", "v1.0.0"]).unwrap()
    );
    op("remove-tag", &first, "v1.0.0").unwrap();
    op("tag", &side, "v1.0.0").unwrap();
    assert!(op("push-tag", &side, "v1.0.0").is_err());
    assert_eq!(
        run(origin, &["rev-parse", "v1.0.0^{}"]).unwrap().trim_end(),
        first
    );
    assert!(op("tag", &head, "--list").is_err());
    assert!(op("merge", "HEAD", "").is_err());
}

#[test]
fn selected_commit_files_and_exports_are_literal_and_do_not_clobber() {
    let (temp, path, first) = repository();
    let op = |name, value| history_action(&path, name, &first, value);
    let list = op("restore-list", "").unwrap();
    assert_eq!(list, r#"["[a].txt"]"#);
    let file = Path::new(&path).join("[a].txt");
    fs::write(&file, "work").unwrap();
    assert!(op("restore", &list).is_err());
    assert_eq!(fs::read_to_string(&file).unwrap(), "work");
    fs::write(&file, "second").unwrap();
    assert!(op("restore", r#"["../other"]"#).is_err());
    op("restore", &list).unwrap();
    assert_eq!(fs::read_to_string(&file).unwrap(), "first");
    assert_eq!(run(&path, &["diff", "--cached"]).unwrap(), "");
    let patch = temp.path().join("test.patch");
    op("patch", patch.to_str().unwrap()).unwrap();
    assert!(fs::read_to_string(&patch).unwrap().contains("+first"));
    assert!(op("patch", patch.to_str().unwrap()).is_err());
    let archive = || export::archive_in(&path, &first, "series/2", temp.path()).unwrap();
    let one = archive();
    assert_ne!(one, archive());
    assert!(fs::read(one).unwrap().starts_with(b"PK"));
}

#[test]
fn selected_commit_operations_use_exact_target() {
    let (temp, path, first) = repository();
    let head = history_action(&path, "head", "", "").unwrap();
    let op = |name, value| history_action(&path, name, &head, value).unwrap();
    let target = temp.path().join("checkout");
    history_action(&path, "worktree", &first, target.to_str().unwrap()).unwrap();
    assert_eq!(fs::read_to_string(target.join("[a].txt")).unwrap(), "first");
    run(&path, &["switch", "-c", "topic", &first]).unwrap();
    assert_eq!(op("contains", ""), "main");
    assert!(op("outside", "").contains("Второй"));
    assert!(op("merge-preview", "").contains("\"clean\":true"));
    op("merge", "");
    assert_eq!(history_action(&path, "head", "", "").unwrap(), head);
}

#[test]
fn tag_release_links_use_service_specific_routes() {
    assert_eq!(
        tags::release_url("git@github.com:org/prj.git", "v1.0.0")
            .unwrap()
            .as_str(),
        "https://github.com/org/prj/releases/tag/v1.0.0"
    );
    assert_eq!(
        tags::release_url("https://gitlab.example.com/group/org/prj.git", "v/1#")
            .unwrap()
            .as_str(),
        "https://gitlab.example.com/group/org/prj/-/releases/v%2F1%23"
    );
    assert_eq!(
        tags::release_url("ssh://git@codeberg.org:22/o/p.git", "v1")
            .unwrap()
            .as_str(),
        "https://codeberg.org/o/p/releases/tag/v1"
    );
}
