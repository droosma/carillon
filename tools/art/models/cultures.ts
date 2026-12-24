// The other peoples, human and nearly human, and the scavengers. Each has its own silhouette, its own two or three colours
// and its own way of making things. How people are made is in docs/PEOPLE.md; the field suit in people.ts is the reference.
//
//   1. faces: what shaped() cannot do (years, lines, moods, a broken nose), and the bare head as a mesh
//   2. bodies that carry cloth which hangs free, and a list to dress them with
//   3. a small workshop: places on a body, ropes, shells, quilting, weaving, foil, patches
//   4. the people, one function each
//   5. the list of models
import { MeshoptSimplifier } from 'meshoptimizer';
import { bone, BONES } from '../../../src/view/bones.ts';
import { keep, puff, shareOf, type Layer, type Part, type Person } from '../people/bake.ts';
import { Body, normals, top, type Base, type Build, type P, type Skin } from '../people/body.ts';
import { shaped } from '../people/face.ts';
import { above, band, below, both, dye, foldDepth, front, half, inside, lit, sleeve, type Fold } from '../people/wear.ts';
import {
  blend, box, clip, cut, cyl, ellipsoid, facets, fbm, field, limb, move, noise, paint, rgb, sphere, tinted, torus, turn, union,
  type Look, type Mat, type Shape, type V3,
} from '../sdf.ts';
import { SURFACES, type Surface } from '../surfaces.ts';

const { abs, atan2, cos, exp, floor, hypot, max, min, PI, sin, sqrt } = Math;
const RAD = PI / 180;
type P3 = [number, number, number];
type Bend = (p: P, base: Base) => P;
/** A number for every place. */
type Field = (x: number, y: number, z: number) => number;

// ---- small sums ----------------------------------------------------------------------------------------------------------
const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** 0 before a, 1 after b, and smooth in between. Also works downwards. */
const ease = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** A soft bump of height 1 round 0, as wide as r. */
const bump = (d: number, r: number): number => exp(-((d / r) ** 2));
const dot = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const plus = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const minus = (a: P3, b: P3): P3 => plus(a, b, -1);
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: P3): P3 => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const SIDES = [1, -1] as const;
type Side = 1 | -1;

// ==== 1. faces ============================================================================================================
/** Where things are in the source heads, in metres. The same places that face.ts uses, and the joint the head turns on. */
const MARKS = {
  male: { eye: [0.0315, 1.699, 0.068], nose: [0, 1.656, 0.112], mouth: [0, 1.626, 0.092], chin: [0, 1.588, 0.08], brow: 1.714, turn: [1.6, -0.017] },
  female: { eye: [0.031, 1.6565, 0.064], nose: [0, 1.616, 0.106], mouth: [0, 1.587, 0.088], chin: [0, 1.548, 0.076], brow: 1.673, turn: [1.55, -0.011] },
};
/** One change after the other. */
const all = (...bends: Bend[]): Bend => (p, base) => bends.reduce((q, f) => f(q, base), p);

/** What the years do to the shape of a face: it sinks in under the bone and gathers below it. */
const aged = (k: number): Bend => ([x0, y0, z0], base) => {
  const m = MARKS[base], s = x0 < 0 ? -1 : 1, ax = abs(x0);
  if (y0 < m.chin[1] - 0.14) return [x0, y0, z0];
  const at = (x: number, y: number, z: number, rx: number, ry: number, rz = 0.035) => bump(ax - x, rx) * bump(y0 - y, ry) * bump(z0 - z, rz);
  let x = ax, y = y0, z = z0;
  const temple = at(0.066, m.eye[1] + 0.018, 0.03, 0.02, 0.02), jowl = at(0.04, m.chin[1] + 0.018, 0.05, 0.016, 0.014);
  x += k * (jowl * 0.004 - temple * 0.005);
  y -= k * (jowl * 0.006 + 0.0035 * at(0.044, m.brow, m.eye[2], 0.016, 0.01));
  const bag = at(m.eye[0], m.eye[1] - 0.017, m.eye[2] + 0.012, 0.017, 0.006);
  const under = at(m.eye[0] + 0.003, m.eye[1] - 0.028, m.eye[2] + 0.012, 0.018, 0.006);
  z += k * (0.0032 * bag - 0.003 * under - 0.0035 * at(0, m.mouth[1], m.mouth[2], 0.024, 0.01));
  // two cords in the neck
  const high = ease(m.chin[1] - 0.12, m.chin[1] - 0.07, y0) * (1 - ease(m.chin[1] - 0.045, m.chin[1] - 0.02, y0));
  z += k * 0.005 * bump(ax - 0.017, 0.008) * high * ease(0, 0.03, z0);
  return [s * x, y, z];
};
/** A nose that was broken once, to the left or the right. */
const crooked = (k: number): Bend => ([x, y, z], base) => {
  const m = MARKS[base].nose, ridge = bump(y - m[1] - 0.014, 0.013) * bump(x, 0.02) * ease(m[2] - 0.045, m[2] - 0.02, z);
  const tip = bump(y - m[1] + 0.002, 0.01) * bump(x, 0.02) * ease(m[2] - 0.04, m[2] - 0.015, z);
  return [x + k * 0.0045 * ridge - k * 0.0018 * tip, y, z];
};
/** One corner of the mouth up, the other down. */
const smirk = (k: number): Bend => ([x, y, z], base) => {
  const m = MARKS[base].mouth, w = bump(abs(x) - 0.024, 0.014) * bump(y - m[1], 0.012) * ease(m[2] - 0.05, m[2] - 0.02, z);
  return [x, y + k * 0.0035 * w * Math.sign(x), z];
};
/** What somebody usually thinks: brows up in the middle is kind or worried, down is stern; and the corners of the mouth. */
const mood = (o: { inner?: number; outer?: number; smile?: number }): Bend => ([x, y0, z], base) => {
  const m = MARKS[base], ax = abs(x), ahead = ease(m.eye[2] - 0.04, m.eye[2] - 0.01, z), high = bump(y0 - m.brow - 0.002, 0.012) * ahead;
  let y = y0 + 0.0052 * high * ((o.inner ?? 0) * bump(ax - 0.012, 0.011) + (o.outer ?? 0) * bump(ax - 0.046, 0.013));
  y += 0.0042 * (o.smile ?? 0) * bump(ax - 0.027, 0.012) * bump(y0 - m.mouth[1], 0.011) * ease(m.mouth[2] - 0.05, m.mouth[2] - 0.02, z);
  return [x, y, z];
};
/** The head tipped back (degrees) and carried forward (metres): how somebody holds themselves. */
const carried = (back: number, ahead = 0): Bend => ([x, y, z], base) => {
  const [jy, jz] = MARKS[base].turn, w = ease(jy - 0.09, jy + 0.03, y), a = back * RAD * w, dy = y - jy, dz = z - jz;
  return w ? [x, jy + dy * cos(a) + dz * sin(a), jz + dz * cos(a) - dy * sin(a) + ahead * w] : [x, y, z];
};
/** A flatter chest, for whoever wears something stiff over it: nothing comes farther forward than the ribs do. */
const flat = (k: number): Bend => ([x, y, z], base) => {
  if (base === 'male' || y < 1.12 || y > 1.46) return [x, y, z];
  const limit = 0.103 - 0.052 * ease(1.25, 1.43, y) - 0.03 * ease(0.09, 0.16, abs(x));
  return [x, y, mix(z, min(z, limit + (z - limit) * 0.12), k)];
};
/** Legs thinner or thicker than the arms. */
const legsBy = (k: number): Bend => ([x, y, z]) => {
  const t = ease(0.95, 0.8, y) * (k - 1), c = x < 0 ? -0.1125 : 0.1125;
  return [x + (x - c) * t, y, z + (z + 0.042) * t];
};
/** Arms thicker or thinner than the legs. */
const armsBy = (k: number): Bend => ([x, y, z], base) => {
  const mid = base === 'male' ? 1.4555 : 1.418, t = ease(0.19, 0.3, abs(x)) * ease(0.72, 0.62, abs(x)) * (k - 1);
  return [x, y + (y - mid) * t, z + (z + 0.058) * t];
};
/** Ears that lie flat in the side of the head. */
const pressed = (to = 0.0725): Bend => ([x, y, z], base) => {
  const e = base === 'male' ? 1.688 : 1.646, w = ease(0.062, 0.045, abs(y - e)) * ease(-0.125, -0.095, z) * ease(0.04, 0.026, z);
  return [Math.sign(x) * mix(abs(x), min(abs(x), to), w), y, z];
};
/** A ridge of bone over the eyes. */
const browed = (k: number): Bend => ([x, y, z], base) => {
  const m = MARKS[base], over = bump(y - m.brow - 0.001, 0.0125) * ease(0.078, 0.05, abs(x)) * ease(0.02, 0.06, z);
  return [x * (1 + 0.05 * k * over), y - 0.004 * k * over, z + 0.0105 * k * over];
};

/** Lines in a skin, drawn in the space of a face: from the middle between the eyes, in metres, x outwards. */
type Line = { pts: [number, number][]; deep: number; wide?: number };
const LINES: Line[] = [
  ...[0.036, 0.047, 0.058].map((y, i): Line => ({ pts: [[0, y - 0.002], [0.018, y + 0.001], [0.038 - i * 0.004, y - 0.003]], deep: 0.0015 })),
  { pts: [[0.007, 0.012], [0.0065, 0.026]], deep: 0.0016 },
  ...[0.013, 0, -0.012].map((y): Line => ({ pts: [[0.05, 0.001 + y * 0.35], [0.069, 0.001 + y]], deep: 0.0014 })),
  { pts: [[0.016, -0.018], [0.031, -0.024], [0.046, -0.018]], deep: 0.0013 },
  { pts: [[0.018, -0.044], [0.028, -0.057], [0.033, -0.074]], deep: 0.0024, wide: 0.0032 },
  { pts: [[0.027, -0.082], [0.027, -0.1]], deep: 0.0018 },
  { pts: [[0.056, -0.03], [0.058, -0.056], [0.05, -0.084]], deep: 0.0014 },
  { pts: [[0.045, -0.044], [0.046, -0.066]], deep: 0.0011 },
  ...[0.004, 0.011].map((x): Line => ({ pts: [[x, -0.062], [x * 1.25, -0.072]], deep: 0.0009, wide: 0.0018 })),
];
const lineDistance = (x: number, y: number, pts: [number, number][]): number => {
  let best = 9;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], ex = bx - ax, ey = by - ay;
    const t = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey));
    best = min(best, hypot(x - ax - ex * t, y - ay - ey * t));
  }
  return best;
};

/** Cut every triangle whose points all pass into four, and its neighbours so that no gaps appear. */
function finer(s: Skin, test: (x: number, y: number, z: number) => boolean): Skin {
  const pos = [...s.pos], nor = [...s.nor], uv = [...s.uv], joint = [...s.joint], share = [...s.share], idx: number[] = [];
  const key = (i: number) => [0, 1, 2].map(k => Math.round(pos[i * 3 + k] * 20000)).join();
  const place = Array.from({ length: s.pos.length / 3 }, (_, i) => key(i));
  const edge = (a: number, b: number) => (place[a] < place[b] ? `${place[a]}|${place[b]}` : `${place[b]}|${place[a]}`);
  const tris = Array.from({ length: s.idx.length / 3 }, (_, t) => [s.idx[t * 3], s.idx[t * 3 + 1], s.idx[t * 3 + 2]]);
  const split = new Set<string>(), passes = (i: number) => test(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  for (const t of tris) if (t.every(passes)) for (let k = 0; k < 3; k++) split.add(edge(t[k], t[(k + 1) % 3]));
  const made = new Map<string, number>();
  /** The point halfway between two others. */
  const middle = (a: number, b: number): number => {
    const id = a < b ? `${a},${b}` : `${b},${a}`, had = made.get(id);
    if (had !== undefined) return had;
    const n = pos.length / 3;
    for (let k = 0; k < 3; k++) {
      pos.push((pos[a * 3 + k] + pos[b * 3 + k]) / 2);
      nor.push((nor[a * 3 + k] + nor[b * 3 + k]) / 2);
    }
    for (let k = 0; k < 2; k++) uv.push((uv[a * 2 + k] + uv[b * 2 + k]) / 2);
    const sum = new Map<number, number>();
    for (const i of [a, b]) for (let k = 0; k < 4; k++) sum.set(joint[i * 4 + k], (sum.get(joint[i * 4 + k]) ?? 0) + share[i * 4 + k] / 2);
    const four = top(sum);
    joint.push(...four.joint);
    share.push(...four.share.map(v => v / 255));
    made.set(id, n);
    return n;
  };
  for (const [a, b, c] of tris) {
    const [p, q, r] = [split.has(edge(a, b)), split.has(edge(b, c)), split.has(edge(c, a))], n = +p + +q + +r;
    if (n === 3) { const x = middle(a, b), y = middle(b, c), z = middle(c, a); idx.push(a, x, z, x, b, y, z, y, c, x, y, z); continue; }
    if (n === 0) { idx.push(a, b, c); continue; }
    // turn it so that the cut edges come first
    const [A, B, C] = n === 1 ? (p ? [a, b, c] : q ? [b, c, a] : [c, a, b]) : p && q ? [a, b, c] : q && r ? [b, c, a] : [c, a, b], x = middle(A, B);
    if (n === 1) idx.push(A, x, C, x, B, C);
    else { const y = middle(B, C); idx.push(x, B, y, A, x, y, A, y, C); }
  }
  return {
    pos: Float32Array.from(pos), nor: Float32Array.from(nor), uv: Float32Array.from(uv), idx: Uint32Array.from(idx),
    joint: Uint8Array.from(joint), share: Float32Array.from(share),
  };
}

await MeshoptSimplifier.ready;
/** The same mesh with fewer triangles. Only for parts whose colour does not depend on a picture. */
function lighter(s: Skin, tris: number): Skin {
  if (s.idx.length / 3 <= tris) return s;
  const idx = MeshoptSimplifier.simplify(s.idx.slice(), s.pos, 3, tris * 3, 0.02, [])[0], used = new Set(idx);
  const small = keep({ ...s, idx }, i => used.has(i));
  return { ...small, nor: normals(small) };
}

const HEAD = new Set([bone('Head'), bone('neck_01')]);
const HAND = new Set(BONES.map((b, i) => (/^(hand|thumb|index|middle|ring|pinky)_/.test(b) ? i : -1)).filter(i => i >= 0));
interface Eye { x: number; y: number; z: number; r: number }
/** Where the left eye is on this body, and how large. */
function eyeOf(b: Body): Eye {
  const p = b.eyes.pos, lo: P3 = [9, 9, 9], hi: P3 = [-9, -9, -9];
  for (let i = 0; i < p.length; i += 3) {
    if (p[i] <= 0) continue;
    for (let k = 0; k < 3; k++) { lo[k] = min(lo[k], p[i + k]); hi[k] = max(hi[k], p[i + k]); }
  }
  return { x: (lo[0] + hi[0]) / 2, y: (lo[1] + hi[1]) / 2, z: hi[2], r: (hi[0] - lo[0]) / 2 };
}
/** How large a head is, against the ones that the hair and the lines were drawn for. */
const sizeOf = (b: Body): number => (b.build.head / 1.13) * (b.build.tall / (b.build.base === 'female' ? 1.7 : 1.8));

interface HeadLook {
  /** Where the bare neck begins, as a height. */ from?: number;
  /** Show the skin below the neck too, as far out as this: for an open collar. */ open?: number;
  age?: number;
  /** How deep the lines are cut, 1 for somebody very old. */ lines?: number;
  brows?: boolean;
  /** How heavy the brows are: 1 as they came. */ brow?: number;
  /** Leave out the skull above the hairline and behind the ears: there is hair or a hood over it. */ covered?: boolean;
  /** Eyelids that have never been open. */ shut?: boolean;
}
/** The bare head and neck, the eyes and the brows. */
function head(b: Body, o: HeadLook = {}): Part[] {
  const s = b.skin, woman = b.build.base === 'female', eye = eyeOf(b), cutAt = o.from ?? b.joint('neck_01')[1] - 0.03;
  const at = skull(b), hid = (x: number, y: number, z: number): boolean => {
    const [, h, front] = at.into(x, y, z);
    return h > 0.2 || (h > 0.12 && front < 0.014) || (h > 0.045 && front < -0.051);
  };
  let skin = keep(s, i => {
    const [x, y, z] = [s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]];
    return y > cutAt && (shareOf(s, i, HEAD) > 0.2 || abs(x) < (o.open ?? 0)) && !(o.covered && hid(x, y, z));
  });
  if (o.lines) skin = lined(skin, at, at.into(eye.x, eye.y, eye.z)[1], o.lines);
  const chin = b.joint('Head')[1] + 0.055 * b.build.head, uv = skin.uv;
  /** The painted faces lie side by side: a man on the left, a woman on the right. */
  const face = (i: number): [number, number] => {
    const u = uv[i * 2] / 0.52, v = uv[i * 2 + 1] / 0.52;
    return u < 1 && v < 1 ? [(woman ? 0.5 : 0) + min(0.998, u) * 0.5, v] : [0, 0];
  };
  const jaw = ([, y, z]: V3): number => clamp((chin + 0.018 - y) / 0.02) * clamp((z - 0.02) / 0.04);
  const parts: Part[] = [{ skin, surface: 'skin', color: '#ffffff', slot: 1, age: o.age ?? 0, face, jaw }], ball = b.eyes.pos;
  if (o.shut) parts.push(...closed(b, eye));
  else {
    // only the front of an eye is ever seen
    const front = keep(b.eyes, i => ball[i * 3 + 2] > eye.z - eye.r * 1.15), at = front.pos;
    const look = (i: number): [number, number] => [0.5 + (abs(at[i * 3]) - eye.x) * Math.sign(at[i * 3]) / eye.r / 2, 0.5 + (at[i * 3 + 1] - eye.y) / eye.r / 2];
    parts.push({ skin: front, surface: 'skin', color: '#ffffff', slot: 6, on: 'Head', face: look });
  }
  if (o.brows !== false) parts.push({ skin: thinned(lighter(b.brows, 560), o.brow ?? 1), surface: 'cloth', color: '#d8d8d8', slot: 2, on: 'Head' });
  return parts;
}
/** Brows, plucked or heavy: every slice of them gets thinner round its own middle. */
function thinned(s: Skin, k: number): Skin {
  if (k === 1) return s;
  const pos = s.pos.slice(), slice = (i: number) => Math.round(pos[i] / 0.004), mid = new Map<number, [number, number]>();
  for (let i = 0; i < pos.length; i += 3) { const m = mid.get(slice(i)) ?? [9, -9]; mid.set(slice(i), [min(m[0], pos[i + 1]), max(m[1], pos[i + 1])]); }
  for (let i = 0; i < pos.length; i += 3) { const [lo, hi] = mid.get(slice(i))!, c = (lo + hi) / 2; pos[i + 1] = c + (pos[i + 1] - c) * k; }
  return { ...s, pos };
}
/** Cut the lines of a life into a face. `eyes` is how high they are in the space of the head. */
function lined(s: Skin, at: Skull, eyes: number, deep: number): Skin {
  const face = ([x, y, z]: P3) => z > 0.015 && y > eyes - 0.115 && y < eyes + 0.075 && abs(x) < 0.085;
  /** Only where there are lines does the mesh have to be fine. */
  const near = (x: number, y: number, z: number) => { const p = at.into(x, y, z); return face(p) && LINES.some(l => lineDistance(abs(p[0]), p[1] - eyes, l.pts) < 0.0115); };
  const skin = finer(s, near), { pos, nor } = skin;
  for (let i = 0; i < pos.length; i += 3) {
    const p = at.into(pos[i], pos[i + 1], pos[i + 2]);
    if (!face(p)) continue;
    let d = 0;
    for (const l of LINES) { const far = lineDistance(abs(p[0]), p[1] - eyes, l.pts), w = l.wide ?? 0.0024; d += l.deep * (bump(far, w) - 0.45 * bump(far - w * 2, w)); }
    for (let k = 0; k < 3; k++) pos[i + k] -= nor[i + k] * d * deep * at.k;
  }
  return { ...skin, nor: normals(skin) };
}
/** Eyelids that have grown together: a smooth dome over each eye, and the faint line where they would open. */
function closed(b: Body, eye: Eye): Part[] {
  const lids = new Pieces(b, 'Head'), line = new Pieces(b, 'Head'), r = eye.r * 1.2, mid = eye.z - eye.r;
  const on = (s: Side, r0: number) => (across: number, up: number): Spot => {
    const out: P3 = [s * sin(across * RAD) * cos(up * RAD), sin(up * RAD), cos(across * RAD) * cos(up * RAD)];
    return { at: [s * eye.x + out[0] * r0, eye.y + out[1] * r0, mid + out[2] * r0], out };
  };
  for (const s of SIDES) {
    const dome = on(s, r), edge = on(s, r * 1.012);
    lids.strip((u, v) => dome(mix(-72, 72, u), mix(-62, 66, v)), 9, 9, 0);
    line.strip((u, v) => { const a = mix(-58, 60, u); return edge(a, -24 - 11 * cos(a * 1.4 * RAD) + (v - 0.5) * 7 * sin(u * PI)); }, 9, 1, 0);
  }
  return [lids.part('skin', '#efdfd8', { slot: 1 }), line.part('skin', '#8a5f55', { slot: 1 })];
}
/** Bare hands with their wrists, or the same hands in gloves. */
function hands(b: Body, glove: string | null = null, thick = 0.0032, surface: Surface = 'leather'): Part {
  const wrist = b.joint('hand_l')[0] - 0.055, s = lighter(keep(b.skin, i => shareOf(b.skin, i, HAND) > 0.45 || abs(b.skin.pos[i * 3]) > wrist), 1900);
  return glove ? { skin: puff(s, thick), surface, color: glove } : { skin: s, surface: 'skin', color: '#ffffff', slot: 1 };
}

// ==== 2. bodies with loose cloth, and what they wear ======================================================================
/** Bones that carry a point, with their shares, and how much of the point they carry; the skin below it carries the rest. */
interface Hold { free: number; by: [name: string, share: number][] }
/** A body that also carries cloth which hangs free: a skirt, a cloak. Such cloth goes with the bones you give it. */
class Figure extends Body {
  private readonly hung: { shape: Shape; how: (p: V3) => Hold }[] = [];
  /** How far the head is tipped back (degrees) and carried forward (metres). */ readonly poise: { back: number; ahead: number };
  constructor(build: Build, bend: Bend, poise: { back?: number; ahead?: number } = {}) {
    const { back = 0, ahead = 0 } = poise;
    super(build, all(bend, carried(back, ahead)));
    this.poise = { back, ahead };
  }
  /** How the layer moves that is being made at this moment; null: with the skin. Unknown while nothing is being made. */ now: ((p: V3) => Hold) | null | undefined;
  /** Say how a piece of cloth moves. */
  hang<S extends Shape>(shape: S, how: (p: V3) => Hold): S {
    this.hung.push({ shape, how });
    return shape;
  }
  /** How a layer moves: painting a shape does not change its distances, so that is how it is known again. */
  holdOf(shape: Shape): ((p: V3) => Hold) | null { return this.hung.find(h => h.shape.d === shape.d)?.how ?? null; }
  override weigh(p: V3): { joint: number[]; share: number[] } {
    let how = this.now;
    if (how === undefined) {
      // something that lies on top of the clothes: look which piece is under it
      const under = this.hung.find(({ shape: { b: [x, y, z, r], d } }) => hypot(p[0] - x, p[1] - y, p[2] - z) < r + 0.01 && abs(d(...p)) < 0.0024);
      how = under?.how ?? null;
    }
    if (!how) return super.weigh(p);
    const { free, by } = how(p), sum = new Map<number, number>(), whole = by.reduce((n, [, v]) => n + v, 0) || 1;
    const give = (i: number, v: number) => { if (v > 0.001) sum.set(i, (sum.get(i) ?? 0) + v); };
    for (const [name, v] of by) give(bone(name), (v / whole) * free);
    if (free < 0.999) { const own = super.weigh(p); own.joint.forEach((j, k) => give(j, (own.share[k] / 255) * (1 - free))); }
    return top(sum);
  }
}
/** The places that clothes are cut to. */
const marks = (b: Body) => ({
  neck: b.joint('neck_01'), head: b.joint('Head'), chest: b.joint('spine_03'), waist: b.joint('spine_02'), hip: b.joint('pelvis'),
  shoulder: b.joint('upperarm_l'), elbow: b.joint('lowerarm_l'), wrist: b.joint('hand_l'),
  thigh: b.joint('thigh_l'), knee: b.joint('calf_l'), ankle: b.joint('foot_l'), toe: b.joint('ball_l'),
});
/** How a skirt or the lower half of a coat moves: with both thighs, and a little with the shins. */
function skirted(b: Body, o: { from?: number; follow?: number; shin?: number } = {}): (p: V3) => Hold {
  const m = marks(b), from = o.from ?? m.hip[1] + 0.03, follow = o.follow ?? 0.92, shin = o.shin ?? 0.5;
  return p => {
    const legs = ease(from, from - 0.24, p[1]) * follow, left = ease(-0.12, 0.12, p[0]), low = ease(m.knee[1] + 0.1, m.knee[1] - 0.22, p[1]) * shin;
    return {
      free: ease(from + 0.05, from - 0.06, p[1]),
      by: [
        ['pelvis', 1 - legs],
        ['thigh_l', legs * left * (1 - low)], ['calf_l', legs * left * low],
        ['thigh_r', legs * (1 - left) * (1 - low)], ['calf_r', legs * (1 - left) * low],
      ],
    };
  };
}
/** How a cloak moves: it hangs from the shoulders, falls past the hips, and the legs push it a little. */
function cloaked(b: Body, follow = 0.5): (p: V3) => Hold {
  const m = marks(b);
  return p => {
    const high = ease(m.waist[1] - 0.08, m.chest[1] + 0.1, p[1]), legs = ease(m.hip[1] + 0.02, m.hip[1] - 0.38, p[1]) * follow, left = ease(-0.16, 0.16, p[0]), low = ease(m.knee[1] + 0.1, m.knee[1] - 0.3, p[1]) * 0.45;
    return {
      free: 1,
      by: [
        ['spine_03', high], ['pelvis', (1 - high) * (1 - legs)],
        ['thigh_l', (1 - high) * legs * left * (1 - low)], ['calf_l', (1 - high) * legs * left * low],
        ['thigh_r', (1 - high) * legs * (1 - left) * (1 - low)], ['calf_r', (1 - high) * legs * (1 - left) * low],
      ],
    };
  };
}
/** Somebody's clothes, in the order they are put on. */
class Outfit {
  readonly layers: Layer[] = [];
  private readonly body: Figure;
  constructor(body: Figure) { this.body = body; }
  /** Cloth: it moves with the skin below it, or as the body was told by `hang`. */
  soft(shape: Shape, tris: number, res = 0.006, whole = false): void {
    const { body } = this, how = body.holdOf(shape);
    // colours are only asked for while a layer is being made, so this is the moment to say which one it is
    this.layers.push({ shape: { d: shape.d, b: shape.b, m: (x, y, z, o) => { body.now = how; shape.m(x, y, z, o); } }, tris, res, whole });
  }
  /** Something hard, fixed to one bone. */
  hard(on: string, shape: Shape, tris: number, res = 0.0042, whole = false): void { this.layers.push({ shape, on, tris, res, whole }); }
  /** Something hard on both sides. */
  pair(on: string, make: (s: Side) => Shape, tris: number, res = 0.0042, whole = false): void {
    for (const s of SIDES) this.hard(`${on}_${s > 0 ? 'l' : 'r'}`, make(s), tris, res, whole);
  }
}

// ==== 3. a small workshop =================================================================================================
/** Round the whole figure, for shapes that have no end of their own. */
const EVERYWHERE: Shape['b'] = [0, 0.95, 0, 1.4];

