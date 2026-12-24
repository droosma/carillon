// The dead city: a metropolis of nobody we know, dry, whole and empty. The power is still on.
//
// Whoever built it stood on three narrow feet, and it shows in everything. Plans have three sides. Walls are folded like paper, so that all
// windows of a side look the same way, and at the foot the folds spread and let a door stand between them. A door is a blade more than
// twice as high as we are and hardly wider than our shoulders; a step comes up to our knees. Towers do not trust one foot either: they
// lean together in twos and threes, meet high up in a hall, and go on from there as one. There are three streets above each other: one
// under the ground, one on it, and one that runs from tower to tower at UPPER. The only colour is the sulphur yellow inside a doorway.
import type { Model } from '../mesher.ts';
import { chip, Mesh } from '../nature.ts';
import { fbm, field, noise, paint, rand, rgb, type V3 } from '../sdf.ts';
import {
  add, around, between, clamp, cross, dice, ease, glowing, Kit, lamplight, like, list, mix, structure, stuff, sub, unit,
  type Finish, type Stuff, type V2,
} from '../structure.ts';

const { abs, cos, floor, hypot, max, min, PI, sign, sqrt } = Math;
/** Height of the upper street. */
const UPPER = 0.3;

// ---- what it is made of ----------------------------------------------------------------------------------
const DUST = '#b8ac92', dusty = rgb(DUST);
const WALL = stuff('concrete', '#a59dab', { worn: 0.35, bare: '#d6cfca', dirty: 0.7, vary: 0.05, also: ['tiles', 0.5] });
const PALE = stuff('concrete', '#c0b7b0', { worn: 0.35, bare: '#e0d8ca', dirty: 0.7, vary: 0.05, also: ['tiles', 0.25] });
const DEEP = stuff('concrete', '#767083', { worn: 0.35, bare: '#b5abab', dirty: 0.6, vary: 0.05, also: ['tiles', 0.5] });
const RIB = stuff('concrete', '#57515f', { worn: 0.4, bare: '#b5a99a', dirty: 0.5 });
const GLASS = stuff('glassy', '#2a2d38', { worn: 0, dirty: 0.12, vary: 0.2 });
const HOLLOW = stuff('glassy', '#17161c', { worn: 0, dirty: 0.1, vary: 0 });
const SULPHUR = stuff('concrete', '#d2bb3c', { worn: 0.5, bare: '#7d7466', dirty: 0.3 });
const SAND = stuff('sand', DUST, { worn: 0, dirty: 0, vary: 0 });
/** A window in which the light never went out, and one that still comes on at dusk. */
const AWAKE = like(glowing('#f6e27c', 0.5), { on: 'glassy' }), DUSK = like(lamplight('#cdbf90'), { on: 'glassy', glow: 0.06 });
/** The line of light along the edge of a street. */
const EDGE = like(lamplight('#8f8046'), { on: 'glassy' });

/** Dust lies on whatever faces the sky. */
const settled: Finish['after'] = ([x, y, z], n, look, of) => {
  if (look.lamp || (look.glow ?? 0) > 0.3 || of === SAND) return;
  const lie = ease(0.5, 0.92, n[1]) * clamp(0.75 + 0.5 * noise(x * 17, y * 9, z * 17)) * min(1, (of.dirty ?? 0.6) * 1.5);
  if (lie < 0.02) return;
  look.rgb = between(look.rgb, dusty, lie);
  if (lie > 0.35) look.also = ['sand', lie * 0.9];
};
const CITY: Finish = { dust: DUST, much: 0.8, high: 0.09, reach: 0.16, bounce: 0.11, after: settled };

// ---- a folded shaft --------------------------------------------------------------------------------------
/** A shaft with three sides, folded like a screen. Between two folds lies a wall that looks a little to one side. */
interface Shaft {
  /** Where it starts and where it ends. */
  foot: V3;
  head: V3;
  /** How wide it is from the middle: [how high, how wide], in the units of the world. */
  wide: V2[];
  /** Folds on each of its three sides. */
  folds: number;
  /** Which way it is turned, and how much further it has turned at the top. */
  turn?: number;
  twist?: number;
  /** The crown winds up: every wall ends a little higher than the one before it. This is how far, as a share of the height. */
  crown?: number;
  seed: number;
  wall?: Stuff;
  /** Closed below as well, for things in the air. */
  aloft?: boolean;
}
/** A point on the skin: on wall i, u across it (0 to 1), so high above the foot, and so far out. */
type Skin = (i: number, u: number, y: number, out?: number) => V3;
interface Raised { skin: Skin; walls: number; tall: number; /** Where each wall stops. */ tops: number[]; /** The middle, so high above the foot. */ core: (y: number) => V3; /** How wide it is there. */ girth: (y: number) => number }

function shaft(k: Kit, o: Shaft): Raised {
  const { foot, head, wide, folds, turn = 0, twist = 0, crown = 0, seed, wall = WALL, aloft } = o;
  const walls = folds * 3, tall = head[1] - foot[1], step = 360 / walls, core = (y: number): V3 => between(foot, head, y / tall);
  const girth = (y: number): number => {
    const b = max(1, wide.findIndex(([h]) => h >= y)), [h0, w0] = wide[b - 1], [h1, w1] = wide[b];
    return y > wide[wide.length - 1][0] ? wide[wide.length - 1][1] : mix(w0, w1, clamp((y - h0) / (h1 - h0)));
  };
  /** One corner of the fold that starts wall i: its outer edge, or the inner one behind it. */
  const corner = (i: number, y: number, inner: boolean): V3 => {
    const own = i * step, a = (own * 3 * PI) / 180, r = girth(y) * (1 + 0.17 * cos(a) + 0.04 * cos(2 * a)) * (inner ? 0.88 : 1.08);
    return add(core(y), around(turn + (twist * y) / tall + own + (inner ? 3.5 : 0), r));
  };
  const skin: Skin = (i, u, y, out = 0) => {
    const a = corner(i, y, true), b = corner(i + 1, y, false), p = between(a, b, u);
    return out ? add(p, unit(cross(sub(b, a), sub(corner(i, y + 0.01, true), a))), out) : p;
  };
  const ring = (y: number): V3[] => list(walls, i => [corner(i, y, false), corner(i, y, true)]).flat();
  // the crown: every wall ends higher than the one before it, and has a back
  const first = floor(dice(seed, 5) * walls), tops = list(walls, i => tall * (1 - (crown * ((seed % 2 ? i + first : walls * 2 - i - first) % walls)) / (walls - 1))), low = min(...tops) - 0.016, rim: V3[] = [], back: V3[] = [];
  const inside = (p: V3, y: number, t = 0.17): V3 => between(p, core(y), t);
  tops.forEach((y, i) => {
    const before = tops[(i + walls - 1) % walls], a = corner(i, before, false), b = corner(i, y, true);
    rim.push(a, b);
    back.push(inside(a, before), inside(b, y));
  });
  const rows = wide.map(([y]) => y).filter(y => y < low), last = rows.length;
  k.loft([...rows.map(ring), rim, back, ring(low).map(p => inside(p, low))], (b, j) => (b > last ? DEEP : b === last ? PALE : j % 2 ? wall : RIB), { crease: 30, end: true, start: aloft });
  return { skin, walls, tall, tops, core, girth };
}

