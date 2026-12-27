use egit_core::catalog::{cached, indexed_scan, scan, Exclusions};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use tempfile::tempdir;

fn local(path: &Path) -> PathBuf {
    #[cfg(unix)]
    return path.canonicalize().unwrap();
    #[cfg(windows)]
    path.to_owned()
}

fn database(path: &Path) {
    fs::create_dir_all(path.join("objects")).unwrap();
    fs::create_dir_all(path.join("refs")).unwrap();
    fs::write(path.join("HEAD"), "ref: refs/heads/feature/новая\r\n").unwrap();
}

#[test]
fn nested_and_bare() {
    let dir = tempdir().unwrap();
    let root = local(dir.path());
    database(&root.join("папка X/.git"));
    database(&root.join("папка X/.git/hidden/.git"));
    database(&root.join("папка X/папка X/.git"));
    database(&root.join("bare.git"));
    database(&root.join("bare.git/objects/hidden/.git"));
    fs::write(root.join("bare.git/HEAD"), "d".repeat(64)).unwrap();
    let repos = scan(root.to_str().unwrap()).unwrap();
    assert_eq!(repos.len(), 3);
    assert_eq!(repos[0].kind, "bare");
    assert_eq!(repos[0].branch, "@dddddddddddd");
    assert_eq!(repos[1].kind, "repository");
    assert_eq!(repos[1].branch, "feature/новая");
    assert_eq!(repos[1].name, repos[2].name);
    assert_ne!(repos[1].path, repos[2].path);
    assert!(scan(root.join("папка X/.git").to_str().unwrap()).is_err());
    assert!(scan("").is_err());
}

#[test]
fn worktrees_and_modules_respect_root() {
    let dir = tempdir().unwrap();
    let root = local(dir.path());
    database(&root.join("app/.git"));
    database(&root.join("app/.git/modules/lib"));
    fs::create_dir(root.join("app/lib")).unwrap();
    fs::write(root.join("app/lib/.git"), "gitdir: ../.git/modules/lib\n").unwrap();
    let tree = root.join("app/.git/worktrees/release");
    fs::create_dir_all(&tree).unwrap();
    fs::write(tree.join("HEAD"), "a".repeat(40)).unwrap();
    fs::write(tree.join("commondir"), "../..").unwrap();
    fs::write(tree.join("gitdir"), "../../../../../release/.git").unwrap();
    fs::create_dir(root.join("release")).unwrap();
    fs::write(
        root.join("release/.git"),
        "gitdir: ../app/.git/worktrees/release\n",
    )
    .unwrap();
    let repos = scan(root.to_str().unwrap()).unwrap();
    assert_eq!(repos.len(), 3);
    assert_eq!(repos[1].kind, "submodule");
    assert_eq!(repos[1].branch, "feature/новая");
    assert_eq!(repos[2].kind, "worktree");
    assert_eq!(repos[2].branch, "@aaaaaaaaaaaa");
    let subset = scan(root.join("release").to_str().unwrap()).unwrap();
    assert_eq!(subset[0].branch, "?");
}

#[test]
fn invalid_metadata_and_oversized_markers() {
    let dir = tempdir().unwrap();
    let root = local(dir.path());
    database(&root.join("repo/.git"));
    fs::write(root.join("repo/.git/HEAD"), "ref: refs/heads/evil\nsuffix").unwrap();
    fs::write(root.join(".git"), format!("gitdir: {}", "x".repeat(5000))).unwrap();
    fs::create_dir_all(root.join("fake/.git")).unwrap();
    let repos = scan(root.to_str().unwrap()).unwrap();
    assert_eq!(repos.len(), 1);
    assert_eq!(repos[0].branch, "?");
}

