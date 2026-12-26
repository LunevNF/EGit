use crate::app::App;
use crate::i18n::Label as L;
use crossterm::event::KeyCode;
use egit_core as git;
mod account;
mod history;
mod preview;
pub use account::{profiles, Profile, PROVIDERS};
pub mod session;
use session::Session;
use std::sync::mpsc::{self, Receiver, TryRecvError};

pub type Item = (&'static str, L, &'static [L]);
const GIT: &[Item] = &[
    ("branches", L::Branches, &[]),
    ("branch", L::Branch, &[L::BranchName]),
    ("switch", L::Switch, &[L::BranchName]),
    ("fetch", L::FetchRefs, &[]),
    ("pull", L::PullBranch, &[]),
    ("push", L::PushBranch, &[]),
    ("feature", L::Feature, &[L::NoPrefix]),
    ("release", L::Release, &[L::Version]),
    ("hotfix", L::Hotfix, &[L::Version]),
    ("finish", L::Finish, &[]),
    ("identity", L::Identity, &[L::IdentityValue]),
    ("push-tag", L::PushTag, &[L::TagName]),
    ("remote", L::Connect, &[L::RemoteUrl]),
    ("clone", L::Clone, &[L::RemoteUrl, L::Destination]),
    ("remotes", L::Remotes, &[]),
    ("tags", L::Tags, &[]),
    ("default-ui", L::DefaultShell, &[L::ShellChoice]),
    ("git-path", L::GitSetting, &[L::FullGitPath]),
    ("suggest", L::Suggest, &[]),
    ("seed", L::Seed, &[L::Template]),
    ("builds", L::HubBuilds, &[]),
    (
        "merge-preview",
        L::MergePreview,
        &[L::TargetRef, L::SourceRef],
    ),
    ("conflict", L::Editor, &[L::RelativePath]),
    ("tag", L::NewTag, &[L::TagName]),
    ("merge", L::Merge, &[L::MergeSource]),
    ("cherry-pick", L::Pick, &[L::Sha]),
    ("revert", L::Revert, &[L::Sha]),
    ("pick-into", L::PickInto, &[L::Sha, L::TargetLocal]),
    ("stash", L::Stash, &[L::Description]),
    ("stashes", L::Stashes, &[]),
    ("stash-apply", L::Pop, &[]),
    ("abort", L::Abort, &[]),
    ("continue", L::Continue, &[]),
    ("blame", L::Blame, &[L::RelativePath]),
    ("conflicts", L::Conflicts, &[]),
    ("rebase-plan", L::Interactive, &[L::BaseLocal]),
    ("rebase", L::Rebase, &[L::LocalBranch]),
    ("rebase-merges", L::RebaseMerges, &[L::LocalBranch]),
    ("rebase-autosquash", L::Autosquash, &[L::LocalBranch]),
    ("rebase-skip", L::Skip, &[]),
    ("rebase-amend", L::Amend, &[L::NewMessage]),
    ("worktrees", L::Worktrees, &[]),
    ("worktree", L::NewTree, &[L::AbsolutePath]),
];
const FLOW: &[Item] = &[
    ("feature", L::FlowFeature, &[L::FeatureName]),
    ("release", L::FlowRelease, &[L::Version]),
    ("hotfix", L::FlowFix, &[L::Version]),
    ("finish", L::FlowFinish, &[]),
];
const HOST: &[Item] = &[
    ("login", L::Login, &[L::Service]),
    ("whoami", L::Whoami, &[L::Service]),
    ("profile", L::Profile, &[L::Service]),
    (
        "configure",
        L::Configure,
        &[L::Service, L::ServerUrl, L::OptionalClient],
    ),
    ("reset-profile", L::ResetProfile, &[L::Service]),
    ("logout", L::Logout, &[L::Service]),
    (
        "new-profile",
        L::AddProfile,
        &[L::Service, L::Alias, L::ServerUrl, L::OptionalClient],
    ),
    ("bind-account", L::BindProfile, &[L::Service]),
    ("unbind-account", L::UnbindProfile, &[]),
    ("list", L::Requests, &[L::Service, L::Owner]),
    (
        "review-context",
        L::Review,
        &[L::Service, L::Owner, L::Number],
    ),
    (
        "line-comments",
        L::LineComments,
        &[L::Service, L::Owner, L::Number],
    ),
    (
        "create",
        L::Create,
        &[
            L::Service,
            L::Owner,
            L::Title,
            L::Target,
            L::Source,
            L::Description,
        ],
    ),
    ("releases", L::Releases, &[L::Service, L::Owner]),
    ("detail", L::Details, &[L::Service, L::Owner, L::Number]),
    (
        "comment",
        L::PostComment,
        &[L::Service, L::Owner, L::Comment, L::Number],
    ),
    (
        "merge",
        L::MergeRequest,
        &[L::Service, L::Owner, L::ExpectedHead, L::Number],
    ),
    ("checks", L::Checks, &[L::Service, L::Owner, L::FullSha]),
    (
        "release",
        L::PublishRelease,
        &[L::Service, L::Owner, L::Title, L::Tag, L::Description],
    ),
    ("repo", L::Private, &[L::Service, L::ProjectName]),
    ("public-repo", L::Public, &[L::Service, L::Owner]),
    (
        "review-diff",
        L::ReviewDiff,
        &[L::Service, L::Owner, L::Number],
    ),
    (
        "comments",
        L::Discussion,
        &[L::Service, L::Owner, L::Number],
    ),
    (
        "approve",
        L::Approve,
        &[L::Service, L::Owner, L::Expected, L::Number],
    ),
];

