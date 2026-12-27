// Works out what stands where on a world. Pure arithmetic: the same world always looks the same.
import { geometry, groundAt, has, variants } from './models.ts';
import { recipeFor } from './recipes/index.ts';
import type { Recipe } from './recipes/types.ts';
import type { BiomeId } from '../core/ids.ts';

export interface Placed { model: string; x: number; y: number; z: number; ry: number; rx?: number; s: number }
export interface Diorama { tile: Placed; props: Placed[]; gate: Placed; /** One blade that stands apart. Not at home. */ blade?: Placed; lights: { x: number; y: number; z: number; color: string; reach: number }[]; /** Free spots for people to stand, nearest the gate first. */ spots: [number, number, number][] }
export interface Look { biome: BiomeId; seed: number; /** Extra models, biggest first: a landmark, a seat, a way station. They get room, everything else moves aside. */ marks?: { model: string; size?: number; room?: number }[]; home?: boolean; /** A piece of land without a gate. `base` is what the ground is like, `core` what stands on it; `keep` leaves out part of what grows there, so that it looks like somewhere to build. */ bare?: { base?: string; core?: string; room: number; keep: number } }

/** Where the lamp of each building throws its light, and what colour it is. */
const LAMP: Record<string, { at: [number, number, number]; color: string }> = { work_garden: { at: [-0.06, 0.07, 0.36], color: '#ffb35c' }, work_barn: { at: [-0.14, 0.1, 0.2], color: '#dcebff' }, work_mast: { at: [0.21, 0.08, 0.16], color: '#ffb35c' }, work_dig: { at: [0.26, 0.07, -0.05], color: '#ffb35c' }, work_pit: { at: [-0.2, 0.1, 0.23], color: '#dcebff' }, work_table: { at: [0, 0.05, 0], color: '#ffe2b0' }, work_site: { at: [0.05, 0.05, 0.2], color: '#dcebff' }, work_hedge: { at: [0, 0.05, -0.02], color: '#8f74e0' } };
export const EDGE = 0.87 * 0.866;
/** Distance from the middle in hex terms: 0 at the centre, EDGE at the rim. */
export const hexDist = (x: number, z: number): number => Math.max(Math.abs(x), Math.abs(x) * 0.5 + Math.abs(z) * 0.866);
const maker = (seed: number) => { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
const choose = (prefix: string, r: () => number): string => { const v = variants(prefix); return v.length ? v[Math.floor(r() * v.length)] : prefix; };

/** What a thing puts in the way of a blade: the box round that part of it that is as low as the blade, and how far a point is from that. Nothing without its art. */
export function blocks(p: Placed): (x: number, z: number) => number {
  if (!has(p.model) || p.y > 0.4) return () => Infinity; const at = geometry(p.model).getAttribute('position'), c = Math.cos(p.ry), n = Math.sin(p.ry); let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < at.count; i++) { const y = at.getY(i) * p.s; if (y < 0.03 || y > 0.15) continue; x0 = Math.min(x0, at.getX(i)); x1 = Math.max(x1, at.getX(i)); z0 = Math.min(z0, at.getZ(i)); z1 = Math.max(z1, at.getZ(i)); }
  return (x, z) => { const dx = x - p.x, dz = z - p.z, u = (dx * c - dz * n) / p.s, v = (dx * n + dz * c) / p.s; return Math.hypot(Math.max(0, x0 - u, u - x1), Math.max(0, z0 - v, v - z1)) * p.s; };
}

/** The thing that throws each light of a composed planet. A light that is not here belongs to no thing that can go away. */
export const thrownBy = new WeakMap<Diorama['lights'][number], Placed>();

/** The light that a thing throws on the ground, by the recipe of its planet. */
export function lightsOf(recipe: Recipe, p: Placed): Diorama['lights'] {
  return (recipe.lights ?? []).filter(l => p.model === l.model || p.model.startsWith(`${l.model}_`)).map(l => { const k = Math.cos(p.ry), q = Math.sin(p.ry); return { x: p.x + (l.at[0] * k + l.at[2] * q) * p.s, y: p.y + l.at[1] * p.s, z: p.z + (-l.at[0] * q + l.at[2] * k) * p.s, color: l.color, reach: l.reach * p.s }; });
}

