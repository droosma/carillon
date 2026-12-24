// Where people and machines can go: a floor as a grid of heights, what stands in the way on it, and the shortest way round that.
// And somebody who walks there, does something, and goes on to the next thing. Used on the planets and in the base.
import * as THREE from 'three';
import type { Piece } from './figures.ts';
import { hasMoves, move } from './moves.ts';
import { ROUND } from './skin.ts';

/** Metres in the height of a person. The movements are in metres. */
const METRES = 1.8;
/** A way to go: x and z for every step, all steps equally long. */
export interface Way {
  at: Float32Array;
  step: number;
  long: number;
}

export class Floor {
  /** How many squares a side, how wide one is, and how far the grid reaches from the middle. */ readonly n: number;
  readonly cell: number;
  readonly half: number;
  /** Height of the ground. */ readonly high: Float32Array;
  /** 1: something stands here. */ readonly shut: Uint8Array;
  /** 1: a crack that one can only step over; nobody walks along it. 2: outside the hexagons. */ readonly gap: Uint8Array;
  /** How far it is to the nearest thing that stands in the way. */ private readonly free: Float32Array;
  /** In double precision, like the sums it is compared with. Rounded up a little, a square looks cheaper again and again, and the search never ends. */
  private readonly cost: Float64Array;
  private readonly back: Int32Array;
  private readonly seen: Uint32Array;
  private turn = 0;
  private readonly heap: number[] = [];

