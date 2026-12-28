// Turns the landscape round a gate into the ground of a battle. Arithmetic only: the same planet and field always look the same.
import { HEXES, hexAt } from '../core/battle/field.ts';
import type { BiomeId, Field } from '../core/types.ts';
import { blocks, lightsOf, thrownBy, type Diorama, type Placed } from './diorama.ts';
import { Level } from './level.ts';
import { geometry, groundAt, has } from './models.ts';
import { recipeFor } from './recipes/index.ts';

export const WIDE = 0.12;                                     // one hexagon from side to side
/** What hangs over the field lower than this goes away. */
const HEAD = 0.2;
export interface Arena { /** The middle of every hexagon, on the levelled ground. */ at: { x: number; y: number; z: number }[]; /** Shown as in a mirror. */ mirror: boolean; props: Placed[]; /** The gate of the planet, a little lower where its foundation would show on an open hexagon. */ gate: Placed; /** Those of the props that the rules count: none of them may go. */ cover: Set<Placed>; blade: Placed; lights: Diorama['lights']; /** The ground under all of this: the tile, levelled under the field. */ level: Level }

/** A model, the size that brings it to the right height, how far it is raised off the ground, and, as one of several: where it stands from their middle and how it is turned. */
type Piece = [model: string, size: number, lift?: number, x?: number, z?: number, turn?: number];
/** What stands on one hexagon: one piece, or several close together as one thing. */
type Cover = Piece | Piece[];
const pieces = (c: Cover): Piece[] => (typeof c[0] === 'string' ? [c as Piece] : (c as Piece[]));
const COVER: Record<BiomeId, { low: Cover[]; tall: Cover[] }> = {
  meadow: {
    low: [['rock_1', 0.5], ['rock_2', 0.49], ['rock_3', 0.51], ['meadow_crag_2', 0.49]],
    tall: [['meadow_snag_1', 0.5], ['meadow_tier_2', 0.41]],
  },
  lantern: {
    low: [['lantern_stone_1', 0.45, 0.003], ['lantern_stone_2', 0.53]],
    // the husk alone is too thin to hide somebody: a smaller spire stands in it
    tall: [['lantern_spire_2', 0.48], [['lantern_husk_2', 0.39, 0, 0, 0.003], ['lantern_spire_2', 0.37, 0, 0, -0.005, 1.57]]],
  },
  rime: {
    low: [['rime_slab_1', 0.235], ['rime_slab_2', 0.255, 0.012]],
    tall: [['rime_slab_3', 0.35, 0.012], ['rime_pipes_1', 0.25, 0.015]],
  },
  salt: {
    low: [['salt_fin_1', 0.28], ['salt_valve_2', 0.635, -0.013]],
    tall: [['salt_crystal_3', 0.435, 0.015], ['salt_crystal_1', 0.65, 0.006]],
  },
  drowned: {
    low: [['drowned_low_1', 0.26, -0.025], ['drowned_low_2', 0.3, -0.045]],
    tall: [['drowned_shard_1', 0.3], ['drowned_shard_2', 0.35]],
  },
  // no single bone of the reef is closed enough from the side to be tall cover: several stand close together as one
  reef: {
    low: [['reef_stump_1', 0.42, -0.005], ['reef_stump_2', 0.51]],
    tall: [
      [['reef_rib_2', 0.407, -0.007, -0.003, -0.003, 2.86], ['reef_rib_2', 0.41, -0.001, 0.007, -0.002, 3.81], ['reef_rib_2', 0.36, -0.002, 0.01, 0.009, 2.16]],
      [['reef_rib_2', 0.37, -0.007, -0.001, -0.012, 5.61], ['reef_rib_3', 0.352, -0.005, -0.002, -0.004, 1.33], ['reef_rib_2', 0.415, -0.001, 0, 0.003, 0.35]],
    ],
  },
  glass: {
    low: [['glass_splash_1', 0.18], ['glass_splash_2', 0.236]],
    tall: [['glass_tube_1', 0.29], ['glass_tube_2', 0.314]],
  },
  // no second tower of rock is narrow and high enough: one stands on another
  storm: {
    low: [['storm_mesa_2', 0.185], ['storm_mesa_1', 0.245, -0.048]],
    tall: [[['storm_mesa_3', 0.22, 0.008], ['storm_mesa_3', 0.16, 0.076, 0, 0, 3.9]], [['storm_mesa_1', 0.23], ['storm_mesa_1', 0.17, 0.08, 0, 0, 2.5]]],
  },
  // every tall thing of the works that is closed has a lamp: broken ribs stand close together as one thing
  works: {
    low: [['works_conduit_2', 0.35], ['works_slag_1', 0.45, 0.012]],
    tall: [
      [['works_rib_3', 0.32, 0, -0.012, 0, 0], ['works_rib_3', 0.3, 0, 0.012, 0, 3.14]],
      [['works_rib_3', 0.32, 0, 0, -0.008, 1.57], ['works_rib_3', 0.27, 0, 0, 0.012, 4.71], ['works_rib_2', 0.24]],
    ],
  },
  hulk: {
    low: [['hulk_fold_1', 0.2], ['hulk_fold_2', 0.22, 0.01]],
    tall: [['hulk_rib_1', 0.175], [['hulk_rib_2', 0.155, 0, 0, -0.008], ['hulk_rib_2', 0.15, 0, 0, 0.008, 3.14]]],
  },
};
/** From where a model stands to the middle of it, along the ground. */
function middle(model: string, s: number, ry: number): [x: number, z: number] {
  const g = geometry(model);
  if (!g.boundingBox) g.computeBoundingBox();
  const box = g.boundingBox!, u = ((box.min.x + box.max.x) / 2) * s, v = ((box.min.z + box.max.z) / 2) * s;
  return [u * Math.cos(ry) + v * Math.sin(ry), -u * Math.sin(ry) + v * Math.cos(ry)];
}

