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
    assert_eq!(rows[0].email, "test@example.invalid");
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

#[test]
fn history_interleaves_parallel_branches_by_date() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().to_str().unwrap();
    setup(path);
    let dated = |day: u8| {
        let stamp = format!("2026-01-{day:02}T12:00:00Z");
        assert!(Command::new("git")
            .current_dir(path)
            .env("GIT_AUTHOR_DATE", &stamp)
            .env("GIT_COMMITTER_DATE", &stamp)
            .args(["commit", "--allow-empty", "-qm", &day.to_string()])
            .status()
            .unwrap()
            .success());
    };
    dated(1);
    git(path, &["branch", "side"]);
    dated(2);
    dated(4);
    git(path, &["switch", "side"]);
    dated(3);
    let rows = history(path).unwrap();
    assert_eq!(rows.len(), 4);
    assert_eq!(rows[0].email, "test@example.invalid");
    assert_eq!(rows[0].hash, git(path, &["rev-parse", "main"]));
    assert_eq!(rows[1].hash, git(path, &["rev-parse", "side"]));
    assert_ne!(rows[0].lane, rows[1].lane);
}

#[test]
fn batch_index_is_literal_and_keeps_unselected_files() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().to_str().unwrap();
    setup(path);
    let mut files = vec![String::from("a [1].txt"), String::from("-test")];
    files.extend((0..20).map(|i| format!("правки {i}")));
    fs::write(dir.path().join("a 1.txt"), "untouched").unwrap();
    for file in &files {
        fs::write(dir.path().join(file), "original").unwrap();
    }
    stage_files(path, &files, true).unwrap();
    assert_eq!(git(path, &["ls-files"]).lines().count(), files.len());
    stage_files(path, &files, false).unwrap();
    assert!(git(path, &["ls-files"]).is_empty());
    stage_files(path, &files, true).unwrap();
    commit(path, "База").unwrap();
    for file in &files {
        fs::write(dir.path().join(file), "modified").unwrap();
    }
    fs::remove_file(dir.path().join(&files[0])).unwrap();
    let mut unsafe_list = files.clone();
    unsafe_list.push("folder".into());
    fs::create_dir(dir.path().join("folder")).unwrap();
    fs::write(dir.path().join("folder/hidden"), "private").unwrap();
    assert!(stage_files(path, &unsafe_list, true).is_err());
    assert!(git(path, &["diff", "--cached", "--name-only"]).is_empty());
    stage_files(path, &files, true).unwrap();
    assert_eq!(
        git(path, &["diff", "--cached", "--name-only"])
            .lines()
            .count(),
        files.len()
    );
    stage_files(path, &files, false).unwrap();
    assert!(git(path, &["diff", "--cached", "--name-only"]).is_empty());
    assert!(!dir.path().join(&files[0]).exists());
    assert_eq!(
        fs::read_to_string(dir.path().join(&files[1])).unwrap(),
        "modified"
    );
}

#[test]
fn paged_history_includes_old_commits_and_invalidates_after_ref_changes() {
    use std::{io::Write, process::Stdio};
    let temp = tempfile::tempdir().unwrap();
    let p = temp.path().to_str().unwrap();
    setup(p);
    let mut child = Command::new("git")
        .current_dir(p)
        .args(["fast-import", "--quiet"])
        .stdin(Stdio::piped())
        .spawn()
        .unwrap();
    let mut pipe = child.stdin.take().unwrap();
    for i in 0..625 {
        let title = format!("Revision {i}");
        writeln!(pipe,"commit refs/heads/main\ncommitter Demo <demo@example.com> {} +0000\ndata {}\n{title}\nM 100644 inline demo.txt\ndata 3\n{i:03}\n",1700000000+i,title.len()).unwrap();
    }
    drop(pipe);
    assert!(child.wait().unwrap().success());
    for file in ["", "demo.txt"] {
        let a = history_page(p, file, 0, "", false).unwrap();
        assert_eq!((a.rows.len(), a.total), (300, 625));
        let b = history_page(p, file, 300, &a.version, false).unwrap();
        assert_eq!(a.rows[299].parents[0], b.rows[0].hash);
        let c = history_page(p, file, 600, &a.version, false).unwrap();
        assert_eq!(c.rows.len(), 25);
        assert_eq!(c.rows[24].title, "Revision 0");
        let all = history_page(p, file, 0, "", true).unwrap();
        assert_eq!(all.rows.len(), 625);
        assert_eq!(all.rows[300].hash, b.rows[0].hash);
        git(p, &["tag", if file.is_empty() { "one" } else { "two" }]);
        let changed = history_page(p, file, 300, &a.version, false).unwrap();
        assert_eq!(changed.offset, 0);
        assert_ne!(changed.version, a.version);
    }
    assert_eq!(
        action(p, "paths", "").unwrap().matches("demo.txt").count(),
        625
    );
}
