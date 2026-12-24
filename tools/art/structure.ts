// Structure kit: everything that somebody built. Walls, windows, doors, stairs, masts, pipes and hulls, made of flat faces.
//
// The sculpting kit melts things together, which is right for clay, cloth and rock. A wall wants the opposite: flat faces, straight
// lines, and a narrow worn edge that catches the light. So a building is drawn here face by face, every face of one material, and
// handed to the mesher by `grown` from nature.ts, together with whatever was sculpted for the same model.
//
//   structure('home_thing', k => { k.block(0.2, 0.1, 0.1, WHITE); k.at(0, 0.05, 0.05).window(0.03, 0.02, FRAME, WARM); }, { dust: '#a5825c' })
//
// `k` is a place to stand: `k.at(x, y, z, heading, pitch, roll)` is another one, and everything is drawn from where you stand. +y is up and
// +z is the front. Things that stand on something begin at y = 0; things that hang on a wall lie in the plane z = 0 and look along +z.
import type { Model } from './mesher.ts';
import { grown, Mesh, type Paint } from './nature.ts';
import { noise, rgb, type Shape, type V3 } from './sdf.ts';
import type { Surface } from './surfaces.ts';

export type V2 = [number, number];
const { abs, atan2, cos, floor, hypot, max, min, PI, round, sin } = Math;
const TAU = PI * 2;

// ---- small sums ------------------------------------------------------------------------------------------
export const clamp = (v: number, lo = 0, hi = 1): number => (v < lo ? lo : v > hi ? hi : v);
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** 0 up to a, 1 from b, smooth in between. */
export const ease = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const list = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
/** a + b times k. */
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: V3): V3 => {
  const l = hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const between = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
/** Always the same number, 0 to 1, for the same whole numbers. */
export const dice = (i: number, j = 0, k = 0): number => {
  const v = sin(i * 127.1 + j * 311.7 + k * 74.7 + 1.3) * 43758.5453;
  return v - floor(v);
};
/** A smooth line through points, so many steps from each one to the next. */
export function curve(p: V3[], steps = 4): V3[] {
  const out: V3[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[max(0, i - 1)],
      b = p[i],
      c = p[i + 1],
      d = p[min(p.length - 1, i + 2)];
    for (let s = 0; s < steps; s++) {
      const t = s / steps,
        f = (k: 0 | 1 | 2): number =>
          b[k] + 0.5 * t * (c[k] - a[k] + t * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + t * (3 * (b[k] - c[k]) + d[k] - a[k])));
      out.push([f(0), f(1), f(2)]);
    }
  }
  return [...out, p[p.length - 1]];
}
/** Points along a rope that hangs from a to b. Below 0 it bows upwards. */
export const slack = (a: V3, b: V3, drop: number, n = 6): V3[] =>
  list(n + 1, i => add(between(a, b, i / n), [0, 1, 0], -drop * 4 * (i / n) * (1 - i / n)));
/** A point on a circle seen from above: so many degrees round from +z towards +x. */
export const around = (deg: number, r: number, y = 0): V3 => [sin((deg * PI) / 180) * r, y, cos((deg * PI) / 180) * r];

// ---- outlines, flat, anticlockwise -----------------------------------------------------------------------
export const rect = (w: number, h: number): V2[] => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
/** Something with n equal sides. `from` turns it, in degrees. */
export const ngon = (n: number, r: number, from = 0): V2[] =>
  list(n, i => {
    const a = (from * PI) / 180 + (i * TAU) / n;
    return [cos(a) * r, sin(a) * r];
  });
/** A door with a round top: half width w, height h from the foot. */
export const arch = (w: number, h: number, n = 6): V2[] => [
  [-w, 0],
  [w, 0],
  ...list(n + 1, (i): V2 => [w * cos((i * PI) / n), h - w + w * sin((i * PI) / n)]),
];
const areaOf = (p: V2[]): number =>
  p.reduce((s, [x, y], i) => {
    const [a, b] = p[(i + 1) % p.length];
    return s + x * b - a * y;
  }, 0) / 2;