/** What luck gives to a window: most are dark, some come on at dusk, a very few never went out. */
const luck = (i: number, j: number, seed: number, more = 1): Stuff => {
  const v = dice(i, j, seed + 11);
  return v < 0.02 * more ? AWAKE : v < 0.075 * more ? DUSK : GLASS;
};
/** A pane on the skin of a shaft: longer on one side than on the other, like the doors. */
function pane(k: Kit, s: Raised, i: number, u: V2, y: V2, of: Stuff, slant = 0.22): void {
  const c = (y[1] - y[0]) * slant;
  k.face([s.skin(i, u[0], y[0] + c, 0.0009), s.skin(i, u[1], y[0], 0.0009), s.skin(i, u[1], y[1], 0.0009), s.skin(i, u[0], y[1] - c * 0.5, 0.0009)], of);
}
/** Seams between the plates of a wall, at no two walls at the same height. */
function seams(k: Kit, s: Raised, from: number, to: number, seed: number, gap = 0.075): void {
  for (let i = 0; i < s.walls; i++) for (let y = from + gap * dice(i, seed, 21), j = 0; y < min(to, s.tops[i] - 0.02); y += gap * (0.7 + 0.8 * dice(i, j++, seed + 22))) pane(k, s, i, [0.01, 0.99], [y, y + 0.0021], RIB, 0);
}
interface Glazing {
  seed: number;
  /** From how high to how high. */
  from: number;
  to?: number;
  /** Height of one storey. */
  storey?: number;
  /** How many more lights than usual. */
  lit?: number;
  /** So many windows beside each other. */
  across?: number;
}
/** Windows, wall by wall: rows of small ones, one long slot with bars across, or nothing at all. */
function glazing(k: Kit, s: Raised, o: Glazing): void {
  const { seed, from, to = 9, storey = 0.028, lit = 1, across = 1 } = o;
  for (let i = 0; i < s.walls; i++) {
    const kind = dice(i, seed, 1), top = min(to, s.tops[i]) - 0.014, slot = kind < 0.26, high = slot ? storey * 3.6 : storey, n = floor((top - from) / high);
    if (kind > 0.84) continue;
    for (let j = 0; j < n; j++) {
      const y0 = from + (j + (slot ? 0.05 : 0.14)) * high, y1 = from + (j + (slot ? 0.94 : 0.8)) * high;
      if (dice(i, j, seed + 3) < 0.05) continue;
      if (slot) pane(k, s, i, [0.38, 0.64], [y0, y1], luck(i, j, seed, lit), 0.05);
      else for (let q = 0; q < across; q++) pane(k, s, i, [(q + 0.24) / across, (q + 0.78) / across], [y0, y1], luck(i, j * 3 + q, seed, lit));
    }
  }
}

// ---- the parts of a street -------------------------------------------------------------------------------
/** The outline of a doorway: one side straight, one side bowed, the way everything here opens. */
const blade = (w: number, h: number): V2[] => [[-w / 2, 0], [w * 0.28, 0], [w * 0.5, h * 0.24], [w * 0.5, h * 0.7], [w * 0.16, h * 0.95], [-w / 2, h]];
/** Three sides, with the corners cut off, as points seen from above. */
const three = (r: number, cutOff: number, turn = 0): V2[] => list(3, (i): V2[] => {
  const p = (j: number): V3 => around(turn + j * 120, r), l = cutOff / (r * sqrt(3)), q = between(p(i), p(i + 2), l), s = between(p(i), p(i + 1), l);
  return [[q[0], q[2]], [s[0], s[2]]];
}).flat();
/** A place to stand on the skin of a shaft, looking out: its x runs along the wall, its y up the wall. */
function facing(k: Kit, s: Raised, i: number, u: number, y: number): Kit {
  const a = s.skin(i, u, y, 0.0004), b = s.skin(i, min(1, u + 0.2), y), out = unit(sub(s.skin(i, u, y, 0.01), s.skin(i, u, y))), side = unit(sub(b, s.skin(i, u, y)));
  const heading = (Math.atan2(-side[2], side[0]) * 180) / PI;
  return k.at(...a, heading, (-Math.asin(clamp(out[1], -1, 1)) * 180) / PI);
}

/** A doorway on a wall, and its door, which stands open. Every one of them does. */
function doorway(k: Kit, w: number, h: number, seed: number, step = true): void {
  const p = blade(w, h), grow = (d: number, z: number): V3[] => p.map(([x, y]) => [x + sign(x) * d, y > h * 0.5 ? y + d : y, z]);
  k.loft([grow(0.01, 0), grow(0.007, 0.012)], RIB, { crease: 20 });
  k.loft([grow(0.007, 0.012), grow(0.0025, 0.0115)], PALE, { crease: 20, worn: () => true });
  k.loft([grow(0.0025, 0.0115), grow(0, 0.0012)], SULPHUR, { crease: 20 });
  k.face(grow(0, 0.0012), HOLLOW);
  if (dice(seed, 2) < 0.55) k.at(-w * 0.22, h * 0.48, 0.002).patch(w * 0.14, h * 0.66, dice(seed, 3) < 0.35 ? AWAKE : DUSK);
  k.at(-w / 2 - 0.003, 0.004, 0.0115, -52 - 30 * dice(seed, 4)).plate(p.map(([x, y]): V2 => [(x + w / 2) * 0.94, y * 0.985]), 0.0036, DEEP, { bevel: 0, back: true });
  if (step) k.at(0, -0.034, 0.012).block(w * 1.55, 0.03, 0.032, PALE, { bevel: 0.003 });
}
/** Dust that the wind has laid against the foot of something round, highest on one side. */
function drift(k: Kit, r: number, out: number, high: number, seed: number, n = 14): void {
  const wind = seed * 77, rise = (a: number): number => 0.45 + 0.55 * cos(((a - wind) * PI) / 180), rough = (a: number, q: number): number => {
    const c = around(a, 1.4);
    return noise(c[0] + seed * 3.1, q, c[2]);
  };
  const rows = [[1, 0], [0.62, 0.16], [0.28, 0.62], [0, 1]].map(([d, h]) => list(n, (j): V3 => {
    const a = (j * 360) / n, far = out * (0.75 + 0.35 * rise(a) + 0.35 * rough(a, 1));
    return around(a, r + far * d, h ? 0.004 + high * h * (0.35 + 0.65 * rise(a) + 0.25 * rough(a, 5)) : -0.014);
  }));
  k.loft(rows, SAND, { crease: 89 });
}
/** The upper street where it goes round a tower: a deck with three sides, low walls along it, and a line of light under its edge. */
function collar(k: Kit, at: V3, outer: number, inner: number, turn: number): void {
  const here = k.at(...at), ring = (r: number, y: number): V3[] => three(r, r * 0.5, turn).map(([x, z]): V3 => [x, y, z]);
  here.loft([ring(inner, -0.016), ring(outer * 0.93, -0.01), ring(outer, 0.002), ring(outer, 0.017), ring(outer - 0.008, 0.017), ring(outer - 0.008, 0), ring(inner, 0)], b => (b === 5 ? PALE : b === 1 ? DEEP : b === 3 ? PALE : RIB), { crease: 25, worn: b => b === 3 });
}

