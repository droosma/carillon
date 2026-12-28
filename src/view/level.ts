// The ground of a battle: the ground of the tile, levelled under the field. One height for the picture and for whoever stands on it.
import * as THREE from 'three';
import { EDGE, hexDist } from './diorama.ts';
import { groundAt } from './models.ts';

type Point = { x: number; z: number };

/** The distance between two points of the map of heights. */
const CELL = 0.025;
/** How far the heights are smoothed: the field is about one hexagon and a half wide to this. */
const SOFT = 0.095;
/** So far round the point that keeps its height, the ground is as high as there. */
const HELD = 0.09;
/** The steepest that the ground gets: less than 0.03 from one hexagon to the next, which are 0.12 apart. */
const SLOPE = 0.12;
/** As far from the middle of a hexagon is still its own ground, and in as far again the ground goes back to the tile. */
const OWN = 0.085, BACK = 0.24;
/** What is left of the detail of the tile, up and down: 0.006 from the deepest to the highest. */
const DETAIL = 0.0015;
/** So far from the middle of the tile its ground is its own: beyond, the map of heights finds the rock that hangs below. */
const TILE = 0.69;
/** No side of a triangle of the picture is longer than this where the ground is moved. */
const LONG = 0.07;
/** So deep below the lowest ground of the field there may still be ground, in a crack. */
const DEEP = 0.3;
/** So many times the sides are halved, which is enough for the longest of any tile. Beside a side that stays whole, it could go on without end. */
const PASSES = 4;

export class Level {
  private readonly ry: number;
  private readonly model: string;
  private readonly x0: number;
  private readonly z0: number;
  private readonly nx: number;
  private readonly nz: number;
  private readonly heights: Float32Array;
  private readonly weights: Float32Array;
  /** What hangs below this is the rock under the tile, and stays. */
  private readonly floor: number;

