// The stagehand of a battle. The rules have decided everything already; this shows what happened, one thing after the other, and keeps
// the grid and the camera in step. docs/BATTLES.md, "The first battle, in full".
import { sound } from '../audio/sound.ts';
import { moves, type BattleEvent } from '../core/battle/battle.ts';
import { next, onField as stillThere, wayOf } from '../core/battle/field.ts';
import { targets, theirChance } from '../core/battle/shots.ts';
import { coveredBy, sees } from '../core/battle/sight.ts';
import { standing } from '../core/field.ts';
import { byId } from '../core/people.ts';
import type { Battle, Fighter, GameState } from '../core/types.ts';
import { modelsFor } from '../view/figures.ts';
import { BLADES } from '../view/gate-shape.ts';
import type { Mark } from '../view/grid.ts';
import type { Place } from '../view/squad.ts';
import { settings } from './session.ts';
import { act1, groundOf, pause, skyOf, theatre } from './stage.ts';

/** In milliseconds. */
const PACE = { hex: 160, shot: 700, down: 900, run: 1400, leave: 1600, lift: 900, drop: 300, talk: 2200, patch: 2000, blade: 700, broken: 1100, charge: 1900, pulse: 1600, between: 250, calm: 200 };
/** A whole turn of theirs is over in this time, a little under 8 seconds. */
const LONGEST = 7600;

let shown: Battle | null = null;
/** Where each of them stands in the picture, which is behind the rules while events are being shown. */
const where = new Map<string, number>();
let queue: Promise<void> = Promise.resolve();
let waiting = 0, dropped = 0;
/** How many are on their way into the gate. It is lit as long as there is one. */
let leaving = 0;

/** Is a battle on the screen? */
export const onField = (s: GameState): boolean => !!s.field?.clash?.battle;
export const showingField = (s: GameState): boolean => !!theatre.battle && shown === s.field?.clash?.battle;
/** The battle is not to be shown any longer. Says whether there was one. */
export function forgetField(): boolean { const had = !!shown; shown = null; where.clear(); return had; }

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
  if (!onField(s)) return;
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
function play(b: Battle, e: BattleEvent, long: number): void {
  const { squad } = theatre.battle!, look = (id: string): void => { const at = where.get(id); if (at !== undefined) theatre.follow(at); };
  squad.calm = settings.calm;
  switch (e.e) {
    case 'move': { const end = e.path[e.path.length - 1]; where.set(e.who, end); theatre.follow(end); sound.step(); void squad.walk(e.who, e.path, long / 1000); return; }
    case 'shot': look(e.at); void squad.shoot(e.who, e.at, e.hurt > 0); return;
    case 'down': look(e.who); void squad.fall(e.who); return;
    case 'duck': squad.duck(e.who, true); return;
    case 'watch': squad.watch(e.who, true); return;
    case 'turn': for (const p of b.who) if (p.side === e.side) { squad.duck(p.id, false); squad.watch(p.id, false); } return;
    case 'over': if (e.how === 'won' || e.how === 'talked') void squad.run(b.who.filter(p => p.out === 'ran').map(p => p.id)); return;
    case 'resolve': return;
    case 'talk': look(e.at); void squad.talk(e.who, e.at); return;
    case 'patch': look(e.whom); void squad.treat(e.who, e.whom); return;
    case 'blade': theatre.follow(b.field.blade); void squad.hit(e.who, b.field.blade); if (!e.left) theatre.breakBlade(); return;
    case 'leave': {
      look(e.who); theatre.land.dial(BLADES, true); leaving++;
      void squad.leave(e.who).then(() => { if (!--leaving && shown === b) theatre.land.dial(0, false); });
      return;
    }
    case 'lift': look(e.who); void squad.lift(e.who, e.whom); return;
    case 'drop': look(e.who); squad.drop(e.who); return;
    case 'charge': theatre.follow(e.to); void squad.throwAt(e.who, e.to, () => { theatre.clearCover(e.gone); squad.flinch(e.hurt); }); return;
    case 'pulse': look(e.who); void squad.pulse(e.who, () => squad.flinch(e.hit)); return;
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
  let cut = false;
  try {
    for (let i = 0; i < list.length; i++) {
      const { wait, long } = times[i];
      if (wait && (cut = await pause(wait))) break;
      if (gone()) return;
      play(b, list[i], long);
      if (long && (cut = await pause(long))) break;
    }
    if (gone()) return;
    // somebody is in a hurry: everything is where it belongs, at once
    if (cut) { dropped++; setField(s); }
    else if (waiting === 1) verify(s, b);
  } catch (e) {
    dropped++; forgetField();
    throw e;
  }
}

/** Show what happened, one after the other. The screen waits (`ui.busy`) until it is over; a click or a key makes the rest go by at once. */
export async function showEvents(s: GameState, list: BattleEvent[]): Promise<void> {
  if (!onField(s)) return;
  const b = s.field!.clash!.battle!;
  if (!showingField(s)) { setField(s); return; }
  await act1(() => {
    const asked = dropped; waiting++;
    const done = queue.then(() => (asked === dropped ? perform(s, b, list) : undefined)).finally(() => { waiting--; });
    queue = done.catch(() => {});
    return done;
  });
}

/** Low or tall on each side of a hexagon, in the order of the directions. */
const around = (b: Battle, hex: number): (0 | 1 | 2)[] => next(hex).map(n => (n < 0 ? 0 : b.field.kind[n]));

/** What the grid says now: the reach of who is chosen, who can be shot at, the way there, the shields where the pointer is or in the way of the shot. */
export function mark(s: GameState, chosen: string, hover: number, aiming: string | null, blown = -1, shot = false): void {
  const view = theatre.battle, c = s.field?.clash, b = c?.battle; if (!view || !b) return;
  const p = c.over ? undefined : b.who.find(q => q.id === chosen && q.side === 'ours' && !q.out), marks: Mark[] = b.field.kind.map(() => 'none');
  const reach = p ? moves(s, p.id) : new Map<number, number>(), open = hover >= 0 && b.field.kind[hover] === 0;
  for (const [hex, cost] of reach) marks[hex] = cost === 1 ? 'near' : 'far';
  if (p) for (const t of targets(s, p.id)) marks[b.who.find(q => q.id === t.at)!.at] = 'aim';
  const hit = (foe: Fighter): boolean => theirChance(s, foe.at, p!.id, hover).chance > 0;
  if (p && reach.has(hover) && b.who.some(q => q.side === 'theirs' && !q.out && hit(q))) marks[hover] = 'danger';
  if (blown >= 0) for (const hex of [blown, ...next(blown)]) if (hex >= 0) marks[hex] = 'danger';
  view.grid.show(marks, hover, p ? p.at : -1);
  view.grid.way(p && reach.has(hover) ? wayOf(b, p, hover) : []);
  const target = p && b.who.find(q => q.id === aiming && !q.out);
  if (shot && target && !reach.has(hover)) view.grid.shields(target.at, around(b, target.at), coveredBy(b.field, target.at, p.at));
  else view.grid.shields(open ? hover : -1, open ? around(b, hover) : []);
  view.grid.line(target ? p.at : -1, target ? target.at : -1, !!target && sees(b.field, p.at, target.at));
}
