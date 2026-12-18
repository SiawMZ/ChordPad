import { useRef, useState } from 'react'

type Key = { midi: number; degree: string; name: string; octave?: -1 | 0 | 1 }

/**
 * Manual mode keys. Tap single keys, press several at once, or slide a finger
 * across to strum. Each finger is tracked on its own.
 */
export function KeyStrip({ keys, onPlay, onRelease }: { keys: Key[]; onPlay: (midi: number) => void; onRelease: (midi: number) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const fingers = useRef(new Map<number, number>()) // pointerId → key index under it
  const [lit, setLit] = useState<Set<number>>(new Set())

  function indexAt(x: number) {
    const r = ref.current!.getBoundingClientRect()
    return Math.min(keys.length - 1, Math.max(0, Math.floor(((x - r.left) / r.width) * keys.length)))
  }

  function hit(i: number) {
    onPlay(keys[i].midi)
    navigator.vibrate?.(4)
    setLit((s) => new Set(s).add(i))
    window.setTimeout(() => setLit((s) => { const n = new Set(s); n.delete(i); return n }), 160)
  }

  function lift(id: number) {
    const i = fingers.current.get(id)
    if (i !== undefined && keys[i]) onRelease(keys[i].midi)
    fingers.current.delete(id)
  }

  return (
    <div
      ref={ref}
      className="keystrip"
      onPointerDown={(e) => {
        e.preventDefault()
        try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* pointer already gone */ }
        const i = indexAt(e.clientX)
        fingers.current.set(e.pointerId, i)
        hit(i)
      }}
      onPointerMove={(e) => {
        const last = fingers.current.get(e.pointerId)
        if (last === undefined) return
        const i = indexAt(e.clientX)
        if (i === last) return
        // Sliding fast can skip keys: play every key passed, in order.
        const dir = i > last ? 1 : -1
        onRelease(keys[last].midi) // the finger left that key
        for (let k = last + dir; k !== i + dir; k += dir) { hit(k); if (k !== i) onRelease(keys[k].midi) }
        fingers.current.set(e.pointerId, i)
      }}
      onPointerUp={(e) => lift(e.pointerId)}
      onPointerCancel={(e) => lift(e.pointerId)}
    >
      {keys.map((k, i) => (
        <div key={i} className={`strip-key ${lit.has(i) ? 'lit' : ''} ${i === 0 && k.octave === undefined ? 'bass' : ''}`}>
          <span className="strip-name">{k.name}</span>
          {/* 简谱 octave dots: below for a low note, above for a high one */}
          <span className={`strip-degree ${k.octave === -1 ? 'low' : k.octave === 1 ? 'high' : ''}`}>{k.degree}</span>
        </div>
      ))}
    </div>
  )
}
