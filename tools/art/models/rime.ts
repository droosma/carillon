// Ice world: ice over older ice, and a wind that never stops.
//
// The snow is hard, and combed into ridges. Where it has blown away one looks down into clear ice, with white cracks in it. Where the plates
// of ice push against each other they stand up. What came out of the ground froze while it was still in the air. And some things were here
// before the ice was: a people caught between one step and the next, and machines of which only the backs show.
//
// Ice breaks like glass, so the tools for that come from glass.ts. It looks different, though: its edges are white with frost, not bright with
// light, and a thick piece shows its years, white where the snow was pressed into it last and blue where it is old.
import type { Model } from '../mesher.ts';
import { blend3, clamp, cross, ease, grown, less, Mesh, mix, plus, ramp, toward, unit, type Paint } from '../nature.ts';
import { R } from '../parts.ts';
import { box, chiselled, cut, fbm, field, lumpy, move, noise, rand, tube, turn, union, type Mat, type Shape, type V3 } from '../sdf.ts';
import { lamplight, stuff, structure, type Kit } from '../structure.ts';
import { SURFACES } from '../surfaces.ts';
import {
  around, chunky, crackle, facet, facing, flakes, flat, heap, inset, leftOf, list, middle, notched, onto, pane, ridged, some, thread, UP,
  within, type Dice, type Flat, type Tints, type V2,
} from './glass.ts';

const { abs, atan2, cos, floor, hypot, max, min, PI, round, sin, sqrt } = Math;
/** From the oldest ice, which is nearly black, to the frost on an edge. */
const ICE: Tints = ['#092a3c', '#1a5f7a', '#569fb6', '#aad6e1', '#eff8fa'];
const SNOW: Tints = ['#7d9ab2', '#a8bfd0', '#cedbe5', '#e6edf2'];

/** Ice. `fresh` goes from 0, very old and very deep, to 1, frost. */
const ice = (fresh: number, light = 1): Paint => {
  const t = clamp(fresh), frost = ease(0.78, 1, t) * 0.7, p: Paint = { on: 'glassy', rgb: ramp(ICE, t), glow: light * (0.02 + 0.075 * sin(PI * min(1, t * 1.15)) + 0.03 * t ** 5) };
  return frost > 0.05 ? { ...p, also: ['snow', frost] } : p;
};
/** The weathered side of ice: cloudy, scratched, and dull. `much` is how far the frost has got. */
const frosted = (p: V3, fresh: number, much = 1): Paint => {
  const c = ice(fresh), cloud = clamp(0.3 + 0.75 * noise(p[0] * 9, p[1] * 9, p[2] * 9) + 0.4 * noise(p[0] * 31, p[1] * 31, p[2] * 31)) * 0.62 * much;
  return { on: 'glassy', rgb: blend3(c.rgb, ramp(SNOW, 0.5 + 0.4 * fresh), cloud), glow: c.glow, also: ['snow', max(c.also?.[1] ?? 0, (0.22 + 0.5 * cloud) * much)] };
};
/** Snow, bluer where the light does not reach. */
const snow = (light: number): Paint => ({ on: 'snow', rgb: ramp(SNOW, clamp(light)), glow: 0.012 });
const snowAt = (p: V3, light = 0.72): Paint => snow(light + 0.2 * noise(p[0] * 13, p[1] * 13, p[2] * 13));

// ---- pieces of ice ---------------------------------------------------------------------------------------
interface Plate {
  at: V3;
  /** Which way the side looks that used to be on top: by compass, and how far it leans back, in degrees. */
  face: number;
  lean: number;
  outline: V2[];
  thick: number;
  /** How fresh it looks at its foot and at the top. */
  from?: number;
  to?: number;
  area?: number;
  cracks?: number;
  /** How much snow lies on its upper edges. */
  snow?: number;
}
/** Snow that has settled along an edge: a small roof with a ridge, which only gets narrow at both ends. */
function ledge(m: Mesh, line: V3[], wide: number, high: number, r: Dice): void {
  const path = line.slice(1).flatMap((b, i) => { const a = line[i], n = max(1, round(hypot(...less(b, a)) / 0.05)); return list(n, k => blend3(a, b, (k + 1) / n)); });
  path.unshift(line[0]);
  const last = path.length - 1, rows = path.map((p, k) => {
    const side = unit(cross(unit(less(path[min(last, k + 1)], path[max(0, k - 1)])), UP)), s = k % last ? some(r, 0.8, 1.25) : 0.25, off = some(r, -0.3, 0.3);
    return [plus(plus(p, side, -wide * s), UP, -high * 0.6), plus(plus(p, side, wide * off * s), UP, high * s), plus(plus(p, side, wide * s), UP, -high * 0.6)];
  });
  for (let k = 0; k < last; k++) for (const i of [0, 1]) {
    const q = [rows[k][i], rows[k + 1][i], rows[k + 1][i + 1], rows[k][i + 1]];
    if (facing(q[0], q[1], q[2])[1] < 0) q.reverse();
    facet(m, q, p => snowAt(p, 0.8));
  }
}
/** A plate of ice. The years can be counted along its edge: white where the snow was pressed into it last, and bluer the older it gets. */
function plate(m: Mesh, o: Plate, r: Dice): void {
  const { outline, thick, from = 0.2, to = 0.6, area = 0.09, cracks = 2 } = o, f = flat(o.at, toward(o.face, o.lean)), g = flat(plus(f.o, f.n, -thick), [-f.n[0], -f.n[1], -f.n[2]]);
  const count = outline.map(([x, y], i) => { const [a, b] = around(outline, i + 1); return max(1, round((hypot(a - x, b - y) / 0.06) * some(r, 0.7, 1.3))); });
  const small = inset(outline, () => thick * some(r, 0, 0.42)), a = notched(outline.map(q => onto(f, q)), count, r), b = notched(small.map(q => onto(f, q, -thick)), count, r);
  const top = max(...a.map(p => p[1])), low = min(0, ...a.map(p => p[1])), up = (p: V3): number => ease(low, top, p[1]);
  const fresh = (p: V3): number => mix(from, to, up(p)) + 0.09 * noise(p[0] * 8, p[1] * 8, p[2] * 8);
  const side = (h: Flat, ring: V2[], rim: V3[], pale: number, dull: number): void => {
    const inner = inset(ring, () => min(thick * 0.5, some(r, 0.003, 0.013))), paint = (p: V3, k: number, own: number): Paint => ice(mix(fresh(p) + pale + 0.1 + own * 0.14, mix(0.76, 1, up(p)), k));
    flakes(m, h === f ? notched(inner.map(q => onto(h, q)), count, r) : [...notched([...inner].reverse().map(q => onto(h, q)), count, r)].reverse(), rim, paint, r);
    pane(m, h, inner, area, 0.09, (p, own) => frosted(p, fresh(p) + pale + own * 0.18, dull), r);
    for (let i = 0; i < cracks; i++) {
      const k = floor(r() * inner.length), p = inner[k], q = around(inner, k + 1), c = middle(inner), t = some(r, 0.25, 0.75), s: V2 = [mix(p[0], q[0], t), mix(p[1], q[1], t)];
      thread(m, h, inner, s, atan2(c[1] - s[1], c[0] - s[0]) + some(r, -0.5, 0.5), hypot(c[0] - s[0], c[1] - s[1]) * some(r, 0.9, 1.7), 0.0015, v => ice(0.88 + 0.12 * up(v), 0.8), r);
    }
  };
  side(f, outline, a, 0.1, 1);
  side(g, [...small].reverse().map(q => within(g, onto(f, q, -thick))), [...b].reverse(), -0.03, 0.25);
  const years = [0, 0.2, 0.52, 1];
  a.forEach((p, i) => {
    const q = around(a, i + 1), c = around(b, i + 1), d = b[i], n = facing(p, d, c), own = some(r, -1, 1);
    for (let j = 0; j < 3; j++) {
      const ring = [blend3(p, d, years[j]), blend3(p, d, years[j + 1]), blend3(q, c, years[j + 1]), blend3(q, c, years[j])];
      facet(m, ring, v => ice([0.9, 0.6, 0.34][j] + own * 0.13 + 0.16 * (up(v) - 0.5)), n);
    }
    if (o.snow !== 0 && n[1] > 0.6 && (p[1] + q[1]) / 2 > low + 0.03) ledge(m, [blend3(p, d, 0.45), blend3(q, c, 0.45)], thick * 0.6, o.snow ?? thick * 0.4, r);
  });
}
/** A lump that broke off something: as thick as it is wide. */
function lump(m: Mesh, at: V3, size: number, r: Dice): void {
  const face = r() * 360, lean = some(r, 10, 60), outline = chunky(r, 5, size * 2, size * some(r, 1.5, 2), 0.2), thick = size * some(r, 0.8, 1.3), f = flat([0, 0, 0], toward(face, lean));
  const low = min(...outline.flatMap(q => [onto(f, q)[1], onto(f, q, -thick)[1]]));
  plate(m, { at: plus(at, UP, -low - size * 0.62), face, lean, outline, thick, from: 0.3, to: 0.66, cracks: 1, snow: size * 0.16 }, r);
}
/** Crumbs of ice: a flat top and a few sides. */
const crumb = (m: Mesh, at: V3, up: V3, size: number, r: Dice): void => {
  const f = flat(at, up, toward(r() * 360)), q = chunky(r, 4, size * 1.5, size * 2, 0.25), shade = some(r, 0.4, 0.75);
  const top = q.map(c => onto(f, [c[0] * 0.72, c[1] * 0.72], size * some(r, 0.5, 0.9))), foot = q.map(c => onto(f, c, -size * 0.2));
  facet(m, top, () => ice(shade + 0.22));
  top.forEach((a, k) => { const own = some(r, -0.18, 0.12); facet(m, [a, foot[k], around(foot, k + 1), around(top, k + 1)], (_, c) => ice(shade + own + (c % 3 ? -0.12 : 0.1))); });
};
const crumbs = (m: Mesh, r: Dice, n: number, from: number, to: number, size: [number, number]): void => {
  for (let i = 0; i < n; i++) crumb(m, plus([0, 0, 0], toward(r() * 360), some(r, from, to)), plus(UP, toward(r() * 360), some(r, 0, 0.6)), some(r, ...size), r);
};
const drift = (m: Mesh, at: V3, wide: number, deep: number, high: number, turned: number, r: Dice): void => heap(m, at, wide, deep, high, turned, r, (p, k) => snowAt(p, 0.82 - 0.2 * k));
/** An icicle: four sides, and a point that is almost clear. */
const icicle = (m: Mesh, at: V3, long: number, wide: number, r: Dice): void => {
  const off = r() * 3, own = 0.5 + 0.25 * r(), ring = list(4, k => plus(at, [cos(off + (k * PI) / 2) * wide, 0, -sin(off + (k * PI) / 2) * wide]));
  ridged(m, [[...ring].reverse(), [plus(at, [some(r, -0.1, 0.1) * long, -long, some(r, -0.1, 0.1) * long])]], k => ice(k ? 0.95 : own));
};

