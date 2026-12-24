use egit_core::action;
use serde_json::{json, Value};
use std::{fs, path::Path, process::Command};
use tempfile::{tempdir, TempDir};

fn git(root: &Path, args: &[&str]) -> String {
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

fn setup() -> TempDir {
    let dir = tempdir().unwrap();
    let path = dir.path();
    git(path, &["init", "-b", "main"]);
    for (key, value) in [
        ("user.name", "Original"),
        ("user.email", "original@example.invalid"),
        ("commit.gpgSign", "false"),
        ("core.autocrlf", "false"),
    ] {
        git(path, &["config", key, value]);
    }
    fs::write(path.join("file"), "base").unwrap();
    git(path, &["add", "file"]);
    git(path, &["commit", "-m", "Original message"]);
    dir
}

fn publish_initial(path: &Path) -> TempDir {
    let remote = tempdir().unwrap();
    git(remote.path(), &["init", "--bare", "-b", "stable"]);
    git(
        path,
        &["remote", "add", "team", remote.path().to_str().unwrap()],
    );
    git(path, &["push", "-u", "team", "main:stable"]);
    remote
}

fn rev(path: &Path, name: &str) -> String {
    git(path, &["rev-parse", "--verify", name])
}

fn change(path: &Path, target: &str, include_index: bool) -> Value {
    let raw = action(path.to_str().unwrap(), "rewrite-plan", &rev(path, target)).unwrap();
    let plan: Value = serde_json::from_str(&raw).unwrap();
    json!({
        "plan":plan,
        "message":"Новый заголовок\n\nОписание",
        "author":"Новый автор",
        "email":"new@example.invalid",
        "include_index":include_index
    })
}

fn apply(path: &Path, change: &Value) -> Value {
    let raw = action(path.to_str().unwrap(), "rewrite-apply", &change.to_string()).unwrap();
    let receipt: Value = serde_json::from_str(&raw).unwrap();
    let head = rev(path, "HEAD");
    assert_ne!(receipt["old"], head);
    assert_eq!(receipt["old"], change["plan"]["head"]);
    assert_eq!(receipt["head"], head);
    assert_eq!(receipt["backup"], format!("refs/egit/undo/{head}"));
    assert_eq!(
        rev(path, receipt["backup"].as_str().unwrap()),
        receipt["old"]
    );
    receipt
}

#[test]
fn explicit_publication_updates_only_the_previewed_upstream() {
    let dir = setup();
    let path = dir.path();
    let remote = publish_initial(path);
    let old = rev(path, "HEAD");
    let request = change(path, "HEAD", false);
    assert_eq!(request["plan"]["upstream"]["expected"], old);
    assert_eq!(request["plan"]["upstream"]["branch"], "stable");
    let receipt = apply(path, &request);
    assert_eq!(rev(remote.path(), "stable"), old);
    let backup = receipt["backup"].as_str().unwrap();
    git(path, &["update-ref", backup, "HEAD"]);
    assert_eq!(
        action(
            path.to_str().unwrap(),
            "rewrite-publish",
            &receipt.to_string()
        )
        .unwrap_err(),
        "EGIT_REWRITE_STALE"
    );
    assert_eq!(rev(remote.path(), "stable"), old);
    git(path, &["update-ref", backup, &old]);
    action(
        path.to_str().unwrap(),
        "rewrite-publish",
        &receipt.to_string(),
    )
    .unwrap();
    assert_eq!(rev(remote.path(), "stable"), receipt["head"]);
    assert_eq!(rev(path, "team/stable"), receipt["head"]);
    assert_eq!(
        git(remote.path(), &["for-each-ref", "--format=%(refname)"]),
        "refs/heads/stable"
    );
    assert_eq!(rev(path, receipt["backup"].as_str().unwrap()), old);
}

#[test]
fn remote_advance_after_preview_is_not_overwritten_even_without_fetch() {
    let dir = setup();
    let path = dir.path();
    let remote = publish_initial(path);
    let receipt = apply(path, &change(path, "HEAD", false));
    // A second checkout advances stable without refreshing the first checkout's tracking ref.
    let other = tempdir().unwrap();
    git(
        other.path(),
        &["clone", remote.path().to_str().unwrap(), "."],
    );
    git(
        other.path(),
        &[
            "-c",
            "user.name=Other",
            "-c",
            "user.email=other@example.invalid",
            "commit",
            "--no-gpg-sign",
            "--allow-empty",
            "-m",
            "Concurrent change",
        ],
    );
    git(other.path(), &["push", "origin", "stable"]);
    let theirs = rev(other.path(), "HEAD");
    assert_eq!(rev(path, "team/stable"), receipt["old"]);
    assert!(action(
        path.to_str().unwrap(),
        "rewrite-publish",
        &receipt.to_string()
    )
    .is_err());
    assert_eq!(rev(remote.path(), "stable"), theirs);
    assert_eq!(rev(path, "HEAD"), receipt["head"]);
    assert_eq!(
        rev(path, receipt["backup"].as_str().unwrap()),
        receipt["old"]
    );
    git(path, &["fetch", "team"]);
    assert_eq!(
        action(
            path.to_str().unwrap(),
            "rewrite-publish",
            &receipt.to_string()
        )
        .unwrap_err(),
        "EGIT_REWRITE_STALE"
    );
    assert_eq!(rev(remote.path(), "stable"), theirs);
}

#[test]
fn edit_ancestor_keeps_descendant_trees_messages_index_and_worktree() {
    let dir = setup();
    let path = dir.path();
    fs::write(path.join("file"), "second").unwrap();
    git(path, &["commit", "-am", "Descendant"]);
    let old = rev(path, "HEAD");
    fs::write(path.join("file"), "staged").unwrap();
    git(path, &["add", "file"]);
    fs::write(path.join("file"), "unstaged").unwrap();
    let index = git(path, &["write-tree"]);
    let request = change(path, "HEAD^", false);
    assert_eq!(request["plan"]["count"], 2);
    assert!(request["plan"]["index"].is_null());
    apply(path, &request);
    assert_eq!(
        rev(path, "HEAD^{tree}"),
        rev(path, &format!("{old}^{{tree}}"))
    );
    assert_eq!(
        rev(path, "HEAD^1^{tree}"),
        rev(path, &format!("{old}^1^{{tree}}"))
    );
    assert_eq!(
        git(path, &["show", "-s", "--format=%an <%ae>%n%B", "HEAD^"]),
        "Новый автор <new@example.invalid>\nНовый заголовок\n\nОписание"
    );
    assert_eq!(
        git(path, &["show", "-s", "--format=%an <%ae>%n%B", "HEAD"]),
        "Original <original@example.invalid>\nDescendant"
    );
    assert_eq!(git(path, &["write-tree"]), index);
    assert_eq!(fs::read_to_string(path.join("file")).unwrap(), "unstaged");
}

#[test]
fn only_the_previewed_index_can_be_included_at_head() {
    let dir = setup();
    let path = dir.path();
    let file = path.join("file");
    let old = rev(path, "HEAD");
    fs::write(&file, "first").unwrap();
    git(path, &["add", "file"]);
    let stale = change(path, "HEAD", true);
    fs::write(&file, "second").unwrap();
    git(path, &["add", "file"]);
    assert_eq!(
        action(path.to_str().unwrap(), "rewrite-apply", &stale.to_string()).unwrap_err(),
        "EGIT_REWRITE_STALE"
    );
    assert_eq!(rev(path, "HEAD"), old);
    assert!(git(path, &["for-each-ref", "refs/egit/undo"]).is_empty());
    let request = change(path, "HEAD", true);
    assert_eq!(request["plan"]["staged"], json!(["file"]));
    fs::write(&file, "private draft").unwrap();
    apply(path, &request);
    assert_eq!(rev(path, "HEAD^{tree}"), request["plan"]["index"]);
    assert_eq!(git(path, &["show", "HEAD:file"]), "second");
    assert_eq!(fs::read_to_string(file).unwrap(), "private draft");
    assert!(git(path, &["diff", "--cached", "--name-only"]).is_empty());
}

#[test]
fn merge_and_history_crossing_a_merge_are_rejected_without_writing_refs() {
    let dir = setup();
    let path = dir.path();
    git(path, &["switch", "-c", "topic"]);
    git(path, &["commit", "--allow-empty", "-m", "Feature"]);
    git(path, &["switch", "main"]);
    git(path, &["merge", "--no-ff", "-m", "Merge", "topic"]);
    let old = rev(path, "HEAD");
    for name in ["HEAD", "HEAD^1", "HEAD^2"] {
        assert_eq!(
            action(path.to_str().unwrap(), "rewrite-plan", &rev(path, name)).unwrap_err(),
            "EGIT_REWRITE_UNSUPPORTED"
        );
    }
    assert_eq!(rev(path, "HEAD"), old);
    assert!(git(path, &["for-each-ref", "refs/egit/undo"]).is_empty());
}
