// The stagehand of a battle. The rules have decided everything already; this shows what happened, one thing after the other, and keeps
// the grid and the camera in step. docs/BATTLES.md, "The first battle, in full".
import { sound } from '../audio/sound.ts';
import { moves, type BattleEvent } from '../core/battle/battle.ts';
import { next, onField as stillThere, wayOf } from '../core/battle/field.ts';
import { targets, theirChance } from '../core/battle/shots.ts';
import { coveredBy, sees } from '../core/battle/sight.ts';
import { standing } from '../core/field.ts';
import { byId } from '../core/people.ts';
import { BAL } from '../content/balance.ts';
import type { Battle, Fighter, GameState } from '../core/types.ts';
import { modelsFor } from '../view/figures.ts';
import { BLADES } from '../view/gate-shape.ts';
import type { Mark } from '../view/grid.ts';
import type { Place } from '../view/squad.ts';
import { game, onBefore, redraw, settings, type Ui } from './session.ts';
import { act1, groundOf, pause, skyOf, theatre } from './stage.ts';

/** In milliseconds. */
const PACE = { hex: 160, shot: 700, down: 900, run: 1400, leave: 1600, lift: 900, drop: 300, talk: 2200, patch: 2000, blade: 700, broken: 1100, charge: 1900, pulse: 1600, between: 250, calm: 200 };
/** LONGEST is the most that is scheduled for a turn of theirs. On top of that, each event waits for its picture, at most PATIENCE. */
const LONGEST = 7600;
const PATIENCE = 3000;

let shown: Battle | null = null;
/** Where each of them stands in the picture, which is behind the rules while events are being shown. */
const where = new Map<string, number>();
let queue: Promise<void> = Promise.resolve();
let waiting = 0, dropped = 0;
/** How many are on their way into the gate. It is lit as long as there is one. */
let leaving = 0;

export interface Seen { turn: number; side: 'ours' | 'theirs'; resolve: number; blade: number | null; who: Record<string, { hp: number; strain: number; actions: number; /** Ours only: hits the suit still takes. */ suit?: number; out?: Fighter['out'] }> }

let told: Seen | null = null, toldOf: Battle | null = null, held: Seen | null = null;

function asRules(s: GameState): Seen {
  const b = s.field!.clash!.battle!;
  return { turn: b.turn, side: 'ours', resolve: b.resolve, blade: b.blade, who: Object.fromEntries(b.who.map(p => {
    const c = p.side === 'ours' ? byId(s, p.id)! : null;
    return [p.id, { hp: c ? c.hp : p.hp!, strain: c?.strain ?? 0, actions: p.actions, ...(c ? { suit: p.suit ?? 0 } : {}), ...(p.out ? { out: p.out } : {}) }];
  })) };
}
export const seen = (s: GameState): Seen => (told && toldOf === s.field?.clash?.battle ? told : asRules(s));
onBefore(c => { if (c.do === 'battle' && inBattle(game())) held = asRules(game()); });

function tell(s: GameState, b: Battle, e: BattleEvent): void {
  const t = told!, of = (id: string) => t.who[id], rules = (id: string): Fighter => b.who.find(p => p.id === id)!;
  const out = (id: string, how: Fighter['out']): void => { Object.assign(of(id), { out: how, actions: 0 }); };
  const actor = 'who' in e && e.e !== 'down' && !(e.e === 'shot' && e.watch) ? rules(e.who) : undefined;
  if (actor?.side === 'ours' && t.side === 'ours' && actor.out !== 'down') of(actor.id).actions = actor.actions;
  switch (e.e) {
    case 'turn':
      t.turn = e.turn; t.side = e.side;
      if (e.side === 'ours') for (const p of b.who) if (p.side === 'ours' && !of(p.id).out) of(p.id).actions = p.actions;
      return;
    case 'shot':
      of(e.at).hp -= e.hurt;
      if (e.suit) of(e.at).suit!--;
      if (e.near) of(e.at).strain = Math.min(BAL.strain.max, of(e.at).strain + 1);
      return;
    case 'charge': for (const id of e.hurt) of(id).hp--; for (const id of e.suits) of(id).suit!--; return;
    case 'patch': of(e.whom).hp = byId(s, e.whom)!.hp; return;
    case 'talk': of(e.who).strain = byId(s, e.who)!.strain; return;
    case 'resolve': t.resolve = e.left; return;
    case 'blade': t.blade = e.left; return;
    case 'down': out(e.who, 'down'); return;
    case 'lift': out(e.whom, 'carried'); return;
    case 'drop': out(e.whom, 'down'); return;
    case 'leave': out(e.who, 'left'); if (e.with) out(e.with, 'left'); return;
    case 'over': if (e.how === 'won' || e.how === 'talked') for (const p of b.who) if (p.out === 'ran') out(p.id, 'ran'); return;
    case 'move': case 'duck': case 'watch': case 'pulse': return;
  }
  const never: never = e;
  return never;
}

