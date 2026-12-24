// Hair, sculpted over the skull in strands that run from the crown, and a few pieces from the source. Everything takes the colour of slot 2.
import { blend, clip, ellipsoid, fbm, field, limb, move, noise, sphere, tube, union, type Shape } from '../sdf.ts';
import type { Layer, Part } from './bake.ts';
import { hairSource, type Body } from './body.ts';
import { dye } from './wear.ts';

const { abs, atan2, exp, hypot, max, min, PI, sin } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t, ease = (a: number, b: number, v: number) => { const t = max(0, min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Measures of a head, in metres from the place where it turns: everything below is written for this space and grows with the head. */
interface Skull { x: number; y: number; z: number; k: number; /** Halfway the skull, front to back. */ mid: number }
const skull = (b: Body): Skull => { const j = b.joint('Head'), woman = b.build.base === 'female'; return { x: j[0], y: j[1], z: j[2] + (woman ? 0.006 : 0.012), k: ((b.build.head ?? 1.13) / 1.13) * (b.build.tall / (woman ? 1.7 : 1.8)), mid: 0 }; };
/** How low the hair grows, by how far forward: high over the forehead, down in front of the ear, lowest in the neck. */
const line = (z: number, brow: number, nape: number): number => (z > 0.066 ? brow : z > 0.03 ? mix(0.108, brow, ease(0.03, 0.066, z)) : z > 0.004 ? mix(0.082, 0.108, ease(0.004, 0.03, z)) : mix(nape, 0.082, ease(-0.055, 0.004, z)));
/** Strands from the crown: -1..1, long along the hair and narrow across it. */
const strands = (x: number, y: number, z: number, many: number, wave: number): number => { const a = atan2(x, z + 0.03), r = hypot(x, z + 0.03), run = atan2(r, y - 0.06); return 1 - 2 * abs(noise(a * many + wave * sin(run * 5 + a * 2), run * 2.2, 3.1)) + 0.35 * noise(a * many * 2.7, run * 5, 8.2); };

export interface Cut {
  /** How thick on top, at the sides and at the back, in metres. */ top: number; side?: number; back?: number;
  /** Height of the hairline over the forehead and in the neck. */ brow?: number; nape?: number;
  many?: number; deep?: number; wave?: number; /** Leave the ears free. */ ears?: boolean; /** Swept to one side: -1..1. */ part?: number; curl?: number;
  /** Hangs down to this height, measured from the same place as the rest; for longer hair. */ hang?: number; tris?: number;
}
/** A head of hair that follows the skull. */
export function hair(b: Body, o: Cut): Layer {
  const s = skull(b), { top, side = top * 0.7, back = top * 0.9, brow = 0.158, nape = 0.022, many = 9, deep = 0.35, wave = 0.4, ears = true, part = 0, curl = 0, hang } = o;
  const shape = field((X, Y, Z) => {
    const x = (X - s.x) / s.k, y = (Y - s.y) / s.k, z = (Z - s.z) / s.k, d = b.distance(X, Y, Z) / s.k; if (d > 0.12) return (d - 0.07) * s.k;
    const up = ease(0.1, 0.2, y), behind = ease(0.0, -0.08, z), lift = part ? 1 + 0.5 * part * Math.max(-1, Math.min(1, x / 0.06)) * up : 1; let t = mix(mix(side, back, behind), top, up) * lift;
    const g = strands(x, y, z, many, wave), low = line(z, brow + 0.012 * noise(x * 40, 1, z * 30), nape) + (hang === undefined ? 0 : 0), edge = y - low;
    t *= ease(-0.004, 0.022, edge) * 0.75 + 0.25; t += t * deep * g * 0.5; if (curl) t += curl * (fbm(x * 42, y * 42, z * 42, 2) + 0.35 * noise(x * 95, y * 95, z * 95));
    let e = max(d - t, -edge * 0.9); if (ears) e = max(e, 0.023 - hypot((abs(x) - 0.088) / 1.1, (y - 0.098) / 1.35, (z - 0.004) / 0.95));
    if (hang !== undefined) { // a curtain from the sides and the back, falling from the widest place of the head
      const r = hypot(x * 0.96, (z + 0.018) * 0.86), out = 0.093 + side * 0.55 + 0.004 * g + 0.006 * sin(y * 30 + atan2(x, z) * 3) * 0.6, face = z - mix(0.018, 0.036, ease(hang, 0.12, y)); const sheet = max(abs(r - out) - (0.0085 + 0.004 * g), y - 0.135, hang + 0.012 * noise(atan2(x, z) * 9, 0, 0) - y, face); e = min(e, sheet); }
    return e * 0.62 * s.k;
  }, [s.x, s.y + 0.1 * s.k, s.z, 0.27 * s.k]);
  return { shape: dye(shape, 'skin', '#dedede', { slot: 2, vary: 0.16 }), on: 'Head', tris: o.tris ?? 1500, res: 0.0042, whole: true };
}
/** A knot, a tail or a plait: a strand of hair through points in the space of the head. */
export function strand(b: Body, pts: [number, number, number][], radii: number[], o: { plait?: boolean; tris?: number } = {}): Layer {
  const s = skull(b), at = pts.map(([x, y, z]): [number, number, number] => [s.x + x * s.k, s.y + y * s.k, s.z + z * s.k]), body = tube(at, radii.map(r => r * s.k), 0.012), shape = field((x, y, z) => { const d = body.d(x, y, z); if (d > 0.03) return d; const w = o.plait ? 0.32 * abs(sin((y * 95) / s.k + (x > at[0][0] ? 1.1 : 0))) * radii[0] : 0.0022 * (1 - 2 * abs(noise(x * 90, y * 22, z * 90))); return (d + w * (o.plait ? 0.5 : 1)) * 0.7; }, body.b); return { shape: dye(shape, 'skin', '#dedede', { slot: 2, vary: 0.16 }), on: 'Head', tris: o.tris ?? 420, res: 0.0045, whole: true };
}
/** A bun: a wound ball. */
export function bun(b: Body, at: [number, number, number], r: number): Layer { const s = skull(b), c: [number, number, number] = [s.x + at[0] * s.k, s.y + at[1] * s.k, s.z + at[2] * s.k], shape = field((x, y, z) => { const d = hypot(x - c[0], (y - c[1]) * 1.12, z - c[2]) - r * s.k, a = atan2(y - c[1], x - c[0]); return (d + 0.003 * abs(sin(a * 5 + hypot(x - c[0], y - c[1]) * 130))) * 0.7; }, [...c, r * 1.4 * s.k]); return { shape: dye(shape, 'skin', '#dedede', { slot: 2, vary: 0.16 }), on: 'Head', tris: 360, res: 0.004, whole: true }; }
/** Beard and moustache, on the skin of the jaw. `full` 0: stubble-short, 1: thick. */
export function beard(b: Body, o: { long?: number; thick?: number; cheeks?: number; /** Only a moustache. */ only?: 'lip' } = {}): Layer {
  const s = skull(b), { long = 0.02, thick = 0.009, cheeks = 0.058 } = o; const shape = field((X, Y, Z) => {
    const x = abs(X - s.x) / s.k, y = (Y - s.y) / s.k, z = (Z - s.z) / s.k, d = b.distance(X, Y, Z) / s.k; if (d > 0.09) return (d - 0.05) * s.k; const chin = exp(-((x / 0.034) ** 2)) * ease(0.02, -0.02, y), g = 1 - 2 * abs(noise(x * 120, y * 26, z * 60));
    const upper = mix(0.034 + 0.02 * ease(0.03, 0.07, x), cheeks + 0.05, ease(0.05, 0.082, x)), mouth = 0.0125 - hypot(x / 2.1, (y - 0.0335) / 0.85, max(0, 0.08 - z) * 0.4); let e = max(d - thick * (1 + 0.35 * g) - long * chin, y - upper, -0.05 - long * chin - y, 0.004 - z, mouth);
    const lip = max(d - thick * 0.9 * (1 + 0.3 * g), abs(y - 0.0485 + x * 0.2) - 0.0075 + x * 0.05, x - 0.038, 0.05 - z); e = o.only ? lip : min(e, lip); return e * 0.6 * s.k; }, [s.x, s.y + 0.02 * s.k, s.z + 0.03, 0.2 * s.k]);
  return { shape: dye(shape, 'skin', '#d2d2d2', { slot: 2, vary: 0.16 }), on: 'Head', tris: 620, res: 0.004, whole: true };
}
/** Hair from the source: Hair_Buzzed, Hair_SimpleParted, Hair_Long, Hair_Buns, Hair_Beard. */
export const ready = (b: Body, name: string): Part => ({ skin: b.fit(hairSource(name)), surface: 'skin', color: '#dcdcdc', slot: 2, on: 'Head' });
void [blend, clip, ellipsoid, limb, move, PI, sphere, union];
export type { Shape };
