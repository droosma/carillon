// Nature kit: leaves, grass, branches and cracked stone.
//
// The mesher turns a distance function into a smooth skin. That is right for trunks, ground and metal, but a leaf is thinner than any
// grid, and a stone with a smooth skin looks like clay. So here plants are built from triangles, and stones from flat faces with worn
// edges. `grown` hands them to the mesher, together with whatever was sculpted for the same model.
import { MeshoptSimplifier } from 'meshoptimizer';
import type { Model } from './mesher.ts';
import { blend, cut, fbm, field, limb, lumpy, newMat, noise, rand, rgb, tube, union, type Mat, type Shape, type V3 } from './sdf.ts';
import { SURFACES, type Surface } from './surfaces.ts';

const { abs, atan2, cos, floor, fround, hypot, max, min, PI, sin, sqrt } = Math;
export const TAU = PI * 2;

export type Dice = () => number;
export type Colors = readonly string[];
export const UP: V3 = [0, 1, 0];
export const HERE: V3 = [0, 0, 0];

// ---- small sums ------------------------------------------------------------------------------------------
/** Somewhere between two numbers. */
export const some = (r: Dice, a: number, b: number): number => a + (b - a) * r();
export const list = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
export const clamp = (v: number, lo = 0, hi = 1): number => (v < lo ? lo : v > hi ? hi : v);
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** 0 up to a, 1 from b, smooth in between. */
export const ease = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** a + b times k. */
export const plus = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const less = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const unit = (a: V3): V3 => {
  const l = hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const blend3 = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
/** A direction by compass (degrees, 0 is +z, 90 is +x) and by how far it points up (90 is straight up). */
export const toward = (compass: number, up = 0): V3 => {
  const a = (compass * PI) / 180, b = (up * PI) / 180;
  return [sin(a) * cos(b), sin(b), cos(a) * cos(b)];
};
/** The point at t (0 to 1) along a path. */
export const along = (p: V3[], t: number): V3 => {
  const k = clamp(t) * (p.length - 1), i = min(p.length - 2, floor(k));
  return plus(p[i], less(p[i + 1], p[i]), k - i);
};
/** Turn a point round an axis through the origin. */
export const spun = (p: V3, axis: V3, deg: number): V3 => {
  const a = (deg * PI) / 180, c = cos(a), s = sin(a), k = dot(axis, p) * (1 - c), q = cross(axis, p);
  return [p[0] * c + q[0] * s + axis[0] * k, p[1] * c + q[1] * s + axis[1] * k, p[2] * c + q[2] * s + axis[2] * k];
};

// ---- colour ----------------------------------------------------------------------------------------------
const asRgb = new Map<string, V3>();
export const tone = (c: string): V3 => {
  let v = asRgb.get(c);
  if (!v) asRgb.set(c, (v = rgb(c)));
  return v;
};
/** A colour on the way from the first to the last one, by t from 0 to 1. */
export const ramp = (list: readonly string[], t: number): V3 => {
  const k = clamp(t) * (list.length - 1), i = min(list.length - 2, floor(k));
  return blend3(tone(list[i]), tone(list[i + 1]), k - i);
};
/** The same colour a little lighter or darker, and a little warmer or cooler. Both from -1 to 1. */
export const shift = (c: V3, light: number, warm = 0): V3 => {
  const k = 1 + light;
  return [clamp(c[0] * k * (1 + warm)), clamp(c[1] * k), clamp(c[2] * k * (1 - warm))];
};

// ---- triangles -------------------------------------------------------------------------------------------
/** What one point looks like. */
export interface Paint {
  on: Surface;
  rgb: V3;
  /** A second surface mixed in, and how much of it. A third one, if need be. */
  also?: [on: Surface, part: number];
  and?: [on: Surface, part: number];
  /** How far the wind moves it, 0 to 1. Leaves with a lot of it also let the sun through. */
  sway?: number;
  /** Light of its own that is always on, and light that comes on at dusk. */
  glow?: number;
  lamp?: number;
  /** It never gets darker in the shade than this, 0 to 1. For things so small that a shadow would swallow them. */
  open?: number;
}
/** The look of a leaf or a skin: t runs from its root to its tip (0 to 1), s across it (-1 to 1). */
export type Look = (t: number, s: number) => Paint;
export class Mesh {
  readonly at: V3[] = [];
  readonly up: V3[] = [];
  readonly look: Paint[] = [];
  readonly tris: number[] = [];

  /** Adds a point and gives its number. */
  point(at: V3, up: V3, look: Paint): number {
    this.at.push(at);
    this.up.push(up);
    return this.look.push(look) - 1;
  }
  /** A flat piece seen from one side only. The points run anticlockwise. */
  face(...ring: number[]): void {
    for (let i = 2; i < ring.length; i++) this.tris.push(ring[0], ring[i - 1], ring[i]);
  }
  /** A flat triangle that looks the given way, in whatever order its points come. */
  toward(up: V3, a: number, b: number, c: number): void {
    const [p, q, s] = [a, b, c].map(i => this.at[i]);
    if (dot(cross(less(q, p), less(s, p)), up) > 0) this.face(a, b, c);
    else this.face(a, c, b);
  }
  /** A flat piece seen from both sides, for leaves. */
  thin(...ring: number[]): void {
    this.face(...ring);
    this.face(...[...ring].reverse());
  }
  /** Adds another mesh: made larger, turned round the upright, and moved. */
  join(m: Mesh, at: V3 = [0, 0, 0], turn = 0, size = 1): this {
    const first = this.at.length, up: V3 = [0, 1, 0];
    m.at.forEach((p, i) => this.point(plus(at, spun(p, up, turn), size), spun(m.up[i], up, turn), m.look[i]));
    for (const i of m.tris) this.tris.push(first + i);
    return this;
  }
  /** Leans every point that looks straight up a little to one side, so that small things sparkle, and are not mistaken for ground. */
  lean(most = 0.7): this {
    this.up.forEach((n, i) => {
      if (n[1] <= most) return;
      const [x, , z] = this.at[i], a = hypot(n[0], n[2]) > 0.08 ? atan2(n[2], n[0]) : noise(x * 60, 3, z * 60) * PI * 2,
        k = sqrt(1 - most * most);
      this.up[i] = [cos(a) * k, most, sin(a) * k];
    });
    return this;
  }
  get size(): number { return this.tris.length / 3; }
}

// ---- stems and leaves ------------------------------------------------------------------------------------
/** What a stem looks like: t runs along it from 0 to 1, a goes round it from 0 to 1. */
export type StemLook = (t: number, at: V3, a: number) => Paint;
export interface StemOptions {
  /** Close the end with a flat face. */
  closed?: boolean;
  /** Every other side lies this much deeper, in parts of the radius: ribs, folds, flutes. */
  ribs?: number;
  /** Turn the sides round it as it goes, in degrees over its whole length. */
  twist?: number;
}
/** A stem through points. It has so many sides; three are enough for a twig. Gives its last direction. */
export function stem(m: Mesh, path: V3[], radii: number[], sides: number, look: StemLook, o: StemOptions = {}): V3 {
  const n = path.length, { closed = false, ribs = 0, twist = 0 } = o, thick = (i: number): number => radii[clamp(i, 0, radii.length - 1)];
  let way = unit(less(path[1], path[0])), side = unit(cross(way, abs(way[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), last: number[] = [];
  path.forEach((p, i) => {
    const t = i / (n - 1), r = thick(i), a0 = max(0, i - 1), a1 = min(n - 1, i + 1);
    way = unit(less(path[a1], path[a0]));
    side = unit(plus(side, way, -dot(side, way)));
    // where it grows thinner the surface looks a little forward, where it grows thicker a little back
    const slope = (thick(a1) - thick(a0)) / (hypot(...less(path[a1], path[a0])) || 1), other = cross(way, side), ring: number[] = [];
    if (r < 1e-5) ring.push(m.point(p, way, look(t, p, 0)));
    else for (let k = 0; k < sides; k++) {
      const a = (k / sides) * TAU + (twist * t * PI) / 180, out = plus([side[0] * cos(a), side[1] * cos(a), side[2] * cos(a)], other, sin(a));
      const deep = ribs && k % 2 ? 1 - ribs : 1;
      ring.push(m.point(plus(p, out, r * deep), unit(plus(out, way, -slope)), look(t, p, k / sides)));
    }
    for (let k = 0; k < sides && i; k++) {
      const q = (k + 1) % sides;
      if (ring.length === 1) m.face(last[k], last[q], ring[0]);
      else if (last.length === 1) m.face(last[0], ring[q], ring[k]);
      else m.face(last[k], last[q], ring[q], ring[k]);
    }
    last = ring;
  });
  if (closed && last.length > 1) {
    const tip = path[n - 1], paint = look(1, tip, 0);
    m.face(...last.map(i => m.point(m.at[i], way, paint)));
  }
  return way;
}

/** The cheapest leaf there is: root, two shoulders and a tip, folded along the middle. Two triangles for each side one can see. */
export interface Kite {
  /** Where it starts, which way it grows, and which way its upper side looks. */
  from: V3;
  way: V3;
  up: V3;
  long: number;
  wide: number;
  /** Where it is widest: 0 at the root, 1 at the tip. */
  belly?: number;
  /** How far its sides stand up from the fold, in parts of half its width. */
  fold?: number;
  look: (t: number, s: number) => Paint;
  /** The underside. Without it the leaf cannot be seen from below. */
  under?: (t: number, s: number) => Paint;
  /** Part of something round with this centre: it takes the light like that, by so much. */
  heart?: V3;
  round?: number;
}
export function kite(m: Mesh, o: Kite): V3 {
  const { long, wide, belly = 0.42, fold = 0.35, heart, round = 0 } = o, way = unit(o.way), up = unit(plus(o.up, way, -dot(o.up, way)));
  const side = cross(way, up), tip = plus(o.from, way, long), mid = plus(plus(o.from, way, long * belly), up, fold * wide * 0.5);
  const at: V3[] = [o.from, plus(mid, side, -wide * 0.5), plus(mid, side, wide * 0.5), tip], along = [0, belly, belly, 1],
    across = [0, -1, 1, 0];
  const put = (look: Kite['look'], s: number): number[] => at.map((p, i) => {
    const own = unit(plus([up[0] * s, up[1] * s, up[2] * s], side, -across[i] * fold * s));
    return m.point(p, heart && round ? unit(blend3(own, unit(less(p, heart)), round)) : own, look(along[i], across[i]));
  });
  const [a, b, c, d] = put(o.look, 1);
  m.face(a, c, d);
  m.face(a, d, b);
  if (o.under) {
    const [e, f, g, h] = put(o.under, -1);
    m.face(e, h, g);
    m.face(e, f, h);
  }
  return tip;
}

/**
 * A curved skin through rows of points: a sail, a petal, a blade. The rows go up and the points in a row go to the right, for somebody who
 * looks at its front. A row of one point is where it comes together. `under` is what the back looks like; without it there is no back.
 */
export function sheet(m: Mesh, rows: V3[][], look: (u: number, v: number) => Paint, under?: (u: number, v: number) => Paint, round = false): void {
  const n = rows.length - 1, up: V3[][] = rows.map(row => row.map((): V3 => [0, 0, 0])), quads: [number, number][][] = [];
  const add = (...c: [number, number][]): void => {
    const [p, q, r] = c.map(([k, i]) => rows[k][i]), way = cross(less(q, p), less(r, p)),
      all = c.length > 3 ? plus(way, cross(less(r, p), less(rows[c[3][0]][c[3][1]], p))) : way;
    for (const [k, i] of c) up[k][i] = plus(up[k][i], all);
    quads.push(c);
  };
  for (let k = 0; k < n; k++) {
    const a = rows[k].length, b = rows[k + 1].length, w = max(a, b), to = round ? w : w - 1;
    for (let i = 0; i < to; i++) {
      const j = (i + 1) % w;
      if (a === 1) add([k, 0], [k + 1, j], [k + 1, i]);
      else if (b === 1) add([k, i], [k, j], [k + 1, 0]);
      else add([k, i], [k, j], [k + 1, j], [k + 1, i]);
    }
  }
  const put = (paint: (u: number, v: number) => Paint, s: number): number[][] => rows.map((row, k) => row.map((p, i) => {
    const v = up[k][i];
    return m.point(p, unit([v[0] * s, v[1] * s, v[2] * s]), paint(row.length > 1 ? i / (round ? row.length : row.length - 1) : 0.5, k / n));
  }));
  const front = put(look, 1);
  for (const c of quads) m.face(...c.map(([k, i]) => front[k][i]));
  if (!under) return;
  const back = put(under, -1);
  for (const c of quads) m.face(...[...c].reverse().map(([k, i]) => back[k][i]));
}

/** A band along a path: a blade of kelp, a ribbon, a strap. `face` is the way its front looks, `widths` run from its root to its end. */
export function ribbon(m: Mesh, path: V3[], widths: number[], face: (t: number) => V3, look: Look, under: Look | null = look, cup = 0.25): void {
  const n = path.length - 1, front: number[][] = [], back: number[][] = [];
  path.forEach((p, i) => {
    const t = i / n, way = unit(less(path[min(n, i + 1)], path[max(0, i - 1)])), side = unit(cross(way, face(t))), up = cross(side, way),
      w = widths[min(i, widths.length - 1)] * 0.5;
    const spots = w < 1e-5 ? [0] : [-1, 1],
      ring = (s: number, paint: Look): number[] => spots.map(
        q => m.point(
          plus(plus(p, side, q * w), up, abs(q) * w * cup), unit(plus([up[0] * s, up[1] * s, up[2] * s], side, -q * cup * s)), paint(t, q)
        )
      );
    front.push(ring(1, look));
    if (i) join(front[i - 1], front[i], (...f) => m.face(...f));
    if (!under) return;
    back.push(ring(-1, under));
    if (i) join(back[i - 1], back[i], (...f) => m.face(...f.reverse()));
  });
}

/** A mass of leaves round a point, as one sees it from outside: they lie over each other like scales and hang down at the rim. */
export interface Cloud {
  at: V3;
  size: V3;
  /** How many leaves, how long and how wide. */
  n: number;
  long: number;
  wide: number;
  /** The look of a leaf whose place in the mass is `out`: seen from below it is the underside one sees. */
  look: (out: V3, i: number) => (t: number, s: number) => Paint;
  /** 0: only the shape of the leaf catches the light. 1: the mass is lit like a ball. */
  round?: number;
  /** How steeply they stand off. */
  lift?: number;
}
export function cloud(m: Mesh, o: Cloud, r: () => number): void {
  const { at, size, n, long, wide, look, round = 0.55, lift = 0.45 } = o, off = r() * TAU;
  for (let i = 0; i < n; i++) {
    const y = 1 - (1.72 * (i + 0.5)) / n, a = off + i * 2.399963 + (r() - 0.5) * 0.5, c = sqrt(max(0, 1 - y * y)),
      out: V3 = [cos(a) * c, y, sin(a) * c];
    // the shape is an ellipsoid, so what stands straight out of it is not the way to its middle
    const n0 = unit([out[0] / size[0], out[1] / size[1], out[2] / size[2]]), rnd: V3 = [(r() - 0.5) * 0.9, -0.62, (r() - 0.5) * 0.9],
      down = unit(plus(plus(rnd, [out[0], 0, out[2]], 0.75), n0, -dot(plus(rnd, [out[0], 0, out[2]], 0.75), n0)));
    const l = long * (0.75 + r() * 0.5),
      p: V3 = [at[0] + out[0] * size[0] * 0.72, at[1] + out[1] * size[1] * 0.72, at[2] + out[2] * size[2] * 0.72];
    kite(m, {
      from: plus(p, down, -l * 0.4), way: plus(down, n0, lift), up: plus(n0, down, -lift), long: l, wide: l * wide, belly: 0.45, fold: 0.4,
      look: look(out, i), heart: plus(at, n0, -0.02), round,
    });
  }
}

/** A bush no higher than a boot: close small leaves all over a heart of their own colour, so that one never looks into it. */
export function bush(m: Mesh, at: V3, size: number, colors: Colors, r: Dice, burning?: Paint): void {
  const heart = burning ?? { on: 'leather', rgb: shift(ramp(colors, 0.3), -0.1), sway: 0.05 };
  lump(m, plus(at, UP, size * 0.22), [size * 0.86, size * 0.62, size * 0.86], () => heart, floor(r() * 99), 0.35);
  cloud(
    m,
    {
      at: plus(at, UP, size * 0.24), size: [size, size * 0.8, size], n: 34, long: size * 0.62, wide: 0.7, lift: 0.4,
      look: out => leafy(colors, r, [0.05, 0.1 + 0.2 * max(0, out[1])]),
    }, r
  );
}

/** A string of leaflets that hangs from a point. Two triangles each, so that a curtain costs next to nothing. */
export function strand(m: Mesh, path: V3[], size: number, face: V3, look: (t: number) => Paint, seed = 1): void {
  const n = path.length - 1, r = rand(seed * 7 + 3);
  for (let i = 0; i < n; i++) {
    const t = i / n, way = unit(less(path[i + 1], path[i])), side = unit(cross(way, face)), s = i % 2 ? 1 : -1,
      w = size * (0.75 + r() * 0.5) * (1 - 0.35 * t);
    const tip = plus(plus(path[i], side, s * w), way, w * 0.9), n0 = unit(plus(face, side, s * 0.4)), a = look(t), b = look((i + 1) / n);
    m.thin(m.point(path[i], n0, a), m.point(tip, n0, b), m.point(path[i + 1], n0, b));
  }
}

/** The paint of one leaf: never quite the same as its neighbour's. `sway` is how far the wind moves its root and its tip. */
export const leafy = (colors: Colors, r: Dice, sway: [number, number] = [0.35, 0.8], on: Surface = 'leather'): Look => {
  const light = some(r, -0.2, 0.17), warm = some(r, -0.07, 0.07);
  return t => ({ on, rgb: shift(ramp(colors, t), light, warm), sway: mix(sway[0], sway[1], t) });
};
/** The paint of a stem that moves more towards its end. */
export const twig = (
  colors: Colors, sway: [number, number] = [0, 0.3], on: Surface = 'bark'
): StemLook => t => ({ on, rgb: ramp(colors, t), sway: mix(sway[0], sway[1], t) });
/** For sculpted wood h high: darker at its foot, moss where it is damp, and it gives way to the wind higher up. */
export const woody = (h: number, moss: string, sway: (y: number) => number, green = 0.8): NonNullable<Model['finish']> => ([x, y, z], n, m, open) => {
  const low = ease(h * 0.3, 0, y), k = 1 - low * 0.32;
  const wet = clamp(green * (low * 0.7 + ease(0.3, 0.9, n[1]) * 0.6 + noise(x * 13, y * 9, z * 13) * 0.5 - 0.35) * (0.5 + open)),
    c = shift(tone(moss), noise(x * 24, y * 24, z * 24) * 0.2);
  m.r = mix(m.r * k, c[0], wet);
  m.g = mix(m.g * k, c[1], wet);
  m.b = mix(m.b * k, c[2], wet);
  for (let i = 0; i < m.w.length; i++) m.w[i] *= 1 - wet;
  m.w[SURFACES.indexOf('moss')] += wet;
  m.sway = sway(y);
};
/** Roots, for sculpting, that run out over the ground from the foot of something thick. */
export const rootsOf = (r: Dice, n: number, thick: number, far: number): Shape[] => {
  const off = r() * 360;
  return list(n, i => {
    const a = off + ((i + some(r, -0.25, 0.25)) * 360) / n, l = far * some(r, 0.75, 1.3), b = a + some(r, -28, 28);
    const p = (d: number, y: number, c: number): V3 => plus([0, y, 0], toward(c), d);
    return tube(
      [p(thick * 0.3, thick * 1.5, a), p(l * 0.42, thick * 0.36, a), p(l * 0.75, thick * 0.12, b), p(l, -thick * 0.6, b)],
      [thick * 0.55, thick * 0.4, thick * 0.27, thick * 0.14], 0.02
    );
  });
};
/** A trunk that lies on the ground: hollow and torn at one end, its roots in the air at the other. */
export function trunkDown(r: Dice, long: number, thick: number, seed: number) {
  const a: V3 = [-long * 0.5, thick * 0.72, 0], b: V3 = [long * 0.5, thick * 0.5, long * some(r, -0.08, 0.08)], way = unit(less(b, a));
  const upturned = list(6, i => {
    const out = spun(UP, way, i * 60 + some(r, -18, 18)), l = thick * some(r, 1.1, 1.9);
    return tube(
      [
        plus(a, out, thick * 0.4), plus(plus(a, out, l * 0.8), way, -thick * 0.35),
        plus(plus(a, out, l * 1.15), way, -thick * some(r, -0.1, 0.9)),
      ], [thick * 0.42, thick * 0.24, thick * 0.08], 0.02
    );
  });
  const stubs = [0.42, 0.7].map((t, i) => {
    const p = plus(a, less(b, a), t), d = spun(UP, way, i ? 48 : -40);
    return limb(p, plus(p, d, thick * (i ? 1.7 : 2.1)), thick * 0.3, thick * 0.17);
  });
  const hollow = limb(plus(b, way, -long * 0.2), plus(b, way, thick), thick * 0.45, thick * 0.72);
  const torn = field(
    (x, y, z) => x - b[0] + thick * (0.5 + 0.9 * noise((y * 2.2) / thick + seed, 3, (z * 2.2) / thick)),
    [b[0] + thick * 2, b[1], b[2], thick * 3.2]
  );
  const log = lumpy(blend(0.02, limb(a, b, thick, thick * 0.78), ...upturned, ...stubs), thick * 0.16, 0.8 / thick, seed);
  const body = cut(cut(log, { ...torn, d: (x, y, z) => -torn.d(x, y, z) }, 0.004), hollow, 0.006);
  /** The highest point of the trunk at a place. */
  const top = (x: number, z: number): V3 => {
    let y = thick * 2.4;
    for (let i = 0; i < 50 && y > 0; i++) y -= max(0.001, body.d(x, y, z) * 0.8);
    return [x, max(0, y), z];
  };
  return { a, b, way, body, hollow, torn, top };
}
/** A few leaves on the ground round the foot of something. */
export function lowLeaves(m: Mesh, r: Dice, n: number, from: number, size: number, top: Colors, under: Colors): void {
  for (let i = 0; i < n; i++) {
    const a = r() * 360, at = plus([0, -0.004, 0], toward(a), from * some(r, 0.8, 1.5)), l = size * some(r, 0.7, 1.3);
    kite(m, {
      from: at, way: toward(a + some(r, -50, 50), some(r, 15, 50)), up: UP, long: l, wide: l * 0.42, look: leafy(top, r, [0, 0.35]),
      under: leafy(under, r, [0, 0.35]),
    });
  }
}

/** A feather of small leaves along a rib. */
export function feather(m: Mesh, path: V3[], wide: number, up: V3, look: Look, from = 0, to = 1): void {
  const n = path.length - 1;
  let last = -1;
  for (let i = 0; i <= n; i++) {
    const t = i / n, way = unit(less(path[min(n, i + 1)], path[max(0, i - 1)])), side = unit(cross(way, up)), top = unit(cross(side, way)),
      here = m.point(path[i], top, look(mix(from, to, t), 0));
    if (last >= 0) for (const s of [1, -1]) {
      const w = wide * sin(PI * clamp(0.16 + 0.8 * mix(from, to, t - 0.5 / n))),
        tip = plus(plus(plus(path[i], side, s * w), way, w * 0.55), top, -w * 0.18);
      m.thin(last, here, m.point(tip, unit(plus(top, side, s * 0.35)), look(mix(from, to, t), s)));
    }
    last = here;
  }
}
/** A fern whose fronds split in two halfway. `look` gives every frond a paint of its own. */
export function fern(m: Mesh, at: V3, n: number, size: number, look: () => Look, r: Dice): void {
  const off = r() * 360;
  for (let i = 0; i < n; i++) {
    const way = toward(off + (i * 360) / n + some(r, -20, 20), some(r, 36, 66)), long = size * some(r, 0.8, 1.15),
      path = bow(at, way, long * 0.5, 0.6, 5, 0.06, i + 1), paint = look();
    feather(m, path, size * 0.17, UP, paint, 0, 0.55);
    const end = path[path.length - 1], d = unit(less(end, path[path.length - 2]));
    for (const s of [1, -1]) feather(m, bow(end, spun(d, UP, s * 24), long * 0.55, 0.95, 5, 0.05, i + 7), size * 0.17, UP, paint, 0.5, 1);
  }
}

const GOLD = (1 + sqrt(5)) / 2;
const BALL: V3[] = (
  [
    [-1, GOLD, 0], [1, GOLD, 0], [-1, -GOLD, 0], [1, -GOLD, 0], [0, -1, GOLD], [0, 1, GOLD], [0, -1, -GOLD], [0, 1, -GOLD], [GOLD, 0, -1],
    [GOLD, 0, 1], [-GOLD, 0, -1], [-GOLD, 0, 1],
  ] as V3[]
).map(unit);
const BALL_FACES = [
  0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9,
  4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1,
];
/** A rough ball of twenty triangles: the dark inside of a mass of leaves, a cushion of moss, a berry. */
export function lump(m: Mesh, at: V3, size: V3, look: (out: V3) => Paint, seed = 1, rough = 0.2): void {
  const r = rand(seed * 31 + 7), spin = r() * 360, ids = BALL.map(p => {
    const out = spun(p, [0, 1, 0], spin), k = 1 + (r() - 0.5) * rough;
    return m.point(
      [at[0] + out[0] * size[0] * k, at[1] + out[1] * size[1] * k, at[2] + out[2] * size[2] * k],
      unit([out[0] / size[0], out[1] / size[1], out[2] / size[2]]), look(out)
    );
  });
  for (let i = 0; i < 60; i += 3) m.face(ids[BALL_FACES[i]], ids[BALL_FACES[i + 1]], ids[BALL_FACES[i + 2]]);
}

/** A round thing that stands on its point: a drop, an egg, a bead. `line` is how thick it is on the way up. */
export function bead(
  m: Mesh, foot: V3, up: V3, high: number, thick: number, look: StemLook, sides = 6, line: readonly number[] = [0.3, 0.92, 0.95, 0.6, 0],
): void {
  const n = line.length - 1;
  stem(m, line.map((_, i) => plus(foot, up, high * (0.5 - 0.5 * cos((PI * (i + 0.35)) / (n + 0.35))))), line.map(v => v * thick), sides, look);
}
/** A pebble or a splinter: a flat top and four or five sides that look out. It has no underside, so it has to lie on something. */
export function chip(m: Mesh, at: V3, size: V3, up: V3, look: (n: V3) => Paint, seed: number, sides = 4): void {
  const r = rand(seed * 17 + 5), u = unit(up), a0 = r() * TAU, x = unit(cross(u, abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), z = cross(x, u),
    foot: V3[] = [], top: V3[] = [], slant = (r() - 0.5) * 0.7, slant2 = (r() - 0.5) * 0.7;
  for (let k = 0; k < sides; k++) {
    const a = a0 - ((k + (r() - 0.5) * 0.5) / sides) * TAU, c = cos(a), s = sin(a), wide = 0.8 + r() * 0.4, in0 = 0.5 + r() * 0.3;
    const on = (q: number, y: number): V3 => plus(plus(plus(at, x, c * size[0] * q), z, s * size[2] * q), u, y);
    foot.push(on(wide, -size[1] * 0.35));
    top.push(on(wide * in0, size[1] * (0.85 + slant * c + slant2 * s)));
  }
  const flat = (...p: V3[]): void => {
    const n = unit(cross(less(p[1], p[0]), less(p[2], p[0]))), paint = look(n);
    m.face(...p.map(q => m.point(q, n, paint)));
  };
  flat(...top);
  for (let k = 0; k < sides; k++) { const q = (k + 1) % sides; flat(foot[k], foot[q], top[q], top[k]); }
}

/** A leaf: a strip of so many steps from its root to its tip. */
export interface Leaf {
  /** Where it starts, which way it grows, and which way its upper side looks. */
  from: V3;
  way: V3;
  up: V3;
  long: number;
  wide: number;
  /** How wide it is at each step, 0 to 1. At 0 it comes to a point. */
  line: readonly number[];
  /** How far it sinks towards the tip, in parts of its length. Below 0 it rises. */
  fall?: number;
  /** How far it rolls up (or down, below 0) towards its own upper side. */
  curl?: number;
  /** How far its sides stand up from the middle. */
  cup?: number;
  /** A crease along the middle. Costs twice as many triangles. */
  rib?: boolean;
  /** How far the middle of the last step stays behind: a notch, or a tail with two points. */
  notch?: number;
  /** Colour by how far along it is (0 to 1) and how far across (-1 to 1). */
  look: (t: number, s: number) => Paint;
  /** What it looks like from below. Without it both sides are the same. */
  under?: (t: number, s: number) => Paint;
  /** Part of something round with this centre: it takes the light like that, by so much. */
  heart?: V3;
  round?: number;
}
/** Adds a leaf and gives the place of its tip. */
export function leaf(m: Mesh, o: Leaf): V3 {
  const { line, fall = 0, curl = 0, cup = 0, rib = false, notch = 0, heart, round = 0, under } = o, n = line.length - 1, step = o.long / n;
  const lit = (p: V3, own: V3): V3 => (heart && round ? unit(blend3(own, unit(less(p, heart)), round)) : own);
  let at = o.from, way = unit(o.way), up = unit(plus(o.up, way, -dot(o.up, way))), last: number[] = [], lastBack: number[] = [];
  line.forEach((w, i) => {
    const t = i / n, side = cross(way, up), half = w * o.wide * 0.5, lift = cup * half, ring: number[] = [], back: number[] = [];
    const put = (s: number, behind = 0): void => {
      const p = plus(plus(plus(at, side, s * half), up, s ? lift : 0), way, -behind), own = unit(plus(up, side, -s * (cup * 0.8 + 0.12)));
      ring.push(m.point(p, lit(p, own), o.look(t, s)));
      if (under) back.push(m.point(p, lit(p, [-own[0], -own[1], -own[2]]), under(t, s)));
    };
    if (w <= 0) put(0);
    else if (rib || (notch && i === n)) { put(-1); put(0, i === n ? notch * o.long : 0); put(1); }
    else { put(-1); put(1); }
    if (i) {
      join(last, ring, (...f) => (under ? m.face(...f) : m.thin(...f)));
      if (under) join(lastBack, back, (...f) => m.face(...f.reverse()));
    }
    last = ring;
    lastBack = back;
    if (i === n) return;
    at = plus(at, way, step);
    way = unit([way[0] + (up[0] * curl) / n, way[1] + (up[1] * curl - fall) / n, way[2] + (up[2] * curl) / n]);
    up = unit(plus(up, way, -dot(up, way)));
  });
  return at;
}
/** The piece of a leaf between two steps. */
function join(a: number[], b: number[], put: (...ring: number[]) => void): void {
  if (a.length === 1 && b.length === 1) return;
  if (a.length === 1) for (let k = 1; k < b.length; k++) put(a[0], b[k], b[k - 1]);
  else if (b.length === 1) for (let k = 1; k < a.length; k++) put(a[k - 1], a[k], b[0]);
  else if (a.length === b.length) for (let k = 1; k < a.length; k++) put(a[k - 1], a[k], b[k], b[k - 1]);
  else if (a.length < b.length) { put(a[0], b[1], b[0]); put(a[0], a[1], b[1]); put(a[1], b[2], b[1]); }
  else { put(a[1], b[0], a[0]); put(a[1], b[1], b[0]); put(a[1], a[2], b[1]); }
}
/** Points along a curve that starts one way and sinks (or rises, below 0) as it goes. */
export function bow(from: V3, way: V3, long: number, fall: number, steps: number, wobble = 0, seed = 1): V3[] {
  const pts: V3[] = [from], r = rand(seed);
  let d = unit(way), p = from;
  for (let i = 0; i < steps; i++) {
    p = plus(p, d, long / steps);
    pts.push(p);
    const j = (): number => (r() - 0.5) * wobble;
    d = unit([d[0] + j(), d[1] - fall / steps + j(), d[2] + j()]);
  }
  return pts;
}

// ---- long shapes with sharp edges ------------------------------------------------------------------------
export type Outline = [x: number, y: number][];
/** An outline with every corner cut off by w: the narrow faces that this leaves are where metal wears bright. They get the odd numbers. */
export const bevelled = (o: Outline, w: number): Outline => o.flatMap(([x, y], i): Outline => {
  const [a, b] = [o[(i + o.length - 1) % o.length], o[(i + 1) % o.length]].map(([p, q]): [number, number] => {
    const l = hypot(p - x, q - y) || 1, k = min(w, l * 0.4) / l;
    return [x + (p - x) * k, y + (q - y) * k];
  });
  return [a, b];
});
/**
 * One outline all along a path, larger or smaller as it goes: a rib, a blade, a beam. It is smooth along its length and sharp across it.
 * `side` is where the x of the outline points. The outline runs anticlockwise for somebody who looks back from the end to the start.
 */
export function loft(
  m: Mesh, path: V3[], side: V3 | ((t: number) => V3), outline: (t: number) => Outline,
  look: (t: number, face: number, n: V3, at: V3) => Paint, caps: [start: boolean, end: boolean] = [false, false],
): void {
  const n = path.length - 1, ways: V3[] = [], rings = path.map((p, i) => {
    const t = i / n, way = unit(less(path[min(n, i + 1)], path[max(0, i - 1)])), s = typeof side === 'function' ? side(t) : side,
      x = unit(plus(s, way, -dot(s, way))), y = cross(way, x);
    ways.push(way);
    return outline(t).map(([a, b]) => plus(plus(p, x, a), y, b));
  }), faces = rings[0].length;
  for (let k = 0; k < faces; k++) {
    const q = (k + 1) % faces, up = rings.map((): V3 => [0, 0, 0]);
    for (let i = 0; i < n; i++) {
      const c = cross(less(rings[i][q], rings[i + 1][k]), less(rings[i + 1][q], rings[i][k]));
      up[i] = plus(up[i], c);
      up[i + 1] = plus(up[i + 1], c);
    }
    const line = rings.map((ring, i) => [k, q].map(e => m.point(ring[e], unit(up[i]), look(i / n, k, unit(up[i]), ring[e]))));
    for (let i = 0; i < n; i++) {
      const [a, b] = line[i], [d, c] = line[i + 1];
      if (hypot(...less(rings[i + 1][k], rings[i + 1][q])) < 1e-6) m.face(a, b, d);
      else if (hypot(...less(rings[i][k], rings[i][q])) < 1e-6) m.face(a, c, d);
      else m.face(a, b, c, d);
    }
  }
  caps.forEach((on, end) => {
    if (!on) return;
    const i = end ? n : 0, way: V3 = end ? ways[n] : [-ways[0][0], -ways[0][1], -ways[0][2]],
      ids = rings[i].map(p => m.point(p, way, look(end, -1, way, p)));
    m.face(...(end ? ids : ids.reverse()));
  });
}

// ---- stone -----------------------------------------------------------------------------------------------
/** Everything behind a plane: it faces n and lies d away from the origin. A stone is what is behind all of its planes. */
export type Plane = [n: V3, d: number];
export interface Rough {
  /** Half its size each way. */
  size: V3;
  /** How many faces, before the top and the bottom. */
  sides?: number;
  seed: number;
  /** How deep faces are cut, from and to, in parts of its size. */
  bite?: [number, number];
  /** Mostly upright faces and a flat top, as if it broke along its layers. */
  block?: boolean;
}
export function rough(o: Rough): Plane[] {
  const { size, sides = 9, seed, bite = [0.74, 1], block = false } = o, r = rand(seed * 13 + 5), out: Plane[] = [];
  const cutAt = (n: V3, k: number): void => { out.push([n, hypot(n[0] * size[0], n[1] * size[1], n[2] * size[2]) * k]); };
  const off = r() * TAU;
  for (let i = 0; i < sides; i++) {
    const even = 1 - (2 * (i + 0.5)) / sides, y = block ? (r() - 0.42) * 0.7 : clamp(even + (r() - 0.5) * 0.35, -0.98, 0.98);
    const a = off + i * (block ? TAU / sides : 2.39996) + (r() - 0.5) * 0.5, c = sqrt(1 - y * y);
    cutAt([cos(a) * c, y, sin(a) * c], mix(bite[0], bite[1], r()));
  }
  cutAt(unit([(r() - 0.5) * 0.5, 1, (r() - 0.5) * 0.5]), mix(bite[0], bite[1], r()) * (block ? 0.96 : 0.92));
  cutAt([0, -1, 0], 0.94);
  return out;
}
export const moved = (s: Plane[], by: V3): Plane[] => s.map(([n, d]) => [n, d + dot(n, by)]);
export const turned = (s: Plane[], axis: V3, deg: number): Plane[] => s.map(([n, d]) => [spun(n, axis, deg), d]);
/** Broken in two along a plane, with a gap between the halves. */
export const broken = (s: Plane[], n: V3, d: number, gap: number): [Plane[], Plane[]] => {
  const k = unit(n);
  return [[...s, [k, d - gap / 2]], [...s, [[-k[0], -k[1], -k[2]], -d - gap / 2]]];
};
interface Corner { p: V3; /** The plane on the other side of the edge that starts here. */ by: number }
/** The outline of one face: a large square, cut by all the other planes. */
function outline(s: Plane[], i: number): Corner[] {
  const [n, d] = s[i], u = unit(cross(n, abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), v = cross(n, u), mid: V3 = [n[0] * d, n[1] * d, n[2] * d];
  let ring: Corner[] = ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).map(([a, b]) => ({ p: plus(plus(mid, u, a * 9), v, b * 9), by: -1 }));
  s.forEach(([m, e], j) => {
    if (j === i || ring.length < 3) return;
    const next: Corner[] = [];
    ring.forEach((a, k) => {
      const b = ring[(k + 1) % ring.length], da = dot(m, a.p) - e, db = dot(m, b.p) - e, at = (): V3 => blend3(a.p, b.p, da / (da - db));
      if (da <= 0) next.push(a);
      if (da <= 0 && db > 0) next.push({ p: at(), by: j });
      if (da > 0 && db <= 0) next.push({ p: at(), by: a.by });
    });
    ring = next;
  });
  return ring.filter((c, k) => hypot(...less(c.p, ring[(k + 1) % ring.length].p)) > 1e-6);
}
const area = (ring: Corner[]): number => {
  let s: V3 = [0, 0, 0];
  for (let k = 2; k < ring.length; k++) s = plus(s, cross(less(ring[k - 1].p, ring[0].p), less(ring[k].p, ring[0].p)));
  return hypot(...s) / 2;
};
/**
 * Adds a stone. Its faces stay flat; every edge is worn down to a narrow band of its own, which catches the light.
 * `look` gets a point, the way its face looks, and whether it is on such a worn edge.
 */
export function stone(m: Mesh, planes: Plane[], worn: number, look: (at: V3, n: V3, edge: boolean) => Paint): void {
  // faces that are too small to be seen only make splinters: leave them out one by one, as long as the others still close the stone
  let s = planes, rings = s.map((_, i) => outline(s, i));
  const span = (all: Corner[][]): number => max(...all.flatMap(q => q.map(c => hypot(...less(c.p, all.find(k => k.length)![0].p))))),
    whole = span(rings);
  if (whole > 4) return;
  const closed = (all: Corner[][]): boolean => span(all) < whole * 1.25;
  for (;;) {
    const width = rings.map(
      q => (q.length < 3 ? 0 : (2 * area(q)) / q.reduce((l, c, k) => l + hypot(...less(q[(k + 1) % q.length].p, c.p)), 0))
    );
    const small = [...width.keys()].filter(i => width[i] < worn * 1.6).sort((a, b) => width[a] - width[b]);
    const next = small.map(i => s.filter((_, k) => k !== i)).find(rest => rest.length > 3 && closed(rest.map((_, k) => outline(rest, k))));
    if (!next) break;
    s = next;
    rings = s.map((_, i) => outline(s, i));
  }
  if (rings.some(q => q.length < 3)) return;
  const edge = new Map<string, [number, number]>(), rims: number[][] = [];
  rings.forEach((ring, i) => {
    const n = s[i][0], q = ring.length, own: number[] = [], rim: number[] = [];
    const inner = ring.map(({ p }, k): V3 => {
      const way = (a: V3, b: V3): V3 => cross(n, unit(less(b, a)));
      const e = way(ring[(k + q - 1) % q].p, p), f = way(p, ring[(k + 1) % q].p), k2 = worn / max(0.35, 1 + dot(e, f));
      return plus(plus(p, e, k2), f, k2);
    });
    inner.forEach((p, k) => { // a short edge can turn inside out when it moves inwards: close it
      const b = (k + 1) % q;
      if (dot(less(inner[b], p), less(ring[b].p, ring[k].p)) < 0) inner[k] = inner[b] = blend3(p, inner[b], 0.5);
    });
    inner.forEach(p => { own.push(m.point(p, n, look(p, n, false))); rim.push(m.point(p, n, look(p, n, true))); });
    if (q > 3 && area(ring) > worn * worn * 90) { // large faces get a point in the middle, so that moss and dust have somewhere to be
      const mid = inner.reduce((a, p) => plus(a, p, 1 / q), [0, 0, 0] as V3), heart = m.point(mid, n, look(mid, n, false));
      own.forEach((a, k) => m.face(heart, a, own[(k + 1) % q]));
    } else m.face(...own);
    ring.forEach((c, k) => edge.set(`${i}|${c.by}`, [rim[k], rim[(k + 1) % q]]));
    rims.push(rim);
  });
  const done = new Set<string>();
  rings.forEach((ring, i) => ring.forEach(({ by }, k) => {
    const here = edge.get(`${i}|${by}`), there = edge.get(`${by}|${i}`);
    if (here && there && i < by) m.face(here[0], there[1], there[0], here[1]);
    // round every corner, from face to face, until we are back
    const around: number[] = [];
    let f = i, c = k;
    while (!done.has(`${f}|${c}`)) {
      done.add(`${f}|${c}`);
      around.push(rims[f][c]);
      const g = rings[f][c].by, from = f, at = g < 0 ? -1 : rings[g].findIndex(e => e.by === from);
      if (at < 0) return;
      f = g;
      c = (at + 1) % rings[g].length;
    }
    if (around.length > 2) m.face(...around.reverse());
  }));
}
/** The same stone for the sculpting kit, to stand things on or to cut with. */
export const solid = (s: Plane[], b: Shape['b']): Shape => ({
  b, m: () => {}, d: (x, y, z) => { let d = -9; for (const [n, e] of s) d = max(d, n[0] * x + n[1] * y + n[2] * z - e); return d; },
});

// ---- soft shadow -----------------------------------------------------------------------------------------
/** Triangles in a tree of boxes, so that a ray only has to look at those near its path. */
class Cage {
  private readonly box: number[] = [];
  private readonly kids: number[] = [];
  private readonly order: number[];
  private readonly at: V3[];
  private readonly tris: number[];
  constructor(at: V3[], tris: number[]) {
    this.at = at;
    this.tris = tris;
    this.order = Array.from({ length: tris.length / 3 }, (_, i) => i);
    this.split(0, this.order.length);
  }
  /** kids: for a branch the number of its second half (the first comes right after it); for the last boxes minus the first triangle and how many. */
  private split(from: number, to: number): number {
    const me = this.kids.length / 2, lo: V3 = [9, 9, 9], hi: V3 = [-9, -9, -9];
    for (let i = from; i < to; i++) for (let c = 0; c < 3; c++) {
      const p = this.at[this.tris[this.order[i] * 3 + c]];
      for (let k = 0; k < 3; k++) { lo[k] = min(lo[k], p[k]); hi[k] = max(hi[k], p[k]); }
    }
    this.box.push(...lo, ...hi);
    this.kids.push(-from, to - from);
    if (to - from <= 4) return me;
    const size = less(hi, lo), k = size.indexOf(max(...size)), mid = (from + to) >> 1;
    const where = (t: number): number => this.at[this.tris[t * 3]][k] + this.at[this.tris[t * 3 + 1]][k] + this.at[this.tris[t * 3 + 2]][k];
    const sorted = this.order.slice(from, to).sort((a, b) => where(a) - where(b));
    sorted.forEach((t, i) => { this.order[from + i] = t; });
    this.split(from, mid);
    this.kids[me * 2] = this.split(mid, to);
    this.kids[me * 2 + 1] = 0;
    return me;
  }
  /** How far a ray gets before it meets a triangle that does not touch point `own`. */
  reach(o: V3, d: V3, far: number, own: number): number {
    const { box, kids, order, tris, at } = this, inv: V3 = [1 / d[0], 1 / d[1], 1 / d[2]], todo = [0];
    let best = far;
    while (todo.length) {
      const i = todo.pop()!, b = i * 6;
      let a = 0, z = best;
      for (let k = 0; k < 3; k++) {
        const p = (box[b + k] - o[k]) * inv[k], q = (box[b + k + 3] - o[k]) * inv[k];
        a = max(a, min(p, q));
        z = min(z, max(p, q));
      }
      if (!(a <= z)) continue;
      const count = kids[i * 2 + 1];
      if (!count) { todo.push(i + 1, kids[i * 2]); continue; }
      for (let j = -kids[i * 2], end = j + count; j < end; j++) {
        const t = order[j] * 3, A = tris[t], B = tris[t + 1], C = tris[t + 2];
        if (A === own || B === own || C === own) continue;
        const e = less(at[B], at[A]), f = less(at[C], at[A]), h = cross(d, f), det = dot(e, h);
        if (abs(det) < 1e-12) continue;
        const s = less(o, at[A]), u = dot(s, h) / det;
        if (u < 0 || u > 1) continue;
        const q = cross(s, e), v = dot(d, q) / det, w = dot(f, q) / det;
        if (v >= 0 && u + v <= 1 && w > 1e-5 && w < best) best = w;
      }
    }
    return best;
  }
}
const RAYS = Array.from({ length: 26 }, (_, i): V3 => {
  const y = 1 - (i + 0.5) / 26, a = i * 2.399963, r = sqrt(1 - y * y);
  return [cos(a) * r, y, sin(a) * r];
});
/** How much of the space round each point is open, 0 to 1. With a floor, the ground at y = 0 counts too. */
function openness(at: V3[], up: V3[], tris: number[], far: number, floorAt: boolean): number[] {
  const cage = new Cage(at, tris);
  return at.map((p, i) => {
    const n = up[i], t = unit(cross(n, abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), b = cross(n, t);
    let sum = 0, all = 0;
    for (const [x, y, z] of RAYS) {
      const d: V3 = [t[0] * x + n[0] * y + b[0] * z, t[1] * x + n[1] * y + b[1] * z, t[2] * x + n[2] * y + b[2] * z];
      let free = cage.reach(p, d, far, i) / far;
      if (floorAt && d[1] < 0) free = min(free, 0.35 + (0.65 * max(0, -p[1] / d[1])) / far);
      sum += free * (0.25 + y);
      all += 0.25 + y;
    }
    return sum / all;
  });
}

// ---- through the mesher ----------------------------------------------------------------------------------
export interface Grown {
  name: string;
  /** The sculpted part, if there is one: how fine, how many triangles it keeps, and the box it is in. */
  body?: Shape;
  res?: number;
  tris?: number;
  bounds?: [V3, V3];
  /** Edges of the sculpted part that are sharper than so many degrees stay hard. Leave out for smooth things. */
  crease?: number;
  /** Changes the look of the sculpted part, point by point. See Model. */
  finish?: Model['finish'];
  /** The longest edge a triangle of the sculpted part may have at a point: flat ground needs points too, or its colours run into each other. */
  fine?: (at: V3) => number;
  /** Light worn edges and dark creases on the sculpted part. */
  wear?: number;
  /** Ready-made triangles. */
  mesh?: Mesh;
  /** How far soft shadows reach, and how dark they get, 0 to 1. */
  reach?: number;
  dark?: number;
  /** It stands on the ground: darker where it meets it. */
  floor?: boolean;
  /** For tiles, see Model. */
  walk?: boolean;
}
/** Everything there is to know about one point of the finished model. */
interface Point { at: V3; n: V3; mat: Mat; open: number }
type Simplify = typeof MeshoptSimplifier.simplifyWithAttributes;
type Job = (simplify: Simplify, a: Parameters<Simplify>) => ReturnType<Simplify>;

/*
 * The mesher takes a shape and nothing else, so ready-made triangles go in through a side door. It sculpts the shape, asks the simplifier
 * for fewer triangles, and then dresses every point that is left. `grown` stands between the mesher and the simplifier: it lets the
 * simplifier do its work, adds our own triangles to the result, and when the mesher asks how each point looks, it knows the answer.
 * The points it adds need room in the mesher's list, so every shape gets a spare ball beside it, whose points are used up that way.
 * One hook in mesher.ts would make this much shorter; until then this only touches the packs that use it.
 */
let job: Job | null = null;
const simplify = MeshoptSimplifier.simplifyWithAttributes;
MeshoptSimplifier.simplifyWithAttributes = (...a) => {
  const now = job;
  job = null;
  return now ? now(simplify, a) : simplify(...a);
};
const asMat = (p: Paint): Mat => {
  const m = newMat(), part = p.also?.[1] ?? 0, third = p.and?.[1] ?? 0;
  [m.r, m.g, m.b] = p.rgb;
  m.w.fill(0);
  m.w[SURFACES.indexOf(p.on)] = max(0, 1 - part - third);
  if (p.also) m.w[SURFACES.indexOf(p.also[0])] += part;
  if (p.and) m.w[SURFACES.indexOf(p.and[0])] += third;
  m.sway = p.sway ?? 0;
  m.glow = p.glow ?? 0;
  m.lamp = p.lamp ?? 0;
  return m;
};
const nameOf = (x: number, y: number, z: number): string => `${x},${y},${z}`;

export function grown(o: Grown): Model {
  const { body, res = 0.007, mesh = new Mesh(), reach = 0.12, dark = 1, floor: ground = false, wear = 1 } = o;
  // the spare ball: large enough for all our own points, and as many again for edges that are split
  const room = mesh.at.length + (body ? (o.crease || o.fine ? (o.tris ?? 600) * 3 : 400) : 0) + 200, r = res * sqrt(room / 9),
    b = body?.b ?? [0, 0, 0, 0];
  const [lo, hi] = o.bounds ?? (body ? tight(body) : [[0, 0, 0], [0, 0, 0]] as [V3, V3]), ball: V3 = [lo[0] - r - res * 6, lo[1] + r, lo[2] + r];
  const inBall = (x: number, y: number, z: number): number => hypot(x - ball[0], y - ball[1], z - ball[2]) - r;
  const points = new Map<string, Point>();
  let stage: 'sculpt' | 'dress' | 'done' = 'sculpt', asked: Point | null = null, left = 0;

  const work: Job = (plain, a) => {
    const [idx, pos, , attr, wide, weights] = a, list: Point[] = [], tris: number[] = [];
    if (body) sculpted(list, tris, o, idx, pos, inBall, (own, want) => plain(own, pos, 3, attr, wide, weights, null, want, 0.08, [])[0]);
    const first = list.length;
    mesh.at.forEach((at, i) => list.push({ at, n: unit(mesh.up[i]), mat: asMat(mesh.look[i]), open: 1 }));
    for (const i of mesh.tris) tris.push(first + i);
    if (list.length * 3 > pos.length) throw new Error(`${o.name}: no room for ${list.length} points`);
    openness(list.map(p => p.at), list.map(p => p.n), tris, reach, ground).forEach((v, i) => {
      list[i].open = max(mesh.look[i - first]?.open ?? 0.02, 1 - (1 - v) * dark);
    });
    // edges of the sculpted part: light where they are worn, dark where dust collects
    if (body) for (const p of list.slice(0, first)) {
      const e = clamp(bulge(body, p.at, res * 1.2) * 0.55, -1, 1) * wear, k = 1 + e * (e > 0 ? 0.32 : 0.3);
      o.finish?.(p.at, p.n, p.mat, p.open, e);
      p.mat.r *= k; p.mat.g *= k; p.mat.b *= k;
    }
    // points are recognised by their place, so no two may have exactly the same one
    list.forEach((p, i) => {
      let [x, y, z] = p.at.map(fround);
      while (points.has(nameOf(x, y, z))) x = fround(x + 3e-7);
      points.set(nameOf(x, y, z), p);
      pos.set([x, y, z], i * 3);
    });
    left = new Set(tris).size;
    stage = 'dress';
    return [Uint32Array.from(tris), 0];
  };
  const shape: Shape = {
    b: [b[0] - r, b[1], b[2], b[3] + r * 2 + res * 12],
    d: (x, y, z) => {
      if (stage === 'sculpt') return min(body ? body.d(x, y, z) : 9, inBall(x, y, z));
      if (stage === 'done') return body ? body.d(x, y, z) : y;
      // the mesher feels around a point for its soft shadow: tell it what we have worked out already
      return asked ? asked.open * 0.8 * hypot(x - asked.at[0], y - asked.at[1], z - asked.at[2]) : y;
    },
    m: (x, y, z, m) => {
      if (stage === 'sculpt') return body && inBall(x, y, z) > 0 ? body.m(x, y, z, m) : undefined;
      asked = points.get(nameOf(x, y, z)) ?? null;
      Object.assign(m, { glow: 0, lamp: 0, slot: 0 });
    },
  };
  return {
    name: o.name, res, tris: 1, wear: 0, aoReach: 30, walk: o.walk,
    bounds: [
      [ball[0] - r, min(lo[1], ball[1] - r), min(lo[2], ball[2] - r)],
      [max(hi[0], ball[0] + r), max(hi[1], ball[1] + r), max(hi[2], ball[2] + r)],
    ],
    get shape() { job = work; stage = 'sculpt'; asked = null; points.clear(); return shape; },
    finish: (p, n, m) => {
      const q = points.get(nameOf(...p));
      if (!q) throw new Error(`${o.name}: a point got lost`);
      [n[0], n[1], n[2]] = q.n;
      m.w.set(q.mat.w);
      Object.assign(m, { ...q.mat, w: m.w });
      asked = null;
      if (--left === 0) stage = 'done';
    },
  };
}
/** The smallest box a shape fits in, found by a coarse sweep. */
function tight(s: Shape): [V3, V3] {
  const [x0, y0, z0, r] = s.b, n = 48, h = (2 * r) / n, lo: V3 = [9, 9, 9], hi: V3 = [-9, -9, -9];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) for (let k = 0; k <= n; k++) {
    const p: V3 = [x0 - r + i * h, y0 - r + j * h, z0 - r + k * h];
    if (s.d(...p) < h * 0.9) for (let c = 0; c < 3; c++) { lo[c] = min(lo[c], p[c] - h); hi[c] = max(hi[c], p[c] + h); }
  }
  return [lo, hi];
}
/** How much a surface bulges out at a point: above 0 on edges, below 0 in creases. */
const bulge = (s: Shape, [x, y, z]: V3, q: number): number =>
  (s.d(x + q, y, z) + s.d(x - q, y, z) + s.d(x, y + q, z) + s.d(x, y - q, z) + s.d(x, y, z + q) + s.d(x, y, z - q)) / q;

/** Splits every edge that is longer than allowed, and puts the new points on the surface. */
function finer(idx: Uint32Array, pos: Float32Array, most: (at: V3) => number, s: Shape): [Uint32Array, Float32Array] {
  let tris = [...idx];
  const at: number[] = [...pos], place = (i: number): V3 => [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]];
  for (let pass = 0; pass < 5; pass++) {
    const half = new Map<string, number>(), cutEdge = (a: number, b: number): number => {
      const key = a < b ? `${a}|${b}` : `${b}|${a}`, had = half.get(key);
      if (had !== undefined) return had;
      const p = place(a), q = place(b), m = blend3(p, q, 0.5);
      let id = -1;
      if (hypot(...less(p, q)) > most(m)) {
        const e = 0.002, d = s.d(...m),
          g = unit(
            [
              s.d(m[0] + e, m[1], m[2]) - s.d(m[0] - e, m[1], m[2]), s.d(m[0], m[1] + e, m[2]) - s.d(m[0], m[1] - e, m[2]),
              s.d(m[0], m[1], m[2] + e) - s.d(m[0], m[1], m[2] - e),
            ]
          );
        id = at.length / 3;
        at.push(...plus(m, g, -clamp(d, -0.01, 0.01)));
      }
      half.set(key, id);
      return id;
    };
    const next: number[] = [];
    for (let t = 0; t < tris.length; t += 3) {
      const c = [tris[t], tris[t + 1], tris[t + 2]], h = [cutEdge(c[0], c[1]), cutEdge(c[1], c[2]), cutEdge(c[2], c[0])],
        cuts = h.filter(v => v >= 0).length;
      if (!cuts) { next.push(...c); continue; }
      if (cuts === 3) { next.push(c[0], h[0], h[2], h[0], c[1], h[1], h[2], h[1], c[2], h[0], h[1], h[2]); continue; }
      // turn it until the first edge is cut and, with two cuts, the last one is not
      let k = 0;
      while (h[k] < 0 || (cuts === 2 && h[(k + 2) % 3] >= 0)) k++;
      const [a, b, d] = [c[k], c[(k + 1) % 3], c[(k + 2) % 3]], m = h[k], q = h[(k + 1) % 3];
      if (cuts === 1) next.push(a, m, d, m, b, d);
      else next.push(a, m, d, m, b, q, m, q, d);
    }
    if (next.length === tris.length) break;
    tris = next;
  }
  return [Uint32Array.from(tris), Float32Array.from(at)];
}
/** Simplifies the sculpted part, splits its hard edges and dresses its points. */
function sculpted(
  list: Point[], tris: number[], o: Grown, idx: Uint32Array, pos: Float32Array,
  inBall: (x: number, y: number, z: number) => number, fewer: (idx: Uint32Array, want: number) => Uint32Array,
): void {
  const body = o.body!, e = (o.res ?? 0.007) * 0.35, want = (o.tris ?? 600) * 3,
    place = (i: number): V3 => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  let own: Uint32Array = idx.filter((_, k) => { const i = idx[k - (k % 3)]; return inBall(...place(i)) > e * 4; });
  if (own.length > want) own = fewer(own, want);
  if (o.fine) [own, pos] = finer(own, pos, o.fine, body);
  const slope = ([x, y, z]: V3): V3 => unit(
    [body.d(x + e, y, z) - body.d(x - e, y, z), body.d(x, y + e, z) - body.d(x, y - e, z), body.d(x, y, z + e) - body.d(x, y, z - e)]
  );
  // which triangles meet in a point, and whether they carry light: that never fades across an edge
  const n = own.length / 3, flat: V3[] = [], kind: number[] = [], at = new Map<number, number[]>(), mat = newMat(),
    c = cos(((o.crease ?? 180) * PI) / 180);
  for (let t = 0; t < n; t++) {
    const p = [0, 1, 2].map(k => place(own[t * 3 + k]));
    flat.push(cross(less(p[1], p[0]), less(p[2], p[0])));
    body.m((p[0][0] + p[1][0] + p[2][0]) / 3, (p[0][1] + p[1][1] + p[2][1]) / 3, (p[0][2] + p[1][2] + p[2][2]) / 3, mat);
    kind.push((mat.lamp > 0.5 ? 1 : 0) + (mat.glow > 0.35 ? 2 : 0) + mat.slot * 4);
    for (let k = 0; k < 3; k++) at.set(own[t * 3 + k], [...(at.get(own[t * 3 + k]) ?? []), t]);
  }
  const corner = new Map<string, number>();
  for (const [i, around] of at) {
    const p = place(i), groups: { n: V3; kind: number; of: number[] }[] = [];
    for (const t of [...around].sort((a, b) => hypot(...flat[b]) - hypot(...flat[a]))) {
      const g = groups.find(q => q.kind === kind[t] && (!o.crease || dot(unit(q.n), unit(flat[t])) > c));
      if (g) { g.n = plus(g.n, flat[t]); g.of.push(t); } else groups.push({ n: flat[t], kind: kind[t], of: [t] });
    }
    const hard = new Set(groups.map(g => g.n.map(v => v.toFixed(9)).join())).size > 1 && !!o.crease;
    for (const g of groups) {
      const m = newMat(), normal = hard ? unit(g.n) : slope(p);
      body.m(...p, m);
      m.lamp = g.kind & 1; m.slot = g.kind >> 2;
      m.glow = g.kind & 2 ? max(m.glow, 0.36) : min(m.glow, 0.35);
      for (const t of g.of) corner.set(`${t}|${i}`, list.length);
      list.push({ at: p, n: normal, mat: m, open: 1 });
    }
  }
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) tris.push(corner.get(`${t}|${own[t * 3 + k]}`)!);
}
// ---- the ground of a planet ------------------------------------------------------------------------------
/** The inner radius of a hexagon, and how far a point is from its middle in those terms. */
export const APOTHEM = 0.87 * 0.8660254;
export const hexed = (x: number, z: number): number => max(abs(x), abs(x) * 0.5 + abs(z) * 0.8660254);
/** What one hexagon of wild land is like. Its middle stays low and open, because gates, buildings and people stand there. */
export interface Land {
  name: string;
  seed: number;
  /** Outcrops: where, how large, which way the layers dip, and how far they stand out of the ground. */
  rocks: [x: number, z: number, size: number, turn: number, dip: number, out: number][];
  /** Trails that something large has worn, as lines over the ground. */
  trails: [number, number][][];
  /** Roots that lie on the ground: from where, which way, how long. */
  roots: [x: number, z: number, compass: number, long: number][];
  /** Colours: moss from damp to dry, moss that has died, earth from dark to light, stone, roots. */
  moss: Colors;
  dead: string;
  soil: Colors;
  stone: Colors;
  wood: Colors;
  /** How much of it is covered: 0 is bare, 1 is the usual. */
  cover?: number;
  /** Everything small that grows on it. */
  grows: (g: Garden) => void;
}
/** The ground, for whoever plants something on it. */
export interface Garden {
  m: Mesh;
  r: Dice;
  /** A point on the ground, or a little above it, and the way the ground looks there. */
  on: (x: number, z: number, up?: number) => V3;
  tilt: (x: number, z: number) => V3;
  /** How much moss there is, how dry it is (0 to 1), what colour, and how far the nearest trail is. */
  moss: (x: number, z: number) => number;
  dry: (x: number, z: number) => number;
  hue: (x: number, z: number) => V3;
  trail: (x: number, z: number) => number;
  /**
   * Finds places for n things that want `room` each. `likes` says how much one would like to be somewhere, 0 to 1; d is how far that is
   * from the middle.
   */
  sow: (n: number, room: number, likes: (x: number, z: number, d: number) => number, put: (x: number, z: number, i: number) => void) => void;
}
/** How fine the ground of a tile is: finest round the middle, where people stand and the camera looks. Its sides need no points at all. */
export const near = ([x, y, z]: V3): number => (y < -0.05 ? 9 : mix(0.044, 0.1, ease(0.34, 0.66, hypot(x, z))));
/** Hands out places on a hexagon, each at most once. */
export const sower = (r: Dice, free: (x: number, z: number, room: number) => boolean = () => true): Garden['sow'] => {
  const taken: [number, number, number][] = [];
  return (n, room, likes, put) => {
    for (let i = 0, tries = 0; i < n && tries < n * 40; tries++) {
      const x = some(r, -1, 1) * APOTHEM, z = some(r, -1, 1) * 0.87;
      if (
        hexed(x, z) > APOTHEM - 0.03 || r() > likes(x, z, hypot(x, z)) || !free(x, z, room * 0.5) || taken.some(
          ([a, b, q]) => hypot(a - x, b - z) < q + room
        )
      ) continue;
      taken.push([x, z, room]);
      put(x, z, i++);
    }
  };
};
/** One slab that has cracked into pieces, each a little lower or higher than the next. */
export function cracked(at: V3, size: V3, turn: number, dip: number, seed: number): Plane[][] {
  const r = rand(seed * 11 + 3);
  let parts: Plane[][] = [rough({ size, sides: 8, seed, block: true, bite: [0.82, 1] })];
  const cuts = [[some(r, -20, 20), some(r, -0.15, 0.15)], [some(r, 60, 110), some(r, -0.3, 0.3)], [some(r, 20, 60), some(r, -0.6, 0.6)]];
  for (const [angle, off] of cuts) {
    const n = toward(angle);
    parts = parts.flatMap(p => (r() < 0.8 ? broken(p, [n[0], some(r, -0.12, 0.12), n[2]], off * size[0], 0.0055) : [p]));
  }
  return parts.map(
    p => moved(
      turned(turned(turned(p, unit([r() - 0.5, 0, r() - 0.5]), some(r, -4, 4)), [1, 0, 0], dip), UP, turn), plus(at, UP, some(r, -0.007, 0.004))
    )
  );
}
export function landOf(o: Land): Model {
  const { seed, cover = 1 } = o, r = rand(seed * 101 + 7), stones = new Mesh(), m = new Mesh();
  const trail = (x: number, z: number): number => {
    let d = 9;
    for (const line of o.trails) for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1], ex = line[i][0] - ax, ez = line[i][1] - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez));
      d = min(d, hypot(x - ax - ex * t, z - az - ez * t));
    }
    return d + 0.02 * noise(x * 9, seed, z * 9);
  };
  /** Slow hills, cut into steps with a ragged edge. The middle is almost flat. */
  const land = (x: number, z: number): number => {
    const far = ease(0.24, 0.62, hypot(x, z)), hill = 0.018 + (0.055 + 0.085 * fbm(x * 1.5 + seed * 5, 1, z * 1.5, 2)) * far, step = 0.03,
      k = hill / step + 0.22 * noise(x * 5 + seed, 7, z * 5) * far, f = k - floor(k);
    const stepped = (floor(k) + ease(0.36, 0.64, f)) * step, worn = ease(0.075, 0.02, trail(x, z)) * 0.007;
    return mix(hill, stepped, 0.82 * far) + 0.0045 * noise(x * 13, seed, z * 13) + 0.0022 * noise(x * 31, seed, z * 31) - worn;
  };
  const tilt = (x: number, z: number): V3 => unit([land(x - 0.012, z) - land(x + 0.012, z), 0.024, land(x, z - 0.012) - land(x, z + 0.012)]),
    on = (x: number, z: number, up = 0): V3 => [x, land(x, z) + up, z];

  // the ground itself, with roots that lie half in it
  const ground = field(
    (x, y, z) => max(
      (y - land(x, z)) * 0.74, hexed(x, z) - APOTHEM + 0.012 + 0.03 * noise(x * 5, y * 6 + seed, z * 5) + 0.012 * noise(x * 14, y * 14, z * 14)
    ), [0, 0, 0, 1]
  );
  const roots = o.roots.map(([x, z, compass, long], i): Shape => {
    const n = 7, pts: V3[] = [], q = rand(seed * 7 + i);
    let a = compass, p: [number, number] = [x, z];
    for (let k = 0; k <= n; k++) {
      pts.push(on(p[0], p[1], mix(0.006, -0.008, k / n) + (k % 2 ? 0.003 : -0.004)));
      a += some(q, -28, 28);
      const d = toward(a);
      p = [p[0] + (d[0] * long) / n, p[1] + (d[2] * long) / n];
    }
    return union(...pts.slice(1).map((e, k) => limb(pts[k], e, mix(0.021, 0.007, k / n), mix(0.021, 0.007, (k + 1) / n))));
  });
  const wood = roots.length ? union(...roots) : null, body = wood ? union(ground, wood) : ground;

  // what covers it: no moss on trails, on steep edges and round the gate
  const mossAt = (x: number, z: number, up = tilt(x, z)[1]): number => {
    const open = ease(0.13, 0.33, hypot(x, z) + 0.09 * noise(x * 7, seed + 2, z * 7)),
      patch = 0.95 * cover + 1.6 * fbm(x * 3.1 + seed * 3, 4, z * 3.1, 3);
    return clamp(patch) * ease(0.72, 0.9, up) * ease(0.02, 0.075, trail(x, z)) * mix(0.3, 1, open);
  };
  const dry = (x: number, z: number): number => clamp(0.42 + 1.2 * fbm(x * 1.9 - seed, 9, z * 1.9, 3)),
    deadAt = (x: number, z: number): number => clamp(fbm(x * 2.7 + seed, 14, z * 2.7, 3) * 3.4 - 0.75);
  const hue = (x: number, z: number): V3 => shift(
    blend3(ramp(o.moss, dry(x, z)), tone(o.dead), deadAt(x, z) * 0.8), noise(x * 19, 2, z * 19) * 0.16
  );
  const lay = (k: Mat, parts: [name: Surface, part: number][], rgb: V3): void => {
    k.w.fill(0);
    for (const [name, part] of parts) k.w[SURFACES.indexOf(name)] = part;
    [k.r, k.g, k.b] = rgb;
  };
  const finish: NonNullable<Model['finish']> = ([x, y, z], n, k, open) => {
    if (wood && wood.d(x, y, z) < 0.0025) { // bark, darker where it goes into the ground
      const g = clamp(0.4 * mossAt(x, z, 1) + noise(x * 17, y * 17, z * 17) * 0.5);
      return lay(k, [['soil', 1 - g], ['moss', g]], blend3(ramp(o.wood, clamp((y - land(x, z)) * 60)), hue(x, z), g * 0.6));
    }
    if (y < land(x, z) - 0.02) return lay(k, [['rock', 1]], shift(tone(o.stone[0]), -0.25 + 0.2 * noise(x * 6, y * 20, z * 6)));
    const steep = ease(0.84, 0.6, n[1]), t = mossAt(x, z, n[1]),
      earth = shift(ramp(o.soil, clamp(0.5 + fbm(x * 4, seed, z * 4, 3) - steep * 0.6)), (open - 0.8) * 0.5),
      stony = clamp(steep * 1.2 * (0.6 + noise(x * 8, y * 8, z * 8)) - 0.2);
    lay(
      k, [['moss', t], ['soil', (1 - t) * (1 - stony)], ['rock', (1 - t) * stony]], blend3(blend3(earth, tone(o.stone[1]), stony), hue(x, z), t)
    );
  };

  // stone
  const rockAt: [number, number, number][] = [], look = (at: V3, n: V3, edge: boolean): Paint => {
    const [x, y, z] = at,
      rgb = shift(
        ramp(o.stone, 0.5 + 0.5 * noise(x * 7 + seed, y * 7, z * 7)),
        noise(n[0] * 3 + seed, n[1] * 3, n[2] * 3) * 0.1 + n[1] * 0.1 + (edge ? 0.22 : 0) - ease(0.02, 0, y - land(x, z)) * 0.18
      );
    const t = clamp(ease(0.6, 0.9, n[1]) * (0.35 + noise(x * 11, seed, z * 11) * 1.3)) * (edge ? 0.3 : 1);
    return t < 0.02 ? { on: 'rock', rgb } : { on: 'rock', rgb: blend3(rgb, hue(x, z), t), also: ['moss', t] };
  };
  o.rocks.forEach(([x, z, size, turn, dip, out], i) => {
    rockAt.push([x, z, size]);
    for (
      const p of cracked(on(x, z, out - size * 0.42), [size, size * 0.42, size * some(r, 0.6, 0.9)], turn, dip, seed * 20 + i)
    ) stone(stones, p, 0.0035, look);
  });

  // everything small, each where it belongs
  const clearOf = (x: number, z: number, room: number): boolean => rockAt.every(([a, b, s]) => hypot(x - a, z - b) > s * 0.8 + room),
    sow = sower(r, clearOf);
  // stones that rolled off, and gravel that lies in drifts where the ground is bare
  const pale = (k: number, dusty: number) => (n: V3): Paint => ({
      on: 'rock', rgb: shift(ramp(o.stone, k), 0.08 + dusty + n[1] * 0.1), open: 0.72,
    }), leant = (x: number, z: number, by: number): V3 => unit(plus(tilt(x, z), [some(r, -by, by), 0, some(r, -by, by)]));
  sow(22, 0.014, (x, z, d) => (1 - mossAt(x, z)) * ease(0.12, 0.3, d), (x, z, i) => {
    const s = some(r, 0.008, 0.016);
    chip(
      m, on(x, z), [s * 1.2, s * some(r, 0.3, 0.5), s * some(r, 0.7, 1.05)], leant(x, z, 0.4), pale(r(), some(r, -0.1, 0.1)), seed * 90 + i, 5
    );
  });
  sow(105, 0.0035, (x, z) => (1 - mossAt(x, z)) ** 2 * ease(-0.1, 0.35, noise(x * 6 + 3, seed, z * 6)) + 0.015, (x, z, i) => {
    const s = some(r, 0.0024, 0.0062);
    chip(m, on(x, z), [s * 1.2, s * 0.36, s * 0.95], leant(x, z, 0.3), pale(r(), some(r, -0.2, 0.12)), seed * 200 + i);
  });
  // moss grows in cushions, one against the other
  const cushion = (x: number, z: number, s: number): void => {
    const up = tilt(x, z), c = hue(x, z), light = some(r, -0.12, 0.14), sides = 7, side = unit(cross(up, [0, 0, 1])), other = cross(side, up),
      off = r() * TAU;
    const ring = (k: number, high: number, rise: number, tint: number): number[] => list(sides, i => {
      const a = off + (i / sides) * TAU, w = s * k * (1 + 0.16 * sin(i * 2.4 + off)),
        out = plus([side[0] * cos(a), side[1] * cos(a), side[2] * cos(a)], other, sin(a));
      return m.point(plus(plus(on(x, z), out, w), up, s * high), unit(plus(out, up, rise)), {
        on: 'moss', rgb: shift(c, light + tint), open: 0.55,
      });
    });
    const low = ring(1, -0.12, 0.5, -0.12), mid = ring(0.74, 0.3, 1.1, 0.03),
      top = m.point(plus(on(x, z), up, s * 0.47), up, { on: 'moss', rgb: shift(c, light + 0.14) });
    for (let i = 0; i < sides; i++) { const q = (i + 1) % sides; m.face(low[q], low[i], mid[i], mid[q]); m.face(mid[q], mid[i], top); }
  };
  sow(21, 0.012, (x, z, d) => mossAt(x, z) ** 2 * ease(0.16, 0.36, d) * ease(-0.2, 0.25, noise(x * 4 + 7, seed, z * 4)), (x, z) => {
    const s = mix(0.014, 0.027, ease(0.2, 0.6, hypot(x, z))) * some(r, 0.75, 1.25), a = r() * 360;
    cushion(x, z, s);
    for (const [turn, far, k] of [[0, 1.25, 0.72], [115, 1.1, 0.55]]) {
      const p = plus([x, 0, z], toward(a + turn), s * far);
      if (hexed(p[0], p[2]) < APOTHEM - 0.04) cushion(p[0], p[2], s * k);
    }
  });
  o.grows({ m, r, on, tilt, moss: mossAt, dry, hue, trail, sow });
  return grown({
    name: `${o.name}_${seed}`, body, bounds: [[-0.9, -0.26, -0.9], [0.9, 0.24, 0.9]], res: 0.0125, tris: 2300, fine: near,
    mesh: stones.join(m.lean()), reach: 0.07, finish, wear: 0.5, walk: true,
  });
}

