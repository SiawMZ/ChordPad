// Music logic: note names, chord qualities, diatonic chords, numbers and voice leading.

export const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
export const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
// Keys that are normally written with flats.
const FLAT_KEYS = new Set([5, 10, 3, 8, 1]) // F, Bb, Eb, Ab, Db

export type Quality =
  | 'maj' | 'm' | '7' | 'maj7' | 'm7' | 'sus4' | 'sus2' | 'dim' | 'aug' | 'add9' | 'madd9' | '6' | 'm6' | 'm7b5'

export const QUALITIES: Record<Quality, { label: string; intervals: number[] }> = {
  maj: { label: '', intervals: [0, 4, 7] },
  m: { label: 'm', intervals: [0, 3, 7] },
  '7': { label: '7', intervals: [0, 4, 7, 10] },
  maj7: { label: 'maj7', intervals: [0, 4, 7, 11] },
  m7: { label: 'm7', intervals: [0, 3, 7, 10] },
  sus4: { label: 'sus4', intervals: [0, 5, 7] },
  sus2: { label: 'sus2', intervals: [0, 2, 7] },
  dim: { label: 'dim', intervals: [0, 3, 6] },
  aug: { label: 'aug', intervals: [0, 4, 8] },
  add9: { label: 'add9', intervals: [0, 4, 7, 14] },
  madd9: { label: 'm(add9)', intervals: [0, 3, 7, 14] },
  '6': { label: '6', intervals: [0, 4, 7, 9] },
  m6: { label: 'm6', intervals: [0, 3, 7, 9] },
  m7b5: { label: 'm7b5', intervals: [0, 3, 6, 10] },
}

/** Qualities offered in the chord editor, in a sensible order. */
export const EDITOR_QUALITIES: Quality[] = ['maj', 'm', '7', 'maj7', 'm7', 'sus4', 'sus2', 'add9', '6', 'dim', 'aug', 'm7b5']

export type Chord = { root: number; quality: Quality; bass?: number } // root/bass are pitch classes 0–11
export type Mode = 'major' | 'minor'
export type SongKey = { tonic: number; mode: Mode }

const mod12 = (n: number) => ((n % 12) + 12) % 12

export function noteName(pc: number, key: SongKey) {
  const relMajor = key.mode === 'major' ? key.tonic : mod12(key.tonic + 3)
  return (FLAT_KEYS.has(relMajor) ? FLAT_NAMES : SHARP_NAMES)[mod12(pc)]
}

export function chordName(c: Chord, key: SongKey) {
  const base = noteName(c.root, key) + QUALITIES[c.quality].label
  return c.bass !== undefined && c.bass !== c.root ? `${base}/${noteName(c.bass, key)}` : base
}

export function keyName(key: SongKey) {
  return noteName(key.tonic, key) + (key.mode === 'minor' ? 'm' : '')
}

const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11]
const MAJOR_QUALITIES: Quality[] = ['maj', 'm', 'm', 'maj', 'maj', 'm', 'dim']
const MINOR_STEPS = [0, 2, 3, 5, 7, 8, 10]
const MINOR_QUALITIES: Quality[] = ['m', 'dim', 'maj', 'm', 'm', 'maj', 'maj']

/** The 7 chords that belong to a key. */
export function diatonicChords(key: SongKey): Chord[] {
  const steps = key.mode === 'major' ? MAJOR_STEPS : MINOR_STEPS
  const quals = key.mode === 'major' ? MAJOR_QUALITIES : MINOR_QUALITIES
  return steps.map((s, i) => ({ root: mod12(key.tonic + s), quality: quals[i] }))
}

/**
 * Chords a new song starts with: the everyday chords of the key.
 * Major: 1 2m 3m 4 5 6m (the rarely used 7dim is left out).
 * Minor: 1m 3 4m 5 6 7, with a major 5 (E in A minor), as most songs play it.
 */
export function starterChords(key: SongKey): Chord[] {
  const d = diatonicChords(key)
  if (key.mode === 'major') return d.slice(0, 6)
  return [d[0], d[2], d[3], { ...d[4], quality: 'maj' }, d[5], d[6]]
}

/**
 * The chord's number in the key (1–7), as in the numbered system.
 * Numbers are counted from the major scale of the tonic (so in a minor key, 1 = tonic).
 * Chords outside the key get a b or #, for example b7.
 */
