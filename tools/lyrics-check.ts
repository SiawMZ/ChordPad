// Checks the lyrics reader. Run: npx tsx tools/lyrics-check.ts < /dev/null
import { hasLyrics, parseLyrics, transposeLyrics } from '../src/music/lyrics'
import { chordName } from '../src/music/theory'

let failed = 0
const ok = (cond: boolean, msg: string) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) failed++ }
const D = { tonic: 2, mode: 'major' as const }
const text = '[D]晨光初[A]现 [Bm]轻声祷[D]告\n\n[G]脚步虽[D]慢 [Em]心中有[A]靠'
const r = parseLyrics(text, D)
ok(r.lines.length === 2, 'two lines (blank lines skipped)')
ok(r.lines[0].map((s) => `${s.label}:${s.text}`).join('|') === 'D:晨光初|A:现 |Bm:轻声祷|D:告', 'each chord starts a segment of words')
ok(r.order.map((c) => chordName(c, D)).join(' ') === 'D A Bm D G D Em A', 'the chord order comes from the brackets')
ok(r.lines.flat().map((s) => s.idx).join(',') === '0,1,2,3,4,5,6,7', 'each segment knows its place in the order')

const rep = parseLyrics('[D]主[D]啊 [A]我要\n[A]歌唱 [1]哈', D)
ok(rep.order.map((c) => chordName(c, D)).join(' ') === 'D A D', `repeats in a row share a place, across lines too; number chords work (${rep.order.map((c) => chordName(c, D)).join(' ')})`)
ok(rep.lines.flat().map((s) => s.idx).join(',') === '0,0,1,1,2', 'repeated chords point to the same place')

const pick = parseLyrics('我 [D]要[A/C#]歌唱 [x]哦', D)
ok(pick.lines[0][0].chord === null && pick.lines[0][0].text === '我 ' && pick.lines[0][0].idx === -1, 'words before the first chord are a pickup with no chord')
ok(chordName(pick.order[1], D) === 'A/C#', 'slash chords are read')
ok(JSON.stringify(pick.unknown) === '["x"]', 'an unreadable chord is reported')

ok(hasLyrics('[D]啊') && !hasLyrics('D A Bm D'), 'tells lyrics from a plain chord list')
ok(transposeLyrics('[D]晨[A/C#]光 [5]啊 [x]', D, 2) === '[E]晨[B/D#]光 [5]啊 [x]', 'transposing moves letter chords, keeps number chords and unknown text')
process.exit(failed ? 1 : 0)
