import { useEffect, useRef, useState } from 'react'
import { beatsPerBar, fingerUp, heavy, releaseNote, loadPiano, morphChord, playChord, playNote, setLocalSound, setMetronomeClick, setMidiNoteMode, setMix, setSettings, stopAll, unlock, playMelody, type Fill, type Timing } from './audio/engine'
import { goFullscreen } from './fullscreen'
import { Knob } from './components/Knob'
import { Metronome } from './components/Metronome'
import { songFromLink } from './state/presets'
import { setMidiOutput } from './audio/midi'
import { DEFAULT_PATTERN, PATTERN_GROUPS, patternFits, patternLabel, type Pattern } from './audio/patterns'
import { ChordEditor } from './components/ChordEditor'
import { Joystick } from './components/Joystick'
import { KeyPicker } from './components/KeyPicker'
import { KeyStrip } from './components/KeyStrip'
import { MELODY_OCTAVE, SectionPanel } from './components/SectionPanel'
import { parseJianpu } from './music/jianpu'
import { nearestBass, walkBass } from './music/bassWalk'
import { parseLyrics } from './music/lyrics'
import { LyricStrip } from './components/LyricStrip'
import { SettingsPanel } from './components/SettingsPanel'
import { SongsPanel } from './components/SongsPanel'
import { StartScreen } from './components/StartScreen'
import { NewSongSheet } from './components/NewSongSheet'
import { PasteChordsSheet } from './components/PasteChordsSheet'
import { SoundSwitch } from './components/SoundSwitch'
import { JoyDirSheet, KeysSheet, SongSheet, SoundSheet } from './components/EditSheets'
import { CueStrip } from './components/CueStrip'
import { ARROWS, advance, targetFor, type Cue } from './music/cue'
import { chordName, degreeLabel, diatonicChords, keyName, noteName, variationLabel, scalePcs, scaleStripKeys, stripKeys, vary, voiceChord, type Chord, type Direction } from './music/theory'
import { JOY_PX, loadPrefs, savePrefs, type Prefs } from './state/prefs'
import {
  MAX_SLOTS, currentSection, duplicateSong, loadLibrary, markPlayed, newId, newSection, saveLibrary, transposeSong,
  type Library, type Section, type Song,
} from './state/songs'

// LED colours for sections, like the coloured pads on a hardware controller.
// They mark the section tabs and the section name on the screen; the rest of the app keeps one fixed accent.
const SECTION_COLORS = ['#00c2ff', '#4d6bff', '#ffb300', '#ff3d8b', '#00e676', '#b05cff', '#ff5a1f', '#1de9b6']

// Chord timing in Arpeggio: Free (the tap is beat 1), wait for the next beat or bar,
// or Push: the chord comes in half a beat before the next bar and rings across it.
const TIMING_LABEL: Record<Timing, string> = { free: 'Free', beat: 'Next beat', bar: 'Next bar', push: 'Push' }
const TIMING_NEXT: Record<Timing, Timing> = { free: 'beat', beat: 'bar', bar: 'push', push: 'free' }
// Fills need a waiting chord, so they show only when the timing isn't Free.
const FILL_LABEL: Record<Fill, string> = { off: 'Off', auto: 'Auto', walk: 'Bass walk', run: 'Run' }
const FILL_NEXT: Record<Fill, Fill> = { off: 'auto', auto: 'walk', walk: 'run', run: 'off' }

type Panel = null | 'songs' | 'new' | 'paste' | 'key' | 'settings' | 'section' | 'song' | 'sound' | 'keys' | { slot: number } | { dir: Direction }
type Playing = { sectionId: string; slot: number; base: Chord; chord: Chord; name: string; bass: number; heavy?: boolean }