// ---- where the plates push against each other ------------------------------------------------------------
const slabs: Model[] = [
  (() => { // two plates that met head on
    const r = rand(7), m = new Mesh();
    plate(m, { at: [0, 0, 0], face: 8, lean: 28, thick: 0.046, outline: [[-0.17, -0.06], [0.13, -0.06], [0.19, 0.07], [0.15, 0.21], [0.02, 0.29], [-0.1, 0.24], [-0.19, 0.1]], snow: 0.016 }, r);
    plate(m, { at: [0.13, 0, 0.09], face: -28, lean: 52, thick: 0.04, outline: [[-0.1, -0.05], [0.09, -0.05], [0.12, 0.06], [0.03, 0.16], [-0.09, 0.11]], from: 0.34 }, r);
    plate(m, { at: [-0.13, 0, 0.1], face: 30, lean: 61, thick: 0.036, outline: [[-0.08, -0.05], [0.09, -0.05], [0.08, 0.09], [-0.02, 0.14], [-0.1, 0.05]], from: 0.34 }, r);
    lump(m, [0.03, 0.008, 0.17], 0.032, r);
    crumbs(m, r, 9, 0.14, 0.25, [0.008, 0.02]);
    drift(m, [0.02, 0, -0.06], 0.25, 0.15, 0.05, 8, r);
    return grown({ name: 'rime_slab_1', mesh: m, reach: 0.12, floor: true });
  })(),
  (() => { // a row of them, pushed over each other like scales
    const r = rand(29), m = new Mesh();
    for (let i = 0; i < 4; i++) {
      const h = [0.15, 0.24, 0.27, 0.16][i], w = some(r, 0.12, 0.16);
      plate(m, {
        at: [some(r, -0.03, 0.03), 0, -0.14 + i * 0.088], face: some(r, -10, 10), lean: 40 + i * 6, thick: 0.034, cracks: 1, area: 0.1,
        outline: [[-w, -0.05], [w, -0.05], [w * some(r, 0.9, 1.15), h * 0.55], [w * some(r, 0.2, 0.7), h], [-w * some(r, 0.3, 0.8), h * 0.9], [-w * some(r, 0.95, 1.15), h * 0.42]],
      }, r);
    }
    crumbs(m, r, 8, 0.15, 0.26, [0.008, 0.02]);
    drift(m, [0, 0, -0.12], 0.22, 0.13, 0.055, 0, r);
    return grown({ name: 'rime_slab_2', mesh: m, reach: 0.12, floor: true });
  })(),
  (() => { // one that stands on its edge, taller than anybody
    const r = rand(43), m = new Mesh();
    plate(m, { at: [0, 0, 0], face: -12, lean: 11, thick: 0.05, cracks: 3, outline: [[-0.09, -0.06], [0.1, -0.06], [0.125, 0.13], [0.08, 0.33], [0.01, 0.41], [-0.075, 0.3], [-0.11, 0.12]], snow: 0.02 }, r);
    lump(m, [0.12, 0.006, 0.07], 0.04, r);
    lump(m, [-0.11, 0.004, 0.09], 0.03, r);
    crumbs(m, r, 7, 0.12, 0.22, [0.008, 0.018]);
    drift(m, [0.01, 0, -0.05], 0.19, 0.13, 0.055, -12, r);
    return grown({ name: 'rime_slab_3', mesh: m, reach: 0.12, floor: true });
  })(),
];
const blocks = [3, 4, 2].map((n, k): Model => {
  const r = rand(k * 13 + 91), m = new Mesh();
  for (let i = 0; i < n; i++) lump(m, plus([0, 0.002, 0], toward(i * 130 + some(r, -20, 20)), i ? some(r, 0.06, 0.1) : 0), some(r, 0.02, 0.036) * (i ? 1 : 1.5), r);
  crumbs(m, r, 6, 0.04, 0.13, [0.005, 0.013]);
  return grown({ name: `rime_block_${k + 1}`, mesh: m, reach: 0.07, floor: true });
});

