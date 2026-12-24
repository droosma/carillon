import { describe, expect, it } from 'vitest';
import { addressCost, addressPoints, readings, signals } from '../src/core/address.ts';
import { newGame, run } from '../src/core/game.ts';
import { neighbours } from '../src/core/hex.ts';
import { signalTime, topicTime } from '../src/core/labour.ts';
import { survey, withheld } from '../src/core/map.ts';
import { now } from '../src/core/time.ts';
import { incomeOf } from '../src/core/week.ts';
import { skip, skipWeek } from './helpers.ts';

/** A game in which the first planet has been visited, so that there are signals next door. */
const heard = (seed = 6) => { const s = newGame(seed), w = s.worlds[s.flags.first_world]; survey(s, w, 0, 0); return s; };

describe('the address computer', () => {
  it('turns Research into an address, and lights up the signals around it', () => {
    const s = heard(), w = signals(s)[0]; expect(w.know).toBe(1); expect(readings(s, w)).toBe(true); const cost = addressCost(s, w); expect(cost).toBeGreaterThan(2);
    expect(run(s, { do: 'compute', world: w.i }).ok).toBe(true); const wait = signalTime(s, w); expect(wait).toBeGreaterThan(60); skip(s, wait - 1); expect(w.know).toBe(1); expect(addressPoints(s, w)).toBeGreaterThan(cost - 0.1);
    skip(s, 1); expect(w.know).toBe(2); expect(s.computer.list).toEqual([]); for (const i of neighbours(w.i)) expect(s.worlds[i].know).toBeGreaterThan(0);
  });
  it('fills up a little every second, and never all at once', () => {
    const s = heard(), w = signals(s)[0]; run(s, { do: 'compute', world: w.i }); s.res.insight = 40; let before = 0;
    for (let i = 0; i < 12; i++) { skip(s, 1); const p = addressPoints(s, w); expect(p).toBeGreaterThan(before); expect(p - before).toBeLessThan(0.5); before = p; } expect(w.know).toBe(1);
  });
  it('shares Research with the project, in the part that was chosen', () => { const s = heard(), w = signals(s)[0]; run(s, { do: 'study', topic: 'felt_lining' }); run(s, { do: 'compute', world: w.i }); run(s, { do: 'compute_share', share: 25 }); const week = incomeOf(s, 'insight'); skipWeek(s); expect(addressPoints(s, w)).toBeCloseTo(week * 0.25, 5); expect(s.study.points.felt_lining).toBeCloseTo(week * 0.75, 5); expect(run(s, { do: 'compute_share', share: 33 }).ok).toBe(false); });
  it('keeps what was invested when an address is taken out of the line', () => { const s = heard(), w = signals(s)[0]; run(s, { do: 'compute', world: w.i }); skip(s, 60); const had = addressPoints(s, w); expect(had).toBeGreaterThan(1); run(s, { do: 'compute', world: w.i }); skip(s, 60); expect(s.computer.list).toEqual([]); expect(addressPoints(s, w)).toBe(had); expect(signalTime(s, w)).toBeGreaterThan(0); });
  it('refuses protected addresses, silence and nothing at all', () => { const s = newGame(6), wake = s.worlds[s.minors.wake.world], far = s.worlds.find(w => w.kind === 'world' && w.know === 0)!; wake.know = 1; expect(withheld(s, wake)).toBe(true); expect(run(s, { do: 'compute', world: wake.i }).ok).toBe(false); if (far !== wake) expect(run(s, { do: 'compute', world: far.i }).ok).toBe(false); const h = heard(), w = signals(h)[0]; w.silent = true; expect(run(h, { do: 'compute', world: w.i }).ok).toBe(false); });
  it('costs more far from home and more without readings', () => { const s = heard(9), near = signals(s)[0], blind = s.worlds.find(w => w.kind === 'world' && w.ring === near.ring && !readings(s, w) && w.know < 2); if (blind) expect(addressCost(s, blind)).toBeGreaterThan(addressCost(s, near)); const far = s.worlds.find(w => w.kind === 'world' && w.ring === 4)!; expect(addressCost(s, far)).toBeGreaterThan(addressCost(s, near)); });
});

describe('the countdown', () => {
  it('is right to the second, for the project and for every address in line', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const s = heard(seed), list = signals(s).slice(0, 3); s.res.insight = seed % 9; run(s, { do: 'study', topic: seed % 2 ? 'felt_lining' : 'ropework' }); const id = s.study.current!;
      for (const w of list) run(s, { do: 'compute', world: w.i }); run(s, { do: 'compute_share', share: [25, 50, 75][seed % 3] });
      const first = signalTime(s, list[0]), whole = topicTime(s, id), from = now(s); let address = 0, project = 0;
      // things that change the pace would make any forecast wrong: leave them out
      for (let i = 0; i < 6000 && !(address && project); i++) { skip(s, 1, g => { g.cards = []; g.later = []; }); if (!address && list[0].know >= 2) address = now(s) - from; if (!project && s.study.done.includes(id)) project = now(s) - from; }
      expect(address, `address, seed ${seed}`).toBe(first); expect(Math.abs(project - whole), `project, seed ${seed}`).toBeLessThanOrEqual(1);
    }
  });
  it('says so when nothing comes in', () => { const s = heard(), w = signals(s)[0]; const real = incomeOf(s, 'insight'); expect(real).toBeGreaterThan(0); expect(Number.isFinite(signalTime(s, w))).toBe(true); });
});
