//! One in-flight Git read per window. Fast navigation replaces the queued request.
use crate::i18n::Label as L;
use crate::{
    app::{App, Comparison},
    patch::PatchData,
};
use std::{
    sync::mpsc::{self, Receiver, TryRecvError},
    thread,
};

struct Query {
    repo: String,
    mode: &'static str,
    a: String,
    b: String,
    file: String,
    editable: bool,
}

impl Query {
    fn new(app: &App, c: &Comparison) -> Option<Self> {
        let (mode, a, b, file, editable) = if c.paired() {
            (
                "pair",
                c.a.clone(),
                c.b.clone(),
                app.history_file.clone(),
                false,
            )
        } else if c.active() {
            (
                "commit",
                c.single.clone(),
                String::new(),
                app.history_file.clone(),
                false,
            )
        } else {
            let f = app.file()?;
            (
                f.mode,
                String::new(),
                String::new(),
                f.name.clone(),
                matches!(f.mode, "staged" | "worktree") && f.code == "M",
            )
        };
        Some(Self {
            repo: app.repo.as_ref()?.path.clone(),
            mode,
            a,
            b,
            file,
            editable,
        })
    }

    fn read(self) -> Result<PatchData, String> {
        let raw = egit_core::diff(&self.repo, self.mode, &self.a, &self.b, &self.file)?;
        let working = !matches!(self.mode, "pair" | "commit");
        Ok(PatchData::parse(
            raw,
            self.editable,
            working.then_some(self.file.as_str()),
        ))
    }
}

pub(crate) enum After {
    Show,
    File(String),
    Hunk(usize),
    Manual(Comparison),
}

#[derive(Default)]
pub(crate) struct Loader {
    running: Option<Receiver<Result<PatchData, String>>>,
    queued: Option<Query>,
    target: Option<After>,
    pub error: Option<String>,
}

impl Loader {
    pub fn loading(&self) -> bool {
        self.target.is_some()
    }
    pub fn manual(&self) -> bool {
        matches!(self.target, Some(After::Manual(_)))
    }

    fn schedule(&mut self, query: Option<Query>, target: After) {
        self.target = query.as_ref().map(|_| target);
        self.queued = query;
        self.error = None;
    }

    fn poll(&mut self) -> Option<(After, Result<PatchData, String>)> {
        if let Some(rx) = &self.running {
            let result = match rx.try_recv() {
                Ok(data) => data,
                Err(TryRecvError::Empty) => return None,
                Err(_) => Err(L::ReadStopped.get().into()),
            };
            self.running = None;
            // A newer selection or an empty panel invalidates even a completed read.
            if self.queued.is_none() {
                return Some((self.target.take()?, result));
            }
        }
        let query = self.queued.take()?;
        let (tx, rx) = mpsc::channel();
        if let Err(e) = thread::Builder::new()
            .name("egit-diff".into())
            .spawn(move || {
                let _ = tx.send(query.read());
            })
        {
            return Some((self.target.take()?, Err(e.to_string())));
        }
        self.running = Some(rx);
        None
    }
}

impl App {
    pub(crate) fn update_patch(&mut self) {
        self.request_patch(After::Show)
    }

    pub(crate) fn request_patch(&mut self, after: After) {
        self.patch = PatchData::default();
        self.cursor[3] = 0;
        self.diff
            .schedule(Query::new(self, &self.comparison), after);
    }

    pub(crate) fn manual_pair(&mut self, c: Comparison) {
        self.diff.schedule(Query::new(self, &c), After::Manual(c));
    }

    pub(crate) fn cancel_manual(&mut self) {
        if self.diff.manual() {
            self.diff.schedule(None, After::Show);
            if self.patch.lines.is_empty() {
                self.update_patch();
            }
        }
    }

    pub(crate) fn poll_patch(&mut self) {
        if let Some((after, result)) = self.diff.poll() {
            self.install_patch(after, result);
        }
    }

    // --snapshot has no event loop. Only read the final selection after launch arguments.
    pub(crate) fn snapshot_patch(&mut self) {
        if let (Some(query), Some(after)) = (self.diff.queued.take(), self.diff.target.take()) {
            self.install_patch(after, query.read());
        }
    }

