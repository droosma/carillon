// Single landmarks that stand on a world tile: what the Unsigned left, what fell or grew here, our own outposts, the seats of
// the five powers and the small markers they leave on worlds they claim. Fronts face +z. Foundations run well below y = 0, so
// that they sit well on a slope. Every builder has a design language of its own: see docs/ART.md.
//
// The large ones stand on the hexagon behind the gate, in the background of every landing. The outpost, the beacon and the markers
// stand next to the gate itself, as close to the camera as the team: those have to hold up when one looks at them as at a person.
// What the places look like comes from the scenes that happen there, in src/content/scenes/owners.ts.
import {
  add, around, between, bronze, clamp, cross, curve, dice, ease, glowing, inset, type Kit, lamplight, like, list, mix, ngon,
  paintwork, rect, slack, steel, structure, stuff, sub, unit, type Stuff, type V2,
} from '../structure.ts';
import type { Model } from '../mesher.ts';
import { Mesh, rough, stone, moved, turned, type Plane } from '../nature.ts';
import { blend, box, cut, ellipsoid, field, move, noise, paint, union, type Mat, type Shape, type V3 } from '../sdf.ts';
import { BLADES, bladeAt, edges, OPENING, REACH } from '../../../src/view/gate-shape.ts';

const { abs, cos, floor, max, min, PI, sin } = Math;

// ---- for all of them ---------------------------------------------------------------------------------------
/** A box to carry things in: a body, a lid, corners that have been dropped, and a catch. */
function crate(k: Kit, w: number, h: number, d: number, side: Stuff, lid: Stuff): void {
  k.block(w, h * 0.72, d, side, { bevel: 0.0018, corner: 0.0025 });
  k.at(0, h * 0.7, 0).block(w + 0.003, h * 0.3, d + 0.003, lid, { bevel: 0.0022, corner: 0.003 });
  k.at(0, h * 0.66, d / 2).plate(rect(w * 0.2, h * 0.2), 0.003, like(side, { rgb: [0.2, 0.22, 0.24] }), { bevel: 0.0008 });
}
/** Broken rock: flat faces with worn edges. Places are [x, y, z, how large, turned]. */
function rocks(k: Kit, places: number[][], colors: [string, string], o: { flat?: number; block?: boolean; seed?: number } = {}): void {
  const m = new Mesh(),
    [face, edge] = colors.map(c => stuff('slate', c).rgb);
  places.forEach(([x, y, z, r, a = 0], i) => {
    const s = i + (o.seed ?? 1) * 7,
      p: Plane[] = turned(
        rough({ size: [r, r * (o.flat ?? 0.75), r * 0.8], seed: s, sides: 9, block: o.block }),
        unit([dice(s, 1) - 0.5, 2.4, dice(s, 2) - 0.5]),
        a,
      );
    stone(m, moved(p, k.where([x, y, z])), min(0.0042, r * 0.07), (at, n, worn) => {
      const light = 1 + 0.16 * noise(at[0] * 19 + s, at[1] * 19, at[2] * 19) + 0.12 * n[1];
      return { on: 'slate', rgb: (worn ? edge : face).map(v => clamp(v * light)) as V3, glow: 0.035 * clamp(n[2] + 0.2) };
    });
  });
  k.mesh(m);
}

// ---- the Unsigned: near-black alloy drawn out in long curves, and thin lines of light -----------------------
const ALLOY = bronze('#55655f', { bare: '#b0794f', worn: 0.75, dirty: 0.15, vary: 0.02, also: ['concrete', 0.4] }),
  GREEN = like(ALLOY, { rgb: [0.16, 0.36, 0.32] }),
  DARK = like(ALLOY, { rgb: [0.17, 0.2, 0.2] });
const LINE = glowing('#5fe0d2', 0.62),
  CELL = glowing('#a2fbec', 0.74),
  DIM = glowing('#3c9c92', 0.36);
/** A place on a wheel: `t` along a blade (0 tail, 1 tip), `u` across it (-1 inside, 1 outside), `lift` above its face. `side` is 1 in front, -1 behind. */
function onBlade(k: number, t: number, u: number, side: number, lift = 0): V3 {
  const [a, b] = edges(clamp(t)),
    r = (a + b) / 2 + (u * (b - a)) / 2,
    angle = bladeAt(k) - (2 * t - 1) * REACH,
    deep = 0.024 + 0.036 * sin(PI * clamp(t) ** 0.9);
  const z =
    -0.034 + 0.068 * t + side * (deep * (1 - 0.5 * abs(u) ** 2.6) + 0.01 * ease(0.45, 0, abs(u)) * sin(PI * clamp(t)) + lift);
  return [cos(angle) * r, sin(angle) * r, z];
}
/** One blade of a wheel, or a piece of one. Its line of light lies in a groove on the inner side; torn ends are ragged. */
function blade(
  k: Kit,
  n: number,
  o: { from?: number; to?: number; torn?: number; line?: boolean; cell?: boolean; steps?: number } = {},
): void {
  const { from = 0, to = 1, torn = 0 } = o,
    steps = o.steps ?? Math.max(3, Math.round((to - from) * 13)),
    across = [-1, -0.72, -0.44, 0, 0.5, 1];
  const ring = (i: number): V3[] => {
    const rag = (j: number): number => (torn && (i === 0 ? from > 0 : i === steps && to < 1) ? torn * (dice(j, n, i) - 0.5) : 0),
      t = (j: number): number => mix(from, to, i / steps) + rag(j);
    return [
      ...across.map((u, j) => onBlade(n, t(j), u, 1)),
      ...[1, 0.3, -0.4, -1].map((u, j) => onBlade(n, t(5 - j), u, -1, j === 0 || j === 3 ? -0.004 : 0)),
    ];
  };
  const patina = (i: number, j: number): number =>
    clamp(0.35 + 0.9 * noise(i * 0.9 + n * 7, j * 1.7, from * 9) + (j === 1 ? 0.5 : 0) - (j === 3 ? 0.3 : 0));
  k.loft(list(steps + 1, ring), (_b, j) => (j === 1 ? DARK : ALLOY), {
    crease: 38,
    start: true,
    end: true,
    out: true,
    into: GREEN,
    part: patina,
    worn: (_b, j) => j === 5 || j === 9,
  });
  if (o.line !== false)
    for (const side of [1, -1]) {
      const a = max(from, 0.05),
        b = min(to, 0.95),
        m = Math.max(2, Math.round((b - a) * 12));
      k.tube(
        list(m + 1, i => onBlade(n, mix(a, b, i / m), -0.58, side, 0.004)),
        list(m + 1, i => 0.0058 * (0.55 + 0.45 * sin(PI * mix(a, b, i / m)))),
        3,
        LINE,
        { crease: 80 },
      );
    }
  if (o.cell !== false) {
    const shape = [[0.37, 0.04], [0.42, 0.2], [0.5, 0.27], [0.58, 0.2], [0.63, 0.04]];
    k.loft(
      shape
        .map(([t, w]) => [onBlade(n, t, 0.05 - w, 1, -0.004), onBlade(n, t, 0.05, 1, 0.009), onBlade(n, t, 0.05 + w, 1, -0.004)])
        .reverse(),
      CELL,
      { open: true, crease: 50 },
    );
  }
}

// ---- a great gate -------------------------------------------------------------------------------------------
// Statement: one circle, as high as a tower, standing free against the sky. Six of its seven blades are whole. The seventh broke long ago;
// its pieces hang where they were, on a line of light that never went out. Where it broke, the metal is growing back, as needles, and all
// of them lean towards the same empty place overhead.
const BIG = 0.7,
  HUB = 0.302,
  /** The one that broke: up on the left. */ TORN = 6;
function greatGate(k: Kit): void {
  const w = k.at(0, HUB, 0, 0, 0, 0, BIG);
  for (let n = 0; n < BLADES; n++) if (n !== TORN) blade(w, n);
  blade(w, TORN, { to: 0.25, torn: 0.07, line: false, cell: false });
  const piece = (from: number, to: number, away: number, roll: number, z: number): void => {
    const a = bladeAt(TORN) - (from + to - 1) * REACH,
      r = OPENING.r + 0.05,
      at: V3 = [cos(a) * r, sin(a) * r, 0];
    blade(w.at(at[0] + cos(a) * away, at[1] + sin(a) * away, z, roll * 1.4, roll * 0.5, roll).at(-at[0], -at[1], 0), TORN, {
      from,
      to,
      torn: 0.05,
      line: false,
      cell: false,
    });
  };
  piece(0.32, 0.47, 0.024, 5, 0.012);
  piece(0.53, 0.7, 0.042, -7, -0.014);
  piece(0.76, 0.9, 0.03, 11, 0.02);
  for (const side of [1, -1])
    w.tube(list(13, i => onBlade(TORN, mix(0.05, 0.95, i / 12), -0.58, side, 0.004)), 0.005, 3, side > 0 ? CELL : LINE, { crease: 80 });
  w.tube(list(7, i => onBlade(TORN, mix(0.38, 0.62, i / 6), 0.1, 1, 0.012)), list(7, i => 0.012 * sin((PI * (i + 0.4)) / 6.8)), 5, CELL);
  // needles of its own metal
  const goal: V3 = [0.02, 0.98, 0.0],
    needle = (t: number, u: number, side: number, l: number): void => {
      const p = w.where(onBlade(TORN, t, u, side, -0.008)),
        way = unit(sub(goal, p));
      k.tube([p, add(p, way, l * 0.5), add(p, way, l)], [0.0032, 0.0024, 0.0004], 3, like(ALLOY, { rgb: [0.72, 0.62, 0.5], dirty: 0 }));
    };
  for (let i = 0; i < 15; i++)
    needle(
      [0.2, 0.235, 0.33, 0.37, 0.44, 0.56, 0.6, 0.68, 0.79, 0.86][i % 10] + 0.02 * dice(i, 1),
      dice(i, 2) * 1.7 - 0.8,
      i % 3 ? 1 : -1,
      0.04 + 0.045 * dice(i, 3),
    );
  // the floor they made for it: rings that run out from its foot like waves, half gone. Seen from above they say how large it is
  const arc = (r0: number, r1: number, y: number, from: number, to: number, of: Stuff): void => {
    const n = Math.max(3, Math.round((to - from) / 13));
    k.round(
      [[r1 + 0.012, -0.06], [r1 + 0.004, y - 0.004], [r1, y], [r0, y], [r0 - 0.004, y - 0.004], [r0 - 0.006, -0.06]],
      n,
      b => (b === 1 || b === 3 ? like(of, { rgb: of.rgb.map(v => v * 1.35) as V3 }) : of),
      { from, to, crease: 25 },
    );
    for (const [a, s] of [[from, 1], [to, -1]]) {
      const p = [[r1 + 0.012, -0.06], [r1, y], [r0, y], [r0 - 0.006, -0.06]].map(([r, h]): V3 => around(a, r, h));
      k.face(s > 0 ? p : p.reverse(), of);
    }
  };
  const FLOOR = stuff('concrete', '#4b5553', { bare: '#8d8f86', worn: 0.5, dirty: 0.7 });
  arc(0.05, 0.155, 0.03, -78, 78, FLOOR);
  arc(0.05, 0.155, 0.03, 104, 256, FLOOR);
  arc(0.18, 0.245, 0.02, -64, 22, FLOOR);
  arc(0.18, 0.245, 0.02, 34, 71, FLOOR);
  arc(0.18, 0.245, 0.016, 118, 236, FLOOR);
  arc(0.27, 0.33, 0.012, -38, 8, FLOOR);
  arc(0.27, 0.33, 0.01, 24, 58, FLOOR);
  arc(0.27, 0.33, 0.01, 142, 205, FLOOR);
  for (const [r, y, from, to] of [[0.168, 0.022, -76, 72], [0.168, 0.022, 106, 250], [0.258, 0.012, -60, 20]]) {
    const n = Math.round((to - from) / 13);
    k.round([[r + 0.0035, y], [r, y + 0.003], [r - 0.0035, y]], n, DIM, { from, to, crease: 80 });
  }
  // rock that it pushed up when it settled, and what is left of the broken blade
  rocks(
    k,
    [
      [0.325, 0.0, -0.02, 0.062, 20], [0.385, -0.01, 0.055, 0.038, 60], [0.36, -0.01, -0.11, 0.045, 100],
      [-0.315, -0.005, -0.03, 0.056, 200], [-0.375, -0.01, 0.045, 0.04, 40], [-0.33, -0.01, -0.12, 0.044, 150],
      [-0.24, 0.0, 0.17, 0.028, 80], [0.26, -0.002, 0.2, 0.024, 10], [0.12, 0.0, -0.27, 0.034, 300], [-0.12, 0.012, 0.205, 0.016, 33],
    ],
    ['#6f6b68', '#a19b92'],
  );
  const shard = k.at(-0.215, 0.03, 0.095, 40, 8, 74, 0.62);
  blade(shard.at(...(onBlade(4, 0.5, 0, 0).map(v => -v) as V3)), 4, {
    from: 0.4,
    to: 0.58,
    torn: 0.06,
    line: false,
    cell: false,
  });
  // somebody has been up there since, with a rope
  const top = w.where(onBlade(1, 0.62, 0.2, 1, 0.012)),
    low: V3 = [top[0] + 0.012, 0.034, 0.075],
    CORD = paintwork('#c9a05e', { worn: 0 }),
    RUNG = paintwork('#d8702c');
  for (const s of [-0.009, 0.009])
    k.tube(
      [
        [top[0] + s, top[1], top[2]],
        between([top[0] + s, top[1], top[2]], [low[0] + s, low[1], low[2]], 0.5),
        [low[0] + s, low[1], low[2]],
      ],
      0.0016,
      3,
      CORD,
    );
  for (let i = 1; i < 13; i++) {
    const p = between(top, low, i / 13);
    k.bar([p[0] - 0.011, p[1], p[2]], [p[0] + 0.011, p[1], p[2]], 0.003, 0.003, RUNG);
  }
}

// ---- a sealed vault -----------------------------------------------------------------------------------------
// Statement: a dark hill of alloy with one round door in it, as thick as a house, and five blades that close over the door like fingers over
// a palm. The welds are on the inside; they have come through at the edges. At the height of your face there is a window as big as a hand.
// Behind it is light. Above the door is the place where a name was, before somebody burned it away.
const WELD = bronze('#8d7a5e', { bare: '#e8c08c', worn: 1 }),
  BURNT = stuff('concrete', '#9a9188', { worn: 0, dirty: 0 }),
  SCORCH = stuff('slate', '#34312f', { worn: 0, dirty: 0 });
function vault(k: Kit): void {
  // the hill: five long folds that lie over each other, half under the ground
  const folds = 5,
    rise = 0.4,
    lines = 9,
    slices = 40,
    face = 0.2,
    HIGH = 0.152;
  const hill = (i: number, j: number): V3 => {
    const v = i / lines,
      a = (j / slices + v * 0.12 - 0.08) * PI * 2,
      fold = ((j % (slices / folds)) / (slices / folds - 1)) ** 1.5; // each fold swells slowly and drops at once on the next
    const r = (0.325 + 0.034 * fold) * cos(v * PI * 0.5) ** 0.58,
      y = rise * sin(v * PI * 0.5) ** 1.05 * (1 + 0.05 * fold * (1 - v)) - 0.06 * (1 - v) ** 3;
    return [sin(a) * r * 1.06, y, min(cos(a) * r * 0.94, face)];
  };
  k.loft(
    list(lines, i => list(slices, j => hill(i, j))),
    ALLOY,
    { crease: 30, end: true, into: GREEN, part: (i, j) => clamp(0.45 + 0.9 * noise(i * 0.8, j * 0.5, 3)) },
  );
  // the door lies in the front of it, thicker than anybody has measured
  const door = k.at(0, HIGH, face - 0.008, 0, 86);
  door.round(
    [
      [0.178, 0], [0.178, 0.018], [0.168, 0.024], [0.152, 0.024], [0.148, 0.017], [0.14, 0.017], [0.136, 0.025], [0.098, 0.035],
      [0.05, 0.04], [0, 0.041],
    ],
    28,
    b => (b < 4 ? DARK : b === 4 ? WELD : ALLOY),
    { crease: 24, into: BURNT, part: (b, j) => (b > 5 ? 0.22 * dice(b, j) : 0) },
  );
  // welds that have come through: lumps along the seam
  for (let i = 0; i < 26; i++) {
    const a = i * 13.8,
      r = 0.1445 + 0.002 * dice(i, 1);
    door.at(...around(a, r, 0.0165), a).ball(0.0052 + 0.003 * dice(i, 2), WELD, 5, 2, 0.8);
  }
  for (const n of [0, 1, 2, 3, 4]) {
    // fingers: from the rim to past the middle
    const a = 26 + n * 72,
      at = (r: number, y: number, turn: number): V3 => around(a + turn, r, y),
      path = [
        at(0.17, -0.16, 16), at(0.212, -0.07, 12), at(0.216, -0.004, 6), at(0.182, 0.038, -2), at(0.132, 0.053, -14),
        at(0.084, 0.055, -34), at(0.052, 0.05, -66),
      ],
      w = [0.03, 0.04, 0.041, 0.034, 0.026, 0.017, 0.005],
      h = [0.024, 0.034, 0.028, 0.022, 0.017, 0.012, 0.005],
      last = w.length - 1;
    const c = curve(path, 2),
      rings = c.map((p, i) => {
        const q = i / 2,
          lo = floor(q),
          f = q - lo,
          wide = mix(w[lo], w[min(last, lo + 1)], f),
          tall = mix(h[lo], h[min(last, lo + 1)], f),
          way = unit(sub(c[min(c.length - 1, i + 1)], c[max(0, i - 1)])),
          up: V3 = [0, 1, 0],
          side = unit([way[2], 0, -way[0]]);
        return [
          [-1, -0.6], [-0.9, 0.35], [-0.3, 0.9], [0.25, 1], [0.95, 0.3], [1, -0.6],
        ].map(([x, y]) => add(add(p, side, x * wide), up, y * tall));
      });
    door.loft(rings, ALLOY, {
      crease: 40,
      start: true,
      end: true,
      out: true,
      into: GREEN,
      part: (i, j) => clamp(0.3 + 0.8 * noise(i, j, n * 5)),
    });
    const line = c.slice(3, -1).map((p, i) => {
      const way = unit(sub(c[i + 4], c[i + 2])),
        side = unit([way[2], 0, -way[0]]),
        q = (i + 3) / 2,
        lo = floor(q),
        tall = mix(h[lo], h[min(last, lo + 1)], q - lo);
      return add(add(p, side, -0.05 * w[lo]), [0, 1, 0], tall * 0.98);
    });
    door.tube(line, line.map((_, i) => 0.0034 * sin((PI * (i + 1)) / (line.length + 1)) + 0.0006), 3, LINE);
  }
  // the window, and what people have scratched next to it
  const pane = k.at(0.0, 0.117, face + 0.0345, 0, -6);
  pane.window(0, 0, WELD, glowing('#fff1cf', 0.95), { outline: ngon(10, 0.0135, 18), rim: 0.006, deep: 0.007 });
  const scratch = stuff('concrete', '#c9bda6', { worn: 0, dirty: 0 });
  for (let i = 0; i < 11; i++)
    pane
      .at(0.03 + (i % 6) * 0.0052, -0.006 - floor(i / 6) * 0.016, -0.004 - i * 0.0004, 8, -4, i % 6 === 5 ? 58 : -6 + 9 * dice(i, 3))
      .patch(0.0011, i % 6 === 5 ? 0.024 : 0.0125, scratch, 0.001);
  // where the name was
  const scar = (v: number, j: number): V3 => {
    const p = hill(v, j),
      q = [hill(v, j + 0.3), hill(v + 0.2, j)],
      out = unit(cross(sub(q[1], p), sub(q[0], p)));
    return add(p, out[2] < 0 ? (out.map(o => -o) as V3) : out, 0.0035);
  };
  k.loft(
    list(4, r =>
      list(6, c => scar(5.1 + r * 0.42 + 0.2 * (dice(r, c, 91) - 0.5), 41.2 + c * 0.75 + 0.35 * (dice(r, c, 92) - 0.5))),
    ),
    BURNT,
    { open: true, thin: true, crease: 50 },
  );
  // the ground did not survive it either
  const edge = list(22, i => 0.39 + 0.045 * dice(i, 12)),
    ground = (f: number, y: number): V3[] =>
      list(22, i => {
        const [x, , z] = around(i * 16.36, edge[i] * f);
        return [x, y + 0.012 * dice(i, 13), z * 0.96];
      });
  k.loft([ground(1.04, -0.06), ground(0.97, 0.004), ground(0.74, 0.012)], SCORCH, { crease: 0 });
  rocks(
    k,
    [
      [-0.33, 0.0, 0.2, 0.035, 20], [-0.27, 0.0, 0.27, 0.022, 70], [0.35, 0.0, 0.17, 0.03, 140], [0.3, 0.0, 0.255, 0.018, 10],
      [0.36, 0.0, -0.17, 0.034, 200], [-0.37, 0.0, -0.1, 0.03, 260],
    ],
    ['#4a4543', '#837a72'],
  );
}

