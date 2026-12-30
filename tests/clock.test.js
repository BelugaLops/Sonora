import { readFileSync } from "node:fs"
import { runInNewContext } from "node:vm"
import { expect, it } from "vitest"
import { clock } from "../src/services/format"

it("conta cada segundo no modo econômico, para na pausa e segue a busca", () => {
  const events = {},
    received = []
  let now = 0,
    reads = 0
  const audio = { paused: false, currentTime: 12.01, volume: 0.5, duration: 90 }
  const window = {
    ipc: { postMessage: (raw) => received.push(JSON.parse(raw)) },
  }
  const source = readFileSync("src-tauri/src/media/bridge.js", "utf8")
  runInNewContext(source, {
    window,
    top: window,
    location: { origin: "https://music.youtube.com" },
    navigator: {},
    performance: { now: () => now },
    addEventListener() {},
    document: {
      addEventListener: (name, fn) => (events[name] = fn),
      querySelector: (q) => {
        if (q.startsWith("video")) return audio
        if (q === "ytmusic-player-bar") reads++
        return null
      },
    },
    __SONORA_COLOR__: null,
    artworkSources: () => [],
    __SONORA_SPECTRUM__: null,
    __SONORA_LYRICS__: null,
    __GLASS__: false,
    __SPECTRUM__: false,
    __FFT_MS__: 34,
    __MOTION__: false,
    __IDLE__: true,
    __DELAY__: 5000,
    __VOLUME__: null,
    spectrumMonitor: () => ({ update() {} }),
    lyricControls: () => ({ pace() {}, install() {} }),
  })
  const fire = (type) => events[type]({ type, target: audio })
  fire("playing")
  for (let n = 0; n < 26; n++) {
    now += 250
    audio.currentTime += 0.25
    fire("timeupdate")
  }
  expect(received.map((t) => clock(t.position))).toEqual([
    "0:12",
    "0:13",
    "0:14",
    "0:15",
    "0:16",
    "0:17",
    "0:18",
  ])
  expect(reads).toBe(2)
  audio.paused = true
  fire("pause")
  const count = received.length
  now += 9000
  fire("timeupdate")
  expect(received.length).toBe(count)
  for (const target of [72, 3]) {
    audio.currentTime = target
    fire("seeked")
    expect(received.at(-1).position).toBe(target)
  }
  audio.paused = false
  fire("playing")
  audio.currentTime = 4
  now += 1000
  fire("timeupdate")
  expect(received.at(-1).position).toBe(4)
})
