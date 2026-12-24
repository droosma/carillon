// Peoples who walk upright but are not human: the Longtow, the Colloquy and the Luminary, and Remainder, who is one of ours now.
// They borrow the human skeleton and its movements. Everything that shows is their own: heads with a mouth that opens and lids round
// the eyes, a second pair of arms, wings, robes. Those are sculpted the way they hang when somebody stands at ease, and then brought
// back to the pose with the arms spread that the skeleton starts from. How people are made is in docs/PEOPLE.md.
import { MeshoptSimplifier } from 'meshoptimizer';
import { bone, BONES, PARENT } from '../../../src/view/bones.ts';
import { keep, shareOf, type Layer, type Part, type Person } from '../people/bake.ts';
import { Body, normals, top, type Build, type P, type Skin } from '../people/body.ts';
import { above, band, below, both, cloth, dye, foldDepth, front, half, inside, lit, onBody, plate, pouch, sleeve, type Fold } from '../people/wear.ts';
import { blend, box, cut, cyl, ellipsoid, fbm, field, grow, limb, move, newMat, noise, rgb, tinted, torus, tube, turn, union, type Mat, type Shape, type V3 } from '../sdf.ts';
import { SURFACES, type Surface } from '../surfaces.ts';

await MeshoptSimplifier.ready;
const { abs, atan2, ceil, cos, exp, floor, hypot, max, min, PI, sin, sqrt } = Math;

// ---- sums -----------------------------------------------------------------------------------------------------------------
type Q = [number, number, number, number];
type Distance = Shape['d'];
const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** From 0 at a to 1 at b, softly. Also works downwards. */
const ease = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** A soft hill of height 1 round 0, about as wide as r. */
const hill = (d: number, r: number): number => exp(-((d / r) ** 2));
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = (v: V3): V3 => {
  const l = hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
/** The lesser and the greater of two distances, with the edge between them rounded off. */
const melt = (a: number, b: number, k: number): number => {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
};
const carve = (a: number, b: number, k: number): number => -melt(-a, -b, k);

// ---- turning --------------------------------------------------------------------------------------------------------------
const spin = (a: Q, b: Q): Q => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const back = (q: Q): Q => [-q[0], -q[1], -q[2], q[3]];
const swing = (q: Q, v: V3): V3 => {
  const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a];
};
/** So many degrees round an axis: 0 nods forward, 1 turns to the left, 2 tilts. */
const about = (axis: 0 | 1 | 2, degrees: number): Q => {
  const q: Q = [0, 0, 0, cos((degrees * PI) / 360)];
  q[axis] = sin((degrees * PI) / 360);
  return q;
};

// ---- bodies ---------------------------------------------------------------------------------------------------------------
/** How somebody stands at ease: how far forward each bone of the trunk leans, in degrees. An average of the movement `idle`. */
const LEAN: Record<string, number> = { pelvis: -5, spine_01: -5, spine_02: 0, spine_03: 15, neck_01: 6, Head: 13 };
/** And how the left arm hangs, seen from the chest. The right arm is its mirror image. */
const HANG: Record<string, Q> = {
  clavicle: [-0.0219, -0.0028, -0.0262, 0.9994],
  upperarm: [-0.0246, 0.0422, -0.5889, 0.8067],
  lowerarm: [-0.1357, -0.253, -0.577, 0.7646],
  hand: [-0.1932, -0.3487, -0.5827, 0.7082],
};
type Bond = [bone: string, share: number][];
interface Stance { q: Q; t: V3; at: V3 }
interface Shaped {
  bend?: (p: P) => P;
  /** Where the neck and the head begin, seen from the bone below, when standing at ease. */
  carry?: Record<string, V3>;
  /** Longer fingers: 1.2 is a fifth longer. */
  fingers?: number;
  /** Which bones move a point of the clothes, if it is not the skin below that decides. */
  hang?: (p: V3, own: Bond, b: Folk) => Bond;
}
/** The body of somebody who is not human. It has no head of its own: that is sculpted, and so is the neck. */
class Folk extends Body {
  readonly stand: Stance[] = [];
  readonly fingers: number;
  private readonly hang: Shaped['hang'];
  constructor(build: Build, o: Shaped = {}) {
    super({ ...build, head: 0.3 }, o.bend);
    this.fingers = o.fingers ?? 1;
    this.hang = o.hang;
    const { joints } = this;
    for (const s of ['l', 'r']) {
      const from = this.joint(`hand_${s}`)[0];
      BONES.forEach((name, i) => {
        if (name.endsWith(`_${s}`) && /^(thumb|index|middle|ring|pinky)/.test(name)) joints[i][0] = from + (joints[i][0] - from) * this.fingers;
      });
    }
    BONES.forEach((name, i) => {
      const up = PARENT[i], from = this.stand[up], there = o.carry?.[name];
      if (there) joints[i] = add(joints[up], swing(back(from.q), there));
      const q = this.turned(name, from?.q), at = from ? add(from.at, swing(from.q, add(joints[i], joints[up], -1))) : joints[i];
      this.stand.push({ q, at, t: add(at, swing(q, joints[i]), -1) });
    });
  }
  /** How a bone is turned when standing at ease. */
  private turned(name: string, up: Q = [0, 0, 0, 1]): Q {
    if (name in LEAN) return about(0, LEAN[name]);
    const arm = HANG[name.slice(0, -2)];
    if (!arm) return up;
    const [x, y, z, w] = arm;
    return spin(this.stand[bone('spine_03')].q, name.endsWith('_l') ? arm : [x, -y, -z, w]);
  }
  /** Where a point that belongs to one bone is when standing at ease. */
  stood(name: string, p: V3): V3 {
    const s = this.stand[bone(name)];
    return add(swing(s.q, p), s.t);
  }
  /** Where a bone begins when standing at ease. */
  at(name: string): V3 {
    return this.stand[bone(name)].at;
  }
  /** Bring a point, and the direction it looks in, from standing at ease back to the pose with the arms spread. */
  spread(p: V3, n: V3, bond: Bond): [V3, V3] {
    // the bones together make one matrix; undo it
    const m = [0, 0, 0, 0, 0, 0, 0, 0, 0], t: V3 = [0, 0, 0];
    for (const [name, w] of bond) {
      const s = this.stand[bone(name)];
      for (let c = 0; c < 3; c++) {
        const a = swing(s.q, [+(c === 0), +(c === 1), +(c === 2)]);
        for (let r = 0; r < 3; r++) m[r * 3 + c] += a[r] * w;
        t[c] += s.t[c] * w;
      }
    }
    const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, k = 1 / (a * A + b * B + c * C);
    const undo = (v: V3): V3 => [
      (A * v[0] + (c * h - b * i) * v[1] + (b * f - c * e) * v[2]) * k,
      (B * v[0] + (a * i - c * g) * v[1] + (c * d - a * f) * v[2]) * k,
      (C * v[0] + (b * g - a * h) * v[1] + (a * e - b * d) * v[2]) * k,
    ];
    return [undo(add(p, t, -1)), unit(undo(n))];
  }
  override weigh(p: V3): { joint: number[]; share: number[] } {
    const own = super.weigh(p);
    if (!this.hang) return own;
    return tie(this.hang(p, own.joint.map((j, k): Bond[number] => [BONES[j], own.share[k] / 255]), this));
  }
}
/** Bones by name become bones by number, the four strongest. */
function tie(bond: Bond): { joint: number[]; share: number[] } {
  const sum = new Map<number, number>();
  for (const [name, w] of bond) if (w > 0) sum.set(bone(name), (sum.get(bone(name)) ?? 0) + w);
  return top(sum);
}

// ---- casting ---------------------------------------------------------------------------------------------------------------
/** A piece of mesh straight from a shape, for parts that have to move in their own way. */
interface Cast { pos: Float32Array; nor: Float32Array; idx: Uint32Array; mat: Mat[]; /** 1 in the open, 0 in a deep crease. */ open: Float32Array }
type Box = [V3, V3];
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
const AROUND: V3[] = Array.from({ length: 16 }, (_, i) => {
  const y = 1 - (i + 0.5) / 16, a = i * 2.399963, r = sqrt(1 - y * y);
  return [cos(a) * r, y, sin(a) * r];
});
interface Casting { res: number; tris: number; box: Box; /** How far the shade of a crease reaches. */ reach?: number; /** Other things that take away light. */ beside?: Distance; /** Points that must stay when the mesh gets simpler: the edge of a lip or a lid. */ hold?: (x: number, y: number, z: number) => boolean; /** Where the mesh has to be finer than elsewhere: 0 is as usual. */ care?: Distance; /** Read the way a surface looks from farther apart, so that fur takes the light softly. */ soft?: number }
function cast(s: Shape, o: Casting): Cast {
  const { res } = o, S = s.d, [lo, hi] = o.box, [nx, ny, nz] = [0, 1, 2].map(k => ceil((hi[k] - lo[k]) / res) + 1);
  const at = (x: number, y: number, z: number): number => (z * ny + y) * nx + x, grid = new Float32Array(nx * ny * nz);
  // measure; blocks that are far from the surface get one value
  const B = 5, far = res * B * 1.4 + 0.012;
  for (let z = 0; z < nz; z += B) for (let y = 0; y < ny; y += B) for (let x = 0; x < nx; x += B) {
    const mid = S(lo[0] + (x + 2) * res, lo[1] + (y + 2) * res, lo[2] + (z + 2) * res), skip = abs(mid) > far;
    for (let k = z; k < min(z + B, nz); k++) for (let j = y; j < min(y + B, ny); j++) for (let i = x; i < min(x + B, nx); i++) {
      grid[at(i, j, k)] = skip ? mid : S(lo[0] + i * res, lo[1] + j * res, lo[2] + k * res);
    }
  }
  // one point for every cell that the surface runs through, and a square between every four of them
  const cell = new Int32Array(nx * ny * nz).fill(-1), points: number[] = [], faces: number[] = [];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const v = [0, 1, 2, 3, 4, 5, 6, 7].map(c => grid[at(x + (c & 1), y + ((c >> 1) & 1), z + (c >> 2))]), inner = v.filter(q => q < 0).length;
    if (inner === 0 || inner === 8) continue;
    const sum: V3 = [0, 0, 0]; let n = 0;
    for (const [p, q] of EDGES) {
      if (v[p] < 0 === v[q] < 0) continue;
      const t = v[p] / (v[p] - v[q]); n++;
      for (let c = 0; c < 3; c++) sum[c] += mix((p >> c) & 1, (q >> c) & 1, t);
    }
    cell[at(x, y, z)] = points.length / 3;
    points.push(lo[0] + (x + sum[0] / n) * res, lo[1] + (y + sum[1] / n) * res, lo[2] + (z + sum[2] / n) * res);
  }
  const square = (a: number, b: number, c: number, d: number, flip: boolean): void => {
    if (min(a, b, c, d) < 0) return;
    faces.push(...(flip ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
  };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const f = grid[at(x, y, z)] < 0, c = (a: number, b: number, d: number): number => cell[at(x - a, y - b, z - d)];
    if (f !== grid[at(x + 1, y, z)] < 0) square(c(0, 1, 1), c(0, 0, 1), c(0, 1, 0), c(0, 0, 0), !f);
    if (f !== grid[at(x, y + 1, z)] < 0) square(c(1, 0, 1), c(1, 0, 0), c(0, 0, 1), c(0, 0, 0), !f);
    if (f !== grid[at(x, y, z + 1)] < 0) square(c(1, 1, 0), c(0, 1, 0), c(1, 0, 0), c(0, 0, 0), !f);
  }
  // pull the points on to the surface, then leave out what is not needed
  const slope = (x: number, y: number, z: number, h = res * 0.35): V3 =>
    unit([S(x + h, y, z) - S(x - h, y, z), S(x, y + h, z) - S(x, y - h, z), S(x, y, z + h) - S(x, y, z - h)]);
  const pos = Float32Array.from(points), look = newMat(), W = 9, marks = new Float32Array((pos.length / 3) * W), size = max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  for (let i = 0; i < pos.length; i += 3) {
    for (let k = 0; k < 2; k++) {
      const p: V3 = [pos[i], pos[i + 1], pos[i + 2]], g = slope(...p), d = clamp(S(...p), -res / 2, res / 2);
      pos.set(add(p, g, -d), i);
    }
    s.m(pos[i], pos[i + 1], pos[i + 2], look);
    const care = (o.care?.(pos[i], pos[i + 1], pos[i + 2]) ?? 0) / size;
    marks.set([look.r, look.g, look.b, look.glow, look.slot > 0 ? 0.3 + look.slot * 0.14 : 0, look.w.indexOf(max(...look.w)) / 8, pos[i] * care, pos[i + 1] * care, pos[i + 2] * care], (i / 3) * W);
  }
  let idx: Uint32Array = Uint32Array.from(faces);
  if (idx.length > o.tris * 3) {
    const lock = o.hold ? Uint8Array.from({ length: pos.length / 3 }, (_, i) => +o.hold!(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])) : null;
    idx = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, marks, W, [0.4, 0.4, 0.4, 1.2, 1.2, 0.4, 1, 1, 1], lock, o.tris * 3, 0.08, [])[0];
  }
  const [to, count] = MeshoptSimplifier.compactMesh(idx), out = new Float32Array(count * 3), nor = new Float32Array(count * 3), mat: Mat[] = [], open = new Float32Array(count);
  to.forEach((k, i) => { if (k !== 0xffffffff) out.set(pos.subarray(i * 3, i * 3 + 3), k * 3); });
  const reach = o.reach ?? 0.03, all: Distance = o.beside ? (x, y, z) => min(S(x, y, z), o.beside!(x, y, z)) : S;
  for (let i = 0; i < count; i++) {
    const p: V3 = [out[i * 3], out[i * 3 + 1], out[i * 3 + 2]], g = slope(...p, o.soft), m = newMat();
    s.m(...p, m); mat.push(m); nor.set(g, i * 3); open[i] = openness(all, p, g, reach);
  }
  return { pos: out, nor, idx, mat, open };
}
/** How much of the sky a point on a surface sees. */
function openness(d: Distance, p: V3, g: V3, reach: number): number {
  const side = unit(abs(g[1]) < 0.9 ? [g[2], 0, -g[0]] : [0, -g[2], g[1]]), third: V3 = [g[1] * side[2] - g[2] * side[1], g[2] * side[0] - g[0] * side[2], g[0] * side[1] - g[1] * side[0]];
  let shade = 0, whole = 0;
  for (const a of AROUND) {
    const way = add(add([side[0] * a[0], side[1] * a[0], side[2] * a[0]], g, a[1]), third, a[2]); let free = 1;
    for (const k of [0.25, 1]) { const q = add(add(p, g, 0.001), way, k * reach); free = min(free, max(0, d(...q) / (k * reach * 0.75))); }
    shade += (1 - free) * a[1]; whole += a[1];
  }
  return 1 - shade / whole;
}

interface Worn {
  /** Which bones move a point. The point is where it is when standing at ease. */
  bond: (p: V3) => Bond;
  /** The shape stands at ease (the usual case), or already in the pose with the arms spread. */
  spread?: boolean;
  /** Last change to a point before it gets its bones, for a mouth that is sculpted open. */
  shut?: (p: V3) => V3;
  jaw?: (p: V3) => number;
  /** How dark creases get, 0 to 1. */
  shade?: number;
}
/** Give a cast its bones. Every combination of surface, slot and light becomes a part of its own. */
function worn(b: Folk, c: Cast, o: Worn): Part[] {
  const kinds = new Map<string, { surface: Surface; slot: number; glow: number; to: Map<number, number>; idx: number[] }>(), n = c.mat.length;
  const kind = (m: Mat): [string, Surface] => { const s = SURFACES[m.w.indexOf(max(...m.w))]; return [`${s} ${m.slot} ${m.glow > 0.3 ? m.glow.toFixed(2) : 0}`, s]; };
  for (let t = 0; t < c.idx.length; t += 3) {
    const three = [c.idx[t], c.idx[t + 1], c.idx[t + 2]], names = three.map(i => kind(c.mat[i])[0]), one = three[names[1] === names[2] ? 1 : 0], m = c.mat[one], [name, surface] = kind(m);
    let k = kinds.get(name); if (!k) kinds.set(name, (k = { surface, slot: m.slot, glow: m.glow > 0.3 ? m.glow : 0, to: new Map(), idx: [] }));
    for (const i of three) { if (!k.to.has(i)) k.to.set(i, k.to.size); k.idx.push(k.to.get(i)!); }
  }
  const at: V3[] = [], nor: V3[] = [], tied: { joint: number[]; share: number[] }[] = [];
  for (let i = 0; i < n; i++) {
    let p: V3 = [c.pos[i * 3], c.pos[i * 3 + 1], c.pos[i * 3 + 2]], g: V3 = [c.nor[i * 3], c.nor[i * 3 + 1], c.nor[i * 3 + 2]];
    if (o.shut) p = o.shut(p);
    const bond = o.bond(p); if (!o.spread) [p, g] = b.spread(p, g, bond);
    at.push(p); nor.push(g); tied.push(tie(bond));
  }
  return [...kinds.values()].map((k): Part => {
    const own = [...k.to.keys()], skin: Skin = {
      pos: Float32Array.from(own.flatMap(i => at[i])), nor: Float32Array.from(own.flatMap(i => nor[i])), uv: new Float32Array(own.length * 2), idx: Uint32Array.from(k.idx),
      joint: Uint8Array.from(own.flatMap(i => tied[i].joint)), share: Float32Array.from(own.flatMap(i => tied[i].share.map(v => v / 255))),
    };
    const tints = own.map((i): V3 => { const m = c.mat[i], a = k.glow ? 1 : 1 - (o.shade ?? 0.6) * (1 - c.open[i]); return [clamp(m.r * a), clamp(m.g * a), clamp(m.b * a)]; });
    return { skin, surface: k.surface, color: '#ffffff', slot: k.slot, glow: k.glow, tint: (_p, _n, i) => tints[i], jaw: o.jaw };
  });
}
/** Change the colour of a point: t is how much. */
function stain(o: Mat, color: V3 | string, t: number): void {
  const c = typeof color === 'string' ? rgb(color) : color, k = clamp(t);
  o.r = mix(o.r, c[0], k); o.g = mix(o.g, c[1], k); o.b = mix(o.b, c[2], k);
}

/** For a skin that is painted in full: the game multiplies with the colour of the slot, so every colour is divided by it first. */
const onSlot = (slot: string) => {
  const line = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), curve = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055), by = rgb(slot).map(line);
  return (color: string): V3 => rgb(color).map((v, i) => clamp(curve(line(v) / by[i]))) as V3;
};

/** The inside of a mouth: matt and nearly black, so that no light from behind glints in it. */
const CLOTH = SURFACES.indexOf('cloth');
function hollow(o: Mat): void { o.w.fill(0); o.w[CLOTH] = 1; o.slot = 0; [o.r, o.g, o.b] = [0.09, 0.035, 0.04]; }

