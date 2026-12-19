// Records one piano chord and one pad chord at reverb 0%, 50%, 100%, and measures
// the sound left after the chord stops (the reverb tail). Needs the dev server.
// Run: node tools/reverb-check.mjs
import { chromium } from 'playwright-core'
import { writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const BASE = process.env.BASE ?? 'https://localhost:5174'
const OUT = 'recordings/reverb'
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] })
const page = await (await browser.newContext({ ignoreHTTPSErrors: true })).newPage()
await page.goto(`${BASE}/?record`)
await page.waitForLoadState('networkidle')
await page.waitForFunction(() => window.__engine)
for (const sound of ['piano', 'pad']) {
  for (const reverb of [0, 0.5, 1]) {
    const b64 = await page.evaluate(async ({ sound, reverb }) => {
      const e = window.__engine
      await e.unlock(); await e.loadPiano(); e.stopAll()
      e.setSettings({ style: 'block', sound, padTone: 'soft', attack: 'quick', bpm: 72 })
      e.setMix({ piano: 0.7, pad: 0.7, reverb })
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
      await sleep(300)
      window.__rec.start()
      e.playChord(window.__theory.voiceChord({ root: 2, quality: 'maj' }, null, 62, true))
      await sleep(1500)
      e.stopAll() // notes fade in 0.4 s; what is left after that is reverb
      await sleep(2500)
      return window.__rec.stop()
    }, { sound, reverb })
    const name = `${OUT}/${sound}-${reverb * 100}`
    writeFileSync(`${name}.webm`, Buffer.from(b64, 'base64'))
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${name}.webm`, '-ac', '1', '-ar', '44100', `${name}.wav`])
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${name}.webm`, '-b:a', '192k', `${name}.mp3`])
  }
}
await browser.close()