#[derive(Default, PartialEq, Eq)]
pub enum Step {
    #[default]
    Closed,
    Menu,
    Form,
    Choose,
    Comment,
    Previewing,
    Preview,
    GitInfo,
    GitCheck,
    Confirm,
    Busy,
    Result,
}

#[derive(Default)]
pub struct Commands {
    pub step: Step,
    pub host: bool,
    pub history: Option<history::HistoryActions>,
    pub flow: bool,
    contextual: Vec<Item>,
    merge_plan: Option<preview::MergePlan>,
    pub cursor: usize,
    pub field: usize,
    pub fields: [String; 6],
    pub context: String,
    pub output: String,
    pub scroll: u16,
    pub left: u16,
    pub session: Option<Session>,
    direct: bool,
    pub provider: usize,
    pub profiles: Vec<Profile>,
    owner: Option<(String, String)>,
    pub clone_account: Option<(String, String)>,
    pub cancelling: bool,
    pub warning: bool,
    progress: Option<Receiver<String>>,
    rx: Option<Receiver<Result<String, String>>>,
}
impl Commands {
    pub fn items(&self, pro: bool) -> &[Item] {
        if let Some(history) = &self.history {
            &history.items
        } else if !self.contextual.is_empty() {
            &self.contextual
        } else if self.flow {
            FLOW
        } else if self.host {
            HOST
        } else if pro {
            GIT
        } else {
            &GIT[..23]
        }
    }
    pub fn contextual(&self) -> bool {
        !self.contextual.is_empty()
    }
    pub fn file_actions(&mut self, pro: bool) {
        self.open(false);
        self.contextual = self
            .items(pro)
            .iter()
            .copied()
            .filter(|(op, _, _)| {
                matches!(
                    *op,
                    "stash"
                        | "stashes"
                        | "stash-apply"
                        | "conflicts"
                        | "conflict"
                        | "blame"
                        | "continue"
                        | "abort"
                        | "suggest"
                )
            })
            .collect();
    }
    pub fn submits(&self, op: &str) -> bool {
        if self.host {
            matches!(op, "repo" | "comment" | "create" | "bind-account")
        } else {
            matches!(
                op,
                "branch"
                    | "switch"
                    | "feature"
                    | "release"
                    | "hotfix"
                    | "identity"
                    | "clone"
                    | "remote"
                    | "tag"
                    | "worktree"
                    | "stash"
                    | "cherry-pick"
                    | "pick-into"
                    | "revert"
                    | "push-tag"
            )
        }
    }
    pub fn open(&mut self, host: bool) {
        *self = Self {
            profiles: std::mem::take(&mut self.profiles),
            provider: self.provider,
            step: Step::Menu,
            host,
            ..Default::default()
        };
    }
    pub fn busy(&self) -> bool {
        matches!(
            self.step,
            Step::Busy | Step::Previewing | Step::GitInfo | Step::GitCheck
        )
    }
    fn inspect_git(&mut self, current: bool) {
        let value = self.fields[0].trim();
        let path = value
            .strip_prefix('"')
            .and_then(|v| v.strip_suffix('"'))
            .unwrap_or(value)
            .to_owned();
        self.fields[0] = path.clone();
        self.step = if current {
            Step::GitInfo
        } else {
            Step::GitCheck
        };
        let (tx, rx) = mpsc::channel();
        self.rx = Some(rx);
        crate::i18n::spawn(move || {
            let result = if current {
                git::git_info()
            } else {
                git::git_check(&path)
            };
            let _ = tx.send(result.map(git_summary));
        });
    }
    fn prepare_profiles(
        &mut self,
        op: &str,
        labels: &[L],
        mut available: Vec<Profile>,
        linked: &git::RepoProfile,
    ) {
        let selected = if linked.provider.is_empty() {
            self.profiles
                .get(self.provider)
                .map(|p| p.id.clone())
                .unwrap_or_default()
        } else {
            linked.provider.clone()
        };
        if op == "new-profile" {
            available.truncate(PROVIDERS.len());
        }
        self.profiles = available;
        self.provider = self
            .profiles
            .iter()
            .position(|p| p.id == selected)
            .unwrap_or_default();
        self.fields[0] = self.profiles[self.provider].id.clone();
        self.owner = None;
        if matches!(labels.get(1), Some(L::Owner))
            && op != "public-repo"
            && self.fields[0] == linked.provider
            && !linked.project.is_empty()
        {
            self.fields[1] = linked.project.clone();
            self.owner = Some((linked.provider.clone(), linked.project.clone()));
        }
    }

