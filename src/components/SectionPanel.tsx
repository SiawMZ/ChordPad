import { useState } from 'react'
import type { Section } from '../state/songs'
import { parseChordList } from '../music/chordText'
import { collapseRepeats, targetFor } from '../music/cue'
import { chordName, type JoyMap, type SongKey } from '../music/theory'
import { parseJianpu } from '../music/jianpu'
import { playMelody, stopMelody } from '../audio/engine'
import { Sheet } from './Sheet'

/** The melody's "1" sits an octave above middle C, above the chords. */
export const MELODY_OCTAVE = 1

/** Rename, copy, move or delete the current section, and type its chord order and melody. */
export function SectionPanel({ section, index, count, songKey, joyMap, onRename, onOrder, onMelody, onBassLine, onMove, onDuplicate, onDelete, onClose }: {
  section: Section; index: number; count: number; songKey: SongKey; joyMap: JoyMap
  onRename: (name: string) => void; onOrder: (order: Section['order']) => void; onMelody: (melody: string | undefined) => void; onBassLine: (b: 'root' | 'walk') => void
  onMove: (by: -1 | 1) => void; onDuplicate: () => void; onDelete: () => void; onClose: () => void
}) {
  const [text, setText] = useState(() => (section.order ?? []).map((c) => chordName(c, songKey)).join('  '))
  const read = parseChordList(text, songKey)
  const order = collapseRepeats(read.chords)
  // Chords in the order that no pad can play, even with the joystick.
  const [tune, setTune] = useState(section.melody ?? '')
  const melody = parseJianpu(tune, songKey, MELODY_OCTAVE)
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

      <p className="label" style={{ marginTop: 12 }}>Bass line</p>
      <div className="row">
        <button aria-pressed={(section.bassLine ?? 'root') === 'root'} className={(section.bassLine ?? 'root') === 'root' ? 'on' : ''} onClick={() => onBassLine('root')}>Root</button>
        <button aria-pressed={section.bassLine === 'walk'} className={section.bassLine === 'walk' ? 'on' : ''} onClick={() => onBassLine('walk')}>Walk down</button>
      </div>
      <p className="muted small">
        Walk down (下行和聲): when it can, the bass steps down the scale, so D A Bm A G D plays as D A/C# Bm A G D/F#.
        You tap the same pads; the screen shows the slash chord.
      </p>

      <p className="label" style={{ marginTop: 12 }}>Melody (number notation)</p>
      <textarea className="order-box" rows={3} value={tune} aria-label="Melody"
        placeholder="3 5 6 1' | 5 - - - | 6_ 5_ 3 2 1 | 2 - - -"
        onChange={(e) => setTune(e.target.value)}
        onBlur={() => onMelody(tune.trim() ? tune : undefined)} />
      <p className="muted small">
        Plays once over your chords when this section starts, for an intro, interlude or ending.
        {' '}1–7 notes, 0 rest, - hold a beat, 1_ eighth, 1__ sixteenth, 1. dotted, 1' high, 1, low, #4 b7.
        {melody.notes.length > 0 && ` ${melody.beats} beats.`}
      </p>
      {melody.unknown.length > 0 && <p className="small warn">Not read as notes: {melody.unknown.slice(0, 8).join(' ')}</p>}
      {melody.notes.length > 0 && (
        <div className="row">
          <button onClick={() => playMelody(melody.notes, 0.1)}>Play melody</button>
          <button onClick={() => stopMelody()}>Stop</button>
        </div>
      )}

      <div className="row" style={{ marginTop: 12 }}>
        <button disabled={index === 0} onClick={() => onMove(-1)}>Move left</button>
        <button disabled={index === count - 1} onClick={() => onMove(1)}>Move right</button>
        <button onClick={() => { onDuplicate(); onClose() }}>Copy section</button>
        {count > 1 && <button className="danger" onClick={() => { onDelete(); onClose() }}>Delete section</button>}
      </div>
    </Sheet>
  )
}
