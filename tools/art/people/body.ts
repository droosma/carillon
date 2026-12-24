// A human body to sculpt clothes on. It starts from the free base bodies (Quaternius, CC0), gets the build we want, and becomes three things:
// a shape for the sculpting kit, a source of bone weights for everything that lies on it, and the bare parts themselves (head, hands, eyes).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { BONES, PARENT } from '../../../src/view/bones.ts';
import { field, paint, type Shape, type V3 } from '../sdf.ts';
import { inv, ourName, restPose, Source, turn, type P, type Q } from './gltf.ts';

export type Base = 'male' | 'female';
/** How somebody is built. Everything is a factor of the base body, 1 is unchanged. */
export interface Build {
  base: Base;
  /** Height in metres, bare feet to crown. */
  tall?: number;
  /** A little larger than life, so that faces and hands can be read from far away. */
  head?: number; hands?: number; feet?: number;
  shoulders?: number; hips?: number;
  /** Thickness of the trunk and of the limbs. */
  trunk?: number; limbs?: number;
  arms?: number; legs?: number; neck?: number;
}
/** A loose piece of mesh in rest pose. Weights are four bones and four shares for each point. */
export interface Skin { pos: Float32Array; nor: Float32Array; uv: Float32Array; idx: Uint32Array; joint: Uint8Array; share: Float32Array }

const dir = new URL('../source/', import.meta.url).pathname;
const HANDS = new Set(BONES.map((b, i) => (/^(hand|thumb|index|middle|ring|pinky)_/.test(b) ? i : -1)).filter(i => i >= 0));

/** Read one part of a source file with its weights in our own bones. Bones we do not have give their share to the nearest one we do. */
function readSkin(src: Source, mesh: number, prim: number): Skin {
  const p = src.doc.meshes[mesh].primitives[prim], a = p.attributes, pos = src.read(a.POSITION), J = src.read(a.JOINTS_0), W = src.read(a.WEIGHTS_0), n = pos.length / 3;
  const names = src.doc.skins[0].joints.map(j => src.doc.nodes[j].name!), up = new Map<string, string>();
  for (const node of src.doc.nodes) for (const c of node.children ?? []) up.set(src.doc.nodes[c].name!, node.name!);
  const own = names.map(name => { let k: string | undefined = name; while (k && !BONES.includes(ourName(k))) k = up.get(k); return Math.max(0, BONES.indexOf(ourName(k ?? 'pelvis'))); });
  const joint = new Uint8Array(n * 4), share = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let k = 0; k < 4; k++) { joint[i * 4 + k] = own[J[i * 4 + k]]; share[i * 4 + k] = W[i * 4 + k]; sum += W[i * 4 + k]; }
    for (let k = 0; k < 4; k++) share[i * 4 + k] /= sum || 1;
  }
  return { pos, nor: src.read(a.NORMAL), uv: src.read(a.TEXCOORD_0), idx: Uint32Array.from(src.read(p.indices)), joint, share };
}
const sources = new Map<Base, { skin: Skin; eyes: Skin; brows: Skin; rest: { p: P; q: Q }[] }>();
function source(base: Base): { skin: Skin; eyes: Skin; brows: Skin; rest: { p: P; q: Q }[] } {
  const had = sources.get(base); if (had) return had;
  const src = new Source(`${dir}body/Superhero_${base === 'male' ? 'Male' : 'Female'}_FullBody.gltf`), rest = restPose(src), part = (test: RegExp): Skin => {
    for (const [m, mesh] of src.doc.meshes.entries()) for (const [p, prim] of mesh.primitives.entries()) if (test.test(src.doc.materials[prim.material!].name ?? '')) return readSkin(src, m, p);
    throw new Error(`the ${base} body has no ${test}`);
  };
  const made = { skin: part(/Superhero/), eyes: part(/Eye/), brows: part(/Hair/), rest: BONES.map(b => { const r = rest.get(b)!; return { p: r.p, q: r.q }; }) };
  sources.set(base, made); return made;
}
/** Hair from the same source, fitted to the same head. */
export function hairSource(name: string): Skin { return readSkin(new Source(`${dir}hair/${name}.gltf`), 0, 0); }

const CELL = 0.006, BAND = 0.03;
interface Grid { lo: P; n: [number, number, number]; d: Float32Array }

