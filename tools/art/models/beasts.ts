// Everything that lives, or moves as if it did, and is not built like a person. Each has a skeleton of its own; how it moves is in
// src/view/beast.ts, under the name of its `kind`. Metres, standing on y = 0, facing +z, left is +x.
import {
  blend, cut, ellipsoid, fbm, field, inflate, limb, lumpy, move, noise, sphere, stretch, tinted, tube, union, type Mat, type Shape, type V3
} from '../sdf.ts';
import type { Person } from '../people/bake.ts';
import { BLADES, bladeAt, edges, REACH } from '../../../src/view/gate-shape.ts';
import {
  add, beast, clamp, crate, cross as cross3, disc, dye, ease, faceted, far, hull, join, moved, net, other, outward, PART, pebble, plank, put, seam, shade, sides, strip, sub, sweep, tint, touch, track, turned, unit,
  type Coat, type Joint, type Mesh, type Piece, type Rail, type Ring, type Spot, type Sweep,
} from '../people/beast.ts';

const { abs, cos, hypot, max, PI, sign, sin } = Math;
const RAD = PI / 180;
/** A point round the upright axis: 0 degrees is in front, 90 on the left side. `flat` squeezes the circle from front to back. */
const about = (deg: number, r: number, y: number, flat = 1): V3 => [sin(deg * RAD) * r, y, cos(deg * RAD) * r * flat];
const mirrored = (r: Rail): Rail => {
  const face = r.face === undefined ? undefined : typeof r.face[0] === 'number' ? other(r.face as V3) : (r.face as V3[]).map(other);
  return { ...r, path: r.path.map(other), face };
};
/** The same rail on the left (as it is) or on the right. */
const onSide = (s: 1 | -1, r: Rail): Rail => (s > 0 ? r : mirrored(r));
/**
 * A plate that stands round the upright axis like a stave of a barrel. `at` is where it is, in degrees; `r` and `y` say how far out and
 * how high it runs; `tilt` turns it a little, so that one edge lies over its neighbour.
 */
function stave(o: {
  at: (t: number) => number;
  r: number[];
  y: number[];
  flat?: number;
  tilt?: number
} & Omit<Rail, 'path' | 'face' | 'bow'>): Sweep {
  const { at, r, y, flat = 1, tilt = 0, ...rest } = o, n = r.length - 1;
  const face = r.map((_, i): V3 => { // straight out from the line that the plate follows
    const a = max(0, i - 1), b = Math.min(n, i + 1), dr = r[b] - r[a], dy = y[b] - y[a];
    return about(at(i / n) + tilt, abs(dy), -dr * sign(dy));
  });
  return sweep({ ...rest, path: r.map((v, i) => about(at(i / n), v, y[i], flat)), face, bow: r.map(v => 0.9 / max(0.12, v)) });
}

// ---- the Unsigned: gate alloy -----------------------------------------------------------------------------------------------------
const LIGHT = '#5fe0d2';
interface Alloy {
  color: string;
  /** How green it gets in corners. */ damp?: number;
  /** How much of it has been rubbed bare along the edges. */ worn: number;
  copper: string;
  green: string;
  /** Where a name has been burned away. */ burn?: [at: V3, size: number]
}
const DARK: Alloy = { color: '#3c4342', worn: 0.5, copper: '#8f6a55', green: '#28504a', burn: [[0.2, 2.05, 0.22], 0.12] };
const BARE: Alloy = { color: '#6b5447', worn: 1, copper: '#a4735a', green: '#2f5f55' };
/** Green in the corners, copper where work has rubbed it, black where the maker's name was. */
const aged = (a: Alloy) => (m: Mat, s: Spot): void => {
  const [x, y, z] = s.p, cloud = fbm(x * 3.1, y * 2.2, z * 3.1 + 4, 3);
  tint(m, a.green, (1 - s.open) * (a.damp ?? 0.85) + 0.3 * cloud);
  tint(m, a.copper, a.worn * clamp(ease(0.8, 1, abs(s.b * 2 - 1)) * (0.7 + cloud) + 0.45 * cloud));
  if (!a.burn) return;
  const [at, size] = a.burn, ragged = 0.4 * size * noise(x * 26, y * 26, z * 26);
  tint(m, '#16110f', 0.9 * ease(size, size * 0.45, far(s.p, at) + ragged));
};
interface Lit { u?: number | number[]; side?: number; from?: number; to?: number; r?: number; a: number; b: number; n?: number }
/** A blade of alloy with lines of light in it. `a` and `b` say where on the way from the feet to the head its light is. */
function blade(s: Sweep, on: string, o: { alloy: Alloy; lit?: Lit[]; n?: number; m?: number; vary?: number }): Piece[] {
  const lane = o.lit?.[0],
    more = lane && typeof lane.u === 'number' && lane.side !== -1 ? lane.u * 0.5 + 0.5 : 0; // where the shader cuts a groove
  const body: Piece = {
    mesh: s.mesh(o.n ?? 9, o.m ?? 6), shape: s, on, surface: 'bronze', color: o.alloy.color, vary: o.vary ?? 0.3, more, dress: aged(o.alloy)
  };
  return [
    body, ...(o.lit ?? []).map((l): Piece => ({ mesh: seam(s, { n: 10, ...l }), on, surface: 'plaster', color: LIGHT, part: PART.line }))
  ];
}
const cast = (mesh: Mesh, on: string, alloy: Alloy, o: Partial<Piece> = {}): Piece => ({
  mesh, on, surface: 'bronze', color: alloy.color, vary: 0.5, dress: aged(alloy), ...o
});
const shining = (mesh: Mesh, on: string, firm = false): Piece => ({ mesh, on, surface: 'plaster', color: LIGHT, part: PART.line, firm });
/** A ring of light round a line. `a` says when it wakes up, like the lines. */
const halo = (at: V3, up: V3, r: number, w: number, a: number, n = 24): Mesh => {
  const m = turned([[r + w, -w * 0.4], [r, w * 0.6], [r - w, -w * 0.4]], at, up, n), y = unit(up);
  m.own = m.pos.map(p => [a, (p[0] - at[0]) * y[0] + (p[1] - at[1]) * y[1] + (p[2] - at[2]) * y[2] > 0 ? 0.5 : 0]);
  return m;
};

/** Joints are discs of bare copper: here it turns, and has turned for longer than we have had a word for it. */
function joint(at: V3, r: number, on: string, thick = r * 0.75, n = 14): Piece {
  const p: [number, number][] = [
    [0.001, -thick], [r * 0.7, -thick], [r, -thick * 0.62], [r, thick * 0.62], [r * 0.7, thick], [0.001, thick]
  ];
  const solid = sweep({ path: [add(at, [-thick, 0, 0]), add(at, [thick, 0, 0])], wide: r, deep: r, ends: [0.2, 0.2] });
  return cast(turned(p, at, [1, 0, 0], n), on, BARE, { shape: solid });
}
/** A round limb through points. */
function rod(path: V3[], r: number[], on: string, alloy: Alloy, rows = 5, round = 10): Piece {
  const s = sweep({ path, wide: r, deep: r, ends: [0.6, 0.6] });
  return cast(s.mesh(rows, round), on, alloy, { shape: s, vary: 0.4 });
}
/** A foot like a small bell, longer in front. */
function bellFoot(at: V3, r: number, tall: number, on: string, alloy: Alloy, line: number): Piece[] {
  const wall: [number, number][] = [[0.29, 1], [0.42, 0.86], [0.5, 0.6], [0.64, 0.38], [0.85, 0.21], [0.99, 0.11], [1, 0]];
  const long = (p: V3): V3 => [p[0], p[1], at[2] + (p[2] - at[2]) * (p[2] > at[2] ? 1.55 : 1.1)];
  const under = sweep({
    path: [add(at, [0, 0.02, r * 0.15]), add(at, [0, tall * 0.8, 0])], wide: [r * 0.72, r * 0.27], deep: [r * 0.9, r * 0.27],
    ends: [0.1, 0.1]
  });
  return [
    cast(moved(turned(wall.map(([a, b]) => [a * r, b * tall]), at, [0, 1, 0], 18), long), on, { ...alloy, worn: 0.85 }, { shape: under }),
    shining(moved(halo(add(at, [0, tall * 0.43, 0]), [0, 1, 0], r * 0.61, line * 0.62, 0, 18), long), on, true),
  ];
}
/** A hammer is a bell with a solid mouth, that has been beaten round and bright. `r` is the radius of its face; lines of light run down its side. */
function bellHammer(at: V3, r: number, on: string, alloy: Alloy, line: number): Piece[] {
  const k = r / 0.258, way: V3 = [0, 0, 1], all: Piece[] = [], wall = ([
    [0.004, -0.3], [0.08, -0.29], [0.135, -0.22], [0.172, -0.1], [0.186, 0.06], [0.192, 0.18], [0.206, 0.28], [0.23, 0.355], [0.256, 0.395],
    [0.258, 0.43], [0.24, 0.452], [0.2, 0.478], [0.12, 0.503], [0.004, 0.512],
  ] as [number, number][]).map(([a, b]): [number, number] => [a * k, b * k]);
  const thick = [0.07, 0.16, 0.175, 0.225].map(v => v * k),
    mass = sweep({ path: [-0.27, 0, 0.2, 0.43].map(z => add(at, [0, 0, z * k])), wide: thick, deep: thick, ends: [0.5, 0.05] });
  all.push(cast(turned(wall, at, way, 24), on, { ...alloy, worn: 0.9 }, { shape: mass, vary: 0.7, dress: (m, q) => {
    aged({ ...alloy, burn: undefined })(m, q);
    const d = hypot(q.p[0] - at[0], q.p[1] - at[1]) / k, z = (q.p[2] - at[2]) / k;
    tint(m, '#b98463', 0.95 * ease(0.436, 0.456, z) * ease(0.262, 0.2, d) * (0.75 + 0.5 * noise(q.p[0] * 30, q.p[1] * 30, 3)));
  } }));
  for (let i = 0; i < 5; i++) {
    const a = (i * 72 + 90) * RAD, out: V3 = [cos(a), sin(a), 0];
    const rib = (t: number): { p: V3; out: V3; way: V3 } => {
      const z = (-0.16 + 0.5 * t) * k, n = wall.findIndex(q => q[1] > z), [p, q] = [wall[n - 1], wall[n]], h = (z - p[1]) / (q[1] - p[1]),
        d = p[0] + (q[0] - p[0]) * h;
      return { p: add(add(at, out, d), [0, 0, z]), out: unit([out[0] * (q[1] - p[1]), out[1] * (q[1] - p[1]), p[0] - q[0]]), way };
    };
    all.push(shining(strip(8, rib, t => line * (0.3 + 0.7 * sin(PI * t) ** 0.5), 0.006 * k ** 0.5, 0.86, 1), on));
  }
  all.push(shining(halo(add(at, [0, 0, 0.482 * k]), way, 0.198 * k, line * 1.1, 1, 24), on, true));
  return all;
}

/** The head: a small gate. Five blades, each laid over the tail of the next, round a film of light with a bead in it. */
function wheel(at: V3, o: {
  r: number;
  /** How much heavier than the great ones. */ fat: number;
  alloy: Alloy;
  on: string;
  gyro: string;
  bead: string;
  ball: number;
  line: number;
  patch?: (k: number, s: Sweep) => Piece[] | null
}): Piece[] {
  const { r, fat } = o, out: Piece[] = [], n = 11, k0 = r / 0.4;
  for (let k = 0; k < BLADES; k++) {
    const path: V3[] = [], wide: number[] = [], deep: number[] = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), a = bladeAt(k) + REACH * (1 - 2 * t), [inner, outer] = edges(t), half = ((outer - inner) / 2) * k0 * fat,
        q = inner * k0 + half;
      path.push([at[0] + cos(a) * q, at[1] + sin(a) * q, at[2] + (t - 0.5) * 0.075 * k0 * fat]);
      wide.push(half);
      deep.push((0.02 + 0.034 * sin(PI * t ** 0.9)) * k0 * fat * 0.8);
    }
    const s = sweep({ path, wide, deep, edge: 0.01 * k0 * fat, keel: 0.01 * k0 * fat });
    out.push(
      ...(
        o.patch?.(k, s) ?? blade(s, o.on, {
          alloy: o.alloy, n: 11, vary: 0.15 + k * 0.17,
          lit: [[0.05, 0.38], [0.62, 0.95]].map(([from, to]) => ({ u: 0.4, from, to, r: o.line, a: 0.9, b: 1, n: 6 }))
        })
      )
    );
    out.push({
      mesh: seam(s, { u: 0.12, from: 0.41, to: 0.59, r: o.line * 1.7, high: o.line * 0.9, n: 6 }), on: o.on, surface: 'plaster',
      color: '#a4f5e8', part: PART.lamp, glow: 0.55, vary: 0.8
    });
  }
  out.push({ mesh: disc(at, [0, 0, 1], r * 1.03, 0.001, 24), on: o.on, surface: 'plaster', color: LIGHT, part: PART.glass, firm: true });
  // inside it a second, plain ring that never stops turning, so that it has a face from every side
  const circle: V3[] = Array.from({ length: 17 }, (_, i) => {
    const a = (i / 16) * 2 * PI;
    return add(at, [cos(a) * r * 0.76, sin(a) * r * 0.76, 0]);
  }), outwards = circle.map(p => unit(sub(p, at)));
  const inner = sweep({ path: circle, face: outwards, wide: 0.016 * k0 * fat, deep: 0.0085 * k0 * fat, edge: 0.004 * k0 * fat, steps: 32 });
  out.push({ mesh: inner.mesh(20, 2, 1), on: o.gyro, surface: 'bronze', color: BARE.color, firm: true, dress: aged(BARE) });
  for (const side of [1, -1]) out.push(
    shining(seam(inner, { u: 0, side, from: 0, to: 1, r: o.line * 0.8, high: o.line * 0.35, a: 0.95, b: 0.95, n: 20 }), o.gyro, true)
  );
  const ball = sweep({ path: [add(at, [0, -0.001, 0]), add(at, [0, 0.001, 0])], wide: o.ball, deep: o.ball });
  out.push({ mesh: ball.mesh(1, 10), on: o.bead, surface: 'plaster', color: '#9cf3e6', part: PART.lamp, glow: 0.6, firm: true });
  return out;
}

