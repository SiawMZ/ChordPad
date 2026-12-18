import { useState } from 'react'
import { diatonicChords, chordName, noteName, type Mode, type SongKey } from '../music/theory'
import { Sheet } from './Sheet'

/** Pick a key, then either transpose the current chords or load the key's 7 chords. */
export function KeyPicker({ current, onTranspose, onReplace, onClose }: {
  current: SongKey; onTranspose: (k: SongKey) => void; onReplace: (k: SongKey) => void; onClose: () => void
}) {
  const [k, setK] = useState<SongKey>(current)
  const preview = diatonicChords(k).map((c) => chordName(c, k)).join('  ')
  return (
    <Sheet title="Key" onClose={onClose}>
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
      <p className="muted small">Chords in this key: {preview}</p>
      <div className="row">
        <button className="primary" onClick={() => { onReplace(k); onClose() }}>Use these 7 chords</button>
        <button onClick={() => { onTranspose(k); onClose() }}>Move my chords to this key</button>
      </div>
    </Sheet>
  )
}
