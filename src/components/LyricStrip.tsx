import type { Cue } from '../music/cue'
import type { LyricSeg } from '../music/lyrics'

/**
 * The section's lyrics on the screen, following the chords you tap: the current line with
 * its chords above the words (the chord just played lit, the next chord's name in yellow),
 * the next line faint below (two in portrait), and at the section's last chord which
 * section comes next. Tap a word to jump there, like the chord chips.
 */
export function LyricStrip({ lines, cue, last, nextSection, onJump }: {
  lines: LyricSeg[][]; cue: Cue; last: number; nextSection: string | null; onJump: (i: number) => void
}) {
  // The line to show: where the chord just played is, or (at the start) where the next one is.
  const at = cue.now ?? cue.next
  const lineNo = Math.max(0, lines.findIndex((l) => l.some((s) => s.idx === at)))
  const atEnd = cue.now === last
  const line = (segs: LyricSeg[], i: number, kind: 'cur' | 'ahead') => (
    <div key={i} className={`lyr-line ${kind} ${kind === 'ahead' && i > lineNo + 1 ? 'far' : ''}`}>
      {segs.map((s, j) => {
        const lit = kind === 'cur' && s.idx >= 0 && s.idx === cue.now
        const nx = kind === 'cur' && !atEnd && s.idx >= 0 && s.idx === cue.next
        return (
          <button key={j} className={`lyr-seg ${lit ? 'lit' : ''} ${nx ? 'nx' : ''}`} disabled={s.idx < 0}
            aria-current={lit ? 'step' : undefined} onClick={() => s.idx >= 0 && onJump(s.idx)}>
            <span className="lyr-c">{s.label || ' '}</span>
            <span className="lyr-w">{s.text}</span>
          </button>
        )
      })}
    </div>
  )
  return (
    <div className="lyr" aria-label="Lyrics">
      {line(lines[lineNo] ?? [], lineNo, 'cur')}
      {lines.slice(lineNo + 1, lineNo + 3).map((l, k) => line(l, lineNo + 1 + k, 'ahead'))}
      {atEnd && <p className="lyr-goto">{nextSection ? `→ ${nextSection} next: tap its tab` : '→ End of song'}</p>}
    </div>
  )
}
