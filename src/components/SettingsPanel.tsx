import type { Prefs } from '../state/prefs'
import type { Song } from '../state/songs'
import { Sheet } from './Sheet'

/** Less-used settings for the current song, plus the piano credit. */
export function SettingsPanel({ song, onChange, prefs, onPrefs, onClose }: {
  song: Song; onChange: (patch: Partial<Song>) => void; prefs: Prefs; onPrefs: (p: Partial<Prefs>) => void; onClose: () => void
}) {
  return (
    <Sheet title="Settings" onClose={onClose}>
      <p className="label">Sound</p>
      <div className="seg">
        <button className={song.sound === 'piano' ? 'on' : ''} onClick={() => onChange({ sound: 'piano' })}>Piano</button>
        <button className={song.sound === 'layer' ? 'on' : ''} onClick={() => onChange({ sound: 'layer' })}>Piano + pad</button>
        <button className={song.sound === 'pad' ? 'on' : ''} onClick={() => onChange({ sound: 'pad' })}>Pad</button>
      </div>
      {song.sound !== 'piano' && (<>
        <p className="label">Pad start</p>
        <div className="seg">
          <button className={song.attack === 'quick' ? 'on' : ''} onClick={() => onChange({ attack: 'quick' })}>Quick (rhythmic songs)</button>
          <button className={song.attack === 'soft' ? 'on' : ''} onClick={() => onChange({ attack: 'soft' })}>Soft swell (ballads)</button>
        </div>
      </>)}
      <p className="label">Octave</p>
      <div className="stepper">
        <button aria-label="Octave down" onClick={() => onChange({ octave: Math.max(-2, song.octave - 1) })}>−</button>
        <span>{song.octave > 0 ? `+${song.octave}` : song.octave}</span>
        <button aria-label="Octave up" onClick={() => onChange({ octave: Math.min(2, song.octave + 1) })}>+</button>
      </div>
      <p className="label">Chord changes</p>
      <div className="seg">
        <button className={song.smooth ? 'on' : ''} onClick={() => onChange({ smooth: true })}>Smooth (voice leading)</button>
        <button className={!song.smooth ? 'on' : ''} onClick={() => onChange({ smooth: false })}>Root position</button>
      </div>
      <p className="label">Joystick size (all songs)</p>
      <div className="seg">
        {(['S', 'M', 'L'] as const).map((z) => (
          <button key={z} className={prefs.joySize === z ? 'on' : ''} onClick={() => onPrefs({ joySize: z })}>{{ S: 'Small', M: 'Medium', L: 'Large' }[z]}</button>
        ))}
      </div>
      <p className="label">Joystick side</p>
      <div className="seg">
        <button className={prefs.joySide === 'left' ? 'on' : ''} onClick={() => onPrefs({ joySide: 'left' })}>Left</button>
        <button className={prefs.joySide === 'right' ? 'on' : ''} onClick={() => onPrefs({ joySide: 'right' })}>Right</button>
      </div>
      <p className="muted small credit">
        Piano: <a href="https://sfzinstruments.github.io/pianos/salamander" target="_blank" rel="noreferrer">Salamander Grand Piano</a> by
        Alexander Holm, licensed <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>.
      </p>
    </Sheet>
  )
}
