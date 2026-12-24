// The derelict forge. The Unsigned cast their gates here, in halls as large as cities, and one day the last pour stopped in mid-air. They
// never built a corner: everything is bent like a blade, near-black, green where it is sheltered and copper where the wind has rubbed it.
// Their metal has been left alone for so long that it began to grow. It stands along the old channels as ferns of crystal, hair and
// green stone, and that is the only forest this planet has.
import { BLADES, edges, OPENING, REACH } from '../../../src/view/gate-shape.ts';
import type { Model } from '../mesher.ts';
import {
  along, APOTHEM, bead, bevelled, blend3, chip, clamp, cross, ease, grown, hexed, HERE, kite, less, list, loft, Mesh, mix, moved, near, plus,
  ramp,
  ribbon, rough, sheet, shift, some, sower, spun, stem, stone, strand, tone, toward, turned, unit, UP,
  type Colors, type Dice, type Outline, type Paint,
} from '../nature.ts';
import { cut, fbm, field, noise, rand, type Mat, type Shape, type V3 } from '../sdf.ts';
import { SURFACES, type Surface } from '../surfaces.ts';

const { abs, atan2, cos, exp, floor, hypot, max, min, PI, sin, sqrt } = Math;

// ---- materials -------------------------------------------------------------------------------------------
const ALLOY: Colors = ['#2b3534', '#434e4b', '#666659'], RUB = '#c08058', GREEN = '#4a8a76', ASH: Colors = ['#594e47', '#7d6f62', '#a89781'];
const VERDI: Colors = ['#234c44', '#4f8f7b', '#a3d6bd'], BRIGHT: Colors = ['#5b4a3a', '#b8794a', '#f0b77c'],
  COLD: Colors = ['#7a4a34', '#b06f45', '#d9a06a'];
const SLAG: Colors = ['#25272e', '#474556', '#8d7074'], LINE = '#5fe0d2';
/** How much ash lies on something: more the closer it is to the ground, and on whatever faces up. */
const dusty = (y: number, n: V3): number => clamp(ease(0.09, 0, y) * 0.65 + ease(0.55, 0.95, n[1]) * 0.35);
/** Gate alloy. `edge` is where it is worn. */
const alloy = (seed: number, grime = 1) => (at: V3, n: V3, edge = false): Paint => {
  const [x, y, z] = at, cloud = noise(x * 6 + seed, y * 4, z * 6), dust = dusty(y, n) * grime * (edge ? 0.5 : 1);
  // what runs down it leaves streaks: green where rain comes, and rust bites where the skin has gone
  const streak = noise(x * 24 + seed, y * 3.5, z * 24), green = clamp(0.3 - n[1] * 0.35 + cloud * 0.75 + streak * 0.4);
  const bitten = edge ? 0 : clamp(noise(x * 10 + seed * 3, y * 6, z * 10) * 1.7 - 0.3),
    rub = edge ? 0.66 + cloud * 0.3 : clamp(n[1] * 0.22 + streak * 0.3 - 0.1);
  const metal = blend3(blend3(ramp(ALLOY, 0.5 + cloud * 0.4 + streak * 0.3), tone(GREEN), green * 0.72), tone('#74432f'), bitten * 0.7);
  return {
    on: 'bronze', rgb: blend3(blend3(metal, tone(RUB), rub * 0.75), tone(ASH[1]), dust * 0.8), also: ['sand', 0.18 + dust * 0.5],
    and: ['rust', (0.22 + bitten * 0.4) * (1 - dust)],
  };
};
/** Metal that ran and set: a copper skin, dull in the folds. */
const cold = (seed: number) => (at: V3, n: V3): Paint => {
  const [x, y, z] = at, k = clamp(0.45 + 0.4 * noise(x * 14 + seed, y * 14, z * 14) + n[1] * 0.2);
  return { on: 'bronze', rgb: ramp(COLD, k), also: ['rust', 0.4 + 0.3 * ease(0.6, 1, n[1])] };
};
/** The lines the Unsigned drew on everything they made. Some still burn. */
const line = (on = 0.5): Paint => ({ on: 'sand', rgb: tone(LINE), glow: on });
const faceOf = (at: V3, n: V3, face: number, paint: ReturnType<typeof alloy>): Paint => paint(at, n, face % 2 === 1);

