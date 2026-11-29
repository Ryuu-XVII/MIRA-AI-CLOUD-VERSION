use std::{
    fs::File,
    io::{ErrorKind, Read},
    sync::{
        atomic::{AtomicBool, AtomicU32, Ordering},
        Mutex,
    },
    thread,
    time::{Duration, Instant},
};
use tauri::{
    menu::{Menu, MenuItem},
    plugin::TauriPlugin,
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    App, AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, WindowEvent, Wry,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_store::StoreExt;
use windows::core::BOOL;
use windows::Win32::{
    Foundation::{HWND, LPARAM, RECT},
    UI::WindowsAndMessaging::{
        EnumWindows, GetForegroundWindow, GetWindowLongW, GetWindowRect, GetWindowTextLengthW,
        IsIconic, IsWindowVisible, GWL_EXSTYLE, WS_EX_TOOLWINDOW,
    },
};

const LABEL: &str = "companion";
const SETTINGS: &str = "companion.json";
const DEFAULT_MODEL: &str = "Luna_Amagi_Free.vrm";
const MAX_MODEL_BYTES: u64 = 32 * 1024 * 1024;
const SHORTCUT: &str = "Ctrl+Shift+F10";
const DEFAULT_WIDTH: f64 = 310.0;
const DEFAULT_HEIGHT: f64 = 398.0;
const SIZES: [[f64; 2]; 3] = [
    [245.0, 321.0],
    [DEFAULT_WIDTH, DEFAULT_HEIGHT],
    [375.0, 486.0],
];

#[derive(Default)]
struct CompanionState(AtomicBool);

#[derive(Default)]
struct MotionState {
    generation: AtomicU32,
    last_motion: AtomicU32,
    previous_app: Mutex<isize>,
    pending: Mutex<Option<MotionPath>>,
}

#[derive(Clone, Copy, serde::Serialize)]
pub struct MotionPlan {
    id: u32,
    duration: u32,
    direction: i32,
    strides: f64,
    distance: f64,
    airborne: bool,
}

struct MotionPath {
    plan: MotionPlan,
    from: PhysicalPosition<i32>,
    to: PhysicalPosition<i32>,
    top: i32,
    height: f64,
    planned_at: Instant,
}

fn check_local_window(window: &WebviewWindow, label: &str) -> Result<(), String> {
    let url = window.url().map_err(|error| error.to_string())?;
    let local_webview = url.scheme() == "https" && url.host_str() == Some("tauri.localhost");
    let dev_webview = cfg!(debug_assertions)
        && url.scheme() == "http"
        && url.host_str() == Some("127.0.0.1")
        && url.port() == Some(5174);
    if window.label() != label || !(local_webview || dev_webview) {
        return Err("This command is only available to the local Luna app.".into());
    }
    Ok(())
}

fn check_local(window: &WebviewWindow) -> Result<(), String> {
    check_local_window(window, LABEL)
}

#[tauri::command]
pub fn local_api_token(window: WebviewWindow) -> Result<String, String> {
    let label = window.label();
    if label != "main" && label != LABEL {
        return Err("This command is only available to the local Luna app.".into());
    }
    check_local_window(&window, label)?;
    let path = window
        .path()
        .app_local_data_dir()
        .map_err(|error| error.to_string())?
        .join("local-api-token");
    let mut token = String::new();
    File::open(path)
        .and_then(|file| file.take(65).read_to_string(&mut token))
        .map_err(|_| "Start the local Luna backend to use chat and voice.".to_owned())?;
    if token.len() != 64 || !token.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err("Luna's local connection is unavailable.".into());
    }
    Ok(token)
}

#[tauri::command]
pub fn companion_enabled(window: WebviewWindow, enabled: Option<bool>) -> Result<bool, String> {
    check_local_window(&window, "main")?;
    let companion = window
        .get_webview_window(LABEL)
        .ok_or("Luna is unavailable.")?;
    if let Some(enabled) = enabled {
        if enabled {
            show(&companion);
        } else {
            hide(&companion);
        }
    }
    companion.is_visible().map_err(|error| error.to_string())
}

