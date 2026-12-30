import {
  useState,
  memo,
  useContext,
  useRef,
  useEffect,
  useCallback,
} from "react"
import { frameCover } from "../services/framing"
import { Eye, EyeOff } from "lucide-react"
import { Sing, Lyrics, MicButton } from "./Lyrics"
import { AudioLines, Minimize, PictureInPicture2, Music2 } from "lucide-react"
import { Icon } from "./Controls"
import { Playback } from "./Mini"
import { Ambient } from "./Ambient"
import { send } from "../services"
import type { Track, Text } from "../types"

const Horizon = memo(function Horizon() {
  return (
    <svg
      className="horizon"
      viewBox="0 0 1440 920"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="sky" cx=".48" cy=".37" r=".66">
          <stop stopColor="#fd7943" />
          <stop offset=".22" stopColor="#c13020" />
          <stop offset=".56" stopColor="#631417" />
          <stop offset="1" stopColor="#110a12" />
        </radialGradient>
        <linearGradient id="sun" x2="0" y2="1">
          <stop stopColor="#ffd5a0" />
          <stop offset="1" stopColor="#ea5027" />
        </linearGradient>
        <linearGradient id="ridge" x2="0" y2="1">
          <stop stopColor="#52101a" />
          <stop offset="1" stopColor="#130c12" />
        </linearGradient>
      </defs>
      <path fill="url(#sky)" d="M0 0h1440v920H0z" />
      <circle fill="url(#sun)" cx="720" cy="346" r="168" />
      <path
        fill="#9a2921"
        d="M0 251L183 280 369 384 458 368 480 377 500 368 550 390 588 391 650 420 691 435 758 413 821 414 876 376 899 373 935 340 955 348 1123 273 1440 268V920H0Z"
      />
      <path
        fill="#782021"
        d="M0 218L212 278 320 350 370 373 441 413 498 410 567 458 673 475 720 468 790 457 902 431 1007 370 1076 354 1153 291 1440 189V920H0Z"
      />
      <path
        fill="url(#ridge)"
        d="M0 268L174 305 226 287 300 352 335 363 444 444 479 451 543 477 583 508 698 535 836 497 851 480 927 461 998 426 1070 378 1102 371 1258 274 1320 309 1440 281V920H0Z"
      />
      <path
        fill="#240f19"
        d="M0 344L94 341 305 481 355 477 475 536 534 547 719 588 843 552 889 553 915 542 996 510 1073 456 1156 430 1230 378 1365 345 1440 309V920H0Z"
      />
      <path
        fill="#100d14"
        d="M0 406C320 480 379 568 650 652Q910 620 1054 527L1139 499 1321 399 1440 349V920H0Z"
      />
    </svg>
  )
})
export function Cinema({
  t,
  tr,
  glass,
  exit,
}: {
  t: Track
  tr: Text
  glass: boolean
  exit: () => void
}) {
  const [hide, setHide] = useState(
    () => localStorage.getItem("hideDeck") === "yes",
  )
  const [idle, setIdle] = useState(false)
  const [poster, show] = useState<HTMLImageElement>()
  const mount = useRef<HTMLDivElement>(null)
  const { open } = useContext(Sing)
  const receive = useCallback((img?: HTMLImageElement) => show(img), [])
  useEffect(() => {
    const node = mount.current
    if (!node || !poster) return
    poster.alt = ""
    poster.draggable = false
    node.replaceChildren(poster)
    function fit() {
      if (!node || !poster) return
      const { mode, width, height } = frameCover(
        poster.naturalWidth,
        poster.naturalHeight,
        innerWidth,
        innerHeight,
        devicePixelRatio,
      )
      node.dataset.fit = mode
      node.style.setProperty("--aw", width + "px")
      node.style.setProperty("--ah", height + "px")
      node.style.setProperty("--ratio", String(width / height))
    }
    fit()
    window.addEventListener("resize", fit)
    return () => {
      window.removeEventListener("resize", fit)
      node.replaceChildren()
    }
  }, [poster])
  useEffect(() => {
    setIdle(false)
    if (!hide || !t.playing || open) return
    let timer = 0
    function wake() {
      setIdle(false)
      clearTimeout(timer)
      timer = window.setTimeout(() => setIdle(true), 4000)
    }
    wake()
    const events = ["pointermove", "pointerdown", "keydown", "focusin"]
    events.forEach((e) => window.addEventListener(e, wake))
    return () => {
      clearTimeout(timer)
      events.forEach((e) => window.removeEventListener(e, wake))
    }
  }, [hide, t.playing, open, t.title])
  const autoLabel = hide
    ? tr("Manter controles visíveis", "Keep controls visible")
    : tr("Ocultar controles após 4 s", "Hide controls after 4 s")
  return (
    <main className={"cinema" + (open ? " singing" : "")} data-idle={idle}>
      <Ambient art={t.art} fallback={t.fallback} show={receive} />
      {!poster && <Horizon />}
      <div className="shade" />
      <div className="cinema-top">
        <span>
          <AudioLines />
          Sonora
        </span>
        <div>
          <Icon
            name={autoLabel}
            active={hide}
            click={() => {
              setHide(!hide)
              localStorage.setItem("hideDeck", hide ? "no" : "yes")
            }}
          >
            {hide ? <EyeOff /> : <Eye />}
          </Icon>
          <Icon name="Mini player" click={() => send("mini")}>
            <PictureInPicture2 />
          </Icon>
          <Icon
            name={tr("Sair da tela cheia (Esc)", "Exit full screen (Esc)")}
            click={exit}
          >
            <Minimize />
          </Icon>
        </div>
      </div>
      <div className="art-stage" aria-hidden="true">
        <div className="master" ref={mount} />
      </div>
      {open && (
        <Lyrics key={JSON.stringify([t.title, t.artist, t.ad])} t={t} tr={tr} />
      )}
      <div className="deck" key={t.title ? "track" : "empty"}>
        {t.title ? (
          <>
            <strong title={t.title}>{t.title}</strong>
            <small>
              {t.artist}
              {t.album && t.artist !== t.album ? " · " + t.album : ""}
            </small>
            <Playback t={t} tr={tr} glass={glass} />
            {!glass && <MicButton tr={tr} />}
          </>
        ) : (
          <>
            <strong>{tr("Nada tocando", "Nothing playing")}</strong>
            <button className="browse" onClick={exit}>
              <Music2 />
              {tr("Escolher uma faixa", "Choose a track")}
            </button>
          </>
        )}
      </div>
    </main>
  )
}
