//! Graph actions are pinned to an immutable SHA, never to the current row number.
use super::{git, mpsc, preview, App, Item, KeyCode, Step, L};
use crate::app::Panel::History;
use crossterm::{clipboard::CopyToClipboard, execute};
use serde_json::Value;

const COMMIT: &[Item] = &[
    ("compare", L::CompareHead, &[]),
    ("outside", L::OutsideHead, &[]),
    ("merge-preview", L::MergePreview, &[]),
    ("merge", L::Merge, &[]),
    ("cherry-pick", L::Pick, &[]),
    ("branch", L::AtCommit, &[L::BranchName]),
    ("tag", L::TagCommit, &[L::TagName]),
    ("revert", L::Revert, &[]),
    ("copy", L::CopyHash, &[]),
    ("contains", L::ContainsHash, &[]),
    ("worktree", L::NewTree, &[L::AbsolutePath]),
    ("restore-list", L::RestoreFiles, &[]),
    ("patch", L::SavePatch, &[]),
];
const TAG: &[Item] = &[
    ("compare", L::CompareHead, &[]),
    ("previous-tag", L::PreviousTag, &[]),
    ("branch", L::AtCommit, &[L::BranchName]),
    ("copy", L::CopyTag, &[]),
    ("release", L::TagRelease, &[]),
    ("archive", L::SourceZip, &[]),
    ("push-tag", L::PushTag, &[]),
    ("remove-tag", L::RemoveTag, &[]),
];
pub struct HistoryActions {
    pub items: Vec<Item>,
    hash: String,
    branch: String,
    tags: Vec<String>,
    tag: Option<usize>,
    files: Vec<(String, bool)>,
}
impl HistoryActions {
    fn root(&mut self) {
        self.items = vec![("tag-menu", L::Tag, &[]); self.tags.len()];
        self.items.extend_from_slice(COMMIT);
        self.files.clear();
        self.tag = None;
    }
    pub fn heading(&self) -> String {
        let label = self.tag.map_or(L::Actions.get(), |i| &self.tags[i]);
        format!(
            " {label}  {} → {} ",
            self.hash.get(..8).unwrap_or(&self.hash),
            self.branch
        )
    }
    pub fn label(&self, i: usize) -> String {
        let (op, label, _) = self.items[i];
        match op {
            "tag-menu" => format!(" #{0}  ›", self.tags[i]),
            "file" => {
                let (file, checked) = &self.files[i - 1];
                format!(" [{}] {file}", if *checked { "x" } else { " " })
            }
            "restore" => format!(" {label} ({})", self.files.iter().filter(|f| f.1).count()),
            _ => format!(" {label}"),
        }
    }
}

impl App {
    pub(crate) fn tag_actions(&mut self, row: usize, tag: usize) {
        self.focus = History;
        self.select(row);
        self.history_actions();
        if self
            .commands
            .history
            .as_ref()
            .is_some_and(|h| tag < h.tags.len())
        {
            self.commands.cursor = tag;
            self.command_key(KeyCode::Enter);
        }
    }

