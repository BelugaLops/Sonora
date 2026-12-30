import { useEffect, useRef } from "react"
import { paintAmbience } from "../services/ambience.js"
export function Ambient({
  art,
  fallback,
  show,
}: {
  art: string
  fallback?: string
  show?: (image?: HTMLImageElement) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = canvas.current
    if (c?.parentElement)
      return paintAmbience(art, c, c.parentElement, show, fallback)
  }, [art, fallback, show])
  return (
    <canvas width="48" height="32" ref={canvas} aria-hidden className="haze" />
  )
}
