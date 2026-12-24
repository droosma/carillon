// Glass desert: a plain of sand that was melted in one second, and what that second left behind.
//
// The melt set as a crust, and the crust cracked while it cooled. Where it was thrown up it stopped in the air, as walls with torn tops. Where
// the flash ran down into the sand it left hollow tubes, and the wind has dug them out since. Where there was gas in it, it blew up and burst.
//
// Nothing here is soft, and hardly anything is sculpted: it is cut from flat faces. One cannot see through anything in this game, so glass is
// drawn the way a painter does it. It is dark where it is thick and pale where it is thin; every edge has light in it; and between the edges it
// falls apart into areas with hard borders, because that is what the far side of a piece of glass looks like through the near side.
import type { Model } from '../mesher.ts';
import { blend3, clamp, cross, dot, ease, grown, less, Mesh, mix, plus, ramp, tone, toward, unit, type Paint } from '../nature.ts';
import { R } from '../parts.ts';
import { fbm, noise, rand, type Mat, type Shape, type V3 } from '../sdf.ts';
import { stuff, structure, type Kit } from '../structure.ts';
import { SURFACES, type Surface } from '../surfaces.ts';

const { abs, atan2, cos, floor, hypot, max, min, PI, round, sin } = Math;
export type Dice = () => number;
export type V2 = [number, number];
/** A colour in five steps, from where it is as thick as a wall to where it is as thin as paper. */
export type Tints = readonly string[];
export const some = (r: Dice, a: number, b: number): number => a + (b - a) * r();
export const list = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
export const UP: V3 = [0, 1, 0];

const GREEN: Tints = ['#0c2f28', '#1d6351', '#4fae91', '#aeead2', '#f0fff8'];
/** Smoke leans towards violet: plain grey would be slate. */
const SMOKE: Tints = ['#191725', '#433e58', '#80779a', '#c3bbd2', '#f8f2fb'];
const ROSE: Tints = ['#38131d', '#86394a', '#c97a80', '#f0bcae', '#fff1e6'];
/** Blown thin: bottle green at the root, smoke halfway, rose where it tears. */
const FILM: Tints = ['#0c2c29', '#2a6156', '#77857f', '#d39694', '#fff0e4'];
/** What the sand is made of. */
const SAND: Tints = ['#6e6864', '#a39a90', '#cbbeb0', '#dfd2c4', '#efe6da'];
/** Glass that has not set yet. */
const MELT: Tints = ['#3a0f0c', '#8f2412', '#e0561c', '#ffa04a', '#ffe2a8'];

/** Glass. `thin` goes from 0, as thick as a wall, to 1, an edge with light in it. */
const glass = (tints: Tints, thin: number, light = 1): Paint => {
  const t = clamp(thin);
  return { on: 'glassy', rgb: ramp(tints, t), glow: light * (0.012 + 0.06 * t + 0.2 * t ** 7) };
};

// ---- flat outlines, and how brittle things break ---------------------------------------------------------
export const around = <T>(p: T[], i: number): T => p[(i + p.length) % p.length];
export const blend2 = (a: V2, b: V2, t: number): V2 => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
export const middle = (p: V2[]): V2 => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
export const areaOf = (p: V2[]): number => p.reduce((s, [x, y], i) => s + x * around(p, i + 1)[1] - around(p, i + 1)[0] * y, 0) / 2;
const holds = (p: V2[], [x, y]: V2): boolean =>
  p.every(([a, b], i) => { const [c, d] = around(p, i + 1); return (c - a) * (y - b) - (d - b) * (x - a) >= 0; });
/** What is left of an outline on the left side of a line. */
export const leftOf = (p: V2[], at: V2, way: V2): V2[] => {
  const side = ([x, y]: V2): number => way[0] * (y - at[1]) - way[1] * (x - at[0]);
  return p.flatMap((a, i): V2[] => {
    const b = around(p, i + 1), s = side(a), t = side(b), k = s / (s - t);
    return [...(s >= 0 ? [a] : []), ...(s * t < 0 ? [[mix(a[0], b[0], k), mix(a[1], b[1], k)] as V2] : [])];
  });
};
/** Breaks an outline the way glass does when it cools: one crack after the other, each from side to side of what the last one left. */
export function crackle(p: V2[], r: Dice, size: (at: V2) => number): V2[][] {
  const c = middle(p);
  if (areaOf(p) < size(c) ** 2 * some(r, 0.6, 1.5)) return [p];
  let far = 0, long: V2 = [1, 0];
  for (const a of p) for (const b of p) {
    const d = hypot(b[0] - a[0], b[1] - a[1]);
    if (d > far) { far = d; long = [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; }
  }
  const turn = PI / 2 + some(r, -0.5, 0.5), k = far * some(r, -0.17, 0.17), at: V2 = [c[0] + long[0] * k, c[1] + long[1] * k];
  const way: V2 = [long[0] * cos(turn) - long[1] * sin(turn), long[0] * sin(turn) + long[1] * cos(turn)];
  return [way, [-way[0], -way[1]] as V2].flatMap(w => crackle(leftOf(p, at, w), r, size));
}
/** The same outline, smaller: every side moves inwards, all by as much or each by its own distance. It keeps its number of corners. */
export function inset(p: V2[], d: number | ((side: number) => number)): V2[] {
  const n = p.length, by = typeof d === 'number' ? (): number => d : d;
  const inward = (a: V2, b: V2): V2 => { const l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(a[1] - b[1]) / l, (b[0] - a[0]) / l]; };
  const inner = p.map((c, i): V2 => {
    const a = inward(around(p, i - 1), c), b = inward(c, around(p, i + 1)), k = a[0] * b[0] + a[1] * b[1], da = by((i + n - 1) % n), db = by(i);
    if (k > 0.97) return [c[0] + ((a[0] + b[0]) * (da + db)) / 4, c[1] + ((a[1] + b[1]) * (da + db)) / 4];
    const s = (da - k * db) / (1 - k * k), t = (db - k * da) / (1 - k * k), x = a[0] * s + b[0] * t, y = a[1] * s + b[1] * t, most = min(1, (2.6 * max(da, db)) / (hypot(x, y) || 1));
    return [c[0] + x * most, c[1] + y * most];
  });
  return inner.map((q, i) => { // a short side can turn inside out: close it
    const j = (i + 1) % n, b = inner[j], back = (b[0] - q[0]) * (p[j][0] - p[i][0]) + (b[1] - q[1]) * (p[j][1] - p[i][1]) < 0;
    return back ? [(q[0] + b[0]) / 2, (q[1] + b[1]) / 2] : q;
  });
}
/** An irregular outline with n corners, about this wide and this high, anticlockwise. */
export const chunky = (r: Dice, n: number, wide: number, high: number, rough = 0.3): V2[] => {
  const off = r() * PI * 2;
  return list(n, i => {
    const a = off + ((i + some(r, -rough, rough)) / n) * PI * 2, k = 0.5 * some(r, 1 - rough, 1);
    return [cos(a) * wide * k, sin(a) * high * k];
  });
};

// ---- flat places in space --------------------------------------------------------------------------------
/** Where the middle is, which way is right, which way is up; it looks along n. */
export interface Flat { o: V3; u: V3; v: V3; n: V3 }
export const flat = (o: V3, way: V3, up: V3 = UP): Flat => {
  const n = unit(way), u = unit(cross(abs(dot(n, up)) > 0.985 ? [0, 0, -1] : up, n));
  return { o, u, v: cross(n, u), n };
};
export const onto = (f: Flat, [a, b]: V2, high = 0): V3 => plus(plus(plus(f.o, f.u, a), f.v, b), f.n, high);
export const within = (f: Flat, p: V3): V2 => { const d = less(p, f.o); return [dot(d, f.u), dot(d, f.v)]; };
const tilted = (f: Flat, a: number, b: number): V3 => unit(plus(plus(f.n, f.u, a), f.v, b));
export const facing = (a: V3, b: V3, c: V3): V3 => unit(cross(less(b, a), less(c, a)));
/** How something looks at a point. `own` is a number from -1 to 1 that belongs to the face it is on. */
export type Skin = (p: V3, own: number) => Paint;
/** One flat piece with its own direction and its own shade. */
export function facet(m: Mesh, p: V3[], paint: (p: V3, i: number) => Paint, n = facing(p[0], p[1], p[2])): void {
  m.face(...p.map((q, i) => m.point(q, n, paint(q, i))));
}
/**
 * A flat face that falls apart into areas, as thick glass does. Each has its own shade, runs from dark to light in its own direction, and leans a
 * little its own way. Now and then one of them mirrors the sky.
 */
