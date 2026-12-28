// A battle from the first screen, for trying them out, docs/BATTLES.md. Only with ?battle, and nothing of it is saved.
import { BAL } from '../content/balance.ts';
import { newClash, newGame, perkChoices, run, type Command } from '../core/game.ts';
import { survey, withheld } from '../core/map.ts';
import { byId, gainXp } from '../core/people.ts';
import type { GameState, TopicId, World } from '../core/types.ts';
import { leave, set, tryOut } from './session.ts';
import { forget } from './stage.ts';

const WEEKS = 10, DANGER = 2, TOPICS_KNOWN: TopicId[] = ['field_dressing', 'fourth_seat', 'ropework'];

function order(s: GameState, c: Command): void { const r = run(s, c); if (!r.ok) throw new Error(`${c.do}: ${r.why}`); }

/** So many weeks in the base, with one project after the other. What would ask for an answer is let go by. */
function live(s: GameState, weeks: number): void {
  const until = s.week + weeks; order(s, { do: 'build', slot: 0, room: 'lab' });
  while (s.week < until) {
    s.queue = []; s.raid = null; const next = TOPICS_KNOWN.find(t => !s.study.done.includes(t)); if (next && s.study.current !== next) order(s, { do: 'study', topic: next });
    order(s, { do: 'pass', seconds: 1 });
  }
  s.queue = []; s.raid = null;
}

/** A planet of the Luminous forest, somewhere we can go. */
function lanterns(s: GameState): { w: World; planet: number } | null {
  for (const w of s.worlds) { const planet = w.planets.findIndex(p => p.biome === 'lantern' && p.left > 0); if (planet >= 0 && w.kind === 'world' && !w.coda && !w.silent && !withheld(s, w)) return { w, planet }; }
  return null;
}

/** A game that stands right before a fight with wardens. `n` makes it another one each time. */
export function trialGame(n: number): GameState {
  const s = newGame(Math.imul(n, 0x9e3779b1) | 0, 'standard', true); live(s, WEEKS);
  const team = ['idris', 'pilar', ...(n % 2 ? ['teodor', 'amadou'] : ['odile', 'maud'])];
  for (const id of team) { const c = byId(s, id)!; gainXp(s, c, BAL.levels[1]); while (c.choose.length) order(s, { do: 'perk', crew: id, perk: perkChoices(c)[0] }); }
  const at = (n % 3 ? null : lanterns(s)) ?? { w: s.worlds[s.flags.first_world], planet: 0 };
  survey(s, at.w, at.planet, 0); order(s, { do: 'launch', world: at.w.i, planet: at.planet, team, approach: 'quiet', kits: [] });
  s.queue = []; Object.assign(s.field!, { run: null, step: 'clash', clash: newClash(s, 'bailiffs', { danger: DANGER, blade: BAL.blade.hits }) });
  return s;
}

let count = Math.floor(Math.random() * 1e6);
export function tryBattle(): void { forget(); tryOut(trialGame(++count)); }
export function toTitle(): void { forget(); leave(); set({ stage: 'title' }); }
