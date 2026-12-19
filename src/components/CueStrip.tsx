import { useEffect, useRef } from 'react'
import type { Cue } from '../music/cue'

/** The section's chords in order: the one just played, and the one to play next.
 * Tap a chord to jump there (to pick up after a mistake, or start mid-song). */
export function CueStrip({ names, cue, onJump }: { names: string[]; cue: Cue; onJump: (i: number) => void }) {
  const row = useRef<HTMLDivElement>(null)
  // Keep the next chord in view, with the one just played still showing on its left.
  useEffect(() => {
    const el = row.current?.querySelector<HTMLElement>('.cue-chip.next')
    if (el && row.current) row.current.scrollTo({ left: Math.max(0, el.offsetLeft - row.current.clientWidth * 0.25), behavior: 'smooth' })
  }, [cue.next])
  return (
    <div className="cue" ref={row} role="list" aria-label="Chord order">
      {names.map((n, i) => {
        const state = i === cue.next ? 'next' : i === cue.now ? 'now' : ''
        return (
          <button key={i} role="listitem" className={`cue-chip ${state}`} aria-current={state === 'next' ? 'step' : undefined}
            onClick={() => onJump(i)}>
            {state === 'next' && <span className="cue-tag">next</span>}{n}
          </button>
        )
      })}
    </div>
  )
}