/** A Custodian: three metres of alloy, waisted like an hourglass. A bell of heavy staves below, a cup of them above, and a hammer. */
function custodian(): Person {
  const alloy = DARK, head: V3 = [0, 2.75, 0.07], fist: V3 = [-0.76, 0.98, 0];
  const skirt = [0, 1, 2, 3, 4].map(k => 36 + k * 72);
  const bones: Joint[] = [
    { name: 'hips', at: [0, 1.42, 0] },
    ...skirt.map((a, k): Joint => ({ name: `skirt_${k + 1}`, up: 'hips', at: about(a, 0.13, 1.52) })),
    { name: 'waist', up: 'hips', at: [0, 1.6, 0] },
    { name: 'chest', up: 'waist', at: [0, 1.82, -0.01] },
    { name: 'ring', up: 'chest', at: [0, 2.44, -0.02] },
    { name: 'wheel', up: 'ring', at: head },
    { name: 'gyro', up: 'ring', at: head },
    { name: 'bead', up: 'ring', at: head },
    { name: 'arm_l', up: 'chest', at: [0.44, 2.2, -0.03] },
    { name: 'fore_l', up: 'arm_l', at: [0.58, 1.72, -0.08] },
    { name: 'hand_l', up: 'fore_l', at: [0.63, 1.25, 0.03] },
    ...[0, 1, 2].flatMap((k): Joint[] => {
      const x = 0.63 + [-0.035, 0.035, 0][k], z = 0.055 + [0.025, 0.02, -0.045][k];
      return [
        { name: `finger_${k + 1}`, up: 'hand_l', at: [x, 1.14, z] },
        { name: `tip_${k + 1}`, up: `finger_${k + 1}`, at: [x + [-0.016, 0.016, 0][k], 1.0, z + [0.03, 0.025, -0.03][k]] },
      ];
    }),
    { name: 'arm_r', up: 'chest', at: [-0.47, 2.2, -0.03] },
    { name: 'fore_r', up: 'arm_r', at: [-0.71, 1.7, -0.11] },
    { name: 'maul', up: 'fore_r', at: [-0.76, 1.12, 0] },
    { name: 'hand_r', up: 'maul', at: [-0.76, 0.98, 0.51] },
    ...sides((s, n): Joint[] => [
      { name: `thigh_${n}`, up: 'hips', at: [0.17 * s, 1.38, 0] },
      { name: `shin_${n}`, up: `thigh_${n}`, at: [0.21 * s, 0.82, 0.05] },
      { name: `foot_${n}`, up: `shin_${n}`, at: [0.235 * s, 0.2, -0.03] },
    ]).flat(),
  ];
  const all: Piece[] = [], line = 0.0105;

  // the bell: five staves that turn a little as they fall, each with one edge over the next
  for (const [k, a0] of skirt.entries()) {
    const s = stave({
      at: t => a0 + 14 * (t - 0.3), tilt: -8, flat: 0.94,
      r: [0.12, 0.27, 0.365, 0.415, 0.46, 0.57], y: [1.535, 1.475, 1.28, 1.04, 0.82, 0.62],
      wide: [0.05, 0.155, 0.21, 0.232, 0.252, 0.3], deep: [0.018, 0.034, 0.042, 0.042, 0.044, 0.05], edge: 0.012, keel: 0.01, blunt: [0, 0.12],
    });
    all.push(
      ...blade(s, `skirt_${k + 1}`, {
        alloy, n: 9, m: 6, vary: 0.2 + k * 0.15, lit: [{ u: 0.7, from: 0.06, to: 0.97, r: line, a: 0.3, b: 0.05, n: 12 }]
      })
    );
  }
  // the stem that everything hangs on, with a line of light up to the head
  const spine = ['hips', 'waist', 'chest', 'ring'], stem = sweep({
    path: [[0, 1.4, 0], [0, 1.6, 0], [0, 1.84, -0.03], [0, 2.12, -0.07], [0, 2.36, -0.05], [0, 2.5, 0.0]],
    wide: [0.13, 0.1, 0.13, 0.155, 0.08, 0.05], deep: [0.12, 0.095, 0.11, 0.125, 0.07, 0.045],
  });
  all.push({ ...cast(stem.mesh(13, 12), '', alloy), shape: stem, on: undefined, by: spine, soft: 0.04 });
  all.push({
    ...shining(seam(stem, { u: 0, from: 0.2, to: 0.98, r: 0.013, high: 0.005, a: 0.35, b: 0.9, n: 18 }), ''), on: undefined, by: spine,
    soft: 0.04
  });
  // the waist, where it can turn all the way round
  all.push(
    cast(turned([[0.1, 0], [0.17, 0.012], [0.186, 0.034], [0.17, 0.056], [0.11, 0.066]], [0, 1.545, 0], [0, 1, 0], 22), 'hips', BARE)
  );
  all.push(
    cast(turned([[0.1, 0], [0.14, 0.01], [0.15, 0.028], [0.135, 0.046], [0.09, 0.054]], [0, 1.624, 0], [0, 1, 0], 22), 'waist', alloy)
  );

  // the cup: staves that rise from the waist. A gap in front, and one at the back where two of them never quite met
  const cup = [[41, 2.33, 0.155], [101, 2.17, 0.17], [157, 2.5, 0.135]].entries();
  for (const [i, [a0, tall, w]] of cup) sides(side => {
    const s = stave({
      at: t => side * (a0 + 8 * (0.5 - t)), tilt: side * (i === 2 ? 0 : 7), flat: 0.8,
      r: [0.1, 0.205, 0.3, 0.345, i === 2 ? 0.31 : 0.36], y: [0, 0.14, 0.4, 0.7, 1].map(k => 1.665 + (tall - 1.665) * k),
      wide: [0.035, w * 0.78, w * 1.05, w, w * 0.86], deep: [0.016, 0.032, 0.04, 0.038, 0.034], edge: 0.011, keel: 0.01, blunt: [0, 0.1],
    });
    all.push(
      ...blade(s, 'chest', {
        alloy, n: 8, vary: 0.12 + i * 0.3 + (side > 0 ? 0.1 : 0), lit: [{ u: -0.7 * side, from: 0.08, to: 0.95, r: line, a: 0.4, b: 0.75 }]
      })
    );
  });

  // shoulders: a bow behind the neck, and a yoke over each. The one that carries the hammer is a wave about to break
  sides(side => {
    const bow = sweep(
      onSide(side, {
        path: [[0, 2.2, -0.13], [0.2, 2.29, -0.18], [side > 0 ? 0.44 : 0.47, 2.2, -0.03]], wide: [0.06, 0.055, 0.075],
        deep: [0.05, 0.05, 0.07]
      })
    );
    all.push(cast(bow.mesh(7, 9), 'chest', alloy, { shape: bow }));
  });
  const yoke = (side: 1 | -1, k: number, fat: number): Sweep => sweep(onSide(side, {
    path: [
      [0.05, 2.25, -0.21], [0.24 * k, 2.35 + 0.1 * k, -0.19], [0.5 * k, 2.33 + 0.14 * k, -0.03], [0.66 * k, 2.2, 0.07],
      [0.7 * k, 1.98 - 0.14 * k, 0.05]
    ],
    face: [[0, 0.4, -1], [0.2, 1, -0.5], [0.45, 1, 0.1], [1, 0.4, 0.2], [1, 0.05, 0.1]],
    wide: [
      0.05, 0.13 * fat, 0.2 * fat, 0.19 * fat, 0.12 * fat
    ], deep: [0.022, 0.042, 0.055, 0.046, 0.034], edge: 0.013, keel: 0.014, bow: [2, 2.4, 2.4, 2.4, 2], blunt: [0, 0.13],
  }));
  all.push(
    ...blade(yoke(-1, 1.18, 1.22), 'chest', {
      alloy, n: 12, vary: 0.62,
      lit: [{ u: 0.66, from: 0.06, to: 0.95, r: line * 1.1, a: 0.5, b: 0.85, n: 13 }, {
        u: -0.66, from: 0.2, to: 0.95, r: line * 0.8, a: 0.6, b: 0.85
      }]
    })
  );
  all.push(
    ...blade(yoke(1, 0.93, 0.85), 'chest', {
      alloy, n: 11, vary: 0.25, lit: [{ u: 0.66, from: 0.06, to: 0.95, r: line, a: 0.5, b: 0.85, n: 12 }]
    })
  );

  // the head, in its fork
  all.push(...wheel(head, { r: 0.155, fat: 1.9, alloy, on: 'wheel', gyro: 'gyro', bead: 'bead', ball: 0.036, line: 0.0085 }));
  const fork = sweep({
    path: [
      [0.2, 2.64, 0.03], [0.145, 2.52, 0.0], [0, 2.47, -0.02], [-0.145, 2.52, 0.0], [-0.2, 2.64, 0.03]
    ], face: [[1, -0.5, 0], [0.5, -1, 0], [0, -1, 0], [-0.5, -1, 0], [-1, -0.5, 0]],
    wide: [0.02, 0.042, 0.058, 0.042, 0.02], deep: [0.012, 0.022, 0.03, 0.022, 0.012], edge: 0.009,
  });
  all.push(...blade(fork, 'ring', { alloy, n: 8, m: 4 }));

  // the careful arm: slender, with three long fingers
  all.push(joint([0.44, 2.2, -0.03], 0.1, 'arm_l'), joint([0.58, 1.72, -0.08], 0.068, 'fore_l', undefined, 14));
  all.push(rod([[0.45, 2.17, -0.03], [0.53, 1.96, -0.065], [0.58, 1.72, -0.08]], [0.075, 0.066, 0.05], 'arm_l', alloy, 4));
  all.push(rod([[0.58, 1.7, -0.08], [0.61, 1.5, -0.04], [0.63, 1.27, 0.025]], [0.048, 0.06, 0.028], 'fore_l', alloy, 5, 9));
  const vane = sweep({
    path: [[0.635, 1.85, -0.15], [0.66, 1.68, -0.12], [0.69, 1.47, -0.035], [0.675, 1.29, 0.045]], face: [1, 0, -0.2],
    wide: [0.035, 0.075, 0.075, 0.045], deep: [0.012, 0.022, 0.024, 0.014], edge: 0.008, keel: 0.008, bow: 5, blunt: [0.05, 0.05],
  });
  all.push(...blade(vane, 'fore_l', { alloy, n: 6, lit: [{ u: 0.4, from: 0.06, to: 0.94, r: line * 0.85, a: 0.8, b: 0.98 }] }));
  const palm = sweep({
    path: [[0.63, 1.265, 0.022], [0.63, 1.2, 0.04], [0.63, 1.13, 0.05]], wide: [0.03, 0.05, 0.036], deep: [0.024, 0.036, 0.044],
    face: [1, 0, 0]
  });
  all.push(cast(palm.mesh(4, 8), 'hand_l', alloy, { shape: palm }));
  for (let k = 0; k < 3; k++) {
    const a = bones.find(b => b.name === `finger_${k + 1}`)!.at, b = bones.find(q => q.name === `tip_${k + 1}`)!.at,
      c = add(b, [[-0.004, 0.004, 0][k], -0.15, [-0.012, -0.012, 0.03][k]]);
    all.push(rod([a, add(a, sub(b, a), 0.5), b], [0.0185, 0.0175, 0.0145], `finger_${k + 1}`, alloy, 2, 6));
    all.push(rod([b, add(b, [0, -0.07, 0.006]), c], [0.0155, 0.0135, 0.005], `tip_${k + 1}`, alloy, 3, 6));
  }

  // the hammer arm, twice as heavy
  all.push(joint([-0.47, 2.2, -0.03], 0.135, 'arm_r'), joint([-0.71, 1.7, -0.11], 0.108, 'fore_r'));
  all.push(rod([[-0.48, 2.17, -0.03], [-0.63, 1.95, -0.09], [-0.71, 1.7, -0.11]], [0.11, 0.105, 0.078], 'arm_r', alloy, 4, 12));
  all.push(rod([[-0.71, 1.67, -0.11], [-0.755, 1.42, -0.06], [-0.76, 1.17, -0.005]], [0.076, 0.11, 0.096], 'fore_r', alloy, 5, 12));
  const guard = sweep({
    path: [
      [-0.79, 1.94, -0.2], [-0.84, 1.72, -0.17], [-0.885, 1.42, -0.07], [-0.875, 1.17, 0.0]
    ], face: [[-1, 0, -0.3], [-1, 0, -0.2], [-1, 0, 0], [-1, 0, 0.1]],
    wide: [0.06, 0.12, 0.135, 0.09], deep: [0.014, 0.032, 0.036, 0.02], edge: 0.011, keel: 0.012, bow: 4.5, blunt: [0.08, 0.08],
  });
  all.push(
    ...blade(guard, 'fore_r', {
      alloy, n: 8,
      lit: [{ u: 0.6, from: 0.06, to: 0.95, r: line, a: 0.8, b: 0.95 }, { u: -0.6, from: 0.06, to: 0.95, r: line * 0.8, a: 0.84, b: 0.95 }]
    })
  );

  // the hammer: a bell in front, and a crest that curls up behind
  all.push(...bellHammer(fist, 0.258, 'maul', alloy, line));
  all.push(
    cast(turned([[0.1, -0.03], [0.14, 0], [0.14, 0.05], [0.115, 0.085], [0.08, 0.09]], [-0.76, 1.11, 0], [0, 1, 0], 16), 'maul', BARE)
  );
  const crest = sweep({
    path: [[-0.76, 0.985, -0.08], [-0.76, 0.985, -0.32], [-0.76, 1.05, -0.56], [-0.76, 1.22, -0.72], [-0.76, 1.42, -0.74]], face: [1, 0, 0],
    wide: [0.1, 0.135, 0.125, 0.095, 0.05], deep: [0.07, 0.07, 0.05, 0.034, 0.018], edge: 0.013, keel: 0.014, blunt: [0, 0.08],
  });
  all.push(
    ...blade(crest, 'maul', {
      alloy, n: 10, lit: [1, -1].map(side => ({ u: 0.5, side, from: 0.3, to: 0.95, r: line, a: 0.9, b: 1, n: 12 }))
    })
  );

  // legs, and feet like small bells: they are set down, never slapped
  sides((s, n) => {
    const m = (p: V3): V3 => (s > 0 ? p : other(p));
    all.push(
      rod([[0.17, 1.4, 0], [0.2, 1.12, 0.035], [0.21, 0.84, 0.05]].map(p => m(p as V3)), [0.1, 0.095, 0.075], `thigh_${n}`, alloy, 3, 8)
    );
    all.push(joint(m([0.21, 0.82, 0.05]), 0.095, `shin_${n}`, undefined, 14));
    all.push(
      rod(
        [[0.21, 0.8, 0.05], [0.225, 0.52, 0.0], [0.235, 0.17, -0.03]].map(p => m(p as V3)), [0.07, 0.082, 0.055], `shin_${n}`, alloy, 5, 10
      )
    );
    const greave = sweep(onSide(s, {
      path: [
        [0.215, 0.99, 0.17], [0.225, 0.82, 0.18], [0.24, 0.56, 0.12], [0.245, 0.32, 0.05], [0.245, 0.21, 0.06]
      ], face: [[0.1, 0.35, 1], [0.1, 0.05, 1], [0.15, 0.2, 1], [0.15, 0.1, 1], [0.1, -0.3, 1]],
      wide: [0.06, 0.095, 0.11, 0.08, 0.06], deep: [0.014, 0.034, 0.042, 0.034, 0.02], edge: 0.011, keel: 0.01, bow: 6, blunt: [0.06, 0.05],
    }));
    all.push(...blade(greave, `shin_${n}`, { alloy, n: 7, lit: [{ u: 0.6 * s, from: 0.05, to: 0.95, r: line * 0.9, a: 0.22, b: 0.02 }] }));
    all.push(...bellFoot(m([0.235, 0, -0.03]), 0.2, 0.25, `foot_${n}`, alloy, line * 0.8));
  });

  return beast({
    name: 'foe_jack', kind: 'custodian', bones, pieces: all, face: 'ring', frame: 1.55, room: 0.9, grain: 1.6, aoReach: 0.16
  });
}

// ---- Vesper ---------------------------------------------------------------------------------------------------------------------------
const COPPER: Alloy = { color: '#7a5540', damp: 0.5, worn: 0.85, copper: '#c48a60', green: '#3c8070' };
const OURS = { orange: '#d9702c', shell: '#d6d8d1', dark: '#363d44', steel: '#8f999f', canvas: '#59604f' };

/** Vesper: a Custodian the size of a child. One round bell on short legs, polished by nine hundred years of evenings, and mended by us. */
function vesper(): Person {
  const alloy = COPPER, line = 0.0055, head: V3 = [0, 0.99, 0.035], all: Piece[] = [], five = [0, 1, 2, 3, 4];
  const bones: Joint[] = [
    { name: 'hips', at: [0, 0.41, 0] },
    { name: 'body', up: 'hips', at: [0, 0.45, 0] },
    ...five.map((k): Joint => ({ name: `skirt_${k + 1}`, up: 'body', at: about(k * 72, 0.21, 0.49) })),
    { name: 'ring', up: 'body', at: [0, 0.81, 0.0] },
    { name: 'wheel', up: 'ring', at: head },
    { name: 'gyro', up: 'ring', at: head },
    { name: 'bead', up: 'ring', at: head },
    { name: 'arm_l', up: 'body', at: [0.232, 0.69, 0] },
    { name: 'fore_l', up: 'arm_l', at: [0.302, 0.54, -0.02] },
    { name: 'hand_l', up: 'fore_l', at: [0.318, 0.39, 0.03] },
    { name: 'grip', up: 'hand_l', at: [0.318, 0.375, 0.035] },
    { name: 'hand_r', up: 'grip', at: [0.318, 0.3, 0.045] },
    ...[0, 1, 2].flatMap((k): Joint[] => {
      const x = 0.318 + [-0.017, 0.017, 0][k], z = 0.045 + [0.012, 0.01, -0.022][k];
      return [
        { name: `finger_${k + 1}`, up: 'hand_l', at: [x, 0.35, z] },
        { name: `tip_${k + 1}`, up: `finger_${k + 1}`, at: [x + [-0.007, 0.007, 0][k], 0.29, z + [0.013, 0.01, -0.013][k]] },
      ];
    }),
    { name: 'arm_r', up: 'body', at: [-0.238, 0.69, 0] },
    { name: 'fore_r', up: 'arm_r', at: [-0.316, 0.54, -0.025] },
    { name: 'maul', up: 'fore_r', at: [-0.335, 0.39, 0.02] },
    ...sides((s, n): Joint[] => [
      { name: `thigh_${n}`, up: 'hips', at: [0.095 * s, 0.4, 0] },
      { name: `shin_${n}`, up: `thigh_${n}`, at: [0.108 * s, 0.245, 0.03] },
      { name: `foot_${n}`, up: `shin_${n}`, at: [0.118 * s, 0.085, -0.005] },
    ]).flat(),
  ];

  // a round body of five staves, closed at the top, and a short skirt of five more below it
  const dome = five.map(k => stave({
    at: t => k * 72 + 36 + 16 * (t - 0.4), tilt: -5,
    r: [0.035, 0.135, 0.205, 0.236, 0.232], y: [0.812, 0.785, 0.71, 0.59, 0.465],
    wide: [0.02, 0.079, 0.121, 0.14, 0.138], deep: [0.012, 0.019, 0.022, 0.023, 0.021], edge: 0.007, keel: 0.005, blunt: [0, 0.03],
  }));
  dome.forEach(
    (s, k) => all.push(
      ...blade(s, 'body', { alloy, n: 8, vary: 0.2 + k * 0.15, lit: [{ u: 0.72, from: 0.1, to: 0.96, r: line, a: 0.75, b: 0.3 }] })
    )
  );
  for (const k of five) {
    const s = stave({
      at: t => k * 72 + 8 * (t - 0.5), tilt: -7,
      r: [0.205, 0.236, 0.265, 0.315], y: [0.495, 0.43, 0.36, 0.292],
      wide: [0.12, 0.15, 0.165, 0.185], deep: [0.014, 0.02, 0.023, 0.026], edge: 0.0075, keel: 0.005, blunt: [0, 0.07],
    });
    all.push(
      ...blade(s, `skirt_${k + 1}`, {
        alloy, n: 5, vary: 0.3 + k * 0.13, lit: [{ u: -0.7, from: 0.12, to: 0.94, r: line, a: 0.25, b: 0.08, n: 7 }]
      })
    );
  }
  const core = sweep({
    path: [[0, 0.36, 0], [0, 0.5, 0], [0, 0.72, 0], [0, 0.8, 0]], wide: [0.13, 0.17, 0.15, 0.05], deep: [0.13, 0.17, 0.15, 0.05]
  });
  all.push(cast(core.mesh(4, 12), 'body', DARK, { shape: core }));

  // the head. One of its five blades broke, some century, and we have cast it a new one
  const patch = (k: number, s: Sweep): Piece[] | null => (k !== 1 ? null : [
    { mesh: s.mesh(11, 6), shape: s, on: 'wheel', surface: 'plaster', color: OURS.shell, vary: 0.02, dress: (m, q) => {
      tint(m, OURS.orange, ease(0.74, 0.78, q.a) * ease(0.9, 0.86, q.a));
      tint(m, '#8d8a80', 0.7 * (1 - q.open) + 0.35 * ease(0.8, 1, abs(q.b * 2 - 1)));
    } },
    ...[0.3, 0.6].map(
      (t): Piece => ({
        mesh: turned([[0.0085, 0], [0.0085, 0.005], [0.005, 0.0075], [0.0005, 0.0075]], s.on(t, 0, 1, -0.001), s.out(t), 8), on: 'wheel',
        surface: 'hull', color: OURS.steel
      })
    ),
  ]);
  all.push(...wheel(head, { r: 0.112, fat: 2.1, alloy, on: 'wheel', gyro: 'gyro', bead: 'bead', ball: 0.03, line: 0.0058, patch }));
  const neck = sweep({
    path: [[0, 0.78, 0], [0, 0.825, -0.008], [0, 0.852, 0.005]], wide: [0.05, 0.032, 0.03], deep: [0.05, 0.032, 0.028]
  });
  const fork = sweep({
    path: [
      [0.132, 0.925, 0.01], [0.1, 0.865, 0.0], [0, 0.835, -0.005], [-0.1, 0.865, 0.0], [-0.132, 0.925, 0.01]
    ], face: [[1, -0.5, 0], [0.5, -1, 0], [0, -1, 0], [-0.5, -1, 0], [-1, -0.5, 0]],
    wide: [0.014, 0.024, 0.032, 0.024, 0.014], deep: [0.008, 0.013, 0.017, 0.013, 0.008], edge: 0.0055,
  });
  all.push(cast(neck.mesh(3, 9), 'ring', DARK, { shape: neck }), ...blade(fork, 'ring', { alloy, n: 8, m: 4 }));

  // two short arms: three fingers, and a hammer the size of a fist
  all.push(
    joint([0.236, 0.69, 0], 0.044, 'arm_l', undefined, 12), joint([0.302, 0.54, -0.02], 0.032, 'fore_l', undefined, 10),
    joint([-0.242, 0.69, 0], 0.05, 'arm_r', undefined, 14), joint([-0.316, 0.54, -0.025], 0.038, 'fore_r', undefined, 12)
  );
  all.push(
    rod([[0.244, 0.68, 0], [0.28, 0.615, -0.012], [0.302, 0.54, -0.02]], [0.032, 0.03, 0.023], 'arm_l', alloy, 3, 8),
    rod([[0.302, 0.53, -0.02], [0.314, 0.465, 0.0], [0.318, 0.395, 0.028]], [0.024, 0.031, 0.017], 'fore_l', alloy, 4, 8)
  );
  all.push(
    rod([[-0.25, 0.68, 0], [-0.292, 0.615, -0.012], [-0.316, 0.54, -0.025]], [0.037, 0.036, 0.028], 'arm_r', alloy, 3, 8),
    rod([[-0.316, 0.53, -0.025], [-0.332, 0.465, -0.005], [-0.335, 0.4, 0.018]], [0.029, 0.04, 0.032], 'fore_r', alloy, 4, 9)
  );
  const palm = sweep({
    path: [[0.318, 0.398, 0.026], [0.318, 0.37, 0.035], [0.318, 0.345, 0.04]], wide: [0.016, 0.027, 0.02], deep: [0.014, 0.021, 0.024],
    face: [1, 0, 0]
  });
  all.push(cast(palm.mesh(3, 7), 'hand_l', alloy, { shape: palm }));
  for (let k = 0; k < 3; k++) {
    const a = bones.find(b => b.name === `finger_${k + 1}`)!.at, b = bones.find(q => q.name === `tip_${k + 1}`)!.at,
      c = add(b, [[-0.002, 0.002, 0][k], -0.06, [-0.004, -0.004, 0.012][k]]);
    all.push(
      rod([a, add(a, sub(b, a), 0.5), b], [0.0115, 0.011, 0.0095], `finger_${k + 1}`, alloy, 2, 6),
      rod([b, add(b, [0, -0.028, 0.002]), c], [0.0098, 0.0088, 0.0045], `tip_${k + 1}`, alloy, 2, 6)
    );
  }
  const fist: V3 = [-0.335, 0.345, 0.02];
  all.push(...bellHammer(fist, 0.072, 'maul', alloy, 0.0045));
  all.push(cast(turned([[0.032, -0.012], [0.046, 0], [0.046, 0.016], [0.034, 0.03]], [-0.335, 0.385, 0.018], [0, 1, 0], 12), 'maul', BARE));
  const crest = sweep({
    path: [[-0.335, 0.346, -0.01], [-0.335, 0.348, -0.09], [-0.335, 0.375, -0.145], [-0.335, 0.425, -0.17]], face: [1, 0, 0],
    wide: [0.032, 0.042, 0.036, 0.018], deep: [0.022, 0.02, 0.015, 0.009], edge: 0.006, keel: 0.004, blunt: [0, 0.03]
  });
  all.push(...blade(crest, 'maul', { alloy, n: 6, m: 4 }));

  sides((s, n) => {
    const m = (p: V3): V3 => (s > 0 ? p : other(p));
    all.push(
      rod(
        [[0.095, 0.41, 0], [0.105, 0.33, 0.02], [0.108, 0.25, 0.03]].map(p => m(p as V3)), [0.05, 0.047, 0.036], `thigh_${n}`, alloy, 3, 8
      ),
      joint(m([0.108, 0.245, 0.03]), 0.043, `shin_${n}`, undefined, 12)
    );
    all.push(
      rod(
        [[0.108, 0.24, 0.03], [0.114, 0.16, 0.01], [0.118, 0.07, -0.005]].map(p => m(p as V3)), [0.034, 0.039, 0.027], `shin_${n}`, alloy,
        4, 8
      )
    );
    all.push(...bellFoot(m([0.118, 0, -0.005]), 0.088, 0.105, `foot_${n}`, alloy, 0.0048));
  });

  // ours: a cargo strap over one shoulder, as if it had always been there
  const shell: Shape = union(...dome), from: V3 = [-0.045, 0.625, 0], up = unit([0.36, 0.305, 0]);
  const lie = (deg: number, lift: number): V3 => {
    const way = add([up[0] * cos(deg * RAD), up[1] * cos(deg * RAD), 0], [0, 0, 1], sin(deg * RAD));
    return touch(shell, add(from, way, 0.6), [-way[0], -way[1], -way[2]], lift);
  };
  const ring = Array.from({ length: 33 }, (_, i) => lie((i / 32) * 360, 0.003)), across = unit([-up[1], up[0], 0]);
  const belt = (half: number, high: number): Mesh => net(32, 5, (i, j) => {
    const out = outward(shell, ring[i], 0.02), u = [-1, -1, -0.9, 0.9, 1, 1][j], h = [-0.6, 0.6, 1, 1, 0.6, -0.6][j];
    const side = unit(add(across, out, -(across[0] * out[0] + across[1] * out[1] + across[2] * out[2])));
    return add(add(ring[i], side, u * half), out, h * high + 0.004);
  }, (i, j) => [i / 32, [0, 0, 0.05, 0.95, 1, 1][j]], (_p, i, j) => add(
    outward(shell, ring[i], 0.02), across, [-9, -2, -0.2, 0.2, 2, 9][j]
  ));
  all.push({
    mesh: belt(0.026, 0.0045), on: 'body', surface: 'cloth', color: OURS.orange, vary: 0.02,
    dress: (m, q) => shade(m, 0.72 + 0.36 * q.open - 0.2 * ease(0.8, 1, abs(q.b * 2 - 1)))
  });
  const onBelt = (deg: number, lift: number): { at: V3; out: V3; along: V3 } => {
    const at = lie(deg, lift), out = outward(shell, lie(deg, 0.003), 0.02);
    return { at, out, along: unit(sub(lie(deg + 6, 0.003), lie(deg - 6, 0.003))) };
  };
  const buckle = onBelt(68, 0.011);
  all.push(
    { mesh: crate(buckle.at, [0.031, 0.022, 0.0045], buckle.out, buckle.along), on: 'body', surface: 'hull', color: OURS.steel },
    {
      mesh: crate(add(buckle.at, buckle.out, 0.004), [0.021, 0.0045, 0.004], buckle.out, buckle.along), on: 'body', surface: 'hull',
      color: OURS.dark
    }
  );
  const light = onBelt(34, 0.018);
  all.push(
    { mesh: crate(light.at, [0.02, 0.03, 0.012], light.out, light.along), on: 'body', surface: 'plaster', color: OURS.shell },
    {
      mesh: crate(add(light.at, light.out, 0.009), [0.013, 0.013, 0.005], light.out, light.along), on: 'body', surface: 'plaster',
      color: '#ffe2b0', part: PART.lamp, glow: 0.7
    }
  );
  const bag = onBelt(152, 0.03);
  all.push(
    { mesh: crate(bag.at, [0.05, 0.047, 0.024], bag.out, [0, 1, 0]), on: 'body', surface: 'cloth', color: OURS.canvas },
    {
      mesh: crate(add(add(bag.at, bag.out, 0.003), [0, 0.021, 0]), [0.053, 0.029, 0.0245], bag.out, [0, 1, 0]), on: 'body',
      surface: 'cloth', color: '#6c7360'
    },
    {
      mesh: crate(add(add(bag.at, bag.out, 0.028), [0, 0.0, 0]), [0.009, 0.011, 0.004], bag.out, [0, 1, 0]), on: 'body', surface: 'plaster',
      color: OURS.orange
    }
  );

  return beast({ name: 'crew_peg', kind: 'vesper', bones, pieces: all, face: 'ring', frame: 0.62, room: 0.45, grain: 3, aoReach: 0.08 });
}