export function pane(m: Mesh, f: Flat, outline: V2[], area: number, lean: number, paint: Skin, r: Dice): void {
  for (const part of crackle(outline, r, () => area)) {
    if (part.length < 3) continue;
    const own = r() < 0.12 ? 2.2 : some(r, -0.9, 0.9), c = middle(part), a = r() * PI * 2, fade = some(r, 0.4, 1.1), far = max(1e-6, ...part.map(q => hypot(q[0] - c[0], q[1] - c[1])));
    const n = tilted(f, some(r, -lean, lean), some(r, -lean, lean));
    m.face(...part.map(q => { const p = onto(f, q); return m.point(p, n, paint(p, own + (fade * (cos(a) * (q[0] - c[0]) + sin(a) * (q[1] - c[1]))) / far)); }));
  }
}
/** More points along an outline, so many on each side, never quite evenly. `nick`: how deep a piece may be missing there. */
export function notched(p: V3[], count: number[], r: Dice, nick = 0): V3[] {
  const c = p.reduce((s, q) => plus(s, q, 1 / p.length), [0, 0, 0] as V3);
  return p.flatMap((a, i) => {
    const b = around(p, i + 1), n = count[i], shift = some(r, 0.7, 1.45); // the flakes get longer, or shorter, from one end to the other
    return [a, ...list(n - 1, k => { const q = blend3(a, b, clamp((k + 1 + some(r, -0.4, 0.4)) / n) ** shift); return plus(q, unit(less(c, q)), nick * r()); })];
  });
}
/** The strip between two outlines with as many points, as flakes: every triangle has its own face. `from` lies inside `to`, for who looks at it. */
export function flakes(m: Mesh, from: V3[], to: V3[], paint: (p: V3, k: number, own: number) => Paint, r: Dice): void {
  from.forEach((a, i) => {
    const b = around(from, i + 1), c = to[i], d = around(to, i + 1), own = some(r, -0.5, 1.1), other = some(r, -1.3, 0.6);
    facet(m, [c, d, a], (p, k) => paint(p, k < 2 ? 1 : 0.35, own));
    facet(m, [d, b, a], (p, k) => paint(p, k < 1 ? 0.45 : 0, other));
  });
}
/** A crack that stops halfway: a thread from the edge of a face into the middle of it, and perhaps one more off that. */
export function thread(m: Mesh, f: Flat, outline: V2[], from: V2, way: number, long: number, wide: number, paint: (p: V3) => Paint, r: Dice, forks = 1): void {
  const steps = 4;
  let a = way, p = from, w = wide, last: V2[] = [];
  for (let k = 0; k <= steps; k++) {
    const side: V2 = [-sin(a) * w, cos(a) * w], row: V2[] = k === steps ? [p] : [[p[0] - side[0], p[1] - side[1]], [p[0] + side[0], p[1] + side[1]]];
    if (last.length) {
      const ring = row.length > 1 ? [last[0], row[0], row[1], last[1]] : [last[0], row[0], last[1]];
      facet(m, ring.map(q => onto(f, q, 0.0006)), paint, f.n);
    }
    if (k === 2 && forks) thread(m, f, outline, p, a + some(r, 0.5, 1) * (r() < 0.5 ? 1 : -1), long * 0.5, w * 0.8, paint, r, forks - 1);
    last = row;
    a += some(r, -0.42, 0.42);
    const next: V2 = [p[0] + (cos(a) * long) / steps, p[1] + (sin(a) * long) / steps];
    if (!holds(outline, next)) { if (k < steps - 1) k = steps - 1; p = [mix(p[0], next[0], 0.3), mix(p[1], next[1], 0.3)]; } else p = next;
    w *= 0.78;
  }
}
/** Skin over a row of rings, hard across and smooth along. Seen from its far end a ring runs anticlockwise. A ring of one point is a tip. */
export function ridged(m: Mesh, rings: V3[][], paint: (ring: number, strip: number, side: 0 | 1, p: V3) => Paint): void {
  const n = rings[0].length, last = rings.length - 1, at = (k: number, j: number): V3 => (rings[k].length === 1 ? rings[k][0] : around(rings[k], j));
  for (let j = 0; j < n; j++) {
    const own = list(last, k => { // the direction of each piece of this strip
      const [a, b, c, d] = [at(k, j), at(k, j + 1), at(k + 1, j + 1), at(k + 1, j)];
      return cross(less(c, a), less(d, b));
    });
    const up = rings.map((_, k) => unit(plus(own[max(0, k - 1)], own[min(last - 1, k)])));
    const ids = rings.map((_, k) => ([0, 1] as const).map(s => m.point(at(k, j + s), up[k], paint(k, j, s, at(k, j + s)))));
    for (let k = 0; k < last; k++) {
      if (rings[k + 1].length === 1) m.face(ids[k][0], ids[k][1], ids[k + 1][0]);
      else m.face(ids[k][0], ids[k][1], ids[k + 1][1], ids[k + 1][0]);
    }
  }
}

// ---- sand ------------------------------------------------------------------------------------------------
/** Coarse sand, made of glass: grey where it is old, rose and green where it has only just come off something. */
const sandAt = (x: number, z: number, light = 0): Paint => {
  const tint = fbm(x * 1.9 + 3, 5, z * 1.9, 3) * 2.2, c = ramp(SAND, 0.56 + light + 0.17 * noise(x * 11, 3, z * 11)), to = tone(tint > 0 ? '#cb958c' : '#86a898');
  return { on: 'sand', rgb: blend3(c, to, clamp(abs(tint) - 0.08) * 0.72), also: ['glassy', 0.18] };
};
/** A low heap against the foot of something. It meets the ground at a slant, so it never shows an edge. */
export function heap(m: Mesh, at: V3, wide: number, deep: number, high: number, turn: number, r: Dice, paint: (p: V3, k: number) => Paint): void {
  const n = 11, rings = [0.34, 0.7, 1], seed = r() * 50, a0 = (turn * PI) / 180;
  const height = (x: number, z: number): number => { const k = hypot(x, z); return high * (1 - ease(0, 1, k)) * (1 + 0.5 * noise(x * 2 + seed, 1, z * 2)) - 0.012 * ease(0.7, 1, k); };
  const spot = (k: number, a: number): V3 => {
    const x = cos(a) * k, z = sin(a) * k * (1 + 0.16 * noise(a * 1.3, seed, k)), X = x * wide, Z = z * deep;
    return [at[0] + X * cos(a0) + Z * sin(a0), at[1] + height(x, z), at[2] - X * sin(a0) + Z * cos(a0)];
  };
  const slope = (p: V3): V3 => { // felt from close by
    const e = 0.012, x = p[0] - at[0], z = p[2] - at[2], h = (a: number, b: number): number => height((a * cos(a0) - b * sin(a0)) / wide, (a * sin(a0) + b * cos(a0)) / deep);
    return unit([h(x - e, z) - h(x + e, z), 2 * e, h(x, z - e) - h(x, z + e)]);
  };
  const all = [[spot(0, 0)], ...rings.map((k, j) => list(n, i => spot(k, ((i + j * 0.5) / n) * PI * 2)))];
  const ids = all.map((ring, j) => ring.map(p => m.point(p, slope(p), paint(p, j ? rings[j - 1] : 0))));
  for (let i = 0; i < n; i++) m.face(ids[0][0], ids[1][(i + 1) % n], ids[1][i]);
  for (let j = 1; j < 3; j++) for (let i = 0; i < n; i++) {
    const q = (i + 1) % n, [a, b] = [ids[j], ids[j + 1]];
    m.face(a[i], a[q], b[i]);
    m.face(a[q], b[q], b[i]);
  }
}

