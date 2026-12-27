use super::*;
use crate::git::{installation, process};
use std::fs;
use tempfile::{tempdir, TempDir};

fn git(dir: &Path, args: &[&str]) -> String {
    let output = process::command(&installation::selected().unwrap().0)
        .current_dir(dir)
        .args([
            "-c",
            "core.hooksPath=/dev/null",
            "-c",
            "core.fsmonitor=false",
            "-c",
            "user.name=EGit",
            "-c",
            "user.email=test@example.invalid",
            "-c",
            "commit.gpgSign=false",
        ])
        .env("GIT_ALLOW_PROTOCOL", "file")
        .args(args)
        .output()
        .unwrap();
    assert!(
        output.status.success(),
        "{:?} {}",
        args,
        String::from_utf8_lossy(&output.stderr)
    );
    String::from_utf8(output.stdout)
        .unwrap()
        .trim_end()
        .to_owned()
}

fn fixture() -> TempDir {
    let temp = tempdir().unwrap();
    git(temp.path(), &["init", "-b", "main"]);
    commit(temp.path(), "initial");
    temp
}

fn commit(dir: &Path, value: &str) {
    fs::write(dir.join("example.txt"), value).unwrap();
    git(dir, &["add", "example.txt"]);
    git(dir, &["commit", "-m", value]);
}

#[test]
fn remote_presence_is_independent_of_upstream_and_default_destination() {
    let dir = fixture();
    let path = dir.path().to_str().unwrap();
    assert_eq!(project_status(path).unwrap().has_remote, Some(false));
    for name in ["one", "two"] {
        git(
            dir.path(),
            &["remote", "add", name, "https://example.invalid/repo"],
        );
    }
    let status = project_status(path).unwrap();
    assert_eq!(status.has_remote, Some(true));
    assert!(status.upstream.is_none());
    assert!(status.remote.is_none());
}

#[test]
fn mailmap_updates_cached_history_and_keeps_raw_identity() {
    let temp = fixture();
    let dir = temp.path();
    let path = dir.to_str().unwrap();
    let before = crate::history(path).unwrap().remove(0);
    fs::write(
        dir.join(".mailmap"),
        "Main Author <main@example.invalid> EGit <test@example.invalid>\n",
    )
    .unwrap();
    let row = crate::history_page(path, "", 0, "", false)
        .unwrap()
        .rows
        .remove(0);
    assert_eq!(row.author, "Main Author");
    assert_eq!(row.email, "main@example.invalid");
    assert_eq!(row.original_author, before.author);
    assert_eq!(row.original_email, before.email);
    assert_eq!(
        crate::commit_details(path, &before.hash).unwrap().author,
        row.author
    );
    assert_eq!(
        crate::author_book(path, true).unwrap().authors[0].1,
        row.email
    );
    fs::remove_file(dir.join(".mailmap")).unwrap();
    assert_eq!(
        crate::file_history(path, "example.txt").unwrap()[0].author,
        before.author
    );
}

#[test]
fn fetch_changes_only_tracking_refs_and_returns_new_confirmation() {
    let server = fixture();
    let client = tempdir().unwrap();
    let root = client.path();
    let p = root.to_str().unwrap();
    git(
        root,
        &[
            "clone",
            "-o",
            "team/source",
            server.path().to_str().unwrap(),
            ".",
        ],
    );
    git(
        root,
        &["remote", "add", "origin", server.path().to_str().unwrap()],
    );
    git(root, &["config", "fetch.prune", "true"]);
    git(root, &["config", "fetch.pruneTags", "true"]);
    git(
        root,
        &["update-ref", "refs/remotes/team/source/keep", "HEAD"],
    );
    git(root, &["tag", "local-only"]);
    let head = git(root, &["rev-parse", "HEAD"]);
    fs::write(root.join("example.txt"), "unstaged").unwrap();
    fs::write(root.join("untracked.txt"), "new").unwrap();
    commit(server.path(), "remote");
    let summary = project_status(p).unwrap();
    assert_eq!(summary.remote.as_deref(), Some("team/source"));
    assert_eq!(summary.upstream.as_deref(), Some("team/source/main"));
    assert_eq!(
        (
            summary.changed,
            summary.conflicts,
            summary.ahead,
            summary.behind
        ),
        (2, 0, 0, 0)
    );
    let ticket = summary.fetch_id.as_deref().unwrap();
    for invalid in [
        "origin",
        "--all",
        "unknown",
        server.path().to_str().unwrap(),
    ] {
        assert!(project_fetch(p, invalid, ticket).is_err());
    }
    let fresh = project_fetch(p, "team/source", ticket).unwrap();
    assert!(fresh.fetch_id.is_some());
    assert_ne!(fresh.fetch_id, summary.fetch_id);
    assert_eq!((fresh.changed, fresh.ahead, fresh.behind), (2, 0, 1));
    for name in [
        "HEAD",
        "refs/remotes/team/source/keep",
        "refs/tags/local-only",
    ] {
        assert_eq!(git(root, &["rev-parse", name]), head);
    }
    assert_eq!(
        fs::read_to_string(root.join("example.txt")).unwrap(),
        "unstaged"
    );
    commit(root, "local");
    let diverged = project_status(p).unwrap();
    assert_eq!((diverged.ahead, diverged.behind), (1, 1));
    git(root, &["update-ref", "-d", "refs/remotes/team/source/main"]);
    assert!(project_status(p).unwrap().upstream_gone);
}

