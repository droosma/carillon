// Salt terraces: an evaporation works the size of a country, on a plain without air. Eleven centuries old, and still running.
//
// Brine is let into level pans and boils off; what stays behind is salt, in plates with a raised seam between them, and rose and rust
// where the last of it dried. The walls between the pans have grown a crust with a lip. Nothing here is round and soft: ground is built
// from flat pieces, so that every seam and every broken edge is sharp.
import type { Model } from '../mesher.ts';
import {
  blend3, chip, clamp, cross, dot, ease, grown, less, Mesh, mix, plus, ramp, shift, spun, stone, tone, toward, unit, type Paint, type Plane,
} from '../nature.ts';
import { R } from '../parts.ts';
import { fbm, noise, rand, type Shape, type V3 } from '../sdf.ts';
import { around, curve, Kit, lamplight, ngon, structure, stuff, type Stuff } from '../structure.ts';

const { abs, hypot, max, min, round } = Math;
type Dice = () => number;
export const some = (r: Dice, a: number, b: number): number => a + (b - a) * r();
export const UP: V3 = [0, 1, 0];

// ---- ground seen from above ------------------------------------------------------------------------------
export type P2 = [x: number, z: number];
/** One corner of a piece of ground. `by` says what lies beyond the edge that starts here. */
export interface Corner { at: P2; by: number }
/** A piece of ground without dents. Its corners run the way that makes it look up. */
export type Area = Corner[];
/** Beyond this edge there is nothing: it is the rim of the hexagon. */
export const RIM = -1;
/** How far a point is from the middle of a hexagon, in its own terms: APOTHEM at the rim. */
export const APOTHEM = R * 0.8660254;
export const hexed = (x: number, z: number): number => max(abs(x), abs(x) * 0.5 + abs(z) * 0.8660254);
export const hexagon = (r = R): Area => [0, 60, 120, 180, 240, 300].map(a => {
  const [x, , z] = toward(a);
  return { at: [x * r, z * r], by: RIM };
});
export const next = (a: Area, i: number): Corner => a[(i + 1) % a.length];
const last = (a: Area, i: number): Corner => a[(i + a.length - 1) % a.length];
const between = (p: P2, q: P2, t: number): P2 => [mix(p[0], q[0], t), mix(p[1], q[1], t)];
export const apart = (p: P2, q: P2): number => hypot(p[0] - q[0], p[1] - q[1]);

/** What is left of an area behind a line: only where n · p is less than d. */
export function behind(a: Area, n: P2, d: number, by: number): Area {
  const out: Area = [];
  a.forEach((c, i) => {
    const q = next(a, i), s = n[0] * c.at[0] + n[1] * c.at[1] - d, t = n[0] * q.at[0] + n[1] * q.at[1] - d;
    if (s <= 0) out.push(c);
    if (s <= 0 && t > 0) out.push({ at: between(c.at, q.at, s / (s - t)), by });
    if (s > 0 && t <= 0) out.push({ at: between(c.at, q.at, s / (s - t)), by: c.by });
  });
  return out;
}
/** A place that claims land. The more pull it has, the further its border lies from it. */
export interface Claim { at: P2; pull?: number }
/** Divides land among claims: every one gets what is nearest to it. */
export const parcels = (whole: Area, claims: Claim[]): Area[] => claims.map((c, i) => {
  let a = whole;
  claims.forEach((q, j) => {
    const far = apart(c.at, q.at);
    if (j === i || a.length < 3 || far < 1e-6) return;
    const n: P2 = [(q.at[0] - c.at[0]) / far, (q.at[1] - c.at[1]) / far], share = (far * far + (c.pull ?? 0) - (q.pull ?? 0)) / (2 * far);
    a = behind(a, n, n[0] * c.at[0] + n[1] * c.at[1] + share, j);
  });
  return a;
});
export function middle(a: Area): P2 {
  let x = 0, z = 0, s = 0;
  a.forEach((c, i) => {
    const q = next(a, i), k = c.at[1] * q.at[0] - c.at[0] * q.at[1];
    x += (c.at[0] + q.at[0]) * k; z += (c.at[1] + q.at[1]) * k; s += k;
  });
  return abs(s) < 1e-9 ? a[0].at : [x / (3 * s), z / (3 * s)];
}
/** The corners moved inwards, by so much for every edge. */
export function inset(a: Area, by: (edge: Corner) => number): P2[] {
  const inward = (p: P2, q: P2): P2 => { const l = apart(p, q) || 1; return [(q[1] - p[1]) / l, (p[0] - q[0]) / l]; };
  return a.map((c, i) => {
    const n = inward(last(a, i).at, c.at), o = inward(c.at, next(a, i).at), d = by(last(a, i)), e = by(c), det = n[0] * o[1] - n[1] * o[0];
    if (abs(det) < 0.08) return [c.at[0] + o[0] * e, c.at[1] + o[1] * e];
    return [c.at[0] + (d * o[1] - e * n[1]) / det, c.at[1] + (e * n[0] - d * o[0]) / det];
  });
}
/** Corners that lie almost on top of each other become one. */
export const tidy = (a: Area, least: number): Area => {
  const kept = a.filter((c, i) => apart(c.at, next(a, i).at) > least);
  return kept.length > 2 ? kept : a;
};
/** Points over an area, about so far apart, none of them in a row. */
export function strewn(a: Area, gap: number, r: Dice, clear: (p: P2) => boolean = () => true): P2[] {
  const xs = a.map(c => c.at[0]), zs = a.map(c => c.at[1]), out: P2[] = [], inside = (p: P2): boolean => a.every((c, i) => {
    const q = next(a, i).at;
    return (q[1] - c.at[1]) * (p[0] - c.at[0]) - (q[0] - c.at[0]) * (p[1] - c.at[1]) > 0;
  });
  for (let z = min(...zs), k = 0; z < max(...zs) + gap; z += gap * 0.86, k++) for (let x = min(...xs) - gap; x < max(...xs) + gap; x += gap) {
    const p: P2 = [x + (k % 2) * gap * 0.5 + some(r, -0.36, 0.36) * gap, z + some(r, -0.36, 0.36) * gap];
    if (inside(p) && clear(p)) out.push(p);
  }
  return out;
}
/** Even land: every claim moves to the middle of what it got, a few times over. */
export function settled(whole: Area, at: P2[], times = 1): Area[] {
  let a = parcels(whole, at.map(p => ({ at: p })));
  for (let k = 0; k < times; k++) a = parcels(whole, a.map(p => ({ at: middle(p) })));
  return a.filter(p => p.length > 2);
}

