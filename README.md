# Sonora

**An independent YouTube Music desktop player for Windows x64.** Sonora pairs the official web player with a compact set of desktop controls built with Rust, Tauri 2, React and TypeScript.

![Immersive player with original sunset landscape](docs/screenshots/cinema.png)

## Features

- Switch between the library, immersive playback and a pinnable mini player.
- Seek on the spectrum, adjust volume and control playback with Windows media keys.
- Follow timed lyrics when available or open an authorized local LRC file. The microphone icon toggles lyrics without microphone access.
- Match glass controls to album colors. Small covers stay within their native resolution.
- Reduce motion and analysis frequency in economy mode. The spectrum uses permitted playback audio and rests when unavailable.

![Compact desktop player](docs/screenshots/mini.png)

Screenshots use the actual UI components with fictional track metadata and built-in artwork.

## Sonora Portrait Mode

Open **Settings → Appearance** to choose an orientation, a default layout and a connected display. Save your changes and enter fullscreen. The orientation button cycles through automatic, landscape and portrait. The adjacent menu switches layouts. Preferences stay on your device. If a selected display is missing, Sonora uses the current display.

| Layout | Playback view |
| --- | --- |
| Album | Framed artwork, metadata and floating controls |
| Lyrics | Large synchronized lines when the service or an LRC file supplies timings |
| Cinematic | Edge-to-edge artwork when resolution permits. Controls hide after four seconds of playback. Move the pointer to show them. |
| Spectrum | An expanded frequency display using the same player and audio analyzer. Enable Liquid Glass and Audio Spectrum in Appearance. |

<img src="docs/screenshots/portrait.png" width="270" alt="Portrait Spectrum layout with playback paused">

Analysis is capped at 30 updates per second, or 20 in economy mode. No microphone or second playback session is required.

## Install the Windows beta

1. Use Windows 10 or 11 x64 with [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) and an internet connection.
2. Open **Releases**, select **v0.1.0-beta** and download the Windows ZIP and SHA256SUMS.txt.
3. Compare the output of the command below with the published hash. Extract the ZIP, exit any previous instance from the tray and launch Sonora.exe. The beta is unsigned.
4. Sign in through the official player if desired. Use the fullscreen icon for immersive mode and Esc to return.

```powershell
Get-FileHash .\Sonora-v0.1.0-beta-windows-x64.zip -Algorithm SHA256
```

## Build from source

Install Node.js 24, pnpm 11, stable Rust for MSVC, Visual Studio C++ Build Tools with Windows SDK and WebView2. Run in PowerShell from the repository root.

```powershell
pnpm install --frozen-lockfile
pnpm test
pnpm build
cargo test --locked --manifest-path src-tauri/Cargo.toml --lib
cargo build --locked --manifest-path src-tauri/Cargo.toml --release --features custom-protocol
```

Run `src-tauri/target/release/sonora.exe` or use `pnpm tauri dev` for development. Use `pnpm release` to build an NSIS installer. Keep the local smoke test feature disabled for distribution.

## Privacy and limitations

WebView2 stores the service profile locally. Never upload profile folders, cookies or personal settings in issues. Discord presence is optional and can expose the current track. Authentication, catalog access, lyrics and audio analysis depend on service policies and browser support. Website changes may affect controls.

Sonora is unaffiliated with Google or YouTube. It provides no media downloads or subscription bypass.

## License

[MIT](LICENSE) for project code. See [dependencies and assets](THIRD_PARTY.md) and [third-party notices](NOTICES.txt).
