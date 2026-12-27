use crate::i18n::Label as L;
use crossterm::event::{KeyCode, KeyEvent, KeyModifiers, MouseButton, MouseEvent, MouseEventKind};
use egit_core::{
    self as git,
    catalog::{self, Project},
    Commit,
};
use ratatui::layout::{Position, Rect};
use std::{collections::HashMap, path::Path};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Panel {
    Projects,
    History,
    Files,
    Patch,
}
use Panel::*;
pub const PANELS: [Panel; 4] = [Projects, History, Files, Patch];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Prompt {
    Project,
    HistorySearch,
    ShaPair,
    InitPath,
    Init,
    CommitMessage,
    Help,
}
use Prompt::*;

pub struct File {
    pub name: String,
    pub mode: &'static str,
    pub code: String,
}

pub struct Repo {
    pub path: String,
    pub branch: String,
    pub upstream: Option<String>,
    pub upstream_gone: bool,
    pub ahead: usize,
    pub behind: usize,
    pub files: Vec<File>,
    pub commits: Vec<Commit>,
}

#[derive(Default)]
pub struct Comparison {
    pub a: String,
    pub b: String,
    pub single: String,
}
impl Comparison {
    pub fn active(&self) -> bool {
        !self.single.is_empty() || self.paired()
    }
    pub fn paired(&self) -> bool {
        !self.a.is_empty() && !self.b.is_empty()
    }
    pub fn pinned(&self) -> bool {
        !self.a.is_empty() || !self.b.is_empty()
    }
}

use crate::{
    diff::{After, Loader},
    patch::PatchData,
};

#[derive(Clone, Copy)]
pub enum Target {
    SummaryKey(KeyCode),
    Key(char),
    About,
    Telegram,
    FileView(bool),
    Sync(u8),
    Pin(usize),
    HistoryTag(usize, usize),
    HistoryMenu,
    HistoryOrder,
    ProjectScope(usize),
    ProjectFold(usize),
    Diagnostics,
    Themes,
    Languages,
    Language(usize),
    GitPath,
    GitAuto,
    Theme(usize),
    Check(usize),
    Escape,
    Menu(usize),
    SelectLine(usize),
    Field(usize),
    Provider(usize),
    Confirm,
    Row(Panel, usize),
    Focus(Panel),
}

fn branch_deltas(path: &str) -> HashMap<String, (String, usize, usize)> {
    let refs = git::branch_refs(path).unwrap_or_default();
    let remotes: HashMap<_, _> = refs
        .iter()
        .filter(|r| r.remote)
        .map(|r| (&r.name, &r.hash))
        .collect();
    let mut result = HashMap::new();
    for row in refs
        .iter()
        .filter(|r| !r.remote && (r.ahead > 0 || r.behind > 0))
    {
        let Some(remote) = row.upstream.as_ref() else {
            continue;
        };
        if let Some(hash) = remotes.get(remote).filter(|_| row.behind > 0) {
            result
                .entry((*hash).clone())
                .or_insert((remote.clone(), row.behind, 0));
        }
        if row.ahead > 0 {
            result.insert(row.hash.clone(), (row.name.clone(), 0, row.ahead));
        }
    }
    result
}

pub struct App {
    pub root: String,
    pub init_path: String,
    drafts: HashMap<String, String>,
    pub(crate) paths: Option<HashMap<String, String>>,
    pub(crate) history: crate::history::Pages,
    pub editor: Option<crate::conflict::Editor>,
    pub origin: bool,
    pub has_remote: bool,
    pub activity: String,
    pub hub: Option<crate::hub::Hub>,
    pub commands: crate::commands::Commands,
    pub projects: Vec<Project>,
    pub scan: Option<crate::projects::ScanJob>,
    pub tree: crate::projects::Tree,
    pub audit: Option<crate::audit::Audit>,
    pub summary: Option<crate::summary::Summary>,
    pub repo: Option<Repo>,
    pub comparison: Comparison,
    pub history_file: String,
    pub branch_deltas: HashMap<String, (String, usize, usize)>,
    pub patch: PatchData,
    pub(crate) diff: Loader,
    pub queries: [String; 2],
    pub indices: [Vec<usize>; 2],
    pub focus: Panel,
    pub cursor: [usize; 4],
    pub(crate) working_file: usize,
    pub page: [usize; 4],
    pub zoom: bool,
    pub file_tree: bool,
    pub theme: usize,
    pub picker: Option<crate::view::ThemePicker>,
    pub language_picker: Option<usize>,
    pub auto_language: bool,
    pub about: bool,
    pub pro: bool,
    pub prompt: Option<Prompt>,
    pub input: String,
    pub notice: String,
    pub targets: Vec<(Rect, Target)>,
}

impl App {
    pub fn new(root: String) -> Self {
        Self {
            init_path: root.clone(),
            drafts: Default::default(),
            paths: None,
            history: Default::default(),
            root,
            editor: None,
            origin: false,
            has_remote: false,
            activity: String::new(),
            hub: None,
            commands: Default::default(),
            projects: vec![],
            scan: None,
            tree: Default::default(),
            audit: None,
            summary: None,
            repo: None,
            comparison: Comparison::default(),
            history_file: String::new(),
            branch_deltas: HashMap::new(),
            patch: PatchData::default(),
            diff: Loader::default(),
            queries: Default::default(),
            indices: Default::default(),
            focus: Projects,
            cursor: [0; 4],
            working_file: 0,
            page: [1; 4],
            zoom: false,
            file_tree: false,
            theme: 0,
            picker: None,
            language_picker: None,
            auto_language: false,
            about: false,
            pro: true,
            prompt: None,
            input: String::new(),
            notice: String::new(),
            targets: vec![],
        }
    }

