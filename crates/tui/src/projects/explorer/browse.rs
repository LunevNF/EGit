use super::{key, Action, App, KeyCode, Menu, Path, PathBuf, L};
use crate::{app::Prompt, commands::profiles, i18n};
use egit_core::catalog::Project;
use egit_core::{catalog, RemoteCatalog, RemoteRepo};
use std::collections::HashSet;
use std::collections::{BTreeMap, BTreeSet};
use std::sync::mpsc::{self, Receiver, TryRecvError};

#[derive(Clone, Copy)]
pub(super) enum Edit {
    Folder,
    Path,
    Search,
}

#[derive(Clone)]
pub(super) enum Choice {
    Local,
    Parent,
    Directory(PathBuf),
    Edit(Edit),
    Init,
    Open,
    Clone,
    Providers,
    Login,
    Provider(String),
    Protocol,
    Group(String),
    Repo(String),
    More,
}

#[derive(Default)]
struct Remote {
    provider: String,
    ssh: bool,
    namespace: String,
    query: String,
    loaded: u32,
    groups: BTreeSet<String>,
    repos: BTreeMap<String, RemoteRepo>,
    more: bool,
    pending: Option<Receiver<Result<RemoteCatalog, String>>>,
}

impl Remote {
    fn request(&mut self) {
        if self.pending.is_some() {
            return;
        }
        let (tx, rx) = mpsc::channel();
        self.pending = Some(rx);
        let provider = self.provider.clone();
        let page = self.loaded + 1;
        i18n::spawn(move || {
            let _ = tx.send(egit_core::remote_catalog(&provider, page));
        });
    }
    fn receive(&mut self, data: RemoteCatalog) {
        self.more = data.more;
        self.loaded += 1;
        self.groups.extend(data.groups);
        for repo in data.repos {
            self.repos.insert(repo.path.clone(), repo);
        }
    }

    fn entries(&self) -> Vec<(String, Choice)> {
        let mut result = vec![];
        let mut subgroups = BTreeSet::new();
        let prefix = if self.namespace.is_empty() {
            String::new()
        } else {
            format!("{}/", self.namespace)
        };
        let query = self.query.trim().to_lowercase();
        if query.is_empty() {
            for group in &self.groups {
                if let Some(sub) = group
                    .strip_prefix(&prefix)
                    .and_then(|v| v.split('/').next())
                    .filter(|v| !v.is_empty())
                {
                    subgroups.insert(sub);
                }
            }
        }
        let mut repos = vec![];
        for name in self.repos.keys() {
            let Some(relative) = name.strip_prefix(&prefix) else {
                continue;
            };
            if !query.is_empty() {
                if name.to_lowercase().contains(&query) {
                    repos.push((name.clone(), Choice::Repo(name.clone())));
                }
            } else if let Some((sub, _)) = relative.split_once('/') {
                subgroups.insert(sub);
            } else {
                repos.push((relative.to_owned(), Choice::Repo(name.clone())));
            }
        }
        for sub in subgroups {
            result.push((format!("{sub}/"), Choice::Group(format!("{prefix}{sub}"))));
        }
        result.extend(repos);
        result
    }
}

#[derive(Default)]
pub(super) struct Browser {
    selecting: bool,
    remote: Option<Remote>,
    edit: Option<Edit>,
    text: String,
    error: String,
}

fn repository(path: &Path) -> bool {
    path.join(".git").exists() || (path.join("HEAD").is_file() && path.join("objects").is_dir())
}

// Keep the scanner's routes to nested repositories. Probe immediate child markers
// as well, so a repository created after the last scan can still be opened.
fn visible_folders(
    path: &Path,
    projects: &[Project],
    roots: &[String],
) -> Result<Vec<String>, String> {
    let mut listing = catalog::folders(&path.to_string_lossy())?;
    if !path.ancestors().any(repository) {
        return Ok(listing);
    }
    let parent = key(path);
    let mut routes = HashSet::new();
    for target in projects.iter().map(|p| &p.path).chain(roots) {
        let dir = key(Path::new(target));
        if let Some(part) = dir
            .strip_prefix(&parent)
            .ok()
            .and_then(|p| p.components().next())
        {
            routes.insert(parent.join(part));
        }
    }
    listing.retain(|p| routes.contains(&key(Path::new(p))) || repository(Path::new(p)));
    Ok(listing)
}

impl Menu {
    fn add(&mut self, label: impl ToString, choice: Choice) {
        self.push(label, false, Action::Browse(choice));
    }

