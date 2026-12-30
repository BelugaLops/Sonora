use serde::{Deserialize, Serialize};
use std::{fs, path::Path};
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase", deny_unknown_fields)]
pub struct Config {
    pub language: String,
    pub theme: String,
    pub accent: String,
    pub close: String,
    pub startup: bool,
    pub notify: bool,
    pub restore: bool,
    pub motion: bool,
    pub glass: bool,
    pub spectrum: bool,
    pub smooth_spectrum: bool,
    pub mica: bool,
    pub opacity: u8,
    pub top: bool,
    pub volume: u8,
    pub eco: bool,
    pub gpu: bool,
    pub idle: bool,
    pub interval: u32,
    pub tray: bool,
    pub smtc: bool,
    pub discord: bool,
    pub client: String,
    pub keys: bool,
    pub bindings: [String; 3],
}
impl Default for Config {
    fn default() -> Self {
        Self {
            language: "pt".into(),
            theme: "dark".into(),
            accent: "#ff7869".into(),
            close: "ask".into(),
            startup: false,
            notify: false,
            restore: true,
            motion: true,
            glass: true,
            spectrum: true,
            smooth_spectrum: false,
            mica: false,
            opacity: 94,
            top: true,
            volume: 60,
            eco: false,
            gpu: true,
            idle: true,
            interval: 1000,
            tray: true,
            smtc: true,
            discord: false,
            client: String::new(),
            keys: false,
            bindings: [
                "Ctrl+Alt+Left".into(),
                "Ctrl+Alt+Space".into(),
                "Ctrl+Alt+Right".into(),
            ],
        }
    }
}
impl Config {
    pub fn valid(&self) -> bool {
        matches!(self.language.as_str(), "pt" | "en")
            && matches!(self.theme.as_str(), "dark" | "light" | "system")
            && matches!(self.close.as_str(), "ask" | "exit" | "tray")
            && (self.tray || self.close != "tray")
            && (50..=100).contains(&self.opacity)
            && self.volume <= 100
            && matches!(self.interval, 500 | 1000 | 2000 | 5000)
            && self.accent.len() == 7
            && self.accent.starts_with('#')
            && self.accent[1..].bytes().all(|b| b.is_ascii_hexdigit())
            && (self.client.is_empty()
                || ((16..=20).contains(&self.client.len())
                    && self.client.bytes().all(|b| b.is_ascii_digit())))
            && (!self.discord || !self.client.is_empty())
            && self.bindings.iter().enumerate().all(|(i, k)| {
                k.len() <= 42
                    && k.contains('+')
                    && k.parse::<tauri_plugin_global_shortcut::Shortcut>().is_ok()
                    && !self.bindings[..i].contains(k)
            })
    }
}
pub fn read(path: &Path) -> (Config, bool) {
    if !path.exists() {
        return (Config::default(), false);
    }
    match fs::read(path)
        .ok()
        .and_then(|s| serde_json::from_slice::<Config>(&s).ok())
        .filter(Config::valid)
    {
        Some(c) => (c, false),
        None => (Config::default(), true),
    }
}
pub fn write(path: &Path, val: &impl Serialize) -> std::io::Result<()> {
    let tmp = path.with_extension("new");
    let mut f = fs::File::create(&tmp)?;
    serde_json::to_writer_pretty(&mut f, val)?;
    f.sync_all()?;
    drop(f);
    fs::rename(tmp, path)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn glass_defaults_on_for_existing_profiles() {
        let old: Config = serde_json::from_str(r#"{"eco":true,"volume":17}"#).unwrap();
        assert!(old.glass && old.eco && old.spectrum);
        assert_eq!(old.volume, 17);
    }
    #[test]
    fn persists_and_recovers() {
        let p = std::env::temp_dir().join(format!("sonora-{}.json", std::process::id()));
        let c = Config {
            volume: 17,
            glass: false,
            spectrum: false,
            ..Default::default()
        };
        assert!(c.valid());
        write(&p, &c).unwrap();
        write(&p, &c).unwrap();
        assert_eq!(read(&p), (c, false));
        fs::write(&p, "{bad").unwrap();
        assert_eq!(read(&p), (Config::default(), true));
        fs::remove_file(p).unwrap();
    }
    #[test]
    fn rejects_invalid() {
        let mut c = Config {
            volume: 120,
            ..Default::default()
        };
        assert!(!c.valid());
        c.volume = 1;
        c.accent = "invalid".into();
        assert!(!c.valid());
        c.accent = "#ffaa00".into();
        c.discord = true;
        assert!(!c.valid());
    }
}
