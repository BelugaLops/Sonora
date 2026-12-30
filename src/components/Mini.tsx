import {
  Pin,
  Expand,
  X,
  Pause,
  Play,
  Rewind,
  FastForward,
  Volume2,
  AudioLines,
} from "lucide-react"
import { Icon, Range } from "./Controls"
import { Ambient } from "./Ambient"
import { Capsule } from "./Capsule"
import { useState } from "react"
import { drag, send, mini } from "../services"
import { clock } from "../services/format"
import type { Track, Config, Text } from "../types"
export function Mini({ t, c, tr }: { t: Track; c: Config; tr: Text }) {
  return (
    <main className="mini">
      {c.glass && <Ambient art={t.art} fallback={t.fallback} />}
      <div className="minihead">
        <span className="brand grow" onMouseDown={drag}>
          <AudioLines />
          Sonora
        </span>
        <Icon
          name={tr("Fixar no topo", "Always on top")}
          active={c.top}
          click={() => send("pin")}
        >
          <Pin />
        </Icon>
        <Icon
          name={tr("Abrir Sonora", "Show Sonora")}
          click={() => send("restore")}
        >
          <Expand />
        </Icon>
        <Icon name={tr("Fechar", "Close")} click={() => send("close")}>
          <X />
        </Icon>
      </div>
      <div className="summary" onMouseDown={drag}>
        <div className="art">
          <AudioLines />
          {t.art && (
            <img
              key={t.art}
              referrerPolicy="no-referrer"
              src={t.art}
              onError={(e) => (e.currentTarget.hidden = true)}
            />
          )}
        </div>
        <div className="grow">
          <strong>{t.title || tr("Nada tocando", "Nothing playing")}</strong>
          <small>
            {t.artist ||
              tr(
                "Escolha uma faixa no YouTube Music",
                "Choose a track in YouTube Music",
              )}
          </small>
        </div>
      </div>
      <Playback t={t} tr={tr} glass={c.glass && !!t.title} />
    </main>
  )
}
export function Playback({
  t,
  tr,
  glass,
}: {
  t: Track
  tr: Text
  glass: boolean
}) {
  const [open, expand] = useState(!!mini)
  const remaining = t.duration
    ? "−" + clock(Math.max(0, t.duration - t.position))
    : "–:––"
  return (
    <>
      {glass ? (
        <Capsule
          t={t}
          tr={tr}
          open={open}
          action={() => expand(!open)}
          label={
            !mini
              ? tr("Volume e tempo restante", "Volume and time remaining")
              : open
                ? tr("Recolher controles", "Collapse controls")
                : tr("Mais controles", "More controls")
          }
        />
      ) : (
        <div className="progress">
          <span>{clock(t.position)}</span>
          <Range
            name={tr("Posição", "Position")}
            max={t.duration}
            value={t.position}
            disabled={!t.duration || t.ad}
            onChange={(x) => send("seek", x)}
          />
          <span>{remaining}</span>
        </div>
      )}
      {(!glass || open) && (
        <div className="transport">
          {(!glass || mini) && (
            <Icon
              name={tr("Anterior", "Previous")}
              disabled={t.ad}
              click={() => send("prev")}
            >
              <Rewind />
            </Icon>
          )}
          {!glass && (
            <button
              className="play"
              aria-label={
                t.playing ? tr("Pausar", "Pause") : tr("Reproduzir", "Play")
              }
              onClick={() => send("toggle")}
            >
              {t.playing ? <Pause /> : <Play />}
            </button>
          )}
          {(!glass || mini) && (
            <Icon
              name={tr("Próxima", "Next")}
              disabled={t.ad}
              click={() => send("next")}
            >
              <FastForward />
            </Icon>
          )}
          {glass && <span className="remaining">{remaining}</span>}
          <div className="grow" />
          <Volume2 />
          <Range
            name="Volume"
            max={1}
            value={t.volume}
            onChange={(x) => send("volume", x)}
          />
        </div>
      )}
    </>
  )
}
