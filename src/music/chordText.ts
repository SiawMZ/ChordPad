// Paste chords: turn a typed or copied chord sheet into a song.
//
//   Title: 把冷漠变成爱          (optional; otherwise the first plain line)
//   Key: D   or   1=D           (optional; guessed from the chords if missing)
//   4/4   BPM 72                 (optional)
//   [Verse]                      (section names: brackets, a colon, or a known name)
//   D  A/C#  Bm  G
//   Chorus: G A D Bm             (a name and chords on one line also works)
//
// Number chords (1 4 5 6m, 5/7) work when the key is given. Lyric lines are skipped.
// Each section gets up to 8 pads; chord colours (D7, Dsus4, D/F#) go on the joystick.
import { METERS, type Meter } from '../audio/patterns'
import { ARROWS, collapseRepeats, sameChord } from './cue'
import {
  DEFAULT_JOY_MAP, DIRECTIONS, VARIATIONS, chordName, diatonicChords, vary,
  type Chord, type Direction, type JoyMap, type Quality, type SongKey, type Variation,
} from './theory'

export type PastedSection = { name: string; chords: Chord[]; hints: string[]; order: Chord[] }
export type PastedSong = {
  name: string
  key: SongKey
  keyGuessed: boolean
  meter: Meter
  bpm: number
  joyMap: JoyMap
  sections: PastedSection[]
  notes: string[] // things the player should know (a chord left out, a key guessed…)
}

const MAX_PADS = 8
const mod12 = (n: number) => ((n % 12) + 12) % 12
const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

// Chord suffixes people write, and the closest sound the app has.
const SUFFIX: Record<string, Quality> = {
  '': 'maj', maj: 'maj', M: 'maj', '5': 'maj',
  m: 'm', min: 'm', mi: 'm', '-': 'm',
  '7': '7', '9': '7', '11': '7', '13': '7', '7sus4': 'sus4', '7sus': 'sus4',
  maj7: 'maj7', M7: 'maj7', ma7: 'maj7', maj9: 'maj7', M9: 'maj7', 'Δ': 'maj7', 'Δ7': 'maj7',
  m7: 'm7', min7: 'm7', m9: 'm7', m11: 'm7', '-7': 'm7',
  sus: 'sus4', sus4: 'sus4', '4': 'sus4',
  sus2: 'sus2', '2': 'sus2',
  add9: 'add9', add2: 'add9', '(add9)': 'add9',
  madd9: 'madd9', madd2: 'madd9', 'm(add9)': 'madd9',
  '6': '6', '69': '6', m6: 'm6',
  dim: 'dim', dim7: 'dim', o: 'dim', o7: 'dim', '°': 'dim', '°7': 'dim',
  aug: 'aug', '+': 'aug',
  m7b5: 'm7b5', 'm7-5': 'm7b5', 'ø': 'm7b5', 'ø7': 'm7b5',
}
const accidental = (a: string) => (a === '#' || a === '♯' ? 1 : a === 'b' || a === '♭' ? -1 : 0)

