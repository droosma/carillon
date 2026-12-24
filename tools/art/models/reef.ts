// The bone fields: what is left of animals as large as towns, half buried in pale sand. They swam between the stars and found their way by
// listening for the gates. Nothing of them was made for walking, or for biting.
//
// So they are built light, like everything that has to be carried far. A rib is two rails with a web of windows between them, and at its end
// the rails part. A vertebra is a hoop that one can walk through, because a cord as thick as a tunnel ran along the back; on top of it stand
// two sails side by side. The skull is a horn: it opens forwards, wide, with a comb of long tines hanging in the opening, and those tines rang
// when a gate was heard. In the marrow of all this grow crystals, amber and jade, and they shine at night.
import type { Model } from '../mesher.ts';
import {
  chip, clamp, cross, ease, grown, less, list, Mesh, mix, plus, ramp, shift, some, stem, tone, toward, unit, UP, type Dice, type Paint,
} from '../nature.ts';
import { blend, cut, ellipsoid, fbm, field, move, noise, rand, torus, tube, turn, union, type Mat, type Shape, type V3 } from '../sdf.ts';
import { SURFACES, type Surface } from '../surfaces.ts';

const { abs, atan2, cos, floor, hypot, max, min, PI, sin } = Math;
type V2 = [number, number];
/** Always the same number, 0 to 1, for the same whole numbers. */
const dice = (i: number, j = 0, k = 0): number => { const v = sin(i * 127.1 + j * 311.7 + k * 74.7 + 1.3) * 43758.5453; return v - floor(v); };
const rad = (deg: number): number => (deg * PI) / 180;

// ---- what it is made of ----------------------------------------------------------------------------------
const SAND = ['#b79f7c', '#d9c8a6', '#efe4ca'] as const;
const BONE = ['#9c7a4b', '#d6b988', '#efdcb6', '#f8edd6'] as const;
const IRON = '#8a4f2c', BLUE = '#5f8f8a', DARK = '#4a3826';
const AMBER = ['#7a350a', '#e59222', '#ffe0a0'] as const, JADE = ['#155a47', '#4fc496', '#dcffec'] as const;

interface Skin { /** Where the bone is spongy, 0 to 1. */ pores?: (p: V3) => number; /** Where it is broken open. */ marrow?: (p: V3) => number; seed: number; /** How high the sand has left its colour. */ dust?: number }
const wash = (m: Mat, c: V3, t: number): void => { m.r = mix(m.r, c[0], t); m.g = mix(m.g, c[1], t); m.b = mix(m.b, c[2], t); };
const cover = (m: Mat, parts: [Surface, number][]): void => { m.w.fill(0); for (const [s, w] of parts) m.w[SURFACES.indexOf(s)] += w; };
/**
 * Bone as wind, sand and water left it: bleached and polished where it sticks out, brown in every hollow, spongy near the joints, with rust and a
 * blue mineral that came up out of the ground.
 */
const aged = ({ pores = () => 0, marrow = () => 0, seed, dust = 0.05 }: Skin): NonNullable<Model['finish']> => (p, n, m, open, edge) => {
  const [x, y, z] = p, age = 0.62 + 0.55 * fbm(x * 5 + seed, y * 5, z * 5, 3) + 0.22 * n[1] + 0.3 * edge - (1 - open) * 0.85, c = ramp(BONE, clamp(age * 0.9 + 0.08));
  [m.r, m.g, m.b] = c;
  const holes = clamp(pores(p) + 0.5 * ease(0.15, 0.6, fbm(x * 9 - seed, y * 9, z * 9, 2))), inside = clamp(marrow(p));
  wash(m, tone(IRON), 0.55 * ease(0.12, 0.6, noise(x * 12 + seed, y * 3, z * 12) + 0.5 * noise(x * 31, y * 9, z * 31)) * (1 - 0.6 * max(0, n[1])));
  wash(m, tone(BLUE), 0.5 * ease(0.2, 0.55, fbm(x * 4 + seed * 3, y * 4 + 7, z * 4, 2)) * ease(dust + 0.16, dust, y));
  wash(m, tone(DARK), clamp(holes * 0.28 + inside * 0.75));
  wash(m, tone(SAND[1]), 0.75 * ease(dust + 0.02 * noise(x * 15, seed, z * 15), dust * 0.15, y) + 0.45 * ease(0.75, 1, n[1]) * clamp(0.4 + noise(x * 19, y * 9, z * 19)));
  const pitted = clamp(0.2 + 0.45 * noise(x * 6, y * 6 + seed, z * 6) + holes * 0.6, 0, 0.75);
  cover(m, [['snow', 1 - pitted], ['salt', pitted]]);
  m.glow = 0.06 * clamp(n[2] * 0.85 + 0.35);
};
/** Nothing is sculpted before the mesher asks for it: every worker loads the whole pack and bakes only a few models of it. */
const later = (name: string, make: () => Model, walk = false): Model => {
  let made: Model | null = null;
  const get = (): Model => (made ??= make());
  return {
    name, walk, get shape() { return get().shape; }, get res() { return get().res; }, get tris() { return get().tris; }, get bounds() { return get().bounds; },
    get aoReach() { return get().aoReach; }, get wear() { return get().wear; }, get finish() { return get().finish; },
  };
};

// ---- crystals --------------------------------------------------------------------------------------------
/** One crystal: six sides and a slanted point. It is darkest at its root, and lit from there at night. */
function crystal(m: Mesh, at: V3, way: V3, long: number, r: number, colors: readonly string[], seed: number): void {
  const u = unit(way), side = unit(cross(u, abs(u[1]) > 0.9 ? [1, 0, 0] : UP)), other = cross(u, side), n = 6, off = dice(seed) * 6, tip = plus(plus(plus(at, u, long), side, r * (dice(seed, 1) - 0.5)), other, r * (dice(seed, 2) - 0.5));
  const ring = (t: number, wide: number, slant: number): V3[] => list(n, i => {
    const a = off + (i * 2 * PI) / n, q = r * wide * (0.78 + 0.44 * dice(i, seed, 3));
    return plus(plus(plus(at, u, long * t + slant * cos(a) * r), side, cos(a) * q), other, sin(a) * q);
  });
  const low = ring(-0.05, 0.8, 0), high = ring(0.68, 1, 0.9);
  const flat = (...p: [V3, number][]): void => {
    const [a, b, c] = p, up = unit(cross(less(b[0], a[0]), less(c[0], a[0]))), light = 0.16 * noise(up[0] * 3 + seed, up[1] * 3, up[2] * 3);
    m.face(...p.map(([v, t]) => m.point(v, up, { on: 'glassy', rgb: shift(ramp(colors, t), light), glow: mix(0.24, 0.09, t), lamp: mix(0.8, 0.3, t) })));
  };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    flat([low[i], 0], [low[j], 0], [high[j], 0.75], [high[i], 0.75]);
    flat([high[i], 0.75], [high[j], 0.75], [tip, 1]);
  }
}
/** Crystals that grow from one root, the longest in the middle. */
function druse(m: Mesh, at: V3, way: V3, n: number, long: number, r: Dice, colors: readonly string[], open = 0.75): void {
  const u = unit(way);
  for (let i = 0; i < n; i++) {
    const t = i / n, out: V3 = unit([some(r, -1, 1), some(r, -1, 1), some(r, -1, 1)]), l = long * mix(1, 0.4, t) * some(r, 0.8, 1.15);
    crystal(m, plus(at, out, long * 0.14 * t), plus(u, out, open * (0.15 + t)), l, l * some(r, 0.12, 0.17), colors, i + floor(at[0] * 999) + floor(r() * 99));
  }
}