/** Is a battle on the screen? */
export const inBattle = (s: GameState): boolean => !!s.field?.clash?.battle;
export const showingField = (s: GameState): boolean => !!theatre.battle && shown === s.field?.clash?.battle;
/** The battle is not to be shown any longer. Says whether there was one. */
export function forgetField(): boolean { const had = !!shown; shown = null; told = held = null; where.clear(); return had; }

function places(s: GameState, b: Battle): Place[] {
  const models = modelsFor(s.field!.clash!.foe), theirs = b.who.filter(p => p.side === 'theirs');
  return b.who.filter(p => stillThere(p) || p.out === 'carried').map(p => ({ id: p.id, side: p.side, hex: p.at, model: p.side === 'ours' ? byId(s, p.id)! : models[theirs.indexOf(p) % models.length], down: !!p.out, ducked: !!p.ducked, ...(p.head ? { head: true } : {}), ...(p.carries ? { carries: p.carries } : {}) }));
}

/** Cover and watch as the rules have them now. */
function stances(b: Battle): void {
  const { squad } = theatre.battle!;
  for (const p of b.who) if (!p.out) { squad.duck(p.id, !!p.ducked); squad.watch(p.id, !!p.watch); }
}

/** Show the battle as it is now, without anything happening: after loading, and when it begins. */
export function setField(s: GameState): void {
  if (!inBattle(s)) return;
  const b = s.field!.clash!.battle!;
  if (!showingField(s)) {
    const p = standing(s);
    skyOf(p); theatre.toBattle({ ...groundOf(s, p), field: b.field }); shown = b;
  }
  const { squad } = theatre.battle!;
  squad.calm = settings.calm; squad.place(places(s, b)); stances(b);
  if (b.blade === 0) theatre.breakBlade();
  theatre.clearCover(b.field.kind.flatMap((k, i) => (k ? [] : [i])));
  where.clear(); for (const q of b.who) where.set(q.id, q.at);
  mark(s, '', -1, null);
}

/** Who does something in this event, for the breath between two of them. A shot from a watch is not a turn of its own. */
const actor = (e: BattleEvent): string => ('who' in e && e.e !== 'down' && !(e.e === 'shot' && e.watch) ? e.who : '');

/** How long it takes to see an event. */
function lasts(e: BattleEvent): number {
  switch (e.e) {
    case 'move': return PACE.hex * (e.path.length - 1);
    case 'over': return e.how === 'won' || e.how === 'talked' ? PACE.run : 0;
    case 'blade': return e.left ? PACE.blade : PACE.broken;
    case 'shot': case 'down': case 'leave': case 'lift': case 'drop': case 'talk': case 'patch': case 'charge': case 'pulse': return PACE[e.e];
    default: return 0;
  }
}

/** How long each event is given, and how long one waits before it. */
function timing(list: BattleEvent[]): { wait: number; long: number }[] {
  let last = '', theirs = false;
  const out = list.map(e => {
    if (e.e === 'turn') { theirs = e.side === 'theirs'; last = ''; }
    const who = actor(e), another = !!who && !!last && who !== last; if (who) last = who;
    if (settings.calm) return { wait: another ? PACE.calm : 0, long: 0 };
    return { wait: another && theirs ? PACE.between : 0, long: lasts(e) };
  });
  const total = out.reduce((n, t) => n + t.wait + t.long, 0), share = settings.calm ? 1 : Math.min(1, LONGEST / total);
  return out.map(t => ({ wait: t.wait * share, long: t.long * share }));
}

/** Put one event into the picture. */
function play(b: Battle, e: BattleEvent, long: number, lands: () => void): Promise<void> | void {
  const { squad } = theatre.battle!, look = (id: string): void => { const at = where.get(id); if (at !== undefined) theatre.follow(at); };
  squad.calm = settings.calm;
  switch (e.e) {
    case 'move': { const end = e.path[e.path.length - 1]; where.set(e.who, end); theatre.follow(end); sound.step(); return squad.walk(e.who, e.path, long / 1000); }
    case 'shot': { look(e.at); const shot = squad.shoot(e.who, e.at, e.hurt > 0 || !!e.suit || !!e.rally, lands, !!e.suit); return e.rally ? shot.then(() => squad.stumble(e.at)) : shot; }
    case 'down': look(e.who); return squad.fall(e.who);
    case 'duck': squad.duck(e.who, true); return;
    case 'watch': squad.watch(e.who, true); return;
    case 'turn': for (const p of b.who) if (p.side === e.side) { squad.duck(p.id, false); squad.watch(p.id, false); } return;
    case 'over': return e.how === 'won' || e.how === 'talked' ? squad.run(b.who.filter(p => p.out === 'ran').map(p => p.id)) : undefined;
    case 'resolve': return;
    case 'talk': look(e.at); return squad.talk(e.who, e.at);
    case 'patch': look(e.whom); return squad.treat(e.who, e.whom);
    case 'blade': { theatre.follow(b.field.blade); const blow = squad.hit(e.who, b.field.blade); if (!e.left) theatre.breakBlade(); return blow; }
    case 'leave': {
      look(e.who); theatre.land.dial(BLADES, true); leaving++;
      const gone = squad.leave(e.who);
      void gone.then(() => { if (!--leaving && shown === b) theatre.land.dial(0, false); });
      return gone;
    }
    case 'lift': look(e.who); return squad.lift(e.who, e.whom);
    case 'drop': look(e.who); squad.drop(e.who); return;
    case 'charge': theatre.follow(e.to); return squad.throwAt(e.who, e.to, () => { theatre.clearCover(e.gone); squad.flinch(e.hurt); for (const id of e.rallied ?? []) void squad.stumble(id); squad.clang(e.suits, squad.spot(e.to)); lands(); });
    case 'pulse': look(e.who); return squad.pulse(e.who, () => { squad.flinch(e.hit); lands(); });
  }
  const never: never = e;
  return never;
}

