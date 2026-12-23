// Song presets: export a song as a file or a share link, and import one back.
// Imported data comes from outside, so every field is checked and rebuilt here.
import { METERS } from '../audio/patterns'
import { DIRECTIONS, QUALITIES, VARIATIONS, type Chord, type JoyMap, type Quality } from '../music/theory'
import { newId, upgrade, type Song } from './songs'
import { parseChordList } from '../music/chordText'

const FORMAT = 'chordpad-song'
const VERSION = 1
const PATTERNS = ['p158', 'p15810', 'flow', 'alberti', 'updown', 'octave', 'sweep', 'bassChord', 'half', 'pulse', 'pop']
const SOUNDS = ['piano', 'layer', 'pad']
const PAD_TONES = ['warm', 'air', 'soft']

type Raw = Record<string, unknown>
const isObj = (x: unknown): x is Raw => typeof x === 'object' && x !== null && !Array.isArray(x)
const int = (x: unknown, lo: number, hi: number, d: number) => (Number.isInteger(x) && (x as number) >= lo && (x as number) <= hi ? (x as number) : d)
const num = (x: unknown, lo: number, hi: number, d: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d)
const pick = <T extends string>(x: unknown, allowed: readonly string[], d: T) => (typeof x === 'string' && allowed.includes(x) ? (x as T) : d)
const text = (x: unknown, d: string, max = 60) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, max) : d)

function chord(x: unknown): Chord | null {
  if (!isObj(x)) return null
  const root = int(x.root, 0, 11, -1)
  if (root < 0 || typeof x.quality !== 'string' || !(x.quality in QUALITIES)) return null
  const c: Chord = { root, quality: x.quality as Quality }
  if (x.bass !== undefined) { const b = int(x.bass, 0, 11, -1); if (b >= 0) c.bass = b }
  return c
}

/** Turn file or link contents into a clean, complete song. Throws a readable error if it is not one. */
export function parsePreset(textIn: string): Song {
  let data: unknown
  try { data = JSON.parse(textIn) } catch { throw new Error("This isn't a Chord Pad song file.") }
  if (!isObj(data) || data.format !== FORMAT || !isObj(data.song)) throw new Error("This isn't a Chord Pad song file.")
  if (int(data.version, 1, 999, 0) > VERSION) throw new Error('This song was made by a newer Chord Pad. Update the app first.')
  const s = data.song
  const sectionsIn = Array.isArray(s.sections) ? s.sections.slice(0, 12) : []
  const sections = sectionsIn.filter(isObj).map((x) => {
    const chords = (Array.isArray(x.chords) ? x.chords : []).map(chord).filter((c): c is Chord => c !== null).slice(0, 8)
    return {
      id: newId(),
      name: text(x.name, 'Section', 20),
      chords,
      style: (x.style === 'manual' ? 'manual' : pick(x.style, ['block', 'arpeggio'], 'block')) as 'block',
      pattern: pick(x.pattern, PATTERNS, 'flow'),
      sound: pick(x.sound, SOUNDS, 'piano'),
      showKeys: x.showKeys === true,
      timing: pick(x.timing, ['free', 'beat', 'bar', 'push'], 'free'),
      fill: pick(x.fill, ['off', 'auto', 'walk', 'run'], 'off'),
      bassLine: pick(x.bassLine, ['root', 'walk'], 'root'),
      lyrics: typeof x.lyrics === 'string' && x.lyrics.trim() ? x.lyrics.slice(0, 6000) : undefined,
      melody: typeof x.melody === 'string' && x.melody.trim() ? x.melody.slice(0, 2000) : undefined,
      order: (Array.isArray(x.order) ? x.order : []).slice(0, 400).map(chord).filter((c): c is Chord => c !== null),
    }
  }).filter((x) => x.chords.length > 0)
  if (!sections.length) throw new Error('This song file has no chords.')
  const joyIn = isObj(s.joyMap) ? s.joyMap : {}
  const joyMap = Object.fromEntries(DIRECTIONS.map((d) => [d, pick(joyIn[d], VARIATIONS.map((v) => v.id), 'none')])) as JoyMap
  const key = isObj(s.key) ? s.key : {}
  const mix = isObj(s.mix) ? s.mix : {}
  const clean = {
    name: text(s.name, 'Imported song'),
    key: { tonic: int(key.tonic, 0, 11, 0), mode: pick(key.mode, ['major', 'minor'], 'major') },
    meter: pick(s.meter, METERS, '4/4'),
    bpm: int(s.bpm, 40, 200, 80),
    attack: pick(s.attack, ['soft', 'quick'], 'quick'),
    padTone: pick(s.padTone, PAD_TONES, 'soft'),
    keyStrip: pick(s.keyStrip, ['chord', 'scale'], 'chord'),
    octave: int(s.octave, -2, 2, 0),
    smooth: s.smooth !== false,
    joyMap,
    mix: { piano: num(mix.piano, 0, 1, 0.7), pad: num(mix.pad, 0, 1, 0.7), reverb: num(mix.reverb, 0, 1, 0.5) },
    sections,
    sectionId: sections[0].id,
  }
  // upgrade() fills anything missing and turns old "manual" sections into Block + Keys.
  return { ...upgrade(clean as unknown as Raw), id: newId() }
}

