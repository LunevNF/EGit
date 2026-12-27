//! Bounded noninteractive Git for the catalog. Only filtered diagnostics may reach the UI.
use super::super::{diagnostic, installation, process};
use crate::i18n::{client, text};
use std::{
    io::Read,
    process::{Child, Command, Stdio},
    sync::mpsc,
    thread,
    time::{Duration, Instant},
};

const LIMIT: usize = 16 * 1024 * 1024;

pub(super) fn run(
    path: &str,
    args: &[&str],
    deadline: Instant,
    network: bool,
) -> Result<Vec<u8>, String> {
    execute(path, args, deadline, network, &[])
}

pub(super) fn execute(
    path: &str,
    args: &[&str],
    deadline: Instant,
    network: bool,
    vars: &[(&str, &str)],
) -> Result<Vec<u8>, String> {
    let mut command = process::command(&installation::selected()?.0);
    command
        .current_dir(path)
        .env("LC_ALL", "C")
        .env("GIT_OPTIONAL_LOCKS", "0")
        .env("GIT_NO_LAZY_FETCH", "1")
        .env("GIT_NO_REPLACE_OBJECTS", "1")
        .env_remove("GIT_GRAFT_FILE")
        .env(
            "GIT_ALLOW_PROTOCOL",
            if network { "https:ssh:file" } else { "" },
        )
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GIT_ASKPASS", "")
        .env("SSH_ASKPASS", "")
        .env("SSH_ASKPASS_REQUIRE", "never")
        .env("GCM_INTERACTIVE", "never")
        .env("GIT_SSH_VARIANT", "ssh")
        .env(
            "GIT_SSH_COMMAND",
            "ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=10",
        )
        .env_remove("GIT_EXTERNAL_DIFF")
        .args([
            "--no-pager",
            "-c",
            "color.ui=false",
            "-c",
            "core.fsmonitor=false",
            "-c",
            "diff.external=",
            "-c",
            "core.hooksPath=/dev/null",
            "-c",
            "core.askPass=",
            "-c",
            "credential.interactive=false",
            "-c",
            "submodule.recurse=false",
            "-c",
            "fetch.recurseSubmodules=false",
            "-c",
            "fetch.writeCommitGraph=false",
        ])
        .envs(vars.iter().copied())
        .args(args);
    let error = if args.contains(&"push") || args.contains(&"merge") || args.contains(&"hook") {
        client::PROJECT_SYNC
    } else if network {
        client::PROJECT_FETCH
    } else {
        client::STATUS_FORMAT
    };
    bounded(command, deadline, text(error))
}

fn bounded(mut command: Command, deadline: Instant, error: &str) -> Result<Vec<u8>, String> {
    if Instant::now() >= deadline {
        return Err(text(client::PROJECT_TIMEOUT).into());
    }
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        command.process_group(0);
    }
    let mut child = command
        .stdin(Stdio::null())
        .stderr(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .map_err(|e| e.to_string())?;
    let stderr = child.stderr.take().unwrap();
    let (errors, diagnostic_rx) = mpsc::sync_channel(1);
    thread::spawn(move || {
        let _ = errors.send(diagnostic::read_error(stderr));
    });
    let stdout = child.stdout.take().unwrap();
    let (send, receive) = mpsc::sync_channel(1);
    thread::spawn(move || {
        let mut data = Vec::new();
        let result = stdout.take((LIMIT + 1) as u64).read_to_end(&mut data);
        let _ = send.send(result.map(|_| data));
    });
    let outcome = (|| {
        let data = receive
            .recv_timeout(deadline.saturating_duration_since(Instant::now()))
            .map_err(|_| text(client::PROJECT_TIMEOUT))?
            .map_err(|_| error)?;
        if data.len() > LIMIT {
            return Err(text(client::OUTPUT_LIMIT));
        }
        loop {
            if let Some(status) = child.try_wait().map_err(|_| error)? {
                return status.success().then_some(data).ok_or(error);
            }
            if Instant::now() >= deadline {
                return Err(text(client::PROJECT_TIMEOUT));
            }
            thread::sleep(Duration::from_millis(5));
        }
    })();
    if outcome.is_err() && child.try_wait().ok().flatten().is_none() {
        terminate(&mut child);
    }
    match outcome {
        Err(reason) if reason == error => {
            let wait = deadline
                .saturating_duration_since(Instant::now())
                .min(Duration::from_millis(100));
            let raw = diagnostic_rx.recv_timeout(wait).unwrap_or_default();
            Err(diagnostic::describe(&raw, reason, true))
        }
        other => other.map_err(str::to_owned),
    }
}

fn terminate(child: &mut Child) {
    // Limit cancellation to the just-spawned process tree, including SSH or
    // credential helpers which might otherwise keep the output pipe alive.
    #[cfg(unix)]
    {
        // The shell builtin is available even on minimal Debian installations
        // without procps. The process group ID is a numeric positional argument.
        let _ = Command::new("/bin/sh")
            .args([
                "-c",
                r#"kill -KILL "-$1""#,
                "egit-stop",
                &child.id().to_string(),
            ])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status();
    }
    #[cfg(windows)]
    if let Some(system) = std::env::var_os("SystemRoot") {
        let taskkill = std::path::PathBuf::from(system).join("System32/taskkill.exe");
        let _ = process::command(&taskkill)
            .args(["/PID", &child.id().to_string(), "/T", "/F"])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status();
    }
    let _ = child.kill();
    let _ = child.wait();
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn child_wait_is_bounded() {
        let start = Instant::now();
        let mut child = Command::new(std::env::current_exe().unwrap());
        child
            .args(["--exact", "git::project::runner::tests::sleep_fixture"])
            .env("EGIT_SLOW_TEST", "1");
        assert_eq!(
            bounded(child, start + Duration::from_millis(120), "test").unwrap_err(),
            text(client::PROJECT_TIMEOUT)
        );
        assert!(start.elapsed() < Duration::from_secs(5));
    }
    #[test]
    fn sleep_fixture() {
        if std::env::var_os("EGIT_SLOW_TEST").is_some() {
            thread::sleep(Duration::from_secs(8));
        }
    }
}
