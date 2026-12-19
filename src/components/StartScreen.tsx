import { useRef, useState } from 'react'
import { keyName } from '../music/theory'
import { EXAMPLES, parsePreset } from '../state/presets'
import { songsByRecent, type Library, type Song } from '../state/songs'
import { NewSongSheet } from './NewSongSheet'
import { PasteChordsSheet } from './PasteChordsSheet'

/**
 * The first screen: your songs, most recently played first. Tapping one starts the
 * app (the tap phones need before sound and fullscreen) and opens that song.
 */
export function StartScreen({ lib, onPlay, onCreate, onAdd }: {
  lib: Library
  onPlay: (id: string) => void // open a saved song and start
  onCreate: (song: Song) => void // add a new song and start
  onAdd: (song: Song) => void // add a song to the list without starting (file import)
}) {
  const [sheet, setSheet] = useState<null | 'new' | 'paste'>(null)
  const [status, setStatus] = useState('')
  const [fresh, setFresh] = useState<string | null>(null) // a just-imported song, highlighted
  const file = useRef<HTMLInputElement>(null)
  const songs = songsByRecent(lib)
  const current = songs[0]

  async function importFile(f: File | undefined) {
    if (!f) return
    try {
      const song = parsePreset(await f.text())
      onAdd(song)
      setFresh(song.id)
      setStatus(`Added "${song.name}". Tap it to play.`)
    } catch (e) { setStatus((e as Error).message) }
  }

  return (
    <main className="start">
      <section className="start-songs">
        <p className="eyebrow brand"><img src="/favicon.svg" alt="" width="22" height="22" />Chord Pad</p>
        <h1>Your songs</h1>
        <ol className="start-list">
          {songs.map((s) => (
            <li key={s.id}>
              <button className={`start-song ${s.id === (fresh ?? current?.id) ? 'first' : ''}`} onClick={() => onPlay(s.id)}>
                <span className="start-song-name">{s.name}</span>
                <span className="start-song-meta">{keyName(s.key)} · {s.meter} · {s.bpm} BPM · {s.sections.map((x) => x.name).join(' · ')}</span>
                <span className="start-play" aria-hidden>▶</span>
              </button>
            </li>
          ))}
        </ol>
      </section>
      <section className="start-actions">
        <button className="start-action primary" onClick={() => setSheet('new')}>
          <b>+ New song</b><span>Pick a key; the pads fill with its chords</span>
        </button>
        <button className="start-action" onClick={() => setSheet('paste')}>
          <b>Paste chords</b><span>Type or paste a chord sheet</span>
        </button>
        <button className="start-action" onClick={() => file.current?.click()}>
          <b>Import song file</b><span>A .chordpad.json someone shared</span>
        </button>
        <div className="start-examples">
          <span className="muted small">Examples</span>
          {EXAMPLES.map((ex) => (
            <button key={ex.label} onClick={() => {
              // Already added once: open that copy instead of adding another.
              const song = parsePreset(ex.json)
              const have = lib.songs.find((x) => x.name === song.name)
              if (have) onPlay(have.id)
              else onCreate(song)
            }}>{ex.label}</button>
          ))}
        </div>
        {status && <p className="muted small">{status}</p>}
        <p className="muted small">Turn off silent mode. Best with the phone held sideways.</p>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = '' }} />
      </section>
      {sheet === 'new' && <NewSongSheet defaultKey={current?.key ?? { tonic: 7, mode: 'major' }} onCreate={onCreate} onClose={() => setSheet(null)} />}
      {sheet === 'paste' && <PasteChordsSheet onCreate={onCreate} onClose={() => setSheet(null)} />}
    </main>
  )
}
