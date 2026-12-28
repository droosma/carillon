import { describe, expect, it } from 'vitest';
import { GATE, HEXES, hexAt, makeField, next, OUR_START, path, reach, steps, theirStart, WAY_OUT } from '../src/core/battle/field.ts';
import { DIRS } from '../src/core/hex.ts';

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);
const FIELDS = SEEDS.map(seed => ({ seed, f: makeField(seed) }));
const all = HEXES.map((_, i) => i);
const at = (...list: [number, number][]) => list.map(([q, r]) => hexAt(q, r));
const tallGate = at([-1, 0], [0, 0], [1, 0]), lowGate = at([-2, 0], [2, 0]), bladePlaces = at([1, 1], [-2, 1]);

describe('the hexagons of a battle', () => {
  it('are 91, each once', () => {
    expect(HEXES.length).toBe(91);
    expect(new Set(HEXES.map(String)).size).toBe(91);
    HEXES.forEach(([q, r], i) => expect(hexAt(q, r)).toBe(i));
    expect(hexAt(6, 0)).toBe(-1);
    expect(hexAt(3, 3)).toBe(-1);
  });

  it('count steps from corner to corner', () => {
    for (const [q, r] of DIRS) expect(steps(hexAt(5 * q, 5 * r), hexAt(-5 * q, -5 * r))).toBe(10);
  });

  it('have six neighbours in the order of DIRS, -1 past the edge', () => {
    expect(next(hexAt(0, 0))).toEqual(at(...DIRS));
    expect(next(hexAt(5, 0))).toEqual(at([6, 0], [6, -1], [5, -1], [4, 0], [4, 1], [5, 1]));
    expect(next(hexAt(5, 0)).filter(n => n === -1).length).toBe(3);
  });

  it('name the gate, the way out and where our people begin', () => {
    expect(GATE).toEqual([...tallGate, ...lowGate]);
    expect(WAY_OUT).toEqual(at([0, 1], [-1, 1]));
    expect(OUR_START).toEqual(at([-2, 5], [-1, 5], [-3, 5], [-2, 4], [0, 4]));
  });
});

describe('the field of a battle', () => {
  it('is the same for the same seed, and nearly always another for another', () => {
    for (const { seed, f } of FIELDS) expect(makeField(seed)).toEqual(f);
    expect(new Set(FIELDS.map(({ f }) => JSON.stringify(f))).size).toBeGreaterThan(190);
  });

  it('has the gate, an open way out and the blade on one of its places', () => {
    for (const { f } of FIELDS) {
      expect(f.kind.length).toBe(91);
      for (const i of tallGate) expect(f.kind[i]).toBe(2);
      for (const i of lowGate) expect(f.kind[i]).toBe(1);
      for (const i of WAY_OUT) expect(f.kind[i]).toBe(0);
      expect(bladePlaces).toContain(f.blade);
      expect(f.kind[f.blade]).toBe(1);
    }
    expect(new Set(FIELDS.map(({ f }) => f.blade)).size).toBe(2);
  });

  it('scatters 5 to 7 tall and 13 to 17 low ones, clear of what must stay clear', () => {
    for (const { f } of FIELDS) {
      const more = all.filter(i => f.kind[i] !== 0 && !GATE.includes(i) && i !== f.blade);
      const tall = more.filter(i => f.kind[i] === 2);
      expect(tall.length).toBeGreaterThanOrEqual(5);
      expect(tall.length).toBeLessThanOrEqual(7);
      expect(more.length - tall.length).toBeGreaterThanOrEqual(13);
      expect(more.length - tall.length).toBeLessThanOrEqual(17);
      for (const i of tall) for (const n of next(i)) if (n >= 0) expect(f.kind[n]).not.toBe(2);
      const kept = [...WAY_OUT, ...WAY_OUT.flatMap(next), ...next(f.blade), ...OUR_START];
      for (const i of more) expect(kept).not.toContain(i);
    }
  });

  it('lets every open hexagon be reached from the way out', () => {
    for (const { f } of FIELDS) {
      const open = all.filter(i => f.kind[i] === 0);
      expect([...reach(f, WAY_OUT[0], 91).keys()].sort((a, b) => a - b)).toEqual(open);
    }
  });

  it('begins the others on n different open hexagons behind the gate', () => {
    for (const { seed, f } of FIELDS) {
      const theirs = theirStart(f, seed, 6);
      expect(new Set(theirs).size).toBe(6);
      for (const i of theirs) { expect(f.kind[i]).toBe(0); expect(HEXES[i][1]).toBeLessThanOrEqual(-2); }
      expect(theirStart(f, seed, 6)).toEqual(theirs);
    }
  });
});

describe('the way over a field', () => {
  it('counts from the nearest of several hexagons', () => {
    const { f } = FIELDS[0], a = WAY_OUT[0], z = OUR_START[0], one = reach(f, a, 91), two = reach(f, z, 91), both = reach(f, [a, z], 91);
    for (const [i, n] of both) expect(n).toBe(Math.min(one.get(i)!, two.get(i)!));
    expect(both.size).toBe(one.size);
  });

  it('is as long as reach says, goes over neighbours and never over cover', () => {
    for (const { f } of FIELDS) {
      const from = WAY_OUT[0];
      for (const [to, n] of reach(f, from, 91)) {
        const way = path(f, from, to);
        expect(way.length).toBe(n + 1);
        expect(way[0]).toBe(from);
        expect(way.at(-1)).toBe(to);
        way.slice(1).forEach((i, k) => { expect(next(way[k])).toContain(i); expect(f.kind[i]).toBe(0); });
      }
    }
  });

  it('stops at the number of steps', () => {
    const { f } = FIELDS[0], far = reach(f, WAY_OUT[0], 91), near = reach(f, WAY_OUT[0], 4);
    expect(near).toEqual(new Map([...far].filter(([, n]) => n <= 4)));
    expect(reach(f, WAY_OUT[0], 0)).toEqual(new Map([[WAY_OUT[0], 0]]));
  });

  it('is empty to cover, and goes round what is in the way', () => {
    const { f } = FIELDS[0], [from, over] = WAY_OUT;
    expect(path(f, from, f.blade)).toEqual([]);
    expect(path(f, from, from)).toEqual([from]);
    expect(path(f, from, over, i => i !== over)).toEqual([]);
    expect(reach(f, from, 91, i => i !== over).has(over)).toBe(false);
    expect(reach(f, from, 91, () => false)).toEqual(new Map([[from, 0]]));
  });
});
