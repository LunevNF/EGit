//! Parse Git unified patches once. Keep the original text for stale-hunk validation.
#[derive(Default)]
pub struct Delta {
    pub name: String,
    pub old_name: String,
    pub code: char,
    pub added: usize,
    pub removed: usize,
}
#[derive(Default)]
pub struct PatchData {
    pub raw: String,
    pub hunks: Vec<usize>,
    pub lines: Vec<String>,
    pub offsets: Vec<usize>,
    pub left: usize,
    pub numbers: Vec<(Option<usize>, Option<usize>)>,
    pub files: Vec<Delta>,
}

fn range(s: &str) -> Option<usize> {
    s.get(1..)?.split(',').next()?.parse().ok()
}

// Git C-quotes bytes, not Unicode code points. Never post to a lossy path.
fn decode_path(raw: &str) -> Option<String> {
    if !raw.starts_with('"') {
        return Some(raw.to_owned());
    }
    let mut bytes = raw.strip_prefix('"')?.strip_suffix('"')?.bytes();
    let mut out = Vec::new();
    while let Some(c) = bytes.next() {
        if c != b'\\' {
            out.push(c);
            continue;
        }
        out.push(match bytes.next()? {
            c @ (b'\\' | b'"') => c,
            b'a' => 7,
            b'b' => 8,
            b't' => 9,
            b'n' => 10,
            b'v' => 11,
            b'f' => 12,
            b'r' => 13,
            a @ b'0'..=b'3' => {
                let [b @ b'0'..=b'7', c @ b'0'..=b'7'] = [bytes.next()?, bytes.next()?] else {
                    return None;
                };
                (a - b'0') * 64 + (b - b'0') * 8 + (c - b'0')
            }
            _ => return None,
        });
    }
    String::from_utf8(out).ok()
}

fn prefixed_path(raw: &str, prefix: &str) -> String {
    decode_path(raw.trim_end_matches('\t'))
        .and_then(|path| path.strip_prefix(prefix).map(str::to_owned))
        .unwrap_or_default()
}