function toJson(song: Song) {
  const { id: _id, sectionId: _sid, ...rest } = song
  return JSON.stringify({ format: FORMAT, version: VERSION, song: { ...rest, sections: song.sections.map(({ id: _x, ...sec }) => sec) } }, null, 1)
}

const fileName = (song: Song) => `${song.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'song'}.chordpad.json`

/** On a phone: share the file (WhatsApp, Drive…). On a computer: download it. */
export async function exportSongFile(song: Song) {
  const file = new File([toJson(song)], fileName(song), { type: 'application/json' })
  const phone = matchMedia('(pointer: coarse)').matches
  if (phone && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: song.name })
    return 'shared'
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  return 'downloaded'
}

// ---- Share links: the song packed into the link itself (#song=…) ----

async function squeeze(textIn: string) {
  const stream = new Blob([textIn]).stream().pipeThrough(new CompressionStream('deflate-raw'))
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  let bin = ''
  bytes.forEach((b) => { bin += String.fromCharCode(b) })
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function unsqueeze(code: string) {
  const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'))
  const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0))
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Response(stream).text()
}

export async function songLink(song: Song) {
  return `${location.origin}${location.pathname}#song=${await squeeze(toJson(song))}`
}

/** A song in the page's link (#song=…), if there is one. The link is taken out of the
 * address bar at once, so it is only offered once. */
