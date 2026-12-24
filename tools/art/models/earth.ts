// Earth: the site in the Atacama desert, as a model-maker's cutaway. A high plateau with a deep stepped shaft in it, as if the rock had
// been lifted off, and at the bottom the floor on which the gate stands. The front is cut away so that one can look in.
import { blend, box, chiselled, cut, cyl, facets, fbm, field, hex, layered, limb, move, noise, paint, slab, sphere, torus, tube, turn, union, type Shape, type V3 } from '../sdf.ts';
import type { Model } from '../mesher.ts';

const { sin, cos, abs, max, min, hypot, floor, PI, sqrt } = Math;
const sat = (v: number) => max(0, min(1, v)), smooth = (a: number, b: number, v: number) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const WHITE = '#d9dbd6', STEEL = '#59636a', DARK = '#3b434b', ORANGE = '#e0762f', LAMP = '#cfe6ff', AMBER = '#ffb45e';
const P = (s: Shape, c = WHITE, vary = 0.1) => paint(s, 'plaster', c, { vary }), H = (s: Shape, c = STEEL) => paint(s, 'hull', c), C = (s: Shape, c = '#8b8a85') => paint(s, 'concrete', c, { vary: 0.16 });
const lit = (s: Shape, c = AMBER) => paint(s, 'plaster', c, { lamp: 1, vary: 0 }), glow = (s: Shape, c = LAMP, g = 0.7) => paint(s, 'plaster', c, { glow: g, vary: 0 });
const b = (w: number, h: number, d: number, x = 0, y = 0, z = 0, r = 0.006) => move(box(w / 2, h / 2, d / 2, min(r, w / 2.01, h / 2.01, d / 2.01)), x, y + h / 2, z);
const put = (s: Shape, x: number, y: number, z: number, ry = 0) => move(turn(s, 0, ry), x, y, z);

