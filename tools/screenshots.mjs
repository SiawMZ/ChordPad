// Screenshots of the app at phone sizes, with a demo song, for design checks.
// Run: node tools/screenshots.mjs <output folder>
import { chromium } from 'playwright-core'
// The app's address: BASE=… (default: the https dev server, `npm run dev:https`).
const BASE = process.env.BASE ?? 'https://localhost:5174'
const out = process.argv[2] ?? 'recordings'
const C = (root, quality = 'maj') => ({ root, quality })
const P = { D: C(2), A: C(9), Bm: C(11, 'm'), G: C(7), Em: C(4, 'm'), 'F#m': C(6, 'm') }
const sec = (id, name, n, style, pattern, sound) => ({ id, name, chords: n.map((x) => P[x]), style, pattern, sound })
const lib = { currentId: 'zm', songs: [{ id: 'zm', name: '赞美之泉', key: { tonic: 2, mode: 'major' }, meter: '4/4', bpm: 72, attack: 'soft', padTone: 'warm', octave: 0, smooth: true,
  joyMap: { up: 'seventh', 'up-right': 'maj7', right: 'add9', 'down-right': 'bass5', down: 'sus4', 'down-left': 'bass3', left: 'flip', 'up-left': 'dom7' },
  sections: [sec('i', 'Intro', ['G', 'A', 'F#m', 'Bm', 'Em', 'D'], 'arpeggio', 'p15810', 'layer'), sec('v', 'Verse', ['D', 'A', 'Bm', 'G', 'Em'], 'arpeggio', 'flow', 'piano'),
    sec('c', 'Chorus', ['D', 'F#m', 'G', 'A', 'Bm', 'Em'], 'block', 'flow', 'layer'), sec('e', 'End', ['G', 'A', 'F#m', 'Bm', 'Em', 'D'], 'block', 'flow', 'layer')], sectionId: 'c' }] }
const browser = await chromium.launch({ channel: 'chrome', headless: true })
for (const [name, w, h] of [['landscape', 844, 390], ['portrait', 390, 780]]) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true })
  await ctx.addInitScript((l) => localStorage.setItem('chordpad.library.v1', JSON.stringify(l)), lib)
  const page = await ctx.newPage()
  await page.goto(`${BASE}/`)
  await page.locator('.start-song.first').click() // open the current song from the start screen
  await page.waitForTimeout(600)
  await page.locator('.pad').nth(2).dispatchEvent('pointerdown')
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${out}/screen-${name}.png` })
  if (name === 'landscape') {
    await page.getByText('Settings').click()
    await page.waitForTimeout(300)
    await page.screenshot({ path: `${out}/screen-settings.png` })
    await page.getByText('Done').click()
    await page.locator('.tab', { hasText: 'End' }).dispatchEvent('pointerdown')
    await page.waitForTimeout(200)
    await page.locator('.pad').nth(5).dispatchEvent('pointerdown')
    await page.waitForTimeout(150)
    await page.screenshot({ path: `${out}/screen-manual.png` })
  }
  await ctx.close()
}
await browser.close()
console.log('saved')
