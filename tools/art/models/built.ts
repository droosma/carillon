// What Carillon builds on a planet, one thing per hexagon. Fronts face +z.
// Rounded off-white pressure modules, dark frames, orange accents: flown in, bolted together, switched on.
// Everything stands on a small ragged skirt of ground (slot 1, near-white) that the game colours to match the planet.
// Holes are never dug below y = 0, because the tile underneath would show: the ground is heaped up around them instead.
import { SURFACES, type Surface } from '../surfaces.ts';
import { blend, box, clip, cut, cyl, ellipsoid, field, grow, lathe, limb, mirror, move, noise, paint, rgb, shell, sphere, tinted, torus, tube, turn, union, type Look, type Mat, type Shape, type V3 } from '../sdf.ts';
import type { Model } from '../mesher.ts';
import type { Layer, Person } from '../people/bake.ts';
import { Body } from '../people/body.ts';
import { above, band, below, both, cloth, dye as wear, front, half, inside, lit as shine, onBody, plate, pouch, sleeve, type Fold } from '../people/wear.ts';

const { sin, cos, abs, min, max, hypot, floor, atan2, sqrt, PI } = Math;
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v), mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Always the same number, 0..1, for the same whole numbers. */
const dice = (i: number, j = 0, k = 0) => { const v = sin(i * 127.1 + j * 311.7 + k * 74.7 + 1.3) * 43758.5453; return v - floor(v); };

// ---- shapes ----------------------------------------------------------------------------------------------
/**
 * Inks. The mesher splits the mesh cleanly where the paint slot changes, but lets plain colours run into each other. So while
 * baking, every colour of a model gets a slot number of its own, and the finish turns it back into that colour with slot 0.
 */
interface Ink { surface: Surface; rgb: V3; /** A faint light of its own, too weak to count as a lamp. */ soft: number }
let inks: Ink[] = [];
const ink = (surface: Surface, color: string, soft = 0): number => { const c = rgb(color), i = inks.findIndex(k => k.surface === surface && k.soft === soft && k.rgb.every((v, j) => v === c[j])); if (i >= 0) return i + 2; if (inks.push({ surface, rgb: c, soft }) > 14) throw new Error('more than 14 colours in one model'); return inks.length + 1; };
const dye = (s: Shape, surface: Surface, color: string, look: Look = {}): Shape => paint(s, surface, color, { vary: 0, ...(surface === 'leaf' || look.slot ? {} : { slot: ink(surface, color) }), ...look });
/** Something that shines faintly by itself. */
const faint = (s: Shape, surface: Surface, color: string, soft: number): Shape => paint(s, surface, color, { vary: 0, slot: ink(surface, color, soft) });
/** Another colour wherever `where` says so. */
const partly = (s: Shape, surface: Surface, color: string, where: (x: number, y: number, z: number) => boolean, soft = 0): Shape => { const i = ink(surface, color, soft); return tinted(s, (x, y, z, o) => { if (where(x, y, z)) o.slot = i; }); };
/** A squared bar from a to b, half sizes w (sideways) and h. */
const beam = (a: V3, b: V3, w: number, h = w, round = 0.003): Shape => {
  const c = a.map((v, i) => (v + b[i]) / 2) as V3, l = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), u = a.map((v, i) => (b[i] - v) / l) as V3, k: V3 = abs(u[1]) > 0.98 ? [0, 0, 1] : [0, 1, 0];
  let s: V3 = [u[1] * k[2] - u[2] * k[1], u[2] * k[0] - u[0] * k[2], u[0] * k[1] - u[1] * k[0]]; const n = hypot(...s); s = s.map(v => v / n) as V3; const t: V3 = [s[1] * u[2] - s[2] * u[1], s[2] * u[0] - s[0] * u[2], s[0] * u[1] - s[1] * u[0]];
  return field((x, y, z) => { const X = x - c[0], Y = y - c[1], Z = z - c[2], i = abs(X * s[0] + Y * s[1] + Z * s[2]) - w + round, j = abs(X * t[0] + Y * t[1] + Z * t[2]) - h + round, q = abs(X * u[0] + Y * u[1] + Z * u[2]) - l / 2 + round; return hypot(max(i, 0), max(j, 0), max(q, 0)) + min(max(i, j, q), 0) - round; }, [...c, hypot(l / 2, w, h)]);
};
/** A box standing on y = 0. */
const block = (w: number, h: number, d: number, round = 0.006): Shape => move(box(w / 2, h / 2, d / 2, round), 0, h / 2, 0);
/** Cylinders that lie down, along x and along z. */
const rollX = (r: number, h: number, round = 0.004): Shape => turn(cyl(r, h, round), 0, 0, 90), rollZ = (r: number, h: number, round = 0.004): Shape => turn(cyl(r, h, round), 90, 0, 0);
/** A chunky stone: a rounded block with its corners knocked off. */
const stone = (hx: number, hy: number, hz: number, seed: number, bite = 0.5, round = 0.008): Shape => {
  const low = min(hx, hy, hz), core = box(hx, hy, hz, min(round, low * 0.7)), k = 0.005;
  const chips = Array.from({ length: 9 }, (_, i) => { const v = [dice(i, seed) * 2 - 1, (dice(i, seed, 1) * 2 - 1) * 0.8, dice(i, seed, 2) * 2 - 1], l = hypot(...v), [a, b, c] = v.map(q => q / l); return [a, b, c, abs(a) * hx + abs(b) * hy + abs(c) * hz - bite * low * (0.3 + 1.2 * dice(i, seed, 3))]; });
  return field((x, y, z) => { let d = core.d(x, y, z); if (d > 0.05) return d; for (const [a, b, c, o] of chips) { const q = a * x + b * y + c * z - o, h = max(k - abs(d - q), 0) / k; d = max(d, q) + h * h * k * 0.25; } return d; }, core.b);
};
/** A flat triangle of thickness 2t, drawn in from its edges by `inset`. */
const pane = (a: V3, b: V3, c: V3, inset: number, t: number): Shape => {
  const sub = (p: V3, q: V3): V3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]], cross = (p: V3, q: V3): V3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], unit = (p: V3): V3 => { const l = hypot(...p); return [p[0] / l, p[1] / l, p[2] / l]; }, dot = (p: V3, q: V3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const n = unit(cross(sub(b, a), sub(c, a))), o = dot(n, a), sides = ([[a, b], [b, c], [c, a]] as [V3, V3][]).map(([p, q]) => { const e = unit(cross(sub(q, p), n)); return [...e, dot(e, p) - inset]; }), m: V3 = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
  return field((x, y, z) => { let d = abs(n[0] * x + n[1] * y + n[2] * z - o) - t; for (const [i, j, k, q] of sides) d = max(d, i * x + j * y + k * z - q); return d; }, [...m, max(hypot(...sub(a, m)), hypot(...sub(b, m)), hypot(...sub(c, m)))]);
};
/** A land surface y = h(x, z), true enough for soft shadows even on steep steps. */
const land = (h: (x: number, z: number) => number, r: number, e = 0.003): Shape => field((x, y, z) => { const v = h(x, z), a = (h(x + e, z) - v) / e, b = (h(x, z + e) - v) / e; return (y - v) / sqrt(1 + a * a + b * b); }, [0, 0, 0, r]);
/** Ragged edge of a patch of ground: 1 well inside, 0 outside. */
const patch = (x: number, z: number, rx: number, rz: number, seed: number, soft = 0.2) => { const u = x / rx, v = z / rz, a = atan2(v, u); return ease(1, 1 - soft, hypot(u, v) * (1 + 0.1 * noise(cos(a) * 1.9 + seed * 7.1, sin(a) * 1.9, 0.5) + 0.05 * noise(cos(a) * 5 + seed, sin(a) * 5, 3.5))); };
const EARTH = '#f3efe6';
/** The skirt: a low pad of the planet's own ground that sinks away at its edge. */
const skirt = (rx: number, rz: number, seed: number, rise?: (x: number, z: number) => number, surface: Surface = 'soil', top = 0.012): Shape =>
  dye(land((x, z) => mix(-0.085, top + 0.004 * noise(x * 6 + seed, 2, z * 6) + (rise?.(x, z) ?? 0), patch(x, z, rx, rz, seed)), max(rx, rz) * 1.2), surface, EARTH, { slot: 1 });

// ---- the Carillon kit of parts ---------------------------------------------------------------------------
const WHITE = '#d9dbd6', PALE = '#c3c8c6', FRAME = '#474f57', DEEP = '#333a41', ORANGE = '#e0762f', STEEL = '#8b949a', COOL = '#dcebff', TEAL = '#5fe0d2', VIOLET = '#c9b2ff';
const white = (s: Shape, c = WHITE): Shape => dye(s, 'plaster', c), dark = (s: Shape, c = FRAME): Shape => dye(s, 'plaster', c), steel = (s: Shape, c = '#5c666e'): Shape => dye(s, 'hull', c), orange = (s: Shape, c = ORANGE): Shape => dye(s, 'plaster', c);
/** Lights: `amber` comes on at dusk, `glow` is always on. */
const amber = (s: Shape): Shape => dye(s, 'plaster', '#ffb566', { lamp: 1 }), glow = (s: Shape, c = COOL, g = 0.5): Shape => dye(s, 'plaster', c, { glow: g });
/** A round-cornered pressure module along x with dark frames round it at the given places. */
const pod = (hx: number, hy: number, hz: number, round: number, ribs: number[], color = WHITE): Shape => union(white(box(hx, hy, hz, round), color), dark(union(...ribs.map(x => move(box(0.008, hy + 0.007, hz + 0.007, round), x, 0, 0)))));
/** A hatch towards +z, standing on y = 0: thick orange frame, dark door, small lit window. */
const hatch = (w = 0.034, h = 0.082): Shape => union(orange(move(box(w, h / 2, 0.008, 0.007), 0, h / 2, 0)), dark(move(box(w - 0.009, h / 2 - 0.009, 0.0125, 0.005), 0, h / 2, 0)), amber(move(box(w * 0.45, 0.0125, 0.0165, 0.004), 0, h * 0.68, 0)));
/** A folding leg with a knee and a round foot. */
const leg = (top: V3, foot: V3, r = 0.0095): Shape => { const knee: V3 = [mix(top[0], foot[0], 0.72), mix(top[1], foot[1], 0.4), mix(top[2], foot[2], 0.72)]; return union(dark(limb(top, knee, r * 1.15, r)), dye(limb(knee, foot, r * 0.8), 'plaster', STEEL), dark(union(move(cyl(r * 2.5, r * 0.75, 0.003), foot[0], foot[1], foot[2]), move(sphere(r * 1.45), ...knee)), DEEP)); };
/** A work light on a tripod. Its lamp looks along +z and a little down. */
const worklight = (h: number, k = 1): Shape => union(dark(union(limb([0, h * 0.35, 0], [0, h, 0], 0.0065 * k), ...[90, 210, 330].map(a => turn(limb([0, h * 0.5, 0], [0.036 * k, -0.012, 0], 0.0058 * k), 0, a, 0)))), move(turn(union(dark(box(0.03 * k, 0.017 * k, 0.011 * k, 0.004), DEEP), glow(move(box(0.0225 * k, 0.0105 * k, 0.006 * k, 0.002), 0, 0, 0.0085 * k), COOL, 0.42)), 18, 0, 0), 0, h + 0.008 * k, 0));
/** A cargo box with a thick coloured lid. */
const crate = (w: number, h: number, d: number, color = PALE, mark = ORANGE): Shape => union(dye(block(w, h * 0.7, d, 0.004), 'plaster', color), dye(move(block(w + 0.01, h * 0.34, d + 0.01, 0.004), 0, h * 0.66, 0), 'plaster', mark));
/** A shipping container: dark corner frame at both ends, ribbed sides. */
const container = (l: number, h: number, d: number, color: string): Shape => { const n = l > 0.15 ? 4 : 0; return union(dye(union(block(l * 0.97, h * 0.91, d * (n ? 0.84 : 0.92), 0.003), ...Array.from({ length: n }, (_, i) => move(block(l * 0.1, h * 0.96, d * 0.97, 0.004), l * 0.76 * ((i + 0.5) / n - 0.5), 0, 0))), 'plaster', color), dark(union(...[-1, 1].map(s => cut(move(block(0.014, h, d, 0.004), s * (l / 2 - 0.007), 0, 0), move(box(0.008, h * 0.34, d * 0.34, 0.004), s * (l / 2 + 0.003), h / 2, 0), 0.002))))); };
/** A dish that looks along +z, with its receiver on three arms. */
const dish = (r: number, color = WHITE): Shape => {
  const R = r * 1.35, zc = R - r * 0.3, bowl = clip(shell(move(sphere(R), 0, 0, zc), 0.0062), field((x, y, z) => max(hypot(x, y) - r, z - r * 0.4), [0, 0, 0, r * 1.5]), 0.003), lip = sqrt(R * R - r * r);
  return union(partly(white(bowl, color), 'plaster', '#cfd8dc', (x, y, z) => hypot(x, y, z - zc) < R, 0.075), dark(move(turn(torus(r, 0.0088), 90, 0, 0), 0, 0, zc - lip)),
    dark(union(...[90, 210, 330].map(a => { const c = cos((a * PI) / 180) * r * 0.8, s = sin((a * PI) / 180) * r * 0.8; return limb([c, s, zc - sqrt(R * R - r * r * 0.64)], [0, 0, r * 0.88], 0.0056); }))), orange(move(rollZ(r * 0.13 + 0.004, 0.013, 0.004), 0, 0, r * 0.88)), dark(union(move(rollZ(r * 0.34, 0.017, 0.006), 0, 0, -r * 0.3 - 0.012), move(sphere(0.02), 0, 0, -r * 0.3 - 0.034)), DEEP));
};
const cable = (pts: V3[], c = DEEP): Shape => dark(tube(pts, 0.0062, 0.008), c);

