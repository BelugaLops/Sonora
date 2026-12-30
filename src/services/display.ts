import type { Text } from "../types"
export const layouts = (tr: Text) => [
  ["album", tr("Álbum", "Album")],
  ["lyrics", tr("Letras", "Lyrics")],
  ["cinematic", tr("Cinemático", "Cinematic")],
  ["spectrum", tr("Espectro", "Spectrum")],
]
export const orientations = (tr: Text) => [
  ["auto", tr("Automática", "Auto")],
  ["horizontal", tr("Horizontal", "Landscape")],
  ["vertical", tr("Vertical", "Portrait")],
]
export type Display = { orientation: string; layout: string; monitor: string }
export function readDisplay(): Display {
  const defaults = { orientation: "auto", layout: "album", monitor: "" }
  try {
    const s = JSON.parse(localStorage.getItem("sonora.display") || "{}")
    return {
      orientation: ["auto", "vertical", "horizontal"].includes(s.orientation)
        ? s.orientation
        : "auto",
      layout: ["album", "lyrics", "cinematic", "spectrum"].includes(s.layout)
        ? s.layout
        : "album",
      monitor: typeof s.monitor === "string" ? s.monitor : "",
    }
  } catch {
    return defaults
  }
}
export function saveDisplay(s: Display) {
  localStorage.setItem("sonora.display", JSON.stringify(s))
}
export function vertical(mode: string, w: number, h: number) {
  return mode === "vertical" || (mode === "auto" && h > w)
}