    pub(crate) fn history_actions(&mut self) {
        let Some(c) = self.selected_commit() else {
            return;
        };
        let mut history = HistoryActions {
            hash: c.hash.clone(),
            branch: self.repo.as_ref().unwrap().branch.clone(),
            tags: c
                .refs
                .split(", ")
                .filter_map(|s| s.strip_prefix("tag: ").map(str::to_owned))
                .collect(),
            tag: None,
            items: vec![],
            files: vec![],
        };
        history.root();
        self.commands.open(false);
        self.commands.history = Some(history);
    }
    pub(super) fn history_key(&mut self, key: KeyCode) -> bool {
        use KeyCode::{Char, Enter, Esc};
        use Step::{Busy, Closed, Confirm, Form, Menu};
        let cmd = &mut self.commands;
        if cmd.busy() {
            return true;
        }
        let h = cmd.history.as_mut().unwrap();
        let (op, _, labels) = h.items[cmd.cursor];
        if key == Esc && cmd.step == Menu {
            if h.tag.is_some() || !h.files.is_empty() {
                cmd.cursor = h.tag.unwrap_or_default();
                h.root();
            } else {
                cmd.step = Closed;
                cmd.history = None;
            }
            self.notice.clear();
            return true;
        }
        if !(key == Enter || (key == Char(' ') && op == "file"))
            || !matches!(cmd.step, Menu | Form | Confirm)
        {
            return false;
        }
        self.notice.clear();
        if cmd.step == Menu {
            cmd.warning = false;
            cmd.fields = Default::default();
            cmd.field = 0;
            cmd.context = h.heading();
            match op {
                "tag-menu" => {
                    h.tag = Some(cmd.cursor);
                    h.items = TAG.to_vec();
                    cmd.cursor = 0;
                    return true;
                }
                "file" => {
                    let checked = &mut h.files[cmd.cursor - 1].1;
                    *checked = !*checked;
                    return true;
                }
                "restore" => {
                    let selected: Vec<_> = h
                        .files
                        .iter()
                        .filter_map(|(name, on)| on.then_some(name))
                        .collect();
                    if selected.is_empty() {
                        self.notice = L::Required.to_string();
                        return true;
                    }
                    cmd.context.push_str(&format!(
                        "  ({}) {}",
                        selected.len(),
                        selected.into_iter().cloned().collect::<Vec<_>>().join(", ")
                    ));
                    cmd.step = Confirm;
                    return true;
                }
                "copy" => {
                    let text = h.tag.map_or(&h.hash, |i| &h.tags[i]);
                    if let Err(e) =
                        execute!(std::io::stdout(), CopyToClipboard::to_clipboard_from(text))
                    {
                        self.notice = e.to_string();
                    } else {
                        cmd.step = Closed;
                    }
                    return true;
                }
                _ if !labels.is_empty() => {
                    cmd.step = Form;
                    return true;
                }
                _ => {}
            }
        }
        if cmd.step == Form && cmd.fields[0].trim().is_empty() {
            self.notice = L::Required.to_string();
            return true;
        }
        let Some(repo) = &self.repo else {
            cmd.step = Closed;
            return true;
        };
        let path = repo.path.clone();
        let hash = h.hash.clone();
        let preview_merge = op == "merge" && cmd.step == Menu;
        let check_tag = op == "remove-tag" && cmd.step == Menu;
        let merge_plan = cmd.merge_plan.take();
        let branch = h.branch.clone();
        let value = if op == "restore" {
            serde_json::json!(h
                .files
                .iter()
                .filter_map(|(name, on)| on.then_some(name))
                .collect::<Vec<_>>())
            .to_string()
        } else if !labels.is_empty() {
            cmd.fields[0].clone()
        } else {
            h.tag.map(|i| h.tags[i].clone()).unwrap_or_default()
        };
        let (tx, rx) = mpsc::channel();
        cmd.rx = Some(rx);
        cmd.step = if preview_merge || check_tag {
            Step::Previewing
        } else {
            Busy
        };
        crate::i18n::spawn(move || {
            let result = (|| match op {
                "merge" if preview_merge => git::history_action(&path, "merge-preview", &hash, ""),
                "cherry-pick" | "revert" if git::status(&path)?.branch != branch => {
                    Err(L::Mismatch.to_string())
                }
                "merge" => preview::MergePlan::apply(merge_plan, &path),
                "remove-tag" if check_tag => git::history_action(&path, "tag-risk", &hash, &value),
                "compare" => git::history_action(&path, "head", "", ""),
                "cherry-pick" | "revert" => git::action(&path, op, &hash),
                _ => git::history_action(&path, op, &hash, &value),
            })();
            let _ = tx.send(result);
        });
        true
    }
    pub(super) fn history_done(&mut self, op: &str, result: Result<String, String>) {
        let cmd = &mut self.commands;
        let h = cmd.history.as_mut().unwrap();
        let preview_merge = cmd.step == Step::Previewing;
        cmd.step = Step::Result;
        let text = match result {
            Ok(text) => text,
            Err(error) => {
                cmd.output = error;
                return;
            }
        };
        let hash = h.hash.clone();
        match op {
            "compare" | "previous-tag" => {
                let (a, b) = if op == "compare" {
                    if hash == text {
                        cmd.output = L::NoChanges.to_string();
                        return;
                    }
                    if h.tag.is_some() {
                        (hash, text)
                    } else {
                        (text, hash)
                    }
                } else {
                    let data: Value = serde_json::from_str(&text).unwrap_or_default();
                    let Some(previous) = data["hash"].as_str() else {
                        cmd.output = L::NoPrevious.to_string();
                        return;
                    };
                    (previous.to_string(), hash)
                };
                cmd.step = Step::Closed;
                self.pair(a, b, "");
                return;
            }
            "remove-tag" if preview_merge => {
                let data: Value = serde_json::from_str(&text).unwrap_or_default();
                if data["annotated"] == false && data["unique"] == false {
                    let path = self.repo.as_ref().unwrap().path.clone();
                    let tag = h.tags[h.tag.unwrap()].clone();
                    let (tx, rx) = mpsc::channel();
                    cmd.rx = Some(rx);
                    cmd.step = Step::Busy;
                    crate::i18n::spawn(move || {
                        let _ = tx.send(git::history_action(&path, "remove-safe-tag", &hash, &tag));
                    });
                } else {
                    cmd.context.push_str(&format!("  {}", L::TagRisk));
                    cmd.step = Step::Confirm;
                }
                return;
            }
            "restore-list" => {
                let files: Vec<String> = serde_json::from_str(&text).unwrap_or_default();
                if files.is_empty() {
                    cmd.output = L::NoChanges.to_string();
                    return;
                }
                h.items = vec![("restore", L::RestoreFiles, &[])];
                h.items.resize(files.len() + 1, ("file", L::File, &[]));
                h.files = files.into_iter().map(|name| (name, false)).collect();
                cmd.step = Step::Menu;
                cmd.cursor = 1;
                return;
            }
            "merge" | "merge-preview" if op == "merge-preview" || preview_merge => {
                let data: Value = serde_json::from_str(&text).unwrap_or_default();
                if data["head"] != hash || !data["base"].is_string() {
                    cmd.output = L::GitResponse.to_string();
                    return;
                }
                let Some(plan) = preview::MergePlan::from_report(&data, &h.branch) else {
                    cmd.output = L::GitResponse.to_string();
                    return;
                };
                let result = preview::describe(Ok(text), false);
                cmd.warning = result.is_err();
                cmd.output = result.unwrap_or_else(|e| e);
                if preview_merge {
                    let direct = plan.fast_forward;
                    cmd.merge_plan = Some(plan);
                    if direct {
                        cmd.step = Step::Confirm;
                        self.history_key(KeyCode::Enter);
                    } else {
                        cmd.output = format!("{}\n{}", cmd.context, cmd.output);
                        cmd.step = Step::Preview;
                    }
                }
                return;
            }
            "worktree" => {
                let path = cmd.fields[0].clone();
                cmd.step = Step::Closed;
                cmd.history = None;
                self.load(path);
                self.rescan();
                return;
            }
            "tag" | "push-tag" | "remove-tag" | "branch" | "merge" | "cherry-pick" | "revert"
            | "restore" => {
                cmd.step = Step::Closed;
                cmd.history = None;
                let query = self.queries[1].clone();
                let file = self.history_file.clone();
                if let Some(repo) = &self.repo {
                    self.load(repo.path.clone())
                }
                if !file.is_empty() {
                    self.show_history(file)
                }
                self.queries[1] = query;
                self.filter(History);
                self.focus = History;
                if let Some(repo) = &self.repo {
                    if let Some(row) = self.indices[1]
                        .iter()
                        .position(|&i| repo.commits[i].hash == hash)
                    {
                        self.select(row)
                    }
                }
                return;
            }
            _ => {}
        }
        cmd.output = if text.trim().is_empty() {
            if matches!(op, "contains" | "outside") {
                L::NoChanges.to_string()
            } else {
                L::Done.to_string()
            }
        } else {
            text
        };
    }
}
