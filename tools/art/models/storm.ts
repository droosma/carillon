// Storm mesas: tables of black rock that lightning has been hitting for a million years. It goes up here, out of the ground.
//
// Layered rock breaks along two directions, so the ground is a floor of slabs with cracks between them, and every cliff shows its beds.
// Where a bolt went through, the rock melted: black glass lies in branching veins, fills the cracks, and stands up in trees. The charge
// has not left. Light creeps in the glass, slabs hang a little above the hole they broke from, and iron dust stands on end.
import type { Model } from '../mesher.ts';
import {
  blend3, broken, chip, clamp, cross, dot, ease, grown, less, Mesh, mix, plus, ramp, shift, spun, stone, tone, toward, unit, type Paint, type Plane,
} from '../nature.ts';
import { facets, fbm, field, noise, polyDist, rand, type V3 } from '../sdf.ts';
import { around, curve, glowing, ngon, structure, stuff, type Kit } from '../structure.ts';
import { SURFACES } from '../surfaces.ts';
import { APOTHEM, apart, behind, flat, groundOf, hexagon, hexed, inset, middle, next, parcels, RIM, some, tidy, UP, type Area, type P2 } from './salt.ts';

const { abs, cos, floor, hypot, max, min, round, sin, sqrt } = Math;
type Dice = () => number;
const NONE: V3 = [0, 0, 0];

// ---- colours ---------------------------------------------------------------------------------------------
const ROCK = ['#5b5468', '#7c7187', '#9b8c9d'], EDGE = '#cdbfca', DUST = ['#87757c', '#a7939a', '#c9b5b2'], ASH = '#e2dbe2', GLASS = '#16131f', SMOKE = '#4b4366', LIGHT = '#b8a4ff', HOT = '#e6deff';
/** Beds of the rock, by height: from here up it is of this colour, and weather has eaten so much of it away. */
const BEDS: [from: number, color: string, eaten: number][] = [
  [-9, '#4f4759', 0], [-0.2, '#96655a', 0.012], [-0.13, '#62566a', 0], [-0.085, '#bb8a75', 0.012], [-0.055, '#574d61', 0], [0.026, '#9c6a5e', 0.011], [0.058, '#665a6e', 0],
  [0.128, '#b67a66', 0.013], [0.156, '#5b5165', 0.002], [0.236, '#c9ab9c', 0.008], [0.258, '#76687a', 0.001], [0.318, '#a06a5c', 0.013], [0.352, '#5f5469', 0], [0.448, '#bb8a75', 0.01], [0.474, '#5b5165', 0],
];
const bedAt = (y: number): number => { let i = BEDS.length - 1; while (y < BEDS[i][0]) i--; return i; };

// ---- glass -----------------------------------------------------------------------------------------------
/** Black glass, a little violet where the light goes through. `thin` is how much of it there is to go through, 0 to 1. */
const glass = (p: V3, n: V3, thin = 0): Paint => {
  const own = noise(n[0] * 3 + p[0] * 5, n[1] * 3, n[2] * 3 + p[2] * 5);
  return { on: 'glassy', rgb: shift(blend3(tone(GLASS), tone(SMOKE), clamp(thin + own * 0.3)), own * 0.3), glow: 0.02 + 0.2 * thin * thin };
};
const lit = (color = LIGHT, glow = 0.7): Paint => ({ on: 'glassy', rgb: tone(color), glow });
/** Nothing that lies on the ground may be taken for ground: it never looks quite straight up. */
const leaned = (n: V3, side: V3): V3 => (n[1] < 0.7 ? n : unit([side[0] * 1.02, 1, side[2] * 1.02]));

// ---- where lightning went: a tree of short straight lines ------------------------------------------------
interface Step { a: P2; b: P2; wide: number; end: number; /** 0 for the first ones, then 1, 2. */ rank: number }
/** Branches over the ground from a point, in so many directions, no further than `far`. */
function branching(at: P2, arms: number, far: number, wide: number, r: Dice, fits: (p: P2) => boolean): Step[] {
  const out: Step[] = [];
  const go = (from: P2, way: number, w: number, left: number, rank: number): void => {
    let p = from, a = way, k = w;
    for (let i = 0; i < left; i++) {
      const long = some(r, 0.034, 0.066) * (rank ? 0.8 : 1), turn = a + some(r, -34, 34), [x, , z] = toward(turn), q: P2 = [p[0] + x * long, p[1] + z * long], thin = k * (rank ? 0.76 : 0.88);
      if (!fits(q) || apart(q, at) > far) return;
      out.push({ a: p, b: q, wide: k, end: i === left - 1 ? k * 0.2 : thin, rank });
      if (rank < 2 && (i > 0 || rank) && r() < (rank ? 0.5 : 0.85)) go(q, a + (r() < 0.5 ? 1 : -1) * some(r, 32, 62), thin * 0.66, round(some(r, 2, rank ? 3 : 5)), rank + 1);
      p = q; k = thin; a = mix(a, turn, 0.35);
    }
  };
  for (let i = 0; i < arms; i++) { const a = (i * 360) / arms + some(r, -16, 16), [x, , z] = toward(a); go([at[0] + x * 0.03, at[1] + z * 0.03], a, wide * some(r, 0.75, 1.1), round(some(r, 7, 12)), 0); }
  return out;
}

// ---- the land --------------------------------------------------------------------------------------------
interface Bench { level: number; /** Size of its slabs. */ size: number; /** The way its joints run. */ grain: number; /** A crack that goes down to the light. */ chasm?: boolean }
interface Cut { turn: number; at: number; near: Plan; far: Plan }
type Plan = Bench | Cut;
interface Table { seed: number; plan: Plan; strikes: [x: number, z: number, arms: number, far: number, wide: number][] }
const isCut = (p: Plan): p is Cut => 'turn' in p;
interface Edge { from: P2; to: P2; out: P2 }
const within = (a: Area, p: P2): boolean => a.every((c, i) => { const q = next(a, i).at; return (q[1] - c.at[1]) * (p[0] - c.at[0]) - (q[0] - c.at[0]) * (p[1] - c.at[1]) > -1e-6; });

