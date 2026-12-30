export function clock(s: number) {
  if (!Number.isFinite(s) || s < 0) return "0:00"
  const value = Math.floor(s),
    pad = (n: number) => String(n).padStart(2, "0")
  return (
    (value >= 3600
      ? Math.floor(value / 3600) + ":" + pad(Math.floor(value / 60) % 60)
      : Math.floor(value / 60)) +
    ":" +
    pad(value % 60)
  )
}
export function shortcut(
  key: string,
  ctrl: boolean,
  alt: boolean,
  shift: boolean,
) {
  const name = key === " " ? "Space" : key.replace("Arrow", "")
  if (
    !(alt || ctrl) ||
    !/^(?:[a-z0-9]|Space|Left|Right|Up|Down|F(?:1[0-2]|[1-9]))$/i.test(name)
  )
    return ""
  return [
    ctrl ? "Ctrl" : "",
    alt ? "Alt" : "",
    shift ? "Shift" : "",
    name.length === 1 ? name.toUpperCase() : name,
  ]
    .filter(Boolean)
    .join("+")
}
