// What grows on the verdant planet, and the stones it grows between. Nothing here is a plant from Earth.
//
// They are one family. Leaves are blue-green on top and copper underneath; whatever is young is red. Nobody here competes for light with
// a thick stem: leaves lie in flat clouds, wind round a mast like a stair, hang from bladders full of gas, or stand in the wind like a sail.
import type { Model } from '../mesher.ts';
import {
  along, bow, broken, chip, clamp, cloud, cross, ease, fern, grown, HERE, kite, leaf, leafy, less, list, lowLeaves, lump, Mesh, mix, moved, plus,
  ramp, ribbon, rootsOf, rough, sheet, shift, some, spun, stem, stone, strand, tone, toward, trunkDown, turned, twig, unit, UP, woody,
  type Colors, type Dice, type Look, type Paint, type Plane,
} from '../nature.ts';
import { blend, lumpy, noise, paint, rand, tube, type Shape, type V3 } from '../sdf.ts';

const { abs, cos, floor, max, min, PI, sin, sqrt } = Math;

// ---- colours: from the root of a leaf to its tip ---------------------------------------------------------
const TEAL: Colors = ['#0f3437', '#1f625c', '#5f9f8b'];
const DEEP: Colors = ['#0d2b34', '#1c4f5a', '#3f8182'], DUSK: Colors = ['#0c2a2c', '#184a48', '#3a7565'];
const JADE: Colors = ['#1a463d', '#467f5d', '#a9bb7c'];
const COPPER: Colors = ['#3c2529', '#7a4438', '#b8704c'];
const YOUNG: Colors = ['#6d2a28', '#d2593a', '#f2b06c'];
const WINE: Colors = ['#3b1f2e', '#85313c', '#d9695a'];
const STRAW: Colors = ['#2a4a42', '#7f8f58', '#e2c88c'];
const BARK = '#a99c8d', DARKBARK = '#5b4a49', STONE: Colors = ['#66666c', '#85848a', '#a5a09c'], MOSS = '#5a7f59';

/** Bark with green moss on it, and copper-backed leaves on the ground: what every tree here has. */
const wood = (h: number, sway: (y: number) => number, green = 0.8): NonNullable<Model['finish']> => woody(h, MOSS, sway, green);
const foot = (
  m: Mesh, r: Dice, n: number, from: number, size: number, colors: Colors = TEAL
): void => lowLeaves(m, r, n, from, size, colors, COPPER);

// ---- trees -----------------------------------------------------------------------------------------------
/** The leaves of a crown: teal seen from above, copper seen from below, and here and there a young red one. */
const crown = (r: Dice, top: Colors, sway: number, young = 0.08) => (out: V3): Look => {
  const below = out[1] < -0.12, hue = below ? COPPER : r() < young ? YOUNG : top;
  return leafy(hue, r, [sway, min(1, sway + 0.4)]);
};
/** A pale trunk that opens like a hand. Its leaves lie in flat clouds, one above the other, with light between them. */
function tier(seed: number, h: number, arms: number, top: Colors = TEAL): Model {
  const r = rand(seed * 31 + 7), m = new Mesh(), lean = some(r, -0.12, 0.12) * h, sway = (y: number): number => 0.42 * ease(h * 0.2, h * 1.1, y);
  const fork: V3 = [lean, h * some(r, 0.24, 0.31), lean * 0.5],
    body: Shape[] = [
      tube([[0, -0.04, 0], [-lean * 0.4, h * 0.12, 0], fork], [h * 0.06, h * 0.041, h * 0.04], 0.03), ...rootsOf(r, 5, h * 0.048, h * 0.24),
    ];
  const off = r() * 360,
    leaves = (at: V3, wide: number, n: number): void => cloud(
      m, { at, size: [wide, wide * 0.44, wide], n, long: h * 0.094, wide: 0.62, look: crown(r, top, sway(at[1])) }, r
    );
  const tassel = (at: V3, i: number): void => strand(
    m, bow(at, [some(r, -0.2, 0.2), -1, some(r, -0.2, 0.2)], h * some(r, 0.13, 0.24), 0.2, 6, 0.1, seed * 9 + i), h * 0.02, toward(i * 70),
    t => ({ on: 'leather', rgb: ramp(WINE, 0.1 + t * 0.9), sway: min(1, sway(at[1]) + t * 0.4) }), i
  );
  for (let i = 0; i < arms; i++) {
    const a = off + (i * 360) / arms + some(r, -16, 16), out = toward(a), high = (i * 0.618 + 0.2) % 1;
    const elbow = plus(plus(fork, out, h * mix(0.15, 0.07, high)), UP, h * mix(0.13, 0.3, high)),
      end = plus(plus(fork, out, h * mix(0.3, 0.1, high)), UP, h * mix(0.26, 0.6, high));
    body.push(tube([fork, elbow, end], [h * 0.03, h * 0.022, h * 0.012], 0.02));
    leaves(end, h * mix(0.17, 0.145, high), 28);
    tassel(plus(end, out, h * some(r, 0.05, 0.12)), i);
    // smaller clouds on both sides of it, each on a branch of its own
    for (const s of [1, -1]) {
      const tip = plus(plus(end, toward(a + s * some(r, 62, 100)), h * some(r, 0.13, 0.19)), UP, h * some(r, -0.09, 0.07)),
        from = plus(elbow, less(end, elbow), some(r, 0.3, 0.7));
      stem(
        m, [from, plus(plus(from, less(tip, from), 0.6), UP, -h * 0.015), tip], [h * 0.013, h * 0.01, h * 0.006], 3,
        t => ({ on: 'bark', rgb: shift(tone(BARK), -t * 0.25), sway: mix(sway(from[1]), sway(tip[1]), t) })
      );
      leaves(tip, h * some(r, 0.095, 0.125), 17);
    }
  }
  foot(m, r, 5, h * 0.1, h * 0.12);
  return grown({
    name: `meadow_tier_${seed}`, body: paint(lumpy(blend(0.025, ...body), 0.004, 24, seed), 'bark', BARK, { vary: 0.2 }), res: 0.0065, tris: 210,
    mesh: m, reach: 0.12, floor: true, finish: wood(h, sway),
  });
}

