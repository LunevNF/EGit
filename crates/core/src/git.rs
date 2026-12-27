#[path = "audit.rs"]
pub mod audit;
mod authors;
pub use authors::{author_book, save_authors, AuthorBook, AuthorProfile};
mod pages;
pub(crate) use pages::history_paths;
pub use pages::{history_page, HistoryPage};
mod installation;
pub use installation::{git_check, git_info, git_save, GitInfo};
mod diagnostic;
pub use diagnostic::GIT_DETAIL;
mod process;
mod project;
use crate::i18n::{client, text};
pub(crate) use process::execute;
use process::output;
pub(crate) use process::{merge_tree, rebase_sequence, run};
pub use project::{
    branch_refs, branch_sync, cached_statuses, project_fetch, project_status, project_sync,
    BranchRef, ProjectStatus,
};
use serde::Serialize;
use std::path::{Component, Path};

#[derive(Clone, Debug, Serialize)]
pub struct Status {
    pub branch: String,
    pub upstream: Option<String>,
    pub upstream_gone: bool,
    pub ahead: usize,
    pub behind: usize,
    pub files: Vec<Change>,
}
#[derive(Clone, Debug, Serialize)]
pub struct Change {
    pub path: String,
    pub index: String,
    pub worktree: String,
}
#[derive(Clone, Debug, Serialize)]
pub struct Commit {
    pub hash: String,
    pub parents: Vec<String>,
    pub author: String,
    pub email: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub original_author: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub original_email: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub mapped_email: String,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub linked_emails: Vec<String>,
    #[serde(skip)]
    pub global_profile: bool,
    pub date: String,
    pub title: String,
    pub refs: String,
    pub lane: usize,
    pub edges: Vec<[usize; 2]>,
}

fn bare(p: &Path) -> bool {
    !p.join(".git").exists()
        && p.join("HEAD").is_file()
        && p.join("objects").is_dir()
        && p.join("refs").is_dir()
}
pub(crate) fn repo(path: &str) -> Result<(), String> {
    let p = Path::new(path);
    if !p.join(".git").exists() && !bare(p) {
        return Err(text(client::GIT_ROOT).into());
    }
    let prefix = run(path, &["rev-parse", "--show-prefix"])?;
    if prefix != "\n" && prefix != "\r\n" {
        return Err(text(client::OUTSIDE_ROOT).into());
    }
    Ok(())
}
pub(crate) fn check_file(file: &str) -> Result<(), String> {
    if file.is_empty()
        || file.contains('\0')
        || Path::new(file)
            .components()
            .any(|c| !matches!(c,Component::Normal(s) if !s.eq_ignore_ascii_case(".git")))
    {
        return Err(text(client::INVALID_FILE).into());
    }
    Ok(())
}
pub(crate) fn oid(hash: &str) -> Result<(), String> {
    if !matches!(hash.len(), 40 | 64) || !hash.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err(text(client::COMMIT_ID).into());
    }
    Ok(())
}
pub fn status(path: &str) -> Result<Status, String> {
    repo(path)?;
    if bare(Path::new(path)) {
        return Ok(Status {
            branch: run(path, &["symbolic-ref", "--short", "HEAD"])?
                .trim()
                .to_owned(),
            ahead: 0,
            behind: 0,
            upstream: None,
            upstream_gone: false,
            files: vec![],
        });
    }
    let raw = run(
        path,
        &[
            "status",
            "--porcelain=v1",
            "-z",
            "--branch",
            "--ahead-behind",
            "--no-renames",
            "--untracked-files=all",
        ],
    )?;
    let mut lines = raw.split_terminator('\0');
    let header = lines.next().unwrap_or_default().trim_start_matches("## ");
    let mut files = vec![];
    for s in lines {
        if s.as_bytes().get(2) != Some(&b' ') {
            return Err(text(client::STATUS_FORMAT).into());
        }
        files.push(Change {
            path: s[3..].into(),
            index: s[..1].into(),
            worktree: s[1..2].into(),
        });
    }
    Ok(parse_status(header, files))
}

