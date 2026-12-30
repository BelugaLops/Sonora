import { it, expect } from "vitest"
import { clock, shortcut } from "../src/services/format"
it("tempo, duração desconhecida e faixas longas", () => {
  expect([0, 1.2, 60, 3599, 3600, 7201, NaN, -1].map(clock)).toEqual([
    "0:00",
    "0:01",
    "1:00",
    "59:59",
    "1:00:00",
    "2:00:01",
    "0:00",
    "0:00",
  ])
})
it("grava apenas combinações com modificador", () => {
  expect(shortcut("ArrowLeft", true, true, false)).toBe("Ctrl+Alt+Left")
  expect(shortcut(" ", true, false, true)).toBe("Ctrl+Shift+Space")
  expect(shortcut("a", false, false, false)).toBe("")
  expect(shortcut("Tab", true, false, false)).toBe("")
})
