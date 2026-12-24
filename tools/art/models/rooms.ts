// The rooms of Carillon Base: hexagonal cells cut in the rock under the Atacama, seen from above like an open diorama.
// Corner radius 1, corners along z, floor at y = 0. Rough rock outside, steel ribs over it, composite panels inside. The two back
// walls are 0.34 high, the side walls slope down to a low kerb in front, so a camera at +z looks in. A person in here is 0.34 tall.
// People stand at z = 0.28 to 0.42, x = -0.35 to 0.35: keep that clear. Every room has its own colour of light.
import type { Model } from '../mesher.ts';
import { SURFACES, type Surface } from '../surfaces.ts';
import { around, blend, box, chiselled, clip, cut, cyl, ellipsoid, facets, fbm, field, grow, hex, lathe, limb, lumpy, mirror, move, newMat, noise, paint, rand, slab, sphere, stretch, torus, tube, turn, union, type Look, type Mat, type Shape, type V3 } from '../sdf.ts';
import { INNER, OUTER } from '../../../src/view/gate-shape.ts';

const { abs, atan2, cos, floor, hypot, max, min, round, sin, sqrt, PI } = Math, SQ = 0.8660254;
const clamp = (v: number, a = 0, b = 1) => max(a, min(b, v));

// ---- the cell ------------------------------------------------------------------------------------------------
/** Distance from the middle to the outer and the inner face of the walls, and how far the base goes down. */
const OUT = 0.836, IN = 0.758, BASE = -0.12, FOOT = -0.03, HIGH = 0.34, LOW = 0.06, MID = (OUT + IN) / 2;
const hx = (x: number, z: number) => max(abs(x), abs(x) * 0.5 + abs(z) * SQ);
const everywhere: Shape['b'] = [0, 0.1, 0, 1.25];
/** Same result as `union`, several times faster for a room full of things. */
const all = (...s: Shape[]): Shape => {
  const n = s.length, B = new Float64Array(n * 4); s.forEach((c, i) => B.set(c.b, i * 4)); let hit = 0;
  const d = (x: number, y: number, z: number) => { let best = 1e9; for (let i = 0, q = 0; i < n; i++, q += 4) { const r = B[q + 3] + best, a = x - B[q], b = y - B[q + 1], c = z - B[q + 2]; if (r <= 0 || a * a + b * b + c * c >= r * r) continue; const e = s[i].d(x, y, z); if (e < best) { best = e; hit = i; } } return best; };
  return { d, b: union(...s).b, m: (x, y, z, o) => { d(x, y, z); s[hit].m(x, y, z, o); } };
};
/** Distance along the wall a point belongs to, from its middle. */
const along = (x: number, z: number) => (abs(x) > abs(x) * 0.5 + abs(z) * SQ ? z : x * SQ - (x * z > 0 ? 0.5 : -0.5) * z);
/** The walls are cut away towards the front, along one clean slope. */
const topAt = (z: number) => LOW + (HIGH - LOW) * clamp((0.2 - z) / 0.32);
/** Steel ribs clamp the rock at a third and two thirds of every wall. */
const RIB = 0.155;
/** Where the walk along the walls begins, measured like `hx`. */
const WALK = 0.6;

type Side = 'L' | 'R' | 'W' | 'E' | 'FL' | 'FR';
const FACE: Record<Side, number> = { L: 30, R: -30, W: 90, E: -90, FL: 150, FR: -150 };
/** Place something modelled facing +z with its back at z = 0 against a wall. u runs left to right as you face the wall (-0.42..0.42). */
const at = (side: Side, s: Shape, u = 0, y = 0, off = 0): Shape => turn(move(s, u, y, -IN + off), 0, FACE[side], 0);
const put = (s: Shape, x: number, z: number, rot = 0, y = 0): Shape => move(rot ? turn(s, 0, rot, 0) : s, x, y, z);

/** Every flat colour in a room is a numbered pot of paint. The mesher keeps slots apart triangle by triangle, so borders stay
 *  crisp, and `finish` puts the real colour on at the end. The slots are negative: the mesher still splits on them, but the
 *  simplifier only looks at slots above 0, so they cost no detail. There is room for 15; after that the numbers go round again,
 *  and `sway`, which nothing in a room uses, remembers which of the two it was. */
interface Pot { layer: number; color: V3; /** Fades into this in soft patches. */ into?: V3 }
const SHELF = 15; let pots: Pot[] = [], numbers = new Map<string, number>();
const pot = (surface: Surface, color: string, into?: string): number => { const key = surface + color; let i = numbers.get(key); if (i === undefined) { i = pots.push({ layer: SURFACES.indexOf(surface), color: rgb(color), into: into ? rgb(into) : undefined }) - 1; numbers.set(key, i); } return i; };
const dip = (m: Mat, i: number) => { m.slot = -1 - (i % SHELF); m.sway = i; };
/** Paint. Flat: soft variation is added later, so it does not cost triangles. Until then the colour also carries a hint of which
 *  way the surface faces, so the simplifier spends its triangles on curves instead of flat walls. */