// ---- marks on bone ---------------------------------------------------------------------------------------
/** Which way the surface of a shape looks at a point. */
const slope = (s: Shape, [x, y, z]: V3, e = 0.0015): V3 => unit([s.d(x + e, y, z) - s.d(x - e, y, z), s.d(x, y + e, z) - s.d(x, y - e, z), s.d(x, y, z + e) - s.d(x, y, z - e)]);
/** The nearest point on the surface. */
const onto = (s: Shape, p: V3): V3 => { let q = p; for (let i = 0; i < 7; i++) q = plus(q, slope(s, q), -s.d(...q)); return q; };
/** A crack that wanders over the surface, wide where it starts and gone where it ends. */
function crack(m: Mesh, s: Shape, from: V3, way: V3, long: number, wide: number, seed: number, steps = 7): void {
  let p = onto(s, from), d = unit(way), last: [number, number] | null = null;
  for (let i = 0; i <= steps; i++) {
    const n = slope(s, p), t = i / steps, side = unit(cross(n, d)), w = wide * (0.12 + sin(PI * min(1, t * 1.15 + 0.12))) * (0.5 + 0.7 * dice(i, seed)) * 0.72, up = plus(p, n, 0.0011), ink: Paint = { on: 'snow', rgb: ramp(['#43301f', '#8f7450'], t) };
    const pair: [number, number] = [m.point(plus(up, side, -w), n, ink), m.point(plus(up, side, w), n, ink)];
    if (last) m.toward(n, last[0], last[1], pair[1]), m.toward(n, last[0], pair[1], pair[0]);
    last = pair;
    d = unit(plus(plus(d, n, -(d[0] * n[0] + d[1] * n[1] + d[2] * n[2])), side, (dice(i, seed, 3) - 0.5) * 1.3));
    p = onto(s, plus(p, d, long / steps));
  }
}
/** Pores: small hollows, dark in the middle, where a joint was. */
function pores(m: Mesh, s: Shape, near: V3, spread: number, n: number, size: number, seed: number): void {
  const r = rand(seed * 19 + 3);
  for (let i = 0; i < n; i++) {
    const p = onto(s, [near[0] + some(r, -1, 1) * spread, near[1] + some(r, -1, 1) * spread, near[2] + some(r, -1, 1) * spread]), up = slope(s, p), q = size * some(r, 0.5, 1.2), side = unit(cross(up, abs(up[1]) > 0.9 ? [1, 0, 0] : UP)), other = cross(up, side);
    const bent = [side, other].some(d => [1, -1].some(k => abs(s.d(...plus(p, d, q * k))) > q * 0.22));
    if (abs(s.d(...p)) > 0.002 || p[1] < 0.01 || bent) continue;
    const c = tone('#cdb68e'), mid = m.point(plus(p, up, 0.0008), up, { on: 'snow', rgb: tone('#4a3622') }), rim = list(5, k => {
      const a = (k * 2 * PI) / 5 + r(), out = plus([side[0] * cos(a), side[1] * cos(a), side[2] * cos(a)], other, sin(a));
      return m.point(plus(plus(p, up, 0.0012), out, q * some(r, 0.75, 1.2)), unit(plus(up, out, -0.7)), { on: 'snow', rgb: c });
    });
    for (let k = 0; k < 5; k++) m.toward(up, mid, rim[k], rim[(k + 1) % 5]);
  }
}

// ---- bones -----------------------------------------------------------------------------------------------
/** A rib. It lies in the x, y plane, on an arc that may open or close as it goes. */
interface Rib {
  /** Middle of the arc, and how far from it the rib runs, at its root and at its end. */ mid: V2; r: V2;
  /** From where to where, in degrees: 0 is +x, 90 is up. */ turn: V2;
  /** Half its width between the rails, at the root and where they part. */ wide: V2;
  /** How thick the rails are, at the root and at the end. */ rail: V2;
  /** Where the rails part, 0 to 1, and how far. */ fork: number; part: number;
  /** How many windows there are before that. */ windows: number;
  /** How far it leans along z by its end. */ sweep?: number;
  seed: number;
}
const ribAt = (o: Rib, t: number): { at: V3; way: V3 } => {
  const at = (q: number): V3 => { const a = rad(mix(o.turn[0], o.turn[1], q)), r = mix(o.r[0], o.r[1], q); return [o.mid[0] + cos(a) * r, o.mid[1] + sin(a) * r, (o.sweep ?? 0) * q ** 1.5]; };
  return { at: at(t), way: unit(less(at(min(1, t + 0.02)), at(max(0, t - 0.02)))) };
};
function rib(o: Rib): Shape {
  const { mid: [cx, cy], r: [r0, r1], turn: [a0, a1], wide, rail, fork, part, windows, sweep = 0, seed } = o, from = rad(a0), to = rad(a1), long = abs(to - from) * (r0 + r1) * 0.5;
  const middle = (from + to) / 2, gap = (fork * long) / (windows + 0.5), web = rail[0] * 0.46, reach = max(r0, r1) + rail[0];
  return field((x, y, z) => {
    let a = atan2(y - cy, x - cx);
    while (a < middle - PI) a += PI * 2;
    while (a > middle + PI) a -= PI * 2;
    const t = clamp((a - from) / (to - from)), b = mix(from, to, t), r = mix(r0, r1, t), q = hypot(x - cx - cos(b) * r, y - cy - sin(b) * r), w = z - sweep * t ** 1.5, s = t * long;
    const half = mix(wide[0], wide[1], min(1, t / fork)) + part * max(0, (t - fork) / (1 - fork)) ** 1.4, thick = mix(rail[0], rail[1], t ** 0.9) * (1 + 0.1 * noise(s * 30, seed, w * 9));
    const beam = hypot(q, abs(w) - half) - thick;
    if (t > fork + 0.05 && beam > 0.02) return beam * 0.85;
    // the web between the rails, with a window in every bay, and the last one open to the outside
    const k = floor(s / gap), u = s - (k + 0.5 + 0.16 * (dice(k, seed) - 0.5)) * gap, size = 0.82 + 0.3 * dice(k, seed, 2), hole = (hypot(u / (gap * 0.33 * size), w / (half * 0.56 * size)) - 1) * min(gap * 0.33, half * 0.56);
    const plate = max(q - web, abs(w) - half, t - fork > 0 ? (t - fork) * long : -1, -hole), h = max(0.012 - abs(beam - plate), 0) / 0.012;
    return (min(beam, plate) - h * h * 0.003) * 0.8;
  }, [cx, cy, sweep / 2, reach + wide[0] + part + abs(sweep)]);
}

