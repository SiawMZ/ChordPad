// Lyrics with chords, in either of two formats, one line of the song per line:
//   [D]晨光初[A]现 [Bm]轻声祷[D]告          (chords in brackets)
// or chords on their own line above the words, as most chord sheets print them:
//   D       A    Bm      D
//   晨光初现 轻声祷告
// Each chord starts a segment of words. The chords, in order and with repeats in a row
// counted once, are the section's chord order, so the lyrics follow the next-chord reminder.
import { readChord } from './chordText'
import { sameChord } from './cue'
import { chordName, transposeChord, type Chord, type SongKey } from './theory'

/** `idx`: the chord's place in the chord order (-1 for words before a line's first chord). */
export type LyricSeg = { chord: Chord | null; label: string; text: string; idx: number }
export type Lyrics = { lines: LyricSeg[][]; order: Chord[]; unknown: string[] }

const C_MAJOR: SongKey = { tonic: 0, mode: 'major' }
const BAR = /^[|｜:]+$/

/** A line made only of chords (and bar lines), like `D   A/C#   Bm`. */
function isChordLine(line: string, key: SongKey): boolean {
  if (line.includes('[')) return false
  const toks = line.trim().split(/\s+/).filter((t) => t && !BAR.test(t))
  return toks.length > 0 && toks.every((t) => readChord(t, key) !== null)
}

/** Chinese characters and full-width punctuation take two columns, like in a chord sheet. */
const wide = (ch: string) => /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/.test(ch)

/** Put the chords of a chord line into the words below it, as brackets. */
function mergeLine(chordLine: string, words: string): string {
  const chars = [...words.replace(/\t/g, '    ').trimEnd()]
  const starts: number[] = []
  let col = 0
  for (const ch of chars) { starts.push(col); col += wide(ch) ? 2 : 1 }
  const marks: { col: number; tok: string }[] = []
  for (const m of chordLine.replace(/\t/g, '    ').matchAll(/\S+/g)) if (!BAR.test(m[0])) marks.push({ col: m.index ?? 0, tok: m[0] })
  if (!chars.length) return marks.map((m) => `[${m.tok}]`).join('')
  // Sheets typed in a phone or web font rarely line up in columns. If the chords run past
  // the end of the words, squeeze them so the last chord lands on the last character.
  const lastCol = marks[marks.length - 1].col
  const lastStart = starts[starts.length - 1]
  const scale = lastCol > lastStart ? lastStart / lastCol : 1
  const at: number[] = []
  for (const m of marks) {
    const c = m.col * scale
    let i = starts.findIndex((_, k) => c < (k + 1 < starts.length ? starts[k + 1] : col))
    if (i < 0) i = chars.length
    // Two chords never share one character while there are characters left.
    if (at.length && i <= at[at.length - 1]) i = Math.min(at[at.length - 1] + 1, chars.length)
    at.push(i)
  }
  let out = ''
  let from = 0
  marks.forEach((m, k) => { out += chars.slice(from, at[k]).join('') + `[${m.tok}]`; from = at[k] })
  return out + chars.slice(from).join('')
}

/** Turn chord lines above words into the bracket format; bracket lines pass through. */
function toBrackets(text: string, key: SongKey): string {
  const src = text.split(/\r?\n/)
  const out: string[] = []
  for (let i = 0; i < src.length; i++) {
    const line = src[i]
    if (!isChordLine(line, key)) { out.push(line); continue }
    const next = src[i + 1]
    if (next !== undefined && next.trim() && !isChordLine(next, key) && !next.includes('[')) {
      out.push(mergeLine(line, next))
      i++
    } else out.push(mergeLine(line, ''))
  }
  return out.join('\n')
}

/** Is this lyrics with chords (brackets, or a chord line above words) rather than a plain list of chords? */
export function hasLyrics(text: string, key: SongKey = C_MAJOR): boolean {
  if (/\[[^\]]+\]/.test(text)) return true
  const src = text.split(/\r?\n/)
  return src.some((l, i) => isChordLine(l, key) && !!src[i + 1]?.trim() && !isChordLine(src[i + 1], key))
}

export function parseLyrics(text: string, key: SongKey): Lyrics {
  const lines: LyricSeg[][] = []
  const order: Chord[] = []
  const unknown: string[] = []
  for (const raw of toBrackets(text, key).split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const segs: LyricSeg[] = []
    const re = /\[([^\]]*)\]/g
    let last = 0
    let pending: { chord: Chord | null; label: string } | null = null
    const close = (end: number) => {
      const words = line.slice(last, end)
      if (pending) segs.push({ ...pending, text: words, idx: -1 })
      else if (words.trim()) segs.push({ chord: null, label: '', text: words, idx: -1 })
    }
    for (let m = re.exec(line); m; m = re.exec(line)) {
      close(m.index)
      const label = m[1].trim()
      const chord = readChord(label, key)
      if (!chord && label) unknown.push(label)
      pending = { chord, label }
      last = m.index + m[0].length
    }
    close(line.length)
    if (segs.length) lines.push(segs)
  }
  // Number the chords: a chord the same as the one before keeps its place.
  let prev: Chord | null = null
  for (const seg of lines.flat()) {
    if (!seg.chord) continue
    if (!prev || !sameChord(prev, seg.chord)) order.push(seg.chord)
    prev = seg.chord
    seg.idx = order.length - 1
  }
  return { lines, order, unknown }
}

/** Move the chords to a new key, in brackets or on chord lines (keeping each chord's column).
 * Number chords (1, 5/7) stay as they are. */
export function transposeLyrics(text: string, key: SongKey, semis: number): string {
  const to: SongKey = { ...key, tonic: (((key.tonic + semis) % 12) + 12) % 12 }
  const move = (label: string) => {
    if (/^\s*[1-7]/.test(label)) return null
    const c = readChord(label, key)
    return c ? chordName(transposeChord(c, semis), to) : null
  }
  return text.split(/(\r?\n)/).map((line) => {
    if (!isChordLine(line, key)) return line.replace(/\[([^\]]*)\]/g, (whole, label: string) => { const n = move(label); return n ? `[${n}]` : whole })
    let out = ''
    for (const m of line.matchAll(/\S+/g)) {
      const tok = move(m[0]) ?? m[0]
      const gap = (m.index ?? 0) - out.length
      out += ' '.repeat(out && gap < 1 ? 1 : Math.max(gap, 0)) + tok
    }
    return out
  }).join('')
}