  constructor(half: number, cell: number, low = 0) {
    this.half = half;
    this.cell = cell;
    const n = (this.n = Math.round((half * 2) / cell) + 1),
      all = n * n;
    this.high = new Float32Array(all).fill(low);
    this.shut = new Uint8Array(all);
    this.gap = new Uint8Array(all);
    this.free = new Float32Array(all);
    this.cost = new Float64Array(all);
    this.back = new Int32Array(all);
    this.seen = new Uint32Array(all);
  }
  private col(v: number): number {
    return Math.max(0, Math.min(this.n - 1, Math.round((v + this.half) / this.cell)));
  }
  index(x: number, z: number): number {
    return this.col(z) * this.n + this.col(x);
  }
  x(i: number): number {
    return (i % this.n) * this.cell - this.half;
  }
  z(i: number): number {
    return Math.floor(i / this.n) * this.cell - this.half;
  }
  /** Height at any point, between the squares too. */
  y(x: number, z: number): number {
    const u = Math.max(0, Math.min(this.n - 1.001, (x + this.half) / this.cell)),
      v = Math.max(0, Math.min(this.n - 1.001, (z + this.half) / this.cell)),
      i = Math.floor(u),
      k = Math.floor(v),
      a = u - i,
      b = v - k,
      h = this.high,
      q = k * this.n + i;
    return (h[q] * (1 - a) + h[q + 1] * a) * (1 - b) + (h[q + this.n] * (1 - a) + h[q + this.n + 1] * a) * b;
  }
  /** Something stands here, this wide. */
  block(x: number, z: number, r: number): void {
    const { n, cell, half } = this,
      x0 = this.col(x - r),
      x1 = this.col(x + r),
      z0 = this.col(z - r),
      z1 = this.col(z + r);
    for (let k = z0; k <= z1; k++)
      for (let i = x0; i <= x1; i++) if (Math.hypot(i * cell - half - x, k * cell - half - z) <= r + cell * 0.5) this.shut[k * n + i] = 1;
  }
  /** Narrow cracks are stepped over: fill them up to the height of what lies on both sides. */
  close(): void {
    const { n, high, cell } = this,
      up = new Float32Array(high.length),
      pass = (src: Float32Array, out: Float32Array, pick: (...v: number[]) => number) => {
        for (let k = 0; k < n; k++)
          for (let i = 0; i < n; i++) {
            let v = src[k * n + i];
            for (let b = Math.max(0, k - 1); b <= Math.min(n - 1, k + 1); b++)
              for (let a = Math.max(0, i - 1); a <= Math.min(n - 1, i + 1); a++) v = pick(v, src[b * n + a]);
            out[k * n + i] = v;
          }
      };
    const was = high.slice();
    pass(high, up, Math.max);
    pass(up, high, Math.min);
    for (let q = 0; q < was.length; q++) if (high[q] - was[q] > cell * 0.62) this.gap[q] = 1;
  }
  /** Call this once everything stands where it stands: works out how much room there is everywhere. */
  settle(): void {
    const { n, cell, free, shut } = this,
      far = n * cell,
      low = (q: number, v: number) => {
        if (v < free[q]) free[q] = v;
      };
    for (let q = 0; q < free.length; q++) free[q] = shut[q] ? 0 : far;
    for (let k = 0; k < n; k++)
      for (let i = 0; i < n; i++) {
        const q = k * n + i;
        if (i) low(q, free[q - 1] + cell);
        if (k) {
          low(q, free[q - n] + cell);
          if (i) low(q, free[q - n - 1] + cell * 1.41);
          if (i < n - 1) low(q, free[q - n + 1] + cell * 1.41);
        }
      }
    for (let k = n - 1; k >= 0; k--)
      for (let i = n - 1; i >= 0; i--) {
        const q = k * n + i;
        if (i < n - 1) low(q, free[q + 1] + cell);
        if (k < n - 1) {
          low(q, free[q + n] + cell);
          if (i < n - 1) low(q, free[q + n + 1] + cell * 1.41);
          if (i) low(q, free[q + n - 1] + cell * 1.41);
        }
      }
  }
  room(x: number, z: number): number {
    return this.free[this.index(x, z)];
  }
  cracked(x: number, z: number): boolean {
    return this.gap[this.index(x, z)] === 1;
  }
  /** The nearest square with enough room, or -1. */
  private nearest(x: number, z: number, wide: number, within: number): number {
    const q = this.index(x, z);
    if (this.free[q] >= wide) return q;
    const reach = Math.ceil(within / this.cell),
      i0 = q % this.n,
      k0 = Math.floor(q / this.n);
    let best = -1,
      least = within;
    for (let k = Math.max(0, k0 - reach); k <= Math.min(this.n - 1, k0 + reach); k++)
      for (let i = Math.max(0, i0 - reach); i <= Math.min(this.n - 1, i0 + reach); i++) {
        const c = k * this.n + i;
        if (this.free[c] < wide) continue;
        const d = Math.hypot(this.x(c) - x, this.z(c) - z);
        if (d < least) {
          least = d;
          best = c;
        }
      }
    return best;
  }
  private push(q: number, v: number): void {
    const h = this.heap;
    let i = h.length / 2;
    h.push(q, v);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (h[up * 2 + 1] <= v) break;
      h[i * 2] = h[up * 2];
      h[i * 2 + 1] = h[up * 2 + 1];
      i = up;
    }
    h[i * 2] = q;
    h[i * 2 + 1] = v;
  }
  private pop(): number {
    const h = this.heap,
      top = h[0],
      v = h.pop()!,
      q = h.pop()!,
      n = h.length / 2;
    if (!n) return top;
    let i = 0;
    for (;;) {
      let c = i * 2 + 1;
      if (c >= n) break;
      if (c + 1 < n && h[c * 2 + 3] < h[c * 2 + 1]) c++;
      if (h[c * 2 + 1] >= v) break;
      h[i * 2] = h[c * 2];
      h[i * 2 + 1] = h[c * 2 + 1];
      i = c;
    }
    h[i * 2] = q;
    h[i * 2 + 1] = v;
    return top;
  }
  /** From here to there for something this wide, up slopes no steeper than `steep`. Null when there is no way. */
  way(x0: number, z0: number, x1: number, z1: number, wide: number, steep = 0.7, within = 0.5): Way | null {
    const { n, cell, free, high, cost, back, seen, gap } = this,
      a = this.nearest(x0, z0, wide, within),
      b = this.nearest(x1, z1, wide, within);
    if (a < 0 || b < 0) return null;
    const t = ++this.turn,
      bx = b % n,
      bz = Math.floor(b / n),
      left = (q: number) => Math.hypot((q % n) - bx, Math.floor(q / n) - bz) * cell;
    this.heap.length = 0;
    cost[a] = 0;
    seen[a] = t;
    back[a] = -1;
    this.push(a, left(a));
    let found = false;
    while (this.heap.length) {
      const q = this.pop();
      if (q === b) {
        found = true;
        break;
      }
      const i = q % n,
        k = Math.floor(q / n),
        base = cost[q];
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue;
          const x = i + dx,
            z = k + dz;
          if (x < 0 || z < 0 || x >= n || z >= n) continue;
          const c = z * n + x;
          if (free[c] < wide) continue;
          const d = (dx && dz ? 1.4142 : 1) * cell,
            climb = Math.abs(high[c] - high[q]) / d;
          if (climb > steep) continue;
          const v = base + d * (1 + climb * 1.6 + Math.max(0, 1 - free[c] / (wide * 2.5)) * 0.8 + (gap[c] === 1 ? 5 : 0));
          if (seen[c] === t && cost[c] <= v) continue;
          seen[c] = t;
          cost[c] = v;
          back[c] = q;
          this.push(c, v + left(c));
        }
    }
    if (!found) return null;
    const cells: number[] = [];
    for (let q = b; q >= 0; q = back[q]) cells.push(q);
    cells.reverse();
    // straighten it, then round the corners
    let line: [number, number][] = [[x0, z0]];
    for (let i = 0; i < cells.length - 1;) {
      let j = cells.length - 1;
      while (j > i + 1 && !this.straight(cells[i], cells[j], wide, steep)) j = j - i > 14 ? i + Math.ceil((j - i) * 0.7) : j - 1;
      line.push([this.x(cells[j]), this.z(cells[j])]);
      i = j;
    }
    if (line.length < 2) line.push([x1, z1]);
    else line[line.length - 1] = [x1, z1];
    for (let pass = 0; pass < 2; pass++) {
      const out: typeof line = [line[0]];
      for (let i = 0; i < line.length - 1; i++) {
        const [p, q] = [line[i], line[i + 1]],
          f = 0.25;
        if (i) out.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]);
        if (i < line.length - 2) out.push([q[0] + (p[0] - q[0]) * f, q[1] + (p[1] - q[1]) * f]);
      }
      out.push(line[line.length - 1]);
      line = out;
    }
    return evenly(line, cell * 0.8);
  }
  private straight(a: number, b: number, wide: number, steep: number): boolean {
    const x0 = this.x(a),
      z0 = this.z(a),
      dx = this.x(b) - x0,
      dz = this.z(b) - z0,
      d = Math.hypot(dx, dz),
      steps = Math.ceil(d / (this.cell * 0.5));
    let was = this.high[a];
    let over = 0;
    for (let i = 1; i <= steps; i++) {
      const q = this.index(x0 + (dx * i) / steps, z0 + (dz * i) / steps);
      if (this.gap[q] === 1 && ++over > 7) return false;
      if (this.free[q] < wide || Math.abs(this.high[q] - was) > (steep * d) / steps + this.cell * 0.12) return false;
      was = this.high[q];
    }
    return true;
  }
}
/** The same line in steps of equal length. */
function evenly(line: [number, number][], want: number): Way {
  let long = 0;
  for (let i = 1; i < line.length; i++) long += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
  const n = Math.max(1, Math.round(long / want)),
    step = long / n,
    at = new Float32Array((n + 1) * 2);
  let i = 1,
    done = 0;
  for (let k = 0; k <= n; k++) {
    const s = k * step;
    let d = Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    while (i < line.length - 1 && done + d < s) {
      done += d;
      i++;
      d = Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    }
    const f = d > 1e-6 ? Math.min(1, (s - done) / d) : 0;
    at[k * 2] = line[i - 1][0] + (line[i][0] - line[i - 1][0]) * f;
    at[k * 2 + 1] = line[i - 1][1] + (line[i][1] - line[i - 1][1]) * f;
  }
  return { at, step, long };
}
/** Where one is after going so far: x and z, and which way one looks. */
export function along(w: Way, far: number, out: { x: number; z: number; face: number }): void {
  const s = Math.max(0, Math.min(w.long, far)) / (w.step || 1),
    i = Math.min(w.at.length / 2 - 2, Math.floor(s)),
    f = s - i,
    a = w.at,
    x0 = a[i * 2],
    z0 = a[i * 2 + 1],
    x1 = a[i * 2 + 2],
    z1 = a[i * 2 + 3];
  out.x = x0 + (x1 - x0) * f;
  out.z = z0 + (z1 - z0) * f;
  out.face = Math.atan2(x1 - x0, z1 - z0);
}
/** The short way round from one direction to another. */
export const swing = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

