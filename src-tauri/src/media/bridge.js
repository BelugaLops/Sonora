;(() => {
  if (
    window !== top ||
    (location.origin !== "https://music.youtube.com" && !__FIXTURE__)
  )
    return
  __SONORA_COLOR__
  __SONORA_SPECTRUM__
  __SONORA_LYRICS__
  let lastArtwork = "",
    stopPaint,
    backdrop,
    motion = __MOTION__,
    glass = __GLASS__,
    analyse = __SPECTRUM__,
    fftMs = __FFT_MS__,
    mainVisible = true,
    miniVisible = false,
    stopTimer
  function appearance() {
    if (!backdrop) return
    document.documentElement.dataset.sonora = !glass
      ? "plain"
      : motion
        ? "motion"
        : "still"
    if (!glass) cover("")
  }
  function skin() {
    if (location.origin !== "https://music.youtube.com") return
    const style = document.createElement("style")
    style.textContent = __SONORA_SKIN__
    document.head.append(style)
    backdrop = document.createElement("canvas")
    backdrop.id = "sonora-haze"
    backdrop.setAttribute("aria-hidden", "true")
    document.body.prepend(backdrop)
    appearance()
  }
  function cover(art, fallback) {
    if (!backdrop || art === lastArtwork) return
    lastArtwork = art
    stopPaint?.()
    stopPaint = paintAmbience(
      art,
      backdrop,
      document.documentElement,
      undefined,
      fallback,
    )
  }
  const send = (value) => window.ipc.postMessage(JSON.stringify(value))
  const spectrum = spectrumMonitor((levels) => {
    if (__FIXTURE__)
      window.dispatchEvent(new CustomEvent("qa-spectrum", { detail: levels }))
    send({ spectrum: levels || Array(30).fill(0) })
  })
  addEventListener("pagehide", spectrum.stop)
  const status = (code) => send({ code })
  const player = () => document.querySelector("ytmusic-player-bar")
  function arrangeBar(bar) {
    if (!bar || bar.querySelector('[data-so-slot="play"]')) return
    const info = bar.querySelector(".title"),
      play = bar.querySelector("#play-pause-button"),
      tools = bar.querySelector("#sonora-mic")
    if (!info || !play || !tools) return
    let row = play.parentElement
    while (row && row !== bar && (!row.contains(info) || !row.contains(tools)))
      row = row.parentElement
    if (!row) return
    const branch = (node) => {
      while (node.parentElement !== row) node = node.parentElement
      return node
    }
    const slots = [info, play, tools].map(branch)
    if (new Set(slots).size !== 3) return
    row.dataset.soRow = ""
    slots.forEach(
      (slot, i) => (slot.dataset.soSlot = ["info", "play", "tools"][i]),
    )
  }
  const media = () =>
    document.querySelector("video.html5-main-video, #movie_player video") ||
    document.querySelector("video,audio")
  const ad = () =>
    !!document.querySelector(
      "#movie_player.ad-showing, .html5-video-player.ad-interrupting, ytmusic-player-bar[is-advertisement]",
    )
  const lyrics = lyricControls(media, player, send, ad)
  addEventListener("pagehide", lyrics.close)
  let last = 0,
    lastTrack,
    lastMedia,
    initial = __VOLUME__,
    delay = __DELAY__,
    idle = __IDLE__,
    ready = false
  function snapshot(event) {
    const m = media()
    if (!m) return spectrum.stop()
    const now = performance.now()
    const position = m.currentTime || 0
    if (event?.type === "timeupdate") {
      if (idle && m.paused) return
      // Refresh the clock on media-second boundaries, independently of metadata.
      if (lastMedia === m && lastTrack && now - last < delay) {
        if (Math.floor(position) !== Math.floor(lastTrack.position)) {
          lastTrack.position = position
          send(lastTrack)
        }
        return
      }
    }
    last = now
    lyrics.install()
    const bar = player(),
      meta = navigator.mediaSession?.metadata
    arrangeBar(bar)
    const title =
      bar?.querySelector(".title")?.textContent?.trim() || meta?.title || ""
    const artists =
      bar
        ?.querySelector(".byline")
        ?.textContent?.split("•")
        .map((x) => x.trim()) || []
    const thumb = bar?.querySelector(
      "img.image, #thumbnail img, .thumbnail img",
    )
    const poster = document.querySelector(
      "ytmusic-player #song-image img,ytmusic-player img#song-image",
    )
    const [art = "", fallback = ""] = artworkSources(
      meta?.artwork,
      thumb,
      poster,
    )
    if (glass) cover(art, fallback)
    const album =
      meta?.album ||
      bar
        ?.querySelector('.byline a[href*="browse/MPRE"]')
        ?.textContent?.trim() ||
      ""
    const advertising = ad()
    lastMedia = m
    lastTrack = {
      title: title.slice(0, 240),
      artist: (artists[0] || meta?.artist || "").slice(0, 200),
      album: album.slice(0, 200),
      art: art.slice(0, 1024),
      fallback,
      playing: !m.paused && !m.ended,
      position,
      duration: Number.isFinite(m.duration) ? m.duration : 0,
      volume: m.muted ? 0 : m.volume,
      ad: advertising,
    }
    send(lastTrack)
    spectrum.update(
      m,
      glass && analyse && !advertising && (mainVisible || miniVisible),
      fftMs,
    )
  }
  function init() {
    if (!ready && (document.querySelector("ytmusic-app") || __FIXTURE__)) {
      ready = true
      status("ready")
    }
    const m = media()
    if (m && initial !== null) {
      m.volume = initial
      initial = null
    }
    snapshot()
  }
  function observe() {
    skin()
    init()
    const observer = new MutationObserver(() => {
      if (!ready || initial !== null) init()
      const bar = player()
      if (bar) {
        observer.disconnect()
        let timer
        new MutationObserver(() => {
          clearTimeout(timer)
          timer = setTimeout(snapshot, 150)
        }).observe(bar.querySelector(".middle-controls") || bar, {
          subtree: true,
          childList: true,
          characterData: true,
        })
        snapshot()
      }
    })
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    })
    setTimeout(() => {
      observer.disconnect()
      if (!ready) status(navigator.onLine ? "structure" : "offline")
    }, 18000)
  }
  document.addEventListener("DOMContentLoaded", observe, { once: true })
  for (const name of [
    "timeupdate",
    "play",
    "pause",
    "playing",
    "seeking",
    "emptied",
    "seeked",
    "ended",
    "volumechange",
    "durationchange",
    "loadedmetadata",
    "error",
  ]) {
    document.addEventListener(
      name,
      (e) => {
        if (e.target !== media()) return
        if (
          [
            "play",
            "playing",
            "pause",
            "seeking",
            "seeked",
            "ended",
            "emptied",
          ].includes(name)
        )
          lyrics.pace()
        if (name === "error") {
          spectrum.stop()
          status("playback")
        } else if (name === "loadedmetadata") init()
        else snapshot(e)
      },
      true,
    )
  }
  addEventListener("offline", () => status("offline"))
  addEventListener("online", () => status("online"))
  addEventListener("yt-navigate-finish", init)
  window.__sonoraControl = (action, value) => {
    if (action === "meterMain" || action === "meterMini") {
      if (action === "meterMain") mainVisible = !!value
      else miniVisible = !!value
      clearTimeout(stopTimer)
      if (mainVisible || miniVisible) snapshot()
      else stopTimer = setTimeout(spectrum.stop, 180)
      return
    }
    if (action === "lyricsOn") return lyrics.start()
    if (action === "lyricsOff") return lyrics.close()
    if (action === "lyricsClock") return lyrics.pace(true)
    if (action === "config") {
      delay = value.delay
      idle = value.idle
      motion = value.motion
      glass = value.glass
      analyse = value.spectrum
      fftMs = value.fftMs
      appearance()
      if (glass) snapshot()
      else spectrum.stop()
      return
    }
    const m = media()
    if (!m) return status("empty")
    if (ad() && ["next", "prev", "seek", "skip"].includes(action))
      return status("unavailable")
    const press = (selector) => {
      const btn = player()?.querySelector(selector)
      if (!btn || btn.disabled || btn.getAttribute("aria-disabled") === "true")
        return status("unavailable")
      btn.click()
    }
    switch (action) {
      case "prev":
        return press(".previous-button, #previous-button")
      case "next":
        return press(".next-button, #next-button")
      case "toggle":
      case "play":
      case "pause":
        if (
          (action === "play" && !m.paused) ||
          (action === "pause" && m.paused)
        )
          break
        if (player()?.querySelector("#play-pause-button"))
          return press("#play-pause-button")
        if (m.paused) m.play().catch(() => status("playback"))
        else m.pause()
        break
      case "seek":
      case "skip": {
        const t = action === "seek" ? value : m.currentTime + value
        if (
          !m.seekable.length ||
          t < m.seekable.start(0) ||
          t > m.seekable.end(m.seekable.length - 1)
        )
          return status("unavailable")
        m.currentTime = t
        break
      }
      case "volume":
        m.volume = value
        m.muted = value === 0
        break
    }
    snapshot()
  }
})()