/** A vertebra round the z axis, about `s` from its middle to its rim. One can walk through it. */
function hoop(s: number, seed: number, o: { sails?: number; wings?: number; keel?: number } = {}): Shape {
  const { sails = 1.85, wings = 1.5, keel = 1.12 } = o, long = s * 0.4;
  const blade = (h: number, side: number, z: number, from: number, to: number, wide: V2, thick: V2, back: number): number => {
    const t = clamp((h - from) / (to - from)), end = h - mix(from, to, t);
    const a = abs(z + back * t * s) - mix(wide[0], wide[1], t) * s, b = abs(side) - mix(thick[0], thick[1], t) * s;
    return hypot(max(a, 0), max(b, 0), end) + min(0, max(a, b)) - 0.02 * s;
  };
  return field((x, y, z) => {
    const p = hypot(x, y * 0.94), c = z / long, ang = atan2(y, x), rim = s * (0.86 + 0.13 * c * c + 0.02 * cos(ang * 3 + seed)), canal = s * (0.56 + 0.05 * c * c);
    const wall = max(p - rim, canal - p), cap = abs(z) - long * (1 - 0.1 * cos(ang * 2));
    let d = min(max(wall, cap), 0) + hypot(max(wall, 0), max(cap, 0)) - s * 0.035;
    const soft = s * 0.13, join = (e: number): void => { const h = max(soft - abs(d - e), 0) / soft; d = min(d, e) - h * h * soft * 0.25; };
    // two sails side by side, each with a window
    if (sails) {
      const v = rad(24), h = abs(x) * sin(v) + y * cos(v), side = abs(x) * cos(v) - y * sin(v), e = blade(h, side - s * 0.08, z, s * 0.7, s * sails, [0.3, 0.2], [0.07, 0.035], 0.32);
      const win = (hypot((h - s * sails * 0.72) / (s * 0.2), (z + s * 0.17) / (s * 0.1)) - 1) * s * 0.1;
      join(max(e, -win));
    }
    // wings, hanging a little, with a knob where the rib was
    if (wings) {
      const v = rad(-14), q = abs(x), h = q * cos(v) + y * sin(v), side = y * cos(v) - q * sin(v) + (0.1 * h * h) / s;
      join(blade(h, side - s * 0.06, z, s * 0.7, s * wings, [0.28, 0.17], [0.09, 0.05], 0.14));
      join(hypot(h - s * wings, side - s * 0.05, z + s * 0.12) - s * 0.15);
    }
    if (keel) join(blade(-y, x, z, s * 0.7, s * keel, [0.3, 0.2], [0.08, 0.04], 0));
    return (d + s * 0.022 * fbm((x * 2.2) / s + seed, (y * 2.2) / s, (z * 2.2) / s, 2)) * 0.8;
  }, [0, s * 0.35, 0, s * (max(sails, wings) + 0.35)]);
}

/** Sand that the wind has laid round the foot of something: an oval as wide and as deep as given, highest on one side. */
function drift(m: Mesh, at: V2, wide: V2, high: number, seed: number, n = 14): void {
  const rows = [[1.5, 0], [1.12, 0.2], [0.72, 0.68], [0, 1]], ids = rows.map(([r, h]) => list(n, (i): V3 => {
    const a = (i * 2 * PI) / n, wind = 0.55 + 0.45 * cos(a - seed * 1.7), q = r * (1 + 0.16 * noise(cos(a) * 1.5 + seed * 3, r, sin(a) * 1.5));
    return [at[0] + cos(a) * wide[0] * q, h ? 0.004 + high * h * (0.45 + 0.55 * wind) : -0.016, at[1] + sin(a) * wide[1] * q];
  }));
  const up = (k: number, i: number): V3 => {
    const a = ids[k][(i + 1) % n], b = ids[k][(i + n - 1) % n], c = ids[max(0, k - 1)][i], d = ids[min(3, k + 1)][i];
    return unit(cross(less(b, a), less(d, c)));
  };
  const pts = ids.map((row, k) => row.map((p, i) => m.point(p, k === 3 ? UP : up(k, i), { on: 'sand', rgb: shift(ramp(SAND, 0.35 + 0.22 * k * (1 + 0.4 * noise(p[0] * 20, 3, p[2] * 20))), 0) })));
  for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; m.face(pts[k][j], pts[k][i], pts[k + 1][i], pts[k + 1][j]); }
}
/** Splinters and small bones that lie about. */
function splinters(m: Mesh, n: number, from: V2, size: V2, r: Dice, seed: number): void {
  for (let i = 0; i < n; i++) {
    const a = toward(r() * 360), d = some(r, from[0], from[1]), q = some(r, size[0], size[1]), c = shift(ramp(BONE, some(r, 0.35, 0.9)), some(r, -0.12, 0.08));
    chip(m, plus([0, 0.001, 0], a, d), [q, q * 0.5, q * some(r, 0.4, 0.8)], unit([some(r, -0.5, 0.5), 1, some(r, -0.5, 0.5)]), up => ({ on: 'snow', rgb: shift(c, up[1] * 0.12), glow: 0.05, open: 0.55 }), seed * 40 + i, 5);
  }
}
/** A tine from the comb in the skull: long, a little bent, polished, with a waist where it broke off. */
function tine(m: Mesh, at: V3, way: V3, long: number, r: number, bend: V3, seed: number, sides = 6, n = 5): V3 {
  const u = unit(way), path = list(n + 1, (i): V3 => { const t = i / n; return plus(plus(at, u, long * t), bend, long * t * t); });
  stem(m, path, path.map((_, i) => r * (1 - 0.94 * (i / n) ** 1.7)), sides, (t, p, a) => ({
    on: 'snow', rgb: shift(ramp(['#8d6f49', '#d3bf98', '#ece2ca'], t * 1.3 + 0.15 * noise(p[0] * 40, p[1] * 40, seed)), 0.07 * sin(a * 2 * PI * 3 + seed)), glow: 0.02,
  }), { ribs: 0.08 });
  return path[n];
}

