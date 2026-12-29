// What lives on a planet, and what we learn of it. Where it lives is worked out from the planet's seed, as a layer of its own over the
// ground; only what we have found out and what we have destroyed is stored.
import { BAL } from '../content/balance.ts';
import { BIOMES } from '../content/biomes.ts';
import { LIFE } from '../content/life.ts';
import type { LifeDef } from './defs.ts';
import { around, lands, lcg, TILES, working } from './ground.ts';
import { WEEK } from './time.ts';
import type { BiomeId, GameState, World } from './types.ts';

const EPS = 1e-6, L = BAL.life;
export const biomeIds = Object.keys(BIOMES) as BiomeId[];
/** The hexagons of a planet where something lived when it was found. Always the same for the same planet. */
export const homes = (w: World, planet: number): number[] => {
  if (w.kind !== 'world') return [];
  const p = w.planets[planet], land = lands(w, planet), r = lcg(p.look + 131), free = Array.from({ length: TILES }, (_, t) => t).filter(t => land[t] !== 'gate' && land[t] !== 'mark' && land[t] !== 'rough');
  const count = (LIFE[p.biome] as LifeDef).grows ? 1 : 2 + Math.floor(r() * 2);
  return Array.from({ length: Math.min(count, free.length) }, () => free.splice(Math.floor(r() * free.length), 1)[0]).sort((a, b) => a - b);
};
/** The homes we have not destroyed. */
export const living = (w: World, planet: number): number[] => homes(w, planet).filter(t => !w.planets[planet].spoiled?.includes(t));
/** Whatever is built on a home ends the life there, for good. */
export function spoil(w: World, planet: number, at: number): void { if (living(w, planet).includes(at)) (w.planets[planet].spoiled ??= []).push(at); }
/** How many places with life a lab on this hexagon would have next to it. */
export const beside = (w: World, planet: number, at: number): number => { const next = around(at); return living(w, planet).filter(t => next.includes(t)).length; };
export const findings = (s: GameState, b: BiomeId): { points: number; step: 0 | 1 | 2 | 3 } => { const points = Math.floor((s.life[b] ?? 0) + EPS); return { points, step: L.steps.filter(n => points >= n).length as 0 | 1 | 2 | 3 }; };
export const learn = (s: GameState, b: BiomeId, points: number): void => { const v = Math.min(L.most, (s.life[b] ?? 0) + points); s.life[b] = v > L.most - EPS ? L.most : v; };
/** Points a week, all labs on this kind of planet together. The best one counts in full and each further one half, so the same lab is always
 *  worth more on a kind of planet that nobody studies yet. */
export function studyPace(s: GameState, b: BiomeId): number {
  const labs: number[] = [];
  for (const w of s.worlds) if (working(w)) w.planets.forEach((p, planet) => { if (p.biome === b) for (const k of p.works) if (k.id === 'field_lab' && k.left <= 0) labs.push(L.lab.slice(0, beside(w, planet, k.at)).reduce((n, v) => n + v, 0)); });
  return labs.sort((x, y) => y - x).reduce((n, v, i) => n + (i ? v * L.second : v), 0);
}
/** What one second of study brings, for every kind of planet that still has something to tell. */
export const studying = (s: GameState): [BiomeId, number][] => biomeIds.filter(b => (s.life[b] ?? 0) < L.most).map((b): [BiomeId, number] => [b, studyPace(s, b) / WEEK]).filter(([, v]) => v > 0);
