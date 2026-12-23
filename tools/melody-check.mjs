// Section melody: typed number notation plays once, in time, with the section's first chord.
// Reads notes from a fake MIDI output. Run (with `npm run dev:https` running): node tools/melody-check.mjs
import { chromium } from 'playwright-core'
const BASE = process.env.BASE ?? 'https://localhost:5174'
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) process.exitCode = 1 }
const near = (x, y, tol = 0.04) => Math.abs(x - y) <= tol

// D major, 60 BPM: one beat = 1 s. The melody's 1 is D5 (74): 1 2_ 3_ 5 - = D5, E5 (eighth), F#5 (eighth), A5 (two beats).
const D = { root: 2, quality: 'maj' }, G = { root: 7, quality: 'maj' }
const library = {
  currentId: 'm', songs: [{
    id: 'm', name: 'Melody test', key: { tonic: 2, mode: 'major' }, meter: '4/4', bpm: 60, attack: 'soft', padTone: 'soft', octave: 0, smooth: true,
    mix: { piano: 0.7, pad: 0.7, reverb: 0.3 },
    sections: [
      { id: 'a', name: 'Intro', chords: [D, G], style: 'arpeggio', pattern: 'half', sound: 'piano', showKeys: false, melody: '1 2_ 3_ 5 - | 0' },
      { id: 'b', name: 'Verse', chords: [D, G], style: 'arpeggio', pattern: 'half', sound: 'piano', showKeys: false },
    ],
    sectionId: 'a',
  }],
}
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] })
const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 844, height: 390 } })
await context.addInitScript((lib) => {
  if (!sessionStorage.getItem('seeded')) { localStorage.setItem('chordpad.library.v1', JSON.stringify(lib)); sessionStorage.setItem('seeded', '1') }
  localStorage.setItem('chordpad.prefs.v1', JSON.stringify({ midiOutId: 'fake' }))
  window.__sent = []
  const out = { id: 'fake', name: 'Fake', send: (m, ts) => { if ((m[0] & 0xf0) === 0x90) window.__sent.push({ note: m[1], ts: ts ?? performance.now() }) } }
  navigator.requestMIDIAccess = async () => ({ outputs: new Map([['fake', out]]), inputs: new Map() })
}, library)
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(`${BASE}/?record`)
await page.locator('.start-song.first').click()
await page.waitForTimeout(2500) // piano samples
const tapPad = (name) => page.locator('.pad', { has: page.locator('.chord', { hasText: new RegExp(`^${name}$`) }) }).dispatchEvent('pointerdown')
const tapTab = (name) => page.locator('.tab', { hasText: name }).dispatchEvent('pointerdown')
const mark = () => page.evaluate(() => performance.now())
const notesSince = (t0) => page.evaluate((t0) => window.__sent.filter((s) => s.ts >= t0 - 5).map((s) => [+((s.ts - t0) / 1000).toFixed(3), s.note]), t0)
const melodyNotes = (list) => list.filter(([, n]) => n >= 72) // the melody sits above the chords (chords stay below D5 here)

// 1. First chord in the Intro starts the melody on its beat; a second chord doesn't restart it.
let t0 = await mark()
await tapPad('D')
await page.waitForTimeout(1500)
await tapPad('G')
await page.waitForTimeout(3500)
const all = await notesSince(t0)
const chordStart = all[0][0] // the D chord's first note: the melody counts from here
let mel = melodyNotes(all).map(([t, n]) => [+(t - chordStart).toFixed(3), n])
console.log('melody notes (s after the chord):', JSON.stringify(mel))
const want = [[0, 74], [1, 76], [1.5, 78], [2, 81]]
ok(mel.length === 4 && want.every(([t, n], i) => mel[i][1] === n && near(mel[i][0], t, 0.02)), 'Melody: D5 E5 F#5 A5 at 0, 1, 1.5, 2 s after the chord (one beat = 1 s at 60 BPM)')
ok(mel.filter(([, n]) => n === 74).length === 1, 'Melody: the second chord (G at 1.5 s) does not restart it')

// 2. More chords in the same section: no melody. Tapping the Intro tab again: the next chord replays it.
t0 = await mark()
await tapPad('D')
await page.waitForTimeout(2600)
ok(melodyNotes(await notesSince(t0)).length === 0, 'Melody: plays once per section start, not on every chord')
await tapTab('Intro')
t0 = await mark()
await tapPad('G')
await page.waitForTimeout(2600)
ok(melodyNotes(await notesSince(t0)).filter(([, n]) => n === 74).length === 1, 'Melody: tapping the section tab again replays it with the next chord')

// 3. A section without a melody plays none.
await tapTab('Verse')
t0 = await mark()
await tapPad('D')
await page.waitForTimeout(2600)
ok(melodyNotes(await notesSince(t0)).length === 0, 'Verse (no melody): no melody notes')

// 4. Edit box: typing a melody saves it; a typo is reported.
await page.getByRole('button', { name: 'Edit' }).click()
await tapTab('Verse')
await page.getByLabel('Melody').fill('5 6 1\' x9')
await page.getByLabel('Section name').click() // blur saves
const warn = await page.locator('.warn').allInnerTexts()
ok(warn.some((w) => w.includes('x9')), `Edit box: the typo is reported (${warn.join(' / ')})`)
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('chordpad.library.v1')).songs[0].sections[1].melody)
ok(saved === "5 6 1' x9", `Edit box: the melody is saved with the song (${saved})`)
await page.screenshot({ path: 'recordings/styles/melody-box.png' })
ok(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
