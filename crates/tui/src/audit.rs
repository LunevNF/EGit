use crate::{
    app::{App, Target},
    i18n::{self, Label as L},
};
use crossterm::{
    clipboard::CopyToClipboard,
    event::{KeyCode, MouseButton, MouseEvent, MouseEventKind},
    execute,
};
use ratatui::{layout::Position, style::Style, text::Span};
use std::collections::HashSet;
use std::sync::{
    atomic::{AtomicBool, AtomicUsize, Ordering},
    mpsc::{self, Receiver, TryRecvError},
    Arc,
};

pub struct Row {
    pub line: usize,
    pub level: usize,
    pub first: bool,
    pub text: String,
}

pub struct Audit {
    pub path: String,
    stop: Arc<AtomicBool>,
    count: Arc<AtomicUsize>,
    job: Option<Receiver<Result<String, String>>>,
    report: String,
    pub error: Option<String>,
    pub feedback: Option<String>,
    pub offset: usize,
    pub page: usize,
    width: usize,
    pub rows: Vec<Row>,
    pub cursor: usize,
    folded: HashSet<usize>,
}

// Dropping a view also detaches its private receiver. A late result from
// a cancelled scan cannot replace a newer report, even for the same path.
impl Drop for Audit {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
    }
}

impl Audit {
    pub fn start(path: String) -> Self {
        let (tx, rx) = mpsc::channel();
        let task = Self {
            path: path.clone(),
            stop: Arc::default(),
            count: Arc::default(),
            job: Some(rx),
            report: String::new(),
            error: None,
            feedback: None,
            offset: 0,
            page: 1,
            width: 0,
            rows: Vec::new(),
            cursor: 0,
            folded: HashSet::new(),
        };
        let stop = task.stop.clone();
        let count = task.count.clone();
        i18n::spawn(move || {
            let result = egit_core::audit_project(&path, i18n::code() == "ru", &stop, |n| {
                count.store(n, Ordering::Relaxed);
            });
            let _ = tx.send(result);
        });
        task
    }

    pub fn busy(&self) -> bool {
        self.job.is_some()
    }

    pub fn scanned(&self) -> usize {
        self.count.load(Ordering::Relaxed)
    }

    pub fn poll(&mut self) {
        let Some(job) = &self.job else { return };
        match job.try_recv() {
            Err(TryRecvError::Empty) => return,
            Err(TryRecvError::Disconnected) => self.error = Some(L::CheckFailed.to_string()),
            Ok(Err(message)) => self.error = Some(message),
            Ok(Ok(text)) => self.set_report(text),
        }
        self.job = None;
    }

    fn set_report(&mut self, text: String) {
        self.report = text;
        self.folded.clear();
        let mut detail = false;
        let mut lines = self.report.lines().enumerate();
        while let Some((i, line)) = lines.next() {
            if let Some(title) = line.strip_prefix("## ") {
                detail = matches!(
                    title.split_whitespace().next(),
                    Some("Structure" | "Структура" | "Skipped" | "Пропущено")
                );
                if detail {
                    self.folded.insert(i);
                }
            } else if line.starts_with("### ")
                && (detail
                    || lines
                        .clone()
                        .take(7)
                        .take_while(|(_, line)| !line.starts_with("##"))
                        .count()
                        > 6)
            {
                self.folded.insert(i);
            }
        }
        self.width = 0;
    }

    pub fn closed(&self, line: usize) -> bool {
        self.folded.contains(&line)
    }

    fn select(&mut self, index: usize) {
        self.cursor = index.min(self.rows.len().saturating_sub(1));
        self.offset = self
            .offset
            .min(self.cursor)
            .max((self.cursor + 1).saturating_sub(self.page))
            .min(self.rows.len().saturating_sub(self.page));
    }

    fn fold_all(&mut self, closed: bool) {
        self.folded.clear();
        if closed {
            for (i, line) in self.report.lines().enumerate() {
                if line.starts_with("## ") || line.starts_with("### ") {
                    self.folded.insert(i);
                }
            }
        }
        let width = self.width;
        self.rows.clear();
        self.offset = 0;
        self.width = 0;
        self.reflow(width, self.page);
    }