// ---- places on a body ----------------------------------------------------------------------------------------------------
/** A place on the skin and the way out from there. */
interface Spot { at: P3; out: P3 }
/** The first place where a line from inside the body comes out. */
function touch(b: Body, from: P3, way: P3, wide = 0.014): Spot {
  const v = unit(way);
  let r = 0;
  for (let k = 0; k < 90; k++) {
    const d = b.distance(from[0] + v[0] * r, from[1] + v[1] * r, from[2] + v[2] * r);
    if (d > -0.0004) break;
    r += max(0.0006, -d * 0.85);
  }
  const at = plus(from, v, r);
  return { at, out: facing(b, at, wide) };
}
/** Which way the skin faces near a point, measured over a little width so that small muscles do not matter. */
function facing(b: Body, [x, y, z]: P3, h = 0.014): P3 {
  const d = b.distance;
  return unit([d(x + h, y, z) - d(x - h, y, z), d(x, y + h, z) - d(x, y - h, z), d(x, y, z + h) - d(x, y, z - h)]);
}
/** On the trunk: a height, and an angle round it (0 front, 90 left, 180 back). */
const onTrunk = (b: Body, y: number, angle: number): Spot => touch(b, [0, y, -0.02], [sin(angle * RAD), 0, cos(angle * RAD)]);
/** On an arm: so far from the middle (negative: the right arm), and an angle round it (0 front, 90 top, which is outside once the arm hangs). */
function onArm(b: Body, x: number, angle: number): Spot {
  const m = marks(b), t = abs(x), z = t < m.elbow[0] ? mix(m.shoulder[2], m.elbow[2], (t - m.shoulder[0]) / (m.elbow[0] - m.shoulder[0])) : mix(m.elbow[2], m.wrist[2], (t - m.elbow[0]) / (m.wrist[0] - m.elbow[0]));
  return touch(b, [x, m.shoulder[1], z], [0, sin(angle * RAD), cos(angle * RAD)]);
}
/** On a leg: a side, a height, and an angle round it (0 front, 90 outside). */
function onLeg(b: Body, s: Side, y: number, angle: number): Spot {
  const m = marks(b), z = y > m.knee[1] ? mix(m.knee[2], m.thigh[2], (y - m.knee[1]) / (m.thigh[1] - m.knee[1])) : mix(m.ankle[2], m.knee[2], (y - m.ankle[1]) / (m.knee[1] - m.ankle[1]));
  return touch(b, [s * m.knee[0], y, z], [s * sin(angle * RAD), 0, cos(angle * RAD)]);
}
/** Where a line from outside meets a shape: for things that lie on top of clothes. A line that misses stops where it was nearest. */
function meet(s: Shape, from: P3, way: P3): Spot {
  const v = unit(way), f = s.d;
  let p = from, best = 9, at = from, gone = 0;
  for (let k = 0; k < 200 && gone < 0.8; k++) {
    const d = f(...p);
    if (d < best) { best = d; at = p; }
    if (d < 0.0004) break;
    const step = max(0.0004, d * 0.8);
    gone += step;
    p = plus(p, v, step);
  }
  const [x, y, z] = at, h = 0.006, n = unit([f(x + h, y, z) - f(x - h, y, z), f(x, y + h, z) - f(x, y - h, z), f(x, y, z + h) - f(x, y, z - h)]);
  return { at, out: dot(n, v) < -0.05 ? n : unit([-v[0], -v[1], -v[2]]) };
}
/** The outline of trunk or legs at a height, as an oval round an upright line, with something added for what is worn under it. */
function girth(b: Body, y: number, z: number, more: number | [side: number, front: number, back: number] = 0): Ring {
  const p = b.skin.pos, out = [0, 0, 0], arm = b.joint('upperarm_l')[0] + 0.06;
  for (let i = 0; i < p.length; i += 3) {
    if (abs(p[i + 1] - y) > 0.022 || abs(p[i]) > arm) continue;
    out[0] = max(out[0], abs(p[i]));
    // legs stand beside the middle, where an oval is already narrower
    const wide = 1 / sqrt(max(0.3, 1 - (p[i] / (arm + 0.02)) ** 2));
    out[1] = max(out[1], (p[i + 2] - z) * wide);
    out[2] = max(out[2], (z - p[i + 2]) * wide);
  }
  const [s, f, k] = typeof more === 'number' ? [more, more, more] : more;
  return [y, out[0] + s, out[1] + f, out[2] + k];
}
/** The part of the bare skin that passes a test: an arm, a throat. */
function bare(b: Body, tris: number, test: (x: number, y: number, z: number) => boolean): Part {
  const p = b.skin.pos;
  return { skin: lighter(keep(b.skin, i => test(p[i * 3], p[i * 3 + 1], p[i * 3 + 2])), tris), surface: 'skin', color: '#ffffff', slot: 1 };
}
/** The opening of a shirt round the neck: an oval seen from above. `edge` is the line where it lies on the cloth, for a rolled border. */
interface Neckhole { where: Shape; edge: (on: Shape, lift?: number) => P3[] }
function neckhole(b: Body, side: number, ahead: number, behind: number): Neckhole {
  const n = b.joint('neck_01'), floor0 = b.joint('spine_03')[1], reach = (a: number): number => 1 / hypot(sin(a) / side, cos(a) / (cos(a) > 0 ? ahead : behind));
  const where = field((x, y, z) => { const r = hypot(x, z - n[2]); const a = atan2(x, z - n[2]); return y < floor0 ? -0.05 : max((reach(a) - r) * 0.8, y - n[1] - mix(0.045, -0.012, max(0, cos(a)))); }, EVERYWHERE);
  const edge = (on: Shape, lift = 0): P3[] => row(29, t => {
    const a = t * PI * 2, r = reach(a), q = meet(on, [sin(a) * r, n[1] + mix(0.05, -0.02, max(0, cos(a))), n[2] + cos(a) * r], [0, -1, 0]);
    return plus(q.at, q.out, lift);
  });
  return { where, edge };
}
/** Put a shape somewhere: its +z along `out`, its top towards `up`, turned by `roll` degrees, and lifted off the skin. */
function pin(s: Shape, { at, out }: Spot, o: { up?: P3; roll?: number; lift?: number } = {}): Shape {
  const Z = unit(out), up = o.up ?? (abs(Z[1]) > 0.96 ? ([0, 0, 1] as P3) : ([0, 1, 0] as P3)), X0 = unit(cross(up, Z)), Y0 = cross(Z, X0);
  const c = cos((o.roll ?? 0) * RAD), n = sin((o.roll ?? 0) * RAD), X = plus([X0[0] * c, X0[1] * c, X0[2] * c], Y0, n), Y = plus([Y0[0] * c, Y0[1] * c, Y0[2] * c], X0, -n);
  const [ox, oy, oz] = plus(at, Z, o.lift ?? 0), [bx, by, bz, r] = s.b;
  const to = (x: number, y: number, z: number): P3 => {
    const p: P3 = [x - ox, y - oy, z - oz];
    return [dot(p, X), dot(p, Y), dot(p, Z)];
  };
  const mid = plus(plus(plus([ox, oy, oz], X, bx), Y, by), Z, bz);
  return { d: (x, y, z) => s.d(...to(x, y, z)), m: (x, y, z, m) => s.m(...to(x, y, z), m), b: [...mid, r] };
}
/** A smooth line through points. */
function curve(pts: P3[], fine = 5): P3[] {
  const at = (i: number): P3 => pts[clamp(i, 0, pts.length - 1)], out: P3[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < fine; k++) {
      const t = k / fine, q = (n: number) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3);
      out.push([q(0), q(1), q(2)]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
/** The sphere round some points. */
function ballOf(pts: P3[], r: number): Shape['b'] {
  const lo: P3 = [9, 9, 9], hi: P3 = [-9, -9, -9];
  for (const p of pts) for (let k = 0; k < 3; k++) { lo[k] = min(lo[k], p[k]); hi[k] = max(hi[k], p[k]); }
  const c: P3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  return [...c, max(...pts.map(p => hypot(...minus(p, c)))) + r];
}
/** Where a place is along a line of points: how far from it, how far along, and where round it. */
function along(pts: P3[]): (x: number, y: number, z: number) => { d: number; s: number; u: number; v: number } {
  const ways: { t: P3; n: P3; b: P3; l: number; s: number }[] = [];
  let s = 0, n: P3 = [0, 0, 1];
  for (let i = 1; i < pts.length; i++) {
    const e = minus(pts[i], pts[i - 1]), l = hypot(...e) || 1e-6, t = unit(e);
    // carry the frame along, so that a rope does not turn round by itself
    n = unit(plus(n, t, -dot(n, t)));
    if (hypot(...n) < 0.5) n = unit(cross(t, [1, 0, 0]));
    ways.push({ t, n, b: cross(t, n), l, s });
    s += l;
  }
  const out = { d: 9, s: 0, u: 0, v: 0 };
  return (x, y, z) => {
    out.d = 9;
    for (let i = 0; i < ways.length; i++) {
      const w = ways[i], a = pts[i], px = x - a[0], py = y - a[1], pz = z - a[2], h = clamp(px * w.t[0] + py * w.t[1] + pz * w.t[2], 0, w.l);
      const qx = px - w.t[0] * h, qy = py - w.t[1] * h, qz = pz - w.t[2] * h, d = hypot(qx, qy, qz);
      if (d >= out.d) continue;
      out.d = d;
      out.s = w.s + h;
      out.u = qx * w.n[0] + qy * w.n[1] + qz * w.n[2];
      out.v = qx * w.b[0] + qy * w.b[1] + qz * w.b[2];
    }
    return out;
  };
}

// ---- hoses, ropes, chains, straps ----------------------------------------------------------------------------------------
interface Rope { /** Rings along it, so many a metre. */ ribs?: number; deep?: number; /** Two strands turned round each other, so many turns a metre. */ twist?: number; /** Links of this length. */ links?: number }
function rope(pts: P3[], r: number, o: Rope = {}): Shape {
  const at = along(pts);
  return field((x, y, z) => {
    const p = at(x, y, z);
    if (p.d > r * 3 + 0.01) return p.d - r * 1.4;
    if (o.twist) {
      const a = p.s * o.twist * PI * 2, cx = cos(a) * r * 0.52, cy = sin(a) * r * 0.52;
      return (min(hypot(p.u - cx, p.v - cy), hypot(p.u + cx, p.v + cy)) - r * 0.6) * 0.8;
    }
    if (o.links) { // flat links, every second one turned a quarter
      const k = p.s / o.links, i = floor(k), f = abs(k - i - 0.5) * 2, [a, b] = i % 2 ? [p.u, p.v] : [p.v, p.u];
      return (hypot(a * 0.78, b * 1.75) - r * (1.08 - 0.62 * f ** 4)) * 0.6;
    }
    return (p.d - r - (o.ribs ? (o.deep ?? r * 0.16) * sin(p.s * o.ribs * PI * 2) : 0)) * 0.8;
  }, ballOf(pts, r * 1.6));
}
/** The middle of a hose that lies on something along a line. */
const lying = (l: { on: Along; long: number }, lift: number, points = 26): P3[] => row(points, t => { const q = l.on(t * l.long, 0); return plus(q.at, q.out, lift); });
/** The skin, with the hollows between the muscles filled up as cloth fills them: `drape` is how far it reaches across. */
const bridged = (b: Body, drape: number): Field => (x, y, z) => {
  const f = b.distance, d = f(x, y, z), r = drape;
  if (!r || d > 0.12) return d;
  return min(d, (f(x + r, y, z) + f(x - r, y, z) + f(x, y + r, z) + f(x, y - r, z) + f(x, y, z + r) + f(x, y, z - r)) / 6);
};
interface Cover { drape?: number; /** More room or less in some places. */ loose?: Field; /** What is on top: seams, quilting. */ relief?: Field; folds?: Fold[]; seed?: number; round?: number }
/** Something that covers a part of the body: cloth, or a shell. `thick` is from the skin to the outside. */
function cover(b: Body, thick: number, where: Shape | null, o: Cover = {}): Shape {
  const skin = bridged(b, o.drape ?? 0.02), fold = o.folds ? foldDepth(o.folds, o.seed ?? 1) : null;
  const whole = field((x, y, z) => {
    const d = skin(x, y, z) - thick;
    if (d > 0.09) return d - 0.04;
    return (d - (o.loose?.(x, y, z) ?? 0) - (o.relief?.(x, y, z) ?? 0) - (fold?.(x, y, z) ?? 0)) * 0.84;
  }, EVERYWHERE);
  return where ? clip(whole, where, o.round ?? 0.004) : whole;
}

// ---- shells that go round a middle line: skirts, cloaks, collars, hoods --------------------------------------------------
/** A height with the half width there: sideways, to the front, to the back. */
type Ring = [y: number, side: number, front: number, back: number];
interface Shell {
  /** Where the middle line is. */ x?: number; z?: number;
  thick: number;
  /** The angles between which there is cloth, in degrees (0 front, 90 left). They may run past each other: then it overlaps by `lap`. */
  from?: number; till?: number; lap?: number; /** Above this height the ends lie flat on each other, for a belt to go over. */ flatFrom?: number;
  /** Lower and upper edge, by angle. */ low?: (a: number) => number; high?: (a: number) => number;
  /** Folds: how far the cloth stands out here. */ wave?: (a: number, y: number) => number;
  /** Relief on the outside only. */ relief?: (x: number, y: number, z: number, a: number) => number;
  /** How square the oval is: 2 is a true oval, 2.4 leaves more room at the hips. */ square?: number;
}
interface Around extends Shape { /** Which side of the cloth this is: negative on the inside. */ side: Field }
function around(rings: Ring[], o: Shell): Around {
  const down = rings[0][0] >= rings[rings.length - 1][0] ? rings : [...rings].reverse();
  const rows = curve(down.map(([y, s, f]): P3 => [y, s, f]), 4), backs = curve(down.map(([y, , , k]): P3 => [y, k, 0]), 4), n = rows.length;
  const ox = o.x ?? 0, oz = o.z ?? 0, box0 = o.square ?? 2.35, from = o.from ?? -180, till = o.till ?? 180, open = till - from !== 360, lap = o.lap ?? 0;
  let angle = 0, far = 0, face = 0;
  const middle: Field = (x, y, z) => {
    const px = x - ox, pz = z - oz, r = hypot(px, pz), sa = r ? px / r : 0, ca = r ? pz / r : 1;
    angle = atan2(px, pz) / RAD;
    far = r;
    let best = 9, side = 1, r0 = 0, y0 = 0;
    const pa = abs(sa) ** box0, pc = abs(ca) ** box0;
    for (let i = 0; i < n; i++) {
      const [h, s, f] = rows[i], q = (pa / max(s, 1e-4) ** box0 + pc / max(ca > 0 ? f : backs[i][1], 1e-4) ** box0) ** (-1 / box0);
      if (i) {
        const ex = q - r0, ey = h - y0, wx = r - r0, wy = y - y0, t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-9)), d = hypot(wx - ex * t, wy - ey * t);
        if (d < best) { best = d; side = ex * wy - ey * wx < 0 ? -1 : 1; }
      }
      r0 = q;
      y0 = h;
    }
    return best * side - (o.wave?.(angle, y) ?? 0);
  };
  const wide = max(...rows.map(r => max(r[1], r[2])), ...backs.map(r => r[1])), hi = max(...rows.map(r => r[0])), lo = min(...rows.map(r => r[0]));
  const d: Field = (x, y, z) => {
    const e = middle(x, y, z), a0 = angle, r = far;
    if (abs(e) > 0.1) return abs(e) - 0.05;
    let best = 9;
    for (const a of open ? [a0 - 360, a0, a0 + 360, a0 + 720] : [a0]) {
      if (open && (a < from - 25 || a > till + 25)) continue;
      const away = e - lap * clamp((a - from) / (till - from)) * (o.flatFrom === undefined ? 1 : ease(o.flatFrom, o.flatFrom - 0.1, y)), edge = open ? max(from - a, a - till) * RAD * r : -9;
      const on = abs(away) - o.thick / 2 - (away > 0 && o.relief ? o.relief(x, y, z, a) : 0), k = 0.004;
      const here = min(max(on, edge), 0) + hypot(max(on + k, 0), max(edge + k, 0)) - (on > -k && edge > -k ? k : 0);
      if (here < best) { best = here; face = away; }
    }
    if (o.low) best = max(best, (o.low(a0) - y) * 0.9);
    if (o.high) best = max(best, (y - o.high(a0)) * 0.9);
    return best * 0.8;
  };
  const side: Field = (x, y, z) => { face = 9; d(x, y, z); return face; };
  return { ...field(d, [ox, (hi + lo) / 2, oz, hypot(wide, (hi - lo) / 2) + 0.05]), side };
}
/** Something that goes round, laid over the shoulders: its sides ride up as far as `by` says for every angle. */
const saddled = (s: Shape, z: number, by: (a: number) => number): Shape => {
  const lift = (x: number, zz: number): number => by(atan2(x, zz - z) / RAD);
  return { d: (x, y, zz) => s.d(x, y - lift(x, zz), zz) * 0.88, m: (x, y, zz, o) => s.m(x, y - lift(x, zz), zz, o), b: [s.b[0], s.b[1], s.b[2], s.b[3] + 0.05] };
};
/** Folds of cloth that hangs: `many` round the body, deeper towards the hem. */
const flutes = (many: number, deep: number, from: number, to: number, seed = 1) => (a: number, y: number): number => {
  const t = ease(from, to, y), c = cos(a * RAD), s = sin(a * RAD), k = many / 6.3, u = noise(c * k + seed * 7.1, s * k, y * 0.9), v = noise(c * k * 2.1 + 3, s * k * 2.1 + seed, y * 1.4);
  return deep * t * ((1 - 2 * abs(u)) * 0.75 + 0.45 * v);
};

// ---- what things are made of ---------------------------------------------------------------------------------------------
/** A mixture of surfaces: foil is half bronze and half glass, polished leather is mostly leather. */
function stuff(s: Shape, color: string, of: Partial<Record<Surface, number>>, look: Look = {}): Shape {
  const list = Object.entries(of).map(([k, v]): [number, number] => [SURFACES.indexOf(k as Surface), v]);
  return tinted(paint(s, 'cloth', color, { vary: 0.07, ...look }), (_x, _y, _z, m) => {
    m.w.fill(0);
    for (const [i, v] of list) m.w[i] = v;
  });
}
const BRASS = '#c49a45', PEWTER = '#aeb4b6', RUBBER = '#2a2d30', STEEL = '#7d868c';
const brass = (s: Shape, color = BRASS): Shape => stuff(s, color, { bronze: 0.8, glassy: 0.2 });
const metal = (s: Shape, color = PEWTER): Shape => stuff(s, color, { hull: 0.85, glassy: 0.15 });
/** Move a colour towards another one. */
function stain(m: Mat, color: string, t: number): void {
  const [r, g, b] = rgb(color), k = clamp(t);
  m.r = mix(m.r, r, k);
  m.g = mix(m.g, g, k);
  m.b = mix(m.b, b, k);
}
/** Crumpled into many small flat faces. */
const crumpled = (s: Shape, deep: number, fine: number, seed = 0): Shape => ({
  d: (x, y, z) => (s.d(x, y, z) + deep * (facets(x * fine + seed, y * fine, z * fine) - 0.5)) * 0.8, m: s.m, b: [s.b[0], s.b[1], s.b[2], s.b[3] + deep],
});
/** Golden insulation foil. */
const foil = (s: Shape, seed = 0, deep = 0.006, fine = 42): Shape => stuff(crumpled(s, deep, fine, seed), '#e2ab42', { bronze: 0.75, glassy: 0.25 });
/** How high a quilted cloth stands between its seams: `c` counts the seams. */
const pillow = (c: number): number => { const u = 2 * (c - floor(c)) - 1; return sqrt(max(0, 1 - u ** 4)); };
// ---- flat pieces with clean edges: braid, stitches, a drawing, a scar ----------------------------------------------------
type Place = (u: number, v: number) => Spot;
/** Thin pieces of one colour that lie on something. They are plain mesh, so their edges are exact and they cost next to nothing. */
class Pieces {
  private readonly pos: number[] = []; private readonly nor: number[] = []; private readonly idx: number[] = [];
  private readonly joint: number[] = []; private readonly share: number[] = [];
  private readonly body: Body; private readonly on: string | null;
  /** With `on` everything is fixed to one bone, otherwise it moves with the cloth or the skin it lies on. */
  constructor(body: Body, on: string | null = null) { this.body = body; this.on = on; }
  private point({ at, out }: Spot, lift: number): number {
    const w = this.on ? { joint: [bone(this.on), 0, 0, 0], share: [255, 0, 0, 0] } : this.body.weigh(at);
    this.pos.push(...plus(at, out, lift));
    this.nor.push(...out);
    this.joint.push(...w.joint);
    this.share.push(...w.share.map(v => v / 255));
    return this.pos.length / 3 - 1;
  }
  private face(a: number, b: number, c: number): void {
    const at = (i: number): P3 => [this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]], n = cross(minus(at(b), at(a)), minus(at(c), at(a)));
    // turned outwards, whichever way round the corners were given
    if (dot(n, [this.nor[a * 3], this.nor[a * 3 + 1], this.nor[a * 3 + 2]]) >= 0) this.idx.push(a, b, c); else this.idx.push(a, c, b);
  }
  /** A four-sided piece: `place` gives the spot for 0 to 1 along it and 0 to 1 across it. */
  strip(place: Place, long: number, wide = 1, lift = 0.002): this {
    const at: number[][] = [];
    for (let i = 0; i <= long; i++) { at.push([]); for (let k = 0; k <= wide; k++) at[i].push(this.point(place(i / long, k / wide), lift)); }
    for (let i = 0; i < long; i++) for (let k = 0; k < wide; k++) { this.face(at[i][k], at[i + 1][k], at[i][k + 1]); this.face(at[i][k + 1], at[i + 1][k], at[i + 1][k + 1]); }
    return this;
  }
  /** A strap: flat, with an edge you can see. */
  strap(on: Along, long: number, wide: number, thick: number, steps = max(4, Math.round(long / 0.026))): this {
    const rows = row(steps + 1, t => {
      const s = t * long, [l, r] = [on(s, -wide / 2), on(s, wide / 2)], e = 0.0016;
      const side = unit(minus(r.at, l.at)), low = (q: Spot, k: number): number => this.point({ at: plus(q.at, side, k * e), out: unit(plus([side[0] * k, side[1] * k, side[2] * k], q.out, 0.15)) }, -0.002);
      const top0 = (q: Spot): number => this.point(q, thick), edge = (q: Spot, k: number): number => this.point({ at: q.at, out: unit(plus([side[0] * k, side[1] * k, side[2] * k], q.out, 0.6)) }, thick);
      return [low(l, -1), edge(l, -1), top0(l), top0(r), edge(r, 1), low(r, 1)];
    });
    for (let i = 0; i < steps; i++) for (const k of [0, 2, 4]) { const [a, c] = [rows[i], rows[i + 1]]; this.face(a[k], c[k], a[k + 1]); this.face(a[k + 1], c[k], c[k + 1]); }
    return this;
  }
  /** Any closed outline, cut into triangles by its corners. */
  outline(pts: [number, number][], place: Place, lift = 0.002): this {
    const area = pts.reduce((n, [x, y], i) => { const [u, v] = pts[(i + 1) % pts.length]; return n + x * v - u * y; }, 0), left = (area > 0 ? pts : [...pts].reverse()).map((_, i) => i), P = area > 0 ? pts : [...pts].reverse();
    const at = P.map(([u, v]) => this.point(place(u, v), lift)), turnOf = (a: number, b: number, c: number) => (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]);
    for (let guard = 0; left.length > 2 && guard < 500; guard++) {
      const i = left.findIndex((b, k) => {
        const a = left[(k + left.length - 1) % left.length], c = left[(k + 1) % left.length];
        return turnOf(a, b, c) > 1e-12 && !left.some(q => q !== a && q !== b && q !== c && turnOf(a, b, q) >= 0 && turnOf(b, c, q) >= 0 && turnOf(c, a, q) >= 0);
      }), k = max(0, i);
      this.face(at[left[(k + left.length - 1) % left.length]], at[left[k]], at[left[(k + 1) % left.length]]);
      left.splice(k, 1);
    }
    return this;
  }
  part(surface: Surface, color: string, o: Partial<Part> = {}): Part {
    const n = this.pos.length / 3;
    return {
      surface, color, ...o, ...(this.on ? { on: this.on } : {}),
      skin: { pos: Float32Array.from(this.pos), nor: Float32Array.from(this.nor), uv: new Float32Array(n * 2), idx: Uint32Array.from(this.idx), joint: Uint8Array.from(this.joint), share: Float32Array.from(this.share) },
    };
  }
}
/** Beaten plates, also as plain mesh: a bowed top and a bevelled edge, fixed to one bone. */
interface Plate {
  up?: P3; roll?: number; lift?: number;
  /** Bent round the body: the radius of the bend across, and down. */ bow?: number; down?: number;
  thick?: number;
  /** How much of the corners is gone: at the top, at the bottom. */ corner?: [number, number];
  /** Narrower at the bottom (below 1) or wider. */ taper?: number;
  /** Colour for a place on it: 0 to 1 from left to right and from below upwards. */ tint: (u: number, v: number) => V3;
  /** Dents. */ dent?: number; seed?: number; fine?: number;
}
class Plates {
  private readonly pos: number[] = []; private readonly nor: number[] = []; private readonly idx: number[] = []; private readonly tint: V3[] = [];
  readonly bone: string;
  constructor(bone: string) { this.bone = bone; }
  add({ at, out }: Spot, w: number, h: number, o: Plate): this {
    const n = o.fine ?? 4, thick = o.thick ?? 0.006, R = o.bow ?? 9e9, D = o.down ?? 9e9, [ct, cb] = o.corner ?? [0.2, 0.4], bevel = 0.0032, seed = o.seed ?? 1;
    const Z = unit(out), X0 = unit(cross(o.up ?? [0, 1, 0], Z)), Y0 = cross(Z, X0), c = cos((o.roll ?? 0) * RAD), s = sin((o.roll ?? 0) * RAD);
    const X = plus([X0[0] * c, X0[1] * c, X0[2] * c], Y0, s), Y = plus([Y0[0] * c, Y0[1] * c, Y0[2] * c], X0, -s), mid = plus(at, Z, (o.lift ?? 0) + thick);
    const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, t: V3): number => {
      this.pos.push(...plus(plus(plus(mid, X, x), Y, y), Z, z));
      this.nor.push(...unit(plus(plus([Z[0] * nz, Z[1] * nz, Z[2] * nz], X, nx), Y, ny)));
      this.tint.push(t);
      return this.pos.length / 3 - 1;
    };
    /** A place on the plate, corners knocked off. */
    const place = (i: number, k: number): [number, number] => {
      const u = i / n, v = k / n, cut0 = (u === 0 || u === 1) && (v === 0 || v === 1) ? (v ? ct : cb) * 0.5 : 0, side = mix(o.taper ?? 1, 1, v), wob = 0.02 * noise(seed * 3.1 + i, k * 1.3, seed);
      return [(u * 2 - 1) * w * side * (1 - cut0 + wob), (v * 2 - 1) * h * (1 - cut0 * (w / h) * 0.9 + wob)];
    };
    const high = (x: number, y: number): number => -(x * x) / (2 * R) - (y * y) / (2 * D) + (o.dent ?? 0) * noise(x * 34 + seed * 5, y * 34, seed), grid: number[][] = [];
    for (let i = 0; i <= n; i++) {
      grid.push([]);
      for (let k = 0; k <= n; k++) {
        const [x, y] = place(i, k), e = 0.004;
        grid[i].push(put(x, y, high(x, y), -(high(x + e, y) - high(x - e, y)) / (2 * e), -(high(x, y + e) - high(x, y - e)) / (2 * e), 1, o.tint(i / n, k / n)));
      }
    }
    for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) this.idx.push(grid[i][k], grid[i + 1][k], grid[i + 1][k + 1], grid[i][k], grid[i + 1][k + 1], grid[i][k + 1]);
    // the edge: once round, a little wider below, and lighter where it has been rubbed
    const round: [number, number][] = [...row(n, (_, i): [number, number] => [i, 0]), ...row(n, (_, k): [number, number] => [n, k]), ...row(n, (_, i): [number, number] => [n - i, n]), ...row(n, (_, k): [number, number] => [0, n - k])];
    const rim = round.map(([i, k]) => { const [x, y] = place(i, k), l = hypot(x / w, y / h) || 1, nx = x / w / l, ny = y / h / l, t = o.tint(i / n, k / n).map(v => min(1, v * 1.25 + 0.05)) as V3; return [put(x, y, high(x, y), nx, ny, 0.7, t), put(x + nx * bevel, y + ny * bevel, high(x, y) - thick * 1.6, nx, ny, 0.1, t)]; });
    for (let i = 0; i < rim.length; i++) { const [a, d] = rim[i], [a2, d2] = rim[(i + 1) % rim.length]; this.idx.push(a, d, d2, a, d2, a2); }
    return this;
  }
  part(surface: Surface = 'hull'): Part {
    const n = this.pos.length / 3, t = this.tint;
    return {
      surface, color: '#ffffff', on: this.bone, tint: (_p, _n, i) => t[i],
      skin: { pos: Float32Array.from(this.pos), nor: Float32Array.from(this.nor), uv: new Float32Array(n * 2), idx: Uint32Array.from(this.idx), joint: new Uint8Array(n * 4), share: new Float32Array(n * 4) },
    };
  }
}
/** A place on a ribbon: so far along it and so far from its middle, in metres. */
type Along = (far: number, off: number) => Spot;
/** A line over the body for a strap: places in the middle of the body, and from which side it is seen there: 0 from the front, 90 from
 *  above, 180 from behind; `side` turns that round the upright line (90: from the left). */
interface Cast { x: number; y: number; z?: number; turn?: number; side?: number }
function sling(on: Shape, casts: Cast[]): { on: Along; long: number } {
  const fine = 8, base = curve(casts.map((c): P3 => [c.x, c.y, c.z ?? -0.02]), fine), turns = curve(casts.map((c): P3 => [c.turn ?? 0, c.side ?? 0, 0]), fine);
  const ways = turns.map(([t, a]): P3 => [cos(t * RAD) * sin(a * RAD), sin(t * RAD), cos(t * RAD) * cos(a * RAD)]);
  const spots = base.map((p, i) => meet(on, plus(p, ways[i], 0.45), [-ways[i][0], -ways[i][1], -ways[i][2]])), far = [0];
  for (let i = 1; i < spots.length; i++) far.push(far[i - 1] + hypot(...minus(spots[i].at, spots[i - 1].at)));
  const long = far[far.length - 1];
  return {
    long,
    on: (s, off) => {
      const at = clamp(s, 0, long * 0.9999), i = max(1, far.findIndex(v => v > at)), t = (at - far[i - 1]) / (far[i] - far[i - 1] || 1), a = spots[i - 1], c = spots[i];
      const mid: P3 = [mix(a.at[0], c.at[0], t), mix(a.at[1], c.at[1], t), mix(a.at[2], c.at[2], t)], out = unit(plus(a.out, minus(c.out, a.out), t));
      const run = minus(spots[min(spots.length - 1, i + 1)].at, spots[max(0, i - 2)].at), across = unit(cross(out, run)), w = unit(plus(ways[i - 1], minus(ways[i], ways[i - 1]), t));
      if (!off) return { at: mid, out };
      // sideways it has to find the cloth again
      const q = meet(on, plus(plus(mid, across, off), w, 0.05), [-w[0], -w[1], -w[2]]);
      return hypot(...minus(q.at, mid)) < abs(off) * 2.2 ? q : { at: plus(mid, across, off), out };
    },
  };
}
/** Marks woven into a band: three tracks of long and short ones, like the roll of a mechanical piano. */
function message(p: Pieces, on: Along, long: number, wide: number, o: { beat?: number; seed?: number; lift?: number } = {}): void {
  const beat = o.beat ?? 0.0105, seed = o.seed ?? 0;
  for (let track = 0; track < 3; track++) {
    let s = beat * (0.6 + ((track * 2 + seed) % 3)), n = track * 2 + seed;
    while (s < long - beat) {
      const size = min([1, 2.6, 1.4, 3.4][n++ % 4] * beat, long - s - beat * 0.4), from = s, off = ((track - 1) * wide) / 3;
      if (size > beat * 0.7) p.strip((u, v) => on(from + u * size, off + (v - 0.5) * wide * 0.2), size > beat * 2 ? 2 : 1, 1, o.lift ?? 0.0045);
      s += size + beat * 0.75;
    }
  }
}
/** Stitches across a line, or along it. */
function stitched(p: Pieces, on: Along, long: number, o: { every?: number; size?: number; thick?: number; across?: boolean; slant?: number; lift?: number } = {}): void {
  const { every = 0.016, size = 0.012, thick = 0.0036, across = true, slant = 0, lift = 0.003 } = o;
  for (let s = every / 2; s < long; s += every) {
    const at = s;
    p.strip((u, v) => (across ? on(at + (v - 0.5) * thick + (u - 0.5) * slant * size, (u - 0.5) * size) : on(at + (u - 0.5) * size, (v - 0.5) * thick)), 1, 1, lift);
  }
}
/** Where the cloth of a suit creases. */
function creases(b: Body, deep = 1): Fold[] {
  const m = marks(b), at = (p: P3, reach: number, d: number, along: 'x' | 'y', fine: number): Fold => ({ at: p, reach, deep: d * deep, along, fine });
  return [
    at([m.elbow[0], m.elbow[1] - 0.01, m.elbow[2]], 0.1, 0.013, 'x', 30),
    at([m.shoulder[0] + 0.07, m.shoulder[1] - 0.04, m.shoulder[2] + 0.02], 0.1, 0.011, 'x', 24),
    at([m.wrist[0] - 0.08, m.wrist[1], m.wrist[2]], 0.06, 0.009, 'x', 42),
    at([m.knee[0], m.knee[1] - 0.01, m.knee[2] - 0.015], 0.11, 0.014, 'y', 27),
    at([m.thigh[0] - 0.02, m.thigh[1] - 0.05, m.thigh[2] + 0.05], 0.1, 0.011, 'y', 21),
    at([0.07, m.waist[1] - 0.03, m.waist[2] + 0.05], 0.15, 0.011, 'y', 23),
    at([0.07, m.waist[1] - 0.03, m.waist[2] - 0.08], 0.14, 0.01, 'y', 23),
    at([m.knee[0], m.knee[1] - 0.2, m.knee[2]], 0.07, 0.011, 'y', 34),
  ];
}
// ---- hair ----------------------------------------------------------------------------------------------------------------
/** The space of a head: metres from the joint it turns on, as if all heads had the same size and were held straight. */
interface Skull { k: number; /** From there to the figure. */ out: (p: P3) => P3; /** And back. */ into: (x: number, y: number, z: number) => P3; /** The same for a direction. */ way: (v: P3) => P3 }
function skull(b: Body): Skull {
  const [jx, jy, jz] = b.joint('Head'), k = sizeOf(b), { back, ahead } = b instanceof Figure ? b.poise : { back: 0, ahead: 0 };
  const c = cos(back * RAD), s = sin(back * RAD), z0 = (b.build.base === 'female' ? 0.006 : 0.012) * k, z1 = jz + ahead * k;
  return {
    k,
    out: ([x, y, z]) => { const dy = y * k, dz = z * k + z0; return [jx + x * k, jy + dy * c + dz * s, z1 + dz * c - dy * s]; },
    into: (x, y, z) => { const dy = y - jy, dz = z - z1; return [(x - jx) / k, (dy * c - dz * s) / k, (dz * c + dy * s - z0) / k]; },
    way: ([x, y, z]) => [x, y * c + z * s, z * c - y * s],
  };
}
interface Cap {
  thick: number;
  /** How low the hair grows: over the forehead, at the temples, in front of the ears, in the neck. */ brow?: number; temple?: number; ear?: number; nape?: number;
  /** Only on top, no farther to the side than this. */ sides?: number;
  /** The room left for the ears: 1 is an ear, 0 none. */ ears?: number;
}
/** Very short hair, or what is under longer hair: a thin cap with a hairline. */
function cap(b: Body, o: Cap): Shape {
  const h = skull(b), { thick, brow = 0.166, temple = 0.118, ear = 0.085, nape = 0.03, sides = 9, ears = 1 } = o;
  const low = (z: number): number => (z > 0.03 ? mix(temple, brow, ease(0.03, 0.074, z)) : z > 0 ? mix(ear, temple, ease(0, 0.03, z)) : mix(nape, ear, ease(-0.06, 0, z)));
  return cover(b, thick * h.k, field((X, Y, Z) => {
    const [x, y, z] = h.into(X, Y, Z);
    let e = max(low(z) + 0.004 * noise(x * 60, 3, z * 60) - y, abs(x) - sides);
    if (ears && abs(x) > 0.05) e = max(e, 0.024 * ears - hypot((y - 0.094) / 1.35, (z + 0.002) / 0.95));
    return e * h.k * 0.9;
  }, EVERYWHERE), { drape: 0.008 * h.k, round: 0.004, relief: (X, Y, Z) => { const [x, y, z] = h.into(X, Y, Z); return thick * h.k * 0.35 * noise(atan2(x, z + 0.03) * 12, y * 14, 4); } });
}
/** One lock of hair. Places are in the space of a head: metres from the joint it turns on, as if all heads had the same size. */
interface Lock {
  /** Where it grows (it is put on the skin), and which way it is combed. */ from: P3; way: P3;
  long: number;
  /** Half its width where it is fullest. */ wide: number;
  /** How far it stands off the skin: at the root and at the tip. */ rise?: number; end?: number;
  /** How much it gives in to its own weight: 0 stays as it is combed. */ fall?: number;
  /** Leaves the skin after this part of its length. */ free?: number;
  /** Thickness against width. */ flat?: number;
  /** Waves in it. */ curl?: number;
  /** How pointed it is: 1 is a brush, 0 is cut straight. */ point?: number;
  /** Its width where it leaves the skin: small for hair that is combed away from the face. */ root?: number;
  tone?: string;
}
function lock(b: Body, o: Lock): Shape {
  const { k, out: place, way: turned } = skull(b), steps = 9, step = (o.long * k) / steps;
  const { rise = 0.01, end = rise, fall = 0.3, free = 1, flat: thin = 1.7, point = 0.8, root = 0.72 } = o;
  let p = place(o.from), v = unit(turned(o.way)), n = facing(b, p, 0.02);
  for (let i = 0; i < 6; i++) { p = plus(p, n, -b.distance(...p)); n = facing(b, p, 0.02); }
  const pts: P3[] = [], outs: P3[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    n = facing(b, p, 0.024);
    const wave = o.curl ? o.curl * k * sin(t * 9 + o.from[0] * 60) : 0;
    pts.push(plus(plus(p, n, (mix(rise, end, t) + 0.003) * k), unit(cross(n, v)), wave));
    outs.push(n);
    v = unit(plus(v, [0, -1, 0], fall * 0.55 * (0.4 + t)));
    const on = t < free;
    if (on) v = unit(plus(v, n, -dot(v, n)));
    p = plus(p, v, step);
    const d = b.distance(...p);
    if (on || d < 0) p = plus(p, facing(b, p, 0.02), -d);
  }
  const wide = o.wide * k;
  return field((x, y, z) => {
    let best = 9;
    for (let i = 0; i < steps; i++) {
      const a = pts[i], e = minus(pts[i + 1], a), l = dot(e, e) || 1e-9, px = x - a[0], py = y - a[1], pz = z - a[2], h = clamp((px * e[0] + py * e[1] + pz * e[2]) / l), t = (i + h) / steps;
      const q: P3 = [px - e[0] * h, py - e[1] * h, pz - e[2] * h], out = outs[i], up = dot(q, out), across = sqrt(max(0, dot(q, q) - up * up));
      const r = wide * mix(root, 1, ease(0, 0.3, t)) * (1 - point * t ** 2.4), d = hypot(across, up * thin) - r + 0.1 * r * abs(cos((across / max(r, 1e-4)) * 4.4));
      if (d < best) best = d;
    }
    return best * 0.58;
  }, ballOf(pts, wide * 1.2));
}
/** Hair has a little shine. Fair and grey hair is duller than dark hair. */
const HAIR = { dark: { leather: 0.6, glassy: 0.4 }, fair: { skin: 0.6, glassy: 0.4 } } satisfies Record<string, Partial<Record<Surface, number>>>;
/** A head of hair: a thin cap close to the skull, and locks that lie over each other. */
function groomed(b: Body, under: Cap, locks: Lock[], o: { tris?: number; of?: keyof typeof HAIR; melt?: number } = {}): Layer {
  const of = HAIR[o.of ?? 'dark'], shades = ['#e2e2e2', '#cbcbcb', '#dadada', '#bfbfbf', '#ebebeb'];
  const dyed = (s: Shape, tone: string) => stuff(s, tone, of, { slot: 2, vary: 0.04 }), over = locks.map((l, i) => dyed(lock(b, l), l.tone ?? shades[(i * 3) % 5]));
  return { shape: union(dyed(cap(b, under), '#c6c6c6'), ...(over.length ? [blend(o.melt ?? 0.0025, ...over)] : [])), on: 'Head', tris: o.tris ?? 2300, res: 0.0036, whole: true };
}
/** A beard of short locks: along the jaw, on the chin and over the lip. `full` 0 is a few days, 1 is thick. */
function whiskers(b: Body, o: { full?: number; long?: number; lip?: boolean; cheeks?: number; of?: keyof typeof HAIR; tris?: number } = {}): Layer {
  const { full = 0.6, long = 0.034, lip = true, cheeks = 0.6 } = o, high = b.build.base === 'female' ? -0.002 : 0, locks: Lock[] = [];
  // the line of the jaw, from the ear to the chin
  const jaw = curve([[0.078, 0.082, 0.012], [0.073, 0.045, 0.02], [0.062, 0.016, 0.044], [0.042, -0.004, 0.074], [0.02, -0.012, 0.092], [0, -0.012, 0.096]], 3);
  for (const s of SIDES) {
    for (let r = 0; r < 3; r++) for (let i = r; i < jaw.length; i += 1) {
      const [x, y, z] = jaw[i], t = i / (jaw.length - 1), up = r * 0.014 * mix(cheeks, 1, t);
      if (s < 0 && i === jaw.length - 1) continue;
      locks.push({ from: [s * x, y + up + 0.004 + high, z + up * 0.3], way: [s * -0.15, -1, 0.35 * t], long: long * (0.8 + 0.5 * t * t) * (1 - r * 0.12), wide: 0.0088, rise: 0.002 + 0.002 * full, end: 0.003 + 0.006 * full, fall: 0.2, free: 0.8, flat: 1.5 });
    }
    if (lip) for (let i = 0; i < 3; i++) locks.push({ from: [s * (0.005 + i * 0.008), 0.047 - i * 0.002 + high, 0.1], way: [s, -0.35 - i * 0.2, 0], long: 0.026 + 0.004 * full, wide: 0.0068, rise: 0.0025, end: 0.0035, fall: 0.25, flat: 1.4 });
  }
  const of = HAIR[o.of ?? 'dark'], shades = ['#dedede', '#c4c4c4', '#d2d2d2', '#b4b4b4'];
  return { shape: blend(0.003, ...locks.map((l, i) => stuff(lock(b, l), shades[(i * 3) % 4], of, { slot: 2, vary: 0.04 }))), on: 'Head', tris: o.tris ?? 1000, res: 0.0032, whole: true };
}
/** So many of something, counted from 0 to 1. */
function row<T>(n: number, f: (t: number, i: number) => T): T[] { return Array.from({ length: n }, (_, i) => f(n > 1 ? i / (n - 1) : 0.5, i)); }

