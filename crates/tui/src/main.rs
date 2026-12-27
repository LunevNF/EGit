use crate::i18n::Label as L;
mod app;
mod audit;
mod commands;
mod conflict;
mod diff;
mod history;
mod hub;
mod i18n;
mod patch;
mod projects;
mod session;
mod summary;
mod view;

use app::App;
use crossterm::{
    event::{self, DisableMouseCapture, EnableMouseCapture, Event, KeyEventKind},
    execute,
    terminal::{disable_raw_mode, enable_raw_mode, EnterAlternateScreen, LeaveAlternateScreen},
};
use egit_core::shell;
use ratatui::{
    backend::{CrosstermBackend, TestBackend},
    text::Span,
    Terminal,
};
use std::{env, io, path::PathBuf, time::Duration};

struct Screen;

impl Drop for Screen {
    fn drop(&mut self) {
        let _ = execute!(
            io::stdout(),
            event::DisableBracketedPaste,
            DisableMouseCapture,
            LeaveAlternateScreen,
            crossterm::cursor::Show
        );
        let _ = disable_raw_mode();
    }
}

fn snapshot(app: &mut App, width: u16, height: u16) -> io::Result<String> {
    let mut term = Terminal::new(TestBackend::new(width, height)).map_err(io::Error::other)?;
    term.draw(|frame| view::draw(frame, app))
        .map_err(io::Error::other)?;
    let mut out = String::new();
    for row in term.backend().buffer().content.chunks(width as usize) {
        let mut continuation = 0;
        for cell in row {
            if continuation > 0 {
                continuation -= 1;
                continue;
            }
            out.push_str(cell.symbol());
            continuation = Span::raw(cell.symbol()).width().saturating_sub(1);
        }
        out.push('\n');
    }
    Ok(out)
}

