use egit_core::catalog::{self, Scan};
use serde_json::json;
use std::{
    collections::HashMap,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
};
use tauri::{Emitter, EventTarget, Manager, State, Window, WindowEvent};

#[derive(Default)]
pub struct Scans(Mutex<HashMap<String, Arc<AtomicBool>>>);

impl Scans {
    fn register(&self, id: &str) -> Result<Arc<AtomicBool>, String> {
        let mut running = self.0.lock().map_err(|_| "scan_registry")?;
        if id.is_empty() || id.len() > 128 || running.contains_key(id) {
            return Err("invalid_scan_id".into());
        }
        let cancel = Arc::new(AtomicBool::new(false));
        running.insert(id.to_owned(), cancel.clone());
        Ok(cancel)
    }

    fn cancel(&self, id: &str) -> bool {
        self.0.lock().is_ok_and(|running| {
            running
                .get(id)
                .is_some_and(|flag| !flag.swap(true, Ordering::Relaxed))
        })
    }
}

pub fn on_close(window: &Window, event: &WindowEvent) {
    if matches!(event, WindowEvent::CloseRequested { .. }) && window.label() == "main" {
        if let Ok(running) = window.state::<Scans>().0.lock() {
            for flag in running.values() {
                flag.store(true, Ordering::Relaxed);
            }
        }
    }
}

#[tauri::command]
pub fn scan_cancel(scans: State<'_, Scans>, id: String) -> bool {
    scans.cancel(&id)
}

#[tauri::command]
pub async fn scan_start(
    window: Window,
    scans: State<'_, Scans>,
    root: String,
    id: String,
) -> Result<Scan, String> {
    let cancel = scans.register(&id)?;
    let event_id = id.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        catalog::indexed_scan_progress(&root, &cancel, |projects, visited, skipped, found| {
            let _ = window.emit_to(
                EventTarget::webview_window(window.label()),
                "scan-progress",
                json!({"id": event_id, "projects": projects, "visited": visited, "skipped": skipped, "found": found}),
            );
        })
    })
    .await;
    scans.0.lock().map_err(|_| "scan_registry")?.remove(&id);
    result.map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cancelling_one_request_does_not_cancel_others() {
        let scans = Scans::default();
        let first = scans.register("one").unwrap();
        let second = scans.register("two").unwrap();
        assert!(scans.register("one").is_err());
        assert!(!scans.cancel("unknown"));
        assert!(scans.cancel("one"));
        assert!(!scans.cancel("one"));
        assert!(first.load(Ordering::Relaxed));
        assert!(!second.load(Ordering::Relaxed));
    }
}
