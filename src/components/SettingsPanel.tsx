import { METERS, type Meter } from '../audio/patterns'
import { DEFAULT_JOY_MAP, DIRECTIONS, VARIATIONS, keyName, type Direction, type Variation } from '../music/theory'
import type { Prefs } from '../state/prefs'
import type { Song } from '../state/songs'
import { goFullscreen } from '../fullscreen'
import { MidiSettings } from './MidiSettings'
import { Sheet } from './Sheet'

const ARROW: Record<Direction, string> = {
  up: '↑ Up', 'up-right': '↗ Up-right', right: '→ Right', 'down-right': '↘ Down-right',
  down: '↓ Down', 'down-left': '↙ Down-left', left: '← Left', 'up-left': '↖ Up-left',
}

/** Song set-up (key, time, tempo), sound details and the joystick. */
export function SettingsPanel({ song, onChange, onTranspose, onOpenKey, onMeter, onTouchTest, prefs, onPrefs, onClose }: {
  song: Song
  onChange: (patch: Partial<Song>) => void
  onTranspose: (semis: number) => void
  onOpenKey: () => void
  onMeter: (m: Meter) => void
  onTouchTest: () => void
  prefs: Prefs
  onPrefs: (p: Partial<Prefs>) => void
  onClose: () => void
}) {
  const setDir = (d: Direction, v: Variation) => onChange({ joyMap: { ...song.joyMap, [d]: v } })
  return (
    <Sheet title="Settings" onClose={onClose}>
      <h3 className="group-title">This song</h3>
      <div className="row">
        <button onClick={onOpenKey}>Key {keyName(song.key)}</button>
        <span className="stepper">
          <button aria-label="Transpose down" onClick={() => onTranspose(-1)}>−</button>
          <span className="small">Transpose</span>
          <button aria-label="Transpose up" onClick={() => onTranspose(1)}>+</button>
        </span>
        <select value={song.meter} aria-label="Time signature" onChange={(e) => onMeter(e.target.value as Meter)}>
          {METERS.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <span className="stepper">
          <button aria-label="Slower" onClick={() => onChange({ bpm: Math.max(40, song.bpm - 2) })}>−</button>
          <span className="small">{song.bpm} BPM</span>
          <button aria-label="Faster" onClick={() => onChange({ bpm: Math.min(200, song.bpm + 2) })}>+</button>
        </span>
      </div>

      <p className="label">Key strip (shown with Keys)</p>
      <div className="seg">
        <button className={song.keyStrip !== 'scale' ? 'on' : ''} onClick={() => onChange({ keyStrip: 'chord' })}>Chord notes</button>
        <button className={song.keyStrip === 'scale' ? 'on' : ''} onClick={() => onChange({ keyStrip: 'scale' })}>Scale notes (melody)</button>
      </div>

      <p className="label">Joystick directions (this song)</p>
      <div className="joy-map">
        {DIRECTIONS.map((d) => (
          <label key={d} className="joy-row">
            <span>{ARROW[d]}</span>
            <select value={song.joyMap[d]} onChange={(e) => setDir(d, e.target.value as Variation)}>
              {VARIATIONS.map((v) => <option key={v.id} value={v.id}>{v.label} · {v.help}</option>)}
            </select>
          </label>
        ))}
      </div>
      <button className="small-btn" onClick={() => onChange({ joyMap: { ...DEFAULT_JOY_MAP } })}>Reset directions</button>

      <h3 className="group-title">Sound</h3>
      <p className="label">Pad tone</p>
      <div className="seg">
        {(['warm', 'air', 'soft'] as const).map((t) => (
          <button key={t} className={song.padTone === t ? 'on' : ''} onClick={() => onChange({ padTone: t })}>{{ warm: 'Warm', air: 'Air', soft: 'Soft' }[t]}</button>
        ))}
      </div>
      <p className="label">Pad start (Pad and Piano + pad)</p>
      <div className="seg">
        <button className={song.attack === 'quick' ? 'on' : ''} onClick={() => onChange({ attack: 'quick' })}>Quick (rhythmic songs)</button>
        <button className={song.attack === 'soft' ? 'on' : ''} onClick={() => onChange({ attack: 'soft' })}>Soft swell (ballads)</button>
      </div>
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

      <h3 className="group-title">Joystick (all songs)</h3>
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

      <h3 className="group-title">Screen and metronome (all songs)</h3>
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
      <p className="label">Tap strength (louder when you tap harder)</p>
      <div className="row">
        <button onClick={onTouchTest}>Touch strength test</button>
        <span className="muted small">Checks what this phone can sense: tap softly 10 times, then hard 10 times.</span>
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
