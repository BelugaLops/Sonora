// Shared by the local controls and the isolated Music page. No polling.
export function artworkSources(metadata, thumb, poster) {
  const scores = new Map()
  function add(src, w, h) {
    if (
      !/^https:\/\/[\w.-]+\.(ytimg\.com|googleusercontent\.com|ggpht\.com)\/[^?#]+$/i.test(
        src,
      ) ||
      src.length > 1024
    )
      return
    const size = src.match(/=w(\d+)-h(\d+)/)
    const side = Math.min(
      Number(w) || Number(size?.[1]) || 0,
      Number(h) || Number(size?.[2]) || 0,
    )
    scores.set(src, Math.max(scores.get(src) || 0, side))
  }
  for (const item of metadata || []) {
    const size = item.sizes?.match(/(\d+)x(\d+)/i)
    add(item.src, size?.[1], size?.[2])
  }
  for (const img of [poster, thumb]) {
    if (img) add(img.currentSrc || img.src, img.naturalWidth, img.naturalHeight)
  }
  return [...scores.keys()].sort((a, b) => scores.get(b) - scores.get(a))
}
export function pickPalette(pixels) {
  const bins = new Map()
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i],
      g = pixels[i + 1],
      b = pixels[i + 2]
    const max = Math.max(r, g, b),
      sat = max - Math.min(r, g, b)
    if (pixels[i + 3] < 150 || max < 32 || sat < 14) continue
    const key = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5)
    const v = bins.get(key) || [0, 0, 0, 0, 0]
    v[0] += r
    v[1] += g
    v[2] += b
    v[3]++
    v[4] += sat * (1 + max / 255)
    bins.set(key, v)
  }
  const colors = [...bins.values()]
    .sort((a, b) => b[4] - a[4])
    .map((t) => t.slice(0, 3).map((n) => Math.round(n / t[3])))
  if (!colors.length) return null
  const main = colors[0]
  const second =
    colors.find(
      (c) => c.reduce((sum, x, i) => sum + Math.abs(x - main[i]), 0) > 156,
    ) || main
  const highlight = main.map((x) =>
    Math.round(135 + (120 * x) / Math.max(...main)),
  )
  return [main, second, highlight].map((c) => `rgb(${c.join(" ")})`)
}

// One decoded cover and one small ambient texture per document.
let currentCover
async function decodeCover(src) {
  if (
    !/^https:\/\/[\w.-]+\.(ytimg\.com|googleusercontent\.com|ggpht\.com)\/[^?#]+$/i.test(
      src,
    )
  )
    return
  for (const cors of [true, false]) {
    const image = new Image()
    image.referrerPolicy = "no-referrer"
    image.decoding = "async"
    if (cors) image.crossOrigin = "anonymous"
    image.src = src
    try {
      await image.decode()
    } catch {
      continue
    }
    if (!image.naturalWidth || !image.naturalHeight) continue
    const texture = document.createElement("canvas")
    texture.width = 48
    texture.height = 32
    const ctx = texture.getContext("2d", { willReadFrequently: true })
    let colors
    if (ctx) {
      if (cors) {
        ctx.drawImage(image, 0, 0, 48, 32)
        try {
          colors = pickPalette(ctx.getImageData(0, 0, 48, 32).data)
        } catch {}
        ctx.clearRect(0, 0, 48, 32)
      }
      ctx.filter = "blur(5px)"
      ctx.drawImage(image, -13, -13, 74, 58)
    }
    return { image, texture, colors }
  }
}
export function paintAmbience(src, canvas, root, show, fallback = "") {
  let live = true
  const keys = ["--so-deep", "--so-edge", "--so-light"]
  if (
    !currentCover ||
    currentCover.src !== src ||
    currentCover.fallback !== fallback
  ) {
    currentCover = {
      src,
      fallback,
      promise: decodeCover(src).then(
        (result) => result || decodeCover(fallback),
      ),
    }
  }
  currentCover.promise.then((result) => {
    if (!live) return
    keys.forEach((k, i) =>
      result?.colors
        ? root.style.setProperty(k, result.colors[i])
        : root.style.removeProperty(k),
    )
    canvas.style.opacity = result ? "var(--so-haze,.38)" : "0"
    if (result) {
      canvas.width = 48
      canvas.height = 32
      canvas.getContext("2d")?.drawImage(result.texture, 0, 0)
    }
    show?.(result?.image)
  })
  return () => {
    live = false
  }
}