// ---- what still stands -----------------------------------------------------------------------------------
/** The outline of a rib: a keel behind, hollow in front. Its edges are worn. */
const keel = (w: number, d: number): Outline => {
  const e = w * 0.14;
  return [
    [w, -d * 0.45], [w - e * 0.6, -d * 0.45 + e], [w * 0.62, d * 0.42], [e * 0.5, d], [-e * 0.5, d], [-w * 0.62, d * 0.42],
    [-w + e * 0.6, -d * 0.45 + e], [-w, -d * 0.45], [-w * 0.8, -d * 0.45 + e * 0.2], [0, -d * 0.1], [w * 0.8, -d * 0.45 + e * 0.2],
  ];
};
/** Which faces of that outline are narrow and worn. */
const WORN = new Set([0, 3, 6, 7, 10]);
/** The same with fewer faces, for what lies behind. */
const plain = (w: number, d: number): Outline => [
  [w, -d * 0.45], [w * 0.62, d * 0.42], [w * 0.05, d], [-w * 0.05, d], [-w * 0.62, d * 0.42], [-w, -d * 0.45],
];
interface Rib {
  foot: V3;
  /** Where it bends to, by compass. */ face: number;
  h: number;
  /** How far it bends over, in degrees. */ bend: number;
  /** Where it broke off, 0 to 1. */ broken?: number;
  lit?: number
}
/** A rib of a hall that is gone: a sheaf of blades, laid over each other like those of a gate. The longest bends over and ends in a point. */
function rib(m: Mesh, o: Rib, seed: number): V3[] {
  const { foot, face, h, bend, broken = 1, lit = 0 } = o, fwd = toward(face), side = toward(face + 90), r = rand(seed * 77 + 5);
  /** One blade: how far up it goes, how thick it is, and how far it lies behind and beside the first one. */
  const one = (end: number, thick: number, back: number, beside: number, light: number, own: number): V3[] => {
    const first = !back, n = first ? 9 : 6, path: V3[] = [], paint = alloy(own), torn = first && broken < 1;
    let p = plus(plus(plus(foot, UP, -0.03), fwd, -back), side, beside);
    path.push(p);
    for (let i = 1; i <= n; i++) {
      const u = (i / n) * end, a = (mix(-9, bend, u ** 1.35) * PI) / 180, l = (h * 1.15 * end) / n;
      p = plus(plus(plus(p, UP, cos(a) * l), fwd, sin(a) * l), side, (-beside * 0.7) / n);
      path.push(p);
    }
    const wide = (t: number): number => (torn ? h * 0.088 * thick * (1 - t * end) ** 0.75 : h * 0.088 * thick * (1 - t) ** 0.7) + h * 0.004;
    loft(
      m, path, side, t => (first ? keel : plain)(wide(t), wide(t) * 0.8),
      (t, f, nn, at) => (torn && t > 0.99 ? cold(seed)(at, nn) : paint(at, nn, first ? WORN.has(f) : f === 2)), [false, torn]
    );
    if (!light) return path;
    // the line lies in the hollow of its front
    const inner = (i: number): V3 => { const y = cross(unit(less(path[min(n, i + 1)], path[i - 1])), side); return [-y[0], -y[1], -y[2]]; };
    ribbon(
      m, path.slice(1).map((q, i) => plus(q, inner(i + 1), wide((i + 1) / n) * 0.09 + 0.0014)),
      path.slice(1).map((_, i) => h * 0.011 * (1 - (i / n) ** 3)), t => inner(1 + Math.round(t * (n - 1))), () => line(light), null, 0
    );
    return path;
  };
  const main = one(broken, 1, 0, 0, lit, seed);
  one(min(broken * 0.8, some(r, 0.5, 0.64)), 0.84, h * 0.052, h * 0.036, 0, seed + 40);
  one(some(r, 0.28, 0.4), 0.74, h * 0.082, -h * 0.05, 0, seed + 80);
  return main;
}
/** Slag and splinters at the foot of something, and the hair that grows there. */
function litter(m: Mesh, r: Dice, n: number, far: number, seed: number): void {
  const paint = alloy(seed + 3);
  for (let i = 0; i < n; i++) {
    const s = some(r, 0.007, 0.019), p = plus(HERE, toward(r() * 360), far * some(r, 0.5, 1.2)), dark = r() < 0.6;
    chip(
      m, p, [s * 1.2, s * some(r, 0.4, 0.8), s], unit([some(r, -0.5, 0.5), 1, some(r, -0.5, 0.5)]),
      nn => (dark ? glassy(p, nn, false, seed) : paint(p, nn)), seed * 60 + i, 5
    );
  }
}
/** Hair that grows out of old metal: straight, thin, and it catches every light. */
function hair(m: Mesh, at: V3, n: number, h: number, r: Dice, up: V3 = UP): void {
  for (let i = 0; i < n; i++) {
    const a = r() * 360, d = unit(plus(up, toward(a), some(r, 0.08, 0.7))), l = h * some(r, 0.5, 1.1),
      root = plus(at, toward(r() * 360), h * 0.12 * r()), side = unit(cross(d, toward(a + 30))),
      c = shift(ramp(BRIGHT, some(r, 0.25, 1)), some(r, -0.15, 0.15)), nn = unit(plus(side, UP, 0.8));
    const p = (k: number, w: number): number[] => [-1, 1].map(
      s => m.point(plus(plus(root, d, l * k), side, s * w), nn, {
        on: 'bronze', rgb: shift(c, k * 0.3 - 0.2), sway: k * 0.4, also: ['sand', 0.3],
      })
    );
    const [a0, b0] = p(0, h * 0.022);
    m.thin(a0, b0, m.point(plus(root, d, l), nn, { on: 'bronze', rgb: shift(c, 0.2), sway: 0.4, also: ['sand', 0.3] }));
  }
}
const ribs = (seed: number, all: Rib[], more: (m: Mesh, r: Dice, paths: V3[][]) => void = () => {}): Model => {
  const r = rand(seed * 23 + 1), m = new Mesh(), paths = all.map((o, i) => rib(m, o, seed * 3 + i));
  more(m, r, paths);
  litter(m, r, 7, 0.14, seed);
  return grown({ name: `works_rib_${seed}`, mesh: m, reach: 0.12, floor: true });
};
/** A torn piece of the skin that hung between two ribs. */
function skin(m: Mesh, a: V3[], b: V3[], from: number, to: number, r: Dice): void {
  const paint = alloy(floor(r() * 90)), n = 4,
    rows = list(n, (k): V3[] => {
      const t = mix(from, to, k / (n - 1));
      return list(5, i => {
        const u = i / 4, tear = k === n - 1 ? (i % 2 ? 0.05 : -0.03) : k ? 0 : i % 2 ? 0.02 : -0.02, p = along(a, t + tear),
          q = along(b, t + tear);
        return plus(plus(p, less(q, p), u), UP, -sin(u * PI) * 0.018);
      });
    });
  const look = (u: number, v: number): Paint => paint(
    plus(rows[Math.round(v * (n - 1))][Math.round(u * 4)], HERE), v > 0.9 ? [0, 0.9, 0] : [0, -0.2, 0], v > 0.95
  );
  sheet(m, rows, look, look);
}

/** A blade for a gate that was never put together. Lies along a piece of a circle; `put` says where it goes. */
function blade(m: Mesh, size: number, put: (p: V3) => V3, seed: number, lit = 0, from = 0, to = 1, n = 11): void {
  const spots = list(n + 1, i => mix(from, to, i / n)),
    arc = (t: number, r: number, z = 0): V3 => { const a = (t - 0.5) * 2 * REACH; return [cos(a) * r * size, sin(a) * r * size, z * size]; };
  const mid = (t: number): number => { const [a, b] = edges(t); return (a + b) / 2; },
    half = (t: number): number => { const [a, b] = edges(t); return (b - a) / 2; },
    deep = (t: number): number => 0.013 + 0.022 * sin(PI * t ** 0.9), paint = alloy(seed), o = put(HERE);
  const lens = (t: number): Outline => {
    const k = mix(from, to, t), w = half(k) * size, d = deep(k) * size;
    return bevelled([[-w, 0], [-w * 0.45, -d], [w * 0.5, -d], [w, 0], [w * 0.5, d], [-w * 0.45, d]], w * 0.14);
  };
  /** Where a name was, somebody has burned it away. */
  const skinOf = (t: number, f: number, nn: V3, at: V3): Paint => {
    const p = faceOf(at, nn, f, paint), burnt = clamp(1.25 - abs(mix(from, to, t) - 0.5) * 9) * (f % 2 ? 0.4 : 1);
    return burnt > 0.05 ? { ...p, rgb: blend3(p.rgb, tone('#1c1817'), burnt * 0.85), also: ['rust', 0.3 + burnt * 0.5], and: undefined } : p;
  };
  loft(m, spots.map(t => put(arc(t, mid(t)))), t => less(put(arc(mix(from, to, t), 1)), o), lens, skinOf, [true, true]);
  if (!lit) return;
  for (const s of [1, -1]) {
    const face = less(put([0, 0, s]), o), lane = spots.slice(1, -1).filter(t => t > 0.05 && t < 0.95);
    ribbon(
      m, lane.map(t => put(arc(t, mid(t) - half(t) * 0.52, s * (deep(t) + 0.0035)))), lane.map(t => size * 0.0105 * (0.5 + 0.5 * sin(PI * t))),
      () => face, () => line(lit), null, 0
    );
  }
}
/** Turns something flat upright, leans it, turns it, and sets it down. */
const placed = (at: V3, compass: number, lean: number, roll: number) => (p: V3): V3 => plus(
  at, spun(spun(spun(p, [0, 0, 1], roll), [1, 0, 0], lean), UP, compass)
);
type Laid = [at: V3, compass: number, lean: number, roll: number, size: number, lit: number, from?: number, to?: number];
const blades = (seed: number, all: Laid[]): Model => {
  const r = rand(seed * 31 + 5), m = new Mesh();
  all.forEach(
    ([at, compass, lean, roll, size, lit, from, to], i) => blade(m, size, placed(at, compass, lean, roll), seed * 5 + i, lit, from, to)
  );
  litter(m, r, 6, 0.12, seed + 9);
  for (let i = 0; i < 3; i++) hair(m, plus([0, -0.002, 0], toward(r() * 360), some(r, 0.03, 0.1)), 8, some(r, 0.03, 0.05), r);
  return grown({ name: `works_blade_${seed}`, mesh: m, reach: 0.1, floor: true });
};

