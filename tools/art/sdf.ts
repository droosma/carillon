// Sculpting kit. A shape is a distance function (negative inside) plus a material function.
// Build models by combining shapes; the mesher turns the result into a smooth, bevelled mesh.
// Units: one hex tile is about 1 unit from centre to corner. Y is up.

import { SURFACES, type Surface } from './surfaces.ts';

export type V3 = [number, number, number];

/** What the surface is made of at one point. */
export interface Mat {
  r: number; g: number; b: number;      // tint, sRGB 0..1. This is the colour you get; textures only add detail.
  w: Float64Array;                      // weight per surface in SURFACES
  glow: number;                         // always-on light, 0..1
  lamp: number;                         // light that comes on at night, 0..1
  sway: number;                         // moves in the wind, 0..1
  slot: number;                         // 0 = none, 1..7 = recolourable part (see SLOTS)
}
/** Recolourable parts, set per object at runtime. Paint these near-white. */
export const SLOTS = { none: 0, skin: 1, hair: 2, coat: 3, trim: 4, flag: 5 } as const;

export interface Shape {
  d(x: number, y: number, z: number): number;
  m(x: number, y: number, z: number, o: Mat): void;
  b: [number, number, number, number];  // bounding sphere: centre and radius
}

export const newMat = (): Mat => ({ r: 0.7, g: 0.7, b: 0.7, w: new Float64Array(SURFACES.length), glow: 0, lamp: 0, sway: 0, slot: 0 });
const plain = (_x: number, _y: number, _z: number, o: Mat) => { o.r = o.g = o.b = 0.7; o.w.fill(0); o.w[0] = 1; o.glow = o.lamp = o.sway = o.slot = 0; };
const { sqrt, abs, min, max, sin, cos, PI, hypot, floor } = Math;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const mk = (d: Shape['d'], b: Shape['b'], m: Shape['m'] = plain): Shape => ({ d, m, b });

/** Make a shape from your own distance function. b is a bounding sphere. */
export const field = (d: Shape['d'], b: Shape['b']): Shape => mk(d, b);
export { polyDist };

