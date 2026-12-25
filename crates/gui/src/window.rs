//! Native frame controls and per-user window placement. The normal rectangle is
//! stored in logical pixels relative to the monitor work area, even when maximized.
use serde_json::{json, Value};
use std::{
    fs,
    io::{self, Write},
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{
    webview::{PageLoadEvent, PageLoadPayload},
    App, AppHandle, Manager, Monitor, PhysicalPosition, PhysicalSize, Webview, Window, WindowEvent,
};

#[tauri::command]
pub fn window_control(window: Window, action: String) -> Result<bool, String> {
    let maximized = window.is_maximized().map_err(|e| e.to_string())?;
    match action.as_str() {
        "state" => return Ok(maximized),
        "minimize" => window.minimize(),
        "toggle" if maximized => window.unmaximize(),
        "toggle" => window.maximize(),
        "close" => window.close(),
        "drag" => window.start_dragging(),
        _ => return Err("unknown_window_action".into()),
    }
    .map_err(|e| e.to_string())?;
    // GTK can apply the request asynchronously. Resize handlers query state again.
    match action.as_str() {
        "toggle" => Ok(!maximized),
        "drag" => window.is_maximized().map_err(|e| e.to_string()),
        _ => Ok(maximized),
    }
}

type Position = PhysicalPosition<i32>;
type Size = PhysicalSize<u32>;

struct Screen {
    name: String,
    origin: Position,
    size: Size,
    scale: f64,
}

impl Screen {
    fn from_monitor(monitor: Monitor) -> Option<Self> {
        let work = monitor.work_area();
        (work.size.width > 0 && work.size.height > 0).then(|| Self {
            name: monitor.name().cloned().unwrap_or_default(),
            origin: work.position,
            size: work.size,
            scale: monitor.scale_factor(),
        })
    }

    fn minimum(&self) -> Size {
        Size::new(
            self.size.width.min((720.0 * self.scale).round() as u32),
            self.size.height.min((600.0 * self.scale).round() as u32),
        )
    }

    fn fit(&self, saved: Option<&Placement>, center: bool) -> (Position, Size) {
        let [x, y, w, h] = saved.map_or([0.0, 0.0, 1440.0, 900.0], |s| s.normal);
        let minimum = self.minimum();
        let axis = |offset: f64, length: f64, minimum: u32, available: u32| {
            let ideal = if saved.is_none() {
                (length * self.scale).min(f64::from(available) * 0.85)
            } else {
                length * self.scale
            };
            let size = (ideal.round() as u32).clamp(minimum, available);
            let free = available - size;
            let position = if center {
                free / 2
            } else {
                (offset * self.scale).round().clamp(0.0, f64::from(free)) as u32
            };
            (position as i32, size)
        };
        let (left, width) = axis(x, w, minimum.width, self.size.width);
        let (top, height) = axis(y, h, minimum.height, self.size.height);
        (
            Position::new(
                self.origin.x.saturating_add(left),
                self.origin.y.saturating_add(top),
            ),
            Size::new(width, height),
        )
    }

    fn normal(&self, position: Position, size: Size) -> [f64; 4] {
        let offset = |a: i32, b: i32| (f64::from(a) - f64::from(b)) / self.scale;
        [
            offset(position.x, self.origin.x),
            offset(position.y, self.origin.y),
            f64::from(size.width) / self.scale,
            f64::from(size.height) / self.scale,
        ]
    }
}

#[derive(Debug, PartialEq)]
struct Placement {
    name: String,
    origin: Position,
    normal: [f64; 4],
    maximized: bool,
}

impl Placement {
    fn screen<'a>(&self, screens: &'a [Screen]) -> Option<&'a Screen> {
        let mut matches = screens.iter().filter(|s| s.name == self.name);
        let first = matches.next()?;
        if first.origin == self.origin {
            return Some(first);
        }
        // Identical monitor models can share a name on Linux.
        let second = matches.next();
        if second.is_none() && !self.name.is_empty() {
            return Some(first);
        }
        second
            .into_iter()
            .chain(matches)
            .find(|s| s.origin == self.origin)
    }

    fn update(&mut self, screen: Screen, position: Position, size: Size, maximized: bool) {
        if size.width == 0 || size.height == 0 || (position.x == -32000 && position.y == -32000) {
            return;
        }
        // Windows sends a move to the maximized rectangle before the size
        // notification that updates the maximize flag. Keep the restore bounds.
        if !maximized && size.width >= screen.size.width && size.height >= screen.size.height {
            return;
        }
        if !maximized {
            self.normal = screen.normal(position, size);
        }
        self.name = screen.name;
        self.origin = screen.origin;
        self.maximized = maximized;
    }

    fn load(path: &Path) -> Option<Self> {
        let metadata = fs::symlink_metadata(path).ok()?;
        if !metadata.is_file() || metadata.len() > 4096 {
            return None;
        }
        let data: Value = serde_json::from_slice(&fs::read(path).ok()?).ok()?;
        let [x, y]: [i32; 2] = serde_json::from_value(data["origin"].clone()).ok()?;
        let normal: [f64; 4] = serde_json::from_value(data["normal"].clone()).ok()?;
        if !normal.iter().all(|v| v.is_finite()) || normal[2] <= 0.0 || normal[3] <= 0.0 {
            return None;
        }
        Some(Self {
            name: data["monitor"].as_str()?.to_owned(),
            origin: Position::new(x, y),
            normal,
            maximized: data["maximized"].as_bool()?,
        })
    }

    fn save(&self, path: &Path) -> io::Result<()> {
        let data = json!({
            "monitor": self.name, "origin": [self.origin.x, self.origin.y],
            "normal": self.normal, "maximized": self.maximized,
        });
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        let tmp = path.with_extension(format!("{}.tmp", std::process::id()));
        let mut file = fs::File::create_new(&tmp)?;
        let result = file.write_all(data.to_string().as_bytes());
        drop(file);
        let result = result.and_then(|_| fs::rename(&tmp, path));
        if result.is_err() {
            let _ = fs::remove_file(tmp);
        }
        result
    }
}