#[test]
fn linked_directories_and_markers_are_skipped() {
    #[cfg(unix)]
    use std::os::unix::fs::{symlink as link_dir, symlink as link_file};
    #[cfg(windows)]
    use std::os::windows::fs::{symlink_dir as link_dir, symlink_file as link_file};
    let dir = tempdir().unwrap();
    let root = local(dir.path());
    database(&root.join("repo/.git"));
    let result = link_dir(&root, root.join("loop"));
    #[cfg(windows)]
    if result
        .as_ref()
        .is_err_and(|e| e.raw_os_error() == Some(1314))
    {
        return; // Windows without permission to create symbolic links.
    }
    result.unwrap();
    fs::rename(root.join("repo/.git/HEAD"), root.join("saved")).unwrap();
    link_file(root.join("saved"), root.join("repo/.git/HEAD")).unwrap();
    let repos = scan(root.to_str().unwrap()).unwrap();
    assert_eq!(repos.len(), 1);
    assert_eq!(repos[0].branch, "?");
    assert!(scan(root.join("loop/repo").to_str().unwrap()).is_err());
}

#[test]
fn sqlite_roundtrip() {
    if std::env::var_os("EGIT_TEST_CATALOG_CHILD").is_some() {
        cache_worker();
        return;
    }
    // Isolate the cache environment from other parallel tests.
    let dir = tempdir().unwrap();
    let root = local(dir.path());
    let result = Command::new(std::env::current_exe().unwrap())
        .args(["--exact", "sqlite_roundtrip", "--nocapture"])
        .env("EGIT_TEST_CATALOG_CHILD", "1")
        .env("APPDATA", root.join("profile"))
        .env("HOME", root.join("profile"))
        .env("XDG_CONFIG_HOME", root.join("profile"))
        .env("EGIT_CACHE_DIR", root.join("cache"))
        .current_dir(&root)
        .status()
        .unwrap();
    assert!(result.success());
    assert!(root.join("cache/catalog.sqlite3").is_file());
}

fn cache_worker() {
    let root = std::env::current_dir().unwrap();
    let cache = root.join("cache");
    if std::env::var_os("EGIT_CACHE_DIR").as_deref() != Some(cache.as_os_str()) {
        return;
    }
    for var in ["APPDATA", "HOME", "XDG_CONFIG_HOME"] {
        assert_eq!(std::env::var_os(var).unwrap(), root.join("profile"));
    }
    let dir = tempdir().unwrap();
    let root = local(dir.path());
    let first = root.join("one");
    let second = root.join("two");
    let a = first.to_str().unwrap();
    let b = second.to_str().unwrap();
    database(&first.join("repo/.git"));
    database(&second.join("repo/.git"));
    assert!(cached(a).unwrap().is_empty());
    let snapshot = scan(a).unwrap();
    assert!(!cache.exists());
    assert_eq!(indexed_scan(a).unwrap(), snapshot);
    let nested = root.join("nested");
    let base = nested.to_str().unwrap();
    database(&nested.join("api/.git"));
    database(&nested.join("api/obj/sample/.git"));
    database(&nested.join("api/component/.git"));
    assert_eq!(indexed_scan(base).unwrap().len(), 2);
    let mut rules = Exclusions {
        show: true,
        ..Default::default()
    };
    rules.save().unwrap();
    assert_eq!(indexed_scan(base).unwrap().len(), 3);
    rules.show = false;
    rules.toggle(nested.join("api").to_str().unwrap());
    rules.save().unwrap();
    let visible = cached(base).unwrap();
    assert_eq!(visible.len(), 1);
    assert_eq!(visible[0].name, "component");
    assert_eq!(indexed_scan(base).unwrap(), visible);
    let other = indexed_scan(b).unwrap();
    fs::rename(&first, root.join("offline")).unwrap();
    assert!(indexed_scan(a).is_err());
    assert_eq!(cached(a).unwrap(), snapshot);
    fs::create_dir(&first).unwrap();
    assert!(indexed_scan(a).unwrap().is_empty());
    assert!(cached(a).unwrap().is_empty());
    assert_eq!(cached(b).unwrap(), other);
    fs::write(cache.join("catalog.sqlite3"), "invalid").unwrap();
    assert_eq!(indexed_scan(b).unwrap(), other);
    assert!(cached(b).is_err());
}