function table(o: Table): Model {
  const { seed } = o, r = rand(seed * 89 + 3), m = new Mesh(), benches: { bench: Bench; area: Area }[] = [], edges: Edge[] = [];
  const lay = (area: Area, plan: Plan): void => {
    if (!isCut(plan)) { benches.push({ bench: plan, area }); return; }
    const [x, , z] = toward(plan.turn), far = behind(area, [-x, -z], -plan.at, 9000 + edges.length), i = far.findIndex(c => c.by === 9000 + edges.length);
    edges.push({ from: far[i].at, to: next(far, i).at, out: [x, z] });
    lay(behind(area, [x, z], plan.at, 9000 + edges.length - 1), plan.near);
    lay(far, plan.far);
  };
  lay(hexagon(), o.plan);
  const benchAt = (x: number, z: number, plan = o.plan): Bench => (isCut(plan) ? benchAt(x, z, toward(plan.turn)[0] * x + toward(plan.turn)[2] * z > plan.at ? plan.far : plan.near) : plan);
  const rim = (x: number, z: number): number => APOTHEM - hexed(x, z);
  const warp = ([x, z]: P2): P2 => {
    const k = ease(0, 0.2, rim(x, z)) * ease(0.3, 0.5, hypot(x, z)) * 0.05;
    return [x + k * noise(x * 3 + seed, 2, z * 3), z + k * noise(x * 3, 8 + seed, z * 3)];
  };
  const put = (p: P2, y: number): V3 => { const [x, z] = warp(p); return [x, y, z]; };
  /** Dust lies where the wind lets it: above 0 there is some, and so high. */
  const drift = (x: number, z: number): number => 0.034 * fbm(x * 2.6 + seed * 3, 5, z * 2.6, 2) - 0.0085 + 0.004 * ease(0.35, 0.6, hypot(x, z)) - 0.003 * ease(0.34, 0.2, hypot(x, z));
  const soot = (x: number, z: number): number => max(0, ...o.strikes.map(([a, b, , far]) => ease(far * 0.86, 0.05, hypot(x - a, z - b) + 0.05 * noise(x * 11, seed, z * 11))));
  const height = (x: number, z: number): number => {
    const [a, b] = warp([x, z]), p: P2 = [2 * x - a, 2 * z - b], bench = benchAt(...p), all = benches.filter(e => !e.bench.chasm);
    const level = bench.chasm ? all.sort((q, w) => apart(middle(q.area), p) - apart(middle(w.area), p))[0].bench.level : bench.level;
    return level + max(0.0005, drift(x, z) * 0.6);
  };

  // ---- slabs, with cracks between them
  const rocky = (x: number, z: number, own: number): V3 => shift(ramp(ROCK, 0.5 + 0.75 * fbm(x * 3.1 + seed, 4, z * 3.1, 3) + own), 0.05 * noise(x * 23, 2, z * 23));
  const ground = (p: V3, own: number, edge = false): Paint => {
    const [x, , z] = p, burnt = soot(x, z), dusty = clamp(0.42 + drift(x, z) * 45) * (1 - burnt), ash = ease(0.02, 0.4, burnt) * ease(0.95, 0.5, burnt), c = blend3(blend3(blend3(rocky(x, z, own), tone(ASH), ash * 0.7), tone('#2a2431'), ease(0.45, 1, burnt) * 0.8), ramp(DUST, 0.4 + 0.5 * noise(x * 9, 3, z * 9)), dusty * 0.5);
    return { on: 'slate', rgb: edge ? blend3(c, tone(EDGE), 0.6 - burnt * 0.3) : c, also: ['sand', dusty * 0.6] };
  };
  const gaps: number[] = [], pieces: { area: Area; level: number; lean: P2; mid: P2; own: number }[] = [];
  const span = (a: Area, n: P2): [number, number] => { const v = a.map(c => c.at[0] * n[0] + c.at[1] * n[1]); return [min(...v), max(...v)]; };
  const joint = (a: Area, size: number, grain: number): Area[] => {
    const ways = [grain, grain + 90].map((t): P2 => [toward(t)[0], toward(t)[2]]), long = ways.map(n => { const [lo, hi] = span(a, n); return hi - lo; }), most = max(...long);
    if (most < size * some(r, 0.75, 2.3)) return [a];
    const [x, , z] = toward(grain + (long[0] > long[1] ? 0 : 90) + some(r, -31, 31)), [lo, hi] = span(a, [x, z]), d = mix(lo, hi, some(r, 0.27, 0.73)), id = gaps.push(most > 0.42 ? some(r, 0.006, 0.011) : some(r, 0.0024, 0.006)) - 1;
    return [...joint(behind(a, [x, z], d, id), size, grain), ...joint(behind(a, [-x, -z], -d, id), size, grain)];
  };
  benches.forEach(({ bench, area }) => {
    const { level, size, grain, chasm } = bench;
    if (chasm) {
      const ends = [0, 1].map(q => edges.filter(e => area.some(c => apart(c.at, e.from) < 1e-6) && area.some(c => apart(c.at, e.to) < 1e-6)).slice(-2)[q]), n = 15, away = unit([0.8, 1, 0.8]), flip = apart(ends[0].from, ends[1].from) > apart(ends[0].from, ends[1].to);
      const line = (t: number): V3[] => { const p: P2 = [mix(ends[0].from[0], ends[0].to[0], t), mix(ends[0].from[1], ends[0].to[1], t)], u = flip ? 1 - t : t, q: P2 = [mix(ends[1].from[0], ends[1].to[0], u), mix(ends[1].from[1], ends[1].to[1], u)]; return [0, 0.5, 1].map(e => put([mix(p[0], q[0], e), mix(p[1], q[1], e)], level + (e === 0.5 ? -0.012 : 0.02))); };
      for (let i = 0; i < n; i++) for (const e of [0, 1]) {
        const [a, b] = [line(i / n), line((i + 1) / n)], q = [a[e], a[e + 1], b[e + 1], b[e]], up = cross(less(q[1], q[0]), less(q[2], q[0]))[1] > 0;
        flat(m, up ? q : q.reverse(), p => { const deep = p[1] < level ? 1 : 0, k = clamp(0.35 + 1.1 * noise(p[0] * 11, seed, p[2] * 11)) * deep; return { on: 'glassy', rgb: blend3(tone('#1a1526'), tone(k > 0.6 ? HOT : LIGHT), k), glow: 0.02 + 0.8 * k * k }; }, away);
      }
      return;
    }
    // the bottom of the cracks: black, and dull, or it would shine like something that lies on top
    const depth: Paint = { on: 'slate', rgb: tone('#08070b') }, heart = m.point([...put(middle(area), level - 0.0066)] as V3, UP, depth);
    const line = area.flatMap((c, i) => [0, 0.25, 0.5, 0.75].map(t => put([mix(c.at[0], next(area, i).at[0], t), mix(c.at[1], next(area, i).at[1], t)], level - 0.0066))).map(p => m.point(p, unit([0.8, 0.7, 0.4]), depth));
    line.forEach((a, i) => m.face(heart, a, line[(i + 1) % line.length]));
    const claims: P2[] = [], far = size * 1.9, open = (p: P2, room: number): boolean => claims.every(q => apart(p, q) > room);
    for (const [x, z, arms, reach] of o.strikes) [0.075, 0.15, 0.235, 0.33, 0.44].forEach((d, k) => { // rays and rings, like a pane of glass that was hit
      const many = [arms, arms + 1, arms + 4, arms + 6, arms + 8][k];
      if (d < reach * 0.85) for (let i = 0; i < many; i++) { const [a, , b] = toward((i * 360) / many + some(r, -11, 11) + k * 20), e = d * some(r, 0.9, 1.1); if (within(area, [x + a * e, z + b * e])) claims.push([x + a * e, z + b * e]); }
    });
    const near = claims.length;
    for (let i = 0; i < 130; i++) { const a = r() * 360, d = sqrt(r()) * 0.86, q: P2 = [toward(a)[0] * d, toward(a)[2] * d]; if (within(area, q) && open(q, far * 0.62)) claims.push(q); }
    const seams = new Map<string, number>(), blocks = parcels(area, claims.map(q => ({ at: q }))).map((a, i) => a.map(c => {
      if (c.by === RIM || c.by >= 9000) return c;
      const pair = `${min(i, c.by)}|${max(i, c.by)}`, id = seams.get(pair) ?? gaps.push(some(r, 0.003, 0.0085)) - 1;
      seams.set(pair, id);
      return { at: c.at, by: id };
    }));
    for (const piece of blocks.flatMap((a, i) => (i < near ? [a] : joint(a, size, grain + 47 * i))).map(a => tidy(a, 0.012))) {
      if (piece.length < 3) continue;
      const mid = middle(piece), calm = ease(0.5, 0.34, hypot(...mid)), own = some(r, -0.16, 0.16), lean: P2 = [some(r, -0.045, 0.045) * (1 - calm), some(r, -0.045, 0.045) * (1 - calm)];
      const y0 = level + (some(r, -0.003, 0.006) + (r() < 0.2 ? 0.009 : 0) - (r() < 0.06 ? 0.0035 : 0)) * (1 - calm * 0.85), top = (p: P2): number => y0 + (p[0] - mid[0]) * lean[0] + (p[1] - mid[1]) * lean[1], n = unit([-lean[0], 1, -lean[1]]);
      const half = (c: Area[number]): number => (c.by === RIM || c.by >= 9000 ? 0 : gaps[c.by] / 2), low = inset(piece, half), high = inset(piece, c => (c.by === RIM ? 0 : half(c) + 0.0034));
      pieces.push({ area: piece, level: y0, lean, mid, own });
      const ring = high.map(p => m.point(put(p, top(p)), n, ground(put(p, 0), own)));
      if (high.length > 4 || apart(high[0], high[2]) > 0.13) { const hub = m.point(put(mid, top(mid)), n, ground(put(mid, 0), own)); ring.forEach((a, q) => m.face(hub, a, ring[(q + 1) % ring.length])); } else m.face(...ring);
      piece.forEach((c, q) => {
        if (c.by === RIM) return;
        const t = (q + 1) % piece.length, up = [put(high[q], top(high[q])), put(high[t], top(high[t]))];
        flat(m, [put(low[q], top(low[q]) - 0.0078), put(low[t], top(low[t]) - 0.0078), up[1], up[0]], p => (up.includes(p) ? ground(p, own, true) : { on: 'slate', rgb: tone('#19151f') }));
      });
    }
  });
  const topAt = (p: P2): number => { const s = pieces.find(q => within(q.area, p)); return s ? s.level + (p[0] - s.mid[0]) * s.lean[0] + (p[1] - s.mid[1]) * s.lean[1] : benchAt(...p).level - 0.004; };

  // ---- dust
  const step = 0.07, dots = new Map<string, { id: number; over: number }>();
  const dot2 = (i: number, k: number): { id: number; over: number } | null => {
    const key = `${i}|${k}`, had = dots.get(key), x = (i + (k & 1) * 0.5) * step, z = k * step * 0.866;
    if (had) return had;
    if (rim(x, z) < 0.012 || benchAt(x, z).chasm || edges.some(e => abs((x - e.from[0]) * e.out[0] + (z - e.from[1]) * e.out[1]) < 0.035)) return null;
    const over = drift(x, z), at = put([x, z], benchAt(x, z).level + over), e = 0.02, n = unit([(drift(x - e, z) - drift(x + e, z)) * 18, 1, (drift(x, z - e) - drift(x, z + e)) * 18]), burnt = soot(x, z);
    const made = { id: m.point(at, n, { on: 'sand', rgb: shift(blend3(blend3(rocky(x, z, 0), ramp(DUST, 0.5 + 0.6 * fbm(x * 6, seed, z * 6, 2)), 0.35 + 0.65 * ease(-0.001, 0.0075, over)), tone('#2b2530'), burnt * 0.7), 0.1 * noise(x * 31, 4, z * 17)), also: ['slate', 0.6 * ease(0.007, 0, over)] }), over };
    dots.set(key, made);
    return made;
  };
  for (let k = -13; k < 13; k++) for (let i = -13; i < 13; i++) for (const t of k & 1 ? [[[i, k], [i, k + 1], [i + 1, k + 1]], [[i, k], [i + 1, k + 1], [i + 1, k]]].map(q => q as P2[]) : [[[i, k], [i, k + 1], [i + 1, k]], [[i + 1, k], [i, k + 1], [i + 1, k + 1]]].map(q => q as P2[])) {
    const [a, b, c] = t.map(([x, z]) => dot2(x, z)), l = t.map(([x, z]) => benchAt((x + (z & 1) * 0.5) * step, z * step * 0.866));
    if (a && b && c && l[0] === l[1] && l[1] === l[2] && max(a.over, b.over, c.over) > -0.001) m.face(a.id, b.id, c.id);
  }

  // ---- cliffs: hard beds stand out, soft ones are eaten
  edges.forEach(({ from: a, to: b, out }, w) => {
    const long = apart(a, b), n = max(2, round(long / 0.062)), sideAt = (s: number, t: number): Bench => { const p: P2 = [mix(a[0], b[0], t), mix(a[1], b[1], t)]; return benchAt(p[0] + out[0] * s * 0.012, p[1] + out[1] * s * 0.012); };
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, [p, q] = [sideAt(1, t), sideAt(-1, t)];
      if (p.level === q.level) continue;
      const s = p.level > q.level ? -1 : 1, [high, low] = p.level > q.level ? [p, q] : [q, p], deep = high.level - low.level, rows: [number, number, string][] = [[-0.004, high.level + 0.001, EDGE]];
      for (let y = high.level - 0.004; y > low.level - 0.006; ) { const i = bedAt(y - 0.001), end = max(low.level - 0.008, BEDS[i][0]); rows.push([0.007 - BEDS[i][2], y, BEDS[i][1]], [0.007 - BEDS[i][2] + 0.002, max(end + 0.003, low.level - 0.008), BEDS[i][1]]); y = end - 0.001; if (end <= low.level - 0.008) break; }
      const at = (e: number, row: number): V3 => { const u = (k + e) / n, [off, y] = rows[row], j = off + 0.009 * noise((k + e) * 1.7 + w * 5, row * 0.9, seed) + 0.004 * noise((k + e) * 4.1, row * 2.3, w); return put([mix(a[0], b[0], u) + out[0] * s * j, mix(a[1], b[1], u) + out[1] * s * j], y + 0.002 * noise((k + e) * 2.3, row, 7)); };
      for (let q2 = 1; q2 < rows.length; q2++) {
        const quad = [at(0, q2), at(1, q2), at(1, q2 - 1), at(0, q2 - 1)], shine = low.chasm ? ease(0.35, 1, (high.level - rows[q2][1]) / deep) : 0;
        flat(m, s > 0 ? quad.reverse() : quad, v => ({ on: 'slate', rgb: shift(blend3(tone(rows[q2][2]), tone(LIGHT), shine * 0.55), 0.14 * noise(v[0] * 19, v[1] * 40, v[2] * 19)), glow: shine * 0.16 }));
      }
    }
  });

  // ---- veins of glass where the bolts went
  const steady = (p: P2): boolean => rim(...p) > 0.02 && !benchAt(...p).chasm && edges.every(e => abs((p[0] - e.from[0]) * e.out[0] + (p[1] - e.from[1]) * e.out[1]) > 0.012);
  const cover = (p: P2): number => max(topAt(p), benchAt(...p).level + drift(...p)), ownAt = (p: P2): number => pieces.find(q => within(q.area, p))?.own ?? 0;
  for (const [x, z, arms, far, wide] of o.strikes) for (const { a, b, wide: w, end, rank } of branching([x, z], arms, far, wide, r, steady)) {
    const long = apart(a, b), side: P2 = [(b[1] - a[1]) / long, (a[0] - b[0]) / long], near = 1 - apart(a, [x, z]) / far, at = (p: P2, off: number, up: number): V3 => put([p[0] + side[0] * off, p[1] + side[1] * off], cover(p) + up);
    const strip = (of: [off: number, up: number][], n: V3, look: (p: V3, i: number) => Paint): void => { // one side of a vein, from one step to the next
      const row = (p: P2, k: number): number[] => of.map(([off, up], i) => { const v = at(p, off * k, up); return m.point(v, n, look(v, i)); }), [c, d] = [row(a, 1), row(b, end / w)];
      for (let i = 1; i < of.length; i++) m.face(c[i - 1], d[i - 1], d[i], c[i]);
    };
    const burn = (p: V3, i: number): Paint => (i ? { on: 'slate', rgb: tone('#1c1823') } : ground(p, ownAt([p[0], p[2]])));
    const [n1, n2] = [1, -1].map(e => unit([side[0] * e, 0.8, side[1] * e])), wideBurn = w * (rank ? 2.6 : 3.4) + 0.004;
    if (rank < 1 || w > 0.0042) {
      strip([[-wideBurn, 0.0003], [-w * 0.8, 0.0007]], unit([0, 1, 0]), burn);
      strip([[wideBurn, 0.0003], [w * 0.8, 0.0007]].reverse() as [number, number][], UP, (p, i) => burn(p, 1 - i));
    }
    if (rank < 1) { // the glass itself stands up a little, and its two sides catch the light
      const ridge = w * 0.42 + 0.0018;
      strip([[-w, 0.0008], [0, ridge]], n2, p => glass(p, n2, 0.12));
      strip([[0, ridge], [w, 0.0008]], n1, p => glass(p, n1, 0.12));
    } else strip([[-w, 0.0012], [w, 0.0012]], n1, p => glass(p, n1, 0.12));
    if (rank === 0 && near > 0.2 && r() < 0.6) { // light still creeps in it
      const y = w * 0.42 + 0.0028, k = 0.0009 + 0.0009 * near, n = leaned(UP, [side[0], 0, side[1]]), t = some(r, 0.25, 0.75), mid: P2 = [mix(a[0], b[0], t), mix(a[1], b[1], t)];
      m.face(...[at(a, 0, y), at(mid, -k, y), at(b, 0, y * 0.9), at(mid, k, y)].map(p => m.point(p, n, lit(near > 0.55 ? HOT : LIGHT, 0.5 + 0.4 * near))));
    }
  }

  // ---- splinters: glass near a strike, stone everywhere
  for (let i = 0; i < 26; i++) {
    const [x, z, , far] = o.strikes[i % o.strikes.length], a = r() * 360, d = i % 3 ? sqrt(r()) * 0.72 : some(r, 0.04, far * 0.8), p: P2 = i % 3 ? [toward(a)[0] * d, toward(a)[2] * d] : [x + toward(a)[0] * d, z + toward(a)[2] * d];
    if (!steady(p) || rim(...p) < 0.03) continue;
    const s = i % 3 ? some(r, 0.004, 0.012) : some(r, 0.003, 0.008), up = unit([some(r, -0.6, 0.6), 1, some(r, -0.6, 0.6)]), base = put(p, max(topAt(p), benchAt(...p).level + drift(...p)));
    chip(m, base, [s, s * some(r, 0.5, 1), s * some(r, 0.6, 1)], up, n => (i % 3 ? { on: 'slate', rgb: shift(ramp(ROCK, r()), n[1] * 0.14) } : glass(base, n, 0.2)), seed * 60 + i, 4);
  }

  // ---- the sides of the hexagon
  const deep = [0, 0.032, 0.058, 0.13, 0.2, 0.335];
  benches.forEach(({ bench, area }) => area.forEach((c, q) => {
    if (c.by !== RIM) return;
    const d = next(area, q).at, n = max(1, round(apart(c.at, d) / 0.15)), y0 = bench.chasm ? bench.level : bench.level + 0.001;
    for (let s = 0; s < n; s++) for (let k = bench.chasm ? 4 : 0; k < deep.length - 1; k++) {
      const at = (e: number, row: number, up: boolean): V3 => { const p: P2 = [mix(c.at[0], d[0], (s + e) / n), mix(c.at[1], d[1], (s + e) / n)], l = hypot(...p), y = max(-0.34, y0 - deep[row]), i = bedAt(y0 - deep[k] - 0.01), f = 1 - (BEDS[i][2] + (up ? 0 : 0.002) + 0.006 * noise(p[0] * 9, row * 2, p[1] * 9) + 0.004) * (row ? 1 : 0) / l; return [p[0] * f, y, p[1] * f]; };
      const tint = BEDS[bedAt(y0 - deep[k] - 0.01)][1];
      flat(m, [at(0, k + 1, false), at(1, k + 1, false), at(1, k, true), at(0, k, true)], v => ({ on: 'slate', rgb: shift(tone(tint), 0.12 * noise(v[0] * 17, v[1] * 30, v[2] * 17)) }));
    }
  }));
  return groundOf(`storm_${seed}`, m, height, 0.055);
}

