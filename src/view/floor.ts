// Where people stand: the landscape round a gate, or the gate chamber at home. This is all that Company needs to know about a place.
import * as THREE from 'three';
import type { Cutaway } from './cutaway.ts';
import { IN_ROOM, ON_WORLD } from './figures.ts';
import type { Landing, Site } from './landing.ts';
import { groundAt } from './models.ts';

/** A place as seen from the gate: so far to the side, and so far out in front. */
export type Spot = readonly [side: number, out: number];

export interface Floor {
  readonly scene: THREE.Scene;
  /** Is there anything to stand on yet? */
  readonly ready: boolean;
  /** How tall somebody is here. Every other distance follows from this. */
  readonly size: number;
  /** Which way the gate looks. */
  readonly facing: number;
  /** Where our people stand, and where the others do, in the order in which the places are taken. */
  readonly ours: readonly Spot[];
  readonly theirs: readonly Spot[];
  /** How bright flashes are here. In a small dark room they have to be a lot weaker than under the sky. */
  readonly gain: number;
  /** Do the others come out of the gate, or from somewhere to the side? */
  readonly invaded: boolean;
  /** A point in front of the gate, on the ground. */
  spot(side: number, out: number): THREE.Vector3;
  /** The height of the ground, for people who walk. */
  height(x: number, z: number): number;
  /** The top of whatever is highest at a point: ground, a stone, a plant, a desk. */
  tops(): (x: number, z: number) => number;
  /** Take away what stands inside these circles, or only what rises above a certain height. */
  clear(circles: { at: THREE.Vector3; r: number; above?: number }[]): void;
  /** Somebody comes through: the water moves. */
  stir(strength?: number): void;
  door(open: boolean): void;
}

/** The heights in a square round a point, one for every cell: whatever is highest there. */
class Relief {
  private readonly x: number;
  private readonly z: number;
  private readonly span: number;
  private readonly cell: number;
  private readonly n: number;
  private readonly heights: Float32Array;
  private readonly corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;

  constructor(x: number, z: number, span: number, cell: number) {
    this.x = x; this.z = z; this.span = span; this.cell = cell;
    this.n = Math.round((span * 2) / cell) + 1;
    this.heights = new Float32Array(this.n * this.n).fill(NOTHING);
  }

  top(x: number, z: number): number {
    const i = Math.round((x - this.x + this.span) / this.cell), k = Math.round((z - this.z + this.span) / this.cell);
    return i < 0 || k < 0 || i >= this.n || k >= this.n ? NOTHING : this.heights[k * this.n + i];
  }

  /** Lays a model over the map, triangle by triangle. */
  add(g: THREE.BufferGeometry, at: THREE.Matrix4): void {
    const position = g.getAttribute('position'), index = g.index;
    if (!index) return;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const ball = g.boundingSphere!.clone().applyMatrix4(at);
    if (Math.hypot(ball.center.x - this.x, ball.center.z - this.z) > this.span * 1.2 + ball.radius) return;
    const [a, b, c] = this.corners;
    for (let t = 0; t < index.count; t += 3) {
      a.fromBufferAttribute(position, index.getX(t)).applyMatrix4(at);
      b.fromBufferAttribute(position, index.getX(t + 1)).applyMatrix4(at);
      c.fromBufferAttribute(position, index.getX(t + 2)).applyMatrix4(at);
      this.triangle(a, b, c);
    }
  }

  private triangle(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): void {
    const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
    if (Math.abs(area) < 1e-9) return;
    const { cell, n, span } = this, left = this.x - span, back = this.z - span;
    const first = (v: number): number => Math.max(0, Math.ceil(v / cell)), last = (v: number): number => Math.min(n - 1, Math.floor(v / cell));
    const i0 = first(Math.min(a.x, b.x, c.x) - left), i1 = last(Math.max(a.x, b.x, c.x) - left);
    const k0 = first(Math.min(a.z, b.z, c.z) - back), k1 = last(Math.max(a.z, b.z, c.z) - back);
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const x = i * cell + left, z = k * cell + back;
      const u = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / area, v = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / area;
      if (u < -0.01 || v < -0.01 || u + v > 1.01) continue;
      const y = a.y + (b.y - a.y) * u + (c.y - a.y) * v, at = k * n + i;
      if (y > this.heights[at]) this.heights[at] = y;
    }
  }
}
const NOTHING = -9;

/** The ground of a planet, round its gate. */
export class LandFloor implements Floor {
  readonly size = ON_WORLD;
  readonly gain = 1;
  readonly invaded = false;
  readonly ours: readonly Spot[] = [[-0.085, 0.215], [-0.175, 0.165], [-0.165, 0.295], [-0.26, 0.235], [-0.245, 0.35]];
  readonly theirs: readonly Spot[] = [[0.12, 0.235], [0.205, 0.175], [0.2, 0.31], [0.29, 0.235], [0.285, 0.355]];
  private readonly land: Landing;
  private relief: { site: Site; key: string; map: Relief } | null = null;