// ---- the shaft --------------------------------------------------------------------------------------------------------------------
/** The floor of the gate chamber, two benches above it, and the plateau. */
export const FLOOR = -0.27, BENCH = [-0.165, -0.055], TOP = 0.135;
const RINGS: [number, number][] = [[0.362, FLOOR], [0.418, BENCH[0]], [0.468, BENCH[1]], [0.51, 0.05]];
/** A place on a circle round the middle: 0 is at the back, 90 to the right. */
const on = (deg: number, r: number, y = 0): V3 => { const a = (deg * PI) / 180; return [sin(a) * r, y, -cos(a) * r]; };
/** Where the lift stands: a slot right down to the floor. */
const LIFT = on(48, 0.435);
/** Lamps that shine on the walls and the floor of the shaft: x, y, z, reach, strength. */
const FLOODS: [number, number, number, number, number][] = [[...on(-24, 0.42, 0.13), 0.36, 0.62], [...on(18, 0.42, 0.13), 0.36, 0.62], [...on(-78, 0.42, 0.13), 0.34, 0.55], [...on(86, 0.42, 0.13), 0.34, 0.55], [-0.27, -0.12, 0.05, 0.3, 0.3], [0.27, -0.12, 0.05, 0.3, 0.3]] as never;
const strata: [number, [number, number, number]][] = [[-0.5, [0.26, 0.18, 0.16]], [-0.24, [0.34, 0.22, 0.19]], [-0.17, [0.46, 0.29, 0.24]], [-0.11, [0.57, 0.40, 0.31]], [-0.085, [0.71, 0.59, 0.48]], [-0.06, [0.48, 0.30, 0.24]], [0.01, [0.40, 0.25, 0.21]], [0.045, [0.63, 0.45, 0.35]], [0.075, [0.50, 0.32, 0.25]], [0.13, [0.58, 0.38, 0.31]], [0.3, [0.65, 0.46, 0.36]]];
const plateau = (): Model => {
  const top = (x: number, z: number) => TOP + 0.022 * fbm(x * 2.1 + 3, 1, z * 2.1, 3) + 0.03 * smooth(0.55, 0.8, hypot(x, z)) * noise(x * 3 + 9, 0, z * 3);
  const low = (x: number, z: number) => -0.2 - 0.04 * smooth(0.6, 0.64, z + 0.02 * noise(x * 7, 2, 0)) + 0.006 * noise(x * 9, 0, z * 9);
  const mass = blend(0.05, move(hex(0.87, 0.36, 0.035), 0, -0.13, 0), limb([0, -0.35, 0], [0, -0.42, 0], 0.5, 0.4));
  const body = chiselled(layered(mass, 0.012, 13, 2), 0.05, 4.2, 4), capped = paint(cutAbove(body, top), 'rock', '#8f4f38', { vary: 0.1 });
  // each bench is a wide drum lifted out of the rock; the front is a wedge that opens towards the viewer. Walls are broken, floors are flat
  const rough = (x: number, y: number, z: number, k: number, f: number) => k * (facets(x * f + 3, y * f * 0.8, z * f) - 0.5) + 0.008 * abs((((y * 21 + 0.5 * noise(x * 2, 0, z * 2)) % 1) + 1) % 1 - 0.5);
  const drums = RINGS.map(([r, y0], i) => field((x, y, z) => max((hypot(x, z) - r - 0.01 + rough(x, y, z, i ? 0.034 : 0.02, 8)) * 0.8, y0 + 0.003 * noise(x * 14, i, z * 14) - y), [0, y0 + 0.5, 0, 0.95]));
  const wedge = field((x, y, z) => max(0.78 * (abs(x) - 0.4 - (z - 0.06) * 0.72 + rough(x, y, z, 0.05, 6)), 0.06 - z, (low(x, z) - y) * 0.95), [0, 0, 0.6, 1.4]);
  const road = field((x, y, z) => max(abs(x + 0.02) - 0.13, 0.2 - z, FLOOR + 0.07 * sat((z - 0.36) / 0.2) - y) * 0.9, [0, 0, 0.5, 0.9]), slot = move(cyl(0.078, 0.5, 0.01), LIFT[0], FLOOR + 0.5, LIFT[2]);
  let s = capped; for (const d of [...drums, wedge, road, slot]) s = cut(s, d, 0.006);
  return {
    name: 'plateau', res: 0.0092, tris: 8600, aoReach: 0.16, wear: 0.9, walk: true, bounds: [[-0.8, -0.56, -0.9], [0.8, 0.22, 0.9]], shape: s,
    finish: ([x, y, z], n, m) => {
      const r = hypot(x, z), q = y + 0.018 * noise(x * 3, 1, z * 3) + 0.03 * x, tint = (R: number, G: number, B: number, t: number) => { m.r += (R - m.r) * t; m.g += (G - m.g) * t; m.b += (B - m.b) * t; }, wear = (i: number, t: number) => { for (let k = 0; k < m.w.length; k++) m.w[k] *= 1 - t; m.w[i] += t; };
      let i = 0; while (i < strata.length - 2 && q > strata[i + 1][0]) i++; const [ya, ca] = strata[i], [yb, cb] = strata[i + 1], t = smooth(0.25, 0.75, (q - ya) / (yb - ya)); tint(ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, ca[2] + (cb[2] - ca[2]) * t, 0.92);
      const vein = smooth(0.02, 0.008, abs(y - 0.02 - 0.22 * (x + 0.12) + 0.03 * noise(x * 9, 0, z * 9))) * smooth(0.1, 0.5, noise(x * 6, y * 6, z * 6) + 0.45); if (n[1] < 0.6 && r < 0.56 && z < 0.1) tint(0.2, 0.56, 0.47, vein * 0.85); // copper, which is what they were digging for
      const flat = smooth(0.62, 0.86, n[1]);
      if (y < FLOOR + 0.012 && r < 0.43) { wear(11, 1); const ring = abs(r - 0.338) < 0.01 ? 1 : 0, seam = (floor((x + 3) / 0.105) + floor((z + 3) / 0.105)) % 2; tint(0.36 + seam * 0.035, 0.38 + seam * 0.035, 0.39 + seam * 0.035, 1); if (ring) tint(0.8, 0.44, 0.2, 0.9); }
      else if (flat > 0) { wear(5, flat * 0.9); const pale = sat(0.5 + fbm(x * 4, 3, z * 4, 3) * 1.3), high = y > 0.09 ? 1 : 0.86; tint((0.58 + 0.13 * pale) * high, (0.4 + 0.13 * pale) * high, (0.3 + 0.12 * pale) * high, flat * 0.9); if (y > 0.09 && abs(hypot(x * 0.96, z + 0.02) - 0.615) < 0.022 && noise(x * 13, 0, z * 13) > -0.55) tint(0.44, 0.32, 0.26, 0.6); if (abs(x + 0.02) < 0.13 && z > 0.3 && z < 0.62) tint(0.47, 0.34, 0.28, 0.6); }
      let g = 0; for (const [a, h, c, reach, k] of FLOODS) { const dx = a - x, dy = h - y, dz = c - z, d = hypot(dx, dy, dz) || 1; if (d < reach) g += k * (1 - d / reach) ** 1.3 * max(0.12, (n[0] * dx + n[1] * dy + n[2] * dz) / d); } if (r < 0.56) m.glow = min(0.34, g);
    },
  };
};
function cutAbove(s: Shape, top: (x: number, z: number) => number): Shape { return { ...s, d: (x, y, z) => max(s.d(x, y, z), (y - top(x, z)) * 0.9) }; }

