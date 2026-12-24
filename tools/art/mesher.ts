// Turns a shape into a mesh: surface nets for smooth rounded forms, simplified, then every vertex gets colour,
// surface weights, soft shadowing (AO) and worn edges baked in, all read from the distance function itself.
import { MeshoptSimplifier } from 'meshoptimizer';
import { newMat, noise, type Mat, type Shape, type V3 } from './sdf.ts';
import { SURFACES, type Surface } from './surfaces.ts';

export interface Cap { surface: Surface; color: string; from: number; to: number; ragged?: number; below?: number; above?: number }
export interface Model {
  name: string;
  shape: Shape;
  /** Box to mesh, min and max corner. Leave out to use the shape's own bounds. */
  bounds?: [V3, V3];
  /** Voxel size. Smaller is finer and slower. */
  res: number;
  /** Triangle target after simplifying. */
  tris: number;
  /** Cover upward-facing parts with something: snow on ledges, moss on rock. from/to are how upward (0 side, 1 flat). */
  caps?: Cap[];
  /** Reach of the soft shadowing, in units. */
  aoReach?: number;
  /** Strength of light worn edges and dark creases. */
  wear?: number;
  /** Bake the height of the ground too, so things can be stood on this model at runtime. For tiles. */
  walk?: boolean;
  /** Last word on any vertex. n points outward; ao is 1 in the open, 0 in crevices; edge is 1 on sharp ridges, -1 in creases. */
  finish?: (p: V3, n: V3, o: Mat, ao: number, edge: number) => void;
}
/** Bytes per vertex: position 3xi16 + pad, normal 3xi8 + ao, tint 3xu8 + glow, weights 4xu8, palette 4xu8, extra (lamp, sway, slot, edge). */
export interface Baked { name: string; verts: number; tris: number; scale: number; center: V3; min: V3; max: V3; vertex: Uint8Array; index: Uint16Array | Uint32Array; /** GROUND x GROUND heights over -0.9..0.9, in thousandths. */ ground?: Int16Array }
export const GROUND = 37;

const DIRS: V3[] = Array.from({ length: 20 }, (_, i) => { const y = 1 - (i + 0.5) / 20, a = i * 2.399963, r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r]; });

/** Smallest box that holds the shape, found by a coarse sweep of its bounding sphere. */
function tight(s: Shape): [V3, V3] {
  const [cx, cy, cz, r] = s.b, N = 44, h = (2 * r) / N, lo: V3 = [1e9, 1e9, 1e9], hi: V3 = [-1e9, -1e9, -1e9];
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) for (let k = 0; k <= N; k++) {
    const p: V3 = [cx - r + i * h, cy - r + j * h, cz - r + k * h]; if (s.d(...p) > h * 0.9) continue;
    for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - h); hi[a] = Math.max(hi[a], p[a] + h); }
  }
  return lo[0] > hi[0] ? [[cx - r, cy - r, cz - r], [cx + r, cy + r, cz + r]] : [lo, hi];
}

