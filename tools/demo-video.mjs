// Records a video of the real app playing a song, driven by touch input in Chrome.
// Every action is a tap (or two fingers: joystick + chord) at human pace, so the
// video shows what is feasible live. Needs the dev server on http://localhost:5173.
// Run: node tools/demo-video.mjs
import { chromium } from 'playwright-core'
// The app's address: BASE=… (default: the https dev server, `npm run dev:https`).
const BASE = process.env.BASE ?? 'https://localhost:5174'
import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const SONG = JSON.parse(readFileSync('songs/zanmei-zhiquan.json', 'utf8'))
const OUT = 'recordings'
const TMP = `${OUT}/tmp-video`
const BEAT = 60 / SONG.bpm * 1000

// How a player sets this song up: 5 sections, and joystick directions for the
// extra chords, so every chord on the chart comes from 6 pads + the joystick.
const C = (root, quality = 'maj') => ({ root, quality })
const PADS = { D: C(2), A: C(9), Bm: C(11, 'm'), G: C(7), Em: C(4, 'm'), 'F#m': C(6, 'm') }
const sec = (id, name, names, style, pattern, sound) => ({ id, name, chords: names.map((n) => PADS[n]), style, pattern, sound })
const library = {
  currentId: 'zm',
  songs: [{
    id: 'zm', name: '赞美之泉', key: { tonic: 2, mode: 'major' }, meter: '4/4', bpm: SONG.bpm, attack: 'soft', octave: 0, smooth: true,
    joyMap: { up: 'seventh', 'up-right': 'maj7', right: 'add9', 'down-right': 'bass5', down: 'sus4', 'down-left': 'bass3', left: 'flip', 'up-left': 'dom7' },
    sections: [
      sec('i', 'Intro', ['G', 'A', 'F#m', 'Bm', 'Em', 'D'], 'arpeggio', 'p15810', 'layer'),
      sec('v', 'Verse', ['D', 'A', 'Bm', 'G', 'Em'], 'arpeggio', 'flow', 'piano'),
      sec('c', 'Chorus', ['D', 'F#m', 'G', 'A', 'Bm', 'Em'], 'arpeggio', 'flow', 'layer'),
      sec('c2', 'Chorus+', ['D', 'F#m', 'G', 'A', 'Bm', 'Em'], 'arpeggio', 'pulse', 'layer'),
      sec('e', 'End', ['G', 'A', 'F#m', 'Bm', 'Em', 'D'], 'block', 'flow', 'layer'),
    ],
    sectionId: 'i',
  }],
}
// Chord on the chart → [pad, joystick direction]
const PLAY = {
  D: ['D'], 'A/C#': ['A', 'down-left'], Bm: ['Bm'], 'D/A': ['D', 'down-right'], G: ['G'], 'D/F#': ['D', 'down-left'],
  Em: ['Em'], A7: ['A', 'up'], 'F#m': ['F#m'], B7: ['Bm', 'up-left'],
}
const DIR_XY = { 'down-left': [-0.25, 0.25], 'down-right': [0.25, 0.25], up: [0, -0.35], 'up-left': [-0.25, -0.25] }

rmSync(TMP, { recursive: true, force: true })
mkdirSync(TMP, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] })
const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 844, height: 390 }, hasTouch: true, deviceScaleFactor: 1 })
await context.addInitScript((lib) => {
  localStorage.setItem('chordpad.library.v1', JSON.stringify(lib))
  localStorage.setItem('chordpad.prefs.v1', JSON.stringify({ joySize: 'M', joySide: 'right' }))
}, library)
const page = await context.newPage()
await page.goto(`${BASE}/?record`)
const cdp = await context.newCDPSession(page)

// Screen capture with Chrome's own screencast: frames with timestamps.
const frames = []
cdp.on('Page.screencastFrame', async (f) => {
  frames.push({ t: f.metadata.timestamp * 1000, data: f.data })
  await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {})
})
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 80, maxWidth: 844, maxHeight: 390, everyNthFrame: 1 })

// ---- touch helpers (real touch events, several fingers) ----
const fingers = new Map()
const sendTouch = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...fingers.values()] })
async function down(id, x, y) { fingers.set(id, { id, x, y }); await sendTouch('touchStart') }
async function move(id, x, y) { fingers.set(id, { id, x, y }); await sendTouch('touchMove') }
async function up(id) { fingers.delete(id); await sendTouch('touchEnd') }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function tap(x, y, id = 9) { await down(id, x, y); await sleep(50); await up(id) }
async function box(selectorOrText) {
  return page.evaluate((q) => {
    const el = q.startsWith('text=') ? [...document.querySelectorAll('button')].find((b) => b.textContent === q.slice(5)) : document.querySelector(q)
    const r = el.getBoundingClientRect()
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }
  }, selectorOrText)
}
const caption = (t) => page.evaluate((x) => window.__rec.caption(x), t)

// ---- start the app ----
const startBtn = await box('text=Tap to start')
await tap(startBtn.x, startBtn.y)
await sleep(2500) // piano samples load
await page.evaluate(() => window.__rec.start())
const audioStart = Date.now()

const readPads = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.pad')].map((p) => {
  const r = p.getBoundingClientRect()
  return [p.querySelector('.chord').textContent, { x: r.left + r.width / 2, y: r.top + r.height / 2 }]
})))
let pads = await readPads()
const joy = await box('.joystick')

