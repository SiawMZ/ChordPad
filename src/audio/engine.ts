// Web Audio engine: recorded piano (Salamander Grand Piano, CC BY 3.0) and a synth pad.
// Block style: a chord rings until the next one. Arpeggio style: a clocked pattern.

export type SoundName = 'piano' | 'pad' | 'layer' // layer = piano with a soft pad underneath
export type PlayStyle = 'block' | 'arpeggio'
export type Attack = 'soft' | 'quick'
export type PadTone = 'warm' | 'air' | 'soft'
/** When a tapped chord starts in Arpeggio: at once (the tap is beat 1), or on the next beat or bar of a steady beat. */
export type Timing = 'free' | 'beat' | 'bar' | 'push'
/** A short fill in the beat before a waiting chord: none, chosen for each change (Auto), a bass walk, or a quick run up. */
export type Fill = 'off' | 'auto' | 'walk' | 'run'
/** The fills a chord change can get. Auto picks one of these for each change. */
export type FillKind = 'none' | 'walk' | 'pass' | 'octave' | 'run' | 'rundown'
import { allNotesOff, midiOff, midiOn } from './midi'
import { barShape, buildBar, stepSeconds, type Meter, type Pattern, type Voicing } from './patterns'
export type { Meter, Pattern, Voicing }

type Voice = { midi: number; kind: 'piano' | 'pad'; at: number; gain: GainNode; sources: AudioScheduledSourceNode[]; sentMidi?: boolean; finger?: string }

let ctx: AudioContext | null = null
let master: GainNode | null = null
let output: AudioNode | null = null // last node before the speakers
let pianoBus: GainNode | null = null
let padBus: GainNode | null = null
let reverbReturn: GainNode | null = null
let pianoSend: GainNode | null = null // how much piano goes into the reverb
let padSend: GainNode | null = null
const piano = new Map<number, AudioBuffer>() // sample MIDI note → buffer
let pianoLoading: Promise<void> | null = null

// `settings` = what the player has chosen. `live` = what is sounding now.
// Choices move into `live` on the next chord tap, so a change never cuts or
// re-strikes the ringing chord. Tempo (bpm) is the exception: it applies at once.
const settings = { sound: 'piano' as SoundName, style: 'block' as PlayStyle, attack: 'quick' as Attack, bpm: 80, pattern: 'flow' as Pattern, meter: '4/4' as Meter, padTone: 'soft' as PadTone, timing: 'free' as Timing, fill: 'off' as Fill, scale: [0, 2, 4, 5, 7, 9, 11], section: '' }
const live = { ...settings }
let held: Voice[] = [] // block-chord voices
let arpVoices: Voice[] = []
let manualVoices: Voice[] = [] // notes played on the key strip
let padBed: Voice[] = [] // held pad chord under an arpeggio (Piano + pad)
let current: Voicing | null = null
let struckAt = 0 // when the current block chord was struck
let arpBoost = 1 // > 1 after a heavy (two-finger) tap in Arpeggio, until the next chord
// A chord tapped in Next beat / Next bar timing, waiting for its beat. A newer tap replaces it.
type Waiting = { v: Voicing; at: number; choices: typeof settings; heavy: boolean; push: boolean; fill: FillKind; tappedAt: number }
let pending: Waiting | null = null
/** A second chord tapped while one was already waiting for the bar: it follows the first. */
let queued: Waiting | null = null
let lastFill: FillKind = 'none'
/** The fills Auto picked, newest last (for tests and the demo log). */
export const fillHistory: FillKind[] = []
/** After a push, the chord is already ringing: skip the next bar's first step. */
let skipDownbeat = false
// How late a tap can be and still count for the beat (or bar) that just passed, in beats.
const LATE_GRACE_BEATS = 0.25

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
    buildEffects(ctx, master)
  }
  return ctx
}

/**
 * Effects: a generated reverb (a short "room" made from decaying noise) and a
 * stereo chorus for the pad. The Reverb knob sets how much of each goes into the room.
 */
