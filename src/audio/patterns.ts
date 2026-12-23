// Arpeggio and rhythm patterns for each time signature.
// A pattern is one bar of eighth-note steps; each step lists the notes to strike.

export type Meter = '2/4' | '3/4' | '4/4' | '6/8'
export type Pattern =
  | 'p158' | 'p15810' | 'flow' | 'alberti' | 'updown' | 'octave' | 'sweep' // broken chords (分解和弦)
  | 'bassChord' | 'half' | 'pulse' | 'pop' // rhythm chords (固定式)

export type Voicing = { bass: number; notes: number[] }
/**
 * `hold` = how many steps the notes ring (ignored when the pattern uses the pedal).
 * `and` = notes struck halfway through the step (a 16th note after it).
 */
export type Step = { notes: number[]; vel: number; hold?: number; and?: { notes: number[]; vel: number } }
export type Bar = { steps: Step[]; pedal: boolean }

export const METERS: Meter[] = ['2/4', '3/4', '4/4', '6/8']

export const PATTERN_GROUPS: { label: string; patterns: Pattern[] }[] = [
  { label: 'Broken chord (分解和弦)', patterns: ['flow', 'p15810', 'p158', 'alberti', 'updown', 'octave', 'sweep'] },
  { label: 'Rhythm chords (固定式)', patterns: ['bassChord', 'half', 'pulse', 'pop'] },
]

export function patternLabel(p: Pattern, meter: Meter) {
  const labels: Record<Pattern, string> = {
    flow: 'Flowing', p15810: '1-5-8-10', p158: '1-5-8', alberti: 'Alberti', updown: 'Up and down', octave: 'Ballad octaves', sweep: 'Rising sweep',
    bassChord: meter === '3/4' || meter === '6/8' ? 'Waltz (bass + chord)' : 'Bass + chord',
    half: meter === '4/4' ? 'Half notes' : 'Long chords', pulse: 'Pulse', pop: 'Pop 3-3-2',
  }
  return labels[p]
}

/** Patterns that only make sense in some time signatures. */
export function patternFits(p: Pattern, meter: Meter) {
  return p !== 'pop' || meter === '4/4'
}

export const DEFAULT_PATTERN: Record<Meter, Pattern> = { '4/4': 'flow', '3/4': 'bassChord', '6/8': 'p15810', '2/4': 'bassChord' }

/** Eighth-note steps in one bar, and steps per counted beat. */
export function barShape(meter: Meter) {
  switch (meter) {
    case '2/4': return { steps: 4, perBeat: 2 }
    case '3/4': return { steps: 6, perBeat: 2 }
    case '6/8': return { steps: 6, perBeat: 3 } // counted in 2 (dotted quarters)
    default: return { steps: 8, perBeat: 2 }
  }
}

/** Seconds per eighth-note step. BPM counts the beat you would clap. */
export function stepSeconds(meter: Meter, bpm: number) {
  return 60 / bpm / barShape(meter).perBeat
}

