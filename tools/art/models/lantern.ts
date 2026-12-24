// The luminous forest. Its star is weak and its nights are long, so every plant here saves the day up and spends it after dark. Nothing
// simply glows: the light always has a place. It burns in the seed inside a husk that has gone to lace, runs down the folds of a skirt
// that winds round a mast, lies in a nest between stilts, stands in a cup. Everything round it is dark, violet and blue, to see it better.
import type { Model } from '../mesher.ts';
import {
  along, bead, bow, bush, chip, clamp, cloud, cross, ease, fern, grown, HERE, kite, landOf, leaf, leafy, less, list, lowLeaves, lump, Mesh, mix,
  moved,
  plus, ramp, ribbon, rootsOf, rough, sheet, shift, some, spun, stem, stone, tone, toward, trunkDown, turned, twig, unit, UP, woody,
  type Colors, type Dice, type Garden, type Land, type Paint,
} from '../nature.ts';
import { blend, cut, limb, lumpy, noise, paint, rand, tube, type Shape, type V3 } from '../sdf.ts';

const { abs, floor, max, min, PI, sin, sqrt } = Math;

// ---- colours ---------------------------------------------------------------------------------------------
const PLUM: Colors = ['#221c33', '#43375e', '#7f6a9c'], INK: Colors = ['#14212f', '#25455c', '#5c86a0'],
  ROSE: Colors = ['#33202e', '#6d3f52', '#ad7082'];
const BARK = '#6a5c62', DARK = '#3d3540', MOSS = '#4d6a78';
/** Light, from where it is thick and dark to where it burns. */
const AMBER: Colors = ['#5b2d26', '#a9522c', '#ec9a4c', '#ffdca4'], MINT: Colors = ['#1f4148', '#3b8a82', '#86dcc0', '#dcfff0'],
  BLUSH: Colors = ['#4b2338', '#a94a62', '#f0937f', '#ffdcc4'];
/** Something with light in it or behind it: t is how close to the light it is, 0 to 1. */
const lit = (c: Colors, t: number, sway = 0, power = 1): Paint => ({ on: 'skin', rgb: ramp(c, t), glow: power * 0.8 * clamp(t) ** 1.7, sway });
const wood = (h: number, sway: (y: number) => number, green = 0.7): NonNullable<Model['finish']> => woody(h, MOSS, sway, green);
const foot = (m: Mesh, r: Dice, n: number, from: number, size: number, top: Colors = INK): void => lowLeaves(m, r, n, from, size, top, ROSE);

