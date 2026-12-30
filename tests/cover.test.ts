import { afterEach, expect, it, vi } from "vitest"
import { paintAmbience } from "../src/services/ambience.js"

const origin = "https://lh3.googleusercontent.com/"
afterEach(() => vi.unstubAllGlobals())
function setup(decode: (url: string, cors: boolean) => Promise<void>) {
  const reads: string[] = []
  class Poster {
    naturalWidth = 640
    naturalHeight = 640
    src = ""
    crossOrigin = ""
    decode() {
      reads.push(this.src)
      return decode(this.src, this.crossOrigin === "anonymous")
    }
  }
  const sample = vi.fn(() => ({
    data: new Uint8ClampedArray([210, 70, 20, 255]),
  }))
  const context = {
    drawImage: vi.fn(),
    clearRect: vi.fn(),
    getImageData: sample,
  }
  const canvas = {
    style: {},
    getContext: () => context,
  } as unknown as HTMLCanvasElement
  const root = {
    style: { setProperty: vi.fn(), removeProperty: vi.fn() },
  } as unknown as HTMLElement
  vi.stubGlobal("Image", Poster)
  vi.stubGlobal("document", { createElement: () => canvas })
  return { canvas, root, reads, sample }
}
it("reaproveita capa decodificada e paleta ao trocar de painel", async () => {
  const { canvas, root, reads, sample } = setup(async () => {})
  const first = vi.fn(),
    second = vi.fn()
  paintAmbience(origin + "cached", canvas, root, first)
  await vi.waitFor(() => expect(first).toHaveBeenCalledOnce())
  paintAmbience(origin + "cached", canvas, root, second)
  await vi.waitFor(() => expect(second).toHaveBeenCalledOnce())
  expect(first.mock.calls[0][0]).toBe(second.mock.calls[0][0])
  expect(reads).toHaveLength(1)
  expect(sample).toHaveBeenCalledOnce()
})
it("mostra a imagem sem ler pixels quando a origem recusa CORS", async () => {
  const { canvas, root, sample } = setup(async (_, cors) => {
    if (cors) throw Error("CORS")
  })
  const show = vi.fn()
  paintAmbience(origin + "opaque", canvas, root, show)
  await vi.waitFor(() => expect(show).toHaveBeenCalledOnce())
  expect(show.mock.calls[0][0].src).toBe(origin + "opaque")
  expect(sample).not.toHaveBeenCalled()
  expect(root.style.removeProperty).toHaveBeenCalledWith("--so-light")
})
it("recorre à segunda imagem autorizada se a maior não decodificar", async () => {
  const { canvas, root } = setup(async (url) => {
    if (url.endsWith("bad")) throw Error("decode")
  })
  const show = vi.fn()
  paintAmbience(origin + "bad", canvas, root, show, origin + "smaller")
  await vi.waitFor(() => expect(show).toHaveBeenCalledOnce())
  expect(show.mock.calls[0][0].src).toBe(origin + "smaller")
})
it("ignora a resposta anterior se a faixa mudar durante a decodificação", async () => {
  let finish!: () => void
  const slow = new Promise<void>((resolve) => {
    finish = resolve
  })
  const { canvas, root } = setup(async (url) => {
    if (url.endsWith("slow")) await slow
  })
  const show = vi.fn()
  const cancel = paintAmbience(origin + "slow", canvas, root, show)
  cancel()
  paintAmbience(origin + "now", canvas, root, show)
  await vi.waitFor(() => expect(show).toHaveBeenCalledOnce())
  finish()
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(show).toHaveBeenCalledOnce()
  expect(show.mock.calls[0][0].src).toBe(origin + "now")
})