// ---- ours: rounded off-white modules, dark frames, orange accents. Flown in, bolted together, switched on -----
const WHITE = paintwork('#d3d6d1', { worn: 0.45, dirty: 0.7 }),
  OFFWHITE = paintwork('#b9bfbe', { dirty: 0.6 }),
  FRAME = steel('#444e57', { worn: 0.7 }),
  BLACK = stuff('leather', '#2b3036', { worn: 0.4, bare: '#59626a' }),
  ORANGE = paintwork('#d9692a', { worn: 0.7, bare: '#5a4a42' });
const TIN = steel('#8d979d', { worn: 0.8, bare: '#dfe6e8' }),
  CELLS = stuff('glassy', '#23407a', { worn: 0, dirty: 0.1 }),
  INDOORS = glowing('#ffc277', 0.6),
  WORKLIGHT = glowing('#e2f0ff', 0.9),
  SCREEN = glowing('#7fe6e0', 0.7);
const FLAG = [like(ORANGE, { sway: 0.3 }), like(WHITE, { sway: 0.3 })];
/** A folding leg: a strut, a knee, a shin with its shock absorber, and a round foot. */
function leg(k: Kit, top: V3, foot: V3): void {
  const knee: V3 = [mix(top[0], foot[0], 0.72), mix(top[1], foot[1], 0.42), mix(top[2], foot[2], 0.72)];
  k.bar(top, knee, 0.013, 0.01, FRAME, { bevel: 0.002 });
  k.tube([knee, foot], 0.0052, 6, TIN);
  k.tube([between(top, knee, 0.35), between(knee, foot, 0.55)], 0.0034, 5, ORANGE);
  k.at(...knee, 0, 0, 90)
    .at(0, -0.008, 0)
    .round([[0.0095, 0], [0.0095, 0.016], [0, 0.016]], 8, FRAME, { start: true });
  k.at(...foot).round([[0.02, -0.014], [0.02, 0.0], [0.012, 0.006], [0.006, 0.012], [0, 0.012]], 9, b => (b < 1 ? BLACK : FRAME));
}
/** A dish that listens, looking along +z. */
function dish(k: Kit, r: number): void {
  const bowl = [[0.16, -0.2], [0.55, -0.09], [0.86, 0.09], [1, 0.22]].map(([x, z]): V2 => [x * r, z * r]);
  k.at(0, 0, 0, 0, 90).round(bowl, 11, OFFWHITE, { crease: 70 });
  k.at(0, 0, 0, 0, 90).round([...bowl.map(([x, y]): V2 => [x * 0.985, y + 0.0015]).reverse(), [0, -0.18 * r]], 11, WHITE, { crease: 70 });
  for (const a of [30, 150, 270])
    k.tube([[cos((a * PI) / 180) * r * 0.8, sin((a * PI) / 180) * r * 0.8, 0.06 * r], [0, 0, r * 0.75]], 0.0012, 3, FRAME);
  k.at(0, 0, r * 0.75).ball(0.0052, ORANGE, 6, 3);
  k.at(0, 0, -0.2 * r).ball(0.0085, FRAME, 6, 4);
}
function outpost(k: Kit): void {
  const Y = 0.058,
    H = 0.158,
    W = 0.125,
    D = 0.148; // the floor, how high it is inside, half its length, its depth
  const slice = (x: number, f: number): V3[] =>
    [
      [0.32, 0], [0.62, 0.06], [0.98, 0.3], [1, 0.62], [0.72, 0.93], [0.34, 1], [-0.34, 1], [-0.72, 0.93], [-1, 0.62], [-0.98, 0.3],
      [-0.62, 0.06], [-0.32, 0],
    ].map(([z, y]): V3 => [x, Y + H * (0.5 + (y - 0.5) * f), (z * D * f) / 2]);
  k.loft(
    [slice(-W, 0.7), slice(-W + 0.012, 0.92), slice(-W + 0.028, 1), slice(W - 0.028, 1), slice(W - 0.012, 0.92), slice(W, 0.7)],
    (_b, j) => (j < 1 || j > 9 ? FRAME : WHITE),
    { crease: 24, start: true, end: true, out: true },
  );
  for (const x of [-0.09, 0.09])
    k.loft([slice(x - 0.0065, 1.0), slice(x - 0.0065, 1.055), slice(x + 0.0065, 1.055), slice(x + 0.0065, 1.0)], FRAME, {
      crease: 20,
      out: true,
    });
  k.loft([slice(-0.002, 1.004), slice(0.0, 1.012), slice(0.002, 1.004)], OFFWHITE, { crease: 20, out: true });
  // the way in: a hatch that a person in a suit fits through, with a light over it
  const wall = k.at(-0.022, Y, D / 2 - 0.0035),
    hatch: V2[] = [
      [-0.031, 0.004], [0.031, 0.004], [0.036, 0.012], [0.036, 0.112], [0.026, 0.128], [-0.026, 0.128], [-0.036, 0.112], [-0.036, 0.012],
    ];
  wall.plate(hatch.map(([x, y]): V2 => [x * 1.16, y * 1.03]), 0.013, ORANGE, { bevel: 0.003 });
  wall.at(0, 0, 0.0132).plate(inset(hatch, 0.003), 0.0045, WHITE, { bevel: 0.002 });
  wall.at(0, 0.093, 0.0172).window(0.03, 0.02, FRAME, INDOORS, { rim: 0.004 });
  wall.at(0, 0.046, 0.0172).plate(rect(0.036, 0.034), 0.003, OFFWHITE, { bevel: 0.0014 });
  wall.at(0.022, 0.046, 0.0205).plate(rect(0.006, 0.028), 0.004, FRAME, { bevel: 0.001 });
  for (const y of [0.028, 0.104]) wall.at(-0.0405, y, 0.0125).block(0.007, 0.013, 0.006, FRAME, { bevel: 0.001 });
  wall.at(0.0505, 0.07, 0.003).plate(rect(0.013, 0.02), 0.007, FRAME, { bevel: 0.0015 });
  wall.at(0.0505, 0.074, 0.0102).patch(0.008, 0.007, SCREEN);
  wall.at(0, 0.139, 0.0).plate(rect(0.056, 0.013), 0.014, FRAME, { bevel: 0.002 });
  wall.at(0, 0.139, 0.0142).patch(0.048, 0.007, WORKLIGHT);
  k.at(-0.022, 0.0, D / 2 + 0.008)
    .at(0, Y - 0.052, 0)
    .stairs(0.062, 0.052, 0.062, 5, TIN, FRAME);
  k.at(-0.022, -0.02, D / 2 + 0.008).both(q =>
    q.tube([[0.037, 0.028, 0.06], [0.037, 0.088, 0.056], [0.037, 0.134, 0.004]], 0.0024, 4, ORANGE),
  );
  // a round window with somebody's plant in it, and one on the other side
  const pane = (x: number, z: 1 | -1, lit: Stuff): Kit => {
    const g = k.at(x, Y + 0.094, (z * D) / 2, z > 0 ? 0 : 180).at(0, 0, -0.0015);
    g.window(0, 0, FRAME, lit, { outline: ngon(12, 0.021), rim: 0.0065, deep: 0.008 });
    return g;
  };
  const sill = pane(0.055, 1, INDOORS);
  for (const [a, l] of [[-24, 0.018], [6, 0.022], [30, 0.016]])
    sill.at(0.004, -0.019, 0.0034, 0, 0, a).face(
      [[-0.0022, 0, 0], [0.0022, 0, 0], [0.0034, l * 0.6, 0], [0, l, 0], [-0.0034, l * 0.6, 0]],
      stuff('leather', '#3f7a48', { worn: 0, dirty: 0 }),
    );
  pane(-0.052, -1, INDOORS);
  const locker = k.at(0.03, Y + 0.068, -D / 2 + 0.001, 180);
  locker.plate(rect(0.05, 0.062), 0.007, OFFWHITE, { bevel: 0.002 });
  locker.at(0, 0, 0.007).plate(rect(0.04, 0.052), 0.0025, WHITE, { bevel: 0.0012 });
  locker.at(-0.014, 0, 0.0095).plate(rect(0.004, 0.016), 0.003, ORANGE, { bevel: 0.0008 });
  locker.at(0.002, 0.034, 0.002).plate(rect(0.05, 0.004), 0.012, FRAME, { bevel: 0.001 });
  for (const [x, y] of [[0.072, 0.03], [0.072, 0.1]])
    k.at(x, Y + y, -D / 2 + 0.003, 180).plate(rect(0.014, 0.01), 0.006, FRAME, { bevel: 0.0015 });
  k.tube([[0.072, Y + 0.03, -D / 2 - 0.004], [0.072, Y + 0.1, -D / 2 - 0.004]], 0.0032, 5, ORANGE);
  // legs, tanks underneath, a heat exchanger behind
  k.both(q => {
    for (const z of [-1, 1]) leg(q, [0.078, Y + 0.02, 0.05 * z], [0.112, 0.004, 0.086 * z]);
  });
  for (const z of [-0.026, 0.026])
    k.at(-0.055, Y - 0.014, z, 0, 0, -90).round(
      [[0, -0.006], [0.01, -0.002], [0.0145, 0.008], [0.0145, 0.082], [0.01, 0.092], [0, 0.096]],
      8,
      b => (b === 2 ? OFFWHITE : ORANGE),
    );
  const cooler = k.at(-0.062, Y + 0.05, -D / 2 - 0.004, 180);
  cooler.at(-0.005, -0.026, 0).plate(rect(0.055, 0.05), 0.014, FRAME, { bevel: 0.002 });
  cooler.at(-0.005, -0.026, 0.0142).slats(0.044, 0.04, 5, TIN, 0.003);
  // the roof: a hatch, an air scrubber, a lamp that says somebody is home
  k.at(0.05, Y + H - 0.002, -0.006).round(
    [[0.027, 0], [0.027, 0.006], [0.021, 0.009], [0.021, 0.013], [0, 0.0145]],
    12,
    b => (b < 2 ? FRAME : ORANGE),
  );
  k.at(-0.045, Y + H - 0.003, -0.014).block(0.04, 0.02, 0.034, OFFWHITE, { bevel: 0.003 });
  k.at(-0.045, Y + H + 0.008, 0.0032).slats(0.03, 0.012, 3, FRAME, 0.002);
  k.tube([[0.004, Y + H, -0.02], [0.004, Y + H + 0.05, -0.022]], [0.002, 0.0012], 4, FRAME);
  k.at(0.004, Y + H + 0.052, -0.022).spark(0.0052, glowing('#ff7a3c', 0.9));
  // the mast: whoever comes back sees this first
  const m = k.at(-0.188, 0, 0.03),
    TALL = 0.335;
  m.at(0, -0.03, 0).round([[0.03, 0], [0.03, 0.036], [0.018, 0.042], [0, 0.042]], 10, b => (b ? FRAME : BLACK));
  m.tube([[0, 0.01, 0], [0, 0.17, 0]], 0.0092, 8, FRAME);
  m.tube([[0, 0.17, 0], [0, TALL - 0.028, 0]], 0.0062, 8, TIN);
  for (const y of [0.055, 0.17])
    m.at(0, y, 0).round([[0.0125, 0], [0.0125, 0.014], [0.008, 0.016]], 8, ORANGE, { start: true });
  for (const a of [40, 160, 280]) m.bar(around(a, 0.054, -0.01), around(a, 0.009, 0.066), 0.0065, 0.0055, FRAME);
  m.at(0, TALL - 0.03, 0).round(
    [[0.007, 0], [0.02, 0.005], [0.02, 0.011], [0.012, 0.013]],
    10,
    b => (b === 1 ? ORANGE : FRAME),
    { start: true },
  );
  m.at(0, TALL, 0).round(
    [[0.013, -0.017], [0.0165, -0.01], [0.0165, 0.007], [0.012, 0.0145], [0, 0.017]],
    9,
    glowing('#ffe9bd', 1),
    { crease: 60 },
  );
  for (const a of [0, 60, 120, 180, 240, 300])
    m.bar(around(a, 0.0178, TALL - 0.019), around(a, 0.0178, TALL + 0.011), 0.0022, 0.0022, FRAME);
  m.at(0, TALL + 0.011, 0).round([[0.02, 0], [0.018, 0.005], [0, 0.009]], 9, FRAME, { start: true });
  dish(m.at(0.02, 0.222, 0.018, 34, -26), 0.031);
  m.bar([0, 0.215, 0], [0.016, 0.221, 0.013], 0.0045, 0.0045, FRAME);
  m.bar([0, 0.276, 0], [-0.062, 0.276, 0], 0.0034, 0.0034, TIN);
  const flag: V2[] = [[-0.06, 0.273], [-0.012, 0.273], [-0.012, 0.243], [-0.06, 0.243]];
  m.loft(
    [0, 0.25, 0.5, 0.75, 1].map(t => {
      const z = 0.0035 * sin(t * 7);
      return [
        [mix(flag[0][0], flag[1][0], t), 0.273, 0],
        [mix(flag[0][0], flag[1][0], t), 0.258, z],
        [mix(flag[0][0], flag[1][0], t), 0.243, z * 1.4],
      ] as V3[];
    }),
    b => FLAG[b === 1 ? 1 : 0],
    { open: true, thin: true, crease: 70 },
  );
  // a solar wing on a post, turned to the light
  const sun = k.at(0.205, 0, -0.018, -18);
  sun.at(0, -0.03, 0).round([[0.024, 0], [0.024, 0.036], [0.012, 0.042], [0, 0.042]], 9, b => (b ? FRAME : BLACK));
  sun.tube([[0, 0.01, 0], [0, 0.118, -0.004]], 0.0066, 7, FRAME);
  const tilt = sun.at(0, 0.128, -0.002, 0, 34);
  tilt.bar([-0.07, -0.004, 0], [0.07, -0.004, 0], 0.007, 0.007, TIN);
  for (const x of [-0.04, 0.04]) {
    tilt.at(x, 0, 0).block(0.072, 0.005, 0.104, TIN, { bevel: 0.0012, bottom: true });
    for (const a of [-1, 1])
      for (const b of [-1, 0, 1]) tilt.at(x + a * 0.0168, 0.0052, b * 0.033, 0, -90).patch(0.031, 0.0305, CELLS, 0.0004);
  }
  // what does not fit indoors
  crate(k.at(0.098, 0, 0.122, 16), 0.05, 0.04, 0.036, OFFWHITE, ORANGE);
  crate(k.at(0.1, 0.04, 0.12, -8), 0.038, 0.03, 0.03, ORANGE, OFFWHITE);
  crate(k.at(0.155, 0, 0.1, -24), 0.042, 0.032, 0.034, FRAME, TIN);
  for (const [x, z] of [[-0.135, 0.105], [-0.112, 0.122]])
    k.at(x, 0, z).round(
      [
        [0.0135, -0.01], [0.0135, 0.014], [0.0125, 0.015], [0.0135, 0.016], [0.0135, 0.038], [0.01, 0.043], [0.004, 0.044], [0.004, 0.05],
        [0, 0.05],
      ],
      8,
      b => (b < 4 ? (x < -0.12 ? ORANGE : TIN) : FRAME),
    );
  k.tube(
    curve([[-0.17, 0.006, 0.04], [-0.14, 0.004, 0.062], [-0.105, 0.004, 0.05], [-0.09, 0.03, 0.04], [-0.085, 0.075, 0.03]], 3),
    0.0042,
    5,
    BLACK,
  );
  k.tube(curve([[0.19, 0.005, -0.01], [0.16, 0.004, 0.012], [0.135, 0.004, -0.01], [0.112, 0.05, -0.02]], 3), 0.0036, 5, BLACK);
}

