use super::*;
use crate::app::{Panel, Prompt};
use crossterm::event::{KeyCode, KeyModifiers, MouseButton, MouseEvent, MouseEventKind};
use egit_core::catalog::Project;
use std::fs;

fn russian_app(root: String) -> App {
    i18n::select("ru");
    App::new(root)
}

fn press(app: &mut App, key: KeyCode) {
    assert!(!app.key(key.into()));
}
fn type_keys(app: &mut App, keys: &str) {
    for c in keys.chars() {
        press(app, KeyCode::Char(c));
    }
}

#[test]
fn keyboard_search_and_layout() {
    let mut app = russian_app("workspace".into());
    for name in ["Бета", "Альфа"] {
        app.projects.push(Project {
            provider: None,
            activity: 0,
            name: name.into(),
            path: format!("workspace/{name}"),
            branch: "main".into(),
            kind: "worktree".into(),
        });
    }
    app.filter(Panel::Projects);
    let text = snapshot(&mut app, 128, 36).unwrap();
    for label in [
        "ПРОЕКТЫ 2 / 2",
        "ГРАФ",
        "ИЗМЕНЕНИЯ",
        "DIFF",
        "Профи",
        "Кибер",
        "Альфа",
    ] {
        assert!(text.contains(label), "{label}");
    }
    type_keys(&mut app, "/АЛЬФ main workspace");
    press(&mut app, KeyCode::Enter);
    assert_eq!(app.selected_project().unwrap().name, "Альфа");
    assert_eq!(app.count(Panel::Projects), 1);
    press(&mut app, KeyCode::Esc);
    assert_eq!(app.count(Panel::Projects), 2);
    type_keys(&mut app, "to2");
    let text = snapshot(&mut app, 96, 23).unwrap();
    assert!(text.contains("Матрица") && text.contains("Лёгкий"));
    let text = snapshot(&mut app, 52, 15).unwrap();
    assert!(text.contains("ГРАФ") && !text.contains("ПРОЕКТЫ"));
    type_keys(&mut app, "?");
    assert_eq!(app.prompt, Some(Prompt::Help));
    for (w, h) in [(12, 5), (26, 8), (80, 20), (180, 50)] {
        snapshot(&mut app, w, h).unwrap();
    }
}

#[test]
fn header_keeps_space_after_a_long_repository_name() {
    let mut app = russian_app("workspace".into());
    app.repo = Some(app::Repo {
        path: format!("{}/文書/тест", "project/".repeat(12)),
        branch: "main".into(),
        upstream: None,
        upstream_gone: false,
        ahead: 0,
        behind: 0,
        files: Vec::new(),
        commits: Vec::new(),
    });
    for width in [125, 128, 160] {
        let screen = snapshot(&mut app, width, 36).unwrap();
        assert!(screen.lines().next().unwrap().contains("/тест  Коммиты"));
    }
}

#[test]
fn mouse_switches_theme_and_focus() {
    let mut app = russian_app("workspace".into());
    let text = snapshot(&mut app, 128, 36).unwrap();
    let x = text
        .lines()
        .next()
        .unwrap()
        .split("Кибер")
        .next()
        .unwrap()
        .chars()
        .count();
    let click = |column, row| MouseEvent {
        kind: MouseEventKind::Down(MouseButton::Left),
        column,
        row,
        modifiers: KeyModifiers::empty(),
    };
    app.mouse(click(x as u16, 0));
    assert_eq!(app.theme, 1);
    app.mouse(click(62, 23));
    assert!(app.focus == Panel::Patch);
}

fn history_app() -> App {
    use egit_core::Commit;
    let mut app = russian_app("workspace".into());
    let commits = ["aaaaaaa1", "bbbbbbb2", "ccccccc3"]
        .into_iter()
        .map(|hash| Commit {
            hash: hash.repeat(5),
            parents: vec!["a".repeat(40), "b".repeat(40)],
            title: "Правка".into(),
            author: "Автор".into(),
            email: "author@example.invalid".into(),
            original_author: String::new(),
            original_email: String::new(),
            mapped_email: String::new(),
            linked_emails: Vec::new(),
            global_profile: false,
            date: "2026-01-15".into(),
            refs: String::new(),
            lane: 0,
            edges: vec![[0, 0]],
        })
        .collect();
    app.repo = Some(app::Repo {
        path: "".into(),
        branch: "main".into(),
        upstream: None,
        upstream_gone: false,
        ahead: 0,
        behind: 0,
        files: vec![],
        commits,
    });
    app.filter(Panel::History);
    app
}

#[test]
fn history_navigation_keeps_preview_selection_and_working_file_in_sync() {
    let mut app = history_app();
    app.repo.as_mut().unwrap().files = ["first", "second"]
        .map(|name| app::File {
            name: name.into(),
            mode: "worktree",
            code: "M".into(),
        })
        .into();
    type_keys(&mut app, "3j2");
    assert_eq!(app.comparison.single, "aaaaaaa1".repeat(5));
    press(&mut app, KeyCode::Down);
    assert_eq!(app.comparison.single, "bbbbbbb2".repeat(5));
    press(&mut app, KeyCode::Tab);
    assert_eq!(app.focus, Panel::Files);
    assert!(app.comparison.active());
    type_keys(&mut app, "y");
    assert_eq!(app.commands.fields[0], app.comparison.single);
    press(&mut app, KeyCode::Esc);
    press(&mut app, KeyCode::Esc);
    type_keys(&mut app, "3");
    assert_eq!(app.file().unwrap().name, "second");
}

#[test]
fn searching_for_second_commit_preserves_pin() {
    let mut app = history_app();
    type_keys(&mut app, "2a");
    app.prompt = Some(Prompt::HistorySearch);
    type_keys(&mut app, "ccccccc3");
    press(&mut app, KeyCode::Enter);
    assert_eq!(app.comparison.a, "aaaaaaa1".repeat(5));
    assert_eq!(app.selected_commit().unwrap().hash, "ccccccc3".repeat(5));
    assert!(snapshot(&mut app, 128, 36)
        .unwrap()
        .contains("Выберите второй коммит"));
    press(&mut app, KeyCode::Enter);
    assert_eq!(app.comparison.b, "ccccccc3".repeat(5));
    assert!(app.comparison.paired());
}

#[test]
fn narrow_search_keeps_cursor_and_end_of_path_visible() {
    let mut app = history_app();
    type_keys(&mut app, "/workspace/long-name/документы/文件.txt");
    for (width, height) in [(26, 8), (80, 24), (128, 36)] {
        let screen = snapshot(&mut app, width, height).unwrap();
        assert!(screen.contains("文件.txt█"), "{screen}");
    }
}

#[test]
fn comparison_swaps_and_returns() {
    let mut app = history_app();
    type_keys(&mut app, "2ajjbxz");
    let text = snapshot(&mut app, 128, 36).unwrap();
    assert!(text.contains("ccccccc3 → aaaaaaa1") && !text.contains("ПРОЕКТЫ"));
    press(&mut app, KeyCode::Esc);
    press(&mut app, KeyCode::Esc);
    assert!(!app.comparison.active() && app.focus == Panel::History);
    assert_eq!(app.cursor[1], 2);
    type_keys(&mut app, "m");
    assert_eq!(app.comparison.a, "a".repeat(40));
    type_keys(&mut app, "m");
    assert_eq!(app.comparison.a, "b".repeat(40));
    type_keys(&mut app, "dневерный ввод");
    press(&mut app, KeyCode::Enter);
    assert!(app.notice.contains("SHA"));
    press(&mut app, KeyCode::Esc);
    assert_eq!(app.comparison.a, "b".repeat(40));
    press(&mut app, KeyCode::Esc);
    type_keys(&mut app, "k");
    assert_eq!(app.cursor[1], 1);
}

