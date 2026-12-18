// App-wide preferences (not per song), kept in this browser.
export type JoySize = 'S' | 'M' | 'L'
export type Prefs = { joySize: JoySize; joySide: 'left' | 'right' }

const KEY = 'chordpad.prefs.v1'
export const JOY_PX: Record<JoySize, number> = { S: 130, M: 180, L: 240 }

export function loadPrefs(): Prefs {
  try { return { joySize: 'M', joySide: 'right', ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } }
  catch { return { joySize: 'M', joySide: 'right' } }
}
export function savePrefs(p: Prefs) { localStorage.setItem(KEY, JSON.stringify(p)) }
