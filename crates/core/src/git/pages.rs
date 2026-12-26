use super::{check_file, parse_commits, repo, run, Commit, LOG_FORMAT};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{fs, io::Write, path::PathBuf};

const SIZE: usize = 300;
const REFS: [&str; 3] = ["--exclude=refs/egit/undo/*", "--all", "--date-order"];

#[derive(Serialize, Debug)]
pub struct HistoryPage {
    pub version: String,
    pub total: usize,
    pub offset: usize,
    pub rows: Vec<Commit>,
}

#[derive(Serialize, Deserialize)]
struct Block {
    version: String,
    data: String,
    lanes: Vec<String>,
}

struct Snapshot<'a> {
    path: &'a str,
    file: &'a str,
    version: String,
    dir: Option<PathBuf>,
}

fn hex(bytes: &[u8]) -> String {
    use std::fmt::Write;
    bytes
        .iter()
        .fold(String::with_capacity(bytes.len() * 2), |mut s, b| {
            let _ = write!(s, "{b:02x}");
            s
        })
}
fn signature(path: &str) -> Result<String, String> {
    let mut sha = Sha256::new();
    sha.update(run(
        path,
        &["for-each-ref", "--format=%(objectname) %(refname) %(HEAD)"],
    )?);
    sha.update(run(path, &["rev-parse", "--revs-only", "HEAD"])?);
    let shallow = run(path, &["rev-parse", "--git-path", "shallow"])?;
    if let Ok(bytes) = fs::read(std::path::Path::new(path).join(shallow.trim_end())) {
        sha.update(bytes);
    }
    Ok(hex(&sha.finalize()))
}

impl<'a> Snapshot<'a> {
    fn new(path: &'a str, file: &'a str) -> Result<Self, String> {
        repo(path)?;
        if !file.is_empty() {
            check_file(file)?;
        }
        let key = hex(&Sha256::digest(format!(
            "{}\0{}",
            std::path::absolute(path)
                .map_err(|e| e.to_string())?
                .display(),
            file
        )));
        let dir = crate::shell::directory().map(|d| d.join("history-v1").join(key));
        Ok(Self {
            path,
            file,
            version: signature(path)?,
            dir,
        })
    }
    fn read(&self, key: &str) -> Option<Block> {
        let file = self.dir.as_ref()?.join(key);
        if fs::metadata(&file).ok()?.len() > 64 * 1024 * 1024 {
            return None;
        }
        let entry: Block = serde_json::from_slice(&fs::read(file).ok()?).ok()?;
        (entry.version == self.version).then_some(entry)
    }
    fn save(&self, key: &str, data: &str, lanes: &[String]) {
        let Some(dir) = &self.dir else { return };
        if fs::create_dir_all(dir).is_err() {
            return;
        }
        let Ok(mut temp) = tempfile::NamedTempFile::new_in(dir) else {
            return;
        };
        let block = Block {
            version: self.version.clone(),
            data: data.to_owned(),
            lanes: lanes.to_vec(),
        };
        if serde_json::to_writer(&mut temp, &block).is_ok() && temp.flush().is_ok() {
            let _ = temp.persist(dir.join(key));
        }
    }
    fn command<'b>(&'b self, mut args: Vec<&'b str>) -> Result<String, String> {
        args.extend(REFS);
        args.push("--");
        if !self.file.is_empty() {
            args.push(self.file);
        }
        run(self.path, &args)
    }
    fn total(&self) -> Result<usize, String> {
        if let Some(n) = self.read("count").and_then(|b| b.data.trim().parse().ok()) {
            return Ok(n);
        }
        let raw = self.command(vec!["rev-list", "--count"])?;
        let n = raw
            .trim()
            .parse()
            .map_err(|e: std::num::ParseIntError| e.to_string())?;
        self.save("count", &raw, &[]);
        Ok(n)
    }
    fn rows(&self, offset: usize, end: usize) -> Result<Vec<Commit>, String> {
        let mut start = offset;
        let mut lanes = vec![];
        // Recreate the frontier if the previous page was evicted or storage is disabled.
        while start > 0 && self.file.is_empty() {
            start -= SIZE;
            if let Some(block) = self.read(&start.to_string()) {
                lanes = block.lanes;
                start += SIZE;
                break;
            }
        }
        let mut result = vec![];
        while start < end {
            if let Some(block) = self.read(&start.to_string()) {
                let rows = parse_commits(&block.data, self.file, &mut lanes);
                if rows.len() == SIZE.min(end - start) {
                    if start >= offset {
                        result.extend(rows);
                    }
                    start += SIZE;
                    continue;
                }
            }
            let take = (end - start).min(SIZE * 10);
            let log = self.command(vec![
                "log",
                "-z",
                LOG_FORMAT,
                &format!("--skip={start}"),
                &format!("--max-count={take}"),
            ])?;
            let mut cursor = 0;
            for (i, c) in log.match_indices('\0').enumerate() {
                if (i + 1) % (7 * SIZE) != 0 && c.0 + 1 != log.len() {
                    continue;
                }
                let raw = &log[cursor..=c.0];
                let rows = parse_commits(raw, self.file, &mut lanes);
                if rows.is_empty() {
                    break;
                }
                self.save(&start.to_string(), raw, &lanes);
                if start >= offset {
                    result.extend(rows);
                }
                start += SIZE;
                cursor = c.0 + 1;
            }
            if cursor == 0 {
                break;
            }
        }
        Ok(result)
    }
}

