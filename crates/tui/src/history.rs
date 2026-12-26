use crate::{
    app::{App, Panel},
    i18n::Label as L,
};
use egit_core::{history_page, Commit, HistoryPage};
use std::{
    collections::HashMap,
    sync::mpsc::{self, Receiver, TryRecvError},
};

enum Reply {
    Rows(HistoryPage),
    Paths(HashMap<String, String>),
}

#[derive(Default)]
pub(crate) struct Pages {
    pub total: usize,
    version: String,
    pub order: usize,
    pub seek: Option<String>,
    task: Option<Receiver<Result<Reply, String>>>,
    failed: bool,
}
impl Pages {
    pub fn first(&mut self, path: &str, file: &str) -> Result<Vec<Commit>, String> {
        let page = history_page(path, file, 0, "", false)?;
        self.total = page.total;
        self.version = page.version;
        Ok(page.rows)
    }
    pub fn busy(&self) -> bool {
        self.task.is_some()
    }
    pub fn count(&self, loaded: usize, matched: usize) -> String {
        let total = self.total.max(loaded);
        let mut count = format!("{loaded}/{total}");
        if matched != loaded {
            count = format!("{matched} ({count})")
        }
        if self.busy() {
            count.push('…')
        }
        count
    }
    pub fn label(&self) -> String {
        if self.order == 0 {
            return format!(" ] {} ", L::HistoryOrder);
        }
        let field = match self.order.div_ceil(2) {
            1 => L::HistoryDate.to_string(),
            2 => L::HistoryAuthor.to_string(),
            3 => L::Title.to_string(),
            _ => "SHA".into(),
        };
        format!(" ] {field}{} ", if self.desc() { '↓' } else { '↑' })
    }
    fn desc(&self) -> bool {
        matches!(self.order, 1 | 4 | 6 | 8)
    }
}

impl App {
    pub fn cycle_order(&mut self, forward: bool) {
        self.history.order = (self.history.order + if forward { 1 } else { 8 }) % 9;
        self.focus = Panel::History;
        self.filter(Panel::History);
        self.preview_selection();
    }
    pub fn order_history(&mut self) {
        let Some(repo) = &self.repo else { return };
        let indices = &mut self.indices[1];
        match self.history.order.div_ceil(2) {
            0 => return,
            1 => indices.sort_by_cached_key(|&i| {
                chrono::DateTime::parse_from_rfc3339(&repo.commits[i].date).ok()
            }),
            2 => indices.sort_by_cached_key(|&i| repo.commits[i].author.to_lowercase()),
            3 => indices.sort_by_cached_key(|&i| repo.commits[i].title.to_lowercase()),
            _ => indices.sort_by(|&i, &j| repo.commits[i].hash.cmp(&repo.commits[j].hash)),
        }
        if self.history.desc() {
            indices.reverse()
        }
    }
    pub fn poll_history(&mut self) {
        if let Some(task) = &self.history.task {
            let reply = match task.try_recv() {
                Err(TryRecvError::Empty) => return,
                Err(TryRecvError::Disconnected) => Err(L::NoCommits.to_string()),
                Ok(data) => data,
            };
            self.history.task = None;
            let position = self.cursor[1];
            let previous = self.selected_commit().map(|c| c.hash.clone());
            match reply {
                Ok(Reply::Rows(page)) => {
                    let Some(repo) = &mut self.repo else { return };
                    if page.offset == 0 {
                        repo.commits.clear();
                        self.paths = None;
                    }
                    self.history.total = page.total;
                    self.history.version = page.version;
                    repo.commits.extend(page.rows);
                }
                Ok(Reply::Paths(paths)) => self.paths = Some(paths),
                Err(error) => {
                    self.notice = error;
                    self.history.failed = true;
                    self.history.seek = None;
                    return;
                }
            }
            self.filter(Panel::History);
            if let Some(repo) = &self.repo {
                let seek = self.history.seek.as_ref();
                let wanted = seek.or_else(|| {
                    (position > 0 || self.history.order == 0)
                        .then_some(previous.as_ref())
                        .flatten()
                });
                if let Some(index) = wanted.and_then(|hash| {
                    self.indices[1]
                        .iter()
                        .position(|&i| &repo.commits[i].hash == hash)
                }) {
                    self.cursor[1] = index;
                    self.history.seek = None;
                }
                if repo.commits.len() >= self.history.total {
                    self.history.seek = None;
                }
            }
            if self.focus == Panel::History
                && previous.as_deref() != self.selected_commit().map(|c| c.hash.as_str())
            {
                self.preview_selection();
            }
        }
        let Some(repo) = &self.repo else { return };
        if self.history.failed || self.history.version.is_empty() {
            return;
        }
        let search = !self.queries[1].trim().is_empty();
        let full = search || self.history.order != 0 || self.history.seek.is_some();
        let loaded = repo.commits.len();
        let next =
            loaded < self.history.total && (full || self.cursor[1] + self.page[1] + 10 >= loaded);
        if !(next || search && self.paths.is_none() && self.history_file.is_empty()) {
            return;
        }
        let (tx, rx) = mpsc::channel();
        self.history.task = Some(rx);
        let (path, file, version) = (
            repo.path.clone(),
            self.history_file.clone(),
            self.history.version.clone(),
        );
        std::thread::spawn(move || {
            let result = if next {
                history_page(&path, &file, loaded, &version, full).map(Reply::Rows)
            } else {
                egit_core::action(&path, "paths", "")
                    .map_err(|error| format!("{}: {error}", L::NoNames))
                    .map(|raw| {
                        let mut paths = HashMap::<String, String>::new();
                        let mut hash = None;
                        for item in raw.lines().filter(|s| !s.is_empty()) {
                            if matches!(item.len(), 40 | 64)
                                && item.bytes().all(|c| c.is_ascii_hexdigit())
                            {
                                hash = Some(item);
                            } else if let Some(key) = hash {
                                let names = paths.entry(key.into()).or_default();
                                names.push_str(item);
                                names.push('\n');
                            }
                        }
                        Reply::Paths(paths)
                    })
            };
            let _ = tx.send(result);
        });
    }
}