/** A mast with one long skirt of leaves that winds round it from top to bottom, like a stair. */
function mast(seed: number, h: number, turns: number, n: number): Model {
  const r = rand(seed * 17 + 3), m = new Mesh(),
    path = bow([0, -0.03, 0], [some(r, -0.07, 0.07), 1, some(r, -0.07, 0.07)], h * 1.02, 0, 6, 0.1, seed), dir = seed % 2 ? 1 : -1,
    off = r() * 360;
  stem(
    m, path, [0.046, 0.032, 0.026, 0.021, 0.016, 0.01, 0.002].map(v => v * h), 6,
    t => ({ on: 'bark', rgb: shift(tone(DARKBARK), t * 0.3 - 0.15), sway: 0.4 * t }), { ribs: 0.12, twist: 200 * dir }
  );
  for (let i = 0; i < 5; i++) {
    const a = i * 72 + some(r, -15, 15);
    stem(
      m, [[0, h * 0.1, 0], plus([0, 0.012, 0], toward(a), h * 0.06), plus([0, -0.02, 0], toward(a + 14), h * some(r, 0.11, 0.16))],
      [h * 0.018, h * 0.017, h * 0.005], 4, twig([DARKBARK, '#6b5a52'], [0, 0])
    );
  }
  // where a point of the skirt is: t along the winding, q from the mast (0) to the longest leaf tips (1)
  const spot = (t: number, q: number, up: number): V3 => {
    const reach = h * mix(0.3, 0.045, clamp(t) ** 0.72) * q, y = mix(0.24, 0.985, clamp(t)), droop = mix(1.5, 0.35, t);
    return plus(
      plus(along(path, y), toward(off + dir * t * turns * 360), h * 0.018 + reach), UP,
      reach * mix(0.55, 1.1, t) - (droop * reach * reach) / (h * 0.3) + up
    );
  };
  for (let i = 0; i < n; i++) {
    const t = i / n, step = 1 / n, w = 0.4 * mix(0.24, 0.985, t), young = t > 0.9 ? YOUNG : i % 9 === 4 ? JADE : DEEP,
      long = some(r, 0.86, 1.14), ridge = h * mix(0.022, 0.006, t), sides = dir > 0 ? [0, 1] : [1, 0];
    const p: V3[] = [
      spot(t + step * sides[0], 0, 0), spot(t + step * sides[0], 0.6 * long, 0), spot(t + step * 0.5, long, 0),
      spot(t + step * sides[1], 0.6 * long, 0), spot(t + step * sides[1], 0, 0), spot(t + step * 0.5, 0.58 * long, ridge),
    ];
    const q = [0, 0.55, 1, 0.55, 0, 0.6], faces = [[0, 1, 5], [1, 2, 5], [5, 2, 3], [5, 3, 4], [0, 5, 4]];
    for (const s of [1, -1]) {
      const paint = leafy(s > 0 ? young : t > 0.9 ? WINE : COPPER, r, [w, w + 0.36]), n0 = p.map((): V3 => [0, 0, 0]);
      for (const f of faces) { const c = cross(less(p[f[1]], p[f[0]]), less(p[f[2]], p[f[0]])); for (const k of f) n0[k] = plus(n0[k], c, s); }
      const ids = p.map((v, k) => m.point(v, unit(plus(unit(n0[k]), toward(off + dir * t * turns * 360), 0.35)), paint(q[k], 0)));
      for (const f of faces) m.face(...(s > 0 ? f : [...f].reverse()).map(k => ids[k]));
    }
  }
  foot(m, r, 5, h * 0.09, h * 0.1);
  return grown({ name: `meadow_mast_${seed}`, mesh: m, reach: 0.12, floor: true });
}

