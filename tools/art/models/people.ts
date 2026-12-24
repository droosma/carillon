// The people of Carillon: heads, hair and hands, the field suit that everybody wears through the gate, the six professions built on
// it, and what they carry. How people are made is in docs/PEOPLE.md. Everything is in metres and in the rest pose: standing, arms
// straight out to the sides, palms down, facing +z; left is +x.
import { MeshoptSimplifier } from 'meshoptimizer';
import { blend, box, clip, cut, cyl, ellipsoid, field, grow, move, noise, rand, slab, sphere, stretch, torus, tube, turn, union, type Look, type Mat, type Shape, type V3 } from '../sdf.ts';
import { SURFACES, type Surface } from '../surfaces.ts';
import { keep, puff, shareOf, type Layer, type Part, type Person } from '../people/bake.ts';
import { Body, type Base, type Build, type Skin } from '../people/body.ts';
import { shaped, type Face } from '../people/face.ts';
import { above, band, below, both, cloth, dye, front, half, inside, lit, onBody, plate, pouch, sleeve, type Fold, type P3 } from '../people/wear.ts';
import { bone, BONES } from '../../../src/view/bones.ts';

await MeshoptSimplifier.ready;
const { abs, atan2, cos, exp, hypot, max, min, PI, sin, sqrt } = Math;
type Side = 1 | -1;
type Field = Shape['d'];

// ---- colours -----------------------------------------------------------------------------------------------------------------
// Parts that take the colours of whoever wears them are painted near-white and get a slot; the rest is the same for everybody.
const COAT: Look = { slot: 3 }, TRIM: Look = { slot: 4 }, LEGS: Look = { slot: 7 };
const DARK = '#363d44', RUBBER = '#2a2e32', FRAME = '#5a646b', STEEL = '#98a2a8', SHELL = '#dcded8';
const ORANGE = '#e0762f', CYAN = '#7fe6e0', AMBER = '#ff9a4a', LAMP = '#fff3d6';

// ---- small sums --------------------------------------------------------------------------------------------------------------
const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** 0 before a, 1 after b, and smooth in between. */
const ease = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** A soft bump, `by` high, round a place. */
const bulge = (v: number, at: number, reach: number, by: number): number => by * exp(-(((v - at) / reach) ** 2));
/** A field of my own, with a generous sphere round it so that nothing is cut off. */
const wide = (d: Field): Shape => field(d, [0, 0.9, 0, 3]);
/** Everything that is not in there, and `by` farther from its edge. */
const except = (s: Shape, by = 0): Shape => wide((x, y, z) => -s.d(x, y, z) - by);
/** Only on the left (1) or on the right (-1). */
const side = (s: Side): Shape => half([-s, 0, 0], 0);
/** Farther from the middle than this. */
const outside = (x: number): Shape => wide(px => x - abs(px));
const mirrored = (pts: [number, number][]): [number, number][] => [...pts, ...[...pts].reverse().filter(p => p[0] !== 0).map(([x, y]): [number, number] => [-x, y])];

/** A distance that is the same all round a point has no direction, and a surface without one ruins the picture. A hair's breadth of slope prevents it. */
const tilted = (s: Shape): Shape => ({ ...s, d: (x, y, z) => s.d(x, y, z) + (x * 0.4 + y * 0.7 + z * 0.6) * 1e-4 });

// ---- somebody being dressed --------------------------------------------------------------------------------------------------
interface Marks { neck: P3; chest: P3; waist: P3; hip: P3; shoulder: P3; elbow: P3; wrist: P3; thigh: P3; knee: P3; ankle: P3; toe: P3 }
/** A body, its measures, and everything it wears so far. */
export class Dress {
  readonly b: Body; readonly male: boolean; readonly at: Marks; readonly layers: Layer[] = []; readonly parts: Part[] = [];
  /** Where cloth creases. */ readonly folds: Fold[];
  /** Height of the lower edge of the jacket, and of the top of the boots. */ hem: number; boot: number;
  constructor(b: Body) {
    const j = (name: string): P3 => { const [x, y, z] = b.joint(name); return [x, y, z]; };
    this.b = b; this.male = b.build.base === 'male'; this.folds = creases(b);
    this.at = { neck: j('neck_01'), chest: j('spine_03'), waist: j('spine_02'), hip: j('pelvis'), shoulder: j('upperarm_l'), elbow: j('lowerarm_l'), wrist: j('hand_l'), thigh: j('thigh_l'), knee: j('calf_l'), ankle: j('foot_l'), toe: j('ball_l') };
    this.hem = this.at.hip[1] - 0.005; this.boot = this.at.ankle[1] + 0.19;
  }
  /** Cloth and soft leather: it bends with the body below. */
  soft(tris: number, shape: Shape, res?: number): void { this.layers.push({ shape: tilted(shape), tris, res }); }
  /** Gear, fixed to one bone. */
  hard(on: string, tris: number, shape: Shape, res = 0.0042): void { this.layers.push({ shape: tilted(shape), on, tris, res }); }
  /** Things of which nothing may be left out: open or thin ones, and clothes that show in the gaps between everything that lies on them. */
  open(on: string | undefined, tris: number, shape: Shape, res = 0.0045): void { this.layers.push({ shape: tilted(shape), on, tris, res, whole: true }); }
  /** The same on the left and on the right arm or leg. */
  pair(on: string, tris: number, make: (s: Side) => Shape, res?: number): void { for (const s of [1, -1] as const) this.hard(`${on}_${s > 0 ? 'l' : 'r'}`, tris, make(s), res); }
  /** Where the skin is, looking straight at the front (1) or the back (-1). */
  skin(x: number, y: number, way: Side): number { return march(this.b, [x, y, 0], [0, 0, way]) * way; }
  /** Height of the top of the shoulders. */
  top(x: number, z: number): number { const y = this.at.chest[1]; return y + march(this.b, [x, y, z], [0, 1, 0]); }
}
/** How far from a point the skin is, coming from outside. */
function march(b: Body, [x, y, z]: P3, [u, v, w]: P3, from = 0.4): number {
  let r = from; for (let k = 0; k < 200 && r > 0; k++) { const d = b.distance(x + u * r, y + v * r, z + w * r); if (d < 0.0008) break; r -= max(0.0008, d * 0.85); } return r;
}
/** Where the cloth of a suit creases: behind the knees, in the elbows, round the waist, above the boots. */
function creases(b: Body): Fold[] {
  const e = b.joint('lowerarm_l'), k = b.joint('calf_l'), h = b.joint('thigh_l'), s = b.joint('upperarm_l'), w = b.joint('spine_02'), a = b.joint('hand_l');
  return [
    { at: [e[0], e[1] - 0.01, e[2]], reach: 0.1, deep: 0.013, along: 'x', fine: 30 },
    { at: [s[0] + 0.07, s[1] - 0.04, s[2] + 0.02], reach: 0.1, deep: 0.011, along: 'x', fine: 24 },
    { at: [a[0] - 0.08, a[1], a[2]], reach: 0.06, deep: 0.009, along: 'x', fine: 42 },
    { at: [k[0], k[1] - 0.01, k[2] - 0.015], reach: 0.11, deep: 0.014, along: 'y', fine: 27 },
    { at: [h[0] - 0.02, h[1] - 0.05, h[2] + 0.05], reach: 0.1, deep: 0.011, along: 'y', fine: 21 },
    { at: [0.07, w[1] - 0.03, w[2] + 0.05], reach: 0.15, deep: 0.011, along: 'y', fine: 23 },
    { at: [0.07, w[1] - 0.03, w[2] - 0.08], reach: 0.14, deep: 0.01, along: 'y', fine: 23 },
    { at: [k[0], k[1] - 0.2, k[2]], reach: 0.07, deep: 0.011, along: 'y', fine: 34 },
  ];
}

// ---- putting gear in its place -------------------------------------------------------------------------------------------------
/** Put a shape on a limb: from a point inside it straight out along `way`, its +z pointing outwards, `out` away from the skin. */
function onLimb(b: Body, s: Shape, from: P3, way: P3, out = 0.014): Shape {
  const l = hypot(...way), u: P3 = [way[0] / l, way[1] / l, way[2] / l], r = march(b, from, u, 0.16) + out;
  return move(turn(s, 0, (atan2(u[0], u[2]) * 180) / PI, 0), from[0] + u[0] * r, from[1] + u[1] * r, from[2] + u[2] * r);
}
/** Points that lie on the trunk: height, angle (0 front, 90 left) and distance from the skin. For hoses and cords. */
const lie = (d: Dress, list: [y: number, angle: number, out: number][]): V3[] => list.map(([y, a, out]) => { const s = onBody(d.b, sphere(0.001), y, a, out).b; return [s[0], s[1], s[2]]; });
/** The trunk as a smooth barrel, so far outside everything soft: for plates and coats that do not follow the muscles. */
function barrel(d: Dress, out: number, square = 3): Field {
  const step = 0.02, y0 = d.at.hip[1] - 0.06, n = Math.ceil((d.at.neck[1] - y0) / step) + 1, most = d.male ? 0.162 : 0.138;
  const rows = Array.from({ length: n }, (_, i) => { const y = y0 + i * step, X = [0, 0.04, 0.08, 0.11]; return [max(...X.map(x => d.skin(x, y, 1))), min(...X.map(x => d.skin(x, y, -1))), min(most, march(d.b, [0, y, -0.02], [1, 0, 0]))]; });
  // smooth over five rows, never thinner than the body
  const even = rows.map((_, i) => [0, 1, 2].map(k => { const near = [-2, -1, 0, 1, 2].map(o => rows[clamp(i + o, 0, n - 1)][k]), mean = near.reduce((a, v) => a + v, 0) / 5; return k === 1 ? min(mean, rows[i][k]) : max(mean, rows[i][k]); }));
  return (x, y, z) => {
    const f = clamp((y - y0) / step, 0, n - 1.001), i = Math.floor(f), t = f - i, at = (k: number) => mix(even[i][k], even[i + 1][k], t), F = at(0), B = at(1), a = at(2) + out, c = (F - B) / 2 + out, u = abs(x) / a, v = abs(z - (F + B) / 2) / c;
    return ((u ** square + v ** square) ** (1 / square) - 1) * min(a, c) * 0.9;
  };
}
/** A plate cut from that barrel: an outline seen from the front, so far out, so thick. */
function barrelPlate(d: Dress, outline: [number, number][], out: number, thick: number, way: Side = 1, round = 0.006): Shape {
  const s = barrel(d, out), o = slab(outline, 0.5, 0.012), y = d.at.chest[1];
  return clip(wide((px, py, pz) => { const v = s(px, py, pz); return max(v, -v - thick); }), both(wide((px, py) => o.d(px, py - y, 0)), way > 0 ? front(0.02) : half([0, 0, 1], -0.04)), round);
}

// ---- bare parts ----------------------------------------------------------------------------------------------------------------
const HAND = new Set(BONES.map((b, i) => (/^(hand|thumb|index|middle|ring|pinky)_/.test(b) ? i : -1)).filter(i => i >= 0));
const HEAD = new Set([bone('Head'), bone('neck_01')]);
/** A ready-made mesh with fewer triangles. Its edge stays where it is. */
function lighter(s: Skin, tris: number): Skin { const idx = MeshoptSimplifier.simplifyWithAttributes(s.idx, s.pos, 3, s.nor, 3, [0.35, 0.35, 0.35], null, tris * 3, 0.02, ['LockBorder'])[0]; return keep({ ...s, idx: Uint32Array.from(idx) }, () => true); }
/** The same mesh without the triangles that are hidden altogether. */
function without(s: Skin, hidden: (x: number, y: number, z: number) => boolean): Skin {
  const gone = Uint8Array.from({ length: s.pos.length / 3 }, (_, i) => +hidden(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2])), idx: number[] = [];
  for (let t = 0; t < s.idx.length; t += 3) if (!(gone[s.idx[t]] && gone[s.idx[t + 1]] && gone[s.idx[t + 2]])) idx.push(s.idx[t], s.idx[t + 1], s.idx[t + 2]);
  return keep({ ...s, idx: Uint32Array.from(idx) }, () => true);
}
/** The bare head and neck, down to where a collar covers it, without what hair and beard cover. */
function head(body: Body, o: { from?: number; age?: number; hidden?: (x: number, y: number, z: number) => boolean } = {}): Part[] {
  const s = body.skin, cutAt = o.from ?? body.joint('neck_01')[1] - 0.055, woman = body.build.base === 'female', chin = body.joint('Head')[1] + 0.055 * (body.build.head ?? 1);
  const all = keep(s, i => s.pos[i * 3 + 1] > cutAt && shareOf(s, i, HEAD) > 0.03), skin = o.hidden ? without(all, o.hidden) : all, eyes = [eyeOf(body, 1), eyeOf(body, -1)], balls = lighter(body.eyes, 420);
  return [
    {
      skin, surface: 'skin', color: '#ffffff', slot: 1, age: o.age ?? 0,
      face: i => { const u = skin.uv[i * 2] / 0.52, v = skin.uv[i * 2 + 1] / 0.52; return u < 1 && v < 1 ? [(woman ? 0.5 : 0) + min(0.998, u) * 0.5, v] : [0, 0]; },
      jaw: ([, y, z]) => clamp((chin + 0.018 - y) / 0.02) * clamp((z - 0.02) / 0.04),
    },
    {
      skin: balls, surface: 'skin', color: '#ffffff', slot: 6, on: 'Head',
      face: i => { const x = balls.pos[i * 3], e = eyes[x > 0 ? 0 : 1]; return [0.5 + (x - e.x) / e.r / 2, 0.5 + (balls.pos[i * 3 + 1] - e.y) / e.r / 2]; },
    },
    { skin: lighter(body.brows, 420), surface: 'cloth', color: '#d8d8d8', slot: 2, on: 'Head' },
  ];
}
/** Where an eye is and how large. */
function eyeOf(b: Body, s: Side): { x: number; y: number; z: number; r: number } {
  const lo = [9, 9, 9], hi = [-9, -9, -9], p = b.eyes.pos;
  for (let i = 0; i < p.length; i += 3) if (p[i] * s > 0) for (let k = 0; k < 3; k++) { lo[k] = min(lo[k], p[i + k]); hi[k] = max(hi[k], p[i + k]); }
  return { x: (lo[0] + hi[0]) / 2, y: (lo[1] + hi[1]) / 2, z: hi[2], r: (hi[0] - lo[0]) / 2 };
}
/** Hands in gloves, or bare. */
function hands(body: Body, glove: string | null): Part {
  const s = lighter(keep(body.skin, i => shareOf(body.skin, i, HAND) > 0.45), 1900);
  return glove ? { skin: puff(s, 0.0032), surface: 'leather', color: glove } : { skin: s, surface: 'skin', color: '#ffffff', slot: 1 };
}

// ---- clothes everybody has -----------------------------------------------------------------------------------------------------
interface Cloth { color?: string; look?: Look; surface?: Surface; tris?: number }
/** Trousers, bloused over the boots. */
function trousers(d: Dress, o: Cloth & { top?: number; /** How far they fall over the boots. */ blouse?: number } = {}): void {
  const loose = (_x: number, y: number) => bulge(y, d.boot + 0.04, 0.045, o.blouse ?? 0.012) + bulge(y, d.at.knee[1] + 0.13, 0.13, 0.005);
  d.open(undefined, o.tris ?? 2500, dye(cloth(d.b, 0.011, both(below(o.top ?? d.hem + 0.05), above(d.boot - 0.03)), { folds: d.folds, seed: 3, drape: 0.02, loose }), o.surface ?? 'cloth', o.color ?? '#e4e4e4', o.look ?? LEGS), 0.007);
}
/** The edge of a collar: high at the back of the neck, low under the chin. */
const collar = (d: Dress, up: number): Shape => half([0, 1, 0.4], d.at.neck[1] + 0.4 * d.at.neck[2] + up);
const underCollar = (d: Dress, down: number): Shape => half([0, -1, -0.4], -(d.at.neck[1] + 0.4 * d.at.neck[2] - down));
/** Two panels over the shoulders. They show first whose suit it is. */
const yokeArea = (d: Dress, low = 0.075): Shape => both(above(d.at.chest[1] + low), outside(0.05), inside(d.at.shoulder[0] + 0.004), below(d.at.neck[1] + 0.02));
/** Open in front in a V that ends at this height. */
const opening = (low: number): Shape => wide((x, y, z) => (z > -0.03 ? (y - low) * 0.42 - abs(x) : -0.05) * 0.9);
interface Jacket extends Cloth { /** Where the sleeves end. */ end?: number; /** Bare to this height in front. */ open?: number; /** What is covered by something else and need not be made. */ less?: Shape[]; collar?: number }
/** A jacket with a standing collar. */
function jacket(d: Dress, o: Jacket = {}): void {
  const { shoulder, chest, wrist } = d.at, end = o.end ?? wrist[0] - 0.03;
  const loose = (x: number, y: number) => (abs(x) < shoulder[0] - 0.02 ? bulge(y, d.hem + 0.06, 0.06, 0.013) + bulge(y, chest[1] + 0.06, 0.12, 0.003) : 0.002) + bulge(abs(x), end - 0.05, 0.035, 0.006);
  const area = [collar(d, o.collar ?? 0.052), above(d.hem), inside(end), ...(o.less ?? []).map(s => except(s, 0.012))];
  if (o.open !== undefined) area.push(opening(o.open));
  d.open(undefined, o.tris ?? 4000, dye(cloth(d.b, 0.014, both(...area), { folds: d.folds, seed: 5, drape: 0.03, loose }), o.surface ?? 'cloth', o.color ?? '#ececec', o.look ?? COAT), 0.007);
}
/** The finish of a jacket: edge of the collar, knitted bands at the hem and the sleeves, a flap over the zip. */
function edges(d: Dress, o: { /** Where the sleeves end; null when they are rolled up. */ end?: number | null; collar?: Look; /** How far the piece round the neck comes down. */ down?: number; open?: number; flap?: boolean; band?: string; look?: Look } = {}): void {
  const { b, hem } = d, end = o.end === undefined ? d.at.wrist[0] - 0.03 : o.end, knit = o.band ?? DARK;
  const round = [collar(d, 0.058), underCollar(d, o.down ?? 0.03), inside(0.12), ...(o.open === undefined ? [] : [opening(o.open)])];
  d.soft(360, dye(plate(b, 0.0225, both(...round), 0.005), 'cloth', '#dcdcdc', o.collar ?? TRIM), 0.005);
  d.soft(320, dye(plate(b, 0.0225, band(hem - 0.022, hem + 0.016), 0.006), 'cloth', knit), 0.006);
  if (end !== null) d.soft(280, dye(plate(b, 0.0225, sleeve(end - 0.026, end + 0.01), 0.006), 'cloth', knit), 0.006);
  if (o.flap === false) return;
  const strip = (from: number, to: number, out: number, ...area: Shape[]) => plate(b, out, both(wide(x => max(from - x, x - to)), above(hem + 0.016), front(-0.03), ...area), 0.003), low = o.down ?? 0.03;
  d.soft(280, union(dye(strip(-0.02, 0.014, 0.028, collar(d, -low)), 'cloth', '#dedede', o.look ?? COAT), dye(strip(-0.02, 0.014, 0.0275, collar(d, 0.05), underCollar(d, low)), 'cloth', '#d0d0d0', o.collar ?? TRIM), dye(strip(0.013, 0.0205, 0.0255, collar(d, 0.03)), 'hull', '#59636a')), 0.0038);
}
const yokes = (d: Dress, o: Cloth & { low?: number } = {}): void => d.soft(o.tris ?? 500, dye(plate(d.b, 0.0285, yokeArea(d, o.low), 0.005), o.surface ?? 'cloth', o.color ?? '#d8d8d8', o.look ?? TRIM), 0.0055);
/** Boots with a thick sole, a hard toe and two straps. */
function boots(d: Dress, o: { color?: string; sole?: string; toe?: string; straps?: string | null; tris?: number } = {}): void {
  const { b, boot } = d, { ankle, toe } = d.at, crease: Fold = { at: [ankle[0], ankle[1] + 0.035, ankle[2]], reach: 0.075, deep: 0.009, along: 'y', fine: 34 };
  d.open(undefined, o.tris ?? 1000, dye(cloth(b, 0.0155, both(below(boot), above(0.012)), { folds: [crease], seed: 8, drape: 0.01 }), 'leather', o.color ?? '#5b5048'), 0.007);
  d.soft(300, dye(plate(b, 0.0235, below(0.03), 0.004), 'leather', o.sole ?? RUBBER));
  d.soft(170, dye(plate(b, 0.0205, both(below(0.064), front(toe[2] + 0.026)), 0.006), 'leather', o.toe ?? '#40403f'));
  if (o.straps === null) return;
  const strap = (lo: number, hi: number) => plate(b, 0.0225, band(lo, hi), 0.005);
  d.soft(270, dye(union(strap(boot - 0.028, boot - 0.004), strap(ankle[1] + 0.045, ankle[1] + 0.066)), 'leather', o.straps ?? RUBBER), 0.006);
}
/** Gloves, with a cuff that disappears in the sleeve. */
function gloves(d: Dress, o: { color?: string; cuff?: string; long?: number } = {}): void {
  const { wrist } = d.at, color = o.color ?? '#4d5357'; d.parts.push(hands(d.b, color));
  d.soft(220, dye(plate(d.b, 0.0118, sleeve(wrist[0] - (o.long ?? 0.05), wrist[0] + 0.026), 0.004), 'leather', o.cuff ?? color), 0.005);
}

