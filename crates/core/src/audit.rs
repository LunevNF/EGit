//! On-demand audit, isolated from the catalog cache and all write operations.
#[path = "audit/clones.rs"]
mod clones;
#[path = "audit/files.rs"]
mod files;
#[path = "audit/runner.rs"]
mod runner;
use crate::{
    audit_model::*,
    catalog::{self, Exclusions},
};
use runner::Query;
use std::{
    collections::{BTreeMap, BTreeSet, HashSet},
    fs,
    io::{ErrorKind, Read},
    path::{Path, PathBuf},
    sync::atomic::{AtomicBool, Ordering},
    time::{Duration, Instant},
};

fn relative(root: &Path, path: &Path) -> String {
    let relative = path
        .strip_prefix(root)
        .expect("audit stays inside the selected root");
    if relative.as_os_str().is_empty() {
        ".".into()
    } else {
        relative
            .to_string_lossy()
            .replace(std::path::MAIN_SEPARATOR, "/")
    }
}

fn finding(report: &mut Report, code: Code, path: String, count: usize) {
    if count > 0 {
        report.findings.push(Finding { code, path, count });
    }
}

fn skip(report: &mut Report, root: &Path, path: &Path, code: Code) {
    report.skipped += 1;
    finding(report, code, relative(root, path), 1);
}

fn discover(
    root: &Path,
    cancel: &AtomicBool,
    progress: &impl Fn(usize),
    report: &mut Report,
) -> Vec<PathBuf> {
    let exclusions = Exclusions::load();
    let mut pending = vec![root.to_owned()];
    let mut repos = Vec::new();
    let mut last = Instant::now();
    while let Some(dir) = pending.pop() {
        if cancel.load(Ordering::Relaxed) {
            break;
        }
        report.scanned += 1;
        if report.scanned == 1 || last.elapsed() >= Duration::from_millis(100) {
            progress(report.scanned);
            last = Instant::now();
        }
        let Ok(entries) = fs::read_dir(&dir) else {
            skip(report, root, &dir, Code::Inaccessible);
            continue;
        };
        if super::bare(&dir) {
            skip(report, root, &dir, Code::Skipped);
            continue;
        }
        for entry in entries {
            if cancel.load(Ordering::Relaxed) {
                break;
            }
            let Ok(entry) = entry else {
                skip(report, root, &dir, Code::Inaccessible);
                continue;
            };
            let path = entry.path();
            let Ok(kind) = entry.file_type() else {
                skip(report, root, &path, Code::Inaccessible);
                continue;
            };
            let name = entry.file_name();
            if name == ".git" || cfg!(windows) && name.eq_ignore_ascii_case(".git") {
                match entry.metadata() {
                    Ok(m) if catalog::linked(&m) => skip(report, root, &path, Code::Skipped),
                    Ok(m) if m.is_file() || m.is_dir() => repos.push(dir.clone()),
                    _ => skip(report, root, &path, Code::Inaccessible),
                }
                continue;
            }
            if kind.is_symlink() {
                skip(report, root, &path, Code::Skipped);
                continue;
            }
            if !kind.is_dir() {
                continue;
            }
            let Ok(meta) = entry.metadata() else {
                skip(report, root, &path, Code::Inaccessible);
                continue;
            };
            if catalog::linked(&meta)
                || (!exclusions.show
                    && exclusions.excluded(&root.to_string_lossy(), &path.to_string_lossy()))
            {
                skip(report, root, &path, Code::Skipped);
            } else {
                pending.push(path);
            }
        }
    }
    repos.sort();
    repos
}

pub(crate) fn scan(
    root: &Path,
    cancel: &AtomicBool,
    progress: impl Fn(usize),
) -> Result<Report, String> {
    let root = catalog::folder_parent(root.to_str().ok_or("path")?)?;
    let mut report = Report::default();
    let paths = discover(&root, cancel, &progress, &mut report);
    progress(report.scanned);
    if cancel.load(Ordering::Relaxed) {
        return Ok(report);
    }
    if paths.first() != Some(&root) {
        report.repos.push(Repo {
            path: ".".into(),
            kind: Kind::Folder,
            ..Repo::default()
        });
    }
    let executable = super::installation::selected();
    let mut index = Index::default();
    for (i, path) in paths.iter().enumerate() {
        if cancel.load(Ordering::Relaxed) {
            break;
        }
        let mut repo = Repo {
            path: relative(&root, path),
            kind: if path == &root {
                Kind::Root
            } else if index.links.contains(path) {
                Kind::Submodule
            } else {
                Kind::Nested
            },
            ..Repo::default()
        };
        // PathBuf ordering keeps all descendants contiguous and parents first.
        let rest = &paths[i + 1..];
        let children = &rest[..rest.partition_point(|p| p.starts_with(path))];
        let result = executable
            .as_ref()
            .map_err(|_| ())
            .and_then(|(executable, _)| {
                let query = Query {
                    dir: path,
                    executable,
                    cancel,
                };
                inspect(&query, &root, &mut repo, &mut report, &mut index, children)
            });
        if result.is_err() {
            finding(&mut report, Code::GitError, repo.path.clone(), 1);
        }
        report.repos.push(repo);
        progress(report.scanned);
    }
    if let Ok((exe, _)) = executable {
        if !cancel.load(Ordering::Relaxed) {
            clones::compare(&paths, &exe, cancel, &mut report);
        }
    }
    Ok(report)
}

