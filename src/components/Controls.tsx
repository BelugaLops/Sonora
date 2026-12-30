import type { ReactNode } from "react"
export function Icon({
  name,
  children,
  click,
  active = false,
  disabled = false,
}: {
  name: string
  children: ReactNode
  click: () => void
  active?: boolean
  disabled?: boolean
}) {
  return (
    <button
      className={"icon" + (active ? " active" : "")}
      title={name}
      aria-label={name}
      disabled={disabled}
      onClick={click}
    >
      {children}
    </button>
  )
}
export function Range({
  name,
  value,
  max,
  onChange,
  disabled = false,
}: {
  name: string
  value: number
  max: number
  onChange: (x: number) => void
  disabled?: boolean
}) {
  return (
    <input
      aria-label={name}
      type="range"
      min="0"
      max={max || 1}
      step="0.01"
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(+e.target.value)}
      style={{
        background:
          "linear-gradient(to right,var(--accent) " +
          (value / (max || 1)) * 100 +
          "%,var(--line) 0)",
      }}
    />
  )
}