// ---- faces ----------------------------------------------------------------------------------------------------------------
/** An eye with lids. Everything is seen from the place where the head turns, looking along +z; the right eye is the mirror image. */
interface Eye {
  at: V3; r: number;
  /** How far it looks outwards and upwards, in degrees, and how far the outer corner is raised. */ out?: number; up?: number; tilt?: number;
  /** Half the width of the opening, and how high it goes above and below the middle. */ wide: number; high: number; low: number;
  /** Radius of the coloured ring, and how much wider than high it is with its pupil. */ iris: number; pupil?: number;
  /** How thick the lids are. */ lid?: number;
  /** Where the lids are at their highest and lowest: 0 the middle, 1 the outer corner. */ lean?: number;
}
/** A point as the left eye sees it: u outwards, v up, w straight ahead. */
const seen = (e: Eye, x: number, y: number, z: number): V3 => {
  const a = ((e.out ?? 0) * PI) / 180, c = ((e.up ?? 0) * PI) / 180, t = ((e.tilt ?? 0) * PI) / 180, [X, Y, Z] = [abs(x) - e.at[0], y - e.at[1], z - e.at[2]];
  const u = X * cos(a) - Z * sin(a), d = X * sin(a) + Z * cos(a), v = Y * cos(c) - d * sin(c), w = Y * sin(c) + d * cos(c);
  return [u * cos(t) + v * sin(t), v * cos(t) - u * sin(t), w];
};
/** How far inside the opening between the lids a point is. */
function opening(e: Eye, u: number, v: number): number {
  const l = (e.lean ?? 0) * e.wide, s = u < l ? (u - l) / (e.wide + l) : (u - l) / (e.wide - l), arch = 1 - s * s, steep = (2 * abs(s)) / e.wide;
  return min((e.high * arch - v) / hypot(1, e.high * steep), (v + e.low * arch) / hypot(1, e.low * steep));
}
/** Lids over a pair of eyes, cut into a head. */
const lidded = (d: Distance, e: Eye): Distance => (x, y, z) => {
  const s = d(x, y, z), far = hypot(abs(x) - e.at[0], y - e.at[1], z - e.at[2]) - e.r * 1.6;
  if (far > 0.02 && s < far) return s;
  const [u, v, w] = seen(e, x, y, z), lid = e.lid ?? 0.004, out = hypot(u, v, w);
  // a fold above the upper lid, where it slides away under the brow
  const fold = 0.0017 * hill(opening(e, u, v) + 0.0088, 0.003) * ease(0.1, 0.5, v / e.r) * +(w > 0);
  const skin = melt(s, out - e.r - lid + fold, 0.012);
  return carve(skin, min(opening(e, u, v), w - e.r * 0.1), 0.0022);
};
/** The eyeballs: a part of the ball that looks forward, with its place on the painted eye. */
function eyeballs(b: Folk, e: Eye, size = 1): Part {
  const R = 7, N = 18, pos: number[] = [], nor: number[] = [], idx: number[] = [], face: [number, number][] = [], from = b.at('Head');
  for (const s of [1, -1]) {
    const first = pos.length / 3, a = ((e.out ?? 0) * s * PI) / 180, c = ((e.up ?? 0) * PI) / 180;
    for (let r = 0; r <= R; r++) for (let n = 0; n < N; n++) {
      const t = (r / R) * 1.75, q = (n / N) * 2 * PI, u = sin(t) * cos(q), v = sin(t) * sin(q), w = cos(t);
      const y = v * cos(c) + w * sin(c), d = w * cos(c) - v * sin(c), way: V3 = [u * cos(a) + d * sin(a), y, d * cos(a) - u * sin(a)];
      const [p, g] = b.spread(add(add(from, [e.at[0] * s, e.at[1], e.at[2]], size), way, e.r * size), way, [['Head', 1]]);
      pos.push(...p); nor.push(...g); face.push([0.5 + (u * e.r * 0.245) / (e.iris * (e.pupil ?? 1)), 0.5 + (v * e.r * 0.245) / e.iris]);
      if (r < R) { const [i, j, k, l] = [r * N + n, r * N + ((n + 1) % N), (r + 1) * N + n, (r + 1) * N + ((n + 1) % N)].map(v2 => v2 + first); idx.push(i, k, j, j, k, l); }
    }
  }
  const n = pos.length / 3, skin: Skin = { pos: Float32Array.from(pos), nor: Float32Array.from(nor), uv: new Float32Array(n * 2), idx: Uint32Array.from(idx), joint: new Uint8Array(n * 4), share: new Float32Array(n * 4) };
  return { skin, surface: 'skin', color: '#ffffff', slot: 6, on: 'Head', face: i => face[i] };
}
/** A mouth. It is sculpted a little open, so that both lips are whole, and then shut. In the game the jaw drops 11 millimetres. */
interface Lips {
  /** Height of the line between the lips, half its width up to the end of the crease in the corner, and how far the corners are raised. */ y: number; wide: number; smile: number;
  /** How far forward the lips are, and how deep the hollow behind them is. */ z: number; deep: number;
  /** From here back, and from here down, nothing moves along with the jaw. */ hinge: number; throat: number;
  /** How much farther back the corners lie than the middle. */ round?: number;
}
const GAPE = 0.0118, SLIT = 0.0012;
class Mouth {
  readonly l: Lips;
  constructor(l: Lips) { this.l = l; }
  line(x: number): number { const t = abs(x) / this.l.wide; return this.l.y + this.l.smile * min(t * t, 2); }
  /** How far forward the lips are at a distance from the middle. */
  front(x: number): number { return this.l.z - (this.l.round ?? 0) * min(1.4, (x / this.l.wide) ** 2); }
  /** How far a point below the line goes along with the jaw. */
  private drop(x: number, below: number, z: number): number {
    const { wide, hinge, throat, y } = this.l, front = this.front(x), q = abs(x) / (wide + 0.95 * max(0, below));
    return max(0, 1 - q * q) * ease(hinge, mix(hinge, front, 0.6), z) * ease(throat, mix(throat, y, 0.45), y - below);
  }
  jaw(p: V3): number { const below = this.line(p[0]) - p[1]; return below > SLIT * 0.4 ? this.drop(p[0], below, p[2]) : 0; }
  /** From the mouth as it was sculpted to the mouth when it is shut. */
  shut(p: V3): V3 {
    const [x, y, z] = p, below = this.line(x) - y; if (below <= 0) return p;
    const lip = this.drop(x, 0, z), gap = GAPE * lip;
    if (below < gap) { const t = below / gap; return [x, this.line(x) - t * SLIT * lip, z + 0.27 * GAPE * lip * t]; }
    let q: V3 = [x, y + gap, z]; for (let k = 0; k < 5; k++) { const j = this.drop(x, this.line(x) - q[1], q[2]) * (GAPE - SLIT); q = [x, y + j, z + 0.27 * j]; }
    return q;
  }
  /** Is this on the edge of a lip, while the mouth is still open? */
  edge(x: number, y: number, z: number): boolean { return abs(x) < this.l.wide * 1.06 && z > this.front(x) - this.l.deep * 0.45 && abs(this.inside(x, y, z)) < 0.0016; }
  /** How far inside the open mouth a point is. */
  inside(x: number, y: number, z: number): number {
    // the cut ends where the gap is still wide enough for the mesh; from there to the corner it is only a crease
    const below = this.line(x) - y, lip = this.drop(x, 0, z); return min(below, GAPE * lip - below, z - this.front(x) + this.l.deep, (lip - 0.27) * 0.012);
  }
  /** Cut it into a head that was made with its mouth shut. */
  cut(d: Distance): Distance { return (x, y, z) => { const q = abs(y - this.l.y) + abs(z - this.l.z) > 0.16 ? ([x, y, z] as V3) : this.shut([x, y, z]), s = d(...q); return s > 0.03 ? s : carve(s, this.inside(x, y, z), 0.0026); }; }
}

/** A head of our own making, in its own space: the place where it turns is the origin and it looks along +z. */
interface Head {
  /** The head with its mouth shut and without lids, and what it is made of. */ solid: Distance; paint: (x: number, y: number, z: number, m: Mat) => void;
  surface: Surface; color: string; eye: Eye; mouth: Mouth; size?: number; box: Box; res: number; tris: number; shade?: number;
  /** From here down the neck no longer goes along with the head, and from there it belongs to the chest. */ neck: [free: V3, chest: V3];
  /** Small things on the skin. */ extra?: { shape: Shape; res: number; tris: number; box: Box };
}
function headOn(b: Folk, h: Head): Part[] {
  const { mouth, eye, size = 1 } = h, from = b.at('Head'), local = (p: V3): V3 => [(p[0] - from[0]) / size, (p[1] - from[1]) / size, (p[2] - from[2]) / size];
  const put = (s: Shape): Shape => move(grow(s, size), ...from), room = ([lo, hi]: Box): Box => [add(from, lo, size), add(from, hi, size)];
  const [free, chest] = h.neck, way = add(chest, free, -1), long = way[0] ** 2 + way[1] ** 2 + way[2] ** 2;
  const bond = (p: V3): Bond => {
    const q = add(local(p), free, -1), t = clamp((q[0] * way[0] + q[1] * way[1] + q[2] * way[2]) / long), head = 1 - ease(0, 0.65, t), low = ease(0.45, 1, t);
    return [['Head', head], ['neck_01', (1 - head) * (1 - low)], ['spine_03', (1 - head) * low]];
  };
  const painted = tinted(dye(field(mouth.cut(lidded(h.solid, eye)), [0, 0.05, 0, 0.6]), h.surface, h.color, { slot: 1, vary: 0.05 }), h.paint);
  const hold = (X: number, Y: number, Z: number): boolean => {
    const [x, y, z] = local([X, Y, Z]), [u, v, w] = seen(eye, x, y, z);
    return mouth.edge(x, y, z) || (w > eye.r * 0.3 && w < eye.r * 1.4 && abs(opening(eye, u, v)) < 0.0012);
  };
  const care = (X: number, Y: number, Z: number): number => {
    const [x, y, z] = local([X, Y, Z]), m = mouth.l, e = eye.at;
    return min(5, 0.17 / m.wide) * hill(hypot(x * 0.8, (y - m.y) * max(1, m.wide / 0.035), z - m.z + 0.01), m.wide * 1.25) + 3 * hill(hypot(abs(x) - e[0], y - e[1], (z - e[2] - eye.r) * 0.7), eye.r * 1.5) + 1.5 * hill(hypot(x, y - (m.y + e[1]) / 2, z - m.z), (e[1] - m.y) * 0.7);
  };
  const skin = worn(b, cast(put(painted), { res: h.res * size, tris: h.tris, box: room(h.box), reach: 0.022, hold, care }), {
    bond, shade: h.shade ?? 0.5, shut: p => add(from, mouth.shut(local(p)), size),
    jaw: p => mouth.jaw(local(b.stood('Head', p))),
  });
  const more = h.extra ? worn(b, cast(put(h.extra.shape), { res: h.extra.res, tris: h.extra.tris, box: room(h.extra.box) }), { bond: () => [['Head', 1]] }) : [];
  return [...skin, ...more, eyeballs(b, eye, size)];
}
/** The same thing on both sides. */
const pair = (make: (s: number) => Shape): Shape[] => [make(1), make(-1)];

// ---- strips: ribs, cords and threads -----------------------------------------------------------------------------------------
interface Strip { pos: number[]; nor: number[]; idx: number[]; /** How far along the strip a point is, 0 to 1. */ along: number[] }
/** One step of a strip: where, which way is up from what it lies on, half its width and half its thickness. */
interface Step { at: V3; up: V3; wide: number; thick: number }
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** A flat band with soft edges, or a cord when it is as thick as it is wide. */
function strip(steps: Step[], sides = 6): Strip {
  const out: Strip = { pos: [], nor: [], idx: [], along: [] }, n = steps.length;
  steps.forEach((s, i) => {
    const way = unit(add(steps[min(n - 1, i + 1)].at, steps[max(0, i - 1)].at, -1)), side = unit(cross(way, s.up)), up = cross(side, way);
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * 2 * PI + (sides === 4 ? PI / 4 : 0), c = cos(a), d = sin(a);
      out.pos.push(...add(add(s.at, side, c * s.wide), up, d * s.thick)); out.along.push(i / (n - 1));
      out.nor.push(...unit(add([side[0] * c * s.thick, side[1] * c * s.thick, side[2] * c * s.thick], up, d * s.wide)));
      if (i === n - 1) continue;
      const p = i * sides + k, q = i * sides + ((k + 1) % sides); out.idx.push(p, p + sides, q, q, p + sides, q + sides);
    }
  });
  return out;
}
/** Points along a smooth line through a few others. */
function through(pts: V3[], n: number): V3[] {
  const at = (i: number): V3 => pts[clamp(i, 0, pts.length - 1)];
  return Array.from({ length: n + 1 }, (_, k) => {
    const u = (k / n) * (pts.length - 1), i = min(pts.length - 2, floor(u)), t = u - i, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    return [0, 1, 2].map(q => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3)) as V3;
  });
}
/** A cord through a few points, thinner towards its ends if you like. */
const cord = (pts: V3[], r: number, n = 14, ends = 1, sides = 5): Strip =>
  strip(through(pts, n).map((at, i): Step => { const k = r * mix(ends, 1, sin((i / n) * PI) ** 0.5); return { at, up: abs(at[1]) > 9 ? [1, 0, 0] : [0.12, 0.2, 1], wide: k, thick: k }; }), sides);
interface Dressed { surface: Surface; color: string; slot?: number; glow?: number; bond: (p: V3) => Bond; /** Already in the pose with the arms spread. */ spread?: boolean; tint?: (p: V3, along: number) => V3 }
/** Strips become one part. */
function laid(b: Folk, strips: Strip[], o: Dressed): Part {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], joint: number[] = [], share: number[] = [], tints: V3[] = [];
  for (const s of strips) {
    const first = pos.length / 3; idx.push(...s.idx.map(i => i + first));
    for (let i = 0; i < s.pos.length; i += 3) {
      const from: V3 = [s.pos[i], s.pos[i + 1], s.pos[i + 2]], look: V3 = [s.nor[i], s.nor[i + 1], s.nor[i + 2]], bond = o.bond(from), [p, g] = o.spread ? [from, look] : b.spread(from, look, bond), t = tie(bond);
      pos.push(...p); nor.push(...g); joint.push(...t.joint); share.push(...t.share.map(v => v / 255)); tints.push(o.tint?.(from, s.along[i / 3]) ?? rgb(o.color));
    }
  }
  const skin: Skin = { pos: Float32Array.from(pos), nor: Float32Array.from(nor), uv: new Float32Array((pos.length / 3) * 2), idx: Uint32Array.from(idx), joint: Uint8Array.from(joint), share: Float32Array.from(share) };
  return { skin, surface: o.surface, color: o.color, slot: o.slot, glow: o.glow, tint: (_p, _n, i) => tints[i] };
}
/** The bones that the body, or the clothes on it, would give to a point of the pose with the arms spread. */
const like = (b: Folk) => (p: V3): Bond => { const w = b.weigh(p); return w.joint.map((j, k): Bond[number] => [BONES[j], w.share[k] / 255]); };

// ---- clothes ----------------------------------------------------------------------------------------------------------------
/** A garment cut in rings: at each height half its width, and how far it comes forward and goes back. From the top down. */
type Ring = [y: number, side: number, front: number, behind: number];
interface Gown { /** Distance to the plain cut. */ d: Distance; /** A point on it: at a height, an angle (0 in front, 90 on the left) and so far away from it. */ on: (y: number, degrees: number, out?: number) => V3; top: number; hem: number }
function gown(rings: Ring[], square = 2.25): Gown {
  const N = 160, top = rings[0][0], hem = rings[rings.length - 1][0];
  const plain = (y: number, c: number): number => { let i = 1; while (i < rings.length - 1 && y < rings[i][0]) i++; const [a, b] = [rings[i - 1], rings[i]]; return mix(a[c], b[c], clamp((y - a[0]) / (b[0] - a[0]))); };
  // the corners between the rings are rounded off
  const table = [1, 2, 3].map(c => Float64Array.from({ length: N + 1 }, (_, i) => { const y = mix(top, hem, i / N); let sum = 0; for (let k = -3; k <= 3; k++) sum += plain(clamp(y + k * 0.022, hem, top), c); return sum / 7; }));
  const read = (y: number, c: number): number => { const u = clamp((top - y) / (top - hem)) * N, i = min(N - 1, floor(u)); return mix(table[c][i], table[c][i + 1], u - i); };
  const cut = (y: number): [side: number, deep: number, mid: number] => { const f = read(y, 1), r = read(y, 2); return [read(y, 0), (f - r) / 2, (f + r) / 2]; };
  return {
    top, hem,
    d: (x, y, z) => { const [side, deep, mid] = cut(y), w = z - mid, r = hypot(x, w), oval = (abs(x / side) ** square + abs(w / deep) ** square) ** (1 / square) || 1e-6; return (r - r / oval) * 0.92; },
    on: (y, degrees, out = 0) => { const a = (degrees * PI) / 180, [side, deep, mid] = cut(y), r = 1 / (abs(sin(a) / side) ** square + abs(cos(a) / deep) ** square) ** (1 / square) + out; return [sin(a) * r, y, mid + cos(a) * r]; },
  };
}
/** Cloth that hangs free from the hips: it swings with the thighs and trails a little behind the shins. `split` is how gradually it goes over from
 *  one leg to the other in front: too sharp, and the cloth shears so much in a long step that the light on it is wrong. */
const swaying = (o: { from: number; follow?: number; near?: number; split?: number; tail?: number }): Shaped['hang'] => (p, own, b) => {
  const knee = b.joint('calf_l')[1], { follow = 0.94, near = 0.022, split = 0.12, tail = 0.15 } = o, free = ease(o.from, o.from - 0.14, p[1]) * ease(near, near + 0.02, b.distance(...p));
  if (free <= 0) return own;
  const behind = ease(0.03, -0.1, p[2]), legs = ease(o.from, o.from - 0.24, p[1]) * mix(follow, max(follow, 0.95), behind), half2 = mix(split, min(split, tail), behind), left = ease(-half2, half2, p[0]);
  // in front the cloth hangs from the knee; behind, the calf pushes it back
  const shin = ease(knee + 0.12, knee - 0.24, p[1]) * mix(0.82, 0.3, ease(-0.1, 0.08, p[2]));
  const out: Bond = own.map(([n, w]) => [n, w * (1 - free)]);
  out.push(['pelvis', free * (1 - legs)]);
  for (const [s, v] of [['l', left], ['r', 1 - left]] as const) out.push([`thigh_${s}`, free * legs * v * (1 - shin)], [`calf_${s}`, free * legs * v * shin]);
  return out;
};
/** Wide cloth over a shoulder turns with the arm little by little, or it creases like paper. */
const eased = (then?: Shaped['hang']): Shaped['hang'] => (p, own, b) => {
  const s = b.joint('upperarm_l'), x = abs(p[0]) - s[0], y = p[1] - s[1], side = p[0] > 0 ? 'l' : 'r', here = ease(-0.13, -0.08, x) * ease(0.24, 0.17, x) * ease(-0.24, -0.16, y);
  let bond = own;
  if (here > 0) {
    const arm = ease(-0.08, 0.115, x + 0.3 * y), rest = (1 - arm) * 0.55 * ease(-0.12, 0.02, x);
    bond = own.map(([n, w]): Bond[number] => [n, w * (1 - here)]); bond.push([`upperarm_${side}`, here * arm], [`clavicle_${side}`, here * rest], ['spine_03', here * (1 - arm - rest)]);
  }
  return then ? then(p, bond, b) : bond;
};
const HAND = new Set(BONES.map((n, i) => (/^(hand|thumb|index|middle|ring|pinky)_/.test(n) ? i : -1)).filter(i => i >= 0));
/** Bare hands. `tint` colours them from the wrist (0) to the fingertips (1), on top of the colour of the skin. */
function hands(b: Folk, surface: Surface, tint: (t: number, p: V3, n: V3) => V3, tris = 1900): Part {
  const s = keep(b.skin, i => shareOf(b.skin, i, HAND) > 0.4), from = b.joint('hand_l')[0], tip = b.joint('middle_03_l')[0] + 0.025, pos = s.pos.slice();
  for (let i = 0; i < pos.length; i += 3) { const x = abs(pos[i]); if (x > from) pos[i] = Math.sign(pos[i]) * (from + (x - from) * b.fingers); }
  const idx = MeshoptSimplifier.simplify(weld(pos, s.idx), pos, 3, tris * 3, 0.05, [])[0], skin = keep({ ...s, pos, idx }, () => true);
  return { skin: { ...skin, nor: normals(skin) }, surface, color: '#ffffff', slot: 1, tint: (p, n) => tint(clamp((abs(p[0]) - from) / (tip - from)), p, n) };
}