const CURVE = 0.13;
const C = (s: Shape, color: string, surface: Surface = 'plaster', look: Look & { /** Spend more triangles on the curves of this one. */ fine?: number } = {}): Shape => {
  const n = pot(surface, color), p = paint(s, surface, color, { vary: 0, ...look });
  return { ...p, m: (x, y, z, o) => { p.m(x, y, z, o); dip(o, n); const e = 0.004, a = s.d(x + e, y, z) - s.d(x - e, y, z), b = s.d(x, y + e, z) - s.d(x, y - e, z), c = s.d(x, y, z + e) - s.d(x, y, z - e), l = (look.fine ?? (look.lamp ? 1.6 : CURVE)) / (hypot(a, b, c) || 1); o.r += a * l; o.g += b * l; o.b += c * l; } };
};
/** Steel. */
const S = (s: Shape, color = HULL): Shape => C(s, color, 'hull');
/** A big flat thing gets a net of points to hold light and shadow, by way of false colours that the simplifier respects. */
const net = (s: Shape, size = 0.12, k = 0.1): Shape => ({ ...s, m: (x, y, z, o) => { s.m(x, y, z, o); const q = (floor(x / size + 50.5) + floor(z / size + 50.5)) % 2 ? k : -k; o.r += q; o.g += q; } });
/** Lights. `bulb` is amber and comes on with the lamps; `glow` is always on, in any colour. */
const bulb = (s: Shape, color = '#ffb45c'): Shape => C(s, color, 'plaster', { lamp: 1 });
const glow = (s: Shape, color: string, g = 1): Shape => C(s, color, 'plaster', { glow: g });
/** A lit panel w by h, facing +z, with brighter things on it. They are built, not painted: a real edge stays sharp and costs less. */
type Ink = [color: string, g: number, what: Shape];
const bar = (x: number, y: number, w: number, h: number): Shape => move(box(w / 2, h / 2, 0.012, 0.001), x, y, 0.008), dot = (x: number, y: number, r: number): Shape => move(turn(cyl(r, 0.012, 0.001), 90), x, y, 0.008); // they stand out by more than a voxel, or their edges fray
const display = (w: number, h: number, color: string, g: number, ...inks: Ink[]): Shape => union(glow(box(w / 2, h / 2, 0.008, 0.002), color, g), ...inks.map(([c, k, what]) => glow(what, c, k)));
/** The same, in a steel frame. */
const screen = (w: number, h: number, color: string, g: number, ...inks: Ink[]): Shape => union(move(display(w, h, color, g, ...inks), 0, 0, 0.012), S(box(w / 2 + 0.016, h / 2 + 0.016, 0.014, 0.004), DARK));
/** A row of bars, like a spectrum. */
const spectrum = (n: number, w: number, f: (i: number) => number, base?: number): Shape => union(...Array.from({ length: n }, (_, i) => { const x = ((i + 0.5) / n - 0.5) * w, h = f(i); return bar(x, base === undefined ? 0 : base + h / 2, (w / n) * 0.56, h); }));
/** A line drawn through points on a panel. */
const trace = (pts: [number, number][], r = 0.0088): Shape => union(...pts.slice(1).map((p, i) => limb([pts[i][0], pts[i][1], 0.009], [p[0], p[1], 0.009], r)));
const wave = (n: number, w: number, f: (t: number) => number): [number, number][] => Array.from({ length: n + 1 }, (_, i) => [(i / n - 0.5) * w, f(i / n)]);
const hash = (i: number, j = 0) => { let h = Math.imul((i * 374761393 + j * 668265263) ^ 0x5bd1e995, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const rgb = (h: string): V3 => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const dye = (o: Mat, c: V3, k = 1) => { o.r = c[0] * k; o.g = c[1] * k; o.b = c[2] * k; };
/** Too bright to print: pull it back without changing the hue. */
const tame = (m: Mat) => { const t = max(1, m.r, m.g, m.b); m.r /= t; m.g /= t; m.b /= t; };
const stain = (m: Mat, c: V3, k: number) => { m.r += (c[0] - m.r) * k; m.g += (c[1] - m.g) * k; m.b += (c[2] - m.b) * k; };

const HULL = '#4b565f', DARK = '#2f373e', STEEL = '#8f9ba2', SHELL = '#d9dbd6', SIGNAL = '#e0762f', RUBBER = '#262b30', ROCK = '#80756f', ROCK2 = '#57504f';
interface Cell {
  seed: number;
  /** Wall panels above and below the stripe, and the stripe. */
  panel: string; base: string; stripe: string; stripeAt?: number;
  /** The edge where the wall is cut, and the ribs. */
  edge?: string; ribs?: string;
  /** Floor plates in the middle, and the walk along the walls. */
  floorOf?: Surface; floor: [string, string]; /** All one plate. */ bare?: boolean;
  /** The light on the kerb: which room this is, from far away. */
  sign?: string;
  /** Taken out of the floor. */
  pit?: Shape; deep?: number; pitColor?: string;
}
const soft = (a: number, b: number, r: number) => min(max(a + r, b + r), 0) + hypot(max(a + r, 0), max(b + r, 0)) - r;
/** Cleaved rock, to be used inside the outline of the cell: tall splinters, all of them upright, so that few flat faces do. */
const chips = (x: number, z: number, seed: number) => facets(x * 5.6 + seed * 3.1, 0.5, z * 5.6);
function cell(o: Cell): Shape {
  const { seed, panel, base, stripe, stripeAt = 0.13, edge = STEEL, ribs = HULL, floorOf = 'hull', bare = false, sign = stripe, deep = BASE, pitColor = DARK } = o;
  const kind = (s: Surface) => paint(sphere(1), s, '#808080', { vary: 0 }), kp = kind('plaster'), kh = kind('hull'), kr = kind('rock'), kf = kind(floorOf);
  const np = pot('plaster', panel), nb = pot('plaster', base), ns = pot('plaster', stripe), ne = pot('hull', edge), ni = pot('hull', ribs), nr = pot('rock', ROCK, ROCK2), nf = o.floor.map(c => pot(floorOf, c)), nq = o.pit ? pot(floorOf, pitColor) : 0;
  const parts = (x: number, y: number, z: number): [number, number, number] => {
    const f = hx(x, z), t = topAt(z), u = abs(along(x, z)), c = f > IN - 0.05 && f < OUT + 0.06 ? chips(x, z, seed) : 0.5, k = 0.45 + (0.55 * (t - LOW)) / (HIGH - LOW);
    return [soft(max(f - OUT + 0.004, IN + 0.012 - f), max((y - t + 0.01 - (c - 0.5) * 0.085 * k) * 0.8, FOOT - y), 0.003) * 0.85,
      soft(max(f - IN - 0.02, IN - f), max((y - t - 0.004) * 0.8, FOOT - y), 0.003),
      soft(max(f - OUT + 0.01, IN - 0.012 - f, abs(u - RIB) - 0.02, z - 0.3), max((y - t - 0.024) * 0.8, FOOT - y), 0.004)];
  };
  const wall: Shape = { ...field((x, y, z) => { const [a, b, c] = parts(x, y, z); return min(a, b, c); }, everywhere), m: (x, y, z, m) => {
    const [a, b, c] = parts(x, y, z); if (c <= a && c <= b) { kh.m(x, y, z, m); return dip(m, ni); } if (a < b) { kr.m(x, y, z, m); m.b = 0.9; return dip(m, nr); }
    if (y > topAt(z) - 0.004) { kh.m(x, y, z, m); m.r = 1.1; return dip(m, ne); } kp.m(x, y, z, m); const s = abs(y - stripeAt) < 0.0085; m.r = s ? 1.4 : y > stripeAt ? 0.55 : 0.4; dip(m, s ? ns : y > stripeAt ? np : nb); } };
  const plate = field((x, y, z) => max(hx(x, z) - OUT + 0.012, y, deep - y), everywhere), ground: Shape = { ...(o.pit ? cut(plate, o.pit, 0.004) : plate), m: (x, y, z, m) => {
    if (hx(x, z) > MID || y < deep + 0.01 && !(o.pit && y > BASE)) { kr.m(x, y, z, m); return dip(m, nr); } kf.m(x, y, z, m); const c = (floor(x * 4 + 50.5) + floor(z * 4 + 50.5)) % 2; dip(m, y < -0.012 ? nq : nf[!bare && hx(x, z) > WALK ? 1 : 0]); m.r = m.g = c ? 0.6 : 0.4; // false colours: the simplifier keeps a net of points on the floor for light and shadow to lie on,
    if (y > -0.012 && hx(x, z) > IN - 0.06) m.b = 0.8; // and a line along the walls, so the shadow at their foot stays there
  } };
  // a steel post on each corner
  const posts: Shape[] = []; for (let i = 0; i < 6; i++) { const a = (i * PI) / 3, h = i === 0 || i === 1 || i === 5 ? HIGH + 0.036 : LOW + 0.03; posts.push(S(move(hex(0.052, (h - FOOT) / 2, 0.006), (sin(a) * MID) / SQ, (h + FOOT) / 2, (-cos(a) * MID) / SQ), ribs)); }
  if (!bare) { const e = WALK / SQ, seam = (l: number) => b3(l, 0.016, 0.018, -0.005, 0.001), out = IN / SQ - e - 0.02; posts.push(S(union(...[0, 1, 2, 3, 4, 5].flatMap(i => [turn(move(seam(e), 0, 0, WALK), 0, i * 60 + 30), ...(i === 3 ? [] : [turn(move(turn(seam(out), 0, 90), 0, 0, e + out / 2), 0, i * 60)])])), edge)); }
  for (const s of ['FL', 'FR'] as Side[]) posts.push(at(s, glow(b3(0.34, 0.012, 0.014, 0, 0.002), sign, 0.85), 0, LOW + 0.001, -0.013));
  return all(ground, wall, ...posts);
}
/** Paint on the floor, as thick as paint: a ring, and a ring of dashes (every one of `n` for which `on` says so). */
const ringOn = (R: number, w: number, color: string): Shape => C(cut(cyl(R + w / 2, 0.006, 0.001), cyl(R - w / 2, 0.1, 0.001), 0.001), color);
const dashes = (n: number, R: number, w: number, color: string, on: (deg: number) => boolean = () => true): Shape => C(union(...Array.from({ length: n }, (_, i) => (i * 360) / n).filter(on).map(a => turn(move(b3(w * 0.7, 0.012, (1.36 * PI * R) / n, -0.006, 0.001), R, 0, 0), 0, a))), color);

// ---- light ---------------------------------------------------------------------------------------------------
/** x, y, z, reach, strength, colour: a pool of coloured light, always on, baked on everything near it. */
type Pool = [number, number, number, number, number, string];
type Finish = (p: V3, n: V3, m: Mat, ao: number, edge: number) => void;
/** Which pot a corner of a triangle was painted from. The slot is right for the whole triangle; the number is right for this point,
 *  which may be just across a border. If they disagree and two pots share the slot, feel around for the nearer one. */
const near = (paints: Pot[], shape: Shape) => { const t = newMat(); return (m: Mat, [x, y, z]: V3): number => {
  const s = -m.slot - 1; if (m.sway % SHELF === s || s + SHELF >= paints.length) return m.sway % SHELF === s ? m.sway : s;
  for (const r of [0.004, 0.009, 0.016, 0.026, 0.04]) for (let i = 0; i < 40; i++) { const a = i * 2.4, u = 1 - (i + 0.5) / 20, q = r * sqrt(1 - u * u); shape.m(x + cos(a) * q, y + u * r, z + sin(a) * q, t); if (t.sway % SHELF === s && t.slot < 0) return t.sway; }
  return s; }; };
const METAL = [SURFACES.indexOf('bronze'), SURFACES.indexOf('hull')], PAINT = SURFACES.indexOf('plaster'), STONE = SURFACES.indexOf('rock');
/** Puts the real colours on, and bakes in the light. `dim` is what is left of everything the light does not reach. */
const lit = (paints: Pot[], shape: Shape, pools: Pool[], dim: number, more?: Finish): Model['finish'] => { const whose = near(paints, shape), hues = pools.map(p => rgb(p[5])); return (p, n, m, ao, edge) => {
  const [x, y, z] = p, f = hx(x, z); let stone = false;
  if (m.slot < 0) {
    const { layer, color, into } = paints[whose(m, p)]; dye(m, color); if (into) stain(m, into, 0.5 + 0.5 * noise(x * 6.1, y * 5, z * 6.1)); m.slot = m.sway = 0; stone = layer === STONE;
    m.w.fill(0); m.w[layer] = 1; if (METAL.includes(layer)) m.w[layer] = m.w[PAINT] = 0.5; // dark air down here: half metal, half paint shines better than metal
  }
  const even = (1 + (1 - ao) * 0.5) / (1 + edge * 0.3); // things that shine have no creases
  if (m.lamp > 0.5 || m.glow > 0.3) { dye(m, [m.r, m.g, m.b], even); return tame(m); }
  const v = (1 + 0.07 * fbm(x * 2.6 + 3, y * 2.6, z * 2.6, 3)) * (stone && f > OUT - 0.03 && y < topAt(z) - 0.03 ? 0.6 : 1) * (dim + (1 - dim) * clamp((f - IN) * 40)); m.r *= v; m.g *= v; m.b *= v;
  more?.(p, n, m, ao, edge);
  for (let i = 0; i < pools.length; i++) {
    const [lx, ly, lz, reach, s] = pools[i], dx = lx - x, dy = ly - y, dz = lz - z, d = hypot(dx, dy, dz) || 1e-6; if (d > reach) continue;
    const g = min(0.33, s * max(0, 0.2 + (0.8 * (n[0] * dx + n[1] * dy + n[2] * dz)) / d) * (1 - d / reach) ** 1.7 * 0.42 * (0.35 + 0.65 * ao)), q = hues[i], t = min(0.8, g * 2.6);
    stain(m, [m.r * (0.35 + 0.8 * q[0]), m.g * (0.35 + 0.8 * q[1]), m.b * (0.35 + 0.8 * q[2])], t); stain(m, q, t * 0.38); m.glow = max(m.glow, g);
  }
  tame(m);
}; };
interface Extra { pools: Pool[]; more?: Finish; tris?: number; res?: number; low?: number; dim?: number }
const room = (name: string, shape: Shape, { pools, more, tris = 5550, res = 0.0068, low = BASE, dim = 0.9 }: Extra): Model => { const paints = pots; pots = []; numbers = new Map(); return { name: `room_${name}`, shape, bounds: [[-0.86, low - 0.01, -0.99], [0.86, 0.78, 0.99]], res, tris, aoReach: 0.16, wear: 0.9, finish: lit(paints, shape, pools, dim, more) }; };

// ---- things every room can use -------------------------------------------------------------------------------
const b3 = (w: number, h: number, d: number, y = 0, r = 0.007): Shape => move(box(w / 2, h / 2, d / 2, r), 0, y + h / 2, 0); // a box standing on y
const ball = (p: V3, r: number): Shape => move(sphere(r), ...p);
/** Cylinder lying along x, or along z. */
const cx = (r: number, half: number, e = 0.008): Shape => turn(cyl(r, half, e), 0, 0, 90), cz = (r: number, half: number, e = 0.008): Shape => turn(cyl(r, half, e), 90);
/** An outline of [z, y] points, w wide along x. */
const profile = (zy: [number, number][], w: number, r = 0.008): Shape => turn(slab(zy.map(([z, y]): [number, number] => [-z, y]), w / 2, r), 0, 90);
/** Bright double-ended crystal. */
const gem = (a: number, b: number, sides = 5): Shape => field((x, y, z) => { let q = 0; for (let i = 0; i < sides; i++) { const t = (i * 2 * PI) / sides; q = max(q, x * cos(t) + z * sin(t)); } return (q / a + abs(y) / b - 1) * (a * b) / hypot(a, b); }, [0, 0, 0, max(a, b)]);
/** Light bar on a wall. */
const strip = (side: Side, u: number, w: number, color: string, y = 0.292, g = 0.9): Shape => at(side, union(S(box(w / 2 + 0.01, 0.017, 0.012, 0.004), DARK), glow(move(box(w / 2, 0.0095, 0.014, 0.001), 0, 0, 0.011), color, g)), u, y, 0.014);
/** Cables in a tray along a wall. */
const tray = (side: Side, u: number, w: number, y = 0.235, colors = [SIGNAL, '#59656e', '#c9ccc6']): Shape => at(side, union(S(union(b3(w, 0.012, 0.074, 0, 0.004), move(b3(w, 0.03, 0.012, 0, 0.004), 0, 0, 0.037)), DARK), ...colors.map((c, i) => C(limb([-w / 2 + 0.008, 0.02, i * 0.023 - 0.02], [w / 2 - 0.008, 0.02, i * 0.023 - 0.02], 0.0115), c))), u, y, 0.036);
/** A work desk with a lit, slanted panel. Back at z = 0, the operator sits at +z. */
const deck = (w: number, light: [back: string, key: string, other: string], body = SHELL): Shape => { const n = max(2, round(w / 0.17)), q = (w - 0.06) / n; return union(
  C(profile([[0, 0.05], [0.12, 0.05], [0.175, 0.128], [0.17, 0.15], [0.05, 0.2], [0, 0.2]], w, 0.004), body), S(move(b3(w - 0.05, 0.06, 0.09), 0, 0, 0.055), DARK),
  move(turn(display(w - 0.045, 0.1, light[0], 0.4, [light[1], 0.95, union(...Array.from({ length: n }, (_, i) => bar((i - (n - 1) / 2) * q, 0.016, q * (i % 2 ? 0.44 : 0.7), 0.036)))], [light[2], 1, union(...Array.from({ length: n }, (_, i) => bar((i - (n - 1) / 2) * q + (i % 2 ? 0.02 : -0.02), -0.028, q * 0.4, 0.016)))]), -67.4), 0, 0.172, 0.109)); };
/** Operator's seat, facing +z. */
const seat = (color = SIGNAL, k = 1.18): Shape => grow(union(S(union(move(cyl(0.068, 0.012, 0.004), 0, 0.012, 0), limb([0, 0.02, 0], [0, 0.1, 0], 0.018)), DARK), C(union(move(b3(0.13, 0.044, 0.125, 0.094, 0.018), 0, 0, 0.01), move(turn(slab([[-0.06, 0], [0.06, 0], [0.066, 0.13], [0.036, 0.2], [-0.036, 0.2], [-0.066, 0.13]], 0.024, 0.016), -12), 0, 0.12, -0.055), mirror(move(b3(0.02, 0.018, 0.09, 0.16, 0.006), 0.07, 0, 0))), color, 'plaster', { fine: 0.3 })), k);
/** Transport case. */
const kase = (w: number, h: number, d: number, color = SHELL, band = DARK): Shape => union(C(b3(w, h, d, 0, 0.016), color), S(union(...[-1, 1].map(s => move(b3(0.022, h + 0.01, d + 0.01, 0, 0.005), s * w * 0.32, 0, 0))), band));
/** Tall cabinet full of electronics, facing +z, back at z = 0. */
const rack = (w: number, h: number, light: string, seed = 1, body = HULL): Shape => union(S(move(b3(w, h, 0.12, 0, 0.006), 0, 0, 0.06), body), S(move(b3(w - 0.036, h - 0.05, 0.014, 0.025, 0.002), 0, 0, 0.119), DARK), glow(union(...Array.from({ length: floor((h - 0.05) / 0.056) }, (_, i) => { const q = (w - 0.07) * (0.3 + 0.7 * hash(i, seed)); return move(box(q / 2, 0.0105, 0.014, 0.001), -(w - 0.07 - q) / 2, 0.06 + i * 0.056, 0.125); })), light, 0.85));
/** Pipe with a collar at every bend and end. */
const pipe = (pts: V3[], r: number, color = STEEL, joint = HULL): Shape => union(S(tube(pts, r, 0.012), color), S(union(...pts.map((p, i) => { const q = pts[i + 1] ?? pts[i - 1], d: V3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], k = 0.013 / hypot(...d); return limb([p[0] - d[0] * k, p[1] - d[1] * k, p[2] - d[2] * k], [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k], r * 1.28); })), joint));
const cable = (pts: V3[], color = RUBBER, r = 0.0125): Shape => C(tube(pts, r, 0.012), color);
/** Beacon: a coloured light in a cage. */
const beacon = (color: string, s = 1): Shape => union(S(move(cyl(0.03 * s, 0.01, 0.004), 0, 0.01, 0), DARK), glow(move(blend(0.004, cyl(0.021 * s, 0.016 * s, 0.008), move(sphere(0.02 * s), 0, 0.016 * s, 0)), 0, 0.034 * s, 0), color, 1));
/** Floodlight on a tripod, facing +z and a little down. */
const flood = (h: number, color: string, s = 1): Shape => union(S(union(limb([0, h * 0.45, 0], [0, h, 0], 0.0125), ...[90, 210, 330].map(a => limb([0, h * 0.5, 0], [cos((a * PI) / 180) * 0.09 * s, 0.006, -sin((a * PI) / 180) * 0.09 * s], 0.0105))), HULL), move(turn(union(S(b3(0.15 * s, 0.09 * s, 0.05, -0.045 * s, 0.01), SIGNAL), glow(move(box(0.06 * s, 0.032 * s, 0.01, 0.003), 0, 0, 0.026), color, 1)), 24), 0, h, 0.01));
/** Glass that we cannot see through is no glass: only the back half of a tube is there, softly lit, with a rim and rods, open at the top. y from 0 to h. */
const vial = (r: number, h: number, color: string, g: number, metal = HULL): Shape => union(glow(clip(cut(move(cyl(r, h / 2, 0.003), 0, h / 2, 0), move(cyl(r - 0.014, h, 0.003), 0, h / 2, 0), 0.002), field((_x, _y, z) => z + r * 0.12, [0, h / 2, -r / 2, max(r, h)]), 0.002), color, g), S(union(move(cut(cyl(r + 0.016, 0.014, 0.004), cyl(r - 0.012, 0.1, 0.002), 0.002), 0, h, 0), ...[188, 236, 304, 352].map(a => limb([cos((a * PI) / 180) * r, 0, sin((a * PI) / 180) * r], [cos((a * PI) / 180) * r, h, sin((a * PI) / 180) * r], 0.0115))), metal));

// ---- the rooms -----------------------------------------------------------------------------------------------
/** Long-range sensors: two operators before a wall of screens, and a model of the dishes nine hundred metres up. */
const watch = (): Model => {
  const B = '#4fb4ff', PALE = '#8fd4ff', DEEP = '#114a75', O = '#ffb04f', keys: [string, string, string] = ['#14354c', '#6cc6ff', O], arc = (R: number) => clip(move(turn(torus(R, 0.0088), 90), 0.31, -0.15, 0.009), box(0.325, 0.145, 0.1, 0.001), 0.001);
  // the sky, swept in rings, with one thing in it that was not there yesterday
  const sky = screen(0.66, 0.31, DEEP, 0.55, [PALE, 0.95, union(arc(0.12), arc(0.24), arc(0.36), arc(0.48), trace([[0.31, -0.145], [-0.06, 0.12]], 0.009))], [O, 1, union(dot(-0.12, 0.05, 0.026), bar(-0.12, 0.05, 0.1, 0.009))]), lines = screen(0.66, 0.31, DEEP, 0.55, [PALE, 0.95, spectrum(12, 0.62, i => (i === 5 ? 0.02 : 0.05 + 0.15 * 2 ** -(((i - 5) / 2) ** 2) + 0.05 * hash(i, 3)))], [O, 1, bar(-0.0258, 0, 0.034, 0.27)]);
  const small = (i: number): Shape => i === 1 ? screen(0.28, 0.075, '#14354c', 0.42, [PALE, 0.95, trace(wave(7, 0.24, t => 0.022 * sin(t * 13)))]) : screen(0.28, 0.075, '#14354c', 0.42, [PALE, 0.9, union(...[0, 1, 2].map(k => bar(-0.12 + 0.1 * hash(k, i + 5) + 0.015, 0.022 - k * 0.022, 0.03 + 0.2 * hash(k, i + 5), 0.0125)))]);
  const wall = (big: Shape, a: number): Shape => union(move(turn(big, -17), 0, 0.42, 0.035), ...[-1, 1].map(i => move(turn(small(i + a), -10), i * 0.165, 0.217, 0.034)));
  const dish = union(S(union(move(cyl(0.1, 0.018, 0.008), 0, 0.018, 0), limb([0, 0.02, 0], [0, 0.13, 0], 0.03, 0.022), move(b3(0.09, 0.05, 0.05, 0.12, 0.01), 0, 0, 0)), HULL), move(turn(turn(union(C(cut(move(ellipsoid(0.155, 0.1, 0.155), 0, 0.1, 0), union(move(ellipsoid(0.143, 0.09, 0.143), 0, 0.104, 0), move(box(0.3, 0.1, 0.3, 0.001), 0, 0.165, 0)), 0.004), SHELL), S(tube([[0, 0.03, 0.14], [0, 0.13, 0.12], [0, 0.19, 0.03]], 0.0105, 0.02), DARK), C(limb([0, 0.19, 0.03], [0, 0.15, 0.012], 0.024, 0.017), SIGNAL)), 48), 0, -28), 0, 0.17, 0));
  return room('watch', all(
    cell({ seed: 1, panel: '#48565f', base: '#2f3b43', stripe: '#3c86b4', floor: ['#5a6b78', '#36434d'] }),
    at('L', wall(sky, 9), 0.03), at('R', wall(lines, 0), -0.03), S(put(b3(0.08, 0.5, 0.07), 0, -0.84), DARK),
    at('L', deck(0.6, keys, '#c5cbcb'), 0, 0, 0.12), at('R', deck(0.6, keys, '#c5cbcb'), 0, 0, 0.12), put(seat('#d2d6d3'), -0.2, -0.25, 206), put(seat(SIGNAL), 0.2, -0.25, 154),
    put(grow(dish, 1.35), 0.5, 0.12, 0), put(ringOn(0.19, 0.022, '#3c86b4'), 0.5, 0.12), at('W', rack(0.17, 0.3, B, 3), 0.18), at('W', rack(0.17, 0.3, B, 7), -0.005), at('E', rack(0.2, 0.3, B, 5), -0.17),
    cable([[0.5, 0.014, -0.06], [0.46, 0.013, -0.18], [0.54, 0.013, -0.32]], SIGNAL, 0.014), put(kase(0.17, 0.09, 0.11, '#7f8b92'), -0.58, 0.22, 74)), { pools: [[-0.24, 0.42, -0.42, 0.85, 1.35, B], [0.24, 0.42, -0.42, 0.85, 1.35, B], [0, 0.5, 0.1, 0.85, 0.7, B]], dim: 0.9, /* seen from close by in the opening */ tris: 7400, res: 0.0056 });
};

/** Crew quarters: eight pods in the wall, one long table. */
const quarters = (): Model => {
  const A = '#ffa64a', TAN = '#e6d8ba', pods = (shut: number, sheets: string[]): Shape => { const H = 0.225, mid = (i: number): number => 0.04 + H / 2 + i * H; return union(
    C(cut(b3(0.7, H * 2 + 0.06, 0.24, 0, 0.03), union(...[0, 1].map(i => move(box(0.25, 0.088, 0.2, 0.07), -0.05, mid(i), 0.17))), 0.006), TAN), S(union(...[0, 1].map(i => move(cut(box(0.268, 0.106, 0.014, 0.012), box(0.247, 0.085, 0.1, 0.068), 0.003), -0.05, mid(i), 0.12))), '#5a646b'),
    ...[0, 1].map(i => i === shut ? union(C(move(box(0.246, 0.084, 0.02, 0.012), -0.05, mid(i), 0.105), '#b9beb8'), S(union(...[-0.2, -0.1, 0, 0.1].map(x => move(b3(0.02, 0.13, 0.012, -0.065, 0.003), x, mid(i), 0.127))), '#7f898c'), glow(move(box(0.03, 0.013, 0.012, 0.002), 0.14, mid(i), 0.126), '#ff5a3c', 1)) : union(C(move(box(0.235, 0.03, 0.105, 0.012), -0.05, mid(i) - 0.056, 0.045), '#f1ecdf', 'cloth'), C(i ? move(box(0.15, 0.03, 0.11, 0.018), 0.035, mid(i) - 0.04, 0.048) : blend(0.02, move(box(0.15, 0.026, 0.11, 0.018), 0.035, mid(i) - 0.044, 0.048), move(ellipsoid(0.15, 0.035, 0.05), 0.02, mid(i) - 0.016, 0.05)), sheets[i], 'cloth'), C(move(box(0.045, 0.022, 0.075, 0.018), -0.225, mid(i) - 0.02, 0.05), '#ffffff', 'cloth'), ...(i || shut < 2 ? [] : [C(ball([-0.2, mid(i) + 0.012, 0.055], 0.036), '#4a3226'), C(ball([-0.178, mid(i) + 0.01, 0.066], 0.031), '#c98f6b')]), glow(union(...[-0.295, 0.195].map(x => move(box(0.0105, 0.055, 0.01, 0.003), x, mid(i), 0.132))), A, 1))),
    S(union(...[0.255, 0.315].map(x => limb([x, 0.02, 0.145], [x, H * 2 + 0.05, 0.145], 0.0105)), ...[0.09, 0.19, 0.29, 0.39].map(y => limb([0.255, y, 0.147], [0.315, y, 0.147], 0.0105))), SIGNAL), S(union(move(b3(0.3, 0.024, 0.12, H * 2 + 0.055, 0.004), -0.15, 0, -0.01), move(cx(0.03, 0.12, 0.004), 0.18, H * 2 + 0.075, -0.01)), '#8d8069')); };
  const T = 0.155, table = union(C(b3(0.8, 0.026, 0.21, T - 0.026, 0.012), SHELL), S(b3(0.72, 0.018, 0.13, T - 0.044), DARK), S(union(...[-0.24, 0.24].map(x => move(profile([[-0.08, 0], [0.08, 0], [0.03, 0.12], [-0.03, 0.12]], 0.05), x, 0, 0))), HULL), glow(move(box(0.32, 0.005, 0.012, 0.002), 0, T + 0.002, 0), A, 0.7)), bench = union(C(b3(0.74, 0.03, 0.09, 0.07, 0.013), SIGNAL), S(union(...[-0.26, 0.26].map(x => move(b3(0.04, 0.075, 0.06), x, 0, 0))), HULL));
  const cup = (c: string) => C(cyl(0.02, 0.022, 0.005), c), plate = (c: string): Shape => union(C(b3(0.1, 0.012, 0.075, 0, 0.005), c), C(move(ellipsoid(0.03, 0.016, 0.024), 0.012, 0.014, 0), '#c98b4a'));
  return room('quarters', all(
    cell({ seed: 2, panel: '#cbbd9f', base: '#8d7a62', stripe: SIGNAL, floorOf: 'plaster', floor: ['#a3907a', '#6b5e52'] }),
    at('L', pods(9, ['#c65b34', '#3f7d86']), -0.06, 0, 0.004), at('R', pods(1, ['#d9a441', '']), 0.06, 0, 0.004),
    C(put(b3(0.98, 0.012, 0.6, -0.004, 0.003), 0, 0.02), '#7a544a', 'cloth'), put(table, 0, 0.02), put(bench, 0, 0.18), put(bench, 0, -0.145),
    put(plate('#5d6b73'), -0.25, 0.055, 8, T), put(plate('#5d6b73'), 0.12, -0.05, -6, T), put(plate('#5d6b73'), 0.29, 0.05, 3, T), put(cup(SIGNAL), -0.16, 0.06, 0, T + 0.02), put(cup('#3f7d86'), 0.2, -0.045, 0, T + 0.02), put(cup('#f3efe2'), -0.3, -0.055, 0, T + 0.02), put(turn(display(0.1, 0.07, '#a8551f', 0.5, ['#ffcf8a', 0.9, union(bar(0, 0.012, 0.07, 0.016), bar(-0.015, -0.016, 0.04, 0.014))]), -90), -0.05, 0.055, 12, T + 0.008),
    // lockers by the way in, and the machine that makes what they call coffee
    at('W', union(...[-1, 0, 1].map(i => union(C(move(b3(0.1, 0.27, 0.11, 0, 0.01), i * 0.104, 0, 0.055), i ? '#b9b7a8' : SIGNAL), S(move(b3(0.05, 0.03, 0.01, 0.19, 0.003), i * 0.104, 0, 0.112), DARK)))), 0.26), at('E', union(C(move(b3(0.24, 0.29, 0.14, 0, 0.02), 0, 0, 0.07), SHELL), S(move(b3(0.12, 0.1, 0.03, 0.12, 0.01), -0.03, 0, 0.132), DARK), bulb(move(box(0.05, 0.014, 0.008, 0.003), -0.03, 0.205, 0.15), A), C(move(cyl(0.016, 0.02, 0.005), -0.03, 0.145, 0.15), SIGNAL)), -0.2),
    put(kase(0.2, 0.08, 0.12, '#6e7f6a', DARK), -0.57, 0.24, 66), put(C(blend(0.02, move(ellipsoid(0.05, 0.075, 0.05), 0, 0.07, 0), limb([-0.03, 0.13, 0], [0.03, 0.13, 0], 0.012)), '#7a6a45', 'cloth'), 0.56, 0.26, 40)), { pools: [[-0.26, 0.34, -0.3, 0.8, 1.5, A], [0.26, 0.34, -0.3, 0.8, 1.5, A], [0, 0.5, 0.06, 0.85, 1.1, A]] });
};

/** Research lab: something that hangs in the air by itself, and glass round it in case it stops. */
const lab = (): Model => {
  const V = '#b684ff', X = 0, Z = -0.2, H = 0.46;
  const tank = union(C(lathe([[0.27, 0], [0.27, 0.035], [0.23, 0.05], [0.23, 0.085], [0.21, 0.1]], 0.005), SHELL), glow(move(torus(0.236, 0.012), 0, 0.066, 0), V, 1), move(vial(0.185, H, '#6a55a0', 0.44, STEEL), 0, 0.1, 0), S(cut(move(cyl(0.225, 0.024, 0.008), 0, H + 0.115, 0), cyl(0.172, 2, 0.003), 0.004), SHELL), C(union(...[0, 120, 240].map(a => turn(move(b3(0.06, 0.07, 0.07, H + 0.08, 0.012), 0.215, 0, 0), 0, a + 30))), SIGNAL),
    glow(move(turn(gem(0.082, 0.18), 9, 0, -13), 0, 0.35, 0.02), '#a865ff', 0.62), ...[0, 1, 2].map(i => glow(move(gem(0.026, 0.045, 4), cos(i * 2.1 + 0.4) * 0.115, 0.26 + i * 0.07, sin(i * 2.1 + 0.4) * 0.115 + 0.02), V, 1)));
  const bench = (w: number): Shape => union(C(b3(w, 0.03, 0.17, 0.13, 0.01), '#eef0ec'), S(b3(w - 0.03, 0.13, 0.13), '#8aa0ae'), ...[-0.33, 0, 0.33].map(t => C(move(b3(w * 0.28, 0.034, 0.01, 0.078, 0.003), t * w * 0.94, 0, 0.066), '#dfe4e2')));
  const scope = union(S(union(b3(0.07, 0.014, 0.09), limb([0, 0.01, -0.03], [0, 0.13, -0.03], 0.014)), DARK), C(turn(move(cyl(0.02, 0.055, 0.006), 0, 0.12, 0.035), 24), SHELL), glow(move(b3(0.045, 0.012, 0.045, 0.012), 0, 0, 0.012), '#d7e6ff', 1)), arm = union(S(union(cyl(0.035, 0.014, 0.005), limb([0, 0, 0], [-0.02, 0.15, 0], 0.014), limb([-0.02, 0.15, 0], [0.1, 0.19, 0.04], 0.012), limb([0.1, 0.19, 0.04], [0.12, 0.12, 0.05], 0.0105)), SIGNAL));
  return room('lab', all(
    cell({ seed: 3, panel: '#e4e8e6', base: '#a9b7bf', stripe: '#8f6bd0', floorOf: 'plaster', floor: ['#d3d9d9', '#8d9aa3'] }),
    put(tank, X, Z), put(ringOn(0.37, 0.026, '#8f6bd0'), X, Z), at('L', bench(0.6), -0.13, 0, 0.09), at('R', bench(0.6), 0.13, 0, 0.09), at('L', turn(screen(0.27, 0.16, '#3a4a68', 0.42, [V, 1, trace(wave(10, 0.25, t => 0.055 * sin(t * 17) * (1 - (2 * t - 1) ** 2) * 1.2))]), -6), -0.24, 0.28, 0.05), at('R', turn(screen(0.27, 0.16, '#3a4a68', 0.42, ['#e2ebff', 1, trace([[0, 0.062], [0.05, 0], [0, -0.062], [-0.05, 0], [0, 0.062]])], [V, 1, spectrum(3, 0.075, i => 0.05 + i * 0.03)]), -6), 0.24, 0.28, 0.05),
    at('L', put(scope, 0, 0, 200), 0, 0.16, 0.1), at('R', arm, 0.0, 0.17, 0.1), at('L', C(move(cyl(0.026, 0.026, 0.006), 0, 0.026, 0), '#7f9fd0'), -0.36, 0.16, 0.13), at('L', C(move(cyl(0.02, 0.02, 0.006), 0, 0.02, 0), V), -0.3, 0.16, 0.14), at('R', kase(0.13, 0.055, 0.08, SIGNAL), 0.36, 0.16, 0.1),
    ...[-1, 1].map(s => cable([[s * 0.24, 0.015, Z], [s * 0.4, 0.013, -0.16], [s * 0.46, 0.013, -0.42]], '#59656e', 0.0165)), strip('L', 0.25, 0.22, '#e8f2ff'), strip('R', -0.25, 0.22, '#e8f2ff'),
    // a trolley with what was cut off, and a tall freezer
    put(union(S(union(b3(0.2, 0.014, 0.13, 0.03), b3(0.2, 0.014, 0.13, 0.14), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => limb([a * 0.09, 0.015, b * 0.055], [a * 0.09, 0.15, b * 0.055], 0.0095))), STEEL), glow(put(gem(0.024, 0.05, 4), 0.04, 0, 30, 0.185), V, 0.9), C(move(b3(0.07, 0.03, 0.07, 0.154), -0.045, 0, 0), '#eef0ec')), 0.55, 0.2, -62), at('W', union(C(move(b3(0.2, 0.31, 0.13, 0, 0.016), 0, 0, 0.065), '#eef0ec'), glow(move(box(0.06, 0.11, 0.008, 0.004), -0.01, 0.16, 0.128), '#a9d4ff', 0.6)), 0.12)), { pools: [[X, 0.36, Z + 0.1, 0.62, 1.5, V], [-0.4, 0.42, -0.3, 0.6, 0.7, '#e8f2ff'], [0.4, 0.42, -0.3, 0.6, 0.7, '#e8f2ff']], dim: 0.95 });
};

