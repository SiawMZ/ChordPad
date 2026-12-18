import { useState } from 'react'
import { getContext, setLocalSound, setMidiNoteMode } from '../audio/engine'
import { listMidiOutputs, midiOff, midiOn, midiSupported, setMidiOutput } from '../audio/midi'
import type { Prefs } from '../state/prefs'

/** Choose a MIDI output (for example the phone's USB MIDI port) and test it. */
export function MidiSettings({ prefs, onPrefs }: { prefs: Prefs; onPrefs: (p: Partial<Prefs>) => void }) {
  const [outputs, setOutputs] = useState<{ id: string; name: string }[] | null>(null)
  const [status, setStatus] = useState('')

  if (!midiSupported()) {
    return (
      <p className="muted small">
        MIDI out needs a secure (https) address. On this Wi-Fi, open the https address of the dev server
        (port 5174), or the deployed site.
      </p>
    )
  }

  async function find() {
    try {
      const list = await listMidiOutputs()
      setOutputs(list)
      setStatus(list.length ? '' : 'No MIDI outputs found. On Android: plug into the laptop and choose USB → MIDI, then tap Find again.')
    } catch {
      setStatus('MIDI permission was refused. Allow MIDI for this site in Chrome, then try again.')
    }
  }

  async function choose(id: string) {
    await setMidiOutput(id || null)
    onPrefs({ midiOutId: id || null })
    setStatus(id ? 'Connected. Chords now go to MIDI out too.' : 'MIDI out off.')
  }

  function test() {
    // A C major chord, one second long, on MIDI only.
    const c = getContext()
    const t = c.currentTime
    for (const n of [60, 64, 67]) { midiOn(c, n, 0.45, t); midiOff(c, n, t + 1) }
    setStatus('Test chord sent (C major). Did the laptop play it?')
  }

  return (
    <>
      <div className="row">
        <button onClick={find}>Find MIDI devices</button>
        {outputs && (
          <select value={prefs.midiOutId ?? ''} aria-label="MIDI output" onChange={(e) => choose(e.target.value)}>
            <option value="">Off</option>
            {outputs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        )}
        {prefs.midiOutId && <button onClick={test}>Send test chord</button>}
      </div>
      <p className="label">MIDI note length</p>
      <div className="seg">
        <button className={prefs.midiNoteMode === 'tap' ? 'on' : ''} onClick={() => { setMidiNoteMode('tap'); onPrefs({ midiNoteMode: 'tap' }) }}>Short, like tapping a key</button>
        <button className={prefs.midiNoteMode === 'hold' ? 'on' : ''} onClick={() => { setMidiNoteMode('hold'); onPrefs({ midiNoteMode: 'hold' }) }}>Hold until next chord</button>
      </div>
      <p className="label">Phone sound</p>
      <div className="seg">
        <button className={prefs.phoneSound ? 'on' : ''} onClick={() => { setLocalSound(true); onPrefs({ phoneSound: true }) }}>On</button>
        <button className={!prefs.phoneSound ? 'on' : ''} onClick={() => { setLocalSound(false); onPrefs({ phoneSound: false }) }}>Off (laptop only)</button>
      </div>
      {status && <p className="muted small">{status}</p>}
    </>
  )
}