fn parse_status(header: &str, files: Vec<Change>) -> Status {
    let (refs, tracking) = header.split_once(' ').unwrap_or((header, ""));
    let upstream = refs.split_once("...").map(|(_, name)| name.to_owned());
    let branch = header
        .trim_start_matches("No commits yet on ")
        .trim_start_matches("Initial commit on ")
        .split("...")
        .next()
        .unwrap_or_default()
        .to_owned();
    let count = |marker: &str| {
        tracking
            .split_once(marker)
            .and_then(|(_, s)| s.split(|c: char| !c.is_ascii_digit()).next()?.parse().ok())
            .unwrap_or(0)
    };
    Status {
        branch,
        upstream_gone: upstream.is_some() && tracking == "[gone]",
        upstream,
        ahead: count("ahead "),
        behind: count("behind "),
        files,
    }
}

pub fn history(path: &str) -> Result<Vec<Commit>, String> {
    repo(path)?;
    read_commits(path, "", None)
}
pub fn file_history(path: &str, file: &str) -> Result<Vec<Commit>, String> {
    repo(path)?;
    check_file(file)?;
    read_commits(path, file, None)
}

/// Resolve exact endpoints outside the current page or file history.
pub fn commit_details(path: &str, hash: &str) -> Result<Commit, String> {
    repo(path)?;
    oid(hash)?;
    read_commits(path, "", Some(hash))?
        .pop()
        .ok_or_else(|| text(client::COMMIT_ID).into())
}

fn read_commits(path: &str, file: &str, revision: Option<&str>) -> Result<Vec<Commit>, String> {
    let Some(hash) = revision else {
        return pages::all(path, file);
    };
    let log = run(path, &["log", "-z", LOG_FORMAT, "-1", hash, "--"])?;
    let mut rows = parse_commits(&log, file, &mut vec![]);
    authors::apply(path, &mut rows)?;
    Ok(rows)
}

const LOG_FORMAT: &str = "--format=%H%x00%P%x00%an%x00%aI%x00%s%x00%D%x00%ae";
fn parse_commits(log: &str, file: &str, carry: &mut Vec<String>) -> Vec<Commit> {
    let mut lanes: Vec<&str> = carry.iter().map(String::as_str).collect();
    let mut rows = vec![];
    let fields = log.split_terminator('\0').collect::<Vec<_>>();
    for row in fields.chunks_exact(7) {
        let hash = row[0];
        let lane = lanes
            .iter()
            .position(|&s| s == hash)
            .or_else(|| lanes.iter().position(|s| s.is_empty()))
            .unwrap_or(lanes.len());
        if lane == lanes.len() {
            lanes.push("");
        }
        lanes[lane] = "";
        let mut edges: Vec<_> = lanes
            .iter()
            .enumerate()
            .filter(|(_, s)| !s.is_empty())
            .map(|(i, _)| [i, i])
            .collect();
        for (i, parent) in row[1].split_whitespace().enumerate() {
            let dest = lanes.iter().position(|&s| s == parent).unwrap_or_else(|| {
                if i == 0 {
                    lane
                } else {
                    lanes
                        .iter()
                        .position(|s| s.is_empty())
                        .unwrap_or(lanes.len())
                }
            });
            if dest == lanes.len() {
                lanes.push("");
            }
            lanes[dest] = parent;
            edges.push([lane, dest]);
        }
        if !file.is_empty() {
            lanes.clear();
            edges.clear();
        }
        rows.push(Commit {
            hash: hash.into(),
            parents: row[1].split_whitespace().map(str::to_owned).collect(),
            author: row[2].into(),
            email: row[6].into(),
            original_author: String::new(),
            original_email: String::new(),
            mapped_email: String::new(),
            linked_emails: Vec::new(),
            global_profile: false,
            date: row[3].into(),
            title: row[4].into(),
            refs: row[5].into(),
            lane,
            edges,
        });
    }
    *carry = lanes.into_iter().map(str::to_owned).collect();
    rows
}

