// What kind of ground a hexagon is, on any planet, before anything is built on it: fertile ground, high ground, what the Unsigned left,
// a vein of gate alloy, broken ground, and the mist over land that nobody has looked at yet.
//
// - Soil and rock take the colour of the planet (slot 1), so they are painted in near-white here, and darker where they are damp, steep or
//   deep: a share of one colour works on ice as well as on ash.
// - Leaves, alloy and mist have colours of their own. They are the word that the player reads, from far away.
// - Nothing can be dug below the tile. What looks deep is dark, and lies between things that stick out.
// - Models have no underside. They end at y = -0.05, inside the tile.
import type { Model } from '../mesher.ts';
import {
  chip, clamp, cross, dot, ease, grown, kite, less, Mesh, mix, moved, plus, ramp, rough, sheet, shift, stem, stone, tone, toward, turned,
  unit, type Paint, type Plane,
} from '../nature.ts';
import { noise, rand, type V3 } from '../sdf.ts';
import { add, glowing, Kit, list, structure, stuff, sub, type Stuff } from '../structure.ts';
import type { Surface } from '../surfaces.ts';

const { abs, atan2, cos, floor, hypot, max, min, PI, round, sin, sqrt } = Math;
type P2 = [number, number];
type Dice = () => number;
const TAU = PI * 2, UP: V3 = [0, 1, 0], HERE: V3 = [0, 0, 0];
const some = (r: Dice, a: number, b: number): number => a + (b - a) * r();
const degrees = (a: number): number => (a * 180) / PI, radians = (a: number): number => (a * PI) / 180;
/** Hardly tilted at all, but never quite straight. */
const nearlyUp = (r: Dice, by: number): V3 => unit([some(r, -by, by), 1, some(r, -by, by)]);
/** A round heap: how high it is at a point, 0 to 1. */
const heap = (x: number, z: number, wide: number): number => Math.exp(-(x * x + z * z) / (wide * wide));

// ---- the planet's own ground -----------------------------------------------------------------------------
/** Marks paint that takes the colour of the planet. The kits have no word for that, so it travels as wind that blows backwards. */
const OWN = -1;
/** A model of this pack: drawn when it is its turn to be baked, and then the marks become slot 1. */
function own(name: string, draw: (name: string) => Model): Model {
  let made: Model | null = null;
  const m = (): Model => (made ??= draw(name));
  return {
    name, get shape() { return m().shape; }, get res() { return m().res; }, get tris() { return m().tris; },
    get bounds() { return m().bounds; },
    get aoReach() { return m().aoReach; }, get wear() { return m().wear; },
    finish: (p, n, mat, open, edge) => {
      m().finish?.(p, n, mat, open, edge);
      if (mat.sway < 0) { mat.sway = 0; mat.slot = 1; }
    },
  };
}
/** Ground of the planet itself, so light or dark, and a little warm. */
const earth = (on: Surface, light: number, warm = 0): Paint =>
  ({ on, rgb: [clamp(light * (1 + warm)), clamp(light * 0.985), clamp(light * 0.955 * (1 - warm))], sway: OWN });
type Height = (x: number, z: number) => number;
/** A ragged patch of soil, so wide: `high` in the middle, and gone into the tile at its rim. */
function patch(m: Mesh, wide: number, seed: number, high: Height, look: (x: number, z: number, y: number) => Paint, spokes = 22): void {
  const far = [0.26, 0.5, 0.7, 0.86, 1, 1.1], way = (j: number): P2 => [sin((j / spokes) * TAU), cos((j / spokes) * TAU)];
  const rim = list(spokes, way).map(([x, z]) => wide * (1 + 0.17 * noise(x * 1.7 + seed, seed, z * 1.7) + 0.06 * noise(x * 6, seed, z * 6)));
  const rows = [[[0, high(0, 0), 0] as V3], ...far.map(q => list(spokes, (j): V3 => {
    const x = way(j)[0] * rim[j] * q, z = way(j)[1] * rim[j] * q;
    return [x, q > 1.05 ? -0.05 : high(x, z) * ease(1.02, 0.66, q) - 0.012 * ease(0.8, 1, q), z];
  }))];
  const paint = (u: number, v: number): Paint => {
    const row = rows[round(v * far.length)], [x, y, z] = row[round(u * row.length) % row.length];
    return look(x, z, y);
  };
  sheet(m, rows, paint, undefined, true);
}

// ---- fertile ground --------------------------------------------------------------------------------------
// It grows in rings: young and bright along the outside, dark where it has been for a while. Out of the dark stand horns, still rolled in.
const HORN = ['#3d3350', '#50635a', '#58a55e', '#bfe86c'], CREST = ['#2f7f4c', '#a9dc5c', '#f0ffb8'],
  QUILL = ['#11302c', '#1f6a56', '#69c653', '#e6f99a'];