    pub fn select_provider(&mut self, provider: usize) {
        if self.host && self.step == Step::Form {
            let Some(profile) = self.profiles.get(provider) else {
                return;
            };
            if let Some((id, project)) = &self.owner {
                if self.fields[1] == *project && *id != profile.id {
                    self.fields[1].clear();
                } else if self.fields[1].is_empty() && *id == profile.id {
                    self.fields[1] = project.clone();
                }
            }
            self.provider = provider;
            self.fields[0] = profile.id.clone();
            self.field = 0;
        }
    }
}

fn git_summary(info: git::GitInfo) -> String {
    let source = match info.source.as_str() {
        "env" => L::EnvGit.get(),
        "custom" => L::Manual.get(),
        _ => L::AutoSelect.get(),
    };
    format!("{}\nGit {}\n{source}", info.path, info.version)
}

fn readonly(op: &str) -> bool {
    matches!(
        op,
        "list"
            | "profile"
            | "whoami"
            | "releases"
            | "tags"
            | "branches"
            | "remotes"
            | "stashes"
            | "detail"
            | "checks"
            | "blame"
            | "worktrees"
            | "conflicts"
            | "merge-preview"
            | "conflict"
            | "review-diff"
            | "line-comments"
            | "review-context"
            | "rebase-plan"
            | "comments"
    )
}

impl App {
    pub fn shortcut(&mut self, host: bool, op: &str) {
        self.commands.open(host);
        let Some(index) = self.commands.items(self.pro).iter().position(|v| v.0 == op) else {
            self.commands.step = Step::Closed;
            self.notice = L::ChoosePro.get().into();
            return;
        };
        self.commands.cursor = index;
        self.command_key(KeyCode::Enter);
    }
    pub fn git_flow(&mut self) {
        self.commands.open(false);
        self.commands.flow = true;
    }
    pub fn edit_conflict(&mut self) {
        self.shortcut(false, "conflict");
        if self.commands.step == Step::Form {
            self.command_key(KeyCode::Enter);
        }
    }
    pub fn blame(&mut self) {
        let Some(file) = self.file() else { return };
        let name = file.name.clone();
        let Some(index) = GIT.iter().position(|(op, _, _)| *op == "blame") else {
            return;
        };
        self.commands.open(false);
        self.commands.cursor = index;
        self.commands.direct = true;
        self.commands.fields[0] = name;
        self.run_command();
    }