  constructor(land: Landing) { this.land = land; }
  get scene(): THREE.Scene { return this.land.scene; }
  get ready(): boolean { return !!this.land.site; }
  get facing(): number { return this.land.site?.art.gate.ry ?? 0; }
  private get site(): Site { return this.land.site!; }

  spot(side: number, out: number): THREE.Vector3 {
    const { at, art: { gate, tile }, arena } = this.site, c = Math.cos(gate.ry), n = Math.sin(gate.ry), x = gate.x + side * c + out * n, z = gate.z - side * n + out * c;
    const tc = Math.cos(tile.ry), tn = Math.sin(tile.ry), ground = arena ? arena.level.at(x, z) : groundAt(tile.model, x * tc - z * tn, x * tn + z * tc);
    return new THREE.Vector3(at.x + x, at.y + ground - 0.002, at.z + z);
  }
  /** The map for walking is coarse: where the real surface lies a little higher, as on a ripple of sand, that is where feet belong. */
  height(x: number, z: number): number {
    // on a field of battle the ground is level, and the map for walking is all there is to know
    const { arena, at } = this.site, level = arena?.level;
    if (level && level.weight(x - at.x, z - at.z) === 1) return at.y + level.at(x - at.x, z - at.z);
    const h = this.land.height(x, z) - 0.002, top = this.tops()(x, z);
    return top > h && top - h < 0.026 ? top : h;
  }
  tops(): (x: number, z: number) => number {
    const { ground, clear } = this.site, key = `${ground.look}${ground.biome}${clear.length}`;
    if (this.relief?.key !== key || this.relief.site !== this.site) this.relief = { site: this.site, key, map: this.survey() };
    const { map } = this.relief;
    return (x, z) => map.top(x, z);
  }
  /** What really stands and lies round the gate. The camera uses this to find a free view. */
  private survey(): Relief {
    const { at } = this.site, map = new Relief(at.x, at.z, 1.6, 0.032), m = new THREE.Matrix4();
    this.scene.traverse(o => {
      if (!(o instanceof THREE.InstancedMesh) || !o.visible || (o.material as THREE.Material).transparent || o.geometry.name.startsWith('gate')) return;
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); map.add(o.geometry, m.premultiply(o.matrixWorld)); }
    });
    return map;
  }
  clear(circles: { at: THREE.Vector3; r: number; above?: number }[]): void {
    const { at } = this.site;
    this.land.makeRoom(circles.map(c => [c.at.x - at.x, c.at.z - at.z, c.r, c.above]));
  }
  stir(strength = 1): void { this.land.ring(strength); }
  door(): void { /* the landing does it itself */ }
}

/** The gate chamber of our own base. Whoever comes here uninvited comes out of the gate. */
export class ChamberFloor implements Floor {
  readonly size = IN_ROOM;
  readonly gain = 0.42;
  readonly facing = 0;
  readonly invaded = true;
  readonly ours: readonly Spot[] = [[-0.3, 0.68], [0.31, 0.7], [-0.03, 0.8], [0.52, 0.52], [-0.52, 0.5]];
  readonly theirs: readonly Spot[] = [[0.02, 0.27], [-0.21, 0.2], [0.25, 0.21], [-0.41, 0.12], [0.44, 0.13]];
  private readonly base: Cutaway;
  private relief: { of: THREE.BufferGeometry; map: Relief; level: number } | null = null;

  constructor(base: Cutaway) { this.base = base; }
  get scene(): THREE.Scene { return this.base.scene; }
  get ready(): boolean { return !!this.base.chamber; }
  /** Whoever works here steps out of the way, or comes back. */
  evacuate(on: boolean): void { this.base.evacuate(on); }
  private get gateZ(): number { return this.base.water.mesh.position.z; }

  private survey(): { map: Relief; level: number } {
    const room = this.base.chamber!;
    if (this.relief?.of !== room.geometry) {
      const map = new Relief(0, 0, 1.05, 0.03);
      room.updateMatrixWorld(); map.add(room.geometry, room.matrixWorld);
      // the floor is the height that most of the open middle has
      const heights = Array.from({ length: 25 }, (_, i) => map.top(((i % 5) - 2) * 0.12, this.gateZ + 0.35 + Math.floor(i / 5) * 0.1)).sort((a, b) => a - b);
      this.relief = { of: room.geometry, map, level: heights[12] };
    }
    return this.relief!;
  }
  spot(side: number, out: number): THREE.Vector3 { return new THREE.Vector3(side, this.survey().level, this.gateZ + out); }
  height(): number { return this.survey().level; }
  tops(): (x: number, z: number) => number { const { map } = this.survey(); return (x, z) => map.top(x, z); }
  clear(): void { /* nothing grows here */ }
  stir(strength = 0.6): void { this.base.water.stir.value = strength; }
  door(open: boolean): void { this.base.open = open ? 1 : 0; }
}
