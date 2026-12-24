// Homes of the eight small cultures: one settlement each, and no two built by the same kind of mind.
//
// A home stands on the hexagon behind the gate. So it is in the background of every landing, seen from the front and a little from
// above, with the sun behind it; and from the map it is a thumb wide, seen from high up. Each one makes one bold statement in outline
// and light (the note above each says which). Doors, stairs and rails are made for people of 0.122: that is what tells how large it is.
// What the places look like comes from the scenes that happen there, in src/content/scenes/cultures.ts.
import {
  add, arch, around, between, bronze, clamp, curve, dice, ease, glowing, inset, type Kit, lamplight, like, list, mix, ngon,
  rect, slack, steel, structure, stuff, sub, unit, type Stuff, type V2,
} from '../structure.ts';
import type { Model } from '../mesher.ts';
import { blend, ellipsoid, field, grow, limb, move, noise, tube, turn, paint, type Mat, type Shape, type V3 } from '../sdf.ts';

const { abs, cos, max, min, PI, sin, sqrt } = Math;

// ---- things that every settlement has ----------------------------------------------------------------------
/** Something green in a trough or on a terrace. */
function bush(k: Kit, r: number, of: Stuff, seed: number): void {
  const n = 6,
    at = (j: number, b: number): number => 0.78 + 0.44 * dice(j % n, b, seed);
  const rings = [
    [0.55, 0], [1, 0.42], [0.72, 0.95], [0, 1.2],
  ].map(([w, y], b) => list(n, (j): V3 => around(j * 60 + b * 24, r * w * at(j, b), r * y * (0.9 + 0.2 * dice(j, b, seed + 1)))));
  k.loft(rings, of, { crease: 0 });
}
/** A lamp on a thin post. */
function post(k: Kit, h: number, pole: Stuff, light: Stuff): void {
  k.tube([[0, 0, 0], [0, h, 0]], [0.004, 0.0026], 4, pole);
  k.at(0, h + 0.005, 0).ball(0.0065, light, 5, 3);
}
/** A box to carry things in, with a lid and two bands. */
function crate(k: Kit, w: number, h: number, d: number, side: Stuff, lid: Stuff): void {
  k.block(w, h * 0.74, d, side, { bevel: 0.002 });
  k.at(0, h * 0.7, 0).block(w + 0.004, h * 0.3, d + 0.004, lid, { bevel: 0.0025 });
}

// ---- Haven -------------------------------------------------------------------------------------------------
// Statement: white towers like the bows of ships set on end, and in front of them the bare ribs of a starship with welders on its spine.
// The oldest door is a piece of dark hull that was already a wreck in 1287. Above it, behind glass, hangs a child's wooden shoe.
const WHITE = stuff('plaster', '#cfd2cc', { worn: 0.3, bare: '#8d9698', dirty: 0.6 }),
  PLANK = like(WHITE, { rgb: stuff('plaster', '#bcc1bd').rgb });
const COBALT = stuff('plaster', '#2b5f9e', { bare: '#c9d2d4' }),
  PAVED = steel('#9aa19f', { worn: 0.25, vary: 0.04 }),
  SLATE = steel('#46525c', { worn: 0.5 });
const GLASS = stuff('glassy', '#234152', { worn: 0, dirty: 0.1 }),
  YELLOW = stuff('plaster', '#d9a52f');
const GREEN = stuff('leaf', '#5f9b4b', { dirty: 0, vary: 0.14, sway: 0.15 }),
  EARTHEN = stuff('leaf', '#5d4a38', { dirty: 0 });
const CREAM = glowing('#ffd69a', 0.46),
  EVENING = lamplight('#ffd59a'),
  WELD = glowing('#cfe9ff', 0.95);

/** Half a tower: planks that overlap like the side of a ship, highest along the stem. The straight side is open, towards -x. */
function bow(k: Kit, h: number, wide: number, deep: number, gap: number): void {
  const planks = 3,
    rings = [0, 0.1, 0.26, 0.44, 0.62, 0.78, 0.9, 1].map(t => {
      const w = wide * (0.8 + 0.26 * sin(PI * min(1, t * 1.25)) - 0.34 * ease(0.55, 1, t)),
        d = deep * (0.88 + 0.2 * sin(PI * min(1, t * 1.2)) - 0.5 * ease(0.5, 1, t));
      const x0 = gap + wide * 0.34 * ease(0.5, 1, t) ** 1.5,
        lap = 0.0036;
      // u goes from the front edge (1) over the stem (0) to the back edge (-1)
      const at = (u: number, out: number): V3 => {
        const a = 1 - abs(u),
          side = u < 0 ? -1 : 1,
          slope = unit([2 * a * d, w, 0]),
          y = t * h * (1 - 0.3 * abs(u) ** 1.3 * ease(0.35, 1, t));
        return [x0 + w * a + slope[0] * out, y, side * (d * (1 - a * a) + slope[1] * out)];
      };
      const outside = list(planks * 2, i => {
        const a = 1 - i / planks,
          b = 1 - (i + 1) / planks;
        return i < planks ? [at(a, 0), at(b, lap)] : [at(a, lap), at(b, 0)];
      }).flat();
      return [...outside, at(-0.92, -0.01), at(0, -0.02), at(0.92, -0.01)];
    });
  k.loft(rings, (_b, j) => (j % 4 === 2 ? PLANK : WHITE), { crease: 24, end: true });
  const stem = rings.map(r => between(r[planks * 2 - 1], r[planks * 2], 0.5));
  k.tube([...stem, add(stem[7], [0.004, h * 0.05, 0])], [0.0056, 0.0056, 0.0056, 0.0056, 0.0056, 0.005, 0.0044, 0.0038, 0.0024], 3, COBALT);
}
/** A round balcony with a rail and something growing on it. Faces +z. */
function balcony(k: Kit, r: number, seed: number): void {
  const edge = list(7, (i): V2 => {
    const [x, , z] = around(-90 + i * 30, r);
    return [x, z];
  });
  k.at(0, -0.009, 0).prism(edge, 0.009, WHITE, { bevel: 0.002, corner: 0, bottom: true });
  k.rail(list(5, i => around(-80 + i * 40, r - 0.004)), 0.036, SLATE, { gap: 1 });
  for (const s of [-1, 1]) {
    const pot = k.at(s * r * 0.6, 0, r * 0.32);
    pot.round([[r * 0.26, 0], [r * 0.32, 0.011], [0, 0.011]], 5, b => (b ? EARTHEN : WHITE));
    bush(pot.at(0, 0.009, 0), r * 0.32, GREEN, seed + s);
  }
}
/** Two bows with a core of glass between them. Balconies: [which storey, how wide]. */
function tower(k: Kit, h: number, wide: number, deep: number, storeys: number, balconies: [number, number][], seed: number): void {
  const gap = 0.018,
    tall = 0.142,
    top = storeys * tall;
  bow(k, h, wide, deep, gap);
  bow(k.mirror(), h * 0.84, wide, deep, gap);
  k.block(gap * 2 + 0.03, top, deep * 1.62, SLATE, { bevel: 0.004 });
  for (const back of [0, 180]) {
    const wall = k.at(0, 0, 0, back).at(0, 0, deep * 0.81);
    for (let i = 0; i < storeys; i++) {
      const luck = dice(i, seed, back),
        y = (i + 0.52) * tall;
      wall
        .at(0, y, 0)
        .window(gap * 2 - 0.006, tall * 0.68, SLATE, luck < 0.72 ? CREAM : luck < 0.88 ? EVENING : GLASS, { rim: 0.003 });
      wall.at(0, y, 0.0024).patch(0.0026, tall * 0.68, SLATE);
      if (i) wall.at(0, i * tall - 0.006, 0).block(gap * 2 + 0.004, 0.012, 0.008, WHITE, { bevel: 0.002 });
    }
  }
  k.at(0, top, 0).prism(
    [[-gap, -deep * 0.7], [gap, -deep * 0.7], [gap, deep * 0.7], [-gap, deep * 0.7]],
    0.03,
    GLASS,
    { taper: [0.2, 0.75], bevel: 0 },
  );
  for (const [i, r] of balconies) balcony(k.at(0, i * tall + 0.004, deep * 0.78), r, seed + i);
}
/** The first door they ever had: a ring of old hull, cut out with a torch, and the shoe above it. */
function firstDoor(k: Kit): void {
  const OLD = stuff('hull', '#5f564e', { worn: 0.9, bare: '#b08a62', dirty: 0.8 }),
    MEND = stuff('hull', '#746c62', { worn: 0.7 }),
    SEAL = stuff('plaster', '#a03b2c');
  const p: V2[] = [[-0.074, 0], [0.079, 0], [0.083, 0.09], [0.066, 0.158], [0.028, 0.193], [-0.03, 0.199], [-0.07, 0.165], [-0.08, 0.085]];
  k.plate(p, 0.034, OLD, { bevel: 0.004 });
  for (const [x, y, w, h] of [[-0.062, 0.05, 0.013, 0.05], [0.066, 0.06, 0.013, 0.06], [-0.05, 0.15, 0.022, 0.016]])
    k.at(x, y, 0.034).plate(rect(w, h), 0.003, MEND, { bevel: 0.0012 });
  const hatch = ngon(8, 0.072, 22.5).map(([x, y]): V2 => [x * 0.62, y]),
    face = k.at(0, 0.076, 0.034);
  face.window(0, 0, SEAL, SLATE, { outline: hatch, rim: 0.007, deep: 0.007 });
  face.at(0, 0, 0.001).plate(inset(hatch, 0.005), 0.006, WHITE, { bevel: 0.002 });
  face.at(0, 0.03, 0.007).window(0.026, 0.017, SLATE, CREAM, { rim: 0.003 });
  for (const a of [30, 150, 270])
    face.at(0, -0.016, 0.009).bar([0, 0, 0], [0.017 * cos((a * PI) / 180), 0.017 * sin((a * PI) / 180), 0], 0.005, 0.004, COBALT);
  // the shoe, in its lit case
  k.at(-0.002, 0.172, 0.034).window(0.034, 0.022, SLATE, glowing('#ffe3b4', 0.5), { rim: 0.003, deep: 0.007 });
  const last: [number, number, number][] = [
    [-0.0115, 0.0022, 0.004], [-0.006, 0.0042, 0.0062], [0.001, 0.0044, 0.006], [0.0075, 0.0042, 0.0042], [0.0125, 0.0016, 0.0052],
  ];
  k.at(-0.003, 0.1655, 0.0395, 0, 12).loft(
    last.map(([x, r, y]) => ngon(6, r).map(([z, q]): V3 => [x, y + q, -z])),
    stuff('plaster', '#a97a45', { worn: 0 }),
    { start: true, end: true },
  );
}
const SHIP = { long: 0.36, y: 0.118 };
/** Half the width and height of the ship at a place along it, 0 at the stern and 1 at the bow. */
const girth = (t: number): [number, number] => {
  const f = (0.62 + 0.38 * ease(0, 0.4, t)) * sqrt(max(0, 1 - max(0, (t - 0.42) / 0.58) ** 2.1));
  return [0.056 * f, 0.06 * f];
};
const frameAt = (t: number, grow = 0): V3[] =>
  list(12, (j): V3 => {
    const [w, h] = girth(t),
      a = (j / 12) * PI * 2,
      s = sin(a);
    return [(t - 0.5) * SHIP.long, SHIP.y + (h + grow) * s * (s < 0 ? 1 : 0.86), -(w + grow) * cos(a) * (1 + 0.1 * s)];
  });