const THREAD = ['#6f7a5a', '#c5cf9a'];
/** A horn: it stands up, leans out and rolls in on itself, with a crest along its back and a spark in the middle of the coil. */
function horn(m: Mesh, at: V3, compass: number, high: number, r: Dice): void {
  const straight = 5, coil = 11, out = toward(compass), side = cross(out, UP), light = some(r, -0.12, 0.12), bend = some(r, 4, 9);
  const path: V3[] = [plus(at, UP, -0.01)], thick = [high * 0.07];
  let p = path[0], up = 90;
  const step = (long: number): void => {
    p = plus(plus(p, out, cos(radians(up)) * long), UP, sin(radians(up)) * long);
    path.push(p);
  };
  for (let i = 0; i < straight; i++) {
    step((high * 0.78) / straight);
    up -= bend;
    thick.push(high * mix(0.064, 0.05, i / straight));
  }
  for (let i = 0; i < coil; i++) {
    const t = i / coil;
    step(high * mix(0.115, 0.035, t));
    up -= mix(30, 52, t);
    thick.push(high * mix(0.048, 0.018, t));
  }
  stem(m, path, thick, 4, t => ({ on: 'leather', rgb: shift(ramp(HORN, t), light), sway: 0.02 + t * 0.3 }));
  // the crest: long blades that lie back along it
  for (let i = 1; i < straight + 5; i++) {
    const way = unit(less(path[i + 1], path[i - 1])), back = cross(side, way), long = high * mix(0.2, 0.12, i / 10);
    const look = (t: number): Paint => ({ on: 'leather', rgb: shift(ramp(CREST, t), light), sway: 0.04 + i * 0.025 });
    kite(m, {
      from: plus(path[i], back, thick[i] * 0.5), way: plus(plus(back, way, -1.5), side, i % 2 ? 0.35 : -0.35), up: plus(back, way, 0.7),
      long, wide: long * 0.34, belly: 0.35, fold: 0.2, look, under: look,
    });
  }
  const spark: Paint = { on: 'leather', rgb: tone('#eaffb0'), glow: 0.75, sway: 0.3 }, size = high * 0.03;
  stem(m, [plus(p, side, -size), p, plus(p, side, size)], [0, size, 0], 4, () => spark);
}
/** Rings: x, z, and how wide. Horns: x, z, and how high. */
type Spot = [x: number, z: number, size: number];
function fertile(name: string, seed: number, rings: Spot[], horns: Spot[]): Model {
  const r = rand(seed * 71 + 3), m = new Mesh();
  /** How far inside a ring a point is: 1 in the middle of one, 0 on its edge. */
  const within: Height = (x, z) => max(...rings.map(([a, b, w]) => {
    const u = (x - a) / w, v = (z - b) / w;
    return 1 - hypot(u, v) / (1 + 0.2 * noise(u * 1.8 + seed, seed, v * 1.8));
  }));
  const soil: Height = (x, z) => 0.013 + 0.036 * ease(-0.2, 0.5, within(x, z)) + 0.006 * noise(x * 13, seed, z * 13);
  const lie: Height = (x, z) => soil(x, z) * ease(0.4, 0.3, hypot(x, z));
  const damp: Height = (x, z) => mix(0.8, 0.3, ease(-0.35, 0.1, within(x, z))) * (1 + 0.16 * noise(x * 24, seed, z * 24));
  patch(m, 0.38, seed, soil, (x, z) => earth('soil', damp(x, z), 0.04), 24);
  // pale threads that run out through the soil: that is how it gets about
  for (let i = 0; i < 9; i++) {
    const n = 5, long = some(r, 0.22, 0.34), path: V3[] = [];
    let a = i * 40 + some(r, -14, 14), p = plus(HERE, toward(a), 0.1);
    for (let k = 0; k <= n; k++) {
      path.push([p[0], lie(p[0], p[2]) + 0.002, p[2]]);
      a += some(r, -34, 34);
      p = plus(p, toward(a), long / n);
    }
    stem(m, path, list(n + 1, k => mix(0.0046, 0.0014, k / n)), 3, t => ({ on: 'leather', rgb: ramp(THREAD, 1 - t) }));
  }
  // quills, thick along the edge of every ring: they lean outwards, and their tips are pale
  for (const [x, z, wide] of rings) {
    const n = round(wide * 1150), off = r() * 360, size = 0.75 + wide * 2;
    for (let i = 0; i < n; i++) {
      const edge = i % 5 !== 0, a = off + i * 137.5, way = toward(a), ragged = 1 + 0.12 * noise(way[0] * 2 + seed, 1, way[2] * 2);
      const far = (edge ? some(r, 0.78, 1.02) : some(r, 0.2, 0.75)) * ragged, at = plus([x, 0, z], way, wide * far),
        young = clamp((far - 0.25) * 1.25);
      const long = (edge ? some(r, 0.05, 0.1) : some(r, 0.022, 0.04)) * size, light = some(r, -0.17, 0.12);
      if (hypot(at[0], at[2]) > 0.41) continue;
      kite(m, {
        from: [at[0], lie(at[0], at[2]) - 0.003, at[2]],
        way: plus(toward(a + some(r, -40, 40)), UP, some(r, 0.6, 2.1)), up: plus(UP, way, -0.9),
        long, wide: long * 0.22, belly: 0.28, fold: 0.5,
        look: t => {
          const rgb = shift(ramp(QUILL, clamp(young * 0.55 + t * 0.5 - 0.05)), light);
          return { on: 'leather', rgb, sway: t * 0.2, glow: 0.24 * t * young };
        },
      });
    }
  }
  for (const [x, z, high] of horns) horn(m, [x, lie(x, z), z], r() * 360, high, r);
  return grown({ name, mesh: m, reach: 0.07, floor: true });
}

