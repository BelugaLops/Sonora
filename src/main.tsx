import { useEffect, useState, useRef } from "react"
import { createRoot } from "react-dom/client"
import { listen } from "@tauri-apps/api/event"
import {
  AudioLines,
  ArrowLeft,
  ArrowRight,
  RotateCw,
  Settings2,
  Home,
  Minus,
  Square,
  X,
  PictureInPicture2,
  ExternalLink,
  CloudOff,
  Maximize,
  CircleHelp,
  LoaderCircle,
} from "lucide-react"
import { Settings } from "./pages/Settings"
import { Mini } from "./components/Mini"
import { readDisplay } from "./services/display"
import { Cinema } from "./components/Cinema"
import { Icon } from "./components/Controls"
import { apply, call, drag, mini, send } from "./services"
import type { Config, Snapshot, Track, Text } from "./types"
import "./styles/app.css"
import "./styles/glass.css"
import "./styles/liquid.css"
import { Capsule } from "./components/Capsule"
import { Ambient } from "./components/Ambient"
import { Sing } from "./components/Lyrics"
import "./styles/sonora.css"

function App() {
  const [config, setConfig] = useState<Config>(),
    [track, setTrack] = useState<Track>()
  const [page, setPage] = useState("music"),
    [notice, warn] = useState(""),
    [state, status] = useState("loading")
  const [closing, close] = useState(false)
  const [cinema, setCinema] = useState(false)
  const [sing, setSing] = useState(false)
  async function immersive(value: boolean) {
    try {
      const display = readDisplay()
      await call("immersive", value ? display.monitor : false)
      setSing(value && display.layout === "lyrics")
      setCinema(value)
    } catch {
      message("window")
    }
  }
  useEffect(() => {
    if (!cinema && !sing) return
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (closing) close(false)
        else if (sing) setSing(false)
        else void immersive(false)
      }
      if (!closing && e.code === "Space" && e.target === document.body) {
        e.preventDefault()
        send("toggle")
      }
    }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  }, [cinema, closing, sing])
  const tr: Text = (pt, en) => (config?.language === "en" ? en : pt)
  const timeout = useRef(0),
    flash = useRef(0)
  function message(code: string) {
    warn(code)
    clearTimeout(flash.current)
    flash.current = window.setTimeout(() => warn(""), 6500)
  }
  function loading() {
    status("loading")
    clearTimeout(timeout.current)
    timeout.current = window.setTimeout(
      () => status((s) => (s === "loading" ? "slow" : s)),
      24000,
    )
  }
  function handle(code: string) {
    if (
      code === "account" ||
      code === "signin_error" ||
      code === "signin_denied"
    )
      setSing(false)
    if (code === "lyrics") {
      setSing(true)
      return
    }
    if (code === "close") close(true)
    else if (
      [
        "ready",
        "account",
        "signin_error",
        "signin_denied",
        "offline",
        "structure",
        "webview",
      ].includes(code)
    ) {
      clearTimeout(timeout.current)
      status(code)
      if (code === "signin_error" || code === "signin_denied") warn("")
    } else if (code === "online") {
      status("ready")
      message(code)
    } else message(code)
  }
  useEffect(() => {
    const problem = (e: Event) => handle((e as CustomEvent).detail)
    window.addEventListener("problem", problem)
    const configChange = (c: Config) => {
      apply(c)
      setConfig(c)
    }
    async function setup() {
      await Promise.all([
        listen<string>("status", (e) => handle(e.payload)),
        listen<Config>("config", (e) => configChange(e.payload)),
        listen<Track>("track", (e) => setTrack(e.payload)),
      ])
      const s = await call<Snapshot>("read")
      configChange(s.config)
      setTrack(s.track)
      if (s.warning) message("corrupt")
      if (!mini) {
        loading()
        await call("start")
      }
    }
    setup().catch((e) => {
      status(config ? "webview" : String(e) === "webview" ? "webview" : "ipc")
    })
  }, [])
  const fail = ["webview", "structure", "slow", "offline", "ipc"].includes(
    state,
  )
  const cover = closing || page !== "music" || fail || cinema || sing
  useEffect(() => {
    if (!mini && config) call(cover ? "hide" : "show").catch(() => {})
  }, [cover, config])
  const home = () => {
    setPage("music")
    loading()
    send("home")
  }
  const retry = () => {
    if (state === "ipc" || state === "webview") {
      location.reload()
      return
    }
    loading()
    send(state === "offline" ? "home" : "reload")
  }
  const messages: Record<string, string> = {
    ipc: tr(
      "Falha de comunicação. Reinicie o Sonora.",
      "Communication failed. Restart Sonora.",
    ),
    offline: tr(
      "Sem conexão. Verifique a rede.",
      "Offline. Check your connection.",
    ),
    slow: tr(
      "O site está demorando para responder.",
      "The site is taking longer to respond.",
    ),
    structure: tr(
      "Não foi possível reconhecer o player.",
      "Player not recognized.",
    ),
    webview: tr(
      "Não foi possível abrir o WebView2. Verifique a instalação.",
      "Could not start WebView2. Check your installation.",
    ),
    external: tr(
      "Link externo bloqueado. Use o navegador.",
      "External link blocked. Use your browser.",
    ),
    playback: tr(
      "Falha ao reproduzir. Tente pelo site.",
      "Playback failed. Try the site controls.",
    ),
    empty: tr("Selecione uma faixa no site.", "Choose a track on the website."),
    online: tr("Conexão restabelecida", "Back online"),
    unavailable: tr(
      "Controle indisponível. Use o site.",
      "Control unavailable. Use the site.",
    ),
    keys: tr(
      "Atalho ocupado ou inválido. Escolha outro.",
      "Shortcut unavailable. Choose a different one.",
    ),
    invalid: tr(
      "Confira os atalhos e o ID do Discord.",
      "Check shortcuts and Discord ID.",
    ),
    corrupt: tr(
      "Preferências ou atalhos recuperados. Revise os ajustes.",
      "Settings or shortcuts reset. Review preferences.",
    ),
    startup: tr(
      "Falha ao alterar a inicialização automática.",
      "Could not change auto-launch.",
    ),
    save: tr(
      "Não foi possível salvar. Verifique sua pasta local.",
      "Could not save. Check your local folder.",
    ),
    smtc: tr(
      "Controles do Windows indisponíveis.",
      "Windows controls unavailable.",
    ),
    discord: tr(
      "Discord indisponível. Confira o ID e o app.",
      "Discord unavailable. Check the ID and app.",
    ),
    cleared: tr("Limpeza concluída", "Cleared successfully"),
  }
  const note = notice && (
    <button role="status" className="notice" onClick={() => warn("")}>
      {messages[notice] ||
        tr("Falha na operação. Tente novamente.", "Action failed. Try again.")}
      <X />
    </button>
  )
  if (mini && track && config)
    return (
      <>
        <Mini c={config} t={track} tr={tr} />
        {note}
      </>
    )
  const settings = () => setPage((p) => (p === "music" ? "settings" : "music"))
  const quit = () => send("exit")
  return (
    <>
      <Sing.Provider value={{ open: sing, toggle: () => setSing((x) => !x) }}>
        {(cinema || sing) && config && track ? (
          <>
            <Cinema
              immersive={cinema}
              t={track}
              tr={tr}
              glass={config.glass}
              exit={() => {
                setSing(false)
                if (cinema) void immersive(false)
              }}
            />
            {note}
          </>
        ) : (
          <>
            <header>
              <span className="brand" onMouseDown={drag}>
                <AudioLines />
                Sonora
              </span>
              <i />
              <Icon
                name={tr("Voltar", "Back")}
                click={() =>
                  page === "music" ? send("back") : setPage("music")
                }
              >
                <ArrowLeft />
              </Icon>
              <Icon
                name={tr("Avançar", "Forward")}
                click={() => send("forward")}
                disabled={page !== "music"}
              >
                <ArrowRight />
              </Icon>
              <Icon
                name={tr("Recarregar", "Reload")}
                click={retry}
                disabled={page !== "music"}
              >
                <RotateCw />
              </Icon>
              <Icon name={tr("Início", "Home")} click={home}>
                <Home />
              </Icon>
              <div
                className="grow handle"
                onDoubleClick={() => send("max")}
                onMouseDown={(e) => {
                  if (e.detail === 1) drag()
                }}
              >
                {track?.title &&
                config?.glass &&
                !cover &&
                state === "ready" ? (
                  <div className="quick">
                    <Ambient art={track.art} fallback={track.fallback} />
                    <span className="quick-title" title={track.title}>
                      {track.title}
                    </span>
                    <Capsule
                      t={track}
                      tr={tr}
                      label={tr("Modo imersivo", "Immersive mode")}
                      action={() => void immersive(true)}
                    />
                  </div>
                ) : (
                  track?.title && (
                    <span className="now-caption">
                      <AudioLines />
                      {track.title}
                    </span>
                  )
                )}
              </div>
              {note}
              <Icon
                name={tr("Modo imersivo", "Immersive mode")}
                click={() => void immersive(true)}
                disabled={page !== "music" || state !== "ready"}
              >
                <Maximize />
              </Icon>
              <Icon
                name={tr("Ajuda com o login", "Sign-in help")}
                active={
                  page === "login" ||
                  state === "signin_error" ||
                  state === "signin_denied"
                }
                click={() => setPage(page === "login" ? "music" : "login")}
              >
                <CircleHelp />
                {(state === "signin_error" || state === "signin_denied") && (
                  <span className="login-dot" />
                )}
              </Icon>
              <Icon
                name={tr("Abrir no navegador", "Open in browser")}
                click={() => send("browser")}
              >
                <ExternalLink />
              </Icon>
              <Icon name="Mini player" click={() => send("mini")}>
                <PictureInPicture2 />
              </Icon>
              <Icon
                name={tr("Configurações", "Settings")}
                active={page === "settings"}
                click={settings}
              >
                <Settings2 />
              </Icon>
              <i />
              <div className="caption">
                <Icon
                  name={tr("Minimizar", "Minimize")}
                  click={() => send("min")}
                >
                  <Minus />
                </Icon>
                <Icon
                  name={tr("Maximizar", "Maximize")}
                  click={() => send("max")}
                >
                  <Square />
                </Icon>
                <Icon
                  name={tr("Fechar", "Close")}
                  click={() => (config ? send("close") : window.close())}
                >
                  <X />
                </Icon>
              </div>
            </header>
            {page === "login" ? (
              <section className="login-help">
                <article>
                  <h1>{tr("Ajuda com o login", "Sign-in help")}</h1>
                  {state === "signin_error" && (
                    <div className="row">
                      {tr(
                        "O Google mostrou “Algo deu errado” sem informar a causa. Essa mensagem, sozinha, não indica senha incorreta.",
                        "Google returned an unspecified error. This alone does not indicate an incorrect password.",
                      )}
                    </div>
                  )}
                  {state === "signin_denied" && (
                    <div className="row">
                      {tr(
                        "O Google recusou esta tentativa. Confira o aviso na página de login.",
                        "Google rejected this attempt. Check the sign-in page for details.",
                      )}
                    </div>
                  )}
                  <h2>
                    {tr(
                      "Verifique se a conta já entrou",
                      "Check whether you are signed in",
                    )}
                  </h2>
                  <p>
                    {tr(
                      "Volte ao início do YouTube Music. Se o seu avatar aparecer, abra a Biblioteca. Se ainda aparecer “Fazer login”, você pode tentar novamente pelo site. Digite seus dados somente na página do Google.",
                      "Return to YouTube Music. If you see your avatar, open Library. If Sign in still appears, retry through the website. Enter credentials only on Google's sign-in page.",
                    )}
                  </p>
                  <button className="primary" onClick={home}>
                    <Home />
                    {tr("Voltar ao início", "Go home")}
                  </button>
                  <h2>
                    {tr(
                      "Se só funciona no navegador",
                      "If sign-in only works in a browser",
                    )}
                  </h2>
                  <p>
                    {tr(
                      "O Google pode limitar o acesso em navegadores incorporados. Use music.youtube.com no navegador em que sua conta funciona. A sessão do navegador fica separada do Sonora.",
                      "Google may restrict sign-in in embedded browsers. Use music.youtube.com in the browser where your account works. That session remains separate from Sonora.",
                    )}
                  </p>
                  <div className="login-actions">
                    <button onClick={() => send("browser")}>
                      <ExternalLink />
                      {tr(
                        "Abrir no navegador padrão",
                        "Open in default browser",
                      )}
                    </button>
                    <button onClick={() => setPage("music")}>
                      {tr("Voltar à página atual", "Return to current page")}
                    </button>
                  </div>
                </article>
              </section>
            ) : page === "settings" && config ? (
              <Settings
                config={config}
                tr={tr}
                problem={message}
                exit={() => setPage("music")}
              />
            ) : (
              <div className="center">
                {fail ? (
                  <>
                    <CloudOff />
                    <h2>{messages[state]}</h2>
                    <div>
                      <button onClick={retry}>
                        {tr("Tentar novamente", "Retry")}
                      </button>
                      <button onClick={() => status("ready")}>
                        {tr("Ver página", "Show page")}
                      </button>
                      <button onClick={() => send("browser")}>
                        {tr("Abrir no navegador", "Open in browser")}
                      </button>
                    </div>
                  </>
                ) : state === "loading" ? (
                  <>
                    <LoaderCircle className="spinner" />
                    <p>
                      {tr("Abrindo YouTube Music…", "Opening YouTube Music…")}
                    </p>
                  </>
                ) : null}
              </div>
            )}
          </>
        )}
      </Sing.Provider>
      {closing && (
        <div className="overlay" onClick={() => close(false)}>
          <div role="dialog" onClick={(e) => e.stopPropagation()}>
            <h2>{tr("Fechar o Sonora?", "Close Sonora?")}</h2>
            <p>
              {tr(
                "Você pode mudar essa escolha em Configurações → Geral.",
                "Set your default action in Settings → General.",
              )}
            </p>
            <div>
              <button onClick={() => close(false)}>
                {tr("Cancelar", "Cancel")}
              </button>
              {config?.tray && (
                <button
                  onClick={() => {
                    close(false)
                    send("tray")
                  }}
                >
                  {tr("Ir para a bandeja", "Minimize to tray")}
                </button>
              )}
              <button className="primary" onClick={quit}>
                {tr("Encerrar", "Quit")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById("root")!).render(<App />)
