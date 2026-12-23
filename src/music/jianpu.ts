// Number notation (简谱) for a section's melody, typed as plain text.
//   1–7 notes in the song's key, 0 a rest
//   1' or 1̇ high (dot above), 1, or 1̣ low (dot below); repeat for two octaves
//   #4 sharp, b7 flat
//   -  hold one more beat
//   1_ eighth, 1__ sixteenth (one or two underlines); 1. dotted
//   |  bar line (ignored)
import type { SongKey } from './theory'

export type MelodyNote = { midi: number | null; start: number; len: number } // start and len in beats; null = rest
export type Melody = { notes: MelodyNote[]; beats: number; unknown: string[] }

const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11]
const DOT_ABOVE = '̇'
const DOT_BELOW = '̣'

/** The key's "1" (do) near middle C, plus `octave` octaves. Minor keys use the relative major's 1 (6 = la). */
export function doMidi(key: SongKey, octave = 0) {
  const doPc = key.mode === 'major' ? key.tonic : (key.tonic + 3) % 12
  let m = 60 + doPc
  if (m > 66) m -= 12
  return m + 12 * octave
}

export function parseJianpu(text: string, key: SongKey, octave = 0): Melody {
  const base = doMidi(key, octave)
  const notes: MelodyNote[] = []
  const unknown: string[] = []
  let beat = 0
  let i = 0
  const s = text.normalize('NFD')
  while (i < s.length) {
    const ch = s[i]
    if (/\s|\|/.test(ch)) { i++; continue }
    if (ch === '-') {
      // Hold: the last note (or rest) rings one more beat.
      const last = notes[notes.length - 1]
      if (last) last.len += 1
      beat += 1
      i++
      continue
    }
    let shift = 0
    let j = i
    if (s[j] === '#' || s[j] === '♯') { shift = 1; j++ } else if (s[j] === 'b' || s[j] === '♭') { shift = -1; j++ }
    const d = s[j]
    if (!d || !/[0-7]/.test(d)) {
      // Not a note: skip to the next space so one typo is reported once.
      let k = i
      while (k < s.length && !/\s|\|/.test(s[k])) k++
      unknown.push(s.slice(i, k))
      i = k
      continue
    }
    j++
    let oct = 0
    let len = 1
    for (;;) {
      const c = s[j]
      if (c === "'" || c === '^' || c === DOT_ABOVE) { oct++; j++ }
      else if (c === ',' || c === DOT_BELOW) { oct--; j++ }
      else if (c === '_') { len /= 2; j++ }
      else break
    }
    if (s[j] === '.') { len *= 1.5; j++ }
    const deg = Number(d)
    const midi = deg === 0 ? null : base + MAJOR_STEPS[deg - 1] + shift + 12 * oct
    notes.push({ midi, start: beat, len })
    beat += len
    i = j
  }
  return { notes, beats: beat, unknown }
}
