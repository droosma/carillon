// The derelict: a ship so large that it has weather. One stands on her decks, inside her hull, under an open sky.
//
// Whoever built her put nothing upright. Doors, slots and struts all lean the same way, as if the whole ship were running. Her side has
// three layers, and where it is torn one sees all three: outer plate, a hand's breadth of insulation, and pale panels within. The
// insulation was alive, or has become it: it grows out of every crack, like lichen. What still glows are the strips that show the way out.
import type { Model } from '../mesher.ts';
import { Mesh, ramp, shift, type Paint } from '../nature.ts';
import { R as TILE } from '../parts.ts';
import { fbm, noise, rand, type Shape, type V3 } from '../sdf.ts';
import { SURFACES, type Surface } from '../surfaces.ts';
import {
  add, between, chamfer, clamp, cross, dice, dot, ease, glowing, inset, Kit, lamplight, like, list, mix, ngon, rect, slack, structure,
  stuff, sub, unit, type Finish, type Stuff, type V2,
} from '../structure.ts';

const { abs, atan2, cos, floor, hypot, max, min, PI, round, sin, sqrt } = Math;
const TAU = PI * 2, UP: V3 = [0, 1, 0];
type Dice = () => number;
const some = (r: Dice, a: number, b: number): number => a + (b - a) * r();
const pick = <T>(r: Dice, of: readonly T[]): T => of[floor(r() * of.length)];
const degrees = (a: number): number => (a * 180) / PI;

// ---- what she is made of ---------------------------------------------------------------------------------
const DUSTY = '#85796c';
const STEEL = stuff('hull', '#a9b2b1', { also: ['plaster', 0.6], bare: '#e2e5de', worn: 0.7, vary: 0.09 });
const DARK = stuff('hull', '#6d7880', { also: ['plaster', 0.5], bare: '#b9c0bd', worn: 0.6, vary: 0.09 });
const SKIN = stuff('hull', '#8b9293', { also: ['plaster', 0.5], bare: '#c4b7a8', worn: 0.7, vary: 0.14 });
const PALE = stuff('plaster', '#d3d2c0', { also: ['hull', 0.35], bare: '#f0efe2', worn: 0.5, vary: 0.09, dirty: 0.9 });
const FOAM = stuff('salt', '#ab9044', { worn: 0, vary: 0.14, dirty: 0.2 });
const DUST = stuff('sand', '#8d8274', { worn: 0, vary: 0.05, dirty: 0 });
const HOLLOW = stuff('plaster', '#20262a', { worn: 0, vary: 0, dirty: 0 });
/** Cables, in the colours that are left of their sleeves. */
const CABLES = ['#3b4347', '#545b5c', '#6c4f44', '#857a58', '#5b6d74'].map(c => stuff('plaster', c, { worn: 0, vary: 0.1, dirty: 0.4 }));
/** What one walks on. It is darker than the walls, because the sun lies on it. */
const FLOOR = ['#667883', '#586975', '#7f8d90', '#646b6e', '#4f606d', '#667883', '#8f9995', '#5f776f', '#6c6763']
  .map(c => stuff('hull', c, { also: ['plaster', 0.5], bare: '#bcc3c0', worn: 0.8, vary: 0.1, dirty: 0 }));
const BEAM = stuff('hull', '#525e67', { also: ['plaster', 0.4], bare: '#98a3a3', worn: 0.9, vary: 0.05, dirty: 0 });
/** The strips along the floor and round the doors. They were meant to be seen through smoke. */
const STRIP = glowing('#d3f26c', 0.95), DEAD = stuff('plaster', '#747d63', { worn: 0, dirty: 0.8 });
const lamp = (r: Dice, alive: number): Stuff => (r() < alive ? STRIP : DEAD);
/** What still runs through her pipes, and what it leaves behind. */
const LIGHT = glowing('#e0ffa0', 0.85);
const CRUST = [glowing('#cfe88a', 0.5), glowing('#a9c070', 0.36), stuff('salt', '#a9ad84', { worn: 0, dirty: 0 })];
const toned = (of: Stuff, k: number): Stuff => like(of, { rgb: of.rgb.map(v => v * k) as V3 });

/** Large plates have few corners, and one corner in a dark place would darken all of it: so no corner gets really dark. */
const HOUSE: Finish = {
  dust: DUSTY, much: 0.5, high: 0.05, bounce: 0.05,
  after: (_p, _n, paint, of) => { paint.open = of === SKIN || of === PALE ? 0.6 : 0.42; },
};

// ---- shapes she is made of -------------------------------------------------------------------------------
/** How far everything leans, for each unit it is high. */
const LEAN = 0.25, SLOPE = degrees(Math.atan(LEAN));
/** An opening, a plate or a lamp of hers: upright sides that lean, and cut corners. */
const leaning = (w: number, h: number, cut = 0): V2[] => chamfer(rect(w, h).map(([x, y]): V2 => [x + y * LEAN, y]), cut);
/** A point on a wall that leans like everything else: x at its foot, how high, and how far out of the wall. */
const lean = (x: number, y: number, z: number): V3 => [x + y * LEAN, y, z];
const centre = (p: V3[]): V3 => p.reduce((a, b) => add(a, b, 1 / p.length), [0, 0, 0] as V3);
/** Which way a flat outline looks. */
const facing = (p: V3[]): V3 =>
  unit(p.reduce((n, q, i) => add(n, cross(sub(q, p[0]), sub(p[(i + 1) % p.length], p[0]))), [0, 0, 0] as V3));
const reversed = <T>(p: T[]): T[] => [...p].reverse();

/** A sheet of metal: its outline, which way it looks, how thick it is, and what its front and its back are made of. */
function sheet(k: Kit, p: V3[], out: V3, thick: number, front: Stuff, back = front): void {
  const q = dot(facing(p), out) < 0 ? reversed(p) : p, up = facing(q), at = (d: number): V3[] => q.map(v => add(v, up, d));
  if (front === back) k.loft([at(0), at(thick)], front, { start: true, end: true, crease: 0 });
  else k.loft([at(0), at(thick * 0.5), at(thick)], b => (b ? front : back), { start: true, end: true, crease: 0 });
}
/** A bar or a band along rings of points, whichever way round they were given. */
function band(k: Kit, rings: V3[][], of: Stuff, crease = 30): void {
  const way = sub(centre(rings[1]), centre(rings[0])), good = dot(facing(rings[0]), way) > 0;
  k.loft(good ? rings : rings.map(reversed), of, { crease, start: true, end: true });
}
/** A flat patch on a surface: a lamp, a slot. Its middle, the way it looks, the way that is up on it, and its outline. */
function patch(k: Kit, at: V3, out: V3, up: V3, p: V2[], of: Stuff): void {
  const wide = unit(cross(up, out)), high = cross(out, wide);
  k.face(p.map(([x, y]) => add(add(at, wide, x), high, y)), of);
}
/** A drift of dust: long and low, steep on the side where the wind drops it. */
function drift(k: Kit, w: number, d: number, h: number, seed: number): void {
  /** From its foot to its crest: how far out, how high, and how far the wind has pushed it. */
  const steps = [[1.2, -0.35, 0], [0.94, 0.05, 0.03], [0.62, 0.34, 0.12], [0.3, 0.66, 0.2], [0.08, 0.76, 0.22]], n = 11;
  const rings = steps.map(([far, high, crest], b) => list(n, (j): V3 => {
    const a = (j / n) * TAU, r = far * (b < 2 ? 0.74 + 0.5 * dice(j, seed) : 0.85 + 0.3 * dice(j, seed, b));
    return [(sin(a) * r + crest) * w, high * h * (0.9 + 0.2 * dice(j, b, seed)), cos(a) * d * r];
  }));
  k.loft(rings, DUST, { crease: 180, end: true });
}

// ---- cable -----------------------------------------------------------------------------------------------
const THIN = 0.0036;
const cable = (k: Kit, path: V3[], thick: number, of: Stuff): void => k.tube(path, thick, 3, of, { crease: 80 });
/** One that lets itself fall: from a point, some way out, and down for so long. Now and then there is still a plug on it. */
function hang(k: Kit, from: V3, out: V3, long: number, r: Dice, thick = THIN): void {
  const n = 5, wave = r() * 6, way = add(out, [some(r, -0.02, 0.02), 0, some(r, -0.02, 0.02)]);
  const path = list(n + 1, (j): V3 => {
    const t = j / n, swing = sin(t * 2.4), fall = long * t * (0.4 + 0.6 * t);
    return [from[0] + way[0] * swing + 0.006 * sin(wave + t * 5), from[1] + way[1] * sin(t * PI) - fall, from[2] + way[2] * swing];
  });
  cable(k, path, thick, pick(r, CABLES));
  if (r() > 0.4) return;
  const end = path[n], on = add(end, sub(end, path[n - 1])), w = thick * 2.8;
  k.along(end, on).block(w, thick * 4, w, DARK, { bevel: 0, bottom: true });
}
/** One that hangs between two points. */
const swag = (k: Kit, a: V3, b: V3, drop: number, r: Dice, thick = THIN): void => cable(k, slack(a, b, drop, 6), thick, pick(r, CABLES));
/** One that lies on the ground, in loops. */
function lying(k: Kit, from: V3, long: number, r: Dice, thick = 0.0042): void {
  const path = [from];
  let way = r() * TAU;
  for (let i = 0; i < 7; i++) {
    path.push(add(path[i], [sin(way), 0, cos(way)], long / 7));
    way += some(r, -0.7, 0.7);
  }
  k.tube(path, thick, 4, pick(r, CABLES), { crease: 100, turn: 45 });
}

// ---- insulation that has gone wild -----------------------------------------------------------------------
const WILD = ['#4c4022', '#857337', '#b9a955', '#e6e2ae'];
/** The rings of one plant, from the middle out: how far, how high, how pale, and how far they look outwards. The last is its underside. */
const RINGS = [[0.42, 0.11, 0.34, 0.3], [0.8, 0.07, 0.68, -0.2], [1, 0, 1, -0.4], [0.95, -0.08, 0.1, 0.9]];
/**
 * One plant of it: a crust with deep lobes that hugs what it grows on. It is old and dark in the middle, where the first of it has died
 * off, and pale along the rim, where it still creeps on.
 */
function crust(k: Kit, m: Mesh, size: number, n: number, r: Dice, light: number): void {
  const lobes = floor(some(r, 3, 6)), turn = r() * TAU, long = some(r, 1, 1.45), tone = some(r, -0.16, 0.1), origin = k.where([0, 0, 0]);
  const wide = list(n, j => some(r, 0.7, 1.12) * (1 + 0.26 * cos((j / n) * TAU * lobes + 1)) * (j % 2 ? 1.06 : 0.88));
  const curl = list(n, () => some(r, 0.05, 0.2)), way = (p: V3): V3 => unit(sub(k.where(p), origin));
  const look = (t: number, j: number): Paint => {
    const hue = clamp(t + 0.3 * (dice(j, n, lobes) - 0.5));
    return { on: 'salt', rgb: shift(ramp(WILD, hue), tone), glow: light };
  };
  const root = m.point(k.where([0, size * 0.05, 0]), way(UP), look(0.12, 0));
  const rows = RINGS.map(([far, up, hue, out], b) => list(n, j => {
    const a = turn + (j / n) * TAU, q = far * (b ? wide[j] : 0.5 + 0.5 * wide[j]) * size,
      y = b === 2 ? curl[j] : up * (0.4 + 1.2 * dice(j, b, n));
    return m.point(k.where([sin(a) * q * long, y * size, cos(a) * q]), way([sin(a) * out, b === 3 ? 0.2 : 1, cos(a) * out]),
      look(hue, j + b * 7));
  }));
  for (let j = 0; j < n; j++) {
    const i = (j + 1) % n;
    m.face(root, rows[0][j], rows[0][i]);
    for (let b = 0; b < 3; b++) m.face(rows[b][j], rows[b + 1][j], rows[b + 1][i], rows[b][i]);
  }
}
/** A patch of it, up along +y from where `k` stands: a large plant, and smaller ones that have left it, over an area so wide. */
function growth(k: Kit, wide: number, n: number, size: number, r: Dice, light = 0): void {
  const m = new Mesh();
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + some(r, -0.6, 0.6), far = wide * (i ? mix(0.55, 1.15, i / n) : 0);
    const s = size * (i ? mix(0.72, 0.2, i / n) : 1.1) * some(r, 0.7, 1.2), corners = s > 0.026 ? 12 : s > 0.013 ? 8 : 5;
    crust(k.at(sin(a) * far, 0, cos(a) * far, r() * 360, some(r, -7, 7), some(r, -7, 7)), m, s, corners, r, light);
  }
  k.mesh(m);
}