// ---- what is built in the shaft ---------------------------------------------------------------------------------------------------
/** A flat ring segment between two angles, r0 to r1, `h` thick with its top at y. */
const ring = (a0: number, a1: number, r0: number, r1: number, y: number, h: number): Shape => field((x, py, z) => { const r = hypot(x, z), a = (Math.atan2(x, -z) * 180) / PI, off = max(a0 - a, a - a1) * (PI / 180) * max(0.15, r); return max(r0 - r, r - r1, off, abs(py - y + h / 2) - h / 2) * 0.95; }, [0, y, 0, r1 + 0.05]);
const rail = (a0: number, a1: number, r: number, y: number): Shape => { const h = 0.044, path = (up: number) => field((x, py, z) => { const q = hypot(x, z), a = (Math.atan2(x, -z) * 180) / PI, off = max(a0 - a, a - a1, 0) * (PI / 180) * r; return hypot(q - r, py - y - up, off) - 0.0042; }, [0, y, 0, r + 0.06]), n = Math.round((a1 - a0) / 13); return paint(union(path(h), path(h * 0.5), ...Array.from({ length: n + 1 }, (_, i) => { const p = on(a0 + ((a1 - a0) * i) / n, r, y); return limb(p, [p[0], y + h, p[2]], 0.0042); })), 'plaster', ORANGE, { vary: 0.15 }); };
/** A flight of stairs from one place to another. */
const flight = (a: V3, c: V3, w = 0.02): Shape => { const dx = c[0] - a[0], dz = c[2] - a[2], l = hypot(dx, dz) || 1, nx = (-dz / l) * w, nz = (dx / l) * w, n = 7; return union(H(union(...[-1, 1].map(s => limb([a[0] + nx * s, a[1], a[2] + nz * s], [c[0] + nx * s, c[1], c[2] + nz * s], 0.0048))), DARK), H(union(...Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n; return limb([a[0] + dx * t - nx, a[1] + (c[1] - a[1]) * t, a[2] + dz * t - nz], [a[0] + dx * t + nx, a[1] + (c[1] - a[1]) * t, a[2] + dz * t + nz], 0.0052); })), '#8b959b'), paint(limb([a[0] - nx, a[1] + 0.04, a[2] - nz], [c[0] - nx, c[1] + 0.04, c[2] - nz], 0.0042), 'plaster', ORANGE)); };
const lattice = (w: number, y0: number, y1: number, r = 0.0052): Shape => { const n = Math.max(1, Math.round((y1 - y0) / (w * 1.7))), h = (y1 - y0) / n, c = w / 2, parts: Shape[] = []; for (const [x, z] of [[-c, -c], [c, -c], [c, c], [-c, c]]) parts.push(limb([x, y0, z], [x, y1, z], r)); for (let i = 0; i < n; i++) { const a = y0 + i * h, e = a + h; for (const [p, q] of [[[-c, c], [c, c]], [[c, c], [c, -c]], [[-c, -c], [-c, c]]]) { parts.push(limb([p[0], i % 2 ? e : a, p[1]], [q[0], i % 2 ? a : e, q[1]], r * 0.8), limb([p[0], e, p[1]], [q[0], e, q[1]], r * 0.8)); } } return union(...parts); };
const works = (): Shape => {
  const [lx, , lz] = LIFT, rim = 0.11;
  const lift = move(turn(union(H(lattice(0.088, FLOOR, 0.17), '#8a949a'), P(b(0.07, 0.066, 0.07, 0, -0.045, 0, 0.01)), lit(b(0.046, 0.028, 0.016, 0, -0.018, 0.036, 0.002)), P(b(0.076, 0.012, 0.076, 0, 0.022, 0), ORANGE), P(b(0.112, 0.03, 0.112, 0, 0.165, 0, 0.01)), glow(b(0.05, 0.01, 0.006, 0, FLOOR + 0.085, 0.052, 0.002), '#ff9a4a', 0.5)), 0, -48), lx, 0, lz);
  const floodArm = (deg: number) => { const [x, , z] = on(deg, 0.52, 0), [hx, , hz] = on(deg, 0.425, 0); return union(H(union(limb([x, 0.1, z], [x, 0.21, z], 0.007), limb([x, 0.205, z], [hx, 0.19, hz], 0.0062), limb([x, 0.14, z], [(x + hx) / 2, 0.198, (z + hz) / 2], 0.005)), DARK), move(turn(turn(union(H(box(0.036, 0.022, 0.013, 0.005), STEEL), glow(b(0.06, 0.032, 0.006, 0, -0.016, 0.0135, 0.002))), 52), 0, -deg), hx, 0.182, hz)); };
  // the room from which they watch it: on legs, on the first bench, windows towards the gate
  const cabin = move(turn(union(P(blend(0.01, b(0.17, 0.078, 0.082, 0, 0.018, 0, 0.022), b(0.1, 0.02, 0.06, 0, 0.086, 0, 0.008))), H(union(b(0.176, 0.01, 0.088, 0, 0.014, 0, 0.004), ...[-0.07, 0.07].flatMap(x => [-0.03, 0.03].map(z => limb([x, -0.01, z], [x, 0.02, z], 0.006))), ...[-0.0437, 0, 0.0437].map(x => b(0.006, 0.05, 0.006, x * 1.95, 0.034, 0.042))), DARK), ...[-0.052, 0, 0.052].map(x => lit(b(0.036, 0.03, 0.018, x, 0.046, 0.041, 0.003))), P(b(0.02, 0.05, 0.008, -0.088, 0.024, 0, 0.003), ORANGE), H(limb([0.05, 0.09, -0.02], [0.05, 0.15, -0.02], 0.0045)), glow(move(sphere(0.007), 0.05, 0.153, -0.02), '#ff5a3a', 0.7)), 0, 66), ...on(-66, 0.398, BENCH[0] + 0.006));
  const desk = (x: number, z: number, ry: number, c = '#5fe0d2') => put(union(P(b(0.052, 0.03, 0.026, 0, 0, 0, 0.005), '#aeb4b4'), H(b(0.046, 0.026, 0.008, 0, 0.032, -0.004, 0.003), DARK), glow(b(0.04, 0.02, 0.01, 0, 0.035, -0.01, 0.001), c, 0.45)), x, FLOOR, z, ry);
  const crate = (x: number, z: number, ry: number, y = FLOOR, c = WHITE, k = 1) => put(union(P(b(0.05 * k, 0.034 * k, 0.036 * k, 0, 0, 0, 0.005), c), H(union(...[-0.017, 0.017].map(q => b(0.006, 0.037 * k, 0.039 * k, q * k, -0.001, 0, 0.002))), DARK)), x, y, z, ry);
  const cable = (deg: number, r: number, color: string, end: V3) => paint(tube([on(deg, 0.56, rim + 0.02), on(deg, 0.52, rim + 0.046), on(deg, 0.475, rim + 0.02), on(deg, 0.42, 0.02), on(deg, 0.394, -0.06), on(deg, 0.37, -0.16), on(deg, 0.35, FLOOR + 0.03), on(deg, 0.32, FLOOR + 0.008), end], r, 0.012), 'hull', color);
  const duct = paint(tube([on(-42, 0.56, TOP - 0.03), on(-42, 0.52, TOP + 0.045), on(-42, 0.478, TOP + 0.03), on(-42, 0.468, -0.02), on(-42, 0.425, -0.1), on(-42, 0.352, -0.17), on(-42, 0.348, FLOOR + 0.01)], 0.019, 0.02), 'plaster', '#b9bfbf', { vary: 0.12 });
  const galleries = [[-112, 34], [62, 112]] as const;
  return union(lift, duct, cabin,
    ...galleries.flatMap(([p, q]) => [H(ring(p, q, 0.406, 0.47, BENCH[1] + 0.012, 0.009), STEEL), rail(p + 1, q - 1, 0.411, BENCH[1] + 0.008)]), rail(-110, -90, 0.37, BENCH[0]), rail(-38, 33, 0.37, BENCH[0]), rail(64, 82, 0.37, BENCH[0]),
    flight(on(-86, 0.44, BENCH[1] + 0.01), on(-103, 0.39, BENCH[0] + 0.004)), flight(on(-106, 0.376, BENCH[0]), on(-124, 0.325, FLOOR + 0.004)), flight(on(84, 0.378, BENCH[0]), on(106, 0.325, FLOOR + 0.004)), flight(on(-6, 0.49, 0.06), on(-22, 0.44, BENCH[1] + 0.01)),
    ...[-24, 18, -78, 86].map(floodArm), cable(-8, 0.0085, DARK, [-0.1, FLOOR + 0.008, -0.2]), cable(-1.5, 0.0085, '#4a5259', [-0.02, FLOOR + 0.008, -0.2]), cable(3, 0.0085, '#b35a2a', [0.08, FLOOR + 0.008, -0.2]),
    desk(-0.235, 0.17, 150), desk(-0.175, 0.225, 160, '#ffb45e'), desk(0.24, 0.18, -148), crate(0.285, 0.12, 20), crate(0.31, 0.075, -8, FLOOR, '#c86a32'), crate(0.297, 0.1, 12, FLOOR + 0.035, WHITE, 0.8), crate(-0.3, 0.11, -24, FLOOR, '#8f989a'), crate(0.27, 0.36, 30, -0.2), crate(0.32, 0.33, -12, -0.2, '#c86a32'));
};