    fn directory(&mut self, path: PathBuf, projects: &[Project], roots: &[String]) {
        let listing = visible_folders(&path, projects, roots);
        if let Err(error) = &listing {
            if let Some(browser) = self.browser.as_mut() {
                browser.error = error.clone();
                return;
            }
        }
        let prev = std::mem::replace(&mut self.path, path);
        self.title = L::BrowseFolders;
        self.browser = Some(Browser::default());
        self.labels.clear();
        self.actions.clear();
        self.cursor = 0;
        self.add(L::GoToPath, Choice::Edit(Edit::Path));
        if self.path.parent().is_some() {
            self.add(L::ParentFolder, Choice::Parent);
        }
        let items = match listing {
            Ok(items) => items,
            Err(e) => {
                self.browser.as_mut().unwrap().error = e;
                return;
            }
        };
        self.add(L::OpenFolder, Choice::Open);
        self.add(L::Subfolder, Choice::Edit(Edit::Folder));
        if !repository(&self.path) {
            self.add(L::Init.get().trim(), Choice::Init);
        }
        self.add(L::CloneUrl, Choice::Clone);
        self.add(L::RemoteCatalog, Choice::Providers);
        for item in items {
            let dir = PathBuf::from(item);
            let name = dir.file_name().unwrap_or_default().to_string_lossy();
            if dir == prev {
                self.cursor = self.labels.len();
            }
            self.add(format!("{name}/"), Choice::Directory(dir));
        }
    }

    fn providers(&mut self) {
        self.title = L::Service;
        self.browser = Some(Browser {
            selecting: true,
            ..Default::default()
        });
        self.actions.clear();
        self.labels.clear();
        self.cursor = 0;
        for profile in profiles() {
            let state = if profile.connected {
                L::ConnectedHint
            } else {
                L::Disconnected
            };
            self.add(
                format!("{}  {state}  {}", profile.caption(), profile.server_hint()),
                Choice::Provider(profile.id),
            );
        }
        self.add(L::Login, Choice::Login);
    }

    fn render_catalog(&mut self) {
        let remote = self.browser.as_ref().unwrap().remote.as_ref().unwrap();
        let protocol = if remote.ssh { "SSH" } else { "HTTPS" };
        let entries = remote.entries();
        let group = !remote.namespace.is_empty();
        let loading = remote.pending.is_some();
        let more = remote.more || remote.loaded == 0;
        let query = remote.query.clone();
        self.title = L::RemoteCatalog;
        self.actions.clear();
        self.labels.clear();
        self.cursor = 0;
        if group {
            self.add(L::ParentFolder, Choice::Parent);
        }
        self.add(
            format!("{}: {protocol}", L::CloneProtocol),
            Choice::Protocol,
        );
        self.add(
            format!("{}  {query}", L::FilterRepos),
            Choice::Edit(Edit::Search),
        );
        if loading {
            self.add(L::RemoteWait, Choice::More);
        } else if more {
            self.add(L::MoreRepos, Choice::More);
        }
        if entries.is_empty() && !loading {
            self.add(L::NoMatches, Choice::Edit(Edit::Search));
        }
        for (name, cmd) in entries {
            self.add(name, cmd);
        }
    }

    pub fn loading(&self) -> bool {
        self.browser
            .as_ref()
            .and_then(|b| b.remote.as_ref())
            .is_some_and(|r| r.pending.is_some())
    }
    pub fn paste(&mut self, text: &str) {
        if let Some(b) = self.browser.as_mut().filter(|b| b.edit.is_some()) {
            b.text.push_str(text);
        }
    }
    pub fn context(&self) -> String {
        if let Some(remote) = self.browser.as_ref().and_then(|b| b.remote.as_ref()) {
            return format!(
                "{}  {}",
                remote.provider,
                if remote.namespace.is_empty() {
                    L::AllRepos.get()
                } else {
                    &remote.namespace
                }
            );
        }
        self.path.to_string_lossy().into_owned()
    }
    pub fn editing(&self) -> Option<String> {
        let b = self.browser.as_ref()?;
        let label = match b.edit? {
            Edit::Folder => L::Subfolder,
            Edit::Path => L::GoToPath,
            Edit::Search => L::FilterRepos,
        };
        Some(format!("{label}: {}_", b.text))
    }
    pub fn error(&self) -> Option<&str> {
        self.browser
            .as_ref()
            .map(|b| b.error.as_str())
            .filter(|s| !s.is_empty())
    }
    fn enter_text(&mut self, edit: Edit, projects: &[Project], roots: &[String]) {
        let b = self.browser.as_mut().unwrap();
        let text = b.text.clone();
        let next = match edit {
            Edit::Folder => {
                catalog::create_folder(&self.path.to_string_lossy(), &text).map(PathBuf::from)
            }
            Edit::Path if PathBuf::from(text.trim()).is_absolute() => {
                Ok(PathBuf::from(text.trim()))
            }
            Edit::Path => Err(L::FolderMissing.get().to_owned()),
            Edit::Search => {
                b.remote.as_mut().unwrap().query = text;
                b.edit = None;
                self.render_catalog();
                return;
            }
        };
        match next {
            Ok(path) => self.directory(path, projects, roots),
            Err(error) => b.error = error,
        }
    }
}