// ---- what is in the ice ----------------------------------------------------------------------------------
/** A shape made of flat parts without dents, each anticlockwise. */
type Shade = V2[][];
/** A tapering part of a body, from a to b, half as wide as ra and rb. */
const part = (a: V2, b: V2, ra: number, rb: number): V2[] => {
  const w = atan2(b[1] - a[1], b[0] - a[0]), end = (p: V2, q: number, from: number): V2[] => list(4, k => { const t = w + from + (k * PI) / 3; return [p[0] + cos(t) * q, p[1] + sin(t) * q]; });
  return [...end(b, rb, -PI / 2), ...end(a, ra, PI / 2)];
};
const run = (points: V2[], widths: number[]): Shade => points.slice(1).map((p, i) => part(points[i], p, widths[i], widths[i + 1]));
/** Somebody in full stride, one unit tall: long arms, long hands, and a cloak that had not come down yet. `k` changes the step. */
const runner = (k: number): Shade => [
  ...run([[0.1 + k * 0.02, 0.9], [0.13 + k * 0.02, 0.95]], [0.042, 0.047]),
  ...run([[0.07, 0.83], [0.095, 0.89]], [0.024, 0.02]),
  ...run([[-0.02, 0.5], [0.0, 0.62], [0.05, 0.8]], [0.05, 0.043, 0.066]),
  ...run([[0.06, 0.8], [0.2, 0.68 + k * 0.05], [0.33, 0.79 + k * 0.08], [0.45, 0.86 + k * 0.08]], [0.026, 0.02, 0.014, 0.006]),
  ...run([[0.03, 0.8], [-0.12, 0.69 - k * 0.04], [-0.25, 0.57 - k * 0.05], [-0.37, 0.52]], [0.026, 0.02, 0.014, 0.006]),
  ...run([[0, 0.5], [0.19 + k * 0.03, 0.38 + k * 0.05], [0.15 + k * 0.05, 0.13], [0.24 + k * 0.05, 0.1]], [0.046, 0.033, 0.02, 0.014]),
  ...run([[-0.02, 0.5], [-0.09, 0.27], [-0.31, 0.2 - k * 0.05], [-0.36, 0.1]], [0.046, 0.03, 0.019, 0.012]),
  ...run([[0.0, 0.79], [-0.15, 0.78], [-0.3, 0.71 + k * 0.05], [-0.46, 0.74]], [0.035, 0.05, 0.036, 0.006]),
];
/** Something much larger than the block it is in: a back with ribs or fins, of which this is only the middle. */
const leviathan: Shade = (() => {
  const spine = list(9, (i): V2 => { const t = i / 8; return [mix(-0.62, 0.62, t), 0.42 + 0.3 * sin(t * 3.6 + 0.3) - 0.16 * t]; }), wide = [0.03, 0.055, 0.09, 0.125, 0.14, 0.13, 0.1, 0.066, 0.045];
  const ribs = spine.slice(1, -1).flatMap(([x, y], i): Shade => {
    const w = wide[i + 1], l = 0.16 + 0.17 * sin((i / 6) * PI);
    return [...run([[x, y - w * 0.7], [x - 0.05, y - w - l * 0.5], [x - 0.14, y - w - l]], [0.022, 0.015, 0.004]), ...run([[x + 0.02, y + w * 0.7], [x - 0.02, y + w + l * 0.35], [x - 0.09, y + w + l * 0.62]], [0.018, 0.012, 0.004])];
  });
  return [...run(spine, wide), ...ribs];
})();
/** Moves and sizes a shape, and looks at it from the other side if need be. */
const placed = (s: Shade, x: number, y: number, size: number, flip = false): Shade => s.map(p => { const q = p.map(([a, b]): V2 => [x + a * size * (flip ? -1 : 1), y + b * size]); return flip ? q.reverse() : q; });
/** What is left of a flat part inside an outline. */
const inside = (p: V2[], ring: V2[]): V2[] => ring.reduce((q, a, i) => { const b = around(ring, i + 1); return q.length > 2 ? leftOf(q, a, [b[0] - a[0], b[1] - a[1]]) : []; }, p);

/** A block with something in it. The ice falls apart into areas, and each of them shows what is inside a little out of place, as a thick lens does. */
function wall(name: string, seed: number, outline: V2[], thick: number, things: Shade[], deep: number[]): Model {
  const r = rand(seed), m = new Mesh(), f = flat([0, 0, thick / 2], [0, 0.05, 1]), g = flat([0, 0, -thick / 2], [0, 0.05, -1]), tall = max(...outline.map(p => p[1])), up = (p: V3): number => ease(0, tall, p[1]);
  const fresh = (p: V3): number => mix(0.34, 0.6, up(p)) + 0.07 * noise(p[0] * 7, p[1] * 7, 3);
  const mirrored = [...outline].map(([a, b]): V2 => [-a, b]).reverse();
  for (const [h, ring, flip] of [[f, outline, false], [g, mirrored, true]] as [Flat, V2[], boolean][]) {
    const inner = inset(ring, () => some(r, 0.006, 0.016)), count = ring.map((p, i) => { const q = around(ring, i + 1); return max(1, round(hypot(q[0] - p[0], q[1] - p[1]) / 0.05)); });
    flakes(m, notched(inner.map(q => onto(h, q)), count, r), notched(ring.map(q => onto(h, q, -0.012)), count, r), (p, k, own) => ice(mix(fresh(p) + 0.12 + own * 0.14, mix(0.74, 1, up(p)), k)), r);
    for (const area of crackle(inner, r, () => 0.115)) {
      const own = some(r, -1, 1), n = unit(plus(plus(h.n, h.u, some(r, -0.07, 0.07)), h.v, some(r, -0.07, 0.07))), dx = some(r, -0.007, 0.007), dy = some(r, -0.005, 0.005), c0 = middle(area), turned = r() * 6.3;
      const base = (p: V3): Paint => { const [a, b] = within(h, p); return ice(fresh(p) + own * 0.08 + 0.9 * (cos(turned) * (a - c0[0]) + sin(turned) * (b - c0[1]))); };
      facet(m, area.map(q => onto(h, q)), base, n);
      things.forEach((thing, t) => {
        const s = placed(thing, dx, dy, 1, flip), dark = ramp(ICE, 0.02 + 0.05 * deep[t]), soft = (k: number, high: number, fat: number): void => {
          for (const piece of s) {
            const c = middle(piece), q = inside(fat ? piece.map(([a, b]): V2 => { const l = hypot(a - c[0], b - c[1]) || 1; return [a + ((a - c[0]) / l) * fat, b + ((b - c[1]) / l) * fat]; }) : piece, area);
            if (q.length > 2) facet(m, q.map(v => onto(h, v, high)), p => { const b = base(p); return { on: 'glassy', rgb: blend3(b.rgb, dark, k), glow: b.glow! * (1 - k) }; }, n);
          }
        };
        soft(0.42 * (1 - deep[t] * 0.5), 0.0004 + t * 0.0002, 0.0045);
        soft(0.86 * (1 - deep[t] * 0.5), 0.0005 + t * 0.0002, 0);
      });
    }
    for (let i = 0; i < 4; i++) {
      const k = floor(r() * inner.length), p = inner[k], q = around(inner, k + 1), c = middle(inner), s: V2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      thread(m, { ...h, o: plus(h.o, h.n, 0.0012) }, inner, s, atan2(c[1] - s[1], c[0] - s[0]) + some(r, -0.8, 0.8), some(r, 0.08, 0.2), 0.0014, v => ice(0.86 + 0.14 * up(v), 0.8), r);
    }
  }
  // the broken sides, and the snow on top
  const count = outline.map((p, i) => { const q = around(outline, i + 1); return max(1, round(hypot(q[0] - p[0], q[1] - p[1]) / 0.05)); });
  const a = notched(outline.map(q => onto(f, q, -0.012)), count, r), rows = [a, ...[0.34, 0.68].map(k => a.map(p => plus(plus([p[0], p[1], mix(p[2], -p[2], k)], [p[0], p[1] - tall / 2, 0], some(r, -0.02, 0.05)), UP, 0))), a.map((p): V3 => [p[0], p[1], -p[2]])];
  for (let k = 1; k < rows.length; k++) a.forEach((_, i) => {
    const q = [rows[k - 1][i], rows[k][i], around(rows[k], i + 1), around(rows[k - 1], i + 1)], own = some(r, -1, 1);
    if (q.every(p => p[1] < 0)) return;
    const layer = (p: V3): Paint => ice(fresh(p) + 0.03 + 0.13 * noise(p[0] * 4, p[1] * 34, p[2] * 4)), other = some(r, -1, 1);
    facet(m, [q[0], q[1], q[2]], p => { const c = layer(p); return { ...c, rgb: blend3(c.rgb, ramp(ICE, own > 0 ? 1 : 0), abs(own) * 0.16) }; });
    facet(m, [q[0], q[2], q[3]], p => { const c = layer(p); return { ...c, rgb: blend3(c.rgb, ramp(ICE, other > 0 ? 1 : 0), abs(other) * 0.16) }; });
  });
  const crest = outline.filter(p => p[1] > tall * 0.72).sort((p, q) => p[0] - q[0]);
  ledge(m, crest.map(([x, y]): V3 => [x, y + 0.012, 0.006]), thick * 0.56, 0.026, r);
  crest.slice(1).forEach((p, i) => {
    for (let k = 0; k < 3; k++) if (r() < 0.75) { const t = r(); icicle(m, [mix(crest[i][0], p[0], t), mix(crest[i][1], p[1], t) + 0.002, thick * 0.55], some(r, 0.025, 0.075), some(r, 0.004, 0.007), r); }
  });
  lump(m, [0.2, 0.006, thick * 0.5 + 0.06], 0.034, r);
  crumbs(m, r, 10, thick * 0.9, 0.29, [0.008, 0.02]);
  drift(m, [-0.03, 0, 0], 0.3, thick * 0.5 + 0.1, 0.03, 4, r);
  return grown({ name, mesh: m, reach: 0.12, floor: true });
}
const walls: Model[] = [
  wall('rime_wall_1', 5, [[-0.27, -0.03], [0.27, -0.03], [0.285, 0.13], [0.25, 0.27], [0.09, 0.325], [-0.12, 0.3], [-0.26, 0.24]], 0.15,
    [placed(runner(1), -0.13, 0.015, 0.215), placed(runner(0), 0.13, 0.02, 0.235), placed(runner(0.4), 0.005, 0.05, 0.19)], [0.1, 0, 0.75]),
  wall('rime_wall_2', 17, [[-0.24, -0.03], [0.26, -0.03], [0.275, 0.16], [0.2, 0.33], [0.03, 0.39], [-0.15, 0.31], [-0.25, 0.15]], 0.17, [placed(leviathan, 0, 0.0, 0.43)], [0.15]),
];

