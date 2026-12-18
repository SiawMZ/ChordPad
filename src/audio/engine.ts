// Web Audio engine: recorded piano (Salamander Grand Piano, CC BY 3.0) and a synth pad.
// Block style: a chord rings until the next one. Arpeggio style: a clocked pattern.

export type SoundName = 'piano' | 'pad'
export type PlayStyle = 'block' | 'arpeggio'
export type Attack = 'soft' | 'quick'
export type Pattern = 'flow' | 'pop' | 'pulse' | 'updown'
export type Voicing = { bass: number; notes: number[] }

type Voice = { midi: number; gain: GainNode; sources: AudioScheduledSourceNode[] }

let ctx: AudioContext | null = null
let master: GainNode | null = null
const piano = new Map<number, AudioBuffer>() // sample MIDI note → buffer
let pianoLoading: Promise<void> | null = null

const settings = { sound: 'piano' as SoundName, style: 'block' as PlayStyle, attack: 'quick' as Attack, bpm: 80, pattern: 'flow' as Pattern }
let held: Voice[] = [] // block-chord voices
let arpVoices: Voice[] = []
let current: Voicing | null = null
let struckAt = 0 // when the current block chord was struck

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
  const sm = nearestSample(midi)
  const buf = piano.get(sm)
  if (!buf) return { midi, gain, sources: [] }
  const src = c.createBufferSource()
  src.buffer = buf
  src.playbackRate.value = Math.pow(2, (midi - sm) / 12)
  src.connect(gain)
  src.start(t)
  return { midi, gain, sources: [src] }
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
  return { midi, gain, sources }
}

function voice(midi: number, vol: number, t: number, arp = false) {
  if (settings.sound === 'piano' && piano.size) return pianoVoice(midi, vol, t)
  const attack = arp ? 0.02 : settings.attack === 'soft' ? 0.45 : 0.06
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

// ---- Arpeggio patterns -------------------------------------------------------------
// One bar = 8 eighth notes. Each step lists the notes to strike (empty = rest).
// `pedal`: notes ring until the chord changes, like holding the sustain pedal.

type Step = { notes: number[]; vel: number }

function buildPattern(p: Pattern, v: Voicing): { steps: Step[]; pedal: boolean } {
  const b = v.bass
  const u = v.notes
  const top = u[u.length - 1]
  const mid = u[Math.floor(u.length / 2)]
  const s = (notes: number[], vel = 0.42): Step => ({ notes, vel })
  const rest = s([], 0)
  switch (p) {
    case 'flow': // modern ballad: wide bass (root, 5th, octave) then the chord on top
      return { pedal: true, steps: [s([b], 0.6), s([b + 7], 0.36), s([b + 12], 0.4), s([u[0]], 0.38), s([mid], 0.4), s([top], 0.42), s([mid], 0.34), s([b + 12], 0.34)] }
    case 'pop': // 3+3+2 rhythm used in a lot of pop songs
      return { pedal: false, steps: [s([b, ...u], 0.5), rest, rest, s([b + 12, ...u], 0.4), rest, rest, s(u, 0.38), rest] }
    case 'pulse': // steady eighth-note chords with the bass on beats 1 and 3
      return { pedal: false, steps: [s([b, ...u], 0.48), s(u, 0.28), s(u, 0.32), s(u, 0.28), s([b + 12, ...u], 0.42), s(u, 0.28), s(u, 0.32), s(u, 0.28)] }
    case 'updown':
    default:
      return { pedal: true, steps: [s([b], 0.55), ...u.map((n) => s([n])), ...u.slice(1, -1).reverse().map((n) => s([n], 0.36)), s([b + 12], 0.34)].slice(0, 8) }
  }
}

export const PATTERN_LABELS: Record<Pattern, string> = {
  flow: 'Flowing', pop: 'Pop 3-3-2', pulse: 'Pulse', updown: 'Up and down',
}

// ---- Arpeggio clock ----------------------------------------------------------------

let timer: number | null = null
let nextTime = 0
let step = 0

function tick() {
  const c = getContext()
  const stepSec = 60 / settings.bpm / 2
  while (nextTime < c.currentTime + 0.12) {
    if (current) {
      const { steps, pedal } = buildPattern(settings.pattern, current)
      const st = steps[step % steps.length]
      // Small human variation in loudness and timing (never earlier than planned).
      const t = nextTime + (step % 8 === 0 ? 0 : Math.random() * 0.012)
      for (const midi of st.notes) {
        const vel = st.vel * (0.9 + Math.random() * 0.2)
        const v = voice(midi, vel, t, true)
        arpVoices.push(v)
        if (!pedal) release([v], t + stepSec * 1.6, 0.25)
      }
      if (arpVoices.length > 60) arpVoices = arpVoices.slice(-60)
    }
    nextTime += stepSec
    step++
  }
}

/** Start (or restart) the pattern now: the moment of the tap becomes beat 1. */
function restartClock() {
  const c = getContext()
  if (timer !== null) window.clearInterval(timer)
  nextTime = c.currentTime + 0.005
  step = 0
  timer = window.setInterval(tick, 25)
  tick()
}

function stopClock() {
  if (timer !== null) window.clearInterval(timer)
  timer = null
}

// ---- Public API ---------------------------------------------------------------------

function strikeBlock(v: Voicing, t: number) {
  held = [voice(v.bass, 0.6, t), ...v.notes.map((n) => voice(n, 0.42, t))]
  struckAt = t
}

/**
 * Change settings. Switching Block ↔ Arpeggio keeps the current chord going
 * in the new style instead of stopping.
 */
export function setSettings(s: Partial<typeof settings>) {
  const prevStyle = settings.style
  Object.assign(settings, s)
  if (!ctx || !s.style || s.style === prevStyle || !current) return
  const t = ctx.currentTime
  if (s.style === 'arpeggio') {
    release(held, t, 0.5)
    held = []
    restartClock()
  } else {
    stopClock()
    release(arpVoices, t, 0.3)
    arpVoices = []
    strikeBlock(current, t)
  }
}

/** Play a new chord. In arpeggio style the tap becomes beat 1 of the pattern. */
export function playChord(v: Voicing) {
  const c = getContext()
  const t = c.currentTime
  current = v
  if (settings.style === 'arpeggio') {
    release(arpVoices, t, 0.18)
    arpVoices = []
    restartClock()
    return
  }
  release(held, t, settings.sound === 'pad' ? 0.9 : 0.35)
  strikeBlock(v, t)
}

/**
 * Change the ringing chord (joystick). Notes shared by both chords keep ringing;
 * only the notes that differ change. Right after a tap (0.25 s) the old notes
 * are cut almost instantly so the two actions sound like one chord.
 */
export function morphChord(v: Voicing) {
  const c = getContext()
  const t = c.currentTime
  current = v
  if (settings.style === 'arpeggio') return // the running pattern picks up the new notes
  const wanted = [v.bass, ...v.notes]
  const justStruck = t - struckAt < 0.25
  const keep: Voice[] = []
  const drop: Voice[] = []
  for (const h of held) (wanted.includes(h.midi) && !keep.some((k) => k.midi === h.midi) ? keep : drop).push(h)
  release(drop, t, justStruck ? 0.02 : 0.25)
  const added = wanted.filter((m) => !keep.some((k) => k.midi === m))
  held = [...keep, ...added.map((m, i) => voice(m, i === 0 && m === v.bass ? 0.6 : justStruck ? 0.42 : 0.34, t))]
}

export function stopAll() {
  const c = getContext()
  stopClock()
  release([...held, ...arpVoices], c.currentTime, 0.4)
  held = []
  arpVoices = []
  current = null
}
