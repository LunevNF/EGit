//! Native server workspace. Data belongs to the selected checkout, never to the global provider.
use crate::{
    app::{App, Target},
    commands::{profiles, Step},
    i18n::{self, Label as L},
};
use crossterm::event::{KeyCode, MouseButton, MouseEvent, MouseEventKind};
use egit_core as git;
use ratatui::layout::Position;
use serde_json::Value;
use std::sync::mpsc::{self, Receiver, TryRecvError};

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Page {
    Server,
    Reviews,
    Releases,
    Flow,
    Accounts,
}
use Page::*;
pub const PAGES: [Page; 5] = [Server, Reviews, Releases, Flow, Accounts];

pub struct Row {
    pub id: String,
    pub title: String,
    pub info: String,
    pub body: String,
}
impl Row {
    fn new(id: &str, title: &str, info: &str, body: &str) -> Self {
        Self {
            id: id.into(),
            title: title.into(),
            info: info.into(),
            body: body.into(),
        }
    }
}
#[derive(Default)]
pub struct Data {
    pub rows: Vec<Row>,
    pub provider: String,
    pub project: String,
    pub origin: String,
    pub author: String,
    pub error: String,
}

fn library(provider: &str, project: &str, op: &str, number: u32) -> Result<Vec<Row>, String> {
    let json = git::hosting(provider, project, op, &number.to_string(), "", "")?;
    parse(&json, op == "release-list")
}

fn parse(json: &str, release: bool) -> Result<Vec<Row>, String> {
    let rows: Vec<Value> = serde_json::from_str(json).map_err(|_| L::CoreResponse.get())?;
    rows.iter()
        .map(|r| {
            let field = |key: &str| r[key].as_str().unwrap_or_default();
            let title = field("title");
            let body = field("body");
            if release {
                let tag = field("tag");
                Ok(Row::new(
                    tag,
                    if title.is_empty() { tag } else { title },
                    &format!("{}  {}", field("date"), field("author")),
                    body,
                ))
            } else {
                let id = r["number"]
                    .as_u64()
                    .ok_or(L::CoreResponse.get())?
                    .to_string();
                Ok(Row::new(
                    &id,
                    title,
                    &format!(
                        "{} -> {}\n{}  {}",
                        field("from"),
                        field("to"),
                        field("author"),
                        field("status")
                    ),
                    body,
                ))
            }
        })
        .collect()
}

fn load(path: &str, page: Page, filter: usize, number: u32) -> Data {
    let linked = git::repo_profile(path).unwrap_or_default();
    let mut data = Data {
        provider: linked.provider,
        project: linked.project,
        ..Default::default()
    };
    let result = match page {
        Server => {
            data.origin = git::action(path, "origin", "").unwrap_or_default();
            data.author = git::action(path, "author", "").unwrap_or_default();
            let mode = ["", "incoming", "outgoing"][filter];
            git::action(path, "hub-log", mode).map(|raw| {
                raw.lines()
                    .filter_map(|line| {
                        let mut fields = line.split('\0');
                        let id = fields.next()?;
                        let title = fields.next()?;
                        let author = fields.next()?;
                        let date = fields
                            .next()?
                            .parse()
                            .ok()
                            .and_then(|n| chrono::DateTime::from_timestamp(n, 0))
                            .map(|d| {
                                d.with_timezone(&chrono::Local)
                                    .format("%d.%m.%y %H:%M:%S")
                                    .to_string()
                            })
                            .unwrap_or_default();
                        Some(Row::new(id, title, author, &date))
                    })
                    .collect()
            })
        }
        Accounts => Ok(profiles()
            .into_iter()
            .map(|p| {
                let status = if p.connected {
                    L::Connected
                } else {
                    L::Disconnected
                };
                Row::new(&p.id, p.caption(), &p.host, status.get())
            })
            .collect()),
        Reviews | Releases => {
            let op = if page == Releases {
                "release-list"
            } else if filter == 0 {
                "reviews"
            } else {
                if filter == 2 && data.provider.starts_with("gitlab") {
                    "reviews-merged"
                } else {
                    "reviews-closed"
                }
            };
            if data.provider.is_empty() || data.project.is_empty() {
                Err(L::BindProfile.get().into())
            } else {
                library(&data.provider, &data.project, op, number)
            }
        }
        Flow => Ok(vec![]),
    };
    match result {
        Ok(rows) => data.rows = rows,
        Err(e) => data.error = e,
    }
    data
}