// ---- finishing touches -----------------------------------------------------------------------------------
const at = (s: Surface) => SURFACES.indexOf(s), isA = (m: Mat, s: Surface) => m.w[at(s)] > 0.5;
const tintTo = (m: Mat, c: V3, t: number) => { m.r += (c[0] - m.r) * t; m.g += (c[1] - m.g) * t; m.b += (c[2] - m.b) * t; };
const DUST = rgb('#8f8577'), BARE = rgb('#6a7178'), SHINE = rgb('#aab4bb');
/** Uneven colour, dust at the foot, runs of dirt, chipped corners, and a little light bounced back onto the front. The hand-painted part. */
const weather = (own: Ink[], p: V3, n: V3, m: Mat, ao: number, edge: number, o: { dust?: number; grain?: number; bounce?: number; chips?: number } = {}) => {
  n[0] += 0.03; n[1] += 0.1; n[2] += 0.06; const l = hypot(...n) || 1; n[0] /= l; n[1] /= l; n[2] /= l; // the two sides of a thin thing face exactly opposite ways; halfway between them there would be no direction at all, and a white sparkle
  let soft = 0; if (m.slot > 1) { const k = own[m.slot - 2]; [m.r, m.g, m.b] = k.rgb; m.w.fill(0); m.w[at(k.surface)] = 1; m.slot = 0; soft = k.soft; }
  if (m.lamp > 0.5) { [m.r, m.g, m.b] = rgb('#ffb05a'); return; }
  if (m.glow > 0.35) return;
  const [x, y, z] = p, g = o.grain ?? 1, built = m.slot === 0;
  if (built) {
    const light = m.r + m.g + m.b > 1.5; if (light) { const run = ease(0.1, 0.7, noise(x * 46, y * 5, z * 46)) * (1 - abs(n[1])); tintTo(m, DUST, 0.26 * run * g); }
    const chip = ease(0.22, 0.6, edge) * ease(-0.1, 0.25, noise(x * 38 + 4, y * 38, z * 38)) * (o.chips ?? 0.6); tintTo(m, light ? BARE : SHINE, chip * (light ? 1 : 0.55));
    tintTo(m, DUST, (o.dust ?? 0.5) * (1 - ease(0.005, 0.055 + 0.02 * noise(x * 14, 1, z * 14), y)));
  }
  const k = (1 + g * (0.05 * noise(x * 24, y * 24, z * 24) + 0.08 * noise(x * 7 + 2, y * 7, z * 7))) * mix(0.72, 1, ease(0.12, 0.7, ao)); m.r *= k; m.g *= k; m.b *= k;
  if (built) m.glow = max(m.glow, soft, (o.bounce ?? 0.03) * clamp(n[2] * 0.85 + 0.25));
};
/** Shades a stuffed or leafy thing by its broad shape, so folds roll over instead of showing facets. */
const soften = (s: Shape, h: number, p: V3, n: V3) => { const [x, y, z] = p, a = s.d(x + h, y, z) - s.d(x - h, y, z), b = s.d(x, y + h, z) - s.d(x, y - h, z), c = s.d(x, y, z + h) - s.d(x, y, z - h), l = hypot(a, b, c); if (l > 1e-6) { n[0] = a / l; n[1] = b / l; n[2] = c / l; } };

// ---- hydroponics dome ------------------------------------------------------------------------------------
const ringOf = (n: number, r: number, y: number, from: number): V3[] => Array.from({ length: n }, (_, i) => { const a = ((from + (i * 360) / n) * PI) / 180; return [sin(a) * r, y, cos(a) * r]; });
const garden = (): Shape => {
  const A = ringOf(10, 0.288, 0.04, 18), B = ringOf(10, 0.232, 0.136, 0), C = ringOf(5, 0.122, 0.196, 0), T: V3 = [0, 0.214, 0], bars: [V3, V3][] = [], panes: [V3, V3, V3][] = [];
  for (let i = 0; i < 10; i++) { const j = (i + 1) % 10; bars.push([A[i], B[i]], [A[i], B[j]], [B[i], B[j]]); panes.push([A[i], B[i], B[j]], [A[i], A[j], B[j]]); }
  for (let i = 0; i < 5; i++) { const j = (i + 1) % 5, b = i * 2, l = (b + 9) % 10, r = (b + 1) % 10; bars.push([C[i], B[l]], [C[i], B[b]], [C[i], B[r]], [C[i], C[j]], [C[i], T]); panes.push([C[i], B[l], B[b]], [C[i], B[b], B[r]], [C[i], C[j], B[r]], [T, C[i], C[j]]); }
  // Panes stand where one looks at them from inside, at the back; the front is so clear that only its frame is seen, but for a pane here and there.
  const glass = panes.filter(([a, b, c], i) => { const z = (a[2] + b[2] + c[2]) / 3, y = (a[1] + b[1] + c[1]) / 3; return z < -0.09 || (y < 0.12 && (i === 3 || i === 15 || i === 16)); });
  const rows = [-0.172, -0.092, -0.012, 0.068, 0.148].map((z, i) => { const w = sqrt(0.245 ** 2 - z * z) - 0.012, n = Math.round(w / 0.026), leaf = ['#4fae3c', '#8fd048', '#3f9a4a', '#a6dc55', '#5cba40'][i];
    return union(white(move(box(w, 0.013, 0.022, 0.005), 0, 0.047, z)), ...Array.from({ length: n }, (_, k) => { const x = mix(-w + 0.02, w - 0.02, k / (n - 1)), h = 0.021 + 0.012 * dice(k, i); return dye(move(ellipsoid(0.027, h, 0.025), x, 0.058 + h * 0.6, z + 0.004 * (dice(i, k) - 0.5)), 'leaf', i === 2 && k % 3 === 1 ? '#c9703f' : leaf, { sway: 0.08 }); })); });
  const dome = union(dark(cut(lathe([[0.302, 0], [0.302, 0.03], [0.285, 0.044]], 0.004), move(cyl(0.268, 0.06, 0.004), 0, 0.09, 0), 0.003)), white(cut(move(cyl(0.3085, 0.0075, 0.003), 0, 0.022, 0), cyl(0.28, 0.1, 0.001), 0.001)), white(union(...bars.map(([a, b]) => beam(a, b, 0.0078, 0.0078, 0.0015)))),
    ...glass.map(([a, b, c]) => dye(pane(a, b, c, 0.004, 0.0042), 'glassy', '#a9cfe0')), ...rows, faint(move(cyl(0.27, 0.012, 0.003), 0, 0.03, 0), 'plaster', '#cdbcf5', 0.26));
  const lock = union(white(move(box(0.05, 0.056, 0.06, 0.024), 0, 0.062, 0)), dark(union(move(box(0.057, 0.063, 0.009, 0.026), 0, 0.062, 0.044), move(box(0.057, 0.063, 0.009, 0.026), 0, 0.062, -0.03))), move(hatch(0.031, 0.086), 0, 0.012, 0.056), dark(move(block(0.09, 0.014, 0.05, 0.004), 0, 0.004, 0.078), STEEL), glow(move(box(0.013, 0.006, 0.007, 0.002), 0, 0.113, 0.056), COOL), fanWell(0.026, 0, 0.12, -0.006));
  const tank = (h: number, c: string): Shape => union(white(move(cyl(0.041, h / 2, 0.018), 0, h / 2 + 0.014, 0)), dye(move(cyl(0.0435, 0.011, 0.003), 0, h * 0.68, 0), 'plaster', c), dark(union(move(cyl(0.0435, 0.009, 0.003), 0, 0.016, 0), move(cyl(0.018, 0.012, 0.003), 0, h + 0.016, 0))));
  return union(skirt(0.43, 0.38, 3), move(dome, -0.062, 0.004, -0.028), move(lock, -0.062, 0, 0.29), move(tank(0.15, ORANGE), 0.312, 0.004, -0.13), move(tank(0.15, '#4f8fa8'), 0.325, 0.004, -0.03), move(tank(0.105, ORANGE), 0.315, 0.004, 0.066),
    cable([[0.29, 0.03, -0.09], [0.24, 0.024, -0.07], [0.21, 0.03, -0.05]]), move(turn(crate(0.056, 0.042, 0.042), 0, 24, 0), 0.19, 0.01, 0.235));
};

const fieldLab = (): Shape => {
  const Y = 0.105, shell = cut(move(box(0.25, 0.058, 0.1, 0.038), 0, Y, 0), move(box(0.205, 0.038, 0.06, 0.012), 0, Y, 0.07), 0.004);
  const front = union(dye(move(box(0.202, 0.036, 0.004, 0.003), 0, Y, 0.082), 'glassy', '#9fd4d8', { glow: 0.12 }), dark(union(...[-0.206, -0.103, 0, 0.103, 0.206].map(x => move(box(0.007, 0.042, 0.008, 0.002), x, Y, 0.1)), ...[-1, 1].map(k => move(box(0.212, 0.0065, 0.008, 0.002), 0, Y + 0.041 * k, 0.1)))),
    ...[-0.15, -0.045, 0.06, 0.155].map((x, i) => orange(move(box(0.024, 0.012, 0.012, 0.004), x, Y - 0.026, 0.084), i % 2 ? '#4d7d8c' : ORANGE)));
  const scope = (x: number, tip: number): Shape => union(dark(limb([x, Y + 0.052, -0.02], [x, Y + 0.085, -0.015], 0.0065)), white(limb([x, Y + 0.085, -0.045], [x, Y + 0.085 + tip, 0.085], 0.015, 0.02)), dye(move(sphere(0.016), x, Y + 0.085 + tip, 0.094), 'glassy', '#2f5560'));
  return union(skirt(0.38, 0.27, 11), shell, front, dark(union(...[-0.255, 0.255].map(x => move(box(0.008, 0.062, 0.104, 0.03), x, Y, 0)))), orange(move(box(0.252, 0.006, 0.103, 0.002), 0, Y - 0.05, 0)),
    ...[-1, 1].flatMap(k => [leg([0.19 * k, Y - 0.04, 0.06], [0.235 * k, 0.008, 0.125]), leg([0.19 * k, Y - 0.04, -0.06], [0.235 * k, 0.008, -0.125])]),
    move(hatch(0.027, 0.072), 0, Y - 0.04, -0.103), dark(beam([0, Y - 0.046, -0.11], [0, 0.012, -0.2], 0.035, 0.0055), '#6b747b'), scope(-0.11, 0.012), scope(0.075, -0.006),
    dark(limb([0.2, Y + 0.05, -0.03], [0.205, Y + 0.135, -0.03], 0.0062)), white(move(sphere(0.019), 0.205, Y + 0.14, -0.03)), move(turn(crate(0.046, 0.036, 0.04), 0, 18, 0), 0.305, 0.008, -0.04));
};

