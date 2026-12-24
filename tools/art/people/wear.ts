// Clothes and gear, sculpted over a body. Everything is in metres, in the rest pose: standing, arms straight out to the sides, facing +z.
import { blend, box, clip, field, limb, move, noise, paint, turn, union, type Look, type Shape, type V3 } from '../sdf.ts';
import type { Surface } from '../surfaces.ts';
import type { Body } from './body.ts';

const { abs, exp, hypot, max, min } = Math;
export type P3 = [number, number, number];
/** Everything on one side of a plane: `n` points out of it, `d` is how far along it the plane lies. */
export const half = (n: P3, d: number): Shape => { const l = hypot(...n), [a, b, c] = [n[0] / l, n[1] / l, n[2] / l]; return field((x, y, z) => a * x + b * y + c * z - d / l, [0, 0.9, 0, 3]); };
export const below = (y: number): Shape => half([0, 1, 0], y), above = (y: number): Shape => half([0, -1, 0], -y), front = (z = 0): Shape => half([0, 0, -1], -z), back = (z = 0): Shape => half([0, 0, 1], z);
/** Where both, or all of them, are. */
export const both = (...s: Shape[]): Shape => s.reduce((a, b) => clip(a, b, 0.004));
/** Closer to the middle than this, or farther out. Works on both sides. */
export const inside = (x: number): Shape => field((px) => abs(px) - x, [0, 0.9, 0, 3]), outside = (x: number): Shape => field((px) => x - abs(px), [0, 0.9, 0, 3]);
/** A slice across: between two heights, or between two distances from the middle for sleeves. */
export const band = (lo: number, hi: number): Shape => field((_x, y) => max(lo - y, y - hi), [0, 0.9, 0, 3]), sleeve = (lo: number, hi: number): Shape => field(x => max(lo - abs(x), abs(x) - hi), [0, 0.9, 0, 3]);

/** Folds in cloth: sharp ridges that run across a limb, strongest where it bends. Give the places and how far each one reaches. */
export interface Fold { at: P3; reach: number; deep: number; /** Which way the limb runs; the folds lie across it. */ along: 'x' | 'y'; fine?: number }
export function foldDepth(folds: Fold[], seed: number): (x: number, y: number, z: number) => number {
  return (x, y, z) => { let d = 0; for (const f of folds) { const dx = abs(x) - f.at[0], dy = y - f.at[1], dz = z - f.at[2], w = exp(-((dx * dx + dy * dy + dz * dz) / (f.reach * f.reach))); if (w < 0.03) continue; const k = f.fine ?? 30, slow = k * 0.28, u = f.along === 'x' ? noise(abs(x) * k + seed, y * slow + (x < 0 ? 9 : 0), z * slow) : noise(x * slow + seed, y * k, z * slow); const ridge = 1 - min(1, abs(u) * 2.1); d = max(d, f.deep * w * ridge * ridge * (3 - 2 * ridge)); } return d; };
}
/** Cloth: so thick, only inside a region, with folds. `drape` is how far it spans the hollows between muscles instead of following them, in metres; `loose` makes it wider in places. */
export function cloth(body: Body, thick: number, region: Shape, o: { folds?: Fold[]; seed?: number; drape?: number; loose?: (x: number, y: number, z: number) => number } = {}): Shape {
  const fold = foldDepth(o.folds ?? [], o.seed ?? 1), most = thick + 0.04, r = o.drape ?? 0.016, b = body.distance; return clip(field((x, y, z) => {
    const d = b(x, y, z); if (d > most + 0.06) return d - most; const soft = r ? (b(x + r, y, z) + b(x - r, y, z) + b(x, y + r, z) + b(x, y - r, z) + b(x, y, z + r) + b(x, y, z - r)) / 6 : d;
    return (min(d, soft) - thick - (o.loose?.(x, y, z) ?? 0) - fold(x, y, z)) * 0.84;
  }, [0, 0.9, 0, 1.35]), region, 0.003);
}
/** Hard shell over the body: crisp edges, no folds. */
export const plate = (body: Body, thick: number, region: Shape, round = 0.006): Shape => clip(field((x, y, z) => body.distance(x, y, z) - thick, [0, 0.9, 0, 1.35]), region, round);
/** A strap that follows the body between two points, seen from the front, back or side: flat, so wide, so thick. */
export function strap(body: Body, pts: P3[], wide: number, thick: number): Shape {
  const line = union(...pts.slice(1).map((p, i) => limb(pts[i], p, 0.001))); return field((x, y, z) => { const a = line.d(x, y, z) - wide / 2 + 0.003, b = body.distance(x, y, z) - thick + 0.003; return min(max(a, b), 0) + hypot(max(a, 0), max(b, 0)) - 0.003; }, line.b.map((v, i) => (i === 3 ? v + 0.2 : v)) as Shape['b']);
}
/** Put a shape on the body: straight out from the middle line at a height and an angle (0 front, 90 left side), its +z pointing outwards, `out` away from the skin. */
export function onBody(body: Body, s: Shape, y: number, angle: number, out = 0, lean = 0): Shape {
  const a = (angle * Math.PI) / 180, sx = Math.sin(a), sz = Math.cos(a); let r = 0.4; for (let k = 0; k < 40; k++) { const d = body.distance(sx * r, y, sz * r); if (d < 0.0008) break; r -= max(0.0008, d * 0.85); } return move(turn(s, lean, angle, 0), sx * (r + out), y, sz * (r + out));
}
/** The same, on a limb: along the arm at a distance from the middle, or on a leg. `ry` turns round the limb. */
export const dye = (s: Shape, surface: Surface, color: string, look: Look = {}): Shape => paint(s, surface, color, { vary: 0.07, ...look });
export const lit = (s: Shape, color: string, glow = 0.7): Shape => paint(s, 'plaster', color, { glow, vary: 0 });
/** A pouch with a flap, its back on the body. */
export const pouch = (w: number, h: number, d: number): Shape => blend(0.003, move(box(w, h, d, 0.012), 0, 0, d), move(box(w * 1.06, h * 0.36, d * 1.08, 0.008), 0, h * 0.66, d * 1.02));
export type { V3 };
