// The work that goes on by itself: research, building and healing. It follows the real clock, whether the player is looking or not.
// The reactor charges the gate in the same way, but only while somebody is there. Nothing in this file can ever hurt anybody.
import { BAL } from '../content/balance.ts';
import { ROOMS } from '../content/rooms.ts';
import { TOPICS } from '../content/topics.ts';
import { WORKS } from '../content/works.ts';
import { FOES } from '../content/foes.ts';
import { addressCost, addressPoints, calculate } from './address.ts';
import type { TopicDef } from './defs.ts';
import { trainingTime, trainSecond } from './training.ts';
import { working } from './ground.ts';
import { incomeOf, nextWindow, windowsFor, windowsMost } from './income.ts';
import { learn, studying } from './life.ts';
import { hearCoda } from './map.ts';
import { sum } from './mods.ts';
import { bedTime, clamp, strain } from './people.ts';
import { buildingsOf } from './purpose.ts';
import { note } from './text.ts';
import { now, WEEK } from './time.ts';
import type { BiomeId, GameState, News, Target, TopicId, World } from './types.ts';

const EPS = 1e-6;
/** Says that something happened. `call`: somebody should look at it. */
export type Tell = (text: string, tone: News['tone'], kind: string, more?: { call?: boolean; to?: Target; face?: string }) => void;
/** What a second of work is worth now. Worked out again whenever something is finished. */
export interface Pace { insight: number; ease: number; windows: number; most: number; study: [BiomeId, number][] }
export const paceOf = (s: GameState): Pace => ({ insight: incomeOf(s, 'insight') / WEEK, ease: (1 + sum(s, 'rest')) / WEEK, windows: windowsFor(s) / BAL.openings.charge, most: windowsMost(s), study: studying(s) });

// ---- research ------------------------------------------------------------------------------------------------------
export const topicCost = (id: TopicId): number => { const d = TOPICS[id] as TopicDef; return (d.life ? BAL.life.study : BAL.study)[d.tier - 1]; };
/** Research that nobody has used yet, with the part of a point that is not whole. */
const inHand = (s: GameState): number => s.res.insight + (s.part.insight ?? 0);
function putHand(s: GameState, v: number): void { const whole = Math.floor(Math.max(0, v) + EPS); s.res.insight = whole; s.part.insight = Math.max(0, v - whole); }
/** One project done: what it brings, and room for the next one. */
function finish(s: GameState, id: TopicId): void {
  const over = Math.max(0, (s.study.points[id] ?? 0) - topicCost(id)); delete s.study.points[id]; s.study.done.push(id); s.study.current = null;
  for (const k of (TOPICS[id] as TopicDef).kits ?? []) if (!s.kits.includes(k)) s.kits.push(k);
  if (over > 0) putHand(s, inHand(s) + over); s.mandate = clamp(s.mandate + BAL.mandate.topic); note(s, `Project complete: ${TOPICS[id].name}.`, 'base');
  if (id === 'long_ring' && hearCoda(s)) note(s, 'One more signal, and it does not come from our galaxy.', 'story');
}
/** One second of research. What comes in goes to work at once; what lies in store is worked through a little faster than that. True when something was finished. */
function research(s: GameState, p: Pace, tell: Tell, idle: boolean): boolean {
  const line = s.computer.list.length > 0, id = s.study.current; if (!line && !id) { if (!idle && p.insight > 0) putHand(s, inHand(s) + p.insight); return false; }
  const store = Math.min(inHand(s), BAL.clock.pour); if (store > 0) putHand(s, inHand(s) - store);
  const all = p.insight + store, give = line ? (id ? (all * s.computer.share) / 100 : all) : 0; let rest = all - give, done = false;
  if (give > 0) { const c = calculate(s, give); rest += c.left; for (const w of c.found) { done = true; tell(`Address calculated: ${w.name}`, 'good', 'chord', { call: true, to: { to: 'world', world: w.i } }); } }
  if (!id) { if (rest > 0) putHand(s, inHand(s) + rest); return done; }
  s.study.points[id] = (s.study.points[id] ?? 0) + rest;
  if (s.study.points[id]! >= topicCost(id) - EPS) { finish(s, id); done = true; tell(`Project complete: ${TOPICS[id].name}. ${TOPICS[id].gives}`, 'good', 'insight', { call: true, to: { to: 'research' } }); }
  return done;
}

