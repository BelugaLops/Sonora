export interface Config {
  language: "pt" | "en"
  theme: "dark" | "light" | "system"
  accent: string
  close: "ask" | "tray" | "exit"
  startup: boolean
  notify: boolean
  restore: boolean
  motion: boolean
  glass: boolean
  spectrum: boolean
  smoothSpectrum: boolean
  mica: boolean
  opacity: number
  top: boolean
  volume: number
  eco: boolean
  gpu: boolean
  idle: boolean
  interval: number
  tray: boolean
  smtc: boolean
  discord: boolean
  client: string
  keys: boolean
  bindings: string[]
}
export interface Track {
  title: string
  artist: string
  album: string
  art: string
  fallback?: string
  playing: boolean
  ad: boolean
  position: number
  duration: number
  volume: number
}
export interface Snapshot {
  config: Config
  track: Track
  warning: boolean
}
export type Text = (pt: string, en: string) => string
