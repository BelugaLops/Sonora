import { expect, it } from "vitest"
import { pickPalette } from "../src/services/ambience.js"
it("ignora pixels transparentes, pretos e sem saturação", () => {
  expect(
    pickPalette(
      new Uint8ClampedArray([250, 30, 70, 0, 0, 0, 0, 255, 185, 185, 185, 255]),
    ),
  ).toBeNull()
})
it("prioriza a cor predominante, encontra outra cor e clareia os controles", () => {
  const p = pickPalette(
    new Uint8ClampedArray([
      200, 30, 40, 255, 202, 30, 40, 255, 20, 50, 180, 255,
    ]),
  )
  expect(p).toEqual(["rgb(201 30 40)", "rgb(20 50 180)", "rgb(255 153 159)"])
})
