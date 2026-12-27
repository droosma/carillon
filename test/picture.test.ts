import { afterEach, describe, expect, it, vi } from 'vitest';
import { frames } from '../src/view/frames.ts';
import { seat, toward } from '../src/view/galaxy.ts';
import { Floor } from '../src/view/life-ground.ts';
import { RISE } from '../src/view/surface.ts';

/** A floor like that of a planet with things standing about, the same one as in tools/checks/floor.mjs. */
function floor(seed: number): { f: Floor; r: () => number } {
  let q = seed * 7919 + 1;
  const f = new Floor(5, 0.05, -9), r = () => (q = (q * 48271) % 2147483647) / 2147483647, a = r() * 9, b = r() * 9, tall = r() < 0.4 ? 0 : r() * 0.05;
  for (let i = 0; i < f.high.length; i++) {
    const x = f.x(i), z = f.z(i);
    f.high[i] = tall * (Math.sin(x * 1.7 + a) + Math.cos(z * 2.1 + b));
    if (Math.hypot(x, z) > 4.3) f.shut[i] = 1;
  }
  for (let i = 0; i < 25; i++) f.block((r() - 0.5) * 7, (r() - 0.5) * 7, 0.03 + r() * 0.12);
  f.settle();
  return { f, r };
}

describe('the path-finder', () => {
  it('ends, also on the floors where it used to run away', () => {
    const { f, r } = floor(4), inner = f as unknown as { push: (q: number, v: number) => void }, push = inner.push.bind(f);
    let n = 0;
    inner.push = (q, v) => { if (++n > 100_000) throw new Error('ran away'); push(q, v); };
    for (let k = 0; k < 12; k++) {
      n = 0;
      const from = [(r() - 0.5) * 6, (r() - 0.5) * 6], to = [(r() - 0.5) * 6, (r() - 0.5) * 6];
      expect(f.way(from[0], from[1], to[0], to[1], 0.055, 0.42, 0.25), `route ${k}`).not.toBeNull();
    }
  });
});

describe('the picture', () => {
  afterEach(() => { vi.restoreAllMocks(); });
  it('goes on after a frame that went wrong, and says so once', () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {}), drawn: number[] = [];
    let again: ((t: number) => void) | null = null, n = 0;
    frames(dt => { if (++n === 2 || n === 3) throw new RangeError('Invalid array length'); drawn.push(dt); }, f => { again = f; }, 0);
    for (const t of [50, 100, 150, 200, 5000]) { const now = again!; again = null; now(t); expect(again).not.toBeNull(); }
    expect(drawn).toEqual([0.05, 0.05, 0.1]);
    expect(said).toHaveBeenCalledTimes(1);
  });
});

describe('a gate on the star map', () => {
  it('ends round its water, whether it is selected, pointed at or neither', () => {
    for (const mood of [0, 0.6, 1]) expect(seat(0.05, mood) + RISE * mood, `mood ${mood}`).toBeCloseTo(0.05, 6);
  });
  it('opens and goes dark again in about a quarter of a second', () => {
    expect(toward(0, true, 1)).toBeGreaterThan(0.99);
    expect(toward(1, false, 1)).toBeLessThan(0.01);
  });
  it('gets as far in ten short frames as in one long one', () => {
    let now = 0;
    for (let k = 0; k < 10; k++) now = toward(now, true, 0.05);
    expect(Math.abs(now - toward(0, true, 0.5))).toBeLessThan(0.02);
  });
});
