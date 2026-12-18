// MIDI out: sends every note the app plays to a MIDI device (for example the phone's
// USB MIDI port when it is plugged into a laptop), so another synth can play it.
// Web MIDI only works on a secure (https) page.

let output: MIDIOutput | null = null
let access: MIDIAccess | null = null
const CHANNEL = 0 // MIDI channel 1

export function midiSupported() {
  return typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator && window.isSecureContext
}

/** Ask the browser for MIDI and list the outputs (asks the user for permission once). */
export async function listMidiOutputs(): Promise<{ id: string; name: string }[]> {
  if (!midiSupported()) return []
  access ??= await navigator.requestMIDIAccess()
  return [...access.outputs.values()].map((o) => ({ id: o.id, name: o.name ?? o.id }))
}

export async function setMidiOutput(id: string | null) {
  if (output) allNotesOff()
  if (!id || !midiSupported()) { output = null; return }
  access ??= await navigator.requestMIDIAccess()
  output = access.outputs.get(id) ?? null
}

export const midiActive = () => output !== null

/** Audio-clock time → the browser's clock, which MIDI timestamps use. */
function stamp(ctx: BaseAudioContext, t: number) {
  return performance.now() + Math.max(0, t - ctx.currentTime) * 1000
}

export function midiOn(ctx: BaseAudioContext, note: number, vol: number, t: number) {
  if (!output) return
  const vel = Math.max(1, Math.min(127, Math.round((vol / 0.6) * 110)))
  output.send([0x90 | CHANNEL, note & 0x7f, vel], stamp(ctx, t))
}

export function midiOff(ctx: BaseAudioContext, note: number, t: number) {
  if (!output) return
  output.send([0x80 | CHANNEL, note & 0x7f, 0], stamp(ctx, t))
}

export function allNotesOff() {
  output?.send([0xb0 | CHANNEL, 123, 0]) // "all notes off"
}
