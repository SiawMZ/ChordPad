// Records short sound clips from the real app (same audio engine) for comparing sounds.
// Plays D – Bm – G – A as block chords in each sound/tone. Needs the dev server running.
// Run: node tools/sound-clips.mjs
import { chromium } from 'playwright-core'
// The app's address: BASE=… (default: the https dev server, `npm run dev:https`).
const BASE = process.env.BASE ?? 'https://localhost:5174'
import { mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const OUT = 'recordings/pad-tones'
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
const CLIPS = [
  { file: 'pad-warm', sound: 'pad', padTone: 'warm', attack: 'soft' },
  { file: 'pad-air', sound: 'pad', padTone: 'air', attack: 'soft' },
  { file: 'pad-soft', sound: 'pad', padTone: 'soft', attack: 'soft' },
  { file: 'piano-plus-warm-pad', sound: 'layer', padTone: 'warm', attack: 'soft' },
]
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] })
const page = await (await browser.newContext({ ignoreHTTPSErrors: true })).newPage()
await page.goto(`${BASE}/?record`)
for (const clip of CLIPS) {
  const b64 = await page.evaluate(async (clip) => {
    const e = window.__engine
    const { voiceChord } = window.__theory
    await e.unlock()
    await e.loadPiano()
    e.stopAll()
    e.setSettings({ style: 'block', sound: clip.sound, padTone: clip.padTone, attack: clip.attack, bpm: 72 })
    window.__rec.start()
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
    let prev = null
    for (const c of [{ root: 2, quality: 'maj' }, { root: 11, quality: 'm' }, { root: 7, quality: 'maj' }, { root: 9, quality: 'maj' }]) {
      const v = voiceChord(c, prev, 62, true)
      prev = v.notes
      e.playChord(v)
      await sleep(60000 / 72 * 4)
    }
    e.stopAll()
    await sleep(1800)
    return window.__rec.stop()
  }, clip)
  writeFileSync(`${OUT}/${clip.file}.webm`, Buffer.from(b64, 'base64'))
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${OUT}/${clip.file}.webm`, '-af', 'volume=6dB', '-b:a', '192k', `${OUT}/${clip.file}.mp3`])
  rmSync(`${OUT}/${clip.file}.webm`)
  console.log('recorded', clip.file)
}
await browser.close()
