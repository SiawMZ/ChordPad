// Chord timing (Free / Next beat / Next bar) in Arpeggio: taps early, on time and
// late, and checks when each chord's notes really start. Notes are read from a fake
// MIDI output, whose timestamps are the scheduled start times.
// Run (with `npm run dev:https` running): node tools/timing-check.mjs
import { chromium } from 'playwright-core'
const BASE = process.env.BASE ?? 'https://localhost:5174'
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) process.exitCode = 1 }
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] })
const page = await (await browser.newContext({ ignoreHTTPSErrors: true })).newPage()
await page.addInitScript(() => {
  window.__sent = []
  const out = { id: 'fake', name: 'Fake', send: (m, ts) => { if ((m[0] & 0xf0) === 0x90) window.__sent.push({ note: m[1], ts: ts ?? performance.now() }) } }
  navigator.requestMIDIAccess = async () => ({ outputs: new Map([['fake', out]]), inputs: new Map() })
})
await page.goto(`${BASE}/?record`)
await page.waitForLoadState('networkidle')
await page.waitForFunction(() => window.__engine)
const res = await page.evaluate(async () => {
  const e = window.__engine, th = window.__theory
  await e.unlock(); await e.loadPiano(); e.stopAll()
  const { setMidiOutput } = await import('/src/audio/midi.ts')
  await setMidiOutput('fake')
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const chord = (root, quality = 'maj') => th.voiceChord({ root, quality }, null, 62, false)
  const D = chord(2), G = chord(7), A = chord(9), Bm = chord(11, 'm'), E = chord(4, 'm')
  e.setSettings({ style: 'arpeggio', sound: 'piano', pattern: 'p15810', meter: '4/4', bpm: 60, timing: 'bar' })
  const taps = []
  const tap = (name, v) => { taps.push({ name, at: performance.now(), wait: e.playChord(v) }) }
  const t0 = performance.now()
  const at = async (sec) => { await sleep(Math.max(0, t0 + sec * 1000 - performance.now())) }
  tap('D', D)                 // starts the beat: beat 1 = 0 s, one beat = 1 s
  await at(1.3); tap('G', G)   // Next bar, early: should wait for 4.0 s
  await at(5.5); e.setSettings({ timing: 'beat' }); tap('A', A)   // Next beat: should start at 6.0 s
  await at(7.1); tap('Bm', Bm) // 0.1 beat late for 7.0 s: starts now, next note on 7.5 s
  await at(9.3); e.setSettings({ timing: 'free' }); tap('Em', E)  // Free: starts now, new beat 1
  await at(11); e.stopAll()
  return { t0, taps, sent: window.__sent, pcs: { D: D.notes.concat(D.bass), G: G.notes.concat(G.bass), A: A.notes.concat(A.bass), Bm: Bm.notes.concat(Bm.bass), Em: E.notes.concat(E.bass) } }
})
const start = res.sent[0].ts
// Simpler and stricter: the first note at or after the tap whose pitch is in the chord but not in the previous chord.
const seq = ['D', 'G', 'A', 'Bm', 'Em']
const begins = {}
for (let i = 1; i < seq.length; i++) {
  const name = seq[i], prev = seq[i - 1]
  const mine = new Set(res.pcs[name].map((n) => n % 12)), theirs = new Set(res.pcs[prev].map((n) => n % 12))
  const tapAt = res.taps[i].at
  const s = res.sent.find((x) => x.ts >= tapAt - 5 && mine.has(x.note % 12) && !theirs.has(x.note % 12))
  begins[name] = s ? +((s.ts - start) / 1000).toFixed(3) : null
}
console.log('taps (s):', res.taps.map((t) => `${t.name}@${((t.at - res.t0) / 1000).toFixed(2)} wait ${t.wait.toFixed(2)}`).join(', '))
console.log('chord starts (s):', JSON.stringify(begins))
const near = (x, y, tol = 0.03) => x !== null && Math.abs(x - y) <= tol
ok(near(begins.G, 4.0), `Next bar, tapped at 1.3 s: G starts at the bar, 4.0 s (got ${begins.G})`)
ok(near(begins.A, 6.0), `Next beat, tapped at 5.5 s: A starts on the beat, 6.0 s (got ${begins.A})`)
ok(near(begins.Bm, 7.1, 0.05), `Next beat, 0.1 beat late: Bm starts at once, ~7.1 s (got ${begins.Bm})`)
ok(near(begins.Em, 9.3, 0.05), `Free: Em starts at once, ~9.3 s (got ${begins.Em})`)
// After the late Bm, notes keep to the half-second grid until Em.
const grid = res.sent.map((s) => (s.ts - start) / 1000).filter((t) => t > 7.3 && t < 9.25)
ok(grid.length > 0 && grid.every((t) => Math.abs(t * 2 - Math.round(t * 2)) < 0.03), `after the late tap, notes stay on the beat grid (${grid.map((t) => t.toFixed(2)).join(' ')})`)
// Before G starts, D keeps playing to the end of bar 1 (no gap, no early G).
const bar1 = res.sent.filter((s) => (s.ts - start) / 1000 > 1.3 && (s.ts - start) / 1000 < 3.99)
ok(bar1.length > 0 && bar1.every((s) => new Set(res.pcs.D.map((n) => n % 12)).has(s.note % 12)), `D keeps playing until the bar ends (${bar1.length} notes)`)
await browser.close()