// ---- pieces of the crust ---------------------------------------------------------------------------------
interface Slab {
  at: V3;
  /** Which way its polished side looks: by compass, and how far it leans back, in degrees. */
  face: number;
  lean: number;
  outline: V2[];
  thick: number;
  tints: Tints;
  /** From how thick to how thin it looks, foot to tip. */
  from?: number;
  to?: number;
  /** Size of the areas in it, and of the flakes that came off its edges. */
  area?: number;
  flake?: number;
  /** The sand it lay on is still stuck to its back. */
  crust?: boolean;
  cracks?: number;
}
/** A standing piece of the crust. It is polished on one side, and it runs out to edges as sharp as a knife. */
function slab(m: Mesh, o: Slab, r: Dice): void {
  const { tints, thick, from = 0.22, to = 0.66, area = 0.095, flake = 0.036, crust = true, cracks = 2 } = o;
  const f = flat(o.at, toward(o.face, o.lean)), g = flat(plus(f.o, f.n, -thick), [-f.n[0], -f.n[1], -f.n[2]]);
  const count = o.outline.map(([x, y], i) => { const [a, b] = around(o.outline, i + 1); return max(1, round((hypot(a - x, b - y) / flake) * some(r, 0.35, 1.1))); });
  const front = inset(o.outline, () => thick * some(r, 0.12, 0.85)), back = inset(o.outline, () => thick * some(r, 0.12, 0.6));
  const a = notched(front.map(q => onto(f, q)), count, r), b = notched(back.map(q => onto(f, q, -thick)), count, r);
  const edge = notched(o.outline.map(q => onto(f, q, -thick * 0.5)), count, r, thick * 0.55);
  const top = max(...edge.map(p => p[1])), low = min(0, ...edge.map(p => p[1])), up = (p: V3): number => ease(low, top, p[1]) ** 0.8;
  const thin = (p: V3): number => mix(from, to, up(p)) + 0.08 * noise(p[0] * 9, p[1] * 9, p[2] * 9);
  const chipped = (p: V3, k: number, own: number): Paint => glass(tints, mix(thin(p) + 0.05 + own * 0.15, mix(0.8, 1, up(p)), k * k));
  pane(m, f, front, area, 0.1, (p, own) => glass(tints, thin(p) + own * 0.17), r);
  flakes(m, a, edge, chipped, r);
  flakes(m, [...b].reverse(), [...edge].reverse(), chipped, r);
  const behind = [...back].reverse().map(q => within(g, onto(f, q, -thick)));
  const fused: Skin = (p, own) => ({ on: 'sand', rgb: ramp(SAND, 0.46 + 0.3 * noise(p[0] * 14, p[1] * 14, p[2] * 14) + own * 0.2), also: ['glassy', 0.22], glow: 0.045 });
  pane(m, g, behind, crust ? area * 0.5 : area, crust ? 0.36 : 0.1, crust ? fused : (p, own) => glass(tints, thin(p) + own * 0.17), r);
  for (let i = 0; i < cracks; i++) {
    const k = floor(r() * front.length), p = front[k], q = around(front, k + 1), c = middle(front), t = some(r, 0.25, 0.75), s: V2 = [mix(p[0], q[0], t), mix(p[1], q[1], t)];
    thread(m, f, front, s, atan2(c[1] - s[1], c[0] - s[0]) + some(r, -0.4, 0.4), thick * some(r, 4, 8), 0.0013, v => glass(tints, 0.8 + 0.2 * up(v), 0.7), r);
  }
}
/** A splinter that lies about: long, thin, and sharp all the way round. */
function splinter(m: Mesh, at: V3, up: V3, size: number, tints: Tints, r: Dice): void {
  const f = flat(at, up, toward(r() * 360)), long = size * some(r, 1.1, 2), wide = size * some(r, 0.35, 0.8), high = size * some(r, 0.1, 0.24), t = some(r, 0.24, 0.5);
  const p: V2[] = [[-wide * some(r, 0.4, 0.9), -long * some(r, 0.5, 0.9)], [wide * some(r, 0.6, 1), -long * some(r, 0, 0.5)], [wide * some(r, -0.4, 0.5), long], ...(r() < 0.4 ? [[-wide, long * some(r, 0, 0.4)] as V2] : [])];
  const c = middle(p), k = some(r, 0.2, 0.55), ridge = p.map(q => onto(f, blend2(c, q, k), high * some(r, 0.7, 1.2))), edge = p.map(q => onto(f, q, -high * 0.12));
  facet(m, ridge, () => glass(tints, t));
  ridge.forEach((q, i) => { const own = some(r, -0.16, 0.2); facet(m, [q, edge[i], around(edge, i + 1), around(ridge, i + 1)], (_, j) => glass(tints, j % 3 ? 0.92 : t + 0.1 + own)); });
}
const litter = (m: Mesh, r: Dice, n: number, from: number, to: number, size: [number, number], tints: Tints[]): void => {
  for (let i = 0; i < n; i++) {
    const p = plus([0, 0.001, 0], toward(r() * 360), some(r, from, to));
    splinter(m, p, plus(UP, toward(r() * 360), some(r, 0, 0.5)), some(r, ...size), tints[floor(r() * tints.length)], r);
  }
};
const slabs: Model[] = [
  (() => { // a leaf of the crust that was thrown up on its edge, with two smaller ones against it
    const r = rand(11), m = new Mesh();
    slab(m, { at: [0, 0, 0], face: 10, lean: 18, thick: 0.03, tints: GREEN, outline: [[-0.15, -0.05], [0.11, -0.05], [0.175, 0.1], [0.12, 0.2], [0.035, 0.34], [-0.06, 0.25], [-0.13, 0.17]] }, r);
    slab(m, { at: [0.15, 0, 0.065], face: -34, lean: 38, thick: 0.024, tints: FILM, outline: [[-0.08, -0.04], [0.07, -0.04], [0.1, 0.05], [0.015, 0.16], [-0.075, 0.1]] }, r);
    slab(m, { at: [-0.13, 0, 0.07], face: 48, lean: 47, thick: 0.022, tints: GREEN, outline: [[-0.07, -0.04], [0.08, -0.04], [0.055, 0.1], [-0.03, 0.13], [-0.08, 0.05]] }, r);
    litter(m, r, 10, 0.12, 0.22, [0.012, 0.026], [GREEN, GREEN, SMOKE]);
    heap(m, [0, 0, -0.04], 0.23, 0.14, 0.03, 10, r, p => sandAt(p[0], p[2]));
    return grown({ name: 'glass_slab_1', mesh: m, reach: 0.12, floor: true });
  })(),
  (() => { // five leaves that fell against each other like a row of cards
    const r = rand(23), m = new Mesh();
    for (let i = 0; i < 5; i++) {
      const h = [0.17, 0.27, 0.31, 0.22, 0.13][i], w = some(r, 0.1, 0.14);
      slab(m, {
        at: [some(r, -0.02, 0.02), 0, -0.13 + i * 0.066], face: some(r, -9, 9), lean: 34 + i * 5, thick: 0.021, tints: [SMOKE, GREEN, GREEN, SMOKE, FILM][i], cracks: 1, area: 0.1, flake: 0.045,
        outline: [[-w, -0.05], [w, -0.05], [w * some(r, 0.8, 1.15), h * 0.5], [w * some(r, 0.1, 0.6), h], [-w * some(r, 0.3, 0.8), h * 0.86], [-w * some(r, 0.9, 1.15), h * 0.4]],
      }, r);
    }
    litter(m, r, 8, 0.13, 0.24, [0.012, 0.024], [GREEN, SMOKE]);
    heap(m, [0, 0, -0.1], 0.19, 0.13, 0.034, 0, r, p => sandAt(p[0], p[2]));
    return grown({ name: 'glass_slab_2', mesh: m, reach: 0.12, floor: true });
  })(),
  (() => { // one splinter as long as a mast, and what broke off it
    const r = rand(37), m = new Mesh();
    slab(m, { at: [0, 0, 0], face: -14, lean: 24, thick: 0.026, tints: GREEN, area: 0.08, flake: 0.12, cracks: 4, outline: [[-0.075, -0.06], [0.085, -0.06], [0.12, 0.1], [0.095, 0.27], [0.055, 0.53], [-0.005, 0.39], [-0.07, 0.2]] }, r);
    slab(m, { at: [-0.085, 0, 0.05], face: 30, lean: 55, thick: 0.024, tints: SMOKE, outline: [[-0.09, -0.03], [0.06, -0.04], [0.1, 0.07], [0.01, 0.16], [-0.08, 0.09]] }, r);
    litter(m, r, 11, 0.08, 0.2, [0.012, 0.03], [GREEN, GREEN, SMOKE]);
    heap(m, [0.02, 0, -0.03], 0.16, 0.12, 0.03, 0, r, p => sandAt(p[0], p[2]));
    return grown({ name: 'glass_slab_3', mesh: m, reach: 0.12, floor: true });
  })(),
];
/** What lies about: a hand of blades that stuck in the sand point first. */
const shards = [5, 8, 6].map((n, k): Model => {
  const r = rand(k * 19 + 41), m = new Mesh();
  for (let i = 0; i < n; i++) {
    const h = some(r, 0.035, 0.085) * (i ? 1 : 1.3), w = h * some(r, 0.22, 0.4), p = plus([0, 0, 0], toward((i * 360) / n + some(r, -30, 30)), i ? some(r, 0.03, 0.09) : 0);
    slab(m, {
      at: p, face: r() * 360, lean: some(r, 8, 52), thick: h * 0.13, tints: [[GREEN, SMOKE, GREEN], [FILM, GREEN, SMOKE], [SMOKE, GREEN, FILM]][k][i % 3], from: 0.3, to: 0.8, area: 0.07, flake: 0.05, crust: false, cracks: 0,
      outline: [[-w * 0.7, -0.012], [w * 0.8, -0.012], [w, h * some(r, 0.2, 0.5)], [w * some(r, -0.4, 0.5), h], [-w, h * some(r, 0.25, 0.6)]],
    }, r);
  }
  litter(m, r, 9, 0.02, 0.13, [0.006, 0.016], [GREEN, SMOKE, FILM]);
  return grown({ name: `glass_shard_${k + 1}`, mesh: m, reach: 0.06, floor: true });
});

