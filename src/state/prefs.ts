// App-wide preferences (not per song), kept in this browser.
export type JoySize = 'S' | 'M' | 'L'
export type Prefs = { joySize: JoySize; joySide: 'left' | 'right'; midiOutId: string | null; phoneSound: boolean; midiNoteMode: 'tap' | 'hold'; fullscreen: boolean; click: boolean; heavy: boolean }

const KEY = 'chordpad.prefs.v1'
export const JOY_PX: Record<JoySize, number> = { S: 130, M: 180, L: 240 }

const DEFAULTS: Prefs = { joySize: 'M', joySide: 'right', midiOutId: null, phoneSound: true, midiNoteMode: 'tap', fullscreen: true, click: false, heavy: true }

export function loadPrefs(): Prefs {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } }
  catch { return { ...DEFAULTS } }
}
export function savePrefs(p: Prefs) { localStorage.setItem(KEY, JSON.stringify(p)) }