// ---- husk trees ------------------------------------------------------------------------------------------
/** A husk that has gone to lace: six ribs, what is left of the skin between them, and inside it the seed that burns. Hangs from `top`. */
function husk(m: Mesh, top: V3, down: V3, long: number, wide: number, r: Dice, c: Colors, sway: number): void {
  const side = unit(cross(down, toward(r() * 360))), off = r() * 60, out = (a: number): V3 => spun(side, down, a);
  const at = (a: number, t: number, k = 1): V3 => plus(plus(top, down, t * long), out(a), k * wide * sin(PI * t ** 0.82) ** 0.72);
  /** How much of the light of the seed gets to a height. */
  const near = (t: number): number => clamp(1 - abs(t - 0.56) * 1.5);
  const steps = [0.02, 0.24, 0.52, 0.8, 1];
  for (let i = 0; i < 6; i++) {
    const a = off + i * 60 + some(r, -6, 6);
    ribbon(m, steps.map(t => at(a, t)), [0.13, 0.2, 0.22, 0.17, 0].map(v => v * wide), t => plus(out(a), down, (t - 0.5) * 1.3),
      t => ({ on: 'leather', rgb: ramp(['#4a3038', '#8a5648', '#b07a5a'], t), sway }), t => lit(c, 0.25 + 0.6 * near(t), sway), 0.5);
  }
  for (const i of [0, 1 + floor(r() * 2), 4]) { // skin that has held out
    const a = off + i * 60,
      rows = [0.06, 0.32, 0.6, i ? 0.72 : 0.84].map((t, k) => [at(a, t, 0.98), at(a + 30, t + (k === 3 ? 0.05 : 0), 1.02), at(a + 60, t, 0.98)]);
    sheet(m, rows, (_u, v) => lit(c, 0.3 + 0.42 * near(v * 0.8), sway), (_u, v) => lit(c, 0.55 + 0.4 * near(v * 0.8), sway));
  }
  lump(m, plus(top, down, long * 0.54), [wide * 0.42, long * 0.2, wide * 0.42], () => lit(c, 1, sway), 1, 0.15);
  for (let i = 0; i < 4; i++) {
    const o = out(off + i * 90 + 20);
    kite(m, {
      from: top, way: plus(o, down, 0.55), up: plus(o, down, -1), long: long * some(r, 0.3, 0.44), wide: long * 0.17,
      look: leafy(PLUM, r, [sway, sway]), under: leafy(ROSE, r, [sway, sway]),
    });
  }
}
/** A thin dark tree whose boughs bend under their lamps. */
function huskTree(seed: number, h: number, boughs: [compass: number, from: number, out: number, up: number, size: number][], c: Colors): Model {
  const r = rand(seed * 37 + 5), m = new Mesh(), sway = (y: number): number => 0.5 * ease(h * 0.25, h * 1.1, y), lean = toward(r() * 360);
  const path: V3[] = [
      [0, -0.04, 0], plus([0, h * 0.24, 0], lean, h * 0.035), plus([0, h * 0.52, 0], lean, -h * 0.02), plus([0, h * 0.8, 0], lean, h * 0.05),
    ], body: Shape[] = [tube(path, [h * 0.045, h * 0.027, h * 0.021, h * 0.013], 0.03), ...rootsOf(r, 5, h * 0.036, h * 0.2)];
  for (const [compass, from, out, up, size] of boughs) {
    const root = along(path, from), o = toward(compass), top = plus(plus(root, o, h * out * 0.62), UP, h * up),
      end = plus(plus(root, o, h * out), UP, h * (up - 0.03)), bend = plus(plus(root, o, h * out * 0.2), UP, h * up * 0.72);
    stem(
      m, [root, bend, top, end], [h * 0.0155, h * 0.0125, h * 0.009, h * 0.006], 4,
      (t, p) => ({ on: 'bark', rgb: shift(tone(BARK), -t * 0.25), sway: sway(p[1]) })
    );
    husk(m, end, unit([o[0] * 0.16, -1, o[2] * 0.16]), h * size, h * size * 0.36, r, c, sway(end[1]));
    for (let i = 0; i < 5; i++) { // leaves along the bough, in pairs
      const p = along([root, bend, top, end], some(r, 0.35, 0.95)), s = i % 2 ? 1 : -1, l = h * some(r, 0.07, 0.115), w = sway(p[1]);
      kite(m, {
        from: p, way: plus(toward(compass + s * some(r, 50, 110)), UP, some(r, -0.4, 0.3)), up: UP, long: l, wide: l * 0.44,
        look: leafy(i % 3 ? PLUM : INK, r, [w, w + 0.35]), under: leafy(ROSE, r, [w, w + 0.35]),
      });
    }
  }
  const top = path[3];
  cloud(
    m,
    {
      at: plus(top, UP, h * 0.03), size: [h * 0.12, h * 0.06, h * 0.12], n: 20, long: h * 0.105, wide: 0.5,
      look: out => leafy(out[1] < -0.1 ? ROSE : PLUM, r, [sway(top[1]), sway(top[1]) + 0.35]),
    }, r
  );
  foot(m, r, 5, h * 0.09, h * 0.12);
  return grown({
    name: `lantern_husk_${seed}`, body: paint(lumpy(blend(0.022, ...body), 0.003, 26, seed), 'bark', BARK, { vary: 0.2 }), res: 0.0062,
    tris: 130,
    mesh: m, reach: 0.1, floor: true, finish: wood(h, sway),
  });
}

// ---- winding lamps ---------------------------------------------------------------------------------------
/** A mast with one pleated skirt that winds round it. On top it is dark as velvet; the light runs down inside the folds. */
function spire(seed: number, h: number, turns: number, pleats: number, c: Colors): Model {
  const r = rand(seed * 19 + 8), m = new Mesh(), dir = seed % 2 ? 1 : -1, off = r() * 360,
    sway = (y: number): number => 0.35 * ease(h * 0.1, h, y), n = pleats * 2 + 1;
  const path = bow([0, -0.03, 0], [some(r, -0.09, 0.09), 1, some(r, -0.09, 0.09)], h * 1.02, 0, 6, 0.12, seed);
  stem(
    m, path, [0.05, 0.034, 0.028, 0.024, 0.018, 0.012, 0.002].map(v => v * h), 6,
    (t, p) => ({ on: 'bark', rgb: shift(tone(DARK), t * 0.4 - 0.1), sway: sway(p[1]) }), { ribs: 0.14, twist: 240 * dir }
  );
  for (let i = 0; i < 5; i++) {
    const a = i * 72 + some(r, -15, 15);
    stem(
      m, [[0, h * 0.1, 0], plus([0, 0.014, 0], toward(a), h * 0.07), plus([0, -0.02, 0], toward(a + 14), h * some(r, 0.12, 0.17))],
      [h * 0.02, h * 0.018, h * 0.005], 4, twig([DARK, BARK], [0, 0])
    );
  }
  const cols = list(n, i => i), rows = [0, 0.5, 1].map(q => cols.map((i): V3 => {
    const t = i / (n - 1), a = off + dir * t * turns * 360, ridge = i % 2 ? 1 : -1, fade = min(1, (1 - t) * 7 + 0.15, t * 6 + 0.35),
      reach = h * mix(0.27, 0.085, t ** 0.8) * q * fade * (q === 1 && ridge > 0 ? 1.06 : 1);
    return plus(
      plus(along(path, mix(0.24, 0.95, t)), toward(a), h * 0.016 + reach), UP,
      reach * mix(0.62, 0.9, t) - (reach * reach * mix(2.6, 2.2, t)) / h + ridge * h * 0.0125 * q * (1 + q * 0.5)
    );
  }));
  if (dir > 0) for (const row of rows) row.reverse();
  const fold = (u: number): number => Math.round(u * (n - 1)) % 2, high = (u: number): number => mix(0.24, 0.95, dir > 0 ? 1 - u : u) * h;
  sheet(m, rows,
    (u, v) => ({
      on: 'leather', rgb: v > 0.9 ? shift(ramp(c, 0.36), -0.1) : shift(ramp(PLUM, 0.1 + v * 0.4), fold(u) ? 0.16 : -0.2),
      sway: sway(high(u)) + v * 0.12, glow: v > 0.9 ? 0.1 : 0,
    }),
    (u, v) => lit(c, (fold(u) ? 0.5 : 0.98) - v * (fold(u) ? 0.2 : 0.4), sway(high(u)) + v * 0.12));
  foot(m, r, 6, h * 0.1, h * 0.11);
  return grown({ name: `lantern_spire_${seed}`, mesh: m, reach: 0.1, floor: true });
}