/** One side of the body. */
const flank = (s: Side): Shape => half([-s, 0, 0], 0);
/** A bump of cloth where it is pushed together. */
const bulge = (v: number, at: number, reach: number, by: number): number => by * bump(v - at, reach);

// ---- things that many of them wear ---------------------------------------------------------------------------------------
/** A place on the front of the trunk, straight behind a point of the picture. */
const onFront = (b: Body, x: number, y: number): Spot => touch(b, [x, y, -0.03], [0, 0, 1]);
interface Boot {
  /** How high they reach, as a height. */ top: number;
  color: string; sole?: string; surface?: Surface; thick?: number;
  /** A turned-over edge at the top. */ cuff?: string; cuffHigh?: number;
  /** Toe and heel in another colour. */ cap?: string;
  seed?: number;
}
/** Boots with a real sole: a welt that stands out, a heel, and creases over the instep. */
function boots(b: Body, w: Outfit, o: Boot): void {
  const m = marks(b), thick = o.thick ?? 0.015, sole = 0.034, surface = o.surface ?? 'leather';
  const crease: Fold = { at: [m.ankle[0], m.ankle[1] + 0.03, m.ankle[2] + 0.02], reach: 0.075, deep: 0.009, along: 'y', fine: 34 };
  w.soft(dye(cover(b, thick, both(below(o.top), above(sole - 0.008)), { drape: 0.022, folds: [crease], seed: o.seed ?? 4, loose: (_x, y) => bulge(y, o.top - 0.03, 0.05, 0.004) }), surface, o.color), 1000, 0.006);
  const tread: Field = (_x, y, z) => (y < 0.012 ? -0.004 * ease(0.2, 0.8, abs(((z / 0.026) % 1 + 1) % 1 * 2 - 1)) : 0);
  const heel: Field = (_x, _y, z) => 0.003 * ease(m.ankle[2] + 0.02, m.ankle[2] - 0.01, z);
  w.soft(dye(cover(b, thick + 0.0065, both(below(sole), above(-0.003)), { drape: 0.03, loose: (x, y, z) => tread(x, y, z) + heel(x, y, z) }), 'leather', o.sole ?? RUBBER), 420, 0.0055);
  if (o.cap) {
    const toe = half([0, 0.55, -1], 0.55 * 0.06 - (m.toe[2] + 0.012)), back = half([0, 0.5, 1], 0.5 * 0.09 + (m.ankle[2] - 0.012));
    w.soft(dye(cover(b, thick + 0.0045, both(below(0.12), above(sole - 0.004), union(toe, back)), { drape: 0.024 }), 'leather', o.cap), 260, 0.0055);
  }
  if (o.cuff) w.soft(dye(cover(b, thick + 0.009, band(o.top - (o.cuffHigh ?? 0.045), o.top + 0.004), { drape: 0.024, loose: (_x, y) => 0.004 * ease(o.top - 0.03, o.top, y) }), surface, o.cuff), 360, 0.006);
}

// ==== 4. the people =======================================================================================================
type Made = Omit<Person, 'name'>;
/** A belt round an oval, for somebody whose skirts are cut to the same oval: `over` is how far it stands off them. */
function girdle(b: Figure, w: Outfit, rings: Ring[], y: number, high: number, o: { z: number; over: number; surface: Surface; color: string; tris?: number; how: (p: V3) => Hold }): Around {
  const at = (h: number): Ring => { const i = clamp(rings.findIndex(r => r[0] < h), 1, rings.length - 1), [a, c] = [rings[i - 1], rings[i]], t = clamp((h - a[0]) / (c[0] - a[0])); return [h, mix(a[1], c[1], t) + o.over, mix(a[2], c[2], t) + o.over, mix(a[3], c[3], t) + o.over]; };
  const belt = b.hang(around([at(y + high), at(y), at(y - high)], { z: o.z, thick: 0.014 }), o.how);
  w.soft(dye(belt, o.surface, o.color), o.tris ?? 360, 0.0052, true);
  return belt;
}
/** Somebody, made only when the baker asks for them, because a body is a lot of work. */
function somebody(name: string, make: () => Made): Person {
  let made: Made | null = null;
  const get = (): Made => (made ??= make());
  return {
    name,
    get body() { return get().body; },
    get layers() { return get().layers; },
    get parts() { return get().parts; },
    get look() { return get().look; },
    get finish() { return get().finish; },
    get wear() { return get().wear; },
    get aoReach() { return get().aoReach; },
    get res() { return get().res; },
  };
}

// ---- Haven ---------------------------------------------------------------------------------------------------------------
// Seven centuries of a history of their own. Everything closes to one side with flat clasps, and the seams of every coat run
// in rings round the clasp on the left hip, as if something had been dropped into still water there.
const HAVEN = { blue: '#284785', deep: '#20386c', dark: '#262e44', slate: '#5d6679', ivory: '#ded6c2', gold: '#c98f3c', felt: '#c9c0ab' };

/** A band of theirs: ivory cloth between two golden cords, and the message on top. `on` is where it lies. */
class Ribbons {
  readonly gold: Pieces; readonly ivory: Pieces; readonly ink: Pieces;
  constructor(b: Body, on: string | null = null) { this.gold = new Pieces(b, on); this.ivory = new Pieces(b, on); this.ink = new Pieces(b, on); }
  add(on: Along, long: number, wide: number, o: { beat?: number; seed?: number; fine?: number } = {}): this {
    const n = max(2, Math.round(long / (o.fine ?? 0.022)));
    this.gold.strip((u, v) => on(u * long, (v - 0.5) * wide), n, 2, 0.002);
    this.ivory.strip((u, v) => on(u * long, (v - 0.5) * (wide - 0.009)), n, 2, 0.0034);
    message(this.ink, on, long, wide - 0.011, { ...o, lift: 0.0048 });
    return this;
  }
  parts(): Part[] { return [this.gold.part('cloth', HAVEN.gold), this.ivory.part('cloth', HAVEN.ivory), this.ink.part('cloth', HAVEN.dark)]; }
}

/** Where a coat of theirs closes: a band from the collar across the chest to the great clasp, held by flat bars. */
interface Closing { /** On the band: so far down it, so far across it. */ on: Along; long: number; /** How far a point of the picture is from its middle line; positive on the left. */ off: (x: number, y: number) => number }
function closing(b: Body, w: Outfit, from: [number, number], hub: readonly [number, number], o: { thick: number; within: Shape; drape: number; bars: number[] }): Closing {
  const long = hypot(hub[0] - from[0], hub[1] - from[1]), dx = (hub[0] - from[0]) / long, dy = (hub[1] - from[1]) / long;
  const off = (x: number, y: number) => (x - from[0]) * -dy + (y - from[1]) * dx, down = (x: number, y: number) => (x - from[0]) * dx + (y - from[1]) * dy;
  const sash = cover(b, o.thick, both(field((x, y) => max(abs(off(x, y)) - 0.0225, -down(x, y)), EVERYWHERE), front(0), o.within), { drape: o.drape, round: 0.003 });
  w.soft(dye(sash, 'cloth', HAVEN.gold), 260, 0.0046);
  const on: Along = (s, v) => meet(sash, [from[0] + dx * s - dy * v, from[1] + dy * s + dx * v, 0.3], [0, 0, -1]), m = marks(b);
  for (const t of o.bars) {
    const plate = cut(box(0.037, 0.0115, 0.0032, 0.0018), move(box(0.013, 0.0032, 0.004, 0.001), 0.01, 0, 0.003), 0.001);
    const bar = union(metal(plate, '#99a0a4'), metal(move(box(0.006, 0.0135, 0.0045, 0.0015), -0.021, 0, 0.001)));
    w.hard(mix(from[1], hub[1], t) > m.chest[1] - 0.06 ? 'spine_03' : 'spine_02', pin(bar, on(t * long, 0), { lift: 0.0065, roll: atan2(-dx, dy) / RAD + 180 }), 80, 0.0028);
  }
  return { on, long, off };
}
/** The great clasp that every seam runs out from. */
function greatClasp(w: Outfit, on: string, where: Spot, lift: number): void {
  const disc = turn(cyl(0.035, 0.0045, 0.002), 90), rim = turn(torus(0.0325, 0.0032), 90), inlay = move(turn(cyl(0.02, 0.003, 0.001), 90), 0, 0, 0.0035);
  w.hard(on, pin(union(metal(disc), metal(move(rim, 0, 0, 0.004), '#c4c8c8'), dye(inlay, 'plaster', HAVEN.ivory), metal(move(box(0.0055, 0.0285, 0.0032, 0.0015), 0, 0, 0.0065))), where, { lift, roll: -25 }), 260, 0.0028);
}

/** The speaker of Haven: sixty, exact, not easily impressed. */
function speaker(): Made {
  const b = new Figure({ base: 'female', tall: 1.72, trunk: 1.04 }, all(
    shaped({ long: 0.45, wide: -0.1, jaw: 0.2, chin: 0.3, cheeks: 0.45, full: -0.3, nose: 0.35, noseLong: 0.35, bridge: 0.15, lips: -0.35, eyes: 0.1, lift: 0.2, brow: 0.1, tilt: -0.15 }),
    aged(0.85), flat(0.6), mood({ inner: 0.12, outer: 0.15, smile: 0.55 }),
  ), { back: 6 });
  const m = marks(b), w = new Outfit(b), drape = 0.035, belt = m.hip[1] + 0.15, hub = [0.098, belt] as const, folds = creases(b, 0.5);
  /** Seams in rings round the clasp; on the sleeves they run round the arm. */
  const seams: Field = (x, y) => (abs(x) > m.shoulder[0] + 0.04 ? 0.007 * pillow(abs(x) / 0.058) : 0.0082 * pillow(hypot(x - hub[0], y - hub[1]) / 0.056));
  // the coat, down to the belt
  const cuffAt = m.wrist[0] - 0.05, neckline = half([0, 1, 0.5], m.neck[1] + 0.006 + 0.5 * m.neck[2]);
  const room: Field = (x, y) => (abs(x) > m.shoulder[0] ? 0.007 * ease(m.shoulder[0] + 0.05, m.elbow[0], abs(x)) : bulge(y, belt + 0.05, 0.05, 0.004));
  const coat = cover(b, 0.018, both(neckline, above(belt - 0.012), inside(cuffAt)), { drape, relief: seams, folds: folds.slice(0, 1), seed: 3, loose: room });
  w.soft(dye(coat, 'cloth', HAVEN.blue), 4600, 0.0058);
  // the edge that crosses the chest, and a flap over the left shoulder that keeps the wind out of it
  const shut = closing(b, w, [-0.066, m.neck[1] - 0.012], hub, { thick: 0.0305, within: both(above(belt - 0.01), neckline), drape, bars: [0.2, 0.47, 0.74] }), soft = new Ribbons(b).add(shut.on, shut.long - 0.012, 0.043);
  const flap = both(field((x, y) => 0.0195 - shut.off(x, y), EVERYWHERE), above(m.chest[1] + 0.052), inside(m.shoulder[0] + 0.04), half([0, 1, 0.5], m.neck[1] + 0.04 + 0.5 * m.neck[2]), flank(1));
  w.soft(dye(cover(b, 0.0385, flap, { drape, round: 0.007 }), 'cloth', HAVEN.deep), 640, 0.0055);
  // the lower half: short on the right, down to the shin on the left, one end lying over the other
  const cutOff = (a: number): number => mix(m.hip[1] - 0.12, m.knee[1] - 0.17, ease(-0.9, 1, sin((a - 24) * RAD))), waves = flutes(7, 0.02, belt - 0.12, m.knee[1], 4), mid = -0.03;
  const cloth: Ring[] = [
    girth(b, belt + 0.012, mid, 0.024), girth(b, belt - 0.05, mid, [0.03, 0.034, 0.04]), girth(b, belt - 0.14, mid, [0.04, 0.062, 0.062]),
    [belt - 0.27, 0.242, 0.176, 0.194], [belt - 0.45, 0.25, 0.186, 0.202], [belt - 0.74, 0.258, 0.194, 0.208],
  ];
  const wrap = { z: mid, from: 12, till: 404, lap: 0.024, flatFrom: belt - 0.02 }, sway = skirted(b, { from: belt - 0.05 }), ripple: Field = (x, y) => pillow(hypot(x - hub[0], y - hub[1]) / 0.07);
  const skirt = b.hang(around(cloth, { ...wrap, thick: 0.012, low: cutOff, wave: waves, relief: (x, y, z, a) => 0.009 * ripple(x, y, z) * ease(belt - 0.03, belt - 0.08, y) * ease(48, 60, a) * ease(wrap.till - 12, wrap.till - 18, a) }), sway);
  const shaded = tinted(dye(skirt, 'cloth', '#ececec', { slot: 7 }), (x, y, z, o) => {
    if (skirt.side(x, y, z) < 0) o.slot = 3;
    else if (y < belt - 0.06 && ripple(x, y, z) < 0.45) o.r = o.g = o.b = 0.7;
  });
  w.soft(shaded, 3900, 0.0064, true);
  w.soft(b.hang(dye(around(cloth, { ...wrap, thick: 0.022, low: a => cutOff(a) - 0.003, high: a => cutOff(a) + 0.015, wave: waves }), 'leather', HAVEN.dark), sway), 520, 0.0062, true);
  const front0 = belt - 0.018, last = (wrap.till - 360 - 6.5) * RAD, onSkirt: Along = (s, v) => { const a = last + v / 0.2; return meet(skirt, [sin(a) * 0.4, front0 - s, mid + cos(a) * 0.4], [-sin(a), 0, -cos(a)]); };
  soft.add(onSkirt, front0 - cutOff(last / RAD) - 0.018, 0.042, { seed: 1 });
  // a collar that stands up on the left and lies open on the right
  const rise = (a: number): number => m.neck[1] + 0.052 + 0.04 * sin((a + 15) * RAD) - 0.012 * cos(a * RAD), throat = m.neck[2] + 0.012;
  const stand: Ring[] = [[m.neck[1] - 0.045, 0.108, 0.1, 0.096], [m.neck[1] - 0.025, 0.09, 0.088, 0.086], [m.neck[1] + 0.02, 0.082, 0.083, 0.08], [m.neck[1] + 0.11, 0.094, 0.097, 0.09]];
  const gap = { z: throat, from: -40, till: 306 }, collar = around(stand, { ...gap, thick: 0.016, high: rise });
  w.hard('spine_03', dye(collar, 'cloth', HAVEN.blue), 620, 0.005, true);
  const stiff = new Ribbons(b, 'spine_03').add((s, v) => { const a = (gap.from + 2) * RAD + s / 0.098, up = rise(a / RAD) - 0.0195 + v; return meet(collar, [sin(a) * 0.2, up, throat + cos(a) * 0.2], [-sin(a), 0, -cos(a)]); }, 0.58, 0.035, { seed: 2, beat: 0.0115 });
  // under it a knitted jersey with a rolled neck
  const roll = m.neck[1] + 0.05;
  w.soft(dye(cover(b, 0.0125, both(half([0, 1, 0.3], roll + 0.3 * m.neck[2]), above(m.neck[1] - 0.045), inside(0.07)), { drape: 0.02, relief: (_x, y, z) => 0.003 * abs(sin((y + 0.3 * z) * 230)), loose: (_x, y) => bulge(y, roll - 0.008, 0.012, 0.005) }), 'cloth', HAVEN.ivory), 520, 0.005);
  // cuffs
  const wristband = cover(b, 0.0325, sleeve(cuffAt - 0.046, cuffAt - 0.004), { drape: 0.02, round: 0.003 });
  w.soft(dye(wristband, 'cloth', HAVEN.gold), 460, 0.005);
  for (const s of SIDES) soft.add((far, v) => { const a = far / 0.0635, c: P3 = [s * (cuffAt - 0.025 + v), m.wrist[1] + sin(a) * 0.12, m.wrist[2] + cos(a) * 0.12]; return meet(wristband, c, [0, -sin(a), -cos(a)]); }, 0.399, 0.038, { seed: s + 1, beat: 0.0115 });
  w.soft(dye(cover(b, 0.0225, sleeve(cuffAt - 0.01, cuffAt + 0.012), { drape: 0.02 }), 'cloth', HAVEN.dark), 180, 0.0055);
  // belt, the great clasp, and the instruments
  const girt = girdle(b, w, cloth, belt, 0.019, { z: mid, over: 0.014, surface: 'leather', color: '#2a3040', how: sway });
  greatClasp(w, 'spine_01', meet(girt, [hub[0], hub[1], 0.4], [0, 0, -1]), 0.005);
  instruments(w, belt, skirt);
  // trousers, and boots that close to the side as well
  const boot = m.knee[1] - 0.075;
  w.soft(dye(cover(b, 0.0115, both(below(m.hip[1] + 0.03), above(boot - 0.03)), { drape: 0.02, folds, seed: 5, loose: (_x, y) => bulge(y, boot + 0.035, 0.04, 0.007) }), 'cloth', HAVEN.slate), 1300, 0.007);
  boots(b, w, { top: boot, color: HAVEN.dark, thick: 0.017, sole: HAVEN.felt, cap: '#39425c' });
  w.soft(union(...[0.035, 0.115, 0.195].map(d => dye(cover(b, 0.0235, band(boot - d - 0.009, boot - d + 0.009), { drape: 0.022 }), 'leather', '#39425c'))), 420, 0.006);
  for (const s of SIDES) w.hard(s > 0 ? 'calf_l' : 'calf_r', union(...[0.035, 0.115, 0.195].map(d => pin(metal(box(0.0165, 0.0115, 0.0035, 0.0018), '#99a0a4'), onLeg(b, s, boot - d, 62), { lift: 0.0255 }))), 90, 0.0035);
  // hair: grey, cut short on the right and swept over to the left
  const swept: Lock[] = [
    ...row(8, (t, i): Lock => ({ from: [-0.028 + 0.004 * (i % 2), 0.23, mix(0.09, -0.06, t)], way: [1, 0.12, mix(0.45, -0.4, t)], long: mix(0.2, 0.17, t) * (i % 2 ? 0.92 : 1.05), wide: 0.013, rise: mix(0.018, 0.012, t) - 0.002 * (i % 2), end: 0.009, fall: 0.34, free: 0.75, flat: 1.4 })),
    ...row(6, (t, i): Lock => ({ from: [-0.034, 0.225, mix(0.075, -0.04, t)], way: [-1, -0.2, mix(-0.3, -0.8, t)], long: 0.13, wide: 0.012, rise: 0.01 - 0.002 * (i % 2), end: 0.004, fall: 0.25, flat: 1.4 })),
    ...row(9, (t, i): Lock => ({ from: [mix(-0.06, 0.06, t), 0.2, -0.085], way: [mix(-0.7, 0.7, t), -0.7, -0.5], long: 0.16 - 0.012 * (i % 2), wide: 0.0125, rise: 0.012 - 0.002 * (i % 2), end: 0.004, fall: 0.35, flat: 1.4 })),
  ];
  w.layers.push(groomed(b, { thick: 0.006 }, swept, { of: 'fair' }));
  return {
    body: b, layers: w.layers, parts: [...head(b, { from: m.neck[1], age: 1, lines: 0.75, covered: true, brow: 0.72 }), hands(b), ...soft.parts(), ...stiff.parts()],
    look: { 1: '#e6c0a4', 2: '#c6c2b8', 3: HAVEN.ivory, 6: '#5f8f98', 7: HAVEN.blue },
  };
}
/** Their own fine instruments: a dial, a folding measure, a tube of light. Pewter, ivory and a little warm light. */
function instruments(w: Outfit, belt: number, over: Shape): void {
  const loop = (y: number) => dye(move(box(0.0085, 0.017, 0.0035, 0.0015), 0, y, -0.002), 'leather', '#2a3040');
  const ticks = union(...Array.from({ length: 8 }, (_, i) => move(box(0.0018, 0.0045, 0.0015, 0.0006), sin((i * PI) / 4) * 0.0195, cos((i * PI) / 4) * 0.0195, 0.0085)).map((s, i) => pinTurn(s, i * -45)));
  const dial = union(metal(turn(cyl(0.029, 0.0075, 0.0025), 90)), lit(move(turn(cyl(0.0235, 0.002, 0.0008), 90), 0, 0, 0.0065), '#ffdf9e', 0.36), dye(ticks, 'plaster', '#2b3040'), dye(move(turn(box(0.0016, 0.016, 0.0016, 0.0006), 0, 0, 38), -0.004, 0.005, 0.0092), 'plaster', '#c2553a'), metal(move(turn(torus(0.0265, 0.0028), 90), 0, 0, 0.0075), '#c4c8c8'), loop(0.036));
  const leg = (a: number) => move(turn(move(box(0.0055, 0.045, 0.0032, 0.0015), 0, -0.043, 0), 0, 0, a), 0, 0.006, 0), measure = union(metal(leg(7)), brass(move(leg(-7), 0, 0, 0.006)), metal(move(turn(cyl(0.0125, 0.0065, 0.002), 90), 0, 0.006, 0.003), '#c4c8c8'), loop(0.026));
  const tubeOf = union(metal(union(move(cyl(0.0145, 0.007, 0.002), 0, 0.034, 0), move(cyl(0.0145, 0.007, 0.002), 0, -0.034, 0))), stuff(cyl(0.0105, 0.034, 0.002), '#d9f0dc', { glassy: 1 }, { glow: 0.3 }), metal(union(...[0, 120, 240].map(a => turn(move(box(0.0018, 0.034, 0.0018, 0.0005), 0, 0, 0.0132), 0, a, 0)))), loop(0.05));
  const hang = (s: Shape, angle: number, drop: number, lift: number) => { const a = angle * RAD; return pin(s, meet(over, [sin(a) * 0.4, belt - drop, cos(a) * 0.4], [-sin(a), 0, -cos(a)]), { lift }); };
  w.hard('spine_01', union(hang(dial, -24, 0.05, 0.012), hang(measure, -52, 0.034, 0.01), hang(tubeOf, -80, 0.06, 0.016)), 1000, 0.0028);
  w.hard('spine_01', hang(union(dye(box(0.042, 0.03, 0.014, 0.008), 'leather', '#39425c'), metal(move(box(0.0095, 0.012, 0.004, 0.0015), 0, -0.004, 0.0135))), 150, 0.012, 0.018), 140, 0.0042);
}
/** Turn something that lies in the plane of a dial round its own place. */
const pinTurn = (s: Shape, deg: number): Shape => { const [x, y, z] = s.b; return move(turn(move(s, -x, -y, -z), 0, 0, deg), x, y, z); };

/** A shipwright from the same yard: thirty-five, friendly, one sleeve off because he is at work. */
function shipwright(): Made {
  const b = new Figure({ base: 'male', tall: 1.83, limbs: 0.88, trunk: 0.92, shoulders: 0.93 }, all(
    shaped({ wide: 0.1, long: 0.2, jaw: 0.1, chin: 0.35, nose: 0.45, noseWide: -0.2, noseLong: 0.2, cheeks: 0.3, full: 0.1, eyes: 0.35, brow: -0.25, lift: 0.35, lips: 0.2, ears: 0.6, tilt: -0.2 }),
    mood({ inner: 0.8, outer: 0.5, smile: 1.5 }), crooked(0.35),
  ), { back: 5 });
  const m = marks(b), w = new Outfit(b), drape = 0.034, belt = m.hip[1] + 0.075, hub = [0.112, belt + 0.02] as const, folds = creases(b, 0.8), hem = m.hip[1] - 0.075;
  const seams: Field = (x, y) => (x > m.shoulder[0] + 0.03 ? 0.007 * pillow(x / 0.06) : 0.0085 * pillow(hypot(x - hub[0], y - hub[1]) / 0.06));
  // a short jacket that has only its left sleeve
  const cuffAt = m.wrist[0] - 0.05, neckline = half([0, 1, 0.5], m.neck[1] - 0.004 + 0.5 * m.neck[2]), armhole = half([-1, 0, 0], m.shoulder[0] + 0.006);
  const slit = cut(field((x, y) => max(hem - y, x - cuffAt), EVERYWHERE), move(turn(box(0.006, 0.07, 0.2, 0.002), 0, 0, 6), hub[0] + 0.012, hem, 0.12), 0.002);
  const jacket = cover(b, 0.0195, both(neckline, armhole, slit), { drape, relief: seams, folds: folds.slice(0, 1), loose: (x, y) => (abs(x) > m.shoulder[0] ? 0.005 : bulge(y, hem + 0.03, 0.06, 0.007)) });
  w.soft(dye(jacket, 'cloth', HAVEN.blue), 4700, 0.006);
  w.soft(dye(cover(b, 0.031, both(field(x => abs(x + m.shoulder[0] + 0.001) - 0.0065, EVERYWHERE), above(m.shoulder[1] - 0.12)), { drape }), 'leather', HAVEN.dark), 260, 0.005);
  w.soft(dye(cover(b, 0.0325, both(band(hem - 0.004, hem + 0.012), slit), { drape }), 'leather', HAVEN.dark), 420, 0.0055);
  const shut = closing(b, w, [-0.082, m.neck[1] - 0.03], hub, { thick: 0.032, within: both(above(belt - 0.01), neckline), drape, bars: [0.15, 0.36, 0.57, 0.78] }), soft = new Ribbons(b).add(shut.on, shut.long - 0.02, 0.043, { seed: 1 });
  // the collar lies half open
  const rise = (a: number): number => m.neck[1] + 0.028 + 0.02 * sin((a + 15) * RAD) - 0.014 * cos(a * RAD), throat = m.neck[2] + 0.02;
  const stand: Ring[] = [[m.neck[1] - 0.06, 0.128, 0.108, 0.106], [m.neck[1] - 0.035, 0.11, 0.1, 0.1], [m.neck[1] + 0.01, 0.1, 0.096, 0.092], [m.neck[1] + 0.09, 0.115, 0.115, 0.104]], gap = { z: throat, from: -46, till: 300 }, collar = around(stand, { ...gap, thick: 0.017, high: rise });
  w.hard('spine_03', dye(collar, 'cloth', HAVEN.deep), 560, 0.0052, true);
  const stiff = new Ribbons(b, 'spine_03').add((s, v) => { const a = (gap.from + 2) * RAD + s / 0.112, up = rise(a / RAD) - 0.0195 + v; return meet(collar, [sin(a) * 0.24, up, throat + cos(a) * 0.24], [-sin(a), 0, -cos(a)]); }, 0.66, 0.034, { seed: 2, beat: 0.0115 });
  // the jersey: ribbed, its right sleeve pushed up over the elbow
  const roll = m.neck[1] + 0.036, pushed = m.elbow[0] + 0.03, knit: Field = (x, y, z) => (abs(x) > m.shoulder[0] - 0.02 ? 0.0024 * abs(sin(atan2(y - m.shoulder[1], z - m.elbow[2]) * 15)) : 0.0026 * abs(sin((y + 0.3 * z) * 230)));
  const neckPart = both(half([0, 1, 0.3], roll + 0.3 * m.neck[2]), above(m.neck[1] - 0.018), inside(0.08)), armPart = both(sleeve(m.shoulder[0] - 0.012, pushed), flank(-1), above(m.chest[1] - 0.1));
  w.soft(dye(cover(b, 0.0135, union(neckPart, armPart), { drape: 0.02, relief: knit, folds: folds.slice(0, 1), loose: (x, y) => bulge(abs(x), pushed - 0.02, 0.035, 0.007) + (abs(x) < 0.1 ? bulge(y, roll - 0.01, 0.014, 0.005) : 0) }), 'cloth', HAVEN.ivory), 1900, 0.0055);
  // a brace on the bare forearm, with a measure let into it
  const guard = cover(b, 0.0135, both(sleeve(m.elbow[0] + 0.07, m.wrist[0] - 0.028), flank(-1)), { drape: 0.015, loose: x => 0.003 * ease(m.wrist[0] - 0.08, m.elbow[0] + 0.07, abs(x)) }), mid = -(m.elbow[0] + m.wrist[0]) / 2 - 0.02;
  w.soft(dye(guard, 'leather', HAVEN.dark), 420, 0.0055);
  const scale = union(metal(box(0.05, 0.016, 0.004, 0.002), '#99a0a4'), lit(move(box(0.04, 0.0045, 0.003, 0.0008), 0, 0.004, 0.0025), '#ffdf9e', 0.32), dye(move(box(0.0035, 0.0135, 0.004, 0.001), 0.012, 0, 0.0025), 'plaster', '#c2553a'), dye(union(...row(6, t => move(box(0.0011, 0.004, 0.003, 0.0004), mix(-0.035, 0.035, t), -0.007, 0.0025))), 'plaster', HAVEN.dark));
  w.hard('lowerarm_r', pin(scale, meet(guard, [mid, m.wrist[1] + 0.2, m.wrist[2] + 0.02], [0, -1, 0]), { lift: 0.003, up: [0, 0, -1] }), 260, 0.0026);
  for (const x of [m.elbow[0] + 0.09, m.wrist[0] - 0.045]) w.soft(dye(cover(b, 0.0195, both(sleeve(x - 0.007, x + 0.007), flank(-1)), { drape: 0.015 }), 'cloth', HAVEN.gold), 130, 0.005);
  // cuff
  const wristband = cover(b, 0.0335, both(sleeve(cuffAt - 0.046, cuffAt - 0.004), flank(1)), { drape: 0.02, round: 0.003 });
  w.soft(dye(wristband, 'cloth', HAVEN.gold), 240, 0.005);
  soft.add((far, v) => { const a = far / 0.068; return meet(wristband, [cuffAt - 0.025 + v, m.wrist[1] + sin(a) * 0.12, m.wrist[2] + cos(a) * 0.12], [0, -sin(a), -cos(a)]); }, 0.427, 0.038, { beat: 0.0115 });
  w.soft(dye(cover(b, 0.0235, both(sleeve(cuffAt - 0.01, cuffAt + 0.012), flank(1)), { drape: 0.02 }), 'cloth', HAVEN.dark), 110, 0.0055);
  // belt and tools
  w.soft(dye(cover(b, 0.0405, band(belt - 0.017, belt + 0.021), { drape }), 'leather', '#2a3040'), 320, 0.006);
  greatClasp(w, 'pelvis', onFront(b, hub[0], hub[1]), 0.046);
  toolRoll(b, w, belt);
  // trousers with quilted knees, and short boots
  const boot = m.ankle[1] + 0.185;
  w.soft(dye(cover(b, 0.0115, both(below(m.hip[1] + 0.03), above(boot - 0.03)), { drape: 0.02, folds, seed: 5, loose: (_x, y) => bulge(y, boot + 0.035, 0.04, 0.011) + bulge(y, m.knee[1] + 0.12, 0.12, 0.004) }), 'cloth', HAVEN.slate), 1700, 0.007);
  const pad = (x: number, y: number) => hypot((abs(x) - m.knee[0]) / 0.062, (y - m.knee[1] - 0.01) / 0.085) - 1;
  w.soft(dye(cover(b, 0.0275, both(field((x, y) => pad(x, y) * 0.06, EVERYWHERE), front(m.knee[2] + 0.004)), { drape: 0.02, relief: (_x, y) => 0.006 * pillow((y - m.knee[1]) / 0.036), round: 0.006 }), 'cloth', HAVEN.deep), 720, 0.0056);
  boots(b, w, { top: boot, color: HAVEN.dark, thick: 0.0175, sole: HAVEN.felt, cap: '#39425c' });
  w.soft(union(...[0.03, 0.105].map(d => dye(cover(b, 0.024, band(boot - d - 0.009, boot - d + 0.009), { drape: 0.022 }), 'leather', '#39425c'))), 300, 0.006);
  for (const s of SIDES) w.hard(s > 0 ? 'calf_l' : 'calf_r', union(...[0.03, 0.105].map(d => pin(metal(box(0.0165, 0.0115, 0.0035, 0.0018), '#99a0a4'), onLeg(b, s, boot - d, 62), { lift: 0.026 }))), 60, 0.0035);
  // red hair, blown about, and a short beard; a loupe on a band round the head
  const wild: Lock[] = [
    ...row(8, (t, i): Lock => ({ from: [mix(-0.055, 0.05, t), 0.2, 0.082], way: [mix(-0.15, 0.55, t), 0.75, -0.4], long: 0.11 + 0.02 * (i % 3), wide: 0.0125, rise: 0.02, end: 0.026 - 0.006 * (i % 2), fall: 0.05, flat: 1.3 })),
    ...row(7, (t, i): Lock => ({ from: [mix(-0.07, 0.07, t), 0.235, 0.01], way: [mix(-0.5, 0.6, t), 0.1, -1], long: 0.12 + 0.015 * (i % 2), wide: 0.013, rise: 0.02, end: 0.014, fall: 0.2, flat: 1.4 })),
    ...row(8, (t, i): Lock => ({ from: [mix(-0.075, 0.075, t), 0.17, -0.07], way: [mix(-0.4, 0.4, t), -1, -0.1], long: 0.12 - 0.01 * (i % 2), wide: 0.0125, rise: 0.012, end: 0.007, fall: 0.3, flat: 1.4 })),
    ...SIDES.flatMap(s => row(3, (t, i): Lock => ({ from: [s * 0.075, 0.17, mix(0.045, -0.02, t)], way: [0, -0.8, -0.7], long: 0.075 + 0.01 * i, wide: 0.011, rise: 0.009, end: 0.005, fall: 0.2, flat: 1.4 }))),
  ];
  w.layers.push(groomed(b, { thick: 0.007, brow: 0.172 }, wild, { tris: 2500 }));
  w.layers.push(whiskers(b, { full: 0.7, long: 0.036 }));
  loupe(b, w);
  return {
    body: b, layers: w.layers, parts: [...head(b, { from: m.neck[1] - 0.01, age: 0.25, covered: true, brow: 0.85 }), hands(b), bare(b, 420, x => -x > pushed - 0.02 && -x < m.wrist[0] - 0.03), ...soft.parts(), ...stiff.parts()],
    look: { 1: '#e6b795', 2: '#a5562a', 3: HAVEN.ivory, 6: '#6f8f6a', 7: HAVEN.blue },
  };
}
/** A roll of quilted cloth on the hip, with the tools of a man who builds ships. */
function toolRoll(b: Body, w: Outfit, belt: number): void {
  const leather = '#2a3040', y0 = belt - 0.03;
  const roll = union(dye(move(box(0.052, 0.085, 0.009, 0.007), 0, -0.075, 0), 'cloth', HAVEN.deep), dye(move(box(0.054, 0.033, 0.0125, 0.007), 0, -0.118, 0.002), 'cloth', HAVEN.blue), dye(union(move(box(0.011, 0.03, 0.004, 0.002), -0.034, 0.016, 0), move(box(0.011, 0.03, 0.004, 0.002), 0.034, 0.016, 0)), 'leather', leather));
  const file = (x: number, high: number, wide: number, top0: Shape) => union(metal(move(box(wide, high, 0.0035, 0.0015), x, -0.09 + high, 0.0115), '#99a0a4'), move(top0, x, -0.09 + high * 2, 0.0115));
  const tools = union(
    file(-0.036, 0.034, 0.0055, dye(cyl(0.0085, 0.014, 0.004), 'plaster', HAVEN.ivory)), file(-0.013, 0.04, 0.004, metal(turn(torus(0.0085, 0.0034), 90), '#c4c8c8')),
    file(0.011, 0.03, 0.007, brass(box(0.0125, 0.0065, 0.006, 0.002))), file(0.035, 0.037, 0.0045, dye(cyl(0.0075, 0.016, 0.003), 'plaster', '#c2553a')),
  );
  w.hard('thigh_l', pin(union(roll, tools), onLeg(b, 1, y0 - 0.06, 66), { lift: 0.04 }), 760, 0.0034);
  const reel = union(metal(turn(cyl(0.03, 0.012, 0.004), 90), '#99a0a4'), dye(turn(torus(0.024, 0.0058), 90), 'plaster', HAVEN.ivory), metal(move(turn(cyl(0.0075, 0.017, 0.002), 90), 0, 0, 0.003)), metal(move(box(0.004, 0.011, 0.004, 0.0015), 0.0, 0.024, 0.0135)));
  w.hard('pelvis', union(pin(reel, onTrunk(b, belt - 0.012, -58), { lift: 0.052 }), pin(union(dye(box(0.03, 0.026, 0.014, 0.007), 'leather', leather), metal(move(box(0.008, 0.01, 0.004, 0.0015), 0, -0.004, 0.0135))), onTrunk(b, belt - 0.012, 140), { lift: 0.054 })), 460, 0.0034);
}
/** A loupe on a thin arc of metal that runs round the back of the head, swung up to the temple. */
function loupe(b: Body, w: Outfit): void {
  const at = (deg: number, y: number, lift: number): P3 => { const q = touch(b, skull(b).out([0, y, 0]), [sin(deg * RAD), 0, cos(deg * RAD)]); return plus(q.at, q.out, lift); };
  const arc = curve([at(52, 0.142, 0.012), at(80, 0.14, 0.018), at(125, 0.13, 0.02), at(180, 0.124, 0.022), at(235, 0.13, 0.02), at(282, 0.136, 0.014)], 4);
  w.hard('Head', metal(rope(arc, 0.0034), '#99a0a4'), 300, 0.003, true);
  const lens = union(metal(turn(torus(0.0165, 0.0036), 90), '#c4c8c8'), stuff(turn(cyl(0.0155, 0.0028, 0.001), 90), '#d9b878', { glassy: 0.6, skin: 0.4 }, { glow: 0.12 }), metal(move(box(0.0035, 0.017, 0.003, 0.0012), 0.012, -0.022, -0.002), '#99a0a4'), brass(move(turn(cyl(0.0065, 0.006, 0.0015), 90), 0.0125, -0.038, 0)));
  w.hard('Head', pin(lens, { at: at(48, 0.165, 0.016), out: [sin(48 * RAD), 0.1, cos(48 * RAD)] }, { roll: -10 }), 300, 0.0026, true);
}

