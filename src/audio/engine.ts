// Web Audio engine: recorded piano (Salamander Grand Piano, CC BY 3.0) and a synth pad.
// Block style: a chord rings until the next one. Arpeggio style: a clocked pattern.

export type SoundName = 'piano' | 'pad' | 'layer' // layer = piano with a soft pad underneath
export type PlayStyle = 'block' | 'arpeggio' | 'manual'
export type Attack = 'soft' | 'quick'
import { barShape, buildBar, stepSeconds, type Meter, type Pattern, type Voicing } from './patterns'
export type { Meter, Pattern, Voicing }

type Voice = { midi: number; kind: 'piano' | 'pad'; at: number; gain: GainNode; sources: AudioScheduledSourceNode[] }

let ctx: AudioContext | null = null
let master: GainNode | null = null
let output: AudioNode | null = null // last node before the speakers
const piano = new Map<number, AudioBuffer>() // sample MIDI note → buffer
let pianoLoading: Promise<void> | null = null

const settings = { sound: 'piano' as SoundName, style: 'block' as PlayStyle, attack: 'quick' as Attack, bpm: 80, pattern: 'flow' as Pattern, meter: '4/4' as Meter }
let held: Voice[] = [] // block-chord voices
let arpVoices: Voice[] = []
let manualVoices: Voice[] = [] // notes played on the key strip
let padBed: Voice[] = [] // held pad chord under an arpeggio (Piano + pad)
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
    output = comp
  }
  return ctx
}

/** Also send the app's sound to another node (used by recording mode). */
export function addOutput(node: AudioNode) {
  getContext()
  output!.connect(node)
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
  if (!buf) return padVoice(midi, vol, t, 0.02)
  const src = c.createBufferSource()
  src.buffer = buf
  src.playbackRate.value = Math.pow(2, (midi - sm) / 12)
  src.connect(gain)
  src.start(t)
  return { midi, kind: 'piano', at: t, gain, sources: [src] }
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
  return { midi, kind: 'pad', at: t, gain, sources }
}

const padAttack = () => (settings.attack === 'soft' ? 0.45 : 0.06)
const pianoReady = () => settings.sound !== 'pad' && piano.size > 0

/** Block chord voices for one note: piano, pad, or both (layer). */
function blockVoices(midi: number, vol: number, t: number): Voice[] {
  if (settings.sound === 'pad' || !piano.size) return [padVoice(midi, vol, t, padAttack())]
  const out = [pianoVoice(midi, vol, t)]
  if (settings.sound === 'layer') out.push(padVoice(midi, vol * 0.55, t, Math.max(0.25, padAttack())))
  return out
}

function release(voices: Voice[], at: number, fade: number) {
  for (const v of voices) {
    v.gain.gain.cancelScheduledValues(at)
    v.gain.gain.setValueAtTime(v.gain.gain.value, at)
    v.gain.gain.linearRampToValueAtTime(0, at + fade)
    v.sources.forEach((s) => { try { s.stop(at + fade + 0.05) } catch { /* already stopped */ } })
  }
}

/** Silence notes that were scheduled but have not started yet. */
function cancelFrom(voices: Voice[], from: number) {
  const keep: Voice[] = []
  for (const v of voices) {
    if (v.at >= from - 0.001) {
      v.gain.gain.cancelScheduledValues(0)
      v.gain.gain.value = 0
      v.sources.forEach((s) => { try { s.stop() } catch { /* not started */ } })
    } else keep.push(v)
  }
  return keep
}

// ---- Arpeggio clock ----------------------------------------------------------------

let timer: number | null = null
let nextTime = 0 // start time of the next step to schedule
let step = 0 // index of that step since the bar started

function tick() {
  const c = getContext()
  const stepSec = stepSeconds(settings.meter, settings.bpm)
  const perBeat = barShape(settings.meter).perBeat
  while (nextTime < c.currentTime + 0.12) {
    if (current) {
      const { steps, pedal } = buildBar(settings.pattern, settings.meter, current)
      const st = steps[step % steps.length]
      // Small human variation: on-beat notes stay exact, others drift a few ms late.
      const t = nextTime + (step % perBeat === 0 ? 0 : Math.random() * 0.012)
      for (const midi of st.notes) {
        const vel = st.vel * (0.92 + Math.random() * 0.16)
        const v = pianoReady() ? pianoVoice(midi, vel, t) : padVoice(midi, vel, t, 0.02)
        arpVoices.push(v)
        if (!pedal) release([v], t + stepSec * (st.hold ?? 1.6), 0.25)
      }
      if (arpVoices.length > 80) arpVoices = arpVoices.slice(-80)
    }
    nextTime += stepSec
    step++
  }
}

function startClockAt(t: number) {
  if (timer !== null) window.clearInterval(timer)
  nextTime = t
  step = 0
  timer = window.setInterval(tick, 25)
  tick()
}

function stopClock() {
  if (timer !== null) window.clearInterval(timer)
  timer = null
}

/**
 * When should a new chord start? A tap a little before a beat waits for that
 * beat; any other tap starts now and becomes the new beat 1. The tempo stays steady.
 */