// ---- triangles -------------------------------------------------------------------------------------------
export type Look = (at: V3) => Paint;
/** A flat piece with a direction of its own. Its corners run anticlockwise for whoever looks at it. */
export function flat(m: Mesh, at: V3[], look: Look, n?: V3): void {
  let way: V3 = [0, 0, 0];
  if (!n) for (let i = 1; i < at.length - 1; i++) {
    const [a, b, c] = [at[0], at[i], at[i + 1]], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    way = plus(way, [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
  }
  const up = n ?? unit(way);
  m.face(...at.map(p => m.point(p, up, look(p))));
}
/** A tile made of nothing but ready-made triangles. `height` is where people and things stand. */
export function groundOf(name: string, mesh: Mesh, height: (x: number, z: number) => number, reach: number, dark = 1): Model {
  let walking = false; // there is nothing to sculpt, but the mesher still asks how high the ground is, when everything else is done
  const body: Shape = { b: [0, 0, 0, 1], m: () => {}, d: (x, y, z) => (walking ? y - height(x, z) : 9) };
  const made = grown({ name, mesh, body, bounds: [[-0.9, -0.36, -0.9], [0.9, 0.2, 0.9]], res: 0.02, tris: 0, reach, dark, walk: true });
  const { finish } = made;
  return Object.defineProperties({ ...made }, {
    shape: { get: () => { walking = false; return made.shape; } },
    finish: { value: (...a: Parameters<NonNullable<Model['finish']>>) => { walking = true; finish!(...a); } },
  }) as Model;
}

// ---- colours ---------------------------------------------------------------------------------------------
const WHITE = '#fbf7f1', CREAM = '#f1e6d9', RUST = '#96482f', DARK = '#5d2a22';
/** What the last of the brine left behind, from the wall of a pan to its middle. */
const BRINE: Record<Kind, readonly string[]> = {
  white: [WHITE, '#faf3ec', '#f8e6dc', '#f2d3c8'],
  rose: [WHITE, '#f6d9d0', '#ecbdb2', '#e3a297'],
  rust: ['#f2c4a4', '#c4704a', RUST, '#733026'],
  ochre: [WHITE, '#f8dfbd', '#ebbf85', '#dda565'],
};
/** What dried in it: clean salt, rose or ochre salt with white seams, or iron mud that cracked and curled. */
type Kind = 'white' | 'rose' | 'rust' | 'ochre';

// ---- the land --------------------------------------------------------------------------------------------
interface Pan { /** How high its floor is. */ level: number; kind: Kind; /** Size of the plates in it. */ grain: number }
/** Land is cut in two by a wall, and both halves again. `turn` is the way that `far` lies, `at` how far from the middle the wall runs. */
interface Cut { turn: number; at: number; near: Plan; far: Plan }
type Plan = Pan | Cut;
interface Works { seed: number; plan: Plan }
const isCut = (p: Plan): p is Cut => 'turn' in p;
interface Wall { from: P2; to: P2; /** The way its far side lies. */ out: P2 }
/** Half the width of the top of a wall, and how high it stands above the floor of the higher pan. */
const HALF = 0.0085, WALL = 0.013;
/** The machine that keeps the middle clear turns round and round, and leaves grooves. */
const SWEPT = 0.3;

function terrace(o: Works): Model {
  const { seed } = o, r = rand(seed * 97 + 5), m = new Mesh(), pans: { pan: Pan; area: Area }[] = [], walls: Wall[] = [];
  const lay = (area: Area, plan: Plan): void => {
    if (!isCut(plan)) { pans.push({ pan: plan, area }); return; }
    const [x, , z] = toward(plan.turn), n: P2 = [x, z], far = behind(area, [-x, -z], -plan.at, 0), ends = far.filter((c, i) => c.by === 0 && abs(n[0] * c.at[0] + n[1] * c.at[1] - plan.at) < 1e-6 && abs(n[0] * next(far, i).at[0] + n[1] * next(far, i).at[1] - plan.at) < 1e-6);
    const c = ends[0], q = next(far, far.indexOf(c));
    walls.push({ from: c.at, to: q.at, out: n });
    lay(behind(area, n, plan.at, 0), plan.near);
    lay(far, plan.far);
  };
  lay(hexagon(), o.plan);
  const panAt = (x: number, z: number, plan = o.plan): Pan => (isCut(plan) ? panAt(x, z, toward(plan.turn)[0] * x + toward(plan.turn)[2] * z > plan.at ? plan.far : plan.near) : plan);
  const from = (x: number, z: number): number => APOTHEM - hexed(x, z);
  /** Straight lines on the plan become crooked on the ground, except in the middle and along the rim. */
  const warp = ([x, z]: P2): P2 => {
    const k = ease(0, 0.25, from(x, z)) * ease(SWEPT - 0.04, SWEPT + 0.14, hypot(x, z)) * 0.055;
    return [x + k * noise(x * 2.3 + seed, 2, z * 2.3), z + k * noise(x * 2.3, 8 + seed, z * 2.3)];
  };
  const put = (p: P2, y: number): V3 => { const [x, z] = warp(p); return [x, y, z]; };
  const height = (x: number, z: number): number => { const [a, b] = warp([x, z]); return panAt(2 * x - a, 2 * z - b).level + (hypot(x, z) < SWEPT ? -0.002 : 0.001); };

  // ---- floors
  /** How far a point is from the nearest wall. */
  const near = ([x, z]: P2): number => min(9, ...walls.map(({ from: a, to: b }) => {
    const ex = b[0] - a[0], ez = b[1] - a[1], t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez));
    return hypot(x - a[0] - ex * t, z - a[1] - ez * t);
  }));
  const dried = (pan: Pan, p: P2): V3 => {
    const d = near(p) + 0.035 * noise(p[0] * 8, seed, p[1] * 8) + 0.02 * noise(p[0] * 23, seed, p[1] * 23);
    const fresh = pan.kind === 'rust' ? 0 : ease(0.12, 0.5, fbm(p[0] * 4.3 - seed, 6, p[1] * 4.3, 3)) * 0.75;
    return shift(ramp(BRINE[pan.kind], ease(0.012, 0.14, d) * (1 - fresh)), 0.09 * fbm(p[0] * 7, seed, p[1] * 7, 2));
  };
  /** How high the seam between two plates stands. In some places there is hardly one. */
  const seam = ([x, z]: P2): number => max(0, 0.0058 * clamp(0.3 + 1.7 * noise(x * 5 + seed, 5, z * 5)) + 0.0016 * noise(x * 60, 1, z * 60) - 0.0006);
  const salty = (rgb: V3, part = 0.2): Paint => ({ on: 'snow', rgb, also: ['salt', part] }), glazed = (c: Paint): Paint => ({ ...c, also: ['glassy', 0.42] });
  pans.forEach(({ pan, area }) => {
    const { level, kind, grain } = pan, open = level === 0;
    const spots = strewn(area, grain, r).filter(p => seam(p) > 0.0012 || r() < 0.4); // large plates where there is no seam to be seen
    const cells = settled(area, spots).map(a => tidy(a, grain * 0.14)), swept = cells.map(a => open && hypot(...middle(a)) < SWEPT - 0.01);
    flat(m, area.map(c => put(c.at, level - 0.0055)), () => salty(kind === 'rust' ? tone(DARK) : tone('#d9b9aa')), UP);
    cells.forEach((cell, k) => {
      if (swept[k]) return;
      const mid = middle(cell), own = kind === 'white' ? some(r, -0.045, 0.02) : some(r, -0.07, 0.07), shiny = r() < 0.22, lean: P2 = [some(r, -0.05, 0.05), some(r, -0.05, 0.05)], small = grain < 0.1;
      const rest = (p: P2): number => level + (p[0] - mid[0]) * lean[0] + (p[1] - mid[1]) * lean[1];
      const dish = (p: P2, k: number): V3 => unit([(mid[0] - p[0]) * k - lean[0], 1, (mid[1] - p[1]) * k - lean[1]]);
      const plate = (rim: P2[], high: (p: P2, q: number) => number, bend: number, part: number, light: number): void => {
        const top = (p: P2, more: number): Paint => { const c = salty(shift(dried(pan, p), own + more), part); return shiny ? glazed(c) : c; }, ring = rim.map((p, q) => m.point(put(p, high(p, q)), dish(p, bend), top(p, light)));
        if (small) { m.face(...ring); return; }
        const heart = m.point(put(mid, rest(mid) - 0.0006), dish(mid, 0), top(mid, 0));
        ring.forEach((a, q) => m.face(heart, a, ring[(q + 1) % ring.length]));
      };
      if (kind === 'rust') { // iron mud: every plate stands free and curls up at its edge
        const rim = inset(cell, c => (c.by === RIM ? 0 : grain * 0.04)), high = rim.map(p => rest(p) + 0.0015 + 0.0065 * clamp(0.5 + noise(p[0] * 40, seed, p[1] * 40)));
        plate(rim, (_, q) => high[q], 7, 0.25, 0.08);
        rim.forEach((p, q) => {
          const t = (q + 1) % rim.length;
          if (cell[q].by !== RIM) flat(m, [put(p, level - 0.0056), put(rim[t], level - 0.0056), put(rim[t], high[t]), put(p, high[q])], () => salty(shift(tone(DARK), 0.1)));
        });
        return;
      }
      const wides = cell.map((c, q) => (c.by === RIM || max(seam(c.at), seam(next(cell, q).at)) < 0.0004 ? 0 : 0.0034 + 0.0026 * clamp(0.5 + noise(c.at[0] * 17, 3, c.at[1] * 17))));
      const rim = inset(cell, c => wides[cell.indexOf(c)]), brown = (p: V3): Paint => salty(shift(dried(pan, warp([p[0], p[2]])), own - 0.03));
      plate(rim, rest, 2.4, kind === 'white' ? 0.16 : 0.26, 0);
      if (r() < 0.4 && hypot(...mid) < 0.72) { // a hairline runs in from the edge, and turns
        const q = Math.floor(r() * rim.length), a = between(rim[q], rim[(q + 1) % rim.length], some(r, 0.3, 0.7)), b = between(a, mid, some(r, 0.5, 0.9)), far = rim[(q + 2 + Math.floor(r() * 2)) % rim.length], c = between(b, far, some(r, 0.4, 0.8));
        for (const [p, t, w, e] of [[a, b, 0.0011, 0.0007], [b, c, 0.0007, 0]] as [P2, P2, number, number][]) {
          const l = apart(p, t) || 1, n: P2 = [((t[1] - p[1]) / l), (p[0] - t[0]) / l], at = (v: P2, k: number): V3 => put([v[0] + n[0] * k, v[1] + n[1] * k], rest(v) + 0.0006);
          flat(m, [at(p, -w), at(t, -e), at(t, e), at(p, w)], () => salty(shift(dried(pan, p), -0.42, 0.12)), UP);
        }
      }
      cell.forEach((c, q) => {
        if (!wides[q]) return;
        const t = (q + 1) % cell.length, d = cell[t], first = c.at[0] < d.at[0], long = apart(c.at, d.at), bent = 0.16 * noise((c.at[0] + d.at[0]) * 31, 6, (c.at[1] + d.at[1]) * 31) * (first ? 1 : -1);
        const mid2: P2 = [mix(c.at[0], d.at[0], 0.5) + (d.at[1] - c.at[1]) * bent, mix(c.at[1], d.at[1], 0.5) - (d.at[0] - c.at[0]) * bent];
        const top = (p: P2, k = 1): V3 => put(p, seam(p) ? level + seam(p) * k : rest(p)), crest = [top(c.at), top(mid2, long > 0.03 ? 1.35 : 1), top(d.at)], foot = [put(rim[q], rest(rim[q]) - 0.0006), put(rim[t], rest(rim[t]) - 0.0006)];
        const look = (p: V3): Paint => ({ ...(crest.includes(p) ? salty(tone(WHITE), 0.1) : brown(p)), glow: 0.045 });
        flat(m, [crest[0], crest[1], foot[0]], look);
        flat(m, [crest[1], foot[1], foot[0]], look);
        flat(m, [crest[1], crest[2], foot[1]], look);
      });
    });
    // where the crust was taken away its edge is broken off
    if (open) cells.forEach((cell, k) => cell.forEach((c, q) => {
      if (swept[k] || c.by === RIM || !cells.some((e, j) => swept[j] && e.some(d => apart(d.at, c.at) < 1e-5) && e.some(d => apart(d.at, next(cell, q).at) < 1e-5))) return;
      const a = c.at, b = next(cell, q).at;
      flat(m, [put(a, level - 0.0056), put(b, level - 0.0056), put(b, level + 0.004), put(a, level + 0.004)].reverse(), () => salty(tone(CREAM)));
    }));
  });

  // ---- the swept floor in the middle: grooves that exist only in the way they catch the light
  const steps = 21, rings = 8, wide = SWEPT + 0.05, disc: number[][] = [];
  for (let k = 0; k <= rings; k++) disc.push(Array.from({ length: k ? steps : 1 }, (_, i) => {
    const [x, , z] = toward((i * 360) / steps), d = (k / rings) * wide, side = k % 2 ? 0.24 : -0.24, c = shift(tone('#f4ece2'), (k % 2 ? 0.03 : -0.07) + 0.05 * fbm(x * d * 6, seed, z * d * 6, 2));
    return m.point([x * d, -0.0035, z * d], unit([x * side, 1, z * side]), { on: 'snow', rgb: c, also: ['salt', 0.12] });
  }));
  for (let k = 1; k <= rings; k++) for (let i = 0; i < steps; i++) {
    const j = (i + 1) % steps;
    if (k === 1) m.face(disc[0][0], disc[1][i], disc[1][j]);
    else m.face(disc[k][i], disc[k][j], disc[k - 1][j], disc[k - 1][i]);
  }

  // ---- walls: straight once, now under a crust that hangs over its own edge
  const crusty = (p: V3, light = 0): Paint => ({ on: 'snow', rgb: shift(tone(WHITE), light + 0.06 * noise(p[0] * 50, p[1] * 50, p[2] * 50)), also: ['salt', 0.12] });
  walls.forEach(({ from: a, to: b, out }, w) => {
    const long = apart(a, b), n = max(2, round(long / 0.054)), along: P2 = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    const side = (s: 1 | -1, t: number): Pan => { const p = between(a, b, clamp(t, 0.02, 0.98)); return panAt(p[0] + out[0] * s * 0.02, p[1] + out[1] * s * 0.02); };
    const tops = Array.from({ length: n + 1 }, (_, k) => [-0.5, 0, 0.5].reduce((h, d) => h + max(side(1, (k + d) / n).level, side(-1, (k + d) / n).level) / 3, WALL) + 0.006 * noise(k * 0.7, w * 3 + seed, 1) + 0.0034 * noise(k * 1.9, w, 5));
    /** A point of its cross section: how far out from its middle, and how high. */
    const at = (k: number, s: 1 | -1, off: number, y: number, rough: number): V3 => {
      const p = between(a, b, k / n), j = off + rough * noise(k * 0.83 + w * 7, y * 30, s * 5 + seed), slip = 0.006 * noise(k * 1.3, w + 9, off * 50);
      return put([p[0] + out[0] * s * j + along[0] * slip, p[1] + out[1] * s * j + along[1] * slip], y);
    };
    for (let k = 0; k < n; k++) {
      const y = [tops[k], tops[k + 1]], lip = ([1, -1] as const).map(s => [0, 1].map(e => at(k + e, s, HALF + 0.003, y[e], 0.005)));
      flat(m, [lip[0][0], lip[1][0], lip[1][1], lip[0][1]], p => crusty(p, 0.02));
      ([1, -1] as const).forEach((s, i) => {
        const pan = side(s, (k + 0.5) / n), low = pan.level - 0.0045, drop = (y[0] + y[1]) / 2 - pan.level, stain = tone(pan.kind === 'white' ? '#dfb39f' : BRINE[pan.kind][2]);
        const rows = [lip[i]], face = (q: V3[]): V3[] => (s > 0 ? [...q].reverse() : q);
        if (drop > 0.026) rows.push([0, 1].map(e => at(k + e, s, HALF - 0.0015, y[e] - 0.009, 0.003)));
        rows.push([0, 1].map(e => at(k + e, s, HALF + (drop > 0.026 ? 0.012 : 0.0085), low, 0.007)));
        if (drop > 0.026) for (let q = 0; q < 2; q++) if (r() < 0.75) { // what ran over the edge, and set
          const t = (q + some(r, 0.1, 0.9)) / 2, p = blend3(lip[i][0], lip[i][1], t);
          drip(m, plus(p, UP, -0.003), drop * some(r, 0.25, 0.75), some(r, 0.0022, 0.0042), r() * 120);
        }
        for (let q = 1; q < rows.length; q++) flat(m, face([rows[q][0], rows[q][1], rows[q - 1][1], rows[q - 1][0]]), p => {
          const f = clamp((y[0] - p[1]) / max(0.012, drop)), streak = clamp(0.5 + 1.3 * noise(p[0] * 70, 4, p[2] * 70));
          return { on: 'snow', rgb: blend3(tone(WHITE), stain, f * (0.25 + 0.6 * streak)), also: ['salt', 0.12], glow: 0.035 * (1 - f * 0.6) };
        });
      });
    }
  });
  // salt that has grown on them, and lumps of it that fell
  const crumb = (p: P2, y: number, size: number, i: number): void => chip(m, put(p, y), [size, size * some(r, 0.6, 1.3), size * some(r, 0.6, 1)], unit([some(r, -0.5, 0.5), 1, some(r, -0.5, 0.5)]), v => ({ on: 'snow', rgb: shift(tone(WHITE), v[1] * 0.06 - 0.06), also: ['glassy', 0.35], glow: 0.04 }), seed * 77 + i, size > 0.007 ? 4 : 3);
  for (let i = 0; i < 16; i++) {
    const w = walls[i % walls.length], off = r() < 0.55 ? some(r, -0.6, 0.6) * HALF : some(r, 1.4, 5) * HALF * (r() < 0.5 ? 1 : -1), p = between(w.from, w.to, r());
    const q: P2 = [p[0] + w.out[0] * off, p[1] + w.out[1] * off], both = [1, -1].map(e => panAt(p[0] + w.out[0] * 0.02 * e, p[1] + w.out[1] * 0.02 * e).level);
    if (from(...q) > 0.02) crumb(q, abs(off) < HALF ? max(...both) + WALL : panAt(...q).level, some(r, 0.006, 0.0135), i);
  }
  for (let i = 0; i < 26; i++) {
    const a = r() * 360, d = Math.sqrt(some(r, 0.03, 0.5)), q: P2 = [toward(a)[0] * d, toward(a)[2] * d];
    if (from(...q) > 0.03 && near(q) > 0.02) crumb(q, panAt(...q).level - (d < SWEPT ? 0.003 : 0), some(r, 0.0022, 0.0052), i + 50);
  }
  // small lamps on the walls, so that nobody steps over the edge in the dark
  walls.forEach(({ from: a, to: b, out }) => {
    const long = apart(a, b), n = round(long / 0.42);
    for (let k = 0; k < n; k++) {
      const p = between(a, b, (k + 0.5) / n), level = max(...[1, -1].map(e => panAt(p[0] + out[0] * 0.02 * e, p[1] + out[1] * 0.02 * e).level)) + WALL;
      const ring = (w: number, y: number): V3[] => [45, 135, 225, 315].map(t => put([p[0] + toward(t)[0] * w, p[1] + toward(t)[2] * w], level + y)), foot = ring(0.0066, -0.004), neck = ring(0.0048, 0.005), glass = ring(0.0045, 0.0082), head = ring(0.0038, 0.0112);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        flat(m, [foot[i], foot[j], neck[j], neck[i]], () => ({ on: 'snow', rgb: tone('#e4dacd'), glow: 0.05 }));
        flat(m, [neck[i], neck[j], glass[j], glass[i]], () => ({ on: 'snow', rgb: tone('#ffe2bd'), lamp: 1 }));
        flat(m, [glass[i], glass[j], head[j], head[i]], () => ({ on: 'snow', rgb: tone('#e4dacd'), glow: 0.05 }));
      }
      flat(m, head, () => ({ on: 'snow', rgb: tone('#e6dccf') }), unit([0.5, 1, 0.5]));
    }
  });

  // ---- the sides of the hexagon: old salt, layer upon layer
  const deep: [number, number, string][] = [[0, 0, WHITE], [0.05, 0.012, '#dfb7a8'], [0.12, 0.004, '#a8604a'], [0.33, 0.03, '#6e4a44']];
  pans.forEach(({ pan, area }) => area.forEach((c, q) => {
    if (c.by !== RIM) return;
    const d = next(area, q), n = max(1, round(apart(c.at, d.at) / 0.16)), out = (p: P2, k: number, y: number): V3 => {
      const l = hypot(...p), s = 1 - deep[k][1] * (1 + 0.8 * noise(p[0] * 7, k * 3, p[1] * 7)) / l;
      return [p[0] * s, y - deep[k][0] * (1 + 0.3 * noise(p[0] * 5, k, p[1] * 5)), p[1] * s];
    };
    for (let s = 0; s < n; s++) for (let k = 0; k < deep.length - 1; k++) {
      const [p, t] = [between(c.at, d.at, s / n), between(c.at, d.at, (s + 1) / n)], y = pan.level + 0.001;
      flat(m, [out(p, k + 1, y), out(t, k + 1, y), out(t, k, y), out(p, k, y)], v => ({ on: 'salt', rgb: shift(tone(deep[v[1] > out(p, k, y)[1] - 0.004 ? k : k + 1][2]), 0.08 * noise(v[0] * 20, v[1] * 20, v[2] * 20)) }));
    }
  }));
  return groundOf(`salt_${seed}`, m, height, 0.05);
}