// ---- frames ----------------------------------------------------------------------------------------------
/** The line of a frame: how high it goes, how far it reaches over, how deep it is, and in how many bays it is divided. */
interface Arch { high: number; reach: number; deep: number; bays: number }
/** A place on that line: where it is, which way is out of the ship, and how deep the frame is there. */
interface Station { at: V2; out: V2; deep: number }
/** Steep at the deck and bent over at the top. s is 0 at the deck, and 1 where it would lie flat. */
const station = (a: Arch, s: number): Station => {
  const q = (s * PI) / 2, w: V2 = [-a.high * cos(q), a.reach * sin(q)], l = hypot(...w);
  return { at: [a.reach * (1 - cos(q)), a.high * sin(q)], out: [w[0] / l, w[1] / l], deep: a.deep * mix(1.25, 0.72, s) };
};
/** Part of a frame: from the deck to so far along its line. */
const upTo = (a: Arch, to: number): Station[] => list(a.bays + 1, i => station(a, (i / a.bays) * to));
/** A point of the hull: so far out from the middle line of a frame, and so far along the ship. */
const on = (s: Station, out: number, z: number): V3 => [s.at[0] + s.out[0] * out, s.at[1] + s.out[1] * out, z];
const outward = (s: Station, k = 1): V3 => [s.out[0] * k, s.out[1] * k, 0];

/** The web of a frame has a leaning slot in every bay: the outline of a bay, and of its slot, along it and across it. */
const BAY: V2[] = [[0, 0], [1, 0], [1, 1], [0, 1]], SLOT: V2[] = [[0.12, 0.2], [0.52, 0.2], [0.88, 0.8], [0.48, 0.8]];
/** One frame: two flanges with a web between them, and strips of light along its inner edge, most of them dead. */
function frame(k: Kit, line: Station[], z: number, wide: number, of: Stuff, r: Dice, alive = 0.45): void {
  const last = line[line.length - 1];
  for (const side of [-1, 1]) {
    const rim = (s: Station, d: number, w: number): V3 => on(s, side * (s.deep / 2 + d), z + w), w = wide / 2;
    band(k, line.map(s => [rim(s, -0.004, -w), rim(s, -0.004, w), rim(s, 0.004, w), rim(s, 0.004, -w)]), of);
    // a broken end: it goes on a little, bent
    const a = on(last, (side * last.deep) / 2, z), l = some(r, 0.02, 0.07), ahead: V3 = [last.out[1], -last.out[0], 0];
    const b = add(add(a, ahead, l), outward(last), side * l * some(r, -0.1, 0.5));
    k.bar(a, [b[0], b[1], z + some(r, -0.01, 0.01)], 0.008, wide * 0.8, of);
  }
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1], web = wide * 0.2;
    const at = (u: number, v: number, w: number): V3 => add(between(on(a, a.deep * (v - 0.5), z), on(b, b.deep * (v - 0.5), z), u),
      [0, 0, w]);
    const ring = (p: V2[], w: number): V3[] => p.map(([u, v]) => at(u, v, w)),
      rings = [ring(BAY, web), ring(SLOT, web), ring(SLOT, -web), ring(BAY, -web)];
    k.loft(facing(rings[0])[2] > 0 ? rings : rings.map(reversed), of, { crease: 0 });
    const low = on(a, -a.deep / 2 - 0.0048, z), high = on(b, -b.deep / 2 - 0.0048, z), long = hypot(...sub(high, low));
    patch(k, between(low, high, 0.5), outward(a, -1), unit(sub(high, low)), leaning(wide * 0.34, long * 0.46, 0.0015), lamp(r, alive));
  }
}
/** Two claws of a frame that still hold something up, one on each side of it. */
function cradle(k: Kit, wide: number, high: number, r: Dice): void {
  const line = upTo({ high, reach: wide * 0.9, deep: 0.036, bays: 4 }, 0.66);
  for (const s of [-1, 1]) frame(k.at(0, -0.01, s * wide, s * 90), line, 0, 0.026, DARK, r, 0.5);
}

// ---- her side --------------------------------------------------------------------------------------------
/** A stretch of her side that still stands. */
interface Side extends Arch {
  seed: number;
  /** Where the frames stand along the ship, and how far up each of them goes, 0 to 1. */
  frames: [z: number, to: number][];
  /** Between two frames: how many bays high the outer plates still reach, on the left and on the right. */
  plates: [number, number][];
  /** Bays that still have their panel on the inside. */
  panels: [gap: number, bay: number][];
  cables: number;
  /** How high the gallery is, for people. */
  gallery?: number;
  /** In how many places between two frames the insulation has got out. */
  wild?: number;
}
const WIDE = 0.03;
/** A plate seen from its lower edge (0) to its upper one (1), at a place along the ship. */
type Plate = (q: number, z: number) => V3;
/** What is on an outer plate: bolts along its lap, a vent or a lid, and on one course the pale line that ran round the whole ship. */
function fittings(k: Kit, at: Plate, from: number, to: number, out: V3, line: boolean, of: Stuff, r: Dice): void {
  const mid = (from + to) / 2, wide = to - from, up = unit(sub(at(1, mid), at(0, mid))), kind = r();
  const put = (q: number, z: number, p: V2[], st: Stuff): void => patch(k, add(at(q, z), out, 0.0058), out, up, p, st);
  for (let j = 0; j < 4; j++) put(0.06, mix(from + 0.008, to - 0.008, j / 3), rect(0.006, 0.006), DARK);
  if (line) put(0.62, mid, leaning(wide, 0.015), PALE);
  else if (kind < 0.3) for (const j of [-1, 0, 1]) put(0.5, mid + j * 0.014, leaning(0.0065, 0.042, 0.002), HOLLOW);
  else if (kind < 0.55) {
    put(0.52, mid, leaning(wide * 0.56, 0.046, 0.006), DARK);
    put(0.52, mid, leaning(wide * 0.56 - 0.006, 0.04, 0.005), toned(of, 1.08));
  }
}
/** The outer plates between two frames, what is left of the insulation behind them, and where it grows. */
function plating(k: Kit, o: Side, gap: number, r: Dice): void {
  const [left, right] = o.plates[gap], a = o.frames[gap][0] - 0.006, b = o.frames[gap + 1][0] + 0.006, whole = floor(min(left, right));
  const at = (bay: number): Station => station(o, bay / o.bays),
    skin = (bay: number, lap: number, z: number): V3 => on(at(bay), at(bay).deep / 2 + 0.005 + lap, z);
  for (let i = 0; i < whole; i++) {
    const seam = mix(a, b, some(r, 0.35, 0.65)), out = outward(at(i + 0.5)),
      plate: Plate = (q, z) => between(skin(i - 0.06, 0.006, z), skin(i + 1, 0, z), q);
    for (const [from, to] of [[a, seam], [seam + 0.002, b]]) {
      const of = r() < 0.2 ? STEEL : SKIN;
      sheet(k, [plate(0, from), plate(0, to), plate(1, to), plate(1, from)], out, 0.005, of, DARK);
      fittings(k, plate, from, to, out, i === 2, of, r);
    }
  }
  // the last one tore
  const n = 6, edge = list(n + 1, (j): V3 => {
    const t = j / n, bay = max(whole + 0.08, mix(left, right, t) + (j % 2 ? some(r, 0.15, 0.5) : some(r, -0.45, 0)));
    return add(skin(bay, 0, mix(a, b, t)), outward(at(bay)), some(r, 0, 0.012));
  });
  sheet(k, [skin(whole - 0.06, 0.006, a), ...edge, skin(whole - 0.06, 0.006, b)], outward(at(whole)), 0.005, SKIN, DARK);
  const lumps = list(whole * 2 + 1, i => list(4, (j): V3 => {
    const s = at(i / 2), z = mix(a + 0.01, b - 0.01, j / 3);
    return on(s, s.deep * 0.28 - 0.017 * (0.5 + noise(s.at[1] * 26, z * 26, o.seed)), z);
  }));
  k.loft(lumps, FOAM, { open: true, crease: 70 });
  for (let i = 0; i < (o.wild ?? 2); i++) {
    const s = at(some(r, 0.4, max(left, right) - 0.3)), [x, y, z] = on(s, s.deep * 0.06, mix(a, b, some(r, 0.2, 0.8)));
    growth(k.at(x, y, z, 0, 0, 180 - degrees(atan2(...s.out))), 0.022, 2, 0.024, r);
  }
}
/** A panel of the inside, from a to b along the ship: pale, with slots, a strip of light or a lid in it. Some came loose at the top. */
function panel(k: Kit, a: number, b: number, low: Station, high: Station, kind: number, loose: number, r: Dice): void {
  const out = outward(low, -1), w = b - a, up = unit(sub(on(high, 0, 0), on(low, 0, 0)));
  const at = (s: Station, q: number, z: number, d = 0): V3 => add(between(on(low, 0, z), on(high, 0, z), q), outward(s),
    -s.deep * 0.36 - d);
  sheet(k, [at(low, 0.03, a), at(low, 0.03, b), at(high, 0.96, b, loose), at(high, 0.96, a, loose)], out, 0.005, PALE, DARK);
  if (loose) return;
  const put = (x: number, p: V2[], of: Stuff): void => patch(k, add(at(low, 0.5, (a + b) / 2, 0.0058), [0, 0, 1], x * w), out, up, p, of);
  if (kind === 0) for (const x of [-0.26, -0.09, 0.08, 0.25]) put(x, leaning(0.008, 0.05, 0.002), HOLLOW);
  if (kind === 1) put(0, leaning(w * 0.62, 0.007), lamp(r, 0.7));
  if (kind === 2) { put(-0.18, leaning(w * 0.34, 0.06, 0.006), DARK); put(0.24, leaning(w * 0.24, 0.02, 0.003), HOLLOW); }
}
/** A gallery along the inside for whoever looked after all this, and the ladder up to it. It begins at x, against the frames. */
function gallery(k: Kit, x: number, y: number, low: number, high: number): void {
  const w = 0.075, floor = y + 0.008;
  k.at(x + w / 2, y, (low + high) / 2).block(w, 0.008, high - low + 0.02, STEEL, { bevel: 0.002, bottom: true });
  k.rail([[x + 0.01, floor, low - 0.008], [x + w - 0.005, floor, low - 0.008], [x + w - 0.005, floor, high - 0.05]], 0.07, STEEL,
    { gap: 0.09, r: 0.0028 });
  k.at(x + w + 0.006, 0, high - 0.02, 90).ladder(0.036, y + 0.075, STEEL, 0.026);
  for (const z of [low, high]) k.bar([x + w * 0.85, y, z], [x - 0.005, y - 0.08, z], 0.007, 0.007, DARK);
}
function side(k: Kit, o: Side): void {
  const r = rand(o.seed * 31 + 5), zs = o.frames.map(f => f[0]), low = min(...zs), high = max(...zs),
    top = max(...o.frames.map(f => f[1])) * o.bays;
  const at = (bay: number): Station => station(o, bay / o.bays);
  o.frames.forEach(([z, to], f) => frame(k, list(round(to * o.bays) + 1, at), z, WIDE, f % 2 ? DARK : STEEL, r));
  o.plates.forEach((_, gap) => plating(k, o, gap, r));
  o.panels.forEach(([gap, bay], i) => {
    const loose = i % 4 === 2 ? some(r, 0.015, 0.035) : 0;
    panel(k, zs[gap] + WIDE * 0.6, zs[gap + 1] - WIDE * 0.6, at(bay), at(bay + 1), i % 3, loose, r);
  });
  // bars that run along the ship, and stick out where she broke
  for (const s of [2, 4.5, 7].filter(bay => bay < top - 1).map(at)) {
    k.bar(on(s, s.deep * 0.32, low - some(r, 0.03, 0.09)), on(s, s.deep * 0.32, high + some(r, 0.02, 0.08)), 0.011, 0.011, DARK);
  }
  // cables that came down with her
  for (let i = 0; i < o.cables; i++) {
    const f = floor(r() * zs.length), s = at(some(r, 0.6, 0.98) * o.frames[f][1] * o.bays),
      from = on(s, -s.deep * 0.5, zs[f] + some(r, -0.03, 0.03));
    if (i % 3) { hang(k, from, [some(r, -0.02, 0.05), 0, some(r, -0.03, 0.03)], min(from[1] - 0.02, some(r, 0.14, 0.55)), r); continue; }
    const g = (f + 1) % zs.length, e = at(some(r, 0.5, 0.9) * o.frames[g][1] * o.bays);
    swag(k, from, on(e, -e.deep * 0.5, zs[g]), some(r, 0.05, 0.16), r);
  }
  if (o.gallery) {
    let bay = 0;
    while (at(bay).at[1] < o.gallery) bay += 0.05;
    gallery(k, on(at(bay), -at(bay).deep * 0.5, 0)[0], o.gallery, low, high);
  }
  drift(k.at(-0.02, 0, mix(low, high, 0.25), 8), 0.07, (high - low) * 0.5, 0.045, o.seed);
  drift(k.at(0.05, 0, mix(low, high, 0.8), -14), 0.06, (high - low) * 0.34, 0.03, o.seed + 3);
  growth(k.at(0.045, 0.01, mix(low, high, 0.62)), 0.04, 3, 0.026, r);
}
/** Both sides of her, where they still meet: the nave of the ship. Cables hang down from the keel along the top. */
function nave(k: Kit, half: number, left: Side, right: Side, cables: number): void {
  const r = rand(left.seed * 61 + 3), long = max(...left.frames.map(f => abs(f[0]))), high = station(left, left.frames[0][1]).at[1] + 0.012;
  side(k.at(-half, 0, 0), left);
  side(k.at(half, 0, 0, 180), right);
  k.bar([0, high, -long - some(r, 0.06, 0.12)], [some(r, -0.012, 0.012), high - 0.012, long + some(r, 0.05, 0.1)], 0.05, 0.042, STEEL,
    { bevel: 0.006 });
  for (let i = 0; i < cables; i++) {
    const from: V3 = [some(r, -0.02, 0.02), high - 0.03, mix(-long, long, (i + r()) / cables)];
    hang(k, from, [some(r, -0.05, 0.05), 0, some(r, -0.02, 0.02)], high * some(r, 0.3, 0.93), r, some(r, THIN, 0.006));
  }
}