function buildEffects(c: AudioContext, out: GainNode) {
  const reverb = c.createConvolver()
  reverb.buffer = makeImpulse(c, 2.8)
  reverbReturn = c.createGain()
  reverbReturn.gain.value = 0.5
  reverb.connect(reverbReturn).connect(out)

  pianoBus = c.createGain()
  pianoBus.connect(out)
  pianoSend = c.createGain()
  pianoSend.gain.value = PIANO_SEND
  pianoBus.connect(pianoSend).connect(reverb)

  padBus = c.createGain()
  // Chorus: the dry pad plus two slightly delayed, gently wobbling copies, left and right.
  padBus.connect(out)
  for (const [base, rate, pan] of [[0.013, 0.23, -0.7], [0.019, 0.31, 0.7]] as const) {
    const d = c.createDelay(0.05)
    d.delayTime.value = base
    const lfo = c.createOscillator()
    lfo.frequency.value = rate
    const depth = c.createGain()
    depth.gain.value = 0.003
    lfo.connect(depth).connect(d.delayTime)
    lfo.start()
    const p = c.createStereoPanner()
    p.pan.value = pan
    const g = c.createGain()
    g.gain.value = 0.55
    padBus.connect(d).connect(g).connect(p).connect(out)
  }
  padSend = c.createGain()
  padSend.gain.value = PAD_SEND
  padBus.connect(padSend).connect(reverb)
}

// Reverb sends at the knob's middle (50%). Piano samples fade fast, so the piano needs a
// bigger send than the pad to give a tail of similar size (measured: tools/reverb-check.mjs).
const PIANO_SEND = 1.0
const PAD_SEND = 0.6
/**
 * Reverb knob → send level. 50% keeps the original sound; the curve rises steeply so the
 * top of the knob is clearly wetter (4× the middle for both) and 0 is dry.
 */
const reverbCurve = (k: number, top: number) => Math.pow(2 * k, Math.log2(top))

/** A stereo reverb impulse: noise that fades away over `seconds`. */
function makeImpulse(c: AudioContext, seconds: number) {
  const len = Math.floor(c.sampleRate * seconds)
  const buf = c.createBuffer(2, len, c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch)
    for (let i = 0; i < len; i++) {
      const t = i / c.sampleRate
      data[i] = (Math.random() * 2 - 1) * Math.exp(-t * 2.4) * (t < 0.01 ? t / 0.01 : 1)
    }
  }
  return buf
}

/** Turn the phone's own sound on or off (off when a laptop plays the notes over MIDI). */
export function setLocalSound(on: boolean) {
  getContext()
  master!.gain.value = on ? 0.8 : 0
}

/** Knob levels (0–1): piano volume, pad volume, reverb amount. */
export function setMix(m: { piano: number; pad: number; reverb: number }) {
  getContext()
  pianoBus!.gain.value = m.piano * 1.4
  padBus!.gain.value = m.pad * 1.4
  // The reverb knob turns up the sends (more of each instrument goes into the room).
  pianoSend!.gain.value = PIANO_SEND * reverbCurve(m.reverb, 4)
  padSend!.gain.value = PAD_SEND * reverbCurve(m.reverb, 4)
}

/** Also send the notes to MIDI out, when a MIDI device is chosen. */
// MIDI note length. 'tap': notes end when the finger lifts (like a real keyboard),
// so a synth on the laptop plays each tap once. 'hold': notes last until the next chord.
let midiNoteMode: 'tap' | 'hold' = 'tap'
let fingerNotes: Voice[] = [] // MIDI notes held by a finger (released by fingerUp)
const MIN_MIDI_NOTE = 0.12 // a very short tap still sounds on the synth

export function setMidiNoteMode(m: 'tap' | 'hold') { midiNoteMode = m }

/**
 * Also send the note to MIDI out. `finger` names what holds it ('pad' or a strip key);
 * `autoOff` gives arpeggio notes their own length.
 */
function sendMidi(v: Voice, vol: number, opts: { finger?: string; autoOff?: number } = {}) {
  const c = getContext()
  midiOn(c, v.midi, vol, v.at)
  if (midiNoteMode === 'tap' && opts.autoOff) {
    midiOff(c, v.midi, v.at + opts.autoOff)
    return v
  }
  v.sentMidi = true
  if (midiNoteMode === 'tap' && opts.finger) { v.finger = opts.finger; fingerNotes.push(v) }
  return v
}

