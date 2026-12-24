// The land of the verdant planet: one hexagon of it per model, with everything on it that is too small or too many to be a thing of its
// own. Soil, moss and rock lie in low steps, as rain and frost left them; slabs of stone come up through it, cracked; and on every hand's
// breadth something grows.
import type { Model } from '../mesher.ts';
import {
  blend3, bush, ease, kite, landOf, leaf, less, mix, plus, ramp, shift, some, stem, toward, unit, UP,
  type Colors, type Garden, type Land, type Paint,
} from '../nature.ts';
import { noise, type V3 } from '../sdf.ts';

const { hypot } = Math;
const TEAL: Colors = ['#123c3e', '#2b6f66', '#6fae95'], JADE: Colors = ['#1e4a40', '#4f865f', '#b3c07c'],
  RED: Colors = ['#6d2a28', '#cf5a3c', '#f0b070'];
const DRY: Colors = ['#6a4334', '#a9663e', '#cf9a5c'], LILAC: Colors = ['#6f5c96', '#a592cc', '#e6dff0'];

function meadow({ m, r, on, tilt, moss, dry, hue, sow }: Garden): void {
  const leafy = (colors: Colors, sway = 0) => {
    const light = some(r, -0.2, 0.18), warm = some(r, -0.08, 0.08);
    return (t: number): Paint => ({ on: 'leather', rgb: shift(ramp(colors, t), light, warm), sway: sway * t });
  };
  // rosettes that hug the ground, everywhere there is moss
  sow(110, 0.0085, (x, z) => moss(x, z) ** 2, (x, z, i) => {
    const s = some(r, 0.007, 0.0155), up = tilt(x, z), n = i % 3 ? 5 : 6, off = r() * 360, c = i % 11 === 0 ? RED : i % 4 === 0 ? JADE : TEAL;
    for (let k = 0; k < n; k++) kite(m, {
      from: on(x, z, 0.001), way: plus(toward(off + (k * 360) / n), up, some(r, 0.2, 0.55)), up, long: s * some(r, 0.8, 1.2), wide: s * 0.62,
      look: leafy(c),
    });
  });
  // grass grows out of the moss, so its foot has the colour of the ground it stands on
  const straw = (x: number, z: number): V3[] => {
    const g = shift(hue(x, z), -0.12);
    return dry(x, z) > 0.55 ? [g, [0.58, 0.54, 0.36], [0.88, 0.74, 0.52]] : [g, [0.27, 0.49, 0.42], [0.6, 0.76, 0.58]];
  };
  const grassy = (c: V3[], sway: number) => {
    const light = some(r, -0.16, 0.18), warm = some(r, -0.06, 0.06);
    return (t: number): Paint => ({
      on: 'leather', rgb: shift(t < 0.5 ? blend3(c[0], c[1], t * 2) : blend3(c[1], c[2], t * 2 - 1), light, warm), sway: sway * t, open: 0.6,
    });
  };
  // short: single blades, close together
  sow(235, 0.0055, (x, z, d) => moss(x, z) * ease(0.12, 0.34, d) * ease(-0.45, 0.25, noise(x * 5, 2, z * 5)), (x, z) => {
    const h = mix(0.009, 0.022, ease(0.2, 0.6, hypot(x, z))) * some(r, 0.8, 1.3), c = grassy(straw(x, z), 0.35), off = r() * 360;
    for (let k = 0; k < 4; k++) {
      const a = off + k * 97, d = toward(a), root = plus(on(x, z, -0.002), d, h * 0.2), side = toward(a + 90), n = unit(plus(UP, d, -0.5));
      const [p, q] = [-0.1, 0.1].map(s => m.point(plus(root, side, h * s), n, c(0)));
      m.thin(p, q, m.point(plus(plus(root, UP, h), d, h * some(r, 0.2, 0.8)), n, c(1)));
    }
  });
  // tufts with blades that bend, taller towards the rim
  sow(29, 0.018, (x, z, d) => moss(x, z) * ease(0.2, 0.46, d), (x, z) => {
    const h = mix(0.016, 0.046, ease(0.25, 0.7, hypot(x, z))) * some(r, 0.75, 1.25), c = straw(x, z);
    for (let k = 0; k < 6; k++) {
      const a = some(r, 0, 360);
      leaf(m, {
        from: plus(on(x, z, -0.002), toward(a), h * 0.2), way: toward(a + some(r, -30, 30), some(r, 46, 82)), up: plus(toward(a + 180), UP, 0.4),
        long: h * some(r, 0.6, 1.2), wide: h * 0.11, line: [0.8, 0.9, 0], fall: some(r, 0.4, 1.2), look: grassy(c, 0.45),
      });
    }
  });
  // lamps for whoever flies here: tiny flowers on stiff stalks
  sow(12, 0.02, (x, z, d) => moss(x, z) * ease(0.2, 0.4, d) * ease(0, 0.3, noise(x * 3, 5, z * 3) + 0.15), (x, z) => {
    for (let k = 0; k < 3; k++) {
      const a = r() * 360, p = plus(on(x, z), toward(a), 0.008), top = plus(plus(p, UP, some(r, 0.016, 0.03)), toward(a), 0.006),
        c = leafy(LILAC, 0.4);
      stem(m, [p, top], [0.0011, 0.0008], 3, t => ({ on: 'leather', rgb: ramp(TEAL, 0.4 + t * 0.5), sway: 0.4 * t, open: 0.7 }));
      for (let q = 0; q < 3; q++) kite(m, {
        from: top, way: plus(toward(a + q * 120), UP, 0.8), up: UP, long: 0.0095, wide: 0.007, look: c, under: c,
      });
    }
  });
  // round bushes, out towards the rim
  sow(
    8, 0.045, (x, z, d) => moss(x, z) * ease(0.46, 0.62, d),
    (x, z, i) => bush(m, on(x, z), some(r, 0.018, 0.03), i % 4 === 1 ? RED : i % 2 ? TEAL : JADE, r)
  );
  // leaves that have come down, and lie where the wind left them
  sow(70, 0.004, (x, z, d) => ease(0.1, 0.5, d) * (0.35 + 0.65 * ease(0.95, 0.8, tilt(x, z)[1])), (x, z) => {
    const s = some(r, 0.011, 0.02), up = unit(plus(tilt(x, z), [some(r, -0.3, 0.3), 0, some(r, -0.3, 0.3)]));
    kite(m, {
      from: on(x, z, 0.0022), way: less(toward(r() * 360), [up[0] * 0.02, 0, up[2] * 0.02]), up, long: s, wide: s * 0.6, fold: 0.5,
      look: leafy(r() < 0.3 ? RED : DRY),
    });
  });
}

