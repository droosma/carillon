// The turn of the wardens: where they go, whom they shoot at, when they keep their heads down. docs/BATTLES.md, "How they think".
import { BAL } from '../../content/balance.ts';
import { teamOf } from '../field.ts';
import { gear } from '../fx.ts';
import { carried } from '../mods.ts';
import { byId, strain, wound } from '../people.ts';
import { d100 } from '../rng.ts';
import type { Battle, Fighter, GameState } from '../types.ts';
import type { BattleEvent } from './battle.ts';
import { HEXES, movesOf, reach, wayOf } from './field.ts';
import { theirChance, theirGround } from './shots.ts';
import { sees } from './sight.ts';

const standing = (b: Battle): Fighter[] => b.who.filter(p => p.side === 'ours' && !p.out);

/** Whom this one could shoot at from a hexagon, easiest first. */
function marks(s: GameState, from: number): { at: Fighter; chance: number }[] {
  const b = s.field!.clash!.battle!;
  return standing(b).filter(p => sees(b.field, from, p.at)).map(p => ({ at: p, chance: theirChance(s, from, p.id).chance })).sort((a, z) => z.chance - a.chance);
}

/** What a hexagon is worth to a warden who would have so many actions left there. */
export function worth(s: GameState, h: number, actions: number, walk: Map<number, number>[]): number {
  const b = s.field!.clash!.battle!, T = BAL.battle.think, list = marks(s, h);
  const risk = list.reduce((n, m) => n + Math.max(0, T.seen + theirGround(b.field, h, m.at.at).reduce((v, q) => v + q.v, 0)), 0);
  const away = list.length ? 0 : Math.min(...walk.map(w => w.get(h)!));
  return (actions > 0 && list.length && list[0].chance >= T.shoot ? list[0].chance : 0) - T.fear * risk - T.step * away;
}

/** A better hexagon within one action, or -1. */
function better(s: GameState, p: Fighter): number {
  const b = s.field!.clash!.battle!, walk = standing(b).map(q => reach(b.field, q.at, HEXES.length));
  const near = [...movesOf(b, p)].filter(([, cost]) => cost === 1).map(([h]) => h).sort((x, y) => x - y);
  let to = -1, best = worth(s, p.at, p.actions, walk) + BAL.battle.think.better;
  for (const h of near) { const v = worth(s, h, p.actions - 1, walk); if (v > best) { best = v; to = h; } }
  return to;
}

function fire(s: GameState, p: Fighter, at: Fighter, chance: number): BattleEvent[] {
  const f = s.field!, c = f.clash!, b = c.battle!, who = byId(s, at.id)!, roll = d100(s), shot = { e: 'shot' as const, who: p.id, at: at.id };
  p.actions = 0;
  if (roll > chance) {
    if (roll > chance + BAL.battle.grazed || at.shaken) return [{ ...shot, band: 'failure', hurt: 0 }];
    at.shaken = true; strain(who, 1);
    return [{ ...shot, band: 'setback', hurt: 0, near: true }];
  }
  const had = who.hp; wound(s, who, 1, gear({ team: teamOf(s), extra: carried(f.kits, f.approach) }));
  const events: BattleEvent[] = [{ ...shot, band: 'success', hurt: had - who.hp }];
  if (who.hp > 0) return events;
  at.out = 'down'; at.actions = 0; delete at.pinned; delete at.ducked; events.push({ e: 'down', who: at.id });
  if (!standing(b).length) { c.over = 'lost'; events.push({ e: 'over', how: c.over }); }
  return events;
}

/** One action of one warden. */
function act(s: GameState, p: Fighter): BattleEvent[] {
  const b = s.field!.clash!.battle!, to = better(s, p);
  if (to >= 0) { const way = wayOf(b, p, to); p.at = to; p.actions--; return [{ e: 'move', who: p.id, path: way }]; }
  const [mark] = marks(s, p.at);
  if (mark && mark.chance >= BAL.battle.think.shoot) return fire(s, p, mark.at, mark.chance);
  p.actions = 0; p.ducked = true;
  return [{ e: 'duck', who: p.id }];
}

/** The whole turn of the others, one after the other. Returns what happened, in order. */
export function theirTurn(s: GameState): BattleEvent[] {
  const c = s.field?.clash, b = c?.battle, events: BattleEvent[] = []; if (!c || !b) return events;
  for (const p of b.who) if (p.side === 'theirs') while (!c.over && !p.out && p.actions > 0) events.push(...act(s, p));
  return events;
}
