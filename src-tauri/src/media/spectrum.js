// Included in the restricted Music bridge. No samples leave the WebView.
export function spectrumBands(sampleRate, size) {
  const end = Math.min(16000, sampleRate * 0.48)
  const edges = [1]
  for (let i = 1; i <= 30; i++) {
    // At least one bin per bar, roughly logarithmic from bass to treble.
    const hz = i <= 8 ? 30 + i * 27 : 246 * Math.pow(end / 246, (i - 8) / 22)
    edges.push(
      Math.min(
        size / 2,
        Math.max(edges[i - 1] + 1, Math.round((hz * size) / sampleRate)),
      ),
    )
  }
  const values = new Float32Array(30),
    out = new Array(30).fill(0)
  let reference = -50
  return (fft, volume) => {
    let peak = -90
    for (let i = 0; i < 30; i++) {
      let db = -Infinity
      for (let j = edges[i]; j < edges[i + 1]; j++) db = Math.max(db, fft[j])
      // A modest high-frequency tilt compensates for the natural spectral slope.
      values[i] = db > -89 ? db + Math.max(0, i - 7) * 0.42 : -Infinity
      peak = Math.max(peak, values[i])
    }
    reference +=
      (Math.max(-58, peak) - reference) * (peak > reference ? 0.45 : 0.015)
    const gain = Math.pow(volume, 0.24)
    for (let i = 0; i < 30; i++) {
      const level = Math.min(
        1,
        Math.max(0, 1 + (values[i] - reference - 2) / 45),
      )
      out[i] = Math.round(255 * gain * level ** 1.35)
    }
    return out
  }
}

export function spectrumMonitor(emit) {
  let active, blocked

  function stop() {
    const a = active
    if (!a) return
    active = null
    clearInterval(a.timer)
    a.source?.disconnect()
    a.stream?.getTracks().forEach((t) => t.stop())
    a.context?.close().catch(() => {})
    emit(null)
  }
  function fail(a) {
    if (active !== a) return
    blocked = { m: a.m, url: a.url }
    stop()
  }
  function update(m, enabled, ms = 34) {
    const url = m?.currentSrc
    if (
      !enabled ||
      !m ||
      m.paused ||
      m.ended ||
      m.muted ||
      !m.volume ||
      m.seeking ||
      m.error ||
      m.mediaKeys ||
      !url ||
      m.readyState < 2
    ) {
      stop()
      if (!m || m?.paused || !enabled) blocked = null
      return
    }
    if (active?.m === m && active.url === url && active.ms === ms) return
    stop()
    if (blocked?.m === m && blocked.url === url) return
    const a = (active = { m, url, ms })
    try {
      // Keep the original audio route. Never attach a MediaElementSource to it.
      a.stream = m.captureStream()
      a.stream.getVideoTracks().forEach((t) => t.stop())
      const track = a.stream.getAudioTracks()[0]
      if (!track || track.readyState === "ended") return fail(a)
      const ctx = (a.context = new AudioContext({ latencyHint: "interactive" }))
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 2048
      analyser.smoothingTimeConstant = 0.25
      const bins = new Float32Array(analyser.frequencyBinCount)
      const bands = spectrumBands(ctx.sampleRate, analyser.fftSize)
      a.source = ctx.createMediaStreamSource(new MediaStream([track]))
      a.source.connect(analyser)
      // No connection to destination: no second playback.
      let silent = true,
        pending = 0
      if (ctx.state === "suspended") ctx.resume().catch(() => fail(a))
      a.timer = setInterval(() => {
        if (
          m.paused ||
          m.ended ||
          m.muted ||
          !m.volume ||
          m.mediaKeys ||
          m.currentSrc !== url
        )
          return stop()
        if (track.readyState === "ended") return stop()
        if (track.muted || ctx.state !== "running" || m.readyState < 3) {
          if (!silent) emit(null)
          silent = true
          if (++pending > 90) fail(a)
          return
        }
        pending = 0
        analyser.getFloatFrequencyData(bins)
        const levels = bands(bins, m.volume)
        const quiet = !levels.some(Boolean)
        if (!quiet || !silent) emit(levels)
        silent = quiet
      }, ms)
    } catch {
      fail(a)
    }
  }
  return { update, stop }
}
