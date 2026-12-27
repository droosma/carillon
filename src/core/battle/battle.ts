// A battle on the field: who stands where, whose turn it is, two actions each. It belongs to a fight and is kept in it.
import { BAL } from '../../content/balance.ts';
import { LAST_WORDS } from '../../content/foes.ts';
import { closeFight, teamOf } from '../field.ts';
import { able, byId } from '../people.ts';
import { pick } from '../rng.ts';
import { fill } from '../text.ts';
import type { Band, Battle, Clash, Fighter, GameState, Reply } from '../types.ts';
import { makeField, OUR_START, path, reach, theirStart } from './field.ts';
import { shoot } from './shots.ts';

export type BattleAct = { a: 'move'; who: string; to: number } | { a: 'shoot'; who: string; at: string } | { a: 'end' };
/** What happened, in order, for the picture. */
export type BattleEvent = { e: 'move'; who: string; path: number[] } | { e: 'turn'; side: 'ours' | 'theirs'; turn: number }
  | { e: 'shot'; who: string; at: string; band: Band; hurt: number } | { e: 'down'; who: string } | { e: 'resolve'; left: number; lost: number } | { e: 'over'; how: Clash['over'] };
export type Played = Reply & { events?: BattleEvent[] };

const ACTIONS = 2;
const no = (why: string): Reply => ({ ok: false, why });

/** Lead the fight that is about to begin. */
export function lead(s: GameState): Reply {
  const f = s.field, c = f?.clash; if (!f || !c || f.step !== 'clash' || c.over) return no('There is no fight.');
  if (c.battle) return no('This one is already led on the ground.');
  if (c.place !== 'field' || c.foe !== 'bailiffs') return no('Only a fight with wardens on a planet can be led.');
  if (c.round !== 1 || c.last !== null) return no('The fight has already begun.');
  const team = f.team.map(id => byId(s, id)).filter(p => !!p && p.state !== 'dead' && p.state !== 'missing').map(p => p!), up = able(team), look = s.worlds[f.world].planets[f.planet].look, field = makeField(look), wardens = up.length + BAL.battle.more;
  const ours = team.map((p, i): Fighter => ({ id: p.id, side: 'ours', at: OUR_START[i], ...(up.includes(p) ? { actions: ACTIONS } : { actions: 0, out: 'down' }) }));
  const theirs = theirStart(field, look, wardens).map((at, i): Fighter => ({ id: `foe${i + 1}`, side: 'theirs', at, actions: ACTIONS, hp: BAL.battle.health, ...(i === 0 ? { head: true } : {}) }));
  const resolve = c.full + BAL.battle.perFoe * wardens;
  c.battle = { field, who: [...ours, ...theirs], turn: 1, resolve, full: resolve };
  return { ok: true };
}

const onField = (p: Fighter): boolean => !p.out || p.out === 'down';

function movesOf(b: Battle, p: Fighter): Map<number, number> {
  const out = new Map<number, number>(); if (p.out || p.actions < 1) return out;
  const others = b.who.filter(q => q !== p && onField(q)), taken = new Set(others.map(q => q.at)), shut = new Set(others.filter(q => q.side !== p.side).map(q => q.at));
  for (const [i, n] of reach(b.field, p.at, BAL.battle.move * p.actions, i => !shut.has(i))) if (n > 0 && !taken.has(i)) out.set(i, Math.ceil(n / BAL.battle.move));
  return out;
}
/** Where this one can go now, and for how many actions: 1 or 2. */
export function moves(s: GameState, id: string): Map<number, number> {
  const b = s.field?.clash?.battle, p = b?.who.find(q => q.id === id); return b && p ? movesOf(b, p) : new Map();
}

type Act<A extends BattleAct['a']> = (b: Battle, act: Extract<BattleAct, { a: A }>, s: GameState) => Played;

const move: Act<'move'> = (b, act) => {
  const p = b.who.find(q => q.id === act.who && q.side === 'ours'); if (!p) return no('Nobody of ours by that name is here.');
  if (p.out) return no('They are not on their feet.'); if (p.actions < 1) return no('They have no actions left.');
  const cost = movesOf(b, p).get(act.to); if (cost === undefined) return no('They cannot get there.');
  const shut = new Set(b.who.filter(q => q.side !== p.side && onField(q)).map(q => q.at)), way = path(b.field, p.at, act.to, i => !shut.has(i));
  p.at = act.to; p.actions -= cost;
  return { ok: true, events: [{ e: 'move', who: p.id, path: way }] };
};

/** A side begins its turn: heads come up, and whoever was pinned has one action less. */
function begin(b: Battle, side: Fighter['side']): void {
  for (const p of b.who) if (p.side === side) { p.actions = p.out ? 0 : ACTIONS - (p.pinned ? 1 : 0); delete p.pinned; delete p.ducked; }
}

const end: Act<'end'> = b => {
  const events: BattleEvent[] = [{ e: 'turn', side: 'theirs', turn: b.turn }];
  begin(b, 'theirs');
  b.turn++; begin(b, 'ours');
  events.push({ e: 'turn', side: 'ours', turn: b.turn });
  return { ok: true, events };
};

const shot: Act<'shoot'> = (_, act, s) => shoot(s, act.who, act.at);

const ACTS: { [A in BattleAct['a']]: Act<A> } = { move, shoot: shot, end };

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