/** A starship on the stocks: plated from the bow to the middle, bare ribs from there on. Bow towards +x. */
function starship(k: Kit): void {
  const skin = (b: number, j: number): Stuff =>
    j > 5 ? COBALT : b === 4 && j > 1 && j < 4 ? GLASS : (b + j) % 5 === 1 ? PLANK : WHITE;
  k.loft([0.47, 0.56, 0.66, 0.76, 0.85, 0.92, 0.97, 0.998].map(t => frameAt(t)), skin, { crease: 32, end: true });
  k.loft([frameAt(0.47), frameAt(0.47, -0.012)], SLATE, { crease: 0 });
  k.loft([frameAt(0.47, -0.012), frameAt(0.6, -0.02)].map(r => [...r].reverse()), SLATE);
  for (const [i, t] of [0.02, 0.13, 0.24, 0.36].entries())
    k.tube([...frameAt(t, -0.002), frameAt(t, -0.002)[0]], 0.0044, 3, i % 2 ? SLATE : COBALT);
  for (const j of [0, 3, 6, 9])
    k.tube([0, 0.16, 0.32, 0.48].map(t => frameAt(t, -0.002)[j]), j % 6 === 3 ? 0.0055 : 0.0034, 4, SLATE);
  for (const s of [-1, 1]) {
    const engine = k.at(-SHIP.long * 0.44, SHIP.y - 0.004, s * 0.03, 0, 0, 90);
    engine.round(
      [[0.011, -0.03], [0.019, -0.012], [0.017, 0.012], [0.024, 0.038], [0.019, 0.038], [0.01, 0.02]],
      9,
      b => (b > 2 ? SLATE : b ? WHITE : COBALT),
    );
  }
  // a floor to stand on inside, and people at work: one light for each of them
  k.at(-0.105, SHIP.y - 0.034, 0).block(0.13, 0.004, 0.05, YELLOW, { bevel: 0 });
  for (const [t, j] of [[0.24, 4], [0.36, 2], [0.13, 1]]) {
    const [x, y, z] = frameAt(t)[j];
    k.at(x, y + 0.003, z).spark(0.0058, WELD);
  }
}
/** What holds the ship up, and the crane that is bringing its next plate. */
function stocks(k: Kit): void {
  for (const x of [-0.13, 0, 0.1])
    k.at(x, 0, 0, 90).both(q => {
      q.at(0.056, 0, 0).block(0.014, 0.09, 0.016, SLATE, { shift: [-0.012, 0] });
      q.at(0.03, 0.05, 0, 0, 0, 24).block(0.034, 0.011, 0.022, YELLOW, { bevel: 0.002 });
    });
  const x = -0.075,
    h = 0.27;
  k.at(x, 0, 0, 90).both(q => q.bar([0.088, -0.02, 0], [0.07, h, 0], 0.013, 0.01, COBALT));
  k.at(x, h, 0).block(0.018, 0.016, 0.2, COBALT, { bevel: 0.002 });
  k.at(x, h - 0.014, 0.028).block(0.024, 0.02, 0.026, YELLOW, { bevel: 0.002 });
  const load: V3 = [x, 0.2, 0.028];
  for (const s of [-1, 1]) k.tube([[x, h - 0.012, 0.028], add(load, [s * 0.03, 0.012, 0])], 0.0014, 3, SLATE);
  k.at(...load, 0, 12)
    .at(-0.036, -0.014, 0)
    .plate([[0, 0], [0.072, 0], [0.064, 0.026], [0.006, 0.026]], 0.004, like(WHITE, { sway: 0.2 }), { back: true });
}
function haven(k: Kit): void {
  const p: V2[] = [
    [-0.31, 0.03], [-0.25, 0.17], [-0.12, 0.2], [0.02, 0.2], [0.16, 0.17], [0.31, 0.05], [0.3, -0.12], [0.18, -0.25], [-0.1, -0.27],
    [-0.28, -0.14],
  ];
  k.at(0, -0.07, 0).prism(p, 0.088, WHITE, { bevel: 0.005, corner: 0.02 });
  k.at(0, 0.018, 0).prism(p.map(([x, z]): V2 => [x * 0.94, z * 0.93]), 0.003, PAVED, { bevel: 0.0015, corner: 0.02 });
  const up = k.at(0, 0.021, 0);
  for (const [a, b] of [
    [[-0.3, 0.03], [0.29, 0.03]], [[-0.26, 0.11], [0.2, 0.11]], [[-0.02, 0.18], [-0.02, -0.02]], [[0.14, 0.15], [0.14, -0.08]],
  ] as [V2, V2][])
    up.bar([a[0], 0.0004, a[1]], [b[0], 0.0004, b[1]], 0.003, 0.001, SLATE);
  tower(up.at(-0.035, 0, -0.13), 0.66, 0.064, 0.055, 3, [[1, 0.044], [2, 0.036]], 1);
  tower(up.at(0.125, 0, -0.17, 24), 0.5, 0.052, 0.046, 2, [[1, 0.036]], 5);
  tower(up.at(-0.205, 0, -0.05, -26), 0.39, 0.05, 0.045, 2, [[1, 0.036]], 9);
  firstDoor(up.at(-0.145, 0, 0.075, -4));
  k.at(-0.15, 0, 0.187, -8).stairs(0.09, 0.018, 0.034, 2, PAVED, null);
  const yard = up.at(0.145, 0, 0.07, -11);
  starship(yard);
  stocks(yard);
  // things that somebody will need again tomorrow
  post(up.at(-0.255, 0, 0.12), 0.1, SLATE, EVENING);
  post(up.at(-0.015, 0, 0.165), 0.1, SLATE, EVENING);
  crate(up.at(-0.215, 0, 0.125, 20), 0.04, 0.03, 0.03, PLANK, COBALT);
  crate(up.at(-0.065, 0, 0.165, -30), 0.034, 0.026, 0.028, YELLOW, PLANK);
  for (const i of [0, 1, 2])
    up.at(0.215, i * 0.006, 0.105, 12 + i * 7).block(0.07, 0.005, 0.03, i % 2 ? COBALT : WHITE, { bevel: 0.0012 });
  k.cable([-0.03, 0.44, -0.09], [0.1, 0.29, 0.06], 0.04, 0.0018, SLATE, 6);
}

// ---- the Luminary --------------------------------------------------------------------------------------------
// Statement: living towers of pearl round a shaft, each full of another colour of light. Over the shaft hangs one white light that holds
// still, and two spirals of small lights turn round it, opposite ways: that is a vote, and it is close. Nobody here has ever used a
// stair. There are perches at every height, for people twice as tall as we are, and no door at all.
const BARK = stuff('bark', '#6d5870', { worn: 0.3, bare: '#a88fb0', dirty: 0.3 }),
  BRACKET = stuff('skin', '#a98bab', { worn: 0.7, bare: '#dcc8dc', dirty: 0.2 });
const LOAM = stuff('soil', '#5d5642', { worn: 0, dirty: 0 });
interface Pod {
  at: number;
  h: number;
  r: number;
  hue: string;
  shell: string;
}
const PODS: Pod[] = [
  { at: 56, h: 0.33, r: 0.043, hue: '#5fe8b4', shell: '#cfe0da' }, { at: 116, h: 0.5, r: 0.053, hue: '#6b9dff', shell: '#cdd2e8' },
  { at: 180, h: 0.66, r: 0.06, hue: '#ffbd55', shell: '#e8dacf' }, { at: 244, h: 0.47, r: 0.052, hue: '#ff68a6', shell: '#e6ccd8' },
  { at: 302, h: 0.29, r: 0.042, hue: '#9d7bff', shell: '#d8cdea' },
];
/** One living tower: three petals that wind round a core of light. */
function pod(k: Kit, { h, r, hue, shell }: Pod, seed: number): void {
  const outside = stuff('skin', shell, { worn: 0, dirty: 0.35, vary: 0.05 }),
    inside = stuff('skin', hue, { worn: 0, dirty: 0, glow: 0.2 }),
    rim = stuff('skin', '#f1e9e4', { worn: 0, dirty: 0.2 });
  /** How wide the tower is at a height, and how much of the circle one petal covers. */
  const wide = (t: number): number =>
    r * (0.5 + 0.62 * sin(PI * clamp(t * 0.92 + 0.1)) ** 1.2 + 0.75 * (1 - ease(0, 0.13, t)) + 0.16 * ease(0.86, 1, t));
  const share = (t: number): number => 60 * (1 - 0.42 * sin(PI * clamp((t - 0.06) / 0.86)) - 0.78 * ease(0.72, 1, t)),
    wind = (t: number): number => 62 * t + seed * 40;
  const seen = like(outside, { rgb: inside.rgb, glow: 0.16 }),
    steps = [0, 0.08, 0.2, 0.36, 0.53, 0.7, 0.85, 0.95, 1.03];
  for (const i of [0, 1, 2])
    k.loft(
      steps.map(t => {
        const tip = t > 1,
          R = wide(t),
          half = tip ? 0.6 : max(7, share(t)),
          mid = i * 120 + wind(t),
          y = t * h * (1 - 0.07 * i),
          thick = tip ? 0.001 : 0.007;
        return [
          ...[-1, -0.5, 0, 0.5, 1].map(u => around(mid + u * half, R * (1 + 0.06 * (1 - u * u)), y)),
          ...[1, 0, -1].map(u => around(mid + u * half * 0.96, R - thick, y)),
        ];
      }),
      (_b, j) => (j < 4 ? outside : j === 5 || j === 6 ? inside : rim),
      { crease: 40, into: seen, part: (b, j) => (j === 0 || j === 4 ? 0.7 * ease(0.05, 0.3, steps[b]) : 0.12 * ease(0.1, 0.4, steps[b])) },
    );
  k.round(
    [0.05, 0.2, 0.36, 0.53, 0.7, 0.86].map((t, i): V2 => [i === 5 ? 0 : wide(t) * 0.56, t * h]),
    6,
    b => glowing(hue, b % 2 ? 0.62 : 0.42),
  );
  const n = max(2, Math.round(h / 0.13));
  for (let i = 0; i < n; i++) {
    const t = 0.24 + (0.52 * i) / (n - 1),
      deg = ((i * 2 + seed) % 3) * 120 + wind(t),
      size = 0.036 + 0.012 * dice(i, seed);
    const fan = [-80, -45, 0, 45, 80].map((a): V2 => {
      const [x, , z] = around(a, size * (1 + 0.12 * cos((a * PI) / 90)));
      return [x, z];
    });
    k.at(0, t * h, 0, deg)
      .at(0, 0, wide(t) - 0.006, 0, -8)
      .prism([[-size * 0.5, -0.004], ...fan, [size * 0.5, -0.004]], 0.008, BRACKET, { bevel: 0.002, corner: 0, bottom: true });
  }
}
function house(k: Kit): void {
  const hump = list(18, i => 0.285 + 0.05 * dice(i, 4)),
    ring = (r: (i: number) => number, y: number): V3[] => list(18, i => around(i * 20, r(i), y));
  k.loft([ring(i => hump[i] + 0.03, -0.06), ring(i => hump[i] - 0.02, 0.008), ring(() => 0.16, 0.03)], LOAM, { crease: 50 });
  // the mouth of the shaft: roots that have grown into a lip, and a glow from half a kilometre below
  const lip = (r: number, y: number, wave: number): V3[] =>
    list(18, i => around(i * 20 + 8, r * (1 + wave * (dice(i, 9) - 0.5)), y + wave * 0.05 * dice(i, 2)));
  const DEEP = stuff('plaster', '#241a33', { dirty: 0, worn: 0 }),
    FAR = glowing('#6a4bd0', 0.3);
  k.loft(
    [
      lip(0.168, 0.0, 0.2), lip(0.15, 0.05, 0.16), lip(0.128, 0.062, 0.1), lip(0.112, 0.048, 0.04), lip(0.1, 0.03, 0), lip(0.05, 0.026, 0),
      lip(0.0001, 0.026, 0),
    ],
    b => (b < 3 ? BARK : b < 5 ? DEEP : FAR),
    { crease: 50 },
  );
  for (const [i, p] of PODS.entries()) pod(k.ring(p.at, 0.212, 0.01).at(0, 0, 0, 0, -3), p, i);
  // the light that holds still, and what carries it
  for (const a of [28, 148, 268])
    k.tube(
      curve([around(a, 0.142, 0.04), around(a + 8, 0.15, 0.17), around(a + 26, 0.1, 0.31), around(a + 60, 0.022, 0.355)], 3),
      [0.009, 0.008, 0.007, 0.006, 0.0055, 0.005, 0.0045, 0.004, 0.0035, 0.003],
      4,
      BARK,
    );
  k.at(0, 0.335, 0).ball(0.021, glowing('#fff6e6', 1), 9, 6);
  k.at(0, 0.356, 0).round([[0.012, -0.004], [0.02, 0.002], [0.006, 0.014], [0, 0.016]], 7, BRACKET);
  // those in favour, and those against
  const spiral = (hue: string, way: number, from: number): void => {
    // they never quite hold still
    for (let i = 0; i < 20; i++) {
      const t = i / 19;
      const at = around(from + way * t * 450, mix(0.135, 0.062, t), 0.12 + t * 0.42);
      k.at(...at).spark(mix(0.0086, 0.0052, t), like(glowing(hue, 0.8), { sway: 0.9 }));
    }
  };
  spiral('#ffcf78', 1, 10);
  spiral('#86a2ff', -1, 170);
}