    pub fn start(root: String, dump: bool) -> Self {
        let mut app = Self::new(root);
        app.file_tree = git::shell::file_view() == "tree";
        if dump {
            app.tree.exclusions = catalog::Exclusions::load();
            app.scanned(catalog::indexed_scan(&app.root));
        } else {
            app.tree.restore();
            app.tree.live_status = true;
            app.rescan();
            if let Ok(items) = catalog::cached(&app.root) {
                app.scanned(Ok(items));
            }
        }
        app.open_root();
        app
    }
    pub fn scanning(&self) -> bool {
        self.scan.is_some()
    }
    pub(crate) fn open_directory(&mut self, path: String) {
        self.root = path;
        self.scan = None;
        self.tree.cancel_status();
        self.tree.settings.mode = git::shell::ExplorerMode::Folders;
        self.tree.scope = None;
        self.tree.snapshots.clear();
        self.tree.errors.clear();
        self.projects.clear();
        self.repo = None;
        self.history = Default::default();
        self.history_file.clear();
        self.queries = Default::default();
        self.indices = Default::default();
        self.cursor = Default::default();
        self.paths = None;
        self.origin = false;
        self.has_remote = false;
        self.activity.clear();
        self.focus = Projects;
        self.zoom = false;
        self.diff = Default::default();
        self.patch = Default::default();
        self.comparison = Default::default();
        self.filter(Projects);
        self.open_root();
        self.rescan();
    }
    fn open_root(&mut self) {
        if self.repo.is_none()
            && (Path::new(&self.root).join(".git").exists()
                || Path::new(&self.root).join("HEAD").is_file())
        {
            self.load(self.root.clone());
            if self.repo.is_some() {
                self.focus = Files;
            }
        }
    }
    pub(crate) fn refresh_git(&mut self) {
        self.open_root();
        self.scan = None;
        self.rescan();
    }
    pub(crate) fn selected_commit(&self) -> Option<&Commit> {
        self.repo
            .as_ref()?
            .commits
            .get(*self.indices[1].get(self.cursor[1])?)
    }
    pub fn file(&self) -> Option<&File> {
        if self.comparison.active() {
            return None;
        }
        self.repo.as_ref()?.files.get(self.cursor[2])
    }
    pub fn filter(&mut self, panel: Panel) {
        let idx = panel as usize;
        let query = self.queries[idx].to_lowercase().replace('\\', "/");
        let terms: Vec<_> = query.split_whitespace().collect();
        let matches = |parts: &[&str]| {
            if terms.is_empty() {
                return true;
            }
            let fields: Vec<_> = parts
                .iter()
                .map(|s| s.to_lowercase().replace('\\', "/"))
                .collect();
            terms
                .iter()
                .all(|term| fields.iter().any(|s| s.contains(term)))
        };
        self.indices[idx] = if panel == Projects {
            self.projects
                .iter()
                .enumerate()
                .filter(|(_, p)| {
                    self.tree.includes(&self.root, &p.path)
                        && matches(&[&p.name, &p.path, &p.branch])
                })
                .map(|(i, _)| i)
                .collect()
        } else {
            self.repo
                .iter()
                .flat_map(|r| &r.commits)
                .enumerate()
                .filter(|(_, c)| {
                    let paths = self
                        .paths
                        .as_ref()
                        .and_then(|index| index.get(&c.hash))
                        .map_or("", String::as_str);
                    matches(&[
                        &c.hash,
                        &c.author,
                        &c.email,
                        &c.original_author,
                        &c.original_email,
                        &c.mapped_email,
                        &c.linked_emails.join(" "),
                        &c.title,
                        &c.refs,
                        &c.date,
                        paths,
                        &self.history_file,
                    ])
                })
                .map(|(i, _)| i)
                .collect()
        };
        self.cursor[idx] = 0;
        if panel == History {
            self.order_history();
        }
        if panel == Projects {
            self.tree
                .build(&self.root, &self.projects, &self.indices[0], query.trim());
            if !terms.is_empty() {
                self.cursor[0] = self
                    .tree
                    .rows
                    .iter()
                    .position(|row| matches!(row.entry, crate::projects::Entry::Repo(_)))
                    .unwrap_or(0);
            }
        }
    }