/** The last pour. The bowl tipped, the metal left its lip, and that is as far as it ever got. */
function crucible(): Model {
  const r = rand(77), m = new Mesh(), n = 14, c: V3 = [-0.04, 0.27, 0], axis = unit([0.62, 0.72, 0]), out0 = unit(cross(cross(axis, UP), axis)),
    low: V3 = [-out0[0], -out0[1], -out0[2]], side = cross(axis, low), paint = alloy(5);
  // round the bowl: angle 0 is where the spout is, the lowest point of the rim
  const ring = (rad: number, high: number, lip = 0): V3[] => list(n, i => {
    const a = (i / n) * 2 * PI, spout = lip * exp(-((min(a, 2 * PI - a) / 0.42) ** 2)), k = rad * (1 + spout * 0.3);
    return plus(plus(plus(c, axis, high - spout * 0.012), low, cos(a) * k), side, sin(a) * k);
  });
  const outer = [
    [plus(c, axis, -0.11)],
    ...[
      [0.045, -0.105, 0], [0.085, -0.088, 0], [0.111, -0.053, 0], [0.122, -0.008, 0], [0.121, 0.044, 0.4], [0.127, 0.066, 1],
    ].map(([q, y, s]) => ring(q, y, s)),
  ];
  const inner = [
    ...[[0.127, 0.066, 1], [0.112, 0.064, 0.9], [0.103, 0.02, 0.4], [0.082, -0.03, 0], [0.045, -0.052, 0]].map(([q, y, s]) => ring(q, y, s)),
    [plus(c, axis, -0.056)],
  ];
  const at = (rows: V3[][]) => (u: number, v: number): V3 => {
    const row = rows[Math.round(v * (rows.length - 1))];
    return row[Math.round(u * n) % row.length];
  };
  sheet(m, outer, (u, v) => { const p = at(outer)(u, v); return paint(p, unit(less(p, c)), v > 0.95); }, undefined, true);
  // inside, a skin of cold metal lies where the last of it stood; above that the wall is burnt
  sheet(m, inner, (u, v) => {
    const p = at(inner)(u, v);
    return v < 0.1 ? paint(p, UP, true) : v > 0.55 ? cold(3)(p, UP) : { on: 'rust', rgb: shift(tone('#4a3a36'), 0.1), also: ['bronze', 0.3] };
  }, undefined, true);
  // a line of light all round the belly, out on one side
  const belt = ring(0.1235, 0.012);
  ribbon(
    m, [...belt.slice(3), ...belt.slice(0, 1)], [0.004],
    t => unit(less([...belt.slice(3), belt[0]][Math.round(t * (n - 3))], plus(c, axis, 0.012))), () => line(0.5), null, 0
  );
  // the stream, frozen on its way down, and where it came to rest
  const lip = plus(plus(c, low, 0.155), axis, 0.05),
    fall: V3[] = list(9, i => {
      const t = i / 8;
      return [lip[0] + 0.012 + 0.062 * sqrt(t) + 0.004 * sin(i * 2.1), mix(lip[1] + 0.006, 0.004, t ** 1.15), lip[2] + 0.005 * sin(i * 1.7)];
    });
  stem(
    m, [plus(lip, low, -0.05), ...fall], [0.012, 0.02, 0.0165, 0.013, 0.0112, 0.0125, 0.0105, 0.012, 0.018, 0.034], 7,
    (_t, p) => ({ ...cold(8)(p, UP), rgb: shift(ramp(COLD, 0.7 + 0.3 * noise(p[0] * 40, p[1] * 40, p[2] * 40)), 0.05) })
  );
  const end = fall[8],
    pool = (k: number, y: number): V3[] => list(12, i => {
      const a = (i / 12) * 2 * PI, q = k * (1 + 0.32 * sin(i * 2.3) + 0.2 * sin(i * 4.1));
      return [end[0] + 0.03 + cos(a) * q * 1.25, y, end[2] - sin(a) * q];
    });
  sheet(
    m, [pool(0.1, -0.006), pool(0.086, 0.006), pool(0.05, 0.0105), [[end[0] + 0.02, 0.013, end[2]]]], (u, v) => cold(6)([u * 3, v, 0], UP),
    undefined, true
  );
  // the cradle: two horns that hold it by its axle
  for (const s of [1, -1]) {
    const hub = plus(c, side, s * 0.128), out = s * Math.sign(side[2]), foot: V3 = [-0.11, -0.03, hub[2] + out * 0.045];
    const path = [
      foot, plus(foot, [0, 0.1, out * 0.016]), plus(foot, [0.028, 0.19, out * 0.012]), plus(hub, [0.006, -0.045, out * 0.034]),
      plus(hub, [0.004, 0.02, out * 0.032]), plus(hub, [-0.012, 0.075, out * 0.046]), plus(hub, [-0.05, 0.12, out * 0.066]),
    ];
    const horn = (t: number): Outline => {
      const w = mix(0.05, 0.004, t ** 1.3);
      return bevelled([[w, 0], [0, w * 0.55], [-w, 0], [0, -w * 0.55]], w * 0.16);
    };
    loft(m, path, [1, 0, 0], horn, (_t, f, nn, p) => faceOf(p, nn, f, alloy(9 + s)), [false, false]);
    stem(m, [plus(c, side, s * 0.112), plus(hub, side, s * 0.05)], [0.021, 0.016], 7, (_t, p) => paint(p, UP, true), { closed: true });
  }
  litter(m, r, 5, 0.17, 4);
  hair(m, [-0.13, 0, 0.1], 9, 0.045, r);
  return grown({ name: 'works_crucible_1', mesh: m, reach: 0.12, floor: true });
}

