// A battle on the field: who stands where, whose turn it is, two actions each. It belongs to a fight and is kept in it.
import { BAL } from '../../content/balance.ts';
import { LAST_WORDS } from '../../content/foes.ts';
import { closeFight, thereOf } from '../field.ts';
import { able } from '../people.ts';
import { pick } from '../rng.ts';
import { fill } from '../text.ts';
import type { Band, Battle, Change, Clash, Fighter, GameState, Reply } from '../types.ts';
import { makeField, movesOf, OUR_START, theirStart, wayOf } from './field.ts';
import { theirTurn } from './foes.ts';
import { BLADE_BROKEN, leave, lift, setDown } from './gate.ts';
import { charge, noise, pulse } from './loud.ts';
import { duck, keepWatch, ready, stride, upright, walkOn } from './ready.ts';
import { shoot } from './shots.ts';
import { patch, settle, talk } from './words.ts';

export type BattleAct = { a: 'move'; who: string; to: number } | { a: 'shoot'; who: string; at: string }
  | { a: 'talk'; who: string; at: string } | { a: 'patch'; who: string; whom: string }
  | { a: 'charge'; who: string; to: number } | { a: 'pulse'; who: string }
  | { a: 'duck'; who: string } | { a: 'watch'; who: string } | { a: 'leave'; who: string } | { a: 'lift'; who: string; whom: string } | { a: 'drop'; who: string } | { a: 'end' };
/** What happened, in order, for the picture. */
export type BattleEvent = { e: 'move'; who: string; path: number[] } | { e: 'turn'; side: 'ours' | 'theirs'; turn: number }
  | { e: 'shot'; who: string; at: string; band: Band; hurt: number; /** Theirs only: it went close by, and that was a strain. */ near?: true; /** Fired by somebody who keeps watch. */ watch?: true; /** The suit took it. */ suit?: true; rally?: true } | { e: 'down'; who: string }
  | { e: 'talk'; who: string; at: string; band: Band } | { e: 'patch'; who: string; whom: string; band: Band }
  | { e: 'charge'; who: string; to: number; gone: number[]; hurt: string[]; /** Whose suit took it. */ suits: string[]; rallied?: string[] } | { e: 'pulse'; who: string; hit: string[] }
  | { e: 'blade'; who: string; left: number } | { e: 'leave'; who: string; with?: string } | { e: 'lift' | 'drop'; who: string; whom: string } | { e: 'duck' | 'watch'; who: string } | { e: 'resolve'; left: number; lost: number } | { e: 'over'; how: Clash['over'] };
export type Played = Reply & { events?: BattleEvent[] };

const ACTIONS = 2;
const no = (why: string): Reply => ({ ok: false, why });

/** Why the fight cannot be led, or nothing. */
function barred(s: GameState): string {
  const f = s.field, c = f?.clash; if (!f || !c || f.step !== 'clash' || c.over) return 'There is no fight.';
  if (c.battle) return 'This one is already led on the ground.';
  if (c.place !== 'field' || c.foe !== 'bailiffs') return 'Only a fight with wardens on a planet can be led.';
  return c.round !== 1 || c.last !== null ? 'The fight has already begun.' : '';
}

export const canLead = (s: GameState): boolean => !barred(s);

/** Lead the fight that is about to begin. */
export function lead(s: GameState): Reply {
  const why = barred(s); if (why) return no(why);
  const f = s.field!, c = f.clash!, team = thereOf(s).filter(p => p.state !== 'dead' && p.state !== 'missing'), up = able(team), look = s.worlds[f.world].planets[f.planet].look, field = makeField(look), wardens = up.length + BAL.battle.more;
  const ours = team.map((p, i): Fighter => ({ id: p.id, side: 'ours', at: OUR_START[i], ...(up.includes(p) ? { actions: ACTIONS, suit: BAL.battle.suit } : { actions: 0, out: 'down' }) }));
  const theirs = theirStart(field, look, wardens).map((at, i): Fighter => ({ id: `foe${i + 1}`, side: 'theirs', at, actions: ACTIONS, hp: BAL.battle.health, ...(i === 0 ? { head: true } : {}) }));
  const resolve = c.full + BAL.battle.perFoe * wardens;
  c.battle = { field, who: [...ours, ...theirs], turn: 1, blade: c.blade ? BAL.battle.blade : c.blade ?? null, resolve, full: resolve };
  return { ok: true };
}