// ---- walls and doors -------------------------------------------------------------------------------------
const DOOR = { w: 0.1, h: 0.19, cut: 0.018, sill: 0.012 };
/** The frame of a door: it stands out on both sides, with a strip of light round the opening. */
function doorway(k: Kit, r: Dice): void {
  const hole = leaning(DOOR.w, DOOR.h, DOOR.cut), rim = inset(hole, -0.02), t = 0.026, n = hole.length;
  const at = (p: V2[], z: number): V3[] => p.map(([x, y]) => [x, y, z]);
  const rings = [at(rim, -t), at(rim, t * 0.7), at(inset(rim, 0.006), t), at(inset(hole, -0.004), t), at(hole, t * 0.6), at(hole, -t)];
  k.loft(rings, STEEL, { crease: 20, worn: b => b === 1 });
  k.loft([at(rim, -t), at(hole, -t)].map(reversed), STEEL, { crease: 0 });
  for (const z of [t + 0.0006, -t - 0.0006]) {
    const wide = at(inset(hole, -0.0125), z), thin = at(inset(hole, -0.007), z);
    for (let j = 0; j < n; j++) {
      const q = (j + 1) % n, face = [wide[j], wide[q], thin[q], thin[j]];
      k.face(z > 0 ? face : reversed(face), lamp(r, 0.7));
    }
  }
}
/** The door itself, hung on its left side, so many degrees open. */
function leaf(k: Kit, open: number): void {
  const { w, h, cut } = DOOR, p = leaning(w, h, cut), foot: V2 = [-w / 2 - (h / 2) * LEAN, -h / 2], l = hypot(1, LEAN);
  /** The same outline, seen from its hinges: they lean too. */
  const own = (q: V2[]): V2[] => q.map(([x, y]): V2 => {
    const [a, b] = [x - foot[0], y - foot[1]];
    return [(a - b * LEAN) / l, (a * LEAN + b) / l];
  });
  const door = k.at(foot[0], foot[1], 0.012, 0, 0, -SLOPE).at(0, 0, 0, open), worn = { bevel: 0.002, bottom: true };
  door.at(0, 0, -0.008).plate(own(inset(p, 0.002)), 0.016, PALE, { bevel: 0.003, back: true });
  door.at(0, 0, 0.008).plate(own(inset(p, 0.014)), 0.004, DARK, { bevel: 0.0015 });
  for (const y of [0.24, 0.5, 0.76]) door.at(w * 0.5, h * y, 0.012).block(w * 0.62, 0.012, 0.007, STEEL, worn);
  for (const y of [0.14, 0.86]) door.at(0.001, h * y, 0.006).block(0.014, 0.026, 0.02, STEEL, worn);
  door.at(w * 0.62, h * 0.63, 0.0125).plate(leaning(w * 0.3, 0.02, 0.004), 0.002, HOLLOW, { bevel: 0 });
}
/**
 * A wall that crossed the ship, from one place to another, with a door in it that somebody left ajar. Its top is torn: `high` says where.
 * It was built into a frame of the hull, and so much of that still stands.
 */
interface Wall { seed: number; from: number; to: number; high: (x: number) => number; door: number; open: number; post: number }
/** One piece of such a wall, above y = low: a core of insulation, pale panels in front, and outer plate behind. */
function wallPiece(k: Kit, high: Wall['high'], a: number, b: number, low: number, r: Dice): void {
  const front: V3 = [0, 0, 1], back: V3 = [0, 0, -1], face = 0.0102;
  /** The upper edge from x0 to x1: how far it may be below the top of the wall, or above it. */
  const torn = (x0: number, x1: number, n: number, down: number, up: number, z: number): V3[] =>
    list(n + 1, i => { const x = mix(x0, x1, i / n); return lean(x, max(low + 0.02, high(x) - some(r, -up, down)), z); });
  sheet(k, [lean(a, low, -0.01), ...torn(a, b, max(3, round((b - a) / 0.03)), 0.022, 0.022, -0.01), lean(b, low, -0.01)], front, 0.02, FOAM,
    DARK);
  // in front: panels in three rows
  const columns = max(1, round((b - a) / 0.1)), rows = [low, 0.1, 0.2, 9].filter((y, i) => !i || y > low + 0.03);
  for (let i = 0; i < columns; i++) for (let j = 0; j < rows.length - 1; j++) {
    const x0 = mix(a, b, i / columns) + 0.0016, x1 = mix(a, b, (i + 1) / columns) - 0.0016, y0 = rows[j] + 0.0016,
      y1 = rows[j + 1] - 0.0016;
    const top = min(high(x0), high(x1)), whole = y1 < top - 0.01, of = r() < 0.8 ? PALE : STEEL;
    if (y0 > top - 0.03 || r() > (whole ? 0.92 : 0.8)) continue;
    const edge = torn(x0, x1, 3, 0.05, -0.004, face).map((p): V3 => [p[0], max(p[1], y0 + 0.012), p[2]]);
    const upper = whole ? [lean(x0, y1, face), lean(x1, y1, face)] : edge;
    sheet(k, [lean(x0, y0, face), ...upper, lean(x1, y0, face)], front, 0.006, of);
    if (!whole || j > 1) continue;
    const mid = lean((x0 + x1) / 2, (y0 + y1) / 2, face + 0.0066), wide = x1 - x0;
    const put = (x: number, y: number, p: V2[], st: Stuff): void => patch(k, add(mid, [x, y, 0]), front, UP, p, st);
    if (j) put(0, 0.03, leaning(wide, 0.012), DEAD);
    else put(-0.01, -0.028, leaning(wide * 0.6, 0.0065), lamp(r, 0.65));
    if (r() > 0.4) continue;
    for (const q of [-1, 0, 1]) put(q * 0.014 + (j ? -0.012 : 0.004), j ? -0.012 : 0.012, leaning(0.006, 0.032, 0.0015), HOLLOW);
  }
  // behind: large plates
  const plates = max(1, round((b - a) / 0.16));
  for (let i = 0; i < plates; i++) {
    const x0 = mix(a, b, i / plates) + 0.001, x1 = mix(a, b, (i + 1) / plates) - 0.001;
    sheet(k, [lean(x0, low, -face), ...torn(x0, x1, 2, 0.055, 0, -face), lean(x1, low, -face)], back, 0.006, SKIN);
    if (low > 0 || r() > 0.7) continue;
    for (const q of [-1, 0, 1]) {
      patch(k, lean((x0 + x1) / 2 + q * 0.016, 0.13, -face - 0.0066), back, UP, leaning(0.007, 0.046, 0.002), HOLLOW);
    }
  }
}
function bulkhead(k: Kit, o: Wall): void {
  const r = rand(o.seed * 17 + 9), edge = DOOR.w / 2 + 0.018, mid = DOOR.sill + DOOR.h / 2, { from, to, high, door } = o;
  wallPiece(k, high, from, door - edge, -0.01, r);
  wallPiece(k, high, door + edge, to, -0.01, r);
  wallPiece(k, high, door - edge, door + edge, DOOR.sill + DOOR.h + 0.014, r);
  const opening = k.at(door + mid * LEAN, mid, 0.002);
  doorway(opening, r);
  leaf(opening, -o.open);
  frame(k.at(from - 0.012, -0.01, 0), upTo({ high: o.post, reach: o.post * 0.7, deep: 0.05, bays: 5 }, 0.72), 0, 0.034, DARK, r, 0.5);
  // a duct along the front, and what hangs down
  const y = 0.236;
  for (const [a, b] of [[from - 0.01, door - edge - 0.02], [door + edge + 0.03, to + 0.05]]) {
    if (high((a + b) / 2) < y) continue;
    k.tube([lean(a, y, 0.028), lean(b, y - 0.004, 0.028), lean(b + 0.012, y - 0.012, 0.04)], 0.0085, 6, STEEL, { caps: true });
  }
  for (let i = 0; i < 7; i++) {
    const x = mix(from, to, some(r, 0.04, 0.96)), top = high(x) - 0.012;
    hang(k, lean(x, top, 0.014), [some(r, -0.02, 0.02), 0.01, some(r, 0.02, 0.05)], top * some(r, 0.4, 0.92), r);
  }
  // the floor in front of it, dust, and what grows there
  k.at(door, 0, 0.045).block(DOOR.w + 0.07, 0.008, 0.07, DARK, { bevel: 0.002 });
  drift(k.at(mix(from, door, 0.35), 0, 0.02, 80), 0.05, abs(door - from) * 0.5, 0.04, o.seed);
  drift(k.at(mix(to, door, 0.4), 0, -0.03, 96), 0.05, abs(door - to) * 0.5, 0.045, o.seed + 1);
  growth(k.at(door + edge + 0.03, 0.006, 0.035), 0.03, 4, 0.024, r);
  const wild = mix(from, door, 0.5), [gx, gy, gz] = lean(wild, high(wild) * 0.86, 0.016);
  growth(k.at(gx, gy, gz, 0, 90), 0.032, 4, 0.026, r);
}