    pub fn command_key(&mut self, key: KeyCode) {
        use KeyCode::{
            BackTab, Backspace, Char, Down, Enter, Esc, Left, PageDown, PageUp, Right, Tab, Up,
        };
        use Step::*;
        if self.commands.history.is_some() && self.history_key(key) {
            return;
        }
        if key == Esc && self.commands.step == Form && self.tree.returning.is_some() {
            self.commands.step = Closed;
            self.tree.menu = self.tree.returning.take();
            self.notice.clear();
            return;
        }
        let hash = self
            .selected_commit()
            .map(|c| c.hash.clone())
            .unwrap_or_default();
        let cmd = &mut self.commands;
        let items = cmd.items(self.pro);
        let (op, _, labels) = items[cmd.cursor];
        if cmd.busy() {
            if key == Esc && op == "login" && !cmd.cancelling {
                cmd.cancelling = true;
                let provider = cmd.fields[0].clone();
                crate::i18n::spawn(move || {
                    let _ = git::hosting(&provider, "", "oauth-cancel", "", "", "");
                });
            }
            return;
        }
        self.notice.clear();
        if key == Esc {
            cmd.step = match cmd.step {
                Result if cmd.direct => Closed,
                Step::Menu => Closed,
                Preview if !labels.is_empty() => Form,
                Confirm if cmd.session.is_some() && cmd.host => Comment,
                Confirm if cmd.session.is_some() => Choose,
                Comment => Choose,
                Choose => {
                    cmd.session = None;
                    Form
                }
                Confirm if !labels.is_empty() => Form,
                _ => Menu,
            };
            if cmd.step == Menu && self.hub.as_ref().is_some_and(|h| !h.advanced) {
                cmd.step = Closed
            }
            return;
        }
        match cmd.step {
            Menu => match key {
                Up | Char('k') => cmd.cursor = cmd.cursor.saturating_sub(1),
                Down | Char('j') => cmd.cursor = (cmd.cursor + 1).min(items.len() - 1),
                Enter => {
                    if !cmd.host
                        && !matches!(op, "clone" | "default-ui" | "git-path")
                        && self.repo.is_none()
                    {
                        self.notice = L::OpenFirst.get().into();
                        return;
                    }
                    cmd.fields = Default::default();
                    cmd.session = None;
                    cmd.left = 0;
                    cmd.field = 0;
                    cmd.context = String::new();
                    cmd.warning = false;
                    if cmd.host {
                        if matches!(op, "bind-account" | "unbind-account") && self.repo.is_none() {
                            self.notice = L::OpenFirst.get().into();
                            return;
                        }
                        // Resolve the checkout only on command entry, never while drawing.
                        let linked = self
                            .repo
                            .as_ref()
                            .and_then(|r| git::repo_profile(&r.path).ok())
                            .unwrap_or_default();
                        cmd.prepare_profiles(op, labels, profiles(), &linked);
                        if op == "unbind-account" {
                            cmd.context = format!(
                                "{}  {}",
                                self.repo.as_ref().unwrap().path,
                                linked.provider
                            );
                        }
                        if op == "create" {
                            cmd.fields[3] = "main".into();
                            cmd.fields[4] = self
                                .repo
                                .as_ref()
                                .map(|r| r.branch.clone())
                                .unwrap_or_default();
                        }
                    } else {
                        if let Some(r) = &self.repo {
                            cmd.context = format!("{}  {}", r.path, r.branch);
                            if matches!(op, "push" | "pull") {
                                if r.branch.starts_with("HEAD (") {
                                    self.notice = L::SwitchFirst.get().into();
                                    return;
                                }
                                if r.upstream_gone {
                                    self.notice = L::Gone.get().into();
                                    return;
                                }
                                if r.upstream.is_none() && (op == "pull" || !self.origin) {
                                    self.notice = if self.origin {
                                        L::PublishHint.get()
                                    } else {
                                        L::OriginHint.get()
                                    }
                                    .into();
                                    return;
                                }
                                let target = r
                                    .upstream
                                    .clone()
                                    .unwrap_or_else(|| format!("origin/{}", r.branch));
                                cmd.context = if op == "pull" {
                                    format!("{target} -> {}  {}", r.branch, r.path)
                                } else {
                                    format!("{} -> {target}  {}", r.branch, r.path)
                                };
                                cmd.fields[0] = target;
                            }
                        }
                        if matches!(op, "cherry-pick" | "revert" | "pick-into") {
                            cmd.fields[0] = hash;
                        }
                        if op == "seed" {
                            cmd.fields[0] = L::Basic.get().into();
                        }
                        if op == "default-ui" {
                            cmd.context = L::Launch.get().into();
                            cmd.fields[0] = git::shell::default_shell();
                        }
                        if op == "git-path" {
                            cmd.inspect_git(true);
                            return;
                        }
                        if op == "conflict" {
                            if let Some(r) = &self.repo {
                                if let Some(f) = r.files.get(self.cursor[2]) {
                                    cmd.fields[0] = f.name.clone();
                                }
                            }
                        }
                        if op == "merge-preview" {
                            cmd.fields[0] = "HEAD".into();
                        }
                        if op == "clone" {
                            cmd.context.clear();
                        }
                        if op == "suggest" {
                            let Some(repo) = &self.repo else { return };
                            match git::action(&repo.path, "ai-server", "") {
                                Ok(address) => {
                                    cmd.context =
                                        format!("{} {address}  {}", L::SendDiff, repo.path)
                                }
                                Err(e) => {
                                    self.notice = e;
                                    return;
                                }
                            }
                        }
                    }
                    if !labels.is_empty() {
                        cmd.step = Form;
                    } else if op == "finish" {
                        self.preview_merge(op);
                    } else if readonly(op)
                        || matches!(op, "fetch" | "pull" | "continue" | "builds" | "stash-apply")
                        || (op == "push"
                            && self.repo.as_ref().is_some_and(|r| r.upstream.is_some()))
                    {
                        self.run_command();
                    } else {
                        if matches!(op, "abort" | "rebase-skip") {
                            cmd.context.push_str(&format!("  {}", L::LoseProgress));
                        }
                        cmd.step = Confirm;
                    }
                }
                _ => {}
            },
            Form => match key {
                KeyCode::F(2) if op == "git-path" => cmd.fields[0].clear(),
                Enter if op == "git-path" => cmd.inspect_git(false),
                Tab | Down => cmd.field = (cmd.field + 1) % labels.len(),
                Up | BackTab => cmd.field = (cmd.field + labels.len() - 1) % labels.len(),
                Backspace | Char(_) if cmd.host && cmd.field == 0 => {}
                Backspace => {
                    cmd.fields[cmd.field].pop();
                }
                Left | Right if op == "default-ui" => {
                    cmd.fields[0] = if cmd.fields[0] == "gui" {
                        "console"
                    } else {
                        "gui"
                    }
                    .into();
                }
                Left | Right if cmd.field == 0 && cmd.host => {
                    let n = cmd.profiles.len();
                    cmd.select_provider((cmd.provider + if key == Right { 1 } else { n - 1 }) % n);
                }
                Left | Right if cmd.field == 0 && op == "seed" => {
                    let presets = [L::Basic.get(), "Node.js", "Python", ".NET", "Rust"];
                    let index = presets
                        .iter()
                        .position(|s| *s == cmd.fields[0])
                        .unwrap_or_default();
                    cmd.fields[0] =
                        presets[(index + if key == Right { 1 } else { 4 }) % presets.len()].into();
                }
                Char(c) => cmd.fields[cmd.field].push(c),
                Enter if cmd.field + 1 < labels.len() => cmd.field += 1,
                Enter => {
                    if !matches!(op, "stash" | "rebase-amend")
                        && cmd.fields[..labels.len()
                            - usize::from(
                                cmd.host
                                    && matches!(
                                        op,
                                        "configure" | "new-profile" | "release" | "create"
                                    ),
                            )]
                            .iter()
                            .any(|s| s.trim().is_empty())
                    {
                        self.notice = L::Required.get().into();
                        return;
                    }
                    if op == "new-profile" && cmd.host {
                        if account::alias_id(&cmd.fields[0], &cmd.fields[1], &cmd.profiles)
                            .is_none()
                        {
                            self.notice = L::AliasError.get().into();
                            return;
                        }
                        cmd.context = account::notice(&cmd.fields[0], "configure").into();
                    } else if op == "bind-account" && cmd.host {
                        cmd.context = self.repo.as_ref().unwrap().path.clone();
                    } else if op == "clone" && !cmd.host {
                        if let Err(e) = git::validate_remote(&cmd.fields[0]) {
                            self.notice = e;
                            return;
                        }
                        if let Some((id, url)) = &cmd.clone_account {
                            cmd.context = if cmd.fields[0] == *url {
                                format!("{}: {id}", L::BindProfile)
                            } else {
                                String::new()
                            };
                        }
                    } else if cmd.host && account::handles(op) {
                        cmd.context = account::notice(&cmd.fields[0], op).into();
                    } else if cmd.host {
                        match git::hosting(&cmd.fields[0], &cmd.fields[1], "server", "", "", "") {
                            Ok(server) => cmd.context = server,
                            Err(e) => {
                                self.notice = e;
                                return;
                            }
                        }
                    }
                    if matches!(op, "merge-preview" | "merge") {
                        self.preview_merge(op);
                    } else if matches!(op, "switch" | "branch" | "feature" | "release" | "hotfix")
                        && !cmd.host
                    {
                        let Some(repo) = &self.repo else { return };
                        match git::status(&repo.path) {
                            Ok(status) if status.files.is_empty() => self.run_command(),
                            Ok(status) => {
                                cmd.context = format!(
                                    "{}  {} ({})  {}",
                                    L::Carry,
                                    status.files.len(),
                                    status.branch,
                                    repo.path
                                );
                                cmd.step = Confirm;
                            }
                            Err(error) => self.notice = error,
                        }
                    } else if readonly(op) || cmd.submits(op) {
                        self.run_command();
                    } else {
                        cmd.step = Confirm;
                    }
                }
                _ => {}
            },
            Choose => {
                let Some(session) = cmd.session.as_mut() else {
                    return;
                };
                match key {
                    Enter => match session.request() {
                        Ok(_) => cmd.step = if cmd.host { Comment } else { Confirm },
                        Err(error) => self.notice = error,
                    },
                    Left if cmd.host => cmd.left = cmd.left.saturating_sub(12),
                    Right if cmd.host => cmd.left = cmd.left.saturating_add(12),
                    _ => session.key(key),
                }
            }
            Comment => {
                let Some(session) = cmd.session.as_mut() else {
                    return;
                };
                match key {
                    Backspace => {
                        session.draft.pop();
                    }
                    Char(c) => session.draft.push(c),
                    Enter if session.draft.trim().is_empty() => {
                        self.notice = L::EnterComment.get().into()
                    }
                    Enter => self.run_command(),
                    _ => {}
                }
            }
            Confirm if key == Enter => self.run_command(),
            Preview if key == KeyCode::F(10) || (key == Enter && !cmd.warning) => {
                if cmd.history.is_some() {
                    cmd.step = Confirm;
                    self.history_key(Enter);
                } else {
                    self.run_command();
                }
            }
            Preview if key == Enter => {
                self.notice = L::RiskConfirm.get().into();
            }
            Result | Preview => match key {
                Up => cmd.scroll = cmd.scroll.saturating_sub(1),
                Down => cmd.scroll = cmd.scroll.saturating_add(1),
                PageUp => cmd.scroll = cmd.scroll.saturating_sub(8),
                PageDown => cmd.scroll = cmd.scroll.saturating_add(8),
                Left if op == "blame" => cmd.left = cmd.left.saturating_sub(12),
                Right if op == "blame" => cmd.left = cmd.left.saturating_add(12),
                Enter if self.hub.as_ref().is_some_and(|h| !h.advanced) => cmd.step = Closed,
                Enter => cmd.step = Menu,
                _ => {}
            },
            _ => {}
        }
    }

