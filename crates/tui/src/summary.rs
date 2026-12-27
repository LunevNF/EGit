use crate::{
    app::{App, Target},
    i18n::{self, Label as L},
    projects::status::snapshot,
};
use crossterm::event::{KeyCode, MouseButton, MouseEvent, MouseEventKind};
use egit_core::{self as git, ProjectStatus};
use std::{
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc::{self, Receiver, TryRecvError},
        Arc,
    },
};

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Operation {
    Status,
    Fetch,
    Pull,
    Push,
}
impl Operation {
    pub fn label(self) -> &'static str {
        match self {
            Self::Status => L::Check,
            Self::Fetch => L::Fetch,
            Self::Pull => L::Pull,
            Self::Push => L::Push,
        }
        .get()
        .trim()
    }
    fn ticket(self, status: &ProjectStatus) -> Option<String> {
        if status.cached_at.is_some() {
            return None;
        }
        match self {
            Self::Fetch => status.fetch_id.clone(),
            Self::Pull => status.pull_id.clone(),
            Self::Push => status.push_id.clone(),
            Self::Status => None,
        }
    }
}

pub struct Item {
    pub path: String,
    pub branch: String,
    pub status: Option<ProjectStatus>,
    pub error: Option<String>,
    pub selected: bool,
    pub outcome: Option<L>,
}

struct Job {
    stop: Arc<AtomicBool>,
    updates: Receiver<(usize, Result<ProjectStatus, String>)>,
}
impl Drop for Job {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
    }
}

pub struct Summary {
    pub root: PathBuf,
    pub items: Vec<Item>,
    pub cursor: usize,
    pub page: usize,
    pub done: usize,
    pub total: usize,
    pub errors: usize,
    pub message: String,
    pub confirming: bool,
    pub action: Operation,
    pub skipped: usize,
    reload: bool,
    // Snapshot destinations once. Never resolve a new destination on Enter.
    plan: Vec<(usize, String, String)>,
    job: Option<Job>,
}
impl Summary {
    pub fn busy(&self) -> bool {
        self.job.is_some()
    }
    pub fn checking(&self) -> bool {
        self.busy() && self.action == Operation::Status
    }
    pub fn count(&self) -> usize {
        if self.confirming {
            self.plan.len()
        } else {
            self.items.len()
        }
    }
    pub fn at(&self, index: usize) -> &Item {
        &self.items[if self.confirming {
            self.plan[index].0
        } else {
            index
        }]
    }
    pub fn selected(&self) -> usize {
        self.items.iter().filter(|row| row.selected).count()
    }
    fn preview(&mut self, action: Operation) {
        let all = action == Operation::Fetch && self.selected() == 0;
        let selected = if all {
            self.items.len()
        } else {
            self.selected()
        };
        if selected == 0 {
            self.message = L::ChooseGroupItems.get().into();
            return;
        }
        self.plan = self
            .items
            .iter()
            .enumerate()
            .filter(|(_, r)| all || r.selected)
            .filter_map(|(i, row)| {
                let status = row.status.as_ref()?;
                Some((i, status.remote.clone()?, action.ticket(status)?))
            })
            .collect();
        if self.plan.is_empty() {
            self.message = format!("{}: {selected}. {}", L::Skipped, L::NoDestinations);
            return;
        }
        self.action = action;
        self.skipped = selected - self.plan.len();
        self.cursor = 0;
        self.confirming = true;
        if action == Operation::Fetch {
            self.begin();
            return;
        }
        self.message = match action {
            Operation::Fetch => unreachable!(),
            Operation::Pull => L::GroupPullHint,
            Operation::Push => L::GroupPushHint,
            Operation::Status => unreachable!(),
        }
        .get()
        .into();
    }
    fn begin(&mut self) {
        let action = if self.confirming {
            self.action
        } else {
            Operation::Status
        };
        self.action = action;
        let work: Vec<_> = if self.confirming {
            let all = action == Operation::Fetch && self.selected() == 0;
            for item in &mut self.items {
                item.outcome = if (item.selected || all)
                    && item
                        .status
                        .as_ref()
                        .and_then(|s| action.ticket(s))
                        .is_none()
                {
                    Some(L::Skipped)
                } else {
                    None
                };
            }
            std::mem::take(&mut self.plan)
                .into_iter()
                .map(|(i, remote, id)| (i, self.items[i].path.clone(), remote, id))
                .collect()
        } else {
            self.skipped = 0;
            self.items
                .iter_mut()
                .enumerate()
                .map(|(i, item)| {
                    item.status = item.status.take().map(|s| snapshot(s, true));
                    item.error = None;
                    item.outcome = None;
                    (i, item.path.clone(), String::new(), String::new())
                })
                .collect()
        };
        self.confirming = false;
        self.message = L::StopAfter.get().into();
        self.total = work.len();
        self.done = 0;
        self.errors = 0;
        self.cursor = 0;
        let stop = Arc::new(AtomicBool::new(false));
        let flag = stop.clone();
        let (tx, updates) = mpsc::channel();
        i18n::spawn(move || {
            if action == Operation::Status {
                let paths: Vec<_> = work.iter().map(|(_, path, _, _)| path.clone()).collect();
                for (i, cached) in git::cached_statuses(&paths).into_iter().enumerate() {
                    if let Some(status) = cached {
                        if tx.send((i, Ok(snapshot(status, true)))).is_err() {
                            return;
                        }
                    }
                }
            }
            for (index, path, remote, id) in work {
                if flag.load(Ordering::Relaxed) {
                    break;
                }
                let result = match action {
                    Operation::Status => git::project_status(&path),
                    Operation::Fetch => git::project_fetch(&path, &remote, &id),
                    Operation::Pull => git::project_sync(&path, "pull", &id),
                    Operation::Push => git::project_sync(&path, "push", &id),
                };
                if tx.send((index, result)).is_err() {
                    break;
                }
            }
        });
        self.job = Some(Job { stop, updates });
    }