// Compare exact tracked paths, never file counts or nested directory names.
// A gitlink records another commit and is not a second tracked copy of its files.
#[derive(Default)]
struct Index {
    links: HashSet<PathBuf>,
    tracked: HashSet<PathBuf>,
}

fn inspect(
    q: &Query<'_>,
    root: &Path,
    repo: &mut Repo,
    report: &mut Report,
    index: &mut Index,
    children: &[PathBuf],
) -> Result<(), ()> {
    let raw = q.run(&[
        "rev-parse",
        "--show-toplevel",
        "--git-common-dir",
        "--git-dir",
        "--git-path",
        "info/exclude",
    ])?;
    let fields = std::str::from_utf8(&raw)
        .map_err(|_| ())?
        .lines()
        .collect::<Vec<_>>();
    let [top, common, git_dir, exclude] = fields.as_slice() else {
        return Err(());
    };
    if fs::canonicalize(top).map_err(|_| ())? != fs::canonicalize(q.dir).map_err(|_| ())? {
        return Err(());
    }
    if fs::canonicalize(q.dir.join(common)).map_err(|_| ())?
        != fs::canonicalize(q.dir.join(git_dir)).map_err(|_| ())?
    {
        repo.kind = Kind::Worktree;
    }
    check_exclude(&q.dir.join(exclude), repo, report);
    let args = settings(q, repo)?;
    let mut status = args
        .iter()
        .flat_map(|key| ["-c", key.as_str()])
        .collect::<Vec<_>>();
    status.extend([
        "status",
        "--porcelain=v2",
        "-z",
        "--branch",
        "--no-ahead-behind",
        "--untracked-files=all",
        "--ignore-submodules=dirty",
    ]);
    let mut incomplete = match q.run(&status) {
        Ok(bytes) => changes(&bytes, q, root, repo, report).is_err(),
        Err(()) => true,
    };
    if let Ok(bytes) = q.run(&[
        "ls-files",
        "--cached",
        "--ignored",
        "--exclude-standard",
        "-z",
    ]) {
        let count = bytes.iter().filter(|b| **b == 0).count();
        finding(report, Code::IgnoredTracked, repo.path.clone(), count);
    } else {
        incomplete = true;
    }
    if !children.is_empty() || !index.tracked.is_empty() {
        let files = q.run(&["ls-files", "--stage", "-z"])?;
        let mut overlap = 0;
        for entry in files.split(|b| *b == 0).filter(|v| !v.is_empty()) {
            if q.cancel.load(Ordering::Relaxed) {
                return Err(());
            }
            let tab = entry.iter().position(|v| *v == b'\t').ok_or(())?;
            if !entry[..tab].ends_with(b" 0") {
                continue;
            }
            let name = std::str::from_utf8(&entry[tab + 1..]).map_err(|_| ())?;
            let path = q.dir.join(name);
            if entry.starts_with(b"160000 ") {
                index.links.insert(path);
            } else {
                if index.tracked.contains(&path) {
                    overlap += 1;
                }
                // Keep only entries that a nested repository might also own.
                if !children.is_empty()
                    && path
                        .ancestors()
                        .skip(1)
                        .take_while(|dir| *dir != q.dir)
                        .any(|dir| {
                            children
                                .binary_search_by(|child| child.as_path().cmp(dir))
                                .is_ok()
                        })
                {
                    index.tracked.insert(path);
                }
            }
        }
        finding(report, Code::Overlap, repo.path.clone(), overlap);
    }
    if incomplete {
        Err(())
    } else {
        Ok(())
    }
}

fn check_exclude(path: &Path, repo: &Repo, report: &mut Report) {
    let location = if repo.path == "." {
        ".git/info/exclude".to_owned()
    } else {
        format!("{}/.git/info/exclude", repo.path)
    };
    match fs::symlink_metadata(path) {
        Err(err) if err.kind() == ErrorKind::NotFound => return,
        Ok(m) if !catalog::linked(&m) && m.is_file() => {
            let mut raw = Vec::new();
            if fs::File::open(path)
                .and_then(|f| f.take(1_048_577).read_to_end(&mut raw))
                .is_ok()
                && raw.len() <= 1_048_576
            {
                let count = raw
                    .split(|v| *v == b'\n')
                    .filter(|line| !line.starts_with(b"#") && !line.trim_ascii().is_empty())
                    .count();
                finding(report, Code::LocalExclude, location, count);
                return;
            }
        }
        _ => {}
    }
    finding(report, Code::Inaccessible, location, 1);
}