export function buildBar(p: Pattern, meter: Meter, v: Voicing): Bar {
  const b = v.bass
  const u = [...v.notes].sort((x, y) => x - y)
  const all = u
  const pc = (n: number) => ((n % 12) + 12) % 12
  // Chord tones in the right-hand register, found by their distance from the bass.
  const find = (offsets: number[], fallback: number) => u.find((n) => offsets.includes(pc(n - b))) ?? fallback
  const third = find([3, 4, 2, 5], u[1] ?? u[0]) // sus chords use their 2nd/4th
  const fifth = find([7, 6, 8], u[u.length - 1])
  // The first key above `floor` with the same note name as `note` (keeps a climb smooth).
  const above = (note: number, floor: number) => { let x = floor + 1; while (pc(x) !== pc(note)) x++; return x }
  const rootUp = (() => { let r = b + 12; while (r <= fifth) r += 12; return r })()
  // Never strike the same key twice in one step.
  const n = (notes: number[], vel = 0.42, hold?: number): Step => ({ notes: [...new Set(notes)], vel, hold })
  const rest: Step = { notes: [], vel: 0 }
  const { steps } = barShape(meter)
  const triple = meter === '3/4' || meter === '6/8'
  const fit = (s: Step[]) => Array.from({ length: steps }, (_, i) => s[i % s.length])

  switch (p) {
    case 'p158':
      return { pedal: true, steps: triple
        ? [n([b], 0.6), n([b + 7], 0.36), n([b + 12], 0.4), n([b + 7], 0.34), n([b + 12], 0.36), n([b + 7], 0.32)]
        : fit([n([b], 0.6), n([b + 7], 0.36), n([b + 12], 0.4), n([b + 7], 0.34), n([b], 0.48), n([b + 7], 0.34), n([b + 12], 0.38), n([b + 7], 0.32)]) }
    case 'p15810':
      return { pedal: true, steps: triple
        ? [n([b], 0.6), n([b + 7], 0.36), n([b + 12], 0.4), n([third], 0.42), n([b + 12], 0.36), n([b + 7], 0.32)]
        : fit([n([b], 0.6), n([b + 7], 0.36), n([b + 12], 0.4), n([third], 0.42), n([b], 0.48), n([b + 7], 0.34), n([b + 12], 0.38), n([third], 0.38)]) }
    case 'flow':
      return { pedal: true, steps: triple
        ? [n([b], 0.6), n([b + 7], 0.36), n([third], 0.4), n([fifth], 0.42), n([rootUp], 0.4), n([fifth], 0.34)]
        : fit([n([b], 0.6), n([b + 7], 0.36), n([b + 12], 0.4), n([third], 0.38), n([fifth], 0.4), n([rootUp], 0.42), n([fifth], 0.34), n([b + 12], 0.34)]) }
    case 'alberti':
      return { pedal: true, steps: triple
        ? [n([b], 0.55), n([fifth], 0.34), n([third], 0.38), n([fifth], 0.34), n([third], 0.36), n([fifth], 0.32)]
        : fit([n([b], 0.55), n([fifth], 0.34), n([third], 0.38), n([fifth], 0.34)]) }
    case 'updown':
      return { pedal: true, steps: triple
        ? [n([b], 0.58), n([third], 0.38), n([fifth], 0.4), n([rootUp], 0.42), n([fifth], 0.36), n([third], 0.34)]
        : fit([n([b], 0.58), n([third], 0.38), n([fifth], 0.4), n([rootUp], 0.42), n([fifth], 0.36), n([third], 0.34), n([fifth], 0.36), n([rootUp], 0.38)]) }
    case 'octave': {
      // Ballad bass: low root, the root an octave up, back down, then the chord's 3rd and 5th on top.
      const t3 = above(third, b + 12), t5 = above(fifth, t3)
      return { pedal: true, steps: triple
        ? [n([b], 0.6), rest, n([b + 12], 0.4), n([b], 0.46), n([t3, t5], 0.38), n([b + 12], 0.34)]
        : fit([n([b], 0.6), rest, n([b + 12], 0.4), n([b], 0.46), n([t3, t5], 0.38), n([b + 12], 0.36), n([b], 0.42), n([t3, t5], 0.32)]) }
    }
    case 'sweep': {
      // Rising sweep: low root, a quick 5-1 (16ths), the added 2, then up through the chord
      // into its smooth right-hand notes (`u`, which move little from chord to chord), and
      // back down, so each bar flows into the next chord instead of starting over.
      const nine = b + 14, t3 = above(third, nine), t5 = above(fifth, t3)
      const up = [nine, t3, t5, ...u.filter((x) => x > t5)].slice(0, 5)
      const down = [...up].reverse().slice(1).concat([b + 12, b + 7])
      const line = up.concat(down)
      const slots = triple ? 4 : 6
      const peak = up.length - 1
      const tail = line.slice(0, slots).map((x, i) => n([x], i <= peak ? 0.36 + (0.08 * i) / Math.max(1, peak) : 0.38 - 0.03 * (i - peak)))
      const climb: Step = { notes: [b + 7], vel: 0.36, and: { notes: [b + 12], vel: 0.33 } }
      return { pedal: true, steps: triple ? [n([b], 0.6), climb, ...tail] : [n([b], 0.6), climb, ...tail] }
    }
    case 'bassChord':
      if (meter === '6/8') return { pedal: false, steps: [n([b], 0.58, 3), n(all, 0.32, 0.9), n(all, 0.3, 0.9), n([b + 7], 0.46, 3), n(all, 0.32, 0.9), n(all, 0.3, 0.9)] }
      if (meter === '3/4') return { pedal: false, steps: [n([b], 0.58, 6), rest, n(all, 0.34, 1.6), rest, n(all, 0.32, 1.6), rest] }
      return { pedal: false, steps: fit([n([b], 0.58, 4), rest, n(all, 0.34, 1.6), rest, n([b + 7], 0.48, 4), rest, n(all, 0.32, 1.6), rest]) }
    case 'half':
      if (triple) return { pedal: false, steps: [n([b, ...all], 0.5, 5.8), rest, rest, rest, rest, rest] }
      return { pedal: false, steps: fit([n([b, ...all], 0.5, 3.8), rest, rest, rest, n([b + 12, ...all], 0.38, 3.8), rest, rest, rest]) }
    case 'pop':
      if (meter === '4/4') return { pedal: false, steps: [n([b, ...all], 0.5, 2.6), rest, rest, n([b + 12, ...all], 0.4, 2.6), rest, rest, n(all, 0.38, 1.8), rest] }
      return buildBar('pulse', meter, v)
    case 'pulse':
    default: {
      const per = barShape(meter).perBeat
      return { pedal: false, steps: Array.from({ length: steps }, (_, i) =>
        i === 0 ? n([b, ...all], 0.48, 1.6) : i % per === 0 ? n([b + 12, ...all], 0.4, 1.6) : n(all, 0.28, 1.4)) }
    }
  }
}