// ---- what stands on the plateau ---------------------------------------------------------------------------------------------------
/** A radio telescope. R is the radius of the bowl; it looks up and to the front, `up` degrees above the horizon. */
const dish = (R: number, up: number, o: { yoke: boolean }): Shape => {
  const F = R * 1.9, bowl = field((x, y, z) => { const r = hypot(x, z), h = (r * r) / F; return max((abs(y - h) - 0.0055) * 0.82, r - R); }, [0, R * 0.25, 0, R * 1.15]), at = (r: number, a: number, y = 0): V3 => [sin(a) * r, (r * r) / F + y, cos(a) * r];
  const ribs = union(...Array.from({ length: 8 }, (_, i) => { const a = (i * PI) / 4; return tube([[sin(a) * R * 0.16, -R * 0.13, cos(a) * R * 0.16], at(R * 0.55, a, -R * 0.09), at(R * 0.96, a, -0.004)], [0.0075, 0.006, 0.0045], 0.006); })), lipR = (R * R) / F;
  const head = union(paint(bowl, 'plaster', '#dfe0da', { vary: 0.08 }), H(union(ribs, move(cyl(R * 0.2, R * 0.075, 0.008), 0, -R * 0.1, 0)), STEEL), P(move(torus(R * 0.985, 0.0055), 0, lipR, 0), '#eceae2'), H(union(...[0.5, 2.6, 4.7].map(a => limb(at(R * 0.8, a), [sin(a) * 0.008, F * 0.36, cos(a) * 0.008], 0.0045))), STEEL), P(move(cyl(R * 0.1, R * 0.045, 0.004), 0, F * 0.36, 0), ORANGE), H(move(cyl(R * 0.055, R * 0.12, 0.006), 0, R * 0.1, 0), STEEL), glow(move(sphere(0.0072), 0, F * 0.36 + R * 0.075, 0), '#ff5a3a', 0.8));
  const y = R * (o.yoke ? 1.02 : 1.0), tilt = move(turn(move(head, 0, R * 0.2, 0), 90 - up), 0, y, 0), w = R * 0.42;
  const foot = o.yoke ? union(C(move(cyl(R * 0.62, 0.022, 0.006), 0, 0, 0)), H(move(cyl(R * 0.5, 0.014, 0.005), 0, 0.03, 0), DARK), P(blend(0.012, b(R * 0.86, R * 0.26, R * 0.5, 0, 0.036, -R * 0.05, 0.014)), '#c9ccc7'), lit(b(R * 0.2, R * 0.1, 0.014, -R * 0.2, 0.036 + R * 0.1, R * 0.2, 0.002)), H(union(...[-1, 1].flatMap(s => [limb([s * w, 0.04 + R * 0.2, R * 0.2], [s * w * 0.92, y, 0], 0.0085), limb([s * w, 0.04 + R * 0.2, -R * 0.26], [s * w * 0.92, y, 0], 0.0085), move(turn(cyl(R * 0.1, 0.012, 0.004), 0, 0, 90), s * w * 0.95, y, 0)]), limb([-w, y, 0], [w, y, 0], 0.011)), STEEL))
    : union(C(b(R * 1.1, 0.034, R * 1.1, 0, -0.012, 0, 0.006)), P(blend(0.01, limb([0, 0, 0], [0, y * 0.72, 0], R * 0.2, R * 0.13), b(R * 0.34, R * 0.3, R * 0.34, 0, y - R * 0.24, -R * 0.02, 0.01)), '#c9ccc7'), P(move(cyl(R * 0.205, 0.008, 0.003), 0, y * 0.3, 0), ORANGE), H(b(R * 0.3, R * 0.34, R * 0.22, R * 0.36, 0.018, R * 0.1, 0.005), DARK));
  return union(tilt, foot);
};
const headframe = (): Shape => {
  const T = 0.36, I = '#7d5a48', r = 0.0068, wheel = (x: number) => union(P(move(turn(torus(0.042, 0.0068), 0, 0, 90), x, T + 0.012, 0.045), ORANGE), H(union(move(turn(cyl(0.01, 0.01, 0.003), 0, 0, 90), x, T + 0.012, 0.045), ...[0, 60, 120].map(a => { const q = (a * PI) / 180; return limb([x, T + 0.012 - cos(q) * 0.04, 0.045 - sin(q) * 0.04], [x, T + 0.012 + cos(q) * 0.04, 0.045 + sin(q) * 0.04], 0.0045); })), STEEL));
  const posts = [-1, 1].flatMap(s => [limb([s * 0.062, -0.02, 0.055], [s * 0.04, T, 0.05], r), limb([s * 0.062, -0.02, -0.03], [s * 0.04, T, 0.0], r), limb([s * 0.085, -0.02, -0.2], [s * 0.04, T - 0.03, 0.01], r * 1.15)]), brace: Shape[] = [];
  for (let i = 0; i < 4; i++) { const a = i * 0.088, c = a + 0.088, w = (y: number) => 0.062 - (0.022 * y) / T, f = 0.055 - 0.004 * i; brace.push(limb([-w(a), a, f], [w(c), c, f], 0.0048), limb([w(a), a, f], [-w(c), c, f], 0.0048), limb([-w(c), c, f], [w(c), c, f], 0.0052)); for (const s of [-1, 1]) brace.push(limb([s * w(i % 2 ? c : a), i % 2 ? c : a, f], [s * w(i % 2 ? a : c), i % 2 ? a : c, -0.03 + (0.03 * i) / 4], 0.0048)); }
  const stay = (y: number, t: number) => limb([-0.085 + t * 0.04, y, -0.2 + t * 0.2], [0.085 - t * 0.04, y, -0.2 + t * 0.2], 0.0052), hut = union(P(b(0.13, 0.066, 0.075, 0, -0.012, -0.2, 0.008), '#8a9698'), H(union(...[-2, -1, 0, 1, 2].map(i => b(0.008, 0.006, 0.08, i * 0.026, 0.053, -0.2, 0.002))), STEEL), lit(b(0.028, 0.022, 0.012, -0.03, 0.022, -0.162, 0.002)), H(b(0.024, 0.042, 0.005, 0.03, -0.008, -0.162, 0.002), DARK));
  return union(paint(union(...posts, ...brace, stay(0.12, 0.33), stay(0.225, 0.63), b(0.11, 0.014, 0.075, 0, T - 0.012, 0.03, 0.004)), 'rust', I, { vary: 0.2 }), wheel(-0.018), wheel(0.018), hut, H(union(limb([0, 0.05, -0.19], [0, T + 0.048, 0.02], 0.0045), limb([0, T + 0.012, 0.088], [0, -0.1, 0.09], 0.0045)), DARK), glow(move(sphere(0.0085), 0, T + 0.068, 0.045), '#ff5a3a', 0.8), H(limb([0, T, 0.02], [0, T + 0.062, 0.045], 0.0045)));
};
const windows = (n: number, w: number, y: number, z: number, x0 = 0, on2: (i: number) => boolean = () => true) => union(...Array.from({ length: n }, (_, i) => { const x = x0 + (i - (n - 1) / 2) * w * 1.35, s = b(w, 0.018, 0.014, x, y, z + 0.002, 0.002); return on2(i) ? lit(s) : H(s, '#2e373d'); }));
/** The office that everybody may see: a low concrete building with a composite floor on top and a dish nobody asks about. */
const block1 = (): Shape => union(
  C(blend(0.004, b(0.27, 0.05, 0.13, 0, -0.012, 0, 0.006)), '#97938b'), C(b(0.285, 0.01, 0.145, 0, 0.034, 0, 0.003), '#6e6c68'), windows(5, 0.03, 0.01, 0.063, -0.03, i => i !== 2), P(b(0.026, 0.034, 0.008, 0.102, -0.008, 0.064, 0.002), ORANGE), C(b(0.05, 0.006, 0.032, 0.102, 0.03, 0.078, 0.002), '#6e6c68'),
  P(b(0.15, 0.044, 0.088, -0.046, 0.042, -0.01, 0.014)), H(b(0.154, 0.008, 0.092, -0.046, 0.042, -0.01, 0.003), DARK), lit(b(0.1, 0.015, 0.014, -0.046, 0.06, 0.034, 0.002)), H(union(b(0.03, 0.018, 0.026, 0.072, 0.042, -0.02, 0.003), b(0.022, 0.014, 0.022, 0.108, 0.042, 0.015, 0.003), b(0.04, 0.01, 0.03, -0.07, 0.084, -0.012, 0.003)), '#7d878c'),
  H(union(limb([0.05, 0.04, -0.045], [0.05, 0.155, -0.045], 0.0046), limb([0.034, 0.128, -0.045], [0.066, 0.128, -0.045], 0.0042)), STEEL), glow(move(sphere(0.007), 0.05, 0.158, -0.045), '#ff5a3a', 0.8), move(turn(union(P(field((x, y, z) => { const r = hypot(x, z); return max((abs(y - r * r * 9) - 0.0045) * 0.8, r - 0.026); }, [0, 0.005, 0, 0.032])), H(limb([0, 0, 0], [0, 0.02, 0], 0.0042))), 42, 20), 0.104, 0.072, -0.028), H(limb([0.104, 0.045, -0.032], [0.104, 0.07, -0.03], 0.005)));