#[test]
fn changing_url_under_same_name_rejects_stale_confirmation_even_after_refresh() {
    let client = fixture();
    let server = fixture();
    let other = fixture();
    let root = client.path();
    let p = root.to_str().unwrap();
    let initial = project_status(p).unwrap();
    assert!(initial.remote.is_none() && initial.fetch_id.is_none());
    git(
        root,
        &["remote", "add", "private", server.path().to_str().unwrap()],
    );
    let initial = project_status(p).unwrap();
    let json = serde_json::to_string(&initial).unwrap();
    assert!(!json.contains(server.path().file_name().unwrap().to_str().unwrap()));
    git(
        root,
        &[
            "remote",
            "set-url",
            "private",
            other.path().to_str().unwrap(),
        ],
    );
    let refreshed = project_status(p).unwrap();
    assert!(project_fetch(p, "private", initial.fetch_id.as_deref().unwrap()).is_err());
    assert!(!root.join(".git/FETCH_HEAD").exists());
    project_fetch(p, "private", refreshed.fetch_id.as_deref().unwrap()).unwrap();
    git(
        root,
        &[
            "config",
            "remote.private.fetch",
            "+refs/heads/*:refs/heads/*",
        ],
    );
    assert!(project_status(p).unwrap().remote.is_none());
    git(root, &["remote", "remove", "private"]);
    assert!(project_fetch(p, "private", refreshed.fetch_id.as_deref().unwrap()).is_err());
}

#[test]
fn status_does_not_run_repository_filters_or_fsmonitor() {
    let client = fixture();
    let root = client.path();
    let p = root.to_str().unwrap();
    fs::write(root.join(".gitattributes"), "*.txt filter=test\n").unwrap();
    fs::write(root.join("example.txt"), "new content").unwrap();
    for key in [
        "core.fsmonitor",
        "filter.test.clean",
        "filter.test.process",
        "diff.external",
    ] {
        git(root, &["config", key, "echo unsafe > called.txt"]);
    }
    git(root, &["config", "filter.test.required", "true"]);
    let summary = project_status(p).unwrap();
    assert!(summary.filters_disabled);
    assert_eq!(summary.changed, 2);
    assert!(!root.join("called.txt").exists());
}

#[test]
fn global_filter_warning_requires_an_affected_path() {
    let client = fixture();
    let root = client.path();
    let path = root.to_str().unwrap();
    let settings = Settings {
        filters: BTreeSet::from(["example".into()]),
        ..Settings::default()
    };
    let deadline = Instant::now() + Duration::from_secs(10);
    let dirty = b"## main\0 M example.txt\0";
    assert!(!settings.warn_filters(path, dirty, deadline));
    fs::write(root.join(".gitattributes"), "*.txt filter=example\n").unwrap();
    assert!(settings.warn_filters(path, dirty, deadline));
    assert!(!settings.warn_filters(path, b"## main\0", deadline));
}

#[test]
fn unresolved_paths_count_once() {
    let client = fixture();
    let root = client.path();
    git(root, &["switch", "-c", "feature"]);
    commit(root, "feature");
    git(root, &["switch", "main"]);
    commit(root, "local");
    let merge = process::command(&installation::selected().unwrap().0)
        .current_dir(root)
        .args([
            "-c",
            "core.hooksPath=/dev/null",
            "-c",
            "user.name=EGit",
            "-c",
            "user.email=test@example.invalid",
            "merge",
            "--no-commit",
            "feature",
        ])
        .output()
        .unwrap();
    assert_eq!(merge.status.code(), Some(1));
    let summary = project_status(root.to_str().unwrap()).unwrap();
    assert_eq!((summary.changed, summary.conflicts), (1, 1));
}

fn tracked() -> (TempDir, TempDir, TempDir) {
    let source = fixture();
    let bare = tempdir().unwrap();
    let checkout = tempdir().unwrap();
    git(
        bare.path(),
        &["clone", "--bare", source.path().to_str().unwrap(), "."],
    );
    git(
        checkout.path(),
        &["clone", bare.path().to_str().unwrap(), "."],
    );
    git(
        source.path(),
        &["remote", "add", "origin", bare.path().to_str().unwrap()],
    );
    (source, bare, checkout)
}