// ---- the Anvil -----------------------------------------------------------------------------------------------------------
// Blind smiths who see by echo and work gate alloy cold. They carry no light at all, because none of them has ever needed one,
// and they have no idea how beautiful the colours are that heat leaves on their aprons.
const FORGE = { hide: '#3a302b', cloth: '#5b3d31', plate: '#6b6468', wire: '#8b8580' };
/** The colours of tempered steel, from the hot edge inwards: straw, copper, purple, blue, grey. */
const TEMPER = ['#b98f45', '#a8683a', '#74425f', '#3f4f86', '#55687a', FORGE.plate].map(rgb);
/** The colour at a distance from the fire, with soot: `soot` 0 to 1. */
function tempered(t: number, soot = 0): V3 {
  const k = clamp(t) * (TEMPER.length - 1), i = min(TEMPER.length - 2, floor(k)), f = ease(0.1, 0.9, k - i);
  return [0, 1, 2].map(c => mix(TEMPER[i][c], TEMPER[i + 1][c], f) * (1 - 0.62 * soot)) as V3;
}
/** The look of one plate: heated from below, each time a little differently. */
const heated = (seed: number) => {
  const hot = 0.5 + 0.5 * noise(seed * 1.7, 3, 8);
  return (u: number, v: number): V3 => {
    const cloud = fbm(u * 2.6 + seed * 3.1, v * 2.2, seed * 2, 2);
    return tempered(v * (1.45 - 0.7 * hot) + 0.3 * cloud - 0.1 * (1 - hot), ease(0.1, 0.7, cloud + 0.3 * (1 - v)));
  };
};
/** The oldest of the night shift. */
function smith(): Made {
  const b = new Figure({ base: 'female', tall: 2.02, shoulders: 1.5, trunk: 1.4, limbs: 1.28, arms: 1.06, legs: 0.88, head: 1.1, hands: 1.6, neck: 1.62, hips: 1.2, feet: 1.3 }, all(
    shaped({ wide: 0.75, long: -0.1, jaw: 0.75, chin: 0.45, jut: 0.35, cheeks: 0.55, full: 0.15, nose: 0.25, noseWide: 0.95, noseLong: 0.15, bridge: -0.2, lips: 0.15, mouth: 0.55, brow: 0.6, neck: 0.8 }),
    aged(0.55), browed(1.3), pressed(), flat(1), armsBy(1.22), legsBy(1), mood({ smile: 0.35 }),
  ), { back: 4, ahead: 0.012 });
  const m = marks(b), w = new Outfit(b), k = sizeOf(b), folds = creases(b, 1.2), drape = 0.045, belt = m.hip[1] + 0.12, bib = m.chest[1] + 0.1;
  // a tunic of coarse cloth, its sleeves torn off above the elbow, and trousers
  const hole = neckhole(b, 0.125, 0.135, 0.09), end = m.shoulder[0] + 0.125, tunic = cover(b, 0.016, both(hole.where, above(belt - 0.04), inside(end)), { drape, folds, loose: (x, y) => bulge(y, belt + 0.06, 0.07, 0.009) + bulge(abs(x), m.shoulder[0] + 0.09, 0.05, 0.007) });
  w.soft(dye(tunic, 'cloth', FORGE.cloth), 2400, 0.007);
  w.soft(dye(rope(hole.edge(cover(b, 0.016, null, { drape }), -0.002), 0.0115), 'cloth', '#4a3229'), 480, 0.0055, true);
  w.soft(dye(cover(b, 0.031, both(sleeve(end - 0.014, end + 0.006), above(m.chest[1])), { drape: 0.03, round: 0.007 }), 'cloth', '#4a3229'), 420, 0.0055);
  const mid = -0.02, tail = b.hang(around([girth(b, belt + 0.02, mid, 0.034), girth(b, belt - 0.1, mid, [0.05, 0.05, 0.062]), girth(b, belt - 0.24, mid, [0.055, 0.05, 0.07]), [belt - 0.4, 0.36, 0.25, 0.3]], { z: mid, thick: 0.019, from: 44, till: 316, low: a => belt - 0.33 + 0.012 * noise(a * 0.3, 1, 1), wave: flutes(9, 0.02, belt - 0.06, belt - 0.32, 5) }), skirted(b, { from: belt - 0.04, follow: 0.9 }));
  w.soft(dye(tail, 'cloth', FORGE.cloth), 1300, 0.0078, true);
  const boot = m.ankle[1] + 0.17;
  w.soft(dye(cover(b, 0.016, both(below(belt), above(boot - 0.03)), { drape, folds, seed: 7, loose: (_x, y) => bulge(y, boot + 0.05, 0.06, 0.018) + bulge(y, m.knee[1] + 0.14, 0.13, 0.008) }), 'cloth', '#453c38'), 1900, 0.008);
  boots(b, w, { top: boot, color: '#3d332d', thick: 0.02, sole: '#26282a', cuff: '#4b3f37', cuffHigh: 0.05 });
  const toe = cover(b, 0.0285, both(half([0, 0.5, -1], 0.5 * 0.075 - (m.toe[2] - 0.005)), above(0.03), below(0.14)), { drape: 0.03 });
  w.soft(tinted(stuff(toe, FORGE.plate, { hull: 0.8, glassy: 0.2 }), (x, _y, z, o) => { [o.r, o.g, o.b] = tempered((m.toe[2] + 0.12 - z) * 5 + 0.25 * noise(x * 20, 1, z * 20), 0.25); }), 420, 0.0065);
  // the apron: hide below, plates on top
  const wide = (y: number): number => mix(0.185, 0.245, ease(bib, belt + 0.08, y)), hide = cover(b, 0.034, both(field((x, y) => abs(x) - wide(y), EVERYWHERE), front(-0.01), below(bib + 0.012), above(belt - 0.02)), { drape, round: 0.007 });
  w.soft(dye(hide, 'leather', FORGE.hide), 700, 0.0075);
  const hem = m.knee[1] - 0.03, rings: Ring[] = [girth(b, belt + 0.02, mid, 0.04), girth(b, belt - 0.1, mid, [0.05, 0.05, 0.04]), girth(b, belt - 0.24, mid, [0.05, 0.055, 0.05]), girth(b, m.knee[1] + 0.12, mid, [0.05, 0.08, 0.05]), girth(b, hem - 0.03, mid, [0.05, 0.1, 0.05])];
  const lap = b.hang(around(rings, { z: mid, thick: 0.02, from: -58, till: 58, low: a => hem + 0.06 * (abs(a) / 58) ** 2 }), skirted(b, { from: belt - 0.06, follow: 0.9 }));
  w.soft(dye(lap, 'leather', FORGE.hide), 620, 0.0085, true);
  const plates = [...apron({ hide, lap, bib, belt, hem, wide, mid }), ...gauntlets(b, w)];
  // straps of wire rope over the shoulders, crossed behind
  for (const s of SIDES) {
    const lie = (q: Spot): P3 => plus(q.at, q.out, 0.01), front0 = (x: number, y: number) => lie(meet(tunic, [s * x, y, 0.5], [0, 0, -1])), back = (x: number, y: number) => lie(meet(tunic, [s * x, y, -0.5], [0, 0, 1]));
    const over = [front0(0.135, bib + 0.004), front0(0.14, bib + 0.05), front0(0.148, m.shoulder[1] - 0.03), lie(meet(tunic, [s * 0.155, m.shoulder[1] + 0.3, m.neck[2] + 0.02], [0, -1, 0])), back(0.14, m.shoulder[1] - 0.02), back(0.03, m.chest[1] + 0.02), back(-0.07, m.waist[1]), back(-0.15, belt + 0.03)];
    w.soft(stuff(rope(curve(over, 5), 0.0165, { twist: 8 }), FORGE.wire, { hull: 0.6, leather: 0.4 }), 560, 0.006, true);
  }
  w.soft(dye(cover(b, 0.045, band(belt - 0.03, belt + 0.03), { drape }), 'leather', '#2c2623'), 460, 0.0075);
  // her head: ribs instead of ears, hair drawn back into one heavy plait with links in it
  const h = skull(b), hear = (s: Side, r: number, a: number): P3 => {
    // the side of a skull is smooth enough for a formula, and ears should not follow every bump
    const y = 0.092 + r * 1.32 * sin(a * RAD), z = -r * cos(a * RAD), x = 0.0835 - 3 * (z + 0.008) ** 2 - (y < 0.09 ? 3.6 * (0.09 - y) ** 2 : 1.4 * (y - 0.11) ** 2);
    return h.out([s * x, y, z]);
  };
  const ribs = SIDES.flatMap(s => [0.013, 0.0265, 0.04, 0.0535].map((r, i) => rope(row(13, t => hear(s, r, mix(-112 + i * 6, 128 - i * 4, t))), (0.0072 + 0.0006 * i) * k)));
  w.hard('Head', dye(union(...ribs), 'skin', '#e6d2ca', { slot: 1, vary: 0.05 }), 1500, 0.004, true);
  plait(b, w, k);
  const spots = new Pieces(b);
  for (let i = 0; i < 26; i++) {
    const s = i % 2 ? 1 : -1, q = onArm(b, s * mix(m.shoulder[0] + 0.12, m.elbow[0] - 0.02, abs(noise(i * 3.1, 2, 5))), mix(-40, 200, abs(noise(i * 1.7, 9, 1)))), r = 0.003 + 0.004 * abs(noise(i * 2.3, 4, 4));
    dab(spots, b, q, r);
  }
  return {
    body: b, layers: w.layers,
    parts: [...head(b, { from: m.neck[1] - 0.12, open: 0.1, age: 0.75, lines: 0.35, shut: true, brows: false, covered: true }), bare(b, 700, (x, y) => abs(x) > m.shoulder[0] + 0.09 && abs(x) < m.elbow[0] + 0.07 && y > m.chest[1]), spots.part('skin', '#c9a596'), ...plates],
    look: { 1: '#a08476', 2: '#8d8782' },
  };
}
/** A small round mark on the skin: an old burn. */
function dab(p: Pieces, b: Body, { at, out }: Spot, r: number): void {
  const up: P3 = abs(out[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], X = unit(cross(up, out)), Y = cross(out, X), n = 6;
  const pts = row(n, (_t, i): [number, number] => [cos((i / n) * PI * 2) * r, sin((i / n) * PI * 2) * r * 1.3]);
  p.outline(pts, (u, v) => { const q = plus(plus(at, X, u), Y, v), d = b.distance(...q); return { at: plus(q, facing(b, q, 0.01), -d), out: facing(b, q, 0.01) }; }, 0.0014);
}
/** Four rows of plates on the breast and the belly, and five that hang over the legs and move with them. */
function apron(o: { hide: Shape; lap: Shape; bib: number; belt: number; hem: number; wide: (y: number) => number; mid: number }): Part[] {
  const on = (x: number, y: number): Spot => { const q = meet(o.hide, [x, y, 0.5], [0, 0, -1]); return { at: q.at, out: unit([q.out[0], q.out[1] * 0.3, q.out[2]]) }; }, gap = (o.bib + 0.01 - o.belt) / 4, out: Plates[] = [];
  let seed = 3;
  for (const [r, name] of ['spine_03', 'spine_03', 'spine_02', 'spine_01'].entries()) {
    const y = o.bib + 0.01 - gap * (r + 0.5), half = o.wide(y) - 0.002, n = [3, 3, 4, 4][r], one = half / n, set = new Plates(name);
    for (let i = 0; i < n; i++) {
      const s = seed++, x = -half + one * (2 * i + 1);
      set.add(on(x, y), one * 1.12, gap * 0.68, { lift: 0.016 - 0.0035 * r + 0.0035 * ((i + r) % 2), roll: 4 * noise(s * 2.1, 1, 1), bow: 0.3, up: [0, 1, 0.1], tint: heated(s), dent: 0.004, seed: s, thick: 0.0065 });
    }
    out.push(set);
  }
  const down = (a: number, y: number): Spot => meet(o.lap, [sin(a * RAD) * 0.6, y, o.mid + cos(a * RAD) * 0.6], [-sin(a * RAD), 0, -cos(a * RAD)]), rows = 5, fall = (o.belt - 0.035 - o.hem) / rows;
  for (const [name, angles] of [['pelvis', [0]], ['thigh_l', [22, 45]], ['thigh_r', [-22, -45]]] as [string, number[]][]) {
    const set = new Plates(name);
    for (let r = 0; r < rows; r++) for (const [i, a] of angles.entries()) {
      const s = seed++, y = o.belt - 0.035 - fall * (r + 0.5) + (i ? 0.014 : 0);
      set.add(down(a, y), 0.064 + 0.005 * r, fall * 0.7, { lift: (name === 'pelvis' ? 0.004 : 0.012) + 0.0035 * (rows - r) + 0.003 * (i % 2), roll: 4 * noise(s * 2.1, 1, 1), bow: 0.3, tint: heated(s), dent: 0.004, seed: s, thick: 0.0065 });
    }
    out.push(set);
  }
  return out.map(p => p.part());
}
/** Gauntlets up to the elbow, twice as wide as the arm in them. */
function gauntlets(b: Body, w: Outfit): Part[] {
  const m = marks(b), from = m.elbow[0] + 0.045, to = m.wrist[0] - 0.01, open: Field = x => 0.03 * ease(to, from, abs(x)), tubes = cover(b, 0.031, sleeve(from, to), { drape: 0.03, loose: open, round: 0.01, relief: x => 0.006 * pillow((abs(x) - from) / 0.066) }), out: Part[] = [];
  w.soft(dye(tubes, 'leather', '#54402f'), 1300, 0.0068);
  w.soft(dye(cover(b, 0.045, sleeve(from - 0.012, from + 0.018), { drape: 0.03, loose: open, round: 0.008 }), 'leather', '#2c2623'), 420, 0.0065);
  // the hands: thick hide
  w.soft(dye(cover(b, 0.0095, outsideOf(m.wrist[0] - 0.02), { drape: 0.012 }), 'leather', '#54402f'), 2300, 0.0062);
  for (const s of SIDES) {
    const side = s > 0 ? 'l' : 'r', arm = new Plates(`lowerarm_${side}`), hand = new Plates(`hand_${side}`), long = (to - from) / 3, a = 80 * RAD;
    for (let i = 0; i < 3; i++) {
      const at = meet(tubes, [s * (from + 0.01 + long * (i + 0.5)), m.wrist[1] + sin(a) * 0.3, m.wrist[2] + cos(a) * 0.3], [0, -sin(a), -cos(a)]);
      arm.add(at, 0.062 - 0.005 * i, long * 0.66, { lift: 0.011 - 0.004 * i, bow: 0.1, up: [-s, 0, 0], tint: heated(40 + i + s * 5), dent: 0.004, seed: i + s, thick: 0.0065 });
    }
    const knuckle = b.joint(`middle_01_${side}`), back = touch(b, [mix(s * m.wrist[0], knuckle[0], 0.6), knuckle[1] - 0.005, knuckle[2] - 0.004], [0, 1, 0]);
    hand.add(back, 0.056, 0.058, { lift: 0.012, bow: 0.12, up: [-s, 0, 0], tint: heated(60 + s), dent: 0.003, thick: 0.0065 });
    out.push(arm.part(), hand.part());
    for (const [i, f] of ['index', 'middle', 'ring', 'pinky'].entries()) {
      const p = b.joint(`${f}_01_${side}`), q = b.joint(`${f}_02_${side}`), one = new Plates(`${f}_01_${side}`), at = touch(b, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], [0, 1, 0]);
      one.add(at, 0.0145, abs(q[0] - p[0]) * 0.46, { lift: 0.0095, bow: 0.03, up: [-s, 0, 0], tint: heated(70 + i + s), thick: 0.005, fine: 2 });
      out.push(one.part());
    }
  }
  return out;
}
/** Farther out than this, on both sides. */
const outsideOf = (x: number): Shape => field(px => x - abs(px), EVERYWHERE);
/** One plait, as thick as a wrist, with a forged link for everybody she trusts. */
function plait(b: Body, w: Outfit, k: number): void {
  const { out } = skull(b), at = (x: number, y: number, z: number): P3 => out([x, y, z]);
  const tight = row(11, (t, i): Lock => ({ from: [mix(-0.062, 0.062, t), 0.172, 0.08], way: [mix(-0.12, 0.12, t), 0.6, -1], long: 0.235 - 0.01 * (i % 2), wide: 0.0125, rise: 0.004, end: 0.012, fall: 0.1, flat: 1.5, point: 0.3, root: 0.3 }));
  const back = curve([at(0, 0.17, -0.118), at(0, 0.09, -0.15), at(0.005, -0.03, -0.162), at(0.01, -0.16, -0.158), at(0.012, -0.29, -0.15)], 5), strand0 = along(back), long = 0.46 * k;
  const braid = field((x, y, z) => { const p = strand0(x, y, z); if (p.d > 0.08) return p.d - 0.04; const t = clamp(p.s / long), r = k * mix(0.031, 0.017, t); return (hypot(p.u * 0.9, p.v * 1.15) - r - 0.007 * k * abs(sin(p.s * (64 / k) + (p.u > 0 ? 1.5 : 0)))) * 0.7; }, ballOf(back, 0.05));
  const of = HAIR.fair;
  w.layers.push(groomed(b, { thick: 0.006, brow: 0.168, ears: 2.35 }, tight, { of: 'fair', tris: 1500 }));
  w.hard('Head', stuff(braid, '#d2d2d2', of, { slot: 2 }), 760, 0.005, true);
  const link = (t: number) => { const i = Math.round(t * (back.length - 1)), a = back[max(0, i - 1)], c = back[min(back.length - 1, i + 1)], r = k * mix(0.04, 0.026, t); return pin(turn(torus(r, 0.0088), 90), { at: back[i], out: unit(minus(c, a)) }, { up: [0, 0, -1] }); };
  w.hard('Head', tinted(metal(union(...[0.32, 0.4, 0.62, 0.7, 0.78, 0.97].map(link)), FORGE.wire), (_x, y, _z, o) => { [o.r, o.g, o.b] = tempered(0.3 + 0.7 * abs(noise(y * 24, 3, 3)), 0.1); }), 560, 0.004, true);
}

// ---- the Last Garrison ---------------------------------------------------------------------------------------------------
// Sergeant Strake, a hundred and ninety years at her post. One uniform, mended whenever it needed it, with whatever there was:
// curtains, sacks, the coats of the others. Nobody has ever inspected it. She keeps the buttons polished all the same.
const POST = { coat: '#7d7684', faded: '#948c93', dark: '#4b4653', ochre: '#a08455', sage: '#76806a', brick: '#8f5f4c', slate: '#5c6670', sack: '#b3a586', thread: '#e6dcc4' };
/** A patch: a piece of other cloth with crooked edges, and the stitches that hold it. */
interface Mend { at: Along; w: number; h: number; roll: number; color: string; seed: number; thread?: string }
function mended(b: Body, list: Mend[]): Part[] {
  const cloths = new Map<string, Pieces>(), threads = new Map<string, Pieces>(), of = (m: Map<string, Pieces>, k: string): Pieces => { let p = m.get(k); if (!p) m.set(k, (p = new Pieces(b))); return p; };
  for (const { at, w, h, roll, color, seed, thread = POST.thread } of list) {
    const c = cos(roll * RAD), s = sin(roll * RAD), big = max(1, (w + h) / 0.09), wob = (n: number) => 0.0055 * noise(seed * 3.3 + n * 1.7, n, seed), on = (x: number, y: number): Spot => at(x * c - y * s, x * s + y * c);
    /** The edge of the patch: corners that are not quite where they should be. */
    const corner = (i: number): [number, number] => [[-w, -h], [w, -h], [w, h], [-w, h]][i % 4].map((v, k) => v + wob(i * 2 + k)) as [number, number];
    const inner = (u: number, v: number): Spot => { const [a, d, e, f] = [0, 1, 2, 3].map(corner), x = mix(mix(a[0], d[0], u), mix(f[0], e[0], u), v), y = mix(mix(a[1], d[1], u), mix(f[1], e[1], u), v); return on(x, y); };
    of(cloths, color).strip(inner, 5, 5, 0.0028);
    for (let i = 0; i < 4; i++) {
      const p = corner(i), q = corner(i + 1), l = hypot(q[0] - p[0], q[1] - p[1]), dx = (q[0] - p[0]) / l, dy = (q[1] - p[1]) / l;
      stitched(of(threads, thread), (far, off) => on(p[0] + dx * far + dy * off, p[1] + dy * far - dx * off), l, { every: 0.0135 * big, size: 0.0125 * big, thick: 0.0032 * big, slant: 0.35 * noise(seed, i, 2), lift: 0.0048 });
    }
  }
  return [...[...cloths].map(([k, p]) => p.part('cloth', k)), ...[...threads].map(([k, p]) => p.part('cloth', k))];
}
/** The old soldier: very thin, very straight, chin up. */
function sergeant(): Made {
  const b = new Figure({ base: 'female', tall: 1.84, limbs: 0.8, trunk: 0.88, shoulders: 1.02, neck: 0.84, hips: 0.92 }, all(
    shaped({ long: 0.6, wide: -0.3, jaw: 0.25, chin: 0.5, jut: 0.3, cheeks: 0.9, full: -0.95, nose: 0.7, noseWide: 0.35, noseLong: 0.5, bridge: 0.6, lips: -0.45, brow: 0.45, lift: 0.25, eyes: -0.05, ears: 0.8, neck: -0.6 }),
    aged(1.1), flat(1), mood({ inner: -0.1, outer: 0.35, smile: -0.5 }),
  ), { back: 19, ahead: -0.012 });
  const m = marks(b), w = new Outfit(b), drape = 0.034, folds = creases(b, 0.9), belt = m.hip[1] + 0.145;
  // the coat, buttoned to the chin
  const cuffAt = m.wrist[0] - 0.025, high = m.neck[1] + 0.002, neck = half([0, 1, 0.35], high + 0.35 * m.neck[2]);
  const coat = cover(b, 0.0155, both(neck, above(belt - 0.01), inside(cuffAt)), { drape, folds, seed: 6, loose: (x, y) => (abs(x) > m.shoulder[0] ? 0.004 : bulge(y, belt + 0.04, 0.04, 0.003)) });
  const bleached = (s: Shape): Shape => tinted(s, (x, y, z, o) => {
    // the sun has been at it for longest on the shoulders and the outside of the sleeves
    const top0 = ease(m.chest[1] - 0.05, m.shoulder[1] + 0.05, y), blot = fbm(x * 7, y * 7, z * 7, 3);
    stain(o, POST.faded, 0.65 * top0 + 0.4 * blot);
    stain(o, POST.dark, 0.55 * ease(0.1, 0.6, -blot));
  });
  w.soft(bleached(dye(coat, 'cloth', POST.coat)), 4000, 0.006);
  // the skirts of it, open in front, to the knee; on the left they are cut away to make room for the brace
  const mid = -0.03, hem = m.knee[1] + 0.02, sway = skirted(b, { from: belt - 0.05 });
  const rings: Ring[] = [girth(b, belt + 0.03, mid, 0.02), girth(b, belt - 0.02, mid, 0.024), girth(b, belt - 0.06, mid, 0.034), girth(b, belt - 0.14, mid, [0.036, 0.046, 0.058]), [belt - 0.3, 0.212, 0.15, 0.185], [hem - 0.05, 0.236, 0.17, 0.205]];
  const ragged = (a: number): number => hem + 0.007 * noise(a * 0.21, 4, 1) + (belt - 0.135 - hem) * ease(2, 24, a) * ease(142, 108, a), tails = b.hang(around(rings, { z: mid, thick: 0.013, from: 7, till: 353, low: ragged, wave: flutes(8, 0.022, belt - 0.1, hem, 9) }), sway);
  w.soft(tinted(bleached(dye(tails, 'cloth', POST.coat)), (x, y, z, o) => { if (tails.side(x, y, z) < 0) stain(o, POST.dark, 0.85); }), 2700, 0.0062, true);
  // a stiff collar, as high as she can stand it
  const throat = m.neck[2] + 0.01, stand: Ring[] = [[m.neck[1] - 0.034, 0.09, 0.084, 0.082], [m.neck[1] - 0.012, 0.072, 0.073, 0.072], [m.neck[1] + 0.07, 0.07, 0.072, 0.07]];
  const rim = (a: number): number => m.neck[1] + 0.052 - 0.012 * cos(a * RAD), collar = around(stand, { z: throat, from: 5, till: 355, thick: 0.012, high: rim });
  w.hard('neck_01', dye(collar, 'cloth', POST.dark), 560, 0.0046, true);
  // belt and a strap across, both made for somebody larger
  const girt = girdle(b, w, rings, belt, 0.02, { z: mid, over: 0.011, surface: 'leather', color: '#3d332d', how: sway }), hide = new Pieces(b);
  const across = sling(coat, [{ x: -0.09, y: belt + 0.01 }, { x: -0.02, y: m.chest[1] - 0.02 }, { x: 0.07, y: m.shoulder[1] - 0.04, turn: 12 }, { x: 0.1, y: m.shoulder[1] - 0.03, z: m.neck[2] + 0.01, turn: 88 }, { x: 0.06, y: m.shoulder[1] - 0.05, turn: 170 }, { x: -0.04, y: m.waist[1] + 0.05, turn: 180 }, { x: -0.1, y: belt + 0.01, turn: 180 }]);
  hide.strap(across.on, across.long, 0.032, 0.0055);
  buttons(b, w, coat, belt, girt);
  // gloves that were white, and cuffs turned three times
  w.soft(dye(cover(b, 0.0235, sleeve(cuffAt - 0.055, cuffAt + 0.003), { drape: 0.02, loose: x => 0.004 * ease(cuffAt - 0.05, cuffAt, abs(x)) }), 'cloth', POST.dark), 620, 0.0052);
  // breeches and one good boot; the other leg is carried by the brace
  const boot = m.knee[1] - 0.09;
  w.soft(dye(cover(b, 0.0105, both(below(m.hip[1] + 0.05), above(boot - 0.03)), { drape: 0.02, folds, seed: 8, loose: (_x, y) => bulge(y, m.knee[1] + 0.16, 0.12, 0.006) }), 'cloth', '#6a655f'), 1500, 0.007);
  boots(b, w, { top: boot, color: '#3f3a38', sole: '#25282b', cap: '#4a4442', thick: 0.0135 });
  brace(b, w, m.knee[1]);
  // the mends
  const onCoat = (x0: number, y0: number, back = false): Along => (x, y) => meet(coat, [x0 + (back ? -x : x), y0 + y, back ? -0.4 : 0.4], [0, 0, back ? 1 : -1]);
  const onSleeve = (s: Side, x0: number, a0: number): Along => (x, y) => { const a = a0 * RAD + y / 0.058; return meet(coat, [s * (x0 + x), m.shoulder[1] + sin(a) * 0.16, m.elbow[2] + cos(a) * 0.16], [0, -sin(a), -cos(a)]); };
  const onTail = (a0: number, y0: number): Along => (x, y) => { const a = a0 * RAD + x / 0.2; return meet(tails, [sin(a) * 0.4, y0 + y, mid + cos(a) * 0.4], [-sin(a), 0, -cos(a)]); };
  const mends = mended(b, [
    { at: onCoat(0.085, m.chest[1] + 0.035), w: 0.036, h: 0.03, roll: 8, color: POST.sage, seed: 1 },
    { at: onCoat(-0.075, m.waist[1] + 0.0), w: 0.03, h: 0.038, roll: -12, color: POST.ochre, seed: 2 },
    { at: onCoat(0.06, m.waist[1] - 0.005), w: 0.022, h: 0.02, roll: 20, color: POST.brick, seed: 3, thread: '#3a3632' },
    { at: onCoat(-0.05, m.chest[1] + 0.06, true), w: 0.055, h: 0.045, roll: -6, color: POST.slate, seed: 4 },
    { at: onCoat(0.07, m.chest[1] - 0.03, true), w: 0.036, h: 0.05, roll: 10, color: POST.sack, seed: 5, thread: '#3a3632' },
    { at: onCoat(-0.045, m.waist[1] - 0.01, true), w: 0.034, h: 0.028, roll: 4, color: POST.sage, seed: 6 },
    { at: onSleeve(1, m.elbow[0], 150), w: 0.056, h: 0.052, roll: 0, color: POST.ochre, seed: 7 },
    { at: onSleeve(-1, m.elbow[0] - 0.005, 150), w: 0.05, h: 0.055, roll: 5, color: POST.slate, seed: 8 },
    { at: onSleeve(1, m.shoulder[0] + 0.07, 60), w: 0.034, h: 0.03, roll: 14, color: POST.sack, seed: 9, thread: '#3a3632' },
    { at: onSleeve(-1, m.elbow[0] + 0.12, 50), w: 0.04, h: 0.026, roll: -10, color: POST.brick, seed: 10 },
    { at: onSleeve(1, m.elbow[0] + 0.13, 20), w: 0.03, h: 0.03, roll: 24, color: POST.sage, seed: 11 },
    { at: onTail(154, hem + 0.27), w: 0.045, h: 0.055, roll: 6, color: POST.sack, seed: 12, thread: '#3a3632' },
    { at: onTail(-46, hem + 0.2), w: 0.05, h: 0.04, roll: -9, color: POST.slate, seed: 13 },
    { at: onTail(-20, hem + 0.06), w: 0.036, h: 0.036, roll: 12, color: POST.brick, seed: 14 },
    { at: onTail(176, hem + 0.09), w: 0.06, h: 0.05, roll: -4, color: POST.ochre, seed: 15 },
    { at: onTail(-140, hem + 0.26), w: 0.045, h: 0.06, roll: 7, color: POST.sage, seed: 16 },
    { at: onTail(-92, hem + 0.09), w: 0.034, h: 0.04, roll: 15, color: POST.sack, seed: 17, thread: '#3a3632' },
  ]);
  // white hair, cut by herself with a knife, and thin on top
  const chopped = [
    ...row(8, (t, i): Lock => ({ from: [mix(-0.05, 0.05, t), 0.2, 0.066], way: [mix(-0.5, 0.35, t), 0.3, -1], long: 0.1 + 0.014 * (i % 3), wide: 0.0095, rise: 0.005, end: 0.007, fall: 0.15, flat: 1.6, root: 0.35 })),
    ...row(8, (t, i): Lock => ({ from: [mix(-0.07, 0.07, t), 0.19, -0.045], way: [mix(-0.5, 0.5, t), -0.9, -0.5], long: 0.095 + 0.012 * (i % 2), wide: 0.0105, rise: 0.006, end: 0.006, fall: 0.3, flat: 1.6 })),
    ...SIDES.flatMap(s => row(4, (t, i): Lock => ({ from: [s * 0.075, 0.165, mix(0.05, -0.03, t)], way: [0, -0.7, -0.7], long: 0.06 + 0.008 * (i % 2), wide: 0.009, rise: 0.005, end: 0.005, fall: 0.2, flat: 1.6 }))),
  ];
  w.layers.push(groomed(b, { thick: 0.004, brow: 0.182, temple: 0.135 }, chopped, { of: 'fair', tris: 1900 }));
  return {
    body: b, layers: w.layers,
    parts: [...head(b, { from: m.neck[1], age: 1, lines: 1.05, covered: true, brow: 1.1 }), hands(b, '#cfc8b8', 0.003, 'cloth'), ...mends, hide.part('leather', '#4a3d34')],
    look: { 1: '#7a5442', 2: '#dedbd4', 6: '#8a9aa6' },
  };
}
/** Buttons she has polished every morning, and a bar with one notch for every ten years. */
function buttons(b: Body, w: Outfit, coat: Shape, belt: number, girt: Shape): void {
  const m = marks(b), knob = brass(blend(0.003, turn(cyl(0.0115, 0.003, 0.0015), 90), move(sphere(0.0075), 0, 0, 0.0015)), '#d6ab50'), front0 = (x: number, y: number) => meet(coat, [x, y, 0.4], [0, 0, -1]);
  const heights = row(6, t => mix(m.neck[1] - 0.055, belt + 0.045, t)), upper = heights.filter(y => y > m.chest[1] - 0.05), lower = heights.filter(y => y <= m.chest[1] - 0.05);
  w.hard('spine_03', union(...upper.map(y => pin(knob, front0(0.0, y), { lift: 0.002 }))), 46 * upper.length, 0.0028);
  w.hard('spine_02', union(...lower.map(y => pin(knob, front0(0.0, y), { lift: 0.002 }))), 46 * lower.length, 0.0028);
  const bar = union(metal(box(0.045, 0.0085, 0.0028, 0.0015), '#8d9599'), ...row(19, t => brass(move(box(0.0014, 0.0062, 0.0022, 0.0006), mix(-0.0405, 0.0405, t), 0, 0.0028), '#e0b65a')));
  w.hard('spine_03', pin(bar, front0(0.082, m.chest[1] + 0.09), { lift: 0.0035, roll: -3 }), 420, 0.0018, true);
  const buckle = union(brass(cut(box(0.026, 0.024, 0.004, 0.003), box(0.017, 0.015, 0.02, 0.002), 0.001), '#d6ab50'), brass(move(box(0.002, 0.0225, 0.0035, 0.001), 0, 0, 0.003), '#d6ab50'));
  w.hard('spine_01', pin(buckle, meet(girt, [0, belt, 0.4], [0, 0, -1]), { lift: 0.003 }), 200, 0.0028);
}
/** The brace that carries her left leg: two rails, four cuffs, a hinge at the knee and the spring that straightens it. She made it herself, twice. */
function brace(b: Figure, w: Outfit, knee: number): void {
  const m = marks(b), x0 = m.knee[0], z0 = m.knee[2] + 0.004, leather = '#5a4232', bright = '#a9b1b5';
  /** A place beside the leg: outside or inside. */
  const beside = (side: 1 | -1, y: number, off: number): P3 => { const q = touch(b, [x0, y, z0], [side, 0, 0]); return [q.at[0] + side * off, y, z0]; };
  const cuff = (y: number, h: number, thick: number) => cover(b, thick, both(band(y - h, y + h), field(x => 0.022 - x, EVERYWHERE)), { drape: 0.02, round: 0.004 });
  const high = [knee + 0.31, knee + 0.105], low = [knee - 0.125, m.ankle[1] + 0.09];
  w.hard('thigh_l', union(...high.map(y => dye(cuff(y, 0.03, 0.0265), 'leather', leather)), ...high.map(y => metal(cuff(y, 0.0085, 0.0305), STEEL))), 800, 0.0055);
  w.hard('calf_l', union(...low.map(y => dye(cuff(y, 0.026, 0.0255), 'leather', leather)), ...low.map(y => metal(cuff(y, 0.0075, 0.0295), STEEL))), 700, 0.0052);
  for (const side of SIDES) {
    const off = side > 0 ? 0.036 : 0.026, hinge = beside(side, knee, side > 0 ? 0.04 : 0.022), top0 = beside(side, high[0] + 0.045, off), rail = (a: P3, c: P3) => limb(a, c, 0.0088);
    const joint = (s: Shape): Shape => move(turn(s, 0, 0, 90), ...hinge), big = side > 0 ? 1 : 0.7;
    w.hard('thigh_l', union(metal(union(rail(top0, beside(side, high[1], off)), rail(beside(side, high[1], off), hinge)), bright), metal(joint(cyl(0.031 * big, 0.0075, 0.002)), bright), brass(joint(cyl(0.013 * big, 0.0145, 0.003)))), 420, 0.0042, true);
    w.hard('calf_l', union(metal(union(rail(hinge, beside(side, low[0], off)), rail(beside(side, low[0], off), beside(side, low[1], off)), rail(beside(side, low[1], off), beside(side, 0.05, off + 0.004))), bright), metal(joint(cyl(0.036 * big, 0.0042, 0.0015)), STEEL), metal(move(turn(cyl(0.014, 0.006, 0.002), 0, 0, 90), ...beside(side, 0.05, off + 0.004)), STEEL)), 420, 0.0042, true);
  }
  const up = beside(1, knee + 0.19, 0.056), down = beside(1, knee - 0.1, 0.056), turns = 9, coil = row(turns * 9 + 1, (t): P3 => [mix(up[0], down[0], t) + 0.0155 * cos(t * PI * 2 * turns), mix(up[1], down[1], t), mix(up[2], down[2], t) - 0.002 + 0.0155 * sin(t * PI * 2 * turns)]);
  w.soft(b.hang(brass(rope(coil, 0.0046), '#c99a4a'), p => { const t = ease(knee - 0.09, knee + 0.14, p[1]); return { free: 1, by: [['thigh_l', t], ['calf_l', 1 - t]] }; }), 1200, 0.004, true);
}

