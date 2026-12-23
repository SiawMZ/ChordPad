// Next-chord reminder in the real app: strip, pad ring, tap following, Edit box.
// Run (with `npm run dev:https` running): node tools/cue-test.mjs <output folder>
import { chromium } from 'playwright-core'
const BASE = process.env.BASE ?? 'https://localhost:5174'
const out = process.argv[2] ?? 'recordings/cue'
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) process.exitCode = 1 }
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const errors = []

for (const [name, w, h] of [['landscape', 844, 390], ['portrait', 390, 780]]) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`${BASE}/`)
  await page.getByRole('button', { name: '赞美之泉' }).click()
  await page.waitForSelector('.pad')
  await page.getByRole('tab', { name: 'Verse' }).dispatchEvent('pointerdown')
  await page.waitForSelector('.cue-chip')
  const chips = await page.locator('.cue-chip').allInnerTexts()
  ok(chips.length === 15, `${name}: verse strip has ${chips.length} chords`)
  const next = () => page.locator('.cue-chip.next').innerText()
  const ring = async () => {
    const pad = page.locator('.pad.next')
    return `${await pad.locator('.chord').innerText()}${await pad.locator('.next-dir').count() ? ' ' + await pad.locator('.next-dir b').innerText() : ''}`
  }
  ok((await next()).endsWith('D') && await ring() === 'D', `${name}: before any tap, next = D, ring on D`)
  const tapPad = (label) => page.locator('.pad', { has: page.locator('.chord', { hasText: new RegExp(`^${label}$`) }) }).dispatchEvent('pointerdown')
  await tapPad('D')
  ok((await next()).endsWith('A/C#') && await ring() === 'A ↙', `${name}: after D, next = A/C#, ring on A with ↙ (${await ring()})`)
  await page.screenshot({ path: `${out}/cue-${name}.png` })
  // Tap A with no joystick: still counts as the A/C# step.
  await tapPad('A')
  ok((await next()).endsWith('Bm'), `${name}: plain A moves on to Bm`)
  await tapPad('A') // same chord again: stays
  ok((await next()).endsWith('Bm'), `${name}: tapping A again keeps the place`)
  await tapPad('G') // skipped Bm and D/A
  ok((await next()).endsWith('D/F#'), `${name}: skipping to G catches up (next ${await next()})`)
  await page.locator('.cue-chip').nth(0).click()
  ok((await next()).endsWith('D') && await page.locator('.cue-chip').nth(0).evaluate((e) => e.classList.contains('next')), `${name}: tapping the first chip jumps back`)
  // A different section starts from its top.
  await page.getByRole('tab', { name: 'Chorus', exact: true }).dispatchEvent('pointerdown')
  ok((await page.locator('.cue-chip').count()) === 11 && (await next()).endsWith('D'), `${name}: chorus starts from its top`)

  if (name === 'landscape') {
    // Edit: type an order for the section.
    await page.getByRole('button', { name: 'Edit' }).click()
    ok(await page.locator('.cue').count() === 0, 'strip hidden while editing')
    await page.getByRole('tab', { name: 'Chorus', exact: true }).dispatchEvent('pointerdown')
    const box = page.getByLabel('Chord order')
    ok((await box.inputValue()).startsWith('D  F#m  G'), `order box filled: ${(await box.inputValue()).slice(0, 30)}`)
    await box.fill('1 1 3m 4 xyz C#dim')
    await page.screenshot({ path: `${out}/cue-edit.png` })
    ok(await page.getByText('Not read as chords: xyz').count() === 1, 'unknown word shown')
    ok(await page.getByText(/No pad plays C#dim/).count() === 1, 'chord with no pad shown')
    await page.getByLabel('Section name').click() // blur saves
    const lib = await page.evaluate(() => JSON.parse(localStorage.getItem('chordpad.library.v1')))
    const s = lib.songs.find((x) => x.name === '赞美之泉')
    const ch = s.sections.find((x) => x.name === 'Chorus')
    ok(ch.order.length === 4, `saved order has ${ch.order.length} chords (repeat dropped, xyz skipped)`)
  }
  await ctx.close()
}
ok(errors.length === 0, `no page errors ${errors.join(' | ')}`)
await browser.close()
