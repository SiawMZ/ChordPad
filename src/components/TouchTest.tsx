import { useEffect, useRef, useState } from 'react'
import { Sheet } from './Sheet'

// Touch strength test: tap softly 10 times, then hard 10 times. For each tap it records
// what this phone reports (pressure, finger contact size, how much the phone jolts)
// and then shows which of these tells a soft tap from a hard one on this phone.

type Tap = { pressure: number; size: number; jolt: number | null }
type Phase = 'soft' | 'hard' | 'done'
const TAPS_PER_PHASE = 10

const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length
const sd = (a: number[]) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1)) }

/** How well one signal separates soft from hard taps. */
function judge(soft: number[], hard: number[]) {
  const all = [...soft, ...hard]
  if (Math.max(...all) - Math.min(...all) < 1e-6) return { score: 0, verdict: 'No: the phone always sends the same value', level: 0 }
  const pooled = Math.sqrt((sd(soft) ** 2 + sd(hard) ** 2) / 2) || 1e-6
  const score = (mean(hard) - mean(soft)) / pooled // how many "spreads" apart the two groups are
  const above = hard.filter((h) => h > Math.max(...soft)).length / hard.length
  if (score >= 1.5 && above >= 0.6) return { score, verdict: 'Yes: clearly separates soft and hard', level: 2 }
  if (score >= 0.8) return { score, verdict: 'Partly: hard is usually higher, with some overlap', level: 1 }
  return { score, verdict: 'No: soft and hard look about the same', level: 0 }
}

export function TouchTest({ onClose }: { onClose: () => void }) {
  const [phase, setPhase] = useState<Phase>('soft')
  const [taps, setTaps] = useState<{ soft: Tap[]; hard: Tap[] }>({ soft: [], hard: [] })
  const tapsRef = useRef(taps)
  const [flash, setFlash] = useState(false)
  const motion = useRef<{ t: number; a: number }[]>([])
  const [hasMotion, setHasMotion] = useState(false)
  const hasMotionRef = useRef(false)

  // Keep the last second of phone movement (acceleration without gravity, m/s²).
  useEffect(() => {
    let last: number[] | null = null
    const onMotion = (e: DeviceMotionEvent) => {
      let a: number | null = null
      const lin = e.acceleration
      if (lin && lin.x !== null) a = Math.hypot(lin.x ?? 0, lin.y ?? 0, lin.z ?? 0)
      else if (e.accelerationIncludingGravity?.x != null) {
        // No gravity-free reading: use the change from the previous reading instead.
        const g = e.accelerationIncludingGravity
        const now = [g.x ?? 0, g.y ?? 0, g.z ?? 0]
        a = last ? Math.hypot(now[0] - last[0], now[1] - last[1], now[2] - last[2]) : 0
        last = now
      }
      if (a === null) return
      if (!hasMotionRef.current) { hasMotionRef.current = true; setHasMotion(true) }
      const t = performance.now()
      motion.current.push({ t, a })
      while (motion.current.length && motion.current[0].t < t - 1000) motion.current.shift()
    }
    window.addEventListener('devicemotion', onMotion)
    return () => window.removeEventListener('devicemotion', onMotion)
  }, [])

  function record(e: React.PointerEvent) {
    if (phase === 'done' || tapsRef.current[phase].length >= TAPS_PER_PHASE) return
    const at = performance.now()
    const size = (e.width || 0) * (e.height || 0) // contact area in px² (0 if not reported)
    const pressure = e.pressure
    setFlash(true)
    setTimeout(() => setFlash(false), 120)
    navigator.vibrate?.(5)
    // Wait a moment so the jolt after the tap is captured too.
    setTimeout(() => {
      const near = motion.current.filter((m) => m.t >= at - 40 && m.t <= at + 160)
      const jolt = hasMotionRef.current && near.length ? Math.max(...near.map((m) => m.a)) : null
      const key = phase as 'soft' | 'hard'
      const list = [...tapsRef.current[key], { pressure, size, jolt }].slice(0, TAPS_PER_PHASE)
      tapsRef.current = { ...tapsRef.current, [key]: list }
      setTaps(tapsRef.current)
      if (list.length >= TAPS_PER_PHASE) setPhase(key === 'soft' ? 'hard' : 'done')
    }, 180)
  }

  const count = phase === 'done' ? TAPS_PER_PHASE : taps[phase].length
  const rows = phase === 'done' ? ([
    ['Pressure value', taps.soft.map((t) => t.pressure), taps.hard.map((t) => t.pressure), (v: number) => v.toFixed(2)],
    ['Finger contact size', taps.soft.map((t) => t.size), taps.hard.map((t) => t.size), (v: number) => Math.round(v).toString()],
    ...(taps.soft.every((t) => t.jolt !== null) && taps.hard.every((t) => t.jolt !== null)
      ? [['Phone jolt (motion sensor)', taps.soft.map((t) => t.jolt!), taps.hard.map((t) => t.jolt!), (v: number) => v.toFixed(2)]]
      : []),
  ] as [string, number[], number[], (v: number) => string][]) : []
  const results = rows.map(([name, s, h, f]) => ({ name, soft: `${f(mean(s))} ± ${f(sd(s))}`, hard: `${f(mean(h))} ± ${f(sd(h))}`, ...judge(s, h) }))
  const summary = results.map((r) => `${r.name}: soft ${r.soft}, hard ${r.hard} → ${r.verdict} (score ${r.score.toFixed(1)})`).join('\n')
    + (hasMotion ? '' : '\nMotion sensor: no readings on this browser.')

  return (
    <Sheet title="Touch strength test" onClose={onClose}>
      {phase !== 'done' ? (
        <>
          <p className="muted small">
            {phase === 'soft' ? 'Step 1 of 2: tap the pad SOFTLY, like a quiet note.' : 'Step 2 of 2: now tap the pad HARD, like a loud note.'}
            {' '}Use the finger you play with, with the phone held the way you play. {count} / {TAPS_PER_PHASE}
          </p>
          <button className={`pad touch-test-pad ${flash ? 'active' : ''}`} onPointerDown={record}>
            <span className="chord">{phase === 'soft' ? 'Soft' : 'Hard'}</span>
            <span className="num">{count} / {TAPS_PER_PHASE}</span>
          </button>
        </>
      ) : (
        <>
          <table className="touch-results">
            <thead><tr><th>Signal</th><th>Soft</th><th>Hard</th><th>Tells them apart?</th></tr></thead>
            <tbody>
              {results.map((r) => (
                <tr key={r.name} className={`level-${r.level}`}><td>{r.name}</td><td>{r.soft}</td><td>{r.hard}</td><td>{r.verdict}</td></tr>
              ))}
            </tbody>
          </table>
          {!hasMotion && <p className="muted small">The motion sensor gave no readings here, so phone jolt was not measured.</p>}
          <div className="row">
            <button onClick={() => navigator.clipboard?.writeText(summary)}>Copy results</button>
            <button onClick={() => { tapsRef.current = { soft: [], hard: [] }; setTaps(tapsRef.current); setPhase('soft') }}>Test again</button>
          </div>
        </>
      )}
    </Sheet>
  )
}