// ---- stone -----------------------------------------------------------------------------------------------
type Look = (at: V3, n: V3, edge: boolean) => Paint;
/** Rock of the planet: light where it faces the sky, darker down its sides, pale along its worn edges, and dark at its foot. */
const rock = (seed: number, foot = 0.05): Look => ([x, y, z], n, edge) => {
  const face = 0.09 * noise(n[0] * 3 + seed, n[1] * 3, n[2] * 3), grain = 0.1 * noise(x * 9 + seed, y * 14, z * 9),
    flat = ease(0.55, 0.9, n[1]);
  const light = (mix(0.58, 0.94, flat) + face + grain + (edge ? 0.14 : 0)) * (1 - 0.34 * ease(foot, -0.01, y));
  return earth(flat > 0.5 ? 'rock' : 'slate', light);
};
/** A splinter that lies on the ground, or on something else. */
function crumb(m: Mesh, at: V3, size: number, look: Look, r: Dice): void {
  chip(m, at, [size, size * 0.82, size * 0.88], nearlyUp(r, 0.55), n => look([at[0], at[1] + 0.03, at[2]], n, false), floor(r() * 9999), 5);
}
/** Something sharp that stands on end, as crystals grow: thin, and cut off at a slant. Half its length, its height, half its thickness. */
function crystal(long: number, high: number, thick: number, r: Dice): Plane[] {
  const side = (n: V3, d: number): Plane => [unit(n), d], j = (by: number): number => some(r, -by, by);
  return [
    side([1, 0.1, j(0.25)], long * some(r, 0.8, 1)), side([-1, 0.1, j(0.25)], long * some(r, 0.8, 1)),
    side([j(0.15), 0.06, 1], thick), side([j(0.15), 0.06, -1], thick),
    side([some(r, 0.5, 1.1), 1, j(0.3)], high * some(r, 0.72, 0.95)), side([-some(r, 0.4, 1.3), 1, j(0.3)], high * some(r, 0.7, 0.9)),
    [[0, -1, 0], 0.05],
  ];
}

// ---- high ground -----------------------------------------------------------------------------------------
const TOP = 0.335;
/** A block of a table of rock: where, how wide, and how far below the others its top lies. */
type Block = [x: number, z: number, wide: number, low: number];
/** What came down beside it: by compass, how far out, how high, and how large. */
type Fallen = [compass: number, out: number, high: number, size: number];
/**
 * High ground: a table of rock, level on top, because we want to build there. It is made of blocks that push through each other, and every
 * block lies in three layers that weathered back one by one, so the cliffs stand in steps and have corners in and out.
 */
function mesa(name: string, seed: number, blocks: Block[], fallen: Fallen[]): Model {
  const r = rand(seed * 53 + 1), m = new Mesh(), look = rock(seed);
  for (const [x, z, wide, low] of blocks) {
    const n = floor(some(r, 6, 8.99)), off = r() * 360, top = TOP - low,
      cuts = [-0.05, top * some(r, 0.24, 0.4), top * some(r, 0.58, 0.76), top];
    const sides = list(n, i => {
      const way = toward(off + ((i + some(r, -0.26, 0.26)) * 360) / n);
      return { way, far: wide * some(r, 0.86, 1.08), slope: some(r, 0.02, 0.16) };
    });
    [0.034, 0.014, 0].forEach((out, k) => {
      const mid = (cuts[k] + cuts[k + 1]) / 2, planes = sides.map(({ way, far, slope }): Plane => {
        const w = unit(plus(way, UP, slope));
        return [w, dot(w, plus([0, mid, 0], way, far + out * some(r, 0.4, 1.6)))];
      });
      const lid: Plane = k === 2 ? [UP, top] : [nearlyUp(r, 0.05), cuts[k + 1] - 0.002];
      stone(m, moved([...planes, lid, [[0, -1, 0], -cuts[k]]], [x, 0, z]), 0.0055, look);
    });
  }
  fallen.forEach(([compass, out, high, size], i) => {
    const p = plus(HERE, toward(compass), out), box: V3 = [size, high * 0.6, size * some(r, 0.66, 1)];
    const planes = rough({ size: box, sides: 8, seed: seed * 20 + i, block: i % 2 === 0, bite: [0.7, 1] });
    const tilted = turned(turned(planes, unit([1, 0, some(r, -1, 1)]), some(r, -24, 24)), UP, compass + some(r, -40, 40));
    stone(m, moved(tilted, [p[0], high * 0.34, p[2]]), 0.005, look);
  });
  for (let i = 0; i < 20; i++) {
    const [compass, out] = fallen[i % fallen.length], p = plus(HERE, toward(compass + some(r, -26, 26)), out + some(r, 0.02, 0.09));
    if (hypot(...p) < 0.47) crumb(m, plus(p, UP, 0.002), some(r, 0.009, 0.026), look, r);
  }
  for (let i = 0; i < 9; i++) { // and what lies loose on top, along the edge
    const [x, z, wide, low] = blocks[i % blocks.length], p = plus([x, TOP - low - 0.002, z], toward(r() * 360), wide * some(r, 0.6, 0.8));
    if (hypot(p[0], p[2]) > 0.26) crumb(m, p, some(r, 0.007, 0.017), look, r);
  }
  patch(m, 0.42, seed, () => 0.012, (x, z) => earth('soil', 0.72 + 0.12 * noise(x * 12, seed, z * 12)), 20);
  return grown({ name, mesh: m, reach: 0.12, floor: true });
}