// ---- primitives (all centred on the origin unless they take points) --------------------------------------
export const sphere = (r: number): Shape => mk((x, y, z) => sqrt(x * x + y * y + z * z) - r, [0, 0, 0, r]);
export const ellipsoid = (rx: number, ry: number, rz: number): Shape => mk((x, y, z) => {
  const k0 = hypot(x / rx, y / ry, z / rz), k1 = hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return k1 < 1e-9 ? -min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
}, [0, 0, 0, max(rx, ry, rz)]);
/** Box by half sizes, with rounded edges. */
export const box = (hx: number, hy: number, hz: number, round = 0.02): Shape => mk((x, y, z) => {
  const a = abs(x) - hx + round, b = abs(y) - hy + round, c = abs(z) - hz + round;
  return hypot(max(a, 0), max(b, 0), max(c, 0)) + min(max(a, b, c), 0) - round;
}, [0, 0, 0, hypot(hx, hy, hz)]);
/** Upright cylinder, half height hy. */
export const cyl = (r: number, hy: number, round = 0.02): Shape => mk((x, y, z) => {
  const a = sqrt(x * x + z * z) - r + round, b = abs(y) - hy + round;
  return min(max(a, b), 0) + hypot(max(a, 0), max(b, 0)) - round;
}, [0, 0, 0, hypot(r, hy)]);
/** Upright hexagonal prism, corner radius r, half height hy. Flat sides face +x-ish; corners point along z. */
export const hex = (r: number, hy: number, round = 0.03): Shape => mk((x, y, z) => {
  const ax = abs(x), az = abs(z), ap = r * 0.8660254;
  const a = max(ax * 0.5 * 1 + az * 0.8660254, ax) - ap + round, b = abs(y) - hy + round;
  return min(max(a, b), 0) + hypot(max(a, 0), max(b, 0)) - round;
}, [0, 0, 0, hypot(r, hy)]);
/** Thick line from a to b, radius ra at a and rb at b. */
export const limb = (a: V3, b: V3, ra: number, rb = ra): Shape => {
  const [ax, ay, az] = a, bx = b[0] - ax, by = b[1] - ay, bz = b[2] - az, l2 = bx * bx + by * by + bz * bz || 1e-9;
  return mk((x, y, z) => {
    const px = x - ax, py = y - ay, pz = z - az, h = clamp((px * bx + py * by + pz * bz) / l2, 0, 1);
    return hypot(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h);
  }, [ax + bx / 2, ay + by / 2, az + bz / 2, sqrt(l2) / 2 + max(ra, rb)]);
};
/** Smooth tube through points; radii interpolate. */
export const tube = (pts: V3[], radii: number | number[], k = 0.03): Shape => {
  const R = (i: number) => (typeof radii === 'number' ? radii : radii[min(i, radii.length - 1)]);
  return blend(k, ...pts.slice(1).map((p, i) => limb(pts[i], p, R(i), R(i + 1))));
};
/** Cone standing on y=0, base radius r, height h, tip radius t. */
export const cone = (r: number, h: number, t = 0.01): Shape => limb([0, r * 0.6, 0], [0, h - t, 0], r, t);
export const torus = (R: number, r: number): Shape => mk((x, y, z) => hypot(sqrt(x * x + z * z) - R, y) - r, [0, 0, 0, R + r]);
/** Solid of revolution from a profile of [radius, height] points, straight between points. */
export const lathe = (profile: [number, number][], round = 0.01): Shape => {
  const pts: [number, number][] = [[0, profile[0][1]], ...profile, [0, profile[profile.length - 1][1]]];
  let R = 0, lo = 1e9, hi = -1e9; for (const [r, h] of pts) { R = max(R, r); lo = min(lo, h); hi = max(hi, h); }
  return mk((x, y, z) => polyDist(sqrt(x * x + z * z), y, pts) - round, [0, (lo + hi) / 2, 0, hypot(R, (hi - lo) / 2) + round]);
};
/** Extrude a closed 2D outline in the XY plane, half depth hz. */
export const slab = (outline: [number, number][], hz: number, round = 0.015): Shape => {
  let r = 0; for (const [a, b] of outline) r = max(r, hypot(a, b));
  return mk((x, y, z) => {
    const a = polyDist(x, y, outline) + round, b = abs(z) - hz + round;
    return min(max(a, b), 0) + hypot(max(a, 0), max(b, 0)) - round;
  }, [0, 0, 0, hypot(r, hz)]);
};
function polyDist(px: number, py: number, v: [number, number][]): number {
  let d = (px - v[0][0]) ** 2 + (py - v[0][1]) ** 2, s = 1;
  for (let i = 0, j = v.length - 1; i < v.length; j = i, i++) {
    const ex = v[j][0] - v[i][0], ey = v[j][1] - v[i][1], wx = px - v[i][0], wy = py - v[i][1];
    const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-12), 0, 1), bx = wx - ex * t, by = wy - ey * t;
    d = min(d, bx * bx + by * by);
    const c1 = py >= v[i][1], c2 = py < v[j][1], c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * sqrt(d);
}
/** Everything below height y. */
export const floorAt = (y: number, R = 4): Shape => mk((_x, py) => py - y, [0, y, 0, R]);