// ---- rock that stands up ----------------------------------------------------------------------------------
/** The look of layered rock: the colour of its bed, lighter where an edge is worn, and dust on whatever is level. */
const bedded = (seed: number, tint: string) => (p: V3, n: V3, edge: boolean): Paint => {
  const own = noise(n[0] * 3 + seed, n[1] * 3, n[2] * 3), run = ease(0.1, 0.6, noise(p[0] * 50 + seed, p[1] * 7, p[2] * 50)) * (1 - abs(n[1])), dusty = ease(0.75, 0.97, n[1]) * (edge ? 0.4 : 0.75);
  const c = shift(blend3(tone(tint), tone('#2b2530'), run * 0.4), own * 0.12 + (edge ? 0.2 : 0) + n[1] * 0.08);
  return { on: 'slate', rgb: blend3(c, ramp(DUST, 0.5 + noise(p[0] * 12, seed, p[2] * 12) * 0.5), dusty * 0.7), also: ['sand', dusty * 0.7] };
};
interface Mesa {
  /** How high, and half as wide as this each way. */ high: number; wide: number; deep: number; turn: number;
  /** The side that has come down, and how much of it, 0 to 1. */ falls: number; gone: number;
  /** Where the bolt went through: which way the crack looks, and how far from the middle it runs. */ split: [turn: number, off: number];
  blocks: number;
  /** How high the slope of debris lies against it. */ slope: number;
}
const SPLIT = 7000, WEST = 8000;
/** How far weather has cut into the rock at this height: soft beds deep, hard ones hardly, and no sharp steps for the sculptor. */
const eatenAt = (y: number): number => { const i = bedAt(y), e = BEDS[i][2], up = BEDS[i + 1]; return up && up[0] - y < 0.005 ? mix((e + up[2]) / 2, e, (up[0] - y) / 0.005) : y - BEDS[i][0] < 0.005 && i ? mix((e + BEDS[i - 1][2]) / 2, e, (y - BEDS[i][0]) / 0.005) : e; };
/** A table of rock: cliffs with flutes in them, a waist, a lid that hangs over. A bolt has split it, and one side has come down. */
function mesa(n: number, o: Mesa): Model {
  const seed = n * 13, r = rand(seed * 47 + 9), m = new Mesh();
  let whole: Area = [[-9, 9], [9, 9], [9, -9], [-9, -9]].map(([x, z]) => ({ at: [x, z] as P2, by: WEST }));
  for (let i = 0; i < 9; i++) { const t = i * 40 + some(r, -13, 13), way = toward(o.turn + t), a = (t * Math.PI) / 180; whole = behind(whole, [way[0], way[2]], hypot(sin(a) * o.wide, cos(a) * o.deep) * some(r, 0.78, 1.12), WEST); }
  const c = toward(o.turn + o.split[0]), across: P2 = [c[0], c[2]], halves = [behind(whole, across, o.split[1], SPLIT), behind(whole, [-c[0], -c[2]], -o.split[1], SPLIT)], outline = whole.map(e => e.at), down = toward(o.falls);
  // blocks: each one a piece of the plan with a height of its own
  const blocks = halves.flatMap(half => {
    const at: P2[] = [];
    for (let i = 0; i < 90 && at.length < o.blocks; i++) { const p: P2 = [some(r, -1, 1) * o.wide * 1.1, some(r, -1, 1) * o.wide * 1.1]; if (within(half, p) && at.every(q => apart(q, p) > o.deep * 0.62)) at.push(p); }
    return parcels(half, at.map(p => ({ at: p })));
  }).map(area => {
    const [x, z] = middle(area), lean = (x * down[0] + z * down[2]) / o.wide, want = o.high * (1 - o.gone * ease(-0.15, 0.75, lean + some(r, -0.2, 0.2))), i = bedAt(want);
    const sides = area.filter(e => e.by !== WEST).map((e): [P2, number, boolean] => { const q = next(area, area.indexOf(e)).at, l = apart(e.at, q) || 1, w: P2 = [(e.at[1] - q[1]) / l, (q[0] - e.at[0]) / l]; return [w, w[0] * e.at[0] + w[1] * e.at[1], e.by === SPLIT]; });
    return { top: want > o.high * 0.93 ? o.high : max(0.06, BEDS[i + (BEDS[i][2] > 0.005 ? 0 : 1)]?.[0] ?? o.high), sides, own: r() * 9 };
  });
  const body = field((x, y, z) => {
    const t = y / o.high, wall = polyDist(x, z, outline), flute = facets(x * 15 + seed, y * 3.2 + bedAt(y) * 5.3, z * 15) - 0.5, small = facets(x * 38, y * 26 + seed, z * 38) - 0.5;
    const cliff = wall + eatenAt(y) + 0.03 * ease(0.05, 0.3, t) * ease(0.72, 0.4, t) - 0.012 * ease(0.8, 0.95, t) + 0.034 * flute + 0.009 * small;
    let d = 9;
    for (const b of blocks) {
      let e = max(cliff, y - b.top + 0.006 * small + 0.006 * (facets(x * 9 + b.own, 1, z * 9) - 0.5));
      for (const [w, at, split] of b.sides) e = max(e, w[0] * x + w[1] * z - at + (split ? 0.0075 + 0.006 * noise(y * 24, seed, 3) + eatenAt(y) * 0.4 : 0.0012 + 0.012 * max(0, small)));
      d = min(d, e);
    }
    const heapUp = (wall - (o.slope - y) * 0.95 - 0.012 * noise(x * 9, seed, z * 9)) * 0.66 + 0.02 * (facets(x * 27 + 5, y * 27, z * 27) - 0.5); // debris lies as steep as it can
    return max(min(d * 0.8, heapUp), -0.05 - y);
  }, [0, o.high / 2, 0, hypot(o.high / 2, o.wide * 1.2 + o.slope * 1.4) + 0.05]);
  // what is in the crack: black glass with light in it, no higher than the rock on both sides of it, and broken off at the top
  const chord = halves[0].find(e => e.by === SPLIT)!, end = next(halves[0], halves[0].indexOf(chord)).at, columns = 7, floors = 6, topOf = (p: P2): number => max(0, ...blocks.filter(b => b.sides.every(([w, at]) => w[0] * p[0] + w[1] * p[1] < at + 0.0005)).map(b => b.top));
  const pane = Array.from({ length: columns + 1 }, (_, i) => {
    const t = mix(0.05, 0.95, i / columns), p: P2 = [mix(chord.at[0], end[0], t), mix(chord.at[1], end[1], t)], both = [1, -1].map(e => topOf([p[0] + across[0] * 0.012 * e, p[1] + across[1] * 0.012 * e]));
    const high = max(0.03, min(...both) - 0.012 + 0.022 * noise(i * 2.3, seed, 4)), edge = i === 0 || i === columns ? 1 : 0;
    return Array.from({ length: floors + 1 }, (_, k): V3 => { const y = mix(-0.02, high, k / floors), back = edge * (i ? -1 : 1) * (0.014 + 0.05 * ease(0.1, 0.4, y / o.high) * ease(0.8, 0.5, y / o.high)) / o.deep / 2; return [p[0] + (end[0] - chord.at[0]) * back, y, p[1] + (end[1] - chord.at[1]) * back]; });
  });
  for (let i = 0; i < columns; i++) for (let k = 0; k < floors; k++) for (const f of [1, -1]) {
    const face: V3 = [c[0] * f, 0, c[2] * f], q = [pane[i][k], pane[i + 1][k], pane[i + 1][k + 1], pane[i][k + 1]].map(p => plus(p, face, 0.0012 + 0.002 * noise(p[1] * 60, p[0] * 60, f)));
    flat(m, dot(cross(less(q[1], q[0]), less(q[2], q[0])), face) > 0 ? q : q.reverse(), p => { const e = noise(p[1] * 17, seed, (p[0] + p[2]) * 30); return { on: 'glassy', rgb: blend3(tone('#1d1829'), tone(e > 0.35 ? HOT : LIGHT), clamp(e * 1.5)), glow: 0.03 + 0.75 * clamp(e * 1.4) }; });
  }
  scree(m, 13, o.wide + o.slope * 0.6, o.wide + o.slope * 1.7, 0.03, n);
  const finish: NonNullable<Model['finish']> = ([x, y, z], up, k, open) => {
    const wall = polyDist(x, z, outline), loose = wall > (o.slope - y) * 0.95 - 0.02 && y < o.slope, bed = BEDS[bedAt(y + 0.004 * noise(x * 13, 2, z * 13))], level = ease(0.72, 0.95, up[1]);
    const run = ease(0.05, 0.6, noise(x * 46, y * 4 + seed, z * 46)) * (1 - level), own = noise(x * 21, y * 9, z * 21), base = loose ? ramp(ROCK, 0.25 + 0.6 * noise(x * 40, y * 40, z * 40)) : shift(tone(bed[1]), own * 0.16);
    const cliff = blend3(base, tone('#2b2533'), run * (loose ? 0.1 : 0.34)), dusty = level * (loose ? 0.5 : 0.8);
    [k.r, k.g, k.b] = shift(blend3(cliff, ramp(DUST, 0.5 + 0.5 * own), dusty * 0.75), (open - 0.75) * 0.25);
    k.w.fill(0); k.w[SURFACES.indexOf('slate')] = 1 - dusty * 0.6; k.w[SURFACES.indexOf('sand')] = dusty * 0.6;
  };
  return grown({ name: `storm_mesa_${n}`, body, mesh: m, res: 0.0085, tris: 2300, crease: 30, finish, wear: 1.1, reach: 0.11, floor: true });
}
/** Blocks that came down, round the foot. */
function scree(m: Mesh, n: number, near: number, far: number, size: number, seed: number, black = 0.2): void {
  const r = rand(seed * 23 + 5);
  for (let i = 0; i < n; i++) {
    const a = r() * 360, d = some(r, near, far), s = size * some(r, 0.35, 1), [x, , z] = toward(a), dark = r() < black, tint = BEDS[2 + floor(r() * 8)][1];
    chip(m, [x * d, 0, z * d], [s, s * some(r, 0.45, 0.9), s * some(r, 0.6, 1)], unit([some(r, -0.5, 0.5), 1, some(r, -0.5, 0.5)]), n2 => (dark ? glass([x * d, 0, z * d], n2, 0.2) : bedded(i, tint)([x * d, 0, z * d], n2, false)), seed * 30 + i, i % 3 ? 4 : 5);
  }
}

