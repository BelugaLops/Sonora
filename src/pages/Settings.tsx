import { useState, useEffect, type ReactNode } from "react"
import {
  SlidersHorizontal,
  Palette,
  AudioLines,
  Gauge,
  Blocks,
  Shield,
  ChevronRight,
  ArrowUpRight,
  Check,
} from "lucide-react"
import {
  readDisplay,
  saveDisplay,
  layouts,
  orientations,
} from "../services/display"
import { apply, call, send } from "../services"
import { shortcut } from "../services/format"
import type { Config, Text } from "../types"
export function Settings({
  config,
  tr,
  exit,
  problem,
}: {
  config: Config
  tr: Text
  exit: () => void
  problem: (s: string) => void
}) {
  const [c, set] = useState(config),
    [tab, select] = useState(0),
    [busy, wait] = useState(false),
    [confirm, ask] = useState(false)
  const [display, setDisplay] = useState(readDisplay)
  const [monitors, setMonitors] = useState<string[][]>([])
  useEffect(() => {
    if (tab === 1)
      call<string[][]>("displays")
        .then(setMonitors)
        .catch(() => problem("window"))
  }, [tab])
  function put<K extends keyof Config>(k: K, v: Config[K]) {
    set((o) => ({
      ...o,
      [k]: v,
      ...(k === "tray" && !v && o.close === "tray"
        ? { close: "ask" as const }
        : {}),
    }))
  }
  useEffect(() => {
    apply(c)
    return () => apply(config)
  }, [c, config])
  const row = (title: string, control: ReactNode, desc?: string) => (
    <div className="row" key={title}>
      <div className="grow">
        <b>{title}</b>
        {desc && <small>{desc}</small>}
      </div>
      {control}
    </div>
  )
  const toggle = (key: keyof Config, title: string, desc?: string) =>
    row(
      title,
      <button
        className="switch"
        role="switch"
        aria-checked={!!c[key]}
        aria-label={title}
        onClick={() => put(key, !c[key])}
      >
        <i />
      </button>,
      desc,
    )
  const choose = (
    key: keyof Config,
    title: string,
    options: string[][],
    desc?: string,
  ) =>
    row(
      title,
      <select
        aria-label={title}
        value={String(c[key])}
        onChange={(e) =>
          put(key, key === "interval" ? Number(e.target.value) : e.target.value)
        }
      >
        {options.map(([v, label]) => (
          <option key={v} value={v}>
            {label}
          </option>
        ))}
      </select>,
      desc,
    )
  const slider = (key: "opacity" | "volume", title: string) =>
    row(
      title,
      <label className="slide">
        <input
          aria-label={title}
          type="range"
          min={key === "volume" ? 0 : 50}
          max="100"
          value={c[key]}
          onChange={(e) => put(key, +e.target.value)}
        />
        {c[key]}%
      </label>,
    )
  const titles = [
    tr("Geral", "General"),
    tr("Aparência", "Appearance"),
    tr("Reprodução", "Playback"),
    tr("Desempenho", "Performance"),
    tr("Integrações", "Integrations"),
    tr("Privacidade", "Privacy"),
  ]
  const icons = [SlidersHorizontal, Palette, AudioLines, Gauge, Blocks, Shield]
  const restart = tr("Aplicado ao reiniciar.", "Applies on restart.")
  const save = async () => {
    wait(true)
    try {
      await call("save", c)
      saveDisplay(display)
      exit()
    } catch (e) {
      problem(String(e))
    } finally {
      wait(false)
    }
  }
  return (
    <main className="settings">
      <nav>
        <h2>{tr("Configurações", "Settings")}</h2>
        {titles.map((title, i) => {
          const Glyph = icons[i]
          return (
            <button
              className={i === tab ? "selected" : ""}
              key={i}
              onClick={() => {
                select(i)
                ask(false)
              }}
            >
              <Glyph />
              {title}
              {i === tab && <ChevronRight />}
            </button>
          )
        })}
        <div className="grow" />
        <span>Sonora &nbsp; • &nbsp; 0.1.0-beta</span>
        <small>{tr("Cliente não oficial", "Unofficial client")}</small>
      </nav>
      <section>
        <article key={tab}>
          <h1>{titles[tab]}</h1>
          {tab === 0 && (
            <>
              {choose(
                "language",
                tr("Idioma do Sonora", "Sonora language"),
                [
                  ["pt", "Português (Brasil)"],
                  ["en", "English"],
                ],
                tr(
                  "O site usa o idioma da sua conta.",
                  "The website uses your account language.",
                ),
              )}
              {toggle(
                "startup",
                tr("Iniciar com o Windows", "Launch at startup"),
              )}
              {choose("close", tr("Ao fechar a janela", "When closing"), [
                ["ask", tr("Perguntar", "Ask")],
                ...(c.tray
                  ? [["tray", tr("Ir para a bandeja", "Minimize to tray")]]
                  : []),
                ["exit", tr("Encerrar", "Quit")],
              ])}
              {toggle(
                "restore",
                tr("Restaurar posição e tamanho", "Restore position and size"),
              )}
              {toggle(
                "notify",
                tr("Notificar mudança de faixa", "Song notifications"),
                tr(
                  "Mostra título e artista nas notificações do Windows.",
                  "Shows title and artist in Windows notifications.",
                ),
              )}
            </>
          )}
          {tab === 1 && (
            <>
              {(["orientation", "layout", "monitor"] as const).map((key) => {
                const title =
                  key === "orientation"
                    ? tr("Orientação", "Orientation")
                    : key === "layout"
                      ? "Sonora Portrait Mode"
                      : tr("Monitor imersivo", "Immersive display")
                const items =
                  key === "orientation"
                    ? orientations(tr)
                    : key === "layout"
                      ? layouts(tr)
                      : [
                          ["", tr("Monitor atual", "Current display")],
                          ...monitors,
                        ]
                return row(
                  title,
                  <select
                    aria-label={title}
                    value={display[key]}
                    onChange={(e) =>
                      setDisplay({ ...display, [key]: e.target.value })
                    }
                  >
                    {items.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>,
                )
              })}
              {choose(
                "theme",
                tr("Tema dos painéis", "Panel theme"),
                [
                  ["dark", tr("Escuro", "Dark")],
                  ["light", tr("Claro", "Light")],
                  ["system", tr("Sistema", "System")],
                ],
                tr(
                  "O YouTube Music mantém o visual original.",
                  "YouTube Music keeps its own style.",
                ),
              )}
              {row(
                tr("Cor de destaque", "Accent color"),
                <div className="colors">
                  {["#ff7869", "#bda6ff", "#7bcbff", "#80dfbd", "#ffc462"].map(
                    (x) => (
                      <button
                        key={x}
                        style={{ background: x }}
                        aria-label={x}
                        onClick={() => put("accent", x)}
                      >
                        {x === c.accent && <Check />}
                      </button>
                    ),
                  )}
                  <input
                    type="color"
                    aria-label={tr("Personalizar", "Customize")}
                    value={c.accent}
                    onChange={(e) => put("accent", e.target.value)}
                  />
                </div>,
              )}
              {toggle(
                "glass",
                tr("Efeitos Liquid Glass", "Liquid Glass effects"),
                tr(
                  "Vidro, cores da capa e barra de reprodução flutuante.",
                  "Glass, cover colors and floating player.",
                ),
              )}
              {toggle(
                "spectrum",
                tr("Espectro de áudio", "Audio spectrum"),
                tr(
                  "Com Liquid Glass, exibe as frequências permitidas pelo player, inclusive no modo econômico. Sem sinal, as barras ficam em repouso.",
                  "With Liquid Glass, shows frequencies available from the player, even in power saver. Bars rest without a signal.",
                ),
              )}
              {toggle("motion", tr("Animações suaves", "Smooth animations"))}
              {toggle(
                "mica",
                tr("Efeito Mica", "Mica effect"),
                tr(
                  "Depende da transparência do Windows 11.",
                  "Requires Windows 11 transparency.",
                ),
              )}
              {slider(
                "opacity",
                tr("Opacidade do mini player", "Mini player opacity"),
              )}
            </>
          )}
          {tab === 2 && (
            <>
              {slider("volume", tr("Volume inicial", "Initial volume"))}
              {toggle(
                "top",
                tr(
                  "Manter mini player no topo",
                  "Always keep mini player on top",
                ),
              )}
              {toggle(
                "keys",
                tr("Atalhos globais", "Global shortcuts"),
                tr(
                  "Clique no atalho e pressione Ctrl ou Alt com outra tecla.",
                  "Click a shortcut and press Ctrl or Alt with another key.",
                ),
              )}
              {c.keys &&
                c.bindings.map((v, i) =>
                  row(
                    [
                      tr("Anterior", "Previous"),
                      tr("Reproduzir / pausar", "Play / pause"),
                      tr("Próxima", "Next"),
                    ][i],
                    <input
                      className="key"
                      aria-label={"Atalho " + i}
                      readOnly
                      value={v}
                      onFocus={(e) => e.target.select()}
                      onKeyDown={(e) => {
                        if (e.key === "Tab") return
                        e.preventDefault()
                        const key = shortcut(
                          e.key,
                          e.ctrlKey,
                          e.altKey,
                          e.shiftKey,
                        )
                        if (key)
                          put(
                            "bindings",
                            c.bindings.map((x, n) => (n === i ? key : x)),
                          )
                      }}
                    />,
                  ),
                )}
              <p>
                {tr(
                  "As teclas de mídia do teclado usam os controles do Windows em Integrações.",
                  "Hardware media keys use Windows controls under Integrations.",
                )}
              </p>
            </>
          )}
          {tab === 3 && (
            <>
              {toggle(
                "eco",
                tr("Modo econômico", "Power saver"),
                tr(
                  "Reduz as transições e a frequência de consulta dos dados da faixa. O contador avança a cada segundo.",
                  "Reduces transitions and track metadata refreshes. The clock still updates every second.",
                ),
              )}
              {toggle(
                "gpu",
                tr("Aceleração de hardware", "Hardware acceleration"),
                restart,
              )}
              {toggle(
                "idle",
                tr(
                  "Suspender progresso em pausa",
                  "Suspend updates when paused",
                ),
              )}
              {choose(
                "interval",
                tr("Atualização dos dados da faixa", "Track metadata refresh"),
                [
                  ["500", "0.5 s"],
                  ["1000", "1 s"],
                  ["2000", "2 s"],
                  ["5000", "5 s"],
                ],
              )}
            </>
          )}
          {tab === 4 && (
            <>
              {toggle(
                "smtc",
                tr("Controles de mídia do Windows", "Windows media controls"),
                "System Media Transport Controls",
              )}
              {toggle("tray", tr("Ícone na bandeja", "Tray icon"))}
              {toggle(
                "discord",
                "Discord Rich Presence",
                tr(
                  "Compartilha faixa, artista, álbum, capa e progresso com o Discord instalado.",
                  "Shares track, artist, album, art and progress with the Discord desktop app.",
                ),
              )}
              {c.discord &&
                row(
                  tr("ID do aplicativo", "Application ID"),
                  <input
                    className="key"
                    placeholder="Application ID"
                    aria-label="Application ID"
                    value={c.client}
                    onChange={(e) =>
                      put(
                        "client",
                        e.target.value.replace(/\D/g, "").slice(0, 20),
                      )
                    }
                  />,
                  tr(
                    "Use o ID público do seu app no Discord Developer Portal. Nunca cole um token.",
                    "Use your public application ID from the Discord Developer Portal. Never paste a token.",
                  ),
                )}
            </>
          )}
          {tab === 5 && (
            <>
              <p>
                {tr(
                  "O Google pode recusar o login no WebView2. Use o menu de perfil do site para entrar ou sair. O navegador externo mantém uma sessão separada.",
                  "Google may refuse sign-in in WebView2. Use the website profile menu to sign in or out. Your browser session stays separate.",
                )}
              </p>
              {row(
                tr("YouTube Music no navegador", "YouTube Music in browser"),
                <button onClick={() => send("browser")}>
                  {tr("Abrir", "Open")}
                  <ArrowUpRight />
                </button>,
              )}
              {row(
                tr("Cache do site", "Site cache"),
                <button onClick={() => send("cache")}>
                  {tr("Limpar cache", "Clear cache")}
                </button>,
              )}
              {row(
                tr("Dados locais do site", "Local website data"),
                <button className="danger" onClick={() => ask(true)}>
                  {tr("Apagar dados", "Erase data")}
                </button>,
                tr(
                  "Remove cookies, cache e a sessão deste app.",
                  "Removes cookies, cache and sign-in from this app.",
                ),
              )}
              {confirm && (
                <div className="confirm">
                  {tr(
                    "Sair da conta neste app e apagar os dados do site?",
                    "Sign out here and erase website data?",
                  )}
                  <button onClick={() => ask(false)}>
                    {tr("Cancelar", "Cancel")}
                  </button>
                  <button
                    className="danger"
                    onClick={() => {
                      ask(false)
                      send("clear")
                    }}
                  >
                    {tr("Confirmar", "Confirm")}
                  </button>
                </div>
              )}
              <p>
                {tr(
                  "O Sonora não coleta telemetria. Os serviços externos têm políticas próprias.",
                  "Sonora collects no telemetry. External services have their own policies.",
                )}
              </p>
            </>
          )}
        </article>
      </section>
      <footer>
        <button onClick={exit}>{tr("Cancelar", "Cancel")}</button>
        <button className="primary" onClick={save} disabled={busy}>
          <Check />
          {tr("Salvar alterações", "Save changes")}
        </button>
      </footer>
    </main>
  )
}
