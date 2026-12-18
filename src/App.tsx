import { useEffect, useRef, useState } from 'react'
import { loadPiano, morphChord, playChord, playNote, setSettings, stopAll, unlock } from './audio/engine'
import { DEFAULT_PATTERN, METERS, PATTERN_GROUPS, patternFits, patternLabel, type Meter, type Pattern } from './audio/patterns'
import { ChordEditor } from './components/ChordEditor'
import { KeyStrip } from './components/KeyStrip'
import { Joystick } from './components/Joystick'
import { KeyPicker } from './components/KeyPicker'
import { SettingsPanel } from './components/SettingsPanel'
import { SongsPanel } from './components/SongsPanel'
import { chordName, degreeLabel, diatonicChords, keyName, noteName, stripKeys, vary, voiceChord, type Chord, type Direction } from './music/theory'
import { JOY_PX, loadPrefs, savePrefs, type Prefs } from './state/prefs'
import { MAX_SLOTS, duplicateSong, loadLibrary, newSong, saveLibrary, transposeSong, type Library, type Song } from './state/songs'

type Panel = null | 'songs' | 'key' | 'settings' | { slot: number }

export default function App() {
  const [lib, setLib] = useState<Library>(loadLibrary)
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs)
  const [started, setStarted] = useState(false)
  const [loaded, setLoaded] = useState<[number, number]>([0, 0])
  const [panel, setPanel] = useState<Panel>(null)
  const [editing, setEditing] = useState(false)
  const [playing, setPlaying] = useState<{ slot: number; name: string; chord: Chord; bass: number } | null>(null)
  const joyDir = useRef<Direction | null>(null)
  const [joyView, setJoyView] = useState<Direction | null>(null) // shown on the pads
  const lastTapAt = useRef(0)
  const lastVoicing = useRef<number[] | null>(null)
  const taps = useRef<number[]>([])

  const song = lib.songs.find((s) => s.id === lib.currentId) ?? lib.songs[0]
  const songIndex = lib.songs.indexOf(song)

  useEffect(() => { saveLibrary(lib) }, [lib])
  useEffect(() => { savePrefs(prefs) }, [prefs])
  useEffect(() => {
    setSettings({ sound: song.sound, style: song.style, attack: song.attack, bpm: song.bpm, pattern: song.pattern, meter: song.meter })
  }, [song.sound, song.style, song.attack, song.bpm, song.pattern, song.meter])

  function updateSong(patch: Partial<Song> | ((s: Song) => Song)) {
    setLib((l) => ({
      ...l,
      songs: l.songs.map((s) => (s.id === song.id ? (typeof patch === 'function' ? patch(s) : { ...s, ...patch }) : s)),
    }))
  }

  async function start() {
    await unlock()
    setStarted(true)
    loadPiano((d, t) => setLoaded([d, t])).catch(() => setLoaded([-1, 0]))
    // Keep the screen awake while playing.
    try { await (navigator as Navigator & { wakeLock?: { request: (t: string) => Promise<unknown> } }).wakeLock?.request('screen') } catch { /* not supported */ }
  }

  function sound(slot: number, chord: Chord, morph = false) {
    const c = vary(chord, joyDir.current)
    const v = voiceChord(c, lastVoicing.current, 62 + 12 * song.octave, song.smooth)
    lastVoicing.current = v.notes
    if (morph) morphChord(v)
    else playChord(v)
    setPlaying({ slot, name: chordName(c, song.key), chord: c, bass: v.bass })
  }

  function tapSlot(e: React.PointerEvent, slot: number) {
    e.preventDefault()
    if (editing) { setPanel({ slot }); return }
    navigator.vibrate?.(8)
    lastTapAt.current = performance.now()
    sound(slot, song.chords[slot])
  }

  // How soon after a tap a joystick move still counts as part of that tap.
  const TAP_JOY_WINDOW_MS = 250

  function onJoy(d: Direction | null) {
    joyDir.current = d
    setJoyView(d)
    // The joystick sets up the NEXT tap. It only changes the ringing chord when it
    // moves right after a tap, so "tap + push together" still sounds like one chord.
    const justTapped = performance.now() - lastTapAt.current < TAP_JOY_WINDOW_MS
    if (d && justTapped && playing && song.chords[playing.slot]) sound(playing.slot, song.chords[playing.slot], true)
  }

  function stop() { stopAll(); setPlaying(null); lastVoicing.current = null }

  function tapTempo() {
    const now = performance.now()
    taps.current = [...taps.current.filter((t) => now - t < 2500), now].slice(-5)
    if (taps.current.length >= 2) {
      const gaps = taps.current.slice(1).map((t, i) => t - taps.current[i])
      const bpm = Math.round(60000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length))
      updateSong({ bpm: Math.min(200, Math.max(40, bpm)) })
    }
  }

  function openSong(id: string) { stop(); setLib((l) => ({ ...l, currentId: id })) }

  if (!started) {
    return (
      <main className="start">
        <p className="eyebrow">Chord Pad</p>
        <h1>{song.name}</h1>
        <p className="muted">Key of {keyName(song.key)} · {song.chords.map((c) => chordName(c, song.key)).join('  ')}</p>
        <button className="primary big" onClick={start}>Tap to start</button>
        <p className="muted small">Turn off silent mode. Works best with the phone held sideways.</p>
      </main>
    )
  }

  const editingSlot = panel && typeof panel === 'object' ? panel.slot : null
  const pianoNote = song.sound === 'piano' && loaded[1] > 0 && loaded[0] < loaded[1]
    ? `Loading piano ${loaded[0]}/${loaded[1]}…` : loaded[0] === -1 ? 'Piano failed to load, using pad' : ''

  return (
    <main className="player">
      <header className="topbar">
        <div className="group song-nav">
          <button aria-label="Previous song" disabled={songIndex === 0} onClick={() => openSong(lib.songs[songIndex - 1].id)}>‹</button>
          <button className="song-name" onClick={() => setPanel('songs')}>{song.name}</button>
          <button aria-label="Next song" disabled={songIndex === lib.songs.length - 1} onClick={() => openSong(lib.songs[songIndex + 1].id)}>›</button>
        </div>
        <div className="group" aria-label="Key and transpose">
          <button aria-label="Transpose down" onClick={() => updateSong((s) => transposeSong(s, -1))}>−</button>
          <button onClick={() => setPanel('key')}>Key {keyName(song.key)}</button>
          <button aria-label="Transpose up" onClick={() => updateSong((s) => transposeSong(s, 1))}>+</button>
        </div>
        {song.style === 'arpeggio' && (
          <select value={song.pattern} aria-label="Pattern" onChange={(e) => updateSong({ pattern: e.target.value as Pattern })}>
            {PATTERN_GROUPS.map((g) => (
              <optgroup key={g.label} label={g.label}>
                {g.patterns.filter((p) => patternFits(p, song.meter)).map((p) => <option key={p} value={p}>{patternLabel(p, song.meter)}</option>)}
              </optgroup>
            ))}
          </select>
        )}
        <select value={song.meter} aria-label="Time signature" onChange={(e) => {
          const meter = e.target.value as Meter
          // Each time signature starts with the pattern that suits it best.
          updateSong({ meter, pattern: DEFAULT_PATTERN[meter] })
        }}>
          {METERS.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        {song.style === 'arpeggio' && (
          <div className="group stepper">
            <button aria-label="Slower" onClick={() => updateSong({ bpm: Math.max(40, song.bpm - 2) })}>−</button>
            <button className="bpm" onClick={tapTempo} title="Tap in time to set the tempo">{song.bpm} · tap</button>
            <button aria-label="Faster" onClick={() => updateSong({ bpm: Math.min(200, song.bpm + 2) })}>+</button>
          </div>
        )}
      </header>


      <section className={`stage ${prefs.joySide === 'left' ? 'joy-left' : ''}`} style={{ '--joy': `${JOY_PX[prefs.joySize]}px` } as React.CSSProperties}>
        <div className={`main ${song.style === 'manual' ? 'with-strip' : ''}`}>
        <div className="pads">
          {song.chords.map((c, i) => (
            <button key={i} className={`pad ${playing?.slot === i ? 'active' : ''} ${editing ? 'editing' : ''}`} onPointerDown={(e) => tapSlot(e, i)}>
              {/* The lit pad shows what is actually playing; the others preview the joystick. */}
              <span className="chord">{!editing && playing?.slot === i ? playing.name : chordName(editing ? c : vary(c, joyView), song.key)}</span>
              <span className="num">{degreeLabel(c.root, song.key)}</span>
            </button>
          ))}
          {editing && song.chords.length < MAX_SLOTS && (
            <button className="pad add" onClick={() => {
              updateSong((s) => ({ ...s, chords: [...s.chords, { root: s.key.tonic, quality: 'maj' }] }))
              setPanel({ slot: song.chords.length })
            }}>+ Add chord</button>
          )}
        </div>
        {song.style === 'manual' && (() => {
          // Keys follow the chord that is playing (or the first chord before any tap).
          const c = playing?.chord ?? song.chords[0]
          const bass = playing?.bass ?? voiceChord(c, null, 62 + 12 * song.octave, song.smooth).bass
          const keys = stripKeys(c, bass).map((k) => ({ ...k, name: noteName(k.midi, song.key) }))
          return <KeyStrip keys={keys} onPlay={playNote} />
        })()}
        </div>
        <div className="side">
          {/* Kept beside the joystick so they are never pushed off-screen. */}
          <div className="tools">
            <button className={editing ? 'on' : ''} onClick={() => setEditing((e) => !e)}>{editing ? 'Done' : 'Edit'}</button>
            <button onClick={() => setPanel('settings')}>Settings</button>
            <button onClick={stop}>Stop</button>
          </div>
          <Joystick onChange={onJoy} />
          {/* Switching keeps the current chord going in the new style. */}
          {pianoNote && <span className="muted small">{pianoNote}</span>}
          <div className="seg style-switch" role="group" aria-label="Play style">
            <button className={song.style === 'block' ? 'on' : ''} onPointerDown={() => updateSong({ style: 'block' })}>Block</button>
            <button className={song.style === 'arpeggio' ? 'on' : ''} onPointerDown={() => updateSong({ style: 'arpeggio' })}>Arp</button>
            <button className={song.style === 'manual' ? 'on' : ''} onPointerDown={() => updateSong({ style: 'manual' })}>Manual</button>
          </div>
        </div>
      </section>

      {panel === 'songs' && (
        <SongsPanel
          lib={lib}
          onOpen={openSong}
          onRename={(id, name) => setLib((l) => ({ ...l, songs: l.songs.map((s) => (s.id === id ? { ...s, name } : s)) }))}
          onMove={(id, by) => setLib((l) => {
            const songs = [...l.songs]
            const i = songs.findIndex((s) => s.id === id)
            ;[songs[i], songs[i + by]] = [songs[i + by], songs[i]]
            return { ...l, songs }
          })}
          onDuplicate={(id) => setLib((l) => {
            const i = l.songs.findIndex((s) => s.id === id)
            const songs = [...l.songs]
            songs.splice(i + 1, 0, duplicateSong(l.songs[i]))
            return { ...l, songs }
          })}
          onDelete={(id) => setLib((l) => {
            const songs = l.songs.filter((s) => s.id !== id)
            return { songs, currentId: l.currentId === id ? songs[0].id : l.currentId }
          })}
          onAdd={(name) => { stop(); const s = newSong(name, song.key); setLib((l) => ({ songs: [...l.songs, s], currentId: s.id })) }}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === 'key' && (
        <KeyPicker
          current={song.key}
          onReplace={(k) => updateSong({ key: k, chords: diatonicChords(k) })}
          onTranspose={(k) => updateSong((s) => ({ ...transposeSong(s, k.tonic - s.key.tonic), key: k }))}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === 'settings' && <SettingsPanel song={song} onChange={(p) => updateSong(p)} prefs={prefs} onPrefs={(p) => setPrefs((x) => ({ ...x, ...p }))} onClose={() => setPanel(null)} />}
      {editingSlot !== null && song.chords[editingSlot] && (
        <ChordEditor
          chord={song.chords[editingSlot]}
          songKey={song.key}
          onSave={(c) => updateSong((s) => ({ ...s, chords: s.chords.map((x, i) => (i === editingSlot ? c : x)) }))}
          onDelete={song.chords.length > 1 ? () => updateSong((s) => ({ ...s, chords: s.chords.filter((_, i) => i !== editingSlot) })) : undefined}
          onClose={() => setPanel(null)}
        />
      )}
    </main>
  )
}
