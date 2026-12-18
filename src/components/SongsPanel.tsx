import { useRef, useState } from 'react'
import { EXAMPLES, exportSongFile, parsePreset, songLink } from '../state/presets'
import { keyName } from '../music/theory'
import type { Library, Song } from '../state/songs'
import { Sheet } from './Sheet'

/** Saved songs in setlist order: open, rename, reorder, copy, delete, add. */
export function SongsPanel({ lib, onOpen, onRename, onMove, onDuplicate, onDelete, onAdd, onImport, onClose }: {
  lib: Library
  onOpen: (id: string) => void
  onRename: (id: string, name: string) => void
  onMove: (id: string, by: -1 | 1) => void
  onDuplicate: (id: string) => void
  onDelete: (id: string) => void
  onAdd: (name: string) => void
  onImport: (song: Song) => void
  onClose: () => void
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState('')
  const say = (t: string) => setStatus(t)

  async function importFile(f: File | undefined) {
    if (!f) return
    try {
      const song = parsePreset(await f.text())
      onImport(song)
      say(`Added "${song.name}".`)
    } catch (e) { say((e as Error).message) }
  }
  async function exportSong(id: string) {
    const song = lib.songs.find((x) => x.id === id)!
    try { say((await exportSongFile(song)) === 'shared' ? 'Shared.' : 'Saved to Downloads.') }
    catch { /* the share sheet was closed */ }
  }
  async function shareLink(id: string) {
    const song = lib.songs.find((x) => x.id === id)!
    const url = await songLink(song)
    try {
      if (navigator.share) await navigator.share({ title: song.name, url })
      else { await navigator.clipboard.writeText(url); say('Link copied.') }
    } catch { /* the share sheet was closed */ }
  }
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
              <button onClick={() => exportSong(s.id)}>Export file</button>
              <button onClick={() => shareLink(s.id)}>Share link</button>
              {lib.songs.length > 1 && (confirmId === s.id
                ? <button className="danger" onClick={() => { onDelete(s.id); setConfirmId(null) }}>Confirm delete</button>
                : <button onClick={() => setConfirmId(s.id)}>Delete</button>)}
            </div>
          </li>
        ))}
      </ol>
      <div className="row">
        <button onClick={() => fileInput.current?.click()}>Import song file</button>
        {EXAMPLES.map((ex) => (
          <button key={ex.label} onClick={() => { const song = parsePreset(ex.json); onImport(song); say(`Added "${song.name}" (example).`) }}>Add example: {ex.label}</button>
        ))}
        <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      {status && <p className="muted small">{status}</p>}
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (newName.trim()) { onAdd(newName.trim()); setNewName(''); onClose() } }}>
        <input value={newName} placeholder="New song name" onChange={(e) => setNewName(e.target.value)} />
        <button type="submit" className="primary">Add song</button>
      </form>
    </Sheet>
  )
}