// ---- the Breathkeepers ---------------------------------------------------------------------------------------------------
// They turn the wheel that makes their air, and for the salt terraces outside they have forty suits, handed down for eleven
// centuries. This one has had thirty owners. The hood opens like a shell, the window lifts off the face like a lid.
const TERRACE = { suit: '#6f9087', deep: '#47625c', seam: '#3c4f4b', salt: '#ebe6d8', hose: '#4a3a34', rubber: '#33393a', brass: '#c0954a' };
/** The old mother of the wheel. */
function saltmother(): Made {
  const b = new Figure({ base: 'female', tall: 1.55, head: 1.22, trunk: 1.28, limbs: 1.16, hips: 1.18, legs: 0.92, hands: 1.12, feet: 1.12 }, all(
    shaped({ wide: 0.6, long: -0.5, jaw: 0.3, chin: 0.4, jut: 0.45, cheeks: 1, full: 0.5, nose: 0.3, noseWide: 0.75, noseLong: -0.1, lips: -0.8, mouth: -0.1, eyes: -0.2, tilt: -0.45, brow: 0.15 }),
    aged(0.95), flat(1), mood({ inner: 0.75, outer: -0.3, smile: 1.7 }),
  ), { back: 3, ahead: 0.012 });
  const m = marks(b), w = new Outfit(b), k = sizeOf(b), folds = creases(b, 1.25), drape = 0.05;
  // the suit: thick as a blanket, and stiff with age
  const ankle0 = m.ankle[1] + 0.11, cuffAt = m.wrist[0] - 0.03, neck = half([0, 1, 0.35], m.neck[1] - 0.004 + 0.35 * m.neck[2]);
  const suit = cover(b, 0.027, both(neck, above(ankle0 - 0.03), inside(cuffAt)), {
    drape, folds, seed: 11,
    loose: (x, y) => bulge(y, m.waist[1] - 0.06, 0.13, 0.018) + bulge(y, ankle0 + 0.03, 0.045, 0.012) + (abs(x) > m.shoulder[0] ? bulge(abs(x), m.elbow[0] + 0.02, 0.09, 0.008) : 0),
  });
  /** How much salt there is at a place: it comes from below, and it settles on whatever faces up. */
  const salty = (x: number, y: number, z: number): number => 0.75 * ease(0.42, 0.12, y) + 0.7 * ease(m.shoulder[1] - 0.02, m.shoulder[1] + 0.06, y) + 0.55 * bump(y - m.knee[1] - 0.02, 0.06) * ease(-0.01, 0.05, z) + 0.9 * fbm(x * 9 + 3, y * 9, z * 9, 3) - 0.12;
  w.soft(tinted(stuff(suit, TERRACE.suit, { leather: 0.5, cloth: 0.5 }), (x, y, z, o) => {
    stain(o, TERRACE.deep, 0.7 * ease(0.05, 0.5, -fbm(x * 5, y * 5, z * 5 + 4, 3)));
    stain(o, TERRACE.salt, ease(0.12, 0.62, salty(x, y, z)) * 0.88);
  }), 4300, 0.007);
  // the salt itself, in crusts
  const crust = cover(b, 0.029, field((x, y, z) => max(0.47 - salty(x, y, z), y - m.shoulder[1] - 0.075, ankle0 - y, abs(x) - cuffAt + 0.02) * 0.08, EVERYWHERE), {
    drape, round: 0.004, loose: (_x, y) => bulge(y, m.waist[1] - 0.06, 0.13, 0.018) + bulge(y, ankle0 + 0.03, 0.045, 0.012), relief: (x, y, z) => 0.011 * facets(x * 46, y * 46, z * 46),
  });
  w.soft(stuff(crust, '#f3efe4', { snow: 0.75, salt: 0.25 }), 1700, 0.0062);
  // taped seams
  const tapes = new Pieces(b), studs: Shape[] = [];
  for (const s of SIDES) {
    const side = sling(suit, [{ x: 0, y: m.neck[1] - 0.09, side: s * 62 }, { x: 0, y: m.chest[1] - 0.06, side: s * 70 }, { x: 0, y: m.waist[1] - 0.05, side: s * 66 }, { x: 0, y: m.hip[1] - 0.02, side: s * 70 }]);
    tapes.strap(side.on, side.long, 0.024, 0.003);
    for (let i = 0; i < 7; i++) studs.push(pin(brass(turn(cyl(0.0052, 0.003, 0.0012), 90), TERRACE.brass), side.on((side.long * (i + 0.5)) / 7, 0), { lift: 0.003 }));
  }
  w.soft(union(...studs), 220, 0.0032, true);
  // the ring that the hood sits on, and the hood
  const top0 = m.neck[1] - 0.012, ring = (r: number, thick: number, y: number, tilt: number): Shape => move(turn(torus(r, thick), tilt), 0, y, m.neck[2] + 0.022);
  w.hard('spine_03', union(brass(ring(0.136, 0.0165, top0, 13), TERRACE.brass), dye(ring(0.137, 0.0125, top0 - 0.021, 13), 'leather', TERRACE.rubber), ...row(9, t => { const a = (t * 320 - 160) * RAD; return brass(move(turn(cyl(0.0085, 0.021, 0.003), 13), sin(a) * 0.137, top0 - 0.004 - cos(a) * 0.137 * sin(13 * RAD), m.neck[2] + 0.022 + cos(a) * 0.137 * cos(13 * RAD)), TERRACE.brass); })), 1300, 0.0046, true);
  hood(b, w, k, top0);
  hoses(b, w, suit, tapes);
  // gloves, boots, and what hangs at the belt
  w.soft(brass(cover(b, 0.036, sleeve(cuffAt - 0.006, cuffAt + 0.014), { drape: 0.03, round: 0.005 }), TERRACE.brass), 480, 0.0052);
  boots(b, w, { top: ankle0, color: TERRACE.rubber, thick: 0.023, sole: '#23282a', cap: '#54605e' });
  w.soft(brass(cover(b, 0.0385, band(ankle0 - 0.014, ankle0 + 0.006), { drape: 0.03, round: 0.005 }), TERRACE.brass), 420, 0.0055);
  // white hair, parted in the middle
  const parted = [
    ...SIDES.flatMap(s => row(6, (t, i): Lock => ({ from: [s * 0.006, 0.232, mix(0.082, -0.03, t)], way: [s, -0.05, mix(-0.25, -0.7, t)], long: 0.165 - 0.008 * (i % 2), wide: 0.0135, rise: 0.007, end: 0.006, fall: 0.35, curl: 0.004, flat: 1.6, root: 0.5 }))),
    ...row(7, (t, i): Lock => ({ from: [mix(-0.05, 0.05, t), 0.2, -0.08], way: [mix(-0.3, 0.3, t), -1, -0.1], long: 0.13 - 0.01 * (i % 2), wide: 0.0135, rise: 0.008, end: 0.008, fall: 0.2, curl: 0.004, flat: 1.6 })),
    ...SIDES.map((s): Lock => ({ from: [s * 0.055, 0.165, 0.062], way: [s * 0.5, -1, 0.15], long: 0.1, wide: 0.0062, rise: 0.004, end: 0.016, fall: 0.3, free: 0.4, curl: 0.006, flat: 1.2 })),
  ];
  w.layers.push(groomed(b, { thick: 0.005, brow: 0.182 }, parted, { of: 'fair', tris: 1600 }));
  return {
    body: b, layers: w.layers,
    parts: [...head(b, { from: m.neck[1] - 0.03, age: 1, lines: 1, covered: true, brow: 0.85 }), hands(b, TERRACE.rubber, 0.0062), tapes.part('leather', TERRACE.seam)],
    look: { 1: '#c98d6e', 2: '#e2dfd6', 6: '#6a7f8a' },
  };
}
/** The hood stands open round her head like half a shell; its window has been lifted off and leans back over it. */
function hood(b: Figure, w: Outfit, k: number, base: number): void {
  const m = marks(b), z0 = m.neck[2] + 0.03, up = (v: number) => base + v * k, gap = 58;
  const rings: Ring[] = [[up(-0.004), 0.128, 0.12, 0.125], [up(0.05), 0.163, 0.145, 0.155], [up(0.13), 0.183, 0.16, 0.178], [up(0.21), 0.176, 0.152, 0.178], [up(0.28), 0.138, 0.118, 0.148], [up(0.318), 0.074, 0.065, 0.085], [up(0.33), 0.004, 0.004, 0.004]];
  const shell = around(rings, { z: z0, thick: 0.015, from: gap, till: 360 - gap, square: 2, wave: (a, y) => 0.0045 * noise(a * 0.05, y * 14, 3) });
  w.hard('spine_03', tinted(stuff(shell, TERRACE.suit, { leather: 0.55, cloth: 0.45 }), (x, y, z, o) => {
    const out = shell.side(x, y, z) > 0;
    if (!out) { stain(o, '#8a5f4a', 1); return; }
    stain(o, TERRACE.salt, ease(0.05, 0.5, 0.8 * ease(up(0.17), up(0.31), y) + 0.8 * fbm(x * 9, y * 9, z * 9, 3)) * 0.92);
  }), 1300, 0.0066, true);
  // crusts on the top of it
  const crust = around(rings, { z: z0, thick: 0.02, from: gap + 3, till: 357 - gap, square: 2, relief: (x, y, z) => 0.012 * facets(x * 44, y * 44, z * 44) - 0.03 * ease(0.3, 0.05, 0.75 * ease(up(0.16), up(0.3), y) + 0.7 * fbm(x * 9, y * 9, z * 9, 3)) });
  w.hard('spine_03', stuff(crust, '#f3efe4', { snow: 0.75, salt: 0.25 }), 700, 0.0066);
  // the brass edge, from one side over the top to the other
  const at = (y: number, a: number): P3 => {
    const i = clamp(rings.findIndex(r => r[0] > y), 1, rings.length - 1), [p, q] = [rings[i - 1], rings[i]], t = clamp((y - p[0]) / (q[0] - p[0])), s = mix(p[1], q[1], t), f = mix(p[2], q[2], t), r = 1 / hypot(sin(a * RAD) / s, cos(a * RAD) / f);
    return [sin(a * RAD) * r, y, z0 + cos(a * RAD) * r];
  };
  const left = row(9, t => at(mix(up(0), up(0.298), t), gap)), edge = curve([...left, [0, up(0.322), z0 + 0.052 * k] as P3, ...left.map(([x, y, z]): P3 => [-x, y, z]).reverse()], 2);
  w.hard('spine_03', brass(rope(edge, 0.0105), TERRACE.brass), 620, 0.0046, true);
  // the window: a bowl of old glass in a ring, hinged at the top
  const R = 0.148 * k, bowl = field((x, y, z) => { const r = hypot(x, y), d = hypot(r, z + 0.16 * k) - 0.22 * k; return max(abs(d) - 0.0055, r - R) * 0.9; }, [0, 0, 0, R * 1.3]);
  const glass = tinted(stuff(bowl, '#9fc0b4', { glassy: 0.75, skin: 0.25 }), (x, y, _z, o) => stain(o, TERRACE.salt, ease(0.1, 0.6, hypot(x, y) / R - 0.45 + 0.7 * fbm(x * 14, y * 14, 2, 3)) * 0.9));
  const bars = union(...[0, 60, 120].map(a => turn(move(brass(bowedBar(R * 0.98, 0.0042, 0.22 * k, 0.16 * k), TERRACE.brass), 0, 0, 0), 0, 0, a)));
  const window0 = union(glass, brass(turn(torus(R, 0.0115), 90), TERRACE.brass), bars, brass(move(turn(cyl(0.011, 0.03, 0.003), 0, 0, 90), 0, -R - 0.004, 0), TERRACE.brass), brass(move(box(0.011, 0.02, 0.0065, 0.003), 0, R + 0.012, 0.002), TERRACE.brass));
  // it swings up and back about its hinge
  w.hard('spine_03', move(turn(move(window0, 0, R + 0.004, 0), -62), 0, up(0.326), z0 + 0.05 * k), 1100, 0.0052, true);
}
/** A thin bar that follows the bowl of the window. */
const bowedBar = (long: number, r: number, R: number, back: number): Shape => field((x, y, z) => max(hypot(y, hypot(x, z + back) - R - 0.006) - r, abs(x) - long), [0, 0, 0, long * 1.2]);
/** Two hoses crossed over the breast, the great valve where they meet, and a bottle on the back. */
function hoses(b: Figure, w: Outfit, suit: Shape, tapes: Pieces): void {
  const m = marks(b), thick = 0.0165;
  for (const s of SIDES) {
    const line = sling(suit, [
      { x: s * 0.03, y: m.chest[1] - 0.02, turn: 180 }, { x: s * 0.085, y: m.shoulder[1] - 0.035, z: m.neck[2], turn: 120 }, { x: s * 0.1, y: m.shoulder[1] - 0.045, z: m.neck[2] + 0.01, turn: 62 },
      { x: s * 0.075, y: m.chest[1] + 0.035, turn: 8 }, { x: s * 0.002, y: m.chest[1] - 0.06 }, { x: s * -0.075, y: m.waist[1] - 0.05 }, { x: s * -0.1, y: m.hip[1] + 0.045, side: s * -28 },
    ]);
    const path = lying(line, s > 0 ? thick * 0.8 : thick * 1.15, 34), end = path[path.length - 1], mouth = line.on(line.long, 0);
    w.soft(tinted(stuff(rope(path, thick, { ribs: 62, deep: 0.0024 }), TERRACE.hose, { leather: 0.8, glassy: 0.2 }), (x, y, z, o) => stain(o, TERRACE.salt, 0.5 * ease(0.15, 0.6, fbm(x * 12, y * 12, z * 12, 3)))), 1100, 0.0052, true);
    w.hard('pelvis', union(brass(limb(path[path.length - 3], end, thick * 1.35), TERRACE.brass), brass(pin(union(turn(cyl(0.024, 0.008, 0.003), 90), move(turn(cyl(0.0125, 0.012, 0.003), 90), 0, 0, 0.01)), mouth, { lift: 0.004 }), TERRACE.brass)), 260, 0.0044, true);
  }
  // the great valve
  const wheel = union(brass(turn(torus(0.036, 0.0068), 90), TERRACE.brass), ...[45, 135].map(a => brass(turn(box(0.033, 0.0048, 0.0042, 0.002), 0, 0, a), TERRACE.brass)), brass(move(turn(cyl(0.0105, 0.009, 0.003), 90), 0, 0, 0.002), '#d9b262'));
  const seat = union(brass(turn(cyl(0.041, 0.011, 0.004), 90), '#a37f42'), brass(move(turn(cyl(0.0095, 0.02, 0.002), 90), 0, 0, 0.016), TERRACE.brass), move(wheel, 0, 0, 0.034));
  w.hard('spine_02', pin(seat, meet(suit, [0, m.chest[1] - 0.075, 0.4], [0, 0, -1]), { lift: 0.026 }), 780, 0.0036, true);
  // the bottle, and the tubes that feed the hoses
  const back = meet(suit, [0, m.chest[1] - 0.03, -0.4], [0, 0, 1]), bottle = union(
    tinted(brass(blend(0.012, turn(cyl(0.058, 0.09, 0.03), 0, 0, 90)), TERRACE.brass), (x, y, z, o) => stain(o, TERRACE.salt, ease(0.02, 0.5, fbm(x * 9, y * 9, z * 9, 3) + 0.6 * ease(0.01, 0.05, y)) * 0.85)),
    ...[-0.055, 0.055].map(x => dye(move(turn(torus(0.0595, 0.0055), 0, 0, 90), x, 0, 0), 'leather', TERRACE.rubber)), brass(move(cyl(0.013, 0.018, 0.004), 0.03, 0.066, 0), TERRACE.brass), brass(move(cyl(0.013, 0.018, 0.004), -0.03, 0.066, 0), TERRACE.brass),
  );
  w.hard('spine_03', move(turn(bottle, 0, 180, 0), back.at[0], back.at[1], back.at[2] - 0.05), 640, 0.0055, true);
  // a belt with the stone discs she has earned: one for every hour at the wheel that she gave to somebody else
  const y0 = m.hip[1] + 0.055, belt = cover(b, 0.047, band(y0 - 0.021, y0 + 0.021), { drape: 0.05, loose: (_x, y) => bulge(y, m.waist[1] - 0.06, 0.13, 0.018) });
  w.soft(dye(belt, 'leather', '#3b322c'), 520, 0.0065);
  const disc = stuff(union(cut(turn(cyl(0.0185, 0.0042, 0.002), 90), turn(cyl(0.005, 0.02, 0.001), 90), 0.001)), '#efeadd', { snow: 0.7, plaster: 0.3 }), hung = row(5, (t, i) => pin(move(disc, 0, -0.018 - 0.004 * (i % 2), 0), meet(belt, [mix(0.045, 0.15, t), y0 - 0.018, 0.4], [0, 0, -1]), { lift: 0.006 + 0.004 * (i % 2), roll: 8 * noise(i * 2.3, 1, 1) }));
  w.hard('pelvis', union(...hung), 420, 0.0032);
  void tapes;
}

// ---- the Handfast --------------------------------------------------------------------------------------------------------
// Deaf by nature, and nothing is missing. They speak with their hands, on a wall, in the dark if need be: so every hand is bound in
// colours that can be told apart from far away, and there is a lamp on every finger. The rest of them stays dark and plain.
const WALL = { dark: '#3b3442', deep: '#2c2733', suit: '#5c727a', web: '#cfc8b6', coral: '#dd5a45', yellow: '#e0ad3c', white: '#e8e2d2', teal: '#3f9c98', rubber: '#2b2a2f' };
const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const;
/** An engineer of the Handfast: long arms, a face that says everything, hands that say the rest. */
function climber(): Made {
  const b = new Figure({ base: 'female', tall: 1.75, limbs: 0.92, arms: 1.06, hands: 1.24, legs: 1.03, shoulders: 1.06, hips: 0.93, trunk: 0.94 }, all(
    shaped({ wide: 0.15, long: 0.1, jaw: -0.2, chin: 0, cheeks: 0.7, full: -0.05, nose: -0.1, noseWide: 0.35, eyes: 0.75, lift: 0.7, lips: 0.45, mouth: 0.6, tilt: 0.3 }),
    pressed(0.0765), flat(0.75), mood({ inner: 0.5, outer: 0.7, smile: 1.9 }),
  ), { back: 7 });
  const m = marks(b), w = new Outfit(b), folds = creases(b, 0.55), belt = m.hip[1] + 0.05, wrap0 = m.elbow[0] + 0.085;
  // a light suit that leaves the arms free to move, and a dark vest, so that the hands stand out against it
  const ankle0 = m.ankle[1] + 0.075, hole = neckhole(b, 0.07, 0.088, 0.066);
  const suit = cover(b, 0.0095, both(below(m.shoulder[1] + 0.09), above(ankle0 - 0.02), inside(wrap0 + 0.02), field((x, y) => (y > m.chest[1] ? m.shoulder[0] - 0.03 - abs(x) : -1), EVERYWHERE)), {
    drape: 0.022, folds: creases(b, 0.85), seed: 13,
    loose: (x, y) => (abs(x) > m.shoulder[0] ? 0.003 : bulge(y, m.knee[1] + 0.2, 0.15, 0.009) + bulge(y, m.knee[1] - 0.16, 0.12, 0.007) + bulge(y, ankle0 + 0.03, 0.03, 0.006)),
  });
  w.soft(dye(suit, 'cloth', WALL.suit), 3200, 0.0064);
  const vest = cover(b, 0.0165, both(hole.where, above(belt - 0.045), inside(m.shoulder[0] + 0.004)), { drape: 0.026, folds: folds.slice(5), seed: 2 });
  w.soft(tinted(dye(vest, 'cloth', WALL.dark), (x, y, z, o) => stain(o, WALL.deep, 0.8 * ease(0.05, 0.4, fbm(x * 8, y * 8, z * 8, 2)))), 2300, 0.0062);
  w.soft(dye(cover(b, 0.0215, both(field(x => abs(abs(x) - m.shoulder[0] - 0.002) - 0.0055, EVERYWHERE), above(m.shoulder[1] - 0.13)), { drape: 0.026 }), 'leather', WALL.rubber), 380, 0.005);
  w.soft(dye(rope(hole.edge(cover(b, 0.0165, null, { drape: 0.026 }), -0.001), 0.0066), 'leather', WALL.rubber), 420, 0.0044, true);
  // rubber where a climber leans on things: knees, elbows, seat
  const oval = (cx: number, cy: number, rx: number, ry: number) => field((x, y) => (hypot((abs(x) - cx) / rx, (y - cy) / ry) - 1) * min(rx, ry), EVERYWHERE);
  w.soft(dye(cover(b, 0.0245, both(oval(m.knee[0], m.knee[1], 0.052, 0.082), front(m.knee[2] + 0.002)), { drape: 0.016, relief: (x, y) => 0.0035 * pillow((y + 0.4 * abs(abs(x) - m.knee[0])) / 0.021) }), 'leather', WALL.rubber), 640, 0.0052);
  w.soft(dye(cover(b, 0.0195, both(field((x, y) => (hypot((abs(x) - m.elbow[0]) / 0.06, (y - m.shoulder[1]) / 0.05) - 1) * 0.05, EVERYWHERE), half([0, 0, 1], m.elbow[2] - 0.008)), { drape: 0.014 }), 'leather', WALL.rubber), 340, 0.0052);
  const webbing = harness(b, w, suit, vest, belt);
  const colours = bindings(b, w, wrap0);
  // shoes like a second skin, with a split for the great toe
  const sole = cover(b, 0.0125, both(below(0.026), above(-0.002)), { drape: 0.016 }), shoe = cover(b, 0.0095, both(below(ankle0), above(0.01)), { drape: 0.012, folds: [{ at: [m.ankle[0], m.ankle[1] + 0.02, m.ankle[2]], reach: 0.06, deep: 0.005, along: 'y', fine: 40 }] });
  w.soft(dye(shoe, 'leather', WALL.deep), 1000, 0.0055);
  w.soft(dye(sole, 'leather', WALL.coral), 520, 0.005);
  w.soft(dye(cover(b, 0.0155, band(ankle0 - 0.016, ankle0 + 0.002), { drape: 0.016 }), 'cloth', WALL.yellow), 260, 0.0052);
  // hair: tight rows over the head, gathered into one rope and bound in the same colours
  const h = skull(b), rows0 = [
    ...row(9, (t): Lock => ({ from: [mix(-0.06, 0.06, t), 0.178 - 0.022 * (2 * t - 1) ** 2, mix(0.074, 0.078, 1 - (2 * t - 1) ** 2)], way: [mix(-0.3, 0.3, t), 0.8, -1], long: 0.245 - 0.055 * (2 * t - 1) ** 2, wide: 0.0098, rise: 0.0045, end: 0.008, fall: 0.06, flat: 1.15, point: 0.25, root: 0.4 })),
    ...SIDES.flatMap(s => row(2, (t): Lock => ({ from: [s * 0.076, mix(0.158, 0.138, t), mix(0.05, 0.036, t)], way: [0, 0.42, -1], long: 0.115, wide: 0.0094, rise: 0.004, end: 0.009, fall: 0, flat: 1.15, point: 0.25, root: 0.4 }))),
  ];
  w.layers.push(groomed(b, { thick: 0.0035, brow: 0.178, temple: 0.13 }, rows0, { tris: 2100, melt: 0.0015 }));
  const tail = curve([[0, 0.165, -0.107], [0, 0.17, -0.142], [0.004, 0.1, -0.178], [0.01, -0.02, -0.178], [0.014, -0.14, -0.156], [0.012, -0.2, -0.146]].map(p => h.out(p as P3)), 5), along0 = along(tail), len = 0.4 * h.k;
  const gathered = field((x, y, z) => { const p = along0(x, y, z), t = clamp(p.s / len), r = h.k * mix(0.024, 0.014, t) * (t > 0.93 ? 1 - (t - 0.93) * 6 : 1); return p.d > 0.06 ? p.d - 0.03 : (p.d - r - 0.0045 * h.k * abs(sin(p.s * 92 + atan2(p.v, p.u)))) * 0.7; }, ballOf(tail, 0.05));
  w.hard('Head', stuff(gathered, '#d6d6d6', HAIR.dark, { slot: 2 }), 620, 0.0046, true);
  const tie = (t: number, wide: number, color: string) => { const a = tail[Math.round(t * (tail.length - 1))], c = tail[min(tail.length - 1, Math.round(t * (tail.length - 1)) + 1)], way = unit(minus(c, a)); return dye(limb(plus(a, way, -wide), plus(a, way, wide), h.k * mix(0.0295, 0.0195, t)), 'cloth', color); };
  w.hard('Head', union(tie(0.09, 0.008, WALL.coral), tie(0.16, 0.006, WALL.yellow), tie(0.4, 0.007, WALL.teal), tie(0.62, 0.007, WALL.white), tie(0.8, 0.006, WALL.yellow), tie(0.86, 0.006, WALL.coral)), 420, 0.0044, true);
  return {
    body: b, layers: w.layers,
    parts: [...head(b, { from: m.neck[1] - 0.02, age: 0.1, covered: true, brow: 0.95 }), bare(b, 500, (x, y) => abs(x) > m.shoulder[0] - 0.05 && abs(x) < wrap0 + 0.02 && y > m.chest[1] + 0.02), ...colours, webbing],
    look: { 1: '#a9683f', 2: '#241a17', 6: '#6f8a4a' },
  };
}
/** Hands and forearms bound in strips of cloth: a colour for every finger, and a lamp on each of them. */
function bindings(b: Figure, w: Outfit, from: number): Part[] {
  const m = marks(b), colour = { thumb: WALL.white, index: WALL.coral, middle: WALL.yellow, ring: WALL.teal, pinky: WALL.coral };
  const turnsOf = (x: number, y: number, z: number): number => (abs(x) - from) / 0.0235 + atan2(y - m.wrist[1], z - m.wrist[2]) / (PI * 2) * Math.sign(x);
  // the forearm: strips wound round it, each lying a little over the last
  const arm = cover(b, 0.0085, both(sleeve(from, m.wrist[0] + 0.012)), { drape: 0.012, relief: (x, y, z) => { const c = turnsOf(x, y, z); return 0.0042 * (1 - (c - floor(c))); } });
  const strips = [WALL.coral, WALL.coral, WALL.white, WALL.coral, WALL.yellow, WALL.coral, WALL.coral, WALL.teal];
  w.soft(tinted(dye(arm, 'cloth', '#ffffff'), (x, y, z, o) => { stain(o, strips[((floor(turnsOf(x, y, z)) % 8) + 8) % 8], 1); }), 1900, 0.005);
  // the hand itself: finger by finger
  const joints = FINGERS.map(f => ({ f, a: b.joint(`${f}_01_l`), c: b.joint(`${f}_03_l`) })), tips = joints.map(({ a, c }): P3 => plus(c, unit(minus(c, a)), 0.03));
  const skin = keep(b.skin, i => shareOf(b.skin, i, HAND) > 0.4 || abs(b.skin.pos[i * 3]) > m.wrist[0] - 0.01), glove = puff(skin, 0.0036), shade = (p: V3): V3 => {
    const q: P3 = [abs(p[0]), p[1], p[2]];
    let best = 9, on = 0, far = 0;
    joints.forEach(({ a }, i) => { const e = minus(tips[i], a), l2 = dot(e, e), h = dot(minus(q, a), e) / l2, d = hypot(...minus(q, plus(a, e, clamp(h)))); if (d < best) { best = d; on = i; far = h; } });
    const palm = far < 0.02, base = rgb(palm ? (q[0] < m.wrist[0] + 0.028 ? WALL.teal : q[0] < m.wrist[0] + 0.05 ? WALL.white : WALL.coral) : colour[joints[on].f]), edge = palm ? 1 : 0.8 + 0.2 * abs(sin(far * 13));
    return [base[0] * edge, base[1] * edge, base[2] * edge];
  };
  // the lamps
  for (const s of SIDES) for (const f of FINGERS) {
    const side = s > 0 ? 'l' : 'r', a = b.joint(`${f}_02_${side}`), c = b.joint(`${f}_03_${side}`), mid: P3 = plus(a, minus(c, a), f === 'thumb' ? 0.95 : 1.05), up: P3 = f === 'thumb' ? [0, 0.5, 0.85] : [0, 1, 0], at = touch(b, mid, up, 0.006);
    const lamp = union(dye(box(0.0082, 0.0105, 0.0032, 0.002), 'leather', WALL.rubber), lit(move(blend(0.002, box(0.0056, 0.0078, 0.0026, 0.002)), 0, 0, 0.0036), f === 'thumb' ? '#fff1c4' : '#d6fff0', 0.95));
    w.hard(`${f}_03_${side}`, pin(lamp, at, { up: [s, 0, 0], lift: 0.0052 }), 44, 0.0026, true);
  }
  return [{ skin: glove, surface: 'cloth', color: '#ffffff', tint: shade }];
}
/** A light harness of webbing, the coil on the back, and the row of lamps on the breast with which they call across a valley. */
function harness(b: Figure, w: Outfit, suit: Shape, vest: Shape, belt: number): Part {
  const m = marks(b), web = new Pieces(b), under = union(suit, vest), at = (a: number, y: number): Spot => { const c = a * RAD; return meet(under, [sin(c) * 0.4, y, cos(c) * 0.4], [-sin(c), 0, -cos(c)]); };
  web.strap((s, v) => at((s / 0.92) * 360 + 180, belt + v), 0.921, 0.026, 0.0045, 30);
  for (const s of SIDES) {
    // over the shoulders to a point between the blades
    const over = sling(vest, [{ x: s * 0.05, y: belt }, { x: s * 0.055, y: m.chest[1] - 0.03 }, { x: s * 0.072, y: m.shoulder[1] - 0.03, turn: 14 }, { x: s * 0.082, y: m.shoulder[1] - 0.04, z: m.neck[2] + 0.01, turn: 88 }, { x: s * 0.06, y: m.shoulder[1] - 0.05, turn: 168 }, { x: 0, y: m.chest[1] - 0.02, turn: 180 }, { x: s * -0.04, y: belt, turn: 180 }]);
    web.strap(over.on, over.long, 0.023, 0.004, 30);
    // round the thighs, higher outside than inside
    const thigh = (far: number, v: number): Spot => { const a = (far / 0.62) * PI * 2, y = m.hip[1] - 0.14 + 0.052 * sin(a) + v; return meet(suit, [s * (m.thigh[0] + sin(a) * 0.3), y, m.thigh[2] + 0.02 + cos(a) * 0.3], [-s * sin(a), 0, -cos(a)]); };
    web.strap((far, v) => { const q = thigh(far, v); return s * q.at[0] < 0.004 ? { at: [s * 0.004, q.at[1], q.at[2]], out: q.out } : q; }, 0.62, 0.023, 0.004, 26);
  }
  w.soft(dye(cover(b, 0.0275, both(band(m.chest[1] + 0.022, m.chest[1] + 0.043), front(0), inside(0.078)), { drape: 0.026, round: 0.003 }), 'cloth', WALL.coral), 220, 0.005);
  // eyes of light metal, to hang things on: long ones, flat ones, all of them easy to know by touch
  const eye = (r: number, long: number): Shape => metal(field((x, y, z) => hypot(hypot(x, max(0, abs(y) - long)) - r, z) - 0.0042, [0, 0, 0, r + long + 0.01]), '#b9c0c0');
  w.hard('pelvis', union(pin(eye(0.017, 0.011), at(0, belt - 0.014), { lift: 0.011 }), pin(eye(0.0125, 0.012), at(48, belt - 0.034), { lift: 0.01, roll: 12 }), pin(eye(0.0125, 0.012), at(62, belt - 0.034), { lift: 0.01, roll: -8 }), pin(eye(0.0145, 0.004), at(-52, belt - 0.028), { lift: 0.01 }), pin(eye(0.0145, 0.004), at(-66, belt - 0.028), { lift: 0.01 })), 620, 0.003, true);
  // a call for far away: seven lamps in a bow
  const bow = row(7, (t, i) => { const x = mix(-0.048, 0.048, t), y = m.chest[1] + 0.105 - 14 * x * x, q = meet(vest, [x, y, 0.4], [0, 0, -1]); return union(pin(dye(turn(cyl(0.0088, 0.0035, 0.0015), 90), 'leather', WALL.rubber), q, { lift: 0.002 }), pin(lit(turn(cyl(0.0062, 0.003, 0.0015), 90), i % 3 === 0 ? '#ffd9a0' : '#d6fff0', i % 3 === 0 ? 0.8 : 0.5), q, { lift: 0.0055 })); });
  w.hard('spine_03', union(...bow), 460, 0.0026);
  // the line, coiled, bound at the top and slung across the back
  const round = (a: number, i: number): P3 => { const r = 0.105 * sin(a), up = 0.165 * cos(a), x = 0.015 + r * cos(0.42) - up * sin(0.42) * 0.55, y = m.chest[1] - 0.05 + up, q = meet(vest, [x + 0.012 * (i - 1), y + 0.01 * (i - 1), -0.4], [0, 0, 1]); return plus(q.at, q.out, 0.015 + 0.011 * (i % 2) + 0.005 * sin(a * 3 + i)); };
  const coils = [0, 1, 2].map(i => dye(rope(row(25, t => round(t * PI * 2, i)), 0.0092, { twist: 26 }), 'cloth', i < 2 ? WALL.yellow : '#c78f2c')), head0 = round(0.08, 1);
  w.hard('spine_03', union(...coils), 1500, 0.0046, true);
  w.hard('spine_03', dye(limb(plus(head0, [-0.022, 0.004, 0]), plus(head0, [0.022, -0.004, 0]), 0.0235), 'cloth', WALL.coral), 110, 0.005, true);
  return web.part('cloth', WALL.web);
}