/** Medical bay: a scanner you slide into, and three tanks for when that shows something. */
const infirmary = (): Model => {
  const G = '#5dffc0', WHITE = '#eef2ec';
  const tank = (h: number, level: number, k: number): Shape => { const r = 0.08; return union(S(union(lathe([[0.105, 0], [0.105, 0.03], [0.09, 0.05]], 0.005), move(lathe([[0.09, 0], [0.1, 0.012], [0.1, 0.045], [0.05, 0.075]], 0.005), 0, h + 0.05, 0)), STEEL), glow(move(cyl(r, h / 2 + 0.005, 0.003), 0, h / 2 + 0.05, 0), '#2fc79a', 0.6), glow(move(cyl(r + 0.004, 0.014, 0.003), 0, level, 0), '#c4ffe9', 1), glow(union(...[0, 1, 2, 3].map(i => ball([sin(k + i * 1.7) * 0.045, level + 0.05 + i * 0.058, r * 0.93], 0.0135 - i * 0.0012))), '#c4ffe9', 1), S(union(...[-1, 1].map(s => move(b3(0.02, h, 0.03, 0.05, 0.004), s * (r + 0.004), 0, 0))), STEEL)); };
  const bed = union(C(b3(0.2, 0.09, 0.15, 0, 0.02), '#b9cbc6'), C(b3(0.56, 0.03, 0.19, 0.115, 0.014), WHITE), S(b3(0.3, 0.03, 0.11, 0.088), DARK), C(b3(0.5, 0.026, 0.15, 0.138, 0.013), '#7fc4b2', 'cloth'), C(move(box(0.045, 0.018, 0.055, 0.016), -0.2, 0.17, 0), WHITE, 'cloth'));
  const hoop = union(C(cut(turn(blend(0.01, cyl(0.225, 0.07, 0.026)), 0, 0, 90), turn(cyl(0.152, 0.2, 0.004), 0, 0, 90), 0.01), WHITE), S(union(...[-1, 1].map(s => cut(move(turn(cyl(0.19, 0.008, 0.004), 0, 0, 90), s * 0.068, 0, 0), turn(cyl(0.17, 0.2), 0, 0, 90), 0.002))), '#7a8c8c'), glow(turn(torus(0.153, 0.0115), 0, 0, 90), G, 1));
  const beat = trace([[-0.15, 0], [-0.09, 0], [-0.07, 0.052], [-0.045, -0.05], [-0.025, 0], [0.03, 0], [0.05, 0.052], [0.075, -0.05], [0.095, 0], [0.15, 0]], 0.008);
  return room('infirmary', all(
    cell({ seed: 4, panel: '#dfe9e2', base: '#9cc0b5', stripe: '#3fae8d', floorOf: 'plaster', floor: ['#ccd9d2', '#86a39a'] }),
    ...[-0.29, -0.05, 0.19].map((u, i) => at('L', tank(0.36, i === 1 ? 0.13 : 0.16, i * 2), u, 0, 0.115)), at('L', pipe([[-0.29, 0.5, 0], [-0.29, 0.555, 0], [0.19, 0.555, 0], [0.19, 0.5, 0]], 0.0165, STEEL, STEEL), 0, 0, 0.1), at('L', limbS([-0.05, 0.48, 0], [-0.05, 0.555, 0], 0.0165), 0, 0, 0.1),
    // the scanner
    // the ring slides along the bed on two rails, so it ends just above them: life-base.ts moves it
    put(union(bed, move({ ...clip(hoop, field((_x, y) => -0.111 - y, [0, 0, 0, 0.6]), 0.002), m: hoop.m }, 0.1, 0.19, 0), ...[-1, 1].map(s => union(C(move(b3(0.5, 0.06, 0.1, 0, 0.014), 0.03, 0, s * 0.15), '#b9cbc6'), S(move(b3(0.46, 0.012, 0.03, 0.058, 0.003), 0.03, 0, s * 0.15), DARK)))), 0.03, -0.1, -8),
    at('R', union(C(b3(0.56, 0.17, 0.15, 0, 0.012), WHITE), ...[-1, 0, 1].map(i => S(move(b3(0.15, 0.05, 0.008, 0.09, 0.002), i * 0.18, 0, 0.076), '#86a8a0'))), 0.1, 0, 0.08), at('R', turn(screen(0.33, 0.17, '#0f4a40', 0.45, [G, 1, beat]), -6), 0.02, 0.32, 0.045), at('R', turn(screen(0.13, 0.17, '#0f4a40', 0.45, [G, 1, union(...[-0.05, 0, 0.05].map((y, i) => bar(-0.015 * i, y, 0.09 - 0.03 * i, 0.02)))]), -6), 0.29, 0.32, 0.045), at('R', C(union(cyl(0.022, 0.03, 0.005), move(cyl(0.018, 0.022, 0.005), 0.06, -0.008, 0.02)), '#e07a4a'), 0.28, 0.2, 0.1),
    // a drip stand that is a robot, a folded stretcher
    put(union(S(union(cyl(0.06, 0.014, 0.006), limb([0, 0, 0], [0, 0.34, 0], 0.0125), limb([0, 0.34, 0], [0.09, 0.36, 0], 0.0105)), STEEL), C(move(b3(0.05, 0.075, 0.024, -0.09, 0.012), 0.085, 0.35, 0), '#e07a4a'), C(b3(0.07, 0.05, 0.05, 0.15, 0.012), WHITE), glow(move(box(0.02, 0.01, 0.006, 0.002), 0, 0.18, 0.026), G, 1)), -0.36, 0.03, 20), at('E', union(C(move(box(0.085, 0.16, 0.02, 0.018), 0, 0.17, 0.05), '#7fc4b2', 'cloth'), S(union(...[-1, 1].map(s => limb([s * 0.088, 0.01, 0.05], [s * 0.088, 0.34, 0.05], 0.0095))), STEEL)), -0.2), strip('R', -0.27, 0.16, '#e6fff5', 0.3), at('W', kase(0.2, 0.12, 0.13, WHITE, '#3fae8d'), 0.16, 0, 0.09)), { pools: [[-0.3, 0.32, -0.36, 0.75, 1.5, G], [0.12, 0.28, -0.05, 0.45, 1, G], [0.4, 0.4, -0.25, 0.6, 0.6, '#e6fff5']], dim: 0.95 });
};
const limbS = (a: V3, b: V3, r: number, color = STEEL): Shape => S(limb(a, b, r), color);