    fn key(&mut self, key: KeyCode) -> bool {
        use KeyCode::*;
        match key {
            Up | Char('k') => self.cursor = self.cursor.saturating_sub(1),
            Down | Char('j') => self.cursor = (self.cursor + 1).min(self.count() - 1),
            PageUp => self.cursor = self.cursor.saturating_sub(self.page),
            PageDown => self.cursor = (self.cursor + self.page).min(self.count() - 1),
            Home => self.cursor = 0,
            End => self.cursor = self.count() - 1,
            Esc if self.busy() => {
                if let Some(job) = &self.job {
                    job.stop.store(true, Ordering::Relaxed);
                }
                self.message = L::StoppingGroup.get().into();
            }
            Esc if self.confirming => {
                self.cursor = self.plan[self.cursor].0;
                self.confirming = false;
                self.plan.clear();
                self.action = Operation::Status;
                self.done = 0;
                self.total = 0;
                self.skipped = 0;
                self.message = L::GroupCancelled.get().into();
            }
            Esc => return true,
            _ if self.busy() && !self.checking() => {}
            Enter if self.confirming => self.begin(),
            _ if self.confirming => {}
            Char(' ') => self.items[self.cursor].selected = !self.items[self.cursor].selected,
            Char('*') | Char('a' | 'A') => {
                let select = self.selected() != self.items.len();
                for row in &mut self.items {
                    row.selected = select;
                }
            }
            _ if self.busy() => {}
            F(2) => self.preview(Operation::Fetch),
            F(3) => self.preview(Operation::Pull),
            F(4) => self.preview(Operation::Push),
            F(5) | Enter => self.begin(),
            _ => {}
        }
        false
    }
}

impl App {
    pub fn open_summary(&mut self) {
        let group = self.tree.rows.get(self.cursor[0]).and_then(|row| {
            if row.closed().is_some() {
                Some(row)
            } else {
                row.parent.and_then(|i| self.tree.rows.get(i))
            }
        });
        let root = group
            .map(|row| row.path(&self.projects).to_owned())
            .or_else(|| self.tree.scope.clone())
            .unwrap_or_else(|| self.root.clone().into());
        self.show_summary(root, false);
    }

    pub fn open_diagnostics(&mut self) {
        let root = self
            .tree
            .scope
            .clone()
            .unwrap_or_else(|| self.root.clone().into());
        self.show_summary(root, true);
    }

