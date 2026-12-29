// What lives on a planet, and what we learn of it. Where it lives is worked out from the planet's seed, as a layer of its own over the
// ground; only what we have found out and what we have destroyed is stored.
import { BAL } from '../content/balance.ts';
import { BIOMES } from '../content/biomes.ts';
import { LIFE } from '../content/life.ts';
import { WORKS } from '../content/works.ts';
import type { LifeDef, WorkDef } from './defs.ts';
import { CELLS, gap } from './hex.ts';
import { around, lands, lcg, TILES, working } from './ground.ts';
import { sum } from './mods.ts';
import { WEEK } from './time.ts';
import type { BiomeId, GameState, World } from './types.ts';

const EPS = 1e-6, L = BAL.life;
export const offered = (): boolean => !(WORKS.field_lab as WorkDef).unoffered;
export const biomeIds = Object.keys(BIOMES) as BiomeId[];
/** Where life was on a planet when it was found. Always the same for the same planet. */
const seeded = (w: World, planet: number): number[] => {
  if (w.kind !== 'world') return [];
  const p = w.planets[planet], land = lands(w, planet), r = lcg(p.look + 131), free = Array.from({ length: TILES }, (_, t) => t).filter(t => land[t] !== 'gate' && land[t] !== 'mark' && land[t] !== 'rough');
  const count = (LIFE[p.biome] as LifeDef).grows ? 1 : 2 + Math.floor(r() * 2);
  return Array.from({ length: Math.min(count, free.length) }, () => free.splice(Math.floor(r() * free.length), 1)[0]).sort((a, b) => a - b);
};
/** The hexagons of a planet that are or were a home. */
export const homes = (w: World, planet: number): number[] => seeded(w, planet).map(t => w.planets[planet].moved?.[t] ?? t).sort((a, b) => a - b);
/** The homes we have not destroyed. */
export const living = (w: World, planet: number): number[] => homes(w, planet).filter(t => !w.planets[planet].spoiled?.includes(t));
/** Once the field lab is offered, whatever is built on a home ends the life there, for good. */
export function spoil(w: World, planet: number, at: number): void { if (offered() && living(w, planet).includes(at)) (w.planets[planet].spoiled ??= []).push(at); }
/** What was built on a home before the field lab was offered ends nothing: the home moves to the nearest free hexagon, and is lost only when there is none. */
export function settle(s: GameState): void {
  if (!offered()) return;
  for (const w of s.worlds) w.planets.forEach((p, planet) => {
    for (const first of seeded(w, planet)) {
      const at = p.moved?.[first] ?? first; if (p.spoiled?.includes(at) || !p.works.some(k => k.at === at)) continue;
      const land = lands(w, planet), taken = [...homes(w, planet), ...(p.spoiled ?? []), ...p.works.map(k => k.at)], far = (t: number) => gap({ q: CELLS[t][0], r: CELLS[t][1] }, { q: CELLS[at][0], r: CELLS[at][1] });
      const to = Array.from({ length: TILES }, (_, t) => t).filter(t => !['gate', 'mark', 'rough'].includes(land[t]) && !taken.includes(t)).sort((a, b) => far(a) - far(b) || a - b)[0];
      if (to === undefined) (p.spoiled ??= []).push(at); else (p.moved ??= {})[first] = to;
    }
  });
}
/** How many places with life a lab on this hexagon would have next to it. */
export const beside = (w: World, planet: number, at: number): number => { const next = around(at); return living(w, planet).filter(t => next.includes(t)).length; };
export const findings = (s: GameState, b: BiomeId): { points: number; step: 0 | 1 | 2 | 3 } => { const points = Math.floor((s.life[b] ?? 0) + EPS); return { points, step: L.steps.filter(n => points >= n).length as 0 | 1 | 2 | 3 }; };
export const learn = (s: GameState, b: BiomeId, points: number): void => { const v = Math.min(L.most, (s.life[b] ?? 0) + points); s.life[b] = v > L.most - EPS ? L.most : v; };
/** The place of the next lab in the order in which they were built. */
export const nextLab = (s: GameState): number => 1 + Math.max(0, ...s.worlds.flatMap(w => w.planets.flatMap(p => p.works.map(k => k.order ?? 0))));
/** Points a week, all labs on this kind of planet together. The one built first counts in full and each further one half, so a further lab never
 *  adds more than half of what it would bring on a kind of planet that nobody studies yet. */
export function studyPace(s: GameState, b: BiomeId): number {
  const labs: { order: number; pace: number }[] = [];
  for (const w of s.worlds) if (working(w)) w.planets.forEach((p, planet) => { if (p.biome === b) for (const k of p.works) if (k.id === 'field_lab' && k.left <= 0) labs.push({ order: k.order ?? 0, pace: L.lab.slice(0, beside(w, planet, k.at)).reduce((n, v) => n + v, 0) }); });
  return labs.filter(l => l.pace > 0).sort((x, y) => x.order - y.order).reduce((n, l, i) => n + (i ? l.pace * L.second : l.pace), 0) * quickness(s);
}
export const quickness = (s: GameState): number => 1 + sum(s, 'findings') / 100;
/** What one second of study brings, for every kind of planet that still has something to tell. */
export const studying = (s: GameState): [BiomeId, number][] => biomeIds.filter(b => (s.life[b] ?? 0) < L.most).map((b): [BiomeId, number] => [b, studyPace(s, b) / WEEK]).filter(([, v]) => v > 0);