export function degreeLabel(root: number, key: SongKey) {
  const interval = mod12(root - key.tonic)
  const steps = key.mode === 'major' ? MAJOR_STEPS : MINOR_STEPS
  const i = steps.indexOf(interval)
  if (i >= 0) return String(i + 1)
  // Not in the scale: name it relative to the major scale.
  const flatIdx = MAJOR_STEPS.indexOf(interval + 1)
  if (flatIdx >= 0) return `b${flatIdx + 1}`
  const sharpIdx = MAJOR_STEPS.indexOf(interval - 1)
  return sharpIdx >= 0 ? `#${sharpIdx + 1}` : '?'
}

export function transposeChord(c: Chord, semis: number): Chord {
  return { ...c, root: mod12(c.root + semis), bass: c.bass === undefined ? undefined : mod12(c.bass + semis) }
}

// ---- Joystick variations ----------------------------------------------------

export type Direction = 'up' | 'down' | 'left' | 'right' | 'up-left' | 'up-right' | 'down-left' | 'down-right'
export const DIRECTIONS: Direction[] = ['up', 'up-right', 'right', 'down-right', 'down', 'down-left', 'left', 'up-left']

/** What a joystick direction does to the chord. */
export type Variation = 'none' | 'seventh' | 'dom7' | 'maj7' | 'six' | 'add9' | 'sus2' | 'sus4' | 'dim' | 'aug' | 'flip' | 'bass3' | 'bass5'

export const VARIATIONS: { id: Variation; label: string; help: string }[] = [
  { id: 'seventh', label: '7', help: 'D → D7, Am → Am7' },
  { id: 'dom7', label: 'dom 7', help: 'always a major-sound 7: Bm → B7' },
  { id: 'maj7', label: 'maj7', help: 'D → Dmaj7, Am → Am7' },
  { id: 'six', label: '6', help: 'D → D6, Am → Am6' },
  { id: 'add9', label: 'add9', help: 'D → Dadd9' },
  { id: 'sus2', label: 'sus2', help: 'D → Dsus2' },
  { id: 'sus4', label: 'sus4', help: 'D → Dsus4' },
  { id: 'dim', label: 'dim', help: 'D → Ddim' },
  { id: 'aug', label: 'aug', help: 'D → Daug' },
  { id: 'flip', label: 'maj/min', help: 'D → Dm, Am → A' },
  { id: 'bass3', label: '/3rd', help: '3rd in the bass: D → D/F#, A → A/C#' },
  { id: 'bass5', label: '/5th', help: '5th in the bass: D → D/A' },
  { id: 'none', label: '–', help: 'does nothing' },
]

export type JoyMap = Record<Direction, Variation>
export const DEFAULT_JOY_MAP: JoyMap = {
  up: 'seventh', 'up-right': 'maj7', right: 'add9', 'down-right': 'sus2',
  down: 'sus4', 'down-left': 'dim', left: 'flip', 'up-left': 'six',
}

export const variationLabel = (v: Variation) => VARIATIONS.find((x) => x.id === v)?.label ?? ''

export const isMinor = (q: Quality) => q === 'm' || q === 'm7' || q === 'm6' || q === 'madd9' || q === 'dim' || q === 'm7b5'

/** Apply a joystick direction to a chord, using the player's direction settings. */
export function vary(c: Chord, dir: Direction | null, map: JoyMap = DEFAULT_JOY_MAP): Chord {
  if (!dir) return c
  const minor = isMinor(c.quality)
  const third = mod12(c.root + (minor ? 3 : c.quality === 'sus2' ? 2 : c.quality === 'sus4' ? 5 : 4))
  const fifth = mod12(c.root + (c.quality === 'dim' || c.quality === 'm7b5' ? 6 : c.quality === 'aug' ? 8 : 7))
  switch (map[dir]) {
    case 'seventh': return { ...c, quality: c.quality === 'dim' ? 'm7b5' : minor ? 'm7' : '7' }
    case 'dom7': return { ...c, quality: '7' }
    case 'maj7': return { ...c, quality: minor ? 'm7' : 'maj7' }
    case 'six': return { ...c, quality: minor ? 'm6' : '6' }
    case 'add9': return { ...c, quality: minor ? 'madd9' : 'add9' }
    case 'sus2': return { ...c, quality: 'sus2' }
    case 'sus4': return { ...c, quality: 'sus4' }
    case 'dim': return { ...c, quality: 'dim' }
    case 'aug': return { ...c, quality: 'aug' }
    case 'flip': return { ...c, quality: minor ? 'maj' : 'm' }
    case 'bass3': return { ...c, bass: third }
    case 'bass5': return { ...c, bass: fifth }
    default: return c
  }
}

// ---- Voice leading ------------------------------------------------------------

/** Pitch classes of the upper notes (the 9th is folded into the octave). */
function upperPitchClasses(c: Chord) {
  return [...new Set(QUALITIES[c.quality].intervals.map((i) => mod12(c.root + i)))]
}