/** Engineering bay: a robot arm that is halfway through a survey drone. */
const workshop = (): Model => {
  const Y = '#ffc04a', AX = -0.27, AZ = -0.3, joint = (p: V3, r: number, h: number) => S(put(cz(r, h), p[0], p[2], 24, p[1]), DARK), P0: V3 = [AX, 0.19, AZ], P1: V3 = [-0.36, 0.56, -0.2], P2: V3 = [-0.03, 0.6, -0.19], P3: V3 = [0.035, 0.44, -0.165];
  const arm = union(S(union(put(lathe([[0.135, 0], [0.135, 0.03], [0.1, 0.05]], 0.006), AX, AZ), put(cyl(0.085, 0.05, 0.012), AX, AZ, 0, 0.09)), HULL), C(union(limb(P0, P1, 0.056, 0.042), limb(P1, P2, 0.044, 0.032)), SIGNAL), S(union(limb([AX + 0.05, 0.15, AZ + 0.05], [-0.28, 0.47, -0.14], 0.0165), limb(P2, P3, 0.026, 0.02)), STEEL), joint(P0, 0.068, 0.066), joint(P1, 0.056, 0.058), joint(P2, 0.042, 0.046), glow(limb(P3, [0.05, 0.385, -0.158], 0.012, 0.008), '#fff2cf', 1), cable([P0, [-0.42, 0.4, -0.27], [-0.42, 0.6, -0.2], [-0.2, 0.66, -0.17], [-0.04, 0.63, -0.2]], RUBBER, 0.012));
  // the drone: plated on the left, ribs and a lit heart on the right
  const only = (s: Shape, a: number, b: number) => clip(s, move(box((b - a) / 2, 0.4, 0.4, 0.002), (a + b) / 2, 0, 0), 0.003), pod = (x: number, z: number, done: boolean): Shape => move(union(done ? C(cut(cyl(0.078, 0.028, 0.012), cyl(0.058, 0.2, 0.003), 0.004), SHELL) : S(cut(cyl(0.072, 0.02, 0.004), cyl(0.058, 0.2, 0.003), 0.004), STEEL), S(union(limb([-0.06, 0, 0], [0.06, 0, 0], 0.009), limb([0, 0, -0.06], [0, 0, 0.06], 0.009), cyl(0.018, 0.018, 0.004)), DARK)), x, 0, z);
  const drone = union(C(only(ellipsoid(0.2, 0.085, 0.115), -0.3, -0.01), SHELL), S(union(...[0.03, 0.085, 0.14].map(x => only(ellipsoid(0.2, 0.085, 0.115), x - 0.009, x + 0.009)), limb([0, 0, 0], [0.19, 0, 0], 0.02), limb([0, 0.078, 0], [0.14, 0.055, 0], 0.0095)), STEEL), glow(union(move(sphere(0.042), 0.058, 0, 0), move(sphere(0.034), 0.112, 0, 0)), Y, 1), C(only(ellipsoid(0.205, 0.09, 0.12), -0.075, -0.045), SIGNAL), glow(move(sphere(0.026), -0.185, 0.02, 0.03), '#9fe4ff', 1),
    S(union(...[[-0.11, 1], [-0.11, -1], [0.11, 1], [0.11, -1]].map(([x, s]) => limb([x * 0.8, 0, s * 0.07], [x, 0.01, s * 0.16], 0.0145))), HULL), pod(-0.115, 0.2, true), pod(-0.115, -0.2, true), pod(0.115, 0.2, false), pod(0.115, -0.2, false));
  const stand = S(union(b3(0.3, 0.02, 0.2, 0, 0.006), ...[-0.08, 0.08].map(x => profileAt(x)), b3(0.24, 0.02, 0.1, 0.13, 0.006)), DARK);
  return room('workshop', all(
    cell({ seed: 5, panel: '#7f7c6e', base: '#54585a', stripe: Y, floor: ['#727777', '#474c4e'] }), put(dashes(22, 0.43, 0.05, '#e0a832', a => a < 20 || a > 170), 0.08, -0.12),
    arm, put(stand, 0.11, -0.13, -14), put(grow(drone, 1.06), 0.11, -0.13, -14, 0.25),
    // tools on the wall, shelves with parts of other machines
    at('L', union(C(b3(0.5, 0.27, 0.02, 0.1, 0.006), '#c48a2c'), S(union(limb([-0.18, 0.31, 0.02], [-0.18, 0.16, 0.02], 0.0125), move(box(0.03, 0.018, 0.012, 0.004), -0.18, 0.315, 0.02), limb([-0.1, 0.32, 0.02], [-0.1, 0.18, 0.02], 0.011), move(turn(torus(0.025, 0.0105), 90), -0.1, 0.33, 0.02), move(box(0.028, 0.05, 0.016, 0.006), 0.0, 0.27, 0.022), limb([0, 0.22, 0.02], [0, 0.15, 0.02], 0.01), move(turn(cyl(0.045, 0.012, 0.004), 90), 0.13, 0.26, 0.022)), DARK)), -0.05, 0.06, 0.01),
    at('R', union(S(union(...[0.0, 0.15, 0.3].map(y => b3(0.62, 0.018, 0.15, y + 0.01, 0.004)), ...[-0.3, 0, 0.3].map(x => move(b3(0.018, 0.4, 0.14), x, 0, 0))), HULL), put(kase(0.2, 0.09, 0.11, SHELL), -0.15, 0, 0, 0.03), put(kase(0.15, 0.11, 0.11, '#5d7a86'), 0.16, 0, 0, 0.03), C(move(cx(0.045, 0.09), -0.17, 0.225, 0), SIGNAL), S(move(cz(0.05, 0.04), 0.09, 0.23, 0), STEEL), S(move(cz(0.05, 0.04), 0.21, 0.23, 0), STEEL), put(kase(0.18, 0.08, 0.11, '#c48a2c'), -0.14, 0, 0, 0.33), C(move(lathe([[0.055, 0], [0.03, 0.05], [0.05, 0.09]], 0.004), 0.16, 0.33, 0), SHELL)), 0.08, 0, 0.085),
    at('W', union(S(b3(0.3, 0.15, 0.16, 0, 0.01), HULL), C(b3(0.32, 0.024, 0.18, 0.15, 0.006), '#9a8f78'), S(move(b3(0.07, 0.06, 0.07, 0.174, 0.008), -0.08, 0, 0), STEEL)), 0.12, 0, 0.1), at('W', turn(screen(0.19, 0.11, '#6a4a14', 0.45, [Y, 1, union(spectrum(4, 0.15, i => 0.03 + 0.05 * hash(i, 2), -0.04))]), -6), 0.15, 0.255, 0.04),
    put(union(C(cyl(0.05, 0.05, 0.01), SIGNAL), S(union(move(cyl(0.02, 0.014, 0.004), 0, 0.06, 0)), DARK)), 0.56, 0.17, 0, 0.05), put(C(cyl(0.05, 0.05, 0.01), '#7f8b92'), 0.6, 0.05, 0, 0.05), put(kase(0.18, 0.1, 0.12, '#7f8b92'), -0.56, 0.24, 60), strip('L', 0.32, 0.12, '#fff0cc', 0.3)), { pools: [[0.08, 0.42, -0.0, 0.75, 1.7, Y], [-0.3, 0.46, -0.36, 0.62, 0.9, '#fff0cc'], [0.36, 0.46, -0.36, 0.62, 0.8, '#fff0cc']], dim: 0.95 });
};
const profileAt = (x: number): Shape => move(b3(0.03, 0.13, 0.08, 0.01), x, 0, 0);

/** Reactor: a column of turquoise light in a cage of pipes. */
const pumps = (): Model => {
  const T = '#3fe6d4', Z = -0.17, core = union(S(lathe([[0.27, 0], [0.27, 0.05], [0.21, 0.075], [0.19, 0.12], [0.14, 0.14]], 0.005), HULL), glow(union(...[0, 1, 3, 4].map(i => move(cyl(0.12, 0.032, 0.01), 0, 0.18 + i * 0.08, 0))), '#5cf0e0', 0.9), glow(move(cyl(0.126, 0.032, 0.01), 0, 0.34, 0), '#d0fff9', 1), S(move(cyl(0.106, 0.22, 0.004), 0, 0.35, 0), DARK), S(move(lathe([[0.13, 0], [0.155, 0.015], [0.155, 0.05], [0.1, 0.075]], 0.005), 0, 0.535, 0), HULL), glow(move(cyl(0.05, 0.012, 0.004), 0, 0.612, 0), T, 1), C(move(torus(0.157, 0.0145), 0, 0.565, 0), SIGNAL));
  // the cage is open towards us
  const cage = union(...[-14, 38, 90, 142, 194].map(a => turn(union(S(tube([[0.32, 0.03, 0], [0.33, 0.16, 0], [0.25, 0.3, 0], [0.25, 0.46, 0], [0.145, 0.57, 0]], 0.0285, 0.03), STEEL), S(union(move(cyl(0.05, 0.03, 0.006), 0.32, 0.03, 0), move(cyl(0.041, 0.018, 0.004), 0.25, 0.38, 0)), SIGNAL)), 0, a)));
  const vessel = union(S(union(b3(0.32, 0.03, 0.15), ...[-0.1, 0.1].map(x => move(b3(0.03, 0.08, 0.13), x, 0, 0))), DARK), C(move(turn(limb([0, -0.1, 0], [0, 0.1, 0], 0.075), 0, 0, 90), 0, 0.13, 0), SHELL), C(union(...[-0.09, 0.09].map(x => move(turn(torus(0.076, 0.0115), 0, 0, 90), x, 0.13, 0))), SIGNAL), glow(move(box(0.03, 0.01, 0.01, 0.003), 0, 0.15, 0.071), T, 1));
  return room('pumps', all(
    cell({ seed: 6, panel: '#566d73', base: '#3a4d53', stripe: '#2f9c93', floor: ['#506268', '#34444a'], pit: put(cut(cyl(0.45, 0.075, 0.002), cyl(0.36, 0.3, 0.002), 0.001), 0, Z, 0, 0), pitColor: '#234f50' }),
    put(core, 0, Z), put(cage, 0, Z), glow(put(torus(0.405, 0.014), 0, Z, 0, -0.06), T, 1), S(put(around(16, move(b3(0.12, 0.02, 0.034, -0.016, 0.002), 0.405, 0, 0)), 0, Z), '#5e6d73'), S(put(union(cut(cyl(0.468, 0.01, 0.003), cyl(0.447, 0.1, 0.001), 0.001), cut(cyl(0.368, 0.01, 0.003), cyl(0.342, 0.1, 0.001), 0.001)), 0, Z, 0, 0.002), '#5e6d73'),
    put(vessel, -0.585, -0.02, 90), put(vessel, 0.585, -0.02, 90), at('L', pipe([[-0.3, 0.05, 0.05], [-0.3, 0.42, 0.05], [0.1, 0.42, 0.05], [0.1, 0.42, 0.22]], 0.034, STEEL, SIGNAL)), at('R', pipe([[0.3, 0.05, 0.05], [0.3, 0.42, 0.05], [-0.1, 0.42, 0.05], [-0.1, 0.42, 0.22]], 0.034, STEEL, SIGNAL)), at('L', rack(0.2, 0.26, T, 4), -0.08), at('R', rack(0.2, 0.26, T, 9), 0.08),
    put(union(S(b3(0.05, 0.12, 0.05), DARK), C(profile([[-0.05, 0.11], [0.05, 0.11], [0.05, 0.13], [-0.05, 0.175]], 0.19), SHELL), move(turn(display(0.16, 0.08, '#0c4f4c', 0.5, [T, 1, spectrum(5, 0.14, i => (i === 3 ? 0.01 : 0.02 + 0.04 * hash(i, 6)), -0.032)], ['#ffb04f', 1, bar(0.028, 0, 0.016, 0.06)]), -66), 0, 0.157, 0.002)), 0.57, 0.27, 34)), { pools: [[0, 0.33, Z + 0.12, 0.85, 1.7, T], [0, 0.33, Z - 0.2, 0.7, 1.2, T], [0, -0.05, Z + 0.42, 0.35, 0.7, T]], dim: 0.85 });
};

/** Dampening chamber: nothing in here answers. One chair. */
const felt = (): Model => {
  const V = '#8b6cff', D = '#6a6178', D2 = '#514a5f', tri = (t: number) => abs(2 * (t - floor(t)) - 1), W = 0.153, deep = 0.15, n = [pot('cloth', D), pot('cloth', D2)], flat = paint(sphere(1), 'cloth', '#808080', { vary: 0 }), row = (y: number) => floor(y / W + 0.001);
  // wedges on every wall, each the other way round from the ones beside it
  const wedges: Shape = { ...field((x, y, z) => { const f = hx(x, z), u = along(x, z), i = floor(u / W + 0.5), j = row(y), t = z > 0.17 ? LOW : z > -0.12 ? topAt(z) : HIGH + 0.005, tooth = (i + j) % 2 ? tri(u / W) : 1 - tri(y / W), skin = IN + 0.004 - deep * max(0.1, tooth); return max((skin - f) * 0.42, f - IN - 0.01, (y - t) * 0.8, -y, z > 0.17 ? (z - 0.17) * 0.8 : -1); }, everywhere), m: (x, y, z, o) => { flat.m(x, y, z, o); const k = (floor(along(x, z) / W + 0.5) + row(y)) % 2 ? 1 : 0; dip(o, n[k]); const p = along(x, z) / W, q = y / W; o.r = k ? 1 : 0; o.g = k ? (p - floor(p) > 0.5 ? 1 : 0) : 0.5; o.b = k ? 0.5 : q - floor(q) > 0.5 ? 1 : 0; } }; // every face its own false colour, so the ridges stay sharp
  const chair = union(S(union(cyl(0.085, 0.012, 0.006), limb([0, 0, 0], [0, 0.1, 0], 0.02)), DARK), C(blend(0.02, move(box(0.07, 0.022, 0.075, 0.02), 0, 0.118, 0.01), move(turn(box(0.066, 0.12, 0.02, 0.018), -14), 0, 0.23, -0.085), mirror(limb([0.075, 0.17, -0.05], [0.075, 0.165, 0.06], 0.017))), '#d3cadf'));
  return room('felt', all(
    cell({ seed: 7, panel: '#2c2835', base: '#2c2835', stripe: '#2c2835', edge: '#5c5768', ribs: '#3c3848', floorOf: 'cloth', floor: ['#4a4455', '#3a3544'], bare: true, sign: V }), wedges, ...[0.33, 0.46].map(q => put(ringOn(q, 0.02, '#5d566a'), 0, -0.12)),
    // the floor is a net over more wedges; in the middle a small round plate
    S(put(cyl(0.22, 0.012, 0.004), 0, -0.12), '#6a6478'), put(grow(chair, 1.4), 0, -0.12, 16, 0.012), glow(put(cut(cyl(0.205, 0.006, 0.001), cyl(0.184, 0.1, 0.001), 0.001), 0, -0.12, 0, 0.012), V, 0.9),
    // one microphone on a long arm
    S(union(limb([0.36, 0.01, -0.3], [0.36, 0.52, -0.36], 0.0135), limb([0.36, 0.52, -0.36], [0.1, 0.56, -0.14], 0.0115), put(cyl(0.055, 0.012, 0.004), 0.36, -0.3, 0, 0.01)), '#8d869c'), C(limb([0.1, 0.555, -0.14], [0.085, 0.47, -0.125], 0.026, 0.022), '#c4bbd0'), glow(ball([0.081, 0.447, -0.12], 0.0135), '#ff5470', 1)), { pools: [[0, 0.12, -0.08, 0.5, 1.2, V], [0, 0.42, -0.12, 0.85, 1.1, V]], dim: 0.8, tris: 4800 });
};

