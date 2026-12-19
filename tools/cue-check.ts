// Checks the next-chord reminder: chord order from pasted text and examples, and tap following.
import { parseChordText } from '../src/music/chordText'
import { advance, targetFor, type Cue } from '../src/music/cue'
import { chordName } from '../src/music/theory'
import { EXAMPLES, parsePreset } from '../src/state/presets'

const p = parseChordText('Key: D\n[Verse]\nD A/C# Bm D/A\nG D/F# Em A7\n[Chorus]\nD D F#m G\nG A7 F#m B7')
for (const s of p.sections) console.log('pasted', s.name, '|', s.order.map((c) => chordName(c, p.key)).join(' '))
const song = parsePreset(EXAMPLES[0].json)
const v = song.sections[1]
const name = (c: typeof v.chords[0]) => chordName(c, song.key)
console.log('example verse |', v.order!.map(name).join(' '))
console.log('played as     |', v.order!.map((c) => { const t = targetFor(c, v.chords, song.joyMap)!; return name(v.chords[t.slot]) + (t.dir ? '+' + t.dir : '') }).join(' '))
let cue: Cue = { next: 0, now: null }
const tap = (n: string) => {
  const c = v.order!.find((x) => name(x) === n)!
  const t = targetFor(c, v.chords, song.joyMap)!
  cue = advance(v.order!, v.chords, song.joyMap, cue, t.slot, c)
  return `${n}→next ${name(v.order![cue.next])}(${cue.next})`
}
console.log([tap('D'), tap('D'), tap('A/C#'), tap('D/A'), tap('G'), tap('Em')].join(', '))