// ---- streets in the air ----------------------------------------------------------------------------------
/** A piece of the upper street through these points: a floor, a low wall on both sides, a keel below, and a line of light under each edge. */
function street(k: Kit, path: V3[], w: number, ends = false): void {
  const half = w / 2, line: V2[] = [[-half * 0.3, -0.02], [half * 0.3, -0.02], [half, -0.007], [half + 0.003, 0], [half + 0.003, 0.018], [half - 0.005, 0.018], [half - 0.006, 0], [-half + 0.006, 0], [-half + 0.005, 0.018], [-half - 0.003, 0.018], [-half - 0.003, 0], [-half, -0.007]];
  const rings = path.map((p, i) => {
    const way = unit(sub(path[min(path.length - 1, i + 1)], path[max(0, i - 1)])), side = unit(cross(way, [0, 1, 0]));
    return line.map(([a, b]): V3 => add(add(p, side, a), [0, b, 0]));
  });
  const look = [RIB, DEEP, EDGE, PALE, PALE, WALL, PALE, WALL, PALE, PALE, EDGE, DEEP];
  k.loft(rings, (_b, j) => look[j], { crease: 20, worn: (_b, j) => j === 4 || j === 8, start: ends, end: ends });
}
/**
 * Steps for three feet: three tracks beside each other, and every next step is in the next track. It goes up towards -z, from the ground at
 * z = 0 to so high.
 */
function climb(k: Kit, w: number, high: number, run: number, n: number): void {
  const wide = w / 3, deep = run / n;
  for (let i = 0; i < n; i++) {
    const top = ((i + 1) * high) / n, z = -(i + 0.5) * deep;
    const own = k.at((((i * 2) % 3) - 1) * wide, 0, z - deep * 0.8), front = deep * 1.3;
    own.at(0, -0.05, 0).block(wide * 0.94, top + 0.043, deep * 2.6, i % 2 ? PALE : WALL, { bevel: 0, corner: 0 });
    own.at(0, top - 0.008, 0.002).block(wide * 0.99, 0.009, deep * 2.6 + 0.006, PALE, { bevel: 0.003, corner: 0 });
    own.at(0, top - 0.013, front + 0.0008).patch(wide * 0.94, 0.0042, EDGE);
    if (top > 0.1) own.at(0, top * 0.42, front + 0.001).window(0, 0, RIB, i % 3 ? GLASS : DUSK, { outline: blade(0.02, top * 0.4), rim: 0.003, deep: 0.003 });
  }
}

// ---- towers ----------------------------------------------------------------------------------------------
/** How a shaft that stands on the ground spreads at its foot. */
const spread = (r: number, tall: number, top = 0.78): V2[] => [[-0.07, r * 1.78], [0.045, r * 1.52], [0.13, r * 1.22], [UPPER - 0.02, r], [tall, r * top]];
/** Doors in a shaft: on which walls, how wide, how high, and how far above the ground. */
function doors(k: Kit, s: Raised, walls: number[], w: number, h: number, seed: number, y = 0.03): void {
  for (const i of walls) doorway(facing(k, s, i, 0.5, y), w, h, seed * 7 + i, y < 0.1);
}

/** One tower that leans, and a lower one that leans against it. */
function lone(k: Kit, seed: number, h: number, r: number, lean: V2, wall: Stuff): void {
  const turn = seed * 47, s = shaft(k, { foot: [0, 0, 0], head: [lean[0], h, lean[1]], wide: spread(r, h), folds: 3, turn, twist: 9, crown: 0.24, seed, wall });
  glazing(k, s, { seed, from: UPPER + 0.03, storey: h > 0.6 ? 0.031 : 0.028 });
  glazing(k, s, { seed: seed + 40, from: 0.19, to: UPPER });
  seams(k, s, 0.05, 0.3, seed, 0.13);
  doors(k, s, [1, 5], r * 0.8, 0.15, seed);
  collar(k, s.core(UPPER), r * 2.05, r * 0.9, turn);
  const a = around(turn + 150, r * 1.7), low = shaft(k, {
    foot: a, head: add(between(a, s.core(0.2), 0.4), [0, 0.2 + 0.08 * dice(seed), 0]), wide: [[-0.07, r * 1.32], [0.06, r], [0.4, r * 0.75]],
    folds: 2, turn: turn + 90, crown: 0.3, seed: seed + 5, wall: PALE,
  });
  glazing(k, low, { seed: seed + 5, from: 0.07 });
  drift(k, r * 2.1, r * 1.5, 0.035, seed, 11);
}

/** Shafts that lean together, hold each other at the waist, and part again. Straight lines, all of them: only the whole is bent. */
interface Lean { /** Where it stands: degrees round, and how far out. */ stand: V2; /** Where it is going, at the height `high`. */ goes: V2; /** Where it stops. */ top: number; wall: Stuff }
function leaning(k: Kit, seed: number, r: number, high: number, list3: Lean[], door: V2, across = 1): Raised[] {
  return list3.map(({ stand, goes, top, wall }, i) => {
    const foot = around(stand[0], stand[1]), aim = around(goes[0], goes[1], high), head = between(foot, aim, top / high);
    const s = shaft(k, { foot, head, wide: spread(r, top, 0.72), folds: 3, turn: stand[0] + 20, twist: 10, crown: 0.2, seed: seed + i, wall });
    glazing(k, s, { seed: seed + i, from: 0.2, storey: 0.027, across });
    seams(k, s, 0.05, 0.3, seed + i, 0.09);
    doors(k, s, [(8 + i * 5) % 9], door[0], door[1], seed + i);
    drift(k.at(...foot), r * 1.75, 0.055, 0.03, seed + i * 3, 12);
    collar(k, s.core(UPPER), r * 2.1, r * 0.9, stand[0] + 20);
    return s;
  });
}
/** Where they meet: a hall as wide as all of them together, and most of its people never switched off the light. */
function waist(k: Kit, at: V3, r: number, h: number, turn: number, seed: number, lit = 3): void {
  const s = shaft(k, { foot: add(at, [0, -h / 2, 0]), head: add(at, [0, h / 2, 0]), wide: [[0, r * 0.72], [h * 0.2, r], [h * 0.78, r * 1.04], [h, r * 0.8]], folds: 3, turn, twist: 8, crown: 0.12, seed, wall: PALE, aloft: true });
  glazing(k, s, { seed, from: h * 0.2, to: h * 0.84, storey: 0.022, lit, across: 2 });
}
/** Two that lean together, with the upper street going through between them. */
function pair(k: Kit, seed: number, stand: number, high: number, tops: V2, r: number, walls: [Stuff, Stuff]): void {
  const legs = leaning(k, seed, r, high, [
    { stand: [90, stand], goes: [292, stand * 0.62], top: tops[0], wall: walls[0] }, { stand: [270, stand], goes: [112, stand * 0.62], top: tops[1], wall: walls[1] },
  ], [0.034, 0.17]);
  const t = 1 / 1.62, meet = between(legs[0].core(high * t), legs[1].core(high * t), 0.5);
  waist(k, [meet[0], high * t, meet[2]], r * 1.75, high * 0.17, seed * 20, seed + 7);
  const [a, b] = legs.map(s => s.core(UPPER)), way = unit(sub(a, b));
  street(k, [add(a, way, -r * 1.2), add(b, way, r * 1.2)], 0.044);
}

