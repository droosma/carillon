import { DIRS, ring } from '../hex.ts';
import { roll, shuffle, type HasRng } from '../rng.ts';
import { BAL } from '../../content/balance.ts';
import type { Battle, Field, Fighter } from '../types.ts';

const SIZE = 5;

/** The 91 hexagons, axial, radius 5. The place in this list is the number of a hexagon. */
export const HEXES: readonly (readonly [q: number, r: number])[] = (() => {
  const out: [number, number][] = [];
  for (let r = -SIZE; r <= SIZE; r++) for (let q = -SIZE; q <= SIZE; q++) if (ring(q, r) <= SIZE) out.push([q, r]);
  return out;
})();
const lookup = new Map(HEXES.map(([q, r], i) => [q * 100 + r, i]));
/** -1 outside. */
export const hexAt = (q: number, r: number): number => lookup.get(q * 100 + r) ?? -1;
/** Six, in the order of DIRS, -1 where the field ends. */
export const next = (i: number): number[] => { const [q, r] = HEXES[i]; return DIRS.map(([a, b]) => hexAt(q + a, r + b)); };
/** Distance in hexagons. */
export const steps = (a: number, b: number): number => ring(HEXES[a][0] - HEXES[b][0], HEXES[a][1] - HEXES[b][1]);

const at = (list: [number, number][]): number[] => list.map(([q, r]) => hexAt(q, r));
const GATE_TALL = at([[-1, 0], [0, 0], [1, 0]]), GATE_LOW = at([[-2, 0], [2, 0]]);
export const GATE: readonly number[] = [...GATE_TALL, ...GATE_LOW];
export const WAY_OUT: readonly number[] = at([[0, 1], [-1, 1]]);
export const OUR_START: readonly number[] = at([[-2, 5], [-1, 5], [-3, 5], [-2, 4], [0, 4]]);
const BLADE_PLACES = at([[1, 1], [-2, 1]]);

function scatter(s: HasRng): Field {
  const kind: Field['kind'] = HEXES.map(() => 0);
  for (const i of GATE_TALL) kind[i] = 2;
  for (const i of GATE_LOW) kind[i] = 1;
  const blade = BLADE_PLACES[roll(s, 0, 1)];
  kind[blade] = 1;
  const kept = new Set([...OUR_START, ...WAY_OUT, ...WAY_OUT.flatMap(next), ...next(blade)]);
  const free = () => shuffle(s, HEXES.map((_, i) => i).filter(i => kind[i] === 0 && !kept.has(i)));
  let tall = roll(s, 5, 7);
  for (const i of free()) if (tall > 0 && next(i).every(n => n < 0 || kind[n] !== 2)) { kind[i] = 2; tall--; }
  for (const i of free().slice(0, roll(s, 13, 17))) kind[i] = 1;
  return { kind, blade };
}

export function makeField(seed: number): Field {
  const s = { rng: seed };
  for (;;) {
    const f = scatter(s);
    if (reach(f, WAY_OUT[0], HEXES.length).size === f.kind.filter(k => k === 0).length) return f;
  }
}

/** Where the others begin: open hexagons with r of -2 or less, by the same seed. */
export function theirStart(f: Field, seed: number, n: number): number[] {
  return shuffle({ rng: seed }, HEXES.map((_, i) => i).filter(i => HEXES[i][1] <= -2 && f.kind[i] === 0)).slice(0, n);
}

function walk(f: Field, from: number | readonly number[], most: number, through: (i: number) => boolean): Map<number, { in: number; back: number }> {
  const seen = new Map([from].flat().map(i => [i, { in: 0, back: -1 }]));
  for (const [i, here] of seen) {
    if (here.in >= most) continue;
    for (const n of next(i)) if (n >= 0 && !seen.has(n) && f.kind[n] === 0 && through(n)) seen.set(n, { in: here.in + 1, back: i });
  }
  return seen;
}

/** Every hexagon that can be reached in at most `most` steps, and in how many, from the nearest of `from`. `through` says no to what is in the way. */
export function reach(f: Field, from: number | readonly number[], most: number, through: (i: number) => boolean = () => true): Map<number, number> {
  return new Map([...walk(f, from, most, through)].map(([i, w]) => [i, w.in]));
}

/** The way there, both ends included. Empty when there is none. */
export function path(f: Field, from: number, to: number, through: (i: number) => boolean = () => true): number[] {
  const seen = walk(f, from, HEXES.length, through), out: number[] = [];
  if (!seen.has(to)) return out;
  for (let i = to; i >= 0; i = seen.get(i)!.back) out.push(i);
  return out.reverse();
}

/** Still on the field: standing or down. */
export const onField = (p: Fighter): boolean => !p.out || p.out === 'down';

/** Where this one can go now, and for how many actions: 1 or 2. */
export function movesOf(b: Battle, p: Fighter, stride: number = BAL.battle.move): Map<number, number> {
  const out = new Map<number, number>(); if (p.out || p.actions < 1) return out;
  const others = b.who.filter(q => q !== p && onField(q)), taken = new Set(others.map(q => q.at)), shut = new Set(others.filter(q => q.side !== p.side).map(q => q.at));
  for (const [i, n] of reach(b.field, p.at, stride * p.actions, i => !shut.has(i))) if (n > 0 && !taken.has(i)) out.set(i, Math.ceil(n / stride));
  return out;
}

/** The way this one walks there, round the others. */
export function wayOf(b: Battle, p: Fighter, to: number): number[] {
  const shut = new Set(b.who.filter(q => q.side !== p.side && onField(q)).map(q => q.at));
  return path(b.field, p.at, to, i => !shut.has(i));
}
