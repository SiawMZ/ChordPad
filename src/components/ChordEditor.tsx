import { useState } from 'react'
import { EDITOR_QUALITIES, QUALITIES, chordName, noteName, type Chord, type SongKey } from '../music/theory'
import { Sheet } from './Sheet'

/** Edit one chord slot: root, type and optional bass note (slash chord). */
export function ChordEditor({ chord, songKey, onSave, onDelete, onClose }: {
  chord: Chord; songKey: SongKey; onSave: (c: Chord) => void; onDelete?: () => void; onClose: () => void
}) {
  const [c, setC] = useState<Chord>(chord)
  return (
    <Sheet title={`Chord: ${chordName(c, songKey)}`} onClose={() => { onSave(c); onClose() }}>
      <p className="label">Root</p>
      <div className="choice-grid twelve">
        {Array.from({ length: 12 }, (_, pc) => (
          <button key={pc} className={c.root === pc ? 'on' : ''} onClick={() => setC({ ...c, root: pc })}>{noteName(pc, songKey)}</button>
        ))}
      </div>
      <p className="label">Type</p>
      <div className="choice-grid">
        {EDITOR_QUALITIES.map((q) => (
          <button key={q} className={c.quality === q ? 'on' : ''} onClick={() => setC({ ...c, quality: q })}>
            {QUALITIES[q].label || 'major'}
          </button>
        ))}
      </div>
      <p className="label">Bass note (for chords like C/E)</p>
      <div className="choice-grid twelve">
        <button className={c.bass === undefined ? 'on' : ''} onClick={() => setC({ ...c, bass: undefined })}>Root</button>
        {Array.from({ length: 12 }, (_, pc) => (
          <button key={pc} className={c.bass === pc ? 'on' : ''} onClick={() => setC({ ...c, bass: pc })}>{noteName(pc, songKey)}</button>
        ))}
      </div>
      {onDelete && <button className="danger" onClick={() => { onDelete(); onClose() }}>Remove this chord</button>}
    </Sheet>
  )
}