// ---- an emergency beacon: somebody is still alive here, and has said so ---------------------------------------
const FOIL = stuff('glassy', '#d9b35e', { worn: 0, dirty: 0.1, sway: 0.07 }),
  FOILED = like(FOIL, { rgb: [0.98, 0.93, 0.78] }),
  ALARM = glowing('#ff7414', 1);
function beacon(k: Kit): void {
  const m = k.at(-0.072, 0, 0),
    H = 0.182;
  for (const a of [80, 200, 320]) {
    const top = around(a, 0.013, H - 0.004),
      mid = around(a, 0.041, H * 0.5),
      foot = around(a, 0.07, -0.004);
    m.bar(top, mid, 0.0095, 0.008, FRAME, { bevel: 0.0014 });
    m.tube([between(top, mid, 0.72), foot], 0.0038, 5, TIN);
    m.at(...mid, a).block(0.0135, 0.012, 0.012, ORANGE, { bevel: 0.002 });
    m.at(...foot).round([[0.0115, -0.006], [0.0115, 0.002], [0.005, 0.006], [0, 0.006]], 7, BLACK);
    m.bar(around(a, 0.034, H * 0.6), around(a + 120, 0.034, H * 0.6), 0.0024, 0.0024, TIN);
  }
  m.at(0, H - 0.012, 0).prism(ngon(8, 0.024, 22.5), 0.026, WHITE, { bevel: 0.003, corner: 0, bottom: true });
  m.at(0, H - 0.004, 0).round([[0.0252, 0], [0.0252, 0.006]], 16, ORANGE);
  m.at(0, H + 0.001, 0.0222).patch(0.02, 0.011, FRAME);
  m.at(-0.0035, H + 0.001, 0.0226).patch(0.009, 0.0065, SCREEN);
  m.at(0.0062, H + 0.001, 0.0232).spark(0.0018, ALARM);
  // the light: a lens in a cage, turning
  m.at(0, H + 0.014, 0).round([[0.021, 0], [0.021, 0.005], [0.016, 0.007]], 12, FRAME);
  m.at(0, H + 0.021, 0).round(
    [[0.0152, 0], [0.0165, 0.005], [0.0165, 0.02], [0.0125, 0.03], [0.006, 0.034], [0, 0.035]],
    10,
    b => (b === 1 ? ALARM : glowing('#ff9a3a', 0.85)),
    { crease: 60 },
  );
  for (const a of [0, 90])
    m.at(0, H + 0.02, 0, a).tube(
      [[-0.0205, 0, 0], [-0.0205, 0.024, 0], [-0.013, 0.037, 0], [0, 0.0415, 0], [0.013, 0.037, 0], [0.0205, 0.024, 0], [0.0205, 0, 0]],
      0.0017,
      4,
      FRAME,
    );
  m.tube([[0.017, H, -0.012], [0.02, H + 0.06, -0.0135], [0.026, H + 0.115, -0.017]], [0.0022, 0.0014, 0.0008], 4, BLACK);
  // a shelter of foil over three hoops, with somebody in it
  const s = k.at(0.095, 0, -0.018, -24),
    long = 0.185,
    half = 0.058,
    high = 0.088,
    hoop = (z: number, f: number, out = 0): V3[] =>
      list(9, i => {
        const a = PI - (i / 8) * PI;
        return [cos(a) * (half * f + out), sin(a) * (high * f + out) + 0.002, z];
      });
  const skin = list(7, r => {
    const t = r / 6,
      z = mix(-long / 2, long / 2, t),
      f = 1 - 0.1 * abs(t - 0.5) * 2 - 0.035 * (r % 2);
    return hoop(z, f).map((p, i): V3 => {
      const c = i && i < 8 ? 0.0055 * (dice(i, r, 5) - 0.5) : 0;
      return [p[0] * (1 + c * 9), p[1] + c, p[2] + c];
    });
  });
  s.loft(skin, FOIL, { open: true, thin: true, crease: 12, into: FOILED, part: (r, i) => dice(r, i, 9) ** 1.6 });
  for (const z of [-long / 2, 0, long / 2]) s.tube(hoop(z, z ? 0.92 : 0.98, 0.002), 0.0028, 4, FRAME);
  s.face(hoop(-long / 2 + 0.001, 0.9).reverse(), FOIL, true);
  s.loft(
    [
      hoop(long / 2, 0.9)
        .slice(4)
        .map((p): V3 => [p[0], p[1], p[2]]),
      hoop(long / 2, 0.9)
        .slice(4)
        .map((p): V3 => [p[0] + 0.012, p[1] * 0.96, p[2] + 0.036]),
    ].map(r => [...r].reverse()),
    ORANGE,
    { open: true, thin: true, crease: 30 },
  );
  const bag = stuff('leather', '#3d6a86', { worn: 0, dirty: 0.3 }),
    body = (z: number, w: number, h: number): V3[] => [
      [-w, 0.004, z], [-w * 0.75, h * 0.8, z], [0, h, z], [w * 0.75, h * 0.8, z], [w, 0.004, z],
    ];
  s.at(-0.012, 0, 0).loft(
    [body(0.078, 0.01, 0.018), body(0.066, 0.017, 0.026), body(0.0, 0.021, 0.028), body(-0.04, 0.022, 0.026), body(-0.054, 0.014, 0.016)],
    bag,
    { open: true, crease: 60 },
  );
  s.at(-0.012, 0.016, -0.062).ball(0.0115, stuff('leather', '#a8714a', { worn: 0 }), 7, 5);
  s.at(0.012, 0.066, 0.02).ball(0.0068, INDOORS, 6, 4);
  s.tube([[0.012, 0.088, 0.02], [0.012, 0.072, 0.02]], 0.001, 3, BLACK);
  // a case that was opened in a hurry
  const c = k.at(0.006, 0, 0.084, 26);
  c.block(0.068, 0.026, 0.044, ORANGE, { bevel: 0.002, corner: 0.004, open: true });
  c.at(0, 0.0258, 0, 0, -90).patch(0.064, 0.04, BLACK, 0);
  c.at(0, 0.024, -0.0235, 0, -18).plate(chamfered(0.068, 0.044), 0.007, ORANGE, { bevel: 0.0016, back: true });
  c.at(0, 0.046, -0.0225, 0, -18).patch(0.052, 0.03, BLACK, 0.0012);
  for (const [x, z, r, h, of] of [
    [-0.022, 0.006, 0.0075, 0.018, WHITE],
    [-0.022, -0.01, 0.0062, 0.014, TIN],
  ] as [number, number, number, number, Stuff][])
    c.at(x, 0.022, z).round([[r, 0], [r, h], [r * 0.5, h + 0.003], [0, h + 0.003]], 7, b => (b ? ORANGE : of));
  c.at(0.002, 0.02, 0.0).block(0.018, 0.018, 0.026, WHITE, { bevel: 0.0014 });
  c.at(0.002, 0.0201, 0).block(0.0186, 0.0184, 0.006, ORANGE, { bevel: 0.0014 });
  c.at(0.022, 0.02, 0.002).block(0.012, 0.024, 0.02, FRAME, { bevel: 0.0014 });
  c.at(0.022, 0.034, 0.0122).patch(0.007, 0.006, SCREEN);
  k.tube(curve([[-0.062, 0.12, 0.016], [-0.056, 0.03, 0.036], [-0.036, 0.004, 0.052], [-0.018, 0.012, 0.07]], 3), 0.0026, 4, BLACK);
  // empty packs, thrown where there was room
  for (const [i, [x, z, a]] of [[-0.03, 0.118, 40], [0.062, 0.112, 80], [-0.09, 0.09, 10]].entries())
    k.at(x, 0.0, z, a, 0, 5).block(0.02, 0.0045, 0.013, i ? TIN : FOIL, { bevel: 0.001 });
}
const chamfered = (w: number, h: number): V2[] => [
  [-w / 2 + 0.004, 0], [w / 2 - 0.004, 0], [w / 2, 0.004], [w / 2, h - 0.004], [w / 2 - 0.004, h], [-w / 2 + 0.004, h],
  [-w / 2, h - 0.004], [-w / 2, 0.004],
];

// ---- a crash site -------------------------------------------------------------------------------------------
// Statement: a ship of no make we know, broken in two, in ground that its landing turned to glass. Inside the break one sees decks, lockers,
// and a wall of small amber lights: the last messages of everybody on board. One engine has never been told. And the wreck is healing: new
// bright plate creeps over the old.
const SKIN = paintwork('#9aa096', { worn: 0.9, bare: '#d5dde0', dirty: 0.8, vary: 0.03 }),
  PANEL = paintwork('#858c85', { worn: 0.9, bare: '#d5dde0', dirty: 0.8 }),
  STRIPE = paintwork('#8c3b2a', { worn: 1, bare: '#b9b4a6' }),
  SOOTY = paintwork('#3a3d3c', { worn: 0.5, dirty: 0.3 });
const GUTS = stuff('rust', '#8a5638', { worn: 0.5, bare: '#d19a6c', dirty: 0.2 }),
  DECKING = stuff('rust', '#54423a', { worn: 0.4, dirty: 0.2 }),
  NEWSKIN = paintwork('#b3bfc3', { worn: 0, dirty: 0 }),
  FUSED = stuff('glassy', '#123a33', { worn: 1, bare: '#8fd8c2', dirty: 0, vary: 0.2 });
const MESSAGE = glowing('#ffb347', 0.72),
  BURNING = glowing('#ff8a36', 0.95),
  PORT = stuff('glassy', '#1b2529', { worn: 0, dirty: 0.2 });
/** Half the width and half the height of the ship at a place along it: 0 at the nose, 1 at the stern. */
const shipAt = (t: number): [number, number] => {
  const f = sin(PI * 0.5 * clamp(t / 0.46)) ** 0.7 * (1 - 0.3 * ease(0.6, 1, t));
  return [0.142 * f + 0.002, 0.112 * f + 0.002];
};
function wreck(k: Kit): void {
  const long = 0.76,
    across: V2[] = [
      [0, 1], [0.5, 0.86], [0.86, 0.46], [1, 0.02], [0.8, -0.42], [0.42, -0.68], [-0.42, -0.68], [-0.8, -0.42], [-1, 0.02], [-0.86, 0.46],
      [-0.5, 0.86],
    ];
  /** One ring of the hull. `in_` is how far inside the skin; `rag` tears it. */
  const ring = (t: number, in_ = 0, rag = 0, seed = 0): V3[] => {
    const [w, h] = shipAt(t);
    return across.map(([x, y], j) => [(t - 0.5) * long + (rag ? rag * (dice(j, seed) - 0.5) : 0), y * (h - in_), x * (w - in_)]);
  };
  const scale = (b: number, j: number, stripe: number, burnt: number): Stuff =>
    b === stripe && (j < 3 || j > 7) ? STRIPE : b === burnt && j % 3 ? SOOTY : (b * 3 + j) % 4 === 1 ? PANEL : SKIN;
  /** Seams between the plates, and round windows along the side. */
  const fitted = (g: Kit, seams: number[], ports: [number, number, Stuff][]): void => {
    for (const t of seams) {
      const q = ring(t, -0.0009);
      q.forEach((a, j) => {
        const c = q[(j + 1) % 11];
        if (j === 5) return;
        const w = 0.0016,
          p: V3[] = [[a[0] - w, a[1], a[2]], [c[0] - w, c[1], c[2]], [c[0] + w, c[1], c[2]], [a[0] + w, a[1], a[2]]];
        g.face(p.reverse(), SOOTY);
      });
    }
    for (const [t, side, of] of ports) {
      const [w, h] = shipAt(t);
      g.at((t - 0.5) * long, h * 0.24, side * w * 0.945, side > 0 ? 0 : 180, -26).window(0, 0, STRIPE, of, {
        outline: ngon(8, 0.0095, 22),
        rim: 0.0036,
        deep: 0.004,
      });
    }
  };
  // the front half lies on its keel, and its broken end is open towards you
  const nose = k.at(-0.045, 0.074, 0.105, -60, 0, 0).at(0, 0, 0, 5, 0, -3).at(-0.0, 0, 0).at(0.012, 0, 0),
    n0 = nose.at(0.0, 0, 0);
  n0.loft(
    [0.004, 0.05, 0.13, 0.22, 0.32, 0.41].map(t => ring(t)).concat([ring(0.485, 0, 0.06, 3)]),
    (b, j) => (b === 1 && (j < 2 || j > 8) ? PORT : scale(b, j, 3, 5)),
    { crease: 24, start: true, out: true },
  );
  n0.loft([ring(0.485, 0.001, 0.06, 3), ring(0.43, 0.01), ring(0.36, 0.012)], (_b, j) => (j % 2 ? GUTS : DECKING), { crease: 30 });
  fitted(n0, [0.13, 0.22, 0.32, 0.41], [[0.27, 1, PORT], [0.36, 1, MESSAGE], [0.27, -1, PORT]]);
  // the wall with the messages, and in it a door that still holds, with light behind it
  const bulk = n0.at((0.37 - 0.5) * long, 0, 0, 90);
  bulk.face(across.map(([x, y]): V3 => [-x * 0.131, y * 0.101, 0]).reverse(), SOOTY);
  for (let row = 0; row < 7; row++)
    for (let i = 0; i < 17; i++) {
      const x = -0.112 + i * 0.014,
        y = 0.074 - row * 0.0165;
      if ((abs(x) < 0.044 && y < 0.052) || abs(x) / 0.124 + max(0, y) / 0.15 > 0.97 || dice(i, row, 71) < 0.16) continue;
      bulk.at(x, y, 0.001).patch(0.0066, 0.0054, dice(i, row, 72) < 0.72 ? MESSAGE : lamplight('#ffb347'));
    }
  const hatch = ngon(8, 0.052, 22.5).map(([x, y]): V2 => [x * 0.68, y * 1.06]);
  bulk.at(0, -0.014, 0.001).window(0, 0, STRIPE, GUTS, { outline: hatch, rim: 0.006, deep: 0.007 });
  bulk.at(0, -0.014, 0.0035).plate(inset(hatch, 0.004), 0.004, SKIN, { bevel: 0.0015 });
  bulk.at(0, 0.008, 0.0075).window(0, 0, SOOTY, glowing('#fff0c4', 0.9), { outline: ngon(9, 0.0125), rim: 0.004, deep: 0.004 });
  n0.at((0.43 - 0.5) * long, -0.074, 0).block(0.11, 0.006, 0.21, DECKING, { bevel: 0.001 });
  for (const [x, z, h, of] of [
    [-0.012, -0.088, 0.066, SKIN], [0.02, -0.088, 0.05, STRIPE], [-0.012, 0.088, 0.058, PANEL], [0.022, 0.086, 0.036, SKIN],
  ] as [number, number, number, Stuff][])
    n0.at((0.43 - 0.5) * long + x, -0.068, z).block(0.028, h, 0.034, of, { bevel: 0.002 });
  // the stern, thrown up on the bank behind it, with one engine that never got the news
  const stern = k.at(0.15, 0.125, -0.075, -30, 0, 0).at(0, 0, 0, 0, 11, 11).at(-0.2, 0, 0);
  stern.loft([ring(0.575, 0, 0.08, 9), ...[0.65, 0.74, 0.83, 0.91, 0.97].map(t => ring(t))], (b, j) => scale(b, j, 3, 0), {
    crease: 24,
    end: true,
    out: true,
  });
  stern.loft([ring(0.76, 0.012), ring(0.66, 0.011), ring(0.575, 0.001, 0.08, 9)], GUTS, { crease: 30 });
  stern.at((0.75 - 0.5) * long, 0, 0, -90).face(across.map(([x, y]): V3 => [-x * 0.124, y * 0.095, 0]).reverse(), DECKING);
  fitted(stern, [0.65, 0.74, 0.83, 0.91], [[0.7, 1, PORT], [0.79, 1, MESSAGE], [0.87, 1, PORT], [0.79, -1, PORT]]);
  for (const [z, lit] of [[0.054, true], [-0.054, false]] as [number, boolean][])
    stern.at((0.965 - 0.5) * long, 0.004, z, 0, 0, -90).round(
      [[0.03, -0.012], [0.042, 0.01], [0.037, 0.03], [0.051, 0.078], [0.044, 0.078], [0.031, 0.036], [0, 0.036]],
      11,
      b => (b === 0 ? STRIPE : b === 1 ? PANEL : b < 4 ? SOOTY : lit ? BURNING : DECKING),
      { crease: 26 },
    );
  for (const s of [-1, 1])
    stern.at((0.87 - 0.5) * long, 0.06, s * 0.032, 0, s * 26).plate(
      [[-0.05, 0], [0.06, 0], [0.105, 0.12], [0.055, 0.12]],
      0.009,
      s > 0 ? SKIN : STRIPE,
      { bevel: 0.0022, back: true },
    );
  // ribs and cables between the two
  k.at(0.03, 0.09, -0.01, -44, 0, 6).tube(
    list(7, (j): V3 => {
      const a = ((-120 + j * 40) * PI) / 180;
      return [0.004 * sin(j * 2), sin(a) * 0.1, cos(a) * 0.128];
    }),
    0.0056,
    4,
    GUTS,
  );
  for (const [a, b, d] of [
    [[0.02, 0.17, 0.1], [0.05, 0.2, 0.0], 0.03],
    [[0.06, 0.12, 0.09], [0.1, 0.16, 0.0], 0.05],
    [[0.05, 0.05, 0.13], [0.13, 0.006, 0.17], -0.01],
  ] as [V3, V3, number][])
    k.cable(a, b, d, 0.003, SOOTY, 6);
  // new plate, growing over the torn edges like frost
  for (let i = 0; i < 11; i++) {
    const front = i < 7,
      t = front ? 0.455 : 0.61,
      j = [0, 1, 2, 3, 8, 9, 10, 0, 1, 2, 10][i],
      q = ring(t, -0.0022),
      a = q[j],
      b = q[(j + 1) % 11],
      g = front ? n0 : stern,
      l = (front ? 1 : -1) * (0.026 + 0.026 * dice(i, 4)),
      m = between(a, b, 0.5);
    const p: V3[] = [
      add(a, [-l * 0.4, 0, 0]), add(between(a, b, 0.3), [-l * 1.2, 0, 0]), add(b, [-l * 0.5, 0, 0]),
      add(b, [l * (0.2 + 0.7 * dice(i, 5)), 0, 0]), add(m, [l * 1.1, -0.004, 0]), add(a, [l * 0.4 * dice(i, 6), 0, 0]),
    ];
    g.face(front ? p : p.reverse(), NEWSKIN, true);
  }
  // a wing that came off first, and stands where it fell
  const wing = k.at(-0.31, -0.03, 0.045, 28, -8, 18);
  wing.plate([[-0.06, 0], [0.075, 0], [0.045, 0.2], [0.0, 0.225]], 0.013, SKIN, { bevel: 0.003, back: true });
  wing.at(0.02, 0.17, 0.0133).face([[-0.02, -0.012, 0], [0.031, -0.012, 0], [0.027, 0.016, 0], [-0.017, 0.016, 0]], STRIPE);
  wing.at(0.008, 0.08, 0.0133).patch(0.08, 0.0026, SOOTY);
  // the ground: a bank it ploughed up, and sand that melted and set
  const bank = (path: V3[], w: number[], h: number[]): void =>
    k.loft(
      path.map((p, i) => {
        const way = unit(sub(path[min(path.length - 1, i + 1)], path[max(0, i - 1)])),
          side: V3 = [-way[2], 0, way[0]];
        return [[-1, -0.06], [-0.5, 0.6], [0, 1], [0.55, 0.5], [1, -0.06]].map(([u, v], j): V3 => {
          const q = add(p, side, u * w[i]);
          return [q[0], v < 0 ? -0.05 : v * h[i] * (0.7 + 0.6 * dice(i, j, 3)), q[2]];
        });
      }),
      stuff('rust', '#6b5442', { worn: 0, dirty: 0.7 }),
      { open: true, crease: 0 },
    );
  bank(
    [[0.42, 0, 0.06], [0.33, 0, 0.09], [0.24, 0, 0.08], [0.15, 0, 0.06], [0.07, 0, 0.02]],
    [0.03, 0.055, 0.07, 0.06, 0.03],
    [0.012, 0.034, 0.046, 0.04, 0.012],
  );
  bank(
    [[-0.13, 0, 0.17], [-0.2, 0, 0.09], [-0.255, 0, -0.03], [-0.29, 0, -0.16], [-0.27, 0, -0.27]],
    [0.02, 0.042, 0.055, 0.06, 0.03],
    [0.008, 0.026, 0.04, 0.05, 0.012],
  );
  for (let i = 0; i < 12; i++) {
    // plates of glass, cracked and lifted
    const a = -40 + i * 26 + 14 * dice(i, 1),
      r = i % 2 ? 0.2 : 0.3,
      [x, , z] = around(a, r),
      n = 5 + (i % 2),
      size = 0.05 + 0.026 * dice(i, 9);
    const p = list(n, (j): V2 => {
      const [u, , v] = around(j * (360 / n) + 30 * dice(i, j), size * (0.72 + 0.5 * dice(i, j, 1)));
      return [u, v];
    });
    if (z > -0.05)
      k.at(x, -0.013 + 0.005 * dice(i, 10), z + 0.06, 0, 14 * dice(i, 11) - 5, 15 * dice(i, 12) - 7).prism(p, 0.017, FUSED, {
        bevel: 0.0024,
        corner: 0,
        taper: 0.93,
      });
  }
  crate(k.at(0.135, 0.0, 0.21, 34, 0, 6), 0.046, 0.034, 0.032, STRIPE, SKIN);
  crate(k.at(0.2, 0.004, 0.2, -18, 0, -4), 0.036, 0.028, 0.028, PANEL, GUTS);
}

