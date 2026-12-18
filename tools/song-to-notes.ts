// Turns a song file into the notes the app would play if you tapped each chord on
// its beat. Uses the app's own chord, voice-leading and pattern code.
// Run: node tools/song-to-notes.ts songs/<song>.json > out.json
import { readFileSync } from 'node:fs'
import { voiceChord, type Chord, type Quality } from '../src/music/theory.ts'
import { buildBar, stepSeconds, type Meter, type Pattern } from '../src/audio/patterns.ts'

type Section = { name: string; part: string; then?: string[][]; style: 'arpeggio' | 'block'; pattern?: Pattern; sound: 'piano' | 'layer'; ritardando?: boolean }
type Song = { bpm: number; meter: Meter; parts: Record<string, string[][]>; arrangement: Section[] }
type Note = { t: number; midi: number; vel: number; end: number; fade: number; kind: 'piano' | 'pad'; attack?: number }

const PC: Record<string, number> = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 }
const QUAL: Record<string, Quality> = { '': 'maj', m: 'm', '7': '7', maj7: 'maj7', m7: 'm7', sus4: 'sus4', sus2: 'sus2', dim: 'dim', aug: 'aug', add9: 'add9', '6': '6' }

function parse(name: string): Chord {
  const [main, slash] = name.split('/')
  const m = main.match(/^([A-G][#b]?)(.*)$/)!
  return { root: PC[m[1]], quality: QUAL[m[2]], bass: slash ? PC[slash] : undefined }
}

const song: Song = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const notes: Note[] = []
const sections: { name: string; t: number }[] = []
let t = 0.5
let prev: number[] | null = null
// Randomness is seeded so the recording is the same every time.
let seed = 7
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

for (const sec of song.arrangement) {
  sections.push({ name: sec.name, t })
  const bars = [...song.parts[sec.part], ...(sec.then ?? [])]
  bars.forEach((bar, bi) => {
    // Ending slows down over its bars.
    const slow = sec.ritardando ? 1 + (bi / bars.length) * 0.35 : 1
    const bpm = song.bpm / slow
    const beat = 60 / bpm
    const chordBeats = 4 / bar.length
    bar.forEach((name) => {
      const c = parse(name)
      const v = voiceChord(c, prev, 62, true)
      prev = v.notes
      const start = t
      const dur = chordBeats * beat
      const last = sec === song.arrangement[song.arrangement.length - 1] && bi === bars.length - 1
      const end = last ? start + dur + 4 : start + dur
      if (sec.sound === 'layer') for (const m of v.notes) notes.push({ t: start, midi: m, vel: 0.2, end, fade: 0.6, kind: 'pad', attack: 0.35 })
      if (sec.style === 'block') {
        // Same as a Block tap: bass + chord, ringing until the next chord.
        notes.push({ t: start, midi: v.bass, vel: 0.6, end, fade: last ? 3 : 0.9, kind: 'piano' })
        for (const m of v.notes) notes.push({ t: start, midi: m, vel: 0.42, end, fade: last ? 3 : 0.9, kind: 'piano' })
      } else {
        // Same as an Arpeggio tap: the pattern restarts with the tap as beat 1.
        const { steps, pedal } = buildBar(sec.pattern!, song.meter, v)
        const stepSec = stepSeconds(song.meter, bpm)
        for (let i = 0; start + i * stepSec < start + dur - 0.001; i++) {
          const st = steps[i % steps.length]
          const at = start + i * stepSec + (i % 2 === 0 ? 0 : rand() * 0.012)
          for (const m of st.notes) {
            const own = pedal ? end : Math.min(end, at + stepSec * (st.hold ?? 1.6))
            notes.push({ t: at, midi: m, vel: st.vel * (0.92 + rand() * 0.16), end: own, fade: own === end ? 0.15 : 0.25, kind: 'piano' })
          }
        }
      }
      t += dur
    })
  })
}
console.log(JSON.stringify({ length: t + 5, sections, notes }))
