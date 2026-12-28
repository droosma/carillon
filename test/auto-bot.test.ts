// One long test: a file of its own, because Vitest runs only files side by side.
import { describe, expect, it } from 'vitest';
import { autoChance } from '../src/core/battle/auto.ts';
import { auto, byHand, campaignFights, won } from './auto-fights.ts';
import { CAMPAIGN_LIMIT } from './helpers.ts';

describe('auto resolve', () => {
  // one average over all these fights, so they cannot be divided: it has a limit of its own
  it('wins as often as the chance says and as the bot does, for the teams of a campaign', () => {
    const fights = campaignFights(4);
    expect(fights.length).toBeGreaterThan(10);
    let autos = 0, bots = 0, said = 0;
    for (const from of fights) {
      said += autoChance(from);
      for (let seed = 1; seed <= 300; seed++) {
        const start = { ...from, rng: seed * 977 };
        if (won(auto(start))) autos++;
        if (won(byHand(start).s)) bots++;
      }
    }
    expect(autos).toBe(bots);
    expect(Math.abs(autos / (3 * fights.length) - said / fights.length)).toBeLessThanOrEqual(6);
  }, 3 * CAMPAIGN_LIMIT);
});