// Only names are requested, never remote URLs or filter commands. A configured
// clean filter can execute arbitrary programs even during a read-only status.
fn settings(q: &Query<'_>, repo: &mut Repo) -> Result<Vec<String>, ()> {
    let raw = q.run(&[
        "config",
        "--null",
        "--name-only",
        "--get-regexp",
        r"^(color\.ui|filter\..*\.(process|clean|smudge)|remote\..*\.(url|pushurl|fetch))$",
    ])?;
    let mut drivers = BTreeSet::new();
    let mut remotes = BTreeSet::new();
    for key in std::str::from_utf8(&raw)
        .map_err(|_| ())?
        .split_terminator('\0')
    {
        let Some((name, _)) = key.rsplit_once('.') else {
            continue;
        };
        if let Some(remote) = name.strip_prefix("remote.") {
            remotes.insert(remote.to_owned());
        }
        if let Some(driver) = name.strip_prefix("filter.") {
            if driver.is_empty() || driver.chars().any(|c| c.is_control() || c == '=') {
                return Err(());
            }
            drivers.insert(driver);
        }
    }
    repo.remotes = remotes.into_iter().collect();
    let mut overrides = Vec::new();
    for driver in drivers {
        for setting in ["process=", "clean=", "smudge=", "required=false"] {
            overrides.push(format!("filter.{driver}.{setting}"));
        }
    }
    Ok(overrides)
}

fn changes(
    raw: &[u8],
    q: &Query<'_>,
    root: &Path,
    repo: &mut Repo,
    report: &mut Report,
) -> Result<(), ()> {
    let mut records = raw.split(|b| *b == 0).filter(|v| !v.is_empty());
    let mut generated = BTreeMap::new();
    while let Some(row) = records.next() {
        if q.cancel.load(Ordering::Relaxed) {
            return Err(());
        }
        let row = String::from_utf8_lossy(row);
        if let Some(head) = row.strip_prefix("# branch.head ") {
            repo.branch = head.to_owned();
            continue;
        }
        if let Some(upstream) = row.strip_prefix("# branch.upstream ") {
            repo.upstream = upstream.to_owned();
            continue;
        }
        let fields = match row.as_bytes()[0] {
            b'#' => continue,
            b'?' => 2,
            b'1' => 9,
            b'2' => {
                records.next().ok_or(())?;
                10
            }
            b'u' => 11,
            _ => return Err(()),
        };
        let name = row.splitn(fields, ' ').nth(fields - 1).ok_or(())?;
        let folder = name.rsplit_once('/').map_or(".", |(dir, _)| dir);
        let (category, output) = files::classify(name);
        let counts = repo.folders.entry(folder.into()).or_default();
        let size = files::size(q.dir, name);
        for counter in [counts, report.categories.entry(category).or_default()] {
            counter.files += 1;
            counter.bytes += size.unwrap_or_default();
            counter.unavailable += usize::from(size.is_none());
            if fields == 2 {
                counter.untracked += 1;
            } else {
                let xy = &row.as_bytes()[2..4];
                counter.staged += usize::from(xy[0] != b'.');
                counter.unstaged += usize::from(xy[1] != b'.');
            }
        }
        if let Some(dir) = output {
            *generated.entry(q.dir.join(dir)).or_insert(0) += 1;
        }
    }
    for (path, count) in generated {
        finding(report, Code::Generated, relative(root, &path), count);
    }
    Ok(())
}

#[test]
fn porcelain_keeps_rename_destination_and_both_change_axes() {
    let cancel = AtomicBool::new(false);
    let root = Path::new("workspace");
    let query = Query {
        dir: root,
        executable: Path::new("git"),
        cancel: &cancel,
    };
    let mut repo = Repo::default();
    let mut report = Report::default();
    changes(
        b"2 RM N... 100644 100644 100644 a b R100 dir name/new file\0old file\0? dist/js/out.js\0? .work/notes\0",
        &query, root,&mut repo,&mut report,
    ).unwrap();
    let changed = repo.folders["dir name"];
    assert_eq!(
        (changed.staged, changed.unstaged, changed.untracked),
        (1, 1, 0)
    );
    assert_eq!(repo.folders["dist/js"].untracked, 1);
    assert_eq!(report.findings.len(), 1);
    assert_eq!(report.findings[0].path, "dist");
}