// ---- crystal ---------------------------------------------------------------------------------------------
/** Where a lamp hangs, and how far its light goes into the crystals round it. */
interface Lit { at: V3; reach: number }
interface Crystal { foot: V3; /** Which way it grows. */ way: V3; long: number; wide: number; /** Turns it round its own length. */ spin: number; seed: number }
/** Milky and rose where it stands in the salt, clear at its end. The sun and the lamps shine through it. */
const milky = (o: Crystal, lit: Lit[] = []) => (p: V3, n: V3, edge = false): Paint => {
  const t = clamp(dot(less(p, o.foot), unit(o.way)) / o.long), side = noise(n[0] * 2.3 + o.seed, n[1] * 2.3, n[2] * 2.3), cloud = noise(p[0] * 21, p[1] * 13 + o.seed, p[2] * 21);
  const rgb = shift(ramp(['#b56a55', '#e39c86', '#f9d5c8', '#fff4ee', '#ffffff'], t * 1.15 + 0.04 + cloud * 0.16 + (edge ? 0.2 : 0)), side * 0.17 + (edge ? 0.06 : 0));
  const lamp = lit.reduce((s, l) => max(s, ease(l.reach, l.reach * 0.15, apart([p[0], p[2]], [l.at[0], l.at[2]]) * 0.8 + abs(p[1] - l.at[1]) * 0.6)), 0);
  return { on: 'glassy', rgb, also: ['snow', clamp(0.75 - t * 0.7 + cloud * 0.2)], glow: 0.05 + 0.17 * t * (0.7 + 0.6 * side) + (edge ? 0.07 : 0), lamp: lamp * 0.55 };
};
/** Two directions that stand square on a line, turned round it by so many degrees. */
const sides = (way: V3, spin: number): [V3, V3] => {
  const a = unit(way), s = spun(unit(cross(a, abs(a[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])), a, spin);
  return [s, cross(a, s)];
};
/** Gypsum: a long flat lozenge, cut off aslant like a chisel. */
function crystal(m: Mesh, o: Crystal, lit: Lit[] = []): void {
  const { foot, long, wide, spin, seed } = o, r = rand(seed * 41 + 3), a = unit(o.way), [s, t] = sides(a, spin), planes: Plane[] = [];
  const face = (n: V3, through: V3): void => { const k = unit(n); planes.push([k, dot(k, through)]); };
  const at = (u: number, v: number, w: number): V3 => plus(plus(plus(foot, s, u), t, v), a, w), thin = some(r, 0.5, 0.66), lean = wide * 0.35 / long;
  for (const q of [1, -1]) {
    face(plus([t[0] * q, t[1] * q, t[2] * q], a, lean), at(0, q * wide * thin, 0));
    for (const e of [1, -1]) { const c = some(r, 0.78, 0.92), way = plus([s[0] * e * c, s[1] * e * c, s[2] * e * c], t, q * 0.52); face(plus(way, a, lean), plus(foot, unit(way), wide * some(r, 0.8, 0.94))); }
  }
  const tip = at(wide * some(r, -0.35, 0.35), 0, long), steep = some(r, 0.75, 1.25);
  face(plus(a, s, steep), tip);
  face(plus(a, s, -some(r, 0.5, 1.5)), tip);
  if (r() < 0.6) face(plus(plus(a, t, some(r, 0.7, 1.3)), s, 0.2), at(0, wide * 0.18, long));
  face([-a[0], -a[1], -a[2]], plus(foot, a, -wide * 0.5));
  stone(m, planes, min(0.0036, wide * 0.1), milky(o, lit));
}
/** A small one: four sides and a slanted end. */
function spike(m: Mesh, o: Crystal, lit: Lit[] = []): void {
  const { foot, long, wide } = o, a = unit(o.way), [s, t] = sides(a, o.spin), look = milky(o, lit), ring = ([[1, 0], [0, 0.6], [-1, 0], [0, -0.6]] as const).map(([u, v]) => plus(plus([0, 0, 0], s, u * wide), t, v * wide));
  const low = ring.map(p => plus(foot, p)), high = ring.map((p, i) => plus(plus(foot, p, 0.86), a, long * [0.98, 0.8, 0.62, 0.8][i])), n = (p: V3[]): V3 => unit(cross(less(p[1], p[0]), less(p[2], p[0])));
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, q = [low[i], low[j], high[j], high[i]], k = n(q); flat(m, q, p => look(p, k), k); }
  for (const q of [[high[0], high[1], high[3]], [high[1], high[2], high[3]]]) { const k = n(q); flat(m, q, p => look(p, k, true), k); }
}