// ---- supply depot ----------------------------------------------------------------------------------------
const loader = (): Shape => union(orange(union(move(box(0.034, 0.014, 0.024, 0.006), -0.008, 0.032, 0), move(box(0.013, 0.016, 0.023, 0.006), -0.03, 0.052, 0))), dark(union(...[-0.03, 0.02].flatMap(x => [-1, 1].map(s => move(rollZ(0.0165, 0.008, 0.004), x, 0.0165, s * 0.027)))), DEEP),
  dark(union(...[-1, 1].flatMap(s => [limb([-0.016, 0.04, 0.019 * s], [-0.008, 0.088, 0.019 * s], 0.0056), beam([0.03, 0.012, 0.014 * s], [0.03, 0.096, 0.014 * s], 0.0056), beam([0.03, 0.026, 0.014 * s], [0.082, 0.026, 0.014 * s], 0.0056, 0.0045)]), move(box(0.016, 0.0055, 0.024, 0.003), -0.009, 0.09, 0))), move(crate(0.046, 0.042, 0.05, PALE), 0.062, 0.031, 0), glow(move(box(0.006, 0.0055, 0.019, 0.002), 0.005, 0.09, 0), COOL));
const depot = (): Shape => {
  const Y = 0.128, inner = move(box(0.056, 0.044, 0.09, 0.008), 0, Y - 0.004, 0.045);
  const hold = cut(union(white(move(box(0.088, 0.066, 0.108, 0.034), 0, Y, 0)), dark(union(...[-0.07, 0.0].map(z => move(box(0.095, 0.073, 0.009, 0.036), 0, Y, z)), move(box(0.082, 0.062, 0.012, 0.03), 0, Y, 0.103))), glow(move(box(0.044, 0.0075, 0.008, 0.003), 0, Y + 0.052, 0.112))), inner, 0.004);
  const lander = union(hold, glow(move(box(0.05, 0.036, 0.004, 0.002), 0, Y - 0.006, -0.043), '#bcd3e6', 0.36), move(crate(0.05, 0.036, 0.04, ORANGE, PALE), -0.024, Y - 0.048, 0.0),
    dark(beam([0, Y - 0.05, 0.1], [0, 0.017, 0.228], 0.052, 0.0055), '#6b747b'), orange(union(...[-1, 1].map(s => beam([0.053 * s, Y - 0.045, 0.1], [0.053 * s, 0.022, 0.228], 0.006, 0.0085)))), ...[-1, 1].flatMap(s => [leg([0.075 * s, Y - 0.02, 0.07], [0.14 * s, 0.014, 0.118]), leg([0.075 * s, Y - 0.02, -0.075], [0.14 * s, 0.014, -0.122])]),
    dark(union(...[-1, 1].map(s => move(lathe([[0.024, 0], [0.013, 0.026]], 0.003), 0.045 * s, Y - 0.092, -0.06))), DEEP), fanWell(0.031, 0, Y + 0.07, -0.035), dark(limb([0.055, Y + 0.05, -0.08], [0.062, Y + 0.14, -0.084], 0.0058)), dye(move(sphere(0.0085), 0.062, Y + 0.145, -0.084), 'glassy', '#7a2a20'));
  const stack = union(move(container(0.19, 0.082, 0.078, PALE), 0, 0, -0.045), move(container(0.19, 0.082, 0.078, '#4d7d8c'), 0.012, 0, 0.046), move(turn(container(0.19, 0.082, 0.078, ORANGE), 0, 9, 0), -0.004, 0.083, -0.012));
  return union(skirt(0.42, 0.35, 5), move(turn(lander, 0, -7, 0), -0.13, 0, -0.045), move(turn(stack, 0, 64, 0), 0.175, 0.008, -0.12), move(turn(union(container(0.12, 0.066, 0.07, PALE), orange(block(0.03, 0.07, 0.072, 0.004))), 0, -16, 0), 0.305, 0.006, 0.075), move(turn(crate(0.05, 0.04, 0.042), 0, 20, 0), 0.245, 0.008, 0.215), move(turn(crate(0.044, 0.034, 0.04, PALE, '#4d7d8c'), 0, -20, 0), 0.19, 0.008, 0.262),
    ...[[-0.33, 0.1], [-0.355, 0.045]].map(([x, z], i) => union(dye(move(cyl(0.024, 0.031, 0.006), x, 0.04, z), 'plaster', i ? '#4d7d8c' : ORANGE), dark(move(cyl(0.0255, 0.0065, 0.002), x, 0.04, z)))), move(turn(worklight(0.15, 1.05), 0, 55, 0), -0.29, 0.01, 0.2));
};

// ---- sensor array ----------------------------------------------------------------------------------------
/** A dish and the arm that carries it, seen from the axis of the mast: it turns round x = z = 0. */
const dishArm = (r: number, up: number, reach: number, ring: number, c = WHITE): Shape =>
  union(dark(limb([0, 0, ring - 0.004], [0, 0, reach - r * 0.3 - 0.02], 0.0115)), dark(move(box(0.02, 0.014, 0.013, 0.004), 0, 0, ring), DEEP), move(turn(dish(r, c), -up, 0, 0), 0, 0, reach));
/** The housing of a fan that blows upwards. The blades are the part `part_fan`. */
const fanWell = (r: number, x: number, y: number, z: number): Shape => union(dark(move(cut(cyl(r + 0.0065, 0.0105, 0.003), cyl(r, 0.05, 0.002), 0.001), x, y, z), DEEP), dark(move(cyl(r + 0.001, 0.0045, 0.001), x, y - 0.007, z), '#20262b'));
/** Five twisted blades, as wide as 1: scaled to fit its housing. */
const fanBlades = (): Shape => union(...[0, 1, 2, 3, 4].map(i => turn(move(turn(white(box(0.36, 0.035, 0.15, 0.02), PALE), 24, 0, 0), 0.5, 0, 0), 0, i * 72, 0)), orange(cyl(0.2, 0.1, 0.04)));
const mast = (): Shape => {
  const TOP = 0.46, angs = [30, 150, 270], put = (a: number, y: number): V3 => { const r = mix(0.112, 0.024, ease(-0.25, 1.05, y / TOP) * 1.02), q = (a * PI) / 180; return [sin(q) * r, y, cos(q) * r]; }, levels = [0.02, 0.115, 0.205, 0.29, 0.375, TOP];
  const lattice = union(dark(union(...angs.flatMap(a => levels.slice(1).map((y, i) => limb(put(a, levels[i]), put(a, y), 0.0105 - i * 0.0006)))), '#7d888f'), dark(union(...levels.slice(1).flatMap((y, i) => angs.flatMap((a, k) => { const b = angs[(k + 1) % 3]; return [limb(put(a, y), put(b, y), 0.006), (i + k) % 2 ? limb(put(a, levels[i]), put(b, y), 0.0056) : limb(put(b, levels[i]), put(a, y), 0.0056)]; })))), white(union(...angs.map(a => { const [x, , z] = put(a, 0.02); return move(cyl(0.032, 0.017, 0.006), x * 1.04, 0.012, z * 1.04); })), PALE));
  /** The rail that a dish rides on. The dishes are parts of their own, so that they can turn: see `dishArm`. */
  const rail = (y: number, r: number): Shape => union(dark(move(turn(torus(r, 0.0085), 0), 0, y, 0), DEEP), dark(union(...angs.map(a => { const q = (a * PI) / 180, [x, , z] = put(a, y); return limb([x * 0.9, y, z * 0.9], [sin(q) * r, y, cos(q) * r], 0.006); }))));
  const cabin = union(dark(move(box(0.073, 0.012, 0.055, 0.005), 0, 0.018, 0)), move(pod(0.07, 0.049, 0.052, 0.022, [-0.044, 0.05]), 0, 0.072, 0), move(hatch(0.024, 0.078), -0.012, 0.024, 0.05), amber(move(box(0.0125, 0.0125, 0.008, 0.004), 0.03, 0.082, 0.049)), fanWell(0.024, 0.004, 0.124, -0.006), dark(move(block(0.054, 0.012, 0.034, 0.003), -0.012, 0.004, 0.072), STEEL));
  return union(skirt(0.36, 0.3, 8), lattice, dark(union(move(cyl(0.034, 0.012, 0.004), 0, TOP, 0), move(cyl(0.013, 0.03, 0.004), 0, TOP + 0.03, 0)), DEEP), white(move(cyl(0.0085, 0.065, 0.003), 0, 0.55, 0)), orange(union(move(cyl(0.0145, 0.0085, 0.003), 0, 0.535, 0), move(cyl(0.0145, 0.0085, 0.003), 0, 0.578, 0))), dye(move(sphere(0.012), 0, 0.612, 0), 'glassy', '#7a2a20'),
    rail(0.4, 0.042), rail(0.305, 0.052), rail(0.235, 0.064), orange(move(turn(box(0.022, 0.03, 0.014, 0.004), 0, 30, 0), 0.052, 0.155, 0.085)),
    move(turn(cabin, 0, 22, 0), 0.195, 0.004, 0.09), cable([[0.12, 0.03, 0.05], [0.07, 0.022, 0.03], [0.02, 0.022, 0.0], [0, 0.06, -0.02]]), move(turn(crate(0.05, 0.04, 0.04), 0, -30, 0), 0.02, 0.008, 0.2), move(turn(crate(0.04, 0.032, 0.036, ORANGE, PALE), 0, 12, 0), -0.05, 0.008, 0.185), move(union(dark(block(0.05, 0.062, 0.034, 0.005)), glow(move(box(0.014, 0.007, 0.0185, 0.002), 0, 0.045, 0), TEAL, 0.5)), -0.17, 0.008, 0.045));
};