/// Match status and single-file diffs: a rename has separate deleted and added
/// rows. NUL-delimited paths can include tabs and line breaks.
pub fn working_stats(path: &str, staged: bool) -> Result<Vec<(String, usize, usize)>, String> {
    repo(path)?;
    let mut args = vec![
        "diff",
        "--numstat",
        "-z",
        "--no-renames",
        "--no-ext-diff",
        "--no-textconv",
    ];
    if staged {
        args.push("--cached");
    }
    args.push("--");
    parse_stats(&run(path, &args)?)
}

fn parse_stats(raw: &str) -> Result<Vec<(String, usize, usize)>, String> {
    let invalid = text(client::STATS_FORMAT);
    let count = |field: Option<&str>| match field {
        Some("-") => Ok(0), // Binary files have no line counts.
        Some(n) => n.parse::<usize>().map_err(|_| invalid),
        None => Err(invalid),
    };
    let mut rows = vec![];
    for row in raw.split_terminator('\0') {
        let mut fields = row.splitn(3, '\t');
        let added = count(fields.next())?;
        let removed = count(fields.next())?;
        let file = fields.next().filter(|s| !s.is_empty()).ok_or(invalid)?;
        rows.push((file.to_owned(), added, removed));
    }
    Ok(rows)
}

pub fn diff(path: &str, mode: &str, a: &str, b: &str, file: &str) -> Result<String, String> {
    repo(path)?;
    if !file.is_empty() {
        check_file(file)?;
    }
    let mut args = vec![
        "diff",
        "--no-color",
        "--no-ext-diff",
        "--no-textconv",
        "--no-renames",
        "--src-prefix=a/",
        "--dst-prefix=b/",
    ];
    let parents;
    match mode {
        "pair" => {
            oid(a)?;
            oid(b)?;
            args.extend([a, b]);
        }
        "commit" => {
            oid(a)?;
            parents = run(path, &["rev-list", "--parents", "-n1", a])?;
            if let Some(parent) = parents.split_whitespace().nth(1) {
                args.extend([parent, a]);
            } else {
                args[0] = "diff-tree";
                args.extend(["--root", "--no-commit-id", "-p", "-r", a]);
            }
        }
        "head" => args.push("HEAD"),
        "staged" => args.push("--cached"),
        "worktree" => (),
        "untracked" => {
            check_file(file)?;
            let info = Path::new(path)
                .join(file)
                .symlink_metadata()
                .map_err(|e| e.to_string())?;
            if !info.file_type().is_file()
                || run(
                    path,
                    &[
                        "ls-files",
                        "--others",
                        "--exclude-standard",
                        "-z",
                        "--",
                        file,
                    ],
                )? != format!("{file}\0")
            {
                return Err(text(client::REGULAR_FILE).into());
            }
            args.extend(["--no-index", "--", "/dev/null", file]);
            return output(path, &args, true);
        }
        _ => return Err(text(client::DIFF_MODE).into()),
    }
    args.push("--");
    if !file.is_empty() {
        args.push(file);
    }
    run(path, &args)
}
pub fn init(path: &str, branch: &str) -> Result<(), String> {
    let p = Path::new(path);
    if !p.is_dir() || p.join(".git").symlink_metadata().is_ok() || bare(p) {
        return Err(text(client::INIT_FOLDER).into());
    }
    if branch.starts_with('-')
        || run(path, &["check-ref-format", "--branch", branch])?.trim_end() != branch
    {
        return Err(text(client::BRANCH).into());
    }
    run(path, &["init", "--initial-branch", branch, "--", "."]).map(drop)
}
pub fn stage(path: &str, file: &str, staged: bool) -> Result<(), String> {
    update_index(path, &[file], staged, true)
}

