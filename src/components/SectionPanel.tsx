import { useState } from 'react'
import type { Section } from '../state/songs'
import { parseChordList } from '../music/chordText'
import { collapseRepeats, targetFor } from '../music/cue'
import { chordName, type JoyMap, type SongKey } from '../music/theory'
import { Sheet } from './Sheet'

/** Rename, copy, move or delete the current section, and type its chord order. */
export function SectionPanel({ section, index, count, songKey, joyMap, onRename, onOrder, onMove, onDuplicate, onDelete, onClose }: {
  section: Section; index: number; count: number; songKey: SongKey; joyMap: JoyMap
  onRename: (name: string) => void; onOrder: (order: Section['order']) => void
  onMove: (by: -1 | 1) => void; onDuplicate: () => void; onDelete: () => void; onClose: () => void
}) {
  const [text, setText] = useState(() => (section.order ?? []).map((c) => chordName(c, songKey)).join('  '))
  const read = parseChordList(text, songKey)
  const order = collapseRepeats(read.chords)
  // Chords in the order that no pad can play, even with the joystick.
  const missing = [...new Set(order.filter((c) => !targetFor(c, section.chords, joyMap)?.exact).map((c) => chordName(c, songKey)))]

  return (
    <Sheet title="Section" onClose={onClose}>
      <p className="label">Name</p>
      <input value={section.name} aria-label="Section name" onChange={(e) => onRename(e.target.value)} />

      <p className="label" style={{ marginTop: 12 }}>Chord order (for the next-chord reminder)</p>
      <textarea className="order-box" rows={3} value={text} aria-label="Chord order"
        placeholder="D  A/C#  Bm  D/A  G  D/F#  Em  A7"
        onChange={(e) => setText(e.target.value)}
        onBlur={() => onOrder(order.length ? order : undefined)} />
      <p className="muted small">
        {order.length ? `${order.length} chords. ` : 'Leave empty to hide the reminder. '}
        Letters (D A/C# Bm) or numbers (1 5/7 6m). A chord held for two bars only needs writing once.
      </p>
      {read.unknown.length > 0 && <p className="small warn">Not read as chords: {read.unknown.slice(0, 8).join(' ')}</p>}
      {missing.length > 0 && <p className="small warn">No pad plays {missing.join(', ')}; the reminder will point to the closest pad.</p>}

      <div className="row" style={{ marginTop: 12 }}>
        <button disabled={index === 0} onClick={() => onMove(-1)}>Move left</button>
        <button disabled={index === count - 1} onClick={() => onMove(1)}>Move right</button>
        <button onClick={() => { onDuplicate(); onClose() }}>Copy section</button>
        {count > 1 && <button className="danger" onClick={() => { onDelete(); onClose() }}>Delete section</button>}
      </div>
    </Sheet>
  )
}