// ---- stilt trees -----------------------------------------------------------------------------------------
/** The dark ones that make this a forest. They stand on stilts, and between the stilts they keep their seeds warm. */
function stilts(seed: number, h: number, legs: number, c: Colors): Model {
  const r = rand(seed * 43 + 6), m = new Mesh(), sway = (y: number): number => 0.38 * ease(h * 0.35, h * 1.1, y),
    waist = h * some(r, 0.27, 0.33), lean = plus(HERE, toward(r() * 360), h * 0.05), off = r() * 360;
  const crotch: V3 = plus([0, h * 0.62, 0], lean),
    body: Shape[] = [tube([[0, waist * 0.9, 0], plus([0, h * 0.46, 0], lean, -0.4), crotch], [h * 0.04, h * 0.031, h * 0.03], 0.03)];
  for (let i = 0; i < legs; i++) {
    const a = off + (i * 360) / legs + some(r, -14, 14), d = h * some(r, 0.15, 0.21),
      p = (k: number, y: number, b = a): V3 => plus([0, y, 0], toward(b), d * k);
    body.push(
      tube(
        [p(0.06, waist * 1.12), p(0.5, waist * 0.86), p(0.88, waist * 0.4, a + 6), p(1.02, -0.025, a + 10)],
        [h * 0.021, h * 0.0165, h * 0.013, h * 0.0125], 0.02
      )
    );
  }
  // the seeds: a clutch of eggs with light in them, brightest where they touch
  for (let i = 0; i < 5; i++) {
    const s = h * some(r, 0.024, 0.04), p = plus([0, 0.001, 0], toward(i * 137), h * 0.034 * sqrt(i * 1.5));
    bead(m, p, unit(plus(UP, p, some(r, 1, 7))), s * 2.3, s * 0.92, t => lit(c, 0.98 - 0.5 * t), 7, [0.35, 0.95, 0.96, 0.6, 0]);
  }
  for (let i = 0; i < 7; i++) { // laid out on dead leaves
    const l = h * some(r, 0.08, 0.13);
    kite(m, {
      from: plus([0, 0.002, 0], toward(i * 51 + 10), h * 0.045), way: toward(i * 51 + some(r, -10, 10), some(r, 4, 26)), up: UP, long: l,
      wide: l * 0.5, look: t => lit(BLUSH, 0.5 - t * 0.45), under: leafy(ROSE, r, [0, 0]),
    });
  }
  const leaves = (at: V3, wide: number, n: number): void => cloud(
    m,
    {
      at, size: [wide, wide * 0.4, wide], n, long: h * 0.1, wide: 0.56,
      look: out => leafy(out[1] < -0.12 ? ROSE : r() < 0.3 ? INK : PLUM, r, [sway(at[1]), sway(at[1]) + 0.4]),
    }, r
  );
  for (let i = 0; i < 3; i++) {
    const a = off + 40 + i * 120 + some(r, -15, 15), o = toward(a), high = [0.05, 0.16, 0.28][i],
      end = plus(plus(crotch, o, h * mix(0.2, 0.09, high * 3)), UP, h * high + h * 0.06),
      mid = plus(plus(crotch, o, h * 0.1), UP, h * high * 0.4);
    body.push(tube([crotch, mid, end], [h * 0.022, h * 0.017, h * 0.009], 0.02));
    leaves(end, h * mix(0.18, 0.14, i / 2), 30);
    const tip = plus(plus(end, toward(a + (i % 2 ? 80 : -80)), h * 0.17), UP, -h * 0.03);
    stem(
      m, [mid, plus(plus(mid, less(tip, mid), 0.6), UP, h * 0.01), tip], [h * 0.012, h * 0.009, h * 0.005], 3,
      (t, p) => ({ on: 'bark', rgb: shift(tone(BARK), -t * 0.25), sway: sway(p[1]) })
    );
    leaves(tip, h * 0.115, 18);
  }
  return grown({
    name: `lantern_stilt_${seed}`, body: paint(lumpy(blend(0.02, ...body), 0.003, 26, seed), 'bark', BARK, { vary: 0.2 }), res: 0.0062,
    tris: 300,
    mesh: m, reach: 0.12, floor: true, finish: ([x, y, z], n, k, open, e) => {
      wood(h, sway, 0.6)([x, y, z], n, k, open, e);
      // the seeds light the stilts from inside
      const warm = ease(waist, 0, y) * max(0, -(n[0] * x + n[2] * z) / (Math.hypot(x, z) + 1e-6)) * 0.5, l = ramp(c, 0.5);
      k.r = mix(k.r, l[0], warm); k.g = mix(k.g, l[1], warm); k.b = mix(k.b, l[2], warm); k.glow = warm * 0.35;
    },
  });
}