// ---- the Breathkeepers ---------------------------------------------------------------------------------------
// Statement: a wheel that lies flat, as wide as a street, on a ring of lit windows. Inside, everybody takes their hour at the bars. In the
// middle the engine goes up like a tree, with three lungs that are never at the same point of a breath, and its pipes arch out over the
// wheel to the houses, which sit close against the ring because there is no other air.
const PETROL = steel('#3d6167', { worn: 0.7 }),
  COPPER = bronze('#b8673a', { bare: '#f0b98a', dirty: 0.35 }),
  SHELL = stuff('plaster', '#d9cbb8', { worn: 0.35, bare: '#8f8578', dirty: 0.8 });
const LUNG = stuff('plaster', '#9c4a36', { worn: 0.4, bare: '#c98a70', dirty: 0.5 }),
  SOOT = steel('#2b383b', { worn: 0.4 }),
  CRUST = stuff('salt', '#dcc6ba', { worn: 0, dirty: 0 });
const HEAT = glowing('#ff9348', 0.5),
  TEND = glowing('#ffbf7a', 0.42),
  DUSK = lamplight(),
  AIR = glowing('#bdf0ff', 0.34);
/** A bellows between two plates, this far through its breath. */
function lung(k: Kit, r: number, h: number): void {
  k.round(
    [
      [r * 1.08, 0], [r * 1.08, 0.008], [r * 0.74, 0.01],
      ...list(5, (i): V2 => [i % 2 ? r * 0.72 : r, 0.01 + ((h - 0.02) * (i + 0.5)) / 5]), [r * 0.74, h - 0.01], [r * 1.08, h - 0.008],
      [r * 1.08, h], [r * 0.3, h + 0.004], [r * 0.3, h + 0.016], [0, h + 0.016],
    ],
    9,
    b => (b > 1 && b < 8 ? LUNG : PETROL),
    { crease: 30 },
  );
}
/** A round house for one family: a door, a window, and a lid that can be opened when the air is good. */
function hut(k: Kit, r: number, lit: Stuff, seed: number): void {
  k.round(
    [
      [r * 1.05, -0.03], [r * 1.05, 0.012], [r, 0.014], [r, 0.072], [r * 0.9, 0.102], [r * 0.58, 0.126], [r * 0.3, 0.133],
      [r * 0.3, 0.142], [0, 0.144],
    ],
    9,
    b => (b < 2 || b === 6 || b === 7 ? PETROL : SHELL),
    { crease: 28 },
  );
  const door = arch(0.02, 0.098, 5),
    wall = k.at(0, 0.013, 0, (dice(seed) - 0.5) * 24).at(0, 0, r - 0.003);
  wall.window(0, 0, COPPER, SOOT, { outline: door, rim: 0.005, deep: 0.008 });
  wall.at(0, 0.003, 0.0028).plate(arch(0.017, 0.09, 5), 0.003, PETROL, { bevel: 0.0012 });
  wall.at(0, 0.069, 0.006).patch(0.014, 0.012, lit);
  for (const s of [-1, 1])
    k.at(0, 0.058, 0, s * 72)
      .at(0, 0, r - 0.001)
      .window(0, 0, COPPER, lit, { outline: ngon(7, 0.013), rim: 0.0035 });
}
function breathkeepers(k: Kit): void {
  const R = 0.218,
    edge = list(20, i => 0.33 + 0.035 * dice(i, 7)),
    ground = (f: number, y: number): V3[] => list(20, i => around(i * 18, edge[i] * f, y));
  k.loft([ground(1.06, -0.06), ground(0.98, 0.006), ground(0.7, 0.012), ground(0.4, 0.012)], CRUST, { crease: 60 });
  // the ring they walk in. Its roof has a slot, and the bars of the wheel come down through it
  const wall = (_b: number, j: number): Stuff => (j % 4 === 0 ? PETROL : SHELL),
    slot = [R - 0.008, R + 0.008];
  k.round(
    [[R + 0.05, -0.03], [R + 0.05, 0.014], [R + 0.043, 0.016], [R + 0.043, 0.088], [R + 0.032, 0.12], [slot[1], 0.137], [slot[1], 0.126]],
    24,
    (b, j) => (b < 2 ? PETROL : b === 5 ? SOOT : wall(b, j)),
    { crease: 25 },
  );
  k.round(
    [[slot[0], 0.126], [slot[0], 0.137], [R - 0.032, 0.12], [R - 0.043, 0.088], [R - 0.043, 0]],
    24,
    (b, j) => (b ? wall(b, j) : SOOT),
    { crease: 25 },
  );
  for (let i = 0; i < 24; i++) {
    const a = i * 15 + 7.5;
    if (i % 4 === 0 || i === 23 || (i >= 14 && i < 17)) continue;
    k.ring(a, (R + 0.043) * cos(PI / 24), 0.056).window(0.032, 0.03, COPPER, dice(i, 3) < 0.62 ? TEND : DUSK, { rim: 0.0035 });
  }
  // the wheel itself, and the bars
  const y = 0.166;
  k.round([[R - 0.013, y], [R + 0.013, y], [R + 0.013, y + 0.017], [R - 0.013, y + 0.017], [R - 0.013, y]], 24, COPPER, { crease: 20 });
  for (let i = 0; i < 8; i++) {
    const s = k.at(0, y + 0.0085, 0, i * 45 + 11);
    s.at(0, 0, 0.05, 0, 90).prism(
      [[-0.011, -0.007], [0.011, -0.007], [0.011, 0.007], [-0.011, 0.007]],
      R - 0.056,
      COPPER,
      { taper: [0.55, 0.8], bevel: 0, corner: 0.002, open: true },
    );
    for (const a of [-11, 11])
      s.at(0, 0, 0, a).tube([[0, 0, R], [0, -0.036, R]], 0.0042, 4, SOOT);
  }
  // the engine
  k.round(
    [[0.105, 0], [0.105, 0.012], [0.092, 0.016], [0.092, 0.118], [0.078, 0.136], [0.058, 0.14], [0.058, 0.156]],
    14,
    b => (b < 2 ? SOOT : PETROL),
    { crease: 25 },
  );
  for (let i = 0; i < 7; i++) k.ring(i * 51.4 + 20, 0.0915, 0.066).window(0.018, 0.05, SOOT, HEAT, { rim: 0.004, deep: 0.003 });
  k.round(
    [
      [0.058, 0.156], [0.066, 0.16], [0.066, 0.19], [0.05, 0.196], [0.036, 0.2], [0.036, 0.236], [0.112, 0.25], [0.118, 0.254],
      [0.118, 0.262], [0.03, 0.262],
    ],
    14,
    b => (b < 4 ? COPPER : b < 6 ? SOOT : PETROL),
    { crease: 25 },
  );
  k.rail(list(12, i => around(i * 30, 0.112, 0.262)), 0.04, SOOT, { gap: 1, close: true, low: false });
  for (const [a, h] of [[60, 0.142], [180, 0.108], [300, 0.076]])
    lung(k.ring(a, 0.074, 0.262), 0.036, h);
  k.round(
    [
      [0.03, 0.262], [0.026, 0.3], [0.026, 0.41], [0.032, 0.43], [0.032, 0.45], [0.024, 0.462], [0.04, 0.505], [0.052, 0.525],
      [0.046, 0.525], [0.03, 0.5], [0, 0.496],
    ],
    10,
    b => (b < 2 ? PETROL : b < 5 ? COPPER : b < 8 ? PETROL : AIR),
    { crease: 30 },
  );
  // what everybody here lives on
  for (const [a, out] of [[104, 0.012], [226, 0.012], [330, 0.012]]) {
    const at = (r: number, h: number): V3 => around(a, r, h);
    k.tube(
      curve([at(0.02, 0.4), at(0.075, 0.445), at(0.165, 0.42), at(0.25, 0.3), at(R + 0.053, 0.16), at(R + 0.053, -0.02)], 3),
      out,
      6,
      COPPER,
    );
    for (const y of [0.13, 0.03])
      k.at(...at(R + 0.053, y)).round([[0.0165, 0], [0.0165, 0.011]], 7, SOOT);
  }
  for (const [i, [a, r]] of ([[48, 0.05], [82, 0.044], [140, 0.05], [262, 0.05], [296, 0.044]] as V2[]).entries())
    hut(k.ring(a, R + 0.085), r, i % 2 ? TEND : HEAT, i);
  // the lock where strangers come in, with the names of tonight, and the bottles that nobody here would ever leave outside
  const lock = k.at(-0.012, 0, R + 0.03);
  lock.at(0, -0.03, 0.022).block(0.112, 0.178, 0.062, SHELL, { bevel: 0.006 });
  lock.at(0, 0.142, 0.022).block(0.12, 0.012, 0.07, PETROL, { bevel: 0.003 });
  const front = lock.at(-0.008, 0.012, 0.053);
  front.window(0, 0, COPPER, SOOT, {
    outline: [[-0.03, 0], [0.03, 0], [0.03, 0.094], [0.018, 0.112], [-0.018, 0.112], [-0.03, 0.094]],
    rim: 0.007,
    deep: 0.007,
  });
  front.both(q =>
    q.at(0.0142, 0.052, 0.003).plate(
      [[-0.0132, -0.05], [0.0132, -0.05], [0.0132, 0.038], [0.003, 0.055], [-0.0132, 0.055]],
      0.004,
      PETROL,
      { bevel: 0.0015 },
    ),
  );
  front.at(0, 0.082, 0.0072).patch(0.03, 0.009, HEAT);
  for (let i = 0; i < 12; i++)
    lock
      .at(0.036 + (i % 3) * 0.0075, 0.112 - Math.floor(i / 3) * 0.011, 0.053)
      .patch(0.0055, 0.006, dice(i, 1) < 0.7 ? TEND : SOOT);
  k.at(-0.02, -0.012, R + 0.083).stairs(0.075, 0.026, 0.034, 2, PETROL, null);
  for (const i of [0, 1, 2])
    k.at(0.058 + i * 0.021, 0.006, R + 0.082 - i * 0.006).round(
      [[0.0085, 0], [0.0085, 0.05], [0.0055, 0.057], [0.003, 0.058], [0.003, 0.066], [0, 0.066]],
      6,
      b => (b < 1 ? COPPER : SOOT),
    );
}

// ---- the Anvil -----------------------------------------------------------------------------------------------
// Statement: a bridge of great links, no two of them made by the same hands, over a pit where the metal is still liquid. It hangs between
// two tuning forks as tall as towers, because the smiths see with their ears: when one is struck, the whole yard answers. There is no
// window and no lamp anywhere. The only light is what they are working on. The doors are high: so are they.
const ASH = stuff('concrete', '#a99c8a', { worn: 0.5, bare: '#d8cdbb', dirty: 0.5 }),
  CLINKER = stuff('concrete', '#4d4744', { worn: 0.5, bare: '#8b7f76', dirty: 0.4 }),
  IRON = steel('#4a4f55', { worn: 0.8 });
