import { useState } from 'react'
import { keyName } from '../music/theory'
import type { Library } from '../state/songs'
import { Sheet } from './Sheet'

/** Saved songs in setlist order: open, rename, reorder, copy, delete, add. */
export function SongsPanel({ lib, onOpen, onRename, onMove, onDuplicate, onDelete, onAdd, onClose }: {
  lib: Library
  onOpen: (id: string) => void
  onRename: (id: string, name: string) => void
  onMove: (id: string, by: -1 | 1) => void
  onDuplicate: (id: string) => void
  onDelete: (id: string) => void
  onAdd: (name: string) => void
  onClose: () => void
}) {
  const [newName, setNewName] = useState('')
  const [confirmId, setConfirmId] = useState<string | null>(null)
  return (
    <Sheet title="Songs (setlist order)" onClose={onClose}>
      <ol className="song-list">
        {lib.songs.map((s, i) => (
          <li key={s.id} className={s.id === lib.currentId ? 'current' : ''}>
            <input value={s.name} aria-label="Song name" onChange={(e) => onRename(s.id, e.target.value)} />
            <span className="muted small">{keyName(s.key)} · {s.sections.length} sections</span>
            <div className="row">
              <button onClick={() => { onOpen(s.id); onClose() }}>Open</button>
              <button aria-label="Move up" disabled={i === 0} onClick={() => onMove(s.id, -1)}>↑</button>
              <button aria-label="Move down" disabled={i === lib.songs.length - 1} onClick={() => onMove(s.id, 1)}>↓</button>
              <button onClick={() => onDuplicate(s.id)}>Copy</button>
              {lib.songs.length > 1 && (confirmId === s.id
                ? <button className="danger" onClick={() => { onDelete(s.id); setConfirmId(null) }}>Confirm delete</button>
                : <button onClick={() => setConfirmId(s.id)}>Delete</button>)}
            </div>
          </li>
        ))}
      </ol>
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (newName.trim()) { onAdd(newName.trim()); setNewName(''); onClose() } }}>
        <input value={newName} placeholder="New song name" onChange={(e) => setNewName(e.target.value)} />
        <button type="submit" className="primary">Add song</button>
      </form>
    </Sheet>
  )
}