// ---- excavation ------------------------------------------------------------------------------------------
/** What is coming to light: one long sweep of the old alloy, broken off below, with a line of light that follows its back. */
const relic = (): Shape => {
  const path = Array.from({ length: 13 }, (_, i): [number, number] => { const t = i / 12, a = mix(-12, 88, t ** 0.85) * (PI / 180), r = mix(0.27, 0.2, t); return [0.115 - cos(a) * r, -0.01 + sin(a) * r]; }), wide = (t: number) => 0.03 + 0.034 * (1 - t) ** 3 - 0.007 * t;
  const near = (x: number, y: number): [number, number, number] => { let d = 9, t = 0, s = 1; for (let i = 0; i < 12; i++) { const [ax, ay] = path[i], bx = path[i + 1][0] - ax, by = path[i + 1][1] - ay, h = clamp(((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by)), q = hypot(x - ax - bx * h, y - ay - by * h); if (q < d) { d = q; t = (i + h) / 12; s = bx * (y - ay) - by * (x - ax) > 0 ? 1 : -1; } } return [d, t, s]; };
  const band = (off: number, half: number, deep: (t: number) => number, round: number, from = 0, to = 1): Shape => field((x, y, z) => { const [d, t, s] = near(x, y), a = abs(d * s - off * wide(t)) - (half < 0 ? wide(t) : half) + round, b = abs(z) - deep(t) + round; return max((min(max(a, b), 0) + hypot(max(a, 0), max(b, 0)) - round) * 0.9, t < from ? (from - t) * 0.3 : t > to ? (t - to) * 0.3 : -1); }, [0, 0.09, 0, 0.26]);
  const deep = (t: number) => 0.034 + 0.02 * (1 - t) ** 2 - 0.006 * t, body = cut(cut(band(0, -1, deep, 0.017), move(turn(box(0.03, 0.06, 0.08, 0.002), 0, 0, 24), 0.15, 0.2, 0.02), 0.003), move(turn(box(0.02, 0.03, 0.05, 0.002), 0, 30, -20), 0.118, 0.165, 0.045), 0.003);
  return union(dye(body, 'bronze', '#48554f'), glow(clip(union(band(0.3, 0.0066, t => deep(t) + 0.0062, 0.003, 0.08, 0.9), band(1.06, 0.0066, () => 0.0075, 0.003, 0.05, 0.92)), field(x => x - 0.112, [0, 0, 0, 0.4]), 0.001), TEAL, 0.5));
};
const dig = (): Shape => {
  const CX = -0.09, CZ = 0.04, RIM = 0.086, r = (x: number, z: number) => hypot(x - CX, z - CZ);
  const ground = skirt(0.42, 0.42, 11, (x, z) => { const q = r(x, z); return 0.076 * ease(0.31, 0.215, q * (1 + 0.1 * noise(x * 9, 1, z * 9))) - 0.076 * ease(0.158, 0.138, q) + 0.035 * ease(0.1, 0.02, hypot(x - 0.26, z - 0.2)); });
  const collar = dark(union(...Array.from({ length: 12 }, (_, i) => turn(move(box(0.038, 0.012, 0.011, 0.004), 0, 0, 0.154), 0, i * 30, 0))), FRAME);
  // the scaffold: four posts, a walkway on two sides, two rails
  const S = 0.168, post = (x: number, z: number, h: number): Shape => dark(limb([x * S, -0.03, z * S], [x * S, h, z * S], 0.0078), '#5a636b'), H = 0.15;
  const frame = union(post(-1, -1, 0.21), post(1, -1, 0.21), post(1, 1, H - 0.05), post(-1, 1, H - 0.05), dark(union(limb([-S, 0.2, -S], [S, 0.2, -S], 0.0068), limb([-S, 0.06, -S], [-0.02, 0.2, -S], 0.0058), limb([S, 0.06, -S], [0.02, 0.2, -S], 0.0058), limb([S, 0.2, -S], [S, 0.09, S], 0.0058), limb([-S, 0.2, -S], [-S, 0.09, S], 0.0058)), '#5a636b'), orange(union(limb([-S, 0.085, S], [S, 0.085, S], 0.0062), ...[[-1, -1, 0.21], [1, -1, 0.21], [1, 1, 0.1], [-1, 1, 0.1]].map(([x, z, h]) => move(cyl(0.011, 0.011, 0.003), x * S, h, z * S)))), white(move(box(S + 0.012, 0.0062, 0.03, 0.002), 0, 0.078, -S), STEEL),
    ...[-0.8, 0.8].map(x => move(turn(union(dark(box(0.024, 0.014, 0.011, 0.004), DEEP), glow(move(box(0.0185, 0.009, 0.006, 0.002), 0, 0, 0.0085))), 40, x * -30, 0), x * S, 0.187, -S + 0.012)));
  // the tent: an inflated half tube of five fat ribs
  const arch = (hz: number, R: number): Shape => clip(rollZ(R, hz, 0.014), field((_x, y) => -y, [0, 0, 0, 0.3]), 0.004), tent = union(...[-2, -1, 0, 1, 2].map(i => move(white(arch(0.0225, 0.094), i % 2 ? PALE : '#e6e6e0'), 0, 0.006, i * 0.038)), white(arch(0.09, 0.085), PALE), dark(move(clip(cut(rollZ(0.102, 0.009, 0.003), rollZ(0.083, 0.03, 0.001), 0.002), field((_x, y) => -y, [0, 0, 0, 0.3]), 0.002), 0, 0.006, 0.094)), dye(move(box(0.0085, 0.006, 0.09, 0.003), 0, 0.101, 0), 'plaster', ORANGE), move(hatch(0.03, 0.078), 0, 0.006, 0.102), dark(move(rollX(0.021, 0.018, 0.005), -0.1, 0.03, -0.05)));
  return union(tinted(ground, (x, y, z, o) => { const q = r(x, z); if (q < 0.165) { const t = mix(0.5, 1, ease(0.03, 0.085, y)); o.r *= t; o.g *= t; o.b *= t; } }), move(collar, CX, RIM + 0.002, CZ), move(turn(relic(), 0, -12, 0), CX + 0.03, 0.03, CZ), move(frame, CX, RIM - 0.07, CZ), move(turn(tent, 0, 18, 0), 0.225, 0.01, -0.175),
    cable([[0.13, 0.03, -0.16], [0.09, 0.06, -0.13], [0.06, 0.1, -0.12]]), move(turn(crate(0.056, 0.044, 0.044), 0, -24, 0), 0.215, 0.014, 0.05), move(turn(crate(0.044, 0.032, 0.036, ORANGE, PALE), 0, 10, 0), 0.212, 0.057, 0.05), move(turn(crate(0.05, 0.036, 0.042, PALE, '#4d7d8c'), 0, 40, 0), 0.292, 0.012, 0.06));
};

// ---- alloy mine ------------------------------------------------------------------------------------------
const mine = (): Shape => {
  const DX = -0.1, DZ = 0.0, mound = (x: number, z: number) => 0.05 * ease(0.27, 0.1, hypot(x - DX, (z - DZ) * 1.05)) - 0.045 * ease(0.034, 0.018, abs(z - DZ - 0.05 * sin((x - DX) * 14)) + 0.12 * max(0, abs(x - DX) - 0.12)) * ease(0.24, 0.12, abs(x - DX));
  const vein = union(...Array.from({ length: 9 }, (_, i) => { const x = -0.18 + i * 0.045, z = 0.05 * sin(x * 14), k = 1 - abs(i - 4) * 0.13; return move(turn(stone(0.03 * k, 0.021 * k, 0.02 * k, i + 30, 0.6, 0.003), i * 31, i * 57, 0), DX + x, 0.022 + 0.008 * (i % 2), DZ + z); }));
  const rocks = union(...([[-0.27, 0.05, -0.12, 0.062, 7], [-0.2, 0.05, -0.2, 0.075, 8], [-0.31, 0.03, -0.03, 0.045, 9], [-0.1, 0.03, -0.235, 0.05, 10]] as number[][]).map(([x, y, z, s, k]) => move(turn(stone(s, s * 0.95, s * 0.85, k, 0.7, 0.01), 0, k * 40, 8), x, y, z)));
  const AP = 0.3, legs = [30, 150, 270].map(a => turn(union(orange(beam([0, 0.02, 0.172], [0, AP - 0.03, 0.026], 0.0135, 0.0105)), dark(union(move(cyl(0.03, 0.01, 0.004), 0, 0.016, 0.178), limb([0, 0.105, 0.122], [0, 0.17, 0.02], 0.0068), move(box(0.0185, 0.02, 0.0165, 0.005), 0, 0.085, 0.137)), DEEP)), 0, a, 0));
  const rig = union(...legs, dark(union(move(cyl(0.046, 0.014, 0.005), 0, AP - 0.02, 0), move(cut(cyl(0.0365, 0.009, 0.003), cyl(0.0225, 0.05, 0.002), 0.001), 0, 0.228, 0), ...[30, 150, 270].map(a => turn(limb([0, 0.228, 0.03], [0, 0.228, 0.062], 0.006), 0, a, 0)))),
    white(move(cyl(0.034, 0.036, 0.012), 0, AP + 0.022, 0)), dark(move(cyl(0.0365, 0.007, 0.002), 0, AP + 0.022, 0)), dye(move(sphere(0.0095), 0, AP + 0.064, 0), 'glassy', '#7a4a20'));
  const hopper = union(white(cut(lathe([[0.024, 0.08], [0.07, 0.15], [0.07, 0.175]], 0.004), move(lathe([[0.02, 0.1], [0.058, 0.155], [0.058, 0.2]], 0.002), 0, 0.004, 0), 0.002)), dark(union(move(torus(0.0725, 0.0068), 0, 0.174, 0), move(cyl(0.028, 0.014, 0.004), 0, 0.075, 0))), ...[45, 135, 225, 315].map(a => dark(turn(limb([0.062, 0.15, 0], [0.076, -0.01, 0], 0.008), 0, a, 0))), orange(move(cyl(0.0675, 0.007, 0.002), 0, 0.148, 0)), dye(move(ellipsoid(0.056, 0.02, 0.056), 0, 0.16, 0), 'bronze', '#5d6d64'), union(...[0, 1, 2, 3].map(i => dye(move(turn(stone(0.018, 0.015, 0.016, 40 + i, 0.6, 0.003), i * 50, i * 80, 0), cos(i * 1.7) * 0.027, 0.182, sin(i * 1.7) * 0.027), 'bronze', '#6b7a6c'))));
  const bin = union(dark(cut(block(0.1, 0.045, 0.07, 0.006), move(box(0.042, 0.03, 0.027, 0.004), 0, 0.05, 0), 0.002)), orange(move(box(0.053, 0.006, 0.038, 0.003), 0, 0.038, 0)), dye(move(box(0.041, 0.01, 0.026, 0.004), 0, 0.034, 0), 'bronze', '#4f5e58'), glow(union(...[-0.02, 0.012].map((x, i) => move(stone(0.012, 0.009, 0.011, 60 + i, 0.6, 0.002), x, 0.046, 0.006 * i))), TEAL, 0.5));
  const a: V3 = [-0.02, 0.05, 0.035], b: V3 = [0.182, 0.218, -0.075], belt = union(dark(beam(a, b, 0.022, 0.0075), DEEP), white(union(...[-1, 1].map(s => { const n = hypot(b[0] - a[0], b[2] - a[2]), q: V3 = [((b[2] - a[2]) / n) * 0.024 * s, 0.004, (-(b[0] - a[0]) / n) * 0.024 * s]; return beam([a[0] + q[0], a[1] + q[1], a[2] + q[2]], [b[0] + q[0], b[1] + q[1], b[2] + q[2]], 0.0056, 0.0105); }))), dark(union(limb([0.08, -0.01, 0.0], [0.09, 0.14, -0.023], 0.0075))));
  return union(skirt(0.42, 0.42, 14, mound, 'rock'), dye(rocks, 'rock', EARTH, { slot: 1 }), glow(vein, TEAL, 0.45), move(rig, DX, 0.03, DZ), move(grow(hopper, 1.0), 0.235, 0.008, -0.105), belt, move(turn(bin, 0, -18, 0), 0.215, 0.01, 0.13), move(turn(worklight(0.13), 0, 48, 0), -0.25, 0.012, 0.19), move(turn(crate(0.05, 0.038, 0.042), 0, 22, 0), 0.06, 0.012, 0.235));
};

/** What goes down into the vein: a string with a swivel round it and three toothed cones. y = 0 is where its tip rests when it is up. */
const drillString = (): Shape => union(dark(move(cyl(0.012, 0.132, 0.003), 0, 0.158, 0)), white(move(cyl(0.029, 0.024, 0.008), 0, 0.14, 0)), orange(move(cyl(0.0315, 0.0075, 0.002), 0, 0.14, 0)), dark(union(...[0, 120, 240].map(a => turn(move(box(0.006, 0.02, 0.006, 0.002), 0.03, 0.14, 0), 0, a, 0)))),
  steel(union(...[0, 1, 2].map(i => union(move(lathe([[0.012 + 0.006 * (2 - i), 0], [0.03 - 0.005 * i, 0.014]], 0.002), 0, 0.022 * (2 - i), 0), ...[0, 1, 2, 3, 4].map(k => turn(move(box(0.0065, 0.006, 0.0045, 0.001), 0.029 - 0.005 * i, 0.01 + 0.022 * (2 - i), 0), 0, k * 72 + i * 24, 0))))), STEEL));
/** A lump of the vein on its way to the hopper. */
const ore = (): Shape => union(dye(stone(0.0155, 0.0125, 0.014, 50, 0.6, 0.002), 'bronze', '#6b7a6c'), glow(move(stone(0.006, 0.005, 0.0055, 61, 0.6, 0.001), 0.006, 0.0075, 0.004), TEAL, 0.5));

// ---- embassy ---------------------------------------------------------------------------------------------
const embassy = (): Shape => {
  /** One of the two shells: a leaf cut from a thin egg, standing on its broad end, hollow side towards -x. */
  const leaf = (k: number): Shape => { const E = ellipsoid(0.24, 0.27, 0.2), form = clip(shell(E, 0.0062), field((x, y, z) => { const u = (y - 0.02) / 0.25; return (hypot((x - 0.3) / 1.25, z * 1.05, y * 0.4) - 0.19 - 0.012 * u) * 0.8; }, [0.2, 0.1, 0, 0.32]), 0.004);
    return grow(union(partly(white(form, '#e3e1d9'), 'plaster', '#c98d5a', (x, y, z) => E.d(x, y, z) < -0.0045), dark(clip(shell(ellipsoid(0.249, 0.279, 0.209), 0.0062), field((x, _y, z) => max(abs(z) - 0.0085, 0.13 - x), [0.2, 0.1, 0, 0.32]), 0.002))), k); };
  const pad = union(white(move(cyl(0.235, 0.01, 0.005), 0, 0.012, 0), PALE), dark(move(cyl(0.2, 0.011, 0.004), 0, 0.019, 0), '#59626a'), dark(move(cyl(0.122, 0.01, 0.004), 0, 0.024, 0)), glow(move(cyl(0.106, 0.009, 0.002), 0, 0.03, 0), '#ffe2b0', 0.42), dark(move(cyl(0.089, 0.0135, 0.003), 0, 0.031, 0), '#59626a'), glow(move(cyl(0.032, 0.0185, 0.003), 0, 0.032, 0), '#ffe2b0', 0.42), white(move(cyl(0.019, 0.024, 0.003), 0, 0.033, 0)));
  const bench = (s: 1 | -1): Shape => union(...[-34, -11.5, 11.5, 34].map(a => turn(union(dye(move(box(0.021, 0.0125, 0.027, 0.009), s * 0.152, 0.05, 0), 'plaster', '#b9643a'), dark(move(box(0.014, 0.012, 0.022, 0.004), s * 0.152, 0.032, 0))), 0, a, 0)));
  const flag = (x: number, z: number, h: number, c: string): Shape => move(union(dye(limb([0, -0.02, 0], [0, h, 0], 0.0066), 'plaster', STEEL), white(move(cyl(0.017, 0.008, 0.003), 0, 0.014, 0), PALE), tinted(dye(field((px, py, pz) => { const Z = pz - 0.0065 * sin((px - 0.02) * 70 + py * 9); return max(abs(px - 0.03) - 0.027, abs(py - h + 0.062) - 0.056, abs(Z) - 0.0052) * 0.9; }, [0.03, h - 0.06, 0, 0.075]), 'plaster', c), (px, _py, _pz, o) => { o.sway = clamp((px - 0.004) / 0.05); })), x, 0, z);
  return union(skirt(0.45, 0.255, 17), pad, move(leaf(1), -0.02, 0.012, 0), turn(move(leaf(0.86), -0.012, 0.012, 0), 0, 180, 0), bench(1), bench(-1), dark(union(...[0.225, 0.25].map((z, i) => move(box(0.05, 0.0085 - i * 0.003, 0.018, 0.003), 0, 0.012 - i * 0.004, z))), STEEL),
    flag(-0.385, -0.05, 0.2, '#46758a'), flag(-0.33, -0.13, 0.215, '#d9a23c'), flag(0.29, -0.14, 0.215, '#8d3b46'), flag(0.355, -0.065, 0.2, '#4f8f6c'), glow(union(...[-1, 1].map(s => move(box(0.006, 0.0062, 0.006, 0.002), 0.09 * s, 0.026, 0.205))), '#ffe9c4', 0.6));
};

// ---- damper field ----------------------------------------------------------------------------------------
const damper = (): Shape => {
  const Rr = 0.6, ZC = 0.5, on = (deg: number, r: number, y: number): V3 => { const a = (deg * PI) / 180; return [sin(a) * r, y, ZC - cos(a) * r]; }, put = (s: Shape, deg: number, r: number, y: number) => move(turn(s, 0, -deg, 0), ...on(deg, r, y));
  const POST = [-41, -24.6, -8.2, 8.2, 24.6, 41], high = [0.19, 0.225, 0.255, 0.255, 0.225, 0.19];
  /** A tall soft blade with a slanted head, and a belt of light below it. */
  const pylon = (h: number): Shape => union(dye(field((x, y, z) => { const t = clamp(y / h), hx = mix(0.026, 0.0165, t), hz = mix(0.043, 0.024, t * t), a = abs(x) - hx + 0.013, b = abs(z + 0.016 * t * t) - hz + 0.013, c = y - h + 0.013 - (z + 0.01) * 0.5; return (hypot(max(a, 0), max(b, 0), max(c, 0)) + min(max(a, b, c), 0) - 0.013) * 0.9; }, [0, h / 2, 0, h * 0.62]), 'cloth', '#5a5866'), dark(move(box(0.037, 0.013, 0.05, 0.006), 0, 0.012, 0), DEEP), orange(move(box(0.012, 0.0065, 0.006, 0.002), 0, 0.014, 0.047)), faint(move(box(0.0245, 0.0062, 0.034, 0.006), 0, h * 0.78, -0.01), 'plaster', '#9a84dc', 0.2));
  const bays = POST.slice(1).map((b, i) => (b + POST[i]) / 2);
  /** A baffle: three fat soft rolls side by side, hung clear of the ground. */
  const baffle = (h: number): Shape => tinted(faint(union(...[-0.031, 0, 0.031].map((x, i) => limb([x, 0.02, 0], [x, h - 0.02 + (i === 1 ? 0.007 : 0), 0], 0.0205))), 'cloth', '#b3b0b8', 0.05), (_x, y, _z, o) => { o.sway = 0.4 * clamp(1 - y / h); });
  const rows = bays.map((a, i) => put(turn(baffle(i === 0 || i === 4 ? 0.1 : 0.142), -5, 0, 0), a, Rr + 0.004, 0.036)), hush = bays.map((a, i) => put(faint(move(box(0.07, i === 0 || i === 4 ? 0.04 : 0.06, 0.006, 0.003), 0, i === 0 || i === 4 ? 0.075 : 0.097, 0), 'plaster', '#8f74e0', 0.16), a, Rr + 0.02, 0));
  const pad = dye(land((x, z) => { const r = hypot(x, z - ZC), a = (atan2(x, ZC - z) * 180) / PI, q = hypot(max(abs(a) - 38, 0) / 10.5, (r - (Rr - 0.03)) / 0.12) * (1 + 0.09 * noise(a * 0.13, 0, 1) + 0.05 * noise(x * 14, 5, z * 14)); return mix(-0.085, 0.012, ease(1, 0.78, q)); }, 0.55), 'soil', EARTH, { slot: 1 });
  const feed = dark(tube([-38, -28, -18, -8, 2, 12, 20].map((a, i) => on(a, Rr - 0.078 + 0.008 * (i % 2), 0.014)), 0.0068, 0.01), DEEP), unit = put(union(white(block(0.066, 0.05, 0.042, 0.009)), dark(union(...[-1, 1].map(s => move(block(0.009, 0.054, 0.046, 0.006), s * 0.022, 0, 0)))), glow(move(box(0.009, 0.0065, 0.0225, 0.002), 0, 0.034, 0), VIOLET, 0.5)), 25, Rr - 0.095, 0.006);
  return union(pad, ...POST.map((a, i) => put(pylon(high[i]), a, Rr, 0.006)), ...rows, ...hush, feed, unit);
};

// ---- construction site -----------------------------------------------------------------------------------
const site = (): Shape => {
  const Y = 0.13, R = 0.078, hoop = (x: number): Shape => dark(move(turn(torus(R - 0.006, 0.0085), 0, 0, 90), x, Y, 0)), long = (deg: number): Shape => { const a = (deg * PI) / 180; return dye(limb([0, Y + sin(a) * (R - 0.012), cos(a) * (R - 0.012)], [0.185, Y + sin(a) * (R - 0.012), cos(a) * (R - 0.012)], 0.0068), 'plaster', STEEL); };
  const done = union(white(move(rollX(R, 0.09, 0.03), -0.09, Y, 0)), dark(union(...[-0.135, -0.05].map(x => move(rollX(R + 0.007, 0.008, 0.004), x, Y, 0)), move(rollX(R - 0.004, 0.01, 0.003), -0.004, Y, 0))), orange(move(rollX(R + 0.0035, 0.0075, 0.002), -0.153, Y, 0)), dark(move(rollX(0.034, 0.008, 0.003), -0.18, Y, 0)), amber(move(turn(union(rollZ(0.0165, 0.014, 0.003)), -10, 0, 0), -0.093, Y - 0.006, R - 0.004)), dark(move(turn(rollZ(0.0225, 0.007, 0.003), -10, 0, 0), -0.093, Y - 0.006, R - 0.006)));
  const open = union(hoop(0.05), hoop(0.115), hoop(0.18), ...[90, 35, 145, 200, -20].map(long), dye(move(box(0.095, 0.0065, 0.05, 0.002), 0.095, Y - 0.044, 0), 'plaster', '#7d868c'), white(clip(clip(move(rollX(R + 0.002, 0.03, 0.003), 0.084, Y, 0), field((_x, y, z) => hypot(y - Y, z) * -1 + R - 0.007, [0, 0, 0, 0.5]), 0.001), field((_x, y, z) => max(z + 0.01, Y - 0.03 - y), [0, 0, 0, 0.5]), 0.002)), move(crate(0.04, 0.03, 0.036, ORANGE, PALE), 0.14, Y - 0.038, 0.005), glow(move(box(0.009, 0.013, 0.034, 0.003), 0.004, Y + 0.016, 0), COOL, 0.45));
  const legs = [-0.135, 0.12].flatMap(x => [-1, 1].map(s => leg([x, Y - 0.05, 0.045 * s], [x + (x < 0 ? -0.022 : 0.022), 0.018, 0.115 * s], 0.0088)));
  const K: V3 = [0.24, 0, -0.17], crane = dark(union(move(block(0.1, 0.03, 0.08, 0.008), K[0], 0.006, K[2]), move(cyl(0.03, 0.012, 0.004), K[0], 0.042, K[2])), DEEP);
  return union(skirt(0.42, 0.37, 23), done, open, ...legs, crane,
    move(turn(worklight(0.13, 1.1), 0, -58, 0), 0.13, 0.01, 0.235), move(turn(worklight(0.13, 1.0), 0, 52, 0), -0.29, 0.01, 0.12), move(turn(crate(0.07, 0.05, 0.05), 0, 14, 0), -0.13, 0.01, 0.23), move(turn(crate(0.05, 0.036, 0.04, ORANGE, PALE), 0, -12, 0), -0.128, 0.059, 0.228), move(turn(crate(0.056, 0.042, 0.046, PALE, '#4d7d8c'), 0, -30, 0), -0.05, 0.01, 0.245),
    // curved hull plates waiting in a rack
    move(turn(union(...[0, 1, 2].map(i => white(move(turn(box(0.05, 0.036, 0.0052, 0.003), -16, 0, 0), 0, 0.045, i * 0.021), i % 2 ? PALE : '#e6e6e0')), dark(union(...[-0.035, 0.035].map(x => move(block(0.009, 0.014, 0.085, 0.003), x, 0.002, 0.02))))), 0, -58, 0), 0.265, 0.01, 0.075), cable([[-0.26, 0.016, 0.12], [-0.23, 0.018, 0.06], [-0.2, 0.02, 0.02], [-0.17, 0.09, 0]]));
};

/** The arm of the crane. It turns round its foot at x = z = 0; the tip is where CRANE says. */
const CRANE: V3 = [-0.155, 0.35, 0.14];
const craneArm = (): Shape => { const elbow: V3 = [0.028, 0.265, 0.005], tip = CRANE; return union(dark(move(cyl(0.028, 0.014, 0.005), 0, 0.066, 0), DEEP), orange(union(beam([0, 0.07, 0], elbow, 0.0155, 0.013), beam(elbow, tip, 0.0115, 0.0125))), white(move(turn(box(0.017, 0.022, 0.02, 0.006), 0, -40, 0), 0.026, 0.1, -0.004)), glow(move(box(0.006, 0.006, 0.004, 0.001), 0.014, 0.106, 0.014), COOL),
  dark(union(move(sphere(0.022), ...elbow), limb([0.015, 0.13, 0.02], [-0.03, 0.283, 0.055], 0.0075), move(sphere(0.0135), ...tip), move(turn(rollX(0.0145, 0.007, 0.002), 0, 42, 0), tip[0], tip[1], tip[2])), FRAME), orange(move(turn(box(0.03, 0.007, 0.012, 0.003), 0, 0, -20), 0.036, 0.292, 0.002))); };
/** A piece of hull on a hook. y = 0 is the hook; the plate hangs below it. */
const hullPlate = (): Shape => { const R = 0.078, slice = clip(clip(shell(rollX(R, 0.05, 0.002), 0.009), box(0.044, 0.2, 0.2, 0.001), 0.001), field((_x, y) => R * 0.45 - y, [0, 0, 0, 0.3]), 0.002); return union(move(partly(white(slice, '#e6e6e0'), 'plaster', FRAME, x => abs(x) > 0.031), 0, -R - 0.026, 0), orange(union(cyl(0.013, 0.008, 0.003), move(torus(0.0105, 0.0035), 0, 0.011, 0))), dark(union(...[-1, 1].map(s => limb([0, -0.004, 0], [s * 0.03, -0.022, 0], 0.0042))))); };

// ---- what drives, flies and gets carried ---------------------------------------------------------------------
/** The rover: six wheels, a round cab in front, a flat bed behind it. Faces +z. The wheels are parts, see WHEELS in life-works.ts. */
const rover = (): Shape => {
  const cab = move(box(0.034, 0.024, 0.031, 0.019), 0, 0.053, 0.036), band = partly(white(cab), 'glassy', '#2c4148', (x, y, z) => y > 0.05 && y < 0.066 && z > 0.02 && !(abs(abs(x) - 0.0125) < 0.0024 && z > 0.05), 0.1);
  return union(band, dark(union(move(box(0.0355, 0.005, 0.0325, 0.004), 0, 0.034, 0.036), move(box(0.022, 0.0075, 0.07, 0.004), 0, 0.0245, -0.004), ...[-0.05, 0, 0.05].map(z => move(rollX(0.0062, 0.036, 0.002), 0, 0.0195, z)))),
    dark(union(move(box(0.036, 0.0045, 0.0375, 0.002), 0, 0.0365, -0.037), ...[-1, 1].flatMap(s => [-0.07, -0.004].map(z => move(box(0.0045, 0.0105, 0.0045, 0.001), s * 0.0325, 0.047, z)))), '#5a636b'), orange(union(...[-1, 1].map(s => limb([s * 0.0325, 0.0555, -0.07], [s * 0.0325, 0.0555, -0.004], 0.0046)), move(box(0.0345, 0.0035, 0.0045, 0.001), 0, 0.0365, -0.0745))),
    orange(move(box(0.0085, 0.0045, 0.022, 0.003), 0, 0.0765, 0.03)), glow(union(...[-1, 1].map(s => move(rollZ(0.0062, 0.004, 0.0015), s * 0.0205, 0.0415, 0.0665))), '#fff1d0', 0.7), dark(union(...[-1, 1].map(s => move(rollZ(0.0088, 0.0045, 0.0015), s * 0.0205, 0.0415, 0.0635))), DEEP),
    dark(limb([-0.0235, 0.068, 0.012], [-0.0265, 0.118, 0.009], 0.0044)), white(move(turn(box(0.0095, 0.0068, 0.0068, 0.002), 0, 20, 0), -0.0265, 0.122, 0.0105)), dark(move(box(0.016, 0.008, 0.0075, 0.003), 0.012, 0.0745, 0.007), DEEP), ...[-1, 1].map(s => glow(move(box(0.0052, 0.003, 0.002, 0.001), s * 0.024, 0.0305, -0.0755), '#ff4a2a', 0.6)));
};
/** One wheel, standing at the origin, turning round x: a fat tyre with deep treads, and a pale rim with holes so that one sees it turn. */
const wheel = (): Shape => union(dark(cut(rollX(0.0185, 0.0088, 0.004), union(...Array.from({ length: 9 }, (_, i) => turn(move(box(0.012, 0.0024, 0.0028, 0.001), 0, 0.0186, 0), i * 40, 0, 0))), 0.0008), '#2b3035'), white(cut(rollX(0.0112, 0.0098, 0.002), union(...[0, 120, 240].map(a => turn(move(rollX(0.0033, 0.02, 0.001), 0, 0.0063, 0), a, 0, 0))), 0.0006), PALE), orange(rollX(0.0032, 0.0112, 0.001)));
/** The drone: a flat body between four ducts, a claw below it. Built from the same drawings as the one in the workshop. */
const drone = (): Shape => {
  const at4 = ([[1, 1], [1, -1], [-1, 1], [-1, -1]] as const).map(([a, b]): V3 => [a * 0.047, 0.004, b * 0.043]);
  return union(white(move(ellipsoid(0.031, 0.0165, 0.05), 0, 0.002, 0)), orange(clip(move(ellipsoid(0.0322, 0.0177, 0.0512), 0, 0.002, 0), box(0.05, 0.05, 0.0075, 0.001), 0.001)), dark(union(...at4.map(([x, y, z]) => limb([x * 0.35, 0.002, z * 0.45], [x * 0.8, y, z * 0.85], 0.0055)))),
    white(union(...at4.map(([x, y, z]) => move(cut(cyl(0.0265, 0.0072, 0.003), cyl(0.0212, 0.05, 0.001), 0.001), x, y, z))), PALE), dark(union(...at4.map(([x, y, z]) => move(cyl(0.0052, 0.006, 0.002), x, y - 0.001, z)), ...at4.map(([x, y, z]) => limb([x - 0.0215, y - 0.004, z], [x + 0.0215, y - 0.004, z], 0.0028)))),
    dark(union(move(cyl(0.0125, 0.0055, 0.002), 0, -0.0165, 0), ...[0, 120, 240].map(a => turn(limb([0.0085, -0.018, 0], [0.0135, -0.03, 0], 0.0032), 0, a, 0))), DEEP), glow(move(sphere(0.0072), 0, 0.0035, 0.0475), '#9fe4ff', 0.7), glow(move(box(0.0048, 0.0034, 0.003, 0.001), 0, 0.0085, -0.0455), '#ff5a36', 0.6));
};
/** What spins in a duct: three narrow blades, as wide as 1. */
const rotor = (): Shape => union(...[0, 120, 240].map(a => turn(move(turn(dark(box(0.44, 0.022, 0.085, 0.012), '#69737b'), 18, 0, 0), 0.5, 0, 0), 0, a, 0)), orange(cyl(0.13, 0.07, 0.03)));
/** Something to cross a crack with: a grating between two orange edges. */
const plank = (): Shape => union(steel(cut(box(0.036, 0.0036, 0.062, 0.001), union(...[-3, -2, -1, 0, 1, 2, 3].map(i => move(box(0.026, 0.01, 0.0048, 0.001), 0, 0, i * 0.0165))), 0.0005), '#77828a'), orange(union(...[-1, 1].map(s => move(box(0.0042, 0.0056, 0.063, 0.0015), s * 0.0365, 0.001, 0)))));
/** A lamp and a sprinkler that ride over the beds of the dome. */
const gantry = (): Shape => union(dark(move(box(0.172, 0.0055, 0.0075, 0.002), 0, 0.012, 0)), white(union(...[-1, 1].map(s => move(box(0.0085, 0.012, 0.0135, 0.004), s * 0.165, 0.008, 0)))), glow(union(...[-0.1, -0.033, 0.033, 0.1].map(x => move(box(0.0235, 0.004, 0.0085, 0.0015), x, 0.0045, 0))), '#e4d2ff', 0.62), orange(move(box(0.0125, 0.0115, 0.0125, 0.004), 0, 0.02, 0)));
/** A scanner on the rail of the excavation. It rides along x and looks down. */
const carriage = (): Shape => union(dark(union(move(box(0.0145, 0.0105, 0.012, 0.004), 0, 0.006, 0), ...[-1, 1].map(s => move(rollZ(0.0075, 0.011, 0.002), s * 0.0125, 0.003, 0)))), white(move(box(0.0105, 0.0125, 0.0105, 0.004), 0, 0.024, 0)), dark(limb([0, 0.022, -0.006], [0, 0.038, -0.045], 0.0046)), orange(move(sphere(0.0072), 0, 0.038, -0.045)), glow(move(box(0.0082, 0.004, 0.0062, 0.001), 0, 0.0305, -0.0465), TEAL, 0.6));

// ---- field station ---------------------------------------------------------------------------------------
const station = (): Shape => union(
  dye(land((x, z) => 0.008 - 0.09 * ease(0.6, 1, hypot(x / 0.13, z / 0.066)), 0.17), 'soil', EARTH, { slot: 1 }),
  white(move(box(0.068, 0.0062, 0.029, 0.003), -0.008, 0.056, 0), PALE), dark(union(...[-0.054, 0.038].flatMap(x => [beam([x, 0, 0.024], [x, 0.054, -0.02], 0.0055), beam([x, 0, -0.024], [x, 0.054, 0.02], 0.0055)]))),
  dark(move(turn(box(0.022, 0.0175, 0.012, 0.004), -14, 0, 0), -0.036, 0.08, -0.004)), glow(move(turn(box(0.0165, 0.0115, 0.0045, 0.001), -14, 0, 0), -0.036, 0.081, 0.0085), TEAL, 0.5), orange(move(block(0.032, 0.022, 0.026, 0.004), 0.018, 0.062, 0)), orange(move(block(0.03, 0.036, 0.042, 0.005), 0.087, 0.004, 0.004)),
  dark(limb([0.05, 0.055, -0.018], [0.05, 0.112, -0.018], 0.0055)), dark(move(box(0.02, 0.0065, 0.013, 0.003), 0.044, 0.118, -0.012), DEEP), glow(move(box(0.0155, 0.0065, 0.0095, 0.002), 0.044, 0.1105, -0.0095), COOL, 0.4));

// ---- people at work --------------------------------------------------------------------------------------------
// What everybody without a name wears: a plain coverall, a vest that one sees from far away, a belt with tools. A quarter of the
// triangles of the field suit, because these people are small on the screen and there are many of them. Same bodies, so every head fits.
const HIM = new Body({ base: 'male', tall: 1.8, limbs: 0.9, trunk: 0.93, shoulders: 0.94 }), HER = new Body({ base: 'female', tall: 1.7, limbs: 0.97 });
const RUBBER = '#2a2e32', GLOVE = '#4b4f50';
const wide = (d: Shape['d'], k = 1): Shape => field((x, y, z) => d(x, y, z) * k, [0, 0.9, 0, 3]);
function coverall(b: Body): Layer[] {
  const male = b.build.base === 'male', neck = b.joint('neck_01'), chest = b.joint('spine_03'), hip = b.joint('pelvis'), shoulder = b.joint('upperarm_l'), elbow = b.joint('lowerarm_l'), wrist = b.joint('hand_l'), knee = b.joint('calf_l'), ankle = b.joint('foot_l'), boot = ankle[1] + 0.15, end = wrist[0] - 0.03, belt = hip[1] + 0.055;
  const folds: Fold[] = [{ at: [elbow[0], elbow[1] - 0.01, elbow[2]], reach: 0.1, deep: 0.012, along: 'x', fine: 26 }, { at: [knee[0], knee[1] - 0.01, knee[2] - 0.015], reach: 0.12, deep: 0.013, along: 'y', fine: 24 }, { at: [0.07, belt + 0.06, hip[2] + 0.05], reach: 0.14, deep: 0.011, along: 'y', fine: 20 }, { at: [0.07, belt + 0.06, hip[2] - 0.08], reach: 0.14, deep: 0.01, along: 'y', fine: 20 }, { at: [knee[0], boot + 0.05, knee[2]], reach: 0.08, deep: 0.011, along: 'y', fine: 28 }];
  const bulge = (y: number, at: number, reach: number, by: number) => by * Math.exp(-(((y - at) / reach) ** 2)), collar = (up: number): Shape => half([0, 1, 0.4], neck[1] + 0.4 * neck[2] + up), L: Layer[] = [];
  const soft = (shape: Shape, tris: number, res = 0.0085) => { L.push({ shape, tris, res }); }, hard = (shape: Shape, on: string, tris: number, res = 0.005) => { L.push({ shape, on, tris, res }); };
  const hem = belt - 0.045, loose = (x: number, y: number) => (abs(x) < shoulder[0] - 0.02 ? bulge(y, belt + 0.075, 0.06, 0.014) + bulge(y, chest[1], 0.12, 0.005) : 0.003 + bulge(abs(x), end - 0.05, 0.04, 0.006));
  soft(wear(cloth(b, 0.011, both(below(hem + 0.04), above(boot - 0.03)), { folds, seed: 4, drape: 0.016, loose: (_x, y) => bulge(y, boot + 0.045, 0.05, 0.015) + bulge(y, knee[1] + 0.14, 0.14, 0.008) }), 'cloth', '#e6e6e6', { slot: 7 }), 1050);
  soft(wear(cloth(b, 0.0145, both(collar(0.05), above(hem), inside(end)), { folds, seed: 6, drape: 0.036, loose }), 'cloth', '#e8e8e8', { slot: 3 }), 1650);
  // the vest: closed in front, with two pale bands round it
  const vest = both(above(belt + 0.05), inside(shoulder[0] - (male ? 0.026 : 0.018)), collar(-0.004), wide((x, y, z) => (z > 0 ? 0.062 - abs(x) - (neck[1] - 0.005 - y) * 0.55 : -1))), over = (thick: number, region: Shape, round = 0.005): Shape => clip(field((x, y, z) => { const r = 0.036, d = b.distance, mid = (d(x + r, y, z) + d(x - r, y, z) + d(x, y + r, z) + d(x, y - r, z) + d(x, y, z + r) + d(x, y, z - r)) / 6; return (min(d(x, y, z), mid) - thick - loose(x, y)) * 0.85; }, [0, 0.9, 0, 1.35]), region, round);
  soft(wear(over(0.0275, vest), 'cloth', '#ececec', { slot: 4 }), 760, 0.0075); soft(wear(over(0.0315, both(vest, wide((_x, y) => abs(abs(y - chest[1] + 0.05) - 0.055) - 0.013)), 0.003), 'plaster', '#a9ada0'), 420, 0.0065);
  soft(wear(over(0.0315, both(vest, wide((x, _y, z) => max(abs(x) - 0.007, -z))), 0.003), 'hull', '#565f66'), 110, 0.006); soft(wear(plate(b, 0.026, sleeve(shoulder[0] + 0.11, shoulder[0] + 0.137), 0.003), 'plaster', '#a9ada0'), 150, 0.007);
  soft(wear(plate(b, 0.0225, both(collar(0.056), half([0, -1, -0.4], -(neck[1] + 0.4 * neck[2] + 0.026)), inside(0.12)), 0.005), 'cloth', '#4a5157'), 200, 0.007);
  soft(wear(plate(b, 0.0215, sleeve(end - 0.02, end + 0.008), 0.005), 'cloth', '#3c4349'), 140, 0.008);
  // boots, belt, what hangs on it, pads on the knees
  soft(wear(cloth(b, 0.019, both(below(boot), above(0.012)), { drape: 0.024, loose: (_x, y) => bulge(y, 0.03, 0.04, 0.005) }), 'leather', '#51483f'), 480); soft(wear(plate(b, 0.0315, below(0.032), 0.004), 'leather', RUBBER), 260);
  soft(wear(plate(b, 0.034, band(belt - 0.018, belt + 0.018), 0.005), 'leather', '#3a3d3e'), 190, 0.0075);
  hard(union(...([[38, 0.032, 0.036, '#6b6252'], [-44, 0.028, 0.04, '#565e60'], [150, 0.036, 0.034, '#565e60']] as const).map(([a, w, h, c]) => onBody(b, wear(pouch(w, h, 0.0165), 'cloth', c), belt - 0.02, a, 0.029))), 'pelvis', 330);
  hard(union(onBody(b, wear(limb([0, 0.03, 0], [0, -0.075, 0], 0.0085, 0.0065), 'hull', '#8b959c'), belt - 0.02, -84, 0.036), onBody(b, wear(limb([0, 0.03, 0], [0, 0.052, 0], 0.013), 'plaster', '#e0762f'), belt - 0.02, -84, 0.036)), 'pelvis', 110);
  for (const s of [1, -1] as const) hard(wear(both(plate(b, 0.034, both(front(knee[2] + 0.018), half([-s, 0, 0], 0)), 0.008), wide((x, y) => (hypot((x - s * knee[0]) / 0.041, (y - knee[1] - 0.004) / 0.055) - 1) * 0.041)), 'leather', RUBBER), `calf_${s > 0 ? 'l' : 'r'}`, 90, 0.006);
  soft(wear(plate(b, 0.0045, sleeve(end - 0.004, 1.2), 0.002), 'leather', GLOVE), 640, 0.0052); return L;
}
/** For work outside: a hood, goggles and a mask with two filters, under a hat with a lamp. */
function hood(b: Body): Layer[] {
  const h = b.joint('Head'), k = b.build.base === 'male' ? 1 : 0.97, eye = h[1] + 0.092 * k, mouth = h[1] + 0.022 * k, crown = h[1] + 0.128 * k, on = 'Head', L: Layer[] = [];
  L.push({ shape: wear(cloth(b, 0.017, both(above(b.joint('neck_01')[1] + 0.015), inside(0.16)), { drape: 0.03 }), 'cloth', '#7f8076'), on, tris: 460, res: 0.0085, whole: true });
  L.push({ shape: union(onBody(b, wear(box(0.058, 0.026, 0.017, 0.014), 'leather', RUBBER), eye, 0, 0.018), onBody(b, wear(box(0.05, 0.0185, 0.0115, 0.01), 'glassy', '#2f5560'), eye, 0, 0.0295)), on, tris: 230, res: 0.0055, whole: true });
  L.push({ shape: union(onBody(b, wear(box(0.034, 0.03, 0.022, 0.016), 'leather', '#3c4348'), mouth, 0, 0.016), ...[-1, 1].map(s => onBody(b, wear(move(turn(cyl(0.021, 0.013, 0.004), 90), 0, 0, 0.012), 'plaster', '#c9ccc4'), mouth - 0.008, s * 36, 0.022))), on, tris: 300, res: 0.0055, whole: true });
  // the hat: it follows the skull, has a ridge from front to back, and a rim that is longer in front
  const cap = plate(b, 0.034, above(crown), 0.008), ridge = plate(b, 0.0395, both(above(crown + 0.02), wide(x => abs(x) - 0.014)), 0.004), rim = both(plate(b, 0.052, band(crown - 0.007, crown + 0.006), 0.004), above(crown - 0.02)), peak = both(field((x, y, z) => max((hypot(x / 0.088, (z - h[2] - 0.075) / 0.105) - 1) * 0.088, abs(y - crown + (z - h[2] - 0.08) * 0.2) - 0.0055), [0, crown, h[2] + 0.1, 0.16]), front(h[2] + 0.02));
  L.push({ shape: union(wear(cap, 'plaster', '#f0f0ee', { slot: 4 }), wear(ridge, 'plaster', '#d3d5cf', { slot: 4 }), wear(union(rim, peak), 'plaster', '#dcdcd8', { slot: 4 })), on, tris: 560, res: 0.0065, whole: true });
  L.push({ shape: union(onBody(b, wear(box(0.019, 0.014, 0.011, 0.005), 'hull', '#454e55'), crown + 0.026, 0, 0.042), onBody(b, shine(turn(cyl(0.0105, 0.004, 0.001), 90), '#fff3d6', 0.9), crown + 0.026, 0, 0.0545)), on, tris: 90, res: 0.005, whole: true });
  return L;
}
const workers: Person[] = [
  { name: 'suit_staff_m', body: HIM, layers: coverall(HIM) }, { name: 'suit_staff_f', body: HER, layers: coverall(HER) },
  { name: 'head_work_m', body: HIM, layers: hood(HIM) }, { name: 'head_work_f', body: HER, layers: hood(HER) },
];

// ---- small animals ---------------------------------------------------------------------------------------------
// They live on every planet with air, in the middle distance, in small groups. Sculpted ten times too large; the hide (slot 3) and the
// markings (slot 4) get the colours of the planet. Which one lives where is in life-herd.ts.
const hide = (s: Shape, k = 1): Shape => paint(s, 'leather', k > 0.9 ? '#ededed' : '#a9a9a9', { slot: 3 }), mark = (s: Shape): Shape => paint(s, 'leather', '#efefef', { slot: 4 }), bead = (s: Shape): Shape => paint(s, 'glassy', '#15181a', { vary: 0 });
/** The same on the other side. */
const twin = mirror;
/** Two long legs, a sail on its back that it folds out when it listens, and a tail to steer with. */
const hopper = (): Shape => {
  const sail = field((x, y, z) => { const t = clamp((z + 0.2) / 0.36), top = 0.3 + 0.27 * sin(PI * t ** 0.8) * (0.86 + 0.14 * abs(sin(t * 15))), low = 0.26; return max(abs(x) - 0.017 + 0.008 * clamp((y - 0.3) * 4), y - top, low - y, -0.2 - z, z - 0.16) * 0.8; }, [0, 0.42, -0.02, 0.32]);
  const trunk = blend(0.07, move(turn(ellipsoid(0.125, 0.115, 0.2), -24, 0, 0), 0, 0.25, -0.02), move(ellipsoid(0.075, 0.07, 0.1), 0, 0.37, 0.18), limb([0, 0.355, 0.24], [0, 0.325, 0.32], 0.04, 0.026), tube([[0, 0.2, -0.17], [0, 0.13, -0.34], [0, 0.16, -0.5], [0, 0.24, -0.58]], [0.07, 0.045, 0.026, 0.014], 0.05));
  const leg = blend(0.03, limb([0.1, 0.23, -0.07], [0.165, 0.2, 0.07], 0.068, 0.044), limb([0.165, 0.2, 0.07], [0.155, 0.06, -0.08], 0.034, 0.024), limb([0.155, 0.025, -0.09], [0.17, 0.022, 0.1], 0.026, 0.018)), arm = limb([0.05, 0.24, 0.14], [0.065, 0.12, 0.2], 0.022, 0.014);
  return union(tinted(hide(trunk), (_x, y, z, o) => { if (y < 0.24 && z > -0.2) { o.r *= 1.08; o.g *= 1.05; } if (z < -0.46 || (z > -0.12 && z < 0.02 && y > 0.33)) o.slot = 4; }), twin(hide(leg, 0.8)), twin(hide(arm, 0.8)), mark(sail), twin(bead(move(sphere(0.021), 0.058, 0.4, 0.215))));
};
/** A shield on many short legs, with two feelers that glow at the tips. It runs, and then it is a stone. */
const scuttler = (): Shape => {
  const dome = field((x, y, z) => { const r = hypot(x / 0.25, (y - 0.05) / 0.17, z / 0.3), groove = 0.011 * max(0, sin(z * 34 + 1.2 * abs(x) * 9)); return max((r - 1) * 0.165 + groove, 0.055 - y) * 0.8; }, [0, 0.1, 0, 0.36]), rim = clip(field((x, y, z) => (hypot(x / 0.275, (y - 0.05) / 0.05, z / 0.325) - 1) * 0.05, [0, 0.05, 0, 0.36]), box(0.4, 0.2, 0.4, 0.001), 0.002);
  const legs = [-0.17, -0.02, 0.14].map(z => blend(0.012, limb([0.2, 0.05, z], [0.31, 0.085, z * 1.2], 0.024, 0.018), limb([0.31, 0.085, z * 1.2], [0.345, 0.0, z * 1.3], 0.018, 0.012)));
  return union(tinted(hide(dome), (x, y, z, o) => { if (y > 0.11 && (sin(z * 17 + 0.6) > 0.45 || abs(x) < 0.022)) o.slot = 4; }), mark(rim), ...legs.map(l => twin(hide(l, 0.7))), twin(hide(tube([[0.07, 0.09, 0.27], [0.1, 0.22, 0.36], [0.12, 0.3, 0.34]], [0.018, 0.013, 0.011], 0.02), 0.7)), twin(paint(move(sphere(0.026), 0.122, 0.315, 0.336), 'plaster', '#ffe2a0', { glow: 0.8, vary: 0 })), twin(bead(move(sphere(0.018), 0.05, 0.085, 0.3))));
};
/** A small body on three high legs, with a long soft nose that reaches the ground. It is never in a hurry. */
const stilt = (): Shape => {
  const legs = [90, 215, 325].map(a => { const c = cos((a * PI) / 180), n = sin((a * PI) / 180); return blend(0.02, limb([c * 0.07, 0.6, n * 0.09], [c * 0.2, 0.68, n * 0.21], 0.034, 0.024), limb([c * 0.2, 0.68, n * 0.21], [c * 0.19, 0.3, n * 0.2], 0.022, 0.017), limb([c * 0.19, 0.3, n * 0.2], [c * 0.25, 0.012, n * 0.26], 0.018, 0.022)); });
  const nose = tube([[0, 0.6, 0.12], [0, 0.66, 0.25], [0, 0.52, 0.38], [0, 0.3, 0.4], [0, 0.2, 0.43]], [0.06, 0.048, 0.036, 0.028, 0.034], 0.04), body = blend(0.05, move(ellipsoid(0.125, 0.1, 0.165), 0, 0.6, -0.01), nose), plume = union(...[-0.06, 0.0, 0.06].map((z, i) => limb([0, 0.67, z - 0.03], [0, 0.82 - abs(i - 1) * 0.05, z * 1.9 - 0.1], 0.02, 0.028)));
  return union(tinted(hide(body), (_x, y, z, o) => { if (z > 0.2 && sin(hypot(y, z) * 60) > 0.2) o.slot = 4; }), ...legs.map(l => hide(l, 0.75)), mark(plume), twin(bead(move(sphere(0.02), 0.075, 0.63, 0.13))));
};
const animal = (name: string, f: () => Shape, bounds: [V3, V3]): Model => ({ name, shape: f(), res: 0.013, tris: 460, aoReach: 0.12, wear: 0.6, bounds });

/** Builds a model and remembers its inks. */
const make = (f: () => Shape): { shape: Shape; own: Ink[] } => { inks = []; const shape = f(); return { shape, own: inks }; };
type Wear = Parameters<typeof weather>[6];
const model = (name: string, f: () => Shape, o: { res?: number; tris: number; aoReach: number; wear?: number; bounds: [V3, V3]; worn?: Wear; after?: (shape: Shape, p: V3, n: V3, m: Mat, ao: number, edge: number, lit: boolean) => void }): Model => {
  const { shape, own } = make(f), { worn, after, ...rest } = o;
  return { name, res: 0.005, shape, ...rest, finish: (p, n, m, ao, edge) => { const lit = m.glow > 0.35 || m.lamp > 0.5, leafy = isA(m, 'leaf'); weather(own, p, n, m, leafy ? max(ao, 0.5) : ao, leafy ? 0 : edge, leafy ? { dust: 0 } : worn); after?.(shape, p, n, m, ao, edge, lit); } };
};
/** The old alloy: nearly black, green in the hollows, copper on the edges. */
const alloy = (_s: Shape, p: V3, _n: V3, m: Mat, _ao: number, edge: number, lit: boolean) => { if (lit || !isA(m, 'bronze')) return; tintTo(m, rgb('#a5744c'), 0.6 * max(0, edge)); tintTo(m, rgb('#3f6a60'), 0.4 * ease(0, 0.5, noise(p[0] * 16, p[1] * 16, p[2] * 16))); m.glow = 0.05; };
export const models: (Model | Person)[] = [
  ...workers,
  model('work_garden', garden, { res: 0.006, tris: 3500, aoReach: 0.05, bounds: [[-0.43, -0.036, -0.38], [0.43, 0.24, 0.38]], after: (s, p, n, m) => { if (isA(m, 'leaf')) { soften(s, 0.005, p, n); m.glow = 0.09; } else if (isA(m, 'glassy')) m.glow = 0.04 + 0.08 * ease(0.1, 0.5, noise(p[0] * 9 + p[1] * 14, 3, p[2] * 9)); } }),
  model('work_barn', depot, { tris: 3400, aoReach: 0.06, bounds: [[-0.42, -0.036, -0.35], [0.42, 0.31, 0.36]] }),
  model('work_mast', mast, { tris: 3400, aoReach: 0.05, bounds: [[-0.38, -0.036, -0.32], [0.38, 0.64, 0.32]] }),
  model('work_field_lab', fieldLab, { tris: 3000, aoReach: 0.05, bounds: [[-0.4, -0.036, -0.3], [0.4, 0.3, 0.3]] }),
  model('work_dig', dig, { tris: 3400, aoReach: 0.06, bounds: [[-0.42, -0.036, -0.42], [0.42, 0.29, 0.42]], after: alloy }),
  model('work_pit', mine, { tris: 3400, aoReach: 0.06, bounds: [[-0.42, -0.036, -0.42], [0.42, 0.42, 0.42]], after: alloy }),
  model('work_table', embassy, { tris: 3000, aoReach: 0.05, bounds: [[-0.45, -0.036, -0.27], [0.45, 0.3, 0.27]], worn: { chips: 0.15, dust: 0.3, grain: 0.5 } }),
  model('work_hedge', damper, { tris: 2800, aoReach: 0.05, wear: 0.4, bounds: [[-0.47, -0.036, -0.24], [0.47, 0.29, 0.24]], worn: { chips: 0, grain: 0.6, bounce: 0.05 } }),
  model('work_site', site, { tris: 3400, aoReach: 0.05, bounds: [[-0.42, -0.036, -0.38], [0.42, 0.4, 0.38]] }),
  // parts that move, and things that go about by themselves: life-works.ts puts them where they belong
  model('part_dish_1', () => dishArm(0.1, 34, 0.1, 0.042), { tris: 620, aoReach: 0.04, bounds: [[-0.12, -0.12, -0.02], [0.12, 0.15, 0.22]] }),
  model('part_dish_2', () => dishArm(0.072, 12, 0.112, 0.052), { tris: 460, aoReach: 0.04, bounds: [[-0.09, -0.09, 0.02], [0.09, 0.1, 0.22]] }),
  model('part_dish_3', () => dishArm(0.068, 26, 0.124, 0.064), { tris: 440, aoReach: 0.04, bounds: [[-0.09, -0.08, 0.03], [0.09, 0.11, 0.23]] }),
  model('part_fan', fanBlades, { res: 0.03, tris: 150, aoReach: 0.3, bounds: [[-0.95, -0.16, -0.95], [0.95, 0.16, 0.95]], worn: { dust: 0 } }),
  model('part_loader', loader, { tris: 620, aoReach: 0.04, bounds: [[-0.06, -0.005, -0.045], [0.1, 0.105, 0.045]] }),
  model('part_drill', drillString, { res: 0.004, tris: 620, aoReach: 0.04, bounds: [[-0.045, -0.01, -0.045], [0.045, 0.3, 0.045]] }),
  model('part_ore', ore, { res: 0.003, tris: 90, aoReach: 0.03, bounds: [[-0.022, -0.018, -0.022], [0.022, 0.018, 0.022]], after: alloy }),
  model('part_crane', craneArm, { tris: 460, aoReach: 0.05, bounds: [[-0.19, 0.04, -0.05], [0.085, 0.38, 0.18]] }),
  model('part_plate', hullPlate, { res: 0.004, tris: 380, aoReach: 0.05, bounds: [[-0.05, -0.08, -0.09], [0.05, 0.02, 0.09]] }),
  model('part_rope', () => dark(limb([0, 0, 0], [0, -1, 0], 0.0062), DEEP), { res: 0.008, tris: 40, aoReach: 0.02, bounds: [[-0.016, -1.01, -0.016], [0.016, 0.012, 0.016]], worn: { dust: 0, chips: 0 } }),
  model('part_gantry', gantry, { res: 0.004, tris: 260, aoReach: 0.03, bounds: [[-0.18, -0.006, -0.018], [0.18, 0.036, 0.018]] }),
  model('part_carriage', carriage, { res: 0.003, tris: 300, aoReach: 0.03, bounds: [[-0.024, -0.008, -0.06], [0.024, 0.05, 0.016]] }),
  model('part_crate', () => crate(0.05, 0.036, 0.04, PALE, ORANGE), { res: 0.004, tris: 110, aoReach: 0.03, bounds: [[-0.032, -0.004, -0.027], [0.032, 0.042, 0.027]] }),
  model('part_plank', plank, { res: 0.003, tris: 240, aoReach: 0.03, bounds: [[-0.043, -0.008, -0.065], [0.043, 0.009, 0.065]] }),
  model('rover', rover, { res: 0.003, tris: 1500, aoReach: 0.035, bounds: [[-0.044, 0.006, -0.082], [0.044, 0.135, 0.075]] }),
  model('rover_wheel', wheel, { res: 0.0022, tris: 190, aoReach: 0.02, bounds: [[-0.013, -0.021, -0.021], [0.013, 0.021, 0.021]] }),
  model('drone', drone, { res: 0.003, tris: 1150, aoReach: 0.03, bounds: [[-0.078, -0.036, -0.074], [0.078, 0.024, 0.074]] }),
  model('part_rotor', rotor, { res: 0.03, tris: 110, aoReach: 0.3, bounds: [[-1, -0.12, -1], [1, 0.12, 1]], worn: { dust: 0 } }),
  animal('wild_hopper', hopper, [[-0.21, -0.01, -0.61], [0.21, 0.6, 0.36]]), animal('wild_scuttler', scuttler, [[-0.37, -0.02, -0.36], [0.37, 0.36, 0.4]]), animal('wild_stilt', stilt, [[-0.29, -0.02, -0.31], [0.29, 0.87, 0.48]]),
  model('work_bench', station, { tris: 490, aoReach: 0.04, bounds: [[-0.14, -0.036, -0.075], [0.14, 0.14, 0.075]] }),
];
