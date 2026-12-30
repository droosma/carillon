// Lets time go by in a test, and sweeps away whatever would stop the clock.
import { afterEach, beforeEach } from 'vitest';
import { WORKS } from '../src/content/works.ts';
import type { WorkDef } from '../src/core/defs.ts';
import { newGame, run } from '../src/core/game.ts';
import { around, lands, TILES } from '../src/core/ground.ts';
import { homes } from '../src/core/life.ts';
import { WEEK } from '../src/core/time.ts';
import type { BiomeId, GameState, News, World } from '../src/core/types.ts';

export const CAMPAIGN_LIMIT = 60_000;

/** So many seconds, however often something interrupts. `each`: before every stretch. */
export function skip(s: GameState, seconds: number, each: (s: GameState) => void = () => {}): News[] {
  const out: News[] = []; let left = seconds;
  for (let guard = 0; left > 0 && !s.ending && guard < 100000; guard++) { s.queue = []; s.raid = null; each(s); const r = run(s, { do: 'pass', seconds: left }); if (!r.ok) throw new Error(r.why); left -= r.passed!; out.push(...(r.lines as News[])); }
  s.queue = []; s.raid = null; return out;
}
export const skipWeek = (s: GameState, each?: (s: GameState) => void): News[] => skip(s, WEEK, each);

/** A game in which a few systems are ours, and their first planets fully explored and of the kind asked for. */
export function outposts(...kinds: BiomeId[]): { s: GameState; worlds: World[] } {
  const s = newGame(11), worlds = s.worlds.filter(w => w.kind === 'world').slice(0, kinds.length);
  worlds.forEach((w, i) => { w.know = 3; w.station = 1; w.minor = ''; w.feature = ''; const p = w.planets[0]; p.biome = kinds[i]; p.seen = true; p.known = TILES; });
  s.res.supply = 500; return { s, worlds };
}
let built = 0;
/** Gives a planet ground on which a lab has exactly so many homes next to it, and puts the lab there. */
export function lab(w: World, n: number): number {
  const p = w.planets[0];
  for (let look = 1; look < 5000; look++) {
    p.look = look; const h = homes(w, 0), at = Array.from({ length: TILES - 1 }, (_, i) => i + 1).find(t => !h.includes(t) && !['rough', 'mark'].includes(lands(w, 0)[t]) && around(t).filter(o => h.includes(o)).length === n);
    if (at !== undefined) { p.works = [{ at, id: 'field_lab', left: 0, order: ++built }]; return at; }
  }
  throw new Error(`no ground with ${n} homes beside one spot`);
}

export const offer = (): void => { const flag = WORKS.field_lab as WorkDef; beforeEach(() => { delete flag.unoffered; }); afterEach(() => { flag.unoffered = true; }); };