/** Where the heat went: a stack of five flutes that wind round each other and open at the top like a hand. */
function flue(seed: number, h: number, thick: number, twist: number, torn: number): Model {
  const r = rand(seed * 37 + 2), m = new Mesh(), paint = alloy(seed + 20), n = 8, lean = plus(HERE, toward(r() * 360), h * 0.05),
    path = list(n + 1, i => plus([0, mix(-0.03, h, i / n), 0], lean, sin((i / n) * 2.4)));
  const line0 = [1.6, 1.12, 0.92, 0.84, 0.8, 0.78, 0.8, 0.88, 1.02].map(v => v * thick);
  stem(m, path, line0, BLADES * 2, (_t, p, a) => paint(p, [0, 0.1, 0], Math.round(a * BLADES * 2) % 2 === 0), { ribs: 0.26, twist });
  // inside it is dark, and at the top five blades bend outwards; storms have taken some
  const top = path[n];
  stem(
    m, [top, plus(top, UP, -h * 0.09)], [thick * 0.86, thick * 0.5], BLADES * 2, () => ({ on: 'rust', rgb: tone('#231d1c') }),
    { closed: true, twist: 0 }
  );
  for (let k = 0; k < BLADES; k++) {
    const a = 90 - (k * 360) / BLADES + twist * 0, out = toward(a), short = r() < torn ? some(r, 0.25, 0.5) : 1, l = h * 0.19 * short,
      side = toward(a + 90), root = plus(top, out, thick * 0.78);
    const p = [0, 0.4, 0.75, 1].map(t => plus(plus(plus(root, UP, l * (t - 0.12)), out, l * t * t * 0.72), side, l * t * t * 0.3));
    loft(
      m, p, side,
      t => {
        const w = thick * mix(0.52, short < 1 ? 0.36 : 0.03, t), d = thick * 0.1;
        return [[w, -d * 0.3], [0, d], [-w, -d * 0.3], [0, -d * 0.4]];
      }, (t, f, nn, at) => paint(at, nn, f === 0 || t > 0.95), [false, short < 1]
    );
  }
  for (let k = 0; k < BLADES; k++) { // feet
    const a = k * 72 + 20, out = toward(a),
      p = [
        plus([0, h * 0.2, 0], out, thick * 0.7), plus([0, h * 0.09, 0], out, thick * 1.25), plus([0, h * 0.02, 0], out, thick * 2.1),
        plus([0, -0.02, 0], toward(a + 8), thick * 2.9),
      ];
    loft(
      m, p, toward(a + 90), t => { const w = thick * mix(0.2, 0.1, t); return [[w, 0], [0, w * 1.4], [-w, 0], [0, -w]]; },
      (_t, f, nn, at) => paint(at, nn, f % 2 === 0)
    );
  }
  ribbon(
    m, path.slice(1, n).map((p, i) => plus(p, toward(-(twist * (i + 1)) / n + 72 * 1.25), line0[i + 1] * 0.78)), [h * 0.007],
    t => toward(-(twist * (t * (n - 2) + 1)) / n + 90), t => line(t > 0.7 ? 0.12 : 0.5), null, 0
  );
  litter(m, r, 6, thick * 3, seed + 14);
  hair(m, plus([0, 0, 0], toward(100), thick * 2), 8, 0.04, r);
  return grown({ name: `works_flue_${seed}`, mesh: m, reach: 0.1, floor: true });
}

/** A hammer as large as a tree, raised over its anvil for the last nine hundred years. */
function hammer(): Model {
  const r = rand(91), m = new Mesh(), paint = alloy(31),
    arm: V3[] = [[-0.2, -0.03, 0], [-0.215, 0.09, 0], [-0.2, 0.22, 0], [-0.15, 0.33, 0], [-0.065, 0.4, 0], [0.03, 0.42, 0], [0.105, 0.405, 0]];
  loft(
    m, arm, [0, 0, 1],
    t => {
      const w = mix(0.058, 0.024, t), d = mix(0.075, 0.026, t);
      return bevelled([[w * 0.55, -d * 0.6], [w, 0], [w * 0.55, d * 0.6], [-w * 0.55, d * 0.6], [-w, 0], [-w * 0.55, -d * 0.6]], w * 0.16);
    }, (_t, f, nn, p) => faceOf(p, nn, f, paint), [false, true]
  );
  // the counterweight behind, and the head
  loft(
    m, [[-0.15, 0.32, 0], [-0.2, 0.345, 0], [-0.252, 0.335, 0], [-0.285, 0.295, 0]], [0, 0, 1],
    t => { const q = mix(0.03, 0.015, t); return [[q, 0], [0, q * 0.8], [-q, 0], [0, -q * 0.8]]; }, (_t, f, nn, p) => paint(p, nn, f % 2 === 0)
  );
  bead(m, [-0.288, 0.31, 0], [0, -1, 0], 0.125, 0.044, (t, p) => paint(p, [0, 0, 0], t > 0.8), 9, [0.5, 0.8, 1, 0.92, 0.4]);
  const neck: V3 = [0.112, 0.4, 0];
  stem(
    m, [plus(neck, UP, 0.03), neck, plus(neck, UP, -0.05), plus(neck, UP, -0.1), plus(neck, UP, -0.165), plus(neck, UP, -0.18)],
    [0.012, 0.03, 0.036, 0.055, 0.062, 0.05], 10,
    (t, p) => (t > 0.95 ? { on: 'bronze', rgb: tone(BRIGHT[2]), also: ['sand', 0.3] } : paint(p, [0, 0, 0], t > 0.75)), { closed: true }
  );
  stem(m, [plus(neck, UP, -0.062), plus(neck, UP, -0.067)], [0.0425, 0.0445], 10, () => line(0.55));
  // the anvil, and what lay on it
  stem(
    m, [[0.115, -0.03, 0], [0.115, 0.03, 0], [0.115, 0.075, 0], [0.115, 0.1, 0], [0.115, 0.108, 0]], [0.085, 0.052, 0.058, 0.078, 0.07], 10,
    (t, p) => paint(p, [0, t > 0.9 ? 1 : 0, 0], t > 0.7), { closed: true }
  );
  blade(m, 0.2, placed([0.02, 0.122, 0.02], 25, 90, 0), 44, 0.3, 0.12, 0.9, 6);
  for (const s of [1, -1]) loft(
    m, [[-0.2, 0.2, s * 0.03], [-0.165, 0.12, s * 0.075], [-0.12, 0.045, s * 0.11], [-0.05, -0.02, s * 0.15]], [1, 0, 0],
    t => { const q = mix(0.03, 0.012, t); return bevelled([[q, 0], [0, q], [-q, 0], [0, -q]], q * 0.2); },
    (_t, f, nn, p) => faceOf(p, nn, f, paint)
  );
  litter(m, r, 8, 0.2, 12);
  hair(m, [-0.12, 0, 0.09], 9, 0.05, r);
  return grown({ name: 'works_hammer_1', mesh: m, reach: 0.12, floor: true });
}

