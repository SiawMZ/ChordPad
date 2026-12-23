// Walk down bass in the app: import the 恩典之路 file, tap the verse chords, and check the
// bass notes (from a fake MIDI output), the screen's slash names and the Edit sheet choice.
// Run (with `npm run dev:https` running): node tools/bass-app-check.mjs
import { chromium } from 'playwright-core'
const BASE = process.env.BASE ?? 'https://localhost:5174'
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) process.exitCode = 1 }
const N = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] })
const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 844, height: 390 } })
await context.addInitScript(() => {
  localStorage.setItem('chordpad.prefs.v1', JSON.stringify({ midiOutId: 'fake' }))
  window.__sent = []
  const out = { id: 'fake', name: 'Fake', send: (m, ts) => { if ((m[0] & 0xf0) === 0x90) window.__sent.push({ note: m[1], ts: ts ?? performance.now() }) } }
  navigator.requestMIDIAccess = async () => ({ outputs: new Map([['fake', out]]), inputs: new Map() })
})
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(`${BASE}/`)
await page.locator('input[type=file]').first().setInputFiles('songs/恩典之路.chordpad.json')
await page.waitForTimeout(800)
await page.locator('.start-song', { hasText: '恩典之路' }).click()
await page.waitForTimeout(2500) // piano samples
const tapTab = (name) => page.locator('.tab', { hasText: new RegExp(`^${name}$`) }).dispatchEvent('pointerdown')
const tapPad = (name) => page.locator('.pad', { has: page.locator('.chord', { hasText: new RegExp(`^${name}$`) }) }).dispatchEvent('pointerdown')

// Verse (Walk down): the file's verse order D A Bm D G D, one chord a second.
await tapTab('Verse')
const names = [], basses = []
for (const ch of ['D', 'A', 'Bm', 'D', 'G', 'D']) {
  const before = await page.evaluate(() => window.__sent.length)
  await tapPad(ch)
  await page.waitForTimeout(150)
  names.push(await page.locator('.screen-chord').innerText())
  // The new chord's bass: its lowest note among the first notes it sends.
  basses.push(await page.evaluate((i) => Math.min(...window.__sent.slice(i, i + 6).map((s) => s.note)), before))
  await page.waitForTimeout(850)
}
console.log('screen:', names.join(' '), '| bass:', basses.map((b) => N[b % 12] + (Math.floor(b / 12) - 1)).join(' '))
ok(names.join(' ') === 'D A/C# Bm D/A G D/F#', 'screen shows the slash chords the walk picked (the video: F C/E Dm F/C Bb F/A)')
ok(basses.map((b) => N[b % 12]).join(' ') === 'D C# B A G F#', 'bass notes walk D C# B A G F#')
ok(basses.every((b, i) => i === 0 || (basses[i - 1] - b >= 1 && basses[i - 1] - b <= 2)), 'each bass is one step below the last (no octave jump)')
ok(await page.locator('.cue-chip.next').innerText().then((t) => t.includes('Em')), 'the next-chord reminder still follows the tapped chords (next: Em)')

// Intro (Root): the same taps keep root basses.
await page.getByRole('button', { name: 'Stop' }).click()
await tapTab('Intro')
const rootNames = []
for (const ch of ['D', 'A']) { await tapPad(ch); await page.waitForTimeout(400); rootNames.push(await page.locator('.screen-chord').innerText()) }
ok(rootNames.join(' ') === 'D A', 'Intro (Root): plain chords, no slash')

// Edit sheet: the Bass line choice shows and switches.
await page.getByRole('button', { name: 'Stop' }).click()
await page.getByRole('button', { name: 'Edit' }).click()
await tapTab('Intro')
const walkBtn = page.getByRole('button', { name: 'Walk down' })
ok(await page.getByRole('button', { name: 'Root', exact: true }).getAttribute('aria-pressed') === 'true', 'Edit sheet: Intro shows Root')
await walkBtn.click()
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('chordpad.library.v1')).songs.find((s) => s.name === '恩典之路').sections[0].bassLine)
ok(saved === 'walk', `Edit sheet: choosing Walk down is saved (${saved})`)
await page.screenshot({ path: 'recordings/styles/bass-line.png' })
ok(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
