import { useEffect, useRef, useState } from 'react'
import { metronomeRunning, onBeat, startMetronome, stopMetronome } from '../audio/engine'

// Beat-light spacing in px (light 9 px + gap 5 px), used to place the ball.
const STEP = 14
const HALF = 4.5

/**
 * Beat lights at the top right, with a ball that hops from light to light and lands
 * exactly on the next beat, so you can see it coming. Tap to start or stop; TAP sets
 * the tempo.
 */
export function Metronome({ bpm, beats, onTapTempo }: { bpm: number; beats: number; onTapTempo: () => void }) {
  const [beat, setBeat] = useState(-1)
  const [on, setOn] = useState(metronomeRunning())
  const ball = useRef<HTMLSpanElement>(null)
  const beatMs = useRef(60000 / bpm)
  beatMs.current = 60000 / bpm

  useEffect(() => {
    onBeat((b, n) => {
      setBeat(b)
      const el = ball.current
      if (!el) return
      if (b < 0) { el.getAnimations().forEach((a) => a.cancel()); return }
      // Hop from this beat's light to the next one, landing as the next beat sounds.
      const from = b * STEP + HALF
      const to = ((b + 1) % n) * STEP + HALF
      const lift = to < from ? -12 : -8 // a higher hop back to beat 1
      el.getAnimations().forEach((a) => a.cancel())
      // Rises slowing down, then falls speeding up, like a real bounce.
      el.animate([
        { transform: `translate(${from}px, 0)`, easing: 'ease-out' },
        { transform: `translate(${(from + to) / 2}px, ${lift}px)`, easing: 'ease-in' },
        { transform: `translate(${to}px, 0)` },
      ], { duration: beatMs.current, fill: 'forwards' })
    })
    return () => onBeat(null)
  }, [])

  return (
    <div className="metronome">
      <button className={`metro-main ${on ? 'running' : ''}`} aria-label={on ? 'Stop metronome' : 'Start metronome'}
        onClick={() => { if (on) { stopMetronome(); setBeat(-1) } else startMetronome(); setOn(!on) }}>
        <span className="metro-leds" aria-hidden="true">
          {Array.from({ length: beats }, (_, i) => <i key={i} className={`${i === 0 ? 'one' : ''} ${on && beat === i ? 'lit' : ''}`} />)}
          {on && <span ref={ball} className="metro-ball" />}
        </span>
        <span className="metro-bpm">{bpm}</span>
      </button>
      <button className="metro-tap" onClick={onTapTempo} aria-label="Tap tempo">TAP</button>
    </div>
  )
}
