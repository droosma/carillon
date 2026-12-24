// The Reign: an empire of four hundred systems where everybody owes. Tall, narrow, strictly symmetrical:
// stacked bands, broken hoops, blade fins. Bone-white ceramic, oxblood red, grey, and hard red points of light.
// Every subject wears a collar that keeps count. The people inside all this are frightened and tired,
// so faces, necks and hands stay bare wherever the work allows it.
//
// How it is made: a coat is cut from cross-sections of the body with room added, so it hangs like cloth instead of
// following every muscle. Armour is always a row of lapping bands, laid on the coat. Piping, seams and tally marks are
// thin strips of mesh drawn on the finished clothes.
import {
  blend, box, clip, cyl, field, limb, move, noise, rgb, sphere, tinted, tube, turn, union,
  type Mat, type Shape,
} from '../sdf.ts';
import { SURFACES, type Surface } from '../surfaces.ts';
import { keep, puff, shareOf, type Layer, type Part, type Person } from '../people/bake.ts';
import { Body, normals, top, type Build, type P } from '../people/body.ts';
import { shaped, type Face } from '../people/face.ts';
import { bun, hair, strand } from '../people/hair.ts';
import { above, band, below, both, cloth, dye, foldDepth, front, half, inside, lit, plate, type Fold } from '../people/wear.ts';
import { bone, BONES } from '../../../src/view/bones.ts';

const { abs, atan2, cos, floor, hypot, max, min, PI, sign, sin } = Math;
type V3 = [number, number, number];
type Distance = Shape['d'];
type Side = 1 | -1;
const SIDES: Side[] = [1, -1];
const LR = (s: Side): string => (s > 0 ? 'l' : 'r');
const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** From 0 at a to 1 at b, softly. Also works downwards. */
const ease = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Where both of two distances are negative, with a rounded edge between them. */
const corner = (a: number, b: number, r: number): number =>
  hypot(max(a + r, 0), max(b + r, 0)) + min(max(a, b) + r, 0) - r;
/** The nearest of two, melted together over a distance k. */
const melt = (p: number, q: number, k: number): number => {
  const h = max(k - abs(p - q), 0) / k;
  return min(p, q) - h * h * k * 0.25;
};

// ---- colours and materials ----------------------------------------------------------------------------------------
const BONE = '#d2c8b6', ASH = '#8d9092', OXBLOOD = '#7a2222';
const IRON = '#3a3e43', RUBBER = '#26292c', RED = '#ff3a24';
const GLASSY = SURFACES.indexOf('glassy'), SKIN = SURFACES.indexOf('skin');

/** Change the colour of one point: t is how much. */
function stain(o: Mat, color: string, t: number): void {
  const [r, g, b] = rgb(color);
  o.r = mix(o.r, r, t);
  o.g = mix(o.g, g, t);
  o.b = mix(o.b, b, t);
}
/** Glazed ceramic: smooth, with a shine that comes and goes where hands have worn it. */
const ceramic = (s: Shape, color: string = BONE, shine = 0.5): Shape =>
  tinted(dye(s, 'skin', color, { vary: 0.05 }), (x, y, z, o) => {
    const k = shine * (0.85 + 0.3 * noise(x * 9, y * 9, z * 9));
    o.w[GLASSY] = k;
    o.w[SKIN] = 1 - k;
  });
/** A hard red light. */
const spark = (s: Shape, glow = 0.85): Shape => lit(s, RED, glow);
/** Dust that climbs up from the hem, and a little dirt in every hollow. */
const worn = (hem: number, much = 1, dust = '#8d8273'): NonNullable<Person['finish']> => (p, _n, o, ao) => {
  if (o.glow > 0.2) return;
  const [x, y, z] = p, patch = 0.5 + 0.5 * noise(x * 11, y * 7, z * 11);
  stain(o, dust, much * 0.5 * patch * ease(hem + 0.17, hem - 0.12, y));
  stain(o, '#2a2624', much * 0.3 * patch * ease(0.75, 0.3, ao));
};

// ---- bodies ----------------------------------------------------------------------------------------------------------
/** A body in a long coat. What hangs free below the hips swings with the thighs and trails a little behind the shins,
 *  instead of wrapping round each leg like trousers. */
class Coated extends Body {
  /** How much of the coat the legs move: 1 is all of it, 0 a skirt as stiff as a bell. */
  readonly follow: number;
  /** Half the width of the strip in front that hangs between the legs and goes with neither: for a coat that is closed. */
  readonly still: number;
  constructor(build: Build, bend?: (p: P, base: Build['base']) => P, o: { follow?: number; still?: number } = {}) {
    super(build, bend);
    this.follow = o.follow ?? 0.94;
    this.still = o.still ?? 0;
  }
  override weigh(p: V3): { joint: number[]; share: number[] } {
    const own = super.weigh(p), hip = this.joint('pelvis')[1], knee = this.joint('calf_l')[1];
    // trousers lie close to the skin and move with it; from the belt to the hips there are none, so there the coat may be close too
    const high = ease(hip - 0.2, hip - 0.06, p[1]), free = ease(hip + 0.115, hip - 0.01, p[1]) * ease(mix(0.024, 0.009, high), mix(0.045, 0.017, high), this.distance(...p));
    if (free <= 0) return own;
    const legs = ease(hip + 0.03, hip - 0.2, p[1]) * this.follow;
    const left = p[2] > -0.02 && this.still ? 0.5 + 0.5 * sign(p[0]) * ease(this.still, this.still + 0.03, abs(p[0])) : ease(-0.1, 0.1, p[0]);
    // in front the cloth hangs from the knee; behind, the calf pushes it back
    const shin = ease(knee + 0.1, knee - 0.2, p[1]) * mix(0.85, 0.35, ease(-0.09, 0.07, p[2]));
    const sum = new Map<number, number>(), add = (i: number, v: number) => sum.set(i, (sum.get(i) ?? 0) + v);
    own.joint.forEach((j, k) => add(j, (own.share[k] / 255) * (1 - free)));
    add(bone('pelvis'), free * (1 - legs));
    for (const [s, v] of [['l', left], ['r', 1 - left]] as const) {
      add(bone(`thigh_${s}`), free * legs * v * (1 - shin));
      add(bone(`calf_${s}`), free * legs * v * shin);
    }
    return top(sum);
  }
}
/** The places that clothes are cut to. */
const marks = (b: Body) => ({
  neck: b.joint('neck_01'), head: b.joint('Head'), chest: b.joint('spine_03'), waist: b.joint('spine_02'), hip: b.joint('pelvis'),
  shoulder: b.joint('upperarm_l'), elbow: b.joint('lowerarm_l'), wrist: b.joint('hand_l'),
  thigh: b.joint('thigh_l'), knee: b.joint('calf_l'), ankle: b.joint('foot_l'), toe: b.joint('ball_l'),
});

// ---- heads and hands ---------------------------------------------------------------------------------------------------
const HAND = new Set(BONES.map((b, i) => (/^(hand|thumb|index|middle|ring|pinky)_/.test(b) ? i : -1)).filter(i => i >= 0));
const HEAD = new Set([bone('Head'), bone('neck_01')]);
const WHITE = '#ffffff';

/** Middle and radius of one eyeball, seen from the front. */
function eyeball(b: Body, side: number): { x: number; y: number; z: number; r: number } {
  const p = b.eyes.pos, lo = [9, 9], hi = [-9, -9, -9];
  for (let i = 0; i < p.length; i += 3) {
    if (p[i] * side <= 0) continue;
    for (const k of [0, 1]) { lo[k] = min(lo[k], p[i + k]); hi[k] = max(hi[k], p[i + k]); }
    hi[2] = max(hi[2], p[i + 2]);
  }
  return { x: (lo[0] + hi[0]) / 2, y: (lo[1] + hi[1]) / 2, z: hi[2], r: (hi[0] - lo[0]) / 2 };
}
/** The brows as they came, or thinner: every bit of them drawn towards its own middle. */
function brows(b: Body, thick: number, color: string): Part {
  const s = b.brows, pos = s.pos.slice();
  for (const side of SIDES) {
    // the middle line of each is a parabola: least squares over all of its points
    const at: number[] = [], m = [0, 0, 0, 0, 0], r = [0, 0, 0];
    for (let i = 0; i < pos.length; i += 3) if (pos[i] * side > 0) at.push(i);
    const mid = at.reduce((t, i) => t + pos[i], 0) / (at.length || 1);
    for (const i of at) { const x = (pos[i] - mid) * 50, y = pos[i + 1]; for (let k = 0; k < 5; k++) m[k] += x ** k; for (let k = 0; k < 3; k++) r[k] += y * x ** k; }
    const det = (a: number[]): number => a[0] * (a[4] * a[8] - a[5] * a[7]) - a[1] * (a[3] * a[8] - a[5] * a[6]) + a[2] * (a[3] * a[7] - a[4] * a[6]), A = [m[0], m[1], m[2], m[1], m[2], m[3], m[2], m[3], m[4]], D = det(A) || 1;
    const c = [0, 1, 2].map(k => det(A.map((v, i) => (i % 3 === k ? r[floor(i / 3)] : v))) / D);
    for (const i of at) { const x = (pos[i] - mid) * 50; pos[i + 1] = mix(c[0] + c[1] * x + c[2] * x * x, pos[i + 1], thick); }
  }
  return { skin: { ...s, pos, nor: normals({ pos, idx: s.idx }) }, surface: 'cloth', color, slot: 2, on: 'Head' };
}
/** A bare head with its neck, eyes and brows. `from` is the height where the neck disappears into the clothes. */
function head(b: Body, age: number, o: { from?: number; brow?: number; browColor?: string } = {}): Part[] {
  const from = o.from ?? b.joint('neck_01')[1] - 0.05;
  const woman = b.build.base === 'female', chin = b.joint('Head')[1] + 0.055 * b.build.head;
  const skin = keep(b.skin, i => b.skin.pos[i * 3 + 1] > from && shareOf(b.skin, i, HEAD) > 0.12);
  const eyes = [eyeball(b, 1), eyeball(b, -1)];
  return [
    {
      skin, surface: 'skin', color: WHITE, slot: 1, age,
      face: i => {
        const u = skin.uv[i * 2] / 0.52, v = skin.uv[i * 2 + 1] / 0.52;
        return u < 1 && v < 1 ? [(woman ? 0.5 : 0) + min(0.998, u) * 0.5, v] : [0, 0];
      },
      jaw: ([, y, z]) => clamp((chin + 0.018 - y) / 0.02) * clamp((z - 0.02) / 0.04),
    },
    {
      skin: b.eyes, surface: 'skin', color: WHITE, slot: 6, on: 'Head',
      face: i => {
        const x = b.eyes.pos[i * 3], e = eyes[x > 0 ? 0 : 1];
        return [0.5 + (x - e.x) / e.r / 2, 0.5 + (b.eyes.pos[i * 3 + 1] - e.y) / e.r / 2];
      },
    },
    brows(b, o.brow ?? 1, o.browColor ?? '#d8d8d8'),
  ];
}
/** Hands in gloves, or bare. */
function hands(b: Body, glove: string | null): Part {
  const s = keep(b.skin, i => shareOf(b.skin, i, HAND) > 0.45);
  if (!glove) return { skin: s, surface: 'skin', color: WHITE, slot: 1 };
  return { skin: puff(s, 0.0032), surface: 'leather', color: glove };
}
/** A face with fear or sorrow in it: the inner ends of the brows go up and the outer ends down, the corners of the mouth sink. */
function troubled(f: Face, much: number): (p: P, base: Build['base']) => P {
  const make = shaped(f);
  return (p, base) => {
    const [x, y, z] = make(p, base), ax = abs(p[0]), man = base === 'male', brow = man ? 1.714 : 1.673, mouth = man ? 1.626 : 1.587;
    if (p[2] < 0.03) return [x, y, z];
    const near = (cx: number, cy: number, rx: number, ry: number) => Math.exp(-(((ax - cx) / rx) ** 2) - ((p[1] - cy) / ry) ** 2);
    const lift = 0.0062 * near(0.012, brow + 0.002, 0.014, 0.011) - 0.0042 * near(0.05, brow, 0.016, 0.012);
    const sink = 0.0028 * near(0.024, mouth, 0.009, 0.008);
    return [x, y + much * (lift - sink), z];
  };
}

/** Lines that the years draw on a face: across the forehead, round the eyes, from the nose to the mouth. The painted face of a
 *  woman hardly shows them. `bend` is the one that shaped this head. */
function years(b: Body, bend: (p: P, base: Build['base']) => P, much = 1): Part[] {
  const man = b.build.base === 'male', ey = man ? 1.699 : 1.6565, at = bone('Head'), skin = keep(b.skin, i => shareOf(b.skin, i, HEAD) > 0.5 && b.skin.pos[i * 3 + 2] > 0);
  /** From the face as it came to this face: straight on to the skin. */
  const place = (x: number, y: number): Line[number] => {
    const q = b.fit({ pos: Float32Array.of(x, ey + y, 0.08, 0, 1.7, 0, 0.01, 1.7, 0), nor: new Float32Array(9), uv: new Float32Array(6), idx: Uint32Array.of(0, 1, 2), joint: Uint8Array.from({ length: 12 }, (_, i) => (i % 4 ? 0 : at)), share: Float32Array.from({ length: 12 }, (_, i) => (i % 4 ? 0 : 1)) }, bend).pos;
    let best = -9, n: V3 = [0, 0, 1];
    for (let t = 0; t < skin.idx.length; t += 3) {
      const [i, j, k] = [skin.idx[t] * 3, skin.idx[t + 1] * 3, skin.idx[t + 2] * 3], s = skin.pos, [ax, ay, bx, by, cx, cy] = [s[i], s[i + 1], s[j], s[j + 1], s[k], s[k + 1]];
      const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay), u = ((q[0] - ax) * (cy - ay) - (cx - ax) * (q[1] - ay)) / area, v = ((bx - ax) * (q[1] - ay) - (q[0] - ax) * (by - ay)) / area;
      if (!(area > 0) || u < 0 || v < 0 || u + v > 1) continue;
      const z = s[i + 2] * (1 - u - v) + s[j + 2] * u + s[k + 2] * v;
      if (z > best) { best = z; n = [0, 1, 2].map(c => skin.nor[i + c] * (1 - u - v) + skin.nor[j + c] * u + skin.nor[k + c] * v) as V3; }
    }
    return { p: [q[0], q[1], best], n };
  };
  const out: Part[] = [], line = (pts: [number, number][], w: number, color: string): void => {
    const L: Line = pts.slice(1).flatMap(([x1, y1], i) => { const [x0, y0] = pts[i], n = max(1, Math.round(hypot(x1 - x0, y1 - y0) / 0.006)); return trace(n + 1, t => place(mix(x0, x1, t), mix(y0, y1, t))).slice(i ? 1 : 0); }).filter(q => q.p[2] > -8);
    if (L.length > 2) out.push(strip(b, L, FLAT(w, 0.0006), { color, surface: 'skin', slot: 1, on: 'Head', taper: true }));
  };
  const deep = '#c49e94', soft = '#d4b6ac';
  for (const s of SIDES) {
    line([[s * 0.0175, -0.034], [s * 0.025, -0.046], [s * 0.031, -0.0595], [s * 0.0335, -0.0715]], 0.001 * much, deep);
    line([[s * 0.017, -0.0165], [s * 0.026, -0.0225], [s * 0.037, -0.0215], [s * 0.0455, -0.0155]], 0.0009 * much, soft);
    line([[s * 0.0515, 0.0035], [s * 0.0605, 0.0095]], 0.0006 * much, soft);
    line([[s * 0.052, -0.0015], [s * 0.0615, -0.0005]], 0.0006 * much, soft);
    line([[s * 0.0065, 0.0125], [s * 0.007, 0.0235]], 0.0007 * much, soft);
    line([[s * 0.0285, -0.0775], [s * 0.032, -0.0885]], 0.0008 * much, soft);
  }
  for (const [y, w] of [[0.037, 0.034], [0.0445, 0.031], [0.052, 0.025]] as const) line([[-w, y - 0.001], [-w * 0.4, y + 0.0012], [w * 0.4, y + 0.0012], [w, y - 0.001]], 0.0007 * much, soft);
  return out;
}

// ---- round bodies from cross-sections --------------------------------------------------------------------------------------
/** From the top down: height, half the width, half the depth, how far forward the middle lies. */
type Section = [y: number, wide: number, deep: number, mid: number];
interface Rings {
  read(y: number, c: 0 | 1 | 2): number;
  /** Distance sideways only: it goes on for ever above and below. */
  side: Distance;
  top: number; foot: number;
}
/** `square` is how far from an oval the sections are: 2 is an oval, 4 nearly a box. Corners between the sections are rounded off over `soft`. */
function rings(list: Section[], square: (y: number) => number = () => 2.3, soft = 0.045): Rings {
  const N = 128, first = list[0][0], foot = list[list.length - 1][0];
  const at = (y: number, c: number): number => {
    let i = 1;
    while (i < list.length - 1 && y < list[i][0]) i++;
    return mix(list[i - 1][c + 1], list[i][c + 1], clamp((y - list[i - 1][0]) / (list[i][0] - list[i - 1][0])));
  };
  const table = [0, 1, 2].map(c => Float64Array.from({ length: N + 1 }, (_, i) => {
    const y = mix(first, foot, i / N);
    return (at(y - soft, c) + at(y - soft / 2, c) + 2 * at(y, c) + at(y + soft / 2, c) + at(y + soft, c)) / 6;
  }));
  const read = (y: number, c: number): number => {
    const u = clamp((first - y) / (first - foot)) * N, i = min(N - 1, floor(u));
    return mix(table[c][i], table[c][i + 1], u - i);
  };
  const side: Distance = (x, y, z) => {
    const w = z - read(y, 2), r = hypot(x, w), p = square(y);
    const oval = (abs(x / read(y, 0)) ** p + abs(w / read(y, 1)) ** p) ** (1 / p) || 1e-6;
    return (r - r / oval) * 0.92;
  };
  return { read, side, top: first, foot };
}
/** The body between its first and its last section, with rounded ends. */
function solid(r: Rings, round = 0.02): Shape {
  const mid = (r.top + r.foot) / 2, long = (r.top - r.foot) / 2;
  let wide = 0;
  for (let i = 0; i <= 8; i++) for (const c of [0, 1] as const) wide = max(wide, r.read(mix(r.foot, r.top, i / 8), c) + abs(r.read(mix(r.foot, r.top, i / 8), 2)));
  return field((x, y, z) => corner(r.side(x, y, z), abs(y - mid) - long, round) * 0.92, [0, mid, 0, hypot(wide, long)]);
}
/** From a space of its own to a place on the figure: v runs along `up`, w as near as possible along `ahead`. */
type Place = (u: number, v: number, w: number) => V3;
function framed(at: V3, up: V3, ahead: V3): Place {
  const unit = (v: number[]): number[] => { const l = hypot(...v); return v.map(c => c / l); }, cross = (p: number[], q: number[]) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const Y = unit(up), X = unit(cross(Y, ahead)), Z = cross(X, Y);
  return (u, v, w) => [0, 1, 2].map(i => at[i] + X[i] * u + Y[i] * v + Z[i] * w) as V3;
}
/** For somebody who stands straight whatever his bones do: sculpt him as he should stand in the idle pose, and this carries it back to the
 *  rest pose. `at`, `up` and `ahead` say where a bone is in the idle pose and how it is turned there. */
function upright(b: Body, name: string, at: V3, up: V3, ahead: V3): { point: (p: V3) => V3; line: (l: Line) => Line; shape: (s: Shape) => Shape } {
  const o = b.joint(name), unit = (v: number[]): number[] => { const l = hypot(...v); return v.map(c => c / l); }, cross = (p: number[], q: number[]) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const Y = unit(up), X = unit(cross(Y, ahead)), axes = [X, Y, cross(X, Y)];
  const way = (v: number[]): V3 => axes.map(a => a[0] * v[0] + a[1] * v[1] + a[2] * v[2]) as V3, point = (p: V3): V3 => way([p[0] - at[0], p[1] - at[1], p[2] - at[2]]).map((v, i) => v + o[i]) as V3;
  const back = (x: number, y: number, z: number): V3 => [0, 1, 2].map(i => at[i] + axes[0][i] * (x - o[0]) + axes[1][i] * (y - o[1]) + axes[2][i] * (z - o[2])) as V3;
  return {
    point, line: l => l.map(q => ({ p: point(q.p), n: way(q.n) })),
    shape: s => ({ d: (x, y, z) => s.d(...back(x, y, z)), m: (x, y, z, m) => s.m(...back(x, y, z), m), b: [...point([s.b[0], s.b[1], s.b[2]]), s.b[3]] as Shape['b'] }),
  };
}
/** Something for an arm, sculpted as if the arm hung down: x outwards, y up, z forwards. `side` 1 is the left arm. */
function hanging(b: Body, side: Side, s: Shape): Shape {
  const y0 = b.joint('upperarm_l')[1], [cx, cy, cz, r] = s.b;
  return {
    d: (x, y, z) => s.d(y - y0, -x * side, z), m: (x, y, z, o) => s.m(y - y0, -x * side, z, o),
    b: [-cy * side, y0 + cx, cz, r],
  };
}