// ---- machines --------------------------------------------------------------------------------------------
const ENAMEL = stuff('plaster', '#d8d2c4', { worn: 0.8, bare: '#8a4a34', dirty: 0.9 }), IRON = stuff('rust', '#6f4a3c', { worn: 0.5, dirty: 0.8 }), STEEL = stuff('rust', '#8a8d8a', { worn: 0.7, dirty: 0.7 });
const FIN = stuff('plaster', '#ece6da', { worn: 0.9, bare: '#9a5638', dirty: 0.7, vary: 0.09 });
const PATINA = stuff('plaster', '#7fae9a', { worn: 0.9, bare: '#a9643f', dirty: 0.6 }), LAMP = lamplight('#ffc890');
/** Salt creeps up everything that stands here, and rust runs down from every bolt. */
const OLD = {
  dust: '#f3e8df', much: 0.85, high: 0.06, reach: 0.09, bounce: 0,
  after: (p: V3, n: V3, c: Paint, of: Stuff): void => {
    if (!c.lamp) c.glow = 0.055 * (1 - max(0, n[1])); // the ground is white, and throws light back up
    if (of !== ENAMEL) return;
    const run = ease(0.12, 0.6, noise(p[0] * 38 + p[2] * 29, p[1] * 8, p[2] * 38 - p[0] * 17)) * (1 - max(0, n[1]));
    c.rgb = blend3(c.rgb, tone('#96543a'), 0.6 * run);
  },
};

