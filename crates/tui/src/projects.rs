use crate::{
    app::{App, Panel},
    i18n::{self, Label as L},
};
use egit_core::catalog::{self, Project, Scan};
use std::{
    collections::{BTreeMap, HashSet},
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc::{self, Receiver, TryRecvError},
        Arc,
    },
};

enum Update {
    Progress(usize, usize, usize),
    Finished(Result<Scan, String>),
}

pub struct ScanJob {
    stop: Arc<AtomicBool>,
    updates: Receiver<Update>,
    pub visited: usize,
    pub found: usize,
    pub skipped: usize,
}

impl Drop for ScanJob {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
    }
}

impl App {
    pub(crate) fn rescan(&mut self) {
        if self.scanning() {
            return;
        }
        let (tx, updates) = mpsc::channel();
        let root = self.root.clone();
        let stop = Arc::new(AtomicBool::new(false));
        let flag = Arc::clone(&stop);
        i18n::spawn(move || {
            let result =
                catalog::indexed_scan_progress(&root, &flag, |_, visited, skipped, found| {
                    let _ = tx.send(Update::Progress(visited, found, skipped));
                });
            let _ = tx.send(Update::Finished(result));
        });
        self.scan = Some(ScanJob {
            stop,
            updates,
            visited: 0,
            found: 0,
            skipped: 0,
        });
    }

    pub fn poll_scan(&mut self) {
        let Some(job) = &mut self.scan else { return };
        let result = loop {
            match job.updates.try_recv() {
                Ok(Update::Progress(visited, found, skipped)) => {
                    job.visited = visited;
                    job.found = found;
                    job.skipped = skipped;
                }
                Ok(Update::Finished(result)) => break result,
                Err(TryRecvError::Empty) => return,
                Err(TryRecvError::Disconnected) => break Err(L::ScanStopped.get().into()),
            }
        };
        self.scan = None;
        let projects = result.and_then(|report| {
            if report.cancelled {
                return Err(L::ScanStopped.get().into());
            }
            if report.skipped > 0 {
                self.notice = format!("{}: {}", L::Skipped, report.skipped);
            }
            Ok(report.projects)
        });
        self.scanned(projects);
    }

    pub(crate) fn scanned(&mut self, result: Result<Vec<Project>, String>) {
        match result {
            Ok(items) => {
                let old = self
                    .project_path()
                    .map(|p| (p.to_owned(), self.project_folder()));
                self.projects = items;
                self.filter(Panel::Projects);
                if let Some((path, group)) = old {
                    self.project_cursor(&path, group);
                }
            }
            Err(e) => self.notice = e,
        }
    }

    fn project_cursor(&mut self, path: &Path, group: bool) {
        if let Some(i) = self.tree.rows.iter().position(|row| {
            row.path(&self.projects) == path && matches!(row.entry, Entry::Folder { .. }) == group
        }) {
            self.cursor[0] = i;
        }
    }

    pub fn project_path(&self) -> Option<&Path> {
        Some(self.tree.rows.get(self.cursor[0])?.path(&self.projects))
    }

    pub fn selected_project(&self) -> Option<&Project> {
        match self.tree.rows.get(self.cursor[0])?.entry {
            Entry::Repo(i) => self.projects.get(i),
            Entry::Folder { .. } => None,
        }
    }

    pub fn project_folder(&self) -> bool {
        matches!(
            self.tree.rows.get(self.cursor[0]).map(|r| &r.entry),
            Some(Entry::Folder { .. })
        )
    }

    pub(crate) fn fold_group(&mut self, expand: Option<bool>) {
        let Some(row) = self.tree.rows.get(self.cursor[0]) else {
            return;
        };
        let parent = row.parent;
        if let Entry::Folder { path, closed, .. } = &row.entry {
            let path = path.clone();
            let open = expand.unwrap_or(*closed);
            if open != *closed {
                if open {
                    if self
                        .tree
                        .rows
                        .get(self.cursor[0] + 1)
                        .is_some_and(|r| r.parent == Some(self.cursor[0]))
                    {
                        self.cursor[0] += 1;
                    }
                    return;
                }
            } else {
                let folded = self.tree.folded();
                if open {
                    folded.remove(&path);
                } else {
                    folded.insert(path.clone());
                }
                self.filter(Panel::Projects);
                self.project_cursor(&path, true);
                return;
            }
        }
        if expand == Some(false) {
            if let Some(i) = parent {
                self.cursor[0] = i;
            } else {
                self.reset_scope();
            }
        }
    }

    pub(crate) fn reset_scope(&mut self) {
        if let Some(path) = self.tree.scope.take() {
            self.filter(Panel::Projects);
            self.project_cursor(&path, true);
        }
    }

