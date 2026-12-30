// Is what to build a choice? The best plan for many planets: every kind of building has to be in some of them, and none in most.
import { describe, expect, it } from 'vitest';
import { TILES, workIds } from '../src/core/ground.ts';
import { newGame } from '../src/core/game.ts';
import { bestPlan } from '../tools/bot.ts';
import { CAMPAIGN_LIMIT } from './helpers.ts';
import type { WorkId } from '../src/core/types.ts';

const PLANETS = 200;

describe('the best plan for a surveyed planet', () => {
  it('holds each of the eight kinds of building on at least 15 planets of 100, and none on more than 70', () => {
    const planets: Partial<Record<WorkId, number>> = {}; let seen = 0;
    for (let seed = 1; seen < PLANETS; seed++) {
      const s = newGame(seed);
      for (const w of s.worlds.filter(k => k.kind === 'world').slice(0, Math.min(20, PLANETS - seen))) {
        const planet = seen++ % w.planets.length, p = w.planets[planet]; w.station = 1; w.silent = false; p.seen = true; p.known = TILES; p.works = [];
        for (const id of new Set(bestPlan(s, w, planet).map(k => k.id))) planets[id] = (planets[id] ?? 0) + 1;
      }
    }
    const share = Object.fromEntries(workIds.map(id => [id, (100 * (planets[id] ?? 0)) / PLANETS]));
    for (const id of workIds) { expect(share[id], `${id} in ${JSON.stringify(share)}`).toBeGreaterThanOrEqual(15); expect(share[id], `${id} in ${JSON.stringify(share)}`).toBeLessThanOrEqual(70); }
  }, CAMPAIGN_LIMIT);
});
