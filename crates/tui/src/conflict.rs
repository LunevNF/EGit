use crate::i18n::Label as L;
use crossterm::event::{KeyCode, KeyEvent, KeyModifiers};
use serde_json::{json, Value};
use std::ops::Range;

pub struct Editor {
    pub file: String,
    pub original: String,
    pub sources: [String; 3],
    pub content: Vec<char>,
    pub cursor: usize,
    pub confirm: Option<bool>,
    marker_size: usize,
    undo: Option<(Vec<char>, usize)>,
}
pub enum Decision {
    Stay,
    Save,
    Close,
}

struct Block {
    all: Range<usize>,
    ours: Range<usize>,
    theirs: Range<usize>,
}

// Keep byte slices including their original line endings. Never resolve a
// partially edited or nested block by guessing where its boundaries were.
fn blocks(text: &str, marker_size: usize) -> Vec<Block> {
    let mut result = Vec::new();
    let mut current = None;
    let mut offset = 0;
    for raw in text.split_inclusive('\n') {
        let start = offset;
        offset += raw.len();
        let line = raw.trim_end_matches(['\r', '\n']);
        let Some(marker @ (b'<' | b'|' | b'=' | b'>')) = line.bytes().next() else {
            continue;
        };
        let width = line.bytes().take_while(|&b| b == marker).count();
        if width != marker_size || !(line.len() == width || line[width..].starts_with(' ')) {
            continue;
        }
        if marker == b'<' {
            if current.is_some() {
                return Vec::new();
            }
            current = Some((start, offset, None, None));
            continue;
        }
        let Some((first, ours, base, theirs)) = current.as_mut() else {
            continue;
        };
        match marker {
            b'|' if base.is_none() && theirs.is_none() => *base = Some(start),
            b'=' if theirs.is_none() && line.len() == width => *theirs = Some((start, offset)),
            b'>' if theirs.is_some() => {
                let (separator, incoming) = theirs.unwrap();
                result.push(Block {
                    all: *first..offset,
                    ours: *ours..base.unwrap_or(separator),
                    theirs: incoming..start,
                });
                current = None;
            }
            _ => return Vec::new(),
        }
    }
    result
}

