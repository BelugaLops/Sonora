use crate::media::Track;
use discord_rich_presence::{
    activity::{Activity, ActivityType, Assets, Timestamps},
    DiscordIpc, DiscordIpcClient,
};
use std::{
    sync::mpsc::{sync_channel, SyncSender},
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Emitter};
pub type Presence = Option<(String, Track)>;
pub fn worker(a: AppHandle) -> SyncSender<Presence> {
    let (tx, rx) = sync_channel::<Presence>(3);
    std::thread::spawn(move || {
        let mut session: Option<(String, DiscordIpcClient)> = None;
        for request in rx {
            let Some((id, t)) = request else {
                if let Some((_, mut client)) = session.take() {
                    let _ = client.clear_activity();
                    let _ = client.close();
                }
                continue;
            };
            if session.as_ref().is_none_or(|(old, _)| old != &id) {
                let mut client = DiscordIpcClient::new(&id);
                if client.connect().is_err() {
                    let _ = a.emit_to("main", "status", "discord");
                    session = None;
                    continue;
                }
                session = Some((id, client));
            }
            let mut rpc = Activity::new()
                .activity_type(ActivityType::Listening)
                .details(t.title.chars().take(120).collect::<String>())
                .state(
                    format!("{}{}", if t.playing { "" } else { "Ⅱ · " }, t.artist)
                        .chars()
                        .take(120)
                        .collect::<String>(),
                );
            if !t.art.is_empty() {
                rpc = rpc.assets(
                    Assets::new()
                        .large_image(&t.art)
                        .large_text(t.album.chars().take(120).collect::<String>()),
                );
            }
            if t.playing && t.duration > 0.0 {
                let start = SystemTime::now()
                    .duration_since(UNIX_EPOCH)
                    .unwrap_or_default()
                    .as_secs() as i64
                    - t.position as i64;
                rpc = rpc.timestamps(
                    Timestamps::new()
                        .start(start)
                        .end(start + t.duration as i64),
                );
            }
            if let Some((_, c)) = &mut session {
                if c.set_activity(rpc).is_err() {
                    session = None;
                    let _ = a.emit_to("main", "status", "discord");
                }
            }
        }
    });
    tx
}
