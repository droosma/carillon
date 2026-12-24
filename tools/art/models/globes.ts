// Planets for the star map: small sculpted globes, radius 1, with everything on them far too large, so that a world
// can be told from its neighbour at the size of a coin. +y is where the gate stands. Lit by their own star, from the side.
import { around, blend, box, chiselled, clip, cut, cyl, ellipsoid, facets, fbm, field, hex, limb, lumpy, move, noise, paint, rand, rgb, sphere, stretch, tinted, torus, turn, union, type Mat, type Shape, type V3 } from '../sdf.ts';
import { SURFACES, type Surface } from '../surfaces.ts';
import type { Model } from '../mesher.ts';

type Relief = (x: number, y: number, z: number) => number;
const { hypot, abs, min, max, sin, cos, PI, acos, atan2, floor, sqrt } = Math;
const smooth = (a: number, b: number, v: number) => { const t = min(1, max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---- small tools -----------------------------------------------------------------------------------------
/** A ball whose radius follows the relief. */
const ball = (relief: Relief, most = 0.2): Shape => field((x, y, z) => { const l = hypot(x, y, z) || 1e-9; return (l - 1 - relief(x / l, y / l, z / l)) * 0.75; }, [0, 0, 0, 1 + most]);
/** Stand something upright on the ground, in a direction from the middle. */
const stand = (s: Shape, d: V3, relief: Relief, sink = 0.03, spin = 0): Shape => { const h = 1 + relief(...d) - sink; return move(turn(turn(s, 0, spin, 0), (acos(max(-1, min(1, d[1]))) * 180) / PI, (atan2(d[0], d[2]) * 180) / PI), d[0] * h, d[1] * h, d[2] * h); };
/** Spread things over the ball, a little untidily. Keeps the top free for the gate. */
const spread = (n: number, seed: number, f: (d: V3, r: () => number, i: number) => Shape | null, ok: (d: V3) => boolean = () => true): Shape[] => {
  const r = rand(seed), out: Shape[] = []; for (let i = 0; i < n; i++) { const y = 1 - ((i + 0.5) * 2) / n + (r() - 0.5) * (1.2 / n), a = i * 2.399963 + (r() - 0.5) * 0.9, q = sqrt(max(0, 1 - y * y)), d: V3 = [cos(a) * q, y, sin(a) * q]; if (y > 0.86 || !ok(d)) { r(); continue; } const s = f(d, r, i); if (s) out.push(s); } return out;
};
const put = (m: Mat, s: Surface, c: string | V3, t = 1): void => { if (t <= 0) return; const k = typeof c === 'string' ? rgb(c) : c; for (let i = 0; i < m.w.length; i++) m.w[i] *= 1 - t; m.w[SURFACES.indexOf(s)] += t; m.r += (k[0] - m.r) * t; m.g += (k[1] - m.g) * t; m.b += (k[2] - m.b) * t; };
/** Colour the ground, and only the ground, by direction, height above radius 1, and how level it is. */
const ground = (relief: Relief, f: (d: V3, h: number, level: number, m: Mat, edge: number) => void): NonNullable<Model['finish']> => (p, n, m, _ao, edge) => { const l = hypot(...p), d: V3 = [p[0] / l, p[1] / l, p[2] / l], h = relief(...d); if (l > 1 + h + 0.022) return; f(d, h, d[0] * n[0] + d[1] * n[1] + d[2] * n[2], m, edge); };
const base = (relief: Relief, s: Surface, c: string, most = 0.2, vary = 0.14): Shape => paint(ball(relief, most), s, c, { vary });
const globe = (name: string, shape: Shape, finish?: Model['finish'], more: Partial<Model> = {}): Model => ({ name, shape, finish, res: 0.024, tris: 3000, aoReach: 0.22, wear: 0.8, ...more });

// ---- things that grow or were built ------------------------------------------------------------------------
const tree = (h: number, seed: number, c: string): Shape => union(paint(limb([0, -0.03, 0], [0, h * 0.5, 0], h * 0.09, h * 0.07), 'bark', '#6b5442'), paint(lumpy(stretch(move(sphere(h * 0.36), 0, h * 0.66, 0), 1, 1.05, 1), h * 0.1, 6 / h, seed), 'leaf', c, { sway: 0.2 }));
const fir = (h: number, c: string): Shape => union(paint(limb([0, -0.03, 0], [0, h * 0.3, 0], h * 0.07), 'bark', '#5d4a3b'), paint(union(limb([0, h * 0.26, 0], [0, h * 0.62, 0], h * 0.27, h * 0.05), limb([0, h * 0.5, 0], [0, h * 0.97, 0], h * 0.2, h * 0.02)), 'leaf', c));
const mushroom = (h: number, seed: number, cap: string, glow: number): Shape => { const r = rand(seed), w = h * (0.42 + r() * 0.2), lean = (r() - 0.5) * h * 0.3; return union(paint(limb([0, -0.04, 0], [lean, h * 0.86, 0], h * 0.12, h * 0.08), 'skin', '#cdbb9c', { glow: glow * 0.25 }), move(union(paint(cut(ellipsoid(w, w * 0.62, w), move(box(w * 2, w, w * 2, 0), 0, -w * 0.98, 0), 0.02), 'skin', cap, { glow: glow * 0.35, vary: 0.2 }), paint(move(cyl(w * 0.84, 0.012), 0, 0.012, 0), 'skin', '#ffe2a6', { glow, vary: 0 })), lean, h * 0.86, 0)); };
const shard = (h: number, w: number, tilt: number, c: string, spin = 0): Shape => turn(turn(paint(clip(hex(w, h, 0.008), move(turn(box(w * 1.7, h, w * 3, 0.004), 0, 0, 34), -w * 0.5, 0, 0), 0.006), 'glassy', c, { glow: 0.04, vary: 0.1 }), 0, spin, 0), tilt, 0, tilt * 0.6);
const tower = (w: number, h: number, d: number, seed: number, wall: string): Shape => { const r = rand(seed), rows: Shape[] = []; for (let y = 0.05; y < h * 1.7; y += 0.075) for (const [x, z] of [[w * 0.45, d], [-w * 0.45, d], [w * 0.45, -d], [-w * 0.45, -d], [w, d * 0.3], [-w, -d * 0.3]] as [number, number][]) if (r() < 0.75) rows.push(paint(move(box(0.014, 0.02, 0.014, 0.004), x, y, z), 'plaster', r() < 0.4 ? '#ffb45e' : '#4c4a45', { lamp: r() < 0.4 ? 1 : 0, vary: 0 })); return union(paint(move(box(w, h, d, 0.012), 0, h - 0.04, 0), 'plaster', wall, { vary: 0.2 }), ...rows); };

// ---- the ten kinds ------------------------------------------------------------------------------------------
const meadow = (n: number): Model => {
  const s = n * 7.3, relief: Relief = (x, y, z) => 0.05 * fbm(x * 1.9 + s, y * 1.9, z * 1.9, 3) + 0.06 * smooth(0.2, 0.5, fbm(x * 1.5 - s, y * 1.5 + 3, z * 1.5, 3)), field4: string[] = ['#b9d06c', '#cbd67a', '#e6d27e', '#a3c264', '#d6ab70'];
  const patch = (d: V3): number => { const a = facetsId(d[0] * 2.6 + s, d[1] * 2.6, d[2] * 2.6); return a; };
  return globe(`globe_meadow_${n}`, union(base(relief, 'moss', '#b9d06c'), ...spread(120, 5 + n, (d, r, i) => stand(r() < 0.7 ? tree(0.17 + r() * 0.1, i, ['#7fa348', '#9ab552', '#d59a48'][i % 3]) : fir(0.2 + r() * 0.1, '#5a8052'), d, relief), d => fbm(d[0] * 1.9 + s * 2, d[1] * 1.9, d[2] * 1.9, 2) > 0.07), ...spread(18, 9 + n, (d, r) => stand(union(paint(move(box(0.055, 0.035, 0.04, 0.008), 0, 0.02, 0), 'plaster', '#f3e6cc'), paint(move(turn(box(0.045, 0.045, 0.05, 0.006), 0, 0, 45), 0, 0.055, 0), 'tiles', '#d0694a')), d, relief, 0.01, r() * 360), d => fbm(d[0] * 1.9 + s * 2, d[1] * 1.9, d[2] * 1.9, 2) < 0.03)),
    ground(relief, (d, h, level, m, edge) => { put(m, 'moss', field4[floor(patch(d) * 4.99)], 1); if (h > 0.045) put(m, 'rock', '#a59a88', smooth(0.05, 0.075, h) * 0.9); if (level < 0.93) put(m, 'soil', '#8a6d4e', 0.5); if (edge < -0.3) put(m, 'moss', '#7f9c4c', 0.4); }), { tris: 3600 });
};
/** Which of the cells of a broken-up ball this point is in, as a number from 0 to 1. */
const facetsId = (x: number, y: number, z: number): number => { let best = 9, id = 0; const X = floor(x), Y = floor(y), Z = floor(z), h = (a: number, b: number, c: number, k: number) => { let v = (a * 374761393 + b * 668265263 + c * 1274126177 + k * 97531) | 0; v = Math.imul(v ^ (v >>> 13), 1274126177); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; }; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const a = X + i, b = Y + j, c = Z + k, q = (x - a - h(a, b, c, 1)) ** 2 + (y - b - h(a, b, c, 2)) ** 2 + (z - c - h(a, b, c, 3)) ** 2; if (q < best) { best = q; id = h(a, b, c, 4); } } return id; };

const lantern = (n: number): Model => {
  const s = n * 3.1, relief: Relief = (x, y, z) => 0.08 * fbm(x * 2.2 + s, y * 2.2, z * 2.2, 3), caps = [['#e8c98c', 0.7], ['#7fcab6', 0.75], ['#e0917f', 0.6], ['#c9a8d8', 0.6]] as [string, number][];
  return globe(`globe_lantern_${n}`, union(base(relief, 'soil', '#8b7663'), ...spread(52, 11 + n, (d, r, i) => { const [c, g] = caps[i % 4]; return stand(mushroom(0.17 + r() ** 2 * 0.34, i + n * 50, c, g), d, relief, 0.03, r() * 360); })),
    ground(relief, (d, h, _l, m) => { put(m, 'moss', '#7c9a68', smooth(-0.15, 0.2, fbm(d[0] * 3 + s, d[1] * 3, d[2] * 3, 3))); put(m, 'soil', '#54464c', smooth(-0.01, -0.04, h) * 0.7); }), { tris: 3800 });
};
const glass = (n: number): Model => {
  const s = n * 5.7, relief: Relief = (x, y, z) => 0.05 * abs(sin((x * 3 + y * 2.2 + fbm(x * 2 + s, y * 2, z * 2, 2)) * 4)) + 0.05 * fbm(x * 2.4 + s, y * 2.4, z * 2.4, 3), tone = ['#9fd6cc', '#e9b36a', '#cfe9e0', '#86b8c4'];
  return globe(`globe_glass_${n}`, union(base(relief, 'sand', '#dcbf8c'), ...spread(17, 21 + n, (d, r, i) => stand(union(...Array.from({ length: 3 + floor(r() * 3) }, (_, k) => move(shard(0.09 + r() * 0.2, 0.035 + r() * 0.035, (r() - 0.5) * 50, tone[(i + k) % 4], r() * 90), (r() - 0.5) * 0.16, 0.05, (r() - 0.5) * 0.16))), d, relief))),
    ground(relief, (d, h, _l, m) => { const melt = smooth(0.12, 0.3, fbm(d[0] * 2.1 - s, d[1] * 2.1 + 5, d[2] * 2.1, 3)); put(m, 'glassy', '#b5763a', melt * 0.95); put(m, 'sand', '#f0dcae', smooth(0.05, 0.09, h) * (1 - melt)); }), { tris: 3400 });
};
const rime = (n: number): Model => {
  const s = n * 9.1, crack = (x: number, y: number, z: number) => abs(noise(x * 2.7 + s, y * 2.7, z * 2.7) + 0.4 * noise(x * 6 + s, y * 6, z * 6)), relief: Relief = (x, y, z) => 0.05 * fbm(x * 2 + s, y * 2, z * 2, 3) - 0.055 * smooth(0.09, 0.0, crack(x, y, z));
  return globe(`globe_rime_${n}`, union(base(relief, 'snow', '#eaf1f5'), ...spread(15, 31 + n, (d, r) => stand(paint(chiselled(union(...Array.from({ length: 4 }, () => { const a = r() * 6.3, q = r() * 0.07; return limb([cos(a) * q, -0.04, sin(a) * q], [cos(a) * q * 2.2, 0.1 + r() * 0.2, sin(a) * q * 2.2], 0.045 + r() * 0.03, 0.006); })), 0.02, 14, n), 'glassy', r() < 0.5 ? '#a8d4e6' : '#c6e3ee', { glow: 0.03 }), d, relief)), ...spread(26, 77 + n, (d, r) => stand(fir(0.13 + r() * 0.08, '#6d8a88'), d, relief), d => noise(d[0] * 3 + 9, d[1] * 3, d[2] * 3 + s) > 0.25)),
    ground(relief, (d, h, level, m) => { const c = crack(...d); put(m, 'glassy', '#6fb0cc', smooth(0.1, 0.02, c)); if (level < 0.9) put(m, 'rock', '#8e9aa3', 0.6); put(m, 'snow', '#ffffff', smooth(0.02, 0.05, h) * 0.6); }), { tris: 3200 });
};
const drowned = (n: number): Model => {
  const s = n * 4.3, relief: Relief = (x, y, z) => 0.09 * smooth(-0.15, 0.2, fbm(x * 1.6 + s, y * 1.6, z * 1.6, 3)) + 0.02 * fbm(x * 6, y * 6, z * 6, 2) - 0.05, town = (d: V3) => fbm(d[0] * 1.7 + s * 3, d[1] * 1.7, d[2] * 1.7, 2) > 0.02, walls = ['#fbeccb', '#e9dcc0', '#f1cfab', '#cfdacd'];
  return globe(`globe_drowned_${n}`, union(base(relief, 'sand', '#e6d2a8'), ...spread(150, 41 + n, (d, r, i) => stand(turn(tower(0.04 + r() * 0.04, 0.05 + r() ** 1.6 * 0.2, 0.04 + r() * 0.035, i + n * 90, walls[i % 4]), (r() - 0.5) * 16, 0, (r() - 0.5) * 16), d, relief, 0.02, r() * 90), town), ...spread(26, 53 + n, (d, r) => stand(paint(lumpy(sphere(0.03 + r() * 0.03), 0.012, 20, 1), 'salt', '#fff6e4'), d, relief))),
    ground(relief, (d, h, _l, m) => { put(m, 'glassy', '#4d8f93', smooth(-0.015, -0.045, h)); put(m, 'salt', '#fffaf0', smooth(-0.025, -0.012, h) * smooth(0.005, -0.012, h)); if (town(d)) put(m, 'sand', '#cdbfa6', 0.75); }), { res: 0.021, tris: 4200 });
};
const salt = (n: number): Model => {
  const s = n * 6.1, raw = (x: number, y: number, z: number) => (fbm(x * 1.5 + s, y * 1.5, z * 1.5, 3) + 0.55) * 5.2, relief: Relief = (x, y, z) => { const v = raw(x, y, z), f = floor(v), t = v - f; return (f + smooth(0.75, 1, t)) * 0.03 - 0.07; };
  return globe(`globe_salt_${n}`, union(base(relief, 'salt', '#fff4ea', 0.2, 0.06), ...spread(13, 61 + n, (d, r) => stand(union(paint(move(box(0.05, 0.04, 0.04, 0.012), 0, 0.02, 0), 'plaster', '#f3dccf'), paint(move(turn(box(0.045, 0.045, 0.05, 0.008), 0, 0, 45), 0, 0.055, 0), 'tiles', '#c9785a'), paint(move(box(0.012, 0.016, 0.006, 0.003), 0.012, 0.02, 0.043), 'plaster', '#ffb45e', { lamp: 1, vary: 0 })), d, relief, 0.01, r() * 360))),
    ground(relief, (d, _h, level, m) => { const v = raw(...d), t = v - floor(v); put(m, 'salt', '#ffffff', smooth(0.5, 0.78, t) * 0.8); if (level < 0.9) put(m, 'salt', '#f0b79c', 0.75); put(m, 'salt', '#ffdccb', smooth(0.3, 0, t) * 0.65); }), { tris: 3400, aoReach: 0.1 });
};
const storm = (n: number): Model => {
  const s = n * 8.7, flat: Relief = () => 0, clouds = paint(field((x, y, z) => { const l = hypot(x, y, z) || 1e-9; return (l - 0.93 - 0.075 * abs(fbm(x * 3.1 + s, y * 3.1, z * 3.1, 3)) - 0.03 * noise(x * 8, y * 8, z * 8)) * 0.7; }, [0, 0, 0, 1.12]), 'plaster', '#7c8b9c', { vary: 0.35 });
  const table = (r: () => number, big: number): Shape => { const w = big * (0.13 + r() * 0.1), h = 0.1 + r() * 0.12; return tinted(chiselled(paint(union(move(cyl(w, h, 0.03), 0, h * 0.4, 0), move(cyl(w * 0.7, h * 0.8, 0.03), w * 0.8, h * 0.1, w * 0.3)), 'rock', '#b06f4c', { vary: 0.25 }), 0.05, 6, r() * 9), (_x, y, _z, m) => { if (y > h * 1.2) put(m, 'moss', '#a3a860', 0.85); else { const b = sin(y * 60); if (b > 0.3) put(m, 'rock', '#d39a6c', 0.6); } }); };
  const bolt = (r: () => number): Shape => { const q = () => (r() - 0.5) * 0.12, a: V3 = [0, 0, 0], b: V3 = [q(), 0.12, q()], c: V3 = [q(), 0.2, q()], e: V3 = [q() * 1.5, 0.34, q()]; return paint(union(limb(a, b, 0.012), limb(b, c, 0.011), limb(c, e, 0.01, 0.005)), 'plaster', '#fff0b8', { glow: 1, vary: 0 }); };
  return globe(`globe_storm_${n}`, union(clouds, stand(table(rand(n), 1.7), [0, 1, 0], flat, 0.1), ...spread(17, 71 + n, (d, r) => stand(table(r, 1.1), d, flat, 0.12, r() * 360)), ...spread(9, 87 + n, (d, r) => stand(bolt(r), d, flat, 0.04))), undefined, { tris: 3600 });
};
const works = (n: number): Model => {
  const s = n * 2.9, plate = (x: number, y: number, z: number) => facetsId(x * 3.2 + s, y * 3.2, z * 3.2), relief: Relief = (x, y, z) => floor(plate(x, y, z) * 4) * 0.026 - 0.04, seam = (d: V3) => abs(noise(d[0] * 2.3 + s, d[1] * 2.3, d[2] * 2.3));
  const stack = (r: () => number): Shape => { const h = 0.12 + r() * 0.2, w = 0.028 + r() * 0.02; return union(paint(move(cyl(w, h, 0.006), 0, h * 0.8, 0), 'rust', '#a56b4c'), paint(move(torus(w + 0.004, 0.009), 0, h * 1.75, 0), 'hull', '#4c5254'), paint(move(sphere(w * 0.72), 0, h * 1.8, 0), 'plaster', '#ff8b3d', { glow: r() < 0.35 ? 0.9 : 0.12, vary: 0 }), paint(move(box(w * 2.1, 0.04, w * 1.7, 0.008), w * 0.6, 0.01, 0), 'hull', '#6b7172')); };
  const wheel = turn(union(paint(torus(1.13, 0.045), 'bronze', '#8d7448'), around(26, paint(move(box(0.045, 0.045, 0.03, 0.008), 1.18, 0, 0), 'bronze', '#a88a58'))), 68, 0, 14);
  return globe(`globe_works_${n}`, union(base(relief, 'rust', '#9a6a50', 0.2, 0.3), wheel, ...spread(34, 91 + n, (d, r) => stand(stack(r), d, relief, 0.02, r() * 360), d => abs(d[1] * 0.4 + d[2] * 0.92) > 0.16)),
    ground(relief, (d, _h, level, m, edge) => { const k = plate(...d); put(m, k > 0.66 ? 'hull' : k > 0.4 ? 'rust' : 'bronze', k > 0.66 ? '#6d7577' : k > 0.4 ? '#a87357' : '#7a6e4e', 0.9); const hot = smooth(0.05, 0.01, seam(d)); if (hot > 0) { put(m, 'plaster', '#ff7a2c', hot); m.glow = max(m.glow, hot * 0.85); } if (level < 0.8 && edge < 0) put(m, 'soil', '#3b302b', 0.5); }), { tris: 4000 });
};
const reef = (n: number): Model => {
  const s = n * 12.7, relief: Relief = (x, y, z) => 0.07 * fbm(x * 2.1 + s, y * 2.1, z * 2.1, 4), bone = '#efe3cb', ribs: Shape[] = [];
  for (let i = 0; i < 9; i++) { const a = ((i - 4) * 19 * PI) / 180, big = 1 - abs(i - 4) * 0.13; for (const side of [-1, 1]) { const pts: V3[] = []; for (let k = 0; k <= 6; k++) { const t = k / 6, u = side * (0.07 + t * 0.5) * big, h = 1.02 + sin(t * PI * 0.62) * 0.3 * big - (t > 0.7 ? (t - 0.7) * 0.3 : 0); pts.push([sin(u) * h, cos(u) * cos(a) * h, cos(u) * sin(a) * h]); } ribs.push(...pts.slice(1).map((p, k) => limb(pts[k], p, 0.036 * big * (1 - k * 0.1), 0.036 * big * (1 - (k + 1) * 0.1)))); } ribs.push(move(sphere(0.062 * big), 0, cos(a) * 1.05, sin(a) * 1.05)); }
  const frame = turn(paint(blend(0.03, ...ribs), 'salt', bone, { vary: 0.16 }), 96, n * 70, 22), fan = (r: () => number, c: string): Shape => paint(blend(0.02, ...Array.from({ length: 4 }, (_, k) => limb([0, -0.03, 0], [sin((k - 1.5) * 0.5) * 0.13, 0.07 + r() * 0.1, (r() - 0.5) * 0.06], 0.022, 0.03))), 'salt', c);
  return globe(`globe_reef_${n}`, union(base(relief, 'sand', '#ecc9a6'), frame, ...spread(40, 101 + n, (d, r, i) => stand(fan(r, ['#f08a68', '#ffc27a', '#7fc4b4', '#d9839f'][i % 4]), d, relief, 0.02, r() * 180))),
    ground(relief, (d, h, _l, m) => { put(m, 'salt', '#fbe6c8', smooth(0.0, 0.05, h)); put(m, 'salt', '#d98f78', smooth(0.12, 0.3, fbm(d[0] * 2.2 + s, d[1] * 2.2, d[2] * 2.2, 3)) * 0.8); put(m, 'moss', '#7fb5a0', smooth(0.12, 0.32, fbm(d[0] * 2.6 - s, d[1] * 2.6, d[2] * 2.6, 3)) * 0.8); put(m, 'soil', '#a08066', smooth(-0.01, -0.05, h) * 0.8); }), { tris: 3800 });
};
/** Not a world at all: a ship so large that it has been given an orbit. */
const hulk = (n: number): Model => {
  const s = n * 3.7, body = blend(0.08, stretch(turn(hex(0.52, 1.25, 0.05), 0, 0, 90), 1, 0.86, 1), move(stretch(sphere(0.5), 1.1, 0.8, 0.95), 1.15, 0, 0)), torn = move(turn(box(0.42, 1, 1, 0.02), 0, 0, 12), -1.32, 0.1, 0), hole = move(lumpy(sphere(0.36), 0.08, 5, n), 0.25, -0.05, 0.58);
  const skin = chiselled(cut(cut(paint(body, 'hull', '#7b8587', { vary: 0.25 }), torn, 0.02), hole, 0.02), 0.035, 5, s), ribs = Array.from({ length: 5 }, (_, i) => turn(paint(clip(torus(0.43 - i * 0.03, 0.026), move(box(1, 1, 1, 0), 0, 0, i % 2 ? -0.25 : 0.2), 0.01), 'rust', '#a1694a'), 0, 0, 90)).map((q, i) => move(q, -0.98 - i * 0.13, 0, 0));
  const decks = [-0.22, 0.02, 0.26].map(y => paint(move(box(1.0, 0.018, 0.3, 0.006), -0.35, y, 0), 'rust', '#8a5e47')), spine = paint(limb([-1.75, 0.02, 0], [0.4, 0.02, 0], 0.045), 'hull', '#525a5c');
  const lights: Shape[] = []; const r = rand(n * 13); for (let i = 0; i < 40; i++) { const x = -0.75 + r() * 1.9, side = r() < 0.5 ? 1 : -1, y = (r() - 0.5) * 0.36; lights.push(paint(move(box(0.022, 0.014, 0.02, 0.004), x, y, side * 0.45), 'plaster', '#ffb45e', { lamp: 1, glow: 0.12, vary: 0 })); }
  const bridge = union(paint(move(box(0.2, 0.09, 0.14, 0.03), 0.55, 0.48, 0), 'hull', '#8f9a9b'), paint(move(limb([0.45, 0.5, 0.05], [0.4, 0.86, 0.05], 0.014, 0.008), 0, 0, 0), 'hull', '#545c5e'), paint(move(box(0.05, 0.015, 0.142, 0.004), 0.6, 0.5, 0.002), 'plaster', '#ffb45e', { lamp: 1, vary: 0 })), junk = Array.from({ length: 9 }, (_, i) => move(turn(paint(chiselled(box(0.05 + r() * 0.06, 0.02, 0.04 + r() * 0.05, 0.006), 0.02, 9, i), i % 2 ? 'rust' : 'hull', i % 2 ? '#a06c4d' : '#79827f'), r() * 180, r() * 180, 0), -1.75 - r() * 0.45, (r() - 0.5) * 0.8, (r() - 0.5) * 0.8));
  return globe(`globe_hulk_${n}`, turn(union(skin, ...ribs, ...decks, spine, bridge, ...lights, ...junk), 0, 24 + n * 20, n === 1 ? -9 : 7), (p, nn, m, _ao, edge) => { if (nn[1] > 0.5 && fbm(p[0] * 3, 1, p[2] * 3, 2) > 0) put(m, 'moss', '#78875a', 0.55); if (edge > 0.35) put(m, 'rust', '#b98463', 0.6); }, { res: 0.026, tris: 4200 });
};

// ---- home, and the rest of the sky ---------------------------------------------------------------------------
/** Our own. The lands are only roughly where they should be: it is a globe for a mantelpiece. The Low Countries are at the top. */
const earth = (): Model => {
  const land: [number, number, number, number][] = [[-100, 46, 27, 17], [-112, 62, 34, 9], [-75, 52, 14, 12], [-102, 24, 9, 9], [-86, 14, 6, 5], [-42, 72, 12, 9], [-60, -8, 17, 14], [-65, -28, 8, 20], [2, 21, 18, 12], [24, 18, 19, 14], [24, -8, 14, 22], [47, -19, 3, 7], [12, 48, 16, 6], [35, 55, 22, 11], [17, 64, 7, 7], [-3, 54, 3.6, 5], [-8, 53, 2.6, 2.6], [-4, 40, 6, 4], [14, 42, 3, 5], [23, 40, 4, 4], [36, 39, 9, 3], [85, 60, 50, 13], [100, 38, 30, 14], [78, 21, 9, 12], [103, 14, 7, 9], [47, 24, 10, 9], [115, 0, 7, 5], [141, -5, 8, 4], [138, 37, 4, 7], [134, -25, 17, 11], [172, -42, 3, 5]];
  const V = land.map(([lo, la, a, b]) => { const p = (la * PI) / 180, q = (lo * PI) / 180; return { d: [cos(p) * sin(q), sin(p), cos(p) * cos(q)] as V3, e: [cos(q), 0, -sin(q)] as V3, n: [-sin(p) * sin(q), cos(p), -sin(p) * cos(q)] as V3, a: (a * PI) / 180, b: (b * PI) / 180 }; });
  // turn it so that 52 north, 5 east is up and south is towards the viewer
  const la = (52 * PI) / 180, lo = (5 * PI) / 180, U: V3 = [cos(la) * sin(lo), sin(la), cos(la) * cos(lo)], E: V3 = [cos(lo), 0, -sin(lo)], N: V3 = [-sin(la) * sin(lo), cos(la), -sin(la) * cos(lo)], back = (d: V3): V3 => [d[0] * E[0] + d[1] * U[0] - d[2] * N[0], d[0] * E[1] + d[1] * U[1] - d[2] * N[1], d[0] * E[2] + d[1] * U[2] - d[2] * N[2]];
  const dry = (d: V3): number => { const g = back(d); let best = g[1] < -0.93 ? 0.4 : -1; const w = 0.24 * fbm(g[0] * 5, g[1] * 5, g[2] * 5, 3); for (const v of V) { const c = g[0] * v.d[0] + g[1] * v.d[1] + g[2] * v.d[2]; if (c < 0.2) continue; const x = (g[0] * v.e[0] + g[1] * v.e[1] + g[2] * v.e[2]) / v.a, y = (g[0] * v.n[0] + g[1] * v.n[1] + g[2] * v.n[2]) / v.b; best = max(best, 1 - hypot(x, y) + w); } return best; };
  const relief: Relief = (x, y, z) => { const v = dry([x, y, z]); return v < 0 ? -0.006 : 0.018 * smooth(0, 0.12, v) + 0.035 * smooth(0.25, 0.7, v) * max(0, 0.4 + fbm(x * 5, y * 5, z * 5, 3)); };
  return globe('globe_earth', base(relief, 'glassy', '#2f7391', 0.12, 0.1), (p, _n, m) => { const l = hypot(...p), d: V3 = [p[0] / l, p[1] / l, p[2] / l], v = dry(d), g = back(d), cold = abs(g[1]); m.w.fill(0); if (v < -0.02) { put(m, 'glassy', '#2b6c8c'); put(m, 'glassy', '#4f9fae', smooth(-0.35, -0.02, v) * 0.75); if (cold > 0.95) put(m, 'snow', '#f4f8fa', 1); return; } put(m, 'moss', '#7f9c4c'); const hot = smooth(0.62, 0.3, cold) * smooth(0.12, 0.28, cold); put(m, 'sand', '#d8b878', hot * smooth(-0.2, 0.3, fbm(g[0] * 3 + 2, g[1] * 3, g[2] * 3, 2) + 0.15)); put(m, 'leaf', '#4f7a40', smooth(0.2, 0.05, cold) * 0.8); put(m, 'moss', '#64804f', smooth(0.7, 0.82, cold)); put(m, 'snow', '#f4f8fa', max(smooth(0.86, 0.94, cold), smooth(1.035, 1.05, l) * 0.8)); }, { res: 0.02, tris: 4600, aoReach: 0.12 });
};
const moon = (n: number): Model => {
  const r = rand(n * 31), pits = Array.from({ length: 26 }, () => { const y = r() * 2 - 1, a = r() * 6.283, q = sqrt(1 - y * y); return { d: [cos(a) * q, y, sin(a) * q] as V3, w: 0.1 + r() ** 3 * 0.34 }; });
  const relief: Relief = (x, y, z) => { let h = 0.04 * fbm(x * 2 + n * 5, y * 2, z * 2, 3); for (const p of pits) { const k = acos(max(-1, min(1, x * p.d[0] + y * p.d[1] + z * p.d[2]))) / p.w; if (k < 1.5) h += p.w * (k < 1 ? -0.24 * (1 - k * k) + 0.07 * k * k : 0.07 * smooth(1.5, 1, k)); } return h; };
  const tone = [['#b7b0a4', '#8d8578'], ['#c49a7c', '#8a6650'], ['#a9b5b8', '#74838a']][n - 1]; return globe(`globe_moon_${n}`, base(relief, 'rock', tone[0], 0.15), ground(relief, (_d, h, _l, m) => put(m, 'soil', tone[1], smooth(0, -0.06, h) * 0.8)), { res: 0.034, tris: 1300 });
};
/** Nothing to stand on. */
const giant = (n: number): Model => {
  const tone = [['#e2c79a', '#b9774f', '#f3e4c4', '#8f5a45'], ['#8fc0bd', '#4f8691', '#dcefe6', '#3a6474'], ['#d7a6b4', '#8d6a98', '#f1d6cf', '#5e4a78']][n - 1], s = n * 4.1;
  return globe(`globe_giant_${n}`, paint(sphere(1), 'plaster', tone[0], { vary: 0.05 }), (p, _n, m) => { const w = fbm(p[0] * 2.4 + s, p[1] * 7, p[2] * 2.4, 3), b = sin((p[1] + w * 0.07) * 13 + s) * 0.5 + 0.5, c = sin((p[1] + w * 0.05) * 29 + s * 2) * 0.5 + 0.5; put(m, 'plaster', tone[1], smooth(0.35, 0.8, b)); put(m, 'plaster', tone[2], smooth(0.62, 0.95, c) * 0.7); put(m, 'plaster', tone[3], smooth(0.75, 1, abs(p[1])) * 0.75); const e = hypot((p[0] - 0.45) * 1, (p[1] + 0.3) * 2.1, p[2] - 0.8); put(m, 'plaster', tone[3], smooth(0.3, 0.2, e)); put(m, 'plaster', tone[2], smooth(0.18, 0.1, e)); }, { res: 0.045, tris: 1500, wear: 0, aoReach: 0.05 });
};
const clouds = (n: number): Model => {
  const r = rand(300 + n), list = Array.from({ length: 9 }, (_, k) => { const lat = -0.75 + ((k * 0.618) % 1) * 1.15, lon = k * 2.4 + r(), long = 0.5 + r() * 0.7, pts: Shape[] = []; for (let j = 0; j <= 7; j++) { const u = j / 7 - 0.5, a = lon + u * long, la = lat + sin(u * 5 + k) * 0.06, w = (0.1 - abs(u) * 0.13) * (0.75 + r() * 0.5), q: V3 = [cos(la) * sin(a), sin(la), cos(la) * cos(a)]; pts.push(move(turn(stretch(sphere(max(0.03, w)), 1.35, 0.42, 0.95), (acos(q[1]) * 180) / PI, (atan2(q[0], q[2]) * 180) / PI, 0), q[0] * 1.12, q[1] * 1.12, q[2] * 1.12)); } return blend(0.05, ...pts); });
  return { name: `globe_clouds_${n}`, shape: paint(union(...list), 'snow', '#ffffff', { vary: 0.03 }), res: 0.026, tris: 1800, aoReach: 0.1, wear: 0 };
};

/** Planets are drawn by a shader now (src/view/planets.ts). Only the wrecks are still sculpted; the other shapes stay here in case somebody wants one again. */
export const models: Model[] = [1, 2].map(n => hulk(n));
/** The same again with a fifth of the triangles, for when the whole map is in view. */
models.push(...models.map(m => ({ ...m, name: m.name.replace('globe_', 'far_'), tris: Math.max(260, Math.round(m.tris * 0.2)), res: m.res * 1.5 })));
void [facets, meadow, lantern, glass, rime, drowned, salt, storm, works, reef, earth, moon, giant, clouds];