/** Where they sleep: two pressure modules side by side on short legs, and what keeps them cool. */
const block2 = (): Shape => { const pod = (z: number, dx: number) => union(P(move(turn(union(cyl(0.041, 0.1, 0.022)), 0, 0, 90), dx, 0.052, z)), H(union(...[-0.064, 0, 0.064].map(x => move(turn(cyl(0.0435, 0.0052, 0.002), 0, 0, 90), dx + x, 0.052, z))), STEEL), H(union(...[-0.07, 0.07].flatMap(x => [-0.024, 0.024].map(q => limb([dx + x, -0.014, z + q * 1.25], [dx + x, 0.03, z + q], 0.006)))), DARK)), front = 0.05;
  return union(pod(front, 0.012), pod(-0.052, -0.012), ...[-0.032, 0.032].flatMap(x => [H(b(0.04, 0.026, 0.014, 0.012 + x, 0.043, front + 0.037, 0.004), DARK), lit(b(0.03, 0.017, 0.012, 0.012 + x, 0.0475, front + 0.044, 0.002))]), lit(move(turn(cyl(0.013, 0.004, 0.001), 0, 0, 90), 0.112, 0.056, front)), P(b(0.052, 0.05, 0.12, -0.03, 0.02, 0, 0.012), '#b7bcbb'), P(b(0.014, 0.046, 0.034, -0.092, 0.018, front, 0.006), ORANGE), H(union(b(0.03, 0.012, 0.034, -0.12, -0.012, front, 0.003), b(0.055, 0.04, 0.04, 0.118, -0.01, -0.055, 0.005), move(cyl(0.013, 0.004, 0.001), 0.118, 0.032, -0.055)), '#7d878c'), H(tube([[0.1, 0.012, -0.03], [0.085, 0.002, 0], [0.09, 0.02, 0.03]], 0.0055, 0.006), DARK)); };