const turnedLeft = (p: V2[]): V2[] => (areaOf(p) < 0 ? [...p].reverse() : p);
/** The same outline, this much smaller on every side. */
export function inset(p: V2[], d: number): V2[] {
  return p.map(([x, y], i) => {
    const [a, b] = p[(i + p.length - 1) % p.length],
      [c, e] = p[(i + 1) % p.length];
    const l = hypot(x - a, y - b) || 1,
      m = hypot(c - x, e - y) || 1;
    const n: V2 = [-(y - b) / l, (x - a) / l],
      o: V2 = [-(e - y) / m, (c - x) / m],
      k = d / max(0.3, 1 + n[0] * o[0] + n[1] * o[1]);
    return [x + (n[0] + o[0]) * k, y + (n[1] + o[1]) * k];
  });
}
/** Knock the corners off. */
export function chamfer(p: V2[], c: number): V2[] {
  if (c <= 0) return p;
  return p.flatMap(([x, y], i): V2[] => {
    const [a, b] = p[(i + p.length - 1) % p.length],
      [d, e] = p[(i + 1) % p.length],
      l = hypot(a - x, b - y),
      m = hypot(d - x, e - y);
    const straight = ((x - a) * (d - x) + (y - b) * (e - y)) / (l * m);
    if (straight > 0.94) return [[x, y]];
    const k = min(c, l * 0.45) / l,
      q = min(c, m * 0.45) / m;
    return [[x + (a - x) * k, y + (b - y) * k], [x + (d - x) * q, y + (e - y) * q]];
  });
}
/** Cuts a flat outline into triangles, dents and all. Gives numbers of points. */
function triangles(p: V2[]): number[] {
  const left = p.map((_, i) => i),
    out: number[] = [];
  const side = (a: V2, b: V2, c: V2): number => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let guard = 0; left.length > 3 && guard < 4000; guard++) {
    let best = -1,
      wide = -1;
    for (let k = 0; k < left.length; k++) {
      const n = left.length,
        a = p[left[(k + n - 1) % n]],
        b = p[left[k]],
        c = p[left[(k + 1) % n]],
        s = side(a, b, c);
      if (s <= 1e-12) continue;
      const inside = left.some(i => {
        const q = p[i];
        return q !== a && q !== b && q !== c && side(a, b, q) > 0 && side(b, c, q) > 0 && side(c, a, q) > 0;
      });
      const even = s / (hypot(a[0] - c[0], a[1] - c[1]) ** 2 + 1e-9); // prefer blunt triangles to slivers
      if (!inside && even > wide) {
        wide = even;
        best = k;
      }
    }
    if (best < 0) best = 0;
    const n = left.length;
    out.push(left[(best + n - 1) % n], left[best], left[(best + 1) % n]);
    left.splice(best, 1);
  }
  return [...out, ...left];
}

// ---- what things are made of -----------------------------------------------------------------------------
export interface Stuff {
  on: Surface;
  rgb: V3;
  /** A second surface mixed in, and how much of it. */ also?: [Surface, number];
  /** Light that is always on, light that comes on at dusk. */ glow?: number;
  lamp?: number;
  /** What shows where an edge is worn, and how much of it, 0 to 1. */ bare?: V3;
  worn?: number;
  /** How much dust and dirt it holds, 0 to 1. */ dirty?: number;
  /** How far one piece may differ from the next, lighter or darker. */ vary?: number;
  /** Moves in the wind, 0 to 1. */ sway?: number;
}
type Look = Omit<Stuff, 'on' | 'rgb' | 'bare'> & { bare?: string };
const METAL = '#aeb8bd';
export const stuff = (on: Surface, color: string, o: Look = {}): Stuff => ({
  worn: 0.5,
  dirty: 0.6,
  vary: 0.05,
  ...o,
  on,
  rgb: rgb(color),
  bare: rgb(o.bare ?? METAL),
});
/** A light that is always on. */
export const glowing = (color: string, glow = 0.6): Stuff => stuff('plaster', color, { glow, worn: 0, dirty: 0, vary: 0 });
/** A light that comes on at dusk. */
export const lamplight = (color = '#ffb566'): Stuff => stuff('plaster', color, { lamp: 1, worn: 0, dirty: 0, vary: 0 });
/** Painted or weathered metal. Half of it is paint, or every flat side would throw the sun back like a lamp. */
export const steel = (color: string, o: Look = {}): Stuff => stuff('hull', color, { also: ['plaster', 0.5], worn: 0.6, ...o });
export const bronze = (color: string, o: Look = {}): Stuff =>
  stuff('bronze', color, { also: ['plaster', 0.45], worn: 0.8, dirty: 0.25, ...o });
/** Something painted, with bare metal under the paint. */
export const paintwork = (color: string, o: Look = {}): Stuff => stuff('plaster', color, { worn: 0.5, bare: '#7c868b', ...o });
/** The same thing in another state. */
export const like = (s: Stuff, o: Partial<Stuff>): Stuff => ({ ...s, ...o });