// ---- a thermal field ----------------------------------------------------------------------------------------
// Statement: bowls of mineral that have grown one under the other like the steps of a theatre, cream at the rim and rust inside, round three
// vents that glow. Everything that lives here keeps time with the heat: every fan is open exactly as far as the next one, and leans the
// same way.
const LIMESTONE = stuff('concrete', '#d3c4a6', { worn: 0.6, bare: '#f6ecd6', dirty: 0 }),
  RUSTY = stuff('concrete', '#a8592c', { worn: 0, dirty: 0 }),
  SULPHUR = stuff('salt', '#cfa53f', { worn: 0, dirty: 0 }),
  UMBER = stuff('concrete', '#5a3d38', { worn: 0, dirty: 0 }),
  FLOW = stuff('concrete', '#c0a98a', { worn: 0.6, bare: '#f6ecd6', dirty: 0 });
const FIRE = glowing('#ff7a2c', 0.8),
  WHITEHOT = glowing('#ffd08a', 1),
  STALK = stuff('leather', '#5b4683', { worn: 0, dirty: 0, sway: 0.25 }),
  FAN = stuff('leather', '#8f5fae', { worn: 0, dirty: 0, sway: 0.5 }),
  MINT = glowing('#8af5cc', 0.7);
/** A bowl that grew where hot ground met cold air. It has run over for ten thousand years: its side hangs down in folds. */
function bowlOf(k: Kit, r: number, y: number, seed: number, inside: Stuff, rim = 0.008): void {
  const n = 14,
    long = list(n, j => 0.8 + 0.26 * dice(j, seed) + 0.14 * sin(j * 1.35 + seed * 2)),
    at = (f: number, h: number, hang = 0): V3[] =>
      list(n, j => {
        const [x, , z] = around((j * 360) / n + seed * 17, r * f * long[j] + (j % 2 ? hang : -hang));
        return [x * 1.12, h + 0.0045 * dice(j, seed, 2) * (h > 0 ? 1 : 0), z];
      });
  k.loft(
    [
      at(1.42, -0.05), at(1.26, y * 0.3, 0.005), at(1.12, y * 0.68, 0.0055), at(1.01, y - 0.005, 0.002), at(1.02, y), at(0.92, y - 0.0005),
      at(0.86, y - rim),
    ],
    (b, j) => (b < 3 ? (j % 2 ? LIMESTONE : FLOW) : b === 5 ? inside : LIMESTONE),
    {
      crease: 42,
      end: true,
      into: RUSTY,
      part: (i, j) =>
        i < 3 ? clamp(0.9 * dice(floor(j / 2), seed, 4) - 0.25 + (i ? 0 : 0.3)) : i > 5 ? 0.25 * dice(j, seed) : 0,
    },
  );
}
/** A chimney: rings of mineral, with fire at the bottom. */
function vent(k: Kit, r: number, h: number, seed: number): void {
  const n = 9,
    w = [2.1, 1.45, 1.12, 0.92, 0.8, 0.72, 0.66, 0.5, 0.42],
    ys = [-0.06, 0.12, 0.34, 0.55, 0.74, 0.9, 1, 1.0, 0.72],
    rings = w.map((f, i) =>
      list(n, j => {
        const [x, , z] = around(j * 40 + i * 9, r * f * (0.88 + 0.24 * dice(j, i, seed)));
        return [x, h * ys[i] + (i > 4 && i < 8 ? 0.014 * h * dice(j, seed) : 0), z] as V3;
      }),
    );
  k.loft(rings, (b, j) => (b === 7 ? FIRE : b > 4 ? LIMESTONE : b === 0 ? UMBER : dice(b, j, seed) < 0.3 ? FLOW : LIMESTONE), {
    crease: 34,
    into: RUSTY,
    part: (i, j) => (i > 6 ? 0 : clamp(1.1 * dice(j, 7, seed) - 0.25 - 0.09 * i + (i === 4 ? 0.3 : 0))),
  });
  k.at(0, h * 0.72, 0).face(list(n, j => around(j * 40, r * 0.44)), FIRE);
  k.at(0, h * 0.722, 0).face(list(6, j => around(j * 60, r * 0.25)), WHITEHOT);
}
/** Something that lives on heat: a stalk with a fan of blades, half open. They all keep the same time. */
function fan(k: Kit, h: number, s: number): void {
  const lean = 0.2 * h,
    top: V3 = [lean, h, 0.06 * h];
  k.tube(curve([[0, -0.02, 0], [lean * 0.15, h * 0.4, 0], top], 2), [0.0105 * s, 0.0085 * s, 0.0066 * s, 0.0058 * s, 0.0062 * s], 6, STALK);
  const g = k.at(...top, 0, 0, -14);
  for (let i = 0; i < 7; i++) {
    const p = g.at(0, 0, 0, i * 51.4);
    p.loft(
      [[0.003, 0, 0.004], [0.0105, 0.014, 0.013], [0.0115, 0.03, 0.021], [0.002, 0.044, 0.032]].map(([w, y, z]) => [
        [-w * s, y * s, z * s],
        [w * s, y * s, z * s],
      ]),
      FAN,
      { open: true, thin: true, crease: 50, into: MINT, part: r => (r === 3 ? 0.8 : 0) },
    );
  }
  g.at(0, 0.012 * s, 0).ball(0.0072 * s, MINT, 6, 4);
}
function thermalField(k: Kit): void {
  const edge = list(18, i => 0.33 + 0.05 * dice(i, 51)),
    ground = (f: number, y: number): V3[] => list(18, i => around(i * 20, edge[i] * f, y + 0.008 * dice(i, 52)));
  k.loft([ground(1.06, -0.06), ground(0.96, 0.003), ground(0.4, 0.012), ground(0.05, 0.012)], UMBER, {
    crease: 40,
    end: true,
    into: SULPHUR,
    part: (i, j) => (i === 1 ? 0.7 * dice(j, 53) : 0.25),
  });
  const inside = [SULPHUR, RUSTY, stuff('concrete', '#c9793a', { worn: 0, dirty: 0 }), UMBER];
  // from the great vent down to the front, tier by tier: x, z, how wide, how high
  const tiers: number[][] = [
    [-0.035, -0.14, 0.1, 0.138], [-0.13, -0.075, 0.068, 0.108], [0.055, -0.07, 0.074, 0.104], [-0.04, -0.015, 0.075, 0.08],
    [0.135, -0.015, 0.058, 0.07], [-0.165, 0.015, 0.056, 0.062], [0.045, 0.045, 0.066, 0.053], [-0.09, 0.075, 0.06, 0.042],
    [0.125, 0.075, 0.052, 0.036], [-0.2, 0.09, 0.044, 0.028], [-0.01, 0.13, 0.062, 0.026], [0.2, 0.035, 0.042, 0.04],
    [0.085, 0.15, 0.048, 0.018], [-0.125, 0.16, 0.05, 0.018], [-0.125, -0.2, 0.05, 0.066], [0.04, -0.235, 0.052, 0.05],
  ];
  for (const [i, [x, z, r, y]] of tiers.entries()) bowlOf(k.at(x, 0, z), r, y, i + 1, inside[i % 4]);
  for (const i of [3, 6, 10]) {
    // where the crust has split
    const [x, z, r, y] = tiers[i],
      p = list(6, (j): V3 => [x + r * (-0.6 + j * 0.24), y - 0.0035, z + r * 0.3 * sin(j * 2.3 + i)]);
    for (let j = 0; j < 5; j++) {
      const way = unit(sub(p[j + 1], p[j])),
        w = [0.002, 0.005, 0.006, 0.0045, 0.0028, 0.001],
        s = (q: V3, d: number): V3 => [q[0] - way[2] * d, q[1], q[2] + way[0] * d];
      k.face([s(p[j], w[j]), s(p[j + 1], w[j + 1]), s(p[j + 1], -w[j + 1]), s(p[j], -w[j])], FIRE);
    }
  }
  vent(k.at(-0.04, 0.115, -0.15), 0.056, 0.15, 1);
  vent(k.at(0.165, 0.02, -0.115), 0.042, 0.125, 2);
  vent(k.at(-0.235, 0.0, -0.075), 0.034, 0.085, 3);
  for (const [x, z, h, s] of [
    [0.245, 0.1, 0.14, 1.25], [0.285, 0.045, 0.105, 1.0], [0.215, 0.165, 0.09, 0.9], [-0.27, 0.02, 0.15, 1.25], [-0.285, 0.085, 0.1, 1.0],
    [-0.22, 0.17, 0.085, 0.9], [0.25, -0.07, 0.16, 1.2], [-0.17, -0.2, 0.17, 1.2], [0.02, 0.215, 0.07, 0.8], [0.09, -0.22, 0.19, 1.2],
  ])
    fan(k.at(x, 0, z), h, s);
}

// ---- an alloy vein ------------------------------------------------------------------------------------------
// Statement: a cliff that has split, and out of the split, stopped in the middle of falling, a cascade of gate alloy. No metal can form here.
// Something poured it. Somebody has been back since, and has cut from it: the cuts are as straight as a rule, and so are the bars.
const CUTFACE = bronze('#7da392', { bare: '#e6d3b0', worn: 1, dirty: 0, also: ['plaster', 0.6] });
/** The cascade, before anybody cut from it: a curtain down the split, and at its foot the lobes where it came to rest. */
function cascade(): Shape {
  const line = [
    [0.47, -0.215, 0.05], [0.4, -0.165, 0.062], [0.27, -0.13, 0.074], [0.14, -0.105, 0.092], [0.05, -0.07, 0.115], [-0.05, -0.04, 0.13],
  ]; // height, how far forward, half its width
  const curtain = field(
    (x, y, z) => {
      let i = 0;
      while (i < line.length - 2 && y < line[i + 1][0]) i++;
      const [a, b] = [line[i], line[i + 1]],
        t = clamp((a[0] - y) / (a[0] - b[0])),
        mid = mix(a[1], b[1], t * t * (3 - 2 * t)),
        wide = mix(a[2], b[2], t),
        u = (x + 0.012 - 0.02 * sin(y * 9)) / wide;
      const flute = 0.0085 * abs(sin(x * 88 + 2.6 * noise(x * 7, y * 3.2, 4))) ** 0.7 + 0.004 * noise(x * 46, y * 9, 2);
      return max((z - mid - 0.05 * (1 - min(1, u * u)) - flute) * 0.72, (abs(u) - 1) * wide, y - 0.46, -z - 0.27);
    },
    [0, 0.2, -0.15, 0.42],
  );
  const lobes = blend(
    0.03,
    ...(
      [
        [0.0, 0.06, 0.12, 0.05, 0.1], [0.115, 0.05, 0.1, 0.04, 0.085], [-0.125, 0.03, 0.095, 0.042, 0.075],
        [-0.03, 0.15, 0.08, 0.03, 0.06], [0.07, 0.15, 0.07, 0.026, 0.055],
      ] as number[][]
    ).map(([x, z, a, b, c]) => move(ellipsoid(a, b, c), x, -0.004, z)),
  );
  const rings = field((x, y, z) => {
    const d = lobes.d(x, y, z),
      r = Math.hypot(x, (z + 0.05) * 1.1);
    return (d - 0.0034 * sin(r * 170 + 4 * noise(x * 8, 1, z * 8)) * ease(-0.01, 0.02, y)) * 0.86;
  }, lobes.b);
  const saw = (w: number, h: number, d: number, x: number, y: number, z: number): Shape =>
    move(box(w / 2, h / 2, d / 2, 0.0015), x, y, z);
  return cut(
    blend(0.03, curtain, rings),
    union(saw(0.08, 0.09, 0.14, 0.16, 0.05, 0.1), saw(0.05, 0.055, 0.1, 0.098, 0.05, 0.15), saw(0.05, 0.072, 0.1, 0.075, 0.215, -0.07)),
    0.0012,
  );
}
function alloyVein(k: Kit): void {
  const CLIFF: [string, string] = ['#5b5658', '#857e7b'];
  rocks(
    k,
    [
      [-0.215, 0.13, -0.17, 0.15, 12], [-0.175, 0.33, -0.2, 0.115, 70], [0.2, 0.12, -0.18, 0.15, 200], [0.17, 0.3, -0.215, 0.115, 130],
      [0.3, 0.05, -0.1, 0.09, 260], [-0.31, 0.06, -0.08, 0.09, 30],
    ],
    CLIFF,
    { flat: 1.3, block: true, seed: 2 },
  );
  rocks(k, [[-0.01, 0.455, -0.245, 0.092, 24], [0.07, 0.44, -0.265, 0.06, 80]], CLIFF, { flat: 0.55, block: true, seed: 5 });
  rocks(k, [[-0.01, 0.13, -0.29, 0.13, 50], [0.02, 0.32, -0.3, 0.1, 110]], CLIFF, { flat: 1.3, block: true, seed: 11 });
  rocks(
    k,
    [
      [-0.325, 0.02, -0.05, 0.075, 40], [-0.265, 0.0, 0.045, 0.045, 90], [0.33, 0.01, 0.0, 0.062, 310], [-0.21, -0.005, 0.125, 0.03, 10],
      [0.29, -0.005, 0.13, 0.034, 160], [-0.13, -0.006, 0.19, 0.022, 220],
    ],
    CLIFF,
    { seed: 9 },
  );
  // what has been cut out of it: bars, stacked by somebody tidy, and the next one half free
  const pile = k.at(0.2, 0, 0.215, 14);
  for (const z of [-0.026, 0.026])
    pile.at(0, -0.02, z).block(0.12, 0.028, 0.012, stuff('slate', '#6a625c', { worn: 0.4, bare: '#a59a8f' }), { bevel: 0.0014 });
  for (const [x, y, a] of [[-0.036, 0, 0], [0, 0, 1], [0.036, 0, -1], [-0.018, 0.026, 2], [0.019, 0.026, -3], [0.002, 0.052, 5]])
    pile.at(x, 0.008 + y, 0, a).block(0.033, 0.0255, 0.088, CUTFACE, { bevel: 0.0022, corner: 0.0022 });
  k.at(0.19, -0.002, 0.092, -6).block(0.042, 0.05, 0.05, CUTFACE, { bevel: 0.0018 });
  // holes for the next cut, in a row, and pegs that mark it
  for (let i = 0; i < 6; i++)
    k.at(-0.075 + i * 0.022, 0.0385 - 0.004 * abs(i - 2.5), 0.105 + 0.004 * i, 0, -90).face(
      ngon(7, 0.0042).map(([x, y]): V3 => [x, y, 0]),
      stuff('slate', '#1f1c1b', { worn: 0, dirty: 0 }),
    );
  for (const [x, z] of [[-0.1, 0.165], [0.065, 0.225]]) {
    k.tube([[x, -0.02, z], [x + 0.004, 0.066, z]], 0.0026, 4, stuff('slate', '#8f8a84', { worn: 0 }));
    k.at(x + 0.004, 0.056, z).round([[0.0044, 0], [0.0044, 0.009]], 5, paintwork('#d8702c'));
  }
}
/** Copper where it stood still, green where it folded, and very bright where it has been rubbed. */
const poured = (p: V3, n: V3, m: Mat, ao: number, edge: number): void => {
  const inCut = abs(n[0]) > 0.985 || abs(n[1]) > 0.985 || abs(n[2]) > 0.985,
    k = noise(p[0] * 17, p[1] * 11, p[2] * 17),
    green = clamp(0.35 + 0.9 * k + (0.85 - ao) * 1.2 - 0.35 * n[1]),
    shine = clamp(edge * 1.1) * 0.5;
  const c =
    inCut && p[1] < 0.31 && p[1] > 0.004
      ? [0.6, 0.73, 0.66]
      : [mix(0.78, 0.26, green), mix(0.56, 0.54, green), mix(0.37, 0.48, green)];
  [m.r, m.g, m.b] = c.map(v => clamp(v + shine * 0.4)) as V3;
  m.glow = 0.05 + 0.05 * clamp(n[2]);
};