#[tauri::command]
pub fn send_core_stage(window: WebviewWindow, payload: serde_json::Value) -> Result<(), String> {
    check_local_window(&window, "main")?;
    if let Some(companion) = window.get_webview_window(LABEL) {
        if companion.is_visible().unwrap_or(false) {
            window
                .emit_to(LABEL, "luna-core-stage", payload)
                .map_err(|error| error.to_string())?;
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn load_default_model(window: WebviewWindow) -> Result<tauri::ipc::Response, String> {
    if window.label() == "main" {
        check_local_window(&window, "main")?;
    } else {
        check_local(&window)?;
    }
    let path = window
        .path()
        .app_local_data_dir()
        .map_err(|error| error.to_string())?
        .join("avatars")
        .join(DEFAULT_MODEL);
    tauri::async_runtime::spawn_blocking(move || {
        let file = match File::open(path) {
            Ok(file) => file,
            Err(error) if error.kind() == ErrorKind::NotFound => {
                return Ok(tauri::ipc::Response::new(Vec::<u8>::new()))
            }
            Err(_) => return Err("Luna couldn't read the default model.".into()),
        };
        let mut bytes = Vec::new();
        file.take(MAX_MODEL_BYTES + 1)
            .read_to_end(&mut bytes)
            .map_err(|_| "Luna couldn't read the default model.".to_owned())?;
        if bytes.len() as u64 > MAX_MODEL_BYTES || !bytes.starts_with(b"glTF") {
            return Err("Luna's default model file is invalid.".into());
        }
        Ok(tauri::ipc::Response::new(bytes))
    })
    .await
    .map_err(|error| error.to_string())?
}

fn invalidate_motion(window: &WebviewWindow) {
    let state = window.state::<MotionState>();
    state.generation.fetch_add(1, Ordering::SeqCst);
}

#[tauri::command]
pub fn cancel_companion_motion(window: WebviewWindow) -> Result<(), String> {
    check_local(&window)?;
    invalidate_motion(&window);
    Ok(())
}

fn app_rect(target: HWND) -> Option<RECT> {
    let mut rect = RECT::default();
    unsafe {
        if target.is_invalid()
            || IsIconic(target).as_bool()
            || !IsWindowVisible(target).as_bool()
            || GetWindowTextLengthW(target) == 0
            || GetWindowLongW(target, GWL_EXSTYLE) as u32 & WS_EX_TOOLWINDOW.0 != 0
        {
            return None;
        }
        GetWindowRect(target, &mut rect).ok()?;
    }
    Some(rect)
}

fn active_app(window: &WebviewWindow, own: HWND) -> Option<HWND> {
    let state = window.state::<MotionState>();
    let mut previous = state.previous_app.lock().ok()?;
    // When Luna's controls have focus, use the last app that had focus.
    let foreground = unsafe { GetForegroundWindow() };
    if foreground != own && app_rect(foreground).is_some() {
        *previous = foreground.0 as isize;
    }
    let target = HWND(*previous as *mut std::ffi::c_void);
    (!target.is_invalid()).then_some(target)
}

fn app_edges(window: &WebviewWindow) -> Vec<RECT> {
    let Ok(own) = window.hwnd() else {
        return Vec::new();
    };
    let active = active_app(window, own);
    let mut windows = (
        own,
        active,
        active.and_then(app_rect).into_iter().collect::<Vec<_>>(),
    );
    unsafe extern "system" fn collect(target: HWND, data: LPARAM) -> BOOL {
        // EnumWindows calls this synchronously while the tuple is still borrowed.
        let (own, active, rects) =
            unsafe { &mut *(data.0 as *mut (HWND, Option<HWND>, Vec<RECT>)) };
        if target != *own && Some(target) != *active {
            if let Some(rect) = app_rect(target) {
                rects.push(rect);
            }
        }
        BOOL::from(rects.len() < 32)
    }
    let _ = unsafe { EnumWindows(Some(collect), LPARAM((&mut windows as *mut _) as isize)) };
    windows.2
}

#[tauri::command]
pub fn plan_companion_motion(
    window: WebviewWindow,
    action: String,
    preference: i32,
    extent: f64,
    seat_fraction: Option<f64>,
) -> Result<Option<MotionPlan>, String> {
    check_local(&window)?;
    if !["walk", "jump", "perch", "dismount"].contains(&action.as_str())
        || !(-1..=1).contains(&preference)
        || !extent.is_finite()
        || !window.is_visible().unwrap_or(false)
    {
        return Ok(None);
    }
    let monitor = window
        .current_monitor()
        .map_err(|error| error.to_string())?;
    let Some(monitor) = monitor else {
        return Ok(None);
    };
    let work = monitor.work_area();
    let size = window.outer_size().map_err(|error| error.to_string())?;
    let from = window.outer_position().map_err(|error| error.to_string())?;
    let width = size.width as i32;
    let height = f64::from(size.height);
    let left = work.position.x;
    let right = left + work.size.width.saturating_sub(size.width) as i32;
    let top = work.position.y;
    let bottom = top + work.size.height.saturating_sub(size.height) as i32;
    let middle = width / 2;
    let stride_length = height * 0.34;
    let range = (height * extent.clamp(0.55, 1.85)) as i32;
    let direction = if preference == 0 {
        if from.x - left > right - from.x {
            -1
        } else {
            1
        }
    } else {
        preference
    };
    let mut to = PhysicalPosition::new(from.x.clamp(left, right), from.y.clamp(top, bottom));
    let mut airborne = action == "jump" || action == "dismount";
    if action == "walk" {
        to.x = (from.x + direction * range).clamp(left, right);
        if (to.x - from.x).abs() < 24 {
            to.x = (from.x - direction * range).clamp(left, right);
        }
        // Walking off a ledge lowers her to the normal desktop baseline.
        if from.y < bottom - (height * 0.16) as i32 {
            to.y = bottom;
            airborne = true;
            to.x = from.x + (to.x - from.x).clamp(-range / 2, range / 2);
        }
    } else if action == "dismount" {
        to.y = bottom;
    } else if action == "jump" {
        if preference != 0 {
            to.x = (from.x + direction * (range / 2)).clamp(left, right);
        }
    } else {
        let seat_fraction = seat_fraction
            .filter(|value| value.is_finite())
            .unwrap_or(0.66)
            .clamp(0.45, 0.88);
        let seat_offset = (height * seat_fraction).round() as i32;
        let ledge = app_edges(&window).into_iter().find_map(|rect| {
            let edge_left = (rect.left + 35).max(left + middle);
            let edge_right = (rect.right - 35).min(right + middle);
            let y = rect.top - seat_offset;
            (edge_left <= edge_right
                && rect.bottom - rect.top >= (height * 0.28) as i32
                && y >= top
                && y <= bottom
                && (y - from.y).abs() <= (height * 1.7) as i32)
                .then(|| {
                    (
                        (from.x + middle + direction * range / 2).clamp(edge_left, edge_right)
                            - middle,
                        y,
                    )
                })
        });
        let (x, y) = ledge.unwrap_or_else(|| {
            (
                (from.x + direction * range / 2).clamp(left, right),
                bottom + size.height as i32 - seat_offset,
            )
        });
        to = PhysicalPosition::new(x, y);
        airborne = (to.y - from.y).abs() > 14;
    }
    let distance = f64::from((to.x - from.x).abs());
    let duration = if airborne {
        (960.0 + f64::from((to.y - from.y).abs()) * 0.7).min(1600.0)
    } else {
        (650.0 + distance / height * 2100.0).min(4700.0)
    };
    let state = window.state::<MotionState>();
    let id = state
        .generation
        .fetch_add(1, Ordering::SeqCst)
        .wrapping_add(1);
    let plan = MotionPlan {
        id,
        duration: duration as u32,
        direction: (to.x - from.x).signum(),
        strides: (distance / stride_length).clamp(0.0, 7.5),
        distance: distance * (2.68_f64.max(1.82 * height / f64::from(width))) / height,
        airborne,
    };
    let mut pending = state
        .pending
        .lock()
        .map_err(|_| "Luna's motion planner is unavailable.")?;
    *pending = Some(MotionPath {
        plan,
        from,
        to,
        top,
        height,
        planned_at: Instant::now(),
    });
    Ok(Some(plan))
}

#[tauri::command]
pub async fn run_companion_motion(window: WebviewWindow, id: u32) -> Result<(), String> {
    check_local(&window)?;
    let path = {
        let state = window.state::<MotionState>();
        let mut pending = state
            .pending
            .lock()
            .map_err(|_| "Luna's motion planner is unavailable.")?;
        if !pending.as_ref().is_some_and(|path| path.plan.id == id) {
            return Ok(());
        }
        pending.take().expect("pending path was checked")
    };
    tauri::async_runtime::spawn_blocking(move || {
        let state = window.state::<MotionState>();
        if state.generation.load(Ordering::Acquire) != id || path.planned_at.elapsed().as_secs() > 2
        {
            return;
        }
        state.last_motion.store(id, Ordering::Release);
        let began = Instant::now();
        let smooth = |progress: f64| progress * progress * (3.0 - 2.0 * progress);
        let MotionPath {
            plan,
            from,
            to,
            top,
            height,
            ..
        } = path;
        while state.generation.load(Ordering::Acquire) == id {
            let phase =
                (began.elapsed().as_secs_f64() * 1000.0 / f64::from(plan.duration)).min(1.0);
            let flight = ((phase - 0.19) / 0.62).clamp(0.0, 1.0);
            let walk = ((phase - 0.095) / 0.905).clamp(0.0, 1.0);
            let x_progress = if plan.airborne {
                flight
            } else {
                smooth(walk) * 0.38 + walk * 0.62
            };
            let dx = f64::from(to.x - from.x) * x_progress;
            let mut dy =
                f64::from(to.y - from.y) * if plan.airborne { flight } else { smooth(walk) };
            if plan.airborne {
                dy -= height * 0.28 * 4.0 * flight * (1.0 - flight);
            }
            let position = PhysicalPosition::new(
                from.x + dx.round() as i32,
                (from.y + dy.round() as i32).max(top),
            );
            if window.set_position(position).is_err() || phase >= 1.0 {
                break;
            }
            thread::sleep(Duration::from_millis(8));
        }
    })
    .await
    .map_err(|error| error.to_string())
}

pub fn shortcut_plugin() -> TauriPlugin<Wry> {
    tauri_plugin_global_shortcut::Builder::new()
        .with_handler(|app, _, event| {
            if event.state == ShortcutState::Pressed {
                toggle_interaction(app);
            }
        })
        .build()
}

pub fn setup(app: &mut App<Wry>) -> Result<(), Box<dyn std::error::Error>> {
    app.manage(CompanionState::default());
    app.manage(MotionState::default());
    let settings = app.store(SETTINGS)?;
    let saved_size = settings
        .get("size")
        .and_then(|value| serde_json::from_value(value).ok());
    let [width, height] = saved_size
        .filter(|size| SIZES.contains(size))
        .unwrap_or(SIZES[1]);
    let window = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("index.html".into()))
        .title("Luna Companion")
        .inner_size(width, height)
        .decorations(false)
        .shadow(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .focused(false)
        .focusable(false)
        .use_https_scheme(true)
        .visible(false)
        .build()?;

    let position = settings
        .get("position")
        .and_then(|value| serde_json::from_value(value).ok());
    place(&window, position)?;
    let enabled = settings
        .get("enabled")
        .and_then(|value| value.as_bool())
        .unwrap_or(false);
    window.set_ignore_cursor_events(true)?;
    let moved_window = window.clone();
    window.on_window_event(move |event| match event {
        WindowEvent::Moved(position) => {
            let motion = moved_window.state::<MotionState>();
            let generation = motion.generation.load(Ordering::Acquire);
            // Desktop roaming is temporary. Dragging or resetting sets the saved position.
            if generation == 0 || motion.last_motion.load(Ordering::Acquire) != generation {
                settings.set("position", serde_json::json!([position.x, position.y]));
            }
        }
        WindowEvent::ScaleFactorChanged { .. } => {
            let current = moved_window
                .outer_position()
                .ok()
                .map(|point| [point.x, point.y]);
            let _ = place(&moved_window, current);
        }
        WindowEvent::CloseRequested { api, .. } => {
            api.prevent_close();
            hide(&moved_window);
        }
        _ => {}
    });

    let visibility = MenuItem::with_id(app, "visible", "Show / hide Luna", true, None::<&str>)?;
    let interact = MenuItem::with_id(
        app,
        "interact",
        "Open companion controls (Ctrl+Shift+F10)",
        true,
        None::<&str>,
    )?;
    let shrink = MenuItem::with_id(app, "smaller", "Make Luna smaller", true, None::<&str>)?;
    let grow = MenuItem::with_id(app, "larger", "Make Luna larger", true, None::<&str>)?;
    let reset = MenuItem::with_id(app, "reset", "Reset Luna's position", true, None::<&str>)?;
    let console = MenuItem::with_id(app, "console", "Open Luna Core", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit Luna", true, None::<&str>)?;
    let menu = Menu::with_items(
        app,
        &[
            &visibility,
            &interact,
            &shrink,
            &grow,
            &reset,
            &console,
            &quit,
        ],
    )?;

    let mut tray = TrayIconBuilder::new()
        .menu(&menu)
        .tooltip("Luna Companion")
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                toggle_visibility(tray.app_handle());
            }
        })
        .on_menu_event(|app, event| match event.id().as_ref() {
            "visible" => toggle_visibility(app),
            "interact" => toggle_interaction(app),
            "smaller" => resize(app, false),
            "larger" => resize(app, true),
            "reset" => {
                if let Some(window) = app.get_webview_window(LABEL) {
                    invalidate_motion(&window);
                    let _ = place(&window, None);
                }
            }
            "console" => open_console(app),
            "quit" => {
                if let Ok(settings) = app.store(SETTINGS) {
                    let _ = settings.save();
                }
                app.exit(0);
            }
            _ => {}
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    if let Err(error) = app.global_shortcut().register(SHORTCUT) {
        log::warn!("Companion shortcut unavailable: {error}");
    }
    if enabled {
        show(&window);
    }
    Ok(())
}

pub(crate) fn open_console(app: &AppHandle) {
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.unminimize();
        let _ = main.set_focus();
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let Some(config) = app
            .config()
            .app
            .windows
            .iter()
            .find(|window| window.label == "main")
        else {
            return;
        };
        if let Err(error) =
            WebviewWindowBuilder::from_config(&app, config).and_then(|builder| builder.build())
        {
            log::warn!("Luna Core could not open: {error}");
        }
    });
}

fn place(window: &WebviewWindow, saved: Option<[i32; 2]>) -> tauri::Result<()> {
    let size = window.outer_size()?;
    let center = saved.map(|[x, y]| {
        (
            f64::from(x) + f64::from(size.width) / 2.0,
            f64::from(y) + f64::from(size.height) / 2.0,
        )
    });
    let saved_monitor = match center {
        Some((x, y)) => window.monitor_from_point(x, y)?,
        None => None,
    };
    let candidate = saved.filter(|_| saved_monitor.is_some());
    let Some(monitor) = saved_monitor.or(window.primary_monitor()?) else {
        return Ok(());
    };
    let work = monitor.work_area();
    let left = work.position.x;
    let top = work.position.y;
    let right = left + work.size.width.saturating_sub(size.width) as i32;
    let bottom = top + work.size.height.saturating_sub(size.height) as i32;
    let [x, y] = candidate.unwrap_or([right - 12, bottom]);
    window.set_position(PhysicalPosition::new(
        x.clamp(left, right),
        y.clamp(top, bottom),
    ))
}

fn resize(app: &AppHandle, larger: bool) {
    let Some(window) = app.get_webview_window(LABEL) else {
        return;
    };
    invalidate_motion(&window);
    let Ok(settings) = app.store(SETTINGS) else {
        return;
    };
    let stored = settings
        .get("size")
        .and_then(|value| serde_json::from_value::<[f64; 2]>(value).ok());
    let index = stored
        .and_then(|size| SIZES.iter().position(|option| *option == size))
        .unwrap_or(1);
    let next = if larger {
        (index + 1).min(SIZES.len() - 1)
    } else {
        index.saturating_sub(1)
    };
    let [width, height] = SIZES[next];
    let size = LogicalSize::new(width, height);
    let anchor = window
        .outer_position()
        .ok()
        .zip(window.outer_size().ok())
        .zip(window.scale_factor().ok())
        .map(|((point, old), scale)| {
            let new = size.to_physical::<u32>(scale);
            [
                point.x + old.width as i32 - new.width as i32,
                point.y + old.height as i32 - new.height as i32,
            ]
        });
    if window.set_size(size).is_ok() {
        settings.set("size", serde_json::json!([width, height]));
        let _ = place(&window, anchor);
    }
}

fn toggle_interaction(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(LABEL) {
        let requested = !app.state::<CompanionState>().0.load(Ordering::Relaxed);
        if requested {
            if let Ok(own) = window.hwnd() {
                let _ = active_app(&window, own);
            }
        }
        show(&window);
        set_interactive(&window, requested);
    }
}

fn set_interactive(window: &WebviewWindow, enabled: bool) {
    if window.set_ignore_cursor_events(!enabled).is_err() {
        return;
    }
    if let Err(error) = window.set_focusable(enabled) {
        let _ = window.set_ignore_cursor_events(enabled);
        log::warn!("Companion focus could not be changed: {error}");
        return;
    }
    window
        .state::<CompanionState>()
        .0
        .store(enabled, Ordering::Relaxed);
    let _ = window.emit_to(LABEL, "luna-interactive", enabled);
    if enabled {
        let _ = window.set_focus();
    }
}

fn hide(window: &WebviewWindow) {
    invalidate_motion(window);
    set_interactive(window, false);
    let _ = window.emit_to(LABEL, "luna-visible", false);
    if window.hide().is_ok() {
        save_visibility(window, false);
    }
}

fn show(window: &WebviewWindow) {
    if window.show().is_ok() {
        let _ = window.emit_to(LABEL, "luna-visible", true);
        save_visibility(window, true);
    }
}

fn save_visibility(window: &WebviewWindow, enabled: bool) {
    if let Ok(settings) = window.store(SETTINGS) {
        settings.set("enabled", serde_json::json!(enabled));
    }
    let _ = window.emit_to("main", "luna-companion-enabled", enabled);
}

fn toggle_visibility(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(LABEL) {
        if window.is_visible().unwrap_or(false) {
            hide(&window);
        } else {
            show(&window);
        }
    }
}
