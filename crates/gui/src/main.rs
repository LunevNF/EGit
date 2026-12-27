#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use egit_core::i18n::{client, text};
use egit_core::{
    self as core,
    catalog::{self, Project},
    Commit, Status,
};
use std::path::PathBuf;
mod audit;
mod discovery;
mod window;

#[tauri::command]
fn open_downloads() -> Result<(), String> {
    let dir = std::env::home_dir().ok_or("HOME")?.join("Downloads");
    #[cfg(target_os = "windows")]
    let opener = "explorer.exe";
    #[cfg(target_os = "macos")]
    let opener = "open";
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    let opener = "xdg-open";
    std::process::Command::new(opener)
        .arg(dir)
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn root() -> String {
    start().0
}
#[tauri::command]
fn launch() -> serde_json::Value {
    let (_, file, view) = start();
    let shell = match std::env::args().nth(2).as_deref() {
        Some("--gui") => Some("gui".to_owned()),
        Some("--console") => Some("console".to_owned()),
        _ => Some(
            std::env::var("EGIT_OPEN_SHELL")
                .ok()
                .filter(|s| matches!(s.as_str(), "gui" | "console"))
                .unwrap_or_else(core::shell::default_shell),
        ),
    };
    serde_json::json!({"resume":std::env::args_os().nth(1).is_none(),"view":view,"file":file,"shell":shell,"a":std::env::args().nth(3),"b":std::env::args().nth(4)})
}
fn start() -> (String, String, String) {
    let path = std::env::args_os()
        .nth(1)
        .map(PathBuf::from)
        .unwrap_or_else(|| std::env::current_dir().unwrap_or_default());
    let mut requested = std::env::args().nth(2).unwrap_or_default();
    if matches!(requested.as_str(), "--gui" | "--console" | "--open") {
        requested.clear();
    }
    let path = std::path::absolute(&path)
        .unwrap_or(path)
        .to_string_lossy()
        .into_owned();
    match requested.as_str() {
        "--compare" => (
            path,
            std::env::args().nth(5).unwrap_or_default(),
            "compare".into(),
        ),
        "--projects" | "--dirty" | "--new" => (path, String::new(), requested[2..].to_string()),
        _ => {
            let (dir, file) = if requested.is_empty()
                || PathBuf::from(&path).is_file()
                || requested == "--history"
                || requested == "--changes"
            {
                core::locate(&path).unwrap_or((path.clone(), String::new()))
            } else {
                (path.clone(), String::new())
            };
            let file = if requested == "--history" && file.is_empty() {
                PathBuf::from(&path)
                    .strip_prefix(&dir)
                    .ok()
                    .and_then(|p| p.to_str())
                    .unwrap_or_default()
                    .replace('\\', "/")
            } else {
                file
            };
            (
                dir,
                file.clone(),
                if requested.is_empty() && file.is_empty() {
                    "auto"
                } else if matches!(requested.as_str(), "--stage" | "--unstage" | "--head") {
                    &requested[2..]
                } else if requested == "--blame" {
                    "blame"
                } else if requested == "--history" {
                    "history"
                } else {
                    "changes"
                }
                .into(),
            )
        }
    }
}

#[tauri::command]
async fn choose(root: String) -> Option<String> {
    rfd::AsyncFileDialog::new()
        .set_directory(root)
        .pick_folder()
        .await?
        .path()
        .to_str()
        .map(str::to_owned)
}

#[tauri::command]
async fn choose_git() -> Option<String> {
    let dialog = rfd::AsyncFileDialog::new().set_title(text(client::GIT_PICKER));
    #[cfg(windows)]
    let dialog = dialog.add_filter("Git", &["exe"]);
    dialog.pick_file().await?.path().to_str().map(str::to_owned)
}

macro_rules! command {
    ($name:ident($($arg:ident:$ty:ty),*) -> $out:ty, $body:expr) => {
        #[tauri::command]
        async fn $name($($arg:$ty),*)->Result<$out,String>{
            tauri::async_runtime::spawn_blocking(move|| $body).await.map_err(|e|e.to_string())?
        }
    };
}
command!(app_version()->String,Ok(core::APP_VERSION.to_owned()));
command!(open_telegram()->(),core::open_telegram());
command!(language()->String,Ok(core::shell::startup_language()));
command!(language_choice()->String,Ok(core::shell::language_choice()));
command!(language_save(lang:String)->(),core::shell::set_language(&lang));
command!(exclusions_load()->catalog::Exclusions,Ok(catalog::Exclusions::load()));
command!(exclusions_defaults()->catalog::Exclusions,Ok(catalog::Exclusions::default()));
command!(exclusions_save(settings:catalog::Exclusions)->(),settings.save());
command!(explorer_load()->Option<core::shell::Explorer>,Ok(core::shell::explorer_load()));
command!(explorer_save(settings:core::shell::Explorer)->(),core::shell::explorer_save(&settings));
command!(file_view()->String,Ok(core::shell::file_view()));
command!(file_view_save(mode:String)->(),core::shell::set_file_view(&mode));
command!(shell_default()->String,Ok(core::shell::default_shell()));
command!(git_info()->core::GitInfo,core::git_info());
command!(git_check(path:String)->core::GitInfo,core::git_check(&path));
command!(git_save(path:String)->core::GitInfo,core::git_save(&path));
command!(shell_save(shell:String)->(),core::shell::set_default(&shell));
command!(folders(parent:String)->(Vec<String>,Vec<catalog::Project>),catalog::folder_listing(&parent));
command!(create_folder(parent:String,name:String)->String,catalog::create_folder(&parent,&name));
command!(bind_account(path:String,provider:String)->(),core::bind_account(&path,&provider));
command!(author_book(path:String,global:bool)->core::AuthorBook,core::author_book(&path,global));
command!(save_authors(path:String,global:bool,version:i64,profiles:Vec<core::AuthorProfile>)->(),core::save_authors(&path,global,version,profiles));
command!(cached_avatar(path:String,email:String,hash:String,gravatar:bool)->Option<(String,bool)>,Ok(core::cached_avatar(&path,&email,&hash,gravatar)));
command!(commit_avatar(path:String,hash:String,gravatar:bool)->Option<String>,Ok(core::commit_avatar(&path,&hash,gravatar)));
command!(repo_profile(path:String)->core::RepoProfile,core::repo_profile(&path));
command!(remote_catalog(provider:String,page:u32)->core::RemoteCatalog,core::remote_catalog(&provider,page));
command!(scan(root:String)->Vec<Project>,catalog::indexed_scan(&root));
command!(cached(root:String)->Vec<Project>,catalog::cached(&root));
command!(removed_checkouts(paths:Vec<String>)->Vec<String>,Ok(paths.into_iter().filter(|p| catalog::removed_checkout(p)).collect()));
command!(cached_statuses(paths:Vec<String>)->Vec<Option<core::ProjectStatus>>,Ok(core::cached_statuses(&paths)));
command!(branch_refs(path:String)->Vec<core::BranchRef>,core::branch_refs(&path));
command!(branch_sync(path:String,branch:String,upstream:String,head:String,action:String)->(),core::branch_sync(&path,&branch,&upstream,&head,&action));
command!(project_status(path:String)->core::ProjectStatus,core::project_status(&path));
command!(project_sync(path:String,action:String,sync_id:String)->core::ProjectStatus,core::project_sync(&path,&action,&sync_id));
command!(project_fetch(path:String,remote:String,fetch_id:String)->core::ProjectStatus,core::project_fetch(&path,&remote,&fetch_id));
command!(status(path:String)->Status,core::status(&path).map_err(|error| {
    if error == text(client::GIT_ROOT) { "EGIT_NOT_ROOT".to_owned() } else { error }
}));
command!(working_stats(path:String,staged:bool)->Vec<(String, usize, usize)>,core::working_stats(&path,staged));
command!(history_action(path:String,op:String,hash:String,value:String)->String,core::history_action(&path,&op,&hash,&value));
command!(commit_details(path:String,hash:String)->Commit,core::commit_details(&path,&hash));
command!(history(path:String,offset:Option<usize>,version:Option<String>,bulk:Option<bool>)->core::HistoryPage,core::history_page(&path,"",offset.unwrap_or(0),version.as_deref().unwrap_or(""),bulk.unwrap_or(false)));
command!(diff(path:String,mode:String,a:String,b:String,file:String)->String,core::diff(&path,&mode,&a,&b,&file));
command!(init(path:String,branch:String)->(),core::init(&path,&branch));
command!(stage_files(path:String,files:Vec<String>,staged:bool)->(),core::stage_files(&path,&files,staged));
command!(stage(path:String,file:String,staged:bool)->(),core::stage(&path,&file,staged));
command!(commit(path:String,message:String)->(),core::commit(&path,&message));
command!(action(path:String,op:String,value:String)->String,core::action(&path,&op,&value));

command!(hosting(provider:String,project:String,op:String,value:String,base:String,head:String)->String,core::hosting(&provider,&project,&op,&value,&base,&head));
command!(file_history(path:String,file:String,offset:Option<usize>,version:Option<String>,bulk:Option<bool>)->core::HistoryPage,core::history_page(&path,&file,offset.unwrap_or(0),version.as_deref().unwrap_or(""),bulk.unwrap_or(false)));
command!(hunk(path:String,file:String,staged:bool,patch:String,index:usize)->(),core::hunk(&path,&file,staged,&patch,index));
command!(seed(path:String,ignore:String)->String,core::seed(&path,&ignore));
#[tauri::command]
fn terminal(path: String, a: String, b: String, file: String) -> Result<(), String> {
    use std::process::Command;
    let exe = std::env::current_exe()
        .map_err(|e| e.to_string())?
        .with_file_name(if cfg!(windows) {
            "egit-tui.exe"
        } else {
            "egit-tui"
        });
    if !exe.is_file() {
        return Err(text(client::TUI_MISSING).into());
    }
    let args = if !a.is_empty() && !b.is_empty() {
        vec![path, "--compare".into(), a, b, file]
    } else if file.is_empty() {
        vec![path]
    } else {
        vec![PathBuf::from(path).join(file).to_string_lossy().to_string()]
    };
    #[cfg(windows)]
    let mut cmd = {
        use std::os::windows::process::CommandExt;
        let mut c = Command::new(exe);
        c.creation_flags(0x10).args(args);
        c
    };
    #[cfg(target_os = "linux")]
    let mut cmd = {
        let mut c = Command::new("x-terminal-emulator");
        c.arg("-e").arg(exe).args(args);
        c
    };
    #[cfg(target_os = "macos")]
    let mut cmd = {
        let mut c = Command::new("osascript");
        c.args([
            "-e",
            "on run argv",
            "-e",
            "set cmd to quoted form of item 1 of argv",
            "-e",
            "repeat with arg in rest of argv",
            "-e",
            "set cmd to cmd & space & quoted form of arg",
            "-e",
            "end repeat",
            "-e",
            "tell application \"Terminal\" to do script cmd",
            "-e",
            "end run",
            "--",
        ])
        .arg(exe)
        .args(args);
        c
    };
    cmd.spawn().map(drop).map_err(|e| e.to_string())
}
fn main() {
    if std::env::args_os().skip(1).eq(["--version"]) {
        println!("{}", core::APP_VERSION);
        return;
    }
    #[cfg(windows)]
    {
        let args: Vec<_> = std::env::args_os().skip(1).collect();
        match args.as_slice() {
            [flag] if flag == "--refresh-menu" => {
                core::shell::startup_language();
                return;
            }
            [folder, flag]
                if flag == "--mark-root" || flag == "--unmark-root" || flag == "--toggle-root" =>
            {
                if let Err(message) = core::shell::set_project_root(
                    std::path::Path::new(folder),
                    (flag != "--toggle-root").then_some(flag == "--mark-root"),
                ) {
                    rfd::MessageDialog::new()
                        .set_title("EGit")
                        .set_description(message)
                        .set_level(rfd::MessageLevel::Error)
                        .show();
                    std::process::exit(1);
                }
                return;
            }
            _ => {}
        }
    }
    tauri::Builder::default()
        .manage(audit::Audits::default())
        .on_window_event(audit::on_close)
        .manage(discovery::Scans::default())
        .setup(window::setup)
        .on_page_load(window::page_loaded)
        .on_window_event(discovery::on_close)
        .on_window_event(window::track)
        .invoke_handler(tauri::generate_handler![
            audit::audit_start,
            audit::audit_cancel,
            audit::audit_poll,
            window::window_control,
            root,
            seed,
            terminal,
            launch,
            language,
            language_choice,
            language_save,
            app_version,
            open_telegram,
            open_downloads,
            exclusions_load,
            exclusions_defaults,
            exclusions_save,
            explorer_load,
            explorer_save,
            file_view,
            file_view_save,
            shell_default,
            choose_git,
            git_info,
            git_check,
            git_save,
            shell_save,
            file_history,
            commit_details,
            choose,
            folders,
            create_folder,
            bind_account,
            author_book,
            save_authors,
            cached_avatar,
            commit_avatar,
            repo_profile,
            remote_catalog,
            scan,
            discovery::scan_start,
            discovery::scan_cancel,
            cached,
            removed_checkouts,
            cached_statuses,
            project_status,
            project_fetch,
            project_sync,
            branch_refs,
            branch_sync,
            status,
            history,
            history_action,
            diff,
            working_stats,
            init,
            stage,
            stage_files,
            hunk,
            commit,
            action,
            hosting
        ])
        .run(tauri::generate_context!())
        .unwrap_or_else(|e| panic!("{}: {e}", text(client::START_FAILED)));
}
