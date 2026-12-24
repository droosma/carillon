// Small animals in the middle distance. They live in little groups round a place of their own, go about looking for something to eat,
// stop and look up, and make off when somebody comes too close or when the gate opens.
import type { Circle } from './landing.ts';
import * as THREE from 'three';
import type { BiomeId } from '../core/ids.ts';
import { type Floor, stand, swing } from './life-ground.ts';
import { dice, ease, outdoors, TAU } from './life.ts';
import { geometry, has } from './models.ts';
import { surfaceMaterial } from './surface.ts';

/** How it gets about: in hops, in short quick runs, or step by step on high legs. */
type Gait = 'hopper' | 'scuttler' | 'stilt';
interface Kind {
  gait: Gait;
  many: number;
  /** Its height is about half of this. */ size: number;
  hide: string;
  marks: string;
}
/** Who lives where. Nothing lives where there is no air. */
const LIVES: Partial<Record<BiomeId, Kind>> = {
  meadow: { gait: 'hopper', many: 7, size: 0.1, hide: '#8a5f86', marks: '#f0b45a' },
  lantern: { gait: 'scuttler', many: 8, size: 0.1, hide: '#3a4a5c', marks: '#e0a04a' },
  glass: { gait: 'scuttler', many: 7, size: 0.09, hide: '#b07a5e', marks: '#efe2c6' },
  rime: { gait: 'stilt', many: 5, size: 0.13, hide: '#c9d6de', marks: '#4a6f92' },
  drowned: { gait: 'hopper', many: 6, size: 0.085, hide: '#8f7d5c', marks: '#3f7a74' },
  storm: { gait: 'stilt', many: 5, size: 0.13, hide: '#6a5348', marks: '#e0914a' },
  works: { gait: 'scuttler', many: 7, size: 0.095, hide: '#46504d', marks: '#5fc7bb' },
  reef: { gait: 'stilt', many: 6, size: 0.12, hide: '#8fb0a8', marks: '#e08a6a' },
  hulk: { gait: 'hopper', many: 7, size: 0.09, hide: '#66724c', marks: '#e6cf5e' },
};
/** Units a second, how far it goes in one go, and how long it stays where it is: from, and up to so much more. */
const HABIT: Record<Gait, { speed: number; leg: number; rest: [number, number] }> = {
  hopper: { speed: 0.24, leg: 0.085, rest: [0.6, 3.4] },
  scuttler: { speed: 0.26, leg: 0.26, rest: [1.2, 5] },
  stilt: { speed: 0.055, leg: 0.3, rest: [2.5, 7] },
};
interface One {
  x: number;
  z: number;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** How far it is on its way, 0 to 1, and how long the way takes. */ at: number;
  long: number;
  wait: number;
  face: number;
  want: number;
  /** How many more hops before it stops. */ more: number;
  scared: number;
  home: number;
  own: number;
}

const o = new THREE.Object3D(),
  coats = new Map<string, THREE.Material>();
export class Herd {
  readonly group = new THREE.Group();
  private mesh: THREE.InstancedMesh | null = null;
  private list: One[] = [];
  private homes: [number, number][] = [];
  private kind: Kind | null = null;
  private floor: Floor | null = null;
  private r: () => number = Math.random;

