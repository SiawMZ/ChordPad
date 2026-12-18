import { useState } from 'react'
import { METERS, type Meter } from '../audio/patterns'
import { chordName, noteName, starterChords, type Mode, type SongKey } from '../music/theory'
import { newSong, type Song } from '../state/songs'
import { Sheet } from './Sheet'

/** A new song starts from its key: the pads get that key's everyday chords. */
export function NewSongSheet({ defaultKey, onCreate, onClose }: {
  defaultKey: SongKey
  onCreate: (song: Song) => void
  onClose: () => void
}) {
  const [name, setName] = useState('')
  const [k, setK] = useState<SongKey>(defaultKey)
  const [meter, setMeter] = useState<Meter>('4/4')
  const [bpm, setBpm] = useState(80)
  const pads = starterChords(k).map((c) => chordName(c, k)).join('  ')
  return (
    <Sheet title="New song" onClose={onClose}>
      <p className="label">Name</p>
      <input value={name} placeholder="Song name" aria-label="Song name" onChange={(e) => setName(e.target.value)} />
      <p className="label">Key</p>
      <div className="seg">
        {(['major', 'minor'] as Mode[]).map((m) => (
          <button key={m} className={k.mode === m ? 'on' : ''} onClick={() => setK({ ...k, mode: m })}>{m === 'major' ? 'Major' : 'Minor'}</button>
        ))}
      </div>
      <div className="choice-grid twelve">
        {Array.from({ length: 12 }, (_, pc) => (
          <button key={pc} className={k.tonic === pc ? 'on' : ''} onClick={() => setK({ ...k, tonic: pc })}>{noteName(pc, k)}{k.mode === 'minor' ? 'm' : ''}</button>
        ))}
      </div>
      <p className="label">Time and tempo</p>
      <div className="row">
        <div className="seg">
          {METERS.map((m) => <button key={m} className={meter === m ? 'on' : ''} onClick={() => setMeter(m)}>{m}</button>)}
        </div>
        <label className="row small muted">BPM
          <input type="number" inputMode="numeric" min={40} max={200} value={bpm} style={{ width: 72 }}
            onChange={(e) => setBpm(Number(e.target.value))} />
        </label>
      </div>
      <p className="muted small">Pads: {pads}. You can change any pad later with Edit.</p>
      <div className="row">
        <button className="primary" onClick={() => {
          onCreate(newSong(name.trim() || `Song in ${chordName({ root: k.tonic, quality: k.mode === 'major' ? 'maj' : 'm' }, k)}`, k, meter, Math.min(200, Math.max(40, bpm || 80))))
        }}>Create and play</button>
      </div>
    </Sheet>
  )
}