/** Blast doors: half a metre of steel, half open. */
const bulkheads = (): Model => {
  const O = '#ff9a2e', FZ = -0.3, Y = 0.3, R = 0.24, HX = 0.3, inside = field((x, _y, z) => hx(x, z) - IN - 0.004, everywhere), tooth = (r: number, w: number, d: number, n = 8, from = 22.5): Shape => turn(around(n, move(box(d, 0.03, w, 0.006), r, 0, 0), from), 90);
  const block = clip(profile([[-0.95, 0], [FZ, 0], [FZ, 0.5], [FZ - 0.07, 0.575], [-0.95, 0.575]], 1.7, 0.012), inside, 0.004), bore = move(cz(R, 0.4, 0.002), 0, Y, FZ + 0.02);
  const door = union(S(union(cz(0.262, 0.028, 0.01), move(cz(R - 0.012, 0.045, 0.012), 0, 0, -0.06)), STEEL), S(union(tooth(0.235, 0.028, 0.05), move(cz(0.085, 0.02, 0.008), 0, 0, 0.04)), HULL), C(cut(move(cz(0.2, 0.012, 0.005), 0, 0, 0.026), cz(0.172, 0.2, 0.002), 0.002), SIGNAL), S(turn(around(4, limb([0, 0.045, 0], [0.16, 0.045, 0], 0.0155)), 90), DARK), S(turn(around(8, move(cyl(0.014, 0.02, 0.004), R - 0.055, -0.108, 0)), 90), DARK), glow(move(cz(0.03, 0.01, 0.004), 0, 0, 0.06), O, 1));
  return room('bulkheads', all(
    cell({ seed: 8, panel: '#737b83', base: '#535a61', stripe: O, floor: ['#6f7981', '#474f56'] }), put(dashes(30, 0.6, 0.05, '#e89a30', a => a > 184 && a < 292), HX, FZ),
    S(cut(block, bore, 0.006), '#6f7b85'), glow(clip(move(box(0.3, 0.3, 0.01, 0.002), 0, Y, FZ - 0.36), move(cz(R + 0.012, 0.8, 0.002), 0, Y, FZ), 0.001), '#dff0ff', 0.9), S(move(b3(0.3, 0.012, 0.34, 0, 0.003), 0, Y - R + 0.004, FZ - 0.19), STEEL),
    // the frame round the bore
    move(union(S(cut(cz(0.325, 0.045, 0.014), cz(0.262, 0.2, 0.004), 0.006), HULL), S(tooth(0.3, 0.036, 0.03, 8, 0), STEEL), C(cut(move(cz(0.275, 0.012, 0.003), 0, 0, 0.042), cz(0.256, 0.2, 0.002), 0.002), SIGNAL)), 0, Y, FZ + 0.01),
    // the door on its hinge
    S(union(...[Y - 0.13, Y + 0.13].map(y => move(cyl(0.045, 0.05, 0.01), HX + 0.035, y, FZ + 0.08))), DARK), limbS([HX + 0.035, Y - 0.2, FZ + 0.08], [HX + 0.035, Y + 0.2, FZ + 0.08], 0.024, STEEL), move(turn(union(move(door, -0.285, 0, 0.03), S(move(b3(0.2, 0.07, 0.04, -0.035, 0.008), -0.09, 0, 0.066), HULL)), 0, 58), HX + 0.035, Y, FZ + 0.08),
    // panels, rams and lights on the block
    ...[-1, 1].flatMap(s => [C(move(b3(0.24, 0.24, 0.03, 0.18, 0.01), s * 0.52, 0, FZ), SHELL), S(move(b3(0.2, 0.05, 0.034, 0.1, 0.006), s * 0.52, 0, FZ), DARK), glow(move(box(0.07, 0.01, 0.01, 0.003), s * 0.52, 0.27, FZ + 0.017), s < 0 ? O : '#ff5038', 1), put(beacon(O, 1.35), s * 0.4, FZ - 0.09, 0, 0.572), C(move(b3(0.3, 0.05, 0.16, 0.57, 0.012), s * 0.2, 0, FZ - 0.26), SHELL)]), S(move(cx(0.05, 0.26, 0.01), 0, 0.6, FZ - 0.09), STEEL),
    at('W', union(S(b3(0.11, 0.2, 0.07, 0, 0.01), HULL), move(turn(display(0.08, 0.055, '#6a3b08', 0.45, [O, 1, dot(0, 0, 0.016)]), -40), 0, 0.2, 0.03)), -0.03, 0, 0.05), put(kase(0.19, 0.11, 0.12, '#7f8b92'), -0.57, 0.27, 64), put(kase(0.15, 0.08, 0.1, SIGNAL), 0.57, 0.3, -58)), { pools: [[-0.4, 0.66, FZ + 0.12, 0.72, 1.3, O], [0.4, 0.66, FZ + 0.12, 0.72, 1.3, O], [0, 0.34, FZ + 0.08, 0.72, 1.5, '#dff0ff']], dim: 0.95 });
};

/** Pulse cannon: it has been fired twice, both times by accident. */
const battery = (): Model => {
  const M = '#ff4fa3', PX = 0.13, PZ = -0.1, ring = (x: number, R: number, r: number) => move(turn(torus(R, r), 0, 0, 90), x, 0, 0);
  // built along +x: drum, coils, three-pronged muzzle
  const gun = union(C(union(move(cx(0.135, 0.1, 0.03), -0.17, 0, 0), move(cx(0.1, 0.07, 0.02), 0, 0, 0)), SHELL), S(union(move(cx(0.142, 0.018, 0.006), -0.12, 0, 0), move(cx(0.142, 0.018, 0.006), -0.22, 0, 0), limb([-0.3, 0, 0], [0.42, 0, 0], 0.042, 0.036), move(cx(0.07, 0.03, 0.01), -0.285, 0, 0)), DARK), C(move(b3(0.26, 0.05, 0.08, 0.085, 0.014), -0.06, 0, 0), SIGNAL), ...[0, 1, 2, 3].map(i => glow(ring(0.115 + i * 0.075, 0.066 - i * 0.004, 0.021), i === 3 ? '#ffc0de' : M, 1)), S(union(...[0, 1, 2, 3, 4].map(i => move(cx(0.092 - i * 0.005, 0.012, 0.003), 0.077 + i * 0.075, 0, 0))), STEEL),
    S(turn(around(3, tube([[0.055, 0.36, 0], [0.095, 0.43, 0], [0.09, 0.53, 0], [0.055, 0.585, 0]], [0.022, 0.024, 0.02, 0.012], 0.02), 90), 0, 0, -90), HULL), glow(ball([0.485, 0, 0], 0.034), '#ffd0e6', 1), ...[-1, 1].map(s => glow(move(box(0.07, 0.012, 0.006, 0.003), -0.17, 0.02, s * 0.134), M, 1)));
  const mount = union(S(union(lathe([[0.29, 0], [0.29, 0.03], [0.24, 0.05]], 0.006), move(cyl(0.17, 0.02, 0.008), 0, 0.065, 0)), HULL), S(around(12, move(b3(0.03, 0.02, 0.03, 0.03), 0.265, 0, 0)), DARK)), yoke = union(...[-1, 1].map(s => union(C(move(slab([[-0.13, 0.06], [0.11, 0.06], [0.05, 0.35], [-0.05, 0.35]], 0.022, 0.01), 0, 0, s * 0.185), SIGNAL), S(move(cz(0.05, 0.035, 0.008), 0, 0.3, s * 0.185), DARK))));
  return room('battery', all(
    cell({ seed: 9, panel: '#746c7a', base: '#504b57', stripe: M, floor: ['#67626f', '#433f4a'] }), put(dashes(24, 0.4, 0.045, '#d0598f', a => a < 40 || a > 185), PX, PZ),
    put(mount, PX, PZ), put(yoke, PX, PZ, 160), put(grow(turn(gun, 0, 0, 15), 1.14), PX, PZ, 160, 0.31),
    // the capacitors, all in a row, and what connects them
    ...[-0.24, -0.08, 0.08, 0.24].map((u, i) => at('R', union(S(union(lathe([[0.07, 0], [0.07, 0.03], [0.055, 0.04]], 0.004), move(lathe([[0.055, 0], [0.065, 0.01], [0.065, 0.04], [0.03, 0.055]], 0.004), 0, 0.31, 0)), DARK), C(move(cyl(0.056, 0.14, 0.006), 0, 0.175, 0), SHELL), glow(move(box(0.011, 0.105 - i * 0.018, 0.008, 0.003), 0, 0.165 - i * 0.018, 0.055), M, 1)), u, 0, 0.09)), at('R', pipe([[-0.24, 0.38, 0], [0.24, 0.38, 0]], 0.019, STEEL, STEEL), 0, 0, 0.09),
    ...[0, 1, 2].map(i => cable([[0.28 - i * 0.03, 0.02, -0.34 - i * 0.02], [0.24 - i * 0.02, 0.016, -0.28], [0.22 - i * 0.03, 0.03, -0.2]], i === 1 ? SIGNAL : RUBBER, 0.017)),
    put(union(S(b3(0.07, 0.13, 0.07), DARK), C(profile([[-0.06, 0.12], [0.06, 0.12], [0.06, 0.14], [-0.06, 0.2]], 0.2), SHELL), move(turn(display(0.17, 0.1, '#5c1338', 0.5, [M, 1, turn(move(torus(0.034, 0.0075), 0, 0.006, 0), 90)], ['#ffe0ef', 1, dot(0, 0, 0.012)]), -63), 0, 0.176, 0.002)), 0.5, 0.2, 216), at('W', rack(0.2, 0.25, M, 8), 0.14), put(kase(0.2, 0.1, 0.13, '#7f8b92'), -0.56, 0.25, 62), beaconAt('W', 0.3, M)), { pools: [[-0.22, 0.42, -0.24, 0.68, 1.5, M], [0.38, 0.24, -0.42, 0.6, 1.2, M], [0.1, 0.5, 0.1, 0.7, 0.5, '#ffd9ea']], dim: 0.92 });
};
const beaconAt = (side: Side, u: number, color: string): Shape => at(side, beacon(color, 1.1), u, HIGH + 0.0, -0.03);

/** Diplomatic suite: no two of our guests bend in the same places. */
const guesthouse = (): Model => {
  const P = '#ffb39a', TX = 0.03, TZ = -0.24, soft = (s: Shape, c: string) => C(s, c, 'cloth');
  const lightTable = union(S(lathe([[0.1, 0], [0.09, 0.02], [0.05, 0.06], [0.06, 0.11], [0.14, 0.135]], 0.005), '#6a5560'), C(move(cut(cyl(0.18, 0.018, 0.008), move(cyl(0.155, 0.02, 0.002), 0, 0.022, 0), 0.003), 0, 0.15, 0), SHELL), glow(move(cyl(0.157, 0.006, 0.001), 0, 0.158, 0), '#ffbf9e', 0.42), glow(move(union(cut(cyl(0.112, 0.006, 0.001), cyl(0.09, 0.1, 0.001), 0.001), cyl(0.034, 0.006, 0.001)), 0, 0.164, 0), '#fff3e4', 0.7), ...[0, 1, 2].map(i => glow(ball([cos(i * 2.1) * 0.05, 0.235 + i * 0.04, sin(i * 2.1) * 0.05], 0.02 - i * 0.003), '#ffe9d6', 1)));
  // for something soft and enormous; for somebody tall who stoops; for six limbs; for our own; for the very small
  const mound = soft(blend(0.05, move(ellipsoid(0.2, 0.09, 0.17), 0, 0.055, 0), move(ellipsoid(0.17, 0.12, 0.07), 0, 0.12, -0.11)), '#8a7596'), perch = union(S(union(cyl(0.08, 0.012, 0.005), limb([0, 0, 0], [0, 0.4, 0], 0.016), limb([-0.05, 0.12, 0.05], [0.05, 0.12, 0.05], 0.012), limb([0, 0.12, 0], [0, 0.12, 0.05], 0.012)), '#c7b9a6'), soft(union(move(turn(limb([-0.09, 0, 0], [0.09, 0, 0], 0.03), 8), 0, 0.26, 0.015), move(box(0.075, 0.05, 0.02, 0.018), 0, 0.41, -0.012)), '#4f7f8c'));
  const saddle = union(soft(blend(0.03, move(cx(0.075, 0.17, 0.05), 0, 0.12, 0), move(ellipsoid(0.06, 0.05, 0.08), -0.15, 0.17, 0), move(ellipsoid(0.06, 0.05, 0.08), 0.15, 0.17, 0)), '#d08a3e'), S(union(...[-1, 1].map(s => move(b3(0.03, 0.1, 0.16, 0, 0.01), s * 0.1, 0, 0))), '#6a5560')), chair = union(S(union(cyl(0.065, 0.01, 0.005), limb([0, 0, 0], [0, 0.09, 0], 0.017)), '#c7b9a6'), soft(blend(0.018, move(box(0.07, 0.026, 0.068, 0.02), 0, 0.115, 0), move(turn(box(0.066, 0.085, 0.022, 0.02), -12), 0, 0.2, -0.066)), '#c2543c'));
  const fin = (h: number) => C(move(b3(0.026, h, 0.07, 0, 0.008), 0, 0, 0.04), '#e6d6c8');
  return room('guesthouse', all(
    cell({ seed: 10, panel: '#a98a86', base: '#6e5359', stripe: '#e8c08a', edge: '#b9a79a', ribs: '#6a5560', floorOf: 'plaster', floor: ['#80616f', '#54404a'] }), put(ringOn(0.29, 0.022, '#c99a80'), TX, TZ), put(clip(ringOn(0.57, 0.022, '#c99a80'), field((x, _y, z) => hx(x + TX, z + TZ) - IN + 0.02, everywhere), 0.001), TX, TZ),
    put(lightTable, TX, TZ), put(grow(mound, 1.12), -0.39, -0.34, 55), put(grow(perch, 1.1), 0.02, -0.62, 0), put(grow(saddle, 1.15), 0.42, -0.36, -62), put(grow(chair, 1.25), 0.58, -0.0, -78), put(union(soft(b3(0.17, 0.05, 0.13, 0, 0.024), '#4f7f8c'), soft(move(b3(0.09, 0.045, 0.11, 0.045, 0.02), 0.03, 0, -0.005), '#e0b06a')), -0.58, 0.1, 70),
    // tall lights between fins, all the way round
    ...(['L', 'R'] as Side[]).flatMap((s, k) => [-0.3, 0, 0.3].flatMap(u => [at(s, fin(k ? 0.46 - u * 0.25 : 0.46 + u * 0.25), u - 0.06), at(s, fin(k ? 0.46 - u * 0.25 : 0.46 + u * 0.25), u + 0.06), at(s, glow(move(b3(0.056, 0.34, 0.014, 0.05, 0.003), 0, 0, 0.014), P, 0.7), u)])), at('W', glow(b3(0.056, 0.22, 0.014, 0.05, 0.003), P, 0.7), 0.28, 0, 0.014), at('E', glow(b3(0.056, 0.22, 0.014, 0.05, 0.003), P, 0.7), -0.28, 0, 0.014),
    // air for those who breathe something else
    put(union(C(blend(0.01, move(cyl(0.05, 0.1, 0.03), 0, 0.11, 0), move(cyl(0.024, 0.02, 0.006), 0, 0.225, 0)), '#e6d6c8'), S(move(torus(0.05, 0.009), 0, 0.11, 0), '#6a5560'), glow(move(box(0.011, 0.03, 0.008, 0.003), 0, 0.15, 0.047), '#9fe8c0', 1)), 0.57, 0.24, -40)), { pools: [[TX, 0.32, TZ, 0.62, 1.5, P], [-0.38, 0.3, -0.5, 0.6, 1.1, P], [0.38, 0.3, -0.5, 0.6, 1.1, P]], dim: 0.95, tris: 5200 });
};

/** Address computer: a tank of darkness, and in it every gate we can hear. */
const archive = (): Model => {
  const I = '#6f7dff', GOLD = '#ffd27a', CY = 0.42, Z = -0.17, R = 0.25, N = 38, q = rand(77);
  const dots = Array.from({ length: N }, (_, i): V3 => { const y = 1 - (2 * (i + 0.5)) / N, a = i * 2.399963, r = sqrt(1 - y * y), k = R * (0.72 + 0.28 * q()); return [cos(a) * r * k, y * k, sin(a) * r * k]; }), far = (a: V3, b: V3) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const links = new Set<string>(); dots.forEach((p, i) => { const by = dots.map((d, j) => [far(p, d), j]).sort((a, b) => a[0] - b[0]); links.add([i, by[1][1]].sort((a, b) => a - b).join()); if (i % 2) links.add([i, by[2][1]].sort((a, b) => a - b).join()); });
  const map = move(union(glow(union(...[...links].map(l => { const [a, b] = l.split(',').map(Number); return limb(dots[a], dots[b], 0.0078); })), '#6a7bff', 0.75), glow(union(...dots.filter((_, i) => i % 5).map((d, i) => ball(d, 0.0155 + 0.004 * hash(i, 3)))), '#dfe4ff', 1), glow(union(...dots.filter((_, i) => i % 5 === 0).map(d => ball(d, 0.021))), GOLD, 1), glow(ball([0.02, -0.01, 0.03], 0.034), '#5fe0d2', 1)), 0, CY, 0);
  const tank = union(S(lathe([[0.33, 0], [0.33, 0.05], [0.295, 0.075], [0.295, 0.12], [0.28, 0.14]], 0.005), '#4a5278'), glow(move(torus(0.301, 0.012), 0, 0.098, 0), I, 1), move(vial(0.28, 0.52, '#1b2358', 0.37, '#4a5278'), 0, 0.13, 0), glow(move(torus(0.281, 0.0105), 0, 0.665, 0), I, 0.7));
  const desk = (w: number) => deck(w, ['#1a1f55', '#9aa6ff', GOLD], '#7079a0');
  return room('archive', all(
    cell({ seed: 11, panel: '#454e78', base: '#333a58', stripe: '#5564d8', edge: '#737c9c', ribs: '#3f4666', floor: ['#454d6e', '#2f3650'] }), put(ringOn(0.4, 0.022, '#5564d8'), 0, Z),
    put(tank, 0, Z), put(map, 0, Z), put(desk(0.34), -0.66, 0.04, 68), put(desk(0.34), 0.66, 0.04, -68), put(seat('#a9b1d6'), -0.4, 0.17, 248), put(seat('#a9b1d6'), 0.4, 0.17, 112),
    ...[-0.33, -0.12, 0.09, 0.3].map((u, i) => at('L', rack(0.175, 0.4, i % 2 ? GOLD : '#8a96ff', i + 11, '#343b5e'), u)), ...[-0.3, -0.09, 0.12, 0.33].map((u, i) => at('R', rack(0.175, 0.4, i % 2 ? '#8a96ff' : GOLD, i + 21, '#343b5e'), u)),
    ...[-1, 1].map(s => cable([[s * 0.32, 0.015, Z], [s * 0.4, 0.013, -0.28], [s * 0.46, 0.013, -0.42]], '#565e80', 0.018))), { pools: [[0, 0.36, Z + 0.22, 0.75, 1.5, I], [-0.45, 0.3, -0.4, 0.5, 0.8, I], [0.45, 0.3, -0.4, 0.5, 0.8, I], [0, 0.12, Z + 0.35, 0.4, 0.5, GOLD]], dim: 0.78, tris: 6500 });
};