// ---- the Colloquy ----------------------------------------------------------------------------------------------------------
/** One mind in eleven million bodies. Tall, stooping, narrow; they carry their long heads as if somebody had just asked them something. */
const scholarBody = (): Folk => new Folk(
  { base: 'male', tall: 2.02, hands: 1.0, feet: 0.95, shoulders: 0.72, hips: 0.84, trunk: 0.76, limbs: 0.7, arms: 1.08, legs: 1.1, neck: 0.75 },
  { fingers: 1.22, carry: { Head: [0, 0.135, 0.135] }, hang: eased(swaying({ from: 1.24, split: 0.28, follow: 0.82 })), bend: sloping(0.32) },
);
/** Slender upper arms, so that the shoulders slope. In the space of the source body, before it gets its own measures. */
const sloping = (much: number) => ([x, y, z]: P): P => {
  const ax = abs(x), k = 1 - much * ease(0.14, 0.2, ax) * ease(0.46, 0.3, ax) * ease(1.28, 1.34, y);
  return [x, 1.468 + (y - 1.468) * k, -0.064 + (z + 0.064) * k];
};
/** What makes one scholar different from another. */
interface Scholar {
  /** How far the upper lid is open, how high the inner ends of the brows are. */ open: number; worry: number; smile: number;
  /** Do the relays speak to this one? Then the row of small places on the forehead has light in it. */ linked: boolean;
  /** How many years show. */ years: number; seed: number;
}
/** Pale skin rises up the forehead in a pointed arch: half its width at a height. */
const arch = (y: number): number => 0.076 * max(0, 1 - max(0, (y - 0.1) / 0.2) ** 1.5) ** 0.8;

function scholarHead(b: Folk, o: Scholar): { parts: Part[]; /** Where the threads come in, on the left. */ nodes: V3[] } {
  const eye: Eye = { at: [0.0385, 0.081, 0.0605], r: 0.0315, out: 12, up: 0, tilt: 6, wide: 0.0282, high: 0.0148 * o.open, low: 0.0128, iris: 0.0188, pupil: 1.3, lid: 0.0038, lean: -0.12 };
  const mouth = new Mouth({ y: -0.037, wide: 0.0305, smile: 0.0066 * o.smile, z: 0.1085, deep: 0.03, hinge: 0.012, throat: -0.125 }), m = mouth;
  const skull = blend(0.06,
    move(turn(ellipsoid(0.0715, 0.14, 0.098), 21), 0, 0.17, 0.002),
    move(ellipsoid(0.0605, 0.098, 0.062), 0, 0.045, 0.018),
    move(ellipsoid(0.0365, 0.062, 0.046), 0, -0.024, 0.047),
    move(ellipsoid(0.0165, 0.0155, 0.016), 0, -0.0755, 0.0775),
    ...pair(s => limb([s * 0.044, 0.018, -0.002], [s * 0.011, -0.068, 0.066], 0.017, 0.011)),
  );
  // one long line from the forehead to the tip of the nose
  const nose = blend(0.012, limb([0, 0.13, 0.0835], [0, 0.05, 0.1005], 0.0095, 0.0085), limb([0, 0.05, 0.1005], [0, 0.0015, 0.1145], 0.0085, 0.0092), ...pair(s => move(ellipsoid(0.0068, 0.0075, 0.0095), s * 0.0098, 0.0005, 0.1035)));
  // the rim of bone that the eyes lie in
  const rim = blend(0.016, ...pair(s => blend(0.014,
    limb([s * 0.009, 0.119 + 0.005 * o.worry, 0.0865], [s * 0.041, 0.1235, 0.0815], 0.009, 0.01),
    limb([s * 0.041, 0.1235, 0.0815], [s * 0.069, 0.104, 0.046], 0.01, 0.0112),
    limb([s * 0.069, 0.104, 0.046], [s * 0.0655, 0.06, 0.04], 0.0112, 0.0125),
    limb([s * 0.0655, 0.06, 0.04], [s * 0.042, 0.033, 0.064], 0.0125, 0.0145),
  )));
  const neck = blend(0.05, limb([0, 0.07, -0.035], [0, -0.06, -0.075], 0.056, 0.044), limb([0, -0.06, -0.075], [0, -0.26, -0.215], 0.044, 0.056));
  const solid = blend(0.022, blend(0.034, blend(0.03, skull, rim), neck), nose);
  const front = (z: number): number => ease(0.05, 0.085, z);
  /** An ear like a snail's house, lying flat against the skull. */
  const ear = (x: number, y: number, z: number): number => {
    const u = z + 0.034, v = y - 0.058, r = hypot(u, v * 0.92); if (r > 0.05 || abs(x) < 0.03) return 0;
    const turns = Math.log(max(r, 0.004) / 0.0105) / 0.8, a = atan2(v, -u) / (2 * PI), near = abs(turns - a - Math.round(turns - a));
    return ease(0.041, 0.031, r) * (0.0105 * mix(1, hill(near, 0.27), ease(0.006, 0.012, r)) - 0.003 * ease(0.012, 0.02, r) * hill(near - 0.5, 0.2));
  };
  const shut: Distance = (x, y, z) => {
    let d = solid.d(x, y, z); if (d > 0.03 || d < -0.03) return d * 0.9;
    const l = m.line(x), ax = abs(x), t = ax / 0.0265, f = front(z), [u, v, w] = seen(eye, x, y, z), under = opening(eye, u, v);
    // full small lips, the hollow below them, and the groove above them
    d -= f * (0.0036 * hill(y - l - 0.0052, 0.005) + 0.0044 * hill(y - l + 0.0062, 0.0056)) * clamp(1.12 - t ** 2.2);
    d += f * (0.0034 * hill(y - l + 0.0205, 0.0062) * hill(x, 0.018) + 0.0016 * hill(x, 0.0036) * ease(l + 0.003, l + 0.009, y) * ease(-0.008, -0.016, y));
    d += f * 0.0016 * hill(hypot(ax - 0.0315, (y - l - 0.0005) * 0.8), 0.007);
    // the fold from the nose past the corner of the mouth, and the soft bag under the eye
    d += f * o.years * 0.0021 * hill(ax - 0.0175 - 0.4 * (0.002 - y) + 3 * (y + 0.02) ** 2, 0.0048) * ease(-0.05, -0.032, y) * ease(0.014, 0.001, y);
    d += o.years * (0.0024 * hill(under + 0.015, 0.0034) - 0.0012 * hill(under + 0.0098, 0.0036)) * ease(0.002, -0.006, v) * ease(0.026, 0.017, abs(u)) * +(w > 0);
    // nostrils, on the underside
    d += 0.0055 * hill(hypot((ax - 0.0075) / 1.1, (y + 0.0062) / 0.8, (z - 0.1105) / 2), 0.0034);
    // two long furrows run over the skull, from the brows to the neck; the space between them is a low ridge
    const high = min(1, ease(0.13, 0.18, y) + (1 - ease(-0.05, -0.02, z)) * ease(0.03, 0.09, y));
    d += high * (0.0034 * hill(ax - 0.022 - 0.06 * max(0, 0.22 - y) * f, 0.009) - 0.0018 * hill(x, 0.013));
    // folds where the neck bends
    d += 0.0017 * ease(0, 0.5, sin((y - z * 0.35) * 210 + 0.6 * noise(x * 20, y * 9, 3))) * ease(-0.05, -0.09, y) * ease(-0.24, -0.18, y) * ease(0.02, -0.03, z);
    return (d - ear(x, y, z)) * 0.86;
  };
  const paint = (x: number, y: number, z: number, k: Mat): void => {
    const [u, v, w] = seen(eye, x, y, z), lids = w > 0 ? opening(eye, u, v) : -1, ax = abs(x), l = m.line(x), n = noise(x * 40 + o.seed, y * 40, z * 40);
    stain(k, '#fffaf2', 0.5 * ease(0.03, -0.05, y - (z - 0.08) * 0.8));
    // dark skin lies over the skull like a cape and runs down the back of the neck
    const side = y - mix(0.112, -0.42, ease(0.03, -0.13, z - 0.35 * min(0, y + 0.02)) ** 1.5), edge = min((ax - arch(y)) * (z > -0.02 ? 1 : 9) + 0.0004 / max(0.02, z + 0.03), side) + 0.0035 * n;
    const dark = z < -0.02 ? ease(-0.004, 0.005, side + 0.0035 * n) : ease(-0.0035, 0.0045, edge);
    stain(k, '#626c96', 0.84 * dark);
    stain(k, '#49517b', 0.6 * dark * ease(0.02, 0.08, z < -0.02 ? side : edge));
    // marks where others have eyebrows
    const bx = (ax - 0.0395) / 0.0265, by = y - 0.1275 - 0.0072 * o.worry * (-bx * 0.8) + 0.006 * bx * bx;
    stain(k, '#3b4268', 0.9 * ease(1.05, 0.7, abs(bx)) * hill(by, 0.0048) * front(z + 0.03));
    // a warm shade round the eyes, on the nose and on the lips
    stain(k, '#bf98a8', 0.45 * hill(lids + 0.005, 0.01) + 0.6 * front(z) * hill(y - l, 0.0085) * ease(0.03, 0.02, ax) + 0.4 * ease(0.1, 0.118, z) * hill(y, 0.014));
    stain(k, '#34344e', 0.92 * hill(lids - 0.0005, 0.0021));
    const wet = m.inside(x, y, z); if (wet > -0.0016) { stain(k, '#33202a', ease(0.112, 0.104, z + 0.3 * ax)); if (z < 0.101 - 0.3 * ax) hollow(k); }
  };
  // small places along the edge of the arch, where the threads of the relays come in
  const onSkull = (y: number, degrees: number): V3 => {
    const a = (degrees * PI) / 180; let r = 0.14;
    for (let i = 0; i < 90; i++) { const d = shut(sin(a) * r, y, cos(a) * r); if (d < 0.0004) break; r -= max(0.0006, d); }
    return [sin(a) * r, y, cos(a) * r];
  };
  const places = [0, 1, 2, 3, 4].map((i): V3 => { const y = 0.147 + i * 0.0265, side = arch(y) + 0.0055; let a = 4; while (a < 74 && onSkull(y, a)[0] < side) a += 2; return onSkull(y, a); });
  const nodes = union(...places.flatMap(([x, y, z], i) => pair(s => {
    const r = 0.0049 - i * 0.00055, lens = move(turn(ellipsoid(r * 0.78, r * 1.25, r * 0.7), 0, s * 34, s * 20), s * x, y, z);
    return o.linked ? lit(lens, '#9fd6ff', 0.5) : dye(lens, 'glassy', '#2b3148');
  })));
  const parts = headOn(b, {
    solid: shut, paint, eye, mouth, surface: 'plaster', color: '#f2f3f5', size: 0.93, res: 0.0025, tris: 6200, box: [[-0.1, -0.27, -0.29], [0.1, 0.33, 0.14]],
    neck: [[0, -0.05, -0.06], [0, -0.24, -0.2]], extra: { shape: nodes, res: 0.0016, tris: 320, box: [[-0.09, 0.13, -0.02], [0.09, 0.28, 0.11]] },
  });
  return { parts, nodes: places.map(p => add(b.at('Head'), p, 0.93)) };
}