/** Three towers on three feet. Nobody ever walked up: in the middle, from the waist down to the ground, goes a thread of light, and that was the way. */
function trine(k: Kit, seed: number): void {
  const far = 0.16, r = 0.038, high = 1.05, legs = leaning(k, seed, r, high, [0, 1, 2].map((i): Lean => (
    { stand: [i * 120 + 20, far], goes: [i * 120 + 160, 0.122], top: [1.12, 0.83, 0.97][i], wall: [WALL, DEEP, PALE][i] }
  )), [0.036, 0.19]);
  waist(k, [0, 0.61, 0], 0.092, 0.15, 60, seed + 7, 4);
  const hop = (y: number, i: number, w: number): void => {
    const a = legs[i].core(y), b = legs[(i + 1) % 3].core(y), way = unit(sub(b, a));
    street(k, [add(a, way, r * 0.8), add(b, way, -r * 0.8)], w);
  };
  for (const i of [0, 1, 2]) hop(UPPER, i, 0.04);
  hop(0.8, 1, 0.03);
  // the thread, and the plate where it comes down
  k.at(0, -0.05, 0).prism(three(0.056, 0.026, 60), 0.064, DEEP, { bevel: 0.004, corner: 0 });
  k.at(0, 0.0142, 0).prism(three(0.034, 0.015, 60), 0.002, like(AWAKE, { glow: 0.38 }), { bevel: 0, corner: 0 });
  k.tube([[0, 0.016, 0], [0, 0.55, 0]], 0.0016, 3, like(AWAKE, { glow: 0.42 }));
}

/** Low houses that have grown together. */
interface House { at: V2; r: number; h: number; folds: number; wall: Stuff; /** Walls with a door in them. */ doors: number[] }
function low(k: Kit, seed: number, houses: House[]): void {
  houses.forEach(({ at: [x, z], r, h, folds, wall, doors: open }, i) => {
    const s = shaft(k, { foot: [x, 0, z], head: [x * 0.8, h, z * 0.8], wide: [[-0.07, r * 1.34], [0.06, r * 1.06], [h, r * 0.86]], folds, turn: seed * 31 + i * 50, twist: 4, crown: 0.36, seed: seed * 5 + i, wall });
    glazing(k, s, { seed: seed * 9 + i, from: h < 0.22 ? 0.07 : 0.13, storey: 0.026, lit: 1.6 });
    seams(k, s, 0.05, 0.13, seed * 3 + i, 0.07);
    for (const j of open) doors(k, s, [j], min(0.042, r * 0.52), min(0.17, s.tops[j] - 0.055), seed + i * 4);
  });
}

// ---- things that stand in the street ---------------------------------------------------------------------
/** The upper street where it is on its own: steps up to it, and piers that hold it. It stops halfway, with a clean edge. */
function span(k: Kit, seed: number): void {
  const deck: V3[] = [[-0.2, UPPER, 0.0], [-0.02, UPPER, 0.0], [0.15, UPPER, -0.03], [0.34, UPPER, -0.09]];
  street(k, deck, 0.074, true);
  const pier = (x: number, z: number, i: number): void => {
    const s = shaft(k, { foot: [x + 0.03, 0, z], head: [x, UPPER - 0.012, z], wide: [[-0.09, 0.05], [0, 0.047], [0.07, 0.03], [0.2, 0.021], [0.29, 0.03]], folds: 1, turn: 30 + i * 60, seed: seed + i, wall: WALL });
    for (let j = 0; j < 3; j++) pane(k, s, j, [0.4, 0.6], [0.1, 0.25], luck(j, i, seed, 2), 0.05);
    drift(k.at(x + 0.03, 0, z), 0.05, 0.05, 0.022, seed + i, 10);
  };
  pier(0.02, -0.004, 1);
  pier(0.24, -0.06, 2);
  climb(k.at(-0.42, 0, 0, -90), 0.13, UPPER, 0.2, 7);
  // a gate that asks nobody anything any more
  const gate = shaft(k, { foot: [0.15, UPPER - 0.015, -0.03], head: [0.155, UPPER + 0.16, -0.032], wide: [[0, 0.058], [0.04, 0.05], [0.18, 0.04]], folds: 2, turn: 12, crown: 0.3, seed: seed + 9, wall: PALE, aloft: true });
  glazing(k, gate, { seed: seed + 9, from: 0.05, storey: 0.024, lit: 4 });
}

/**
 * What they travelled in: as high and narrow as they were themselves, in three parts with folds between them. It stopped here, halfway round
 * a bend, with its doors open, and the light in it is still on. It glides: there is nothing under it but air.
 */
function tram(k: Kit): void {
  const up = 0.022, part = 0.2, fold = 0.026, line: V2[] = [[-0.026, 0], [0.026, 0], [0.046, 0.04], [0.045, 0.158], [0.026, 0.2], [-0.008, 0.216], [-0.041, 0.168], [-0.046, 0.04]];
  /** Where it is, so far from its middle, and which way it goes there. */
  const at = (d: number): Kit => {
    const bend = clamp((d - part * 0.5) / fold) * 13 - clamp((-d - part * 0.5) / fold) * 7, half = part / 2 + fold / 2, x = clamp(d, -half, half), rest = d - x, a = (bend * PI) / 180;
    return k.at(x + rest * cos(a), up, -rest * Math.sin(a), bend);
  };
  const ring = (d: number, size: number, lift = 0): V3[] => { const own = at(d); return line.map(([z, y]) => own.where([0, 0.09 + (y - 0.09) * size + lift, z * size])).reverse(); };
  const ends = part * 1.5 + fold, stops: [number, number, number?][] = [
    [-ends - 0.085, 0.12, -0.02], [-ends - 0.05, 0.62, -0.006], [-ends, 1], [-part / 2 - fold, 1], [-part / 2 - fold * 0.8, 0.84], [-part / 2 - fold * 0.5, 0.93], [-part / 2 - fold * 0.2, 0.84],
    [-part / 2, 1], [part / 2, 1], [part / 2 + fold * 0.2, 0.84], [part / 2 + fold * 0.5, 0.93], [part / 2 + fold * 0.8, 0.84], [part / 2 + fold, 1], [ends, 1], [ends + 0.05, 0.62, -0.006], [ends + 0.085, 0.12, -0.02],
  ];
  const world = (r: V3[]): V3[] => r;
  const bellows = new Set([3, 4, 5, 6, 8, 9, 10, 11]), m = line.length;
  const inner = new Kit(undefined, k.store);
  inner.loft(stops.map(([d, size, lift]) => world(ring(d, size, lift))), (b2, j) => {
    const side = m - 2 - j;
    return bellows.has(b2) ? RIB : side === 4 || side === 5 ? DEEP : side === 0 || side === 1 || side === 7 ? DEEP : b2 < 2 || b2 > 12 ? WALL : PALE;
  }, { crease: 26, start: true, end: true });
  for (const q of [-1, 0, 1]) {
    const mid = q * (part + fold), own = at(mid);
    own.bar([-part / 2 + 0.01, 0.214, 0.006], [part / 2 - 0.01, 0.214, 0.006], 0.005, 0.004, SULPHUR);
    for (const x of [-0.05, 0.05]) {
      const door = own.at(x, 0.026, 0.0452, 0, 0.6), p = blade(0.046, 0.138);
      door.window(0, 0, WALL, HOLLOW, { outline: p, rim: 0.0045, deep: 0.004 });
      door.at(-0.011, 0.068, 0.0026).patch(0.007, 0.11, AWAKE);
      door.at(0.029, 0.002, 0.003, 64).plate(p.map(([a2, y]): V2 => [a2 + 0.025, y]), 0.003, WALL, { bevel: 0, back: true });
      own.at(x, 0.1, -0.0444, 180, -2.2).window(0.07, 0.06, RIB, x * q > 0 ? AWAKE : GLASS, { rim: 0.003, deep: 0.003 });
    }
    own.at(0, -0.01, 0).prism(three(0.034, 0.016, 90), 0.014, RIB, { bevel: 0.002, corner: 0, bottom: true });
    own.at(0, 0.0125 - up, 0).face([[-0.04, 0, 0.012], [0.04, 0, 0.012], [0.04, 0, -0.012], [-0.04, 0, -0.012]], like(AWAKE, { glow: 0.36 }));
  }
}