// ---- a door sentry ----------------------------------------------------------------------------------------------------------------------
const ENAMEL = '#86a795', STEEL = '#5a636a', IRON = '#33393e';
/** What is painted gets `more: 1`: the shader chips it, down to the rusty steel. 0.8 is for blades, which have edges on all four sides. */
const painted = (mesh: Mesh, on: string, color = ENAMEL, o: Partial<Piece> = {}): Piece => ({
  mesh, on, surface: 'plaster', color, more: 1, vary: 0.4, dress: soot, ...o
});
const bare = (mesh: Mesh, on: string, color = STEEL, o: Partial<Piece> = {}): Piece => ({
  mesh, on, surface: 'hull', color, vary: 0.6, dress: soot, ...o
});
/** Grease and dirt where nobody could reach with a cloth. */
const soot = (m: Mat, s: Spot): void => { tint(m, '#1d1b19', 0.75 * (1 - s.open)); };
/** Something round, along a line: `profile` is [radius, distance along it]. */
const spindle = (profile: [number, number][], at: V3, along: V3, n = 16): Mesh => turned(profile, at, along, n);

/** A door sentry: an old gun mount from the inside of a warship. The crew is long dead; nobody has told it. */
function sentry(): Person {
  const legs = [58, -58, 180], all: Piece[] = [], eye: V3 = [0, 1.34, 0.08], gunAt: V3 = [0, 1.02, 0.02];
  const stones = [0, 1, 2, 3, 4, 5].map((k): V3 => about(k * 61 + 20, 0.62 + 0.13 * sin(k * 2.1), 0.32 + 0.17 * ((k * 2) % 5)));
  const bones: Joint[] = [
    { name: 'base', at: [0, 0, 0] },
    { name: 'hips', up: 'base', at: [0, 0.6, 0] },
    { name: 'bob', up: 'hips', at: [0, 0.5, 0] },
    { name: 'turn', up: 'hips', at: [0, 0.7, 0] },
    { name: 'gun', up: 'turn', at: gunAt },
    { name: 'barrel_1', up: 'gun', at: [0.085, 1.02, 0.2] },
    { name: 'barrel_2', up: 'gun', at: [-0.085, 1.02, 0.2] },
    { name: 'hand_r', up: 'gun', at: [0, 1.02, 0.86] },
    { name: 'eye', up: 'turn', at: [0, 1.34, 0.0] },
    { name: 'lid_up', up: 'eye', at: [0, 1.34, 0.045] },
    { name: 'lid_low', up: 'eye', at: [0, 1.34, 0.045] },
    { name: 'beam', up: 'eye', at: [0.47, 1.345, 0.075] },
    { name: 'spot', up: 'beam', at: [0.47, 1.345, 1.075] },
    ...legs.flatMap((a, k): Joint[] => [
      { name: `thigh_${k + 1}`, up: 'hips', at: about(a, 0.2, 0.585) },
      { name: `shin_${k + 1}`, up: `thigh_${k + 1}`, at: about(a, 0.475, 0.63) },
      { name: `foot_${k + 1}`, up: `shin_${k + 1}`, at: about(a, 0.62, 0.085) },
    ]),
    ...stones.map((at, k): Joint => ({ name: `stone_${k + 1}`, up: 'base', at })),
  ];

  // the hub, and the plumb line that knows which way down is
  const hub = sweep({ path: [[0, 0.5, 0], [0, 0.7, 0]], wide: 0.2, deep: 0.2, ends: [0.2, 0.1] });
  all.push(
    painted(spindle([[0.12, 0.47], [0.19, 0.485], [0.215, 0.51], [0.215, 0.555]], [0, 0, 0], [0, 1, 0], 20), 'hips', ENAMEL, { shape: hub })
  );
  all.push(
    bare(spindle([[0.2, 0.555], [0.2, 0.6]], [0, 0, 0], [0, 1, 0], 20), 'hips'),
    painted(spindle([[0.2, 0.6], [0.225, 0.605], [0.225, 0.655], [0.19, 0.675], [0.001, 0.675]], [0, 0, 0], [0, 1, 0], 20), 'hips')
  );
  for (let k = 0; k < 8; k++) all.push(
    bare(crate(about(k * 45 + 20, 0.203, 0.578), [0.018, 0.013, 0.01], about(k * 45 + 20, 1, 0)), 'hips', '#7a848a')
  );
  all.push(
    bare(
      spindle([[0.1, 0.475], [0.1, 0.43], [0.07, 0.425], [0.07, 0.4]].reverse() as [number, number][], [0, 0, 0], [0, 1, 0], 14), 'hips',
      IRON
    )
  );
  all.push(
    bare(
      spindle([[0.004, 0.185], [0.05, 0.27], [0.074, 0.32], [0.074, 0.345], [0.03, 0.365], [0.014, 0.42]], [0, 0, 0], [0, 1, 0], 14), 'bob',
      '#6b5a3f'
    )
  );
  all.push({
    mesh: halo([0, 0.333, 0], [0, 1, 0], 0.078, 0.007, 0.2, 18), on: 'bob', surface: 'plaster', color: LIGHT, part: PART.line, firm: true
  });

  // three outriggers with clamps
  legs.forEach((a, k) => {
    const n = k + 1, side = about(a + 90, 1, 0), at = (r: number, y: number, s = 0): V3 => add(about(a, r, y), side, s);
    const bar = (from: V3, to: V3, w: number, h: number, on: string, color: string): void => {
      const way = unit(sub(to, from)), long = far(from, to) / 2, mid = add(from, sub(to, from), 0.5), up = unit(cross3(side, way));
      all.push(painted(plank([[-long, -h], [long, -h * 0.72], [long, h * 0.72], [-long, h]], w, mid, side, up, 0.008), on, color, {
        shape: sweep({ path: [from, to], wide: [w, w], deep: [h, h * 0.7], face: up }),
      }));
    };
    for (const s of [0.042, -0.042]) bar(at(0.16, 0.585, s), at(0.5, 0.635, s), 0.013, 0.056, `thigh_${n}`, ENAMEL);
    bar(at(0.46, 0.665), at(0.625, 0.1), 0.026, 0.052, `shin_${n}`, ENAMEL);
    all.push(
      bare(spindle([[0.001, -0.075], [0.034, -0.075], [0.034, 0.075], [0.001, 0.075]], at(0.475, 0.63), side, 12), `shin_${n}`, '#7a848a'),
      bare(spindle([[0.001, -0.07], [0.04, -0.07], [0.04, 0.07], [0.001, 0.07]], at(0.2, 0.585), side, 12), `thigh_${n}`, IRON)
    );
    // the piston that lifts it
    const low = at(0.27, 0.53), high = at(0.55, 0.36), axis = unit(sub(high, low)), long = far(low, high);
    all.push(
      bare(spindle([[0.001, 0], [0.026, 0], [0.026, long * 0.55], [0.018, long * 0.56]], low, axis, 10), `thigh_${n}`, IRON),
      {
        ...bare(spindle([[0.0135, 0], [0.0135, long * 0.62], [0.001, long * 0.62]], add(low, axis, long * 0.4), axis, 8), '', '#a9b3b8'),
        on: undefined, by: [`thigh_${n}`, `shin_${n}`], soft: 0.1
      }
    );
    // a round clamp: it could hold on to a ceiling
    const foot = at(0.62, 0),
      under = sweep({ path: [add(foot, [0, 0.01, 0]), add(foot, [0, 0.09, 0])], wide: [0.1, 0.04], deep: [0.1, 0.04], ends: [0.1, 0.4] });
    all.push(bare(spindle([[0.118, 0], [0.118, 0.022], [0.1, 0.034]], foot, [0, 1, 0], 16), `foot_${n}`, IRON, { shape: under }));
    const cap = spindle([[0.1, 0.034], [0.085, 0.05], [0.05, 0.062], [0.042, 0.105], [0.001, 0.112]], foot, [0, 1, 0], 16);
    cap.own = cap.own.map(([, b]) => [0.5, b]); // no edges for the shader to chip: it would leave nothing of the stripes
    all.push(painted(cap, `foot_${n}`, '#c9bf9d', { vary: 0.03 })); // the shader paints a warning on what has this number
    for (const d of [-55, 0, 55]) all.push(
      bare(
        plank(
          [[-0.017, -0.02], [0.017, -0.02], [0.012, 0.03], [-0.012, 0.03]], 0.012, add(add(foot, about(a + d, 0.125, 0)), [0, 0.022, 0]),
          about(a + d, 1, 0.35), [0, 1, 0], 0.004
        ),
        `foot_${n}`, STEEL
      )
    );
  });

  // the turntable with its teeth, and two cheeks that carry the gun
  all.push(bare(spindle([[0.13, 0.672], [0.21, 0.672], [0.21, 0.7], [0.001, 0.7]], [0, 0, 0], [0, 1, 0], 22), 'turn', IRON));
  for (let k = 0; k < 20; k++) all.push(
    bare(crate(about(k * 18, 0.215, 0.686), [0.013, 0.012, 0.012], about(k * 18, 1, 0)), 'turn', '#6c757b')
  );
  all.push(
    painted(spindle([[0.175, 0.7], [0.175, 0.735], [0.15, 0.752], [0.001, 0.752]], [0, 0, 0], [0, 1, 0], 18), 'turn', ENAMEL, {
      shape: sweep({ path: [[0, 0.7, 0], [0, 0.74, 0]], wide: 0.16, deep: 0.16, ends: [0.1, 0.1] })
    })
  );
  for (const s of [1, -1]) {
    all.push(painted(plank(
      [[-0.15, -0.16], [0.13, -0.16], [0.115, 0.02], [0.05, 0.115], [-0.05, 0.115], [-0.13, 0.01]], 0.019, [0.168 * s, 0.9, 0.0], [s, 0, 0],
      [0, 1, 0], 0.009
    ), 'turn', ENAMEL, {
      shape: sweep({ path: [[0.168 * s, 0.75, 0], [0.168 * s, 1.0, 0]], wide: [0.13, 0.07], deep: 0.018, face: [1, 0, 0], edge: 0.017 }),
    }));
    all.push(
      bare(spindle([[0.056, 0], [0.056, 0.022], [0.04, 0.034], [0.001, 0.034]], [0.182 * s, 0.965, 0.0], [s, 0, 0], 14), 'turn', '#7a848a')
    );
  }

  // the gun: a breech between the cheeks, two barrels that slide, a drum, and the shield
  const breech = sweep({ path: [[0, 1.02, -0.36], [0, 1.02, 0.22]], wide: 0.14, deep: 0.095, face: [0, 1, 0], ends: [0.1, 0.1] });
  all.push(
    painted(
      plank(
        [[-0.29, -0.085], [0.26, -0.085], [0.29, -0.05], [0.29, 0.06], [0.2, 0.098], [-0.2, 0.098], [-0.29, 0.045]], 0.142,
        [0, 1.02, -0.06], [1, 0, 0], [0, 1, 0], 0.012
      ),
      'gun', ENAMEL, { shape: breech }
    )
  );
  all.push(
    bare(
      plank([[-0.11, -0.04], [0.11, -0.04], [0.09, 0.04], [-0.09, 0.04]], 0.03, [0, 1.128, -0.12], [0, 0, 1], [0, 1, 0], 0.008), 'gun', IRON
    ),
    bare(crate([0, 1.015, -0.365], [0.075, 0.05, 0.02]), 'gun', IRON)
  );
  for (const [k, x] of [0.085, -0.085].entries()) {
    const sleeve: [number, number][] = [[0.05, 0.1], [0.05, 0.3], [0.042, 0.315], [0.042, 0.33]], barrel: [number, number][] = [
      [0.03, 0.16], [0.03, 0.42], [0.037, 0.43], [0.037, 0.445], [0.03, 0.455], [0.03, 0.475], [0.037, 0.485], [0.037, 0.5], [0.03, 0.51], [0.028, 0.7],
      [0.043, 0.715], [0.046, 0.8], [0.04, 0.812], [0.022, 0.812], [0.02, 0.74], [0.001, 0.74],
    ];
    all.push(
      painted(spindle(sleeve, [x, 1.02, 0], [0, 0, 1], 14), 'gun', ENAMEL),
      bare(spindle(barrel, [x, 1.02, 0], [0, 0, 1], 12), `barrel_${k + 1}`, '#474f55', {
        shape: sweep({ path: [[x, 1.02, 0.2], [x, 1.02, 0.8]], wide: 0.03, deep: 0.03 })
      })
    );
  }
  all.push(
    bare(
      spindle(
        [[0.05, 0], [0.118, 0.004], [0.128, 0.018], [0.128, 0.075], [0.118, 0.09], [0.04, 0.092], [0.034, 0.104], [0.001, 0.104]],
        [-0.19, 1.02, -0.17], [-1, 0, 0], 18
      ),
      'gun', '#5d5a4c', { shape: sweep({ path: [[-0.2, 1.02, -0.17], [-0.27, 1.02, -0.17]], wide: 0.115, deep: 0.115, ends: [0.1, 0.1] }) }
    )
  );
  for (const s of [1, -1]) { // two wings of armour, with a gap between them for the barrels
    const wing = sweep({
      path: [
        [0.175 * s, 0.77, 0.2], [0.21 * s, 0.93, 0.245], [0.225 * s, 1.08, 0.24], [0.2 * s, 1.215, 0.18]
      ], face: [[0.45 * s, -0.35, 1], [0.5 * s, 0, 1], [0.5 * s, 0.15, 1], [0.45 * s, 0.5, 1]],
      wide: [0.075, 0.118, 0.122, 0.07], deep: 0.013, edge: 0.012, bow: 1.6, blunt: [0.04, 0.05],
    });
    all.push(painted(wing.mesh(6, 4), 'gun', ENAMEL, { shape: wing, more: 0.8, vary: 0.4 + 0.2 * s }));
    all.push(bare(spindle([[0.012, -0.05], [0.012, 0.09]], [0.15 * s, 0.98, 0.19], [0.5 * s, 0, 1], 8), 'gun', IRON));
  }

  // the eye, between two lids, on a bar that measures how far away you are
  all.push(bare(spindle([[0.06, 0], [0.045, 0.06], [0.045, 0.16], [0.001, 0.16]], [0, 1.13, -0.06], [0, 1, 0.35], 12), 'turn', IRON));
  const bar = sweep({ path: [[-0.5, 1.345, -0.02], [0.5, 1.345, -0.02]], wide: 0.045, deep: 0.045, ends: [0.1, 0.1] });
  all.push(
    painted(
      spindle([[0.03, -0.5], [0.046, -0.5], [0.046, -0.2], [0.04, -0.19]], [0, 1.345, -0.02], [1, 0, 0], 14), 'eye', ENAMEL, { shape: bar }
    ),
    painted(spindle([[0.04, 0.19], [0.046, 0.2], [0.046, 0.5], [0.03, 0.5]], [0, 1.345, -0.02], [1, 0, 0], 14), 'eye'),
    bare(spindle([[0.04, -0.2], [0.04, 0.2]], [0, 1.345, -0.02], [1, 0, 0], 12), 'eye', IRON)
  );
  for (const s of [1, -1]) {
    all.push(
      bare(
        spindle([[0.05, 0], [0.056, 0.006], [0.056, 0.05], [0.05, 0.056], [0.001, 0.056]], [0.47 * s, 1.345, -0.02], [s, 0, 0], 14), 'eye',
        IRON
      ),
      bare(
        spindle([[0.036, 0], [0.036, 0.055], [0.027, 0.06], [0.025, 0.05], [0.001, 0.05]], [0.47 * s, 1.345, 0.015], [0, 0, 1], 12), 'eye',
        '#474f55'
      )
    );
  }
  const drum = sweep({ path: [[0, 1.34, -0.1], [0, 1.34, 0.07]], wide: 0.105, deep: 0.105, ends: [0.3, 0.05] });
  all.push(
    painted(
      spindle([[0.001, -0.13], [0.06, -0.125], [0.1, -0.09], [0.112, -0.04], [0.112, 0.06]], [0, 1.34, 0], [0, 0, 1], 22), 'eye', ENAMEL,
      { shape: drum }
    ),
    bare(
      spindle([[0.116, 0.02], [0.12, 0.03], [0.12, 0.075], [0.106, 0.085], [0.094, 0.08], [0.094, 0.05]], [0, 1.34, 0], [0, 0, 1], 22),
      'eye', '#474f55'
    )
  );
  all.push({ mesh: disc(eye, [0, 0, 1], 0.096, 0.001, 22), on: 'eye', surface: 'glassy', color: '#0d1412', part: PART.vein, firm: true });
  for (const s of [1, -1]) { // a lid is a quarter of a ball that turns about the bar
    const lid = net(5, 14, (i, j) => {
      const a = (8 + i * (s > 0 ? 16 : 10)) * RAD, b = (j / 14) * PI, r = 0.13;
      return [cos(b) * r * cos(a) * 0.98, 1.34 + s * r * sin(a), 0.045 + sin(b) * r * cos(a) * 0.72 - 0.01];
    }, (i, j) => [i / 5, j / 14], p => [p[0], p[1] - 1.34, p[2] - 0.045]);
    const back: Mesh = {
      ...lid, pos: lid.pos.map(p => [p[0] * 0.95, 1.34 + (p[1] - 1.34) * 0.95, 0.045 + (p[2] - 0.045) * 0.95] as V3),
      nor: lid.nor.map(n => [-n[0], -n[1], -n[2]] as V3)
    };
    all.push(painted(lid, s > 0 ? 'lid_up' : 'lid_low', ENAMEL), bare(back, s > 0 ? 'lid_up' : 'lid_low', IRON));
  }
  // one small light for every heart in the room
  for (let k = 0; k < 6; k++) {
    const x = (k < 3 ? -1 : 1) * (0.245 + (k % 3) * 0.07);
    all.push({
      mesh: spindle([[0.013, 0], [0.011, 0.008], [0.004, 0.012], [0.0005, 0.0125]], [x, 1.352, 0.0245], [0, 0.12, 1], 8), on: 'eye',
      surface: 'plaster', color: '#a8ffc4', part: PART.spark, vary: 0.12 + k * 0.15
    });
  }
  // the thin red line, a metre long here and as long as it has to be there
  const ray = sweep({ path: [[0.47, 1.345, 0.075], [0.47, 1.345, 1.075]], wide: 0.0036, deep: 0.0036, ends: [0, 0] });
  all.push({ mesh: ray.mesh(1, 5), on: 'beam', surface: 'plaster', color: '#ff4030', part: PART.beam }, {
    mesh: disc([0.47, 1.345, 1.07], [0, 0, -1], 0.02, 0.001, 12), on: 'spot', surface: 'plaster', color: '#ff4030', part: PART.beam,
    vary: 0.9
  });
  // cables, and what floats
  const loom = (x: number, z: number, r: number): Piece => {
    const s = sweep({
      path: [[x * 0.6, 0.73, z], [x * 1.25, 0.8, z - 0.09], [x * 1.3, 0.93, z - 0.13], [x * 0.7, 1.0, z - 0.06]], wide: r, deep: r
    });
    return { ...bare(s.mesh(10, 6), '', '#23272b', { shape: s }), surface: 'leather', on: undefined, by: ['turn', 'gun'], soft: 0.12 };
  };
  all.push(loom(0.13, -0.17, 0.017), loom(0.09, -0.2, 0.013), loom(-0.1, -0.19, 0.015));
  stones.forEach(
    (at, k) => all.push({
      mesh: pebble(at, [0.05, 0.03, 0.042, 0.028, 0.058, 0.036][k], k + 3), on: `stone_${k + 1}`, surface: 'rock',
      color: ['#6d665d', '#7d5a45', '#5f6467'][k % 3]
    })
  );

  return beast({
    name: 'foe_warden', kind: 'sentry', bones, pieces: all, face: 'eye', frame: 0.95, room: 0.75, grain: 2.4, light: '#7dffa6',
    aoReach: 0.12
  });
}