// ---- low plants ------------------------------------------------------------------------------------------
/** A broad dark leaf with light in its veins. */
function veined(m: Mesh, from: V3, way: V3, long: number, wide: number, fall: number, r: Dice, c: Colors, sway: [number, number]): void {
  const n = 5, path = bow(from, way, long, fall, n), shape = [0.22, 0.78, 1, 0.86, 0.5, 0], top = leafy(r() < 0.4 ? INK : PLUM, r, sway),
    under = leafy(ROSE, r, sway);
  const ups: V3[] = [], rows = path.map((p, i) => {
    const w = shape[i] * wide * 0.5, d = unit(less(path[min(n, i + 1)], path[max(0, i - 1)])), side = unit(cross(d, UP)), up = cross(side, d);
    ups.push(up);
    return w ? [plus(plus(p, side, -w), up, w * 0.28), p, plus(plus(p, side, w), up, w * 0.28)] : [p];
  });
  sheet(m, rows, (u, v) => top(0.1 + v * 0.8, u), (u, v) => under(v, u));
  const over = (p: V3, i: number): V3 => plus(p, ups[i], 0.0014),
    light = (t: number): Paint => lit(c, 0.98 - t * 0.35, mix(sway[0], sway[1], t));
  ribbon(m, path.map(over), [0.075, 0.066, 0.055, 0.042, 0.028, 0].map(v => v * wide), t => ups[Math.round(t * n)], light, null, 0);
  for (let i = 1; i < n; i++) for (const s of [0, 2]) {
    const a = path[i], b = plus(a, less(path[i + 1], a), 0.17), next = rows[min(n - 1, i + 1)],
      edge = i + 1 >= n ? along([path[i], path[n]], 0.6) : along([path[i + 1], next[s]], 0.86);
    m.toward(
      ups[i], m.point(over(a, i), ups[i], light(i / n)), m.point(over(b, i), ups[i], light(i / n)), m.point(over(edge, i), ups[i], light(0.9))
    );
  }
}
const veins = (seed: number, n: number, size: number, c: Colors): Model => {
  const r = rand(seed * 7 + 4), m = new Mesh(), off = r() * 360;
  for (let i = 0; i < n; i++) {
    const t = i / n, way = toward(off + i * 137.5 + some(r, -12, 12), mix(24, 68, t)), l = size * mix(1.1, 0.66, t) * some(r, 0.9, 1.1),
      at = plus([0, 0.004, 0], way, l * 0.26);
    stem(m, [[0, -0.005, 0], at], [size * 0.026, size * 0.016], 3, t2 => lit(c, 0.35 + t2 * 0.4, 0.05 * t2));
    veined(m, at, plus(way, UP, 0.12), l * 0.95, l * 0.62, mix(1.15, 0.6, t), r, c, [0.05, 0.5]);
  }
  return grown({ name: `lantern_vein_${seed}`, mesh: m, reach: 0.07, floor: true });
};
/** Reeds with a drop of light at the end of each. */
const reeds = (seed: number, n: number, h: number, c: Colors): Model => {
  const r = rand(seed * 11 + 3), m = new Mesh();
  for (let i = 0; i < n; i++) {
    const a = i * 137.5 + some(r, -20, 20), d = h * 0.2 * sqrt(i / n), way = toward(a, some(r, 68, 88) - (d / h) * 60),
      l = h * some(r, 0.55, 1.1), path = bow(plus([0, -0.004, 0], toward(a), d), way, l, some(r, 0.12, 0.5), 3, 0.05, i),
      size = h * some(r, 0.028, 0.042), end = path[3], tip = unit(less(end, path[2]));
    ribbon(
      m, path, [0.034, 0.026, 0.018, 0.012].map(v => v * h), () => unit(plus(toward(a + 90), UP, 0.2)),
      t => ({ on: 'leather', rgb: ramp(['#1d2a38', '#33566a', '#6a93a0'], t), sway: t * 0.75, glow: t * t * 0.12 })
    );
    bead(m, plus(end, tip, -size * 0.3), tip, size * 2.3, size * 0.8, t => lit(c, 1 - t * 0.25, 0.75), 5, [0.4, 1, 0.8, 0]);
  }
  for (let i = 0; i < 6; i++) {
    const l = h * some(r, 0.3, 0.5);
    leaf(m, {
      from: [0, -0.004, 0], way: toward(i * 60 + some(r, -15, 15), some(r, 25, 60)), up: UP, long: l, wide: l * 0.16, line: [0.6, 1, 0],
      fall: 0.9, look: leafy(INK, r, [0, 0.4]),
    });
  }
  return grown({ name: `lantern_reed_${seed}`, mesh: m, reach: 0.05, floor: true });
};
/** Cups that stand open to the sky, dark outside. Whoever looks down from above looks into the light. */
const cups = (seed: number, list0: [x: number, z: number, size: number][], c: Colors): Model => {
  const r = rand(seed * 5 + 2), m = new Mesh();
  for (const [x, z, s] of list0) {
    const lean = unit(plus(UP, toward(r() * 360), some(r, 0.05, 0.22))), side = unit(cross(lean, [1, 0, 0])), base: V3 = [x, 0, z],
      neck = plus(base, lean, s * 0.62);
    stem(
      m, [plus(base, UP, -0.008), plus(base, lean, s * 0.3), neck], [s * 0.17, s * 0.1, s * 0.13], 5,
      twig(['#2f2838', '#5a4560'], [0, 0.12], 'leather')
    );
    lump(m, plus(neck, lean, s * 0.2), [s * 0.16, s * 0.22, s * 0.16], () => lit(c, 1, 0.12), seed, 0.1);
    for (const [n, turn, long, open] of [[7, 0, 1, 0.42], [6, 26, 0.8, 0.2]] as const) for (let i = 0; i < n; i++) {
      const o = spun(side, lean, turn + (i * 360) / n + some(r, -6, 6)), l = s * long * some(r, 0.9, 1.12);
      leaf(m, {
        from: plus(neck, o, s * 0.1), way: plus(plus(lean, o, open), UP, 0), up: plus([-o[0], -o[1], -o[2]], lean, open), long: l,
        wide: s * 0.52, line: [0.55, 1, 0.82, 0], curl: -0.75, cup: 0.32,
        look: t => lit(c, 0.92 - t * 0.55, 0.12 + t * 0.2), under: leafy(PLUM, r, [0.12, 0.32]),
      });
    }
    foot(m, r, 4, s * 0.25, s * 0.7);
  }
  return grown({ name: `lantern_cup_${seed}`, mesh: m, reach: 0.06, floor: true });
};
/** Low dark ferns, to hide the feet of the light. */
const ferns = (seed: number, n: number, size: number, colors: Colors): Model => {
  const r = rand(seed * 3 + 8), m = new Mesh();
  fern(m, [0, -0.005, 0], n, size, () => {
    const light = some(r, -0.15, 0.15);
    return (t, s) => ({
      on: 'leather', rgb: shift(ramp(colors, s ? 0.25 + t * 0.75 : t * 0.5), light), sway: t * 0.6, glow: s && t > 0.75 ? 0.1 : 0,
    });
  }, r);
  return grown({ name: `lantern_fern_${seed}`, mesh: m, reach: 0.05, floor: true });
};