// ---- broken ground ---------------------------------------------------------------------------------------
/** Cuts a flat piece in two along a line: everything on the near side of it, and everything beyond. */
function split(p: P2[], [nx, nz]: P2, d: number): P2[][] {
  const part = (s: 1 | -1): P2[] => p.flatMap((c, i): P2[] => {
    const e = p[(i + 1) % p.length], a = s * (c[0] * nx + c[1] * nz - d), b = s * (e[0] * nx + e[1] * nz - d), t = a / (a - b);
    const edge: P2 = [mix(c[0], e[0], t), mix(c[1], e[1], t)];
    return a <= 0 ? (b > 0 ? [c, edge] : [c]) : b <= 0 ? [edge] : [];
  });
  return [part(1), part(-1)].filter(q => q.length > 2);
}
/** A flat piece as a slab round its own middle: so much of it above and below, and a gap round it. */
function slabOf(p: P2[], [x, z]: P2, up: number, down: number, gap: number): Plane[] {
  const sides = p.map((a, i): Plane => {
    const b = p[(i + 1) % p.length], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, n: P2 = [(b[1] - a[1]) / l, (a[0] - b[0]) / l];
    const s = n[0] * (a[0] - x) + n[1] * (a[1] - z) < 0 ? -1 : 1, w = unit([n[0] * s, 0.05, n[1] * s]);
    return [w, w[0] * (a[0] - x) + w[2] * (a[1] - z) - gap / 2];
  });
  return [...sides, [UP, up], [[0, -1, 0], down]];
}
/**
 * Broken ground: something pushed the crust up from below until it burst. The pieces still fit; they rise towards the crack from both
 * sides, and it is black between them. `way` is the compass of the crack and `wide` how far it gapes; `cuts` are the cracks across it,
 * by compass and distance. Teeth stand in it: how far along, how high.
 */
function shattered(name: string, seed: number, way: number, wide: number, cuts: P2[], teeth: P2[]): Model {
  const r = rand(seed * 37 + 9), m = new Mesh(), look = rock(seed + 5, 0.03), along = toward(way), over = toward(way + 90);
  const dark = (light: number): Paint => earth('slate', light), bend = (u: number): number => 0.045 * noise(u * 5 + seed, seed, 1);
  /** A place by how far it is along the crack, how far beside it, and how high. */
  const place = (u: number, v: number, y: number): V3 => plus(plus([0, y, 0], along, u), over, v);
  // the crack: black in the middle, with a ragged edge
  const steps = 12, edge = list(steps + 1, i => {
    const u = mix(-0.43, 0.43, i / steps), open = wide * 1.6 * sqrt(max(0.02, 1 - (u / 0.44) ** 2)),
      side = (s: number): V3 => place(u, bend(u) + s * open * some(r, 0.8, 1.15), 0.03);
    return [side(-1), place(u, bend(u), 0.024), side(1)].map((p, k) => m.point(p, UP, dark(k === 1 ? 0.012 : 0.05)));
  });
  for (let i = 0; i < steps; i++) for (const k of [0, 1]) m.face(edge[i][k], edge[i][k + 1], edge[i + 1][k + 1], edge[i + 1][k]);
  // the crust, in pieces: thick along the crack, and gone into the ground at the rim
  const whole = list(11, (i): P2 => {
    const [x, , z] = plus(HERE, toward((i * 360) / 11 + some(r, -10, 10)), some(r, 0.36, 0.46));
    return [x, z];
  });
  const lines: [V3, number][] = [[over, 0], ...cuts.map(([a, d]): [V3, number] => [toward(way + a), d])];
  for (const p of lines.reduce((all, [n, d]) => all.flatMap(q => split(q, [n[0], n[2]], d)), [whole])) {
    const c: P2 = [p.reduce((a, q) => a + q[0], 0) / p.length, p.reduce((a, q) => a + q[1], 0) / p.length],
      off = p.map(q => abs(q[0] * over[0] + q[1] * over[2]));
    const v = c[0] * over[0] + c[1] * over[2], u = c[0] * along[0] + c[1] * along[2], s = v > 0 ? 1 : -1, near = ease(0.3, 0.1, abs(v)),
      end = ease(0.4, 0.2, abs(u));
    const rise = mix(5, 21, near * end) * some(r, 0.7, 1.35),
      lift = ((max(...off) - min(...off)) / 2) * sin(radians(rise)) + mix(-0.012, 0.004, near) + some(r, -0.004, 0.006);
    const tilted = turned(slabOf(p, c, 0.02, 0.06, some(r, 0.006, 0.016)), along, s * rise);
    const slab = turned(tilted, unit(plus(UP, along, some(r, -0.6, 0.6))), some(r, -6, 6));
    stone(m, moved(slab, place(u, v + s * wide * mix(0.45, 0.9, near), lift)), 0.005, look);
  }
  for (const [u, high] of teeth) {
    const tooth = turned(turned(crystal(high * 0.2, high, high * 0.13, r), along, some(r, -26, 26)), UP, way + some(r, 0, 180));
    stone(m, moved(tooth, place(u, bend(u) + some(r, -0.02, 0.02), 0.01)), 0.0045, look);
  }
  for (let i = 0; i < 24; i++) {
    const v = (i % 2 ? 1 : -1) * some(r, wide * 0.4, 0.3), p = place(some(r, -0.36, 0.36), v, abs(v) < wide ? 0.022 : 0.05);
    if (hypot(p[0], p[2]) < 0.4) crumb(m, p, some(r, 0.008, 0.022), look, r);
  }
  patch(m, 0.42, seed, () => 0.018, (x, z) => earth('rock', 0.7 + 0.14 * noise(x * 11, seed, z * 11)), 22);
  return grown({ name, mesh: m, reach: 0.1, floor: true });
}

