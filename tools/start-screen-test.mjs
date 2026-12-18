// Start screen, New song and Paste chords at phone sizes: screenshots plus checks.
// Run (with `npm run dev:https` running): node tools/start-screen-test.mjs <output folder>
import { chromium } from 'playwright-core'
const BASE = process.env.BASE ?? 'https://localhost:5174'
const out = process.argv[2] ?? 'recordings/design'
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) process.exitCode = 1 }
const browser = await chromium.launch({ channel: 'chrome', headless: true })

for (const [name, w, h] of [['landscape', 844, 390], ['portrait', 390, 780]]) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true })
  const page = await ctx.newPage()
  await page.goto(`${BASE}/`) // fresh browser: the library starts with "My first song"
  await page.waitForSelector('.start-song')
  await page.screenshot({ path: `${out}/start-${name}.png` })
  // Every action button is fully on screen (landscape) or reachable by scrolling (portrait).
  for (const label of ['+ New song', 'Paste chords', 'Import song file']) {
    const b = await page.getByRole('button', { name: label }).boundingBox()
    ok(b && b.width > 100 && (name === 'portrait' || b.y + b.height <= h), `${name}: "${label}" visible (${b && Math.round(b.y + b.height)}px of ${h})`)
  }

  if (name === 'landscape') {
    // New song in A minor, 3/4.
    await page.getByRole('button', { name: '+ New song' }).click()
    await page.getByLabel('Song name').fill('Test minor')
    await page.getByRole('button', { name: 'Minor' }).click()
    await page.locator('.choice-grid button', { hasText: /^Am$/ }).click()
    await page.getByRole('button', { name: '3/4' }).click()
    await page.screenshot({ path: `${out}/start-new-song.png` })
    await page.getByRole('button', { name: 'Create and play' }).click()
    await page.waitForSelector('.pad')
    const pads = await page.locator('.pad .chord').allInnerTexts()
    ok(pads.join(' ') === 'Am C Dm E F G', `new song pads: ${pads.join(' ')}`)
    const lib = await page.evaluate(() => JSON.parse(localStorage.getItem('chordpad.library.v1')))
    const s = lib.songs.find((x) => x.name === 'Test minor')
    ok(s && s.meter === '3/4' && s.sections[0].pattern === 'bassChord', `meter ${s?.meter}, pattern ${s?.sections[0].pattern}`)
    ok(lib.recent[0] === s.id, 'new song is first in recent')

    // Back to the start screen: the new song is listed first.
    await page.reload()
    await page.waitForSelector('.start-song')
    const first = await page.locator('.start-song.first .start-song-name').innerText()
    ok(first === 'Test minor', `start screen lists the last played song first (${first})`)

    // Paste chords.
    await page.getByRole('button', { name: 'Paste chords' }).click()
    await page.getByLabel('Chord sheet').fill(`把冷漠变成爱
1=D 4/4 BPM 130
[前奏]
D  G  A  D
[主歌]
D  Em  A  D
有一份爱 从天上来
G  A  D7  G  D/F#
Chorus: G A F#m Bm Em A7 D`)
    await page.waitForSelector('.paste-section')
    await page.screenshot({ path: `${out}/start-paste.png`, fullPage: false })
    const sections = await page.locator('.paste-section-name').allInnerTexts()
    ok(sections.join('|').toLowerCase() === '前奏|主歌|chorus', `sections: ${sections.join('|')}`)
    const hints = await page.locator('.paste-section .muted').allInnerTexts()
    console.log('      hints:', hints.join(' / '))
    await page.getByRole('button', { name: 'Create and play' }).click()
    await page.waitForSelector('.pad')
    const tabs = await page.locator('.tab').allInnerTexts()
    ok(tabs.slice(0, 3).join('|').includes('前奏'), `tabs: ${tabs.join('|')}`)
    const lib2 = await page.evaluate(() => JSON.parse(localStorage.getItem('chordpad.library.v1')))
    const p = lib2.songs.find((x) => x.name === '把冷漠变成爱')
    ok(p && p.bpm === 130 && p.key.tonic === 2 && p.joyMap['up-left'] === 'bass3', `pasted: bpm ${p?.bpm}, key ${p?.key.tonic}, up-left ${p?.joyMap['up-left']}`)
    // Joystick up-left on D gives D/F#: tap D with the direction armed through the engine's chord name.
    await page.screenshot({ path: `${out}/start-pasted-song.png` })
  }
  await ctx.close()
}
await browser.close()