/** Pale cloth, cut high at the waist, with sleeves like bells. Standing at ease the legs spread it wider than it is here. */
const SCHOLAR_CUT: Ring[] = [
  [1.68, 0.168, 0.108, -0.14], [1.56, 0.15, 0.12, -0.138], [1.44, 0.135, 0.114, -0.116], [1.32, 0.145, 0.116, -0.126], [1.18, 0.168, 0.126, -0.15],
  [1.0, 0.184, 0.142, -0.168], [0.7, 0.206, 0.172, -0.206], [0.4, 0.23, 0.202, -0.252], [0.115, 0.25, 0.228, -0.286],
];
const IVORY = '#e4decd', MIST = '#9ba9bf', SLATE = '#525c88', NIGHT = '#2f3652', INSIDE = '#141828', ORANGE = '#e0762f';
interface Robe { layers: Layer[]; parts: Part[]; /** The outside of it, for whatever is worn on top. */ d: Distance; /** Where the masts stand on the yoke, when standing at ease. */ feet: V3[] }
/** `under` leaves out what a jacket would hide. */
function scholarRobe(b: Folk, g: Gown, ribs: (y: number, degrees: number) => number, under = false): Robe {
  const [shoulder, elbow, wrist] = ['upperarm_l', 'lowerarm_l', 'hand_l'].map(n => b.joint(n)), cuff = wrist[0] + 0.05, neck = b.joint('neck_01'), ankle = b.joint('foot_l');
  const upper = cloth(b, 0.017, both(above(1.5), below(neck[1] + (under ? -0.03 : 0.03)), inside(0.4)), { drape: 0.036, loose: x => -0.026 * ease(0.2, 0.4, abs(x)) });
  /** A sleeve: narrow at the shoulder, a bell at the hand. Negative inside; `more` makes it wider. */
  const sleeve = (x: number, y: number, z: number, more = 0): number => {
    const bell = ease(elbow[0] - 0.05, cuff, x) ** 1.4, r = mix(0.047, 0.05, ease(shoulder[0], elbow[0], x)) + 0.05 * bell + more;
    const Y = y - shoulder[1] + 0.024 * bell, Z = z - mix(shoulder[2], elbow[2], ease(shoulder[0], elbow[0], x)) + 0.012 * bell, tube = (hypot(Y / (1 + 0.25 * bell), Z) - r) * 0.86;
    return x > elbow[0] + 0.12 || tube > 0.03 ? tube : melt(tube, b.distance(x, y, z) - 0.012 - more, 0.02);
  };
  const bends = foldDepth([
    { at: [elbow[0], elbow[1], elbow[2]], reach: 0.1, deep: 0.013, along: 'x', fine: 27 }, { at: [shoulder[0] + 0.05, shoulder[1] - 0.03, shoulder[2] + 0.03], reach: 0.09, deep: 0.007, along: 'x', fine: 16 },
    { at: [0.1, 1.56, 0.06], reach: 0.1, deep: 0.008, along: 'x', fine: 15 }, { at: [0.08, 1.5, -0.1], reach: 0.13, deep: 0.009, along: 'y', fine: 17 },
  ], 6);
  const crumple = (x: number, y: number, z: number): number => bends(x, y, z) + (0.004 * noise(x * 21, y * 7, z * 7) + 0.0045 * ease(0.35, 0.8, abs(noise(x * 13, y * 3 + 7, z * 3)))) * ease(cuff - 0.1, cuff - 0.24, x);
  /** The skirt with its flutes, which begin at the waist and open towards the hem. */
  const skirt = (x: number, y: number, z: number): number => {
    const a = atan2(x, z + 0.02), low = ease(1.42, g.hem, y), flute = abs(sin(a * 5.5 + 1.2 * noise(a * 1.3 + 4, y * 1.1, 2) + 0.4));
    return g.d(x, y, z) - (0.003 + 0.013 * low) * (flute - 0.6) - 0.003 * noise(a * 3, y * 7, 5) * ease(1.6, 1.4, y);
  };
  // the front is wrapped, left over right, and leaves a narrow V open under the throat
  const left = (y: number): number => 0.004 + 0.36 * (y - 1.6) - 0.1 * ease(1.62, 1.44, y), right = (y: number): number => -0.004 - 0.34 * (y - 1.6);
  const open = (x: number, y: number, z: number): number => (z < 0 || under ? -1 : min(left(y) - x, x - right(y)));
  const shape = field((X, y, z) => {
    const x = abs(X), arm = max(sleeve(x, y, z) - crumple(x, y, z), x - cuff, 0.17 - x);
    const trunk = melt(melt(upper.d(X, y, z), arm, 0.055), max(skirt(X, y, z) - (y > 1.42 ? bends(X, y, z) : 0), y - g.top), 0.045) + 0.007 * ease(-0.004, 0.006, open(X, y, z));
    if (trunk > 0.05) return trunk * 0.8;
    // hollow at the hem and in the sleeves
    const below2 = max(skirt(X, y, z) + 0.016, y - 0.4), hole = max(sleeve(x, y, z, -0.0165), cuff - 0.14 - x);
    return carve(carve(max(trunk, g.hem - y), -below2, 0.004), -hole, 0.004) * 0.8;
  }, [0, 0.95, 0, 1.15]);
  const painted = tinted(dye(shape, 'cloth', '#b4bdca', { vary: 0.06 }), (X, y, z, o) => {
    const degrees = (atan2(X, z) * 180) / PI, x = abs(X);
    if (x > 0.36) { if (sleeve(x, y, z, -0.009) < 0) stain(o, INSIDE, 0.97); else stain(o, MIST, 0.7 * ease(0.55, 0.85, x)); return; }
    stain(o, MIST, 0.9 * ease(1.35, 0.5, y)); stain(o, '#8793ad', 0.8 * ease(0.6, 0.14, y));
    if (y < 1.45) stain(o, '#5b6482', 0.4 * hill(ribs(y, degrees), 0.024)); // the shade of the ribs
    if (y < 0.44 && skirt(X, y, z) < -0.009) stain(o, INSIDE, 0.97);
    if (open(X, y, z) > 0.002) stain(o, NIGHT, 1);
  });
  /** A band along an edge of the wrap: a point on the cloth for every height. */
  const lapel = (edge: (y: number) => number, from: number, to: number): Strip => strip(Array.from({ length: 23 }, (_, k): Step => {
    const y = mix(from, to, k / 22), x = edge(y), on = (X: number, Y: number): V3 => { let z = 0.2; for (let n = 0; n < 60 && z > -0.02; n++) { const d = shape.d(X, Y, z); if (d < 0.0006) break; z -= max(0.0006, d); } return [X, Y, z]; };
    const at = on(x, y), up = unit(cross(add(on(x + 0.012, y), at, -1), add(on(x, y + 0.012), at, -1)));
    return { at: add(at, up, 0.002), up, wide: 0.0115, thick: 0.0058 };
  }), 6);
  const lapels = [lapel(y => right(y) - 0.004, 1.612, neck[1] - 0.03), lapel(y => left(y) + 0.004, 1.43, neck[1] - 0.03)];
  // the piece on the back that carries the masts
  const crescent = (a: number): number => 0.118 + 0.02 * hill(a, 0.7), yoke = field((x, y, z) => {
    const h = neck[1] + 0.02 - y, r = hypot(x * 0.84, h), a = abs(atan2(x * 0.84, h)), wide = 0.021 * sqrt(max(0, 1 - (a / 1.36) ** 4)) - 0.004 * +(a > 1.36);
    return carve(abs(shape.d(x, y, z)) - 0.0085, max(abs(r - crescent(a)) - wide, z + 0.05), 0.005) * 0.8;
  }, [0, neck[1] - 0.06, -0.1, 0.24]);
  const feet = [-3, -2, -1, 0, 1, 2, 3].map((i): V3 => {
    const a = i * 0.43, r = crescent(abs(a)), x = (sin(a) * r) / 0.84, y = neck[1] + 0.02 - cos(a) * r; let z = -0.3;
    for (let n = 0; n < 60 && z < 0; n++) { const d = shape.d(x, y, z); if (d < 0.0006) break; z += max(0.0006, d); }
    return b.stood('spine_03', [x, y, z]);
  });
  const sash = field((x, y, z) => { const w = 0.0055 * sin((y - 1.36) * 230 + 2.2 * sin(atan2(x, z) * 2)); return max(abs(g.d(x, y, z) - 0.012) - 0.0075 - w * 0.5, abs(y - 1.395 - 0.03 * (x / 0.14)) - 0.046) * 0.75; }, [0, 1.4, 0, 0.25]);
  // borders, meshed by themselves so that their edges are clean
  const hem = field((x, y, z) => max(abs(skirt(x, y, z) + 0.0065) - 0.0125, abs(y - g.hem - 0.021) - 0.024) * 0.8, [0, g.hem, 0, 0.4]);
  const line = field((x, y, z) => max(abs(skirt(x, y, z) - 0.0005) - 0.0045, abs(y - g.hem - 0.062) - 0.0065) * 0.8, [0, g.hem, 0, 0.4]);
  const cuffs = field((x, y, z) => max(abs(sleeve(abs(x), y, z) + 0.0065) - 0.0118, abs(abs(x) - cuff + 0.0135) - 0.0165) * 0.8, [0, shoulder[1], 0, 1.1]);
  const boots = cloth(b, 0.013, both(below(0.3), above(0.008)), { drape: 0.016, folds: [{ at: [ankle[0], ankle[1] + 0.05, ankle[2]], reach: 0.09, deep: 0.01, along: 'y', fine: 30 }] });
  const layers: Layer[] = [
    { shape: painted, tris: under ? 4000 : 4800, res: 0.0066 }, ...(under ? [] : [{ shape: dye(yoke, 'plaster', IVORY), tris: 420, res: 0.0048 }]),
    { shape: union(dye(hem, 'cloth', SLATE), dye(line, 'cloth', IVORY)), tris: 900, res: 0.0058 },
    { shape: dye(cuffs, 'cloth', SLATE), tris: 640, res: 0.0048 },
    ...(under ? [] : [{ shape: dye(sash, 'cloth', SLATE), tris: 620, res: 0.006 }]),
    { shape: dye(boots, 'cloth', '#454b66'), tris: 700 }, { shape: dye(plate(b, 0.017, below(0.022), 0.004), 'leather', '#2b2d3a'), tris: 220 },
  ];
  return { layers, parts: under ? [] : [laid(b, lapels, { surface: 'cloth', color: SLATE, bond: like(b), spread: true })], d: shape.d, feet };
}
/** Ribs wind up round the robe like the lines of a whelk: how far a point is from the nearest one, and the ribs themselves. */
const RIBS = 5, winding = (y: number): number => 1.75 * ease(-0.5, 1.75, y);
/** `mended`: one of them has been broken, and somebody has put orange tape round it. */
function scholarRibs(b: Folk, g: Gown, mended = false): { near: (y: number, degrees: number) => number; parts: Part[] } {
  const low = g.hem + 0.09, high = 1.375, radius = (y: number): number => abs(g.on(y, 90)[0]);
  const near = (y: number, degrees: number): number => {
    const f = (degrees / 360 - winding(y)) * RIBS, off = abs(f - Math.round(f)) / RIBS, slope = (winding(y + 0.01) - winding(y - 0.01)) / 0.02;
    return y < low - 0.03 ? 1 : (off * 2 * PI * radius(y)) / hypot(1, slope * 2 * PI * radius(y));
  };
  const ribs = Array.from({ length: RIBS }, (_, i) => strip(Array.from({ length: 39 }, (_, k): Step => {
    const t = k / 38, y = mix(low, high, t), a = (i / RIBS + winding(y)) * 360, at = g.on(y, a, 0.037 - 0.012 * ease(0.9, 1, t)), e = 1 - 0.72 * hill(t, 0.045) - 0.5 * hill(1 - t, 0.05);
    return { at, up: unit(add(g.on(y, a, 0.1), at, -1)), wide: mix(0.0155, 0.0112, t) * e, thick: 0.0056 * mix(0.6, 1, e) };
  }), 6));
  // small pegs keep them away from the cloth
  const pegs = Array.from({ length: RIBS * 5 }, (_, n) => { const y = mix(low + 0.04, high - 0.08, ((n % 5) + 0.5) / 5), a = (floor(n / 5) / RIBS + winding(y)) * 360; return cord([g.on(y, a, 0.002), g.on(y, a, 0.037)], 0.0056, 1, 1, 4); });
  const bond = like(b), ivory = rgb(IVORY), tape = rgb(ORANGE), TAPED = 0.6;
  const worn2 = (p: V3, t: number): V3 => { const k = 1 - 0.22 * ease(0.12, 0, t) - 0.07 * noise(p[0] * 30, p[1] * 30, p[2] * 30); return [ivory[0] * k, ivory[1] * k, ivory[2] * k]; };
  const roll = mended ? [strip(Array.from({ length: 6 }, (_, k): Step => {
    const t = TAPED + (k - 2.5) * 0.013, y = mix(low, high, t), a = winding(y) * 360, at = g.on(y, a, 0.037);
    return { at, up: unit(add(g.on(y, a, 0.1), at, -1)), wide: k % 5 ? 0.0155 : 0.012, thick: k % 5 ? 0.0085 : 0.005 };
  }), 8)] : [];
  return { near, parts: [laid(b, ribs, { surface: 'plaster', color: IVORY, bond, spread: true, tint: worn2 }), ...roll.map(r => laid(b, [r], { surface: 'cloth', color: ORANGE, bond, spread: true, tint: (_p, t) => { const k = 1 - 0.3 * hill(t - 0.5, 0.06); return [tape[0] * k, tape[1] * k, tape[2] * k]; } })), laid(b, pegs, { surface: 'plaster', color: '#cfcabb', bond, spread: true })] };
}
/** A collar like the bellows of an instrument, a yoke on the back, and out of that a fan of thin masts. */
function scholarCollar(b: Folk, feet: V3[]): Part[] {
  const root = b.at('neck_01'), head = b.at('Head'), foot: V3 = add(root, [0, -0.045, 0.008]), top3: V3 = add(root, [0, 0.062, 0.062]), way = unit(add(top3, foot, -1)), long = hypot(...add(top3, foot, -1)), chest = (): Bond => [['spine_03', 1]];
  const bellows = field((x, y, z) => {
    const q = add([x, y, z], foot, -1), h = q[0] * way[0] + q[1] * way[1] + q[2] * way[2], out = add(q, way, -h), r = hypot(out[0], out[1], out[2]), t = h / long;
    const fold = abs(sin(t * PI * 4.5)) ** 0.7, wide = mix(0.1, 0.0665, ease(0, 1, t)) + 0.0065 * fold;
    return max(abs(r - wide) - 0.0085, -h, h - long) * 0.75;
  }, [...root, 0.17]);
  const collar = tinted(dye(bellows, 'cloth', SLATE), (x, y, z, o) => { const h = (y - foot[1]) * way[1] + (z - foot[2]) * way[2]; stain(o, IVORY, ease(long - 0.017, long - 0.0135, h)); });
  const soft = worn(b, cast(collar, { res: 0.0042, tris: 1300, box: [add(root, [-0.14, -0.13, -0.14]), add(root, [0.14, 0.13, 0.15])], reach: 0.04 }), { bond: chest, shade: 0.75 });
  if (!feet.length) return soft;
  // seven masts; the ones at the sides lean out farther
  const mid: V3 = add(root, [0, -0.02, -0.02]), masts = feet.map((from, n) => {
    const i = n - 3, a = i * 0.36, out: V3 = [sin(a) * 1.05, 0, -cos(a)], tall = root[1] + 0.37 - 0.03 * abs(i) + 0.018 * (i % 2) - from[1], far = 0.03 + 0.025 * abs(i);
    return through([from, add(add(from, out, far * 0.5 + 0.022), [0, tall * 0.3, 0]), add(add(from, out, far * 1.3 + 0.024), [0, tall * 0.7, 0.012]), add(add(from, out, far * 1.6 + 0.01), [0, tall, 0.042])], 14);
  });
  const rods = masts.map(m => strip(m.map((at, k): Step => ({ at, up: unit(add(at, [head[0], at[1], head[2] + 0.02], -1)), wide: mix(0.0135, 0.0072, k / 14), thick: mix(0.0075, 0.0055, k / 14) })), 6));
  const cords = [6, 11].map((k, n) => cord(masts.map(m => m[k]), 0.0038 - n * 0.0006, 18, 1, 4));
  const tips = union(...masts.flatMap(m => [move(ellipsoid(0.0105, 0.0165, 0.0105), ...m[14]), move(ellipsoid(0.0125, 0.0095, 0.0125), ...m[0])]));
  const hard = worn(b, cast(tinted(dye(tips, 'plaster', '#8a96c4'), (_x, y, _z, o) => { if (y < mid[1] + 0.08) stain(o, SLATE, 1); }), { res: 0.004, tris: 620, box: [add(mid, [-0.3, -0.09, -0.24]), add(mid, [0.3, 0.44, 0.09])] }), { bond: chest });
  return [...soft, ...hard, laid(b, rods, { surface: 'plaster', color: IVORY, bond: chest }), laid(b, cords, { surface: 'cloth', color: SLATE, bond: chest })];
}
/** One relay: a weaver's shuttle no longer than a hand, with a spindle of light in it and a thin hoop round it. It points along +x. */
function relay(live: boolean): Shape {
  const hull = field((x, y, z) => { const t = clamp(1 - (x / 0.048) ** 2); return (hypot(y / 1.15, z) - 0.0128 * t ** 0.8 - 0.0006) * 0.8; }, [0, 0, 0, 0.05]);
  const shell = tinted(dye(field((x, y, z) => carve(max(hull.d(x, y, z), abs(x) - 0.047), 0.0058 - hypot(max(0, abs(x) - 0.013), y - 0.006), 0.002), hull.b), 'plaster', live ? '#e6e3d8' : '#a9a69c'), (x, _y, _z, o) => { stain(o, SLATE, ease(0.031, 0.034, abs(x))); });
  const spindle = limb([-0.0135, 0.0035, 0], [0.0135, 0.0035, 0], 0.0036), hoop = field((x, y, z) => hypot(hypot(y, z) - 0.0215, max(0, abs(x) - 0.0022)) - 0.0019, [0, 0, 0, 0.026]);
  const arms = union(limb([0, 0.012, 0], [0, 0.0215, 0], 0.0016), limb([0, -0.006, 0.0105], [0, -0.0108, 0.0186], 0.0016), limb([0, -0.006, -0.0105], [0, -0.0108, -0.0186], 0.0016));
  return union(shell, live ? lit(spindle, '#8fd0ff', 0.8) : dye(spindle, 'glassy', '#22283a'), dye(union(hoop, arms), 'hull', live ? '#6d7690' : '#5a5f6c'));
}
/** Six relays in a loose ring round the head. Threads of light run from one to the next, and from each to the forehead. */
function relays(b: Folk, nodes: V3[]): Part[] {
  const mid = add(b.at('Head'), [0, 0.165, -0.012]), bond = (): Bond => [['neck_01', 0.75], ['spine_03', 0.25]], out: Part[] = [];
  const spots = [54, 101, 150, 203, 252, 300].map((a, i) => { const r = 0.272 + [0.012, -0.012, 0.03, 0, 0.022, -0.004][i], q = (a * PI) / 180, y = [0.002, 0.05, 0.018, 0.075, 0.012, 0.055][i]; return { a, at: add(mid, [sin(q) * r, y - 0.05 * cos(q), cos(q) * r]), roll: [14, -22, 30, -12, 18, -30][i], pitch: [6, -9, 4, 10, -6, 8][i] }; });
  for (const p of spots) out.push(...worn(b, cast(move(turn(turn(grow(relay(true), 1.32), p.roll, 0, p.pitch), 0, p.a, 0), ...p.at), { res: 0.0028, tris: 210, box: [add(p.at, [-0.07, -0.04, -0.07]), add(p.at, [0.07, 0.04, 0.07])] }), { bond }));
  const ring = spots.slice(1).map((n, i) => { const p = spots[i], q = (((p.a + n.a) / 2) * PI) / 180, m: V3 = [mid[0] + sin(q) * 0.285, (p.at[1] + n.at[1]) / 2 - 0.022, mid[2] + cos(q) * 0.285]; return cord([p.at, m, n.at], 0.0027, 9, 1, 4); });
  const inward = spots.map((p, i) => { const [x, y, z] = nodes[[1, 2, 4, 4, 2, 1][i]], end: V3 = [p.at[0] > 0 ? x : -x, y, z], m = add([(p.at[0] + end[0]) / 2, (p.at[1] + end[1]) / 2, (p.at[2] + end[2]) / 2], [0, 0.03, 0]); return cord([p.at, m, end], 0.0023, 8, 0.5, 4); });
  return [...out, laid(b, [...ring, ...inward], { surface: 'plaster', color: '#8fd0ff', glow: 0.7, bond })];
}
function scholar(): Made {
  const body = scholarBody(), g = gown(SCHOLAR_CUT), ribs = scholarRibs(body, g), robe = scholarRobe(body, g, ribs.near);
  const head = scholarHead(body, { open: 0.9, worry: 0.6, smile: 1, linked: true, years: 1, seed: 1 });
  return {
    body, layers: robe.layers, look: { 1: '#a9b6c8', 6: '#a5602f' },
    parts: [...head.parts, ...robe.parts, ...ribs.parts, ...scholarCollar(body, robe.feet), ...relays(body, head.nodes), hands(body, 'plaster', slateFingers)],
  };
}
/** Dark fingertips, and a paler palm. */
const slateFingers = (t: number, _p: V3, n: V3): V3 => { const k = ease(0.35, 0.95, t) * 0.8, pale: V3 = n[1] < 0 ? [0.98, 0.96, 0.94] : [0.93, 0.94, 0.96], c = rgb('#626c96'); return [mix(pale[0], c[0], k), mix(pale[1], c[1], k), mix(pale[2], c[2], k)]; };