// ---- a vein of gate alloy --------------------------------------------------------------------------------
/** The metal that gates are cast from, as it lies in the rock: green where it is old, copper where it is new, bright along its edges. */
const ALLOY = ['#26332f', '#4d6d61', '#a9764a', '#e9b27a', '#ffe3bd'];
const metal = (t: number): Paint => ({ on: 'bronze', rgb: ramp(ALLOY, t), also: ['plaster', 0.36], glow: 0.04 * t });
/** How bright a face of it is: what looks up is worn, what looks down is green. */
const lode = (seed: number): Look => ([x, y, z], n, edge) => {
  const face = 0.2 * noise(n[0] * 4 + seed, n[1] * 4, n[2] * 4), grain = 0.12 * noise(x * 22, y * 22, z * 22);
  return metal(clamp((edge ? 0.88 : 0.5 + 0.26 * n[1]) + face + grain));
};
/** Rock that leans away from a vein: how far along it, how far beside it, how wide, how high, and how far it leans. */
type Shard = [along: number, beside: number, wide: number, high: number, lean: number];
/** A wall of metal that came up through the rock, and split it. `line` is where it runs, in so many plates. */
function vein(name: string, seed: number, line: P2[], plates: number, shards: Shard[]): Model {
  const r = rand(seed * 43 + 7), m = new Mesh(), look = rock(seed + 11), shine = lode(seed), n = line.length - 1;
  /** A place on the line, and which way the line goes there. */
  const on = (t: number): { at: V3; way: number } => {
    const k = clamp(t) * n, i = min(n - 1, floor(k)), a = line[i], b = line[i + 1];
    return { at: [mix(a[0], b[0], k - i), 0, mix(a[1], b[1], k - i)], way: degrees(atan2(b[0] - a[0], b[1] - a[1])) };
  };
  for (let i = 0; i < plates; i++) {
    const t = (i + 0.5) / plates, { at, way } = on(t), over = toward(way + 90), off = some(r, -0.014, 0.014), long = some(r, 0.036, 0.056);
    const high = 0.07 + 0.19 * sin(PI * t) ** 1.2 * some(r, 0.55, 1.15);
    // most of them have a smaller one grown on, at one side or the other
    for (const [k, side] of [[1, 0], ...(r() < 0.65 ? [[some(r, 0.4, 0.7), (i % 2 ? 1 : -1) * some(r, 0.02, 0.036)]] : [])]) {
      const plate = turned(crystal(long * k, high * k, some(r, 0.015, 0.024), r), [1, 0, 0], some(r, -10, 10) + side * 700);
      stone(m, moved(turned(plate, UP, way + 90 + some(r, -16, 16)), plus(plus(at, UP, 0.004), over, off + side)), 0.0032, shine);
    }
  }
  shards.forEach(([t, beside, wide, high, lean], i) => {
    const { at, way } = on(t),
      planes = rough({ size: [wide * some(r, 0.9, 1.25), high, wide * 0.72], sides: 9, seed: seed * 50 + i, bite: [0.7, 0.98] });
    const leant = turned(turned(planes, [1, 0, 0], beside > 0 ? lean : -lean), UP, way + 90 + some(r, -12, 12));
    stone(m, moved(leant, plus(plus(at, UP, high * 0.36), toward(way + 90), beside)), 0.006, look);
  });
  // where it runs on, under the soil, it shows as a bright line
  for (const [x, z] of [line[0], line[n]]) {
    const way = unit([x, 0, z]), over = cross(way, UP), l = hypot(x, z), rows = list(5, i => {
      const t = i / 4, w = 0.014 * (1 - t) * some(r, 0.6, 1.3), j = some(r, -0.01, 0.01), light = 0.62 + some(r, -0.2, 0.2);
      return [-1, 1].map(s => m.point(plus(plus([0, 0.027 - 0.022 * t, 0], way, l * (1 + 0.32 * t)), over, s * w + j), UP, metal(light)));
    });
    for (let i = 0; i < 4; i++) m.face(rows[i][0], rows[i][1], rows[i + 1][1], rows[i + 1][0]);
  }
  for (let i = 0; i < 20; i++) {
    const at = plus([0, 0.01, 0], toward(r() * 360), some(r, 0.18, 0.38));
    crumb(m, at, some(r, 0.009, 0.022), i % 4 ? look : shine, r);
  }
  const bed: Height = (x, z) => 0.012 + 0.016 * ease(0.34, 0.12, hypot(x, z));
  patch(m, 0.38, seed, bed, (x, z) => earth('rock', 0.66 + 0.14 * noise(x * 12, seed, z * 12)), 20);
  return grown({ name, mesh: m, reach: 0.1, floor: true });
}

