use super::{run, Duration, Instant};
use serde::Serialize;

#[derive(Serialize)]
pub struct BranchRef {
    pub name: String,
    pub hash: String,
    pub remote: bool,
    pub upstream: Option<String>,
    pub ahead: usize,
    pub behind: usize,
    pub gone: bool,
}

pub(super) fn counts(track: &str) -> (usize, usize) {
    let count = |prefix| {
        track
            .split(", ")
            .find_map(|v| v.strip_prefix(prefix)?.parse().ok())
            .unwrap_or_default()
    };
    (count("ahead "), count("behind "))
}

pub fn branch_refs(path: &str) -> Result<Vec<BranchRef>, String> {
    let output=run(path,&["for-each-ref",
        "--format=%(refname)%00%(symref)%00%(objectname)%00%(upstream)%00%(upstream:track,nobracket)",
        "refs/heads","refs/remotes"],Instant::now()+Duration::from_secs(10),false)?;
    Ok(output
        .split(|&v| v == b'\n')
        .filter_map(|line| {
            let mut fields = std::str::from_utf8(line).ok()?.trim_end().split('\0');
            let name = fields.next()?;
            if !fields.next()?.is_empty() {
                return None;
            }
            let remote = name.starts_with("refs/remotes/");
            let name = name.strip_prefix(if remote {
                "refs/remotes/"
            } else {
                "refs/heads/"
            })?;
            let hash = fields.next()?;
            let upstream = fields
                .next()?
                .strip_prefix("refs/remotes/")
                .map(String::from);
            let track = fields.next()?;
            let (ahead, behind) = counts(track);
            Some(BranchRef {
                name: name.into(),
                hash: hash.into(),
                remote,
                upstream,
                ahead,
                behind,
                gone: track == "gone",
            })
        })
        .collect())
}