const flange = (k: Kit, r: number, y: number, n = 10, of = IRON): void => k.at(0, y, 0).round([[r * 0.9, 0], [r, 0.002], [r, 0.009], [r * 0.9, 0.011]], n, of, { crease: 30 });
/** A brine lift from the first century: three risers in clamps, a motor that lies across the top, and a mouth that feeds the pans. */
function lift(at: Kit, leans = 0): void {
  const k = at.at(0, 0, 0, 0, 0, leans);
  k.prism([[-0.085, -0.06], [0.085, -0.06], [0.085, 0.06], [-0.085, 0.06]], 0.018, IRON, { bevel: 0.004, corner: 0.018 });
  k.at(0, 0.018, 0).prism(ngon(8, 0.064, 22.5), 0.056, ENAMEL, { bevel: 0.006, taper: 0.88 });
  for (const s of [-1, 1]) k.at(s * 0.068, 0.018, 0.043).prism(ngon(6, 0.0065), 0.008, STEEL, { bevel: 0.0015 });
  k.at(0, 0.074, 0).round([[0.027, 0], [0.027, 0.25]], 7, IRON);
  [[-62, 0.015, ENAMEL], [-4, 0.0185, ENAMEL], [58, 0.013, PATINA], [128, 0.015, ENAMEL]].forEach(([a, r, of]) => k.tube([around(a as number, 0.036, 0.066), around(a as number, 0.036, 0.33)], r as number, 7, of as Stuff));
  for (const [y, r] of [[0.118, 0.06], [0.205, 0.058], [0.29, 0.061]]) k.at(0, y, 0).prism(ngon(8, r, 22.5), 0.011, IRON, { bevel: 0.003, bottom: true });
  // the motor, and the head it drives
  k.at(0, 0.318, 0).prism([[-0.045, -0.042], [0.05, -0.042], [0.05, 0.042], [-0.045, 0.042]], 0.074, ENAMEL, { bevel: 0.006, corner: 0.012, bottom: true });
  const motor = k.along([0.05, 0.357, 0], [0.2, 0.357, 0]);
  motor.round([[0.03, 0], [0.03, 0.1]], 9, IRON);
  for (let i = 0; i < 5; i++) flange(motor, 0.04, 0.006 + i * 0.015, 9, ENAMEL);
  motor.round([[0.036, 0.082], [0.036, 0.108], [0.026, 0.12], [0, 0.121]], 9, ENAMEL, { crease: 25 });
  k.tube(curve([[-0.03, 0.38, -0.01], [-0.066, 0.412, -0.022], [-0.106, 0.38, -0.04], [-0.118, 0.25, -0.05]], 2), 0.0125, 6, PATINA);
  // the mouth, with a valve in it at the height of a hand
  k.tube(curve([[-0.05, 0.046, 0.012], [-0.1, 0.046, 0.03], [-0.142, 0.036, 0.046], [-0.166, -0.03, 0.056]], 2), 0.025, 8, ENAMEL);
  const mouth = k.along([-0.066, 0.046, 0.018], [-0.1, 0.046, 0.03]);
  flange(mouth, 0.036, 0);
  flange(mouth, 0.036, 0.03);
  k.tube([[-0.086, 0.06, 0.025], [-0.086, 0.108, 0.025]], 0.0055, 5, STEEL);
  wheel(k.at(-0.086, 0.11, 0.025), 0.03, 4, PATINA);
  // lamps: a hooded one under the motor, and a slit in the foot
  k.at(0.024, 0.306, 0.047).block(0.03, 0.008, 0.016, IRON, { bevel: 0.002, bottom: true });
  k.at(0.024, 0.299, 0.047).block(0.022, 0.0075, 0.01, LAMP, { bevel: 0, bottom: true });
  k.at(0.012, 0.047, 0.0605, 0, -5).window(0.03, 0.009, IRON, LAMP, { rim: 0.004, deep: 0.004 });
}
/** A wheel to turn by hand: a rim, spokes and a hub. It lies flat; its middle is here. */
function wheel(k: Kit, r: number, spokes: number, of: Stuff): void {
  k.tube(Array.from({ length: 13 }, (_, i): V3 => around((i % 12) * 30, r)), r * 0.13, 4, of, { turn: 45 });
  for (let i = 0; i < spokes; i++) k.tube([around((i * 360) / spokes, r * 0.12, r * 0.1), around((i * 360) / spokes, r * 0.95)], r * 0.08, 3, of);
  k.at(0, -r * 0.12, 0).prism(ngon(5, r * 0.24), r * 0.3, STEEL, { bevel: r * 0.05 });
}

/** A tower of crystal that has grown up round an old lift. It still runs in there, and its lamps are still on. */
function tower(n: number, leans: number, spires: [compass: number, out: number, long: number, wide: number, lean: number][]): Model {
  const r = rand(n * 53 + 1), m = new Mesh(), lit: Lit[] = [{ at: [0.02, 0.3, 0.03], reach: 0.23 }, { at: [0, 0.05, 0.04], reach: 0.16 }];
  spires.forEach(([a, out, long, wide, lean], i) => crystal(m, { foot: plus([0, -0.02, 0], toward(a), out), way: plus(UP, toward(a + some(r, -25, 25)), lean), long, wide, spin: some(r, 0, 180), seed: n * 100 + i }, lit));
  for (let i = 0; i < 30; i++) {
    const a = r() * 360, d = some(r, 0.08, 0.2), size = some(r, 0.05, 0.13) * (1.35 - d * 3.6), front = abs(((a + 180) % 360) - 180) < 62;
    if (front && d < 0.12) continue;
    spike(m, { foot: plus([0, -0.012, 0], toward(a), d), way: plus(UP, toward(a + some(r, -40, 40)), some(r, 0.15, 0.8)), long: size, wide: size * some(r, 0.17, 0.25), spin: r() * 180, seed: n * 200 + i }, lit);
  }
  return structure(`salt_tower_${n}`, k => { lift(k, leans); k.mesh(m); }, OLD);
}

/** Small crystals round something that stands in the salt: how many, between which distances, how large. */
function skirt(m: Mesh, n: number, near: number, far: number, size: number, seed: number, lit: Lit[] = [], wideX = 1): void {
  const r = rand(seed * 19 + 11);
  for (let i = 0; i < n; i++) {
    const a = r() * 360, d = some(r, near, far), long = size * some(r, 0.5, 1.2), [x, , z] = toward(a);
    spike(m, { foot: [x * d * wideX, -0.01, z * d], way: plus(UP, toward(a + some(r, -50, 50)), some(r, 0.2, 1)), long, wide: long * some(r, 0.17, 0.27), spin: r() * 180, seed: seed * 60 + i }, lit);
  }
}
/** Salt that dripped from a seam and set: three sides and a point. */
function drip(m: Mesh, at: V3, long: number, wide: number, turn: number): void {
  const tip = plus(at, UP, -long), ring = [0, 120, 240].map(a => plus(at, toward(turn + a), wide)), look = (p: V3): Paint => ({ on: 'snow', rgb: ramp(['#e2b3a2', WHITE], (p[1] - tip[1]) / long + 0.2), glow: 0.03 });
  ring.forEach((p, i) => flat(m, [p, tip, ring[(i + 1) % 3]], look));
}
/** Lumps of crust on top of a pipe or round its foot. */
const lumps = (m: Mesh, at: V3[], size: number, seed: number): void => at.forEach((p, i) => {
  const r = rand(seed * 31 + i), s = size * some(r, 0.6, 1.3);
  chip(m, p, [s, s * some(r, 0.4, 0.8), s * some(r, 0.7, 1.2)], unit([some(r, -0.4, 0.4), 1, some(r, -0.4, 0.4)]), n => ({ on: 'snow', rgb: shift(tone(WHITE), n[1] * 0.05 - 0.05) }), seed * 40 + i, 5);
});