// ---- what the Unsigned left ------------------------------------------------------------------------------
// The same hands that made the gates: blades of dark alloy that curve and overlap, a line of light along each, and not one corner.
const BLADE = stuff('bronze', '#4b5b55', { also: ['plaster', 0.34], bare: '#c08a5e', worn: 0.75, vary: 0.05, dirty: 0.3 });
const INNER = stuff('bronze', '#3a4744', { also: ['plaster', 0.34], bare: '#9a7455', worn: 0.4, vary: 0.05, dirty: 0.3 });
const LINE = glowing('#5fe0d2', 0.6), BURNED = stuff('plaster', '#1d1c1b', { worn: 0, dirty: 0.1, vary: 0 });
/** A place along a blade: where it is, which way its broad side looks, half its width and half its thickness. */
interface Bend { at: V3; out: V3; wide: number; thick: number }
/** A cut through a blade: a soft keel along the middle, and two sharp edges. Across from -1 to 1, and up. */
const KEEL: P2[] = [[-1, 0], [-0.66, 0.5], [-0.06, 1], [0.6, 0.6], [1, 0], [0.6, -0.6], [-0.06, -1], [-0.66, -0.5]];
/** One blade, and the thin line of light on both of its sides, from and to so far along it. */
function blade(k: Kit, line: Bend[], of: Stuff, light: [from: number, to: number] | null): void {
  const n = line.length - 1, way = (i: number): V3 => unit(sub(line[min(n, i + 1)].at, line[max(0, i - 1)].at));
  const place = (i: number, across: number, up: number): V3 => {
    const b = line[i], w = way(i), out = unit(add(b.out, w, -dot(b.out, w)));
    return add(add(b.at, cross(w, out), across * b.wide), out, up * b.thick);
  };
  const rings = line.map((_, i) => KEEL.map(([u, h]) => place(i, u, h))),
    turn = dot(cross(sub(rings[0][2], rings[0][0]), sub(rings[0][4], rings[0][0])), way(0)) > 0;
  k.loft(turn ? rings : rings.map(q => [...q].reverse()), of, { crease: 26, start: true, end: true });
  if (!light) return;
  for (const s of [1, -1]) for (let i = 0; i < n; i++) {
    if (i / n < light[0] || i / n > light[1]) continue;
    const spots: [number, number, number][] = [[i, -0.5, 0.64], [i, -0.36, 0.76], [i + 1, -0.36, 0.76], [i + 1, -0.5, 0.64]];
    const face = spots.map(([j, u, h]) => add(place(j, u, h * s), line[j].out, 0.0022 * s)),
      looks = dot(cross(sub(face[1], face[0]), sub(face[2], face[0])), line[i].out) * s > 0;
    k.face(looks ? face : face.reverse(), LINE);
  }
}
/** Part of a wheel round the middle of `k`: from and to in degrees, how wide and how thick at its widest, and where it broke off. */
interface Arc {
  radius: number; from: number; to: number; wide: number; thick: number; of: Stuff;
  light: [number, number] | null; cut?: number; steps?: number;
}
function arc(k: Kit, o: Arc): void {
  const { radius, wide, thick, cut = 1, steps = 9 } = o;
  const line = list(steps + 1, (i): Bend => {
    const t = (i / steps) * cut, a = radians(mix(o.from, o.to, t)), belly = max(0, sin(PI * min(1, t * 0.96 + 0.02) ** 0.82)) ** 0.7;
    const far = radius + 0.5 * wide * belly + radius * 0.16 * ease(0.62, 1, t) ** 2; // its tip bends away from the wheel
    return {
      at: [cos(a) * far, sin(a) * far, (t - 0.5) * thick * 2.2], out: [0, 0, 1],
      wide: wide * (0.06 + 0.44 * belly), thick: thick * (0.35 + 0.65 * belly),
    };
  });
  blade(k, line, o.of, o.light);
}
/** Soil that has blown against it since. */
const blown = (k: Kit, seed: number, high: Height): void => {
  const m = new Mesh();
  patch(m, 0.38, seed, high, (x, z, y) => earth('soil', 0.8 + 0.12 * noise(x * 14, seed, z * 14) - 0.12 * ease(0.03, 0, y)), 22);
  k.mesh(m);
};
/** A tablet, hollow towards the front. There was a name on it, and somebody has burned it away. */
function tablet(k: Kit, high: number, wide: number): void {
  const n = 7, at = (t: number): V3 => [0.035 * t * t, high * t, -0.05 * t * t + 0.012 * sin(t * PI)];
  const line = list(n + 1, (i): Bend => {
    const t = i / n;
    const half = wide * (0.43 + 0.15 * sin(PI * t ** 0.8)) * sqrt(max(0.03, 1 - t ** 5));
    return { at: at(t), out: [0, 0.35 * t, 1], wide: half, thick: 0.012 };
  });
  blade(k, line, BLADE, [0.05, 0.8]);
  const scar = list(9, (j): V3 => {
    const a = (j / 9) * TAU, ragged = 0.24 + 0.05 * sin(j * 5);
    return add(at(0.6 + sin(a) * 0.16), [0.014 + cos(a) * wide * ragged, 0, 0.0135]);
  });
  k.face(scar, BURNED);
}
/** A wheel of five blades that fell on its back: one side of it stands out of the ground, the other lies under it. One blade broke. */
function fallenWheel(k: Kit): void {
  const wheel = k.at(0.03, 0.055, 0.02, -22, -62, 4),
    lights: [number, number][] = [[0.08, 0.9], [0.08, 0.42], [0.08, 0.9], [0.08, 0.9], [0.1, 0.46]];
  lights.forEach((light, i) => {
    const a = 96 - i * 72;
    arc(wheel, {
      radius: 0.285, from: a + 54, to: a - 52, wide: 0.125, thick: 0.027, of: i % 2 ? INNER : BLADE, light, cut: i === 1 ? 0.5 : 1,
    });
  });
  arc(k.at(0.06, 0.02, 0.1, 34, -86, 24),
    { radius: 0.24, from: 98, to: 48, wide: 0.1, thick: 0.02, of: BLADE, light: [0.3, 0.7], steps: 6 });
  tablet(k.at(-0.28, -0.02, 0.2, 24), 0.2, 0.085);
  const drifts = [[0.24, 0.08, 0.1, 0.04], [-0.22, 0, 0.09, 0.04], [-0.27, 0.18, 0.08, 0.02]];
  blown(k, 4, (x, z) => drifts.reduce((y, [a, b, wide, high]) => y + high * heap(x - a, z - b, wide), 0.012));
}
/** A hall, of which only the ribs are left: blades that rise in pairs and lean over a round floor. */
function hall(k: Kit): void {
  const floor = k.at(0, 0.004, 0.03, 0, 3, -2),
    steps: P2[] = [[0.235, -0.03], [0.232, 0.006], [0.222, 0.012], [0.165, 0.012], [0.16, 0.019], [0.1, 0.019], [0.095, 0.026], [0, 0.026]];
  floor.round(steps, 20, b => (b % 2 ? INNER : BLADE), { crease: 26 });
  for (const [r, y] of [[0.194, 0.0135], [0.128, 0.0205]]) {
    floor.round([[r + 0.0045, y], [r - 0.0045, y]], 20, (_b, j) => ((j * 7) % 20 < 13 ? LINE : INNER), { crease: 0 });
  }
  // by compass, how high, and what part of it is left
  for (const [compass, high, cut] of [[-28, 0.35, 1], [24, 0.33, 1], [-86, 0.27, 1], [82, 0.3, 0.62], [-142, 0.17, 0.7], [140, 0.2, 1]]) {
    const line = list(10, (i): Bend => {
      const t = (i / 9) * cut, a = t * 1.35, belly = max(0.05, sin(PI * min(1, t * 0.9 + 0.08))) ** 0.6;
      return {
        at: [0.05 * sin(t * 2.4), high * sin(a) * 1.06, -high * 0.62 * (1 - cos(a)) - 0.05 * t * t], out: [0.25 * t, sin(a), cos(a)],
        wide: 0.044 * belly, thick: 0.017 * (0.4 + 0.6 * belly),
      };
    });
    blade(k.ring(compass + 180, 0.265, -0.03), line, abs(compass) > 100 ? INNER : BLADE, [0.12, cut < 1 ? 0.6 : 0.88]);
  }
  arc(k.at(0.1, 0.02, 0.27, -20, -86, 14), { radius: 0.2, from: 40, to: 92, wide: 0.08, thick: 0.017, of: INNER, light: null, steps: 6 });
  blown(k, 9, (x, z) => 0.004 + 0.05 * heap(x - 0.13, z + 0.05, 0.11) + 0.012 * ease(0.2, 0.3, hypot(x, z)));
}

