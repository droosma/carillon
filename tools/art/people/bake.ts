// Puts a person together: what was sculpted over the body, and the bare parts that show (head, hands, eyes, hair), as one mesh with bone weights.
import { bake, type Baked, type Model } from '../mesher.ts';
import { rgb, type Shape, type V3 } from '../sdf.ts';
import { SURFACES, type Surface } from '../surfaces.ts';
import { bone } from '../../../src/view/bones.ts';
import type { Body, Skin } from './body.ts';

/** One sculpted layer, meshed by itself, so that its edges stay sharp. With `on` it is hard and fixed to that bone; without it, it is cloth and follows the body below. */
export interface Layer { shape: Shape; on?: string; /** Triangles to spend on it. */ tris?: number; res?: number; /** Never drop what lies inside another layer: for things that are open or thin. */ whole?: boolean }
/** A ready-made piece of mesh: skin, hair, eyes. */
export interface Part {
  skin: Skin; surface: Surface; color: string; slot?: number; on?: string;
  /** Colour of one point, if it is not the same everywhere. */ tint?: (p: V3, n: V3, i: number) => V3;
  /** Place on the face picture, 0 to 1; or for an eye, where on the eyeball. */ face?: (i: number) => [number, number];
  /** How far this point moves with the jaw, 0 to 1. */ jaw?: (p: V3) => number; /** How much age shows here. */ age?: number; glow?: number;
}
export interface Person { name: string; body: Body; layers: Layer[]; parts?: Part[]; res?: number; aoReach?: number; wear?: number; finish?: Model['finish'];
  /** Fixed colours for the slots (1 skin, 2 hair, 3 coat, 4 trim, 6 eyes, 7 trousers), for somebody who always looks the same. What is left out is chosen by the game. */ look?: Partial<Record<1 | 2 | 3 | 4 | 5 | 6 | 7, string>>; }
/** 16 more bytes for each point: four bones, four shares, the place on the face (2 x 16 bits), jaw, age, 2 spare. */
export interface BakedPerson extends Baked { skin: Uint8Array; rest: number[]; base: string; look?: Person['look'] }

