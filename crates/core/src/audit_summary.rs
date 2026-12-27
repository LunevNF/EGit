use super::{clean, Category, Counts, Kind, Report};
use std::collections::BTreeMap;
use std::fmt::Write;

impl Counts {
    pub(super) fn size(self) -> String {
        if self.files > 0 && self.files == self.unavailable {
            return "—".into();
        }
        let mut size = self.bytes as f64;
        let mut unit = "B";
        for next in ["KiB", "MiB", "GiB", "TiB"] {
            if size < 1024.0 {
                break;
            }
            size /= 1024.0;
            unit = next;
        }
        let prefix = if self.unavailable == 0 { "" } else { "≥ " };
        if unit == "B" {
            format!("{prefix}{} B", self.bytes)
        } else {
            if self.unavailable > 0 {
                // A lower bound must not be rounded above the measured size.
                let measured = (size * 100.0).floor() / 100.0;
                format!("{prefix}{measured:.2} {unit}")
            } else {
                format!("{size:.1} {unit}")
            }
        }
    }
    pub(super) fn metrics(self) -> String {
        format!("{}    {}", self.files, self.size())
    }
}

impl Category {
    fn label(self, ru: bool) -> &'static str {
        let (en, rus) = match self {
            Self::Build => ("Build outputs and binaries", "Сборки и бинарные файлы"),
            Self::Cache => ("Caches and dependencies", "Кеши и зависимости"),
            Self::Data => ("Datasets and models", "Наборы данных и модели"),
            Self::Logs => ("Logs and traces", "Журналы и трассировки"),
            Self::Source => ("Source code", "Исходный код"),
            Self::Config => ("Configuration and text", "Конфигурация и тексты"),
            Self::Other => ("Other", "Прочее"),
        };
        if ru {
            rus
        } else {
            en
        }
    }
}

impl Report {
    pub(super) fn overview(&self, out: &mut String, ru: bool, totals: Counts) {
        let tr = |en, rus| if ru { rus } else { en };
        let mut sources = BTreeMap::<String, Counts>::new();
        for r in &self.repos {
            if r.kind == Kind::Folder {
                continue;
            }
            for (dir, c) in &r.folders {
                let location = if dir == "." {
                    let root = tr("Root files", "Файлы в корне");
                    format!("{} ({root})", r.path)
                } else {
                    let folder = dir.split('/').next().unwrap_or(dir);
                    if r.path == "." {
                        folder.to_owned()
                    } else {
                        format!("{}/{folder}", r.path)
                    }
                };
                sources.entry(location).or_default().add(*c);
            }
        }
        if totals.files > 0 {
            let _ = writeln!(
                out,
                "\n## {} ({} / {})",
                tr("Largest changes", "Основные изменения"),
                totals.files,
                totals.size()
            );
            let mut rows: Vec<_> = sources.into_iter().collect();
            rows.sort_by_key(|(_, c)| std::cmp::Reverse((c.files, c.bytes)));
            for (name, c) in rows.iter().take(6) {
                let _ = writeln!(out, "{}    {}", clean(name), c.metrics());
            }
            let _ = writeln!(out, "\n## {}", tr("Categories", "Категории"));
            let mut groups: Vec<_> = self.categories.iter().collect();
            groups.sort_by_key(|(_, c)| std::cmp::Reverse((c.files, c.bytes)));
            for (category, c) in groups {
                let _ = writeln!(out, "{}    {}", category.label(ru), c.metrics());
            }
            if totals.unavailable > 0 {
                let _ = writeln!(
                    out,
                    "{} {}",
                    tr("Size unavailable for paths", "Путей без размера"),
                    totals.unavailable
                );
            }
        }
        if !self.clones.is_empty() {
            let _ = writeln!(
                out,
                "\n## {} ({})",
                tr("Local clones", "Локальные копии"),
                self.clones.len()
            );
            let branches: BTreeMap<_, _> = self
                .repos
                .iter()
                .map(|r| (&r.path, clean(&r.branch)))
                .collect();
            for pair in &self.clones {
                let left = clean(&pair.left);
                let right = clean(&pair.right);
                let msg = if let Some((a, b)) = pair.difference {
                    let _ = writeln!(out, "{left} (+{a}) / {right} (+{b})");
                    match (a, b) {
                        (0, 0) => tr("Identical HEADs.", "HEAD совпадают."),
                        (0, _) => tr("The second copy is ahead.", "Вторая копия впереди."),
                        (_, 0) => tr("The first copy is ahead.", "Первая копия впереди."),
                        _ => tr(
                            "Histories diverged. Inspect both before syncing.",
                            "Истории разошлись. Перед синхронизацией проверьте обе копии.",
                        ),
                    }
                } else {
                    let _ = writeln!(out, "{left} / {right}");
                    tr(
                        "Insufficient local history to compare.",
                        "Для сравнения недостаточно локальной истории.",
                    )
                };
                let a = &branches[&pair.left];
                let b = &branches[&pair.right];
                if a != b {
                    let _ = writeln!(
                        out,
                        "{} {a} / {b}. {msg}",
                        tr("Different branches", "Разные ветки")
                    );
                } else {
                    let _ = writeln!(out, "{a}    {msg}");
                }
            }
            let _=writeln!(out,"{}",tr("Counts show commits unique to each HEAD. Check branches and local edits before syncing.","В скобках — уникальные коммиты каждого HEAD. Перед синхронизацией проверьте ветки и локальные правки."));
        }
    }
}

pub(super) fn skipped(
    out: &mut String,
    groups: BTreeMap<String, Vec<String>>,
    count: usize,
    ru: bool,
) {
    if groups.is_empty() {
        return;
    }
    let _ = writeln!(
        out,
        "\n## {} ({count})",
        if ru { "Пропущено" } else { "Skipped" }
    );
    let mut groups: Vec<_> = groups.into_iter().collect();
    groups.sort_by_key(|(_, paths)| std::cmp::Reverse(paths.len()));
    for (name, paths) in groups {
        let _ = writeln!(out, "### {} ({})", clean(&name), paths.len());
        for path in paths {
            let _ = writeln!(out, "{}", clean(&path));
        }
    }
}
