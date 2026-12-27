// Lets time go by in a test, and sweeps away whatever would stop the clock.
import { run } from '../src/core/game.ts';
import { WEEK } from '../src/core/time.ts';
import type { GameState, News } from '../src/core/types.ts';

export const CAMPAIGN_LIMIT = 60_000;

/** So many seconds, however often something interrupts. `each`: before every stretch. */
export function skip(s: GameState, seconds: number, each: (s: GameState) => void = () => {}): News[] {
  const out: News[] = []; let left = seconds;
  for (let guard = 0; left > 0 && !s.ending && guard < 100000; guard++) { s.queue = []; s.raid = null; each(s); const r = run(s, { do: 'pass', seconds: left }); if (!r.ok) throw new Error(r.why); left -= r.passed!; out.push(...(r.lines as News[])); }
  s.queue = []; s.raid = null; return out;
}
export const skipWeek = (s: GameState, each?: (s: GameState) => void): News[] => skip(s, WEEK, each);