const mast = (): Shape => union(C(b(0.046, 0.024, 0.046, 0, -0.012, 0, 0.004)), H(union(limb([0, 0, 0], [0, 0.29, 0], 0.0075, 0.0056), limb([-0.034, 0.285, 0], [0.034, 0.285, 0], 0.0055), limb([-0.034, 0.253, 0], [0.034, 0.253, 0], 0.0055)), STEEL), ...[[-0.024, 0.287], [0.024, 0.287], [-0.024, 0.255], [0.024, 0.255]].map(([x, y]) => move(turn(union(H(box(0.02, 0.013, 0.009, 0.003), DARK), glow(b(0.034, 0.02, 0.005, 0, -0.01, 0.01, 0.001))), 26), x, y, 0.009)), P(b(0.02, 0.03, 0.014, 0, 0.04, 0.009, 0.003), ORANGE));
/** A six-wheeled carrier with a crate that is heavier than it looks. Faces +z. */
const truck = (): Shape => { const w = (x: number, z: number) => union(H(move(turn(cyl(0.0165, 0.0085, 0.004), 0, 0, 90), x, 0.0165, z), '#2d3337'), P(move(turn(cyl(0.007, 0.0095, 0.002), 0, 0, 90), x, 0.0165, z), '#aeb4b4'));
  return union(...[-0.03, 0.03].flatMap(x => [w(x, 0.055), w(x, -0.018), w(x, -0.056)]), H(b(0.05, 0.014, 0.158, 0, 0.018, 0, 0.004), DARK), P(cut(blend(0.006, b(0.062, 0.046, 0.044, 0, 0.026, 0.056, 0.011), b(0.056, 0.024, 0.02, 0, 0.026, 0.076, 0.007)), move(turn(box(0.05, 0.02, 0.012, 0.002), 24), 0, 0.074, 0.088), 0.003)), H(b(0.05, 0.018, 0.006, 0, 0.048, 0.0735, 0.002), '#26323a'), H(union(...[-1, 1].map(s => b(0.005, 0.015, 0.022, s * 0.0305, 0.048, 0.056, 0.002))), '#26323a'), P(b(0.064, 0.007, 0.046, 0, 0.034, 0.055, 0.003), ORANGE),
    lit(union(...[-0.019, 0.019].map(x => b(0.012, 0.008, 0.005, x, 0.031, 0.0855, 0.001))), '#ffe0b0'), P(b(0.056, 0.04, 0.086, 0, 0.034, -0.03, 0.005), '#aab1af'), H(union(...[-0.056, -0.03, -0.004].map(z => b(0.06, 0.043, 0.007, 0, 0.033, z, 0.002))), STEEL), glow(b(0.02, 0.005, 0.008, 0, 0.072, 0.052, 0.001), '#ff9a3c', 0.7)); };