/** A lamp: three reeds that wind round each other, and between their tips a blade of light. */
function lantern(k: Kit, h: number, on: Stuff): void {
  k.at(0, -0.03, 0).prism(three(0.026, 0.012, 60), 0.038, DEEP, { bevel: 0.003, corner: 0, taper: 0.75 });
  for (let i = 0; i < 3; i++) {
    const at = (deg: number, r: number, y: number): V3 => around(i * 120 + deg, r, y * h), last = 1 + i * 0.07;
    k.tube([at(0, 0.019, 0), at(50, 0.008, 0.34), at(120, 0.0075, 0.56), at(170, 0.0125, 0.78), at(200, 0.004, last)], [0.0052, 0.0042, 0.0038, 0.0034, 0.0016], 3, RIB, { crease: 50 });
  }
  k.at(0, h * 0.6, 0).round([[0.002, 0], [0.0062, h * 0.12], [0.0056, h * 0.26], [0.0006, h * 0.38]], 3, on, { crease: 0 });
}
/** Pipes that come up to breathe and go down again, always three together. */
function pipes(k: Kit, long: number, r: number): void {
  for (const [i, z] of [-r * 2.6, 0, r * 2.6].entries()) {
    const h = r * (2 + i * 0.5), x = (i - 1) * r * 2;
    k.tube([[-long + x, -0.02, z], [-long + r * 2 + x, h * 0.8, z], [-long + r * 5 + x, h, z], [long - r * 5 + x, h, z], [long - r * 2 + x, h * 0.8, z], [long + x, -0.02, z]], r, 6, i === 1 ? PALE : RIB, { crease: 60 });
  }
  k.at(long * 0.12, -0.02, 0).block(r * 5, r * 5.4, r * 10, DEEP, { bevel: 0.003 });
  k.at(long * 0.12, r * 3.4 - 0.004, 0).patch(0.001, 0.001, HOLLOW);
  k.at(long * 0.12 + r * 2.5, r * 1.4, r * 1.5, 90).patch(r * 1.2, r * 1.6, AWAKE);
}
/** What they carried: narrow cases with one straight side, put down in a row by people who would be back in a minute. One has fallen over. */
function luggage(k: Kit, n: number, seed: number): void {
  for (let i = 0; i < n; i++) {
    const h = 0.062 + 0.026 * dice(i, seed), w = h * 0.36, down = i === n - 2, of = [PALE, DEEP, WALL][floor(dice(i, seed, 3) * 3)], lean = 5 * (dice(i, seed, 4) - 0.5);
    const own = k.at((i - n / 2) * 0.034 + (down ? 0.012 : 0), down ? 0.012 : -0.005, 0.014 * (dice(i, seed, 6) - 0.5), 62 + 26 * dice(i, seed, 5), down ? 86 : 0, lean);
    own.at(0, 0, -0.007).plate(blade(w, h), 0.014, of, { bevel: 0.0028, back: true });
    own.at(-w * 0.1, h * 0.62, 0).block(w * 0.96, 0.005, 0.0165, i % 3 ? RIB : SULPHUR, { bevel: 0, corner: 0 });
  }
}
/** A plate that came off a wall, folds and all, and has lain here since. */
function fallen(k: Kit, w: number, l: number, seed: number): void {
  const n = 3, ring = (z: number, y: number): V3[] => list(n * 2 + 1, (i): V3 => [(i / (n * 2) - 0.5) * w, y + (i % 2 ? 0.011 : 0), z + 0.02 * dice(i, seed)]);
  k.loft([ring(l / 2, 0.004), ring(-l / 2, 0.012)], (_b, j) => (j % 2 ? RIB : WALL), { open: true, crease: 0, thin: true });
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) k.at((i / n - 0.5) * w + w * 0.085, 0.0145 + j * 0.0016, l * (0.26 - j * 0.24), 0, -87, 0).at(0, 0, 0.001).patch(w * 0.09, l * 0.13, GLASS);
}
/** A way down to the street below, open, with light coming up. */
function hatch(k: Kit, r: number): void {
  k.at(0, -0.04, 0).loft([three(r * 1.25, r * 0.5), three(r * 1.2, r * 0.5), three(r, r * 0.42), three(r * 0.97, r * 0.42)].map((p, i) => p.map(([x, z]): V3 => [x, [0, 0.052, 0.054, 0.043][i], z])), b => (b === 2 ? SULPHUR : PALE), { crease: 20, worn: b => b === 1 });
  k.at(0, 0.0032, 0).prism(three(r * 0.97, r * 0.42), 0.0006, AWAKE, { bevel: 0, corner: 0 });
  k.at(...around(60, r * 0.6, 0.01), 60, 24).plate(three(r * 0.96, r * 0.42, 180).map(([x, z]): V2 => [x, z + r * 0.52]), 0.005, DEEP, { bevel: 0.0015, back: true });
}

