import { useRef, useState } from 'react'

/**
 * A rotary knob like on a hardware controller. Drag up/right to turn up, down/left
 * to turn down; double-tap to reset. Shows the value while turning.
 * Each knob has its own colour (cap and arc), like the colour-coded encoders on a synth.
 */
export function Knob({ label, color, value, min = 0, max = 1, reset, format, onChange }: {
  label: string; color: string; value: number; min?: number; max?: number; reset: number
  format: (v: number) => string; onChange: (v: number) => void
}) {
  const start = useRef<{ y: number; x: number; v: number } | null>(null)
  const lastTap = useRef(0)
  const [turning, setTurning] = useState(false)
  const frac = (value - min) / (max - min)
  // 270° sweep, from 7:30 to 4:30 like most hardware knobs.
  const angle = -135 + frac * 270
  const arc = (f: number) => {
    const a = ((-135 + f * 270 - 90) * Math.PI) / 180
    return `${20 + 16 * Math.cos(a)} ${20 + 16 * Math.sin(a)}`
  }
  return (
    <div className="knob" style={{ '--kc': color } as React.CSSProperties} aria-label={`${label}: ${format(value)}`} role="slider" aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
      onPointerDown={(e) => {
        const now = performance.now()
        if (now - lastTap.current < 300) { onChange(reset); lastTap.current = 0; return }
        lastTap.current = now
        try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* gone */ }
        start.current = { y: e.clientY, x: e.clientX, v: value }
        setTurning(true)
      }}
      onPointerMove={(e) => {
        if (!start.current) return
        const moved = (start.current.y - e.clientY) + (e.clientX - start.current.x)
        const next = Math.min(max, Math.max(min, start.current.v + (moved / 140) * (max - min)))
        onChange(next)
      }}
      onPointerUp={() => { start.current = null; setTurning(false) }}
      onPointerCancel={() => { start.current = null; setTurning(false) }}
    >
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <path d={`M ${arc(0)} A 16 16 0 1 1 ${arc(1)}`} className="knob-track" />
        {frac > 0.001 && <path d={`M ${arc(0)} A 16 16 0 ${frac * 270 > 180 ? 1 : 0} 1 ${arc(frac)}`} className="knob-fill" />}
        <circle cx="20" cy="20" r="11" className="knob-cap" />
        <line x1="20" y1="20" x2="20" y2="11" className="knob-mark" transform={`rotate(${angle} 20 20)`} />
      </svg>
      <span className="knob-label">{turning ? format(value) : label}</span>
    </div>
  )
}
