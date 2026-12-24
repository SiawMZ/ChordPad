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

// Chords on their own line above the words, as chord sheets print them.
const segs = (t: string) => parseLyrics(t, D).lines.map((l) => l.map((x) => `${x.label}:${x.text}`).join('|'))
// Lined up in columns (a Chinese character is two columns wide).
ok(segs('D     A   Bm\n晨光初现，轻声祷告')[0] === 'D:晨光初|A:现，|Bm:轻声祷告', `a chord line above words, in columns (${segs('D     A   Bm\n晨光初现，轻声祷告')[0]})`)
// Typed in a phone font: the chords run past the words, so they are squeezed to fit.
const loose = segs('D             A       Bm          D\n晨光初现，轻声祷告慢慢走')[0]
ok(loose.startsWith('D:晨') && loose.endsWith('D:走') && loose.split('|').length === 4, `chords spaced wider than the words still land in order, last on the last word (${loose})`)
ok(segs('G  D\n\nEm   A\n心中有靠')[0] === 'G:|D:' && segs('G  D\n\nEm   A\n心中有靠')[1] === 'Em:心中|A:有靠', 'a chord line with no words is a line of chords only')
ok(segs('   D   A\n我 要歌唱')[0] === ':我 |D:要歌|A:唱', `words before the first chord are a pickup (${segs('   D   A\n我 要歌唱')[0]})`)
ok(parseLyrics('D  A  |  Bm\n晨光初现轻声', D).order.length === 3, 'bar lines in a chord line are skipped')
ok(hasLyrics('D   A\n晨光初现') && !hasLyrics('D A Bm\nG D Em A') && !hasLyrics('D A Bm D'), 'a chord line above words counts as lyrics; chord-only lines do not')
ok(transposeLyrics('D       A/C#  Bm\n晨光初现，轻声祷告', D, 1) === 'Eb      Bb/D  Cm\n晨光初现，轻声祷告', `transposing a chord line keeps each chord in its column (${JSON.stringify(transposeLyrics('D       A/C#  Bm\n晨光初现，轻声祷告', D, 1))})`)
process.exit(failed ? 1 : 0)
