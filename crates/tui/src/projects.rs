pub mod explorer;
pub(crate) mod status;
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
        self.tree.poll_status();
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
                let old = self.project_path().map(Path::to_owned);
                self.projects = items;
                if self.summary.is_none() {
                    self.tree.load_status(&self.projects, !self.scanning());
                }
                self.filter(Panel::Projects);
                if let Some(path) = old {
                    self.project_cursor(&path);
                }
            }
            Err(e) => self.notice = e,
        }
    }

    fn project_cursor(&mut self, path: &Path) {
        if let Some(i) = self
            .tree
            .rows
            .iter()
            .position(|row| row.path(&self.projects) == path)
        {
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

    pub fn project_group(&self) -> bool {
        self.tree
            .rows
            .get(self.cursor[0])
            .is_some_and(|row| row.closed().is_some())
    }

    pub(crate) fn fold_group(&mut self, expand: Option<bool>) {
        let Some(row) = self.tree.rows.get(self.cursor[0]) else {
            return;
        };
        let parent = row.parent;
        if let Some(closed) = row.closed() {
            let path = row.path(&self.projects).to_owned();
            let open = expand.unwrap_or(closed);
            if open != closed {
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
                let folded_path = Tree::fold_key(&path);
                if open {
                    folded.remove(&folded_path);
                } else {
                    folded.insert(folded_path);
                }
                if self.tree.query.is_empty() {
                    self.save_explorer();
                }
                self.filter(Panel::Projects);
                self.project_cursor(&path);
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
            self.project_cursor(&path);
        }
    }

    pub(crate) fn scope_group(&mut self) {
        if !self.project_group() {
            return;
        }
        let path = self.project_path().unwrap().to_owned();
        if self.tree.scope.as_ref() == Some(&path) {
            self.reset_scope();
            return;
        }
        self.tree.folded().remove(&Tree::fold_key(&path));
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
    pub nested: Option<(bool, usize)>,
    pub depth: usize,
    pub last: bool,
    pub parent: Option<usize>,
}
impl Row {
    pub fn closed(&self) -> Option<bool> {
        match self.entry {
            Entry::Folder { closed, .. } => Some(closed),
            Entry::Repo(_) => self.nested.map(|(closed, _)| closed),
        }
    }
    pub(crate) fn path<'a>(&'a self, projects: &'a [Project]) -> &'a Path {
        match &self.entry {
            Entry::Folder { path, .. } => path,
            Entry::Repo(i) => Path::new(&projects[*i].path),
        }
    }
}

#[derive(Default)]
pub struct Tree {
    pub live_status: bool,
    pub exclusions: catalog::Exclusions,
    pub errors: BTreeMap<String, String>,
    pub visible: usize,
    pub snapshots: BTreeMap<String, egit_core::ProjectStatus>,
    reader: Option<status::Reader>,
    pub menu: Option<explorer::Menu>,
    pub returning: Option<explorer::Menu>,
    pub settings: egit_core::shell::Explorer,
    persist: bool,
    pub rows: Vec<Row>,
    pub scope: Option<PathBuf>,
    pub matches: usize,
    closed: HashSet<PathBuf>,
    search_closed: HashSet<PathBuf>,
    query: String,
}

#[derive(Default)]
struct Folder {
    activity: u64,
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
            if self.feed() {
                folder.repos.push(i);
                continue;
            }
            if let Some(parent) = path.parent().and_then(|p| p.strip_prefix(root).ok()) {
                let mut key = PathBuf::from(root);
                for part in parent.components() {
                    key.push(part);
                    folder = folder.children.entry(key.clone()).or_default();
                    folder.count += 1;
                    folder.activity = folder.activity.max(projects[i].activity);
                }
            }
            folder.repos.push(i);
        }
        // A marked project remains visible before its first repository is created.
        // Never create a second folder row for a repository that is already a leaf.
        if !self.feed() && self.query.is_empty() && !self.settings.roots.is_empty() {
            let repos: HashSet<_> = indices
                .iter()
                .map(|&i| Self::fold_key(Path::new(&projects[i].path)))
                .collect();
            for name in &self.settings.roots {
                let path = Path::new(name);
                let Ok(relative) = path.strip_prefix(root) else {
                    continue;
                };
                if !self.includes(root, name)
                    || self
                        .scope
                        .as_ref()
                        .is_some_and(|scope| !path.starts_with(scope))
                    || repos.contains(&Self::fold_key(path))
                    || relative
                        .components()
                        .any(|part| !matches!(part, std::path::Component::Normal(_)))
                    || !path.is_dir()
                {
                    continue;
                }
                let mut key = PathBuf::from(root);
                let mut folder = &mut top;
                for part in relative.components() {
                    key.push(part);
                    folder = folder.children.entry(key.clone()).or_default();
                }
            }
        }
        self.matches = top.count;
        self.rows.clear();
        // A repository can also be the workspace for nested repositories.
        self.append(top, projects, None, 0);
        self.visible = self
            .rows
            .iter()
            .filter(|row| matches!(row.entry, Entry::Repo(_)))
            .count();
        let mut seen = HashSet::new();
        for row in self.rows.iter_mut().rev() {
            row.last = seen.insert(row.parent);
        }
    }
    fn append(
        &mut self,
        mut folder: Folder,
        projects: &[Project],
        parent: Option<usize>,
        depth: usize,
    ) {
        let by_time = self.sorted_by_activity();
        folder.repos.sort_by_key(|&i| {
            (
                std::cmp::Reverse(if by_time { projects[i].activity } else { 0 }),
                &projects[i].name,
            )
        });
        for i in folder.repos {
            let path = Path::new(&projects[i].path);
            let child = folder.children.remove(path);
            let closed = child.is_some() && self.folded().contains(&Self::fold_key(path));
            let current = self.rows.len();
            self.rows.push(Row {
                last: false,
                entry: Entry::Repo(i),
                nested: child.as_ref().map(|group| (closed, group.count)),
                depth,
                parent,
            });
            if let Some(child) = child.filter(|_| !closed) {
                self.append(child, projects, Some(current), depth + 1);
            }
        }
        let mut groups: Vec<_> = folder.children.into_iter().collect();
        if by_time {
            groups.sort_by_key(|(_, child)| std::cmp::Reverse(child.activity));
        }
        for (path, child) in groups {
            if self
                .scope
                .as_ref()
                .is_some_and(|scope| scope != &path && scope.starts_with(&path))
            {
                self.append(child, projects, parent, depth);
                continue;
            }
            let closed = self.folded().contains(&Self::fold_key(&path));
            let current = self.rows.len();
            self.rows.push(Row {
                last: false,
                nested: None,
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
            provider: None,
            activity: 0,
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