// ---- the skull -------------------------------------------------------------------------------------------
/** The shape of the horn: how wide it is at a place along it. It opens towards +z. */
const HORN = { y: 0.105, flat: 0.8, from: -0.03, to: 0.215 };
const hornAt = (z: number): number => 0.13 + 0.088 * clamp((z - HORN.from) / (HORN.to - HORN.from)) ** 1.9;
function skullShape(): Shape {
  const both = (s: Shape): Shape => ({ ...s, b: [0, s.b[1], s.b[2], s.b[3] + abs(s.b[0])], d: (x, y, z) => s.d(abs(x), y, z), m: (x, y, z, m) => s.m(abs(x), y, z, m) });
  const horn = (grow: number, end: number): Shape => field((x, y, z) => max((hypot(x, (y - HORN.y) / HORN.flat) - hornAt(z) - grow) * 0.75, HORN.from - z, z - end), [0, HORN.y, 0.1, 0.32]);
  const lip = field((x, y, z) => (hypot(hypot(x, (y - HORN.y) / HORN.flat) - hornAt(HORN.to), z - HORN.to) - 0.0165 - 0.004 * cos(atan2(y - HORN.y, x) * 9)) * 0.8, [0, HORN.y, HORN.to, 0.27]);
  const brow = (x: number, y: number, z: number, r: number, t: number, h: number, p: number): Shape => move(turn(torus(r, t), 90 - p, h, 0), x, y, z);
  const keel = tube([[0.034, 0.222, 0.1], [0.045, 0.262, 0.0], [0.05, 0.262, -0.12], [0.034, 0.2, -0.215]], [0.009, 0.014, 0.014, 0.008], 0.02);
  const cheek = tube([[0.205, 0.062, 0.19], [0.226, 0.06, 0.07], [0.205, 0.064, -0.06], [0.12, 0.08, -0.18]], [0.015, 0.0125, 0.0135, 0.02], 0.02);
  const outside = blend(0.028, move(ellipsoid(0.166, 0.132, 0.2), 0, 0.128, -0.055), horn(0.006, HORN.to), lip, both(union(keel, cheek)), both(brow(0.143, 0.186, 0.045, 0.054, 0.014, 66, 20)), both(brow(0.148, 0.166, -0.082, 0.03, 0.0095, 96, 18)), both(brow(0.12, 0.158, -0.158, 0.0175, 0.007, 122, 18)), move(turn(torus(0.066, 0.021), 90, 0, 0), 0, 0.115, -0.238));
  const inside = blend(0.03, move(ellipsoid(0.15, 0.115, 0.183), 0, 0.124, -0.055), horn(-0.0075, 0.4));
  const sockets = both(union(move(ellipsoid(0.07, 0.045, 0.047), 0.143, 0.186, 0.045), move(ellipsoid(0.05, 0.024, 0.024), 0.148, 0.166, -0.082), move(ellipsoid(0.04, 0.012, 0.012), 0.125, 0.158, -0.158)));
  const hurt = field((x, y, z) => (hypot(x + 0.055, y - 0.262, (z + 0.09) * 0.8) - 0.052 - 0.02 * noise(x * 40, y * 40, z * 40)) * 0.8, [-0.055, 0.262, -0.09, 0.09]);
  const cord = move(turn(ellipsoid(0.047, 0.047, 0.09), 0, 0, 0), 0, 0.115, -0.24);
  return cut(cut(cut(outside, inside, 0.006), union(sockets, cord), 0.008), hurt, 0.004);
}
/** The skull of one of them, sunk into the sand up to its jaws. Nobody has ever found the lower one. */
function skull(name: string): Model {
  const r = rand(77), m = new Mesh(), shape = skullShape();
  // the comb: tines all along the upper lip, like the strings of a harp, and gaps where they broke
  for (let i = 0; i < 17; i++) {
    const a = rad(-80 + i * 10), R = hornAt(HORN.to), at: V3 = [sin(a) * R, HORN.y + cos(a) * R * HORN.flat - 0.006, HORN.to - 0.008 - 0.006 * (i % 2)], room = at[1] - 0.012, broken = i === 4 || i === 5 || i === 12, long = broken ? 0.03 + 0.02 * r() : min(0.165, room);
    if (at[1] > 0.05) tine(m, at, [-sin(a) * 0.12, -1, -0.24], long, 0.0078, [0, 0, 0.2], i, 5, broken ? 2 : 3);
  }
  // what it saw with: a lens of clear glass, and in it more stars than there are
  const eye: V3 = [0.139, 0.186, 0.047], rows = 5, sides = 9, out = unit([0.86, 0.32, 0.38]), side = unit(cross(UP, out)), up = cross(out, side), ids: number[][] = [];
  for (let k = 0; k <= rows; k++) ids.push(list(k ? sides : 1, i => {
    const b = (k / rows) * PI * 0.5, a = (i / sides) * PI * 2, q = plus(plus([out[0] * cos(b), out[1] * cos(b), out[2] * cos(b)], side, cos(a) * sin(b)), up, sin(a) * sin(b));
    return m.point(plus(plus(eye, q, 0.047), out, -0.012), q, { on: 'glassy', rgb: ramp(['#0c1a26', '#16323c', '#2f5a58'], k / rows), glow: 0.02 });
  }));
  for (let i = 0; i < sides; i++) { m.face(ids[0][0], ids[1][i], ids[1][(i + 1) % sides]); for (let k = 1; k < rows; k++) m.face(ids[k][i], ids[k + 1][i], ids[k + 1][(i + 1) % sides], ids[k][(i + 1) % sides]); }
  for (let i = 0; i < 30; i++) {
    const river = i % 3 > 0, u = some(r, -1, 1), v = river ? 0.75 * u * u - 0.35 + 0.16 * some(r, -1, 1) : some(r, -1, 1);
    if (hypot(u, v) > 0.93) continue;
    const w = Math.sqrt(1 - (u * u + v * v)), q = plus(plus([out[0] * w, out[1] * w, out[2] * w], side, 0.8 * u - 0.6 * v), up, 0.6 * u + 0.8 * v), c = plus(plus(eye, q, 0.0478), out, -0.012), size = river ? some(r, 0.0006, 0.0012) : some(r, 0.001, 0.0019), e = unit(cross(q, UP)), f = cross(q, e);
    m.face(...[[1, 0], [0, 1], [-1, 0], [0, -1]].map(([g, h]) => m.point(plus(plus(c, e, g * size), f, h * size), q, { on: 'glassy', rgb: tone(i % 4 ? '#dcefff' : '#ffe2b0'), glow: river ? 0.4 : 0.8 })));
  }
  // crystals where the bone was hurt, and a bed of them inside
  druse(m, [-0.055, 0.225, -0.09], [-0.25, 1, 0], 6, 0.085, r, AMBER, 0.6);
  druse(m, [-0.02, -0.01, -0.03], [0.1, 1, 0.3], 7, 0.075, r, AMBER, 0.9);
  druse(m, [0.09, 0.0, 0.05], [-0.2, 1, 0.2], 4, 0.05, r, JADE, 0.9);
  crack(m, shape, [-0.02, 0.27, 0.06], [-0.4, 0, -1], 0.13, 0.0034, 1, 8);
  crack(m, shape, [0.075, 0.25, 0.02], [0.3, 0, -1], 0.16, 0.003, 2, 8);
  crack(m, shape, [-0.12, 0.2, 0.12], [0.3, 0.6, -0.6], 0.09, 0.0028, 3, 6);
  crack(m, shape, [0.11, 0.235, 0.12], [0.2, -0.3, -1], 0.07, 0.0026, 4, 5);
  for (const [c, q, k] of [[[0.1, 0.24, -0.06], 0.05, 10], [[-0.13, 0.2, 0.0], 0.06, 10], [[0.0, 0.25, 0.07], 0.05, 8]] as [V3, number, number][]) pores(m, shape, c, q, k, 0.0046, k + floor(c[0] * 50) + 20);
  drift(m, [0, -0.02], [0.215, 0.24], 0.05, 3, 18);
  splinters(m, 10, [0.24, 0.34], [0.006, 0.016], r, 5);
  const near = ([x, y, z]: V3, c: V3, r0: number): number => ease(r0, r0 * 0.35, hypot(x - c[0], y - c[1], z - c[2]));
  return grown({
    name, body: shape, res: 0.0068, tris: 1560, bounds: [[-0.26, -0.03, -0.27], [0.26, 0.31, 0.25]], mesh: m, reach: 0.12, floor: true,
    finish: aged({ seed: 4, dust: 0.06, pores: p => ease(0.18, 0.22, p[2]) * 0.8 + near(p, [0, 0.115, -0.24], 0.1), marrow: p => near(p, [-0.055, 0.262, -0.09], 0.07) }),
  });
}

/** Two pairs of ribs that still stand, and the piece of the back that they carry. The street would go through underneath, if there were one. */
function arch(name: string): Model {
  const m = new Mesh(), r = rand(31), s = 0.105, y = 0.56, ring = (z: number, seed: number, tilt: number): Shape => move(turn(hoop(s, seed, { wings: 1.45, sails: 2 }), tilt, 0, 0), 0, y, z);
  const o = (seed: number, z: number): Shape => move(rib({ mid: [0.05, 0.21], r: [0.355, 0.4], turn: [84, -46], wide: [0.03, 0.031], rail: [0.0145, 0.009], fork: 0.62, part: 0.055, windows: 5, seed }), 0, 0, z);
  const both = (a: Shape): Shape => ({ ...a, b: [0, a.b[1], a.b[2], a.b[3] + abs(a.b[0])], d: (x, y2, z) => a.d(abs(x), y2, z) });
  const body = blend(0.02, ring(0.075, 1, 4), ring(-0.075, 5, -5), both(o(1, 0.085)), both(o(2, -0.085)));
  for (const [x, z] of [[0.36, 0.1], [0.36, -0.1], [-0.36, 0.1], [-0.36, -0.1]] as V2[]) drift(m, [x, z], [0.05, 0.07], 0.024, x * 9 + z * 20, 10);
  druse(m, [0, y - s * 0.52, 0.03], [0.1, -1, 0.1], 5, 0.07, r, JADE, 0.7);
  druse(m, [0.04, y + s * 0.8, -0.02], [0.4, 1, 0], 4, 0.05, r, JADE, 0.8);
  return grown({ name, body, res: 0.0078, tris: 2300, bounds: [[-0.5, -0.05, -0.2], [0.5, 0.8, 0.2]], mesh: m, reach: 0.12, floor: true, finish: aged({ seed: 6 }) });
}