export class Body {
  readonly build: Required<Build>;
  /** Where every bone begins, in metres, rest pose. */
  readonly joints: P[];
  readonly skin: Skin; readonly eyes: Skin; readonly brows: Skin;
  private readonly scale: P[]; private readonly rest: { p: P; q: Q }[]; private readonly all: number; private readonly drop: number;
  private grid: Grid | null = null; private readonly near = new Map<number, number[]>();
  constructor(build: Build, bend?: (p: P, base: Base) => P) {
    const b = (this.build = { tall: build.base === 'male' ? 1.8 : 1.7, head: 1.13, hands: 1.08, feet: 1.06, shoulders: 1, hips: 1, trunk: 1, limbs: 1, arms: 1, legs: 1, neck: 1, ...build }), src = source(b.base); this.rest = src.rest;
    this.scale = BONES.map((name): P => {
      if (name === 'Head') return [b.head, b.head, b.head]; if (name === 'neck_01') return [b.neck, 1, b.neck];
      if (HANDS.has(BONES.indexOf(name))) return [b.hands, b.hands, b.hands]; if (/^(foot|ball)/.test(name)) return [b.feet, b.feet, b.feet];
      if (/^(upperarm|lowerarm)/.test(name)) return [b.limbs, b.arms, b.limbs]; if (/^(thigh|calf)/.test(name)) return [b.limbs, b.legs, b.limbs];
      if (name === 'pelvis') return [b.hips, 1, b.trunk]; if (name === 'spine_03') return [b.shoulders, 1, b.trunk]; if (name.startsWith('spine')) return [(b.hips + b.shoulders) / 2 * b.trunk, 1, b.trunk]; return [1, 1, 1];
    });
    const at: P[] = []; BONES.forEach((_, i) => { const up = PARENT[i]; at.push(up < 0 ? [...this.rest[i].p] : add(at[up], this.stretch(up, sub(this.rest[i].p, this.rest[up].p)))); });
    const move = (s: Skin): Skin => { const pos = new Float32Array(s.pos.length); for (let i = 0; i < pos.length; i += 3) { let v: P = [s.pos[i], s.pos[i + 1], s.pos[i + 2]]; if (bend) v = bend(v, b.base); const k = (i / 3) * 4, o: P = [0, 0, 0]; for (let q = 0; q < 4; q++) { const w = s.share[k + q]; if (!w) continue; const j = s.joint[k + q], r = add(at[j], this.stretch(j, sub(v, this.rest[j].p))); for (let c = 0; c < 3; c++) o[c] += r[c] * w; } pos.set(o, i); } return { ...s, pos }; };
    const skin = move(src.skin); let lo = 9, hi = -9; for (let i = 1; i < skin.pos.length; i += 3) { lo = Math.min(lo, skin.pos[i]); hi = Math.max(hi, skin.pos[i]); }
    this.all = b.tall / (hi - lo); this.drop = lo; const settle = (s: Skin): Skin => { for (let i = 0; i < s.pos.length; i += 3) s.pos.set(this.settle([s.pos[i], s.pos[i + 1], s.pos[i + 2]]), i); return { ...s, nor: normals(s) }; };
    this.skin = settle(skin); this.eyes = settle(move(src.eyes)); this.brows = settle(move(src.brows)); this.joints = at.map(p => this.settle(p));
    for (let i = 0; i < this.skin.pos.length / 3; i++) { const k = this.key(this.skin.pos[i * 3], this.skin.pos[i * 3 + 1], this.skin.pos[i * 3 + 2]); let l = this.near.get(k); if (!l) this.near.set(k, (l = [])); l.push(i); }
  }
  private settle(p: P): P { return [p[0] * this.all, (p[1] - this.drop) * this.all, p[2] * this.all]; }
  /** Scale a vector along the axes of one bone. */
  private stretch(j: number, v: P): P { const s = this.scale[j]; if (s[0] === 1 && s[1] === 1 && s[2] === 1) return v; const q = this.rest[j].q, l = turn(inv(q), v); return turn(q, [l[0] * s[0], l[1] * s[1], l[2] * s[2]]); }
  /** Bring a piece from the source, hair for example, on to this body. */
  fit(s: Skin, bend?: (p: P, base: Base) => P): Skin { const pos = new Float32Array(s.pos.length); for (let i = 0; i < pos.length; i += 3) { let v: P = [s.pos[i], s.pos[i + 1], s.pos[i + 2]]; if (bend) v = bend(v, this.build.base); const k = (i / 3) * 4, o: P = [0, 0, 0]; for (let q = 0; q < 4; q++) { const w = s.share[k + q]; if (!w) continue; const j = s.joint[k + q], r = add(this.unsettled(j), this.stretch(j, sub(v, this.rest[j].p))); for (let c = 0; c < 3; c++) o[c] += r[c] * w; } pos.set(this.settle(o), i); } const out = { ...s, pos }; return { ...out, nor: normals(out) }; }
  private unsettled(j: number): P { const p = this.joints[j]; return [p[0] / this.all, p[1] / this.all + this.drop, p[2] / this.all]; }
  joint(name: string): P { return this.joints[BONES.indexOf(name)]; }

