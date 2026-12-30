import {
  ArrowUp,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
} from "lucide-react"
import { useEffect, useRef } from "react"
import { listen } from "@tauri-apps/api/event"
import { Range } from "./Controls"
import { MicButton } from "./Lyrics"
import { mini } from "../services"
import { send } from "../services"
import { clock } from "../services/format"
import type { Track, Text } from "../types"

export function wavePath(levels: Float32Array) {
  let path = ""
  for (let i = 0; i < 30; i++) {
    const h = 0.5 + Math.round((levels[i] * 95) / 255) / 10
    path +=
      "M" + (i * 6 + 3) + " " + (12 - h).toFixed(1) + "V" + (12 + h).toFixed(1)
  }
  return path
}
const rest = wavePath(new Float32Array(30))

export function Capsule({
  t,
  tr,
  action,
  label,
  open,
}: {
  t: Track
  tr: Text
  action: () => void
  label: string
  open?: boolean
}) {
  const wave = tr(
    "Espectro de áudio • graves a agudos",
    "Audio spectrum • bass to treble",
  )
  const path = useRef<SVGPathElement>(null)
  const expandedPlayer = !mini && open !== undefined
  const heights = useRef(new Float32Array(30))
  useEffect(() => {
    const root = path.current
    if (!root) return
    let visible = false
    const report = () =>
      send(
        "meter",
        visible && !document.hidden && !root.closest('[data-idle="true"]'),
      )
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      report()
    })
    observer.observe(root)
    const idle = new MutationObserver(report)
    const cinema = root.closest(".cinema")
    if (cinema)
      idle.observe(cinema, { attributes: true, attributeFilter: ["data-idle"] })
    document.addEventListener("visibilitychange", report)
    return () => {
      observer.disconnect()
      idle.disconnect()
      document.removeEventListener("visibilitychange", report)
      send("meter", false)
    }
  }, [])
  useEffect(() => {
    const root = path.current
    if (!root) return
    let timer = 0,
      disposed = false
    const draw = (data?: number[]) => {
      const levels = heights.current
      let changed = false,
        moving = false
      for (let i = 0; i < 30; i++) {
        const target = data?.[i] ?? 0
        const old = levels[i]
        const delta = target - old
        // Fast attack, slower release. Settle completely when the signal ends.
        levels[i] =
          Math.abs(delta) < 2 ? target : old + delta * (delta > 0 ? 0.8 : 0.35)
        if (Math.round(old) !== Math.round(levels[i])) changed = true
        if (levels[i] > 0) moving = true
      }
      if (changed) root.setAttribute("d", wavePath(levels))
      clearTimeout(timer)
      if (moving) timer = window.setTimeout(() => draw(), data ? 140 : 34)
    }
    if (!t.playing) draw()
    const off = t.playing
      ? listen<number[]>("spectrum", ({ payload }) => {
          if (
            !disposed &&
            !document.hidden &&
            !root.closest('[data-idle="true"]') &&
            document.documentElement.dataset.spectrum === "true"
          )
            draw(payload)
        })
      : null
    return () => {
      disposed = true
      clearTimeout(timer)
      void off?.then((fn) => fn())
    }
  }, [t.playing])
  const play = t.playing ? tr("Pausar", "Pause") : tr("Reproduzir", "Play")
  const position = t.duration
    ? Math.min(1, Math.max(0, t.position / t.duration))
    : 0
  return (
    <div
      className="capsule"
      data-playing={t.playing}
      onMouseDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {expandedPlayer && (
        <button
          className="jump"
          aria-label={tr("Anterior", "Previous")}
          disabled={t.ad}
          onClick={() => send("prev")}
        >
          <SkipBack />
        </button>
      )}
      <button
        className="orb"
        aria-label={play}
        title={play}
        onClick={() => send("toggle")}
      >
        {t.playing ? <Pause /> : <Play />}
      </button>
      {expandedPlayer && (
        <button
          className="jump"
          aria-label={tr("Próxima", "Next")}
          disabled={t.ad}
          onClick={() => send("next")}
        >
          <SkipForward />
        </button>
      )}
      <div className="wave" title={wave}>
        <svg
          viewBox="0 0 180 24"
          preserveAspectRatio="none"
          role="img"
          aria-label={wave}
        >
          <defs>
            <linearGradient
              id="elapsed"
              gradientUnits="userSpaceOnUse"
              x2="180"
            >
              <stop offset={position} stopColor="white" />
              <stop offset={position} stopColor="white" stopOpacity=".52" />
            </linearGradient>
          </defs>
          <path
            ref={path}
            d={rest}
            stroke="url(#elapsed)"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
        <Range
          name={tr("Posição", "Position")}
          max={t.duration}
          value={t.position}
          disabled={!t.duration || t.ad}
          onChange={(x) => send("seek", x)}
        />
      </div>
      <time title={clock(t.duration)}>{clock(t.position)}</time>
      {!mini && <MicButton tr={tr} />}
      <button
        className="more"
        title={label}
        aria-label={label}
        aria-expanded={open}
        onClick={action}
      >
        {expandedPlayer ? <Volume2 /> : <ArrowUp />}
      </button>
    </div>
  )
}
