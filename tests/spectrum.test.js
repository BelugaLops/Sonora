import { afterEach, expect, it, vi } from "vitest"
import {
  spectrumBands,
  spectrumMonitor,
} from "../src-tauri/src/media/spectrum.js"

for (const rate of [44100, 48000]) {
  it("separa graves, médios, agudos e silêncio a " + rate + " Hz", () => {
    const bands = spectrumBands(rate, 2048)
    const fft = new Float32Array(1024)
    for (const [f, lo, hi] of [
      [94, 0, 5],
      [1000, 12, 18],
      [8000, 24, 28],
    ]) {
      fft.fill(-Infinity)
      fft[Math.round((f * 2048) / rate)] = -36
      const levels = bands(fft, 1)
      const peak = levels.indexOf(Math.max(...levels))
      expect(peak).toBeGreaterThanOrEqual(lo)
      expect(peak).toBeLessThanOrEqual(hi)
      expect(levels.filter(Boolean)).toHaveLength(1)
    }
    expect(bands(fft.fill(-Infinity), 1)).toEqual(Array(30).fill(0))
  })
}
it("responde à intensidade, se adapta e respeita o volume", () => {
  const bands = spectrumBands(48000, 2048)
  const fft = new Float32Array(1024).fill(-Infinity)
  const peak = (vol) => Math.max(...bands(fft, vol))
  fft[4] = -22
  for (let i = 0; i < 30; i++) peak(1)
  const loud = peak(1)
  fft[4] = -52
  const quiet = peak(1)
  expect(quiet).toBeLessThan(loud)
  for (let i = 0; i < 120; i++) peak(1)
  const adapted = peak(1)
  expect(adapted).toBeGreaterThan(quiet)
  expect(peak(0.1)).toBeLessThan(adapted)
  expect(peak(0)).toBe(0)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
it("não tenta capturar mídia protegida, desativada ou em pausa e não insiste se o acesso é negado", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }))
  const emit = vi.fn()
  const { update } = spectrumMonitor(emit)
  const m = {
    currentSrc: "blob:local",
    volume: 1,
    readyState: 4,
    captureStream: vi.fn(() => {
      throw Error("SecurityError")
    }),
  }
  update({ ...m, mediaKeys: {} }, true)
  update({ ...m, paused: true }, true)
  update(m, false)
  expect(m.captureStream).not.toHaveBeenCalled()
  update(m, true)
  update(m, true)
  expect(m.captureStream).toHaveBeenCalledTimes(1)
  expect(emit).toHaveBeenCalledWith(null)
})
it("libera recursos ao pausar, sem abrir uma segunda saída", () => {
  vi.useFakeTimers()
  vi.stubGlobal("matchMedia", () => ({ matches: false }))
  vi.stubGlobal("MediaStream", class {})
  const close = vi.fn(async () => {}),
    stop = vi.fn(),
    disconnect = vi.fn()
  const analyser = {
    frequencyBinCount: 1024,
    getFloatFrequencyData(data) {
      data.fill(-Infinity)
      data[9] = -30
    },
  }
  const connect = vi.fn()
  vi.stubGlobal(
    "AudioContext",
    class {
      sampleRate = 48000
      state = "running"
      close = close
      createAnalyser() {
        return analyser
      }
      createMediaStreamSource() {
        return { connect, disconnect }
      }
    },
  )
  const tracks = () => [{ stop, readyState: "live" }]
  const m = {
    currentSrc: "blob:local",
    volume: 1,
    readyState: 4,
    captureStream: () => ({
      getTracks: tracks,
      getVideoTracks: () => [],
      getAudioTracks: tracks,
    }),
  }
  const emit = vi.fn()
  const { update } = spectrumMonitor(emit)
  update(m, true)
  vi.advanceTimersByTime(1000)
  expect(emit).toHaveBeenCalledTimes(29)
  expect(connect).toHaveBeenCalledWith(analyser)
  m.paused = true
  update(m, true)
  expect(vi.getTimerCount()).toBe(0)
  for (const fn of [stop, close, disconnect]) expect(fn).toHaveBeenCalledOnce()
  expect(emit).toHaveBeenLastCalledWith(null)
})
