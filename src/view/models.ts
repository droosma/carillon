// Loads packs made by tools/art/build.ts and hands out geometry by name.
import * as THREE from 'three';

interface Head { name: string; verts: number; tris: number; scale: number; center: [number, number, number]; min: [number, number, number]; max: [number, number, number]; wide: 2 | 4; walk?: 1; /** Has bones: where each one begins, three numbers a bone. */ skin?: 1; rest?: number[]; base?: 'male' | 'female'; look?: Record<string, string> }
const store = new Map<string, THREE.BufferGeometry>(), grounds = new Map<string, Int16Array>(), GROUND = 37;

export async function loadPack(blob: Blob): Promise<string[]> {
  const buf = await new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(), pad = (n: number) => n + ((4 - (n % 4)) % 4);
  const len = new DataView(buf).getUint32(0, true), heads: Head[] = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))); let at = 4 + pad(len);
  for (const h of heads) {
    const raw = new Uint8Array(buf, at, h.verts * 28); at += pad(h.verts * 28);
    const index = h.wide === 2 ? new Uint16Array(buf, at, h.tris * 3) : new Uint32Array(buf, at, h.tris * 3); at += pad(h.tris * 3 * h.wide);
    if (h.walk) { grounds.set(h.name, new Int16Array(buf, at, GROUND * GROUND)); at += pad(GROUND * GROUND * 2); }
    const bones = h.skin ? new Uint8Array(buf, at, h.verts * 16) : null; if (bones) at += pad(h.verts * 16);
    const g = new THREE.BufferGeometry(), v = new DataView(raw.buffer, raw.byteOffset, raw.byteLength), n = h.verts, pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), tint = new Uint8Array(n * 4), wei = new Uint8Array(n * 4), pal = new Uint8Array(n * 4), more = new Uint8Array(n * 4), ao = new Uint8Array(n);
    for (let i = 0, q = 0; i < n; i++, q += 28) {
      for (let k = 0; k < 3; k++) { pos[i * 3 + k] = (v.getInt16(q + k * 2, true) / 32767) * h.scale + h.center[k]; nor[i * 4 + k] = v.getInt8(q + 8 + k); }
      ao[i] = raw[q + 11]; for (let k = 0; k < 4; k++) { tint[i * 4 + k] = raw[q + 12 + k]; wei[i * 4 + k] = raw[q + 16 + k]; pal[i * 4 + k] = raw[q + 20 + k]; more[i * 4 + k] = raw[q + 24 + k]; }
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
    g.setAttribute('aTint', new THREE.BufferAttribute(tint, 4, true)); g.setAttribute('aWeights', new THREE.BufferAttribute(wei, 4, true)); g.setAttribute('aPal', new THREE.BufferAttribute(pal, 4, true)); g.setAttribute('aMore', new THREE.BufferAttribute(more, 4, true)); g.setAttribute('aAo', new THREE.BufferAttribute(ao, 1, true));
    if (bones) {
      const joint = new Uint8Array(n * 4), share = new Uint8Array(n * 4), face = new Uint16Array(n * 2), life = new Uint8Array(n * 4), b = new DataView(bones.buffer, bones.byteOffset, bones.byteLength);
      for (let i = 0; i < n; i++) { for (let k = 0; k < 4; k++) { joint[i * 4 + k] = bones[i * 16 + k]; share[i * 4 + k] = bones[i * 16 + 4 + k]; life[i * 4 + k] = bones[i * 16 + 12 + k]; } face[i * 2] = b.getUint16(i * 16 + 8, true); face[i * 2 + 1] = b.getUint16(i * 16 + 10, true); }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(joint, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(share, 4, true)); g.setAttribute('aFace', new THREE.BufferAttribute(face, 2, true)); g.setAttribute('aLife', new THREE.BufferAttribute(life, 4, true)); g.userData = { rest: h.rest, base: h.base, look: h.look };
    }
    g.setIndex(new THREE.BufferAttribute(index, 1)); g.computeBoundingSphere(); g.name = h.name; store.set(h.name, g);
  }
  return heads.map(h => h.name);
}
export const has = (name: string): boolean => store.has(name);
export function geometry(name: string): THREE.BufferGeometry { const g = store.get(name); if (!g) throw new Error(`no model called "${name}"`); return g; }
/** All model names that start with this, for picking a variant. */
export const variants = (prefix: string): string[] => [...store.keys()].filter(k => k === prefix || (k.startsWith(prefix + '_') && /^\d+$/.test(k.slice(prefix.length + 1)))).sort();
/** Height of the ground at a point on a tile, in the tile's own space. */
export function groundAt(name: string, x: number, z: number): number {
  const g = grounds.get(name); if (!g) return 0; const u = Math.max(0, Math.min(GROUND - 1.001, ((x + 0.9) / 1.8) * (GROUND - 1))), v = Math.max(0, Math.min(GROUND - 1.001, ((z + 0.9) / 1.8) * (GROUND - 1))), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, h = (p: number, q: number) => g[q * GROUND + p] / 1000;
  return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b;
}
export const modelNames = (): string[] => [...store.keys()];