// ---- pipes -----------------------------------------------------------------------------------------------
/** A column of meltwater that froze from the top down, with a collar wherever it stopped and went on. */
function column(m: Mesh, x: number, z: number, high: number, wide: number, r: Dice): void {
  const sides = 6 + floor(r() * 2), off = r() * 6, own = list(sides, () => some(r, -1, 1)), levels = max(2, round(high / 0.11)), rings: V3[][] = [], drop = wide * some(r, 0.3, 1.1), fall = r() * 6;
  const lean: V2 = [some(r, -0.05, 0.05), some(r, -0.05, 0.05)], ring = (y: number, w: number, cutOff = 0): V3[] => list(sides, k => {
    const a = off - (k / sides) * PI * 2, q = w * (1 + 0.13 * noise(k * 1.9 + off, y * 6, off));
    return [x + lean[0] * y + cos(a) * q, y + cutOff * cos(a - fall), z + lean[1] * y + sin(a) * q];
  });
  for (let k = 0; k <= levels; k++) {
    const y = mix(-0.03, high, k / levels), w = wide * mix(1.12, 0.86, k / levels) * some(r, 0.94, 1.06);
    if (k && k < levels) rings.push(ring(y - 0.006, w * 0.9));
    rings.push(ring(y, k === levels ? w * 0.9 : w * (k ? 1.1 : 1), k === levels ? drop : 0));
  }
  ridged(m, rings, (_, strip, _side, p) => { const y = clamp(p[1] / high); return frosted(p, mix(0.14, 0.7, y ** 1.25) + own[strip] * 0.14 + 0.12 * noise(p[0] * 30, p[1] * 5, p[2] * 30), 0.25 + 0.6 * y); });
  if (wide > 0.026) for (let k = 0; k < sides; k++) for (let j = 1; j < rings.length; j++) {
    const [a, b] = [rings[j - 1][k], rings[j][k]], out = unit([a[0] - x, 0, a[2] - z]), w = wide * 0.055 * some(r, 0.4, 1.5), across = unit(cross(less(b, a), out)), t = clamp(b[1] / high);
    if (t > 0.18) facet(m, [plus(a, across, w), plus(a, across, -w), plus(b, across, -w), plus(b, across, w)].map(p => plus(p, out, 0.0011)), () => ice(mix(0.6, 0.95, t)), out);
  }
  const top = rings[rings.length - 1], c = top.reduce((s, p) => plus(s, p, 1 / sides), [0, 0, 0] as V3), hat = plus(c, UP, wide * 0.5);
  top.forEach((p, k) => { const q = around(top, k + 1); facet(m, [plus(p, UP, 0.002), plus(q, UP, 0.002), hat], v => snowAt(v, 0.82)); });
}
/** They stand in a row like the pipes of an instrument, and the wind knows how to play them. */
function pipes(seed: number, high: number, n: number, bow: number): Model {
  const r = rand(seed * 71 + 5), m = new Mesh(), peak = some(r, -0.35, 0.35);
  for (const [row, size, back] of [[0, 1, 0], [1, 0.62, -0.05]] as const) for (let i = 0; i < n - row; i++) {
    const k = ((i + 0.5 * row) / (n - 1)) * 2 - 1, h = high * (0.34 + 0.66 * cos((k - peak) * 1.25) ** 2) * (i % 2 ? 0.86 : 1) * some(r, 0.9, 1.08) * (row ? 0.72 : 1), w = 0.036 * size * mix(0.8, 1.25, h / high);
    column(m, k * 0.21 + some(r, -0.006, 0.006), bow * (1 - k * k) + back + some(r, -0.012, 0.012), h, w, r);
  }
  for (let i = 0; i < 3; i++) lump(m, [some(r, -0.18, 0.18), 0.004, bow + some(r, 0.06, 0.11)], some(r, 0.02, 0.034), r);
  crumbs(m, r, 9, 0.08, 0.26, [0.008, 0.018]);
  drift(m, [0, 0, bow * 0.5], 0.28, 0.13, 0.04, 0, r);
  return grown({ name: `rime_pipes_${seed}`, mesh: m, reach: 0.12, floor: true });
}

// ---- water that froze in the air -------------------------------------------------------------------------
/**
 * A geyser. It froze from the outside in while it blew, as wide as it was at every height: narrow in the middle, and torn apart at the top. One side
 * of it has fallen since, so one looks into it, and there the ice is as blue as it was on the first day. It broke through a floor of ice on its way up.
 */
