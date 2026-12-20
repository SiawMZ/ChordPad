import { METERS, type Meter } from '../audio/patterns'
import { DEFAULT_JOY_MAP, DIRECTIONS, VARIATIONS, keyName, variationLabel, type Direction, type Variation } from '../music/theory'
import type { Song } from '../state/songs'
import { Sheet } from './Sheet'

// Small sheets opened from Edit mode: tap the thing on screen to change its setting.

const ARROW: Record<Direction, string> = {
  up: '↑', 'up-right': '↗', right: '→', 'down-right': '↘', down: '↓', 'down-left': '↙', left: '←', 'up-left': '↖',
}
const DIR_NAME: Record<Direction, string> = {
  up: 'Up', 'up-right': 'Up-right', right: 'Right', 'down-right': 'Down-right',
  down: 'Down', 'down-left': 'Down-left', left: 'Left', 'up-left': 'Up-left',
}

// Where each direction sits in the 3×3 compass picker.
const POS: Record<Direction, string> = {
  'up-left': '1 / 1', up: '1 / 2', 'up-right': '1 / 3', left: '2 / 1', right: '2 / 3', 'down-left': '3 / 1', down: '3 / 2', 'down-right': '3 / 3',
}

/** Song screen → key, transpose, time signature, tempo. */
export function SongSheet({ song, onChange, onTranspose, onOpenKey, onMeter, onClose }: {
  song: Song; onChange: (p: Partial<Song>) => void; onTranspose: (semis: number) => void
  onOpenKey: () => void; onMeter: (m: Meter) => void; onClose: () => void
}) {
  return (
    <Sheet title="This song" onClose={onClose}>
      <p className="label">Key</p>
      <div className="row">
        <button onClick={onOpenKey}>Key {keyName(song.key)}</button>
        <span className="stepper">
          <button aria-label="Transpose down" onClick={() => onTranspose(-1)}>−</button>
          <span className="small">Transpose</span>
          <button aria-label="Transpose up" onClick={() => onTranspose(1)}>+</button>
        </span>
      </div>
      <p className="label">Time and tempo</p>
      <div className="row">
        <select value={song.meter} aria-label="Time signature" onChange={(e) => onMeter(e.target.value as Meter)}>
          {METERS.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <span className="stepper">
          <button aria-label="Slower" onClick={() => onChange({ bpm: Math.max(40, song.bpm - 2) })}>−</button>
          <span className="small">{song.bpm} BPM</span>
          <button aria-label="Faster" onClick={() => onChange({ bpm: Math.min(200, song.bpm + 2) })}>+</button>
        </span>
      </div>
    </Sheet>
  )
}

/** Sound switch → pad tone, pad start, octave, chord changes (this song). */
export function SoundSheet({ song, onChange, onClose }: { song: Song; onChange: (p: Partial<Song>) => void; onClose: () => void }) {
  return (
    <Sheet title="Sound details" onClose={onClose}>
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
    </Sheet>
  )
}

/** Keys button → what the key strip shows, and whether it shows. */
export function KeysSheet({ song, shown, onShow, onChange, onClose }: {
  song: Song; shown: boolean; onShow: (on: boolean) => void; onChange: (p: Partial<Song>) => void; onClose: () => void
}) {
  return (
    <Sheet title="Key strip" onClose={onClose}>
      <p className="label">Show in this section</p>
      <div className="seg">
        <button className={shown ? 'on' : ''} onClick={() => onShow(true)}>On</button>
        <button className={!shown ? 'on' : ''} onClick={() => onShow(false)}>Off</button>
      </div>
      <p className="label">Keys play (this song)</p>
      <div className="seg">
        <button className={song.keyStrip !== 'scale' ? 'on' : ''} onClick={() => onChange({ keyStrip: 'chord' })}>Chord notes</button>
        <button className={song.keyStrip === 'scale' ? 'on' : ''} onClick={() => onChange({ keyStrip: 'scale' })}>Scale notes (melody)</button>
      </div>
    </Sheet>
  )
}

/** Joystick label → what that direction does (this song). Other directions can be picked here too. */
export function JoyDirSheet({ song, dir, onDir, onChange, onClose }: {
  song: Song; dir: Direction; onDir: (d: Direction) => void; onChange: (p: Partial<Song>) => void; onClose: () => void
}) {
  const set = (v: Variation) => onChange({ joyMap: { ...song.joyMap, [dir]: v } })
  return (
    <Sheet title={`Joystick ${ARROW[dir]} ${DIR_NAME[dir]}`} onClose={onClose}>
      <div className="joy-sheet">
      <div>
      <p className="label">Direction</p>
      <div className="dir-pick" role="group" aria-label="Direction">
        {DIRECTIONS.map((d) => (
          <button key={d} className={d === dir ? 'on' : ''} aria-label={DIR_NAME[d]} style={{ gridArea: POS[d] }} onClick={() => onDir(d)}>
            <span className="dir-arrow">{ARROW[d]}</span>{variationLabel(song.joyMap[d])}
          </button>
        ))}
      </div>
      <button className="small-btn" onClick={() => onChange({ joyMap: { ...DEFAULT_JOY_MAP } })}>Reset all directions</button>
      </div>
      <div>
      <p className="label">Pushing {DIR_NAME[dir].toLowerCase()} makes</p>
      <div className="var-pick">
        {VARIATIONS.map((v) => (
          <button key={v.id} className={song.joyMap[dir] === v.id ? 'on' : ''} onClick={() => set(v.id)}>
            <b>{v.label}</b><span>{v.help}</span>
          </button>
        ))}
      </div>
      </div>
      </div>
    </Sheet>
  )
}
