// The chance shown before auto resolve, for teams that have been to the Training hall.
import { beforeAll, describe, expect, it } from 'vitest';
import { autoChance } from '../src/core/battle/auto.ts';
import type { GameState } from '../src/core/types.ts';
import { campaignFights, reallyWon } from './auto-fights.ts';
import { CAMPAIGN_LIMIT } from './helpers.ts';

/** autoChance takes 300 dry runs: near an even chance that is about 3 points of noise. */
const NOISE = 10;
const trained = (s: GameState, what: 'trade' | 'courses'): boolean => s.field!.team.some(id => s.crew.find(c => c.id === id)![what]);
const spread = (list: GameState[], n: number): GameState[] => Array.from({ length: Math.min(n, list.length) }, (_, i) => list[Math.floor((i * list.length) / Math.min(n, list.length))]);

describe('the chance shown before auto resolve, after training', () => {
  let fights: GameState[] = [];
  beforeAll(() => { fights = campaignFights(16, 'standard', false); }, CAMPAIGN_LIMIT);

  it.each(['trade', 'courses'] as const)('is close to what is really won, for teams with %s', what => {
    const sample = spread(fights.filter(s => trained(s, what)), 8);
    expect(sample.length).toBeGreaterThanOrEqual(4);
    for (const [i, from] of sample.entries()) {
      const really = reallyWon(from), shown = autoChance(from);
      expect(Math.abs(shown - really), `fight ${i}: shown ${shown}, won ${really}`).toBeLessThanOrEqual(NOISE);
    }
  }, CAMPAIGN_LIMIT);
});
