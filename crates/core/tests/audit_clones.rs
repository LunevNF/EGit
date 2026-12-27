use egit_core::audit_project;
use std::{fs, path::Path, process::Command, sync::atomic::AtomicBool};

fn git(dir: &Path, args: &[&str]) {
    let output = Command::new("git")
        .current_dir(dir)
        .env("GIT_ALLOW_PROTOCOL", "file")
        .args([
            "-c",
            "user.name=EGit Test",
            "-c",
            "user.email=test@example.invalid",
            "-c",
            "commit.gpgsign=false",
            "-c",
            "core.hooksPath=disabled",
        ])
        .args(args)
        .output()
        .unwrap();
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
}

fn audit(root: &Path) -> String {
    audit_project(
        root.to_str().unwrap(),
        false,
        &AtomicBool::new(false),
        |_| {},
    )
    .unwrap()
}

#[test]
fn offline_clones_handle_equal_diverging_advanced_and_unborn_heads() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    let a = root.join("alpha");
    git(root, &["init", "-b", "main", "alpha"]);
    git(&a, &["commit", "--allow-empty", "-m", "base"]);
    for name in ["beta", "different", "equal"] {
        git(root, &["clone", "--local", "alpha", name]);
    }
    git(root, &["init", "-b", "main", "empty"]);
    for name in ["alpha", "beta", "different", "empty", "equal"] {
        let endpoint = match name {
            "different" => "https://example.invalid/another/project",
            "alpha" => "https://secret:credentials@example.invalid/team/project.git",
            _ => "git@example.invalid:team/project.git",
        };
        git(&root.join(name), &["config", "remote.origin.url", endpoint]);
    }
    git(&a, &["worktree", "add", "-b", "topic", "../worktree"]);
    let b = root.join("beta");
    git(&b, &["commit", "--allow-empty", "-m", "advance"]);
    let index = fs::read(b.join(".git/index")).unwrap();
    let first = audit(root);
    assert!(first.contains("Local clones"), "{first}");
    assert!(first.contains("alpha (+0) / beta (+1)"), "{first}");
    assert!(first.contains("alpha (+0) / equal (+0)"), "{first}");
    assert!(first.contains("alpha / empty"), "{first}");
    for hidden in [
        "credentials",
        "secret",
        "example.invalid",
        " / different",
        " / worktree",
    ] {
        assert!(!first.contains(hidden), "{first}");
    }
    git(&a, &["commit", "--allow-empty", "-m", "independent"]);
    git(&a, &["commit", "--allow-empty", "-m", "another"]);
    let second = audit(root);
    assert!(second.contains("alpha (+2) / beta (+1)"), "{second}");
    assert_eq!(fs::read(b.join(".git/index")).unwrap(), index);
}