const GREEN: Pick<Land, 'name' | 'moss' | 'dead' | 'soil' | 'stone' | 'wood' | 'grows'> = {
  name: 'meadow', moss: ['#386762', '#56806a', '#8e8c66'], dead: '#9a4f38', soil: ['#4a3936', '#6b5247', '#8a6f5c'],
  stone: ['#68676e', '#85838a', '#a8a29c'], wood: ['#5a4a44', '#8d7c6e'], grows: meadow,
};
export const models: Model[] = [
  {
    seed: 1,
    rocks: [
      [-0.5, -0.32, 0.11, 25, 9, 0.02], [-0.36, -0.46, 0.075, 40, 11, 0.012], [0.46, 0.34, 0.085, -30, -8, 0.014],
      [0.3, -0.12, 0.05, 60, 4, 0.004],
    ],
    trails: [[[0, 0], [0.16, 0.2], [0.24, 0.45], [0.42, 0.72]], [[0, 0], [-0.25, 0.06], [-0.48, 0.02], [-0.8, 0.14]]],
    roots: [[-0.62, 0.36, 80, 0.5], [0.6, -0.36, 250, 0.46]],
  },
  {
    seed: 2,
    rocks: [
      [0.52, -0.26, 0.12, -50, 12, 0.024], [0.4, -0.44, 0.07, -30, 10, 0.01], [-0.44, 0.4, 0.09, 15, -7, 0.014],
      [-0.2, -0.3, 0.055, 80, 5, 0.004],
    ],
    trails: [[[0, 0], [-0.1, -0.24], [-0.05, -0.5], [-0.22, -0.8]], [[0, 0], [0.2, 0.12], [0.5, 0.1], [0.8, 0.24]]],
    roots: [[0.2, 0.66, 200, 0.55], [-0.66, -0.12, 60, 0.4]],
  },
  {
    seed: 3,
    rocks: [
      [0.1, -0.58, 0.115, 5, 10, 0.022], [-0.12, -0.56, 0.08, 20, 9, 0.016], [0.52, 0.2, 0.07, 70, -10, 0.012],
      [-0.3, 0.26, 0.05, -20, 4, 0.004],
    ],
    trails: [[[0, 0], [0.2, -0.14], [0.36, -0.36], [0.62, -0.5]], [[0, 0], [-0.06, 0.26], [0.06, 0.5], [0, 0.86]]],
    roots: [[-0.6, -0.3, 30, 0.5], [0.5, 0.46, 290, 0.5]],
  },
].map(o => landOf({ ...GREEN, ...(o as Pick<Land, 'seed' | 'rocks' | 'trails' | 'roots'>) }));
