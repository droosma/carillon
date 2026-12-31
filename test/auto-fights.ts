// What the tests of auto resolve share. The files auto*.test.ts use it.
import { beforeAll, describe, expect, it } from 'vitest';
import { autoChance, sensibleTactic } from '../src/core/battle/auto.ts';
import { newClash } from '../src/core/clash.ts';
import { stageOf, teamOf } from '../src/core/field.ts';
import { newGame, run } from '../src/core/game.ts';
import { survey } from '../src/core/map.ts';
import type { Change, Clash, GameState } from '../src/core/types.ts';
import { play } from '../tools/bot.ts';
import { CAMPAIGN_LIMIT } from './helpers.ts';

export function facing(seed = 1): GameState {
  const s = newGame(5, 'standard', true); s.stats.trips = 3; s.res.supply = 60; const w = s.worlds[s.flags.first_world]; survey(s, w, 0, 3); w.planets[0].left = 2;
  expect(run(s, { do: 'launch', world: w.i, planet: 0, team: s.crew.slice(0, 3).map(c => c.id), approach: 'quiet', kits: [] })).toEqual({ ok: true });
  const f = s.field!; s.queue = []; f.step = 'clash'; f.clash = newClash(s, 'bailiffs', { danger: 2, blade: 2 }); f.haul = { res: { supply: 20, bellmetal: 8 }, relics: [], kits: ['rope', 'smoke'], study: 12, chords: 0 };
  teamOf(s)[0].role = 'advocate'; s.rng = seed * 977; return s;
}
export const clash = (s: GameState): Clash => s.field!.clash!;
export const won = (s: GameState): boolean => clash(s).over === 'won' || clash(s).over === 'talked';
export function auto(from: GameState): GameState { const s = structuredClone(from); expect(run(s, { do: 'auto' })).toEqual({ ok: true }); return s; }
export function byHand(from: GameState): { s: GameState; changes: Change[] } {
  const s = structuredClone(from), changes: Change[] = [];
  while (!clash(s).over) { expect(run(s, { do: 'field_fight', tactic: sensibleTactic(s, clash(s), stageOf(s)) })).toEqual({ ok: true }); changes.push(...clash(s).last!.changes); }
  return { s, changes };
}
export function halfway(seed = 1): GameState {
  const s = facing(seed); expect(run(s, { do: 'lead' })).toEqual({ ok: true });
  const c = clash(s), b = c.battle!, warden = b.who.find(p => p.side === 'theirs')!;
  b.turn = 4; b.resolve = Math.ceil(b.full / 2); c.resolve = Math.ceil((c.full * b.resolve) / b.full); warden.hp! -= 1;
  expect(c.resolve).toBeLessThan(c.full); expect(c.over).toBe('');
  return s;
}
export function campaignFights(seeds: number, difficulty: GameState['difficulty'] = 'standard', noSchool = true): GameState[] {
  const fights: GameState[] = [];
  for (let seed = 1; seed <= seeds; seed++) play(seed, 'steady', difficulty, { noSchool, step: (g, _, ok) => { const c = g.field?.clash; if (ok && g.field?.step === 'clash' && c && !c.over && !c.last) fights.push(structuredClone(g)); } });
  return fights;
}
export function reallyWon(from: GameState): number {
  let n = 0;
  for (let seed = 1; seed <= 300; seed++) if (won(auto({ ...from, rng: seed * 977 }))) n++;
  return n / 3;
}

/** Ten of the 40 fights, in two tests of five. `lost`: how many fights of each five can be lost at the least; over all files that is 4, so more than 3 of the 40. */
export function chanceOnFights(quarter: number, lost: [number, number]): void {
  describe('the chance shown before auto resolve', () => {
    let fights: GameState[] = [];
    beforeAll(() => {
      const all = campaignFights(16);
      expect(all.length).toBeGreaterThanOrEqual(40);
      fights = Array.from({ length: 40 }, (_, i) => all[Math.floor((i * all.length) / 40)]);
    }, CAMPAIGN_LIMIT);

    for (const [half, atLeast] of lost.entries()) {
      const first = quarter * 10 + half * 5;
      it(`is within 8 of what is really won, for fights ${first + 1} to ${first + 5} of 40 of a campaign`, () => {
        let doubtful = 0;
        for (const [i, from] of fights.slice(first, first + 5).entries()) {
          const really = reallyWon(from), shown = autoChance(from);
          expect(Math.abs(shown - really), `fight ${first + i}: shown ${shown}, won ${really}`).toBeLessThanOrEqual(8);
          if (really < 90) doubtful++;
        }
        expect(doubtful).toBeGreaterThanOrEqual(atLeast);
      }, CAMPAIGN_LIMIT);
    }
  });
}