impl App {
    pub(crate) fn browse_folders(&mut self) {
        self.explorer();
        let menu = self.tree.menu.as_mut().unwrap();
        menu.directory(menu.path.clone(), &self.projects, &self.tree.settings.roots);
    }

    pub(crate) fn poll_catalog(&mut self) {
        let Some(menu) = &mut self.tree.menu else {
            return;
        };
        let Some(b) = &mut menu.browser else { return };
        let Some(remote) = &mut b.remote else { return };
        let Some(rx) = &remote.pending else { return };
        let result = match rx.try_recv() {
            Ok(result) => result,
            Err(TryRecvError::Empty) => return,
            Err(TryRecvError::Disconnected) => Err(L::Error.get().to_owned()),
        };
        remote.pending = None;
        match result {
            Ok(page) => {
                remote.receive(page);
                b.error.clear();
            }
            Err(error) => b.error = error,
        }
        menu.render_catalog();
    }

    pub(super) fn browse_key(&mut self, menu: &mut Menu, key: KeyCode) -> bool {
        use KeyCode::*;
        let b = menu.browser.as_mut().unwrap();
        if let Some(edit) = b.edit {
            b.error.clear();
            match key {
                Esc => b.edit = None,
                Char(c) if !c.is_control() => b.text.push(c),
                Backspace => {
                    b.text.pop();
                }
                Enter => menu.enter_text(edit, &self.projects, &self.tree.settings.roots),
                _ => {}
            }
            return true;
        }
        if key == Esc || key == Left || key == Backspace {
            if let Some(remote) = &mut b.remote {
                if !remote.namespace.is_empty() {
                    remote.namespace = remote
                        .namespace
                        .rsplit_once('/')
                        .map_or(String::new(), |(parent, _)| parent.into());
                    remote.query.clear();
                    menu.render_catalog();
                } else {
                    menu.providers();
                }
            } else if b.selecting {
                menu.directory(menu.path.clone(), &self.projects, &self.tree.settings.roots);
            } else if key == Esc {
                return false;
            } else if let Some(parent) = menu.path.parent() {
                menu.directory(parent.to_owned(), &self.projects, &self.tree.settings.roots);
            }
            return true;
        }
        false
    }