/** A finger lifted: end its MIDI notes (the phone's own sound keeps ringing). */
export function fingerUp(finger: string) {
  if (!ctx) return
  const now = ctx.currentTime
  fingerNotes = fingerNotes.filter((v) => {
    if (v.finger !== finger) return true
    if (v.sentMidi) { midiOff(ctx!, v.midi, Math.max(now, v.at + MIN_MIDI_NOTE)); v.sentMidi = false }
    return false
  })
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
  gain.connect(pianoBus!)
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

// Pad tones, all made from simple waves (no samples, nothing to license):
// warm = two detuned saws + a soft triangle, gently filtered;
// air  = brighter and thinner, with the low end cut, for a shimmering wash;
// soft = mellow triangles and a sine, like a quiet organ or choir.
const PAD_TONES: Record<PadTone, { waves: [OscillatorType, number, number][]; cutoff: number; q: number; highpass: number; level: number }> = {
  warm: { waves: [['sawtooth', -9, 0.28], ['sawtooth', 9, 0.28], ['triangle', -1200, 0.35]], cutoff: 950, q: 0.6, highpass: 60, level: 0.24 },
  air: { waves: [['sawtooth', -12, 0.22], ['sawtooth', 12, 0.22], ['square', 1200, 0.05]], cutoff: 2600, q: 0.9, highpass: 320, level: 0.5 },
  soft: { waves: [['triangle', -6, 0.45], ['triangle', 6, 0.45], ['sine', 1200, 0.18]], cutoff: 1800, q: 0.5, highpass: 80, level: 0.18 },
}

function padVoice(midi: number, vol: number, t: number, attackSec: number): Voice {
  const c = getContext()
  const tone = PAD_TONES[live.padTone] ?? PAD_TONES.soft
  const gain = c.createGain()
  gain.connect(padBus!)
  const hp = c.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.value = tone.highpass
  hp.connect(gain)
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.Q.value = tone.q
  // The filter opens a little as the note swells, then breathes slowly.
  lp.frequency.setValueAtTime(tone.cutoff * 0.6, t)
  lp.frequency.linearRampToValueAtTime(tone.cutoff, t + Math.max(0.3, attackSec * 2))
  lp.connect(hp)
  const breathe = c.createOscillator()
  breathe.frequency.value = 0.18 + Math.random() * 0.08
  const breatheDepth = c.createGain()
  breatheDepth.gain.value = tone.cutoff * 0.12
  breathe.connect(breatheDepth).connect(lp.frequency)
  breathe.start(t)
  const sources: AudioScheduledSourceNode[] = [breathe]
  for (const [type, detune, amp] of tone.waves) {
    const o = c.createOscillator()
    o.type = type
    o.frequency.value = freq(midi)
    o.detune.value = detune
    const og = c.createGain()
    og.gain.value = amp
    o.connect(og).connect(lp)
    o.start(t)
    sources.push(o)
  }
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(vol * tone.level, t + attackSec)
  return { midi, kind: 'pad', at: t, gain, sources }
}

const padAttack = () => (live.attack === 'soft' ? 0.45 : 0.06)
const pianoReady = () => live.sound !== 'pad' && piano.size > 0

/** Block chord voices for one note: piano, pad, or both (layer). */
function blockVoices(midi: number, vol: number, t: number): Voice[] {
  if (live.sound === 'pad' || !piano.size) return [sendMidi(padVoice(midi, vol, t, padAttack()), vol, { finger: 'pad' })]
  const out = [sendMidi(pianoVoice(midi, vol, t), vol, { finger: 'pad' })]
  if (live.sound === 'layer') out.push(padVoice(midi, vol * 0.55, t, Math.max(0.25, padAttack())))
  return out
}

function release(voices: Voice[], at: number, fade: number) {
  for (const v of voices) {
    if (v.sentMidi) { midiOff(getContext(), v.midi, at); v.sentMidi = false }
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
      // A MIDI note-on already sent for later can't be taken back: end it right after it starts.
      if (v.sentMidi) { midiOff(getContext(), v.midi, v.at + 0.002); v.sentMidi = false }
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
  const stepSec = stepSeconds(live.meter, settings.bpm)
  const perBeat = barShape(live.meter).perBeat
  while (nextTime < c.currentTime + 0.12) {
    // A waiting chord takes over on its beat; the pattern carries on from where it is.
    // The beat before a waiting chord: a fill leads into it instead of the pattern.
    if (pending && pending.fill !== 'none' && nextTime < pending.at - 0.001 && nextTime >= pending.at - stepSec * perBeat - 0.001) {
      if (playFill(nextTime, stepSec, perBeat)) {
        nextTime += stepSec
        step++
        continue
      }
    }
    if (pending && nextTime >= pending.at - 0.001) {
      const push = pending.push
      applyPending()
      if (push) {
        playPush(nextTime, stepSec)
        nextTime += stepSec
        step++
        continue
      }
    }
    if (skipDownbeat && step % barShape(live.meter).steps === 0) {
      skipDownbeat = false
      nextTime += stepSec
      step++
      continue
    }
    // Small human variation: on-beat notes stay exact, others drift a few ms late.
    playStep(step, nextTime + (step % perBeat === 0 ? 0 : Math.random() * 0.012), stepSec)
    nextTime += stepSec
    step++
  }
}

/** Schedule step `i` of the pattern (counted from beat 1) at time `t`. */
function playStep(i: number, t: number, stepSec: number) {
  if (!current) return
  const { steps, pedal } = buildBar(live.pattern, live.meter, current)
  const st = steps[i % steps.length]
  for (const midi of st.notes) {
    const vel = Math.min(0.95, st.vel * (0.92 + Math.random() * 0.16) * arpBoost)
    const v = sendMidi(pianoReady() ? pianoVoice(midi, vel, t) : padVoice(midi, vel, t, 0.02), vel, { autoOff: stepSec * (st.hold ?? 0.9) })
    arpVoices.push(v)
    if (!pedal) release([v], t + stepSec * (st.hold ?? 1.6), 0.25)
  }
  // A 16th note halfway through the step.
  if (st.and) {
    const ta = t + stepSec / 2
    for (const midi of st.and.notes) {
      const vel = Math.min(0.95, st.and.vel * (0.92 + Math.random() * 0.16) * arpBoost)
      arpVoices.push(sendMidi(pianoReady() ? pianoVoice(midi, vel, ta) : padVoice(midi, vel, ta, 0.02), vel, { autoOff: stepSec * 0.45 }))
    }
  }
  if (arpVoices.length > 80) { release(arpVoices.slice(0, -80), getContext().currentTime, 0.05); arpVoices = arpVoices.slice(-80) }
}

/** Scale notes next to `target`: `n` below it (rising), or `n` above it (falling). */
function scaleNeighbours(target: number, n: number, scale: number[], from: 'below' | 'above') {
  const out: number[] = []
  const pc = (x: number) => ((x % 12) + 12) % 12
  for (let x = target + (from === 'below' ? -1 : 1); out.length < n && Math.abs(x - target) < 24; x += from === 'below' ? -1 : 1) {
    if (scale.includes(pc(x))) out.push(x)
  }
  return from === 'below' ? out.reverse() : out
}

/**
 * Auto: which fill suits this chord change? A pianist looks at how far the bass moves,
 * where the change falls in the song, and avoids the same fill twice in a row.
 */
export function chooseFill(fromBass: number, toBass: number, place: 'mid' | 'line' | 'section', last: FillKind): FillKind {
  const d = ((toBass - fromBass) % 12 + 12) % 12
  const dist = Math.min(d, 12 - d) // 0 same, 1-2 a step, 3-4 a third, 5-6 a fourth or fifth
  let pick: FillKind
  if (place === 'section') pick = 'run'
  else if (place === 'line') pick = dist >= 5 ? 'walk' : 'run'
  else if (dist === 0) pick = 'octave'
  else if (dist <= 2) pick = 'none'
  else if (dist <= 4) pick = 'pass'
  else pick = 'walk'
  // Variety: the same fill twice in a row sounds mechanical, so swap for a close cousin.
  const cousin: Record<FillKind, FillKind> = { walk: 'pass', pass: 'walk', run: 'rundown', rundown: 'run', octave: 'none', none: 'none' }
  return pick !== 'none' && pick === last ? cousin[pick] : pick
}

/**
 * One step of the fill into the waiting chord, scheduled at `t`. Returns false when
 * this step isn't part of the fill, so the pattern plays it as usual.
 */
function playFill(t: number, stepSec: number, perBeat: number): boolean {
  if (!pending || !current) return false
  const { v, choices, fill } = pending
  const k = Math.max(1, Math.round((pending.at - t) / stepSec)) // steps left before the chord
  const j = perBeat - k // which step of the fill this is
  if (j < 0) return false
  const sound = (midi: number, vel: number, at: number, len: number) => {
    const voice = sendMidi(pianoReady() ? pianoVoice(midi, vel, at) : padVoice(midi, vel, at, 0.02), vel, { autoOff: stepSec * len })
    arpVoices.push(voice)
  }
  const target = v.bass
  const up = target >= current.bass
  const top = Math.max(...v.notes)
  const pair = (notes: number[], base: number) => {
    const a = notes[j * 2], b = notes[j * 2 + 1]
    if (a !== undefined) sound(a, base, t, 0.45)
    if (b !== undefined) sound(b, base + 0.04, t + stepSec / 2, 0.45)
  }
  switch (fill) {
    case 'walk': {
      // Bass walk: scale steps leading to the new bass, from below when it goes up.
      const midi = scaleNeighbours(target, perBeat, choices.scale, up ? 'below' : 'above')[j]
      if (midi !== undefined) sound(midi, 0.46 + 0.04 * j, t, 0.9)
      return true
    }
    case 'pass': {
      // One passing note on the last eighth, the scale note next to the new bass.
      if (k !== 1) return false
      const midi = scaleNeighbours(target, 1, choices.scale, up ? 'below' : 'above')[0]
      if (midi !== undefined) sound(midi, 0.48, t, 0.9)
      return true
    }
    case 'octave': {
      // The same bass again: jump it up an octave and back, so the chord moves.
      const notes = [current.bass, current.bass + 12, current.bass + 7]
      sound(notes[j] ?? current.bass + 12, 0.44 + 0.03 * j, t, 0.9)
      return true
    }
    case 'run':
      // Quick 16ths climbing to just below the new chord's top note.
      pair(scaleNeighbours(top, perBeat * 2, choices.scale, 'below'), 0.28 + (0.14 * j) / perBeat)
      return true
    case 'rundown':
      // Quick 16ths falling to just above the new chord's top note.
      pair(scaleNeighbours(top, perBeat * 2, choices.scale, 'above').reverse(), 0.4 - (0.08 * j) / perBeat)
      return true
    default:
      return false
  }
}

/** A push: the whole chord, accented, half a beat before the bar. It rings across the bar line. */
function playPush(t: number, stepSec: number) {
  if (!current) return
  const { pedal } = buildBar(live.pattern, live.meter, current)
  const notes = [...new Set([current.bass, ...current.notes])]
  for (const midi of notes) {
    const vel = Math.min(0.95, (midi === current.bass ? 0.56 : 0.44) * arpBoost)
    const voice = sendMidi(pianoReady() ? pianoVoice(midi, vel, t) : padVoice(midi, vel, t, 0.02), vel, { autoOff: stepSec * 2.6 })
    arpVoices.push(voice)
    if (!pedal) release([voice], t + stepSec * 3, 0.25)
  }
  skipDownbeat = true
}

/** The old chord hands over to a new one at `at`, like lifting the sustain pedal, without restarting the beat. */
function handOver(v: Voicing, at: number) {
  release([...held, ...manualVoices], at, 0.3)
  held = []
  manualVoices = []
  arpVoices = cancelFrom(arpVoices, at)
  release(arpVoices, at, 0.15)
  arpVoices = []
  current = v
  startPadBed(v, at)
}

function applyPending() {
  if (!pending) return
  const p = pending
  pending = null
  Object.assign(live, p.choices)
  arpBoost = p.heavy ? 1.6 : 1
  handOver(p.v, p.at)
  if (queued) { pending = queued; queued = null }
}

/**
 * Next beat / Next bar: when should the tapped chord start on the running beat?
 * Returns the start time and step, or null to start at once (the tap was only a
 * little late for the beat that just passed).
 */
function quantizedStart(now: number, unit: 'beat' | 'bar' | 'push') {
  const stepSec = stepSeconds(live.meter, settings.bpm)
  const shape = barShape(live.meter)
  const size = unit === 'beat' ? shape.perBeat : shape.steps
  const pos = step - (nextTime - now) / stepSec // where `now` is, in steps since beat 1
  const prev = Math.floor(pos / size) * size
  if (unit === 'push') {
    // The last eighth of the bar. A tap already inside it pushes at once.
    const target = prev + size - 1
    if (pos >= target - 0.05) return { late: false as const, now: true as const, at: now + 0.005, step: target, stepSec }
    return { late: false as const, now: false as const, at: nextTime + (target - step) * stepSec, step: target, stepSec }
  }
  if ((pos - prev) / shape.perBeat <= LATE_GRACE_BEATS) return { late: true as const, prev, pos, stepSec }
  const at = nextTime + (prev + size - step) * stepSec
  return { late: false as const, now: false as const, at, step: prev + size, stepSec }
}

function startClockAt(t: number) {
  realignMetronome(t) // the tap is beat 1 for the metronome too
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
function snapTime(now: number): { at: number; grid: number } {
  if (timer === null) return { at: now + 0.005, grid: now + 0.005 }
  const stepSec = stepSeconds(live.meter, settings.bpm)
  const beatSec = stepSec * barShape(live.meter).perBeat
  // Time of the beat at or before `now`, worked out from the running grid.
  const posSteps = step - (nextTime - now) / stepSec
  const perBeat = barShape(live.meter).perBeat
  const beatIndex = Math.floor(posSteps / perBeat)
  const lastBeat = nextTime - (step - beatIndex * perBeat) * stepSec
  const frac = (now - lastBeat) / beatSec
  if (frac > 0.7) return { at: lastBeat + beatSec, grid: lastBeat + beatSec } // early tap: wait for the beat (at most 30% of a beat)
  // A little late for the beat that just passed: the chord starts now, but the beat stays
  // where it was, so the bars don't drift by the lateness of every tap.
  if (frac <= LATE_GRACE_BEATS) return { at: now + 0.005, grid: lastBeat }
  return { at: now + 0.005, grid: now + 0.005 }
}

function startPadBed(v: Voicing, t: number) {
  release(padBed, t, 0.6)
  padBed = live.sound === 'layer' ? v.notes.map((m) => padVoice(m, 0.2, t, 0.35)) : []
}

// ---- Public API ---------------------------------------------------------------------

function strikeBlock(v: Voicing, t: number) {
  held = [...blockVoices(v.bass, 0.6, t), ...v.notes.flatMap((n) => blockVoices(n, 0.42, t))]
  struckAt = t
}

/** Record the player's choices. They take effect on the next chord tap (tempo at once). */
export function setSettings(s: Partial<typeof settings>) {
  Object.assign(settings, s)
}

/**
 * Play a new chord. This is where new choices (style, sound, pattern) take over:
 * whatever was ringing hands over to the new chord in the new style.
 */
export function playChord(v: Voicing): number {
  const c = getContext()
  const t = c.currentTime
  // A newer tap replaces a chord still waiting, unless (Next bar / Push) that chord was
  // tapped a while ago: then both play, the earlier one first (see below).
  const hadQueue = queued !== null
  const earlier = hadQueue ? null : pending
  if (hadQueue) queued = null // two were waiting: this tap replaces the second
  else pending = null
  skipDownbeat = false
  const prevStyle = live.style
  const styleChanged = settings.style !== prevStyle
  // Next beat / Next bar: the beat keeps running and the chord waits for it.
  if (settings.timing !== 'free' && settings.style === 'arpeggio' && !styleChanged && settings.meter === live.meter && timer !== null && current) {
    const q = quantizedStart(t, settings.timing)
    if (q.late) {
      // Just after the beat: start now, replaying the beat's notes, and stay on the beat.
      Object.assign(live, settings)
      arpBoost = 1
      handOver(v, t + 0.005)
      playStep(q.prev, t + 0.005, q.stepSec)
      step = Math.ceil(q.pos + 0.01)
      nextTime = t + (step - q.pos) * q.stepSec
      return 0
    }
    if (q.now) {
      // Inside the last eighth already: push now, and keep the beat.
      Object.assign(live, settings)
      arpBoost = 1
      handOver(v, q.at)
      playPush(q.at, q.stepSec)
      // The rest of this last eighth belongs to the push: carry on from the next bar.
      if (step <= q.step) { nextTime += (q.step + 1 - step) * q.stepSec; step = q.step + 1 }
      return 0
    }
    // Two chords before one bar line (say G then A in the same bar): a chord you tapped is
    // never dropped. The one already waiting comes in on the next beat; this one takes the bar.
    let first: Waiting | null = hadQueue ? pending : null
    if (earlier && (settings.timing === 'bar' || settings.timing === 'push') && t - earlier.tappedAt > 0.4) {
      const qb = quantizedStart(t, 'beat')
      if (qb.late) {
        if (earlier.fill !== 'none' && fillHistory.length) fillHistory[fillHistory.length - 1] = 'none'
        Object.assign(live, earlier.choices)
        arpBoost = 1
        handOver(earlier.v, t + 0.005)
        playStep(qb.prev, t + 0.005, qb.stepSec)
        step = Math.ceil(qb.pos + 0.01)
        nextTime = t + (step - qb.pos) * qb.stepSec
      } else if (qb.at < q.at - 0.001) {
        earlier.at = qb.at
        earlier.push = false
        if (earlier.fill !== 'none' && fillHistory.length) fillHistory[fillHistory.length - 1] = 'none'
        earlier.fill = 'none' // no room for a fill
        if (qb.at < nextTime - 0.001) {
          arpVoices = cancelFrom(arpVoices, qb.at)
          nextTime = qb.at
          step = qb.step
        }
        first = earlier
      }
    }
    const from = first?.v ?? current
    // Which fill leads into it: the section's own, or Auto's choice for this change.
    let fill: FillKind = settings.fill === 'off' ? 'none' : settings.fill === 'auto' ? 'none' : settings.fill
    if (settings.fill === 'auto') {
      const { steps } = barShape(live.meter)
      // On a bar line (or a push just before it), every 4th bar starts a new line of the song.
      const toBar = (steps - (q.step % steps)) % steps
      const bar = (q.step + toBar) / steps
      const place = settings.section !== live.section ? 'section' : toBar <= 1 && bar % 4 === 0 ? 'line' : 'mid'
      fill = chooseFill(from.bass, v.bass, place, lastFill)
      lastFill = fill
      fillHistory.push(fill)
      if (fillHistory.length > 64) fillHistory.shift()
    }
    const mine: Waiting = { v, at: q.at, choices: { ...settings }, heavy: false, push: settings.timing === 'push', fill, tappedAt: t }
    if (first) { pending = first; queued = mine; return q.at - t }
    pending = mine
    // Steps already scheduled past that beat were for the old chord: take them back.
    if (q.at < nextTime - 0.001) {
      arpVoices = cancelFrom(arpVoices, q.at)
      nextTime = q.at
      step = q.step
    }
    return q.at - t
  }
  // Changing to or from Arpeggio: stop the old style's notes at the change.
  if (styleChanged && prevStyle === 'arpeggio') {
    stopClock()
    arpVoices = cancelFrom(arpVoices, t)
    release(arpVoices, t, 0.15)
    arpVoices = []
  }
  // When the pattern keeps running (Arpeggio → Arpeggio), the change lands on the beat.
  const snap = settings.style === 'arpeggio' && !styleChanged ? snapTime(t) : { at: t + 0.005, grid: t + 0.005 }
  const at = snap.at
  Object.assign(live, settings)
  arpBoost = 1
  current = v

  if (live.style === 'arpeggio') {
    release([...held, ...manualVoices], at, 0.3)
    held = []
    manualVoices = []
    arpVoices = cancelFrom(arpVoices, at)
    // Old notes that only just started (a late tap): cut them short so they don't clash with the new bass.
    release(arpVoices.filter((x) => x.at >= snap.grid - 0.001), at, 0.04)
    release(arpVoices.filter((x) => x.at < snap.grid - 0.001), at, 0.15) // like lifting the sustain pedal on the new chord
    arpVoices = []
    startPadBed(v, at)
    // The clock restarts from the beat (in the past for a late tap): its first step sounds at once.
    startClockAt(snap.grid)
    return at - t
  }
  // Block and Manual: the chord pad plays the whole chord, ringing until the next one.
  release([...held, ...manualVoices], t, live.sound === 'piano' ? 0.35 : 0.9)
  manualVoices = []
  release(padBed, t, 0.6)
  padBed = []
  strikeBlock(v, t)
  return 0
}

/** A melody note's finger lifted: let it fade like a piano key without the pedal. */
export function releaseNote(midi: number) {
  if (!ctx) return
  const going = manualVoices.filter((v) => v.midi === midi)
  release(going, ctx.currentTime, 0.25)
  manualVoices = manualVoices.filter((v) => v.midi !== midi)
}

/** Play one note from the key strip. It rings until the chord changes (or releaseNote). */
export function playNote(midi: number) {
  const c = getContext()
  const t = c.currentTime
  // Striking the same key again replaces the old note.
  const again = manualVoices.filter((v) => v.midi === midi)
  release(again, t, 0.05)
  manualVoices = manualVoices.filter((v) => v.midi !== midi)
  manualVoices.push(sendMidi(pianoReady() ? pianoVoice(midi, 0.45, t) : padVoice(midi, 0.42, t, 0.02), 0.45, { finger: `key:${midi}` }))
  if (manualVoices.length > 24) { release(manualVoices.slice(0, -24), t, 0.3); manualVoices = manualVoices.slice(-24) }
}

/**
 * Heavy chord (a second finger on the same pad, right after the tap): the chord that
 * just started gets louder and fuller, with a low bass octave and a high top note,
 * like a pianist striking harder. In Arpeggio the pattern plays louder until the next chord.
 */
export function heavy() {
  if (!ctx || !current) return
  const t = ctx.currentTime
  if (pending) { pending.heavy = true; return }
  if (live.style === 'arpeggio') { arpBoost = 1.6; return }
  for (const v of held) {
    v.gain.gain.cancelScheduledValues(t)
    v.gain.gain.setValueAtTime(v.gain.gain.value, t)
    v.gain.gain.linearRampToValueAtTime(Math.min(1, v.gain.gain.value * 1.6), t + 0.015)
  }
  const extra = [...(current.bass - 12 >= 28 ? [current.bass - 12] : []), current.notes[current.notes.length - 1] + 12]
  held = [...held, ...extra.flatMap((m) => blockVoices(m, 0.5, t))]
}

/**
 * Change the ringing chord (joystick, right after a tap). Notes shared by both
 * chords keep ringing; only the notes that differ change. Right after a tap (0.25 s)
 * the old notes are cut almost instantly so it sounds like one chord.
 */
export function morphChord(v: Voicing) {
  const c = getContext()
  const t = c.currentTime
  if (pending) { pending.v = v; return } // still waiting: it starts as the new chord
  current = v
  if (live.style === 'arpeggio') {
    if (live.sound === 'layer') startPadBed(v, t)
    return // the running pattern picks up the new notes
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

// ---- Melody (a section's typed number notation, played over the chords) ------------

let melodyVoices: Voice[] = []

/**
 * Play a melody starting `delay` seconds from now, in time with the song's tempo.
 * One beat = a quarter note (an eighth in 6/8). It keeps going across chord changes.
 */
export function playMelody(notes: { midi: number | null; start: number; len: number }[], delay: number) {
  stopMelody()
  const t0 = getContext().currentTime + Math.max(0.005, delay)
  const stepSec = stepSeconds(settings.meter, settings.bpm)
  const beatSec = settings.meter === '6/8' ? stepSec : stepSec * barShape(settings.meter).perBeat
  for (const n of notes) {
    if (n.midi === null) continue
    const t = t0 + n.start * beatSec
    const len = n.len * beatSec
    const vel = 0.55
    const v = sendMidi(pianoReady() ? pianoVoice(n.midi, vel, t) : padVoice(n.midi, vel, t, 0.02), vel, { autoOff: len * 0.95 })
    melodyVoices.push(v)
    release([v], t + len * 0.97, 0.12)
  }
}

export function stopMelody() {
  const t = getContext().currentTime
  melodyVoices = cancelFrom(melodyVoices, t)
  release(melodyVoices, t, 0.2)
  melodyVoices = []
}

export function stopAll() {
  const c = getContext()
  stopClock()
  stopMelody()
  pending = null
  queued = null
  skipDownbeat = false
  release([...held, ...arpVoices, ...manualVoices, ...padBed], c.currentTime, 0.4)
  allNotesOff()
  held = []
  arpVoices = []
  manualVoices = []
  padBed = []
  current = null
}

// ---- Metronome ------------------------------------------------------------------------
// Beat lights (and an optional click) at the song's tempo. In Arpeggio it follows the
// pattern: a chord tap is beat 1. In Block it keeps its own steady time.

type BeatListener = (beat: number, beatsPerBar: number) => void
let metroTimer: number | null = null
let metroNext = 0 // audio time of the next beat
let metroBeat = 0 // index of that beat in the bar
let metroGen = 0 // ignores beat lights scheduled before a realign
let metroClick = false
let beatListener: BeatListener | null = null

export function beatsPerBar(m: Meter) { return m === '3/4' ? 3 : m === '2/4' || m === '6/8' ? 2 : 4 }
const beatSeconds = () => 60 / settings.bpm // BPM counts the beat you would clap (6/8 in 2)

export function onBeat(fn: BeatListener | null) { beatListener = fn }
export function setMetronomeClick(on: boolean) { metroClick = on }
export const metronomeRunning = () => metroTimer !== null

function click(t: number, accent: boolean) {
  const c = getContext()
  const o = c.createOscillator()
  o.frequency.value = accent ? 1760 : 1175
  const g = c.createGain()
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(accent ? 0.35 : 0.22, t + 0.002)
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.05)
  o.connect(g).connect(c.destination) // straight to the speaker: not in MIDI, not in the reverb
  o.start(t)
  o.stop(t + 0.06)
}

function metroTick() {
  const c = getContext()
  const bpb = beatsPerBar(settings.meter)
  while (metroNext < c.currentTime + 0.1) {
    const beat = metroBeat % bpb
    if (metroClick) click(metroNext, beat === 0)
    const gen = metroGen
    const delay = Math.max(0, (metroNext - c.currentTime) * 1000)
    window.setTimeout(() => { if (gen === metroGen) beatListener?.(beat, bpb) }, delay)
    metroBeat = beat + 1
    metroNext += beatSeconds()
  }
}

export function startMetronome() {
  if (metroTimer !== null) return
  const c = getContext()
  metroGen++
  metroNext = c.currentTime + 0.05
  metroBeat = 0
  metroTimer = window.setInterval(metroTick, 25)
  metroTick()
}

export function stopMetronome() {
  if (metroTimer !== null) window.clearInterval(metroTimer)
  metroTimer = null
  metroGen++
  beatListener?.(-1, beatsPerBar(settings.meter))
}

/** Make `t` beat 1 (used when an arpeggio restarts on a chord tap). */
function realignMetronome(t: number) {
  if (metroTimer === null) return
  metroGen++
  metroNext = t
  metroBeat = 0
  metroTick()
}
