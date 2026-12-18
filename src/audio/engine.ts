// Minimal Web Audio engine for the latency test.
// The real app will swap the synth voices for a recorded piano.

export type SoundName = 'piano' | 'pad'

type Voice = { gain: GainNode; oscs: OscillatorNode[] }

let ctx: AudioContext | null = null
let master: GainNode | null = null
let active: Voice[] = []

export function getContext(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' })
    master = ctx.createGain()
    master.gain.value = 0.5
    master.connect(ctx.destination)
  }
  return ctx
}

export async function unlock(): Promise<AudioContext> {
  const c = getContext()
  if (c.state !== 'running') await c.resume()
  return c
}

const freq = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12)

function startVoice(midi: number, vol: number, sound: SoundName) {
  const c = getContext()
  const t = c.currentTime
  const gain = c.createGain()
  gain.connect(master!)
  const oscs: OscillatorNode[] = []

  if (sound === 'piano') {
    for (const [type, mul, amp] of [['triangle', 1, 1], ['sine', 2, 0.3]] as const) {
      const o = c.createOscillator()
      o.type = type
      o.frequency.value = freq(midi) * mul
      const og = c.createGain()
      og.gain.value = amp
      o.connect(og).connect(gain)
      o.start(t)
      oscs.push(o)
    }
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(vol, t + 0.005)
    gain.gain.exponentialRampToValueAtTime(vol * 0.25, t + 1.2)
    gain.gain.exponentialRampToValueAtTime(vol * 0.08, t + 4)
  } else {
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 1100
    lp.connect(gain)
    for (const detune of [-7, 0, 7]) {
      const o = c.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = freq(midi)
      o.detune.value = detune
      const og = c.createGain()
      og.gain.value = 0.33
      o.connect(og).connect(lp)
      o.start(t)
      oscs.push(o)
    }
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(vol * 0.55, t + 0.45)
  }
  active.push({ gain, oscs })
}

export function releaseAll(fade = 0.4) {
  if (!ctx) return
  const t = ctx.currentTime
  for (const v of active) {
    v.gain.gain.cancelScheduledValues(t)
    v.gain.gain.setValueAtTime(v.gain.gain.value, t)
    v.gain.gain.linearRampToValueAtTime(0, t + fade)
    v.oscs.forEach((o) => o.stop(t + fade + 0.05))
  }
  active = []
}

/** Play a chord: one bass note plus upper notes. Previous chord fades out. */
export function playChord(bass: number, notes: number[], sound: SoundName) {
  releaseAll(sound === 'pad' ? 1.2 : 0.4)
  startVoice(bass, 0.22, sound)
  notes.forEach((n) => startVoice(n, 0.14, sound))
}

export function latencyInfo() {
  const c = getContext()
  return {
    baseMs: (c.baseLatency ?? 0) * 1000,
    // outputLatency is not reported by every browser; undefined means unknown.
    outputMs: c.outputLatency !== undefined ? c.outputLatency * 1000 : undefined,
    sampleRate: c.sampleRate,
  }
}