/** What fed the furnaces: pipes that run together like roots, come up, and go down again. */
type Pipe = [from: [number, number], to: [number, number], high: number, thick: number, lit?: number, cutAt?: number];
function conduit(seed: number, pipes: Pipe[]): Model {
  const r = rand(seed * 41 + 3), m = new Mesh();
  pipes.forEach(([from, to, high, thick, lit = 0, cutAt = 1], i) => {
    const n = 9, paint = alloy(seed * 7 + i),
      path = list(n + 1, (k): V3 => {
        const t = (k / n) * cutAt, bow = sin(t * PI);
        return [mix(from[0], to[0], t) + 0.03 * sin(t * 5 + i), -0.03 + high * bow ** 0.75, mix(from[1], to[1], t) + 0.04 * sin(t * 4 + i * 2)];
      });
    stem(
      m, path, [thick * 1.15, thick, thick, thick * 0.96, thick * 0.96, thick * 0.96, thick, thick, thick, thick * (cutAt < 1 ? 1.1 : 1.15)], 7,
      (t, p, a) => (cutAt < 1 && t > 0.97 ? { ...cold(i)(p, UP), rgb: tone(COLD[2]) } : paint(p, [0, cos(a * 2 * PI) * 0.6, 0]))
    );
    for (const k of [2, 5, 7]) if (k / n < 0.95) { // cuffs
      const p = path[k], d = unit(less(path[k + 1], path[k - 1]));
      stem(
        m, [plus(p, d, -thick * 0.75), plus(p, d, -thick * 0.45), plus(p, d, thick * 0.45), plus(p, d, thick * 0.75)],
        [thick * 1.04, thick * 1.3, thick * 1.3, thick * 1.04], 7, (_t, q) => paint(q, UP, true)
      );
    }
    if (lit) ribbon(
      m,
      path.slice(1, n).map(
        (p, k) => plus(p, unit(cross(unit(less(path[k + 2], path[k])), unit(cross(unit(less(path[k + 2], path[k])), UP)))), -thick * 1.02)
      ), [thick * 0.22], () => UP, () => line(lit), null, 0
    );
    if (cutAt < 1) for (let k = 0; k < 2; k++) strand(
      m,
      list(
        6, (q): V3 => plus(plus(path[n], unit(less(path[n], path[n - 1])), q * thick * 0.7), UP, -q * q * thick * 0.12 + 0.3 * thick * (k - 1.5))
      ), thick * 0.35, toward(k * 70), () => ({ on: 'bronze', rgb: tone(BRIGHT[1]), sway: 0.25 }), k
    );
  });
  litter(m, r, 5, 0.13, seed + 5);
  for (let i = 0; i < 3; i++) hair(m, plus([0, 0, 0], toward(r() * 360), some(r, 0.05, 0.12)), 7, some(r, 0.03, 0.05), r);
  return grown({ name: `works_conduit_${seed}`, mesh: m, reach: 0.08, floor: true });
}

// ---- what has been left ----------------------------------------------------------------------------------
/** Slag: glass that never wanted to be glass. Near-black, with a film of colour on it, like oil. */
function glassy(at: V3, n: V3, edge: boolean, seed: number): Paint {
  const [x, y, z] = at, film = 0.5 + 0.5 * sin(noise(x * 5 + seed, y * 5, z * 5) * 6 + n[0] * 3 + n[2] * 2), dust = dusty(y, n) * 0.9;
  const c = shift(
    blend3(ramp(SLAG, 0.35 + 0.4 * noise(x * 9, y * 9 + seed, z * 9)), blend3(tone('#2f6f78'), tone('#8a4a63'), film), 0.42),
    n[1] * 0.15 + (edge ? 0.45 : 0)
  );
  return { on: 'glassy', rgb: blend3(c, tone(ASH[1]), dust * 0.7), also: ['sand', 0.3 + dust * 0.6] };
}
const slag = (seed: number, parts: [x: number, y: number, z: number, size: number, high: number][]): Model => {
  const r = rand(seed * 3 + 11), m = new Mesh();
  parts.forEach(
    ([x, y, z, s, high], i) => stone(
      m,
      moved(
        turned(
          rough({ size: [s, s * high, s * some(r, 0.7, 1)], sides: 8, seed: seed * 12 + i, bite: [0.62, 1] }), unit([r() - 0.5, 0, r() - 0.5]),
          some(r, -25, 25)
        ), [x, y, z]
      ), 0.0032, (at, n, edge) => glassy(at, n, edge, seed + i)
    )
  );
  const far = max(...parts.map(p => hypot(p[0], p[2]) + p[3] * 0.7));
  for (let i = 0; i < 12; i++) {
    const s = some(r, 0.006, 0.017), p = plus(HERE, toward(r() * 360), far * some(r, 0.75, 1.25));
    chip(
      m, p, [s * 1.2, s * some(r, 0.5, 1.1), s * 0.8], unit([some(r, -0.6, 0.6), 1, some(r, -0.6, 0.6)]), n => glassy(p, n, false, i),
      seed * 80 + i, 4
    );
  }
  hair(m, plus(HERE, toward(r() * 360), far * 0.8), 7, 0.035, r);
  return grown({ name: `works_slag_${seed}`, mesh: m, reach: 0.08, floor: true });
};
/** Pieces of skin and rib, half under the ash. */
const scrap = (seed: number, n: number, far: number): Model => {
  const r = rand(seed * 13 + 7), m = new Mesh();
  for (let i = 0; i < n; i++) {
    const a = r() * 360, at = plus([0, some(r, -0.012, 0.01), 0], toward(i * 137), far * sqrt(i / n)), l = some(r, 0.06, 0.13),
      curl = some(r, 0.5, 1.6), roll = toward(a, some(r, 10, 60)), side = unit(cross(roll, UP)), up = cross(side, roll),
      w = l * some(r, 0.2, 0.36), paint = alloy(seed * 9 + i);
    const path = list(6, k => { const t = k / 5 - 0.4; return plus(plus(at, roll, t * l), up, -curl * t * t * l); });
    loft(
      m, path, side,
      t => { const q = w * (1 - 0.45 * abs(t - 0.45)), d = 0.0035; return bevelled([[q, -d], [q, d], [-q, d], [-q, -d]], 0.0016); },
      (_t, f, nn, p) => faceOf(p, nn, f, paint), [true, true]
    );
  }
  litter(m, r, 8, far * 1.3, seed + 30);
  for (let i = 0; i < 2; i++) hair(m, plus(HERE, toward(r() * 360), far * 0.7), 8, 0.04, r);
  return grown({ name: `works_scrap_${seed}`, mesh: m, reach: 0.07, floor: true });
};

