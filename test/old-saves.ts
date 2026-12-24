// Turns a game of today into one as version 5 would have saved it, when everything was still counted in weeks.
import { WEEK } from '../src/core/time.ts';
import type { GameState } from '../src/core/types.ts';

type Loose = Record<string, any>; // eslint-disable-line
export function asWeeks(now: GameState): GameState {
  const s = structuredClone(now) as unknown as Loose, turn = (o: Loose): void => { o.weeks = Math.round(o.left / WEEK); delete o.left; };
  s.version = 5; delete s.second; delete s.owed; delete s.alone; delete s.charge; s.openingsMax = 1; s.report = null; s.phase = 'day'; s.raidRest = Math.round(s.raidRest / WEEK);
  for (const r of s.rooms) if (r) { turn(r); r.broken = Math.round(r.broken / WEEK); }
  for (const c of [...s.crew, ...s.candidates]) { turn(c); delete c.calm; }
  for (const w of s.worlds) { w.building = Math.round(w.building / WEEK); if (w.rescue) turn(w.rescue); for (const p of w.planets) p.works.forEach(turn); }
  return s as unknown as GameState;
}
