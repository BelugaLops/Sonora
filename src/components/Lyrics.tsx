import { createContext, useContext, useEffect, useState, useRef } from "react"
import { listen } from "@tauri-apps/api/event"
import { Mic, FileMusic, ChevronUp, ChevronDown } from "lucide-react"
import { send } from "../services"
import { parseLyrics, current, type Verse } from "../services/lyrics"
import type { Text, Track } from "../types"
import "../styles/lyrics.css"
export const Sing = createContext({ open: false, toggle: () => {} })
export function MicButton({ tr }: { tr: Text }) {
  const { open, toggle } = useContext(Sing)
  const title = tr("Letras", "Lyrics")
  return (
    <button
      className="mic"
      aria-label={title}
      aria-pressed={open}
      title={title}
      onClick={toggle}
    >
      <Mic />
    </button>
  )
}
export function Lyrics({ t, tr }: { t: Track; tr: Text }) {
  const [lines, set] = useState<Verse[]>([]),
    [loading, wait] = useState(true),
    [local, file] = useState(false)
  const [idx, move] = useState(-1),
    [word, mark] = useState(-1)
  const picker = useRef<HTMLInputElement>(null)
  const timed = Number.isFinite(lines[0]?.at)
  useEffect(() => {
    if (local || t.ad) return
    let live = true
    const off = listen<string>("lyrics", (e) => {
      if (live) {
        set(parseLyrics(e.payload))
        wait(false)
        move(-1)
        mark(-1)
      }
    })
    off.then(() => {
      if (live) send("lyricsOn")
    })
    const timer = setTimeout(() => wait(false), 5600)
    return () => {
      live = false
      clearTimeout(timer)
      void off.then((f) => f())
    }
  }, [local, t.ad])
  useEffect(() => () => send("lyricsOff"), [])
  useEffect(() => {
    if (!timed) return
    let live = true,
      last = -2,
      prev = -2
    function sync(time: number) {
      if (!live) return
      const i = current(lines, time),
        w = current(lines[i]?.words || [], time)
      if (i !== last) {
        last = i
        move(i)
      }
      if (w !== prev) {
        prev = w
        mark(w)
      }
    }
    sync(t.position)
    const off = listen<number>("lyricTime", (e) => sync(e.payload))
    off.then(() => {
      if (live) send("lyricsClock")
    })
    return () => {
      live = false
      void off.then((f) => f())
    }
  }, [lines, timed])
  const center = Math.max(0, idx)
  const step = (n: number) =>
    move(Math.max(0, Math.min(lines.length - 1, center + n)))
  const first = Math.max(0, center - 2)
  return (
    <section
      className="lyrics"
      aria-label={tr("Letras", "Lyrics")}
      data-run={t.playing && timed}
    >
      <div
        className="verse-list"
        onWheel={(e) => {
          if (!timed && lines.length) step(Math.sign(e.deltaY))
        }}
      >
        {!lines.length ? (
          <span>
            {loading && !t.ad
              ? tr("Buscando letra…", "Looking for lyrics…")
              : tr("Letra indisponível", "Lyrics unavailable")}
          </span>
        ) : (
          lines.slice(first, center + 3).map((line, j) => {
            const i = first + j,
              active = timed && i === idx
            return (
              <div
                key={i}
                aria-current={active ? "true" : undefined}
                dir="auto"
                className={"verse" + (active ? " current" : "")}
                style={{
                  transform:
                    "translateY(" +
                    ((i - center) * 100 - 50) +
                    "%) scale(" +
                    (active ? 1 : 0.92) +
                    ")",
                  opacity: active
                    ? 1
                    : !timed
                      ? 0.85
                      : Math.abs(i - center) > 1
                        ? 0.24
                        : 0.52,
                }}
              >
                <div>
                  {active && line.words.length
                    ? line.words.map((w, k) => (
                        <span key={k} className={k <= word ? "lit" : "pending"}>
                          {w.text}
                        </span>
                      ))
                    : line.text}
                </div>
              </div>
            )
          })
        )}
      </div>
      <div className="lyric-tools">
        {!timed && !!lines.length && (
          <button
            aria-label={tr("Anterior", "Previous")}
            onClick={() => step(-1)}
          >
            <ChevronUp />
          </button>
        )}
        <span>
          {local ? "LRC" : "YouTube Music"}
          {lines.length && !timed
            ? tr(" · Sem sincronização", " · Untimed")
            : ""}
        </span>
        {!timed && !!lines.length && (
          <button aria-label={tr("Seguinte", "Next")} onClick={() => step(1)}>
            <ChevronDown />
          </button>
        )}
        {!t.ad && (
          <button
            onClick={() => picker.current?.click()}
            title={tr("Abrir letra local", "Open local lyrics")}
          >
            <FileMusic /> LRC
          </button>
        )}
        <input
          hidden
          type="file"
          accept=".lrc,.txt"
          ref={picker}
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ""
            if (!f) return
            const data = f.size <= 200000 ? await f.text().catch(() => "") : ""
            file(true)
            wait(false)
            move(-1)
            mark(-1)
            set(parseLyrics(data))
          }}
        />
      </div>
    </section>
  )
}