// ---- glass that stands up --------------------------------------------------------------------------------
/** One straight stretch of glass: flat sides, so that every one of them catches the light by itself. */
function rod(m: Mesh, a: V3, b: V3, ra: number, rb: number, spin: number, thin: number, sides = 5, end = thin): void {
  const way = unit(less(b, a)), s = spun(unit(cross(way, abs(way[1]) > 0.9 ? [1, 0, 0] : UP)), way, spin), t = cross(way, s), ring = (p: V3, k: number): V3[] => Array.from({ length: sides }, (_, i) => { const u = (i / sides) * 6.2832; return plus(plus(p, s, cos(u) * k), t, sin(u) * k); });
  const [low, high] = [ring(a, ra), ring(b, rb)];
  for (let i = 0; i < sides; i++) { const j = (i + 1) % sides, u = ((i + 0.5) / sides) * 6.2832, n = plus(plus(NONE, s, cos(u)), t, sin(u)); flat(m, [low[i], low[j], high[j], high[i]], p => glass(p, n, high.includes(p) ? end : thin), n); }
}
interface Bolt { at: V3; way: V3; long: number; wide: number; steps: number; rank: number }
/** A sheet of glass that hangs in a fork, torn along its free edge. It is thin enough for light. */
function web(m: Mesh, a: V3, b: V3, c: V3, seed: number): void {
  const mid = (p: V3, q: V3, t: number): V3 => plus(p, less(q, p), t), torn = [mid(b, c, 0.18), mid(mid(b, c, 0.42), a, 0.42 + 0.2 * noise(seed, 1, 1)), mid(mid(b, c, 0.62), a, 0.12), mid(mid(b, c, 0.84), a, 0.3)];
  const n = unit(cross(less(b, a), less(c, a))), line = [b, ...torn, c];
  for (let i = 0; i < line.length - 1; i++) for (const f of [1, -1]) {
    const q = f > 0 ? [a, line[i], line[i + 1]] : [a, line[i + 1], line[i]];
    flat(m, q, p => (p === a ? glass(p, n, 0.35) : { on: 'glassy', rgb: tone(SMOKE), glow: 0.16 + 0.2 * clamp(noise(p[0] * 90, p[1] * 90, p[2] * 90)) }));
  }
}
/** A bolt that turned to glass on its way up: it goes straight, jumps aside, goes straight again, and splits where it jumped. */
function bolt(m: Mesh, o: Bolt, r: Dice, spread: number): void {
  const main = unit(o.way), [s, t] = ((): [V3, V3] => { const a = unit(cross(main, toward(r() * 360))); return [a, cross(main, a)]; })();
  let p = o.at, w = o.wide, hand = r() < 0.5 ? 1 : -1;
  for (let i = 0; i < o.steps; i++) {
    const long = (o.long / o.steps) * some(r, 0.75, 1.3), jump = hand * some(r, 0.3, 0.85), d = unit(plus(plus(main, s, jump), t, some(r, -0.35, 0.35))), q = plus(p, d, long), last = i === o.steps - 1, thin = last ? w * 0.2 : w * some(r, 0.74, 0.92);
    rod(m, plus(p, d, -w * 0.35), q, w, thin, r() * 90, clamp(1 - w / 0.017) * 0.5, o.rank > 1 ? 3 : o.rank ? 4 : 5, last ? 0.95 : undefined);
    if (o.rank < 2) for (const f of [1, -1]) { // a thread of light runs up it, on both sides
      const up = unit(plus(plus(NONE, t, f), s, some(r, -0.4, 0.4))), side = unit(cross(up, d)), k = w * 0.13 + 0.0008, z = (e: V3, wide: number, off: number): V3 => plus(plus(e, up, wide * 0.98 + 0.0006), side, off);
      const line = [z(p, w, -k), z(q, thin, -k * 0.6), z(q, thin, k * 0.6), z(p, w, k)];
      flat(m, dot(cross(less(line[1], line[0]), less(line[2], line[0])), up) > 0 ? line : line.reverse(), () => lit(o.rank ? LIGHT : HOT, o.rank ? 0.6 : 0.85), up);
    }
    if (o.rank < 2 && !last && r() < (o.rank ? 0.75 : 0.95)) {
      const out = unit(plus(plus(plus(main, s, -jump * 1.5 * spread), t, some(r, -0.8, 0.8) * spread), UP, 0.15)), far = o.long * some(r, 0.3, 0.55);
      bolt(m, { at: q, way: out, long: far, wide: thin * 0.62, steps: o.rank ? 2 : 3, rank: o.rank + 1 }, r, spread);
      if (r() < (o.rank ? 0.35 : 0.75)) web(m, q, plus(q, out, far * some(r, 0.3, 0.5)), plus(q, unit(plus(main, s, -jump)), long * some(r, 0.5, 0.8)), i * 7 + o.rank);
    }
    p = q; w = thin; hand = r() < 0.82 ? -hand : hand;
  }
}
/** A blade of broken glass: flat, with its point to one side. */
function shard(m: Mesh, foot: V3, way: V3, long: number, wide: number, turn: number, thin = 0.6): void {
  const d = unit(way), s = spun(unit(cross(d, abs(d[1]) > 0.9 ? [1, 0, 0] : UP)), d, turn), t = cross(d, s), tip = plus(plus(foot, d, long), s, wide * 0.5), low = [plus(foot, s, wide), plus(foot, t, wide * 0.28), plus(foot, s, -wide), plus(foot, t, -wide * 0.28)], mid = plus(plus(foot, d, long * 0.55), s, -wide * 0.7);
  for (const f of [1, -1]) for (const q of [[low[0], tip, low[f > 0 ? 1 : 3]], [low[f > 0 ? 1 : 3], tip, mid], [low[f > 0 ? 1 : 3], mid, low[2]]]) {
    const n = unit(cross(less(q[1], q[0]), less(q[2], q[0]))), out = dot(n, t) * f > 0, k = out ? n : unit([-n[0], -n[1], -n[2]]);
    flat(m, out ? q : [...q].reverse(), p => glass(p, k, p === tip || p === mid ? thin : 0.08), k);
  }
}
/** The splash where something hit, frozen while it stood up: a torn wall round one side, high in its middle. */
function splash(m: Mesh, near: number, high: number, turn: number, seed: number): void {
  const n = 13, at = (i: number, k: number): V3 => { const a = turn - 125 + (i * 250) / n, big = sin((i / n) * Math.PI) ** 0.7, up = high * big * (i % 2 ? some2(i) : 0.42 + 0.3 * some2(i + 9)), out = toward(a + 5 * noise(i, seed, k)), d = near * (1 + 0.12 * noise(i * 2, seed, 1)) + up * (k === 2 ? 0.75 : k === 1 ? 0.22 : 0); return [out[0] * d, k === 0 ? -0.003 : k === 1 ? up * 0.5 : up, out[2] * d]; };
  function some2(i: number): number { return 0.62 + 0.5 * clamp(0.5 + noise(i * 3.7, seed, 2)); }
  for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) for (const f of [1, -1]) {
    const q = [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)], c = unit(cross(less(q[1], q[0]), less(q[2], q[0])));
    flat(m, f > 0 ? q : [...q].reverse(), p => { const e = clamp(p[1] / high); return { ...glass(p, c, 0.1 + 0.75 * e), glow: 0.03 + 0.3 * e * e }; });
  }
}
/** Splinters round a hole. */
function crown(m: Mesh, n: number, near: number, size: number, seed: number, lean = 1): void {
  const r = rand(seed * 61 + 2);
  for (let i = 0; i < n; i++) { const a = r() * 360, long = size * (r() < 0.3 ? some(r, 0.8, 1.15) : some(r, 0.3, 0.6)); shard(m, plus([0, -0.004, 0], toward(a), near * some(r, 0.5, 1.3)), plus(UP, toward(a + some(r, -40, 40)), lean * some(r, 0.4, 2.4)), long, long * some(r, 0.13, 0.24), r() * 180); }
}
/** A puddle of glass, frozen while it ran. */
function puddle(m: Mesh, wide: number, seed: number, glow = 0.5): void {
  const n = 13, rim = Array.from({ length: n }, (_, i): V3 => { const [x, , z] = toward((i * 360) / n), d = wide * (0.62 + 0.55 * clamp(0.5 + noise(i * 1.9, seed, 1))); return [x * d, 0.0014, z * d]; }), hub = m.point([0, 0.007, 0], unit([0.8, 0.9, 0.3]), lit(LIGHT, glow));
  const ring = rim.map(p => m.point(p, unit([p[0] / wide, 0.9, p[2] / wide]), glass(p, UP, 0.1))), mid = rim.map(p => m.point([p[0] * 0.42, 0.006, p[2] * 0.42], unit([p[0] / wide, 0.9, p[2] / wide]), glass(p, UP, 0.45)));
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; m.face(hub, mid[i], mid[j]); m.face(mid[i], ring[i], ring[j], mid[j]); }
}
/** A tree that is a bolt of lightning, turned to glass. */
function tree(n: number, high: number, arms: [way: V3, long: number, wide: number, steps: number][], spread: number): Model {
  const m = new Mesh(), r = rand(n * 67 + 5);
  puddle(m, 0.055 + high * 0.08, n);
  arms.forEach(([way, long, wide, steps], i) => bolt(m, { at: [i ? some(r, -0.02, 0.02) : 0, -0.015, i ? some(r, -0.02, 0.02) : 0], way, long, wide, steps, rank: i ? 1 : 0 }, r, spread));
  crown(m, 8, 0.03, 0.05, n + 5);
  scree(m, 6, 0.05, 0.1, 0.014, n + 40, 0.4);
  return grown({ name: `storm_tree_${n}`, mesh: m, reach: 0.06, floor: true });
}