/** A block that broke along its layers. */
const slabRock = (hx: number, hy: number, hz: number, seed: number): Shape => paint(chiselled(layered(move(turn(box(hx, hy, hz, 0.008), 3, seed * 40, 4), 0, hy * 0.7, 0), hx * 0.12, 1.1 / hy, seed), hx * 0.36, 0.5 / hx, seed), 'rock', '#94614b', { vary: 0.14 });
const dusty = (upTo: number): NonNullable<Model['finish']> => ([x, y, z], n, m, ao) => { if (m.lamp > 0.1 || m.glow > 0.3) return; const t = sat(0.62 * smooth(upTo, 0, y) + 0.3 * smooth(0.7, 1, n[1]) + 0.35 * noise(x * 16, y * 16, z * 16) + (0.7 - ao) * 0.3) * 0.62; m.r += (0.66 - m.r) * t; m.g += (0.44 - m.g) * t; m.b += (0.31 - m.b) * t; };
const base = { aoReach: 0.05, wear: 0.8 };
export const models: Model[] = [
  plateau(),
  { name: 'shaft_works', shape: works(), res: 0.0052, tris: 8600, aoReach: 0.05, wear: 0.7, bounds: [[-0.56, -0.29, -0.6], [0.56, 0.25, 0.5]], finish: ([x, y, z], n, m) => { if (m.lamp > 0.1 || m.glow > 0.3) return; const t = sat(0.25 + 0.5 * noise(x * 14, y * 14, z * 14)) * 0.4 * smooth(-0.2, 0.9, n[1]); m.r += (0.6 - m.r) * t; m.g += (0.42 - m.g) * t; m.b += (0.31 - m.b) * t; } },
  { name: 'dish_1', shape: dish(0.165, 52, { yoke: true }), res: 0.0046, tris: 2600, ...base, finish: dusty(0.06) },
  { name: 'dish_2', shape: dish(0.1, 60, { yoke: false }), res: 0.0038, tris: 1500, ...base, finish: dusty(0.05) },
  { name: 'headframe', shape: headframe(), res: 0.0045, tris: 2600, ...base, bounds: [[-0.12, -0.1, -0.25], [0.12, 0.46, 0.11]], finish: dusty(0.07) },
  { name: 'site_block_1', shape: block1(), res: 0.0036, tris: 1900, ...base, finish: dusty(0.03) },
  { name: 'site_block_2', shape: block2(), res: 0.0036, tris: 1800, ...base, finish: dusty(0.03) },
  { name: 'floodlight', shape: mast(), res: 0.0034, tris: 520, ...base, finish: dusty(0.05) },
  { name: 'site_truck', shape: truck(), res: 0.003, tris: 1300, ...base, finish: dusty(0.03) },
  ...[1, 2].map((n): Model => ({ name: `desert_rock_${n}`, res: 0.0075, tris: 380, aoReach: 0.08, wear: 1.1, bounds: [[-0.2, -0.08, -0.17], [0.24, 0.24, 0.17]], shape: n === 1 ? union(slabRock(0.1, 0.075, 0.07, 1), move(turn(slabRock(0.05, 0.035, 0.045, 5), 0, 40, 8), 0.13, -0.01, 0.05), move(slabRock(0.028, 0.02, 0.03, 8), -0.12, -0.02, 0.07)) : union(slabRock(0.12, 0.05, 0.09, 3), move(turn(slabRock(0.085, 0.045, 0.065, 6), 0, 25, -6), -0.025, 0.055, -0.01), move(turn(slabRock(0.04, 0.03, 0.035, 9), 0, 70, 0), 0.16, -0.02, 0.04)), caps: [{ surface: 'sand', color: '#b08a6c', from: 0.7, to: 0.95, ragged: 0.25 }], finish: ([x, y], _n, m) => { const t = 0.5 + 0.5 * sin(y * 62 + x * 5); m.r *= 0.86 + 0.2 * t; m.g *= 0.84 + 0.18 * t; m.b *= 0.84 + 0.14 * t; } })),
];
void [slab, sqrt];