pub struct Hub {
    pub page: Page,
    pub filter: usize,
    pub number: u32,
    pub data: Data,
    pub cursor: usize,
    pub query: String,
    pub editing: bool,
    pub offset: u16,
    pub log: Vec<String>,
    rx: Option<Receiver<Data>>,
    previous: Option<Box<Hub>>,
    restore: Option<String>,
    pub advanced: bool,
}
impl Hub {
    fn new(page: Page) -> Self {
        Self {
            page,
            filter: 0,
            number: 1,
            data: Data::default(),
            cursor: 0,
            query: String::new(),
            editing: false,
            offset: 0,
            log: vec![],
            rx: None,
            previous: None,
            restore: None,
            advanced: false,
        }
    }
    pub fn loading(&self) -> bool {
        self.rx.is_some()
    }
    pub fn rows(&self) -> Vec<&Row> {
        let q = self.query.to_lowercase();
        self.data
            .rows
            .iter()
            .filter(|r| {
                q.is_empty()
                    || [&r.id, &r.title, &r.info]
                        .iter()
                        .any(|s| s.to_lowercase().contains(&q))
            })
            .collect()
    }
    pub fn reload(&mut self, path: String) {
        let page = self.page;
        let filter = self.filter;
        let number = self.number;
        self.restore = self.rows().get(self.cursor).map(|r| r.id.clone());
        self.data = Data::default();
        self.cursor = 0;
        self.offset = 0;
        let (tx, rx) = mpsc::channel();
        self.rx = Some(rx);
        i18n::spawn(move || {
            let _ = tx.send(load(&path, page, filter, number));
        });
    }
    pub fn poll(&mut self) {
        let Some(rx) = &self.rx else { return };
        self.data = match rx.try_recv() {
            Ok(v) => v,
            Err(TryRecvError::Empty) => return,
            Err(_) => Data {
                error: L::Interrupted.get().into(),
                ..Default::default()
            },
        };
        self.rx = None;
        self.cursor = self
            .rows()
            .iter()
            .position(|row| Some(&row.id) == self.restore.as_ref())
            .unwrap_or_default();
    }
}

pub fn finishable(branch: &str) -> bool {
    matches!(branch.split_once('/'), Some(("feature"|"release"|"hotfix",name)) if !name.is_empty())
}