// ---- Remainder ---------------------------------------------------------------------------------------------------------------
/** A distance that takes long to work out, measured once on a grid. */
function gridded(d: Distance, [lo, hi]: Box, cell: number): Distance {
  const [nx, ny, nz] = [0, 1, 2].map(k => ceil((hi[k] - lo[k]) / cell) + 1), v = new Float32Array(nx * ny * nz);
  for (let k = 0, o = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, o++) v[o] = d(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  return (x, y, z) => {
    const p = [clamp((x - lo[0]) / cell, 0, nx - 1.001), clamp((y - lo[1]) / cell, 0, ny - 1.001), clamp((z - lo[2]) / cell, 0, nz - 1.001)], [i, j, k] = p.map(floor), [a, b, c] = [p[0] - i, p[1] - j, p[2] - k], o = (k * ny + j) * nx + i, Z = nx * ny;
    const face = (q: number): number => mix(mix(v[q], v[q + 1], a), mix(v[q + nx], v[q + nx + 1], a), b);
    return mix(face(o), face(o + Z), c);
  };
}
const COAT = { slot: 3 }, TRIM = { slot: 4 }, DARK = '#363d44', RUBBER = '#2a2e32', FRAME = '#5a646b', CYAN = '#7fe6e0';
/** Our field jacket, made for somebody with shorter arms. The same pieces as in people.ts, cut to lie over a robe; it is open at the throat. */
function borrowedJacket(b: Folk, robe: Distance): Layer[] {
  const [neck, chest, shoulder, elbow] = ['neck_01', 'spine_03', 'upperarm_l', 'lowerarm_l'].map(n => b.joint(n)), hem = 1.245, end = elbow[0] + 0.13, zip = chest[1] + 0.055, front3 = 0.03;
  const over = Object.assign(Object.create(b) as Folk, { distance: gridded(robe, [[-0.8, hem - 0.08, -0.26], [0.8, neck[1] + 0.12, 0.24]], 0.009) }), L: Layer[] = [];
  const soft = (shape: Shape, tris: number, res?: number): void => { L.push({ shape, tris, res }); }, hard = (shape: Shape, on: string, tris: number, res = 0.0042): void => { L.push({ shape, on, tris, res }); };
  const sides = (make: (s: number) => Shape, on: string, tris: number, res?: number): void => { for (const s of [1, -1]) hard(make(s), `${on}_${s > 0 ? 'l' : 'r'}`, tris, res); };
  const area = (d: Distance): Shape => field(d, [0, 0.9, 0, 3]), side = (s: number): Shape => half([-s, 0, 0], 0);
  const folds: Fold[] = [
    { at: [elbow[0], elbow[1] - 0.01, elbow[2]], reach: 0.1, deep: 0.013, along: 'x', fine: 30 }, { at: [shoulder[0] + 0.07, shoulder[1] - 0.04, shoulder[2] + 0.02], reach: 0.1, deep: 0.01, along: 'x', fine: 24 },
    { at: [0.07, hem + 0.12, 0.09], reach: 0.14, deep: 0.011, along: 'y', fine: 23 }, { at: [0.07, hem + 0.12, -0.1], reach: 0.14, deep: 0.011, along: 'y', fine: 23 },
  ];
  /** Open at the throat: half the width of the gap at a height. */
  const gap = area((x, y, z) => (z < 0 ? -1 : 0.012 + 0.42 * (y - zip) - abs(x)));
  const bulge = (v: number, at: number, reach: number, by: number): number => by * hill(v - at, reach);
  soft(dye(cloth(over, 0.012, both(above(hem), inside(end), below(neck[1] + 0.02), gap), { folds, seed: 5, drape: 0.02, loose: (x, y) => (abs(x) < shoulder[0] ? bulge(y, hem + 0.05, 0.05, 0.01) : bulge(abs(x), end - 0.04, 0.03, 0.006)) }), 'cloth', '#ececec', COAT), 2900);
  // the collar stands away from the neck and is folded open
  const stand = area((x, y, z) => { const h = y - neck[1] + 0.03 - 0.25 * (z + 0.04), r = hypot(x, (z + 0.025) * 0.94), a = abs(atan2(x, z + 0.025)); return carve(carve(abs(r - 0.112 - 0.3 * max(0, h)) - 0.0092, abs(h - 0.022) - 0.042, 0.008), (0.6 + 1.5 * max(0, h) - a) * 0.11, 0.008) * 0.8; });
  soft(dye(stand, 'cloth', '#ececec', COAT), 520, 0.0045);
  soft(dye(plate(over, 0.0195, band(hem - 0.022, hem + 0.012), 0.005), 'cloth', DARK), 420, 0.006); soft(dye(plate(over, 0.0195, sleeve(end - 0.022, end + 0.006), 0.005), 'cloth', DARK), 380, 0.006);
  soft(dye(plate(over, 0.0215, both(inside(0.008), band(hem + 0.01, zip), front(front3)), 0.003), 'hull', '#8b959c'), 220, 0.0036);
  soft(dye(plate(over, 0.0225, both(above(chest[1] + 0.085), area(x => 0.075 - abs(x)), sleeve(0.075, shoulder[0] + 0.004), below(neck[1] - 0.01), gap), 0.006), 'cloth', '#d8d8d8', TRIM), 700, 0.006);
  // plates on the shoulders
  const round = area((x, _y, z) => (hypot((abs(x) - shoulder[0] - 0.048) / 0.052, (z - shoulder[2] - 0.004) / 0.056) - 1) * 0.052);
  sides(s => union(
    dye(both(plate(over, 0.032, both(side(s), above(shoulder[1] - 0.004)), 0.01), round), 'hull', FRAME),
    dye(both(plate(over, 0.0345, both(side(s), above(shoulder[1]), sleeve(shoulder[0] + 0.04, shoulder[0] + 0.056)), 0.004), round), 'plaster', '#f0f0ee', TRIM),
  ), 'upperarm', 270, 0.005);
  // the harness and the unit that keeps you alive
  const strapAt = (s: number): Shape => plate(over, 0.0265, both(side(s), area((x, y) => max(abs(abs(x) - 0.066 - 0.12 * max(0, y - chest[1] + 0.05)) - 0.015, chest[1] - 0.05 - y)), below(neck[1] - 0.004)), 0.005), unitAt = chest[1] - 0.035;
  soft(dye(union(strapAt(1), strapAt(-1)), 'leather', DARK), 480, 0.0055); soft(dye(plate(over, 0.0255, both(band(chest[1] - 0.07, chest[1] - 0.042), inside(shoulder[0] - 0.02)), 0.005), 'leather', DARK), 320, 0.006);
  hard(onBody(over, union(
    dye(cut(union(box(0.05, 0.035, 0.0165, 0.008), move(box(0.033, 0.0115, 0.014, 0.005), 0, -0.041, -0.002)), union(move(box(0.025, 0.011, 0.006, 0.002), -0.0135, 0.009, 0.0165), move(box(0.0115, 0.011, 0.006, 0.002), 0.03, 0.009, 0.0165)), 0.0015), 'hull', FRAME),
    lit(move(box(0.0235, 0.0095, 0.003, 0.001), -0.0135, 0.009, 0.0125), CYAN, 0.62), lit(move(box(0.01, 0.004, 0.003, 0.001), 0.03, 0.0145, 0.0125), '#ff9a4a', 0.7),
    dye(union(...[-0.031, -0.0125, 0.006].map(x => move(turn(cyl(0.0056, 0.004, 0.0015), 90), x, -0.018, 0.0175))), 'hull', '#aab4ba'), dye(move(box(0.0082, 0.0082, 0.004, 0.002), 0.029, -0.0175, 0.0165), 'plaster', ORANGE),
  ), unitAt, 0, 0.034, -4), 'spine_03', 520, 0.0032);
  // belt and pouches
  const belt = hem + 0.036; soft(dye(plate(over, 0.0275, band(belt - 0.0165, belt + 0.0165), 0.005), 'leather', '#3a3f42'), 420, 0.006);
  hard(onBody(over, union(dye(box(0.025, 0.02, 0.006, 0.004), 'hull', '#98a2a8'), dye(move(box(0.01, 0.01, 0.003, 0.0015), 0, 0, 0.0055), 'plaster', ORANGE)), belt, 0, 0.029), 'spine_01', 90);
  hard(union(...([[44, 0.026, 0.031, '#565e60'], [-42, 0.029, 0.028, '#6d675c'], [-150, 0.032, 0.03, '#565e60'], [130, 0.029, 0.032, '#6d675c']] as const).map(([a, w, h, c]) => onBody(over, dye(pouch(w, h, 0.0145), 'cloth', c), belt - 0.012, a, 0.025))), 'spine_01', 480);
  // the computer on the left arm, on a sleeve that ends too early
  hard(move(union(
    dye(cut(box(0.042, 0.0095, 0.027, 0.005), move(box(0.033, 0.004, 0.019, 0.0015), 0, 0.0095, 0), 0.001), 'hull', FRAME), lit(move(box(0.0315, 0.002, 0.0175, 0.001), 0, 0.0065, 0), CYAN, 0.55),
    dye(union(...[-0.03, 0.03].map(x => move(box(0.008, 0.012, 0.031, 0.003), x, -0.006, 0))), 'leather', RUBBER),
  ), end - 0.085, elbow[1] + 0.074, elbow[2] + 0.004), 'lowerarm_l', 280, 0.0035);
  // the pack
  hard(move(union(
    dye(blend(0.01, box(0.105, 0.135, 0.044, 0.022), move(box(0.074, 0.046, 0.024, 0.012), 0, -0.07, -0.04)), 'plaster', '#dcded8'), dye(union(...[-0.06, 0.06].map(x => move(cyl(0.0265, 0.108, 0.012), x, 0.024, -0.042))), 'hull', FRAME),
    dye(union(...[-0.06, 0.06].map(x => move(torus(0.0265, 0.0048), x, 0.084, -0.042))), 'plaster', ORANGE), dye(union(move(box(0.108, 0.009, 0.047, 0.003), 0, -0.022, -0.003), move(box(0.018, 0.06, 0.008, 0.003), 0, 0.035, -0.044)), 'hull', DARK),
    lit(move(box(0.0045, 0.03, 0.003, 0.001), 0, 0.04, -0.053), CYAN, 0.6),
  ), 0, chest[1] + 0.005, -0.205), 'spine_03', 720, 0.005);
  return L;
}
/** The last relay. It has been silent for a while now, and it is always worn. */
function keepsake(b: Folk): Part[] {
  const root = b.at('neck_01'), at: V3 = add(root, [0.004, -0.038, 0.158]), bond = (): Bond => [['spine_03', 0.8], ['neck_01', 0.2]];
  const it = worn(b, cast(move(turn(grow(relay(false), 1.3), 0, 0, -7), ...at), { res: 0.0027, tris: 420, box: [add(at, [-0.07, -0.036, -0.036]), add(at, [0.07, 0.036, 0.036])] }), { bond });
  const loop = [1, -1].map(s => cord([[0.002, 0.026, 0], [s * 0.026, 0.05, -0.01], [s * 0.066, 0.086, -0.048], [s * 0.081, 0.104, -0.12], [s * 0.05, 0.116, -0.187], [0, 0.118, -0.202]].map(v => add(at, v as V3)), 0.0026, 18, 1, 5));
  return [...it, laid(b, loop, { surface: 'leather', color: '#5a4636', bond })];
}
function remainderSuit(): Made {
  const body = scholarBody(), g = gown(SCHOLAR_CUT), ribs = scholarRibs(body, g, true), robe = scholarRobe(body, g, ribs.near, true);
  return { body, layers: [...robe.layers, ...borrowedJacket(body, robe.d)], parts: [...ribs.parts, ...scholarCollar(body, []), ...keepsake(body), hands(body, 'plaster', slateFingers)] };
}
/** The same people, another face: younger, wide awake, and not quite sure that this is a smile. */
function remainderFace(): Made {
  const body = scholarBody();
  return { body, layers: [], parts: scholarHead(body, { open: 1.06, worry: 1.15, smile: 0.62, linked: false, years: 0.45, seed: 7 }).parts, look: { 1: '#9aa6b8', 6: '#5d7a4c' } };
}

// ---- the Longtow -----------------------------------------------------------------------------------------------------------------
/** Haulers of deep space: six limbs, a chest like a cargo door, all the time in the world. */
const haulerBody = (): Folk => new Folk(
  { base: 'male', tall: 1.8, hands: 1.32, feet: 1.25, shoulders: 1.2, hips: 1.1, trunk: 1.25, limbs: 1.1, arms: 1.12, legs: 0.93, neck: 1.35 },
  { carry: { Head: [0, 0.075, 0.095] }, hang: eased(swaying({ from: 0.99, near: 0.03, split: 0.16 })) },
);
function haulerHead(b: Folk): Part[] {
  const eye: Eye = { at: [0.0975, 0.077, 0.0645], r: 0.0235, out: 25, up: 1, tilt: -5, wide: 0.0195, high: 0.0068, low: 0.0084, iris: 0.0136, pupil: 1.35, lid: 0.005, lean: 0.14 }, hue = onSlot(HIDE_SLOT);
  const mouth = new Mouth({ y: -0.013, wide: 0.094, smile: 0.0125, z: 0.1445, deep: 0.036, hinge: -0.01, throat: -0.12, round: 0.052 }), m = mouth;
  const bulk = blend(0.05,
    move(ellipsoid(0.125, 0.094, 0.125), 0, 0.098, -0.018),
    move(ellipsoid(0.108, 0.053, 0.08), 0, 0.026, 0.06),
    move(ellipsoid(0.113, 0.045, 0.085), 0, -0.03, 0.045),
    ...pair(s => move(ellipsoid(0.042, 0.056, 0.062), s * 0.097, 0.018, 0.016)),
  );
  // a shelf of bone over the whole width, and the rim under the eyes
  const brow = blend(0.03, ...pair(s => limb([0, 0.119, 0.078], [s * 0.106, 0.108, 0.046], 0.026, 0.0255)), ...pair(s => limb([s * 0.106, 0.108, 0.046], [s * 0.134, 0.05, 0.0], 0.024, 0.02)));
  const bridge = blend(0.03, limb([0, 0.105, 0.088], [0, 0.06, 0.122], 0.02, 0.024), ...pair(s => move(ellipsoid(0.021, 0.015, 0.019), s * 0.028, 0.049, 0.126)));
  /** Heavy lobes behind the jaw, long enough to carry rings. */
  const lobes = blend(0.02, ...pair(s => blend(0.014, limb([s * 0.126, 0.075, -0.045], [s * 0.147, 0.04, -0.05], 0.0195, 0.0165), limb([s * 0.147, 0.04, -0.05], [s * 0.152, -0.004, -0.046], 0.0165, 0.0145))));
  const neck = blend(0.05, limb([0, 0.02, -0.04], [0, -0.1, -0.07], 0.1, 0.112), limb([0, -0.1, -0.07], [0, -0.2, -0.11], 0.112, 0.13));
  const solid = blend(0.028, blend(0.03, blend(0.045, bulk, neck), brow), bridge, lobes);
  /** Rough pale growths on the brow and the chin, different for everybody. */
  const crust = (x: number, y: number, z: number): number => {
    const ax = abs(x), lump = 0.55 + 0.45 * noise(x * 70 + 3, y * 70, z * 70), over = hill(hypot((ax - 0.084) / 1.9, y - 0.1295, (z - 0.066) / 1.5), 0.0135) + 0.9 * hill(hypot((ax - 0.03) / 1.5, y - 0.142, (z - 0.09) / 1.5), 0.01);
    const chin = hill(hypot((ax - 0.03) / 2.1, y + 0.048, (z - 0.118) / 1.4), 0.0105) + 0.8 * hill(hypot((ax - 0.0815) / 1.3, y + 0.03, (z - 0.09) / 1.4), 0.0095);
    return clamp((over + chin) * (0.55 + 0.8 * lump) - 0.24, 0, 0.5) / 0.5;
  };
  const pleat = (x: number, y: number): number => cos((x * (1 + 2.2 * (y + 0.05)) * 2 * PI) / 0.0215), throat = (y: number, z: number): number => ease(-0.045, -0.066, y) * ease(-0.03, 0.02, z + 0.35 * (y + 0.05));
  const shut: Distance = (x, y, z) => {
    let d = solid.d(x, y, z); if (d > 0.03 || d < -0.03) return d * 0.9;
    const l = m.line(x), ax = abs(x), t = ax / 0.088, zf = m.front(x), f = ease(zf - 0.045, zf - 0.02, z), [u, v, w] = seen(eye, x, y, z), under = opening(eye, u, v), n = noise(x * 60, y * 60, z * 60);
    // thick lips that close like the lid of a trunk
    d -= f * (0.0042 * hill(y - l - 0.0085, 0.0085) + 0.0062 * hill(y - l + 0.0105, 0.0095)) * clamp(1.15 - t ** 3);
    d += f * 0.004 * hill(y - l + 0.03, 0.0085) * hill(x, 0.075);
    d += 0.004 * hill(hypot((ax - 0.0965) * 0.8, y - l - 0.001), 0.0095);
    // nostrils that can be shut: two slanting slits, each with a rim
    const a = ax - 0.028 - 0.55 * (y - 0.05), q = y - 0.05, slit = hypot(a, q / 3.4);
    d += ease(0.1, 0.12, z) * (0.0075 * hill(slit, 0.0033) - 0.0032 * hill(slit - 0.0085, 0.0042));
    // folds: beside the muzzle, under the eyes, at their corners, and over the bridge
    d += 0.0036 * hill(ax - 0.066 - 0.55 * (0.045 - y) + 5 * (y - 0.03) ** 2, 0.0062) * ease(-0.012, 0.012, y) * ease(0.088, 0.066, y) * ease(0.05, 0.08, z);
    d += (0.0026 * hill(under + 0.0118, 0.0028) + 0.0024 * hill(under + 0.0205, 0.0034)) * ease(0.003, -0.005, v) * ease(0.026, 0.015, abs(u)) * +(w > 0);
    d += 0.0026 * hill(under + 0.013, 0.003) * ease(-0.002, 0.005, v) * ease(0.026, 0.015, abs(u)) * +(w > 0);
    const far = u - 0.0225; d += 0.0022 * ease(0, 0.004, far) * ease(0.03, 0.012, far) * ease(0.1, 0.8, cos(atan2(v, far + 0.012) * 9)) * +(w > -0.01);
    d += 0.0022 * ease(0.25, 0.9, sin((y + 0.05 * ax) * 330)) * hill(hypot(x / 1.5, (y - 0.088) * 1.3, z - 0.105), 0.022);
    // pleats down the throat, and a hide that has been outside
    d += 0.0052 * ease(0.1, 0.95, pleat(x, y)) * throat(y, z);
    return (d + 0.0011 * n - 0.0042 * crust(x, y, z)) * 0.86;
  };
  const paint = (x: number, y: number, z: number, k: Mat): void => {
    const [u, v, w] = seen(eye, x, y, z), lids = w > 0 ? opening(eye, u, v) : -1, ax = abs(x), l = m.line(x), n = noise(x * 26, y * 26, z * 26), fine = noise(x * 75, y * 75, z * 75);
    // dark above, warm and pale below, with a speckled border
    const low = ease(0.03, -0.028, y - (z - 0.1) * 0.35 + 0.014 * n) * ease(-0.05, 0.05, z), high = ease(0.05, 0.16, y - 0.25 * z + 0.02 * n);
    stain(k, hue('#556c70'), high); stain(k, hue('#62797b'), 0.7 * ease(0.0, -0.08, z)); stain(k, hue('#b9b79f'), 0.9 * low);
    stain(k, hue('#c9c6ae'), 0.75 * ease(0.5, 0.68, fine) * (1 - abs(2 * low - 1)) + 0.45 * ease(0.55, 0.7, fine) * high); stain(k, hue('#38504f'), 0.6 * ease(0.45, 0.7, noise(x * 48 + 9, y * 48, z * 48)) * (1 - low));
    stain(k, hue('#7d7466'), 0.6 * throat(y, z) * ease(0.2, 0.9, pleat(x, y)));
    stain(k, hue('#c9b3a0'), 0.8 * hill((y - 0.034 + 1.1 * (x - 0.073)) * 0.7, 0.0032) * ease(0.034, 0.022, hypot(x - 0.073, y - 0.034)) * +(z > 0));
    stain(k, hue('#8a7f74'), 0.45 * front2(z, m.front(x)) * hill(y - l, 0.012) * ease(0.1, 0.085, ax));
    // pale lids, a dark edge round the eye, and the growths
    stain(k, hue('#aeab97'), 0.8 * hill(lids + 0.0052, 0.0062)); stain(k, hue('#1a2324'), 0.96 * hill(lids - 0.0003, 0.002)); stain(k, hue('#cfcab2'), crust(x, y, z)); stain(k, hue('#8d856c'), 0.6 * crust(x, y, z) * ease(0.1, 0.6, -fine));
    const wet = m.inside(x, y, z); if (wet > -0.0022) { stain(k, hue('#2b1a1b'), ease(m.front(x) + 0.0065, m.front(x) - 0.002, z)); if (z < m.front(x) - 0.006) hollow(k); }
  };
  const front2 = (z: number, zf: number): number => ease(zf - 0.04, zf - 0.015, z);
  // rings through the lobes: every one of them stands for a voyage
  const ring = (x: number, y: number, z: number, R: number, r: number, yaw: number): Shape => move(turn(torus(R, r), 90, 90 + yaw, 0), x, y, z);
  const rings = union(...pair(s => dye(ring(s * 0.153, -0.023, -0.046, 0.022, 0.0052, s * 18), 'hull', '#a9b0b2')), dye(ring(0.1535, 0.018, -0.049, 0.0195, 0.0036, 24), 'bronze', '#b98f3e'), dye(ring(-0.1475, 0.04, -0.051, 0.0175, 0.0034, -30), 'hull', '#8d979b'));
  return headOn(b, {
    solid: shut, paint: (x, y, z, k) => { [k.r, k.g, k.b] = hue('#718a86'); paint(x, y, z, k); }, eye, mouth, surface: 'leather', color: '#8fa39b', res: 0.0029, tris: 5900, box: [[-0.185, -0.2, -0.27], [0.185, 0.215, 0.175]], shade: 0.7,
    neck: [[0, -0.02, -0.04], [0, -0.17, -0.1]], extra: { shape: rings, res: 0.0024, tris: 420, box: [[-0.19, -0.056, -0.085], [0.19, 0.066, -0.015]] },
  });
}
const HIDE_SLOT = '#cbc7b2', OCHRE = '#8b7344', TEAL = '#34605f', STEEL = '#9aa4a8', STRAP = '#43362c', CABLE = '#33383a';
/** Bring a point on to a surface, and so far away from it. */
function cling(d: Distance, p: V3, out: number): { at: V3; up: V3 } {
  let q = p, g: V3 = [0, 0, 1];
  for (let k = 0; k < 9; k++) { const h = 0.004; g = unit([d(q[0] + h, q[1], q[2]) - d(q[0] - h, q[1], q[2]), d(q[0], q[1] + h, q[2]) - d(q[0], q[1] - h, q[2]), d(q[0], q[1], q[2] + h) - d(q[0], q[1], q[2] - h)]); q = add(q, g, (out - d(...q)) * 0.9); }
  return { at: q, up: g };
}
/** A belt that lies on whatever is below it, through a few points. */
const strapOn = (d: Distance, pts: V3[], wide: number, thick: number, n = 26): Strip => strip(through(pts, n).map((p): Step => ({ ...cling(d, p, thick * 0.5 + 0.0095), wide, thick })), 6);
const flip = (p: V3): V3 => [-p[0], p[1], p[2]];

const HAULER_CUT: Ring[] = [[1.5, 0.27, 0.18, -0.226], [1.38, 0.266, 0.192, -0.212], [1.25, 0.256, 0.19, -0.188], [1.12, 0.258, 0.188, -0.2], [1.0, 0.262, 0.182, -0.202], [0.86, 0.272, 0.194, -0.214], [0.7, 0.288, 0.212, -0.232]];
/** A work coat of heavy canvas, ochre and teal, that has been mended more often than it has been washed. */
function haulerCoat(b: Folk): { layers: Layer[]; parts: Part[]; d: Distance } {
  const [neck, chest, shoulder, elbow, wrist, knee, ankle, toe] = ['neck_01', 'spine_03', 'upperarm_l', 'lowerarm_l', 'hand_l', 'calf_l', 'foot_l', 'ball_l'].map(n => b.joint(n)), g = gown(HAULER_CUT, 2.6), cuff = wrist[0] - 0.03, L: Layer[] = [];
  const area = (d: Distance): Shape => field(d, [0, 0.9, 0, 3]);
  const bends = foldDepth([
    { at: [elbow[0], elbow[1] - 0.01, elbow[2]], reach: 0.13, deep: 0.017, along: 'x', fine: 22 }, { at: [0.12, 1.2, 0.08], reach: 0.17, deep: 0.013, along: 'y', fine: 17 }, { at: [0.12, 1.2, -0.1], reach: 0.17, deep: 0.013, along: 'y', fine: 17 },
    { at: [cuff - 0.09, elbow[1], elbow[2]], reach: 0.09, deep: 0.012, along: 'x', fine: 30 },
  ], 9);
  const upper = cloth(b, 0.026, both(above(1.15), below(neck[1] - 0.012), inside(0.6)), { drape: 0.05, loose: x => -0.02 * ease(0.26, 0.56, abs(x)) });
  const arm = (x: number, y: number, z: number, more = 0): number => { const d = hypot(y - shoulder[1] + 0.004, z - mix(shoulder[2], elbow[2], ease(shoulder[0], elbow[0], x))) - mix(0.08, 0.071, ease(shoulder[0], cuff, x)) - more; return d > 0.04 ? d : melt(d, b.distance(x, y, z) - 0.02 - more, 0.03); };
  const skirt = (x: number, y: number, z: number): number => { const a = atan2(x, z); return g.d(x, y, z) - 0.013 * ease(1.05, 0.7, y) * (abs(sin(a * 4 + 0.7 * noise(a * 2, y, 1))) - 0.55) - 0.003 * noise(a * 4, y * 9, 2); };
  const shape = field((X, y, z) => {
    const x = abs(X), trunk = melt(melt(upper.d(X, y, z), max(arm(x, y, z), x - cuff, 0.18 - x), 0.06), max(skirt(X, y, z), y - g.top), 0.06) - bends(X, y, z); if (trunk > 0.05) return trunk * 0.8;
    // a slit behind, for a walk with long steps, and hollow below
    const slit = z < 0 ? min(0.016 * ease(0.95, 0.7, y) - abs(X), 0.95 - y) : -1;
    return carve(carve(carve(max(trunk, g.hem - y), -max(skirt(X, y, z) + 0.02, y - 0.9), 0.004), -max(arm(x, y, z, -0.022), cuff - 0.07 - x), 0.004), slit, 0.004) * 0.8;
  }, [0, 1.15, 0, 1.1]);
  const canvas = tinted(dye(shape, 'cloth', OCHRE, { vary: 0.16 }), (X, y, z, o) => {
    const x = abs(X), n = fbm(X * 9, y * 9, z * 9, 3);
    stain(o, '#64502f', 0.6 * ease(0.95, 0.68, y + 0.1 * n) + 0.45 * ease(0.15, 0.55, n)); stain(o, '#b09a68', 0.5 * ease(0.2, 0.6, -n));
    stain(o, '#3d3222', 0.5 * hill(hypot(X + 0.15, y - 1.02, z - 0.2), 0.05) + 0.4 * hill(hypot(X - 0.1, y - 0.84, z - 0.2), 0.04));
    if (x < 0.5 ? y < 0.92 && skirt(X, y, z) < -0.012 : arm(x, y, z, -0.013) < 0) stain(o, '#171310', 0.97);
  });
  L.push({ shape: canvas, tris: 4300, res: 0.0075 });
  const over = gridded(shape.d, [[-0.92, 0.66, -0.32], [0.92, neck[1] + 0.06, 0.34]], 0.011), dummy = Object.assign(Object.create(b) as Folk, { distance: over });
  const soft = (s: Shape, tris: number, res?: number): void => { L.push({ shape: s, tris, res }); }, hard = (s: Shape, on: string, tris: number, res = 0.0045): void => { L.push({ shape: s, on, tris, res }); };
  // teal: a yoke over the shoulders, a storm flap down the front, patches on the elbows, cuffs and a border
  const teal = (s: Shape, c = TEAL): Shape => tinted(dye(s, 'cloth', c, { vary: 0.14 }), (x, y, z, o) => { stain(o, '#5e8f89', 0.5 * ease(0.2, 0.6, fbm(x * 11, y * 11, z * 11, 3))); });
  soft(teal(plate(dummy, 0.0085, both(area((x, y) => 1.485 - 0.035 * cos(x * 11) - y), below(neck[1] - 0.02), inside(0.335)), 0.006)), 800, 0.007);
  soft(teal(plate(dummy, 0.0105, both(band(0.725, 1.6), front(0.02), area(x => max(-0.012 - x, x - 0.088))), 0.005)), 460, 0.0065);
  soft(teal(union(plate(dummy, 0.0085, both(sleeve(cuff - 0.085, cuff + 0.006)), 0.005), plate(dummy, 0.0065, both(area((x, _y, z) => hypot((abs(x) - elbow[0]) / 0.07, (z - elbow[2]) / 0.05) - 1), area((_x, y) => y - shoulder[1] + 0.012)), 0.004))), 640, 0.0068);
  soft(dye(plate(dummy, 0.0135, sleeve(cuff - 0.034, cuff - 0.012), 0.004), 'leather', STRAP), 300, 0.006);
  // the sides are open for the smaller arms, and lined where they rub
  soft(teal(plate(dummy, 0.0065, both(area((x, y, z) => max((hypot((y - 1.335) / 0.115, (z - 0.055) / 0.085) - 1) * 0.085, 0.19 - abs(x), abs(x) - 0.31))), 0.005)), 340, 0.0065);
  for (const y of [1.29, 1.17, 0.96, 0.84]) hard(onBody(dummy, dye(union(move(turn(cyl(0.0062, 0.021, 0.003), 0, 0, 90), 0, 0, 0.007), box(0.006, 0.0085, 0.005, 0.002)), 'hull', STEEL), y, 13, 0.012), y > 1.1 ? 'spine_02' : 'pelvis', 64, 0.0035);
  // belt, pockets
  soft(dye(plate(dummy, 0.0125, band(1.045, 1.092), 0.005), 'leather', STRAP), 340, 0.0065);
  hard(onBody(dummy, dye(cut(box(0.043, 0.034, 0.008, 0.006), box(0.029, 0.0205, 0.02, 0.004), 0.002), 'hull', STEEL), 1.068, 0, 0.02), 'pelvis', 150);
  hard(union(...[[42, 0.052, 0.058, 0.915], [-42, 0.052, 0.058, 0.915], [-68, 0.03, 0.036, 1.05]].map(([a, w, h, y]) => onBody(dummy, dye(pouch(w, h, 0.019), 'cloth', y > 1 ? TEAL : '#7d6436'), y, a, 0.002))), 'pelvis', 500, 0.0055);
  // trousers and boots that are made for hulls
  const crease: Fold[] = [{ at: [knee[0], knee[1] - 0.01, knee[2] - 0.02], reach: 0.12, deep: 0.016, along: 'y', fine: 22 }, { at: [knee[0], ankle[1] + 0.27, knee[2]], reach: 0.09, deep: 0.013, along: 'y', fine: 26 }], boot = ankle[1] + 0.2;
  soft(dye(cloth(b, 0.016, both(below(0.98), above(boot - 0.03)), { folds: crease, seed: 3, drape: 0.03 }), 'cloth', '#34474a', { vary: 0.12 }), 1000, 0.0075);
  soft(dye(cloth(b, 0.019, both(below(boot), above(0.012)), { folds: [{ at: [ankle[0], ankle[1] + 0.04, ankle[2]], reach: 0.1, deep: 0.013, along: 'y', fine: 25 }], seed: 8, drape: 0.02 }), 'leather', '#4d3d30'), 860);
  soft(dye(plate(b, 0.031, below(0.036), 0.006), 'leather', '#23211f'), 300, 0.0065); soft(dye(plate(b, 0.027, both(below(0.095), front(toe[2] + 0.02)), 0.008), 'rust', '#5b6366'), 200, 0.006);
  soft(dye(union(plate(b, 0.026, band(boot - 0.04, boot - 0.006), 0.006), plate(b, 0.026, band(ankle[1] + 0.05, ankle[1] + 0.078), 0.006)), 'leather', '#2c2723'), 320, 0.0065);
  soft(dye(plate(b, 0.0245, both(front(knee[2] + 0.02), area((x, y) => (hypot((abs(x) - knee[0]) / 0.05, (y - knee[1] - 0.005) / 0.068) - 1) * 0.05)), 0.005), 'cloth', '#6c5832'), 260, 0.006);
  // a collar like a bolster, quilted, to lean on when the watch is long
  const root = b.at('neck_01'), mid = add(root, [0, -0.078, 0.022]), rolls = [[-0.012, 0.172, 0.034], [0.036, 0.157, 0.027]] as const;
  const bolster = field((x, y, z) => {
    const h = (y - mid[1]) * 0.89 + (z - mid[2]) * 0.46, w = (z - mid[2]) * 0.89 - (y - mid[1]) * 0.46, a = atan2(x, w), r = hypot(x * 0.98, w * 1.04), quilt = 0.0065 * abs(sin(a * 9)) ** 0.55;
    return rolls.reduce((d, [up, R, t]) => melt(d, hypot(r - R, h - up) - t - quilt, 0.006), 9) * 0.72;
  }, [...mid, 0.26]);
  const collar = worn(b, cast(dye(bolster, 'cloth', '#665738', { vary: 0.14 }), { res: 0.006, tris: 1100, box: [add(mid, [-0.23, -0.14, -0.23]), add(mid, [0.23, 0.15, 0.24])], reach: 0.05 }), { bond: () => [['spine_03', 1]], shade: 0.75 });
  // straps: they all come together in one ring on the breastbone, and in another between the shoulders
  const heart = cling(over, [0, chest[1] - 0.008, 0.24], 0.0265), bond = like(b);
  const web = [1, -1].flatMap(s => [[[0.034, 1.44, 0.22], [0.085, 1.53, 0.2], [0.14, 1.64, 0.05], [0.135, 1.65, -0.11], [0.08, 1.53, -0.23], [0.03, 1.44, -0.25]], [[0.04, 1.385, 0.22], [0.15, 1.315, 0.2], [0.27, 1.272, 0.06], [0.265, 1.275, -0.08], [0.14, 1.325, -0.22], [0.035, 1.38, -0.25]]].map(path => strapOn(over, path.map(p => (s > 0 ? (p as V3) : flip(p as V3))), 0.0195, 0.0062, 19)));
  web.push(strapOn(over, [[-0.02, 1.35, 0.23], [-0.03, 1.25, 0.22], [-0.032, 1.12, 0.21]], 0.0165, 0.0058, 9));
  const lying = (s: Shape, c: { at: V3; up: V3 }): Shape => move(turn(s, (-Math.asin(c.up[1]) * 180) / PI, (atan2(c.up[0], c.up[2]) * 180) / PI), ...c.at);
  hard(lying(dye(turn(torus(0.0475, 0.0098), 90), 'hull', '#aab3b6'), heart), 'spine_03', 320);
  for (const s of [1, -1]) {
    const eye = cling(over, [s * 0.215, neck[1] + 0.05, -0.055], 0.012);
    hard(union(dye(lying(box(0.024, 0.03, 0.006, 0.004), eye), 'hull', '#6d767a'), dye(move(turn(torus(0.0335, 0.0076), 90, s * 68, 0), eye.at[0], eye.at[1] + 0.03, eye.at[2]), 'hull', '#aab3b6')), `clavicle_${s > 0 ? 'l' : 'r'}`, 270);
    const hip = cling(over, [s * 0.27, 1.05, 0.03], 0.014); hard(dye(move(turn(torus(0.043, 0.0082), 90, s * 78, 0), hip.at[0] + s * 0.004, hip.at[1] - 0.046, hip.at[2]), 'hull', STEEL), 'pelvis', 210);
  }
  // one round warm lamp, like the portholes of their ships
  const lamp = cling(over, [0.112, 1.575, 0.17], 0.012); hard(lying(union(dye(turn(cyl(0.0225, 0.0125, 0.004), 90), 'hull', '#6d767a'), lit(move(turn(cyl(0.0165, 0.004, 0.002), 90), 0, 0, 0.0115), '#ffb765', 0.75), dye(union(box(0.0225, 0.0022, 0.0155, 0.001), box(0.0022, 0.0225, 0.0155, 0.001)), 'hull', '#565f63')), lamp), 'spine_03', 280, 0.0034);
  return { layers: L, parts: [...collar, laid(b, web, { surface: 'leather', color: STRAP, bond, spread: true })], d: over };
}
/** A winch with fifty metres of cable: nobody of the Longtow goes anywhere without one. */
function winch(): Shape {
  const drum = field((x, y, z) => { const r = hypot(y, z); return max(r - 0.054 - 0.0045 * abs(sin(x * 240)), abs(x) - 0.093) * 0.7; }, [0, 0, 0, 0.11]), end = (s: number): Shape => move(turn(cyl(0.079, 0.0065, 0.004), 0, 0, 90), s * 0.098, 0, 0);
  return union(
    dye(drum, 'rust', CABLE), dye(union(end(1), end(-1)), 'hull', '#7f8a8d'),
    dye(blend(0.01, ...pair(s => move(box(0.0085, 0.1, 0.026, 0.006), s * 0.117, 0.004, 0.036)), move(box(0.12, 0.012, 0.02, 0.006), 0, 0.1, 0.044), move(box(0.12, 0.012, 0.02, 0.006), 0, -0.092, 0.044)), 'hull', TEAL),
    dye(move(turn(cyl(0.043, 0.03, 0.008), 0, 0, 90), 0.152, 0, 0), 'hull', OCHRE), dye(move(turn(cyl(0.022, 0.012, 0.004), 0, 0, 90), -0.132, 0, 0), 'hull', STEEL),
    lit(move(turn(cyl(0.012, 0.004, 0.002), 0, 0, 90), 0.183, 0.004, 0), '#ffb765', 0.75),
    // the hook hangs on its own cable
    dye(tube([[0.03, -0.02, -0.055], [0.034, -0.1, -0.05], [0.03, -0.155, -0.036]], 0.0052), 'rust', CABLE),
    dye(blend(0.006, move(ellipsoid(0.017, 0.022, 0.014), 0.03, -0.172, -0.034), tube([[0.03, -0.19, -0.034], [0.03, -0.222, -0.034], [0.012, -0.246, -0.034], [-0.014, -0.236, -0.034], [-0.02, -0.212, -0.034]], [0.0095, 0.0105, 0.011, 0.0095, 0.006], 0.008)), 'hull', '#aab3b6'),
  );
}

// the second pair of arms
/** How far along the smaller arm a point is: 0 at its shoulder, 1 at the elbow, 2 at the wrist. */
interface Small { root: V3; elbow: V3; wrist: V3 }
const smallArm = (b: Folk): Small => { const s = b.at('upperarm_l'), root = add(s, [-0.055, -0.205, 0.045]); return { root, elbow: add(root, [0.062, -0.185, 0.055]), wrist: add(root, [-0.092, -0.236, 0.21]) }; };
/** The small arms follow the large ones, crosswise: when the right hand makes a point, the left small one answers a little. A point has only one
 *  place in the pose with the arms spread, so most ways of sharing it between bones pull it into the chest; this one was searched for. */
const following = (a: Small, side: number): ((p: V3) => Bond) => {
  const span = (p: V3, f: V3, t: V3): number => { const w = add(t, f, -1), q = add(p, f, -1); return clamp((q[0] * w[0] + q[1] * w[1] + q[2] * w[2]) / (w[0] ** 2 + w[1] ** 2 + w[2] ** 2)); }, other = side > 0 ? 'r' : 'l';
  return P => {
    const p: V3 = [P[0] * side, P[1], P[2]], much = ease(0.1, 0.92, span(p, a.root, a.elbow));
    return [[`clavicle_${other}`, 0.8 * much], [`hand_${other}`, 0.07 * much], ['spine_03', 1 - 0.87 * much]];
  };
};
/** A hand like the large one, smaller, with its fingers bent, looking along `way` with the palm towards `palm`. It is the left one; the right one is mirrored. */
function smallHand(b: Folk, o: { size: number; bend: number; wrist: V3; way: V3; palm: V3; side: number; bond: (p: V3) => Bond; tint: (t: number, p: V3, n: V3) => V3; tris: number }): Part {
  const s = keep(b.skin, i => b.skin.pos[i * 3] > 0 && shareOf(b.skin, i, HAND) > 0.4), hand = b.joint('hand_l'), tip = b.joint('middle_03_l')[0] + 0.03 - hand[0];
  // bend the fingers, bone by bone
  const turns = new Map<number, Stance>(), q0: Q = [0, 0, 0, 1]; turns.set(bone('hand_l'), { q: q0, t: [0, 0, 0], at: hand });
  BONES.forEach((name, i) => {
    if (!/^(thumb|index|middle|ring|pinky).*_l$/.test(name)) return;
    const up = turns.get(PARENT[i])!, from = b.joint(name), k = +name.split('_')[1] - 1, thumb = name.startsWith('thumb');
    const own = thumb ? spin(about(1, [18, 16, 14][k] * o.bend), about(2, -[10, 14, 12][k] * o.bend)) : about(2, -[42, 52, 34][k] * o.bend * (1 + 0.12 * ['index', 'middle', 'ring', 'pinky'].indexOf(name.split('_')[0])));
    const q = spin(up.q, own), at = add(up.at, swing(up.q, add(from, b.joints[PARENT[i]], -1))); turns.set(i, { q, at, t: add(at, swing(q, from), -1) });
  });
  const x = unit(o.way), y = unit(add(o.palm, x, -(o.palm[0] * x[0] + o.palm[1] * x[1] + o.palm[2] * x[2]))).map(v => -v) as V3, z = cross(x, y), n = s.pos.length / 3, pos = new Float32Array(n * 3), tint: V3[] = [];
  for (let i = 0; i < n; i++) {
    const p: V3 = [s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]], sum: V3 = [0, 0, 0]; let all = 0;
    for (let k = 0; k < 4; k++) { const w = s.share[i * 4 + k], t = turns.get(s.joint[i * 4 + k]); if (!w || !t) continue; const r = add(swing(t.q, p), t.t); for (let c = 0; c < 3; c++) sum[c] += r[c] * w; all += w; }
    const l = add(all ? (sum.map(v => v / all) as V3) : p, hand, -1).map(v => v * o.size) as V3, w: V3 = [0, 1, 2].map(c => o.wrist[c] + l[0] * x[c] + l[1] * y[c] + l[2] * z[c]) as V3; pos.set([w[0] * o.side, w[1], w[2]], i * 3);
    tint.push(o.tint(clamp((p[0] - hand[0]) / tip), [p[0], p[1], p[2]], [s.nor[i * 3], s.nor[i * 3 + 1], s.nor[i * 3 + 2]]));
  }
  let idx: Uint32Array = s.idx; if (idx.length > o.tris * 3) idx = MeshoptSimplifier.simplify(weld(pos, idx), pos, 3, o.tris * 3, 0.05, [])[0];
  if (o.side < 0) { idx = idx.slice(); for (let t = 0; t < idx.length; t += 3) [idx[t], idx[t + 1]] = [idx[t + 1], idx[t]]; }
  const nor = normals({ pos, idx }), joint = new Uint8Array(n * 4), share = new Float32Array(n * 4), done = new Float32Array(n * 3), look = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const p: V3 = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], bond = o.bond(p), [at, g] = b.spread(p, [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]], bond), t = tie(bond); done.set(at, i * 3); look.set(g, i * 3); joint.set(t.joint, i * 4); share.set(t.share.map(v => v / 255), i * 4); }
  const used = keep({ pos: done, nor: look, uv: Float32Array.from({ length: n * 2 }, (_, i) => (i % 2 ? 0 : i / 2)), idx, joint, share }, () => true);
  return { skin: used, surface: 'leather', color: '#ffffff', slot: 1, tint: (_p, _n, i) => tint[Math.round(used.uv[i * 2])] };
}
/** Points in the same place become one, so that a mesh can be made simpler across its seams. */
function weld(pos: Float32Array, idx: Uint32Array): Uint32Array { const first = new Map<string, number>(); return idx.map(i => { const k = [0, 1, 2].map(c => Math.round(pos[i * 3 + c] * 1e5)).join(); if (!first.has(k)) first.set(k, i); return first.get(k)!; }); }

