use egit_core::action;
use serde_json::json;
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
        "{args:?}: {}",
        String::from_utf8_lossy(&output.stderr)
    );
    String::from_utf8(output.stdout)
        .unwrap()
        .trim_end()
        .to_owned()
}

fn setup() -> (TempDir, String) {
    let d = tempdir().unwrap();
    let root = d.path().join("repo");
    fs::create_dir(&root).unwrap();
    git(&root, &["init", "-b", "main"]);
    for (key, value) in [
        ("user.email", "egit@example.invalid"),
        ("user.name", "EGit"),
        ("commit.gpgsign", "false"),
        ("core.autocrlf", "false"),
    ] {
        git(&root, &["config", key, value]);
    }
    fs::write(root.join("file.txt"), b"initial").unwrap();
    git(&root, &["add", "--", "file.txt"]);
    git(&root, &["commit", "-m", "Начальная версия"]);
    (d, root.to_str().unwrap().to_owned())
}

fn restore(root: &str, file: &str, backup: &str) -> Result<String, String> {
    action(
        root,
        "file-recover",
        &json!({"file":file,"backup":backup}).to_string(),
    )
}

#[test]
fn discard_is_from_index_not_head_and_keeps_original() {
    let (_d, path) = setup();
    let root = Path::new(&path);
    let file = root.join("file.txt");
    fs::write(&file, b"staged").unwrap();
    git(root, &["add", "--", "file.txt"]);
    let index = git(root, &["write-tree"]);
    fs::write(&file, b"unstaged\0data").unwrap();
    let copy = action(&path, "file-discard", "file.txt").unwrap();
    assert_eq!(fs::read(&copy).unwrap(), b"unstaged\0data");
    assert_eq!(fs::read(&file).unwrap(), b"staged");
    assert_eq!(git(root, &["write-tree"]), index);
    assert!(action(&path, "file-discard", "file.txt").is_err());
    fs::remove_file(&file).unwrap();
    assert_eq!(action(&path, "file-discard", "file.txt").unwrap(), "");
    assert_eq!(fs::read(&file).unwrap(), b"staged");
    assert_eq!(git(root, &["write-tree"]), index);
}

#[test]
fn delete_and_recover_are_literal_and_never_overwrite() {
    let (_d, path) = setup();
    let root = Path::new(&path);
    let name = "-опыт [1].txt";
    let file = root.join(name);
    let neighbor = root.join("-опыт 1.txt");
    fs::write(&file, b"unique content").unwrap();
    fs::write(&neighbor, b"untouched").unwrap();
    assert!(action(&path, "file-discard", name).is_err());
    let copy = action(&path, "file-delete", name).unwrap();
    assert!(!file.exists());
    assert_eq!(fs::read(&copy).unwrap(), b"unique content");
    assert!(restore(&path, "another", &copy).is_err());
    assert!(restore(&path, name, root.join(".git/config").to_str().unwrap()).is_err());
    fs::write(&file, b"other").unwrap();
    assert!(restore(&path, name, &copy).is_err());
    assert_eq!(fs::read(&file).unwrap(), b"other");
    fs::remove_file(&file).unwrap();
    restore(&path, name, &copy).unwrap();
    assert_eq!(fs::read(&file).unwrap(), b"unique content");
    assert_eq!(fs::read(&neighbor).unwrap(), b"untouched");
    assert!(!Path::new(&copy).exists());
}

#[test]
fn staged_rename_remains_staged_after_delete_and_recovery() {
    let (_d, path) = setup();
    let root = Path::new(&path);
    git(root, &["mv", "file.txt", "new.txt"]);
    let index = git(root, &["write-tree"]);
    let copy = action(&path, "file-delete", "new.txt").unwrap();
    assert!(!root.join("new.txt").exists());
    restore(&path, "new.txt", &copy).unwrap();
    assert_eq!(git(root, &["write-tree"]), index);
    assert!(!root.join("file.txt").exists());
    assert_eq!(fs::read(root.join("new.txt")).unwrap(), b"initial");
}

#[test]
fn traversal_metadata_directories_and_nested_repositories_are_rejected() {
    let (d, path) = setup();
    let root = Path::new(&path);
    fs::write(d.path().join("outside"), b"outside").unwrap();
    fs::create_dir(root.join("nested")).unwrap();
    git(&root.join("nested"), &["init"]);
    fs::write(root.join("nested/file"), b"inside").unwrap();
    for file in [
        "../outside",
        ".git/config",
        ".GiT/config",
        "nested",
        "nested/file",
        "file.txt/../file.txt",
        d.path().join("outside").to_str().unwrap(),
    ] {
        for op in ["file-edit", "file-delete", "file-discard"] {
            assert_eq!(
                action(&path, op, file).unwrap_err(),
                "EGIT_FILE_UNSAFE",
                "{op} {file}"
            );
        }
    }
    #[cfg(windows)]
    for file in [
        ".git./config",
        ".git /config",
        "git~1/config",
        "file.txt:secret",
        "AUX.txt",
        "..\\outside",
    ] {
        assert_eq!(
            action(&path, "file-delete", file).unwrap_err(),
            "EGIT_FILE_UNSAFE"
        );
    }
    assert_eq!(fs::read(d.path().join("outside")).unwrap(), b"outside");
}

#[test]
fn refuse_unmerged_index() {
    let (_d, path) = setup();
    let root = Path::new(&path);
    let file = root.join("file.txt");
    for branch in ["topic", "main"] {
        if branch == "topic" {
            git(root, &["switch", "-c", "topic"]);
        } else {
            git(root, &["switch", "main"]);
        }
        fs::write(&file, branch).unwrap();
        git(root, &["commit", "-am", "Правка"]);
    }
    assert!(!Command::new("git")
        .current_dir(root)
        .args(["merge", "topic"])
        .output()
        .unwrap()
        .status
        .success());
    let before = fs::read(&file).unwrap();
    for op in ["file-delete", "file-discard"] {
        assert!(action(&path, op, "file.txt").is_err());
    }
    assert_eq!(fs::read(&file).unwrap(), before);
}

#[cfg(unix)]
#[test]
fn symlinked_file_directory_and_trash_are_blocked() {
    use std::os::unix::fs::symlink;
    let (d, path) = setup();
    let root = Path::new(&path);
    let outside = d.path().join("outside");
    fs::write(&outside, b"outside").unwrap();
    symlink(&outside, root.join("file")).unwrap();
    symlink(d.path(), root.join("dir")).unwrap();
    symlink(d.path(), root.join(".git/egit-trash")).unwrap();
    for file in ["file", "dir/outside"] {
        for op in ["file-edit", "file-delete", "file-discard"] {
            assert_eq!(action(&path, op, file).unwrap_err(), "EGIT_FILE_UNSAFE");
        }
    }
    fs::write(root.join("plain"), "plain").unwrap();
    assert!(action(&path, "file-delete", "plain").is_err());
    assert!(root.join("plain").exists());
    assert_eq!(fs::read(outside).unwrap(), b"outside");
}