// ---- the five powers: what they build with ----------------------------------------------------------------------
const CERAMIC = paintwork('#c6bdaf', { worn: 0.35, bare: '#7d7770', dirty: 0.4 }),
  OXBLOOD = paintwork('#7a2422', { worn: 0.5, bare: '#c9a79a', dirty: 0.3 }),
  ASHEN = paintwork('#6f6d72', { worn: 0.5, bare: '#aaa6a4' }),
  RED = glowing('#ff4632', 0.8),
  REDDIM = glowing('#c2382a', 0.4);
/** A collar: a hoop that is broken in front, with a red point on each end. */
function collar(k: Kit, r: number, t: number, h: number, gap: number, of: Stuff = CERAMIC, n = 16): void {
  const p: V2[] = [[r - t, -h], [r + t * 0.7, -h], [r + t, -h * 0.5], [r + t, h * 0.5], [r + t * 0.7, h], [r - t, h], [r - t, -h]];
  k.round(p, n, of, { from: gap, to: 360 - gap, crease: 24 });
  for (const s of [-1, 1]) {
    const end = k.at(0, 0, 0, s * gap);
    end.face((s > 0 ? [...p].reverse() : p).slice(1).map(([x, y]): V3 => [0, y, x]), of);
    end.at(-s * 0.0008, 0, r, -s * 90).patch(t * 1.1, h * 1.1, RED, 0);
  }
}
const chamferRect = (w: number, d: number, c: number): V2[] => [
  [-w / 2 + c, -d / 2], [w / 2 - c, -d / 2], [w / 2, -d / 2 + c], [w / 2, d / 2 - c], [w / 2 - c, d / 2], [-w / 2 + c, d / 2],
  [-w / 2, d / 2 - c], [-w / 2, -d / 2 + c],
];
const OCHRE = paintwork('#c08a34', { worn: 0.8, bare: '#5b5148' }),
  SEA = paintwork('#2f7c7a', { worn: 0.8, bare: '#8a7a66' }),
  CREAM = paintwork('#d6c9a8', { worn: 0.6 }),
  IRON = steel('#50525a', { worn: 0.8 }),
  BRICK = paintwork('#a04f36', { worn: 0.8, bare: '#5b5148' }),
  ROPE = stuff('leather', '#a98a5c', { worn: 0 });
const IVORY = paintwork('#d9d6c8', { worn: 0.2, dirty: 0.3, bare: '#a9b7c4' }),
  MIST = steel('#8fa5b8', { worn: 0.4, dirty: 0.2 }),
  THREAD = glowing('#69b4ff', 0.66),
  THOUGHT = glowing('#a9d2ff', 0.62);
const HOVERING = [IVORY, THREAD, MIST].map(s => like(s, { sway: 0.8 }));
/** A relay: a small flying thing that keeps somebody connected. Nobody has ever seen one land. */
function relay(k: Kit, r: number): void {
  const [IVORY, THREAD, MIST] = HOVERING;
  k.round([[0, -r * 1.9], [r * 0.34, -r * 0.7], [r * 0.95, -r * 0.24], [r, -r * 0.17]], 7, IVORY, { crease: 30 });
  k.round([[r * 0.86, -r * 0.17], [r * 0.86, r * 0.17]], 7, THREAD);
  k.round([[r, r * 0.17], [r * 0.95, r * 0.24], [r * 0.3, r * 0.66], [0, r * 1.15]], 7, IVORY, { crease: 30, start: true });
  for (const a of [40, 160, 280]) k.bar(around(a, r * 0.9, 0), around(a, r * 1.55, r * 0.34), r * 0.16, r * 0.1, MIST);
}
const HUSH = stuff('leather', '#a9a2a0', { worn: 0, dirty: 0.25, vary: 0.02 }),
  LAVENDER = stuff('leather', '#8f84ab', { worn: 0, dirty: 0.2, vary: 0.02 }),
  GREYED = stuff('leather', '#7d7883', { worn: 0, dirty: 0.25, vary: 0.02 }),
  SEAM = stuff('leather', '#5d5766', { worn: 0, dirty: 0 }),
  DUSK = glowing('#7058b8', 0.26);
/** Something stuffed: so wide, so high, so thick, standing on y = 0. `quilt` is how many times it is stitched down across; a large one is made of fewer pieces. `piped` gives it a cord along its edge and buttons. */
function cushion(k: Kit, w: number, h: number, d: number, of: Stuff, quilt = 0, large = false, piped = !large): void {
  const n = large ? 10 : 12,
    rows = 6 + quilt * 2,
    ring = (i: number): V3[] => {
      const t = i / rows,
        a = (t - 0.5) * PI,
        v = 0.5 + 0.5 * Math.sign(sin(a)) * abs(sin(a)) ** 0.8,
        f = max(0.02, cos(a)) ** 0.42,
        stitch = quilt && i > 1 && i < rows - 1 ? abs(cos(v * PI * (quilt + 1))) ** 7 : 0;
      return list(n, j => {
        const b = (j / n) * PI * 2,
          c = cos(b),
          q = sin(b);
        return [
          Math.sign(q) * abs(q) ** 0.7 * w * 0.5 * f * (1 - 0.05 * stitch),
          v * h,
          Math.sign(c) * abs(c) ** 0.75 * d * 0.5 * f * (1 - 0.38 * stitch),
        ];
      });
    };
  const seam = (i: number): number => {
    const a = (i / rows - 0.5) * PI,
      v = 0.5 + 0.5 * Math.sign(sin(a)) * abs(sin(a)) ** 0.8;
    return quilt && i > 1 && i < rows - 1 ? 0.7 * abs(cos(v * PI * (quilt + 1))) ** 8 : 0;
  };
  k.loft(list(rows + 1, ring), of, { crease: 89, start: true, end: true, into: SEAM, part: seam });
  if (!piped) return;
  const edge = (i: number, s: number): V3 => {
      const p = ring(i)[Math.round(n / 4)];
      return [s * (p[0] + 0.0008), p[1], 0];
    },
    up = list(Math.ceil((rows - 1) / 2), i => edge(min(rows - 1, i * 2 + 1), 1));
  k.tube([...up, ...[...up].reverse().map((p): V3 => [-p[0], p[1], p[2]])], h * 0.0085 + 0.0012, 3, SEAM, { crease: 80 });
  for (let q = 1; q <= quilt; q++)
    for (const x of [-0.2, 0.2])
      k.at(x * w, (q / (quilt + 1)) * h, d * 0.31, 0, 90).round([[w * 0.036, 0], [w * 0.026, w * 0.03], [0, w * 0.036]], 5, SEAM);
}
const PATCHED = ['#3f7a88', '#b5483a', '#c4963b', '#5f8450', '#b9b1a0'].map(c =>
    paintwork(c, { worn: 1, bare: '#8a5a3c', dirty: 0.9 }),
  ),
  OLDSTEEL = steel('#66625d', { worn: 0.8, bare: '#a3623c', dirty: 0.8 }),
  PALLID = paintwork('#bcb8b2', { worn: 0.3 }),
  WIRE = paintwork('#2e2c2e', { worn: 0 });
const RUSTY2 = steel('#7a4f3a', { worn: 0.6, bare: '#b98662', dirty: 0.6 });

// ---- the Citadel of the Reign -------------------------------------------------------------------------------
// Statement: a house like a blade, exactly the same on both sides, held upright by two larger ones. Broken hoops hang round it, each with a
// red point on either end, the way they hang round a neck. There are six doors, one inside the other. In front stands the same small post,
// again and again: nobody walks in here uncounted. Not one window is warm.
const CORE = steel('#474549', { worn: 0.3 }),
  SLITS = glowing('#ff4632', 0.55);
function citadel(k: Kit): void {
  k.at(0, -0.075, -0.015).prism(chamferRect(0.54, 0.37, 0.07), 0.1, ASHEN, { bevel: 0.005, corner: 0 });
  k.at(0, 0.025, -0.03).prism(chamferRect(0.43, 0.27, 0.05), 0.028, CERAMIC, { bevel: 0.003, corner: 0 });
  k.at(0, 0.0245, 0.104).stairs(0.11, 0.0285, 0.045, 3, CERAMIC, ASHEN);
  k.at(0, -0.02, 0.169).stairs(0.13, 0.045, 0.04, 3, ASHEN, null);
  const up = k.at(0, 0.053, -0.035);
  /** One stage of the tower: a dark core behind upright fins, with a red slit between every two of them. */
  const stage = (y: number, h: number, w: number, d: number, n: number): void => {
    const g = up.at(0, y, 0),
      across = (w * 1.0) / n,
      deep = (d * 0.86) / 3;
    g.block(w * 0.9, h, d * 0.88, CORE, { bevel: 0 });
    for (const back of [0, 180]) {
      const f = g.at(0, 0, 0, back).at(0, 0, d * 0.44);
      for (let i = 0; i <= n; i++)
        f.at((i - n / 2) * across, 0, 0.002).prism(
          [[-0.0036, 0.013], [0.0036, 0.013], [0.0062, -0.004], [-0.0062, -0.004]],
          h,
          CERAMIC,
          { bevel: 0, open: true },
        );
      for (let i = 0; i < n; i++) f.at((i + 0.5 - n / 2) * across, h * 0.46, 0.0012).patch(0.0062, h * 0.62, SLITS, 0);
    }
    for (const s of [90, -90]) {
      const f = g.at(0, 0, 0, s).at(0, 0, w * 0.45);
      for (let i = 0; i <= 3; i++)
        f.at((i - 1.5) * deep, 0, 0.002).prism(
          [[-0.0036, 0.013], [0.0036, 0.013], [0.0062, -0.004], [-0.0062, -0.004]],
          h,
          CERAMIC,
          { bevel: 0, open: true },
        );
      for (let i = 0; i < 3; i++) f.at((i - 1) * deep, h * 0.46, 0.0012).patch(0.0062, h * 0.62, SLITS, 0);
    }
    g.at(0, h * 0.86, 0).prism(chamferRect(w * 1.1, d * 1.12, 0.018), h * 0.1, OXBLOOD, { bevel: 0.0016, corner: 0 });
    g.at(0, h * 0.96, 0).prism(chamferRect(w * 1.18, d * 1.2, 0.02), 0.0105, CERAMIC, { bevel: 0.0028, corner: 0, bottom: true });
  };
  stage(0, 0.175, 0.184, 0.15, 6);
  stage(0.178, 0.138, 0.146, 0.12, 5);
  stage(0.319, 0.1, 0.108, 0.092, 4);
  // a crown that has been split, and what looks out of it
  up.at(0, 0.424, 0).both(q =>
    q.prism(
      [[0.0052, -0.03], [0.0052, 0.03], [0.026, 0.03], [0.042, 0.012], [0.042, -0.012], [0.026, -0.03]],
      0.17,
      CERAMIC,
      { bevel: 0, corner: 0, taper: [0.34, 0.3] },
    ),
  );
  up.at(0, 0.424, 0).block(0.0105, 0.1, 0.034, RED, { bevel: 0, taper: [0.5, 0.45] });
  // the two blades that hold it upright
  const great: V2[] = [
      [0.112, 0],
      [0.262, 0],
      [0.25, 0.07],
      [0.212, 0.23],
      [0.188, 0.4],
      [0.184, 0.53],
      [0.142, 0.592],
      [0.132, 0.46],
      [0.121, 0.34],
      [0.104, 0.2],
    ],
    inlay: V2[] = [[0.19, 0.045], [0.226, 0.045], [0.192, 0.23], [0.172, 0.39], [0.168, 0.5], [0.152, 0.525], [0.15, 0.4], [0.164, 0.23]];
  up.both(q => {
    q.at(0, 0, -0.014).plate(great, 0.028, CERAMIC, { bevel: 0.003, back: true });
    for (const s of [0, 180]) {
      const f = q.at(0, 0, 0, s),
        p = s ? inlay.map(([x, y]): V2 => [-x, y]) : inlay;
      f.at(0, 0, 0.0138).plate(p, 0.003, OXBLOOD, { bevel: 0.0012 });
      for (let i = 0; i < 6; i++)
        f.at((s ? -1 : 1) * (0.129 + 0.0035 * i - (i > 3 ? 0.004 * (i - 3) : 0)), 0.09 + i * 0.066, 0.0142).patch(0.0034, 0.03, SLITS);
    }
  });
  // hoops
  collar(up.at(0, 0.252, 0), 0.158, 0.0092, 0.0092, 36, CERAMIC, 20);
  collar(up.at(0, 0.378, 0), 0.121, 0.0078, 0.0082, 36, CERAMIC, 18);
  collar(up.at(0, 0.488, 0), 0.078, 0.006, 0.007, 36, CERAMIC, 14);
  // six doors, one inside the other
  for (let i = 0; i < 6; i++) {
    const w = 0.026 + i * 0.0068,
      h = 0.112 + i * 0.0105,
      t = 0.0062,
      g = up.at(0, 0, 0.074 + i * 0.0072);
    g.plate(
      [[-w, 0], [-w, h], [w, h], [w, 0], [w - t, 0], [w - t, h - t], [-w + t, h - t], [-w + t, 0]],
      0.0075,
      i % 2 ? OXBLOOD : CERAMIC,
      { bevel: 0.0014 },
    );
  }
  up.at(0, 0.054, 0.0752).patch(0.042, 0.108, CORE);
  up.at(0, 0.058, 0.0762).patch(0.0042, 0.09, RED);
  // those who count
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const g = k.at(s * (0.092 + i * 0.047), 0.02, 0.146 - i * 0.011, s * i * 4);
      g.prism(
        [[-0.0125, 0], [-0.007, 0.0095], [0.007, 0.0095], [0.0125, 0], [0.007, -0.0095], [-0.007, -0.0095]],
        0.092,
        CERAMIC,
        { bevel: 0.002, corner: 0, taper: [0.7, 0.75] },
      );
      g.at(0, 0.062, 0.0079, 0, -1.4).patch(0.0034, 0.028, RED);
      g.at(0, 0.03, 0).prism(
        [[-0.0128, 0], [-0.0072, 0.0098], [0.0072, 0.0098], [0.0128, 0], [0.0072, -0.0098], [-0.0072, -0.0098]],
        0.007,
        OXBLOOD,
        { bevel: 0, corner: 0 },
      );
    }
}