    fn preview_merge(&mut self, op: &'static str) {
        let (path, branch) = self
            .repo
            .as_ref()
            .map(|r| (r.path.clone(), r.branch.clone()))
            .unwrap_or_default();
        let cmd = &mut self.commands;
        let host = cmd.host;
        let fields = std::array::from_fn(|i| cmd.fields[i].clone());
        let (tx, rx) = mpsc::channel();
        cmd.rx = Some(rx);
        cmd.step = Step::Previewing;
        crate::i18n::spawn(move || {
            let result = if !host && op == "merge" {
                preview::predict(&path, host, op, &fields)
            } else {
                preview::run(&path, &branch, host, op, &fields)
            };
            let _ = tx.send(result);
        });
    }

    fn run_command(&mut self) {
        let cmd = &mut self.commands;
        let host = cmd.host;
        let (op, _, _) = cmd.items(self.pro)[cmd.cursor];
        let [first, second, title, base, head, description] = cmd.fields.clone();
        let merge_plan = cmd.merge_plan.take();
        let request = if let Some(session) = &cmd.session {
            match session.request() {
                Ok(body) => Some((
                    body,
                    session.data["sha"].as_str().unwrap_or_default().to_owned(),
                )),
                Err(error) => {
                    self.notice = error;
                    return;
                }
            }
        } else {
            None
        };
        let path = self
            .repo
            .as_ref()
            .map_or_else(String::new, |r| r.path.clone());
        let (tx, rx) = mpsc::channel();
        cmd.rx = Some(rx);
        cmd.step = Step::Busy;
        if host && matches!(op, "bind-account" | "unbind-account" | "new-profile") {
            crate::i18n::spawn(move || {
                let result = if op == "new-profile" {
                    let all = profiles();
                    account::alias_id(&first, &second, &all)
                        .ok_or_else(|| L::AliasError.get().to_string())
                        .and_then(|id| {
                            git::hosting(&id, "", "configure", title.trim(), base.trim(), "")
                        })
                } else {
                    git::bind_account(&path, if op == "bind-account" { &first } else { "" })
                        .map(|_| L::Done.get().into())
                };
                let _ = tx.send(result);
            });
            return;
        }
        if host && account::handles(op) {
            cmd.output.clear();
            let (send, progress) = mpsc::channel();
            cmd.progress = Some(progress);
            crate::i18n::spawn(move || {
                let result = account::run(&first, op, &second, &title, send, git::hosting);
                let _ = tx.send(result);
            });
            return;
        }
        crate::i18n::spawn(move || {
            let result = if let Some((body, sha)) = request {
                if host {
                    git::hosting(&first, &second, "line-comment", &body, &sha, &title)
                } else {
                    git::action(&path, "rebase-apply", &body)
                }
            } else if host {
                let (title, base, head) = match op {
                    "release" => (
                        serde_json::json!({"title":title,"body":head}).to_string(),
                        String::new(),
                        base,
                    ),
                    "create" => (
                        serde_json::json!({"title":title,"body":description}).to_string(),
                        base,
                        head,
                    ),
                    "comment" | "merge" | "approve" => (title, String::new(), base),
                    "detail" | "checks" | "review-diff" | "comments" | "review-context"
                    | "line-comments" => (String::new(), String::new(), title),
                    _ => (title, base, head),
                };
                let op = match op {
                    "create" => "create-described",
                    "release" => "release-described",
                    _ => op,
                };
                git::hosting(&first, &second, op, &title, &base, &head)
            } else if op == "default-ui" {
                git::shell::set_default(&first).map(|_| format!("{}: {first}", L::DefaultShell))
            } else if op == "git-path" {
                git::git_save(&first).map(|info| format!("{}\n{}", L::GitSaved, git_summary(info)))
            } else if op == "seed" {
                git::seed(
                    &path,
                    if first == L::Basic.get() {
                        "Базовый"
                    } else {
                        &first
                    },
                )
            } else if op == "merge" {
                preview::MergePlan::apply(merge_plan, &path)
            } else if op == "pick-into" {
                git::action(
                    &path,
                    op,
                    &serde_json::json!({"hash":first,"branch":second}).to_string(),
                )
            } else {
                git::action(if op == "clone" { &second } else { &path }, op, &first)
            };
            let _ = tx.send(result);
        });
    }