struct Tracker {
    path: PathBuf,
    placement: Mutex<Placement>,
}

// Only the first document may restore the window. GUI and console share it.
struct Startup(Mutex<Option<bool>>);

pub fn page_loaded(view: &Webview, page: &PageLoadPayload<'_>) {
    if view.label() == "main" && matches!(page.event(), PageLoadEvent::Finished) {
        reveal(view.app_handle());
    }
}

fn reveal(app: &AppHandle) {
    let Some(startup) = app.try_state::<Startup>() else {
        return;
    };
    let Some(maximized) = startup.0.lock().unwrap().take() else {
        return;
    };
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    // On Windows a shortcut's ShowCmd can override the first ShowWindow call.
    // Show normal bounds first so Restore still returns to that rectangle.
    #[cfg(windows)]
    let _ = window.show();
    if maximized {
        let _ = window.maximize();
    }
    #[cfg(not(windows))]
    let _ = window.show();
}

pub fn setup(app: &mut App) -> Result<(), Box<dyn std::error::Error>> {
    let Some(window) = app.get_webview_window("main") else {
        return Ok(());
    };
    let path = app
        .path()
        .config_dir()
        .ok()
        .map(|dir| dir.join("MySoft/EGit/window.json"));
    let saved = path.as_deref().and_then(Placement::load);
    let maximized = saved.as_ref().is_none_or(|s| s.maximized);
    let screens: Vec<_> = window
        .available_monitors()
        .unwrap_or_default()
        .into_iter()
        .filter_map(Screen::from_monitor)
        .collect();
    let previous = saved.as_ref().and_then(|s| s.screen(&screens));
    let fallback = window
        .primary_monitor()
        .ok()
        .flatten()
        .or_else(|| window.current_monitor().ok().flatten())
        .and_then(Screen::from_monitor);
    if let Some(screen) = previous.or(fallback.as_ref()).or_else(|| screens.first()) {
        let (position, size) = screen.fit(saved.as_ref(), previous.is_none());
        let _ = window.set_min_size(Some(screen.minimum().to_logical::<f64>(screen.scale)));
        // GTK uses logical desktop coordinates. Wayland ultimately chooses the position.
        #[cfg(target_os = "linux")]
        {
            let _ = window.set_position(position.to_logical::<f64>(screen.scale));
            let _ = window.set_size(size.to_logical::<f64>(screen.scale));
        }
        #[cfg(not(target_os = "linux"))]
        {
            let _ = window.set_position(position);
            let _ = window.set_size(size);
        }
        if let Some(path) = path {
            app.manage(Tracker {
                path,
                placement: Mutex::new(Placement {
                    name: screen.name.clone(),
                    origin: screen.origin,
                    normal: screen.normal(position, size),
                    maximized,
                }),
            });
        }
    }
    app.manage(Startup(Mutex::new(Some(maximized))));
    // A failed navigation must not leave the application hidden indefinitely.
    let handle = app.handle().clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_secs(3));
        reveal(&handle);
    });
    Ok(())
}

