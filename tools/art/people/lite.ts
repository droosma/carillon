// Fewer triangles for the same person. A figure is a few hundred pixels tall at most, so most of what comes out of the sculpting is never seen.
// Borders between colours, lights, and everything that takes the colours of the wearer hold their place; flat stretches of cloth give way first.
import { MeshoptSimplifier } from 'meshoptimizer';
import type { BakedPerson } from './bake.ts';

/** Bytes for one point in `vertex`, and in `skin`. */
const VERTEX = 28, SKIN = 16;
/** What counts besides the shape, and how heavily: colour, slot, glow, the three directions of the surface, how far a point moves with the jaw, and where its
 * bones are. That last one keeps points apart that touch now, but part as soon as somebody moves: a hand that hangs beside a leg. */
const WEIGHTS = [0.7, 0.7, 0.7, 1.4, 1, 0.3, 0.3, 0.3, 0.6, 2.5, 2.5, 2.5];

/** `keep` is the share of the triangles that stays. */
export async function lighten(p: BakedPerson, keep: number): Promise<BakedPerson> {
  await MeshoptSimplifier.ready;
  const n = p.verts, at = new Float32Array(n * 3), look = new Float32Array(n * WEIGHTS.length), view = new DataView(p.vertex.buffer, p.vertex.byteOffset);
  for (let i = 0; i < n; i++) {
    const q = i * VERTEX;
    for (let k = 0; k < 3; k++) at[i * 3 + k] = (view.getInt16(q + k * 2, true) / 32767) * p.scale + p.center[k];
    const normal = [8, 9, 10].map(k => view.getInt8(q + k) / 127);
    const s = i * SKIN, bones = [0, 1, 2].map(axis => { let sum = 0; for (let b = 0; b < 4; b++) sum += (p.skin[s + 4 + b] / 255) * (p.rest[p.skin[s + b] * 3 + axis] ?? 0); return sum; });
    look.set([p.vertex[q + 12] / 255, p.vertex[q + 13] / 255, p.vertex[q + 14] / 255, p.vertex[q + 26] / 7, p.vertex[q + 15] / 255, ...normal, p.skin[s + 12] / 255, ...bones], i * WEIGHTS.length);
  }
  const goal = Math.floor((p.index.length * keep) / 3) * 3;
  const [index] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(p.index), at, 3, look, WEIGHTS.length, WEIGHTS, null, goal, 0.02, []);
  const [remap, verts] = MeshoptSimplifier.compactMesh(index as Uint32Array); // from now on `index` counts only the points that are still used
  const vertex = new Uint8Array(verts * VERTEX), skin = new Uint8Array(verts * SKIN);
  for (let i = 0; i < remap.length; i++) { // the list ends at the last point that is used
    const to = remap[i]; if (to === 0xffffffff) continue;
    vertex.set(p.vertex.subarray(i * VERTEX, (i + 1) * VERTEX), to * VERTEX); skin.set(p.skin.subarray(i * SKIN, (i + 1) * SKIN), to * SKIN);
  }
  return { ...p, verts, tris: index.length / 3, vertex, skin, index: verts < 65536 ? Uint16Array.from(index) : Uint32Array.from(index) };
}