    fn toggle(&mut self, expand: Option<bool>) {
        let Some(mut index) = self
            .rows
            .iter()
            .take(self.cursor + 1)
            .rposition(|r| r.level > 0 && r.first)
        else {
            return;
        };
        if expand == Some(false)
            && self.closed(self.rows[index].line)
            && self.rows[index].level == 3
        {
            let Some(parent) = self.rows[..index]
                .iter()
                .rposition(|r| r.level == 2 && r.first)
            else {
                return;
            };
            index = parent;
        }
        let line = self.rows[index].line;
        self.select(index);
        if expand.unwrap_or(self.closed(line)) {
            self.folded.remove(&line);
        } else {
            self.folded.insert(line);
        }
        let width = self.width;
        self.width = 0;
        self.reflow(width, self.page);
    }

    // Cache wrapped rows once per terminal width. A report can be longer
    // than ratatui's u16 scroll range. Never slice a grapheme or a wide cell.
    pub fn reflow(&mut self, width: usize, page: usize) {
        self.page = page.max(1);
        if self.width != width {
            let anchor = self.rows.get(self.cursor).map(|r| r.line);
            self.width = width;
            self.rows.clear();
            let mut hidden = None;
            for (i, line) in self.report.lines().enumerate() {
                let (heading, mut text) = if let Some(title) = line.strip_prefix("## ") {
                    (2, title)
                } else if let Some(title) = line.strip_prefix("### ") {
                    (3, title)
                } else {
                    (0, line)
                };
                if hidden.is_some_and(|level| heading == 0 || heading > level) {
                    continue;
                }
                hidden = self.closed(i).then_some(heading);
                let mut first = true;
                let width = width.saturating_sub(match heading {
                    2 => 2,
                    3 => 4,
                    _ => 0,
                });
                while !text.is_empty() {
                    let mut used = 0;
                    let mut end = 0;
                    let mut space = 0;
                    for glyph in Span::raw(text).styled_graphemes(Style::default()) {
                        used += Span::raw(glyph.symbol).width();
                        if used > width && end > 0 {
                            break;
                        }
                        end += glyph.symbol.len();
                        if glyph.symbol == " " {
                            space = end;
                        }
                    }
                    if end < text.len() && space > 0 && !text[..space].trim().is_empty() {
                        end = space;
                    }
                    if end == 0 {
                        break;
                    }
                    self.rows.push(Row {
                        line: i,
                        level: heading,
                        first,
                        text: text[..end].to_owned(),
                    });
                    first = false;
                    text = &text[end..];
                }
                if line.is_empty() {
                    self.rows.push(Row {
                        line: i,
                        level: 0,
                        first: true,
                        text: String::new(),
                    });
                }
            }
            self.cursor = if let Some(line) = anchor {
                self.rows.partition_point(|r| r.line < line)
            } else {
                self.rows
                    .iter()
                    .take(self.page)
                    .position(|r| r.level > 0)
                    .unwrap_or_default()
            };
        }
        self.select(self.cursor);
    }
}

impl App {
    pub fn audit_key(&mut self, code: KeyCode) {
        use KeyCode::*;
        let Some(task) = &mut self.audit else { return };
        task.feedback = None;
        match code {
            Esc | Char('q') => self.audit = None,
            Home => task.select(0),
            End => task.select(task.rows.len()),
            Up | Char('k') => task.select(task.cursor.saturating_sub(1)),
            Down | Char('j') => task.select(task.cursor + 1),
            PageDown => task.select(task.cursor + task.page),
            PageUp => task.select(task.cursor.saturating_sub(task.page)),
            Enter | Char(' ') => task.toggle(None),
            Char('+' | '=') => task.fold_all(false),
            Char('-') => task.fold_all(true),
            Left => task.toggle(Some(false)),
            Right => task.toggle(Some(true)),
            Tab | BackTab => {
                let mut headings = task
                    .rows
                    .iter()
                    .enumerate()
                    .filter(|(_, r)| r.level > 0 && r.first)
                    .map(|(i, _)| i);
                let next = if code == Tab {
                    headings
                        .clone()
                        .find(|&i| i > task.cursor)
                        .or_else(|| headings.next())
                } else {
                    headings
                        .clone()
                        .rfind(|&i| i < task.cursor)
                        .or_else(|| headings.next_back())
                };
                if let Some(i) = next {
                    task.select(i);
                }
            }
            Char('c' | 'C') if !task.report.is_empty() => {
                let copy = CopyToClipboard::to_clipboard_from(&task.report);
                task.feedback = Some(match execute!(std::io::stdout(), copy) {
                    Ok(_) => L::AuditSent.to_string(),
                    Err(e) => format!("{}: {e}", L::Error),
                });
            }
            _ => {}
        }
    }

