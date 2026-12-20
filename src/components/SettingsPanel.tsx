import type { Prefs } from '../state/prefs'
import { goFullscreen } from '../fullscreen'
import { MidiSettings } from './MidiSettings'
import { Sheet } from './Sheet'

/** App-wide settings (all songs). Song and sound settings open from Edit mode. */
export function SettingsPanel({ prefs, onPrefs, onClose }: {
  prefs: Prefs
  onPrefs: (p: Partial<Prefs>) => void
  onClose: () => void
}) {
  return (
    <Sheet title="Settings" onClose={onClose}>
      <p className="muted small">Song and sound settings: tap Edit, then tap the song name, Sound, Keys or a joystick label.</p>

      <h3 className="group-title">Joystick</h3>
      <p className="label">Size</p>
      <div className="seg">
        {(['S', 'M', 'L'] as const).map((z) => (
          <button key={z} className={prefs.joySize === z ? 'on' : ''} onClick={() => onPrefs({ joySize: z })}>{{ S: 'Small', M: 'Medium', L: 'Large' }[z]}</button>
        ))}
      </div>
      <p className="label">Side</p>
      <div className="seg">
        <button className={prefs.joySide === 'left' ? 'on' : ''} onClick={() => onPrefs({ joySide: 'left' })}>Left</button>
        <button className={prefs.joySide === 'right' ? 'on' : ''} onClick={() => onPrefs({ joySide: 'right' })}>Right</button>
      </div>

      <h3 className="group-title">Screen and metronome</h3>
      <p className="label">Fullscreen when starting</p>
      <div className="row">
        <div className="seg">
          <button className={prefs.fullscreen ? 'on' : ''} onClick={() => onPrefs({ fullscreen: true })}>On</button>
          <button className={!prefs.fullscreen ? 'on' : ''} onClick={() => onPrefs({ fullscreen: false })}>Off</button>
        </div>
        <button onClick={() => goFullscreen()}>Go fullscreen now</button>
      </div>
      <p className="label">Metronome click (phone only, never sent to MIDI)</p>
      <div className="seg">
        <button className={!prefs.click ? 'on' : ''} onClick={() => onPrefs({ click: false })}>Lights only</button>
        <button className={prefs.click ? 'on' : ''} onClick={() => onPrefs({ click: true })}>Lights + click</button>
      </div>

      <p className="label">Heavy chord: two fingers on the same pad (louder and fuller)</p>
      <div className="seg">
        <button className={prefs.heavy ? 'on' : ''} onClick={() => onPrefs({ heavy: true })}>On</button>
        <button className={!prefs.heavy ? 'on' : ''} onClick={() => onPrefs({ heavy: false })}>Off</button>
      </div>

      <h3 className="group-title">MIDI out (play through a laptop)</h3>
      <MidiSettings prefs={prefs} onPrefs={onPrefs} />

      <p className="muted small credit">
        Piano: <a href="https://sfzinstruments.github.io/pianos/salamander" target="_blank" rel="noreferrer">Salamander Grand Piano</a> by
        Alexander Holm, licensed <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>.
      </p>
    </Sheet>
  )
}