/** Training hall: a gate made of plywood shapes in steel and foam, and things that shoot paint. */
const drill = (): Model => {
  const G = '#b4ff4a', K = 0.6, arch = (o: [number, number][]) => o.map(([x, y]): [number, number] => [x * K, y * K]), gate = union(C(cut(slab(arch(OUTER), 0.05, 0.01), slab(arch(INNER.map(([x, y]) => [x, y === 0 ? -0.2 : y])), 0.3, 0.004), 0.004), '#dfe3da'), glow(clip(field((x, y, z) => max(abs(ringD(x / K, y / K) * K) - 0.0105, abs(z) - 0.059), [0, 0.27, 0, 0.5]), field((_x, y) => 0.02 - y, [0, 0.4, 0, 0.6])), G, 1), S(union(...[-1, 1].flatMap(s => [limb([s * 0.3, 0.02, 0], [s * 0.36, 0.02, -0.2], 0.014), limb([s * 0.22, 0.4, -0.03], [s * 0.36, 0.02, -0.2], 0.014), move(b3(0.13, 0.03, 0.2), s * 0.3, 0, -0.03)])), DARK));
  const drone = (s: number): Shape => union(C(blend(0.008, move(ellipsoid(0.06 * s, 0.042 * s, 0.06 * s), 0, 0, 0), move(cyl(0.075 * s, 0.009, 0.006), 0, 0, 0)), '#4d565b'), S(union(...[0, 120, 240].map(a => limb([cos((a * PI) / 180) * 0.05 * s, 0.01, sin((a * PI) / 180) * 0.05 * s], [cos((a * PI) / 180) * 0.105 * s, 0.035 * s, sin((a * PI) / 180) * 0.105 * s], 0.0105))), STEEL), glow(move(sphere(0.024 * s), 0, 0.002, 0.05 * s), G, 1), glow(move(cyl(0.024 * s, 0.008, 0.003), 0, 0.04 * s, 0), G, 1)), mat = union(C(b3(0.72, 0.02, 0.56, -0.004, 0.004), '#3d7f78', 'cloth'), C(b3(0.62, 0.024, 0.46, -0.004, 0.004), '#4f978e', 'cloth'), C(put(cut(cyl(0.17, 0.014, 0.001), cyl(0.145, 0.1, 0.001), 0.001), 0, 0, 0, 0.01), '#d8e6cf', 'cloth'));
  // a figure that swings up from the floor
  const dummy = union(S(b3(0.14, 0.03, 0.09), DARK), C(move(slab([[-0.05, 0], [0.05, 0], [0.08, 0.19], [0.035, 0.22], [0.036, 0.28], [0, 0.305], [-0.036, 0.28], [-0.035, 0.22], [-0.08, 0.19]], 0.014, 0.003), 0, 0.03, 0), '#e4e7de'), glow(move(union(turn(torus(0.036, 0.0085), 90), dot(0, 0, 0.014)), 0, 0.165, 0.014), G, 1));
  return room('drill', all(
    cell({ seed: 12, panel: '#788a76', base: '#55635a', stripe: '#a9cf5a', floorOf: 'plaster', floor: ['#7a867f', '#4d5852'] }),
    put(gate, 0, -0.4), put(mat, 0, 0.0),
    put(drone(1.5), -0.43, -0.22, 35, 0.44), put(drone(1.5), 0.42, -0.14, -30, 0.36), put(drone(1.25), 0.06, -0.1, 8, 0.56), put(dummy, -0.62, -0.05, 60), put(dummy, 0.63, 0.12, -62), put(dummy, 0.52, -0.42, -34),
    // cover to hide behind, and a rack
    put(C(b3(0.24, 0.13, 0.07, 0, 0.022), '#c98a35', 'cloth'), -0.5, 0.26, 58), put(C(b3(0.13, 0.13, 0.13, 0, 0.022), '#c98a35', 'cloth'), -0.6, 0.12, 20), at('L', union(S(union(b3(0.34, 0.03, 0.06), b3(0.34, 0.02, 0.03, 0.2)), DARK), ...[-0.12, -0.04, 0.04, 0.12].map(x => C(union(move(turn(b3(0.026, 0.25, 0.036, 0, 0.006), -5), x, 0.02, 0.02)), x < 0 ? '#d8dbd2' : '#c98a35'))), -0.14, 0, 0.05), strip('L', 0.24, 0.24, '#f1ffdf'), strip('R', -0.24, 0.24, '#f1ffdf'), strip('R', 0.27, 0.2, '#f1ffdf')), { pools: [[0, 0.3, -0.26, 0.6, 1.2, G], [-0.42, 0.4, -0.16, 0.42, 0.9, G], [0.43, 0.32, -0.08, 0.42, 0.9, G], [0, 0.6, -0.1, 0.8, 0.5, '#f1ffdf']], dim: 0.95 });
};
/** Distance to the line halfway between the outer and the inner edge of our gate. */
const MIDLINE: [number, number][] = OUTER.map(([x, y], i) => { const [a, b] = INNER[i]; return [(x + a) / 2, y === 0 ? -0.05 : (y + b) / 2]; });
const ringD = (px: number, py: number): number => { let d = 9; for (let i = 0; i < MIDLINE.length - 1; i++) { const [ax, ay] = MIDLINE[i], [bx, by] = MIDLINE[i + 1], ex = bx - ax, ey = by - ay, t = clamp(((px - ax) * ex + (py - ay) * ey) / (ex * ex + ey * ey || 1)); d = min(d, hypot(px - ax - ex * t, py - ay - ey * t)); } return d; };

/** Second control room: three steps down to a window on the gate. */
const secondConsole = (): Model => {
  const T = '#56e8dc', keys: [string, string, string] = ['#143f45', '#7ff5ea', '#ffb04f'], A = 0.4;
  // what you see through it: the chamber full of light, and our gate, dark, half in each pane
  const pane = (side: number): Shape => { const half = (o: [number, number][], hz: number) => clip(move(slab(o.map(([x, y]): [number, number] => [x * A, y * A]), hz, 0.002), side * 0.36, -0.19, 0), box(0.36, 0.21, 0.1, 0.001), 0.001); return union(glow(box(0.36, 0.21, 0.008, 0.002), '#2aa9a4', 0.55), glow(half(INNER, 0.013), '#c4fff6', 1), S(cut(half(OUTER, 0.019), half(INNER, 0.1), 0.001), '#20393d'), S(union(...[-0.225, 0.225].map(y => move(box(0.385, 0.022, 0.034, 0.005), 0, y, 0.004)), ...[-0.36, -0.02 * side, 0.36].map(x => move(box(0.0125, 0.22, 0.03, 0.003), x, 0, 0.004))), HULL)); };
  const step = (z: number, y: number) => field((x, py, pz) => max(pz - z - 0.12 * (1 - (x / 0.76) ** 2), y - py, py - 0.4), [0, 0, -0.5, 1.4]), row = (z: number, y: number, n: number, w: number, c: string): Shape => union(...Array.from({ length: n }, (_, i) => { const x = (i - (n - 1) / 2) * w * 1.06, a = -x * 48; return union(put(deck(w, keys, SHELL), x, z + 0.07 * (1 - (x / 0.5) ** 2), a, y), put(seat(c), x * 0.92, z + 0.235 + 0.05 * (1 - (x / 0.5) ** 2), 180 + a, y)); }));
  const inner = field((x, _y, z) => hx(x, z) - IN + 0.012, everywhere);
  return room('console', all(
    cell({ seed: 13, panel: '#5a7075', base: '#405357', stripe: '#35a79f', floor: ['#5f7074', '#3e4c50'], pit: clip(union(step(-0.02, -0.055), step(-0.36, -0.105)), inner), pitColor: '#4e5f64', bare: true, sign: T }),
    at('L', turn(pane(1), -12), 0.03, 0.4, 0.05), at('R', turn(pane(-1), -12), -0.03, 0.4, 0.05), S(union(limb([0, 0.18, -0.8], [0, 0.62, -0.88], 0.032)), HULL),
    // lit edges on the steps
    ...[[-0.02, 0.0], [-0.36, -0.052]].map(([z, y]) => glow(clip(field((x, py, pz) => max(abs(pz - z - 0.12 * (1 - (x / 0.76) ** 2) - 0.008) - 0.008, abs(py - y) - 0.008) * 0.9, [0, y, z, 0.9]), inner), T, 0.75)),
    row(-0.62, -0.105, 2, 0.3, '#a3b1b4'), row(-0.325, -0.055, 3, 0.3, SIGNAL),
    at('W', rack(0.22, 0.27, '#ffb04f', 14), 0.2, -0.05), at('E', rack(0.22, 0.27, '#ffb04f', 17), -0.2, -0.05), put(union(S(b3(0.05, 0.13, 0.05), DARK), C(b3(0.13, 0.02, 0.09, 0.13), SHELL), C(move(turn(limb([-0.03, 0, 0], [0.03, 0, 0], 0.013), 0, 20), 0, 0.165, 0), '#d8452f')), 0.63, 0.12, -50), put(kase(0.17, 0.09, 0.11, '#7f8b92'), -0.63, 0.14, 74)), { pools: [[-0.28, 0.4, -0.45, 0.85, 1.6, T], [0.28, 0.4, -0.45, 0.85, 1.6, T], [0, 0.4, -0.1, 0.7, 0.6, T]], dim: 0.9, low: -0.12, tris: 6000 });
};

/** Containment vault: things that came back with us and should not be touched. */
const strongroom = (): Model => {
  const Y = '#ffcf52', W = '#cfe0ea';
  const plinth = (h: number, r: number, lightC: string, g: number, dome: number, what: Shape): Shape => union(C(lathe([[r + 0.03, 0], [r + 0.03, 0.025], [r, 0.045], [r, h - 0.03], [r + 0.015, h - 0.02], [r + 0.015, h]], 0.003), '#a3adb3'), glow(move(torus(r + 0.004, 0.0105), 0, h + 0.004, 0), lightC, g), glow(clip(cut(union(move(cyl(r - 0.004, dome / 2, 0.003), 0, h + dome / 2, 0), move(stretch(sphere(r - 0.004), 1, 0.7, 1), 0, h + dome, 0)), union(move(cyl(r - 0.018, dome / 2 + 0.03, 0.003), 0, h + dome / 2 - 0.03, 0), move(stretch(sphere(r - 0.018), 1, 0.7, 1), 0, h + dome, 0)), 0.002), field((_x, _y, z) => z + r * 0.1, [0, h + dome / 2, -r / 2, r + dome])), lightC === Y ? '#a87a26' : '#4d6c7d', 0.4), move(what, 0, h, 0));
  // a knot without an end
  const knot = glow(move(turn(tube(Array.from({ length: 22 }, (_, i): V3 => { const t = (i * 2 * PI) / 21; return [(sin(t) + 2 * sin(2 * t)) * 0.027, (cos(t) - 2 * cos(2 * t)) * 0.027, -sin(3 * t) * 0.026]; }), 0.0145, 0.006), -24, 20), 0, 0.12, 0), '#ffd673', 0.6), relic = [C(move(chiselled(gem(0.035, 0.07, 4), 0.012, 20), 0, 0.075, 0), '#7d9488', 'bronze'), C(move(union(torus(0.032, 0.014), sphere(0.02)), 0, 0.045, 0), '#c07a4c', 'bronze'), C(union(b3(0.055, 0.04, 0.05, 0.005, 0.008), limb([0, 0.04, 0], [0.02, 0.11, 0], 0.012, 0.016)), '#8fa096', 'bronze'), C(move(lumpy(sphere(0.036), 0.012, 26), 0, 0.045, 0), '#a5879a', 'bronze')];
  // rows of deep drawers, each with its own lock
  const vault = (n: number, m: number): Shape => union(S(b3(n * 0.115 + 0.03, m * 0.105 + 0.03, 0.1, 0, 0.01), DARK), ...Array.from({ length: n * m }, (_, i) => { const x = ((i % n) - (n - 1) / 2) * 0.115, y = 0.068 + floor(i / n) * 0.105, open = i === (n === 6 ? 9 : 7), tag = hash(i, n + 3) > 0.72; return union(S(move(box(0.0505, 0.0455, open ? 0.085 : 0.018, 0.007), x, y, 0.05), hash(i, n) > 0.6 ? '#a7b1b7' : '#8c979e'), ...(open || tag ? [glow(move(box(0.026, 0.0105, 0.008, 0.002), x, y + 0.02, open ? 0.134 : 0.067), open ? '#ff5a3c' : Y, 0.9)] : [])); }));
  return room('strongroom', all(
    cell({ seed: 14, panel: '#565f66', base: '#3b4248', stripe: '#c79a3a', floor: ['#616a71', '#40484e'] }), put(ringOn(0.27, 0.05, '#c79a3a'), 0, -0.12),
    at('L', vault(6, 4), 0, 0, 0.05), at('R', vault(6, 4), 0, 0, 0.05),
    put(plinth(0.18, 0.14, Y, 1, 0.17, knot), 0, -0.12), put(plinth(0.14, 0.09, W, 0.8, 0.12, relic[0]), -0.41, -0.24), put(plinth(0.14, 0.09, W, 0.8, 0.12, relic[1]), 0.41, -0.24), put(plinth(0.14, 0.09, W, 0.8, 0.12, relic[2]), -0.56, 0.12), put(plinth(0.14, 0.09, W, 0.8, 0.12, relic[3]), 0.56, 0.12)), { pools: [[0, 0.34, -0.12, 0.72, 1.7, Y], [0, 0.12, 0.12, 0.45, 0.9, Y], [-0.5, 0.34, -0.1, 0.45, 0.6, W], [0.5, 0.34, -0.1, 0.45, 0.6, W]], dim: 0.88 });
};