    pub(crate) fn load(&mut self, path: String) {
        let status = match git::status(&path) {
            Ok(s) => s,
            Err(e) => {
                self.notice = e;
                return;
            }
        };
        let mut files = vec![];
        for change in status.files {
            if matches!(
                (change.index.as_str(), change.worktree.as_str()),
                ("U", _) | (_, "U") | ("A", "A") | ("D", "D")
            ) {
                files.push(File {
                    name: change.path,
                    mode: "worktree",
                    code: "U".into(),
                });
                continue;
            }
            if !matches!(change.index.as_str(), " " | "?" | "") {
                files.push(File {
                    name: change.path.clone(),
                    mode: "staged",
                    code: change.index,
                });
            }
            if !change.worktree.trim().is_empty() {
                files.push(File {
                    name: change.path,
                    mode: if change.worktree == "?" {
                        "untracked"
                    } else {
                        "worktree"
                    },
                    code: change.worktree,
                });
            }
        }
        // Keep tracked and untracked entries in the same folder together.
        // Stable ordering retains the index/worktree pair of a partially staged file.
        files.sort_by(|a, b| a.name.cmp(&b.name));
        self.history_file.clear();
        self.paths = None;
        self.history = Default::default();
        let commits = self.history.first(&path, "").unwrap_or_else(|e| {
            self.notice = e;
            vec![]
        });
        let remotes = git::action(&path, "remotes", "").unwrap_or_default();
        self.origin = remotes.lines().any(|r| r == "origin");
        self.has_remote = !remotes.trim().is_empty();
        self.branch_deltas = branch_deltas(&path);
        self.activity = crate::view::activity(&commits);
        self.repo = Some(Repo {
            path,
            branch: status.branch,
            upstream: status.upstream,
            upstream_gone: status.upstream_gone,
            ahead: status.ahead,
            behind: status.behind,
            files,
            commits,
        });
        self.queries[1].clear();
        self.filter(History);
        // --all can list another branch or a remote ahead of the checked-out tip.
        if let Some(head) = self.repo.as_ref().and_then(|r| {
            r.commits.iter().position(|commit| {
                commit
                    .refs
                    .split(", ")
                    .any(|name| name == "HEAD" || name.starts_with("HEAD -> "))
            })
        }) {
            self.cursor[1] = head;
        }
        self.working_file = 0;
        self.reset_comparison();
    }
    pub fn show_history(&mut self, file: String) {
        let Some(repo) = &mut self.repo else { return };
        self.branch_deltas = branch_deltas(&repo.path);
        let mut pages = crate::history::Pages::default();
        match pages.first(&repo.path, &file) {
            Ok(commits) => {
                self.history = pages;
                self.paths = None;
                repo.commits = commits;
                self.history_file = file;
                self.queries[1].clear();
                self.filter(History);
                self.focus = History;
                if !self.history_file.is_empty() && self.count(History) > 0 {
                    self.compare(' ');
                }
            }
            Err(e) => self.notice = e,
        }
    }
    fn reset_comparison(&mut self) {
        self.comparison = Default::default();
        self.cursor[2] = self.working_file;
        self.update_patch();
    }
    // Keep an explicit A/B selection fixed while looking up the other endpoint.
    pub(crate) fn preview_selection(&mut self) {
        if self.comparison.pinned() {
            return;
        }
        match self.selected_commit() {
            Some(c) if c.hash != self.comparison.single => self.compare(' '),
            None if self.comparison.active() => self.reset_comparison(),
            _ => {}
        }
    }
    pub fn hunk_index(&self) -> Option<usize> {
        if !self.pro || self.patch.hunks.is_empty() {
            return None;
        }
        Some(
            self.patch
                .hunks
                .partition_point(|&row| row <= self.cursor[3])
                .saturating_sub(1),
        )
    }
    fn stage_hunk(&mut self) -> Result<(), String> {
        let index = self.hunk_index().ok_or(L::NoHunk.get())?;
        let file = self.file().ok_or(L::NoFile.get())?;
        let name = file.name.clone();
        let mode = file.mode;
        let path = self.repo.as_ref().ok_or(L::NoProject.get())?.path.clone();
        git::hunk(&path, &name, mode == "worktree", &self.patch.raw, index)?;
        self.load(path);
        if let Some(repo) = &self.repo {
            if let Some(i) = repo
                .files
                .iter()
                .position(|f| f.name == name && f.mode == mode)
                .or_else(|| repo.files.iter().position(|f| f.name == name))
            {
                self.cursor[2] = i;
                self.working_file = i;
                self.request_patch(After::Hunk(index));
            }
        }
        Ok(())
    }
    pub fn pair(&mut self, a: String, b: String, file: &str) {
        self.comparison = Comparison {
            a,
            b,
            single: String::new(),
        };
        self.cursor[2] = 0;
        if file.is_empty() {
            self.focus = History;
            self.update_patch();
        } else {
            self.focus = Files;
            self.request_patch(After::File(file.into()));
        }
    }
    pub(crate) fn compare_args(&self) -> [&str; 4] {
        let file = self
            .patch
            .files
            .get(self.cursor[2])
            .map_or("", |f| f.name.as_str());
        ["--compare", &self.comparison.a, &self.comparison.b, file]
    }
    fn compare(&mut self, key: char) {
        if key == 'x' {
            let c = &mut self.comparison;
            std::mem::swap(&mut c.a, &mut c.b);
        } else {
            let Some(hash) = self.selected_commit().map(|c| c.hash.clone()) else {
                return;
            };
            let c = &mut self.comparison;
            c.single.clear();
            match key {
                'a' if hash == c.b => {
                    self.notice = L::OtherA.get().into();
                    return;
                }
                'b' if hash == c.a => {
                    self.notice = L::OtherB.get().into();
                    return;
                }
                'a' => c.a = if c.a == hash { String::new() } else { hash },
                'b' => c.b = if c.b == hash { String::new() } else { hash },
                _ => {
                    *c = Comparison {
                        single: hash,
                        ..Default::default()
                    }
                }
            }
        }
        self.cursor[2] = if self.comparison.active() {
            0
        } else {
            self.working_file
        };
        self.update_patch();
    }