// ---- slabs that hang above the hole they broke from ------------------------------------------------------
/** The underside of a hanging slab is lit from below. */
const hanging = (seed: number, tint: string) => (p: V3, n: V3, edge: boolean): Paint => {
  const c = bedded(seed, tint)(p, n, edge), k = clamp(-n[1]) * 0.85;
  return k > 0.02 ? { ...c, rgb: blend3(c.rgb, tone(LIGHT), k * 0.55), glow: k * (0.16 + 0.1 * noise(p[0] * 30, 2, p[2] * 30)) } : c;
};
interface Hung { at: V3; wide: number; deep: number; thick: number; turn: number; tilt: number }
function hung(m: Mesh, o: Hung, seed: number): void {
  const r = rand(seed * 43 + 7), n = 7, up = spun(spun(UP, [1, 0, 0], o.tilt), UP, o.turn), s = spun([1, 0, 0], UP, o.turn), t = cross(s, up), walls = Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.2832 + some(r, -0.25, 0.25), c = cos(a), b = sin(a); return { way: plus(plus(NONE, s, c), t, b), far: hypot(c * o.wide, b * o.deep) * some(r, 0.8, 1.05) }; });
  const face = (planes: Plane[], w: V3, through: V3): void => { const u = unit(w); planes.push([u, dot(u, through)]); };
  // two beds
  for (const [low, high, size, slant, tint] of [[0, o.thick * 0.42, 1, 0.1, '#5a4e5e'], [-o.thick * 0.34, 0, 0.94, 0.3, '#a97f70']] as [number, number, number, number, string][]) {
    const planes: Plane[] = [];
    face(planes, up, plus(o.at, up, high - 0.0006));
    face(planes, [-up[0], -up[1], -up[2]], plus(o.at, up, low));
    for (const w of walls) face(planes, plus(w.way, up, -slant * some(r, 0.7, 1.3)), plus(plus(o.at, up, high), w.way, w.far * size));
    const c = toward(o.turn + 30), parts = low === 0 ? broken(planes, c, dot(c, o.at) + some(r, -0.2, 0.2) * o.deep, 0.004) : [planes];
    for (const p of parts) stone(m, p, 0.0028, hanging(seed + (low ? 1 : 0), tint));
  }
  // and what it tore out with it: teeth of rock and glass, pointing down
  for (let i = 0; i < 6; i++) {
    const a = i * 137.5 * 0.01745 + some(r, -0.3, 0.3), k = i ? some(r, 0.32, 0.66) : 0.12, mid = plus(plus(plus(o.at, up, -o.thick * 0.32), s, cos(a) * o.wide * k), t, sin(a) * o.deep * k), long = o.thick * some(r, 0.7, 1.5) * (1.15 - k), wide = o.deep * some(r, 0.26, 0.4);
    if (i % 3 === 2) { rod(m, mid, plus(plus(mid, up, -long * 1.1), s, some(r, -0.012, 0.012)), wide * 0.3, 0.0012, r() * 90, 0.15, 4, 0.9); continue; }
    const planes: Plane[] = [];
    face(planes, up, mid);
    for (let q = 0; q < 5; q++) { const b = (q / 5) * 6.2832 + some(r, -0.3, 0.3), way = plus(plus(NONE, s, cos(b)), t, sin(b)); face(planes, plus(way, up, -some(r, 0.45, 0.9)), plus(mid, way, wide * some(r, 0.8, 1.1))); }
    face(planes, plus([-up[0], -up[1], -up[2]], s, some(r, -0.5, 0.5)), plus(mid, up, -long));
    stone(m, planes, 0.0024, hanging(seed + 5 + i, i % 2 ? '#8f655e' : '#4f4656'));
  }
}
/** The hole: broken rims that point up, and glass at the bottom with light in it. */
function socket(m: Mesh, wide: number, deep: number, turn: number, seed: number): void {
  const r = rand(seed * 71 + 1), n = 9;
  puddle(m, max(wide, deep) * 0.95, seed, 0.8);
  for (let i = 0; i < n; i++) {
    const a = turn + (i * 360) / n + some(r, -10, 10), t = ((a - turn) * Math.PI) / 180, d = hypot(sin(t) * wide, cos(t) * deep) * some(r, 1, 1.18), s = some(r, 0.018, 0.034), out = toward(a), at = plus([0, 0, 0], out, d);
    chip(m, at, [s * 1.25, s * some(r, 0.5, 1.1), s], unit(plus(UP, out, some(r, 0.2, 0.9))), v => bedded(seed + i, BEDS[2 + floor(r() * 7)][1])(at, v, false), seed * 20 + i, 5);
  }
}
function floating(n: number, list: Hung[], bits: number): Model {
  const m = new Mesh(), r = rand(n * 79 + 3), [first] = list;
  socket(m, first.wide * 0.92, first.deep * 0.92, first.turn, n);
  list.forEach((h, i) => hung(m, h, n * 10 + i));
  for (let i = 0; i < bits; i++) { // small pieces that have not made up their mind
    const a = r() * 360, d = some(r, 0.3, 1.25) * first.wide, y = some(r, 0.02, first.at[1] + first.thick), s = some(r, 0.005, 0.013), at = plus([0, y, 0], toward(a), d), up = unit([some(r, -1, 1), some(r, 0.2, 1), some(r, -1, 1)]), down: V3 = [-up[0], -up[1], -up[2]], black = r() < 0.4;
    for (const u of [up, down]) chip(m, at, [s, s * 0.8, s * 0.8], u, v => (black ? glass(at, v, 0.3) : hanging(i, '#6a5a68')(at, v, false)), n * 40 + i, 4);
  }
  return grown({ name: `storm_float_${n}`, mesh: m, reach: 0.07, floor: true });
}