pub fn track(window: &Window, event: &WindowEvent) {
    if window.label() != "main"
        || !matches!(
            event,
            WindowEvent::Moved(_)
                | WindowEvent::Resized(_)
                | WindowEvent::ScaleFactorChanged { .. }
                | WindowEvent::CloseRequested { .. }
        )
    {
        return;
    }
    let Some(tracker) = window.try_state::<Tracker>() else {
        return;
    };
    // Never hold the placement lock while calling a native window API.
    let sample = || {
        if window.is_minimized().ok()? || !window.is_visible().ok()? {
            return None;
        }
        Some((
            Screen::from_monitor(window.current_monitor().ok()??)?,
            window.outer_position().ok()?,
            window.inner_size().ok()?,
            window.is_maximized().ok()?,
        ))
    };
    let current = sample();
    let Ok(mut placement) = tracker.placement.lock() else {
        return;
    };
    if let Some((screen, position, size, maximized)) = current {
        placement.update(screen, position, size, maximized);
    }
    if matches!(event, WindowEvent::CloseRequested { .. }) {
        if let Err(error) = placement.save(&tracker.path) {
            eprintln!("EGit window.json: {error}");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn desktop() -> Screen {
        Screen {
            name: "primary".into(),
            origin: Position::new(0, 40),
            size: Size::new(1920, 1040),
            scale: 1.0,
        }
    }

    fn saved() -> Placement {
        Placement {
            name: "secondary".into(),
            origin: Position::new(-1920, 0),
            normal: [80.0, 60.0, 1024.0, 700.0],
            maximized: false,
        }
    }

    #[test]
    fn first_restore_is_centered_inside_the_work_area() {
        let (position, size) = desktop().fit(None, true);
        assert_eq!(size, Size::new(1440, 884));
        assert_eq!(position, Position::new(240, 118));
    }

    #[test]
    fn relocated_monitor_scales_offsets_and_size_without_drift() {
        let saved = saved();
        let screens = [
            desktop(),
            Screen {
                name: saved.name.clone(),
                origin: Position::new(-2560, -180),
                size: Size::new(2560, 1440),
                scale: 1.5,
            },
        ];
        let display = saved.screen(&screens).unwrap();
        let (position, size) = display.fit(Some(&saved), false);
        assert_eq!(position, Position::new(-2440, -90));
        assert_eq!(size, Size::new(1536, 1050));
        assert_eq!(display.normal(position, size), saved.normal);
    }

    #[test]
    fn disconnected_monitor_centers_on_primary_and_respects_small_screen() {
        let saved = saved();
        assert!(saved.screen(&[desktop()]).is_none());
        assert_eq!(
            desktop().fit(Some(&saved), true),
            (Position::new(448, 210), Size::new(1024, 700))
        );
        let tiny = Screen {
            size: Size::new(750, 540),
            scale: 1.5,
            ..desktop()
        };
        assert_eq!(tiny.fit(Some(&saved), true), (tiny.origin, tiny.size));
    }

    #[test]
    fn matching_monitor_models_use_their_positions() {
        let mut saved = saved();
        let screens = [
            Screen {
                name: saved.name.clone(),
                ..desktop()
            },
            Screen {
                name: saved.name.clone(),
                origin: saved.origin,
                ..desktop()
            },
        ];
        assert_eq!(saved.screen(&screens).unwrap().origin, saved.origin);
        saved.origin.x = 999;
        assert!(saved.screen(&screens).is_none());
    }

    #[test]
    fn minimize_and_maximize_keep_the_last_normal_rectangle() {
        let mut placement = saved();
        let original = placement.normal;
        let display = desktop();
        placement.update(desktop(), display.origin, display.size, false);
        placement.update(desktop(), display.origin, display.size, true);
        placement.update(
            desktop(),
            Position::new(-32000, -32000),
            Size::new(160, 28),
            false,
        );
        placement.update(desktop(), Position::new(0, 0), Size::new(0, 0), false);
        assert_eq!(placement.normal, original);
        assert!(placement.maximized);
        assert_eq!(placement.name, display.name);
        let (position, size) = display.fit(Some(&placement), false);
        assert_eq!(position, Position::new(80, 100));
        assert_eq!(size, Size::new(1024, 700));
        placement.update(desktop(), Position::new(30, 80), Size::new(900, 620), false);
        assert!(!placement.maximized);
        assert_eq!(placement.normal, [30.0, 40.0, 900.0, 620.0]);
    }

    #[test]
    fn corrupt_state_is_ignored_and_replaced_on_next_close() {
        let dir = std::env::temp_dir().join(format!("egit-placement-{}", std::process::id()));
        fs::create_dir(&dir).unwrap();
        let path = dir.join("window.json");
        assert!(Placement::load(&path).is_none());
        fs::write(&path, "{").unwrap();
        assert!(Placement::load(&path).is_none());
        fs::write(
            &path,
            r#"{"monitor":"X","origin":[0,0],"normal":[10,20,0,-1],"maximized":false}"#,
        )
        .unwrap();
        assert!(Placement::load(&path).is_none());
        let mut placement = saved();
        for maximized in [false, true] {
            placement.maximized = maximized;
            placement.save(&path).unwrap();
            assert_eq!(Placement::load(&path).as_ref(), Some(&placement));
        }
        fs::remove_file(path).unwrap();
        // Windows can briefly report a pending file deletion as a nonempty directory.
        #[cfg(windows)]
        for _ in 0..10 {
            match fs::remove_dir(&dir) {
                Ok(()) => return,
                Err(e) if e.kind() == io::ErrorKind::DirectoryNotEmpty => {
                    std::thread::sleep(std::time::Duration::from_millis(20));
                }
                Err(e) => panic!("cleanup failed: {e}"),
            }
        }
        fs::remove_dir(dir).unwrap();
    }
}
