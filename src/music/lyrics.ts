// Lyrics with chords in brackets, one line of the song per line:
//   [D]晨光初[A]现 [Bm]轻声祷[D]告
// Each chord starts a segment of words. The chords, in order and with repeats in a row
// counted once, are the section's chord order, so the lyrics follow the next-chord reminder.
import { readChord } from './chordText'
import { sameChord } from './cue'
import { chordName, transposeChord, type Chord, type SongKey } from './theory'

/** `idx`: the chord's place in the chord order (-1 for words before a line's first chord). */
export type LyricSeg = { chord: Chord | null; label: string; text: string; idx: number }
export type Lyrics = { lines: LyricSeg[][]; order: Chord[]; unknown: string[] }

/** Does this text use the bracket format (rather than a plain list of chords)? */
export const hasLyrics = (text: string) => /\[[^\]]+\]/.test(text)

export function parseLyrics(text: string, key: SongKey): Lyrics {
  const lines: LyricSeg[][] = []
  const order: Chord[] = []
  const unknown: string[] = []
  for (const raw of text.split(/\r?\n/)) {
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

/** Move the bracketed chords to a new key. Number chords (1, 5/7) stay as they are. */
export function transposeLyrics(text: string, key: SongKey, semis: number): string {
  const to: SongKey = { ...key, tonic: (((key.tonic + semis) % 12) + 12) % 12 }
  return text.replace(/\[([^\]]*)\]/g, (whole, label: string) => {
    if (/^\s*[1-7]/.test(label)) return whole
    const c = readChord(label, key)
    return c ? `[${chordName(transposeChord(c, semis), to)}]` : whole
  })
}