// ---- iron dust that stands on end ------------------------------------------------------------------------
/** The ground is full of iron, and the iron feels the charge: it gathers in domes, and stands up in points along lines nobody can see. */
function filings(n: number, domes: [x: number, z: number, wide: number, long: number, many: number][]): Model {
  const m = new Mesh(), r = rand(n * 97 + 8);
  domes.forEach(([x, z, wide, long, many]) => {
    const at = (a: number, u: number): [V3, V3] => { const out = toward(a), way = unit([out[0] * u * 1.25, 1.02 - u * 0.72, out[2] * u * 1.25]); return [[x + out[0] * wide * u, wide * 0.5 * (1 - u * u), z + out[2] * wide * u], way]; };
    const rings = [0, 0.5, 1.12].map(u => Array.from({ length: u ? 9 : 1 }, (_, i) => at(i * 40, u))), body = (p: V3, n2: V3): number => m.point(plus(p, UP, -0.002), n2, { on: 'bronze', rgb: tone('#231f29') });
    const ids = rings.map(q => q.map(([p, w]) => body(p, w)));
    for (let i = 0; i < 9; i++) { const j = (i + 1) % 9; m.face(ids[0][0], ids[1][i], ids[1][j]); m.face(ids[1][i], ids[2][i], ids[2][j], ids[1][j]); }
    for (let i = 0; i < many; i++) {
      const u = sqrt((i + 0.4) / many), a = i * 137.5, [foot, way] = at(a, u), tall = long * (1.15 - 0.55 * u) * some(r, 0.85, 1.12), w = (wide * 0.62) / sqrt(many), tip = plus(foot, way, tall), [s, t] = [unit(cross(way, toward(a + 90))), toward(a + 90)], own = some(r, -0.1, 0.1);
      const ring = [0, 1, 2, 3].map(q => plus(plus(plus(foot, way, -0.003), s, cos(q * 1.5708) * w), t, sin(q * 1.5708) * w));
      ring.forEach((p, q) => { const e = ring[(q + 1) % 4]; flat(m, dot(cross(less(e, p), less(tip, p)), less(p, foot)) > 0 ? [p, e, tip] : [e, p, tip], v => ({ on: 'bronze', rgb: v === tip ? shift(tone('#b9adc9'), own) : tone('#322c3a') })); });
    }
  });
  return grown({ name: `storm_iron_${n}`, mesh: m, reach: 0.03, floor: true });
}