#[test]
fn push_only_updates_the_existing_confirmed_branch() {
    let (_, server, client) = tracked();
    let root = client.path();
    let p = root.to_str().unwrap();
    git(
        root,
        &["switch", "-c", "local-main", "--track", "origin/main"],
    );
    commit(root, "new version");
    git(root, &["tag", "local-only"]);
    git(root, &["branch", "other"]);
    git(
        root,
        &["config", "alias.hook", "!echo unsafe > alias-ran.txt"],
    );
    fs::write(root.join("untracked.txt"), "preserve").unwrap();
    let summary = project_status(p).unwrap();
    let id = summary.push_id.as_deref().expect("expected push");
    assert!(summary.pull_id.is_none());
    assert!(project_sync(p, "pull", id).is_err());
    assert!(project_sync(p, "push", summary.fetch_id.as_deref().unwrap()).is_err());
    let updated = project_sync(p, "push", id).unwrap();
    assert!(!root.join("alias-ran.txt").exists());
    assert_eq!(updated.ahead, 0);
    assert_eq!(updated.changed, 1);
    assert!(updated.push_id.is_none());
    assert_eq!(
        git(server.path(), &["rev-parse", "main"]),
        git(root, &["rev-parse", "HEAD"])
    );
    assert_eq!(
        git(server.path(), &["for-each-ref", "--format=%(refname)"]),
        "refs/heads/main"
    );
    assert!(project_sync(p, "push", id).is_err());
}

#[test]
fn push_rejects_deleted_server_branch_even_if_local_tracking_still_exists() {
    let (_, server, client) = tracked();
    let root = client.path();
    let p = root.to_str().unwrap();
    commit(root, "outgoing");
    let id = project_status(p).unwrap().push_id.unwrap();
    git(server.path(), &["update-ref", "-d", "refs/heads/main"]);
    assert!(project_sync(p, "push", &id).is_err());
    assert!(git(server.path(), &["for-each-ref", "--format=%(refname)"]).is_empty());
}

#[test]
fn pull_is_clean_ff_only_and_does_not_apply_unconfirmed_server_changes() {
    let (writer, _server, client) = tracked();
    let root = client.path();
    let p = root.to_str().unwrap();
    let old = git(root, &["rev-parse", "HEAD"]);
    commit(writer.path(), "first update");
    git(writer.path(), &["push", "origin", "main"]);
    git(root, &["fetch", "origin"]);
    let id = project_status(p).unwrap().pull_id.unwrap();
    fs::write(root.join("other.txt"), "local").unwrap();
    assert!(project_sync(p, "pull", &id).is_err());
    fs::remove_file(root.join("other.txt")).unwrap();
    commit(writer.path(), "second update");
    git(writer.path(), &["push", "origin", "main"]);
    assert!(project_sync(p, "pull", &id).is_err());
    assert_eq!(git(root, &["rev-parse", "HEAD"]), old);
    let status = project_status(p).unwrap();
    let applied = project_sync(p, "pull", status.pull_id.as_deref().unwrap()).unwrap();
    assert_eq!((applied.behind, applied.ahead), (0, 0));
    assert_eq!(
        git(root, &["rev-parse", "HEAD"]),
        git(writer.path(), &["rev-parse", "HEAD"])
    );
    assert_eq!(
        fs::read_to_string(root.join("example.txt")).unwrap(),
        "second update"
    );
}

#[test]
fn push_rejects_stale_head_unfinished_operation_and_untrusted_hooks() {
    let (_source, server, client) = tracked();
    let root = client.path();
    let path = root.to_str().unwrap();
    let initial = git(server.path(), &["rev-parse", "HEAD"]);
    commit(root, "outgoing");
    let stale = project_status(path).unwrap().push_id.unwrap();
    commit(root, "another local change");
    assert!(project_sync(path, "push", &stale).is_err());
    let id = project_status(path).unwrap().push_id.unwrap();
    let marker = root.join(".git/sequencer");
    fs::create_dir(&marker).unwrap();
    assert!(project_sync(path, "push", &id).is_err());
    fs::remove_dir(&marker).unwrap();
    for hook in [
        root.join(".git/hooks/pre-push"),
        server.path().join("hooks/pre-receive"),
    ] {
        fs::create_dir_all(hook.parent().unwrap()).unwrap();
        fs::write(&hook, "#!/bin/sh\necho unsafe > called.txt\nexit 0\n").unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&hook, fs::Permissions::from_mode(0o700)).unwrap();
        }
        assert!(project_sync(path, "push", &id).is_err());
        assert!(!root.join("called.txt").exists());
        assert!(!server.path().join("called.txt").exists());
        fs::remove_file(hook).unwrap();
    }
    assert_eq!(git(server.path(), &["rev-parse", "HEAD"]), initial);
}

