import { BAL } from '../../content/balance.ts';
import { TACTICS } from '../../content/foes.ts';
import { bladeOut } from '../blade.ts';
import { byId } from '../people.ts';
import type { Battle, Fighter, GameState } from '../types.ts';
import { moves, playBattle, type BattleAct, type BattleEvent } from './battle.ts';
import { HEXES, movesOf, reach, steps, WAY_OUT } from './field.ts';
import { blast } from './loud.ts';
import { aim, standing, theirChance } from './shots.ts';
import { cover, sees } from './sight.ts';
import { check } from './words.ts';

const THINK = { last: 1.25, open: 12, fear: 0.55, step: 2, better: 3, shoot: 20, charge: 2, pulse: 3, low: 4, sure: 50 };

interface Spot { h: number; shot: number; value: number; cost: number; exposed: boolean; covered: boolean }

const wardens = (b: Battle): Fighter[] => b.who.filter(p => p.side === 'theirs' && !p.out);

function bestShot(s: GameState, p: Fighter, from: number): { at: string; chance: number; score: number } | null {
  let best: { at: string; chance: number; score: number } | null = null;
  for (const t of wardens(s.field!.clash!.battle!)) {
    const a = aim(s, p.id, t.id, from); if ('why' in a) continue;
    const score = a.odds.chance * (t.hp === 1 ? THINK.last : 1) + (a.cover === 0 ? THINK.open : 0);
    if (!best || score > best.score) best = { at: t.id, chance: a.odds.chance, score };
  }
  return best;
}

const risk = (s: GameState, p: Fighter, h: number): number => wardens(s.field!.clash!.battle!).reduce((n, w) => n + theirChance(s, w.at, p.id, h).chance, 0);

function spot(s: GameState, p: Fighter, h: number, cost: number, walk: Map<number, number>[]): Spot {
  const b = s.field!.clash!.battle!, seenBy = wardens(b).filter(w => sees(b.field, h, w.at)), bare = seenBy.filter(w => cover(b.field, h, w.at) === 0).length;
  const shot = p.actions - cost > 0 ? bestShot(s, p, h)?.score ?? 0 : 0;
  const away = seenBy.length ? 0 : THINK.step * Math.min(...walk.map(w => w.get(h)!));
  return { h, cost, shot, value: shot - THINK.fear * risk(s, p, h) - away, exposed: bare > 0, covered: seenBy.length > 0 && !bare };
}

function options(s: GameState, p: Fighter): { here: Spot; spots: Spot[] } {
  const walk = wardens(s.field!.clash!.battle!).map(w => reach(s.field!.clash!.battle!.field, w.at, HEXES.length)), here = spot(s, p, p.at, 0, walk);
  const all = [...moves(s, p.id)].map(([h, cost]) => spot(s, p, h, cost, walk)), covered = [here, ...all].filter(k => k.covered);
  return { here, spots: all.filter(k => !(k.exposed && covered.some(c => steps(c.h, k.h) === 1 && c.cost <= k.cost && c.shot >= k.shot))) };
}

function advance(s: GameState, p: Fighter): number {
  const { here, spots } = options(s, p);
  const [to] = spots.filter(k => k.value > here.value + THINK.better).sort((x, y) => y.value - x.value || x.cost - y.cost || x.h - y.h);
  return to ? to.h : -1;
}

function toward(s: GameState, p: Fighter, goals: readonly number[]): number {
  const walks = goals.map(g => reach(s.field!.clash!.battle!.field, g, HEXES.length)), far = (h: number): number => Math.min(...walks.map(w => w.get(h)!));
  const [to] = options(s, p).spots.filter(k => far(k.h) < far(p.at)).sort((x, y) => far(x.h) - far(y.h) || y.value - x.value || x.h - y.h);
  return to ? to.h : -1;
}

const lying = (b: Battle): Fighter[] => b.who.filter(p => p.side === 'ours' && p.out === 'down');

function retreats(s: GameState): boolean {
  const f = s.field!, b = f.clash!.battle!, up = standing(b), down = lying(b);
  if (b.blade === 0 || bladeOut(s, s.worlds[f.world], f.planet) || down.length > up.filter(p => !p.carries).length) return false;
  const badly = b.who.some(p => p.side === 'ours' && (p.out === 'down' || p.out === 'carried')) || up.reduce((n, p) => n + byId(s, p.id)!.hp, 0) <= up.length;
  return (up.length === 1 && b.who.filter(p => p.side === 'ours').length > 1) || (b.blade === 1 && badly);
}

function home(s: GameState, p: Fighter): BattleAct | null {
  const b = s.field!.clash!.battle!, down = p.carries ? [] : lying(b);
  const near = down.find(q => steps(p.at, q.at) <= 1); if (near) return { a: 'lift', who: p.id, whom: near.id };
  const to = toward(s, p, down.length ? down.map(q => q.at) : WAY_OUT);
  return to < 0 ? null : { a: 'move', who: p.id, to };
}

const wounded = (s: GameState, id: string): boolean => byId(s, id)!.hp < byId(s, id)!.maxHp;

/** A hexagon that is not exposed, one action away, next to one of these. */
function beside(s: GameState, p: Fighter, whom: readonly Fighter[]): number {
  const [to] = options(s, p).spots.filter(k => k.cost === 1 && !k.exposed && whom.some(q => steps(k.h, q.at) <= 1)).sort((x, y) => y.value - x.value || x.h - y.h);
  return to ? to.h : -1;
}

