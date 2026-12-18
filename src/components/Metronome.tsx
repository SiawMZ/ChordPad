import { useEffect, useRef, useState } from 'react'
import { metronomeRunning, onBeat, startMetronome, stopMetronome } from '../audio/engine'

const OFF = [52, 54, 59] // the unlit light (--pad-edge)
const rgb = (c: number[], a = 1) => `rgba(${c.map(Math.round).join(', ')}, ${a})`
const mix = (a: number[], b: number[], t: number) => a.map((x, i) => x + (b[i] - x) * t)
function hexToRgb(hex: string) {
  const h = hex.trim().replace('#', '')
  return h.length === 6 ? [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) : [56, 200, 240]
}

/**
 * Beat lights at the top right. On each beat its light flashes (white on beat 1) and
 * fades, while the next light slowly brightens, getting brighter as its beat comes,
 * so you can feel the next beat coming. Tap to start or stop; TAP sets the tempo.
 */
export function Metronome({ bpm, beats, onTapTempo }: { bpm: number; beats: number; onTapTempo: () => void }) {
  const [on, setOn] = useState(metronomeRunning())
  const leds = useRef<(HTMLElement | null)[]>([])
  const beatMs = useRef(60000 / bpm)
  beatMs.current = 60000 / bpm

  useEffect(() => {
    onBeat((b, n) => {
      const all = leds.current.slice(0, n)
      all.forEach((el) => el?.getAnimations().forEach((a) => a.cancel()))
      if (b < 0) return
      const now = all[b]
      const next = all[(b + 1) % n]
      // Colours are worked out here: animations can't blend CSS variables.
      const glow = hexToRgb(getComputedStyle(now ?? document.body).getPropertyValue('--glow'))
      const flash = b === 0 ? [255, 255, 255] : glow
      // This beat: a full flash that fades over the beat.
      now?.animate([
        { backgroundColor: rgb(flash), boxShadow: `0 0 12px ${rgb(flash)}, 0 0 18px ${rgb(glow, 0.8)}`, transform: 'scale(1.25)' },
        { backgroundColor: rgb(OFF), boxShadow: `0 0 0 ${rgb(glow, 0)}`, transform: 'scale(1)' },
      ], { duration: beatMs.current * 0.9, easing: 'ease-out', fill: 'forwards' })
      // The next beat: builds up slowly, then faster, ready to flash.
      next?.animate([
        { backgroundColor: rgb(OFF), boxShadow: `0 0 0 ${rgb(glow, 0)}` },
        { backgroundColor: rgb(mix(OFF, glow, 0.5)), boxShadow: `0 0 6px ${rgb(glow, 0.45)}` },
      ], { duration: beatMs.current, easing: 'ease-in', fill: 'forwards' })
    })
    return () => onBeat(null)
  }, [])

  return (
    <div className="metronome">
      <button className={`metro-main ${on ? 'running' : ''}`} aria-label={on ? 'Stop metronome' : 'Start metronome'}
        onClick={() => { if (on) stopMetronome(); else startMetronome(); setOn(!on) }}>
        <span className="metro-leds" aria-hidden="true">
          {Array.from({ length: beats }, (_, i) => <i key={i} ref={(el) => { leds.current[i] = el }} className={i === 0 ? 'one' : ''} />)}
        </span>
        <span className="metro-bpm">{bpm}</span>
      </button>
      <button className="metro-tap" onClick={onTapTempo} aria-label="Tap tempo">TAP</button>
    </div>
  )
}