pub fn stage_files(path: &str, files: &[String], staged: bool) -> Result<(), String> {
    let paths: Vec<_> = files.iter().map(String::as_str).collect();
    update_index(path, &paths, staged, false)
}

fn update_index(
    path: &str,
    files: &[&str],
    staged: bool,
    allow_resolution: bool,
) -> Result<(), String> {
    if files.is_empty() {
        return Ok(());
    }
    for file in files {
        check_file(file)?;
    }
    repo(path)?;
    let head = !staged && run(path, &["rev-parse", "--verify", "HEAD"]).is_ok();
    // ls-files accepts pathspecs only as arguments. Bound read-only probes for
    // Windows, then write the index once using a NUL-delimited list on stdin.
    let mut remaining = files;
    while !remaining.is_empty() {
        let mut bytes = 0;
        let count = remaining
            .iter()
            .take_while(|file| {
                bytes += file.len() + 3;
                bytes <= 12000
            })
            .count()
            .max(1);
        let (chunk, tail) = remaining.split_at(count);
        check_index_paths(path, chunk, staged, head, allow_resolution)?;
        remaining = tail;
    }
    let mut args = if staged {
        vec!["add"]
    } else if head {
        vec!["reset", "-q", "HEAD"]
    } else {
        vec!["rm", "-q", "--cached"]
    };
    if let [file] = files {
        args.extend(["--", *file]);
        return run(path, &args).map(drop);
    }
    args.extend(["--pathspec-from-file=-", "--pathspec-file-nul"]);
    let mut input = files.join("\0");
    input.push('\0');
    execute(path, &args, false, Some(&input), None).map(drop)
}

fn check_index_paths(
    path: &str,
    files: &[&str],
    staged: bool,
    head: bool,
    allow_resolution: bool,
) -> Result<(), String> {
    use std::collections::HashSet;
    let selected: HashSet<_> = files.iter().copied().collect();
    let mut gitlinks = HashSet::new();
    let mut args = vec![
        "ls-files",
        if staged { "--stage" } else { "--cached" },
        "-z",
    ];
    if head {
        args.push("--with-tree=HEAD");
    }
    args.push("--");
    args.extend_from_slice(files);
    let tracked = run(path, &args)?;
    for entry in tracked.split_terminator('\0') {
        let name = if staged {
            let (meta, name) = entry.split_once('\t').ok_or(text(client::INDEX))?;
            if !meta.ends_with(" 0") {
                if !allow_resolution || name != files[0] {
                    return Err(text(client::CONFLICT_STAGE).into());
                }
                crate::workflow::check_resolution(path, name)?;
            }
            if meta.starts_with("160000 ") {
                gitlinks.insert(name);
            }
            name
        } else {
            entry
        };
        // A literal pathspec still matches a directory recursively.
        if !selected.contains(name) {
            return Err(text(client::MULTIPLE_FILES).into());
        }
    }
    if staged {
        for &file in files {
            if !gitlinks.contains(file)
                && Path::new(path)
                    .join(file)
                    .symlink_metadata()
                    .is_ok_and(|m| m.is_dir())
            {
                return Err(text(client::DIRECTORY).into());
            }
        }
    } else {
        let mut conflicts = vec!["ls-files", "-u", "-z", "--"];
        conflicts.extend_from_slice(files);
        if !run(path, &conflicts)?.is_empty() {
            return Err(text(client::CONFLICT_STAGE).into());
        }
    }
    Ok(())
}
pub fn commit(path: &str, message: &str) -> Result<(), String> {
    repo(path)?;
    if message.trim().is_empty() {
        return Err(text(client::COMMIT_MESSAGE).into());
    }
    run(path, &["commit", "-m", message]).map(drop)
}