// ---- pylons ----------------------------------------------------------------------------------------------
const IRON = stuff('hull', '#4a4148', { worn: 0.6, bare: '#8d8088', dirty: 0.5 }), AMBER = stuff('glassy', '#7d4824', { worn: 0.8, bare: '#e0a468', dirty: 0.25, vary: 0.12 }), CORE = { ...glowing(HOT, 0.95), on: 'glassy' as const }, BOLT = stuff('hull', '#6d4f4a', { worn: 0.5, dirty: 0.6 });
/** What heat did to the metal, from its foot to its tip: straw, purple, blue. */
const TEMPER = ['#4a4148', '#5b4a48', '#9a7446', '#8a4f5c', '#5f4a86', '#4a68a8', '#8fb4d8'];
/** Light that jumps from a to b: crooked, and never twice the same. */
function spark(k: Kit, a: V3, b: V3, wide: number, seed: number): void {
  const n = 6, path = Array.from({ length: n + 1 }, (_, i): V3 => { const t = i / n, j = sin(t * Math.PI) * 0.014; return [mix(a[0], b[0], t) + j * noise(i * 2.1, seed, 1), mix(a[1], b[1], t) + 1.6 * j * noise(i * 2.7, seed, 5) + 0.01 * sin(t * Math.PI), mix(a[2], b[2], t) + j * noise(i * 2.3, seed, 9)]; });
  for (const turn of [0, 90]) for (let i = 0; i < n; i++) { const [p, q] = [path[i], path[i + 1]], s: V3 = turn ? [0, 0, wide] : [0, wide, 0]; k.face([plus(p, s, -1), plus(q, s, -1), plus(q, s), plus(p, s)], CORE, true); }
}
/** Two horns of tempered metal on a stack of glass. Whatever comes out of the ground climbs up between them. */
function pylon(n: number, high: number, cut: number): Model {
  const m = new Mesh();
  puddle(m, 0.105, n + 7, 0.7);
  crown(m, 9, 0.085, 0.05, n + 9, 1.3);
  scree(m, 9, 0.08, 0.16, 0.022, n + 60, 0.45);
  for (const c of m.look) c.also = undefined;
  const foot = 0.2, gap = (t: number): number => mix(0.017, 0.082, t ** 1.7), at = (s: number, t: number): V3 => [s * gap(t), mix(foot, high, t), 0];
  return structure(`storm_spire_${n}`, k => {
    k.prism(ngon(6, 0.05, 30), 0.03, IRON, { bevel: 0.005, taper: 0.85 });
    for (const a of [20, 140, 260]) { // three claws in the rock
      k.tube(curve([around(a, 0.02, 0.085), around(a, 0.075, 0.075), around(a, 0.118, 0.03), around(a, 0.135, -0.03)], 2), [0.012, 0.0125, 0.0115, 0.011, 0.01, 0.009, 0.006], 5, IRON);
      k.ring(a, 0.072, 0.07).block(0.03, 0.017, 0.02, BOLT, { bevel: 0.003, bottom: true });
    }
    k.round([[0.024, 0.03], [0.022, 0.2]], 7, IRON);
    for (let i = 0; i < 5; i++) { const y = 0.078 + i * 0.0245, w = 0.047 - i * 0.0035; k.round([[0.02, y + 0.011], [w, y], [w + 0.001, y + 0.004], [0.022, y + 0.019]], 11, AMBER, { crease: 40 }); }
    k.at(0, 0.198, 0).prism([[-0.034, -0.017], [0.034, -0.017], [0.034, 0.017], [-0.034, 0.017]], 0.02, IRON, { bevel: 0.004, bottom: true });
    for (const s of [-1, 1]) {
      const stop = s > 0 ? cut : 1, steps = 9, rings = Array.from({ length: steps + 1 }, (_, i) => {
        const t = (i / steps) * stop, [x, y] = at(s, t), w = mix(0.0135, stop < 1 ? 0.008 : 0.0022, t / stop), d = mix(0.021, stop < 1 ? 0.013 : 0.003, t / stop), torn = i === steps && stop < 1 ? 0.012 : 0;
        return ([[-w * s, 0], [0, -d], [w * 0.9 * s, -d * 0.4], [w * 0.9 * s, d * 0.4], [0, d]] as const).map(([a, b], q): V3 => [x + a, y + torn * noise(q * 2.7, 4, n), b]);
      });
      k.loft((s > 0 ? rings.map(p => [...p].reverse()) : rings), IRON, { crease: 25, end: true, start: true });
    }
    spark(k, at(-1, 0.1), at(1, 0.12), 0.0021, n);
    spark(k, at(-1, 0.42), at(1, min(cut, 0.5) - 0.02), 0.0024, n + 3);
    if (cut === 1) spark(k, at(-1, 0.86), at(1, 0.8), 0.002, n + 6);
    k.at(0, 0.226, 0).ball(0.011, CORE, 7, 5);
    // what it catches goes down into the rock
    for (const [a, far] of [[80, 0.2], [205, 0.17], [318, 0.19]]) { k.tube(curve([around(a, 0.03, 0.21), around(a, 0.09, 0.16), around(a + 6, far * 0.8, 0.02), around(a + 8, far, -0.03)], 2), 0.0058, 4, BOLT); k.ring(a + 8, far - 0.006, -0.004).prism(ngon(5, 0.014), 0.016, IRON, { bevel: 0.003 }); }
    k.mesh(m);
  }, { dust: '#8a7470', much: 0.5, high: 0.05, reach: 0.09, bounce: 0.04, after: (p, _n, c, of) => { if (of === IRON && p[1] > foot) c.rgb = blend3(c.rgb, ramp(TEMPER, (p[1] - foot) / (high - foot) + 0.06 * noise(p[0] * 40, p[1] * 25, p[2] * 40)), 0.85); if (of === AMBER) { c.glow = 0.07; c.lamp = 0.16; } } });
}