export function compose(look: Look): Diorama {
  const r = maker(look.seed), recipe = recipeFor(look.biome), pool = recipe.tiles.flatMap(t => variants(t)), name = pool[Math.floor(r() * pool.length)] ?? 'meadow_1', step = Math.floor(r() * 6), ry = (step * Math.PI) / 3, c = Math.cos(ry), n = Math.sin(ry);
  // the tile may be turned by sixths, so heights are looked up in its own space
  const local = (x: number, z: number): [number, number] => [x * c - z * n, x * n + z * c], world = (x: number, z: number): [number, number] => [x * c + z * n, -x * n + z * c], ground = (x: number, z: number) => groundAt(name, ...local(x, z));
  const slope = (x: number, z: number) => Math.hypot(ground(x + 0.04, z) - ground(x - 0.04, z), ground(x, z + 0.04) - ground(x, z - 0.04)) / 0.08;
  const taken: [number, number, number][] = [], free = (x: number, z: number, room: number) => hexDist(x, z) < EDGE - 0.09 && taken.every(([a, b, q]) => Math.hypot(a - x, b - z) > q + room), props: Placed[] = [], lights: Diorama['lights'] = [];
  const spots = recipe.gates?.map(([x, z]) => world(x, z)) ?? Array.from({ length: 14 }, () => { const a = r() * 6.283, d = 0.12 + r() * 0.3; return [Math.cos(a) * d, Math.sin(a) * d] as [number, number]; });
  const [gx, gz] = spots.map(p => ({ p, v: slope(p[0], p[1]) + (p[1] < -0.1 ? 0.12 : 0) + r() * 0.05 })).sort((a, b) => a.v - b.v)[0].p, gs = 0.3, gate: Placed = { model: 'gate_small', x: gx, y: ground(gx, gz) + 0.03 * gs, z: gz, ry: Math.max(-0.6, Math.min(0.6, -gx * 0.9)) + (r() - 0.5) * 0.4, s: gs }, bare = look.bare; if (!bare) taken.push([gx, gz, 0.17]);
  const add = (model: string, x: number, z: number, s: number, o: { sink?: number; tilt?: number; lift?: number; ry?: number } = {}) => { const p: Placed = { model, x, y: ground(x, z) - (o.sink ?? 0) * s + (o.lift ?? 0), z, ry: o.ry ?? r() * 6.283, s, rx: o.tilt ? ((r() - 0.5) * 2 * o.tilt * Math.PI) / 180 : 0 }; props.push(p); for (const l of lightsOf(recipe, p)) { thrownBy.set(l, p); lights.push(l); } };
  if (bare) {
    const base = bare.base && (has(bare.base) || variants(bare.base).length) ? choose(bare.base, r) : '', core = bare.core && has(bare.core) ? bare.core : '', y0 = Math.min(ground(0, 0), ground(0.2, 0), ground(-0.2, 0), ground(0, 0.2), ground(0, -0.2)) * 0.6 + ground(0, 0) * 0.4; let top = 0;
    if (base) { props.push({ model: base, x: 0, y: y0 - 0.012, z: 0, ry: core ? 0.4 : r() * 6.283, s: 1 }); if (base.startsWith('land_high')) top = 0.33; }
    if (core) { const ry = (r() - 0.5) * 0.5, s = top ? 0.78 : 1; const at = top ? (base.endsWith('2') ? [-0.05, -0.05] : [-0.02, 0]) : [0, 0], raise = core === 'work_dig' || core === 'work_pit' ? 0.012 : -0.01; props.push({ model: core, x: at[0], y: y0 + top + raise, z: at[1], ry, s }); const lamp = LAMP[core], l = lamp?.at; if (l) lights.push({ x: at[0] + (l[0] * Math.cos(ry) + l[2] * Math.sin(ry)) * s, y: y0 + top + l[1] * 0.35 * s, z: at[1] + (-l[0] * Math.sin(ry) + l[2] * Math.cos(ry)) * s, color: lamp.color, reach: 0.3 }); } if (base || core) taken.push([0, 0, bare.room]);
  }
  for (const m of look.marks ?? []) { if (!has(m.model) && !variants(m.model).length) continue; const room = m.room ?? 0.2; let best: { x: number; z: number; v: number } | null = null; for (let i = 0; i < 40; i++) { const a = r() * 6.283, d = r() * 0.46, x = Math.cos(a) * d, z = Math.sin(a) * d; if (!free(x, z, room * 0.8)) continue; const v = slope(x, z) * 1.5 + (z > gz ? 0.15 : 0) + Math.max(0, hexDist(x, z) + room - EDGE) * 4; if (!best || v < best.v) best = { x, z, v }; } if (best) { add(choose(m.model, r), best.x, best.z, m.size ?? 1, { ry: Math.atan2(-best.x * 0.4, 1.2) + (r() - 0.5) * 0.3, sink: 0.01 }); taken.push([best.x, best.z, room]); } }
  for (const k of recipe.scatter) {
    const count = Math.round((k.n[0] + r() * (k.n[1] - k.n[0])) * (bare ? bare.keep : 1)), a0 = r() * 6.283, cx = Math.cos(a0) * 0.34, cz = Math.sin(a0) * 0.34;
    for (let i = 0, tries = 0; i < count && tries < count * 14; tries++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * 0.7, together = r() < (k.clump ?? 0); let x = together ? cx + Math.cos(a) * d * 0.42 : Math.cos(a) * d, z = together ? cz + Math.sin(a) * d * 0.42 : Math.sin(a) * d; const h = hexDist(x, z) / EDGE; if (k.rim && r() > (k.rim > 0 ? h : 1 - h)) continue; const s = k.size[0] + r() * (k.size[1] - k.size[0]); if (!free(x, z, 0.035 * s) || (!bare && Math.hypot(x - gx, z - gz) < Math.max(0.26, k.clear ?? 0)) || (bare && Math.hypot(x, z) < bare.room + 0.05 * s)) continue;
      if (!bare && z > gz && Math.abs(x - gx) < 0.2 && z - gz < 0.6 && !k.lift) continue; // keep the view of the gate open, and room to walk out of it
      add(choose(k.model, r), x, z, s, { sink: k.sink, tilt: k.tilt, lift: k.lift ? k.lift[0] + r() * (k.lift[1] - k.lift[0]) : 0 }); if (!k.lift) taken.push([x, z, 0.03 * s]); i++;
    }
  }
  const stand: [number, number, number][] = []; for (let i = 0; i < 60 && stand.length < 9; i++) { const a = 1.571 + (r() - 0.5) * 2.4 - gate.ry, d = 0.13 + r() * 0.26, x = gx + Math.cos(a) * d, z = gz + Math.sin(a) * d; if (hexDist(x, z) > EDGE - 0.07 || slope(x, z) > 0.9 || stand.some(p => Math.hypot(p[0] - x, p[2] - z) < 0.075) || props.some(p => p.y < 0.4 && Math.hypot(p.x - x, p.z - z) < 0.05)) continue; stand.push([x, ground(x, z), z]); } stand.sort((p, q) => Math.hypot(p[0] - gx, p[2] - gz) - Math.hypot(q[0] - gx, q[2] - gz));
  // the call blade comes last, with numbers of its own: whatever was placed before stays where it was
  let blade: Placed | undefined;
  if (!bare) {
    const q = maker(look.seed + 7919), wide = props.map(blocks); let best = { x: 0, z: 0, way: Infinity, v: Infinity };
    // a crowded planet, where the first tries find nothing free, gets a wider arc to either side
    for (let i = 0; i < 640 && (i < 160 || best.way > 0); i++) {
      const a = (i % 2 ? 1 : -1) * (i < 160 ? 0.87 + q() * 0.35 : 0.5 + q() * 1.1), d = 0.18 + q() * 0.075, x = gx + Math.sin(a + gate.ry) * d, z = gz + Math.cos(a + gate.ry) * d, near = (px: number, pz: number, room: number) => Math.max(0, room - Math.hypot(px - x, pz - z));
      const way = props.reduce((t, p, k) => t + near(p.x, p.z, 0.055) + Math.max(0, 0.04 - wide[k](x, z)), 0) + taken.slice(1).reduce((t, [px, pz, room]) => t + near(px, pz, room + 0.035), 0) + stand.reduce((t, p) => t + near(p[0], p[2], 0.07), 0) + Math.max(0, hexDist(x, z) - (EDGE - 0.06)), v = slope(x, z);
      if (way < best.way || (way === best.way && v < best.v)) best = { x, z, way, v };
    }
    blade = { model: 'call_blade', x: best.x, y: ground(best.x, best.z) + 0.03 * gs, z: best.z, ry: Math.atan2(best.z - gz, gx - best.x), s: gs };
  }
  return { tile: { model: name, x: 0, y: 0, z: 0, ry, s: 1 }, props, gate, blade, lights, spots: stand };
}
