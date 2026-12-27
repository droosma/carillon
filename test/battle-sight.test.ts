import { describe, expect, it } from 'vitest';
import { HEXES, hexAt } from '../src/core/battle/field.ts';
import { cover, coveredBy, sees } from '../src/core/battle/sight.ts';
import type { Field } from '../src/core/types.ts';

type At = [q: number, r: number];
const hex = ([q, r]: At) => hexAt(q, r);
const field = (low: At[] = [], tall: At[] = []): Field => {
  const kind: Field['kind'] = HEXES.map(() => 0);
  for (const h of low) kind[hex(h)] = 1;
  for (const h of tall) kind[hex(h)] = 2;
  return { kind, blade: -1 };
};
const all = HEXES.map((_, i) => i);
const mid = hex([0, 0]), east = hex([3, 0]);

describe('who sees whom', () => {
  it('sees over open ground', () => {
    expect(sees(field(), mid, east)).toBe(true);
    expect(sees(field(), hex([-5, 0]), hex([5, 0]))).toBe(true);
    expect(sees(field(), mid, mid)).toBe(true);
  });

  it('is blocked by a tall one on the line, not by a low one', () => {
    expect(sees(field([], [[1, 0]]), mid, east)).toBe(false);
    expect(sees(field([], [[2, 0]]), mid, east)).toBe(false);
    expect(sees(field([[1, 0], [2, 0]]), mid, east)).toBe(true);
  });

  it('does not count the ends', () => {
    expect(sees(field([], [[0, 0], [3, 0]]), mid, east)).toBe(true);
  });

  it('needs both hexagons to block a line along their edge', () => {
    const over = hex([1, 1]);
    expect(sees(field([], [[1, 0]]), mid, over)).toBe(true);
    expect(sees(field([], [[0, 1]]), mid, over)).toBe(true);
    expect(sees(field([], [[1, 0], [0, 1]]), mid, over)).toBe(false);
  });

  it('is the same both ways on 50 fields', () => {
    for (let n = 0; n < 50; n++) {
      const f: Field = { kind: all.map(i => (i * (2 * n + 3) + n) % 7 === 0 ? 2 : (i + n) % 5 === 0 ? 1 : 0), blade: -1 };
      for (const a of all) for (const b of all.slice(a + 1)) expect(sees(f, a, b)).toBe(sees(f, b, a));
    }
  });
});

describe('what covers whom', () => {
  it('is nothing in the open', () => {
    expect(cover(field(), mid, east)).toBe(0);
    expect(coveredBy(field(), mid, east)).toEqual([]);
  });

  it('is 1 from a low one straight between', () => {
    const f = field([[1, 0]]);
    expect(cover(f, mid, east)).toBe(1);
    expect(coveredBy(f, mid, east)).toEqual([hex([1, 0])]);
  });

  it('is nothing from a low one 60 degrees to the side', () => {
    for (const side of [[1, -1], [0, 1]] as At[]) expect(cover(field([side]), mid, east)).toBe(0);
  });

  it('is 2 from a tall one at 30 degrees, and the target is still seen', () => {
    const f = field([], [[1, 0]]), from = hex([2, -1]);
    expect(cover(f, mid, from)).toBe(2);
    expect(sees(f, mid, from)).toBe(true);
  });

  it('takes the highest of low and tall', () => {
    const f = field([[1, -1]], [[1, 0]]), from = hex([2, -1]);
    expect(cover(f, mid, from)).toBe(2);
    expect(coveredBy(f, mid, from)).toEqual([hex([1, 0])]);
  });

  it('names every hexagon that gives it', () => {
    expect(coveredBy(field([[1, -1], [1, 0]]), mid, hex([2, -1])).sort()).toEqual([hex([1, 0]), hex([1, -1])].sort());
  });

  it('is nothing from behind the target', () => {
    expect(cover(field([], [[-1, 0]]), mid, east)).toBe(0);
  });

  it('is not given by the hexagon of the shooter', () => {
    expect(cover(field([[1, 0]]), mid, hex([1, 0]))).toBe(0);
  });

  it('is lost when the shooter walks round', () => {
    const f = field([[1, 0]]);
    expect(cover(f, mid, east)).toBe(1);
    expect(cover(f, mid, hex([0, 3]))).toBe(0);
  });

  it('works at the edge of the field', () => {
    expect(cover(field(), hex([5, 0]), mid)).toBe(0);
  });
});