function hauler(): Made {
  const body = haulerBody(), coat = haulerCoat(body), a = smallArm(body), hue = onSlot(HIDE_SLOT);
  const skinOf = (t: number, p: V3, n: V3): V3 => { const c = hue(n[1] < -0.2 ? '#a3a394' : '#6b8183'), crease = hill(t - 0.43, 0.022) + hill(t - 0.66, 0.02) + hill(t - 0.84, 0.018), k = 1 - 0.3 * crease * +(n[1] > 0) - 0.16 * noise(p[0] * 55, p[1] * 55, p[2] * 55) - 0.12 * ease(0.2, 0.9, noise(p[0] * 120, p[1] * 60, p[2] * 120)), nail = ease(0.9, 0.95, t) * ease(0.3, 0.8, n[1]), h = hue('#c4bda3'); return [mix(c[0] * k, h[0], nail), mix(c[1] * k, h[1], nail), mix(c[2] * k, h[2], nail)]; };
  const arms = [1, -1].flatMap(s => {
    const bond = following(a, s), turned = (p: V3): V3 => (s > 0 ? p : flip(p)), end = add(a.wrist, unit(add(a.wrist, a.elbow, -1)), -0.022), way = unit(add(a.wrist, a.elbow, -1));
    const line = tube([add(a.root, [-0.05, 0.02, -0.01]), a.root, add(a.root, add(a.elbow, a.root, -1), 0.55), a.elbow, add(a.elbow, add(a.wrist, a.elbow, -1), 0.5), end], [0.052, 0.054, 0.05, 0.047, 0.044, 0.043], 0.03);
    const along = (p: V3): number => { const q = add(p, end, -1); return q[0] * way[0] + q[1] * way[1] + q[2] * way[2]; };
    const cloth2 = field((X, y, z) => { const p: V3 = [X * s, y, z], d = line.d(...p); if (d > 0.03) return d; const near = hypot(p[0] - a.elbow[0], y - a.elbow[1], z - a.elbow[2]), f = 1 - min(1, abs(noise(p[0] * 26 + s * 3, y * 26, z * 26)) * 2.2); return max(d - 0.0095 * f * f * hill(near, 0.08) - 0.003 * noise(p[0] * 30, y * 30, z * 30), along(p)) * 0.75; }, [0, line.b[1], line.b[2], 0.7]);
    const rim = field((X, y, z) => { const p: V3 = [X * s, y, z], h = along(p); return max(abs(line.d(...p) + 0.002) - 0.0095, h - 0.004, -h - 0.042) * 0.8; }, [0, end[1], end[2], 0.4]);
    const boxOf = (c: V3, r: number): Box => [add(turned(c), [-r, -r, -r]), add(turned(c), [r, r, r])], mid: V3 = [(a.root[0] + a.elbow[0]) / 2 - 0.03, (a.root[1] + a.wrist[1]) / 2, (a.root[2] + a.wrist[2]) / 2];
    return [
      ...worn(body, cast(tinted(dye(cloth2, 'cloth', OCHRE, { vary: 0.14 }), (x, y, z, o) => stain(o, '#64502f', 0.5 * ease(0.1, 0.5, fbm(x * 12, y * 12, z * 12, 3)))), { res: 0.0056, tris: 700, box: boxOf(mid, 0.235) }), { bond }),
      ...worn(body, cast(dye(rim, 'cloth', TEAL), { res: 0.0048, tris: 190, box: boxOf(end, 0.075) }), { bond }),
      smallHand(body, { size: 0.72, bend: s > 0 ? 1.15 : 0.62, wrist: add(a.wrist, way, -0.012), way: s > 0 ? [-0.62, -0.12, 0.62] : [-0.72, 0.16, 0.5], palm: s > 0 ? [-0.35, -0.75, -0.45] : [-0.45, -0.2, -0.85], side: s, bond, tint: skinOf, tris: 580 }),
    ];
  });
  const back2 = body.stood('spine_03', [0, body.joint('spine_03')[1] + 0.045, -0.315]), load = worn(body, cast(move(turn(winch(), 12), ...back2), { res: 0.0046, tris: 1200, box: [add(back2, [-0.19, -0.29, -0.11]), add(back2, [0.2, 0.13, 0.11])], reach: 0.05 }), { bond: () => [['spine_03', 1]] });
  return { body, layers: coat.layers, look: { 1: HIDE_SLOT, 6: '#b98a45' }, parts: [...haulerHead(body), ...coat.parts, ...arms, ...load, hands(body, 'leather', skinOf, 2300)] };
}

