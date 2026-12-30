import { it, expect } from "vitest"
import { parseLyrics, current } from "../src/services/lyrics"
it("sincroniza por marcação, incluindo busca reversa e offset", () => {
  const rows = parseLyrics(
    "[offset:+150]\n[00:01.50][01:04.15]Nuvens\n[00:12]Mar",
  )
  expect(rows.map((x) => x.text)).toEqual(["Nuvens", "Mar", "Nuvens"])
  expect([0, 1.65, 27, 68, 3].map((t) => current(rows, t))).toEqual([
    -1, 0, 1, 2, 0,
  ])
})
it("aceita marcas por palavra sem inventar intervalos", () => {
  const rows = parseLyrics("[0:00]<0:00.00>Dia <0:02.75>claro\n[0:05]Noite")
  expect(rows[0].text).toBe("Dia claro")
  expect(current(rows[0].words, 2.74)).toBe(0)
  expect(current(rows[0].words, 2.75)).toBe(1)
  expect(rows[1].words).toEqual([])
})
it("texto simples não ganha timestamps", () => {
  expect(parseLyrics("[00:00]Um\n[00:03]")[1].text).toBe("")
  expect(parseLyrics("").length).toBe(0)
  expect(parseLyrics("Vento\nAzul").every((x) => !Number.isFinite(x.at))).toBe(
    true,
  )
})