/** How far anything may stand out of the ground where somebody can stand. */
const FLUSH = 0.005;

/** Where the ground falls away from a gate, the edge of its foundation stands clear of it: the gate is let in until nobody stands in the stone. */
function seated(gate: Placed, open: Arena['at'], ground: (x: number, z: number) => number): Placed {
  if (!has(gate.model)) return gate;
  const vertex = geometry(gate.model).getAttribute('position'), c = Math.cos(gate.ry), n = Math.sin(gate.ry);
  let sink = 0;
  for (let i = 0; i < vertex.count; i++) {
    const u = vertex.getX(i) * gate.s, v = vertex.getZ(i) * gate.s, x = gate.x + u * c + v * n, z = gate.z - u * n + v * c, up = gate.y + vertex.getY(i) * gate.s - ground(x, z);
    if (up > FLUSH && up < 2 * FLUSH && open.some(h => Math.hypot(x - h.x, z - h.z) < WIDE / 3)) sink = Math.max(sink, up - FLUSH + 1e-5);
  }
  return sink ? { ...gate, y: gate.y - sink } : gate;
}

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
export function arena(art: Diorama, field: Field, seed: number, biome: BiomeId): Arena {
  const { gate, tile } = art, c = Math.cos(gate.ry), n = Math.sin(gate.ry), tc = Math.cos(tile.ry), tn = Math.sin(tile.ry);
  const ground = (x: number, z: number) => groundAt(tile.model, x * tc - z * tn, x * tn + z * tc);
  const [bq, br] = HEXES[field.blade], stands = art.blade ? (art.blade.x - gate.x) * c - (art.blade.z - gate.z) * n : 0;
  const mirror = stands * (bq + br / 2) < 0;
  const places = HEXES.map(([q, r]) => {
    const side = (mirror ? -1 : 1) * WIDE * (q + r / 2), out = WIDE * 0.866 * r, x = gate.x + side * c + out * n, z = gate.z - side * n + out * c;
    return { x, z };
  });
  const level = new Level(tile.model, tile.ry, places, gate), height = (x: number, z: number) => level.at(x, z);
  const at = places.map(({ x, z }) => ({ x, y: height(x, z), z }));
  /** What stands on the ground goes up and down with it. */
  const raise = (x: number, z: number) => height(x, z) - ground(x, z);
  const bx = at[field.blade].x, bz = at[field.blade].z, size = art.blade?.s ?? gate.s;
  const blade: Placed = { model: art.blade?.model ?? 'call_blade', x: bx, y: at[field.blade].y + 0.03 * size, z: bz, ry: Math.atan2(bz - gate.z, gate.x - bx), s: size };
  const a: Arena = { at, mirror, props: [], cover: new Set(), gate: seated(art.gate, at.filter((_, i) => !field.kind[i]), height), blade, lights: [], level };

  const within = (p: Placed): boolean => {
    if (hexUnder(a, p.x, p.z) >= 0) return true;
    if (!has(p.model)) return false;
    const foot = blocks(p);
    if (at.some(h => foot(h.x, h.z) < WIDE / 2)) return true;
    const vertex = geometry(p.model).getAttribute('position'), k = Math.cos(p.ry), s = Math.sin(p.ry), mid = middle(p.model, p.s, p.ry);
    // what arches over the field from outside it is on the field too, however high it hangs
    if (hexUnder(a, p.x + mid[0], p.z + mid[1]) >= 0) return true;
    // the box round a turned model is not turned with it: its middle may be over the field when that of the model is not
    let west = Infinity, east = -Infinity, north = Infinity, south = -Infinity;
    for (let i = 0; i < vertex.count; i++) {
      const u = vertex.getX(i) * p.s, v = vertex.getZ(i) * p.s, x = p.x + u * k + v * s, z = p.z - u * s + v * k;
      if (hexUnder(a, x, z) >= 0 && p.y + raise(p.x, p.z) + vertex.getY(i) * p.s - height(x, z) < HEAD) return true;
      west = Math.min(west, x), east = Math.max(east, x), north = Math.min(north, z), south = Math.max(south, z);
    }
    return hexUnder(a, (west + east) / 2, (north + south) / 2) >= 0;
  };
  const gone = new Set(art.props.filter(within));
  a.props = art.props.filter(p => !gone.has(p)).map(p => { const up = raise(p.x, p.z); return up ? { ...p, y: p.y + up } : p; });
  // a light that no thing throws stays where it is
  a.lights = [...art.lights.filter(l => !thrownBy.has(l)), ...a.props.flatMap(p => lightsOf(recipeFor(biome), p))];

  const dice = (i: number) => {
    let state = (Math.imul(seed + 4421, 0x9e3779b1) ^ Math.imul(i + 1, 0x85ebca77)) >>> 0 || 1;
    return () => { state ^= state << 13; state >>>= 0; state ^= state >>> 17; state ^= state << 5; state >>>= 0; return state / 4294967296; };
  };
  HEXES.forEach(([q, r], i) => {
    // the five hexagons of the gate are filled by the gate itself
    if (!field.kind[i] || i === field.blade || (r === 0 && Math.abs(q) <= 2)) return;
    const random = dice(i), table = COVER[biome][field.kind[i] === 1 ? 'low' : 'tall'], thing = pieces(table[Math.floor(random() * table.length)]), ry = random() * 6.283, c = Math.cos(ry), n = Math.sin(ry);
    for (const [model, s, lift = 0, x = 0, z = 0, turn = 0] of thing) {
      const [dx, dz] = has(model) ? middle(model, s, ry + turn) : [0, 0];
      const p: Placed = { model, x: at[i].x + x * c + z * n - dx, y: at[i].y + lift, z: at[i].z - x * n + z * c - dz, ry: ry + turn, s };
      a.props.push(p);
      a.cover.add(p);
      a.lights.push(...lightsOf(recipeFor(biome), p));
    }
  });
  return a;
}