/** Plates of rock that slid down, one on another. */
function heap(n: number, list: Hung[]): Model {
  const m = new Mesh(), r = rand(n * 101);
  list.forEach((o, i) => {
    const up = spun(spun(UP, [1, 0, 0], o.tilt), UP, o.turn), s = spun([1, 0, 0], UP, o.turn), t = cross(s, up), planes: Plane[] = [[up, dot(up, o.at) + o.thick / 2], [[-up[0], -up[1], -up[2]], -dot(up, o.at) + o.thick / 2]];
    for (let q = 0; q < 6; q++) { const a = (q / 6) * 6.2832 + some(r, -0.3, 0.3), c = cos(a), b = sin(a), w = unit(plus(plus(plus(NONE, s, c), t, b), up, some(r, -0.25, 0.25))); planes.push([w, dot(w, o.at) + hypot(c * o.wide, b * o.deep) * some(r, 0.75, 1)]); }
    const tint = BEDS[[4, 5, 6, 10, 8][i % 5]][1], c = toward(some(r, 0, 180));
    for (const p of i ? [planes] : broken(planes, c, dot(c, o.at), 0.004)) stone(m, p, 0.0026, bedded(n * 9 + i, tint));
  });
  scree(m, 6, 0.04, 0.1, 0.018, n + 80, 0.3);
  return grown({ name: `storm_slab_${n}`, mesh: m, reach: 0.07, floor: true });
}
/** Where a bolt came out last night: the rock splashed, and set before it could fall back. Still warm. */
function burst(n: number, size: number, turn: number): Model {
  const m = new Mesh();
  puddle(m, size * 0.85, n + 20, 0.9);
  splash(m, size * 0.5, size * 1.15, turn, n + 4);
  crown(m, 7, size * 0.95, size * 0.62, n + 21, 1.5);
  return grown({ name: `storm_glass_${n}`, mesh: m, reach: 0.04, floor: true });
}

export const models: Model[] = [
  table({
    seed: 1, strikes: [[0, 0, 8, 0.72, 0.0125]],
    plan: { turn: 40, at: 0.5, near: { turn: 215, at: 0.56, near: { level: 0, size: 0.15, grain: 12 }, far: { level: 0.045, size: 0.13, grain: 30 } }, far: { level: -0.075, size: 0.16, grain: 60 } },
  }),
  table({
    seed: 2, strikes: [[0.0, 0.0, 7, 0.6, 0.012], [-0.54, 0.3, 4, 0.25, 0.0085]],
    plan: { turn: 105, at: 0.44, near: { turn: 300, at: 0.62, near: { level: 0, size: 0.16, grain: 50 }, far: { level: -0.05, size: 0.14, grain: 20 } }, far: { turn: 103, at: 0.525, near: { level: -0.13, size: 1, grain: 0, chasm: true }, far: { level: 0.03, size: 0.14, grain: 75 } } },
  }),
  table({
    seed: 3, strikes: [[0.4, 0.26, 6, 0.42, 0.0105], [-0.36, -0.34, 7, 0.46, 0.011]],
    plan: { turn: 325, at: 0.52, near: { turn: 148, at: 0.6, near: { level: 0, size: 0.17, grain: 35 }, far: { level: 0.05, size: 0.13, grain: 10 } }, far: { turn: 60, at: 0.1, near: { level: -0.045, size: 0.14, grain: 70 }, far: { level: -0.085, size: 0.14, grain: 25 } } },
  }),
  mesa(1, { high: 0.43, wide: 0.15, deep: 0.11, turn: 20, falls: 110, gone: 0.72, split: [75, -0.03], blocks: 3, slope: 0.07 }),
  mesa(2, { high: 0.31, wide: 0.19, deep: 0.13, turn: -30, falls: 250, gone: 0.6, split: [100, 0.04], blocks: 3, slope: 0.055 }),
  mesa(3, { high: 0.54, wide: 0.11, deep: 0.088, turn: 45, falls: 160, gone: 0.66, split: [60, 0.012], blocks: 2, slope: 0.08 }),
  tree(1, 0.42, [[[0.12, 1, 0.05], 0.44, 0.0155, 8], [[0.8, 0.75, -0.3], 0.19, 0.0085, 4]], 1),
  tree(2, 0.3, [[[-0.3, 1, 0.1], 0.3, 0.0135, 6], [[0.9, 0.7, 0.4], 0.18, 0.0085, 4], [[-0.3, 0.6, -0.9], 0.15, 0.008, 3]], 1.2),
  tree(3, 0.52, [[[0, 1, -0.1], 0.56, 0.018, 9]], 0.95),
  floating(1, [{ at: [0, 0.105, 0], wide: 0.13, deep: 0.095, thick: 0.05, turn: 25, tilt: 5 }], 6),
  floating(2, [{ at: [0, 0.085, 0], wide: 0.1, deep: 0.085, thick: 0.042, turn: -20, tilt: -7 }, { at: [0.03, 0.205, -0.015], wide: 0.07, deep: 0.055, thick: 0.034, turn: 50, tilt: 9 }], 7),
  pylon(1, 0.74, 1), pylon(2, 0.6, 0.62),
  filings(1, [[0, 0, 0.03, 0.03, 30], [0.058, 0.018, 0.017, 0.019, 15]]), filings(2, [[0, 0, 0.023, 0.034, 22], [-0.034, 0.03, 0.013, 0.016, 11]]), filings(3, [[0, 0, 0.025, 0.024, 24], [-0.05, 0.026, 0.018, 0.02, 15], [0.018, 0.052, 0.013, 0.014, 10]]),
  heap(1, [{ at: [0, 0.012, 0], wide: 0.09, deep: 0.062, thick: 0.018, turn: 15, tilt: 9 }, { at: [0.055, 0.024, 0.03], wide: 0.066, deep: 0.045, thick: 0.013, turn: 70, tilt: -24 }, { at: [-0.06, 0.006, 0.045], wide: 0.042, deep: 0.034, thick: 0.014, turn: -40, tilt: 7 }]),
  heap(2, [{ at: [0, 0.04, 0], wide: 0.075, deep: 0.052, thick: 0.017, turn: -10, tilt: 48 }, { at: [0.012, 0.007, 0.06], wide: 0.08, deep: 0.045, thick: 0.015, turn: 20, tilt: -7 }, { at: [-0.075, 0.009, -0.02], wide: 0.04, deep: 0.03, thick: 0.014, turn: 80, tilt: 14 }]),
  heap(3, [{ at: [0, 0.052, 0], wide: 0.058, deep: 0.05, thick: 0.02, turn: 40, tilt: 74 }, { at: [-0.02, 0.012, 0.05], wide: 0.07, deep: 0.04, thick: 0.014, turn: 5, tilt: -14 }]),
  burst(1, 0.052, 20), burst(2, 0.075, 200), burst(3, 0.038, 90),
];
