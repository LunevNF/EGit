use egit_core::audit_project;
use std::{
    fs,
    path::Path,
    process::Command,
    sync::atomic::{AtomicBool, Ordering},
};

fn git(root: &Path, args: &[&str]) {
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
}
fn repo(root: &Path) {
    fs::create_dir_all(root).unwrap();
    git(root, &["init", "-b", "main"]);
    for (key, value) in [
        ("user.email", "user@example.invalid"),
        ("user.name", "Test"),
        ("commit.gpgsign", "false"),
        ("core.hooksPath", "disabled"),
    ] {
        git(root, &["config", key, value]);
    }
    fs::write(root.join("tracked"), "base").unwrap();
    git(root, &["add", "tracked"]);
    git(root, &["commit", "-m", "init"]);
}

fn snapshot(root: &Path) -> std::collections::BTreeMap<std::path::PathBuf, Vec<u8>> {
    let mut files = std::collections::BTreeMap::new();
    for entry in fs::read_dir(root).unwrap() {
        let path = entry.unwrap().path();
        if path.is_dir() {
            files.extend(snapshot(&path));
        } else {
            files.insert(path.clone(), fs::read(path).unwrap());
        }
    }
    files
}

#[test]
fn independent_roots_submodule_and_worktree_are_read_only() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path().join("workspace");
    let source = dir.path().join("source");
    repo(&root);
    repo(&source);
    git(
        &root,
        &[
            "-c",
            "protocol.file.allow=always",
            "submodule",
            "add",
            source.to_str().unwrap(),
            "lib",
        ],
    );
    git(&root, &["commit", "-m", "library"]);
    git(&root, &["worktree", "add", "-b", "review", "linked"]);
    for name in ["backend", "web"] {
        let child = root.join(name);
        repo(&child);
        git(
            &child,
            &[
                "remote",
                "add",
                "origin",
                "https://secret:password@example.invalid/project",
            ],
        );
        git(&child, &["update-ref", "refs/remotes/origin/main", "HEAD"]);
        git(&child, &["branch", "--set-upstream-to=origin/main"]);
    }
    fs::write(root.join(".git/info/exclude"), "backend/\nweb/\nlinked/\n").unwrap();
    fs::create_dir(root.join("dist")).unwrap();
    fs::write(root.join("dist/new.txt"), "output").unwrap();
    fs::write(root.join("tracked"), "change").unwrap();
    git(&root, &["add", "tracked"]);
    fs::write(root.join("tracked"), "another change").unwrap();
    let before = snapshot(&root);
    let result = audit_project(
        root.to_str().unwrap(),
        false,
        &AtomicBool::new(false),
        |_| {},
    )
    .unwrap();
    assert_eq!(before, snapshot(&root));
    for label in [
        "Repositories 5",
        "lib (Submodule)",
        "linked (Linked worktree)",
        "backend (Independent repository)",
        "web (Independent repository)",
        "origin/main",
        "Staged 1    Unstaged 1    Untracked 1",
        "Local exclude patterns",
        "Possible build outputs",
    ] {
        assert!(result.contains(label), "{label}\n{result}");
    }
    for private in [
        "Files tracked by two repositories",
        "password",
        "secret",
        "example.invalid",
        root.to_str().unwrap(),
    ] {
        assert!(!result.contains(private), "{result}");
    }
}

#[test]
fn overlap_and_ignore_patterns_are_reported() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    repo(root);
    let child = root.join("inner");
    fs::create_dir(&child).unwrap();
    fs::write(child.join("tracked"), "v").unwrap();
    git(root, &["add", "inner/tracked"]);
    repo(&child);
    fs::write(child.join(".gitignore"), "tracked\n").unwrap();
    let result = audit_project(
        root.to_str().unwrap(),
        true,
        &AtomicBool::new(false),
        |_| {},
    )
    .unwrap();
    for label in ["Два репозитория", "под правилами игнорирования", "inner"]
    {
        assert!(result.contains(label), "{result}");
    }
}

#[test]
fn cancellation_and_incomplete_tree() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    for n in 0..350 {
        fs::create_dir(root.join(n.to_string())).unwrap();
    }
    fs::write(root.join("1/.git"), "broken").unwrap();
    let path = root.to_str().unwrap();
    let cancel = AtomicBool::new(false);
    let result = audit_project(path, false, &cancel, |n| {
        if n > 2 {
            cancel.store(true, Ordering::Relaxed)
        }
    });
    assert_eq!(result.unwrap_err(), "Audit cancelled");
    let result = audit_project(path, false, &AtomicBool::new(false), |_| {}).unwrap();
    assert!(result.contains("[Error]"), "{result}");
    assert!(result.contains("Folder"), "{result}");
}

#[test]
fn ranked_folders_and_sizes_do_not_double_count_partial_staging() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    repo(root);
    for d in ["one", "many/child"] {
        fs::create_dir_all(root.join(d)).unwrap();
    }
    fs::write(root.join("tracked"), "staged").unwrap();
    git(root, &["add", "tracked"]);
    fs::write(root.join("tracked"), "xyz").unwrap();
    fs::write(root.join("one/a.npz"), [0; 7]).unwrap();
    fs::write(root.join("many/b.rs"), [0; 5]).unwrap();
    fs::write(root.join("many/child/c.cubin"), [0; 10]).unwrap();
    fs::write(root.join("many/child/d.log"), [0; 6]).unwrap();
    let result = audit_project(
        root.to_str().unwrap(),
        false,
        &AtomicBool::new(false),
        |_| {},
    )
    .unwrap();
    for label in [
        "Largest changes (5 / 31 B)\nmany    3    21 B",
        "Datasets and models    1    7 B",
        "Source code    1    5 B",
        "Build outputs and binaries    1    10 B",
        "Logs and traces    1    6 B",
        "Staged 1    Unstaged 1    Untracked 4",
    ] {
        assert!(result.contains(label), "{label}\n{result}");
    }
}
