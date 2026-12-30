use crate::{security, windows, State};
use serde::{Deserialize, Serialize};
use souvlaki::{
    MediaControlEvent as Event, MediaControls, MediaMetadata, MediaPlayback, MediaPosition,
    PlatformConfig, SeekDirection,
};
use std::{cell::RefCell, time::Duration};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_notification::NotificationExt;
#[derive(Debug, Default, Serialize, Deserialize, Clone, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct Track {
    pub title: String,
    pub artist: String,
    pub album: String,
    pub art: String,
    #[serde(default)]
    pub fallback: String,
    pub position: f64,
    pub duration: f64,
    pub volume: f64,
    pub playing: bool,
    pub ad: bool,
}
impl Track {
    fn clean(mut self) -> Option<Self> {
        if self.title.len() > 1024
            || self.artist.len() > 900
            || self.album.len() > 900
            || !(0.0..=1.0).contains(&self.volume)
            || !(0.0..=604800.0).contains(&self.position)
            || !(0.0..=604800.0).contains(&self.duration)
        {
            return None;
        }
        if !security::artwork(&self.art) {
            self.art.clear()
        }
        if !security::artwork(&self.fallback) {
            self.fallback.clear()
        }
        for s in [&mut self.title, &mut self.artist, &mut self.album] {
            s.retain(|c| !c.is_control())
        }
        Some(self)
    }
}
thread_local! {static CONTROLS:RefCell<Option<MediaControls>>=const{RefCell::new(None)};}
pub fn map(event: Event) -> Option<(&'static str, f64)> {
    Some(match event {
        Event::Play => ("play", 0.),
        Event::Pause | Event::Stop => ("pause", 0.),
        Event::Next => ("next", 0.),
        Event::Previous => ("prev", 0.),
        Event::Toggle => ("toggle", 0.),
        Event::SetPosition(p) => ("seek", p.0.as_secs_f64()),
        Event::Seek(d) => (
            "skip",
            if matches!(d, SeekDirection::Forward) {
                10.
            } else {
                -10.
            },
        ),
        _ => return None,
    })
}
fn smtc(
    a: &AppHandle,
    t: &Track,
    enabled: bool,
    change: bool,
) -> Result<(), Box<dyn std::error::Error>> {
    CONTROLS.with(|cell| {
        let mut controls = cell.borrow_mut();
        if !enabled || t.title.is_empty() {
            controls.take();
            return Ok(());
        }
        let fresh = controls.is_none();
        if fresh {
            let hwnd = a.get_window("main").ok_or("window")?.hwnd()?.0;
            let mut c = MediaControls::new(PlatformConfig {
                dbus_name: "sonora",
                display_name: "Sonora",
                hwnd: Some(hwnd),
            })?;
            let handle = a.clone();
            c.attach(move |e| {
                if let Some((act, value)) = map(e) {
                    windows::send(&handle, act, value);
                }
            })?;
            *controls = Some(c);
        }
        if let Some(c) = controls.as_mut() {
            if change || fresh {
                c.set_metadata(MediaMetadata {
                    title: Some(&t.title),
                    artist: Some(&t.artist),
                    album: Some(&t.album),
                    duration: Some(Duration::from_secs_f64(t.duration)),
                    cover_url: (!t.art.is_empty()).then_some(t.art.as_str()),
                })?;
            }
            let progress = Some(MediaPosition(Duration::from_secs_f64(t.position)));
            c.set_playback(if t.playing {
                MediaPlayback::Playing { progress }
            } else {
                MediaPlayback::Paused { progress }
            })?;
        }
        Ok(())
    })
}
pub fn update(a: &AppHandle, t: Track, force: bool) {
    let state = a.state::<State>();
    let cfg = state.config();
    let old = std::mem::replace(&mut *state.track.lock().unwrap(), t.clone());
    let new = t.title != old.title || t.artist != old.artist;
    let change = new || t.art != old.art || t.duration != old.duration || t.album != old.album;
    let discontinuity = (t.position - old.position).abs() > cfg.delay() as f64 / 1000. + 1.5;
    if force || change || discontinuity || t.playing != old.playing || t.ad != old.ad {
        if smtc(a, &t, cfg.smtc, change).is_err() {
            let _ = a.emit_to("main", "status", "smtc");
        }
        let msg =
            (cfg.discord && !t.title.is_empty() && !t.ad).then(|| (cfg.client.clone(), t.clone()));
        if let Some(tx) = state.presence.get() {
            let _ = tx.try_send(msg);
        }
        if new && cfg.notify && !t.title.is_empty() && !t.ad {
            let _ = a
                .notification()
                .builder()
                .title(&t.title)
                .body(&t.artist)
                .show();
        }
    }
    let _ = a.emit_to("main", "track", &t);
    if a.get_window("mini").is_some() {
        let _ = a.emit_to("mini", "track", &t);
    }
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Spectrum {
    spectrum: [u8; 30],
}
#[derive(Default)]
pub struct SpectrumGate(std::sync::Mutex<Option<std::time::Instant>>);
impl SpectrumGate {
    pub fn forward(&self, a: &AppHandle, raw: &str) {
        if raw.len() > 150 {
            return;
        }
        let Ok(frame) = serde_json::from_str::<Spectrum>(raw) else {
            return;
        };
        let mut last = self.0.lock().unwrap();
        if last.is_some_and(|t| t.elapsed().as_millis() < 15) {
            return;
        }
        *last = Some(std::time::Instant::now());
        drop(last);
        let s = a.state::<State>();
        let cfg = s.cfg.lock().unwrap();
        if !cfg.glass || !cfg.spectrum {
            return;
        }
        drop(cfg);
        let _ = a.emit_to("main", "spectrum", frame.spectrum);
        if a.get_window("mini").is_some() {
            let _ = a.emit_to("mini", "spectrum", frame.spectrum);
        }
    }
}
pub fn message(a: &AppHandle, raw: &str) {
    if raw.len() <= 200000 && raw.starts_with("{\"lyric") {
        if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
            if let Some(text) = v.get("lyrics").and_then(|x| x.as_str()) {
                let _ = a.emit_to("main", "lyrics", text);
            } else if let Some(t) = v
                .get("lyricTime")
                .and_then(|x| x.as_f64())
                .filter(|t| (0.0..=604800.).contains(t))
            {
                let _ = a.emit_to("main", "lyricTime", t);
            }
        }
        return;
    }
    if raw.len() > 6000 {
        return;
    }
    if let Some(t) = serde_json::from_str::<Track>(raw)
        .ok()
        .and_then(Track::clean)
    {
        update(a, t, false);
        return;
    }
    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
        if let Some(
            code @ ("lyrics" | "offline" | "online" | "ready" | "structure" | "empty" | "playback"
            | "unavailable"),
        ) = v.get("code").and_then(|s| s.as_str())
        {
            let _ = a.emit_to("main", "status", code);
            let _ = a.emit_to("mini", "status", code);
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn spectrum_accepts_only_30_bytes() {
        for (n, v, allowed) in [
            (30, 255, true),
            (29, 5, false),
            (31, 5, false),
            (30, -1, false),
            (30, 256, false),
        ] {
            let value = serde_json::json!({"spectrum":vec![v;n]});
            assert_eq!(serde_json::from_value::<Spectrum>(value).is_ok(), allowed);
        }
    }
    #[test]
    fn transport() {
        assert_eq!(map(Event::Next), Some(("next", 0.)));
        assert_eq!(
            map(Event::SetPosition(MediaPosition(Duration::from_millis(
                1200
            )))),
            Some(("seek", 1.2))
        );
        assert_eq!(map(Event::OpenUri("file:///".into())), None);
    }
    #[test]
    fn invalid_ipc() {
        assert!(serde_json::from_str::<Track>(r#"{"cmd":"exit"}"#).is_err());
        assert!(Track {
            volume: 2.,
            ..Default::default()
        }
        .clean()
        .is_none());
        assert_eq!(
            Track {
                art: "file:///c:/".into(),
                ..Default::default()
            }
            .clean()
            .unwrap()
            .art,
            ""
        );
    }
}