// ---- mist ------------------------------------------------------------------------------------------------
const MIST = ['#0c1216', '#39474f', '#8a9aa2', '#d5dedf'];
/** How far a point is from the middle of the hexagon, in its own terms. */
const hexed = (x: number, z: number): number => max(abs(x), abs(x) * 0.5 + abs(z) * 0.866);
/** Mist over a hexagon nobody has looked at: billows with dark folds between them. It thins out into the dark before it reaches the rim. */
function mist(name: string, seed: number): Model {
  const m = new Mesh(), gap = 0.054, half = 17;
  const high: Height = (x, z) => {
    const u = x + 0.13 * noise(x * 2.1 + seed, 1, z * 2.1), v = z + 0.13 * noise(x * 2.1, 5, z * 2.1 + seed), far = hexed(x, z);
    const puff = 1 - abs(noise(u * 3.3 + seed * 3, 2, v * 3.3)), fine = 1 - abs(noise(u * 7.7, seed + 4, v * 7.7)),
      bank = 0.5 + 0.5 * noise(u * 1.5 + seed, 8, v * 1.5);
    return (0.035 + 0.105 * puff ** 2.2 * (0.45 + 0.55 * bank) + 0.024 * fine ** 2) * ease(0.76, 0.52, far) - 0.03 * ease(0.6, 0.77, far);
  };
  const point = (i: number, j: number): number => {
    const x = (i + (abs(j) % 2) * 0.5) * gap, z = j * gap * 0.866, e = 0.02, y = high(x, z);
    if (hexed(x, z) > 0.79) return -1;
    const n = unit([high(x - e, z) - high(x + e, z), e * 2, high(x, z - e) - high(x, z + e)]);
    // light on top, dark in the folds: that is what makes it look soft
    const t = clamp(ease(-0.012, 0.135, y) * 0.95 + 0.1 * noise(x * 9 + seed, 3, z * 9));
    return m.point([x, y, z], n, { on: 'plaster', rgb: ramp(MIST, t), glow: 0.05 * t });
  };
  const grid = list(half * 2 + 1, j => list(half * 2 + 1, i => point(i - half, j - half))),
    face = (...p: number[]): void => { if (p.every(v => v >= 0)) m.face(...p); };
  for (let j = 0; j < half * 2; j++) for (let i = 0; i < half * 2; i++) {
    const [a, b] = [grid[j][i], grid[j][i + 1]], [c, d] = [grid[j + 1][i], grid[j + 1][i + 1]];
    if (abs(j - half) % 2) { face(a, d, b); face(a, c, d); } else { face(a, c, b); face(b, c, d); }
  }
  return grown({ name, mesh: m, reach: 0.05, dark: 0.25 });
}