// ---- what has fallen, and stone --------------------------------------------------------------------------
/** A trunk that has been down for longer than anybody lives. Something in it is still awake: it shines out of every crack. */
function hollowLog(seed: number, long: number, thick: number, c: Colors): Model {
  const r = rand(seed * 47 + 1), m = new Mesh(), { a, b, way, body, hollow, torn, top } = trunkDown(r, long, thick, seed);
  // cracks along it, through to the hollow heart
  const cracks = [[0.3, 62, 0.3], [0.58, -58, 0.26], [0.2, -20, 0.16], [0.62, 15, 0.2]].map(([t, turn, l]) => {
    const d = spun(UP, way, turn), p = plus(plus(a, less(b, a), t), d, thick * 0.9),
      e = plus(p, unit(plus(way, d, some(r, -0.1, 0.1))), long * l);
    return blend(
      0.01, limb(p, plus(p, less(e, p), 0.5), thick * 0.1, thick * 0.24), limb(plus(p, less(e, p), 0.5), e, thick * 0.24, thick * 0.06)
    );
  });
  const heart = limb(plus(a, way, long * 0.1), b, thick * 0.5, thick * 0.6), open = cut(body, blend(0.008, ...cracks), 0.004);
  lump(m, plus(plus(a, less(b, a), 0.86), UP, -thick * 0.1), [thick * 0.42, thick * 0.3, thick * 0.34], () => lit(c, 1), seed, 0.5);
  for (let i = 0; i < 12; i++) {
    const l = thick * some(r, 0.35, 0.7);
    kite(m, {
      from: plus(top(some(r, -0.42, 0.3) * long, some(r, -0.5, 0.5) * thick), UP, -0.002), way: toward(r() * 360, some(r, 20, 65)), up: UP,
      long: l, wide: l * 0.5, look: leafy(i % 3 ? INK : PLUM, r, [0, 0.3]), under: leafy(ROSE, r, [0, 0.3]),
    });
  }
  for (let i = 0; i < 9; i++) { // drops of light on short stalks along its back
    const p = top(mix(-0.4, 0.3, (i + r()) / 9) * long, some(r, -0.4, 0.4) * thick),
      q = plus(plus(p, UP, thick * some(r, 0.3, 0.75)), toward(r() * 360), thick * 0.12), s = thick * some(r, 0.09, 0.15);
    stem(m, [p, q], [0.0013, 0.001], 3, () => ({ on: 'leather', rgb: tone(INK[1]), sway: 0.1 }));
    bead(m, q, UP, s * 2.2, s * 0.8, () => lit(MINT, 0.95, 0.15), 5, [0.4, 1, 0.8, 0]);
  }
  return grown({
    name: `lantern_log_${seed}`, body: paint(open, 'bark', '#6b5e66', { vary: 0.24 }), res: thick * 0.12, tris: 550, mesh: m, reach: 0.09,
    floor: true, crease: 62,
    finish: (p, n, k, o, e) => {
      const deep = min(hollow.d(...p), ...cracks.map(q => q.d(...p)));
      if (deep < thick * 0.05) {
        const l = lit(c, clamp(0.35 + 0.9 * ease(thick * 0.5, -thick * 0.1, heart.d(...p))));
        [k.r, k.g, k.b] = l.rgb;
        k.glow = l.glow!;
        return;
      }
      if (torn.d(...p) > -thick * 0.06) { [k.r, k.g, k.b] = shift(tone('#8d6a62'), e * 0.2); return; }
      wood(thick * 2, () => 0, 1.1)(p, n, k, o, e);
    },
  });
}
const STONE: Colors = ['#4a4856', '#66647a', '#8f8ba0'];
/** Dark stone that split; light has got into the split and stayed. */
type Block = [x: number, y: number, z: number, wide: number, high: number, deep: number, tilt: number, turn: number];
function geode(seed: number, parts: Block[], c: Colors): Model {
  const r = rand(seed * 29 + 3), m = new Mesh();
  const look = (at: V3, n: V3, edge: boolean): Paint => {
    const [x, y, z] = at,
      rgb = shift(
        ramp(STONE, 0.5 + 0.5 * noise(x * 8 + seed, y * 8, z * 8)),
        noise(n[0] * 3, n[1] * 3, n[2] * 3 + seed) * 0.12 + n[1] * 0.12 + (edge ? 0.24 : 0) - ease(0.05, 0, y) * 0.2
      ), wet = clamp(ease(0.35, 0.8, n[1] + noise(x * 17, y * 17, z * 17) * 0.25) * (edge ? 0.35 : 1.1)),
      g = shift(tone(MOSS), noise(x * 20, 3, z * 20) * 0.2);
    return { on: 'rock', rgb: [mix(rgb[0], g[0], wet), mix(rgb[1], g[1], wet), mix(rgb[2], g[2], wet)], also: ['moss', wet] };
  };
  parts.forEach(
    ([x, y, z, wide, high, deep, tilt, turn], i) => stone(
      m,
      moved(
        turned(
          turned(rough({ size: [wide, high, deep], sides: 7, seed: seed * 10 + i, block: true, bite: [0.8, 1] }), [1, 0, 0.3], tilt), UP, turn
        ), [x, y, z]
      ), 0.004, look
    )
  );
  for (let i = 0; i < 12; i++) { // crystals in the cleft, and where they have broken through
    const a = some(r, -40, 40) + (i % 2) * 180, l = some(r, 0.022, 0.058), p = plus([0, 0, 0], toward(a), some(r, 0.01, 0.075)),
      d = unit(plus(UP, toward(a), some(r, 0.1, 0.9)));
    stem(
      m, [plus(p, d, -0.006), plus(p, d, l * 0.75), plus(p, d, l)], [l * 0.17, l * 0.2, 0], 5, t => ({ ...lit(c, 0.5 + t * 0.45), on: 'glassy' })
    );
  }
  const far = max(...parts.map(s => max(abs(s[0]), abs(s[2])) + min(s[3], s[5])));
  for (let i = 0; i < 6; i++) {
    const s = some(r, 0.007, 0.016), p = plus([0, 0, 0], toward(r() * 360), far * some(r, 0.9, 1.3));
    chip(m, p, [s, s * 0.6, s * 0.9], unit([some(r, -0.4, 0.4), 1, some(r, -0.4, 0.4)]), n => look(p, n, false), i + seed * 50);
  }
  foot(m, r, 8, far * 0.85, 0.045);
  return grown({ name: `lantern_stone_${seed}`, mesh: m, reach: 0.08, floor: true });
}

