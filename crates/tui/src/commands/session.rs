use crate::i18n::Label as L;
use crate::patch::PatchData;
use crossterm::event::KeyCode;
use serde_json::{json, Value};

pub struct Session {
    pub row: usize,
    pub data: Value,
    pub patch: Option<PatchData>,
    pub draft: String,
    drafts: std::collections::BTreeMap<usize, String>,
}

fn field<'a>(obj: &'a Value, name: &str) -> &'a str {
    obj[name].as_str().unwrap_or_default()
}

impl Session {
    pub fn parse(json: &str, host: bool) -> Result<Self, String> {
        let mut data: Value = serde_json::from_str(json).map_err(|_| L::CoreResponse.get())?;
        let patch = if host {
            let raw = data["patch"].take();
            let patch = PatchData::parse(raw.as_str().unwrap_or_default().into(), false, None);
            if patch.files.is_empty() || patch.lines.is_empty() {
                return Err(L::NoReview.get().into());
            }
            Some(patch)
        } else {
            if data["steps"].as_array().is_none_or(Vec::is_empty) {
                return Err(L::NoRebase.get().into());
            }
            None
        };
        Ok(Self {
            row: 0,
            data,
            patch,
            draft: String::new(),
            drafts: Default::default(),
        })
    }

    pub fn len(&self) -> usize {
        if let Some(p) = &self.patch {
            p.lines.len()
        } else {
            self.data["steps"].as_array().map_or(0, Vec::len)
        }
    }

    pub fn select(&mut self, row: usize) {
        if self.patch.is_some() && self.row != row {
            if !self.draft.is_empty() {
                self.drafts
                    .insert(self.row, std::mem::take(&mut self.draft));
            }
            self.draft = self.drafts.remove(&row).unwrap_or_default();
        }
        self.row = row;
    }

    pub fn line(&self, n: usize) -> String {
        if let Some(p) = &self.patch {
            let (old, new) = p.numbers[n];
            let number = |x: Option<usize>| x.map(|i| i.to_string()).unwrap_or_default();
            format!("{:>6} {:>6} │ {}", number(old), number(new), p.lines[n])
        } else {
            let step = &self.data["steps"][n];
            format!(
                " {:>3}  {:<7} {:.10}  {}",
                n + 1,
                field(step, "action"),
                field(step, "sha"),
                field(step, "title")
            )
        }
    }

    pub fn describe(&self) -> String {
        if let Some(p) = &self.patch {
            let index = p
                .offsets
                .partition_point(|&n| n <= self.row)
                .saturating_sub(1);
            let (old, new) = p.numbers[self.row];
            let pos = if let Some(n) = new {
                format!("+{n}")
            } else if let Some(n) = old {
                format!("-{n}")
            } else {
                String::new()
            };
            format!(
                "{:.10}  {} {pos}",
                field(&self.data, "sha"),
                p.files[index].name
            )
        } else {
            let steps = self.data["steps"].as_array().unwrap();
            let count = |op| steps.iter().filter(|s| s["action"] == op).count();
            format!(
                "{} -> {}  {}: {}  drop: {}  fixup/squash: {}  edit: {}",
                field(&self.data, "branch"),
                field(&self.data, "base"),
                L::Commits,
                steps.len(),
                count("drop"),
                count("fixup") + count("squash"),
                count("edit")
            )
        }
    }

    pub fn request(&self) -> Result<String, String> {
        let Some(p) = &self.patch else {
            return Ok(self.data.to_string());
        };
        let index = p
            .offsets
            .partition_point(|&n| n <= self.row)
            .checked_sub(1)
            .ok_or(L::SelectLine.get())?;
        let file = &p.files[index];
        let (old, new) = p.numbers[self.row];
        let side = if new.is_some() { "RIGHT" } else { "LEFT" };
        let line = new.or(old).ok_or(L::SelectLine.get())?;
        Ok(json!({"path":file.name,"oldPath":file.old_name,"line":line,"oldLine":old,"side":side,
            "body":self.draft.trim(),"expectedBase":self.data["base"],"expectedStart":self.data["start"]}).to_string())
    }

    pub fn key(&mut self, key: KeyCode) {
        use KeyCode::*;
        let max = self.len().saturating_sub(1);
        match key {
            Up => self.select(self.row.saturating_sub(1)),
            Down => self.select((self.row + 1).min(max)),
            PageUp => self.select(self.row.saturating_sub(10)),
            PageDown => self.select((self.row + 10).min(max)),
            Home => self.select(0),
            End => self.select(max),
            Char('[' | ']') if self.patch.is_none() => {
                let to = if key == Char('[') {
                    self.row.saturating_sub(1)
                } else {
                    (self.row + 1).min(max)
                };
                self.data["steps"]
                    .as_array_mut()
                    .unwrap()
                    .swap(self.row, to);
                self.row = to;
            }
            Left | Right | Char(' ') if self.patch.is_none() => {
                let step = &mut self.data["steps"][self.row];
                let actions = ["pick", "edit", "squash", "fixup", "drop"];
                let pos = actions
                    .iter()
                    .position(|v| *v == step["action"])
                    .unwrap_or(0);
                let d = if key == Left { actions.len() - 1 } else { 1 };
                step["action"] = actions[(pos + d) % actions.len()].into();
            }
            _ => {}
        }
    }
}