/** Ribs that stand on their own in the sand. */
function lone(name: string, o: Rib, tris: number, res = 0.0065, broken = 1): Model {
  const m = new Mesh(), whole = rib(o), { at, way } = ribAt(o, broken), r = rand(o.seed * 7), root = ribAt(o, 0.04).at;
  const torn = field((x, y, z) => (x - at[0]) * way[0] + (y - at[1]) * way[1] + (z - at[2]) * way[2] + 0.02 * noise(x * 60, y * 60, z * 60), [at[0], at[1], at[2], 1]);
  const body: Shape = broken < 1 ? { ...whole, d: (x, y, z) => max(whole.d(x, y, z), torn.d(x, y, z)) } : whole;
  if (broken < 1) for (const s of [-1, 1]) druse(m, plus(plus(at, way, -0.03), [0, 0, s * o.wide[1] * 0.9]), plus(way, [0, 0, s * 0.2]), 4, 0.055, r, AMBER, 0.5);
  // in the windows near its root, where the marrow lay open
  const bays = o.windows + 0.5;
  for (let i = 0; i < 3; i++) {
    const q = ribAt(o, ((i + 0.62) / bays) * o.fork), out = unit(cross(q.way, [0, 0, 1]));
    crystal(m, plus(q.at, out, -0.004), plus(plus(q.way, out, some(r, -0.5, 0.5)), [0, 0, some(r, -0.5, 0.5)]), some(r, 0.026, 0.04), 0.006, AMBER, i + o.seed * 11);
  }
  for (let i = 0; i < 3; i++) { const p = ribAt(o, some(r, 0.08, 0.5)); crack(m, body, plus(p.at, [0.05, 0, (i % 2 ? 1 : -1) * o.wide[0]]), p.way, some(r, 0.06, 0.13), 0.0024, i + o.seed * 5, 6); }
  drift(m, [root[0], root[2]], [0.045, o.wide[0] + 0.045], 0.03, o.seed, 12);
  return grown({ name, body, res, tris, mesh: m, reach: 0.1, floor: true, finish: aged({ seed: o.seed, marrow: p => (broken < 1 ? ease(-0.02, 0.004, torn.d(...p)) : 0) }) });
}
/** A vertebra by itself: standing, or fallen over, with crystals where the cord used to run. */
function vertebra(name: string, s: number, seed: number, pose: (b: Shape) => Shape, extra: (m: Mesh, r: Dice, body: Shape) => void, tris: number, foot: V2): Model {
  const m = new Mesh(), r = rand(seed * 13), body = pose(hoop(s, seed));
  extra(m, r, body);
  drift(m, [0, 0], foot, 0.035, seed, 14);
  splinters(m, 5, [foot[0] * 1.2, foot[0] * 1.7], [0.005, 0.013], r, seed);
  return grown({ name, body, res: s * 0.044, tris, mesh: m, reach: 0.1, floor: true, bounds: [[-s * 1.9, -0.035, -s * 1.9], [s * 1.9, s * 3, s * 1.9]], finish: aged({ seed, pores: () => 0.1 }) });
}
/** A shoulder: a fan as thin as a wall, ribbed, with a rim that the wind has eaten. It stands in the sand on its socket. */
function fan(name: string, h: number, seed: number, lean: number): Model {
  const m = new Mesh(), r = rand(seed * 5), wide = 74;
  const flat = field((x, y, z) => {
    const q = hypot(x, y + h * 0.16), a = (atan2(x, y + h * 0.16) * 180) / PI, bow = z - 0.5 * x * x - 0.16 * y * y, edge = h * (1.1 + 0.05 * noise(a * 0.09, seed, 2) + 0.035 * noise(a * 0.3, seed, 5)) - 0.001 * max(0, abs(a) - wide * 0.4) ** 1.5;
    const ridge = 0.5 + 0.5 * cos((a / wide) * PI * 9), t = q / h, thick = mix(0.022, 0.0072, ease(0.12, 0.55, t)) + 0.0045 * ridge * ease(0.2, 0.5, t) + 0.006 * ease(0.94, 1.06, t);
    const hole = min((hypot((a - 21) * 0.0175 * q, (q - h * 0.6) * 0.72) - h * 0.075), hypot((a + 17) * 0.0175 * q, (q - h * 0.78) * 0.9) - h * 0.042, hypot((a + 30) * 0.0175 * q, q - h * 0.5) - h * 0.03);
    return max(abs(bow) - thick, q - edge, (abs(a) - wide) * 0.0175 * q * 0.8, -hole) * 0.72;
  }, [0, h * 0.5, 0, h * 0.95]);
  const socket = blend(0.02, move(ellipsoid(0.05, 0.042, 0.042), 0, 0, 0), tube([[-0.012, 0.02, 0], [-0.075, 0.07, 0.012], [-0.115, 0.055, 0.02]], [0.026, 0.019, 0.024], 0.02));
  const body = turn(blend(0.03, flat, socket), lean, 0, 6);
  for (let i = 0; i < 4; i++) crack(m, body, [some(r, -0.4, 0.4) * h, h * some(r, 0.7, 1), 0.04], [some(r, -0.3, 0.3), -1, 0], h * some(r, 0.2, 0.36), 0.003, seed + i * 3, 7);
  pores(m, body, [0, 0.05, 0.04], 0.05, 10, 0.006, seed);
  drift(m, [0, 0], [0.13, 0.085], 0.045, seed, 14);
  return grown({ name, body, res: 0.0068, tris: 640, mesh: m, reach: 0.1, floor: true, bounds: [[-h, -0.04, -h * 0.5], [h, h * 1.25, h * 0.5]], finish: aged({ seed, pores: ([x, y]) => ease(h * 0.85, h * 1.05, hypot(x, y)) * 0.6 }) });
}
/** The end of a back, or the beginning of one: small vertebrae, still in line. */
function row(name: string, seed: number, n: number): Model {
  const m = new Mesh(), r = rand(seed * 3), parts = list(n, i => {
    const t = i / (n - 1), s = mix(0.062, 0.03, t), x = -0.17 + 0.36 * t ** 0.86, z = 0.05 * sin(t * 3 + seed);
    return move(turn(turn(hoop(s, i + seed, { sails: 2.1, wings: 1.5, keel: 0 }), some(r, -9, 9), 90 - 24 * cos(t * 3 + seed), 0), 0, 0, some(r, -8, 8)), x, s * 0.42 - 0.01 * t, z);
  });
  drift(m, [-0.02, 0.01], [0.17, 0.05], 0.014, seed, 14);
  splinters(m, 6, [0.08, 0.2], [0.004, 0.01], r, seed);
  return grown({ name, body: union(...parts), res: 0.0052, tris: 720, mesh: m, reach: 0.07, floor: true, bounds: [[-0.28, -0.02, -0.14], [0.28, 0.17, 0.14]], finish: aged({ seed, dust: 0.03 }) });
}
/** A limb that broke off above the ground: a wall of bone round a hollow, and in the hollow the marrow has turned to crystal. */
function stump(name: string, seed: number, wide: number, h: number, colors: readonly string[]): Model {
  const m = new Mesh(), r = rand(seed * 23), lean = some(r, -8, 8), body = turn(field((x, y, z) => {
    const a = atan2(z, x), q = hypot(x, z * 1.12), out = wide * (1 + 0.1 * cos(a * 2 + seed) + 0.05 * cos(a * 3)) * (0.86 + 0.5 * clamp(1 - y / h) ** 3), top = h * (0.72 + 0.3 * noise(cos(a) * 1.3 + seed, 3, sin(a) * 1.3) + 0.12 * noise(cos(a) * 5, seed, sin(a) * 5));
    return max(q - out, out * 0.64 - q, y - top) * 0.72;
  }, [0, h * 0.4, 0, h + wide * 2]), lean, 0, lean * 0.6);
  druse(m, [0, h * 0.3, 0], [0.1, 1, 0.05], 9, h * 0.72, r, colors, 0.45);
  druse(m, [wide * 1.3, 0, wide * 0.8], [0.7, 1, 0.4], 4, h * 0.32, r, colors, 0.8);
  for (let i = 0; i < 3; i++) crack(m, body, plus([0, h * some(r, 0.45, 0.6), 0], toward(i * 120 + some(r, -30, 30)), wide * 1.2), [0, -1, 0], h * some(r, 0.3, 0.45), 0.0034, seed + i, 6);
  drift(m, [0, 0], [wide * 1.35, wide * 1.35], 0.03, seed, 12);
  splinters(m, 6, [wide * 1.7, wide * 2.4], [0.005, 0.014], r, seed + 3);
  return grown({ name, body, res: 0.0062, tris: 420, mesh: m, reach: 0.08, floor: true, bounds: [[-wide * 2, -0.03, -wide * 2], [wide * 2, h * 1.3, wide * 2]], finish: aged({ seed, marrow: ([x, y, z]) => ease(wide * 0.74, wide * 0.6, hypot(x, z)) * ease(0, 0.02, y) }) });
}
/** Tines that fell out of a comb, and stand in the sand as they came down. */
function tines(name: string, seed: number, list3: [x: number, z: number, h: number, compass: number, up: number][]): Model {
  const m = new Mesh(), r = rand(seed * 29);
  for (const [i, [x, z, h, compass, up]] of list3.entries()) {
    tine(m, [x, -0.02, z], toward(compass, up), h, h * 0.075, [toward(compass)[0] * 0.18, -0.08, toward(compass)[2] * 0.18], seed + i, 7);
    drift(m, [x, z], [h * 0.12, h * 0.12], 0.016, seed + i * 2, 9);
  }
  splinters(m, 7, [0.05, 0.14], [0.005, 0.013], r, seed);
  return grown({ name, mesh: m, reach: 0.07, floor: true });
}
/** Hollow ground: a heap of sand that something keeps clean, with a way in. */
function burrow(name: string, seed: number, wide: number, high: number): Model {
  const m = new Mesh(), r = rand(seed * 41), n = 16, rings: [number, number][] = [[0, 0.05], [0.2, 0.06], [0.3, 0.55], [0.4, 1], [0.52, 0.86], [0.75, 0.34], [1, -0.14]];
  const low = seed * 1.3, at = rings.map(([q, h]) => list(q ? n : 1, (i): V3 => {
    const a = (i * 2 * PI) / n, open = 0.5 + 0.5 * cos(a - low), rough = 1 + 0.12 * noise(cos(a) * 2 + seed, q * 3, sin(a) * 2);
    return [cos(a) * wide * q * rough + cos(low) * wide * 0.12 * (1 - q), 0.003 + high * h * (h > 0.1 ? 1 - 0.62 * open ** 2 : 1), sin(a) * wide * q * rough + sin(low) * wide * 0.12 * (1 - q)];
  }));
  const shade = [0, 0.02, 0.3, 0.9, 0.8, 0.62, 0.5], ids = at.map((row, k) => row.map((p, i) => {
    if (!k) return m.point(p, UP, { on: 'glassy', rgb: tone('#120d0a') });
    const a = row[(i + 1) % n], b = row[(i + n - 1) % n], c = at[k - 1][k > 1 ? i : 0], d = at[min(rings.length - 1, k + 1)][i];
    return m.point(p, unit(cross(less(a, b), less(d, c))), { on: k < 2 ? 'glassy' : 'sand', rgb: k < 3 ? ramp(['#120d0a', '#6d5a40'], shade[k] * 1.6) : ramp(SAND, shade[k] + 0.2 * noise(p[0] * 20, k, p[2] * 20)) });
  }));
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; m.toward(UP, ids[0][0], ids[1][i], ids[1][j]); for (let k = 1; k < rings.length - 1; k++) { m.toward(UP, ids[k][i], ids[k][j], ids[k + 1][i]); m.toward(UP, ids[k + 1][i], ids[k][j], ids[k + 1][j]); } }
  // two small lights, close together, well inside
  for (const u of [-1, 1]) m.toward(UP, ...[0, 120, 240].map(d => m.point(plus([cos(low + 1.57) * u * wide * 0.05 + cos(low) * wide * 0.06, 0.0065, sin(low + 1.57) * u * wide * 0.05 + sin(low) * wide * 0.06], toward(d), 0.0022), UP, { on: 'glassy', rgb: tone('#d8fff0'), glow: 0.3, lamp: 0.6 })) as [number, number, number]);
  splinters(m, 9, [wide * 0.6, wide * 1.15], [0.006, 0.017], r, seed);
  return grown({ name, mesh: m, reach: 0.05, floor: true });
}
/** What was too small to be buried. */
function bits(name: string, seed: number, n: number, colors?: readonly string[]): Model {
  const m = new Mesh(), r = rand(seed * 37);
  splinters(m, n, [0.01, 0.12], [0.005, 0.02], r, seed);
  for (let i = 0; i < 3; i++) { // thin ribs of something small, half in the sand
    const at = plus([0, -0.004, 0], toward(r() * 360), some(r, 0.01, 0.07)), a = r() * 360, w = toward(a), l = some(r, 0.05, 0.1), path = list(6, (k): V3 => plus(plus(at, w, l * (k / 5)), UP, sin((k / 5) * PI) * l * 0.42 - 0.003));
    stem(m, path, [0.0054, 0.0058, 0.0054, 0.0046, 0.0036, 0.0018], 5, t => ({ on: 'snow', rgb: ramp(['#c2a679', '#efe2c4'], t), glow: 0.06, open: 0.6 }));
  }
  if (colors) druse(m, [some(r, -0.03, 0.03), -0.004, some(r, -0.03, 0.03)], [0.2, 1, 0], 5, 0.04, r, colors, 1);
  return grown({ name, mesh: m, reach: 0.05, floor: true });
}