function geyser(seed: number, high: number, wide: number, open: number): Model {
  const r = rand(seed * 41 + 17), m = new Mesh(), n = 13, from = r() * 360, lean = toward(from + 180 + some(r, -40, 40)), folds = list(n, k => (k % 2 ? 1.17 : 0.82) * some(r, 0.9, 1.1));
  const levels: V2[] = [[-0.03, 1.2], [0.07, 0.98], [0.2, 0.72], [0.36, 0.55], [0.54, 0.5], [0.71, 0.58], [0.85, 0.78], [1, 1.12]], teeth = list(n, () => some(r, -0.24, 0.05)), torn = levels.map(() => [some(r, -9, 9), some(r, -9, 9)]);
  const spot = (k: number, j: number, inner: number): V3 => {
    const [y0, w] = levels[j], top = j === levels.length - 1, deg = mix(from + open / 2 + torn[j][0], from + 360 - open / 2 + torn[j][1], k / (n - 1)), out = toward(deg), after = clamp(out[0] * lean[0] + out[2] * lean[2]); // 1 on the side the wind blows to
    const reach = top ? teeth[k] + (k % 3 === 1 ? 0.42 : 0.12) * after : 0, y = (y0 + reach * 0.62) * high, q = wide * w * folds[k] * (1 + 0.55 * after * clamp(y0 * 1.6 - 0.6)) + max(0, reach) * high * 0.5 - inner;
    return plus(plus([0, y, 0], out, q), lean, 0.3 * high * max(0, min(1, y / high)) ** 2.2);
  };
  for (const inside of [false, true]) for (let k = 0; k + 1 < n; k++) {
    let own = some(r, -1, 1);
    for (let j = 0; j + 1 < levels.length; j++) {
      if (r() < 0.6) own = some(r, -1, 1);
      const thick = (v: number): number => (v === levels.length - 1 ? 0 : mix(0.02, 0.009, v / 7)), at = (a: number, b2: number): V3 => spot(a, b2, (inside ? 1 : 0) * thick(b2) * (a % (n - 1) ? 1 : 0.15));
      const q = [at(k, j), at(k + 1, j), at(k + 1, j + 1), at(k, j + 1)];
      facet(m, inside ? q.reverse() : q, (p, c) => {
        const h = p[1] / high, edge = j === levels.length - 2 && (inside ? c < 2 : c > 1), streak = 0.12 * noise(k * 2.3, p[1] * 9, seed);
        return inside ? { ...ice(edge ? 1 : mix(0.2, 0.6, h) + own * 0.08 + streak), glow: edge ? 0.12 : 0.15 } : edge ? ice(1) : frosted(p, mix(0.44, 0.84, h) + own * 0.09 + streak, 1.25);
      });
    }
  }
  for (const k of [0, n - 1]) { // the two broken edges, white with frost
    const line = levels.map((_, j) => spot(k, j, 0.006)), out = toward(from + (k ? -1 : 1) * (open / 2) * 0.6);
    for (let j = 0; j + 1 < line.length; j++) {
      const w = mix(0.013, 0.004, j / 7), side = unit(cross(less(line[j + 1], line[j]), out)), q = [plus(line[j], side, -w), plus(line[j], side, w), plus(line[j + 1], side, w * 0.8), plus(line[j + 1], side, -w * 0.8)].map(p => plus(p, out, 0.002)), own = some(r, 0.72, 1);
      if (cross(less(q[1], q[0]), less(q[2], q[0])).reduce((s, v, i) => s + v * out[i], 0) < 0) q.reverse();
      facet(m, q, () => ice(own));
    }
  }
  for (let k = 1; k + 1 < n; k++) { // frost on the folds that stand out, and curtains of icicles in between
    if (k % 2) for (let j = 1; j + 2 < levels.length; j++) {
      const a = spot(k, j, -0.0012), b = spot(k, j + 1, -0.0012), out = unit(less(a, [0, a[1], 0])), across = unit(cross(less(b, a), out)), w = wide * 0.045 * some(r, 0.5, 1.4);
      facet(m, [plus(a, across, w), plus(a, across, -w), plus(b, across, -w), plus(b, across, w)], () => ice(0.96), out);
    } else for (const j of [2, 3, 4, 5]) if (r() < 0.75) icicle(m, blend3(spot(k, j, -0.004), spot(k + 1, j, -0.004), 0.25), high * some(r, 0.05, 0.12), 0.0055, r);
  }
  for (let i = 0; i < 9; i++) { const k = 1 + floor(r() * (n - 2)), p = spot(k, 6, 0); icicle(m, plus(p, UP, 0.004), high * some(r, 0.06, 0.15), 0.0052, r); }
  // the floor it came through
  const f = flat([0, 0.003, 0], UP), pool = chunky(r, 9, wide * 2, wide * 2, 0.1);
  pane(m, f, pool, wide * 0.8, 0.04, (_, own) => ({ ...ice(0.16 + own * 0.1), glow: 0.12 }), r);
  for (const step of [0, 38, 95, 170, 196, 262, 318]) {
    const deg = from + step + some(r, -9, 9), w = wide * some(r, 0.24, 0.66), h = wide * some(r, 0.4, 1.3);
    plate(m, { at: plus([0, -0.016, 0], toward(deg), wide * some(r, 1.15, 1.75)), face: deg + 180 + some(r, -34, 34), lean: some(r, 24, 74), thick: 0.022, cracks: 0, area: 0.07, from: 0.34, outline: [[-w, -0.02], [w, -0.02], [w * some(r, 0.8, 1.2), h * 0.6], [w * some(r, -0.4, 0.5), h], [-w * some(r, 0.8, 1.2), h * 0.55]], snow: 0.007 }, r);
  }
  for (let i = 0; i < 2; i++) lump(m, plus([0, 0, 0], toward(from + some(r, -50, 50)), wide * some(r, 1.9, 2.3)), some(r, 0.022, 0.034), r);
  crumbs(m, r, 10, wide * 1.3, wide * 2.3, [0.007, 0.018]);
  return grown({ name: `rime_geyser_${seed}`, mesh: m, reach: 0.12, floor: true });
}

// ---- the end of a glacier --------------------------------------------------------------------------------
/** A piece of the front of a glacier, with a way through it. Inside, the light has come through metres of ice, and only the blue is left. */
const cave = (): Model => {
  const r = rand(31), m = new Mesh(), seracs = list(7, i => {
    const h = [0.1, 0.13, 0.155, 0.17, 0.15, 0.125, 0.085][i] * some(r, 0.94, 1.06);
    return move(turn(box(some(r, 0.055, 0.075), h, some(r, 0.1, 0.14), 0.004), some(r, -7, 7), some(r, -22, 22), some(r, -7, 7)), -0.25 + i * 0.083, h * 0.86, some(r, -0.03, 0.03));
  });
  const way = lumpy(tube([[-0.07, 0.055, 0.34], [-0.035, 0.066, 0.12], [0.03, 0.072, -0.05], [0.0, 0.06, -0.34]], [0.094, 0.08, 0.07, 0.09], 0.05), 0.02, 15, 2), hole = lumpy(tube([[0.2, 0.03, 0.3], [0.165, 0.035, 0.1], [0.14, 0.05, 0.0]], [0.055, 0.045, 0.01], 0.02), 0.012, 20, 5);
  const low = field((_x, y) => y + 0.03, [0, 0, 0, 1]), solid = chiselled(union(...seracs), 0.034, 8.5, 4), body = cut(cut(cut(solid, way, 0.004), hole, 0.004), low, 0.002);
  const finish: NonNullable<Model['finish']> = (p, n, k, open) => {
    const deep = min(way.d(...p), hole.d(...p)), into = ease(0.016, 0.003, deep), strata = noise(p[0] * 3, p[1] * 42 + 2 * noise(p[0] * 5, 1, p[2] * 5), p[2] * 3);
    const top = ease(0.55, 0.78, n[1]) * (1 - into), c = ice(mix(0.24, 0.66, ease(0, 0.3, p[1])) + 0.12 * strata + 0.1 * noise(n[0] * 3, n[1] * 3, n[2] * 3)), s = snowAt(p, 0.72 + (open - 0.8) * 0.6);
    const blue = blend3([0.05, 0.3, 0.46], [0.36, 0.76, 0.92], clamp(0.35 + 0.5 * noise(p[0] * 17, p[1] * 17, p[2] * 17) + 0.5 * n[1]));
    lay(k, { on: 'glassy', rgb: blend3(blend3(c.rgb, s.rgb, top), blue, into), glow: mix(c.glow! * (1 - top), 0.17, into), also: ['snow', max(0.001, top)] });
  };
  for (let i = 0; i < 9; i++) { // icicles over the way in
    const a = mix(0.35, 2.8, (i + some(r, 0.2, 0.8)) / 9), x = -0.062 + cos(a) * 0.082, y = 0.062 + sin(a) * 0.08;
    let z = 0.2;
    while (z > 0 && body.d(x, y + 0.012, z) > 0.002) z -= 0.004;
    icicle(m, [x, y + 0.012, z - 0.004], some(r, 0.02, 0.06), some(r, 0.004, 0.0065), r);
  }
  lump(m, [0.1, 0.004, 0.2], 0.042, r);
  lump(m, [-0.21, 0.004, 0.19], 0.034, r);
  lump(m, [0.04, 0.004, -0.2], 0.036, r);
  crumbs(m, r, 14, 0.17, 0.3, [0.008, 0.022]);
  return grown({ name: 'rime_cave_1', body, bounds: [[-0.38, -0.035, -0.22], [0.36, 0.36, 0.22]], res: 0.0085, tris: 1900, crease: 26, mesh: m, reach: 0.14, dark: 0.9, finish, wear: 0.6, floor: true });
};