/** What is left of an outline on one side of a line: everything that lies no further than d in the direction n. */
const sliced = (p: V2[], n: V2, d: number): V2[] => p.flatMap((a, i): V2[] => {
  const b = p[(i + 1) % p.length], u = a[0] * n[0] + a[1] * n[1] - d, v = b[0] * n[0] + b[1] * n[1] - d, cross2: V2 = [mix(a[0], b[0], u / (u - v)), mix(a[1], b[1], u / (u - v))];
  return u <= 0 ? (v <= 0 ? [a] : [a, cross2]) : v <= 0 ? [cross2] : [];
});
const STATUE = stuff('bronze', '#7b7384', { worn: 0.6, bare: '#d6cbbb', dirty: 0.5, vary: 0.04 });
/** What a monument stands on: three steps, and dust. */
function plinth(k: Kit, r: number, turn: number, seed: number): void {
  k.at(0, -0.06, 0).prism(three(r * 1.25, r * 0.55, turn), 0.076, PALE, { bevel: 0.004, corner: 0 });
  k.at(0, 0.014, 0).prism(three(r, r * 0.45, turn), 0.014, DEEP, { bevel: 0.003, corner: 0 });
  drift(k, r * 0.98, r * 0.8, 0.026, seed, 12);
}
/** A door that leads nowhere, as high as they made them. Somebody cut it into pieces, and the pieces hang in the air: the higher, the further they have drifted. */
function monument(k: Kit, h: number, seed: number): void {
  const w = h * 0.4, whole = blade(w, h), cuts = [0.2, 0.34, 0.5, 0.62, 0.76, 0.88], a = 0.42, n: V2 = [Math.sin(a), cos(a)];
  plinth(k, h * 0.28, 30, seed);
  k.at(0, 0.0282, 0).prism(three(h * 0.09, h * 0.04, 30), 0.0012, AWAKE, { bevel: 0, corner: 0 });
  list(cuts.length + 1, i => {
    const from = i ? cuts[i - 1] * h * 0.98 : -9, to = i < cuts.length ? cuts[i] * h * 0.98 : 9, q = i / cuts.length, off = (d: number): number => q * q * h * 0.14 * (dice(i, seed, d) - 0.5);
    const piece = sliced(sliced(whole, n, to), [-n[0], -n[1]], -from);
    if (piece.length > 2) k.at(off(1), 0.034 + 0.012 * i + 0.03 * q * q, off(2) - 0.014, 24 * q * q * (dice(i, seed) - 0.3) + 14, 0, 9 * q * (dice(i, seed, 4) - 0.5)).plate(piece, 0.03, STATUE, { bevel: 0.003, back: true, crease: 20 });
  });
}
/** Three of those doors in a ring, turned to each other. What they look at has no edges that touch anything. */
function council(k: Kit, h: number, seed: number): void {
  plinth(k, h * 0.42, 0, seed);
  for (let i = 0; i < 3; i++) {
    const own = k.ring(i * 120 + 60, h * 0.27, 0.02).at(0, 0, 0, 180 + 14, 9);
    own.plate(blade(h * 0.3, h * [1, 0.86, 0.93][i]), 0.02, STATUE, { bevel: 0.003, back: true, crease: 20 });
    own.at(0, h * 0.1, 0.0206).plate(blade(h * 0.1, h * 0.5), 0.001, i ? DUSK : AWAKE, { bevel: 0 });
  }
  k.at(0, h * 0.42, 0, 20, 12, 8).round([[0, 0], [h * 0.085, h * 0.12], [h * 0.06, h * 0.2], [0, h * 0.34]], 3, SULPHUR, { crease: 0 });
}

// ---- the ground ------------------------------------------------------------------------------------------
/** Half the distance between two sides of a tile, and how far a point is from the middle in those terms. */
const SIDE = 0.87 * 0.8660254, hexed = (x: number, z: number): number => max(abs(x), abs(x) * 0.5 + abs(z) * 0.8660254);
/**
 * The square is paved with three-sided slabs. ROWS of them reach from the middle to the edge, so the pattern runs on from tile to tile. Every
 * slab has a level of its own: 0 is the street, above it are steps for them (and climbs for us), below it is the street underneath.
 */
const ROWS = 5, ROW = SIDE / ROWS, EDGELONG = 0.87 / ROWS, STONE = 0.02;
/** Which slab a point is on, counted in rows in three directions. The third follows from the other two, and says which way the slab points. */
type Spot = [a: number, b: number, c: number];
const spotOf = (x: number, z: number): Spot => [floor(x / ROW), floor((x * 0.5 + z * 0.8660254) / ROW), floor((x * -0.5 + z * 0.8660254) / ROW)];
const upright = ([a, b, c]: Spot): boolean => a === b - c;
const heightOf = (level: number): number => STONE + level * (level > 0 ? 0.036 : 0.048);
const PAVED = [stuff('concrete', '#8f8b95', { worn: 0.3, bare: '#c9c1b6', dirty: 0.3, vary: 0.09 }), stuff('concrete', '#a39d9c', { worn: 0.3, bare: '#d3cabb', dirty: 0.3, vary: 0.08 }), stuff('concrete', '#77727f', { worn: 0.3, bare: '#b9b0ab', dirty: 0.3, vary: 0.08 })];
/** A line of light in the paving. */
const LINE = like(lamplight('#7d744f'), { on: 'sand' });