// ---- a corridor that ends in the air ---------------------------------------------------------------------
/** The same outline with points in between on its long sides, so that they can tear. */
const finer = (p: V2[]): V2[] => p.flatMap((a, j) => {
  const b = p[(j + 1) % p.length], n = hypot(b[0] - a[0], b[1] - a[1]) > 0.05 ? 3 : 1;
  return list(n, (i): V2 => [mix(a[0], b[0], i / n), mix(a[1], b[1], i / n)]);
});
/** It rises out of the dust by so many degrees. Everything in it is drawn along +x, and its outline stands across that. */
function corridor(k: Kit, long: number, rise: number, seed: number): void {
  const r = rand(seed * 23 + 3), w = 0.128, h = 0.17, tube = k.at(-long * 0.5, 0, 0, 0, 0, rise);
  const inner = finer(leaning(w, h, 0.02)), outer = inset(inner, -0.012), n = inner.length;
  const ring = (p: V2[], x: (j: number) => number): V3[] => p.map(([z, y], j) => [x(j), y + h / 2, -z]),
    at = (x: number) => (): number => x;
  const jag = inner.map((_, j) => long + (j % 2 ? some(r, 0.01, 0.06) : some(r, -0.05, 0))), end = (j: number): number => jag[j],
    short = (j: number): number => jag[j] - 0.012;
  /** Whether a strip of the outline lies along its top (1) or its bottom (-1). */
  const level = (j: number, s: 1 | -1): boolean => min(s * inner[j][1], s * inner[(j + 1) % n][1]) > h / 2 - 0.001;
  tube.loft([ring(outer, at(0)), ring(outer, short)], (_, j) => (level(j, 1) ? DARK : SKIN), { crease: 0 });
  tube.loft([ring(inner, at(0)), ring(inner, end)].map(reversed), (_, j) => (level((2 * n - 2 - j) % n, -1) ? DARK : PALE), { crease: 0 });
  tube.loft([ring(outer, short), ring(inner, end)], FOAM, { crease: 0 });
  // frames round it; between them windows, and strips along the ceiling within
  const low = leaning(w + 0.022, h + 0.022, 0.024), high = leaning(w + 0.044, h + 0.044, 0.03),
    frames = [0.03, 0.3, 0.57, 0.84].map(q => q * long);
  frames.forEach((x, i) => {
    tube.loft([ring(low, at(x - 0.012)), ring(high, at(x - 0.009)), ring(high, at(x + 0.009)), ring(low, at(x + 0.012))],
      i % 2 ? DARK : STEEL, { crease: 0 });
    if (i === frames.length - 1) return;
    const mid = x + long * 0.135;
    for (const s of [1, -1]) {
      const wall = tube.at(mid, h / 2, s * (w / 2 + 0.0125), s > 0 ? 0 : 180, -s * SLOPE);
      wall.at(0, 0.022, 0).window(0, 0, STEEL, r() < 0.5 ? lamplight('#93b878') : HOLLOW,
        { outline: leaning(0.062, 0.05, 0.01), rim: 0.005 });
      wall.at(0, -0.042, 0.0008).patch(0.1, 0.014, DEAD);
      patch(tube, [mid, h - 0.0006, s * 0.3 * w - LEAN * h * 0.5], [0, -1, 0], [1, 0, 0], leaning(0.009, 0.075), lamp(r, 0.75));
    }
  });
  for (let i = 0; i < 9; i++) {
    patch(tube, [long * (0.32 + i * 0.075), 0.0008, LEAN * h * 0.5], UP, [1, 0, 0], leaning(w * 0.6, 0.012), HOLLOW);
  }
  tube.at(long * 0.28, h + 0.012, 0.03).block(long * 0.5, 0.02, 0.03, STEEL, { bevel: 0.004 });
  // the floor goes on, bent; cables hang out; two claws of a frame still hold it
  for (const [z, l, bend] of [[0.055, 0.09, -16], [0.018, 0.18, -26], [-0.018, 0.06, -9]]) {
    tube.at(long - 0.02, 0.004, z, 0, 0, bend).block(l, 0.007, 0.034, DARK, { bevel: 0.0015, bottom: true });
  }
  for (let i = 0; i < 7; i++) {
    const from = tube.where([long - 0.012, i % 2 ? h * 0.94 : 0.004, some(r, -0.045, 0.045)]);
    hang(k, from, [some(r, 0.01, 0.06), 0.005, some(r, -0.02, 0.02)], max(0.04, from[1] * some(r, 0.4, 0.95)), r);
  }
  const under = tube.where([long * 0.68, 0, 0]), low1 = tube.where([long * 0.16, 0.08, w * 0.5 + 0.013]);
  cradle(k.at(under[0], 0, 0), 0.115, under[1] + 0.12, r);
  drift(k.at(-long * 0.42, 0, 0.06, 20), 0.12, 0.1, 0.06, seed);
  drift(k.at(-long * 0.44, 0, -0.08, -30), 0.1, 0.09, 0.05, seed + 4);
  growth(tube.at(long * 0.62, h + 0.013, -0.03), 0.045, 5, 0.03, r);
  growth(k.at(low1[0], low1[1], low1[2], 0, 76), 0.034, 4, 0.026, r);
}

// ---- decks that came down --------------------------------------------------------------------------------
/**
 * A piece of deck, its top at the height of `k`: what one walks on, insulation, and beams below. Its outline is seen from above (x, z).
 * `bare`: with nothing on it.
 */
function layer(k: Kit, outline: V2[], thick: number, top: Stuff, beams: number, r: Dice, bare = false): void {
  const at = (p: V2[], y: number): V3[] => p.map(([x, z]) => [x, y, z]), flip = ([x, z]: V2): V2 => [x, -z];
  const p = facing(at(outline, 0))[1] > 0 ? outline : reversed(outline), narrow = inset(p.map(flip), 0.0025).map(flip);
  const rings = [at(p, -thick), at(p, -thick * 0.35), at(p, -0.0025), at(narrow, 0)];
  k.loft(rings, b => (b ? top : FOAM), { crease: 20, start: true, end: true, worn: b => b === 2 });
  const xs = p.map(q => q[0]), zs = p.map(q => q[1]), [x0, x1, z0, z1] = [min(...xs), max(...xs), min(...zs), max(...zs)], wide = z1 - z0;
  for (let i = 0; i < beams; i++) {
    const x = mix(x0, x1, (i + 0.5) / beams), near = p.filter(q => abs(q[0] - x) < (x1 - x0) * 0.4).map(q => q[1]), y = -thick - 0.007;
    k.bar([x, y, min(...near) + 0.01 - some(r, 0, 0.03)], [x, y, max(...near) - 0.01 + some(r, 0, 0.03)], 0.014, 0.012, DARK);
  }
  if (bare) return;
  // seams, slots and a strip of light, to give the feet something to do
  const n = max(2, round((x1 - x0) / 0.12)), mid = (z0 + z1) / 2,
    put = (x: number, z: number, q: V2[], of: Stuff): void => patch(k, [x, 0.0008, z], UP, [0, 0, 1], q, of);
  for (let i = 0; i < n; i++) {
    const x = mix(x0, x1, (i + 0.5) / n);
    if (i) put(mix(x0, x1, i / n), mid, leaning(0.0035, wide * 0.62), HOLLOW);
    if (r() < 0.6) for (const q of [-0.03, -0.01, 0.01, 0.03]) put(x + q, mid + wide * 0.16, leaning(0.008, wide * 0.22), HOLLOW);
    put(x, mid - wide * 0.24, leaning(0.05, 0.008), lamp(r, 0.55));
  }
}
/** Several decks, one on top of the other: crushed at one side, and standing open at the other like the pages of a book. */
function pages(k: Kit, seed: number, decks: [open: number, long: number, wide: number][]): void {
  const r = rand(seed * 7 + 5), x0 = -0.2, tops = [0, 2, 3, 6].map(i => FLOOR[i]);
  decks.forEach(([open, long, wide], i) => {
    const here = k.at(x0 + i * 0.016, 0.02 + i * 0.026, some(r, -0.03, 0.03), some(r, -7, 7), 0, open), half = wide / 2, n = 6;
    const torn = list(n, (j): V2 => [long + (j % 2 ? some(r, 0, 0.045) : some(r, -0.05, 0)), mix(-half, half, j / (n - 1))]);
    const flank = (s: number): V2[] => [[0, s * half * some(r, 0.8, 1)], [long * 0.5, s * half * some(r, 0.9, 1.1)]];
    layer(here, [...flank(-1), ...torn, ...reversed(flank(1))], 0.016, tops[i % 4], 4, r);
    if (!i) return;
    // what was crushed between them, and what hangs out
    for (const metal of [STEEL, DARK]) {
      const [x, y, z] = here.where([long * some(r, 0.35, 0.8), -0.02, some(r, -0.35, 0.35) * wide]),
        room = (open - decks[i - 1][0]) * 0.016 * (x - x0) + 0.03;
      k.bar([x - 0.012, max(0, y - room), z], [x + 0.01, y, z + some(r, -0.01, 0.01)], 0.016, 0.016, metal);
    }
    for (let j = 0; j < 3; j++) {
      const from = here.where([long * some(r, 0.9, 1), -0.012, some(r, -0.4, 0.4) * wide]);
      hang(k, from, [some(r, 0, 0.04), 0, some(r, -0.02, 0.02)], from[1] * some(r, 0.4, 0.95), r);
    }
    if (i < decks.length - 1) return;
    here.rail([[0.03, 0, -half * 0.8], [long * 0.55, 0, -half * 0.86]], 0.07, STEEL, { gap: 0.075, r: 0.0028 });
    growth(here.at(long * 0.62, 0.001, half * 0.35), 0.045, 5, 0.03, r);
  });
  const wide = decks[0][2];
  drift(k.at(x0 + 0.02, 0, 0.02, 8), 0.1, wide * 0.6, 0.07, seed);
  drift(k.at(0.02, 0, wide * 0.46, 82), 0.06, 0.16, 0.035, seed + 2);
  growth(k.at(0.06, 0.022, wide * 0.3), 0.04, 4, 0.026, r);
}
/** A piece of the deck above that stayed where it was, on two frames, with its cables hanging down like rain. */
function remnant(k: Kit, seed: number, wide: number, deep: number, high: number, cables: number): void {
  const r = rand(seed * 11 + 2), w = wide / 2, d = deep / 2, deck = k.at(0, high, 0, 0, some(r, 2, 6), some(r, -7, 7));
  const arch: Arch = { high: high * 1.02, reach: deep * 0.8, deep: 0.046, bays: 5 };
  frame(k.at(w * 0.82, -0.01, -d - 0.02, -90), upTo(arch, 0.94), 0, 0.028, STEEL, r, 0.6);
  frame(k.at(-w * 0.82, -0.01, -d - 0.02, -90), upTo(arch, 0.8), 0, 0.028, DARK, r, 0.6);
  const front = list(8, (j): V2 => [mix(-w, w, j / 7), d * 0.8 + (j % 2 ? some(r, 0.02, 0.07) : some(r, -0.06, 0.01))]);
  layer(deck, [[-w, -d], ...front, [w, -d]], 0.018, FLOOR[seed % 2 ? 2 : 0], 5, r);
  /** A place on its underside: t across, q towards the front. */
  const under = (t: number, q: number): V3 => deck.where([mix(-w, w, t) * 0.94, -0.03, mix(-d * 0.7, d * 0.75, q)]);
  for (let i = 0; i < cables; i++) {
    const t = (i + some(r, 0.1, 0.9)) / cables, from = under(t, r()), long = r() < 0.45 ? from[1] - 0.003 : from[1] * some(r, 0.3, 0.9);
    if (i % 4 === 1) swag(k, from, under(clamp(t + some(r, 0.15, 0.4)), r()), from[1] * some(r, 0.3, 0.7), r, 0.0042);
    else hang(k, from, [some(r, -0.02, 0.02), 0, some(r, -0.02, 0.02)], long, r, some(r, 0.0034, 0.0058));
  }
  for (let i = 0; i < 3; i++) lying(k, [some(r, -0.14, 0.14), 0.004, some(r, -0.05, 0.08)], 0.2, r);
  deck.rail([[-w * 0.95, 0, -d * 0.8], [-w * 0.95, 0, d * 0.5], [-w * 0.2, 0, d * 0.62]], 0.07, STEEL, { gap: 0.08, r: 0.0028 });
  const [lx, ly, lz] = deck.where([w * 0.55, -high * 0.62, d * 0.84]), [gx, gy, gz] = deck.where([-w * 0.35, -0.004, d * 0.84]);
  k.at(lx, ly, lz, 0, 7, 5).ladder(0.036, high * 0.6, STEEL, 0.024);
  drift(k.at(-w * 0.8, 0, -d, 30), 0.09, 0.08, 0.045, seed);
  drift(k.at(w * 0.8, 0, -d * 0.8, -40), 0.08, 0.07, 0.035, seed + 3);
  growth(deck.at(w * 0.1, 0.001, d * 0.3), 0.045, 4, 0.028, r);
  growth(k.at(gx, gy, gz, 0, 80), 0.026, 3, 0.022, r);
}