    pub(super) fn browse_action(&mut self, mut menu: Menu, choice: Choice) {
        match choice {
            Choice::Local => {
                menu.directory(menu.path.clone(), &self.projects, &self.tree.settings.roots)
            }
            Choice::Directory(path) => {
                menu.directory(path, &self.projects, &self.tree.settings.roots)
            }
            Choice::Parent => {
                self.browse_key(&mut menu, KeyCode::Left);
            }
            Choice::Edit(edit) => {
                let b = menu.browser.as_mut().unwrap();
                b.error.clear();
                b.edit = Some(edit);
                b.text = match edit {
                    Edit::Search => b.remote.as_ref().unwrap().query.clone(),
                    _ => String::new(),
                };
            }
            Choice::Providers => menu.providers(),
            Choice::Provider(provider) => {
                let mut remote = Remote {
                    provider,
                    ..Default::default()
                };
                remote.request();
                menu.browser.as_mut().unwrap().remote = Some(remote);
                menu.render_catalog();
            }
            Choice::Login => {
                self.shortcut(true, "login");
                return;
            }
            Choice::Protocol | Choice::More | Choice::Group(_) => {
                let b = menu.browser.as_mut().unwrap();
                let remote = b.remote.as_mut().unwrap();
                b.error.clear();
                match choice {
                    Choice::Protocol => remote.ssh = !remote.ssh,
                    Choice::Group(group) => remote.namespace = group,
                    _ => remote.request(),
                }
                menu.render_catalog();
            }
            Choice::Open => return self.open_directory(menu.path.to_string_lossy().into_owned()),
            Choice::Init => {
                self.init_path = menu.path.to_string_lossy().into_owned();
                self.ask(Prompt::Init);
                self.input = "main".into();
                self.tree.returning = Some(menu);
                return;
            }
            Choice::Repo(_) | Choice::Clone => {
                let mut destination = menu.path.clone();
                let mut url = String::new();
                let mut identity = None;
                if let Choice::Repo(path) = choice {
                    let b = menu.browser.as_mut().unwrap();
                    let remote = b.remote.as_ref().unwrap();
                    let repo = &remote.repos[&path];
                    let selected = if remote.ssh { &repo.ssh } else { &repo.https };
                    let name = path.rsplit('/').next().unwrap_or_default();
                    if egit_core::validate_remote(selected).is_err() || !valid_component(name) {
                        b.error = L::UnavailableUrl.get().into();
                        menu.render_catalog();
                        self.tree.menu = Some(menu);
                        return;
                    }
                    destination.push(name);
                    url.clone_from(selected);
                    identity = Some((remote.provider.clone(), url.clone()));
                }
                self.shortcut(false, "clone");
                self.commands.clone_account = identity;
                self.commands.field = usize::from(!url.is_empty());
                self.commands.fields[0] = url;
                self.commands.fields[1] = destination.to_string_lossy().into_owned();
                self.tree.returning = Some(menu);
                return;
            }
        }
        self.tree.menu = Some(menu);
    }
}

fn valid_component(name: &str) -> bool {
    !matches!(name, "" | "." | "..")
        && !name.eq_ignore_ascii_case(".git")
        && !name.contains(['\\', '/', ':'])
        && !name.chars().any(char::is_control)
}
#[cfg(test)]
mod tests {
    use super::*;
    use crate::{commands::Step, snapshot};
    use std::{
        env, fs,
        time::{SystemTime, UNIX_EPOCH},
    };
    use KeyCode::*;

