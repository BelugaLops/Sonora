import { it, expect } from "vitest"
import { artworkSources } from "../src/services/ambience.js"
import { frameCover } from "../src/services/framing"
const origin = "https://lh3.googleusercontent.com/"
it("prefere a maior capa fornecida, sem alterar URLs", () => {
  const small = origin + "sample=w64-h64"
  const large = origin + "album"
  expect(
    artworkSources(
      [
        { src: large, sizes: "1080x1080" },
        { src: origin + "mid", sizes: "320x320" },
        { src: "https://other.invalid/a", sizes: "4096x4096" },
      ],
      { src: small },
    ),
  ).toEqual([large, origin + "mid", small])
})
it("rejeita fontes fora da lista e parâmetros privados", () => {
  expect(
    artworkSources([
      { src: "file:///art" },
      { src: origin + "img?token=x" },
      { src: "https://example.net/i" },
    ]),
  ).toEqual([])
})
for (const [w, h] of [
  [1280, 720],
  [1920, 1080],
]) {
  for (const dpr of [1, 1.25, 1.5, 2]) {
    it("limita os pixels em " + w + " × " + h + " a " + 100 * dpr + "%", () => {
      const square = frameCover(544, 544, w, h, dpr)
      expect(square.mode).toBe("album")
      expect(square.width * dpr).toBeCloseTo(544)
      expect(frameCover(96, 96, w, h, dpr).mode).toBe("label")
      expect(frameCover(w * dpr, h * dpr, w, h, dpr).mode).toBe("wide")
      expect(frameCover(w * dpr - 1, h * dpr, w, h, dpr).mode).toBe("album")
      expect(frameCover(2500, 2500, w, h, dpr).mode).toBe("album")
    })
  }
}
