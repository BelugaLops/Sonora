import { invoke } from "@tauri-apps/api/core"
import { getCurrentWindow } from "@tauri-apps/api/window"
import type { Config } from "../types"
export const mini = getCurrentWindow().label === "mini"
export const call = <T = void>(cmd: string, data?: unknown) =>
  invoke<T>("desktop", { cmd, data })
export const send = (cmd: string, data?: unknown) => {
  call(cmd, data).catch((error) =>
    window.dispatchEvent(new CustomEvent("problem", { detail: String(error) })),
  )
}
export const drag = () =>
  getCurrentWindow()
    .startDragging()
    .catch(() => {})
export function apply(c: Config) {
  const html = document.documentElement
  html.style.setProperty("--accent", c.accent)
  html.dataset.theme = c.theme
  html.dataset.glass = String(c.glass)
  html.dataset.spectrum = String(c.glass && c.spectrum)
  html.dataset.motion = String(c.glass && c.motion && !c.eco)
  html.dataset.mica = String(c.mica && !mini)
  html.lang = c.language === "en" ? "en" : "pt-BR"
}