fn main() -> io::Result<()> {
    if env::args_os().skip(1).eq(["--version"]) {
        println!("{}", egit_core::APP_VERSION);
        return Ok(());
    }
    i18n::select(&shell::startup_language());
    let mut root = None;
    let mut dump = false;
    let mut history = false;
    let mut args = env::args_os().skip(1).peekable();
    let mut pair = None;
    while let Some(arg) = args.next() {
        if arg == "--compare" {
            let mut oid = || {
                args.next()
                    .and_then(|a| a.into_string().ok())
                    .filter(|s| {
                        matches!(s.len(), 40 | 64) && s.bytes().all(|b| b.is_ascii_hexdigit())
                    })
                    .ok_or_else(|| io::Error::other(L::PairRequired.get()))
            };
            let (a, b) = (oid()?, oid()?);
            let file = if root.is_some() {
                args.next_if(|v| v != "--snapshot" && v != "--history")
                    .unwrap_or_default()
                    .into_string()
                    .map_err(|_| io::Error::other(L::Utf8.get()))?
            } else {
                String::new()
            };
            pair = Some((a, b, file));
        } else if arg == "--snapshot" {
            dump = true;
        } else if arg == "--history" {
            history = true;
        } else if arg == "--help" || arg == "-h" {
            println!("egit-tui [--snapshot] [--history] [PATH] [--compare SHA_A SHA_B [FILE]]\n/ {}  H {}  ? {}  F9 {}  F10 {} / {}  F12 {}  Q {}",L::Find,L::History,L::Keys,L::Language,L::FileList,L::FileTree,L::About,L::Leave);
            return Ok(());
        } else if root.replace(PathBuf::from(arg)).is_some() {
            return Err(io::Error::other(L::OneFolder.get()));
        }
    }
    let resume = root.is_none() && !dump && !history && pair.is_none();
    let mut navigation = session::Navigation::read();
    let root = root
        .or_else(|| resume.then(|| navigation.root()).flatten())
        .unwrap_or(env::current_dir()?);
    let is_file = root.is_file();
    if !root.exists() {
        return Err(io::Error::other(L::FolderMissing.get()));
    }
    let root = std::path::absolute(root)?
        .into_os_string()
        .into_string()
        .map_err(|_| io::Error::other(L::Utf8.get()))?;
    let (root, relative) = if is_file || history {
        egit_core::locate(&root).map_err(io::Error::other)?
    } else {
        (root, String::new())
    };
    let mut app = App::start(root, dump);
    if resume {
        navigation.open(&mut app);
    }
    navigation.attach(&app);
    app.auto_language = shell::language_choice() == "auto";
    app.theme = shell::terminal_theme();
    if !relative.is_empty() {
        if let Some(i) = app
            .repo
            .as_ref()
            .and_then(|r| r.files.iter().position(|f| f.name == relative))
        {
            app.focus = app::Panel::Files;
            app.select(i);
        } else {
            app.notice = format!("{}: {relative}", L::NoLocalChanges);
        }
    }
    if history {
        app.focus = app::Panel::History;
        if !relative.is_empty() {
            app.notice.clear();
            app.show_history(relative);
        } else {
            app.preview_selection();
        }
    }
    if let Some((a, b, file)) = pair {
        app.pair(a, b, &file);
    }
    if dump {
        app.snapshot_patch();
        print!("{}", snapshot(&mut app, 128, 36)?);
        return Ok(());
    }

    enable_raw_mode()?;
    let _guard = Screen;
    let hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        if std::thread::current().name() == Some("main") {
            drop(Screen);
        }
        hook(info)
    }));
    execute!(
        io::stdout(),
        EnterAlternateScreen,
        EnableMouseCapture,
        event::EnableBracketedPaste
    )?;
    let mut term = Terminal::new(CrosstermBackend::new(io::stdout()))?;
    loop {
        app.poll_scan();
        app.poll_catalog();
        app.poll_summary();
        if let Some(task) = &mut app.audit {
            task.poll();
        }
        app.poll_command();
        if let Some(h) = &mut app.hub {
            h.poll()
        }
        app.poll_patch();
        app.poll_history();
        navigation.observe(&mut app);
        term.draw(|frame| view::draw(frame, &mut app))?;
        let wait = if app.diff.loading() || app.history.busy() {
            40
        } else if app.scanning()
            || app.tree.loading_status()
            || app
                .tree
                .menu
                .as_ref()
                .is_some_and(projects::explorer::Menu::loading)
            || app.audit.as_ref().is_some_and(audit::Audit::busy)
            || app.commands.busy()
            || app.hub.as_ref().is_some_and(hub::Hub::loading)
            || app.summary.as_ref().is_some_and(summary::Summary::busy)
        {
            120
        } else {
            1000
        };
        if !event::poll(Duration::from_millis(wait))? {
            continue;
        }
        let previous_theme = app.theme;
        let previous_tree = app.file_tree;
        let previous_language = i18n::code();
        let previous_auto = app.auto_language;
        match event::read()? {
            Event::Key(key) if key.kind == KeyEventKind::Press && app.key(key) => break,
            Event::Mouse(mouse) => app.mouse(mouse),
            Event::Paste(value) if !app.about && app.audit.is_none() => {
                let text: String = value.chars().filter(|c| !c.is_control()).collect();
                if let Some(menu) = app.tree.menu.as_mut() {
                    menu.paste(&text);
                } else if let Some(editor) = app.editor.as_mut() {
                    editor.paste(&value);
                } else if app.commands.step == commands::Step::Form
                    && !(app.commands.host && app.commands.field == 0)
                {
                    app.commands.fields[app.commands.field].push_str(&text);
                } else if app.commands.step == commands::Step::Comment {
                    if let Some(session) = app.commands.session.as_mut() {
                        session.draft.push_str(&text);
                    }
                } else if app.prompt.is_some() && !app.diff.manual() {
                    app.input.push_str(&text);
                    app.live_filter();
                }
            }
            _ => {}
        }
        if app.theme != previous_theme {
            if let Err(e) = shell::set_terminal_theme(app.theme) {
                app.notice = format!("{}: {e}", L::ThemeError);
            }
        }
        if app.file_tree != previous_tree {
            let mode = if app.file_tree { "tree" } else { "list" };
            if let Err(e) = shell::set_file_view(mode) {
                app.file_tree = previous_tree;
                app.notice = e;
            }
        }
        if i18n::code() != previous_language || app.auto_language != previous_auto {
            let choice = if app.auto_language {
                "auto"
            } else {
                i18n::code()
            };
            if let Err(e) = shell::set_language(choice) {
                app.auto_language = previous_auto;
                i18n::select(previous_language);
                app.notice = e;
            } else if app.auto_language {
                i18n::select(&shell::language());
            }
        }
    }
    navigation.flush();
    Ok(())
}

#[cfg(test)]
mod tests;