// ---- the language: bands, hoops, slits, collars ----------------------------------------------------------------------------
/** A hoop that does not close, standing upright and facing +z: `open` degrees are missing at the top. */
function hoop(r: number, open: number, wide: number, thick: number, round = 0.003): Shape {
  const half = (open * PI) / 360;
  return field((x, y, z) => {
    const q = hypot(x, y), end = (half - abs(atan2(x, y))) * min(q, r);
    return corner(max(abs(q - r) - thick, end), abs(z) - wide, round) * 0.95;
  }, [0, 0, 0, hypot(r + thick, wide)]);
}
/** A row of identical slits, side by side, facing +z. */
const slits = (n: number, pitch: number, w: number, h: number, deep = 0.003): Shape =>
  union(...Array.from({ length: n }, (_, i) => move(box(w, h, deep, min(w, h) * 0.4), (i - (n - 1) / 2) * pitch, 0, 0)));

// ---- cloth ---------------------------------------------------------------------------------------------------------------
/** How far it is from a point to the skin along a line, coming from outside. */
function reach(b: Body, from: V3, way: V3, far = 0.34): number {
  for (let t = far, k = 0; k < 300; k++) {
    const d = b.distance(from[0] + way[0] * t, from[1] + way[1] * t, from[2] + way[2] * t);
    if (d < 0.0006) return t;
    t -= max(0.0008, d * 0.8);
    if (t < 0) break;
  }
  return 0;
}
/** Distance to the skin with its hollows bridged, `out` further away. */
const bridged = (b: Body, r: number, out: number): Distance => (x, y, z) => {
  const q = b.distance, d = q(x, y, z);
  if (d > 0.14) return d - out;
  return min(d, (q(x + r, y, z) + q(x - r, y, z) + q(x, y + r, z) + q(x, y - r, z) + q(x, y, z + r) + q(x, y, z - r)) / 6) - out;
};
/** What somebody measures at a height below the arms: half the width, and how far the front and the back stand out. */
function girth(b: Body, y: number): { side: number; front: number; back: number } {
  const most = (z: Side) => max(...[0, 0.035, 0.07, 0.105].map(x => reach(b, [x, y, 0], [0, 0, z])));
  // the calves lie behind the middle, so one line is not enough
  const wide = max(...[0.03, 0, -0.03, -0.06, -0.09].map(z => reach(b, [0, y, z], [1, 0, 0], 0.26)));
  // higher up the arms are in the way
  return { side: y > b.joint('spine_02')[1] ? min(wide, b.joint('upperarm_l')[0] - 0.025) : wide, front: most(1), back: most(-1) };
}
/** A sleeve that is cut as a plain tube, so that it does not show every muscle. Works for both arms. */
function sleeveTube(b: Body, room: [upper: number, cuff: number]): Distance {
  const { shoulder, elbow, wrist } = marks(b), pts: V3[] = [], r: number[] = [];
  for (const x of [0.16, 0.45, 0.78, 1.06, 1.35, 1.66, 1.97]) {
    const low = x > 1, p = low ? elbow : shoulder, q = low ? wrist : elbow, t = low ? x - 1 : x;
    const at: V3 = [mix(p[0], q[0], t), shoulder[1], mix(p[2], q[2], t)];
    const [up, down, ahead, behind] = ([[0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as V3[]).map(w => reach(b, at, w, 0.1));
    pts.push([at[0], at[1] + (up - down) / 2, at[2] + (ahead - behind) / 2]);
    r.push(max(up + down, ahead + behind) / 2 + mix(room[0], room[1], x / 1.97));
  }
  const arm = tube(pts, r, 0.02);
  return (x, y, z) => arm.d(abs(x), y, z);
}
/** Half the width of an opening, by height: points from the top down. Closed above the first. */
type Gap = [y: number, half: number][];
interface Pattern {
  color: string; slot?: number; lining: string;
  /** From the chest down to the hem: how high, how much room there is at the sides, in front, and behind. */
  rooms?: [y: number, side: number, front: number, back?: number][];
  /** Or its own cross-sections, whatever is inside. */
  sections?: Section[];
  /** Above the belt it is closed, below it hangs. */
  belt: number;
  /** How far up the neck it comes, and how far along the arm. */
  up: number; cuff: number;
  sleeve?: [upper: number, cuff: number];
  front?: Gap; back?: Gap;
  /** How much lower it hangs behind than in front. */
  tail?: number;
  /** Worn over other clothes: that much thicker. */
  over?: number;
  /** Wide sleeves are hollow so far in from their end. */
  hollow?: number;
  /** Number of folds below the belt, how deep they are at the hem, and how much of the front stays flat. */
  pleats?: number; deep?: number; flat?: number;
  seed?: number; creased?: number; thick?: number;
  /** Last touches. `edge` is the distance to the nearest border of the part that hangs. */
  touch?: (x: number, y: number, z: number, o: Mat, edge: number) => void;
}
interface Coat {
  shape: Shape;
  /** The plain cut, without folds, for stiff things that lie on it. */ trunk: Distance; sleeve: Distance;
  /** The outside with its folds, but without the openings: to draw on. */ outside: Distance;
  /** Half the width of the opening in front (1) or behind (-1) at a height; below 0 where it is closed. */ gap(side: Side, y: number): number;
  /** Height of the hem, in front or behind. */ hem(z: number): number;
}
/** Where cloth creases on somebody who stands, points and walks. */
function creases(b: Body, belt: number, deep: number): Fold[] {
  const { elbow: e, shoulder: s } = marks(b), k = b.build.tall / 1.8;
  return [
    { at: [e[0] - 0.015, e[1] - 0.01, e[2]], reach: 0.085, deep: 0.013 * deep, along: 'x', fine: 30 },
    { at: [s[0] + 0.07, s[1] - 0.05, s[2] + 0.02], reach: 0.09, deep: 0.011 * deep, along: 'x', fine: 22 },
    { at: [0.15 * k, belt + 0.055, 0.0], reach: 0.1, deep: 0.013 * deep, along: 'y', fine: 21 },
    { at: [0.1 * k, belt + 0.05, -0.09], reach: 0.09, deep: 0.011 * deep, along: 'y', fine: 21 },
  ];
}
/** A coat in one piece: shoulders that follow the body, sleeves cut as tubes, a straight trunk, and from the belt a skirt
 *  that hangs round both legs and is open where you say. */
function coat(b: Body, o: Pattern): Coat {
  const { neck } = marks(b), { belt, thick = 0.016, pleats = 9, deep = 0.016, flat = 0, seed = 1, up, cuff, tail = 0, over: extra = 0 } = o;
  const cut = rings(o.sections ?? (o.rooms ?? []).map(([y, side, ahead, behind = ahead]): Section => {
    const g = girth(b, y), f = g.front + ahead, r = g.back + behind;
    return [y, g.side + side, (f + r) / 2, (f - r) / 2];
  }), y => mix(2.2, 2.9, ease(belt - 0.1, belt + 0.12, y)));
  const hem = (z: number): number => cut.foot - tail * ease(0.09, -0.15, z), first = cut.top;
  const plain: Distance = (x, y, z) => max(cut.side(x, y, z), y - first);
  const hung: Distance = (x, y, z) => {
    const d = plain(x, y, z);
    if (y > belt - 0.02 || d > 0.08) return d;
    const w = z - cut.read(y, 2), a = atan2(x, w), wave = abs(sin(a * pleats * 0.5 + seed + 0.9 * noise(a * 1.7, y * 1.3, seed)));
    const calm = flat && w > 0 ? ease(flat * 0.8, flat * 1.7, abs(x)) : 1;
    return d - deep * ease(belt - 0.02, cut.foot + 0.05, y) * (wave - 0.62) * calm;
  };
  const wideAt = (g: Gap | undefined, y: number): number => {
    if (!g || y > g[0][0]) return -1;
    let i = 1;
    while (i < g.length - 1 && y < g[i][0]) i++;
    return mix(g[i - 1][1], g[i][1], clamp((y - g[i - 1][0]) / (g[i][0] - g[i - 1][0])));
  };
  const open: Distance = (x, y, z) => wideAt(z > cut.read(y, 2) ? o.front : o.back, y) - abs(x);
  const upper = cloth(b, 0.0145 + extra, both(half([0, 1, 0.4], neck[1] + 0.4 * neck[2] + up), above(belt - 0.03), inside(cuff)), { drape: 0.034, loose: (_x, y) => -0.035 * ease(belt + 0.15, belt + 0.02, y) });
  const [roomy, narrow] = o.sleeve ?? [0.013, 0.012];
  const sleeve = sleeveTube(b, [roomy + extra, narrow + extra]), fold = foldDepth(creases(b, belt, o.creased ?? 1), seed);
  const whole = (skirt: number, x: number, y: number, z: number): number => {
    const arm = max(sleeve(x, y, z), abs(x) - cuff, 0.12 - abs(x));
    const d = melt(melt(upper.d(x, y, z) / 0.84, arm, 0.02), skirt, 0.03);
    return y > belt - 0.08 && d < 0.06 ? d - fold(x, y, z) : d;
  };
  const shape = field((x, y, z) => {
    const skirt = hung(x, y, z);
    let d = whole(skirt, x, y, z);
    if (d > 0.06) return d * 0.8;
    const low = hem(z), slit = open(x, y, z);
    // the border is turned over and sewn, so it is thicker there
    if (y < belt) d -= 0.0035 * ease(0.026, 0.014, min(y - low, -slit));
    // hollow below the belt
    const inner = o.hollow ? -max(sleeve(x, y, z) + 0.009, cuff - o.hollow - abs(x)) : -9;
    return max(corner(max(d, slit), low - y, 0.004), -max(skirt + thick, y - belt), inner) * 0.8;
  }, [0, (first + cut.foot) / 2 + 0.1, 0, 1.15]);
  const painted = tinted(dye(shape, 'cloth', o.color, { slot: o.slot }), (x, y, z, m) => {
    const hangs = y < belt - 0.03 && abs(x) < 0.45;
    if ((hangs && hung(x, y, z) < -thick * 0.7) || (o.hollow && abs(x) > cuff - o.hollow && sleeve(x, y, z) < -0.006)) { stain(m, o.lining, 1); m.slot = 0; }
    o.touch?.(x, y, z, m, hangs ? min(y - hem(z), -open(x, y, z)) : 9);
  });
  /** What is really outermost, still without folds. */
  const outer = (d: Distance): Distance => (x, y, z) => melt(upper.d(x, y, z) / 0.84, d(x, y, z), 0.03);
  return {
    shape: painted, trunk: outer(plain), sleeve: outer(sleeve), hem,
    outside: (x, y, z) => whole(hung(x, y, z), x, y, z),
    gap: (side, y) => wideAt(side > 0 ? o.front : o.back, y),
  };
}
/** A belt or a border that follows the clothes below it. */
const over = (d: Distance, out: number, region: Shape, round = 0.004): Shape =>
  clip(field((x, y, z) => d(x, y, z) - out, [0, 0.9, 0, 1.2]), region, round);
/** Put a shape on the trunk of a coat: straight out from the middle at a height and an angle, its +z pointing outwards. */
function onCoat(trunk: Distance, s: Shape, y: number, angle: number, out = 0, lean = 0): Shape {
  const a = (angle * PI) / 180, sx = sin(a), sz = cos(a);
  let r = 0.4;
  for (let k = 0; k < 60; k++) {
    const d = trunk(sx * r, y, sz * r);
    if (d < 0.0005) break;
    r -= max(0.0008, d * 0.8);
  }
  return move(turn(s, lean, angle, 0), sx * (r + out), y, sz * (r + out));
}

/** Trousers and boots under a coat. `high` is how far above the ankle the boots reach; the trousers stop where the coat hides them: at `upTo`,
 *  and further out than `inner` just above the knee. */
function legs(b: Body, o: { trousers: string; boots: string; high: number; rings?: number[]; ring?: string; upTo?: number; inner?: number; slot?: number; /** Share of the usual triangles, for legs that hardly show. */ cost?: number }): Layer[] {
  const { hip, knee, ankle, toe } = marks(b), boot = ankle[1] + o.high, spend = (n: number): number => Math.round(n * (o.cost ?? 1));
  const crease: Fold[] = [
    { at: [knee[0], knee[1] - 0.01, knee[2] - 0.015], reach: 0.11, deep: 0.013, along: 'y', fine: 27 },
    { at: [knee[0], boot + 0.05, knee[2] - 0.02], reach: 0.07, deep: 0.011, along: 'y', fine: 34 },
  ];
  const ankleFold: Fold[] = [{ at: [ankle[0], ankle[1] + 0.03, ankle[2]], reach: 0.07, deep: 0.008, along: 'y', fine: 34 }];
  const L: Layer[] = [
    { shape: dye(cloth(b, 0.01, both(below(o.upTo ?? hip[1] - 0.2), above(boot - 0.03), o.inner ? field((x, y) => min(abs(x) - (o.inner ?? 0), y - knee[1] - 0.09), [0, 0.9, 0, 3]) : below(3)), { folds: crease, seed: 3, drape: 0.02 }), 'cloth', o.trousers, { slot: o.slot }), tris: spend(1100), res: 0.0075 },
    { shape: dye(cloth(b, 0.0135, both(below(boot), above(0.012)), { folds: ankleFold, seed: 8, drape: 0.012 }), 'leather', o.boots), tris: spend(1200) },
    { shape: dye(plate(b, 0.021, below(0.028), 0.004), 'leather', RUBBER), tris: spend(400) },
    { shape: dye(plate(b, 0.0185, both(below(0.06), front(toe[2] + 0.024)), 0.006), 'leather', '#1f2224'), tris: spend(220) },
  ];
  if (o.rings) L.push({ shape: ceramic(union(...o.rings.map(y => plate(b, 0.0205, band(ankle[1] + y - 0.009, ankle[1] + y + 0.009), 0.004))), o.ring ?? ASH), tris: spend(420), res: 0.0055 });
  return L;
}

// ---- piping, seams and marks: thin strips of mesh drawn on finished clothes -----------------------------------------------------
/** A line on the clothes: where it runs, and which way the cloth faces there. */
type Line = { p: V3; n: V3 }[];
/** Where a line from outside meets the clothes; if it only brushes past them, the place where it comes nearest. */
function land(d: Distance, from: V3, way: V3, far = 0.9): Line[number] {
  let best = 9, at = 0;
  for (let t = 0, k = 0; k < 240 && t < far; k++) {
    const e = d(from[0] + way[0] * t, from[1] + way[1] * t, from[2] + way[2] * t);
    if (e < best) { best = e; at = t; }
    if (e < 0.0004) break;
    t += max(0.0006, e * 0.75);
  }
  const p = [0, 1, 2].map(i => from[i] + way[i] * at) as V3, [x, y, z] = p, h = 0.004;
  const g = [d(x + h, y, z) - d(x - h, y, z), d(x, y + h, z) - d(x, y - h, z), d(x, y, z + h) - d(x, y, z - h)], l = hypot(...g) || 1;
  return { p, n: g.map(v => v / l) as V3 };
}
/** So many points along a line. */
const trace = (n: number, f: (t: number) => Line[number]): Line => Array.from({ length: n }, (_, i) => f(i / (n - 1)));
/** Draw through points [x, y] as somebody sees them who stands in front of the clothes (1) or behind them (-1). */
function draw(d: Distance, pts: [number, number][], side: Side = 1, step = 0.032): Line {
  const line: Line = [];
  pts.slice(1).forEach(([x1, y1], i) => {
    const [x0, y0] = pts[i], n = max(1, Math.round(hypot(x1 - x0, y1 - y0) / step));
    for (let k = i ? 1 : 0; k <= n; k++) {
      line.push(land(d, [mix(x0, x1, k / n), mix(y0, y1, k / n), 0.45 * side], [0, 0, -side]));
    }
  });
  return line;
}
/** Draw round the trunk at a height, from one angle to another: 0 is in front, 90 the left side. */
const drawRound = (d: Distance, y: (angle: number) => number, from: number, to: number, n: number): Line => trace(n + 1, t => {
  const deg = mix(from, to, t), a = (deg * PI) / 180;
  return land(d, [sin(a) * 0.46, y(deg), cos(a) * 0.46 - 0.02], [-sin(a), 0, -cos(a)]);
});
/** Round an upright axis at x, z: 0 is in front, 90 the side of +x. */
const drawAbout = (d: Distance, [x, y, z]: V3, from: number, to: number, n: number, out = 0.4): Line => trace(n, t => {
  const a = (mix(from, to, t) * PI) / 180;
  return land(d, [x + sin(a) * out, y, z + cos(a) * out], [-sin(a), 0, -cos(a)]);
});
/** Round an arm at a distance from the middle: 0 is the outside when the arm hangs, 90 its front. */
function drawArm(b: Body, d: Distance, s: Side, x: number, from: number, to: number, n: number, out = 0.17): Line {
  const { shoulder, elbow, wrist } = marks(b), low = x > elbow[0], p = low ? elbow : shoulder, q = low ? wrist : elbow;
  const z = mix(p[2], q[2], (x - p[0]) / (q[0] - p[0]));
  return trace(n, t => {
    const a = (mix(from, to, t) * PI) / 180;
    return land(d, [x * s, shoulder[1] + cos(a) * out, z + sin(a) * out], [0, -cos(a), -sin(a)]);
  });
}
/** The neck leans forward: a point round its axis, `up` along it from its root and `r` away from it; 0 is in front. */
function byNeck(b: Body, up: number, r: number, angle: number): { p: V3; axis: V3; out: V3 } {
  const { neck } = marks(b), k = b.build.tall / 1.8, lean = 0.38, a = (angle * PI) / 180, axis: V3 = [0, cos(lean), sin(lean)];
  const out: V3 = [sin(a), -sin(lean) * cos(a), cos(lean) * cos(a)], mid = [0, neck[1], neck[2] + 0.014 * k];
  return { p: [0, 1, 2].map(i => mid[i] + axis[i] * up + out[i] * r) as V3, axis, out };
}
/** Round the neck, `up` above its root. */
const drawNeck = (b: Body, up: number, from: number, to: number, n: number): Line => trace(n, t => {
  const q = byNeck(b, up, 0.2, mix(from, to, t));
  return land(b.distance, q.p, q.out.map(v => -v) as V3, 0.2);
});
/** Round the root of the neck on top of the shoulders, `r` away from the middle. */
const drawYoke = (b: Body, d: Distance, r: number, from: number, to: number, n: number): Line => trace(n, t => {
  const q = byNeck(b, 0.16, r, mix(from, to, t));
  return land(d, q.p, q.axis.map(v => -v) as V3, 0.4);
});
/** Cross-sections for a strip: [sideways, outwards]. */
const CORD = (r: number, up = 0): [number, number][] => [[-r, up - r * 0.4], [0, up + r], [r, up - r * 0.4]];
const FLAT = (w: number, up = 0.0025): [number, number][] => [[-w, up], [w, up]];
const TAPE = (w: number, t: number, up = 0): [number, number][] => [[-w, up - 0.003], [-w + 0.002, up + t], [w - 0.002, up + t], [w, up - 0.003]];
interface Strip { color: string; surface?: Surface; slot?: number; on?: string; glow?: number; /** Goes all the way round. */ closed?: boolean; /** Light and dark across the profile. */ shade?: number[]; /** Runs out to nothing at both ends. */ taper?: boolean }
/** Lay a strip along a line. It moves with the bones that move the cloth below it. */
function strip(b: Body, line: Line, profile: [number, number][], o: Strip): Part {
  const pos: number[] = [], idx: number[] = [], m = profile.length, n = line.length, at = (i: number): V3 => line[o.closed ? (i + n) % n : clamp(i, 0, n - 1)].p;
  line.forEach(({ p, n: N }, i) => {
    const a = at(i - 1), c = at(i + 1), T = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const S = [T[1] * N[2] - T[2] * N[1], T[2] * N[0] - T[0] * N[2], T[0] * N[1] - T[1] * N[0]], l = hypot(...S) || 1;
    const thin = o.taper ? sin((PI * (i + 0.12)) / (n - 0.76)) : 1;
    for (const [side, up] of profile) for (let k = 0; k < 3; k++) pos.push(p[k] + (S[k] / l) * side * thin + N[k] * up);
    if (i || o.closed) for (let j = 1; j < m; j++) {
      const q = ((i + n - 1) % n) * m + j - 1, r = i * m + j - 1;
      idx.push(q, q + 1, r + 1, q, r + 1, r);
    }
  });
  const part = laid(b, pos, idx, o), { shade } = o, base = rgb(o.color);
  return shade ? { ...part, tint: (_p, _n, i) => base.map(v => clamp(v * shade[i % m])) as V3 } : part;
}
/** A piece of mesh made by hand, moved by the bones below it. */
function laid(b: Body, pos: number[], idx: number[], o: Strip): Part {
  const count = pos.length / 3, joint = new Uint8Array(count * 4), share = new Float32Array(count * 4);
  if (!o.on) for (let i = 0; i < count; i++) {
    const w = b.weigh([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]);
    for (let k = 0; k < 4; k++) { joint[i * 4 + k] = w.joint[k]; share[i * 4 + k] = w.share[k] / 255; }
  }
  const mesh = { pos: Float32Array.from(pos), idx: Uint32Array.from(idx) };
  return { skin: { ...mesh, nor: normals(mesh), uv: new Float32Array(count * 2), joint, share }, surface: o.surface ?? 'cloth', color: o.color, slot: o.slot, on: o.on, glow: o.glow };
}
interface Tile {
  /** Height above the clothes, and how much further the lower edge stands out. */ out: number; lip?: number;
  on?: string; color?: string; surface?: Surface; slot?: number; bevel?: number;
  /** Goes all the way round: no ends. */ closed?: boolean;
  /** Lies in the shadow of the one above. */ under?: boolean;
  /** How deep the edges go into what lies below, for places where that moves. */ sink?: number;
  /** Burned, dirty or rubbed bare: 0 to 1 for a point. */ burnt?: (p: V3) => number;
  /** The lower edge in another colour, so high. */ edge?: [color: string, tall: number];
  /** Hangs free, so it can be seen from behind too. */ free?: boolean;
}
/** A hard band of ceramic between two lines on the clothes, its upper and its lower edge, with ground edges and ends. */
function tile(b: Body, high: Line, low: Line, o: Tile): Part {
  const { out, lip = 0.006, bevel = 0.0022, closed = false, under = true, color = BONE } = o, n = high.length, floor = -(o.sink ?? 0.003);
  // across the band: which edge, how far in from it, how far out, how light. The lower edge is rubbed pale, the upper one lies in shadow
  const rows: [edge: Line, inset: number, up: number, light: number][] = [
    [high, 0, floor, 0.4], [high, 0, out - bevel, under ? 0.6 : 0.95], [high, bevel, out, under ? 0.72 : 1.02],
    [low, -bevel, out + lip, 1.03], [low, 0, out + lip - bevel, 1.1], [low, 0, floor, 0.35],
  ];
  // two rows in the same place, one in each colour: a sharp border
  if (o.edge) rows.splice(3, 0, [low, -o.edge[1], out + lip - 0.0006, 1], [low, -o.edge[1], out + lip - 0.0006, 1.02]);
  const middle = Array.from({ length: closed ? n : n - 2 }, (_, i): [number, number, number] => [closed ? i : i + 1, 0, 0]);
  const cols: [i: number, inset: number, sunk: number][] = closed ? middle : [[0, 0, 9], [0, 0, bevel], [0, bevel, 0], ...middle, [n - 1, -bevel, 0], [n - 1, 0, bevel], [n - 1, 0, 9]];
  const pos: number[] = [], idx: number[] = [], shade: number[] = [], soot: number[] = [], m = rows.length, unit = (v: number[]): number[] => { const l = hypot(...v) || 1; return v.map(c => c / l); };
  const less = (p: V3, q: V3): number[] => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  for (const [i, inset, sunk] of cols) {
    const down = unit(less(low[i].p, high[i].p));
    for (const [edge, side, up, light] of rows) {
      const { p, n: N } = edge[i], T = unit(less(edge[min(n - 1, i + 1)].p, edge[max(0, i - 1)].p)), rise = max(floor, up - sunk);
      for (let k = 0; k < 3; k++) pos.push(p[k] + down[k] * side + T[k] * inset + N[k] * rise);
      const [x, y, z] = p, stainy = 1 + 0.05 * noise(x * 40, y * 40, z * 40) - 0.13 * max(0, noise(x * 17 + 3, y * 13, z * 17) - 0.25);
      // here and there the glaze has come off an edge
      const chip = light > 1.02 && noise(x * 71, y * 71, z * 71 + 9) > 0.34 ? 0.66 : 1;
      shade.push(light * stainy * chip * (sunk > 1 ? 0.6 : sunk ? 1.05 : 1));
      soot.push(o.burnt?.(p) ?? 0);
    }
  }
  const w = cols.length;
  for (let i = 0; i < (closed ? w : w - 1); i++) for (let j = 0; j < m - 1; j++) {
    if (o.edge && j === 3) continue;
    const q = i * m + j, r = ((i + 1) % w) * m + j;
    idx.push(q, q + 1, r + 1, q, r + 1, r);
  }
  if (o.free) for (let i = 0; i < w - 1; i++) { const q = i * m, r = q + m; idx.push(q + m - 1, q, r, q + m - 1, r, r + m - 1); }
  // the lines may run either way: make sure that the faces look outwards
  const c = floorMid(w) * m + 2, at = (i: number): V3 => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], e1 = less(at(c + 1), at(c)), e2 = less(at(c + 1 + m), at(c)), N = low[floorMid(n)].n;
  if ((e1[1] * e2[2] - e1[2] * e2[1]) * N[0] + (e1[2] * e2[0] - e1[0] * e2[2]) * N[1] + (e1[0] * e2[1] - e1[1] * e2[0]) * N[2] < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  const plain = rgb(color), other = rgb(o.edge?.[0] ?? color), black = rgb('#2b2624'), part = laid(b, pos, idx, { color, surface: o.surface ?? 'skin', on: o.on, slot: o.slot });
  return { ...part, tint: (_p, _n, i) => (o.edge && i % m > 3 ? other : plain).map((v, k) => clamp(mix(v * shade[i], black[k], soot[i]))) as V3 };
}
const floorMid = (n: number): number => floor(n / 2);
/** A turned rod from one point to another: [how far along, radius] from end to end. */
function turned(b: Body, from: V3, to: V3, profile: [at: number, r: number][], o: Strip, corners = 9): Part {
  const long = hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]), Y = [0, 1, 2].map(i => (to[i] - from[i]) / long), side = abs(Y[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const cross = (p: number[], q: number[]) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], raw = cross(Y, side), l = hypot(...raw), X = raw.map(v => v / l), Z = cross(X, Y);
  const pos: number[] = [], idx: number[] = [];
  for (const [j, [at, r]] of profile.entries()) for (let i = 0; i < corners; i++) {
    const a = (i / corners) * 2 * PI;
    for (let k = 0; k < 3; k++) pos.push(from[k] + Y[k] * at + (X[k] * sin(a) + Z[k] * cos(a)) * r);
    if (j) { const q = (j - 1) * corners + i, r1 = (j - 1) * corners + ((i + 1) % corners); idx.push(q, r1, r1 + corners, q, r1 + corners, q + corners); }
  }
  return laid(b, pos, idx, o);
}
/** A plate cut from a sheet, with ground edges: an outline that can be seen whole from its middle, the thickness, and where it stands.
 *  The outline runs round against the clock for somebody who looks at its front. */
function cutPlate(b: Body, outline: [number, number][], thick: number, place: Place, o: Strip & { bevel?: number; burnt?: Tile['burnt'] }): Part {
  const { bevel = 0.0025 } = o, n = outline.length, mu = outline.reduce((t, [u]) => t + u, 0) / n, mv = outline.reduce((t, [, v]) => t + v, 0) / n, pos: number[] = [], idx: number[] = [], shade: number[] = [];
  // every corner moved inwards, square to both of its edges
  const inner = outline.map(([u, v], i): [number, number] => {
    const [a, c] = [outline[(i + n - 1) % n], outline[(i + 1) % n]], unit = (x: number, y: number) => { const l = hypot(x, y) || 1; return [x / l, y / l]; }, [e, f] = [unit(u - a[0], v - a[1]), unit(c[0] - u, c[1] - v)];
    const N = [-(e[1] + f[1]), e[0] + f[0]], l = hypot(...N) || 1, sharp = max(0.35, (-e[1] * N[0] + e[0] * N[1]) / l);
    return [u + (N[0] / l) * (bevel / sharp), v + (N[1] / l) * (bevel / sharp)];
  });
  const loop = (list: [number, number][], w: number, light: number): number => { const first = pos.length / 3; for (const [u, v] of list) { pos.push(...place(u, v, w)); shade.push(light); } return first; };
  const link = (p: number, q: number): void => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(p + i, p + j, q + j, p + i, q + j, q + i); } };
  const cap = (first: number, w: number, back: boolean): void => { pos.push(...place(mu, mv, w)); shade.push(1); const c = pos.length / 3 - 1; for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(...(back ? [c, first + j, first + i] : [c, first + i, first + j])); } };
  const h = thick / 2, r0 = loop(inner, -h, 0.9), r1 = loop(outline, -h + bevel, 1), r2 = loop(outline, h - bevel, 1.08), r3 = loop(inner, h, 1.04);
  link(r0, r1); link(r1, r2); link(r2, r3); cap(r3, h, false); cap(r0, -h, true);
  // a place that mirrors turns the plate inside out
  const O = place(0, 0, 0), [U, V, W] = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as V3[]).map(e => place(e[0] * 0.01, e[1] * 0.01, e[2] * 0.01).map((v, i) => v - O[i]));
  if (U[0] * (V[1] * W[2] - V[2] * W[1]) + U[1] * (V[2] * W[0] - V[0] * W[2]) + U[2] * (V[0] * W[1] - V[1] * W[0]) < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  const base = rgb(o.color), black = rgb('#2b2624'), part = laid(b, pos, idx, o);
  return { ...part, tint: ([x, y, z], _n, i) => { const stainy = 1 + 0.06 * noise(x * 31, y * 31, z * 31) - 0.12 * max(0, noise(x * 13 + 3, y * 11, z * 13) - 0.2), soot = o.burnt?.([x, y, z]) ?? 0; return base.map((v, k) => clamp(mix(v * shade[i] * stainy, black[k], soot))) as V3; } };
}
/** A hoop that does not close, with ground edges. It stands in the plane of u and v with the gap on top; `wide` is along w. */
function brokenHoop(b: Body, R: number, open: number, wide: number, thick: number, place: Place, o: Strip & { points?: number }): Part {
  const n = o.points ?? 32, c = min(wide, thick) * 0.4, pos: number[] = [], idx: number[] = [], shade: number[] = [];
  const loop: [r: number, w: number, light: number][] = [[-thick, c - wide, 0.72], [-thick, wide - c, 0.72], [c - thick, wide, 1.05], [thick - c, wide, 1.05], [thick, wide - c, 1.08], [thick, c - wide, 1.08], [thick - c, -wide, 0.85], [c - thick, -wide, 0.85]], m = loop.length;
  for (let i = 0; i <= n; i++) {
    const a = ((open / 2 + ((360 - open) * i) / n) * PI) / 180;
    for (const [r, w, light] of loop) { pos.push(...place((R + r) * sin(a), (R + r) * cos(a), w)); shade.push(light); }
    if (i) for (let j = 0; j < m; j++) { const p = (i - 1) * m + j, q = (i - 1) * m + ((j + 1) % m); idx.push(p, q, q + m, p, q + m, p + m); }
  }
  // the ends, seen from either side
  for (const first of [0, n * m]) for (let j = 1; j < m - 1; j++) idx.push(first, first + j, first + j + 1, first, first + j + 1, first + j);
  const O = place(0, 0, 0), [U, V, W] = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as V3[]).map(e => place(...e).map((v, i) => v - O[i]));
  if (U[0] * (V[1] * W[2] - V[2] * W[1]) + U[1] * (V[2] * W[0] - V[0] * W[2]) + U[2] * (V[0] * W[1] - V[1] * W[0]) > 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  const base = rgb(o.color), part = laid(b, pos, idx, { surface: 'skin', ...o });
  return { ...part, tint: ([x, y, z], _n, i) => base.map(v => clamp(v * shade[i] * (1 - 0.12 * max(0, noise(x * 23, y * 23, z * 23) - 0.2)))) as V3 };
}
type Dressed = { layers: Layer[]; parts: Part[] };
/** The collar: a band of grey ceramic at the throat, with a small red light. It keeps count. */
function collar(b: Body, o: { up?: number; tall?: number; glow?: number } = {}): Dressed {
  const k = b.build.tall / 1.8, { up = 0.036, tall = 0.03, glow = 0.9 } = o, n = 20, h = (tall / 2) * k, on = 'neck_01';
  const ring = drawNeck(b, (up + tall / 2) * k, 0, 360 - 360 / n, n), rim = 0.0065 * k;
  // two raised rims with a sunk band between them
  const across: [number, number][] = [[-h, -0.003], [-h, 0.0145], [-h + 0.0015, 0.0162], [-h + rim, 0.0162], [-h + rim + 0.001, 0.0115], [h - rim - 0.001, 0.0115], [h - rim, 0.0162], [h - 0.0015, 0.0162], [h, 0.0145], [h, -0.003]];
  const band = strip(b, ring, across, { color: '#8f9496', surface: 'skin', on, closed: true, shade: [0.4, 0.95, 1.12, 1.05, 0.55, 0.55, 1.05, 1.15, 1, 0.5] });
  // the piece in front that listens to the pulse
  const eye = union(
    ceramic(box(0.0135, 0.0165, 0.007, 0.003), '#6a6e71', 0.5),
    glow > 0.05 ? spark(move(box(0.0055, 0.0055, 0.003, 0.002), 0, 0, 0.0062), glow) : ceramic(move(box(0.0055, 0.0055, 0.003, 0.002), 0, 0, 0.0062), '#4a1512', 0.8),
  );
  return { layers: [{ shape: move(turn(eye, -22, 0, 0), ring[0].p[0], ring[0].p[1] - 0.007 * k, ring[0].p[2] + 0.013), on, tris: 150, res: 0.0024 }], parts: [band] };
}
/** Hoops of ceramic that lie round the root of the neck on top of the shoulders, one over the other, and are broken open in front. */
function yoke(b: Body, d: Distance, list: { r: number; wide: number; out: number; open: number; color?: string; surface?: Surface; lip?: number; soft?: boolean }[]): Part[] {
  const k = b.build.tall / 1.8, n = 21;
  return list.map(({ r, wide, out, open, color, surface, lip = 0.003, soft }) => {
    const from = open / 2, to = 360 - open / 2, inner = drawYoke(b, d, r * k, from, to, n);
    // the outer edge is everywhere just as far along the slope, so that the band is equally wide
    const outer = inner.map(({ p }, i) => {
      let q = inner[i];
      for (let e = 0.002; e < wide * k && hypot(q.p[0] - p[0], q.p[1] - p[1], q.p[2] - p[2]) < wide * k; e += 0.0015) q = drawYoke(b, d, r * k + e, mix(from, to, i / (n - 1)), 0, 2)[0];
      return q;
    });
    return tile(b, inner, outer, { out, lip, on: soft ? undefined : 'spine_03', color, surface, under: false });
  });
}
/** Broken hoops round one arm between two distances from the middle, each lapping over the next towards the hand. `reach` is how far round the arm they go, in degrees from the outside. */
function armBands(b: Body, s: Side, d: Distance, o: { from: number; to: number; n: number; out: number; lip?: number; on: string; gap?: number; color?: string; sink?: number; burnt?: Tile['burnt']; far?: number; surface?: Surface; points?: number }, reach: (i: number) => [upper: number, lower: number]): Part[] {
  const h = (o.to - o.from) / o.n, gap = o.gap ?? 0.003;
  return Array.from({ length: o.n }, (_, i) => {
    const [up, low] = reach(i), x = o.from + i * h, at = (d0: number, a: number) => drawArm(b, d, s, d0, -a, a, o.points ?? 11, o.far);
    return tile(b, at(x, up), at(x + h - gap, low), { out: o.out, lip: o.lip, on: o.on, color: o.color, under: i > 0, sink: o.sink, burnt: o.burnt, surface: o.surface });
  });
}
/** Stacked bands on the trunk, from the lowest up; without `on` they bend with the cloth: `half` is half the width of each at a height, `bow` how much their ends hang down. */
function trunkBands(b: Body, d: Distance, o: { from: number; to: number; n: number; out: number; lip?: number; bow?: number; side?: Side; on?: (i: number) => string; gap?: number; color?: string; points?: number }, half: (y: number) => number): Part[] {
  const h = (o.to - o.from) / o.n, { gap = 0.0035, bow = 0, side = 1, points = 11 } = o;
  return Array.from({ length: o.n }, (_, i) => {
    const line = (y: number, w: number): Line => trace(points, t => { const x = mix(-w, w, t); return land(d, [x, y - bow * x * x, 0.45 * side], [0, 0, -side]); });
    const low = o.from + i * h, w = half(low + h / 2);
    return tile(b, line(low + h - gap, w + 0.003), line(low, w - 0.003), { out: o.out, lip: o.lip, on: o.on?.(i), color: o.color, under: i < o.n - 1 });
  });
}
/** The finished edge of a coat in front of the neck, from shoulder to shoulder; `up` is the same as in the pattern of the coat. */
const neckline = (b: Body, up: number, color: string, half = 0.006): Part => {
  const at = up / 1.077 - 0.0052, line = trace(17, t => {
    // from the middle of the neck outwards to where the cloth ends
    const a = mix(-82, 82, t);
    let r = 0.03;
    while (r < 0.16 && b.distance(...byNeck(b, at, r, a).p) < 0.0135) r += 0.0012;
    const p = byNeck(b, at, r, a).p, h = 0.004, g = [0, 1, 2].map(i => { const q = [0, 1, 2].map(j => (i === j ? h : 0)); return b.distance(p[0] + q[0], p[1] + q[1], p[2] + q[2]) - b.distance(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }), l = hypot(...g) || 1;
    return { p, n: g.map(v => v / l) as V3 };
  });
  return strip(b, line, TAPE(half, 0.004), { color });
};
/** The borders of an opening, from its top to the hem, a little way in from the edge. */
function borders(c: Coat, side: Side, from: number, to: number, inset = 0.003): Line[] {
  return SIDES.map(s => {
    const line: Line = [], n = Math.round((from - to) / 0.034);
    for (let i = 0; i <= n; i++) {
      const y = mix(from, to, i / n);
      line.push(land(c.outside, [s * (max(0, c.gap(side, y)) + inset), y, 0.45 * side], [0, 0, -side]));
    }
    return line;
  });
}
/** Tally marks: a ladder of short bars down the middle of a strip that hangs in front. Nobody outside the Reign can read them. */
function tally(b: Body, d: Distance, o: { x: number[]; from: number; to: number; n: number; half: number; up: number; color: string; skip?: (i: number, k: number) => boolean }): Part[] {
  const out: Part[] = [];
  for (let i = 0; i < o.n; i++) for (const [k, x] of o.x.entries()) {
    if (o.skip?.(i, k)) continue;
    const y = mix(o.from, o.to, i / (o.n - 1)), line = draw(d, [[x - o.half, y], [x + o.half, y]]);
    if (line.length > 1) out.push(strip(b, line, FLAT(0.0032, o.up), { color: o.color }));
  }
  return out;
}

// ---- things they carry -------------------------------------------------------------------------------------------------------
/** Where a closed hand holds something. */
function grip(b: Body, s: Side): V3 {
  const h = b.joint(`hand_${LR(s)}`), f = b.joint(`middle_01_${LR(s)}`);
  return [h[0] + (f[0] - h[0]) * 0.86, h[1] - 0.03, h[2] + (f[2] - h[2]) * 0.5 + 0.004];
}
/** The wardens' carbine: a thin dark beam with a comb of ceramic discs, a hoop broken open round the red point at its mouth, and another
 *  one for a butt. Everything is measured as if it lay on a table: it points to -x, its top is towards +z, the grip is at the origin.
 *  In the resting hand it has to point a little down, so that it lies level when it is aimed. */
function carbine(b: Body): Part[] {
  const g = grip(b, -1), [cy, sy, cz, sz] = [cos((-10.5 * PI) / 180), sin((-10.5 * PI) / 180), cos((1.6 * PI) / 180), sin((1.6 * PI) / 180)], on = 'hand_r', z0 = 0.06;
  const at = (x: number, y: number, z: number): V3 => { const u = x * cy + z * sy; return [g[0] + u * cz - y * sz, g[1] + u * sz + y * cz, g[2] - x * sy + z * cy]; };
  const flat: Place = (u, v, w) => at(u, w, v), bone = { color: BONE, surface: 'skin' as Surface, on }, iron = { color: IRON, surface: 'hull' as Surface, on }, steel = { color: '#565d64', surface: 'hull' as Surface, on };
  const out: Part[] = [
    // the body seen from the side, the grip that goes through the hand, and a long fin on top
    cutPlate(b, [[-0.222, z0 - 0.006], [-0.205, z0 - 0.0135], [-0.13, z0 - 0.0135], [-0.118, z0 - 0.027], [-0.052, z0 - 0.027], [-0.04, z0 - 0.0145], [0.07, z0 - 0.0145], [0.083, z0 - 0.004], [0.078, z0 + 0.0145], [-0.205, z0 + 0.0145], [-0.222, z0 + 0.006]], 0.023, flat, { ...iron, bevel: 0.003 }),
    cutPlate(b, [[-0.013, z0 - 0.01], [-0.006, -0.034], [0.02, -0.038], [0.022, z0 - 0.01]], 0.022, flat, { ...iron, bevel: 0.004 }),
    cutPlate(b, [[-0.006, 0.026], [-0.002, -0.028], [0.0155, -0.03], [0.017, 0.026]], 0.0265, flat, { color: OXBLOOD, surface: 'leather', on, bevel: 0.003 }),
    cutPlate(b, [[-0.31, z0 + 0.0125], [0.072, z0 + 0.0125], [0.066, z0 + 0.041], [0.03, z0 + 0.043], [-0.3, z0 + 0.019]], 0.0085, flat, { ...bone, bevel: 0.0022 }),
    turned(b, at(-0.2, 0, z0), at(-0.57, 0, z0), [[0, 0.0092], [0.33, 0.0068], [0.335, 0.0092], [0.355, 0.0092], [0.36, 0.006], [0.37, 0.005]], steel, 8),
    turned(b, at(-0.115, 0, z0 - 0.0265), at(-0.445, 0, z0 - 0.0265), [[0, 0.005], [0.32, 0.005], [0.33, 0.003]], steel, 6), turned(b, at(-0.425, 0, z0 - 0.0265), at(-0.45, 0, z0), [[0, 0.0042], [0.0365, 0.0042]], steel, 6),
    brokenHoop(b, 0.0265, 88, 0.0105, 0.004, (u, v, w) => at(-0.58 + v, w, z0 + u), { ...bone, points: 16 }), brokenHoop(b, 0.0325, 84, 0.0078, 0.005, (u, v, w) => at(0.103 + u, w, z0 + 0.016 + v), { ...bone, points: 16 }),
    brokenHoop(b, 0.0175, 74, 0.0038, 0.0024, (u, v, w) => at(-0.028 + u, w, z0 - 0.0325 + v), { ...iron, points: 10 }),
    turned(b, at(-0.566, 0, z0), at(-0.585, 0, z0), [[0, 0.003], [0.005, 0.0076], [0.013, 0.0076], [0.019, 0.002]], { color: RED, surface: 'plaster', on, glow: 0.85 }, 7),
    ...SIDES.map(f => turned(b, at(-0.545, 0, z0 + f * 0.006), at(-0.588, 0, z0 + f * 0.0245), [[0, 0.003], [0.047, 0.0026]], steel, 5)),
  ];
  // the comb, smaller and smaller towards the mouth
  for (let i = 0; i < 7; i++) {
    const r = 0.0245 - i * 0.0013, x = -0.232 - i * 0.018;
    out.push(turned(b, at(x, 0, z0), at(x - 0.0088, 0, z0), [[0, 0.007], [0, r - 0.0018], [0.0018, r], [0.007, r], [0.0088, r - 0.0018], [0.0088, 0.007]], bone, 9));
  }
  for (const f of SIDES) for (let i = 0; i < 7; i++) {
    const x = -0.108 + i * 0.0128, face = [0, 1, 2].map(k => (at(0, f, 0)[k] - at(0, 0, 0)[k])) as V3;
    out.push(strip(b, [z0 - 0.0055, z0 + 0.0065].map(z => ({ p: at(x, f * 0.0117, z), n: face })), FLAT(0.0026, 0.0006), { color: RED, surface: 'plaster', on, glow: 0.7 }));
  }
  return out;
}
/** Three tags on cords at the belt: one goes on everything that is taken. */
const tags = (): Shape => union(...([[-0.023, 0.024, OXBLOOD], [0, 0.04, '#c9bda8'], [0.023, 0.03, OXBLOOD]] as const).flatMap(([x, low, color]) => [
  dye(limb([x, 0, 0], [x, -low, 0.002], 0.002), 'leather', '#2d3134'),
  ceramic(move(box(0.0092, 0.0165, 0.003, 0.0015), x, -low - 0.0155, 0.003), color, 0.4),
  dye(move(box(0.0055, 0.0016, 0.0034, 0.0005), x, -low - 0.0155, 0.0034), 'plaster', color === OXBLOOD ? '#c9bda8' : '#8f2a26'),
  dye(move(box(0.0055, 0.0016, 0.0034, 0.0005), x, -low - 0.0215, 0.0034), 'plaster', color === OXBLOOD ? '#c9bda8' : '#8f2a26'),
]));

// ---- the wardens ------------------------------------------------------------------------------------------------------------
const GREY = '#6c7276', SEAM = '#43484c', BIB = '#5b1d1e';
/** A long narrow grey coat, closed in front. Over it a bib of oxblood leather with a keel of ceramic bands, and below the belt
 *  the strip on which every warden's own debt is tallied. `lit` is how many of the seven slits at the waist glow. */
function warden(b: Body, o: { lit: number[]; seed: number; paid: number }): Dressed {
  const { neck, chest, waist, hip, shoulder, elbow, wrist, knee, ankle } = marks(b), k = b.build.tall / 1.84;
  const hem = ankle[1] + 0.17 * k, cuff = wrist[0] - 0.01, belt = hip[1] + 0.1 * k, L: Layer[] = [], parts: Part[] = [];
  const c = coat(b, {
    color: GREY, lining: OXBLOOD, belt, cuff, up: 0.004,
    rooms: [
      [neck[1] - 0.115 * k, -0.012, -0.012], [neck[1] - 0.165 * k, 0.004, 0.018], [chest[1], 0.016, 0.018], [waist[1], 0.032, 0.028], [belt, 0.02, 0.018],
      [hip[1] - 0.01, 0.026, 0.03, 0.034], [hip[1] - 0.14 * k, 0.034, 0.045, 0.05], [knee[1], 0.066, 0.075, 0.09], [hem, 0.092, 0.105, 0.115],
    ],
    back: [[hip[1] - 0.17 * k, 0.004], [hem, 0.034 * k]], pleats: 11, deep: 0.021, flat: 0.06, seed: o.seed,
  });
  L.push(...legs(b, { trousers: '#3f4448', boots: '#2c3033', high: 0.24, rings: [0.055, 0.085], upTo: knee[1] + 0.1, cost: 0.75 }), { shape: c.shape, tris: 5900 });
  parts.push(neckline(b, 0.004, SEAM));
  // the bib: wide at the shoulders, narrow at the belt, and over the shoulders down to the middle of the back
  const highest = neck[1] - 0.07 * k, lowest = belt + 0.045 * k, run = (y: number): number => clamp((y - belt) / (highest - belt));
  const bib = field((x, y, z) => {
    const w = z > -0.03 ? mix(0.052, 0.128, run(y)) : mix(0.028, 0.1, ease(chest[1] - 0.06, highest, y));
    const hole = y > neck[1] - 0.1 * k ? 0.062 * k - hypot(x, (z - neck[2] - 0.02) * 0.9) : -9;
    return max(abs(x) - w * k, belt - y, hole) * 0.9;
  }, [0, chest[1], 0, 0.6]);
  L.push({ shape: dye(over(c.trunk, 0.0085, bib, 0.004), 'leather', BIB), tris: 1300, res: 0.006 });
  // a keel of bands over the breast: the upper ones move with the ribs, the lower ones with the waist
  const step = (highest - lowest) / 7, keel = (y: number): number => mix(0.05, 0.116, run(y) ** 1.25) * k;
  parts.push(...trunkBands(b, c.trunk, { from: lowest + step, to: highest, n: 6, out: 0.0135, lip: 0.0075, bow: 1.5 }, keel));
  // the lowest one has seven slits, and as many glow as payments are late
  const count = union(
    ceramic(box(0.046 * k, 0.02, 0.006, 0.003), BONE), dye(move(slits(7, 0.0115, 0.0026, 0.0125), 0, 0, 0.0044), 'hull', '#23272a'),
    ...o.lit.map(i => spark(move(box(0.0021, 0.0105, 0.0024, 0.001), (i - 3) * 0.0115, 0, 0.0062), 0.75)),
  );
  L.push({ shape: onCoat(c.trunk, count, lowest + step * 0.5, 0, 0.014), on: 'spine_02', tris: 420, res: 0.0026 });
  // the same bands down the spine, narrow
  parts.push(...trunkBands(b, c.trunk, { from: belt + 0.045 * k, to: neck[1] - 0.1 * k, n: 8, out: 0.0125, lip: 0.007, side: -1, points: 5 }, y => mix(0.022, 0.055, run(y)) * k));
  parts.push(...yoke(b, c.trunk, [{ r: 0.092, wide: 0.04, out: 0.0165, open: 64 }, { r: 0.084, wide: 0.024, out: 0.0245, open: 84 }]));
  const neckRing = collar(b);
  L.push(...neckRing.layers);
  parts.push(...neckRing.parts);
  for (const s of SIDES) {
    const arm = `lowerarm_${LR(s)}`, from = elbow[0] + 0.075 * k, to = wrist[0] - 0.014;
    const bracer = over(c.sleeve, 0.0045, field(x => max(from - 0.008 - x * s, x * s - to - 0.006), [0, 0.9, 0, 3]));
    L.push({ shape: dye(bracer, 'leather', '#2f3337'), on: arm, tris: 200, res: 0.005 });
    parts.push(...armBands(b, s, c.sleeve, { from, to, n: 6, points: 9, out: 0.0085, lip: 0.006, on: arm }, () => [122, 122]));
    // on the shoulder four of them, each a little shorter than the one above
    parts.push(...armBands(b, s, c.sleeve, { from: shoulder[0] + 0.014, to: shoulder[0] + 0.16 * k, n: 4, out: 0.0085, lip: 0.0085, sink: 0.014, on: `upperarm_${LR(s)}` }, i => [98 - 13 * i, 90 - 13 * i]));
  }
  // the belt, and what hangs on it
  L.push({ shape: dye(over(c.trunk, 0.0125, band(belt - 0.021, belt + 0.021)), 'leather', '#26292c'), tris: 460, res: 0.006 });
  const buckle = union(ceramic(box(0.03, 0.027, 0.006, 0.003), BONE), dye(move(slits(5, 0.0098, 0.0022, 0.017), 0, 0, 0.0052), 'hull', '#2b2f33'));
  L.push({ shape: onCoat(c.trunk, buckle, belt, 0, 0.0165), on: 'spine_01', tris: 300, res: 0.0028 });
  L.push({ shape: onCoat(c.trunk, tags(), belt - 0.03, 48, 0.02), on: 'pelvis', tris: 420, res: 0.0028, whole: true });
  const tin = union(ceramic(box(0.017, 0.052, 0.014, 0.005), '#9da0a0'), dye(union(...SIDES.map(s => move(box(0.0185, 0.006, 0.0155, 0.002), 0, s * 0.03, 0))), 'leather', '#2d3134'));
  L.push({ shape: onCoat(c.trunk, tin, belt - 0.045, -52, 0.022), on: 'pelvis', tris: 240, res: 0.0035 });
  parts.push(...carbine(b));
  // the strip with the debt: two columns of bars, and a gap for everything that has been paid
  const strap = draw(c.outside, [[0, belt - 0.018], [0, hem + 0.03 * k]], 1, 0.04);
  parts.push(strip(b, strap, TAPE(0.034 * k, 0.006, 0.001), { color: OXBLOOD, surface: 'leather' }));
  parts.push(...tally(b, c.outside, { x: [-0.014 * k, 0.014 * k], from: belt - 0.05, to: hem + 0.09 * k, n: 17, half: 0.0095, up: 0.0085, color: '#c9bda8', skip: (i, j) => i * 2 + j < o.paid }));
  const weight = strap[strap.length - 1];
  parts.push(strip(b, draw(c.outside, [[-0.036 * k, weight.p[1] + 0.012], [0.036 * k, weight.p[1] + 0.012]]), TAPE(0.016, 0.011, 0.001), { color: BONE, surface: 'skin' }));
  // seams from the shoulders to the hem, a border, piping
  for (const s of SIDES) {
    parts.push(strip(b, draw(c.outside, [[s * 0.15 * k, chest[1] - 0.02], [s * 0.1 * k, belt], [s * 0.125 * k, hip[1] - 0.2], [s * 0.15 * k, hem + 0.03]]), FLAT(0.0022, 0.003), { color: SEAM }));
    parts.push(strip(b, draw(c.outside, [[s * 0.13 * k, chest[1] - 0.02], [s * 0.085 * k, belt], [s * 0.11 * k, hip[1] - 0.2], [s * 0.13 * k, hem + 0.03]], -1), FLAT(0.0022, 0.003), { color: SEAM }));
  }
  const round = (y: number, from: number, to: number): Line => drawRound(c.outside, () => y, from, to, 30);
  for (const [y, color, w] of [[0.034, OXBLOOD, 0.0055], [0.05, SEAM, 0.0025]] as const) for (const s of SIDES) parts.push(strip(b, round(hem + y * k, s * 16, s * 163), FLAT(s * w, 0.0035), { color }));
  for (const line of borders(c, -1, hip[1] - 0.18 * k, hem + 0.004)) parts.push(strip(b, line, CORD(0.003, 0.001), { color: OXBLOOD, surface: 'leather' }));
  return { layers: L, parts };
}

const WARDEN_1 = new Coated(
  { base: 'male', tall: 1.86, limbs: 0.78, trunk: 0.84, shoulders: 0.9, hips: 0.9 },
  troubled({ long: 0.45, wide: -0.35, jaw: -0.25, full: -0.75, cheeks: 0.45, nose: 0.35, noseLong: 0.35, bridge: 0.35, brow: -0.5, eyes: 0.45, lips: -0.25, ears: 0.6, neck: -0.4 }, 1),
  { still: 0.036 },
);
const WARDEN_2 = new Coated(
  { base: 'female', tall: 1.74, limbs: 0.88, trunk: 0.9, hips: 0.93 },
  troubled({ wide: 0.15, long: -0.2, jaw: -0.2, full: 0.2, nose: -0.2, noseWide: 0.15, brow: -0.4, eyes: 0.7, lips: 0.35, ears: 0.25, neck: -0.2 }, 1),
  { still: 0.036 },
);
/** Put clothes, head and hair together. */
function person(name: string, body: Body, d: Dressed, o: { age: number; glove: string | null; hair: Layer[]; brow?: number; browColor?: string; look: Person['look'] } & Partial<Person>): Person {
  const { age, glove, hair: grows, brow, browColor, look, ...rest } = o;
  return { name, body, layers: [...d.layers, ...grows], parts: [...head(body, age, { brow, browColor }), hands(body, glove), ...d.parts], look, ...rest };
}

// ---- Marshal Drace ------------------------------------------------------------------------------------------------------------
const OLD = '#c4b69c', COAL = '#42474c';
/** One tall fin behind the left shoulder: a piece of a wide hoop, standing on end. Seen from behind the bands of the shoulder go on
 *  upwards, each narrower than the one below; its red side looks forward, so that everybody can see from in front who gives the orders. */
function shoulderFin(b: Body): { back: Layer; scales: Part[] } {
  const { neck, shoulder } = marks(b), k = b.build.tall / 1.84, foot = shoulder[1] - 0.045 * k, tall = 0.42 * k, zc = neck[2] + 0.012, n = 7;
  // it leans outwards and away from the head. Angles: 0 is straight to his left, below 0 behind him
  const radius = (h: number): number => (0.178 + 0.075 * h) * k, half = (h: number): number => mix(0.6, 0.2, h ** 1.3), mid = (h: number): number => -0.68 - 0.1 * h;
  const point = (h: number, a: number, out: number): V3 => { const r = radius(h) + out; return [cos(a) * r, foot + h * tall, zc + sin(a) * r]; };
  // the top is cut at a slant, high outside
  const topAt = (a: number, h: number): number => 1 - 0.16 * clamp((mid(h) + half(h) - a) / (2 * half(h)));
  const plate0 = field((x, y, z) => {
    const h = (y - foot) / tall, hc = clamp(h), r = hypot(x, z - zc), a = atan2(z - zc, x);
    return corner(abs(r - radius(hc)) - 0.0058, max((abs(a - mid(hc)) - half(hc)) * r, foot - y, (h - topAt(a, hc)) * tall), 0.003) * 0.85;
  }, [0.16 * k, foot + tall / 2, zc - 0.13 * k, 0.32 * k]);
  const scales = Array.from({ length: n }, (_, i) => {
    const h0 = (i / n) * 0.93, h1 = ((i + 1) / n) * 0.93 + 0.012, line = (h: number, w: number): Line => trace(9, t => {
      const a = mid(h) + mix(-w, w, t), v = min(h, topAt(a, h) - 0.012);
      return { p: point(v, a, 0.0045), n: [cos(a), -0.08, sin(a)] };
    });
    return tile(b, line(h1, half(h1) * 0.96), line(h0, half(h0) * 0.96 + 0.015), { out: 0.004, lip: 0.0085, on: 'spine_03', color: OLD, under: i < n - 1 });
  });
  // a bone edge all round the red side, and three lines on it
  const inside0 = (a: number, h: number): Line[number] => ({ p: point(h, a, -0.0062), n: [-cos(a), 0.1, -sin(a)] }), cord = (line: Line, r: number): Part => strip(b, line, CORD(r, 0.0002), { color: OLD, surface: 'skin', on: 'spine_03' });
  scales.push(cord(trace(14, t => { const h = 0.16 + t * 0.84; return inside0(mid(h) + half(h) - 0.02, min(h, 0.99)); }), 0.0042), cord(trace(13, t => { const h = 0.1 + t * 0.74; return inside0(mid(h) - half(h) + 0.02, h); }), 0.0042));
  scales.push(cord(trace(7, t => { const h = 0.94, a = mix(mid(h) + half(h) - 0.02, mid(h) - half(h) + 0.02, t); return inside0(a, topAt(a, h) - 0.012); }), 0.0042));
  for (const v of [0.4, 0.49, 0.58]) scales.push(cord(trace(6, t => inside0(mid(v) + mix(-0.55, 0.55, t) * half(v), v - 0.02 * t)), 0.0026));
  return { back: { shape: ceramic(plate0, OXBLOOD, 0.45), on: 'spine_03', tris: 620, res: 0.0045, whole: true }, scales };
}
/** The list, in his left hand: a long narrow slate with a bar for everything that will be taken. What is grey has been taken already.
 *  It hangs down along his leg with its face turned forward. */
function slate(b: Body): Part[] {
  const g = grip(b, 1), a = (-58 * PI) / 180, c = cos(a), n = sin(a), on = 'hand_l', out: Part[] = [];
  const place: Place = (u, v, w) => [g[0] + u, g[1] + w * c - v * n, g[2] + w * n + v * c], sheet = (u0: number, u1: number, wide: number): [number, number][] => [[u0, -wide], [u1, -wide], [u1, wide], [u0, wide]];
  out.push(cutPlate(b, sheet(-0.012, 0.226, 0.057), 0.0085, place, { color: '#c9c2b2', surface: 'skin', on, bevel: 0.0022 }));
  out.push(cutPlate(b, sheet(-0.022, 0.0, 0.06), 0.017, place, { color: OXBLOOD, surface: 'leather', on, bevel: 0.005 }), cutPlate(b, sheet(0.219, 0.232, 0.059), 0.0135, place, { color: IRON, surface: 'hull', on, bevel: 0.0025 }));
  for (const f of SIDES) for (let i = 0; i < 11; i++) {
    const u = 0.022 + i * 0.0175, long = 0.088 - ((i * 3) % 5) * 0.011, face: V3 = [0, f * c, f * n];
    out.push(strip(b, [-0.044, -0.044 + long].map(v => ({ p: place(u, v, f * 0.0044), n: face })), FLAT(0.0032, 0.0006), { color: i < 7 ? '#5d6163' : '#9c2f28', on }));
  }
  return out;
}
/** A long charcoal coat, split in front and behind, over an old cuirass that has been worn for forty years. */
function marshal(b: Body): Dressed {
  const { neck, chest, waist, hip, shoulder, elbow, wrist, knee, ankle } = marks(b), k = b.build.tall / 1.84, L: Layer[] = [], parts: Part[] = [];
  const belt = hip[1] + 0.1 * k, hem = knee[1] - 0.2 * k, cuff = wrist[0] - 0.01;
  const c = coat(b, {
    color: COAL, lining: OXBLOOD, belt, cuff, up: 0.014,
    rooms: [
      [neck[1] - 0.115 * k, -0.012, -0.01], [neck[1] - 0.165 * k, 0.006, 0.02], [chest[1], 0.018, 0.02], [waist[1], 0.032, 0.028], [belt, 0.02, 0.018],
      [hip[1] - 0.01, 0.028, 0.032, 0.036], [hip[1] - 0.14 * k, 0.044, 0.052, 0.058], [knee[1], 0.085, 0.09, 0.1], [hem, 0.112, 0.115, 0.13],
    ],
    front: [[belt - 0.03, 0.003], [hip[1] - 0.12 * k, 0.034 * k], [hem, 0.092 * k]], back: [[hip[1] - 0.05, 0.003], [hem, 0.045 * k]],
    pleats: 10, deep: 0.02, seed: 6,
  });
  L.push(...legs(b, { trousers: '#2f3438', boots: '#26292c', high: 0.36, upTo: hip[1] + 0.03, inner: 0.115 }), { shape: c.shape, tris: 6600 });
  // the cuirass: five broad bands and a red keel
  const low = waist[1] - 0.035 * k, high = neck[1] - 0.075 * k, wide = (y: number): number => mix(0.092, 0.142, ease(low, high - 0.05, y)) * k;
  parts.push(...trunkBands(b, c.trunk, { from: low, to: high, n: 5, out: 0.0125, lip: 0.0095, bow: 1.1, color: OLD, points: 13 }, wide));
  parts.push(strip(b, draw(c.trunk, [[0, high - 0.004], [0, low + 0.004]], 1, 0.03), TAPE(0.0065, 0.0245, 0.0005), { color: OXBLOOD, surface: 'skin', shade: [0.5, 1.1, 1.1, 0.5] }));
  // nine sieges, none of them lost
  for (let i = 0; i < 9; i++) {
    const x = (-0.042 - i * 0.0082) * k, y = high - 0.031 * k - 1.1 * x * x;
    parts.push(strip(b, draw(c.trunk, [[x, y + 0.009], [x, y - 0.009]]), FLAT(0.0019, 0.0205), { color: '#5b1b1b' }));
  }
  parts.push(...trunkBands(b, c.trunk, { from: belt + 0.04 * k, to: neck[1] - 0.12 * k, n: 6, out: 0.012, lip: 0.008, side: -1, color: OLD, points: 7 }, y => mix(0.045, 0.098, clamp((y - belt) / (high - belt))) * k));
  // a collar that stands up behind the head
  const stand = field((x, y, z) => {
    const Y = y - neck[1], Z = z - neck[2] - 0.012 * k, up = Y * cos(0.38) + Z * sin(0.38), w = Z * cos(0.38) - Y * sin(0.38), r = hypot(x, w), a = abs(atan2(x, w));
    const tall = mix(0.03, 0.092, ease(0.7, 2.3, a)) * k, away = abs(r - (0.09 + 0.24 * max(0, up)) * k) - 0.0042;
    return corner(away, max(up - tall, -0.05 - up, (0.72 - a) * r), 0.003) * 0.85;
  }, [0, neck[1] + 0.02, neck[2], 0.2 * k]);
  L.push({ shape: tinted(dye(stand, 'cloth', COAL), (x, y, z, o) => { const r = hypot(x, z - neck[2] - 0.012 * k); if (r < (0.09 + 0.2 * max(0, y - neck[1])) * k) stain(o, OXBLOOD, 1); }), on: 'spine_03', tris: 700, res: 0.0048, whole: true });
  const ring = collar(b);
  L.push(...ring.layers);
  parts.push(...ring.parts);
  // the fin stands over three bands; the other shoulder has the usual four
  const fin = shoulderFin(b);
  L.push(fin.back);
  parts.push(...fin.scales);
  parts.push(...armBands(b, 1, c.sleeve, { from: shoulder[0] - 0.012, to: shoulder[0] + 0.1 * k, n: 3, out: 0.0095, lip: 0.009, sink: 0.014, on: 'upperarm_l', color: OLD }, i => [104 - 12 * i, 98 - 12 * i]));
  parts.push(...armBands(b, -1, c.sleeve, { from: shoulder[0] + 0.006, to: shoulder[0] + 0.17 * k, n: 4, out: 0.01, lip: 0.0095, sink: 0.014, on: 'upperarm_r', color: OLD }, i => [104 - 12 * i, 98 - 12 * i]));
  for (const s of SIDES) {
    const arm = `lowerarm_${LR(s)}`, from = elbow[0] + 0.08 * k, to = wrist[0] - 0.012;
    L.push({ shape: dye(over(c.sleeve, 0.0045, field(x => max(from - 0.008 - x * s, x * s - to - 0.006), [0, 0.9, 0, 3])), 'leather', '#26292c'), on: arm, tris: 300, res: 0.005 });
    parts.push(...armBands(b, s, c.sleeve, { from, to, n: 4, out: 0.009, lip: 0.0075, on: arm, color: OLD }, () => [118, 118]));
    // greaves, seen where the coat opens
    const boot: Distance = (x, y, z) => b.distance(x, y, z) - 0.0135, shin = (y: number, w: number): Line => trace(7, t => land(boot, [s * knee[0] + mix(-w, w, t), y, 0.2], [0, 0, -1], 0.5));
    for (let i = 0; i < 4; i++) parts.push(tile(b, shin(ankle[1] + (0.335 - i * 0.055) * k, 0.036 - i * 0.002), shin(ankle[1] + (0.284 - i * 0.055) * k, 0.034 - i * 0.002), { out: 0.007, lip: 0.007, on: `calf_${LR(s)}`, color: OLD, under: i > 0 }));
    for (const line of borders(c, 1, belt - 0.04, hem + 0.003, 0.006).slice(s > 0 ? 0 : 1, s > 0 ? 1 : 2)) parts.push(strip(b, line, CORD(0.0042, 0.003), { color: '#b9ad98', surface: 'leather' }));
    for (const line of borders(c, -1, hip[1] - 0.06, hem + 0.003, 0.005).slice(s > 0 ? 0 : 1, s > 0 ? 1 : 2)) parts.push(strip(b, line, CORD(0.0036, 0.0025), { color: OXBLOOD, surface: 'leather' }));
    parts.push(strip(b, drawRound(c.outside, () => hem + 0.03 * k, s * 22, s * 162, 26), FLAT(s * 0.006, 0.0035), { color: OXBLOOD }));
    parts.push(strip(b, draw(c.outside, [[s * 0.13 * k, chest[1] - 0.06], [s * 0.1 * k, belt], [s * 0.13 * k, hip[1] - 0.2], [s * 0.16 * k, hem + 0.03]], -1), FLAT(0.0022, 0.003), { color: '#2a2e32' }));
  }
  L.push({ shape: dye(over(c.trunk, 0.0125, band(belt - 0.026, belt + 0.026)), 'leather', '#1f2225'), tris: 460, res: 0.006 });
  const buckle = union(ceramic(hoop(0.03, 70, 0.0055, 0.0055, 0.002), OLD), dye(box(0.016, 0.021, 0.004, 0.002), 'hull', IRON), spark(move(box(0.0022, 0.012, 0.003, 0.001), 0, 0, 0.004), 0.7));
  L.push({ shape: onCoat(c.trunk, buckle, belt, 0, 0.018), on: 'spine_01', tris: 320, res: 0.0028 });
  parts.push(...slate(b));
  return { layers: L, parts };
}
const DRACE_FACE = troubled({ long: 0.4, wide: -0.1, jaw: 0.35, chin: 0.35, cheeks: 0.65, full: -1, nose: 0.5, noseLong: 0.45, bridge: 0.6, brow: 0.5, lift: -0.35, eyes: -0.2, tilt: -0.5, lips: -0.55, ears: 0.55, neck: -0.3 }, 0.55);
const DRACE = new Coated({ base: 'male', tall: 1.84, limbs: 0.84, trunk: 0.9, shoulders: 0.95, hips: 0.92 }, DRACE_FACE);

// ---- Legate Amerce ------------------------------------------------------------------------------------------------------------
const PALE = '#868b8d', SLATE = '#3f454a';
/** Layers of good grey cloth: a narrow robe up to the chin, over it a pale coat that is open in front and longer behind,
 *  three short capes on the shoulders, and a broken hoop that stands behind the neck. Her collar is under all this; only a
 *  red line shows through a slit at the throat. */
function legate(b: Body): Dressed {
  const { neck, chest, waist, hip, wrist, knee, ankle } = marks(b), k = b.build.tall / 1.79, L: Layer[] = [], parts: Part[] = [];
  const belt = hip[1] + 0.135 * k, hem = knee[1] - 0.12 * k;
  const robe = coat(b, {
    color: SLATE, lining: '#2f3438', belt, cuff: wrist[0] - 0.006, up: 0.012, sleeve: [0.009, 0.006],
    rooms: [
      [neck[1] - 0.115 * k, -0.012, -0.012], [neck[1] - 0.165 * k, 0.002, 0.014], [chest[1], 0.008, 0.012], [waist[1], 0.016, 0.014], [belt, 0.01, 0.01],
      [hip[1], 0.016, 0.02, 0.02], [hip[1] - 0.14 * k, 0.026, 0.03, 0.03], [knee[1], 0.05, 0.055, 0.055], [ankle[1] + 0.045, 0.072, 0.085, 0.08],
    ],
    pleats: 13, deep: 0.015, flat: 0.05, creased: 0.45, seed: 3,
  });
  const c = coat(b, {
    color: PALE, lining: OXBLOOD, belt, cuff: wrist[0] - 0.075 * k, up: -0.02, over: 0.012, sleeve: [0.01, 0.034], hollow: 0.08,
    rooms: [
      [neck[1] - 0.115 * k, 0.002, 0.004], [neck[1] - 0.165 * k, 0.018, 0.03], [chest[1], 0.026, 0.03], [waist[1], 0.034, 0.03], [belt, 0.028, 0.026],
      [hip[1], 0.036, 0.047, 0.044], [hip[1] - 0.14 * k, 0.052, 0.063, 0.062], [knee[1], 0.092, 0.095, 0.11], [hem, 0.115, 0.115, 0.14],
    ],
    front: [[neck[1] + 0.05, 0.03], [chest[1], 0.05], [belt, 0.036], [hip[1] - 0.05, 0.05], [hem, 0.15 * k]], tail: 0.25,
    pleats: 12, deep: 0.022, seed: 8, creased: 0.6,
  });
  // of the robe only the front shows, and little of it where the coat is nearly closed
  const seen = field((x, y, z) => (y < belt + 0.03 ? max(abs(x) - (0.085 + 0.21 * ease(hip[1] - 0.08, hem + 0.02, y)), -0.02 - z) : -1), [0, 0.9, 0, 3]);
  L.push(...legs(b, { trousers: '#2f3438', boots: '#26292c', high: 0.14, upTo: ankle[1] + 0.2, cost: 0.55 }));
  L.push({ shape: clip(robe.shape, seen, 0.003), tris: 3600 }, { shape: c.shape, tris: 6200 });
  // the high neck, with a slit in front
  const throat = plate(b, 0.0185, both(half([0, 1, 0.4], neck[1] + 0.4 * neck[2] + 0.092 * k), half([0, -1, -0.4], -(neck[1] + 0.4 * neck[2]) - 0.0), inside(0.12)), 0.005);
  const slot = field((x, y, z) => max(abs(x) - 0.0032, abs(y - neck[1] - 0.026 * k) - 0.019, 0.02 - z), [0, neck[1], 0.05, 0.12]);
  L.push({ shape: tinted(dye(throat, 'cloth', '#3d4348'), (x, y, z, o) => { if (slot.d(x, y, z) < 0) { spark(throat).m(x, y, z, o); } }), tris: 900, res: 0.0042 });
  // three short capes
  const back: Distance = (x, y, z) => min(c.trunk(x, y, z), c.sleeve(x, y, z)), tiers = [[0.125, 0.027], [0.172, 0.02], [0.222, 0.013]] as const;
  const deepest = (far: number): number => (0.012 + 0.52 * far) * k;
  const capes = field((x, y, z) => {
    const d = back(x, y, z);
    if (d > 0.09) return d - 0.03;
    const Y = y - neck[1], Z = z - neck[2] - 0.014 * k, w = Z * cos(0.38) - Y * sin(0.38), r = hypot(x, w), a = abs(atan2(x, w));
    // behind, the axis of the neck runs down inside the back: each cape ends at a depth of its own
    const up = Y * cos(0.38) + Z * sin(0.38);
    let best = 9;
    for (const [far, out] of tiers) best = min(best, corner(d - out - 0.004 * ease(far - 0.05, far, r), max(r - far * k, (0.4 - a) * r, -up - deepest(far)), 0.003));
    return best * 0.85;
  }, [0, neck[1] - 0.04, neck[2], 0.34 * k]);
  L.push({ shape: tinted(dye(capes, 'cloth', '#979c9d'), (x, y, z, o) => { if (hypot(x, z - neck[2] - 0.014) > 0.17 * k) stain(o, PALE, 0.6); }), tris: 2700, res: 0.0052 });
  for (const [far, out] of tiers) {
    const edge: Distance = (x, y, z) => back(x, y, z) - out - 0.0035, a0 = 24.2, r1 = (far - 0.004) * k, root = byNeck(b, 0, 0, 0), at = (r: number, a: number): Line[number] => drawYoke(b, edge, r, a, a, 2)[0];
    // where the cape is as wide as it gets; behind, where it is as deep as it gets
    const rim = (a: number): Line[number] => {
      const q = at(r1, a), sunk = -[0, 1, 2].reduce((t, i) => t + (q.p[i] - root.p[i]) * root.axis[i], 0), deep = deepest(far) - 0.004, from = byNeck(b, -deep, 0.3, a);
      // behind the neck a line straight down passes behind her back and meets nothing
      return sunk < deep && edge(...q.p) < 0.003 ? q : land(edge, from.p, from.out.map(v => -v) as V3, 0.3);
    };
    const down = (a: number, back0: boolean): Line => { const line = trace(8, t => at(mix(0.088 * k, r1 - 0.006, back0 ? 1 - t : t), a)); return line; };
    const line = [...down(a0, false), ...trace(45, t => rim(mix(a0 + 1.6, 358.4 - a0, t))), ...down(360 - a0, true)];
    parts.push(strip(b, line, CORD(0.003, 0.0006), { color: far > 0.2 ? OXBLOOD : BONE, surface: 'leather' }));
  }
  // the hoop, on struts, with a red point at each end
  const at: V3 = [0, neck[1] + 0.075 * k, neck[2] - 0.118 * k], R = 0.196 * k, tilt = (-13 * PI) / 180, on = 'spine_03';
  const place: Place = (u, v, w) => [at[0] + u, at[1] + v * cos(tilt) - w * sin(tilt), at[2] + v * sin(tilt) + w * cos(tilt)];
  parts.push(brokenHoop(b, R, 76, 0.0115, 0.0068, place, { color: BONE, on, points: 40 }), brokenHoop(b, R - 0.027 * k, 128, 0.0062, 0.0042, place, { color: OXBLOOD, on, points: 26 }));
  for (const s of SIDES) {
    const a = (38 * PI) / 180, tip = place(s * sin(a) * R, cos(a) * R, 0), rod = (u0: number, v0: number, u1: number, v1: number, w1: number, r: number): Part => {
      const p = place(u0, v0, 0), q = place(u1, v1, w1), long = hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      return turned(b, p, q, [[0, r], [long, r * 0.8]], { color: '#6a6f73', surface: 'hull', on }, 7);
    };
    L.push({ shape: union(ceramic(move(sphere(0.0128), ...tip), '#8d9092'), spark(move(sphere(0.0066), tip[0], tip[1] + 0.0022, tip[2] + 0.0092))), on, tris: 170, res: 0.0028, whole: true });
    parts.push(rod(s * 0.062, -R * 0.94, s * 0.05, -0.15 * k, 0.085, 0.0058), rod(s * 0.135, -R * 0.72, s * 0.11, -0.12 * k, 0.085, 0.005));
  }
  // sleeves of the robe with thin bands, a sash, and two long borders
  for (const s of SIDES) {
    parts.push(...armBands(b, s, robe.sleeve, { from: wrist[0] - 0.085 * k, to: wrist[0] - 0.008, n: 4, out: 0.005, lip: 0.0035, gap: 0.006, on: `lowerarm_${LR(s)}` }, () => [150, 150]));
    parts.push(strip(b, trace(20, t => { const a = t * 342; return drawArm(b, (x, y, z) => c.sleeve(x, y, z), s, wrist[0] - 0.081 * k, a, a, 2)[0]; }), CORD(0.0034, 0.001), { color: OXBLOOD, surface: 'leather', closed: true }));
    const [edge] = borders(c, 1, neck[1] - 0.13 * k, hem + 0.006, 0.013).slice(s > 0 ? 0 : 1);
    parts.push(strip(b, edge, TAPE(0.0115, 0.0045), { color: '#c9c1b0', shade: [0.7, 1.05, 1.05, 0.7] }));
    parts.push(strip(b, edge.filter((_, i) => i % 1 === 0), FLAT(0.0016, 0.0058), { color: OXBLOOD }));
    parts.push(strip(b, draw(c.outside, [[s * 0.1 * k, chest[1]], [s * 0.075 * k, belt], [s * 0.1 * k, hip[1] - 0.15], [s * 0.14 * k, hem - 0.1]], -1), FLAT(0.002, 0.003), { color: '#7e807d' }));
  }
  parts.push(strip(b, trace(34, t => { const a = t * 349; return drawRound(robe.outside, () => ankle[1] + 0.075, a, a, 1)[0]; }).filter(q => q.p[2] > 0), TAPE(0.0055, 0.0045, 0.001), { color: OXBLOOD }));
  L.push({ shape: dye(over(robe.trunk, 0.0095, both(band(belt - 0.03, belt + 0.03), front(-0.02)), 0.005), 'cloth', OXBLOOD), tris: 420, res: 0.006 });
  const clasp = union(ceramic(hoop(0.024, 60, 0.005, 0.0045, 0.002), BONE), ceramic(slits(3, 0.0095, 0.0026, 0.015, 0.005), BONE));
  L.push({ shape: onCoat(robe.trunk, clasp, belt, 0, 0.0145), on: 'spine_01', tris: 260, res: 0.0026 });
  return { layers: L, parts };
}
const AMERCE_FACE = shaped({ long: 0.45, wide: -0.25, jaw: 0.3, chin: 0.25, cheeks: 0.8, full: -0.7, nose: 0.55, noseLong: 0.25, bridge: 0.65, brow: 0.1, lips: -0.05, mouth: 0.2, eyes: 0.1, tilt: 0.1, lift: 0.45, neck: -0.45 });
const AMERCE = new Coated({ base: 'female', tall: 1.79, limbs: 0.84, trunk: 0.86, hips: 0.88 }, AMERCE_FACE, { still: 0.03 });

/** Combed straight back from a high forehead and wound up behind. Dark, going silver from the temples. */
function legateHair(b: Body): Layer[] {
  const j = b.joint('Head'), grey = (l: Layer): Layer => ({ ...l, shape: tinted(l.shape, (x, y, z, o) => {
    const back = clamp((j[2] + 0.085 - z) / 0.15), high = y - j[1] - 0.142 - 0.03 * back, wing = ease(0.034, 0.014, abs(high)) * ease(0.026, 0.05, abs(x)) * ease(0.95, 0.3, back), k = 0.17 + 0.83 * wing * (0.75 + 0.35 * noise(y * 160, z * 12, 2));
    o.r *= k; o.g *= k * 0.95; o.b *= k * 0.92;
  }) });
  return [
    grey(hair(b, { top: 0.0165, side: 0.0085, back: 0.012, brow: 0.178, nape: 0.052, many: 24, deep: 0.32, wave: 0, tris: 1900 })),
    grey(strand(b, [[0, 0.045, -0.085], [0, 0.1, -0.12], [0, 0.165, -0.124], [0, 0.215, -0.092]], [0.015, 0.027, 0.034, 0.02], { tris: 560 })),
  ];
}

// ---- Tavik, the courier -----------------------------------------------------------------------------------------------------------
/** Cloth that has just been under water: dark, and shining where it clings. */
const soaked: NonNullable<Person['finish']> = (p, n, o, ao) => {
  if (o.glow > 0.2) return;
  const [x, y, z] = p, run = 0.5 + 0.5 * noise(x * 14, y * 3.5, z * 14), k = 0.34 + 0.3 * run;
  for (let i = 0; i < o.w.length; i++) o.w[i] *= 1 - k;
  o.w[GLASSY] += k;
  stain(o, '#1c2326', 0.2 + 0.26 * run * ease(1.4, 0.4, y) + 0.2 * ease(0.8, 0.4, ao) - 0.1 * max(0, n[1]));
};
/** Everything he has is wet except the letter: a thin suit made for going through gates all day, a heavy cape with the hood down,
 *  boots that are too big, and a dry box on a strap. */
function courier(b: Body): Dressed {
  const { neck, chest, waist, hip, shoulder, elbow, wrist, knee, ankle } = marks(b), k = b.build.tall / 1.7, L: Layer[] = [], parts: Part[] = [];
  const belt = hip[1] + 0.075 * k, boot = ankle[1] + 0.225 * k, cuff = wrist[0] - 0.02, WET = '#7b8f97', DARK = '#313c41';
  const fold: Fold[] = [
    { at: [elbow[0], elbow[1] - 0.01, elbow[2]], reach: 0.1, deep: 0.014, along: 'x', fine: 30 }, { at: [shoulder[0] + 0.06, shoulder[1] - 0.05, shoulder[2] + 0.02], reach: 0.1, deep: 0.013, along: 'x', fine: 22 },
    { at: [0.05, waist[1] - 0.02, 0.05], reach: 0.14, deep: 0.014, along: 'y', fine: 23 }, { at: [0.05, waist[1] - 0.02, -0.07], reach: 0.14, deep: 0.013, along: 'y', fine: 23 },
    { at: [knee[0], knee[1] - 0.01, knee[2]], reach: 0.12, deep: 0.015, along: 'y', fine: 27 }, { at: [knee[0] - 0.02, hip[1] - 0.07, 0.02], reach: 0.1, deep: 0.013, along: 'y', fine: 21 },
    { at: [knee[0], boot + 0.05, knee[2] - 0.03], reach: 0.08, deep: 0.014, along: 'y', fine: 34 },
  ];
  const near = (y: number, at: number, wide: number, by: number): number => by * Math.exp(-(((y - at) / wide) ** 2));
  const suit = cloth(b, 0.0115, both(half([0, 1, 0.4], neck[1] + 0.4 * neck[2]), above(boot - 0.03), inside(cuff)), { folds: fold, seed: 9, drape: 0.03, loose: (x, y) => (abs(x) > shoulder[0] ? 0.003 : near(y, waist[1] - 0.04, 0.07, 0.012) + near(y, boot + 0.03, 0.05, 0.012) + 0.002) });
  const skinOut: Distance = (x, y, z) => suit.d(x, y, z) / 0.84, flat: Distance = bridged(b, 0.03, 0.0135);
  L.push({ shape: dye(suit, 'cloth', WET), tris: 5200 }, ...legs(b, { trousers: DARK, boots: '#463c35', high: 0.225 * k, upTo: boot - 0.02, rings: [0.06, 0.2], ring: '#a9a294' }));
  // welted seams, and a panel in the second colour down the front
  const yoke0 = cloth(b, 0.0175, both(half([0, 1, 0.4], neck[1] + 0.4 * neck[2] + 0.004), field((x, y, z) => { const r = hypot(x * 0.9, z - neck[2]); return max(r - 0.15 * k + 0.2 * max(0, -(y - neck[1]) - 0.06), -(y - neck[1]) - 0.17 * k); }, [0, 0.9, 0, 3])), { drape: 0.034 });
  L.push({ shape: dye(yoke0, 'leather', DARK), tris: 1200, res: 0.0065 });
  // the strip with his debt: he is nineteen, and it is already full
  const from = neck[1] - 0.17 * k, to = hip[1] - 0.055 * k, front0: Distance = (x, y, z) => min(flat(x, y, z), skinOut(x, y, z)) - 0.0005;
  parts.push(strip(b, draw(front0, [[0, from], [0, to]], 1, 0.03), TAPE(0.029 * k, 0.0055, 0.001), { color: OXBLOOD, surface: 'leather' }));
  parts.push(...tally(b, front0, { x: [-0.012 * k, 0.012 * k], from: from - 0.016, to: to + 0.02, n: 15, half: 0.008, up: 0.0078, color: '#c9bda8', skip: (i, j) => i === 7 && j === 1 }));
  L.push({ shape: dye(over(front0, 0.0105, band(belt - 0.017, belt + 0.017)), 'leather', '#25282a'), tris: 420, res: 0.0055 });
  const buckle = union(ceramic(hoop(0.022, 70, 0.0045, 0.0045, 0.002), BONE), dye(box(0.012, 0.015, 0.003, 0.002), 'hull', IRON));
  L.push({ shape: onCoat(front0, buckle, belt, 0, 0.0155), on: 'spine_01', tris: 180, res: 0.0028 });
  for (const s of SIDES) {
    const e0 = LR(s);
    parts.push(...armBands(b, s, skinOut, { from: elbow[0] + 0.105 * k, to: cuff - 0.004, n: 3, out: 0.0065, lip: 0.005, gap: 0.009, on: `lowerarm_${e0}`, color: '#b5ad9d' }, () => [118, 118]));
    parts.push(...armBands(b, s, skinOut, { from: shoulder[0] + 0.075 * k, to: shoulder[0] + 0.15 * k, n: 2, out: 0.0075, lip: 0.006, gap: 0.006, sink: 0.012, on: `upperarm_${e0}`, color: '#b5ad9d' }, i => [80 - 12 * i, 74 - 12 * i]));
    // two hoops over each knee
    const kneeAt = (y: number, w: number): Line => drawAbout(skinOut, [knee[0] * s, y, knee[2]], -w, w, 9, 0.2);
    parts.push(tile(b, kneeAt(knee[1] + 0.058 * k, 42), kneeAt(knee[1] + 0.018 * k, 50), { out: 0.0085, lip: 0.007, on: `thigh_${e0}`, color: '#b5ad9d', under: false, sink: 0.012 }), tile(b, kneeAt(knee[1] + 0.008 * k, 50), kneeAt(knee[1] - 0.036 * k, 40), { out: 0.0075, lip: 0.007, on: `calf_${e0}`, color: '#b5ad9d', sink: 0.01 }));
    // seams along the sides
    parts.push(strip(b, draw(skinOut, [[s * 0.062 * k, neck[1] - 0.19 * k], [s * 0.05 * k, belt + 0.02]], 1, 0.03), FLAT(0.0019, 0.0028), { color: DARK }));
  }
  // the cape: short over the shoulders, long down his back, and heavy with water
  const top0 = neck[1] - 0.012, foot = knee[1] - 0.1 * k, wrap: Distance = (x, y, z) => min(flat(x, y, z), skinOut(x, y, z));
  const cape = field((x, y, z) => {
    if (z > 0.05) return max(0.02, z - 0.02);
    const d = wrap(x, y, z), t = clamp((top0 - y) / (top0 - foot)), a = atan2(x, -z + 0.02);
    const wide = (t < 0.36 ? mix(0.165, 0.137, t / 0.36) : mix(0.137, 0.3, ((t - 0.36) / 0.64) ** 0.9)) * k;
    const wave = 0.03 * ease(0.08, 0.8, t) * (abs(sin(a * 4.2 + 0.7 + 0.8 * noise(a * 2, y * 1.6, 5))) - 0.5), off = 0.016 + 0.03 * ease(0.05, 0.3, t);
    // from the shoulder blades it hangs straight down and does not follow the small of his back
    const back0 = 0.124 * k + 0.05 * t, free = -(z + back0 + wave - 0.42 * max(0, abs(x) - 0.1 * k)) * 0.9, sheet = mix(d - off - wave * 0.5, free, ease(chest[1] + 0.05, waist[1], y));
    return corner(abs(sheet) - 0.007, max(abs(x) - wide, foot + 0.02 * noise(x * 17, 0, 3) - y, y - top0, z + 0.02 * (1 - t)), 0.003) * 0.62;
  }, [0, (top0 + foot) / 2, -0.12, 0.66]);
  L.push({ shape: dye(cape, 'cloth', '#3e525b'), tris: 3000, res: 0.0066, whole: true });
  const short = field((x, y, z) => {
    const d = melt(wrap(x, y, z), 9, 0.01), Y = y - neck[1], Z = z - neck[2] - 0.012 * k, w = Z * cos(0.38) - Y * sin(0.38), r = hypot(x, w), a = atan2(x, w), up = Y * cos(0.38) + Z * sin(0.38);
    if (d > 0.09) return d - 0.04;
    const far = (0.205 + 0.012 * sin(a * 5 + 1) + 0.008 * noise(a * 3, 1, 1)) * k, crease = 0.006 * ease(0.09, 0.2, r) * abs(sin(a * 8 + 0.6 * noise(a * 2, r * 9, 2)));
    return corner(d - 0.0165 - crease, max(r - far, (0.24 - abs(a)) * r, -up - 0.13 * k, up - 0.012), 0.004) * 0.8;
  }, [0, neck[1] - 0.04, neck[2], 0.31 * k]);
  L.push({ shape: dye(short, 'cloth', '#435963'), tris: 2300, res: 0.0062 });
  // the hood lies round his neck like a wet towel: two rolls, creased along their length
  const hood = field((x, y, z) => {
    const Y = y - neck[1], Z = z - neck[2] - 0.012 * k, up = Y * cos(0.38) + Z * sin(0.38), w = Z * cos(0.38) - Y * sin(0.38), a = atan2(x, w), behind = ease(1.0, 2.9, abs(a)), r = hypot(x, w);
    let best = 9;
    for (const [ring, lift, thick, turnBy] of [[0.1, -0.014, 0.021, 0], [0.084, 0.012, 0.0165, 1.7]] as const) {
      const u = r - (ring + 0.02 * behind) * k, v = up - lift + 0.01 * behind - 0.006 * sin(a * 2 + turnBy), round = atan2(v, u);
      const roll = (thick * (1 + 0.75 * behind) + 0.003 * noise(a * 2.5, turnBy, 4)) * k - 0.0042 * abs(sin(round * 2.5 + a * 1.5 + turnBy));
      best = melt(best, hypot(u, v * 1.15) - roll, 0.008);
    }
    return best * 0.75;
  }, [0, neck[1], neck[2] - 0.01, 0.2 * k]);
  const bag = field((x, y, z) => {
    const u = x / 0.088, v = (y - neck[1] + 0.095 * k) / 0.1, w = (z + 0.16 * k) / 0.042, q = hypot(u, v, w);
    return ((q - 1) * 0.042 + 0.006 * abs(sin(x * 42 * (1 + v * 0.3) + 0.6))) * 0.7;
  }, [0, neck[1] - 0.095 * k, -0.16 * k, 0.13]);
  L.push({ shape: dye(blend(0.03, hood, bag), 'cloth', '#4c636d'), tris: 2000, res: 0.0056 });
  const clasp = union(ceramic(hoop(0.018, 64, 0.0045, 0.0042, 0.002), BONE), spark(sphere(0.0045), 0.7), dye(move(box(0.034, 0.004, 0.0024, 0.001), 0, -0.004, -0.004), 'leather', '#2b3033'));
  L.push({ shape: onCoat(wrap, clasp, neck[1] - 0.092 * k, 0, 0.024, -18), on: 'spine_03', tris: 260, res: 0.0024 });
  const ring = collar(b, { glow: 1 });
  L.push(...ring.layers);
  parts.push(...ring.parts);
  // a strap from the left shoulder to the right hip, and a box that keeps letters dry
  const [nx, ny] = [0.915, -0.404], plane0 = nx * 0.068 * k + ny * (neck[1] - 0.05 * k), sling = field((x, y, z) =>
    corner(front0(x, y, z) - (z < 0 ? 0.004 : 0.009), max(abs(nx * x + ny * y - plane0) - 0.0145, belt - 0.05 * k - y, y - neck[1] + 0.075), 0.003) * 0.9, [0, chest[1] - 0.05, 0, 0.5]);
  L.push({ shape: dye(sling, 'leather', '#3a3230'), tris: 620, res: 0.0055 });
  const box0 = union(
    ceramic(blend(0.004, box(0.068, 0.05, 0.023, 0.008), move(box(0.07, 0.015, 0.025, 0.006), 0, 0.037, 0)), '#cfc6b3'), dye(union(...SIDES.map(s => move(box(0.0065, 0.053, 0.0255, 0.002), s * 0.04, 0, 0))), 'leather', '#5e2422'),
    dye(move(box(0.012, 0.01, 0.006, 0.002), 0, 0.014, 0.024), 'hull', IRON), spark(move(box(0.0045, 0.0018, 0.003, 0.0005), 0, 0.037, 0.0235), 0.7),
  );
  L.push({ shape: onCoat(front0, box0, belt - 0.07 * k, -70, 0.036), on: 'pelvis', tris: 520, res: 0.0036 });
  // the letter
  const g = grip(b, 1), letter = union(
    ceramic(box(0.045, 0.0028, 0.09, 0.0015), '#ddd5c4', 0.25), ceramic(move(box(0.046, 0.0034, 0.007, 0.001), 0, 0, 0.03), '#bdb3a0', 0.3),
    ceramic(move(turn(cyl(0.0145, 0.0052, 0.002), 0, 0, 0), 0.004, 0, 0.056), '#a3231f', 0.6),
  );
  L.push({ shape: move(turn(letter, 0, 0, -24), g[0] - 0.004, g[1] - 0.004, g[2] + 0.036), on: 'hand_l', tris: 300, res: 0.0026, whole: true });
  return { layers: L, parts };
}
const TAVIK = new Coated(
  { base: 'male', tall: 1.7, limbs: 0.64, trunk: 0.73, shoulders: 0.79, hips: 0.84, head: 1.15, feet: 1.2 },
  troubled({ long: 0.05, wide: -0.2, jaw: -0.55, chin: -0.15, full: -0.15, cheeks: 0.25, nose: -0.15, noseLong: 0.05, eyes: 0.85, brow: -0.7, lift: 0.6, ears: 0.85, lips: 0.25, neck: -0.6 }, 1.35),
  { still: 0.03 },
);

// ---- a guard of the throne ---------------------------------------------------------------------------------------------------------
const DARKRED = '#571a1c', PITCH = '#2b2d32';
/** A column of black ceramic. It stands dead straight and hangs on the hips in one piece; only the arms and the cowl move. The gown under
 *  it is dark red, falls to the floor and shows no feet, and each of its bands is a hoop that is broken in front. The cowl is a pair of
 *  doors, shut, with a lock where the mouth would be. This unit guards one door, and has one order: never ask. */
function throneGuard(b: Body): Dressed {
  const { shoulder, elbow, wrist } = marks(b), L: Layer[] = [], parts: Part[] = [], EDGE: [string, number] = ['#b3a894', 0.0055];
  // everything below is measured as he stands, and `whole`, because the body inside is not where the column is. The middle of the column lies a little behind the middle of the feet
  const hips = upright(b, 'pelvis', [0.002, 0.951, -0.085], [0.0185, 0.9972, -0.079], [-0.2295, 0.081, 0.97]), back = -0.078, on = 'pelvis';
  const gown = rings([[1.52, 0.16, 0.12, back], [1.42, 0.17, 0.132, back], [1.3, 0.162, 0.13, back], [1.17, 0.15, 0.124, back], [1.0, 0.166, 0.15, back], [0.6, 0.207, 0.198, back], [0.014, 0.25, 0.244, back]], () => 2.2);
  const red = (x: number, _y: number, z: number): boolean => abs(x) < 0.056 && z > back;
  L.push({ shape: hips.shape(tinted(dye(solid(gown, 0.006), 'cloth', '#1b1b1f'), (x, y, z, o) => { if (red(x, y, z)) stain(o, DARKRED, 1); })), on, tris: 1500, res: 0.0095, whole: true });
  // hoops from the floor to the ribs, all broken in front, all the same width apart
  const open = (r: Rings, y: number, wide: number): number => (Math.asin(min(0.9, wide / (r.read(y, 1) + 0.01))) * 180) / PI;
  const hoops = (r: Rings, list: [y0: number, y1: number][], wide: number, points: number, o: Tile): void => list.forEach(([y0, y1], i) => {
    const line = (y: number): Line => { const a = open(r, y, wide); return hips.line(drawAbout(r.side, [0, y, back], a, 360 - a, points)); };
    parts.push(tile(b, line(y1), line(y0), { bevel: 0.0026, on, color: PITCH, edge: EDGE, under: i < list.length - 1, ...o }));
  });
  const stack = (from: number, to: number, n: number, gap: number): [number, number][] => Array.from({ length: n }, (_, i) => [mix(from, to, i / n), mix(from, to, (i + 1) / n) - gap]);
  hoops(gown, stack(0.022, 1.075, 12, 0.005), 0.05, 27, { out: 0.0085, lip: 0.009 });
  hoops(gown, stack(1.145, 1.43, 4, 0.005), 0.046, 21, { out: 0.0085, lip: 0.008 });
  // down the middle a ladder of bone, two steps for every hoop
  for (const [y0, y1] of [...stack(0.03, 1.075, 24, 0.018), ...stack(1.145, 1.43, 8, 0.0165)]) {
    const step = (y: number, w: number): Line => hips.line(trace(2, t => land(gown.side, [mix(-w, w, t), y, 0.4], [0, 0, -1])));
    parts.push(tile(b, step(y1, 0.0165), step(y0, 0.0185), { out: 0.005, lip: 0.0045, on, under: false }));
  }
  const girdle = (y: number): Line => hips.line(drawAbout(gown.side, [0, y, back], 0, 346, 26));
  parts.push(tile(b, girdle(1.138), girdle(1.082), { out: 0.0165, lip: 0.001, on, color: '#1d1e21', surface: 'leather', closed: true, under: false }));
  const buckle = union(ceramic(hoop(0.036, 66, 0.006, 0.006, 0.002), BONE), spark(move(box(0.003, 0.017, 0.004, 0.001), 0, -0.002, 0), 0.8), ceramic(box(0.012, 0.027, 0.0035, 0.002), PITCH));
  L.push({ shape: hips.shape(move(buckle, 0, 1.11, gown.read(1.11, 1) + back + 0.0225)), on, tris: 300, res: 0.0028 });
  // the shoulders slope away from the cowl in five steps, like the head of a pillar turned upside down
  const capital = rings([[1.61, 0.142, 0.142, back], [1.575, 0.192, 0.165, back], [1.53, 0.243, 0.186, back], [1.47, 0.28, 0.2, back], [1.375, 0.292, 0.206, back]], () => 2.4, 0.012);
  hoops(capital, [[1.378, 1.442], [1.445, 1.501], [1.504, 1.549], [1.552, 1.584]], 0.052, 29, { out: 0.006, lip: 0.012, sink: 0.05 });
  hoops(capital, [[1.587, 1.614]], 0.052, 25, { out: 0.008, lip: 0.012, sink: 0.05, color: BONE, edge: undefined, under: false });
  // black sleeves; they come out from under the shoulders and are the only cloth that moves
  const tubes = sleeveTube(b, [0.015, 0.013]), fold = foldDepth(creases(b, 1.1, 0.8), 7), cuff = wrist[0] - 0.012;
  const sleeves = field((x, y, z) => { const d = tubes(x, y, z); return max(d > 0.05 ? d : d - fold(x, y, z), abs(x) - cuff, 0.13 - abs(x)) * 0.85; }, [0, shoulder[1], shoulder[2], wrist[0] + 0.1]);
  L.push({ shape: dye(sleeves, 'cloth', '#1f1f23'), tris: 1700 });
  for (const s of SIDES) {
    const arm = `lowerarm_${LR(s)}`;
    parts.push(...armBands(b, s, tubes, { from: elbow[0] + 0.07, to: wrist[0] - 0.012, n: 6, out: 0.007, lip: 0.006, on: arm, color: PITCH }, () => [140, 140]));
    parts.push(...armBands(b, s, tubes, { from: shoulder[0] + 0.06, to: shoulder[0] + 0.2, n: 4, out: 0.008, lip: 0.007, sink: 0.014, on: `upperarm_${LR(s)}`, color: PITCH }, i => [110 - 9 * i, 104 - 9 * i]));
    parts.push(strip(b, trace(16, t => drawArm(b, tubes, s, wrist[0] - 0.016, t * 337, t * 337, 2)[0]), TAPE(0.0075, 0.0125), { color: BONE, surface: 'skin', closed: true, on: arm }));
  }
  // the cowl: a pillar that widens a little upwards, its top cut at a slant, and in front two leaves that part near the top
  const headUp = upright(b, 'Head', [-0.017, 1.632, -0.006], [-0.06, 0.974, 0.218], [-0.034, -0.22, 0.974]), mid = -0.058;
  const cowl = rings([[2.36, 0.152, 0.17, mid - 0.004], [2.15, 0.143, 0.158, mid], [1.9, 0.134, 0.147, mid], [1.7, 0.129, 0.141, mid], [1.5, 0.129, 0.14, mid]], () => 2.45);
  const slant = (z: number): number => 2.238 + 0.42 * (z - mid);
  const parting = 2.1, gap = (v: number): number => 0.003 + 0.17 * max(0, v - parting), whole = solid(cowl, 0.013);
  const doors = field((x, v, z) => corner(corner(whole.d(x, v, z), (v - slant(z)) * 0.92, 0.012), min(gap(v) - abs(x), mid + 0.07 - z) * 0.9, 0.004) * 0.92, whole.b);
  L.push({ shape: headUp.shape(ceramic(doors, '#26282d', 0.6)), on: 'Head', tris: 1700, res: 0.0056, whole: true });
  for (const s of SIDES) {
    const edge = [1.63, 1.72, 1.81, 1.9, 1.99, 2.07, 2.11, 2.16, 2.21, 2.26, 2.292].map((v): Line[number] => land(cowl.side, [s * (gap(v) + 0.0026), v, 0.4], [0, 0, -1]));
    parts.push(strip(b, headUp.line(edge), CORD(0.0036, 0.0005), { color: BONE, surface: 'skin', on: 'Head' }));
  }
  // a thin rim round the top, broken where the leaves part
  const rimAt = open(cowl, 2.29, gap(2.29) + 0.004), rim = trace(41, t => {
    const a = mix(rimAt, 360 - rimAt, t);
    let q = drawAbout(cowl.side, [0, 2.24, mid], a, a, 2)[0];
    for (let i = 0; i < 3; i++) q = drawAbout(cowl.side, [0, slant(q.p[2]) - 0.012, mid], a, a, 2)[0];
    return q;
  });
  parts.push(strip(b, headUp.line(rim), CORD(0.0036, 0.0005), { color: BONE, surface: 'skin', on: 'Head' }));
  const lockAt = land(cowl.side, [0, 1.765, 0.4], [0, 0, -1]).p, lock = union(
    ceramic(hoop(0.0235, 74, 0.006, 0.0052, 0.002), BONE), ceramic(box(0.0125, 0.0165, 0.0045, 0.002), PITCH, 0.6), ceramic(move(box(0.028, 0.0042, 0.0045, 0.001), 0, -0.001, 0.002), BONE), spark(move(box(0.0026, 0.0026, 0.0055, 0.001), 0, 0.0095, 0.001), 0.8),
  );
  L.push({ shape: headUp.shape(move(lock, lockAt[0], lockAt[1], lockAt[2] + 0.004)), on: 'Head', tris: 420, res: 0.0026, whole: true });
  // the lance stands upright when the arm hangs
  const g = grip(b, -1), up: V3 = [0.8492, 0.1399, 0.5095], neckAt = 0.84, foot = -0.9, along = (t: number): V3 => [0, 1, 2].map(i => g[i] + up[i] * t) as V3;
  // its head: a broken hoop, and two broad blades of bone with a hair of white light between them
  const place = framed(along(neckAt), up, [-0.51, -0.02, 0.86]), hand = 'hand_r';
  for (const s of SIDES) parts.push(cutPlate(b, [[0.0034, 0.0], [0.018, 0.03], [0.05, 0.17], [0.047, 0.36], [0.024, 0.66], [0.0034, 0.8]], 0.013, (u, v, w) => place(u * s, v, w), { color: BONE, surface: 'skin', on: hand, bevel: 0.0045 }));
  parts.push(cutPlate(b, [[-0.0036, 0.06], [0.0036, 0.06], [0.0036, 0.7], [-0.0036, 0.7]], 0.0085, place, { color: '#efe4d2', surface: 'plaster', on: hand, glow: 0.34, bevel: 0.0008 }));
  parts.push(brokenHoop(b, 0.054, 84, 0.0062, 0.0052, place, { color: BONE, on: hand, points: 20 }), cutPlate(b, [[-0.05, -0.006], [0.05, -0.006], [0.05, 0.006], [-0.05, 0.006]], 0.008, place, { color: BONE, surface: 'skin', on: hand, bevel: 0.002 }));
  const rod = (from: number, to: number, r: number, color: string, surface: Surface = 'skin'): void => { parts.push(turned(b, along(from), along(to), [[0, 0.001], [0, r - 0.0015], [0.0015, r], [to - from - 0.0015, r], [to - from, r - 0.0015], [to - from, 0.001]], { color, surface, on: hand })); };
  rod(foot, neckAt + 0.03, 0.0105, PITCH);
  rod(foot, foot + 0.085, 0.0145, BONE);
  rod(-0.1, 0.09, 0.0125, DARKRED, 'leather');
  for (const at of [-0.13, -0.115, 0.095, 0.11, 0.125, neckAt - 0.05, neckAt - 0.068, neckAt - 0.086]) rod(at, at + 0.009, 0.0155, BONE);
  return { layers: L, parts };
}
const GUARD = new Coated({ base: 'male', tall: 1.92, limbs: 0.84, trunk: 0.9, shoulders: 0.95, hips: 0.9 }, undefined);

// ---- a breaker ------------------------------------------------------------------------------------------------------------------------
/** A folding cutter, as if the arm hung down: a hinge at the wrist, and a toothed blade back along the outside of the forearm and past
 *  the elbow, a line near its edge still hot. `out` is where the outside of the forearm lies. */
function cutter(b: Body, s: Side, out: number): Dressed {
  const { wrist, shoulder } = marks(b), on = `lowerarm_${LR(s)}`, low = -wrist[0] + 0.03, long = 0.55, n = 25, z0 = shoulder[2];
  const place: Place = (u, v, w) => [-v * s, shoulder[1] + u, z0 + w], belly = (t: number): number => out + 0.128 + 0.02 * sin(t * PI);
  const parts: Part[] = [];
  for (const f of SIDES) {
    const n0: V3 = [0, 0, f], inner = trace(n, t => ({ p: place(out + 0.032 + 0.012 * sin(t * PI), low + t * (long - 0.02), 0), n: n0 }));
    const teeth = trace(n, t => { const i = Math.round(t * (n - 1)), cutting = i > 2 && i < n - 3; return { p: place(cutting ? belly(t) + (i % 2 ? 0.012 : -0.008) : belly(t) - 0.02, low + t * long + (cutting && i % 2 ? 0.006 : 0), 0), n: n0 }; });
    parts.push(tile(b, inner, teeth, { out: 0.0085, lip: -0.004, sink: 0, bevel: 0.0028, on, color: '#c0b5a2', under: false, burnt: p => 0.75 * ease(out + 0.09, out + 0.15, p[1] - shoulder[1]) }));
    const hot = trace(15, t => ({ p: place(belly(mix(0.15, 0.85, t)) - 0.026, low + mix(0.15, 0.85, t) * long, 0.0072 * f), n: n0 }));
    parts.push(strip(b, hot, FLAT(0.0052, 0.0012), { color: RED, surface: 'plaster', on, glow: 0.62 }));
  }
  const gear = union(
    dye(move(turn(cyl(0.046, 0.034, 0.006), 90, 0, 0), out + 0.05, low + 0.012, 0), 'hull', IRON), ceramic(move(turn(cyl(0.03, 0.04, 0.004), 90, 0, 0), out + 0.05, low + 0.012, 0), OXBLOOD),
    dye(union(limb([out - 0.02, low + 0.2, 0], [out + 0.052, low + 0.2, 0], 0.017), limb([out - 0.01, low + 0.08, 0.026], [out + 0.05, low + 0.33, 0.016], 0.0095), limb([out - 0.01, low + 0.08, -0.026], [out + 0.05, low + 0.33, -0.016], 0.0095)), 'hull', '#565c62'),
  );
  return { layers: [{ shape: hanging(b, s, move(gear, 0, 0, z0)), on, tris: 520, res: 0.0055, whole: true }], parts };
}
/** Sealed powered armour half as tall again as a person: a smooth tall face with one slit in it, hoops all the way down, and the cutters folded over the arms. */
function breaker(b: Body): Dressed {
  const { neck, shoulder, elbow, wrist, hip, thigh, knee, ankle, toe } = marks(b), L: Layer[] = [], parts: Part[] = [];
  const scorched = (p: V3): number => clamp(0.75 * (noise(p[0] * 7, p[1] * 7, p[2] * 7 + 4) - 0.15)) * 0.8;
  // the soft suit, wherever the armour lets you see it
  const seen = (i: number): boolean => {
    const x = abs(b.skin.pos[i * 3]), y = b.skin.pos[i * 3 + 1];
    if (shareOf(b.skin, i, HEAD) > 0.05 || shareOf(b.skin, i, HAND) > 0.6) return false;
    if (x > shoulder[0] - 0.08 && y > shoulder[1] - 0.25) return x < elbow[0] + 0.1 || x > wrist[0] - 0.05;
    return y < hip[1] + 0.3 && y > ankle[1] + 0.52;
  };
  parts.push({ skin: puff(keep(b.skin, seen), 0.012), surface: 'leather', color: '#2b2e32' });
  // the trunk
  const barrel = rings([[2.27, 0.17, 0.15, -0.05], [2.2, 0.285, 0.215, -0.045], [2.08, 0.35, 0.265, -0.03], [1.93, 0.352, 0.272, -0.012], [1.8, 0.31, 0.245, 0], [1.69, 0.262, 0.212, 0]], () => 2.5, 0.04);
  const chestBody = solid(barrel, 0.03);
  L.push({ shape: dye(chestBody, 'leather', '#24272a'), on: 'spine_03', tris: 900, res: 0.011 });
  const hoops = (d: Distance, at: V3, ys: number[], h: number, o: Omit<Tile, 'out'> & { out?: number }, open: number, points: number): void => ys.forEach((y, i) => {
    const line = (v: number): Line => drawAbout(d, [at[0], v, at[2]], open, 360 - open, points, 0.55);
    parts.push(tile(b, line(y + h - 0.008), line(y), { out: 0.018, lip: 0.016, bevel: 0.005, sink: 0.012, burnt: scorched, under: i < ys.length - 1, ...o }));
  });
  hoops(barrel.side, [0, 0, -0.02], [1.7, 1.812, 1.924, 2.036], 0.112, { on: 'spine_03' }, 15, 25);
  // in front the hoops are broken over a shaft with the air and the counter in it
  const shaft = union(
    dye(box(0.075, 0.2, 0.012, 0.006), 'hull', '#23262a'), ceramic(move(slits(2, 0.092, 0.012, 0.19, 0.016), 0, 0, 0.004), OXBLOOD),
    ...[0, 1, 2, 3, 4, 5].map(i => dye(move(box(0.03, 0.008, 0.012, 0.003), 0, -0.155 + i * 0.05, 0.006), 'hull', '#59616a')), spark(move(box(0.012, 0.012, 0.008, 0.003), 0, 0.163, 0.012)),
  );
  L.push({ shape: move(turn(shaft, -3, 0, 0), 0, 1.905, 0.262), on: 'spine_03', tris: 700, res: 0.0055 });
  parts.push(...yoke(b, chestBody.d, [{ r: 0.152, wide: 0.062, out: 0.02, open: 66, lip: 0.012, color: OXBLOOD }, { r: 0.14, wide: 0.036, out: 0.044, open: 84, lip: 0.01 }]));
  // the belly bends: two bands on each joint of the spine
  const belly = rings([[1.76, 0.25, 0.205, 0], [1.6, 0.232, 0.195, -0.008], [1.42, 0.25, 0.212, -0.03]], () => 2.4);
  for (const [i, y] of [1.455, 1.515, 1.575, 1.635].entries()) {
    const line = (v: number): Line => drawAbout(belly.side, [0, v, -0.015], 0, 342, 20, 0.5);
    parts.push(tile(b, line(y + 0.054), line(y), { out: 0.008, lip: 0.014, bevel: 0.004, sink: 0.05, on: i < 2 ? 'spine_01' : 'spine_02', color: '#7d8184', closed: true }));
  }
  // he stoops, and that opens a gap behind: one more, only at the back
  const behind = (v: number): Line => drawAbout(belly.side, [0, v, -0.015], 96, 264, 12, 0.5);
  parts.push(tile(b, behind(1.752), behind(1.692), { out: 0.008, lip: 0.014, bevel: 0.004, sink: 0.05, on: 'spine_02', color: '#3d4247', under: false }));
  const hips = rings([[1.46, 0.25, 0.212, -0.03], [1.37, 0.272, 0.228, -0.035], [1.27, 0.2, 0.18, -0.04]], () => 2.5, 0.03);
  L.push({ shape: dye(solid(hips, 0.03), 'hull', '#34383d'), on: 'pelvis', tris: 500, res: 0.011 });
  const belt = (v: number): Line => drawAbout(hips.side, [0, v, -0.03], 0, 345, 24, 0.5);
  parts.push(tile(b, belt(1.452), belt(1.372), { out: 0.018, lip: 0.012, bevel: 0.005, on: 'pelvis', color: OXBLOOD, closed: true, under: false }));
  // an apron of narrow plates between the legs
  const hang: Distance = (_x, y, z) => z - 0.2 - 0.12 * max(0, 1.38 - y), tail: Distance = (_x, y, z) => -z - 0.262 - 0.1 * max(0, 1.38 - y);
  for (const [d, s] of [[hang, 1], [tail, -1]] as const) for (let i = 0; i < 4; i++) {
    const line = (y: number, w: number): Line => trace(3, t => land(d, [mix(-w, w, t), y, 0.6 * s], [0, 0, -s]));
    parts.push(tile(b, line(1.365 - i * 0.092, 0.074 - i * 0.006), line(1.28 - i * 0.092, 0.07 - i * 0.006), { out: 0.012, lip: 0.012, bevel: 0.004, sink: 0.006, burnt: scorched, free: true }));
  }
  // the face: two tall smooth plates that meet like the bow of a ship, and one slit between them, open at the top
  const helm = rings([[2.8, 0.085, 0.1, -0.03], [2.74, 0.118, 0.132, -0.024], [2.58, 0.138, 0.154, -0.02], [2.4, 0.142, 0.158, -0.016], [2.2, 0.126, 0.142, -0.022]], () => 2.4, 0.04);
  L.push({ shape: dye(solid(helm, 0.03), 'leather', '#2a2d31'), on: 'Head', tris: 700, res: 0.0095 });
  const bow = (v: number): number => 0.232 - 0.055 * (v - 2.35), open = 0.6, c0 = cos(open), n0 = sin(open);
  for (const s of SIDES) {
    const face = (u: number, v: number, w: number): V3 => [s * (u * c0 + w * n0), v, bow(v) - u * n0 + w * c0];
    parts.push(cutPlate(b, [[0.0095, 2.19], [0.105, 2.222], [0.196, 2.33], [0.214, 2.6], [0.206, 3.0], [0.172, 3.04], [0.0095, 2.868]], 0.022, face, { color: '#d9d0bf', surface: 'skin', on: 'Head', bevel: 0.006 }));
    // along the slit the glaze is burned brown
    const burn = [2.24, 2.4, 2.6, 2.8, 2.85].map((v): Line[number] => ({ p: face(0.031, v, 0.011), n: [s * n0, 0, c0] }));
    parts.push(strip(b, burn, [[-0.0145, 0.0008], [0, 0.0008], [0.0145, 0.0008]], { color: '#d9d0bf', surface: 'skin', on: 'Head', shade: s > 0 ? [0.52, 0.8, 1] : [1, 0.8, 0.52] }));
    // the same plate goes on round the side of the head
    const at = (v: number): V3 => face(0.21, v, -0.006), cheek = (u: number, v: number, w: number): V3 => { const [x, , z] = at(v); return [x + s * (w * 0.985 - u * 0.17), v, z - u * 0.985 - w * 0.17]; };
    parts.push(cutPlate(b, [[0.002, 2.37], [0.12, 2.42], [0.19, 2.56], [0.165, 2.76], [0.002, 2.985]], 0.018, cheek, { color: '#c5bba9', surface: 'skin', on: 'Head', bevel: 0.005 }));
    parts.push(cutPlate(b, [[0.03, 2.5], [0.115, 2.52], [0.11, 2.545], [0.03, 2.53]], 0.026, cheek, { color: OXBLOOD, surface: 'skin', on: 'Head', bevel: 0.003 }));
    parts.push(cutPlate(b, [[0.03, 2.56], [0.12, 2.57], [0.115, 2.6], [0.03, 2.59]], 0.026, cheek, { color: OXBLOOD, surface: 'skin', on: 'Head', bevel: 0.003 }));
  }
  L.push({ shape: spark(move(turn(box(0.0135, 0.315, 0.005, 0.002), -3.1, 0, 0), 0, 2.53, 0.2105), 0.95), on: 'Head', tris: 40, res: 0.006 });
  for (let i = 0; i < 6; i++) {
    const line = (v: number): Line => drawAbout(helm.side, [0, v, -0.02], 88, 272, 13, 0.5), v = 2.27 + i * 0.087;
    parts.push(tile(b, line(v + 0.079), line(v), { out: 0.01, lip: 0.012, bevel: 0.0035, on: 'Head', color: '#84888a', under: i < 5 }));
  }
  // on the back: a tall case that breathes through slits, and two fins
  const pack = union(
    dye(box(0.18, 0.27, 0.085, 0.022), 'plaster', '#777b7e'), dye(move(box(0.186, 0.022, 0.09, 0.008), 0, -0.17, 0), 'hull', IRON), dye(move(box(0.186, 0.022, 0.09, 0.008), 0, 0.17, 0), 'hull', IRON),
    dye(move(box(0.125, 0.118, 0.006, 0.003), 0, 0, -0.083), 'hull', '#23262a'), ...[-1, 1].map(j => lit(move(slits(6, 0.04, 0.0055, 0.042, 0.005), 0, j * 0.056, -0.0885), '#a02a1c', 0.38)),
  );
  L.push({ shape: move(pack, 0, 1.98, -0.36), on: 'spine_03', tris: 1200, res: 0.0065 });
  for (const s of SIDES) parts.push(cutPlate(b, [[0.045, 2.02], [0.045, 2.56], [0.0, 2.66], [-0.07, 2.44], [-0.09, 2.04]].map(([u, v]): [number, number] => [-u, v]).reverse(), 0.02, (u, v, w) => [s * (0.135 + w), v, -0.4 + u], { color: BONE, surface: 'skin', on: 'spine_03', bevel: 0.005 }));
  for (const s of SIDES) {
    const e = LR(s), y0 = shoulder[1], zc = shoulder[2];
    const along = (list: Section[]): Distance => { const r = rings(list, () => 2.15, 0.03); return (x, y, z) => r.side(y - y0, -x * s, z); };
    // the shoulders: great domes of four hoops
    const dome = along([[-0.2, 0.16, 0.19, zc], [-0.3, 0.2, 0.225, zc], [-0.42, 0.19, 0.205, zc], [-0.56, 0.145, 0.15, zc]]);
    parts.push(...armBands(b, s, dome, { from: 0.245, to: 0.565, n: 4, out: 0.012, lip: 0.018, sink: 0.03, gap: 0.008, on: `upperarm_${e}`, color: OXBLOOD, far: 0.4, burnt: scorched }, i => [128 - 8 * i, 122 - 8 * i]));
    L.push({ shape: ceramic(move(sphere(0.186), (shoulder[0] + 0.012) * s, y0 - 0.004, zc), '#6a1f20'), on: `upperarm_${e}`, tris: 420, res: 0.012 });
    // elbow, forearm, cutter
    L.push({ shape: dye(move(sphere(0.086), elbow[0] * s, y0 + 0.01, elbow[2] - 0.01), 'hull', '#50565c'), on: `lowerarm_${e}`, tris: 220, res: 0.009 });
    const fore: Section[] = [[-elbow[0] - 0.05, 0.088, 0.094, elbow[2]], [-elbow[0] - 0.14, 0.108, 0.114, elbow[2]], [-wrist[0] + 0.07, 0.122, 0.128, wrist[2]], [-wrist[0] + 0.015, 0.108, 0.112, wrist[2]]];
    const core = solid(rings(fore, () => 2.2, 0.03), 0.016);
    L.push({ shape: hanging(b, s, dye(core, 'hull', '#34383d')), on: `lowerarm_${e}`, tris: 420, res: 0.0095 });
    parts.push(...armBands(b, s, along(fore), { from: elbow[0] + 0.06, to: wrist[0] - 0.02, n: 4, out: 0.012, lip: 0.013, gap: 0.006, on: `lowerarm_${e}`, far: 0.35, burnt: p => 0.35 * scorched(p) + 0.6 * ease(wrist[0] - 0.12, wrist[0], abs(p[0])) }, () => [150, 150]));
    const blade = cutter(b, s, 0.112);
    L.push(...blade.layers);
    parts.push(...blade.parts);
    // two plates on the back of the hand
    const glove: Distance = (x, y, z) => b.distance(x, y, z) - 0.0035, over0 = (x: number, w: number): Line => trace(7, t => {
      const a = (mix(-w, w, t) * PI) / 180, zh = mix(wrist[2], b.joint('middle_01_l')[2], 0.6);
      return land(glove, [x * s, y0 + cos(a) * 0.2, zh + sin(a) * 0.2], [0, -cos(a), -sin(a)]);
    });
    for (const [i, x] of [wrist[0] + 0.018, wrist[0] + 0.092].entries()) parts.push(tile(b, over0(x, 62 - 6 * i), over0(x + 0.07, 60 - 8 * i), { out: 0.014, lip: 0.009, bevel: 0.004, sink: 0.012, on: `hand_${e}`, color: '#b9ae9b', under: i > 0, burnt: scorched }));
    // the legs: pillars that widen towards the floor
    const leg = (cx: number, list: Section[]): Distance => { const r = rings(list, () => 2.3, 0.035); return (x, y, z) => r.side(x - cx * s, y, z); };
    const upper = leg(0.186, [[1.38, 0.125, 0.142, thigh[2]], [1.22, 0.138, 0.152, thigh[2]], [1.0, 0.118, 0.13, thigh[2]], [0.9, 0.106, 0.116, thigh[2]]]);
    for (const [i, y] of [1.215, 1.087, 0.96].entries()) {
      const line = (v: number): Line => drawAbout(upper, [0.186 * s, v, thigh[2]], s * -80, s * 215, 14, 0.4);
      parts.push(tile(b, line(y + 0.12), line(y), { out: 0.012, lip: 0.016, bevel: 0.005, sink: 0.014, on: `thigh_${e}`, under: i > 0, burnt: scorched }));
    }
    const kneecap = clip(move(blend(0.02, sphere(0.092), move(sphere(0.07), 0, -0.06, -0.012)), knee[0] * s, knee[1] + 0.02, knee[2] + 0.052), field((_x, _y, z) => knee[2] + 0.03 - z, [0, 0.9, 0, 3]), 0.006);
    L.push({ shape: ceramic(kneecap, OXBLOOD), on: `calf_${e}`, tris: 420, res: 0.0075 });
    parts.push(cutPlate(b, [[0.0, -0.1], [0.05, -0.05], [0.062, 0.045], [0.035, 0.18], [0.012, 0.175], [-0.01, 0.06]], 0.018, (u, v, w) => [knee[0] * s + w, knee[1] + 0.02 + v, knee[2] + 0.105 + u], { color: BONE, surface: 'skin', on: `calf_${e}`, bevel: 0.0045 }));
    const lower = leg(knee[0] + 0.004, [[0.76, 0.104, 0.118, -0.062], [0.6, 0.124, 0.138, -0.082], [0.4, 0.13, 0.142, -0.1], [0.24, 0.146, 0.158, -0.108], [0.15, 0.155, 0.17, -0.108]]);
    for (let i = 0; i < 5; i++) {
      const y = 0.112 + i * 0.124, line = (v: number): Line => drawAbout(lower, [(knee[0] + 0.004) * s, v, -0.09], 0, 338, 17, 0.45);
      parts.push(tile(b, line(y + 0.116), line(y), { out: 0.01, lip: 0.017, bevel: 0.005, sink: 0.05, on: `calf_${e}`, closed: true, under: i < 4, burnt: p => scorched(p) + 0.3 * ease(0.4, 0.15, p[1]) }));
    }
    const boot = union(
      dye(blend(0.02, move(box(0.112, 0.055, 0.165, 0.03), 0, 0.075, -0.115), move(box(0.1, 0.05, 0.1, 0.03), 0, 0.13, -0.11)), 'hull', '#3b4046'), dye(move(box(0.12, 0.016, 0.175, 0.008), 0, 0.016, -0.115), 'leather', RUBBER),
    );
    L.push({ shape: move(boot, ankle[0] * s, 0, 0), on: `foot_${e}`, tris: 420, res: 0.0085 });
    const toecap = union(ceramic(blend(0.02, move(box(0.108, 0.048, 0.09, 0.032), 0, 0.075, 0), move(box(0.1, 0.03, 0.05, 0.02), 0, 0.055, 0.07)), '#b9ae9b'), dye(move(box(0.116, 0.016, 0.115, 0.008), 0, 0.016, 0.015), 'leather', RUBBER));
    L.push({ shape: move(toecap, toe[0] * s, 0, toe[2] + 0.02), on: `ball_${e}`, tris: 380, res: 0.0085 });
  }
  void neck;
  return { layers: L, parts };
}
const BREAKER = new Coated({ base: 'male', tall: 2.6, limbs: 0.84, trunk: 1, shoulders: 1.15, hips: 1, head: 0.9, hands: 1.3, feet: 1.3 }, undefined, { still: 0.09 });

// ---- Ineluct, who counts ----------------------------------------------------------------------------------------------------------------
/** Beads on a string, each a little ball with few corners. */
function beads(b: Body, at: { p: V3; r: number; color: string }[], on: string): Part[] {
  const by = new Map<string, { pos: number[]; idx: number[] }>(), n = 6, m = 4;
  for (const { p, r, color } of at) {
    const g = by.get(color) ?? { pos: [], idx: [] }, first = g.pos.length / 3;
    by.set(color, g);
    for (let j = 0; j <= m; j++) for (let i = 0; i < n; i++) {
      const u = (i / n) * PI * 2, v = (j / m) * PI, w = r * sin(v);
      g.pos.push(p[0] + r * cos(v) * 0.86, p[1] + w * cos(u), p[2] + w * sin(u));
      if (j) { const q = first + (j - 1) * n + i, q2 = first + (j - 1) * n + ((i + 1) % n); g.idx.push(q, q + n, q2, q2, q + n, q2 + n); }
    }
  }
  return [...by].map(([color, g]) => laid(b, g.pos, g.idx, { color, surface: 'skin', on }));
}
/** The plain grey coat of a census officer: no armour, no rank. The colours are the ones of whoever wears it.
 *  Round the left wrist two rows of ceramic beads, every tenth one red. The collar has gone dark, and there is an orange tag on it all from us. */
function census(b: Body): Dressed {
  const { neck, chest, waist, hip, wrist, knee, elbow } = marks(b), k = b.build.tall / 1.7, L: Layer[] = [], parts: Part[] = [];
  const belt = hip[1] + 0.1 * k, hem = knee[1] - 0.045 * k, COATED = '#e8e7e3', LINE = '#a9a9a6';
  const c = coat(b, {
    color: COATED, slot: 3, lining: '#54585b', belt, cuff: wrist[0] - 0.028, up: 0.012, sleeve: [0.013, 0.013],
    rooms: [
      [neck[1] - 0.115 * k, -0.01, -0.008], [neck[1] - 0.165 * k, 0.006, 0.02], [chest[1], 0.018, 0.02], [waist[1], 0.034, 0.03], [belt, 0.024, 0.022],
      [hip[1], 0.026, 0.034, 0.03], [hip[1] - 0.12 * k, 0.034, 0.05, 0.046], [hem, 0.066, 0.09, 0.08],
    ],
    back: [[hip[1] - 0.1 * k, 0.003], [hem, 0.02 * k]], pleats: 10, deep: 0.014, flat: 0.055, seed: 5, creased: 1.1,
  });
  L.push(...legs(b, { trousers: '#e4e4e4', slot: 7, boots: '#3a3735', high: 0.12, upTo: knee[1] + 0.04 }), { shape: c.shape, tris: 5600 });
  // a small collar that stands up, a hidden row of buttons, a narrow edge in the second colour
  const nape: Distance = (x, y, z) => b.distance(x, y, z) - 0.0165, tall = (u: number): Line => trace(25, t => { const q = byNeck(b, u, 0.2, 8 + t * 344); return land(nape, q.p, q.out.map(v => -v) as V3, 0.2); });
  parts.push(tile(b, tall(0.036 * k), tall(0.004), { out: 0.003, lip: 0.003, bevel: 0.002, sink: 0.014, color: '#f2f1ee', surface: 'cloth', slot: 3, under: false }));
  const middle = draw(c.outside, [[0, neck[1] - 0.035 * k], [0, hem + 0.01]], 1, 0.036);
  parts.push(strip(b, middle, [[-0.017, -0.001], [-0.0155, 0.0042], [0.0155, 0.0042], [0.017, -0.001]], { color: COATED, slot: 3 }));
  for (const s of SIDES) parts.push(strip(b, draw(c.outside, [[s * 0.0135, neck[1] - 0.04 * k], [s * 0.0135, hem + 0.012]], 1, 0.036), FLAT(0.0011, 0.0056), { color: '#e6e6e6', slot: 4 }));
  for (const line of borders(c, -1, hip[1] - 0.11 * k, hem + 0.004)) parts.push(strip(b, line, CORD(0.0026, 0.001), { color: LINE, slot: 3 }));
  parts.push(strip(b, trace(34, t => drawRound(c.outside, () => hem + 0.02, 2 + t * 349, 2 + t * 349, 1)[0]).filter(q => q.p[2] > -0.1 || abs(q.p[0]) > 0.03), FLAT(-0.0016, 0.003), { color: '#8f8f8c', slot: 3 }));
  // two patch pockets with a flap, a pen in the breast pocket
  const pocket = (w: number, h: number): Shape => union(dye(move(box(w, h, 0.0055, 0.004), 0, 0, 0.003), 'cloth', '#dddcd8', { slot: 3 }), dye(move(box(w * 1.04, h * 0.24, 0.0075, 0.003), 0, h * 0.8, 0.004), 'cloth', '#efeeea', { slot: 3 }));
  for (const s of SIDES) L.push({ shape: onCoat(c.outside, pocket(0.044 * k, 0.055 * k), hip[1] - 0.035 * k, s * 50, 0.002), on: 'pelvis', tris: 200, res: 0.0045 });
  const pen = union(ceramic(limb([0, -0.03, 0], [0, 0.03, 0], 0.0042), BONE), ceramic(limb([0, 0.018, 0], [0, 0.031, 0], 0.0046), OXBLOOD), ceramic(move(limb([0, -0.03, 0], [0, 0.026, 0], 0.0036), 0.0115, -0.002, 0), '#3d4145'));
  L.push({ shape: union(onCoat(c.trunk, pocket(0.03 * k, 0.03 * k), chest[1] + 0.022 * k, 33, 0.002), onCoat(c.trunk, pen, chest[1] + 0.05 * k, 33, 0.0105)), on: 'spine_03', tris: 330, res: 0.0032 });
  // the little unit that everybody of ours wears through the gate, and an orange tag on the arm
  const unit = union(dye(box(0.027, 0.035, 0.011, 0.005), 'hull', '#59646b'), lit(move(box(0.0185, 0.0105, 0.003, 0.001), 0, 0.012, 0.0095), '#7fe6e0', 0.55), dye(move(box(0.0075, 0.0055, 0.003, 0.001), -0.011, -0.013, 0.0095), 'plaster', '#e0762f'), dye(move(union(...[0, 1].map(i => move(turn(cyl(0.0042, 0.003, 0.001), 90, 0, 0), 0.004 + i * 0.0115, -0.013, 0.01))), 0, 0, 0), 'hull', '#aab4ba'), dye(move(box(0.0085, 0.006, 0.016, 0.002), 0, 0.037, -0.004), 'leather', RUBBER));
  L.push({ shape: onCoat(c.trunk, unit, chest[1] + 0.012 * k, -32, 0.0095), on: 'spine_03', tris: 420, res: 0.0028 });
  parts.push(strip(b, trace(15, t => drawArm(b, c.sleeve, 1, elbow[0] - 0.1 * k, t * 336, t * 336, 2)[0]), TAPE(0.0135, 0.004), { color: '#e0762f', closed: true }));
  for (const s of SIDES) parts.push(strip(b, trace(15, t => drawArm(b, c.sleeve, s, wrist[0] - 0.034, t * 336, t * 336, 2)[0]), TAPE(0.0065, 0.004), { color: '#dddcd8', slot: 3, closed: true }));
  // the beads: two rows round the wrist and a tail that hangs into the palm
  const row = (x: number, n: number, r: number, turnBy: number): { p: V3; r: number; color: string }[] => trace(n, t => drawArm(b, (px, py, pz) => b.distance(px, py, pz) - r * 0.85, 1, x, turnBy + t * 360 * (1 - 1 / n), 0, 2)[0]).map(({ p }, i) => ({ p, r, color: i % 10 === 4 ? '#8f2a26' : i % 2 ? '#d6ccba' : '#c2b7a3' }));
  const last = drawArm(b, b.distance, 1, wrist[0] + 0.004, 62, 62, 2)[0].p, tail = Array.from({ length: 6 }, (_, i) => ({ p: [last[0] + 0.012 + i * 0.0138, last[1] + 0.006 - i * 0.002, last[2] + 0.0075 + i * 0.0014] as V3, r: i === 5 ? 0.0098 : 0.0066, color: i === 5 ? '#8f2a26' : '#d6ccba' }));
  parts.push(...beads(b, [...row(wrist[0] - 0.013, 15, 0.0074, 10), ...row(wrist[0] + 0.0015, 15, 0.0074, 22), ...tail], 'hand_l'));
  // the collar is still there, but its light has gone out
  const ring = collar(b, { glow: 0, up: 0.05, tall: 0.026 });
  L.push(...ring.layers);
  parts.push(...ring.parts, hands(b, null));
  return { layers: L, parts };
}
const COUNTER: Build = { base: 'female', tall: 1.7, limbs: 0.9, trunk: 0.92, hips: 0.92 };
const INELUCT = new Coated(COUNTER, undefined, { still: 0.026 });
const INELUCT_FACE = troubled({ long: 0.7, wide: -0.2, jaw: 0.4, chin: 0.2, cheeks: 0.55, full: -1, nose: 0.5, noseLong: 0.6, noseWide: 0.15, bridge: 0.45, brow: 0.1, lift: 0.35, eyes: -0.05, tilt: -0.6, lips: -0.65, mouth: 0.05, ears: 0.6, neck: -0.35 }, 0.7);
const INELUCT_HEAD = new Body(COUNTER, INELUCT_FACE);
const COUNTED = { 1: '#c9b9a2', 2: '#6b6258', 3: '#8c8f8d', 4: '#b8392f', 6: '#6f7f86', 7: '#4b5055' };

export const models: Person[] = [
  person('foe_bailiff_1', WARDEN_1, warden(WARDEN_1, { lit: [2, 3, 4], seed: 2, paid: 3 }), {
    age: 0.62, brow: 0.7, glove: '#2b2e31', finish: worn(0.28),
    hair: [hair(WARDEN_1, { top: 0.011, side: 0.0045, back: 0.006, brow: 0.172, nape: 0.05, many: 13, deep: 0.45, tris: 1200 })],
    look: { 1: '#d8b397', 2: '#4a3a2e', 3: GREY, 4: BONE, 6: '#7d8f98', 7: '#3f4448' },
  }),
  person('foe_bailiff_2', WARDEN_2, warden(WARDEN_2, { lit: [1, 2, 3, 4, 5], seed: 4, paid: 0 }), {
    age: 0.12, brow: 0.72, glove: '#2b2e31', finish: worn(0.26),
    hair: [
      hair(WARDEN_2, { top: 0.0125, side: 0.009, back: 0.01, nape: 0.05, many: 14, deep: 0.5, part: 0.2, tris: 1300 }),
      bun(WARDEN_2, [0, 0.17, -0.112], 0.031),
      strand(WARDEN_2, [[0.05, 0.165, 0.068], [0.077, 0.12, 0.06], [0.083, 0.075, 0.045]], [0.006, 0.0055, 0.003], { tris: 160 }),
    ],
    look: { 1: '#a9714e', 2: '#1e1714', 3: GREY, 4: BONE, 6: '#4a2f1c', 7: '#3f4448' },
  }),
  { name: 'foe_removal', body: BREAKER, ...(d => ({ layers: d.layers, parts: [hands(BREAKER, '#2b2e32'), ...d.parts] }))(breaker(BREAKER)), aoReach: 0.11, finish: worn(0.2, 0.8), look: { 3: BONE, 4: OXBLOOD } },
  person('foe_serjeant', DRACE, (d => ({ layers: d.layers, parts: [...d.parts, ...years(DRACE, DRACE_FACE, 0.8)] }))(marshal(DRACE)), {
    age: 1, glove: '#26292c', finish: worn(0.4, 0.7),
    hair: [hair(DRACE, { top: 0.012, side: 0.0055, back: 0.0075, brow: 0.178, nape: 0.05, many: 14, deep: 0.45, part: 0.35, tris: 1200 })],
    look: { 1: '#c39272', 2: '#b3b0aa', 3: COAL, 4: OLD, 6: '#6e7a7c', 7: '#2f3438' },
  }),
  { name: 'foe_guard', body: GUARD, ...(d => ({ layers: d.layers, parts: [hands(GUARD, '#1f2124'), ...d.parts] }))(throneGuard(GUARD)), finish: worn(0.02, 0.35), look: { 3: DARKRED, 4: BONE } },
  person('foe_amerce', AMERCE, (d => ({ layers: d.layers, parts: [...d.parts, ...years(AMERCE, AMERCE_FACE, 0.85)] }))(legate(AMERCE)), {
    age: 0.8, brow: 0.55, browColor: '#4a423d', glove: OXBLOOD, finish: worn(0.12, 0.25), hair: legateHair(AMERCE),
    look: { 1: '#c08e6c', 2: '#cfcbc4', 3: PALE, 4: OXBLOOD, 6: '#7a5a2a', 7: SLATE },
  }),
  person('foe_docket', TAVIK, courier(TAVIK), {
    age: 0, brow: 0.6, glove: null, finish: soaked,
    hair: [
      hair(TAVIK, { top: 0.0125, side: 0.0085, back: 0.0105, brow: 0.15, nape: 0.02, many: 17, deep: 0.85, wave: 0.7, tris: 1500 }),
      ...([[-0.034, 0.012], [-0.012, -0.004], [0.014, 0.016], [0.036, -0.002]] as const).map(([x, low]) =>
        strand(TAVIK, [[x * 0.8, 0.182, 0.066], [x * 1.05, 0.155, 0.0915], [x * 1.2 + 0.004, 0.125 + low, 0.0935]], [0.0085, 0.007, 0.0022], { tris: 130 })),
    ],
    look: { 1: '#d9b08f', 2: '#1f1a17', 3: '#6b7d84', 4: BONE, 6: '#6d8a7c', 7: '#4a555b' },
  }),
  { name: 'suit_ineluct', body: INELUCT, ...census(INELUCT), finish: worn(0.42, 0.3), look: COUNTED },
  {
    name: 'face_ineluct', body: INELUCT_HEAD, parts: [...head(INELUCT_HEAD, 1, { brow: 0.62 }), ...years(INELUCT_HEAD, INELUCT_FACE, 1.15)],
    layers: [hair(INELUCT_HEAD, { top: 0.0095, side: 0.0065, back: 0.0085, brow: 0.18, nape: 0.05, many: 17, deep: 0.5, tris: 1300 })],
    look: COUNTED,
  },
];