export async function songFromLink(): Promise<Song | null> {
  const m = location.hash.match(/^#song=([A-Za-z0-9_-]+)$/)
  if (!location.hash.startsWith('#song=')) return null
  clearSongLink()
  if (!m) throw new Error('This song link is broken or incomplete.')
  try { return parsePreset(await unsqueeze(m[1])) } catch { throw new Error("This song link is broken or incomplete.") }
}

export function clearSongLink() {
  history.replaceState(null, '', location.pathname + location.search)
}

// ---- Built-in example ----

const C = (root: number, quality: Quality = 'maj'): Chord => ({ root, quality })
const PAD = { D: C(2), A: C(9), Bm: C(11, 'm'), G: C(7), Em: C(4, 'm'), Fsm: C(6, 'm') }
const JOY_WORSHIP = { up: 'seventh', 'up-right': 'maj7', right: 'add9', 'down-right': 'bass5', down: 'sus4', 'down-left': 'bass3', left: 'flip', 'up-left': 'dom7' }
const IN_D = { tonic: 2, mode: 'major' as const }
const sec = (name: string, chords: Chord[], style: string, pattern: string, sound: string, order = '') =>
  ({ name, chords, style, pattern, sound, showKeys: false, order: parseChordList(order, IN_D).chords })
// Chord orders from the user's chord charts.
const ZANMEI_TAG = 'G A7 F#m B7 Em A7 D'
const ZANMEI_VERSE = 'D A/C# Bm D/A G D/F# Em A7 D A/C# Bm D/A G A7 D'
const ZANMEI_CHORUS = 'D F#m G D G A7 F#m B7 Em A7 D'
const BALENGMO_VERSE = 'D Em A A7 D D7 D D7 G D Em A7 D A7'
const BALENGMO_CHORUS = 'D D7 G G7 Em A7 D D7 D D7 G G7 D A7 D'

/** 赞美之泉 as set up in the demo: 5 sections, and joystick directions for A/C#, D/A, D/F#, A7 and B7. */
export const EXAMPLE_ZANMEI = JSON.stringify({
  format: FORMAT, version: VERSION,
  song: {
    name: '赞美之泉', key: { tonic: 2, mode: 'major' }, meter: '4/4', bpm: 72, attack: 'soft', padTone: 'soft', octave: 0, smooth: true,
    joyMap: JOY_WORSHIP,
    mix: { piano: 0.7, pad: 0.7, reverb: 0.5 },
    sections: [
      sec('Intro', [PAD.G, PAD.A, PAD.Fsm, PAD.Bm, PAD.Em, PAD.D], 'arpeggio', 'p15810', 'layer', ZANMEI_TAG),
      sec('Verse', [PAD.D, PAD.A, PAD.Bm, PAD.G, PAD.Em], 'arpeggio', 'flow', 'piano', ZANMEI_VERSE),
      sec('Chorus', [PAD.D, PAD.Fsm, PAD.G, PAD.A, PAD.Bm, PAD.Em], 'arpeggio', 'flow', 'layer', ZANMEI_CHORUS),
      sec('Chorus+', [PAD.D, PAD.Fsm, PAD.G, PAD.A, PAD.Bm, PAD.Em], 'arpeggio', 'pulse', 'layer', ZANMEI_CHORUS),
      sec('End', [PAD.G, PAD.A, PAD.Fsm, PAD.Bm, PAD.Em, PAD.D], 'block', 'flow', 'layer', ZANMEI_TAG),
    ],
  },
})

/** 把冷漠变成爱 (D, 4/4, 130): four pads D, Em, G, A; push the joystick up for D7, G7 and A7. */
export const EXAMPLE_BALENGMO = JSON.stringify({
  format: FORMAT, version: VERSION,
  song: {
    name: '把冷漠变成爱', key: { tonic: 2, mode: 'major' }, meter: '4/4', bpm: 130, attack: 'soft', padTone: 'soft', octave: 0, smooth: true,
    joyMap: JOY_WORSHIP,
    mix: { piano: 0.7, pad: 0.7, reverb: 0.5 },
    sections: [
      sec('Intro', [PAD.D, PAD.Em, PAD.G, PAD.A], 'arpeggio', 'p15810', 'layer', 'D A7 D A7'),
      sec('Verse', [PAD.D, PAD.Em, PAD.G, PAD.A], 'arpeggio', 'flow', 'piano', BALENGMO_VERSE),
      sec('Chorus', [PAD.D, PAD.Em, PAD.G, PAD.A], 'arpeggio', 'pop', 'layer', BALENGMO_CHORUS),
      sec('Chorus+', [PAD.D, PAD.Em, PAD.G, PAD.A], 'arpeggio', 'pulse', 'layer', BALENGMO_CHORUS),
      sec('End', [PAD.D, PAD.Em, PAD.G, PAD.A], 'block', 'flow', 'layer', 'D A7 D'),
    ],
  },
})

export const EXAMPLES = [
  { label: '赞美之泉', json: EXAMPLE_ZANMEI },
  { label: '把冷漠变成爱', json: EXAMPLE_BALENGMO },
]