const ALLOY = bronze('#5f8f84', { bare: '#d3a878' }),
  RAW = bronze('#b5743f', { bare: '#ffd9a8' }),
  CASTS = [IRON, ALLOY, RAW, bronze('#7d6a58', { bare: '#c9a988' }), steel('#6b7f8c', { worn: 0.8 })];
const MOLTEN = glowing('#ffca7a', 0.95),
  EMBER = glowing('#ff7a2a', 0.6),
  CINDER = stuff('concrete', '#6b2a16', { glow: 0.12, worn: 0, dirty: 0 });
/** A fork to be struck: a foot, a yoke and two prongs. The bridge goes through between the prongs. */
function fork(k: Kit, h: number): void {
  const p: V2[] = [
    [-0.036, -0.06], [0.036, -0.06], [0.034, 0.055], [0.052, 0.09], [0.082, 0.115], [0.079, h], [0.053, h + 0.02], [0.05, 0.16],
    [0.036, 0.135], [-0.036, 0.135], [-0.05, 0.16], [-0.053, h - 0.012], [-0.079, h - 0.034], [-0.082, 0.115], [-0.052, 0.09],
    [-0.034, 0.055],
  ];
  k.at(0, 0, -0.02).plate(p, 0.04, ASH, { bevel: 0.004, back: true });
  for (const s of [-1, 1])
    for (const y of [0.3, 0.33, 0.36])
      k.at(s * 0.0655, y + (h - 0.5) * 0.7, 0).block(0.034, 0.007, 0.047, y === 0.33 ? RAW : IRON, { bevel: 0 });
  k.at(0, -0.02, 0).block(0.11, 0.045, 0.085, CLINKER, { bevel: 0.006, corner: 0.012, batter: 0.008 });
}
/** One link of a chain from a to b, made by somebody. `flat` lies on its side. */
function link(k: Kit, a: V3, b: V3, flat: boolean, by: number): void {
  const l = Math.hypot(...sub(b, a)) * 0.66,
    w = 0.013 * (0.85 + 0.4 * dice(by, 1)),
    r = 0.0045 * (0.85 + 0.4 * dice(by, 2)),
    waist = 0.45 + 0.3 * dice(by, 3);
  const mid = between(a, b, 0.5),
    place = k.along(mid, b).at(0, 0, 0, flat ? 90 : 0),
    p: V3[] = [[0, -l, 0], [w, -l * waist, 0], [w, l * waist, 0], [0, l, 0], [-w, l * waist, 0], [-w, -l * waist, 0]];
  place.tube([...p, p[0], p[1]].slice(0, 7), r, 3, CASTS[Math.floor(dice(by, 5) * CASTS.length)], { crease: 0 });
}
function anvil(k: Kit): void {
  const edge = list(20, i => 0.32 + 0.04 * dice(i, 11)),
    ground = (f: number, y: number): V3[] => list(20, i => around(i * 18, edge[i] * f, y + 0.008 * dice(i, 3)));
  k.loft([ground(1.06, -0.06), ground(0.96, 0.004), ground(0.6, 0.012)], CLINKER, { crease: 0 });
  // the casting pit, and what is still in it
  const pit = k.at(0.01, 0, 0.06);
  pit.round(
    [[0.178, -0.05], [0.17, 0.03], [0.158, 0.052], [0.138, 0.055], [0.13, 0.045], [0.126, 0.02], [0.09, 0.02], [0, 0.02]],
    18,
    b => (b < 4 ? ASH : b < 6 ? CINDER : MOLTEN),
    { crease: 30, into: EMBER, part: (b, j) => (b === 6 ? 1 : b === 4 ? 0 : b === 5 ? 0.5 + 0.3 * dice(j, 4) : 0) },
  );
  for (let i = 0; i < 7; i++)
    pit
      .at(...around(i * 51 + 10, 0.05 + 0.055 * dice(i, 8), 0.0205), i * 40)
      .prism(ngon(5, 0.012 + 0.012 * dice(i, 2), i * 30), 0.003, CINDER, { bevel: 0 });
  // the bridge. It runs a little towards you, so that one looks through between the prongs
  const b = k.at(0.01, 0, 0.055, -20),
    far = 0.225,
    side = 0.0655,
    [hl, hr] = [0.6, 0.5];
  fork(b.at(-far, 0, 0, 90), hl);
  fork(b.at(far, 0, 0, 90), hr);
  const deck = (x: number): number => 0.142 + 0.02 * (x / far) ** 2,
    steps = 13;
  for (const s of [-1, 1]) {
    const from: V3 = [-far, hl - 0.05, s * side],
      to: V3 = [far, hr - 0.045, s * side],
      line = slack(from, to, 0.27, steps);
    for (let i = 0; i < steps; i++) link(b, line[i], line[i + 1], i % 2 === 0, i + (s > 0 ? 40 : 0));
    for (let i = 2; i < steps - 1; i += 2) b.bar(line[i], [line[i][0], deck(line[i][0]), s * 0.036], 0.0036, 0.0036, IRON);
    for (const [x, h] of [[-far, hl - 0.05], [far, hr - 0.045]])
      b.bar([x, h, s * side], [x * 1.42, 0.0, s * side * 1.15], 0.007, 0.004, IRON);
  }
  for (let i = 0; i < 11; i++) {
    const x = (i - 5) * 0.0405,
      y = deck(x);
    b.at(x, y - 0.006, 0, (dice(i, 6) - 0.5) * 5, 0, (deck(x + 0.02) - deck(x - 0.02)) * 1400).block(
      0.037,
      0.0075,
      0.078,
      dice(i, 7) < 0.3 ? RAW : dice(i, 7) < 0.6 ? ALLOY : IRON,
      { bevel: 0.0016, corner: 0 },
    );
  }
  for (const s of [-1, 1]) b.at(s * (far + 0.03), 0, 0, s * 90).stairs(0.07, 0.15, 0.1, 7, IRON);
  // the hall: a vault of iron with one door, as high as the people who use it
  const hall = k.at(-0.03, 0, -0.235, 6),
    front = arch(0.165, 0.225, 9);
  hall.at(0, 0, -0.075).plate(front.map(([x, y]): V2 => [x, y - (y ? 0 : 0.05)]), 0.15, CLINKER, { bevel: 0.004, back: true });
  hall.at(0.03, 0.02, -0.075, 180).plate(
    [[-0.03, 0], [0.03, 0], [0.03, 0.1], [0.018, 0.115], [-0.018, 0.115], [-0.03, 0.1]],
    0.008,
    IRON,
    { bevel: 0.002 },
  );
  for (const z of [-0.055, 0.0, 0.055])
    hall.tube(
      list(9, (i): V3 => {
        const a = (i * PI) / 8;
        return [0.168 * cos(a), i % 8 ? 0.06 + 0.168 * sin(a) : 0, z];
      }),
      0.009,
      4,
      IRON,
      { turn: 45 },
    );
  const gate = hall.at(0.0, 0, 0.075);
  gate.window(0, 0, IRON, CINDER, {
    outline: [[-0.062, 0], [0.062, 0], [0.062, 0.125], [0.036, 0.158], [-0.036, 0.158], [-0.062, 0.125]],
    rim: 0.011,
    deep: 0.012,
  });
  gate.at(0, 0.03, 0.005).patch(0.11, 0.052, EMBER);
  gate.at(0, 0.02, 0.0062).patch(0.08, 0.026, MOLTEN);
  gate.at(-0.045, 0.004, 0.006, -14).plate(
    [[-0.03, 0], [0.024, 0], [0.024, 0.142], [-0.004, 0.142], [-0.03, 0.12]],
    0.006,
    IRON,
    { back: true },
  );
  gate
    .at(0.104, 0.098, 0)
    .plate(ngon(10, 0.018), 0.005, stuff('bronze', '#9b9186', { worn: 1, bare: '#e8dfd2' }), { bevel: 0.0015 }); // somebody's seal, filed down until it says nothing at all
  for (const [x, r] of [[-0.06, 0.02], [0.055, 0.016]])
    hall.at(x, 0.2, -0.02).round(
      [[r, 0], [r * 0.8, 0.07], [r * 1.1, 0.075], [r * 1.1, 0.088], [r * 0.7, 0.088], [0, 0.08]],
      8,
      c => (c > 3 ? EMBER : c > 1 ? IRON : CLINKER),
    );
  // an anvil of gate alloy, and a hammer that takes two hands
  const work = k.at(-0.205, 0.008, 0.185, 24);
  work.prism([[-0.03, -0.018], [0.03, -0.018], [0.03, 0.018], [-0.03, 0.018]], 0.03, CLINKER, { batter: 0.006 });
  work.at(0, 0.03, 0).prism([[-0.042, -0.012], [0.03, -0.017], [0.05, 0], [0.03, 0.017], [-0.042, 0.012]], 0.022, ALLOY, { bevel: 0.003 });
  work.at(0.046, 0, 0.02, 0, 0, 16).bar([0, 0, 0], [0, 0.085, 0], 0.005, 0.005, ASH);
  work.at(0.046, 0, 0.02, 0, 0, 16).at(0, 0.084, 0).block(0.034, 0.018, 0.018, IRON, { bevel: 0.003 });
}

// ---- the Last Garrison ---------------------------------------------------------------------------------------
// Statement: a rampart of blue steel for nine thousand soldiers, every shutter closed and every gun on the gate, largest first. In the
// tower behind it is one window with a light in it. At the foot of the wall is one small door, and beside the door one chair.
const STEEL = steel('#64828f', { worn: 0.55, dirty: 0.45 }),
  ARMOUR = steel('#44545f', { worn: 0.8, dirty: 0.3 }),
  PALE = stuff('plaster', '#aebcc1', { worn: 0.4, bare: '#5f6d75' }),
  BASALT = stuff('concrete', '#6b6f73', { worn: 0.4, bare: '#a5a7a6' });
const SHUT = steel('#2a353d'),
  EARTH = bronze('#b06a3c', { bare: '#eebd92' }),
  AWAKE = glowing('#ffc981', 0.8),
  WATCH = glowing('#ff5a3c', 0.7);