// ---- gear everybody has --------------------------------------------------------------------------------------------------------
/** Two straps over the shoulders and a band round the ribs, to hang things on. */
function harness(d: Dress, o: { color?: string; surface?: Surface; out?: number; wide?: number; band?: boolean } = {}): void {
  const { b, male } = d, { chest, neck, shoulder } = d.at, k = male ? 1 : 0.86, color = o.color ?? DARK, out = o.out ?? 0.0335, w = o.wide ?? 0.0165;
  const strap = (s: Side) => plate(b, out, both(side(s), wide((x, y) => max(abs(abs(x) - (0.068 + 0.1 * max(0, y - chest[1] + 0.05)) * k) - w, chest[1] - 0.05 - y)), below(neck[1] + 0.012)), 0.005);
  d.soft(520, dye(union(strap(1), strap(-1)), o.surface ?? 'leather', color), 0.0055);
  if (o.band !== false) d.soft(300, dye(plate(b, out - 0.002, both(band(chest[1] - 0.06, chest[1] - 0.03), inside(shoulder[0] + 0.01)), 0.005), o.surface ?? 'leather', color), 0.006);
  const buckle = union(box(0.021, 0.0125, 0.005, 0.003), move(box(0.014, 0.006, 0.004, 0.002), 0, 0, 0.004));
  d.hard('spine_03', 120, dye(union(...[1, -1].map(s => onBody(b, buckle, neck[1] - 0.115, s * (male ? 33 : 31), out + 0.0005, -16))), 'hull', STEEL));
}
/** The unit that keeps you alive: air, pressure, warmth. Two hoses run round the ribs to the pack. */
function lifeUnit(d: Dress, o: { out?: number; hose?: boolean; at?: number } = {}): void {
  const y = o.at ?? d.at.chest[1] - 0.018, lamp = (w: number, h: number, x: number, up: number, c: string, glow: number) => lit(move(box(w, h, 0.003, 0.001), x, up, 0.0125), c, glow);
  const body = cut(union(box(0.052, 0.036, 0.0165, 0.008), move(box(0.034, 0.012, 0.014, 0.005), 0, -0.042, -0.002)), union(move(box(0.026, 0.0115, 0.006, 0.002), -0.014, 0.009, 0.0165), move(box(0.012, 0.0115, 0.006, 0.002), 0.031, 0.009, 0.0165)), 0.0015);
  const knobs = union(...[-0.032, -0.013, 0.006].map(x => move(turn(cyl(0.0058, 0.004, 0.0015), 90), x, -0.0185, 0.0175)));
  d.hard('spine_03', 580, onBody(d.b, union(dye(body, 'hull', FRAME), lamp(0.0245, 0.01, -0.014, 0.009, CYAN, 0.62), lamp(0.0105, 0.0042, 0.031, 0.0145, AMBER, 0.7), dye(move(box(0.0105, 0.0042, 0.003, 0.001), 0.031, 0.0035, 0.0125), 'plaster', '#3b4a50'), dye(knobs, 'hull', '#aab4ba'), dye(move(box(0.0085, 0.0085, 0.004, 0.002), 0.03, -0.018, 0.0165), 'plaster', ORANGE)), y, 0, o.out ?? 0.04, -6), 0.0032);
  if (o.hose !== false) hoses(d, y);
}
/** From the unit round the ribs to the pack, on both sides, just below the band. */
function hoses(d: Dress, y: number, out = 0.031): void {
  const low = d.at.chest[1] - 0.078, line = (s: Side) => tube(lie(d, [[y - 0.03, s * 16, out + 0.006], [low, s * 34, out], [low - 0.004, s * 62, out], [low, s * 92, out], [low + 0.01, s * 122, out], [low + 0.03, s * 146, out + 0.004]]), 0.0078, 0.012);
  const ring = (s: Side) => move(sphere(0.0115), ...lie(d, [[y - 0.03, s * 16, out + 0.006]])[0]);
  d.soft(420, union(dye(union(line(1), line(-1)), 'leather', RUBBER), dye(union(ring(1), ring(-1)), 'plaster', ORANGE)), 0.004);
}
const PURSES: [angle: number, w: number, h: number, color: string][] = [[42, 0.027, 0.031, '#565e60'], [68, 0.022, 0.028, '#6d675c'], [-40, 0.03, 0.028, '#565e60'], [-150, 0.034, 0.03, '#565e60'], [128, 0.03, 0.032, '#6d675c']];
/** A belt with what everybody carries. */
function belt(d: Dress, o: { at?: number; /** What it lies on, if that is not the body: the outside of a coat. */ on?: Field; color?: string; clasp?: boolean; purses?: typeof PURSES; wide?: number; tris?: number } = {}): void {
  const { b } = d, y = o.at ?? d.hem + 0.058, w = o.wide ?? 0.017, purses = o.purses ?? PURSES;
  const area = band(y - w, y + w), on = o.on; d.soft(300, dye(on ? clip(wide((x, py, z) => max(on(x, py, z) - 0.0065, -on(x, py, z) - 0.012)), area, 0.004) : plate(b, 0.0335, area, 0.005), 'leather', o.color ?? '#3a3f42'), 0.0055);
  if (o.clasp !== false) d.hard('pelvis', 90, onBody(b, union(dye(box(0.026, 0.021, 0.006, 0.004), 'hull', STEEL), dye(move(box(0.0105, 0.0105, 0.003, 0.0015), 0, 0, 0.0055), 'plaster', ORANGE)), y, 0, o.on ? 0.042 : 0.035));
  if (purses.length) d.hard('pelvis', o.tris ?? purses.length * 112, union(...purses.map(([a, pw, ph, c]) => onBody(b, dye(pouch(pw, ph, 0.0145), 'cloth', c), y - 0.01, a, o.on ? 0.039 : 0.031))));
}
/** A pocket on the left thigh. */
function pocket(d: Dress, o: { color?: string; look?: Look } = {}): void {
  const { thigh, knee } = d.at, flap = move(box(0.041, 0.004, 0.0135, 0.002), 0, 0.012, 0.014);
  d.hard('thigh_l', 170, onLimb(d.b, union(dye(pouch(0.04, 0.05, 0.012), 'cloth', o.color ?? '#dedede', o.look ?? LEGS), dye(flap, 'cloth', DARK)), [thigh[0], knee[1] + 0.21, knee[2] + 0.02], [1, 0, 0.12], 0.018));
}
/** The sidearm in its holster on the right thigh. */
function holster(d: Dress, o: { color?: string } = {}): void {
  const { thigh, knee } = d.at, color = o.color ?? '#3a3f42', case_ = blend(0.006, box(0.028, 0.062, 0.017, 0.009), move(box(0.02, 0.03, 0.014, 0.006), 0, -0.07, 0)), grip = move(turn(box(0.0135, 0.034, 0.0125, 0.005), 0, 0, 14), -0.006, 0.076, 0.004);
  d.hard('thigh_r', 230, onLimb(d.b, union(dye(case_, 'leather', color), dye(grip, 'hull', '#30363b'), dye(move(box(0.03, 0.006, 0.019, 0.002), 0, 0.03, 0.001), 'plaster', ORANGE)), [-thigh[0], knee[1] + 0.235, knee[2] + 0.02], [-1, 0, 0.1], 0.02));
  d.soft(130, dye(plate(d.b, 0.0235, both(band(knee[1] + 0.2, knee[1] + 0.224), side(-1)), 0.004), 'leather', color), 0.006);
}
/** A small computer on the left forearm. */
function computer(d: Dress): void {
  const { wrist } = d.at, screen = box(0.0315, 0.002, 0.0175, 0.001), body = cut(box(0.042, 0.0095, 0.027, 0.005), move(box(0.033, 0.004, 0.019, 0.0015), 0, 0.0095, 0), 0.001), straps = union(...[-0.03, 0.03].map(x => move(box(0.008, 0.012, 0.031, 0.003), x, -0.006, 0)));
  d.hard('lowerarm_l', 240, move(union(dye(body, 'hull', FRAME), lit(move(screen, 0, 0.0065, 0), CYAN, 0.55), dye(straps, 'leather', RUBBER)), wrist[0] - 0.115, wrist[1] + (d.male ? 0.058 : 0.049), wrist[2] + 0.004), 0.0035);
}
/** Caps over the knees. They bend with the leg, so they stay where the knee is. */
function kneePads(d: Dress, o: { rx?: number; ry?: number; out?: number; color?: string; surface?: Surface; look?: Look; rim?: string | null; tris?: number } = {}): void {
  const { b } = d, { knee } = d.at, rx = o.rx ?? 0.037, ry = o.ry ?? 0.047, out = o.out ?? 0.034;
  const oval = (by: number): Shape => wide((x, y) => (hypot((abs(x) - knee[0] - 0.003) / (rx + by), (y - knee[1] - 0.008) / (ry + by)) - 1) * min(rx, ry)), cap = (by: number, thick: number) => clip(cloth(b, thick, front(knee[2] + 0.008), { drape: 0.03 }), oval(by), 0.009);
  const pad = dye(cap(0, out), o.surface ?? 'hull', o.color ?? FRAME, o.look);
  d.soft(o.tris ?? 400, o.rim === null ? pad : union(pad, dye(cap(0.008, out - 0.006), 'leather', o.rim ?? RUBBER)), 0.005);
}
/** A round cap on the shoulder with a strap in the colours of the owner over it. */
function shoulderCaps(d: Dress, o: { color?: string; surface?: Surface; strap?: Look; size?: number } = {}): void {
  const { shoulder } = d.at, m = d.male, k = o.size ?? 1, c: P3 = [shoulder[0] + (m ? 0.05 : 0.046), shoulder[1] + (m ? 0.002 : -0.004), shoulder[2] + 0.002], r: P3 = [0.062 * k, (m ? 0.098 : 0.07) * k, (m ? 0.093 : 0.068) * k];
  const dome = (by: number) => ellipsoid(r[0] + by, r[1] + by, r[2] + by), lid = c[1] + r[1] * 0.46;
  d.pair('upperarm', 230, s => union(dye(clip(move(dome(0), s * c[0], c[1], c[2]), above(lid), 0.007), o.surface ?? 'hull', o.color ?? FRAME), dye(clip(move(dome(0.0035), s * c[0], c[1], c[2]), band(lid - 0.006, lid + 0.005), 0.003), 'leather', RUBBER)), 0.0045);
  d.pair('upperarm', 90, s => dye(clip(move(dome(0.0045), s * c[0], c[1], c[2]), both(above(lid + 0.003), wide(x => abs(abs(x) - c[0] - 0.004) - 0.0095)), 0.003), 'cloth', '#efefed', o.strap ?? TRIM), 0.0038);
}
/** The standard pack: air on both sides, a light in the middle. */
function pack(d: Dress): void {
  const { chest } = d.at, tanks = [-0.064, 0.064];
  d.hard('spine_03', 900, move(union(
    dye(blend(0.01, box(0.112, 0.135, 0.044, 0.022), move(box(0.078, 0.046, 0.024, 0.012), 0, -0.07, -0.04)), 'plaster', SHELL),
    dye(union(...tanks.map(x => move(cyl(0.0275, 0.108, 0.012), x, 0.024, -0.042))), 'hull', FRAME), dye(union(...tanks.map(x => move(torus(0.0275, 0.0048), x, 0.084, -0.042))), 'plaster', ORANGE),
    dye(union(move(box(0.115, 0.009, 0.047, 0.003), 0, -0.022, -0.003), move(box(0.018, 0.06, 0.008, 0.003), 0, 0.035, -0.044)), 'hull', DARK), lit(move(box(0.0045, 0.03, 0.003, 0.001), 0, 0.04, -0.053), CYAN, 0.6),
  ), 0, chest[1] + 0.02, chest[2] - (d.male ? 0.168 : 0.15)), 0.005);
}
/** The field suit as it leaves the store: a jacket and trousers, a harness with the unit that keeps you alive, light plates where people fall. */
export function fieldSuit(b: Body): Dress {
  const d = new Dress(b);
  trousers(d); jacket(d, { less: [yokeArea(d)] }); edges(d); yokes(d); boots(d); gloves(d);
  kneePads(d); shoulderCaps(d); harness(d); lifeUnit(d); belt(d); pocket(d); holster(d); computer(d); pack(d);
  return d;
}

// ---- vanguard: first through the water, last back out of it ------------------------------------------------------------------------
const ARMOUR = '#4b555c';
/** One panel of the shield: a sheet of composite in a dark frame, with a band in the colours of the owner. */
function shieldPanel(w: number, h: number, bandAt: number, cutTop = 0): Shape {
  const c = 0.018, line = (by: number): [number, number][] => [[-w + by, -h + c], [-w + c, -h + by], [w - c, -h + by], [w - by, -h + c], [w - by, h - c - cutTop], [w - c - cutTop * 0.6, h - by], [-w + c, h - by], [-w + by, h - c]];
  const frame = cut(slab(line(0), 0.011, 0.004), slab(line(0.0135), 0.05, 0.002), 0.002);
  return union(dye(frame, 'hull', FRAME), dye(slab(line(0.01), 0.0062, 0.002), 'plaster', SHELL, { vary: 0.1 }), dye(move(box(w - 0.0125, 0.026, 0.0098, 0.002), 0, bandAt, 0), 'plaster', '#ecece8', TRIM));
}
/** The folding shield on its carrier: three panels, the outer two bent round the back of whoever carries it. */
function foldedShield(d: Dress): void {
  const k = d.male ? 1 : 0.9, rear = d.male ? -0.148 : -0.12, bend = 33, mid = 0.118, wing = 0.058, y = d.at.chest[1] - 0.05 * k, z = rear - 0.06 * k;
  const put = (s: Shape): Shape => move(turn(grow(s, k), d.male ? -3 : -4), 0, y, z);
  const window_ = union(dye(move(box(0.07, 0.026, 0.0125, 0.007), 0, 0.205, 0), 'hull', DARK), dye(move(box(0.061, 0.0175, 0.0145, 0.005), 0, 0.205, 0), 'glassy', '#24424b'), lit(move(box(0.05, 0.0022, 0.0165, 0.001), 0, 0.193, 0), CYAN, 0.5));
  d.hard('spine_03', 580, put(union(shieldPanel(mid, 0.3, -0.125), window_)));
  for (const s of [1, -1] as const) d.hard('spine_03', 320, put(move(turn(move(turn(shieldPanel(wing, 0.262, -0.107, 0.035), 0, s > 0 ? 0 : 180, 0), s * wing, 0, 0), 0, -s * bend, 0), s * (mid + 0.007), -0.018, 0.001)));
  const hinges = union(...([1, -1] as const).flatMap(s => [0.15, -0.05, -0.21].map(at => move(cyl(0.0105, 0.03, 0.003), s * (mid + 0.004), at, -0.004))));
  // a grip let into the middle, a hook below it
  d.hard('spine_03', 270, put(union(dye(hinges, 'hull', '#7d878d'), dye(move(box(0.03, 0.0095, 0.012, 0.004), 0, -0.262, -0.006), 'plaster', ORANGE), dye(move(box(0.049, 0.0185, 0.0085, 0.008), 0, 0.045, -0.004), 'leather', RUBBER), dye(move(box(0.04, 0.0055, 0.0065, 0.003), 0, 0.045, -0.0135), 'hull', STEEL))), 0.004);
  d.hard('spine_03', 190, put(union(dye(move(box(0.09, 0.16, 0.034, 0.016), 0, 0.045, 0.045), 'plaster', '#a9afae'), dye(union(move(box(0.095, 0.012, 0.036, 0.004), 0, 0.13, 0.045), move(box(0.095, 0.012, 0.036, 0.004), 0, -0.03, 0.045)), 'hull', DARK))), 0.0055);
}
/** A thick breastplate that hangs from the shoulders, one band across it in the colours of the owner, and softer plates over the belly. */
function breastplate(d: Dress): void {
  const w = d.male ? 1 : 0.84, h = d.male ? 1 : 0.9, line = (l: [number, number][]) => mirrored(l.map(([a, b]): [number, number] => [a * w, b * h])), D = barrel(d, 0.047), { chest } = d.at;
  d.open('spine_03', 780, dye(barrelPlate(d, line([[0, 0.128], [0.052, 0.143], [0.082, 0.19], [0.132, 0.184], [0.15, 0.118], [0.147, 0.072], [0.159, 0.03], [0.165, -0.03], [0.148, -0.09], [0.07, -0.108], [0, -0.11]]), 0.047, 0.026, 1, 0.011), 'hull', ARMOUR), 0.0048);
  d.hard('spine_03', 200, dye(barrelPlate(d, line([[0, 0.092], [0.142, 0.092], [0.142, 0.052], [0, 0.052]]), 0.0535, 0.014, 1, 0.005), 'plaster', '#ecece8', TRIM), 0.0045);
  const on = (x: number, y: number, s: Shape): Shape => { const px = x * w, py = chest[1] + y * h; return move(s, px, py, zero(D, px, py)); };
  d.hard('spine_03', 200, union(dye(union(...[1, -1].flatMap(s => [on(s * 0.144, 0.0, sphere(0.0075)), on(s * 0.13, -0.07, sphere(0.0075)), on(s * 0.106, 0.158, sphere(0.0075))])), 'hull', STEEL), dye(on(-0.1, 0.0, box(0.017, 0.0065, 0.006, 0.002)), 'plaster', ORANGE)), 0.0034);
  const top = chest[1] - 0.085 * h, low = d.hem + 0.072, n = 3, tall = (top - low) / n, belly = barrel(d, 0), lames = wide((x, y, z) => { const f = clamp((top - y) / tall, 0, n - 0.001), t = f - Math.floor(f); return belly(x, y, z) - 0.026 - 0.0095 * ease(0, 0.25, t) + 0.005 * ease(0.82, 1, t); });
  d.open(undefined, 460, dye(clip(lames, both(band(low, top + 0.02), front(0.0), inside(0.13 * w)), 0.006), 'leather', '#41484e'), 0.0055);
}
/** Where the surface of a field lies in front of a point. */
function zero(f: Field, x: number, y: number): number { let z = 0.4; for (let k = 0; k < 200; k++) { const v = f(x, y, z); if (v < 0.0005) break; z -= max(0.0005, v * 0.8); } return z; }
/** One great guard on the left shoulder: three plates that slide over each other. The right one stays free, to shoot. */
function greatGuard(d: Dress): void {
  const { shoulder } = d.at, k = d.male ? 1 : 0.83, [sx, sy, sz] = shoulder;
  const lame = (x: number, r: P3, lo: number, hi: number, drop: number, thick = 0.012): Shape => { const at = (by: number) => move(ellipsoid((r[0] - by) * k, (r[1] - by) * k, (r[2] - by) * k), sx + x * k, sy + 0.004, sz); return clip(cut(at(0), at(thick), 0.003), both(above(sy + drop * k), wide(px => max(sx + lo * k - px, px - sx - hi * k))), 0.006); };
  d.open('upperarm_l', 520, dye(lame(0.028, [0.124, 0.134, 0.136], -0.084, 0.07, -0.006), 'plaster', SHELL), 0.0052);
  d.open('upperarm_l', 200, dye(lame(0.028, [0.1285, 0.1385, 0.1405], 0.016, 0.046, 0.002, 0.009), 'plaster', '#efefec', TRIM), 0.0045);
  d.open('upperarm_l', 170, dye(lame(0.028, [0.1275, 0.1375, 0.1395], 0.062, 0.074, -0.004, 0.012), 'leather', RUBBER), 0.0042);
  d.open('upperarm_l', 360, union(dye(lame(0.05, [0.13, 0.12, 0.123], 0.052, 0.116, -0.004), 'hull', FRAME), dye(lame(0.062, [0.15, 0.111, 0.114], 0.102, 0.166, -0.002), 'hull', ARMOUR)), 0.005);
}
/** Forearms you can stop something with. */
function bracers(d: Dress): void {
  const { b } = d, { elbow, wrist } = d.at, from = elbow[0] + 0.048, to = wrist[0] - 0.018, y = wrist[1], over = (by: number) => wide((_x, py) => y - by - py);
  const shell = (s: Side) => both(plate(b, 0.034, both(side(s), sleeve(from, to)), 0.009), over(0.012)), ridge = (s: Side) => both(plate(b, 0.043, both(side(s), sleeve(from + 0.02, to - 0.05)), 0.008), wide((_x, py, z) => max(abs(z - wrist[2]) - 0.02, y - py))), rings = (s: Side) => plate(b, 0.0275, both(side(s), wide(x => abs(abs(abs(x) - (from + to) / 2) - 0.05) - 0.0095)), 0.003);
  d.pair('lowerarm', 330, s => union(dye(blend(0.008, shell(s), ridge(s)), 'hull', ARMOUR), dye(rings(s), 'leather', RUBBER)), 0.0048);
  d.pair('lowerarm', 70, s => dye(both(plate(b, 0.0385, both(side(s), sleeve(to - 0.034, to - 0.016)), 0.003), over(0.004)), 'plaster', '#ecece8', TRIM), 0.0042);
  d.hard('lowerarm_l', 60, move(union(dye(box(0.011, 0.005, 0.0085, 0.002), 'hull', DARK), lit(move(box(0.0075, 0.002, 0.005, 0.001), 0, 0.0045, 0), CYAN, 0.6)), (from + to) / 2 - 0.01, y + (d.male ? 0.07 : 0.066), wrist[2]), 0.0028);
}
/** Plates on the thighs and the shins. */
function legPlates(d: Dress): void {
  const { b } = d, { knee, hip, ankle, thigh } = d.at;
  const over = (s: Side) => both(plate(b, 0.0315, both(side(s), band(knee[1] + 0.15, hip[1] - 0.105)), 0.008), wide((x, y, z) => 0.03 + 0.06 * ease(knee[1] + 0.27, knee[1] + 0.13, y) - (s * x - thigh[0]) * 0.72 - (z - thigh[2]) * 0.69));
  d.pair('thigh', 190, s => dye(over(s), 'hull', ARMOUR), 0.0052);
  const shin = (s: Side, out: number, wide_: number, lo: number, hi: number, round: number) => both(plate(b, out, both(side(s), band(lo, hi)), round), wide((x, y, z) => max(abs(s * x - knee[0]) - wide_ - 0.09 * max(0, y - knee[1] + 0.2), knee[2] - 0.03 - z)));
  d.pair('calf', 290, s => blend(0.006, dye(shin(s, 0.036, 0.05, ankle[1] + 0.105, knee[1] - 0.064, 0.008), 'hull', ARMOUR), dye(shin(s, 0.0425, 0.011, ankle[1] + 0.12, knee[1] - 0.075, 0.005), 'hull', FRAME)), 0.005);
}
function vanguard(b: Body): Dress {
  const d = new Dress(b), { chest, neck } = d.at, behind = both(above(chest[1] - 0.09), below(neck[1] - 0.02), inside(0.1), half([0, 0, 1], -0.06));
  trousers(d, { blouse: 0.004, tris: 2200 }); jacket(d, { less: [behind], tris: 3300 }); edges(d, { flap: false, down: 0.004 }); boots(d, { color: '#4d4540' }); gloves(d, { color: '#43494d' });
  harness(d, { band: false, wide: 0.021, out: 0.031 }); breastplate(d); greatGuard(d); bracers(d); legPlates(d); kneePads(d, { rx: 0.045, ry: 0.052, out: 0.04, color: ARMOUR });
  lifeUnit(d, { out: d.male ? 0.064 : 0.074, hose: false, at: chest[1] - 0.05 });
  belt(d, { wide: 0.02, purses: [[62, 0.034, 0.034, '#565e60'], [-58, 0.034, 0.034, '#565e60'], [-90, 0.026, 0.03, '#6d675c'], [96, 0.026, 0.03, '#6d675c']] });
  holster(d); foldedShield(d);
  return d;
}

