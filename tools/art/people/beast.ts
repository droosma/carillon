// Creatures and machines that are not built like a person. Each one brings a small skeleton of its own: a list of bones, all of them
// upright in the rest pose, so that a turn of zero is how it was sculpted. What hangs on the bones comes in two kinds:
//
//   layers   soft, melted or lumpy forms: a shape from sdf.ts, turned into a mesh by the kit (flesh, felt, rock, castings)
//   pieces   exact forms, built point by point: blades, limbs, horns, cables, lines of light, wings, crystals. Crisp, and cheap
//
// Both are fixed to one bone (`on`), or hang between several (`by`) and bend with them. The result is stored exactly like a person,
// and `src/view/beast.ts` makes it move.
//
//   beast({ name: 'foe_thing', kind: 'thing', bones: [...], layers: [...], pieces: [...] })      goes straight into `models` of a pack
//
// Everything is in metres, standing on y = 0 and facing +z, left is +x.
import { field, newMat, noise, paint, rgb, type Look, type Mat, type Shape, type V3 } from '../sdf.ts';
import { SURFACES, type Surface } from '../surfaces.ts';
import { BONES } from '../../../src/view/bones.ts';
import type { Layer, Part, Person } from './bake.ts';
import { top, type Body } from './body.ts';

const { abs, cos, exp, floor, hypot, max, min, PI, sin, sqrt } = Math;