/** Does this shape have lamps, glow or recolourable parts at all? */
function hasHard(s: Shape, p: Float32Array): boolean { const t = newMat(); for (let i = 0; i < p.length; i += 3) { s.m(p[i], p[i + 1], p[i + 2], t); if (t.lamp > 0.05 || t.slot > 0 || t.glow > 0.35) return true; } return false; }
export async function bake(model: Model): Promise<Baked> {
  await MeshoptSimplifier.ready;
  const { shape, res } = model, S = shape.d, pad = res * 2;
  const [lo, hi] = model.bounds ?? tight(shape);
  const n = [0, 1, 2].map(i => Math.max(4, Math.ceil((hi[i] - lo[i] + pad * 2) / res) + 1)) as V3, o: V3 = [lo[0] - pad, lo[1] - pad, lo[2] - pad];
  if (n[0] * n[1] * n[2] > 24e6) throw new Error(`${model.name}: grid ${n.join('x')} is too fine, raise res`);
  // -- sample, skipping blocks that are clearly all inside or all outside
  const [nx, ny, nz] = n, F = new Float32Array(nx * ny * nz), at = (x: number, y: number, z: number) => (z * ny + y) * nx + x, B = 5, reach = res * B * 0.87 * 1.6 + 0.02;
  for (let z = 0; z < nz; z += B) for (let y = 0; y < ny; y += B) for (let x = 0; x < nx; x += B) {
    const X = Math.min(x + B, nx), Y = Math.min(y + B, ny), Z = Math.min(z + B, nz), m = S(o[0] + (x + (B - 1) / 2) * res, o[1] + (y + (B - 1) / 2) * res, o[2] + (z + (B - 1) / 2) * res), far = Math.abs(m) > reach;
    for (let k = z; k < Z; k++) for (let j = y; j < Y; j++) for (let i = x; i < X; i++) F[at(i, j, k)] = far ? m : S(o[0] + i * res, o[1] + j * res, o[2] + k * res);
  }
  // -- surface nets
  const cell = new Int32Array(nx * ny * nz).fill(-1), P: number[] = [], I: number[] = [];
  const C = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const v = [F[at(x, y, z)], F[at(x + 1, y, z)], F[at(x, y + 1, z)], F[at(x + 1, y + 1, z)], F[at(x, y, z + 1)], F[at(x + 1, y, z + 1)], F[at(x, y + 1, z + 1)], F[at(x + 1, y + 1, z + 1)]];
    let neg = 0; for (const q of v) if (q < 0) neg++; if (neg === 0 || neg === 8) continue;
    let sx = 0, sy = 0, sz = 0, c = 0;
    for (const [p, q] of C) if (v[p] < 0 !== v[q] < 0) { const t = v[p] / (v[p] - v[q]); sx += (p & 1) + t * ((q & 1) - (p & 1)); sy += ((p >> 1) & 1) + t * (((q >> 1) & 1) - ((p >> 1) & 1)); sz += (p >> 2) + t * ((q >> 2) - (p >> 2)); c++; }
    cell[at(x, y, z)] = P.length / 3; P.push(o[0] + (x + sx / c) * res, o[1] + (y + sy / c) * res, o[2] + (z + sz / c) * res);
  }
  const quad = (a: number, b2: number, c: number, d: number, flip: boolean) => { if (a < 0 || b2 < 0 || c < 0 || d < 0) return; flip ? I.push(a, c, b2, b2, c, d) : I.push(a, b2, c, b2, d, c); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const f = F[at(x, y, z)] < 0;
    if (f !== F[at(x + 1, y, z)] < 0) quad(cell[at(x, y - 1, z - 1)], cell[at(x, y, z - 1)], cell[at(x, y - 1, z)], cell[at(x, y, z)], !f);
    if (f !== F[at(x, y + 1, z)] < 0) quad(cell[at(x - 1, y, z - 1)], cell[at(x - 1, y, z)], cell[at(x, y, z - 1)], cell[at(x, y, z)], !f);
    if (f !== F[at(x, y, z + 1)] < 0) quad(cell[at(x - 1, y - 1, z)], cell[at(x, y - 1, z)], cell[at(x - 1, y, z)], cell[at(x, y, z)], !f);
  }
  if (!I.length) throw new Error(`${model.name}: nothing to mesh (empty shape or bounds miss it)`);
  // -- pull vertices onto the true surface, then simplify
  const e = res * 0.35, grad = (x: number, y: number, z: number, h = e): V3 => { const gx = S(x + h, y, z) - S(x - h, y, z), gy = S(x, y + h, z) - S(x, y - h, z), gz = S(x, y, z + h) - S(x, y, z - h), l = Math.hypot(gx, gy, gz) || 1; return [gx / l, gy / l, gz / l]; };
  const pos = new Float32Array(P);
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 2; k++) { const d = S(pos[i], pos[i + 1], pos[i + 2]), g = grad(pos[i], pos[i + 1], pos[i + 2]), s = Math.max(-res * 0.5, Math.min(res * 0.5, d)); pos[i] -= g[0] * s; pos[i + 1] -= g[1] * s; pos[i + 2] -= g[2] * s; }
  let idx: Uint32Array = new Uint32Array(I);
  if (idx.length / 3 > model.tris) { // simplify with colour in mind, so painted borders (windows, trim, lamps) stay crisp
    const nv = pos.length / 3, W = 8, at = new Float32Array(nv * W), t = newMat();
    for (let i = 0; i < nv; i++) { shape.m(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], t); let top = 0; for (let k = 1; k < t.w.length; k++) if (t.w[k] > t.w[top]) top = k; at.set([t.r, t.g, t.b, t.lamp, t.glow, t.slot > 0 ? 0.3 + t.slot * 0.14 : 0, (top % 5) / 5, Math.floor(top / 5) / 5], i * W); }
    idx = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, at, W, [0.5, 0.5, 0.5, 1.2, 1.2, 1.2, 0.35, 0.35], null, model.tris * 3, 0.08, [])[0] as Uint32Array<ArrayBuffer>;
  }
  const [remap, count0] = MeshoptSimplifier.compactMesh(idx); // also rewrites idx in place to the new numbering
  let count = count0, vp = new Float32Array(count * 3); remap.forEach((to, from) => { if (to !== 0xffffffff) vp.set(pos.subarray(from * 3, from * 3 + 3), to * 3); }); const vq = vp, hard: number[] = [], from: number[] = [];
  // -- light and recolourable parts belong to whole triangles, never fading across one: split vertices where they differ
  split: { const t = newMat(), keyOf = (a: number, b2: number, c: number) => { shape.m((vq[a * 3] + vq[b2 * 3] + vq[c * 3]) / 3, (vq[a * 3 + 1] + vq[b2 * 3 + 1] + vq[c * 3 + 1]) / 3, (vq[a * 3 + 2] + vq[b2 * 3 + 2] + vq[c * 3 + 2]) / 3, t); return (t.lamp > 0.5 ? 1 : 0) + (t.glow > 0.35 ? 2 : 0) + t.slot * 4; }, seen = new Map<number, number>(); if (!hasHard(shape, vq)) break split; for (let i = 0; i < idx.length; i += 3) { const k = keyOf(idx[i], idx[i + 1], idx[i + 2]); for (let j = 0; j < 3; j++) { const v = idx[i + j], id = v * 64 + k; let to = seen.get(id); if (to === undefined) { to = hard.length; hard.push(k); from.push(v); seen.set(id, to); } idx[i + j] = to; } } }
  if (hard.length) { count = hard.length; const q = new Float32Array(count * 3); from.forEach((v, i) => q.set(vq.subarray(v * 3, v * 3 + 3), i * 3)); vp = q; }
  // -- dress every vertex
  const mats: Mat[] = [], normals: V3[] = [], used = new Float64Array(SURFACES.length), rA = model.aoReach ?? 0.35, wear = model.wear ?? 1, ao = new Float32Array(count), edge = new Float32Array(count);
  const caps = (model.caps ?? []).map(c => ({ ...c, i: SURFACES.indexOf(c.surface), rgb: [1, 3, 5].map(k => parseInt(c.color.slice(k, k + 2), 16) / 255) }));
  for (let i = 0; i < count; i++) {
    const x = vp[i * 3], y = vp[i * 3 + 1], z = vp[i * 3 + 2], g = grad(x, y, z), wide = grad(x, y, z, res * 1.5), m = newMat(); shape.m(x, y, z, m);
    for (const c of caps) {
      if ((c.below !== undefined && y > c.below) || (c.above !== undefined && y < c.above)) continue;
      const up = wide[1] + (c.ragged ?? 0.25) * noise(x * 5, y * 5 + 3, z * 5), t = Math.max(0, Math.min(1, (up - c.from) / (c.to - c.from))); if (t <= 0) continue;
      const vary = 1 + 0.14 * noise(x * 3.3, y * 3.3, z * 3.3 + 7);
      m.r += (c.rgb[0] * vary - m.r) * t; m.g += (c.rgb[1] * vary - m.g) * t; m.b += (c.rgb[2] * vary - m.b) * t; for (let k = 0; k < m.w.length; k++) m.w[k] *= 1 - t; m.w[c.i] += t; m.lamp *= 1 - t; m.glow *= 1 - t;
    }
    // soft shadow: how crowded is the space around this point
    let occ = 0; const up: V3 = Math.abs(g[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], tx = up[1] * g[2] - up[2] * g[1], ty = up[2] * g[0] - up[0] * g[2], tz = up[0] * g[1] - up[1] * g[0], tl = Math.hypot(tx, ty, tz), T: V3 = [tx / tl, ty / tl, tz / tl], U: V3 = [g[1] * T[2] - g[2] * T[1], g[2] * T[0] - g[0] * T[2], g[0] * T[1] - g[1] * T[0]];
    for (const d of DIRS) { const dx = T[0] * d[0] + g[0] * d[1] + U[0] * d[2], dy = T[1] * d[0] + g[1] * d[1] + U[1] * d[2], dz = T[2] * d[0] + g[2] * d[1] + U[2] * d[2]; let open = 1; for (const h of [0.12, 0.35, 1]) { const s = h * rA; open = Math.min(open, Math.max(0, S(x + dx * s + g[0] * res * 0.5, y + dy * s + g[1] * res * 0.5, z + dz * s + g[2] * res * 0.5) / (s * 0.8))); if (open === 0) break; } occ += (1 - open) * d[1]; }
    ao[i] = Math.max(0.05, 1 - (occ / 10) * 0.95);
    const q = res * 1.2; let lap = 0; for (const [ax, ay, az] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) lap += S(x + ax * q, y + ay * q, z + az * q);
    edge[i] = Math.max(-1, Math.min(1, (lap / q) * 0.55)) * wear;
    if (hard.length) { const k = hard[i]; m.lamp = k & 1; m.glow = k & 2 ? Math.max(m.glow, 0.36) : 0; m.slot = k >> 2; } model.finish?.([x, y, z], g, m, ao[i], edge[i]);
    for (let k = 0; k < m.w.length; k++) used[k] += m.w[k]; mats.push(m); normals.push(g);
  }
  // -- pack
  const pal = [...used.keys()].filter(k => used[k] > 0).sort((p, q) => used[q] - used[p]); if (pal.length > 4) console.warn(`${model.name}: ${pal.length} surfaces, only the 4 most used are kept: ${pal.map(p => SURFACES[p]).join(', ')}`);
  const P4 = [0, 1, 2, 3].map(k => pal[k] ?? pal[0]), mn: V3 = [1e9, 1e9, 1e9], mx: V3 = [-1e9, -1e9, -1e9];
  for (let i = 0; i < count * 3; i++) { mn[i % 3] = Math.min(mn[i % 3], vp[i]); mx[i % 3] = Math.max(mx[i % 3], vp[i]); }
  const center = mn.map((v, i) => (v + mx[i]) / 2) as V3, scale = Math.max(...mx.map((v, i) => v - mn[i])) / 2 || 1, bytes = new Uint8Array(count * 28), dv = new DataView(bytes.buffer), u8 = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let i = 0; i < count; i++) {
    const q = i * 28, m = mats[i], g = normals[i], ed = edge[i], lift = ed > 0 ? 1 + ed * 0.32 : 1 + ed * 0.3;
    for (let k = 0; k < 3; k++) { dv.setInt16(q + k * 2, Math.round(((vp[i * 3 + k] - center[k]) / scale) * 32767), true); dv.setInt8(q + 8 + k, Math.round(g[k] * 127)); }
    bytes[q + 11] = u8(ao[i]); bytes[q + 12] = u8(m.r * lift); bytes[q + 13] = u8(m.g * lift); bytes[q + 14] = u8(m.b * lift); bytes[q + 15] = u8(m.glow);
    let sum = 0; for (let k = 0; k < Math.min(4, pal.length); k++) sum += m.w[pal[k]]; if (sum < 1e-3) { m.w[pal[0]] = 1; sum = 1; } /* its own surface was dropped: borrow the commonest */ for (let k = 0; k < 4; k++) { bytes[q + 16 + k] = k < pal.length ? u8(m.w[pal[k]] / (sum || 1)) : 0; bytes[q + 20 + k] = P4[k]; }
    bytes[q + 24] = u8(m.lamp); bytes[q + 25] = u8(m.sway); bytes[q + 26] = m.slot; bytes[q + 27] = 0;
  }
  let ground: Int16Array | undefined; if (model.walk) { ground = new Int16Array(GROUND * GROUND); for (let j = 0; j < GROUND; j++) for (let i = 0; i < GROUND; i++) { const x = -0.9 + (1.8 * i) / (GROUND - 1), z = -0.9 + (1.8 * j) / (GROUND - 1); let y = 1.2, k = 0; for (; k < 90 && y > -0.6; k++) { const d = S(x, y, z); if (d < 0.0015) break; y -= Math.max(0.002, d * 0.8); } ground[j * GROUND + i] = Math.round(Math.max(-0.6, y) * 1000); } }
  const small = count < 65536 ? Uint16Array.from(idx) : idx;
  return { name: model.name, verts: count, tris: small.length / 3, scale, center, min: mn, max: mx, vertex: bytes, index: small, ground };
}