interface Quarter {
  seed: number;
  level: (s: Spot) => number;
  /** Where people used to walk: footprints in the dust, three at a time. */ prints: V2[];
  /** Three lines of light in the paving, for whatever used to glide there: from, to. */ lines: [V2, V2][];
}
function quarter({ seed, level, prints, lines }: Quarter): Model {
  const r = rand(seed * 71 + 5), bed = (x: number, z: number): number => heightOf(level(spotOf(x, z)));
  const ways = list(6, i => around(i * 60 + 15, 1)), nearby = (x: number, z: number, far: number, pick: (...v: number[]) => number, from: number): number => ways.reduce((v, w) => pick(v, bed(x + w[0] * far, z + w[2] * far)), from);
  /** Dust over the slabs: thin where it is blown away, thick against whatever stands up, and never right on an edge. */
  const dust = (x: number, z: number): number => {
    const heap = fbm(x * 2.6 + seed * 7, 3, z * 2.6, 3), far = ease(0.2, 0.6, hypot(x, z)), low = nearby(x, z, 0.012, min, bed(x, z));
    const wave = 0.0016 * Math.sin((x * 0.6 + z * 0.8) * 150 + 5 * noise(x * 5, seed, z * 5)) * ease(0, 0.4, heap);
    const lean = min(0.03, (nearby(x, z, 0.028, max, low) - low) * 0.34 + (nearby(x, z, 0.065, max, low) - low) * 0.16);
    return low - 0.0035 + (0.009 + 0.012 * far) * heap + wave + lean * (0.7 + heap);
  };
  // the mesher finds out how high people stand by going straight down from y = 1.2: they stand on the slabs, not in the dust under them
  let column: V2 = [NaN, NaN];
  const ground = field((x, y, z) => {
    if (y === 1.2) column = [x, z];
    if (x === column[0] && z === column[1]) return (y - max(dust(x, z), bed(x, z))) * 0.8;
    return max((y - dust(x, z)) * 0.8, hexed(x, z) - SIDE + 0.006);
  }, [0, 0, 0, 1]);

  const tile = structure(`drowned_${seed}`, k => {
    /** One slab, or a piece of one: worn edges, a little out of true, and stone all the way down to what lies next to it. */
    const lay = (tri: V2[], of: Stuff, y: number, feet: number[], tilt: V2): void => {
      const c: V2 = [(tri[0][0] + tri[1][0] + tri[2][0]) / 3, (tri[0][1] + tri[1][1] + tri[2][1]) / 3];
      const at = (d: number, up: (i: number) => number): V3[] => tri.map(([x, z], i) => {
        const [a, b] = tri[(i + 2) % 3], [e, f] = tri[(i + 1) % 3], u = unit([a - x, 0, b - z]), v = unit([e - x, 0, f - z]), l = d / max(0.3, hypot(...cross(u, v)));
        return [x + (u[0] + v[0]) * l, up(i), z + (u[2] + v[2]) * l];
      });
      const top = (i: number, down: number): number => y - down + (tri[i][0] - c[0]) * tilt[0] + (tri[i][1] - c[1]) * tilt[1];
      k.loft([at(0.002, i => min(top(i, 0.02), min(feet[i], feet[(i + 2) % 3]) - 0.012)), at(0.002, i => top(i, 0.0034)), at(0.0062, i => top(i, 0))], of, { crease: 0, end: true, worn: b => b === 1 });
    };
    const corner = (i: number, j: number): V2 => [j * ROW, (i + j / 2) * EDGELONG];
    for (let j = -ROWS; j < ROWS; j++) for (let i = -ROWS * 2; i <= ROWS * 2; i++) for (const up of [0, 1]) {
      const tri = (up ? [corner(i + 1, j), corner(i, j + 1), corner(i, j)] : [corner(i + 1, j + 1), corner(i, j + 1), corner(i + 1, j)]);
      const mid: V2 = [(tri[0][0] + tri[1][0] + tri[2][0]) / 3, (tri[0][1] + tri[1][1] + tri[2][1]) / 3];
      if (hexed(...mid) > SIDE) continue;
      const own = level(spotOf(...mid)), y = heightOf(own);
      /** How high it is on the other side of each edge. */
      const beside = tri.map((p, n): number => {
        const q = tri[(n + 1) % 3], e: V2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], o: V2 = [e[0] + (e[0] - mid[0]) * 0.3, e[1] + (e[1] - mid[1]) * 0.3];
        return hexed(...o) > SIDE ? (own < 0 ? y : -0.2) : bed(...o);
      });
      const places = [mid, ...tri.map((p): V2 => [mix(p[0], mid[0], 0.16), mix(p[1], mid[1], 0.16)])], free = beside.every(v => v > y - 0.01);
      const of = PAVED[own > 0 ? 1 : up ? (r() < 0.8 ? 0 : 2) : r() < 0.75 ? 1 : 0], tilt = (): V2 => [(r() - 0.5) * 0.02, (r() - 0.5) * 0.02], chance = r();
      if (own < -2 || (free && (places.every(p => dust(...p) > y + 0.001) || (chance < 0.05 && hypot(...mid) > 0.3)))) continue;
      if (free && chance < 0.25) { // cracked, from one corner to the side across
        const c = floor(r() * 3), a = tri[c], b = tri[(c + 1) % 3], d = tri[(c + 2) % 3], t = 0.3 + 0.4 * r(), e: V2 = [mix(b[0], d[0], t), mix(b[1], d[1], t)];
        lay([a, b, e], of, y - 0.003 * r(), [y, y, y], [tilt()[0] * 2, tilt()[1] * 2]);
        lay([a, e, d], of, y + 0.001, [y, y, y], tilt());
      } else lay(tri, of, y + 0.002 * (r() - 0.5), beside, free ? tilt() : [0, 0]);
      // where it goes down far enough there are doors in the wall, and somebody left the light on
      tri.forEach((p, n) => {
        const q = tri[(n + 1) % 3], deep = y - beside[n];
        if (deep < 0.12 || beside[n] < -0.19) return;
        const wall = k.at((p[0] + q[0]) / 2, beside[n] + 0.012, (p[1] + q[1]) / 2, (Math.atan2(-(q[1] - p[1]), q[0] - p[0]) * 180) / PI);
        for (const u of [-0.042, 0.042]) wall.at(u, 0, -0.001).window(0, 0, RIB, [AWAKE, DUSK, DUSK, HOLLOW][floor(dice(i, j + n, seed + u * 50) * 4)], { outline: blade(0.036, deep * 0.7), rim: 0.0045, deep: 0.004 });
      });
    }
    // lines of light, for whatever used to glide here
    for (const [from, to] of lines) for (const side of [-0.02, 0, 0.02]) {
      const way = unit([to[0] - from[0], 0, to[1] - from[1]]), n = 11;
      for (let i = 0; i < n; i++) {
        const [a, b] = [i + 0.08, i + 0.92].map((t): V3 => { const x = mix(from[0], to[0], t / n) + way[2] * side, z = mix(from[1], to[1], t / n) - way[0] * side; return [x, bed(x, z) + 0.0016, z]; });
        if (abs(a[1] - b[1]) > 0.002 || (dust(a[0], a[2]) > a[1] + 0.002 && dust(b[0], b[2]) > b[1] + 0.002)) continue;
        const w = 0.0019, across: V3 = [way[2] * w, 0, -way[0] * w];
        k.face([sub(a, across), sub(b, across), add(b, across), add(a, across)].reverse(), LINE);
      }
    }
    // footprints: a hollow in the dust by day, and at night a light in every hollow
    const steps = new Mesh();
    for (let i = 1, t = 0; i < prints.length; i++) {
      const [ax, az] = prints[i - 1], [bx, bz] = prints[i], l = hypot(bx - ax, bz - az), way = (Math.atan2(bx - ax, bz - az) * 180) / PI;
      for (; t < l; t += 0.074) for (const [side, on] of [[-0.022, 0], [0.002, 0.025], [0.026, -0.01]]) {
        const chance = dice(i, floor(t * 99), floor(side * 999)), here = k.at(mix(ax, bx, t / l), 0, mix(az, bz, t / l), way);
        if (chance < 0.12) continue;
        const [x, , z] = here.where([side + (chance - 0.5) * 0.007, 0, on + (dice(floor(chance * 999)) - 0.5) * 0.01]), own = k.at(x, 0, z, way + (chance - 0.5) * 26);
        const at = (u: number, v: number): V3 => { const [p, , q] = own.where([u, 0, v]); return [p, max(dust(p, q) + 0.0013, bed(p, q) + 0.0021), q]; };
        const bare = dust(x, z) < bed(x, z), look = (deep: string, edge: string): string => (bare ? edge : deep);
        const mid = steps.point(at(0, -0.001), [0, 1, 0], { on: 'sand', rgb: rgb(look('#857961', '#87817f')), lamp: 0.5 });
        const rim = [[0, 0.0155], [-0.0046, 0.006], [-0.003, -0.012], [0.0034, -0.0115], [0.0044, 0.005]].map(([u, v]) => steps.point(at(u, v), unit([-u * 60, 1, -v * 20]), { on: 'sand', rgb: rgb(look('#a3977d', '#9d9799')) }));
        rim.forEach((p, n) => steps.face(mid, rim[(n + 1) % rim.length], p));
      }
      t -= l;
    }
    k.mesh(steps);
    // grit, where the wind cannot reach it
    const grit = new Mesh();
    for (let i = 0, n = 0; i < 1500 && n < 70; i++) {
      const x = (r() * 2 - 1) * SIDE, z = (r() * 2 - 1) * 0.87, here = bed(x, z), shelter = nearby(x, z, 0.04, max, here) > here + 0.01;
      if (hexed(x, z) > SIDE - 0.03 || r() > (shelter ? 0.7 : 0.08)) continue;
      const q = 0.003 + 0.007 * r() ** 2, c = rgb(['#a39d9c', '#8f8b95', '#c2b79d'][n % 3]);
      chip(grit, [x, max(dust(x, z), here), z], [q, q * 0.6, q * 0.8], [r() - 0.5, 2, r() - 0.5], up => ({ on: 'concrete', rgb: [c[0] * (0.8 + 0.25 * up[1]), c[1] * (0.8 + 0.25 * up[1]), c[2] * (0.8 + 0.25 * up[1])] }), seed * 100 + n++);
    }
    k.mesh(grit);
  }, {
    ...CITY, high: 0.0001, much: 0, reach: 0.09, clay: () => paint(ground, 'sand', DUST, { vary: 0 }), res: 0.0145, tris: 1480, wear: 0.4, most: 6000, bounds: [[-0.88, -0.25, -0.9], [0.88, 0.17, 0.9]],
    look: ([x, y, z], n, m, open) => {
      const hue = fbm(x * 3.3 - seed, 7, z * 3.3, 3), light = 1 + 0.24 * hue + 0.1 * noise(x * 23, 1, z * 23) - (1 - open) * 0.3 - (n[1] < 0.4 ? 0.12 : 0);
      m.r = clamp(m.r * light); m.g = clamp(m.g * light * (1 - 0.02 * hue)); m.b = clamp(m.b * light * (1 - 0.08 * hue));
    },
  });
  tile.walk = true;
  return tile;
}