// ---- the Stormherds ------------------------------------------------------------------------------------------------------
// They walk under animals that graze on lightning. Everything on them leads it past the body and into the ground: glass on the
// shoulders to keep it off, a tree of copper sewn on the cloak to carry it down, chains that touch the floor.
const HERD = { felt: '#98804f', worn: '#79603c', dark: '#43372b', under: '#3b3a3d', glass: '#7db4ab', copper: '#c4703a', lens: '#4d3a68', wood: '#3a2b24' };
const copper = (s: Shape, color = HERD.copper): Shape => stuff(s, color, { bronze: 0.85, glassy: 0.15 });
const oldGlass = (s: Shape): Shape => stuff(s, HERD.glass, { glassy: 0.85, skin: 0.15 }, { vary: 0.04 });
/** A stack of glass discs on a copper pin, upright, its foot at the origin. */
function discs(n: number, r: number, high: number): Shape {
  const one = (i: number) => { const y = high * (i + 0.6); return oldGlass(union(move(cyl(r, high * 0.2, high * 0.17), 0, y, 0), move(cyl(r * 0.58, high * 0.52, 0.002), 0, y, 0))); };
  return union(...Array.from({ length: n }, (_, i) => one(i)), copper(move(cyl(r * 0.72, high * 0.3, 0.003), 0, high * (n + 0.3), 0)), copper(move(sphere(r * 0.42), 0, high * (n + 0.62), 0)), copper(cyl(r * 1.02, 0.008, 0.003)));
}
/** A rider who has come down from the herd. */
function rider(): Made {
  const b = new Figure({ base: 'female', tall: 1.76, trunk: 1.02 }, all(
    shaped({ wide: 0.5, jaw: 0.3, long: 0.05, cheeks: 1, full: -0.2, nose: 0.15, noseWide: 0.45, bridge: -0.3, lips: 0.1, mouth: 0.35, eyes: -0.25, tilt: 0.5, lift: -0.1, brow: 0.3, chin: 0.2 }),
    aged(0.5), flat(0.8), mood({ inner: 0.15, outer: -0.15, smile: 1.1 }),
  ), { back: 6 });
  const m = marks(b), w = new Outfit(b), folds = creases(b, 1), belt = m.hip[1] + 0.13, metalwork = new Pieces(b);
  // what she wears under it: rubbered cloth, dark and close, with a wide sash
  const boot = m.knee[1] - 0.06, cuffAt = m.wrist[0] - 0.03, suit = cover(b, 0.014, both(half([0, 1, 0.35], m.neck[1] + 0.35 * m.neck[2]), above(boot - 0.03), inside(cuffAt)), { drape: 0.026, folds, seed: 21, loose: (x, y) => (abs(x) > m.shoulder[0] ? 0.004 : bulge(y, m.knee[1] + 0.15, 0.13, 0.013) + bulge(y, boot + 0.035, 0.04, 0.01)) });
  w.soft(tinted(stuff(suit, HERD.under, { leather: 0.55, cloth: 0.45 }), (x, y, z, o) => stain(o, HERD.dark, 0.75 * ease(-0.1, 0.4, fbm(x * 6, y * 6, z * 6, 2)))), 2700, 0.0068);
  w.soft(tinted(dye(cover(b, 0.026, band(belt - 0.05, belt + 0.045), { drape: 0.03, relief: (x, y) => 0.005 * pillow((y - belt + 0.25 * x) / 0.024) }), 'cloth', '#7d4a34'), (_x, y, _z, o) => { if (abs(y - belt) > 0.037) stain(o, HERD.dark, 0.6); }), 900, 0.006);
  // boots on thick glass soles
  boots(b, w, { top: boot, color: '#4d3d30', sole: '#26282a', thick: 0.016, cuff: '#5d4a38', cuffHigh: 0.055 });
  w.soft(oldGlass(cover(b, 0.0275, both(below(0.0285), above(0.004)), { drape: 0.03, relief: (_x, _y, z) => -0.004 * ease(0.75, 1, abs(sin(z * 130))) })), 560, 0.0056);
  for (const y of [boot - 0.1, boot - 0.19]) w.soft(dye(cover(b, 0.0225, band(y - 0.01, y + 0.01), { drape: 0.022 }), 'leather', HERD.dark), 220, 0.0056);
  const cloak = mantle(b, w, metalwork);
  conductors(b, w, cloak, metalwork);
  staff(b, w);
  // a glove on the hand that holds the staff, the other one tucked behind the sash
  w.soft(dye(cover(b, 0.021, both(sleeve(cuffAt - 0.075, cuffAt + 0.006), flank(-1)), { drape: 0.02, loose: x => 0.009 * ease(cuffAt, cuffAt - 0.07, abs(x)) }), 'leather', '#5d4a38'), 380, 0.0056);
  w.soft(dye(cover(b, 0.0195, both(sleeve(cuffAt - 0.02, cuffAt + 0.004), flank(1)), { drape: 0.02 }), 'leather', HERD.dark), 140, 0.0056);
  const pair0 = keep(b.skin, i => b.skin.pos[i * 3] < 0 && (shareOf(b.skin, i, HAND) > 0.45 || b.skin.pos[i * 3] < -m.wrist[0] + 0.055)), free = keep(b.skin, i => b.skin.pos[i * 3] > 0 && (shareOf(b.skin, i, HAND) > 0.45 || b.skin.pos[i * 3] > m.wrist[0] - 0.055));
  // the whistle with three notes, on a cord
  const cord = sling(suit, [{ x: -0.052, y: m.neck[1] - 0.03, turn: 30 }, { x: -0.03, y: m.chest[1] + 0.07 }, { x: 0.004, y: m.chest[1] + 0.005 }, { x: 0.036, y: m.chest[1] + 0.07 }, { x: 0.054, y: m.neck[1] - 0.03, turn: 30 }]);
  w.soft(dye(rope(lying(cord, 0.006, 24), 0.0045), 'leather', HERD.dark), 280, 0.0042, true);
  w.hard('spine_03', pin(union(copper(cyl(0.0085, 0.024, 0.003)), oldGlass(move(cyl(0.0098, 0.006, 0.002), 0, 0.012, 0)), copper(move(cyl(0.0062, 0.012, 0.002), 0.011, -0.008, 0))), meet(suit, [0.004, m.chest[1] - 0.022, 0.4], [0, 0, -1]), { lift: 0.011, roll: 6 }), 240, 0.0032, true);
  goggles(b, w);
  return {
    body: b, layers: w.layers,
    parts: [
      ...head(b, { from: m.neck[1] - 0.02, age: 0.95, lines: 0.7, covered: true, brow: 0.95 }), { skin: puff(lighter(pair0, 950), 0.0055), surface: 'leather', color: '#6b5540' },
      { skin: lighter(free, 950), surface: 'skin', color: '#ffffff', slot: 1 }, metalwork.part('bronze', HERD.copper),
    ],
    look: { 1: '#b0714b', 2: '#4a4340', 6: '#4a3220' },
  };
}
/** The cloak: a finger thick, closed over the left arm and the back, open where the staff is. Returns the surface of it. */
function mantle(b: Figure, w: Outfit, trim: Pieces): Around {
  const m = marks(b), y0 = m.shoulder[1], mid = -0.035, from = 47, till = 199, hem = 0.105, sway = cloaked(b);
  const rings: Ring[] = [[y0 + 0.062, 0.088, 0.078, 0.086], [y0 + 0.034, 0.15, 0.108, 0.13], [y0 - 0.004, 0.222, 0.135, 0.176], [y0 - 0.09, 0.282, 0.17, 0.222], [y0 - 0.24, 0.335, 0.215, 0.272], [y0 - 0.5, 0.375, 0.25, 0.3], [y0 - 0.85, 0.402, 0.276, 0.312], [hem, 0.425, 0.295, 0.318]];
  const folds = flutes(8, 0.034, y0 - 0.08, 0.5, 12), low = (a: number) => hem + 0.012 * noise(a * 0.13, 2, 2) + 0.05 * ease(from + 22, from, a), cloak = b.hang(around(rings, { z: mid, from, till, thick: 0.021, low, wave: folds, square: 2.1 }), sway);
  w.soft(tinted(dye(cloak, 'cloth', HERD.felt), (x, y, z, o) => {
    if (cloak.side(x, y, z) < 0) { stain(o, HERD.dark, 1); return; }
    stain(o, HERD.worn, 0.9 * ease(-0.05, 0.45, fbm(x * 5, y * 5, z * 5, 3)));
    // the hem has been dragged over rock for years
    stain(o, HERD.dark, 0.85 * ease(hem + 0.2, hem, y + 0.07 * noise(x * 14, 3, z * 14)));
  }), 3800, 0.0085, true);
  // a cape over both shoulders, and a deep soft collar
  const cape = cover(b, 0.037, both(half([0, 1, 0.42], m.neck[1] + 0.004 + 0.42 * m.neck[2]), above(y0 - 0.032), inside(m.shoulder[0] + 0.135), field(x => x - 0.05, EVERYWHERE)), { drape: 0.04, round: 0.009, relief: (x, y, z) => 0.004 * noise(x * 16, y * 16, z * 16) });
  w.soft(tinted(dye(cape, 'cloth', HERD.felt), (x, y, z, o) => stain(o, HERD.worn, 0.8 * ease(-0.05, 0.45, fbm(x * 6, y * 6, z * 6 + 5, 3)))), 900, 0.0072);
  const roll = around([[m.neck[1] + 0.055, 0.09, 0.094, 0.088], [m.neck[1] + 0.012, 0.105, 0.108, 0.1], [m.neck[1] - 0.038, 0.128, 0.126, 0.118]], { z: m.neck[2] + 0.016, thick: 0.026, from: -26, till: 322, lap: 0.03, wave: (a, y) => 0.008 * noise(a * 0.045, y * 22, 6), high: a => m.neck[1] + 0.045 - 0.016 * cos(a * RAD) });
  w.hard('spine_03', tinted(dye(roll, 'cloth', '#7d4a34'), (x, y, z, o) => stain(o, HERD.dark, 0.6 * ease(-0.05, 0.45, fbm(x * 9, y * 9, z * 9, 2)))), 760, 0.0062, true);
  // the edges are bound with wire
  const spot = (a: number, y: number): Spot => meet(cloak, [sin(a * RAD) * 0.55, y, mid + cos(a * RAD) * 0.55], [-sin(a * RAD), 0, -cos(a * RAD)]);
  stitched(trim, (s, off) => spot(from + 3.4 + off * 170, y0 - 0.2 - s), y0 - 0.2 - low(from) - 0.04, { every: 0.03, size: 0.024, thick: 0.005, slant: 0.7, lift: 0.0035 });
  stitched(trim, (s, off) => { const a = from + 6 + s / (0.36 * RAD); return spot(a, low(a) + 0.03 + off); }, (till - from - 14) * RAD * 0.36, { every: 0.034, size: 0.026, thick: 0.005, slant: 0.7, lift: 0.0035 });
  return cloak;
}
/** Glass on the shoulders, a tree of copper down the cloak, and chains from every branch to the ground. */
function conductors(b: Figure, w: Outfit, cloak: Around, strips: Pieces): void {
  const m = marks(b), y0 = m.shoulder[1], mid = -0.035, sway = cloaked(b);
  for (const [s, n] of [[1, 3], [-1, 2]] as const) {
    const q = touch(b, [s * (m.shoulder[0] - 0.026), y0 - 0.02, m.shoulder[2] + 0.006], [s * 0.2, 1, 0]);
    w.hard(s > 0 ? 'clavicle_l' : 'clavicle_r', move(turn(discs(n, 0.031, 0.026), 0, 0, s * -14), ...plus(q.at, q.out, 0.031)), 340, 0.0044, true);
  }
  const spot = (a: number, y: number): Spot => meet(cloak, [sin(a * RAD) * 0.55, y, mid + cos(a * RAD) * 0.55], [-sin(a * RAD), 0, -cos(a * RAD)]);
  /** One strip of copper between two places on the cloak, kinked as lightning is. */
  const branch = (a0: number, h0: number, a1: number, h1: number, wide: number, seed: number): void => {
    const n = 6, pts = row(n + 1, (t, i): [number, number] => [mix(a0, a1, t) + (i % n ? 5 * noise(seed, i * 1.7, 2) : 0), mix(h0, h1, t) + (i % n ? 0.02 * noise(seed + 4, i * 1.3, 5) : 0)]);
    for (let i = 0; i < n; i++) { const [p, q] = [pts[i], pts[i + 1]], r = 0.33, long = hypot((q[0] - p[0]) * RAD * r, q[1] - p[1]) + wide * 0.45, dx = ((q[0] - p[0]) * RAD * r) / long, dy = (q[1] - p[1]) / long; strips.strap((s, off) => spot(p[0] + ((s * dx - off * dy) / r) / RAD, p[1] + s * dy + off * dx), long, wide, 0.0065, 6); }
  };
  const ends: [number, number][] = [[63, 0.44], [84, 0.36], [112, 0.4], [140, 0.36], [168, 0.44]];
  branch(100, y0 - 0.06, 97, 1.02, 0.026, 1);
  branch(97, 1.03, 76, 0.7, 0.021, 2); branch(97, 1.03, 128, 0.72, 0.021, 3);
  branch(76, 0.71, ...ends[0], 0.016, 4); branch(76, 0.71, ...ends[1], 0.016, 5); branch(128, 0.73, ...ends[2], 0.016, 6); branch(128, 0.73, ...ends[3], 0.016, 7); branch(128, 0.73, ...ends[4], 0.016, 8);
  // when she stands, her hips are five centimetres lower than here, so this is where the floor is
  const floor0 = 0.052, hung: Shape[] = [], studs: Shape[] = [];
  for (const [a, y] of ends) {
    const q = spot(a, y), way: P3 = [sin(a * RAD), 0, cos(a * RAD)], top0 = plus(q.at, q.out, 0.011), low = plus(plus(spot(a, 0.16).at, way, 0.017), [0, floor0 + 0.05 - 0.16, 0]);
    hung.push(copper(rope(curve([top0, [mix(top0[0], low[0], 0.5), (top0[1] + low[1]) / 2, mix(top0[2], low[2], 0.5)], low], 4), 0.0078, { links: 0.023 })), copper(limb([low[0], low[1], low[2]], [low[0], floor0, low[2]], 0.0135, 0.0035), '#a85f32'));
    studs.push(pin(copper(blend(0.003, turn(cyl(0.0175, 0.005, 0.002), 90), move(sphere(0.0095), 0, 0, 0.004))), q, { lift: 0.007 }));
  }
  w.soft(b.hang(union(...hung), sway), 1700, 0.0048, true);
  w.soft(b.hang(union(...studs), sway), 300, 0.0042, true);
}
/** The forked staff. It stands on the ground beside her and leans on her shoulder; where it passes her hip her fist closes round it. */
function staff(b: Figure, w: Outfit): void {
  const h = b.build.tall / 1.76, fist: P3 = [-0.212 * h, 0.9 * h, 0.012 * h], foot: P3 = [-0.262, 0.05, 0.075], way = unit(minus(fist, foot)), at = (s: number, x = 0, z = 0): P3 => plus(plus(foot, way, s), [x, 0, z]);
  const shaft = tinted(stuff(limb(at(0.02), at(1.62), 0.0155, 0.0135), HERD.wood, { leather: 0.6, glassy: 0.4 }), (_x, y, _z, o) => stain(o, '#5a4030', 0.7 * abs(noise(y * 30, 2, 2))));
  const prong = (s: 1 | -1, tall: number, out: number): Shape => copper(rope(curve([at(1.6), at(1.66, s * 0.03), at(1.75, s * out), at(1.86, s * out * 1.02), at(tall, s * out * 0.62)], 4), 0.0112));
  const tip = (s: 1 | -1, tall: number, out: number): Shape => lit(move(ellipsoid(0.0105, 0.019, 0.0105), ...at(tall + 0.012, s * out * 0.6)), '#cfc4ff', 0.85);
  const rings = union(...[0.16, 0.3, 0.68, 0.74, 1.14, 1.2].map(s => copper(limb(at(s - 0.006), at(s + 0.006), 0.0185))));
  const grip = dye(limb(at(0.79), at(0.98), 0.019), 'leather', '#6b5540'), glass = union(...[0, 1, 2].map(i => oldGlass(union(limb(at(1.46 + i * 0.036), at(1.468 + i * 0.036), 0.034 - i * 0.005), limb(at(1.45 + i * 0.036), at(1.485 + i * 0.036), 0.021)))));
  const spike = copper(limb(at(0.03), at(-0.002), 0.0145, 0.004));
  w.hard('pelvis', union(shaft, prong(1, 1.98, 0.066), prong(-1, 1.93, 0.07), tip(1, 1.98, 0.066), tip(-1, 1.93, 0.07), rings, grip, glass, spike), 1500, 0.0046, true);
}
/** Goggles pushed up on the forehead, and hair that has been in the wind since she was born. */
function goggles(b: Figure, w: Outfit): void {
  const h = skull(b), k = h.k, blown: Lock[] = [
    ...row(9, (t, i): Lock => ({ from: [mix(-0.06, 0.055, t), 0.19, 0.074], way: [mix(-0.1, 0.8, t), 0.5, -0.9], long: 0.17 + 0.02 * (i % 3), wide: 0.012, rise: 0.011, end: 0.02 + 0.006 * (i % 2), fall: 0.16, curl: 0.005, flat: 1.35, root: 0.5 })),
    ...row(9, (t, i): Lock => ({ from: [mix(-0.078, 0.078, t), 0.19, -0.03], way: [mix(-0.4, 0.8, t), -0.35, -0.8], long: 0.19 + 0.02 * (i % 3), wide: 0.0125, rise: 0.013, end: 0.022, fall: 0.35, free: 0.7, curl: 0.006, flat: 1.35 })),
    ...SIDES.flatMap(s => row(4, (t, i): Lock => ({ from: [s * 0.074, 0.158, mix(0.058, -0.03, t)], way: [s * 0.15 + 0.15, -0.9, -0.55], long: 0.15 + 0.02 * (i % 2), wide: 0.0115, rise: 0.01, end: 0.016, fall: 0.3, free: 0.6, curl: 0.005, flat: 1.35 }))),
  ];
  w.layers.push(groomed(b, { thick: 0.007, brow: 0.172 }, blown, { tris: 2100 }));
  const ring = union(copper(turn(cyl(0.0305, 0.0125, 0.003), 90)), dye(move(turn(torus(0.0302, 0.0042), 90), 0, 0, -0.0125), 'leather', HERD.dark), stuff(move(turn(cyl(0.0245, 0.0045, 0.002), 90), 0, 0, 0.0112), HERD.lens, { glassy: 0.8, skin: 0.2 }), copper(move(turn(torus(0.0262, 0.0032), 90), 0, 0, 0.0128), '#d9814a'));
  const parts = SIDES.map(s => { const out = h.way([s * 0.3, 0.34, 0.95]); return pin(ring, { at: h.out([s * 0.037, 0.18, 0.108]), out }); });
  const nose = copper(limb(h.out([-0.01, 0.181, 0.121]), h.out([0.01, 0.181, 0.121]), 0.0052 * k));
  w.hard('Head', union(...parts, nose), 760, 0.0032, true);
  // the strap goes round behind
  const band0 = (deg: number): P3 => { const a = deg * RAD; return h.out([sin(a) * 0.0935, 0.166 - 0.022 * (1 - cos(a)) * 0.5, cos(a) * (cos(a) > 0 ? 0.108 : 0.128)]); }, strap = row(27, t => band0(mix(34, 326, t)));
  w.hard('Head', dye(field((x, y, z) => { let d = 9; for (let i = 1; i < strap.length; i++) { const q = limb(strap[i - 1], strap[i], 0.001); d = min(d, q.d(x, y * 1, z)); } return d - 0.009; }, ballOf(strap, 0.02)), 'leather', HERD.dark), 420, 0.005, true);
}

// ---- the Unbound ---------------------------------------------------------------------------------------------------------
// People who cut off the collar. Nothing they wear was made for them: shirts from one world, a vest from another, cable for a belt.
// What they share is the pale band round the neck, the gold of insulation foil, and a string of little lamps, no two alike.
const LOOSE = { brick: '#8d5546', teal: '#33585a', plum: '#5d4760', olive: '#6e6a50', grey: '#75736d', rust: '#9a5a34', cream: '#c9bb9c', black: '#2f3033', bone: '#8b8d8f' };
const BULBS = ['#ffd58a', '#ff7a5c', '#8fe3c2', '#ffe9c9', '#8fb8ff', '#ffb347'];
/** The mark that a collar leaves: a band without colour, two edges where it rubbed, and the places where it listened to the pulse. */
function scar(b: Figure, y0: number, pale: string, sore: string): Part[] {
  const m = marks(b), mid = m.neck[2] + (b.build.base === 'male' ? 0.024 : 0.016), white = new Pieces(b), red = new Pieces(b);
  const at = (a: number, v: number): Spot => meet(b.shape, [sin(a) * 0.2, y0 + v - 0.01 * cos(a), mid + 0.2 * cos(a)], [-sin(a), 0, -cos(a)]);
  const high = 0.0165;
  white.strip((u, v) => { const a = u * PI * 2; return at(a, (v - 0.5) * 2 * (high + 0.0022 * noise(u * 26, v > 0.5 ? 3 : 7, 1))); }, 44, 4, 0.0014);
  for (const s of SIDES) red.strip((u, v) => { const a = u * PI * 2; return at(a, s * (high + 0.0022 * noise(u * 26, s > 0 ? 3 : 7, 1)) + (v - 0.5) * 0.0036); }, 44, 1, 0.0019);
  for (let i = 0; i < 7; i++) { const q = at((i / 7) * PI * 2 + 0.4, 0); dab(red, b, q, 0.0034); }
  return [white.part('skin', pale), red.part('skin', sore)];
}
/** Little lamps on a wire: a string of bulbs, each from somewhere else. */
function bulbs(b: Figure, w: Outfit, on: string | null, line: { on: Along; long: number }, n: number, lift: number, seed = 0): void {
  const list = row(n, (_t, i) => { const q = line.on(line.long * ((i + 0.5) / n), 0), c = BULBS[(i * 5 + seed) % BULBS.length]; return pin(union(dye(turn(cyl(0.0064, 0.004, 0.0015), 90), 'leather', LOOSE.black), lit(move(blend(0.002, sphere(0.0062), turn(cyl(0.0052, 0.003, 0.001), 90)), 0, 0, 0.0065), c, 0.62 + 0.2 * ((i * 7) % 3 === 0 ? 1 : 0))), q, { lift: lift + 0.002 * (i % 2) }); });
  if (on) w.hard(on, union(...list), 46 * n, 0.0026, true); else w.soft(union(...list), 46 * n, 0.0026, true);
}
/** Half a collar, cut through with a torch. Its light is out. */
function halfCollar(): Shape {
  const R = 0.06, body = field((x, y, z) => { const r = hypot(x, y) - R, a = max(abs(r) - 0.0085, abs(z) - 0.0175) + 0.002; return max(max(a, 0) + min(a, 0) - 0.002, -y - 0.012 + 0.008 * noise(x * 60, z * 60, 1)); }, [0, 0, 0, R + 0.03]);
  return union(
    tinted(stuff(body, LOOSE.bone, { skin: 0.55, glassy: 0.45 }), (_x, y, _z, o) => stain(o, '#2c2623', ease(0.014, -0.012, y))),
    metal(union(...[40, 90, 140].map(a => move(turn(box(0.0035, 0.0045, 0.0182, 0.001), 0, 0, a), cos(a * RAD) * R, sin(a * RAD) * R, 0))), '#5e6468'), stuff(move(sphere(0.0052), 0, R + 0.0072, 0), '#5a2320', { glassy: 1 }),
  );
}
/** Pieces of foil that follow the body: crumpled gold, taped down at the edges. */
const goldLeaf = (b: Body, thick: number, where: Shape, drape: number, seed: number, loose?: Field): Shape => foil(cover(b, thick, where, { drape, round: 0.004, loose }), seed, 0.0085, 40);