pub fn history_page(
    path: &str,
    file: &str,
    offset: usize,
    version: &str,
    bulk: bool,
) -> Result<HistoryPage, String> {
    for _ in 0..2 {
        let snapshot = Snapshot::new(path, file)?;
        let total = snapshot.total()?;
        let offset =
            if version == snapshot.version && offset <= total && offset.is_multiple_of(SIZE) {
                offset
            } else {
                0
            };
        let end = total.min(offset.saturating_add(if bulk { SIZE * 10 } else { SIZE }));
        let rows = snapshot.rows(offset, end)?;
        if signature(path)? == snapshot.version && rows.len() == end - offset {
            return Ok(HistoryPage {
                version: snapshot.version,
                total,
                offset,
                rows,
            });
        }
    }
    Err(crate::i18n::text(crate::i18n::client::HISTORY_CHANGED).into())
}

pub(super) fn all(path: &str, file: &str) -> Result<Vec<Commit>, String> {
    let snapshot = Snapshot::new(path, file)?;
    snapshot.rows(0, snapshot.total()?)
}

pub(crate) fn history_paths(path: &str) -> Result<String, String> {
    let snap = Snapshot::new(path, "")?;
    let total = snap.total()?;
    let mut result = String::new();
    let mut start = 0;
    let mut batch = SIZE * 10;
    while start < total {
        let key = format!("paths-{batch}-{start}");
        if let Some(block) = snap.read(&key) {
            result.push_str(&block.data);
            start += batch;
            continue;
        }
        let raw = match snap.command(vec![
            "log",
            "--pretty=%H",
            "--name-only",
            &format!("--skip={start}"),
            &format!("--max-count={batch}"),
        ]) {
            Err(error)
                if batch > 1 && error == crate::i18n::text(crate::i18n::client::OUTPUT_LIMIT) =>
            {
                batch = (batch / 2).max(1);
                continue;
            }
            output => output?,
        };
        if signature(path)? != snap.version {
            return Err(crate::i18n::text(crate::i18n::client::HISTORY_CHANGED).into());
        }
        result.push_str(&raw);
        snap.save(&key, &raw, &[]);
        start += batch;
    }
    Ok(result)
}

#[test]
fn disk_cache_ignores_corruption_and_old_versions() {
    let dir = tempfile::tempdir().unwrap();
    let mut snap = Snapshot {
        path: "",
        file: "",
        version: "first".into(),
        dir: Some(dir.path().into()),
    };
    snap.save("count", "625", &[]);
    assert_eq!(snap.total().unwrap(), 625);
    snap.version = "second".into();
    assert!(snap.read("count").is_none());
    fs::write(dir.path().join("count"), b"{").unwrap();
    assert!(snap.read("count").is_none());
    snap.save("count", "626", &[]);
    assert_eq!(snap.total().unwrap(), 626);
}