// ---- timeline ----
const log = []
let t0 = 0
async function waitUntil(ms) { const d = t0 + ms - Date.now(); if (d > 0) await sleep(d) }

async function playChord(name, at) {
  const [padName, dir] = PLAY[name]
  const p = pads[padName]
  if (dir) {
    // Joystick first with one finger, then the chord with another finger.
    const [dx, dy] = DIR_XY[dir]
    await waitUntil(at - 300)
    await down(1, joy.x, joy.y)
    await move(1, joy.x + joy.w * dx, joy.y + joy.h * dy)
    await waitUntil(at)
    await tap(p.x, p.y, 2)
    await sleep(250)
    await up(1)
  } else {
    await waitUntil(at)
    await tap(p.x, p.y, 2)
  }
}

// Section change: one tap on its tab. The ringing chord carries on; the new
// section's chords, style, pattern and sound start on the next chord tap.
async function openSection(tab) {
  const b = await page.evaluate((name) => {
    const el = [...document.querySelectorAll('.tab')].find((t) => t.textContent === name)
    const r = el.getBoundingClientRect()
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  }, tab)
  await tap(b.x, b.y)
  await caption(`Section → ${tab} (1 tap)`)
  pads = await readPads()
}

const plan = [
  { name: 'Intro', tab: 'Intro', part: 'tag', then: [['D']] },
  { name: 'Verse 1', tab: 'Verse', part: 'verse' },
  { name: 'Chorus 1', tab: 'Chorus', part: 'chorus' },
  { name: 'Verse 2', tab: 'Verse', part: 'verse' },
  { name: 'Chorus 2', tab: 'Chorus+', part: 'chorus' },
  { name: 'Ending', tab: 'End', part: 'tag', then: [['D']], slow: true },
]

t0 = Date.now() + 600
let ms = 0
for (let si = 0; si < plan.length; si++) {
  const sec = plan[si]
  const bars = [...SONG.parts[sec.part], ...(sec.then ?? [])]
  await caption(sec.name)
  for (let bi = 0; bi < bars.length; bi++) {
    const bar = bars[bi]
    const beatMs = BEAT * (sec.slow ? 1 + (bi / bars.length) * 0.35 : 1)
    for (const name of bar) {
      await playChord(name, ms)
      log.push({ section: sec.name, chord: name, lateMs: Date.now() - (t0 + ms) })
      ms += (4 / bar.length) * beatMs
    }
    // During the section's last bar, tap the next section's tab.
    const next = plan[si + 1]
    if (bi === bars.length - 1 && next && next.tab !== sec.tab) {
      await waitUntil(ms - BEAT * 2)
      const begin = Date.now()
      await openSection(next.tab)
      log.push({ section: sec.name, switch: `tab ${next.tab}`, tookMs: Date.now() - begin, spareMsBeforeNextChord: t0 + ms - Date.now() })
    } else if (bi === bars.length - 1 && next) {
      await waitUntil(ms - BEAT * 2)
      await caption(`${next.name} (same tab: ${next.tab})`)
    }
  }
}
await sleep(4500) // let the last chord ring
await caption('')
const audio = await page.evaluate(() => window.__rec.stop())
const audioEnd = Date.now()
await cdp.send('Page.stopScreencast')
writeFileSync(`${TMP}/audio.webm`, Buffer.from(audio, 'base64'))
await context.close()
await browser.close()

// Frames arrive only when the screen changes, so each frame lasts until the next.
// Keep the frames from the audio start to the audio end.
const kept = frames.filter((f) => f.t <= audioEnd)
const firstIdx = Math.max(0, kept.findIndex((f) => f.t >= audioStart) - 1)
const use = kept.slice(firstIdx)
let list = ''
use.forEach((f, i) => {
  const name = `f${String(i).padStart(5, '0')}.jpg`
  writeFileSync(`${TMP}/${name}`, Buffer.from(f.data, 'base64'))
  const from = Math.max(f.t, audioStart)
  const to = i + 1 < use.length ? use[i + 1].t : audioEnd
  list += `file '${name}'\nduration ${Math.max(0.001, (to - from) / 1000).toFixed(4)}\n`
})
list += `file 'f${String(use.length - 1).padStart(5, '0')}.jpg'\n`
writeFileSync(`${TMP}/frames.txt`, list)
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', `${TMP}/frames.txt`, '-i', `${TMP}/audio.webm`,
  '-map', '0:v', '-map', '1:a', '-af', 'volume=6dB', '-vf', 'fps=30,scale=844:390', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23',
  '-c:a', 'aac', '-b:a', '192k', '-shortest', `${OUT}/zanmei-zhiquan-demo.mp4`])
console.log('frames', use.length, 'first frame t', Math.round(frames[0]?.t), 'audioStart', audioStart, 'audio s', ((audioEnd - audioStart) / 1000).toFixed(1))
writeFileSync(`${OUT}/zanmei-zhiquan-demo-log.json`, JSON.stringify(log, null, 1))
console.log(JSON.stringify(log.filter((l) => l.switch || Math.abs(l.lateMs) > 40), null, 1))
console.log('max chord lateness ms', Math.max(...log.filter((l) => l.chord).map((l) => l.lateMs)))