    pub fn audit_mouse(&mut self, event: MouseEvent) {
        let code = match event.kind {
            MouseEventKind::Down(MouseButton::Left) => {
                let pos = Position::new(event.column, event.row);
                match self.targets.iter().find(|(rect, _)| rect.contains(pos)) {
                    Some((_, Target::SelectLine(i))) => {
                        if let Some(task) = &mut self.audit {
                            task.select(*i);
                        }
                        KeyCode::Enter
                    }
                    Some((_, Target::Escape)) => KeyCode::Esc,
                    Some((_, Target::Key(c))) => KeyCode::Char(*c),
                    _ => return,
                }
            }
            MouseEventKind::ScrollUp | MouseEventKind::ScrollDown => {
                if let Some(task) = &mut self.audit {
                    let old = task.offset;
                    let next = if event.kind == MouseEventKind::ScrollUp {
                        old.saturating_sub(3)
                    } else {
                        (old + 3).min(task.rows.len().saturating_sub(task.page))
                    };
                    task.offset = next;
                    task.select(next + task.cursor.saturating_sub(old));
                }
                return;
            }
            _ => return,
        };
        self.audit_key(code);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{app::Panel, snapshot};
    use crossterm::event::KeyModifiers;
    use egit_core::catalog::Project;
    use std::{
        fs, thread,
        time::{Duration, Instant},
    };

    fn start(app: &mut App, label: L) {
        app.key(KeyCode::Char('e').into());
        let menu = app.tree.menu.as_mut().unwrap();
        menu.cursor = menu
            .labels
            .iter()
            .position(|name| name.ends_with(label.get()))
            .unwrap();
        app.key(KeyCode::Enter.into());
    }

    fn finish(app: &mut App) {
        let task = app.audit.as_mut().unwrap();
        let now = Instant::now();
        while task.busy() {
            task.poll();
            assert!(now.elapsed() < Duration::from_secs(8));
            thread::sleep(Duration::from_millis(5));
        }
    }

    #[test]
    fn report_outline_retains_full_copy_and_selection() {
        i18n::select("en");
        let mut app = App::new(String::new());
        app.audit = Some(Audit::start(String::new()));
        finish(&mut app);
        let task = app.audit.as_mut().unwrap();
        task.error = None;
        let mut report = String::from("Repos 2\nChanged 20\n## Largest changes\nsource\n## Local clones\nmain +13\n## Structure\n### Folder 🦀\nrepo-info\n## Skipped (655)\n### __pycache__ (655)\n");
        for i in 0..655 {
            report.push_str(&format!("cache/{i}\n"));
        }
        task.set_report(report.clone());
        let screen = snapshot(&mut app, 96, 24).unwrap();
        assert!(
            screen.contains("▾ Largest changes")
                && screen.contains("main +13")
                && screen.contains("▸ Structure"),
            "{screen}"
        );
        assert!(!screen.contains("__pycache__") && !screen.contains("repo-info"));
        app.key(KeyCode::Tab.into());
        app.key(KeyCode::Enter.into());
        let screen = snapshot(&mut app, 96, 24).unwrap();
        assert!(
            !screen.contains("main +13") && screen.contains("▸ Local clones"),
            "{screen}"
        );
        app.key(KeyCode::Right.into());
        app.key(KeyCode::Tab.into());
        app.key(KeyCode::Right.into());
        app.key(KeyCode::Tab.into());
        app.key(KeyCode::Enter.into());
        let screen = snapshot(&mut app, 96, 24).unwrap();
        assert!(screen.contains("repo-info"), "{screen}");
        let target = app.targets.iter().find(|(_,t)| matches!(t,Target::SelectLine(i) if app.audit.as_ref().unwrap().rows[*i].text.starts_with("Skipped"))).unwrap().0;
        app.mouse(MouseEvent {
            kind: MouseEventKind::Down(MouseButton::Left),
            column: target.x,
            row: target.y,
            modifiers: KeyModifiers::NONE,
        });
        let screen = snapshot(&mut app, 96, 24).unwrap();
        assert!(
            screen.contains("▸ __pycache__") && !screen.contains("cache/0"),
            "{screen}"
        );
        app.key(KeyCode::Tab.into());
        app.key(KeyCode::Enter.into());
        let _ = snapshot(&mut app, 26, 8).unwrap();
        app.key(KeyCode::End.into());
        let screen = snapshot(&mut app, 26, 8).unwrap();
        assert!(screen.contains("cache/654"), "{screen}");
        app.key(KeyCode::Left.into());
        app.key(KeyCode::Left.into());
        let screen = snapshot(&mut app, 96, 24).unwrap();
        assert!(
            screen.contains("▸ Skipped") && !screen.contains("cache/654"),
            "{screen}"
        );
        app.key(KeyCode::Char('-').into());
        let screen = snapshot(&mut app, 96, 24).unwrap();
        assert!(!screen.contains("main +13"), "{screen}");
        app.key(KeyCode::Char('+').into());
        app.key(KeyCode::End.into());
        let screen = snapshot(&mut app, 96, 24).unwrap();
        assert!(screen.contains("cache/654"), "{screen}");
        assert_eq!(app.audit.as_ref().unwrap().report, report);
    }

    #[test]
    fn audit_project_selection_cancel_restart_scroll_and_close() {
        let dir = std::env::temp_dir().join(format!("egit-audit-tui-{}", std::process::id()));
        fs::create_dir(&dir).unwrap();
        let path = dir.join("child");
        fs::create_dir(&path).unwrap();
        let root = dir.to_str().unwrap();
        let child = path.to_str().unwrap();
        i18n::select("ru");
        let mut app = App::new(root.into());
        app.projects.push(Project {
            name: "child".into(),
            provider: None,
            activity: 0,
            path: child.into(),
            branch: "main".into(),
            kind: "worktree".into(),
        });
        app.filter(Panel::Projects);
        start(&mut app, L::Audit);
        let task = app.audit.as_ref().unwrap();
        assert_eq!(task.path, child);
        let stop = task.stop.clone();
        let screen = snapshot(&mut app, 68, 12).unwrap();
        assert!(
            screen.contains(L::Cancel.get()) && screen.contains(L::Folders.get()),
            "{screen}"
        );
        app.key(KeyCode::Esc.into());
        assert!(app.audit.is_none() && stop.load(Ordering::Relaxed));
        start(&mut app, L::AuditWorkspace);
        assert_eq!(app.audit.as_ref().unwrap().path, root);
        finish(&mut app);
        let screen = snapshot(&mut app, 96, 24).unwrap();
        assert!(
            screen.contains(L::AuditCopy.get())
                && app.audit.as_ref().unwrap().report.contains("Структура"),
            "{screen}"
        );
        assert!(!app.audit.as_ref().unwrap().report.contains(root));
        let compact = snapshot(&mut app, 26, 8).unwrap();
        assert!(
            compact.contains(L::AuditCopy.get()) && compact.contains(L::AuditBack.get()),
            "{compact}"
        );
        app.key(KeyCode::PageDown.into());
        assert!(app.audit.as_ref().unwrap().offset > 0);
        app.key(KeyCode::End.into());
        let task = app.audit.as_ref().unwrap();
        assert_eq!(task.offset + task.page, task.rows.len());
        app.key(KeyCode::Home.into());
        assert_eq!(app.audit.as_ref().unwrap().offset, 0);
        let close = app
            .targets
            .iter()
            .find(|(_, target)| matches!(target, Target::Escape))
            .unwrap()
            .0;
        app.mouse(MouseEvent {
            kind: MouseEventKind::Down(MouseButton::Left),
            column: close.x,
            row: close.y,
            modifiers: KeyModifiers::NONE,
        });
        assert!(app.audit.is_none());
        assert_eq!(app.selected_project().unwrap().path, child);
        fs::remove_dir(path).unwrap();
        fs::remove_dir(dir).unwrap();
        i18n::select("en");
        start(&mut app, L::Audit);
        finish(&mut app);
        let failed = snapshot(&mut app, 72, 12).unwrap();
        assert!(
            failed.contains(L::AuditBack.get()) && !failed.contains(L::AuditCopy.get()),
            "{failed}"
        );
        assert!(app.audit.as_ref().unwrap().error.is_some());
    }
}