function letterChord(tok: string): Chord | null {
  const m = /^([A-G])([#b♯♭]?)([^/]*)(?:\/([A-G])([#b♯♭]?))?$/.exec(tok)
  if (!m) return null
  const quality = SUFFIX[m[3]]
  if (!quality) return null
  const root = mod12(LETTERS[m[1]] + accidental(m[2]))
  const c: Chord = { root, quality }
  if (m[4]) { const bass = mod12(LETTERS[m[4]] + accidental(m[5])); if (bass !== root) c.bass = bass }
  return c
}

function numberChord(tok: string, key: SongKey): Chord | null {
  const m = /^([#b♯♭]?)([1-7])([^/]*)(?:\/([#b♯♭]?)([1-7]))?$/.exec(tok)
  if (!m) return null
  const scale = diatonicChords(key)
  const deg = Number(m[2]) - 1
  const root = mod12(scale[deg].root + accidental(m[1]))
  // A bare number takes the key's own chord (6 = 6m in a major key), like the number system.
  const quality = m[3] === '' ? (m[1] ? 'maj' : scale[deg].quality) : SUFFIX[m[3]]
  if (!quality) return null
  const c: Chord = { root, quality }
  if (m[5]) { const bass = mod12(scale[Number(m[5]) - 1].root + accidental(m[4])); if (bass !== root) c.bass = bass }
  return c
}

function parseKey(s: string): SongKey | null {
  const m = /^([A-G])([#b♯♭]?)(m|min|minor)?$/i.exec(s.trim())
  if (!m) return null
  return { tonic: mod12(LETTERS[m[1].toUpperCase()] + accidental(m[2])), mode: m[3] ? 'minor' : 'major' }
}

// Tokens that sit on chord lines but aren't chords: bar lines, repeats, "no chord".
const FILLER = /^(\||\|\||-|–|—|\/|\.{1,3}|%|N\.?C\.?|\|\|:|:\|\||x\d+|\(x\d+\)|\[x\d+\]|×\d+)$/i
const SECTION_WORDS = /^(intro|verse|pre-?chorus|chorus|bridge|interlude|instrumental|tag|ending|outro|end|coda|refrain|前奏|主歌|副歌|桥段|間奏|间奏|尾奏|结尾|結尾|A段|B段|C段)\s*\d*$/i

type Line = { header?: string; tokens: string[] }

function splitLine(raw: string): Line {
  const line = raw.replace(/[（]/g, '(').replace(/[）]/g, ')').replace(/：/g, ':').trim()
  // [Verse] D G   or   【副歌】   or   Verse 1: D G
  let m = /^[[【]([^\]】]{1,20})[\]】]\s*(.*)$/.exec(line)
  if (!m) {
    const c = /^([^:]{1,20}):\s*(.*)$/.exec(line)
    // "Verse: D G" is a header; any other "something:" line is left alone.
    if (c && SECTION_WORDS.test(c[1].trim())) m = c
  }
  if (m) return { header: m[1].trim(), tokens: tokenize(m[2]) }
  if (SECTION_WORDS.test(line)) return { header: line, tokens: [] }
  return { tokens: tokenize(line) }
}
const tokenize = (s: string) => s.split(/[\s|,，、]+/).map((t) => t.replace(/^\((.*)\)$/, '$1')).filter(Boolean)

/** The chord family a pad stands for: its root, and major, minor or diminished. */
function core(c: Chord): Chord {
  const q: Quality = ['m', 'm7', 'm6', 'madd9'].includes(c.quality) ? 'm' : ['dim', 'm7b5'].includes(c.quality) ? 'dim' : 'maj'
  return { root: c.root, quality: q }
}
const coreId = (c: Chord) => `${c.root}${core(c).quality}`
const chordId = (c: Chord) => `${c.root}${c.quality}/${c.bass ?? c.root}`

/** Which joystick colours turn `pad` into `target`. */
function variationsFor(pad: Chord, target: Chord): Variation[] {
  return VARIATIONS.map((v) => v.id).filter((v) => v !== 'none' && sameChord(vary(pad, 'up', { ...DEFAULT_JOY_MAP, up: v }), target))
}

/** Score how well a key fits the chords: chords in the key, and the first and last chord being home. */
function guessKey(chords: Chord[]): SongKey {
  let best: SongKey = { tonic: 0, mode: 'major' }
  let bestScore = -1
  for (const mode of ['major', 'minor'] as const) {
    for (let tonic = 0; tonic < 12; tonic++) {
      const key = { tonic, mode }
      const inKey = diatonicChords(key).map((c) => coreId(c))
      let score = chords.filter((c) => inKey.includes(coreId(c))).length * 2
      const home = coreId({ root: tonic, quality: mode === 'major' ? 'maj' : 'm' })
      if (coreId(chords[0]) === home) score += 3
      if (coreId(chords[chords.length - 1]) === home) score += 2
      if (mode === 'minor') score -= 0.5 // a tie goes to major, as most worship songs are
      if (score > bestScore) { bestScore = score; best = key }
    }
  }
  return best
}

export function parseChordText(text: string): PastedSong {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const notes: string[] = []
  let name = ''
  let key: SongKey | null = null
  let meter: Meter = '4/4'
  let bpm = 80

  // First pass: song details (title, key, time, tempo) so number chords can be read.
  const body: string[] = []
  for (const line of lines) {
    let rest = line
    const t = /^(?:title|song|歌名|曲名)\s*[:：]\s*(.+)$/i.exec(rest)
    if (t) { name = t[1].trim(); continue }
    const k = /(?:^|\s)(?:key|调|調)\s*(?:of)?\s*[:：=]?\s*([A-G][#b♯♭]?(?:m(?:in(?:or)?)?)?)(?=\s|$|[,，])/i.exec(rest)
      ?? /(?:^|\s)1\s*=\s*([A-G][#b♯♭]?)(?=\s|$|[,，])/.exec(rest)
      ?? /(?:^|\s)([A-G][#b♯♭]?m?)\s*(?:调|調|大调|小调)/.exec(rest)
    if (k) { key = parseKey(k[1]) ?? key; rest = rest.replace(k[0], ' ') }
    const mt = /(?:^|\s)(2\/4|3\/4|4\/4|6\/8)(?=\s|$|[,，])/.exec(rest)
    if (mt) { meter = mt[1] as Meter; rest = rest.replace(mt[0], ' ') }
    const b = /(?:bpm|tempo|速度|♩\s*=|♩=)\s*[:：=]?\s*(\d{2,3})/i.exec(rest) ?? /(\d{2,3})\s*bpm/i.exec(rest)
    if (b) { bpm = Math.min(200, Math.max(40, Number(b[1]))); rest = rest.replace(b[0], ' ') }
    if (rest.trim() && rest.trim() !== line.trim()) body.push(rest.trim())
    else if (rest === line) body.push(line)
  }

  // Second pass: sections and chord lines. Lyric lines are skipped.
  const readWith = (k: SongKey | null) => {
    const sections: { name: string; chords: Chord[] }[] = []
    const unknown = new Set<string>()
    let current: { name: string; chords: Chord[] } | null = null
    let firstPlain = ''
    const open = (n: string) => {
      const found = sections.find((s) => s.name.toLowerCase() === n.toLowerCase())
      current = found ?? { name: n.slice(0, 20), chords: [] }
      if (!found) sections.push(current)
    }
    for (const line of body) {
      const { header, tokens } = splitLine(line)
      if (header) open(header)
      const words = tokens.filter((t) => !FILLER.test(t))
      if (!words.length) continue
      const read = words.map((w) => letterChord(w) ?? (k ? numberChord(w, k) : null))
      const hits = read.filter((c): c is Chord => c !== null)
      // A chord line is mostly chords; otherwise it's lyrics or a title.
      if (hits.length / words.length < 0.6) {
        if (!header && !firstPlain && !sections.length) firstPlain = line
        continue
      }
      words.forEach((w, i) => { if (!read[i]) unknown.add(w) })
      if (!current) open('Main')
      current!.chords.push(...hits)
    }
    return { sections: sections.filter((s) => s.chords.length), unknown, firstPlain }
  }

  let read = readWith(key)
  const keyGuessed = !key
  if (!key) {
    const all = read.sections.flatMap((s) => s.chords)
    if (!all.length) throw new Error('No chords found. Put chords on their own lines, like: D  A/C#  Bm  G')
    key = guessKey(all)
    read = readWith(key) // number chords can be read now
  }
  if (!read.sections.length) throw new Error('No chords found. Put chords on their own lines, like: D  A/C#  Bm  G')
  if (read.unknown.size) notes.push(`Skipped (not read as chords): ${[...read.unknown].slice(0, 8).join(' ')}`)
  if (!name) name = read.firstPlain.slice(0, 60) || 'Pasted song'

  // Pads: one per chord family, in the order they first appear; the plain chord if
  // the sheet uses it, otherwise the form used most.
  const sectionPads = read.sections.map((sec) => {
    const groups = new Map<string, Chord[]>()
    for (const c of sec.chords) groups.set(coreId(c), [...(groups.get(coreId(c)) ?? []), c])
    let ids = [...groups.keys()]
    if (ids.length > MAX_PADS) {
      const keep = [...ids].sort((a, b) => groups.get(b)!.length - groups.get(a)!.length).slice(0, MAX_PADS)
      const dropped = ids.filter((id) => !keep.includes(id))
      notes.push(`${sec.name} uses more than ${MAX_PADS} chords; left out: ${dropped.map((id) => chordName(groups.get(id)![0], key!)).join(' ')}. Split it into two sections.`)
      ids = ids.filter((id) => keep.includes(id))
    }
    const pads = ids.map((id) => {
      const forms = groups.get(id)!
      const plain = forms.find((c) => sameChord(c, core(c)))
      if (plain) return plain
      const count = new Map<string, number>()
      forms.forEach((c) => count.set(chordId(c), (count.get(chordId(c)) ?? 0) + 1))
      return forms.reduce((a, b) => ((count.get(chordId(b)) ?? 0) > (count.get(chordId(a)) ?? 0) ? b : a))
    })
    // Other forms of a pad's chord, to reach with the joystick.
    const targets = new Map<string, { pad: Chord; target: Chord; uses: number }>()
    for (const c of sec.chords) {
      const pad = pads.find((p) => coreId(p) === coreId(c))
      if (!pad || sameChord(pad, c)) continue
      const id = chordId(c)
      const t = targets.get(id)
      if (t) t.uses++
      else targets.set(id, { pad, target: c, uses: 1 })
    }
    return { name: sec.name, pads, targets: [...targets.values()] }
  })

  // Joystick: keep the usual directions, and swap in colours the song needs for ones it doesn't use.
  const joyMap: JoyMap = { ...DEFAULT_JOY_MAP }
  const all = sectionPads.flatMap((s) => s.targets).sort((a, b) => b.uses - a.uses)
  const needed = new Set<Variation>()
  for (const t of all) {
    const opts = variationsFor(t.pad, t.target)
    const have = opts.find((v) => Object.values(joyMap).includes(v))
    if (have) needed.add(have)
  }
  const SWAP_ORDER: Direction[] = ['up-left', 'down-left', 'left', 'right', 'down-right', 'up-right', 'down', 'up']
  for (const t of all) {
    const opts = variationsFor(t.pad, t.target)
    if (!opts.length || opts.some((v) => Object.values(joyMap).includes(v))) continue
    const free = SWAP_ORDER.find((d) => !needed.has(joyMap[d]))
    if (!free) continue
    joyMap[free] = opts[0]
    needed.add(opts[0])
  }

  // Chords the joystick can't make get their own pad when there's room.
  const sections: PastedSection[] = sectionPads.map((s) => {
    const pads = [...s.pads]
    const hints: string[] = []
    for (const t of s.targets) {
      const dir = DIRECTIONS.find((d) => sameChord(vary(t.pad, d, joyMap), t.target))
      if (dir) {
        hints.push(`${chordName(t.target, key!)} = ${chordName(t.pad, key!)} + ${ARROWS[dir]}`)
      } else if (pads.length < MAX_PADS) {
        pads.push(t.target)
      } else {
        notes.push(`${s.name}: no room for ${chordName(t.target, key!)}; play ${chordName(t.pad, key!)} instead.`)
      }
    }
    return { name: s.name, chords: pads, hints, order: collapseRepeats(read.sections.find((x) => x.name === s.name)!.chords) }
  })

  if (keyGuessed) notes.unshift(`Key not given; guessed ${chordName({ root: key.tonic, quality: key.mode === 'major' ? 'maj' : 'm' }, key)}. Add a line like "Key: D" to set it.`)
  if (!METERS.includes(meter)) meter = '4/4'
  return { name, key, keyGuessed, meter, bpm, joyMap, sections, notes }
}

/** A typed chord order, like "D A/C# Bm G" or "1 5/7 6m 4". Returns the chords and any words not read. */
/** One chord written as letters (D, A/C#, Bm7) or numbers (1, 5/7, 6m) in `key`, or null. */
export function readChord(tok: string, key: SongKey): Chord | null {
  const t = tok.trim().replace(/[（]/g, '(').replace(/[）]/g, ')')
  return letterChord(t) ?? numberChord(t, key)
}

export function parseChordList(text: string, key: SongKey): { chords: Chord[]; unknown: string[] } {
  const chords: Chord[] = []
  const unknown: string[] = []
  for (const w of tokenize(text.replace(/[（]/g, '(').replace(/[）]/g, ')'))) {
    if (FILLER.test(w) || w === '→' || w === '->') continue
    const c = letterChord(w) ?? numberChord(w, key)
    if (c) chords.push(c)
    else unknown.push(w)
  }
  return { chords, unknown }
}
