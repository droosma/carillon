// What a player waves away is kept under the number of the advice, so two pieces of advice cannot share one.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { advise, HUSHABLE } from '../src/core/adviser.ts';
import { newGame } from '../src/core/game.ts';

/** Numbers that are said from more than one place on purpose: other words for the same thing. */
const SHARED: Record<number, { places: number; why: string }> = {
  13: { places: 2, why: 'an ending: ready, or what it still needs' },
};

describe('the numbers of the advice', () => {
  const source = readFileSync(new URL('../src/core/adviser.ts', import.meta.url), 'utf8');
  const said = [...source.matchAll(/\bsay\((\d+),/g)].map(m => Number(m[1]));

  it('each belong to one piece of advice', () => {
    expect(said.length).toBeGreaterThan(20);
    for (const n of new Set(said)) expect(said.filter(k => k === n).length, `rule ${n}`).toBe(SHARED[n]?.places ?? 1);
  });

  it('keeps the first room when the Training hall is waved away, and the other way round', () => {
    const s = newGame(3); s.stats.trips = 1; s.week = 2; s.queue = []; s.flags.not_good = 3; s.study.current = 'ropework';
    expect(advise(s, { 25: s.week - 1 }).rule).toBe(26);
    expect(advise(s, { 26: s.week - 1 }).rule).toBe(25);
    expect([HUSHABLE.has(25), HUSHABLE.has(26)]).toEqual([true, true]);
  });
});