/** One who forges papers: thin, quick, always near the door. */
function forger(): Made {
  const b = new Figure({ base: 'male', tall: 1.76, limbs: 0.84, trunk: 0.86, shoulders: 0.9, hips: 0.95 }, all(
    shaped({ wide: -0.45, long: 0.35, jaw: -0.25, chin: 0.2, cheeks: 0.75, full: -0.7, nose: 0.5, noseLong: 0.3, bridge: 0.7, brow: 0.05, lift: 0.5, eyes: 0.55, tilt: 0.15, lips: -0.1, ears: 0.7, neck: -0.2 }),
    crooked(0.9), aged(0.25), mood({ inner: 0.75, outer: -0.1, smile: 0.35 }), smirk(0.7),
  ), { back: 4, ahead: 0.014 });
  const m = marks(b), w = new Outfit(b), folds = creases(b, 1.15), belt = m.hip[1] + 0.085, soft = new Pieces(b), hole = neckhole(b, 0.092, 0.115, 0.082);
  // a shirt that was somebody else's: one sleeve long, one gone below the elbow
  const cuffAt = m.wrist[0] - 0.02, torn = m.elbow[0] + 0.045, shirt = cover(b, 0.0125, both(hole.where, above(belt - 0.008), field(x => (x > 0 ? x - torn : -x - cuffAt), EVERYWHERE)), { drape: 0.026, folds, seed: 31, loose: (x, y) => bulge(y, belt + 0.03, 0.05, 0.006) + (abs(x) > m.shoulder[0] ? 0.005 : 0) });
  w.soft(tinted(dye(shirt, 'cloth', LOOSE.brick), (x, y, z, o) => stain(o, '#6a4038', 0.8 * ease(0, 0.45, fbm(x * 7, y * 7, z * 7, 3)))), 3000, 0.0064);
  w.soft(dye(rope(hole.edge(cover(b, 0.0125, null, { drape: 0.026 }), -0.001), 0.0062), 'cloth', '#6a4038'), 360, 0.0046, true);
  w.soft(dye(cover(b, 0.0235, both(sleeve(torn - 0.024, torn + 0.004), flank(1)), { drape: 0.02, relief: x => 0.004 * pillow((x - torn) / 0.014) }), 'cloth', '#7a483c'), 220, 0.0052);
  // a quilted vest, buttoned on the wrong side and too short
  const low = m.waist[1] - 0.05, gap = (x: number, y: number): number => 0.012 + 0.13 * ease(m.chest[1] - 0.06, m.shoulder[1] + 0.04, y) - (x - 0.03), vest = cover(b, 0.0215, both(neckhole(b, 0.105, 0.2, 0.09).where, above(low), inside(m.shoulder[0] - 0.012), field((x, y, z) => (z > 0 ? min(gap(x, y), x + 0.055 + 0.13 * ease(m.chest[1] - 0.06, m.shoulder[1] + 0.04, y) - 0.03) : -1) * 0.8, EVERYWHERE)), {
    drape: 0.03, relief: (_x, y) => 0.0085 * pillow((y - low) / 0.05), loose: (_x, y) => bulge(y, low + 0.01, 0.03, 0.004),
  });
  w.soft(tinted(dye(vest, 'cloth', LOOSE.teal), (x, y, z, o) => { if (pillow((y - low) / 0.05) < 0.45) stain(o, '#1f393b', 0.7); else stain(o, '#4d7472', 0.6 * ease(0.1, 0.5, fbm(x * 6, y * 6, z * 6, 2))); }), 2700, 0.006);
  // gold over the right shoulder, against the cold of thin walls
  const wrapGold = both(neckhole(b, 0.1, 0.12, 0.088).where, above(m.shoulder[1] - 0.03), field(x => max(x + 0.055, -x - m.shoulder[0] - 0.15), EVERYWHERE));
  w.soft(goldLeaf(b, 0.036, wrapGold, 0.04, 2, (x, _y, z) => 0.006 * noise(x * 18, 1, z * 18)), 1500, 0.0062);
  w.soft(goldLeaf(b, 0.0355, both(field((x, y) => (hypot((x - 0.055) / 0.075, (y - m.chest[1] + 0.02) / 0.085) - 1) * 0.07, EVERYWHERE), half([0, 0, 1], -0.03)), 0.03, 5), 700, 0.006);
  // trousers with one leg from another pair
  const bootL = m.knee[1] - 0.1, bootR = m.ankle[1] + 0.085, legs = cover(b, 0.0135, both(below(belt + 0.01), field((x, y) => (x > 0 ? bootL - 0.03 : bootR - 0.02) - y, EVERYWHERE)), { drape: 0.024, folds, seed: 33, loose: (x, y) => bulge(y, m.knee[1] + 0.15, 0.14, 0.014) + (x > 0 ? bulge(y, bootL + 0.035, 0.04, 0.012) : bulge(y, bootR + 0.05, 0.07, 0.01)) });
  w.soft(tinted(dye(legs, 'cloth', '#ffffff'), (x, y, z, o) => { stain(o, x > 0 ? LOOSE.olive : '#5b5862', 1); stain(o, '#3f3a35', 0.7 * ease(0, 0.5, fbm(x * 7, y * 7, z * 7, 3)) + 0.5 * ease(0.3, 0.05, y)); }), 2300, 0.007);
  mendings(b, soft, legs);
  // boots that are no pair
  const shoes = (s: Side, high: number, color: string, sole: string): void => {
    const part = (h: number, t: number, c: string, lo: number, tris: number) => w.soft(dye(cover(b, t, both(below(h), above(lo), flank(s)), { drape: 0.022, folds: [{ at: [m.ankle[0], m.ankle[1] + 0.03, m.ankle[2] + 0.02], reach: 0.075, deep: 0.009, along: 'y', fine: 34 }] }), 'leather', c), tris, 0.0058);
    part(high, 0.0155, color, 0.026, 620);
    part(0.033, 0.0225, sole, -0.003, 260);
    part(high + 0.004, 0.0215, '#2b2b2e', high - 0.02, 130);
  };
  shoes(1, bootL, '#34373b', '#1f2224');
  shoes(-1, bootR, '#7a5234', '#cbb98f');
  for (const y of [bootR - 0.03, bootR - 0.062]) w.soft(dye(cover(b, 0.0205, both(field((x, py, z) => abs(py - y - 0.3 * (z - m.ankle[2])) - 0.005, EVERYWHERE), flank(-1)), { drape: 0.022 }), 'cloth', '#d9b03c'), 120, 0.005);
  cables(b, w, union(shirt, vest), belt);
  // what he wears on the belt: the collar he cut off, and what he cut it with
  const hip = (a: number, y: number): Spot => { const c = a * RAD; return meet(union(shirt, legs), [sin(c) * 0.4, y, cos(c) * 0.4], [-sin(c), 0, -cos(c)]); };
  w.hard('pelvis', pin(turn(halfCollar(), 0, 12, 14), hip(-52, belt - 0.075), { lift: 0.03 }), 620, 0.0034, true);
  const torch = union(metal(cyl(0.0125, 0.045, 0.003), '#6d7478'), brass(move(cyl(0.0085, 0.02, 0.002), 0, 0.056, 0)), dye(move(cyl(0.0135, 0.016, 0.003), 0, -0.022, 0), 'plaster', '#c2553a'), metal(move(turn(cyl(0.0045, 0.012, 0.001), 0, 0, 55), 0.008, 0.077, 0), '#4d5256'));
  w.hard('pelvis', union(pin(torch, hip(38, belt - 0.045), { lift: 0.026, roll: 7 }), ...[[74, 0.028, 0.034, LOOSE.olive], [118, 0.034, 0.03, '#6b4a38'], [-118, 0.03, 0.036, '#4a5558']].map(([a, x, y, c]) => pin(union(dye(box(x as number, y as number, 0.016, 0.009), 'cloth', c as string), dye(move(box((x as number) * 1.05, (y as number) * 0.4, 0.0185, 0.007), 0, (y as number) * 0.62, 0.001), 'cloth', c as string)), hip(a as number, belt - 0.03), { lift: 0.026 }))), 900, 0.0042);
  // hands: gloves without fingers, and wire round the bare arm
  const palm = keep(b.skin, i => shareOf(b.skin, i, new Set(['hand_l', 'hand_r', 'thumb_01_l', 'thumb_01_r', 'index_01_l', 'index_01_r', 'middle_01_l', 'middle_01_r', 'ring_01_l', 'ring_01_r', 'pinky_01_l', 'pinky_01_r'].map(bone))) > 0.62);
  const wound = rope(row(70, t => { const a = t * PI * 2 * 7, x = mix(m.wrist[0] - 0.03, torn + 0.045, t), q = onArm(b, x, a / RAD); return plus(q.at, q.out, 0.003); }), 0.0042);
  w.soft(dye(wound, 'leather', '#c98f3c'), 700, 0.0036, true);
  // hair tied up with a strip of foil
  const h = skull(b), up: Lock[] = [
    ...row(11, (t, i): Lock => { const a = mix(-2.3, 2.3, t); return { from: [sin(a) * 0.066, 0.168 + 0.018 * cos(a), cos(a) * 0.07 - 0.006], way: [-sin(a) * 0.7, 0.8, -cos(a) * 0.7 - 0.25], long: 0.115 - 0.01 * (i % 2), wide: 0.0128, rise: 0.007, end: 0.018, fall: 0, flat: 1.4, point: 0.35, root: 0.45 }; }),
    { from: [0.03, 0.182, 0.074], way: [0.55, -0.5, 0.3], long: 0.09, wide: 0.0065, rise: 0.008, end: 0.014, fall: 0.4, free: 0.5, flat: 1.3 },
    { from: [-0.012, 0.186, 0.077], way: [-0.6, -0.3, 0.3], long: 0.08, wide: 0.006, rise: 0.009, end: 0.015, fall: 0.5, free: 0.5, flat: 1.3 },
  ];
  w.layers.push(groomed(b, { thick: 0.0065, brow: 0.17, temple: 0.12 }, up, { tris: 1700 }));
  const knot = blend(0.004, ...[0, 1, 2, 3, 4].map(i => { const a = i * 1.257, p = h.out([0.016 * cos(a), 0.262 + 0.006 * (i % 2), -0.042 + 0.016 * sin(a)]); return ellipsoidAt(p, [0.017 * h.k, 0.026 * h.k, 0.017 * h.k]); }));
  w.hard('Head', union(stuff(knot, '#d2d2d2', HAIR.dark, { slot: 2 }), foil(limb(h.out([0, 0.236, -0.038]), h.out([0, 0.247, -0.041]), 0.0225 * h.k), 3, 0.004, 60)), 480, 0.004, true);
  return {
    body: b, layers: w.layers,
    parts: [
      ...head(b, { from: m.neck[1] - 0.07, open: 0.085, age: 0.4, covered: true, brow: 0.9 }), hands(b), { skin: puff(lighter(palm, 700), 0.0042), surface: 'leather', color: '#4c4038' },
      bare(b, 420, (x, y) => x > torn - 0.03 && x < m.wrist[0] - 0.03 && y > m.chest[1]), ...scar(b, m.neck[1] + 0.018, '#dfb494', '#8f4e3c'), soft.part('cloth', LOOSE.cream),
    ],
    look: { 1: '#a8714d', 2: '#33251d', 6: '#9a7a3a' },
  };
}
const ellipsoidAt = (at: P3, r: P3): Shape => move(ellipsoid(...r), ...at);
/** Patches on trousers, sewn by somebody in a hurry. */
function mendings(b: Figure, thread: Pieces, legs: Shape): void {
  for (const [s, y, a, w, h] of [[1, 0.0, 6, 0.05, 0.062], [-1, 0.19, 30, 0.042, 0.05]] as const) {
    const m = marks(b), at: Along = (x, v) => { const q = (a * RAD) + x / 0.075; return meet(legs, [s * m.knee[0] + s * sin(q) * 0.3, m.knee[1] + y + v, m.knee[2] + cos(q) * 0.3], [-s * sin(q), 0, -cos(q)]); };
    for (let i = 0; i < 4; i++) { const c: [number, number][] = [[-w, -h], [w, -h * 0.9], [w * 0.95, h], [-w * 1.05, h * 0.92]], [p, q] = [c[i], c[(i + 1) % 4]], l = hypot(q[0] - p[0], q[1] - p[1]), dx = (q[0] - p[0]) / l, dy = (q[1] - p[1]) / l; stitched(thread, (f, o) => at(p[0] + dx * f - dy * o, p[1] + dy * f + dx * o), l, { every: 0.017, size: 0.014, thick: 0.0036, slant: 0.3 }); }
  }
}
/** The harness: cable of four kinds, plugged into itself, with the lamps on it. */
function cables(b: Figure, w: Outfit, under: Shape, belt: number): void {
  const m = marks(b), across = (s: Side, off: number) => sling(under, [
    { x: s * -0.115, y: belt + 0.01, side: s * -20 }, { x: s * (-0.05 + off), y: m.waist[1] + 0.03 }, { x: s * (0.045 + off), y: m.chest[1] + 0.07 }, { x: s * (0.098 + off * 0.6), y: m.shoulder[1] - 0.03, turn: 22 }, { x: s * (0.112 + off * 0.6), y: m.shoulder[1] - 0.04, z: m.neck[2] + 0.01, turn: 90 },
    { x: s * (0.08 + off), y: m.shoulder[1] - 0.06, turn: 165 }, { x: s * (-0.02 + off), y: m.waist[1] + 0.06, turn: 180 }, { x: s * -0.1, y: belt + 0.01, turn: 180 },
  ]);
  const one = across(1, 0), two = across(1, 0.024), three = across(-1, 0.0);
  const kinds: [{ on: Along; long: number }, number, string, Rope, number][] = [[one, 0.0086, '#d9a53a', { twist: 16 }, 0.009], [two, 0.0062, '#b8402f', {}, 0.007], [three, 0.0078, '#3b3d42', { ribs: 80, deep: 0.0012 }, 0.0155]];
  for (const [line, r, c, how, lift] of kinds) w.soft(dye(rope(lying(line, lift, 40), r, how), 'leather', c), how.twist ? 950 : 620, how.twist ? 0.0042 : 0.0044, true);
  // the belt is three cables, twisted, and plugged together in front
  const ring = (y: number, lift: number) => row(37, t => { const a = t * PI * 2, q = meet(under, [sin(a) * 0.4, y + 0.004 * sin(a * 5), cos(a) * 0.4], [-sin(a), 0, -cos(a)]); return plus(q.at, q.out, lift); });
  w.soft(union(dye(rope(ring(belt + 0.008, 0.01), 0.0105, { twist: 13 }), 'leather', '#4a4c52'), dye(rope(ring(belt - 0.011, 0.009), 0.0072), 'leather', '#c9bb9c')), 1300, 0.0048, true);
  const plug = (c: string): Shape => union(metal(turn(cyl(0.0125, 0.016, 0.003), 0, 0, 90), '#8d959a'), dye(move(turn(cyl(0.0145, 0.0075, 0.002), 0, 0, 90), 0.02, 0, 0), 'plaster', c)), at = (a: number, y: number): Spot => { const c = a * RAD; return meet(under, [sin(c) * 0.4, y, cos(c) * 0.4], [-sin(c), 0, -cos(c)]); };
  w.hard('pelvis', union(pin(plug('#c2553a'), at(8, belt + 0.004), { lift: 0.015 }), pin(plug('#d9a53a'), at(-18, belt - 0.004), { lift: 0.015, roll: 180 })), 300, 0.0036, true);
  // clips where the cables cross, and the lamps
  const clip0 = three.on(three.long * 0.25, 0);
  w.hard('spine_03', pin(union(dye(box(0.021, 0.016, 0.008, 0.004), 'leather', '#2c2e31'), metal(move(box(0.012, 0.004, 0.003, 0.001), 0, 0, 0.0085), '#8d959a')), clip0, { lift: 0.02, roll: 40 }), 90, 0.004, true);
  bulbs(b, w, null, { on: (s, v) => one.on(one.long * 0.1 + s, v), long: one.long * 0.36 }, 6, 0.018);
}

/** What a child draws with five sticks of wax: the sun, a ship with everybody in it, a house in a pipe, a fish, a flower as high as the house. */
const WAX = { red: '#d2452f', blue: '#2f63b0', green: '#3f8f4c', black: '#2d2a2e', orange: '#e2832b' };
type Wax = keyof typeof WAX;
interface Drawing { color: Wax; pts?: [number, number][]; line?: [number, number][]; wide?: number; closed?: boolean }
const round2 = (x: number, y: number, r: number, n = 12, wob = 0.1): [number, number][] => row(n, (_t, i) => { const a = (i / n) * PI * 2, k = r * (1 + wob * noise(i * 1.7, x * 9, y * 9)); return [x + cos(a) * k, y + sin(a) * k]; });
/** Two sheets of drawings, in units of the width of the scarf (x from -1 to 1, y downwards from 0). */
const SHEETS: Drawing[][] = [
  [
    { color: 'orange', pts: round2(0.3, 0.55, 0.3) }, ...row(9, (_t, i): Drawing => { const a = (i / 9) * PI * 2 + 0.2; return { color: 'orange', line: [[0.3 + cos(a) * 0.4, 0.55 + sin(a) * 0.4], [0.3 + cos(a) * 0.62, 0.55 + sin(a) * 0.6]], wide: 0.1 }; }),
    { color: 'blue', pts: [[-0.8, 1.75], [-0.5, 1.45], [0.45, 1.4], [0.82, 1.72], [0.5, 2.08], [-0.55, 2.1]] }, { color: 'red', pts: [[-0.8, 1.75], [-1, 1.5], [-0.98, 2.02]] }, ...[-0.35, 0.02, 0.4].map((x): Drawing => ({ color: 'orange', pts: round2(x, 1.74, 0.12, 9) })),
    { color: 'black', line: [[-0.55, 2.6], [-0.55, 3.0]], wide: 0.1 }, { color: 'red', pts: round2(-0.55, 2.5, 0.16, 10) }, { color: 'black', line: [[-0.85, 2.7], [-0.25, 2.72]], wide: 0.09 }, { color: 'black', line: [[-0.72, 3.3], [-0.55, 3.0], [-0.38, 3.3]], wide: 0.09 },
    { color: 'black', line: [[0.05, 2.75], [0.05, 3.05]], wide: 0.1 }, { color: 'blue', pts: round2(0.05, 2.64, 0.14, 10) }, { color: 'black', line: [[-0.24, 2.78], [0.34, 2.7]], wide: 0.09 }, { color: 'black', line: [[-0.08, 3.32], [0.05, 3.05], [0.2, 3.32]], wide: 0.09 },
    { color: 'green', line: [[0.66, 3.35], [0.62, 2.7]], wide: 0.1 }, { color: 'red', pts: round2(0.62, 2.52, 0.2, 10, 0.3) }, { color: 'orange', pts: round2(0.62, 2.52, 0.08, 8) }, { color: 'green', line: [[-0.9, 3.45], [-0.3, 3.4], [0.3, 3.48], [0.9, 3.42]], wide: 0.13 },
  ],
  [
    { color: 'red', pts: [[-0.6, 0.95], [0, 0.4], [0.62, 0.98]] }, { color: 'blue', line: [[-0.5, 1.0], [-0.5, 1.6], [0.5, 1.62], [0.5, 1.0]], wide: 0.11 }, { color: 'orange', pts: [[-0.12, 1.25], [0.14, 1.24], [0.14, 1.58], [-0.12, 1.58]] },
    { color: 'green', pts: [[-0.75, 2.3], [-0.3, 2.05], [0.3, 2.1], [0.55, 2.32], [0.2, 2.58], [-0.35, 2.6]] }, { color: 'green', pts: [[0.5, 2.32], [0.85, 2.08], [0.82, 2.6]] }, { color: 'black', pts: round2(-0.42, 2.27, 0.07, 8) },
    ...row(5, (t, i): Drawing => ({ color: (['red', 'blue', 'orange', 'green', 'red'] as const)[i], line: [[-0.8, 2.95 + t * 0.6], [-0.3, 2.85 + t * 0.6], [0.25, 2.97 + t * 0.6], [0.8, 2.86 + t * 0.6]], wide: 0.09 })),
  ],
];
/** Draw on something: `at` takes a sheet to the cloth. */
function draw(set: Record<Wax, Pieces>, sheet: Drawing[], at: Place): void {
  sheet.forEach((d, i) => {
    const lift = 0.0026 + 0.00035 * (i % 4);
    if (d.pts) set[d.color].outline(d.pts, at, lift);
    if (d.line) for (let k = 1; k < d.line.length; k++) {
      const [p, q] = [d.line[k - 1], d.line[k]], l = hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / l, ny = (q[0] - p[0]) / l, half = (d.wide ?? 0.1) / 2, more = half * 0.5;
      const ux = (q[0] - p[0]) / l, uy = (q[1] - p[1]) / l;
      set[d.color].strip((u, v) => { const s = mix(-more, l + more, u), o = (v - 0.5) * 2 * half; return at(p[0] + ux * s + nx * o, p[1] + uy * s + ny * o); }, max(1, Math.round(l / 0.3)), 1, lift);
    }
  });
}
/** Another one of them: broad, warm, with forty people to feed, and the scarf that her child drew on. */
function quartermaster(): Made {
  const b = new Figure({ base: 'female', tall: 1.69, limbs: 1.05, trunk: 1.13, hips: 1.08, shoulders: 1.05, head: 1.15 }, all(
    shaped({ wide: 0.4, long: -0.1, jaw: 0.3, full: 0.65, cheeks: 0.35, nose: -0.1, noseWide: 0.75, noseLong: 0.1, lips: 0.8, mouth: 0.4, eyes: 0.25, lift: 0.3, brow: 0.1, tilt: -0.2, neck: 0.3 }),
    aged(0.4), flat(0.35), mood({ inner: 0.35, outer: 0.2, smile: 2 }),
  ), { back: 6 });
  const m = marks(b), w = new Outfit(b), folds = creases(b, 1.1), belt = m.hip[1] + 0.13, hole = neckhole(b, 0.098, 0.12, 0.08), torn = m.elbow[0] + 0.03;
  // a thick shirt with the sleeves pushed up
  const shirt = cover(b, 0.0135, both(hole.where, above(m.waist[1] - 0.12), inside(torn)), { drape: 0.03, folds: folds.slice(0, 1), seed: 41, loose: (x, y) => (abs(x) > m.shoulder[0] ? 0.007 : 0) });
  w.soft(tinted(dye(shirt, 'cloth', '#a3632f'), (x, y, z, o) => stain(o, '#7d4826', 0.8 * ease(0, 0.45, fbm(x * 7, y * 7, z * 7, 3)))), 1900, 0.0066);
  w.soft(dye(rope(hole.edge(cover(b, 0.0135, null, { drape: 0.03 }), -0.001), 0.0068), 'cloth', '#7d4826'), 340, 0.0048, true);
  w.soft(dye(cover(b, 0.0265, sleeve(torn - 0.03, torn + 0.004), { drape: 0.022, relief: x => 0.005 * pillow((abs(x) - torn) / 0.016) }), 'cloth', '#8c5229'), 420, 0.0056);
  // a coat without sleeves, cut from the cover of a cargo bay, with the stripe that was on it
  const mid = -0.03, sway = skirted(b, { from: belt - 0.04 }), hem = m.knee[1] - 0.05, open = (x: number, y: number): number => 0.036 + 0.08 * ease(m.chest[1] - 0.02, m.shoulder[1] + 0.05, y) - abs(x);
  const tarp = cover(b, 0.0245, both(neckhole(b, 0.112, 0.2, 0.092).where, above(belt - 0.012), inside(m.shoulder[0] + 0.012), field((x, y, z) => (z > -0.02 ? open(x, y) : -1) * 0.9, EVERYWHERE)), { drape: 0.036, folds: folds.slice(5), seed: 7 });
  const canvas = (s: Shape): Shape => tinted(s, (x, y, z, o) => stain(o, '#4d4a3d', 0.75 * ease(0, 0.5, fbm(x * 6, y * 6, z * 6, 3)) + 0.5 * ease(hem + 0.16, hem, y)));
  w.soft(canvas(stuff(tarp, LOOSE.olive, { cloth: 0.7, leather: 0.3 })), 2300, 0.0064);
  const rings: Ring[] = [girth(b, belt + 0.02, mid, 0.024), girth(b, belt - 0.03, mid, 0.028), girth(b, belt - 0.1, mid, [0.036, 0.05, 0.046]), girth(b, belt - 0.2, mid, [0.034, 0.066, 0.055]), [belt - 0.4, 0.268, 0.2, 0.216], [hem - 0.03, 0.288, 0.215, 0.232]];
  const tail = b.hang(around(rings, { z: mid, thick: 0.0175, from: 13, till: 347, low: a => hem + 0.01 * noise(a * 0.17, 1, 5) + 0.06 * bump(a, 40), wave: flutes(7, 0.02, belt - 0.1, hem, 3) }), sway);
  w.soft(canvas(tinted(stuff(tail, LOOSE.olive, { cloth: 0.7, leather: 0.3 }), (x, y, z, o) => { if (tail.side(x, y, z) < 0) stain(o, '#3b3830', 1); })), 2300, 0.0068, true);
  // foil where the wind comes through: on the hip, the back, the shoulder
  const gold = around(rings, { z: mid, thick: 0.026, from: 58, till: 112, low: () => belt - 0.36, high: () => belt - 0.12, wave: flutes(7, 0.02, belt - 0.1, hem, 3) });
  w.soft(b.hang(foil(gold, 4, 0.008, 40), sway), 560, 0.0066, true);
  w.soft(goldLeaf(b, 0.0375, both(neckhole(b, 0.12, 0.2, 0.1).where, above(m.shoulder[1] - 0.026), field(x => max(x + 0.085, -x - m.shoulder[0] - 0.03), EVERYWHERE)), 0.04, 7), 700, 0.0062);
  w.soft(goldLeaf(b, 0.0375, both(field((x, y) => max(abs(x + 0.03 + 0.1 * (y - m.chest[1])) - 0.07, abs(y - m.chest[1] + 0.07) - 0.052), EVERYWHERE), half([0, 0, 1], -0.03)), 0.036, 9), 460, 0.006);
  // legs, boots
  const boot = m.ankle[1] + 0.2;
  w.soft(tinted(dye(cover(b, 0.0135, both(below(belt - 0.02), above(boot - 0.03)), { drape: 0.024, folds, seed: 43, loose: (_x, y) => bulge(y, boot + 0.04, 0.05, 0.014) + bulge(y, m.knee[1] + 0.12, 0.12, 0.01), relief: (x, y, z) => (z > m.knee[2] && abs(y - m.knee[1]) < 0.09 ? 0.005 * pillow((y - m.knee[1]) / 0.03) : 0) }), 'cloth', LOOSE.teal), (x, y, z, o) => stain(o, '#25393b', 0.8 * ease(0, 0.5, fbm(x * 7, y * 7, z * 7, 3)))), 1500, 0.007);
  boots(b, w, { top: boot, color: '#5a4335', sole: '#2a2b2c', cuff: '#8f8672', cuffHigh: 0.06, thick: 0.017, cap: '#3f3a38' });
  // a belt of cable, with lamps on it
  const girt = girdle(b, w, rings, belt, 0.012, { z: mid, over: 0.012, surface: 'leather', color: '#3a3b40', how: sway, tris: 260 });
  const onBelt = (a: number, y = belt, off = 0): Spot => { const c = a * RAD; const q = meet(girt, [sin(c) * 0.45, y, mid + cos(c) * 0.45], [-sin(c), 0, -cos(c)]); return { at: plus(q.at, q.out, off), out: q.out }; };
  const wound = [0, 1].map(i => dye(rope(row(61, t => { const q = onBelt(t * 360); return plus(plus(q.at, q.out, 0.006 + 0.0035 * sin(t * PI * 2 * 9 + i * PI)), [0, 0.0095 * cos(t * PI * 2 * 9 + i * PI), 0]); }), 0.0072), 'leather', i ? '#b8402f' : '#d9a53a'));
  w.soft(b.hang(union(...wound), sway), 1400, 0.0048, true);
  bulbs(b, w, 'spine_01', { on: s => { const q = onBelt(-64 + (s / 0.3) * 128); return { at: plus(q.at, [0, -0.014, 0]), out: q.out }; }, long: 0.3 }, 6, 0.012, 2);
  const drawn = scarf(b, w, union(shirt, tarp), belt);
  // a satchel made of a cut hull plate, and a ring with the keys of nine collars
  const sack = union(tinted(stuff(blend(0.006, box(0.085, 0.065, 0.034, 0.014), move(box(0.08, 0.02, 0.036, 0.01), 0, 0.055, 0)), '#8f979a', { hull: 0.7, cloth: 0.3 }), (x, y, _z, o) => { if (x + y * 0.4 > 0.02) stain(o, '#b5503a', 0.85); stain(o, '#5a5048', 0.7 * ease(0.1, 0.5, fbm(x * 20, y * 20, 3, 3))); }), metal(move(box(0.011, 0.018, 0.005, 0.002), 0, 0.012, 0.035), '#a9b1b5'), dye(union(...[-0.055, 0.055].map(x => move(box(0.0085, 0.066, 0.0375, 0.004), x, 0.002, 0))), 'leather', '#3a2f28'));
  const place = meet(tail, [-0.42, belt - 0.13, 0.03], [1, 0, -0.05]);
  w.hard('pelvis', pin(sack, place, { lift: 0.036, roll: -4 }), 520, 0.0052, true);
  const carry = sling(union(tarp, tail), [{ x: -0.1, y: belt - 0.07, side: -62 }, { x: -0.06, y: m.chest[1] - 0.04 }, { x: 0.05, y: m.shoulder[1] - 0.04, turn: 12 }, { x: 0.12, y: m.shoulder[1] - 0.04, z: m.neck[2] + 0.01, turn: 88 }, { x: 0.05, y: m.shoulder[1] - 0.06, turn: 168 }, { x: -0.06, y: m.waist[1], turn: 180 }, { x: -0.1, y: belt - 0.07, turn: 180, side: 60 }]), bandage = new Pieces(b);
  bandage.strap(carry.on, carry.long, 0.032, 0.005);
  // hair: long ropes of it, gathered high and tied with cable
  const h = skull(b), ropes = row(11, (t, i): Lock => { const a = mix(-2.2, 2.2, t); return { from: [sin(a) * 0.068, 0.165 + 0.02 * cos(a), cos(a) * 0.072 - 0.006], way: [-sin(a) * 0.6, 0.85, -cos(a) * 0.6 - 0.35], long: 0.12 - 0.01 * (i % 2), wide: 0.0128, rise: 0.007, end: 0.02, fall: 0, flat: 1.15, point: 0.3, root: 0.5 }; });
  w.layers.push(groomed(b, { thick: 0.0065, brow: 0.168, temple: 0.12 }, ropes, { tris: 1500 }));
  const crown = row(13, (_t, i) => { const a = i * 2.4, r = 0.022 + 0.026 * (i / 13), top0: P3 = [cos(a) * r * 0.6, 0.262, -0.052 + sin(a) * r * 0.6], out: P3 = [cos(a) * r * 2.1, 0.312 - 0.02 * (i % 3), -0.058 + sin(a) * r * 2.1], end: P3 = [cos(a) * r * 3.3, 0.262 - 0.055 * ((i * 5) % 4) / 3, -0.068 + sin(a) * r * 3.2]; return stuff(rope(curve([top0, out, end].map(p => h.out(p)), 4), 0.0125 * h.k, { ribs: 70, deep: 0.0014 }), i % 2 ? '#d8d8d8' : '#b9b9b9', HAIR.dark, { slot: 2 }); });
  w.hard('Head', union(...crown), 1500, 0.0052, true);
  w.hard('Head', union(foil(limb(h.out([0, 0.243, -0.046]), h.out([0, 0.262, -0.05]), 0.036 * h.k), 6, 0.004, 60), dye(limb(h.out([0, 0.236, -0.044]), h.out([0, 0.24, -0.045]), 0.039 * h.k), 'leather', '#b8402f')), 360, 0.0046, true);
  return {
    body: b, layers: w.layers,
    parts: [
      ...head(b, { from: m.neck[1] - 0.07, open: 0.085, age: 0.45, covered: true, brow: 0.8 }), hands(b), bare(b, 460, (x, y) => abs(x) > torn - 0.02 && abs(x) < m.wrist[0] - 0.03 && y > m.chest[1]),
      ...scar(b, m.neck[1] + 0.02, '#c08a68', '#5f3428'), ...drawn, bandage.part('leather', '#4a3a2f'),
    ],
    look: { 1: '#7a4a31', 2: '#2b211d', 6: '#4a2f1c' },
  };
}
/** The scarf: twice round, one end in front and one behind, and drawn on from end to end. */
function scarf(b: Figure, w: Outfit, under: Shape, belt: number): Part[] {
  const m = marks(b), ground = '#e6d9b2', z0 = m.neck[2] + 0.026, set = Object.fromEntries(Object.keys(WAX).map(k => [k, new Pieces(b)])) as Record<Wax, Pieces>;
  // the part round the neck, low enough to leave the scar free
  const y0 = m.neck[1] - 0.042, turnsOf = (a: number, y: number) => 0.012 * noise(a * 0.05, y * 26, 3) + 0.007 * sin((y - y0) * 150 + a * 0.05);
  const up = (a: number): number => 0.034 * abs(sin(a * RAD)) ** 1.5 + 0.006, flatLoop = around([[y0 + 0.046, 0.108, 0.112, 0.098], [y0 + 0.02, 0.142, 0.142, 0.128], [y0 - 0.022, 0.158, 0.158, 0.142], [y0 - 0.056, 0.144, 0.15, 0.132]], { z: z0, thick: 0.03, wave: turnsOf, square: 2, high: a => y0 + 0.055 - 0.02 * cos(a * RAD), low: a => y0 - 0.066 - 0.016 * cos(a * RAD) }), loop = saddled(flatLoop, z0, up);
  w.hard('spine_03', tinted(dye(loop, 'cloth', ground), (x, y, z, o) => stain(o, '#b9a67c', 0.7 * ease(0.1, 0.5, fbm(x * 10, y * 10, z * 10, 2)))), 1500, 0.0068, true);
  const onLoop = (a: number, y: number): Spot => meet(loop, [sin(a) * 0.32, y + up(a / RAD), z0 + cos(a) * 0.32], [-sin(a), 0, -cos(a)]), stiff = Object.fromEntries(Object.keys(WAX).map(k => [k, new Pieces(b, 'spine_03')])) as Record<Wax, Pieces>;
  // stripes and dots all the way round, as high as a small hand could reach
  const names = Object.keys(WAX) as Wax[];
  for (let i = 0; i < 17; i++) {
    const a = (i / 17) * PI * 2, c = names[(i * 2) % 5];
    if (i % 3 === 0) stiff[c].outline(round2(0, 0, 0.017, 9, 0.25), (u, v) => onLoop(a + u / 0.16, y0 - 0.004 + v), 0.003);
    else stiff[c].strip((u, v) => onLoop(a + (v - 0.5) * 0.075 + 0.16 * (u - 0.5) + 0.03 * noise(u * 3, i, 1), y0 + mix(0.034, -0.05, u)), 6, 1, 0.003);
  }
  // the ends: one falls down the front on the left, the other down the back
  const parts: Part[] = [], half0 = 0.066;
  for (const [i, x0, side, from, to] of [[0, 0.062, 1, y0 - 0.03, belt + 0.015], [1, -0.05, -1, y0 - 0.02, belt + 0.02]] as const) {
    const lean = i ? 0.05 : -0.1, centre = (y: number) => x0 + lean * (from - y) + 0.006 * sin(y * 22), panel = cover(b, i ? 0.047 : 0.043, both(field((x, y) => max(abs(x - centre(y)) - half0 * (0.86 + 0.16 * ease(from, from - 0.1, y)), y - from, to - y), EVERYWHERE), side > 0 ? front(0) : half([0, 0, 1], -0.03)), { drape: 0.036, round: 0.006, relief: (x, y) => 0.0045 * sin((x - centre(y)) * 95 + 1.4 * sin(y * 9)) });
    w.soft(tinted(dye(panel, 'cloth', ground), (x, y, z, o) => stain(o, '#b9a67c', 0.6 * ease(0.1, 0.5, fbm(x * 10, y * 10, z * 10, 2)))), 620, 0.0062);
    const at: Place = (u, v) => { const y = from - 0.055 - v * half0 * 1.02; return meet(panel, [centre(y) + u * half0 * 0.9 * side, max(y, to + 0.006), side * 0.45], [0, 0, -side]); };
    draw(set, SHEETS[i], at);
    // a fringe
    const threads = new Pieces(b);
    for (let k = 0; k < 9; k++) { const x = mix(-0.9, 0.9, k / 8), top0 = meet(panel, [centre(to + 0.012) + x * half0 * side, to + 0.012, side * 0.45], [0, 0, -side]); threads.strip((u, v) => ({ at: plus(top0.at, [(v - 0.5) * 0.0085 + 0.003 * sin(k * 3 + u * 3), -0.012 - u * 0.04, side * 0.002]), out: top0.out }), 2, 1, 0.001); }
    parts.push(threads.part('cloth', '#d8c89c'));
  }
  void under;
  return [...parts, ...names.flatMap(k => [set[k].part('cloth', WAX[k]), stiff[k].part('cloth', WAX[k])])];
}