// ---- the Longtow --------------------------------------------------------------------------------------------
// Statement: three fat ships that never land, tied up one above the other to the same mast, each in the colour of another clan and mended
// in all the others. At its foot is the wall where they trade: every lamp is one piece of news, and it burns lower the more people know it.
interface Hauler {
  l: number;
  r: number;
  paint: Stuff;
  mark: Stuff;
  mend: Stuff;
  seed: number;
  bales?: number;
}
/** A hauler along x, bow at -x, hanging round its own middle. */
function hauler(k: Kit, { l, r, paint: main, mark, mend, seed, bales = 0 }: Hauler): void {
  const n = 10,
    ts = [0, 0.03, 0.09, 0.26, 0.44, 0.62, 0.8, 0.92, 1],
    fat = [0.62, 0.84, 0.97, 1, 1, 1, 0.97, 0.88, 0.7];
  const ring = (i: number, out = 0): V3[] =>
    list(n, j => {
      const a = ((j + 0.5) / n) * PI * 2,
        c = cos(a),
        s = sin(a),
        R = r * fat[i] + out,
        q = (abs(c) ** 3.6 + abs(s) ** 3.6) ** (-1 / 3.6);
      return [(ts[i] - 0.5) * 2 * l, s * q * R * (s < 0 ? 1.1 : 0.95), c * q * R];
    });
  const skin = (b: number, j: number): Stuff =>
    b === 2 || b === 6 ? mark : dice(floor(j / 2), b, seed) < 0.22 ? mend : dice(j, b, seed + 3) < 0.12 ? CREAM : main;
  k.loft(ts.map((_, i) => ring(i)), skin, { crease: 26, start: true, end: true, out: true });
  for (const i of [2, 4, 6]) {
    const q = ring(i, 0.001);
    q.forEach((a, j) => {
      const c = q[(j + 1) % n],
        w = 0.0017,
        p: V3[] = [[a[0] - w, a[1], a[2]], [a[0] + w, a[1], a[2]], [c[0] + w, c[1], c[2]], [c[0] - w, c[1], c[2]]];
      k.face(p, IRON, true);
    });
  }
  for (const [x, s, lit] of [[-0.3, 1, 1], [-0.05, 1, 1], [0.2, 1, 0], [0.42, 1, 1], [0.1, -1, 1]])
    k.at(x * l, r * 0.16, s * r * 0.985, s > 0 ? 0 : 180).window(0, 0, IRON, lit ? glowing('#ffb55e', 0.62) : lamplight(), {
      outline: ngon(7, r * 0.135),
      rim: r * 0.07,
      deep: 0.005,
    });
  k.at(-l - 0.004, -r * 0.05, 0, -90)
    .at(0, 0, 0, 0, 90)
    .tube(list(9, i => around(i * 45, r * 0.26, 0.006)), r * 0.075, 5, IRON);
  // the bridge sits across the bow, as wide as the ship; behind it the winch, a boom for cargo, a funnel, engines
  const top = r * 0.94,
    bridge = k.at(-l * 0.8, r * 0.38, 0),
    out: V2[] = [[-r * 0.52, -r * 1.02], [r * 0.5, -r * 1.12], [r * 0.5, r * 1.12], [-r * 0.52, r * 1.02]];
  bridge.prism(out, r * 0.86, CREAM, { bevel: 0.003, corner: 0.004, batter: 0.0025 });
  bridge.at(0, r * 0.84, 0).prism(out.map(([x, z]): V2 => [x * 1.12, z * 1.06]), r * 0.13, mark, { bevel: 0.002, corner: 0.003 });
  bridge.at(-r * 0.505, r * 0.52, 0, -90, -2).patch(r * 1.7, r * 0.3, glowing('#ffc274', 0.55), 0.0012);
  for (const z of [-0.34, 0, 0.34]) bridge.at(-r * 0.505, r * 0.52, z * r, -90, -2).patch(r * 0.07, r * 0.32, IRON, 0.0022);
  for (const s of [-1, 1])
    bridge
      .at(-r * 0.02, r * 0.52, s * r * 1.05, s > 0 ? 0 : 180, -2)
      .patch(r * 0.62, r * 0.28, s > 0 ? glowing('#ffc274', 0.55) : lamplight(), 0.0016);
  const winch = k.at(l * 0.24, top + r * 0.2, 0, 0, 90);
  winch.round(
    [[r * 0.3, -r * 0.36], [r * 0.3, -r * 0.28], [r * 0.19, -r * 0.27], [r * 0.19, r * 0.27], [r * 0.3, r * 0.28], [r * 0.3, r * 0.36]],
    8,
    b => (b === 2 ? ROPE : IRON),
    { start: true, end: true },
  );
  for (const s of [-1, 1]) k.at(l * 0.24, top - 0.004, s * r * 0.42).block(r * 0.22, r * 0.34, r * 0.08, mark, { bevel: 0 });
  k.bar([l * 0.1, top - 0.004, 0], [-l * 0.36, top + r * 1.05, 0], r * 0.13, r * 0.13, mark);
  k.bar([-l * 0.13, top - 0.004, 0], [-l * 0.13, top + r * 0.62, 0], r * 0.1, r * 0.1, IRON);
  k.tube([[-l * 0.36, top + r * 1.03, 0], [-l * 0.36, top + r * 0.5, 0]], 0.0013, 3, IRON);
  k.at(-l * 0.36, top + r * 0.3, 0).block(r * 0.2, r * 0.22, r * 0.12, IRON, { bevel: 0.001 });
  k.at(l * 0.6, top - 0.006, 0).round(
    [[r * 0.24, 0], [r * 0.2, r * 0.5], [r * 0.25, r * 0.53], [r * 0.25, r * 0.66], [r * 0.17, r * 0.66], [0, r * 0.5]],
    9,
    b => (b < 1 ? mark : IRON),
  );
  for (const [z, y] of [[0.42, 0.24], [-0.42, 0.24], [0, -0.46]])
    k.at(l - 0.006, y * r, z * r, 0, 0, -90).round(
      [[r * 0.24, 0], [r * 0.27, r * 0.1], [r * 0.38, r * 0.4], [r * 0.32, r * 0.4], [0, r * 0.16]],
      8,
      b => (b < 3 ? IRON : glowing('#ffa24e', 0.5)),
    );
  for (let i = 0; i < bales; i++) {
    const g = k.at((i - (bales - 1) / 2) * l * 0.44, -r * 1.75, 0);
    g.block(l * 0.36, r * 0.62, r * 1.02, [mend, CREAM, mark][i % 3], { bevel: 0.004, corner: 0.004, bottom: true });
    for (const x of [-0.1, 0.1]) g.at(x * l, -0.001, 0).block(0.0052, r * 0.66, r * 1.06, IRON, { bevel: 0 });
  }
}
function moorings(k: Kit): void {
  const X = 0.02,
    Z = -0.12,
    mast = k.at(X, 0, Z),
    HI = 0.6,
    foot = [90, 210, 330].map(a => around(a, 0.06, -0.05)),
    head = [90, 210, 330].map(a => around(a, 0.024, HI));
  k.at(X, -0.06, Z).prism(ngon(8, 0.105, 22.5), 0.076, IRON, { bevel: 0.004, corner: 0 });
  for (let i = 0; i < 3; i++) mast.bar(foot[i], head[i], 0.0125, 0.0125, IRON);
  for (let l = 0; l < 5; l++)
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3,
        a = 0.12 + l * 0.155;
      mast.bar(between(foot[i], head[i], a), between(foot[j], head[j], a + 0.145), 0.0055, 0.0055, l % 2 ? OCHRE : IRON);
    }
  // the ships, and the arms that hold them
  hauler(k.at(-0.045, 0.176, 0.085, 9, 0, -2), { l: 0.245, r: 0.066, paint: OCHRE, mark: SEA, mend: CREAM, seed: 3 });
  hauler(k.at(0.105, 0.352, -0.01, -34, 0, 3), { l: 0.18, r: 0.052, paint: SEA, mark: CREAM, mend: OCHRE, seed: 8, bales: 2 });
  hauler(k.at(-0.085, 0.482, -0.055, 32, 0, 4), { l: 0.135, r: 0.041, paint: BRICK, mark: OCHRE, mend: SEA, seed: 5, bales: 2 });
  for (const [y, x, z] of [[0.165, -0.01, 0.03], [0.34, 0.085, -0.045], [0.47, -0.055, -0.075]]) {
    k.bar([X, y, Z], [x, y, z], 0.016, 0.013, OCHRE);
    mast.at(0, y - 0.01, 0).prism(ngon(6, 0.052, 0), 0.007, IRON, { bevel: 0.0015, corner: 0, bottom: true });
  }
  mast.at(0, HI - 0.008, 0).round(
    [[0.036, 0], [0.036, 0.008], [0.016, 0.012], [0.012, 0.036], [0, 0.036]],
    9,
    b => (b < 1 ? OCHRE : IRON),
    { start: true },
  );
  mast.at(0, HI + 0.046, 0).ball(0.0145, glowing('#ffd99a', 0.95), 8, 6);
  mast.at(0.028, 0.02, 0.044, 28, -5.4).ladder(0.026, 0.42, OCHRE, 0.042);
  // legs for the big one, and the way on board
  for (const [x, z] of [[-0.18, 0.12], [-0.17, 0.06], [0.06, 0.09], [0.07, 0.035]]) {
    k.bar([x * 1.02, -0.04, z + (z > 0.08 ? 0.03 : -0.03)], [x, 0.125, z], 0.015, 0.015, IRON);
    k.at(x * 1.02, -0.012, z + (z > 0.08 ? 0.03 : -0.03)).round([[0.019, 0], [0.019, 0.014], [0.009, 0.018]], 8, OCHRE);
  }
  k.at(-0.055, 0.0, 0.158, 9).stairs(0.05, 0.115, 0.085, 7, IRON, OCHRE);
  k.at(-0.055, 0.118, 0.155, 9).plate(
    [[-0.026, 0], [0.026, 0], [0.026, 0.062], [0.016, 0.074], [-0.016, 0.074], [-0.026, 0.062]],
    0.006,
    IRON,
    { bevel: 0.0014 },
  );
  k.at(-0.055, 0.118, 0.161, 9).at(0, 0.034, 0).patch(0.038, 0.058, glowing('#ffb55e', 0.5));
  // the wall of news
  const wall = k.at(0.2, 0, 0.165, 24);
  for (const x of [-0.092, 0.092]) wall.bar([x, -0.05, 0], [x, 0.176, 0], 0.0105, 0.0105, OCHRE);
  wall.bar([-0.104, 0.172, 0], [0.104, 0.172, 0], 0.012, 0.009, SEA);
  for (const y of [0.123, 0.075]) wall.bar([-0.092, y, 0], [0.092, y, 0], 0.006, 0.006, IRON);
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 5; i++) {
      const x = -0.07 + i * 0.035 + (row % 2 ? 0.008 : -0.004),
        y = [0.167, 0.12, 0.072][row] - 0.014,
        fresh = dice(i, row, 17);
      if (dice(i, row, 19) < 0.14) continue;
      wall.at(x, y, 0).round(
        [[0.0052, -0.0125], [0.0074, -0.009], [0.0074, 0.004], [0.003, 0.0105]],
        6,
        b =>
          b === 1
            ? fresh > 0.2
              ? glowing(fresh > 0.72 ? '#fff0c8' : fresh > 0.45 ? '#ffc266' : '#c8722c', 0.3 + fresh * 0.6)
              : stuff('plaster', '#453c36', { worn: 0 })
            : IRON,
        { start: true },
      );
    }
  crate(k.at(0.135, 0, 0.235, 40), 0.048, 0.038, 0.036, CREAM, SEA);
  crate(k.at(0.185, 0, 0.255, -6), 0.044, 0.034, 0.034, BRICK, CREAM);
  crate(k.at(0.16, 0.038, 0.242, 18), 0.036, 0.028, 0.03, OCHRE, IRON);
  crate(k.at(-0.27, 0, 0.09, 24), 0.05, 0.042, 0.04, SEA, OCHRE);
  crate(k.at(-0.245, 0, 0.16, -30), 0.036, 0.028, 0.03, CREAM, BRICK);
  // lines
  for (const [a, b, d] of [
    [[-0.29, 0.17, 0.125], [-0.33, 0.0, 0.17], 0.012],
    [[0.25, 0.37, 0.095], [0.33, 0.0, 0.05], 0.05],
    [[-0.195, 0.49, 0.015], [-0.32, 0.0, -0.05], 0.05],
  ] as [V3, V3, number][]) {
    k.cable(a, b, d, 0.0034, ROPE, 5);
    k.at(b[0], 0, b[2]).round(
      [[0.016, -0.04], [0.016, 0.012], [0.021, 0.016], [0.021, 0.024], [0, 0.027]],
      8,
      b2 => (b2 < 1 ? IRON : OCHRE),
    );
  }
}

// ---- the Colloquy -------------------------------------------------------------------------------------------
// Statement: one long shelf that climbs and climbs, with a light along its edge. On it stand their memories, rods of glass with something
// moving in them, nine thousand years deep. One is black. Open ribs wind round it, and small things fly from one thought to the next.
const SLATEBLUE = like(MIST, { rgb: MIST.rgb.map(v => v * 0.72) as V3 });
function gallery(k: Kit): void {
  const TURNS = 3.15,
    Y0 = 0.026,
    RISE = 0.137,
    edge = (t: number): number => mix(0.242, 0.098, (t / TURNS) ** 0.8),
    wide = (t: number): number => mix(0.094, 0.06, t / TURNS),
    steps = 46;
  const at = (t: number, r: number, y: number): V3 => around(-24 + t * 360, r, Y0 + t * RISE + y);
  const rings = list(steps + 1, i => {
    const t = (i / steps) * TURNS,
      R = edge(t),
      w = wide(t);
    return [
      at(t, R - 0.004, -0.009), at(t, R, -0.002), at(t, R, 0.0055), at(t, R - 0.004, 0.0075), at(t, R - w, 0.003), at(t, R - w, -0.004),
    ];
  });
  k.loft(rings, (_b, j) => (j === 1 ? THREAD : IVORY), { crease: 30, start: true, end: true, out: true });
  // the memories
  let last = 0;
  for (let i = 0; i < 62; i++) {
    const t = 0.1 + (i / 61) * (TURNS - 0.2),
      R = edge(t);
    if (dice(i, 61) < 0.12) continue;
    const black = i === 9,
      h = black ? 0.05 : 0.028 + 0.026 * dice(i, 62),
      lit = 0.3 + 0.65 * dice(i, 63),
      p = at(t, R - 0.0135, 0.0065),
      g = k.at(...p);
    g.round(
      [[0.0036, 0], [0.0036, h], [0, h + 0.004]],
      4,
      black
        ? stuff('glassy', '#0e1016', { worn: 0, dirty: 0 })
        : glowing(lit > 0.66 ? '#cfe4ff' : lit > 0.42 ? '#83bbff' : '#5a86d8', 0.28 + 0.34 * lit),
      { crease: 0 },
    );
    if (i - last > 5 || black) {
      g.round([[0.0072, -0.001], [0.0072, 0.004], [0.0036, 0.005]], 6, MIST);
      last = i;
    }
  }
  // open ribs that lean with the climb
  for (let i = 0; i < 6; i++) {
    const p = list(9, (q): V3 => {
      const y = q / 8,
        r = 0.3 - 0.052 * y - 0.19 * y ** 2.6;
      return around(i * 60 + 12 + y * 96, r, -0.05 + y * 0.63);
    });
    k.tube(p, [0.011, 0.0098, 0.009, 0.0084, 0.0078, 0.0072, 0.0062, 0.0048, 0.0028], 5, MIST);
    k.at(...around(i * 60 + 12, 0.3, 0), i * 60 + 12).round([[0.024, -0.04], [0.021, 0.008], [0.012, 0.014]], 8, IVORY);
  }
  // the stem in the middle, and what holds the shelf to it
  k.round(
    [[0.075, -0.05], [0.07, 0.016], [0.04, 0.024], [0.022, 0.05], [0.014, 0.2], [0.0105, 0.42], [0.0065, 0.52]],
    10,
    IVORY,
    { crease: 40 },
  );
  for (const [y, r] of [[0.09, 0.0215], [0.2, 0.0165], [0.31, 0.0145]])
    k.at(0, y, 0).round([[r - 0.002, 0], [r, 0.003], [r, 0.009], [r - 0.002, 0.012]], 10, THREAD);
  for (let i = 0; i < 12; i++) {
    const t = 0.16 + i * 0.26,
      q = at(t, edge(t) - wide(t) + 0.004, -0.004);
    k.tube([[0, q[1] - 0.022, 0], q], [0.005, 0.0034], 4, MIST);
  }
  k.at(0, 0.545, 0).round([[0.006, -0.03], [0.017, -0.012], [0.02, 0.0], [0.014, 0.018], [0, 0.04]], 8, THOUGHT, { crease: 70 });
  k.at(0, 0.512, 0).round([[0.02, 0], [0.026, 0.004], [0.02, 0.008]], 9, IVORY, { start: true });
  // a quiet floor, so that the shelf stands out from whatever grows or lies around it
  k.round([[0.268, -0.06], [0.268, 0.003], [0.262, 0.005], [0.155, 0.005], [0, 0.005]], 24, b => (b === 3 ? SLATEBLUE : b ? MIST : IVORY), { crease: 25 });
  for (const [r, from, to] of [[0.155, -20, 200], [0.21, 60, 300]]) {
    k.round([[r + 0.003, 0.0052], [r, 0.0075], [r - 0.003, 0.0052]], Math.round((to - from) / 15), THREAD, { from, to, crease: 80 });
  }
  // where one walks in
  k.at(...around(-24, 0.205, 0), -24 - 90)
    .at(0, 0, -0.002)
    .stairs(0.072, Y0 + 0.007, 0.056, 3, IVORY, MIST);
  k.round(
    [[0.335, -0.06], [0.33, 0.004], [0.322, 0.008], [0.276, 0.008], [0.27, 0.004], [0.265, -0.06]],
    30,
    b => (b === 2 ? IVORY : MIST),
    { from: 8, to: 312, crease: 25 },
  );
  for (const [a, r, y, s] of [
    [-52, 0.27, 0.2, 0.0155], [38, 0.25, 0.3, 0.0135], [70, 0.3, 0.13, 0.015], [-14, 0.21, 0.4, 0.012], [120, 0.24, 0.38, 0.012],
    [-100, 0.28, 0.32, 0.0135], [16, 0.32, 0.18, 0.0125], [200, 0.27, 0.25, 0.013],
  ])
    relay(k.at(...around(a, r, y), a + 30, 0, 7), s);
}

