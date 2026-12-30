use crate::{media, security, State};
use std::cell::RefCell;
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, Window};
use webview2_com::{ClearBrowsingDataCompletedHandler, Microsoft::Web::WebView2::Win32::*};
use windows_core::Interface;
use wry::{Rect, WebContext, WebView, WebViewBuilder, WebViewBuilderExtWindows, WebViewExtWindows};
// A plain WebView2, outside Tauri's webview registry. No Tauri scripts or capabilities.
thread_local! {static SERVICE:RefCell<Option<WebView>>=const{RefCell::new(None)};}
fn bounds(w: &Window) -> Rect {
    let s = w.inner_size().unwrap_or(PhysicalSize::new(900, 640));
    let top = (w.scale_factor().unwrap_or(1.) * 50.).round() as u32;
    Rect {
        position: PhysicalPosition::new(0, top as i32).into(),
        size: PhysicalSize::new(s.width.max(1), s.height.saturating_sub(top).max(1)).into(),
    }
}
pub fn resize(w: &Window) {
    SERVICE.with(|cell| {
        if let Ok(v) = cell.try_borrow() {
            if let Some(v) = v.as_ref() {
                let _ = v.set_bounds(bounds(w));
            }
        }
    })
}
pub fn open_service(a: &AppHandle) -> Result<(), String> {
    if SERVICE.with(|s| s.borrow().is_some()) {
        return Ok(());
    }
    let s = a.state::<State>();
    let c = s.config();
    let w = a.get_window("main").ok_or("window")?;
    let mut ctx = WebContext::new(Some(s.dir.join("WebView2")));
    let js = include_str!("../media/bridge.js")
        .replace("__VOLUME__", &(c.volume as f64 / 100.).to_string())
        .replace("__FIXTURE__", &cfg!(feature = "smoke").to_string())
        .replace("__DELAY__", &c.delay().to_string())
        .replace("__MOTION__", &(c.motion && !c.eco).to_string())
        .replace("__GLASS__", &c.glass.to_string())
        .replace("__SONORA_LYRICS__", include_str!("../media/lyrics.js"))
        .replace("__SPECTRUM__", &c.spectrum.to_string())
        .replace("__FFT_MS__", &c.spectrum_ms().to_string())
        .replace(
            "__SONORA_SPECTRUM__",
            &include_str!("../media/spectrum.js").replace("export function ", "function "),
        )
        .replace(
            "__SONORA_SKIN__",
            &serde_json::to_string(include_str!("../../../src/styles/music.css"))
                .map_err(|_| "failed")?,
        )
        .replace(
            "__SONORA_COLOR__",
            &include_str!("../../../src/services/ambience.js")
                .replace("export function ", "function "),
        )
        .replace("__IDLE__", &c.idle.to_string());
    let ipc = a.clone();
    let nav = a.clone();
    let pop = a.clone();
    let load = a.clone();
    let frames = media::SpectrumGate::default();
    let b = WebViewBuilder::new_with_web_context(&mut ctx)
        .with_additional_browser_args(super::browser_args(s.gpu))
        .with_profile_name("Music")
        .with_bounds(bounds(&w))
        .with_background_color((14, 14, 15, 255))
        .with_devtools(false)
        .with_browser_accelerator_keys(false)
        .with_default_context_menus(false)
        .with_initialization_script(js)
        .with_download_started_handler(|_, _| false)
        .with_new_window_req_handler(move |_, _| {
            let _ = pop.emit_to("main", "status", "external");
            wry::NewWindowResponse::Deny
        })
        .with_navigation_handler(move |url| {
            if security::allowed(&url)
                || (cfg!(feature = "smoke") && url.starts_with("http://127.0.0.1:"))
            {
                true
            } else {
                let _ = nav.emit_to("main", "status", "external");
                false
            }
        })
        .with_on_page_load_handler(move |event, url| {
            if matches!(event, wry::PageLoadEvent::Started) {
                media::update(&load, media::Track::default(), true);
            }
            if let Some(code) = security::login_status(&url) {
                let _ = load.emit_to("main", "status", code);
            }
        })
        .with_ipc_handler(move |request| {
            let url = request.uri().to_string();
            if security::music(&url)
                || (cfg!(feature = "smoke") && url.starts_with("http://127.0.0.1:"))
            {
                if request.body().starts_with("{\"spectrum\":") {
                    frames.forward(&ipc, request.body())
                } else {
                    media::message(&ipc, request.body())
                }
            }
        });
    #[cfg(feature = "smoke")]
    let b = {
        use std::{
            io::{Read, Write},
            net::TcpListener,
        };
        let socket = TcpListener::bind("127.0.0.1:0").map_err(|_| "failed")?;
        let url = format!("http://{}/", socket.local_addr().map_err(|_| "failed")?);
        std::thread::spawn(move || {
            if let Ok((mut conn, _)) = socket.accept() {
                let _ = conn.set_read_timeout(Some(std::time::Duration::from_secs(4)));
                let mut buffer = [0; 4096];
                if conn.read(&mut buffer).is_ok() {
                    let body = include_str!("../../../tests/fixture.html");
                    let _=write!(conn,"HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nConnection: close\r\nContent-Length: {}\r\n\r\n{}",body.len(),body);
                }
            }
        });
        b.with_url(url)
    };
    #[cfg(not(feature = "smoke"))]
    let b = b.with_url(security::HOME);
    let view = b.build_as_child(&w).map_err(|_| "webview")?;
    // Muting this test WebView never changes the system volume.
    #[cfg(feature = "smoke")]
    unsafe {
        view.webview()
            .cast::<ICoreWebView2_8>()
            .and_then(|v| v.SetIsMuted(true))
            .map_err(|_| "webview")?;
    }
    SERVICE.with(|s| *s.borrow_mut() = Some(view));
    Ok(())
}
fn clear(v: &WebView, a: &AppHandle, all: bool) -> windows_core::Result<()> {
    let app = a.clone();
    // COM controller and completion are confined to this WebView2 STA.
    unsafe {
        let profile: ICoreWebView2Profile2 =
            v.webview().cast::<ICoreWebView2_13>()?.Profile()?.cast()?;
        profile.ClearBrowsingData(
            if all {
                COREWEBVIEW2_BROWSING_DATA_KINDS_ALL_PROFILE
            } else {
                COREWEBVIEW2_BROWSING_DATA_KINDS_DISK_CACHE
            },
            &ClearBrowsingDataCompletedHandler::create(Box::new(move |result| {
                let _ = app.emit_to(
                    "main",
                    "status",
                    if result.is_ok() { "cleared" } else { "failed" },
                );
                if result.is_ok() && all {
                    send(&app, "home", 0.);
                }
                Ok(())
            })),
        )
    }
}
pub fn send(a: &AppHandle, cmd: &'static str, n: f64) {
    let h = a.clone();
    let _ = a.run_on_main_thread(move || {
        let _ = action(&h, cmd, n);
    });
}
pub fn action(a: &AppHandle, cmd: &str, n: f64) -> Result<(), String> {
    SERVICE.with(|cell| {
        let borrow = cell.borrow();
        let v = borrow.as_ref().ok_or("webview")?;
        match cmd {
            "show" => v.set_visible(true),
            "hide" => v.set_visible(false),
            "back" => v.go_back(),
            "forward" => v.go_forward(),
            "reload" => v.reload(),
            "home" => v.load_url(security::HOME),
            "cache" | "clear" => return clear(v, a, cmd == "clear").map_err(|_| "failed".into()),
            "config" => {
                let cfg = a.state::<State>().config();
                v.evaluate_script(&format!(
                    "if(location.origin==='https://music.youtube.com') window.__sonoraControl?.('config',{{delay:{},idle:{},motion:{},glass:{},spectrum:{},fftMs:{}}})",
                    cfg.delay(),
                    cfg.idle,
                    cfg.motion && !cfg.eco,
                    cfg.glass, cfg.spectrum,cfg.spectrum_ms()
                ))
            }
            "meterMain"|"meterMini"|"lyricsOn"|"lyricsOff"|"lyricsClock"|"prev" | "toggle" | "next" | "play" | "pause" | "seek" | "volume" | "skip" => {
                if !n.is_finite()
                    || !(match cmd {
                        "volume" => (0.0..=1.0).contains(&n),
                        "skip" => n.abs() <= 10.,
                        _ => (0.0..=604800.0).contains(&n),
                    })
                {
                    return Err("invalid".into());
                }
                let guard = if cfg!(feature="smoke") {"location.hostname==='127.0.0.1'"} else {"location.origin==='https://music.youtube.com'"};
                v.evaluate_script(&format!("if({guard}) window.__sonoraControl?.('{cmd}',{n})"))
            }
            _ => return Err("invalid".into()),
        }
        .map_err(|_| "failed".into())
    })
}
