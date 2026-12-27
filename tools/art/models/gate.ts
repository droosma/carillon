// The gate: a wheel of the Unsigned. Seven curved blades of near-black alloy, each one laid over the tail of the next, round a circle of
// water. A line of light runs along every blade, with a slim light in the middle: one for each symbol of an address.
import { blend, box, chiselled, cut, cyl, ellipsoid, fbm, field, limb, move, noise, paint, slab, sphere, tinted, tube, turn, union, type Mat, type Shape } from '../sdf.ts';
import type { Model } from '../mesher.ts';
import { BLADES, bladeAt, edges, OPENING, REACH } from '../../../src/view/gate-shape.ts';

const { abs, max, min, hypot, exp, floor, cos, sin, PI } = Math;
const sat = (v: number) => max(0, min(1, v)), smooth = (a: number, b: number, v: number) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---- the wheel --------------------------------------------------------------------------------------------------------------------
export interface Cast { /** Fatter lines, fewer ridges: for the small ones. */ plain?: boolean; line: number; /** The lines and the lights hang free, this far above the metal. Nobody knows what holds them. */ gap: number; cell: number; /** Light on the front only: the back of this one is never seen. */ front?: boolean; /** No lines and no lights: a dead one. */ dark?: boolean }
const TAU = PI * 2, wrap = (a: number) => a - TAU * floor(a / TAU + 0.5);
/** Where a point is on one blade: how far along it (0 tail, 1 tip), how far across (-1 inside, 1 outside), and its measures there. */
interface At { t: number; over: number; u: number; mid: number; half: number; deep: number; z: number }
const on = (k: number, x: number, y: number): At => {
  const r = hypot(x, y - OPENING.y), f = -wrap(Math.atan2(y - OPENING.y, x) - bladeAt(k)), t = sat((f + REACH) / (2 * REACH)), [a, b] = edges(t), mid = (a + b) / 2, half = (b - a) / 2;
  return { t, over: max(0, abs(f) - REACH) * r, u: (r - mid) / half, mid, half, deep: 0.024 + 0.036 * sin(PI * t ** 0.9), z: -0.034 + 0.068 * t };
};
/** Half the thickness of a blade at a point: domed, with a keel along the middle and a groove for the line of light. */
const swell = (a: At, plain?: boolean) => { const s = min(1, abs(a.u)); return a.deep * (1 - 0.5 * s ** 2.6) + (plain ? 0.004 : 0.011) * (1 - smooth(0, 0.42, s)) * sin(PI * a.t) - 0.006 * exp(-(((a.u + 0.58) / 0.16) ** 2)); };
const LANE = -0.58, ALL = Array.from({ length: BLADES }, (_, k) => k), LONG = 2 * REACH * OPENING.r;
const ball: [number, number, number, number] = [0, OPENING.y, 0, 0.62];
/** The wheel, or some of its blades, or a piece of one: from and to run along a blade, 0 to 1, and `rough` tears the ends. */
export function wheel(o: Cast, blades = ALL, from = -1, to = 2, rough = 0): Shape {
  const ends = (a: At, x: number, y: number, z: number) => { const j = rough * (noise(x * 40, y * 40, z * 40) + 0.5 * noise(x * 90, y * 90, z * 90)); return max((from - a.t) * LONG + j, (a.t - to) * LONG + j); };
  const metal = field((x, y, z) => { let d = 1e9; for (const k of blades) { const a = on(k, x, y), r = 0.01, p = (abs(a.u) - 1) * a.half + r, q = abs(z - a.z) - swell(a, o.plain) + r, e = min(max(p, q), 0) + hypot(max(p, 0), max(q, 0), a.over) - r; d = min(d, max(e, ends(a, x, y, z))); } return d * 0.72; }, ball);
  const line = field((x, y, z) => { let d = 1e9; for (const k of blades) { const a = on(k, x, y), h = swell(a, o.plain), side = z - a.z; d = min(d, max(hypot((a.u - LANE) * a.half, abs(side) - h - o.line - o.gap) - o.line * (0.55 + 0.45 * sin(PI * a.t)), a.over > 0 ? a.over : -1, (abs(a.t - 0.5) - 0.46) * 0.7, o.front ? -side : -1, ends(a, x, y, z))); } return d * 0.8; }, ball);
  const lens = (deep: boolean) => field((x, y, z) => { let d = 1e9; for (const k of blades) { const a = on(k, x, y), n = deep ? o.cell * 1.75 : o.cell, L = o.cell * (deep ? 5.4 : 4.1), side = z - a.z, e = hypot(((a.t - 0.5) * 2 * REACH * a.mid) / L, (a.u * a.half) / n, (abs(side) - swell(a, o.plain) - (deep ? 0.006 : o.gap + o.cell * 0.6)) / (o.cell * 0.85)); d = min(d, o.front && side < 0 ? 1 : max((e - 1) * n * 0.6, ends(a, x, y, z))); } return d; }, ball);
  const alloy = (s: Shape) => paint(s, 'bronze', '#6a7871', { vary: 0.15 });
  if (o.dark) return alloy(metal);
  return union(alloy(cut(metal, lens(true), 0.008)), paint(line, 'plaster', '#5fe0d2', { glow: 0.5, vary: 0 }), paint(lens(false), 'plaster', '#a4f5e8', { glow: 0.62, vary: 0 }));
}
/** Green in the creases, copper where hands and centuries have rubbed it. */
const sheen = (lift = 1) => ([x, y, z]: [number, number, number], n: [number, number, number], m: Mat, ao: number, edge: number) => {
  if (m.glow > 0.3 || m.lamp > 0.1 || m.w[15] < 0.5) return; const cloud = noise(x * 5, y * 3.2, z * 5 + 4), green = sat((0.9 - ao) * 1.5 + 0.35 * cloud), copper = sat(max(0, edge) * 0.9 + 0.35 * cloud - 0.05 + n[1] * 0.12), mix = (r: number, g: number, b: number, t: number) => { m.r += (r - m.r) * t; m.g += (g - m.g) * t; m.b += (b - m.b) * t; };
  mix(0.2, 0.46, 0.41, green * 0.85); mix(0.6, 0.43, 0.33, copper * 0.5); m.w[15] = 0.62; m.w[11] = 0.38; m.r *= lift; m.g *= lift; m.b *= lift;
};