// ---- combining -------------------------------------------------------------------------------------------
const hull = (s: Shape[]): Shape['b'] => {
  let cx = 0, cy = 0, cz = 0; for (const { b } of s) { cx += b[0]; cy += b[1]; cz += b[2]; }
  cx /= s.length; cy /= s.length; cz /= s.length;
  let r = 0; for (const { b } of s) r = max(r, hypot(b[0] - cx, b[1] - cy, b[2] - cz) + b[3]);
  return [cx, cy, cz, r];
};
const near = (s: Shape, x: number, y: number, z: number) => hypot(x - s.b[0], y - s.b[1], z - s.b[2]) - s.b[3];
export const union = (...s: Shape[]): Shape => mk((x, y, z) => {
  let d = 1e9; for (const c of s) { if (near(c, x, y, z) < d) { const e = c.d(x, y, z); if (e < d) d = e; } } return d;
}, hull(s), (x, y, z, o) => { let d = 1e9, w = s[0]; for (const c of s) { const e = c.d(x, y, z); if (e < d) { d = e; w = c; } } w.m(x, y, z, o); });
const lerpMat = (a: Mat, b: Mat, t: number) => {
  a.r += (b.r - a.r) * t; a.g += (b.g - a.g) * t; a.b += (b.b - a.b) * t; a.glow += (b.glow - a.glow) * t;
  a.lamp += (b.lamp - a.lamp) * t; a.sway += (b.sway - a.sway) * t; if (t > 0.5) a.slot = b.slot;
  for (let i = 0; i < a.w.length; i++) a.w[i] += (b.w[i] - a.w[i]) * t;
};
/** Union that melts shapes together over distance k, like pushed clay. Colours melt too. */
export const blend = (k: number, ...s: Shape[]): Shape => {
  if (s.length === 1) return s[0];
  const b = hull(s);
  return mk((x, y, z) => {
    let d = 1e9;
    for (const c of s) {
      if (near(c, x, y, z) > d + k) continue;
      const e = c.d(x, y, z), h = max(k - abs(d - e), 0) / k; d = min(d, e) - h * h * k * 0.25;
    } return d;
  }, [b[0], b[1], b[2], b[3] + k * 0.25], (x, y, z, o) => {
    let d = 1e9; const t = newMat();
    for (const c of s) {
      const e = c.d(x, y, z);
      if (d > 1e8) { c.m(x, y, z, o); d = e; continue; }
      const h = clamp(0.5 + (0.5 * (d - e)) / k, 0, 1);
      if (h > 0) { c.m(x, y, z, t); lerpMat(o, t, h); }
      const q = max(k - abs(d - e), 0) / k; d = min(d, e) - q * q * k * 0.25;
    }
  });
};
/** a with b carved out. k softens the rim. */
export const cut = (a: Shape, b: Shape, k = 0.01): Shape => mk((x, y, z) => {
  const p = a.d(x, y, z); if (near(b, x, y, z) > -p + k && near(b, x, y, z) > k) return p;
  const q = -b.d(x, y, z), h = max(k - abs(p - q), 0) / k; return max(p, q) + h * h * k * 0.25;
}, a.b, a.m);
/** Only where both are. Keeps the look of a. */
export const clip = (a: Shape, b: Shape, k = 0.01): Shape => mk((x, y, z) => {
  const p = a.d(x, y, z), q = b.d(x, y, z), h = max(k - abs(p - q), 0) / k; return max(p, q) + h * h * k * 0.25;
}, a.b[3] < b.b[3] ? a.b : b.b, a.m);
export const inflate = (s: Shape, r: number): Shape => mk((x, y, z) => s.d(x, y, z) - r, [s.b[0], s.b[1], s.b[2], s.b[3] + r], s.m);
export const shell = (s: Shape, t: number): Shape => mk((x, y, z) => abs(s.d(x, y, z)) - t, [s.b[0], s.b[1], s.b[2], s.b[3] + t], s.m);

// ---- placing ---------------------------------------------------------------------------------------------
export const move = (s: Shape, tx: number, ty: number, tz: number): Shape =>
  mk((x, y, z) => s.d(x - tx, y - ty, z - tz), [s.b[0] + tx, s.b[1] + ty, s.b[2] + tz, s.b[3]], (x, y, z, o) => s.m(x - tx, y - ty, z - tz, o));