// ---- the Luminary ------------------------------------------------------------------------------------------------------------------
/** A parliament that votes with light. Slender and very tall; they stand as if the floor were a branch. */
const lumenBody = (): Folk => new Folk(
  { base: 'female', tall: 2.14, hands: 0.95, feet: 0.9, shoulders: 0.9, hips: 0.84, trunk: 0.78, limbs: 0.68, arms: 1.03, legs: 1.14, neck: 0.75 },
  { fingers: 1.28, carry: { Head: [0, 0.165, 0.035] }, hang: eased(swaying({ from: 1.36, split: 0.28, follow: 0.82, tail: 0.24 })) },
);
const SHELL = '#ebe1cc', PLUM = '#5b3450', DEEP = '#38203a', GOLD = '#b98d42', CREAM = '#e9dfc9', LIGHT = '#ffd27a';
const LUMEN_EYE: Eye = { at: [0.0372, 0.077, 0.0485], r: 0.0315, out: 15, up: 0, tilt: 10, wide: 0.0282, high: 0.0122, low: 0.0126, iris: 0.0232, pupil: 0.8, lid: 0.0036, lean: -0.1 };
const LUMEN_SIZE = 1.12;
/** Where the antennae go: they begin where others have eyebrows and end as feathers. In the space of the head, on the left. */
const FEELER: V3[] = [[0.0155, 0.116, 0.073], [0.0195, 0.134, 0.0785], [0.031, 0.18, 0.083], [0.058, 0.265, 0.07], [0.104, 0.352, 0.028], [0.166, 0.42, -0.042], [0.235, 0.452, -0.13], [0.3, 0.44, -0.215]];
function lumenHead(b: Folk): Part[] {
  const eye = LUMEN_EYE, hue = onSlot(SHELL), mouth = new Mouth({ y: -0.0065, wide: 0.0215, smile: 0.0058, z: 0.0745, deep: 0.022, hinge: 0.008, throat: -0.085 }), m = mouth;
  // a small round skull and a narrow face
  const skull = blend(0.05,
    move(ellipsoid(0.063, 0.074, 0.082), 0, 0.112, -0.024),
    move(ellipsoid(0.055, 0.082, 0.054), 0, 0.064, 0.022),
    move(ellipsoid(0.0335, 0.046, 0.036), 0, 0.004, 0.034),
    move(ellipsoid(0.0145, 0.0135, 0.0145), 0, -0.0365, 0.0545),
    ...pair(s => limb([s * 0.0405, 0.03, -0.002], [s * 0.008, -0.034, 0.045], 0.017, 0.0105)),
    ...pair(s => move(ellipsoid(0.0205, 0.0165, 0.022), s * 0.041, 0.042, 0.042)),
  );
  // hardly a nose: a low ridge that comes down from the forehead and stops
  const nose = blend(0.012, limb([0, 0.112, 0.071], [0, 0.042, 0.0795], 0.0052, 0.0058), move(ellipsoid(0.0064, 0.0052, 0.0052), 0, 0.0355, 0.0795));
  const root = blend(0.012, ...pair(s => limb([s * 0.0135, 0.104, 0.067], [s * 0.019, 0.132, 0.0755], 0.0085, 0.0052))), rim = blend(0.012, ...pair(s => limb([s * 0.02, 0.1095, 0.069], [s * 0.063, 0.106, 0.035], 0.0062, 0.0078)));
  const neck = blend(0.05, limb([0, 0.06, -0.044], [0, -0.06, -0.036], 0.036, 0.03), limb([0, -0.06, -0.036], [0, -0.2, -0.06], 0.03, 0.042)), solid = blend(0.02, blend(0.024, blend(0.034, skull, neck), nose, rim), root);
  const shut: Distance = (x, y, z) => {
    let d = solid.d(x, y, z); if (d > 0.03 || d < -0.03) return d * 0.9;
    const l = m.line(x), ax = abs(x), t = ax / 0.0182, f = f2(z), [u, v, w] = seen(eye, x, y, z), under = opening(eye, u, v);
    d -= f * (0.003 * hill(y - l - 0.0037, 0.0035) + 0.0036 * hill(y - l + 0.0043, 0.0041)) * clamp(1.12 - t ** 2.2);
    d += f * (0.0022 * hill(y - l + 0.0145, 0.0048) * hill(x, 0.012) + 0.0012 * hill(x, 0.0028) * ease(l + 0.003, l + 0.007, y) * ease(0.028, 0.02, y)) + f * 0.0011 * hill(hypot(ax - 0.0225, y - l - 0.001), 0.0055);
    d += 0.0022 * hill(hypot((ax - 0.0042) / 0.8, (y - 0.0318) / 0.7, (z - 0.082) / 2), 0.0019);
    d += 0.0012 * hill(under + 0.0118, 0.003) * ease(0.002, -0.006, v) * ease(0.026, 0.015, abs(u)) * +(w > 0);
    const [thick] = coat(x, y, z); return (d - thick) * 0.5; // the locks are steep: a careful distance, or the mesher skips over them
  };
  const f2 = (z: number): number => ease(0.045, 0.062, z);
  /** Fur in rows of soft locks, from the edge of the face backwards, each row lying over the next: how thick it is, and how far along its lock a point is. */
  const coat = (x: number, y: number, z: number): [number, number] => {
    const Y = y - 0.082, Z = z + 0.012, away = (Math.acos(clamp(Z / (hypot(x, Y, Z) || 1), -1, 1)) * 180) / PI, round = atan2(x, Y), side = abs(round);
    // the face has the shape of a heart; under the chin the throat is bare
    const face = 50 - 7 * hill(side, 0.24) + 9 * ease(0.4, 1.4, side) + 9 * ease(1.7, 2.4, side), bare = ease(2.45, 2.2, side - 0.4 * ease(20, -20, Z * 400)), t = (away - face) / 17.5; if (t < -0.1 || bare <= 0) return [0, -1];
    for (let k = 0; k < 6; k++) {
      const many = 6.5 + k * 0.8, f = (round / PI) * many + (k % 2) * 0.5 + 0.16 * noise(round * 4, k * 7, 2), tip = 1 - 2 * abs(f - floor(f) - 0.5), edge = (n: number): number => (n < 0 ? 0 : n * 1.0 + 0.62 + 0.5 * tip * (n === k ? 1 : 0.5)), q = (t - edge(k - 1)) / (edge(k) - edge(k - 1));
      if (q < 1 || k === 5) { const hair = 0.0016 * (1 - 2 * abs(noise(round * 26, t * 2, k))); return [bare * (ease(-0.06, 0.3, t) * (0.0082 + 0.0074 * clamp(q) + hair) * mix(1.25, 1, ease(0.5, 2.5, t))), clamp(q)]; }
    }
    return [0, -1];
  };
  const paint = (x: number, y: number, z: number, k: Mat): void => {
    const [u, v, w] = seen(eye, x, y, z), lids = w > 0 ? opening(eye, u, v) : -1, ax = abs(x), l = m.line(x), [thick, along] = coat(x, y, z);
    [k.r, k.g, k.b] = hue('#e8d8c4');
    // a blush of plum where the face turns away, and a wing of it at the outer corner of each eye
    stain(k, hue('#a87c92'), 0.5 * ease(0.03, 0.055, ax) * ease(0.05, 0.01, z) * ease(0.13, 0.06, y) + 0.4 * ease(-0.01, -0.045, y)); stain(k, hue('#96516c'), 0.75 * f2(z) * hill(y - l, 0.0064) * ease(0.0225, 0.016, ax));
    const q = u - 0.0255, streak = v - 0.003 - 0.5 * q; stain(k, hue(PLUM), 0.85 * ease(-0.006, 0.003, q) * ease(0.032, 0.012, q) * hill(streak, mix(0.005, 0.0014, ease(0, 0.03, q))) * +(w > -0.012));
    // shadow on the upper lid, a dark line along it, and two soft marks where the antennae rise: together they are her eyebrows
    stain(k, hue('#8a5a78'), 0.6 * hill(lids + 0.0045, 0.0062) + 0.4 * ease(0.004, 0.01, v) * hill(lids + 0.012, 0.0075) * +(w > 0)); stain(k, hue('#2a1730'), 0.95 * hill(lids + 0.0006 * +(v > 0), 0.0019 + 0.0009 * +(v > 0)));
    stain(k, hue('#8d6079'), 0.6 * hill(hypot((ax - 0.0165) * 1.1, (y - 0.119) * 0.7), 0.0105) * +(z > 0.04)); stain(k, hue('#d9a28c'), 0.3 * hill(hypot(ax - 0.042, y - 0.036), 0.014) * +(z > 0.02));
    if (along >= 0) { const fur = ease(0, 0.003, thick), h = noise(x * 110, y * 110, z * 110); stain(k, hue('#eee4d0'), fur); stain(k, hue('#c2a27c'), 0.75 * fur * ease(0.5, 0.82, along + 0.08 * h)); stain(k, hue('#6d4260'), 0.92 * fur * ease(0.76, 0.96, along + 0.08 * h)); }
    const wet = m.inside(x, y, z); if (wet > -0.0016) { stain(k, hue('#1c0c14'), ease(0.0795, 0.073, z + 0.3 * ax)); if (z < 0.069 - 0.3 * ax) hollow(k); }
  };
  // small lights on the forehead and the cheekbones: how they whisper
  const spots: [number, number, number][] = [[0, 0.1185, 0.0034], [0, 0.1315, 0.003], [0, 0.1435, 0.0026], [0, 0.1545, 0.0022], [0, 0.1645, 0.0018], [0.0525, 0.0405, 0.0024], [0.0475, 0.0315, 0.002], [0.0405, 0.0245, 0.0017]];
  const lights = union(...spots.flatMap(([x, y, r]) => pair(s => { let z = 0.12; for (let n = 0; n < 80; n++) { const d = shut(x, y, z); if (d < 0.0003) break; z -= max(0.0005, d); } return lit(move(ellipsoid(r * 0.8, r * 1.35, r * 0.7), s * x, y, z), LIGHT, 0.62); })));
  return headOn(b, {
    solid: shut, paint, eye, mouth, surface: 'plaster', color: SHELL, size: LUMEN_SIZE, res: 0.0023, tris: 6400, box: [[-0.108, -0.205, -0.15], [0.108, 0.225, 0.1]], shade: 0.5,
    neck: [[0, -0.03, -0.034], [0, -0.17, -0.055]], extra: { shape: lights, res: 0.0014, tris: 280, box: [[-0.07, 0.015, 0.02], [0.07, 0.175, 0.1]] },
  });
}
/** Two feathered antennae: a stem with a comb of fine barbs on both sides, long in the middle and short at both ends. */
function feelers(b: Folk): Part[] {
  const from = b.at('Head'), bond = (): Bond => [['Head', 1]], stems: Strip[] = [], M = 160, N = 36, vane: Strip = { pos: [], nor: [], idx: [], along: [] };
  for (const s of [1, -1]) {
    const line = through(FEELER, M).map((p): V3 => add(from, [p[0] * s, p[1], p[2]], LUMEN_SIZE)), way = (i: number): V3 => unit(add(line[min(M, i + 2)], line[max(0, i - 2)], -1)), up = (i: number): V3 => unit(cross(way(i), cross([0.3 * s, 0.4, 1], way(i))));
    stems.push(strip(line.filter((_, i) => i % 10 === 0).map((at, k): Step => { const r = mix(0.0064, 0.0024, ((k * 10) / M) ** 0.8); return { at, up: up(k * 10), wide: r, thick: r }; }), 5));
    for (let n = 0; n < N; n++) for (const side of [1, -1]) {
      const t = 0.15 + (0.84 * (n + (side > 0 ? 0 : 0.5))) / N, i = Math.round(t * M), w = way(i), u = up(i), out = unit(cross(w, u)), long = 0.068 * sin(PI * clamp((t - 0.08) / 0.96)) ** 0.8 * (side > 0 ? 1 : 0.86) + 0.007;
      const at = (k: number): V3 => add(add(add(line[i], out, side * long * sin(k * 1.1)), w, long * (1 - cos(k * 1.35)) * 0.95), u, -long * 0.25 * k * k);
      // a blade of three pieces, seen from both sides
      const first = vane.pos.length / 3, steps = [0, 0.4, 0.75, 1], wide = [0.0041, 0.0045, 0.0034, 0.0006];
      for (const face of [1, -1]) steps.forEach((k, q) => { const p = at(k), run = unit(add(at(min(1, k + 0.05)), at(max(0, k - 0.05)), -1)), edge = unit(cross(run, u)); for (const e of [1, -1]) { vane.pos.push(...add(add(p, edge, e * wide[q]), u, face * 0.0005)); vane.nor.push(...unit(add([u[0] * face, u[1] * face, u[2] * face], edge, e * 0.45))); vane.along.push(k); } });
      for (let q = 0; q < 3; q++) for (const f of [0, 1]) { const o = first + f * 8 + q * 2; vane.idx.push(...(f ? [o, o + 1, o + 2, o + 1, o + 3, o + 2] : [o, o + 2, o + 1, o + 1, o + 2, o + 3])); }
    }
  }
  const cream = rgb('#e6dac2'), gold = rgb('#c39a52'), plum = rgb(PLUM), mixed = (a: V3, c: V3, k: number): V3 => [mix(a[0], c[0], k), mix(a[1], c[1], k), mix(a[2], c[2], k)];
  return [laid(b, stems, { surface: 'plaster', color: CREAM, bond, tint: (_p, t) => mixed(cream, gold, 0.6 * ease(0.3, 1, t)) }), laid(b, [vane], { surface: 'cloth', color: CREAM, bond, tint: (_p, t) => mixed(mixed(cream, gold, ease(0.3, 0.7, t)), plum, 0.8 * ease(0.7, 1, t)) })];
}
/** A mantle of fur, in two layers of soft locks, over the shoulders and the places where the wings begin. */
function mantle(b: Folk, over: Distance): Part[] {
  const n = b.joint('neck_01'), throat = limb([0, n[1] - 0.06, n[2] + 0.004], [0, n[1] + 0.13, n[2] - 0.008], 0.05, 0.04), under: Distance = (x, y, z) => melt(over(x, min(y, n[1] + 0.03), z) + max(0, y - n[1] - 0.03), throat.d(x, y, z), 0.05);
  /** Where a point lies on it: the angle round the neck, and how far down it is, 1 at the lower edge. */
  const place = (x: number, y: number, z: number): [number, number] => { const a = atan2(x, z - n[2]), c = max(0, cos(a)), far = 0.205 + 0.095 * c ** 3 + 0.03 * max(0, -cos(a)); return [a, hypot(x, 1.12 * min(0, y - n[1] - 0.02), 0.8 * (z - n[2])) / far]; };
  /** Pointed locks along an edge. */
  const lock = (a: number, many: number, shift: number): number => { const k = (a / PI) * many + shift + 0.22 * noise(a * 5, shift, 1), f = k - floor(k); return 1 - 2 * abs(f - 0.5); };
  const streaks = (a: number, t: number, y: number): number => (1 - 2 * abs(noise(a * 17, t * 4, 3))) * 0.6 + 0.5 * noise(a * 46, t * 8, y * 26);
  const layers = (x: number, y: number, z: number): [number, number, number, number] => {
    const [a, t] = place(x, y, z), d = under(x, y, z), s = streaks(a, t, y), low = 0.86 + 0.17 * lock(a, 9, 0), high = 0.52 + 0.13 * lock(a, 7, 0.5);
    const one = d - 0.026 * sqrt(clamp(1.02 - (t / low) ** 5)) - 0.0026 * s, two = d - 0.043 * sqrt(clamp(1.02 - (t / high) ** 5)) - 0.003 * s; return [carve(one, (t - low) * 0.2, 0.008), carve(carve(two, (t - high) * 0.2, 0.01), y - n[1] - 0.046 - 0.026 * lock(a, 7, 0.2), 0.03), t / low, t / high];
  };
  const fur = tinted(dye(field((x, y, z) => { const [p, q] = layers(x, y, z); return min(p, q) * 0.72; }, [0, n[1] - 0.08, 0, 0.4]), 'cloth', CREAM, { vary: 0.08 }), (x, y, z, o) => {
    const [p, q, t, u] = layers(x, y, z), [a, r] = place(x, y, z), s = streaks(a, r, y), k = p < q ? t : u; stain(o, '#c9b48f', 0.6 * ease(0.15, -0.45, s) + 0.5 * ease(0.62, 0.95, k)); stain(o, '#fbf5e8', 0.7 * ease(0.1, 0.6, s)); if (p < q) stain(o, '#9a6a80', 0.85 * ease(0.78, 0.97, k));
  }), skin = like(b);
  return worn(b, cast(fur, { res: 0.0054, tris: 3000, box: [[-0.3, n[1] - 0.36, -0.27], [0.3, n[1] + 0.1, 0.24]], reach: 0.03, soft: 0.0095 }), { bond: p => { const k = ease(n[1] - 0.03, n[1] + 0.06, p[1]); return k <= 0 ? skin(p) : [...skin(p).map(([name, w]): Bond[number] => [name, w * (1 - k)]), ['spine_03', k * 0.45], ['neck_01', k * 0.55]]; }, spread: true, shade: 0.45 });
}

