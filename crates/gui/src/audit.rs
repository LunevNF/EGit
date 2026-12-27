use serde_json::{json, Value};
use std::sync::{
    atomic::{AtomicBool, AtomicUsize, Ordering},
    mpsc::{self, Receiver, TryRecvError},
    Arc, Mutex,
};
use tauri::{Manager, State, Window, WindowEvent};

#[derive(Default)]
pub struct Audits {
    next: AtomicUsize,
    current: Mutex<Option<Job>>,
}

struct Job {
    id: usize,
    cancel: Arc<AtomicBool>,
    scanned: Arc<AtomicUsize>,
    result: Receiver<Result<String, String>>,
}

impl Drop for Job {
    fn drop(&mut self) {
        self.cancel.store(true, Ordering::Relaxed);
    }
}

pub fn on_close(window: &Window, event: &WindowEvent) {
    if matches!(event, WindowEvent::CloseRequested { .. }) && window.label() == "main" {
        if let Ok(mut job) = window.state::<Audits>().current.lock() {
            job.take();
        }
    }
}

#[tauri::command]
pub fn audit_start(
    audits: State<'_, Audits>,
    path: String,
    russian: bool,
) -> Result<usize, String> {
    let mut slot = audits.current.lock().map_err(|_| "audit_lock")?;
    let id = audits.next.fetch_add(1, Ordering::Relaxed) + 1;
    let cancel = Arc::new(AtomicBool::new(false));
    let scanned = Arc::new(AtomicUsize::new(0));
    let (tx, result) = mpsc::channel();
    let job = Job {
        id,
        cancel: cancel.clone(),
        scanned: scanned.clone(),
        result,
    };
    std::thread::Builder::new()
        .name("project-audit".into())
        .spawn(move || {
            let report = egit_core::audit_project(&path, russian, &cancel, |n| {
                scanned.store(n, Ordering::Relaxed)
            });
            let _ = tx.send(report);
        })
        .map_err(|_| "audit_start")?;
    *slot = Some(job);
    Ok(id)
}

#[tauri::command]
pub fn audit_cancel(audits: State<'_, Audits>, id: usize) {
    if let Ok(mut slot) = audits.current.lock() {
        if slot.as_ref().is_some_and(|job| job.id == id) {
            slot.take();
        }
    }
}

#[tauri::command]
pub fn audit_poll(audits: State<'_, Audits>, id: usize) -> Result<Value, String> {
    let mut slot = audits.current.lock().map_err(|_| "audit_lock")?;
    let job = slot
        .as_ref()
        .filter(|j| j.id == id)
        .ok_or("audit_missing")?;
    let scanned = job.scanned.load(Ordering::Relaxed);
    let response = match job.result.try_recv() {
        Err(TryRecvError::Empty) => {
            return Ok(json!({"scanned":scanned,"report":null,"error":null}))
        }
        Err(TryRecvError::Disconnected) => Err("audit_failed".into()),
        Ok(Ok(report)) => Ok(json!({"scanned":scanned,"report":report,"error":null})),
        Ok(Err(error)) => Ok(json!({"scanned":scanned,"report":null,"error":error})),
    };
    slot.take();
    response
}