impl Editor {
    pub fn new(file: &str, raw: &str) -> Result<Self, String> {
        let doc: Value = serde_json::from_str(raw).map_err(|e| e.to_string())?;
        let field = |key: &str| {
            doc[key]
                .as_str()
                .map(str::to_owned)
                .ok_or_else(|| format!("{}: {key}", L::NoField))
        };
        let original = field("result")?;
        let content: Vec<_> = original.chars().collect();
        let marker_size = doc["markerSize"]
            .as_u64()
            .and_then(|n| usize::try_from(n).ok())
            .filter(|&n| n > 0)
            .unwrap_or(7);
        let cursor = blocks(&original, marker_size)
            .first()
            .map_or(0, |b| original[..b.all.start].chars().count());
        Ok(Self {
            file: file.into(),
            sources: [field("base")?, field("ours")?, field("theirs")?],
            content,
            original,
            cursor,
            confirm: None,
            marker_size,
            undo: None,
        })
    }
    pub fn request(&self) -> String {
        json!({"file":self.file,"original":self.original,"result":self.text()}).to_string()
    }
    pub fn text(&self) -> String {
        self.content.iter().collect()
    }
    fn replace(&mut self, value: Vec<char>, cursor: usize) {
        let previous = std::mem::replace(&mut self.content, value);
        self.undo = Some((previous, self.cursor));
        self.cursor = cursor;
    }
    fn block(&mut self, key: u8) {
        let mut text = self.text();
        let pos = self.content[..self.cursor]
            .iter()
            .map(|c| c.len_utf8())
            .sum::<usize>();
        let list = blocks(&text, self.marker_size);
        if key == 9 {
            if let Some(next) = list
                .iter()
                .find(|b| b.all.start > pos)
                .or_else(|| list.first())
            {
                self.cursor = text[..next.all.start].chars().count();
            }
            return;
        }
        let Some(block) = list.iter().find(|b| b.all.contains(&pos)) else {
            return;
        };
        let mut selected = String::new();
        if key != 7 {
            selected.push_str(&text[block.ours.clone()]);
        }
        if key != 6 {
            selected.push_str(&text[block.theirs.clone()]);
        }
        text.replace_range(block.all.clone(), &selected);
        let next = blocks(&text, self.marker_size);
        let cursor = next
            .iter()
            .find(|b| b.all.start >= block.all.start)
            .or_else(|| next.first())
            .map_or(block.all.start, |b| b.all.start);
        self.replace(text.chars().collect(), text[..cursor].chars().count());
    }
    pub fn paste(&mut self, value: &str) {
        if self.confirm.is_some() {
            return;
        }
        let inserted: Vec<_> = value
            .chars()
            .filter(|c| !c.is_control() || matches!(c, '\n' | '\t' | '\r'))
            .collect();
        let len = inserted.len();
        self.content.splice(self.cursor..self.cursor, inserted);
        self.cursor += len;
    }
    fn start(&self, pos: usize) -> usize {
        self.content[..pos]
            .iter()
            .rposition(|c| *c == '\n')
            .map_or(0, |p| p + 1)
    }
    fn end(&self, pos: usize) -> usize {
        let end = self.content[pos..]
            .iter()
            .position(|c| *c == '\n')
            .map_or(self.content.len(), |i| i + pos);
        if end > pos && self.content[end - 1] == '\r' {
            end - 1
        } else {
            end
        }
    }
    fn move_row(&mut self, down: bool) {
        let start = self.start(self.cursor);
        let col = self.cursor - start;
        let next = if down {
            let Some(i) = self.content[self.cursor..].iter().position(|c| *c == '\n') else {
                return;
            };
            self.cursor + i + 1
        } else if start > 0 {
            self.start(start - 1)
        } else {
            return;
        };
        self.cursor = self.end(next).min(next + col);
    }
    pub fn key(&mut self, key: KeyEvent) -> Decision {
        use KeyCode::*;
        if let Some(save) = self.confirm {
            if key.code == Enter {
                return if save {
                    Decision::Save
                } else {
                    Decision::Close
                };
            }
            if key.code == Esc {
                self.confirm = None;
            }
            return Decision::Stay;
        }
        match key.code {
            F(i @ 2..=4) => self.replace(self.sources[usize::from(i) - 2].chars().collect(), 0),
            F(5) => self.replace(self.original.chars().collect(), 0),
            F(i @ 6..=9) => self.block(i),
            Char('z') if key.modifiers.contains(KeyModifiers::CONTROL) => {
                if let Some((text, cursor)) = self.undo.take() {
                    let old = std::mem::replace(&mut self.content, text);
                    self.undo = Some((old, self.cursor));
                    self.cursor = cursor;
                }
            }
            F(10) => self.confirm = Some(true),
            Esc if self.text() == self.original => return Decision::Close,
            Esc => self.confirm = Some(false),
            Char(c) if !key.modifiers.contains(KeyModifiers::CONTROL) => {
                self.content.insert(self.cursor, c);
                self.cursor += 1;
            }
            Tab => self.paste("\t"),
            Enter => self.paste(if self.original.contains("\r\n") {
                "\r\n"
            } else {
                "\n"
            }),
            Left if self.cursor > 0 => {
                self.cursor -= 1;
                if self.cursor > 0
                    && self.content[self.cursor] == '\n'
                    && self.content[self.cursor - 1] == '\r'
                {
                    self.cursor -= 1;
                }
            }
            Right if self.cursor < self.content.len() => {
                self.cursor += 1;
                if self.content[self.cursor - 1] == '\r'
                    && self.content.get(self.cursor) == Some(&'\n')
                {
                    self.cursor += 1;
                }
            }
            Backspace if self.cursor > 0 => {
                let old = self.cursor;
                self.key(Left.into());
                self.content.drain(self.cursor..old);
            }
            Delete if self.cursor < self.content.len() => {
                let old = self.cursor;
                self.key(Right.into());
                self.content.drain(old..self.cursor);
                self.cursor = old;
            }
            Home => self.cursor = self.start(self.cursor),
            End => self.cursor = self.end(self.cursor),
            Up | Down => self.move_row(key.code == Down),
            PageUp | PageDown => {
                for _ in 0..10 {
                    self.move_row(key.code == PageDown);
                }
            }
            _ => {}
        }
        Decision::Stay
    }
}