    fn choose(app: &mut App, label: &str) {
        let menu = app.tree.menu.as_mut().unwrap();
        menu.cursor = menu
            .labels
            .iter()
            .position(|v| v.trim() == label)
            .unwrap_or_else(|| panic!("{} {:?}", label, menu.labels));
        app.key(Enter.into());
    }
    fn remote_repo(path: &str) -> RemoteRepo {
        RemoteRepo {
            path: path.into(),
            https: format!("https://example.org/{path}.git"),
            ssh: format!("git@example.org:{path}.git"),
        }
    }
    #[test]
    fn hide_repository_contents_but_keep_nested_routes_and_empty_marked_projects() {
        let base = env::temp_dir().join(format!(
            "egit-visible-{}-{}",
            std::process::id(),
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let repo = base.join("root");
        let nested = repo.join("group/tools/sdk");
        let marked = repo.join("group/empty");
        for name in [
            ".git",
            "src",
            "build",
            "group/cache",
            "group/tools/sdk/.git",
            "group/empty",
            "new/.git",
        ] {
            fs::create_dir_all(repo.join(name)).unwrap();
        }
        let ordinary = base.join("empty");
        fs::create_dir(&ordinary).unwrap();
        let projects = [&repo, &nested].map(|p| Project {
            path: p.to_string_lossy().into_owned(),
            name: p.file_name().unwrap().to_string_lossy().into_owned(),
            kind: "repository".into(),
            provider: None,
            activity: 0,
            branch: "main".into(),
        });
        let roots = [&repo, &marked].map(|p| p.to_string_lossy().into_owned());
        let names = |dir: &Path| {
            visible_folders(dir, &projects, &roots)
                .unwrap()
                .into_iter()
                .map(|p| {
                    PathBuf::from(p)
                        .file_name()
                        .unwrap()
                        .to_string_lossy()
                        .into_owned()
                })
                .collect::<Vec<_>>()
        };
        assert_eq!(names(&base), ["empty", "root"]);
        assert_eq!(names(&repo), ["group", "new"]);
        assert_eq!(names(&repo.join("group")), ["empty", "tools"]);
        let mut app = App::new(base.to_string_lossy().into_owned());
        app.tree.settings.roots = roots.to_vec();
        app.scanned(Ok(projects.to_vec()));
        assert_eq!(app.tree.matches, 2);
        let frame = snapshot(&mut app, 180, 48).unwrap();
        assert!(frame.contains("empty") && frame.contains("sdk"), "{frame}");
        for name in [
            "group/tools/sdk/.git",
            "group/tools/sdk",
            "group/tools",
            "group/cache",
            "group/empty",
            "group",
            ".git",
            "src",
            "build",
            "new/.git",
            "new",
        ] {
            fs::remove_dir(repo.join(name)).unwrap();
        }
        fs::remove_dir(ordinary).unwrap();
        fs::remove_dir(repo).unwrap();
        fs::remove_dir(base).unwrap();
    }
    #[test]
    fn folders_without_git_support_safe_creation_init_and_clone_forms() {
        i18n::select("ru");
        let base = env::temp_dir().join(format!(
            "egit-folder-picker-{}-{}",
            std::process::id(),
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir(&base).unwrap();
        let mut app = App::new(base.to_string_lossy().into_owned());
        app.key(Char('l').into());
        choose(&mut app, "Создать подпапку");
        app.tree.menu.as_mut().unwrap().paste("../escape");
        app.key(Enter.into());
        assert!(app.tree.menu.as_ref().unwrap().error().is_some());
        app.key(Esc.into());
        choose(&mut app, "Создать подпапку");
        app.tree.menu.as_mut().unwrap().paste("Каталог");
        app.key(Enter.into());
        let target = base.join("Каталог");
        assert_eq!(app.tree.menu.as_ref().unwrap().path, target);
        choose(&mut app, "Создать Git");
        assert_eq!(app.prompt, Some(Prompt::Init));
        assert_eq!(app.input, "main");
        app.key(Esc.into());
        choose(&mut app, "Клонировать по URL");
        assert_eq!(PathBuf::from(&app.commands.fields[1]), target);
        app.commands.fields[0] = "https://example.org/group/repo.git".into();
        app.key(Enter.into());
        assert!(app.commands.step == Step::Form);
        assert!(app.commands.submits("clone"));
        app.key(Esc.into());
        app.key(Left.into());
        choose(&mut app, "Каталог/");
        for (w, h) in [(26, 8), (80, 25), (150, 40)] {
            let frame = snapshot(&mut app, w, h).unwrap();
            assert!(frame.contains("Каталог"), "{frame}");
        }
        assert!(!target.join(".git").exists());
        fs::remove_dir(target).unwrap();
        fs::remove_dir(base).unwrap();
    }
    #[test]
    fn subgroup_selection_binds_full_alias_and_returns_to_same_group() {
        i18n::select("en");
        let mut app = App::new(env::temp_dir().to_string_lossy().into_owned());
        app.explorer();
        let (tx, rx) = mpsc::channel();
        let menu = app.tree.menu.as_mut().unwrap();
        let mut remote = Remote {
            provider: "gitlab:office".into(),
            ..Default::default()
        };
        remote.receive(RemoteCatalog {
            repos: vec![remote_repo("org/ui/test")],
            groups: vec!["org/ui".into()],
            more: true,
        });
        remote.pending = Some(rx);
        menu.browser = Some(Browser {
            remote: Some(remote),
            ..Default::default()
        });
        menu.render_catalog();
        tx.send(Ok(RemoteCatalog {
            repos: vec![remote_repo("org/api/test")],
            groups: vec![],
            more: false,
        }))
        .unwrap();
        app.poll_catalog();
        choose(&mut app, "org/");
        choose(&mut app, "api/");
        choose(&mut app, "Clone protocol: HTTPS");
        choose(&mut app, "test");
        assert!(app.commands.step == Step::Form);
        assert_eq!(app.commands.fields[0], "git@example.org:org/api/test.git");
        assert_eq!(
            app.commands.clone_account.as_ref().unwrap().0,
            "gitlab:office"
        );
        assert_eq!(
            PathBuf::from(&app.commands.fields[1]),
            env::temp_dir().join("test")
        );
        app.key(Esc.into());
        assert!(app
            .tree
            .menu
            .as_ref()
            .unwrap()
            .context()
            .contains("org/api"));
        app.key(Left.into());
        choose(&mut app, "Find in loaded repositories");
        app.tree.menu.as_mut().unwrap().paste("ui/test");
        app.key(Enter.into());
        let menu = app.tree.menu.as_ref().unwrap();
        assert!(menu
            .labels
            .iter()
            .any(|label| label.ends_with("org/ui/test")));
        assert!(!menu
            .labels
            .iter()
            .any(|label| label.ends_with("org/api/test")));
    }
}
