import type { Section } from '../state/songs'
import { Sheet } from './Sheet'

/** Rename, copy, move or delete the current section. */
export function SectionPanel({ section, index, count, onRename, onMove, onDuplicate, onDelete, onClose }: {
  section: Section; index: number; count: number
  onRename: (name: string) => void; onMove: (by: -1 | 1) => void; onDuplicate: () => void; onDelete: () => void; onClose: () => void
}) {
  return (
    <Sheet title="Section" onClose={onClose}>
      <p className="label">Name</p>
      <input value={section.name} aria-label="Section name" onChange={(e) => onRename(e.target.value)} />
      <div className="row" style={{ marginTop: 12 }}>
        <button disabled={index === 0} onClick={() => onMove(-1)}>Move left</button>
        <button disabled={index === count - 1} onClick={() => onMove(1)}>Move right</button>
        <button onClick={() => { onDuplicate(); onClose() }}>Copy section</button>
        {count > 1 && <button className="danger" onClick={() => { onDelete(); onClose() }}>Delete section</button>}
      </div>
    </Sheet>
  )
}
