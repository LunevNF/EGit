use crate::{
    app::{Panel, PANELS},
    App,
};
use egit_core::shell::{self, TerminalLocation};
use std::{
    path::PathBuf,
    time::{Duration, Instant},
};

#[derive(Default)]
pub struct Navigation {
    entries: Vec<TerminalLocation>,
    active: Option<String>,
    dirty: Option<Instant>,
}

impl Navigation {
    pub fn read() -> Self {
        Self {
            entries: serde_json::from_str(&shell::terminal_navigation()).unwrap_or_default(),
            ..Default::default()
        }
    }
    pub fn root(&self) -> Option<PathBuf> {
        let root = PathBuf::from(&self.entries.first()?.root);
        (root.is_absolute() && root.is_dir()).then_some(root)
    }
    pub fn open(&self, app: &mut App) {
        let Some(last) = self.entries.first() else {
            return;
        };
        let path = PathBuf::from(&last.path);
        if last.root != app.root || !path.is_absolute() || !path.is_dir() {
            return;
        }
        if app.repo.as_ref().is_none_or(|r| r.path != last.path) {
            app.load(last.path.clone());
        }
        self.restore(app);
    }
    fn restore(&self, app: &mut App) {
        let Some(repo) = &app.repo else { return };
        let Some(saved) = self.entries.iter().find(|r| r.path == repo.path) else {
            return;
        };
        if let Some(i) = repo.commits.iter().position(|c| c.hash == saved.sha) {
            app.cursor[1] = i;
            app.page[1] = saved.page.min(i);
        }
        if app.history.total > repo.commits.len()
            && !saved.sha.is_empty()
            && !repo.commits.iter().any(|c| c.hash == saved.sha)
        {
            app.history.seek = Some(saved.sha.clone());
        }
        let file = repo
            .files
            .iter()
            .position(|f| f.name == saved.file && f.mode == saved.mode)
            .or_else(|| repo.files.iter().position(|f| f.name == saved.file));
        if let Some(i) = file {
            app.focus = Panel::Files;
            app.select(i);
        }
        if saved.history {
            app.preview_selection();
        }
        app.focus = PANELS.get(saved.panel).copied().unwrap_or(Panel::History);
    }
    pub fn attach(&mut self, app: &App) {
        self.active = app.repo.as_ref().map(|r| r.path.clone());
    }
    pub fn observe(&mut self, app: &mut App) {
        if self
            .dirty
            .is_some_and(|at| at.elapsed() >= Duration::from_millis(300))
        {
            self.flush();
        }
        if self.active.as_ref() != app.repo.as_ref().map(|r| &r.path) {
            self.attach(app);
            if app.focus == Panel::History && !app.comparison.active() {
                self.restore(app);
            }
        }
        let Some(repo) = &app.repo else { return };
        if app.history.seek.is_some() {
            return;
        }
        let file = repo.files.get(if app.comparison.active() {
            app.working_file
        } else {
            app.cursor[2]
        });
        let loc = TerminalLocation {
            root: app.root.clone(),
            path: repo.path.clone(),
            sha: app
                .selected_commit()
                .map(|c| c.hash.clone())
                .unwrap_or_default(),
            file: file.map(|f| f.name.clone()).unwrap_or_default(),
            mode: file.map(|f| f.mode.to_string()).unwrap_or_default(),
            panel: app.focus as usize,
            history: app.comparison.active() || app.focus == Panel::History,
            page: app.page[1],
        };
        if self.entries.first() == Some(&loc) {
            return;
        }
        self.entries.retain(|e| e.path != loc.path);
        self.entries.insert(0, loc);
        self.entries.truncate(50);
        self.dirty.get_or_insert_with(Instant::now);
    }
    pub fn flush(&mut self) {
        if self.dirty.take().is_some() {
            if let Ok(value) = serde_json::to_string(&self.entries) {
                let _ = shell::save_terminal_navigation(&value);
            }
        }
    }
}
