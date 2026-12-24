// Just enough of a glTF reader for the free source files: meshes, skins, nodes and animations.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

interface Accessor { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string; normalized?: boolean; max?: number[] }
interface View { buffer: number; byteOffset?: number; byteLength: number; byteStride?: number }
interface Node { name?: string; children?: number[]; rotation?: number[]; translation?: number[]; scale?: number[]; mesh?: number; skin?: number }
interface Primitive { attributes: Record<string, number>; indices: number; material?: number }
export interface Gltf {
  nodes: Node[];
  meshes: { name?: string; primitives: Primitive[] }[];
  materials: { name?: string }[];
  skins: { joints: number[]; inverseBindMatrices: number }[];
  animations?: { name: string; channels: { sampler: number; target: { node: number; path: string } }[]; samplers: { input: number; output: number; interpolation?: string }[] }[];
  accessors: Accessor[];
  bufferViews: View[];
  buffers: { uri?: string }[];
}
const WIDTH: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

export class Source {
  readonly doc: Gltf;
  private readonly bin: DataView;
  constructor(file: string) {
    const raw = readFileSync(file);
    if (raw.toString('latin1', 0, 4) === 'glTF') {
      const n = raw.readUInt32LE(12);
      this.doc = JSON.parse(raw.toString('utf8', 20, 20 + n)) as Gltf;
      this.bin = new DataView(raw.buffer, raw.byteOffset + 20 + n + 8);
    } else {
      this.doc = JSON.parse(raw.toString('utf8')) as Gltf;
      const b = readFileSync(join(dirname(file), decodeURIComponent(this.doc.buffers[0].uri!)));
      this.bin = new DataView(b.buffer, b.byteOffset, b.byteLength);
    }
  }
  /** All numbers of one accessor, in a row. */
  read(i: number): Float32Array {
    const a = this.doc.accessors[i], v = this.doc.bufferViews[a.bufferView], n = WIDTH[a.type], size = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[a.componentType]!;
    const start = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), step = v.byteStride ?? size * n, out = new Float32Array(a.count * n);
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) {
      const at = start + k * step + c * size;
      let q = 0;
      if (a.componentType === 5126) q = this.bin.getFloat32(at, true);
      else if (a.componentType === 5125) q = this.bin.getUint32(at, true);
      else if (a.componentType === 5123) q = this.bin.getUint16(at, true) / (a.normalized ? 65535 : 1);
      else if (a.componentType === 5122) q = this.bin.getInt16(at, true) / (a.normalized ? 32767 : 1);
      else if (a.componentType === 5121) q = this.bin.getUint8(at) / (a.normalized ? 255 : 1);
      else q = this.bin.getInt8(at) / (a.normalized ? 127 : 1);
      out[k * n + c] = q;
    }
    return out;
  }
}

export type Q = [number, number, number, number];
export type P = [number, number, number];
export const mul = (a: Q, b: Q): Q => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const inv = (q: Q): Q => [-q[0], -q[1], -q[2], q[3]];
export const turn = (q: Q, v: P): P => {
  const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
};
export const norm = (q: Q): Q => { const l = Math.hypot(...q) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };

/** Our names for the bones of the first animation library, which uses its own. */
export function ourName(theirs: string): string {
  const fixed: Record<string, string> = { 'DEF-hips': 'pelvis', 'DEF-spine.001': 'spine_01', 'DEF-spine.002': 'spine_02', 'DEF-spine.003': 'spine_03', 'DEF-neck': 'neck_01', 'DEF-head': 'Head' };
  if (fixed[theirs]) return fixed[theirs];
  const m = /^DEF-(f_)?([a-z_]+?)(?:\.(\d\d))?\.([LR])$/.exec(theirs);
  if (!m) return theirs;
  const s = m[4].toLowerCase(), limb: Record<string, string> = { shoulder: 'clavicle', upper_arm: 'upperarm', forearm: 'lowerarm', hand: 'hand', thigh: 'thigh', shin: 'calf', foot: 'foot', toe: 'ball' };
  return m[3] ? `${m[2]}_${m[3]}_${s}` : `${limb[m[2]] ?? m[2]}_${s}`;
}
/** Rest pose in world space: a position and a rotation per bone name. */
export function restPose(src: Source, local?: (node: number, path: 'rotation' | 'translation') => number[] | undefined): Map<string, { p: P; q: Q; node: number }> {
  const out = new Map<string, { p: P; q: Q; node: number }>(), { nodes } = src.doc, isChild = new Set(nodes.flatMap(n => n.children ?? []));
  const go = (i: number, p: P, q: Q) => {
    const n = nodes[i], t = (local?.(i, 'translation') ?? n.translation ?? [0, 0, 0]) as P, r = norm((local?.(i, 'rotation') ?? n.rotation ?? [0, 0, 0, 1]) as Q), v = turn(q, t), at: P = [p[0] + v[0], p[1] + v[1], p[2] + v[2]], to = mul(q, r);
    if (n.name) out.set(ourName(n.name), { p: at, q: to, node: i });
    for (const c of n.children ?? []) go(c, at, to);
  };
  nodes.forEach((_, i) => { if (!isChild.has(i)) go(i, [0, 0, 0], [0, 0, 0, 1]); });
  return out;
}