/** Purge system: opens the gate chamber, and part of the base, to nothing at all. */
const sluice = (): Model => {
  const R = '#ff3a28', VX = -0.06, VZ = -0.2, Q = 0.35;
  const blades = around(9, move(turn(box(0.135, 0.008, 0.066, 0.004), 34, 0, 0), 0.195, 0, 0)), rim = union(S(cut(cyl(Q + 0.07, 0.03, 0.01), cyl(Q, 0.2, 0.004), 0.008), HULL), S(around(12, move(b3(0.05, 0.022, 0.05, 0.022, 0.006), Q + 0.036, 0, 0), 15), STEEL));
  const lever = union(S(b3(0.17, 0.15, 0.13, 0, 0.014), HULL), C(profile([[-0.07, 0.14], [0.07, 0.14], [0.07, 0.165], [-0.07, 0.2]], 0.19), '#e2b23a'), S(move(turn(b3(0.05, 0.016, 0.1, 0, 0.004), 14), 0, 0.178, 0), DARK), C(union(limb([0, 0.18, 0], [0, 0.3, 0.02], 0.0145), move(turn(limb([-0.034, 0, 0], [0.034, 0, 0], 0.0215), 0), 0, 0.31, 0.022)), '#e8341f'), S(union(...[-1, 1].map(s => tube([[s * 0.075, 0.17, 0.05], [s * 0.075, 0.36, 0.05], [s * 0.075, 0.38, -0.04], [s * 0.075, 0.19, -0.06]], 0.0095, 0.01)), limb([-0.075, 0.37, 0.045], [0.075, 0.37, 0.045], 0.0095), limb([-0.075, 0.38, -0.035], [0.075, 0.38, -0.035], 0.0095)), '#e2b23a'));
  return room('sluice', all(
    cell({ seed: 15, panel: '#836f6c', base: '#5b4e4d', stripe: R, floor: ['#6f6565', '#483f40'], bare: true, sign: R, pit: put(cyl(Q + 0.02, 0.5, 0.002), VX, VZ, 0, 0.3), deep: -0.19, pitColor: '#3a1512' }), put(dashes(20, 0.47, 0.065, '#e0ac30', a => a < 36 || a > 150), VX, VZ),
    put(rim, VX, VZ), glow(put(cyl(Q, 0.006, 0.002), VX, VZ, 0, -0.18), '#ff2a18', 0.85), S(put(blades, VX, VZ, 0, -0.045), STEEL), S(put(lathe([[0.085, -0.09], [0.085, 0.0], [0.05, 0.04], [0.02, 0.05]], 0.006), VX, VZ, 0, -0.03), HULL), C(put(torus(0.06, 0.0105), VX, VZ, 0, 0.002), SIGNAL), S(put(union(...[0, 1, 2].map(i => turn(b3(Q * 2, 0.02, 0.026, -0.14, 0.004), 0, i * 60 + 10))), VX, VZ), DARK),
    put(grow(lever, 1.22), 0.53, 0.1, -28),
    // ducts as wide as a man, and red lights
    at('L', union(S(tube([[-0.3, 0.02, 0.05], [-0.3, 0.44, 0.05], [0.26, 0.44, 0.05]], 0.082, 0.03), STEEL), S(union(move(cyl(0.095, 0.014, 0.005), -0.3, 0.14, 0.05), move(cyl(0.095, 0.014, 0.005), -0.3, 0.33, 0.05), move(cx(0.095, 0.014, 0.005), -0.12, 0.44, 0.05), move(cx(0.095, 0.014, 0.005), 0.1, 0.44, 0.05)), HULL)), 0, 0, 0.03), at('R', union(S(tube([[0.3, 0.02, 0.05], [0.3, 0.44, 0.05], [-0.26, 0.44, 0.05]], 0.082, 0.03), STEEL), S(union(move(cyl(0.095, 0.014, 0.005), 0.3, 0.14, 0.05), move(cyl(0.095, 0.014, 0.005), 0.3, 0.33, 0.05), move(cx(0.095, 0.014, 0.005), 0.12, 0.44, 0.05), move(cx(0.095, 0.014, 0.005), -0.1, 0.44, 0.05)), HULL)), 0, 0, 0.03),
    at('L', screen(0.2, 0.14, '#6a150c', 0.45, [R, 1, union(bar(0, 0.016, 0.026, 0.07), bar(0, -0.045, 0.026, 0.022))]), 0.04, 0.21, 0.03), at('R', screen(0.2, 0.14, '#6a150c', 0.45, [R, 1, union(bar(-0.01, 0.038, 0.14, 0.02), bar(-0.03, 0, 0.1, 0.02), bar(0, -0.038, 0.16, 0.02))]), -0.04, 0.21, 0.03),
    ...(['W', 'E'] as Side[]).map((s, i) => at(s, beacon(R, 1.7), i ? -0.2 : 0.2, HIGH + 0.0, -0.03)), put(beacon(R, 1.7), 0, -0.72, 0, 0.52), S(put(b3(0.08, 0.53, 0.08), 0, -0.76), HULL), put(union(S(b3(0.05, 0.2, 0.05), DARK), C(b3(0.1, 0.12, 0.03, 0.2, 0.01), '#e2b23a')), -0.62, 0.18, 60)), { pools: [[VX, 0.05, VZ, 0.62, 1.5, R], [-0.6, 0.5, -0.2, 0.66, 1.2, R], [0.6, 0.5, -0.2, 0.66, 1.2, R], [0, 0.66, -0.6, 0.6, 1.1, R]], dim: 0.88, low: -0.19 });
};

/** Alloy foundry: the only metal that will not melt in a pot, so it hangs between magnets. */
const foundry = (): Model => {
  const F = '#ff9438', X = -0.02, Z = -0.2, CY = 0.33;
  const claw = union(S(profileC([[0.37, 0], [0.37, 0.1], [0.355, 0.36], [0.27, 0.56], [0.13, 0.6], [0.13, 0.52], [0.22, 0.485], [0.275, 0.34], [0.28, 0.1], [0.24, 0.07], [0.24, 0]], 0.13), '#6b7882'), C(profileC([[0.38, 0.12], [0.366, 0.34], [0.345, 0.34], [0.36, 0.12]], 0.09), SIGNAL), S(union(move(turn(cyl(0.055, 0.03, 0.008), 0, 0, 90), 0.245, CY, 0), move(cyl(0.055, 0.025, 0.008), 0.15, 0.52, 0)), STEEL), ...[0, 1, 2].map(i => C(move(turn(torus(0.056, 0.0125), 0, 0, 90), 0.225 + i * 0.024, CY, 0), '#c8703c')));
  const mould = (hot: number): Shape => union(S(cut(b3(0.21, 0.06, 0.09, 0, 0.012), move(b3(0.17, 0.05, 0.056, 0.03, 0.01), 0, 0, 0), 0.004), DARK), hot > 0 ? glow(b3(0.166, 0.042, 0.052, 0, 0.006), hot > 1 ? '#ffd9a0' : '#ff6a1f', hot > 1 ? 1 : 0.8) : C(b3(0.166, 0.046, 0.052, 0, 0.008), '#6d8a7e', 'bronze'));
  return room('foundry', all(
    cell({ seed: 16, panel: '#7f6f65', base: '#574d4c', stripe: F, floor: ['#6d6562', '#463f3e'] }), put(dashes(24, 0.45, 0.05, '#e89a30', a => a < 28 || a > 160), X, Z),
    put(around(3, claw, 90), X, Z), S(put(union(lathe([[0.24, 0], [0.24, 0.025], [0.17, 0.05], [0.17, 0.11]], 0.005), move(torus(0.165, 0.018), 0, 0.115, 0)), X, Z), DARK), glow(put(cyl(0.155, 0.01, 0.003), X, Z, 0, 0.115), '#ff7a26', 0.9),
    // the metal: a slow, bright drop
    glow(move(lumpy(blend(0.05, stretch(sphere(0.108), 1.06, 0.94, 1.06), move(sphere(0.04), 0.02, -0.115, 0.01)), 0.014, 9, 3), X, CY, Z), '#fff1cf', 1), glow(union(ball([X + 0.13, CY + 0.05, Z + 0.06], 0.015), ball([X - 0.11, CY - 0.09, Z + 0.09], 0.012), ball([X + 0.06, CY + 0.14, Z + 0.07], 0.01)), '#ffe3ad', 1),
    // the way it goes afterwards
    ...[2, 1, 0].map((h, i) => put(mould(h), 0.55 - i * 0.012, -0.1 + i * 0.135, 4)), put(mould(0), -0.58, 0.17, 72), put(C(b3(0.17, 0.046, 0.056, 0, 0.012), '#6d8a7e', 'bronze'), -0.6, 0.02, 80), put(C(b3(0.17, 0.046, 0.056, 0, 0.012), '#94795c', 'bronze'), -0.6, 0.04, 66, 0.046),
    at('L', union(S(union(b3(0.3, 0.34, 0.16, 0, 0.014), move(b3(0.22, 0.1, 0.12, 0.34, 0.02), 0, 0, 0)), HULL), glow(union(...[0, 1, 2, 3].map(i => move(box(0.1, 0.0115, 0.008, 0.003), 0, 0.1 + i * 0.05, 0.081))), F, 0.95), S(tube([[0, 0.42, 0], [0, 0.55, 0], [0.16, 0.6, 0.06]], 0.045, 0.03), STEEL)), -0.1, 0, 0.09), at('R', union(...[-0.16, 0.02, 0.2].map(u => union(S(move(cyl(0.075, 0.17, 0.02), u, 0.17, 0), '#7a6f66'), S(union(move(cyl(0.08, 0.012, 0.004), u, 0.1, 0), move(cyl(0.08, 0.012, 0.004), u, 0.27, 0)), DARK), C(move(cyl(0.022, 0.02, 0.004), u, 0.355, 0), SIGNAL)))), 0.0, 0, 0.09), at('R', pipe([[-0.16, 0.37, 0], [-0.16, 0.43, 0], [0.2, 0.43, 0], [0.2, 0.37, 0]], 0.0185, '#c8703c', '#c8703c'), 0, 0, 0.09),
    put(union(S(b3(0.13, 0.02, 0.05, 0.14), STEEL), C(b3(0.05, 0.15, 0.05), '#4d565b')), -0.46, 0.33, 40)), { pools: [[X, CY + 0.02, Z + 0.1, 0.95, 1.8, F], [X, CY + 0.3, Z, 0.8, 1.2, F], [0.55, 0.16, -0.1, 0.32, 0.9, F]], dim: 0.88 });
};
/** An outline of [distance from the middle, y] points, w thick, standing on the +x side. */
const profileC = (ry: [number, number][], w: number): Shape => slab(ry, w / 2, 0.012);

/** Memorial deck: one light for each of us who did not come back. There is room for more. */
const loft = (): Model => {
  const W = '#ffd9a6', N = '#5f86d8', U = 0.08, V = 0.125, inPane = (s: Shape) => clip(s, box(0.355, 0.2, 0.1, 0.001), 0.001);
  // the plateau at night, with the telescopes on it
  const telescope = (x: number, y: number, k: number): Shape => union(limb([x, y, 0.012], [x, y + 0.07 * k, 0.012], 0.0105), move(turn(stretch(sphere(0.05 * k), 1, 0.34, 0.5), 0, 0, -32), x, y + 0.08 * k, 0.01));
  const night = union(glow(box(0.36, 0.21, 0.008, 0.002), '#1f3778', 0.5), glow(inPane(turn(move(box(0.45, 0.05, 0.019, 0.001), 0, 0.055, 0), 0, 0, 10)), '#4468bd', 0.6), glow(inPane(union(...[[-0.29, 0.14, 11], [-0.2, 0.08, 8], [-0.24, 0.0, 8], [-0.1, 0.15, 9], [-0.03, 0.03, 12], [0.06, 0.12, 8], [0.19, 0.16, 11], [0.21, 0.03, 9], [0.3, 0.1, 8], [0.31, -0.05, 9], [-0.12, -0.04, 7]].map(([x, y, r]) => dot(x, y, r / 1000)))), '#eef3ff', 1), C(inPane(union(move(box(0.4, 0.045, 0.03, 0.001), 0, -0.175, 0), move(box(0.13, 0.03, 0.03, 0.001), 0.27, -0.125, 0), telescope(-0.2, -0.14, 1.5), telescope(0.02, -0.14, 1.2), telescope(0.25, -0.1, 1.1))), '#10172a'));
  const wall = (n: number, m: number, from: number): Shape => union(S(b3(n * U + 0.05, m * V + 0.04, 0.03, 0, 0.004), '#454b5c'), ...[true, false].map(on => { const all = Array.from({ length: n * m }, (_, i) => i).filter(i => i + from < 34 === on).map(i => move(box(0.0135, 0.041, 0.014, 0.001), ((i % n) - (n - 1) / 2) * U, 0.082 + floor(i / n) * V, 0.034)); return !all.length ? null : on ? C(union(...all), W, 'plaster', { glow: 1, fine: 0.5 }) : S(union(...all), '#6d7488'); }).filter((x): x is Shape => !!x));
  return room('loft', all(
    cell({ seed: 17, panel: '#475066', base: '#363c4e', stripe: '#59617a', edge: '#6d7488', ribs: '#3c4252', floorOf: 'plaster', floor: ['#414859', '#2f3543'], sign: W }),
    at('L', turn(wall(9, 4, 0), -11), -0.03, 0, 0.09), at('W', wall(4, 2, 30), 0.26, 0, 0.004),
    at('R', turn(union(move(night, 0, 0.3, 0.01), S(cut(move(box(0.4, 0.25, 0.045, 0.012), 0, 0.3, 0.01), move(box(0.355, 0.205, 0.2, 0.01), 0, 0.3, 0), 0.006), '#4a5164'), S(move(box(0.011, 0.21, 0.02, 0.004), 0.12, 0.3, 0.02), '#4a5164')), -12), 0.02, 0, 0.1),
    // one long bench, and a step to put things on
    ...[[-0.08, -0.14], [0.02, 0.09]].map(([x, z]) => put(union(C(b3(0.56, 0.04, 0.13, 0.075, 0.006), '#a89d8e'), S(union(...[-0.2, 0.2].map(x => move(b3(0.05, 0.08, 0.1), x, 0, 0))), '#5a6277')), x, z, 30)), at('L', S(b3(0.62, 0.035, 0.1, 0, 0.008), '#4a5164'), -0.02, 0, 0.15),
    ...[[-0.2, '#c65b34'], [-0.02, '#e8e2d2'], [0.12, '#6f8f84']].map(([u, c], i) => at('L', C(i === 1 ? blend(0.01, move(sphere(0.035), 0, 0.035, 0), move(torus(0.032, 0.008), 0, 0.012, 0)) : b3(0.045, 0.022, 0.035, 0, 0.006), c as string), u as number, 0.035, 0.16)), at('E', C(move(b3(0.16, 0.06, 0.1, 0, 0.012), 0, 0, 0.05), '#5a6070'), -0.12)), { pools: [[-0.3, 0.26, -0.44, 0.7, 1.35, W], [-0.6, 0.2, -0.15, 0.45, 0.8, W], [-0.1, 0.4, -0.1, 0.7, 0.8, W], [0.3, 0.36, -0.36, 0.9, 1.6, N]], dim: 0.8, tris: 6000 });
};

