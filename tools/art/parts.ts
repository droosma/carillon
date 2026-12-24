// Shared building blocks for models: hex terrain chunks, trees, rocks, huts, lamps. Reuse these so the worlds match.
import { blend, box, chiselled, clip, cone, cut, cyl, ellipsoid, fbm, field, hex, layered, limb, lumpy, move, noise, paint, rand, scatter, slab, sphere, stretch, turn, union, type Shape, type V3 } from './sdf.ts';
import type { Surface } from './surfaces.ts';

/** Tile radius. Neighbouring tiles sit 1.732 apart, so this leaves a gap of space between them. */
export const R = 0.87;

export interface ChunkOptions {
  seed: number;
  /** Ground height at x,z. Keep between -0.15 and 0.35. */
  ground?: (x: number, z: number) => number;
  rock?: Surface; rockColor?: string;
  /** How deep the hanging rock goes. */
  deep?: number;
  /** Chiselled facet strength and size. */
  facet?: number; facetSize?: number;
  /** Horizontal ledges, 0 for none. */
  ledges?: number;
}
/** A hex-shaped piece of a world: ground on top, broken rock hanging below. Add `caps` to cover the ground. */
export function chunk(o: ChunkOptions): Shape {
  const { seed, ground = (x, z) => 0.05 * fbm(x * 1.6 + seed, 0, z * 1.6, 3), rock = 'rock', rockColor = '#8c8478', deep = 0.95, facet = 0.13, facetSize = 3.1, ledges = 0.02 } = o, r = rand(seed + 11);
  const roots = scatter(5, (i, q) => { const a = i * 1.256 + q() * 0.7, d = 0.3 + q() * 0.22, h = deep * (0.45 + q() * 0.4); return limb([Math.cos(a) * d, -0.16, Math.sin(a) * d], [Math.cos(a) * d * 0.55, -h, Math.sin(a) * d * 0.55], 0.34, 0.07); }, seed + 3);
  let body = blend(0.16, move(hex(R, 0.15, 0.05), 0, -0.13, 0), limb([0, -0.2, 0], [(r() - 0.5) * 0.2, -deep, (r() - 0.5) * 0.2], 0.62, 0.09), roots);
  if (ledges) body = layered(body, ledges, 5.2, seed);
  body = chiselled(body, facet, facetSize, seed);
  const top = field((x, y, z) => (y - ground(x, z)) * 0.85, [0, -1, 0, 2.2]);
  // lift the slab so the ground function, not the slab, decides the surface
  const lifted = blend(0.05, body, chiselled(clip(move(hex(R * 0.985, 0.5, 0.05), 0, 0.12, 0), top, 0.05), facet * 0.45, facetSize * 1.2, seed + 5));
  return paint(clip(lifted, field((x, y, z) => (y - ground(x, z)) * 0.85, [0, 0, 0, 2]), 0.05), rock, rockColor, { vary: 0.22 });
}
/** Is this point far enough inside the tile to build on? */
export const inside = (x: number, z: number, margin = 0.15): boolean => Math.max(Math.abs(x), Math.abs(x) * 0.5 + Math.abs(z) * 0.866) < R * 0.866 - margin;

