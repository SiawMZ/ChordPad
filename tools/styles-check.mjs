// New styles: Ballad octaves, Rising sweep (with 16th notes) and Push timing.
// Reads scheduled notes from a fake MIDI output, like timing-check.mjs.
// Run (with `npm run dev:https` running): node tools/styles-check.mjs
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

// Plays `script` at 60 BPM 4/4 (one eighth = 0.5 s) and returns notes as [seconds, midi] from the first note.
async function run(script) {
  return page.evaluate(async (script) => {
    const e = window.__engine, th = window.__theory
    await e.unlock(); await e.loadPiano(); e.stopAll()
    const { setMidiOutput } = await import('/src/audio/midi.ts')
    await setMidiOutput('fake')
    window.__sent = []
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
    const chord = (root, quality = 'maj') => th.voiceChord({ root, quality }, null, 62, false)
    const C = { D: chord(2), G: chord(7), A: chord(9) }
    const t0 = performance.now()
    const at = async (sec) => { await sleep(Math.max(0, t0 + sec * 1000 - performance.now())) }
    const taps = []
    for (const [sec, what, settings] of script) {
      await at(sec)
      if (settings) e.setSettings(settings)
      if (what === 'stop') e.stopAll()
      else if (what) taps.push({ name: what, at: performance.now() - t0, wait: e.playChord(C[what]) })
    }
    const start = window.__sent[0].ts
    return { taps, notes: window.__sent.map((s) => [+((s.ts - start) / 1000).toFixed(3), s.note]), chords: Object.fromEntries(Object.entries(C).map(([k, v]) => [k, { bass: v.bass, notes: v.notes }])) }
  }, script)
}
const near = (x, y, tol = 0.03) => Math.abs(x - y) <= tol
const at = (notes, t, tol = 0.03) => notes.filter(([s]) => near(s, t, tol)).map(([, n]) => n).sort((a, b) => a - b)

// 1. Ballad octaves on D: root, (ring), root+12, root, 3rd+5th, root+12, root, 3rd+5th.
{
  const r = await run([[0, 'D', { style: 'arpeggio', sound: 'piano', pattern: 'octave', meter: '4/4', bpm: 60, timing: 'free' }], [4.2, 'stop']])
  const b = r.chords.D.bass, top = r.chords.D.notes
  const got = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((t) => at(r.notes, t))
  console.log('octave bar:', JSON.stringify(got))
  ok(got[0].includes(b) && got[1].length === 0, 'Ballad octaves: low root on 1, then it rings')
  ok(got[2].includes(b + 12) && got[3].includes(b) && got[5].includes(b + 12), 'Ballad octaves: root an octave up, back down, up again')
  ok(got[4].length === 2 && got[4].every((n) => top.some((t) => t % 12 === n % 12) && n > b + 12 && n < b + 24), `Ballad octaves: 3rd and 5th together, just above the octave (got ${got[4]})`)
}
// 2. Rising sweep on D: a 16th note (root+12) a quarter-step after step 2.
{
  const r = await run([[0, 'D', { style: 'arpeggio', sound: 'piano', pattern: 'sweep', meter: '4/4', bpm: 60, timing: 'free' }], [4.2, 'stop']])
  const b = r.chords.D.bass
  console.log('sweep first beats:', JSON.stringify(r.notes.filter(([s]) => s < 2.1)))
  ok(at(r.notes, 0.5).includes(b + 7) && at(r.notes, 0.75).includes(b + 12), 'Rising sweep: 5 then 1 as a pair of 16ths (0.5 s, 0.75 s)')
  ok(at(r.notes, 1).includes(b + 14), 'Rising sweep: then the added 2 on the next eighth')
}
// 3. Push: G tapped at 1.3 s comes in at 3.5 s (the last eighth), nothing on 4.0 s, pattern on 4.5 s.
//    A tapped at 7.7 s (already in the last eighth) pushes at once, nothing on 8.0 s.
{
  const r = await run([[0, 'D', { style: 'arpeggio', sound: 'piano', pattern: 'p15810', meter: '4/4', bpm: 60, timing: 'push' }], [1.3, 'G'], [7.7, 'A'], [9.2, 'stop']])
  console.log('taps:', r.taps.map((t) => `${t.name}@${(t.at / 1000).toFixed(2)} wait ${t.wait.toFixed(2)}`).join(', '))
  const G = [r.chords.G.bass, ...r.chords.G.notes], A = [r.chords.A.bass, ...r.chords.A.notes]
  const push1 = at(r.notes, 3.5)
  ok(G.every((n) => push1.includes(n)), `Push: whole G chord at 3.5 s, half a beat before the bar (got ${push1})`)
  ok(at(r.notes, 4.0).length === 0, `Push: nothing new struck on beat 1 (4.0 s); the chord rings over it (got ${at(r.notes, 4.0)})`)
  ok(at(r.notes, 4.5).length > 0, 'Push: the pattern carries on from the next eighth (4.5 s)')
  const early = r.notes.filter(([s, n]) => s > 1.3 && s < 3.45 && G.includes(n) && !r.chords.D.notes.concat(r.chords.D.bass).includes(n))
  ok(early.length === 0, 'Push: D keeps playing until the push (no early G notes)')
  const push2 = at(r.notes, 7.7, 0.06)
  ok(A.every((n) => push2.includes(n)), `Push, tap inside the last eighth: A pushes at once ~7.7 s (got ${push2})`)
  ok(at(r.notes, 8.0).length === 0 && at(r.notes, 8.5).length > 0, 'Push, late tap: beat 1 skipped, pattern back on 8.5 s')
}
await browser.close()
