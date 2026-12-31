import { BAL } from '../content/balance.ts';
import { CALLS } from '../content/calls.ts';
import { holds } from './cond.ts';
import { apply } from './fx.ts';
import { working } from './ground.ts';
import { placeOf } from './map.ts';
import { here } from './people.ts';
import { resident } from './purpose.ts';
import { d100, pick } from './rng.ts';
import type { Stage } from './scene.ts';
import { fill, note } from './text.ts';
import { now, WEEK } from './time.ts';
import type { Call, Card, Change, GameState, SceneRun, World } from './types.ts';

export const callOf = (id: string): Call | undefined => CALLS.find(c => c.id === id);
export const fits = (s: GameState, c: Call, w: World): boolean => working(w) && (!c.purpose || w.purpose?.id === c.purpose) && holds(s, c.when, { world: placeOf(w, 0) });
export const stageFor = (s: GameState, run: Pick<SceneRun, 'scene' | 'world' | 'planet'>): Stage => (callOf(run.scene) ? { world: placeOf(s.worlds[run.world], run.planet) } : {});
const gap = (s: GameState): number => BAL.calls.soonest + (d100(s) % BAL.calls.spread);

export function ring(s: GameState): Card | null {
  const open = s.worlds.filter(working); if (!open.length) { s.calls.next = 0; return null; }
  if (!s.calls.next) { s.calls.next = s.week + gap(s); return null; }
  if (s.week < s.calls.next || s.queue.length || s.raid || s.coming || s.flags.raid_week === s.week || s.cards.some(c => callOf(c.scene))) return null;
  const pairs = open.filter(w => w.i !== s.calls.last).flatMap(w => CALLS.filter(c => fits(s, c, w)).map(c => ({ c, w }))); if (!pairs.length) return null;
  const times = (id: string): number => s.calls.had.filter(k => k === id).length, least = Math.min(...pairs.map(p => times(p.c.id)));
  const call = pick(s, [...new Set(pairs.filter(p => times(p.c.id) === least).map(p => p.c))])!, w = pick(s, pairs.filter(p => p.c === call))!.w;
  const card: Card = { id: s.nextCard++, scene: call.id, world: w.i, planet: 0, until: now(s) + WEEK };
  s.cards.push(card); s.calls = { next: s.week + gap(s), last: w.i, had: [...s.calls.had, call.id] }; return card;
}
export function withdraw(s: GameState): Change[] {
  const gone = s.cards.filter(c => { const call = callOf(c.scene); return !!call && !fits(s, call, s.worlds[c.world]); }); if (!gone.length) return [];
  s.cards = s.cards.filter(c => !gone.includes(c)); return gone.map(c => ({ text: `The call from ${s.worlds[c.world].name} has broken off`, tone: 'plain', kind: 'card' }));
}
export function settle(s: GameState, card: Card, call: Call): Change[] {
  const w = s.worlds[card.world], place = placeOf(w, card.planet), told = `${call.title}, ${w.name}: ${fill(call.did, { host: resident(s, w) }, place)}`;
  note(s, told, 'base'); return [{ text: told, tone: 'plain', kind: 'card' }, ...apply(s, call.ignored.fx, { team: here(s), world: place })];
}
