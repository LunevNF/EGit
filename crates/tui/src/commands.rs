use crate::app::App;
use crossterm::event::KeyCode;
use egit_core as git;
mod account;
mod preview;
pub use account::PROVIDERS;
pub mod session;
use session::Session;
use std::{
    sync::mpsc::{self, Receiver, TryRecvError},
    thread,
};

pub type Item = (&'static str, &'static str, &'static [&'static str]);
const GIT: &[Item] = &[
    ("branches", "Локальные ветки", &[]),
    ("branch", "Создать ветку и перейти", &["Имя ветки"]),
    ("switch", "Переключить ветку", &["Имя ветки"]),
    (
        "fetch",
        "Извлечь сведения о ветках без изменения файлов",
        &[],
    ),
    ("pull", "Вытянуть изменения только через fast-forward", &[]),
    ("push", "Отправить текущую ветку", &[]),
    (
        "feature",
        "Начать feature от develop",
        &["Имя без префикса"],
    ),
    ("release", "Начать release от develop", &["Версия"]),
    ("hotfix", "Начать hotfix от main", &["Версия"]),
    (
        "finish",
        "Завершить GitFlow - merge, для релиза/исправления тег",
        &[],
    ),
    (
        "identity",
        "Указать автора только для текущего проекта",
        &["Имя <email>"],
    ),
    ("push-tag", "Отправить один тег в origin", &["Имя тега"]),
    ("remote", "Подключить origin", &["URL без пароля и токена"]),
    (
        "clone",
        "Клонировать репозиторий",
        &["URL без пароля и токена", "Полный путь назначения"],
    ),
    ("remotes", "Удалённые репозитории", &[]),
    ("tags", "Список тегов", &[]),
    (
        "default-ui",
        "Оболочка по умолчанию - F6",
        &["Открывать EGit - gui или console"],
    ),
    (
        "git-path",
        "Путь к Git - F8",
        &["Полный путь к программе Git или пусто для автовыбора"],
    ),
    (
        "suggest",
        "ИИ - отправить diff индекса для подсказки коммита",
        &[],
    ),
    (
        "seed",
        "Создать README и .gitignore",
        &["Шаблон - Базовый / Node.js / Python / .NET / Rust"],
    ),
    (
        "merge-preview",
        "Проверить слияние локально",
        &["Цель - ветка или SHA", "Источник - ветка или SHA"],
    ),
    (
        "conflict",
        "Редактор конфликта",
        &["Путь относительно корня проекта"],
    ),
    ("tag", "Создать тег на HEAD", &["Имя тега"]),
    ("merge", "Влить ветку в текущую", &["Ветка-источник"]),
    (
        "cherry-pick",
        "Перенести коммит в текущую ветку",
        &["SHA коммита"],
    ),
    ("revert", "Создать обратный коммит", &["SHA коммита"]),
    (
        "pick-into",
        "Перенести коммит в другую ветку",
        &["SHA коммита", "Целевая локальная ветка"],
    ),
    (
        "stash",
        "Отложить изменения, включая новые файлы",
        &["Описание (необязательно)"],
    ),
    ("stashes", "Список отложенных изменений", &[]),
    ("pop", "Применить и удалить верхний stash", &[]),
    (
        "abort",
        "Отменить merge, cherry-pick, revert или rebase",
        &[],
    ),
    (
        "continue",
        "Продолжить merge, cherry-pick, revert или rebase после разрешения конфликтов",
        &[],
    ),
    (
        "blame",
        "Авторы строк файла - HEAD",
        &["Путь относительно корня проекта"],
    ),
    ("conflicts", "Неразрешённые файлы", &[]),
    (
        "rebase-plan",
        "Интерактивный rebase - порядок, edit, squash, fixup, drop",
        &["Базовая локальная ветка"],
    ),
    (
        "rebase",
        "Перенести текущую ветку на другую базу",
        &["Локальная ветка"],
    ),
    (
        "rebase-merges",
        "Перенос с сохранением слияний",
        &["Локальная ветка"],
    ),
    (
        "rebase-autosquash",
        "Перенос с autosquash",
        &["Локальная ветка"],
    ),
    ("rebase-skip", "Пропустить текущий коммит rebase", &[]),
    (
        "rebase-amend",
        "Изменить текущий коммит edit с учётом индекса",
        &["Новое сообщение - пустое сохранит исходное"],
    ),
    ("worktrees", "Список рабочих деревьев", &[]),
    (
        "worktree",
        "Создать рабочее дерево с detached HEAD",
        &["Абсолютный путь новой папки"],
    ),
];
const FLOW: &[Item] = &[
    ("feature", "Новая задача - от develop", &["Имя задачи"]),
    ("release", "Подготовить релиз - от develop", &["Версия"]),
    ("hotfix", "Срочное исправление - от main", &["Версия"]),
    ("finish", "Завершить текущую ветку Git Flow", &[]),
];
const HOST: &[Item] = &[
    ("login", "Войти через браузер", &["Сервис"]),
    (
        "whoami",
        "Проверить подключение - имя пользователя",
        &["Сервис"],
    ),
    ("profile", "Проверить сервер и настройки входа", &["Сервис"]),
    (
        "configure",
        "Настроить вход на свой сервер",
        &[
            "Сервис",
            "URL сервера - https://…",
            "Публичный Client ID - не вводите секрет",
        ],
    ),
    ("reset-profile", "Сбросить настройки сервера", &["Сервис"]),
    ("logout", "Выйти на этом устройстве", &["Сервис"]),
    ("list", "Открытые PR / MR", &["Сервис", "Владелец/проект"]),
    (
        "review-context",
        "Построчное ревью PR / MR",
        &["Сервис", "Владелец/проект", "Номер PR / MR"],
    ),
    (
        "line-comments",
        "Построчные обсуждения",
        &["Сервис", "Владелец/проект", "Номер PR / MR"],
    ),
    (
        "create",
        "Создать PR / MR",
        &[
            "Сервис",
            "Владелец/проект",
            "Заголовок",
            "Целевая ветка",
            "Исходная ветка",
        ],
    ),
    ("releases", "Список релизов", &["Сервис", "Владелец/проект"]),
    (
        "detail",
        "Детали PR / MR",
        &["Сервис", "Владелец/проект", "Номер PR / MR"],
    ),
    (
        "comment",
        "Опубликовать комментарий",
        &["Сервис", "Владелец/проект", "Комментарий", "Номер PR / MR"],
    ),
    (
        "merge",
        "Влить PR / MR",
        &[
            "Сервис",
            "Владелец/проект",
            "Ожидаемый полный SHA источника",
            "Номер PR / MR",
        ],
    ),
    (
        "checks",
        "Проверки коммита",
        &["Сервис", "Владелец/проект", "Полный SHA"],
    ),
    (
        "release",
        "Опубликовать релиз",
        &["Сервис", "Владелец/проект", "Заголовок", "Тег"],
    ),
    (
        "repo",
        "Создать закрытый репозиторий",
        &["Сервис", "Имя или организация/имя (GitLab ID/имя)"],
    ),
    (
        "public-repo",
        "Создать публичный репозиторий",
        &["Сервис", "Владелец/проект"],
    ),
    (
        "review-diff",
        "Изменения PR / MR",
        &["Сервис", "Владелец/проект", "Номер PR / MR"],
    ),
    (
        "comments",
        "Обсуждение PR / MR",
        &["Сервис", "Владелец/проект", "Номер PR / MR"],
    ),
    (
        "approve",
        "Одобрить PR / MR",
        &[
            "Сервис",
            "Владелец/проект",
            "Ожидаемый SHA",
            "Номер PR / MR",
        ],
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
    pub flow: bool,
    pub cursor: usize,
    pub field: usize,
    pub fields: [String; 5],
    pub context: String,
    pub output: String,
    pub scroll: u16,
    pub left: u16,
    pub session: Option<Session>,
    direct: bool,
    provider: usize,
    pub cancelling: bool,
    pub warning: bool,
    progress: Option<Receiver<String>>,
    rx: Option<Receiver<Result<String, String>>>,
}
impl Commands {
    pub fn items(&self, pro: bool) -> &'static [Item] {
        if self.flow {
            FLOW
        } else if self.host {
            HOST
        } else if pro {
            GIT
        } else {
            &GIT[..22]
        }
    }
    pub fn open(&mut self, host: bool) {
        *self = Self {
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
        thread::spawn(move || {
            let result = if current {
                git::git_info()
            } else {
                git::git_check(&path)
            };
            let _ = tx.send(result.map(git_summary));
        });
    }
    pub fn select_provider(&mut self, provider: usize) {
        if self.host && self.step == Step::Form {
            self.provider = provider;
            self.fields[0] = PROVIDERS[provider].into();
            self.field = 0;
        }
    }
}

fn git_summary(info: git::GitInfo) -> String {
    let source = match info.source.as_str() {
        "env" => "EGIT_GIT имеет приоритет над настройками",
        "custom" => "Ручной выбор",
        _ => "Автовыбор",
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
            self.notice = "Выберите Профи".into();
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
                thread::spawn(move || {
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
                        self.notice = "Сначала откройте проект".into();
                        return;
                    }
                    cmd.fields = Default::default();
                    cmd.session = None;
                    cmd.left = 0;
                    cmd.field = 0;
                    cmd.context = String::new();
                    cmd.warning = false;
                    if cmd.host {
                        cmd.fields[0] = account::PROVIDERS[cmd.provider].into();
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
                            cmd.context = format!("{} - {}", r.path, r.branch);
                            if matches!(op, "push" | "pull") {
                                if r.branch.starts_with("HEAD (") {
                                    self.notice =
                                        "Сначала переключитесь на локальную ветку.".into();
                                    return;
                                }
                                if r.upstream_gone {
                                    self.notice = "Отслеживаемая ветка недоступна. Выполните извлечение и проверьте настройки ветки.".into();
                                    return;
                                }
                                if r.upstream.is_none() && (op == "pull" || !self.origin) {
                                    self.notice = if self.origin {
                                        "У ветки нет связи с сервером. Для публикации нажмите F4."
                                    } else {
                                        "Сначала подключите origin командой remote."
                                    }
                                    .into();
                                    return;
                                }
                                let target = r
                                    .upstream
                                    .clone()
                                    .unwrap_or_else(|| format!("origin/{}", r.branch));
                                cmd.context = if op == "pull" {
                                    format!("{target} -> {} - {}", r.branch, r.path)
                                } else {
                                    format!("{} -> {target} - {}", r.branch, r.path)
                                };
                                cmd.fields[0] = target;
                            }
                        }
                        if matches!(op, "cherry-pick" | "revert" | "pick-into") {
                            cmd.fields[0] = hash;
                        }
                        if op == "seed" {
                            cmd.fields[0] = "Базовый".into();
                        }
                        if op == "default-ui" {
                            cmd.context = "Открытие EGit и меню файлового менеджера".into();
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
                                    cmd.context = format!(
                                        "Отправить diff индекса в {address} - {}",
                                        repo.path
                                    )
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
                    } else if readonly(op) {
                        self.run_command();
                    } else {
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
                    let n = PROVIDERS.len();
                    cmd.select_provider((cmd.provider + if key == Right { 1 } else { n - 1 }) % n);
                }
                Left | Right if cmd.field == 0 && op == "seed" => {
                    let presets = ["Базовый", "Node.js", "Python", ".NET", "Rust"];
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
                        && cmd.fields[..labels.len()]
                            .iter()
                            .any(|s| s.trim().is_empty())
                    {
                        self.notice = "Заполните все поля".into();
                        return;
                    }
                    if cmd.host && account::handles(op) {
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
                    if matches!(op, "merge-preview" | "merge" | "create") {
                        self.preview_merge(op);
                    } else if readonly(op) {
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
                        self.notice = "Введите комментарий".into()
                    }
                    Enter => cmd.step = Confirm,
                    _ => {}
                }
            }
            Confirm if key == Enter => self.run_command(),
            Preview if key == KeyCode::F(10) || (key == Enter && !cmd.warning) => {
                cmd.step = Confirm;
                cmd.scroll = 0;
            }
            Preview if key == Enter => {
                self.notice = "Для продолжения с риском нажмите F10. Esc вернёт к форме.".into();
            }
            Result | Preview => match key {
                Up => cmd.scroll = cmd.scroll.saturating_sub(1),
                Down => cmd.scroll = cmd.scroll.saturating_add(1),
                PageUp => cmd.scroll = cmd.scroll.saturating_sub(8),
                PageDown => cmd.scroll = cmd.scroll.saturating_add(8),
                Left if op == "blame" => cmd.left = cmd.left.saturating_sub(12),
                Right if op == "blame" => cmd.left = cmd.left.saturating_add(12),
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
        let fields = cmd.fields.clone();
        let (tx, rx) = mpsc::channel();
        cmd.rx = Some(rx);
        cmd.step = Step::Previewing;
        thread::spawn(move || {
            let _ = tx.send(preview::run(&path, &branch, host, op, &fields));
        });
    }

    fn run_command(&mut self) {
        let cmd = &mut self.commands;
        let host = cmd.host;
        let (op, _, _) = cmd.items(self.pro)[cmd.cursor];
        let [first, second, title, base, head] = cmd.fields.clone();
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
        if host && account::handles(op) {
            cmd.output.clear();
            let (send, progress) = mpsc::channel();
            cmd.progress = Some(progress);
            thread::spawn(move || {
                let result = account::run(&first, op, &second, &title, send, git::hosting);
                let _ = tx.send(result);
            });
            return;
        }
        thread::spawn(move || {
            let result = if let Some((body, sha)) = request {
                if host {
                    git::hosting(&first, &second, "line-comment", &body, &sha, &title)
                } else {
                    git::action(&path, "rebase-apply", &body)
                }
            } else if host {
                let (title, base, head) = match op {
                    "release" | "comment" | "merge" | "approve" => (title, String::new(), base),
                    "detail" | "checks" | "review-diff" | "comments" | "review-context"
                    | "line-comments" => (String::new(), String::new(), title),
                    _ => (title, base, head),
                };
                git::hosting(&first, &second, op, &title, &base, &head)
            } else if op == "default-ui" {
                git::shell::set_default(&first).map(|_| format!("Оболочка по умолчанию - {first}"))
            } else if op == "git-path" {
                git::git_save(&first)
                    .map(|info| format!("Настройки Git сохранены\n{}", git_summary(info)))
            } else if op == "seed" {
                git::seed(&path, &first)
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
            Err(_) => Err("Операция прервана".into()),
            Ok(v) => v,
        };
        let (op, _, _) = cmd.items(self.pro)[cmd.cursor];
        cmd.rx = None;
        cmd.progress = None;
        cmd.cancelling = false;
        cmd.scroll = 0;
        cmd.left = 0;
        if cmd.step == Step::GitInfo {
            cmd.context = result.unwrap_or_else(|error| format!("Git недоступен. {error}"));
            if std::env::var_os("EGIT_GIT").is_some_and(|s| !s.is_empty()) {
                cmd.output = format!(
                    "{}\nУберите EGIT_GIT и перезапустите EGit для изменения пути.",
                    cmd.context
                );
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
            cmd.warning = result.is_err();
            cmd.output = result.unwrap_or_else(|s| s);
            cmd.step = if op == "merge-preview" {
                Step::Result
            } else {
                Step::Preview
            };
            return;
        }
        cmd.step = Step::Result;
        let success = result.is_ok();
        let submitted = cmd.session.is_some();
        cmd.output = match result {
            Ok(v) if v.trim().is_empty() && readonly(op) && !submitted => "Список пуст".into(),
            Ok(v) if v.trim().is_empty() => "Готово".into(),
            Ok(v) => v,
            Err(e) => format!("Ошибка - {e}"),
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
                    self.load(path);
                    self.rescan();
                }
            } else if let Some(repo) = &self.repo {
                self.load(repo.path.clone());
            }
        }
    }
}
