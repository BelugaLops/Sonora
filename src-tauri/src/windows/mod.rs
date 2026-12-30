mod service;
use crate::{
    settings::{self, Config},
    State,
};
use serde::{Deserialize, Serialize};
pub use service::{action, open_service, resize, send};
use tauri::{
    menu::MenuBuilder,
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    window::{Color, Effect, EffectsBuilder},
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindowBuilder,
    Window,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use windows_sys::Win32::UI::WindowsAndMessaging::*;
#[derive(Serialize, Deserialize)]
struct Geometry {
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    max: bool,
}
pub fn remember(w: &Window) {
    if w.is_minimized().unwrap_or(true) || w.is_fullscreen().unwrap_or(false) {
        return;
    }
    let (Ok(pos), Ok(size)) = (w.outer_position(), w.inner_size()) else {
        return;
    };
    let path = w.state::<State>().dir.join(format!("{}.json", w.label()));
    let max = w.is_maximized().unwrap_or(false);
    let mut geo = Geometry {
        x: pos.x,
        y: pos.y,
        width: size.width,
        height: size.height,
        max,
    };
    if max {
        if let Some(g) = std::fs::read(&path)
            .ok()
            .and_then(|b| serde_json::from_slice::<Geometry>(&b).ok())
        {
            geo = Geometry { max, ..g };
        }
    }
    let _ = settings::write(&path, &geo);
}
fn restore(w: &Window) {
    let s = w.state::<State>();
    if !s.config().restore {
        return;
    }
    let path = s.dir.join(format!("{}.json", w.label()));
    let Some(g) = std::fs::read(path)
        .ok()
        .and_then(|b| serde_json::from_slice::<Geometry>(&b).ok())
    else {
        return;
    };
    if let Ok(monitors) = w.available_monitors() {
        for m in monitors {
            let p = m.position();
            let size = m.size();
            if g.x >= p.x - 30
                && g.y >= p.y - 30
                && g.x < p.x + size.width as i32 - 160
                && g.y < p.y + size.height as i32 - 80
            {
                if w.label() == "main"
                    && (720..=16000).contains(&g.width)
                    && (480..=10000).contains(&g.height)
                {
                    let _ = w.set_size(PhysicalSize::new(
                        g.width.min(size.width),
                        g.height.min(size.height),
                    ));
                }
                let _ = w.set_position(PhysicalPosition::new(g.x, g.y));
                if g.max && w.label() == "main" {
                    let _ = w.maximize();
                }
                break;
            }
        }
    }
}
pub fn reveal(a: &AppHandle) {
    if let Some(w) = a.get_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}
pub fn finish(a: &AppHandle) {
    for w in a.windows().values() {
        remember(w);
    }
    a.exit(0)
}
pub fn mini_style(w: &Window, c: &Config) {
    let _ = w.set_always_on_top(c.top);
    if let Ok(hwnd) = w.hwnd() {
        // Only change the extended style of our own live mini window, on its UI thread.
        unsafe {
            let style = GetWindowLongPtrW(hwnd.0, GWL_EXSTYLE);
            if c.opacity < 100 || style & WS_EX_LAYERED as isize != 0 {
                SetWindowLongPtrW(hwnd.0, GWL_EXSTYLE, style | WS_EX_LAYERED as isize);
                SetLayeredWindowAttributes(
                    hwnd.0,
                    0,
                    (c.opacity as u32 * 255 / 100) as u8,
                    LWA_ALPHA,
                );
            }
        }
    }
}
// Explicit arguments replace Wry's defaults so SmartScreen stays under system policy.
pub(super) fn browser_args(gpu: bool) -> &'static str {
    if gpu {
        "--disable-features=msWebOOUI,msPdfOOUI"
    } else {
        "--disable-features=msWebOOUI,msPdfOOUI --disable-gpu"
    }
}
pub fn create(a: &AppHandle, mini: bool) -> tauri::Result<()> {
    let label = if mini { "mini" } else { "main" };
    if let Some(w) = a.get_window(label) {
        w.show()?;
        w.unminimize()?;
        w.set_focus()?;
        return Ok(());
    }
    let mut builder = WebviewWindowBuilder::new(
        a,
        label,
        WebviewUrl::App(if mini {
            "index.html?mini".into()
        } else {
            "index.html".into()
        }),
    )
    .data_directory(a.state::<State>().dir.join("WebView2"))
    .additional_browser_args(browser_args(a.state::<State>().gpu))
    .decorations(false)
    .shadow(true)
    .visible(false)
    .center()
    .background_color(Color(20, 20, 23, 255))
    .on_navigation(|u| {
        matches!(u.host_str(), Some("tauri.localhost"))
            || (cfg!(debug_assertions)
                && u.host_str() == Some("localhost")
                && u.port() == Some(5173))
    })
    .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny);
    builder = if mini {
        builder
            .title("Sonora · Mini")
            .transparent(true)
            .background_color(Color(0, 0, 0, 0))
            .inner_size(374., 164.)
            .resizable(false)
            .maximizable(false)
    } else {
        builder
            .title("Sonora")
            .inner_size(1160., 760.)
            .min_inner_size(740., 510.)
    };
    let web = builder.build()?;
    let window = web.as_ref().window();
    let w = &window;
    restore(w);
    let c = a.state::<State>().config();
    if mini {
        mini_style(w, &c);
    } else if c.mica {
        mica(w, true);
    }
    web.show()?;
    web.set_focus()?;
    Ok(())
}
pub fn mica(w: &Window, on: bool) {
    let _ = w.set_effects(on.then(|| EffectsBuilder::new().effect(Effect::Mica).build()));
    if let Some(web) = w.app_handle().get_webview("main") {
        let _ = web.set_background_color(Some(Color(20, 20, 23, if on { 0 } else { 255 })));
    }
}
pub fn close(a: &AppHandle) {
    let c = a.state::<State>().config();
    if let Some(w) = a.get_window("main") {
        remember(&w);
        match c.close.as_str() {
            "tray" if c.tray => {
                let _ = w.hide();
            }
            "exit" => finish(a),
            _ => {
                reveal(a);
                let _ = a.emit_to("main", "status", "close");
            }
        }
    }
}
pub fn shortcuts(a: &AppHandle, c: &Config) -> Result<(), String> {
    let api = a.global_shortcut();
    api.unregister_all().map_err(|_| "keys".to_string())?;
    if c.keys {
        for (key, cmd) in c.bindings.iter().zip(["prev", "toggle", "next"]) {
            api.on_shortcut(key.as_str(), move |h, _, e| {
                if e.state() == ShortcutState::Pressed {
                    send(h, cmd, 0.);
                }
            })
            .map_err(|_| "keys".to_string())?;
        }
    }
    Ok(())
}
pub fn tray(a: &AppHandle) -> tauri::Result<()> {
    let en = a.state::<State>().config().language == "en";
    let menu = MenuBuilder::new(a)
        .text("show", if en { "Show Sonora" } else { "Abrir Sonora" })
        .text("mini", "Mini player")
        .separator()
        .text("prev", if en { "Previous" } else { "Anterior" })
        .text(
            "toggle",
            if en {
                "Play / Pause"
            } else {
                "Reproduzir / Pausar"
            },
        )
        .text("next", if en { "Next" } else { "Próxima" })
        .separator()
        .text("exit", if en { "Quit" } else { "Sair" })
        .build()?;
    let icon = TrayIconBuilder::with_id("player")
        .icon(a.default_window_icon().unwrap().clone())
        .menu(&menu)
        .tooltip("Sonora")
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|t, e| {
            if matches!(
                e,
                TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                }
            ) {
                reveal(t.app_handle())
            }
        })
        .on_menu_event(|a, e| match e.id.as_ref() {
            "show" => reveal(a),
            "mini" => {
                let _ = create(a, true);
            }
            "exit" => finish(a),
            "toggle" => send(a, "toggle", 0.),
            "prev" => send(a, "prev", 0.),
            "next" => send(a, "next", 0.),
            _ => {}
        })
        .build(a)?;
    icon.set_visible(a.state::<State>().config().tray)
}
