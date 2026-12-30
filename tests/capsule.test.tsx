import { expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { Playback } from "../src/components/Mini"
import { wavePath } from "../src/components/Capsule"
vi.mock("../src/services", () => ({ send: vi.fn(), drag: vi.fn(),mini:false }))
it("mantém as extremidades arredondadas dentro da cápsula em repouso e no pico", () => {
  const levels = new Float32Array(30)
  levels[29] = 255
  const d = wavePath(levels)
  expect(d.startsWith("M3 11.5V12.5")).toBe(true)
  expect(d.endsWith("M177 2.0V22.0")).toBe(true)
})
const track = {
  title: "Local",
  artist: "",
  album: "",
  art: "",
  duration: 120,
  position: 30,
  playing: true,
  ad: false,
  volume: 0.5,
}
function render(options = {}, glass = true) {
  return renderToStaticMarkup(
    <Playback tr={(pt) => pt} t={{ ...track, ...options }} glass={glass} />,
  )
}
it("mostra o espectro com barras em repouso e progresso real", () => {
  const html = render()
  expect(html).toContain("Espectro de áudio")
  expect(html).not.toContain("animation-delay")
  expect(html).toContain('offset="0.25"')
  expect(html).toContain('data-playing="true"')
  expect(html).toContain("0:30")
  const wave = html.split('role="img"')[1].split("</svg>")[0]
  expect(wave.match(/M\d+ /g)).toHaveLength(30)
  expect(render({ playing: false })).toContain('data-playing="false"')
})
it("bloqueia busca em anúncios e sem duração", () => {
  for (const data of [{ ad: true }, { duration: 0 }]) {
    expect(render(data)).toMatch(/<input aria-label="Posição"[^>]*disabled/)
    expect(render(data)).not.toContain("NaN")
  }
})
it("conserva o transporte convencional sem efeitos", () => {
  const html = render({}, false)
  expect(html).not.toContain("Espectro de áudio")
  for (const label of ["Pausar", "Volume", "Próxima", "Anterior", "Posição"]) {
    expect(html).toContain('aria-label="' + label + '"')
  }
})