impl PatchData {
    pub fn parse(text: String, editable: bool, working_file: Option<&str>) -> Self {
        let mut p = Self::default();
        let mut counts = None;
        let mut header = Vec::new();
        for line in text.lines() {
            if line.starts_with("diff --") {
                if !header.is_empty() {
                    p.flush(&mut header);
                }
                let pair = line.strip_prefix("diff --git ").and_then(|paths| {
                    // A binary or mode-only delta has no ---/+++ pair. Git leaves
                    // spaces unquoted, including a literal " b/" in the path.
                    if let Some((a, b)) = paths.split_at_checked(paths.len() / 2) {
                        if let Some(name) = a.strip_prefix("a/") {
                            if b.strip_prefix(" b/") == Some(name) {
                                return Some((name.to_owned(), name.to_owned()));
                            }
                        }
                    }
                    let at = paths.find(" \"b/").or_else(|| paths.rfind(" b/"))?;
                    Some((
                        prefixed_path(&paths[..at], "a/"),
                        prefixed_path(&paths[at + 1..], "b/"),
                    ))
                });
                let (old_name, name) = pair.unwrap_or_default();
                p.files.push(Delta {
                    name: working_file.map_or(name, str::to_owned),
                    old_name,
                    code: 'M',
                    ..Default::default()
                });
                p.offsets.push(p.lines.len());
                counts = None;
            }
            if line.starts_with("@@ ") {
                header.clear();
                let mut parts = line.split_whitespace().skip(1);
                counts = parts
                    .next()
                    .and_then(range)
                    .zip(parts.next().and_then(range));
                if editable {
                    p.hunks.push(p.lines.len());
                }
                p.push(line, (None, None));
            } else if let Some((old, new)) = &mut counts {
                let mut numbers = (None, None);
                match line.as_bytes().first() {
                    Some(b'+') => {
                        if let Some(d) = p.files.last_mut() {
                            d.added += 1;
                        }
                        numbers.1 = Some(*new);
                        *new += 1;
                    }
                    Some(b'-') => {
                        if let Some(d) = p.files.last_mut() {
                            d.removed += 1;
                        }
                        numbers.0 = Some(*old);
                        *old += 1;
                    }
                    Some(b' ') => {
                        numbers = (Some(*old), Some(*new));
                        *old += 1;
                        *new += 1;
                    }
                    _ => {}
                }
                p.push(line, numbers);
            } else {
                if let Some(d) = p.files.last_mut() {
                    if let Some(path) = line.strip_prefix("--- ").filter(|s| *s != "/dev/null") {
                        d.old_name = prefixed_path(path, "a/");
                    }
                    if let Some(path) = line.strip_prefix("+++ ").filter(|s| *s != "/dev/null") {
                        d.name = prefixed_path(path, "b/");
                    }
                    if let Some(path) = line.strip_prefix("rename from ") {
                        d.old_name = decode_path(path).unwrap_or_default();
                        d.code = 'R';
                    }
                    if let Some(path) = line.strip_prefix("rename to ") {
                        d.name = decode_path(path).unwrap_or_default();
                        d.code = 'R';
                    }
                    if let Some(path) = line.strip_prefix("copy from ") {
                        d.old_name = decode_path(path).unwrap_or_default();
                        d.code = 'C';
                    }
                    if let Some(path) = line.strip_prefix("copy to ") {
                        d.name = decode_path(path).unwrap_or_default();
                        d.code = 'C';
                    }
                    if line.starts_with("new file ") {
                        d.code = 'A';
                    }
                    if line.starts_with("deleted file ") {
                        d.code = 'D';
                    }
                }
                header.push(line);
            }
        }
        p.flush(&mut header);
        if editable {
            p.raw = text;
        }
        p
    }
    fn push(&mut self, line: &str, numbers: (Option<usize>, Option<usize>)) {
        self.lines.push(line.replace('\t', "    "));
        self.numbers.push(numbers);
    }
    fn flush(&mut self, header: &mut Vec<&str>) {
        for line in header.drain(..) {
            self.push(line, (None, None));
        }
    }
    pub fn end(&self, index: usize) -> usize {
        self.offsets
            .get(index + 1)
            .copied()
            .unwrap_or(self.lines.len())
    }
}

#[test]
fn shared_patch_parity() {
    use crate::commands::session::Session;
    use serde_json::{json, Value};

    let samples: Vec<Value> =
        serde_json::from_str(include_str!("../fixtures/patches.json")).unwrap();
    let mut raw = String::new();
    for sample in &samples {
        for line in sample["patch"].as_array().unwrap() {
            raw.push_str(line.as_str().unwrap());
            raw.push('\n');
        }
    }
    let parsed = PatchData::parse(raw.clone(), true, None);
    assert_eq!(parsed.raw, raw);
    assert_eq!(parsed.files.len(), samples.len());
    let mut session = Session::parse(&json!({"patch":raw}).to_string(), true).unwrap();
    for (i, sample) in samples.iter().enumerate() {
        let file = &parsed.files[i];
        assert_eq!(sample["path"], file.name);
        assert_eq!(sample["oldPath"], file.old_name);
        assert_eq!(sample["added"], file.added);
        assert_eq!(sample["removed"], file.removed);
        let mut rows = Vec::new();
        let mut block = 0;
        for row in parsed.offsets[i]..parsed.end(i) {
            if parsed.hunks.contains(&row) {
                block += 1;
            }
            session.select(row);
            if let Ok(request) = session.request() {
                let target: Value = serde_json::from_str(&request).unwrap();
                assert_eq!(target["path"], sample["path"]);
                assert_eq!(target["oldPath"], sample["oldPath"]);
                rows.push(json!([
                    block,
                    target["side"],
                    target["line"],
                    target["oldLine"]
                ]));
            }
        }
        assert_eq!(sample["rows"], json!(rows), "{}", file.name);
        assert_eq!(
            block,
            sample["rows"]
                .as_array()
                .unwrap()
                .last()
                .map_or(0, |row| row[0].as_u64().unwrap())
        );
    }
}
