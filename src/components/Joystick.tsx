import { useRef, useState } from 'react'
import { variationLabel, type Direction, type JoyMap } from '../music/theory'

const DIRS: Direction[] = ['right', 'down-right', 'down', 'down-left', 'left', 'up-left', 'up', 'up-right']

/**
 * 8-way joystick. Reports a direction while held (null in the centre), and the
 * direction it was in when the finger lifted. `armed` lights a direction that is
 * waiting for the next tap.
 */
export function Joystick({ map, armed, onChange, onRelease }: {
  map: JoyMap; armed: Direction | null; onChange: (d: Direction | null) => void; onRelease: (d: Direction | null) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [knob, setKnob] = useState({ x: 0, y: 0 })
  const [dir, setDir] = useState<Direction | null>(null)

  function update(e: React.PointerEvent) {
    const r = ref.current!.getBoundingClientRect()
    const radius = r.width / 2
    let x = e.clientX - (r.left + radius)
    let y = e.clientY - (r.top + radius)
    const dist = Math.hypot(x, y)
    const max = radius * 0.6
    if (dist > max) { x = (x / dist) * max; y = (y / dist) * max }
    setKnob({ x, y })
    let next: Direction | null = null
    if (dist > radius * 0.28) {
      // Screen y grows downward, so flip it for the angle.
      const angle = (Math.atan2(-y, x) * 180) / Math.PI
      const idx = Math.round(((360 - angle) % 360) / 45) % 8
      next = DIRS[idx]
    }
    if (next !== dir) { setDir(next); onChange(next); if (next) navigator.vibrate?.(5) }
  }

  function end() {
    setKnob({ x: 0, y: 0 })
    onRelease(dir)
    if (dir !== null) setDir(null)
  }

  return (
    <div
      ref={ref}
      className={`joystick ${armed && !dir ? 'is-armed' : ''}`}
      onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* pointer already gone */ } update(e) }}
      onPointerMove={(e) => e.buttons && update(e)}
      onPointerUp={end}
      onPointerCancel={end}
    >
      {DIRS.map((d, i) => {
        const a = (-i * 45 * Math.PI) / 180
        return (
          <span key={d} className={`joy-label ${dir === d ? 'on' : ''} ${!dir && armed === d ? 'armed' : ''}`}
            style={{ left: `${50 + Math.cos(a) * 36}%`, top: `${50 - Math.sin(a) * 36}%` }}>
            {variationLabel(map[d])}
          </span>
        )
      })}
      <span className="joy-knob" style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }} />
    </div>
  )
}