/** A gun house on its turning ring. It looks along +z. */
function gun(k: Kit, s: number, up: number): void {
  const g = k.at(0, 0, 0, 0, 0, 0, s);
  g.round([[0.046, 0], [0.046, 0.012], [0.04, 0.016], [0.0, 0.016]], 10, b => (b < 1 ? SHUT : PALE));
  g.at(0, 0.016, 0).prism(
    [[-0.026, 0.036], [0.026, 0.036], [0.038, 0.004], [0.034, -0.036], [-0.034, -0.036], [-0.038, 0.004]],
    0.036,
    ARMOUR,
    { bevel: 0.003, corner: 0, batter: 0.009 },
  );
  g.at(0, 0.052, -0.012).block(0.026, 0.008, 0.024, STEEL, { bevel: 0.002 });
  g.at(0.017, 0.0606, -0.006).patch(0.007, 0.005, WATCH);
  g.both(q => {
    const barrel = q.at(0.013, 0.034, 0.026, 0, 90 - up);
    barrel.round(
      [[0.0085, 0], [0.0085, 0.022], [0.0058, 0.026], [0.005, 0.1], [0.0072, 0.102], [0.0072, 0.117], [0.004, 0.117], [0, 0.108]],
      7,
      b => (b < 2 ? SHUT : b > 3 ? PALE : STEEL),
    );
  });
}
/** One closed shutter: a frame with a plate in it that has not moved for a lifetime. */
const shutter = (k: Kit, w: number, h: number): void => {
  k.window(w, h, STEEL, SHUT, { rim: 0.004, deep: 0.004 });
  k.at(0, 0, 0.0014).patch(w, 0.0022, STEEL);
};
function garrison(k: Kit): void {
  const p: V2[] = [
      [-0.345, -0.13],
      [-0.2, 0.09],
      [-0.02, 0.165],
      [0.15, 0.135],
      [0.31, -0.01],
      [0.33, -0.16],
      [0.18, -0.25],
      [-0.22, -0.25],
    ],
    H = 0.235,
    LEAN = 0.034;
  k.at(0, -0.07, 0).prism(p.map(([x, z]): V2 => [x * 1.05, z * 1.06 + 0.004]), 0.1, BASALT, { bevel: 0.008, corner: 0.012 });
  const wall = k.at(0, 0.03, 0);
  wall.prism(p, H, STEEL, { bevel: 0.006, corner: 0.006, batter: LEAN });
  // what a wall is made of: seams, buttresses at the corners, closed shutters in rows, copper that leads the lightning down
  for (let i = 0; i < 4; i++) {
    const [a, b] = [p[i], p[i + 1]],
      long = Math.hypot(b[0] - a[0], b[1] - a[1]),
      f = wall.wall(a, b, H, LEAN),
      n = Math.round(long / 0.062);
    for (const y of [0.075, 0.155]) f.at(0, y, 0).patch(long * 0.93, 0.0028, SHUT);
    for (let j = 1; j < n; j++) f.at(((j - n / 2) * long * 0.94) / n, H * 0.5, 0).patch(0.0026, H * 0.94, SHUT);
    for (let j = 0; j < n; j++)
      for (const y of [0.112, 0.19])
        if (!(i === 2 && j > n - 3 && y < 0.15)) shutter(f.at(((j + 0.5 - n / 2) * long * 0.94) / n, y, 0), 0.026, 0.013);
    f.at(0, H - 0.012, 0).block(long * 0.95, 0.026, 0.01, PALE, { bevel: 0.002 });
    if (i < 3) {
      const [x, z] = p[i + 1],
        out = unit([x, 0, z + 0.05]),
        foot: V3 = [x + out[0] * 0.016, -0.02, z + out[2] * 0.016],
        head: V3 = [x * 0.86 + out[0] * 0.012, H + 0.012, z * 0.8 + out[2] * 0.012];
      wall.bar(foot, head, 0.03, 0.024, ARMOUR, { bevel: 0.004 });
      wall.bar(add(foot, out, 0.0135), add(head, out, 0.0135), 0.005, 0.004, EARTH);
    }
  }
  for (const [i, n] of [[4, 4], [5, 3], [6, 6], [7, 2]]) {
    // the back has closed shutters too, and the pipes that keep her warm
    const [a, b] = [p[i], p[(i + 1) % 8]],
      long = Math.hypot(b[0] - a[0], b[1] - a[1]),
      f = wall.wall(a, b, H, LEAN);
    for (let j = 0; j < n; j++) shutter(f.at(((j + 0.5 - n / 2) * long * 0.9) / n, 0.165, 0), 0.026, 0.013);
    f.at(0, 0.1, 0).patch(long * 0.93, 0.0028, SHUT);
    if (i === 6)
      for (const x of [-0.09, -0.066])
        f.tube([[x, -0.02, 0.006], [x, 0.12, 0.007], [x + 0.03, 0.15, 0.007], [x + 0.03, H + 0.01, 0.004]], 0.0072, 6, EARTH);
  }
  // where lightning has come down the wall instead of down the copper
  for (const [i, x, y, l] of [[0, -0.045, 0.21, 0.1], [2, 0.05, 0.215, 0.13], [3, -0.04, 0.2, 0.09], [1, -0.02, 0.216, 0.06]]) {
    const f = wall.wall(p[i], p[i + 1], H, LEAN),
      scar = (from: V2, way: number, long: number, wide: number): V2 => {
        const to: V2 = [from[0] + long * sin((way * PI) / 180), from[1] - long * cos((way * PI) / 180)];
        f.face([[from[0] - wide, from[1], 0.0011], [to[0], to[1], 0.0011], [from[0] + wide, from[1], 0.0011]], SHUT);
        return [mix(from[0], to[0], 0.62), mix(from[1], to[1], 0.62)];
      };
    const knee = scar([x, y], 14 - 30 * dice(i, 61), l, 0.0048),
      next = scar(knee, -38, l * 0.62, 0.0026);
    scar(knee, 46, l * 0.5, 0.0024);
    scar(next, 20, l * 0.4, 0.0016);
  }
  // the guns, in order of seniority. They have been looking at the gate for a hundred and ninety years
  const line: [number, number, number][] = [
    [-0.2, -0.012, 1.12], [-0.085, 0.052, 1.0], [0.035, 0.076, 0.88], [0.138, 0.04, 0.76], [0.218, -0.036, 0.64],
  ];
  for (const [i, [x, z, s]] of line.entries()) gun(wall.at(x, H, z, 26 - i * 3), s, 4 + i);
  // the command post: a blade of steel, and on it a cabin that leans out over the wall. Five panes, one of them lit
  const t = wall.at(0.02, H, -0.15, 14),
    TALL = 0.2,
    blade: V2[] = [[-0.08, -0.06], [0.08, -0.06], [0.098, 0], [0.066, 0.055], [-0.066, 0.055], [-0.098, 0]];
  t.prism(blade, TALL, STEEL, { bevel: 0, corner: 0.006, taper: [0.7, 0.82], shift: [0, 0.03] });
  for (const y of [0.045, 0.115])
    t.at(0, y, y * 0.15).prism(
      blade.map(([x, z]): V2 => [x * (1.03 - y * 1.5), z * (1.03 - y * 0.9)]),
      0.007,
      ARMOUR,
      { bevel: 0.0015, corner: 0.005 },
    );
  for (const x of [-0.026, 0.026]) for (const y of [0.083, 0.152]) shutter(t.at(x, y, 0.0555 + y * 0.1, 0, 5), 0.036, 0.017);
  const cab = t.at(0, TALL - 0.006, 0.026, 0, 0, 0, 1.24),
    cabin = (z: number, w: number): V2[] => [
      [-w * 0.72, z], [w * 0.72, z], [w, z - 0.03], [w * 0.9, -0.055], [-w * 0.9, -0.055], [-w, z - 0.03],
    ];
  cab.loft(
    [cabin(0.045, 0.05), cabin(0.082, 0.085), cabin(0.082, 0.085)].map((q, i) =>
      q.map(([x, z]): V3 => [x, [0, 0.032, 0.036][i], z]),
    ),
    ARMOUR,
    { crease: 30, start: true },
  );
  cab.at(0, 0.036, 0).prism(cabin(0.082, 0.085), 0.034, STEEL, { bevel: 0, corner: 0, batter: 0.009 });
  cab.at(0, 0.07, 0).prism(
    cabin(0.082, 0.085).map(([x, z]): V2 => [x * 0.96, z * 0.95 - 0.002]),
    0.012,
    PALE,
    { bevel: 0.004, corner: 0, batter: 0.003 },
  );
  for (let i = 0; i < 5; i++) {
    // from the left: shut, shut, awake, shut, shut
    const pane = cab.at((i - 2) * 0.0235, 0.053, 0.0782, 0, -15);
    pane.window(0.0185, 0.021, SHUT, i === 1 ? AWAKE : SHUT, { rim: 0.0022, deep: 0.003 });
    if (i !== 1) pane.slats(0.0185, 0.021, 3, ARMOUR, 0.003);
  }
  cab.tube([[-0.05, 0.08, -0.02], [-0.05, 0.2, -0.02]], [0.0045, 0.002], 5, SHUT);
  for (const [y, w] of [[0.13, 0.024], [0.155, 0.016]])
    cab.bar([-0.05 - w, y, -0.02], [-0.05 + w, y, -0.02], 0.003, 0.003, SHUT);
  cab.at(-0.05, 0.203, -0.02).spark(0.006, WATCH);
  const beam = cab.at(0.05, 0.081, 0.01, 12, 14); // a searchlight, off
  beam.block(0.018, 0.012, 0.012, ARMOUR);
  beam.at(0, 0.025, -0.012, 0, 90).round(
    [[0.012, 0], [0.017, 0.012], [0.019, 0.026], [0.016, 0.026], [0, 0.02]],
    8,
    b => (b < 2 ? ARMOUR : b < 3 ? PALE : stuff('plaster', '#cfd6d8', { worn: 0 })),
  );
  const DRIFT = stuff('concrete', '#8f6d49', { worn: 0, dirty: 0.4 }),
    low = p.slice(0, 6).map(([x, z]): V2 => [x * 1.05, z * 1.06]);
  k.loft(
    [
      // it runs out at both ends
      low.map(([x, z], i): V3 => [x * (i % 5 ? 1.1 + 0.05 * dice(i, 1) : 1.01), -0.05, z * (i % 5 ? 1.16 : 1) + 0.02]),
      low.map(([x, z], i): V3 => [x * 0.99, i % 5 ? 0.018 + 0.024 * dice(i, 2) : -0.045, z * 0.98]),
    ],
    DRIFT,
    { open: true, thin: true },
  );
  // one small door, one step, one lamp, one chair
  const door = wall.wall(p[2], p[3], H, LEAN).at(-0.02, -0.03, 0.004);
  door.at(0, 0, -0.004).block(0.09, 0.15, 0.02, BASALT, { bevel: 0.004 });
  door.at(0, 0.008, 0.016).window(0.052, 0.118, PALE, SHUT, {
    rim: 0.006,
    deep: 0.006,
    outline: [[-0.027, 0], [0.027, 0], [0.027, 0.106], [0.018, 0.12], [-0.018, 0.12], [-0.027, 0.106]],
  });
  door.at(0, 0.008, 0.0185).plate(
    [[-0.0245, 0.002], [0.0245, 0.002], [0.0245, 0.104], [0.0165, 0.116], [-0.0165, 0.116], [-0.0245, 0.104]],
    0.004,
    ARMOUR,
    { bevel: 0.0015 },
  );
  door.at(0.014, 0.06, 0.0225).patch(0.004, 0.016, PALE);
  door.at(0, 0.14, 0.018).block(0.022, 0.008, 0.012, SHUT, { bevel: 0.002 });
  door.at(0, 0.1395, 0.024, 0, 90).patch(0.016, 0.009, AWAKE);
  const yard = k.at(0.03, 0.03, 0.188, 4);
  yard.at(0, -0.045, 0).block(0.12, 0.045, 0.05, BASALT, { bevel: 0.003 });
  const chair = k.at(0.125, 0.0, 0.2, 28);
  chair.at(0, 0.026, 0).block(0.03, 0.004, 0.028, EARTH, { bevel: 0.001, bottom: true });
  chair.at(0, 0.03, -0.0135, 0, -8).block(0.03, 0.034, 0.003, EARTH, { bevel: 0.001 });
  chair.both(q => {
    q.bar([0.0125, 0, 0.013], [0.0125, 0.028, -0.011], 0.003, 0.003, SHUT);
    q.bar([0.0125, 0, -0.013], [0.0125, 0.028, 0.011], 0.003, 0.003, SHUT);
  });
}

// ---- the Stormherds -------------------------------------------------------------------------------------------
// Statement: masts with a caught spark on top, and between them one great sail of leviathan skin, clear of the ground, because the ground
// here is where the lightning goes. Copper lines lead it down to stakes that glow when they have had some. Under the sail nine people
// sleep in a row, roped to the rock. One mast is broken: that was the calf.
const SKINBLUE = stuff('leather', '#5f86a3', { worn: 0, dirty: 0.25, vary: 0.02 }),
  SKINDARK = stuff('leather', '#34506c', { worn: 0, dirty: 0.25 }),
  BELLY = stuff('leather', '#b9c4bd', { worn: 0, dirty: 0.3 });
const CERAMIC = stuff('plaster', '#a04a36', { worn: 0.6, bare: '#e0a58c', dirty: 0.3 }),
  SPAR = stuff('plaster', '#c9bfac', { worn: 0.5, bare: '#7d7466' }),
  LINE = bronze('#c0763f', { bare: '#ffcf9e' }),
  STRAP = stuff('leather', '#3a3f48', { worn: 0.3 });
const CAUGHT = glowing('#b3c4ff', 0.95),
  TASTE = glowing('#8fa6ff', 0.6),
  NIGHTLAMP = glowing('#ffb45e', 0.6);
