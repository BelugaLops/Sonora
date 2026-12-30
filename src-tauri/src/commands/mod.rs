use crate::{
    media, security,
    settings::{self, Config},
    windows, State,
};
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager, Webview};
use tauri_plugin_autostart::ManagerExt;
fn configure(a: &AppHandle, c: Config) -> Result<(), String> {
    if !c.valid() {
        return Err("invalid".into());
    }
    let s = a.state::<State>();
    let old = s.config();
    let apply = |cfg: &Config| -> Result<(), String> {
        if c.keys != old.keys || c.bindings != old.bindings {
            windows::shortcuts(a, cfg)?;
        }
        if old.startup != c.startup {
            let auto = a.autolaunch();
            (if cfg.startup {
                auto.enable()
            } else {
                auto.disable()
            })
            .map_err(|_| "startup")?;
        }
        if let Some(icon) = a.tray_by_id("player") {
            icon.set_visible(cfg.tray).map_err(|_| "failed")?;
        }
        Ok(())
    };
    if let Err(e) = apply(&c).and_then(|_| {
        settings::write(&s.dir.join("settings.json"), &c).map_err(|_| "save".to_string())
    }) {
        let _ = apply(&old);
        return Err(e);
    }
    *s.cfg.lock().unwrap() = c.clone();
    if let Some(w) = a.get_window("mini") {
        windows::mini_style(&w, &c);
    }
    if old.mica != c.mica {
        if let Some(w) = a.get_window("main") {
            windows::mica(&w, c.mica);
        }
    }
    let _ = windows::action(a, "config", 0.);
    let t = s.track.lock().unwrap().clone();
    if c.smtc != old.smtc || c.discord != old.discord || c.client != old.client {
        media::update(a, t, true);
    }
    let _ = a.emit("config", &c);
    Ok(())
}
type ReturnWindow = (tauri::PhysicalPosition<i32>, tauri::PhysicalSize<u32>, bool);
static RETURN_WINDOW: std::sync::Mutex<Option<ReturnWindow>> = std::sync::Mutex::new(None);
fn dispatch(a: &AppHandle, label: &str, cmd: &str, data: Value) -> Result<Value, String> {
    let state = a.state::<State>();
    let w = a.get_window(label).ok_or("window")?;
    if label != "main"
        && !(label == "mini"
            && matches!(
                cmd,
                "read"
                    | "pin"
                    | "meter"
                    | "restore"
                    | "close"
                    | "next"
                    | "toggle"
                    | "prev"
                    | "volume"
                    | "seek"
            ))
    {
        return Err("denied".into());
    }
    match cmd {
        "meter" => windows::action(
            a,
            if label == "main" {
                "meterMain"
            } else {
                "meterMini"
            },
            if data.as_bool().ok_or("invalid")? {
                1.
            } else {
                0.
            },
        )?,
        "read" => {
            return Ok(
                json!({"config":state.config(),"track":state.track.lock().unwrap().clone(),"warning":state.warning}),
            )
        }
        "start" => windows::open_service(a)?,
        "displays" => {
            let list: Vec<_> = w
                .available_monitors()
                .map_err(|_| "window")?
                .into_iter()
                .enumerate()
                .filter_map(|(i, m)| {
                    let id = m.name()?.clone();
                    Some([
                        id,
                        format!("{} · {} × {}", i + 1, m.size().width, m.size().height),
                    ])
                })
                .collect();
            return Ok(json!(list));
        }
        "immersive" => {
            let enabled = data.is_string() || data.as_bool() == Some(true);
            if let Some(id) = data.as_str().filter(|s| !s.is_empty()) {
                if let Some(m) = w
                    .available_monitors()
                    .map_err(|_| "window")?
                    .into_iter()
                    .find(|m| m.name().is_some_and(|n| n == id))
                {
                    if w.current_monitor()
                        .ok()
                        .flatten()
                        .and_then(|m| m.name().cloned())
                        .as_deref()
                        != Some(id)
                    {
                        let max = w.is_maximized().unwrap_or(false);
                        if max {
                            w.unmaximize().map_err(|_| "window")?;
                        }
                        let pos = w.outer_position().map_err(|_| "window")?;
                        let size = w.inner_size().map_err(|_| "window")?;
                        *RETURN_WINDOW.lock().unwrap() = Some((pos, size, max));
                        w.set_size(tauri::PhysicalSize::new(
                            size.width.min(m.size().width),
                            size.height.min(m.size().height),
                        ))
                        .map_err(|_| "window")?;
                        w.set_position(*m.position()).map_err(|_| "window")?;
                    }
                }
            }
            w.set_fullscreen(enabled).map_err(|_| "window")?;
            if !enabled {
                if let Some((pos, size, max)) = RETURN_WINDOW.lock().unwrap().take() {
                    if w.available_monitors().unwrap_or_default().iter().any(|m| {
                        let p = m.position();
                        pos.x + size.width as i32 > p.x
                            && pos.y + size.height as i32 > p.y
                            && pos.x < p.x + m.size().width as i32
                            && pos.y < p.y + m.size().height as i32
                    }) {
                        let _ = w.set_position(pos);
                        let _ = w.set_size(size);
                        if max {
                            let _ = w.maximize();
                        }
                    }
                }
            }
            if enabled {
                if let Some(view) = a.get_webview("main") {
                    let _ = view.set_focus();
                }
            }
        }
        "save" => configure(a, serde_json::from_value(data).map_err(|_| "invalid")?)?,
        "pin" => {
            let mut c = state.config();
            c.top = !c.top;
            configure(a, c)?;
        }
        "min" => w.minimize().map_err(|_| "window")?,
        "max" => {
            if w.is_maximized().unwrap_or(false) {
                w.unmaximize()
            } else {
                windows::remember(&w);
                w.maximize()
            }
            .map_err(|_| "window")?;
        }
        "tray" if state.config().tray => {
            windows::remember(&w);
            w.hide().map_err(|_| "window")?;
        }
        "mini" => windows::create(a, true).map_err(|_| "window")?,
        "restore" => windows::reveal(a),
        "close" if label == "mini" => {
            let _ = windows::action(a, "meterMini", 0.);
            windows::remember(&w);
            w.destroy().map_err(|_| "window")?;
        }
        "close" => windows::close(a),
        "exit" => windows::finish(a),
        "browser" => open::that_detached(security::HOME).map_err(|_| "external")?,
        "seek" | "volume" => windows::action(a, cmd, data.as_f64().ok_or("invalid")?)?,
        "lyricsOn" | "lyricsOff" | "lyricsClock" | "home" | "back" | "forward" | "reload"
        | "hide" | "show" | "prev" | "toggle" | "next" | "cache" | "clear" => {
            windows::action(a, cmd, 0.)?
        }
        _ => return Err("invalid".into()),
    }
    Ok(Value::Null)
}
#[tauri::command]
pub async fn desktop(webview: Webview, cmd: String, data: Option<Value>) -> Result<Value, String> {
    let a = webview.app_handle().clone();
    let label = webview.label().to_owned();
    let (tx, rx) = std::sync::mpsc::channel();
    webview
        .run_on_main_thread(move || {
            let _ = tx.send(dispatch(&a, &label, &cmd, data.unwrap_or_default()));
        })
        .map_err(|_| "window")?;
    tauri::async_runtime::spawn_blocking(move || {
        rx.recv_timeout(std::time::Duration::from_secs(25))
            .unwrap_or_else(|_| Err("ipc".into()))
    })
    .await
    .map_err(|_| "ipc".to_string())?
}