// ---- a place to stand ------------------------------------------------------------------------------------
/** Do the sides of this tube look towards its middle? */
function insideOut(rings: V3[][]): boolean {
  let sum = 0;
  for (let k = 0; k < rings.length - 1; k++) {
    const both = [...rings[k], ...rings[k + 1]],
      mid = both.reduce((a, p) => add(a, p, 1 / both.length), [0, 0, 0] as V3);
    rings[k].forEach((a, j) => {
      const q = (j + 1) % rings[k].length,
        d = rings[k + 1][q];
      sum +=
        dot(cross(sub(rings[k][q], a), sub(d, a)), sub(a, mid)) + dot(cross(sub(d, a), sub(rings[k + 1][j], a)), sub(a, mid));
    });
  }
  return sum < 0;
}
interface Frame {
  o: V3;
  x: V3;
  y: V3;
  z: V3;
  /** Below 0 for a mirror image. */ hand: number;
}
interface Face {
  at: V3[];
  of: Stuff;
  /** A worn edge, 1, or a plain face, 0. */ edge: number;
  shade: number;
  body: number;
  crease: number;
  /** What it turns into, and how much of that in every corner. */ into?: Stuff;
  part?: number[];
}
interface Store {
  faces: Face[];
  bodies: number;
  loose: Mesh[];
}

export interface Loft {
  /** The line of each ring is open: a sheet, not a tube. */ open?: boolean;
  /** Close the first and the last ring with a flat face. */ start?: boolean;
  end?: boolean;
  /** Edges flatter than so many degrees are smooth. */ crease?: number;
  /** Which bands and which strips are worn edges. */ worn?: (band: number, strip: number) => boolean;
  /** Can be seen from both sides. */ thin?: boolean;
  /** Never mind which way round the rings go: turn the skin outwards. For closed shapes. */ out?: boolean;
  /** Another look that it runs over into, and how much of it at a point of a ring, 0 to 1. */ into?: Stuff;
  part?: (ring: number, point: number) => number;
}
export interface Solid {
  /** Width of the worn edge along the top, and up the corners. */ bevel?: number;
  corner?: number;
  /** Size of the top as a share of the foot, and how far it has moved. */ taper?: number | V2;
  shift?: V2;
  /** How far every wall leans in on its way up. */ batter?: number;
  /** Leave the top out, or close the bottom. */ open?: boolean;
  bottom?: boolean;
  crease?: number;
  /** A different material for the top. */ top?: Stuff;
}