  /** `centres`: the middles of the hexagons of the field. The ground at `keep` stays as high as it is. */
  constructor(model: string, ry: number, centres: Point[], keep: Point) {
    this.model = model; this.ry = ry;
    const xs = centres.map(p => p.x), zs = centres.map(p => p.z), edge = OWN + BACK + CELL;
    this.x0 = Math.min(...xs) - edge; this.z0 = Math.min(...zs) - edge;
    const nx = (this.nx = Math.ceil((Math.max(...xs) + edge - this.x0) / CELL) + 1), nz = (this.nz = Math.ceil((Math.max(...zs) + edge - this.z0) / CELL) + 1), n = nx * nz;
    this.weights = new Float32Array(n);
    const raw = new Float32Array(n), real = new Float32Array(n);
    let floor = Infinity;
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const x = this.x0 + i * CELL, z = this.z0 + k * CELL, at = k * nx + i, y = this.ground(x, z);
      let near = Infinity;
      for (const c of centres) near = Math.min(near, (c.x - x) ** 2 + (c.z - z) ** 2);
      const t = Math.min(1, Math.max(0, (Math.sqrt(near) - OWN) / BACK));
      this.weights[at] = 1 - t * t * (3 - 2 * t);
      if (hexDist(x, z) < TILE) { raw[at] = y; real[at] = 1; if (this.weights[at] === 1) floor = Math.min(floor, y); }
    }
    this.floor = floor - 0.03;
    const sum = this.blur(raw), of = this.blur(real), smooth = sum.map((v, i) => (of[i] > 1e-3 ? v / of[i] : NaN));
    const low = this.limit(smooth.map(v => (Number.isNaN(v) ? Infinity : v)), 1), high = this.limit(smooth.map(v => (Number.isNaN(v) ? -Infinity : v)), -1), held = this.ground(keep.x, keep.z);
    const limited = low.map((v, at) => {
      const far = Math.max(0, Math.hypot(this.x0 + (at % nx) * CELL - keep.x, this.z0 + Math.floor(at / nx) * CELL - keep.z) - HELD) * SLOPE;
      return Math.min(held + far, Math.max(held - far, (v + high[at]) / 2));
    });
    // smoothed once more, for the creases that the limit leaves: that makes it nowhere steeper
    const whole = this.blur(new Float32Array(n).fill(1));
    this.heights = this.blur(limited).map((v, i) => v / whole[i]);
    // and what the smoothing took from the point that keeps its height is given back, softly
    const lost = held - this.read(this.heights, keep.x, keep.z);
    this.heights = this.heights.map((v, at) => {
      const t = Math.min(1, Math.hypot(this.x0 + (at % nx) * CELL - keep.x, this.z0 + Math.floor(at / nx) * CELL - keep.z) / (HELD * 2));
      return v + lost * (1 - t * t * (3 - 2 * t));
    });
  }

  private ground(x: number, z: number): number {
    const c = Math.cos(this.ry), n = Math.sin(this.ry);
    return groundAt(this.model, x * c - z * n, x * n + z * c);
  }

  private blur(of: Float32Array): Float32Array {
    const { nx, nz } = this, reach = Math.ceil((SOFT * 2.5) / CELL), bell = Array.from({ length: reach * 2 + 1 }, (_, i) => Math.exp(-(((i - reach) * CELL) ** 2) / (2 * SOFT * SOFT)));
    const pass = (from: Float32Array, step: number, long: number, place: (at: number) => number): Float32Array => from.map((_, at) => {
      const here = place(at);
      let sum = 0;
      for (let d = Math.max(-reach, -here); d <= Math.min(reach, long - 1 - here); d++) sum += from[at + d * step] * bell[d + reach];
      return sum;
    });
    return pass(pass(of, 1, nx, at => at % nx), nx, nz, at => Math.floor(at / nx));
  }

  /** The highest map below these heights (`way` 1), or the lowest above them (-1), that is nowhere steeper than the ground may be. */
  private limit(of: Float32Array, way: 1 | -1): Float32Array {
    const { nx, nz } = this, h = of.map(v => v * way), side = SLOPE * CELL, across = side * Math.SQRT2;
    for (const d of [1, -1]) for (let j = 0; j < nz; j++) for (let l = 0; l < nx; l++) {
      const k = d > 0 ? j : nz - 1 - j, i = d > 0 ? l : nx - 1 - l, at = k * nx + i, back = k - d >= 0 && k - d < nz;
      let v = h[at];
      if (i - d >= 0 && i - d < nx) v = Math.min(v, h[at - d] + side);
      if (back) {
        v = Math.min(v, h[at - d * nx] + side);
        if (i > 0) v = Math.min(v, h[at - d * nx - 1] + across);
        if (i < nx - 1) v = Math.min(v, h[at - d * nx + 1] + across);
      }
      h[at] = v;
    }
    return h.map(v => v * way);
  }

  private read(map: Float32Array, x: number, z: number): number {
    const u = Math.max(0, Math.min(this.nx - 1.001, (x - this.x0) / CELL)), v = Math.max(0, Math.min(this.nz - 1.001, (z - this.z0) / CELL)), i = Math.floor(u), k = Math.floor(v), a = u - i, b = v - k, at = k * this.nx + i;
    return (map[at] * (1 - a) + map[at + 1] * a) * (1 - b) + (map[at + this.nx] * (1 - a) + map[at + this.nx + 1] * a) * b;
  }

  /** How much of the levelled ground there is at a point: 1 on the field, 0 where the tile is as it was. */
  weight(x: number, z: number): number { return this.read(this.weights, x, z); }

  /** The height of the ground at a point, in the space of the planet's landscape. */
  at(x: number, z: number): number {
    const w = this.weight(x, z), y = w < 1 ? this.ground(x, z) : 0;
    return w > 0 ? y + (this.read(this.heights, x, z) - y) * w : y;
  }

  /** A copy of the picture of the tile with its points on this ground. The tile itself stays as it is. */
  picture(tile: THREE.BufferGeometry): THREE.BufferGeometry {
    const c = Math.cos(this.ry), n = Math.sin(this.ry), position = tile.getAttribute('position');
    const points = Array.from(position.array), weights: number[] = [];
    const normals = tile.getAttribute('normal'), facing = Array.from({ length: position.count }, (_, i) => normals.getY(i));
    const weightOf = (i: number): number => {
      let w = weights[i];
      if (w !== undefined) return w;
      const x = points[i * 3] * c + points[i * 3 + 2] * n, y = points[i * 3 + 1], z = -points[i * 3] * n + points[i * 3 + 2] * c;
      // a crack or the rim of the tile may go deeper than the field lies: what does not look down there is ground all the same
      const under = y < this.floor && !(facing[i] > -0.3 && y > this.floor - DEEP && hexDist(x, z) < EDGE);
      return (weights[i] = under ? 0 : this.weight(x, z));
    };

    let count = position.count;
    /** The two ends of every new point, in the order in which they are made. */
    const ends: number[] = [], halves = new Map<number, number>();
    /** The point in the middle of a side, or -1 when the side may stay whole: the same answer for both triangles that share it. */
    const half = (a: number, b: number, more: boolean): number => {
      const key = a < b ? a * 1e7 + b : b * 1e7 + a, had = halves.get(key);
      if (had !== undefined) return had;
      const dx = points[a * 3] - points[b * 3], dz = points[a * 3 + 2] - points[b * 3 + 2];
      if (!more || dx * dx + dz * dz <= LONG * LONG || (!weightOf(a) && !weightOf(b))) return -1;
      for (let k = 0; k < 3; k++) points.push((points[a * 3 + k] + points[b * 3 + k]) / 2);
      ends.push(a, b);
      facing.push((facing[a] + facing[b]) / 2);
      halves.set(key, count);
      return count++;
    };
    const index: number[] = [];
    let open: ArrayLike<number> = tile.index!.array;
    for (let pass = 0; open.length; pass++) {
      const next: number[] = [];
      for (let t = 0; t < open.length; t += 3) {
        let a = open[t], b = open[t + 1], d = open[t + 2];
        const more = pass < PASSES;
        let ab = half(a, b, more), bd = half(b, d, more), da = half(d, a, more);
        const cuts = +(ab >= 0) + +(bd >= 0) + +(da >= 0);
        if (!cuts) { index.push(a, b, d); continue; }
        if (cuts === 3) { next.push(a, ab, da, ab, b, bd, da, bd, d, ab, bd, da); continue; }
        // turned until the first side is cut and, of two, the second one too
        while (ab < 0 || (cuts === 2 && bd < 0)) [a, b, d, ab, bd, da] = [b, d, a, bd, da, ab];
        if (cuts === 1) next.push(a, ab, d, ab, b, d);
        else next.push(a, ab, d, ab, b, bd, ab, bd, d);
      }
      open = next;
    }

    const out = new THREE.BufferGeometry();
    for (const [name, from] of Object.entries(tile.attributes)) {
      const size = from.itemSize, whole = !(from.array instanceof Float32Array);
      const to = new (from.array.constructor as new (long: number) => THREE.TypedArray)(count * size);
      to.set(from.array);
      for (let i = position.count, e = 0; i < count; i++, e += 2) for (let k = 0; k < size; k++) {
        const middle = (to[ends[e] * size + k] + to[ends[e + 1] * size + k]) / 2;
        to[i * size + k] = whole ? Math.round(middle) : middle;
      }
      out.setAttribute(name, new THREE.BufferAttribute(to, size, from.normalized));
    }
    out.setIndex(index);
    const to = out.getAttribute('position'), normal = out.getAttribute('normal'), shade = out.getAttribute('aAo');
    const up = new THREE.Vector3(), was = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const w = weightOf(i);
      if (!w) continue;
      const u = to.getX(i), y = to.getY(i), v = to.getZ(i), x = u * c + v * n, z = -u * n + v * c;
      const detail = y - this.ground(x, z), left = DETAIL * Math.tanh(detail / DETAIL), level = this.read(this.heights, x, z);
      to.setY(i, y + (level + left - y) * w);
      // what has been pressed flat takes the light as the level ground does
      const flat = w * Math.min(1, Math.abs(detail - left) / 0.02);
      if (!flat) continue;
      const gx = (this.read(this.heights, x + CELL, z) - this.read(this.heights, x - CELL, z)) / (2 * CELL), gz = (this.read(this.heights, x, z + CELL) - this.read(this.heights, x, z - CELL)) / (2 * CELL);
      up.set(-(gx * c - gz * n), 1, -(gx * n + gz * c)).normalize();
      was.set(normal.getX(i), normal.getY(i), normal.getZ(i)).lerp(up, flat).normalize();
      normal.setXYZ(i, was.x, was.y, was.z);
      shade?.setX(i, shade.getX(i) + (1 - shade.getX(i)) * flat * 0.7);
    }
    out.computeBoundingSphere();
    out.name = tile.name;
    return out;
  }
}