function snapTime(now: number) {
  if (timer === null) return now + 0.005
  const stepSec = stepSeconds(settings.meter, settings.bpm)
  const beatSec = stepSec * barShape(settings.meter).perBeat
  // Time of the beat at or before `now`, worked out from the running grid.
  const posSteps = step - (nextTime - now) / stepSec
  const perBeat = barShape(settings.meter).perBeat
  const beatIndex = Math.floor(posSteps / perBeat)
  const lastBeat = nextTime - (step - beatIndex * perBeat) * stepSec
  const frac = (now - lastBeat) / beatSec
  if (frac > 0.7) return lastBeat + beatSec // early tap: wait for the beat (at most 30% of a beat)
  return now + 0.005
}

function startPadBed(v: Voicing, t: number) {
  release(padBed, t, 0.6)
  padBed = settings.sound === 'layer' ? v.notes.map((m) => padVoice(m, 0.2, t, 0.35)) : []
}

// ---- Public API ---------------------------------------------------------------------

function strikeBlock(v: Voicing, t: number) {
  held = [...blockVoices(v.bass, 0.6, t), ...v.notes.flatMap((n) => blockVoices(n, 0.42, t))]
  struckAt = t
}

/**
 * Change settings. Switching style keeps the current chord going in the new
 * style instead of stopping (Manual waits for the key strip).
 */
export function setSettings(s: Partial<typeof settings>) {
  const prevStyle = settings.style
  const prevSound = settings.sound
  Object.assign(settings, s)
  if (!ctx || !current) return
  const t = ctx.currentTime
  if (s.style && s.style !== prevStyle) {
    // Leave the old style.
    stopClock()
    release([...held, ...arpVoices, ...manualVoices], t, 0.4)
    held = []
    arpVoices = []
    manualVoices = []
    // Enter the new one.
    if (s.style === 'arpeggio') { startPadBed(current, t); startClockAt(t + 0.005) }
    else if (s.style === 'block') { release(padBed, t, 0.4); padBed = []; strikeBlock(current, t) }
    else startPadBed(current, t)
  } else if (s.sound && s.sound !== prevSound && settings.style !== 'block') {
    startPadBed(current, t)
  }
}

/** Play a new chord. In arpeggio style the change lands on the beat (see snapTime). */
export function playChord(v: Voicing) {
  const c = getContext()
  current = v
  if (settings.style === 'arpeggio') {
    const at = snapTime(c.currentTime)
    arpVoices = cancelFrom(arpVoices, at)
    release(arpVoices, at, 0.15) // like lifting the sustain pedal on the new chord
    arpVoices = []
    startPadBed(v, at)
    startClockAt(at)
    return
  }
  const t = c.currentTime
  if (settings.style === 'manual') {
    // Like a pianist's left hand: the bass note sounds, the key strip does the rest.
    release([...held, ...manualVoices], t, 0.3)
    manualVoices = []
    held = blockVoices(v.bass, 0.55, t)
    struckAt = t
    startPadBed(v, t)
    return
  }
  release(held, t, settings.sound === 'piano' ? 0.35 : 0.9)
  strikeBlock(v, t)
}

/** Play one note from the key strip. It rings until the chord changes. */
export function playNote(midi: number) {
  const c = getContext()
  const t = c.currentTime
  // Striking the same key again replaces the old note.
  const again = manualVoices.filter((v) => v.midi === midi)
  release(again, t, 0.05)
  manualVoices = manualVoices.filter((v) => v.midi !== midi)
  manualVoices.push(pianoReady() ? pianoVoice(midi, 0.45, t) : padVoice(midi, 0.42, t, 0.02))
  if (manualVoices.length > 24) { release(manualVoices.slice(0, -24), t, 0.3); manualVoices = manualVoices.slice(-24) }
}

/**
 * Change the ringing chord (joystick, right after a tap). Notes shared by both
 * chords keep ringing; only the notes that differ change. Right after a tap (0.25 s)
 * the old notes are cut almost instantly so it sounds like one chord.
 */
export function morphChord(v: Voicing) {
  const c = getContext()
  const t = c.currentTime
  current = v
  if (settings.style !== 'block') {
    if (settings.sound === 'layer') startPadBed(v, t)
    if (settings.style === 'manual') { release(held, t, 0.1); held = blockVoices(v.bass, 0.55, t) }
    return // the pattern or key strip picks up the new notes
  }
  const wanted = [v.bass, ...v.notes]
  const justStruck = t - struckAt < 0.25
  const keep: Voice[] = []
  const drop: Voice[] = []
  for (const h of held) (wanted.includes(h.midi) && !keep.some((k) => k.midi === h.midi && k.kind === h.kind) ? keep : drop).push(h)
  release(drop, t, justStruck ? 0.02 : 0.25)
  const added = wanted.filter((m) => !keep.some((k) => k.midi === m))
  held = [...keep, ...added.flatMap((m) => blockVoices(m, m === v.bass ? 0.6 : justStruck ? 0.42 : 0.34, t))]
}

export function stopAll() {
  const c = getContext()
  stopClock()
  release([...held, ...arpVoices, ...manualVoices, ...padBed], c.currentTime, 0.4)
  held = []
  arpVoices = []
  manualVoices = []
  padBed = []
  current = null
}