// ---- high ground: decks pressed together like layers of rock ----------------------------------------------
/** As high as the tables of rock that are the high ground of other planets, and as level on top. */
const TOP = 0.334;
/** The outline of a deck that broke off all round: a few long sides, and torn edges between them. */
function ragged(wide: number, r: Dice): V2[] {
  const n = 7, off = r() * TAU, corners = list(n, (i): V2 => {
    const a = off + ((i + some(r, -0.22, 0.22)) * TAU) / n, d = wide * some(r, 0.84, 1.08);
    return [sin(a) * d, cos(a) * d];
  });
  return corners.flatMap((a, i) => {
    const b = corners[(i + 1) % n], out = unit([a[0] + b[0], 0, a[1] + b[1]]), torn = i % 2 ? list(3, (j): V2 => {
      const t = (j + 1) / 4 + some(r, -0.06, 0.06), d = j % 2 ? some(r, 0.01, 0.035) : some(r, -0.045, -0.012);
      return [mix(a[0], b[0], t) + out[0] * d, mix(a[1], b[1], t) + out[2] * d];
    }) : [];
    return [a, ...torn];
  });
}
/**
 * What was a dozen storeys is a cliff now: dark along its sides and pale on top, or nobody would see from above that it is high ground.
 * `plates` lie on top, for whoever wants to build there: where, how long, how wide, and how they are turned.
 */
function strata(k: Kit, seed: number, plates: [x: number, z: number, long: number, wide: number, turn: number][]): void {
  const r = rand(seed * 47 + 11), heights = [0.045, 0.095, 0.155, 0.2, 0.262, TOP - 0.01], n = heights.length;
  const at = (a: number, d: number, y: number): V3 => [sin(a) * d, y, cos(a) * d];
  k.at(0, -0.05, 0).prism(ngon(9, 0.27, seed * 17), TOP + 0.02, HOLLOW, { bevel: 0, corner: 0 });
  heights.forEach((y, i) => {
    const last = i === n - 1, wide = mix(0.415, 0.345, i / (n - 1)) * (last ? 1 : some(r, 0.94, 1.05)), sway = last ? 0 : 3;
    const here = k.at(some(r, -0.02, 0.02), y, some(r, -0.02, 0.02), 0, some(r, -sway, sway), some(r, -sway, sway));
    layer(here, ragged(wide, r), 0.017, toned(FLOOR[(i * 4 + seed) % 9], last ? 0.8 : 0.6), 0, r, true);
    // what was crushed below it: posts, pieces of beam, pipes that stick out, and cables
    const low = i ? heights[i - 1] : 0, room = y - low;
    for (let j = 0; j < 7; j++) {
      const a = ((j + r()) / 7) * TAU, d = some(r, 0.29, 0.34), fall = some(r, -0.05, 0.05), thick = some(r, 0.012, 0.022);
      k.bar(at(a, d, low - 0.004), at(a + fall * 3, d + fall * 0.5, y - 0.014), thick, thick, pick(r, [STEEL, DARK, SKIN]));
    }
    for (let j = 0; j < 2; j++) {
      const a = r() * TAU, d = wide + some(r, -0.03, 0.05), thick = room * some(r, 0.16, 0.26), mid = low + room * 0.45;
      k.tube([at(a, 0.24, mid), at(a, d - 0.03, mid), at(a + 0.06, d, mid - thick * 0.6)], thick, 6, pick(r, [STEEL, DARK, CABLES[2]]),
        { crease: 65 });
      const end = at(a + 0.06, d, mid - thick * 0.6), on = add(end, sub(end, at(a, d - 0.03, mid)));
      k.along(end, on).round([[thick, 0], [0, 0]], 6, r() < 0.3 ? LIGHT : HOLLOW, { crease: 0 });
    }
    if (i) { const a = r() * TAU; hang(k, at(a, wide - 0.01, y - 0.02), [sin(a) * 0.03, 0, cos(a) * 0.03], y * some(r, 0.5, 0.95), r); }
  });
  plates.forEach(([x, z, long, wide, turn], i) => {
    layer(k.at(x, TOP, z, turn), leaning(long, wide, 0.012), 0.012, i % 2 ? PALE : STEEL, 0, r);
  });
  const line = upTo({ high: 0.56, reach: 0.34, deep: 0.048, bays: 7 }, 0.8), beside = seed * 1.9;
  frame(k.at(...at(beside, 0.4, -0.01), degrees(beside) + 90), line, 0, 0.03, STEEL, r, 0.6);
  for (const a of [0.7, 2.6, 4.4]) drift(k.at(...at(a + seed, 0.36, 0), degrees(a + seed)), 0.09, 0.15, 0.05, seed + a);
  for (const a of [1.5, 3.7]) growth(k.at(...at(a + seed, 0.3, TOP - 0.008)), 0.04, 4, 0.028, r);
}

// ---- broken ground: something came up through the deck -----------------------------------------------------
/** A hole where the plates were torn open from below. They stand round it like petals, and one looks down past broken beams and pipes. */
function burst(k: Kit, seed: number, wide: number, petals: number): void {
  const r = rand(seed * 59 + 13), low = 0.024, at = (a: number, d: number, y: number): V3 => [sin(a) * d, y, cos(a) * d];
  const rim = list(petals, () => wide * some(r, 0.86, 1.12)), turn = r() * TAU, step = TAU / petals;
  k.face(list(petals, i => at(turn + i * step, rim[i] * 1.05, low)), HOLLOW);
  // plates bent up and over: from the edge of the hole outwards, narrower and more ragged towards the tip
  rim.forEach((d, i) => {
    const a = turn + i * step + some(r, -0.08, 0.08), high = some(r, 0.07, 0.17), out = some(r, 0.05, 0.13), w = d * step * 0.46,
      of = pick(r, FLOOR), n = 4;
    const edge = (t: number, side: number, y: number): V3 => {
      const c = w * (1 - 0.62 * t) * side + 0.012 * sin(t * 9 + i) * t, far = d + out * t ** 1.5,
        tip = t > 0.9 ? side * some(r, -0.02, 0.02) : 0;
      return add(at(a, far, low + high * sin(t * 1.9) + tip + y), [cos(a) * c, 0, -sin(a) * c]);
    };
    const rings = list(n, j => j / (n - 1)).map(t => [edge(t, -1, 0), edge(t, 1, 0), edge(t, 1, 0.007), edge(t, -1, 0.007)]);
    band(k, rings, of, 24);
    const flat = list(3, j => edge(0, j - 1, 0.001)),
      back = [...flat, at(a + step * 0.4, d + 0.1, low - 0.012), at(a - step * 0.4, d + 0.1, low - 0.012)];
    sheet(k, back, UP, 0.006, pick(r, FLOOR));
  });
  // what ran below: beams that broke off, pipes that still drip, and cables that came up with it
  for (let i = 0; i < 3; i++) {
    const a = turn + (i * PI) / 3 + 0.3, gap = some(r, 0.02, 0.12);
    for (const s of [1, -1]) {
      const from = at(a, s * wide * 1.02, low + 0.012), to = at(a + some(r, -0.15, 0.15), s * gap, low + some(r, 0, 0.03));
      k.bar(from, to, 0.022, 0.018, i % 2 ? toned(DARK, 0.7) : BEAM);
    }
  }
  for (let i = 0; i < 4; i++) {
    const a = r() * TAU, thick = some(r, 0.009, 0.016),
      path = [at(a, wide * 1.02, low + 0.006), at(a, wide * 0.6, low + 0.008), at(a + 0.12, wide * 0.4, low + some(r, 0.02, 0.09))];
    k.tube(path, thick, 6, pick(r, [STEEL, DARK, CABLES[2]]), { crease: 65 });
    k.along(path[2], add(path[2], sub(path[2], path[1]))).round([[thick, 0], [0, 0]], 6, i % 2 ? HOLLOW : LIGHT, { crease: 0 });
  }
  for (let i = 0; i < 6; i++) {
    const a = r() * TAU, long = some(r, 0.12, 0.24), n = 5, up = some(r, 0.05, 0.14);
    const path = list(n + 1, j => j / n).map(t => at(a + 0.3 * t, wide * 0.75 + long * t, low + up * sin(t * PI) * (1 - t * 0.4)));
    cable(k, path, some(r, THIN, 0.0055), pick(r, CABLES));
  }
  for (let i = 0; i < 12; i++) {
    const a = r() * TAU, d = some(r, wide * 1.3, 0.42), size = some(r, 0.01, 0.026),
      here = k.at(...at(a, d, 0.014 + size * 0.2), r() * 360, some(r, -112, -50), some(r, -25, 25));
    here.plate(leaning(size * 1.7, size), 0.003, pick(r, FLOOR), { bevel: 0 });
  }
  const [gx, , gz] = at(turn + 2, wide * 1.3, 0);
  growth(k.at(gx, 0.02, gz), 0.04, 4, 0.026, r);
}