/** Rotate in degrees, applied X then Y then Z. */
export const turn = (s: Shape, ax: number, ay = 0, az = 0): Shape => {
  const [a, b, c] = [ax, ay, az].map(v => (v * PI) / 180), ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b), cc = cos(c), sc = sin(c);
  const m = [cb * cc, cc * sa * sb - ca * sc, sa * sc + ca * cc * sb, cb * sc, ca * cc + sa * sb * sc, ca * sb * sc - cc * sa, -sb, cb * sa, ca * cb];
  const inv = (f: (x: number, y: number, z: number, o: any) => any) => (x: number, y: number, z: number, o?: any) =>
    f(m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z, o);
  const [bx, by, bz, r] = s.b;
  return mk(inv(s.d) as Shape['d'], [m[0] * bx + m[1] * by + m[2] * bz, m[3] * bx + m[4] * by + m[5] * bz, m[6] * bx + m[7] * by + m[8] * bz, r], inv(s.m) as Shape['m']);
};
export const grow = (s: Shape, k: number): Shape => mk((x, y, z) => s.d(x / k, y / k, z / k) * k, s.b.map(v => v * k) as Shape['b'], (x, y, z, o) => s.m(x / k, y / k, z / k, o));
/** Uneven scale. Slightly inexact distances, fine up to about 2:1. */
export const stretch = (s: Shape, sx: number, sy: number, sz: number): Shape => {
  const k = min(sx, sy, sz), K = max(sx, sy, sz);
  return mk((x, y, z) => s.d(x / sx, y / sy, z / sz) * k, [s.b[0] * sx, s.b[1] * sy, s.b[2] * sz, s.b[3] * K], (x, y, z, o) => s.m(x / sx, y / sy, z / sz, o));
};
/** Mirror the +x half onto -x. Build only the right side. */
export const mirror = (s: Shape): Shape => mk((x, y, z) => s.d(abs(x), y, z), [0, s.b[1], s.b[2], abs(s.b[0]) + s.b[3]], (x, y, z, o) => s.m(abs(x), y, z, o));
/** n copies around the Y axis. The shape should already be placed away from the axis. */
export const around = (n: number, s: Shape, from = 0): Shape => union(...Array.from({ length: n }, (_, i) => turn(s, 0, from + (i * 360) / n, 0)));
export const scatter = (n: number, f: (i: number, r: () => number) => Shape | null, seed = 1): Shape => {
  const r = rand(seed); return union(...Array.from({ length: n }, (_, i) => f(i, r)).filter((s): s is Shape => !!s));
};

// ---- deforming -------------------------------------------------------------------------------------------
/** Soft lumps. */
export const lumpy = (s: Shape, amp: number, freq: number, seed = 0): Shape =>
  mk((x, y, z) => s.d(x, y, z) + amp * fbm(x * freq + seed * 17.3, y * freq, z * freq, 3), [s.b[0], s.b[1], s.b[2], s.b[3] + amp], s.m);
/** Chiselled facets, for rock. */
export const chiselled = (s: Shape, amp: number, freq: number, seed = 0): Shape =>
  mk((x, y, z) => s.d(x, y, z) + amp * (facets(x * freq + seed * 9.1, y * freq * 0.7, z * freq) - 0.5), [s.b[0], s.b[1], s.b[2], s.b[3] + amp], s.m);
/** Horizontal ledges, for layered cliffs. */
export const layered = (s: Shape, amp: number, freq: number, seed = 0): Shape => mk((x, y, z) => {
  const t = y * freq + 0.6 * noise(x * 1.7 + seed, y * 0.5, z * 1.7), f = t - floor(t); return s.d(x, y, z) + amp * (f < 0.75 ? f / 0.75 : (1 - f) / 0.25);
}, s.b, s.m);
export const twist = (s: Shape, degPerUnit: number): Shape => {
  const k = (degPerUnit * PI) / 180, f = (g: any) => (x: number, y: number, z: number, o?: any) => { const c = cos(k * y), n = sin(k * y); return g(c * x + n * z, y, c * z - n * x, o); };
  return mk((x, y, z) => f(s.d)(x, y, z) * 0.8, s.b, f(s.m));
};
/** Bend along +x as height grows. */
export const lean = (s: Shape, amount: number, power = 2): Shape => mk((x, y, z) => s.d(x - amount * max(y, 0) ** power, y, z) * 0.85, [s.b[0], s.b[1], s.b[2], s.b[3] * 1.2 + abs(amount)], (x, y, z, o) => s.m(x - amount * max(y, 0) ** power, y, z, o));