    pub fn count(&self, panel: Panel) -> usize {
        match panel {
            Projects => self.tree.rows.len(),
            History => self.indices[1].len(),
            Files if self.comparison.active() => self.patch.offsets.len(),
            Files => self.repo.as_ref().map_or(0, |r| r.files.len()),
            Patch => self.patch.lines.len(),
        }
    }
    pub(crate) fn select(&mut self, index: usize) {
        let panel = self.focus;
        let index = index.min(self.count(panel).saturating_sub(1));
        self.cursor[panel as usize] = index;
        if panel == History {
            self.preview_selection();
        }
        if panel == Patch && self.comparison.active() {
            self.cursor[3] = index.clamp(
                self.patch.offsets.get(self.cursor[2]).copied().unwrap_or(0),
                self.patch.end(self.cursor[2]).saturating_sub(1),
            );
        }
        if panel == Files {
            if self.comparison.active() {
                self.cursor[3] = self.patch.offsets.get(index).copied().unwrap_or(0);
                self.patch.left = 0;
            } else {
                self.working_file = index;
                self.update_patch();
            }
        }
    }

    fn pin(&mut self, n: usize) {
        self.focus = History;
        self.select(n);
        if let Some(c) = self.selected_commit() {
            let slot = if c.hash == self.comparison.a
                || (self.comparison.a.is_empty() && c.hash != self.comparison.b)
            {
                'a'
            } else {
                'b'
            };
            self.compare(slot);
        }
    }
    fn next_patch(&mut self) {
        if self.comparison.active() && !self.patch.offsets.is_empty() {
            self.cursor[2] = (self.cursor[2] + 1) % self.patch.offsets.len();
            self.cursor[3] = self.patch.offsets[self.cursor[2]];
            self.patch.left = 0;
        }
    }
    fn open_gui(&mut self) {
        let result = std::env::current_exe().and_then(|mut bin| {
            bin.set_file_name(if cfg!(windows) {
                "egit-gui.exe"
            } else {
                "egit-gui"
            });
            let mut cmd = std::process::Command::new(bin);
            cmd.env("EGIT_OPEN_SHELL", "gui");
            if let Some(r) = &self.repo {
                cmd.arg(&r.path);
                if self.comparison.paired() {
                    cmd.args(self.compare_args());
                } else if self.focus == History || self.comparison.active() {
                    cmd.arg("--history");
                }
            } else {
                cmd.args([self.root.as_str(), "--projects"]);
            }
            cmd.spawn().map(drop)
        });
        if let Err(e) = result {
            self.notice = format!("GUI: {e}");
        }
    }
    fn toggle_all(&mut self) {
        let Some(repo) = &self.repo else { return };
        if repo.files.iter().any(|f| f.code == "U") {
            self.notice = L::ResolveFirst.get().into();
            return;
        }
        let path = repo.path.clone();
        let (staging, files) = self.all();
        let result = git::stage_files(&path, &files, staging);
        self.load(path);
        if let Err(e) = result {
            self.notice = e;
        }
    }
    fn all(&self) -> (bool, Vec<String>) {
        let Some(repo) = &self.repo else {
            return (false, vec![]);
        };
        let staging = repo.files.iter().any(|f| f.mode != "staged");
        let files = repo
            .files
            .iter()
            .filter(|f| (f.mode != "staged") == staging)
            .map(|f| f.name.clone())
            .collect();
        (staging, files)
    }
    pub(crate) fn ask(&mut self, prompt: Prompt) {
        self.prompt = Some(prompt);
        if matches!(prompt, Project | HistorySearch) {
            self.focus = if prompt == Project { Projects } else { History };
        }
        self.input = match prompt {
            InitPath => String::new(),
            CommitMessage => self
                .repo
                .as_ref()
                .and_then(|r| self.drafts.get(&r.path))
                .cloned()
                .unwrap_or_default(),
            Project => self.queries[0].clone(),
            HistorySearch => self.queries[1].clone(),
            _ => String::new(),
        }
    }
    pub fn live_filter(&mut self) {
        if matches!(self.prompt, Some(Project | HistorySearch)) {
            self.queries[self.focus as usize] = self.input.clone();
            self.filter(self.focus);
            if self.focus == History {
                self.preview_selection();
            }
        }
    }
    fn answer(&mut self, prompt: Prompt, key: KeyCode) {
        use KeyCode::*;
        if self.diff.manual() {
            if key == Esc {
                self.cancel_manual();
                self.prompt = None;
            }
            return;
        }
        match key {
            Esc => {
                if matches!(prompt, Project | HistorySearch) {
                    self.input.clear();
                    self.live_filter();
                }
                if prompt == CommitMessage {
                    if let Some(repo) = &self.repo {
                        self.drafts.insert(repo.path.clone(), self.input.clone());
                    }
                }
                self.prompt = None;
            }
            Down if matches!(prompt, Project | HistorySearch) => {
                self.prompt = None;
            }
            _ if prompt == Help => self.prompt = None,
            Backspace => {
                self.input.pop();
                self.live_filter();
            }
            Char(ch) => {
                self.input.push(ch);
                self.live_filter();
            }
            Enter => {
                let value = self.input.clone();
                match prompt {
                    InitPath => {
                        if !Path::new(&value).is_absolute()
                            || !Path::new(&value).is_dir()
                            || Path::new(&value).join(".git").exists()
                        {
                            self.notice = L::Existing.get().into();
                            return;
                        }
                        self.init_path = value;
                        self.ask(Init);
                        return;
                    }
                    Project | HistorySearch => {
                        self.focus = if prompt == Project { Projects } else { History };
                        self.live_filter();
                        if self.focus == Projects && self.count(Projects) > 0 {
                            self.activate();
                        }
                    }
                    ShaPair => {
                        let refs: Vec<_> = value.split_whitespace().collect();
                        if refs.len() != 2
                            || refs.iter().any(|id| {
                                !matches!(id.len(), 40 | 64)
                                    || !id.bytes().all(|b| b.is_ascii_hexdigit())
                            })
                        {
                            self.notice = L::TwoHashes.get().into();
                            return;
                        }
                        self.manual_pair(Comparison {
                            a: refs[0].into(),
                            b: refs[1].into(),
                            single: String::new(),
                        });
                        return;
                    }
                    Init => {
                        if value.trim().is_empty() {
                            self.notice = L::BranchRequired.get().into();
                            return;
                        }
                        if let Err(e) = git::init(&self.init_path, &value) {
                            self.notice = e;
                            return;
                        }
                        self.tree.returning = None;
                        self.open_directory(self.init_path.clone());
                    }
                    CommitMessage => {
                        if value.trim().is_empty() {
                            self.notice = L::MessageRequired.get().into();
                            return;
                        }
                        if let Some(repo) = &self.repo {
                            let path = repo.path.clone();
                            if let Err(e) = git::commit(&path, &value) {
                                self.notice = e;
                                return;
                            }
                            self.drafts.remove(&path);
                            self.load(path);
                        }
                    }
                    Help => {}
                }
                self.prompt = None;
            }
            _ => {}
        }
    }
    fn activate(&mut self) {
        match self.focus {
            Projects if self.project_folder() => self.fold_group(None),
            Projects => {
                if let Some(project) = self.selected_project() {
                    let path = project.path.clone();
                    self.load(path.clone());
                    if self.repo.as_ref().is_some_and(|r| r.path == path) {
                        self.focus = History;
                    }
                }
            }
            History if self.comparison.pinned() => self.pin(self.cursor[1]),
            History => self.preview_selection(),
            Files => self.focus = Patch,
            Patch => self.zoom = !self.zoom,
        }
    }
    fn stage(&mut self) {
        if let (Some(repo), Some(file)) = (&self.repo, self.file()) {
            if file.code == "U" {
                self.edit_conflict();
                return;
            }
            let pos = self.cursor[2];
            if let Err(e) = git::stage(&repo.path, &file.name, file.mode != "staged") {
                self.notice = e;
                return;
            }
            self.load(repo.path.clone());
            self.focus = Files;
            self.select(pos);
        }
    }
    fn escape(&mut self) {
        if self.zoom {
            self.zoom = false;
        } else if self.focus == Projects && self.tree.scope.is_some() {
            self.reset_scope();
        } else if self.comparison.active() || self.comparison.pinned() {
            self.reset_comparison();
            self.focus = History;
        } else if matches!(self.focus, Projects | History)
            && !self.queries[self.focus as usize].is_empty()
        {
            self.queries[self.focus as usize].clear();
            self.filter(self.focus);
        } else if self.focus == History && !self.history_file.is_empty() {
            self.show_history(String::new());
        } else if self.focus == Patch {
            self.focus = Files;
        } else {
            self.focus = Projects;
        }
    }