// ---- what we put round it ---------------------------------------------------------------------------------------------------------
const ORANGE = '#e0762f', plate = (w: number, d: number, c: number, hy: number, r = 0.01): Shape => turn(slab([[w, -d + c], [w, d - c], [w - c, d], [-w + c, d], [-w, d - c], [-w, -d + c], [-w + c, -d], [w - c, -d]], hy, r), 90);
const deck = (): Shape => {
  const top = move(plate(0.77, 0.235, 0.09, 0.06), 0, -0.06, 0), step = move(plate(0.66, 0.2, 0.08, 0.034), 0, -0.083, 0.165), grooves = union(...[-1, 1].map(k => move(box(0.3, 0.02, 0.05, 0.004), 0, 0.012, 0.115 * k)), move(box(0.3, 0.02, 0.028, 0.004), 0, 0.012, 0));
  const dark = paint(cut(top, grooves, 0.004), 'concrete', '#6a7479', { vary: 0.16 }), low = paint(step, 'concrete', '#7c868a');
  // two cradles that hold its foot, or that make somebody feel better
  const clamp = (s: number) => union(paint(blend(0.012, move(turn(box(0.05, 0.085, 0.1, 0.016), 0, 0, s * 24), s * 0.37, 0.035, 0), move(box(0.075, 0.022, 0.135, 0.008), s * 0.41, 0.012, 0)), 'concrete', '#7d868b'), paint(union(...[-0.07, 0.07].map(z => move(turn(box(0.036, 0.013, 0.018, 0.004), 0, 0, s * 24), s * 0.338, 0.117, z))), 'plaster', ORANGE));
  return union(dark, low, clamp(1), clamp(-1), paint(union(...[-0.4, 0.4].map(x => move(box(0.05, 0.006, 0.006, 0.002), x, -0.05, 0.363))), 'plaster', ORANGE));
};
/** A work light on a tripod, aimed at the wheel. */
const flood = (x: number, z: number, ry: number): Shape => {
  const top: [number, number, number] = [0, 0.2, 0], leg = (a: number) => limb(top, [Math.sin(a) * 0.075, -0.004, cos(a) * 0.075], 0.0075, 0.0085);
  const head = move(turn(union(paint(box(0.052, 0.034, 0.018, 0.007), 'hull', '#4a545c'), paint(move(box(0.043, 0.026, 0.006, 0.003), 0, 0, 0.0165), 'plaster', '#cfe6ff', { glow: 0.75, vary: 0 }), paint(move(box(0.056, 0.008, 0.012, 0.003), 0, 0.034, -0.002), 'plaster', ORANGE)), -14), 0, 0.325, 0);
  return move(turn(union(paint(union(leg(0.4), leg(2.5), leg(4.6), limb([0, 0.18, 0], [0, 0.31, 0], 0.0085)), 'hull', '#6a747b'), head), 0, ry), x, 0, z);
};
const hose = (pts: [number, number, number][], r = 0.0095, color = '#2f363b') => paint(tube(pts, r, 0.01), 'hull', color);

/** Broken rock, flat-sided and dark. */
const shard = (r: number, seed: number, color = '#6f6a66'): Shape => paint(chiselled(turn(box(r, r * 0.62, r * 0.8, r * 0.12), seed * 31, seed * 67, seed * 19), r * 0.5, 0.9 / r, seed), 'slate', color, { vary: 0.22 });