    pub fn poll_command(&mut self) {
        let cmd = &mut self.commands;
        let Some(rx) = &cmd.rx else { return };
        if let Some(message) = cmd.progress.as_ref().and_then(|r| r.try_recv().ok()) {
            cmd.output = message;
        }
        let result = match rx.try_recv() {
            Err(TryRecvError::Empty) => return,
            Err(_) => Err(L::Interrupted.get().into()),
            Ok(v) => v,
        };
        let (op, _, _) = cmd.items(self.pro)[cmd.cursor];
        cmd.rx = None;
        cmd.progress = None;
        cmd.cancelling = false;
        cmd.scroll = 0;
        cmd.left = 0;
        if cmd.history.is_some() {
            self.history_done(op, result);
            return;
        }
        if cmd.step == Step::GitInfo {
            cmd.context = result.unwrap_or_else(|error| format!("{}: {error}", L::GitMissing));
            if std::env::var_os("EGIT_GIT").is_some_and(|s| !s.is_empty()) {
                cmd.output = format!("{}\n{}", cmd.context, L::UnsetGit);
                cmd.step = Step::Result;
            } else {
                cmd.step = Step::Form;
            }
            return;
        }
        if cmd.step == Step::GitCheck {
            match result {
                Ok(text) => {
                    cmd.output = text;
                    cmd.step = Step::Confirm;
                }
                Err(error) => {
                    self.notice = error;
                    cmd.step = Step::Form;
                }
            }
            return;
        }
        if cmd.step == Step::Previewing {
            let result = if !cmd.host && op == "merge" {
                let report = result
                    .as_ref()
                    .ok()
                    .and_then(|s| serde_json::from_str::<serde_json::Value>(s).ok())
                    .unwrap_or_default();
                let result = preview::describe(result, false);
                if let Some(plan) = self
                    .repo
                    .as_ref()
                    .and_then(|r| preview::MergePlan::from_report(&report, &r.branch))
                {
                    let direct = plan.fast_forward;
                    cmd.merge_plan = Some(plan);
                    if direct {
                        self.run_command();
                        return;
                    }
                } else {
                    cmd.step = Step::Form;
                    self.notice = result.unwrap_or_else(|e| e);
                    return;
                }
                result
            } else {
                result
            };
            cmd.warning = result.is_err();
            cmd.output = result.unwrap_or_else(|s| s);
            if op != "merge-preview" {
                let details = if cmd.host {
                    format!("{} / {} #{}", cmd.context, cmd.fields[1], cmd.fields[3])
                } else if op == "merge" {
                    format!("{} → {}", cmd.fields[0], cmd.context)
                } else {
                    cmd.context.clone()
                };
                cmd.output = format!("{details}\n{}", cmd.output);
            }
            cmd.step = if op == "merge-preview" {
                Step::Result
            } else {
                Step::Preview
            };
            return;
        }
        cmd.step = Step::Result;
        let success = result.is_ok();
        if let (Some(h), Some(repo)) = (&mut self.hub, &self.repo) {
            h.log.insert(
                0,
                format!(
                    "{}  {}",
                    cmd.items(self.pro)[cmd.cursor].1,
                    if success { L::Done } else { L::Error }
                ),
            );
            h.log.truncate(5);
            if success && !readonly(op) {
                h.reload(repo.path.clone());
            }
        }
        let mut quiet = success
            && (cmd.submits(op)
                || matches!(
                    op,
                    "fetch"
                        | "pull"
                        | "push"
                        | "continue"
                        | "stash-apply"
                        | "builds"
                        | "merge"
                        | "finish"
                        | "abort"
                        | "rebase"
                        | "rebase-autosquash"
                        | "rebase-merges"
                        | "rebase-amend"
                        | "rebase-skip"
                ));
        let submitted = cmd.session.is_some();
        cmd.output = match result {
            Ok(v) if v.trim().is_empty() && readonly(op) && !submitted => L::Empty.get().into(),
            Ok(v) if v.trim().is_empty() => L::Done.get().into(),
            Ok(v) => v,
            Err(e) => format!("{}: {e}", L::Error),
        };
        if submitted && cmd.host && !success {
            cmd.step = Step::Comment;
            self.notice = std::mem::take(&mut cmd.output);
            return;
        }
        cmd.session = None;
        if matches!(op, "rebase-plan" | "review-context") && success && !submitted {
            match Session::parse(&cmd.output, cmd.host) {
                Ok(session) => {
                    cmd.session = Some(session);
                    cmd.step = Step::Choose;
                    cmd.output.clear();
                }
                Err(error) => cmd.output = error,
            }
        } else if op == "conflict" && success && !cmd.host {
            match crate::conflict::Editor::new(&cmd.fields[0], &cmd.output) {
                Ok(editor) => {
                    self.editor = Some(editor);
                    cmd.output.clear();
                    cmd.step = Step::Closed;
                }
                Err(e) => cmd.output = e,
            }
        } else if op == "git-path" {
            if success {
                self.refresh_git();
            } else {
                self.notice = std::mem::take(&mut cmd.output);
                cmd.step = Step::Form;
            }
        } else if op == "worktree" && success {
            self.rescan();
        } else if !cmd.host
            && (submitted || !readonly(op))
            && !matches!(op, "suggest" | "default-ui")
        {
            if op == "clone" {
                if success {
                    let path = cmd.fields[1].clone();
                    if let Some((id, url)) = cmd.clone_account.take() {
                        if url == cmd.fields[0] {
                            if let Err(e) = git::bind_account(&path, &id) {
                                quiet = false;
                                cmd.output.push_str(&format!("\n{}: {e}", L::BindProfile));
                            }
                        }
                    }
                    if self.tree.returning.take().is_some() {
                        self.open_directory(path);
                    } else {
                        self.load(path);
                        self.rescan();
                    }
                } else if self.tree.returning.is_some() {
                    self.notice = std::mem::take(&mut cmd.output);
                    cmd.step = Step::Form;
                }
            } else if let Some(repo) = &self.repo {
                self.load(repo.path.clone());
            }
        }
        if quiet && self.commands.step == Step::Result {
            self.commands.step = Step::Closed;
        }
    }
}