// ---- everything ------------------------------------------------------------------------------------------
const RUIN = { dust: '#6b665f', much: 0.3, high: 0.03, bounce: 0.05 };
const LAND: Record<string, (name: string) => Model> = {
  land_rich_1: n => fertile(n, 1, [[-0.1, -0.07, 0.21], [0.19, 0.06, 0.14], [-0.02, 0.23, 0.11]], [
    [-0.1, -0.08, 0.26], [-0.18, -0.02, 0.19], [-0.04, -0.15, 0.17], [-0.05, 0.01, 0.12], [0.19, 0.05, 0.21], [0.23, 0.11, 0.13],
    [-0.02, 0.23, 0.16],
  ]),
  land_rich_2: n => fertile(n, 2, [[0.06, -0.04, 0.23], [-0.22, 0.1, 0.13], [0.12, 0.25, 0.09], [-0.17, -0.2, 0.1]], [
    [0.05, -0.05, 0.27], [0.13, -0.11, 0.2], [0, 0.03, 0.18], [0.14, 0.04, 0.13], [-0.22, 0.1, 0.2], [-0.27, 0.05, 0.12],
    [-0.17, -0.2, 0.15],
  ]),
  land_high_1: n => mesa(n, 1, [
    [-0.02, 0, 0.27, 0], [-0.19, -0.15, 0.17, 0.004], [0.17, -0.13, 0.19, 0.007], [0.15, 0.16, 0.17, 0.003], [-0.2, 0.14, 0.18, 0.009],
    [0.33, 0.04, 0.1, 0.13], [-0.02, -0.33, 0.1, 0.1],
  ], [
    [20, 0.4, 0.15, 0.085], [36, 0.42, 0.09, 0.07], [6, 0.42, 0.06, 0.05], [196, 0.42, 0.16, 0.07], [280, 0.43, 0.1, 0.07],
    [294, 0.45, 0.06, 0.05], [120, 0.4, 0.07, 0.06],
  ]),
  land_high_2: n => mesa(n, 2, [
    [-0.05, -0.05, 0.26, 0], [-0.21, 0.08, 0.18, 0.005], [0.12, -0.17, 0.19, 0.008], [0.12, 0.09, 0.19, 0.004], [-0.17, -0.22, 0.16, 0.01],
    [0.05, 0.3, 0.12, 0.16], [0.3, -0.02, 0.1, 0.09],
  ], [
    [52, 0.4, 0.17, 0.085], [66, 0.43, 0.1, 0.07], [38, 0.44, 0.06, 0.055], [344, 0.42, 0.12, 0.075], [330, 0.44, 0.06, 0.055],
    [250, 0.42, 0.11, 0.07], [160, 0.42, 0.08, 0.06],
  ]),
  land_old_1: n => structure(n, fallenWheel, RUIN),
  land_old_2: n => structure(n, hall, RUIN),
  land_seam_1: n => vein(n, 1, [[-0.3, -0.12], [-0.12, -0.02], [0.04, -0.05], [0.16, 0.06], [0.3, 0.08]], 11, [
    [0.3, 0.17, 0.095, 0.09, 30], [0.56, -0.18, 0.11, 0.12, 30], [0.2, -0.16, 0.08, 0.08, 28], [0.74, 0.17, 0.095, 0.075, 28],
    [0.9, -0.15, 0.065, 0.06, 20], [0.5, 0.23, 0.06, 0.045, 30],
  ]),
  land_seam_2: n => vein(n, 2, [[-0.2, 0.24], [-0.09, 0.1], [0, 0.03], [0.05, -0.12], [0.17, -0.29]], 11, [
    [0.36, 0.18, 0.1, 0.1, 30], [0.6, -0.18, 0.1, 0.115, 32], [0.2, -0.15, 0.075, 0.07, 26], [0.77, 0.17, 0.085, 0.09, 28],
    [0.44, -0.26, 0.055, 0.045, 20],
  ]),
  land_rough_1: n => shattered(n, 1, 78, 0.05, [[22, -0.24], [-24, -0.05], [30, 0.12], [-12, 0.25], [74, 0.22], [104, -0.21]],
    [[-0.13, 0.17], [0.2, 0.12]]),
  land_rough_2: n => shattered(n, 2, 34, 0.055, [[-26, -0.22], [18, -0.04], [-20, 0.14], [28, 0.27], [104, -0.22], [76, 0.24]],
    [[-0.03, 0.18], [0.05, 0.1]]),
  land_mist_1: n => mist(n, 1),
  land_mist_2: n => mist(n, 5),
};
export const models: Model[] = Object.entries(LAND).map(([name, draw]) => own(name, draw));
