// A battle on the field: who stands where, whose turn it is, two actions each. It belongs to a fight and is kept in it.
import { BAL } from '../../content/balance.ts';
import { LAST_WORDS } from '../../content/foes.ts';
import { closeFight, teamOf } from '../field.ts';
import { able, byId } from '../people.ts';
import { pick } from '../rng.ts';
import { fill } from '../text.ts';
import type { Band, Battle, Clash, Fighter, GameState, Reply } from '../types.ts';
import { makeField, movesOf, OUR_START, theirStart, wayOf } from './field.ts';
import { theirTurn } from './foes.ts';
import { duck, keepWatch, stride, walkOn } from './ready.ts';
import { shoot } from './shots.ts';

export type BattleAct = { a: 'move'; who: string; to: number } | { a: 'shoot'; who: string; at: string }
  | { a: 'duck'; who: string } | { a: 'watch'; who: string } | { a: 'end' };
/** What happened, in order, for the picture. */
export type BattleEvent = { e: 'move'; who: string; path: number[] } | { e: 'turn'; side: 'ours' | 'theirs'; turn: number }
  | { e: 'shot'; who: string; at: string; band: Band; hurt: number; /** Theirs only: it went close by, and that was a strain. */ near?: true; /** Fired by somebody who keeps watch. */ watch?: true } | { e: 'down'; who: string } | { e: 'duck' | 'watch'; who: string } | { e: 'resolve'; left: number; lost: number } | { e: 'over'; how: Clash['over'] };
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
  const f = s.field!, c = f.clash!, team = f.team.map(id => byId(s, id)).filter(p => !!p && p.state !== 'dead' && p.state !== 'missing').map(p => p!), up = able(team), look = s.worlds[f.world].planets[f.planet].look, field = makeField(look), wardens = up.length + BAL.battle.more;
  const ours = team.map((p, i): Fighter => ({ id: p.id, side: 'ours', at: OUR_START[i], ...(up.includes(p) ? { actions: ACTIONS } : { actions: 0, out: 'down' }) }));
  const theirs = theirStart(field, look, wardens).map((at, i): Fighter => ({ id: `foe${i + 1}`, side: 'theirs', at, actions: ACTIONS, hp: BAL.battle.health, ...(i === 0 ? { head: true } : {}) }));
  const resolve = c.full + BAL.battle.perFoe * wardens;
  c.battle = { field, who: [...ours, ...theirs], turn: 1, resolve, full: resolve };
  return { ok: true };
}

/** Where this one can go now, and for how many actions: 1 or 2. */
export function moves(s: GameState, id: string): Map<number, number> {
  const b = s.field?.clash?.battle, p = b?.who.find(q => q.id === id); return b && p ? movesOf(b, p, stride(s, p)) : new Map();
}

type Act<A extends BattleAct['a']> = (b: Battle, act: Extract<BattleAct, { a: A }>, s: GameState) => Played;

/** The one of ours who is asked to do something, or why they cannot. */
function ready(b: Battle, who: string): Fighter | string {
  const p = b.who.find(q => q.id === who && q.side === 'ours'); if (!p) return 'Nobody of ours by that name is here.';
  if (p.out) return 'They are not on their feet.';
  return p.actions < 1 ? 'They have no actions left.' : p;
}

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
  const p = ready(b, act.who); return typeof p === 'string' ? no(p) : { ok: true, events: keepWatch(s, p) };
};

/** A side begins its turn: heads come up, and whoever was pinned has one action less. */
function begin(b: Battle, side: Fighter['side']): void {
  for (const p of b.who) if (p.side === side) { p.actions = p.out ? 0 : ACTIONS - (p.pinned ? 1 : 0); delete p.pinned; delete p.ducked; delete p.watch; }
}

const end: Act<'end'> = (b, _, s) => {
  const c = s.field!.clash!, events: BattleEvent[] = [{ e: 'turn', side: 'theirs', turn: b.turn }];
  begin(b, 'theirs');
  events.push(...theirTurn(s));
  if (!c.over && b.turn >= BAL.battle.turns) { c.over = 'driven'; events.push({ e: 'over', how: c.over }); }
  if (c.over) return { ok: true, events };
  b.turn++; begin(b, 'ours');
  events.push({ e: 'turn', side: 'ours', turn: b.turn });
  return { ok: true, events };
};

const shot: Act<'shoot'> = (_, act, s) => shoot(s, act.who, act.at);

const ACTS: { [A in BattleAct['a']]: Act<A> } = { move, shoot: shot, duck: cower, watch: guard, end };

/** A battle that is over says what happened last, and then everything follows as after a quick fight. */
export function endBattle(s: GameState, who = ''): void {
  const c = s.field?.clash; if (!c || !c.over) return;
  const team = teamOf(s), lead = team.find(p => p.id === who) ?? able(team)[0] ?? team[0], line = pick(s, LAST_WORDS[c.over]);
  c.last = { lead: lead.id, text: fill(line, { lead }), lines: [line], who: { lead: lead.id }, changes: [] };
  closeFight(s);
}

export function playBattle(s: GameState, act: BattleAct): Played {
  const c = s.field?.clash, b = c?.battle; if (!c || !b || c.over) return no('There is no battle.');
  const played = (ACTS[act.a] as Act<BattleAct['a']>)(b, act, s); if (c.over) endBattle(s, 'who' in act ? act.who : '');
  return played;
}
