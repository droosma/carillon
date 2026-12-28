// The call blade and the gate: who goes for the blade, carrying a friend, and leaving. docs/BATTLES.md, "The call blade and the gate".
import { BAL } from '../../content/balance.ts';
import { bladeOut, breakBlade } from '../blade.ts';
import { byId } from '../people.ts';
import type { Battle, Fighter, GameState, Reply } from '../types.ts';
import type { BattleEvent, Played } from './battle.ts';
import { HEXES, reach, steps, WAY_OUT } from './field.ts';

export const BLADE_BROKEN = 'The call blade is broken. Nobody opens this gate from here';

const no = (why: string): Reply => ({ ok: false, why });

/** The warden who goes for the blade in this turn, and how far every hexagon is from it on foot. */
export function goer(b: Battle): { who: Fighter; walk: Map<number, number> } | null {
  if (!b.blade) return null;
  const walk = reach(b.field, b.field.blade, HEXES.length);
  const [who] = b.who.filter(p => p.side === 'theirs' && !p.out).sort((x, y) => walk.get(x.at)! - walk.get(y.at)!);
  return who ? { who, walk } : null;
}

export const atBlade = (b: Battle, p: Fighter): boolean => !!b.blade && steps(p.at, b.field.blade) === 1;

/** One action takes one from the blade. */
export function strike(s: GameState, p: Fighter): BattleEvent[] {
  const f = s.field!, c = f.clash!, b = c.battle!;
  p.actions--; b.blade!--; c.blade = Math.min(c.blade!, Math.ceil(BAL.blade.hits * b.blade! / BAL.battle.blade));
  if (!b.blade) breakBlade(s, s.worlds[f.world], f.planet);
  return [{ e: 'blade', who: p.id, left: b.blade! }];
}

/** Take whoever they carry along to where they are. */
export function bring(b: Battle, p: Fighter): void {
  const q = b.who.find(k => k.id === p.carries); if (q) q.at = p.at;
}

export function lift(b: Battle, p: Fighter, whom: string): Played {
  if (p.carries) return no('Their hands are full.');
  const q = b.who.find(k => k.id === whom && k.side === p.side && k.out === 'down'); if (!q) return no('There is nobody to pick up.');
  if (steps(p.at, q.at) > 1) return no('They are too far away.');
  p.actions--; p.carries = q.id; q.out = 'carried'; q.at = p.at;
  return { ok: true, events: [{ e: 'lift', who: p.id, whom: q.id }] };
}

/** Whoever they carry lies where they stand. */
export function setDown(b: Battle, p: Fighter): BattleEvent[] {
  const q = b.who.find(k => k.id === p.carries); if (!q) return [];
  delete p.carries; q.out = 'down'; q.at = p.at;
  return [{ e: 'drop', who: p.id, whom: q.id }];
}

export function leave(s: GameState, p: Fighter): Played {
  const f = s.field!, c = f.clash!, b = c.battle!;
  if (!WAY_OUT.includes(p.at)) return no('They are not on the way out.');
  if (b.blade === 0 || bladeOut(s, s.worlds[f.world], f.planet)) return no(`${BLADE_BROKEN}.`);
  const ours = b.who.filter(q => q.side === 'ours'), left = ours.find(q => q.out === 'down');
  if (left && ours.every(q => q === p || q.out)) return no(`Nobody leaves ${byId(s, left.id)!.short} here.`);
  const carried = ours.find(q => q.id === p.carries);
  for (const q of carried ? [p, carried] : [p]) { q.out = 'left'; q.actions = 0; delete q.ducked; delete q.watch; delete q.pinned; }
  delete p.carries;
  const events: BattleEvent[] = [{ e: 'leave', who: p.id, ...(carried ? { with: carried.id } : {}) }];
  if (ours.every(q => q.out === 'left')) { c.over = 'fled'; events.push({ e: 'over', how: c.over }); }
  return { ok: true, events };
}