// ---- the splash ------------------------------------------------------------------------------------------
interface Wall {
  /** Its foot is part of a circle: how wide, from where to where by compass, and how high the melt got there. */
  foot: number;
  from: number;
  to: number;
  high: number;
  /** How many folds it has, and how far it leans over at the top, in degrees. */
  folds: number;
  over: number;
  /** How many long fingers were still on their way when it set. */
  fingers: number;
  tints: Tints;
}
/** Melt that was thrown up as a wall and stopped in the air. It hangs in folds; most of its top has snapped off since, and a few fingers have not. */
function wall(m: Mesh, o: Wall, r: Dice): void {
  const { foot, high, folds, tints } = o, flaw = r() * 90, n = folds * 2 + 1;
  // every drop went the same way: straight up at first, then more and more outwards
  const flow: V2[] = [[0, -0.03]];
  for (let k = 1; k < 80; k++) { const a = ((87 - (87 - o.over) * min(1, (k / 40) ** 1.5)) * PI) / 180, [x, y] = flow[k - 1]; flow.push([x + (cos(a) * high) / 40, y + (sin(a) * high) / 40]); }
  const spot = (deg: number, s: number, off: number): V3 => {
    const k = clamp((s / high) * 40, 0, 78.9), i = floor(k), [d, y] = blend2(flow[i], flow[i + 1], k - i), a = unit([flow[i + 1][0] - flow[i][0], flow[i + 1][1] - flow[i][1], 0]);
    const wide = foot * (1 + 0.24 * noise(deg * 0.017 + flaw, 1, 2)) + d * (0.75 + 0.5 * noise(deg * 0.021 + flaw, 5, 2));
    return plus([0, y - a[0] * off, 0], toward(deg), wide + a[1] * off);
  };
  const columns = list(n, i => { // folds stand out and lie back in turn
    const k = clamp((i + (i % (n - 1) ? some(r, -0.3, 0.3) : 0)) / (n - 1)), hill = (0.3 + 0.7 * sin(PI * k ** 0.85) ** 0.9) * (0.92 + 0.3 * noise(k * 5 + flaw, 9, 1));
    return { deg: mix(o.from, o.to, k), tall: high * hill * some(r, 0.8, 1.08), out: (i % 2 ? 1 : -0.55) * some(r, 0.008, 0.017) };
  });
  const levels = [0, 0.2, 0.42, 0.64, 0.84];
  for (let i = 0; i + 1 < n; i++) {
    const [a, b] = [columns[i], columns[i + 1]], row = (c: typeof a, inside: boolean): V3[] => [...levels.map(v => v * c.tall), c.tall - 0.011, c.tall].map((s, k) => {
      const v = s / c.tall, thick = k === 6 ? 0 : mix(0.02, 0.006, v);
      return spot(c.deg, s, c.out * ease(0, 0.3, v) * (1 - 0.4 * v) + (inside ? -thick : thick) * 0.5);
    });
    for (const inside of [false, true]) {
      const [L, Q] = inside ? [row(b, true), row(a, true)] : [row(a, false), row(b, false)];
      let own = some(r, -1, 1), up: V3 | null = null;
      for (let k = 0; k < 6; k++) {
        if (r() < 0.55) { own = some(r, -1, 1); up = null; } // another area begins: this is where the far side shows through
        const n0 = facing(L[k], Q[k], Q[k + 1]), soft = up ? unit(plus(up, n0)) : n0;
        up = n0;
        const paint = (p: V3, q: number): Paint => {
          const lv = k + (q > 1 ? 1 : 0), v = lv < 5 ? levels[lv] : 0.95, body = mix(0.14, 0.66, v ** 0.9) + own * 0.17 + 0.07 * noise(p[0] * 12, p[1] * 6, p[2] * 12) + (inside ? 0.1 : 0);
          return glass(tints, lv === 6 ? 1 : lv === 5 ? body + 0.12 : body);
        };
        facet(m, [L[k], Q[k], Q[k + 1], L[k + 1]], paint, soft);
      }
    }
  }
  const picked = list(o.fingers, i => 1 + 2 * floor(((i + some(r, 0.2, 0.8)) / o.fingers) * folds));
  for (const i of picked) {
    const c = columns[i], [a, b] = [columns[i - 1], columns[i + 1]], long = high * some(r, 0.2, 0.5), root = min(a.tall, b.tall, c.tall) * 0.9, w = abs(b.deg - a.deg) * some(r, 0.2, 0.34), lean = some(r, -7, 7);
    const rings = [0, 0.22, 0.48, 0.75].map(k => {
      const s = root + long * k, half = w * (1 - k) ** 0.8 + 0.5, thick = mix(0.013, 0.004, k), d = c.deg + lean * k, off = c.out * 0.6;
      return [spot(d - half, s, off), spot(d, s, off - thick * 0.5), spot(d + half, s, off), spot(d, s, off + thick)];
    });
    ridged(m, [...rings, [spot(c.deg + lean, root + long, c.out * 0.6)]], (ring, strip, side) => glass(tints, (strip % 2 === 0) !== (side === 1) ? 0.98 : mix(0.5, 0.8, ring / 4) + (strip > 1 ? 0.08 : -0.08)));
  }
}
/** Where something hit the melt: a smooth floor that has cracked since, and the walls round it. */
function splash(seed: number, foot: number, walls: Wall[], fallen: Slab[]): Model {
  const r = rand(seed * 53 + 9), m = new Mesh(), tints = walls[0].tints;
  const ring = list(9, (i): V2 => { const a = (i / 9) * PI * 2, k = foot * some(r, 0.98, 1.25); return [cos(a) * k, sin(a) * k]; }), f = flat([0, 0.004, 0], UP);
  for (const part of crackle(ring, r, () => foot * 0.7)) {
    const own = some(r, -1, 1), g = { ...f, o: plus(f.o, UP, some(r, -0.003, 0.004)) }, rim = inset(part, some(r, 0.001, 0.003)), top = inset(rim, () => some(r, 0.003, 0.009)), count = rim.map(() => 1);
    pane(m, g, top, foot * 0.7, 0.05, (_, q) => glass(GREEN, 0.24 + own * 0.12 + q * 0.12), r);
    flakes(m, notched(top.map(q => onto(g, q)), count, r), notched(rim.map(q => onto(g, q, -0.007)), count, r), (_, k, q) => glass(GREEN, mix(0.42 + q * 0.2, 0.92, k)), r);
  }
  for (const w of walls) wall(m, w, r);
  for (const s of fallen) slab(m, s, r);
  litter(m, r, 16, foot * 1.1, foot * 2.1, [0.01, 0.028], [tints, GREEN]);
  return grown({ name: `glass_splash_${seed}`, mesh: m, reach: 0.13, floor: true });
}
const splashes: Model[] = [
  splash(1, 0.15, [
    { foot: 0.15, from: -100, to: 62, high: 0.44, folds: 9, over: 40, fingers: 4, tints: FILM },
    { foot: 0.16, from: 92, to: 158, high: 0.2, folds: 4, over: 52, fingers: 1, tints: GREEN },
  ], [{ at: [0.17, 0.004, 0.16], face: 40, lean: 74, thick: 0.017, tints: FILM, area: 0.08, crust: false, outline: [[-0.07, -0.05], [0.06, -0.06], [0.08, 0.03], [0.0, 0.07], [-0.08, 0.04]] }]),
  splash(2, 0.12, [
    { foot: 0.125, from: 150, to: 292, high: 0.33, folds: 8, over: 30, fingers: 3, tints: GREEN },
    { foot: 0.13, from: 330, to: 400, high: 0.24, folds: 4, over: 46, fingers: 1, tints: GREEN },
  ], [{ at: [0.13, 0.004, -0.08], face: 120, lean: 70, thick: 0.016, tints: GREEN, area: 0.08, crust: false, outline: [[-0.06, -0.05], [0.07, -0.04], [0.06, 0.05], [-0.02, 0.06], [-0.07, 0.02]] }]),
];