// ---- machines --------------------------------------------------------------------------------------------
const SHELL = stuff('hull', '#74808a', { worn: 0.85, bare: '#d3dadd', dirty: 0.25, vary: 0.12 }), BAND = stuff('hull', '#3b4957', { worn: 0.85, bare: '#aeb9c0', dirty: 0.2 }), IRON = stuff('hull', '#262d34', { worn: 0.7, bare: '#87939b', dirty: 0.2 }), PIPE = stuff('hull', '#a3a48f', { worn: 0.7, bare: '#dcdccb', dirty: 0.2 });
/** The one lamp that still works. */
const FLAME = { ...lamplight('#ffb04a'), glow: 0.55 };
/** Snow blows onto it from one side and stays wherever it can lie. */
const snowed = (p: V3, n: V3, paint: Paint): void => {
  if (paint.lamp || paint.on !== 'hull') return;
  const lies = ease(0.74, 1.05, n[1] + 0.5 * noise(p[0] * 13, p[1] * 13, p[2] * 13)) * 0.95, blown = ease(0.4, 1, -n[0] + 0.7 * noise(p[0] * 19, p[1] * 19, p[2] * 19)) * 0.6, t = max(lies, blown);
  const white = ease(0.3, 0.56, t);
  if (white < 0.03) return;
  paint.rgb = blend3(paint.rgb, snowAt(p, 0.7).rgb, white);
  paint.also = ['snow', white];
};
/** One plate of the back: an arch of flat pieces from z0 to z1. Its front edge lies over the next one. */
function tergite(k: Kit, z0: number, z1: number, wide: number, high: number, from = 0, to = 180, of = SHELL): void {
  const n = 8, arch = (z: number, s: number): V3[] => list(n + 1, i => { const a = (mix(from, to, i / n) * PI) / 180; return [cos(a) * wide * s, sin(a) ** 0.8 * high * s - 0.01, z]; });
  k.loft([arch(z0, 0.93), arch(z0 + 0.006, 1), arch(z1 - 0.02, 1.05), arch(z1 - 0.004, 1.06), arch(z1, 1), arch(z1 - 0.004, 0.92)], b => (b === 2 ? BAND : b > 2 ? IRON : of), { open: true, crease: 12, worn: b => b === 3 });
}
/** Its lamp stands in a hollow on its back, behind bars. */
function lampOn(k: Kit): void {
  k.round([[0.034, -0.012], [0.03, 0.01], [0.024, 0.012], [0.02, 0.004]], 8, IRON, { end: true });
  k.at(0, 0.022, 0).ball(0.0155, FLAME, 8, 5, 1.1);
  for (let i = 0; i < 4; i++) k.ring(i * 90 + 45, 0.0215).bar([0, 0.006, 0], [0, 0.04, -0.006], 0.004, 0.004, IRON);
  k.at(0, 0.04, 0).round([[0.018, 0], [0.018, 0.005], [0.01, 0.009]], 8, IRON, { start: true, end: true });
}
const joined = (name: string, m: Mesh, draw: (k: Kit) => void): Model => structure(name, k => { draw(k); k.mesh(m); }, { dust: '#b9c9d6', much: 0.3, high: 0.05, reach: 0.12, after: snowed });
/** The back of something that lies on its belly under the ice: seven plates that slide over each other. It looks asleep, because of the lamp. */
const sleeper = (): Model => {
  const r = rand(9), m = new Mesh(), n = 7, step = 0.078, size = (i: number): number => sin(PI * (0.2 + 0.66 * (i / (n - 1)))) ** 0.7;
  const draw = (k0: Kit): void => {
    const k = k0.at(0, -0.035, 0, 80, 3, 8);
    for (let i = 0; i < n; i++) {
      const s = size(i), z = (i - n / 2) * step, w = 0.135 * s, h = 0.165 * s;
      if (i === 4) { // this one is gone, and one sees what was under it
        tergite(k, z - 0.004, z + step, w * 0.84, h * 0.84, 0, 180, IRON);
        for (const a of [28, 58, 88, 122, 152]) { const at = (d: number): V3 => [cos((a * PI) / 180) * w * 0.9, sin((a * PI) / 180) ** 0.8 * h * 0.9 - 0.01, z + d]; k.tube([at(-0.004), at(step * 0.5), at(step + 0.004)], a % 4 ? 0.0085 : 0.006, 6, a % 3 ? PIPE : BAND); }
        continue;
      }
      tergite(k, z, z + step + 0.012, w, h);
      if (i > 0 && i < n - 1) k.both(q => { // slits it breathed through, and a row of bolts
        q.at(w * 0.9, h * 0.52, z + step * 0.42, 90, -34).slats(0.04, 0.03, 3, IRON, 0.006);
        for (const a of [20, 74]) { const c = (a * PI) / 180; q.at(cos(c) * w * 1.03, sin(c) ** 0.8 * h * 1.03 - 0.01, z + step * 0.84, 90, a - 90).at(0, 0, 0, 0, 90).round([[0.0055, 0], [0.0045, 0.004]], 5, IRON, { end: true }); }
      });
    }
    // a ridge along the middle, with gaps in it
    for (const i of [1, 2, 5]) { const s = size(i), h = 0.165 * s; k.at(0, h * 1.0 - 0.012, (i - n / 2) * step + step * 0.5).block(0.03, 0.018, step * 0.7, BAND, { bevel: 0.004, taper: 0.8 }); }
    lampOn(k.at(0, 0.165 * size(3) - 0.006, (3 - n / 2) * step + step * 0.45));
    k.tube([[0.03, 0.12, -0.17], [0.05, 0.2, -0.2], [0.045, 0.3, -0.25], [0.08, 0.37, -0.3]], [0.006, 0.0045, 0.0035, 0.0025], 5, IRON); // a feeler, bent by the wind
    k.at(0.03, 0.115, -0.17).round([[0.014, 0], [0.012, 0.016]], 7, IRON, { end: true });
  };
  for (const [x, z, s] of [[-0.23, 0.12, 0.036], [0.06, 0.18, 0.042], [0.26, 0.08, 0.03], [-0.09, -0.17, 0.036], [0.15, -0.16, 0.03]]) lump(m, [x, 0, z], s, r);
  crumbs(m, r, 10, 0.17, 0.3, [0.007, 0.018]);
  drift(m, [-0.13, -0.004, 0.02], 0.21, 0.2, 0.08, 0, r);
  drift(m, [0.17, -0.004, -0.04], 0.17, 0.17, 0.055, 0, r);
  return joined('rime_beacon', m, draw);
};
/** Another one. It was opening when the ice came: two wings stand up, and between them lies whatever it carried. */
const opened = (): Model => {
  const r = rand(14), m = new Mesh();
  const draw = (k0: Kit): void => {
    const k = k0.at(0, -0.03, 0, 72, -5, -9), w = 0.125, h = 0.13;
    for (const [z0, z1, s] of [[-0.24, -0.17, 0.68], [-0.18, -0.1, 0.88], [0.1, 0.18, 0.88], [0.17, 0.23, 0.66]]) tergite(k, z0, z1, w * s, h * s);
    tergite(k, -0.105, 0.105, w * 0.86, h * 0.66, 0, 180, IRON);
    for (let i = 0; i < 4; i++) for (const x of [-0.042, 0.0, 0.042]) { // cells in racks
      const c = k.at(x, 0.066, -0.072 + i * 0.047, 0, 0, x * -260), gone = i === 1 && x > 0;
      c.round(gone ? [[0.017, -0.01], [0.017, 0.006], [0.013, 0.006], [0.012, -0.02]] : [[0.017, -0.01], [0.017, 0.026], [0.012, 0.032], [0.006, 0.032]], 8, gone ? IRON : i % 2 ? PIPE : SHELL, { end: true, crease: 25 });
    }
    k.both((q, side) => { // the wings, each on two struts
      const tip = side > 0 ? 62 : 48, wing = q.at(w * 0.95, 0.035, 0, 0, 0, -tip), rib = (z: number, s: number, out = 0): V3[] => list(6, i => { const t = i / 5; return [0.03 * sin(t * PI) * s + out, t * 0.2 * s, z]; });
      wing.loft([rib(-0.1, 0.8), rib(-0.094, 0.96), rib(-0.042, 1), rib(-0.038, 1, 0.007), rib(-0.026, 1, 0.007), rib(-0.022, 1), rib(0.022, 1), rib(0.026, 1, 0.007), rib(0.038, 1, 0.007), rib(0.042, 1), rib(0.094, 0.96), rib(0.1, 0.8)], (b, j) => (b === 3 || b === 7 ? BAND : j === 0 || j === 4 ? IRON : SHELL), { open: true, crease: 12, worn: b => b === 2 || b === 4 || b === 6 || b === 8 });
      for (const z of [-0.068, 0, 0.068]) wing.at(0.0315, 0.118, z, 90, 0).slats(0.026, 0.05, 5, IRON, 0.004);
      wing.loft([rib(0.1, 0.78), rib(0.09, 0.93), rib(0, 0.97), rib(-0.09, 0.93), rib(-0.1, 0.78)].map(p => p.map(([x, y, z]): V3 => [x - 0.007, y, z])), (_b, j) => (j % 2 ? IRON : PIPE), { open: true, crease: 12 });
      for (const z of [-0.07, 0.07]) {
        const a: V3 = [w * 0.62, 0.075, z], b = ((t: number): V3 => { const c = (-tip * PI) / 180, y = t * 0.2; return [w * 0.95 - y * sin(c), 0.035 + y * cos(c), z]; })(0.62);
        q.tube([a, blend3(a, b, 0.55)], 0.0062, 6, IRON);
        q.tube([blend3(a, b, 0.5), b], 0.0036, 5, PIPE);
      }
    });
  };
  for (const [x, z, s] of [[-0.21, 0.13, 0.036], [0.03, 0.2, 0.034], [0.24, 0.12, 0.03], [-0.1, -0.2, 0.036], [0.15, -0.17, 0.032]]) lump(m, [x, 0, z], s, r);
  crumbs(m, r, 10, 0.17, 0.3, [0.007, 0.018]);
  drift(m, [-0.15, -0.004, 0.02], 0.17, 0.19, 0.06, 0, r);
  drift(m, [0.17, -0.004, -0.03], 0.15, 0.16, 0.05, 0, r);
  return joined('rime_machine_1', m, draw);
};