// ---- pathfinder: finds the way in, and two ways out --------------------------------------------------------------------------------
/** Something that lies slantwise across the trunk, from one shoulder to the other hip: how far a point is from its middle, along it, and from the skin. */
function sash(d: Dress, from: [number, number], to: [number, number]): { across: (x: number, y: number) => number; way: [number, number]; along: (x: number, y: number) => number; out: Field; long: number; area: Shape } {
  const D = d.b.distance, long = hypot(from[0] - to[0], from[1] - to[1]), nx = (from[1] - to[1]) / long, ny = -(from[0] - to[0]) / long, r = 0.03;
  return {
    long, way: [nx, ny], across: (x, y) => (x - from[0]) * nx + (y - from[1]) * ny, along: (x, y) => (x - from[0]) * ny - (y - from[1]) * nx,
    out: (x, y, z) => { const here = D(x, y, z); return here > 0.09 ? here : min(here, (D(x + r, y, z) + D(x - r, y, z) + D(x, y + r, z) + D(x, y - r, z) + D(x, y, z + r) + D(x, y, z - r)) / 6); },
    area: both(above(d.at.hip[1] - 0.05), below(d.at.neck[1] + 0.05), wide((x, y) => abs(x) - (y > d.at.chest[1] ? d.at.shoulder[0] - 0.01 : 0.24))),
  };
}
/** A coil of thin line across the body: so many turns side by side, tied in two places. `on` is what it lies on, if that is not the body. */
function coil(d: Dress, turns: number, r: number, color: string, on?: Field): void {
  const { hip, neck } = d.at, at = sash(d, [d.male ? 0.116 : 0.099, neck[1] - 0.02], [d.male ? -0.176 : -0.166, hip[1] + 0.078]), pitch = r * 1.92, most = (turns - 1) / 2, half_ = most * pitch + r, D = d.b.distance;
  const which = (u: number) => clamp(Math.round(u / pitch + most), 0, turns - 1) - most, lies: Field = (x, y, z) => (on ? on(x, y, z) - 0.003 : at.out(x, y, z) - 0.028);
  /** Distance from the middle of the coil along the surface. Where the body turns away, a slanting cut would spread the turns. */
  const beside: Field = (x, y, z) => { const u = at.across(x, y); if (abs(u) > 0.1) return u; const n = facing(D, [x, y, z], 0.012), turned = (n[0] * at.way[0] + n[1] * at.way[1]) ** 2; return u / max(0.42, sqrt(max(0, 1 - turned))) + 0.004 * noise(x * 7 + 3, y * 7, z * 7); };
  const rope = wide((x, y, z) => { const e = lies(x, y, z); if (e > 0.05) return e - r; const u = beside(x, y, z); return (e > 0 ? hypot(u - which(u) * pitch, e) - r : max(abs(u) - half_, -e - 0.012)) * 0.8; });
  const tie = (where: number) => wide((x, y, z) => max(abs(at.along(x, y) - where) - 0.013, abs(at.across(x, y)) - half_ - 0.004, lies(x, y, z) - r - 0.0045, -0.012 - lies(x, y, z)) * 0.85), ahead = front(-0.02), behind = half([0, 0, 1], -0.02), look = dye(rope, 'cloth', color, { vary: 0.12 });
  for (const s of [ahead, behind]) d.soft(1050, clip(look, both(at.area, s), 0.002), 0.0036);
  d.soft(170, dye(union(clip(tie(at.long * 0.27), ahead, 0.003), clip(tie(at.long * 0.6), behind, 0.003)), 'leather', RUBBER), 0.0048);
}
/** A snap link. */
const link = (h = 0.021, color = STEEL): Shape => union(dye(stretch(turn(torus(0.0125, 0.0034), 90), 1, h / 0.0125, 1), 'hull', color), dye(move(cyl(0.0048, 0.0095, 0.002), 0.0122, 0, 0), 'hull', '#3b434b'));
/** Straps round the hips and the thighs that hold a fall, and what hangs from them. */
function climbing(d: Dress, o: { on?: Field; loops?: boolean } = {}): void {
  const { b } = d, { hip, thigh } = d.at, y = hip[1] + 0.055, web = '#7a4a2c';
  const area = band(y - 0.021, y + 0.021), on = o.on, away = on ? 0.011 : 0;
  d.soft(300, dye(on ? clip(wide((x, py, z) => max(on(x, py, z) - 0.007, -on(x, py, z) - 0.012)), area, 0.004) : plate(b, 0.026, area, 0.005), 'leather', web), 0.006);
  const loop = (s: Side) => plate(b, 0.0235, both(side(s), wide((x, py, z) => abs(py - (thigh[1] - 0.1) - (s * x - thigh[0]) * 0.55 + z * 0.12) - 0.015)), 0.004);
  if (o.loops !== false) d.soft(400, dye(union(loop(1), loop(-1)), 'leather', web), 0.006);
  d.hard('pelvis', 160, onBody(b, union(dye(turn(torus(0.017, 0.0045), 90), 'hull', ORANGE), dye(move(box(0.014, 0.024, 0.005, 0.003), 0, 0.0, -0.004), 'leather', web)), y - 0.004, 0, 0.034 + away), 0.0032);
  const hang = (angle: number, down: number, roll: number, s: Shape) => onBody(b, turn(s, 0, 70, roll), y - down, angle, 0.037 + away);
  d.hard('pelvis', 420, union(hang(-62, 0.034, 6, link()), hang(-72, 0.036, -8, link(0.021, '#c9702e')), hang(-83, 0.034, 5, link()), hang(64, 0.034, -5, link()), hang(75, 0.036, 9, link(0.021, '#c9702e'))), 0.003);
}
/** A lamp on a thin mast behind the right shoulder, higher than the ear: whoever follows can see where to go. */
function mastLamp(d: Dress): void {
  const k = d.male ? 1 : 0.9, { chest, neck } = d.at, x = -0.118 * k, back = d.skin(x, chest[1] + 0.13, -1) - 0.03, foot: V3 = [x, chest[1] + 0.12, back], top: V3 = [x - 0.052, neck[1] + 0.215 * k, back + 0.004];
  const pole = tube([foot, top], [0.0092, 0.0074], 0.001), head_ = (s: Shape, z = 0, y = 0): Shape => move(s, top[0], top[1] + 0.012 + y, top[2] + z);
  d.open('spine_03', 280, union(dye(pole, 'hull', '#444d54'), dye(move(box(0.024, 0.03, 0.016, 0.006), ...foot), 'hull', FRAME), dye(union(move(sphere(0.0115), foot[0] - 0.002, foot[1] + 0.036, foot[2] - 0.006), head_(turn(cyl(0.0215, 0.022, 0.006), 90)), head_(box(0.0245, 0.0045, 0.03, 0.002), 0.006, 0.0215)), 'plaster', ORANGE)), 0.0042);
  d.open('spine_03', 90, union(lit(head_(turn(cyl(0.0165, 0.004, 0.002), 90), 0.022), LAMP, 0.95), lit(head_(turn(cyl(0.0095, 0.004, 0.002), 90), -0.0215), AMBER, 0.85)), 0.003);
}
/** A small pack that sits in the hollow of the back, with one bottle of air across it. */
function lumbarPack(d: Dress, away = 0): void {
  const k = d.male ? 1.18 : 1.04, y = d.at.waist[1] - 0.05, z = d.skin(0.04, y, -1) - 0.045 * k - away, put = (s: Shape) => move(turn(grow(s, k), 8), 0.012, y, z);
  d.hard('spine_01', 520, put(union(dye(blend(0.012, box(0.098, 0.052, 0.036, 0.024), move(box(0.07, 0.034, 0.03, 0.016), 0, -0.012, -0.022)), 'cloth', '#dcdcdc', COAT), dye(move(turn(cyl(0.0225, 0.092, 0.012), 0, 0, 90), 0, 0.052, -0.012), 'hull', FRAME), dye(union(...[-0.052, 0.052].map(x => move(box(0.009, 0.064, 0.05, 0.004), x, 0.012, -0.006))), 'leather', RUBBER), dye(move(turn(cyl(0.0125, 0.014, 0.004), 0, 0, 90), 0.1, 0.052, -0.012), 'plaster', ORANGE))), 0.0045);
  d.hard('spine_01', 40, put(lit(move(box(0.0135, 0.0055, 0.005, 0.002), 0, -0.01, -0.0525), AMBER, 0.6)), 0.003);
}
/** A soft hood, rolled up in the neck. */
function rolledHood(d: Dress, o: Cloth = {}): void {
  const { neck } = d.at, k = d.male ? 1 : 0.88, c: P3 = [0, neck[1] + 0.008, neck[2] + 0.012];
  const roll = wide((x, y, z) => { const a = atan2(x, -(z - c[2])), behind = ease(2.35, 0.9, abs(a)), R = (0.098 + 0.02 * behind) * k, r = (0.014 + 0.024 * behind) * k * (1 + 0.16 * noise(a * 4.5, y * 26, 1.7)), up = 0.016 - 0.05 * ease(1.0, 2.4, abs(a)); return (hypot(hypot(x, (z - c[2]) * 0.96) - R, (y - c[1] - up) * 0.86) - r) * 0.72; });
  d.open(undefined, 480, dye(clip(roll, wide((x, _y, z) => (z - c[2] - 0.05) * 0.9 + 0.0 * x), 0.01), o.surface ?? 'cloth', o.color ?? '#d4d4d4', o.look ?? COAT), 0.0055);
}
/** Soft boots, laced high, with a rubber edge that holds on rock. */
function softBoots(d: Dress, o: { sole?: string; soleOf?: Surface; toe?: string; shaft?: string; cuff?: string } = {}): void {
  const rubber = o.sole ?? '#33302e', of = o.soleOf ?? 'leather';
  const { b } = d, { ankle, toe } = d.at, top = d.boot + 0.02, crease: Fold = { at: [ankle[0], ankle[1] + 0.05, ankle[2]], reach: 0.1, deep: 0.011, along: 'y', fine: 30 };
  d.open(undefined, 900, dye(cloth(b, 0.0135, both(below(top), above(0.012)), { folds: [crease], seed: 4, drape: 0.012 }), 'leather', o.shaft ?? '#8c6c4a'), 0.007);
  d.soft(300, dye(plate(b, 0.0195, below(0.034), 0.008), of, rubber)); d.soft(190, dye(plate(b, 0.0185, both(below(0.058), above(o.toe ? 0.036 : 0), front(toe[2] + 0.01)), 0.008), 'leather', o.toe ?? rubber));
  d.soft(300, dye(plate(b, 0.0215, band(top - 0.05, top), 0.009), 'cloth', o.cuff ?? '#c9b48c'), 0.006);
  const lace = (s: Side) => plate(b, 0.0195, both(side(s), band(ankle[1] - 0.005, top - 0.05), wide((x, y) => { const p = 0.036, t = ((y - ankle[1]) / p) % 1, u = (s * x - ankle[0]) / 0.03; return max(min(abs(t - 0.5 - u * 0.25), abs(t - 0.5 + u * 0.25)) * p - 0.0042, abs(u) * 0.03 - 0.03); }), front(ankle[2] + 0.02)), 0.003);
  d.soft(340, dye(union(lace(1), lace(-1)), 'cloth', '#4a3a2c'), 0.0042);
}
function pathfinder(b: Body): Dress {
  const d = new Dress(b), { hip, elbow } = d.at; d.hem = hip[1] + 0.098;
  trousers(d, { top: hip[1] + 0.13 }); jacket(d, { less: [yokeArea(d, 0.1)] }); edges(d); yokes(d, { low: 0.1 }); softBoots(d); gloves(d, { color: '#8a6a48', cuff: '#5c4632' });
  // darker patches where knees and elbows touch the rock
  kneePads(d, { rx: 0.05, ry: 0.07, out: 0.0225, color: '#7c7c7c', surface: 'leather', look: LEGS, rim: null, tris: 240 });
  d.soft(190, dye(plate(b, 0.0245, both(wide((x, _y, z) => (hypot((abs(x) - elbow[0]) / 0.06, (z - elbow[2]) / 0.034) - 1) * 0.034), below(elbow[1])), 0.006), 'leather', '#8c8c8c', COAT), 0.0055);
  coil(d, 4, 0.0108, '#dfab3a'); climbing(d); mastLamp(d); lumbarPack(d); rolledHood(d); holster(d, { color: '#5c4632' }); lifeUnit(d, { hose: false, out: 0.03 }); computer(d);
  return d;
}