// ---- things nobody has seen before -----------------------------------------------------------------------
/** Kelp that stands in the air: a thin stalk, a tall bladder full of light gas that holds it up, and ribbons that stream down from its neck. */
function kelp(seed: number, h: number, stalks: [x: number, z: number, high: number, ribbons: number][]): Model {
  const r = rand(seed * 13 + 4), m = new Mesh(), wind = toward(r() * 360), front: Colors = ['#1b3436', '#33584e', '#7d7a50', '#c8664a'],
    back: Colors = ['#33262a', '#6a3a3a', '#a9553f', '#dd8a5c'];
  for (const [x, z, high, ribbons] of stalks) {
    const top = h * high * 0.72, lean = r() * 360, size = h * 0.062 * sqrt(high) * some(r, 0.92, 1.12),
      sway = (y: number): number => 0.8 * ease(0, h, y) + 0.04;
    const path = list(6, (i): V3 => {
        const t = i / 5;
        return plus(plus([x, t * top - 0.01, z], toward(lean), sin(t * 3.4) * top * 0.07), toward(lean + 90), sin(t * 2.6 + 1) * top * 0.05);
      }), end = path[5], up = unit(plus(UP, less(end, path[4]), 6)), w = sway(end[1]);
    stem(
      m, path, [0.017, 0.009, 0.0065, 0.0055, 0.006, 0.009].map(v => v * h), 4,
      (_t, p) => ({ on: 'leather', rgb: ramp(['#2e2a2a', '#4d4236', '#7d6a48'], p[1] / top), sway: sway(p[1]) })
    );
    // the bladder: slender, ribbed, a little see-through towards its tip
    stem(m, [0, 0.55, 1.5, 2.9, 4.1, 4.9].map(v => plus(end, up, size * v)), [0.13, 0.5, 0.94, 0.86, 0.4, 0].map(v => v * size), 8, (t, _p, k) => ({
      on: 'glassy', rgb: shift(ramp(['#54402f', '#8a6a3e', '#a9a05c', '#cfd08e'], t), floor(k * 8 + 0.5) % 2 ? -0.28 : 0.06), sway: w,
      also: ['leather', 0.6],
    }), { ribs: 0.12 });
    for (let i = 0; i < ribbons; i++) {
      const out = toward((i * 360) / ribbons + some(r, -20, 20)), l = top * some(r, 0.7, 1.12), light = some(r, -0.18, 0.16), ripple = r() * 6,
        steps = 7, rise = some(r, 0.35, 0.95);
      let p = plus(plus(end, up, size * 0.5), out, size * 0.35);
      const line = [p];
      for (let k = 1; k <= steps; k++) { // out and up, over in an arc, and then down in slow waves
        const t = (k - 0.5) / steps, over = ease(0, 0.42, t), wave = 0.26 * sin(ripple + k * 1.3) * over,
          d: V3 = [out[0] * (1 - over * 0.93 + wave), mix(rise, -1.15, over), out[2] * (1 - over * 0.93 + wave)];
        p = plus(p, unit(plus(d, wind, 0.16 * over)), (l / steps) * mix(0.55, 1.15, t));
        line.push(p);
      }
      const paint = (c: Colors): Look => t => ({ on: 'leather', rgb: shift(ramp(c, t), light), sway: min(1, w + t * 0.3) });
      ribbon(
        m, line, [0.3, 0.7, 0.95, 1, 0.95, 0.8, 0.5, 0].map(v => v * h * 0.032), t => unit(plus(UP, out, 0.2 + t * 3)), paint(front),
        paint(back), 0.45
      );
    }
    // it holds on to the ground with one broad foot
    lump(m, [x, h * 0.004, z], [h * 0.034, h * 0.022, h * 0.034], () => ({ on: 'leather', rgb: tone('#3a332f') }), seed + ribbons, 0.5);
  }
  foot(m, r, 5, h * 0.09, h * 0.1);
  return grown({ name: `meadow_kelp_${seed}`, mesh: m, reach: 0.08, floor: true });
}