// ---- how long it takes ------------------------------------------------------------------------------------------------
/** What the labs would be doing: projects one after the other, and the addresses in line. */
export interface Agenda { topics?: TopicId[]; /** Add this signal at the end of the line, if it is not in it yet. */ signal?: World }
export interface Forecast { /** Seconds until each project is known. */ topics: Map<TopicId, number>; /** Seconds until each address in line is known. */ signals: Map<number, number>; }
/** Plays research forward from one completion to the next, at the present rate. Never touches the game. */
export function forecast(s: GameState, a: Agenda = {}): Forecast {
  const rate = incomeOf(s, 'insight') / WEEK, topics = new Map<TopicId, number>(), signals = new Map<number, number>(), todo = (a.topics ?? (s.study.current ? [s.study.current] : [])).map(id => ({ id, left: Math.max(0, topicCost(id) - (s.study.points[id] ?? 0)) }));
  const list = s.computer.list.map(i => s.worlds[i]); if (a.signal && !list.includes(a.signal)) list.push(a.signal); const line = list.map(w => ({ i: w.i, left: Math.max(0, addressCost(s, w) - addressPoints(s, w)) }));
  let t = 0, store = inHand(s);
  for (let guard = 0; guard < 80 && (todo.length || line.length); guard++) {
    const all = Math.max(0, rate) + (store > EPS ? Math.min(BAL.clock.pour, store) : 0); if (all <= EPS / 10) break;
    const toLine = line.length ? (todo.length ? (all * s.computer.share) / 100 : all) : 0, toLab = todo.length ? all - toLine : 0;
    const step = Math.max(0, Math.min(store > EPS ? store / BAL.clock.pour : Infinity, toLine > 0 ? line[0].left / toLine : Infinity, toLab > 0 ? todo[0].left / toLab : Infinity));
    t += step; store = Math.max(0, store - step * BAL.clock.pour); if (store <= EPS) store = 0;
    if (toLine > 0) { line[0].left -= step * toLine; if (line[0].left <= EPS) signals.set(line.shift()!.i, Math.max(1, Math.ceil(t - EPS))); }
    if (toLab > 0) { todo[0].left -= step * toLab; if (todo[0].left <= EPS) topics.set(todo.shift()!.id, Math.max(1, Math.ceil(t - EPS))); }
  }
  return { topics, signals };
}
/** Seconds until this project is known, if it were the one we work on now. Infinity when nothing comes in. */
export const topicTime = (s: GameState, id: TopicId): number => forecast(s, { topics: [id] }).topics.get(id) ?? Infinity;
/** Seconds until this address is known: in line where it is, or at the end of the line. */
export const signalTime = (s: GameState, w: World): number => forecast(s, { signal: w }).signals.get(w.i) ?? Infinity;

// ---- everything at once ---------------------------------------------------------------------------------------------------
/** One second of work, everywhere. True when something was finished, so that the pace has to be worked out again.
 *  `idle`: nobody is at the controls. Then only work that was already under way goes on. */
