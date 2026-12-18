// Web Audio engine: recorded piano (Salamander Grand Piano, CC BY 3.0) and a synth pad.
// Block style: a chord rings until the next one. Arpeggio style: a clocked pattern.

export type SoundName = 'piano' | 'pad'
export type PlayStyle = 'block' | 'arpeggio'
export type Attack = 'soft' | 'quick'
export type Voicing = { bass: number; notes: number[] }

type Voice = { gain: GainNode; sources: AudioScheduledSourceNode[] }

let ctx: AudioContext | null = null
let master: GainNode | null = null
const piano = new Map<number, AudioBuffer>() // sample MIDI note → buffer
let pianoLoading: Promise<void> | null = null

const settings = { sound: 'piano' as SoundName, style: 'block' as PlayStyle, attack: 'quick' as Attack, bpm: 80 }
let held: Voice[] = [] // block-chord voices
let arpVoices: Voice[] = []
let current: Voicing | null = null

export function getContext(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' })
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -12
    comp.ratio.value = 3
    master = ctx.createGain()
    master.gain.value = 0.8
    master.connect(comp).connect(ctx.destination)
  }
  return ctx
}

export async function unlock() {
  const c = getContext()
  if (c.state !== 'running') await c.resume()
  return c
}

// ---- Piano samples ------------------------------------------------------------

const SAMPLE_NAMES = ['C', 'Ds', 'Fs', 'A']
function sampleList() {
  const list: { midi: number; file: string }[] = []
  for (let o = 1; o <= 6; o++) SAMPLE_NAMES.forEach((n, i) => list.push({ midi: 12 * (o + 1) + i * 3, file: `${n}${o}.mp3` }))
  list.push({ midi: 96, file: 'C7.mp3' })
  return list
}

export function loadPiano(onProgress?: (done: number, total: number) => void) {
  if (pianoLoading) return pianoLoading
  const c = getContext()
  const list = sampleList()
  let done = 0
  pianoLoading = Promise.all(
    list.map(async ({ midi, file }) => {
      const res = await fetch(`${import.meta.env.BASE_URL}piano/${file}`)
      const buf = await c.decodeAudioData(await res.arrayBuffer())
      piano.set(midi, buf)
      onProgress?.(++done, list.length)
    }),
  ).then(() => undefined)
  return pianoLoading
}

function nearestSample(midi: number) {
  let best = 60
  let dist = Infinity
  for (const m of piano.keys()) {
    const d = Math.abs(m - midi)
    if (d < dist) { dist = d; best = m }
  }
  return best
}

const freq = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12)

// ---- Voices ----------------------------------------------------------------------

function pianoVoice(midi: number, vol: number, t: number): Voice {
  const c = getContext()
  const gain = c.createGain()
  gain.gain.value = vol
  gain.connect(master!)
  const src = c.createBufferSource()
  const sm = nearestSample(midi)
  const buf = piano.get(sm)
  if (!buf) return { gain, sources: [] }
  src.buffer = buf
  src.playbackRate.value = Math.pow(2, (midi - sm) / 12)
  src.connect(gain)
  src.start(t)
  return { gain, sources: [src] }
}

function padVoice(midi: number, vol: number, t: number, attackSec: number): Voice {
  const c = getContext()
  const gain = c.createGain()
  gain.connect(master!)
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 1200
  lp.connect(gain)
  const sources: OscillatorNode[] = []
  for (const detune of [-7, 0, 7]) {
    const o = c.createOscillator()
    o.type = 'sawtooth'
    o.frequency.value = freq(midi)
    o.detune.value = detune
    const og = c.createGain()
    og.gain.value = 0.3
    o.connect(og).connect(lp)
    o.start(t)
    sources.push(o)
  }
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(vol * 0.5, t + attackSec)
  return { gain, sources }
}

function voice(midi: number, vol: number, t: number) {
  if (settings.sound === 'piano' && piano.size) return pianoVoice(midi, vol, t)
  const attack = settings.style === 'arpeggio' ? 0.02 : settings.attack === 'soft' ? 0.45 : 0.06
  return padVoice(midi, vol, t, attack)
}

function release(voices: Voice[], at: number, fade: number) {
  for (const v of voices) {
    v.gain.gain.cancelScheduledValues(at)
    v.gain.gain.setValueAtTime(v.gain.gain.value, at)
    v.gain.gain.linearRampToValueAtTime(0, at + fade)
    v.sources.forEach((s) => { try { s.stop(at + fade + 0.05) } catch { /* already stopped */ } })
  }
}

// ---- Arpeggio clock ----------------------------------------------------------------

let timer: number | null = null
let nextTime = 0
let step = 0

function pattern(v: Voicing) {
  // Bass, then the notes up and back down: 8 steps = one bar of eighth notes.
  const up = v.notes
  const seq = [v.bass, ...up, ...up.slice(1, -1).reverse()]
  while (seq.length < 8) seq.push(...up.slice(1))
  return seq.slice(0, 8)
}

function tick() {
  const c = getContext()
  const stepSec = 60 / settings.bpm / 2
  while (nextTime < c.currentTime + 0.12) {
    if (current) {
      const seq = pattern(current)
      const midi = seq[step % seq.length]
      const v = voice(midi, step % 8 === 0 ? 0.55 : 0.4, nextTime)
      arpVoices.push(v)
      release([v], nextTime + stepSec * (step % 8 === 0 ? 8 : 3), 0.6)
      if (arpVoices.length > 40) arpVoices = arpVoices.slice(-40)
    }
    nextTime += stepSec
    step++
  }
}

function startClock() {
  if (timer !== null) return
  const c = getContext()
  nextTime = c.currentTime + 0.01
  step = 0
  timer = window.setInterval(tick, 25)
  tick()
}

function stopClock() {
  if (timer !== null) window.clearInterval(timer)
  timer = null
}

// ---- Public API ---------------------------------------------------------------------

export function setSettings(s: Partial<typeof settings>) {
  const styleChanged = s.style && s.style !== settings.style
  Object.assign(settings, s)
  if (styleChanged) stopAll()
}

/** Play a chord. In arpeggio style the running pattern simply moves to the new chord. */
export function playChord(v: Voicing) {
  const c = getContext()
  const t = c.currentTime
  current = v
  if (settings.style === 'arpeggio') {
    if (timer === null) startClock()
    else {
      // Let the old notes fade quickly so the new chord is clear.
      release(arpVoices, t, 0.25)
      arpVoices = []
    }
    return
  }
  release(held, t, settings.sound === 'pad' ? 0.9 : 0.35)
  held = [voice(v.bass, 0.6, t), ...v.notes.map((n) => voice(n, 0.42, t))]
}

export function stopAll() {
  const c = getContext()
  stopClock()
  release([...held, ...arpVoices], c.currentTime, 0.4)
  held = []
  arpVoices = []
  current = null
}