/** Thick plates of crust that something has pushed up. */
type Slab = [x: number, z: number, wide: number, deep: number, turn: number, tilt: number, y: number];
function slabs(m: Mesh, list: Slab[], seed: number, gritty = true): void {
  const r = rand(seed * 83 + 4);
  list.forEach(([x, z, wide, deep, turn, tilt, y], i) => {
    const planes: Plane[] = [], up = spun(spun(UP, [1, 0, 0], tilt), UP, turn), s = spun([1, 0, 0], UP, turn), t = cross(s, up), mid: V3 = [x, y, z], thick = some(r, 0.0055, 0.008);
    const face = (k: V3, d: number): void => { planes.push([k, dot(k, mid) + d]); };
    face(up, thick);
    face([-up[0], -up[1], -up[2]], thick);
    for (let q = 0; q < 6; q++) {
      const a = (q / 6) * 6.2832 + some(r, -0.35, 0.35), c = Math.cos(a), b = Math.sin(a);
      face(unit(plus(plus(plus([0, 0, 0], s, c), t, b), up, some(r, -0.35, 0.1))), hypot(c * wide, b * deep) * some(r, 0.72, 1));
    }
    stone(m, planes, 0.0018, (p, k, edge) => {
      const top = dot(k, up), rgb = shift(ramp(['#b4654f', '#e6b09f', WHITE], 0.5 + 0.55 * top + (edge ? 0.2 : 0)), 0.08 * noise(p[0] * 30, i, p[2] * 30));
      return { on: 'snow', rgb, also: gritty ? ['salt', edge ? 0.1 : 0.4] : undefined, glow: edge ? 0.05 : 0 };
    });
  });
}
/** A straight pipe with mitred corners: every stretch is a piece of its own, and a flange sits between them. */
function pipe(k: Kit, path: V3[], r: number, n: number, of = ENAMEL): void { k.tube(path, r, n, of, { crease: 360 / n + 6 }); }