// ---- looks -----------------------------------------------------------------------------------------------
export interface Look { glow?: number; lamp?: number; sway?: number; slot?: number; vary?: number }
export const rgb = (h: string): V3 => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
/** Give a shape a surface and a colour. `vary` adds soft blotches of light and dark. */
export const paint = (s: Shape, surface: Surface, color: string, look: Look = {}): Shape => {
  const i = SURFACES.indexOf(surface), [r, g, b] = rgb(color), { glow = 0, lamp = 0, sway = 0, slot = 0, vary = 0.12 } = look;
  if (i < 0) throw new Error(`unknown surface ${surface}`);
  return mk(s.d, s.b, (x, y, z, o) => {
    const v = 1 + vary * fbm(x * 3.1 + 5, y * 3.1, z * 3.1, 2);
    o.r = r * v; o.g = g * v; o.b = b * v; o.w.fill(0); o.w[i] = 1; o.glow = glow; o.lamp = lamp; o.sway = sway; o.slot = slot;
  });
};
/** Change the look by position after the fact. */
export const tinted = (s: Shape, f: (x: number, y: number, z: number, o: Mat) => void): Shape => mk(s.d, s.b, (x, y, z, o) => { s.m(x, y, z, o); f(x, y, z, o); });

// ---- noise -----------------------------------------------------------------------------------------------
export const rand = (seed: number) => { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
const H = (x: number, y: number, z: number) => { let h = (x * 374761393 + y * 668265263 + z * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Smooth noise, -1..1. */
export const noise = (x: number, y: number, z: number): number => {
  const X = floor(x), Y = floor(y), Z = floor(z), fx = x - X, fy = y - Y, fz = z - Z;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz), L = (a: number, b: number, t: number) => a + (b - a) * t;
  return 2 * L(L(L(H(X, Y, Z), H(X + 1, Y, Z), u), L(H(X, Y + 1, Z), H(X + 1, Y + 1, Z), u), v), L(L(H(X, Y, Z + 1), H(X + 1, Y, Z + 1), u), L(H(X, Y + 1, Z + 1), H(X + 1, Y + 1, Z + 1), u), v), w) - 1;
};
export const fbm = (x: number, y: number, z: number, oct = 4): number => { let a = 0.5, s = 0, n = 0; for (let i = 0; i < oct; i++) { s += a * noise(x, y, z); n += a; x = x * 2.03 + 1.7; y = y * 2.03 + 9.2; z = z * 2.03 + 4.1; a *= 0.5; } return s / n; };
/** Flat-sided cells, 0..1. */
export const facets = (x: number, y: number, z: number): number => {
  const X = floor(x), Y = floor(y), Z = floor(z); let d1 = 9, best = 0;
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) {
    const cx = X + i, cy = Y + j, cz = Z + k, a = H(cx, cy, cz), b = H(cx + 57, cy, cz), c = H(cx, cy + 113, cz);
    const px = x - cx - a, py = y - cy - b, pz = z - cz - c, d = px * px + py * py + pz * pz;
    if (d < d1) { d1 = d; const nx = a - 0.5, ny = b - 0.5, nz = c - 0.5, l = hypot(nx, ny, nz) || 1; best = 0.5 + 0.5 * ((px * nx + py * ny + pz * nz) / l) + (H(cx, cy, cz + 211) - 0.5) * 0.5; }
  }
  return clamp(best, 0, 1);
};