  set(biome: BiomeId | null, floor: Floor, seed: number, stage: Circle[]): void {
    this.clear();
    const k = biome && LIVES[biome];
    if (!k || !has(`wild_${k.gait}`)) return;
    this.kind = k;
    this.floor = floor;
    const r = (this.r = dice(seed + 77));
    // one group within sight of the gate, and one farther off
    for (const [near, far] of ease.lean
      ? [[0.5, 1.4]]
      : [
          [0.5, 1.3],
          [1.5, 3.1],
        ])
      for (let i = 0; i < 40; i++) {
        const a = r() * TAU,
          d = near + r() * (far - near),
          x = Math.sin(a) * d,
          z = Math.cos(a) * d;
        if (floor.room(x, z) < 0.1 || stage.some(([p, q, w]) => Math.hypot(p - x, q - z) < w + 0.12)) continue;
        this.homes.push([x, z]);
        break;
      }
    this.homes.forEach(([hx, hz], home) => {
      for (let i = 0; i < k.many - home * 2; i++)
        for (let n = 0; n < 12; n++) {
          const a = r() * TAU,
            d = Math.sqrt(r()) * 0.3,
            x = hx + Math.cos(a) * d,
            z = hz + Math.sin(a) * d;
          if (floor.room(x, z) < 0.03) continue;
          const face = r() * TAU;
          this.list.push({ x, z, x0: x, z0: z, x1: x, z1: z, at: 1, long: 1, wait: r() * 4, face, want: face, more: 0, scared: 0, home, own: r() });
          break;
        }
    });
    if (!this.list.length) return;
    const key = k.hide + k.marks;
    let mat = coats.get(key);
    if (!mat) coats.set(key, (mat = outdoors(surfaceMaterial({ wind: 0, slots: { 3: k.hide, 4: k.marks } }))));
    const m = (this.mesh = new THREE.InstancedMesh(geometry(`wild_${k.gait}`), mat, this.list.length));
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(m);
    this.tick(0, 0, []);
  }
  clear(): void {
    this.mesh?.dispose();
    this.group.clear();
    this.mesh = null;
    this.list = [];
    this.homes = [];
  }
  /** Something loud: everybody makes off. */
  startle(): void {
    for (const a of this.list) {
      a.scared = 1.6 + a.own * 2;
      a.wait = a.own * 0.35;
      a.more = 3;
    }
  }
  /** Choose where to go next: about the place where it lives, or away from whoever is too close. */
  private choose(a: One, foes: readonly { x: number; z: number }[]): void {
    const h = HABIT[this.kind!.gait],
      f = this.floor!,
      r = this.r,
      [hx, hz] = this.homes[a.home],
      far = Math.hypot(a.x - hx, a.z - hz);
    let away = r() * TAU;
    if (a.scared > 0 && foes.length) {
      let near = 9;
      for (const p of foes) {
        const d = Math.hypot(p.x - a.x, p.z - a.z);
        if (d < near) {
          near = d;
          away = Math.atan2(a.x - p.x, a.z - p.z) + (r() - 0.5);
        }
      }
    } else if (far > 0.32) away = Math.atan2(hx - a.x, hz - a.z) + (r() - 0.5) * 0.9;
    for (let i = 0; i < 7; i++) {
      const turn = away + (i ? (r() - 0.5) * (1 + i * 0.7) : 0),
        leg = h.leg * (0.6 + 0.7 * r()),
        x = a.x + Math.sin(turn) * leg,
        z = a.z + Math.cos(turn) * leg;
      if (f.room(x, z) < 0.028 || f.room((x + a.x) / 2, (z + a.z) / 2) < 0.02 || Math.abs(f.y(x, z) - f.y(a.x, a.z)) > leg * 0.7) continue;
      a.x0 = a.x;
      a.z0 = a.z;
      a.x1 = x;
      a.z1 = z;
      a.want = turn;
      a.at = 0;
      a.long = leg / (h.speed * (a.scared > 0 ? 1.9 : 1));
      return;
    }
    a.wait = 0.5;
  }
  tick(dt: number, time: number, foes: readonly { x: number; z: number }[]): void {
    const m = this.mesh,
      k = this.kind,
      f = this.floor;
    if (!m || !k || !f) return;
    const h = HABIT[k.gait];
    this.list.forEach((a, i) => {
      a.scared = Math.max(0, a.scared - dt);
      if (a.scared <= 0)
        for (const p of foes)
          if (Math.abs(p.x - a.x) < 0.17 && Math.abs(p.z - a.z) < 0.17) {
            a.scared = 1 + a.own;
            a.wait = 0;
            a.more = 2;
            break;
          }
      if (a.at < 1) {
        a.at = Math.min(1, a.at + dt / a.long);
        const e = k.gait === 'stilt' ? a.at : a.at * a.at * (3 - 2 * a.at);
        a.x = a.x0 + (a.x1 - a.x0) * e;
        a.z = a.z0 + (a.z1 - a.z0) * e;
        if (a.at >= 1) {
          if (a.more > 0) {
            a.more--;
            a.wait = 0.05 + a.own * 0.1;
          } else {
            a.more = k.gait === 'hopper' ? Math.floor(this.r() * 5) : 0;
            a.wait = (h.rest[0] + this.r() * h.rest[1]) * (a.scared > 0 ? 0.1 : 1);
          }
        }
      } else if ((a.wait -= dt) <= 0) this.choose(a, foes);
      a.face += swing(a.face, a.want) * (1 - Math.exp(-dt * 9));
      const go = a.at < 1,
        t = time * (0.9 + a.own * 0.2) + a.own * 50;
      let up = 0,
        tip = 0,
        roll = 0,
        tall = 1;
      if (k.gait === 'hopper') {
        if (go) {
          const s = Math.sin(Math.PI * a.at);
          up = s * 0.034;
          tip = (a.at - 0.5) * 0.7 * s;
          tall = 1 + 0.12 * s;
        } else {
          const look = Math.sin(t * 0.7) > 0.45 ? 1 : 0;
          tip = look ? -0.35 : 0.16 + 0.1 * Math.max(0, Math.sin(t * 5));
          tall = 1 + 0.02 * Math.sin(t * 3);
        }
      } else if (k.gait === 'scuttler') {
        if (go) {
          up = 0.0016 * Math.abs(Math.sin(t * 34));
          roll = 0.06 * Math.sin(t * 34);
        } else tip = -0.05 - 0.05 * Math.sin(t * 1.3);
      } else {
        const w = go ? 1 : 0;
        roll = 0.07 * w * Math.sin(t * 3.1);
        up = 0.003 * w * Math.abs(Math.sin(t * 3.1));
        tip = go ? 0.03 * Math.sin(t * 6.2) : 0.05 + 0.07 * Math.sin(t * 0.8);
      }
      stand(o, a.x, f.y(a.x, a.z) + up - 0.001, a.z, a.face);
      o.rotateX(tip);
      o.rotateZ(roll);
      const s = k.size * (0.8 + 0.4 * a.own);
      o.scale.set(s, s * tall, s);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  }
}
