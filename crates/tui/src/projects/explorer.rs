mod browse;
use super::{App, Panel, Tree, L};
use browse::{Browser, Choice};
use crossterm::event::KeyCode;
use egit_core::shell::{self, ExplorerMode as Mode, ExplorerOrder as Order};
use std::path::{Path, PathBuf};

fn key(path: &Path) -> PathBuf {
    #[cfg(windows)]
    {
        PathBuf::from(
            path.to_string_lossy()
                .trim_start_matches(r"\\?\")
                .to_lowercase(),
        )
    }
    #[cfg(not(windows))]
    path.into()
}

fn marked(paths: &[String], target: &Path) -> bool {
    let target = key(target);
    paths.iter().any(|p| key(Path::new(p)) == target)
}

fn toggle(paths: &mut Vec<String>, target: &Path) {
    if marked(paths, target) {
        paths.retain(|p| key(Path::new(p)) != key(target));
    } else {
        paths.push(target.to_string_lossy().into_owned());
    }
}

impl Tree {
    pub fn restore(&mut self) {
        self.persist = true;
        self.exclusions = egit_core::catalog::Exclusions::load();
        self.settings = shell::explorer_load().unwrap_or_default();
        self.closed = self
            .settings
            .closed
            .iter()
            .map(|s| key(Path::new(s)))
            .collect();
    }
    pub fn includes(&self, root: &str, path: &str) -> bool {
        if !self.exclusions.show && self.exclusions.excluded(root, path) {
            return false;
        }
        let marks = match self.settings.mode {
            Mode::Folders => return true,
            Mode::Roots => &self.settings.roots,
            Mode::Stars => &self.settings.stars,
        };
        let target = key(Path::new(path));
        marks.iter().any(|s| target.starts_with(key(Path::new(s))))
    }
    pub fn badge(&self, path: &Path) -> &'static str {
        if marked(&self.settings.stars, path) {
            "★ "
        } else if marked(&self.settings.roots, path) {
            "◆ "
        } else {
            ""
        }
    }
    pub fn feed(&self) -> bool {
        self.settings.order == Order::Feed
    }
    pub fn sorted_by_activity(&self) -> bool {
        self.settings.order != Order::Name
    }
    pub fn lines(&self, mut i: usize, max: usize) -> String {
        let mut lines = Vec::new();
        while let Some(parent) = self.rows[i].parent {
            if lines.len() == max {
                break;
            }
            let last = self.rows[i].last;
            lines.push(match (lines.is_empty(), last) {
                (true, true) => "└╌",
                (true, false) => "├╌",
                (false, true) => "  ",
                (false, false) => "╎ ",
            });
            i = parent;
        }
        lines.into_iter().rev().collect()
    }
    pub(super) fn fold_key(path: &Path) -> PathBuf {
        key(path)
    }
}

