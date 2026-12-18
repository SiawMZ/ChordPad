// Saved songs and setlist, kept in this browser's localStorage.
import { diatonicChords, transposeChord, type Chord, type SongKey } from '../music/theory'
import type { Attack, Pattern, PlayStyle, SoundName } from '../audio/engine'

export type Song = {
  id: string
  name: string
  key: SongKey
  chords: Chord[] // up to 8 slots
  sound: SoundName
  style: PlayStyle
  pattern: Pattern // arpeggio pattern
  attack: Attack
  bpm: number
  octave: number // −2…+2
  smooth: boolean // voice leading on/off
}

export type Library = { songs: Song[]; currentId: string }

export const MAX_SLOTS = 8
const STORAGE_KEY = 'chordpad.library.v1'

const newId = () => Math.random().toString(36).slice(2, 10)

export function newSong(name: string, key: SongKey = { tonic: 7, mode: 'major' }): Song {
  return {
    id: newId(), name, key, chords: diatonicChords(key),
    sound: 'piano', style: 'block', pattern: 'flow', attack: 'quick', bpm: 80, octave: 0, smooth: true,
  }
}

export function loadLibrary(): Library {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const lib = JSON.parse(raw) as Library
      // Songs saved before a setting existed get its default.
      if (lib.songs?.length) return { ...lib, songs: lib.songs.map((s) => ({ ...newSong(s.name), ...s })) }
    }
  } catch { /* fall through to a fresh library */ }
  const first = newSong('My first song')
  return { songs: [first], currentId: first.id }
}

export function saveLibrary(lib: Library) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(lib))
}

export function transposeSong(s: Song, semis: number): Song {
  return {
    ...s,
    key: { ...s.key, tonic: (((s.key.tonic + semis) % 12) + 12) % 12 },
    chords: s.chords.map((c) => transposeChord(c, semis)),
  }
}

export function duplicateSong(s: Song): Song {
  return { ...s, id: newId(), name: `${s.name} (copy)` }
}
