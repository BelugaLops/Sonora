mod commands;
mod discord;
mod media;
mod security;
mod settings;
mod windows;
use std::{
    path::PathBuf,
    sync::{mpsc::SyncSender, Mutex, OnceLock},
};
use tauri::{Manager, WindowEvent};
use tauri_plugin_autostart::ManagerExt;
struct State {
    dir: PathBuf,
    cfg: Mutex<settings::Config>,
    track: Mutex<media::Track>,
    warning: bool,
    gpu: bool,
    presence: OnceLock<SyncSender<discord::Presence>>,
}
impl State {
    fn config(&self) -> settings::Config {
        self.cfg.lock().unwrap().clone()
    }
}
impl settings::Config {
    fn spectrum_ms(&self) -> u32 {
        if self.eco {
            50
        } else {
            34
        }
    }
    fn delay(&self) -> u32 {
        if self.eco {
            self.interval.max(5000)
        } else {
            self.interval
        }
    }
}
fn boot() -> tauri::Result<()> {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            windows::reveal(app)
        }))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_autostart::Builder::new().build())
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![commands::desktop])
        .setup(|app| {
            let mut dir = app.path().app_local_data_dir()?;
            dir.push(if cfg!(feature = "smoke") {
                "smoke"
            } else {
                "profile"
            });
            std::fs::create_dir_all(&dir)?;
            let (mut cfg, mut warning) = settings::read(&dir.join("settings.json"));
            let a = app.handle();
            cfg.startup = a.autolaunch().is_enabled().unwrap_or(false);
            if windows::shortcuts(a, &cfg).is_err() {
                warning = true;
                cfg.keys = false;
                let _ = windows::shortcuts(a, &cfg);
            }
            a.manage(State {
                dir,
                gpu: cfg.gpu,
                cfg: Mutex::new(cfg),
                track: Mutex::default(),
                warning,
                presence: OnceLock::new(),
            });
            a.state::<State>()
                .presence
                .get_or_init(|| discord::worker(a.clone()));
            windows::create(a, false)?;
            windows::tray(a)?;
            Ok(())
        })
        .on_window_event(|w, event| match event {
            WindowEvent::Resized(_) | WindowEvent::ScaleFactorChanged { .. }
                if w.label() == "main" =>
            {
                windows::resize(w)
            }
            WindowEvent::CloseRequested { api, .. } => {
                windows::remember(w);
                if w.label() == "main" {
                    api.prevent_close();
                    windows::close(w.app_handle());
                }
            }
            _ => {}
        })
        .run(tauri::generate_context!())
}
pub fn run() {
    if boot().is_err() {
        use windows_sys::Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONERROR};
        let msg:Vec<u16>="Falha ao iniciar o Sonora. Verifique o Microsoft Edge WebView2 Runtime e o acesso à pasta de dados locais. Reinicie o aplicativo.\0".encode_utf16().collect();
        let title: Vec<u16> = "Sonora\0".encode_utf16().collect();
        // Both UTF-16 strings live until the modal error dialog returns.
        unsafe {
            MessageBoxW(
                std::ptr::null_mut(),
                msg.as_ptr(),
                title.as_ptr(),
                MB_ICONERROR,
            );
        }
    }
}