  // ---- as a shape -----------------------------------------------------------------------------------------------------------------
  private key(x: number, y: number, z: number): number { return (Math.floor(x / 0.03) + 64) * 1048576 + (Math.floor(y / 0.03) + 64) * 1024 + Math.floor(z / 0.03) + 64; }
  /** Distance to the bare skin, negative inside. */
  readonly distance = (x: number, y: number, z: number): number => {
    const g = (this.grid ??= this.sample()), [nx, ny, nz] = g.n, u = (x - g.lo[0]) / CELL, v = (y - g.lo[1]) / CELL, w = (z - g.lo[2]) / CELL, cu = Math.max(0, Math.min(nx - 1.001, u)), cv = Math.max(0, Math.min(ny - 1.001, v)), cw = Math.max(0, Math.min(nz - 1.001, w)), i = Math.floor(cu), j = Math.floor(cv), k = Math.floor(cw), a = cu - i, b = cv - j, c = cw - k, o = (k * ny + j) * nx + i, d = g.d, X = nx, Z = nx * ny;
    const at = ((d[o] * (1 - a) + d[o + 1] * a) * (1 - b) + (d[o + X] * (1 - a) + d[o + X + 1] * a) * b) * (1 - c) + ((d[o + Z] * (1 - a) + d[o + Z + 1] * a) * (1 - b) + (d[o + Z + X] * (1 - a) + d[o + Z + X + 1] * a) * b) * c;
    const out = Math.hypot(u - cu, v - cv, w - cw) * CELL; return out > 0 ? Math.max(at, 0) + out : at;
  };
  readonly shape: Shape = paint(field((x, y, z) => this.distance(x, y, z), [0, 0.9, 0, 1.35]), 'skin', '#ffffff', { slot: 1, vary: 0 });
  private sample(): Grid {
    const s = this.skin, lo: P = [9, 9, 9], hi: P = [-9, -9, -9]; for (let i = 0; i < s.pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], s.pos[i]); hi[i % 3] = Math.max(hi[i % 3], s.pos[i]); }
    for (let k = 0; k < 3; k++) { lo[k] -= 0.075; hi[k] += 0.075; } const n = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / CELL) + 1) as [number, number, number], file = `.cache/body/${createHash('sha1').update(Buffer.from(s.pos.buffer)).update(`${CELL} ${BAND} 3`).digest('hex')}.f32`;
    if (existsSync(file)) { const b = readFileSync(file); return { lo, n, d: new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)) }; }
    const d = distances(s, lo, n); mkdirSync('.cache/body', { recursive: true }); writeFileSync(file, Buffer.from(d.buffer)); return { lo, n, d };
  }

  // ---- as a source of weights ------------------------------------------------------------------------------------------------------
  /** Which bones move a point that lies on the body or hangs near it: a soft average of the skin below. Four bones, shares add up to 255. */
  weigh(p: V3): { joint: number[]; share: number[] } {
    let best = 1e9; const list: [number, number][] = [], cell = [Math.floor(p[0] / 0.03), Math.floor(p[1] / 0.03), Math.floor(p[2] / 0.03)];
    for (let r = 0; r < 14; r++) { // look farther and farther out until the skin has been found, and one ring more
      for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) for (let z = -r; z <= r; z++) { if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) !== r) continue; for (const i of this.near.get((cell[0] + x + 64) * 1048576 + (cell[1] + y + 64) * 1024 + cell[2] + z + 64) ?? []) { const e = Math.hypot(this.skin.pos[i * 3] - p[0], this.skin.pos[i * 3 + 1] - p[1], this.skin.pos[i * 3 + 2] - p[2]); list.push([e, i]); if (e < best) best = e; } }
      if (best < r * 0.03) break;
    }
    const sum = new Map<number, number>(), soft = 0.011 + best * 0.45; for (const [e, i] of list) { const w = Math.exp(-(((e - best) / soft) ** 2)); if (w < 0.004) continue; for (let k = 0; k < 4; k++) { const v = this.skin.share[i * 4 + k]; if (v) sum.set(this.skin.joint[i * 4 + k], (sum.get(this.skin.joint[i * 4 + k]) ?? 0) + v * w); } }
    return top(sum);
  }
}
/** The four strongest bones, as bytes. */
export function top(sum: Map<number, number>): { joint: number[]; share: number[] } {
  const four = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4), all = four.reduce((n, [, v]) => n + v, 0) || 1, joint = four.map(([j]) => j), share = four.map(([, v]) => Math.round((v / all) * 255));
  while (joint.length < 4) { joint.push(0); share.push(0); } share[0] += 255 - share.reduce((n, v) => n + v, 0); return { joint, share };
}
const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** Smooth normals; points in the same place share them, so that seams do not show. */
export function normals(s: Pick<Skin, 'pos' | 'idx'>): Float32Array {
  const { pos, idx } = s, sum = new Map<string, P>(), id = (i: number) => `${Math.round(pos[i * 3] * 20000)},${Math.round(pos[i * 3 + 1] * 20000)},${Math.round(pos[i * 3 + 2] * 20000)}`, ids = Array.from({ length: pos.length / 3 }, (_, i) => id(i));
  for (let t = 0; t < idx.length; t += 3) { const v = [0, 1, 2].map(k => [pos[idx[t + k] * 3], pos[idx[t + k] * 3 + 1], pos[idx[t + k] * 3 + 2]] as P), a = sub(v[1], v[0]), b = sub(v[2], v[0]), n: P = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; for (let k = 0; k < 3; k++) { const e = ids[idx[t + k]], had = sum.get(e); sum.set(e, had ? add(had, n) : n); } }
  const out = new Float32Array(pos.length); ids.forEach((e, i) => { const n = sum.get(e) ?? [0, 1, 0], l = Math.hypot(...n) || 1; out.set([n[0] / l, n[1] / l, n[2] / l], i * 3); }); return out;
}