// ---- a wood of cable, and pipes that drip light ----------------------------------------------------------
/** A trunk of cables that was torn off high up. They stand by themselves, and spill over. */
function trunk(k: Kit, seed: number, high: number, n: number): void {
  const r = rand(seed * 19 + 7), slant: V2 = [some(r, -0.2, 0.2), some(r, -0.2, 0.2)],
    spine = (t: number): V3 => [slant[0] * high * t * t, high * t, slant[1] * high * t * t];
  for (let i = 0; i < 6; i++) {
    const foot = some(r, 0.03, 0.065), path = list(7, (j): V3 => {
      const t = j / 6, q = 0.013 + foot * (1 - t) ** 7 + 0.012 * t ** 4, a = (i / 6) * TAU + t * 3.2;
      return add(spine(t), [sin(a) * q, j ? 0 : -0.008, cos(a) * q]);
    });
    cable(k, path, some(r, 0.0062, 0.0098), CABLES[i % CABLES.length]);
  }
  for (const t of [0.34, 0.76]) k.at(...spine(t), 20).round([[0.021, 0], [0.024, 0.004], [0.021, 0.012]], 7, STEEL, { crease: 20 });
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + some(r, -0.4, 0.4), far = high * some(r, 0.12, 0.42), rise = high * some(r, 0.02, 0.16),
      top = spine(some(r, 0.86, 1)), steps = 7;
    const down = r() < 0.5 ? high * 0.98 : high * some(r, 0.35, 0.85), path = list(steps + 1, (j): V3 => {
      const t = j / steps, out = far * (1 - (1 - t) ** 1.8), up = rise * sin(min(1, t * 1.7) * PI) * (1 - t);
      return add(top, [sin(a) * out, up - down * t ** 2.1, cos(a) * out]);
    });
    cable(k, path, some(r, 0.0032, 0.0056), pick(r, CABLES));
    if (down < high * 0.9 && r() < 0.4) k.at(...path[steps]).ball(0.005, r() < 0.4 ? LIGHT : DARK, 4, 2);
  }
  drift(k, 0.075, 0.065, 0.02, seed);
}
/** A pipe of a bundle: how far beside the others and above them, how thick, and what part of the way it still goes. */
type Pipe = [z: number, y: number, thick: number, to: number];
/** A bundle of pipes that comes up out of the deck, crosses a gap on two claws, and ends in the air. It leaks. */
function pipes(k: Kit, seed: number, long: number, high: number, run: Pipe[], drips: number): void {
  const r = rand(seed * 29 + 4), x0 = -long / 2;
  run.forEach(([z, y, thick, to], i) => {
    const top = high + y, bend = 0.03 + thick, end = x0 + long * to, sag = (x: number): number => top - 0.02 * sin(((x - x0) / long) * PI),
      mid = mix(x0, end, 0.55);
    const path: V3[] = [
      [x0, -0.01, z], [x0, top - bend, z], [x0 + bend * 0.3, top - bend * 0.3, z], [x0 + bend, top, z], [mid, sag(mid), z],
      [end, sag(end) - 0.004, z + some(r, -0.008, 0.008)],
    ];
    k.tube(path, thick, 6, i % 3 === 1 ? CABLES[2] : i % 2 ? DARK : STEEL, { crease: 65 });
    const collar: V2[] = [[thick, 0], [thick * 1.3, 0.001], [thick * 1.3, 0.01], [thick, 0.011]];
    if (thick > 0.012) for (const [p, q] of [[path[1], path[0]], [path[4], path[5]]]) k.along(p, q).round(collar, 6, DARK, { crease: 20 });
    const mouth = k.along(path[5], add(path[5], sub(path[5], path[4])));
    mouth.round([[thick, 0], [thick * 0.7, 0]], 6, DARK, { crease: 0 });
    mouth.at(0, -0.001, 0).round([[thick * 0.72, 0], [0, 0]], 6, i % 2 ? HOLLOW : LIGHT, { crease: 0 });
  });
  cradle(k.at(x0 + long * 0.5, 0, 0), 0.055, high * 1.1, r);
  // it leaks along its underside, and at its end: threads of light, and what they have built on the floor since
  for (let i = 0; i < drips; i++) {
    const [z, y, thick, to] = run[i % 2 ? 0 : i % run.length], end = x0 + long * to,
      x = i ? mix(x0 + 0.05, end, some(r, 0.1, 0.98)) : end + 0.002;
    const top = high + y - thick - 0.01, lands = i % 3 === 0, low = lands ? 0.006 : top * some(r, 0.25, 0.75),
      side = z + some(r, -0.5, 0.5) * thick;
    k.tube([[x, top, side], [x, mix(top, low, 0.3), side], [x, low, side]], [0.0034, 0.0014, 0.0022], 3, LIGHT, { crease: 80 });
    if (!lands) { k.at(x, low - 0.004, side).ball(0.0036, LIGHT, 4, 2); continue; }
    for (let j = 0; j < 5; j++) {
      const a = j * 2.4 + r(), d = 0.026 * sqrt(j / 5), s = mix(0.0115, 0.006, j / 5) * some(r, 0.8, 1.25),
        tall = mix(0.034, 0.005, j / 5) * some(r, 0.7, 1.3);
      k.at(x + sin(a) * d, -0.002, side + cos(a) * d, r() * 360, some(r, -8, 8)).prism(ngon(5, s), tall, CRUST[min(2, floor(j / 2))],
        { bevel: 0, corner: 0, taper: 0.3, crease: 0 });
    }
  }
  drift(k.at(x0, 0, 0, 20), 0.07, 0.07, 0.03, seed);
  growth(k.at(x0 + 0.06, 0.004, 0.05), 0.03, 4, 0.022, r);
}

// ---- small things ----------------------------------------------------------------------------------------
/** Torn plate, a grating, a piece of a beam, cable: what the wind has swept together. */
function scrap(k: Kit, seed: number, n: number): void {
  const r = rand(seed * 37 + 2);
  drift(k, 0.085, 0.07, 0.022, seed);
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + r(), d = 0.055 * sqrt((i + 0.3) / n), s = some(r, 0.024, 0.054);
    const here = k.at(sin(a) * d, some(r, 0.006, 0.02), cos(a) * d, r() * 360, some(r, -68, -12), some(r, -22, 22));
    const torn = list(4, (j): V2 => [mix(0.86, -0.6, j / 3) * s, s * (0.5 + some(r, -0.3, 0.3))]);
    here.plate([...leaning(s * 1.5, s).slice(0, 2), ...torn], 0.0045, pick(r, [SKIN, STEEL, PALE, DARK]), { bevel: 0.0012, back: true });
    if (i % 3 === 0) for (const x of [-0.4, -0.13, 0.14, 0.41]) here.at(x * s, -s * 0.1, 0.005).patch(s * 0.13, s * 0.5, HOLLOW);
  }
  k.bar([-0.08, 0.008, some(r, -0.03, 0.03)], [0.06, some(r, 0.02, 0.045), some(r, -0.05, 0.05)], 0.013, 0.016, STEEL, { bevel: 0.002 });
  for (let i = 0; i < 2; i++) lying(k, [some(r, -0.05, 0.05), 0.012, some(r, -0.04, 0.04)], 0.16, r);
}
/** Insulation that came up through the deck, and found that it liked the light: x, z, how wide, how many plants, and how large. */
type Wild = [x: number, z: number, wide: number, n: number, size: number];
function colony(k: Kit, seed: number, spots: Wild[]): void {
  const r = rand(seed * 41 + 8);
  for (const [x, z, wide, n, size] of spots) growth(k.at(x, 0.002, z), wide, n, size, r);
}

// ---- her decks -------------------------------------------------------------------------------------------
const APOTHEM = TILE * 0.8660254, RIM = APOTHEM - 0.014;
/** How far a point is from the middle of the hexagon, in its own terms: APOTHEM at the rim. */
const hexed = (x: number, z: number): number => max(abs(x), abs(x) * 0.5 + abs(z) * 0.8660254);
/** What is left of a flat outline inside the hexagon. */
function within(outline: V2[]): V2[] {
  let p = outline;
  for (let i = 0; i < 6; i++) {
    const n: V2 = [cos((i * PI) / 3), sin((i * PI) / 3)], far = (q: V2): number => q[0] * n[0] + q[1] * n[1] - RIM;
    p = p.flatMap((a, j): V2[] => {
      const b = p[(j + 1) % p.length], d = far(a), e = far(b), t = d / (d - e), edge: V2 = [mix(a[0], b[0], t), mix(a[1], b[1], t)];
      return d <= 0 ? (e > 0 ? [a, edge] : [a]) : e <= 0 ? [edge] : [];
    });
  }
  return p.filter((a, j) => { const b = p[(j + 1) % p.length]; return hypot(a[0] - b[0], a[1] - b[1]) > 0.005; });
}
const inside = (p: V2[], x: number, z: number): boolean => {
  const turns = p.map(([a, b], i) => { const [c, d] = p[(i + 1) % p.length]; return (c - a) * (z - b) - (d - b) * (x - a); });
  return p.length > 2 && (turns.every(v => v >= 0) || turns.every(v => v <= 0));
};
const OXIDE: V3 = [0.37, 0.26, 0.2], SAND: V3 = [0.57, 0.52, 0.455], INNARDS: V3 = [0.22, 0.25, 0.27], FELT: V3 = [0.47, 0.39, 0.19];

interface Deck {
  name: string;
  seed: number;
  /** Which way the ship runs, in degrees. */
  heading: number;
  /** The frames under the floor: how far each lies from the middle, across the ship. */
  beams: number[];
  /** Where the plates between two frames are gone: after which frame, and from where to where along the ship. */
  open: [strip: number, from: number, to: number][];
  /** The deck above came down and slid over this one, from this far out. Below 0: on the other side. */
  upper: number;
  /** Dust against something: x, z, how far it reaches both ways, how high, and which way it lies. */
  drifts: [x: number, z: number, wide: number, long: number, high: number, turn: number][];
  /** The way out: lights in the floor. */
  way: V2[];
  wild: Wild[];
}
/** A plate where it lies: its outline, and the plane of its top. */
interface Slab { p: V2[]; top: (x: number, z: number) => number }

/** A piece of her decks. Everything along the ship is `u`, and everything across her is `v`. */
class Decking {
  readonly slabs: Slab[] = [];
  private readonly o: Deck;
  private readonly r: Dice;
  private readonly c: number;
  private readonly s: number;
  constructor(o: Deck) {
    this.o = o;
    this.r = rand(o.seed * 101 + 7);
    this.c = cos((o.heading * PI) / 180);
    this.s = sin((o.heading * PI) / 180);
  }
  /** From the ship's own directions to the tile, and back. */
  private out([u, v]: V2): V2 { return [u * this.c + v * this.s, v * this.c - u * this.s]; }
  private own(x: number, z: number): V2 { return [x * this.c - z * this.s, x * this.s + z * this.c]; }

  // ---- how high it is -------------------------------------------------------------------------------------
  /** The floor is flat in the middle, and buckled towards the rim. */
  level(x: number, z: number): number {
    const { seed } = this.o;
    return 0.008 + ease(0.36, 0.72, hypot(x, z)) * 0.03 * noise(x * 2.1 + seed * 3, 1, z * 2.1);
  }
  /** 1 where one looks down between the frames. At both ends dust has run into it. */
  hole(x: number, z: number): number {
    const { beams, open } = this.o, [u, v] = this.own(x, z);
    return max(0, ...open.map(([strip, from, to]) => {
      const a = beams[strip], b = beams[strip + 1], slant = (v - (a + b) / 2) * LEAN;
      return ease(0, 0.02, min(v - a, b - v)) * ease(-0.02, 0.1, min(u - slant - from, to + slant - u));
    }));
  }
  /** Dust lies in thin sheets where the wind lets it, and in drifts where something stops it. */
  dust(x: number, z: number): number {
    const { seed, drifts } = this.o, clear = 0.014 + 0.012 * ease(0.42, 0.12, hypot(x, z)),
      thin = 0.05 * fbm(x * 1.5 + seed * 7, 2, z * 2.1, 3) - clear;
    let y = min(thin, 0.012 + thin * 0.3);
    for (const [a, b, wide, long, high, turn] of drifts) {
      const t = (turn * PI) / 180, u = ((x - a) * cos(t) - (z - b) * sin(t)) / wide, v = ((x - a) * sin(t) + (z - b) * cos(t)) / long;
      const far = hypot(u, v * (v > 0 ? 1.6 : 0.8)) + 0.16 * noise(x * 7, seed, z * 7) + 0.07 * noise(x * 19, seed, z * 19);
      y = max(y, high * max(0, 1 - far) ** 1.15 - 0.004);
    }
    const ripples = 0.0015 * sin((x * 0.5 + z + 0.05 * noise(x * 6, 3, z * 6)) * 170);
    return this.level(x, z) + y + ripples;
  }
  /** The ground without the plates. */
  ground(x: number, z: number): number {
    const deep = this.hole(x, z), bed = this.level(x, z) - 0.014 - 0.06 * deep + 0.003 * noise(x * 17, this.o.seed, z * 17);
    return max(bed, this.dust(x, z) - 0.2 * ease(0, 0.7, deep));
  }
  /** What one stands on. */
  top(x: number, z: number): number {
    return this.slabs.reduce((y, q) => (inside(q.p, x, z) ? max(y, q.top(x, z)) : y), this.ground(x, z));
  }