// ---- what grows ------------------------------------------------------------------------------------------
/** A fern of metal. Crystals know one angle only, so every branch leaves at sixty degrees, and every branch of a branch too. */
function crystal(m: Mesh, from: V3, way: V3, face: V3, size: number, r: Dice): void {
  const up = unit(plus(face, way, -dotOf(face, way))), tint = some(r, -0.12, 0.12);
  const put = (at: V3, d: V3, l: number, wide: number, t0: number): void => {
    const look = (t: number): Paint => {
      const k = clamp(t0 + t * (1 - t0) * 0.9);
      return {
        on: 'bronze',
        rgb: shift(k < 0.4 ? ramp(VERDI, 0.35 + k * 1.4) : blend3(ramp(VERDI, 0.95), ramp(BRIGHT, 0.5 + k * 0.5), ease(0.45, 0.58, k)), tint),
        also: ['sand', 0.4], sway: 0.06 * k, open: 0.35,
      };
    };
    kite(m, { from: at, way: d, up, long: l, wide, belly: 0.22, fold: 0.9, look, under: look });
  };
  put(from, way, size, size * 0.075, 0);
  for (let k = 1; k <= 6; k++) {
    const t = k / 7, p = plus(from, way, size * t), l = size * 0.5 * (1 - t) ** 0.7 * (k === 1 ? 0.72 : 1);
    for (const s of [1, -1]) {
      const d = spun(way, up, s * 60), long = l * some(r, 0.82, 1.1);
      put(p, d, long, size * 0.058, t * 0.8);
      if (k < 5) for (const s2 of [1, -1]) put(plus(p, d, long * 0.42), spun(d, up, s2 * 60), long * 0.42, size * 0.045, 0.45 + t * 0.4);
    }
  }
}
const dotOf = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crystals = (seed: number, n: number, size: number): Model => {
  const r = rand(seed * 17 + 9), m = new Mesh();
  for (let i = 0; i < n; i++) {
    const a = i * 137.5 + some(r, -20, 20), way = unit(plus(UP, toward(a), i ? some(r, 0.35, 0.95) : 0.12));
    crystal(m, plus([0, -0.008, 0], toward(a), size * 0.05), way, toward(a + some(r, -35, 35)), size * (i ? some(r, 0.55, 0.9) : 1), r);
  }
  for (let i = 0; i < 4; i++) bubble(
    m, plus([0, -0.002, 0], toward(i * 90 + some(r, -30, 30)), size * some(r, 0.12, 0.24)), size * some(r, 0.05, 0.1), r
  );
  return grown({ name: `works_crystal_${seed}`, mesh: m, reach: 0.06, floor: true });
};
/** Green stone in bubbles, laid down ring by ring. */
function bubble(m: Mesh, at: V3, s: number, r: Dice, sides = 7): void {
  const off = some(r, -0.15, 0.15), lean = unit(plus(UP, toward(r() * 360), 0.25));
  bead(
    m, plus(at, lean, -s * 0.5), lean, s * 1.6, s,
    (t, _p) => ({ on: 'sand', rgb: shift(ramp(VERDI, 0.5 + 0.42 * sin(t * 17)), off), also: ['glassy', 0.3] }), sides, [0.95, 1, 0.86, 0.5, 0]
  );
}
const bubbles = (seed: number, n: number, size: number): Model => {
  const r = rand(seed * 7 + 5), m = new Mesh();
  for (let i = 0; i < n; i++) bubble(
    m, plus([0, -0.003, 0], toward(i * 137.5), size * 0.62 * sqrt(i)), size * mix(1, 0.4, i / n) * some(r, 0.8, 1.15), r, i < 3 ? 9 : 7
  );
  for (let i = 0; i < 3; i++) hair(m, plus(HERE, toward(i * 120 + 40), size * 1.6), 7, size * 1.3, r);
  return grown({ name: `works_bubble_${seed}`, mesh: m, reach: 0.05, floor: true });
};
const whiskers = (seed: number, tufts: [x: number, z: number, n: number, h: number][]): Model => {
  const r = rand(seed * 5 + 13), m = new Mesh();
  for (const [x, z, n, h] of tufts) hair(m, [x, -0.004, z], n, h, r);
  return grown({ name: `works_hair_${seed}`, mesh: m, reach: 0.03, dark: 0.7, floor: true });
};