/** A sail: one skin on six ribs, hollow like a hand, turned to the sun. Its rim swells between the ribs. */
function sail(m: Mesh, at: V3, face: number, size: number, r: Dice): void {
  const wide = toward(face + 90), back = toward(face), ribs = 6, cols = ribs * 2 - 1, turn = some(r, -14, 14), one = some(r, -0.45, 0.45),
    foot2 = plus(at, UP, size * 0.1);
  const ragged = list(cols, () => some(r, -0.05, 0.035)), rows = [0, 0.24, 0.5, 0.76, 1].map((v, k) => (k === 0 ? [foot2] : list(cols, (i): V3 => {
    const s = (i / (cols - 1)) * 2 - 1, a = ((s * 61 + turn) * PI) / 180, rib = i % 2 === 0,
      reach = size * (0.68 + 0.3 * cos(s * 1.35 - one)) * ((rib ? 1 - 0.1 * v * v : 1) + ragged[i] * v * v) * v;
    const deep = size * (0.42 * v * v * (0.4 + 0.6 * s * s) + (rib ? -0.028 : 0.03) * sin(v * PI * 0.75) - 0.1 * v);
    return plus(plus(plus(foot2, wide, sin(a) * reach), UP, cos(a) * reach), back, deep);
  })));
  const hue = some(r, -0.08, 0.08), spots = r() * 9, skinned = (dark: number): Look => (u, v) => {
    const rib = abs((u * (ribs - 1)) % 1 - 0.5) > 0.4, t = rib ? v * 0.55 : 0.22 + v * 0.78,
      spot = !rib && v > 0.3 && v < 0.9 ? 0.22 * noise(u * 9 + spots, v * 5, 2) : 0;
    return {
      on: 'leather',
      rgb: shift(ramp(['#4a1f2c', '#b03c3e', '#ea7f55', '#fbd9a8'], t), hue - dark - (rib ? 0.2 : 0) + spot + (v > 0.95 ? 0.1 : 0)),
      sway: 0.1 + 0.8 * v * v,
    };
  };
  sheet(m, rows, skinned(0), skinned(0.22));
  stem(
    m, [plus(at, UP, -0.01), plus(at, UP, size * 0.05), foot2], [size * 0.05, size * 0.035, size * 0.022], 5,
    twig(['#4c3a38', '#5b2a32'], [0, 0.1])
  );
}
const sails = (seed: number, sizes: [x: number, z: number, face: number, size: number][]): Model => {
  const r = rand(seed * 11 + 2), m = new Mesh();
  for (const [x, z, face, size] of sizes) {
    sail(m, [x, 0, z], face, size, r);
    for (let i = 0; i < 5; i++) {
      const l = size * some(r, 0.25, 0.4);
      kite(m, {
        from: [x, 0, z], way: toward(face + i * 72 + 30, some(r, 12, 34)), up: UP, long: l, wide: l * 0.5, look: leafy(TEAL, r, [0, 0.3]),
        under: leafy(COPPER, r, [0, 0.3]),
      });
    }
  }
  return grown({ name: `meadow_sail_${seed}`, mesh: m, reach: 0.09, floor: true });
};

/** A stem that arches over and takes root again, with a comb of leaves on its back. */
function hoop(m: Mesh, from: V3, to: V3, high: number, r: Dice): void {
  const n = 8, span = less(to, from), side = unit(cross(span, UP)), lean = some(r, -0.35, 0.35) * high;
  const path = list(n + 1, (i): V3 => {
    const a = (i / n) * PI, u = 0.5 - 0.5 * cos(a), v = sin(a) ** 0.8;
    return plus(plus(plus(from, span, u), UP, v * high - 0.012), side, v * lean);
  });
  stem(
    m, path, path.map((_, i) => mix(0.0075, 0.0045, i / n)), 3,
    t => ({ on: 'bark', rgb: ramp(['#4c2f35', '#8a4a45', '#4c2f35'], t), sway: 0.5 * sin(t * PI) })
  );
  for (let i = 1; i < n * 2; i++) {
    const t = i / (n * 2), p = along(path, t), w = 0.5 * sin(t * PI);
    if (t < 0.1 || t > 0.93) continue;
    const out = unit(plus(plus(less(p, plus(from, span, 0.5)), UP, high * 0.1), side, (i % 2 ? 1 : -1) * high * 0.45)),
      l = high * mix(0.2, 0.46, sin(t * PI)) * some(r, 0.85, 1.2);
    kite(m, {
      from: p, way: plus(out, span, 0.8), up: plus(side, UP, 0.6), long: l, wide: l * 0.42, look: leafy(i % 4 ? JADE : YOUNG, r, [w, w + 0.3]),
      under: leafy(COPPER, r, [w, w + 0.3]),
    });
  }
}
const hoops = (seed: number, n: number, wide: number): Model => {
  const r = rand(seed * 5 + 9), m = new Mesh();
  for (let i = 0; i < n; i++) {
    const c = plus(HERE, toward(r() * 360), wide * some(r, 0, 0.6)), half = plus(HERE, toward(r() * 360), wide * some(r, 0.3, 0.55));
    hoop(m, plus(c, half, -1), plus(c, half), wide * some(r, 0.45, 0.95), r);
  }
  foot(m, r, 6, wide * 0.5, wide * 0.4);
  return grown({ name: `meadow_hoop_${seed}`, mesh: m, reach: 0.07, floor: true });
};