export class Kit {
  private readonly f: Frame;
  readonly store: Store;
  constructor(f?: Frame, store?: Store) {
    this.f = f ?? { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], hand: 1 };
    this.store = store ?? { faces: [], bodies: 0, loose: [] };
  }
  /** Somewhere else. Heading turns the front from +z towards +x, pitch leans the top forwards, roll tips it to the left. All in degrees. */
  at(x: number, y: number, z: number, heading = 0, pitch = 0, roll = 0, size = 1): Kit {
    const [h, p, r] = [heading, pitch, roll].map(v => (v * PI) / 180),
      [ch, sh, cp, sp, cr, sr] = [cos(h), sin(h), cos(p), sin(p), cos(r), sin(r)];
    const { f } = this,
      way = (a: number, b: number, c: number): V3 => {
        const [x1, y1] = [a * cr - b * sr, a * sr + b * cr],
          [y2, z2] = [y1 * cp - c * sp, y1 * sp + c * cp];
        const [x3, z3] = [x1 * ch + z2 * sh, z2 * ch - x1 * sh];
        return add(add([f.x[0] * x3, f.x[1] * x3, f.x[2] * x3], f.y, y2), f.z, z3);
      };
    return new Kit({ o: this.where([x, y, z]), x: way(size, 0, 0), y: way(0, size, 0), z: way(0, 0, size), hand: f.hand }, this.store);
  }
  /** On a circle: so many degrees round from the front, this far out, looking outwards. */
  ring(deg: number, r: number, y = 0): Kit {
    const [x, , z] = around(deg, r);
    return this.at(x, y, z, deg);
  }
  /** The outside of a wall on the line from a to b (x, z): at its foot, in the middle, looking away from here. Its top leans in by `batter`. */
  wall(a: V2, b: V2, h = 1, batter = 0): Kit {
    const m: V2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
      l = hypot(b[0] - a[0], b[1] - a[1]) || 1,
      n: V2 = [(b[1] - a[1]) / l, (a[0] - b[0]) / l];
    const s = n[0] * m[0] + n[1] * m[1] < 0 ? -1 : 1;
    return this.at(m[0], 0, m[1], (atan2(n[0] * s, n[1] * s) * 180) / PI, (-atan2(batter, h) * 180) / PI);
  }
  /** Standing at a point, with +y along the line to another point. */
  along(a: V3, b: V3): Kit {
    const { f } = this,
      y = unit(sub(b, a)),
      side = cross(y, abs(y[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]),
      x = unit(side),
      z = cross(x, y);
    const way = (v: V3): V3 => add(add([f.x[0] * v[0], f.x[1] * v[0], f.x[2] * v[0]], f.y, v[1]), f.z, v[2]);
    return new Kit({ o: this.where(a), x: way(x), y: way(y), z: way(z), hand: f.hand }, this.store);
  }
  /** Everything drawn from here appears on the other side. */
  mirror(): Kit {
    const { f } = this;
    return new Kit({ ...f, x: [-f.x[0], -f.x[1], -f.x[2]], hand: -f.hand }, this.store);
  }
  /** On both sides: draw the right half, get the left half as well. */
  both(draw: (k: Kit, side: 1 | -1) => void): void {
    draw(this, 1);
    draw(this.mirror(), -1);
  }
  /** A point of this place in the model's own space. */
  where(p: V3): V3 {
    const { f } = this;
    return add(add(add(f.o, f.x, p[0]), f.y, p[1]), f.z, p[2]);
  }

  // ---- faces ---------------------------------------------------------------------------------------------
  private body(): number {
    return ++this.store.bodies;
  }
  private put(at: V3[], of: Stuff, body: number, crease: number, edge = 0, shade = 1, into?: Stuff, part?: number[]): void {
    const p = at.map(v => this.where(v)),
      kept = p.map((_, i) => i).filter(i => hypot(...sub(p[i], p[(i + 1) % p.length])) > 1e-6);
    if (kept.length < 3) return;
    if (this.f.hand < 0) kept.reverse();
    this.store.faces.push({
      at: kept.map(i => p[i]),
      of,
      edge,
      shade,
      body,
      crease,
      into,
      part: into && part ? kept.map(i => part[i]) : undefined,
    });
  }
  /** One flat face without dents, seen from the side where its points run anticlockwise. */
  face(at: V3[], of: Stuff, thin = false): void {
    const b = this.body(),
      shade = 1 + (of.vary ?? 0) * (dice(b, 3) - 0.5) * 2;
    this.put(at, of, b, 0, 0, shade);
    if (thin) this.put([...at].reverse(), of, this.body(), 0, 0, shade);
  }
  /** Skin over a row of rings. Looking back from the last ring, the points of every ring run anticlockwise. */
  loft(rings: V3[][], of: Stuff | ((band: number, strip: number) => Stuff), o: Loft = {}): void {
    const b = this.body(),
      crease = o.crease ?? 40,
      pick = typeof of === 'function' ? of : (): Stuff => of,
      n = rings[0].length;
    const first = pick(0, 0),
      shade = 1 + (first.vary ?? 0) * (dice(b, 3) - 0.5) * 2,
      turned = !!o.out && insideOut(rings);
    const draw = (back: boolean): void => {
      const body = back !== turned ? this.body() : b,
        part = (r: number, j: number): number => clamp(o.part?.(r, j) ?? 0);
      const put = (p: V3[], s: Stuff, edge: number, m: number[]): void =>
        back
          ? this.put([...p].reverse(), s, body, crease, edge, shade, o.into, [...m].reverse())
          : this.put(p, s, body, crease, edge, shade, o.into, m);
      for (let k = 0; k < rings.length - 1; k++)
        for (let j = 0; j < (o.open ? n - 1 : n); j++) {
          const q = (j + 1) % n,
            a = rings[k][j],
            c = rings[k][q],
            d = rings[k + 1][q],
            e = rings[k + 1][j];
          const flat = abs(dot(unit(cross(sub(c, a), sub(d, a))), unit(cross(sub(d, a), sub(e, a))))) > 0.9999,
            s = pick(k, j),
            w = o.worn?.(k, j) ? 1 : 0;
          const [ma, mc, md, me] = [part(k, j), part(k, q), part(k + 1, q), part(k + 1, j)];
          if (flat || crease === 0)
            put([a, c, d, e], s, w, [ma, mc, md, me]); // a bent one is folded along its shorter side
          else if (hypot(...sub(a, d)) <= hypot(...sub(c, e))) {
            put([a, c, d], s, w, [ma, mc, md]);
            put([a, d, e], s, w, [ma, md, me]);
          } else {
            put([a, c, e], s, w, [ma, mc, me]);
            put([c, d, e], s, w, [mc, md, me]);
          }
        }
    };
    draw(turned);
    if (o.thin) draw(!turned);
    const last = rings[rings.length - 1],
      way = (r: V3[], back: boolean): V3[] => (back ? [...r].reverse() : r);
    if (o.start) this.lid(way(rings[0], !turned), pick(0, 0), b, crease, shade);
    if (o.end) this.lid(way(last, turned), pick(rings.length - 2, 0), b, crease, shade);
  }
  /** Closes a ring that lies in one plane, dents and all. */
  private lid(p: V3[], of: Stuff, body: number, crease: number, shade: number): void {
    let n: V3 = [0, 0, 0];
    for (let i = 1; i < p.length - 1; i++) n = add(n, cross(sub(p[i], p[0]), sub(p[i + 1], p[0])));
    n = unit(n);
    const u = unit(cross(abs(n[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], n)),
      v = cross(n, u),
      flat = p.map((q): V2 => [dot(q, u), dot(q, v)]),
      t = triangles(flat);
    for (let i = 0; i < t.length; i += 3) this.put([p[t[i]], p[t[i + 1]], p[t[i + 2]]], of, body, crease, 0, shade);
  }

  // ---- solids --------------------------------------------------------------------------------------------
  /** An outline seen from above (x, z), raised to a height, with worn edges. */
  prism(outline: V2[], h: number, of: Stuff, o: Solid = {}): void {
    const { bevel = 0.003, corner = bevel, shift = [0, 0] } = o,
      [tx, tz] = typeof o.taper === 'number' ? [o.taper, o.taper] : (o.taper ?? [1, 1]);
    const p = turnedLeft(outline.map(([x, z]): V2 => [x, -z])),
      plain = chamfer(p, corner),
      cornerOf = plain.length > p.length;
    const high = o.batter ? inset(plain, o.batter) : plain,
      narrow = inset(high, bevel);
    const at = (q: V2[], y: number): V3[] =>
      q.map(([x, z]) => [mix(x, x * tx, y / h) + shift[0] * (y / h), y, mix(-z, -z * tz, y / h) + shift[1] * (y / h)]);
    const isCorner = plain.map((a, i) => {
      // which of the upright strips are cut corners
      const b = plain[(i + 1) % plain.length];
      return cornerOf && hypot(a[0] - b[0], a[1] - b[1]) < corner * 1.45 && !p.some(([x, z]) => hypot(x - a[0], z - a[1]) < 1e-7);
    });
    const rings = bevel > 0 && !o.open ? [at(plain, 0), at(high, h - bevel), at(narrow, h)] : [at(plain, 0), at(high, h)],
      b = this.store.bodies + 1;
    this.loft(rings, of, { crease: o.crease ?? 50, start: o.bottom, end: !o.open && !o.top, worn: (k, j) => k === 1 || isCorner[j] });
    if (o.top && !o.open) this.lid(rings[rings.length - 1], o.top, b, o.crease ?? 50, 1);
  }
  /** A box that stands here: width, height, depth. */
  block(w: number, h: number, d: number, of: Stuff, o: Solid = {}): void {
    this.prism(rect(w, d), h, of, o);
  }
  /** An outline seen from the front (x, y), so thick, with its back against z = 0. */
  plate(outline: V2[], deep: number, of: Stuff, o: { bevel?: number; crease?: number; back?: boolean; front?: Stuff } = {}): void {
    const { bevel = min(0.002, deep * 0.5) } = o,
      p = turnedLeft(outline),
      at = (q: V2[], z: number): V3[] => q.map(([x, y]) => [x, y, z]);
    const rings = bevel > 0 ? [at(p, 0), at(p, deep - bevel), at(inset(p, bevel), deep)] : [at(p, 0), at(p, deep)],
      b = this.store.bodies + 1;
    if (deep - bevel < 1e-6) rings.splice(0, 1);
    this.loft(rings, of, { crease: o.crease ?? 50, start: o.back, end: !o.front, worn: k => bevel > 0 && k === rings.length - 2 });
    if (o.front) this.lid(rings[rings.length - 1], o.front, b, o.crease ?? 50, 1);
  }
  /** Something round that stands here, from its outline [how far from the middle, how high], bottom first. */
  round(
    profile: V2[],
    n: number,
    of: Stuff | ((band: number, strip: number) => Stuff),
    o: Loft & { from?: number; to?: number } = {},
  ): void {
    const { from = 0, to = 360 } = o,
      whole = to - from >= 360,
      steps = whole ? n : n + 1;
    const rings = profile.map(([r, y]) => list(steps, (j): V3 => around(from + ((to - from) * j) / n, r, y)));
    this.loft(rings, of, { crease: 35, ...o, open: !whole });
  }
  /** A round bar, pipe or cable through points, with so many sides. */
  tube(path: V3[], r: number | number[], n: number, of: Stuff, o: { caps?: boolean; crease?: number; turn?: number } = {}): void {
    const R = (i: number): number => (typeof r === 'number' ? r : r[min(i, r.length - 1)]),
      off = ((o.turn ?? 0) * PI) / 180;
    let way = unit(sub(path[1], path[0])),
      side = unit(cross(way, abs(way[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const rings = path.map((p, i) => {
      way = unit(sub(path[min(path.length - 1, i + 1)], path[max(0, i - 1)]));
      side = unit(add(side, way, -dot(side, way)));
      const other = cross(way, side);
      return list(n, (j): V3 => {
        const a = off + (j * TAU) / n;
        return add(add(p, side, cos(a) * R(i)), other, sin(a) * R(i));
      });
    });
    this.loft(rings, of, { crease: o.crease ?? (n > 4 ? 75 : 40), start: o.caps, end: o.caps });
  }
  /** A bar with square sides from a to b. */
  bar(a: V3, b: V3, w: number, h: number, of: Stuff, o: { bevel?: number } = {}): void {
    const l = hypot(...sub(b, a)),
      k = this.along(a, b);
    k.prism(rect(w, h), l, of, { bevel: 0, corner: o.bevel ?? 0, bottom: true });
  }
  /** A ball: n strips round it, m bands high. */
  ball(r: number, of: Stuff, n = 8, m = 5, flat = 1): void {
    this.round(list(m + 1, (i): V2 => [r * sin((i * PI) / m), -r * flat * cos((i * PI) / m)]), n, of, { crease: 80 });
  }
  /** The smallest light there is. */
  spark(r: number, of: Stuff): void {
    this.ball(r, of, 4, 2);
  }
  /** Ready-made mesh, stones for instance, in the model's own space. */
  mesh(m: Mesh): void {
    this.store.loose.push(m);
  }

  // ---- things on a wall ----------------------------------------------------------------------------------
  /** A flat patch just above the wall: a painted sign, a light, a seam. */
  patch(w: number, h: number, of: Stuff, lift = 0.0008): void {
    this.face(rect(w, h).map(([x, y]): V3 => [x, y, lift]), of);
  }
  /** A window: a sloping frame, and glass a little behind it. */
  window(w: number, h: number, frame: Stuff, glass: Stuff, o: { rim?: number; deep?: number; outline?: V2[] } = {}): void {
    const { rim = 0.004, deep = 0.004 } = o,
      p = o.outline ?? rect(w, h),
      wide = inset(p, -rim),
      at = (q: V2[], z: number): V3[] => q.map(([x, y]) => [x, y, z]);
    this.loft([at(wide, 0), at(inset(wide, rim * 0.35), deep), at(p, deep * 0.35)], frame, { crease: 20, worn: k => k === 0 });
    const b = this.body();
    this.lid(at(p, deep * 0.35), glass, b, 0, 1);
  }
  /** Bars across an opening, from one side to the other. */
  slats(w: number, h: number, n: number, of: Stuff, deep = 0.004): void {
    for (let i = 0; i < n; i++) {
      const y = mix(-h / 2, h / 2, (i + 0.5) / n),
        t = (h / n) * 0.62;
      this.face([[-w / 2, y - t / 2, deep], [w / 2, y - t / 2, deep], [w / 2, y + t / 2, 0.0006], [-w / 2, y + t / 2, 0.0006]], of);
      this.face([[-w / 2, y - t / 2, 0], [w / 2, y - t / 2, 0], [w / 2, y - t / 2, deep], [-w / 2, y - t / 2, deep]], of);
    }
  }

  // ---- ways to get about --------------------------------------------------------------------------------
  /** Stairs that come down towards the front: from this height at z = 0 to the ground at z = run. */
  stairs(w: number, h: number, run: number, n: number, of: Stuff, cheek: Stuff | null = of): void {
    const dz = run / n,
      dy = h / n;
    for (let i = 0; i < n; i++) {
      const y = h - i * dy,
        z = i * dz,
        b = this.body();
      this.put([[-w / 2, y, z], [-w / 2, y, z + dz], [w / 2, y, z + dz], [w / 2, y, z]], of, b, 0, 0, 1.06);
      this.put([[-w / 2, y - dy, z + dz], [w / 2, y - dy, z + dz], [w / 2, y, z + dz], [-w / 2, y, z + dz]], of, b, 0, 0, 0.8);
      if (!cheek)
        for (const s of [-1, 1]) {
          // closed at the sides
          const p: V3[] = [[(s * w) / 2, 0, z + dz], [(s * w) / 2, 0, z], [(s * w) / 2, y, z], [(s * w) / 2, y, z + dz]];
          this.put(s > 0 ? p : p.reverse(), of, b, 0, 0, 0.9);
        }
    }
    if (!cheek) return;
    const t = 0.006,
      up = 0.012;
    for (const s of [-1, 1]) {
      const p: V2[] = [[0, h - 0.02], [0, h + up * 0.6], [run + up * 0.4, up * 0.6], [run + up * 0.4, -0.012], [run - 0.02, -0.012]];
      this.at(s * (w / 2 + t / 2), 0, 0, -90)
        .at(0, 0, -t / 2)
        .plate(p.map(([z, y]): V2 => [z, y]), t, cheek, { bevel: 0, back: true });
    }
  }
  /** A railing along points on the floor: posts, a hand rail and one lower down. */
  rail(path: V3[], h: number, of: Stuff, o: { gap?: number; r?: number; low?: boolean; close?: boolean } = {}): void {
    const { gap = 0.05, r = 0.0026 } = o,
      p = o.close ? [...path, path[0]] : path,
      top = p.map((v): V3 => add(v, [0, h, 0]));
    this.tube(top, r, 4, of, { turn: 45 });
    if (o.low !== false)
      this.tube(p.map((v): V3 => add(v, [0, h * 0.52, 0])), r * 0.7, 3, of);
    for (let i = 0; i < p.length - 1; i++) {
      const n = max(1, round(hypot(...sub(p[i + 1], p[i])) / gap));
      for (let k = i ? 1 : 0; k <= n; k++) {
        if (o.close && i === p.length - 2 && k === n) continue;
        const v = between(p[i], p[i + 1], k / n);
        this.tube([v, add(v, [0, h, 0])], r, 3, of, { turn: 30 });
      }
    }
  }
  /** A ladder against a wall, from the ground up. */
  ladder(w: number, h: number, of: Stuff, gap = 0.021): void {
    for (const s of [-1, 1]) this.at((s * w) / 2, 0, 0.006).block(0.004, h, 0.005, of, { bevel: 0 });
    const n = floor(h / gap);
    for (let i = 0; i < n; i++)
      this.tube([[-w / 2, (i + 0.6) * gap, 0.007], [w / 2, (i + 0.6) * gap, 0.007]], 0.002, 3, of, { turn: 90 });
  }
  /** A cable that hangs from a to b. */
  cable(a: V3, b: V3, drop: number, r: number, of: Stuff, n = 5): void {
    this.tube(slack(a, b, drop, n), r, 3, of, { crease: 80 });
  }
}

// ---- finishing: the hand-painted part ---------------------------------------------------------------------
export interface Finish {
  /** Colour of the dust of this place, how much of it, and how high up it lies. */ dust?: string;
  much?: number;
  high?: number;
  /** A little light thrown back onto the front: the sun is always behind things here. */ bounce?: number;
  /** How far soft shadows reach, and how dark they get. */ reach?: number;
  dark?: number;
  /** Something sculpted that belongs to it. */ clay?: () => Shape;
  res?: number;
  tris?: number;
  bounds?: [V3, V3];
  crease?: number;
  wear?: number;
  look?: Model['finish'];
  /** Last word on the paint of any point: where, which way it looks, and what of. */ after?: (
    p: V3,
    n: V3,
    paint: Paint,
    of: Stuff,
    edge: number,
  ) => void;
  /** It does not stand on the ground. */ aloft?: boolean;
  /** More triangles than this is a mistake. */ most?: number;
}
const toward = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
function painted(p: V3, n: V3, f: Face, corner: number, o: Finish, dust: V3): Paint {
  const m = f.part?.[corner] ?? 0,
    { into } = f,
    plain = f.of,
    [x, y, z] = p;
  const of: Stuff =
    m && into
      ? {
          ...plain,
          rgb: toward(plain.rgb, into.rgb, m),
          glow: mix(plain.glow ?? 0, into.glow ?? 0, m),
          dirty: mix(plain.dirty ?? 0.6, into.dirty ?? 0.6, m),
        }
      : plain;
  const light = of.rgb[0] + of.rgb[1] + of.rgb[2] > 1.5;
  if (plain.glow || plain.lamp) return { on: of.on, rgb: of.rgb, glow: of.glow, lamp: of.lamp, sway: of.sway };
  const dirty = of.dirty ?? 0.6,
    cloud = 0.06 * noise(x * 7 + 2, y * 7, z * 7) + 0.045 * noise(x * 23, y * 23, z * 23);
  let c = of.rgb.map(v => clamp(v * f.shade * (1 + cloud))) as V3;
  if (f.edge) c = toward(c, of.bare!, (of.worn ?? 0) * (0.35 + 0.65 * ease(-0.35, 0.45, noise(x * 31 + 4, y * 31, z * 31))));
  // rain and dust run down walls, dust lies on ledges, and everything near the ground is dirty
  if (light) c = toward(c, dust, 0.24 * dirty * ease(0.05, 0.7, noise(x * 40, y * 4, z * 40)) * (1 - abs(n[1])));
  c = toward(c, dust, dirty * 0.22 * ease(0.6, 1, n[1]));
  const lie = 1 - ease(0.004, (o.high ?? 0.06) * (0.8 + 0.5 * noise(x * 14, 1, z * 14)), y);
  c = toward(c, dust, dirty * (o.much ?? 0.55) * lie);
  return { on: of.on, rgb: c, also: of.also, sway: of.sway, glow: (of.glow ?? 0) + (o.bounce ?? 0.045) * clamp(n[2] * 0.85 + 0.25) };
}
/** Turns what was drawn into points and triangles: one direction for every corner, shared where the surface is smooth. */
function meshOf(store: Store, o: Finish): Mesh {
  const m = new Mesh(),
    known = new Map<string, number>(),
    dust = rgb(o.dust ?? '#8f8577');
  const spot = (p: V3): string => p.map(v => round(v * 50000)).join();
  const flat = store.faces.map(f => {
    // its direction, as long as the face is large
    let n: V3 = [0, 0, 0];
    for (let i = 1; i < f.at.length - 1; i++) n = add(n, cross(sub(f.at[i], f.at[0]), sub(f.at[i + 1], f.at[0])));
    return n;
  });
  const meet = new Map<string, number[]>();
  store.faces.forEach((f, i) => {
    for (const p of f.at) {
      const k = `${f.body}|${spot(p)}`,
        l = meet.get(k);
      if (l) l.push(i);
      else meet.set(k, [i]);
    }
  });
  store.faces.forEach((f, i) => {
    const own = unit(flat[i]),
      limit = cos((f.crease * PI) / 180),
      ids = f.at.map((p, c) => {
        let n: V3 = f.crease ? [0, 0, 0] : own;
        if (f.crease) for (const j of meet.get(`${f.body}|${spot(p)}`)!) if (dot(own, unit(flat[j])) > limit) n = add(n, flat[j]);
        n = unit(n);
        const look = painted(p, n, f, c, o, dust);
        o.after?.(p, n, look, f.of, f.edge);
        // steps too small to see, but the packs that players download become a good deal smaller
        look.rgb = look.rgb.map(v => round(v * 64) / 64) as V3;
        if (look.glow && look.glow < 0.3) look.glow = round(look.glow * 60) / 60;
        const key = `${spot(p)}|${n.map(v => round(v * 100)).join()}|${look.on}|${look.rgb.map(v => round(v * 200)).join()}|${round((look.glow ?? 0) * 100)}|${look.lamp ?? 0}`;
        let id = known.get(key);
        if (id === undefined) known.set(key, (id = m.point(p, n, look)));
        return id;
      });
    if (ids.length === 4 && hypot(...sub(f.at[0], f.at[2])) > hypot(...sub(f.at[1], f.at[3])))
      m.face(ids[1], ids[2], ids[3], ids[0]);
    else m.face(...ids);
  });
  for (const l of store.loose) m.join(l);
  return m;
}
/** A model for a pack. Nothing is drawn until the mesher asks for it: every worker loads the whole pack, and bakes only a few of them. */
export function structure(name: string, draw: (k: Kit) => void, o: Finish = {}): Model {
  let made: Model | null = null;
  const make = (): Model => {
    if (made) return made;
    const k = new Kit();
    draw(k);
    const mesh = meshOf(k.store, o),
      most = o.most ?? 5500,
      size = mesh.size + (o.clay ? (o.tris ?? 600) : 0);
    if (size > most) console.warn(`${name}: ${size} triangles, more than ${most}`);
    made = grown({
      name,
      mesh,
      body: o.clay?.(),
      res: o.res ?? 0.006,
      tris: o.tris,
      bounds: o.bounds,
      crease: o.crease,
      wear: o.wear,
      finish: o.look,
      reach: o.reach ?? 0.13,
      dark: o.dark ?? 1,
      floor: !o.aloft,
    });
    return made;
  };
  return {
    name,
    get shape() {
      return make().shape;
    },
    get res() {
      return make().res;
    },
    get tris() {
      return make().tris;
    },
    get bounds() {
      return make().bounds;
    },
    get aoReach() {
      return make().aoReach;
    },
    get wear() {
      return make().wear;
    },
    get finish() {
      return make().finish;
    },
  };
}
