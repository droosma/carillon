// Turns the landscape round a gate into the ground of a battle. Arithmetic only: the same planet and field always look the same.
import { HEXES, hexAt } from '../core/battle/field.ts';
import type { Field } from '../core/types.ts';
import { blocks, lightsOf, thrownBy, type Diorama, type Placed } from './diorama.ts';
import { geometry, groundAt, has } from './models.ts';
import { recipeFor } from './recipes/index.ts';

export const WIDE = 0.12;                                     // one hexagon from side to side
/** What hangs over the field lower than this goes away. */
const HEAD = 0.2;
export interface Arena { /** The middle of every hexagon, on the ground of the tile. */ at: { x: number; y: number; z: number }[]; /** Shown as in a mirror. */ mirror: boolean; props: Placed[]; /** Those of the props that the rules count: none of them may go. */ cover: Set<Placed>; blade: Placed; lights: Diorama['lights'] }

type Kind = 'meadow' | 'lantern';
/** A model, the size that brings it to the right height, and how far it is raised off the ground. */
type Cover = [model: string, size: number, lift?: number];
const COVER: Record<Kind, { low: Cover[]; tall: Cover[] }> = {
  meadow: {
    low: [['rock_1', 0.5], ['rock_2', 0.49], ['rock_3', 0.51], ['meadow_crag_2', 0.49]],
    tall: [['meadow_snag_1', 0.5], ['meadow_tier_2', 0.41]],
  },
  lantern: {
    low: [['lantern_stone_1', 0.45, 0.003], ['lantern_stone_2', 0.53]],
    tall: [['lantern_spire_2', 0.48], ['lantern_husk_2', 0.41]],
  },
};

/** Which hexagon is at this point of the ground, or -1. */
export function hexUnder(a: Arena, x: number, z: number): number {
  const o = a.at[hexAt(0, 0)], e = a.at[hexAt(1, 0)], f = a.at[hexAt(0, 1)];
  const ex = e.x - o.x, ez = e.z - o.z, fx = f.x - o.x, fz = f.z - o.z, det = ex * fz - ez * fx;
  const q = ((x - o.x) * fz - (z - o.z) * fx) / det, r = (ex * (z - o.z) - ez * (x - o.x)) / det;
  let i = Math.round(q), k = Math.round(r);
  const j = Math.round(-q - r), di = Math.abs(i - q), dk = Math.abs(k - r), dj = Math.abs(j + q + r);
  if (di > dk && di > dj) i = -k - j;
  else if (dk > dj) k = -i - j;
  return hexAt(i, k);
}

/** Turn a composed planet into the ground of a battle. */
export function arena(art: Diorama, field: Field, seed: number): Arena {
  const { gate, tile } = art, c = Math.cos(gate.ry), n = Math.sin(gate.ry), tc = Math.cos(tile.ry), tn = Math.sin(tile.ry);
  const ground = (x: number, z: number) => groundAt(tile.model, x * tc - z * tn, x * tn + z * tc);
  const [bq, br] = HEXES[field.blade], stands = art.blade ? (art.blade.x - gate.x) * c - (art.blade.z - gate.z) * n : 0;
  const mirror = stands * (bq + br / 2) < 0;
  const at = HEXES.map(([q, r]) => {
    const side = (mirror ? -1 : 1) * WIDE * (q + r / 2), out = WIDE * 0.866 * r, x = gate.x + side * c + out * n, z = gate.z - side * n + out * c;
    return { x, y: ground(x, z), z };
  });
  const bx = at[field.blade].x, bz = at[field.blade].z, size = art.blade?.s ?? gate.s;
  const blade: Placed = { model: art.blade?.model ?? 'call_blade', x: bx, y: at[field.blade].y + 0.03 * size, z: bz, ry: Math.atan2(bz - gate.z, gate.x - bx), s: size };
  const a: Arena = { at, mirror, props: [], cover: new Set(), blade, lights: [] };

  const within = (p: Placed): boolean => {
    if (hexUnder(a, p.x, p.z) >= 0) return true;
    if (!has(p.model)) return false;
    const foot = blocks(p);
    if (at.some(h => foot(h.x, h.z) < WIDE / 2)) return true;
    const vertex = geometry(p.model).getAttribute('position'), k = Math.cos(p.ry), s = Math.sin(p.ry);
    for (let i = 0; i < vertex.count; i++) {
      const u = vertex.getX(i) * p.s, v = vertex.getZ(i) * p.s, x = p.x + u * k + v * s, z = p.z - u * s + v * k;
      if (hexUnder(a, x, z) >= 0 && p.y + vertex.getY(i) * p.s - ground(x, z) < HEAD) return true;
    }
    return false;
  };
  const gone = new Set(art.props.filter(within));
  a.props = art.props.filter(p => !gone.has(p));
  a.lights = art.lights.filter(l => !gone.has(thrownBy.get(l)!));

  const kind: Kind = tile.model.startsWith('lantern') ? 'lantern' : 'meadow';
  const dice = (i: number) => {
    let state = (Math.imul(seed + 4421, 0x9e3779b1) ^ Math.imul(i + 1, 0x85ebca77)) >>> 0 || 1;
    return () => { state ^= state << 13; state >>>= 0; state ^= state >>> 17; state ^= state << 5; state >>>= 0; return state / 4294967296; };
  };
  HEXES.forEach(([q, r], i) => {
    // the five hexagons of the gate are filled by the gate itself
    if (!field.kind[i] || i === field.blade || (r === 0 && Math.abs(q) <= 2)) return;
    const random = dice(i), table = COVER[kind][field.kind[i] === 1 ? 'low' : 'tall'], [model, s, lift = 0] = table[Math.floor(random() * table.length)], ry = random() * 6.283;
    let dx = 0, dz = 0;
    if (has(model)) {
      const g = geometry(model);
      if (!g.boundingBox) g.computeBoundingBox();
      const box = g.boundingBox!, u = ((box.min.x + box.max.x) / 2) * s, v = ((box.min.z + box.max.z) / 2) * s;
      dx = u * Math.cos(ry) + v * Math.sin(ry);
      dz = -u * Math.sin(ry) + v * Math.cos(ry);
    }
    const p: Placed = { model, x: at[i].x - dx, y: at[i].y + lift, z: at[i].z - dz, ry, s };
    a.props.push(p);
    a.cover.add(p);
    a.lights.push(...lightsOf(recipeFor(kind), p));
  });
  return a;
}