// ---- scavengers ----------------------------------------------------------------------------------------------------------
// They strip dead worlds for a living, in suits patched from other people's suits. A whole arm is worth a week, so they do not
// ask whose it was. Whoever has been to Haven knows that blue sleeve.
const SCRAP = { hide: '#57503f', dark: '#37332c', rust: '#8f4a32', steel: '#757c80', bare: '#9aa1a4', yellow: '#c9a034', lens: '#c47a22', heat: '#ff8a3c' };
/** Steel with paint that is coming off: bare metal on the edges, rust under it. */
const battered = (s: Shape, paintOf: string, left = 0.5): Shape => tinted(stuff(s, paintOf, { hull: 0.8, rust: 0.2 }), (x, y, z, o) => {
  const chip = fbm(x * 17 + 2, y * 17, z * 17, 3);
  stain(o, SCRAP.bare, ease(left - 0.28, left - 0.12, chip));
  stain(o, '#5a3526', 0.8 * ease(0.1, 0.45, fbm(x * 11, y * 11, z * 11 + 7, 3)));
});
interface Hulk { suit: Shape; belt: number; seam: number; cuff: number; patches: Part[] }
/** The suit that everybody of them starts from: thick, stained, with panels let in from other suits. */
function salvage(b: Figure, w: Outfit, o: { /** The side of the arm that is not theirs. */ odd: Side; hide: string; panels: [breast: string, thigh: string, shin: string, back: string]; fat: number }): Hulk {
  const m = marks(b), folds = creases(b, 1.3), belt = m.hip[1] + 0.06, boot = m.knee[1] - 0.1, cuff = m.wrist[0] - 0.03, seam = m.shoulder[0] + 0.055;
  const suit = cover(b, 0.021 * o.fat, both(half([0, 1, 0.35], m.neck[1] - 0.012 + 0.35 * m.neck[2]), above(boot - 0.03), field(x => (x * o.odd > 0 ? abs(x) - seam : abs(x) - cuff), EVERYWHERE)), {
    drape: 0.04, folds, seed: 51 + o.odd,
    loose: (x, y) => bulge(y, belt + 0.05, 0.06, 0.012) + bulge(y, boot + 0.04, 0.05, 0.016) + bulge(y, m.knee[1] + 0.16, 0.14, 0.011) + (abs(x) > m.shoulder[0] ? 0.007 + bulge(abs(x), cuff - 0.05, 0.04, 0.007) : 0),
  });
  w.soft(tinted(stuff(suit, o.hide, { cloth: 0.55, leather: 0.45 }), (x, y, z, c) => stain(c, SCRAP.dark, 0.8 * ease(0.02, 0.5, fbm(x * 6, y * 6, z * 6, 3)) + 0.6 * ease(0.4, 0.12, y))), 3500, 0.007);
  // pieces let in from other suits, held with staples
  const flat0 = (x0: number, y0: number, back = false): Along => (x, y) => meet(suit, [x0 + (back ? -x : x), y0 + y, back ? -0.45 : 0.45], [0, 0, back ? 1 : -1]);
  const leg = (s: Side, y0: number, a0: number): Along => (x, y) => { const a = a0 * RAD + x / 0.09; return meet(suit, [s * m.knee[0] + s * sin(a) * 0.3, y0 + y, m.knee[2] + 0.01 + cos(a) * 0.3], [-s * sin(a), 0, -cos(a)]); };
  const [breast, thigh, shin, rear] = o.panels, d = o.odd, wire = '#b9bfc1', patches = mended(b, [
    { at: flat0(-d * 0.062, m.chest[1] + 0.01), w: 0.05, h: 0.072, roll: 4 * d, color: breast, seed: 21, thread: wire },
    { at: flat0(d * 0.068, m.waist[1] - 0.02), w: 0.038, h: 0.042, roll: -9, color: shin, seed: 22, thread: wire },
    { at: leg(d, m.knee[1] + 0.2, 8), w: 0.062, h: 0.085, roll: -5, color: thigh, seed: 23, thread: wire },
    { at: leg(-d as Side, m.knee[1] + 0.02, 4), w: 0.056, h: 0.068, roll: 7, color: shin, seed: 24, thread: wire },
    { at: leg(-d as Side, m.knee[1] + 0.24, 80), w: 0.045, h: 0.05, roll: 14, color: breast, seed: 25, thread: wire },
    { at: flat0(d * 0.03, m.hip[1] - 0.02, true), w: 0.07, h: 0.055, roll: -4, color: rear, seed: 26, thread: wire },
    { at: leg(d, m.knee[1] + 0.02, 176), w: 0.05, h: 0.07, roll: 3, color: rear, seed: 27, thread: wire },
  ]);
  w.soft(dye(cover(b, 0.0305 * o.fat, both(sleeve(cuff - 0.022, cuff + 0.006), flank(-o.odd as Side)), { drape: 0.03, round: 0.005 }), 'leather', SCRAP.dark), 240, 0.0056);
  // boots on magnets, for walking on hulls
  boots(b, w, { top: boot, color: '#3a3834', sole: '#23262a', thick: 0.022, seed: 6 });
  const magnet = cover(b, 0.0355, both(below(0.05), above(-0.002)), { drape: 0.04, round: 0.005, loose: (_x, y) => (abs(y - 0.026) < 0.006 ? -0.006 : 0) });
  w.soft(tinted(battered(magnet, '#565b5e', 0.05), (_x, y, z, c) => { if (y > 0.034 && z > m.toe[2] - 0.01) stain(c, SCRAP.yellow, 0.75); }), 760, 0.006);
  w.soft(battered(cover(b, 0.0325, band(boot - 0.045, boot - 0.012), { drape: 0.03, round: 0.005 }), SCRAP.rust, 0.35), 360, 0.0064);
  return { suit, belt, seam, cuff, patches };
}
/** A ring of bolts where an arm was taken off somebody's suit and put on this one. */
function graft(b: Figure, w: Outfit, s: Side, x0: number, thick: number): void {
  const m = marks(b), side = s > 0 ? 'l' : 'r', collar = both(sleeve(x0 - 0.014, x0 + 0.013), flank(s), above(m.shoulder[1] - 0.2));
  w.hard(`upperarm_${side}`, battered(cover(b, thick, collar, { drape: 0.035, round: 0.004 }), SCRAP.steel, 0.15), 420, 0.0054, true);
  const bolts = row(8, t => { const a = t * 315 - 60, c = cover(b, thick, null, { drape: 0.035 }), q = meet(c, [s * x0, m.shoulder[1] + sin(a * RAD) * 0.3, m.shoulder[2] + cos(a * RAD) * 0.3], [0, -sin(a * RAD), -cos(a * RAD)]); return pin(metal(union(turn(cyl(0.0085, 0.005, 0.0015), 90), move(box(0.0048, 0.0048, 0.0075, 0.001), 0, 0, 0)), SCRAP.bare), q, { lift: 0.003 }); });
  w.hard(`upperarm_${side}`, union(...bolts), 280, 0.0032, true);
}
/** A helmet made of two halves that never belonged together, riveted down the middle. The visor is up. */
function bucket(b: Figure, w: Outfit, o: { left: string; right: string; wide: number; lamp: Side }): void {
  const h = skull(b), k = h.k, m = marks(b), Rx = 0.126 * o.wide, Rz = 0.138 * o.wide, y0 = 0.095;
  const inside0 = (r: number) => field((X, Y, Z) => { const [x, y, z] = h.into(X, Y, Z), q0 = hypot(x / (Rx - r), (y - y0 - 0.012) / (0.158 * o.wide - r), (z + 0.004) / (Rz - r)), dome = (q0 - 1) * (Rx - r); return (y > y0 ? dome : max((hypot(x / (Rx - r), (z + 0.004) / (Rz - r)) - 1) * (Rx - r), -0.052 - y)) * k; }, [...h.out([0, 0.08, 0]), 0.24 * k]);
  // the opening for the face, higher on one side because somebody once hit it
  const face = field((X, Y, Z) => { const [x, y, z] = h.into(X, Y, Z), a = abs(x) - 0.088 * o.wide, c = abs(y - 0.07 - 0.05 * x) - 0.1; return max(hypot(max(a + 0.02, 0), max(c + 0.02, 0)) + min(max(a, c) + 0.02, 0) - 0.02, 0.02 - z) * k; }, [...h.out([0, 0.06, 0.1]), 0.25 * k]);
  const shell = cut(cut(inside0(0), inside0(0.013), 0.002), face, 0.004), split = tinted(battered(shell, o.left, 0.32), (X, Y, Z, c) => { const [x] = h.into(X, Y, Z), chip = fbm(X * 17 + 2, Y * 17, Z * 17, 3); if (x < 0.012) stain(c, o.right, 1 - ease(0.05, 0.2, chip)); });
  w.hard('Head', split, 1600, 0.0056, true);
  // the seam, a rim round the face, and rivets
  const over = inside0(0), crown = (a: number): Spot => { const v = h.way([0, cos(a), -sin(a)]), c = h.out([0.012, y0, 0]); return meet(over, plus(c, v, 0.32), [-v[0], -v[1], -v[2]]); };
  const spine0 = curve(row(9, t => { const q = crown(mix(-1.02, 2.2, t)); return plus(q.at, q.out, 0.002); }), 3);
  w.hard('Head', union(metal(rope(spine0, 0.0072), SCRAP.steel), ...row(7, t => { const q = crown(mix(-0.9, 2, t)); return pin(metal(turn(cyl(0.0062, 0.008, 0.0015), 90), SCRAP.bare), q, { lift: 0.006 }); })), 520, 0.004, true);
  const lip = row(33, t => { const a = t * PI * 2, sx = Math.sign(sin(a)) * abs(sin(a)) ** 0.62, sy = Math.sign(cos(a)) * abs(cos(a)) ** 0.62, x = sx * 0.089 * o.wide, y = 0.07 + 0.05 * x + sy * 0.101; const v = h.way([0, 0, 1]), q = meet(over, plus(h.out([x, y, 0]), v, 0.34), [-v[0], -v[1], -v[2]]); return plus(q.at, q.out, 0.001); });
  w.hard('Head', dye(rope(lip, 0.0078), 'leather', SCRAP.dark), 420, 0.0046, true);
  // the visor, thrown up over the forehead on two pivots
  const px = 0.1, pz = 0.012, R = 0.186 * o.wide, lift = 62 * RAD, half0 = 0.1 * o.wide;
  /** Where a point would be if the visor were shut: across, below the pivots, and how far ahead of them. */
  const shut = (X: number, Y: number, Z: number): P3 => { const [x, y, z] = h.into(X, Y, Z), dy = y - px, dz = z - pz; return [x, dy * cos(lift) - dz * sin(lift), dy * sin(lift) + dz * cos(lift)]; };
  const pane = (thick: number, inner: number): Shape => field((X, Y, Z) => { const [x, y, z] = shut(X, Y, Z), side = max(abs(x) - half0, abs(y + 0.028) - 0.054), d = max(abs(hypot(x, z) - R) - thick, side, -z); return max(d, inner ? -inner - side : -9) * k * 0.9; }, [...h.out([0, 0.2 * o.wide, 0.09]), 0.2 * k]);
  const glass = tinted(stuff(pane(0.0048, 0), SCRAP.lens, { glassy: 0.85, skin: 0.15 }), (X, Y, Z, c) => stain(c, '#5f4a30', 0.8 * ease(0.1, 0.5, fbm(X * 24, Y * 24, Z * 24, 3))));
  w.hard('Head', union(glass, battered(pane(0.0092, 0.012), SCRAP.steel, 0.25)), 560, 0.0054, true);
  const open = (x: number, y: number, z: number): P3 => h.out([x, px + y * cos(lift) + z * sin(lift), pz + z * cos(lift) - y * sin(lift)]), edge = sqrt(R * R - half0 * half0);
  w.hard('Head', union(...SIDES.flatMap(s => [
    battered(limb(open(s * 0.134 * o.wide, 0, 0), open(s * half0, -0.02, edge), 0.0088), SCRAP.steel, 0.2), pin(metal(turn(cyl(0.0215, 0.0095, 0.003), 90), SCRAP.bare), { at: open(s * 0.132 * o.wide, 0, 0), out: [s, 0, 0] }),
  ])), 420, 0.0044, true);
  // one lamp, taken from something larger
  const lampAt = h.out([o.lamp * 0.115 * o.wide, 0.168, 0.062]), fwd = h.way([o.lamp * 0.12, -0.05, 1]);
  w.hard('Head', pin(union(battered(turn(cyl(0.0265, 0.026, 0.005), 90), SCRAP.yellow, 0.35), lit(move(turn(cyl(0.0205, 0.004, 0.0015), 90), 0, 0, 0.0245), '#fff0cf', 0.95), metal(move(turn(torus(0.0235, 0.0042), 90), 0, 0, 0.0265), SCRAP.bare)), { at: lampAt, out: fwd }), 420, 0.0038, true);
  // the ring on the suit where it locks, and the hose that feeds it
  const ring = around([[m.neck[1] + 0.024, 0.118 * o.wide, 0.122 * o.wide, 0.112 * o.wide], [m.neck[1] - 0.012, 0.134 * o.wide, 0.136 * o.wide, 0.126 * o.wide], [m.neck[1] - 0.034, 0.136 * o.wide, 0.138 * o.wide, 0.128 * o.wide]], { z: m.neck[2] + 0.018, thick: 0.021, square: 2 });
  w.hard('spine_03', battered(ring, '#6a7074', 0.15), 480, 0.006, true);
}
/** A cutter: a bow of steel with a wire in it that glows. It was made to open ships. Held like a saw, it points away from the body. */
function hotWire(k = 1): Shape[] {
  const c = (x: number, z: number): P3 => [x * k, 0, z * k], bow = curve([c(-0.03, 0.03), c(-0.1, 0.105), c(-0.3, 0.128), c(-0.5, 0.108), c(-0.56, 0.045), c(-0.565, -0.02)], 4);
  return [
    battered(rope(bow, 0.0135 * k), SCRAP.yellow, 0.3), battered(limb(c(-0.03, 0.03), c(-0.075, -0.03), 0.0125 * k), SCRAP.steel, 0.2),
    battered(union(move(box(0.024 * k, 0.02 * k, 0.027 * k, 0.006), -0.565 * k, 0, -0.03 * k), move(box(0.03 * k, 0.023 * k, 0.024 * k, 0.006), -0.075 * k, 0, -0.034 * k)), SCRAP.steel, 0.15),
    lit(limb(c(-0.09, -0.034), c(-0.56, -0.034), 0.0062 * k), SCRAP.heat, 1), lit(union(move(sphere(0.0125 * k), ...c(-0.108, -0.034)), move(sphere(0.0125 * k), ...c(-0.538, -0.034))), '#ffd9a0', 0.9),
    dye(blend(0.006, limb(c(0.012, -0.05), c(-0.012, 0.05), 0.0165 * k), limb(c(-0.012, 0.05), c(-0.04, 0.045), 0.014 * k)), 'leather', '#2b2c2f'), battered(move(turn(cyl(0.031 * k, 0.03 * k, 0.006), 90), 0.012 * k, 0, 0.088 * k), SCRAP.rust, 0.3), brass(move(turn(cyl(0.013 * k, 0.038 * k, 0.003), 90), 0.012 * k, 0, 0.088 * k)),
  ];
}
/** Put something into the closed right hand. It was made as if it lay on a table: pointing to -x, its top towards +z, the grip at the origin. */
function gripped(b: Body, s: Shape, scale = 1): Shape {
  const p = b.joint('hand_r'), f = b.joint('middle_01_r');
  return move(s, p[0] + (f[0] - p[0]) * 0.86, p[1] - 0.03 * scale, p[2] + (f[2] - p[2]) * 0.5 + 0.004);
}
/** The one with the cutter: heavy, unhurried, twenty years at it. */
function wrecker(): Made {
  const b = new Figure({ base: 'male', tall: 1.86, trunk: 1.1, limbs: 1.06, shoulders: 1.04, hands: 1.16, feet: 1.12, head: 1.12 }, all(
    shaped({ wide: 0.4, jaw: 0.9, chin: 0.5, jut: 0.4, brow: 0.9, lift: -0.4, eyes: -0.45, nose: 0.35, noseWide: 0.75, bridge: 0.5, cheeks: 0.2, full: 0.1, lips: -0.3, mouth: 0.3, neck: 0.5 }),
    crooked(-1.3), smirk(1.2), aged(0.35), mood({ inner: -0.35, outer: 0.2 }),
  ), { ahead: 0.012 });
  const m = marks(b), w = new Outfit(b), { suit, belt, seam, cuff, patches } = salvage(b, w, { odd: 1, hide: SCRAP.hide, panels: ['#c9c5b8', '#7d4a34', '#4e5a5e', '#8a6a3c'], fat: 1.12 });
  // the arm that came from Haven, with its message still on the cuff
  const arm = both(sleeve(seam - 0.02, cuff - 0.02), flank(1), above(m.chest[1] - 0.1)), blue = cover(b, 0.023, arm, { drape: 0.026, relief: x => 0.0085 * pillow(abs(x) / 0.056), folds: creases(b, 0.5).slice(0, 1), loose: () => 0.006 });
  w.soft(tinted(dye(blue, 'cloth', HAVEN.blue), (x, y, z, o) => stain(o, '#2b2c33', 0.75 * ease(-0.02, 0.45, fbm(x * 8, y * 8, z * 8, 3)))), 1500, 0.006);
  const tape0 = cover(b, 0.0375, both(sleeve(cuff - 0.064, cuff - 0.02), flank(1)), { drape: 0.026, round: 0.003 }), band0 = new Ribbons(b);
  w.soft(dye(tape0, 'cloth', '#8a6a34'), 240, 0.0054);
  band0.add((far, v) => { const a = far / 0.073; return meet(tape0, [cuff - 0.042 + v, m.wrist[1] + sin(a) * 0.14, m.wrist[2] + cos(a) * 0.14], [0, -sin(a), -cos(a)]); }, 0.458, 0.04, { beat: 0.0118 });
  w.soft(dye(cover(b, 0.026, both(sleeve(cuff - 0.024, cuff + 0.006), flank(1)), { drape: 0.026 }), 'leather', SCRAP.dark), 130, 0.0056);
  graft(b, w, 1, seam - 0.006, 0.044);
  // the other shoulder has a plate from a hull
  const lid = new Plates('upperarm_r');
  for (const [i, x] of [m.shoulder[0] + 0.04, m.shoulder[0] + 0.115].entries()) { const q = meet(suit, [-x, m.shoulder[1] + 0.4, m.shoulder[2]], [0, -1, 0]); lid.add(q, 0.078 - 0.008 * i, 0.052, { up: [1, 0, 0], lift: 0.012 - 0.004 * i, bow: 0.085, thick: 0.007, corner: [0.25, 0.35], dent: 0.003, seed: i + 3, tint: wornPaint(SCRAP.yellow, i + 2) }); }
  bucket(b, w, { left: '#8d9295', right: SCRAP.rust, wide: 1.06, lamp: -1 });
  loot(b, w, suit);
  const straps = new Pieces(b), belted = cover(b, 0.052, band(belt - 0.028, belt + 0.028), { drape: 0.04 });
  w.soft(dye(belted, 'leather', '#322d28'), 460, 0.007);
  for (const s of SIDES) { const l = sling(suit, [{ x: s * 0.085, y: belt + 0.02 }, { x: s * 0.095, y: m.chest[1] }, { x: s * 0.115, y: m.shoulder[1] - 0.03, turn: 14 }, { x: s * 0.135, y: m.shoulder[1] - 0.05, z: m.neck[2] + 0.02, turn: 88 }, { x: s * 0.12, y: m.shoulder[1] - 0.05, turn: 168 }, { x: s * 0.1, y: m.chest[1] - 0.02, turn: 180 }]); straps.strap(l.on, l.long, 0.036, 0.007); }
  hardware(b, w, suit, belted, belt);
  w.hard('hand_r', gripped(b, union(...hotWire(1.02))), 1000, 0.0046, true);
  const damp: Lock[] = row(5, (t, i): Lock => ({ from: [mix(-0.045, 0.045, t), 0.19, 0.078], way: [mix(-0.35, 0.25, t), -0.6, 0.25], long: 0.045 + 0.012 * (i % 2), wide: 0.0088, rise: 0.004, end: 0.006, fall: 0.5, flat: 1.4 }));
  w.layers.push(groomed(b, { thick: 0.004, brow: 0.176 }, damp, { tris: 420 }));
  w.layers.push(whiskers(b, { full: 0.15, long: 0.02, cheeks: 0.9, tris: 900 }));
  return {
    body: b, layers: w.layers,
    parts: [
      ...head(b, { from: m.neck[1] - 0.01, age: 0.75, lines: 0.45, covered: true, brow: 1.15 }), hands(b, '#3f3a34', 0.0065), lid.part('hull'), ...band0.parts(), straps.part('leather', '#4a3a2d'),
      ...patches,
    ],
    look: { 1: '#c08a68', 2: '#3f342c', 6: '#5f7f8a' },
  };
}
/** Paint on a plate, worn off at the edges and in spots. */
const wornPaint = (color: string, seed: number) => {
  const paintOf = rgb(color), bare0 = rgb(SCRAP.bare), rust = rgb('#5a3526');
  return (u: number, v: number): V3 => {
    const edge = max(abs(u * 2 - 1), abs(v * 2 - 1)), chip = fbm(u * 3.1 + seed * 2.3, v * 3.1, seed, 3), k = ease(0.28, 0.02, chip + 0.55 * (1 - edge)), r = 0.7 * ease(0.15, 0.5, fbm(u * 2.2, v * 2.2 + seed, 9, 2));
    return [0, 1, 2].map(i => mix(mix(paintOf[i], bare0[i], k), rust[i], r)) as V3;
  };
};
/** What hangs on the front: a gauge that is not connected, hooks, a chain with things they were given. */
function hardware(b: Figure, w: Outfit, suit: Shape, belted: Shape, belt: number): void {
  const m = marks(b), front0 = (x: number, y: number): Spot => meet(suit, [x, y, 0.5], [0, 0, -1]), on = (a: number, y: number): Spot => { const c = a * RAD; return meet(belted, [sin(c) * 0.45, y, cos(c) * 0.45], [-sin(c), 0, -cos(c)]); };
  const gauge = union(battered(turn(cyl(0.034, 0.013, 0.004), 90), SCRAP.steel, 0.2), dye(move(turn(cyl(0.0275, 0.003, 0.001), 90), 0, 0, 0.012), 'plaster', '#d9d2bd'), dye(move(turn(box(0.0022, 0.0125, 0.002, 0.0006), 0, 0, 52), -0.006, 0.004, 0.0155), 'plaster', '#b5392c'), dye(union(...row(7, t => { const a = mix(-130, 130, t) * RAD; return move(turn(box(0.0016, 0.0042, 0.0015, 0.0004), 0, 0, -a / RAD), sin(a) * 0.022, cos(a) * 0.022, 0.0152); })), 'plaster', '#33302c'));
  w.hard('spine_03', pin(gauge, front0(-0.055, m.chest[1] + 0.05), { lift: 0.012, roll: 9 }), 420, 0.0034, true);
  const chain = sling(suit, [{ x: -0.115, y: m.chest[1] + 0.0 }, { x: -0.04, y: m.chest[1] - 0.085 }, { x: 0.05, y: m.chest[1] - 0.085 }, { x: 0.115, y: m.chest[1] - 0.0 }]), path = lying(chain, 0.012, 24);
  w.soft(metal(rope(path, 0.0085, { links: 0.026 }), SCRAP.steel), 620, 0.0052, true);
  // tokens of the places they have stripped: a Haven clasp, a stone disc, a green shard, something orange from us
  const tokens = [metal(box(0.021, 0.0085, 0.0032, 0.002), '#aeb4b6'), dye(cut(turn(cyl(0.0155, 0.004, 0.0015), 90), turn(cyl(0.0042, 0.02, 0.001), 90), 0.001), 'plaster', '#ece6d8'), stuff(box(0.0095, 0.019, 0.0035, 0.002), '#5fb3a4', { glassy: 1 }), dye(box(0.0145, 0.0125, 0.0035, 0.002), 'plaster', '#d9743a')];
  w.hard('spine_02', union(...tokens.map((t, i) => { const q = chain.on(chain.long * (0.3 + i * 0.135), 0); return pin(t, { at: plus(q.at, [0, -0.028, 0]), out: q.out }, { lift: 0.013, roll: 14 * (i % 2 ? 1 : -1) }); })), 320, 0.003, true);
  const hook = metal(union(rope(curve([[0, 0.03, 0], [0, 0.0, 0], [0.006, -0.028, 0], [0.027, -0.043, 0], [0.047, -0.028, 0], [0.045, -0.008, 0]], 4), 0.0068), move(turn(torus(0.0125, 0.0048), 90), 0, 0.04, 0)), SCRAP.steel);
  w.hard('pelvis', union(pin(hook, on(46, belt - 0.045), { lift: 0.016 }), pin(battered(union(box(0.037, 0.04, 0.02, 0.008), move(box(0.039, 0.013, 0.022, 0.005), 0, 0.03, 0)), '#5d6a5a', 0.3), on(-52, belt - 0.02), { lift: 0.021 }), pin(battered(union(box(0.043, 0.032, 0.022, 0.006)), SCRAP.rust, 0.3), on(-96, belt - 0.014), { lift: 0.023 }), pin(battered(union(move(cyl(0.018, 0.05, 0.005), 0, -0.012, 0), metal(move(cyl(0.0085, 0.066, 0.002), 0, -0.012, 0), SCRAP.bare)), SCRAP.yellow, 0.3), on(96, belt - 0.03), { lift: 0.022 })), 700, 0.0048, true);
}
/** A frame on the back with a day's work on it: two bottles, pipe, a bale in a net, and the blade of a rotor. */
function loot(b: Figure, w: Outfit, suit: Shape): void {
  const m = marks(b), q = meet(suit, [0, m.chest[1] - 0.02, -0.5], [0, 0, 1]), z0 = q.at[2] - 0.035, y0 = m.chest[1] - 0.02, pipe = (a: P3, c: P3, r = 0.0105) => limb([a[0], y0 + a[1], z0 + a[2]], [c[0], y0 + c[1], z0 + c[2]], r);
  const frame = battered(union(pipe([-0.125, -0.26, 0], [-0.125, 0.24, 0]), pipe([0.125, -0.26, 0], [0.125, 0.24, 0]), ...[-0.24, -0.02, 0.22].map(y => pipe([-0.125, y, 0], [0.125, y, 0], 0.0092))), SCRAP.yellow, 0.35);
  const bottle = (x: number, c: string): Shape => union(battered(blend(0.01, move(cyl(0.047, 0.115, 0.02), x, y0 - 0.125, z0 - 0.055)), c, 0.4), brass(move(cyl(0.014, 0.016, 0.003), x, y0 + 0.004, z0 - 0.055)), dye(move(torus(0.0475, 0.0045), x, y0 - 0.08, z0 - 0.055), 'leather', SCRAP.dark));
  w.hard('spine_03', union(frame, bottle(-0.056, '#7f8a86'), bottle(0.052, '#a34a35')), 820, 0.0062, true);
  const bale = field((x, y, z) => { const px = x - 0.01, py = y - y0 - 0.125, pz = z - z0 + 0.075; return (hypot(px / 0.145, py / 0.098, pz / 0.082) - 1) * 0.08 + 0.012 * facets(x * 17, y * 17, z * 17) - 0.004; }, [0.01, y0 + 0.125, z0 - 0.075, 0.18]), colours = ['#8a8d86', '#7d4a34', '#5b6b70', '#a7a08c'];
  const net = (x: number, y: number, z: number): boolean => abs(((x * 1.1 + y) / 0.045 % 1 + 1) % 1 - 0.5) < 0.09 || abs(((x * 1.1 - y + z) / 0.045 % 1 + 1) % 1 - 0.5) < 0.09;
  w.hard('spine_03', tinted(stuff(bale, '#8a8d86', { hull: 0.4, cloth: 0.6 }), (x, y, z, o) => { stain(o, colours[floor(facets(x * 9, y * 9, z * 9) * 3.99)], 1); if (net(x, y, z)) stain(o, '#2f2b27', 0.95); }), 900, 0.0066, true);
  // the blade, stuck through the frame
  const blade = field((x, y, z) => { const t = clamp((y + 0.52) / 1.06), wide = mix(0.052, 0.034, t), thin = mix(0.0115, 0.0068, t), tw = 0.5 * (t - 0.4), px = x * cos(tw) + z * sin(tw), pz = z * cos(tw) - x * sin(tw); return max((hypot(px / wide, pz / thin) - 1) * thin, abs(y) - 0.53 + 0.35 * abs(x)) * 0.8; }, [0, 0, 0, 0.56]);
  const painted = tinted(battered(blade, '#c9c6ba', 0.35), (_x, y, _z, o) => { if (y > 0.36 && y < 0.43) stain(o, '#b5392c', 0.9); if (y < -0.44) stain(o, '#2f2b27', 1); });
  w.hard('spine_03', move(turn(painted, 0, 24, -21), 0.045, y0 + 0.17, z0 - 0.012), 560, 0.0056, true);
}
/** The youngest of them. She has the pilot's seat on her back, because it was the best thing there. */
function apprentice(): Made {
  const b = new Figure({ base: 'female', tall: 1.7, limbs: 0.98, trunk: 1.02, hands: 1.14, feet: 1.12, head: 1.14 }, all(
    shaped({ wide: -0.45, long: 0.1, jaw: -0.2, chin: 0.5, cheeks: 0.9, full: -0.7, nose: 0.1, noseLong: -0.3, bridge: 0.3, eyes: 0.4, tilt: 0.5, lift: 0.3, brow: 0.2, lips: -0.1 }),
    flat(0.6), smirk(-1.4), mood({ inner: -0.2, outer: 0.5 }),
  ), { back: 4 });
  const m = marks(b), w = new Outfit(b), { suit, belt, seam, cuff, patches } = salvage(b, w, { odd: 1, hide: '#5a605c', panels: ['#b0a68c', '#4f5f7a', '#8f4a32', '#6b5a70'], fat: 1.0 });
  // an arm of a Breathkeeper, with eleven centuries of salt on it
  const arm = cover(b, 0.031, both(sleeve(seam - 0.02, cuff - 0.012), flank(1), above(m.chest[1] - 0.1)), { drape: 0.035, folds: creases(b, 1.2).slice(0, 3), seed: 12, loose: x => 0.006 + bulge(abs(x), m.elbow[0] + 0.02, 0.09, 0.009) }), salty = (x: number, y: number, z: number): number => 0.6 * ease(m.shoulder[1] - 0.01, m.shoulder[1] + 0.06, y) + 0.8 * fbm(x * 9 + 3, y * 9, z * 9, 3);
  w.soft(tinted(stuff(arm, TERRACE.suit, { leather: 0.5, cloth: 0.5 }), (x, y, z, o) => { stain(o, TERRACE.deep, 0.7 * ease(0.05, 0.5, -fbm(x * 5, y * 5, z * 5 + 4, 3))); stain(o, TERRACE.salt, 0.9 * ease(0.2, 0.62, salty(x, y, z))); }), 1300, 0.0066);
  const crust = cover(b, 0.034, both(sleeve(seam + 0.01, cuff - 0.03), flank(1), above(m.chest[1] - 0.1), field((x, y, z) => (0.55 - salty(x, y, z)) * 0.08, EVERYWHERE)), { drape: 0.035, loose: x => 0.006 + bulge(abs(x), m.elbow[0] + 0.02, 0.09, 0.009), relief: (x, y, z) => 0.011 * facets(x * 46, y * 46, z * 46) });
  w.soft(stuff(crust, '#f3efe4', { snow: 0.75, salt: 0.25 }), 520, 0.006);
  w.soft(brass(cover(b, 0.044, both(sleeve(cuff - 0.016, cuff + 0.006), flank(1)), { drape: 0.03, round: 0.005 }), TERRACE.brass), 260, 0.0054);
  graft(b, w, 1, seam - 0.006, 0.047);
  bucket(b, w, { left: '#5f6d66', right: '#c9a034', wide: 0.99, lamp: 1 });
  seat(b, w, suit);
  const straps = new Pieces(b), belted = cover(b, 0.045, band(belt - 0.022, belt + 0.022), { drape: 0.04 });
  w.soft(dye(belted, 'leather', '#322d28'), 420, 0.0068);
  for (const s of SIDES) { const l = sling(suit, [{ x: s * 0.13, y: m.waist[1] + 0.01, side: s * 40 }, { x: s * 0.075, y: m.chest[1] + 0.01 }, { x: s * 0.085, y: m.shoulder[1] - 0.03, turn: 14 }, { x: s * 0.1, y: m.shoulder[1] - 0.05, z: m.neck[2] + 0.02, turn: 88 }, { x: s * 0.095, y: m.shoulder[1] - 0.05, turn: 160 }]); straps.strap(l.on, l.long, 0.038, 0.007); }
  const buckleAt = meet(suit, [0, m.chest[1] - 0.015, 0.4], [0, 0, -1]), across = sling(suit, [{ x: -0.07, y: m.chest[1] - 0.012 }, { x: 0.07, y: m.chest[1] - 0.012 }]);
  straps.strap(across.on, across.long, 0.026, 0.0065);
  w.hard('spine_03', pin(union(battered(box(0.028, 0.024, 0.0075, 0.005), '#b5392c', 0.35), metal(move(turn(cyl(0.013, 0.004, 0.0015), 90), 0, 0, 0.0075), SCRAP.bare)), buckleAt, { lift: 0.012 }), 170, 0.0036, true);
  const on = (a: number, y: number): Spot => { const c = a * RAD; return meet(belted, [sin(c) * 0.45, y, cos(c) * 0.45], [-sin(c), 0, -cos(c)]); };
  w.hard('pelvis', union(pin(battered(box(0.036, 0.036, 0.018, 0.007), '#8f4a32', 0.3), on(-44, belt - 0.018), { lift: 0.018 }), pin(battered(box(0.03, 0.042, 0.017, 0.007), '#5d6a5a', 0.3), on(52, belt - 0.024), { lift: 0.018 }), pin(metal(union(torusAt(0.026, 0.006), move(torusAt(0.0215, 0.0052), 0.012, -0.034, 0.006), move(torusAt(0.017, 0.0046), -0.008, -0.062, 0.008)), SCRAP.steel), on(16, belt - 0.035), { lift: 0.012 })), 760, 0.0044, true);
  w.hard('hand_r', gripped(b, union(...hotHook(0.95)), 0.94), 860, 0.0044, true);
  const fringe: Lock[] = [
    ...row(6, (t, i): Lock => ({ from: [mix(-0.02, 0.055, t), 0.195, 0.079], way: [mix(-0.9, -0.2, t), -0.5, 0.3], long: 0.075 + 0.012 * (i % 2), wide: 0.0098, rise: 0.006, end: 0.009, fall: 0.4, flat: 1.4 })),
    ...SIDES.map((s): Lock => ({ from: [s * 0.068, 0.14, 0.055], way: [s * 0.1, -1, 0.1], long: 0.1, wide: 0.0082, rise: 0.004, end: 0.008, fall: 0.3, free: 0.6, flat: 1.4 })),
  ];
  w.layers.push(groomed(b, { thick: 0.005, brow: 0.174 }, fringe, { tris: 720 }));
  // grease across one cheek
  const grease = new Pieces(b), h = skull(b);
  for (const [x, y, a] of [[0.044, 0.058, -18], [0.052, 0.046, -14]] as const) grease.strip((u, v) => { const px = x + (u - 0.5) * 0.034, py = y + (px - x) * Math.tan(a * RAD) + (v - 0.5) * 0.0085 * (1 - 0.6 * abs(u - 0.4)), q = meet(b.shape, h.out([px, py, 0.2]), h.way([0, 0, -1])); return q; }, 5, 1, 0.0012);
  return {
    body: b, layers: w.layers,
    parts: [
      ...head(b, { from: m.neck[1] - 0.01, age: 0.15, covered: true, brow: 0.9 }), hands(b, '#4a4038', 0.006), straps.part('leather', '#8a2f28'), grease.part('skin', '#33291f'),
      ...patches,
    ],
    look: { 1: '#94603f', 2: '#8a3f22', 6: '#8a7a3a' },
  };
}
const torusAt = (R: number, r: number): Shape => turn(torus(R, r), 90);
/** A hook with a hot inner edge, for pulling cable out of walls while cutting it. */
function hotHook(k: number): Shape[] {
  const c = (x: number, z: number): P3 => [x * k, 0, z * k], arc = (r: number, from: number, to: number) => row(17, t => { const a = mix(from, to, t) * RAD; return c(-0.47 - r * sin(a), 0.012 - r * cos(a)); });
  return [
    battered(limb(c(0.13, 0.05), c(-0.4, 0.045), 0.0125 * k), '#7f8a86', 0.3), dye(limb(c(0.05, 0.045), c(-0.055, 0.045), 0.0165 * k), 'leather', '#2b2c2f'), battered(limb(c(-0.16, 0.045), c(-0.24, 0.045), 0.021 * k), SCRAP.rust, 0.3),
    battered(rope(arc(0.092, 160, -118), 0.0125 * k), SCRAP.steel, 0.2), lit(rope(arc(0.0775, 138, -108), 0.0062 * k), SCRAP.heat, 1), battered(move(turn(cyl(0.022 * k, 0.015 * k, 0.004), 90), -0.405 * k, 0, 0.05 * k), SCRAP.yellow, 0.3), brass(limb(c(0.13, 0.05), c(0.155, 0.051), 0.0175 * k)),
  ].map(s => move(s, 0, 0, -0.045 * k));
}
/** The seat of a pilot: a shell with cushions that have taken somebody's shape. */
function seat(b: Figure, w: Outfit, suit: Shape): void {
  const m = marks(b), q = meet(suit, [0, m.chest[1] - 0.04, -0.5], [0, 0, 1]), y0 = m.chest[1] + 0.02, z0 = q.at[2] - 0.028;
  const back = blend(0.02, box(0.155, 0.225, 0.022, 0.03), move(box(0.075, 0.075, 0.021, 0.028), 0, 0.27, -0.004), move(turn(box(0.15, 0.024, 0.09, 0.02), -14), 0, -0.235, -0.075), ...SIDES.map(s => move(turn(box(0.022, 0.19, 0.045, 0.018), 0, s * -18, 0), s * 0.15, -0.01, -0.028)));
  w.hard('spine_03', move(battered(back, '#8f9692', 0.4), 0, y0, z0), 1300, 0.007, true);
  // it is carried with the cushions outwards, so they are what one sees
  const cushion = (x: number, y: number, hx: number, hy: number, z: number): Shape => move(blend(0.004, box(hx, hy, 0.017, 0.014)), x, y, z), soft = union(cushion(0, 0.115, 0.108, 0.058, -0.034), cushion(0, -0.008, 0.108, 0.058, -0.036), cushion(0, -0.128, 0.105, 0.055, -0.034), cushion(0, 0.275, 0.06, 0.052, -0.034), move(turn(box(0.118, 0.017, 0.066, 0.014), -14), 0, -0.202, -0.095));
  w.hard('spine_03', tinted(move(stuff(soft, '#a5472f', { leather: 0.85, glassy: 0.15 }), 0, y0, z0), (x, y, z, o) => stain(o, '#5a2c22', 0.7 * ease(0.05, 0.5, fbm(x * 9, y * 9, z * 9, 3)))), 1200, 0.0062, true);
  // the belts of the seat hang loose, and one lamp in the headrest still works
  const strapsOf = SIDES.map(s => dye(rope(curve([[s * 0.075, y0 + 0.19, z0 - 0.055], [s * 0.105, y0 + 0.06, z0 - 0.064], [s * 0.085, y0 - 0.1, z0 - 0.066], [s * 0.115, y0 - 0.25, z0 - 0.12], [s * 0.12, y0 - 0.36, z0 - 0.125]], 4), 0.0095), 'cloth', '#c9b98f'));
  w.hard('spine_03', union(...strapsOf, ...SIDES.map(s => metal(move(box(0.013, 0.019, 0.005, 0.002), s * 0.12, y0 - 0.375, z0 - 0.126), SCRAP.bare)), lit(move(sphere(0.008), 0.034, y0 + 0.315, z0 - 0.05), '#8fe3c2', 0.8)), 620, 0.0052, true);
}

// ==== 5. the list =========================================================================================================
export const models: Person[] = [
  somebody('folk_wake', speaker), somebody('folk_wake_2', shipwright), somebody('folk_smith', smith), somebody('folk_soldier', sergeant), somebody('folk_saltmother', saltmother), somebody('folk_handfast', climber), somebody('folk_shepherd', rider), somebody('folk_quittance', forger), somebody('folk_quittance_2', quartermaster),
  somebody('foe_salvor', wrecker), somebody('foe_salvor_2', apprentice),
];