const DIRS: V3[] = Array.from({ length: 12 }, (_, i) => { const y = 1 - (i + 0.5) / 12, a = i * 2.399963, r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r]; });
interface Points { pos: number[]; nor: number[]; vertex: number[]; skin: number[]; tris: number[] }
export async function bakePerson(p: Person): Promise<BakedPerson> {
  const { body, layers, parts = [] } = p, res = p.res ?? 0.007, reach = p.aoReach ?? 0.075, all: Points = { pos: [], nor: [], vertex: [], skin: [], tris: [] };
  const over = (s: Shape, x: number, y: number, z: number) => Math.hypot(x - s.b[0], y - s.b[1], z - s.b[2]) - s.b[3];
  /** Distance to the whole figure. */
  const whole = (x: number, y: number, z: number): number => { let d = body.distance(x, y, z); for (const l of layers) if (over(l.shape, x, y, z) < d) d = Math.min(d, l.shape.d(x, y, z)); return d; };
  /** How open the space is round a point: under a collar, a strap or a fringe it gets dark. */
  const light = (w: V3, g: V3): number => {
    const up: V3 = Math.abs(g[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], tx = up[1] * g[2] - up[2] * g[1], ty = up[2] * g[0] - up[0] * g[2], tz = up[0] * g[1] - up[1] * g[0], tl = Math.hypot(tx, ty, tz) || 1, T: V3 = [tx / tl, ty / tl, tz / tl], U: V3 = [g[1] * T[2] - g[2] * T[1], g[2] * T[0] - g[0] * T[2], g[0] * T[1] - g[1] * T[0]]; let shade = 0;
    for (const d of DIRS) { const dx = T[0] * d[0] + g[0] * d[1] + U[0] * d[2], dy = T[1] * d[0] + g[1] * d[1] + U[1] * d[2], dz = T[2] * d[0] + g[2] * d[1] + U[2] * d[2]; let open = 1; for (const h of [0.22, 1]) { const r = h * reach; open = Math.min(open, Math.max(0, whole(w[0] + dx * r + g[0] * 0.003, w[1] + dy * r + g[1] * 0.003, w[2] + dz * r + g[2] * 0.003) / (r * 0.75))); if (!open) break; } shade += (1 - open) * d[1]; }
    return Math.max(0.1, 1 - (shade / (DIRS.length / 2)) * 0.92);
  };
  const u8 = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255))), signed = (v: number) => Math.round(v * 127) & 255;
  for (const [k, l] of layers.entries()) {
    const m = await bake({ name: `${p.name}, layer ${k}`, shape: l.shape, res: l.res ?? res, tris: l.tris ?? 600, aoReach: reach, wear: p.wear ?? 0.8, finish: p.finish, bounds: l.on ? undefined : tightSoft(l.shape) }), v = new DataView(m.vertex.buffer, m.vertex.byteOffset), at = Array.from({ length: m.verts }, (_, i) => [0, 1, 2].map(c => (v.getInt16(i * 28 + c * 2, true) / 32767) * m.scale + m.center[c]) as V3);
    // what lies inside the body or inside another layer is never seen
    const hid = at.map(w => !l.whole && (body.distance(...w) < -0.0015 || layers.some((o, n) => n !== k && !o.whole && over(o.shape, ...w) < 0 && o.shape.d(...w) < -0.0022))), to = new Map<number, number>();
    for (let i = 0; i < m.index.length; i += 3) { const t3 = [m.index[i], m.index[i + 1], m.index[i + 2]]; if (t3.every(q => hid[q])) continue; for (const q of t3) { if (!to.has(q)) { to.set(q, all.pos.length / 3); add(q); } all.tris.push(to.get(q)!); } }
    function add(i: number): void {
      const w = at[i], g: V3 = [v.getInt8(i * 28 + 8) / 127, v.getInt8(i * 28 + 9) / 127, v.getInt8(i * 28 + 10) / 127], b = [...m.vertex.subarray(i * 28, i * 28 + 28)]; all.pos.push(...w); b[11] = u8(Math.min(b[11] / 255 + 0.12, light(w, g))); all.vertex.push(...b);
      const s = new Array(16).fill(0) as number[]; if (l.on) { s[0] = bone(l.on); s[4] = 255; } else { const q = body.weigh(w); for (let c = 0; c < 4; c++) { s[c] = q.joint[c]; s[4 + c] = q.share[c]; } } all.skin.push(...s);
    }
  }
  for (const q of parts) {
    const s = q.skin, n = s.pos.length / 3, c = rgb(q.color), layer = SURFACES.indexOf(q.surface), first = all.pos.length / 3; if (layer < 0) throw new Error(`unknown surface ${q.surface}`);
    for (let i = 0; i < n; i++) {
      const w: V3 = [s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]], g: V3 = [s.nor[i * 3], s.nor[i * 3 + 1], s.nor[i * 3 + 2]], tint = q.tint?.(w, g, i) ?? c; all.pos.push(...w);
      all.vertex.push(0, 0, 0, 0, 0, 0, 0, 0, signed(g[0]), signed(g[1]), signed(g[2]), u8(light(w, g)), u8(tint[0]), u8(tint[1]), u8(tint[2]), u8(q.glow ?? 0), 255, 0, 0, 0, layer, layer, layer, layer, 0, 0, q.slot ?? 0, 0);
      const e = new Array(16).fill(0) as number[]; if (q.on) { e[0] = bone(q.on); e[4] = 255; } else { let sum = 0; for (let k = 0; k < 4; k++) { e[k] = s.joint[i * 4 + k]; e[4 + k] = Math.round(s.share[i * 4 + k] * 255); sum += e[4 + k]; } e[4] += 255 - sum; }
      const f = q.face?.(i); if (f) f.forEach((v, k) => { const b = Math.round(Math.max(0, Math.min(1, v)) * 65535); e[8 + k * 2] = b & 255; e[9 + k * 2] = b >> 8; }); e[12] = u8(q.jaw?.(w) ?? 0); e[13] = u8(q.age ?? 0); all.skin.push(...e);
    }
    for (const i of s.idx) all.tris.push(first + i);
  }
  const total = all.pos.length / 3, min: V3 = [9, 9, 9], max: V3 = [-9, -9, -9]; for (let i = 0; i < all.pos.length; i++) { min[i % 3] = Math.min(min[i % 3], all.pos[i]); max[i % 3] = Math.max(max[i % 3], all.pos[i]); }
  const bytes = Uint8Array.from(all.vertex), out = new DataView(bytes.buffer), center = min.map((v, i) => (v + max[i]) / 2) as V3, scale = Math.max(...max.map((v, i) => v - min[i])) / 2; for (let i = 0; i < total; i++) for (let k = 0; k < 3; k++) out.setInt16(i * 28 + k * 2, Math.round(((all.pos[i * 3 + k] - center[k]) / scale) * 32767), true);
  return { name: p.name, verts: total, tris: all.tris.length / 3, scale, center, min, max, vertex: bytes, index: total < 65536 ? Uint16Array.from(all.tris) : Uint32Array.from(all.tris), skin: Uint8Array.from(all.skin), rest: body.joints.flat().map(v => +v.toFixed(5)), base: body.build.base, look: p.look };
}
/** Layers that lie on the body have no bounds of their own worth using: look where they really are. */
function tightSoft(s: Shape): [V3, V3] {
  const lo: V3 = [9, 9, 9], hi: V3 = [-9, -9, -9], h = 0.03; for (let x = -1.02; x <= 1.02; x += h) for (let y = -0.05; y <= 1.98; y += h) for (let z = -0.36; z <= 0.36; z += h) { if (s.d(x, y, z) > h * 0.9) continue; const p = [x, y, z]; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k] - h); hi[k] = Math.max(hi[k], p[k] + h); } } if (lo[0] > hi[0]) throw new Error('a layer without anything in it'); return [lo, hi];
}
/** Keep the triangles of a mesh whose points all pass. */
export function keep(s: Skin, test: (i: number) => boolean): Skin {
  const to = new Map<number, number>(), idx: number[] = []; for (let t = 0; t < s.idx.length; t += 3) { const v = [s.idx[t], s.idx[t + 1], s.idx[t + 2]]; if (!v.every(test)) continue; for (const i of v) { if (!to.has(i)) to.set(i, to.size); idx.push(to.get(i)!); } }
  const pick = (a: Float32Array, w: number) => { const o = new Float32Array(to.size * w); for (const [from, i] of to) o.set(a.subarray(from * w, from * w + w), i * w); return o; }, joint = new Uint8Array(to.size * 4); for (const [from, i] of to) joint.set(s.joint.subarray(from * 4, from * 4 + 4), i * 4);
  return { pos: pick(s.pos, 3), nor: pick(s.nor, 3), uv: pick(s.uv, 2), idx: Uint32Array.from(idx), joint, share: pick(s.share, 4) };
}
/** Push a mesh outwards along its normals: skin becomes a glove. */
export function puff(s: Skin, by: number): Skin { const pos = s.pos.slice(); for (let i = 0; i < pos.length; i++) pos[i] += s.nor[i] * by; return { ...s, pos }; }
/** The share a group of bones has in one point. */
export const shareOf = (s: Skin, i: number, bones: Set<number>): number => { let n = 0; for (let k = 0; k < 4; k++) if (bones.has(s.joint[i * 4 + k])) n += s.share[i * 4 + k]; return n; };
