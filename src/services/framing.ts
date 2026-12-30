export function frameCover(
  w: number,
  h: number,
  viewportW: number,
  viewportH: number,
  dpi: number,
) {
  // Compare source pixels against physical screen pixels. Limit cropping to 22%.
  const fit = Math.max(viewportW / w, viewportH / h)
  const retained = (viewportW * viewportH) / (w * h * fit * fit)
  const mode =
    fit * dpi <= 1 && retained >= 0.78
      ? "wide"
      : Math.max(w, h) / dpi < 146
        ? "label"
        : "album"
  return { mode, width: w / dpi, height: h / dpi }
}