// ---- the sand --------------------------------------------------------------------------------------------
/** Half the distance between two sides of a tile. */
const SIDE = 0.87 * 0.8660254;
/** A point on the sand, or so far above it. */
type On = (x: number, z: number, up?: number) => V3;
/** Splinters of bone between the waves, none of them near the gate. */
function gravel(m: Mesh, on: On, r: Dice, n: number, seed: number): void {
  for (let i = 0; i < n; i++) {
    const p = toward(r() * 360), d = some(r, 0.24, 0.7), q = some(r, 0.004, 0.013), x = p[0] * d, z = p[2] * d, light = some(r, 0.4, 0.8);
    if (max(abs(x), abs(x) * 0.5 + abs(z) * 0.866) > SIDE - 0.03) continue;
    chip(m, on(x, z), [q, q * 0.5, q * 0.7], [some(r, -0.5, 0.5), 1, some(r, -0.5, 0.5)], up => ({ on: 'snow', rgb: shift(ramp(BONE, light), up[1] * 0.1), glow: 0.05, open: 0.55 }), i + seed, 5);
  }
}
interface Field {
  seed: number;
  /** Banks of sand: where, how far they reach, how high. */ banks: [x: number, z: number, r: number, h: number][];
  bones: () => Shape;
  /** What grows, and what lies about. */ more: (m: Mesh, on: On, r: Dice) => void;
  tris: number;
}
/**
 * Pale sand, combed by the wind. The skin follows the waves: one row of points along every crest and one along every hollow, so that a crest is
 * a line and not a smear. Crests wander, fork and die out; round the gate they are almost gone.
 */
