#[path = "audit_summary.rs"]
mod summary;
use std::collections::BTreeMap;
use std::fmt::Write;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};

#[derive(Default, Debug)]
pub struct Report {
    pub clones: Vec<ClonePair>,
    pub categories: BTreeMap<Category, Counts>,
    pub repos: Vec<Repo>,
    pub findings: Vec<Finding>,
    pub skipped: usize,
    pub scanned: usize,
}

#[derive(Debug)]
pub struct ClonePair {
    pub left: String,
    pub right: String,
    pub difference: Option<(usize, usize)>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Category {
    Build,
    Cache,
    Data,
    Logs,
    Source,
    Config,
    Other,
}

#[derive(Default, Debug)]
pub struct Repo {
    pub path: String,
    pub kind: Kind,
    pub branch: String,
    pub upstream: String,
    pub remotes: Vec<String>,
    pub folders: BTreeMap<String, Counts>,
}

#[derive(Default, Debug, Clone, Copy)]
pub struct Counts {
    pub files: usize,
    pub bytes: u64,
    pub unavailable: usize,
    pub staged: usize,
    pub unstaged: usize,
    pub untracked: usize,
}

#[derive(Default, Debug, PartialEq, Eq, Clone, Copy)]
pub enum Kind {
    #[default]
    Root,
    Nested,
    Submodule,
    Worktree,
    Folder,
}

#[derive(Debug)]
pub struct Finding {
    pub path: String,
    pub code: Code,
    pub count: usize,
}

#[derive(Debug, PartialEq, Eq, PartialOrd, Ord, Clone, Copy)]
pub enum Code {
    Inaccessible,
    GitError,
    Overlap,
    Generated,
    IgnoredTracked,
    LocalExclude,
    Skipped,
}

pub fn audit_project(
    path: &str,
    russian: bool,
    cancel: &AtomicBool,
    progress: impl Fn(usize),
) -> Result<String, String> {
    let report = crate::audit::scan(Path::new(path), cancel, progress);
    if cancel.load(Ordering::Relaxed) {
        return Err(if russian {
            "Аудит отменён"
        } else {
            "Audit cancelled"
        }
        .into());
    }
    report.map(|r| r.render(russian)).map_err(|_| {
        if russian {
            "Не удалось прочитать папку проекта. Проверьте путь и права доступа."
        } else {
            "Cannot read project folder. Check the path and permissions."
        }
        .into()
    })
}

impl Counts {
    fn add(&mut self, other: Self) {
        self.files += other.files;
        self.bytes += other.bytes;
        self.unavailable += other.unavailable;
        self.staged += other.staged;
        self.unstaged += other.unstaged;
        self.untracked += other.untracked;
    }
    fn label(self, ru: bool) -> String {
        let Self {
            staged,
            unstaged,
            untracked,
            ..
        } = self;
        if ru {
            format!("В индексе {staged}    Вне индекса {unstaged}    Новые {untracked}")
        } else {
            format!("Staged {staged}    Unstaged {unstaged}    Untracked {untracked}")
        }
    }
}

// Never export raw Git output, server URLs, absolute workspace locations or terminal controls.
fn clean(value: &str) -> String {
    if value.contains("://")
        || value.contains('@')
        || Path::new(value).is_absolute()
        || value.contains(":\\")
    {
        return "[…]".into();
    }
    let value = value
        .strip_prefix('#')
        .map_or_else(|| value.to_owned(), |s| format!("＃{s}"));
    value
        .chars()
        .map(|c| {
            if c.is_control() || matches!(c,'\u{2028}'..='\u{202e}'|'\u{2066}'..='\u{2069}') {
                '�'
            } else {
                c
            }
        })
        .collect()
}

impl Code {
    fn description(self, ru: bool) -> (&'static str, &'static str, &'static str) {
        use Code::*;
        match (self,ru) {
            (Inaccessible,true)=>("Ошибка","Нет доступа","Данные неполные. Проверьте доступ к папке и повторите аудит."),
            (Inaccessible,false)=>("Error","Inaccessible path","Results are incomplete. Check read permissions and run the audit again."),
            (GitError,true)=>("Ошибка","Не удалось прочитать данные Git","Часть сведений недоступна. Проверьте git status и права доступа в этом репозитории."),
            (GitError,false)=>("Error","Git inspection failed","Some data is unavailable. Check git status and access to this repository."),
            (Generated,true)=>("Внимание","Возможные файлы сборки и кеши","Эти пути увеличивают число изменений. Проверьте содержимое и добавьте в .gitignore только воспроизводимые файлы."),
            (Generated,false)=>("Warning","Possible build outputs and caches","These paths increase the change count. Inspect them and add only reproducible outputs to .gitignore."),
            (Overlap,true)=>("Риск","Два репозитория отслеживают одни файлы","Изменения могут попасть в обе истории. Сверьте git ls-files в обоих корнях и согласуйте, какой репозиторий должен вести эти файлы."),
            (Overlap,false)=>("Risk","Files tracked by two repositories","Changes may enter both histories. Compare git ls-files in both roots and decide which repository should own these files."),
            (IgnoredTracked,true)=>("Внимание","Отслеживаемые файлы под правилами игнорирования","Git продолжит показывать их изменения. Проверьте правило через git check-ignore -v --no-index и уточните, нужны ли файлы в проекте."),
            (IgnoredTracked,false)=>("Warning","Tracked files match ignore rules","Git still reports their changes. Inspect the rule with git check-ignore -v --no-index and review whether the files belong in the project."),
            (LocalExclude,true)=>("Сведения","Локальные правила исключения","Правила info/exclude не попадут в клон. Общие правила после проверки перенесите в .gitignore."),
            (LocalExclude,false)=>("Info","Local exclude patterns","Rules in info/exclude do not travel with a clone. Review shared patterns for inclusion in .gitignore."),
            (Skipped,true)=>("Сведения","Пропущенные пути","Поиск вложенных репозиториев пропустил эти пути. Git по-прежнему учитывает изменения. Проверьте исключения EGit и ссылки."),
            (Skipped,false)=>("Info","Skipped paths","Repository discovery skipped these paths. Git can still count changes here. Check EGit exclusions and links."),
        }
    }
}

impl Report {
    fn render(mut self, ru: bool) -> String {
        let tr = |en, rus| if ru { rus } else { en };
        let mut totals = Counts::default();
        for r in &self.repos {
            for c in r.folders.values() {
                totals.add(*c);
            }
        }
        let mut skipped = BTreeMap::<String, Vec<String>>::new();
        self.findings.retain(|f| {
            if f.code != Code::Skipped {
                return true;
            }
            let key = f.path.rsplit('/').next().unwrap_or(&f.path);
            skipped
                .entry(key.to_string())
                .or_default()
                .push(f.path.clone());
            false
        });
        let n = self.repos.iter().filter(|r| r.kind != Kind::Folder).count();
        let mut out = format!(
            "{} {n}    {} {}    {} {}\n{}\n",
            tr("Repositories", "Репозитории"),
            tr("Folders", "Папки"),
            self.scanned,
            tr("Skipped", "Пропущено"),
            self.skipped,
            totals.label(ru)
        );
        self.overview(&mut out, ru, totals);
        self.findings.sort_by(|a, b| {
            a.code
                .cmp(&b.code)
                .then_with(|| b.count.cmp(&a.count))
                .then_with(|| a.path.cmp(&b.path))
        });
        let groups: Vec<_> = self.findings.chunk_by(|a, b| a.code == b.code).collect();
        let _ = writeln!(
            out,
            "\n## {} ({})",
            tr("Findings", "Замечания"),
            groups.len()
        );
        for group in groups {
            let code = group[0].code;
            let (level, title, help) = code.description(ru);
            let _ = writeln!(
                out,
                "### [{level}] {title} ({})",
                group.iter().map(|f| f.count).sum::<usize>()
            );
            let _ = writeln!(out, "{help}");
            for f in group {
                let path = clean(&f.path);
                match code {
                    Code::Skipped | Code::Inaccessible | Code::GitError => {
                        let _ = writeln!(out, "{path}");
                    }
                    Code::LocalExclude => {
                        let _ = writeln!(out, "{path} ({} {})", tr("patterns", "правил"), f.count);
                    }
                    _ => {
                        let _ = writeln!(out, "{path} ({} {})", tr("files", "файлов"), f.count);
                    }
                }
            }
        }
        let _=writeln!(out,"\n{}",tr("Hiding a repository in EGit only changes the list. Git ignore rules affect untracked files.","Скрытие в EGit меняет только список. Правила игнорирования Git влияют на неотслеживаемые файлы."));
        let _ = writeln!(out, "\n## {}", tr("Structure", "Структура"));
        self.repos.sort_by_key(|r| {
            (
                r.kind != Kind::Folder,
                std::cmp::Reverse(r.folders.values().map(|c| c.files).sum::<usize>()),
            )
        });
        for r in self.repos {
            let kind = match r.kind {
                Kind::Root => tr("Repository", "Репозиторий"),
                Kind::Nested => tr("Independent repository", "Независимый репозиторий"),
                Kind::Submodule => tr("Submodule", "Подмодуль"),
                Kind::Worktree => tr("Linked worktree", "Связанное рабочее дерево"),
                Kind::Folder => tr("Folder", "Папка"),
            };
            let mut total = Counts::default();
            for c in r.folders.values() {
                total.add(*c);
            }
            let _ = writeln!(
                out,
                "### {} ({kind})    {}",
                clean(&r.path),
                total.metrics()
            );
            if r.kind == Kind::Folder {
                continue;
            }
            let _ = writeln!(
                out,
                "{} {}    {} {}    {} {}",
                tr("Branch", "Ветка"),
                if r.branch.is_empty() {
                    "—".into()
                } else {
                    clean(&r.branch)
                },
                tr("Upstream", "Отслеживание"),
                if r.upstream.is_empty() {
                    "—".into()
                } else {
                    clean(&r.upstream)
                },
                tr("Remotes", "Серверы"),
                if r.remotes.is_empty() {
                    "—".into()
                } else {
                    r.remotes
                        .iter()
                        .map(|s| clean(s))
                        .collect::<Vec<_>>()
                        .join(", ")
                }
            );
            let mut rows: Vec<_> = r.folders.into_iter().collect();
            rows.sort_by_key(|(_, c)| std::cmp::Reverse((c.files, c.bytes)));
            for (dir, c) in rows {
                let folder = if dir == "." {
                    tr("Root files", "Файлы в корне").to_string()
                } else {
                    clean(&dir)
                };
                let _ = writeln!(out, "{folder}    {}    {}", c.label(ru), c.size());
            }
        }
        summary::skipped(&mut out, skipped, self.skipped, ru);
        out
    }
}