// ---- what lives here -------------------------------------------------------------------------------------
/** Living frost: a black drop, and every point on it reaches for whatever is warm, like filings at a magnet. The tips are white. */
function frost(seed: number, drops: [x: number, z: number, size: number, points: number][], warm: number): Model {
  const r = rand(seed * 37 + 8), m = new Mesh(), to = unit(plus(UP, toward(warm), 0.9)), BLACK: Tints = ['#0b0d18', '#141b30', '#2b3c5c', '#8fb3cc', '#f2fafc'];
  for (const [x, z, size, n] of drops) for (let i = 0; i < n; i++) {
    const y = 1 - (0.98 * (i + 0.5)) / n, a = i * 2.399963, c = sqrt(1 - y * y), out: V3 = [cos(a) * c, y, sin(a) * c], near = clamp(0.5 + 0.5 * (out[0] * to[0] + out[1] * to[1] + out[2] * to[2]));
    const long = size * mix(0.28, 1.15, near ** 2.2) * some(r, 0.86, 1.14), foot = plus([x, -0.004, z], [out[0], out[1] * 0.72, out[2]], size * 0.62), way = unit(plus(out, to, 0.9 * near)), wide = size * 1.18 / sqrt(n) * 1.9, sides = 5;
    const f = flat(foot, way), ring = (w: number, h: number): V3[] => list(sides, k => { const b = (k / sides) * PI * 2 + i; return onto(f, [cos(b) * w, sin(b) * w], h); });
    const rings = [ring(wide, -size * 0.1), ring(wide * 0.36, long * 0.26), ring(wide * 0.14, long * 0.66), [onto(f, [0, 0], long)]];
    ridged(m, rings, (k, strip) => ({ on: 'glassy', rgb: ramp(BLACK, [0.04, 0.42, 0.9, 1][k] + (strip % 2 ? 0.05 : -0.05)), glow: [0, 0.015, 0.08, 0.2][k], also: ['snow', [0.001, 0.001, 0.4, 0.7][k]] }));
  }
  return grown({ name: `rime_frost_${seed}`, mesh: m, reach: 0.04, dark: 0.7, floor: true });
}
const life: Model[] = [
  frost(1, [[0, 0, 0.085, 21], [0.115, 0.045, 0.045, 12]], 60),
  frost(2, [[-0.03, 0, 0.06, 16], [0.06, 0.04, 0.05, 13], [0.02, -0.075, 0.034, 10]], 20),
  frost(3, [[0, 0, 0.05, 14], [0.075, -0.02, 0.032, 10], [-0.06, 0.04, 0.028, 9]], 300),
];

