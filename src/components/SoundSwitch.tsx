import { useRef } from 'react'
import type { SoundName } from '../audio/engine'

const ORDER: SoundName[] = ['piano', 'layer', 'pad']
const LABEL: Record<SoundName, string> = { piano: 'Piano', layer: 'Piano + pad', pad: 'Pad' }

/** Swipe left or right to change sound (a tap moves to the next one). No pop-up.
 * In Edit mode (`onEdit`), a tap opens the sound details instead. */
export function SoundSwitch({ value, onChange, onEdit }: { value: SoundName; onChange: (s: SoundName) => void; onEdit?: () => void }) {
  const startX = useRef<number | null>(null)
  const i = ORDER.indexOf(value)
  const go = (step: number) => onChange(ORDER[(i + step + ORDER.length) % ORDER.length])
  return (
    <button
      className={`sound-switch ${onEdit ? 'editable' : ''}`}
      aria-label={onEdit ? `Sound: ${LABEL[value]}. Tap for sound details` : `Sound: ${LABEL[value]}. Swipe or tap to change`}
      onPointerDown={(e) => { startX.current = e.clientX; try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* gone */ } }}
      onPointerUp={(e) => {
        if (startX.current === null) return
        const dx = e.clientX - startX.current
        startX.current = null
        if (onEdit) { onEdit(); return }
        go(Math.abs(dx) > 20 ? (dx < 0 ? 1 : -1) : 1)
      }}
    >
      <span className="sound-name">{LABEL[value]}</span>
      <span className="sound-dots" aria-hidden="true">{ORDER.map((s) => <i key={s} className={s === value ? 'on' : ''} />)}</span>
    </button>
  )
}