export function labour(s: GameState, p: Pace, tell: Tell, idle = false): boolean {
  let done = research(s, p, tell, idle);
  for (const [b, v] of p.study) if ((s.life[b] ?? 0) < BAL.life.most) { learn(s, b, v); if (s.life[b] === BAL.life.most) done = true; }
  s.rooms.forEach((r, slot) => {
    if (!r) return;
    if (r.left > 0) { if (--r.left === 0) { done = true; tell(`${ROOMS[r.id].name}: operational`, 'good', 'room', { call: true, to: { to: 'slot', slot, room: '' } }); } }
    else if (r.broken > 0 && --r.broken === 0) { done = true; tell(`${ROOMS[r.id].name}: repaired`, 'good', 'room', { to: { to: 'slot', slot, room: '' } }); }
  });
  for (const w of s.worlds) {
    if (w.building > 0 && --w.building === 0) { w.station = 1; if (s.flags.first_outpost === w.i + 1) s.flags.outpost_stands ||= s.week; for (const k of w.planets) if (k.seen) k.known = Math.max(k.known, BAL.works.opening); done = true; tell(`Our outpost on ${w.name} has pressure and a light on. We can build there now`, 'good', 'station', { call: true, to: { to: 'ground', world: w.i, planet: 0, at: -1 } }); }
    if (working(w)) w.planets.forEach((k, planet) => { for (const b of k.works) if (b.left > 0 && --b.left === 0) { done = true; tell(`The ${WORKS[b.id].name.toLowerCase()} on ${k.name} is running`, 'good', 'station', { to: { to: 'ground', world: w.i, planet, at: b.at } }); if (!w.purpose && buildingsOf(w) === BAL.purpose.buildings) tell(`Our outpost on ${w.name} can become something. Somebody there asks for a word with you`, 'good', 'station', { call: true, to: { to: 'purpose', world: w.i } }); } });
  }
  if (trainSecond(s, tell)) done = true;
  for (const c of s.crew) {
    if (c.state === 'dead' || c.state === 'missing' || c.state === 'held' || s.field?.team.includes(c.id)) continue; if (c.state === 'ready' && c.hp < c.maxHp) { c.state = 'hurt'; c.left = bedTime(s, c); } const resting = c.state === 'ready' || c.state === 'hurt' || c.state === 'training' || c.state === 'posted';
    if (c.left > 0 && --c.left === 0) { if (c.state === 'hurt') { c.hp = c.maxHp; tell(`${c.short} is fit for duty again`, 'good', 'crew', { to: { to: 'person', crew: c.id } }); } else if (c.state === 'away' || c.state === 'resting') tell(`${c.short} is back at the base`, 'good', 'crew', { to: { to: 'person', crew: c.id } }); c.state = 'ready'; }
    if (!resting || c.strain <= 0) { c.calm = 0; continue; } c.calm = (c.calm ?? 0) + p.ease; if (c.calm >= 1 - EPS) { c.calm = 0; strain(c, -1); }
  }
  if (idle) return done; // the reactor is only opened up when somebody is there to watch it
  const drained = !!s.drain; if (drained && !--s.drain!) delete s.drain;
  if (p.windows <= 0) { s.openings = 0; s.charge = 0; }
  else if (drained) s.charge = 0;
  else if (s.openings < p.most) {
    s.charge += p.windows;
    if (s.charge >= 1 - EPS) { s.charge = 0; s.openings++; if (s.openings === 1) tell('The gate is charged. We can open it again', 'good', 'opening', { call: true, to: { to: 'gate' } }); else if (s.openings === p.most) tell('The gate is fully charged. The reactor is waiting for us', 'plain', 'opening', { call: true, to: { to: 'gate' } }); }
  } else s.charge = 0;
  return done;
}
/** Is anything under way that would go on without us? */
export const underWay = (s: GameState): boolean => !!s.study.current || s.computer.list.length > 0 || studying(s).length > 0 || s.rooms.some(r => r && (r.left > 0 || r.broken > 0)) || s.worlds.some(w => w.building > 0 || (working(w) && w.planets.some(p => p.works.some(b => b.left > 0)))) || s.crew.some(c => c.left > 0 || !!c.training || (c.state === 'ready' && (c.hp < c.maxHp || (c.strain > 0 && sum(s, 'rest') > -1))));

// ---- what comes next --------------------------------------------------------------------------------------------------------
export interface Coming { text: string; kind: string; seconds: number; to: Target; /** Good to know, but nothing to stop for. */ minor?: true }
/** Everything that is under way and has an end, soonest first. */
export function coming(s: GameState): Coming[] {
  const out: Coming[] = [], add = (text: string, kind: string, seconds: number, to: Target, minor = false): void => { if (seconds > 0 && Number.isFinite(seconds)) out.push({ text, kind, seconds, to, ...(minor ? { minor } : {}) }); }, f = forecast(s);
  add(s.openings ? 'Another gate window' : 'The gate is charged', 'opening', nextWindow(s), { to: 'gate' });
  for (const [id, t] of f.topics) add(TOPICS[id].name, 'insight', t, { to: 'research' });
  for (const [i, t] of f.signals) add('An address', 'chord', t, { to: 'world', world: i });
  s.rooms.forEach((r, slot) => { if (r) add(ROOMS[r.id].name, 'room', r.left || r.broken, { to: 'slot', slot, room: '' }); });
  for (const w of s.worlds) { add(`The outpost on ${w.name}`, 'station', w.building, { to: 'world', world: w.i }); if (working(w)) w.planets.forEach((p, planet) => { for (const b of p.works) add(`${WORKS[b.id].name} on ${p.name}`, 'station', b.left, { to: 'ground', world: w.i, planet, at: b.at }, true); }); }
  for (const c of s.crew) if (c.state === 'hurt' || c.state === 'resting' || (c.state === 'away' && c.left > 0)) add(c.state === 'hurt' ? `${c.short} is fit again` : `${c.short} is back`, 'crew', c.left, { to: 'person', crew: c.id }, true);
  for (const c of s.crew) if (c.training) add(`${c.short} has finished training`, 'crew', trainingTime(s, c), { to: 'person', crew: c.id }, true);
  if (s.coming) add(`${FOES[s.coming.foe].name} at our gate`, 'raid', s.coming.at - now(s), { to: 'station' });
  return out.sort((a, b) => a.seconds - b.seconds);
}
/** What skipping ahead goes to. */
export const nextStop = (s: GameState): Coming | undefined => coming(s).find(c => !c.minor);