/** Insulators, a crown of copper tines, and what they have caught. */
function catcher(k: Kit, s: number, caught: boolean): void {
  const g = k.at(0, 0, 0, 0, 0, 0, s);
  g.round(
    [
      [0.008, -0.01],
      ...[0, 1, 2].flatMap((i): V2[] => [[0.027 - i * 0.003, i * 0.02], [0.024 - i * 0.003, i * 0.02 + 0.006], [0.01, i * 0.02 + 0.014]]),
      [0.012, 0.062], [0, 0.066],
    ],
    9,
    CERAMIC,
    { crease: 35 },
  );
  for (let i = 0; i < 5; i++) {
    const at = (r: number, y: number): V3 => around(i * 72 + 12, r, y);
    g.tube(
      curve([at(0.006, 0.058), at(0.034, 0.078), at(0.04, 0.115), at(0.022, 0.15)], 2),
      [0.0042, 0.004, 0.0038, 0.0035, 0.003, 0.0022, 0.0012],
      3,
      LINE,
    );
  }
  if (caught) g.at(0, 0.1, 0).ball(0.0165, CAUGHT, 7, 5);
}
/** A line of copper to the ground, and the stake it ends in. */
function earth(k: Kit, from: V3, x: number, z: number, hot: boolean): void {
  k.tube([from, [x, 0.03, z]], 0.0024, 3, LINE);
  k.at(x, -0.03, z, 0, 0, x * 40).round(
    [[0.014, 0], [0.012, 0.045], [0.006, 0.058], [0.004, 0.07], [0, 0.072]],
    6,
    b => (b < 2 ? CERAMIC : LINE),
  );
  k.at(x, 0.046, z).spark(hot ? 0.0095 : 0.006, hot ? CAUGHT : TASTE);
}
function camp(k: Kit): void {
  const SOIL = stuff('soil', '#8d6b48', { worn: 0, dirty: 0 }),
    BURNT = stuff('soil', '#2f2826', { worn: 0, dirty: 0 });
  const edge = list(18, i => 0.31 + 0.05 * dice(i, 21)),
    ground = (f: number, y: number): V3[] => list(18, i => around(i * 20, edge[i] * f, y + 0.01 * dice(i, 5)));
  k.loft([ground(1.06, -0.06), ground(0.95, 0), ground(0.55, 0.012), ground(0.05, 0.014)], SOIL, {
    crease: 45,
    end: true,
    into: BURNT,
    part: (b, j) => (b === 1 ? 0.8 * dice(j, 8) : 0.1),
  });
  // the masts
  const masts: [V3, number, number][] = [[[-0.14, 0, -0.12], 0.52, 1.1], [[0.16, 0, -0.14], 0.42, 1]];
  for (const [[x, , z], h, s] of masts) {
    k.tube([[x, -0.05, z], [x, h * 0.5, z], [x, h, z]], [0.0115, 0.0095, 0.0075], 6, SPAR);
    for (const y of [0.16, 0.3, 0.44])
      if (y < h - 0.04)
        k.at(x, h * y * 2, z).round([[0.0125, 0], [0.0125, 0.014]], 6, STRAP);
    for (const a of [30, 150, 270]) k.at(x, 0, z).bar(around(a, 0.045, -0.02), around(a, 0.006, 0.075), 0.009, 0.007, STRAP);
    catcher(k.at(x, h, z), s, true);
  }
  // the broken one, splinted, with its upper half hanging from a line
  const foot: V3 = [0.24, 0, 0.075],
    knee: V3 = [0.235, 0.19, 0.07],
    tip: V3 = [0.31, 0.055, 0.13];
  k.tube([[foot[0], -0.04, foot[2]], knee], [0.0105, 0.009], 6, SPAR, { caps: true });
  k.tube([[0.236, 0.182, 0.075], tip], [0.0085, 0.007], 6, SPAR, { caps: true });
  for (const y of [0.15, 0.168])
    k.at(foot[0] - y * 0.026, y, foot[2] - y * 0.026).round([[0.013, 0], [0.013, 0.008]], 6, STRAP);
  catcher(k.at(0.31, 0.055, 0.13, 55, 118), 0.72, false);
  // the sail: high at the masts, tied down behind, and pulled out in front over two short poles
  const A: V3 = [-0.29, 0.225, 0.12],
    B: V3 = [0.2, 0.215, 0.135],
    C: V3 = [0.16, 0.385, -0.13],
    D: V3 = [-0.14, 0.47, -0.11],
    nu = 8,
    nv = 6;
  const sail = (u: number, v: number): V3 => {
    const p = between(between(A, B, u), between(D, C, u), v),
      pull = 0.075 * sin(PI * u) * (1 - v) * (1 - v),
      side = 0.05 * sin(PI * v) * (1 - 2 * u);
    return [p[0] + side, p[1] - 0.07 * sin(PI * u) * (1 - 0.4 * v) - 0.05 * sin(PI * v), p[2] - pull];
  };
  const cloth = list(nv + 1, v => list(nu + 1, u => sail(u / nu, v / nv)));
  k.loft(cloth, (_v, u) => (u % 2 ? SKINDARK : SKINBLUE), { open: true, crease: 80 });
  k.loft(
    cloth.map(r => [...r].reverse()),
    BELLY,
    { open: true, crease: 80, into: NIGHTLAMP, part: (v, u) => 0.42 * ease(0.2, 0.8, sin((PI * u) / nu)) * ease(5, 1, v) },
  );
  // where lightning has gone through it, and what was mended afterwards
  const vein = (p: [number, number][], r: number): void =>
    k.tube(p.map(([u, v]) => add(sail(u, v), [0, 0.003, 0.001])), [r, r, r * 0.8, r * 0.6, r * 0.4], 3, TASTE);
  vein([[0.04, 1], [0.13, 0.8], [0.12, 0.6], [0.25, 0.42], [0.27, 0.2], [0.36, 0.04]], 0.0034);
  vein([[0.12, 0.6], [0.06, 0.45], [0.09, 0.3], [0.04, 0.16]], 0.0022);
  vein([[0.25, 0.42], [0.4, 0.4], [0.46, 0.27], [0.58, 0.22]], 0.0024);
  vein([[0.97, 1], [0.86, 0.82], [0.88, 0.62], [0.74, 0.5], [0.76, 0.3], [0.68, 0.1]], 0.003);
  vein([[0.88, 0.62], [0.97, 0.45], [0.93, 0.25]], 0.002);
  for (const [u, v, w, h] of [[0.5, 0.7, 0.07, 0.13], [0.82, 0.18, 0.06, 0.12]]) {
    const q = [
      [u - w, v - h], [u + w, v - h * 0.8], [u + w * 0.8, v + h], [u - w * 0.9, v + h * 0.8],
    ].map(([a, b]) => add(sail(a, b), [0, 0.0045, 0.002]));
    k.loft([[q[0], q[1]], [q[3], q[2]]], BELLY, { open: true });
  }
  k.tube(list(nu + 1, u => sail(u / nu, 0)), 0.0042, 4, STRAP);
  for (const [p, x, z] of [[A, -0.325, 0.2], [B, 0.215, 0.215]] as [V3, number, number][]) {
    k.tube([[p[0] * 0.98, -0.02, p[2] - 0.01], add(p, [0, 0.016, 0])], [0.0085, 0.0065], 5, SPAR);
    k.tube([p, [x, 0.0, z]], 0.0024, 3, STRAP);
  }
  // where it goes to ground
  for (const [i, [m, x, z]] of (
    [[0, -0.32, -0.03], [0, -0.2, -0.29], [0, -0.03, -0.27], [1, 0.12, -0.3], [1, 0.31, -0.17], [1, 0.3, -0.02]] as V3[]
  ).entries()) {
    const [[a, , c], h] = masts[m];
    earth(k, [a, h - 0.02, c], x, z, i % 3 === 1);
  }
  // nine places to sleep, and eight sleepers: somebody is always awake
  const WOOL = ['#a8512f', '#d0a24a', '#5d7f8f', '#8f3d3a', '#b98a5a', '#4d6a5e', '#c46a3a', '#7a6a8a', '#a8512f'];
  for (let i = 0; i < 9; i++) {
    const g = k.at(-0.215 + i * 0.047, 0.012, 0.035 + 0.012 * dice(i, 2), (dice(i, 4) - 0.5) * 16),
      wool = stuff('leather', WOOL[i], { worn: 0, dirty: 0.35, vary: 0 });
    if (i === 6) {
      g.at(0, 0, 0).block(0.034, 0.004, 0.105, wool, { bevel: 0.001 });
      continue;
    }
    const roll = (z: number, w: number, h: number): V3[] => [
      [-w, 0, z], [-w * 0.8, h * 0.8, z], [0, h, z], [w * 0.8, h * 0.8, z], [w, 0, z],
    ];
    g.loft(
      [roll(0.056, 0.007, 0.008), roll(0.045, 0.014, 0.019), roll(0, 0.018, 0.026), roll(-0.035, 0.016, 0.022), roll(-0.048, 0.009, 0.013)],
      wool,
      { open: true, crease: 70 },
    );
    g.at(0, 0.011, -0.053).ball(0.0105, BELLY, 5, 4);
  }
  k.tube(
    list(10, i => [-0.24 + i * 0.049, i === 0 || i === 9 ? 0.014 : 0.0385 - (i === 6 || i === 7 ? 0.012 : 0), 0.045]),
    0.0024,
    3,
    LINE,
  );
  for (const x of [-0.245, 0.205])
    k.at(x, 0, 0.045).round([[0.011, -0.01], [0.009, 0.026], [0, 0.03]], 5, CERAMIC);
  // a lamp for whoever is awake, a drum of line, a saddle for something the size of a street
  k.tube([[0.02, 0.0, 0.17], [0.02, 0.07, 0.17]], 0.003, 4, STRAP);
  k.at(0.02, 0.08, 0.17).ball(0.011, NIGHTLAMP, 6, 4);
  const drum = k.at(-0.17, 0.035, 0.185, 24, 0, 90);
  drum.at(0, -0.026, 0).round(
    [[0.03, 0], [0.03, 0.005], [0.02, 0.007], [0.02, 0.045], [0.03, 0.047], [0.03, 0.052], [0, 0.052]],
    10,
    b => (b === 2 ? LINE : STRAP),
    { start: true },
  );
  const seat = k.at(0.115, 0.012, 0.19, -24),
    HIDE = stuff('leather', '#6b4630', { worn: 0.5, bare: '#b98a60', dirty: 0.3 });
  for (const x of [-0.028, 0.028])
    (seat.both(q => q.bar([0.02, 0, 0], [0.006, 0.046, 0], 0.005, 0.005, SPAR)),
      seat.at(x, 0, 0, 90).both(q => q.bar([0.022, 0, 0], [0.008, 0.046, 0], 0.005, 0.005, SPAR)));
  const side = (x: number, w: number, y: number): V3[] => [
    [x, y - 0.024, w * 1.25], [x, y - 0.006, w], [x, y, 0], [x, y - 0.006, -w], [x, y - 0.024, -w * 1.25],
  ];
  seat.loft(
    [
      side(-0.05, 0.012, 0.086), side(-0.04, 0.017, 0.064), side(-0.012, 0.018, 0.056), side(0.02, 0.019, 0.057),
      side(0.038, 0.016, 0.066), side(0.044, 0.01, 0.078),
    ].map(r => [...r].reverse()),
    HIDE,
    { open: true, crease: 60, thin: true },
  );
  seat.at(0.006, 0.03, 0.0225).block(0.018, 0.018, 0.006, STRAP, { bevel: 0.001 });
}

/** The sail breathes: most in the middle, not at all where it is tied. Whatever lies on it goes along. */
const TIES: V3[] = [[-0.29, 0.225, 0.12], [0.2, 0.215, 0.135], [0.16, 0.385, -0.13], [-0.14, 0.47, -0.11]];
const breathing = (p: V3, _n: V3, paint: { sway?: number }, of: Stuff): void => {
  if (of !== SKINBLUE && of !== SKINDARK && of !== BELLY && of !== TASTE) return;
  if (p[1] > 0.15) paint.sway = 0.45 * ease(0.02, 0.2, min(...TIES.map(t => Math.hypot(p[0] - t[0], p[1] - t[1], p[2] - t[2]))));
};

