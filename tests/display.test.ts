import { expect, it, vi } from "vitest"
import { vertical, readDisplay, saveDisplay } from "../src/services/display"
it("adapts to rotation and manual overrides", () => {
  for (const [w, h] of [
    [1920, 1080],
    [1080, 1920],
    [720, 1280],
    [1440, 2560],
    [720, 1440],
  ]) {
    expect(vertical("auto", w, h)).toBe(h > w)
    expect(vertical("vertical", w, h)).toBe(true)
    expect(vertical("horizontal", w, h)).toBe(false)
  }
})
it("recovers invalid preferences and remembers each layout", () => {
  let raw = "bad"
  vi.stubGlobal("localStorage", {
    getItem: () => raw,
    setItem: (_: string, v: string) => {
      raw = v
    },
  })
  try {
    expect(readDisplay().orientation).toBe("auto")
    for (const layout of ["album", "lyrics", "cinematic", "spectrum"]) {
      const config = { layout, monitor: "DISPLAY2", orientation: "vertical" }
      saveDisplay(config)
      expect(readDisplay()).toEqual(config)
    }
  } finally {
    vi.unstubAllGlobals()
  }
})