export default function App() {
  const [lib, setLib] = useState<Library>(loadLibrary)
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs)
  const [started, setStarted] = useState(false)
  const [loaded, setLoaded] = useState<[number, number]>([0, 0])
  const [panel, setPanel] = useState<Panel>(null)
  const [editing, setEditing] = useState(false)
  const [playing, setPlaying] = useState<Playing | null>(null)
  // The pad flash, drawn by React so a redraw can't wipe it. `n` alternates two
  // identical animations so a new tap restarts it.
  const [flash, setFlash] = useState<{ slot: number; heavy: boolean; n: number } | null>(null)
  const joyDir = useRef<Direction | null>(null)
  const [joyView, setJoyView] = useState<Direction | null>(null) // shown on the pads
  // Push the joystick and let go: that direction is "armed" for the next chord tap only.
  const armed = useRef<Direction | null>(null)
  const [armedView, setArmedView] = useState<Direction | null>(null)
  const usedInHold = useRef(false) // a chord was played while the joystick was held
  // Fingers on each pad, to spot a second finger on the same pad (a heavy chord).
  const padFingers = useRef(new Map<number, { count: number; firstAt: number }>())
  const HEAVY_WINDOW_MS = 120
  const lastTapAt = useRef(0)
  const lastVoicing = useRef<number[] | null>(null)
  // Next-chord reminder: where the player is in the current section's chord order.
  // A chord waiting for its beat (Next beat / Next bar): its pad blinks until it starts.
  const [waitSlot, setWaitSlot] = useState<number | null>(null)
  // A section's melody plays once, with the first chord after the section opens (or its tab is tapped again).
  const melodyArmed = useRef<string | null>(null)
  // The last bass played (pitch class and key), for the Walk down bass line.
  const lastBass = useRef<{ pc: number; midi: number } | null>(null)
  const waitTimer = useRef<number | undefined>(undefined)
  const [cueState, setCueState] = useState<Cue & { sectionId: string }>({ sectionId: '', next: 0, now: null })

  const song = lib.songs.find((s) => s.id === lib.currentId) ?? lib.songs[0]
  const songIndex = lib.songs.indexOf(song)
  const sec = currentSection(song)
  const secIndex = song.sections.indexOf(sec)
  const order = sec.order ?? []
  // A new section (or song) starts its reminder from the top.
  const cue: Cue = cueState.sectionId === sec.id && cueState.next < Math.max(1, order.length) ? cueState : { next: 0, now: null }
  const setCue = (c: Cue) => setCueState({ ...c, sectionId: sec.id })

  useEffect(() => { saveLibrary(lib) }, [lib])
  useEffect(() => { savePrefs(prefs) }, [prefs])
  useEffect(() => { setMix(song.mix) }, [song.mix])
  useEffect(() => { setMetronomeClick(prefs.click) }, [prefs.click])
  // A shared song link (#song=…): offer to add the song, when the app opens or while it is open.
  useEffect(() => {
    const check = () => {
      if (!location.hash.startsWith('#song=')) return
      songFromLink().then((shared) => {
        if (shared && window.confirm(`Add the song "${shared.name}" from this link?`)) {
          setLib((l) => markPlayed({ ...l, songs: [...l.songs, shared] }, shared.id))
        }
      }).catch((e: Error) => window.alert(e.message))
    }
    check()
    window.addEventListener('hashchange', check)
    return () => window.removeEventListener('hashchange', check)
  }, [])
  // Opening a section (or the song) gets its melody ready for the first chord.
  useEffect(() => { melodyArmed.current = sec.id }, [sec.id])
  // New choices are handed to the engine; they start on the next chord tap.
  useEffect(() => {
    setSettings({ sound: sec.sound, style: sec.style, pattern: sec.pattern, attack: song.attack, bpm: song.bpm, meter: song.meter, padTone: song.padTone, timing: sec.timing ?? 'free', fill: sec.fill ?? 'off', scale: scalePcs(song.key), section: sec.id })
  }, [sec.id, sec.sound, sec.style, sec.pattern, sec.timing, sec.fill, song.attack, song.bpm, song.meter, song.padTone, song.key])

  function updateSong(patch: Partial<Song> | ((s: Song) => Song)) {
    setLib((l) => ({
      ...l,
      songs: l.songs.map((s) => (s.id === song.id ? (typeof patch === 'function' ? patch(s) : { ...s, ...patch }) : s)),
    }))
  }
  function updateSection(patch: Partial<Section> | ((x: Section) => Section)) {
    updateSong((s) => ({
      ...s,
      sections: s.sections.map((x) => (x.id === s.sectionId ? (typeof patch === 'function' ? patch(x) : { ...x, ...patch }) : x)),
    }))
  }

  // Starts the app from a tap on the start screen (phones need a tap before sound and fullscreen).
  async function start() {
    if (prefs.fullscreen) goFullscreen() // must start from this tap
    await unlock()
    setStarted(true)
    loadPiano((d, t) => setLoaded([d, t])).catch(() => setLoaded([-1, 0]))
    // Reconnect the MIDI device and phone-sound choice from last time.
    setLocalSound(prefs.phoneSound)
    setMidiNoteMode(prefs.midiNoteMode)
    if (prefs.midiOutId) setMidiOutput(prefs.midiOutId).catch(() => {})
    // Keep the screen awake while playing.
    try { await (navigator as Navigator & { wakeLock?: { request: (t: string) => Promise<unknown> } }).wakeLock?.request('screen') } catch { /* not supported */ }
  }

  function sound(slot: number, base: Chord, morph = false) {
    const tapped = vary(base, joyDir.current ?? armed.current, song.joyMap)
    // Walk down: the chord's 3rd or 5th may go in the bass so the bass line steps down.
    const walk = sec.bassLine === 'walk'
    const c = walk ? walkBass(tapped, lastBass.current?.pc ?? null) : tapped
    const center = 62 + 12 * song.octave
    const v = voiceChord(c, lastVoicing.current, center, song.smooth)
    if (walk) v.bass = nearestBass(v.bass, lastBass.current?.midi ?? null, center - 26, Math.min(center - 10, v.notes[0] - 3))
    lastBass.current = { pc: c.bass ?? c.root, midi: v.bass }
    lastVoicing.current = v.notes
    if (morph) morphChord(v)
    else {
      const delay = playChord(v)
      // The section's melody starts with its first chord, on that chord's beat.
      if (melodyArmed.current === sec.id && sec.melody) playMelody(parseJianpu(sec.melody, song.key, MELODY_OCTAVE).notes, delay)
      melodyArmed.current = null
      window.clearTimeout(waitTimer.current)
      setWaitSlot(delay > 0.04 ? slot : null)
      if (delay > 0.04) waitTimer.current = window.setTimeout(() => setWaitSlot(null), delay * 1000)
    }
    setPlaying({ sectionId: sec.id, slot, base, chord: c, name: chordName(c, song.key), bass: v.bass })
    return tapped // the reminder follows the chord you tapped, not the bass the walk chose
  }

  function flashPad(slot: number, isHeavy: boolean) {
    setFlash((f) => ({ slot, heavy: isHeavy, n: (f?.n ?? 0) + 1 }))
  }

  function tapSlot(e: React.PointerEvent, slot: number) {
    e.preventDefault()
    if (editing) { setPanel({ slot }); return }
    const now = performance.now()
    const held = padFingers.current.get(slot)
    // A second finger on the same pad, right after the first: make that chord heavy.
    if (prefs.heavy && held && held.count > 0 && now - held.firstAt < HEAVY_WINDOW_MS) {
      held.count++
      heavy()
      navigator.vibrate?.(20)
      flashPad(slot, true)
      setPlaying((p) => (p ? { ...p, heavy: true } : p)) // stays brighter while it rings
      return
    }
    padFingers.current.set(slot, { count: (held?.count ?? 0) + 1, firstAt: now })
    navigator.vibrate?.(8)
    flashPad(slot, false)
    lastTapAt.current = performance.now()
    const played = sound(slot, sec.chords[slot])
    if (order.length) setCue(advance(order, sec.chords, song.joyMap, cue, slot, played))
    if (joyDir.current) usedInHold.current = true
    else if (armed.current) setArmed(null) // an armed direction is used once
  }

  function setArmed(d: Direction | null) {
    armed.current = d
    setArmedView(d)
    setJoyView(joyDir.current ?? d)
  }

  // How soon after a tap a joystick move still counts as part of that tap.
  const TAP_JOY_WINDOW_MS = 250

  function onJoy(d: Direction | null) {
    joyDir.current = d
    if (d) armed.current = null // a new push replaces an armed direction
    setJoyView(d ?? armed.current)
    // The joystick sets up the NEXT tap. It only changes the ringing chord when it
    // moves right after a tap, so "tap + push together" still sounds like one chord.
    const justTapped = performance.now() - lastTapAt.current < TAP_JOY_WINDOW_MS
    if (d && justTapped && playing) { sound(playing.slot, playing.base, true); usedInHold.current = true }
  }

  // Letting go: if no chord was played during the push, arm that direction for the
  // next tap (tap G, push to sus4, let go, tap G again → Gsus4). Letting go in the
  // centre cancels.
  function onJoyRelease(d: Direction | null) {
    joyDir.current = null
    setArmed(d && !usedInHold.current ? d : null)
    usedInHold.current = false
  }

  function padLift(slot: number) {
    const f = padFingers.current.get(slot)
    if (f) f.count = Math.max(0, f.count - 1)
    if (!f || f.count === 0) fingerUp('pad') // MIDI notes end when the last finger lifts
  }

  function stop() { stopAll(); melodyArmed.current = sec.id; lastBass.current = null; setPlaying(null); setWaitSlot(null); lastVoicing.current = null; setArmed(null) }

  function openSong(id: string) { stop(); setLib((l) => markPlayed(l, id)) }
  /** Add a new song, open it, and remember it as just played. */
  function addAndOpen(s: Song) { stop(); setLib((l) => markPlayed({ ...l, songs: [...l.songs, s] }, s.id)) }
  // Switching section keeps the ringing chord; the new section starts on the next tap.
  function openSection(id: string) { updateSong({ sectionId: id }) }
  // Keep the active section tab in view when the tabs have to scroll.
  useEffect(() => {
    document.querySelector('.tab.on')?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  }, [sec.id, started])

  if (!started) {
    return (
      <StartScreen
        lib={lib}
        onPlay={(id) => { setLib((l) => markPlayed(l, id)); start() }}
        onCreate={(s) => { setLib((l) => markPlayed({ ...l, songs: [...l.songs, s] }, s.id)); start() }}
        onAdd={(s) => setLib((l) => markPlayed({ ...l, songs: [...l.songs, s] }, s.id))}
      />
    )
  }

  const editingSlot = panel && typeof panel === 'object' && 'slot' in panel ? panel.slot : null
  const joyPanel = panel && typeof panel === 'object' && 'dir' in panel ? panel.dir : null
  const pianoNote = sec.sound !== 'pad' && loaded[1] > 0 && loaded[0] < loaded[1]
    ? `Loading piano ${loaded[0]}/${loaded[1]}…` : loaded[0] === -1 ? 'Piano failed to load, using pad' : ''
  const litSlot = playing && playing.sectionId === sec.id ? playing.slot : null
  const showCue = order.length > 0 && !editing
  const nextTarget = showCue ? targetFor(order[cue.next], sec.chords, song.joyMap) : null
  // Lyrics, when the section has them (their chords are the same as the chord order).
  const lyricLines = sec.lyrics ? parseLyrics(sec.lyrics, song.key).lines : null

  return (
    <main className={`player ${editing ? 'editing' : ''}`}>
      <header className={`topbar ${showCue && lyricLines ? 'with-lyrics' : ''}`}>
        {/* The "screen": a black display that carries the colour. Chord in cyan (playing),
            the chord order to come, the beat in orange (tempo), the joystick in yellow. */}
        <div className={`screen ${showCue && lyricLines ? 'with-lyrics' : ''}`}>
          <button className="screen-nav" aria-label="Previous song" disabled={songIndex === 0} onClick={() => openSong(lib.songs[songIndex - 1].id)}>‹</button>
          <button className={`screen-main ${editing ? 'editable' : ''}`} onClick={() => setPanel(editing ? 'song' : 'songs')}
            aria-label={editing ? `Song key, time and tempo: ${keyName(song.key)}, ${song.meter}, ${song.bpm} BPM. Tap to change` : `Songs. Now: ${song.name}`}>
            <span className="screen-song">{song.name} · <b style={{ color: SECTION_COLORS[secIndex % SECTION_COLORS.length] }}>{sec.name}</b></span>
            <span className={`screen-chord ${playing?.heavy ? 'heavy' : ''}`}>{playing ? playing.name : '—'}</span>
            {/* Key and time always on show; tap in Edit mode to change them. */}
            <span className="screen-meta">Key {keyName(song.key)} · {song.meter}</span>
          </button>
          <div className="screen-mid">
            {showCue && lyricLines ? (
              <LyricStrip lines={lyricLines} cue={cue} last={order.length - 1}
                nextSection={song.sections[secIndex + 1]?.name ?? null} onJump={(i) => setCue({ next: i, now: null })} />
            ) : showCue ? (
              <CueStrip names={order.map((c) => chordName(c, song.key))} cue={cue} onJump={(i) => setCue({ next: i, now: null })} />
            ) : (
              <p className="screen-hint">{editing ? 'Edit mode' : 'No chord order. Edit › tap the section tab to add one'}</p>
            )}
            <Metronome bpm={song.bpm} beats={beatsPerBar(song.meter)} />
          </div>
          <div className={`screen-joy ${joyView ? 'on' : ''}`} aria-live="polite">
            <span className="screen-cap">Joystick</span>
            <span className="screen-joy-val">{joyView ? `${ARROWS[joyView]} ${variationLabel(song.joyMap[joyView])}` : '·'}</span>
          </div>
          <button className="screen-nav" aria-label="Next song" disabled={songIndex === lib.songs.length - 1} onClick={() => openSong(lib.songs[songIndex + 1].id)}>›</button>
        </div>
        <div className="controls">
          <div className="tabs" role="tablist" aria-label="Sections">
            {song.sections.map((s, i) => (
              <button key={s.id} role="tab" aria-selected={s.id === sec.id} className={`tab ${s.id === sec.id ? 'on' : ''} ${editing ? 'editable' : ''}`}
                style={{ '--led': SECTION_COLORS[i % SECTION_COLORS.length] } as React.CSSProperties}
                onPointerDown={() => (editing && s.id === sec.id ? setPanel('section') : s.id === sec.id ? (setCue({ next: 0, now: null }), melodyArmed.current = sec.id) : openSection(s.id))}>
                <i className="led" aria-hidden="true" />{s.name}
              </button>
            ))}
            {editing && (
              <button className="tab add" aria-label="Add section" onClick={() => {
                const copy = newSection(`Section ${song.sections.length + 1}`, sec.chords, { style: sec.style, pattern: sec.pattern, sound: sec.sound })
                updateSong((s) => ({ ...s, sections: [...s.sections, copy], sectionId: copy.id }))
                setPanel('section')
              }}>+</button>
            )}
          </div>
          <div className="ctl-row">
            <SoundSwitch value={sec.sound} onChange={(s) => updateSection({ sound: s })} onEdit={editing ? () => setPanel('sound') : undefined} />
            {sec.style === 'arpeggio' && (
              <select value={sec.pattern} aria-label="Pattern" onChange={(e) => updateSection({ pattern: e.target.value as Pattern })}>
                {PATTERN_GROUPS.map((g) => (
                  <optgroup key={g.label} label={g.label}>
                    {g.patterns.filter((p) => patternFits(p, song.meter)).map((p) => <option key={p} value={p}>{patternLabel(p, song.meter)}</option>)}
                  </optgroup>
                ))}
              </select>
            )}
            {sec.style === 'arpeggio' && (
              <button className="timing-btn" aria-label={`Chord timing: ${TIMING_LABEL[sec.timing ?? 'free']}. Tap to change.`}
                onClick={() => updateSection({ timing: TIMING_NEXT[sec.timing ?? 'free'] })}>
                <span className="timing-cap">Change</span>{TIMING_LABEL[sec.timing ?? 'free']}
              </button>
            )}
            {sec.style === 'arpeggio' && (sec.timing ?? 'free') !== 'free' && (
              <button className="timing-btn" aria-label={`Fill before a chord: ${FILL_LABEL[sec.fill ?? 'off']}. Tap to change.`}
                onClick={() => updateSection({ fill: FILL_NEXT[sec.fill ?? 'off'] })}>
                <span className="timing-cap">Fill</span>{FILL_LABEL[sec.fill ?? 'off']}
              </button>
            )}
          </div>
        </div>
      </header>

      <section className={`stage ${prefs.joySide === 'left' ? 'joy-left' : ''}`} style={{ '--joy': `${JOY_PX[prefs.joySize]}px` } as React.CSSProperties}>
        <div className={`main ${sec.showKeys ? 'with-strip' : ''} ${editing ? 'with-cue' : ''}`}>
          {editing && <p className="edit-hint">Tap anything outlined to change it. <span>Tap Done when finished.</span></p>}
          <div className="pads">
            {sec.chords.map((c, i) => (
              <button key={i} className={`pad ${litSlot === i ? 'active' : ''} ${litSlot === i && playing?.heavy ? 'heavy' : ''} ${flash?.slot === i && !editing ? `${flash.heavy ? 'heavy-flash' : 'flash'}-${flash.n % 2 ? 'a' : 'b'}` : ''} ${editing ? 'editing' : ''} ${nextTarget?.slot === i ? 'next' : ''} ${waitSlot === i && litSlot === i ? 'waiting' : ''}`} onPointerDown={(e) => tapSlot(e, i)}
                onPointerUp={() => padLift(i)} onPointerCancel={() => padLift(i)}>
                {/* The lit pad shows what is actually playing; the others preview the joystick. */}
                <span className="chord">{!editing && litSlot === i ? playing!.name : chordName(editing ? c : vary(c, joyView, song.joyMap), song.key)}</span>
                <span className="num">{degreeLabel(c.root, song.key)}</span>
                {/* The next chord: this pad, plus the joystick direction it needs. */}
                {nextTarget?.slot === i && nextTarget.dir && (
                  <span className="next-dir" aria-label={`then push ${nextTarget.dir}`}>
                    <b>{ARROWS[nextTarget.dir]}</b>{variationLabel(song.joyMap[nextTarget.dir])}
                  </span>
                )}
              </button>
            ))}
            {editing && sec.chords.length < MAX_SLOTS && (
              <button className="pad add" onClick={() => {
                updateSection((x) => ({ ...x, chords: [...x.chords, { root: song.key.tonic, quality: 'maj' }] }))
                setPanel({ slot: sec.chords.length })
              }}>+ Add chord</button>
            )}
          </div>
          {sec.showKeys && (() => {
            // Scale notes: the song's scale for melodies; notes stop when the finger lifts.
            if (song.keyStrip === 'scale') {
              const keys = scaleStripKeys(song.key, song.octave).map((k) => ({ ...k, name: noteName(k.midi, song.key) }))
              return <KeyStrip keys={keys} onPlay={playNote} onRelease={(m) => { fingerUp(`key:${m}`); releaseNote(m) }} />
            }
            // Chord notes follow the chord that is playing (or the first chord before any tap).
            const c = playing?.chord ?? sec.chords[0]
            const bass = playing?.bass ?? voiceChord(c, null, 62 + 12 * song.octave, song.smooth).bass
            const keys = stripKeys(c, bass).map((k) => ({ ...k, name: noteName(k.midi, song.key) }))
            return <KeyStrip keys={keys} onPlay={playNote} onRelease={(m) => fingerUp(`key:${m}`)} />
          })()}
        </div>
        <div className="side">
          {/* Kept beside the joystick so they are never pushed off-screen. */}
          <div className="tools">
            <button className={editing ? 'on' : ''} onClick={() => setEditing((e) => !e)}>{editing ? 'Done' : 'Edit'}</button>
            <button onClick={() => setPanel('settings')}>Settings</button>
            <button onClick={stop}>Stop</button>
          </div>
          <Joystick map={song.joyMap} armed={armedView} onChange={onJoy} onRelease={onJoyRelease} onPick={editing ? (d) => setPanel({ dir: d }) : undefined} />
          {pianoNote && <span className="muted small">{pianoNote}</span>}
          <div className="knobs">
            <Knob label="Piano" color="var(--k-piano)" value={song.mix.piano} reset={0.7} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateSong((s) => ({ ...s, mix: { ...s.mix, piano: v } }))} />
            <Knob label="Pad" color="var(--k-pad)" value={song.mix.pad} reset={0.7} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateSong((s) => ({ ...s, mix: { ...s.mix, pad: v } }))} />
            <Knob label="Reverb" color="var(--k-reverb)" value={song.mix.reverb} reset={0.5} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateSong((s) => ({ ...s, mix: { ...s.mix, reverb: v } }))} />
            <Knob label="Tempo" color="var(--k-tempo)" value={song.bpm} min={40} max={200} reset={80} format={(v) => `${Math.round(v)}`} onChange={(v) => updateSong({ bpm: Math.round(v) })} />
          </div>
          {/* A new style starts on the next chord tap; the ringing chord carries on. */}
          <div className="style-row">
            <div className="seg style-switch" role="group" aria-label="Play style">
              <button className={sec.style === 'block' ? 'on' : ''} onPointerDown={() => updateSection({ style: 'block' })}>Block</button>
              <button className={sec.style === 'arpeggio' ? 'on' : ''} onPointerDown={() => updateSection({ style: 'arpeggio' })}>Arp</button>
            </div>
            <button className={`keys-toggle ${sec.showKeys ? 'on' : ''} ${editing ? 'editable' : ''}`} aria-pressed={sec.showKeys}
              onPointerDown={() => (editing ? setPanel('keys') : updateSection({ showKeys: !sec.showKeys }))}>Keys</button>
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
            return { ...l, songs, currentId: l.currentId === id ? songs[0].id : l.currentId }
          })}
          onNew={() => setPanel('new')}
          onPaste={() => setPanel('paste')}
          onImport={addAndOpen}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === 'new' && <NewSongSheet defaultKey={song.key} onCreate={(s) => { addAndOpen(s); setPanel(null) }} onClose={() => setPanel('songs')} />}
      {panel === 'paste' && <PasteChordsSheet onCreate={(s) => { addAndOpen(s); setPanel(null) }} onClose={() => setPanel('songs')} />}
      {panel === 'key' && (
        <KeyPicker
          current={song.key}
          onReplace={(k) => updateSong((s) => ({ ...s, key: k, sections: s.sections.map((x) => (x.id === s.sectionId ? { ...x, chords: diatonicChords(k) } : x)) }))}
          onTranspose={(k) => updateSong((s) => ({ ...transposeSong(s, k.tonic - s.key.tonic), key: k }))}
          onClose={() => setPanel('song')}
        />
      )}
      {panel === 'song' && (
        <SongSheet
          song={song}
          onChange={(p) => updateSong(p)}
          onTranspose={(n) => updateSong((s) => transposeSong(s, n))}
          onOpenKey={() => setPanel('key')}
          onMeter={(meter) => updateSong((s) => ({
            ...s, meter,
            // Each time signature starts with the pattern that suits it best.
            sections: s.sections.map((x) => ({ ...x, pattern: patternFits(x.pattern, meter) && meter === s.meter ? x.pattern : DEFAULT_PATTERN[meter] })),
          }))}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === 'sound' && <SoundSheet song={song} onChange={(p) => updateSong(p)} onClose={() => setPanel(null)} />}
      {panel === 'keys' && (
        <KeysSheet song={song} shown={!!sec.showKeys} onShow={(on) => updateSection({ showKeys: on })}
          onChange={(p) => updateSong(p)} onClose={() => setPanel(null)} />
      )}
      {joyPanel && <JoyDirSheet song={song} dir={joyPanel} onDir={(d) => setPanel({ dir: d })} onChange={(p) => updateSong(p)} onClose={() => setPanel(null)} />}
      {panel === 'settings' && <SettingsPanel prefs={prefs} onPrefs={(p) => setPrefs((x) => ({ ...x, ...p }))} onClose={() => setPanel(null)} />}
      {panel === 'section' && (
        <SectionPanel
          section={sec}
          index={secIndex}
          count={song.sections.length}
          songKey={song.key}
          joyMap={song.joyMap}
          onRename={(name) => updateSection({ name })}
          onOrder={(order, lyrics) => updateSection({ order, lyrics })}
          onMelody={(melody) => updateSection({ melody })}
          onBassLine={(bassLine) => updateSection({ bassLine })}
          onMove={(by) => updateSong((s) => {
            const sections = [...s.sections]
            const i = sections.findIndex((x) => x.id === s.sectionId)
            ;[sections[i], sections[i + by]] = [sections[i + by], sections[i]]
            return { ...s, sections }
          })}
          onDuplicate={() => {
            const copy = { ...sec, id: newId(), name: `${sec.name} 2` }
            updateSong((s) => ({ ...s, sections: [...s.sections.slice(0, secIndex + 1), copy, ...s.sections.slice(secIndex + 1)], sectionId: copy.id }))
          }}
          onDelete={() => updateSong((s) => {
            const sections = s.sections.filter((x) => x.id !== s.sectionId)
            return { ...s, sections, sectionId: sections[Math.max(0, secIndex - 1)].id }
          })}
          onClose={() => setPanel(null)}
        />
      )}
      {editingSlot !== null && sec.chords[editingSlot] && (
        <ChordEditor
          chord={sec.chords[editingSlot]}
          songKey={song.key}
          onSave={(c) => updateSection((x) => ({ ...x, chords: x.chords.map((y, i) => (i === editingSlot ? c : y)) }))}
          onDelete={sec.chords.length > 1 ? () => updateSection((x) => ({ ...x, chords: x.chords.filter((_, i) => i !== editingSlot) })) : undefined}
          onClose={() => setPanel(null)}
        />
      )}
    </main>
  )
}