// ---- where the flash ran into the ground -----------------------------------------------------------------
/** A path from one point to another that turns corners like lightning does. */
function crooked(r: Dice, a: V3, b: V3, kinks: number, much: number): V3[] {
  const f = flat(a, less(b, a)), off = r() * 6.3, long = hypot(...less(b, a));
  return list(kinks + 1, i => {
    const t = clamp((i + (i % kinks ? some(r, -0.2, 0.2) : 0)) / kinks), k = i % kinks ? long * much * some(r, 0.5, 1) : 0, turn = off + i * 2.6;
    return plus(plus(blend3(a, b, t), f.u, cos(turn) * k), f.v, sin(turn) * k);
  });
}
interface Pipe { path: V3[]; radii: [foot: number, top: number]; fins: number; tints: Tints; /** Broken off at its end, so that one can look into it. */ open?: boolean }
/** A hollow tube with fins: sand baked together in the folds, and glass wherever the wind has worn through it. */
function pipe(m: Mesh, o: Pipe, r: Dice): void {
  const { path, radii, fins, tints } = o, n = path.length - 1, sides = fins * 2, seed = r() * 99, reach = list(fins, () => some(r, 1.05, 1.5)), low = list(fins, () => some(r, 0.62, 0.8)), wind = some(r, -0.3, 0.3);
  let way = unit(less(path[1], path[0])), side = unit(cross(way, abs(way[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
  const ring = (p: V3, k: number, wide: (j: number) => number, along: (j: number) => number = () => 0): V3[] => {
    way = unit(less(path[min(n, k + 1)], path[max(0, k - 1)]));
    side = unit(plus(side, way, -dot(side, way)));
    const other = cross(way, side);
    return list(sides, j => { const a = (j / sides) * PI * 2 + k * wind; return plus(plus(plus(p, side, cos(a) * wide(j)), other, sin(a) * wide(j)), way, along(j)); });
  };
  const lobe = (j: number): number => (j % 2 ? low[(j - 1) / 2] : reach[j / 2]), at = (k: number): number => mix(radii[0], radii[1], (k / n) ** 1.2);
  const skin = (a: V3[], b: V3[], bare: number): void => {
    for (let j = 0; j < sides; j++) {
      const q = (j + 1) % sides, own = some(r, -1, 1), naked = r() < bare, n0 = facing(a[j], a[q], b[q]);
      const paint = (p: V3): Paint => (naked ? glass(tints, 0.4 + own * 0.22)
        : { on: 'sand', rgb: ramp(SAND, 0.52 + 0.2 * own + 0.4 * noise(p[0] * 22, p[1] * 22, p[2] * 22)), also: ['glassy', 0.2], glow: 0.05 });
      facet(m, [a[j], a[q], b[q], b[j]], paint, n0);
      if (j % 2) continue; // the crust has worn off the fins: there is a line of light on every one of them
      const wide = 0.2, [c, d] = [around(a, j - 1), around(b, j - 1)], lift = (p: V3, o: V3): V3 => plus(p, unit(less(p, o)), 0.0008), [o1, o2] = [blend3(a[j], a[(j + fins) % sides], 0.5), blend3(b[j], b[(j + fins) % sides], 0.5)];
      const [l0, l1, l2, l3] = [lift(blend3(a[j], c, wide), o1), lift(a[j], o1), lift(b[j], o2), lift(blend3(b[j], d, wide), o2)], [m1, m2] = [lift(blend3(a[j], a[q], wide), o1), lift(blend3(b[j], b[q], wide), o2)], light = some(r, 0.72, 1);
      facet(m, [l0, l1, l2, l3], () => glass(tints, light));
      facet(m, [l1, m1, m2, l2], () => glass(tints, light - 0.14));
    }
  };
  const walls = path.map((p, k) => ring(p, k, j => at(k) * lobe(j) * (1 + 0.16 * noise(j * 1.7 + seed, k * 1.3, seed))));
  for (let k = 0; k < n; k++) skin(walls[k], walls[k + 1], 0.2);
  if (!o.open) return;
  const R0 = radii[1], slant = r() * 6.3, teeth = list(sides, j => R0 * (1.2 + 1.05 * cos((j / sides) * PI * 2 + slant) + some(r, -0.35, 0.35))), end = path[n];
  const lip = ring(end, n, j => R0 * lobe(j) * 1.16, j => teeth[j]), rim = ring(end, n, j => R0 * lobe(j) * 0.92, j => teeth[j] * 0.82), deep = ring(end, n, j => R0 * lobe(j) * 0.72, () => -R0 * 0.9), heart = plus(end, way, -R0 * 3.4);
  skin(walls[n], lip, 0.75);
  for (let j = 0; j < sides; j++) {
    const q = (j + 1) % sides, own = some(r, 0.84, 1);
    facet(m, [lip[j], lip[q], rim[q], rim[j]], () => glass(tints, own));
    facet(m, [rim[j], rim[q], deep[q], deep[j]], (_, i) => glass(tints, i < 2 ? own - 0.14 : 0.34, i < 2 ? 1 : 0.8));
    facet(m, [deep[j], deep[q], heart], (_, i) => glass(tints, i < 2 ? 0.3 : 0, i < 2 ? 0.7 : 0));
  }
}
interface Strike {
  /** Where it went into the sand, how wide it is there, and where it came to an end. */
  mouth: V3;
  thick: number;
  foot: [x: number, z: number];
  /** Its forks: how far down the main path they leave it, which way by compass, how far out, and at what height they end. Below 0 they stand on the ground. */
  forks: [t: number, compass: number, out: number, y: number][];
  tints: Tints;
}
/** The way a strike went through the sand: in at the top, where it is widest, and forking all the way down. The wind took the sand away, and left the tube standing on its forks. */
function strike(seed: number, strikes: Strike[]): Model {
  const r = rand(seed * 29 + 3), m = new Mesh();
  for (const { mouth, thick, foot, forks, tints } of strikes) {
    const main = crooked(r, [foot[0], -0.02, foot[1]], mouth, max(3, round(mouth[1] / 0.1)), 0.07), wide = (t: number): number => thick * mix(1, 0.42, t);
    pipe(m, { path: main, radii: [wide(1), thick], fins: 5, tints, open: true }, r);
    for (const [t, compass, out, y] of forks) {
      const k = (1 - t) * (main.length - 1), i = min(main.length - 2, floor(k)), from = blend3(main[i], main[i + 1], k - i), to: V3 = plus([from[0], y, from[2]], toward(compass), out), long = hypot(...less(to, from));
      pipe(m, { path: crooked(r, to, from, max(2, round(long / 0.07)), 0.12), radii: [y < 0 ? wide(t) * 0.3 : 0.002, wide(t) * 0.6], fins: 3, tints }, r);
    }
  }
  litter(m, r, 9, 0.05, 0.2, [0.01, 0.024], strikes.map(s => s.tints));
  return grown({ name: `glass_tube_${seed}`, mesh: m, reach: 0.1, floor: true });
}
const tubes: Model[] = [
  strike(1, [
    { mouth: [0.06, 0.52, 0.01], thick: 0.058, foot: [-0.02, 0.01], tints: GREEN, forks: [[0.42, 75, 0.12, -0.02], [0.56, 290, 0.12, -0.02], [0.3, 200, 0.07, 0.2]] },
    { mouth: [-0.16, 0.27, 0.06], thick: 0.042, foot: [-0.17, 0.04], tints: FILM, forks: [[0.5, 60, 0.06, -0.02]] },
    { mouth: [0.15, 0.13, 0.1], thick: 0.033, foot: [0.14, 0.09], tints: GREEN, forks: [] },
  ]),
  strike(2, [
    { mouth: [-0.08, 0.38, 0], thick: 0.052, foot: [0, 0.02], tints: FILM, forks: [[0.45, 120, 0.1, -0.02], [0.35, 250, 0.09, 0.1]] },
    { mouth: [0.13, 0.23, 0.05], thick: 0.04, foot: [0.1, 0.04], tints: GREEN, forks: [[0.5, 40, 0.06, -0.02]] },
    { mouth: [-0.19, 0.14, 0.1], thick: 0.031, foot: [-0.17, 0.09], tints: SMOKE, forks: [] },
  ]),
  (() => { // one that fell over, and broke
    const r = rand(77), m = new Mesh();
    for (const [x, z, compass, long, thick] of [[-0.18, 0.02, 82, 0.15, 0.034], [-0.01, -0.005, 97, 0.11, 0.03], [0.12, 0.035, 58, 0.12, 0.025]] as const) {
      const a: V3 = [x, thick * 0.8, z], b = plus(a, toward(compass, 3), long), c = blend3(a, b, 0.5);
      pipe(m, { path: crooked(r, c, b, 2, 0.05), radii: [thick * 0.94, thick * 0.9], fins: 5, tints: FILM, open: true }, r);
      pipe(m, { path: crooked(r, c, a, 2, 0.05), radii: [thick * 0.94, thick], fins: 5, tints: FILM, open: true }, r);
    }
    litter(m, r, 10, 0.03, 0.2, [0.008, 0.02], [FILM, SMOKE]);
    heap(m, [0, 0, -0.04], 0.24, 0.075, 0.026, 4, r, p => sandAt(p[0], p[2]));
    return grown({ name: 'glass_tube_3', mesh: m, reach: 0.08, floor: true });
  })(),
];

// ---- what blew up and burst ------------------------------------------------------------------------------
interface Ball {
  at: V3;
  size: number;
  /** Where it tore open, by compass, and how far up the rest of it still stands, in degrees above its middle. */
  tear: number;
  stands: number;
  tints: Tints;
}
/** Bubbles that grew into each other while the melt boiled, and burst when it set. The first one in the list was there first. */
function burst(seed: number, balls: Ball[]): Model {
  const r = rand(seed * 61 + 13), m = new Mesh(), rows = 4;
  balls.forEach((b, i) => {
    const others = balls.slice(0, i), flaw = r() * 60, pieces: [from: number, to: number][] = [];
    for (let a = r() * 60, end = a + 360; a < end - 1;) { const w = min(some(r, 1, 1.7) ** 3 * 21, end - a); pieces.push([a, end - a - w < 20 ? end : a + w]); a = pieces[pieces.length - 1][1]; }
    // every piece of the shell leans out by itself, and has its own torn edge
    for (const [from, to] of pieces) {
      const n = max(2, round(((to - from) / 360) * (10 + b.size * 90))), mid = (from + to) / 2, own = some(r, -1, 1), push = b.size * some(r, -0.03, 0.17), slope = some(r, -26, 26), turned = abs(((mid - b.tear + 900) % 360) - 180);
      if (turned > 40 && r() < 0.14) continue; // this one fell in
      const base = mix(b.stands * 0.4, b.stands, ease(20, 120, turned)) + some(r, -20, 9), split = some(r, -5, 40), rim = list(n + 1, k => base + slope * ((2 * k) / n - 1) + some(r, -10, 10));
      const spot = (k: number, e: number, size: number): { p: V3; out: V3; lost: boolean } => {
        const gap = 1.6 * ease(split, split + 20, e) * (1 - (2 * k) / n), out = toward(mix(from, to, k / n) + gap, e), wide = size * (1 + 0.05 * noise(out[0] * 2 + flaw, out[1] * 2, out[2] * 2)) + push * ease(-10, 70, e), p = plus(b.at, out, wide);
        const o = others.find(q => hypot(...less(p, q.at)) < q.size * 0.99);
        return o ? { p: plus(o.at, unit(less(p, o.at)), o.size * 0.995), out, lost: true } : { p, out, lost: false };
      };
      for (const inside of [false, true]) {
        const grid = list(n + 1, k => list(rows + 1, j => {
          const t = j / rows, e = mix(-34, rim[k], t ** 0.85), crack = k % n === 0 && e > split, wall = b.size * mix(0.12, 0.04, t) * (j === rows || crack ? 0.5 : 1);
          return { ...spot(k, e, b.size - (j === rows || crack || inside ? wall : 0)), edge: j === rows ? 1 : crack ? 0.92 : 0, body: mix(inside ? 0.3 : 0.14, inside ? 0.74 : 0.58, t ** 1.2) };
        }));
        for (let k = 0; k < n; k++) for (let j = 0, shade = own; j < rows; j++) {
          const c = [grid[k][j], grid[k + 1][j], grid[k + 1][j + 1], grid[k][j + 1]];
          if (r() < 0.6) shade = clamp(own * 0.5 + some(r, -0.9, 0.9), -1, 1);
          if (c.every(q => q.lost) || c.every(q => q.p[1] < -0.012)) continue;
          const area = shade, ring = inside ? c.reverse() : c, bend = 0.2, up = facing(ring[0].p, ring[1].p, ring[2].p);
          m.face(...ring.map(q => m.point(q.p, unit(blend3(up, inside ? [-q.out[0], -q.out[1], -q.out[2]] : q.out, bend)), glass(b.tints, q.edge || q.body + area * 0.16))));
        }
      }
    }
  });
  const wide = max(...balls.map(b => hypot(b.at[0], b.at[2]) + b.size));
  litter(m, r, 14, wide * 0.3, wide * 1.35, [0.01, 0.028], balls.map(b => b.tints));
  return grown({ name: `glass_bubble_${seed}`, mesh: m, reach: 0.1, floor: true });
}
const bubbles: Model[] = [
  burst(1, [
    { at: [0, -0.05, 0], size: 0.165, tear: 15, stands: 62, tints: GREEN },
    { at: [0.165, -0.022, 0.04], size: 0.09, tear: 60, stands: 52, tints: FILM },
    { at: [-0.135, -0.02, 0.105], size: 0.078, tear: 330, stands: 60, tints: FILM },
    { at: [0.055, -0.012, 0.175], size: 0.05, tear: 10, stands: 48, tints: SMOKE },
    { at: [-0.17, -0.008, -0.05], size: 0.045, tear: 250, stands: 40, tints: GREEN },
  ]),
  burst(2, [
    { at: [-0.03, -0.03, 0], size: 0.115, tear: 200, stands: 62, tints: GREEN },
    { at: [0.105, -0.022, -0.02], size: 0.085, tear: 100, stands: 70, tints: GREEN },
    { at: [0.03, -0.014, 0.115], size: 0.066, tear: 20, stands: 50, tints: SMOKE },
    { at: [-0.12, -0.012, 0.08], size: 0.05, tear: 300, stands: 56, tints: FILM },
    { at: [0.135, -0.008, 0.085], size: 0.04, tear: 60, stands: 38, tints: GREEN },
  ]),
];

// ---- the place that never set ----------------------------------------------------------------------------
/** Glass with its own fire in it: how hot it still is, 0 to 1. */
const molten = (hot: number): Paint => ({ on: 'glassy', rgb: ramp(MELT, hot), glow: 0.08 + 0.46 * clamp(hot) ** 1.5 });
/** A blister in the crust. It has cracked, and underneath the melt has been soft for centuries. */
function ember(seed: number, wide: number, high: number): Model {
  const r = rand(seed * 43 + 1), m = new Mesh(), out = chunky(r, 9, wide * 2.3, wide * 2, 0.12), n = 12;
  const floor0 = m.point([0, 0.012, 0], UP, molten(0.98)), rings = [0.35, 0.65, 1].map((k, j) => list(n, i => {
    const a = ((i + j * 0.5) / n) * PI * 2, p: V3 = [cos(a) * wide * k, 0.012 - 0.02 * k, sin(a) * wide * k];
    return m.point(p, UP, molten(0.92 - k * 0.55 + 0.25 * noise(p[0] * 40, seed, p[2] * 40)));
  }));
  for (let i = 0; i < n; i++) {
    const q = (i + 1) % n;
    m.face(floor0, rings[0][q], rings[0][i]);
    for (let j = 0; j < 2; j++) { m.face(rings[j][i], rings[j][q], rings[j + 1][i]); m.face(rings[j][q], rings[j + 1][q], rings[j + 1][i]); }
  }
  for (const piece of crackle(out, r, c => wide * mix(0.36, 0.6, hypot(...c) / wide))) {
    const c = middle(piece), k = hypot(...c) / wide;
    if (k < 0.2 || (k < 0.5 && r() < 0.22)) continue;
    const y = high * (1 - min(1, k) ** 2) + 0.004, away: V3 = unit([c[0], 0, c[1]]), f = flat([c[0], y, c[1]], plus(plus(UP, away, 0.5 * k), [some(r, -0.12, 0.12), 0, some(r, -0.12, 0.12)]), [0, 0, -1]);
    const p = [...inset(piece, some(r, 0.003, 0.007))].reverse().map(([x, z]): V2 => { const u = within(f, [x, y, z]); return u; }), top = inset(p, () => some(r, 0.004, 0.011)), count = p.map(() => 1 + floor(r() * 2));
    const tints = r() < 0.6 ? SMOKE : GREEN, a = notched(top.map(q => onto(f, q)), count, r), b = notched(p.map(q => onto(f, q, -0.007)), count, r, 0.004), d = notched(inset(p, 0.012).map(q => onto(f, q, -0.022)), count, r);
    pane(m, f, top, 0.06, 0.07, (_, own) => glass(tints, 0.2 + own * 0.12), r);
    const near = (q: V3): number => ease(wide * 1.05, wide * 0.3, hypot(q[0], q[2]));
    flakes(m, a, b, (q, e, own) => (e > 0.9 && near(q) > 0.25 ? molten(0.35 + 0.35 * near(q)) : glass(tints, mix(0.34 + own * 0.2, 0.85, e))), r);
    flakes(m, b, d, (q, e) => molten((e ? 0.5 : 0.3) * near(q) + 0.12), r);
  }
  litter(m, r, 9, wide * 1.05, wide * 1.9, [0.01, 0.022], [SMOKE, GREEN]);
  return grown({ name: `glass_ember_${seed}`, mesh: m, reach: 0.05, floor: false });
}
const embers: Model[] = [ember(1, 0.105, 0.05), ember(2, 0.08, 0.036)];

// ---- what stood here before ------------------------------------------------------------------------------
/** A mast that went soft in the flash. It bowed away from it, all the way down to the ground, and there it set again. */
const relic = (): Model => {
  const STEEL = stuff('rust', '#7a6055', { worn: 0.6, bare: '#b08a70', dirty: 0.4 }), DARK = stuff('hull', '#535b61', { worn: 0.5, dirty: 0.5 }), FOOT = stuff('sand', '#8b857d', { dirty: 0.8 });
  const n = 16, long = 0.74, axis: { p: V3; way: V3 }[] = [], r = rand(5), m = new Mesh();
  let p: V3 = [-0.17, 0.02, 0];
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = ((86 - 138 * ease(0.1, 0.92, t) ** 0.85) * PI) / 180, way: V3 = [cos(a), sin(a), 0.1 * sin(t * 5)];
    axis.push({ p, way: unit(way) });
    p = plus(p, unit(way), long / n);
  }
  const high = axis[n].p[1] - 0.035; // and its head lies on the ground
  axis.forEach((a, i) => { a.p = plus(a.p, UP, -high * (i / n) ** 2.2); });
  axis.forEach((a, i) => { a.way = unit(less(axis[min(n, i + 1)].p, axis[max(0, i - 1)].p)); });
  const corner = (i: number, k: number): V3 => {
    const { p: c, way } = axis[i], t = i / n, half = mix(0.03, 0.015, t) * (1 + 0.12 * noise(i * 0.9, k, 2)), up = unit(cross([0, 0, 1], way)), s = [[1, 1], [-1, 1], [-1, -1], [1, -1]][k];
    return plus(plus(c, up, s[0] * half), [0, 0, 1], s[1] * half);
  };
  const draw = (k: Kit): void => {
    k.at(-0.17, -0.02, 0, 12).block(0.12, 0.05, 0.12, FOOT, { bevel: 0.006, corner: 0.02, taper: 0.86 });
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.at(-0.17 + x * 0.033, 0.028, z * 0.033).block(0.022, 0.012, 0.022, DARK);
    for (let c = 0; c < 4; c++) k.tube(axis.map((_, i) => corner(i, c)), axis.map((_, i) => mix(0.0048, 0.0034, i / n)), 4, STEEL, { crease: 30 });
    for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) {
      if (r() < 0.12) continue; // some have dropped out
      const q = (c + 1) % 4;
      k.tube((i + c) % 2 ? [corner(i, c), corner(i + 1, q)] : [corner(i, q), corner(i + 1, c)], 0.0021, 3, i % 4 ? STEEL : DARK);
    }
    // its head: three vanes round a drum, half in the ground
    const { p: h, way } = axis[n], g = k.along(h, plus(h, way, 0.1));
    g.at(0, -0.02, 0).round([[0.018, 0], [0.026, 0.006], [0.026, 0.05], [0.014, 0.062]], 8, DARK, { end: true, start: true });
    for (const a of [20, 140, 260]) g.ring(a, 0.024, 0.0).at(0, 0, 0, 0, 24).plate([[-0.017, 0], [0.017, 0], [0.026, 0.085], [-0.02, 0.07]], 0.005, STEEL, { back: true });
  };
  // the side that looked into the flash is glazed, and it dripped
  for (let i = 3; i < n - 1; i++) for (const c of [0, 3, 1]) {
    if (r() < 0.45) continue;
    const a = blend3(corner(i, c), corner(i + 1, c), r()), l = some(r, 0.018, 0.07) * (c === 1 ? 0.7 : 1), w = some(r, 0.003, 0.0055), ring = list(4, q => plus(a, [cos((q * PI) / 2) * w, 0.003, -sin((q * PI) / 2) * w]));
    if (a[1] - l < 0) continue;
    ridged(m, [[...ring].reverse(), [plus(a, UP, -l)]].map(q => q as V3[]), k => glass(GREEN, k ? 1 : 0.5));
  }
  litter(m, r, 8, 0.05, 0.28, [0.012, 0.026], [GREEN, SMOKE]);
  heap(m, [0.2, 0, 0.01], 0.13, 0.1, 0.03, 0, r, q => sandAt(q[0], q[2]));
  return structure('glass_relic_1', k => { draw(k); k.mesh(m); }, { dust: '#c9b7a6', much: 0.5, high: 0.05, reach: 0.1 });
};

// ---- the ground ------------------------------------------------------------------------------------------
const APOTHEM = R * 0.8660254;
const hexed = (x: number, z: number): number => max(abs(x), abs(x) * 0.5 + abs(z) * 0.8660254);
interface Plain {
  seed: number;
  /** Where the wind comes from: the dunes stand across it. */
  wind: number;
  phase: number;
  /** A line along which the crust was pushed together until it stood up. */
  buckle: { at: V2; way: number; long: number; high: number };
}
function plain(o: Plain): Model {
  const { seed, buckle } = o, r = rand(seed * 37 + 5), m = new Mesh(), wind = toward(o.wind), fold = toward(buckle.way);
  const far = (x: number, z: number): number => ease(0.2, 0.58, hypot(x, z));
  /** Distance to the line where the crust stood up, and how high it stands there. */
  const across = (x: number, z: number): number => (x - buckle.at[0]) * fold[2] - (z - buckle.at[1]) * fold[0];
  const rise = (x: number, z: number): number => {
    const along = (x - buckle.at[0]) * fold[0] + (z - buckle.at[1]) * fold[2];
    return buckle.high * clamp(1 - abs(across(x, z)) / 0.15) * ease(buckle.long, buckle.long * 0.55, abs(along));
  };
  const crust = (x: number, z: number): number => 0.018 + 0.026 * far(x, z) * fbm(x * 1.7 + seed * 3, 2, z * 1.7, 2);
  /** Dunes: a long climb with the wind, a crest like a knife, and a steep slope behind it. Between them the crust lies bare. */
  const sand = (x: number, z: number): number => {
    const u = x * wind[0] + z * wind[2], v = x * wind[2] - z * wind[0], k = u * 2.2 + 0.42 * noise(v * 1.9 + seed, 3, u) + o.phase, f = k - floor(k);
    const wave = f < 0.76 ? (f / 0.76) ** 1.5 : 1 - (f - 0.76) / 0.24, much = clamp(0.62 + 1.1 * fbm(x * 1.3 - seed, 7, z * 1.3, 2));
    const film = 0.018 * ease(-0.08, 0.32, fbm(x * 2.7 + seed * 2, 4, z * 2.7, 3)), dune = film + 0.085 * wave * much * far(x, z), q = u * 14 + 1.1 * noise(v * 4.2, seed, u * 2.6) + 0.5 * noise(v * 11, 5, u * 5), g = q - floor(q);
    const ripples = 0.0075 * (g < 0.7 ? g / 0.7 : (1 - g) / 0.3) * ease(0.008, 0.028, dune) * clamp(0.75 + 0.9 * noise(x * 3.3, 8, z * 3.3));
    return crust(x, z) - 0.016 + dune + ripples + 0.4 * rise(x, z) + 0.0025 * noise(x * 17, seed, z * 17);
  };

  // ---- the crust, broken into plates
  const plates: { p: V2[]; y: (x: number, z: number) => number }[] = [], hexagon = list(6, (i): V2 => { const a = ((i * 60 + 30) * PI) / 180, k = R - 0.024; return [cos(a) * k, sin(a) * k]; });
  const size = ([x, z]: V2): number => mix(mix(0.2, 0.17, far(x, z)), 0.1, ease(0.2, 0.05, abs(across(x, z))) * ease(0, 0.02, rise(x, z)));
  for (const piece of crackle(hexagon, r, size)) {
    const [cx, cz] = middle(piece), e = 0.03, lift = rise(cx, cz), k = some(r, 0.7, 1.25);
    const slope = (f: (x: number, z: number) => number): V2 => [(f(cx + e, cz) - f(cx - e, cz)) / (2 * e), (f(cx, cz + e) - f(cx, cz - e)) / (2 * e)];
    const [ax, az] = slope(crust), [bx, bz] = slope(rise), loose = mix(0.02, 0.06, far(cx, cz)), gx = ax + bx * k + some(r, -loose, loose), gz = az + bz * k + some(r, -loose, loose);
    const y0 = crust(cx, cz) + lift * k + some(r, -0.003, 0.004), y = (x: number, z: number): number => y0 + (x - cx) * gx + (z - cz) * gz;
    if (!piece.some(([x, z]) => y(x, z) > sand(x, z) - 0.001) && y(cx, cz) < sand(cx, cz)) continue;
    const kind = fbm(cx * 2.4 + seed, 8, cz * 2.4, 2) + some(r, -0.12, 0.12), tints = kind > 0.3 ? SMOKE : kind < -0.34 ? ROSE : GREEN, n = unit([-gx, 1, -gz]);
    const f = flat([cx, y0, cz], n, [0, 0, -1]), at = ([x, z]: V2): V3 => [x, y(x, z), z];
    const p = inset(piece, some(r, 0.0016, 0.004)), rim = [...p].reverse().map(q => within(f, at(q))), top = inset(rim, () => some(r, 0.0015, 0.0095)), high = max(...p.map(([x, z]) => y(x, z) - sand(x, z)));
    plates.push({ p, y });
    const dusty = (c: Paint, [x, h, z]: V3, much: number): Paint => { // glass keeps a little light, so that the far hills only take their colours from the sand
      const s = sandAt(x, z), t = clamp(ease(0.007, -0.001, h - sand(x, z)) + 0.5 * ease(0, 0.5, noise(x * 9, seed + 4, z * 9))) * much;
      return { on: 'glassy', rgb: blend3(c.rgb, s.rgb, t), glow: max(0.055, c.glow! * (1 - t)), also: ['sand', max(0.001, t)] };
    };
    const count = rim.map((q, i) => { const b = around(rim, i + 1); return max(1, round((hypot(b[0] - q[0], b[1] - q[1]) / 0.085) * some(r, 0.6, 1.4))); }), deep = lift > 0.02 ? 0.02 : 0.012;
    const a = notched(top.map(q => onto(f, q)), count, r), b = notched(rim.map(q => onto(f, q, -deep * 0.4)), count, r, 0.005);
    pane(m, f, top, 0.115, 0.05, (q, own) => dusty(glass(tints, 0.27 + own * 0.14 + 0.12 * noise(q[0] * 6, seed, q[2] * 6)), q, 0.92), r);
    flakes(m, a, b, (q, k2, own) => dusty(glass(tints, mix(0.38 + own * 0.2, 0.94, k2)), q, 0.35), r);
    if (high > 0.013) { // it stands clear of the sand: one sees how thick it is
      const under = b.map(q => plus(q, n, -deep));
      b.forEach((q, i) => { const j = (i + 1) % b.length, own = some(r, 0.4, 0.75); facet(m, [q, under[i], under[j], b[j]], (_, c) => glass(tints, c % 3 ? 0.1 : own)); });
    }
    if (r() < 0.3) {
      const i = floor(r() * top.length), q = blend2(top[i], around(top, i + 1), some(r, 0.2, 0.8)), c = middle(top);
      thread(m, f, top, q, atan2(c[1] - q[1], c[0] - q[0]) + some(r, -0.5, 0.5), some(r, 0.05, 0.12), 0.0012, v => dusty(glass(tints, 0.9, 0.6), v, 0.8), r);
    }
  }
  const onPlate = (x: number, z: number): number => max(-9, ...plates.filter(q => holds(q.p, [x, z])).map(q => q.y(x, z)));
  const ground = (x: number, z: number): number => max(sand(x, z), onPlate(x, z));

  // ---- what lies on it
  const strew = (n: number, likes: (x: number, z: number) => number, s: [number, number]): void => {
    for (let i = 0, tries = 0; i < n && tries < n * 60; tries++) {
      const x = some(r, -1, 1) * APOTHEM, z = some(r, -1, 1) * R;
      if (hexed(x, z) > APOTHEM - 0.03 || r() > likes(x, z)) continue;
      const kind = r();
      splinter(m, [x, ground(x, z) + 0.001, z], plus(UP, toward(r() * 360), some(r, 0, 0.5)), some(r, ...s), kind < 0.6 ? GREEN : kind < 0.85 ? SMOKE : ROSE, r);
      i++;
    }
  };
  strew(24, (x, z) => ease(0, 0.03, rise(x, z)) + 0.03, [0.01, 0.024]);
  strew(30, (x, z) => ease(0.1, 0.4, hypot(x, z)) * ease(-0.1, 0.4, noise(x * 4, seed + 9, z * 4)), [0.006, 0.014]);

  // ---- the sand. While it is being sculpted only the sand counts; afterwards people stand on the plates as well.
  let sculpted = false;
  const body: Shape = {
    b: [0, 0, 0, 1], m: () => {}, d: (x, y, z) => max((y - (sculpted ? ground(x, z) : sand(x, z))) * 0.7, hexed(x, z) - APOTHEM + 0.012 + 0.02 * noise(x * 6, y * 6 + seed, z * 6)),
  };
  const lay = (k: Mat, p: Paint): void => {
    k.w.fill(0);
    k.w[SURFACES.indexOf(p.on)] = 1 - (p.also?.[1] ?? 0);
    if (p.also) k.w[SURFACES.indexOf(p.also[0] as Surface)] = p.also[1];
    [k.r, k.g, k.b] = p.rgb;
    k.glow = p.glow ?? 0;
  };
  const finish: NonNullable<Model['finish']> = ([x, y, z], n, k) => {
    sculpted = true;
    if (y < sand(x, z) - 0.02) return lay(k, glass(GREEN, 0.18 + 0.3 * ease(0.2, 0.7, noise(x * 3, y * 26, z * 3)))); // the sides, where one tile ends: layers of old melt
    lay(k, sandAt(x, z, 0.22 * (n[1] - 0.86)));
  };
  return grown({ name: `glass_${seed}`, body, bounds: [[-0.9, -0.26, -0.9], [0.9, 0.24, 0.9]], res: 0.0125, tris: 1700, mesh: m, reach: 0.07, finish, wear: 0, walk: true });
}
const tiles: Model[] = [
  plain({ seed: 1, wind: 20, phase: 0.42, buckle: { at: [0.12, -0.55], way: 80, long: 0.46, high: 0.075 } }),
  plain({ seed: 2, wind: 105, phase: 0.15, buckle: { at: [-0.54, 0.12], way: 166, long: 0.42, high: 0.07 } }),
];

export const models: Model[] = [...tiles, ...slabs, ...shards, ...splashes, ...tubes, ...bubbles, ...embers, relic()];