  // ---- plates ---------------------------------------------------------------------------------------------
  /** Lays a plate: its outline, how it is tilted, how far above the level, how thick, and what of. `core` shows along its edge. */
  private lay(k: Kit, outline: V2[], tilt: V2, up: number, thick: number, of: Stuff, core = of): Slab | null {
    const p = within(outline), b = 0.0026, flip = ([x, z]: V2): V2 => [x, -z];
    if (p.length < 3) return null;
    const mx = p.reduce((a, q) => a + q[0], 0) / p.length, mz = p.reduce((a, q) => a + q[1], 0) / p.length, y0 = this.level(mx, mz) + up;
    const top = (x: number, z: number): number => y0 + tilt[0] * (x - mx) + tilt[1] * (z - mz);
    const ring = (q: V2[], d: number): V3[] => q.map(([x, z]) => [x, top(x, z) - d, z]), good = facing(ring(p, 0))[1] > 0 ? p : reversed(p);
    const upper = [ring(good, b), ring(inset(good.map(flip), b).map(flip), 0)],
      rings = core === of ? [ring(good, thick), ...upper] : [ring(good, thick), ring(good, thick * 0.3), ...upper];
    k.loft(rings, n => (n || core === of ? of : core), { crease: 25, end: true, worn: n => n === rings.length - 2 });
    const slab = { p: good, top };
    this.slabs.push(slab);
    return slab;
  }
  /** Something flat on a plate, if all of it fits. Its outline is in the ship's own directions. */
  private mark(k: Kit, on: Slab, p: V2[], of: Stuff): void {
    const q = p.map((a): V3 => { const [x, z] = this.out(a); return [x, on.top(x, z) + 0.0007, z]; });
    if (q.every(([x, , z]) => inside(on.p, x, z))) k.face(facing(q)[1] > 0 ? q : reversed(q), of);
  }
  /** The floor between two frames: plates of any length, laid end to end. */
  floor(k: Kit, strip: number): void {
    const { o, r } = this, a = o.beams[strip] + 0.018, b = o.beams[strip + 1] - 0.018, mid = (a + b) / 2;
    const open = (from: number, to: number): boolean => o.open.some(([n, u, v]) => n === strip && to > u + 0.02 && from < v - 0.02);
    for (let u = -0.95, l = 0; u < 0.9; u += l + 0.004) {
      l = pick(r, [0.17, 0.26, 0.26, 0.36, 0.44]);
      const [x, z] = this.out([u + l / 2, mid]), rough = 0.004 + 0.06 * ease(0.4, 0.72, hypot(x, z)),
        slant = (v: number): number => (v - mid) * LEAN;
      if (open(u, u + l) || hexed(x, z) > APOTHEM + 0.2) continue;
      const outline = chamfer([[u, a], [u + l, a], [u + l, b], [u, b]], 0.012).map(([e, v]) => this.out([e + slant(v), v])),
        of = pick(r, FLOOR);
      const slab = this.lay(k, outline, [some(r, -1, 1) * rough, some(r, -1, 1) * rough], some(r, -0.003, 0.001), 0.012, of);
      if (slab) this.furnish(k, slab, [u, l, a, b], of);
    }
  }
  /** What is on a plate of the floor: slots, tread or a lid, and a bolt in every corner. */
  private furnish(k: Kit, slab: Slab, [u, l, a, b]: [number, number, number, number], of: Stuff): void {
    const { r } = this, mid = (a + b) / 2, w = b - a, kind = r(), n = max(2, round((l - 0.05) / 0.03));
    const cell = (e: number, v: number, long: number, wide: number, st: Stuff): void =>
      this.mark(k, slab, rect(long, wide).map(([p, q]): V2 => [u + e + p + (v + q - mid) * LEAN, v + q]), st);
    const row = (long: number, wide: number, st: Stuff): void => {
      for (let i = 0; i < n; i++) cell(0.025 + ((i + 0.5) * (l - 0.05)) / n, mid, long, w * wide, st);
    };
    if (kind < 0.3) row(0.0125, 0.66, HOLLOW);
    else if (kind < 0.5) row(0.005, 0.7, toned(of, 0.66));
    else if (kind < 0.68) {
      cell(l / 2, mid, l * 0.5, w * 0.5, toned(of, 0.66));
      cell(l / 2, mid, l * 0.5 - 0.01, w * 0.5 - 0.01, of);
      cell(l / 2, mid + w * 0.12, l * 0.16, 0.008, HOLLOW);
    }
    for (const e of [0.02, l - 0.02]) for (const v of [a + 0.016, b - 0.016]) cell(e, v, 0.008, 0.008, BEAM);
  }
  /** A frame that runs under the floor from rim to rim, with holes in its flange. */
  beam(k: Kit, v: number): void {
    for (const [from, to] of [[-0.95, -0.32], [-0.32, 0.3], [0.3, 0.95]]) {
      const outline: V2[] = [[from, v - 0.017], [to, v - 0.017], [to, v + 0.017], [from, v + 0.017]];
      const slab = this.lay(k, outline.map(p => this.out(p)), [0, 0], 0.0045, 0.02, BEAM);
      if (!slab) continue;
      for (let u = from + 0.03; u < to; u += 0.062) this.mark(k, slab, leaning(0.011, 0.024).map(([e, f]): V2 => [u + f, v + e]), HOLLOW);
    }
  }
  /** The deck above, or what came down of it: thick, torn along its edge, and lying on whatever was under it. */
  above(k: Kit): void {
    const { o, r, s, c } = this, way = o.upper < 0 ? -1 : 1, edge = abs(o.upper);
    for (let u = -0.7, l = 0; u < 0.6; u += l + 0.006) {
      l = some(r, 0.2, 0.34);
      const lip = list(4, (i): V2 => [u + (l * i) / 3, way * (edge + some(r, -0.05, 0.05))]), tilt = some(r, -0.05, 0.12) * way;
      if (hexed(...this.out([u + l / 2, way * (edge + 0.1)])) > RIM) continue;
      const outline = [...lip, [u + l, way] as V2, [u, way] as V2].map(p => this.out(p));
      const slab = this.lay(k, outline, [tilt * s, tilt * c], 0.05 + some(r, -0.008, 0.01), 0.018, pick(r, FLOOR), FOAM);
      if (!slab) continue;
      for (let i = 0; i < 4; i++) {
        const slot = leaning(0.01, 0.05).map(([a, b]): V2 => [u + l * (0.24 + i * 0.18) + a, way * (edge + 0.12) + b]);
        this.mark(k, slab, slot, HOLLOW);
      }
      this.gap(k, slab, lip, way);
    }
  }
  /** Below its edge one looks into the dark, and at something that was crushed there. */
  private gap(k: Kit, slab: Slab, lip: V2[], way: number): void {
    const { r, s, c } = this, back = ([u, v]: V2, d: number): V2 => this.out([u, v + way * d]),
      foot = [lip[0], lip[3]].map(p => back(p, 0.045));
    if (foot.some(p => hexed(...p) > RIM)) return;
    const low = foot.map(([x, z]): V3 => [x, this.level(x, z) - 0.02, z]), high = foot.map(([x, z]): V3 => [x, slab.top(x, z) - 0.016, z]);
    const wall = [low[0], low[1], high[1], high[0]];
    k.face(dot(facing(wall), [-s * way, 0, -c * way]) > 0 ? wall : reversed(wall), HOLLOW);
    const a = back(lip[1], 0.05), b = back([lip[1][0] + some(r, -0.03, 0.03), lip[1][1]], -some(r, 0, 0.03));
    const pipe: V3[] = [[a[0], this.level(...a) + 0.02, a[1]], [b[0], this.level(...b) + some(r, 0.006, 0.02), b[1]]];
    k.tube(pipe, some(r, 0.005, 0.009), 5, r() < 0.5 ? STEEL : CABLES[2], { caps: true });
  }

  // ---- and everything else --------------------------------------------------------------------------------
  /** Where the floor lies open: pipes and cables, what is left of the bearers, and light along the edge. */
  below(k: Kit): void {
    const { o, r, s, c } = this, at = (u: number, v: number, y: number): V3 => {
      const [x, z] = this.out([u, v]);
      return [x, this.level(x, z) + y, z];
    };
    const run: [v: number, thick: number, of: Stuff][] = [
      [0.2, 0.017, STEEL], [0.38, 0.008, CABLES[2]], [0.5, 0.011, DARK], [0.63, 0.006, CABLES[3]], [0.82, 0.014, SKIN],
    ];
    for (const [strip, from, to] of o.open) {
      const a = o.beams[strip], b = o.beams[strip + 1], w = b - a, slant = w * LEAN * 0.5;
      for (const [v, thick, of] of run) {
        const loose = thick < 0.01 ? 0.02 : 0, u = (i: number): number => mix(from - 0.03, to + 0.03, i / 3);
        k.tube(list(4, i => at(u(i), a + v * w + some(r, -loose, loose), -0.044 + some(r, -0.003, 0.003))), thick, 5, of);
      }
      for (let u = from + 0.07; u < to - 0.02; u += 0.14) {
        if (r() < 0.75) k.bar(at(u - slant, a, -0.02), at(u + slant, b, -0.02), 0.018, 0.014, DARK);
      }
      for (const [v, side] of [[a + 0.0185, 1], [b - 0.0185, -1]]) for (let u = from + 0.03; u < to - 0.03; u += 0.075) {
        patch(k, at(u, v, -0.018), [s * side, 0, c * side], UP, rect(0.045, 0.008), lamp(r, 0.6));
      }
    }
  }
  /** Lights in the floor, one after the other, wherever the dust has left them free. */
  wayOut(k: Kit): void {
    const { way } = this.o;
    for (let i = 1; i < way.length; i++) {
      const [ax, az] = way[i - 1], [bx, bz] = way[i], n = floor(hypot(bx - ax, bz - az) / 0.058), a = atan2(bx - ax, bz - az);
      for (let j = 0; j < n; j++) {
        const x = mix(ax, bx, (j + 0.5) / n), z = mix(az, bz, (j + 0.5) / n), y = this.top(x, z) + 0.0008;
        if (hexed(x, z) > RIM - 0.02 || this.hole(x, z) > 0.05 || this.dust(x, z) > y - 0.0012) continue;
        const p = leaning(0.0085, 0.032).map(([u, v]): V3 => [x + u * cos(a) + v * sin(a), y, z - u * sin(a) + v * cos(a)]);
        k.face(facing(p)[1] > 0 ? p : reversed(p), lamp(this.r, 0.7));
      }
    }
  }
  /** What grows here, cables, and splinters of everything. */
  litter(k: Kit): void {
    const { r } = this, place = (from: number, to: number): V2 => {
      const a = r() * TAU, d = some(r, from, to);
      return [sin(a) * d, cos(a) * d];
    };
    // a trace of light in them keeps their colour out of the far side of the planet, which is painted after the brightest ground
    for (const [x, z, wide, n, size] of this.o.wild) growth(k.at(x, this.top(x, z) - 0.003, z), wide, n, size, r, 0.055);
    for (let i = 0; i < 5; i++) {
      const [x, z] = place(0.3, 0.58);
      lying(k, [x, this.top(x, z) + 0.004, z], 0.17, r, some(r, 0.003, 0.0052));
    }
    for (let i = 0; i < 22; i++) {
      const [x, z] = place(0.16, 0.66), s = some(r, 0.006, 0.017);
      if (hexed(x, z) > RIM - 0.02) continue;
      const here = k.at(x, this.top(x, z) + s * 0.2, z, r() * 360, some(r, -112, -62), some(r, -25, 25));
      here.plate(leaning(s * 1.6, s), 0.0022, pick(r, FLOOR), { bevel: 0 });
    }
  }
}
/** Along the edge of the hexagon one sees the decks below: how far the side stands back at a height, 0 where a deck ends. */
const recess = (y: number): number => {
  const t = (-y - 0.02) / 0.105, f = t - floor(t);
  return y < -0.02 && f > 0.12 && f < 0.88 ? 0.035 : 0;
};

