use crossterm::event::{KeyCode, KeyEvent, KeyModifiers};
use serde_json::{json, Value};

pub struct Editor {
    pub file: String,
    pub original: String,
    pub sources: [String; 3],
    pub content: Vec<char>,
    pub cursor: usize,
    pub confirm: Option<bool>,
}
pub enum Decision {
    Stay,
    Save,
    Close,
}

impl Editor {
    pub fn new(file: &str, raw: &str) -> Result<Self, String> {
        let doc: Value = serde_json::from_str(raw).map_err(|e| e.to_string())?;
        let field = |key: &str| {
            doc[key]
                .as_str()
                .map(str::to_owned)
                .ok_or_else(|| format!("Нет поля {key}"))
        };
        let original = field("result")?;
        let content: Vec<_> = original.chars().collect();
        let cursor = original
            .find("<<<<<<<")
            .map_or(0, |i| original[..i].chars().count());
        Ok(Self {
            file: file.into(),
            sources: [field("base")?, field("ours")?, field("theirs")?],
            content,
            original,
            cursor,
            confirm: None,
        })
    }
    pub fn request(&self) -> String {
        json!({"file":self.file,"original":self.original,"result":self.text()}).to_string()
    }
    pub fn text(&self) -> String {
        self.content.iter().collect()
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
            F(2..=4) => {
                if let F(i) = key.code {
                    self.content = self.sources[usize::from(i) - 2].chars().collect();
                    self.cursor = 0;
                }
            }
            F(5) => {
                self.content = self.original.chars().collect();
                self.cursor = 0;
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