/** All close voicings (each inversion) whose lowest note is within [lo, hi]. */
function candidateVoicings(pcs: number[], lo: number, hi: number): number[][] {
  const out: number[][] = []
  const sorted = [...pcs].sort((a, b) => a - b)
  for (let inv = 0; inv < sorted.length; inv++) {
    const order = [...sorted.slice(inv), ...sorted.slice(0, inv)]
    for (let base = lo; base <= hi; base++) {
      if (mod12(base) !== order[0]) continue
      const v = [base]
      for (let k = 1; k < order.length; k++) {
        let n = v[k - 1] + 1
        while (mod12(n) !== order[k]) n++
        v.push(n)
      }
      out.push(v)
    }
  }
  return out
}

/** How far the hands move from one voicing to the next. */
function movement(prev: number[], next: number[]) {
  // Each new note pairs with the closest old note.
  return next.reduce((sum, n) => sum + Math.min(...prev.map((p) => Math.abs(p - n))), 0)
}

/**
 * Pick the voicing of `c` closest to the previous one, staying near `center`
 * so the hands don't drift up or down over a long song.
 * `center` is a MIDI note (for example 62 = D4).
 */
export function voiceChord(c: Chord, prev: number[] | null, center: number, smooth: boolean) {
  const pcs = upperPitchClasses(c)
  const candidates = candidateVoicings(pcs, center - 9, center + 3)
  let best = candidates[0]
  let bestCost = Infinity
  for (const v of candidates) {
    const mid = (v[0] + v[v.length - 1]) / 2
    const drift = Math.abs(mid - center)
    // Without smoothing: plain root position near the center.
    const cost = smooth && prev
      ? movement(prev, v) + drift * 0.6
      : (mod12(v[0]) === c.root ? 0 : 100) + drift
    if (cost < bestCost) { bestCost = cost; best = v }
  }
  // Bass note: the root (or slash bass) in the octave below the voicing.
  const bassPc = c.bass ?? c.root
  let bass = center - 24
  while (mod12(bass) !== bassPc) bass++
  if (bass > best[0] - 5) bass -= 12
  return { bass, notes: best }
}

// ---- Key strip (Manual mode) -------------------------------------------------------

const DEGREE: Record<number, string> = { 0: '1', 1: 'b9', 2: '9', 3: 'b3', 4: '3', 5: '4', 6: 'b5', 7: '5', 8: '#5', 9: '6', 10: 'b7', 11: '7' }

/**
 * The 8 keys of the strip: the bass and a 5th (or root) above it, then the chord's
 * notes going up. Only chord notes, so nothing can sound wrong.
 */
export function stripKeys(c: Chord, bass: number, count = 8) {
  const pcs = new Set(QUALITIES[c.quality].intervals.map((i) => mod12(c.root + i)))
  const keys: number[] = [bass]
  // Second key: the root or 5th of the chord a little above the bass.
  let second = bass + 5
  while (!(mod12(second) === c.root || mod12(second) === mod12(c.root + 7)) || second === bass) second++
  keys.push(second)
  let n = Math.max(second + 1, bass + 10)
  while (keys.length < count) {
    if (pcs.has(mod12(n))) keys.push(n)
    n++
  }
  return keys.map((midi) => ({ midi, degree: DEGREE[mod12(midi - c.root)] ?? '' }))
}

/**
 * Scale notes for the key strip (melody): 5̣ 6̣ 7̣ 1 2 3 4 5 6 7 1̇, numbered the 简谱 way.
 * Minor songs are numbered from their relative major (la-based), as chord sheets do.
 */
/** The key's seven note names as pitch classes (natural minor for minor keys). */
export function scalePcs(key: SongKey) {
  const steps = key.mode === 'major' ? MAJOR_STEPS : MINOR_STEPS
  return steps.map((s) => mod12(key.tonic + s))
}

export function scaleStripKeys(key: SongKey, octave = 0) {
  const doPc = key.mode === 'major' ? key.tonic : mod12(key.tonic + 3)
  let doMidi = 60 + doPc
  if (doMidi > 66) doMidi -= 12 // keep "1" near middle C
  doMidi += 12 * octave
  // `octave`: -1 = dot below (low), 1 = dot above (high), drawn by the key strip.
  const keys: { midi: number; degree: string; octave: -1 | 0 | 1 }[] = []
  // 5̣ 6̣ 7̣ (below), 1–7, then 1̇
  for (const [i, oct] of [[4, -1], [5, -1], [6, -1], [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [0, 1]] as const) {
    keys.push({ midi: doMidi + MAJOR_STEPS[i] + 12 * oct, degree: String(i + 1), octave: oct })
  }
  return keys
}