// ---- a power leech ----------------------------------------------------------------------------------------------------------------------
/** A power leech: as long as you are, as wide as a stretcher, soft, pale and blind. A small blue light travels through it to somewhere. */
function leech(): Person {
  const n = 9, long = 1.6, mid = 0.062, at = (k: number): number => -long / 2 + (k * long) / (n - 1), all: Piece[] = [];
  const wide = [0.075, 0.17, 0.235, 0.265, 0.265, 0.24, 0.19, 0.14, 0.115],
    deep = [0.045, 0.062, 0.082, 0.094, 0.095, 0.088, 0.078, 0.07, 0.068];
  const half = track(wide), bones: Joint[] = [
    { name: 'base', at: [0, 0, 0] },
    ...wide.map((_, k): Joint => ({ name: `spine_${k}`, up: 'base', at: [0, mid, at(k)] })),
    ...wide.flatMap(
      (w, k) => sides((s, side): Joint => ({ name: `rim_${side}_${k}`, up: `spine_${k}`, at: [s * w * 0.94, mid - 0.012, at(k)] }))
    ),
    { name: 'mouth', up: `spine_${n - 1}`, at: [0, mid, long / 2 - 0.03] },
    { name: 'hand_r', up: `spine_${n - 1}`, at: [0, mid, long / 2 + 0.09] },
  ];
  /** Between two bones of the spine, by how far along it is. `rim`: how much of it belongs to the edge that ripples. */
  const share = (rim: (p: V3) => number) => (p: V3): Record<string, number> => {
    const f = clamp((p[2] + long / 2) / long) * (n - 1), i = Math.min(n - 2, Math.floor(f)), k = f - i, r = clamp(rim(p)),
      side = p[0] > 0 ? 'l' : 'r';
    return {
      [`spine_${i}`]: (1 - k) * (1 - r), [`spine_${i + 1}`]: k * (1 - r), [`rim_${side}_${i}`]: (1 - k) * r, [`rim_${side}_${i + 1}`]: k * r
    };
  };
  const flesh = (mesh: Mesh, color: string, o: Partial<Piece> = {}): Piece => ({
    mesh, surface: 'skin', color, part: PART.skin, vary: 0.3, share: share(() => 0), ...o
  });
  const pale = '#d3c4c6', rose = '#a4596a';

  const body = sweep({ path: wide.map((_, k): V3 => [0, mid + 0.006, at(k)]), wide, deep, face: [0, 1, 0], ends: [0.5, 0.2] });
  all.push(flesh(body.mesh(30, 16), pale, { shape: body, dress: (m, s) => {
    tint(m, '#e7dcd2', 0.8 * ease(0.2, -0.5, s.n[1])); // the belly has never seen any light either
    shade(m, 0.72 + 0.28 * s.open);
  } }));

  // the mantle: a thin edge all the way round, in folds. Two sides of the same sheet
  sides(s => {
    const out = (v: number, t: number): number => v * (0.105 * sin(PI * clamp(t * 0.94 + 0.03)) ** 0.5 + 0.012);
    const place = (i: number, j: number): V3 => {
      const t = i / 44, v = j / 4, w = half(t), fold = sin(t * 40 + (s > 0 ? 0 : 1.7)) * 0.62 + sin(t * 23 + 1) * 0.38;
      return [
        s * (w * 0.93 + out(v, t) * (1 - 0.12 * v * abs(fold))), mid - 0.014 - 0.034 * v * v + 0.036 * fold * v ** 1.4, -long / 2 + long * t
      ];
    };
    for (const face of [1, -1]) {
      const sheet = net(44, 4, (i, j) => add(place(i, j), [0, 0.0022 * face, 0]), (i, j) => [i / 44, j / 4], () => [0, face, 0]);
      all.push(flesh(sheet, pale, { more: 1, share: share(
        p => (abs(p[0]) - half((p[2] + long / 2) / long) * 0.93) / 0.075
      ), dress: (m, q) => {
        tint(m, '#8f86b8', ease(0.25, 0.8, q.b));
        tint(m, '#474fa6', ease(0.86, 1, q.b));
        shade(m, face > 0 ? 1 : 0.8);
      } }));
    }
  });

  // the mouth: a soft funnel with a ring of contacts in it, and feelers for finding a current in the dark
  const lip: [number, number][] = [
    [0.09, -0.06], [0.112, -0.02], [0.128, 0.03], [0.132, 0.055], [0.122, 0.07], [0.1, 0.066], [0.072, 0.03], [0.042, -0.03], [0.001, -0.05]
  ];
  const front: V3 = [0, mid, long / 2], squeeze = (p: V3): V3 => [p[0], mid + (p[1] - mid) * 0.78, p[2]];
  all.push(flesh(moved(turned(lip, front, [0, 0, 1], 20), squeeze), pale, { on: 'mouth', share: undefined, dress: (m, s) => {
    const r = hypot(s.p[0], (s.p[1] - mid) / 0.78), deepIn = s.p[2] < long / 2 + 0.064 && s.n[2] > 0.1 ? ease(0.125, 0.06, r) : 0;
    tint(m, rose, 0.9 * deepIn);
    tint(m, '#3a1c2a', ease(0.05, 0.01, r) * (s.n[2] > 0 ? 1 : 0));
  } }));
  for (let k = 0; k < 9; k++) {
    const a = ((k + 0.5) / 9) * 2 * PI, dir: V3 = [cos(a), sin(a) * 0.78, 0], root = add([0, mid, long / 2 + 0.056], dir, 0.105),
      tip = add([0, mid, long / 2 + 0.034], dir, 0.05);
    const tooth = sweep({
      path: [root, add(add(root, sub(tip, root), 0.5), [0, 0, 0.012]), tip], wide: [0.011, 0.014, 0.004], deep: [0.004, 0.006, 0.003],
      face: [0, 0, 1], edge: 0.002
    });
    all.push({ mesh: tooth.mesh(3, 2, 1), on: 'mouth', surface: 'hull', color: '#6b6f86', vary: 0.7 });
  }
  for (let k = 0; k < 10; k++) {
    const a = ((k + (k % 2) * 0.3) / 10) * 2 * PI, dir: V3 = [cos(a), sin(a) * 0.78, 0], l = 0.13 + 0.05 * sin(k * 2.3),
      root = add([0, mid, long / 2 + 0.045], dir, 0.122);
    const feeler = sweep({
      path: [root, add(add(root, dir, l * 0.32), [0, 0, l * 0.5]), add(add(root, dir, l * 0.38), [0, 0, l])], wide: [0.0085, 0.005, 0.0024],
      deep: [0.0085, 0.005, 0.0024]
    });
    all.push(
      flesh(feeler.mesh(4, 5), rose, {
        on: 'mouth', share: undefined, more: 0.5, vary: 0.05 + k * 0.09, dress: (m, s) => tint(m, '#e9d3d6', ease(0.4, 1, s.a))
      })
    );
    all.push({
      mesh: pebble(add(add(root, dir, l * 0.38), [0, 0, l]), 0.0075, k), on: 'mouth', surface: 'plaster', color: '#8fc8ff',
      part: PART.spark, vary: 0.05 + k * 0.09, more: 0.5
    });
  }
  // the sucker it stands on at the other end
  all.push(
    flesh(
      moved(
        turned(
          [[0.05, -0.05], [0.074, -0.01], [0.098, 0.018], [0.096, 0.034], [0.07, 0.036], [0.001, 0.02]], [0, mid, -long / 2 + 0.01],
          [0, 0, -1], 14
        ),
        squeeze
      ),
      pale, { share: undefined, on: 'spine_0', dress: (m, s) => tint(m, rose, s.n[2] < -0.5 ? 0.6 : 0) }
    )
  );

  // two rows of small lamps under the skin; the light wakes them as it passes
  for (let k = 0; k < 11; k++) sides(s => {
    const t = 0.12 + k * 0.07, p = body.on(t, s * (0.56 + 0.04 * sin(k * 2)), 1, -0.004),
      bump = turned([[0.021, 0], [0.018, 0.008], [0.01, 0.014], [0.001, 0.0155]], p, body.out(t, s * 0.56), 9);
    all.push({ mesh: bump, surface: 'skin', color: '#c2b6d2', part: PART.spark, vary: t * 0.94 + 0.03, share: share(() => 0) });
  });
  return beast({
    name: 'foe_eater', kind: 'leech', bones, pieces: all, face: `spine_${n - 1}`, frame: 0.85, room: 0.55, grain: 3, light: '#4fa8ff',
    aoReach: 0.1
  });
}

// ---- a hull crab ------------------------------------------------------------------------------------------------------------------------
const OCHRE = '#b5762f', TEAL = '#4a7672', SHELL = '#d8ccb6', JOINT = '#96606f';
/** The shell of something that grows a new one every year: pale, darker where it bends, black at the tips. */
const chitin = (mesh: Mesh, on: string, o: {
  dark?: [from: number, to: number];
  ring?: number;
  shape?: Shape;
  vary?: number
} = {}): Piece => ({
  mesh, on, surface: 'skin', color: SHELL, part: PART.skin, shape: o.shape, vary: o.vary ?? 0.4, dress: (m, s) => {
    const [from, to] = o.dark ?? [2, 3];
    tint(m, JOINT, 0.75 * (ease(0.16, 0, s.a) + ease(0.86, 1, s.a)) * (o.ring ?? 1));
    tint(m, '#2c211f', ease(from, to, s.a));
    shade(m, 0.62 + 0.38 * s.open);
  },
});