/** The rules have the last word: whatever is not where they have it is put there. */
function verify(s: GameState, b: Battle): void {
  const wrong = theatre.battle!.squad.differs(places(s, b));
  if (wrong.length) { console.error(`The picture of the battle differs from the rules: ${wrong.join('; ')}`); setField(s); }
  else { stances(b); mark(s, '', -1, null); }
}

async function perform(s: GameState, b: Battle, list: BattleEvent[]): Promise<void> {
  const times = timing(list), gone = (): boolean => shown !== b;
  let cut = false, late = false;
  try {
    for (let i = 0; i < list.length; i++) {
      const { wait, long } = times[i], e = list[i];
      if (wait && (cut = await pause(wait))) break;
      if (gone()) return;
      let landed = false, over = false;
      const now = told;
      const lands = (): void => { if (!landed && !gone() && told && told === now) { landed = true; tell(s, b, e); redraw(); } };
      const picture = play(b, e, long, lands);
      void picture?.then(() => { over = true; });
      if (long && (cut = await pause(long))) break;
      if (picture) { if ((cut = await pause(PATIENCE, picture))) break; late ||= !over; }
      lands();
    }
    if (gone()) return;
    // somebody is in a hurry: everything is where it belongs, at once
    if (cut) { dropped++; told = null; setField(s); redraw(); }
    else if (late) setField(s);
    else if (waiting === 1) verify(s, b);
  } catch (e) {
    dropped++; forgetField();
    throw e;
  }
}

/** Show what happened, one after the other. The screen waits (`ui.busy`) until it is over; a click or a key makes the rest go by at once. */
export async function showEvents(s: GameState, list: BattleEvent[]): Promise<void> {
  if (!inBattle(s)) return;
  const b = s.field!.clash!.battle!;
  if (!showingField(s)) { setField(s); return; }
  if (toldOf !== b) told = null;
  told ??= held ?? asRules(s); toldOf = b; held = null;
  await act1(() => {
    const asked = dropped; waiting++;
    const done = queue.then(() => (asked === dropped ? perform(s, b, list) : undefined)).finally(() => { if (!--waiting) told = null; });
    queue = done.catch(() => {});
    return done;
  });
}

/** Low or tall on each side of a hexagon, in the order of the directions. */
const around = (b: Battle, hex: number): (0 | 1 | 2)[] => next(hex).map(n => (n < 0 ? 0 : b.field.kind[n]));

/** What the grid says now: the reach of who is chosen, who can be shot at, the way there, the shields where the pointer is or in the way of the shot. */
export function mark(s: GameState, chosen: string, hover: number, aiming: string | null, blown = -1, doing: Ui['battle']['doing'] = ''): void {
  const view = theatre.battle, c = s.field?.clash, b = c?.battle; if (!view || !b) return;
  const p = c.over ? undefined : b.who.find(q => q.id === chosen && q.side === 'ours' && !q.out), marks: Mark[] = b.field.kind.map(() => 'none');
  const reach = p && !doing ? moves(s, p.id) : new Map<number, number>(), open = hover >= 0 && b.field.kind[hover] === 0;
  for (const [hex, cost] of reach) marks[hex] = cost === 1 ? 'near' : 'far';
  if (p) for (const t of targets(s, p.id)) marks[b.who.find(q => q.id === t.at)!.at] = 'aim';
  const hit = (foe: Fighter): boolean => theirChance(s, foe.at, p!.id, hover).chance > 0;
  if (p && reach.has(hover) && b.who.some(q => q.side === 'theirs' && !q.out && hit(q))) marks[hover] = 'danger';
  if (blown >= 0) for (const hex of [blown, ...next(blown)]) if (hex >= 0) marks[hex] = 'danger';
  view.grid.show(marks, hover, p ? p.at : -1);
  view.grid.way(p && reach.has(hover) ? wayOf(b, p, hover) : []);
  const target = p && b.who.find(q => q.id === aiming && !q.out);
  if (doing === 'shoot' && target && !reach.has(hover)) view.grid.shields(target.at, around(b, target.at), coveredBy(b.field, target.at, p.at));
  else view.grid.shields(open ? hover : -1, open ? around(b, hover) : []);
  view.grid.line(target ? p.at : -1, target ? target.at : -1, !!target && sees(b.field, p.at, target.at));
}
