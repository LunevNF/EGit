use super::{i18n, Project, Tree};
use egit_core::{self as git, ProjectStatus};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    mpsc::{self, Receiver, TryRecvError},
    Arc,
};

pub(super) struct Reader {
    stop: Arc<AtomicBool>,
    updates: Receiver<(String, ProjectStatus)>,
}
impl Drop for Reader {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
    }
}

// Tree statuses are display-only. Tickets belong to a single live summary.
pub(crate) fn snapshot(mut status: ProjectStatus, stale: bool) -> ProjectStatus {
    status.fetch_id = None;
    status.pull_id = None;
    status.push_id = None;
    if stale && status.cached_at.is_none() {
        status.cached_at = Some(chrono::Utc::now().timestamp().max(0) as u64);
    }
    status
}

impl Tree {
    pub fn loading_status(&self) -> bool {
        self.reader.is_some()
    }
    pub fn cancel_status(&mut self) {
        self.reader = None;
    }
    pub(super) fn load_status(&mut self, projects: &[Project], refresh: bool) {
        self.cancel_status();
        if !self.live_status || projects.is_empty() {
            return;
        }
        let paths: Vec<_> = projects.iter().map(|p| p.path.clone()).collect();
        let stop = Arc::new(AtomicBool::new(false));
        let flag = Arc::clone(&stop);
        let (tx, updates) = mpsc::channel();
        i18n::spawn(move || {
            let statuses = git::cached_statuses(&paths);
            let mut known = vec![];
            for (path, status) in paths.into_iter().zip(statuses) {
                if let Some(status) = status {
                    if tx.send((path.clone(), snapshot(status, true))).is_err() {
                        return;
                    }
                    known.push(path);
                }
            }
            if !refresh {
                return;
            }
            // Never run Git automatically in a newly discovered repository.
            for path in known {
                if flag.load(Ordering::Relaxed) {
                    return;
                }
                if let Ok(status) = git::project_status(&path) {
                    if tx.send((path, snapshot(status, false))).is_err() {
                        return;
                    }
                }
            }
        });
        self.reader = Some(Reader { stop, updates });
    }
    pub(super) fn poll_status(&mut self) {
        let Some(reader) = self.reader.as_ref() else {
            return;
        };
        loop {
            match reader.updates.try_recv() {
                Ok((path, status)) => {
                    self.snapshots.insert(path, status);
                }
                Err(TryRecvError::Disconnected) => {
                    self.reader = None;
                    return;
                }
                Err(TryRecvError::Empty) => return,
            }
        }
    }
}