#[test]
fn explicit_init_stage_and_unstage_in_scratch_directory() {
    let dir = env::temp_dir().join(format!(
        "egit-tui-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    fs::create_dir(&dir).unwrap();
    let mut app = russian_app(dir.to_str().unwrap().into());
    fs::create_dir_all(dir.join("src/nested")).unwrap();
    fs::write(dir.join("src/nested/файл.txt"), "пример").unwrap();
    type_keys(&mut app, "imain");
    assert!(!dir.join(".git").exists());
    press(&mut app, KeyCode::Enter);
    while app.scanning() {
        app.poll_scan();
        std::thread::sleep(Duration::from_millis(10));
    }
    assert!(dir.join(".git").exists(), "{}", app.notice);
    assert_eq!(app.file().unwrap().mode, "untracked");
    type_keys(&mut app, "3");
    let screen = snapshot(&mut app, 128, 36).unwrap();
    assert!(screen.contains("файл.txt") && screen.contains("src/nested"));
    let checkbox = |app: &App| {
        app.targets
            .iter()
            .find(|(_, target)| matches!(target, app::Target::Check(0)))
            .unwrap()
            .0
    };
    let list_x = checkbox(&app).x;
    let tree = app
        .targets
        .iter()
        .find(|(_, target)| matches!(target, app::Target::FileView(true)))
        .unwrap()
        .0;
    let click = |pos: ratatui::layout::Rect| MouseEvent {
        kind: MouseEventKind::Down(MouseButton::Left),
        column: pos.x,
        row: pos.y,
        modifiers: KeyModifiers::empty(),
    };
    app.mouse(click(tree));
    let nested = snapshot(&mut app, 128, 36).unwrap();
    assert!(nested.contains("src/") && nested.contains("nested/"));
    let check = checkbox(&app);
    assert_eq!(check.x, list_x + 4);
    app.mouse(click(check));
    assert_eq!(app.file().unwrap().mode, "staged");
    press(&mut app, KeyCode::F(10));
    assert!(!app.file_tree);
    type_keys(&mut app, "c");
    assert!(app.prompt == Some(Prompt::CommitMessage));
    press(&mut app, KeyCode::Esc);
    type_keys(&mut app, " ");
    assert_eq!(app.file().unwrap().mode, "untracked");
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn list_and_tree_share_comparison_indices_and_scroll_offsets() {
    let mut app = history_app();
    app.focus = Panel::Files;
    app.comparison.single = "a".repeat(40);
    let diff = ["a/one.rs", "a/two.rs", "b/c/one.rs"]
        .map(|p| format!("diff --git a/{p} b/{p}\n--- a/{p}\n+++ b/{p}\n@@ -1 +1 @@\n-a\n+b\n"))
        .concat();
    app.patch = patch::PatchData::parse(diff, false, None);
    let screen = snapshot(&mut app, 128, 36).unwrap();
    assert!(screen.contains("Список") && screen.contains("Дерево"));
    let secondary = app
        .targets
        .iter()
        .filter(|(_, t)| matches!(t, app::Target::Row(Panel::Files, 2)))
        .nth(1)
        .unwrap()
        .0;
    app.mouse(MouseEvent {
        kind: MouseEventKind::Down(MouseButton::Left),
        column: secondary.x,
        row: secondary.y,
        modifiers: KeyModifiers::empty(),
    });
    assert_eq!(app.cursor[2], 2);
    assert_eq!(app.cursor[3], app.patch.offsets[2]);
    press(&mut app, KeyCode::F(10));
    let screen = snapshot(&mut app, 128, 36).unwrap();
    assert_eq!(screen.matches("▾ a/").count(), 1);
    assert!(!app
        .targets
        .iter()
        .any(|(_, t)| matches!(t, app::Target::Check(_))));
    for (width, height) in [(26, 8), (80, 24), (96, 66)] {
        snapshot(&mut app, width, height).unwrap();
        assert!(app
            .targets
            .iter()
            .any(|(_, t)| matches!(t, app::Target::Row(Panel::Files, 2))));
        assert_eq!(app.cursor[3], app.patch.offsets[2]);
    }
    press(&mut app, KeyCode::Up);
    assert_eq!(app.cursor[3], app.patch.offsets[1]);
}

#[test]
fn hub_keyboard_tabs_guarded_commands_and_resizes() {
    use commands::Step;
    let mut app = russian_app("workspace".into());
    app.repo = Some(app::Repo {
        path: "workspace/project".into(),
        branch: "main".into(),
        upstream: Some("origin/main".into()),
        upstream_gone: false,
        ahead: 3,
        behind: 4,
        files: vec![],
        commits: vec![],
    });
    type_keys(&mut app, "s");
    let screen = snapshot(&mut app, 128, 40).unwrap();
    assert!(
        screen.contains("Входящие 4") && screen.contains("Исходящие 3"),
        "{screen}"
    );
    type_keys(&mut app, "l");
    assert!(app.commands.step == Step::Busy);
    wait_command(&mut app);
    if app.commands.step == Step::Result {
        press(&mut app, KeyCode::Esc);
    }
    assert!(app.commands.step == Step::Closed);
    type_keys(&mut app, "4x");
    assert!(app.commands.step == Step::Closed);
    assert!(!snapshot(&mut app, 120, 40)
        .unwrap()
        .contains("Завершить текущую"));
    type_keys(&mut app, "j");
    press(&mut app, KeyCode::Enter);
    assert_eq!(app.commands.items(true)[app.commands.cursor].0, "release");
    press(&mut app, KeyCode::Esc);
    assert_eq!(app.hub.as_ref().unwrap().cursor, 1);
    for c in "1234a".chars() {
        press(&mut app, KeyCode::Char(c));
        for (w, h) in [(26, 8), (80, 20), (65, 80), (120, 35), (180, 42)] {
            snapshot(&mut app, w, h).unwrap();
        }
    }
    press(&mut app, KeyCode::Esc);
    assert!(matches!(
        app.hub.as_ref().map(|h| h.page),
        Some(hub::Page::Flow)
    ));
    press(&mut app, KeyCode::Esc);
    assert!(app.hub.is_none());
}
#[test]
fn command_palette_guards_writes_and_returns_to_context() {
    use crate::commands::Step;
    let mut app = russian_app("workspace".into());
    app.repo = Some(app::Repo {
        path: "workspace/project".into(),
        branch: "main".into(),
        upstream: None,
        upstream_gone: false,
        ahead: 0,
        behind: 0,
        files: vec![],
        commits: vec![],
    });
    type_keys(&mut app, "3gj");
    press(&mut app, KeyCode::Enter);
    type_keys(&mut app, "develop");
    assert!(app.commands.step == Step::Form);
    let text = snapshot(&mut app, 128, 36).unwrap();
    for label in ["develop", "выполнить"] {
        assert!(text.contains(label));
    }
    for _ in 0..2 {
        press(&mut app, KeyCode::Esc);
    }
    assert!(app.commands.step == Step::Closed);
    assert_eq!(app.focus, Panel::Files);
    type_keys(&mut app, "s");
    assert!(matches!(
        app.hub.as_ref().map(|h| h.page),
        Some(hub::Page::Server)
    ));
    type_keys(&mut app, "mj");
    press(&mut app, KeyCode::Enter);
    press(&mut app, KeyCode::Right);
    assert_eq!(app.commands.fields[0], "gitlab");
    for (w, h) in [(26, 8), (80, 20), (128, 36)] {
        snapshot(&mut app, w, h).unwrap();
    }
}

#[test]
fn hunk_navigation_without_confirmation() {
    let mut app = russian_app("workspace".into());
    app.repo = Some(app::Repo {
        path: "workspace/project".into(),
        branch: "main".into(),
        upstream: None,
        upstream_gone: false,
        ahead: 0,
        behind: 0,
        files: vec![app::File {
            name: "demo".into(),
            mode: "worktree",
            code: "M".into(),
        }],
        commits: vec![],
    });
    app.patch.hunks = vec![1, 3];
    app.patch.lines = [
        "diff --git a/demo b/demo",
        "@@ -1 +1 @@",
        "+один",
        "@@ -33 +33 @@",
        "+два",
    ]
    .map(str::to_owned)
    .into();
    type_keys(&mut app, "4]]u");
    assert!(app.prompt.is_none());
    assert!(
        !app.notice.is_empty(),
        "Invalid demo path should report an error"
    );
    assert_eq!(app.hunk_index(), Some(1));
    type_keys(&mut app, "[");
    assert_eq!(app.hunk_index(), Some(0));
    app.patch.files.push(crate::patch::Delta::default());
    app.focus = Panel::Files;
    let screen = snapshot(&mut app, 80, 24).unwrap();
    assert!(
        screen.contains("U блок") && screen.contains("Z Развернуть"),
        "{screen}"
    );
    let rect = app
        .targets
        .iter()
        .find(|(_, target)| matches!(target, app::Target::Key('u')))
        .unwrap()
        .0;
    app.mouse(MouseEvent {
        kind: MouseEventKind::Down(MouseButton::Left),
        column: rect.x,
        row: rect.y,
        modifiers: KeyModifiers::empty(),
    });
    assert!(app.prompt.is_none());
    assert_eq!(app.focus, Panel::Patch);
}

#[test]
fn blame_scroll_and_worktree_commands() {
    use crate::commands::Step;
    let mut app = russian_app("workspace".into());
    type_keys(&mut app, "3g");
    let cmd = &mut app.commands;
    let items = cmd.items(true);
    for op in ["worktree", "worktrees", "blame"] {
        assert!(items.iter().any(|item| item.0 == op));
    }
    cmd.cursor = items.iter().position(|item| item.0 == "blame").unwrap();
    cmd.step = Step::Result;
    cmd.output = "Старая строка\n123456789012новая строка".into();
    press(&mut app, KeyCode::Down);
    press(&mut app, KeyCode::Right);
    let text = snapshot(&mut app, 128, 36).unwrap();
    assert!(text.contains("новая строка") && !text.contains("123456789012"));
    press(&mut app, KeyCode::Esc);
    press(&mut app, KeyCode::Esc);
    assert_eq!(app.focus, Panel::Files);
}

#[test]
fn quoted_renames_keep_utf8_paths_and_review_position() {
    let patch = r#"diff --git "a/\320\257.txt" "b/\320\256 \"file\".txt"
rename from "\320\257.txt"
rename to "\320\256 \"file\".txt"
--- "a/\320\257.txt"
+++ "b/\320\256 \"file\".txt"
@@ -3 +8 @@
-было
+стало
diff --git a/plain "b/\320\257"
rename from plain
rename to "\320\257"
"#;
    let json = serde_json::json!({"patch":patch,"sha":"hash"});
    let mut session = commands::session::Session::parse(&json.to_string(), true).unwrap();
    session.select(2);
    let request: serde_json::Value = serde_json::from_str(&session.request().unwrap()).unwrap();
    assert_eq!(request["oldPath"], "Я.txt");
    assert_eq!(request["path"], "Ю \"file\".txt");
    assert_eq!(request["line"], 8);
    let files = &session.patch.as_ref().unwrap().files;
    assert_eq!(files[1].old_name, "plain");
    assert_eq!(files[1].name, "Я");
    assert_eq!(files[1].code, 'R');
}

#[test]
fn patch_alignment_and_file_navigation() {
    let data=crate::patch::PatchData::parse("diff --git a/a b/a\n--- a/a\n+++ b/a\n@@ -8,2 +8,2 @@\n next\n-old\n+new\ndiff --git a/b b/b\nnew file mode 100644\n--- /dev/null\n+++ b/b\n@@ -0,0 +1 @@\n+привет\n".into(),false,None);
    assert_eq!(data.numbers[2], (Some(9), None));
    assert_eq!(data.numbers[3], (None, Some(9)));
    assert_eq!(data.files[0].removed, 1);
    assert_eq!(data.files[1].code, 'A');
    assert_eq!(data.files[1].added, 1);
    let mut app = russian_app("workspace".into());
    app.comparison.a = "aaaaaaa1".into();
    app.comparison.b = "bbbbbbb2".into();
    app.patch = data;
    let first = snapshot(&mut app, 128, 36).unwrap();
    assert!(first.contains("aaaaaaa1 → bbbbbbb2") && !first.contains("привет"));
    press(&mut app, KeyCode::Right);
    let next = snapshot(&mut app, 128, 36).unwrap();
    assert!(next.contains("привет") && !next.contains("+new"));
    assert_eq!(
        app.compare_args(),
        ["--compare", "aaaaaaa1", "bbbbbbb2", "b"]
    );
    app.patch.files[1].name = "long/path/to/some/repository/отчёт.md".into();
    let screen = snapshot(&mut app, 128, 36).unwrap();
    let mut rows = screen
        .lines()
        .skip_while(|line| !line.contains("A отчёт.md"));
    let row = rows.next().unwrap();
    assert!(row.contains("+1 −0"), "{screen}");
    assert!(rows.next().unwrap().contains("repository"), "{screen}");
}

#[test]
fn server_login_without_repository_keeps_provider_and_shows_consent() {
    use app::Target;
    use commands::Step;
    let mut app = russian_app("workspace".into());
    assert!(app.repo.is_none());
    app.pro = false;
    type_keys(&mut app, "s");
    assert!(snapshot(&mut app, 80, 20)
        .unwrap()
        .contains("Войти через браузер"));
    press(&mut app, KeyCode::Enter);
    type_keys(&mut app, "x");
    press(&mut app, KeyCode::Backspace);
    assert_eq!(app.commands.fields[0], "github");
    press(&mut app, KeyCode::Enter);
    assert!(app.commands.step == Step::Confirm);
    let text = snapshot(&mut app, 60, 16).unwrap();
    assert!(text.contains("repo") && text.contains("закрытые"));
    press(&mut app, KeyCode::Esc);
    snapshot(&mut app, 60, 16).unwrap();
    let rect = app
        .targets
        .iter()
        .find(|(_, target)| matches!(target, Target::Provider(1)))
        .unwrap()
        .0;
    app.mouse(MouseEvent {
        kind: MouseEventKind::Down(MouseButton::Left),
        column: rect.x,
        row: rect.y,
        modifiers: KeyModifiers::empty(),
    });
    assert_eq!(app.commands.fields[0], "gitlab");
    press(&mut app, KeyCode::Enter);
    assert!(snapshot(&mut app, 60, 16).unwrap().contains("api"));
    for _ in 0..3 {
        press(&mut app, KeyCode::Esc);
    }
    app.shortcut(true, "configure");
    assert_eq!(app.commands.fields[0], "gitlab");
    press(&mut app, KeyCode::Enter);
    type_keys(&mut app, "https://git.example");
    press(&mut app, KeyCode::Enter);
    type_keys(&mut app, "public-123");
    press(&mut app, KeyCode::Enter);
    let text = snapshot(&mut app, 80, 20).unwrap();
    assert!(app.commands.step == Step::Confirm);
    assert!(text.contains("https://git.example") && text.contains("public-123"));
}

#[test]
fn private_repository_form_names_server_once_and_submits_directly() {
    let mut app = russian_app("workspace".into());
    app.shortcut(true, "repo");
    assert!(app.commands.submits("repo") && !app.commands.submits("public-repo"));
    app.commands.profiles = vec![commands::Profile {
        id: "github".into(),
        host: "https://github.com".into(),
        connected: true,
    }];
    app.commands.select_provider(0);
    press(&mut app, KeyCode::Enter);
    type_keys(&mut app, "Demo");
    let screen = snapshot(&mut app, 100, 24).unwrap();
    assert_eq!(
        screen.to_lowercase().matches("github").count(),
        1,
        "{screen}"
    );
    assert!(screen.contains("выполнить"), "{screen}");
    press(&mut app, KeyCode::Esc);
}

#[test]
fn github_code_and_cancellation_remain_visible_on_small_screen() {
    let mut app = russian_app("workspace".into());
    app.shortcut(true, "login");
    app.commands.step = commands::Step::Busy;
    app.commands.output = "AAAA-BBBB".into();
    let text = snapshot(&mut app, 40, 12).unwrap();
    assert!(text.contains("AAAA-BBBB") && text.contains("Esc Отменить"));
    app.commands.cancelling = true;
    let text = snapshot(&mut app, 40, 12).unwrap();
    assert!(text.contains("Отмена входа") && !text.contains("AAAA-BBBB"));
}

#[test]
fn review_and_direct_commands() {
    let mut app = russian_app("workspace".into());
    type_keys(&mut app, "s");
    for op in [
        "login",
        "whoami",
        "profile",
        "configure",
        "reset-profile",
        "logout",
        "approve",
        "comments",
        "review-diff",
        "public-repo",
    ] {
        assert!(app.commands.items(true).iter().any(|entry| entry.0 == op));
    }
    press(&mut app, KeyCode::Esc);
    type_keys(&mut app, "f");
    let text = snapshot(&mut app, 128, 36).unwrap();
    assert!(text.contains("Git Flow") && text.contains("hotfix"));
    press(&mut app, KeyCode::Esc);
    type_keys(&mut app, "g");
    for op in [
        "conflicts",
        "conflict",
        "rebase",
        "rebase-autosquash",
        "rebase-merges",
        "rebase-skip",
        "seed",
    ] {
        assert!(app.commands.items(true).iter().any(|entry| entry.0 == op));
    }
}
#[test]
fn block_resolution_preserves_manual_edits_line_endings_and_undo() {
    let mut app = russian_app("workspace".into());
    let first = "<<<<<<<<< HEAD\r\nнаша\r\n||||||||| base\r\nбаза\r\n=========\r\nих\r\n>>>>>>>>> topic\r\n";
    let second = "<<<<<<<<< HEAD\r\na\r\n=========\r\nb\r\n>>>>>>>>> topic\r\n";
    let input = serde_json::json!({"base":"","ours":"","theirs":"","markerSize":9,"result":format!("вручную\r\n{first}между\r\n{second}хвост")});
    app.editor = Some(conflict::Editor::new("demo", &input.to_string()).unwrap());
    let screen = snapshot(&mut app, 80, 24).unwrap();
    assert!(screen.contains("F6 наши") && screen.contains("F9 следующий"));
    press(&mut app, KeyCode::F(6));
    let after_first = format!("вручную\r\nнаша\r\nмежду\r\n{second}хвост");
    assert_eq!(app.editor.as_ref().unwrap().text(), after_first);
    press(&mut app, KeyCode::F(8));
    assert_eq!(
        app.editor.as_ref().unwrap().text(),
        "вручную\r\nнаша\r\nмежду\r\na\r\nb\r\nхвост"
    );
    app.key(crossterm::event::KeyEvent::new(
        KeyCode::Char('z'),
        KeyModifiers::CONTROL,
    ));
    assert_eq!(app.editor.as_ref().unwrap().text(), after_first);
    press(&mut app, KeyCode::F(7));
    assert_eq!(
        app.editor.as_ref().unwrap().text(),
        "вручную\r\nнаша\r\nмежду\r\nb\r\nхвост"
    );
}

fn wait_command(app: &mut App) {
    let deadline = std::time::Instant::now() + Duration::from_secs(60);
    while app.commands.busy() {
        app.poll_command();
        assert!(std::time::Instant::now() < deadline);
        std::thread::sleep(Duration::from_millis(10));
    }
}

#[test]
fn failed_merge_preview_keeps_the_form_without_running_git_merge() {
    let mut app = history_app();
    app.shortcut(false, "merge");
    type_keys(&mut app, "feature");
    press(&mut app, KeyCode::Enter);
    wait_command(&mut app);
    assert!(app.commands.step == commands::Step::Form);
    assert!(app.notice.contains("Проверка не выполнена"));
    assert_eq!(app.commands.fields[0], "feature");
    app.pro = false;
    app.shortcut(false, "merge-preview");
    assert!(app.commands.step == commands::Step::Form);
    assert_eq!(app.commands.fields[0], "HEAD");
}

#[test]
fn release_preview_checks_both_targets_without_changing_the_checkout() {
    let dir = env::temp_dir().join(format!(
        "egit-merge-preview-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    fs::create_dir(&dir).unwrap();
    let path = dir.to_str().unwrap();
    egit_core::init(path, "main").unwrap();
    let git = |args: &[&str]| {
        let out = std::process::Command::new("git")
            .current_dir(&dir)
            .args(args)
            .output()
            .unwrap();
        assert!(
            out.status.success(),
            "{}",
            String::from_utf8_lossy(&out.stderr)
        );
        String::from_utf8(out.stdout).unwrap()
    };
    // Both fixture commands and EGit's own merge need an identity on clean runners.
    git(&["config", "--local", "user.name", "EGit"]);
    git(&["config", "--local", "user.email", "t@example.invalid"]);
    git(&["config", "--local", "commit.gpgsign", "false"]);
    let commit = |value: &str| {
        fs::write(dir.join("page"), value).unwrap();
        git(&["add", "page"]);
        git(&["commit", "-m", value]);
    };
    commit("База");
    git(&["branch", "develop"]);
    commit("Основа");
    git(&["switch", "-c", "release/1", "develop"]);
    commit("Релиз");
    let mut app = russian_app(path.into());
    app.load(path.into());
    let before = git(&["show-ref"]);
    app.shortcut(false, "finish");
    wait_command(&mut app);
    assert!(app.commands.step == commands::Step::Preview && app.commands.warning);
    let screen = snapshot(&mut app, 128, 36).unwrap();
    for label in [
        "release/1 -> main",
        "page",
        "release/1 -> develop",
        "Конфликтов не найдено",
    ] {
        assert!(screen.contains(label), "{label} {screen}");
    }
    press(&mut app, KeyCode::Esc);
    assert!(app.commands.step == commands::Step::Menu);
    app.shortcut(false, "merge");
    type_keys(&mut app, "main");
    press(&mut app, KeyCode::Enter);
    wait_command(&mut app);
    assert!(app.commands.warning && app.commands.output.contains("page"));
    press(&mut app, KeyCode::Esc);
    app.shortcut(false, "merge-preview");
    press(&mut app, KeyCode::Enter);
    type_keys(&mut app, "develop");
    press(&mut app, KeyCode::Enter);
    wait_command(&mut app);
    assert!(app.commands.step == commands::Step::Result && !app.commands.warning);
    assert_eq!(git(&["show-ref"]), before);
    assert_eq!(git(&["branch", "--show-current"]).trim(), "release/1");
    assert!(git(&["status", "--porcelain"]).is_empty());
    assert_eq!(fs::read_to_string(dir.join("page")).unwrap(), "Релиз");

    // Now deliberately merge in this disposable repository. Opening a
    // conflict from the simple mode must not stage it or enable pro mode.
    let error = egit_core::action(path, "merge", "main").unwrap_err();
    assert!(!git(&["ls-files", "-u"]).is_empty(), "{error}");
    press(&mut app, KeyCode::Esc);
    press(&mut app, KeyCode::Esc);
    assert!(app.commands.step == commands::Step::Closed);
    app.load(path.into());
    app.pro = false;
    type_keys(&mut app, "3 ");
    wait_command(&mut app);
    assert!(!app.pro && app.editor.is_some(), "{}", app.commands.output);
    press(&mut app, KeyCode::F(7));
    press(&mut app, KeyCode::F(10));
    assert!(!git(&["ls-files", "-u"]).is_empty());
    press(&mut app, KeyCode::Enter);
    assert!(app.editor.is_none(), "{}", app.notice);
    assert!(git(&["ls-files", "-u"]).is_empty());
    assert_eq!(git(&["show", ":page"]).trim(), "Основа");
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn conflict_editor_keeps_exact_source_and_guards_writes() {
    let mut app = russian_app("workspace".into());
    let input = serde_json::json!({"base":"основа","ours":"наш\r\n","theirs":"их\r\n","result":"<<<<<<< HEAD\r\nнаш\r\n=======\r\nих\r\n>>>>>>> feature\r\n"});
    app.editor = Some(conflict::Editor::new("пример", &input.to_string()).unwrap());
    let text = snapshot(&mut app, 128, 36).unwrap();
    for label in ["F2 База", "F3 Наши", "F4 Их", "Результат"] {
        assert!(text.contains(label));
    }
    press(&mut app, KeyCode::F(3));
    press(&mut app, KeyCode::End);
    type_keys(&mut app, " вариант");
    press(&mut app, KeyCode::F(10));
    let editor = app.editor.as_ref().unwrap();
    assert_eq!(editor.confirm, Some(true));
    let value: serde_json::Value = serde_json::from_str(&editor.request()).unwrap();
    assert_eq!(value["result"], "наш вариант\r\n");
    assert_eq!(value["original"], input["result"]);
    press(&mut app, KeyCode::Esc);
    press(&mut app, KeyCode::Esc);
    assert_eq!(app.editor.as_ref().unwrap().confirm, Some(false));
    press(&mut app, KeyCode::Enter);
    assert!(app.editor.is_none());
}

#[test]
fn live_filter_and_mouse_menu() {
    let mut app = russian_app("workspace".into());
    for name in ["editor", "tools"] {
        app.projects.push(Project {
            provider: None,
            activity: 0,
            name: name.into(),
            path: format!("workspace/{name}"),
            branch: "main".into(),
            kind: "worktree".into(),
        });
    }
    app.filter(Panel::Projects);
    type_keys(&mut app, "/editor");
    assert_eq!(app.count(Panel::Projects), 1);
    let text = snapshot(&mut app, 128, 36).unwrap();
    assert!(text.contains("editor█") && !text.contains("tools"));
    press(&mut app, KeyCode::Esc);
    type_keys(&mut app, "s");
    snapshot(&mut app, 128, 36).unwrap();
    let (rect, _) = app
        .targets
        .iter()
        .find(|(_, target)| matches!(target, app::Target::Menu(1)))
        .unwrap();
    app.mouse(MouseEvent {
        kind: MouseEventKind::Down(MouseButton::Left),
        column: rect.x,
        row: rect.y,
        modifiers: KeyModifiers::empty(),
    });
    assert_eq!(app.commands.cursor, 1);
    assert!(app.commands.step == commands::Step::Form);
}

#[test]
fn plan_changes_order_and_requires_explicit_confirmation() {
    use commands::{session::Session, Step};
    let mut app = russian_app("workspace".into());
    let cmd = &mut app.commands;
    cmd.open(false);
    cmd.cursor = cmd
        .items(true)
        .iter()
        .position(|item| item.0 == "rebase-plan")
        .unwrap();
    cmd.step = Step::Choose;
    let plan = serde_json::json!({"branch":"test","base":"main","steps":[
        {"sha":"aaa","title":"Первый","action":"pick"},
        {"sha":"bbb","title":"Второй","action":"pick"}
    ]});
    cmd.session = Some(Session::parse(&plan.to_string(), false).unwrap());
    type_keys(&mut app, "]");
    press(&mut app, KeyCode::Left);
    let session = app.commands.session.as_ref().unwrap();
    assert_eq!(session.data["steps"][1]["action"], "drop");
    assert_eq!(session.data["steps"][1]["sha"], "aaa");
    press(&mut app, KeyCode::Enter);
    assert!(app.commands.step == Step::Confirm);
    assert!(snapshot(&mut app, 115, 23).unwrap().contains("drop: 1"));
    press(&mut app, KeyCode::Esc);
    assert!(app.commands.step == Step::Choose);
    assert!(snapshot(&mut app, 115, 23).unwrap().contains("Второй"));
    press(&mut app, KeyCode::Esc);
    assert!(app.commands.step == Step::Form && app.commands.session.is_none());
}

#[test]
fn review_tracks_file_side_and_draft_without_a_write() {
    use commands::{session::Session, Step};
    let mut app = russian_app("workspace".into());
    let cmd = &mut app.commands;
    cmd.open(true);
    cmd.cursor = cmd
        .items(true)
        .iter()
        .position(|item| item.0 == "review-context")
        .unwrap();
    cmd.step = Step::Choose;
    let response = serde_json::json!({"sha":"test","base":"base","start":"start",
        "patch":"diff --git a/old file b/new file\n--- a/old file\n+++ b/new file\n@@ -21 +12 @@\n-Удалено\n+Добавлено\n"});
    cmd.session = Some(Session::parse(&response.to_string(), true).unwrap());
    press(&mut app, KeyCode::Enter);
    assert!(app.commands.step == Step::Choose);
    press(&mut app, KeyCode::Down);
    press(&mut app, KeyCode::Enter);
    type_keys(&mut app, "Проверить");
    let request = |a: &App| {
        serde_json::from_str::<serde_json::Value>(
            &a.commands.session.as_ref().unwrap().request().unwrap(),
        )
        .unwrap()
    };
    let left = request(&app);
    assert_eq!(left["line"], 21);
    assert_eq!(left["side"], "LEFT");
    assert_eq!(left["oldPath"], "old file");
    assert_eq!(left["expectedBase"], "base");
    press(&mut app, KeyCode::Esc);
    press(&mut app, KeyCode::Down);
    let right = request(&app);
    assert_eq!(right["side"], "RIGHT");
    assert_eq!(right["line"], 12);
    assert_eq!(right["path"], "new file");
    assert_eq!(right["body"], "");
    press(&mut app, KeyCode::Up);
    press(&mut app, KeyCode::Enter);
    assert!(snapshot(&mut app, 96, 20).unwrap().contains("Проверить"));
    assert!(snapshot(&mut app, 96, 20).unwrap().contains("опубликовать"));
    press(&mut app, KeyCode::Esc);
    assert!(app.commands.step == Step::Choose);
}

#[test]
fn default_choice_does_not_need_repo_and_escape_skips_saving() {
    let mut app = russian_app("workspace".into());
    press(&mut app, KeyCode::F(6));
    let old = app.commands.fields[0].clone();
    assert!(app.commands.step == commands::Step::Form);
    press(&mut app, KeyCode::Right);
    assert_ne!(old, app.commands.fields[0]);
    press(&mut app, KeyCode::Enter);
    assert!(app.commands.step == commands::Step::Confirm);
    press(&mut app, KeyCode::Esc);
    assert_eq!(old, egit_core::shell::default_shell());
}

#[test]
fn git_path_roundtrip_without_repo() {
    let child = "EGIT_TEST_TUI_GIT_PATH";
    if let Some(dir) = env::var_os(child) {
        let dir = PathBuf::from(dir);
        for key in ["APPDATA", "HOME", "XDG_CONFIG_HOME"] {
            assert_eq!(env::var_os(key).as_deref(), Some(dir.as_os_str()));
        }
        let mut app = russian_app(dir.to_str().unwrap().into());
        app.pro = false;
        press(&mut app, KeyCode::F(8));
        wait_command(&mut app);
        if env::var_os("EGIT_GIT").is_some() {
            assert!(app.commands.step == commands::Step::Result);
            assert!(app.commands.output.contains("EGIT_GIT"));
            return;
        }
        let auto = egit_core::git_check("").unwrap();
        assert!(app.commands.step == commands::Step::Form);
        assert!(app.commands.context.contains("недоступен"));
        type_keys(&mut app, "relative");
        press(&mut app, KeyCode::Enter);
        wait_command(&mut app);
        assert!(app.commands.step == commands::Step::Form && !app.notice.is_empty());
        press(&mut app, KeyCode::F(2));
        type_keys(&mut app, &format!("\"{}\"", auto.path));
        press(&mut app, KeyCode::Enter);
        wait_command(&mut app);
        assert!(app.commands.step == commands::Step::Confirm);
        assert!(app.commands.output.contains(&auto.version));
        press(&mut app, KeyCode::Esc);
        assert!(egit_core::git_info().is_err());
        for expected in ["custom", "auto"] {
            press(&mut app, KeyCode::Enter);
            wait_command(&mut app);
            assert!(app.commands.step == commands::Step::Confirm);
            press(&mut app, KeyCode::Enter);
            wait_command(&mut app);
            assert!(
                app.commands.step == commands::Step::Result,
                "{}",
                app.notice
            );
            assert_eq!(egit_core::git_info().unwrap().source, expected);
            while app.scanning() {
                app.poll_scan();
                std::thread::sleep(Duration::from_millis(10));
            }
            press(&mut app, KeyCode::Esc);
            press(&mut app, KeyCode::Esc);
            press(&mut app, KeyCode::F(8));
            wait_command(&mut app);
            let screen = snapshot(&mut app, 80, 24).unwrap();
            assert!(
                screen.contains(&auto.version) && screen.contains("F2 Авто"),
                "{screen}"
            );
            assert!(app.commands.context.contains(&auto.path));
            press(&mut app, KeyCode::F(2));
            assert!(app.commands.fields[0].is_empty());
        }
        return;
    }

    // The preference is shared with the GUI. Only write it in isolated child profiles.
    let dir = env::temp_dir().join(format!(
        "egit-tui-path-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    fs::create_dir(&dir).unwrap();
    let profile = if cfg!(target_os = "macos") {
        dir.join("Library/Application Support")
    } else {
        dir.clone()
    }
    .join("MySoft/EGit");
    fs::create_dir_all(&profile).unwrap();
    fs::write(profile.join("git-path"), "missing").unwrap();
    for forced in [false, true] {
        let mut cmd = std::process::Command::new(env::current_exe().unwrap());
        cmd.args([
            "--exact",
            "tests::git_path_roundtrip_without_repo",
            "--nocapture",
        ])
        .env(child, &dir)
        .env("APPDATA", &dir)
        .env("HOME", &dir)
        .env("XDG_CONFIG_HOME", &dir)
        .env("EGIT_CACHE_DIR", dir.join("cache"))
        .env_remove("EGIT_GIT");
        if forced {
            cmd.env("EGIT_GIT", dir.join("invalid"));
        }
        let result = cmd.output().unwrap();
        if !result.status.success() {
            fs::remove_dir_all(&dir).unwrap();
            panic!("{}", String::from_utf8_lossy(&result.stderr));
        }
    }
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn command_modes_keep_distinct_bindings() {
    let mut app = russian_app("workspace".into());
    type_keys(&mut app, "og");
    let list = app.commands.items(app.pro);
    assert!(list.iter().any(|entry| entry.0 == "seed"));
    assert!(!list.iter().any(|entry| entry.0 == "rebase"));
    press(&mut app, KeyCode::Esc);
    type_keys(&mut app, "or");
    assert!(app.commands.host && app.commands.step == commands::Step::Form);
    assert_eq!(app.commands.items(app.pro)[app.commands.cursor].0, "create");
}

#[test]
fn theme_picker_previews_cancel_and_keyboard_commit() {
    use egit_core::{shell::THEME_COUNT, themes::EXTRA_THEMES};
    let mut app = russian_app("root".into());
    app.focus = Panel::History;
    app.cursor[1] = 7;
    press(&mut app, KeyCode::F(7));
    let full = snapshot(&mut app, 128, 36).unwrap();
    assert_eq!(THEME_COUNT, 54);
    for (_, name, _) in EXTRA_THEMES {
        assert!(full.contains(name), "Missing theme {name}");
    }
    press(&mut app, KeyCode::Right);
    assert_eq!(app.picker.as_ref().unwrap().selected, 1);
    assert!(full.contains("Тёмные (34)") && full.contains("Светлые (20)"));
    assert!(full.contains("*01 Кибер"));
    type_keys(&mut app, "34");
    press(&mut app, KeyCode::Right);
    assert_eq!(app.picker.as_ref().unwrap().selected, 3);
    let preview = snapshot(&mut app, 128, 36).unwrap();
    assert!(preview.contains("*01 Кибер") && preview.contains("35 Бело-чёрная"));
    press(&mut app, KeyCode::Up);
    assert_eq!(app.picker.as_ref().unwrap().selected, 42);
    press(&mut app, KeyCode::End);
    assert_eq!(app.theme, 0);
    for (w, h) in [(26, 8), (52, 15), (80, 20), (128, 36)] {
        let small = snapshot(&mut app, w, h).unwrap();
        assert!(small.contains("Темы 54/54") && small.contains("Esc отмена"));
        assert!(small.contains(EXTRA_THEMES.last().unwrap().1));
    }
    press(&mut app, KeyCode::Esc);
    assert!(app.picker.is_none());
    assert_eq!(app.theme, 0);
    press(&mut app, KeyCode::F(7));
    type_keys(&mut app, "54");
    press(&mut app, KeyCode::Enter);
    assert_eq!(app.theme, 53);
    assert!(app.picker.is_none());
    assert_eq!(app.focus, Panel::History);
    assert_eq!(app.cursor[1], 7);
    type_keys(&mut app, "t");
    assert_eq!(app.theme, 0);
}

#[test]
fn open_theme_list_and_choose_with_mouse() {
    use app::Target;
    let mut app = russian_app("workspace".into());
    let click = |rect: ratatui::layout::Rect| MouseEvent {
        kind: MouseEventKind::Down(MouseButton::Left),
        column: rect.x,
        row: rect.y,
        modifiers: KeyModifiers::empty(),
    };
    snapshot(&mut app, 80, 20).unwrap();
    let button = app
        .targets
        .iter()
        .find(|(_, t)| matches!(t, Target::Themes))
        .unwrap()
        .0;
    app.mouse(click(button));
    assert!(app.picker.is_some());
    snapshot(&mut app, 80, 20).unwrap();
    let entry = app
        .targets
        .iter()
        .find(|(_, t)| matches!(t, Target::Theme(17)))
        .unwrap()
        .0;
    app.mouse(click(entry));
    assert!(app.picker.is_none());
    assert_eq!(app.theme, 17);
}

#[test]
fn compact_header_keeps_theme_name_and_action_for_each_palette() {
    let mut app = russian_app("workspace".into());
    for name in ["Кибер", "Матрица", "Чёрно-белая", "Бело-чёрная"]
        .into_iter()
        .chain(egit_core::themes::EXTRA_THEMES.iter().map(|t| t.1))
    {
        let compact = snapshot(&mut app, 70, 15).unwrap();
        assert!(
            compact.contains(name) && compact.contains("F7 Все темы") && compact.contains("GUI"),
            "{name}\n{compact}"
        );
        press(&mut app, KeyCode::Char('t'));
    }
    assert_eq!(app.theme, 0);
}

#[test]
fn sync_counts_follow_the_tracking_branch_and_keep_directions_separate() {
    let mut app = history_app();
    app.focus = Panel::History;
    app.origin = true;
    assert!(snapshot(&mut app, 100, 25)
        .unwrap()
        .contains("Без привязки"));
    app.repo.as_mut().unwrap().upstream = Some("fork/topic".into());
    for (outgoing, incoming, label) in [
        (0, 0, "fork/topic  3/3"),
        (0, 19, "fork/topic  ↓ 19  3/3"),
        (7, 0, "fork/topic  ↑ 7  3/3"),
        (7, 19, "fork/topic  ↓ 19  ↑ 7  3/3"),
    ] {
        let repo = app.repo.as_mut().unwrap();
        repo.ahead = outgoing;
        repo.behind = incoming;
        let screen = snapshot(&mut app, 80, 24).unwrap();
        assert!(screen.contains(label), "{screen}");
    }
    let narrow = snapshot(&mut app, 26, 10).unwrap();
    assert!(narrow.contains("↓ 19  ↑ 7"), "{narrow}");
    app.repo.as_mut().unwrap().upstream_gone = true;
    let gone = snapshot(&mut app, 80, 24).unwrap();
    assert!(gone.contains("Нет ветки") && !gone.contains("↑ 7"));
    press(&mut app, KeyCode::F(4));
    assert!(app.commands.step == commands::Step::Menu);
    assert!(app.notice.contains("недоступна"));
}

#[test]
fn sync_buttons_and_keys_use_the_same_destination_without_a_second_prompt() {
    for simple in [true, false] {
        for (key, label, op, context) in [
            (2, "Извлечь", "fetch", "main"),
            (3, "Вытянуть", "pull", "fork/topic -> main"),
            (4, "Отправить", "push", "main -> fork/topic"),
        ] {
            let mut app = history_app();
            app.pro = !simple;
            app.repo.as_mut().unwrap().upstream = Some("fork/topic".into());
            let screen = snapshot(&mut app, 80, 24).unwrap();
            let header = screen.lines().nth(1).unwrap();
            let column = header[..header.find(label).unwrap()].chars().count() as u16;
            app.mouse(MouseEvent {
                kind: MouseEventKind::Down(MouseButton::Left),
                column,
                row: 1,
                modifiers: KeyModifiers::empty(),
            });
            for keyboard in [false, true] {
                if keyboard {
                    app = history_app();
                    app.pro = !simple;
                    app.repo.as_mut().unwrap().upstream = Some("fork/topic".into());
                    press(&mut app, KeyCode::F(key));
                }
                let cmd = &app.commands;
                assert!(cmd.step == commands::Step::Busy, "{op}");
                assert_eq!(cmd.items(app.pro)[cmd.cursor].0, op);
                assert!(cmd.context.contains(context));
                if key != 2 {
                    assert_eq!(cmd.fields[0], "fork/topic");
                }
                wait_command(&mut app);
            }
        }
    }
    let mut app = history_app();
    app.origin = true;
    type_keys(&mut app, "p");
    assert_eq!(app.commands.fields[0], "origin/main");
    assert!(app.commands.step == commands::Step::Confirm);
}

#[test]
fn portrait_resize_reflows_panels_and_preserves_focus_pin_and_mouse_targets() {
    let mut app = history_app();
    type_keys(&mut app, "2aj");
    let current = app.cursor;
    let pin = app.comparison.a.clone();
    let bounds = |app: &App, panel| {
        app.targets
            .iter()
            .find_map(|(rect, target)| match target {
                app::Target::Focus(p) if *p == panel => Some(*rect),
                _ => None,
            })
            .unwrap()
    };
    for (width, height) in [(56, 34), (80, 56), (120, 100)] {
        let screen = snapshot(&mut app, width, height).unwrap();
        let projects = bounds(&app, Panel::Projects);
        let files = bounds(&app, Panel::Files);
        let history = bounds(&app, Panel::History);
        let patch = bounds(&app, Panel::Patch);
        assert!(
            projects.y == files.y && projects.right() < files.x,
            "{screen}"
        );
        assert!(
            history.y > files.bottom() && patch.y > history.bottom(),
            "{screen}"
        );
        assert_eq!((history.width, patch.width), (width, width));
        assert_eq!(app.focus, Panel::History);
        assert_eq!(app.cursor, current);
        assert_eq!(app.comparison.a, pin);
    }

    let click = |column, row| MouseEvent {
        kind: MouseEventKind::Down(MouseButton::Left),
        column,
        row,
        modifiers: KeyModifiers::empty(),
    };
    app.mouse(click(117, 3));
    assert_eq!(app.focus, Panel::Files);
    snapshot(&mut app, 120, 40).unwrap();
    assert_eq!(app.focus, Panel::Files);
    app.mouse(click(117, 3));
    assert_eq!(app.focus, Panel::History);
    assert_eq!(app.comparison.a, pin);
    let tiny = snapshot(&mut app, 45, 70).unwrap();
    assert!(tiny.contains("ГРАФ") && !tiny.contains("ПРОЕКТЫ"));
}

#[test]
fn language_picker_changes_labels_without_changing_user_data() {
    let mut app = history_app();
    app.repo.as_mut().unwrap().branch = "Изменения".into();
    app.repo.as_mut().unwrap().files.push(app::File {
        name: "files".into(),
        mode: "worktree",
        code: "M".into(),
    });
    let cursor = app.cursor;
    i18n::select("invalid");
    assert_eq!(i18n::code(), "en");
    for (index, label) in [
        "Files: 1",
        "Файлы: 1",
        "文件: 1",
        "Dateien: 1",
        "Fichiers: 1",
        "الملفات: 1",
        "Archivos: 1",
    ]
    .iter()
    .enumerate()
    {
        press(&mut app, KeyCode::F(9));
        press(&mut app, KeyCode::Home);
        for _ in 0..index {
            press(&mut app, KeyCode::Down);
        }
        let menu = snapshot(&mut app, 26, 8).unwrap();
        assert!(menu.contains(i18n::NAMES[index]));
        press(&mut app, KeyCode::Enter);
        let screen = snapshot(&mut app, 128, 36).unwrap();
        assert!(
            screen.contains(label) && screen.contains("Изменения"),
            "{screen}"
        );
        assert_eq!(app.cursor, cursor);
        assert!(screen.contains(i18n::Label::Push.get().trim()));
        assert!(screen.contains("F8") && screen.contains("F7"));
    }
    press(&mut app, KeyCode::F(9));
    press(&mut app, KeyCode::Home);
    press(&mut app, KeyCode::Esc);
    assert_eq!(i18n::code(), "es");
    press(&mut app, KeyCode::F(9));
    snapshot(&mut app, 80, 24).unwrap();
    let row = app
        .targets
        .iter()
        .find(|(_, target)| matches!(target, app::Target::Language(0)))
        .unwrap()
        .0;
    app.mouse(MouseEvent {
        kind: MouseEventKind::Down(MouseButton::Left),
        column: row.x,
        row: row.y,
        modifiers: KeyModifiers::empty(),
    });
    assert_eq!(i18n::code(), "en");
}

#[test]
fn about_dialog_preserves_context_and_wallet_in_every_language() {
    let mut app = russian_app("workspace".into());
    app.notice = "keep".into();
    let cursor = app.cursor;
    for language in egit_core::shell::LANGUAGES {
        i18n::select(language);
        press(&mut app, KeyCode::F(12));
        let full = snapshot(&mut app, 80, 24).unwrap();
        for label in [
            i18n::Label::About.get(),
            i18n::Label::Creator.get(),
            i18n::Label::OriginNote.get(),
            "♥",
            "LunevNF",
            egit_core::APP_VERSION,
            "https://t.me/LNF777",
            "USDT Ethereum ERC-20",
            "0x589eD486Ba5C290240e60fb3ccaefAFbf2aE0c31",
        ] {
            assert!(full.contains(label), "{label}\n{full}");
        }
        for word in i18n::Label::SupportAuthor.get().split_whitespace() {
            assert!(full.contains(word), "{word}\n{full}");
        }
        let tiny = snapshot(&mut app, 26, 8).unwrap();
        for part in ["0x589eD486Ba5C290240e", "60fb3ccaefAFbf2aE0c31"] {
            assert!(tiny.contains(part), "{tiny}");
        }
        assert!(!tiny.contains('▀'));
        press(&mut app, KeyCode::F(9));
        assert!(app.language_picker.is_none());
        press(&mut app, KeyCode::Esc);
        assert!(!app.about);
        assert_eq!(app.notice, "keep");
        assert_eq!(app.cursor, cursor);
    }
}

#[test]
fn about_mouse_and_qr_match_source_including_quiet_zone() {
    let mut app = russian_app("workspace".into());
    let click = |app: &mut App, rect: ratatui::layout::Rect| {
        app.mouse(MouseEvent {
            kind: MouseEventKind::Down(MouseButton::Left),
            column: rect.x,
            row: rect.y,
            modifiers: KeyModifiers::empty(),
        })
    };
    let screen = snapshot(&mut app, 80, 24).unwrap();
    assert!(screen.contains("F12"));
    let brand = app
        .targets
        .iter()
        .find(|(_, t)| matches!(t, app::Target::About))
        .unwrap()
        .0;
    click(&mut app, brand);
    assert!(app.about);
    for (width, height, x, y) in [(80, 24, 41, 1), (39, 31, 1, 11)] {
        let screen = snapshot(&mut app, width, height).unwrap();

        let matrix = include_str!("donation.txt");
        assert_eq!(matrix.lines().count(), 37);
        for (i, row) in matrix.lines().enumerate() {
            assert_eq!(row.len(), 37);
            let line = screen.lines().nth(y + i / 2).unwrap();
            let actual: String = line
                .chars()
                .skip(x)
                .take(37)
                .map(|c| {
                    if c == '█' || c == if i % 2 == 0 { '▀' } else { '▄' } {
                        '1'
                    } else {
                        '0'
                    }
                })
                .collect();
            assert_eq!(actual, row, "row {i}");
        }
    }
    let back = app
        .targets
        .iter()
        .find(|(_, t)| matches!(t, app::Target::Escape))
        .unwrap()
        .0;
    click(&mut app, back);
    assert!(!app.about);
}

#[test]
fn language_picker_can_restore_auto_or_pin_same_language() {
    let mut app = russian_app("workspace".into());
    press(&mut app, KeyCode::F(9));
    press(&mut app, KeyCode::End);
    assert!(snapshot(&mut app, 26, 8).unwrap().contains("Язык системы"));
    press(&mut app, KeyCode::Enter);
    assert!(app.auto_language);
    press(&mut app, KeyCode::F(9));
    assert_eq!(app.language_picker, Some(egit_core::shell::LANGUAGES.len()));
    press(&mut app, KeyCode::Home);
    press(&mut app, KeyCode::Down);
    press(&mut app, KeyCode::Enter);
    assert!(!app.auto_language);
    assert_eq!(i18n::code(), "ru");
}
#[test]
fn nested_project_groups_preserve_selection_and_namesakes() {
    let mut app = russian_app("workspace".into());
    let projects = ["Cinema", "Cinema/api", "Cinema/web", "Other/api"].map(|part| Project {
        provider: None,
        activity: 0,
        path: format!("workspace/{part}"),
        name: part.rsplit('/').next().unwrap().into(),
        branch: "main".into(),
        kind: "worktree".into(),
    });
    app.scanned(Ok(projects.to_vec()));
    let screen = snapshot(&mut app, 128, 36).unwrap();
    assert!(
        screen.contains("ПРОЕКТЫ 4 / 4") && screen.contains("Cinema") && screen.contains("Other"),
        "{screen}"
    );
    assert_eq!(app.count(Panel::Projects), 5);
    assert!(app.project_group() && !app.project_folder());
    assert_eq!(app.selected_project().unwrap().name, "Cinema");
    press(&mut app, KeyCode::Left);
    assert_eq!(app.count(Panel::Projects), 3);
    assert_eq!(app.tree.visible, 2);
    app.open_summary();
    assert_eq!(app.summary.as_ref().unwrap().items.len(), 3);
    press(&mut app, KeyCode::Char('a'));
    assert_eq!(app.summary.as_ref().unwrap().selected(), 3);
    press(&mut app, KeyCode::Esc);
    press(&mut app, KeyCode::Right);
    press(&mut app, KeyCode::Right);
    assert_eq!(app.selected_project().unwrap().name, "api");
    press(&mut app, KeyCode::Left);
    app.scanned(Ok(projects.to_vec()));
    assert_eq!(app.selected_project().unwrap().name, "Cinema");
    press(&mut app, KeyCode::Left);
    type_keys(&mut app, "/api");
    assert_eq!(app.tree.matches, 2);
    assert_eq!(app.selected_project().unwrap().path, "workspace/Cinema/api");
    press(&mut app, KeyCode::Esc);
    assert_eq!(app.count(Panel::Projects), 3);
    press(&mut app, KeyCode::Down);
    type_keys(&mut app, " ");
    assert_eq!(app.tree.matches, 1);
    press(&mut app, KeyCode::Right);
    assert_eq!(app.selected_project().unwrap().path, "workspace/Other/api");
    press(&mut app, KeyCode::Backspace);
    assert!(app.tree.scope.is_none());
    assert_eq!(app.tree.matches, 4);
    snapshot(&mut app, 78, 32).unwrap();
    let target = app
        .targets
        .iter()
        .find(|(_, target)| matches!(target, app::Target::ProjectFold(0)))
        .unwrap()
        .0;
    app.mouse(MouseEvent {
        kind: MouseEventKind::Down(MouseButton::Left),
        column: target.x,
        row: target.y,
        modifiers: KeyModifiers::NONE,
    });
    assert_eq!(app.tree.visible, 4);
    type_keys(&mut app, " ");
    assert_eq!(app.tree.matches, 3);
    let screen = snapshot(&mut app, 60, 21).unwrap();
    assert!(!screen.contains("Other"), "{screen}");
    app.comparison.a = "saved".into();
    press(&mut app, KeyCode::Esc);
    assert_eq!(app.comparison.a, "saved");
    assert_eq!(app.tree.matches, 4);
}

#[test]
fn summary_fetches_group_without_confirmation() {
    use std::{path::Path, time::Instant};
    fn finish(app: &mut App) {
        let start = Instant::now();
        while app.summary.as_ref().unwrap().busy() {
            assert!(start.elapsed() < Duration::from_secs(60));
            app.poll_summary();
            std::thread::sleep(Duration::from_millis(10));
        }
    }
    let base = env::temp_dir().join(format!(
        "egit-summary-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    fs::create_dir(&base).unwrap();
    let upstream = base.join("origin");
    let root = base.join("projects");
    let local = root.join("A").join("local");
    let tracked = root.join("A").join("api");
    let other = root.join("B").join("api");
    for dir in [&local, &upstream, &other] {
        fs::create_dir_all(dir).unwrap();
        git(dir, &["init", "-b", "main"]);
    }
    git(&upstream, &["commit", "--allow-empty", "-m", "первый"]);
    git(
        &root,
        &[
            "clone",
            upstream.to_str().unwrap(),
            tracked.to_str().unwrap(),
        ],
    );
    git(&upstream, &["commit", "--allow-empty", "-m", "второй"]);
    let server = base.join("server.git");
    git(
        &base,
        &[
            "clone",
            "--bare",
            upstream.to_str().unwrap(),
            server.to_str().unwrap(),
        ],
    );
    git(
        &tracked,
        &["remote", "set-url", "origin", server.to_str().unwrap()],
    );
    fs::write(tracked.join("note"), "changed").unwrap();
    let mut app = russian_app(root.to_str().unwrap().into());
    app.scanned(egit_core::catalog::scan(&app.root));
    // A branch chosen in the explorer only opens the operation form.
    git(&tracked, &["branch", "topic"]);
    let mut chooser = russian_app(root.to_str().unwrap().into());
    chooser.scanned(egit_core::catalog::scan(&chooser.root));
    press(&mut chooser, KeyCode::Right);
    assert_eq!(
        Path::new(&chooser.selected_project().unwrap().path),
        tracked
    );
    type_keys(&mut chooser, "e");
    let menu = chooser.tree.menu.as_mut().unwrap();
    menu.cursor = menu
        .labels
        .iter()
        .position(|v| v.ends_with("Локальные ветки"))
        .unwrap();
    press(&mut chooser, KeyCode::Enter);
    let menu = chooser.tree.menu.as_mut().unwrap();
    menu.cursor = menu
        .labels
        .iter()
        .position(|v| v.ends_with("topic"))
        .unwrap();
    press(&mut chooser, KeyCode::Enter);
    assert_eq!(chooser.commands.fields[0], "topic");
    assert_eq!(chooser.repo.as_ref().unwrap().branch, "main");
    assert_eq!(
        fs::read_to_string(tracked.join(".git/HEAD"))
            .unwrap()
            .trim(),
        "ref: refs/heads/main"
    );
    drop(chooser);
    app.tree.live_status = true;
    let before = snapshot(&mut app, 128, 36).unwrap();
    assert!(before.contains("Сводка"), "{before}");
    let hit = app
        .targets
        .iter()
        .find(|(_, target)| matches!(target, app::Target::SummaryKey(KeyCode::Char('u'))))
        .unwrap()
        .0;
    app.mouse(MouseEvent {
        kind: MouseEventKind::Down(MouseButton::Left),
        column: hit.x,
        row: hit.y,
        modifiers: KeyModifiers::NONE,
    });
    assert_eq!(app.summary.as_ref().unwrap().items.len(), 2);
    assert!(app.summary.as_ref().unwrap().busy());
    type_keys(&mut app, "a");
    assert_eq!(app.summary.as_ref().unwrap().selected(), 2);
    type_keys(&mut app, "a");
    assert_eq!(app.summary.as_ref().unwrap().selected(), 0);
    press(&mut app, KeyCode::F(2));
    assert!(!app.summary.as_ref().unwrap().confirming);
    press(&mut app, KeyCode::F(5));
    finish(&mut app);
    let status = snapshot(&mut app, 130, 36).unwrap();
    assert!(
        status.contains("Файлы: 1") && status.contains("origin"),
        "{status}"
    );
    for (w, h) in [(26, 8), (55, 22), (150, 40)] {
        snapshot(&mut app, w, h).unwrap();
    }
    press(&mut app, KeyCode::F(2));
    assert!(!app.summary.as_ref().unwrap().confirming);
    assert!(app.summary.as_ref().unwrap().busy());
    finish(&mut app);
    let mut previous = app.summary.as_ref().unwrap().items[0]
        .status
        .clone()
        .unwrap();
    previous.cached_at = Some(123);
    previous.ahead = 3;
    previous.behind = 2;
    let mut tree_check = russian_app(root.to_str().unwrap().into());
    tree_check.scanned(Ok(app.projects.clone()));
    tree_check
        .tree
        .snapshots
        .insert(tracked.to_str().unwrap().into(), previous.clone());
    let tree_view = snapshot(&mut tree_check, 180, 36).unwrap();
    assert!(
        tree_view.contains("Кеш") && tree_view.contains("↑ 3") && tree_view.contains("↓ 2"),
        "{tree_view}"
    );
    let status = app.summary.as_mut().unwrap().items[0]
        .status
        .replace(previous)
        .unwrap();
    assert!(app
        .tree
        .snapshots
        .get(tracked.to_str().unwrap())
        .unwrap()
        .fetch_id
        .is_none());
    type_keys(&mut app, " ");
    press(&mut app, KeyCode::F(2));
    assert!(!app.summary.as_ref().unwrap().confirming);
    let dated = snapshot(&mut app, 130, 36).unwrap();
    assert!(dated.contains("Кеш"), "{dated}");
    app.summary.as_mut().unwrap().items[0].status = Some(status);
    type_keys(&mut app, " ");
    snapshot(&mut app, 130, 36).unwrap();
    let checkbox = app
        .targets
        .iter()
        .find(|(_, target)| matches!(target, app::Target::Check(0)))
        .unwrap()
        .0;
    app.mouse(MouseEvent {
        kind: MouseEventKind::Down(MouseButton::Left),
        column: checkbox.x,
        row: checkbox.y,
        modifiers: KeyModifiers::NONE,
    });
    assert_eq!(app.summary.as_ref().unwrap().selected(), 1);
    type_keys(&mut app, "a");
    assert_eq!(app.summary.as_ref().unwrap().selected(), 2);
    press(&mut app, KeyCode::F(2));
    assert!(!app.summary.as_ref().unwrap().confirming);
    assert!(app.summary.as_ref().unwrap().busy());
    assert_eq!(app.summary.as_ref().unwrap().skipped, 1);
    finish(&mut app);
    let result = snapshot(&mut app, 130, 36).unwrap();
    assert!(result.contains("↓ 1"), "{result}");
    assert_eq!(fs::read_to_string(tracked.join("note")).unwrap(), "changed");
    press(&mut app, KeyCode::F(3));
    assert!(!app.summary.as_ref().unwrap().confirming);
    fs::remove_file(tracked.join("note")).unwrap();
    press(&mut app, KeyCode::F(5));
    finish(&mut app);
    type_keys(&mut app, "a ");
    assert_eq!(app.summary.as_ref().unwrap().selected(), 1);
    press(&mut app, KeyCode::F(3));
    let pull = snapshot(&mut app, 132, 34).unwrap();
    assert!(
        app.summary.as_ref().unwrap().confirming
            && pull.contains("origin/main")
            && pull.contains("Вытянуть"),
        "{pull}"
    );
    press(&mut app, KeyCode::Esc);
    assert_eq!(
        app.summary.as_ref().unwrap().items[0]
            .status
            .as_ref()
            .unwrap()
            .behind,
        1
    );
    press(&mut app, KeyCode::F(3));
    press(&mut app, KeyCode::Enter);
    finish(&mut app);
    assert_eq!(
        app.summary.as_ref().unwrap().items[0]
            .status
            .as_ref()
            .unwrap()
            .behind,
        0
    );
    git(&tracked, &["commit", "--allow-empty", "-m", "третий"]);
    press(&mut app, KeyCode::F(5));
    finish(&mut app);
    press(&mut app, KeyCode::F(4));
    let push = snapshot(&mut app, 132, 34).unwrap();
    assert!(
        app.summary.as_ref().unwrap().confirming
            && push.contains("origin/main")
            && push.contains("Отправить"),
        "{push}"
    );
    press(&mut app, KeyCode::Esc);
    assert_eq!(
        app.summary.as_ref().unwrap().items[0]
            .status
            .as_ref()
            .unwrap()
            .ahead,
        1
    );
    press(&mut app, KeyCode::F(4));
    // A changed target must invalidate the previously confirmed push ticket,
    // even when its remote name and branch are identical.
    let replaced = base.join("replacement.git");
    git(
        &base,
        &[
            "clone",
            "--bare",
            server.to_str().unwrap(),
            replaced.to_str().unwrap(),
        ],
    );
    git(
        &tracked,
        &["remote", "set-url", "origin", replaced.to_str().unwrap()],
    );
    press(&mut app, KeyCode::Enter);
    finish(&mut app);
    assert_eq!(app.summary.as_ref().unwrap().errors, 1);
    git(
        &tracked,
        &["remote", "set-url", "origin", server.to_str().unwrap()],
    );
    press(&mut app, KeyCode::F(5));
    finish(&mut app);
    press(&mut app, KeyCode::F(4));
    assert!(app.summary.as_ref().unwrap().confirming);
    press(&mut app, KeyCode::Enter);
    finish(&mut app);
    let pushed = snapshot(&mut app, 132, 34).unwrap();
    assert_eq!(app.summary.as_ref().unwrap().errors, 0, "{pushed}");
    assert_eq!(
        app.summary.as_ref().unwrap().items[0]
            .status
            .as_ref()
            .unwrap()
            .ahead,
        0
    );
    git(&server, &["rev-parse", "--verify", "main~2"]);
    press(&mut app, KeyCode::F(2));
    git(
        &tracked,
        &["remote", "set-url", "origin", other.to_str().unwrap()],
    );
    press(&mut app, KeyCode::Enter);
    finish(&mut app);
    assert_eq!(app.summary.as_ref().unwrap().errors, 1);
    press(&mut app, KeyCode::Esc);
    assert!(app.summary.is_none());
    assert_eq!(app.focus, Panel::Projects);
    fs::remove_dir_all(base).unwrap();
}

#[test]
fn summary_fits_its_rows_while_resizing_and_loading() {
    use app::Target;
    let mut app = russian_app("workspace".into());
    app.scanned(Ok((0..3)
        .map(|i| Project {
            provider: None,
            activity: 0,
            path: format!("workspace/team/project{i}"),
            name: format!("project{i}"),
            branch: "main".into(),
            kind: "worktree".into(),
        })
        .collect()));
    type_keys(&mut app, "u");
    for loaded in [false, true] {
        let report = app.summary.as_mut().unwrap();
        if loaded {
            for row in &mut report.items {
                row.status = Some(egit_core::ProjectStatus {
                    has_remote: Some(true),
                    other_branches: vec![],
                    cached_at: None,
                    activity: 0,
                    branch: "main".into(),
                    changed: 1,
                    conflicts: 0,
                    ahead: 1,
                    behind: 0,
                    upstream: Some("origin/main".into()),
                    upstream_gone: false,
                    remote: Some("origin".into()),
                    fetch_id: None,
                    pull_id: None,
                    push_id: None,
                    filters_disabled: false,
                });
            }
            report.message = "Готово".into();
        }
        for (width, height) in [(180, 65), (120, 35), (76, 50), (45, 32)] {
            let text = snapshot(&mut app, width, height).unwrap();
            let rows = app
                .targets
                .iter()
                .filter_map(|(r, t)| matches!(t, Target::Menu(_)).then_some(*r))
                .collect::<Vec<_>>();
            assert_eq!(rows.len(), 3, "{text}");
            let expected = if loaded && width < 78 { 2 } else { 1 };
            assert!(rows.iter().all(|r| r.height == expected), "{text}");
            assert!(
                rows.windows(2)
                    .all(|pair| pair[0].bottom() == pair[1].top()),
                "{text}"
            );
            let y = app
                .targets
                .iter()
                .find(|(_, t)| matches!(t, Target::SummaryKey(KeyCode::F(5))))
                .unwrap()
                .0
                .y;
            let after = rows.last().unwrap().bottom();
            assert!(y - after <= if loaded { 3 } else { 4 }, "{text}");
            if !loaded {
                assert!(text.contains("папки."), "{text}");
            }
            assert!(app.targets.iter().all(|(_, t)| matches!(
                t,
                Target::Check(_) | Target::Menu(_) | Target::SummaryKey(_)
            )));
        }
    }
    press(&mut app, KeyCode::End);
    for (width, height) in [(26, 8), (32, 9), (50, 11), (140, 31)] {
        let text = snapshot(&mut app, width, height).unwrap();
        assert!(
            app.targets
                .iter()
                .any(|(_, t)| matches!(t, Target::Menu(2))),
            "{text}"
        );
    }
}

#[test]
fn explorer_filters_order_tree_lines_and_summary_share_selection() {
    use egit_core::shell::{ExplorerMode, ExplorerOrder};
    let mut app = russian_app("workspace".into());
    let projects = ["A/repo", "A/repo/api", "B/repo"]
        .iter()
        .enumerate()
        .map(|(i, part)| Project {
            provider: None,
            activity: [12, 19, 30][i],
            path: format!("workspace/{part}"),
            name: part.rsplit('/').next().unwrap().into(),
            branch: "main".into(),
            kind: "worktree".into(),
        })
        .collect();
    app.scanned(Ok(projects));
    let frame = snapshot(&mut app, 128, 36).unwrap();
    assert!(
        frame.contains("└╌▾ repo") && frame.contains("└╌  api"),
        "{frame}"
    );
    fn choose(app: &mut App, label: &str) {
        type_keys(app, "e");
        let text = snapshot(app, 78, 24).unwrap();
        assert!(text.contains(label), "{text}");
        let menu = app.tree.menu.as_mut().unwrap();
        menu.cursor = menu.labels.iter().position(|v| v.ends_with(label)).unwrap();
        press(app, KeyCode::Enter);
    }
    choose(&mut app, "Сделать проектом");
    choose(&mut app, "Проекты");
    assert_eq!(app.tree.settings.mode, ExplorerMode::Roots);
    assert_eq!(app.tree.matches, 2);
    choose(&mut app, "В избранное");
    choose(&mut app, "Избранное");
    type_keys(&mut app, "u");
    assert_eq!(app.summary.as_ref().unwrap().items.len(), 2);
    press(&mut app, KeyCode::Esc);
    choose(&mut app, "Папки");
    choose(&mut app, "Недавние");
    assert_eq!(app.tree.settings.order, ExplorerOrder::Feed);
    press(&mut app, KeyCode::Home);
    assert_eq!(app.selected_project().unwrap().path, "workspace/B/repo");
    type_keys(&mut app, "e");
    for (w, h) in [(26, 8), (75, 40), (160, 32)] {
        snapshot(&mut app, w, h).unwrap();
    }
    press(&mut app, KeyCode::Esc);
    assert!(app.tree.menu.is_none());
}

#[test]
fn graph_tag_and_actions_menu_are_reachable_and_keep_selection() {
    use app::Target;
    use commands::Step;
    let mut app = history_app();
    app.focus = Panel::History;
    app.repo.as_mut().unwrap().commits[1].refs = "origin/dev, tag: v2.0.0, tag: test".into();
    let screen = snapshot(&mut app, 150, 40).unwrap();
    assert!(screen.contains("#v2.0.0") && screen.contains("#test"));
    let (hit, _) = app
        .targets
        .iter()
        .find(|(_, target)| matches!(target, Target::HistoryTag(1, 1)))
        .unwrap();
    app.mouse(MouseEvent {
        kind: MouseEventKind::Down(MouseButton::Left),
        column: hit.x,
        row: hit.y,
        modifiers: KeyModifiers::empty(),
    });
    let screen = snapshot(&mut app, 110, 30).unwrap();
    assert!(
        screen.contains("test  bbbbbbb2") && screen.contains("Сравнить с предыдущей версией"),
        "{screen}"
    );
    press(&mut app, KeyCode::Esc);
    assert!(snapshot(&mut app, 110, 30)
        .unwrap()
        .contains("Сохранить патч"));
    press(&mut app, KeyCode::Esc);
    assert!(app.commands.step == Step::Closed);
    assert_eq!(app.cursor[1], 1);
    type_keys(&mut app, "e");
    for (w, h) in [(25, 9), (45, 16), (128, 32)] {
        snapshot(&mut app, w, h).unwrap();
    }
    let i = app
        .commands
        .items(true)
        .iter()
        .position(|v| v.0 == "tag")
        .unwrap();
    app.commands.cursor = i;
    press(&mut app, KeyCode::Enter);
    assert!(app.commands.step == Step::Form);
    press(&mut app, KeyCode::Esc);
    press(&mut app, KeyCode::Esc);
    assert_eq!(app.cursor[1], 1);
}

fn git(folder: &std::path::Path, args: &[&str]) {
    let out = std::process::Command::new("git")
        .current_dir(folder)
        .args([
            "-c",
            "user.name=EGit test",
            "-c",
            "user.email=egit@example.invalid",
            "-c",
            "commit.gpgsign=false",
        ])
        .args(args)
        .output()
        .unwrap();
    assert!(
        out.status.success(),
        "{}",
        String::from_utf8_lossy(&out.stderr)
    );
}

#[test]
fn local_git_actions_skip_repeated_prompts_but_protect_dirty_branches() {
    use commands::Step;
    let dir = env::temp_dir().join(format!("egit-direct-{}", std::process::id()));
    fs::create_dir(&dir).unwrap();
    git(&dir, &["init", "-b", "main"]);
    for (name, value) in [
        ("user.name", "EGit"),
        ("user.email", "egit@example.invalid"),
        ("commit.gpgsign", "false"),
    ] {
        git(&dir, &["config", "--local", name, value]);
    }
    fs::write(dir.join("a"), "before").unwrap();
    git(&dir, &["add", "a"]);
    git(&dir, &["commit", "-m", "base"]);
    let path = dir.to_str().unwrap();
    let mut app = russian_app(path.into());
    app.load(path.into());
    app.pro = true;
    let submit = |app: &mut App, op: &str, name: &str| {
        app.shortcut(false, op);
        type_keys(app, name);
        press(app, KeyCode::Enter);
        wait_command(app);
    };
    submit(&mut app, "branch", "topic");
    assert!(app.commands.step == Step::Closed, "{}", app.commands.output);
    fs::write(dir.join("a"), "after").unwrap();
    submit(&mut app, "switch", "main");
    assert!(app.commands.step == Step::Confirm);
    assert_eq!(app.repo.as_ref().unwrap().branch, "topic");
    press(&mut app, KeyCode::Esc);
    git(&dir, &["commit", "-am", "topic"]);
    submit(&mut app, "switch", "main");
    assert!(app.commands.step == Step::Closed);
    submit(&mut app, "merge", "topic");
    assert!(app.commands.step == Step::Closed, "{}", app.commands.output);
    assert_eq!(fs::read_to_string(dir.join("a")).unwrap(), "after");
    fs::write(dir.join("a"), "local").unwrap();
    submit(&mut app, "stash", "local");
    assert!(app.commands.step == Step::Closed);
    app.shortcut(false, "stash-apply");
    wait_command(&mut app);
    assert!(app.commands.step == Step::Closed, "{}", app.commands.output);
    assert_eq!(fs::read_to_string(dir.join("a")).unwrap(), "local");
    assert!(egit_core::action(path, "stashes", "")
        .unwrap()
        .contains("local"));
    app.focus = Panel::Files;
    press(&mut app, KeyCode::Menu);
    assert!(app.commands.contextual());
    for (w, h) in [(28, 10), (80, 25), (140, 45)] {
        snapshot(&mut app, w, h).unwrap();
    }
    press(&mut app, KeyCode::Esc);
    assert_eq!(app.focus, Panel::Files);
    drop(app);
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn graph_actions_anchor_tags_and_comparisons_to_selected_sha() {
    use commands::Step;
    fn choose(app: &mut App, op: &str) {
        app.commands.cursor = app
            .commands
            .items(app.pro)
            .iter()
            .position(|v| v.0 == op)
            .unwrap();
        press(app, KeyCode::Enter);
        wait_command(app);
    }
    let dir = env::temp_dir().join(format!(
        "egit-graph-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    fs::create_dir(&dir).unwrap();
    git(&dir, &["init", "-b", "main"]);
    for i in 1..=3 {
        fs::write(dir.join("test.txt"), i.to_string()).unwrap();
        git(&dir, &["add", "test.txt"]);
        git(&dir, &["commit", "-m", &format!("Изменение {i}")]);
        if i == 1 {
            git(&dir, &["tag", "v1.0.0"])
        }
    }
    let path = dir.to_str().unwrap().to_string();
    let mut app = russian_app(path.clone());
    app.load(path);
    app.focus = Panel::History;
    app.select(1);
    let hash = app.selected_commit().unwrap().hash.clone();
    app.history_actions();
    choose(&mut app, "tag");
    type_keys(&mut app, "v2.0.0");
    press(&mut app, KeyCode::Enter);
    wait_command(&mut app);
    assert!(app.commands.step == Step::Closed, "{}", app.commands.output);
    assert_eq!(app.selected_commit().unwrap().hash, hash);
    assert!(app.selected_commit().unwrap().refs.contains("tag: v2.0.0"));
    app.tag_actions(1, 0);
    choose(&mut app, "previous-tag");
    assert_eq!(app.comparison.b, hash);
    assert_eq!(app.comparison.a, app.repo.as_ref().unwrap().commits[2].hash);
    press(&mut app, KeyCode::Esc);
    app.tag_actions(1, 0);
    choose(&mut app, "remove-tag");
    assert!(app.commands.step == Step::Closed);
    assert!(!app.selected_commit().unwrap().refs.contains("v2.0.0"));
    app.history_actions();
    choose(&mut app, "restore-list");
    assert!(app.commands.step == Step::Menu, "{}", app.commands.output);
    press(&mut app, KeyCode::Char(' '));
    choose(&mut app, "restore");
    assert!(app.commands.step == Step::Confirm);
    press(&mut app, KeyCode::Enter);
    wait_command(&mut app);
    assert_eq!(fs::read_to_string(dir.join("test.txt")).unwrap(), "2");
    app.snapshot_patch();
    drop(app);
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn restores_terminal_selection_by_identity_after_reordering() {
    let mut previous = history_app();
    previous.repo.as_mut().unwrap().files = ["first", "second"]
        .map(|name| app::File {
            name: name.into(),
            mode: "worktree",
            code: "M".into(),
        })
        .into();
    type_keys(&mut previous, "3j2j");
    let mut nav = crate::session::Navigation::default();
    nav.attach(&previous);
    nav.observe(&mut previous);
    let mut next = history_app();
    let repo = next.repo.as_mut().unwrap();
    repo.branch = "other".into();
    repo.files = previous.repo.take().unwrap().files;
    repo.files.reverse();
    repo.commits.swap(1, 2);
    next.filter(Panel::History);
    next.focus = Panel::History;
    nav.attach(&App::new(String::new()));
    nav.observe(&mut next);
    assert_eq!(next.cursor[1], 2);
    assert_eq!(next.working_file, 0);
    assert_eq!(next.repo.unwrap().branch, "other");
}

#[test]
fn history_order_and_counts_preserve_graph() {
    let mut app = history_app();
    app.history.total = 625;
    assert_eq!(app.history.count(300, 300), "300/625");
    assert_eq!(app.history.count(625, 1), "1 (625/625)");
    app.cycle_order(false);
    assert_eq!(app.indices[1], vec![2, 1, 0]);
    app.cycle_order(true);
    assert_eq!(app.indices[1], vec![0, 1, 2]);
}

#[test]
fn history_background_scroll_search_and_sort() {
    use std::{
        io::Write,
        process::{Command, Stdio},
        time::{Duration, Instant},
    };
    let dir = env::temp_dir().join(format!("egit-history-{}", std::process::id()));
    fs::create_dir(&dir).unwrap();
    git(&dir, &["init", "-b", "main"]);
    let mut child = Command::new("git")
        .current_dir(&dir)
        .args(["fast-import", "--quiet"])
        .stdin(Stdio::piped())
        .spawn()
        .unwrap();
    let mut input = child.stdin.take().unwrap();
    for i in 0..605 {
        let title = format!("Revision-{i:03}");
        writeln!(input,"commit refs/heads/main\ncommitter Demo <demo@example.com> {} +0000\ndata {}\n{title}\n",1700000000+i,title.len()).unwrap();
    }
    drop(input);
    assert!(child.wait().unwrap().success());
    let mut app = history_app();
    app.repo.as_mut().unwrap().path = dir.to_str().unwrap().into();
    let wait = |app: &mut App| {
        let start = Instant::now();
        app.poll_history();
        while app.history.busy() {
            assert!(start.elapsed() < Duration::from_secs(30));
            std::thread::sleep(Duration::from_millis(10));
            app.poll_history();
        }
    };
    app.show_history(String::new());
    assert_eq!(app.indices[1].len(), 300);
    app.cursor[1] = 298;
    wait(&mut app);
    assert_eq!(app.indices[1].len(), 600);
    assert_eq!(app.cursor[1], 298);
    app.queries[1] = "Revision-000".into();
    app.filter(Panel::History);
    wait(&mut app);
    assert_eq!(app.indices[1], vec![604]);
    app.show_history(String::new());
    app.history.order = 5;
    app.filter(Panel::History);
    wait(&mut app);
    assert_eq!(app.indices[1][0], 604);
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn repository_hide_restore_and_folder_rules_work_without_hiding_children_by_accident() {
    fn choose(app: &mut App, label: &str) {
        let menu = app.tree.menu.as_mut().unwrap();
        menu.cursor = menu.labels.iter().position(|v| v.ends_with(label)).unwrap();
        press(app, KeyCode::Enter);
    }
    let mut app = russian_app("workspace".into());
    let repos = ["repo", "repo/obj/temp", "repo/web"].map(|part| Project {
        provider: None,
        activity: 0,
        path: format!("workspace/{part}"),
        name: part.rsplit('/').next().unwrap().into(),
        branch: "main".into(),
        kind: "worktree".into(),
    });
    app.scanned(Ok(repos.to_vec()));
    assert_eq!(app.tree.matches, 2);
    app.explorer();
    choose(&mut app, "Скрыть репозиторий");
    assert_eq!(app.tree.matches, 1);
    assert!(app.project_folder());
    app.explorer();
    choose(&mut app, "Показать исключённые репозитории");
    assert_eq!(app.tree.matches, 3);
    app.explorer();
    choose(&mut app, "Вернуть репозиторий в список");
    assert!(app.tree.exclusions.hidden.is_empty());
    app.explorer();
    choose(&mut app, "Исключать папки по имени во всех проектах");
    choose(&mut app, "obj");
    app.explorer();
    choose(&mut app, "Показать исключённые репозитории");
    assert_eq!(app.tree.matches, 3);
}

#[test]
fn repository_diagnostics_keeps_failed_paths_and_distinguishes_tracking_states() {
    let mut app = russian_app("workspace".into());
    let repos = ["api", "remote", "web"].map(|part| Project {
        provider: None,
        activity: 0,
        path: format!("workspace/{part}"),
        name: part.into(),
        branch: "main".into(),
        kind: "worktree".into(),
    });
    app.scanned(Ok(repos.to_vec()));
    for (i, p) in repos.iter().enumerate() {
        app.tree.snapshots.insert(
            p.path.clone(),
            egit_core::ProjectStatus {
                has_remote: Some(i != 0),
                other_branches: vec![],
                cached_at: (i == 2).then_some(100),
                activity: 0,
                branch: "main".into(),
                changed: 0,
                conflicts: 0,
                ahead: 0,
                behind: 0,
                upstream: (i == 2).then(|| "origin/main".into()),
                upstream_gone: false,
                remote: None,
                fetch_id: None,
                pull_id: None,
                push_id: None,
                filters_disabled: false,
            },
        );
    }
    app.tree
        .errors
        .insert(repos[2].path.clone(), "offline".into());
    let frame = snapshot(&mut app, 180, 48).unwrap();
    for token in ["Локально", "Без привязки", "Ошибка 1"] {
        assert!(frame.contains(token), "{frame}");
    }
    let hit = app
        .targets
        .iter()
        .find(|(_, target)| matches!(target, app::Target::Diagnostics))
        .unwrap()
        .0;
    app.mouse(MouseEvent {
        kind: MouseEventKind::Down(MouseButton::Left),
        column: hit.x,
        row: hit.y,
        modifiers: KeyModifiers::NONE,
    });
    let report = app.summary.as_ref().unwrap();
    assert_eq!(report.items.len(), 1);
    assert_eq!(report.items[0].path, repos[2].path);
    assert!(!report.busy());
    let frame = snapshot(&mut app, 100, 28).unwrap();
    assert!(frame.contains("offline") && frame.contains("F5"), "{frame}");
}
