// Checks the number-notation reader. Run: npx tsx tools/jianpu-check.ts < /dev/null
import { parseJianpu } from '../src/music/jianpu'

let failed = 0
const ok = (cond: boolean, msg: string) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) failed++ }
const D = { tonic: 2, mode: 'major' as const }
const C = { tonic: 0, mode: 'major' as const }
const Am = { tonic: 9, mode: 'minor' as const }
const pitches = (t: string, k = C) => parseJianpu(t, k).notes.map((n) => n.midi)
const lens = (t: string, k = C) => parseJianpu(t, k).notes.map((n) => n.len)

ok(JSON.stringify(pitches('1 2 3 4 5 6 7')) === '[60,62,64,65,67,69,71]', 'C major: 1-7 from middle C')
ok(JSON.stringify(pitches('1 3 5', D)) === '[62,66,69]', "D major: 1 3 5 = D F# A")
ok(JSON.stringify(pitches("1' 1, 5,, 1̇ 1̣")) === '[72,48,43,72,48]', "high and low octaves: ' , and the combining dots")
ok(JSON.stringify(pitches('#4 b7')) === '[66,70]', 'sharp 4 and flat 7')
ok(JSON.stringify(pitches('6, 7, 1', Am)) === '[57,59,60]', 'A minor uses C as 1 (6 = la = A)')
ok(JSON.stringify(lens('1 - - 2_ 3_ 4__ 5__ 6.')) === '[3,0.5,0.5,0.25,0.25,1.5]', 'dashes, underlines and a dot')
const m = parseJianpu('3 5 6 | 5 - - - | 0 1_ 2_ 3', C)
ok(m.beats === 10 && m.notes[4].midi === null && m.notes[5].start === 8, 'bar lines ignored, 0 is a rest, start times add up')
ok(JSON.stringify(parseJianpu('1 x2 3 hello', C).unknown) === '["x2","hello"]', 'unreadable bits are reported')
ok(parseJianpu('1', C, 1).notes[0].midi === 72, 'octave option moves the whole melody')
process.exit(failed ? 1 : 0)
