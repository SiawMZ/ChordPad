import { useMemo, useState } from 'react'
import { chordName } from '../music/theory'
import { parseChordText } from '../music/chordText'
import { songFromPasted, type Song } from '../state/songs'
import { Sheet } from './Sheet'

const SAMPLE = `Title: My song
Key: D   4/4   BPM 72

[Verse]
D  A/C#  Bm  G
Em  A  D

[Chorus]
G  A  F#m  Bm
Em  A7  D`

/** Type or paste a chord sheet; see the pads it makes before creating the song. */
export function PasteChordsSheet({ onCreate, onClose }: { onCreate: (song: Song) => void; onClose: () => void }) {
  const [text, setText] = useState('')
  const [name, setName] = useState<string | null>(null) // null = use the name read from the text
  const result = useMemo(() => {
    if (!text.trim()) return null
    try { return { song: parseChordText(text) } } catch (e) { return { error: (e as Error).message } }
  }, [text])
  const song = result && 'song' in result ? result.song : null
  return (
    <Sheet title="Paste chords" onClose={onClose}>
      <p className="muted small">
        Chords on their own lines, section names in [brackets] or before a colon.
        Number chords (1 4 5 6m) work when you add a key line like <b>Key: D</b> or <b>1=D</b>. Lyric lines are skipped.
      </p>
      <div className="paste-layout">
      <div className="paste-input">
      <textarea className="paste-box" value={text} placeholder={SAMPLE} aria-label="Chord sheet" spellCheck={false}
        onChange={(e) => setText(e.target.value)} />
      {!text && <div className="row"><button onClick={() => setText(SAMPLE)}>Try the example</button></div>}
      {result && 'error' in result && <p className="paste-error small">{result.error}</p>}
      </div>
      {song && (
        <div className="paste-preview">
          <p className="label">Song</p>
          <input value={name ?? song.name} aria-label="Song name" onChange={(e) => setName(e.target.value)} />
          <p className="muted small">
            Key {chordName({ root: song.key.tonic, quality: song.key.mode === 'major' ? 'maj' : 'm' }, song.key)}
            {song.keyGuessed ? ' (guessed)' : ''} · {song.meter} · {song.bpm} BPM
          </p>
          {song.sections.map((s, i) => (
            <div key={i} className="paste-section">
              <p className="paste-section-name">{s.name}</p>
              <div className="paste-pads">{s.chords.map((c, j) => <span key={j} className="paste-pad">{chordName(c, song.key)}</span>)}</div>
              {s.hints.length > 0 && <p className="muted small">Joystick: {s.hints.join(' · ')}</p>}
            </div>
          ))}
          {song.notes.map((n, i) => <p key={i} className="paste-note small">{n}</p>)}
          <div className="row">
            <button className="primary" onClick={() => onCreate({ ...songFromPasted(song), name: (name ?? song.name).trim() || song.name })}>Create and play</button>
          </div>
        </div>
      )}
      </div>
    </Sheet>
  )
}
