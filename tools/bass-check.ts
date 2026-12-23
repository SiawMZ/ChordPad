// Checks the "Walk down" bass against the PianoThinking Space 恩典之路 lesson (YouTube yMNcAco2etA).
// Run: npx tsx tools/bass-check.ts < /dev/null
import { walkBass } from '../src/music/bassWalk'
import type { Chord, Quality } from '../src/music/theory'

let failed = 0
const ok = (cond: boolean, msg: string) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) failed++ }
const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
const parse = (s: string): Chord => {
  const m = /^([A-G][#b]?)(m?)$/.exec(s)!
  const root = NAMES.findIndex((n) => n === m[1]) >= 0 ? NAMES.indexOf(m[1]) : NAMES.indexOf(m[1].replace('#', '') ) + 1
  return { root, quality: (m[2] ? 'm' : 'maj') as Quality }
}
const walk = (line: string) => {
  let prev: number | null = null
  return line.split(' ').map((s) => {
    const c = walkBass(parse(s), prev)
    prev = c.bass ?? c.root
    return NAMES[prev]
  })
}

// The video's "before" chords (key F): F C | Dm C | Bb F | Bb C | F
// Its "after" bass line: F E | D C | Bb A | G C | F (G comes from swapping Bb for Gm7, which we don't do).
const got = walk('F C Dm C Bb F Bb C F')
const want = ['F', 'E', 'D', 'C', 'Bb', 'A', 'G', 'C', 'F']
const same = got.filter((n, i) => n === want[i]).length
console.log('video bass :', want.join(' '))
console.log('walk down  :', got.join(' '))
ok(same >= 8, `matches the video's bass at ${same} of 9 chords (pass: 8; the 7th is the video's chord swap)`)

// The same in D, as in our 恩典之路 file: D A Bm A G D G A D -> D C# B A G F# G A D.
ok(walk('D A Bm A G D G A D').join(' ') === 'D C# B A G F# G A D', `in D: ${walk('D A Bm A G D G A D').join(' ')}`)
// The chorus line from the Ultimate Guitar chart: D A Bm D G D Em G A D.
const chorus = walk('D A Bm D G D Em G A D')
console.log('chorus     :', chorus.join(' '))
ok(chorus.join(' ') === 'D C# B A G F# E D C# D', 'chorus walks D C# B A G F# E D C# and lands on D')
// The last chord after its dominant goes to the root, not D/A.
ok(walk('G A D').at(-1) === 'D', 'V to I ends on the root')
// The first chord, and chords with no step down available, keep their root.
ok(walk('D')[0] === 'D' && walk('D G')[1] === 'G', 'first chord and a 4th up keep the root')
// A slash chord the player chose stays.
ok(walkBass({ root: 9, quality: 'maj', bass: 4 }, 2).bass === 4, 'a chosen slash bass (A/E) is kept')
process.exit(failed ? 1 : 0)
