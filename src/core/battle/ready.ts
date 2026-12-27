// Taking cover and keeping watch, what a watch does to whoever walks past, and how far one action goes. docs/BATTLES.md, "A turn".
import { BAL } from '../../content/balance.ts';
import { byId } from '../people.ts';
import type { Battle, Fighter, GameState } from '../types.ts';
import type { BattleEvent } from './battle.ts';
import { bring } from './gate.ts';
import { watchShot } from './shots.ts';
import { sees } from './sight.ts';
import { marked } from './words.ts';

const WATCH = { one: 1, vanguard: 2 };

/** The one of ours who is asked to do something that costs nothing, or why they cannot. */
export function upright(b: Battle, who: string): Fighter | string {
  const p = b.who.find(q => q.id === who && q.side === 'ours'); if (!p) return 'Nobody of ours by that name is here.';
  return p.out ? 'They are not on their feet.' : p;
}

/** The same, for something that costs an action. */
export function ready(b: Battle, who: string): Fighter | string {
  const p = upright(b, who); return typeof p !== 'string' && p.actions < 1 ? 'They have no actions left.' : p;
}

const role = (s: GameState, p: Fighter) => byId(s, p.id)?.role;

/** How many hexagons one action takes this one. */
export const stride = (s: GameState, p: Fighter): number => p.carries ? BAL.battle.carry : role(s, p) === 'pathfinder' ? BAL.battle.slip : BAL.battle.move;

export function duck(p: Fighter): BattleEvent[] {
  p.actions = 0; p.ducked = true;
  return [{ e: 'duck', who: p.id }];
}

export function keepWatch(s: GameState, p: Fighter): BattleEvent[] {
  p.actions = 0; p.watch = role(s, p) === 'vanguard' ? WATCH.vanguard : WATCH.one;
  return [{ e: 'watch', who: p.id }];
}

/** Walk the way, hexagon by hexagon. Whoever keeps watch and sees one of them shoots, and the walk stops there when the walker is down. */
export function walkOn(s: GameState, p: Fighter, way: number[]): BattleEvent[] {
  const c = s.field!.clash!, b = c.battle!, events: BattleEvent[] = [], slips = role(s, p) === 'pathfinder';
  let from = 0;
  for (let i = 1; i < way.length && !p.out && !c.over; i++) {
    p.at = way[i]; bring(b, p);
    const watchers = slips ? [] : b.who.filter(q => q.side !== p.side && !q.out && q.watch && (q.side === 'theirs' ? marked(b, q.at, q).includes(p) : sees(b.field, q.at, p.at)));
    if (!watchers.length && i < way.length - 1) continue;
    events.push({ e: 'move', who: p.id, path: way.slice(from, i + 1) }); from = i;
    for (const q of watchers) if (!p.out && !c.over) events.push(...watchShot(s, q, p));
  }
  return events;
}
