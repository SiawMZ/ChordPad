// Saved songs and setlist, kept in this browser's localStorage.
// A song has sections (Intro, Verse, Chorus…). Each section has its own chords,
// play style, pattern and sound, so one tap on a section tab switches them all.
import { DEFAULT_JOY_MAP, starterChords, transposeChord, type Chord, type JoyMap, type SongKey } from '../music/theory'
import type { PastedSong } from '../music/chordText'
import type { Attack, Fill, PadTone, PlayStyle, SoundName, Timing } from '../audio/engine'
import { transposeLyrics } from '../music/lyrics'
import { DEFAULT_PATTERN, type Meter, type Pattern } from '../audio/patterns'

export type Section = {
  id: string
  name: string
  chords: Chord[] // up to 8 slots
  style: PlayStyle
  pattern: Pattern // arpeggio / rhythm pattern
  sound: SoundName
  showKeys: boolean // the key strip under the pads (in Block or Arpeggio)
  order?: Chord[] // the chords in the order they're played, for the next-chord reminder
  timing?: Timing // Arpeggio: when a tapped chord starts (Free if missing)
  lyrics?: string // lines with chords in brackets ([D]晨光初[A]现); its chords are the chord order
  bassLine?: 'root' | 'walk' // Walk down: the bass steps down the scale through slash chords (Root if missing)
  melody?: string // number notation played once when the section starts (intro, interlude, ending)
  fill?: Fill // Arpeggio with a waiting chord: lead into it (Auto picks per change), a bass walk or a run (Off if missing)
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
// recent: song ids, most recently played first (for the start screen).
export type Library = { songs: Song[]; currentId: string; softPadDefault?: boolean; recent?: string[] }

export const MAX_SLOTS = 8
export const DEFAULT_MIX: Mix = { piano: 0.7, pad: 0.7, reverb: 0.5 }
const VALID_PATTERNS: Pattern[] = ['p158', 'p15810', 'flow', 'alberti', 'updown', 'octave', 'sweep', 'bassChord', 'half', 'pulse', 'pop']
const STORAGE_KEY = 'chordpad.library.v1'

export const newId = () => Math.random().toString(36).slice(2, 10)

export function newSection(name: string, chords: Chord[], from?: Partial<Section>): Section {
  return { id: newId(), name, chords, style: 'block', pattern: 'flow', sound: 'piano', showKeys: false, ...from }
}

export function newSong(name: string, key: SongKey = { tonic: 7, mode: 'major' }, meter: Meter = '4/4', bpm = 80): Song {
  const chords = starterChords(key)
  const pattern = DEFAULT_PATTERN[meter]
  const verse = newSection('Verse', chords, { pattern })
  return {
    id: newId(), name, key, meter, bpm, attack: 'quick', padTone: 'soft', keyStrip: 'chord', octave: 0, smooth: true,
    joyMap: { ...DEFAULT_JOY_MAP },
    mix: { ...DEFAULT_MIX },
    sections: [verse, newSection('Chorus', chords, { pattern })],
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
      const lib = JSON.parse(raw) as { songs: Record<string, unknown>[]; currentId: string; softPadDefault?: boolean; recent?: string[] }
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
    sections: s.sections.map((sec) => ({
      ...sec,
      chords: sec.chords.map((c) => transposeChord(c, semis)),
      order: sec.order?.map((c) => transposeChord(c, semis)),
      lyrics: sec.lyrics && transposeLyrics(sec.lyrics, s.key, semis),
    })),
  }
}

export function duplicateSong(s: Song): Song {
  const sections = s.sections.map((sec) => ({ ...sec, id: newId() }))
  const idx = s.sections.findIndex((x) => x.id === s.sectionId)
  return { ...s, id: newId(), name: `${s.name} (copy)`, sections, sectionId: sections[Math.max(0, idx)].id }
}

/** Songs for the start screen: recently played first, then the rest in setlist order. */
export function songsByRecent(lib: Library): Song[] {
  const recent = (lib.recent ?? []).map((id) => lib.songs.find((s) => s.id === id)).filter((s): s is Song => !!s)
  return [...recent, ...lib.songs.filter((s) => !recent.includes(s))]
}

/** Mark a song as just played. */
export function markPlayed(lib: Library, id: string): Library {
  return { ...lib, currentId: id, recent: [id, ...(lib.recent ?? []).filter((x) => x !== id)].slice(0, 50) }
}

/** A song made from pasted chords: its sections, pads and joystick directions. */
export function songFromPasted(p: PastedSong): Song {
  const base = newSong(p.name, p.key, p.meter, p.bpm)
  const pattern = DEFAULT_PATTERN[p.meter]
  const sections = p.sections.map((x) => newSection(x.name, x.chords, { pattern, order: x.order }))
  return { ...base, joyMap: { ...p.joyMap }, sections, sectionId: sections[0].id }
}