    pub fn key(&mut self, key: KeyEvent) -> bool {
        use KeyCode::*;
        if self.audit.is_some() {
            self.audit_key(key.code);
            return false;
        }
        if self.tree.menu.is_some() {
            self.explorer_key(key.code);
            return false;
        }
        if self.summary.is_some() {
            self.summary_key(key.code);
            return false;
        }
        if let Some(editor) = &mut self.editor {
            use crate::conflict::Decision;
            self.notice.clear();
            match editor.key(key) {
                Decision::Stay => {}
                Decision::Close => self.editor = None,
                Decision::Save => {
                    if let Some(path) = self.repo.as_ref().map(|r| r.path.clone()) {
                        match git::action(&path, "resolve", &editor.request()) {
                            Ok(msg) => {
                                self.editor = None;
                                self.load(path);
                                self.focus = Files;
                                self.zoom = false;
                                if let Some(index) = self
                                    .repo
                                    .as_ref()
                                    .and_then(|r| r.files.iter().position(|f| f.code == "U"))
                                {
                                    self.select(index);
                                    self.notice = format!("{msg}  {}", L::NextConflict);
                                } else {
                                    self.notice = msg;
                                }
                            }
                            Err(e) => {
                                editor.confirm = None;
                                self.notice = e;
                            }
                        }
                    }
                }
            }
            return false;
        }
        if key.code == Esc && self.tree.returning.is_some() && self.prompt == Some(Init) {
            self.commands.step = crate::commands::Step::Closed;
            self.prompt = None;
            self.tree.menu = self.tree.returning.take();
            self.notice.clear();
            return false;
        }
        if self.commands.step != crate::commands::Step::Closed {
            self.command_key(key.code);
            return false;
        }
        if key.modifiers.contains(KeyModifiers::CONTROL) {
            return key.code == Char('c');
        }
        if self.hub.is_some() {
            self.hub_key(key.code);
            return false;
        }
        if let Some(index) = self.language_picker {
            let languages = git::shell::LANGUAGES;
            let last = languages.len();
            self.language_picker = match key.code {
                Esc | F(9) => None,
                Enter => {
                    self.auto_language = index == last;
                    if let Some(code) = languages.get(index) {
                        crate::i18n::select(code);
                    }
                    None
                }
                Home => Some(0),
                End => Some(last),
                Up | BackTab | Char('k') => Some(index.saturating_sub(1)),
                Down | Tab | Char('j') => Some((index + 1).min(last)),
                _ => Some(index),
            };
            return false;
        }
        if let Some(picker) = &mut self.picker {
            match key.code {
                Esc | F(7) => self.picker = None,
                Enter => {
                    self.theme = picker.selected;
                    self.picker = None;
                }
                code => picker.navigate(code),
            }
            return false;
        }
        if self.about {
            match key.code {
                Esc | F(12) => self.about = false,
                Enter => {
                    if let Err(error) = git::open_telegram() {
                        self.notice = error;
                        self.about = false;
                    }
                }
                _ => {}
            }
            return false;
        }
        if key.code == F(12) && matches!(self.prompt, None | Some(Help)) {
            self.about = true;
            return false;
        }
        self.notice.clear();
        if let Some(prompt) = self.prompt {
            self.answer(prompt, key.code);
            return false;
        }
        let i = self.focus as usize;
        let current = self.cursor[i];
        let page = self.page[i];
        let code = match key.code {
            Char(c) => Char(c.to_ascii_lowercase()),
            code => code,
        };
        match code {
            Char('q') => return true,
            Char('e') if self.focus == Projects => self.explorer(),
            Char('g') => self.commands.open(false),
            KeyCode::Menu | F(10)
                if code == KeyCode::Menu || key.modifiers.contains(KeyModifiers::SHIFT) =>
            {
                match self.focus {
                    Projects => self.explorer(),
                    Files | Patch if !self.comparison.active() => {
                        self.commands.file_actions(self.pro)
                    }
                    _ => self.history_actions(),
                }
            }
            Char('[' | ']') if self.focus == History && self.repo.is_some() => {
                self.cycle_order(code == Char(']'))
            }
            Char('e') => self.history_actions(),
            F(2) => self.shortcut(false, "fetch"),
            F(3) => self.shortcut(false, "pull"),
            F(6) => self.shortcut(false, "default-ui"),
            F(8) => self.shortcut(false, "git-path"),
            F(4) | Char('p') => self.shortcut(false, "push"),
            Char('f') if self.repo.is_some() => self.open_hub(crate::hub::Page::Flow),
            Char('r') if self.repo.is_some() => self.open_hub(crate::hub::Page::Reviews),
            Char('s') if self.repo.is_some() => self.open_hub(crate::hub::Page::Server),
            Char('f') => self.git_flow(),
            Char('y') if self.pro => self.shortcut(false, "cherry-pick"),
            Char('r') => self.shortcut(true, "create"),
            Char('w') => self.open_gui(),
            Char('*') if !self.comparison.active() && self.count(Files) > 0 => self.toggle_all(),
            Char('n') => self.next_patch(),
            Char('v') if self.pro && self.focus == Files => self.blame(),

            Char('!') if self.focus == Projects => self.open_diagnostics(),
            Char('u') if self.focus == Projects => self.open_summary(),
            Char('[' | ']' | 'u') if self.focus == Patch => {
                if let Some(index) = self.hunk_index() {
                    let hunks = &self.patch.hunks;
                    let next = match code {
                        Char(']') if self.cursor[3] < hunks[index] => index,
                        Char(']') => (index + 1).min(hunks.len() - 1),
                        Char('[') => index.saturating_sub(1),
                        _ => index,
                    };
                    self.cursor[3] = hunks[next];
                    self.patch.left = 0;
                    if code == Char('u') {
                        if let Err(e) = self.stage_hunk() {
                            self.notice = e;
                        }
                    }
                }
            }
            Char('d') if self.repo.is_some() => self.ask(ShaPair),
            Char('m') if self.focus == History => {
                if let Some(commit) = self.selected_commit() {
                    if commit.parents.is_empty() {
                        self.notice = L::RootCommit.get().into();
                        return false;
                    }
                    let index = commit
                        .parents
                        .iter()
                        .position(|hash| {
                            *hash == self.comparison.a && self.comparison.b == commit.hash
                        })
                        .map_or(0, |i| (i + 1) % commit.parents.len());
                    let total = commit.parents.len();
                    self.comparison = Comparison {
                        a: commit.parents[index].clone(),
                        b: commit.hash.clone(),
                        single: String::new(),
                    };
                    self.cursor[2] = 0;
                    self.update_patch();
                    if self.notice.is_empty() {
                        self.notice = format!(
                            "{}: {}/{total}  M {}",
                            L::Parent,
                            index + 1,
                            L::Next.get().trim()
                        );
                    }
                }
            }
            Char('s') => self.commands.open(true),
            Esc => self.escape(),
            Char('?') | F(1) => self.ask(Help),
            Char('1'..='4') | Tab | BackTab => {
                self.zoom = false;
                self.focus = PANELS[match code {
                    Char(c) => c as usize - '1' as usize,
                    Tab => (i + 1) % 4,
                    _ => (i + 3) % 4,
                }];
                if code == Char('3') && !self.comparison.single.is_empty() {
                    self.reset_comparison();
                }
                if self.focus == History {
                    self.preview_selection();
                }
            }
            Char('t') => self.theme = (self.theme + 1) % git::shell::THEME_COUNT,
            F(7) => self.picker = Some(crate::view::ThemePicker::new(self.theme)),
            F(9) => {
                self.language_picker = Some(if self.auto_language {
                    git::shell::LANGUAGES.len()
                } else {
                    crate::i18n::index()
                })
            }
            F(10) => self.file_tree = !self.file_tree,
            Char('o') => self.pro = !self.pro,
            Char('z') => {
                self.focus = Patch;
                self.zoom = !self.zoom;
            }
            Char('/') | Char('h') => {
                self.zoom = false;
                self.ask(if code == Char('/') {
                    Project
                } else {
                    HistorySearch
                });
            }
            Char('i') if !Path::new(&self.root).join(".git").exists() => {
                self.init_path = self.root.clone();
                self.ask(Init);
            }
            Char('i') => self.ask(InitPath),
            F(11) if self.scanning() => {
                self.scan = None;
                self.notice = L::ScanStopped.get().into();
            }
            F(5) => {
                if let Some(repo) = &self.repo {
                    self.load(repo.path.clone())
                }
                self.rescan();
            }
            Char('c')
                if !self.comparison.active()
                    && self
                        .repo
                        .as_ref()
                        .is_some_and(|r| r.files.iter().any(|f| f.mode == "staged")) =>
            {
                self.ask(CommitMessage)
            }
            Char('l') if self.focus == Projects => self.browse_folders(),
            Char('l') if self.focus == Files => {
                if let Some(file) = self.file() {
                    self.show_history(file.name.clone());
                }
            }
            Char(' ') if self.focus == Projects && self.project_group() => self.scope_group(),
            Char(' ') if self.focus == Projects => self.explorer(),
            Char(' ') if self.focus == History => self.pin(self.cursor[1]),
            Char(' ') if !self.comparison.active() => self.stage(),
            Char(c @ ('a' | 'b')) => {
                self.zoom = false;
                self.focus = History;
                self.compare(c);
            }
            Char('x') if self.comparison.paired() => self.compare('x'),
            Enter => self.activate(),
            Home => self.select(0),
            End => self.select(usize::MAX),
            Up | Char('k') => self.select(current.saturating_sub(1)),
            Down | Char('j') => self.select(current + 1),
            PageUp => self.select(current.saturating_sub(page)),
            PageDown => self.select(current + page),
            Left if self.focus == Projects => self.fold_group(Some(false)),
            Right if self.focus == Projects && self.project_group() => self.fold_group(Some(true)),
            Backspace if self.focus == Projects => self.reset_scope(),
            Left if self.focus == Patch => self.patch.left = self.patch.left.saturating_sub(8),
            Right if self.comparison.active() && self.focus != Patch => self.next_patch(),
            Right if self.focus == Patch => {
                self.patch.left = (self.patch.left + 8).min(u16::MAX as usize)
            }
            _ => {}
        }
        false
    }
    pub fn mouse(&mut self, event: MouseEvent) {
        if self.audit.is_some() {
            return self.audit_mouse(event);
        }
        if self.hub.is_some() && self.commands.step == crate::commands::Step::Closed {
            return self.hub_mouse(event);
        }
        if let Some(menu) = &mut self.tree.menu {
            let pos = Position::new(event.column, event.row);
            let code = match event.kind {
                MouseEventKind::Down(MouseButton::Left) => {
                    match self.targets.iter().find(|(rect, _)| rect.contains(pos)) {
                        Some((_, Target::Menu(index))) => {
                            menu.cursor = *index;
                            KeyCode::Enter
                        }
                        _ => KeyCode::Esc,
                    }
                }
                MouseEventKind::ScrollUp => KeyCode::Up,
                MouseEventKind::ScrollDown => KeyCode::Down,
                _ => return,
            };
            self.explorer_key(code);
            return;
        }
        if self.summary.is_some() {
            return self.summary_mouse(event);
        }
        if self.editor.is_some() {
            return;
        }
        let pos = Position::new(event.column, event.row);
        if self.about {
            if event.kind == MouseEventKind::Down(MouseButton::Left) {
                match self.targets.iter().find(|(rect, _)| rect.contains(pos)) {
                    Some((_, Target::Telegram)) => {
                        self.key(KeyCode::Enter.into());
                    }
                    Some((_, Target::Escape)) => self.about = false,
                    _ => {}
                }
            }
            return;
        }
        if self.language_picker.is_some() {
            match event.kind {
                MouseEventKind::Down(MouseButton::Left) => {
                    if let Some((_, Target::Language(index))) =
                        self.targets.iter().find(|(rect, _)| rect.contains(pos))
                    {
                        self.language_picker = Some(*index);
                        self.key(KeyCode::Enter.into());
                    } else {
                        self.language_picker = None;
                    }
                }
                MouseEventKind::ScrollUp => {
                    self.key(KeyCode::Up.into());
                }
                MouseEventKind::ScrollDown => {
                    self.key(KeyCode::Down.into());
                }
                _ => {}
            }
            return;
        }
        if let Some(picker) = &mut self.picker {
            match event.kind {
                MouseEventKind::Down(MouseButton::Left) => {
                    let target = self.targets.iter().find(|(rect, _)| rect.contains(pos));
                    if let Some((_, Target::Theme(index))) = target {
                        self.theme = *index;
                        self.picker = None;
                    } else if let Some((_, Target::Escape)) = target {
                        self.picker = None;
                    }
                }
                MouseEventKind::ScrollUp => picker.navigate(KeyCode::Up),
                MouseEventKind::ScrollDown => picker.navigate(KeyCode::Down),
                _ => {}
            }
            return;
        }
        if event.kind == MouseEventKind::Down(MouseButton::Left) {
            if let Some((_, target)) = self
                .targets
                .iter()
                .rev()
                .find(|(rect, _)| rect.contains(pos))
                .copied()
            {
                match target {
                    Target::SelectLine(i) => {
                        if let Some(session) = self.commands.session.as_mut() {
                            session.select(i);
                        }
                        return;
                    }
                    Target::Menu(n) => {
                        self.commands.cursor = n;
                        self.command_key(KeyCode::Enter);
                        return;
                    }
                    Target::Field(n) => {
                        self.commands.field = n;
                        return;
                    }
                    Target::Provider(n) => {
                        self.commands.select_provider(n);
                        return;
                    }
                    Target::GitAuto => {
                        self.command_key(KeyCode::F(2));
                        return;
                    }
                    Target::Confirm => {
                        let risk = self.commands.step == crate::commands::Step::Preview
                            && self.commands.warning;
                        self.key(if risk { KeyCode::F(10) } else { KeyCode::Enter }.into());
                        return;
                    }
                    Target::Escape
                        if self.prompt.is_some()
                            || self.commands.step != crate::commands::Step::Closed =>
                    {
                        self.key(KeyCode::Esc.into());
                        return;
                    }
                    _ => {}
                }
            }
            if matches!(self.prompt, Some(Project | HistorySearch)) {
                self.prompt = None;
            }
        }
        if matches!(
            self.commands.step,
            crate::commands::Step::Menu
                | crate::commands::Step::Result
                | crate::commands::Step::Preview
                | crate::commands::Step::Choose
        ) {
            match event.kind {
                MouseEventKind::ScrollUp => self.command_key(KeyCode::Up),
                MouseEventKind::ScrollDown => self.command_key(KeyCode::Down),
                _ => {}
            }
            return;
        }
        if self.prompt.is_some() || self.commands.step != crate::commands::Step::Closed {
            return;
        }
        let Some(&(_, target)) = self
            .targets
            .iter()
            .rev()
            .find(|(rect, _)| rect.contains(pos))
        else {
            return;
        };
        match event.kind {
            MouseEventKind::Down(MouseButton::Right) => {
                if let Target::Row(Projects, row)
                | Target::ProjectScope(row)
                | Target::ProjectFold(row) = target
                {
                    self.focus = Projects;
                    self.select(row);
                    self.explorer();
                } else if let Target::Row(Files, row) = target {
                    if self.comparison.active() {
                        self.history_actions();
                        return;
                    }
                    self.focus = Files;
                    self.select(row);
                    self.commands.file_actions(self.pro);
                } else if let Target::HistoryTag(row, i) = target {
                    self.tag_actions(row, i);
                } else if let Target::Row(History, row) | Target::Pin(row) = target {
                    self.focus = History;
                    self.select(row);
                    self.history_actions();
                }
            }
            MouseEventKind::Down(MouseButton::Left) => match target {
                Target::SummaryKey(_) => self.open_summary(),
                Target::About => {
                    self.key(KeyCode::F(12).into());
                }
                Target::Telegram => {}
                Target::Languages => {
                    self.key(KeyCode::F(9).into());
                }
                Target::Language(_) => {}
                Target::Themes => {
                    self.key(KeyCode::F(7).into());
                }
                Target::GitPath => {
                    self.key(KeyCode::F(8).into());
                }
                Target::GitAuto => {}
                Target::Theme(_)
                | Target::Menu(_)
                | Target::Field(_)
                | Target::Provider(_)
                | Target::Confirm
                | Target::SelectLine(_) => {}
                Target::HistoryOrder => self.cycle_order(true),
                Target::HistoryMenu => {
                    self.focus = History;
                    self.history_actions();
                }
                Target::HistoryTag(row, i) => self.tag_actions(row, i),
                Target::Pin(n) => self.pin(n),
                Target::Diagnostics => self.open_diagnostics(),
                Target::ProjectFold(n) => {
                    self.focus = Projects;
                    self.select(n);
                    self.fold_group(None);
                }
                Target::ProjectScope(n) => {
                    self.focus = Projects;
                    self.select(n);
                    self.scope_group();
                }
                Target::Check(n) => {
                    self.focus = Files;
                    self.select(n);
                    self.stage();
                }
                Target::Escape => self.escape(),
                Target::Sync(key) => {
                    self.key(KeyCode::F(key).into());
                }
                Target::FileView(tree) => self.file_tree = tree,
                Target::Key(' ') if self.focus == Projects && self.project_group() => {
                    self.scope_group()
                }
                Target::Key(' ') if self.focus == Projects => self.explorer(),
                Target::Key('e') => self.explorer(),
                Target::Key(' ') if !self.comparison.active() => self.stage(),
                Target::Key('u') => {
                    self.focus = Patch;
                    self.key(KeyCode::Char('u').into());
                }
                Target::Key(c) => {
                    self.key(KeyCode::Char(c).into());
                }
                Target::Focus(p) => self.focus = p,
                Target::Row(p, row) => {
                    self.focus = p;
                    self.select(row);
                    if p == Projects {
                        self.activate();
                    }
                }
            },
            MouseEventKind::ScrollUp | MouseEventKind::ScrollDown => {
                let target = match target {
                    Target::ProjectScope(_) | Target::ProjectFold(_) => Target::Focus(Projects),
                    Target::HistoryTag(..) => Target::Focus(History),
                    other => other,
                };
                if let Target::Focus(panel) | Target::Row(panel, _) = target {
                    self.focus = panel;
                    let delta = if event.kind == MouseEventKind::ScrollUp {
                        -3
                    } else {
                        3
                    };
                    self.select(self.cursor[panel as usize].saturating_add_signed(delta));
                }
            }
            _ => {}
        }
    }
}