// ---- the floor of the halls ------------------------------------------------------------------------------
interface Hall {
  seed: number;
  /** The channels the metal ran through: how far a point is from the middle of the nearest one. */
  run: (x: number, z: number) => number;
  wide: number;
  /** Seams between the plates of the floor, the same way. */
  seam: (x: number, z: number) => number;
  /** Troughs in the shape of what was cast in them: below 0 inside. */
  trough?: (x: number, z: number) => number;
  /** Lines of light let into the floor: points on the plan. Here and there one has gone out. */
  lines: [number, number][][];
  /** How much ash has blown in, 0 to 1, and a crack that goes all the way down. */
  ash: number;
  crack?: [number, number][];
}
const lay = (k: Mat, parts: [Surface, number][], rgb: V3): void => {
  k.w.fill(0);
  for (const [name, part] of parts) k.w[SURFACES.indexOf(name)] += part;
  [k.r, k.g, k.b] = rgb;
};
function hall(o: Hall): Model {
  const { seed, run, wide, seam, trough = () => 9, lines, ash, crack } = o, r = rand(seed * 71 + 3), m = new Mesh();
  const dune = (x: number, z: number): number => {
    const d = hypot(x, z), rise = ease(0.3, 0.76, d + 0.1 * noise(x * 3, seed, z * 3)),
      ripple = sin((x * 0.8 + z * 0.6 + 0.05 * noise(x * 6, 2, z * 6)) * 125 + seed) * 0.0016;
    return -0.026 + (0.024 + 0.075 * ash) * rise + 0.075 * (
      fbm(x * 2.3 + seed * 3, 5, z * 2.3, 3) + (ash - 0.66) * 0.5
    ) * ease(0.2, 0.46, d) + ripple - 0.05 * ease(0.1, 0.02, trough(x, z));
  };
  const plate = (x: number, z: number): number => 0.016 + 0.0035 * noise(x * 2.1 + seed, 8, z * 2.1) - 0.0045 * ease(0.0065, 0.002, seam(x, z)),
    full = (x: number, z: number): boolean => noise(x * 2.4 + seed, 21, z * 2.4) > -0.32;
  const floorAt = (x: number, z: number): number => {
    const d = run(x, z), q = trough(x, z),
      y = plate(x, z) + 0.0075 * exp(-(((d - wide - 0.006) / 0.0055) ** 2)) + 0.009 * exp(-(((q - 0.008) / 0.0065) ** 2));
    const metal = full(x, z) ? 0.0055 - 0.0035 * (d / wide) ** 2 + 0.001 * noise(x * 40, 3, z * 40) : 0.018;
    return y - metal * 1.2 * ease(wide, wide * 0.72, d) - 0.03 * ease(0, -0.016, q);
  };
  const land = (x: number, z: number): number => {
    const a = floorAt(x, z), b = dune(x, z), h = max(0.014 - abs(a - b), 0) / 0.014;
    return max(a, b) + h * h * 0.0035;
  };
  const tilt = (x: number, z: number): V3 => unit([land(x - 0.01, z) - land(x + 0.01, z), 0.02, land(x, z - 0.01) - land(x, z + 0.01)]),
    on = (x: number, z: number, up = 0): V3 => [x, land(x, z) + up, z];
  const toCrack = (x: number, z: number): number => {
    let d = 9;
    if (crack) crack.slice(1).forEach(([bx, bz], i) => {
      const [ax, az] = crack[i], ex = bx - ax, ez = bz - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez)),
        all = (i + t) / (crack.length - 1);
      d = min(
        d, hypot(x - ax - ex * t, z - az - ez * t) - 0.034 * sin(PI * clamp(0.06 + 0.88 * all)) ** 0.6 - 0.013 * noise(x * 16, seed, z * 16)
      );
    });
    return d;
  };
  const ground = field(
    (x, y, z) => max(
      (y - land(x, z)) * 0.72, hexed(x, z) - APOTHEM + 0.012 + 0.03 * noise(x * 5, y * 6 + seed, z * 5) + 0.012 * noise(x * 14, y * 14, z * 14)
    ), [0, 0, 0, 1]
  );
  const gap: Shape = field((x, y, z) => max(toCrack(x, z) - y * 0.12, -y - 0.23) * 0.8, [0, -0.1, 0, 1]),
    body = crack ? cut(ground, gap, 0.006) : ground, paint = alloy(seed + 50, 0);
  const finish: NonNullable<Model['finish']> = (p, n, k, open, e) => {
    const [x, y, z] = p, a = floorAt(x, z), b = dune(x, z), d = run(x, z);
    if (y < land(x, z) - 0.022) { // the sides, and the crack: far down something has never gone out
      const hot = crack && toCrack(x, z) < 0.03 ? ease(-0.1, -0.215, y) : 0,
        wall = shift(ramp(['#3a3636', '#5d5350', '#7a6a5e'], 0.5 + 0.5 * noise(x * 7, y * 26, z * 7)), e * 0.2);
      lay(k, [['rock', 1]], blend3(wall, tone('#ff7a30'), hot * 0.9));
      k.glow = hot * 0.3;
      k.lamp = hot * 0.8;
      return;
    }
    const dust = clamp(ease(0.009, -0.004, a - b) + 0.22 * noise(x * 11, 4, z * 11) - 0.08 + (1 - open) * 0.3),
      stain = clamp(ease(0.05, 0.01, d - wide) * 0.4 + noise(x * 4, 11, z * 4) * 0.4),
      sand = blend3(ramp(ASH, clamp(0.5 + fbm(x * 5, 3, z * 5, 3) + (n[0] + n[2]) * 0.5)), tone('#8a5638'), stain * 0.55);
    const hollow = trough(x, z) < -0.004, metal = (d < wide * 0.9 && full(x, z)) || hollow, w = metal ? cold(seed)(p, n) : paint(p, n, e > 0.5),
      scuff = noise(x * 8 + seed, 3, z * 8) * 0.12, burnt = metal ? 0 : ease(0.3, 0.62, noise(x * 3.4 + seed * 2, 41, z * 3.4)) * 0.75,
      rgb = shift(blend3(w.rgb, tone('#241f1e'), burnt), metal ? (hollow ? -0.12 : 0.05) : -0.5 * ease(0.006, 0.002, seam(x, z)) - 0.24 + scuff);
    // flat metal would throw the sun straight back, so the floor is more scale and rust than shine
    lay(
      k,
      metal ? [['bronze', 0.5 * (1 - dust)], ['rust', 0.5 * (1 - dust)], ['sand', dust]] : [
        ['bronze', 0.24 * (1 - dust)], ['rust', 0.42 * (1 - dust)], ['sand', 0.34 * (1 - dust) + dust],
      ], blend3(rgb, sand, dust)
    );
  };
  // the lines run in a groove of their own; ash has covered parts of them, and parts are dead
  for (const path of lines) {
    let piece: V3[] = [];
    const flush = (): void => {
      if (piece.length > 7) ribbon(
        m, piece, piece.map((_, i) => 0.0036 * min(1, i * 0.5 + 0.3, (piece.length - 1 - i) * 0.5 + 0.3)), () => UP, () => line(0.42), null, 0
      );
      piece = [];
    };
    for (const [x, z] of path) {
      if (
        noise(x * 2.4 + seed, 31, z * 2.4) < -0.3 || dune(x, z) > floorAt(x, z) - 0.002 || toCrack(x, z) < 0.012 || hexed(x, z) > APOTHEM - 0.04
      ) flush();
      else piece.push(on(x, z, 0.0016));
    }
    flush();
  }
  // small things: slag in the ash, hair and bubbles along the channels, crystals the size of a hand
  const sow = sower(r, (x, z, room) => toCrack(x, z) > 0.012 + room),
    bank = (x: number, z: number): number => max(ease(0.05, 0.012, abs(run(x, z) - wide - 0.012)), ease(0.05, 0.012, abs(trough(x, z) - 0.014)));
  const ashy = (x: number, z: number): number => ease(-0.002, 0.012, dune(x, z) - floorAt(x, z));
  sow(180, 0.004, (x, z, d) => (0.35 + 0.65 * ashy(x, z)) * ease(0.05, 0.25, d) * ease(-0.12, 0.3, noise(x * 5.5, seed + 1, z * 5.5)), (x, z, i) => {
    const s = some(r, 0.0028, 0.0085), p = on(x, z), kind = r();
    chip(
      m, p, [s * 1.2, s * some(r, 0.3, 0.7), s * 0.9], unit(plus(tilt(x, z), [some(r, -0.4, 0.4), 0, some(r, -0.4, 0.4)])),
      n => ({
        ...(
          kind < 0.5 ? {
            on: 'rock' as Surface, rgb: shift(ramp(SLAG, 0.4 + kind), n[1] * 0.2 + 0.1),
          } : kind < 0.9 ? {
            on: 'rock' as Surface, rgb: shift(ramp(ASH, kind), n[1] * 0.1),
          } : { on: 'bronze' as Surface, rgb: ramp(BRIGHT, 0.6) }
        ), open: 0.7,
      }), seed * 300 + i
    );
  });
  sow(
    90, 0.011, (x, z, d) => (0.12 + bank(x, z)) * ease(0.12, 0.26, d),
    (x, z) => hair(m, on(x, z, -0.001), 6, mix(0.012, 0.03, ease(0.2, 0.7, hypot(x, z))) * some(r, 0.7, 1.4), r, tilt(x, z))
  );
  sow(22, 0.018, (x, z, d) => (bank(x, z) + 0.1 * ease(0.02, 0.008, seam(x, z))) * ease(0.18, 0.3, d), (x, z) => {
    const n = 2 + floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const p = plus(on(x, z), toward(r() * 360), i * 0.007), s = some(r, 0.0045, 0.0105) * (i ? 0.7 : 1);
      bead(m, plus(p, UP, -s * 0.5), UP, s * 1.5, s, t => ({ on: 'sand', rgb: ramp(VERDI, 0.5 + 0.45 * sin(t * 15)) }), 6, [0.95, 1, 0.7, 0]);
    }
  });
  sow(16, 0.03, (x, z, d) => (0.25 * ashy(x, z) + bank(x, z)) * ease(0.3, 0.5, d), (x, z) => {
    const s = some(r, 0.022, 0.05), n = 3;
    for (let i = 0; i < n; i++) {
      const a = i * 120 + r() * 90, way = unit(plus(UP, toward(a), some(r, 0.3, 0.9))),
        up = unit(plus(toward(a + 20), way, -dotOf(toward(a + 20), way))), from = on(x, z, -0.002), l = s * some(r, 0.6, 1);
      const look = (t: number): Paint => ({ on: 'bronze', rgb: t < 0.4 ? ramp(VERDI, 0.4 + t) : ramp(BRIGHT, t), also: ['sand', 0.3] });
      kite(m, { from, way, up, long: l, wide: l * 0.1, belly: 0.2, fold: 0.9, look, under: look });
      for (const t of [0.25, 0.48, 0.7]) for (const q of [1, -1]) kite(m, {
        from: plus(from, way, l * t), way: spun(way, up, q * 60), up, long: l * 0.42 * (1 - t), wide: l * 0.07, belly: 0.22, fold: 0.9, look,
        under: look,
      });
    }
  });
  return grown({
    name: `works_${seed}`, body, bounds: [[-0.9, -0.26, -0.9], [0.9, 0.24, 0.9]], res: 0.0115, tris: 3000, fine: near, mesh: m.lean(),
    reach: 0.07, finish, wear: 0.6, walk: true, crease: 46,
  });
}
/** Distance to the nearest of five arms that wind out from the middle, the way the blades of a gate lie. */
const arms = (swirl: number, from: number, off = 0) => (x: number, z: number): number => {
  const d = hypot(x, z), a = atan2(z, x) + swirl * max(0, d - from) + off, step = (2 * PI) / BLADES, k = a / step,
    near = abs(k - Math.round(k)) * step;
  return max((near * d) / sqrt(1 + (swirl * d) ** 2), (from - d) * 0.9);
};
/** Points along a piece of a circle round the middle, and along one of the arms that wind out from it. */
const round = (r0: number, from: number, to: number): [number, number][] => list(floor((to - from) / 5) + 1, i => {
  const a = ((from + i * 5) * PI) / 180;
  return [cos(a) * r0, sin(a) * r0];
});
const armOf = (swirl: number, from: number, k: number, off: number, start = from + 0.02, end = 0.7): [number, number][] => list(24, i => {
  const d = mix(start, end, i / 23), a = (k * 2 * PI) / BLADES - swirl * max(0, d - from) - off;
  return [cos(a) * d, sin(a) * d];
});
/** The trough for one blade, lying round a point. */
const mould = (cx: number, cz: number, size: number, turn: number) => (x: number, z: number): number => {
  const px = (x - cx) / size, pz = (z - cz) / size, a = ((turn * PI) / 180), u = px * cos(a) + pz * sin(a), v = pz * cos(a) - px * sin(a),
    rad = hypot(u, v), g = atan2(v, u), t = (g + REACH) / (2 * REACH), [p, q] = edges(clamp(t));
  return max(abs(rad - (p + q) / 2) - (q - p) / 2, (abs(g) - REACH) * rad) * size;
};
const nearest = (...f: ((x: number, z: number) => number)[]) => (x: number, z: number): number => min(...f.map(g => g(x, z)));
const curveOf = (pts: [number, number][]) => (x: number, z: number): number => {
  let d = 9;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], ex = pts[i][0] - ax, ez = pts[i][1] - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez));
    d = min(d, hypot(x - ax - ex * t, z - az - ez * t));
  } return d;
};
/** A soft bend through three points, for channels. */
const bend = (a: [number, number], b: [number, number], c: [number, number]): [number, number][] => list(11, i => {
  const t = i / 10, q = 1 - t;
  return [q * q * a[0] + 2 * q * t * b[0] + t * t * c[0], q * q * a[1] + 2 * q * t * b[1] + t * t * c[1]];
});
const ringAt = (r0: number) => (x: number, z: number): number => abs(hypot(x, z) - r0);
void OPENING;