function dune({ seed, banks, bones, more, tris }: Field): Model {
  const m = new Mesh(), r = rand(seed * 211), WAVES = 23, ACROSS = 26, zEnd = (x: number): number => (SIDE - abs(x) * 0.5) / 0.8660254;
  const land = (x: number, z: number): number => {
    const far = ease(0.16, 0.62, hypot(x, z)), swell = 0.055 * fbm(x * 1.5 + seed * 5, 2, z * 1.1, 2) * far + 0.012 * fbm(x * 3.6, seed, z * 3.6, 2);
    return 0.012 + swell + banks.reduce((s, [a, b, q, h]) => s + h * Math.exp(-((x - a) ** 2 + (z - b) ** 2) / (q * q)), 0);
  };
  /** How strong the waves are at a point. */
  const comb = (x: number, z: number): number => (0.42 + 0.58 * ease(0.12, 0.36, hypot(x, z))) * clamp(0.72 + 1.7 * fbm(x * 2.6 - seed, 9, z * 3.4, 2)) * ease(SIDE, SIDE - 0.05, max(abs(x), abs(x) * 0.5 + abs(z) * 0.8660254));
  const grade = (x: number, z: number): V2 => [(land(x + 0.01, z) - land(x - 0.01, z)) / 0.02, (land(x, z + 0.01) - land(x, z - 0.01)) / 0.02];
  const long = (2 * SIDE) / WAVES, HIGH = 0.0052, CREST = 0.7;
  // every row twice: once as the end of one slope, once as the start of the next
  interface Row { at: V3[]; crest: boolean }
  const rows: Row[] = [];
  for (let i = 0; i <= WAVES * 2; i++) {
    const crest = i % 2 === 1, uneven = 0.3 * (dice(floor(i / 2), seed) - 0.5) * min(1, i, WAVES * 2 - i), x0 = -SIDE + (floor(i / 2) + uneven + (crest ? CREST : 0)) * long, fix = ease(0, 0.12, SIDE - abs(x0));
    rows.push({ crest, at: list(ACROSS + 1, (j): V3 => {
      const t = (j / ACROSS) * 2 - 1, z0 = t * zEnd(x0), x = x0 + fix * (0.12 * noise(x0 * 1.5 + seed, 1, z0 * 1.9) + 0.034 * noise(x0 * 3.4, seed, z0 * 5.5) + 0.009 * noise(x0 * 9, seed + 4, z0 * 15)), z = t * zEnd(x);
      return [x, land(x, z) + (crest ? 1 : -1) * HIGH * comb(x, z), z];
    }) });
  }
  const paint = (p: V3, crest: boolean): Paint => {
    const [x, , z] = p, k = comb(x, z), patch = fbm(x * 2.4 + seed, 5, z * 2.4, 3), c = ramp(SAND, clamp(0.56 + 0.5 * patch + (crest ? 0.24 : -0.26) * k));
    const rust = ease(0.1, 0.5, fbm(x * 1.7 - seed * 2, 11, z * 1.7, 2)) * 0.28;
    return { on: 'sand', rgb: [mix(c[0], 0.78, rust), mix(c[1], 0.6, rust), mix(c[2], 0.44, rust)] };
  };
  const put = (row: Row, slopeAt: (k: number) => number): number[] => row.at.map(p => {
    const [gx, gz] = grade(p[0], p[2]), k = comb(p[0], p[2]);
    return m.point(p, unit([-gx - slopeAt(k), 1, -gz]), paint(p, row.crest));
  });
  for (let i = 1; i < rows.length; i++) {
    const up = rows[i].crest, steep = up ? (2 * HIGH) / (CREST * long) : (-2 * HIGH) / ((1 - CREST) * long);
    const a = put(rows[i - 1], k => steep * k * (up ? 0.2 : 1.15)), b = put(rows[i], k => steep * k * (up ? 1.2 : 0.45));
    for (let j = 0; j < ACROSS; j++) { m.toward(UP, a[j], a[j + 1], b[j]); m.toward(UP, b[j], a[j + 1], b[j + 1]); }
  }
  // the broken sides of the tile
  const rim: V3[] = [...rows[0].at, ...rows.slice(1).map(q => q.at[ACROSS]), ...[...rows[rows.length - 1].at].reverse().slice(1), ...[...rows].reverse().slice(1).map(q => q.at[0])].filter((_, i) => i % 3 === 0), n = rim.length;
  const wall = rim.map((p, i) => {
    const out = unit([p[0], 0, p[2]]), deep = 0.2 + 0.03 * dice(i, seed);
    return [m.point(p, out, { on: 'sand', rgb: tone(SAND[0]) }), m.point(plus([p[0] * 0.985, -deep, p[2] * 0.985], UP, 0), out, { on: 'sand', rgb: tone('#7d6849') })];
  });
  for (let i = 0; i < n; i++) { const a = wall[i], b = wall[(i + 1) % n], out = unit([rim[i][0] + rim[(i + 1) % n][0], 0, rim[i][2] + rim[(i + 1) % n][2]]); m.toward(out, a[0], b[0], a[1]); m.toward(out, a[1], b[0], b[1]); }

  const solid = bones(), on = (x: number, z: number, up = 0): V3 => [x, land(x, z) + up, z];
  more(m, on, r);
  // the mesher finds out how high people stand by going straight down from y = 1.2: they stand on the sand, not on a rib over their heads
  let column: V2 = [NaN, NaN];
  const body: Shape = { ...solid, d: (x, y, z) => {
    if (y === 1.2) column = [x, z];
    return x === column[0] && z === column[1] ? (y - land(x, z)) * 0.8 : solid.d(x, y, z);
  } };
  const look = aged({ seed, dust: 0.05 });
  return grown({ name: `reef_${seed}`, body, res: 0.0085, tris, bounds: [[-0.86, -0.05, -0.9], [0.86, 0.32, 0.9]], mesh: m, reach: 0.09, walk: true, finish: ([x, y, z], q, k, open, e) => look([x, y - land(x, z), z], q, k, open, e) });
}
const both = (n: number, f: (i: number) => Shape): Shape => union(...list(n, f));