/** Leaves as wide as a table, with pale ribs, in a loose rosette. Rain runs down them to the root. */
const broad = (seed: number, n: number, size: number, colors: Colors): Model => {
  const r = rand(seed * 7 + 1), m = new Mesh(), off = r() * 360;
  for (let i = 0; i < n; i++) {
    const t = i / n, out = toward(off + i * 137.5 + some(r, -12, 12), mix(16, 66, t)), l = size * mix(1.1, 0.62, t) * some(r, 0.88, 1.12),
      top = leafy(i > n - 3 ? YOUNG : i % 4 === 2 ? JADE : colors, r, [0.05, 0.5]), under = leafy(COPPER, r, [0.05, 0.5]);
    // the stalk, then the blade
    const at = plus([0, 0.004, 0], out, l * 0.3);
    stem(m, [[0, -0.005, 0], at], [size * 0.03, size * 0.017], 3, twig(['#6a4440', '#b07a5a'], [0, 0.05]));
    leaf(m, {
      from: at, way: plus(out, UP, 0.1), up: UP, long: l * 0.9, wide: l * 0.72, line: [0.3, 0.92, 1, 0.66, 0], fall: mix(0.95, 0.5, t),
      cup: 0.16, rib: true,
      look: (v, s) => {
        const p = top(0.15 + v * 0.85, s);
        return { ...p, on: 'cloth', rgb: s ? p.rgb : ramp(['#7a4a40', '#4f7a66', '#6f9a7c'], v) };
      }, under,
    });
  }
  return grown({ name: `meadow_broad_${seed}`, mesh: m, reach: 0.08, floor: true });
};

// ---- undergrowth -----------------------------------------------------------------------------------------
/** The paint of a frond: darker along its rib. */
const frond = (colors: Colors, r: Dice) => (): Look => {
  const light = some(r, -0.15, 0.15);
  return (t, s) => ({ on: 'leather', rgb: shift(ramp(colors, s ? 0.3 + t * 0.7 : t * 0.5), light), sway: t * 0.6 });
};
const ferns = (seed: number, plants: [x: number, z: number, n: number, size: number][], colors: Colors): Model => {
  const r = rand(seed * 3 + 1), m = new Mesh();
  for (const [x, z, n, size] of plants) fern(m, [x, -0.005, z], n, size, frond(colors, r), r);
  return grown({ name: `meadow_fern_${seed}`, mesh: m, reach: 0.05, floor: true });
};
/** Blades of grass from one root. */
function blades(m: Mesh, at: V3, n: number, h: number, wide: number, colors: Colors, r: Dice, spread = 0.02): void {
  for (let i = 0; i < n; i++) {
    const a = r() * 360, from = plus(at, toward(a), spread * sqrt(r())), way = toward(a + some(r, -40, 40), some(r, 50, 84));
    leaf(m, {
      from, way, up: plus(toward(a + 180), UP, 0.4), long: h * some(r, 0.55, 1.15), wide, line: [0.75, 1, 0], fall: some(r, 0.35, 1.2),
      look: leafy(colors, r, [0, 0.55], 'cloth'),
    });
  }
}
/** Grass, and a few plumes above it. */
const grass = (seed: number, tufts: [x: number, z: number, n: number, h: number][], colors: Colors, plumes: number): Model => {
  const r = rand(seed * 19 + 4), m = new Mesh(), h = tufts[0][3];
  for (const [x, z, n, high] of tufts) blades(m, [x, -0.006, z], n, high, high * 0.085, colors, r, high * 0.42);
  for (let i = 0; i < plumes; i++) { // an ear that nods, full of small seeds
    const a = r() * 360, path = bow(HERE, toward(a, some(r, 70, 86)), h * some(r, 1.2, 1.6), 0.3, 4, 0.05, i), light = some(r, -0.1, 0.1),
      way = less(path[4], path[3]);
    stem(m, path, [0.0018, 0.0015, 0.0011], 3, t => ({ on: 'cloth', rgb: ramp(colors, 0.35 + t * 0.5), sway: t * 0.7 }));
    for (const face of [a + 90, a + 200]) strand(
      m, bow(path[3], way, h * 0.62, 1.1, 7, 0.02, i), 0.0068, toward(face),
      t => ({ on: 'cloth', rgb: shift(ramp(['#8a4a38', '#d08a58', '#f0c890'], t), light), sway: 0.6 + t * 0.15 }), i * 3 + face
    );
  }
  return grown({ name: `meadow_grass_${seed}`, mesh: m, reach: 0.04, floor: true });
};
/** Flowers with three petals bent back and one long yellow spike. */
const bloom = (seed: number, n: number, h: number, petals: Colors): Model => {
  const r = rand(seed * 23 + 6), m = new Mesh();
  for (let i = 0; i < 7; i++) leaf(m, {
    from: [0, -0.004, 0], way: toward(i * 51 + some(r, -15, 15), some(r, 14, 40)), up: UP, long: h * some(r, 0.45, 0.7), wide: h * 0.17,
    line: [0.3, 1, 0], fall: 0.7, cup: 0.4, look: leafy(TEAL, r, [0, 0.4]),
  });
  for (let i = 0; i < n; i++) {
    const a = i * 137.5 + some(r, -20, 20), path = bow(HERE, toward(a, some(r, 58, 82)), h * some(r, 0.75, 1.15), 0.2, 2), top = path[2],
      face = unit(plus(toward(a, 48), [0, 0, 0.5])), side = unit(cross(face, UP));
    stem(m, path, [0.0032, 0.0026, 0.002], 3, t => ({ on: 'cloth', rgb: ramp(TEAL, 0.3 + t * 0.5), sway: t * 0.7 }));
    for (let k = 0; k < 3; k++) {
      const out = spun(side, face, k * 120 + i * 40);
      leaf(m, {
        from: top, way: plus(out, face, 0.7), up: plus(face, out, -0.7), long: h * 0.26, wide: h * 0.2, line: [0.2, 1, 0], curl: -1.1, cup: 0.3,
        look: leafy(petals, r, [0.7, 0.8], 'cloth'),
      });
    }
    stem(
      m, [top, plus(top, face, h * 0.2)], [0.0042, 0.0012], 3,
      t => ({ on: 'cloth', rgb: ramp(['#c9822e', '#f7d56a'], t), sway: 0.75, glow: t * 0.12 })
    );
  }
  return grown({ name: `meadow_bloom_${seed}`, mesh: m, reach: 0.04, floor: true });
};