// ---- the Stillwrights ---------------------------------------------------------------------------------------
// Statement: a place that closed round something, like a bud. Upholstered walls as high as towers, stitched in rows, each ring of them lower
// than the one inside it, and not one hard edge anywhere. In front they leave a gap, as wide as one person. Inside it is a very dim violet,
// and nothing you say comes back.
function hush(k: Kit): void {
  const put = (a: number, r: number, w: number, h: number, d: number, of: Stuff, quilt: number, lean: number): void =>
    cushion(k.ring(a, r, -0.03).at(0, 0, 0, 0, -lean), w, h, d, of, quilt, true, abs(((a + 180) % 360) - 180) < 84);
  for (const [a, h, of] of [
    [58, 0.5, HUSH], [124, 0.55, GREYED], [184, 0.6, LAVENDER], [240, 0.53, GREYED], [302, 0.46, HUSH],
  ] as [number, number, Stuff][])
    put(a, 0.106, 0.142, h, 0.07, of, 2, 5);
  for (const [a, h, of] of [
    [36, 0.3, LAVENDER], [84, 0.36, GREYED], [128, 0.33, HUSH], [172, 0.38, HUSH], [216, 0.34, LAVENDER], [262, 0.37, HUSH],
    [316, 0.32, GREYED],
  ] as [number, number, Stuff][])
    put(a, 0.2, 0.158, h, 0.074, of, 2, 9);
  for (const [a, h, of] of [
    [29, 0.15, GREYED], [62, 0.19, HUSH], [98, 0.17, LAVENDER], [135, 0.2, GREYED], [172, 0.18, LAVENDER], [208, 0.2, HUSH],
    [244, 0.17, GREYED], [280, 0.19, LAVENDER], [322, 0.155, HUSH],
  ] as [number, number, Stuff][])
    put(a, 0.29, 0.168, h, 0.078, of, 1, 13);
  // somewhere to sit, for something as large as a cargo pod, and for you
  for (const [x, z, w, h, t, of] of [
    [0.0, 0.335, 0.07, 0.036, 12, LAVENDER],
    [-0.115, 0.36, 0.11, 0.05, -18, HUSH],
    [0.135, 0.365, 0.08, 0.042, 24, GREYED],
  ] as [number, number, number, number, number, Stuff][])
    cushion(k.at(x, -0.012, z, t), w, h + 0.012, w * 0.72, of, 0, true);
  k.at(0, 0.0, 0.06).ball(0.052, glowing('#6d55b8', 0.26), 8, 6, 2.6);
  k.at(0.0, 0.012, 0.21).prism(
    [[-0.032, 0.12], [0.034, 0.12], [0.03, -0.12], [-0.03, -0.12]].map(([x, z]): V2 => [x, z]),
    0.006,
    GREYED,
    { bevel: 0.002 },
  );
}

// ---- the Unbound --------------------------------------------------------------------------------------------
// Statement: a town inside somebody else's wreck. From above one sees a dead ship. From the front, where its side is gone, three floors of
// boxes in every colour, ladders, foil, and strings of lamps that do not match. Along the cables hang the collars they came in. All cut.
const FOILS = stuff('glassy', '#c79f4e', { worn: 0, dirty: 0.2, sway: 0.16 }),
  CUTTING = paintwork('#c9c2b8', { worn: 0.4, bare: '#8d3a2c' });
/** A box that somebody lives in: a door, a window, something over it, something next to it. Stands here, with its front along +z. */
function boxHome(k: Kit, w: number, h: number, d: number, c: number, seed: number, door: boolean): void {
  const own = PATCHED[c],
    other = PATCHED[(c + 2 + seed) % 5];
  k.at(0, 0, -d / 2).block(w, h, d, own, { bevel: 0.0024, corner: 0.0024 });
  for (let i = 0; i < 4; i++)
    k.at(w * (-0.42 + i * 0.28), h * 0.5, 0).patch(0.0028, h * 0.86, like(own, { rgb: own.rgb.map(v => v * 0.62) as V3 })); // pressed ribs
  const x = (seed % 2 ? -1 : 1) * w * 0.23;
  if (door) {
    k.at(x, 0.003, 0).window(0, 0, OLDSTEEL, stuff('plaster', '#2a2422', { worn: 0 }), {
      outline: [[-0.019, 0], [0.019, 0], [0.019, 0.095], [-0.019, 0.095]],
      rim: 0.004,
      deep: 0.005,
    });
    k.at(x + (seed % 2 ? 0.0085 : -0.0085), 0.05, 0.0022).patch(0.019, 0.088, glowing('#ffb45e', 0.5), 0);
    k.at(x + (seed % 2 ? -0.02 : 0.02), 0.004, 0.004, seed % 2 ? -64 : 64)
      .at(seed % 2 ? 0.017 : -0.017, 0, 0)
      .plate(rect(0.034, 0.092).map(([a, b]): V2 => [a, b + 0.046]), 0.004, other, { bevel: 0.001, back: true });
  }
  const lit = dice(seed, 5) < 0.75 ? glowing(['#ffb45e', '#ffd08a', '#ff9a6a'][seed % 3], 0.55) : lamplight();
  k.at(-x * (door ? 1 : 0.2), h * 0.6, 0).window(door ? 0.026 : 0.044, 0.026, OLDSTEEL, lit, { rim: 0.0035 });
  k.at(-x * (door ? 1 : 0.2), h * 0.6, 0.002).patch(0.0022, 0.026, OLDSTEEL);
}
function freetown(k: Kit): void {
  const CY = 0.182,
    RY = 0.215,
    RZ = 0.2,
    xs = [-0.37, -0.355, -0.3, -0.22, -0.13, -0.03, 0.07, 0.17, 0.26, 0.335],
    pinch = [0.3, 0.42, 0.74, 0.92, 0.98, 1, 1, 1, 1, 0.97];
  // the hull: most of its front has been torn out. Angles go from the front (0) over the top (90) to the back
  const open = (i: number): [number, number] => [52 + 26 * (dice(i, 81) - 0.5) - (i > 7 ? 26 : 0), 322 + 10 * (dice(i, 82) - 0.5)];
  const point = (i: number, a: number, in_: number, jag = 0): V3 => {
    const q = (a * PI) / 180,
      f = pinch[i];
    return [xs[i] + jag, CY - 0.035 * (1 - f) + sin(q) * (RY * f - in_), cos(q) * (RZ * f - in_)];
  };
  const ring = (i: number): V3[] => {
    const [a, b] = open(i);
    return [...list(12, j => point(i, mix(a, b, j / 11), 0)), ...list(7, j => point(i, mix(b, a, j / 6), 0.013))];
  };
  const DARKRUST = stuff('rust', '#4d382e', { worn: 0.3, dirty: 0.2 }),
    whole = (i: number, in_ = 0): V3[] => list(16, j => point(i, j * 22.5, in_));
  k.loft(
    [0, 1, 2, 3].map(i => whole(i)),
    (b, j) => (b === 2 ? PATCHED[1] : dice(j, b, 83) < 0.3 ? RUSTY2 : OLDSTEEL),
    { crease: 30, start: true, out: true },
  );
  k.loft([whole(3), whole(3, 0.014)], PATCHED[1], { crease: 0 });
  k.loft([whole(3, 0.014), whole(2, 0.03)], DARKRUST, { crease: 30 });
  k.at(xs[2] + 0.002, CY, 0, 90).face(whole(2, 0.03) .map(([, y, z]): V3 => [-z, y - CY, 0]) .reverse(), DARKRUST, true);
  k.loft(
    xs.slice(3).map((_, i) => ring(i + 3)),
    (b, j) => (j > 11 && j < 18 ? DARKRUST : dice(j, b, 83) < 0.24 ? RUSTY2 : OLDSTEEL),
    { crease: 30, start: true, end: true, out: true },
  );
  for (let i = 0; i < 9; i++) {
    // plates that were put on afterwards, from outside
    const b = 3 + (i % 6),
      a = 84 + 24 * (i % 5) + 14 * dice(i, 84),
      p = point(b, a, -0.002),
      q = (a * PI) / 180,
      g = k.along(p, [p[0], p[1] + sin(q), p[2] + cos(q)]);
    g.at(0.045, -0.002, 0).prism(
      rect(0.052 + 0.03 * dice(i, 85), 0.05 + 0.02 * dice(i, 86)),
      0.005,
      i % 3 ? RUSTY2 : PATCHED[i % 5],
      { bevel: 0.0014 },
    );
  }
  for (const [i, x] of [-0.2, -0.06, 0.09, 0.235].entries())
    k.tube(
      list(8, (j): V3 => {
        const a = ((-34 + j * (i % 2 ? 19 : 14)) * PI) / 180;
        return [x + 0.004 * sin(j * 2 + i), CY + sin(a) * RY * 0.96, cos(a) * RZ * 0.96];
      }),
      0.0072,
      4,
      RUSTY2,
    );
  // the engine ring at the end, and a door with a small window that one has to be let in through
  const stern = k.at(0.335, CY, 0, 0, 0, -90);
  stern.round(
    [[0.2, -0.02], [0.226, -0.006], [0.226, 0.02], [0.196, 0.034], [0.16, 0.02], [0.15, -0.01], [0, -0.01]],
    16,
    b => (b < 4 ? OLDSTEEL : b === 4 ? RUSTY2 : stuff('rust', '#4d382e', { worn: 0.3 })),
    { crease: 26 },
  );
  // floors, three of them
  const DECK = stuff('rust', '#7a5a45', { worn: 0.8, bare: '#c69a74', dirty: 0.4 });
  k.at(0.03, -0.05, 0.02).block(0.62, 0.075, 0.32, DECK, { bevel: 0.003 });
  k.at(0.03, 0.156, -0.03).block(0.55, 0.009, 0.22, DECK, { bevel: 0.0016, bottom: true });
  k.at(0.05, 0.283, -0.055).block(0.42, 0.008, 0.15, DECK, { bevel: 0.0016, bottom: true });
  const homes: [number, number, number, number, number, number, number, boolean][] = [
    [-0.175, 0.025, 0.052, 0.098, 0.116, 0.1, 1, true], [-0.066, 0.025, 0.03, 0.105, 0.108, 0.1, 0, false],
    [0.05, 0.025, 0.058, 0.1, 0.12, 0.1, 2, true], [0.163, 0.025, 0.034, 0.108, 0.112, 0.1, 4, true],
    [-0.145, 0.165, 0.02, 0.1, 0.106, 0.09, 2, false], [-0.032, 0.165, 0.034, 0.104, 0.11, 0.09, 3, true],
    [0.085, 0.165, 0.012, 0.098, 0.104, 0.09, 1, true], [0.195, 0.165, 0.022, 0.092, 0.1, 0.09, 0, false],
    [-0.05, 0.291, -0.012, 0.09, 0.072, 0.07, 4, false], [0.05, 0.291, 0.0, 0.094, 0.076, 0.07, 0, false],
    [0.15, 0.291, -0.02, 0.08, 0.066, 0.06, 2, false],
  ];
  for (const [i, [x, y, z, w, h, d, c, door]] of homes.entries())
    boxHome(k.at(x, y, z, (dice(i, 87) - 0.5) * 7), w, h, d, c, i, door);
  // ways up
  k.at(0.108, 0.025, 0.098, 0, -13).ladder(0.026, 0.142, PATCHED[4]);
  k.at(-0.094, 0.165, 0.062, 0, -15).ladder(0.026, 0.13, PATCHED[2]);
  k.rail([[0.13, 0.165, 0.074], [0.3, 0.165, 0.074]], 0.036, OLDSTEEL, { gap: 0.06 });
  k.rail([[-0.24, 0.165, 0.074], [-0.115, 0.165, 0.074]], 0.036, OLDSTEEL, { gap: 0.06 });
  // foil against the wind
  for (const [x, y, z, w, d, t] of [
    [-0.18, 0.146, 0.062, 0.1, 0.055, 20],
    [-0.03, 0.28, 0.042, 0.1, 0.05, 18],
    [0.17, 0.142, 0.046, 0.11, 0.062, 16],
  ]) {
    const g = k.at(x, y, z, 0, t),
      row = (v: number): V3[] =>
        list(6, i => [w * (i / 5 - 0.5), -0.006 * sin((PI * i) / 5) + 0.004 * (dice(i, x * 99, v) - 0.5), d * v]);
    g.loft([row(0), row(0.5), row(1)], FOILS, {
      open: true,
      thin: true,
      crease: 14,
      into: like(FOILS, { rgb: [0.97, 0.9, 0.7] }),
      part: (r, i) => dice(r, i, 88),
    });
    for (const s of [-1, 1]) g.bar([s * w * 0.47, 0, d], [s * w * 0.47, -0.038, 0.002], 0.003, 0.003, OLDSTEEL);
  }
  // lamps, none of them made for each other, and collars
  const hue = ['#ffb35c', '#ff7a5c', '#ffe09a', '#8fe0b0', '#ffb35c', '#9ac4ff', '#ffc98a'],
    string = (a: V3, b: V3, drop: number, n: number, every: number): void => {
      const p = slack(a, b, drop, n);
      k.tube(p, 0.0014, 3, like(WIRE, { sway: 0.22 }));
      p.slice(1, -1).forEach((q, i) => {
        if ((i + 1) % every) {
          k.at(q[0], q[1] - 0.0066, q[2]).ball(0.0052, like(glowing(hue[(i + n) % 7], 0.6), { sway: 0.22 }), 5, 3, 1.2);
          return;
        }
        const g = k.at(q[0], q[1] - 0.0235, q[2], 20 * dice(i, n), 8, 12 * (dice(i, 89) - 0.5)); // a collar, open where it was cut
        g.tube(
          list(8, (j): V3 => {
            const c = ((120 + j * 43) * PI) / 180;
            return [cos(c) * 0.0205, sin(c) * 0.021, 0];
          }),
          0.0042,
          4,
          like(CUTTING, { sway: 0.22 }),
          { caps: true },
        );
      });
    };
  string([-0.2, 0.335, 0.142], [0.235, 0.33, 0.146], 0.03, 13, 3);
  string([-0.235, 0.268, 0.165], [0.09, 0.262, 0.185], 0.034, 11, 4);
  string([0.09, 0.262, 0.185], [0.3, 0.268, 0.15], 0.026, 7, 3);
  string([0.235, 0.215, 0.176], [0.325, 0.02, 0.215], -0.012, 6, 9);
  // what stands outside
  crate(k.at(-0.235, 0, 0.215, 24), 0.052, 0.042, 0.04, PATCHED[1], PATCHED[4]);
  crate(k.at(-0.175, 0, 0.245, -14), 0.04, 0.032, 0.032, PATCHED[0], PATCHED[2]);
  for (const [i, [x, z]] of [[0.205, 0.215], [0.238, 0.2], [0.226, 0.236]].entries())
    k.at(x, 0, z).round(
      [[0.0155, -0.02], [0.0155, 0.014], [0.0145, 0.0155], [0.0155, 0.017], [0.0155, 0.042], [0.013, 0.044], [0, 0.0425]],
      9,
      PATCHED[[2, 0, 4][i]],
    );
  k.at(-0.02, -0.02, 0.18).stairs(0.09, 0.045, 0.05, 3, DECK, OLDSTEEL);
  dish(k.at(0.215, 0.425, -0.05, 26, -34), 0.034);
  k.tube([[0.215, 0.35, -0.06], [0.212, 0.42, -0.054]], 0.0042, 5, OLDSTEEL);
  k.tube([[-0.06, 0.38, -0.06], [-0.066, 0.5, -0.066]], [0.0044, 0.0018], 5, OLDSTEEL);
  k.bar([-0.09, 0.462, -0.064], [-0.04, 0.47, -0.064], 0.003, 0.003, OLDSTEEL);
  k.at(-0.066, 0.503, -0.066).spark(0.0056, glowing('#ff6a4a', 0.8));
  k.tube(curve([[0.29, 0.31, -0.1], [0.3, 0.33, 0.02], [0.292, 0.29, 0.09], [0.288, 0.17, 0.1], [0.29, 0.04, 0.09]], 2), 0.0092, 6, RUSTY2);
}

