// The address computer. A gate we can hear but have no address for is a signal; Research turns it into somewhere to go.
import { BAL } from '../content/balance.ts';
import { neighbours } from './hex.ts';
import { codaGate, withheld } from './map.ts';
import { callOf, written } from './symbols.ts';
import { sum } from './mods.ts';
import { note } from './text.ts';
import type { GameState, Reply, World } from './types.ts';

const no = (why: string): Reply => ({ ok: false, why });
/** What has to be sent to open this gate: from our own, unless it is in the Coda, where only the first gate answers us and calls the others. */
export const addressOf = (s: GameState, w: World, from: World = w.coda && w !== codaGate(s) ? codaGate(s)! : s.worlds[0]): number[] => written(callOf(w, from, codaGate(s)?.i ?? -1));
/** Somebody of ours has stood next door and brought back readings: that is most of the work. */
export const readings = (s: GameState, w: World): boolean => neighbours(w.i).some(i => s.worlds[i].know === 3);
/** What an address costs in Research: more for every step from home, less with readings, and less with better machines. */
export const addressCost = (s: GameState, w: World): number => w.coda ? Math.round((w === codaGate(s) ? BAL.address.coda : BAL.address.codaNext) * (1 - Math.min(BAL.address.mostOff, sum(s, 'compute')) / 100)) : Math.max(BAL.address.least, Math.round((BAL.address.base + BAL.address.perRing * (w.ring - 1)) * (readings(s, w) ? 1 : BAL.address.blind) * (1 - Math.min(BAL.address.mostOff, sum(s, 'compute')) / 100)));
export const addressPoints = (s: GameState, w: World): number => s.computer.points[w.i] ?? 0;
export function addressReply(s: GameState, w: World): Reply {
  if (w.kind !== 'world' || w.know === 0) return no('There is no signal there.'); if (w.know >= 2) return no('We have that address.'); if (w.silent) return no('That signal has stopped.'); if (withheld(s, w)) return no('That address is protected. The computer finds six empty places every time.');
  if (s.computer.list.includes(w.i)) return no('The computer is working on it.'); if (s.computer.list.length >= BAL.address.queue) return no(`The computer keeps ${BAL.address.queue} addresses in line. Take one out first.`); return { ok: true };
}
/** Put an address in line, or take it out again. What was invested in it stays. */
export function compute(s: GameState, w: World): Reply { if (s.computer.list.includes(w.i)) { s.computer.list = s.computer.list.filter(i => i !== w.i); return { ok: true }; } const r = addressReply(s, w); if (r.ok) s.computer.list.push(w.i); return r; }
/** To the front of the line. */
export function computeFirst(s: GameState, w: World): Reply { if (!s.computer.list.includes(w.i)) { const r = compute(s, w); if (!r.ok) return r; } s.computer.list = [w.i, ...s.computer.list.filter(i => i !== w.i)]; return { ok: true }; }
/** How much of our Research goes to addresses while there is also a project: a percentage. */
export function computeShare(s: GameState, share: number): Reply { if (!BAL.address.shares.includes(share)) return no('Not that much.'); s.computer.share = share; return { ok: true }; }
/** What we call a gate that we have no address for. */
export const signalName = (w: Pick<World, 'i'>): string => `Signal ${String(w.i).padStart(2, '0')}`;
/** Signals nobody has worked out, cheapest first. */
export const signals = (s: GameState): World[] => s.worlds.filter(w => w.kind === 'world' && w.know === 1 && !w.silent && !withheld(s, w)).sort((a, b) => addressCost(s, a) - addressPoints(s, a) - addressCost(s, b) + addressPoints(s, b) || a.i - b.i);

/** This address is known now, however we came by it. Takes it out of the computer. */
export function learned(s: GameState, w: World): void {
  w.know = 2; for (const i of neighbours(w.i)) if (s.worlds[i].know === 0) s.worlds[i].know = 1; s.computer.list = s.computer.list.filter(i => i !== w.i); delete s.computer.points[w.i];
}

/** Research flows into the first address in line, and on to the next. Returns what is left over, and what was found. */
export function calculate(s: GameState, points: number): { left: number; found: World[] } {
  const found: World[] = []; let left = points;
  while (left > 1e-9 && s.computer.list.length) {
    const w = s.worlds[s.computer.list[0]]; if (w.know >= 2 || w.silent) { s.computer.list.shift(); delete s.computer.points[w.i]; continue; }
    const need = Math.max(0, addressCost(s, w) - addressPoints(s, w)), put = Math.min(left, need); s.computer.points[w.i] = addressPoints(s, w) + put; left -= put; if (put < need - 1e-6) break;
    learned(s, w); found.push(w); note(s, `The computer found the address of ${w.name}.`, 'base'); s.log.at(-1)!.at = w.i;
  }
  return { left, found };
}