// ---- the Handfast ---------------------------------------------------------------------------------------------
// Statement: the Wall, a blade of lit bone where people talk with their whole bodies: higher is more certain, further left is longer ago.
// Its studs are both handholds and words. Ribs reach over it, and on the highest stands a hand of light that says hello to whoever comes
// through the gate. Round doors, and not one stair: everybody here climbs.
const BONE = stuff('plaster', '#cdbf9f', { worn: 0.3, bare: '#efe6cf', dirty: 0.5 }),
  MARROW = stuff('plaster', '#f0b56a', { glow: 0.26, worn: 0, dirty: 0 }),
  RIG = steel('#33586e'),
  TEALCOAT = stuff('plaster', '#3f8f88', { worn: 0.5 });
const CORAL = stuff('plaster', '#d0603f', { worn: 0.5, bare: '#f0c0a8' }),
  GRIP = stuff('leather', '#3b3f44', { worn: 0.4 }),
  WORDS = ['#6ff0d2', '#ffd36b', '#ff86b6'].map(c => glowing(c, 0.72)),
  PALM = steel('#3d4851'),
  GREETING = glowing('#ffcb74', 0.46);
/** A hand that speaks: five fingers of light on a dark palm, held up with the palm to the front. Its wrist is here. */
function hand(k: Kit, s: number): void {
  const g = k.at(0, 0, 0, 0, 0, 0, s),
    palm: V2[] = [[-0.024, 0], [0.024, 0], [0.045, 0.03], [0.047, 0.078], [0.03, 0.092], [-0.034, 0.088], [-0.046, 0.07], [-0.042, 0.028]];
  g.at(0, 0, -0.012).plate(palm, 0.024, PALM, { bevel: 0.005, back: true });
  g.at(0, 0.045, 0.012).plate(ngon(9, 0.017), 0.003, GREETING, { bevel: 0.001 });
  g.at(0, -0.02, 0).round([[0.02, 0], [0.026, 0.004], [0.026, 0.02], [0.019, 0.024]], 8, CORAL);
  // from the thumb on: where it begins, which way it points, how long its three bones are, how far each one bends
  const fingers: [number, number, number, number[], number][] = [
    [0.045, 0.034, -58, [0.03, 0.026], 12], [0.036, 0.09, -11, [0.032, 0.024, 0.018], 7], [0.012, 0.096, -2, [0.036, 0.027, 0.02], 5],
    [-0.013, 0.094, 7, [0.033, 0.025, 0.019], 7], [-0.036, 0.084, 17, [0.026, 0.019, 0.015], 10],
  ];
  for (const [x, y, roll, bones, bend] of fingers) {
    let f = g.at(x, y, 0, 0, 0, roll),
      w = bones.length === 2 ? 0.0125 : 0.0115;
    f.ball(w * 0.72, PALM, 6, 4);
    for (const l of bones) {
      f = f.at(0, 0, 0, 0, bend);
      f.at(0, 0.004, 0).prism(rect(w * 1.7, w * 1.5), l - 0.004, GREETING, { bevel: 0.002, corner: 0.0035, taper: 0.86, bottom: true });
      f = f.at(0, l, 0);
      w *= 0.88;
    }
  }
}
function handfast(k: Kit): void {
  const SAND = stuff('sand', '#c9bb9c', { worn: 0, dirty: 0 }),
    edge = list(18, i => 0.32 + 0.045 * dice(i, 31)),
    ground = (f: number, y: number): V3[] => list(18, i => around(i * 20, edge[i] * f, y + 0.008 * dice(i, 6)));
  k.loft([ground(1.06, -0.06), ground(0.95, 0.002), ground(0.55, 0.014), ground(0.05, 0.016)], SAND, { crease: 50, end: true });
  // the Wall: a shell of bone round a meeting floor. `u` runs from -1 on the left to 1 on the right
  const yard = k.at(0.0, 0.012, 0.075),
    R = 0.262,
    turn = 84;
  const high = (u: number): number => 0.27 + 0.165 * ease(1, -0.55, u) + 0.05 * sin(u * 5.2 + 1) - 0.16 * ease(0.78, 1, abs(u)),
    lean = (y: number): number => 0.05 * (y / 0.5) ** 2;
  const spot = (u: number, y: number, back = 0): V3 => around(180 + u * turn, R - lean(y) + back, y),
    on = (u: number, y: number): Kit => yard.at(...spot(u, y, -0.001), u * turn, y * 23);
  const rings = list(13, i => {
    const u = -1 + i / 6,
      h = high(u),
      thick = 0.03 - 0.012 * abs(u);
    return [
      ...[0, 0.22, 0.45, 0.7, 0.92].map(t => spot(u, t * h - (t ? 0 : 0.03))),
      spot(u, h, thick * 0.45),
      ...[0.8, 0.4, 0].map(t => spot(u, t * h - (t ? 0 : 0.03), thick)),
    ];
  });
  yard.loft(rings, BONE, {
    crease: 45,
    start: true,
    end: true,
    into: MARROW,
    part: (i, j) => (j === 4 || j === 5 ? 0.5 : j === 3 ? 0.24 : 0) * (0.7 + 0.3 * dice(i, 3)),
  });
  // what is being said: three sentences that run along it, and the plain holds in between
  for (let s = 0; s < 3; s++)
    for (let i = 0; i < 17; i++) {
      const u = -0.88 + (i / 16) * 1.74,
        y = max(0.135, high(u) * (0.47 + s * 0.16) + 0.026 * sin(i * 0.8 + s * 2.1));
      if (dice(i, s, 7) < 0.2 || y > high(u) * 0.94) continue;
      on(u, y).plate(ngon(5, 0.0062 + 0.0024 * dice(i, s), i * 31), 0.006, WORDS[s], { bevel: 0 });
    }
  for (let i = 0; i < 26; i++) {
    const u = -0.86 + 1.7 * dice(i, 41),
      y = high(u) * (0.36 + 0.52 * dice(i, 42));
    on(u, y).plate(ngon(4, 0.0055, i * 40), 0.0055, GRIP, { bevel: 0 });
  }
  // doors, and ledges to stop and talk on
  for (const [i, u] of [-0.72, -0.36, 0.0, 0.36, 0.72].entries()) {
    const d = on(u, 0.062),
      round = ngon(12, 0.05, 15);
    d.window(0, 0, i % 2 ? CORAL : TEALCOAT, GRIP, { outline: round, rim: 0.007, deep: 0.009 });
    if (i !== 2) d.at(0, 0, 0.0025).plate(inset(round, 0.004), 0.004, i % 2 ? TEALCOAT : BONE, { bevel: 0.0015 });
    else
      for (const [r, c] of [[0.043, MARROW], [0.026, glowing('#ffc373', 0.5)]] as [number, Stuff][])
        d.at(0, (0.043 - r) * -0.7, 0.0036 + (0.043 - r) * 0.04).face(ngon(12, r, 15).map(([x, y]): V3 => [x, min(y, r * 0.35), 0]), c);
    if (i !== 2) d.at(0, 0, 0.0066).plate(ngon(6, 0.012), 0.004, i % 2 ? WORDS[1] : WORDS[0], { bevel: 0.001 });
  }
  for (const [u, y, r] of [[-0.52, 0.215, 0.042], [-0.12, 0.3, 0.036], [0.3, 0.2, 0.04], [0.62, 0.14, 0.03]]) {
    const l = on(u, y),
      fan = list(6, (i): V2 => {
        const [x, , z] = around(-90 + i * 36, r);
        return [x, z];
      });
    l.at(0, 0, 0, 0, -y * 23).prism(fan, 0.007, RIG, { bevel: 0.0015, corner: 0, bottom: true });
    l.bar([0, -0.03, 0], [0, 0, r * 0.8], 0.005, 0.005, RIG);
    l.at(r * 0.4, 0.007, r * 0.4).block(0.016, 0.014, 0.013, i4(u) ? CORAL : TEALCOAT, { bevel: 0.0015 });
  }
  // ribs behind it, reaching over
  for (const [u, h, over] of [[-0.92, 0.35, 0.05], [-0.5, 0.505, 0.11], [0.02, 0.48, 0.12], [0.5, 0.39, 0.09], [0.9, 0.27, 0.04]]) {
    const at = (y: number, back: number): V3 => around(180 + u * turn, R + back, y);
    yard.tube(
      curve([at(-0.04, 0.05), at(h * 0.4, 0.058), at(h * 0.8, 0.02), at(h, -over * 0.6), at(h * 0.985, -over)], 2),
      [0.021, 0.02, 0.0195, 0.0185, 0.017, 0.0145, 0.012, 0.0085, 0.003],
      6,
      BONE,
      { crease: 60 },
    );
  }
  // lines from rib to rib. One of them is a treaty: for as long as it is taut it is law
  const tip = (u: number, h: number, back: number): V3 => around(180 + u * turn, R + back, h);
  yard.cable(tip(-0.5, 0.485, -0.03), tip(0.02, 0.465, -0.04), 0.008, 0.003, CORAL, 4);
  yard.cable(tip(0.02, 0.465, -0.04), tip(0.5, 0.375, -0.03), 0.03, 0.002, GRIP, 5);
  yard.cable(tip(-0.92, 0.335, 0), tip(-0.5, 0.44, 0.0), 0.03, 0.002, GRIP, 4);
  for (const [u, h, low, z] of [[-0.3, 0.468, 0.09, 0.06], [0.2, 0.425, 0.13, 0.07]]) {
    // ropes with knots, and a load going up
    const top = tip(u, h, -0.05 - z * 0.4),
      end: V3 = [top[0], low, top[2]];
    const loose = like(GRIP, { sway: 0.25 });
    yard.tube([top, end], 0.0022, 3, loose);
    for (let i = 1; i < 6; i++) yard.at(...between(top, end, i / 6)).spark(0.0042, loose);
    if (u > 0)
      yard
        .at(end[0], end[1] - 0.032, end[2], 20)
        .block(0.036, 0.034, 0.03, like(CORAL, { sway: 0.25 }), { bevel: 0.003, bottom: true });
  }
  const crown = tip(-0.5, 0.505, -0.05);
  yard.tube([add(crown, [0, -0.03, 0]), add(crown, [0, 0.015, 0.0])], [0.012, 0.014], 7, RIG);
  hand(yard.at(crown[0], crown[1] + 0.028, crown[2], 14), 0.86);
  // the floor where strangers are looked at: first at their hands
  yard.at(0.01, -0.006, 0.02).round(
    [[0.1, 0], [0.098, 0.026], [0.094, 0.029], [0.089, 0.029], [0.086, 0.026], [0, 0.026]],
    16,
    b => (b === 2 ? glowing('#5fdcc0', 0.5) : b < 4 ? RIG : BONE),
    { crease: 25 },
  );
}
const i4 = (u: number): boolean => u < 0;

// ---- the Palimpsest --------------------------------------------------------------------------------------------
// Statement: black living ground that has broken through the ice, and what it remembers standing up out of it. People who only stood
// there, and then ran, with a pulse still going in each of them. Behind them leans the bow of the ship that landed on them three
// centuries ago, with edges that are still hot. A row of prints comes to meet you. The last of them is a child's wooden shoe.
const NIGHT: V3 = [0.075, 0.066, 0.105],
  SHEEN: V3 = [0.2, 0.21, 0.36],
  PULSE = glowing('#ff6a4a', 0.8),
  HOT = glowing('#ff8240', 0.75),
  TAR = stuff('skin', '#2a2740', { worn: 0.6, bare: '#6468a0', dirty: 0 });
const COLD = stuff('snow', '#b9c8d3', { worn: 0.4, bare: '#dfeaf2', dirty: 0 }),
  DEEPICE = stuff('glassy', '#7ba3bd', { worn: 0.5, bare: '#cfe6f2', dirty: 0 });
