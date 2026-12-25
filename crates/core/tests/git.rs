use egit_core::*;
use std::{fs, path::Path, process::Command};
fn git(path: &str, args: &[&str]) -> String {
    let out = Command::new("git")
        .current_dir(path)
        .args(args)
        .output()
        .unwrap();
    assert!(
        out.status.success(),
        "{args:?} {}",
        String::from_utf8_lossy(&out.stderr)
    );
    String::from_utf8(out.stdout).unwrap().trim().into()
}
fn setup(p: &str) {
    init(p, "main").unwrap();
    for (key, value) in [
        ("user.name", "EGit Test"),
        ("user.email", "test@example.invalid"),
        ("commit.gpgsign", "false"),
        ("core.autocrlf", "false"),
        ("core.hooksPath", "disabled"),
    ] {
        git(p, &["config", key, value]);
    }
}
fn save(p: &str, name: &str, text: &str) {
    fs::write(Path::new(p).join(name), text).unwrap();
    stage(p, name, true).unwrap();
    commit(p, text).unwrap();
}
#[test]
fn stage_never_expands_a_single_file_to_a_directory() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().to_str().unwrap();
    setup(path);
    save(path, "file", "Исходный файл");
    let item = dir.path().join("file");
    fs::remove_file(&item).unwrap();
    fs::create_dir(&item).unwrap();
    fs::write(item.join("private"), "Локальный черновик").unwrap();
    assert!(stage(path, "file", true).is_err());
    assert_eq!(git(path, &["ls-files"]), "file");
    git(path, &["add", "--", "file"]);
    assert!(stage(path, "file", false).is_err());
    assert_eq!(git(path, &["ls-files"]), "file/private");
}

#[test]
fn actual_index_and_comparisons() {
    let dir = tempfile::tempdir().unwrap();
    let p = dir.path().to_str().unwrap();
    setup(p);
    assert!(init(p, "oops").is_err());
    assert_eq!(status(p).unwrap().branch, "main");
    assert!(history(p).unwrap().is_empty());
    let file = "-Тест [1].txt";
    fs::write(dir.path().join(file), "первая\n").unwrap();
    assert_eq!(status(p).unwrap().files[0].path, file);
    assert!(diff(p, "untracked", "", "", file)
        .unwrap()
        .contains("+первая"));
    stage(p, file, true).unwrap();
    assert!(diff(p, "staged", "", "", file).unwrap().contains("+первая"));
    stage(p, file, false).unwrap();
    assert_eq!(status(p).unwrap().files[0].index, "?");
    stage(p, file, true).unwrap();
    assert!(commit(p, " ").is_err());
    commit(p, "Начало").unwrap();
    let first = history(p).unwrap().remove(0);
    assert_eq!(first.date, git(p, &["log", "-1", "--format=%aI"]).trim());
    assert_eq!(file_history(p, file).unwrap()[0].date, first.date);
    assert!(diff(p, "commit", &first.hash, "", "")
        .unwrap()
        .contains("+первая"));
    fs::write(dir.path().join(file), "вторая\n").unwrap();
    assert!(diff(p, "worktree", "", "", file)
        .unwrap()
        .contains("-первая"));
    stage(p, file, true).unwrap();
    stage(p, file, false).unwrap();
    assert_eq!(status(p).unwrap().files[0].worktree, "M");
    save(p, file, "вторая\n");
    let second = history(p).unwrap().remove(0);
    for (a, b, expected) in [(&first, &second, "+вторая"), (&second, &first, "+первая")]
    {
        assert!(diff(p, "pair", &a.hash, &b.hash, file)
            .unwrap()
            .contains(expected));
    }
    assert!(diff(p, "pair", &first.hash, &first.hash, "")
        .unwrap()
        .is_empty());
    assert!(status(p).unwrap().files.is_empty());
    assert_eq!(git(p, &["rev-parse", "HEAD"]), second.hash);
}
#[test]
fn merge_lanes_and_first_parent() {
    let dir = tempfile::tempdir().unwrap();
    let p = dir.path().to_str().unwrap();
    setup(p);
    save(p, "base", "base");
    git(p, &["switch", "-c", "feature"]);
    save(p, "left", "left");
    git(p, &["switch", "main"]);
    save(p, "right", "right");
    git(p, &["merge", "--no-ff", "feature", "-m", "Слияние"]);
    let rows = history(p).unwrap();
    assert_eq!(rows.len(), 4);
    assert_eq!(rows[0].parents.len(), 2);
    assert_eq!(rows[0].edges, vec![[0, 0], [0, 1]]);
    assert_ne!(rows[1].lane, rows[2].lane);
    assert!(rows[2].edges.contains(&[rows[2].lane, rows[3].lane]));
    assert!(rows[3].edges.is_empty());
    let patch = diff(p, "commit", &rows[0].hash, "", "").unwrap();
    assert!(patch.contains("+left") && !patch.contains("+right"));
}
#[test]
fn boundaries() {
    let dir = tempfile::tempdir().unwrap();
    let p = dir.path().to_str().unwrap();
    assert!(init(p, "--bad").is_err());
    setup(p);
    let sub = dir.path().join("child");
    fs::create_dir(&sub).unwrap();
    assert!(status(sub.to_str().unwrap()).is_err());
    for f in [".", "..", "../oops", ".git/config", ""] {
        assert!(stage(p, f, true).is_err());
    }
    assert!(diff(p, "pair", "--help", "HEAD", "").is_err());
    init(sub.to_str().unwrap(), "other").unwrap();
    assert_eq!(status(p).unwrap().branch, "main");
    assert_eq!(status(sub.to_str().unwrap()).unwrap().branch, "other");
}
#[test]
fn hunk_selection_and_stale_view() {
    let dir = tempfile::tempdir().unwrap();
    let p = dir.path().to_str().unwrap();
    setup(p);
    let text = (1..30).map(|i| format!("line {i}\n")).collect::<String>();
    save(p, "demo", &text);
    let updated = text
        .replace("line 2\n", "alpha\n")
        .replace("line 28\n", "beta\n");
    let f = dir.path().join("demo");
    fs::write(&f, &updated).unwrap();
    let raw = diff(p, "worktree", "", "", "demo").unwrap();
    hunk(p, "demo", true, &raw, 1).unwrap();
    assert!(hunk(p, "demo", true, &raw, 0).is_err());
    let staged = diff(p, "staged", "", "", "demo").unwrap();
    assert!(staged.contains("+beta") && !staged.contains("+alpha"));
    hunk(p, "demo", false, &staged, 0).unwrap();
    assert_eq!(fs::read_to_string(&f).unwrap(), updated);
    assert!(diff(p, "staged", "", "", "demo").unwrap().is_empty());
    let (root, file) = locate(f.to_str().unwrap()).unwrap();
    assert_eq!(file, "demo");
    assert_eq!(file_history(&root, &file).unwrap().len(), 1);
}