// ---- what has fallen -------------------------------------------------------------------------------------
/** A trunk that came down long ago, and everything small lives on it. */
function fallen(seed: number, long: number, thick: number): Model {
  const r = rand(seed * 41 + 9), m = new Mesh(), { a, b, way, body, hollow, torn, top } = trunkDown(r, long, thick, seed);
  for (let i = 0; i < 9; i++) { // little plates of something that lives on dead wood
    const t = some(r, 0.12, 0.8), p = plus(a, less(b, a), t), d = spun([0, 1, 0], way, (i % 2 ? 1 : -1) * some(r, 45, 95)),
      at = plus(p, d, thick * mix(0.97, 0.78, t)), l = thick * some(r, 0.4, 0.75);
    leaf(m, {
      from: plus(at, d, -l * 0.35), way: plus(d, UP, 0.12), up: UP, long: l * 1.2, wide: l * 1.5, line: [0.7, 1, 0.8, 0.3], cup: -0.12,
      fall: 0.25, look: v => ({ on: 'leather', rgb: ramp(['#33272a', '#4f3734', '#6f4a3c', '#c9a27a'], v) }),
      under: v => ({ on: 'leather', rgb: ramp(['#7a5a48', '#c9a07c'], v) }),
    });
  }
  fern(m, plus(top(some(r, -0.3, 0.3) * long, 0), UP, -0.003), 4, thick * 1.3, frond(['#17433e', '#3f8068', '#a9b872'], r), r);
  for (let i = 0; i < 14; i++) { // seedlings in the moss on its back
    const l = thick * some(r, 0.3, 0.6);
    kite(m, {
      from: plus(top(some(r, -0.4, 0.3) * long, some(r, -0.5, 0.5) * thick), UP, -0.002), way: toward(r() * 360, some(r, 25, 70)), up: UP,
      long: l, wide: l * 0.5, look: leafy(i % 5 ? JADE : YOUNG, r, [0, 0.3]), under: leafy(COPPER, r, [0, 0.3]),
    });
  }
  for (let i = 0; i < 12; i++) {
    const s = i % 2 ? 1 : -1, l = thick * some(r, 0.5, 0.95);
    kite(m, {
      from: [some(r, -0.45, 0.45) * long, -0.004, s * thick * some(r, 0.85, 1.1)], way: plus([some(r, -0.6, 0.6), 0, s], UP, some(r, 0.3, 1.1)),
      up: UP, long: l, wide: l * 0.42, look: leafy(i % 3 ? TEAL : JADE, r, [0, 0.3]), under: leafy(COPPER, r, [0, 0.3]),
    });
  }
  const inside = tone('#3a2b28');
  return grown({
    name: `meadow_log_${seed}`, body: paint(body, 'bark', '#8d8076', { vary: 0.24 }), res: thick * 0.13, tris: 420, mesh: m, reach: 0.09,
    floor: true, crease: 62,
    finish: (p, n, k, open, e) => {
      if (hollow.d(...p) < thick * 0.05) { [k.r, k.g, k.b] = shift(inside, n[1] * 0.2); return; }
      if (torn.d(...p) > -thick * 0.06) { [k.r, k.g, k.b] = shift(tone('#c79f74'), e * 0.2); return; }
      wood(thick * 2, () => 0, 1.15)(p, n, k, open, e);
    },
  });
}
/** What is left of a tree when the bowls are gone. */
function snag(seed: number, h: number): Model {
  const r = rand(seed * 53 + 2), m = new Mesh(), fork: V3 = [h * 0.03, h * 0.42, 0],
    body: Shape[] = [
      tube([[0, -0.04, 0], [-h * 0.02, h * 0.2, 0], fork], [h * 0.07, h * 0.05, h * 0.042], 0.03), ...rootsOf(r, 5, h * 0.055, h * 0.26),
    ];
  list(4, i => {
    const a = i * 95 + some(r, -20, 20), l = h * some(r, 0.22, 0.5), end = plus(plus(fork, toward(a), l * 0.42), UP, l);
    body.push(tube([fork, plus(plus(fork, toward(a), l * 0.3), UP, l * 0.35), end], [h * 0.034, h * 0.024, h * 0.012], 0.02));
    if (i % 2) stem(
      m,
      [plus(end, UP, -0.01), plus(plus(end, toward(a + 40), h * 0.05), UP, h * 0.05), plus(plus(end, toward(a + 20), h * 0.12), UP, h * 0.06)],
      [h * 0.011, h * 0.007, 0], 3, twig(['#b3a999', '#c9c0b2'], [0.1, 0.25])
    );
    for (let k = 0; k < 2; k++) strand(
      m, bow(end, [some(r, -0.3, 0.3), -1, some(r, -0.3, 0.3)], h * some(r, 0.14, 0.3), 0.3, 6, 0.1, i * 7 + k), h * 0.022, toward(a),
      t => ({ on: 'leather', rgb: ramp(['#4a4a3c', '#8a8a5c'], t), sway: 0.15 + t * 0.55 }), i + k * 5
    );
  });
  foot(m, r, 8, h * 0.12, h * 0.13);
  return grown({
    name: `meadow_snag_${seed}`, body: paint(lumpy(blend(0.022, ...body), 0.005, 24, seed), 'bark', '#b5ab9c', { vary: 0.2 }), res: 0.0065,
    tris: 330, mesh: m, reach: 0.12, floor: true, finish: wood(h, y => 0.2 * ease(h * 0.3, h, y), 0.9),
  });
}