export const models: Model[] = [
  // here a whole wheel was cast at once: the hub in the middle, and one arm for every blade
  hall({
    seed: 1, wide: 0.021, run: nearest(arms(2.7, 0.2), ringAt(0.2)), seam: nearest(arms(2.7, 0.2, PI / 5), ringAt(0.44), ringAt(0.66)),
    lines: [round(0.168, 0, 360), ...list(BLADES, k => armOf(2.7, 0.2, k, 0.16, 0.25))], ash: 0.46,
  }),
  // here they cast one blade at a time
  hall({
    seed: 2, wide: 0.019,
    run: nearest(
      curveOf(bend([-0.86, -0.5], [-0.3, -0.34], [0.86, -0.42])), curveOf(bend([-0.2, -0.36], [-0.32, -0.1], [-0.4, 0.1])),
      curveOf(bend([0.24, -0.38], [0.36, -0.12], [0.4, 0.08])), curveOf(bend([0.02, -0.38], [0.0, -0.5], [-0.12, -0.68]))
    ),
    seam: nearest(ringAt(0.3), arms(1.4, 0.3, 0.4)), trough: nearest(mould(-0.84, 0.24, 0.98, -8), mould(0.84, 0.22, 0.98, 190)),
    lines: [round(0.262, 0, 360)], ash: 0.5,
  }),
  // and here the floor has broken
  hall({
    seed: 3, wide: 0.021,
    run: nearest(curveOf(bend([-0.86, 0.36], [-0.1, 0.56], [0.7, 0.2])), curveOf(bend([0.3, 0.42], [0.5, 0.56], [0.5, 0.86]))),
    seam: nearest(arms(-1.8, 0.24, 0.2), ringAt(0.24), ringAt(0.52)), lines: [round(0.205, 0, 360)], ash: 0.6,
    crack: [[-0.72, -0.12], [-0.52, -0.3], [-0.3, -0.38], [-0.06, -0.52], [0.2, -0.5], [0.42, -0.62], [0.52, -0.8]],
  }),
  ribs(
    1, [{ foot: [-0.17, 0, 0], face: 90, h: 0.52, bend: 96, lit: 0.5 }, { foot: [0.2, 0, 0.02], face: 268, h: 0.52, bend: 92, broken: 0.52 }]
  ),
  ribs(
    2, [{ foot: [-0.02, 0, -0.13], face: 84, h: 0.5, bend: 88 }, { foot: [0, 0, 0.11], face: 92, h: 0.46, bend: 94, lit: 0.5 }],
    (m, r, [a, b]) => { skin(m, a, b, 0.34, 0.62, r); skin(m, a, b, 0.72, 0.86, r); }
  ),
  ribs(3, [{ foot: [0, 0, 0], face: 20, h: 0.6, bend: 74 }]),
  blades(1, [[[-0.36, 0.03, 0], 12, -9, 8, 0.86, 0.5]]),
  blades(2, [[[-0.27, -0.02, 0.0], -8, -14, -4, 0.62, 0], [[-0.3, -0.04, -0.09], 4, -12, 2, 0.68, 0.4]]),
  blades(3, [[[-0.24, 0.012, -0.04], 20, 88, 10, 0.6, 0.45, 0, 0.62], [[-0.14, 0.02, 0.1], 74, 84, 40, 0.56, 0, 0.66, 1]]),
  crucible(), hammer(),
  flue(1, 0.62, 0.05, 150, 0.3), flue(2, 0.42, 0.058, -110, 0.9),
  conduit(
    1,
    [[[-0.16, -0.03], [0.15, 0.02], 0.13, 0.019, 0.5], [[-0.13, 0.05], [0.18, 0.06], 0.1, 0.024], [[-0.17, 0.02], [0.12, -0.07], 0.075, 0.014]]
  ),
  conduit(
    2,
    [
      [[-0.14, 0], [0.16, 0.05], 0.18, 0.026, 0, 0.62], [[-0.1, 0.06], [0.13, -0.02], 0.09, 0.017, 0.5],
      [[-0.15, -0.05], [0.1, -0.09], 0.06, 0.013],
    ]
  ),
  slag(1, [[0, 0.03, 0, 0.075, 0.9], [0.08, 0.018, 0.03, 0.045, 0.8], [-0.07, 0.014, 0.045, 0.04, 0.9], [0.015, 0.075, -0.015, 0.042, 0.9]]),
  slag(2, [[0, 0.022, 0, 0.055, 0.9], [-0.055, 0.01, -0.02, 0.034, 0.8], [0.045, 0.01, 0.036, 0.03, 0.9]]),
  scrap(1, 4, 0.09), scrap(2, 3, 0.06),
  crystals(1, 3, 0.17), crystals(2, 3, 0.12), crystals(3, 2, 0.21),
  bubbles(1, 9, 0.034), bubbles(2, 7, 0.024),
  whiskers(1, [[0, 0, 22, 0.09], [0.045, 0.02, 14, 0.055]]),
  whiskers(2, [[0, 0, 18, 0.06], [-0.035, 0.025, 12, 0.045], [0.03, 0.04, 12, 0.035]]),
];