/** A hexagon that is not exposed, one action away, nearer on foot to this one. */
function nearer(s: GameState, p: Fighter, whom: Fighter): number {
  const walk = reach(s.field!.clash!.battle!.field, whom.at, HEXES.length), far = (h: number): number => walk.get(h)!;
  const [to] = options(s, p).spots.filter(k => k.cost === 1 && !k.exposed && far(k.h) < far(p.at)).sort((x, y) => far(x.h) - far(y.h) || y.value - x.value || x.h - y.h);
  return to ? to.h : -1;
}

/** Whether a warden who is out of sight can walk into it with one move. */
function comesRound(s: GameState, p: Fighter): boolean {
  const b = s.field!.clash!.battle!;
  return wardens(b).some(w => !sees(b.field, p.at, w.at) && [...movesOf(b, { ...w, actions: 1 }).keys()].some(h => sees(b.field, p.at, h)));
}

function ability(s: GameState, p: Fighter): BattleAct | null {
  const c = s.field!.clash!, b = c.battle!, who = byId(s, p.id)!;
  const poor = (bestShot(s, p, p.at)?.chance ?? 0) < THINK.sure;
  if (who.role === TACTICS.patch.role && !c.used.includes('patch') && !p.carries) {
    const hurt = standing(b).filter(q => q !== p && wounded(s, q.id)).sort((x, y) => byId(s, x.id)!.hp - byId(s, y.id)!.hp);
    const near = hurt.find(q => steps(p.at, q.at) <= 1);
    if (near && (poor || byId(s, near.id)!.hp === 1) && !('why' in check(s, 'patch', p.id))) return { a: 'patch', who: p.id, whom: near.id };
    if (!near && poor && hurt.length) {
      const by = p.actions > 1 ? beside(s, p, hurt) : -1, to = by >= 0 ? by : nearer(s, p, hurt[0]);
      if (to >= 0) return { a: 'move', who: p.id, to };
    }
  }
  if (who.role === 'vanguard' && !p.carries && poor && comesRound(s, p)) return { a: 'watch', who: p.id };
  if (who.role === TACTICS.charge.role && !c.used.includes('charge') && !p.carries) {
    let to = -1, most = THINK.charge - 1;
    HEXES.forEach((_, h) => {
      if (steps(p.at, h) > BAL.battle.reach.charge) return;
      const hit = blast(s, h).hurt.map(id => b.who.find(q => q.id === id)!);
      if (hit.every(q => q.side === 'theirs') && hit.length > most) { to = h; most = hit.length; }
    });
    if (to >= 0) return { a: 'charge', who: p.id, to };
  }
  if (who.role === TACTICS.tone.role && !c.used.includes('tone') && wardens(b).filter(w => steps(p.at, w.at) <= BAL.battle.reach.pulse).length >= THINK.pulse) return { a: 'pulse', who: p.id };
  if (who.role === TACTICS.parley.role && b.resolve <= THINK.low) {
    const o = check(s, 'talk', p.id); if ('why' in o || o.chance < THINK.shoot) return null;
    const [to] = wardens(b).filter(w => steps(p.at, w.at) <= BAL.battle.reach.talk && sees(b.field, p.at, w.at)).map(w => ({ w, danger: theirChance(s, w.at, p.id).chance })).sort((x, y) => y.danger - x.danger);
    return { a: 'talk', who: p.id, at: to.w.id };
  }
  return null;
}

/** The next thing a sensible player would do. Never looks at dice that are still to be rolled. */
export function sensible(s: GameState): BattleAct {
  const c = s.field?.clash, b = c?.battle; if (!c || !b || c.over) return { a: 'end' };
  const up = standing(b).sort((x, y) => byId(s, x.id)!.hp - byId(s, y.id)!.hp), away = retreats(s);
  if (away) {
    const gone = up.find(p => WAY_OUT.includes(p.at) && (!lying(b).length || up.length > 1 && (p.carries || !lying(b).some(q => steps(p.at, q.at) <= 1))));
    if (gone) return { a: 'leave', who: gone.id };
  }
  const burdened = away ? undefined : up.find(q => q.carries); if (burdened) return { a: 'drop', who: burdened.id };
  const p = up.find(q => q.actions > 0); if (!p) return { a: 'end' };
  const role = ability(s, p); if (role) return role;
  if (away) { const act = home(s, p); if (act) return act; }
  else { const to = advance(s, p); if (to >= 0) return { a: 'move', who: p.id, to }; }
  if (p.carries) return { a: 'duck', who: p.id };
  const shot = bestShot(s, p, p.at);
  return shot && shot.chance >= THINK.shoot ? { a: 'shoot', who: p.id, at: shot.at } : { a: 'watch', who: p.id };
}

/** Plays to the end. `seen` is told everything. */
export function playOut(s: GameState, seen?: (a: BattleAct, e: BattleEvent[]) => void): void {
  while (s.field?.clash?.battle && !s.field.clash.over) {
    const act = sensible(s), r = playBattle(s, act);
    if (!r.ok) throw new Error(`${r.why} ${JSON.stringify(act)}`);
    seen?.(act, r.events ?? []);
  }
}