#[derive(Clone)]
enum Action {
    Browse(Choice),
    Mode(Mode),
    Order(Order),
    Favorite,
    Root,
    Fold(bool),
    Summary,
    Audit(PathBuf),
    Branches,
    Command(&'static str),
    Switch(String),
    View(Panel),
    Scope,
    Hide,
    ShowExcluded,
    Rules,
    Rule(String),
}

pub struct Menu {
    browser: Option<Browser>,
    pub cursor: usize,
    pub title: L,
    pub path: PathBuf,
    pub labels: Vec<String>,
    actions: Vec<Action>,
    folder: bool,
}

impl Menu {
    fn push(&mut self, label: impl ToString, checked: bool, action: Action) {
        self.labels.push(format!(
            "{}{}",
            if checked { "✓ " } else { "  " },
            label.to_string()
        ));
        self.actions.push(action);
    }
}

impl App {
    pub(super) fn save_explorer(&mut self) {
        let tree = &mut self.tree;
        if !tree.persist {
            return;
        }
        tree.settings.closed = tree
            .closed
            .iter()
            .map(|s| s.to_string_lossy().into_owned())
            .collect();
        tree.settings.closed.sort();
        if let Err(e) = shell::explorer_save(&tree.settings) {
            self.notice = e;
        }
    }
    pub(crate) fn explorer(&mut self) {
        if self.tree.persist {
            if let Some(saved) = shell::explorer_load() {
                if self.tree.settings.roots != saved.roots {
                    let old = self.project_path().map(Path::to_owned);
                    self.tree.settings.roots = saved.roots;
                    self.filter(Panel::Projects);
                    if let Some(path) = old {
                        self.project_cursor(&path);
                    }
                }
            }
        }
        self.focus = Panel::Projects;
        let path = self
            .project_path()
            .unwrap_or(Path::new(&self.root))
            .to_owned();
        let mut menu = Menu {
            browser: None,
            cursor: 0,
            path,
            title: L::Explorer,
            labels: vec![],
            actions: vec![],
            folder: self.project_folder(),
        };
        let settings = &self.tree.settings;
        let starred = marked(&settings.stars, &menu.path);
        let root = marked(&settings.roots, &menu.path);
        menu.push(
            if starred { L::DropStar } else { L::AddStar },
            starred,
            Action::Favorite,
        );
        menu.push(
            if root { L::DropRoot } else { L::AddRoot },
            root,
            Action::Root,
        );
        if self.selected_project().is_some() {
            menu.push(L::Branches, false, Action::Branches);
            menu.push(L::History, false, Action::View(Panel::History));
            menu.push(L::Files, false, Action::View(Panel::Files));
            if self.pro {
                menu.push(L::Worktrees, false, Action::Command("worktrees"));
                menu.push(L::NewTree, false, Action::Command("worktree"));
            }
        }
        if self.project_group() {
            menu.push(
                if self.tree.scope.is_some() {
                    L::AllGroups
                } else {
                    L::SelectGroup
                },
                false,
                Action::Scope,
            );
        }
        menu.push(L::GroupTitle, false, Action::Summary);
        menu.push(L::Audit, false, Action::Audit(menu.path.clone()));
        if key(&menu.path) != key(Path::new(&self.root)) {
            menu.push(
                L::AuditWorkspace,
                false,
                Action::Audit(self.root.clone().into()),
            );
        }
        menu.push(
            format!("L  {}", L::BrowseFolders),
            false,
            Action::Browse(Choice::Local),
        );
        for (label, mode) in [
            (L::AllFolders, Mode::Folders),
            (L::ProjectRoots, Mode::Roots),
            (L::Favorites, Mode::Stars),
        ] {
            menu.push(label, settings.mode == mode, Action::Mode(mode));
        }
        for (label, order) in [
            (L::ByName, Order::Name),
            (L::ByRecent, Order::Recent),
            (L::RecentFeed, Order::Feed),
        ] {
            menu.push(label, settings.order == order, Action::Order(order));
        }
        menu.push(L::FoldAll, false, Action::Fold(true));
        menu.push(L::UnfoldAll, false, Action::Fold(false));
        let rules = &self.tree.exclusions;
        if self.selected_project().is_some() {
            let hidden = rules.hidden(&menu.path.to_string_lossy());
            menu.push(
                if hidden { L::RestoreRepo } else { L::HideRepo },
                false,
                Action::Hide,
            );
        }
        menu.push(L::ShowExcluded, rules.show, Action::ShowExcluded);
        menu.push(L::ExcludeNames, false, Action::Rules);
        self.tree.menu = Some(menu);
    }
    pub(crate) fn explorer_key(&mut self, keycode: KeyCode) {
        use KeyCode::*;
        let Some(mut menu) = self.tree.menu.take() else {
            return;
        };
        if menu.browser.is_some() && self.browse_key(&mut menu, keycode) {
            self.tree.menu = Some(menu);
            return;
        }
        let last = menu.actions.len().saturating_sub(1);
        match keycode {
            Esc | Left => return,
            Home => menu.cursor = 0,
            End => menu.cursor = last,
            PageUp => menu.cursor = menu.cursor.saturating_sub(8),
            PageDown => menu.cursor = (menu.cursor + 8).min(last),
            Up | Char('k') => menu.cursor = menu.cursor.saturating_sub(1),
            Down | Char('j') | Tab => menu.cursor = (menu.cursor + 1).min(last),
            Enter | Right => {
                let action = menu.actions[menu.cursor].clone();
                self.explorer_action(menu, action);
                return;
            }
            _ => {}
        }
        self.tree.menu = Some(menu);
    }
    fn explorer_action(&mut self, mut menu: Menu, action: Action) {
        let path = menu.path.to_string_lossy().into_owned();
        self.project_cursor(&menu.path);
        match action {
            Action::Browse(choice) => return self.browse_action(menu, choice),
            Action::Mode(mode) => {
                self.tree.settings.mode = mode;
                self.tree.scope = None;
            }
            Action::Order(order) => self.tree.settings.order = order,
            Action::Favorite => toggle(&mut self.tree.settings.stars, &menu.path),
            Action::Root => toggle(&mut self.tree.settings.roots, &menu.path),
            Action::Rules => {
                menu.labels.clear();
                menu.actions.clear();
                menu.cursor = 0;
                menu.title = L::ExcludeNames;
                let names = &self.tree.exclusions.names;
                let mut options = names.clone();
                if let Ok(relative) = menu.path.strip_prefix(&self.root) {
                    for name in relative.iter().filter_map(|n| n.to_str()) {
                        if !options.iter().any(|n| n == name) {
                            options.push(name.to_owned());
                        }
                    }
                }
                for name in options {
                    menu.push(&name, names.contains(&name), Action::Rule(name.clone()));
                }
                if menu.actions.is_empty() {
                    self.notice = L::NoMatches.get().into();
                } else {
                    self.tree.menu = Some(menu);
                }
                return;
            }
            Action::Hide | Action::ShowExcluded | Action::Rule(_) => {
                let mut rules = if self.tree.persist {
                    egit_core::catalog::Exclusions::load()
                } else {
                    self.tree.exclusions.clone()
                };
                match action {
                    Action::Hide => rules.toggle(&path),
                    Action::ShowExcluded => rules.show = !rules.show,
                    Action::Rule(name) => {
                        if rules.names.contains(&name) {
                            rules.names.retain(|n| *n != name);
                        } else {
                            rules.names.push(name);
                        }
                    }
                    _ => unreachable!(),
                }
                if self.tree.persist {
                    if let Err(error) = rules.save() {
                        self.notice = error;
                        return;
                    }
                    self.scan = None;
                    self.rescan();
                }
                self.tree.exclusions = rules;
                self.filter(Panel::Projects);
                self.project_cursor(&menu.path);
                return;
            }
            Action::Fold(close) => {
                if close {
                    let paths = self
                        .tree
                        .rows
                        .iter()
                        .filter(|row| row.closed().is_some())
                        .map(|row| key(row.path(&self.projects)))
                        .collect::<Vec<_>>();
                    self.tree.folded().extend(paths);
                } else {
                    let scope = key(self.tree.scope.as_deref().unwrap_or(Path::new(&self.root)));
                    self.tree.folded().retain(|p| !p.starts_with(&scope));
                }
            }
            Action::Audit(root) => {
                match root.into_os_string().into_string() {
                    Ok(path) => self.audit = Some(crate::audit::Audit::start(path)),
                    Err(_) => self.notice = L::Utf8.to_string(),
                }
                return;
            }
            Action::Summary | Action::Scope => {
                if self.project_path() != Some(&menu.path) || self.project_folder() != menu.folder {
                    return;
                }
                return if matches!(action, Action::Summary) {
                    self.open_summary()
                } else {
                    self.scope_group()
                };
            }
            Action::View(_) | Action::Branches | Action::Command(_) => {
                self.load(path.clone());
                let Some(repo) = self.repo.as_ref().filter(|r| r.path == path) else {
                    return;
                };
                if let Action::Command(op) = action {
                    return self.shortcut(false, op);
                }
                if let Action::View(panel) = action {
                    self.focus = panel;
                    return;
                }
                let refs = match egit_core::action(&path, "branches", "") {
                    Err(e) => {
                        self.notice = e;
                        return;
                    }
                    Ok(s) => s,
                };
                menu.title = L::Branches;
                menu.labels.clear();
                menu.actions.clear();
                menu.cursor = 0;
                for name in refs.lines().filter(|s| !s.is_empty()) {
                    menu.push(name, name == repo.branch, Action::Switch(name.to_string()));
                }
                if menu.actions.is_empty() {
                    self.notice = L::NoMatches.get().into();
                } else {
                    self.tree.menu = Some(menu);
                }
                return;
            }
            Action::Switch(name) => {
                if self
                    .repo
                    .as_ref()
                    .is_some_and(|r| r.path == path && r.branch != name)
                {
                    self.shortcut(false, "switch");
                    if self.commands.step == crate::commands::Step::Form {
                        self.commands.fields[0] = name;
                        self.command_key(KeyCode::Enter);
                    }
                }
                return;
            }
        }
        self.save_explorer();
        self.filter(Panel::Projects);
        self.project_cursor(&menu.path);
    }
}
