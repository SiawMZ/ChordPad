// Saved songs and setlist, kept in this browser's localStorage.
// A song has sections (Intro, Verse, Chorus…). Each section has its own chords,
// play style, pattern and sound, so one tap on a section tab switches them all.
import { DEFAULT_JOY_MAP, diatonicChords, transposeChord, type Chord, type JoyMap, type SongKey } from '../music/theory'
import type { Attack, PadTone, PlayStyle, SoundName } from '../audio/engine'
import type { Meter, Pattern } from '../audio/patterns'

export type Section = {
  id: string
  name: string
  chords: Chord[] // up to 8 slots
  style: PlayStyle
  pattern: Pattern // arpeggio / rhythm pattern
  sound: SoundName
  showKeys: boolean // the key strip under the pads (in Block or Arpeggio)
}

export type Mix = { piano: number; pad: number; reverb: number } // knob levels, 0–1

export type Song = {
  id: string
  name: string
  key: SongKey
  meter: Meter // time signature
  bpm: number
  attack: Attack
  padTone: PadTone // Warm, Air or Soft
  keyStrip: 'chord' | 'scale' // key strip: the chord's notes, or the song's scale (melody)
  octave: number // −2…+2
  smooth: boolean // voice leading on/off
  joyMap: JoyMap // what each joystick direction does in this song
  mix: Mix
  sections: Section[]
  sectionId: string // the section being played
}

// softPadDefault: set once Warm songs from before Soft became the default were switched.
export type Library = { songs: Song[]; currentId: string; softPadDefault?: boolean }

export const MAX_SLOTS = 8
export const DEFAULT_MIX: Mix = { piano: 0.7, pad: 0.7, reverb: 0.5 }
const VALID_PATTERNS: Pattern[] = ['p158', 'p15810', 'flow', 'alberti', 'updown', 'bassChord', 'half', 'pulse', 'pop']
const STORAGE_KEY = 'chordpad.library.v1'

export const newId = () => Math.random().toString(36).slice(2, 10)

export function newSection(name: string, chords: Chord[], from?: Partial<Section>): Section {
  return { id: newId(), name, chords, style: 'block', pattern: 'flow', sound: 'piano', showKeys: false, ...from }
}

export function newSong(name: string, key: SongKey = { tonic: 7, mode: 'major' }): Song {
  const chords = diatonicChords(key)
  const verse = newSection('Verse', chords)
  return {
    id: newId(), name, key, meter: '4/4', bpm: 80, attack: 'quick', padTone: 'soft', keyStrip: 'chord', octave: 0, smooth: true,
    joyMap: { ...DEFAULT_JOY_MAP },
    mix: { ...DEFAULT_MIX },
    sections: [verse, newSection('Chorus', chords)],
    sectionId: verse.id,
  }
}

/** Bring a saved song up to date (older versions had one set of chords and no sections). */
export function upgrade(raw: Record<string, unknown>): Song {
  const base = newSong(String(raw.name ?? 'Song'))
  const song = { ...base, ...raw, joyMap: { ...DEFAULT_JOY_MAP, ...(raw.joyMap as object) } } as Song & Record<string, unknown>
  if (!Array.isArray(raw.sections) || !raw.sections.length) {
    const main = newSection('Main', (raw.chords as Chord[]) ?? base.sections[0].chords, {
      style: (raw.style as PlayStyle) ?? 'block',
      pattern: (raw.pattern as Pattern) ?? 'flow',
      sound: (raw.sound as SoundName) ?? 'piano',
    })
    song.sections = [main]
    song.sectionId = main.id
  }
  song.mix = { ...DEFAULT_MIX, ...(raw.mix as object) }
  for (const sec of song.sections) {
    if (!VALID_PATTERNS.includes(sec.pattern)) sec.pattern = 'flow'
    // Manual was Block with the key strip: it is now Block with Keys on.
    if ((sec.style as string) === 'manual') { sec.style = 'block'; sec.showKeys = true }
    sec.showKeys ??= false
  }
  if (!song.sections.some((s) => s.id === song.sectionId)) song.sectionId = song.sections[0].id
  delete song.chords; delete song.style; delete song.pattern; delete song.sound
  return song
}

export function loadLibrary(): Library {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const lib = JSON.parse(raw) as { songs: Record<string, unknown>[]; currentId: string; softPadDefault?: boolean }
      if (lib.songs?.length) {
        let songs = lib.songs.map(upgrade)
        // Soft became the preferred pad tone: switch songs still on the old default once.
        if (!lib.softPadDefault) songs = songs.map((s) => (s.padTone === 'warm' ? { ...s, padTone: 'soft' } : s))
        return { ...lib, songs, softPadDefault: true }
      }
    }
  } catch { /* fall through to a fresh library */ }
  const first = newSong('My first song')
  return { songs: [first], currentId: first.id, softPadDefault: true }
}

export function saveLibrary(lib: Library) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(lib))
}

export function currentSection(s: Song) {
  return s.sections.find((x) => x.id === s.sectionId) ?? s.sections[0]
}

export function transposeSong(s: Song, semis: number): Song {
  return {
    ...s,
    key: { ...s.key, tonic: (((s.key.tonic + semis) % 12) + 12) % 12 },
    sections: s.sections.map((sec) => ({ ...sec, chords: sec.chords.map((c) => transposeChord(c, semis)) })),
  }
}

export function duplicateSong(s: Song): Song {
  const sections = s.sections.map((sec) => ({ ...sec, id: newId() }))
  const idx = s.sections.findIndex((x) => x.id === s.sectionId)
  return { ...s, id: newId(), name: `${s.name} (copy)`, sections, sectionId: sections[Math.max(0, idx)].id }
}