// ---- the ground ------------------------------------------------------------------------------------------
const APOTHEM = R * 0.8660254;
const hexed = (x: number, z: number): number => max(abs(x), abs(x) * 0.5 + abs(z) * 0.8660254);
function lay(k: Mat, p: Paint): void {
  k.w.fill(0);
  k.w[SURFACES.indexOf(p.on)] = 1 - (p.also?.[1] ?? 0);
  if (p.also) k.w[SURFACES.indexOf(p.also[0])] = p.also[1];
  [k.r, k.g, k.b] = p.rgb;
  k.glow = p.glow ?? 0;
}
interface Floe {
  seed: number;
  /** Where the wind goes: every ridge in the snow lies across it. */
  wind: number;
  /** A line along which two plates have pushed each other up, and one along which they came apart. */
  ridge: { at: V2; way: number; long: number };
  gap?: { at: V2; way: number; long: number };
}
function floe(o: Floe): Model {
  const { seed, ridge, gap } = o, r = rand(seed * 59 + 3), m = new Mesh(), wind = toward(o.wind);
  const far = (x: number, z: number): number => ease(0.2, 0.6, hypot(x, z));
  const along = (l: { at: V2; way: number }, x: number, z: number): V2 => { const d = toward(l.way), a = x - l.at[0], b = z - l.at[1]; return [a * d[0] + b * d[2], a * d[2] - b * d[0]]; };
  const nearRidge = (x: number, z: number): number => { const [u, v] = along(ridge, x, z); return ease(0.14, 0.02, abs(v + 0.03 * noise(u * 7, seed, 3))) * ease(ridge.long, ridge.long * 0.7, abs(u)); };
  const split = (x: number, z: number): number => { if (!gap) return 9; const [u, v] = along(gap, x, z); return abs(v + 0.05 * noise(u * 5, seed, 9)) - 0.03 * ease(gap.long, gap.long * 0.3, abs(u)) + 0.1 * ease(gap.long * 0.85, gap.long * 1.1, abs(u)); };
  /** The ice, almost level; and the snow on it, deep in one place and blown away in the next. */
  const deep = (x: number, z: number): number => 0.014 + 0.03 * far(x, z) * fbm(x * 1.4 + seed * 4, 3, z * 1.4, 2);
  const comb = (x: number, z: number): number => { // long low backs, steep where the wind bites
    const u = x * wind[0] + z * wind[2], v = x * wind[2] - z * wind[0], k = u * 3.1 + 0.6 * noise(v * 2.6 + seed, 4, u * 1.2), f = k - floor(k);
    return (f < 0.22 ? f / 0.22 : ((1 - f) / 0.78) ** 1.3) * clamp(0.5 + noise(v * 3.4, seed + 6, u * 1.6));
  };
  /** The marks of the comb: sharp little ridges that run with the wind, over all snow that is deep enough. */
  const teeth = (x: number, z: number): number => {
    const u = x * wind[0] + z * wind[2], v = x * wind[2] - z * wind[0], a = noise(u * 1.7 + seed, 1, v * 10 + 0.6 * noise(u * 4, 2, v * 3)), b = noise(u * 3.1, 2 + seed, v * 19);
    return max(0, 1 - abs(a) * 2.6) * clamp(0.75 + 1.2 * noise(u * 2.4, 5, v * 5)) + 0.45 * max(0, 1 - abs(b) * 2.6);
  };
  const cover = (x: number, z: number): number => {
    const depth = 0.036 * (fbm(x * 2.1 - seed * 2, 6, z * 2.1, 3) - 0.05) + 0.05 * far(x, z) * comb(x, z) + 0.05 * nearRidge(x, z);
    return depth + 0.0155 * teeth(x, z) * ease(-0.002, 0.014, depth) * mix(0.55, 1, far(x, z)) + 0.0015 * noise(x * 15, seed, z * 15);
  };
  const white = (x: number, z: number): number => deep(x, z) + max(-0.012, cover(x, z));

  // ---- clear ice, wherever the snow has gone
  const sheets: { p: V2[]; y: (x: number, z: number) => number }[] = [], hexagon = list(6, (i): V2 => { const a = ((i * 60 + 30) * PI) / 180, k = R - 0.024; return [cos(a) * k, sin(a) * k]; });
  for (const p of crackle(hexagon, r, () => 0.2)) {
    const [cx, cz] = middle(p), e = 0.04, gx = (deep(cx + e, cz) - deep(cx - e, cz)) / (2 * e), gz = (deep(cx, cz + e) - deep(cx, cz - e)) / (2 * e), y0 = deep(cx, cz), y = (x: number, z: number): number => y0 + (x - cx) * gx + (z - cz) * gz;
    if (split(cx, cz) < 0.02 || ![...p, [cx, cz] as V2, ...p.map(([a, b]): V2 => [(a + cx) / 2, (b + cz) / 2])].some(([x, z]) => y(x, z) > white(x, z) + 0.001)) continue;
    sheets.push({ p, y });
    const f = flat([cx, y0, cz], [-gx, 1, -gz], [0, 0, -1]), ring = [...p].reverse().map(([x, z]) => within(f, [x, y(x, z), z])), inner = inset(ring, () => some(r, 0.0004, 0.003)), old = some(r, 0.04, 0.28);
    const film = (c: Paint, [x, h, z]: V3): Paint => { // a breath of snow lies on it, thicker towards the edge of the drift
      const t = clamp(ease(-0.0065, 0.0005, white(x, z) - h) + 0.45 * ease(0.1, 0.6, noise(x * 10, seed, z * 10)));
      return t < 0.03 ? c : { on: 'glassy', rgb: blend3(c.rgb, snowAt([x, h, z], 0.7).rgb, t), glow: c.glow! * (1 - t), also: ['snow', max(t, c.also?.[1] ?? 0)] };
    };
    ring.forEach((q, i) => { const own = some(r, 0.62, 1); facet(m, [q, around(ring, i + 1), around(inner, i + 1), inner[i]].map(v => onto(f, v)), v => film(ice(own, 0.6), v), f.n); });
    pane(m, f, inner, 0.13, 0.03, (v, own) => { const c = film(ice(old + own * 0.08 + 0.14 * noise(v[0] * 5, seed, v[2] * 5)), v); return { ...c, glow: max(0.053, c.glow ?? 0) }; }, r);
    for (let i = 0; i < 1; i++) { // cracks that go down, not through
      const k = floor(r() * inner.length), q = blendOf(inner[k], around(inner, k + 1), some(r, 0.2, 0.8)), c = middle(inner);
      thread(m, f, inner, q, atan2(c[1] - q[1], c[0] - q[0]) + some(r, -0.6, 0.6), some(r, 0.08, 0.22), some(r, 0.0008, 0.0019), v => film(ice(some(r, 0.72, 0.92), 0.5), v), r, i ? 1 : 2);
    }
    if (r() < 0.55) for (let i = 0, n = 2 + floor(r() * 4), c = middle(inner); i < n; i++) { // gas on its way up: flat white discs, one below the other
      const d = some(r, 0.0035, 0.009), at: V2 = [c[0] + some(r, -0.035, 0.035), c[1] + some(r, -0.035, 0.035)], disc = list(9, (k): V2 => [at[0] + cos((k * PI) / 4.5) * d * some(r, 0.9, 1.1), at[1] + sin((k * PI) / 4.5) * d * some(r, 0.8, 1)]);
      facet(m, disc.map(q => onto(f, q, 0.0005 + i * 0.0001)), v => film(ice(some(r, 0.5, 0.78), 0.5), v), f.n);
    }
  }
  const onIce = (x: number, z: number): number => max(-9, ...sheets.filter(({ p }) => p.every((a, i) => { const b = around(p, i + 1); return (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]) >= 0; })).map(q => q.y(x, z)));
  const ground = (x: number, z: number): number => max(white(x, z), onIce(x, z));

  // ---- the ridge where two plates met
  const line = toward(ridge.way), square = toward(ridge.way + 90);
  for (let i = 0; i < 13; i++) {
    const t = ((i + some(r, 0, 1)) / 13) * 2 - 1, s = r() < 0.5 ? 1 : -1, off = s * some(r, 0.004, 0.06), x = ridge.at[0] + line[0] * t * ridge.long * 0.85 + square[0] * off, z = ridge.at[1] + line[2] * t * ridge.long * 0.85 + square[2] * off;
    if (hexed(x, z) > APOTHEM - 0.09) continue;
    const h = 0.08 * (1 - 0.5 * t * t) * some(r, 0.45, 1.25), w = h * some(r, 0.55, 1);
    plate(m, {
      at: [x, white(x, z) - 0.012, z], face: ridge.way + s * 90 + some(r, -55, 55), lean: some(r, 14, 66), thick: some(r, 0.016, 0.028), cracks: 1, area: 0.12, from: 0.16, to: 0.6, snow: 0.006,
      outline: [[-w, -0.02], [w, -0.02], [w * some(r, 0.8, 1.2), h * 0.6], [w * some(r, -0.3, 0.6), h], [-w * some(r, 0.7, 1.1), h * 0.7]],
    }, r);
  }
  // ---- loose things, and the ridges the wind has drawn
  const strew = (n: number, likes: (x: number, z: number) => number, size: [number, number]): void => {
    for (let i = 0, tries = 0; i < n && tries < n * 60; tries++) {
      const x = some(r, -1, 1) * APOTHEM, z = some(r, -1, 1) * R;
      if (hexed(x, z) > APOTHEM - 0.035 || split(x, z) < 0.012 || r() > likes(x, z)) continue;
      crumb(m, [x, ground(x, z) + 0.0005, z], plus(UP, toward(r() * 360), some(r, 0, 0.5)), some(r, ...size), r);
      i++;
    }
  };
  strew(16, (x, z) => nearRidge(x, z) + 0.02, [0.008, 0.018]);
  strew(14, (x, z) => ease(0.1, 0.4, hypot(x, z)) * ease(0, 0.4, noise(x * 4, seed + 9, z * 4)), [0.005, 0.011]);
  // ---- the snow. While it is being sculpted only the snow counts; afterwards people stand on the ice as well.
  let sculpted = false;
  const chasm = (x: number, y: number, z: number): number => split(x, z) + 0.22 * max(0, 0.02 - y) + 0.004 * noise(x * 20, y * 30, z * 20);
  const body: Shape = {
    b: [0, 0, 0, 1], m: () => {}, d: (x, y, z) => max((y - (sculpted ? ground(x, z) : white(x, z))) * 0.7, hexed(x, z) - APOTHEM + 0.012 + 0.02 * noise(x * 6, y * 6 + seed, z * 6), gap ? -chasm(x, y, z) * 0.8 : -9),
  };
  const finish: NonNullable<Model['finish']> = (p, n, k, open) => {
    sculpted = true;
    const [x, y, z] = p, under = white(x, z) - y;
    if (under > 0.014) { // the sides and the crack: every winter has left a line
      const years = noise(x * 2, y * 52 + 2 * noise(x * 6, 2, z * 6), z * 2), c = ice(0.62 - under * 2.6 + 0.16 * years);
      return lay(k, gap && split(x, z) < 0.03 ? { ...c, glow: 0.05 + 0.5 * under } : c);
    }
    lay(k, snowAt(p, 0.66 + 1.5 * (n[1] - 0.95) + (open - 0.86) * 1.1));
  };
  return grown({ name: `rime_${seed}`, body, bounds: [[-0.9, -0.26, -0.9], [0.9, 0.24, 0.9]], res: 0.0115, tris: 2100, mesh: m, reach: 0.06, finish, wear: 0, walk: true });
}
const blendOf = (a: V2, b: V2, t: number): V2 => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
const tiles: Model[] = [
  floe({ seed: 1, wind: 70, ridge: { at: [-0.1, -0.56], way: 96, long: 0.46 } }),
  floe({ seed: 2, wind: 200, ridge: { at: [0.55, 0.1], way: 8, long: 0.42 }, gap: { at: [-0.36, -0.36], way: 128, long: 0.4 } }),
];

export const models: Model[] = [
  ...tiles, ...slabs, ...blocks, ...walls, pipes(1, 0.58, 9, 0.05), pipes(2, 0.42, 7, -0.04), geyser(1, 0.5, 0.12, 125), geyser(2, 0.34, 0.1, 150), cave(), sleeper(), opened(), ...life,
];