pub fn locate(path: &str) -> Result<(String, String), String> {
    let p = std::path::absolute(path).map_err(|e| e.to_string())?;
    if !p.exists() {
        return Err(text(client::PATH_NOT_FOUND).into());
    }
    let file = p.is_file();
    let start = if file {
        p.parent().ok_or(text(client::FOLDER_MISSING))?
    } else {
        p.as_path()
    };
    for dir in start.ancestors() {
        if dir.join(".git").exists() || bare(dir) {
            let rel = if file {
                p.strip_prefix(dir)
                    .map_err(|e| e.to_string())?
                    .components()
                    .map(|c| c.as_os_str().to_str().ok_or(text(client::PATH_UTF8)))
                    .collect::<Result<Vec<_>, _>>()?
                    .join("/")
            } else {
                String::new()
            };
            return Ok((dir.to_str().ok_or(text(client::PATH_UTF8))?.into(), rel));
        }
    }
    Err(text(client::REPO_MISSING).into())
}

/// Only apply bytes regenerated by Git for the selected file. A stale UI must refresh.
pub fn hunk(path: &str, file: &str, staged: bool, patch: &str, index: usize) -> Result<(), String> {
    check_file(file)?;
    let mode = if staged { "worktree" } else { "staged" };
    let raw = diff(path, mode, "", "", file)?;
    if raw != patch {
        return Err(text(client::PATCH_CHANGED).into());
    }
    let mut offsets = raw
        .match_indices("\n@@ -")
        .map(|(i, _)| i + 1)
        .collect::<Vec<_>>();
    let start = *offsets.get(index).ok_or(text(client::HUNK_MISSING))?;
    let header = &raw[..offsets[0]];
    if raw.contains('\u{fffd}')
        || raw.contains("\ndiff --")
        || !header.starts_with("diff --git ")
        || !header.contains("\n--- a/")
        || !header.contains("\n+++ b/")
        || header.contains("\nold mode ")
        || header.contains(" 160000\n")
    {
        return Err(text(client::WHOLE_FILE).into());
    }
    offsets.push(raw.len());
    let part = format!("{header}{}", &raw[start..offsets[index + 1]]);
    let mut args = vec!["apply", "--cached", "--whitespace=nowarn"];
    if !staged {
        args.push("--reverse");
    }
    execute(path, &args, false, Some(&part), None).map(drop)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn numstat_preserves_literal_paths() {
        let rows = parse_stats("12\t3\tветка\tфайл\n.txt\0-\t-\tbin\0").unwrap();
        assert_eq!(
            rows,
            vec![("ветка\tфайл\n.txt".into(), 12, 3), ("bin".into(), 0, 0)]
        );
        assert!(parse_stats("0\t0\t\0").is_err());
        assert!(parse_stats("0\tbad\tfile\0").is_err());
    }

    #[test]
    fn stats_match_staged_rename_and_worktree() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let path = root.to_str().unwrap();
        init(path, "main").unwrap();
        std::fs::write(root.join("old.txt"), "one\ntwo\n").unwrap();
        run(path, &["add", "old.txt"]).unwrap();
        run(
            path,
            &[
                "-c",
                "user.name=Tests",
                "-c",
                "user.email=test@example.org",
                "-c",
                "commit.gpgsign=false",
                "commit",
                "-m",
                "Основа",
            ],
        )
        .unwrap();
        run(path, &["mv", "old.txt", "новый файл.txt"]).unwrap();
        std::fs::write(root.join("новый файл.txt"), "one\ntwo\nthree\n").unwrap();
        let staged = working_stats(path, true).unwrap();
        assert_eq!(staged.len(), 2);
        assert!(staged.contains(&("old.txt".into(), 0, 2)));
        assert!(staged.contains(&("новый файл.txt".into(), 2, 0)));
        assert_eq!(
            working_stats(path, false).unwrap(),
            vec![("новый файл.txt".into(), 1, 0)]
        );
    }
}