    fn install_patch(&mut self, after: After, result: Result<PatchData, String>) {
        self.patch = match result {
            Ok(patch) => patch,
            Err(error) => {
                if matches!(after, After::Manual(_)) {
                    self.notice = error;
                    if self.patch.lines.is_empty() {
                        self.update_patch();
                    }
                } else {
                    self.diff.error = Some(error);
                }
                return;
            }
        };
        match after {
            After::Show => {}
            After::Manual(c) => {
                self.prompt = None;
                self.comparison = c;
                self.cursor[2..].fill(0);
            }
            After::Hunk(index) => {
                if let Some(&row) = self
                    .patch
                    .hunks
                    .get(index)
                    .or_else(|| self.patch.hunks.last())
                {
                    self.cursor[3] = row;
                }
            }
            After::File(file) => {
                if let Some(i) = self.patch.files.iter().position(|f| f.name == file) {
                    self.cursor[2] = i;
                    self.cursor[3] = self.patch.offsets[i];
                } else {
                    self.notice = format!("{}: {file}", L::NotCompared);
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        app::{Panel, Prompt},
        snapshot,
    };
    use crossterm::event::KeyCode;
    use std::{
        fs,
        time::{Duration, Instant, SystemTime},
    };

    #[test]
    fn switch_project_during_read_coalesces_navigation() {
        let stamp = SystemTime::now()
            .duration_since(SystemTime::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let path = std::env::temp_dir().join(format!("egit-diff-{}-{stamp}", std::process::id()));
        fs::create_dir(&path).unwrap();
        let root = path.to_str().unwrap();
        egit_core::init(root, "main").unwrap();
        for name in ["a", "b", "c"] {
            fs::write(path.join(name), format!("new {name}")).unwrap();
        }
        let mut app = App::new(root.into());
        // Hold a response from a previous project while the selection changes.
        let (tx, rx) = mpsc::channel();
        app.diff.running = Some(rx);
        app.diff.target = Some(After::Show);
        app.load(root.into());
        app.focus = Panel::Files;
        app.select(1);
        app.select(2);
        app.poll_patch();
        assert_eq!(app.diff.queued.as_ref().unwrap().file, "c");
        assert!(snapshot(&mut app, 128, 36)
            .unwrap()
            .contains("Loading changes"));
        tx.send(Err("stale".into())).unwrap();
        app.poll_patch();
        assert!(app.diff.error.is_none());
        let deadline = Instant::now() + Duration::from_secs(15);
        while app.diff.loading() {
            assert!(Instant::now() < deadline);
            app.poll_patch();
            thread::sleep(Duration::from_millis(5));
        }
        assert!(app.diff.error.is_none(), "{:?}", app.diff.error);
        assert_eq!(app.patch.files[0].name, "c");
        let text = snapshot(&mut app, 128, 36).unwrap();
        assert!(text.contains("DIFF c") && text.contains("+new c"));
        app.select(0);
        app.snapshot_patch();
        assert!(app.patch.lines.iter().any(|line| line == "+new a"));
        fs::remove_dir_all(path).unwrap();
    }

    #[test]
    fn cancelled_manual_pair_ignores_late_success() {
        let mut app = App::new("root".into());
        app.patch.lines = vec!["original".into()];
        let (tx, rx) = mpsc::channel();
        app.diff.running = Some(rx);
        app.diff.target = Some(After::Manual(Comparison::default()));
        app.prompt = Some(Prompt::ShaPair);
        app.key(KeyCode::Esc.into());
        tx.send(Ok(PatchData::default())).unwrap();
        app.poll_patch();
        assert!(app.prompt.is_none());
        assert_eq!(app.patch.lines, ["original"]);
        assert!(!app.diff.loading());
    }

    #[test]
    fn restores_selected_file_and_hunk_without_stealing_focus() {
        let mut app = App::new("root".into());
        let data = || {
            PatchData::parse("diff --git a/a b/a\n--- a/a\n+++ b/a\n@@ -1 +1 @@\n-old\n+new\ndiff --git a/b b/b\n--- a/b\n+++ b/b\n@@ -5 +5 @@\n-old\n+new\n".into(),true,None)
        };
        app.install_patch(After::File("b".into()), Ok(data()));
        assert_eq!(app.cursor[2], 1);
        assert_eq!(app.cursor[3], app.patch.offsets[1]);
        assert_eq!(app.focus, Panel::Projects);
        app.install_patch(After::Hunk(5), Ok(data()));
        assert_eq!(app.cursor[3], app.patch.hunks[1]);
        app.install_patch(
            After::Manual(Comparison::default()),
            Err("invalid SHA".into()),
        );
        assert_eq!(app.notice, "invalid SHA");
        assert_eq!(app.cursor[3], app.patch.hunks[1]);
    }
}