    pub(crate) fn scope_group(&mut self) {
        if !self.project_folder() {
            return;
        }
        let path = self.project_path().unwrap().to_owned();
        if self.tree.scope.as_ref() == Some(&path) {
            self.reset_scope();
            return;
        }
        self.tree.folded().remove(&path);
        self.tree.scope = Some(path);
        self.filter(Panel::Projects);
        self.cursor[0] = 0;
    }
}

pub enum Entry {
    Folder {
        path: PathBuf,
        closed: bool,
        count: usize,
    },
    Repo(usize),
}

pub struct Row {
    pub entry: Entry,
    pub depth: usize,
    pub parent: Option<usize>,
}
impl Row {
    fn path<'a>(&'a self, projects: &'a [Project]) -> &'a Path {
        match &self.entry {
            Entry::Folder { path, .. } => path,
            Entry::Repo(i) => Path::new(&projects[*i].path),
        }
    }
}

#[derive(Default)]
pub struct Tree {
    pub rows: Vec<Row>,
    pub scope: Option<PathBuf>,
    pub matches: usize,
    closed: HashSet<PathBuf>,
    search_closed: HashSet<PathBuf>,
    query: String,
}

#[derive(Default)]
struct Folder {
    children: BTreeMap<PathBuf, Folder>,
    repos: Vec<usize>,
    count: usize,
}

impl Tree {
    fn folded(&mut self) -> &mut HashSet<PathBuf> {
        if self.query.is_empty() {
            &mut self.closed
        } else {
            &mut self.search_closed
        }
    }
    pub fn build(&mut self, root: &str, projects: &[Project], indices: &[usize], query: &str) {
        if self.query != query {
            self.search_closed.clear();
            self.query = query.to_string();
        }
        if let Some(scope) = &self.scope {
            if !projects
                .iter()
                .any(|r| Path::new(&r.path).starts_with(scope))
            {
                self.scope = None;
            }
        }
        let mut top = Folder::default();
        for &i in indices {
            let path = Path::new(&projects[i].path);
            if self
                .scope
                .as_ref()
                .is_some_and(|scope| !path.starts_with(scope))
            {
                continue;
            }
            let mut folder = &mut top;
            folder.count += 1;
            if let Some(parent) = path.parent().and_then(|p| p.strip_prefix(root).ok()) {
                let mut key = PathBuf::from(root);
                for part in parent.components() {
                    key.push(part);
                    folder = folder.children.entry(key.clone()).or_default();
                    folder.count += 1;
                }
            }
            folder.repos.push(i);
        }
        self.matches = top.count;
        self.rows.clear();
        // A repository can also be the workspace for nested repositories.
        self.append(top, projects, None, 0);
    }
    fn append(
        &mut self,
        mut folder: Folder,
        projects: &[Project],
        parent: Option<usize>,
        depth: usize,
    ) {
        for i in folder.repos {
            if let Some(child) = folder.children.get_mut(Path::new(&projects[i].path)) {
                child.repos.insert(0, i);
                child.count += 1;
            } else {
                self.rows.push(Row {
                    entry: Entry::Repo(i),
                    depth,
                    parent,
                });
            }
        }
        for (path, child) in folder.children {
            if self
                .scope
                .as_ref()
                .is_some_and(|scope| scope != &path && scope.starts_with(&path))
            {
                self.append(child, projects, parent, depth);
                continue;
            }
            let closed = self.folded().contains(&path);
            let current = self.rows.len();
            self.rows.push(Row {
                entry: Entry::Folder {
                    path,
                    closed,
                    count: child.count,
                },
                depth,
                parent,
            });
            if !closed {
                self.append(child, projects, Some(current), depth + 1);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crossterm::event::KeyCode;
    #[test]
    fn progress_and_cancel_keep_last_catalog_and_signal_the_worker() {
        i18n::select("ru");
        let mut app = App::new("workspace".into());
        app.scanned(Ok(vec![Project {
            name: "old".into(),
            path: "workspace/old".into(),
            kind: "worktree".into(),
            branch: "main".into(),
        }]));
        let (tx, updates) = mpsc::channel();
        let stop = Arc::new(AtomicBool::new(false));
        app.scan = Some(ScanJob {
            updates,
            stop: stop.clone(),
            found: 0,
            visited: 0,
            skipped: 0,
        });
        tx.send(Update::Progress(124, 5, 1)).unwrap();
        app.poll_scan();
        let screen = crate::snapshot(&mut app, 170, 41).unwrap();
        for token in ["F11", "124", "ПРОЕКТЫ: 5", "Пропущено: 1"] {
            assert!(screen.contains(token), "{screen}");
        }
        app.key(KeyCode::F(11).into());
        assert!(stop.load(Ordering::Relaxed));
        assert!(!app.scanning());
        assert_eq!(app.selected_project().unwrap().name, "old");
    }
}