/** A hull crab. It wears the wreck of a small lander: cabin light on, hatch open, landing lights still working. It has ten legs. */
function crab(): Person {
  const all: Piece[] = [], layers: Coat[] = [];
  const legs = sides((s, side) => [54, 80, 106, 133].map((deg, k) => {
    const root: V3 = [0.33 * s, 1.0, 0.42 - k * 0.27], out = about(deg * s, 1, 0), far1 = 0.6 + 0.02 * k, far2 = 0.8 + 0.03 * k;
    return {
      side, k: k + 1, root, knee: add(add(root, out, far1), [0, 0.36 - 0.03 * k, 0]), foot: add([root[0], 0.3, root[2]], out, far2)
    };
  })).flat();
  const claw = (s: 1 | -1, big: number): V3[] => [
    [0.4 * s, 1.06, 0.5], [0.66 * s, 0.93, 0.78], [0.52 * s, 0.84, 1.03], [(0.52 - 0.3 * big) * s, 0.84, 1.03 + 0.26 * big]
  ];
  const L = claw(1, 0.78), R = claw(-1, 1.42), strut: V3 = [0.58, 1.02, -0.72];
  const bones: Joint[] = [
    { name: 'base', at: [0, 0, 0] },
    { name: 'hips', up: 'base', at: [0, 1.02, 0] },
    { name: 'hull', up: 'hips', at: [0, 1.1, -0.1] },
    { name: 'mast', up: 'hull', at: [-0.3, 1.98, -0.45] },
    { name: 'strut', up: 'hull', at: strut },
    { name: 'head', up: 'hips', at: [0, 1.12, 0.36] },
    ...sides(
      (s, n): Joint[] => [{ name: `stalk_${n}`, up: 'head', at: [0.13 * s, 1.27, 0.7] }, {
        name: `feeler_${n}`, up: 'head', at: [0.05 * s, 1.12, 0.84]
      }]
    ).flat(),
    ...[...L.entries()].map(([k, at]): Joint => ({ name: `claw_l_${k + 1}`, up: k ? `claw_l_${k}` : 'head', at })),
    ...[...R.entries()].map(([k, at]): Joint => ({ name: `claw_r_${k + 1}`, up: k ? `claw_r_${k}` : 'head', at })),
    { name: 'hand_r', up: 'claw_r_4', at: add(R[3], [0.2, 0, 0.2]) },
    ...legs.flatMap(({ side, k, root, knee, foot }): Joint[] => [
      { name: `thigh_${side}_${k}`, up: 'hips', at: root },
      { name: `shin_${side}_${k}`, up: `thigh_${side}_${k}`, at: knee },
      { name: `foot_${side}_${k}`, up: `shin_${side}_${k}`, at: foot },
    ]),
  ];

  // ---- the lander: a stubby hauler's tender with its cargo hatch open
  const skin = hull([
    { z: -0.98, w: 0.4, h: 0.33, y: 1.42, n: 2.6 }, { z: -0.9, w: 0.55, h: 0.44, y: 1.42, n: 3 }, { z: -0.62, w: 0.69, h: 0.52, y: 1.43, n: 3.3 }, { z: -0.2, w: 0.745, h: 0.55, y: 1.44, n: 3.6 },
    { z: 0.25, w: 0.745, h: 0.55, y: 1.44, n: 3.6 }, { z: 0.55, w: 0.7, h: 0.525, y: 1.43, n: 3.4 }, { z: 0.72, w: 0.65, h: 0.49, y: 1.42, n: 3.2 },
  ], 30, [true, false]);
  all.push(painted(skin.mesh, 'hull', TEAL, { more: 0.6, vary: 0.2 }));
  // the frame of the hatch, and what one sees inside: ribs, dark, and a lamp that somebody left on
  const frame = (w: number, h: number, z: number): Ring => ({ z, w, h, y: 1.42, n: 3.2 });
  all.push(
    painted(
      hull(
        [
          frame(0.64, 0.48, 0.69), frame(0.685, 0.525, 0.7), frame(0.695, 0.535, 0.76), frame(0.665, 0.505, 0.79), frame(0.575, 0.415, 0.79)
        ],
        30, [false, false]
      ).mesh,
      'hull', OCHRE, { more: 1, vary: 0.5 }
    )
  );
  const inner = hull(
    [frame(0.575, 0.415, 0.79), frame(0.57, 0.41, 0.7), frame(0.6, 0.45, 0.45), frame(0.6, 0.45, 0.0)].reverse(), 24, [true, false]
  ).mesh;
  all.push(bare({ ...inner, nor: inner.nor.map(n => [-n[0], -n[1], -n[2]] as V3) }, 'hull', '#4c4338'));
  for (const z of [0.2, 0.45]) all.push(
    bare(
      {
        ...hull([frame(0.6, 0.45, z), frame(0.55, 0.4, z), frame(0.55, 0.4, z + 0.05), frame(0.6, 0.45, z + 0.05)], 24, [false, false]).mesh
      },
      'hull', '#6a6052'
    )
  );
  all.push({
    mesh: crate([0, 1.8, 0.52], [0.2, 0.014, 0.05], [0, 0, 1]), on: 'hull', surface: 'plaster', color: '#ffc06a', part: PART.lamp, glow: 0.8
  });

  // the cab on top, with two panes that glow from inside; one of them is starred
  const cab: [number, number][] = [[-0.34, 0], [0.3, 0], [0.33, 0.045], [0.16, 0.265], [-0.2, 0.29], [-0.34, 0.2]];
  all.push(
    painted(plank(cab, 0.4, [0, 1.955, 0.3], [-1, 0, 0], [0, 1, 0], 0.03), 'hull', OCHRE, {
      vary: 0.6,
      shape: sweep({ path: [[-0.34, 2.06, 0.28], [0.34, 2.06, 0.28]], wide: 0.16, deep: 0.12, face: [0, 1, 0], ends: [0.2, 0.2] })
    })
  );
  const slope = unit([0, 0.17, 0.22]);
  sides(s => {
    const pane: V3 = [0.185 * s, 2.108, 0.549];
    all.push(
      bare(plank([[-0.155, -0.115], [0.155, -0.115], [0.14, 0.11], [-0.14, 0.11]], 0.012, pane, slope, [0, 1, 0], 0.006), 'hull', IRON)
    );
    all.push({
      mesh: plank(
        [[-0.135, -0.095], [0.135, -0.095], [0.122, 0.09], [-0.122, 0.09]], 0.012, add(pane, slope, 0.007), slope, [0, 1, 0], 0.004
      ),
      on: 'hull', surface: 'glassy', color: '#3a2c1c', part: PART.lamp, glow: 0.16, vary: s > 0 ? 0.9 : 0.4
    });
    const side: V3 = [0.402 * s, 2.09, 0.2];
    all.push({
      mesh: plank([[-0.11, -0.07], [0.11, -0.07], [0.1, 0.07], [-0.1, 0.07]], 0.01, side, [s, 0, 0], [0, 1, 0], 0.004), on: 'hull',
      surface: 'glassy', color: '#3a2c1c', part: PART.lamp, glow: 0.1
    });
  });
  // two square windows on each side, thrusters on the corners, a towing eye, a winch, the engine at the back
  const eight = (w: number, h: number, c: number): [number, number][] => [
    [-w + c, -h], [w - c, -h], [w, -h + c], [w, h - c], [w - c, h], [-w + c, h], [-w, h - c], [-w, -h + c]
  ];
  sides(s => {
    for (const z of [-0.3, 0.06]) {
      const p = skin.at(z, s > 0 ? 17 : 163, 0), out: V3 = unit([s, 0.18, 0]);
      all.push(bare(plank(eight(0.115, 0.098, 0.035), 0.026, p, out, [0, 1, 0], 0.01), 'hull', '#5d5a50'));
      all.push({
        mesh: plank(eight(0.087, 0.07, 0.024), 0.026, add(p, out, 0.006), out, [0, 1, 0], 0.004), on: 'hull', surface: 'glassy',
        color: '#ffb45e', part: PART.lamp, glow: s > 0 || z < -0.2 ? 0.5 : 0.04
      });
    }
    const jet = skin.at(-0.72, s > 0 ? 48 : 132, 0.03);
    all.push(painted(crate(jet, [0.055, 0.05, 0.075], unit([s, 0.8, 0]), [0, 0, 1]), 'hull', OCHRE));
    for (const way of [[0, 0.4, -1], [0.9 * s, 0.6, 0], [0, 0.4, 1]] as V3[]) all.push(
      bare(spindle([[0.014, 0.04], [0.018, 0.06], [0.032, 0.1], [0.026, 0.1], [0.001, 0.07]], jet, unit(way), 9), 'hull', IRON)
    );
  });
  const tow = sweep({
    path: [[0, 1.93, 0.77], [0.045, 1.95, 0.84], [0, 1.965, 0.885], [-0.045, 1.95, 0.84], [0, 1.93, 0.77]], wide: 0.014, deep: 0.014
  });
  all.push(bare(tow.mesh(12, 6), 'hull', '#7a848a'));
  all.push(
    bare(
      spindle(
        [[0.075, -0.13], [0.075, -0.115], [0.045, -0.11], [0.045, 0.11], [0.075, 0.115], [0.075, 0.13], [0.001, 0.13]], [0.12, 2.03, -0.42],
        [1, 0, 0], 12
      ),
      'hull', '#5a4a3a'
    ),
    bare(crate([0.12, 1.99, -0.42], [0.17, 0.03, 0.05]), 'hull', IRON)
  );
  all.push(
    bare(
      spindle(
        [[0.12, -0.05], [0.13, 0.06], [0.175, 0.17], [0.215, 0.25], [0.2, 0.25], [0.15, 0.15], [0.08, 0.05], [0.001, 0.04]],
        [0, 1.4, -0.95], [0, -0.12, -1], 18
      ),
      'hull', '#4b4642'
    )
  );
  // where the right side was torn open: a hole, two ribs, and the plates that it bent
  const torn = skin.at(-0.5, 172, 0.004);
  all.push({
    mesh: plank(
      [[-0.17, -0.12], [0.05, -0.17], [0.19, -0.06], [0.15, 0.13], [-0.03, 0.17], [-0.2, 0.05]], 0.006, add(torn, [0.004, 0.03, 0]),
      [-1, 0.05, 0], [0, 1, 0], 0.002
    ),
    on: 'hull', surface: 'hull', color: '#0d0c0c'
  });
  (
    [[-0.62, 1.63, 0.3, 40], [-0.42, 1.62, -0.35, -30], [-0.34, 1.38, -0.5, -110], [-0.64, 1.34, 0.5, 150]] as const
  ).forEach(([z, y, lean, roll], k) => {
    const up: V3 = [0, cos(roll * RAD), sin(roll * RAD)];
    all.push(
      painted(
        plank(
          [[-0.075, -0.09], [0.06, -0.085], [0.05, 0.02], [0.0, 0.1], [-0.05, 0.03]], 0.006, [-0.775 - 0.02 * (k % 2), y, z],
          unit([-1, 0.55 * up[1], 0.55 * up[2] + 0.1 * lean]), up, 0.003
        ),
        'hull', TEAL, { vary: 0.8 }
      )
    );
  });
  // a mast that still calls, with one small lamp; and the landing leg that it does not need
  const mast = sweep({
    path: [[-0.3, 1.95, -0.45], [-0.31, 2.2, -0.46], [-0.27, 2.42, -0.5], [-0.33, 2.58, -0.52]], wide: [0.022, 0.014, 0.011, 0.008],
    deep: [0.022, 0.014, 0.011, 0.008]
  });
  all.push(
    bare(mast.mesh(8, 7), 'mast', '#6c757b'),
    bare(
      turned(
        [[0.002, 0], [0.05, 0.008], [0.1, 0.035], [0.125, 0.07], [0.118, 0.074], [0.09, 0.045], [0.04, 0.02], [0.001, 0.014]],
        [-0.27, 2.36, -0.48], unit([-0.5, 0.4, 0.7]), 14
      ),
      'mast', '#6f6a5c'
    ),
    { mesh: pebble([-0.333, 2.6, -0.52], 0.022, 5), on: 'mast', surface: 'plaster', color: '#ff7a4a', part: PART.spark, vary: 0.3 }
  );
  const legLow: V3 = [0.86, 0.72, -0.86];
  all.push(
    bare(
      sweep({ path: [strut, add(strut, sub(legLow, strut), 0.55)], wide: 0.036, deep: 0.036, ends: [0.4, 0.2] }).mesh(1, 8), 'strut',
      '#6a645a'
    ),
    bare(
      sweep({ path: [add(strut, sub(legLow, strut), 0.5), legLow], wide: 0.021, deep: 0.021, ends: [0.2, 0.4] }).mesh(1, 7), 'strut',
      '#a3a8a6'
    ),
    painted(
      turned([[0.11, 0], [0.115, 0.014], [0.05, 0.04], [0.03, 0.07]], add(legLow, [0.02, -0.04, 0]), unit([-0.55, 0.75, 0.1]), 12), 'strut',
      OCHRE
    )
  );
  // the landing lights, on brackets under the hatch
  sides(s => {
    const at: V3 = [0.5 * s, 0.93, 0.74], out = unit([0.06 * s, -0.2, 1]);
    all.push(
      bare(
        spindle([[0.03, -0.08], [0.066, -0.06], [0.078, 0.0], [0.08, 0.05], [0.072, 0.056], [0.066, 0.04]], at, out, 14), 'hull', '#565c5e'
      ),
      {
        mesh: disc(add(at, out, 0.043), out, 0.068, 0.001, 14), on: 'hull', surface: 'plaster', color: '#fff0cf', part: PART.vein,
        vary: s > 0 ? 0.2 : 0.8
      }
    );
    const cone = turned([[0.07, 0.05], [0.2, 0.6], [0.36, 1.5]], at, out, 18),
      side: Mesh = { ...cone, own: cone.pos.map(p => [clamp(far(p, at) / 1.55), 0.5] as [number, number]) };
    all.push({ mesh: side, on: 'hull', surface: 'plaster', color: '#fff0cf', part: PART.beam, vary: s > 0 ? 0.2 : 0.8 });
    all.push(bare(crate(add(at, [0, 0.085, -0.03]), [0.02, 0.05, 0.02]), 'hull', IRON));
  });
  const cable = (pts: V3[], r: number): void => {
    all.push({ ...bare(sweep({ path: pts, wide: r, deep: r }).mesh(12, 5), 'hull', '#25282a'), surface: 'leather' });
  };
  cable([[0.5, 0.98, 0.7], [0.3, 0.86, 0.73], [0.0, 0.84, 0.74], [-0.3, 0.87, 0.73], [-0.5, 0.98, 0.7]], 0.014);
  cable(
    [skin.at(-0.7, 60, 0.0), skin.at(-0.55, 38, 0.05), skin.at(-0.3, 50, 0.03), skin.at(-0.05, 34, 0.05), skin.at(0.2, 48, 0.0)], 0.016
  );

  // ---- the crab
  const dome = blend(0.09, stretch(sphere(0.3), 1.42, 0.7, 0.95), move(stretch(sphere(0.16), 1.3, 0.72, 1), 0, -0.02, 0.2)),
    eyes = union(...[1, -1].map(s => move(sphere(0.055), 0.13 * s, 0.13, 0.27)));
  const head = lumpy(
    blend(
      0.04, dome, eyes,
      ...[-0.24, -0.12, 0, 0.12, 0.24].map(
        x => limb([x, 0.13 - abs(x) * 0.12, 0.27 - abs(x) * 0.18], [x * 1.12, 0.2 - abs(x) * 0.15, 0.36 - abs(x) * 0.2], 0.03, 0.006)
      )
    ),
    0.006, 9
  );
  layers.push({ shape: dye(move(head, 0, 1.13, 0.44), 'skin', SHELL, { slot: PART.skin }), on: 'head', tris: 1000, res: 0.017 });
  const belly = blend(0.1, move(stretch(sphere(0.3), 1.15, 0.5, 1.6), 0, 0.98, 0), move(sphere(0.2), 0, 1.0, 0.35));
  layers.push({ shape: dye(belly, 'skin', '#b9a694', { slot: PART.skin }), on: 'hips', tris: 420, res: 0.024 });
  sides((s, n) => {
    const root: V3 = [0.13 * s, 1.27, 0.7], tip: V3 = [0.185 * s, 1.42, 0.8];
    all.push(
      chitin(
        sweep({ path: [root, [0.15 * s, 1.35, 0.735], tip], wide: [0.03, 0.02, 0.024], deep: [0.03, 0.02, 0.024] }).mesh(4, 8), `stalk_${n}`
      )
    );
    all.push({
      mesh: sweep({ path: [add(tip, [0, 0.012, 0.006]), add(tip, [0, 0.02, 0.01])], wide: 0.041, deep: 0.041 }).mesh(1, 12),
      on: `stalk_${n}`, surface: 'glassy', color: '#17100e', vary: 0.99
    });
    // long feelers, and the small tools round its mouth
    all.push({
      ...chitin(
        sweep({
          path: [[0.05 * s, 1.12, 0.82], [0.13 * s, 1.24, 1.08], [0.3 * s, 1.32, 1.34], [0.5 * s, 1.3, 1.52]],
          wide: [0.013, 0.009, 0.006, 0.0025], deep: [0.013, 0.009, 0.006, 0.0025]
        }).mesh(10, 5),
        `feeler_${n}`, { ring: 0 }
      ),
      more: 0.5, vary: s > 0 ? 0.2 : 0.7
    });
    for (const k of [0, 1]) all.push({
      ...chitin(
        sweep({
          path: [[(0.05 + 0.055 * k) * s, 1.07, 0.76], [(0.075 + 0.075 * k) * s, 1.0, 0.85], [(0.035 + 0.05 * k) * s, 0.945, 0.86]],
          wide: [0.024, 0.022, 0.006], deep: [0.018, 0.016, 0.006]
        }).mesh(5, 6),
        'head'
      ),
      more: 0.4, vary: 0.15 + 0.4 * k + (s > 0 ? 0.1 : 0)
    });
  });

  // eight legs to walk on
  for (const { side, k, root, knee, foot } of legs) {
    const out = unit([foot[0] - root[0], 0, foot[2] - root[2]]), name = `${side}_${k}`, fat = 1.12 - 0.07 * k,
      upper = unit(sub(knee, root)), across = unit(cross3(out, [0, 1, 0]));
    const thigh = sweep({
      path: [add(root, upper, -0.03), add(root, upper, 0.2), knee], wide: [0.062 * fat, 0.078 * fat, 0.05 * fat],
      deep: [0.05 * fat, 0.056 * fat, 0.042 * fat], face: across, ends: [0.6, 0.6]
    });
    const down = sub(foot, knee),
      shin = sweep({
        path: [add(knee, [0, 0.01, 0]), add(add(knee, down, 0.35), out, 0.05), add(add(knee, down, 0.75), out, 0.035), foot],
        wide: [0.047 * fat, 0.056 * fat, 0.044 * fat, 0.035 * fat], deep: [0.04 * fat, 0.044 * fat, 0.036 * fat, 0.03 * fat], face: across,
        ends: [0.7, 0.5]
      });
    const tip = sweep({
      path: [add(foot, [0, 0.02, 0]), add(foot, [out[0] * 0.03, -0.13, out[2] * 0.03]), [foot[0], 0, foot[2]]],
      wide: [0.034 * fat, 0.028 * fat, 0.005], deep: [0.03 * fat, 0.024 * fat, 0.005], face: across, ends: [0.6, 0.4]
    });
    all.push(
      chitin(thigh.mesh(4, 8), `thigh_${name}`, { shape: thigh, vary: 0.2 + 0.1 * k }),
      chitin(shin.mesh(5, 8), `shin_${name}`, { shape: shin, vary: 0.3 + 0.1 * k }),
      chitin(tip.mesh(3, 6), `foot_${name}`, { dark: [0.35, 0.8] })
    );
    for (const t of [0.34, 0.64]) { // two thorns on top
      const p = thigh.on(t, 0.97, 1), up = thigh.out(t, 0.9, 1);
      all.push(
        chitin(
          sweep({
            path: [add(p, up, -0.01), add(add(p, up, 0.035), out, 0.02)], wide: [0.013, 0.002], deep: [0.013, 0.002], ends: [0, 0]
          }).mesh(1, 5),
          `thigh_${name}`, { ring: 0, dark: [0.4, 1] }
        )
      );
    }
  }

  // two claws: a fine one to feel with, and one as long as you are
  const arm = (P: V3[], name: string, k: number, s: 1 | -1): void => {
    const [a, b, c, d] = P, bone = (i: number): string => `claw_${name}_${i}`, way = unit(sub(d, c)), up: V3 = [0, 1, 0],
      tip = add(d, way, 0.36 * k);
    const upper = sweep({
      path: [a, add(a, sub(b, a), 0.5), b], wide: [0.06 * k, 0.085 * k, 0.07 * k], deep: [0.055 * k, 0.075 * k, 0.06 * k], ends: [0.7, 0.7]
    }),
      wrist = sweep({
        path: [b, add(add(b, sub(c, b), 0.5), [0.03 * s, 0, 0.02]), c], wide: [0.07 * k, 0.1 * k, 0.085 * k],
        deep: [0.065 * k, 0.085 * k, 0.07 * k], ends: [0.8, 0.7]
      });
    all.push(chitin(upper.mesh(5, 10), bone(1), { shape: upper }), chitin(wrist.mesh(5, 11), bone(2), { shape: wrist }));
    // the hand, and the finger that does not move
    const palm = sweep({
      path: [c, add(c, way, 0.12 * k), add(c, way, 0.26 * k), add(add(d, way, 0.05 * k), up, -0.05 * k)],
      wide: [0.075 * k, 0.15 * k, 0.165 * k, 0.09 * k], deep: [0.06 * k, 0.1 * k, 0.105 * k, 0.065 * k], face: unit(cross3(up, way)),
      ends: [0.7, 0.3]
    });
    const fixed = sweep({
      path: [add(add(d, way, -0.02 * k), up, -0.075 * k), add(add(d, way, 0.16 * k), up, -0.1 * k), add(tip, up, -0.035 * k)],
      wide: [0.075 * k, 0.052 * k, 0.008], deep: [0.058 * k, 0.04 * k, 0.008], face: unit(cross3(up, way)), ends: [0.5, 0.3]
    });
    const thumb = sweep({
      path: [
        add(add(d, way, -0.03 * k), up, 0.045 * k), add(add(d, way, 0.14 * k), up, 0.115 * k), add(add(tip, way, 0.01 * k), up, 0.005 * k)
      ],
      wide: [0.07 * k, 0.056 * k, 0.008], deep: [0.052 * k, 0.042 * k, 0.008], face: unit(cross3(up, way)), ends: [0.7, 0.3]
    });
    all.push(
      chitin(palm.mesh(8, 13), bone(3), { shape: palm, vary: 0.15 }),
      chitin(fixed.mesh(6, 9), bone(3), { shape: fixed, dark: [0.55, 0.95] }),
      chitin(thumb.mesh(6, 9), bone(4), { shape: thumb, dark: [0.55, 0.95] })
    );
    for (const t of [0.3, 0.5, 0.7]) {
      const lower = fixed.on(t, 0.9, 1, -0.008), high = thumb.on(t, -0.9, 1, -0.008), size = 0.021 * k * (1.1 - t * 0.5);
      all.push(
        chitin(
          sweep({ path: [lower, add(lower, up, size * 1.5)], wide: [size, 0.002], deep: [size, 0.002], ends: [0, 0] }).mesh(1, 5), bone(3),
          { ring: 0 }
        ),
        chitin(
          sweep({ path: [high, add(high, up, -size * 1.5)], wide: [size, 0.002], deep: [size, 0.002], ends: [0, 0] }).mesh(1, 5), bone(4),
          { ring: 0 }
        )
      );
    }
    for (let q = 0; q < 4; q++) { // knobs on the back of the hand
      const p = palm.on(0.27 + 0.16 * q, 0.55 + 0.2 * sin(q * 2.4), s > 0 ? -1 : 1, -0.006);
      all.push(chitin(pebbleRound(p, 0.02 * k * (1 - q * 0.08)), bone(3), { ring: 0 }));
    }
  };
  arm(L, 'l', 0.78, 1);
  arm(R, 'r', 1.42, -1);
  return beast({
    name: 'foe_crab', kind: 'crab', bones, pieces: all, layers, face: 'head', frame: 1.9, room: 1.15, grain: 1.6, light: '#ffe3b0',
    aoReach: 0.18
  });
}
/** A small round knob. */
const pebbleRound = (at: V3, r: number): Mesh => sweep({
  path: [add(at, [0, -0.001, 0]), add(at, [0, 0.001, 0])], wide: r, deep: r
}).mesh(1, 6);