// wings
/** One wing, folded and hanging: a point at u (0 at the spine, 1 at the front edge) and v (0 at the shoulder, 1 at the hem). It is plum outside and pale inside. */
interface Wing { at: (u: number, v: number) => V3; folds: number; tint: (u: number, v: number, outside: boolean) => V3; rows: number }
function wing(b: Folk, o: { turn: [number, number]; far: number; lift: number; folds: number; deep: number; hem: (u: number) => number; under: number }): Wing['at'] {
  const n = b.at('neck_01'), s = b.at('upperarm_l'), z0 = n[2] - 0.035;
  return (u, v) => {
    const a = (mix(o.turn[0], o.turn[1], u) * PI) / 180, fold = u * o.folds - floor(u * o.folds), wave = 4 * abs(fold - 0.5) - 1, spread = 1 - (1 - v) ** 2.1;
    const start: V3 = [mix(0.018, s[0] + 0.036, u), mix(n[1] - 0.035, s[1] + 0.03, u ** 1.5) - o.under, mix(n[2] - 0.112, s[2] - 0.036, u ** 1.4) - o.under * 0.4];
    // the hem hangs in points, one for every fold
    const hem = o.hem(u) - o.lift * (1 - abs(wave)) * 0 - o.lift * ease(-0.2, 1, wave), r = o.far * mix(0.82, 1, sin(u * PI)) + o.deep * v ** 0.7 * wave;
    const end: V3 = [sin(a) * r, hem, z0 - cos(a) * r];
    return [mix(start[0], end[0], spread), mix(start[1], end[1], v), mix(start[2], end[2], spread) - 0.05 * sin(v * PI) * cos(a)];
  };
}
const FOLDED = { chest: 1.9, low: 0.12 };
/** Wings hang from the back; low down the legs push them a little. */
const wingBond = (p: V3): Bond => {
  const h = clamp((FOLDED.chest - p[1]) / (FOLDED.chest - FOLDED.low)), legs = 0.42 * ease(0.42, 0.95, h), hip = 0.22 * ease(0.2, 0.6, h), left = ease(-0.16, 0.16, p[0]), shin = ease(0.55, 0.9, h) * 0.7;
  return [['spine_03', 1 - legs - hip], ['pelvis', hip], ['thigh_l', legs * left * (1 - shin)], ['calf_l', legs * left * shin], ['thigh_r', legs * (1 - left) * (1 - shin)], ['calf_r', legs * (1 - left) * shin]];
};
function sheet(b: Folk, w: Wing, side: number): Part {
  const U = w.folds * 4, V = w.rows, T = 0.0034, pos: number[] = [], nor: number[] = [], idx: number[] = [], joint: number[] = [], share: number[] = [], tints: V3[] = [], at = (u: number, v: number): V3 => { const p = w.at(clamp(u), clamp(v)); return [p[0] * side, p[1], p[2]]; };
  const face = (u: number, v: number): V3 => { const h = 0.012, a = add(at(u + h, v), at(u - h, v), -1), c = add(at(u, v + h), at(u, v - h), -1); return unit(cross(c, a).map(q => q * side) as V3); };
  for (const outside of [false, true]) for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
    const u = i / U, v = j / V, n = face(u, v), g: V3 = outside ? [-n[0], -n[1], -n[2]] : n, edge = min(i, U - i, V - j) === 0 ? 0.15 : 1, p = add(at(u, v), g, T * edge), bond = wingBond(p), [q, look] = b.spread(p, g, bond), t = tie(bond);
    pos.push(...q); nor.push(...look); joint.push(...t.joint); share.push(...t.share.map(k => k / 255)); tints.push(w.tint(u, v, outside));
  }
  const all = (U + 1) * (V + 1), square = (a: number, c: number, d: number, e: number, turnIt: boolean): void => { idx.push(...(turnIt ? [a, d, c, c, d, e] : [a, c, d, c, e, d])); };
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i; square(a, a + 1, a + U + 1, a + U + 2, side > 0); square(all + a, all + a + 1, all + a + U + 1, all + a + U + 2, side < 0); }
  // close the edges
  const rim: number[] = [...Array.from({ length: V + 1 }, (_, j) => j * (U + 1)), ...Array.from({ length: U }, (_, i) => V * (U + 1) + i + 1), ...Array.from({ length: V }, (_, j) => (V - 1 - j) * (U + 1) + U)];
  rim.slice(1).forEach((c, k) => square(rim[k], c, all + rim[k], all + c, side < 0));
  const n = pos.length / 3; return { skin: { pos: Float32Array.from(pos), nor: Float32Array.from(nor), uv: new Float32Array(n * 2), idx: Uint32Array.from(idx), joint: Uint8Array.from(joint), share: Float32Array.from(share) }, surface: 'cloth', color: CREAM, tint: (_p, _n, i) => tints[i] };
}
function wings(b: Folk): Part[] {
  const cream = rgb(CREAM), sand = rgb('#cbb48c'), plum = rgb(PLUM), deep = rgb(DEEP), gold = rgb(GOLD), blendTo = (...list: [V3, number][]): V3 => list.reduce((a, [c, t]): V3 => [mix(a[0], c[0], t), mix(a[1], c[1], t), mix(a[2], c[2], t)], list[0][0]);
  const fore: Wing = {
    at: wing(b, { turn: [5, 118], far: 0.4, lift: 0.052, folds: 6, deep: 0.03, under: 0, hem: u => 0.66 - 0.2 * ease(0, 0.72, u) + 0.16 * ease(0.78, 1, u) }), folds: 6, rows: 13,
    tint: (u, v, outside) => { const n = noise(u * 7, v * 6, 2), w = u * 6 - floor(u * 6), ridge = abs(2 * abs(w - 0.5)); return outside ? blendTo([plum, 0], [deep, 0.5 * ease(0.3, 1, v)], [gold, 0.8 * ease(0.955, 0.99, v)]) : blendTo([cream, 0], [sand, 0.6 * ease(0.15, 0.5, v + 0.1 * n)], [plum, ease(0.5, 0.82, v + 0.12 * n + 0.05 * ridge)], [deep, 0.6 * ease(0.8, 0.95, v)], [gold, 0.9 * ease(0.955, 0.99, v)]); },
  };
  const hind: Wing = {
    at: wing(b, { turn: [2, 84], far: 0.315, lift: 0.045, folds: 5, deep: 0.026, under: 0.03, hem: u => 0.27 - 0.11 * hill(u - 0.45, 0.3) }), folds: 5, rows: 11,
    tint: (u, v, outside) => { const n = noise(u * 6 + 4, v * 6, 7); return outside ? blendTo([deep, 0], [plum, 0.4 * ease(0.5, 0.9, v)], [gold, 0.8 * ease(0.955, 0.99, v)]) : blendTo([plum, 0], [rgb('#9a6a7c'), 0.7 * ease(0.62, 0.84, v + 0.1 * n)], [sand, 0.8 * ease(0.84, 0.94, v + 0.06 * n)], [gold, 0.9 * ease(0.955, 0.99, v)]); },
  };
  // lines of light run down the folds, each to its own depth, and one ring on every wing: the way they vote
  const lines: Strip[] = [], trace = (w: Wing, s: number, path: [number, number][], wide: number): void => { lines.push(strip(path.map(([u, v], i): Step => { const p = w.at(u, v), a = w.at(min(1, u + 0.02), v), c = w.at(u, min(1, v + 0.02)), up = unit(cross(add(c, p, -1), add(a, p, -1))), e = i === 0 || i === path.length - 1 ? 0.3 : 1; return { at: [p[0] * s, p[1], p[2]], up: [up[0] * s, up[1], up[2]], wide: wide * (path.length === 3 && e < 1 ? 0.12 : e), thick: 0.0064 * (0.6 + 0.4 * e) }; }), 4)); };
  for (const s of [1, -1]) {
    [[0.16, 0.5], [0.1, 0.6], [0.2, 0.64], [0.12, 0.66], [0.2, 0.62], [0.3, 0.56]].forEach(([a, c], k) => { const u = (k + 0.5) / 6; trace(fore, s, Array.from({ length: 9 }, (_, i): [number, number] => [u, mix(a, c, i / 8)]), 0.0052); });
    // two rows of lamps, one on every fold: a yes and a no
    for (let k = 0; k < 6; k++) for (const row of [0, 1]) { const u = (k + 0.5) / 6, v = 0.735 + 0.075 * row - 0.05 * sin(u * PI); trace(fore, s, [[u, v - 0.014], [u, v], [u, v + 0.014]], row ? 0.0075 : 0.0105); }
    [[0.6, 0.86], [0.55, 0.93], [0.6, 0.9], [0.62, 0.84]].forEach(([a, c], k) => { const u = (k + 0.5) / 5; trace(hind, s, Array.from({ length: 6 }, (_, i): [number, number] => [u, mix(a, c, i / 5)]), 0.005); });
  }
  return [...[1, -1].flatMap(s => [sheet(b, fore, s), sheet(b, hind, s)]), laid(b, lines, { surface: 'plaster', color: LIGHT, glow: 0.62, bond: wingBond })];
}
const LUMEN_CUT: Ring[] = [[1.86, 0.146, 0.092, -0.132], [1.75, 0.132, 0.122, -0.104], [1.6, 0.104, 0.1, -0.082], [1.5, 0.12, 0.098, -0.1], [1.38, 0.158, 0.1, -0.138], [1.2, 0.172, 0.12, -0.152], [0.8, 0.186, 0.148, -0.172], [0.4, 0.2, 0.17, -0.19], [0.115, 0.216, 0.19, -0.21]];
/** Under the wings a plain long dress of plum cloth, with one pale panel down the front that catches the light of the others. */
function lumenRobe(b: Folk): { layers: Layer[]; d: Distance } {
  const g = gown(LUMEN_CUT), [shoulder, elbow, wrist, neck, ankle] = ['upperarm_l', 'lowerarm_l', 'hand_l', 'neck_01', 'foot_l'].map(n => b.joint(n)), cuff = wrist[0] + 0.012;
  const bends = foldDepth([{ at: [elbow[0], elbow[1], elbow[2]], reach: 0.09, deep: 0.01, along: 'x', fine: 32 }, { at: [0.07, 1.52, 0.06], reach: 0.12, deep: 0.009, along: 'y', fine: 25 }], 4);
  const upper = cloth(b, 0.0135, both(above(1.55), below(neck[1] - 0.012), inside(0.34)), { drape: 0.026, loose: x => -0.012 * ease(0.2, 0.33, abs(x)) });
  const arm = (x: number, y: number, z: number): number => { const d = hypot(y - shoulder[1], z - mix(shoulder[2], elbow[2], ease(shoulder[0], elbow[0], x))) - mix(0.04, 0.032, ease(shoulder[0], cuff, x)); return d > 0.03 ? d : melt(d, b.distance(x, y, z) - 0.0095, 0.015); };
  /** Half the width of the panel down the front. */
  const half2 = (y: number): number => mix(0.034, 0.078, ease(1.6, 0.2, y));
  const skirt = (x: number, y: number, z: number): number => { const a = atan2(x, z); return g.d(x, y, z) - (0.002 + 0.011 * ease(1.45, g.hem, y)) * (abs(sin(a * 7 + 0.9 * noise(a * 1.5, y, 6))) - 0.6); };
  const shape = field((X, y, z) => {
    const x = abs(X), trunk = melt(melt(upper.d(X, y, z), max(arm(x, y, z) - bends(X, y, z), x - cuff, 0.15 - x), 0.04), max(skirt(X, y, z) - (y > 1.4 ? bends(X, y, z) : 0), y - g.top), 0.04);
    return trunk > 0.05 ? trunk * 0.8 : carve(max(trunk, g.hem - y), -max(skirt(X, y, z) + 0.022, y - 0.38), 0.004) * 0.8;
  }, [0, 1, 0, 1.15]);
  const painted = tinted(dye(shape, 'cloth', PLUM, { vary: 0.12 }), (X, y, z, o) => { stain(o, DEEP, 0.65 * ease(0.9, 0.2, y)); stain(o, '#7d5270', 0.5 * ease(1.5, 1.8, y));
    if (z > 0.01 && abs(y - 1) < 0.83 && abs(X) < half2(y)) { stain(o, CREAM, 1); stain(o, '#a98a9a', 0.75 * ease(0.95, 0.3, y)); stain(o, PLUM, 0.7 * ease(0.45, 0.18, y)); }
    if (y < 0.42 && skirt(X, y, z) < -0.009) stain(o, '#120a12', 0.97); });
  const over = gridded(shape.d, [[-0.3, 1.2, -0.3], [0.3, 2.02, 0.3]], 0.009), area = (d: Distance): Shape => field(d, [0, 0.9, 0, 1.2]);
  /** Things that lie on the front of the dress and follow its folds. */
  const front2 = (x: number, y: number, z: number): number => (z < 0.01 ? 0.1 : y > 1.5 ? shape.d(x, y, z) / 0.8 : skirt(x, y, z));
  const seams = area((x, y, z) => max(abs(front2(x, y, z)) - 0.0098, abs(abs(x) - half2(y)) - 0.0085, abs(y - 1.0) - 0.835) * 0.78);
  const girdle = field((x, y, z) => { const t = y - 1.565 - 0.35 * max(0, z) * 0.3; return max(abs(over(x, y, z) - 0.004) - 0.0065 - 0.0025 * abs(sin(t * 260)), abs(t) - 0.031) * 0.75; }, [0, 1.565, 0, 0.2]);
  const cuffs = field((x, y, z) => { const ax = abs(x), d = arm(ax, y, z), h = ax - cuff; return max(abs(d + 0.001) - 0.0062, abs(h + 0.012) - 0.0135) * 0.8; }, [0, shoulder[1], 0, 1.1]);
  const shoes = cloth(b, 0.009, both(below(0.24), above(0.006)), { drape: 0.012, folds: [{ at: [ankle[0], ankle[1] + 0.05, ankle[2]], reach: 0.07, deep: 0.007, along: 'y', fine: 34 }] });
  return {
    d: over,
    layers: [
      { shape: painted, tris: 4300, res: 0.0062 }, { shape: dye(girdle, 'leather', '#a67c3a'), tris: 480, res: 0.0046 }, { shape: dye(cuffs, 'bronze', GOLD), tris: 360, res: 0.0042 },
      { shape: dye(field((x, y, z) => max(abs(skirt(x, y, z) + 0.0045) - 0.0105, abs(y - g.hem - 0.016) - 0.0185) * 0.8, [0, g.hem, 0, 0.35]), 'leather', '#a67c3a'), tris: 520, res: 0.0055 },
      { shape: dye(seams, 'leather', '#a67c3a'), tris: 640, res: 0.0055 }, { shape: dye(shoes, 'leather', DEEP), tris: 520 },
    ],
  };
}
function luminary(): Made {
  const body = lumenBody(), robe = lumenRobe(body), hue = onSlot(SHELL), pale = hue('#e3d6bd'), dark = hue(PLUM);
  const fingers = (t: number, _p: V3, n: V3): V3 => { const k = 0.9 * ease(0.3, 0.8, t + 0.08 * n[1]); return [mix(pale[0], dark[0], k), mix(pale[1], dark[1], k), mix(pale[2], dark[2], k)]; };
  return { body, layers: robe.layers, look: { 1: SHELL, 6: '#c8923a' }, parts: [...lumenHead(body), ...feelers(body), ...mantle(body, robe.d), ...wings(body), hands(body, 'plaster', fingers)] };
}

// ---- everybody ------------------------------------------------------------------------------------------------------------
type Made = Omit<Person, 'name'>;
/** Somebody, made only when the baker asks for them: a body is a lot of work. */
function somebody(name: string, make: () => Made): Person {
  let made: Made | null = null; const get = (): Made => (made ??= make());
  return {
    name,
    get body() { return get().body; }, get layers() { return get().layers; }, get parts() { return get().parts; }, get look() { return get().look; },
    get finish() { return get().finish; }, get wear() { return get().wear; }, get aoReach() { return get().aoReach; }, get res() { return get().res; },
  };
}
const only = process.env.ONLY;
const everybody: Person[] = [
  somebody('folk_colloquy', scholar), somebody('suit_remainder', remainderSuit), somebody('face_remainder', remainderFace),
  somebody('folk_longtow', hauler), somebody('folk_moth', luminary),
];
export const models: Person[] = everybody.filter(p => !only || new RegExp(only).test(p.name));
