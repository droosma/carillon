// The call blade of a gate: whether it is whole, and until when it is not.
import { BAL } from '../content/balance.ts';
import { now, weeks } from './time.ts';
import type { GameState, World } from './types.ts';

/** Every gate but ours has one. */
export const hasBlade = (w: World): boolean => w.kind === 'world';
/** One of us lives beside this gate and looks after it. */
export const kept = (w: World, planet: number): boolean => w.station === 1 && planet === 0;
/** Seconds until it is whole again. 0 when it is. */
export const bladeBack = (s: GameState, w: World, planet: number): number => Math.max(0, (w.planets[planet]?.blade ?? 0) - now(s));
export const bladeOut = (s: GameState, w: World, planet: number): boolean => bladeBack(s, w, planet) > 0;
export function breakBlade(s: GameState, w: World, planet: number): void { if (hasBlade(w) && !kept(w, planet)) w.planets[planet].blade = now(s) + weeks(BAL.blade.mend); }
export function mendBlade(w: World, planet: number): void { delete w.planets[planet].blade; }