const TILES: Model[] = [
  quarter({
    seed: 1, prints: [[-0.62, 0.2], [-0.3, 0.3], [0.05, 0.24], [0.3, -0.02], [0.42, -0.36]], lines: [[[0.37, 0.62], [0.37, -0.62]]],
    // a street runs below, along one side, and steps go down to it; on the other side everything goes up
    level: s => {
      const [a, b] = s;
      if (a === 3) return b >= 4 ? (upright(s) ? -1 : 0) : b === 3 ? (upright(s) ? -3 : -2) : -4;
      if (a === -4) return b > 0 || b < -4 ? 0 : 1;
      if (a < -4) return b > 1 ? 1 : b < -4 ? 0 : 2;
      return 0;
    },
  }),
  quarter({
    seed: 2, prints: [[0.3, 0.42], [0.1, 0.16], [-0.2, 0.05], [-0.4, -0.14], [-0.7, -0.18]], lines: [[[-0.7, 0.1], [-0.14, 0.42]], [[-0.14, 0.42], [0.26, 0.66]]],
    // a square that goes down in steps, with doors all round it
    level: s => {
      const [a, b, c] = s;
      if (b <= -4) return a < -2 ? 0 : a > 1 ? (upright(s) ? 0 : -1) : b === -4 ? (upright(s) ? -2 : -1) : -4;
      if (c === -4) return a > 1 ? 1 : 0;
      if (c < -4) return a > 1 ? 2 : 1;
      return b >= 4 && a < 2 ? 1 : 0;
    },
  }),
  quarter({
    seed: 3, prints: [[0.62, 0.14], [0.3, 0.1], [0.02, 0.2], [-0.24, 0.1], [-0.42, -0.1], [-0.6, -0.17]], lines: [[[0.66, -0.08], [0.16, -0.36]], [[0.16, -0.36], [-0.12, -0.7]]],
    // a three-sided well with steps down into it, and a stand on the other side for whoever came to watch
    level: ([a, b, c]) => {
      if (a <= -3 && b <= -3 && c >= 0) return [-4, -2, -1][max(0, a + 5)]; // just past the edge there is one more row
      if (b >= 4) return a < -1 ? 0 : a > 2 ? 1 : 2;
      return b === 3 && a >= -1 && a <= 2 ? 1 : 0;
    },
  }),
];

const TOWERS: [string, (k: Kit) => void][] = [
  ['drowned_trine_1', k => trine(k, 3)],
  ['drowned_pair_1', k => pair(k, 2, 0.13, 0.86, [0.9, 0.7], 0.042, [WALL, DEEP])],
  ['drowned_pair_2', k => pair(k, 5, 0.11, 0.72, [0.6, 0.78], 0.044, [PALE, WALL])],
  ['drowned_shard_1', k => lone(k, 1, 0.66, 0.048, [0.05, 0.015], WALL)],
  ['drowned_shard_2', k => lone(k, 4, 0.5, 0.053, [-0.03, 0.03], PALE)],
  ['drowned_shard_3', k => lone(k, 6, 0.8, 0.046, [0.03, -0.06], DEEP)],
  ['drowned_low_1', k => low(k, 1, [
    { at: [0, 0], r: 0.088, h: 0.25, folds: 3, wall: WALL, doors: [0, 4] }, { at: [0.115, -0.03], r: 0.06, h: 0.33, folds: 2, wall: PALE, doors: [3] }, { at: [-0.1, 0.035], r: 0.052, h: 0.2, folds: 2, wall: DEEP, doors: [] },
  ])],
  ['drowned_low_2', k => low(k, 2, [
    { at: [0, 0], r: 0.075, h: 0.36, folds: 3, wall: PALE, doors: [1, 6] }, { at: [-0.1, -0.02], r: 0.066, h: 0.24, folds: 2, wall: WALL, doors: [2] }, { at: [0.09, 0.05], r: 0.05, h: 0.19, folds: 2, wall: WALL, doors: [] },
  ])],
];
const STREET: [string, (k: Kit) => void][] = [
  ['drowned_span_1', k => span(k, 3)],
  ['drowned_tram_1', k => tram(k)],
  ['drowned_lamp_1', k => lantern(k, 0.25, DUSK)],
  ['drowned_lamp_2', k => lantern(k, 0.2, AWAKE)],
  ['drowned_litter_1', k => pipes(k, 0.12, 0.0085)],
  ['drowned_litter_2', k => { fallen(k, 0.11, 0.15, 1); fallen(k.at(0.07, 0.006, 0.05, 40, 0, 8), 0.075, 0.11, 2); }],
  ['drowned_litter_3', k => hatch(k, 0.055)],
  ['drowned_litter_4', k => luggage(k, 7, 4)],
  ['drowned_idol_1', k => monument(k, 0.32, 3)],
  ['drowned_idol_2', k => council(k, 0.25, 5)],
];

export const models: Model[] = [
  ...TILES,
  ...[...TOWERS, ...STREET].map(([name, draw]) => structure(name, draw, CITY)),
];