/** One blade of the wheel, or a piece of one, upright in the XY plane round the middle of the wheel. */
const blade = (c: Cast, from = -1, to = 2, rough = 0): Shape => move(wheel(c, [0], from, to, rough), 0, -OPENING.y, 0);
/** The call blade: standing on its tail, tip up, leaning towards a gate on its +x side. */
const call = (c: Cast, from = -1, to = 2, rough = 0): Shape => turn(move(turn(blade(c, from, to, rough), 0, 0, 90), 0.38, 0.17, 0), 0, 0, -9);
/** Rock that was broken up to set it in the ground. */
const footing = (): Shape => union(...([[-0.055, 0.06, 0.044], [0.05, 0.064, 0.038], [0.088, -0.012, 0.034], [0.028, -0.064, 0.042], [-0.07, -0.042, 0.034]] as const).map(([x, z, r], i) => move(shard(r, i + 11), x, 0, z)));

const big: Cast = { line: 0.0055, gap: 0.011, cell: 0.0125 }, small: Cast = { plain: true, line: 0.0088, gap: 0.012, cell: 0.0175 }, sky: Cast = { plain: true, line: 0.012, gap: 0.013, cell: 0.021, front: true };
export const models: Model[] = [
  {
    name: 'gate', res: 0.005, tris: 11100, aoReach: 0.05, wear: 1.1, bounds: [[-0.8, -0.125, -0.25], [0.8, 0.97, 0.38]],
    shape: union(wheel(big), deck(), flood(-0.66, 0.16, 36), flood(0.66, 0.16, -36), hose([[-0.7, 0.008, -0.13], [-0.6, 0.012, -0.17], [-0.4, 0.01, -0.19], [-0.1, 0.01, -0.2], [0.3, 0.01, -0.19], [0.62, 0.012, -0.15]]), hose([[-0.7, 0.008, 0.02], [-0.74, 0.006, 0.09], [-0.69, 0.008, 0.15]], 0.008, ORANGE)),
    finish: sheen(),
  },
  { // on a map tile, the size of a thumb: the same dark wheel and bright lines
    name: 'gate_small', res: 0.0072, tris: 2400, aoReach: 0.05, wear: 1.1, bounds: [[-0.72, -0.12, -0.24], [0.72, 0.97, 0.3]],
    shape: union(wheel(small), paint(move(plate(0.69, 0.2, 0.09, 0.05, 0.004), 0, -0.05, 0), 'concrete', '#6a7479'), paint(move(box(0.5, 0.03, 0.14, 0.008), 0, -0.082, 0.13), 'concrete', '#7c868a')),
    finish: sheen(1.12),
  },
  { // on a planet of the star map
    name: 'gate_orbit', res: 0.0085, tris: 1800, aoReach: 0.05, wear: 1.1, bounds: [[-0.58, -0.16, -0.16], [0.58, 0.98, 0.16]],
    shape: wheel(sky), finish: sheen(1.18),
  },
  { // one blade on its own, set upright in broken rock
    name: 'call_blade', res: 0.006, tris: 1000, aoReach: 0.05, wear: 1.1, bounds: [[-0.16, -0.12, -0.14], [0.26, 0.5, 0.15]],
    shape: union(call(small), footing()), finish: sheen(1.12),
  },
  { // the same, broken through and dead: the upper part lies where it fell
    name: 'call_blade_out', res: 0.006, tris: 1000, aoReach: 0.05, wear: 1.1, bounds: [[-0.16, -0.12, -0.18], [0.5, 0.36, 0.3]],
    shape: union(call({ ...small, dark: true }, -1, 0.56, 0.018), footing(), move(turn(turn(move(blade({ ...small, dark: true }, 0.6, 2, 0.018), -0.15, -0.43, 0), -74), 0, -28), 0.24, 0.018, 0.12)),
    finish: sheen(1.12),
  },
  { // rock that came off it when it was dug out, and two splinters of something that is not rock
    name: 'gate_rubble', res: 0.014, tris: 700, aoReach: 0.12,
    shape: union(...[0, 1, 2, 3, 4, 5, 6].map(i => move(shard(0.035 + ((i * 5) % 4) * 0.014, i + 3), -0.8 + i * 0.27 + (i % 2) * 0.05, -0.035, 0.3 + ((i * 3) % 4) * 0.05)), ...[[-0.42, 0.34, 20], [0.5, 0.42, -35]].map(([x, z, a]) => paint(move(turn(tube([[-0.09, -0.02, 0], [-0.02, 0.035, 0], [0.06, 0.04, 0.02], [0.11, 0.01, 0.04]], [0.012, 0.024, 0.02, 0.008], 0.03), 0, a), x, -0.03, z), 'bronze', '#6a7871'))),
  },
];
void [cyl, ellipsoid, fbm, sphere, tinted];