    fn show_summary(&mut self, root: PathBuf, diagnostics: bool) {
        let items: Vec<_> = self.indices[0]
            .iter()
            .map(|i| &self.projects[*i])
            .filter(|p| {
                Path::new(&p.path).starts_with(&root) && (!diagnostics || self.tree.stale(&p.path))
            })
            .map(|p| Item {
                path: p.path.clone(),
                branch: p.branch.clone(),
                status: self
                    .tree
                    .snapshots
                    .get(&p.path)
                    .cloned()
                    .map(|status| snapshot(status, true)),
                error: self.tree.errors.get(&p.path).cloned(),
                selected: false,
                outcome: None,
            })
            .collect();
        if items.is_empty() {
            self.notice = L::NoMatches.get().into();
            return;
        }
        if !diagnostics {
            self.tree.cancel_status();
        }
        let mut report = Summary {
            root,
            errors: items.iter().filter(|row| row.error.is_some()).count(),
            items,
            cursor: 0,
            page: 1,
            done: 0,
            total: 0,
            message: if diagnostics {
                L::RetryStatus
            } else {
                L::TrustGroup
            }
            .get()
            .into(),
            confirming: false,
            action: Operation::Status,
            skipped: 0,
            reload: false,
            plan: vec![],
            job: None,
        };
        if self.tree.live_status && !diagnostics {
            report.begin();
        }
        self.summary = Some(report);
    }

    pub fn summary_key(&mut self, key: KeyCode) {
        if matches!(key, KeyCode::F(5) | KeyCode::Enter) {
            self.tree.cancel_status();
        }
        if !self.summary.as_mut().is_some_and(|report| report.key(key)) {
            return;
        }
        if self.summary.take().is_some_and(|s| s.reload) {
            if let Some(repo) = &self.repo {
                self.load(repo.path.clone());
            }
        }
    }

    pub fn summary_mouse(&mut self, event: MouseEvent) {
        let Some(report) = &mut self.summary else {
            return;
        };
        match event.kind {
            MouseEventKind::Down(MouseButton::Left) => {
                let pos = ratatui::layout::Position::new(event.column, event.row);
                match self
                    .targets
                    .iter()
                    .rev()
                    .find(|(rect, _)| rect.contains(pos))
                {
                    Some((_, Target::Menu(i))) => report.cursor = (*i).min(report.count() - 1),
                    Some((_, Target::Check(i))) => {
                        report.cursor = (*i).min(report.count() - 1);
                        self.summary_key(KeyCode::Char(' '));
                    }
                    Some((_, Target::SummaryKey(key))) => self.summary_key(*key),
                    _ => {}
                }
            }
            MouseEventKind::ScrollUp => self.summary_key(KeyCode::Up),
            MouseEventKind::ScrollDown => self.summary_key(KeyCode::Down),
            _ => {}
        }
    }

    pub fn poll_summary(&mut self) {
        let Some(report) = &mut self.summary else {
            return;
        };
        let Some(job) = &report.job else { return };
        loop {
            let (index, result) = match job.updates.try_recv() {
                Ok(next) => next,
                Err(TryRecvError::Empty) => return,
                Err(TryRecvError::Disconnected) => {
                    report.message = if report.done < report.total {
                        L::GroupInterrupted
                    } else if report.errors > 0 {
                        L::Error
                    } else {
                        L::Done
                    }
                    .get()
                    .into();
                    report.job = None;
                    return;
                }
            };
            let row = &mut report.items[index];
            if result.as_ref().is_ok_and(|s| s.cached_at.is_some()) {
                row.status = result.ok();
                if let Some(status) = &row.status {
                    self.tree.snapshots.insert(row.path.clone(), status.clone());
                }
                continue;
            }
            report.done += 1;
            match result {
                Ok(status) => {
                    if let Some(repo) = self
                        .repo
                        .as_mut()
                        .filter(|r| r.path == row.path && r.branch == status.branch)
                    {
                        if report.action == Operation::Pull {
                            report.reload = true;
                        }
                        repo.ahead = status.ahead;
                        repo.behind = status.behind;
                        repo.upstream = status.upstream.clone();
                        repo.upstream_gone = status.upstream_gone;
                    }
                    if let Some(project) = self.projects.iter_mut().find(|p| p.path == row.path) {
                        project.activity = status.activity;
                        project.branch.clone_from(&status.branch);
                    }
                    self.tree.errors.remove(&row.path);
                    row.error = None;
                    row.outcome = (report.action != Operation::Status).then_some(L::Done);
                    self.tree
                        .snapshots
                        .insert(row.path.clone(), snapshot(status.clone(), false));
                    row.status = Some(status);
                }
                Err(error) => {
                    row.status = row.status.take().map(|s| snapshot(s, true));
                    if let Some(status) = &row.status {
                        self.tree.snapshots.insert(row.path.clone(), status.clone());
                    }
                    row.outcome = None;
                    self.tree.errors.insert(row.path.clone(), error.clone());
                    row.error = Some(error);
                    report.errors += 1;
                }
            }
        }
    }
}
