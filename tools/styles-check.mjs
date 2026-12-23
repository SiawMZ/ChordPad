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
    const C = { D: chord(2), G: chord(7), A: chord(9), Em: chord(4, 'm'), Bm: chord(11, 'm') }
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
    return { fills: [...e.fillHistory], taps, notes: window.__sent.map((s) => [+((s.ts - start) / 1000).toFixed(3), s.note]), chords: Object.fromEntries(Object.entries(C).map(([k, v]) => [k, { bass: v.bass, notes: v.notes }])) }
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
// 4. Fills (Next bar, D major): G tapped at 1.3 s comes in at 4.0 s with a bass walk on 3.0 and 3.5 s
//    (the two scale notes just below G's bass). A tapped at 5.3 s comes in at 8.0 s with a run of
//    four 16ths on 7.0-7.75 s climbing to just below A's top note.
{
  const scale = [2, 4, 6, 7, 9, 11, 1]
  const r = await run([[0, 'D', { style: 'arpeggio', sound: 'piano', pattern: 'p15810', meter: '4/4', bpm: 60, timing: 'bar', fill: 'walk', scale }],
    [1.3, 'G'], [5.3, 'A', { fill: 'run' }], [9.2, 'stop']])
  const gb = r.chords.G.bass, inKey = (n) => scale.includes(n % 12)
  const w1 = at(r.notes, 3.0), w2 = at(r.notes, 3.5)
  console.log('walk:', w1, w2, '-> G bass', gb)
  ok(w1.length === 1 && w2.length === 1 && w1[0] < w2[0] && w2[0] < gb && gb - w1[0] <= 5 && inKey(w1[0]) && inKey(w2[0]), 'Bass walk: two scale notes stepping up into the new bass')
  ok(at(r.notes, 4.0).includes(gb), 'Bass walk: G starts on the bar (4.0 s)')
  const top = Math.max(...r.chords.A.notes)
  const run4 = [7.0, 7.25, 7.5, 7.75].map((t) => at(r.notes, t))
  console.log('run:', JSON.stringify(run4), '-> A top', top)
  ok(run4.every((x) => x.length === 1) && run4.every((x, i) => i === 0 || x[0] > run4[i - 1][0]) && run4[3][0] < top && run4.every((x) => inKey(x[0])), 'Run: four rising 16ths in the key, ending just below the new top note')
  ok(at(r.notes, 8.0).includes(r.chords.A.bass), 'Run: A starts on the bar (8.0 s, its bass on beat 1)')
}
// 5. Fill Off: nothing changes (the pattern plays through beat 4).
{
  const r = await run([[0, 'D', { style: 'arpeggio', sound: 'piano', pattern: 'p15810', meter: '4/4', bpm: 60, timing: 'bar', fill: 'off' }], [1.3, 'G'], [4.4, 'stop']])
  const D = [r.chords.D.bass, ...r.chords.D.notes]
  ok(at(r.notes, 3.0).every((n) => D.includes(n) || D.some((d) => (d - n) % 12 === 0)), 'Fill Off: the D pattern plays its last beat as before')
}
// 6. Auto fills (Next bar, D major, a bar = 4 s). Expected picks:
//    D→G (a 4th): walk · G→Em (a 3rd): pass · Em→A (a 4th): walk · A→D into bar 4 (a new line): walk,
//    but the last was a walk, so its cousin, pass · D→D (same bass): octave · D→G into a new section: run.
{
  const scale = [2, 4, 6, 7, 9, 11, 1]
  const r = await run([[0, 'D', { style: 'arpeggio', sound: 'piano', pattern: 'p15810', meter: '4/4', bpm: 60, timing: 'bar', fill: 'auto', scale, section: 'a' }],
    [1.3, 'G'], [5.3, 'Em'], [9.3, 'A'], [13.3, 'D'], [17.3, 'D'], [21.3, 'G', { section: 'b' }], [25.2, 'stop']])
  const picks = r.fills.slice(-6)
  console.log('auto picks:', picks.join(' '))
  ok(JSON.stringify(picks) === JSON.stringify(['walk', 'pass', 'walk', 'pass', 'octave', 'run']), 'Auto: walk for a 4th, pass for a 3rd, no repeat twice, octave for the same bass, run into a new section')
  const eb = r.chords.Em.bass, db = r.chords.D.bass, inKey = (n) => scale.includes(n % 12)
  const p7 = at(r.notes, 7.5)
  ok(p7.length === 1 && inKey(p7[0]) && Math.abs(p7[0] - eb) <= 2 && p7[0] !== eb, `Auto pass: one scale note next to Em's bass on the last eighth (got ${p7}, Em bass ${eb})`)
  ok(at(r.notes, 7.0).length > 0 && !at(r.notes, 7.0).some((n) => Math.abs(n - eb) <= 2 && n < 60), 'Auto pass: the beat before it is still the pattern')
  ok(at(r.notes, 19.0).includes(db) && at(r.notes, 19.5).includes(db + 12), 'Auto octave: the bass, then an octave up, before the repeated D')
  const run4 = [23.0, 23.25, 23.5, 23.75].map((t) => at(r.notes, t))
  ok(run4.every((x) => x.length === 1) && run4.every((x, i) => i === 0 || x[0] > run4[i - 1][0]), 'Auto run: four rising 16ths into the new section')
}
// 7. Two chords before one bar line (Next bar, a bar = 4 s): G tapped at 1.3 s waits for 4.0 s;
//    A tapped at 2.5 s (well after) means both: G comes in on the next beat (3.0 s), A on the bar (4.0 s).
//    A quick correction (Bm at 5.3 s, then Em 0.2 s later) still replaces: only Em plays, at 8.0 s.
{
  const r = await run([[0, 'D', { style: 'arpeggio', sound: 'piano', pattern: 'p15810', meter: '4/4', bpm: 60, timing: 'bar', fill: 'off' }],
    [1.3, 'G'], [2.5, 'A'], [5.3, 'Bm'], [5.5, 'Em'], [9.2, 'stop']])
  const has = (t, name) => at(r.notes, t).includes(r.chords[name].bass)
  ok(at(r.notes, 3.0).some((n) => n % 12 === r.chords.G.bass % 12), `Two chords in a bar: G comes in on the next beat, 3.0 s (got ${at(r.notes, 3.0)})`)
  ok(has(4.0, 'A'), `Two chords in a bar: A takes the bar line, 4.0 s (got ${at(r.notes, 4.0)})`)
  ok(!r.notes.some(([t, n]) => t > 5.3 && t < 8.5 && n === r.chords.Bm.bass), 'Quick correction: Bm (replaced 0.2 s later) never plays')
  ok(has(8.0, 'Em'), 'Quick correction: Em plays on the bar, 8.0 s')
}
await browser.close()