interface Memory {
  x: number;
  z: number;
  face: number;
  s: number;
  stride: number;
  arms: number;
  bow: number;
}
/** Those who were there. Some have not understood yet. The small one is a child. */
const CROWD: Memory[] = [
  { x: 0.115, z: 0.13, face: 22, s: 1.02, stride: 1, arms: 1, bow: 0.5 },
  { x: -0.06, z: 0.1, face: -8, s: 1.06, stride: 0.9, arms: -0.9, bow: 0.42 },
  { x: 0.035, z: 0.03, face: 14, s: 0.98, stride: 0.8, arms: 0.9, bow: 0.4 },
  { x: -0.17, z: 0.03, face: -24, s: 1.04, stride: 0.7, arms: 0.8, bow: 0.3 },
  { x: 0.19, z: 0.03, face: 40, s: 1.05, stride: 0.8, arms: -0.8, bow: 0.35 },
  { x: -0.115, z: -0.035, face: 8, s: 0.66, stride: 0.15, arms: 0.1, bow: 0 },
  { x: 0.09, z: -0.06, face: -6, s: 1.08, stride: 0.1, arms: 0.1, bow: 0 },
];
const HEART = ({ x, z, face, s, bow: b }: Memory): V3 => {
  const [dx, , dz] = around(face, (0.0125 + b * 0.022) * s);
  return [x + dx, 0.012 + 0.0925 * s, z + dz];
};
/** A person as the ground remembers one: no face, and feet that run out into the plain. */
function memory({ x, z, face, s, stride, arms, bow: b }: Memory): Shape {
  const hip: V3 = [0, 0.06, 0],
    chest: V3 = [0, 0.09, b * 0.017],
    neck: V3 = [0, 0.104, b * 0.027],
    head: V3 = [0, 0.1205, b * 0.037];
  const leg = (d: number): Shape =>
    tube(
      [
        [d * 0.006, 0.06, 0],
        [d * 0.0095, 0.033, d * stride * 0.02 + stride * 0.007],
        [d * 0.0105, 0.002, d * stride * 0.031 - stride * 0.004],
      ],
      [0.0088, 0.0066, 0.006],
      0.005,
    );
  const arm = (d: number): Shape =>
    tube(
      [
        [d * 0.0165, 0.0985, b * 0.024],
        [d * 0.027, 0.08 + 0.004 * abs(arms), b * 0.016 - d * arms * 0.012],
        [d * 0.0255, 0.067 + 0.017 * abs(arms), b * 0.02 - d * arms * 0.033],
      ],
      [0.0056, 0.0047, 0.0042],
      0.004,
    );
  const trunk = tube([hip, [0, 0.074, b * 0.008], chest, [0, 0.0985, b * 0.023]], [0.0092, 0.0086, 0.0118, 0.0088], 0.006),
    shoulders = limb([-0.0135, 0.0985, b * 0.024], [0.0135, 0.0985, b * 0.024], 0.0062);
  const person = blend(
    0.0035,
    blend(0.006, trunk, shoulders),
    leg(1),
    leg(-1),
    arm(1),
    arm(-1),
    limb(neck, head, 0.0046, 0.0046),
    move(ellipsoid(0.0082, 0.0104, 0.0092), ...head),
  );
  const pools = [-1, 1].map(d => move(ellipsoid(0.02, 0.0085, 0.02), d * 0.0105, 0, d * stride * 0.031 - stride * 0.004));
  return move(turn(grow(blend(0.011, person, ...pools), s), 0, face, 0), x, 0.012, z);
}
/** The bow of the ship: where it comes out of the ground, and how it leans over everybody. */
const prow = (k: Kit): Kit => k.at(0.0, -0.03, -0.29, 9, 40, -5);
function clay(): Shape {
  const plain = field(
    (x, y, z) => {
      const a = Math.atan2(x, z),
        rim = 0.315 + 0.045 * noise(cos(a) * 2.1 + 3, sin(a) * 2.1, 1) + 0.015 * noise(cos(a) * 5, sin(a) * 5, 4),
        r = Math.hypot(x, z) / rim;
      const wave = 0.075 * Math.exp(-(((z + 0.215) / 0.075) ** 2) - (x / 0.2) ** 2),
        swell = 0.012 + 0.008 * noise(x * 7, 1, z * 7) + wave;
      return (y - mix(-0.07, swell, ease(1, 0.8, r))) * 0.74;
    },
    [0, 0, 0, 0.45],
  );
  // it still has hold of the ship, the way you would hold on to a thought
  const strands = (
    [
      [-0.13, -0.17, -0.085, 0.17, -0.14], [0.16, -0.16, 0.1, 0.18, -0.13], [-0.075, -0.1, -0.05, 0.235, -0.06],
      [0.1, -0.09, 0.062, 0.24, -0.05],
    ] as number[][]
  ).map(([x, z, a, h, b]) =>
    tube([[x, 0, z], [mix(x, a, 0.45), h * 0.45, mix(z, b, 0.35)], [a, h, b]], [0.021, 0.006, 0.012], 0.02),
  );
  return blend(0.02, plain, ...strands, ...CROWD.map(memory));
}
function palimpsest(k: Kit): void {
  // plates of ice that it has pushed aside
  for (const [i, [a, r, size, tilt]] of (
    [
      [8, 0.34, 0.046, 10], [38, 0.325, 0.062, 18], [68, 0.33, 0.08, 24], [100, 0.335, 0.075, 28], [136, 0.32, 0.085, 22],
      [172, 0.335, 0.085, 26], [208, 0.33, 0.085, 24], [244, 0.335, 0.075, 28], [276, 0.33, 0.08, 22], [306, 0.33, 0.066, 24],
      [334, 0.33, 0.052, 14],
    ] as number[][]
  ).entries()) {
    const p = list(6, (j): V2 => {
      const [x, , z] = around(j * 60 + 34 * dice(i, j), size * (0.72 + 0.5 * dice(i, j, 2)));
      return [x, z * 0.72];
    });
    k.ring(a, r, -0.035)
      .at(0, 0, 0, 0, tilt, (dice(i, 9) - 0.5) * 16)
      .prism(p, 0.046 + 0.022 * dice(i, 8), DEEPICE, { bevel: 0.005, corner: 0.006, batter: 0.004, top: COLD });
  }
  // the ship: one long blade with a keel, black like everything here, and edges that still burn
  const ship = prow(k),
    ribs: [number, number, number][] = [
      [0, 0.115, 0.05], [0.14, 0.14, 0.058], [0.28, 0.128, 0.054], [0.4, 0.088, 0.04], [0.475, 0.045, 0.024], [0.52, 0.006, 0.006],
    ];
  const ring = ([y, w, d]: [number, number, number]): V3[] => [
    [0, y, d], [w * 0.5, y, d * 0.86], [w, y, 0.004], [w * 0.62, y, -d * 0.55], [0, y, -d * 0.72], [-w * 0.62, y, -d * 0.55],
    [-w, y, 0.004], [-w * 0.5, y, d * 0.86],
  ];
  ship.loft(ribs.map(ring), TAR, { crease: 22, end: true });
  for (const j of [0, 2, 6])
    for (const [from, to] of j
      ? [
          [1, 2],
          [2, 3],
          [3, 5],
        ]
      : [
          [1, 2],
          [3, 5],
        ]) {
      const line = ribs
        .slice(from, to + 1)
        .map(q => ring(q)[j])
        .map((q): V3 => [q[0] * 1.004, q[1], q[2] + (j ? 0 : 0.001)]);
      line[0] = between(line[0], line[1], 0.12 + 0.2 * dice(j, from));
      ship.tube(line, line.map((_, i) => (i === 0 || i === line.length - 1 ? 0.001 : 0.0032)), 3, HOT);
    }
  for (const s of [-1, 1])
    for (const y of [0.17, 0.215, 0.26, 0.305]) {
      // where it came down on its engines
      const f = ship.at(s * 0.036, y, 0.0535 - Math.max(0, y - 0.2) * 0.08, 0, 92);
      f.at(0, 0, 0, 0, -90).patch(0.03, 0.011, y < 0.22 ? HOT : TAR, 0.0022);
    }
  for (const m of CROWD) k.at(...HEART(m)).spark(0.0046 * m.s, PULSE);
  // prints, raised instead of pressed. They have come to meet you
  const sole = (g: Kit, l: number, w: number): void => {
    g.prism(
      [
        [-w, -l * 0.42], [-w * 0.9, 0.02 * l], [-w * 0.75, l * 0.5], [w * 0.55, l * 0.5], [w, l * 0.12], [w * 0.8, -l * 0.42],
        [0, -l * 0.52],
      ].map(([x, z]): V2 => [x, z]),
      0.004,
      TAR,
      { bevel: 0.0012, corner: 0 },
    );
    g.at(0, 0.0042, l * 0.12, 0, -90).patch(w * 1.1, l * 0.36, stuff('skin', '#5b5f94', { glow: 0.1, worn: 0, dirty: 0 }), 0);
  };
  for (let i = 0; i < 7; i++) {
    const t = i / 6,
      d = i % 2 ? 1 : -1;
    sole(k.at(mix(-0.12, 0.03, t) + d * 0.013, 0.013, mix(0.12, 0.275, t), 32 - t * 14), 0.044, 0.0085);
  }
  sole(k.at(0.075, 0.013, 0.262, 14), 0.026, 0.0066);
  // what it was given yesterday, and gave back: a crate, and the same crate, grown
  crate(k.at(-0.165, 0.012, 0.2, 20), 0.044, 0.034, 0.034, stuff('plaster', '#c3c8c6'), stuff('plaster', '#d8702c'));
  crate(k.at(-0.215, 0.01, 0.145, 34), 0.044, 0.034, 0.034, TAR, TAR);
}
/** Black, but not one black: blue where it is stretched, violet where it folds, and warm close to a pulse. */
const alive = (p: V3, n: V3, m: Mat, ao: number, edge: number): void => {
  const k = noise(p[0] * 21, p[1] * 21, p[2] * 21),
    t = clamp(0.22 + 0.5 * n[1] + 0.3 * k + edge * 0.35) * ao;
  const near = min(...CROWD.map(HEART).map(c => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]))),
    warm = ease(0.03, 0.004, near);
  const vein = ease(0.08, 0, abs(noise(p[0] * 8 + 4, p[1] * 5, p[2] * 8))) * ease(0.05, 0.012, p[1]) * n[1];
  [m.r, m.g, m.b] = NIGHT.map((v, i) =>
    clamp(mix(v, SHEEN[i], t) + warm * [0.5, 0.1, 0.05][i] + vein * [0.05, 0.1, 0.2][i]),
  ) as V3;
  m.glow = 0.03 + 0.16 * warm + 0.14 * vein;
};

// ---- the list ----------------------------------------------------------------------------------------------
export const models: Model[] = [
  structure('home_wake', haven, { dust: '#8d8a66', bounce: 0.075 }),
  structure('home_moths', house, { dust: '#5b5570', much: 0.5, bounce: 0.07 }),
  structure('home_moss', palimpsest, {
    clay: () => paint(clay(), 'skin', '#1d1a26', { vary: 0 }),
    res: 0.0033,
    tris: 3700,
    bounds: [[-0.38, -0.05, -0.38], [0.38, 0.27, 0.38]],
    look: alive,
    dust: '#dfe9f0',
    much: 0,
    bounce: 0.05,
  }),
  structure('home_saltmothers', breathkeepers, { dust: '#dcc8bc', much: 0.6, bounce: 0.055 }),
  structure('home_anvil', anvil, { dust: '#77706a', much: 0.45, bounce: 0.055 }),
  structure('home_garrison', garrison, { dust: '#a5825c', much: 0.5, bounce: 0.085 }),
  structure('home_shepherds', camp, { dust: '#a5825c', much: 0.5, bounce: 0.06, after: breathing }),
  structure('home_handfast', handfast, { dust: '#cbbf9f', much: 0.5, bounce: 0.06 }),
];
