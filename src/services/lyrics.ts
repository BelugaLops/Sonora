export type Verse = {
  at: number
  text: string
  words: { at: number; text: string }[]
}
export function parseLyrics(raw: string) {
  const offset = Number(raw.match(/\[offset:([+-]?\d+)\]/i)?.[1] || 0) / 1000
  const lines: Verse[] = []
  const at = (m: RegExpMatchArray) => Number(m[1]) * 60 + Number(m[2]) + offset
  for (const row of raw.split(/\r?\n/)) {
    const marks = [...row.matchAll(/\[(\d+):([0-5]?\d(?:\.\d+)?)\]/g)]
    const body = row.replace(/\[\d+:[\d.]+\]/g, "").trim()
    const words = [...body.matchAll(/<(\d+):([0-5]?\d(?:\.\d+)?)>([^<]*)/g)]
      .map((m) => ({ at: at(m), text: m[3] }))
      .filter((w) => w.text)
    const text = body.replace(/<\d+:[\d.]+>/g, "")
    if (!text && !marks.length) continue
    for (const m of marks)
      lines.push({
        at: at(m),
        text,
        words: marks.length === 1 && body.startsWith("<") ? words : [],
      })
  }
  if (lines.length) return lines.sort((a, b) => a.at - b.at)
  return raw
    .split(/\r?\n/)
    .map((t) => t.trim())
    .filter((t) => t && !/^\[\w+:.*\]$/.test(t))
    .map((text) => ({ at: -Infinity, text, words: [] }))
}
export function current(items: { at: number }[], time: number) {
  let a = 0,
    b = items.length
  while (a < b) {
    const mid = (a + b) >> 1
    if (items[mid].at <= time) a = mid + 1
    else b = mid
  }
  return a - 1
}