// ---- a stormgrazer ----------------------------------------------------------------------------------------------------------------------
const STORM = '#4a5570', PALE = '#a3adb3', IVORY = '#d8cdb4', RUSSET = '#b8653a';

/** A stormgrazer. It wades through thunderstorms on insulated legs and drinks the lightning. Blind, and as gentle as weather can be. */
function grazer(): Person {
  const all: Piece[] = [], layers: Coat[] = [];
  const legs = sides((s, n) => [
    { name: `f${n}`, up: 'chest', p: [[0.28, 2.86, -0.35], [0.35, 1.9, -0.53], [0.37, 0.86, -0.26], [0.38, 0.16, -0.33]] },
    { name: `b${n}`, up: 'hips', p: [[0.26, 2.82, -1.56], [0.34, 2.0, -1.25], [0.35, 0.94, -1.77], [0.37, 0.16, -1.65]] },
  ].map(l => ({ ...l, p: l.p.map(q => (s > 0 ? q : other(q as V3)) as V3) }))).flat();
  const neck: V3[] = [[0, 3.16, -0.14], [0, 3.42, 0.17], [0, 3.49, 0.52], [0, 3.3, 0.82]],
    tail: V3[] = [[0, 3.12, -1.88], [0, 2.9, -2.16], [0, 2.52, -2.3]];
  const gap: V3 = [0, 4.57, 0.52];
  const bones: Joint[] = [
    { name: 'base', at: [0, 0, 0] },
    { name: 'hips', up: 'base', at: [0, 2.98, -1.55] },
    { name: 'spine', up: 'hips', at: [0, 3.08, -1.05] },
    { name: 'chest', up: 'spine', at: [0, 3.08, -0.58] },
    { name: 'neck_1', up: 'chest', at: neck[0] },
    { name: 'neck_2', up: 'neck_1', at: neck[1] },
    { name: 'neck_3', up: 'neck_2', at: neck[2] },
    { name: 'head', up: 'neck_3', at: neck[3], to: [0, 2.66, 1.36] },
    { name: 'jaw', up: 'head', at: [0, 3.02, 0.84] },
    { name: 'hand_r', up: 'head', at: gap },
    { name: 'sky', up: 'base', at: gap },
    ...tail.map((at, k): Joint => ({ name: `tail_${k + 1}`, up: k ? `tail_${k}` : 'hips', at })),
    ...legs.flatMap(
      ({ name, up, p }): Joint[] => ['thigh', 'shin', 'hock', 'foot'].map(
        (b, k): Joint => ({ name: `${b}_${name}`, up: k ? `${['thigh', 'shin', 'hock'][k - 1]}_${name}` : up, at: p[k] })
      )
    ),
  ];

  // ---- the body: a deep narrow boat of a thing, all of one hide
  const hide = (s: Shape, color = STORM): Shape => dye(s, 'leather', color, { slot: PART.skin, vary: 0.12 });
  const trunk = lumpy(blend(0.2,
    move(ellipsoid(0.35, 0.48, 0.52), 0, 3.1, -0.5), move(ellipsoid(0.34, 0.41, 0.62), 0, 3.07, -1.03), move(ellipsoid(0.31, 0.39, 0.44), 0, 3.1, -1.5),
    ...[1, -1].flatMap(
      s => [move(ellipsoid(0.13, 0.36, 0.22), 0.23 * s, 2.98, -0.37), move(ellipsoid(0.13, 0.34, 0.25), 0.21 * s, 2.93, -1.52)]
    ),
    move(ellipsoid(0.16, 0.17, 0.34), 0, 3.47, -0.5)), 0.016, 3.1);
  layers.push({ shape: hide(trunk), by: ['hips', 'spine', 'chest'], soft: 0.28, tris: 1050, res: 0.038 });
  const throat = tube([[0, 3.1, -0.35], neck[0], neck[1], neck[2], add(neck[3], [0, -0.02, 0.02])], [0.3, 0.26, 0.185, 0.15, 0.14], 0.1);
  layers.push({
    shape: hide(lumpy(throat, 0.01, 5)), by: ['chest', 'neck_1', 'neck_2', 'neck_3', 'head'], soft: 0.13, tris: 560, res: 0.028
  });
  const stump = sweep({
    path: [[0, 3.16, -1.75], ...tail, [0, 2.1, -2.28]], wide: [0.15, 0.1, 0.07, 0.045, 0.018], deep: [0.15, 0.1, 0.07, 0.045, 0.018]
  });
  all.push({
    mesh: stump.mesh(9, 8), shape: stump, by: ['hips', 'tail_1', 'tail_2', 'tail_3'], soft: 0.12, surface: 'leather', color: STORM,
    part: PART.skin
  });

  // ---- the head: a mask of bone, narrow in the middle and wide as a shovel in front, with rows of pits to feel a storm with. No eyes,
  // and no place where they might have been
  const slope: V3 = [0, -0.73, 0.68], out: V3 = [0, 0.68, 0.73], brow: V3 = [0, 3.24, 0.82], scoop: V3 = [0, 2.665, 1.37];
  const skull = blend(0.09, limb(brow, add(brow, slope, 0.42), 0.185, 0.13), limb(add(brow, slope, 0.42), scoop, 0.13, 0.1), put(
    ellipsoid(0.32, 0.2, 0.075), scoop, out, [0, 0.73, -0.68]
  ),
    put(
      ellipsoid(0.235, 0.1, 0.11), add(brow, out, 0.03), out, [0, 0.73, -0.68]
    ), limb(add(brow, out, 0.15), add(scoop, out, 0.065), 0.035, 0.02), ...[1, -1].map(
      s => limb([0.17 * s, 3.2, 0.86], [0.13 * s, 2.9, 1.06], 0.055, 0.04)
    ));
  const face = tinted(dye(skull, 'skin', IVORY, { slot: PART.skin, vary: 0.08 }), (x, y, z, o) => {
    const front = (y - brow[1]) * out[1] + (z - brow[2]) * out[2]; // how far out towards the front of the mask
    tint(o, STORM, ease(-0.0, -0.1, front + 0.03 * noise(x * 9, y * 9, z * 9)));
    tint(o, '#8a6f5c', 0.75 * ease(0.21, 0.31, abs(x)) + 0.25 * ease(0.1, 0.0, front));
  });
  layers.push({ shape: face, on: 'head', tris: 1050, res: 0.021 });
  const chin = blend(
    0.05, limb([0, 3.0, 0.83], [0, 2.7, 1.14], 0.1, 0.09), put(ellipsoid(0.19, 0.15, 0.05), [0, 2.67, 1.18], out, [0, 0.73, -0.68])
  );
  layers.push({ shape: hide(chin, '#6d7486'), on: 'jaw', tris: 300, res: 0.024 });
  // a harp of teeth hangs from the edge of the shovel. Other animals strain the sea through such a thing; this one strains storms
  for (let k = 0; k < 17; k++) {
    const a = ((k - 8) / 8) * 78 * RAD, root = add(add(scoop, [sin(a) * 0.3, 0, 0]), slope, cos(a) * 0.185), l = 0.19 + 0.13 * cos(a);
    const tooth = sweep({
      path: [root, add(root, [sin(a) * 0.02, -l * 0.5, -l * 0.12]), add(root, [-sin(a) * 0.02, -l, -l * 0.38])],
      wide: [0.017, 0.012, 0.003], deep: 0.005, face: [sin(a), 0, cos(a)], edge: 0.003
    });
    all.push({ mesh: tooth.mesh(3, 2, 1), on: 'head', surface: 'skin', color: '#a08a6c', part: PART.vein, vary: k / 17 });
  }

  // ---- horns: a lyre with a gap at the top, where the sparks jump across. Lines of light run up in their grooves
  sides(s => {
    const horn = sweep(onSide(s, {
      path: [[0.13, 3.26, 0.8], [0.34, 3.46, 0.69], [0.55, 3.78, 0.56], [0.575, 4.15, 0.5], [0.42, 4.46, 0.51], [0.17, 4.58, 0.52]],
      wide: [0.085, 0.072, 0.062, 0.051, 0.036, 0.008], deep: [0.075, 0.062, 0.052, 0.043, 0.032, 0.008], face: [
        [0, 0.3, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1]
      ],
    }));
    all.push({ mesh: horn.mesh(16, 9), shape: horn, on: 'head', surface: 'skin', color: IVORY, more: 0.7, vary: 0.2, dress: (m, q) => {
      tint(m, '#4d4038', ease(0.3, 0, q.a));
      tint(m, '#b86f3f', ease(0.86, 0.97, q.a));
    } });
    all.push(
      shining(seam(horn, { u: 0.1, from: 0.1, to: 0.95, r: 0.0135, high: 0.007, a: 0.5, b: 1, n: 20 }), 'head'),
      shining(seam(horn, { u: 0.1, side: -1, from: 0.1, to: 0.95, r: 0.0135, high: 0.007, a: 0.5, b: 1, n: 16 }), 'head')
    );
    (
      [[0.34, [0.2, 0.2, -0.16], 0.036], [0.52, [0.24, 0.24, -0.04], 0.031], [0.7, [0.14, 0.27, -0.02], 0.026]] as [number, V3, number][]
    ).forEach(([t, way, r]) => { // tines, each with a needle
      const p = horn.on(t, 0, -1, -0.03), to = add(p, s > 0 ? way : other(way)), mid = add(add(p, sub(to, p), 0.55), [0, -0.05, 0]);
      const tine = sweep({ path: [p, mid, to], wide: [r, r * 0.75, 0.005], deep: [r, r * 0.75, 0.005] });
      all.push({
        mesh: tine.mesh(4, 6), shape: tine, on: 'head', surface: 'skin', color: IVORY, more: 0.7, vary: 0.5,
        dress: (m, q) => tint(m, '#b86f3f', ease(0.62, 0.92, q.a))
      });
    });
    // small ones over the cheek, like a crown that slipped
    const cheek = sweep(
      onSide(s, {
        path: [[0.17, 3.16, 0.88], [0.29, 3.1, 0.98], [0.37, 3.2, 1.08]], wide: [0.042, 0.031, 0.005], deep: [0.038, 0.028, 0.005]
      })
    );
    all.push({ mesh: cheek.mesh(5, 6), shape: cheek, on: 'head', surface: 'skin', color: IVORY, more: 0.7, vary: 0.8, dress: (m, q) => {
      tint(m, '#4d4038', ease(0.3, 0, q.a));
      tint(m, '#b86f3f', ease(0.8, 0.98, q.a));
    } });
  });

  // ---- plates as big as doors, like slates on a roof, and a crest of small ones down the neck
  const RIDGE = [
    [-0.06, 3.52, 0.25], [-0.34, 3.66, 0.3], [-0.65, 3.67, 0.33], [-0.96, 3.6, 0.33], [-1.27, 3.55, 0.31], [-1.56, 3.49, 0.26]
  ] as const;
  RIDGE.forEach(([z, y, w], k) => sides(s => {
    const s1 = sweep(onSide(s, {
      path: [
        [0.02, y, z + 0.05], [0.17, y - 0.03, z - 0.04], [0.33, y - 0.19, z - 0.12], [0.41 - 0.015 * k, y - 0.45, z - 0.18]
      ], face: [[0.05, 1, 0.12], [0.35, 1, 0.12], [1, 0.62, 0.1], [1, 0.1, 0.05]],
      wide: [w * 0.55, w * 0.68, w * 0.66, w * 0.45], deep: [0.03, 0.04, 0.036, 0.024], edge: 0.014, keel: 0.02, bow: 0.5, blunt: [0.05, 0.16],
    }));
    const on = k < 2 ? 'chest' : k < 4 ? 'spine' : 'hips';
    all.push({ mesh: s1.mesh(5, 4), shape: s1, on, surface: 'bronze', color: '#3a4263', more: 0.3, vary: 0.1 + 0.13 * k, dress: (m, q) => {
      tint(m, '#6f7f9c', 0.5 * ease(0.75, 1, q.a) + 0.3 * ease(0.7, 1, abs(q.b * 2 - 1)));
      shade(m, 0.55 + 0.45 * q.open);
    } });
  }));
  for (let k = 0; k < 6; k++) {
    const t = k / 5, p: V3 = [0, 3.4 + 0.28 * sin(t * 2.2) - 0.012 * k, -0.08 + 0.8 * t], up = unit([0, 1, 0.55 - 0.9 * t]),
      size = 0.17 - 0.013 * k;
    const fin = sweep({
      path: [add(p, up, -0.05), add(p, up, size * 0.5), add(add(p, up, size), [0, 0, -0.07])], wide: [size * 0.62, size * 0.5, 0.012],
      deep: [0.03, 0.022, 0.008], face: [1, 0, 0], edge: 0.007
    });
    all.push({
      mesh: fin.mesh(4, 4), shape: fin, on: k < 2 ? 'neck_1' : k < 4 ? 'neck_2' : 'neck_3', surface: 'bronze', color: '#3a4263', more: 0.3,
      vary: 0.3 + 0.1 * k
    });
  }

  // ---- legs: long bones, and above every foot a stack of rings, so that a storm cannot reach the ground through it
  for (const { name, p } of legs) {
    const [hip, knee, hock, foot] = p, front = name[0] === 'f', bend: V3 = [0, 0, front ? -0.05 : 0.07];
    const upper = sweep({
      path: [add(hip, [0, 0.12, 0]), add(add(hip, sub(knee, hip), 0.45), bend), knee], wide: [0.12, 0.092, 0.058],
      deep: [0.19, 0.13, 0.064], ends: [0.8, 0.5]
    });
    const lower = sweep({
      path: [add(knee, [0, 0.03, 0]), add(add(knee, sub(hock, knee), 0.3), [0, 0, front ? -0.02 : -0.045]), hock],
      wide: [0.062, 0.056, 0.04], deep: [0.068, 0.068, 0.045], ends: [0.8, 0.6]
    });
    all.push({ mesh: upper.mesh(5, 9), shape: upper, by: [`thigh_${name}`, front ? 'chest' : 'hips'], share: q => {
      const k = ease(hip[1] + 0.06, hip[1] - 0.18, q[1]);
      return { [`thigh_${name}`]: k, [front ? 'chest' : 'hips']: 1 - k };
    }, surface: 'leather', color: STORM, part: PART.skin, vary: 0.2 });
    all.push({
      mesh: lower.mesh(5, 8), shape: lower, on: `shin_${name}`, surface: 'leather', color: '#56607a', part: PART.skin, vary: 0.5
    });
    all.push({
      mesh: sweep({
        path: [add(knee, [0, 0.05, 0.02]), add(knee, [0, -0.06, 0.02])], wide: 0.072, deep: 0.08, ends: [0.7, 0.7]
      }).mesh(1, 8),
      on: `shin_${name}`, surface: 'skin', color: PALE, vary: 0.4
    });
    // the insulator: five rings of something between horn and porcelain
    const way = unit(sub(hock, foot)), long = far(hock, foot), rings: [number, number][] = [[0.04, 0.0], [0.038, 0.12]];
    for (let k = 0; k < 5; k++) {
      const y = 0.13 + k * 0.078, r = 0.108 - 0.008 * k;
      rings.push([r - 0.006, y], [r - 0.004, y + 0.026], [0.042, y + 0.044]);
    }
    rings.push([0.042, long]);
    const core = sweep({ path: [foot, hock], wide: 0.036, deep: 0.036 });
    all.push({ mesh: turned(rings, foot, way, 10), shape: core, on: `hock_${name}`, surface: 'skin', color: '#d9d2c2', more: 0.9, vary: 0.6, dress: (m, q) => {
      const f = ((q.a * (long - 0.02) + 0.02 - 0.13) / 0.078) % 1;
      tint(m, '#6b4a3a', q.a < 0.12 || q.a > 0.72 ? 0.7 : 0.55 * ease(0.55, 0.8, f));
      shade(m, 0.5 + 0.5 * q.open);
    } });
    // three toes in front and one behind, each with a blunt nail
    for (const [deg, l] of [[-34, 0.27], [2, 0.32], [38, 0.27], [180, 0.17]]) {
      const dir = about(deg, 1, 0), at: V3 = [foot[0], 0, foot[2]];
      const toe = sweep({
        path: [[foot[0], 0.155, foot[2]], add(add(at, dir, l * 0.5), [0, 0.1, 0]), add(add(at, dir, l), [0, 0.042, 0])],
        wide: [0.05, 0.062, 0.047], deep: [0.05, 0.058, 0.04], face: [0, 1, 0], ends: [0.5, 0.8]
      });
      all.push({ mesh: toe.mesh(3, 7), shape: toe, on: `foot_${name}`, surface: 'leather', color: '#4a4f5e', part: PART.skin, vary: 0.8, dress: (m, q) => {
        tint(m, '#8a7a68', ease(0.7, 0.75, q.a));
        shade(m, 0.6 + 0.4 * q.open);
      } });
    }
  }

  // ---- fringes: they hang, until there is a charge in the air. Then they stand on end
  const fringe = (p: V3, out: V3, long: number, on: string, k: number): void => {
    const a = strip(
      3, t => ({ p: add(add(p, [0, -long * t, 0]), out, 0.05 * sin(t * 2.4)), out: k % 2 ? out : [out[2], 0, -out[0]], way: [0, -1, 0] }),
      t => 0.028 * (1 - t * 0.86), 0.004
    );
    all.push({ mesh: join(a, {
      ...a, nor: a.nor.map(n => [-n[0], -n[1], -n[2]] as V3)
    }), on, surface: 'cloth', color: RUSSET, part: PART.spark, vary: ((k * 0.37) % 0.9) + 0.05, more: 0.5, dress: (m, q) => {
      tint(m, '#e8b07a', ease(0.3, 1, q.a));
      tint(m, '#5a3226', ease(0.2, 0, q.a));
    } });
  };
  for (let k = 0; k < 11; k++) sides(s => {
    const z = -0.18 - k * 0.135, y = 2.72 + 0.04 * sin(k * 1.3) + (k > 8 ? 0.06 : 0);
    fringe(
      [0.17 * s, y, z], unit([s, -0.2, 0]), 0.42 + 0.14 * sin(k * 2.1 + s), k < 3 ? 'chest' : k < 8 ? 'spine' : 'hips', k + (s > 0 ? 0 : 20)
    );
  });
  for (let k = 0; k < 7; k++) sides(s => {
    const t = k / 6;
    fringe(
      [0.075 * s, 3.03 + 0.24 * sin(t * 2.3), -0.04 + 0.74 * t], unit([s, -0.4, 0.2]), 0.34 + 0.1 * sin(k * 1.9),
      k < 3 ? 'neck_1' : k < 5 ? 'neck_2' : 'neck_3', k + (s > 0 ? 40 : 50)
    );
  });
  for (let k = 0; k < 5; k++) fringe([0.03 * (k - 2), 2.2 + 0.05 * abs(k - 2), -2.28], unit([k - 2, 0, -1.2]), 0.4, 'tail_3', k + 60);

  // ---- lightning: across the gap, and once in a while out of the sky. The shader makes it jump
  const bolt = (from: V3, to: V3, r: number, n: number, on: string, vary: number): void => {
    all.push({
      mesh: sweep({ path: [from, add(from, sub(to, from), 0.5), to], wide: r, deep: r, ends: [0, 0], steps: n }).mesh(n, 3), on,
      surface: 'plaster', color: '#dfe8ff', part: PART.beam, vary
    });
  };
  for (const k of [0, 1, 2]) bolt([0.17, 4.58, 0.52], [-0.17, 4.58, 0.52], 0.008, 9, 'head', 0.1 + 0.1 * k);
  bolt([0.3, 4.52, 0.52], [-0.42, 4.46, 0.51], 0.007, 12, 'head', 0.42);
  for (const k of [0, 1]) bolt([0.02 - 0.04 * k, 4.62, 0.52], [0.9 - 1.6 * k, 11, -0.6 + k], 0.026 - 0.01 * k, 26, 'sky', 0.7 + 0.1 * k);
  sides(s => bolt([0.16 * s, 2.5, 1.44], [-0.05 * s, 2.36, 1.4], 0.006, 7, 'head', s > 0 ? 0.52 : 0.58));

  return beast({
    name: 'foe_grazer', kind: 'grazer', bones, pieces: all, layers, face: 'head', frame: 2.1, room: 1.5, grain: 1.2, light: '#9db8ff',
    aoReach: 0.3
  });
}