/** Signed distance on a grid: exact near the skin, then carried outwards and inwards. */
function distances(s: Skin, lo: P, n: [number, number, number]): Float32Array {
  const [nx, ny, nz] = n, d = new Float32Array(nx * ny * nz).fill(9), nor = s.nor, { pos, idx } = s, sharp = new Map<string, P>(), face: P[] = [], id = (i: number) => `${Math.round(pos[i * 3] * 20000)},${Math.round(pos[i * 3 + 1] * 20000)},${Math.round(pos[i * 3 + 2] * 20000)}`;
  const edge = (a: number, b: number) => { const p = id(a), q = id(b); return p < q ? `${p}|${q}` : `${q}|${p}`; }, V = (i: number): P => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (let t = 0; t < idx.length; t += 3) { const [A, B, C] = [V(idx[t]), V(idx[t + 1]), V(idx[t + 2])], a = sub(B, A), b = sub(C, A), f: P = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...f) || 1, u: P = [f[0] / l, f[1] / l, f[2] / l]; face.push(u); for (const [p, q] of [[0, 1], [1, 2], [2, 0]]) { const e = edge(idx[t + p], idx[t + q]), had = sharp.get(e); sharp.set(e, had ? add(had, u) : u); } }
  for (let t = 0; t < idx.length; t += 3) {
    const [ia, ib, ic] = [idx[t], idx[t + 1], idx[t + 2]], A = V(ia), B = V(ib), C = V(ic), ab = sub(B, A), ac = sub(C, A), F = face[t / 3], from = [0, 1, 2].map(k => Math.max(0, Math.floor((Math.min(A[k], B[k], C[k]) - BAND - lo[k]) / CELL))), to = [0, 1, 2].map(k => Math.min(n[k] - 1, Math.ceil((Math.max(A[k], B[k], C[k]) + BAND - lo[k]) / CELL)));
    const eab = sharp.get(edge(ia, ib))!, ebc = sharp.get(edge(ib, ic))!, eca = sharp.get(edge(ic, ia))!, na: P = [nor[ia * 3], nor[ia * 3 + 1], nor[ia * 3 + 2]], nb: P = [nor[ib * 3], nor[ib * 3 + 1], nor[ib * 3 + 2]], nc: P = [nor[ic * 3], nor[ic * 3 + 1], nor[ic * 3 + 2]];
    for (let k = from[2]; k <= to[2]; k++) for (let j = from[1]; j <= to[1]; j++) for (let i = from[0]; i <= to[0]; i++) {
      const p: P = [lo[0] + i * CELL, lo[1] + j * CELL, lo[2] + k * CELL], ap = sub(p, A), d1 = dot(ab, ap), d2 = dot(ac, ap); let v = 0, w = 0, m: P = F; // closest point, after Ericson
      if (d1 <= 0 && d2 <= 0) m = na; else {
        const bp = sub(p, B), d3 = dot(ab, bp), d4 = dot(ac, bp), cp = sub(p, C), d5 = dot(ab, cp), d6 = dot(ac, cp), vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
        if (d3 >= 0 && d4 <= d3) { v = 1; m = nb; } else if (d6 >= 0 && d5 <= d6) { w = 1; m = nc; } else if (vc <= 0 && d1 >= 0 && d3 <= 0) { v = d1 / (d1 - d3); m = eab; } else if (vb <= 0 && d2 >= 0 && d6 <= 0) { w = d2 / (d2 - d6); m = eca; } else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { w = (d4 - d3) / (d4 - d3 + (d5 - d6)); v = 1 - w; m = ebc; } else { const q = 1 / (va + vb + vc); v = vb * q; w = vc * q; }
      }
      const x = ap[0] - ab[0] * v - ac[0] * w, y = ap[1] - ab[1] * v - ac[1] * w, z = ap[2] - ab[2] * v - ac[2] * w, e = Math.sqrt(x * x + y * y + z * z), o = (k * ny + j) * nx + i; if (e < Math.abs(d[o])) d[o] = x * m[0] + y * m[1] + z * m[2] < 0 ? -e : e;
    }
  }
  // what the outside can reach is outside; the rest is inside
  const far = new Uint8Array(d.length), todo = [0]; far[0] = 1; while (todo.length) { const o = todo.pop()!, i = o % nx, j = Math.floor(o / nx) % ny, k = Math.floor(o / (nx * ny)); for (const [a, q] of [[i > 0, o - 1], [i < nx - 1, o + 1], [j > 0, o - nx], [j < ny - 1, o + nx], [k > 0, o - nx * ny], [k < nz - 1, o + nx * ny]] as [boolean, number][]) if (a && !far[q] && d[q] > 0) { far[q] = 1; todo.push(q); } }
  const known = new Uint8Array(d.length), mag = new Float32Array(d.length); for (let o = 0; o < d.length; o++) { known[o] = Math.abs(d[o]) < BAND * 0.95 ? 1 : 0; mag[o] = known[o] ? Math.abs(d[o]) : 9; if (known[o] && d[o] > 0 && !far[o] && d[o] > CELL * 2) known[o] = 1; }
  for (let pass = 0; pass < 8; pass++) { const [x0, x1, dx] = pass & 1 ? [nx - 1, -1, -1] : [0, nx, 1], [y0, y1, dy] = pass & 2 ? [ny - 1, -1, -1] : [0, ny, 1], [z0, z1, dz] = pass & 4 ? [nz - 1, -1, -1] : [0, nz, 1];
    for (let k = z0; k !== z1; k += dz) for (let j = y0; j !== y1; j += dy) for (let i = x0; i !== x1; i += dx) { const o = (k * ny + j) * nx + i; if (known[o]) continue; const a = Math.min(i > 0 ? mag[o - 1] : 9, i < nx - 1 ? mag[o + 1] : 9), b = Math.min(j > 0 ? mag[o - nx] : 9, j < ny - 1 ? mag[o + nx] : 9), c = Math.min(k > 0 ? mag[o - nx * ny] : 9, k < nz - 1 ? mag[o + nx * ny] : 9), [p, q, r] = a < b ? (b < c ? [a, b, c] : a < c ? [a, c, b] : [c, a, b]) : a < c ? [b, a, c].sort((x, y) => x - y) : [a, b, c].sort((x, y) => x - y);
      let e = p + CELL; if (e > q) { e = (p + q + Math.sqrt(Math.max(0, 2 * CELL * CELL - (p - q) ** 2))) / 2; if (e > r) { const s3 = p + q + r; e = (s3 + Math.sqrt(Math.max(0, s3 * s3 - 3 * (p * p + q * q + r * r - CELL * CELL)))) / 3; } } if (e < mag[o]) mag[o] = e; } }
  for (let o = 0; o < d.length; o++) d[o] = known[o] ? d[o] : far[o] ? mag[o] : -mag[o]; return d;
}
export type { P, Q };