// ---- vectors ----------------------------------------------------------------------------------------------------------------------
export const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
export const ease = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: V3, b: V3): V3 => add(a, b, -1);
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const unit = (a: V3): V3 => {
  const l = hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const mix3 = (a: V3, b: V3, t: number): V3 => add(a, sub(b, a), t);
export const far = (a: V3, b: V3): number => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** The same point on the other side. */
export const other = ([x, y, z]: V3): V3 => [-x, y, z];
/** Turn a point round the upright axis, in degrees. */
export const spun = ([x, y, z]: V3, deg: number): V3 => {
  const a = (deg * PI) / 180, c = cos(a), s = sin(a);
  return [x * c + z * s, y, z * c - x * s];
};
/** The same on both sides, one of them for each bone. */
export const sides = <T>(make: (s: 1 | -1, name: 'l' | 'r') => T): T[] => [make(1, 'l'), make(-1, 'r')];

// ---- what a creature is made of ---------------------------------------------------------------------------------------------------
export interface Joint {
  name: string;
  /** The bone it hangs on. Only the first one has none. */ up?: string;
  /** Where it begins and turns. */ at: V3;
  /** Where it ends. Only needed for soft things, and only if that is not where its first child begins. */ to?: V3;
}
/** How something hangs on the skeleton. */
interface Hang {
  /** Hard: fixed to this bone. */ on?: string;
  /** Soft: bends with these bones, by how near they are. */ by?: string[];
  /** How far a bend reaches into the soft part, in metres. */ soft?: number;
  /** Your own shares for a point, by the names of the bones. */ share?: (p: V3) => Record<string, number>;
}
export interface Coat extends Hang {
  shape: Shape;
  tris: number;
  res: number;
  /** Never drop what lies inside another layer. For things that are open, thin, or can be moved apart. */ whole?: boolean;
}
/** An exact mesh. `own` gives the shader two numbers at every point, 0 to 1: as a rule how far along it is, and how far across. */
export interface Mesh { pos: V3[]; nor: V3[]; own: [number, number][]; idx: number[] }
/** One point of a piece while it is being coloured. */
export interface Spot { p: V3; n: V3; a: number; b: number; /** 1 in the open, 0 in a corner. */ open: number }
export interface Piece extends Hang {
  mesh: Mesh;
  /** The same thing as a shape. It throws soft shadow on what is near it, and hides what lies inside it. */ shape?: Shape;
  surface: Surface;
  color: string;
  /** One of PART: drawn in its own way. */ part?: number;
  glow?: number;
  /** A number of its own, 0 to 1, so that two blades of one colour do not look the same. */ vary?: number;
  /** One more number for the shader, 0 to 1. */ more?: number;
  /** Keep its points when the whole figure is thinned out (people/lite.ts): for circles that everybody looks at. Not for parts that use `vary`. */ firm?: boolean;
  dress?: (m: Mat, s: Spot) => void;
}
export interface Plan {
  name: string;
  /** Which way of moving in src/view/beast.ts. */ kind: string;
  bones: Joint[];
  layers?: Coat[];
  pieces?: Piece[];
  /** The bone to look at in a portrait. */ face: string;
  /** How much of it a portrait shows, in metres. */ frame: number;
  /** How much room it needs on the ground, in metres from its middle. */ room: number;
  /** Texture scale. 2.4 is right for something as big as a person; less for a giant. */ grain?: number;
  /** Colour of the light in it. */ light?: string;
  aoReach?: number;
  wear?: number;
  finish?: Person['finish'];
}

type Share = { joint: number[]; share: number[] };
/** The nearest bones share a point: near a joint two of them, in the middle of a limb only one. */
function follow(bones: Joint[], by: string[], soft: number): (p: V3) => Share {
  const list = by.map(name => {
    const i = bones.findIndex(b => b.name === name), b = bones[i];
    if (!b) throw new Error(`no bone called "${name}"`);
    const to = b.to ?? bones.find(c => c.up === name)?.at ?? b.at, way = sub(to, b.at);
    return { i, at: b.at, way, long: dot(way, way) || 1e-9 };
  });
  return p => {
    const away = list.map(b => {
      const h = clamp(dot(sub(p, b.at), b.way) / b.long);
      return hypot(...sub(p, add(b.at, b.way, h)));
    });
    const best = min(...away), sum = new Map<number, number>();
    list.forEach((b, k) => {
      const w = exp(-(((away[k] - best) / soft) ** 2));
      if (w > 0.01) sum.set(b.i, (sum.get(b.i) ?? 0) + w);
    });
    return top(sum);
  };
}

/** Turn a plan into something that `bakePerson` understands. */
export function beast(plan: Plan): Person {
  const { bones, pieces = [], layers: coats = [] } = plan;
  const index = (name: string): number => {
    const i = bones.findIndex(b => b.name === name);
    if (i < 0) throw new Error(`${plan.name}: no bone called "${name}"`);
    return i;
  };
  bones.forEach((b, i) => {
    if (i && index(b.up ?? '') >= i) throw new Error(`${plan.name}: "${b.name}" comes before its parent`);
  });
  const hung = (h: Hang): ((p: V3) => Share) => {
    if (h.on) {
      const one: Share = { joint: [index(h.on), 0, 0, 0], share: [255, 0, 0, 0] };
      return () => one;
    }
    const own = h.share;
    if (own) return p => top(new Map(Object.entries(own(p)).map(([k, v]) => [index(k), v])));
    return follow(bones, h.by ?? [bones[0].name], h.soft ?? 0.06);
  };

  // the pieces as one shape: for soft shadow, and to drop what nobody can see
  const solid = pieces.flatMap(p => (p.shape ? [p.shape] : []));
  const over = (s: Shape, x: number, y: number, z: number): number => hypot(x - s.b[0], y - s.b[1], z - s.b[2]) - s.b[3];
  const nearest = (list: Shape[], x: number, y: number, z: number): number => {
    let d = 9;
    for (const s of list) if (over(s, x, y, z) < d) d = min(d, s.d(x, y, z));
    return d;
  };
  const everything = [...solid, ...coats.map(c => c.shape)];
  /** How much air there is in front of a point. */
  const reach = plan.aoReach ?? 0.12, open = (p: V3, n: V3): number => {
    let o = 1;
    for (const r of [reach * 0.18, reach * 0.55]) o = min(o, clamp(nearest(everything, ...add(p, n, r)) / (r * 0.9)));
    return o;
  };

  let now: (p: V3) => Share = () => ({ joint: [0, 0, 0, 0], share: [255, 0, 0, 0] });
  const layers = coats.map((l): Layer => {
    const weigh = hung(l);
    // `bakePerson` asks for `on` once to measure the layer, and once more for every point of it. The first answer says "hard", because
    // soft layers are only looked for in a box the size of a person. After that this layer weighs its own points.
    let measured = false;
    return {
      shape: l.shape, tris: l.tris, res: l.res, whole: l.whole,
      get on() {
        now = weigh;
        if (measured) return undefined;
        measured = true;
        return BONES[0];
      },
    };
  });

  const parts = pieces.map((q): Part => {
    const { pos, nor, own, idx } = facing(q.mesh), weigh = hung(q), n = pos.length;
    const joint = new Uint8Array(n * 4), share = new Float32Array(n * 4);
    pos.forEach((p, i) => {
      const w = weigh(p);
      for (let k = 0; k < 4; k++) { joint[i * 4 + k] = w.joint[k]; share[i * 4 + k] = w.share[k] / 255; }
    });
    const base = rgb(q.color), colour = (p: V3, g: V3, i: number): V3 => {
      const v = 1 + 0.07 * noise(p[0] * 7 + 5, p[1] * 7, p[2] * 7 + (q.vary ?? 0) * 40), m = newMat();
      m.r = base[0] * v; m.g = base[1] * v; m.b = base[2] * v;
      q.dress?.(m, { p, n: g, a: own[i][0], b: own[i][1], open: open(p, g) });
      return [m.r, m.g, m.b];
    };
    return {
      skin: {
        pos: Float32Array.from(pos.flat()), nor: Float32Array.from(nor.flat()), uv: new Float32Array(n * 2), idx: Uint32Array.from(idx),
        joint, share
      },
      surface: q.surface, color: q.color, slot: q.part, glow: q.glow, tint: colour,
      // neighbours that differ a lot are not melted together
      face: i => own[i], jaw: p => (
        q.firm ? 0.05 + 0.95 * abs(sin(p[0] * 911 + p[1] * 577 + p[2] * 353)) : max(0.02, q.vary ?? 0.5)
      ), age: q.more ?? 0,
    };
  });

  const body = {
    distance: (x: number, y: number, z: number) => nearest(solid, x, y, z),
    joints: bones.map(b => b.at), build: { base: 'beast' }, weigh: (p: V3) => now(p),
  };
  const look: Record<string, string> = {
    kind: plan.kind, bones: bones.map(b => `${b.name}:${b.up ?? ''}`).join(), face: plan.face, frame: String(plan.frame),
    room: String(plan.room), grain: String(plan.grain ?? 2.4), light: plan.light ?? '#5fe0d2',
  };
  return {
    name: plan.name, body: body as unknown as Body, layers, parts, aoReach: plan.aoReach, wear: plan.wear, finish: plan.finish,
    look: look as Person['look'],
  };
}

// ---- exact meshes -----------------------------------------------------------------------------------------------------------------
export const join = (...list: Mesh[]): Mesh => {
  const out: Mesh = { pos: [], nor: [], own: [], idx: [] };
  for (const m of list) {
    const first = out.pos.length;
    out.pos.push(...m.pos); out.nor.push(...m.nor); out.own.push(...m.own);
    for (const i of m.idx) out.idx.push(first + i);
  }
  return out;
};
/** Every triangle looks the way its points do. Those without any size are dropped. */
function facing(m: Mesh): Mesh {
  const idx: number[] = [];
  for (let t = 0; t < m.idx.length; t += 3) {
    const [a, b, c] = [m.idx[t], m.idx[t + 1], m.idx[t + 2]], n = cross(sub(m.pos[b], m.pos[a]), sub(m.pos[c], m.pos[a]));
    if (hypot(...n) < 1e-10) continue;
    if (dot(n, add(add(m.nor[a], m.nor[b]), m.nor[c])) < 0) idx.push(a, c, b);
    else idx.push(a, b, c);
  }
  return { ...m, idx };
}
/** The other way round, for the back of something thin. */
export const inside = (m: Mesh): Mesh => ({ ...m, nor: m.nor.map(n => [-n[0], -n[1], -n[2]]) });
export const moved = (m: Mesh, f: (p: V3) => V3): Mesh => {
  const h = 0.001, pos = m.pos.map(f), nor = m.nor.map((n, i) => {
    // carry two directions across the surface along, and stand up again on what they have become
    const p = m.pos[i], a = unit(cross(n, abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), b = cross(n, a);
    return unit(cross(sub(f(add(p, a, h)), pos[i]), sub(f(add(p, b, h)), pos[i])));
  });
  return { ...m, pos, nor };
};
/**
 * A net of points, `rows` by `cols`. `away` says roughly which way is out. The directions of the points follow from their neighbours;
 * `ring` means that the last column lies on the first one.
 */
export function net(
  rows: number, cols: number, at: (i: number, j: number) => V3, own: (i: number, j: number) => [number, number],
  away: (p: V3, i: number, j: number) => V3, ring = false,
): Mesh {
  const P = Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: cols + 1 }, (_, j) => at(i, j)));
  const out: Mesh = { pos: [], nor: [], own: [], idx: [] };
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
    const back = P[max(0, i - 1)][j], fore = P[min(rows, i + 1)][j];
    const left = ring && j === 0 ? P[i][cols - 1] : P[i][max(0, j - 1)], right = ring && j === cols ? P[i][1] : P[i][min(cols, j + 1)];
    const o = away(P[i][j], i, j), c = cross(sub(fore, back), sub(right, left)), l = hypot(...c);
    let n: V3 = l < 1e-9 ? unit(o) : [c[0] / l, c[1] / l, c[2] / l];
    if (dot(n, o) < 0) n = [-n[0], -n[1], -n[2]];
    out.pos.push(P[i][j]); out.nor.push(n); out.own.push(own(i, j));
  }
  const id = (i: number, j: number): number => i * (cols + 1) + j;
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    // cut every square the short way
    const a = id(i, j), b = id(i, j + 1), c = id(i + 1, j), d = id(i + 1, j + 1);
    if (far(out.pos[a], out.pos[d]) < far(out.pos[b], out.pos[c])) out.idx.push(a, b, d, a, d, c);
    else out.idx.push(a, b, c, b, d, c);
  }
  return out;
}
/** Flat-sided: every triangle gets points of its own. For crystals. */
export function faceted(
  tris: [V3, V3, V3][], middle: V3 = [0, 0, 0], own: (k: number, p: V3) => [number, number] = k => [k / 255, 0]
): Mesh {
  const out: Mesh = { pos: [], nor: [], own: [], idx: [] };
  tris.forEach(([a, b, c], k) => {
    let n = unit(cross(sub(b, a), sub(c, a)));
    if (dot(n, sub(a, middle)) < 0) n = [-n[0], -n[1], -n[2]];
    for (const p of [a, b, c]) { out.idx.push(out.pos.length); out.pos.push(p); out.nor.push(n); out.own.push(own(k, p)); }
  });
  return out;
}
/** A disc or a washer, looking along `out`. Its two numbers are where a point is on it, from side to side and from low to high. */
export function disc(at: V3, out: V3, r: number, hole = 0, n = 20): Mesh {
  const z = unit(out), x = unit(cross(abs(z[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], z)), y = cross(z, x);
  const q = (i: number, j: number): [number, number] => {
    const a = (j / n) * 2 * PI, k = i ? 1 : hole / r;
    return [cos(a) * k, sin(a) * k];
  };
  const p = (i: number, j: number): V3 => add(add(at, x, q(i, j)[0] * r), y, q(i, j)[1] * r);
  return net(1, n, p, (i, j) => [q(i, j)[0] * 0.5 + 0.5, q(i, j)[1] * 0.5 + 0.5], () => z, true);
}
/** Something turned on a lathe: [radius, height] points from the bottom up, round the line from `at` along `up`. Corners stay sharp. */
export function turned(profile: [number, number][], at: V3, up: V3 = [0, 1, 0], n = 20): Mesh {
  const y = unit(up), x = unit(cross(abs(y[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1], y)), z = cross(x, y);
  const p = ([r, h]: [number, number], j: number): V3 => {
    const a = (j / n) * 2 * PI;
    return add(add(add(at, y, h), x, cos(a) * r), z, sin(a) * r);
  };
  const low = profile[0][1], tall = profile.at(-1)![1] - low || 1;
  return join(...profile.slice(1).map((q, k) => {
    const from = profile[k], way: [number, number] = [q[1] - from[1], from[0] - q[0]];
    const m = net(1, n, (i, j) => p(i ? q : from, j), (i, j) => [((i ? q : from)[1] - low) / tall, j / n], () => y, true);
    // directions from the profile itself, so that a cone is a cone up to its rim
    m.nor = m.nor.map((_, i) => {
      const a = ((i % (n + 1)) / n) * 2 * PI, l = hypot(...way) || 1;
      return add(add(y.map(v => (v * way[1]) / l) as V3, x, (cos(a) * way[0]) / l), z, (sin(a) * way[0]) / l);
    });
    return m;
  }));
}
/** A box with sharp edges, by half sizes, turned so that its +z looks along `out`. */
export function crate(at: V3, half: V3, out: V3 = [0, 0, 1], up: V3 = [0, 1, 0]): Mesh {
  const z = unit(out), x = unit(cross(up, z)), y = cross(z, x), axes = [x, y, z];
  return join(...[0, 1, 2].flatMap(k => [1, -1].map(s => {
    const [u, v] = [axes[(k + 1) % 3], axes[(k + 2) % 3]], [hu, hv] = [half[(k + 1) % 3], half[(k + 2) % 3]],
      n = axes[k].map(c => c * s) as V3;
    return net(1, 1, (i, j) => add(add(add(at, n, half[k]), u, (i * 2 - 1) * hu), v, (j * 2 - 1) * hv), (i, j) => [i, j], () => n);
  })));
}

/** A flat piece cut from sheet, with bevelled edges. The outline is convex, seen from the front; its middle comes to `at`, its face looks along `out`. */
export function plank(outline: [number, number][], half: number, at: V3, out: V3 = [0, 0, 1], up: V3 = [0, 1, 0], bevel = 0.006): Mesh {
  const z = unit(out), x = unit(cross(up, z)), y = cross(z, x), n = outline.length;
  const mid = outline.reduce(([a, b], [c, d]): [number, number] => [a + c / n, b + d / n], [0, 0]);
  const place = ([a, b]: [number, number], d: number): V3 => add(add(add(at, x, a), y, b), z, d);
  const inner = outline.map(([a, b]): [number, number] => {
    const l = hypot(a - mid[0], b - mid[1]), k = max(0, 1 - (bevel * 1.3) / l);
    return [mid[0] + (a - mid[0]) * k, mid[1] + (b - mid[1]) * k];
  });
  const m: Mesh = { pos: [], nor: [], own: [], idx: [] };
  const face = (pts: V3[], away: V3, own: [number, number][]): void => {
    const first = m.pos.length;
    pts.forEach((p, i) => { m.pos.push(p); m.nor.push(away); m.own.push(own[i]); });
    for (let i = 2; i < pts.length; i++) m.idx.push(first, first + i - 1, first + i);
  };
  // `own`: 0 on the edge and a half in the middle, so that paint can chip where the edges are
  for (const s of [1, -1]) {
    const rim = inner.map(p => place(p, half * s)), centre = place(mid, half * s), way = z.map(v => v * s) as V3;
    for (let i = 0; i < n; i++) face([centre, rim[i], rim[(i + 1) % n]], way, [[0.5, 0.5], [0, 0.5], [0, 0.5]]);
  }
  for (let i = 0; i < n; i++) {
    const [a, b] = [outline[i], outline[(i + 1) % n]], [c, d] = [inner[i], inner[(i + 1) % n]],
      flat: V3 = unit(add(add([0, 0, 0], x, b[1] - a[1]), y, a[0] - b[0]));
    const outer = dot(flat, sub(place(a, 0), place(mid, 0))) < 0 ? (flat.map(v => -v) as V3) : flat, deep = max(0.0005, half - bevel);
    face([place(a, -deep), place(b, -deep), place(b, deep), place(a, deep)], outer, [[0, 0], [0, 1], [0.3, 1], [0.3, 0]]);
    for (const s of [1, -1]) face(
      [place(a, deep * s), place(b, deep * s), place(d, half * s), place(c, half * s)], unit(add(outer, z, s)),
      [[0, 0], [0, 1], [0.05, 1], [0.05, 0]]
    );
  }
  return m;
}
/** One ring of a hull: how far forward, half its width and height, how high its middle is, and how square it is (2 is an ellipse). */
export interface Ring { z: number; w: number; h: number; y: number; n: number }
/** A hull: rounded boxes from back to front, with a skin stretched over them. `close` shuts the back and the front. */
export function hull(rings: Ring[], round = 28, close: [boolean, boolean] = [true, true]): {
  mesh: Mesh;
  shape: Shape;
  at(z: number, deg: number, lift?: number): V3
} {
  const on = (r: Ring, a: number, k = 1): V3 => {
    const c = cos(a), s = sin(a), e = 2 / r.n;
    return [Math.sign(c) * abs(c) ** e * r.w * k, r.y + Math.sign(s) * abs(s) ** e * r.h * k, r.z];
  };
  const rows = [...(close[0] ? [0] : []), ...rings.map((_, i) => i), ...(close[1] ? [rings.length - 1] : [])];
  const size = (i: number): number => ((close[0] && i === 0) || (close[1] && i === rows.length - 1) ? 0.001 : 1),
    long = rings.at(-1)!.z - rings[0].z;
  const mesh = net(rows.length - 1, round, (i, j) => on(rings[rows[i]], (j / round) * 2 * PI, size(i)), (i, j) => [
    clamp((rings[rows[i]].z - rings[0].z) / long), j / round
  ],
    (p, i) => {
      if (size(i) < 1) return [0, 0, i ? 1 : -1];
      // straight out from the skin: where a ring only gets narrower, as on the face of a frame, that is forwards
      const a = rings[max(0, rows[i] - 1)], b = rings[min(rings.length - 1, rows[i] + 1)], out = unit(sub(p, [0, rings[rows[i]].y, p[2]]));
      return add(add([0, 0, 0], out, b.z - a.z), [0, 0, 1], (a.w + a.h - b.w - b.h) / 2);
    }, true);
  const ring = (z: number): Ring => {
    const i = clamp(rings.findIndex(r => r.z > z) - 1, 0, rings.length - 2) | 0,
      k = z >= rings.at(-1)!.z ? 1 : z <= rings[0].z ? 0 : (z - rings[i].z) / (rings[i + 1].z - rings[i].z),
      [a, b] = z >= rings.at(-1)!.z ? [rings.at(-2)!, rings.at(-1)!] : [rings[i], rings[i + 1]];
    return { z, w: a.w + (b.w - a.w) * k, h: a.h + (b.h - a.h) * k, y: a.y + (b.y - a.y) * k, n: a.n + (b.n - a.n) * k };
  };
  const low = rings[0].z, high = rings.at(-1)!.z, most = max(...rings.map(r => max(r.w, r.h))), mid = (low + high) / 2;
  const d = (x: number, y: number, z: number): number => {
    const r = ring(clamp(z, low, high)), soft = min(r.w, r.h) * 0.55, a = abs(x) - r.w + soft, b = abs(y - r.y) - r.h + soft,
      side = min(max(a, b), 0) + hypot(max(a, 0), max(b, 0)) - soft, end = max(low - z, z - high);
    return (min(max(side, end), 0) + hypot(max(side, 0), max(end, 0))) * 0.9;
  };
  return { mesh, shape: field(d, [0, ring(mid).y, mid, hypot(most * 1.45, long / 2)]), at: (z, deg, lift = 0) => {
    const r = ring(z), p = on(r, (deg * PI) / 180), o = unit(sub(p, [0, r.y, z]));
    return add(p, o, lift);
  } };
}
/** A pebble: a ball with twenty sides, knocked out of shape. */
export function pebble(at: V3, r: number, seed: number): Mesh {
  const g = (1 + sqrt(5)) / 2, pts: V3[] = [];
  for (const a of [-1, 1]) for (const b of [-g, g]) pts.push([0, a, b], [a, b, 0], [b, 0, a]);
  const v = pts.map((p, i): V3 => {
    const u = unit(p), k = r * (0.72 + 0.5 * abs(noise(i * 1.7 + seed, seed * 3.1, i * 0.9)));
    return [at[0] + u[0] * k, at[1] + u[1] * k * 0.8, at[2] + u[2] * k];
  });
  const tris: [V3, V3, V3][] = [];
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) {
    if ([far(pts[i], pts[j]), far(pts[j], pts[k]), far(pts[i], pts[k])].every(d => d < 2.01)) tris.push([v[i], v[j], v[k]]);
  }
  return faceted(tris, at);
}

// ---- things drawn along a curve ---------------------------------------------------------------------------------------------------
/** A value that changes smoothly along something, from its first number at 0 to its last at 1. */
export const track = (v: number[]) => (t: number): number => {
  if (v.length === 1) return v[0];
  const f = clamp(t) * (v.length - 1), i = min(v.length - 2, floor(f)), k = f - i;
  const [p, a, b, q] = [v[max(0, i - 1)], v[i], v[i + 1], v[min(v.length - 1, i + 2)]];
  return a + 0.5 * k * (b - p + k * (2 * p - 5 * a + 4 * b - q + k * (3 * (a - b) + q - p)));
};
/** A smooth curve through points. */
export const curve = (pts: V3[]) => {
  const [x, y, z] = [0, 1, 2].map(k => track(pts.map(p => p[k])));
  return (t: number): V3 => [x(t), y(t), z(t)];
};

export interface Rail {
  path: V3[];
  /** Half the width, along the way: one number or several. */ wide: number | number[];
  /** Half the thickness. */ deep: number | number[];
  /** Which way the flat side looks, along the way: one direction or several. */ face?: V3 | V3[];
  /** Leave it out for something round. A number makes a blade, domed in the middle, with edges this thick. */ edge?: number;
  /** A ridge along the middle of a blade, this much higher. */ keel?: number;
  /** Bends a blade round what lies behind it, like the wall of a barrel: one divided by the radius, along the way. */ bow?: number | number[];
  /** Rounds off the two ends of a blade, over so many metres. */ blunt?: [number, number];
  /** Round things: how round the two ends are, 0 flat to 1 half a ball. */ ends?: [number, number];
  /** How finely the curve is followed. */ steps?: number;
}
interface Frame { p: V3; b: V3; o: V3; way: V3; w: number; e: number }
export interface Sweep extends Shape {
  /** A point on the surface: `t` along it (0 to 1), `u` across it (-1 to 1), on its face (1) or its back (-1), `lift` above it. */
  on(t: number, u?: number, side?: number, lift?: number): V3;
  /** Which way is out there. */ out(t: number, u?: number, side?: number): V3;
  /** How far along a point is, 0 to 1. */ t(x: number, y: number, z: number): number;
  frame(t: number): Frame;
  /** As an exact mesh: so many steps along it, and across or round it; `behind` is for the back of a blade. */
  mesh(along?: number, round?: number, behind?: number): Mesh;
}
/** A limb, a blade, a horn, a hose: anything that is drawn along a curve and may be flat, twisted and tapered. */
export function sweep(r: Rail): Sweep {
  const list = (v: number | number[]) => (typeof v === 'number' ? [v] : v), n = r.steps ?? max(6, (r.path.length - 1) * 6);
  const at = curve(r.path), wide = track(list(r.wide)), deep = track(list(r.deep)), f = r.face ?? [0, 0, 1];
  const face = curve(typeof f[0] === 'number' ? [f as V3] : (f as V3[])), edge = r.edge ?? 0, keel = r.keel ?? 0, ends = r.ends ?? [1, 1];
  const bow = track(list(r.bow ?? 0)), blunt = r.blunt ?? [0, 0];
  const P: V3[] = [], N: V3[] = [], B: V3[] = [], A: V3[] = [], W: number[] = [], D: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, along = unit(sub(at(min(1, t + 0.5 / n)), at(max(0, t - 0.5 / n)))), g = face(t);
    let flat = add(g, along, -dot(g, along));
    // a side that looks the way the curve runs is no side: take another one
    if (hypot(...flat) < 0.02) flat = cross(along, abs(along[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
    flat = unit(flat);
    P.push(at(t)); A.push(along); N.push(flat); B.push(cross(along, flat)); W.push(max(0.0015, wide(t))); D.push(max(0.0015, deep(t)));
  }
  const S = P.slice(1).map((p, i) => ({ way: sub(p, P[i]), long: dot(sub(p, P[i]), sub(p, P[i])) || 1e-12 })),
    whole = S.reduce((l, s) => l + sqrt(s.long), 0);
  /** What is left of the width near a rounded end. */
  const cutOff = (t: number): number => {
    let k = 1;
    blunt.forEach((l, e) => { const at = (e ? 1 - t : t) * whole; if (l && at < l) k *= sqrt(max(0, 1 - (1 - at / l) ** 2)); });
    return k;
  };
  let seg = 0, part = 0; // the last answer of `near`
  const near = (x: number, y: number, z: number): void => {
    let best = 1e9;
    for (let i = 0; i < n; i++) {
      const p = P[i], s = S[i].way, a = x - p[0], b = y - p[1], c = z - p[2];
      const h = clamp((a * s[0] + b * s[1] + c * s[2]) / S[i].long), e = (a - s[0] * h) ** 2 + (b - s[1] * h) ** 2 + (c - s[2] * h) ** 2;
      if (e < best) { best = e; seg = i; part = h; }
    }
  };
  /** Half the thickness of a blade, `u` across from its middle. */
  const swell = (u: number, d: number): number => edge + max(0, d - edge) * (1 - u * u);
  const d = (x: number, y: number, z: number): number => {
    near(x, y, z);
    const i = seg, h = part, q: V3 = [x - P[i][0] - S[i].way[0] * h, y - P[i][1] - S[i].way[1] * h, z - P[i][2] - S[i].way[2] * h];
    const t = (i + h) / n, w = max(0.0015, (W[i] + (W[i + 1] - W[i]) * h) * cutOff(t)), e = D[i] + (D[i + 1] - D[i]) * h;
    const b = dot(q, B[i]) * (1 - h) + dot(q, B[i + 1]) * h,
      o = dot(q, N[i]) * (1 - h) + dot(q, N[i + 1]) * h + 0.5 * bow(t) * min(abs(b), w) ** 2;
    const end = (i === 0 && h === 0) || (i === n - 1 && h === 1) ? sqrt(max(0, dot(q, q) - b * b - o * o)) : 0;
    if (!edge) {
      const c = min(w, e), k0 = hypot(b / w, o / e, end / c), k1 = hypot(b / (w * w), o / (e * e), end / (c * c));
      return k1 < 1e-9 ? -c : ((k0 * (k0 - 1)) / k1) * 0.86;
    }
    const u = clamp(b / w, -1, 1), r2 = min(edge, w * 0.8) * 0.9, slope = (2 * max(0, e - edge) * abs(u)) / w;
    const p = abs(b) - w + r2, v = (abs(o) - swell(u, e) + r2) / sqrt(1 + slope * slope);
    return (min(max(p, v), 0) + hypot(max(p, 0), max(v, 0), end) - r2) * 0.86;
  };
  let mid: V3 = [0, 0, 0];
  for (const p of P) mid = add(mid, p, 1 / P.length);
  const size = max(...P.map((p, i) => hypot(...sub(p, mid)) + max(W[i], D[i]) + 0.5 * abs(bow(i / n)) * W[i] ** 2));
  const base = field(d, [...mid, size + 0.002]);
  const frame = (t: number): Frame => {
    const g = clamp(t) * n, i = min(n - 1, floor(g)), h = g - i, m = (l: V3[]) => mix3(l[i], l[i + 1], h);
    const w = max(0.0015, (W[i] + (W[i + 1] - W[i]) * h) * cutOff(t));
    return { p: m(P), b: unit(m(B)), o: unit(m(N)), way: unit(m(A)), w, e: D[i] + (D[i + 1] - D[i]) * h };
  };
  /** How high the surface is above the middle line, with its ridge. */
  const height = (t: number, u: number, e: number): number => {
    if (!edge) return e * sqrt(max(0, 1 - u * u));
    return swell(u, e) + keel * (1 - ease(0, 0.42, abs(u))) * sin(PI * clamp(t));
  };
  const on = (t: number, u = 0, side = 1, lift = 0): V3 => {
    const { p, b, o, w, e } = frame(t);
    return add(add(p, b, u * w), o, side * (height(t, u, e) + lift) - 0.5 * bow(t) * (u * w) ** 2);
  };
  const out = (t: number, u = 0, side = 1): V3 => {
    const h = 0.02, a = sub(on(min(1, t + h), u, side), on(max(0, t - h), u, side)),
      b = sub(on(t, min(1, u + h), side), on(t, max(-1, u - h), side));
    const c = unit(cross(a, b)), o = frame(t).o;
    return dot(c, o) * side < 0 ? [-c[0], -c[1], -c[2]] : c;
  };
  /** The back of a blade is seldom looked at, and gets a third of the points. */
  const blade = (rows: number, across: number, behind: number): Mesh => {
    // more rows where an end is rounded off
    const [from, to] = [blunt[0] / whole, 1 - blunt[1] / whole], round = [0.04, 0.16, 0.42], stops = [
      ...(blunt[0] ? [0, ...round.map(k => k * from)] : []), ...Array.from({ length: rows + 1 }, (_, i) => from + ((to - from) * i) / rows),
      ...(blunt[1] ? [...round.map(k => 1 - k * (1 - to)).reverse(), 1] : []),
    ];
    rows = stops.length - 1;
    const t = (i: number): number => stops[i], u = (j: number, m: number): number => (j / m) * 2 - 1;
    const flat = [1, -1].map(s => {
      const m = s > 0 ? across : behind;
      return net(rows, m, (i, j) => on(t(i), u(j, m), s), (i, j) => [t(i), j / m], (_p, i) => frame(t(i)).o.map(v => v * s) as V3);
    });
    const rims = [1, -1].map(
      s => net(rows, 1, (i, j) => on(t(i), s, j ? 1 : -1), i => [t(i), s > 0 ? 1 : 0], (_p, i) => frame(t(i)).b.map(v => v * s) as V3)
    );
    const caps = [0, 1].filter(e => frame(e).w > 0.02).map(e => {
      const way = frame(e).way.map(v => v * (e ? 1 : -1)) as V3;
      return net(1, across, (i, j) => on(e, u(j, across), i ? 1 : -1), (_i, j) => [e, j / across], () => way);
    });
    return join(...flat, ...rims, ...caps);
  };
  const pipe = (rows: number, round: number): Mesh => {
    // the two ends are closed by rings that get smaller: [how far along, how far out beyond the end, how much of the width]
    const curve3 = round > 8 ? [0.4, 0.75, 1] : [0.55, 1]; // thin things do with less
    const cap = (e: 0 | 1): [number, number, number][] => (
      ends[e] > 0.02 ? curve3.map(k => [e, sin((k * PI) / 2) * ends[e], cos((k * PI) / 2)]) : [[e, 0, 0]]
    );
    const steps = Array.from({ length: rows + 1 }, (_, i): [number, number, number] => [i / rows, 0, 1]),
      all = [...cap(0).reverse(), ...steps, ...cap(1)];
    const place = (i: number, j: number): V3 => {
      const [t, beyond, k] = all[i], { p, b, o, way, w, e } = frame(t), a = (j / round) * 2 * PI;
      return add(add(add(p, way, beyond * min(w, e) * (t ? 1 : -1)), b, cos(a) * w * k), o, sin(a) * e * k);
    };
    return net(all.length - 1, round, place, (i, j) => [all[i][0], j / round], (p, i) => {
      const [t, beyond, k] = all[i], q = frame(t), away = sub(p, q.p), end = q.way.map(v => v * (t ? 1 : -1)) as V3;
      return k < 0.01 ? end : beyond ? add(away, end, 0.001) : add(away, q.way, -dot(away, q.way));
    }, true);
  };
  return {
    ...base, on, out, frame,
    t: (x, y, z) => { near(x, y, z); return (seg + part) / n; },
    mesh: (along = 12, round = edge ? 6 : 10, behind = 2) => (edge ? blade(along, round, behind) : pipe(along, round)),
  };
}
/** A thin raised strip that lies on something. `at` gives the place, which way is out, and which way it runs. */
export function strip(
  rows: number, at: (t: number) => { p: V3; out: V3; way: V3 }, wide: (t: number) => number, high: number, from = 0, to = 1
): Mesh {
  const shape: [number, number][] = [[-1, -1.6], [0, 1], [1, -1.6]];
  return net(rows, 2, (i, j) => {
    const { p, out, way } = at(i / rows), side = unit(cross(out, way)), [u, h] = shape[j];
    return add(add(p, side, u * wide(i / rows)), out, h * high);
  }, (i, j) => [from + ((to - from) * i) / rows, j / 2], (_p, i, j) => add(
    at(i / rows).out, unit(cross(at(i / rows).out, at(i / rows).way)), shape[j][0] * 1.4
  ));
}
/** A strip along a blade: a line of light, an inlay, a scratch. `u` is where it runs across the blade, -1 to 1. */
export function seam(s: Sweep, o: {
  u?: number | number[];
  side?: number;
  from?: number;
  to?: number;
  r?: number;
  high?: number;
  a?: number;
  b?: number;
  n?: number
}): Mesh {
  const { u = 0, side = 1, from = 0.08, to = 0.92, r = 0.008, high = 0.0055, a = 0, b = 1, n = 16 } = o;
  const across = track(typeof u === 'number' ? [u] : u), t = (k: number) => from + (to - from) * k,
    at = (k: number) => s.on(t(k), across(k), side);
  return strip(n, k => ({
    p: at(k), out: s.out(t(k), across(k), side), way: unit(sub(at(min(1, k + 0.02)), at(max(0, k - 0.02)))),
  }), k => r * (0.12 + 0.88 * min(1, 4 * k, 4 * (1 - k)) ** 0.6), high, a, b);
}
/** Points along the surface of a sweep, for something that lies on it. */
export function along(s: Sweep, o: { u?: number | number[]; side?: number; from?: number; to?: number; lift?: number; n?: number }): V3[] {
  const { u = 0, side = 1, from = 0, to = 1, lift = 0, n = 14 } = o, across = track(typeof u === 'number' ? [u] : u);
  return Array.from({ length: n + 1 }, (_, i) => s.on(from + ((to - from) * i) / n, across(i / n), side, lift));
}

// ---- placing ----------------------------------------------------------------------------------------------------------------------
/** Put a shape somewhere, its +z looking along `out` and its +y as near to `up` as it goes. */
export function put(s: Shape, at: V3, out: V3 = [0, 0, 1], up: V3 = [0, 1, 0]): Shape {
  const z = unit(out), side = cross(up, z), x = hypot(...side) < 1e-4 ? unit(cross([0, 0.3, 1], z)) : unit(side), y = cross(z, x), b = s.b;
  const inv = <R>(g: (a: number, b: number, c: number, o: Mat) => R) => (px: number, py: number, pz: number, o?: Mat): R => {
    const v: V3 = [px - at[0], py - at[1], pz - at[2]];
    return g(dot(v, x), dot(v, y), dot(v, z), o as Mat);
  };
  return { d: inv(s.d), m: inv(s.m), b: [...add(add(add(at, x, b[0]), y, b[1]), z, b[2]), b[3]] };
}
/** Stand a shape that was made along +y on the line from one point to another. */
export function stand(s: Shape, from: V3, to: V3): Shape {
  const y = unit(sub(to, from)), z = abs(y[2]) > 0.9 ? ([0, 1, 0] as V3) : ([0, 0, 1] as V3);
  return put(s, from, unit(add(z, y, -dot(z, y))), y);
}
/** Where a straight line from outside first meets a shape: for things that have to lie on it. */
export function touch(s: Shape, from: V3, way: V3, lift = 0): V3 {
  const w = unit(way);
  let p = from;
  for (let k = 0; k < 160; k++) {
    const d = s.d(...p);
    if (d < 0.0006) break;
    p = add(p, w, max(0.0006, d * 0.8));
  }
  return add(p, w, -lift);
}
/** Which way is out, at a point on a shape. */
export function outward(s: Shape, [x, y, z]: V3, h = 0.004): V3 {
  return unit([s.d(x + h, y, z) - s.d(x - h, y, z), s.d(x, y + h, z) - s.d(x, y - h, z), s.d(x, y, z + h) - s.d(x, y, z - h)]);
}

// ---- looks ------------------------------------------------------------------------------------------------------------------------
/** Parts that `src/view/beast.ts` lights or draws in its own way. From `glass` on they are drawn last, and you can see through them. */
export const PART = { line: 1, lamp: 2, vein: 3, skin: 4, spark: 5, glass: 6, beam: 7 } as const;
export const dye = (s: Shape, surface: Surface, color: string, look: Look = {}): Shape => paint(s, surface, color, { vary: 0.08, ...look });
/** A lamp, a lens, a screen: light that the creature can turn up and down. */
export const lamp = (
  s: Shape, color: string, glow = 0.7, part: number = PART.lamp
): Shape => paint(s, 'plaster', color, { glow, vary: 0, slot: part });
/** Move the colour of a point towards another colour. */
export const tint = (o: Mat, color: string, t: number): void => {
  const [r, g, b] = rgb(color), k = clamp(t);
  o.r += (r - o.r) * k; o.g += (g - o.g) * k; o.b += (b - o.b) * k;
};
export const shade = (o: Mat, k: number): void => { o.r *= k; o.g *= k; o.b *= k; };
/** Make a point partly of something else. */
export const turnInto = (o: Mat, surface: Surface, t: number): void => {
  const i = SURFACES.indexOf(surface), k = clamp(t);
  for (let n = 0; n < o.w.length; n++) o.w[n] *= 1 - k;
  o.w[i] += k;
};
/** Is this point mostly made of that? */
export const madeOf = (o: Mat, surface: Surface): boolean => o.w[SURFACES.indexOf(surface)] > 0.5;
/** Ridges and lines from noise: 1 on the line, 0 away from it. */
export const crack = (x: number, y: number, z: number, thin = 0.12): number => 1 - ease(0, thin, abs(noise(x, y, z)));
