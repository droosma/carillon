// The turn of the wardens: where they go, whom they shoot at, when they keep watch or take cover. docs/BATTLES.md, "How they think".
import { BAL } from '../../content/balance.ts';
import type { Fighter, GameState } from '../types.ts';
import type { BattleEvent } from './battle.ts';
import { HEXES, movesOf, onField, reach, wayOf } from './field.ts';
import { atBlade, goer, strike } from './gate.ts';
import { duck, keepWatch, stride, walkOn } from './ready.ts';
import { standing, theirChance, theirGround, theirShot } from './shots.ts';
import { sees } from './sight.ts';
import { marked, weigh } from './words.ts';

/** Whom this one could shoot at from a hexagon, easiest first. */
function marks(s: GameState, from: number, p?: Fighter): { at: Fighter; chance: number }[] {
  const b = s.field!.clash!.battle!;
  return marked(b, from, p).map(p => ({ at: p, chance: theirChance(s, from, p.id).chance })).sort((a, z) => z.chance - a.chance);
}

/** What a hexagon is worth to a warden who would have so many actions left there. */
export function worth(s: GameState, h: number, actions: number, far: Map<number, number>, blade?: Map<number, number>, p?: Fighter): number {
  const b = s.field!.clash!.battle!, T = BAL.battle.think, list = marks(s, h, p), seen = standing(b).filter(q => sees(b.field, h, q.at));
  const risk = seen.reduce((n, q) => n + Math.max(0, T.seen + theirGround(b.field, h, q.at).reduce((v, k) => v + k.v, 0)), 0);
  const best = list[0]?.chance ?? 0, away = blade ? T.blade * blade.get(h)! : best >= T.want ? 0 : T.step * (far.get(h) ?? HEXES.length);
  const fear = T.fear * Math.max(T.nerve, 1 - T.wear * (p?.idle ?? 0));
  return (actions > 0 && best >= T.shoot ? best : 0) - fear * risk - away;
}

/** How far every hexagon is on foot from one with a shot worth taking. Where there is none: from one of ours. */
export function toShot(s: GameState, p: Fighter): Map<number, number> {
  const b = s.field!.clash!.battle!, taken = new Set(b.who.filter(q => q !== p && onField(q)).map(q => q.at));
  const places = HEXES.map((_, h) => h).filter(h => b.field.kind[h] === 0 && !taken.has(h) && (marks(s, h, p)[0]?.chance ?? 0) >= BAL.battle.think.want);
  const goals = places.length ? places : standing(b).map(q => q.at), others = new Set(b.who.filter(q => q.side !== p.side && onField(q)).map(q => q.at));
  for (const open of [(i: number) => !taken.has(i), (i: number) => !others.has(i)]) {
    const far = reach(b.field, goals, HEXES.length, open);
    if (far.has(p.at)) return far;
  }
  return reach(b.field, goals, HEXES.length);
}

/** A better hexagon within one action, or -1. */
function better(s: GameState, p: Fighter, far: Map<number, number>, blade?: Map<number, number>): number {
  const b = s.field!.clash!.battle!;
  const near = [...movesOf(b, p)].filter(([, cost]) => cost === 1).map(([h]) => h).sort((x, y) => x - y);
  let to = -1, best = worth(s, p.at, p.actions, far, blade, p) + BAL.battle.think.better;
  for (const h of near) { const v = worth(s, h, p.actions - 1, far, blade, p); if (v > best) { best = v; to = h; } }
  return to;
}

/** Whether one of ours could walk into what this one sees, with one move. */
function expects(s: GameState, p: Fighter): boolean {
  const b = s.field!.clash!.battle!;
  return standing(b).some(q => [...movesOf(b, { ...q, actions: 1 }, stride(s, q)).keys()].some(h => sees(b.field, p.at, h)));
}

/** One action of one warden. */
function act(s: GameState, p: Fighter, far: Map<number, number>, blade?: Map<number, number>): BattleEvent[] {
  const b = s.field!.clash!.battle!;
  if (blade && atBlade(b, p)) return strike(s, p);
  weigh(b, p);
  const to = better(s, p, far, blade);
  if (to >= 0) { const way = wayOf(b, p, to); p.actions--; return walkOn(s, p, way); }
  const [mark] = marks(s, p.at, p);
  if (mark && mark.chance >= BAL.battle.think.shoot) return theirShot(s, p, mark.at, mark.chance);
  return expects(s, p) ? keepWatch(s, p) : duck(p);
}

/** The whole turn of the others, one after the other. Returns what happened, in order. */
export function theirTurn(s: GameState): BattleEvent[] {
  const c = s.field?.clash, b = c?.battle, events: BattleEvent[] = []; if (!c || !b) return events;
  const to = goer(b);
  for (const p of b.who) if (p.side === 'theirs' && !c.over && !p.out && p.actions > 0) {
    weigh(b, p);
    const far = toShot(s, p), before = events.length;
    while (!c.over && !p.out && p.actions > 0) events.push(...act(s, p, far, p === to?.who && b.blade ? to.walk : undefined));
    if (!events.slice(before).some(e => e.e === 'shot' && e.who === p.id)) p.idle = (p.idle ?? 0) + 1;
  }
  return events;
}
