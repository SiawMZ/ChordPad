// "Walk down" bass (下行和聲): for each chord, put the chord note in the bass that
// continues a line stepping down the scale, like a pianist turning D A Bm A G D into
// D A/C# Bm A G D/F#. The chord itself doesn't change, only which of its notes is lowest.
import { QUALITIES, type Chord } from './theory'

const mod12 = (n: number) => ((n % 12) + 12) % 12

/**
 * Which bass the chord gets after `prevBass` (a pitch class, or null at the start).
 * A slash chord the player chose (a joystick direction, or a pad like A/C#) is kept as it is.
 */
export function walkBass(c: Chord, prevBass: number | null): Chord {
  if (c.bass !== undefined || prevBass === null) return c
  const tones = QUALITIES[c.quality].intervals.filter((i) => i < 12).map((i) => mod12(c.root + i))
  // Only the root, 3rd and 5th go in the bass (not a 7th or 6th).
  const candidates = tones.slice(0, 3)
  let best = c.root
  let bestScore = Infinity
  for (const pc of candidates) {
    const down = mod12(prevBass - pc) // semitones down from the last bass
    const isRoot = pc === c.root
    let score
    if (down === 1 || down === 2) score = 0 // one step down: the line goes on
    else if (isRoot) score = 2 // otherwise the root is the safe choice
    else if (down === 10 || down === 11 || down === 0) score = 3 // a step up, or the same note
    else score = 5 // a leap to a 3rd or 5th sounds like a wrong note
    if (score < bestScore) { bestScore = score; best = pc }
  }
  return best === c.root ? c : { ...c, bass: best }
}

/** The bass in the octave nearest the last one, so a walk keeps going down instead of jumping up. */
export function nearestBass(bass: number, prev: number | null, lo: number, hi: number) {
  // A new line starts high, so it has room to walk down about an octave without jumping.
  if (prev === null) return bass + 12 <= hi ? bass + 12 : bass
  let b = bass
  while (b - prev > 6) b -= 12
  while (prev - b > 6) b += 12
  if (b < lo) b += 12
  if (b > hi) b -= 12
  return b
}