// ---- the ground ------------------------------------------------------------------------------------------
function underLamps({ m, r, on, tilt, moss, hue, trail, sow }: Garden): void {
  // a tile has room for four surfaces only, so light is laid on the same one as leaves
  const spark = (c: Colors, t: number, sway = 0): Paint => ({ ...lit(c, t, sway), on: 'leather' });
  // stars in the moss: the smallest lamps there are. Two rows go with every trail, as if they had been set out for somebody; the rest lie in drifts
  const star = (x: number, z: number, i: number): void => {
    const s = some(r, 0.0011, 0.0023), p = on(x, z, 0.0008), c = i % 7 === 0 ? BLUSH : i % 3 ? MINT : AMBER, high = some(r, 0.3, 2.4) * s;
    const ring = [0, 1, 2, 3].map(
        k => m.point(plus(plus(p, UP, high + s), toward(k * 90 + i * 40), s), toward(k * 90 + i * 40, 20), { ...spark(c, 1), glow: 1 })
      ), top = m.point(plus(p, UP, high + s * 2), UP, { ...spark(c, 1), glow: 1 });
    ring.forEach((a, k) => m.face(a, ring[(k + 1) % 4], top));
  };
  sow(130, 0.006, (x, z) => ease(0.018, 0.004, abs(trail(x, z) - 0.052)), star);
  sow(190, 0.004, (x, z) => (0.2 + 0.8 * moss(x, z)) * ease(0.28, 0.5, noise(x * 4.6 + 2, 8, z * 4.6)), star);
  sow(105, 0.0085, (x, z) => moss(x, z) ** 2, (x, z, i) => {
    const s = some(r, 0.008, 0.0165), up = tilt(x, z), n = i % 3 ? 5 : 6, off = r() * 360, c = i % 4 === 0 ? INK : i % 9 === 0 ? ROSE : PLUM;
    for (let k = 0; k < n; k++) kite(m, {
      from: on(x, z, 0.001), way: plus(toward(off + (k * 360) / n), up, some(r, 0.2, 0.55)), up, long: s * some(r, 0.8, 1.2), wide: s * 0.62,
      look: leafy(c, r, [0, 0]),
    });
  });
  // stiff dark blades; the tips of some hold a little light
  sow(170, 0.0065, (x, z, d) => moss(x, z) * ease(0.12, 0.34, d) * ease(-0.45, 0.25, noise(x * 5, 2, z * 5)), (x, z, i) => {
    const h = mix(0.01, 0.024, ease(0.2, 0.6, Math.hypot(x, z))) * some(r, 0.8, 1.3), off = r() * 360, low = shift(hue(x, z), -0.15),
      bright = i % 5 === 0;
    for (let k = 0; k < 4; k++) {
      const a = off + k * 97, d = toward(a), root = plus(on(x, z, -0.002), d, h * 0.2), side = toward(a + 90), n = unit(plus(UP, d, -0.5));
      const [p, q] = [-0.1, 0.1].map(s => m.point(plus(root, side, h * s), n, { on: 'leather', rgb: low, open: 0.6 }));
      m.thin(
        p, q,
        m.point(plus(plus(root, UP, h), d, h * some(r, 0.2, 0.8)), n, bright ? spark(MINT, 0.75, 0.35) : {
          on: 'leather', rgb: shift(ramp(k % 2 ? INK : PLUM, 0.6), some(r, -0.2, 0.2)), sway: 0.35, open: 0.6,
        })
      );
    }
  });
  sow(22, 0.02, (x, z, d) => moss(x, z) * ease(0.2, 0.46, d), (x, z) => {
    const h = mix(0.018, 0.045, ease(0.25, 0.7, Math.hypot(x, z))) * some(r, 0.75, 1.25);
    for (let k = 0; k < 7; k++) {
      const a = some(r, 0, 360);
      leaf(m, {
        from: plus(on(x, z, -0.002), toward(a), h * 0.2), way: toward(a + some(r, -30, 30), some(r, 40, 80)), up: plus(toward(a + 180), UP, 0.4),
        long: h * some(r, 0.6, 1.2), wide: h * 0.15, line: [0.7, 1, 0], fall: some(r, 0.4, 1.2), look: leafy(k % 3 ? PLUM : INK, r, [0, 0.45]),
      });
    }
  });
  // single drops of light on stalks
  sow(20, 0.018, (x, z, d) => moss(x, z) * ease(0.16, 0.4, d), (x, z, i) => {
    const p = on(x, z), q = plus(plus(p, UP, some(r, 0.014, 0.034)), toward(r() * 360), 0.007), s = some(r, 0.0028, 0.0045),
      c = i % 3 ? AMBER : BLUSH;
    stem(m, [p, q], [0.0011, 0.0008], 3, t => ({ on: 'leather', rgb: ramp(INK, t), sway: 0.45 * t }));
    bead(m, q, UP, s * 2.4, s * 0.8, t => spark(c, 1 - t * 0.2, 0.45), 5, [0.4, 1, 0.8, 0]);
  });
  // round bushes, out towards the rim; one in three has something burning in it
  sow(
    8, 0.045, (x, z, d) => moss(x, z) * ease(0.46, 0.62, d),
    (x, z, i) => bush(m, on(x, z), some(r, 0.018, 0.03), i % 2 ? PLUM : INK, r, i % 3 ? undefined : spark(AMBER, 0.62, 0.05))
  );
  sow(50, 0.004, (_x, _z, d) => ease(0.1, 0.5, d) * 0.6, (x, z) => {
    const s = some(r, 0.011, 0.02), up = unit(plus(tilt(x, z), [some(r, -0.3, 0.3), 0, some(r, -0.3, 0.3)]));
    kite(m, {
      from: on(x, z, 0.0022), way: toward(r() * 360), up, long: s, wide: s * 0.55, fold: 0.5,
      look: leafy(r() < 0.5 ? ROSE : ['#4a3440', '#8a6058', '#b98a70'], r, [0, 0]),
    });
  });
}
const NIGHT: Pick<Land, 'name' | 'moss' | 'dead' | 'soil' | 'stone' | 'wood' | 'grows' | 'cover'> = {
  name: 'lantern', moss: ['#24445c', '#38567c', '#66609a'], dead: '#6d3f6a', soil: ['#29222c', '#43363f', '#62504f'], stone: STONE,
  wood: ['#3f3640', '#6f6068'], grows: underLamps, cover: 1.05,
};
const tiles = ([
  {
    seed: 1, rocks: [[-0.5, 0.3, 0.1, 25, 9, 0.02], [-0.4, 0.44, 0.07, 40, 11, 0.012], [0.44, -0.36, 0.085, -30, -8, 0.014]],
    trails: [[[0, 0], [-0.18, -0.16], [-0.24, -0.42], [-0.44, -0.7]], [[0, 0], [0.24, 0.08], [0.46, 0.02], [0.8, 0.1]]],
    roots: [[-0.66, 0.1, 60, 0.5], [0.4, 0.6, 210, 0.5], [0.66, -0.2, 260, 0.4]],
  },
  {
    seed: 2, rocks: [[0.5, 0.26, 0.11, -50, 12, 0.022], [-0.42, -0.42, 0.09, 15, -7, 0.014], [0.24, -0.3, 0.05, 80, 5, 0.004]],
    trails: [[[0, 0], [0.08, -0.24], [-0.02, -0.5], [0.16, -0.82]], [[0, 0], [-0.2, 0.14], [-0.5, 0.12], [-0.8, 0.22]]],
    roots: [[0.1, 0.72, 170, 0.6], [-0.6, -0.3, 40, 0.45], [0.7, 0, 300, 0.4]],
  },
  {
    seed: 3, rocks: [[-0.12, -0.58, 0.105, 5, 10, 0.02], [0.1, -0.56, 0.075, 20, 9, 0.014], [-0.52, 0.2, 0.07, 70, -10, 0.012]],
    trails: [[[0, 0], [-0.2, -0.12], [-0.4, -0.3], [-0.64, -0.46]], [[0, 0], [0.1, 0.26], [0.02, 0.5], [0.1, 0.86]]],
    roots: [[0.62, -0.3, 330, 0.5], [-0.46, 0.5, 80, 0.6]],
  },
] as Pick<Land, 'seed' | 'rocks' | 'trails' | 'roots'>[]).map(o => landOf({ ...NIGHT, ...o }));