impl App {
    pub fn open_hub(&mut self, page: Page) {
        let Some(repo) = &self.repo else { return };
        self.notice.clear();
        let mut next = Hub::new(page);
        if let Some(mut old) = self.hub.take() {
            next.log = std::mem::take(&mut old.log);
            if page == Accounts && old.page != Accounts {
                next.previous = Some(Box::new(old));
            }
        }
        next.reload(repo.path.clone());
        self.hub = Some(next);
    }
    pub fn hub_mouse(&mut self, event: MouseEvent) {
        let at = Position::new(event.column, event.row);
        match event.kind {
            MouseEventKind::Down(MouseButton::Left) => {
                match self
                    .targets
                    .iter()
                    .find(|(rect, _)| rect.contains(at))
                    .map(|(_, target)| *target)
                {
                    Some(Target::Key(c)) => {
                        self.hub.as_mut().unwrap().editing = false;
                        self.hub_key(KeyCode::Char(c))
                    }
                    Some(Target::Escape) => self.hub_key(KeyCode::Esc),
                    Some(Target::Menu(index)) => {
                        let hub = self.hub.as_mut().unwrap();
                        hub.cursor = index;
                        hub.offset = 0;
                        if hub.page == Flow {
                            self.hub_key(KeyCode::Enter)
                        }
                    }
                    _ => {}
                }
            }
            MouseEventKind::ScrollDown => self.hub_key(KeyCode::Down),
            MouseEventKind::ScrollUp => self.hub_key(KeyCode::Up),
            _ => {}
        }
    }
    pub fn hub_key(&mut self, key: KeyCode) {
        use KeyCode::*;
        let (Some(h), Some(repo)) = (&mut self.hub, &self.repo) else {
            return;
        };
        let path = repo.path.clone();
        let page = h.page;
        if h.editing {
            match key {
                Esc => {
                    h.query.clear();
                    h.editing = false
                }
                Enter => h.editing = false,
                Backspace => {
                    h.query.pop();
                }
                Char(c) => h.query.push(c),
                _ => return,
            }
            h.cursor = 0;
            h.offset = 0;
            return;
        }
        self.notice.clear();
        let count = if page == Flow { 3 } else { h.rows().len() };
        let id = h.rows().get(h.cursor).map(|r| r.id.clone());
        let (host, op) = match key {
            Esc if !h.query.is_empty() => {
                h.query.clear();
                h.cursor = 0;
                h.offset = 0;
                return;
            }
            Esc => {
                self.hub = h.previous.take().map(|mut prev| {
                    prev.log = std::mem::take(&mut h.log);
                    prev.reload(path);
                    *prev
                });
                return;
            }
            Char('1'..='4') => {
                let Char(c) = key else { unreachable!() };
                self.open_hub(PAGES[c as usize - '1' as usize]);
                return;
            }
            Char('a') if page != Accounts => {
                self.open_hub(Accounts);
                return;
            }
            Char('/') if page != Flow => {
                h.editing = true;
                return;
            }
            Up | Char('k') => {
                h.cursor = h.cursor.saturating_sub(1);
                h.offset = 0;
                return;
            }
            Down | Char('j') => {
                h.cursor = (h.cursor + 1).min(count.saturating_sub(1));
                h.offset = 0;
                return;
            }
            PageDown => {
                h.offset = h.offset.saturating_add(4);
                return;
            }
            PageUp => {
                h.offset = h.offset.saturating_sub(4);
                return;
            }
            Tab | Right | BackTab | Left if matches!(page, Server | Reviews) => {
                let n = if page == Server || h.data.provider.starts_with("gitlab") {
                    3
                } else {
                    2
                };
                h.number = 1;
                h.filter = (h.filter
                    + if matches!(key, Left | BackTab) {
                        n - 1
                    } else {
                        1
                    })
                    % n;
                h.reload(path);
                return;
            }
            Char('h' | 'i' | 'o') if page == Server => {
                h.filter = match key {
                    Char('h') => 0,
                    Char('i') => 1,
                    _ => 2,
                };
                h.reload(path);
                return;
            }
            Char('[') if matches!(page, Reviews | Releases) && h.number > 1 => {
                h.number -= 1;
                h.reload(path);
                return;
            }
            Char(']') if matches!(page, Reviews | Releases) && h.data.rows.len() >= 30 => {
                h.number += 1;
                h.reload(path);
                return;
            }
            Char('v' | 't' | 'z') if page == Reviews => {
                h.number = 1;
                h.filter = match key {
                    Char('v') => 0,
                    Char('z') if h.data.provider.starts_with("gitlab") => 2,
                    _ => 1,
                };
                h.reload(path);
                return;
            }
            F(5) | Char('u') => {
                h.reload(path);
                return;
            }
            Char('m') => {
                h.advanced = true;
                self.commands.open(true);
                return;
            }
            Char('f') | F(2) => (false, "fetch"),
            Char('l') | F(3) if page == Server => (false, "pull"),
            Char('p') | F(4) if page == Server => (false, "push"),
            Char('e') if page == Server => (false, "identity"),
            Char('c') if page == Server => (false, "remote"),
            Char('n') if page == Reviews || page == Flow => (true, "create"),
            Enter if page == Reviews && id.is_some() => (true, "detail"),
            Char('d') if page == Reviews && id.is_some() => (true, "review-context"),
            Char('n') if page == Releases => (true, "release"),
            Char('t') if page == Releases => (false, "push-tag"),
            Char('b') if page == Flow => (false, "builds"),
            Enter if page == Flow => (false, ["feature", "release", "hotfix"][h.cursor]),
            Char('x') if page == Flow && finishable(&repo.branch) => (false, "finish"),
            Char('n') if page == Accounts => (true, "new-profile"),
            Enter if page == Accounts && id.is_some() => (true, "login"),
            Char('w') if page == Accounts && id.is_some() => (true, "whoami"),
            Char('b') if page == Accounts && id.is_some() => (true, "bind-account"),
            Char('x') if page == Accounts && id.is_some() => (true, "logout"),
            Char('c') if page == Accounts && id.is_some() => (true, "configure"),
            _ => return,
        };
        let target = if repo.branch.starts_with("feature/") || repo.branch == "main" {
            "develop"
        } else {
            "main"
        };
        let provider = h.data.provider.clone();
        let project = h.data.project.clone();
        let author = h.data.author.clone();
        h.advanced = false;
        self.shortcut(host, op);
        let cmd = &mut self.commands;
        if cmd.step == Step::Menu {
            cmd.step = Step::Closed;
            return;
        }
        if cmd.step != Step::Form {
            return;
        }
        if page == Accounts && host {
            if let Some(id) = id {
                let selected = if op == "new-profile" {
                    id.split(':').next().unwrap_or_default()
                } else {
                    &id
                };
                if let Some(index) = cmd.profiles.iter().position(|p| p.id == selected) {
                    cmd.select_provider(index);
                    if op == "new-profile" {
                        cmd.field = 1
                    }
                }
            }
        } else if op == "create" {
            cmd.fields[3] = target.into();
            if !cmd.fields[1].is_empty() {
                cmd.field = 2;
            }
        } else if matches!(op, "detail" | "review-context")
            && cmd.fields[0] == provider
            && cmd.fields[1] == project
        {
            cmd.fields[2] = id.unwrap_or_default();
            self.command_key(Enter);
        } else if op == "identity" {
            if let Some((name, email)) = author
                .split_once('\n')
                .filter(|(name, email)| !name.is_empty() && !email.is_empty())
            {
                cmd.fields[0] = format!("{name} <{email}>")
            }
        } else if op == "push-tag" {
            cmd.fields[0] = id.unwrap_or_default();
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn library_preserves_ids_and_filters_before_selection() {
        let mut h = Hub::new(Reviews);
        h.data.rows=parse(r#"[{"number":31,"title":"First"},{"number":17,"title":"Second","from":"feature/test","to":"develop","author":"Jane"}]"#,false).unwrap();
        h.query = "jane".into();
        assert_eq!(h.rows()[0].id, "17");
        let releases = parse(r#"[{"tag":"v1.0.2","body":"notes"}]"#, true).unwrap();
        assert_eq!(releases[0].title, "v1.0.2");
        assert!(parse(r#"[{"title":"missing ID"}]"#, false).is_err());
    }
}