// ---- cells that are not rooms yet ----------------------------------------------------------------------------
/** Bare rock: the same cell before anybody built in it. */
const cavern = (color: string, dark: string, ground: string, seed: number, floorOf: Surface = 'rock', bumps = 0.05): Shape => {
  const nw = pot('rock', color, dark), ng = pot(floorOf, ground), kr = paint(sphere(1), 'rock', '#808080', { vary: 0 }), kf = paint(sphere(1), floorOf, '#808080', { vary: 0 });
  return { ...field((x, y, z) => { const f = hx(x, z), c = f > IN - 0.1 ? facets(x * 5.2 + seed, y * 4.6, z * 5.2) : 0.5, t = topAt(z) - 0.005, a = soft(max(f - OUT + 0.004 + c * 0.015, IN + 0.02 - bumps + c * bumps * 1.6 - bumps * 0.8 * clamp(1 - y / 0.2) - f), max((y - t - 0.03 + c * 0.06) * 0.75, BASE - y), 0.006); return min(a * 0.7, max(f - OUT + 0.012, y - 0.008 - 0.008 * noise(x * 4 + seed, 0, z * 4), BASE - y)); }, everywhere), m: (x, y, z, m) => { const w = hx(x, z) > IN - 0.07 && y > 0.016 || hx(x, z) > MID; (w ? kr : kf).m(x, y, z, m); dip(m, w ? nw : ng); const i = floor(x / 0.2 + 50.5) + floor(z / 0.2 + 50.5); m.r = m.g = w ? 0.7 : i % 2 ? 0.55 : 0.45; } };
};
/** Free to build: a hole in the rock, and light to work by. */
const empty = (): Model => {
  const L = '#ffe2a8', bolt = (side: Side, u: number, y: number, off = 0.03) => at(side, union(S(box(0.034, 0.034, 0.009, 0.004), '#7b868c'), S(move(cz(0.0125, 0.014, 0.004), 0, 0, 0.012), DARK)), u, y, off);
  const reel = union(S(union(...[-1, 1].map(s => move(cz(0.095, 0.011, 0.004), 0, 0.095, s * 0.055))), '#7b868c'), C(move(cz(0.066, 0.045, 0.006), 0, 0.095, 0), SIGNAL), S(move(cz(0.02, 0.075, 0.004), 0, 0.095, 0), DARK));
  // the first rib, set up by itself to see whether it fits
  const rib = S(union(limb([-0.5, 0, -0.5], [-0.47, 0.42, -0.52], 0.026), limb([0.5, 0, -0.5], [0.47, 0.42, -0.52], 0.026), tube([[-0.47, 0.42, -0.52], [-0.3, 0.52, -0.54], [0.3, 0.52, -0.54], [0.47, 0.42, -0.52]], 0.026, 0.02), ...[-0.5, 0.5].map(x => move(b3(0.11, 0.022, 0.11, 0, 0.005), x, 0, -0.5))), '#6f7c84');
  return room('empty', all(
    cavern('#7c6a5d', '#5a4d46', '#75675c', 3), rib, put(flood(0.34, '#fff0cf', 1.15), -0.4, -0.12, 58), put(flood(0.34, '#fff0cf', 1.15), 0.47, -0.05, -48),
    ...[[-0.25, 0.25], [0.1, 0.18], [0.3, 0.27]].flatMap(([u, y]) => [bolt('L', u, y, 0.055), bolt('R', -u, y, 0.055)]), put(reel, 0.52, 0.22, 40), put(kase(0.21, 0.1, 0.13, SHELL), -0.56, 0.2, 66), put(kase(0.14, 0.07, 0.1, '#7f8b92'), -0.565, 0.2, 58, 0.105),
    cable([[-0.4, 0.014, -0.1], [-0.2, 0.012, 0.05], [0.1, 0.012, 0.0], [0.3, 0.012, 0.1], [0.45, 0.014, 0.2]], SIGNAL, 0.011),
    // survey pins with little lights, where the walls will come
    ...[[-0.2, -0.42], [0.2, -0.42], [-0.2, 0.18], [0.2, 0.18]].map(([x, z]) => put(union(S(limb([0, 0, 0], [0, 0.07, 0], 0.0095), '#7b868c'), glow(ball([0, 0.08, 0], 0.0135), SIGNAL, 1)), x, z)), ...[[0.62, -0.28, 0.07], [0.66, -0.16, 0.045], [-0.6, -0.33, 0.06], [0.1, -0.72, 0.075]].map(([x, z, r], i) => C(put(chiselled(stretch(sphere(r), 1.1, 0.8, 1), r * 0.4, 1.1 / r, i), x, z, 0, r * 0.4), '#7c6a5d', 'rock'))), { pools: [[-0.24, 0.3, -0.06, 0.78, 1.5, L], [0.3, 0.3, 0.0, 0.78, 1.5, L], [0, 0.42, -0.4, 0.6, 0.8, L]], dim: 0.8, tris: 3800 });
};
/** The outer ring: no power since the collapse of 1983. The hatch is shut, and the cold has come in. */
const flooded = (): Model => {
  const S1 = '#5b6b76', S2 = '#3f4c56', FR = '#c3d3dc';
  const hatch = union(net(S(lathe([[0.4, 0], [0.4, 0.04], [0.35, 0.06]], 0.004), S2)), net(S(move(cyl(0.325, 0.04, 0.006), 0, 0.05, 0), S1)), C(move(cut(cyl(0.305, 0.012, 0.002), cyl(0.28, 0.1, 0.001), 0.001), 0, 0.09, 0), '#a3694a'), S(around(8, move(b3(0.12, 0.062, 0.075, 0.045, 0.004), 0.345, 0, 0), 22), '#73848f'), S(union(...[0, 1, 2].map(i => turn(b3(0.5, 0.045, 0.045, 0.08, 0.004), 0, i * 60 + 30)), move(cyl(0.1, 0.03, 0.006), 0, 0.12, 0)), '#73848f'), S(union(move(torus(0.066, 0.013), 0, 0.165, 0), limb([-0.06, 0.16, 0], [0.06, 0.16, 0], 0.011)), S2));
  const dead = (w: number): Shape => union(S(box(w / 2 + 0.012, 0.024, 0.014, 0.005), S2), C(move(box(w / 2, 0.013, 0.01, 0.003), 0, 0, 0.01), '#4a565e'));
  const icicles = (side: Side, n: number, seed: number, y: number): Shape => C(union(...Array.from({ length: n }, (_, i) => at(side, limb([0, y, 0], [0, y - 0.05 - 0.12 * hash(i, seed), 0], 0.02, 0.006), -0.38 + (0.76 * (i + hash(i, seed + 9) * 0.7)) / n, 0, 0.028))), '#d5e6ee', 'snow');
  return room('flooded', all(
    cell({ seed: 18, panel: '#4d5a64', base: '#3c4851', stripe: '#6b5d52', edge: '#66747d', ribs: S2, floorOf: 'snow', floor: ['#93a5af', '#7f929d'], bare: true, sign: '#39444d' }),
    put(grow(hatch, 0.9), 0, -0.13), at('L', dead(0.24), 0, 0.29, 0.014), at('R', turn(dead(0.24), 0, 0, -24), 0.05, 0.24, 0.03), icicles('L', 9, 3, 0.345), icicles('R', 9, 5, 0.345),
    // what came down
    S(union(limb([-0.68, 0.05, 0.05], [-0.34, 0.4, -0.52], 0.03), limb([0.68, 0.03, -0.08], [0.2, 0.36, -0.68], 0.03)), S1), ...[[-0.57, -0.02, 0.1], [-0.5, 0.17, 0.065], [-0.62, 0.17, 0.05], [0.57, -0.2, 0.1], [0.6, 0.02, 0.06], [0.4, 0.36, 0.05], [-0.36, -0.55, 0.08], [0.3, -0.6, 0.06]].map(([x, z, r], i) => C(put(chiselled(stretch(sphere(r), 1.15, 0.85, 1), r * 0.5, 1.1 / r, i + 5), x, z, 0, r * 0.35), '#5e5c5c', 'rock')),
    cable([[0.22, 0.46, -0.66], [0.3, 0.32, -0.5], [0.36, 0.16, -0.44], [0.42, 0.012, -0.3], [0.48, 0.012, 0.12]], RUBBER, 0.013), glow(at('W', move(box(0.011, 0.011, 0.012, 0.003), 0, 0, 0), 0.2, 0.2, 0.004), '#ff5038', 0.9)), { pools: [[0, 0.7, -0.1, 0.95, 0.42, '#a9d4ff'], [-0.72, 0.2, -0.2, 0.2, 0.6, '#ff5038']], dim: 0.75, tris: 5000, more: ([x, y, z], n, m) => { // frost lies on everything that faces up, and creeps over the walls from below
      if (m.w[STONE] > 0.9 && hx(x, z) > IN + 0.01) return; const k = clamp((n[1] - 0.35) * 1.6 + 0.35 * noise(x * 8, y * 8, z * 8)) * 0.62 + (hx(x, z) > IN - 0.03 && n[1] < 0.5 ? clamp(0.75 - y * 3.4 + 0.5 * noise(x * 7, y * 5, z * 7)) * 0.7 : 0); stain(m, rgb(FR), min(0.85, k)); } });
};
/** Give it a week: ribs, half the panels, and somebody welding. */
const building = (): Model => {
  const B = '#a9dcff', K = '#8f7340';
  const welder = union(S(union(b3(0.22, 0.045, 0.16, 0.02, 0.014), ...[-1, 1].map(s => move(b3(0.25, 0.05, 0.042, 0, 0.02), 0, 0, s * 0.085))), DARK), C(union(limb([-0.02, 0.08, 0], [-0.08, 0.27, 0.0], 0.032, 0.026), limb([-0.08, 0.27, 0], [0.1, 0.35, 0.0], 0.026, 0.02)), SIGNAL), S(union(move(cz(0.036, 0.04), -0.08, 0.27, 0), move(cz(0.04, 0.045), -0.02, 0.075, 0), limb([0.1, 0.35, 0], [0.165, 0.3, 0], 0.017)), HULL), C(move(b3(0.09, 0.06, 0.1, 0.065, 0.014), -0.07, 0, 0), SHELL), glow(ball([0.188, 0.288, 0], 0.03), '#f2fbff', 1));
  const panel = (n: number): Shape => union(...Array.from({ length: n }, (_, i) => put(C(b3(0.3, 0.022, 0.2, 0, 0.006), i % 3 === 1 ? '#b9c1c2' : SHELL), hash(i, 2) * 0.02, hash(i, 3) * 0.02, hash(i, 4) * 6 - 3, i * 0.026)));
  const frame = (w: number, h: number): Shape => S(union(...[-1, 0, 1].map(s => move(b3(0.03, h, 0.036, 0, 0.005), (s * w) / 2, 0, 0)), ...[0.02, 0.5, 0.97].map(t => b3(w, 0.028, 0.03, h * t - 0.014, 0.005))), '#7d8a92');
  return room('building', all(
    cavern('#6e5f55', '#50463f', '#64594f', 9),
    // floor grid going in over the rock, plates on the left half of it
    S(union(...[-0.45, -0.225, 0, 0.225, 0.45].map(x => move(b3(0.026, 0.026, 0.92, 0, 0.004), x, 0, -0.1)), ...[-0.5, -0.275, -0.05, 0.175].map(z => move(b3(0.98, 0.026, 0.026, 0, 0.004), 0, 0, z))), '#5a666e'), ...[[-1.5, -0.39], [-0.5, -0.39], [-1.5, -0.163], [-0.5, -0.163], [0.5, -0.39]].map(([i, z], k) => S(put(b3(0.215, 0.012, 0.215, 0.022, 0.004), i * 0.225, z), k % 2 ? '#4f5a61' : '#566169')),
    at('L', frame(0.72, 0.42), 0, 0, 0.06), at('R', frame(0.72, 0.42), 0, 0, 0.06), at('L', C(b3(0.34, 0.37, 0.022, 0.025, 0.008), SHELL), -0.18, 0, 0.085), at('L', C(b3(0.33, 0.17, 0.022, 0.025, 0.008), '#b9c1c2'), 0.18, 0, 0.085), at('R', C(b3(0.33, 0.17, 0.022, 0.025, 0.008), SHELL), -0.18, 0, 0.085), at('R', glow(limb([-0.01, 0.03, 0.105], [-0.01, 0.19, 0.105], 0.0085), '#ff9a4a', 0.9), 0),
    put(welder, 0.17, -0.3, 34), put(panel(5), -0.5, 0.14, 62), put(flood(0.36, '#fff0cf', 1.1), -0.25, 0.02, 205), put(kase(0.18, 0.09, 0.12, K), 0.55, 0.16, -50), put(union(C(cyl(0.045, 0.1, 0.02), '#c8452f'), S(move(cyl(0.018, 0.02, 0.005), 0, 0.115, 0), STEEL)), 0.6, 0.0, 0, 0.1), put(union(C(cyl(0.045, 0.1, 0.02), '#7f8b92'), S(move(cyl(0.018, 0.02, 0.005), 0, 0.115, 0), STEEL)), 0.52, -0.05, 0, 0.1),
    cable([[0.14, 0.03, -0.22], [0.25, 0.035, -0.1], [0.42, 0.035, -0.08], [0.52, 0.02, 0.0]], SIGNAL, 0.0115), ...[0, 1, 2, 3, 4].map(i => glow(ball([0.33 + hash(i, 6) * 0.14 - 0.05, 0.04 + hash(i, 7) * 0.2, -0.4 + hash(i, 8) * 0.14], 0.0085), '#ffe0a0', 1))), { pools: [[0.32, 0.32, -0.36, 0.75, 1.9, B], [-0.3, 0.32, -0.2, 0.72, 1.2, '#ffe2a8']], dim: 0.9, tris: 4600 });
};

/** The gate chamber: a round dark floor with a trench full of cables round it, a ramp, and light from every side. The middle is for the gate; its floor is at y = 0.02. */
const gateRoom = (): Model => {
  const T = '#5fe0d2', W = '#eaf4ff', R0 = 0.555, trench = field((x, y, z) => { const r = hypot(x, z); return max(abs(r - 0.625) - 0.058, -0.095 - y, y - 0.3, z - 0.2); }, [0, 0, 0, 0.9]);
  const disc: Shape = (() => { const b = move(cyl(R0, 0.03, 0.006), 0, -0.01, 0), flat = paint(b, 'hull', '#808080', { vary: 0 }), n = [pot('hull', '#3b454b'), pot('hull', '#465157'), pot('hull', '#6d7b83')]; return { ...b, m: (x, y, z, o) => { flat.m(x, y, z, o); const r = hypot(x, z), a = floor(((atan2(x, z) + PI) / PI) * 8 + 0.5), i = r > 0.5 ? 2 : r > 0.29 ? (a % 2 ? 1 : 0) : 1; dip(o, n[i]); o.r = i / 2; o.g = (a % 2) * 0.4; o.b = r > 0.5 ? 1 : r > 0.4 ? 0.3 : 0.6; } }; })();
  const lampAt = (x: number, z: number, h: number, face: number): Shape => put(union(S(union(b3(0.1, 0.03, 0.1, 0, 0.008), limb([0, 0, 0], [0, h, 0], 0.017), limb([0, h * 0.5, 0], [0, 0.02, -0.06], 0.0105)), HULL), move(turn(union(S(b3(0.17, 0.12, 0.05, -0.06, 0.012), DARK), glow(union(...[-1, 1].flatMap(a => [-1, 1].map(b => move(box(0.034, 0.022, 0.008, 0.003), a * 0.038, b * 0.026, 0.026)))), W, 1)), 26), 0, h, 0.01)), x, z, face);
  return room('gate', all(
    cell({ seed: 19, panel: '#5f6d76', base: '#434f57', stripe: SIGNAL, floor: ['#56636b', '#4a565e'], pit: trench, pitColor: '#1f262b', bare: true, sign: W }),
    disc, ...Array.from({ length: 14 }, (_, i) => { const a = 48 + i * (264 / 13), q = (a * PI) / 180; return glow(put(b3(0.075, 0.006, 0.014, 0.016, 0.002), sin(q) * 0.53, cos(q) * 0.53, a), T, 0.95); }), glow(clip(put(torus(0.567, 0.0095), 0, 0, 0, -0.03), field((_x, _y, z) => z - 0.19, [0, 0, -0.3, 1])), T, 0.6),
    S(put(cut(cyl(0.3, 0.02, 0.002), cyl(0.276, 0.1, 0.001), 0.001), 0, 0, 0, 0.012), '#6d7b83'),
    // the ramp from the door, with lit edges
    S(profile([[0.72, -0.01], [0.72, 0.004], [0.5, 0.026], [0.42, 0.026], [0.42, -0.01]], 0.3, 0.003), '#5d6a72'), S(union(...[0.46, 0.51, 0.56, 0.61, 0.66].map(z => move(b3(0.24, 0.008, 0.016, 0.026 - max(0, z - 0.5) * 0.1, 0.002), 0, 0, z))), DARK), ...[-1, 1].map(s => glow(limb([s * 0.158, 0.012, 0.71], [s * 0.158, 0.03, 0.46], 0.0085), SIGNAL, 1)),
    lampAt(-0.665, -0.28, 0.42, 66), lampAt(0.665, -0.28, 0.42, -66), put(move(turn(union(S(b3(0.26, 0.1, 0.05, -0.05, 0.012), DARK), glow(union(...[-1, 0, 1].map(a => move(box(0.034, 0.03, 0.008, 0.003), a * 0.08, 0, 0.026))), W, 1)), 30), 0, 0.47, 0), 0, -0.79), S(put(b3(0.05, 0.47, 0.05), 0, -0.82), HULL),
    // forty-six years of instruments
    tray('W', 0.26, 0.34, 0.2), tray('E', -0.26, 0.34, 0.2),
    at('L', rack(0.17, 0.3, T, 31), -0.27), at('L', rack(0.17, 0.26, '#ffb04f', 33), 0.27), at('R', rack(0.17, 0.26, T, 35), -0.27), at('R', rack(0.17, 0.3, '#ffb04f', 37), 0.27), at('L', screen(0.25, 0.14, '#0f4a48', 0.45, [T, 1, trace(wave(9, 0.22, t => 0.05 * sin(t * 15) * (1.2 - abs(2 * t - 1))))]), 0, 0.23, 0.03), at('R', screen(0.25, 0.14, '#0f4a48', 0.45, [T, 1, spectrum(5, 0.22, i => 0.03 + 0.08 * hash(i, 8))]), 0, 0.23, 0.03),
    // cables: down into the trench, along it, and up to the foot of the gate
    ...[-1, 1].flatMap(s => [cable([[s * 0.62, 0.02, -0.4], [s * 0.54, 0.03, -0.36], [s * 0.47, 0.035, -0.26], [s * 0.42, 0.035, -0.14], [s * 0.46, 0.035, -0.02]], SIGNAL, 0.0175), cable([[s * 0.24, 0.02, -0.68], [s * 0.25, 0.03, -0.56], [s * 0.33, 0.035, -0.42], [s * 0.36, 0.035, -0.22], [s * 0.42, 0.035, -0.08]], '#9aa5ab', 0.0175), cable([[s * 0.62, -0.07, -0.18], [s * 0.635, -0.075, 0.0], [s * 0.6, -0.07, 0.16]], '#8b969c', 0.019)]),
    put(kase(0.17, 0.1, 0.11, SHELL), -0.64, 0.3, 74), put(kase(0.16, 0.08, 0.11, SIGNAL), 0.64, 0.3, -72)), { pools: [[-0.45, 0.44, -0.2, 0.75, 1.5, W], [0.45, 0.44, -0.2, 0.75, 1.5, W], [0, 0.5, -0.55, 0.8, 1.3, W], [0, 0.05, -0.62, 0.3, 0.6, T], [0, 0.1, 0.6, 0.3, 0.6, SIGNAL]], dim: 0.88, tris: 6200, res: 0.006 });
};

export const models: Model[] = [
  watch(), quarters(), lab(), infirmary(), workshop(), pumps(), felt(), bulkheads(), battery(), guesthouse(), archive(), drill(), secondConsole(), strongroom(), sluice(), foundry(), loft(),
  empty(), flooded(), building(), gateRoom(),
];