/** Where this one can go now, and for how many actions: 1 or 2. */
export function moves(s: GameState, id: string): Map<number, number> {
  const b = s.field?.clash?.battle, p = b?.who.find(q => q.id === id); return b && p ? movesOf(b, p, stride(s, p)) : new Map();
}

type Act<A extends BattleAct['a']> = (b: Battle, act: Extract<BattleAct, { a: A }>, s: GameState) => Played;

const move: Act<'move'> = (b, act, s) => {
  const p = ready(b, act.who); if (typeof p === 'string') return no(p);
  const cost = movesOf(b, p, stride(s, p)).get(act.to); if (cost === undefined) return no('They cannot get there.');
  const way = wayOf(b, p, act.to);
  p.actions -= cost;
  return { ok: true, events: walkOn(s, p, way) };
};

const cower: Act<'duck'> = (b, act) => {
  const p = ready(b, act.who); return typeof p === 'string' ? no(p) : { ok: true, events: duck(p) };
};

const guard: Act<'watch'> = (b, act, s) => {
  const p = ready(b, act.who); if (typeof p === 'string') return no(p);
  return p.carries ? no('Their hands are full.') : { ok: true, events: keepWatch(s, p) };
};

const through: Act<'leave'> = (b, act, s) => {
  const p = upright(b, act.who); return typeof p === 'string' ? no(p) : leave(s, p);
};

const pickUp: Act<'lift'> = (b, act) => {
  const p = ready(b, act.who); return typeof p === 'string' ? no(p) : lift(b, p, act.whom);
};

const putDown: Act<'drop'> = (b, act) => {
  const p = upright(b, act.who); if (typeof p === 'string') return no(p);
  return p.carries ? { ok: true, events: setDown(b, p) } : no('They are not carrying anybody.');
};

/** A side begins its turn: heads come up, and whoever was pinned has one action less. */
function begin(b: Battle, side: Fighter['side']): void {
  for (const p of b.who) if (p.side === side) { p.actions = p.out ? 0 : ACTIONS - (p.pinned ? 1 : 0); delete p.pinned; delete p.ducked; delete p.watch; }
}

const end: Act<'end'> = (b, _, s) => {
  const c = s.field!.clash!, events: BattleEvent[] = [{ e: 'turn', side: 'theirs', turn: b.turn }];
  begin(b, 'theirs'); settle(b);
  events.push(...theirTurn(s));
  if (!c.over && b.turn >= BAL.battle.turns) { c.over = 'driven'; events.push({ e: 'over', how: c.over }); }
  if (c.over) return { ok: true, events };
  b.turn++; begin(b, 'ours');
  events.push({ e: 'turn', side: 'ours', turn: b.turn });
  return { ok: true, events };
};

const shot: Act<'shoot'> = (_, act, s) => shoot(s, act.who, act.at);
const speak: Act<'talk'> = (_, act, s) => talk(s, act.who, act.at);
const mend: Act<'patch'> = (_, act, s) => patch(s, act.who, act.whom);

const blow: Act<'charge'> = (_, act, s) => charge(s, act.who, act.to);
const ring: Act<'pulse'> = (_, act, s) => pulse(s, act.who);

const ACTS: { [A in BattleAct['a']]: Act<A> } = { move, shoot: shot, talk: speak, patch: mend, charge: blow, pulse: ring, duck: cower, watch: guard, leave: through, lift: pickUp, drop: putDown, end };

export function why(s: GameState, act: BattleAct): string {
  const r = playBattle(structuredClone(s), act); return r.ok ? '' : r.why;
}

/** A battle that is over says what happened last, and then everything follows as after a quick fight. */
export function endBattle(s: GameState, who = ''): void {
  const c = s.field?.clash; if (!c || !c.over) return;
  const team = thereOf(s), lead = team.find(p => p.id === who) ?? able(team)[0] ?? team[0], line = pick(s, LAST_WORDS[c.over]);
  const broken: Change[] = c.battle?.blade === 0 ? [{ text: BLADE_BROKEN, tone: 'bad', kind: 'blade' }] : [];
  c.last = { lead: lead.id, text: fill(line, { lead }), lines: [line], who: { lead: lead.id }, changes: [...noise(c), ...broken] };
  closeFight(s);
}

export function playBattle(s: GameState, act: BattleAct): Played {
  const c = s.field?.clash, b = c?.battle; if (!c || !b || c.over) return no('There is no battle.');
  const played = (ACTS[act.a] as Act<BattleAct['a']>)(b, act, s); if (c.over) endBattle(s, 'who' in act ? act.who : '');
  return played;
}
