import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/game.ts';
import { lightYears } from '../src/core/map.ts';
import { ALPHABET, callOf, driftOf, FAR_HOME, HOME, OTHER_GALAXY, opening, rhythm, signOf, sixOf, toneOf, written } from '../src/core/symbols.ts';
import { SIGNS } from '../src/view/signs.ts';
import type { GameState } from '../src/core/types.ts';

const far = (s: GameState): number => s.worlds.find(w => w.coda)!.i;

describe('addresses', () => {
  it('are six symbols and the sign of the gate that calls', () => { const s = newGame(3); for (const w of s.worlds.filter(k => k.kind === 'world' && !k.coda)) { const c = written(callOf(w, s.worlds[0], far(s))); expect(c).toHaveLength(7); expect(c[6]).toBe(HOME); for (const n of c) { expect(Number.isInteger(n)).toBe(true); expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThan(ALPHABET); } } });
  it('are different for every place, in every game', () => { for (let seed = 1; seed <= 40; seed++) { const s = newGame(seed), all = s.worlds.filter(w => w.kind !== 'void').map(w => sixOf(w).join()); expect(new Set(all).size).toBe(all.length); } });
  it('never hide a sign that means something by itself among the first six', () => { for (const w of newGame(8).worlds) for (const n of sixOf(w)) expect([HOME, FAR_HOME, OTHER_GALAXY]).not.toContain(n); });
  it('take an eighth to reach the Coda, and end with another sign once we call from there', () => { const s = newGame(5), coda = s.worlds.filter(w => w.coda), over = written(callOf(coda[0], s.worlds[0], far(s))), inside = written(callOf(coda[1], coda[0], far(s))), back = written(callOf(s.worlds[0], coda[0], far(s))); expect(over).toHaveLength(8); expect(over[6]).toBe(OTHER_GALAXY); expect(over[7]).toBe(HOME); expect(inside).toHaveLength(7); expect(inside[6]).toBe(FAR_HOME); expect(back).toHaveLength(8); expect(back[7]).toBe(FAR_HOME); });
  it('end with the sign of whichever gate is calling, and only Earth has the plain arch', () => { const s = newGame(9), real = s.worlds.filter(w => w.kind !== 'void'); for (const w of real) expect(signOf(w, far(s)) === HOME).toBe(w.i === 0); const [a, b] = real.filter(w => w.i && !w.coda); expect(written(callOf(a, b, far(s)))[6]).toBe(signOf(b, far(s))); });
  it('are the same every time they are worked out', () => { const a = newGame(11), b = newGame(11); expect(a.worlds.map(w => sixOf(w))).toEqual(b.worlds.map(w => sixOf(w))); });
});
describe('what is behind them', () => { it('is real: a star forty-five light-years away has moved billions of kilometres since the light left it', () => { const s = newGame(6), w = s.worlds[s.flags.first_world], d = driftOf(w, lightYears(w)); expect(d.years).toBe(lightYears(w)); expect(d.speed).toBeGreaterThan(10); expect(d.gone).toBeGreaterThan(1e9); expect(d.gone).toBeLessThan(1e12); expect(d.clocks).toBeGreaterThan(0); expect(d.clocks).toBeLessThan(0.01); }); });

describe('the alphabet', () => {
  it('has a drawing and a bell for every symbol, all different', () => { expect(SIGNS).toHaveLength(ALPHABET); expect(new Set(SIGNS).size).toBe(ALPHABET); for (const d of SIGNS) expect(d).not.toMatch(/NaN|undefined/); const tones = Array.from({ length: ALPHABET }, (_, n) => toneOf(n)); expect(new Set(tones).size).toBe(ALPHABET); expect(Math.min(...tones)).toBe(toneOf(HOME)); });
  it('is struck in time, the last one after a breath', () => { const t = rhythm([4, 9, 2, 6, 11, 20, 0]); expect(t[0]).toBe(0); for (let i = 1; i < t.length; i++) expect(t[i] - t[i - 1]).toBeGreaterThan(0.2); expect(t[6]).toBeLessThan(2.1); });
});

describe('a gate being opened', () => {
  const seven = [4, 9, 2, 6, 11, 20, 0];
  it('lights a blade with each bell of seven, and opens at the last', () => { const { lit, open } = opening(seven); expect(lit).toHaveLength(7); expect(lit[0]).toBe(0); for (let i = 1; i < lit.length; i++) expect(lit[i]).toBeGreaterThan(lit[i - 1]); expect(open).toBe(lit[6]); });
  it('has eight times for the eight symbols of the Coda', () => { const s = newGame(5), signs = written(callOf(s.worlds.find(w => w.coda)!, s.worlds[0], far(s))); expect(signs).toHaveLength(8); expect(opening(signs).lit).toHaveLength(8); });
  it('does everything at once when calm', () => { expect(opening(seven, true)).toEqual({ lit: [0, 0, 0, 0, 0, 0, 0], open: 0 }); });
  it('takes the same time for the same address', () => { expect(opening([...seven])).toEqual(opening(seven)); });
});