#[test]
fn unsafe_push_options_do_not_issue_tickets() {
    let (_source, server, client) = tracked();
    let root = client.path();
    let path = root.to_str().unwrap();
    commit(root, "outgoing");
    for (key, value) in [
        ("remote.origin.mirror", "true"),
        ("remote.origin.push", "+refs/heads/*:refs/heads/*"),
        ("remote.origin.pushurl", server.path().to_str().unwrap()),
        ("core.hooksPath", "custom-hooks"),
        ("push.gpgSign", "true"),
        ("filter.test.smudge", "echo unsafe"),
    ] {
        git(root, &["config", key, value]);
        assert!(project_status(path).unwrap().push_id.is_none(), "{key}");
        git(root, &["config", "--unset", key]);
    }
    assert!(project_status(path).unwrap().push_id.is_some());
}

#[test]
fn remote_activity_includes_colleagues_without_moving_main() {
    let server = fixture();
    let client = tempdir().unwrap();
    let root = client.path();
    let path = root.to_str().unwrap();
    git(root, &["clone", server.path().to_str().unwrap(), "."]);
    git(server.path(), &["checkout", "-b", "team/topic"]);
    commit(server.path(), "other");
    let ticket = project_status(path).unwrap().fetch_id.unwrap();
    let fresh = project_fetch(path, "origin", &ticket).unwrap();
    assert_eq!(fresh.behind, 0);
    assert_eq!(fresh.other_branches.len(), 1);
    assert_eq!(fresh.other_branches[0].name, "origin/team/topic");
    assert_eq!(fresh.other_branches[0].behind, None);
    assert_eq!(
        fresh.activity,
        git(server.path(), &["log", "-1", "--format=%ct"])
            .parse::<u64>()
            .unwrap()
    );
    git(root, &["branch", "topic", "main"]);
    git(
        root,
        &["branch", "--set-upstream-to=origin/team/topic", "topic"],
    );
    assert_eq!(
        project_status(path).unwrap().other_branches[0].behind,
        Some(1)
    );
    git(root, &["branch", "-f", "topic", "origin/team/topic"]);
    assert!(project_status(path).unwrap().other_branches.is_empty());
    git(root, &["checkout", "topic"]);
    commit(root, "local ahead");
    git(root, &["checkout", "main"]);
    let outgoing = project_status(path).unwrap();
    assert_eq!(outgoing.other_branches[0].ahead, 1);
    commit(server.path(), "remote ahead");
    let both = project_fetch(path, "origin", &outgoing.fetch_id.unwrap()).unwrap();
    assert_eq!(
        (both.other_branches[0].ahead, both.other_branches[0].behind),
        (1, Some(1))
    );
}

#[test]
fn history_sync_only_moves_selected_tracking_branch() {
    let server = fixture();
    let client = tempdir().unwrap();
    let root = client.path();
    let path = root.to_str().unwrap();
    git(server.path(), &["branch", "team/topic"]);
    git(root, &["clone", server.path().to_str().unwrap(), "."]);
    let old = git(root, &["rev-parse", "HEAD"]);
    branch_sync(path, "team/topic", "origin/team/topic", &old, "track").unwrap();
    git(root, &["branch", "-m", "team/topic", "topic"]);
    git(server.path(), &["checkout", "team/topic"]);
    commit(server.path(), "other");
    git(server.path(), &["checkout", "main"]);
    let sync = |head, action| branch_sync(path, "topic", "origin/team/topic", head, action);
    assert!(sync(&old, "push").is_err());
    let refs = branch_refs(path).unwrap();
    assert_eq!(refs.iter().find(|r| r.name == "topic").unwrap().behind, 1);
    sync(&old, "sync").unwrap();
    assert_eq!(git(root, &["rev-parse", "HEAD"]), old);
    assert_eq!(
        git(root, &["rev-parse", "topic"]),
        git(server.path(), &["rev-parse", "team/topic"])
    );
    assert!(sync(&old, "sync").is_err());
    git(root, &["checkout", "topic"]);
    commit(root, "outgoing");
    let new = git(root, &["rev-parse", "HEAD"]);
    git(root, &["checkout", "main"]);
    sync(&new, "sync").unwrap();
    assert_eq!(git(server.path(), &["rev-parse", "team/topic"]), new);
    commit(server.path(), "main update");
    branch_sync(path, "main", "origin/main", &old, "pull").unwrap();
    assert_eq!(
        git(root, &["rev-parse", "HEAD"]),
        git(server.path(), &["rev-parse", "main"])
    );
}