// ---- wright: opens it, starts it, or makes certain it never starts again -----------------------------------------------------------
/** A flat beam between two points that lie equally far back. */
const beam = (a: V3, b: V3, wide_: number, thick: number, round = 0.006): Shape => move(turn(box(hypot(b[0] - a[0], b[1] - a[1]) / 2, wide_, thick, round), 0, 0, (atan2(b[1] - a[1], b[0] - a[0]) * 180) / PI), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
/** A round joint, its axis pointing back. */
const joint = (p: V3, r: number, long: number): Shape => move(turn(cyl(r, long, 0.005), 90), ...p);
/** The third arm: folded up over the right shoulder, its hand parked beside the pack. */
function foldedArm(d: Dress): void {
  const k = d.male ? 1 : 0.9, c = d.at.chest[1], rear = (d.male ? -0.148 : -0.12) - 0.074 * k, P = (x: number, y: number, z = 0): V3 => [x * k, c + y * k, rear - z * k];
  const foot = P(0.056, 0.125), elbow = P(-0.178, 0.405), wrist = P(-0.146, -0.03), up: V3 = [0.032 * k, 0.026 * k, 0];
  const steel = (a: V3, b: V3, r: number) => tube([a, b], r * k, 0.001), off = (p: V3, q: V3): V3 => [p[0] + q[0], p[1] + q[1], p[2] + q[2]];
  d.open('spine_03', 640, union(dye(union(beam(foot, elbow, 0.029 * k, 0.021 * k), beam(elbow, wrist, 0.024 * k, 0.018 * k)), 'plaster', '#d0692a'), dye(union(joint(foot, 0.045 * k, 0.032 * k), joint(elbow, 0.041 * k, 0.03 * k), joint(wrist, 0.031 * k, 0.027 * k)), 'hull', '#3f484f'), dye(union(joint(foot, 0.021 * k, 0.037 * k), joint(elbow, 0.018 * k, 0.035 * k), joint(wrist, 0.013 * k, 0.032 * k)), 'hull', STEEL)), 0.0045);
  // a piston along the first beam, and cables that follow both
  const lo = off(foot, up), hi: V3 = [mix(foot[0], elbow[0], 0.74) + up[0] * 0.9, mix(foot[1], elbow[1], 0.74) + up[1] * 0.9, rear], half_: V3 = [mix(lo[0], hi[0], 0.55), mix(lo[1], hi[1], 0.55), rear];
  d.open('spine_03', 340, union(dye(steel(lo, hi, 0.0062), 'hull', '#b9c1c6'), dye(steel(lo, half_, 0.0115), 'hull', '#3f484f'), dye(tube([P(0.03, 0.09, 0.02), P(-0.06, 0.2, 0.034), P(-0.135, 0.315, 0.034), P(-0.215, 0.41, 0.03), P(-0.205, 0.33, 0.032), P(-0.172, 0.14, 0.03), P(-0.158, 0.02, 0.026)], 0.0062 * k, 0.012), 'leather', RUBBER)), 0.004);
  // three fingers, closed
  const finger = (s: number, z: number) => tube([P(-0.146 + s * 0.014, -0.05, z), P(-0.146 + s * 0.037, -0.092, z), P(-0.146 + s * 0.012, -0.142, z)], [0.0095 * k, 0.0088 * k, 0.0055 * k], 0.004);
  d.open('spine_03', 280, union(dye(move(box(0.026 * k, 0.017 * k, 0.022 * k, 0.005), ...P(-0.146, -0.055)), 'hull', '#3f484f'), dye(union(finger(1, 0.0), finger(-1, 0.0), finger(0.05, 0.022)), 'hull', STEEL)), 0.0038);
}
/** What drives it: a box with a grille, a cell in the colours of the owner, a light that says how much is left. */
function powerPack(d: Dress): void {
  const k = d.male ? 1 : 0.9, rear = d.male ? -0.148 : -0.12, put = (s: Shape): Shape => move(grow(s, k), 0, d.at.chest[1] + 0.005, rear - 0.02);
  const vents = union(...[-0.026, -0.009, 0.008, 0.025].map(y => move(box(0.04, 0.0045, 0.004, 0.002), 0.03, y - 0.055, -0.047)));
  d.hard('spine_03', 640, put(union(dye(blend(0.008, box(0.102, 0.128, 0.044, 0.018), move(box(0.112, 0.03, 0.036, 0.01), 0, -0.098, 0.002)), 'plaster', '#c9cbc4'), dye(move(box(0.05, 0.036, 0.005, 0.004), 0.03, -0.056, -0.043), 'hull', DARK), dye(vents, 'hull', '#6a747a'), dye(union(move(box(0.106, 0.008, 0.0475, 0.003), 0, 0.072, 0), move(box(0.008, 0.13, 0.047, 0.003), -0.075, 0, 0)), 'hull', FRAME))), 0.0048);
  d.hard('spine_03', 90, put(lit(union(...[0, 1, 2].map(i => move(box(0.0058, 0.0058, 0.004, 0.002), 0.01 + i * 0.018, 0.012, -0.0445))), '#ffb45c', 0.6)), 0.003);
  d.hard('spine_03', 220, put(union(dye(move(cyl(0.028, 0.082, 0.01), 0.122, 0.012, -0.004), 'plaster', '#ecece8', TRIM), dye(union(move(cyl(0.031, 0.011, 0.004), 0.122, 0.082, -0.004), move(cyl(0.031, 0.011, 0.004), 0.122, -0.062, -0.004)), 'hull', '#3f484f'))), 0.0045);
}
const LEATHER = '#7a5232';
/** Straps full of tools, a belt to match, and a hammer. */
function toolHarness(d: Dress): void {
  const { b, male } = d, { chest, waist, hip } = d.at, k = male ? 1 : 0.9; harness(d, { color: LEATHER, wide: 0.0195 });
  const tool = (x: number, c: string, tall: number, r = 0.0085) => union(dye(move(cyl(r, 0.02, 0.004), x, tall, 0.009), 'plaster', c), dye(move(cyl(0.0035, 0.018, 0.001), x, tall - 0.028, 0.009), 'hull', STEEL));
  d.hard('spine_03', 440, onBody(b, union(dye(move(box(0.034, 0.024, 0.011, 0.005), 0, -0.004, 0.004), 'leather', '#8a5f38'), dye(move(box(0.0355, 0.004, 0.0125, 0.002), 0, 0.012, 0.004), 'leather', '#5c3d24'), tool(-0.02, ORANGE, 0.044), tool(0.0, '#d9b444', 0.05, 0.0075), tool(0.019, '#4c5a62', 0.04)), chest[1] + 0.052, male ? 35 : 37, 0.034, -14), 0.0034);
  belt(d, { color: LEATHER, wide: 0.021, tris: 620, purses: [[40, 0.034, 0.04, '#8a5f38'], [70, 0.03, 0.046, '#7a5232'], [-36, 0.036, 0.034, '#8a5f38'], [-140, 0.042, 0.04, '#7a5232'], [150, 0.03, 0.034, '#8a5f38']] });
  // the hammer hangs behind the left hip
  const hammer = union(dye(tube([[0, 0.05, 0], [0, -0.13, 0]], [0.0078, 0.0095], 0.001), 'planks', '#b08a5a'), dye(blend(0.004, move(box(0.036, 0.0135, 0.0135, 0.004), 0.004, 0.056, 0), move(box(0.012, 0.0165, 0.0165, 0.005), 0.034, 0.056, 0)), 'hull', '#6c777d'), dye(move(torus(0.017, 0.0045), 0, 0.028, 0), 'leather', '#5c3d24'));
  d.hard('pelvis', 300, onBody(b, turn(grow(hammer, k), 0, 90, 8), hip[1] + 0.022, 104, 0.04), 0.004); void waist;
}
/** Bare arms below rolled sleeves. */
function rolledSleeves(d: Dress, end: number): void {
  const { b } = d, { wrist, shoulder, elbow } = d.at, { skin } = b, arm = new Set([bone('lowerarm_l'), bone('lowerarm_r'), bone('upperarm_l'), bone('upperarm_r')]);
  d.parts.push({ skin: keep(skin, i => abs(skin.pos[i * 3]) > end + 0.05 && abs(skin.pos[i * 3]) < wrist[0] + 0.02 && shareOf(skin, i, arm) > 0.3), surface: 'skin', color: '#ffffff', slot: 1 });
  const twist = wide((x, y, z) => { const e = b.distance(x, y, z), a = atan2(y - shoulder[1], z - shoulder[2]); return (e - 0.0265 - 0.0055 * sin((abs(x) - end) * 190 + a * 1.5) - 0.003 * noise(x * 40, a * 3, 4)) * 0.8; });
  d.soft(480, dye(clip(twist, sleeve(end - 0.034, end + 0.014), 0.01), 'cloth', '#d2d2d2', COAT), 0.0052);
  d.open(undefined, 320, dye(cloth(b, 0.0085, sleeve(end, elbow[0] + 0.082), { folds: d.folds.slice(0, 1).map(f => ({ ...f, deep: 0.007 })), seed: 11, drape: 0.012, loose: x => bulge(abs(x), elbow[0] + 0.07, 0.02, 0.004) }), 'cloth', '#343b42'), 0.0055);
}
function wright(b: Body): Dress {
  const d = new Dress(b), { elbow, chest } = d.at, end = elbow[0] - 0.035, open = chest[1] + (d.male ? 0.035 : 0.045);
  trousers(d); jacket(d, { end, open, less: [yokeArea(d)] }); edges(d, { end: null, open, flap: false }); yokes(d); rolledSleeves(d, end);
  // the undershirt, with a knitted edge round the neck
  d.soft(300, dye(union(cloth(b, 0.0095, both(collar(d, 0.012), above(chest[1] - 0.02), inside(0.13), front(-0.02)), { drape: 0.03 }), plate(b, 0.0135, both(collar(d, 0.022), underCollar(d, -0.004), inside(0.1)), 0.004)), 'cloth', '#343b42'), 0.0055);
  boots(d, { toe: '#6f7a80' }); gloves(d, { color: '#8a6238', cuff: '#6b4a2b', long: 0.04 });
  kneePads(d, { rx: 0.047, ry: 0.06, out: 0.041, color: '#d6d5cc', surface: 'plaster', rim: '#4a5158', tris: 560 });
  toolHarness(d); lifeUnit(d, { hose: false }); holster(d, { color: '#5c3d24' }); pocket(d); powerPack(d); foldedArm(d);
  return d;
}

// ---- listener: hears a gate before the instruments do ------------------------------------------------------------------------------
/** The dish on the pack, and two thin antennae that stand out above the head. */
function dishPack(d: Dress): void {
  const k = d.male ? 1 : 0.92, { chest } = d.at, rear = d.male ? -0.148 : -0.12, R = 0.152, deep = 2.1, put = (s: Shape): Shape => move(grow(s, k), 0, chest[1] + 0.005, rear - 0.016);
  d.hard('spine_03', 520, put(union(dye(blend(0.008, box(0.09, 0.128, 0.036, 0.016), move(box(0.1, 0.05, 0.03, 0.012), 0, -0.07, 0.0)), 'plaster', '#b9c0be'), dye(union(move(box(0.095, 0.009, 0.0395, 0.003), 0, -0.018, 0), move(box(0.095, 0.009, 0.0395, 0.003), 0, 0.09, 0)), 'hull', DARK), dye(union(...[-1, 1].map(s => move(turn(cyl(0.03, 0.013, 0.004), 0, 0, 90), s * 0.106, -0.07, 0))), 'hull', FRAME), dye(union(...[-1, 1].map(s => move(turn(cyl(0.017, 0.016, 0.003), 0, 0, 90), s * 0.107, -0.07, 0))), 'plaster', '#ecece8', TRIM), lit(move(box(0.03, 0.0065, 0.004, 0.002), 0.0, -0.092, -0.0355), '#ffb45c', 0.6))), 0.0048);
  const bowl = field((x, y, z) => { const r = hypot(x, y); return max((abs(z + r * r * deep) - 0.0045) / sqrt(1 + (2 * deep * r) ** 2), r - R) * 0.95; }, [0, 0, -0.02, R + 0.02]), rim = field((x, y, z) => hypot(hypot(x, y) - R, z + R * R * deep) - 0.0068, [0, 0, -R * R * deep, R + 0.01]);
  const dish = (s: Shape): Shape => put(move(turn(s, 13), 0, 0.066, -0.083)), far = -0.104;
  d.open('spine_03', 660, dish(union(dye(bowl, 'plaster', SHELL), dye(rim, 'hull', FRAME))), 0.0045);
  // one arm from the lower edge carries the ear of the dish
  const arm = tube([[0.02, -R * 0.97, -R * R * deep + 0.004], [0.016, -R * 0.62, -0.088], [0, -0.012, far]], [0.0082, 0.0074, 0.0064], 0.003);
  d.open('spine_03', 380, dish(union(dye(union(arm, move(turn(cyl(0.021, 0.022, 0.006), 90), 0, 0, 0.02), move(turn(cyl(0.017, 0.0045, 0.002), 90), 0, 0, -0.007)), 'hull', '#444d54'), dye(move(turn(blend(0.004, cyl(0.0165, 0.017, 0.005), move(cyl(0.0225, 0.005, 0.002), 0, 0.017, 0)), 90), 0, 0, far - 0.004), 'plaster', '#ecece8', TRIM), lit(move(sphere(0.0085), 0, 0, far - 0.022), CYAN, 0.75))), 0.0038);
  const aerial = (s: Side, tall: number): [V3, V3] => [[s * 0.082 * k, chest[1] + 0.115 * k, rear - 0.026], [s * 0.168 * k, chest[1] + tall * k, rear - 0.075]];
  for (const [s, tall, c] of [[-1, 0.64, AMBER], [1, 0.52, CYAN]] as const) {
    const [a, b] = aerial(s, tall), at = (t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
    d.open('spine_03', 150, union(dye(tube([a, b], [0.0072, 0.0048], 0.001), 'hull', '#59636a'), dye(tube([a, at(0.13)], [0.0135, 0.0115], 0.001), 'leather', RUBBER), dye(tube([at(0.52), at(0.55)], 0.0088, 0.001), 'plaster', ORANGE), lit(move(sphere(0.0125), ...b), c, 0.85)), 0.0036);
  }
}
/** A headset that rests round the neck, and the curled cord to the unit. */
function headset(d: Dress): void {
  const k = d.male ? 1 : 0.86, { neck } = d.at, c: P3 = [0, neck[1] + 0.022, neck[2] - 0.004], tilt = (z: number) => -0.4 * (z - c[2]), rx = 0.104 * k, rz = 0.108 * k;
  const ring = wide((x, y, z) => { const a = atan2(x / rx, (z - c[2]) / rz), r = hypot(x / rx, (z - c[2]) / rz); return max(hypot((r - 1) * rx, (y - c[1] - tilt(z)) * 0.72) - 0.0095, (0.62 - abs(a)) * 0.08) * 0.85; });
  const turned = 1.02, cup = (s: Side, shape: Shape): Shape => { const x = s * sin(turned) * rx, z = c[2] + cos(turned) * rz; return move(turn(shape, -8, (s * turned * 180) / PI + s * 8, 0), x, c[1] + tilt(z) - 0.006, z); }, disc = (r: number, h: number, z: number, round = 0.004) => move(turn(cyl(r * k, h, round), 90), 0, 0, z);
  d.open('spine_03', 330, dye(ring, 'hull', '#4a545b'), 0.0045);
  d.hard('spine_03', 540, union(...([1, -1] as const).map(s => union(cup(s, dye(disc(0.043, 0.0115, 0.0, 0.009), 'leather', RUBBER)), cup(s, dye(disc(0.041, 0.0085, 0.0185, 0.005), 'plaster', '#ecece8', TRIM)), cup(s, dye(disc(0.027, 0.0035, 0.0275, 0.002), 'hull', '#3b434b')), cup(s, dye(move(box(0.0045, 0.016, 0.003, 0.0015), 0, 0, 0.0315), 'hull', '#7d878d'))))), 0.004);
  const y = d.at.chest[1] + 0.006, x0 = sin(turned) * rx * 0.96, z0 = c[2] + cos(turned) * rz + 0.012, on = (x: number, up: number): V3 => [x, up, d.skin(x, up, 1) + 0.034], cord = tube([[x0, c[1] + tilt(z0) - 0.042, z0 + 0.012], on(x0 * 0.96, neck[1] - 0.075), on(x0 * 0.72, d.at.chest[1] + 0.075), [0.038, y + 0.018, d.skin(0.038, y, 1) + 0.04]], 0.0062, 0.02);
  d.open('spine_03', 320, dye({ ...cord, d: (x, py, z) => cord.d(x, py, z) + 0.0024 * sin(py * 560) }, 'leather', RUBBER), 0.0032);
}
/** Instruments on both forearms: a screen with a wave on the left, dials on the right. */
function armInstruments(d: Dress): void {
  const { wrist } = d.at, high = wrist[1] + (d.male ? 0.056 : 0.048), x = wrist[0] - 0.125, straps = dye(union(...[-0.038, 0.038].map(v => move(box(0.009, 0.013, 0.034, 0.003), v, -0.009, 0))), 'leather', RUBBER), bars = [0.3, 0.7, 1, 0.55, 0.85, 0.4, 0.65, 0.25];
  d.hard('lowerarm_l', 400, move(union(dye(cut(box(0.058, 0.0115, 0.036, 0.006), move(box(0.049, 0.004, 0.027, 0.002), 0, 0.0115, 0), 0.001), 'hull', FRAME), dye(move(box(0.0475, 0.002, 0.0255, 0.001), 0, 0.008, 0), 'glassy', '#173038'), lit(union(...bars.map((h, i) => move(box(0.0032, 0.002, 0.021 * h, 0.001), (i - 3.5) * 0.0115, 0.0098, 0))), CYAN, 0.7), straps), x, high, wrist[2] + 0.002), 0.0032);
  d.hard('lowerarm_r', 380, move(union(dye(box(0.054, 0.0115, 0.032, 0.006), 'hull', FRAME), dye(union(...[-0.03, 0.0].map(v => move(cyl(0.0125, 0.0075, 0.002), v, 0.0135, 0.008))), 'hull', '#b3bcc1'), dye(union(...[-0.03, -0.012, 0.006].map(v => move(box(0.0055, 0.005, 0.0055, 0.002), v, 0.012, -0.018))), 'plaster', ORANGE), lit(move(box(0.011, 0.003, 0.02, 0.001), 0.034, 0.0105, 0), '#ffb45c', 0.62), straps), -x, high, wrist[2] + 0.002), 0.0032);
}
function listener(b: Body): Dress {
  const d = new Dress(b); trousers(d); jacket(d, { less: [yokeArea(d)] }); edges(d); yokes(d); boots(d, { color: '#4f4a48' }); gloves(d, { color: '#5a5f63' });
  kneePads(d, { rx: 0.034, ry: 0.044, out: 0.026, color: '#4a5158', surface: 'leather', rim: null, tris: 220 });
  harness(d); lifeUnit(d, { hose: false }); belt(d); pocket(d); holster(d); headset(d); armInstruments(d); dishPack(d);
  return d;
}

// ---- medic: everybody who steps through should step back ---------------------------------------------------------------------------
const WHITE = '#d9d7ce', PALE = '#a4acab', GREEN = '#58dba8';
/** A white pack with drawers, and under it a rolled stretcher that sticks out on both sides. */
function stretcherPack(d: Dress): void {
  const k = d.male ? 1 : 0.9, rear = d.male ? -0.148 : -0.12, { chest } = d.at, put = (s: Shape, y = 0): Shape => move(grow(s, k), 0, chest[1] + 0.045 * k + y, rear - 0.026), drawer = (y: number) => union(dye(move(box(0.086, 0.03, 0.005, 0.006), 0, y, -0.046), 'plaster', '#f0eee6'), dye(move(box(0.022, 0.0045, 0.0075, 0.002), 0, y, -0.05), 'hull', '#7d878d'));
  d.hard('spine_03', 640, put(union(dye(box(0.108, 0.108, 0.046, 0.02), 'plaster', WHITE), drawer(0.056), drawer(-0.066), dye(move(box(0.112, 0.0165, 0.0495, 0.005), 0, -0.005, 0), 'plaster', '#ecece8', TRIM), lit(move(box(0.02, 0.0055, 0.004, 0.002), 0.055, 0.088, -0.0445), GREEN, 0.7), dye(union(...[-1, 1].map(s => move(box(0.004, 0.03, 0.02, 0.003), s * 0.109, 0.05, 0))), 'hull', '#7d878d'))), 0.0048);
  // the roll: canvas wound round two poles
  const y = chest[1] - 0.128 * k, z = rear - 0.03, wound = field((x, py, pz) => { const r = hypot(py, pz), a = atan2(py, pz), f = (a / (2 * PI) + r / 0.013) % 1; return max(r - 0.054 + 0.0022 * abs(sin(a * 2 + x * 9)) + (abs(x) > 0.2 ? 0.004 * (f < 0.3 ? 1 : 0) : 0), abs(x) - 0.215) * 0.85; }, [0, 0, 0, 0.23]);
  d.hard('spine_02', 520, move(grow(union(dye(wound, 'cloth', '#d98442'), dye(union(...[-0.12, 0.12].map(x => move(turn(cyl(0.0585, 0.013, 0.004), 0, 0, 90), x, 0, 0))), 'leather', '#4a5158')), k), 0, y, z), 0.005);
  d.open('spine_02', 220, move(grow(union(dye(union(...[-0.02, 0.022].map(v => move(turn(cyl(0.0105, 0.256, 0.003), 0, 0, 90), 0, v, v * 0.4))), 'hull', '#aab3b8'), dye(union(...[-0.02, 0.022].flatMap(v => [-1, 1].map(s => move(turn(cyl(0.0145, 0.018, 0.005), 0, 0, 90), s * 0.247, v, v * 0.4)))), 'leather', RUBBER)), k), 0, y, z), 0.0042);
}
/** The scanner in its cradle: lift it out by the grip, and it sees through a coat. */
function chestScanner(d: Dress): void {
  const { chest } = d.at, y = chest[1] - 0.012, ticks = union(...[[-0.033, 0.006], [-0.02, 0.0095], [-0.007, 0.0035], [0.006, 0.0105], [0.019, 0.0055], [0.032, 0.0085]].map(([x, h]) => move(box(0.0024, h, 0.003, 0.001), x, 0.006, 0.018)));
  d.hard('spine_03', 600, onBody(d.b, union(dye(cut(box(0.064, 0.037, 0.0185, 0.013), move(box(0.0495, 0.0155, 0.006, 0.006), 0, 0.006, 0.0185), 0.001), 'plaster', '#f0eee6'), lit(move(box(0.048, 0.014, 0.003, 0.004), 0, 0.006, 0.0145), GREEN, 0.46), dye(ticks, 'hull', DARK), dye(union(move(box(0.03, 0.006, 0.0075, 0.004), 0, 0.047, 0.004), move(box(0.0055, 0.0105, 0.006, 0.002), 0.026, 0.0395, 0.002), move(box(0.0055, 0.0105, 0.006, 0.002), -0.026, 0.0395, 0.002)), 'leather', '#4a5158'), dye(move(box(0.022, 0.0055, 0.006, 0.002), 0.026, -0.0225, 0.0155), 'plaster', '#ecece8', TRIM), dye(move(turn(cyl(0.0055, 0.004, 0.0015), 90), -0.034, -0.0215, 0.0185), 'plaster', ORANGE)), y, 0, 0.042, -6), 0.0034);
  hoses(d, y);
}
/** The satchel on the left hip, its strap over the right shoulder. */
function satchel(d: Dress): void {
  const { neck, hip } = d.at, k = d.male ? 1 : 0.92, s = sash(d, [d.male ? -0.1 : -0.086, neck[1] - 0.01], [d.male ? 0.172 : 0.162, hip[1] + 0.06]), over = wide((x, y, z) => max(abs(s.across(x, y)) - 0.0175, s.out(x, y, z) - 0.0375, 0.012 - s.out(x, y, z)) * 0.85);
  d.soft(460, dye(clip(over, s.area, 0.004), 'cloth', PALE), 0.0052);
  d.hard('pelvis', 420, onBody(d.b, turn(grow(union(dye(box(0.094, 0.074, 0.037, 0.015), 'cloth', '#c9c6bb'), dye(move(box(0.097, 0.05, 0.0395, 0.013), 0, 0.027, 0.001), 'cloth', '#dedcd2'), dye(move(box(0.0985, 0.0115, 0.0425, 0.004), 0, -0.02, 0.001), 'cloth', '#ecece8', TRIM), dye(move(box(0.03, 0.006, 0.0075, 0.004), 0, 0.071, 0.0), 'leather', '#6c7679')), k), 0, 0, -5), hip[1] - 0.03, 102, 0.055), 0.005);
}
function medic(b: Body): Dress {
  const d = new Dress(b), { shoulder } = d.at, light: Look = {};
  trousers(d, { color: '#a7adab', look: light }); jacket(d, { color: WHITE, look: light, less: [yokeArea(d)] }); edges(d, { band: '#7f898b', look: light, down: 0.002 }); yokes(d, { color: '#dcdcda', look: COAT });
  // one plain band round each arm, so that anybody can see who to run to
  d.soft(320, dye(plate(b, 0.0285, sleeve(shoulder[0] + 0.088, shoulder[0] + 0.142), 0.006), 'cloth', '#ececec', TRIM), 0.0055);
  boots(d, { color: '#8b9192', sole: '#50585c', toe: '#6a7275', straps: '#5c6569' }); gloves(d, { color: '#a9bdb9', cuff: '#8ea39f' });
  kneePads(d, { rx: 0.038, ry: 0.048, out: 0.03, color: '#e9e7df', surface: 'plaster', rim: '#8f9899' });
  harness(d, { color: '#7f898b' }); chestScanner(d); belt(d, { color: '#6c7679', purses: [[44, 0.028, 0.032, '#e0ded5'], [-38, 0.03, 0.03, '#e0ded5'], [-66, 0.026, 0.034, '#e0ded5'], [-150, 0.034, 0.03, '#d2d0c7']] });
  holster(d, { color: '#7f898b' }); satchel(d); stretcherPack(d);
  return d;
}

// ---- advocate: talks first, so that nobody has to shoot second ---------------------------------------------------------------------
interface CoatCut extends Cloth {
  /** Height of the lower edge. */ hem: number; /** How far the skirt stands off the legs at the bottom. */ flare?: number; waves?: number;
  /** Split at the back below this height. */ vent?: number; /** Open in front below this height; closed when left out. */ open?: number; /** A V at the neck that ends here. */ neck?: number;
  thick?: number; end?: number; collar?: number; lining?: { color: string; look?: Look }; /** Extra thickness: quilting. */ pad?: Field; /** Paint it some other way. */ paint?: (s: Shape) => Shape;
}
/** What lies on a coat needs to know where its outside is, and where it is open. */
interface Coat { outside: Field; gap: Field; /** The same without the stitching, for what lies across it. */ even: Field }
/** A coat of heavy cloth: it hangs over the chest instead of following it, and below the hips it has a skirt of its own round both legs. */
function coat(d: Dress, o: CoatCut): Coat {
  const { b } = d, { hip, shoulder, wrist, chest } = d.at, thick = o.thick ?? 0.0165, flare = o.flare ?? 0.05, end = o.end ?? wrist[0] - 0.022, top = hip[1] + 0.055, waves = o.waves ?? 9, pad = o.pad ?? (() => 0);
  const region = both(collar(d, o.collar ?? 0.05), above(hip[1] + 0.008), inside(end), ...(o.neck === undefined ? [] : [opening(o.neck)]));
  const folds = d.folds.map((f, i) => (i === 5 || i === 6 ? { ...f, deep: f.deep * 0.6 } : f)), loose = (x: number, y: number) => (abs(x) < shoulder[0] - 0.02 ? -0.017 * ease(hip[1] + 0.066, hip[1] + 0.012, y) : 0.003) + bulge(abs(x), end - 0.03, 0.05, 0.005);
  const chestLine = barrel(d, thick - 0.003, 2.6), hangs = both(band(hip[1] + 0.02, chest[1] + 0.085), inside(shoulder[0] - 0.03));
  const trunkWith = (more: Field, deep: Fold[]) => blend(0.045, cloth(b, thick, wide(() => -1), { folds: deep, seed: 7, drape: 0.045, loose: (x, y, z) => loose(x, y) + more(x, y, z) }), clip(wide((x, y, z) => chestLine(x, y, z) - more(x, y, z) * 0.9), hangs, 0.05));
  const trunk = trunkWith(pad, folds), even = trunkWith(() => (o.pad ? 0.0075 : 0), []), room = hips(d, o.hem, top), last = room.length - 1;
  /** Distance to the outside of the skirt: at the top it comes out from under the coat, farther down it leaves room for trousers. */
  const skirtWith = (more: Field): Field => (x, y, z) => {
    const t = clamp((top - y) / (top - o.hem), 0, 1.1), i = clamp(t, 0, 0.999) * last, k = Math.floor(i), at = (c: number) => mix(room[k][c], room[k + 1][c], i - k), away = mix(0.013, 0.037, ease(top, hip[1] - 0.05, y)) + thick - 0.0165 + flare * t ** 1.3;
    const F = at(0) + away, B = at(1) - away, a = at(2) + away, zc = (F + B) / 2, c = (F - B) / 2, w = atan2(x, z - zc), r = (abs(x / a) ** 2.35 + abs((z - zc) / c) ** 2.35) ** (1 / 2.35);
    return ((r - 1) * min(a, c) - 0.0135 * t ** 1.3 * sin(waves * w + 1.4 * sin(2 * w + 0.8)) - 0.004 * t * noise(x * 16, y * 7, z * 16) - more(x, y, z)) * 0.8;
  };
  const smooth: Field = () => (o.pad ? 0.0075 : 0), bell = skirtWith(pad), evenBell = skirtWith(smooth);
  const gap: Field = (x, y, z) => {
    if (o.open !== undefined && z > 0) { const t = (o.open - y) / (o.open - o.hem); return t > -0.2 ? max(abs(x) - 0.002 - 0.062 * max(0, t) ** 1.2, y - o.open) : 9; }
    if (o.vent !== undefined && z < 0) { const t = (o.vent - y) / (o.vent - o.hem); return t > -0.2 ? max(abs(x) - 0.003 - 0.046 * max(0, t), y - o.vent) : 9; }
    return 9;
  };
  const skirt = wide((x, y, z) => { const v = bell(x, y, z), hem = o.hem + 0.006 * sin(atan2(x, z) * 5 + 1); return max(v, -v - 0.0125, hem - y, y - top, -gap(x, y, z)); });
  const paint_ = o.paint ?? ((s: Shape) => dye(s, o.surface ?? 'cloth', o.color ?? '#ececec', o.look ?? COAT)), outer = paint_(sphere(1)), inner = o.lining ? dye(sphere(1), 'cloth', o.lining.color, o.lining.look ?? {}) : outer, whole = blend(0.022, clip(trunk, region, 0.003), skirt);
  d.open(undefined, o.tris ?? 5200, { ...whole, m: (x, y, z, m) => (y < hip[1] - 0.02 && bell(x, y, z) < -0.0098 ? inner : outer).m(x, y, z, m) }, 0.007);
  return { gap, even: (x, y, z) => (y > top ? even.d(x, y, z) : y > hip[1] + 0.008 ? min(even.d(x, y, z), evenBell(x, y, z)) : evenBell(x, y, z)), outside: (x, y, z) => (y > top ? trunk.d(x, y, z) : y > hip[1] + 0.008 ? min(trunk.d(x, y, z), bell(x, y, z)) : bell(x, y, z)) };
}
/** How far hips and thighs reach to the front, the back and the side, from the top of a skirt to its hem, evened out. */
function hips(d: Dress, hem: number, top: number): number[][] {
  const n = 18, X = [0, 0.04, 0.08, 0.12], raw = Array.from({ length: n + 1 }, (_, i) => { const y = mix(top, hem, i / n); return [max(...X.map(x => d.skin(x, y, 1))), min(...X.map(x => d.skin(x, y, -1))), march(d.b, [0, y, -0.03], [1, 0, 0])]; });
  // it never gets narrower on the way down: cloth hangs from the widest place
  for (let i = 1; i <= n; i++) { raw[i][0] = max(raw[i][0], raw[i - 1][0]); raw[i][1] = min(raw[i][1], raw[i - 1][1]); raw[i][2] = max(raw[i][2], raw[i - 1][2]); }
  return raw.map((_, i) => [0, 1, 2].map(k => { const v = [-2, -1, 0, 1, 2].map(o => raw[clamp(i + o, 0, n)][k]).reduce((a, c) => a + c, 0) / 5; return k === 1 ? min(v, raw[i][k]) : max(v, raw[i][k]); }));
}
/** A strip that lies on a coat: so far out, only in there, open where the coat is. */
const onCoat = (c: Coat, out: number, area: Shape, round = 0.003): Shape => clip(wide((x, y, z) => { const v = c.outside(x, y, z); return max(v - out, -v - 0.008, -c.gap(x, y, z)); }), area, round);
/** A high collar that stands open in front, with a lining of its own. */
function highCollar(d: Dress, o: { up: number; color?: string; look?: Look; lining?: Look; inner?: string; gap?: number; lean?: number }): void {
  const { neck } = d.at, k = d.male ? 1 : 0.86, zc = neck[2] - 0.006, gap = o.gap ?? 0.5, foot = neck[1] - 0.045, R = (y: number) => (0.092 + (o.lean ?? 0.16) * max(0, y - foot)) * k;
  const layer = (from: number, to: number, lower: number, narrower: number) => wide((x, y, z) => { const a = abs(atan2(x, z - zc)), off = hypot(x * 1.04, (z - zc) * 0.96) - R(y), top = neck[1] + o.up * k - lower - 0.045 * ease(1.9, gap, a) - 0.048 * (z - zc); return max(abs(off - (from + to) / 2) - (to - from) / 2, y - top, foot + 0.32 * (z - zc) - y, (gap + narrower - a) * 0.08) * 0.85; });
  d.open(undefined, 460, dye(layer(-0.0025, 0.0062, 0, 0), 'cloth', o.color ?? '#e6e6e6', o.look ?? COAT), 0.0046); d.open(undefined, 300, dye(layer(-0.0085, 0.0005, 0.0045, 0.05), 'cloth', o.inner ?? '#dedede', o.lining ?? TRIM), 0.0048);
}
/** A scarf: wound twice round the neck, one end in front, the long one down the back. */
function scarf(d: Dress, on: Field, o: Cloth = {}): void {
  const { neck, chest, waist } = d.at, k = d.male ? 1 : 0.86, zc = neck[2] + 0.002, yc = neck[1] + 0.016, tinted_ = (s: Shape) => dye(s, 'cloth', o.color ?? '#e9e9e9', o.look ?? TRIM);
  const wound = wide((x, y, z) => { const a = atan2(x, z - zc), r = hypot(x, (z - zc) * 0.95) - 0.078 * k, v = y - yc + 0.34 * (z - zc) - 0.007 * sin(a * 2 + 1), thick = 0.0225 + 0.004 * noise(a * 2.2, 3, 1); return (hypot(r, v * 0.62) - thick + 0.0042 * abs(sin(v * 150 + a * 1.6))) * 0.7; });
  d.open(undefined, 720, tinted_(wound), 0.005);
  /** One end: it narrows where it comes out of the knot, falls in rows, and has a fringe. */
  const tail = (x0: number, slant: number, half_: number, from: number, to: number, way: Side, seed: number): Shape => wide((x, y, z) => {
    const t = clamp((from - y) / (from - to)), u = x - x0 - slant * t - 0.006 * sin(t * 7 + seed), w = half_ * (0.62 + 0.38 * ease(0, 0.35, t)), rows = 0.0032 * sin(u * 150 + seed) * (1 - 0.4 * t);
    const e = on(x, y, z) - 0.0085 - rows - 0.004 * noise(u * 20, y * 11, seed), slot = (abs((((u + 1) / 0.0105) % 1) - 0.5) - 0.32) * 0.0105, fringe = min(slot, to + 0.022 - y); return max(abs(e) - 0.0055, abs(u) - w, to - y, y - from, -z * way, fringe) * 0.75;
  });
  d.open(undefined, 420, tinted_(tail(0.028 * k, 0.03, 0.043 * k, neck[1] - 0.005, chest[1] - 0.055, 1, 1)), 0.0045);
  d.open(undefined, 660, tinted_(tail(-0.02 * k, -0.018, 0.056 * k, neck[1] + 0.005, waist[1] - 0.13, -1, 4)), 0.0048);
}
function advocate(b: Body): Dress {
  const d = new Dress(b), { hip, knee, chest, waist, wrist } = d.at;
  trousers(d, { tris: 2000, top: hip[1] + 0.004 }); const c = coat(d, { hem: knee[1] + 0.05, flare: 0.034, vent: hip[1] - 0.03, open: hip[1] + 0.02, neck: chest[1] + 0.07, lining: { color: '#d8d8d8', look: TRIM } });
  highCollar(d, { up: 0.1 }); scarf(d, c.outside); boots(d, { color: '#43393a', straps: null, toe: '#352d2e' }); gloves(d, { color: '#5a4a48' });
  // cuffs turned back, a slim belt, a clasp at the collar that translates, and a small unit that nobody notices
  d.soft(340, dye(plate(b, 0.0355, sleeve(wrist[0] - 0.092, wrist[0] - 0.018), 0.008), 'cloth', '#dedede', TRIM), 0.0055);
  belt(d, { at: waist[1] - 0.055, wide: 0.014, color: '#3a3234', on: c.outside, purses: [[-52, 0.03, 0.026, '#4c4144'], [118, 0.036, 0.03, '#4c4144']] });
  d.hard('spine_01', 300, onBody(b, union(dye(box(0.03, 0.024, 0.011, 0.007), 'hull', FRAME), lit(move(box(0.017, 0.0065, 0.003, 0.002), 0, 0.006, 0.01), CYAN, 0.6), dye(move(box(0.0065, 0.0045, 0.003, 0.0015), 0.013, -0.011, 0.0105), 'plaster', ORANGE)), waist[1] - 0.055, 44, 0.05), 0.0032);
  const stud: P3 = [-0.052, chest[1] + 0.118, 0]; stud[2] = zero(c.outside, stud[0], stud[1]);
  d.hard('spine_03', 160, move(turn(union(dye(turn(cyl(0.0135, 0.0055, 0.002), 90), 'hull', '#c9a55a'), lit(move(turn(cyl(0.006, 0.0035, 0.001), 90), 0, 0, 0.005), CYAN, 0.7)), -24, -18, 0), ...stud), 0.003);
  return d;
}

// ---- two people with clothes of their own ------------------------------------------------------------------------------------------
/** Colonel Haverkamp: thirty years below ground, and not one thread loose. A long dark coat closed with bars of copper, and a key card. */
function haverkamp(b: Body): Dress {
  const d = new Dress(b), { hip, knee, chest, waist, wrist, ankle, neck } = d.at, copper = '#e2e0dc';
  // straight trousers over flat shoes
  d.open(undefined, 1400, dye(cloth(b, 0.0125, both(below(hip[1] - 0.024), above(ankle[1] + 0.012)), { folds: d.folds.slice(3, 4).map(f => ({ ...f, deep: 0.007 })), seed: 3, drape: 0.035, loose: (_x, y) => 0.012 * ease(knee[1], ankle[1], y) }), 'cloth', '#d8d8d8', LEGS), 0.0065);
  d.soft(560, dye(cloth(b, 0.0125, both(below(ankle[1] + 0.03), above(0.012)), { drape: 0.01 }), 'leather', '#2b2a2c'), 0.006); d.soft(300, dye(plate(b, 0.0175, below(0.024), 0.004), 'leather', '#1f1f21'), 0.006);
  const c = coat(d, { hem: knee[1] - 0.03, flare: 0.016, waves: 7, vent: hip[1] - 0.12, open: hip[1] - 0.03, tris: 5000 });
  highCollar(d, { up: 0.062, gap: 0.3, lean: 0.1, lining: {}, inner: '#e6e4da' });
  // bare hands, and the cuffs of a white shirt
  d.parts.push(hands(b, null)); d.soft(260, dye(plate(b, 0.0098, sleeve(wrist[0] - 0.05, wrist[0] + 0.024), 0.003), 'cloth', '#e6e4da'), 0.0048);
  // a panel down the front, and five bars that close it
  d.soft(420, dye(onCoat(c, 0.0052, both(wide(x => abs(x) - 0.034), front(0), band(hip[1] - 0.022, neck[1] - 0.012)), 0.004), 'cloth', '#f0f0f0', COAT), 0.0055);
  const bars = [0.128, 0.068, 0.008, -0.052, -0.112].map(v => { const y = chest[1] + v; return move(box(0.026, 0.0062, 0.0052, 0.0028), 0, y, zero(c.outside, 0, y) + 0.0075); });
  d.soft(300, dye(union(...bars), 'hull', copper, TRIM), 0.0034);
  // cuffs with one line of copper, and half a belt at the back with two studs
  d.soft(320, dye(plate(b, 0.0355, sleeve(wrist[0] - 0.085, wrist[0] - 0.018), 0.006), 'cloth', '#f0f0f0', COAT), 0.0055); d.soft(300, dye(plate(b, 0.0395, sleeve(wrist[0] - 0.08, wrist[0] - 0.069), 0.003), 'hull', copper, TRIM), 0.0036);
  const y = waist[1] - 0.06; d.soft(300, dye(onCoat(c, 0.0065, both(band(y - 0.017, y + 0.017), half([0, 0, 1], -0.04)), 0.004), 'cloth', '#f4f4f4', COAT), 0.0055);
  const studs = [0.075, -0.075].map(x => { let z = -0.4; while (c.outside(x, y, z) > 0.001) z += max(0.0006, c.outside(x, y, z) * 0.7); return move(sphere(0.0095), x, y, z - 0.005); }); d.soft(140, dye(union(...studs), 'hull', copper, TRIM), 0.003);
  // the key card
  const at: P3 = [0.078, chest[1] + 0.03, 0]; at[2] = zero(c.outside, at[0], at[1]) + 0.004;
  d.hard('spine_03', 200, move(turn(union(dye(box(0.0175, 0.026, 0.0024, 0.002), 'plaster', '#eceae2'), dye(move(box(0.0178, 0.0052, 0.0032, 0.001), 0, -0.0125, 0), 'plaster', ORANGE), dye(move(box(0.0062, 0.0075, 0.0045, 0.002), 0, 0.03, 0), 'hull', STEEL)), 0, 22, 0), ...at), 0.0028);
  return d;
}
/** A woven band: a wave between two edges, over and over. `along` and `across` in metres, `half_` its half width. */
function woven(s: Shape, along: Field, across: Field, half_: number, step = 0.032): Shape {
  const [edge, ground, wave, dot] = ['#e4d9bd', '#b0633c', '#6fa39a', '#e4d9bd'].map(v => dye(s, 'cloth', v, { vary: 0.05 }));
  return { ...s, m: (x, y, z, o) => { const v = across(x, y, z) / half_, u = (((along(x, y, z) / step) % 1) + 1) % 1, crest = 0.34 * sin(u * 2 * PI); (abs(v) > 0.74 ? edge : abs(v - crest) < 0.24 ? dot : v > crest ? wave : ground).m(x, y, z, o); } };
}
/** Aafke Rungholt: the gear of Carillon over what people wear at home in Haven, a quilted coat with woven bands and boots on wooden soles. */
function rungholt(b: Body): Dress {
  const d = new Dress(b), { hip, knee, wrist, neck, shoulder } = d.at, size = 0.1, end = wrist[0] - 0.024, hem = knee[1] + 0.165;
  // stitched in lozenges: round the trunk by the angle, along the sleeves by the distance
  const stitch: Field = (x, y, z) => { const arm = abs(x) > shoulder[0] + 0.01, u = arm ? abs(x) : atan2(x, z + 0.02) * 0.166, v = arm ? atan2(y - shoulder[1], z - shoulder[2]) * 0.052 : y; return abs(sin((PI * (u + v)) / size)) * abs(sin((PI * (u - v)) / size)); };
  const quilt = (s: Shape): Shape => { const [deep, pale] = ['#1d3459', '#2f4d7d'].map(v => dye(s, 'cloth', v)), t = pale.m; return { ...s, m: (x, y, z, o) => (stitch(x, y, z) < 0.09 ? deep.m : t)(x, y, z, o) }; };
  trousers(d, { tris: 1900, top: hip[1] - 0.014 }); const c = coat(d, { hem, flare: 0.018, waves: 6, open: hip[1] - 0.02, thick: 0.0175, pad: (x, y, z) => 0.0105 * sqrt(stitch(x, y, z)), paint: quilt, end, lining: { color: '#a5895a' }, tris: 5600 });
  d.open(undefined, 700, woven(onCoat(c, 0.0035, band(hem - 0.004, hem + 0.044)), (x, _y, z) => atan2(x, z + 0.02) * 0.2, (_x, y) => y - hem - 0.02, 0.024), 0.0048);
  const cuff = clip(wide((x, y, z) => c.outside(x, y, z) - 0.0035), sleeve(end - 0.05, end + 0.004), 0.003), edge = onCoat(c, 0.0035, both(wide(x => abs(x) - 0.021), front(0), band(hem + 0.044, neck[1] - 0.03)));
  d.soft(520, woven(cuff, (_x, y, z) => atan2(y - wrist[1], z - wrist[2]) * 0.056, x => abs(x) - end + 0.023, 0.027), 0.0048); d.open(undefined, 520, woven(edge, (_x, y) => y, x => x, 0.021), 0.0048);
  rolledHood(d, { color: '#e4dac4', look: {} }); softBoots(d, { sole: '#b58c58', soleOf: 'planks', toe: '#5a3c28', shaft: '#6e4c33', cuff: '#d9cfb8' }); gloves(d, { color: '#8a6a48', cuff: '#5c4632' });
  coil(d, 4, 0.0108, '#dfab3a', c.even); climbing(d, { on: c.outside, loops: false }); mastLamp(d); lumbarPack(d, 0.012); computer(d); lifeUnit(d, { hose: false, out: 0.05 });
  return d;
}

// ---- hair ----------------------------------------------------------------------------------------------------------------------------
// Hair is a volume over the skull, in darker strands, with locks combed over it. Everything here is measured in the space of the skull:
// in metres from the joint of the head, x to the left, y up, z to the front; the eyes are at 0.1, the crown at 0.23, the chin at -0.02.
interface Skull { b: Body; k: number; to: (p: V3) => V3; from: (p: V3) => V3 }
function skullOf(b: Body): Skull {
  const [x, y, j] = b.joint('Head'), woman = b.build.base === 'female', z = j + (woman ? 0.006 : 0.012), k = (b.build.head / 1.13) * (b.build.tall / (woman ? 1.7 : 1.8));
  return { b, k, to: p => [(p[0] - x) / k, (p[1] - y) / k, (p[2] - z) / k], from: p => [x + p[0] * k, y + p[1] * k, z + p[2] * k] };
}
const plus = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v: V3): V3 => { const l = hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Which way a surface faces at a point. */
const facing = (D: Field, p: V3, e = 0.004): V3 => unit([D(p[0] + e, p[1], p[2]) - D(p[0] - e, p[1], p[2]), D(p[0], p[1] + e, p[2]) - D(p[0], p[1] - e, p[2]), D(p[0], p[1], p[2] + e) - D(p[0], p[1], p[2] - e)]);
/** The look of hair: dull as cloth, with the grain of bark in it for the single strands. `v` is how light. */
const BARK = SURFACES.indexOf('bark'), CLOTH = SURFACES.indexOf('cloth');
const hairy = (o: Mat, v: number): void => { o.r = o.g = o.b = min(1, 1.04 * v); o.w.fill(0); o.w[CLOTH] = 0.46; o.w[BARK] = 0.54; o.glow = o.lamp = o.sway = 0; o.slot = 2; };
const asHair = (d: Field, b: Shape['b'], v: number | ((x: number, y: number, z: number) => number)): Shape => ({ d, b, m: (x, y, z, o) => hairy(o, typeof v === 'number' ? v : v(x, y, z)) });

/** Where hair begins: heights by the angle from the front, in degrees. */
type Edge = [degrees: number, height: number][];
const MAN: Edge = [[0, 0.176], [30, 0.172], [48, 0.158], [62, 0.13], [70, 0.082], [80, 0.078], [86, 0.128], [104, 0.12], [118, 0.07], [140, 0.034], [180, 0.026]];
const WOMAN: Edge = [[0, 0.172], [34, 0.168], [52, 0.15], [66, 0.118], [76, 0.094], [84, 0.1], [90, 0.128], [106, 0.12], [120, 0.072], [140, 0.036], [180, 0.026]];
const RECEDING: Edge = [[0, 0.206], [16, 0.204], [26, 0.196], [40, 0.206], [52, 0.176], [62, 0.132], [70, 0.088], [80, 0.08], [86, 0.128], [104, 0.12], [118, 0.07], [140, 0.034], [180, 0.026]];
const SHAVED: Edge = [[0, 0.17], [34, 0.17], [44, 0.166], [50, 0.142], [62, 0.128], [66, 0.09], [80, 0.084], [86, 0.128], [104, 0.12], [118, 0.07], [140, 0.036], [180, 0.03]];
function edgeAt(edge: Edge, x: number, z: number): number { const a = (abs(atan2(x, z + 0.008)) * 180) / PI; let i = 0; while (i < edge.length - 2 && edge[i + 1][0] < a) i++; return mix(edge[i][1], edge[i + 1][1], ease(edge[i][0], edge[i + 1][0], a)) + 0.0022 * noise(x * 170, 2, z * 170); }

/** The volume under the locks: so thick over the skull, thin at the hairline. `more` makes it thicker in places, in the space of the skull. */
function scalp(s: Skull, edge: Edge, thick: number, o: { dark?: number; more?: Field; /** How far it comes down over the forehead, by the place sideways. */ fringe?: (x: number) => number } = {}): Shape {
  const [cx, cy, cz] = s.from([0, 0.11, 0]), D = s.b.distance;
  return asHair((X, Y, Z) => { const d = D(X, Y, Z) / s.k; if (d > 0.07) return (d - 0.045) * s.k; const [x, y, z] = s.to([X, Y, Z]), e = y - edgeAt(edge, x, z) + (o.fringe && z > 0.02 ? o.fringe(x) * ease(0.02, 0.05, z) : 0), t = (thick + (o.more?.(x, y, z) ?? 0)) * ease(-0.005, 0.026, e) - 0.0007; return max(d - t, -0.004 - e * 0.9) * 0.78 * s.k; }, [cx, cy, cz, 0.185 * s.k], o.dark ?? 0.66);
}
/** Grooves of hair that is combed to one place: they run to it from all sides. */
function combedTo(K: V3, many: number, deep: number, seed = 3): Field {
  const axis = unit(plus(K, [0, 0.12, -0.01], -1)), u = unit(cross(axis, [1, 0.01, 0])), v = cross(axis, u);
  return (x, y, z) => { const p: V3 = [x, y - 0.12, z + 0.01], a = atan2(dot(p, v), dot(p, u)), r = hypot(x - K[0], y - K[1], z - K[2]), ridge = 1 - 2 * abs(noise(a * many * 0.5 + 0.35 * noise(a * 3, r * 9, seed), r * 3, seed)); return deep * ease(0.015, 0.06, r) * (0.75 * ridge + 0.3 * noise(a * many * 1.7, r * 6, seed + 4)); };
}

/** One lock: a flat ribbon along a line, pointed where it ends. */
interface Lock { at: V3[]; out: V3[]; wide: number[]; thick: number[]; shade: number }
/** Many locks as one shape. They are solid down to `depth`, so that there are no gaps under them. Small boxes remember which pieces are near, so that hundreds of locks stay quick. */
function bundle(list: Lock[], k = 0.0024, depth = 0.011): Shape {
  const cell = 0.012, far = 0.012, boxes = new Map<number, number[]>(), key = (i: number, j: number, l: number) => (i + 500) * 1e6 + (j + 500) * 1e3 + l + 500, seg: [lock: number, piece: number][] = [], lo: V3 = [9, 9, 9], hi: V3 = [-9, -9, -9];
  for (const [n, l] of list.entries()) for (let i = 0; i < l.at.length - 1; i++) {
    const a = l.at[i], b = l.at[i + 1], w = max(l.wide[i], l.wide[i + 1], depth) + far, id = seg.push([n, i]) - 1, from = [0, 1, 2].map(c => min(a[c], b[c]) - w), to = [0, 1, 2].map(c => max(a[c], b[c]) + w);
    for (let c = 0; c < 3; c++) { lo[c] = min(lo[c], from[c] + far); hi[c] = max(hi[c], to[c] - far); }
    for (let x = Math.floor(from[0] / cell); x <= Math.floor(to[0] / cell); x++) for (let y = Math.floor(from[1] / cell); y <= Math.floor(to[1] / cell); y++) for (let z = Math.floor(from[2] / cell); z <= Math.floor(to[2] / cell); z++) { const q = key(x, y, z), had = boxes.get(q); if (had) had.push(id); else boxes.set(q, [id]); }
  }
  /** Distance to one piece, and how far along it. */
  const piece = (l: Lock, i: number, x: number, y: number, z: number): [number, number] => {
    const a = l.at[i], b = l.at[i + 1], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], h = clamp((px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz || 1e-9)), qx = px - ux * h, qy = py - uy * h, qz = pz - uz * h, w = mix(l.wide[i], l.wide[i + 1], h), e = mix(l.thick[i], l.thick[i + 1], h), o = l.out[i], r = l.out[i + 1];
    const dn = qx * mix(o[0], r[0], h) + qy * mix(o[1], r[1], h) + qz * mix(o[2], r[2], h), dt = sqrt(max(0, qx * qx + qy * qy + qz * qz - dn * dn)), up = max(dn, 0), k0 = hypot(dt / w, up / e), k1 = hypot(dt / (w * w), up / (e * e)); return [max(k1 < 1e-6 ? -min(w, e) : (k0 * (k0 - 1)) / k1, -dn - depth), (i + h) / (l.at.length - 1)];
  };
  const near = (x: number, y: number, z: number) => boxes.get(key(Math.floor(x / cell), Math.floor(y / cell), Math.floor(z / cell))), c: V3 = [0, 1, 2].map(i => (lo[i] + hi[i]) / 2) as V3;
  return {
    b: [...c, hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2],
    d: (x, y, z) => { const ids = near(x, y, z); if (!ids) return far; let d = 9, own = 9, last = -1; const close = () => { const h = max(k - abs(d - own), 0) / k; d = min(d, own) - h * h * k * 0.25; }; for (const id of ids) { const [n, i] = seg[id]; if (n !== last) { if (last >= 0) close(); own = 9; last = n; } own = min(own, piece(list[n], i, x, y, z)[0]); } close(); return min(d, far); },
    m: (x, y, z, o) => { let d = 9, v = 0.9; for (const id of near(x, y, z) ?? []) { const [n, i] = seg[id], [e, t] = piece(list[n], i, x, y, z); if (e < d) { d = e; v = list[n].shade * (0.78 + 0.3 * t); } } hairy(o, v); },
  };
}
interface Style {
  many: number; long: number | ((p: V3) => number); wide: number; thick: number; /** How far roots and tips stand off what they lie on. */ root?: number; tip?: number;
  /** Which way hair runs at a place on the head. */ comb: (p: V3, gone: number) => V3; /** 1 lies close, 0 falls freely. */ hug?: (p: V3) => number;
  /** Only where this is true. */ only?: (p: V3) => boolean; /** Width of the tips, 0 to 1. */ blunt?: number; /** Cut off at this height. */ low?: number; mess?: number; seed?: number; /** How far down the head the roots go: 1 is halfway. */ deep?: number; edge?: Edge;
}
/** Let locks grow out of a surface and comb them. */
function grown(s: Skull, on: Field, st: Style): Lock[] {
  const r = rand(st.seed ?? 7), step = 0.008 * s.k, list: Lock[] = [], C = s.from([0, 0.125, -0.008]), root = st.root ?? 0.002, lift = st.tip ?? 0.006;
  for (let i = 0; list.length < st.many && i < st.many * 12; i++) {
    const a = ((i * 0.754877666 + r() * 0.02) % 1) * 2 * PI, y = 1 - ((i * 0.569840296 + r() * 0.02) % 1) * (st.deep ?? 1.75), q = sqrt(max(0, 1 - y * y)), dir: V3 = [q * sin(a), y, q * cos(a)]; let t = 0.24;
    for (let k = 0; k < 90; k++) { const d = on(...plus(C, dir, t)); if (d < 0.0008) break; t -= max(0.0008, d * 0.8); if (t < 0.02) break; }
    let p = plus(C, dir, t); const at0 = s.to(p); if (at0[1] < edgeAt(st.edge ?? WOMAN, at0[0], at0[2]) + 0.003 || (st.only && !st.only(at0))) continue;
    const long = (typeof st.long === 'number' ? st.long : st.long(at0)) * mix(0.8, 1.16, r()) * s.k, wide_ = st.wide * mix(0.72, 1.28, r()) * s.k, thick = st.thick * mix(0.8, 1.2, r()) * s.k, twist = (r() - 0.5) * 2 * (st.mess ?? 0.12), up = mix(0.8, 1.25, r()), total = min(44, max(3, Math.round(long / step))), L: Lock = { at: [], out: [], wide: [], thick: [], shade: mix(0.84, 1.1, r()) };
    p = plus(p, facing(on, p), root);
    for (let k = 0; k <= total; k++) {
      const f = k / total, n = facing(on, p), here = s.to(p), slim = 1 - (1 - (st.blunt ?? 0.25)) * ease(0.55, 1, f) ** 1.3;
      L.at.push(p); L.out.push(n); L.wide.push(max(0.0026, wide_ * (0.5 + 0.5 * ease(0, 0.22, f)) * slim)); L.thick.push(max(0.0016, thick * (0.55 + 0.45 * ease(0, 0.25, f)) * (1 - 0.6 * ease(0.7, 1, f))));
      let d = unit(st.comb(here, f)); d = plus(d, cross(d, n), twist); const hug = st.hug?.(here) ?? 1, into = dot(d, n); if (hug > 0.5 || (into < 0 && on(...p) < 0.02)) d = plus(d, n, -into); p = plus(p, unit(d), step);
      const want = mix(root, lift * up, f) * s.k, now = on(...p); p = plus(p, facing(on, p), (now < want ? want - now : (want - now) * hug) * 0.7); if (st.low !== undefined && s.to(p)[1] < st.low + 0.012 * noise(p[0] * 60, 3, p[2] * 60)) break;
    }
    if (L.at.length > 2) list.push(L);
  } return list;
}
const onHead = (shape: Shape, tris: number, res = 0.0036): Layer => ({ shape: tilted(shape), on: 'Head', tris, res, whole: true });
/** Volume and locks together. */
function hairdo(s: Skull, base: Shape, st: Style | Style[], tris = 2400, ...more: Shape[]): Layer { const list = [st].flat().flatMap(one => grown(s, base.d, one)); return onHead(blend(0.0024, base, ...(list.length ? [bundle(list)] : []), ...more), tris); }

// ---- ways to comb
const falling = (p: V3): V3 => [p[0] * 2.5, p[2] > 0.03 ? 0.25 : -0.7, -1];
/** To one place: a knot, a tail. */
const towards = (to: V3) => (p: V3): V3 => unit(plus(to, p, -1));
/** From a parting to both sides and then down; `behind` takes it away from the face, `curl` turns the tips in. */
const parted = (at: number, o: { behind?: number; curl?: number } = {}) => (p: V3): V3 => {
  const [x, y, z] = p, s = x > at ? 1 : -1, down = ease(0.2, 0.13, y), r = hypot(x, z + 0.01) || 1, in_ = (o.curl ?? 0) * ease(0.05, 0, y); return [mix(s, 0.12 * s, down) - (x / r) * in_, mix(-0.2, -1, down), mix(-0.3, z > 0.01 ? -(o.behind ?? 0.7) : 0.05, down) - (z / r) * in_];
};

// ---- shapes of hair
/** Hair that falls free from the widest place of the head, to a height: a bob, or longer. */
interface Fall { low: number; /** Where it is parted, sideways. */ part: number; /** How far it stands off. */ out?: number; /** How far the tips turn in. */ turn?: number; /** Where it begins beside the face, in degrees: at the top and at the tips. */ face?: [number, number]; top?: number; clumps?: number; dark?: number; seed?: number; fringe?: (x: number) => number }
function fallen(s: Skull, o: Fall): Shape {
  const { low, part, out = 0, turn: turned = 0.02, face = [58, 50], top = 0.017, clumps = 34, seed = 2 } = o, D = s.b.distance, [cx, cy, cz] = s.from([0, 0.09, -0.01]);
  const cap = scalp(s, WOMAN, top, { fringe: o.fringe, more: (x, y, z) => { const over = ease(0.16, 0.2, y), rise = 0.004 * exp(-(((x - part) / 0.05) ** 2)), groove = 0.0075 * exp(-(((x - part) / 0.006) ** 2)) * ease(-0.06, -0.02, z); return over * (rise - groove + 0.0026 * (1 - 2 * abs(noise(z * 38 + seed, x * 7, y * 7)))) + 0.004 * ease(0.17, 0.12, y); } });
  return asHair((X, Y, Z) => {
    const c = cap.d(X, Y, Z), [x, y, z] = s.to([X, Y, Z]); if (y > 0.19 || y < low - 0.03) return min(c, max(0.012, (low - y) * 0.8) * s.k);
    // clumps that sway a little on the way down, each of its own length
    const a = atan2(x, z + 0.012), q = a * clumps * 0.5 + 0.45 * sin(y * 22 + a * 3 + seed), ridge = 1 - 2 * abs(noise(q * 0.8, y * 6, seed)), length = low + 0.009 * noise(q * 0.45, 1, seed), t = clamp((0.13 - y) / (0.13 - low));
    const side_ = (abs(a) * 180) / PI, edge = mix(face[0], face[1], ease(0.05, 0.9, t)) + 4 * noise(y * 26, 4, seed + (x > 0 ? 7 : 0)), close = ease(edge + 40, edge + 8, side_);
    // beside the face it lies against the cheek, at the back it stands off; the tips turn in
    // at the ears it is as wide as the hair above it, at the jaw it is widest
    const R = hypot(sin(a) * (0.0905 + out + 0.0095 * ease(0, 0.55, t)), cos(a) * (0.108 + out)) - turned * ease(0.6, 1, t) ** 1.4 + 0.0024 * ridge, half_ = mix(0.0095, 0.0068, t) * (1 - 0.3 * close), away = mix(hypot(x, z + 0.012) - R, D(X, Y, Z) / s.k - 0.0085 - 0.0022 * ridge, close);
    const sheet = max(abs(away) - half_, length - y, y - 0.165, (edge - side_) * 0.0016) * 0.72 * s.k, h = max(0.022 - abs(c - sheet), 0) / 0.022; return min(c, sheet) - h * h * 0.0055;
  }, [cx, cy, cz, 0.2 * s.k], o.dark ?? 0.78);
}
/** A knot of hair: a rope wound up. */
function knot(s: Skull, at: V3, r: number, axis: V3, shade = 1): Shape {
  const n = unit(axis), u = unit(cross(n, [1, 0.2, 0])), v = cross(n, u), L: Lock = { at: [], out: [], wide: [], thick: [], shade };
  for (let k = 0; k <= 34; k++) { const f = k / 34, a = f * PI * 4.6, q = r * mix(0.8, 0.12, f), p = plus(plus(plus(at, u, cos(a) * q), v, sin(a) * q), n, r * mix(0.1, 0.85, f)); L.at.push(s.from(p)); L.out.push(unit(plus(plus(n, u, cos(a) * 0.9), v, sin(a) * 0.9))); L.wide.push(r * 0.42 * s.k); L.thick.push(r * 0.34 * s.k); }
  return bundle([L], 0.0024, r * 0.4 * s.k);
}
/** A plait: three strands that cross, along a line in the space of the skull. */
function plait(s: Skull, pts: V3[], fat: number[], turns: number): Shape {
  const n = 36, curve = (t: number): V3 => { const f = t * (pts.length - 1), i = min(pts.length - 2, Math.floor(f)), u = f - i, P = (k: number) => pts[clamp(k, 0, pts.length - 1)], c = (k: number) => { const [a, b, e, g] = [P(i - 1)[k], P(i)[k], P(i + 1)[k], P(i + 2)[k]]; return 0.5 * (2 * b + (e - a) * u + (2 * a - 5 * b + 4 * e - g) * u * u + (3 * b - a - 3 * e + g) * u ** 3); }; return [c(0), c(1), c(2)]; };
  const R = (t: number) => { const f = t * (fat.length - 1), i = min(fat.length - 2, Math.floor(f)); return mix(fat[i], fat[i + 1], f - i); };
  return union(...[0, 1, 2].map(q => {
    const L: Lock = { at: [], out: [], wide: [], thick: [], shade: [0.88, 1, 1.1][q] };
    for (let k = 0; k <= n; k++) { const t = k / n, c = curve(t), along = unit(plus(curve(min(1, t + 0.02)), curve(max(0, t - 0.02)), -1)), out = unit([c[0], 0, c[2] + 0.008]), across = unit(cross(along, out)), a = t * turns * 2 * PI + (q * 2 * PI) / 3, r = R(t); L.at.push(s.from(plus(plus(c, across, sin(a) * r * 0.62), out, sin(2 * a) * r * 0.36))); L.out.push(unit(plus(out, across, sin(a) * 0.5))); L.wide.push(r * 0.6 * s.k); L.thick.push(r * 0.46 * s.k); }
    return bundle([L], 0.0024, 0.009);
  }));
}
/** Tight curls: little rings of hair, crowded over a surface, of different sizes. `inside` is negative in the hair. */
function curls(s: Skull, inside: (p: V3) => number, many: number, size: number, lo: V3, hi: V3, seed = 5): Lock[] {
  const r = rand(seed), list: Lock[] = [], put: V3[] = [];
  for (let i = 0; list.length < many && i < many * 80; i++) {
    const p: V3 = [mix(lo[0], hi[0], r()), mix(lo[1], hi[1], r()), mix(lo[2], hi[2], r())], d = inside(p); if (d > 0 || d < -size * 0.9 || put.some(q => hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < size * 0.98)) continue; put.push(p);
    const n = unit([r() - 0.5 + p[0] * 5, r() - 0.4, r() - 0.5 + (p[2] + 0.03) * 5]), u = unit(cross(n, [r() - 0.5, 1, r() - 0.5])), v = cross(n, u), R = size * mix(0.55, 0.85, r()), turns = mix(1.1, 1.7, r()), L: Lock = { at: [], out: [], wide: [], thick: [], shade: mix(0.78, 1.12, r()) }, steps = 11;
    for (let k = 0; k <= steps; k++) { const f = k / steps, a = f * turns * 2 * PI, q = R * mix(1, 0.45, f), c = plus(plus(plus(p, u, cos(a) * q), v, sin(a) * q), n, size * mix(-0.35, 0.55, f)); L.at.push(s.from(c)); L.out.push(unit(plus(plus(n, u, cos(a)), v, sin(a)))); L.wide.push(size * 0.42 * s.k * (1 - 0.35 * ease(0.7, 1, f))); L.thick.push(size * 0.36 * s.k * (1 - 0.3 * ease(0.7, 1, f))); } list.push(L);
  } return list;
}
/** Single strands that have come loose. */
const strands = (s: Skull, list: V3[][], wide_ = 0.0052, thick = 0.0026): Shape => bundle(list.map((pts, i): Lock => { const at = pts.map(p => s.from(p)); return { at, out: at.map(p => facing(s.b.distance, p)), wide: pts.map((_, k) => max(0.0022, wide_ * (1 - 0.7 * ease(0.4, 1, k / (pts.length - 1))))), thick: pts.map(() => thick), shade: 0.95 + (i % 3) * 0.06 }; }), 0.002, 0.004);

// ---- beards
interface Beard { many: number; long: number; /** Extra length on the chin. */ chin: number; thick: number; tip: number; /** Higher on the cheeks. */ cheek?: number; seed?: number; tris?: number; /** How much lower the mouth is than usual. */ drop?: number; lip?: boolean }
/** A beard that grows down and forward, and leaves the mouth free. */
function whiskers(b: Body, o: Beard): Layer {
  const s = skullOf(b), D = b.distance, cheek = o.cheek ?? 0, drop = o.drop ?? 0;
  /** Above zero where it grows. */
  const grows = (x: number, y0: number, z: number): number => {
    const ax = abs(x), y = y0 + drop * ease(0.075, 0.045, y0), top = z > 0.085 ? 0.05 : z > 0.066 ? mix(0.052, 0.05, ease(0.066, 0.085, z)) : mix(0.1, 0.052, ease(0.04, 0.066, z)), rear = y > 0.03 ? mix(0.02, 0.007, ease(0.03, 0.066, y)) : mix(0.046, 0.02, ease(-0.028, 0.03, y)), mouth = hypot(ax / 0.0275, (y - 0.0275) / 0.0095) - 1;
    return min((o.lip === false ? 0.036 - 0.35 * max(0, 0.03 - ax) : top) + cheek - y + 0.003 * noise(x * 150, 1, z * 150), z - rear, z > 0.06 ? mouth * 0.0095 : 1, y + 0.032 - 0.004 * ease(0.03, 0, ax), 0.02);
  };
  const thick = (x: number, y: number) => o.thick * (0.45 + 0.55 * ease(0.07, 0.02, y)) + 0.004 * exp(-((x / 0.03) ** 2)) * ease(0.02, -0.01, y) * (o.many ? 1 : 0.3), [cx, cy, cz] = s.from([0, 0.03, 0.05]);
  const bed = asHair((X, Y, Z) => { const d = D(X, Y, Z) / s.k; if (d > 0.05) return (d - 0.02) * s.k; const [x, y, z] = s.to([X, Y, Z]), g = grows(x, y, z); return max(d - thick(x, y) * (0.35 + 0.65 * ease(0, 0.012, g)), -g * 0.8) * 0.75 * s.k; }, [cx, cy, cz, 0.13 * s.k], 0.72);
  const r = rand(o.seed ?? 3), list: Lock[] = [];
  for (let i = 0; list.length < o.many && i < o.many * 14; i++) {
    const x = (r() - 0.5) * 0.17, y = mix(-0.03, 0.09, r()); let z = 0.16, hit = false; for (let k = 0; k < 70; k++) { const d = D(...s.from([x, y, z])); if (d < 0.0008) { hit = true; break; } z -= max(0.0008, d * 0.85); if (z < 0) break; } if (!hit || grows(x, y, z) < 0.0025) continue;
    let p = s.from([x, y, z]); p = plus(p, facing(D, p), 0.002); const chin = exp(-((x / 0.034) ** 2)) * ease(0.03, -0.005, y), lip = y + drop > 0.036 && z > 0.07, long = (lip ? 0.024 : o.long + o.chin * chin) * mix(0.8, 1.2, r()), n = max(3, Math.round(long / 0.006)), L: Lock = { at: [], out: [], wide: [], thick: [], shade: mix(0.88, 1.14, r()) }, side_ = x < 0 ? -1 : 1, jitter = (r() - 0.5) * 0.5;
    for (let k = 0; k <= n; k++) {
      const f = k / n, out = facing(D, p); L.at.push(p); L.out.push(out); L.wide.push(max(0.0022, 0.0062 * (0.6 + 0.4 * ease(0, 0.2, f)) * (1 - 0.7 * ease(0.5, 1, f)))); L.thick.push(max(0.0014, 0.004 * (1 - 0.6 * ease(0.6, 1, f))));
      let d: V3 = lip ? [side_ * 1.1, -0.55, -0.1] : [-side_ * 0.25 * ease(0.02, 0.06, abs(x)) + jitter * 0.4, -1, 0.5 * ease(0.09, 0.05, z)]; const free = chin * f; d = plus(d, out, -dot(d, out) * (1 - free)); p = plus(p, unit(d), 0.006 * s.k); const want = (0.002 + (o.tip + 0.006 * chin) * f) * s.k, now = D(...p); p = plus(p, facing(D, p), now < want ? (want - now) * 0.8 : (want - now) * 0.7 * (1 - free));
    } list.push(L);
  }
  return onHead(blend(0.002, bed, ...(list.length ? [bundle(list, 0.002)] : [])), o.tris ?? 1200, 0.0034);
}
/** A moustache: locks from the middle of the lip outwards and down. */
function moustache(b: Body, o: { drop?: number; wide?: number; long?: number } = {}): Layer {
  const s = skullOf(b), D = b.distance, r = rand(9), list: Lock[] = [], w = o.wide ?? 0.028, y0 = 0.049 - (o.drop ?? 0);
  for (const s_ of [1, -1] as const) for (let i = 0; i < 9; i++) {
    const x = 0.0012 + (w * i) / 9, y = y0 - 0.12 * x - 0.0065 * r(); let z = 0.17; for (let k = 0; k < 90; k++) { const d = D(...s.from([s_ * x, y, z])); if (d < 0.0008) break; z -= max(0.0006, d * 0.8); if (z < 0.03) break; }
    let p = s.from([s_ * x, y, z]); const n = 5, L: Lock = { at: [], out: [], wide: [], thick: [], shade: mix(0.86, 1.12, r()) }, step = ((o.long ?? 0.021) * mix(0.85, 1.15, r()) * s.k) / n;
    for (let k = 0; k <= n; k++) { const f = k / n, out = facing(D, p), want = (0.003 + 0.0042 * sin(PI * min(1, f + 0.25))) * s.k; p = plus(p, out, want - D(...p)); L.at.push(p); L.out.push(out); L.wide.push(0.0052 * (1 - 0.7 * ease(0.45, 1, f)) * s.k); L.thick.push(0.0038 * (1 - 0.55 * ease(0.5, 1, f)) * s.k); const d: V3 = [s_ * 1, -0.62 - 0.5 * f, 0]; p = plus(p, unit(plus(d, out, -dot(d, out))), step); } list.push(L);
  }
  return onHead(bundle(list, 0.002), 420, 0.003);
}

// ---- on the head -----------------------------------------------------------------------------------------------------------------------
/** Glasses: two round rims and thin arms. */
function glasses(b: Body): Layer {
  const e = eyeOf(b, 1), z = e.z + 0.0205, y = e.y - 0.001, rim = (s: Side) => move(turn(torus(0.0195, 0.00165), 90, s * 7, 0), s * (e.x + 0.0005), y, z - 0.0015), bridge = tube([[-0.0128, y + 0.004, z], [0, y + 0.0065, z + 0.002], [0.0128, y + 0.004, z]], 0.00155, 0.001), arm = (s: Side) => tube([[s * (e.x + 0.0195), y + 0.005, z - 0.004], [s * 0.0815, y + 0.007, z - 0.03], [s * 0.0885, y + 0.004, e.z - 0.075]], 0.00155, 0.001);
  return { shape: tilted(dye(union(rim(1), rim(-1), bridge, arm(1), arm(-1)), 'hull', '#7a5a34')), on: 'Head', tris: 460, res: 0.002, whole: true };
}
/** A band with a lamp on the forehead, over hair of this thickness. */
function headlamp(b: Body, over: number): Layer[] {
  const y = b.joint('Head')[1] + 0.172, tilt = (z: number) => -0.14 * z, strap = wide((x, py, z) => { const e = b.distance(x, py, z); return max(e - over - 0.0045, over - 0.006 - e, abs(py - y - tilt(z)) - 0.0105) * 0.85; });
  const lamp = union(dye(box(0.022, 0.0155, 0.011, 0.005), 'hull', '#4a545b'), lit(move(turn(cyl(0.0095, 0.003, 0.001), 90), 0, 0, 0.0115), LAMP, 0.95), dye(move(box(0.0235, 0.0035, 0.0085, 0.001), 0, 0.0145, 0), 'plaster', ORANGE));
  return [{ shape: tilted(dye(clip(strap, wide((_x, py) => abs(py - y) - 0.05), 0.002), 'cloth', '#3c4348')), on: 'Head', tris: 420, res: 0.0042, whole: true }, { shape: tilted(onBody(b, lamp, y - 0.013, 0, over + 0.008)), on: 'Head', tris: 260, res: 0.0026 }];
}

// ---- the people we know
const maud = (b: Body): Layer[] => {
  const s = skullOf(b), part = 0.026, base = fallen(s, { low: 0.004, part, turn: 0.016, top: 0.017, dark: 0.82, fringe: x => 0.024 * ease(0.03, -0.035, x) + 0.008 * ease(0.03, 0.06, x) });
  return [hairdo(s, base, { many: 52, long: p => (p[1] > 0.17 ? 0.17 : 0.11), wide: 0.0125, thick: 0.0032, root: 0.0006, tip: 0.0016, comb: parted(part, { behind: 0.5, curl: 0.4 }), low: 0.01, blunt: 0.35, mess: 0.13, deep: 1.1 }, 2900), glasses(b)];
};
const idris = (b: Body): Layer[] => { const s = skullOf(b); return [hairdo(s, scalp(s, MAN, 0.008), { edge: MAN, many: 120, long: p => (p[1] > 0.17 ? 0.05 : 0.036), wide: 0.0112, thick: 0.0052, root: 0.002, tip: 0.006, comb: falling, mess: 0.28 }, 2100), whiskers(b, { many: 95, long: 0.021, chin: 0.018, thick: 0.0062, tip: 0.0075 })]; };
const PILAR_KNOT: V3 = [0, 0.168, -0.126];
const pilar = (b: Body): Layer[] => {
  const s = skullOf(b), base = scalp(s, WOMAN, 0.0105, { more: combedTo(PILAR_KNOT, 24, 0.0042), dark: 0.8 });
  return [hairdo(s, base, { many: 26, long: p => min(0.3, hypot(p[0], p[1] - PILAR_KNOT[1], p[2] - PILAR_KNOT[2])), wide: 0.0095, thick: 0.0036, root: 0.001, tip: 0.002, comb: towards(PILAR_KNOT), mess: 0.05, blunt: 0.6 }, 2300, knot(s, PILAR_KNOT, 0.037, [0, 0.35, -1]), strands(s, [[[0.066, 0.152, 0.056], [0.077, 0.128, 0.05], [0.082, 0.1, 0.044], [0.081, 0.07, 0.046]], [[-0.066, 0.152, 0.056], [-0.078, 0.122, 0.048], [-0.082, 0.092, 0.042]], [[0.02, 0.04, -0.082], [0.026, 0.018, -0.082], [0.022, -0.002, -0.08]], [[-0.028, 0.04, -0.078], [-0.033, 0.02, -0.078], [-0.03, 0.002, -0.076]]])), ...headlamp(b, 0.0115)];
};
const teodor = (b: Body): Layer[] => { const s = skullOf(b); return [hairdo(s, scalp(s, RECEDING, 0.0055, { dark: 0.76 }), { edge: RECEDING, many: 120, long: p => (p[1] > 0.19 ? 0.062 : 0.036), wide: 0.0098, thick: 0.004, root: 0.0015, tip: 0.0045, comb: p => [p[0] * 4, p[2] > 0.02 ? 0.1 : -0.8, -1], mess: 0.22 }, 2100), moustache(b, { drop: 0.0045, wide: 0.03, long: 0.024 })]; };
const amadou = (b: Body): Layer[] => { const s = skullOf(b); return [onHead(scalp(s, SHAVED, 0.0066, { dark: 0.92, more: (x, y, z) => 0.0014 * noise(x * 170, y * 170, z * 170) - 0.0022 * ease(0.15, 0.08, y) }), 1300)]; };
/** All her hair in one great puff on the crown. */
const odile = (b: Body): Layer[] => {
  const s = skullOf(b), c: V3 = [0, 0.236, -0.06], ball = (p: V3) => hypot((p[0] - c[0]) / 1.14, (p[1] - c[1]) / 0.88, (p[2] - c[2]) / 1.06) - 0.091 - 0.008 * noise(p[0] * 26, p[1] * 26, p[2] * 26), K: V3 = [0, 0.216, -0.052], [cx, cy, cz] = s.from(c);
  const inner = asHair((x, y, z) => (ball(s.to([x, y, z])) + 0.013) * s.k * 0.85, [cx, cy, cz, 0.115], 0.5);
  return [hairdo(s, scalp(s, WOMAN, 0.0085, { more: combedTo(K, 30, 0.0034), dark: 0.84 }), { many: 14, long: 0.07, wide: 0.008, thick: 0.003, root: 0.001, tip: 0.002, comb: towards(K), mess: 0.05, blunt: 0.6 }, 1100), onHead(blend(0.0018, inner, bundle(curls(s, ball, 96, 0.0205, [-0.12, 0.12, -0.17], [0.12, 0.34, 0.05]), 0.0018, 0.008)), 3000, 0.0038)];
};
const aafke = (b: Body): Layer[] => {
  const s = skullOf(b), K: V3 = [0, 0.125, -0.108], from: (p: V3) => V3 = p => { const k = ease(0.0, 0.07, p[2]) * ease(0.13, 0.17, p[1]), t = towards(K)(p); return [mix(t[0], p[0] > -0.028 ? 1 : -1, k * 0.75), mix(t[1], -0.2, k), mix(t[2], -0.75, k)]; };
  const base = scalp(s, WOMAN, 0.0125, { dark: 0.76, more: (x, y, z) => combedTo(K, 17, 0.0042)(x, y, z) + 0.006 * ease(0.15, 0.21, y) - 0.006 * exp(-(((x + 0.028) / 0.006) ** 2)) * ease(0.02, 0.06, z) * ease(0.15, 0.17, y) });
  return [hairdo(s, base, { many: 46, long: p => min(0.2, hypot(p[0] - K[0], p[1] - K[1], p[2] - K[2]) * 0.95), wide: 0.0135, thick: 0.0052, root: 0.0015, tip: 0.0045, comb: from, mess: 0.13, blunt: 0.35 }, 2500, strands(s, [[[0.058, 0.166, 0.07], [0.075, 0.14, 0.06], [0.084, 0.105, 0.05], [0.083, 0.07, 0.05]], [[-0.055, 0.168, 0.074], [-0.075, 0.138, 0.062], [-0.085, 0.1, 0.05], [-0.086, 0.06, 0.048], [-0.08, 0.035, 0.05]]], 0.0062, 0.003)), onHead(plait(s, [[0, 0.13, -0.112], [0.004, 0.085, -0.128], [0.012, 0.02, -0.13], [0.024, -0.05, -0.128], [0.036, -0.115, -0.112]], [0.024, 0.027, 0.025, 0.021, 0.013], 3.2), 1200), { shape: tilted(dye(move(turn(torus(0.0125, 0.0055), 0, 0, 8), ...s.from([0.0365, -0.112, -0.1125])), 'cloth', '#b0633c')), on: 'Head', tris: 140, res: 0.0036, whole: true }];
};
/** Combed back without mercy, into a knot low in the neck. */
const griet = (b: Body): Layer[] => { const s = skullOf(b), K: V3 = [0, 0.078, -0.112]; return [hairdo(s, scalp(s, WOMAN, 0.0115, { more: (x, y, z) => combedTo(K, 26, 0.0038)(x, y, z) + 0.0045 * ease(0.15, 0.21, y), dark: 0.84 }), { many: 30, long: p => min(0.3, hypot(p[0] - K[0], p[1] - K[1], p[2] - K[2]) * 1.05), wide: 0.0105, thick: 0.0036, root: 0.001, tip: 0.0015, comb: towards(K), mess: 0.04, blunt: 0.6 }, 2300, knot(s, K, 0.036, [0, -0.1, -1]))]; };

// ---- everybody else
/** Short at the sides, longer on top and swept to one side. */
const swept = (b: Body): Layer[] => { const s = skullOf(b); return [hairdo(s, scalp(s, MAN, 0.0062, { more: (_x, y) => 0.012 * ease(0.155, 0.2, y) }), [{ edge: MAN, many: 56, long: 0.085, wide: 0.0145, thick: 0.0062, root: 0.002, tip: 0.009, comb: p => [p[0] > 0.03 ? 0.7 : -1, 0.1, -0.75], mess: 0.2, only: p => p[1] > 0.165 }, { edge: MAN, many: 60, long: 0.028, wide: 0.009, thick: 0.0036, root: 0.001, tip: 0.003, comb: falling, mess: 0.2, only: p => p[1] <= 0.17 }], 2200)]; };
/** Short tight curls. */
const cropped = (b: Body, tall = 0.017): Layer[] => { const s = skullOf(b), base = scalp(s, MAN, 0.0075, { more: (_x, y) => (tall - 0.0075) * ease(0.12, 0.19, y), dark: 0.58 }), over = (p: V3) => base.d(...s.from(p)) / s.k - 0.004; return [onHead(blend(0.0018, base, bundle(curls(s, p => (p[1] > edgeAt(MAN, p[0], p[2]) + 0.004 ? over(p) : 1), 420, 0.0142, [-0.1, 0.03, -0.13], [0.1, 0.26, 0.11], 8), 0.0018, 0.007)), 2600)]; };
/** Tied together in the neck, with a full beard. */
const tied = (b: Body): Layer[] => { const s = skullOf(b), K: V3 = [0, 0.1, -0.118]; return [hairdo(s, scalp(s, MAN, 0.0105, { more: combedTo(K, 20, 0.0046), dark: 0.78 }), { edge: MAN, many: 34, long: p => min(0.3, hypot(p[0] - K[0], p[1] - K[1], p[2] - K[2])), wide: 0.0115, thick: 0.0042, root: 0.001, tip: 0.0025, comb: towards(K), mess: 0.1, blunt: 0.5 }, 2100, knot(s, K, 0.03, [0, 0.1, -1])), whiskers(b, { many: 105, long: 0.026, chin: 0.03, thick: 0.007, tip: 0.0085, drop: 0.004, seed: 5, tris: 1300 })]; };
const shorn = (b: Body): Layer[] => { const s = skullOf(b); return [onHead(scalp(s, MAN, 0.0046, { dark: 0.94, more: (x, y, z) => 0.0009 * noise(x * 170, y * 170, z * 170) }), 1100), whiskers(b, { many: 0, long: 0, chin: 0, thick: 0.0044, tip: 0, tris: 800 })]; };
/** Straight and heavy, down to the brows. */
const heavy = (b: Body): Layer[] => { const s = skullOf(b), low: Edge = [[0, 0.158], [34, 0.154], [50, 0.142], ...MAN.slice(3)]; return [hairdo(s, scalp(s, low, 0.0085, { more: (_x, y) => 0.013 * ease(0.13, 0.2, y) }), [{ edge: low, many: 74, long: p => (p[2] > 0.0 ? 0.09 : 0.075), wide: 0.0135, thick: 0.0062, root: 0.002, tip: 0.0085, comb: p => (p[2] > -0.02 ? [p[0] * 4 + 0.25, -0.35, 1] : [p[0] * 5, -1, -0.6]), mess: 0.14, only: p => p[1] > 0.15 }, { edge: low, many: 46, long: 0.03, wide: 0.009, thick: 0.0036, root: 0.001, tip: 0.003, comb: falling, mess: 0.15, only: p => p[1] <= 0.155 }], 2300)]; };
/** Down to the shoulders, parted, behind the shoulders at the back. */
const long_ = (b: Body): Layer[] => { const s = skullOf(b), part = -0.022; return [hairdo(s, fallen(s, { low: -0.055, part, out: 0.001, turn: 0.012, top: 0.016, face: [70, 78], clumps: 22, seed: 6 }), { many: 62, long: p => (p[1] > 0.17 ? 0.25 : 0.17), wide: 0.0135, thick: 0.0046, root: 0.0015, tip: 0.004, comb: parted(part, { behind: 0.75, curl: 0.2 }), low: -0.055, blunt: 0.18, mess: 0.13, deep: 1.15, seed: 4 }, 2900)]; };
/** Up in one high knot. */
const highKnot = (b: Body): Layer[] => { const s = skullOf(b), K: V3 = [0, 0.232, -0.066]; return [hairdo(s, scalp(s, WOMAN, 0.0092, { more: combedTo(K, 26, 0.0038), dark: 0.82 }), { many: 24, long: p => min(0.24, hypot(p[0] - K[0], p[1] - K[1], p[2] - K[2])), wide: 0.0095, thick: 0.0036, root: 0.001, tip: 0.002, comb: towards(K), mess: 0.05, blunt: 0.6 }, 1900, strands(s, [[[0.064, 0.154, 0.058], [0.077, 0.126, 0.05], [0.081, 0.095, 0.044]], [[-0.064, 0.154, 0.058], [-0.077, 0.13, 0.05], [-0.082, 0.1, 0.045]]])), onHead(knot(s, [0, 0.24, -0.07], 0.045, [0, 1, -0.55]), 700)]; };
/** Short, brushed over to one side. */
const boyish = (b: Body): Layer[] => { const s = skullOf(b); return [hairdo(s, scalp(s, WOMAN, 0.0075, { more: (x, y) => 0.0125 * ease(0.15, 0.2, y) * (1 - 5 * min(0.1, max(-0.05, x))) }), [{ many: 66, long: 0.09, wide: 0.0135, thick: 0.0058, root: 0.002, tip: 0.0085, comb: p => [p[0] > 0.034 ? 0.8 : -1, -0.1, p[2] > 0.03 ? 0.3 : -0.55], mess: 0.2, only: p => p[1] > 0.16 }, { many: 62, long: 0.036, wide: 0.0095, thick: 0.0038, root: 0.001, tip: 0.0035, comb: falling, mess: 0.22, only: p => p[1] <= 0.165 }], 2400)]; };
/** A straight bob with a fringe. */
const fringed = (b: Body): Layer[] => { const s = skullOf(b); return [hairdo(s, fallen(s, { low: 0.018, part: 0, out: 0.001, turn: 0.01, top: 0.017, face: [60, 60], clumps: 30, seed: 9, dark: 0.74 }), [{ many: 56, long: p => (p[1] > 0.17 ? 0.17 : 0.1), wide: 0.0125, thick: 0.0044, root: 0.0015, tip: 0.0035, comb: parted(0, { behind: 0.2, curl: 0.3 }), low: 0.018, blunt: 0.6, mess: 0.07, deep: 1.1, only: p => p[2] < 0.045 || p[1] < 0.15 }, { many: 26, long: 0.115, wide: 0.0135, thick: 0.005, root: 0.002, tip: 0.007, comb: p => [p[0] * 2, p[2] > 0.085 ? -1 : -0.2, 1], hug: () => 1, low: 0.128, blunt: 0.75, mess: 0.06, only: p => p[1] > 0.195 && p[2] > -0.03 }], 3000)]; };
/** Plaited close to the head, and the plaits wound together at the back. */
const rows = (b: Body): Layer[] => {
  const s = skullOf(b), K: V3 = [0, 0.13, -0.118], n = 9, base = scalp(s, WOMAN, 0.0058, { dark: 0.6 }), list: Lock[] = [];
  for (let i = 0; i < n; i++) { const a = mix(-1.02, 1.02, i / (n - 1)); let p = s.from([sin(a) * 0.1, 0.2 - 0.04 * abs(a) ** 1.5, 0.12]); for (let k = 0; k < 60; k++) { const d = base.d(...p); if (d < 0.001) break; p = plus(p, unit(plus(s.from([0, 0.12, -0.01]), p, -1)), max(0.0008, d * 0.7)); } const L: Lock = { at: [], out: [], wide: [], thick: [], shade: i % 2 ? 1.05 : 0.95 }; for (let k = 0; k < 40; k++) { const h = s.to(p), out = facing(base.d, p), left = hypot(h[0] - K[0], h[1] - K[1], h[2] - K[2]); L.at.push(p); L.out.push(out); const bead = 0.72 + 0.28 * abs(sin(k * 1.25)); L.wide.push(0.0088 * bead * min(1, 0.45 + left * 6) * s.k); L.thick.push(0.0072 * bead * s.k); if (left < 0.022) break; const across = -a * 0.35 * ease(0.1, 0.0, h[2]); let d = plus(towards(K)(h), [a * 0.45 * ease(0, 0.09, h[2]) + across * 0, 0.35 * ease(0.03, 0.1, h[2]), 0]); d = plus(d, out, -dot(d, out)); p = plus(p, unit(d), 0.0072 * s.k); p = plus(p, facing(base.d, p), 0.0022 - base.d(...p)); } list.push(L); }
  return [onHead(blend(0.0015, base, bundle(list, 0.0015)), 2500), onHead(knot(s, K, 0.034, [0, 0.2, -1]), 420)];
};

// ---- in the hand -----------------------------------------------------------------------------------------------------------------------
/** The hands of a body: the middle of both fists, and how large hands are. */
interface Grip { b: Body; k: number; right: V3; left: V3 }
function gripOf(b: Body): Grip {
  const k = b.build.base === 'male' ? 1 : 0.94, fist = (s: 'l' | 'r'): V3 => { const h = b.joint(`hand_${s}`), f = b.joint(`middle_01_${s}`); return [h[0] + (f[0] - h[0]) * 0.86, h[1] - 0.03 * k, h[2] + (f[2] - h[2]) * 0.5 + 0.004]; }; return { b, k, right: fist('r'), left: fist('l') };
}
/** Something people carry, for him and for her. */
const tool = (name: string, make: (g: Grip) => Layer[]): Person[] => ([['m', HIM], ['f', HER]] as const).map(([s, b]) => ({ name: `tool_${name}_${s}`, body: b, layers: make(gripOf(b)) }));
const heldBy = (g: Grip, hand: 'right' | 'left', shape: Shape, tris: number, res = 0.003): Layer => ({ shape: tilted(move(grow(shape, g.k), ...g[hand])), on: hand === 'right' ? 'hand_r' : 'hand_l', tris, res, whole: true });
/** Something in the right hand. Sculpt it as if it lay on a table in front of you, pointing to -x with its top towards +z and the grip at the origin; this puts it into the closed hand. */
const inHand = (name: string, make: () => Shape, tris: number, res?: number): Person[] => tool(name, g => [heldBy(g, 'right', make(), tris, res)]);
/** Give a shape axes of its own: where its x, y and z point. */
const along = (s: Shape, X: V3, Y: V3, Z: V3): Shape => { const f = <R>(g: (x: number, y: number, z: number) => R) => (x: number, y: number, z: number): R => g(x * X[0] + y * X[1] + z * X[2], x * Y[0] + y * Y[1] + z * Y[2], x * Z[0] + y * Z[1] + z * Z[2]), [a, b, c, r] = s.b; return { d: f(s.d), b: [X[0] * a + Y[0] * b + Z[0] * c, X[1] * a + Y[1] * b + Z[1] * c, X[2] * a + Y[2] * b + Z[2] * c, r], m: (x, y, z, o) => f((u, v, w) => s.m(u, v, w, o))(x, y, z) }; };
/** A rod along x, and along z. */
const rodX = (r: number, h: number, round = 0.002): Shape => turn(cyl(r, h, round), 0, 0, 90), rodZ = (r: number, h: number, round = 0.002): Shape => turn(cyl(r, h, round), 90);

/** The sidearm: short, blunt, with a light along the barrel. It stuns, mostly. */
const sidearm = (): Shape => union(dye(blend(0.004, move(box(0.052, 0.0135, 0.0175, 0.005), -0.045, 0, 0.034), move(turn(box(0.0155, 0.0125, 0.034, 0.006), 0, 14, 0), 0.006, 0, -0.004)), 'hull', '#343b41'), dye(move(box(0.03, 0.0155, 0.011, 0.004), -0.052, 0, 0.038), 'plaster', SHELL), dye(move(rodX(0.0085, 0.011), -0.103, 0, 0.034), 'hull', '#1f2428'), lit(move(box(0.026, 0.0035, 0.002, 0.001), -0.05, 0, 0.0535), CYAN, 0.8), dye(move(box(0.009, 0.0145, 0.006, 0.002), 0.004, 0, 0.049), 'plaster', ORANGE), dye(move(torus(0.012, 0.0028), -0.022, 0, 0.012), 'hull', '#343b41'));
/** The scanner: a hoop with a thin pane that looks ahead, a small screen for whoever holds it. Upright in the hand of somebody who talks, sideways on a stretched arm. */
const scanner = (): Shape => {
  const at = (s: Shape) => move(s, -0.006, 0, 0.104), hoop = turn(torus(0.043, 0.0082), 0, 0, 90), segment = clip(turn(torus(0.043, 0.0096), 0, 0, 90), wide((_x, y, z) => 0.024 - z + 0.6 * abs(y)), 0.002);
  return union(dye(at(hoop), 'plaster', SHELL), dye(at(segment), 'plaster', ORANGE), lit(at(rodX(0.0405, 0.0028, 0.001)), '#4bbdb6', 0.38), lit(at(box(0.0042, 0.0375, 0.0034, 0.001)), '#d9fffb', 0.95), dye(union(box(0.0125, 0.0128, 0.047, 0.008), move(box(0.0105, 0.018, 0.0105, 0.004), 0.0, 0, 0.05)), 'leather', RUBBER), dye(move(box(0.0095, 0.0215, 0.015, 0.004), 0.012, 0, 0.056), 'hull', FRAME), lit(move(box(0.0025, 0.0165, 0.0105, 0.001), 0.0215, 0, 0.056), CYAN, 0.65), dye(move(rodZ(0.0135, 0.0065), 0, 0, -0.05), 'hull', FRAME), dye(union(...[0.012, -0.004].map(z => move(box(0.004, 0.006, 0.0045, 0.0015), -0.0135, 0, z))), 'hull', STEEL));
};
/** A torch with a bent neck: its tip looks at the work when somebody kneels down to it. */
const welder = (): Shape => {
  const neck = tube([[0, 0, 0.04], [-0.006, 0, 0.066], [-0.034, 0, 0.082], [-0.066, 0, 0.076]], [0.0095, 0.0085, 0.0078, 0.0075], 0.012), way = (s: Shape, far: number): Shape => move(turn(s, 0, -16, 0), -0.066 - far * 0.96, 0, 0.076 - far * 0.28);
  return union(dye(neck, 'hull', '#8b959b'), dye(blend(0.004, box(0.0135, 0.0135, 0.042, 0.009), move(box(0.0165, 0.0155, 0.008, 0.004), 0, 0, 0.037)), 'leather', '#3a4046'), dye(way(rodX(0.0125, 0.0165, 0.003), 0.012), 'bronze', '#a9764a'), dye(way(rodX(0.0305, 0.0028, 0.001), 0.0), 'hull', FRAME), dye(way(rodX(0.0062, 0.0135), 0.038), 'hull', '#2a2e32'), lit(way(sphere(0.0068), 0.054), '#dff2ff', 1), dye(move(rodZ(0.0185, 0.0285, 0.006), 0.002, 0, -0.068), 'plaster', ORANGE), dye(move(rodZ(0.0105, 0.006), 0.002, 0, -0.1), 'hull', STEEL), dye(move(box(0.0045, 0.0052, 0.014, 0.002), -0.0155, 0, 0.012), 'plaster', ORANGE));
};
/** A charge: a drum that fills the fist, three feet folded against one end, a light on the other. */
const charge = (): Shape => {
  const feet = union(...[0, 120, 240].map(a => turn(move(union(box(0.0055, 0.0042, 0.026, 0.002), move(sphere(0.0062), 0, 0, 0.024)), 0, 0.0285, -0.052), 0, 0, a)));
  return union(dye(rodZ(0.0235, 0.047, 0.006), 'leather', RUBBER), dye(union(...[-0.024, -0.008, 0.008, 0.024].map(z => move(turn(torus(0.0232, 0.0028), 90), 0, 0, z))), 'leather', '#3d4449'), dye(union(move(rodZ(0.0315, 0.0165, 0.006), 0, 0, 0.056), move(rodZ(0.0285, 0.0135, 0.005), 0, 0, -0.054)), 'plaster', SHELL), dye(move(rodZ(0.0332, 0.0048, 0.002), 0, 0, 0.052), 'plaster', ORANGE), dye(feet, 'hull', FRAME), dye(move(rodZ(0.021, 0.006, 0.002), 0, 0, 0.072), 'hull', '#343b41'), lit(move(rodZ(0.0135, 0.0045, 0.002), 0, 0, 0.0785), AMBER, 0.95));
};
/** For the medic both hands: a case hangs from the left, the right holds what closes a wound. */
const medkit = (g: Grip): Layer[] => {
  // the case hangs straight down from an arm that hangs, and from one that rests on a knee
  const down = unit([0.83, -0.32, -0.46]), ahead = unit(plus([0.57, 0.36, 0.74], down, -dot([0.57, 0.36, 0.74], down))), across = cross(down, ahead), Y: V3 = [-down[0], -down[1], -down[2]], X = ahead, Z: V3 = [-across[0], -across[1], -across[2]], low = 0.128;
  const lid = union(dye(box(0.098, 0.062, 0.035, 0.013), 'plaster', '#d0cec4'), dye(move(box(0.103, 0.0115, 0.04, 0.005), 0, 0.012, 0), 'plaster', '#ecece8', TRIM), dye(union(...[-0.052, 0.052].map(x => move(box(0.0105, 0.0165, 0.0435, 0.004), x, 0.012, 0))), 'hull', '#7d878d'), lit(move(box(0.0165, 0.0075, 0.0395, 0.003), 0, -0.028, 0), '#58dba8', 0.6)), hung = move(along(lid, X, Y, Z), down[0] * low, down[1] * low, down[2] * low), corner = (s: number): V3 => { const p = plus(plus([0, 0, 0], down, low - 0.062), X, s * 0.05); return p; };
  const bar = dye(rodZ(0.0098, 0.044, 0.004), 'leather', '#5b6569'), straps = dye(union(tube([[0, 0, 0.041], corner(1)], 0.0052, 0.001), tube([[0, 0, -0.041], corner(-1)], 0.0052, 0.001)), 'leather', '#5b6569');
  const sealer = union(dye(blend(0.005, box(0.0125, 0.0125, 0.034, 0.009), move(box(0.044, 0.0135, 0.0145, 0.007), -0.036, 0, 0.037)), 'plaster', '#dcdad0'), dye(move(rodX(0.0098, 0.0165, 0.003), -0.094, 0, 0.037), 'hull', '#7d878d'), lit(move(rodX(0.0072, 0.0095, 0.002), -0.118, 0, 0.037), '#58dba8', 0.95), dye(move(box(0.022, 0.0155, 0.0055, 0.002), -0.034, 0, 0.0485), 'plaster', '#ecece8', TRIM), dye(move(rodZ(0.0112, 0.0165, 0.004), 0.0, 0, -0.044), 'glassy', '#4a8f80'));
  return [heldBy(g, 'right', sealer, 300), heldBy(g, 'left', union(hung, bar, straps), 460, 0.0042)];
};
/** The emitter: a fork of gate alloy that sings. A strap keeps it in the open palm of the left hand, the one that is stretched out. */
const emitter = (g: Grip): Layer[] => {
  const { b, k } = g, h = b.joint('hand_l'), palm: V3 = [h[0] + 0.066 * k, h[1] - 0.026 * k, h[2] + 0.004], F = unit([0.83, -0.49, -0.26]), L = unit(plus([-0.05, 0.39, -0.92], F, -dot([-0.05, 0.39, -0.92], F))), U = cross(L, F), at = (f: number, l: number, u = 0): V3 => [F[0] * f + L[0] * l + U[0] * u, F[1] * f + L[1] * l + U[1] * u, F[2] * f + L[2] * l + U[2] * u];
  const from = 0.034, gapOf = 0.033, tine = (s: number) => tube([at(from + 0.018, 0), at(from + 0.024, s * gapOf * 0.7), at(from + 0.05, s * gapOf), at(from + 0.205, s * gapOf * 0.92)], [0.0088, 0.0088, 0.0078, 0.0062], 0.006), rungs = union(...[0.088, 0.118, 0.148, 0.178].map((f, i) => tube([at(from + f, -gapOf * 0.93), at(from + f, gapOf * 0.93)], 0.0024 + i * 0.0003, 0.001)));
  const fork = union(dye(union(tine(1), tine(-1), tube([at(0.004, 0), at(from + 0.02, 0)], [0.0135, 0.0098], 0.001)), 'bronze', '#6d5c46'), dye(union(...[1, -1].map(s => move(sphere(0.0092), ...at(from + 0.207, s * gapOf * 0.92)))), 'bronze', '#8a7350'), dye(union(...[1, -1].map(s => tube([at(from + 0.052, s * gapOf), at(from + 0.064, s * gapOf)], 0.0102, 0.001))), 'plaster', ORANGE)), base = union(dye(along(box(0.03, 0.013, 0.034, 0.009), [1, 0, 0], [0, 1, 0], [0, 0, 1]), 'hull', FRAME), lit(move(box(0.008, 0.004, 0.018, 0.002), -0.018, -0.0125, 0), CYAN, 0.75));
  const strap = clip(wide((x, y, z) => { const e = b.distance(x, y, z); return max(e - 0.0085, -e - 0.004); }), both(side(1), sleeve(h[0] + 0.05 * k, h[0] + 0.083 * k), half([0, 0, 1], h[2] + 0.046 * k)), 0.003);
  const put = (s: Shape): Shape => move(grow(s, k), ...palm); return [{ shape: tilted(put(union(fork, base))), on: 'hand_l', tris: 480, res: 0.0032, whole: true }, { shape: tilted(put(lit(rungs, CYAN, 0.9))), on: 'hand_l', tris: 90, res: 0.0024, whole: true }, { shape: tilted(dye(strap, 'leather', RUBBER)), on: 'hand_l', tris: 160, res: 0.0042, whole: true }];
};

// ---- everybody ----------------------------------------------------------------------------------------------------------------
// A head fits every suit of the same build: the bones are in the same places.
const BUILD: Record<Base, Build> = { male: { base: 'male', tall: 1.8, limbs: 0.9, trunk: 0.93, shoulders: 0.94 }, female: { base: 'female', tall: 1.7, limbs: 0.97 } };
const HIM = new Body(BUILD.male), HER = new Body(BUILD.female);
const worn = (name: string, d: Dress): Person => ({ name, body: d.b, layers: d.layers, parts: d.parts });
const forBoth = (role: string, make: (b: Body) => Dress): Person[] => [worn(`suit_${role}_m`, make(HIM)), worn(`suit_${role}_f`, make(HER))];
/** Somebody's head: the shape of the face, how much the years show, and what grows on it or is worn on it. */
function headOf(name: string, base: Base, face: Face, age: number, grows: (b: Body) => Layer[]): Person {
  const b = new Body(BUILD[base], shaped(face)), layers = grows(b); return { name, body: b, layers, parts: head(b, { age, hidden: (x, y, z) => layers.some(l => l.shape.d(x, y, z) < -0.0028) }) };
}

export const models: Person[] = [
  // what people wear: the plain suit, one for each profession, and two people with clothes of their own
  worn('suit_m', fieldSuit(HIM)), worn('suit_f', fieldSuit(HER)),
  ...forBoth('vanguard', vanguard), ...forBoth('pathfinder', pathfinder), ...forBoth('wright', wright), ...forBoth('listener', listener), ...forBoth('medic', medic), ...forBoth('advocate', advocate),
  worn('suit_griet', haverkamp(HER)), worn('suit_aafke', rungholt(HER)),
  // what they take in their hands
  ...inHand('sidearm', sidearm, 700), ...inHand('scanner', scanner, 700, 0.0028), ...tool('medkit', medkit), ...inHand('welder', welder, 700, 0.0028), ...inHand('charge', charge, 700, 0.0032), ...tool('emitter', emitter),
  // the first crew
  headOf('face_maud', 'female', { long: 0.35, full: -0.35, nose: 0.35, noseLong: 0.4, bridge: 0.35, lips: -0.55, jaw: 0.15, eyes: -0.1, neck: -0.2 }, 0.95, maud),
  headOf('face_idris', 'male', { wide: 0.45, jaw: 0.5, noseWide: 0.4, nose: 0.2, brow: 0.35, cheeks: 0.3, lips: 0.3 }, 0.45, idris),
  headOf('face_pilar', 'female', { wide: -0.2, jaw: 0.45, chin: 0.2, cheeks: 0.6, full: -0.3, nose: 0.25, bridge: 0.5, brow: 0.4, lips: -0.1, tilt: 0.2 }, 0.2, pilar),
  headOf('face_teodor', 'male', { long: 0.5, wide: -0.1, jaw: -0.2, nose: 0.75, noseLong: 0.4, bridge: 0.3, cheeks: 0.35, full: -0.55, brow: 0.2, lift: 0.4, ears: 0.6, lips: -0.3 }, 0.8, teodor),
  headOf('face_amadou', 'male', { long: 0.25, wide: -0.25, jaw: -0.15, noseWide: 0.55, nose: -0.1, cheeks: 0.7, lips: 0.75, chin: 0.2, eyes: 0.25 }, 0.4, amadou),
  headOf('face_odile', 'female', { wide: 0.15, cheeks: 0.55, full: 0.25, noseWide: 0.6, nose: -0.15, lips: 0.85, mouth: 0.25, eyes: 0.35, lift: 0.4, tilt: 0.3 }, 0.15, odile),
  headOf('face_aafke', 'female', { wide: 0.3, long: -0.3, jaw: 0.1, full: 0.45, nose: -0.35, noseLong: -0.4, lips: 0.2, eyes: 0.5, ears: 0.3 }, 0, aafke),
  headOf('face_griet', 'female', { long: 0.55, wide: -0.2, jaw: 0.35, chin: 0.3, cheeks: 0.7, full: -0.75, nose: 0.5, noseLong: 0.3, bridge: 0.6, lips: -0.85, brow: 0.3, lift: 0.35, neck: -0.4 }, 1, griet),
  // everybody else
  headOf('face_m_1', 'male', { jaw: 0.3, nose: 0.3, brow: 0.3 }, 0.1, swept),
  headOf('face_m_2', 'male', { wide: 0.35, long: -0.3, full: 0.5, noseWide: 0.4, lips: 0.4, eyes: 0.2 }, 0, b => cropped(b)),
  headOf('face_m_3', 'male', { long: 0.4, jaw: -0.3, nose: 0.6, cheeks: 0.4, full: -0.5 }, 0.7, tied),
  headOf('face_m_4', 'male', { wide: 0.5, jaw: 0.6, chin: 0.4, noseWide: 0.5, nose: 0.2, brow: 0.6, ears: 0.5 }, 0.5, shorn),
  headOf('face_m_5', 'male', { wide: -0.4, long: 0.2, nose: -0.2, eyes: 0.4, tilt: 0.5, cheeks: 0.4, lips: 0.1, full: 0.1 }, 0.05, heavy),
  headOf('face_f_1', 'female', { jaw: 0.2, nose: 0.2, cheeks: 0.3 }, 0.1, long_),
  headOf('face_f_2', 'female', { wide: 0.35, full: 0.5, noseWide: 0.45, lips: 0.6, nose: -0.2 }, 0, highKnot),
  headOf('face_f_3', 'female', { long: 0.35, cheeks: 0.6, full: -0.5, nose: 0.45, bridge: 0.4, brow: 0.2 }, 0.6, boyish),
  headOf('face_f_4', 'female', { wide: -0.2, tilt: 0.6, eyes: 0.3, nose: -0.25, cheeks: 0.4, lips: 0.1 }, 0.1, fringed),
  headOf('face_f_5', 'female', { jaw: 0.35, chin: 0.2, noseWide: 0.2, lips: 0.3, brow: 0.2 }, 0.3, rows),
];