/** A main as thick as a person is tall. It comes up out of the crust, runs a little way over it, and goes under again. */
function main1(): Model {
  const m = new Mesh(), r = 0.056, y = 0.05;
  for (let i = 0; i < 6; i++) drip(m, [-0.075 + 0.007 * noise(i, 1, 1), y - 0.02 - 0.003 * (i % 4), 0.046 + 0.012 * noise(i * 3.1, 2, 1)], 0.024 + 0.014 * noise(i, 7, 2), 0.0044, i * 40);
  slabs(m, [[-0.3, 0.07, 0.055, 0.042, 20, 24, 0.012], [0.3, 0.07, 0.052, 0.038, -15, 26, 0.012], [0.32, -0.06, 0.045, 0.036, 200, 18, 0.01]], 12, false);
  lumps(m, [[0.05, y + r - 0.006, 0.004], [-0.16, y + r - 0.007, 0.012], [0.19, y + r - 0.006, 0]], 0.03, 3);
  return structure('salt_pipe_1', k => {
    pipe(k, [[-0.31, -0.36, 0], [-0.31, -0.03, 0], [-0.27, y, 0], [-0.075, y, 0]], r, 10);
    pipe(k, [[-0.075, y, 0], [0.13, y, 0]], r, 10);
    pipe(k, [[0.13, y, 0], [0.26, y, 0], [0.3, -0.03, 0], [0.3, -0.36, 0]], r, 10);
    for (const x of [-0.262, -0.082, 0.123]) flange(k.along([x, y, 0], [x + 0.05, y, 0]), r + 0.012, 0, 10);
    k.at(0.03, -0.01, 0).prism([[-0.024, -0.07], [0.024, -0.07], [0.024, 0.07], [-0.024, 0.07]], 0.036, IRON, { bevel: 0.004, taper: [0.7, 0.92] });
    k.at(-0.02, y + r - 0.006, 0).round([[0.0135, 0], [0.0135, 0.014], [0.006, 0.016], [0.006, 0.034]], 6, STEEL);
    wheel(k.at(-0.02, y + r + 0.03, 0), 0.023, 4, PATINA);
    k.mesh(m);
  }, OLD);
}
/** A main that burst long ago. What was in it has grown out of its mouth. */
function burst(): Model {
  const m = new Mesh(), r = 0.055, way = unit([0.9, 0.3, 0.3]), mouth = plus([-0.26, -0.03, -0.08], way, 0.42), lit: Lit[] = [{ at: plus(mouth, way, -0.02), reach: 0.17 }], q = rand(77), [s, t] = sides(way, 10);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, d = r * 0.8 * Math.sqrt(i / 9), foot = plus(plus(plus(mouth, s, Math.cos(a) * d), t, Math.sin(a) * d), way, -0.05), out = plus(plus(way, s, Math.cos(a) * (0.12 + d * 10)), t, Math.sin(a) * (0.12 + d * 10));
    const o = { foot, way: out, long: some(q, 0.09, 0.15) * (i ? 1 : 1.35), wide: some(q, 0.015, 0.023) * (i ? 1 : 1.3), spin: q() * 180, seed: 700 + i };
    if (i < 4) crystal(m, o, lit); else spike(m, o, lit);
  }
  skirt(m, 6, 0.09, 0.16, 0.05, 9, lit);
  slabs(m, [[-0.19, 0.02, 0.055, 0.042, 30, 26, 0.014], [-0.23, -0.13, 0.05, 0.036, 100, -18, 0.012]], 15, false);
  return structure('salt_pipe_2', k => {
    const n = 11, at = (along: number, wide: number, torn = 0): V3[] => Array.from({ length: n }, (_, i) => around((i * 360) / n, wide, along + torn * noise(i * 1.7, 3, 3))), body = k.along([-0.26, -0.03, -0.08], mouth), end = at(0.405, r, 0.03);
    body.loft([at(-0.08, r), at(0.2, r)], ENAMEL, { crease: 40 });
    body.loft([at(0.2, r), end], ENAMEL, { crease: 40 });
    body.loft([at(0.36, r - 0.007), end].map(p => [...p].reverse()), stuff('rust', '#5a3226'), { crease: 40 });
    flange(body, r + 0.013, 0.192, n);
    flange(body, r + 0.013, 0.206, n);
    k.mesh(m);
  }, OLD);
}
/** A heat exchanger: thin plates in a heavy frame, held by rods. Taller than a person, and thick with salt at the foot. */
function plateStack(): Model {
  const m = new Mesh(), r = rand(5), half = 0.15, high = 0.2;
  slabs(m, [[-0.05, 0.1, 0.055, 0.036, 10, 22, 0.01]], 18, false);
  skirt(m, 7, 0.06, 0.1, 0.045, 22, [], 1.7);
  return structure('salt_fin_1', k => {
    for (const x of [-half - 0.018, half]) k.at(x, 0, 0, 90).at(0, 0, 0).plate([[-0.075, -0.02], [0.075, -0.02], [0.075, high - 0.02], [0.052, high + 0.012], [-0.052, high + 0.012], [-0.075, high - 0.02]], 0.018, ENAMEL, { bevel: 0.004, back: true });
    for (let i = 0; i < 12; i++) {
      if (i === 8) continue; // one is gone
      const x = mix(-half + 0.012, half - 0.012, i / 11), top = high - 0.018 - (i === 4 ? 0.05 : 0), w = 0.062;
      k.at(x - 0.002, 0, 0, 90, 0, i === 9 ? 7 : some(r, -0.8, 0.8)).plate([[-w, 0.012], [w, 0.012], [w, top - 0.012], [w - 0.014, top], [-w + 0.014, top], [-w, top - 0.012]], 0.0055, FIN, { bevel: 0.0018, back: true });
    }
    for (const s of [-1, 1]) for (const z of [-0.036, 0, 0.036]) k.at(s * (half + 0.018), 0.03, z, s * 90).block(0.009, high - 0.045, 0.008, IRON, { bevel: 0, corner: 0 });
    for (const [y, z] of [[0.05, 0.07], [high - 0.03, 0.07], [0.05, -0.07], [high - 0.03, -0.07]]) k.tube([[-half - 0.03, y, z], [half + 0.03, y, z]], 0.0055, 4, STEEL);
    pipe(k, [[half + 0.012, 0.06, 0], [half + 0.066, 0.06, 0], [half + 0.09, -0.05, 0]], 0.022, 8);
    pipe(k, [[half + 0.012, 0.15, 0.01], [half + 0.084, 0.15, 0.01], [half + 0.108, 0.12, 0.01], [half + 0.112, -0.05, 0.01]], 0.0135, 7, PATINA);
    k.mesh(m);
  }, { ...OLD, high: 0.1, much: 0.95 });
}
/** Tall vanes round a standing pipe, open like the pages of a book. They give the last of the heat to a black sky. */
function vanes(): Model {
  const m = new Mesh();
  skirt(m, 12, 0.04, 0.12, 0.05, 23);
  lumps(m, Array.from({ length: 7 }, (_, i): V3 => around(-90 + i * 30, 0.11, 0)), 0.02, 33);
  return structure('salt_fin_2', k => {
    k.prism(ngon(8, 0.042, 22.5), 0.03, IRON, { bevel: 0.004 });
    k.round([[0.021, 0.03], [0.021, 0.3], [0.027, 0.302], [0.027, 0.312], [0.016, 0.318], [0, 0.318]], 8, ENAMEL, { crease: 50 });
    for (let i = 0; i < 10; i++) {
      const high = 0.262 + 0.02 * noise(i * 2.1, 1, 3), w = 0.128 - (i === 6 ? 0.05 : 0), foot = 0.036;
      k.at(0, 0, 0, -99 + i * 22 + 90).plate([[0.012, foot], [w - 0.02, foot], [w, foot + 0.024], [w, high - 0.03], [w - 0.022, high], [0.012, high]], 0.0052, FIN, { bevel: 0.0018, back: true });
    }
    k.tube(Array.from({ length: 12 }, (_, i) => around(-101 + i * 20.2, 0.118, 0.2)), 0.0045, 4, STEEL);
    pipe(k, [[0, 0.055, 0], [0, 0.055, -0.06], [0, 0.03, -0.09], [0, -0.05, -0.1]], 0.016, 7);
    k.mesh(m);
  }, { ...OLD, high: 0.11, much: 0.95 });
}
/** A loop in a high main, so that it can grow in the sun. It leaks where it turns, and the leak has become a curtain. */
function arch(): Model {
  const m = new Mesh(), r = rand(91), y = 0.4, half = 0.17, lit: Lit[] = [{ at: [-0.02, 0.36, 0.03], reach: 0.18 }];
  for (let i = 0; i < 22; i++) {
    const t = r(), x = mix(-half + 0.03, half - 0.05, t), long = some(r, 0.05, 0.13) * (0.5 + 1.1 * Math.sin(t * 2.6)), z = some(r, -0.014, 0.018);
    spike(m, { foot: [x, y - 0.02, z], way: [some(r, -0.04, 0.04), -1, some(r, -0.04, 0.04)], long, wide: some(r, 0.0055, 0.0105), spin: r() * 180, seed: 900 + i }, lit);
    if (i % 3 === 0) crystal(m, { foot: [x, -0.012, z + 0.01], way: [some(r, -0.12, 0.12), 1, some(r, -0.12, 0.12)], long: some(r, 0.05, 0.13), wide: some(r, 0.012, 0.018), spin: r() * 180, seed: 930 + i }, lit);
  }
  skirt(m, 10, 0.02, 0.06, 0.05, 27, lit, 2.4);
  slabs(m, [[-half - 0.02, 0.05, 0.045, 0.035, 15, 22, 0.01], [half + 0.03, 0.04, 0.042, 0.03, -30, 20, 0.009]], 21, false);
  return structure('salt_arch_1', k => {
    pipe(k, [[-half, -0.05, 0], [-half, 0.2, 0]], 0.03, 9);
    pipe(k, [[-half, 0.2, 0], [-half, y - 0.05, 0], [-half + 0.05, y, 0], [0.02, y, 0]], 0.03, 9);
    pipe(k, [[0.02, y, 0], [half - 0.05, y, 0], [half, y - 0.05, 0], [half, 0.17, 0]], 0.03, 9);
    pipe(k, [[half, 0.17, 0], [half, -0.05, 0]], 0.03, 9);
    for (const [a, b] of [[[-half, 0.194, 0], [-half, 1, 0]], [[-half, y - 0.062, 0], [-half, 1, 0]], [[-half + 0.052, y, 0], [1, y, 0]], [[0.014, y, 0], [1, y, 0]], [[half - 0.062, y, 0], [1, y, 0]], [[half, y - 0.062, 0], [half, 1, 0]], [[half, 0.164, 0], [half, 1, 0]]] as [V3, V3][]) flange(k.along(a, b), 0.041, 0, 9);
    k.tube([[-half, y - 0.09, -0.012], [half, y - 0.09, -0.012]], 0.006, 5, STEEL);
    for (const x of [-half, half]) {
      k.at(x, 0, 0).prism(ngon(6, 0.052, 30), 0.022, IRON, { bevel: 0.004 });
      k.tube([[x, 0.15, -0.02], [x, -0.01, -0.12]], 0.0058, 5, STEEL);
    }
    k.at(-0.03, y - 0.058, 0.004).block(0.05, 0.009, 0.018, IRON, { bevel: 0.002, bottom: true });
    k.at(-0.03, y - 0.066, 0.004).block(0.04, 0.0085, 0.011, LAMP, { bevel: 0, bottom: true });
    k.mesh(m);
  }, OLD);
}
/** Where somebody stands for an hour, and turns. */
function valve(n: number): Model {
  const m = new Mesh(), lit: Lit[] = [{ at: [0.0, 0.05, 0.05], reach: 0.1 }];
  skirt(m, 7, 0.045, 0.08, 0.034, n + 50, lit);
  lumps(m, [[0.05, 0, 0.03], [-0.055, 0, 0.02], [-0.03, 0, -0.045]], 0.017, n + 60);
  return structure(`salt_valve_${n}`, k => {
    if (n === 1) { // one large wheel, upright, on a body that sits across a main
      k.prism(ngon(6, 0.05, 0), 0.012, IRON, { bevel: 0.003 });
      k.at(0, 0.012, 0).prism([[-0.03, -0.026], [0.03, -0.026], [0.03, 0.026], [-0.03, 0.026]], 0.06, ENAMEL, { bevel: 0.004, corner: 0.01, taper: 0.9 });
      k.at(0, 0.072, 0).prism(ngon(6, 0.029, 30), 0.042, ENAMEL, { bevel: 0.006, taper: 0.8 });
      pipe(k, [[-0.02, 0.042, -0.004], [-0.076, 0.042, -0.004], [-0.1, -0.03, -0.004]], 0.018, 8);
      pipe(k, [[0.02, 0.042, -0.004], [0.07, 0.042, -0.004], [0.094, -0.03, -0.004]], 0.018, 8);
      for (const s of [-1, 1]) flange(k.along([s * 0.034, 0.042, -0.004], [s * 0.06, 0.042, -0.004]), 0.027, 0, 8);
      k.along([0, 0.09, 0.016], [0, 0.09, 0.06]).round([[0.013, 0], [0.013, 0.012], [0.007, 0.014], [0.007, 0.038]], 6, STEEL);
      wheel(k.at(0, 0.09, 0.052, 0, 90), 0.05, 5, PATINA);
      k.at(0, 0.034, 0.0262, 0, -3).window(0.026, 0.008, IRON, LAMP, { rim: 0.003, deep: 0.003 });
    } else { // two small ones, on a pair of pipes that come up and go down
      for (const [x, y, z] of [[-0.028, 0.074, 0.006], [0.032, 0.05, -0.012]]) {
        pipe(k, [[x, -0.02, z - 0.05], [x, y - 0.014, z - 0.05], [x, y, z - 0.034], [x, y, z + 0.034], [x, y - 0.014, z + 0.05], [x, -0.03, z + 0.05]], 0.014, 6);
        flange(k.along([x, y, z - 0.006], [x, y, z + 0.02]), 0.022, 0, 7);
        k.tube([[x, y + 0.008, z], [x, y + 0.04, z]], 0.0045, 4, STEEL);
        wheel(k.at(x, y + 0.042, z, 0, x < 0 ? 0 : 14), 0.026, 3, PATINA);
      }
      k.at(0, 0, -0.044).block(0.1, 0.02, 0.026, IRON, { bevel: 0.003 });
    }
    k.mesh(m);
  }, OLD);
}

