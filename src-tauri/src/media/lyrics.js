// Only inspect displayed player controls and public media tracks. No private endpoints.
function lyricControls(media, player, send, ad) {
  let open = false,
    timing = false,
    poll,
    clock,
    previous,
    selected,
    last,
    lastText = "",
    lastTitle = "",
    oldNode,
    oldText = ""
  const panel = () =>
    document.querySelector("ytmusic-player-page, #player-page")
  function install() {
    const bar = player()
    const host =
      bar?.querySelector(".right-controls") ||
      bar?.querySelector(".left-controls")
    if (!host || bar.querySelector("#sonora-mic")) return
    const b = document.createElement("button")
    b.id = "sonora-mic"
    b.title = document.documentElement.lang.startsWith("en")
      ? "Lyrics"
      : "Letras"
    b.setAttribute("aria-label", b.title)
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg")
    svg.setAttribute("viewBox", "0 0 24 24")
    const path = document.createElementNS(svg.namespaceURI, "path")
    path.setAttribute(
      "d",
      "M9 5a3 3 0 016 0v7a3 3 0 01-6 0ZM5 10v2a7 7 0 0014 0v-2M12 19v3",
    )
    svg.append(path)
    b.append(svg)
    b.onclick = (e) => {
      e.stopPropagation()
      send({ code: "lyrics" })
    }
    host.prepend(b)
  }
  function timedText(m) {
    const track = Array.from(m.textTracks).find(
      (t) => /lyrics|letra/i.test(t.label) && t.cues?.length,
    )
    if (!track) return ""
    return Array.from(track.cues)
      .slice(0, 2000)
      .map(
        (c) =>
          "[" +
          Math.floor(c.startTime / 60) +
          ":" +
          (c.startTime % 60).toFixed(3) +
          "]" +
          c.text,
      )
      .join("\n")
  }
  function read() {
    const m = media()
    if (!m || ad()) return ""
    const cues = timedText(m)
    if (cues) return cues
    const page = panel()
    if (!page) return ""
    const tabs = [...page.querySelectorAll('tp-yt-paper-tab,[role="tab"]')]
    const tab = tabs.find((x) =>
      /^(lyrics|letra|letras|paroles|songtext|testo|歌詞)$/i.test(
        x.textContent.trim(),
      ),
    )
    if (
      !tab ||
      tab.hasAttribute("disabled") ||
      tab.getAttribute("aria-disabled") === "true"
    )
      return ""
    if (selected !== tab) {
      previous = tabs.find(
        (x) =>
          x.getAttribute("aria-selected") === "true" ||
          x.classList.contains("iron-selected"),
      )
      selected = tab
      if (tab !== previous) tab.click()
    }
    const node = page.querySelector(
      "ytmusic-lyrics-renderer,ytmusic-description-shelf-renderer .description,ytmusic-description-shelf-renderer #description",
    )
    if (!node || node.hasAttribute("hidden")) return ""
    const text = node.innerText?.trim()
    if (!text || (node === oldNode && text === oldText)) return ""
    const stamp = (n) => {
      const ms = Number(n.dataset.startMs)
      return Math.floor(ms / 60000) + ":" + ((ms % 60000) / 1000).toFixed(3)
    }
    const rows = [...node.querySelectorAll("[data-start-ms]")].filter(
      (x) =>
        !x.parentElement.closest("[data-start-ms]") &&
        /^\d+$/.test(x.dataset.startMs),
    )
    last = node
    if (!rows.length) return text
    return rows
      .slice(0, 2000)
      .map((row) => {
        const words = [...row.querySelectorAll("[data-start-ms]")].filter((x) =>
          /^\d+$/.test(x.dataset.startMs),
        )
        return (
          "[" +
          stamp(row) +
          "]" +
          (words.length
            ? words.map((w) => "<" + stamp(w) + ">" + w.textContent).join(" ")
            : row.textContent)
        )
      })
      .join("\n")
  }
  function tick() {
    const m = media()
    if (!m || !open || m.ended || m.paused) clearInterval(clock)
    if (!m || !open) return
    send({ lyricTime: m.currentTime || 0 })
  }
  function pace(enable = false) {
    if (enable) timing = true
    clearInterval(clock)
    if (!open || !timing) return
    tick()
    if (media() && !media().paused && !media().ended)
      clock = setInterval(tick, 40)
  }
  function close() {
    open = timing = false
    clearInterval(poll)
    clearInterval(clock)
    if (
      selected &&
      previous &&
      previous !== selected &&
      previous.isConnected &&
      (selected.getAttribute("aria-selected") === "true" ||
        selected.classList.contains("iron-selected"))
    )
      previous.click()
    selected = previous = null
  }
  function start() {
    close()
    open = true
    const title = player()?.querySelector(".title")?.textContent?.trim()
    if (lastTitle !== title && last) {
      oldNode = last
      oldText = lastText
      last = null
    }
    lastTitle = title
    let count = 0
    const check = () => {
      let value = ""
      try {
        value = read()
      } catch {}
      if (value || ++count >= 16) {
        clearInterval(poll)
        if (last) lastText = last.innerText?.trim() || ""
        send({ lyrics: value.slice(0, 60000) })
      }
    }
    poll = setInterval(check, 300)
    check()
  }
  return { install, start, close, pace }
}