#[cfg(test)]
mod profile_tests {
    use super::*;
    #[test]
    fn narrow_picker_keeps_alias_reachable_with_mouse_and_keyboard() {
        let mut app = App::new("workspace".into());
        app.commands.host = true;
        app.commands.step = Step::Form;
        app.commands.profiles = ["github", "gitlab", "forgejo", "github:office-user"]
            .iter()
            .map(|id| Profile {
                id: id.to_string(),
                host: String::new(),
                connected: true,
            })
            .collect();
        app.commands.select_provider(3);
        let text = crate::snapshot(&mut app, 38, 16).unwrap();
        assert!(text.contains("office-user"), "{text}");
        for index in [0, 2] {
            assert!(app
                .targets
                .iter()
                .any(|(_, target)| matches!(target,crate::app::Target::Provider(i) if *i==index)));
        }
        app.command_key(KeyCode::Right);
        assert_eq!(app.commands.fields[0], "github");
    }

    #[test]
    fn checkout_selects_alias_and_switching_clears_only_the_auto_filled_project() {
        let profiles = || {
            ["github", "gitlab", "forgejo", "gitlab:office"]
                .into_iter()
                .map(|id| Profile {
                    id: id.into(),
                    host: "https://example.org".into(),
                    connected: true,
                })
                .collect()
        };
        let link = git::RepoProfile {
            provider: "gitlab:office".into(),
            project: "team/api/test".into(),
            explicit: true,
        };
        let mut cmd = Commands {
            host: true,
            step: Step::Form,
            ..Default::default()
        };
        cmd.prepare_profiles("create", &[L::Service, L::Owner], profiles(), &link);
        assert_eq!(cmd.fields[0], "gitlab:office");
        assert_eq!(cmd.fields[1], "team/api/test");
        cmd.select_provider(0);
        assert!(cmd.fields[1].is_empty());
        cmd.select_provider(3);
        assert_eq!(cmd.fields[1], "team/api/test");
        cmd.fields[1] = "manual/choice".into();
        cmd.select_provider(1);
        assert_eq!(cmd.fields[1], "manual/choice");
        cmd.fields = Default::default();
        cmd.prepare_profiles("public-repo", &[L::Service, L::Owner], profiles(), &link);
        assert!(cmd.fields[1].is_empty());
        cmd.prepare_profiles("new-profile", &[L::Service, L::Alias], profiles(), &link);
        assert_eq!(cmd.profiles.len(), PROVIDERS.len());
    }
}