// ---- what grows by itself --------------------------------------------------------------------------------
/** A group of crystals where a pipe leaks under the crust. */
function cluster(n: number, spires: [compass: number, out: number, long: number, wide: number, lean: number][], small: number): Model {
  const r = rand(n * 61 + 9), m = new Mesh(), far = max(...spires.map(p => p[1])) + 0.035;
  spires.forEach(([a, out, long, wide, lean], i) => crystal(m, { foot: plus([0, -0.012, 0], toward(a), out), way: plus(UP, toward(a + some(r, -20, 20)), lean), long, wide, spin: r() * 180, seed: n * 300 + i }));
  skirt(m, small, far * 0.55, far * 1.25, spires[0][2] * 0.32, n + 70);
  return grown({ name: `salt_crystal_${n}`, mesh: m, reach: 0.07, floor: true });
}
/** A gypsum rose: flat round blades grown through each other. */
function rose(n: number, heads: [x: number, z: number, size: number][]): Model {
  const r = rand(n * 71 + 2), m = new Mesh();
  heads.forEach(([x, z, size], h) => {
    for (let i = 0; i < 9; i++) {
      const up = i ? some(r, 0.1, 0.9) : 1, out = unit(plus(UP, toward(i * 137 + some(r, -20, 20)), (1.15 - up) * 1.6)), mid = plus([x, size * 0.34, z], out, size * some(r, 0.12, 0.42)), [s, t] = sides(plus(toward(i * 137 + 90 + some(r, -30, 30)), UP, some(r, -0.3, 0.3)), some(r, -16, 16));
      const n0 = unit(cross(s, t)), own = some(r, -0.08, 0.08), long = size * some(r, 0.55, 0.95), ring = Array.from({ length: 7 }, (_, q): V3 => { const a = (q / 7) * 6.2832, k = long * (0.86 + 0.2 * noise(q * 3.3, i, h)); return plus(plus(mid, s, Math.cos(a) * k), t, Math.sin(a) * k * 0.8); });
      const look = (edge: boolean, side: number): Paint => ({ on: 'snow', rgb: shift(ramp(['#c9786a', '#efb9ab', '#fff3ea'], edge ? 1 : 0.35 + own), own + side * 0.06), also: ['glassy', 0.35], glow: edge ? 0.16 : 0.05 });
      for (const f of [1, -1]) {
        const n1: V3 = [n0[0] * f, n0[1] * f, n0[2] * f], heart = m.point(plus(mid, n1, long * 0.13), n1, look(false, f)), rim = ring.map(p => m.point(p, unit(plus(n1, unit(less(p, mid)), 0.35)), look(true, f)));
        rim.forEach((a, q) => { const b = rim[(q + 1) % 7]; if (f > 0) m.face(heart, a, b); else m.face(heart, b, a); });
      }
    }
  });
  return grown({ name: `salt_rose_${n}`, mesh: m, reach: 0.03, floor: true });
}
/** Crust that was pushed up from below and broke: thick plates, one over the other. */
function plates(n: number, list: Slab[]): Model {
  const m = new Mesh();
  slabs(m, list, n);
  skirt(m, 7, 0.02, 0.075, 0.032, n + 90);
  return grown({ name: `salt_plate_${n}`, mesh: m, reach: 0.05, floor: true });
}

export const models: Model[] = [
  terrace({
    seed: 1, plan: { // white in the middle; three narrow terraces go up on one side, wide pans lie lower on the other
      turn: 12, at: 0.38,
      near: {
        turn: 194, at: 0.4, near: { level: 0, kind: 'white', grain: 0.093 },
        far: { turn: 110, at: 0.12, near: { level: -0.036, kind: 'rose', grain: 0.104 }, far: { level: -0.05, kind: 'rust', grain: 0.092 } },
      },
      far: {
        turn: 8, at: 0.53, near: { turn: 96, at: -0.22, near: { level: 0.026, kind: 'rust', grain: 0.092 }, far: { level: 0.026, kind: 'rose', grain: 0.104 } },
        far: { turn: 14, at: 0.67, near: { turn: 100, at: 0.2, near: { level: 0.052, kind: 'ochre', grain: 0.104 }, far: { level: 0.052, kind: 'white', grain: 0.106 } }, far: { level: 0.078, kind: 'rose', grain: 0.106 } },
      },
    },
  }),
  terrace({
    seed: 2, plan: { // a rose pan, with an empty channel along it
      turn: 72, at: 0.41,
      near: {
        turn: 256, at: 0.4, near: { turn: 330, at: 0.55, near: { level: 0, kind: 'rose', grain: 0.093 }, far: { level: 0.02, kind: 'white', grain: 0.106 } },
        far: { turn: 256, at: 0.475, near: { level: -0.05, kind: 'rust', grain: 0.085 }, far: { turn: 170, at: 0.1, near: { level: 0.012, kind: 'white', grain: 0.104 }, far: { level: 0.03, kind: 'ochre', grain: 0.104 } } },
      },
      far: { turn: 78, at: 0.6, near: { turn: 160, at: -0.12, near: { level: -0.03, kind: 'white', grain: 0.104 }, far: { level: -0.03, kind: 'ochre', grain: 0.104 } }, far: { level: -0.058, kind: 'rust', grain: 0.093 } },
    },
  }),
  terrace({
    seed: 3, plan: { // rust below, white above, and a narrow ochre terrace across the corner
      turn: 318, at: 0.44,
      near: {
        turn: 126, at: 0.43, near: { turn: 40, at: 0.62, near: { level: 0, kind: 'white', grain: 0.093 }, far: { level: -0.026, kind: 'rose', grain: 0.104 } },
        far: { turn: 122, at: 0.6, near: { turn: 30, at: -0.05, near: { level: -0.034, kind: 'rust', grain: 0.092 }, far: { level: -0.034, kind: 'rose', grain: 0.104 } }, far: { level: -0.066, kind: 'rust', grain: 0.093 } },
      },
      far: { turn: 322, at: 0.575, near: { turn: 230, at: 0.08, near: { level: 0.03, kind: 'ochre', grain: 0.104 }, far: { level: 0.03, kind: 'rust', grain: 0.092 } }, far: { level: 0.062, kind: 'white', grain: 0.104 } },
    },
  }),
  tower(1, 0, [
    [186, 0.066, 0.62, 0.066, 0.02], [146, 0.078, 0.5, 0.058, 0.08], [226, 0.078, 0.53, 0.06, 0.1], [262, 0.092, 0.39, 0.052, 0.2], [108, 0.092, 0.35, 0.05, 0.22],
    [204, 0.12, 0.42, 0.055, 0.18], [166, 0.128, 0.33, 0.05, 0.28], [242, 0.13, 0.28, 0.046, 0.38], [126, 0.132, 0.26, 0.044, 0.42], [82, 0.115, 0.2, 0.038, 0.5], [286, 0.125, 0.19, 0.036, 0.6], [186, 0.165, 0.2, 0.04, 0.5],
  ]),
  tower(2, -11, [ // this one was pushed aside by what grew under it
    [238, 0.045, 0.5, 0.07, 0.1], [204, 0.1, 0.4, 0.056, 0.26], [276, 0.088, 0.44, 0.058, 0.2], [180, 0.135, 0.29, 0.05, 0.42], [250, 0.13, 0.33, 0.052, 0.36], [306, 0.12, 0.27, 0.046, 0.46],
    [222, 0.165, 0.22, 0.042, 0.6], [152, 0.12, 0.24, 0.042, 0.5], [334, 0.12, 0.17, 0.034, 0.7], [120, 0.12, 0.17, 0.034, 0.6], [284, 0.16, 0.18, 0.036, 0.75],
  ]),
  main1(), burst(), plateStack(), vanes(), arch(), valve(1), valve(2),
  cluster(1, [[0, 0, 0.24, 0.032, 0.05], [140, 0.035, 0.17, 0.026, 0.3], [250, 0.034, 0.14, 0.024, 0.45], [40, 0.034, 0.11, 0.02, 0.6]], 9),
  cluster(2, [[200, 0.012, 0.15, 0.028, 0.25], [80, 0.03, 0.11, 0.021, 0.5], [310, 0.035, 0.08, 0.018, 0.8]], 8),
  cluster(3, [[0, 0.01, 0.33, 0.04, 0.12], [170, 0.036, 0.25, 0.034, 0.1], [80, 0.045, 0.18, 0.028, 0.36], [260, 0.046, 0.15, 0.026, 0.5], [215, 0.066, 0.1, 0.022, 0.8]], 10),
  rose(1, [[0, 0, 0.046], [0.062, 0.022, 0.028]]), rose(2, [[0, 0, 0.036], [-0.048, 0.034, 0.026], [0.042, 0.042, 0.02]]),
  plates(1, [[0, 0, 0.06, 0.045, 20, 16, 0.012], [0.05, 0.03, 0.045, 0.038, 75, -24, 0.017], [-0.055, 0.02, 0.04, 0.034, -30, 9, 0.006]]),
  plates(2, [[0, 0, 0.05, 0.04, 0, 34, 0.02], [-0.02, -0.045, 0.055, 0.036, 15, -12, 0.007], [0.055, 0.01, 0.036, 0.03, 60, 20, 0.009], [-0.06, 0.03, 0.03, 0.024, 100, -8, 0.005]]),
];
