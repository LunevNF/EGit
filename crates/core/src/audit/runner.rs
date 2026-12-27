//! Noninteractive, bounded local queries. Never surface raw Git output as diagnostics.
use super::super::process;
use std::{
    io::Read,
    path::Path,
    process::Stdio,
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc,
    },
    thread,
    time::{Duration, Instant},
};

pub(super) struct Query<'a> {
    pub executable: &'a Path,
    pub dir: &'a Path,
    pub cancel: &'a AtomicBool,
}

impl Query<'_> {
    pub fn run(&self, args: &[&str]) -> Result<Vec<u8>, ()> {
        const LIMIT: u64 = 64 * 1024 * 1024;
        if self.cancel.load(Ordering::Relaxed) {
            return Err(());
        }
        let mut child = process::command(self.executable)
            .current_dir(self.dir)
            .env("LC_ALL", "C")
            .env("GIT_OPTIONAL_LOCKS", "0")
            .env("GIT_NO_LAZY_FETCH", "1")
            .env("GIT_NO_REPLACE_OBJECTS", "1")
            .env("GIT_ALLOW_PROTOCOL", "")
            .env("GIT_TERMINAL_PROMPT", "0")
            .env_remove("GIT_EXTERNAL_DIFF")
            .args([
                "--no-pager",
                "-c",
                "color.ui=false",
                "-c",
                "core.fsmonitor=false",
                "-c",
                "core.hooksPath=/dev/null",
                "-c",
                "submodule.recurse=false",
                "-c",
                "diff.external=",
                "-c",
                "maintenance.auto=false",
            ])
            .args(args)
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|_| ())?;
        let stdout = child.stdout.take().unwrap();
        let (tx, rx) = mpsc::sync_channel(1);
        thread::spawn(move || {
            let mut buf = Vec::new();
            let result = stdout.take(LIMIT + 1).read_to_end(&mut buf).map(|_| buf);
            let _ = tx.send(result);
        });
        let start = Instant::now();
        let mut output = None;
        while !self.cancel.load(Ordering::Relaxed) && start.elapsed() < Duration::from_secs(60) {
            if output.is_none() {
                match rx.recv_timeout(Duration::from_millis(40)) {
                    Ok(Ok(bytes)) if bytes.len() as u64 <= LIMIT => output = Some(bytes),
                    Err(mpsc::RecvTimeoutError::Timeout) => continue,
                    _ => break,
                }
            }
            match child.try_wait() {
                Ok(Some(status)) if status.success() => return output.ok_or(()),
                Ok(None) => thread::sleep(Duration::from_millis(3)),
                _ => break,
            }
        }
        let _ = child.kill();
        let _ = child.wait();
        Err(())
    }
}