export const boulder = (r: number, seed: number, color = '#8c8478', surface: Surface = 'rock'): Shape => paint(chiselled(stretch(lumpy(sphere(r), r * 0.2, 1.6 / r, seed), 1.1, 0.8, 1), r * 0.45, 1.05 / r, seed), surface, color, { vary: 0.2 });
/** Layered conifer, about h tall. */
export function conifer(h: number, seed: number, dark = '#2c4437', light = '#5b7548'): Shape {
  const r = rand(seed), n = 4, skirts: Shape[] = [];
  for (let i = 0; i < n; i++) { const t = i / (n - 1), y = h * (0.2 + t * 0.56), w = h * (0.31 - t * 0.17), c = t > 0.55 ? light : i % 2 ? dark : '#3b563f'; skirts.push(paint(turn(move(lumpy(cone(w, h * 0.36, 0.012), w * 0.34, 5.5 / h, seed + i), 0, y - w * 0.35, 0), (r() - 0.5) * 9, r() * 360, (r() - 0.5) * 9), 'leaf', c, { sway: 0.25 + t * 0.6, vary: 0.3 })); }
  return union(paint(limb([0, -0.03, 0], [0, h * 0.4, 0], h * 0.05, h * 0.03), 'bark', '#6b4e38'), blend(0.02, ...skirts));
}
/** Round-headed tree, about h tall. */
export function broadleaf(h: number, seed: number, color = '#75874a', light = '#a8a860'): Shape {
  const r = rand(seed), puffs: Shape[] = [];
  for (let i = 0; i < 7; i++) { const a = i * 2.4 + r(), d = i ? h * (0.13 + r() * 0.1) : 0, y = h * (0.62 + r() * 0.2), s = h * (0.17 + r() * 0.08); puffs.push(paint(move(sphere(s), Math.cos(a) * d, y + (i === 0 ? h * 0.12 : 0), Math.sin(a) * d), 'leaf', i % 3 === 0 ? light : color, { sway: 0.5, vary: 0.3 })); }
  return union(paint(blend(0.02, limb([0, -0.03, 0], [h * 0.03, h * 0.5, 0], h * 0.055, h * 0.035), limb([h * 0.02, h * 0.36, 0], [h * 0.15, h * 0.6, h * 0.05], h * 0.03, h * 0.02)), 'bark', '#7a5b42'), lumpy(blend(h * 0.05, ...puffs), h * 0.035, 9 / h, seed));
}
/** Small gabled house. Windows light up at night. Origin at ground level. */
export function house(w: number, d: number, h: number, o: { wall?: string; roof?: string; wallSurface?: Surface; roofSurface?: Surface; chimney?: boolean; seed?: number } = {}): Shape {
  const { wall = '#e4d5b8', roof = '#c65f3a', wallSurface = 'plaster', roofSurface = 'tiles', chimney = true } = o, eave = 0.022, rise = w * 0.72;
  const gable = slab([[-w, 0], [w, 0], [w, h], [0, h + rise], [-w, h]], d, 0.012);
  const pane = (x: number, y: number, z: number, sx: number, sz: number) => move(paint(box(sx, h * 0.2, sz, 0.004), 'plaster', '#ffa94f', { lamp: 1, vary: 0 }), x, y, z);
  const slope = Math.hypot(w + eave, rise + eave) / 2 + 0.008, ang = (Math.atan2(rise, w) * 180) / Math.PI;
  const side = (s: 1 | -1) => move(turn(box(slope, 0.013, d + eave, 0.008), 0, 0, -s * ang), s * (w + eave) * 0.5, h + rise * 0.5 + 0.004, 0);
  return union(paint(move(gable, 0, -0.03, 0), wallSurface, wall), paint(union(side(1), side(-1), move(cyl(0.012, 0.001), 0, h + rise + 0.01, 0), limb([0, h + rise + 0.012, -d - eave], [0, h + rise + 0.012, d + eave], 0.012)), roofSurface, roof, { vary: 0.25 }),
    pane(w * 0.42, h * 0.55, d, w * 0.16, 0.006), pane(-w * 0.42, h * 0.55, d, w * 0.16, 0.006), pane(w, h * 0.55, 0, 0.006, d * 0.2), pane(-w, h * 0.55, 0, 0.006, d * 0.2), pane(0, h * 0.55, -d, w * 0.18, 0.006),
    paint(move(box(w * 0.13, h * 0.33, 0.008, 0.004), 0, h * 0.28, d), 'planks', '#5b4636'),
    ...(chimney ? [paint(move(box(0.014, 0.05, 0.014, 0.004), w * 0.45, h + rise * 0.85, -d * 0.4), 'concrete', '#9a7868')] : []));
}
/** Lamp on a post. */
export const lamp = (h = 0.16): Shape => union(paint(limb([0, -0.02, 0], [0, h, 0], 0.006), 'hull', '#3d4240'), move(paint(sphere(0.016), 'plaster', '#ffb35c', { lamp: 1, vary: 0 }), 0, h + 0.012, 0), paint(move(cone(0.02, 0.018, 0.004), 0, h + 0.022, 0), 'hull', '#3d4240'));
/** Fence or railing between points. */
export const fence = (pts: V3[], h = 0.05, color = '#7d6450'): Shape => paint(union(...pts.map(p => limb([p[0], p[1] - 0.02, p[2]], [p[0], p[1] + h, p[2]], 0.005)), ...pts.slice(1).flatMap((p, i) => [0.55, 0.9].map(k => limb([pts[i][0], pts[i][1] + h * k, pts[i][2]], [p[0], p[1] + h * k, p[2]], 0.0035)))), 'planks', color);
export { noise, cut, ellipsoid };