// ---- stone -----------------------------------------------------------------------------------------------
/** Stone, darker below, with pale worn edges. `green` is how much moss lies on what faces up. */
const stony = (seed: number, green = 0) => (at: V3, n: V3, edge: boolean): Paint => {
  const [x, y, z] = at, k = 0.5 + 0.5 * noise(x * 8 + seed, y * 8, z * 8), face = noise(n[0] * 3 + seed, n[1] * 3, n[2] * 3) * 0.12;
  const rgb = shift(ramp(STONE, k), face + n[1] * 0.12 + (edge ? 0.24 : 0) - ease(0.05, 0, y) * 0.2);
  const wet = clamp(green * ease(0.35, 0.8, n[1] + noise(x * 17, y * 17, z * 17) * 0.25) * (edge ? 0.35 : 1.2));
  if (wet < 0.02) return { on: 'rock', rgb };
  const m = shift(tone(MOSS), noise(x * 20, 3, z * 20) * 0.2);
  return { on: 'rock', rgb: [mix(rgb[0], m[0], wet), mix(rgb[1], m[1], wet), mix(rgb[2], m[2], wet)], also: ['moss', wet] };
};
const boulderOf = (seed: number, size: V3, at: V3 = HERE, sides = 10, block = false): Plane[] => moved(rough({ size, sides, seed, block }), at);
/** A boulder that frost has split, with what came off it. Also the rock that drifts between planets, so it is whole all round. */
const plainRock = (seed: number): Model => {
  const m = new Mesh(), look = stony(seed),
    [a, b] = broken(boulderOf(seed, [0.1, 0.08, 0.088], [0, 0.045, 0], 11), [1, 0.35 * (seed - 2), 0.4], 0.028, 0.006);
  for (
    const p of [
      a, turned(b, [0, 0, 1], -5), boulderOf(seed + 9, [0.034, 0.03, 0.036], [0.075, 0.012, 0.06], 8),
      boulderOf(seed + 17, [0.026, 0.02, 0.022], [-0.085, 0.006, 0.05], 7),
    ]
  ) stone(m, p, 0.0042, look);
  return grown({ name: `rock_${seed}`, mesh: m, reach: 0.09, floor: true });
};
/** Layers of rock that were tilted and broke: moss on top, ferns in the cracks, splinters at the foot. */
function crag(seed: number, slabs: [x: number, y: number, z: number, wide: number, high: number, deep: number, tilt: number, turn: number][]): Model {
  const r = rand(seed * 29 + 3), m = new Mesh(), look = stony(seed + 20, 1);
  slabs.forEach(
    ([x, y, z, wide, high, deep, tilt, turn], i) => stone(
      m,
      moved(
        turned(
          turned(rough({ size: [wide, high, deep], sides: 7, seed: seed * 10 + i, block: true, bite: [0.8, 1] }), [1, 0, 0.3], tilt), UP, turn
        ), [x, y, z]
      ), 0.004, look
    )
  );
  const far = max(...slabs.map(s => max(s[3], s[5]))), stony2 = stony(seed + 40, 0.4);
  for (let i = 0; i < 8; i++) {
    const a = r() * 360, s = some(r, 0.007, 0.018), p = plus([0, 0, 0], toward(a), far * some(r, 0.95, 1.4));
    chip(m, p, [s, s * 0.7, s * 0.9], unit([some(r, -0.4, 0.4), 1, some(r, -0.4, 0.4)]), n => stony2(p, n, false), i + seed * 50);
  }
  for (let i = 0; i < 2; i++) fern(
    m, plus([0, -0.004, 0], toward(i * 160 + some(r, -40, 40)), far * some(r, 0.8, 1.05)), 3, some(r, 0.05, 0.075),
    frond(i % 2 ? ['#17433e', '#3f8068', '#a9b872'] : ['#123a3c', '#2f7a72', '#8fc3a4'], r), r
  );
  foot(m, r, 12, far * 0.95, 0.045);
  return grown({ name: `meadow_crag_${seed}`, mesh: m, reach: 0.09, floor: true });
}

