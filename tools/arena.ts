import { BAL } from '../src/content/balance.ts';
import { newClash } from '../src/core/clash.ts';
import { suggest, suggestKits } from '../src/core/field.ts';
import { placeOf } from '../src/core/map.ts';
import type { GameState } from '../src/core/types.ts';

/** A rested team of this game in front of the wardens of a world of this danger, with the fight about to begin. */
export function facing(from: GameState, danger: number, seed: number): GameState {
  const s = structuredClone(from); s.field = null; s.raid = null; s.queue = []; s.ending = null;
  for (const c of s.crew) if (c.state !== 'dead') Object.assign(c, { state: 'ready', left: 0, hp: c.maxHp, strain: 0 });
  const list = s.worlds.filter(w => w.kind === 'world' && w.tier === danger && !w.coda), w = list[seed % list.length];
  w.station = 0; delete w.planets[0].blade;
  const place = placeOf(w, 0), team = suggest(s, place), approach = 'standard';
  for (const c of team) c.state = 'away';
  s.field = { world: w.i, planet: 0, team: team.map(c => c.id), approach, kits: suggestKits(s, place, team, approach), stage: 1, stages: BAL.approach[approach].stages, finished: false, haul: { res: {}, relics: [], kits: [], study: 0, chords: 0 }, pip: 0, next: null, down: {}, wayHome: false, step: 'clash', run: null, clash: null, seen: [], spent: [], routed: false, report: null };
  s.field.clash = newClash(s, 'bailiffs', { danger, blade: BAL.blade.hits });
  return s;
}
