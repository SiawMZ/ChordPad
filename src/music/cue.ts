// Next-chord reminder: a section's chords in the order they're played, and where
// the player is. It follows the player's taps (never a clock), since a singer
// holds some chords longer than others.
import { DIRECTIONS, isMinor, vary, type Chord, type Direction, type JoyMap } from './theory'

export const ARROWS: Record<Direction, string> = {
  up: '↑', 'up-right': '↗', right: '→', 'down-right': '↘', down: '↓', 'down-left': '↙', left: '←', 'up-left': '↖',
}

export const sameChord = (a: Chord, b: Chord) =>
  a.root === b.root && a.quality === b.quality && (a.bass ?? a.root) === (b.bass ?? b.root)

/** Where a chord is played: which pad, and which joystick direction (null = none). */
export type Target = { slot: number; dir: Direction | null; exact: boolean }

export function targetFor(c: Chord, pads: Chord[], map: JoyMap): Target | null {
  const plain = pads.findIndex((p) => sameChord(p, c))
  if (plain >= 0) return { slot: plain, dir: null, exact: true }
  for (let slot = 0; slot < pads.length; slot++) {
    const dir = DIRECTIONS.find((d) => sameChord(vary(pads[slot], d, map), c))
    if (dir) return { slot, dir, exact: true }
  }
  // No exact way: the pad with the same root (and major/minor) is the closest.
  const near = pads.findIndex((p) => p.root === c.root && isMinor(p.quality) === isMinor(c.quality))
  if (near >= 0) return { slot: near, dir: null, exact: false }
  const root = pads.findIndex((p) => p.root === c.root)
  return root >= 0 ? { slot: root, dir: null, exact: false } : null
}

/** Drop repeats in a row: a chord held for two bars is still one tap. */
export function collapseRepeats(chords: Chord[]): Chord[] {
  return chords.filter((c, i) => i === 0 || !sameChord(c, chords[i - 1]))
}

/** Where the player is: `next` is the step to play next, `now` the step just played (null before the first tap). */
export type Cue = { next: number; now: number | null }

const LOOK_AHEAD = 3 // how many chords a player can skip and still be followed

/**
 * Move the cue after a tap. Playing the expected chord moves one step (the pad alone
 * counts, even without the joystick). Playing a chord a little further on catches up.
 * Anything else, such as tapping the current chord again, keeps the place.
 * At the end of the section it starts again from the top.
 */
export function advance(order: Chord[], pads: Chord[], map: JoyMap, cue: Cue, slot: number, played: Chord): Cue {
  const n = order.length
  if (!n) return cue
  const at = (k: number) => (cue.next + k) % n
  const step = (j: number): Cue => ({ next: (j + 1) % n, now: j })
  const expected = order[at(0)]
  if (sameChord(expected, played) || targetFor(expected, pads, map)?.slot === slot) return step(at(0))
  if (cue.now !== null && sameChord(order[cue.now], played)) return cue // the same chord again
  for (let k = 1; k <= Math.min(LOOK_AHEAD, n - 1); k++) {
    if (sameChord(order[at(k)], played)) return step(at(k))
  }
  return cue
}
