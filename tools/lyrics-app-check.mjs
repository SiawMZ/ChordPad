// Lyrics strip in the app: the words follow the chords you tap. Sample lyrics written for
// the test. Run (with `npm run dev:https` running): node tools/lyrics-app-check.mjs
import { chromium } from 'playwright-core'
const BASE = process.env.BASE ?? 'https://localhost:5174'
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) process.exitCode = 1 }
const C = (root, quality = 'maj') => ({ root, quality })
const P = { D: C(2), Em: C(4, 'm'), G: C(7), A: C(9), Bm: C(11, 'm') }
const lyrics = '[D]晨光初[A]现 [Bm]轻声祷[D]告\n[G]脚步虽[D]慢 [Em]心中有[A]靠'
const library = {
  currentId: 'l', songs: [{
    id: 'l', name: 'Lyrics test', key: { tonic: 2, mode: 'major' }, meter: '4/4', bpm: 72, attack: 'soft', padTone: 'soft', octave: 0, smooth: true,
    mix: { piano: 0.7, pad: 0.7, reverb: 0.3 },
    sections: [
      { id: 'v', name: 'Verse', chords: [P.D, P.Em, P.G, P.A, P.Bm], style: 'block', pattern: 'flow', sound: 'piano', showKeys: false, lyrics, order: [P.D, P.A, P.Bm, P.D, P.G, P.D, P.Em, P.A] },
      { id: 'c', name: 'Chorus', chords: [P.D, P.Em, P.G, P.A, P.Bm], style: 'block', pattern: 'flow', sound: 'piano', showKeys: false },
    ],
    sectionId: 'v',
  }],
}
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] })
for (const [w, h, name] of [[844, 390, 'landscape'], [390, 780, 'portrait']]) {
  const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: w, height: h } })
  await context.addInitScript((lib) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('chordpad.library.v1', JSON.stringify(lib)); sessionStorage.setItem('seeded', '1') } }, library)
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`${BASE}/`)
  await page.locator('.start-song.first').click()
  await page.waitForTimeout(1200)
  const tapPad = (ch) => page.locator('.pad', { has: page.locator('.chord', { hasText: new RegExp(`^${ch}$`) }) }).dispatchEvent('pointerdown')
  const lit = () => page.locator('.lyr-seg.lit .lyr-w').allInnerTexts().then((t) => t.join(''))
  const cur = () => page.locator('.lyr-line.cur .lyr-w').allInnerTexts().then((t) => t.join('').replace(/\s+/g, ''))
  const next = () => page.locator('.lyr-seg.nx .lyr-c').allInnerTexts().then((t) => t.join(''))

  ok(await page.locator('.lyr').count() === 1 && await page.locator('.cue').count() === 0, `${name}: the lyrics strip replaces the chord chips`)
  ok(await cur() === '晨光初现轻声祷告' && await next() === 'D', `${name}: before playing, line 1 shows with D marked next`)
  await tapPad('D'); await page.waitForTimeout(200)
  ok(await lit() === '晨光初' && await next() === 'A', `${name}: tap D: "晨光初" lit, A next (${await lit()} / ${await next()})`)
  for (const ch of ['A', 'Bm', 'D']) { await tapPad(ch); await page.waitForTimeout(150) }
  ok(await lit() === '告' && await page.locator('.lyr-line.ahead').first().innerText().then((t) => t.includes('脚步虽')), `${name}: end of line 1: "告" lit, line 2 faint below`)
  await tapPad('G'); await page.waitForTimeout(200)
  ok(await cur() === '脚步虽慢心中有靠' && await lit() === '脚步虽', `${name}: tap G: line 2 becomes the current line`)
  for (const ch of ['D', 'Em', 'A']) { await tapPad(ch); await page.waitForTimeout(150) }
  ok(await page.locator('.lyr-goto').innerText().then((t) => /chorus next/i.test(t)), `${name}: last chord: "→ Chorus next" shows`)
  if (name === 'landscape') await page.screenshot({ path: 'recordings/styles/lyrics-landscape.png' })
  // Tap a word to jump back to the start of line 1.
  await page.locator('.lyr-line.cur .lyr-seg').first().click().catch(() => {})
  await page.locator('.tab', { hasText: /^Verse$/ }).dispatchEvent('pointerdown') // tapping the tab again starts the section over
  await page.waitForTimeout(200)
  ok(await cur() === '晨光初现轻声祷告' && await next() === 'D', `${name}: tapping the section tab again goes back to line 1`)
  await tapPad('D'); await tapPad('A'); await page.waitForTimeout(200)
  if (name === 'portrait') await page.screenshot({ path: 'recordings/styles/lyrics-portrait.png' })
  // The Chorus (no lyrics) still shows the hint, the Edit box reads lyrics.
  await page.getByRole('button', { name: 'Stop' }).click()
  await page.getByRole('button', { name: 'Edit' }).click()
  await page.locator('.tab', { hasText: /^Chorus$/ }).dispatchEvent('pointerdown')
  await page.locator('.tab', { hasText: /^Chorus$/ }).dispatchEvent('pointerdown')
  await page.getByLabel('Chord order').fill('[G]一二[A]三四\n[D]五六')
  await page.getByLabel('Section name').click()
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('chordpad.library.v1')).songs[0].sections[1])
  ok(saved.lyrics === '[G]一二[A]三四\n[D]五六' && saved.order.length === 3, `${name}: Edit box saves lyrics and takes the chord order from them`)
  ok(errors.length === 0, `${name}: no page errors (${errors.join(' | ')})`)
  await context.close()
}
await browser.close()