export const models: Model[] = [
  tier(1, 0.5, 4), tier(2, 0.42, 3, JADE), tier(3, 0.58, 4),
  mast(1, 0.56, 4.6, 62), mast(2, 0.68, 5, 66), mast(3, 0.44, 4, 52),
  kelp(1, 0.62, [[0, 0, 1, 7], [0.085, 0.05, 0.68, 6], [-0.06, 0.075, 0.46, 5]]), kelp(2, 0.5, [[0, 0, 1, 7], [-0.075, 0.03, 0.62, 6]]),
  sails(1, [[0, 0, 15, 0.27], [0.1, 0.05, -20, 0.17]]), sails(2, [[0, 0, -10, 0.2], [-0.08, 0.05, 30, 0.15], [0.07, 0.06, 5, 0.12]]),
  hoops(1, 5, 0.12), hoops(2, 4, 0.09), broad(1, 11, 0.12, DUSK), broad(2, 10, 0.09, DEEP),
  ferns(1, [[0, 0, 5, 0.105]], ['#17433e', '#3f8068', '#a9b872']), ferns(2, [[0, 0, 6, 0.08]], ['#17433e', '#4a7d5c', '#d08a54']),
  ferns(3, [[0, 0, 5, 0.12]], ['#123a3c', '#2f7a72', '#8fc3a4']),
  grass(1, [[0, 0, 22, 0.07], [0.05, 0.02, 12, 0.045]], STRAW, 3),
  grass(2, [[0, 0, 20, 0.05], [-0.04, 0.03, 12, 0.036], [0.03, 0.045, 10, 0.03]], JADE, 0),
  grass(3, [[0, 0, 26, 0.08]], ['#2a4a42', '#7d7a4e', '#cf9a62'], 4),
  bloom(1, 5, 0.06, ['#9c8ac4', '#e9e2f2']), bloom(2, 4, 0.075, ['#e8927a', '#fbe3c6']),
  fallen(1, 0.4, 0.05), fallen(2, 0.3, 0.036), snag(1, 0.4),
  plainRock(1), plainRock(2), plainRock(3),
  crag(
    1,
    [
      [0, 0.03, 0, 0.1, 0.035, 0.08, 14, 20], [-0.02, 0.085, -0.01, 0.075, 0.028, 0.062, 14, 35], [0.01, 0.13, 0, 0.045, 0.022, 0.04, 16, 5],
      [0.1, 0.02, 0.05, 0.045, 0.035, 0.04, -8, 60],
    ]
  ),
  crag(
    2,
    [
      [0, 0.045, 0, 0.05, 0.085, 0.042, -9, 10], [0.075, 0.03, 0.02, 0.04, 0.06, 0.036, 8, 40],
      [-0.06, 0.02, 0.035, 0.036, 0.045, 0.04, -14, -20], [0.02, 0.01, 0.08, 0.05, 0.024, 0.036, 5, 70],
    ]
  ),
];