function deck(o: Deck): Model {
  const d = new Decking(o), { seed } = o, layerOf = (s: Surface): number => SURFACES.indexOf(s);
  let standing = false;
  /** The dust and the bed below the plates. Once the tile is done, it becomes whatever one can stand on. */
  const clay: Shape = {
    b: [0, 0, 0, 1],
    m: (_x, _y, _z, m) => { m.w.fill(0); m.w[layerOf('sand')] = 1; [m.r, m.g, m.b] = SAND; m.glow = m.lamp = m.sway = m.slot = 0; },
    d: (x, y, z) => {
      if (standing) return y - d.top(x, z);
      const rim = hexed(x, z) - RIM + recess(y) * (0.7 + 0.6 * noise(x * 7, y * 3, z * 7));
      return max((y - d.ground(x, z)) * 0.7, rim * 0.6, -0.3 - y);
    },
  };
  const model = structure(o.name, k => {
    for (let i = 0; i < o.beams.length - 1; i++) d.floor(k, i);
    for (const v of o.beams) d.beam(k, v);
    d.above(k);
    d.below(k);
    d.wayOut(k);
    d.litter(k);
  }, {
    clay: () => clay, res: 0.0125, tris: 1500, bounds: [[-0.9, -0.3, -0.9], [0.9, 0.24, 0.9]], wear: 0.4,
    reach: 0.08, dust: DUSTY, much: 0, bounce: 0.02, most: 5400,
    look: ([x, y, z], n, m, open) => {
      const g = d.ground(x, z), edge = hexed(x, z) > RIM - 0.05 && (y < g - 0.02 || n[1] < 0.35), felt = edge && y > -0.045,
        grain = 1 + 0.15 * noise(x * 7, seed, z * 7) + 0.1 * noise(x * 21, 2, z * 21);
      const shade = edge ? 1 : (1 - 0.6 * d.hole(x, z)) * (d.dust(x, z) < g ? 0.7 : 1) * (0.72 + 0.28 * open),
        c = felt ? FELT : edge ? INNARDS : SAND;
      m.w.fill(0);
      m.w[layerOf(felt ? 'salt' : edge ? 'hull' : 'sand')] = 1;
      [m.r, m.g, m.b] = c.map(v => v * grain * shade) as V3;
    },
    after: ([x, y, z], n, paint, of, edge) => {
      if ((paint.glow ?? 0) > 0.05 || of === HOLLOW) return;
      // dust creeps over the plates from where it lies, and rust comes up along their edges
      const near = ease(-0.02, 0.004, d.dust(x, z) - y) * 0.7, film = 0.4 * ease(0, 0.6, fbm(x * 4 + seed, 5, z * 4, 2)),
        dusty = clamp((near + film) * ease(0.4, 0.9, n[1]));
      const rust = 0.55 * clamp((edge ? 0.45 : 0.06) + noise(x * 5, seed, z * 5) * 0.6 + noise(x * 19, 1, z * 19) * 0.4);
      paint.rgb = paint.rgb.map((v, i) => mix(mix(v, OXIDE[i], rust), SAND[i], dusty)) as V3;
      if (dusty > 0.35) paint.also = ['sand', dusty];
    },
  });
  return {
    name: o.name, walk: true,
    finish: (...a) => { standing = true; model.finish?.(...a); },
    get shape() { return model.shape; }, get res() { return model.res; }, get tris() { return model.tris; },
    get bounds() { return model.bounds; },
    get aoReach() { return model.aoReach; }, get wear() { return model.wear; },
  };
}

// ---- everything ------------------------------------------------------------------------------------------
const DECKS: Deck[] = [
  {
    name: 'hulk_1', seed: 1, heading: 12, beams: [-0.86, -0.58, -0.34, -0.06, 0.2, 0.46, 0.74], open: [[1, -0.52, 0.04]], upper: 0.52,
    drifts: [[-0.36, 0.4, 0.34, 0.2, 0.06, 30], [0.44, -0.3, 0.24, 0.16, 0.055, -20]],
    way: [[-0.66, 0.12], [-0.16, 0.12], [0.22, 0.16], [0.3, 0.68]],
    wild: [[-0.26, -0.24, 0.05, 5, 0.026], [0.46, 0.14, 0.06, 6, 0.03], [0.12, 0.5, 0.04, 4, 0.022]],
  },
  {
    name: 'hulk_2', seed: 2, heading: -36, beams: [-0.8, -0.5, -0.2, 0.08, 0.32, 0.62, 0.9], open: [[3, 0.2, 0.62], [1, -0.6, -0.3]],
    upper: -0.46,
    drifts: [[0.4, 0.36, 0.3, 0.2, 0.06, -40], [-0.5, 0.1, 0.22, 0.17, 0.05, 10]],
    way: [[0.7, 0.02], [0.2, 0.1], [-0.12, 0.2], [-0.3, 0.6]],
    wild: [[0.26, -0.3, 0.05, 5, 0.026], [-0.3, -0.44, 0.06, 5, 0.03], [-0.42, 0.3, 0.04, 4, 0.022]],
  },
  {
    name: 'hulk_3', seed: 6, heading: 78, beams: [-0.9, -0.64, -0.4, -0.14, 0.12, 0.42, 0.68, 0.92],
    open: [[4, -0.7, -0.3], [1, 0.12, 0.6]], upper: 0.56,
    drifts: [[-0.44, -0.2, 0.3, 0.2, 0.055, 70], [0.3, 0.46, 0.22, 0.16, 0.05, -10]],
    way: [[-0.1, -0.74], [0.02, -0.2], [0.14, 0.14], [0.62, 0.3]],
    wild: [[0.4, -0.24, 0.05, 5, 0.028], [-0.36, 0.36, 0.05, 5, 0.026]],
  },
];
const KEEL: Arch = { high: 0.94, reach: 0.51, deep: 0.06, bays: 8 };
const THINGS: Record<string, (k: Kit) => void> = {
  hulk_rib_1: k => side(k, {
    seed: 1, high: 0.86, reach: 0.52, deep: 0.056, bays: 9, frames: [[-0.16, 0.78], [0, 1], [0.16, 0.56]], plates: [[6.4, 5.2], [4.6, 2.3]],
    panels: [[0, 0], [0, 1], [0, 2], [0, 4], [1, 1]], cables: 7, gallery: 0.33, wild: 1,
  }),
  hulk_rib_2: k => side(k, {
    seed: 5, high: 0.98, reach: 0.64, deep: 0.062, bays: 10, frames: [[-0.1, 1], [0.1, 0.82]], plates: [[3.4, 6.6]],
    panels: [[0, 0], [0, 1], [0, 3]], cables: 9,
  }),
  hulk_rib_3: k => side(k, {
    seed: 9, high: 0.84, reach: 0.5, deep: 0.056, bays: 9, frames: [[-0.24, 0.44], [-0.08, 0.68], [0.08, 0.56], [0.24, 0.34]],
    plates: [[2.6, 4.4], [4.3, 3.4], [3.3, 1.7]], panels: [[0, 0], [0, 1], [1, 0], [1, 1], [1, 2], [2, 1]], cables: 7, wild: 1,
  }),
  hulk_arch_1: k => nave(k, 0.35,
    { ...KEEL, seed: 3, frames: [[-0.12, 0.8], [0.12, 0.8]], plates: [[5, 2.9]], panels: [[0, 0], [0, 1], [0, 2]], cables: 2, wild: 1 },
    { ...KEEL, seed: 8, frames: [[-0.12, 0.8], [0.12, 0.5]], plates: [[2, 3]], panels: [[0, 0]], cables: 1, wild: 0 }, 8),
  hulk_bulkhead_1: k => bulkhead(k, {
    seed: 1, from: -0.27, to: 0.22, high: x => 0.33 - 0.5 * max(0, x - 0.02) - 0.16 * max(0, -x - 0.14), door: -0.01, open: 62, post: 0.5,
  }),
  hulk_bulkhead_2: k => bulkhead(k,
    { seed: 4, from: -0.2, to: 0.3, high: x => 0.27 + 0.1 * sin(x * 9 + 1.2), door: 0.08, open: 24, post: 0.34 }),
  hulk_corridor_1: k => corridor(k, 0.52, 14, 1),
  hulk_corridor_2: k => corridor(k, 0.4, 5, 6),
  hulk_fold_1: k => pages(k, 1, [[3, 0.42, 0.36], [11, 0.4, 0.33], [21, 0.36, 0.34], [34, 0.33, 0.28]]),
  hulk_fold_2: k => pages(k, 4, [[1, 0.36, 0.3], [7, 0.38, 0.34], [15, 0.42, 0.28]]),
  hulk_curtain_1: k => remnant(k, 1, 0.4, 0.2, 0.38, 16),
  hulk_curtain_2: k => remnant(k, 4, 0.3, 0.24, 0.29, 12),
  // what the ground of a hexagon looks like here, instead of the rock of other planets: see ground.ts
  land_high_hulk_1: k => strata(k, 1, [
    [-0.13, -0.11, 0.29, 0.22, 0], [0.15, -0.13, 0.24, 0.24, 0], [-0.15, 0.11, 0.25, 0.2, 2], [0.12, 0.12, 0.27, 0.23, -1],
    [0.01, 0.255, 0.16, 0.05, 5],
  ]),
  land_high_hulk_2: k => strata(k, 2, [
    [-0.14, -0.13, 0.26, 0.2, 31], [0.1, -0.02, 0.24, 0.26, 30], [-0.12, 0.13, 0.22, 0.24, 30], [0.08, 0.23, 0.2, 0.1, 28],
    [0.15, -0.23, 0.2, 0.1, 33],
  ]),
  land_rough_hulk_1: k => burst(k, 1, 0.235, 11),
  land_rough_hulk_2: k => burst(k, 5, 0.2, 9),
  hulk_cable_1: k => trunk(k, 1, 0.42, 11),
  hulk_cable_2: k => trunk(k, 2, 0.56, 12),
  hulk_cable_3: k => trunk(k, 3, 0.3, 9),
  hulk_pipe_1: k => pipes(k, 1, 0.32, 0.16,
    [[0, 0, 0.02, 1], [0.034, 0.008, 0.011, 0.86], [-0.032, 0.012, 0.014, 0.7], [0.012, 0.034, 0.007, 0.93]], 9),
  hulk_pipe_2: k => pipes(k, 3, 0.24, 0.1, [[0, 0, 0.015, 1], [0.028, 0.01, 0.011, 0.66], [-0.026, 0.006, 0.008, 0.84]], 7),
  hulk_scrap_1: k => scrap(k, 1, 6),
  hulk_scrap_2: k => scrap(k, 2, 7),
  hulk_scrap_3: k => scrap(k, 3, 5),
  hulk_lichen_1: k => colony(k, 1, [[0, 0, 0.055, 7, 0.036], [0.075, 0.03, 0.02, 3, 0.018]]),
  hulk_lichen_2: k => colony(k, 2, [[0, 0, 0.04, 6, 0.028], [-0.06, 0.03, 0.03, 4, 0.02], [0.05, -0.04, 0.02, 3, 0.014]]),
  hulk_lichen_3: k => colony(k, 3, [[0, 0, 0.07, 9, 0.04]]),
};
export const models: Model[] = [...DECKS.map(deck), ...Object.entries(THINGS).map(([name, draw]) => structure(name, draw, HOUSE))];