export const models: Model[] = [
  ...tiles,
  stilts(1, 0.6, 6, AMBER), stilts(2, 0.5, 6, BLUSH), stilts(3, 0.68, 7, AMBER),
  huskTree(1, 0.56, [[20, 0.96, 0.24, 0.12, 0.2], [150, 0.78, 0.28, 0.14, 0.23], [265, 0.6, 0.27, 0.16, 0.19]], AMBER),
  huskTree(2, 0.46, [[70, 0.95, 0.26, 0.13, 0.25], [230, 0.7, 0.3, 0.17, 0.22]], BLUSH),
  huskTree(3, 0.64, [[10, 0.98, 0.2, 0.1, 0.17], [120, 0.82, 0.24, 0.12, 0.2], [240, 0.64, 0.26, 0.14, 0.18]], AMBER),
  spire(1, 0.56, 2.3, 36, AMBER), spire(2, 0.42, 1.9, 30, BLUSH),
  veins(1, 6, 0.13, MINT), veins(2, 5, 0.1, AMBER),
  reeds(1, 18, 0.16, MINT), reeds(2, 14, 0.12, AMBER),
  cups(1, [[0, 0, 0.085], [0.075, 0.04, 0.06]], AMBER), cups(2, [[0, 0, 0.07], [-0.06, 0.03, 0.055], [0.02, -0.065, 0.045]], BLUSH),
  ferns(1, 5, 0.12, ['#1b1e33', '#3a4668', '#8a93b8']), ferns(2, 6, 0.09, ['#231a30', '#57406a', '#b08aa8']),
  hollowLog(1, 0.42, 0.055, AMBER), hollowLog(2, 0.3, 0.04, MINT),
  geode(
    1,
    [
      [-0.045, 0.035, 0, 0.045, 0.08, 0.07, 9, 10], [0.05, 0.03, 0.01, 0.045, 0.06, 0.065, -12, -8],
      [0.01, 0.015, -0.07, 0.05, 0.05, 0.035, 14, 30],
    ], MINT
  ),
  geode(2, [[-0.04, 0.025, 0.01, 0.04, 0.05, 0.05, 14, -20], [0.045, 0.03, 0, 0.036, 0.07, 0.05, -8, 20]], AMBER),
];