// ---- glass wasps ------------------------------------------------------------------------------------------------------------------------
/** One wasp, as long as a hand: cut crystal with something warm in the middle, four panes for wings, and six splinters for legs. */
function wasp(at: V3, k: number, size: number): { bones: Joint[]; pieces: Piece[] } {
  const all: Piece[] = [], put3 = ([x, y, z]: V3): V3 => add(at, [x * size, y * size, z * size]), own = (k + 0.5) / 9;
  /** A cut stone: rings of six corners from tail to head, every second one turned, and flat faces between them. */
  const stone = (rings: [z: number, r: number, y: number][], sides6: number, flat = 1): Mesh => {
    const p = (i: number, j: number): V3 => {
      const [z, r, y] = rings[i], a = ((j + (i % 2) * 0.5) / sides6) * 2 * PI;
      return put3([cos(a) * r, y + sin(a) * r * flat, z]);
    };
    const tris: [V3, V3, V3][] = [];
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < sides6; j++) {
      tris.push([p(i, j), p(i, j + 1), p(i + 1, i % 2 ? j + 1 : j)], [p(i + 1, j), p(i + 1, j + 1), p(i, i % 2 ? j : j + 1)]);
    }
    const [low, high] = [rings[0], rings.at(-1)!];
    return faceted(
      tris, put3([0, (low[2] + high[2]) / 2, (low[0] + high[0]) / 2]), (n, q) => [(n % 97) / 97, clamp((q[2] - at[2]) / size / 0.24 + 0.55)]
    );
  };
  const glass = (mesh: Mesh, on: string, part: number, more = 0): Piece => ({
    mesh, on: `${on}_${k}`, surface: 'glassy', color: '#cfe4ee', part, vary: own, more
  });
  all.push(
    glass(
      stone([[-0.012, 0.004, 0.004], [0.004, 0.021, 0.004], [0.026, 0.026, 0.006], [0.044, 0.019, 0.004], [0.052, 0.006, 0.002]], 6),
      'body', PART.glass, 0.9
    )
  );
  all.push(
    glass(
      stone([[0.05, 0.004, 0.003], [0.058, 0.0165, 0.001], [0.072, 0.0155, -0.002], [0.086, 0.004, -0.007]], 5), 'body', PART.glass, 0.9
    )
  );
  all.push(
    glass(
      stone(
        [[-0.132, 0.0008, -0.02], [-0.1, 0.0125, -0.012], [-0.07, 0.0225, -0.004], [-0.038, 0.0195, 0.002], [-0.014, 0.0045, 0.004]], 6
      ),
      'tail', PART.glass, 0.9
    )
  );
  // what keeps it warm: a grain of fire in the chest, and a drop of it in the tail
  const ember = (z: number, y: number, r: number, l: number, on: string): void => {
    all.push({
      ...glass(stone([[z - l, r * 0.1, y], [z - l * 0.3, r, y], [z + l * 0.4, r * 0.8, y], [z + l, r * 0.1, y]], 5), on, PART.lamp),
      color: '#ffb84a', glow: 0.5
    });
  };
  ember(0.024, 0.005, 0.0105, 0.018, 'body');
  ember(-0.062, -0.003, 0.009, 0.034, 'tail');
  // eyes of smoky quartz, a pair of feelers, legs that hang
  sides(s => {
    const eye = put3([0.0125 * s, 0.006, 0.071]);
    all.push({ mesh: pebble(eye, 0.0085 * size, k), on: `body_${k}`, surface: 'glassy', color: '#2a1d14', vary: own });
    const line = (pts: V3[], r: number): void => {
      all.push({
        ...glass(sweep({ path: pts.map(put3), wide: r * size, deep: r * size, ends: [0, 0] }).mesh(2, 3), 'body', PART.skin, 0.8)
      });
    };
    line([[0.006 * s, 0.01, 0.08], [0.014 * s, 0.022, 0.104], [0.026 * s, 0.018, 0.122]], 0.0013);
    for (const [z, l] of [[0.036, 0.9], [0.02, 1], [0.004, 1.2]]) line(
      [[0.014 * s, -0.012, z], [0.032 * s, -0.024 * l, z - 0.004], [0.026 * s, -0.056 * l, z - 0.022 * l]], 0.0016
    );
  });
  // wings: two long panes and two short ones, cut from one sheet with veins in it
  sides((s, side) => (
    [[`wing_${side}`, 0.03, 0.128, 0.034, 18], [`hind_${side}`, 0.012, 0.088, 0.027, 42]] as const
  ).forEach(([name, z, long, wide, back]) => {
    const root: V3 = [0.012 * s, 0.022, z], a = back * RAD, way: V3 = [cos(a) * s, 0, -sin(a)], cross6: V3 = [sin(a) * s, 0, cos(a)];
    const edge = (
      [[0, 0.16, -0.16], [0.18, 0.36, -0.5], [0.45, 0.42, -0.92], [0.72, 0.36, -1], [0.92, 0.18, -0.72], [1, -0.12, -0.3]] as const
    );
    const pane = net(edge.length - 1, 2, (i, j) => {
      const [t, front, rear] = edge[i], u = [front, (front + rear) / 2, rear][j];
      return put3([
        root[0] + way[0] * long * t + cross6[0] * wide * u, root[1] + 0.012 * sin(PI * t) * (j === 1 ? 1 : 0.6),
        root[2] + way[2] * long * t + cross6[2] * wide * u
      ]);
    }, (i, j) => [edge[i][0], j / 2], () => [0, 1, 0]);
    all.push(glass(pane, name, PART.glass, name[0] === 'w' ? 0.1 : 0.6));
  }));
  const bones: Joint[] = [
    { name: `body_${k}`, up: 'base', at }, { name: `tail_${k}`, up: `body_${k}`, at: put3([0, 0.003, -0.014]) },
    ...sides(
      (s, n): Joint[] => [{ name: `wing_${n}_${k}`, up: `body_${k}`, at: put3([0.012 * s, 0.022, 0.03]) }, {
        name: `hind_${n}_${k}`, up: `body_${k}`, at: put3([0.012 * s, 0.022, 0.012])
      }]
    ).flat(),
  ];
  return { bones, pieces: all };
}
/** A swarm of nine. They fly for themselves, until they need a lens. */
function wasps(): Person {
  const nine = Array.from(
    { length: 9 },
    (_, k) => wasp([((k % 3) - 1) * 0.42, 1.0 + (Math.floor(k / 3) - 1) * 0.36, 0.1 * ((k * 5) % 4) - 0.15], k, 2.05 + 0.3 * sin(k * 2.4))
  );
  const eye: V3 = [0, 1.35, 0.2];
  const bones: Joint[] = [
    { name: 'base', at: [0, 0, 0] }, { name: 'middle', up: 'base', at: eye }, { name: 'hand_r', up: 'middle', at: eye },
    { name: 'ray', up: 'middle', at: eye }, ...nine.flatMap(w => w.bones)
  ];
  const all = nine.flatMap(w => w.pieces);
  // what their lens does: a cone of light that comes together in one point, a metre long here
  const cone = net(1, 18, (i, j) => {
    const a = (j / 18) * 2 * PI, r = i ? 0.006 : 0.46;
    return add(eye, [cos(a) * r, sin(a) * r, i]);
  }, (i, j) => [i, j / 18], (_p, _i, j) => [cos((j / 18) * 2 * PI), sin((j / 18) * 2 * PI), 0.4], true);
  all.push({ mesh: cone, on: 'ray', surface: 'plaster', color: '#fff3d0', part: PART.beam, vary: 0.2 }, {
    mesh: disc(add(eye, [0, 0, 1]), [0, 0, -1], 0.075, 0.001, 12), on: 'ray', surface: 'plaster', color: '#fff3d0', part: PART.beam,
    vary: 0.8
  });
  all.push({ mesh: disc(eye, [0, 0, 1], 0.5, 0.001, 24), on: 'middle', surface: 'plaster', color: '#fff3d0', part: PART.beam, vary: 0.5 });
  return beast({
    name: 'foe_wasp', kind: 'wasps', bones, pieces: all, face: 'middle', frame: 1.25, room: 0.6, grain: 6, light: '#ffd58a', aoReach: 0.03
  });
}

// ---- a Stillwright ----------------------------------------------------------------------------------------------------------------------
const FELT = ['#aaa5a6', '#8f86ab', '#7a7488', '#5f5a6c'], BAFFLE = '#8a7fae';
/** The larger of two, melted together over a distance k. */
const smax = (a: number, b: number, k: number): number => { const h = max(k - abs(a - b), 0) / k; return max(a, b) + h * h * k * 0.25; };

