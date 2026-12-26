// Addresses. A gate is a fixed point in space and time, written in seven symbols from an alphabet of twenty-eight: three say where, three
// say when, and the seventh is the sign of the gate that is calling. That one we know, so six have to be calculated. An eighth, once
// somebody has found out how, names another galaxy. Every symbol has a tone of its own, so an address can be read, and it can be heard.
import type { World } from './types.ts';

/** How many symbols there are. */
export const ALPHABET = 28;
/** The sign of our own gate, and of the first gate in the Coda. No place has these in its first six. */
export const HOME = 0, FAR_HOME = 14;
/** The sign of the other galaxy. */
export const OTHER_GALAXY = 21;
const mod = (a: number, n: number): number => ((a % n) + n) % n;
/** The symbols that a place can be made of: everything but the three that mean something by themselves. */
const PLAIN = Array.from({ length: ALPHABET }, (_, i) => i).filter(i => i !== HOME && i !== FAR_HOME && i !== OTHER_GALAXY), P = PLAIN.length;

/** Where a system is, in three symbols: two along the map and one for how far above or below it. No two systems share the first two. */
export const whereOf = (w: Pick<World, 'q' | 'r' | 'look'>): number[] => [PLAIN[mod(w.q + 12, P)], PLAIN[mod(w.r * 3 + 7, P)], PLAIN[mod(w.look * 7 + w.q - w.r, P)]];
/** When it is, in three symbols: how long its light has been on the way, how far it has drifted since, and how its clocks run. */
export const whenOf = (w: Pick<World, 'q' | 'r' | 'look'>): number[] => [PLAIN[mod(w.look * 11 + w.q * 5, P)], PLAIN[mod(w.look * 17 + w.r * 3 + 5, P)], PLAIN[mod(Math.floor(w.look / P) + w.q * w.r, P)]];
/** The six that have to be found. */
export const sixOf = (w: Pick<World, 'q' | 'r' | 'look'>): number[] => [...whereOf(w), ...whenOf(w)];
/** The sign of the gate that calls. Ours is the plain arch, the deepest bell of all. */
export const signOf = (w: Pick<World, 'i' | 'look' | 'coda'>, codaGate: number): number => (w.i === 0 ? HOME : w.i === codaGate ? FAR_HOME : PLAIN[mod(w.look * 3 + w.i, P)]);
export interface Call { /** Six symbols of the destination. */ six: number[]; /** The other galaxy, when the call goes there. */ galaxy?: number; /** The gate that calls. */ from: number }
type Gate = Pick<World, 'i' | 'q' | 'r' | 'look' | 'coda'>;
/** What has to be sent to open one gate from another. */
export const callOf = (to: Gate, from: Gate, codaGate: number): Call => ({ six: sixOf(to), ...(!!to.coda !== !!from.coda ? { galaxy: OTHER_GALAXY } : {}), from: signOf(from, codaGate) });
/** Everything in the order in which it is sent. */
export const written = (c: Call): number[] => [...c.six, ...(c.galaxy === undefined ? [] : [c.galaxy]), c.from];

// ---- what they sound like ------------------------------------------------------------------------------------------------
const STEPS = [0, 2, 4, 7, 9];
/** Every symbol has a bell of its own: from the deepest, which is ours, up to one as small as a cup. As a MIDI note number. */
export const toneOf = (sign: number): number => 41 + 12 * Math.floor(sign / 5) + STEPS[sign % 5];
/** When each stroke of a call falls, in seconds: somebody walking round an arch with a mallet. Every address starts at another place in it. */
export function rhythm(signs: number[]): number[] { const lilt = [0.33, 0.25, 0.31, 0.27], turn = signs[0] ?? 0; let t = 0; return signs.map((_, i) => { const at = t; t += lilt[(i + turn) % 4] + (i === signs.length - 2 ? 0.12 : 0); return at; }); }
export function opening(signs: number[], calm = false): { lit: number[]; open: number } { const lit = calm ? signs.map(() => 0) : rhythm(signs); return { lit, open: lit.at(-1) ?? 0 }; }

// ---- what is behind the numbers ------------------------------------------------------------------------------------------
/** Why it takes a computer: we see a star as it was, and it has not stood still since. */
export interface Drift { /** How old the light is that we see, in years. */ years: number; /** Its own speed, in kilometres a second. */ speed: number; /** How far it has come since that light left, in kilometres. */ gone: number; /** How far its clocks run ahead of ours or behind, in seconds a day. */ clocks: number }
export function driftOf(w: Pick<World, 'look' | 'coda'>, lightYears: number): Drift {
  const speed = (w.coda ? 180 : 14) + (w.look % 41), years = lightYears, c = 299_792.458;
  return { years, speed, gone: years * 31_557_600 * speed, clocks: (86_400 * (speed / c) ** 2) / 2 };
}
