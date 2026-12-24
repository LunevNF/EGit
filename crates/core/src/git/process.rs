//! Shared process boundary for all Git operations.
use std::{
    env,
    io::Read,
    path::{Path, PathBuf},
    process::{Command, Stdio},
};

fn executable() -> Result<PathBuf, String> {
    let mut candidates = Vec::new();
    if let Some(p) = env::var_os("EGIT_GIT") {
        candidates.push(PathBuf::from(p));
    } else {
        let name = if cfg!(windows) { "git.exe" } else { "git" };
        candidates.extend(
            env::split_paths(&env::var_os("PATH").unwrap_or_default()).map(|p| p.join(name)),
        );
        #[cfg(windows)]
        for (var, rel) in [
            ("ProgramFiles", r"Git\cmd\git.exe"),
            ("LOCALAPPDATA", r"Programs\Git\cmd\git.exe"),
            (
                "LOCALAPPDATA",
                r"Atlassian\SourceTree\git_local\cmd\git.exe",
            ),
        ] {
            if let Some(p) = env::var_os(var) {
                candidates.push(PathBuf::from(p).join(rel));
            }
        }
        #[cfg(unix)]
        candidates.extend([
            "/usr/bin/git".into(),
            "/opt/homebrew/bin/git".into(),
            "/usr/local/bin/git".into(),
        ]);
    }
    candidates
        .into_iter()
        .find(|p| p.is_absolute() && p.is_file())
        .ok_or_else(|| "Установите Git или задайте полный путь EGIT_GIT".into())
}

pub(super) fn output(path: &str, args: &[&str], no_index: bool) -> Result<String, String> {
    execute(path, args, no_index, None, None)
}
pub(super) fn execute(
    path: &str,
    args: &[&str],
    no_index: bool,
    input: Option<&str>,
    sequence: Option<(&Path, &str, &str)>,
) -> Result<String, String> {
    capture(path, args, no_index, input, sequence).map(|(_, text)| text)
}

// For merge-tree, exit 1 is a completed prediction with conflicts. The
// filenames alone cannot tell us this (e.g. some directory rename conflicts).
pub(crate) fn merge_tree(path: &str, base: &str, head: &str) -> Result<(bool, String), String> {
    capture(
        path,
        &[
            "merge-tree",
            "--write-tree",
            "--name-only",
            "--no-messages",
            "-z",
            base,
            head,
        ],
        true,
        None,
        None,
    )
}

fn capture(
    path: &str,
    args: &[&str],
    accept_one: bool,
    input: Option<&str>,
    sequence: Option<(&Path, &str, &str)>,
) -> Result<(bool, String), String> {
    let mut cmd = Command::new(executable()?);
    for key in [
        "EGIT_AI_TOKEN",
        "EGIT_GITLAB_TOKEN",
        "EGIT_GITHUB_TOKEN",
        "EGIT_FORGEJO_TOKEN",
    ] {
        cmd.env_remove(key);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    for key in [
        "GIT_DIR",
        "GIT_WORK_TREE",
        "GIT_INDEX_FILE",
        "GIT_COMMON_DIR",
        "GIT_OBJECT_DIRECTORY",
        "GIT_ALTERNATE_OBJECT_DIRECTORIES",
        "GIT_PREFIX",
        "GIT_NAMESPACE",
        "GIT_CONFIG_COUNT",
        "GIT_CONFIG_PARAMETERS",
        "GIT_GLOB_PATHSPECS",
        "GIT_NOGLOB_PATHSPECS",
        "GIT_ICASE_PATHSPECS",
    ] {
        cmd.env_remove(key);
    }
    // Git uses a shell for its editor. Only a fixed program goes there; paths,
    // refs and todo contents are data. Recheck the checkout after pre-rebase.
    let editor = if let Some((todo, branch, head)) = sequence {
        cmd.env("EGIT_REBASE_TODO", todo)
            .env("EGIT_REBASE_BRANCH", branch)
            .env("EGIT_REBASE_HEAD", head);
        r#"sh -c 'test "$(git symbolic-ref HEAD)" = "$EGIT_REBASE_BRANCH" && test "$(git rev-parse HEAD)" = "$EGIT_REBASE_HEAD" && cat "$EGIT_REBASE_TODO" > "$1"' egit"#
    } else {
        "true"
    };
    let mut child = cmd
        .current_dir(path)
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("LC_ALL", "C")
        .env("GIT_OPTIONAL_LOCKS", "0")
        .env_remove("GIT_LITERAL_PATHSPECS")
        .env("GIT_EDITOR", "true")
        .env("GIT_SEQUENCE_EDITOR", editor)
        .args(["--no-pager"])
        .args(
            matches!(
                args[0],
                "add" | "reset" | "rm" | "log" | "ls-files" | "diff" | "diff-tree" | "blame"
            )
            .then_some("--literal-pathspecs"),
        )
        .args(["-c", "color.ui=false", "-c", "core.quotepath=false"])
        .args(args)
        .stdin(if input.is_some() {
            Stdio::piped()
        } else {
            Stdio::null()
        })
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Git - {e}"))?;
    let mut err = child.stderr.take().unwrap();
    let errors = std::thread::spawn(move || {
        let mut data = Vec::new();
        let _ = err.by_ref().take(65536).read_to_end(&mut data);
        let _ = std::io::copy(&mut err, &mut std::io::sink());
        String::from_utf8_lossy(&data).trim().to_owned()
    });
    // git apply reads the patch before writing any stdout. stderr drains independently.
    if let Some(patch) = input {
        use std::io::Write;
        if let Err(e) = child.stdin.take().unwrap().write_all(patch.as_bytes()) {
            let _ = child.wait();
            return Err(e.to_string());
        }
    }
    const LIMIT: usize = 16 * 1024 * 1024;
    let mut data = Vec::new();
    let result = child
        .stdout
        .take()
        .unwrap()
        .take((LIMIT + 1) as u64)
        .read_to_end(&mut data);
    if result.is_err() || data.len() > LIMIT {
        let _ = child.kill();
    }
    let status = child.wait().map_err(|e| e.to_string())?;
    let error = errors.join().unwrap_or_default();
    result.map_err(|e| e.to_string())?;
    if data.len() > LIMIT {
        return Err("Вывод Git больше 16 МиБ. Сузьте выборку.".into());
    }
    if !(status.success() || accept_one && status.code() == Some(1)) {
        return Err(if error.is_empty() {
            format!(
                "git {} - {status}\n{}",
                args[0],
                String::from_utf8_lossy(&data)
            )
        } else {
            error
        });
    }
    let text = if matches!(args[0], "status" | "ls-files" | "cat-file") || args.contains(&"-z") {
        String::from_utf8(data).map_err(|_| "Имя файла не в UTF-8")?
    } else {
        String::from_utf8_lossy(&data).into_owned()
    };
    Ok((status.success(), text))
}
pub(crate) fn run(path: &str, args: &[&str]) -> Result<String, String> {
    output(path, args, false)
}

pub(crate) fn rebase_sequence(
    path: &str,
    args: &[&str],
    todo: &Path,
    branch: &str,
    head: &str,
) -> Result<String, String> {
    execute(path, args, false, None, Some((todo, branch, head)))
}