// ---- border markers: what each power leaves on a world that it says is its own --------------------------------
/** The Reign: a post that counts. The hoop hangs exactly at the height of a neck. */
function claimReign(k: Kit): void {
  k.at(0, -0.03, 0).prism(chamferRect(0.084, 0.064, 0.012), 0.036, ASHEN, { bevel: 0.0035, corner: 0 });
  for (const [x, z] of [[-0.031, 0.021], [0.031, 0.021], [-0.031, -0.021], [0.031, -0.021]])
    k.at(x, 0.006, z).round([[0.004, 0], [0.004, 0.0035], [0, 0.004]], 6, OXBLOOD);
  const body: V2[] = [[-0.024, 0], [-0.013, 0.013], [0.013, 0.013], [0.024, 0], [0.013, -0.013], [-0.013, -0.013]];
  k.at(0, 0.006, 0).prism(body, 0.075, CERAMIC, { bevel: 0, corner: 0, taper: 0.86, open: true });
  k.at(0, 0.081, 0).prism(body.map(([x, z]): V2 => [x * 1.02, z * 1.1]), 0.02, OXBLOOD, { bevel: 0.0016, corner: 0 });
  k.at(0, 0.101, 0).prism(
    body.map(([x, z]): V2 => [x * 0.84, z * 0.86]),
    0.095,
    CERAMIC,
    { bevel: 0, corner: 0, taper: [0.16, 0.5], open: true },
  );
  k.at(0, 0.196, 0).block(0.0062, 0.004, 0.011, CERAMIC, { bevel: 0.001 });
  k.both(q =>
    q.at(0, 0.005, -0.003).plate(
      [[0.0215, 0], [0.036, 0], [0.034, 0.016], [0.0272, 0.05], [0.0262, 0.082], [0.0215, 0.09]],
      0.006,
      OXBLOOD,
      { bevel: 0.0014, back: true },
    ),
  );
  k.at(0, 0.0905, 0.0135).window(0, 0, ASHEN, RED, { outline: ngon(8, 0.0045, 22), rim: 0.0026, deep: 0.004 });
  for (const y of [0.0095, 0.0705])
    k.at(0, y, 0).prism(
      body.map(([x, z]): V2 => [x * (1.045 - y * 1.2), z * (1.09 - y * 1.4)]),
      0.0042,
      ASHEN,
      { bevel: 0.0009, corner: 0 },
    );
  for (const s of [0, 180]) {
    // the same slit, again and again
    const f = k.at(0, 0, 0, s);
    f.at(0, 0.044, 0.0127, 0, -1.4).patch(0.0052, 0.05, RED);
    for (const x of [-0.0088, 0.0088])
      for (let i = 0; i < 5; i++)
        f.at(x, 0.024 + i * 0.0096, 0.0131 - i * 0.0002, 0, -1.4).patch(0.0044, 0.0026, stuff('plaster', '#3b3838', { worn: 0 }));
    f.at(0, 0.139, 0.0096, 0, -2.6).patch(0.0022, 0.046, REDDIM);
  }
  for (const s of [-1, 1]) k.bar([s * 0.02, 0.0915, 0], [s * 0.036, 0.1035, 0], 0.0036, 0.0036, ASHEN);
  collar(k.at(0, 0.106, 0), 0.04, 0.0044, 0.0058, 34);
}
/** One piece of news: a lamp in a cage. The more people know it, the dimmer it burns. */
function newsLamp(k: Kit, r: number, fresh: number): void {
  k.round(
    [[r * 0.7, -r * 1.35], [r, -r * 0.9], [r, r * 0.7], [r * 0.6, r * 1.25], [0, r * 1.3]],
    7,
    b =>
      b === 0 || b > 1
        ? IRON
        : fresh > 0.05
          ? glowing(fresh > 0.6 ? '#fff3cf' : fresh > 0.3 ? '#ffc56a' : '#c9742e', 0.25 + fresh * 0.75)
          : stuff('plaster', '#4a4038', { worn: 0 }),
    { start: true },
  );
}
/** The Longtow: a mooring for ships that will not be here for nine years, and the news they left behind. */
function claimLongtow(k: Kit): void {
  for (let i = 0; i < 4; i++) {
    const a = 45 + i * 90;
    k.bar(around(a, 0.03, 0.045), around(a, 0.061, -0.012), 0.011, 0.009, IRON, { bevel: 0.0014 });
    k.at(...around(a, 0.061, 0), a).round([[0.0125, -0.014], [0.0125, -0.001], [0.007, 0.003], [0, 0.003]], 7, SEA);
  }
  k.at(0, 0.02, 0).round(
    [
      [0.02, 0], [0.04, 0.012], [0.0445, 0.026], [0.0445, 0.032], [0.0425, 0.033], [0.0425, 0.04], [0.0445, 0.041], [0.0445, 0.05],
      [0.036, 0.066], [0.02, 0.074], [0.016, 0.078], [0.016, 0.09], [0.023, 0.092], [0.023, 0.099], [0, 0.101],
    ],
    12,
    b => (b === 0 ? IRON : b === 5 || b === 4 || b === 6 ? SEA : b < 9 ? OCHRE : b < 11 ? IRON : SEA),
    { crease: 26 },
  );
  k.at(0.0, 0.052, 0.0445).plate(
    [[-0.012, -0.01], [0.012, -0.01], [0.012, 0.01], [-0.012, 0.01]],
    0.003,
    CREAM,
    { bevel: 0.0012 },
  ); // a patch, bolted on
  k.at(0, 0.046, 0.053, 0, 90).tube(list(9, i => around(i * 45, 0.0115)), 0.0036, 5, IRON);
  k.tube(curve([[0.004, 0.036, 0.054], [0.02, 0.012, 0.062], [0.046, 0.003, 0.066], [0.074, 0.003, 0.052]], 3), 0.0036, 5, ROPE);
  k.at(0.082, 0, 0.042).both(q =>
    q.tube(list(9, i => around(i * 45, 0.015, 0.0035 + i * 0.0003)), 0.0036, 5, ROPE),
  );
  // the arm with the lamps
  k.tube([[0, 0.118, 0], [0, 0.182, 0]], [0.0058, 0.0042], 6, IRON);
  k.bar([-0.052, 0.176, 0], [0.04, 0.176, 0], 0.0048, 0.0062, OCHRE);
  for (const [x, drop, r, fresh] of [[-0.047, 0.022, 0.0118, 0.95], [-0.018, 0.031, 0.0092, 0.4], [0.034, 0.024, 0.0098, 0.14]]) {
    k.tube([[x, 0.175, 0], [x, 0.176 - drop + r, 0]], 0.0012, 3, IRON);
    newsLamp(k.at(x, 0.174 - drop, 0), r, fresh);
  }
}
/** A rod of glass with something remembered in it, standing in its holder. */
function rod(k: Kit, h: number, r: number, lit: number): void {
  k.round([[r * 1.7, 0], [r * 1.7, r * 1.6], [r * 1.1, r * 2]], 6, MIST, { start: true });
  k.round(
    [[r, r], [r, h], [0, h + r]],
    5,
    lit > 0 ? glowing(lit > 0.7 ? '#d8ecff' : '#8fc4ff', 0.35 + lit * 0.4) : stuff('glassy', '#14161d', { worn: 0, dirty: 0 }),
  );
}
/** The Colloquy: one memory of theirs on a mast that winds upwards, and three relays that keep it company. */
function claimColloquy(k: Kit): void {
  for (const a of [30, 150, 270])
    k.tube(
      curve([around(a, 0.004, 0.06), around(a + 14, 0.013, 0.024), around(a + 26, 0.045, -0.012)], 3),
      [0.0032, 0.0036, 0.0042, 0.0046, 0.005, 0.0046, 0.004],
      5,
      MIST,
    );
  k.tube([[0, 0.03, 0], [0, 0.1, 0]], [0.0052, 0.0042], 7, IVORY);
  k.at(0, 0.092, 0).round([[0.004, 0], [0.017, 0.007], [0.019, 0.01], [0.012, 0.012], [0, 0.012]], 9, b => (b === 1 ? THREAD : IVORY));
  rod(k.at(0, 0.1, 0), 0.07, 0.0052, 0.6);
  for (const [s, h] of [[0, 0.118], [180, 0.098]])
    k.tube(
      list(12, i => around(s + i * 27, 0.0175 - 0.0085 * (i / 11) ** 2, 0.1 + (i / 11) * h)),
      list(12, i => 0.0027 - i * 0.00016),
      4,
      IVORY,
    );
  k.at(0, 0.02, 0).round([[0.0085, 0], [0.0085, 0.006]], 8, THREAD);
  for (const [a, r, y, s] of [[60, 0.05, 0.128, 0.0125], [185, 0.046, 0.172, 0.0105], [300, 0.054, 0.093, 0.0115]])
    relay(k.at(...around(a, r, y), a, 0, 8), s);
}
/** The Stillwrights: three baffles round a hollow. Nothing you say next to it arrives. */
function claimStill(k: Kit): void {
  cushion(k.at(0, -0.02, -0.004), 0.088, 0.036, 0.074, GREYED);
  k.at(0, 0.008, -0.004).round([[0.013, 0], [0.0105, 0.012], [0.01, 0.04], [0.013, 0.052]], 9, SEAM, { crease: 80 });
  cushion(k.at(-0.034, 0.05, -0.006, -26, -5, 7), 0.05, 0.118, 0.03, HUSH, 2);
  cushion(k.at(0.035, 0.046, -0.006, 26, -5, -8), 0.05, 0.106, 0.03, HUSH, 2);
  cushion(k.at(0, 0.052, 0.006, 0, -4), 0.052, 0.138, 0.032, LAVENDER, 3);
  k.at(0, 0.094, -0.017).ball(0.0125, DUSK, 7, 5, 2.2);
}
/** The Unbound: a door from a ship that no longer needed it, and on a nail the collar of whoever put it up. */
function claimUnbound(k: Kit): void {
  const p: V2[] = [
    [-0.05, 0], [0.047, 0], [0.052, 0.012], [0.05, 0.105], [0.036, 0.13], [0.02, 0.127], [0.008, 0.14], [-0.03, 0.146], [-0.048, 0.13],
    [-0.053, 0.08], [-0.046, 0.052],
  ];
  const d = k.at(0, -0.012, -0.008, 6, -9, 2.5);
  d.plate(p, 0.009, PATCHED[0], { bevel: 0.0018, back: true });
  d.at(0, 0.036, 0.0092).face([[-0.049, -0.011, 0], [0.0505, -0.009, 0], [0.05, 0.009, 0], [-0.0465, 0.011, 0]], PATCHED[2]);
  for (const [x, y, w, h, c] of [[0.026, 0.066, 0.034, 0.032, 4], [-0.034, 0.018, 0.024, 0.02, 1]]) {
    const q = d.at(x, y, 0.0088, 0, 0, x * 160);
    q.plate(rect(w, h), 0.0022, PATCHED[c], { bevel: 0.0008 });
    for (const a of [-1, 1])
      for (const b of [-1, 1]) q.at(a * w * 0.4, b * h * 0.38, 0.0022).patch(0.0026, 0.0026, OLDSTEEL, 0.0006);
  }
  d.at(-0.018, 0.088, 0.009).window(0, 0, OLDSTEEL, paintwork('#1c2a30', { worn: 0, dirty: 0.4 }), {
    outline: ngon(9, 0.0135),
    rim: 0.0045,
    deep: 0.004,
  });
  d.bar([-0.006, 0.112, 0.008], [-0.006, 0.112, 0.02], 0.0034, 0.0034, OLDSTEEL);
  collar(d.at(-0.004, 0.094, 0.0165, 0, 90, 14).at(0, 0, 0, 194), 0.0235, 0.0032, 0.0042, 24, PALLID, 12);
  k.bar([0.03, 0.09, -0.016], [0.052, -0.02, -0.062], 0.007, 0.007, OLDSTEEL);
  k.bar([-0.032, 0.09, -0.016], [-0.05, -0.02, -0.058], 0.007, 0.007, OLDSTEEL);
  // a string of lamps, none of them made for each other
  const a = d.where([-0.046, 0.128, 0.006]),
    b: V3 = [0.088, 0.152, 0.012],
    line = slack(a, b, 0.018, 7),
    hue = ['#ffb35c', '#ff7a5c', '#ffe09a', '#8fe0b0', '#ffb35c', '#9ac4ff'];
  k.tube([[0.09, -0.03, 0.012], [0.088, 0.156, 0.012]], [0.0036, 0.0028], 5, OLDSTEEL);
  k.tube(line, 0.0012, 3, like(WIRE, { sway: 0.2 }));
  line
    .slice(1, -1)
    .forEach((q, i) => k.at(q[0], q[1] - 0.0066, q[2]).ball(0.0046, like(glowing(hue[i], 0.62), { sway: 0.2 }), 5, 3, 1.25));
  rocks(
    k,
    [[-0.042, 0.0, 0.018, 0.02, 20], [0.03, -0.002, 0.022, 0.016, 80], [-0.008, -0.004, 0.03, 0.012, 130]],
    ['#6f6b68', '#a19b92'],
    { seed: 4 },
  );
}

// ---- what our outpost has become: a few things put down beside it -------------------------------------------
const CANVAS = paintwork('#d9c7a0', { worn: 0.2, dirty: 0.6 }),
  WARMLIGHT = glowing('#ffc98a', 0.9);
/** A ridge tent with its door to the front. */
function tent(k: Kit, w: number, h: number, d: number): void {
  const end = (z: number): V3[] => [[-w, 0, z], [-w * 0.55, h * 0.72, z], [0, h, z], [w * 0.55, h * 0.72, z], [w, 0, z]];
  k.loft([end(-d), end(d)], (_b, j) => (j === 1 || j === 2 ? ORANGE : CANVAS), { crease: 24, start: true, end: true, out: true });
  k.at(0, 0, d + 0.001).plate([[-w * 0.3, 0], [w * 0.3, 0], [0, h * 0.7]], 0.002, FRAME, { bevel: 0.0006 });
}
/** A lamp on a post. */
function post(k: Kit, h: number, light: Stuff): void {
  k.tube([[0, -0.02, 0], [0, h, 0]], 0.0042, 6, FRAME);
  k.at(0, h, 0).round([[0.009, 0], [0.013, 0.006], [0.013, 0.018], [0.008, 0.024], [0, 0.025]], 8, light, { crease: 60 });
  k.at(0, h + 0.025, 0).round([[0.015, 0], [0, 0.007]], 8, FRAME, { start: true });
}
/** A research station: a field tent, sample cases, and two thin probes with their heads in the air. */
function labCamp(k: Kit): void {
  tent(k.at(-0.035, 0, -0.01, 12), 0.05, 0.062, 0.05);
  for (const [x, z, h] of [[0.052, 0.02, 0.15], [0.078, -0.035, 0.11]]) {
    post(k.at(x, 0, z), h, glowing('#9fd4ff', 0.9));
    k.bar([x - 0.02, h * 0.7, z], [x + 0.02, h * 0.7, z], 0.003, 0.003, TIN);
  }
  crate(k.at(0.03, 0, 0.055, -18), 0.036, 0.026, 0.028, WHITE, TIN);
}
/** A way house: a second tent for whoever drops in, and a lamp left burning on either side of the door. */
function wayCamp(k: Kit): void {
  tent(k.at(0, 0, -0.03, -8), 0.062, 0.07, 0.055);
  for (const x of [-0.055, 0.055]) post(k.at(x, 0, 0.05), 0.07, WARMLIGHT);
  crate(k.at(0.085, 0, -0.01, 30), 0.03, 0.022, 0.026, OFFWHITE, ORANGE);
}
/** A listening post: a tall mast with three rows of rods, held by wires. */
function earCamp(k: Kit): void {
  k.tube([[0, -0.02, 0], [0, 0.24, 0]], [0.006, 0.0035], 6, TIN);
  for (const [y, w] of [[0.15, 0.055], [0.185, 0.042], [0.22, 0.03]]) {
    k.bar([-w, y, 0], [w, y, 0], 0.0034, 0.0034, FRAME);
    for (const x of [-w, w]) k.bar([x, y - 0.016, 0], [x, y + 0.016, 0], 0.0028, 0.0028, TIN);
  }
  for (const a of [30, 150, 270]) k.tube([[0, 0.14, 0], around(a, 0.085, -0.004)], 0.0011, 3, FRAME);
  k.at(0, 0.244, 0).spark(0.0062, glowing('#d8b4ff', 0.9));
  crate(k.at(0.04, 0, 0.03, -20), 0.038, 0.03, 0.03, FRAME, ORANGE);
}
/** A trading place: a canopy on four poles, goods under it and goods beside it. */
function marketCamp(k: Kit): void {
  for (const [x, z] of [[-0.06, -0.03], [0.04, -0.03], [-0.06, 0.04], [0.04, 0.04]]) k.tube([[x, -0.02, z], [x, z > 0 ? 0.075 : 0.092, z]], 0.0034, 5, FRAME);
  k.at(-0.01, 0.084, 0.005, 0, 13).block(0.12, 0.006, 0.095, ORANGE, { bevel: 0.002 });
  crate(k.at(-0.035, 0, 0, 8), 0.04, 0.032, 0.034, WHITE, ORANGE);
  crate(k.at(0.012, 0, 0.008, -12), 0.034, 0.028, 0.03, FRAME, TIN);
  crate(k.at(-0.032, 0.032, 0.002, -10), 0.03, 0.024, 0.026, ORANGE, OFFWHITE);
  crate(k.at(0.078, 0, 0.012, 24), 0.046, 0.036, 0.036, OFFWHITE, ORANGE);
  post(k.at(0.075, 0, -0.035), 0.085, glowing('#b9f08f', 0.9));
}

// ---- the list ----------------------------------------------------------------------------------------------
export const models: Model[] = [
  structure('great_bell', greatGate, { much: 0.35, bounce: 0.05 }),
  structure('vault', vault, { much: 0.3, bounce: 0.05 }),
  structure('wreck', wreck, { much: 0.4, bounce: 0.055 }),
  structure('spring', thermalField, { much: 0, bounce: 0.05 }),
  structure('quarry', alloyVein, {
    clay: () => paint(cascade(), 'bronze', '#b8875a', { vary: 0 }),
    res: 0.0046,
    tris: 2500,
    bounds: [[-0.26, -0.04, -0.27], [0.26, 0.47, 0.25]],
    crease: 38,
    look: poured,
    much: 0.3,
    bounce: 0.05,
  }),
  structure('way_station', outpost, { much: 0.4, bounce: 0.05, high: 0.045 }),
  structure('rescue_flag', beacon, { much: 0.3, bounce: 0.05, high: 0.03 }),
  structure('outpost_research', labCamp, { much: 0.3, bounce: 0.05, high: 0.03 }),
  structure('outpost_haven', wayCamp, { much: 0.3, bounce: 0.05, high: 0.03 }),
  structure('outpost_listening', earCamp, { much: 0.3, bounce: 0.05, high: 0.03 }),
  structure('outpost_trade', marketCamp, { much: 0.3, bounce: 0.05, high: 0.03 }),
  structure('seat_escheat', citadel, { much: 0.35, bounce: 0.06 }),
  structure('seat_longtow', moorings, { much: 0.4, bounce: 0.055 }),
  structure('seat_colloquy', gallery, { much: 0.25, bounce: 0.07 }),
  structure('seat_stillwright', hush, { much: 0.25, bounce: 0.07, reach: 0.16 }),
  structure('seat_quittance', freetown, { much: 0.4, bounce: 0.06, reach: 0.1 }),
  structure('claim_escheat', claimReign, { much: 0.4, bounce: 0.05, high: 0.03 }),
  structure('claim_longtow', claimLongtow, { much: 0.4, bounce: 0.05, high: 0.03 }),
  structure('claim_colloquy', claimColloquy, { much: 0.3, bounce: 0.06, high: 0.03 }),
  structure('claim_stillwright', claimStill, { much: 0.3, bounce: 0.06, high: 0.03 }),
  structure('claim_quittance', claimUnbound, { much: 0.4, bounce: 0.055, high: 0.03 }),
];