const TILES: Model[] = [
  // the edge of a ribcage: the stumps of ribs in a row, and one that has come down
  later('reef_1', () => dune({
    seed: 1, tris: 1500, banks: [[-0.6, 0.1, 0.22, 0.045], [-0.56, -0.3, 0.16, 0.03], [0.5, 0.45, 0.2, 0.03]],
    bones: () => union(
      both(5, i => move(rib({ mid: [-0.36, -0.12], r: [0.3, 0.33], turn: [178, [128, 146, 116, 150, 134][i]], wide: [0.036, 0.034], rail: [0.0145, 0.009], fork: 0.9, part: 0.02, windows: 3, seed: i + 3 }), 0, 0, -0.46 + i * 0.215)),
      move(turn(turn(rib({ mid: [0, -0.3], r: [0.36, 0.4], turn: [40, 140], wide: [0.036, 0.028], rail: [0.014, 0.006], fork: 0.66, part: 0.05, windows: 5, seed: 9 }), 74, 0, 0), 0, 28, 0), 0.44, -0.25, 0.4),
    ),
    more: (m, on, r) => {
      druse(m, on(-0.6, -0.12, -0.006), [0.4, 1, 0.1], 6, 0.07, r, AMBER, 0.9);
      druse(m, on(0.52, 0.34, -0.006), [-0.2, 1, 0.3], 5, 0.05, r, JADE, 0.9);
      gravel(m, on, r, 26, 60);
    },
  })),
  // beside a backbone that goes under and comes up again
  later('reef_2', () => dune({
    seed: 2, tris: 1900, banks: [[0.24, -0.58, 0.2, 0.035], [0.6, -0.2, 0.16, 0.035], [-0.5, 0.42, 0.2, 0.03]],
    bones: () => both(3, i => {
      const a = rad(-92 + i * 34), d = 0.63, s = [0.15, 0.165, 0.14][i];
      return move(turn(turn(hoop(s, i + 2, { sails: 1.3, wings: 1.3, keel: 0 }), [8, -7, 12][i], 0, [6, -9, 15][i]), 0, 92 - i * 34, 0), cos(a) * d, [-0.07, -0.05, -0.075][i], sin(a) * d);
    }),
    more: (m, on, r) => {
      druse(m, on(0.3, -0.5, 0), [-0.3, 1, 0.5], 6, 0.075, r, JADE, 0.8);
      druse(m, on(0.6, -0.1, 0), [-0.6, 1, 0], 5, 0.055, r, AMBER, 0.9);
      gravel(m, on, r, 26, 90);
    },
  })),
  // open sand. What lies under it shows in three places only
  later('reef_3', () => dune({
    seed: 3, tris: 1500, banks: [[-0.44, -0.44, 0.2, 0.045], [-0.6, -0.14, 0.14, 0.03], [0.46, 0.38, 0.24, 0.04], [0.3, 0.6, 0.16, 0.03]],
    bones: () => union(
      move(turn(turn(hoop(0.23, 4, { sails: 0, wings: 1.25, keel: 0 }), 12, 0, -9), 0, 38, 0), -0.47, -0.115, -0.38),
      both(3, i => move(turn(rib({ mid: [-0.2, -0.14], r: [0.24, 0.2], turn: [20, [96, 128, 84][i]], wide: [0.034, 0.03], rail: [0.0135, 0.006], fork: 0.7, part: 0.03, windows: 4, seed: i + 14 }), 0, 212, 0), 0.38 + i * 0.05, 0, 0.62 - i * 0.2)),
    ),
    more: (m, on, r) => {
      druse(m, on(-0.4, -0.3, -0.004), [0.4, 1, 0.5], 7, 0.08, r, JADE, 0.8);
      druse(m, on(0.6, 0.2, -0.006), [0.2, 1, -0.2], 5, 0.05, r, AMBER, 0.9);
      gravel(m, on, r, 26, 120);
    },
  })),
];

const RIBS: [Rib, number, number][] = [
  [{ mid: [-0.52, 0.02], r: [0.6, 0.72], turn: [-8, 74], wide: [0.054, 0.04], rail: [0.018, 0.006], fork: 0.62, part: 0.075, windows: 7, sweep: -0.08, seed: 1 }, 700, 1],
  [{ mid: [-0.42, -0.04], r: [0.47, 0.5], turn: [-4, 100], wide: [0.05, 0.04], rail: [0.017, 0.008], fork: 0.7, part: 0.05, windows: 6, sweep: 0.06, seed: 2 }, 560, 0.6],
  [{ mid: [-0.3, 0.0], r: [0.35, 0.42], turn: [-8, 78], wide: [0.044, 0.034], rail: [0.0155, 0.005], fork: 0.55, part: 0.07, windows: 5, sweep: 0.05, seed: 3 }, 640, 1],
];
export const models: Model[] = [
  ...TILES,
  later('reef_skull_1', () => skull('reef_skull_1')),
  later('reef_arch_1', () => arch('reef_arch_1')),
  ...RIBS.map(([o, tris, broken], i) => later(`reef_rib_${i + 1}`, () => lone(`reef_rib_${i + 1}`, o, tris, 0.0065, broken))),
  later('reef_ring_1', () => vertebra('reef_ring_1', 0.16, 2, b => move(turn(b, 4, 0, 7), 0, 0.12, 0), (m, r, b) => {
    druse(m, [-0.05, 0.03, 0], [0.5, 1, 0.3], 5, 0.07, r, AMBER, 0.8);
    crack(m, b, [0.07, 0.25, 0.06], [0.3, 0.8, 0], 0.09, 0.003, 4);
    crack(m, b, [-0.11, 0.17, 0.07], [0, -1, 0.2], 0.08, 0.003, 5);
    pores(m, b, [0, 0.12, 0.07], 0.14, 12, 0.006, 3);
  }, 580, [0.17, 0.1])),
  later('reef_ring_2', () => vertebra('reef_ring_2', 0.13, 5, b => move(turn(turn(b, -74, 0, 0), 0, 0, 12), 0, 0.055, 0), (m, r, b) => {
    druse(m, [0, 0.03, 0], [0.1, 1, 0.1], 8, 0.1, r, JADE, 0.8);
    pores(m, b, [0, 0.1, 0], 0.12, 10, 0.0055, 6);
  }, 560, [0.18, 0.18])),
  later('reef_fan_1', () => fan('reef_fan_1', 0.34, 1, -10)), later('reef_fan_2', () => fan('reef_fan_2', 0.26, 4, 14)),
  later('reef_row_1', () => row('reef_row_1', 1, 5)), later('reef_row_2', () => row('reef_row_2', 4, 4)),
  later('reef_stump_1', () => stump('reef_stump_1', 1, 0.062, 0.17, AMBER)), later('reef_stump_2', () => stump('reef_stump_2', 2, 0.05, 0.12, JADE)),
  later('reef_tine_1', () => tines('reef_tine_1', 1, [[0, 0, 0.27, 30, 74], [0.05, 0.03, 0.17, 80, 58], [-0.05, 0.035, 0.13, 250, 48]])),
  later('reef_tine_2', () => tines('reef_tine_2', 6, [[0, 0, 0.2, 200, 66], [0.045, -0.03, 0.11, 100, 40]])),
  later('reef_burrow_1', () => burrow('reef_burrow_1', 1, 0.11, 0.05)), later('reef_burrow_2', () => burrow('reef_burrow_2', 3, 0.085, 0.036)),
  later('reef_bits_1', () => bits('reef_bits_1', 1, 11)), later('reef_bits_2', () => bits('reef_bits_2', 2, 8, AMBER)), later('reef_bits_3', () => bits('reef_bits_3', 3, 7, JADE)),
];