/** A Stillwright. As big as a cargo pod, and not one hard edge on it: mantles of felt, and a ruff of baffles round a head that is asleep. */
function stillwright(): Person {
  const all: Piece[] = [], layers: Coat[] = [], HEMS = 10, FINS = 11;
  const fin = (k: number): number => 78 + (k * 204) / (FINS - 1); // all the way round, but for the front
  const bones: Joint[] = [
    { name: 'base', at: [0, 0, 0] },
    { name: 'hips', up: 'base', at: [0, 0.45, 0] },
    { name: 'belly', up: 'hips', at: [0, 0.95, 0] },
    { name: 'chest', up: 'belly', at: [0, 1.3, -0.02] },
    { name: 'neck', up: 'chest', at: [0, 1.55, 0.08] },
    { name: 'head', up: 'neck', at: [0, 1.8, 0.3], to: [0, 1.8, 0.85] },
    { name: 'hand_r', up: 'chest', at: [0, 1.5, 1] },
    ...sides((s, n): Joint[] => [
      { name: `arm_${n}`, up: 'chest', at: [0.72 * s, 1.36, 0.16] },
      { name: `fore_${n}`, up: `arm_${n}`, at: [0.93 * s, 0.98, 0.6] },
      { name: `hand_${n}2`, up: `fore_${n}`, at: [0.45 * s, 0.8, 1.06] },
    ]).flat(),
    ...Array.from({ length: FINS }, (_, k): Joint => ({ name: `fin_${k}`, up: 'chest', at: add(about(fin(k), 0.36, 1.68), [0, 0, 0.05]) })),
    ...Array.from({ length: HEMS }, (_, k): Joint => ({ name: `hem_${k}`, up: 'hips', at: about(k * (360 / HEMS), 0.98, 0.3) })),
  ];
  const spine = ['hips', 'belly', 'chest', 'neck'], heights = [0.45, 0.95, 1.3, 1.75];
  /** The trunk bends as one long cushion, and low down it follows the hem that ripples over the ground. */
  const share = (p: V3): Record<string, number> => {
    const y = p[1], out: Record<string, number> = {}, low = ease(0.62, 0.12, y) * ease(0.45, 0.95, hypot(p[0], p[2]));
    const i = clamp(heights.findIndex(h => h > y), 1, 3) | 0,
      k = y >= heights[3] ? 1 : clamp((y - heights[i - 1]) / (heights[i] - heights[i - 1]));
    out[spine[i - 1]] = (1 - k) * (1 - low); out[spine[i]] = k * (1 - low);
    const f = (((Math.atan2(p[0], p[2]) / RAD + 360) % 360) / 360) * HEMS, j = Math.floor(f) % HEMS;
    out[`hem_${j}`] = low * (1 - (f - Math.floor(f))); out[`hem_${(j + 1) % HEMS}`] = low * (f - Math.floor(f));
    return out;
  };
  const core = blend(
    0.34, move(ellipsoid(1.2, 0.34, 1.1), 0, 0.16, 0), move(ellipsoid(1.02, 0.6, 0.9), 0.02, 0.66, -0.03),
    move(ellipsoid(0.76, 0.42, 0.62), -0.02, 1.24, -0.06), limb([0, 1.4, -0.02], [0, 1.72, 0.16], 0.36, 0.28)
  );
  /** One mantle: so thick, down to a hem that is not straight, in folds that grow deeper the further it falls. */
  const mantle = (thick: number, hem: number, folds: number, seed: number, drop = 0): Shape => field((x, y, z) => {
    const d = core.d(x, y, z);
    if (d > 0.5) return d - 0.35;
    const a = Math.atan2(x, z), low = hem + 0.075 * sin(a * 2 + seed) + 0.05 * sin(a * 5 + seed * 2.3) - drop * cos(a),
      t = ease(low + 0.75, low, y);
    const wave = sin(a * folds + 1.4 * sin(a * 2 + seed) + seed * 4) * 0.62 + sin(a * folds * 1.7 + seed * 3 + y * 1.1) * 0.38,
      fold = 0.115 * t * wave * (0.7 + 0.3 * abs(wave));
    return smax(d - thick * (1 + 0.4 * t) - fold - 0.012 * noise(x * 3, y * 3, z * 3), low - y, 0.1) * 0.62;
  }, [0, 1, 0, 1.75]);
  const felt = (shape: Shape, color: string, tris: number, res = 0.04): Coat => ({
    shape: dye(shape, 'cloth', color, { slot: PART.skin, vary: 0.14 }), share, tris, res
  });
  layers.push(
    felt(mantle(0.16, 1.02, 8, 1.2, -0.07), FELT[0], 1500, 0.034), felt(mantle(0.085, 0.56, 10, 2.9, 0.04), FELT[1], 1400),
    felt(mantle(0.025, 0.17, 13, 4.4, 0.02), FELT[2], 1200)
  );
  // what is under all that, down to the ground: it does not so much stand as lie
  const under = field((x, y, z) => {
    const a = Math.atan2(x, z), d = core.d(x, max(0.12, y), z);
    return smax(d + 0.02 - 0.045 * sin(a * 15 + 2 * sin(a * 3)), -y, 0.06) * 0.7;
  }, [0, 0.8, 0, 1.7]);
  layers.push(felt(under, FELT[3], 800, 0.045));

  // a plug inside the neck, so that nobody looks into an empty cushion when the head sinks forward
  all.push({
    mesh: sweep({ path: [[0, 1.2, -0.06], [0, 1.5, 0.0], [0, 1.74, 0.14]], wide: [0.5, 0.4, 0.3], deep: [0.44, 0.36, 0.28] }).mesh(4, 12),
    by: ['chest', 'neck'], soft: 0.15, surface: 'cloth', color: FELT[2], part: PART.skin, vary: 0.5
  });
  // the head: muffled in thick bands of felt, wound crosswise like a scarf. There is no face. When it speaks a light comes through them:
  // the shader knows where, from the numbers of the third band
  const heart: V3 = [0, 1.86, 0.42],
    lobe = blend(
      0.16, move(ellipsoid(0.43, 0.3, 0.36), 0, 1.92, 0.4), move(ellipsoid(0.37, 0.26, 0.34), 0, 1.74, 0.46),
      move(ellipsoid(0.32, 0.3, 0.32), 0, 1.7, 0.16)
    );
  const winds = [
    [-0.24, 0.17, 24, -16, 0.03, '#8d84a6'], [-0.1, 0.135, 20, 21, 0.052, '#bdb7ba'], [0.04, 0.115, 12, -23, 0.074, '#aca1bf'],
    [0.13, 0.1, 6, 17, 0.056, '#c6c0c2'], [0.3, 0.2, -4, -5, 0.028, '#9d92b4']
  ] as [at: number, half: number, bow: number, side: number, thick: number, color: string][];
  const bands = winds.map(([at, half, bow, side, thick, color]) => {
    const n = unit([sin(side * RAD), cos(bow * RAD), sin(bow * RAD)]), shape = field((x, y, z) => {
      const h = (x - heart[0]) * n[0] + (y - heart[1]) * n[1] + (z - heart[2]) * n[2] - at, d = lobe.d(x, y, z);
      return smax(d - thick - 0.008 * sin(h * 52 + x * 4), abs(h) - half, 0.075) * 0.8; // a few soft creases along every band
    }, [lobe.b[0], lobe.b[1], lobe.b[2], lobe.b[3] + 0.12]);
    return dye(shape, 'cloth', color, { slot: PART.skin, vary: 0.1 });
  });
  layers.push({
    shape: blend(0.018, dye(inflate(lobe, 0.026), 'cloth', '#a79fb4', { slot: PART.skin }), ...bands), by: ['neck', 'head'], soft: 0.16,
    tris: 2100, res: 0.021
  });

  // sleeves without hands, one laid over the other
  sides((s, n) => {
    const over = s > 0 ? 0.07 : -0.07, sleeve = sweep({
      path: [
        [0.5 * s, 1.44, 0.02], [0.82 * s, 1.28, 0.24], [0.96 * s, 0.98, 0.58], [0.74 * s, 0.8, 0.93], [0.36 * s, 0.82 + over, 1.1 + over],
        [0.02 * s, 0.86 + over * 1.3, 1.12 + over * 1.2]
      ],
      wide: [0.17, 0.2, 0.205, 0.18, 0.2, 0.14], deep: [0.17, 0.2, 0.19, 0.17, 0.185, 0.13], face: [0, 0.3, 1], ends: [0.6, 0.9],
    });
    const creased = field((x, y, z) => { // cloth gathers inside the elbow, and where the end is tucked in
      const d = sleeve.d(x, y, z);
      if (d > 0.12) return d - 0.03;
      const t = sleeve.t(x, y, z), deep = 0.02 * Math.exp(-(((t - 0.42) / 0.13) ** 2)) + 0.006 * ease(0.62, 0.8, t);
      return (d - deep * sin(t * 62 + 2.2 * noise(x * 4, y * 4, z * 4) + s) - 0.012 * noise(x * 6, y * 6, z * 6)) * 0.72;
    }, [sleeve.b[0], sleeve.b[1], sleeve.b[2], sleeve.b[3] + 0.05]);
    layers.push({
      shape: dye(creased, 'cloth', s > 0 ? '#a49cb0' : '#978db0', { slot: PART.skin, vary: 0.12 }),
      by: [`arm_${n}`, `fore_${n}`, `hand_${n}2`], soft: 0.2, tris: 950, res: 0.028
    });
  });

  // the ruff: thick soft baffles that swallow sound, standing behind the head like the back of a chair. They rise when it listens
  for (let k = 0; k < FINS; k++) for (const row of [0, 1]) {
    if (row && k > FINS - 2) continue;
    const a = fin(k) + row * 10.2, mid = abs(k + row * 0.5 - (FINS - 1) / 2) / ((FINS - 1) / 2),
      tall = (0.86 - 0.36 * mid ** 1.6) * (row ? 0.74 : 1), r = 0.33 + row * 0.13;
    const at = (d: number, y: number): V3 => add(about(a, r + d, y), [0, 0, 0.05]), s = sweep({
      path: [at(0, 1.58), at(0.05, 1.58 + tall * 0.42), at(0.13, 1.58 + tall * 0.8), at(0.25, 1.58 + tall)], face: about(a, -1, 0.3),
      wide: [0.075, 0.125, 0.145, 0.085], deep: [0.055, 0.07, 0.066, 0.04], ends: [0.5, 0.9],
    });
    all.push({ mesh: s.mesh(6, 9), shape: s, on: `fin_${k}`, surface: 'cloth', color: row ? '#7b7096' : BAFFLE, part: PART.skin, more: 0.5, vary: (k + 1) / 13, dress: (m, q) => {
      tint(m, row ? '#a79bbb' : '#cfc3d8', 0.8 * ease(0.5, 1, q.a));
      tint(m, '#4b4261', ease(0.42, 0, q.a));
    } });
  }
  // some of their dampers, kept where one would keep buttons
  for (const [deg, y, r] of [[-58, 0.4, 0.15], [-40, 0.3, 0.09], [-76, 0.32, 0.075], [62, 0.42, 0.12], [47, 0.27, 0.07]]) {
    const from = about(deg, 2, y), way = about(deg, -1, 0),
      outer = blend(0.05, mantle(0.085, 0.56, 10, 2.9, 0.04), mantle(0.025, 0.17, 13, 4.4, 0.02)), at = touch(outer, from, way, 0.0),
      out = outward(outer, at, 0.05);
    const button: [number, number][] = [
      [r * 0.8, -0.03], [r, -0.005], [r * 1.02, 0.018], [r * 0.93, 0.036], [r * 0.6, 0.043], [r * 0.5, 0.034], [0.001, 0.032]
    ];
    all.push({ mesh: turned(button, at, out, 18), share, surface: 'cloth', color: '#57506a', part: PART.skin, vary: 0.9 });
  }
  return beast({
    name: 'folk_stillwright', kind: 'stillwright', bones, pieces: all, layers, face: 'head', frame: 1.75, room: 1.35, grain: 1.5,
    light: '#8f6fe0', aoReach: 0.3, wear: 0.3
  });
}

// ---- the Palimpsest ---------------------------------------------------------------------------------------------------------------------
/** The Palimpsest, or as much of it as has risen to talk. The prints in it are drawn, and slowly changed, by the shader. */
function palimpsest(): Person {
  const all: Piece[] = [], layers: Coat[] = [];
  const back: V3[] = [
    [0, -0.2, -0.12], [0.03, 0.3, -0.1], [0.07, 0.76, -0.08], [0.06, 1.2, -0.03], [-0.01, 1.56, 0.06], [-0.08, 1.84, 0.17],
    [-0.13, 2.02, 0.29]
  ];
  const bones: Joint[] = [
    { name: 'base', at: [0, 0, 0] },
    { name: 'root', up: 'base', at: [0, 0, -0.1] },
    ...back.slice(1, 6).map((at, k): Joint => ({ name: `rise_${k + 1}`, up: k ? `rise_${k}` : 'root', at })),
    { name: 'arm_1', up: 'rise_2', at: [-0.3, 0.88, 0.05] },
    { name: 'arm_2', up: 'arm_1', at: [-0.78, 0.98, 0.42] },
    { name: 'palm', up: 'arm_2', at: [-0.8, 1.14, 0.76] },
    { name: 'fingers', up: 'palm', at: [-0.775, 1.36, 0.86] },
    { name: 'hand_r', up: 'palm', at: [-0.8, 1.2, 0.85] },
  ];
  const moss = (m: Mat, s: Spot): void => { // what grows where: lichens in patches, dead brown low down, fresh green along the top
    const [x, y, z] = s.p, a = fbm(x * 2.3 + 3, y * 2.3, z * 2.3, 3), b = fbm(x * 3.7, y * 3.7 + 8, z * 3.7, 3);
    tint(m, '#7d9283', 0.8 * ease(0.12, 0.34, a));
    tint(m, '#75452c', 0.7 * ease(0.2, 0.36, b) * ease(0.05, -0.1, a));
    tint(m, '#8d7c3c', 0.6 * ease(0.2, 0.36, -b));
    tint(m, '#241c14', 0.8 * ease(0.5, 0.0, y));
    tint(m, '#6d8238', 0.45 * ease(0.2, 0.9, s.n[1]));
    shade(m, 0.6 + 0.4 * s.open);
  };
  // the body: one swell of ground that has stood up and is bowing. Its two numbers tell the shader where on it a print goes
  const swell = sweep({
    path: back, wide: [1.08, 0.88, 0.75, 0.68, 0.59, 0.47, 0.31], deep: [0.9, 0.62, 0.48, 0.42, 0.37, 0.31, 0.22], face: [0, 0, 1],
    ends: [0, 0.85], steps: 40
  });
  const lumps = (p: V3): V3 => {
    const n = unit([p[0], 0.25, p[2] + 0.05]),
      k = 0.075 * fbm(p[0] * 2.4, p[1] * 2.4, p[2] * 2.4 + 6, 3) + 0.03 * noise(p[0] * 7, p[1] * 7, p[2] * 7);
    return add(p, n, k * ease(-0.05, 0.3, p[1] + 0.05));
  };
  const spine = ['root', ...[1, 2, 3, 4, 5].map(k => `rise_${k}`)];
  all.push({
    mesh: moved(swell.mesh(34, 40), lumps), shape: swell, by: spine, soft: 0.22, surface: 'moss', color: '#414f2b', part: PART.skin,
    more: 1, vary: 0.4, dress: moss
  });

  // where it comes out of the ground it takes the ground along, in tongues that run out over it
  const turf = field((x, y, z) => {
    const a = Math.atan2(x, (z + 0.08) / 0.88), r = hypot(x, (z + 0.08) / 0.88),
      run = 1.12 + 0.2 * sin(a * 3 + 1) + 0.13 * sin(a * 7 + 2.2) + 0.07 * sin(a * 13), k = clamp((run - r) / 0.62);
    const top = 0.27 * k * k * (3 - 2 * k) + 0.05 * k * fbm(x * 5, 2, z * 5, 3) + 0.02 * noise(x * 13, 1, z * 13) * k;
    return max(smax(y - top, r - run, 0.05) * 0.6, -0.1 - y);
  }, [0, 0.1, -0.08, 1.7]);
  layers.push({ shape: tinted(dye(turf, 'moss', '#3d4a29', { slot: PART.skin, vary: 0.25 }), (x, y, z, o) => {
    tint(o, '#241c14', 0.85 * ease(0.1, 0.0, y));
    tint(o, '#7d9283', 0.6 * ease(0.15, 0.35, fbm(x * 2.6, y, z * 2.6 + 9, 3)) * ease(0.04, 0.12, y));
  }), on: 'root', tris: 1300, res: 0.038 });
  for (let k = 0; k < 9; k++) {
    const at = about(k * 41 + 20, 1.1 + 0.16 * sin(k * 5), 0.03, 0.9);
    all.push({
      mesh: pebble([at[0], 0.025, at[2] - 0.08], 0.045 + 0.035 * sin(k * 3.3) ** 2, k + 11), on: 'root', surface: 'rock', color: '#6b675f'
    });
  }

  // a hand: not its own, but it has held so many
  const wrist: V3 = [-0.78, 0.98, 0.42], palmAt: V3 = [-0.8, 1.2, 0.82], up = unit([0.05, 1, 0.38]), wide = unit([1, -0.02, 0.05]);
  const f = (x: number, y: number, out = 0): V3 => add(add(add(palmAt, wide, x), up, y), unit(cross3(wide, up)), out);
  const digits: Shape[] = [[-0.115, 0.2, 0.17], [-0.04, 0.225, 0.2], [0.04, 0.22, 0.19], [0.112, 0.185, 0.15]].map(
    ([x, y, l]) => limb(f(x * 0.86, 0.08), f(x * 1.25, y + l * 0.62, 0.03), 0.056, 0.045)
  );
  const arm = blend(
    0.09, tube([[-0.3, 0.86, 0.02], [-0.5, 0.92, 0.2], wrist, f(0, -0.09)], [0.26, 0.185, 0.115, 0.095], 0.08),
    put(ellipsoid(0.15, 0.16, 0.07), palmAt, cross3(wide, up), up)
  );
  const hand = lumpy(
    blend(0.035, arm, ...digits, tube([f(0.09, -0.05), f(0.21, 0.02, 0.02), f(0.245, 0.11, 0.05)], [0.058, 0.053, 0.044], 0.03)), 0.022, 8
  );
  layers.push({ shape: tinted(dye(hand, 'moss', '#4a5a30', { slot: PART.skin, vary: 0.2 }), (x, y, z, o) => {
    const a = fbm(x * 4.3 + 3, y * 4.3, z * 4.3, 2);
    tint(o, '#7d9283', 0.75 * ease(0.1, 0.3, a));
    tint(o, '#8d7c3c', 0.6 * ease(0.14, 0.34, -a));
  }), share: q => {
    const h = (q[0] - palmAt[0]) * up[0] + (q[1] - palmAt[1]) * up[1] + (q[2] - palmAt[2]) * up[2],
      fore = ease(-0.44, -0.72, q[0]) * ease(-0.05, 0.4, q[2]), p2 = ease(-0.24, -0.08, h) * ease(0.5, 0.68, q[2]),
      tips = ease(0.06, 0.16, h) * p2, own = ease(-0.12, -0.36, q[0]);
    return {
      rise_2: 1 - own, arm_1: own * (1 - fore), arm_2: own * fore * (1 - p2), palm: own * fore * (p2 - tips), fingers: own * fore * tips
    };
  }, tris: 1500, res: 0.022, whole: true });

  // small red stalks with their lamps, on whatever has been left in peace long enough
  for (let k = 0; k < 46; k++) {
    const t = 0.3 + 0.66 * ((k * 0.618) % 1), a = (k * 137.5) % 360, u = cos(a * RAD), side = sin(a * RAD) > 0 ? 1 : -1;
    if (side > 0 && t < 0.9) continue; // not over the prints in front
    const p = lumps(swell.on(t, u, side)), out = unit(add(swell.out(t, u, side), [0, 0.9, 0])), l = 0.1 + 0.07 * sin(k * 2.2) ** 2,
      on = `rise_${clamp(Math.round(t * 6), 1, 5)}`;
    const stalk = sweep({
      path: [add(p, out, -0.02), add(p, out, l * 0.6), add(add(p, out, l), [0.012 * sin(k), 0, 0.02])], wide: [0.0045, 0.0036, 0.003],
      deep: [0.0045, 0.0036, 0.003], ends: [0, 0]
    });
    all.push({ mesh: stalk.mesh(2, 3), on, surface: 'leaf', color: '#9c3a26', vary: (k % 9) / 9, more: 0.5 }, {
      mesh: pebble(add(add(p, out, l + 0.01), [0.012 * sin(k), 0, 0.02]), 0.0125, k), on, surface: 'skin',
      color: k % 4 ? '#d98b3a' : '#e9c05c', vary: (k % 9) / 9, more: 0.5
    });
  }

  // things it was given, or that were lost, and that it has not let go of: a child's wooden shoe, a cog, a cup, a splinter of a gate
  const ground = (deg: number, r: number, y: number): V3 => { const p = about(deg, r, y, 0.88); return [p[0], p[1], p[2] - 0.08]; };
  const clog = cut(
    blend(
      0.03, move(ellipsoid(0.062, 0.045, 0.1), 0, 0, 0.02), move(ellipsoid(0.056, 0.05, 0.062), 0, 0.006, -0.075),
      limb([0, -0.004, 0.09], [0, 0.05, 0.155], 0.032, 0.012), move(ellipsoid(0.05, 0.016, 0.13), 0, -0.036, 0)
    ),
    move(ellipsoid(0.042, 0.06, 0.062), 0, 0.05, -0.062), 0.008
  );
  layers.push({
    shape: put(dye(clog, 'planks', '#c1935c', { vary: 0.12 }), ground(24, 0.92, 0.2), unit([0.75, 0.12, 0.62]), unit([-0.2, 1, 0.25])),
    on: 'root', tris: 420, res: 0.009
  });
  const cog = ground(-22, 0.86, 0.24), tilt = unit([-0.25, 0.75, 0.6]),
    teeth: [number, number][] = [[0.034, -0.014], [0.088, -0.014], [0.088, 0.014], [0.034, 0.014], [0.034, -0.014]];
  all.push(bare(turned(teeth, cog, tilt, 18), 'root', '#7b4a2e'), ...Array.from({ length: 9 }, (_, k): Piece => {
    const x = unit(cross3(tilt, [0, 0, 1])), y = cross3(tilt, x), a = (k / 9) * 2 * PI,
      dir = add([x[0] * cos(a), x[1] * cos(a), x[2] * cos(a)], y, sin(a));
    return bare(crate(add(cog, dir, 0.096), [0.014, 0.012, 0.015], dir, tilt), 'root', '#7b4a2e');
  }));
  all.push({
    mesh: turned(
      [[0.034, 0], [0.041, 0.005], [0.046, 0.082], [0.041, 0.084], [0.035, 0.012], [0.001, 0.01]], ground(-62, 0.98, 0.13),
      unit([-0.8, 0.45, 0.5]), 14
    ),
    on: 'root', surface: 'plaster', color: '#d3ccba', dress: (m, q) => tint(m, '#a83a30', q.a > 0.74 && q.a < 0.9 ? 0.9 : 0)
  });
  const from7 = ground(58, 0.98, 0.1),
    splinter = sweep({
      path: [from7, add(from7, [0.05, 0.13, 0.03]), add(from7, [0.13, 0.27, 0.02])], wide: [0.045, 0.042, 0.008],
      deep: [0.018, 0.018, 0.006], face: [0.5, -0.1, 1], edge: 0.006, keel: 0.004
    });
  all.push(
    ...blade(splinter, 'root', { alloy: DARK, n: 6, m: 4, lit: [{ u: 0.1, from: 0.12, to: 0.94, r: 0.0055, a: 0.2, b: 0.6, n: 6 }] })
  );

  return beast({
    name: 'folk_moss', kind: 'moss', bones, pieces: all, layers, face: 'rise_4', frame: 1.55, room: 1.05, grain: 1.7, light: '#ffcf7a',
    aoReach: 0.22
  });
}

export const models: Person[] = [custodian(), vesper(), sentry(), leech(), crab(), grazer(), wasps(), stillwright(), palimpsest()];