const UP = new THREE.Vector3(0, 1, 0),
  up = new THREE.Vector3(),
  yaw = new THREE.Quaternion();
/** Stand something on the round land, upright there, looking `face`. */
export function stand(o: THREE.Object3D, x: number, y: number, z: number, face: number): void {
  o.position.set(x, y, z);
  up.set(x, y + ROUND, z).normalize();
  o.quaternion.setFromUnitVectors(UP, up).multiply(yaw.setFromAxisAngle(UP, face));
}

// ---- somebody with something to do ---------------------------------------------------------------------------------------------------
export interface Job {
  x: number;
  z: number;
  /** Which way to look meanwhile. */ face: number;
  /** A movement: `fix`, `use`, `sit`, `talk`... */ act: string;
  seconds: number;
  tool?: string;
  /** Higher than the floor: a seat. */ up?: number;
  /** Bring something heavy along on the way there. */ load?: boolean;
  /** Say something. */ talk?: boolean;
  /** Look at this. */ look?: THREE.Vector3 | null;
  /** Things to do once in a while meanwhile. */ now?: string[];
  /** Eyes closed. */ shut?: boolean;
  /** `chat`: who with, and whose turn it is first. */ with?: THREE.Object3D;
  turn?: 0 | 1;
}
/** Walks to where something has to be done, does it, and asks what is next. */
export class Walker {
  readonly piece: Piece;
  /** Holds the piece, and is tilted with the land. */ readonly root = new THREE.Group();
  job: Job | null = null;
  /** On the way. */ going = false;
  readonly floor: Floor;
  private readonly origin: THREE.Vector3;
  private readonly next: (w: Walker) => Job | null;
  private readonly round: boolean;
  private way: Way | null = null;
  private far = 0;
  private speed = 0;
  private left = 0;
  private face = 0;
  private again = 0;
  private seat = 0;
  private readonly crate: THREE.Object3D | null;
  private readonly at = { x: 0, z: 0, face: 0 };
  private saved = 0;
  private getUp = 0;
  /** How fast this one walks, in metres a second. */ pace = 1.15;
  /** How much room this one needs on either side, in metres. */ narrow = 0.3;
  private sent: Job | null = null;
  private readonly eyes = new THREE.Vector3();
  /** `round`: on a planet. `crate`: what this one carries, 1 metre wide at the most, in metres. */
  constructor(
    piece: Piece,
    floor: Floor,
    origin: THREE.Vector3,
    next: (w: Walker) => Job | null,
    o: { round?: boolean; crate?: THREE.Object3D | null; at?: [number, number, number] } = {},
  ) {
    this.piece = piece;
    this.floor = floor;
    this.origin = origin;
    this.next = next;
    this.round = !!o.round;
    this.crate = o.crate ?? null;
    this.root.add(piece.root);
    piece.put(new THREE.Vector3(), 0);
    if (this.crate) {
      this.crate.visible = false;
      piece.actor.root.add(this.crate);
    }
    if (o.at) {
      [this.at.x, this.at.z, this.face] = o.at;
    }
    this.place();
  }
  get x(): number {
    return this.at.x;
  }
  get z(): number {
    return this.at.z;
  }
  /** Start in the middle of a job, as if it had been going on for a while. */
  begin(j: Job, part: number): void {
    this.at.x = j.x;
    this.at.z = j.z;
    this.face = j.face;
    this.seat = j.up ?? 0;
    this.job = j;
    this.start(j, true);
    this.left = j.seconds * (1 - part);
    this.place();
  }
  /** Drop everything and do this. */
  give(j: Job): void {
    this.sent = j;
    if (this.going) this.go();
    else this.left = 0;
  }
  /** Figures without a skeleton rock along instead of walking. */
  private step(): number {
    const p = this.piece;
    return p.actor || !this.going ? 0 : Math.abs(Math.sin((this.far / p.size) * 7)) * p.size * 0.03;
  }
  private place(): void {
    const o = this.origin,
      x = this.at.x + o.x,
      y = this.floor.y(this.at.x, this.at.z) + this.seat + o.y + this.step(),
      z = this.at.z + o.z;
    if (this.round) stand(this.root, x, y, z, this.face);
    else {
      this.root.position.set(x, y, z);
      this.root.rotation.y = this.face;
    }
  }
  private start(j: Job, atOnce = false): void {
    const p = this.piece,
      a = p.actor;
    this.left = j.seconds;
    this.again = 0.8 + rnd() * 2.5;
    if (this.crate) this.crate.visible = false;
    p.look(j.look ?? null);
    if (!a) return;
    a.eyes = j.shut || j.act === 'lie' ? 1 : null;
    if (j.act === 'lie') {
      a.play('die', { fade: 0.01, from: 2.35 });
      return;
    }
    if (j.act === 'chat') {
      p.act('idle', 0.35);
      return;
    }
    if (j.act === 'sit' || j.act === 'sit_talk') {
      a.hold(j.tool ?? '');
      p.rest = j.act;
      if (atOnce) a.play(j.act, { fade: 0.01 });
      else a.play('sit_down', { fade: 0.25, then: () => a.play(j.act, { fade: 0.2 }) });
      a.talking = !!j.talk;
      return;
    }
    const how = move(j.act).how;
    p.act(how === 'once' ? 'idle' : j.act, 0.35);
    if (j.tool !== undefined) a.hold(j.tool);
    if (how === 'once') this.again = 0.15;
    p.talk(!!j.talk);
  }
  private stop(): void {
    const p = this.piece,
      a = p.actor;
    if (!a) return;
    a.eyes = null;
    p.talk(false);
    a.talking = false;
    a.hold('');
    if (this.job?.act.startsWith('sit')) {
      a.play('stand_up', { fade: 0.2 });
      this.getUp = 1;
    }
    p.rest = 'idle';
  }
  tick(dt: number, time: number, slow = false): void {
    const p = this.piece,
      a = p.actor,
      at = this.at,
      unit = p.size / METRES;
    if (this.getUp > 0) {
      this.getUp -= dt;
      if (this.getUp <= 0) this.go();
    } else if (this.going && this.way) {
      const w = this.way,
        rest = w.long - this.far,
        top = this.pace * unit * (this.job?.load ? 0.62 : 1),
        want = Math.min(top, Math.sqrt(Math.max(0, rest)) * Math.sqrt(top) * 2 + top * 0.12);
      this.speed += (want - this.speed) * (1 - Math.exp(-dt * 6));
      this.far += this.speed * dt;
      along(w, this.far, at);
      this.face += swing(this.face, at.face) * (1 - Math.exp(-dt * 8));
      const seat = this.job?.up && rest < 0.02 ? this.job.up : 0;
      this.seat += (seat - this.seat) * (1 - Math.exp(-dt * 9));
      if (a) {
        const gait = this.job?.load ? 'carry' : 'walk';
        if (a.doing !== gait) a.play(gait, { fade: 0.25 });
        a.pace(Math.max(0.3, this.speed / unit / Math.max(0.2, move(gait).speed)));
      }
      if (this.far >= w.long - 0.002) {
        this.going = false;
        this.way = null;
        this.speed = 0;
        if (this.job) this.start(this.job);
      }
    } else if (this.job) {
      const j = this.job;
      this.face += swing(this.face, j.face) * (1 - Math.exp(-dt * 5));
      this.seat += ((j.up ?? 0) - this.seat) * (1 - Math.exp(-dt * 7));
      this.left -= dt;
      this.again -= dt;
      if (j.act === 'chat') {
        p.talk(Math.floor(time / 3.1) % 2 === j.turn);
        if (j.with) p.look(this.eyes.copy(j.with.position).setY(j.with.position.y + p.size * 0.9));
      } // they take turns, and look at each other
      if (a && this.again <= 0 && j.act !== 'chat' && j.act !== 'lie') {
        const once = move(j.act).how === 'once',
          list = once ? [j.act] : j.now;
        if (list?.length) {
          const n = list[Math.floor(rnd() * list.length)],
            m = move(n);
          if (once)
            a.play(n, {
              fade: 0.25,
              then: () => {
                if (!this.going) a.play('idle', { fade: 0.3 });
              },
            });
          else a.over(n, { fade: 0.25 });
          this.again = m.seconds + 0.4 + rnd() * 3;
        } else this.again = 9;
      }
      if (this.left <= 0) {
        this.stop();
        if (this.getUp <= 0) this.go();
      }
    } else {
      this.left -= dt;
      if (this.left <= 0) this.go();
    }
    this.place();
    this.saved += dt;
    if (slow && this.saved < 0.06) return;
    p.tick(this.saved);
    this.saved = 0;
  }
  private go(): void {
    const j = this.sent ?? this.next(this),
      p = this.piece,
      unit = p.size / METRES;
    if (!j) {
      this.job = null;
      this.left = 2 + rnd() * 3;
      return;
    }
    this.sent = null;
    this.job = j;
    p.look(null);
    const d = Math.hypot(j.x - this.at.x, j.z - this.at.z);
    if (d < unit * 0.25) {
      this.start(j);
      return;
    }
    this.way = this.floor.way(this.at.x, this.at.z, j.x, j.z, unit * this.narrow);
    if (!this.way) {
      this.job = null;
      this.left = 3 + rnd() * 4;
      return;
    }
    this.far = 0;
    this.speed = 0;
    this.going = true;
    if (this.crate && j.load) this.crate.visible = true;
    if (p.actor && !hasMoves()) this.going = false;
  }
}
const rnd = Math.random;
