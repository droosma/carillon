// A person with a skeleton. Movements are laid over each other in layers and fade into one another; on top of that they look at
// something, blink and talk. Everything is in metres; whoever puts them somewhere scales the root.
import * as THREE from 'three';
import { bone, BONES, PARENT } from './bones.ts';
import { hipHeight, move, REST, type Move } from './moves.ts';

const N = BONES.length;
/** Which bones a layer moves, 0 to 1. */
export type Mask = 'all' | 'upper' | 'arms' | 'right' | 'head';
const under = (names: string[]): Set<number> => { const s = new Set(names.map(bone)); for (let i = 0; i < N; i++) if (s.has(PARENT[i])) s.add(i); return s; };
const masks: Record<Mask, Float32Array> = (() => {
  const make = (f: (i: number) => number) => Float32Array.from({ length: N }, (_, i) => f(i)), chest = under(['spine_02']), arms = under(['clavicle_l', 'clavicle_r']), right = under(['clavicle_r']), head = under(['neck_01']), low = bone('spine_01');
  return { all: make(() => 1), upper: make(i => (chest.has(i) ? 1 : i === low ? 0.45 : 0)), arms: make(i => (arms.has(i) ? 1 : 0)), right: make(i => (right.has(i) ? 1 : 0)), head: make(i => (head.has(i) ? 1 : 0)) };
})();
interface Layer { m: Move; t: number; rate: number; w: number; to: number; fade: number; mask: Float32Array; over: boolean; done: boolean; then?: () => void }

/** What the face does, read by the material: where the eyes look, how far they are closed, how far the mouth is open. */
export interface Act { value: THREE.Vector4 }
const Q = () => new THREE.Quaternion(), V = () => new THREE.Vector3();

export class Actor {
  readonly root = new THREE.Group();
  /** The bones, to hang things on. */ readonly bones: THREE.Bone[];
  private readonly skeleton: THREE.Skeleton; private readonly now: THREE.Quaternion[] = BONES.map(Q); private readonly world: THREE.Quaternion[] = BONES.map(Q);
  /** Things in the hands, by name. Only one is shown. */ private readonly props = new Map<string, THREE.SkinnedMesh>(); private readonly home: THREE.Vector3; private readonly lift: number; private readonly hip = V();
  private layers: Layer[] = []; private readonly face: Act;
  /** Something to look at, in the space of the scene. */ look: THREE.Vector3 | null = null; /** How strongly. */ private keen = 0; private yaw = 0; private pitch = 0;
  /** Is this one speaking? */ talking = false; private voice = 0; private blink = 0; private next = 1; private clock: number; private glance = new THREE.Vector2(); private glanceTo = new THREE.Vector2(); private glanceIn = 0;

  /** `rest`: where every bone begins, three numbers a bone. `seed` keeps two people from moving in step. */
  constructor(rest: number[], meshes: { geometry: THREE.BufferGeometry; material: THREE.Material }[], face: Act, seed: number) {
    this.face = face; this.clock = (seed * 7.31) % 40; this.next = 0.5 + ((seed * 3.7) % 4);
    const at = BONES.map((_, i) => new THREE.Vector3(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2])), back = Q();
    this.bones = BONES.map((name, i) => { const b = new THREE.Bone(), up = PARENT[i]; b.name = name; if (up < 0) { b.position.copy(at[i]); b.quaternion.copy(REST[i]); } else { back.copy(REST[up]).invert(); b.position.subVectors(at[i], at[up]).applyQuaternion(back); b.quaternion.copy(back).multiply(REST[i]); } return b; });
    this.bones.forEach((b, i) => { if (PARENT[i] >= 0) this.bones[PARENT[i]].add(b); }); this.root.add(this.bones[0]);
    this.skeleton = new THREE.Skeleton(this.bones, at.map((p, i) => new THREE.Matrix4().compose(p, REST[i], new THREE.Vector3(1, 1, 1)).invert()));
    this.home = at[0].clone(); this.lift = at[0].y / hipHeight();
    for (const { geometry, material } of meshes) { const m = new THREE.SkinnedMesh(geometry, material); m.bind(this.skeleton, new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.root.add(m); }
  }
  /** Give this one something that can be held. */
  equip(name: string, geometry: THREE.BufferGeometry, material: THREE.Material): void { const m = new THREE.SkinnedMesh(geometry, material); m.bind(this.skeleton, new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.visible = false; this.props.set(name, m); this.root.add(m); }
  /** Take it in hand, or put everything away. */ hold(name = ''): void { for (const [k, m] of this.props) m.visible = k === name; }
  /** Go over to a movement of the whole body, a loop as a rule. */
  play(name: string, o: { fade?: number; rate?: number; from?: number; then?: () => void } = {}): void {
    const m = move(name), top = this.layers.filter(l => !l.over).at(-1); if (top?.m === m && m.how === 'loop' && !top.done) { top.rate = o.rate ?? 1; return; }
    for (const l of this.layers) if (!l.over && l.to > 0) l.done = true;
    this.layers.push({ m, t: o.from ?? (m.how === 'loop' ? (this.clock * 0.37) % m.seconds : 0), rate: o.rate ?? 1, w: this.layers.length ? 0 : 1, to: 1, fade: o.fade ?? 0.3, mask: masks.all, over: false, done: false, then: o.then }); this.sort();
  }
  /** Lay a movement of part of the body over what goes on: a shot, a nod, a wave. */
  over(name: string, o: { mask?: Mask; fade?: number; rate?: number; weight?: number; then?: () => void } = {}): void {
    const m = move(name); for (const l of this.layers) if (l.over && l.m === m) l.to = 0;
    this.layers.push({ m, t: 0, rate: o.rate ?? 1, w: 0, to: o.weight ?? 1, fade: o.fade ?? 0.12, mask: masks[o.mask ?? 'upper'], over: true, done: false, then: o.then }); this.sort();
  }
  /** Let a laid-over movement go. */
  drop(name: string, fade = 0.25): void { for (const l of this.layers) if (l.over && l.m.name === name) { l.to = 0; l.fade = fade; } }
  /** What the whole body does now. */ get doing(): string { return this.layers.filter(l => !l.over).at(-1)?.m.name ?? ''; }
  /** The pace of a walk, so that the feet do not slide. */ pace(rate: number): void { const l = this.layers.filter(k => !k.over).at(-1); if (l) l.rate = rate; }
  private sort(): void { this.layers.sort((a, b) => +a.over - +b.over); }

  tick(dt: number): void {
    this.clock += dt; const after: (() => void)[] = [];
    for (const l of this.layers) {
      l.t += dt * l.rate; const end = l.m.seconds;
      if (l.m.how === 'loop') l.t %= end; else if (l.t >= end - (l.over ? l.fade : 0)) { l.t = Math.min(l.t, end); if (l.m.how === 'once' && l.over) l.to = 0; if (l.then) { after.push(l.then); l.then = undefined; } }
      l.w += Math.max(-dt / l.fade, Math.min(dt / l.fade, l.to - l.w));
    }
    // a movement of the whole body is over once the next one covers it completely
    const full = this.layers.filter(l => !l.over), cover = full.findLastIndex(l => l.w >= 1); this.layers = this.layers.filter(l => (l.over ? l.w > 0 || l.to > 0 : full.indexOf(l) >= cover));
    this.pose(); this.watch(dt); this.mould?.(); this.express(dt); for (const f of after) f();
  }
  private pose(): void {
    const q = this.now, a = Q(), b = Q(); let first = true; this.hip.set(0, 0, 0);
    for (const l of this.layers) {
      const { m } = l, f = (l.t / m.seconds) * (m.frames - 1), i = Math.min(m.frames - 1, Math.floor(f)), j = Math.min(m.frames - 1, i + 1), k = f - i, s = l.w * l.w * (3 - 2 * l.w);
      for (let n = 0; n < N; n++) {
        const w = first ? 1 : s * l.mask[n]; if (w < 0.001) continue; const x = (i * N + n) * 4, y = (j * N + n) * 4;
        a.set(m.q[x], m.q[x + 1], m.q[x + 2], m.q[x + 3]); b.set(m.q[y], m.q[y + 1], m.q[y + 2], m.q[y + 3]); mix(a, b, k); if (first) q[n].copy(a); else mix(q[n], a, w);
      }
      if (!l.over) { const w = first ? 1 : s, h = this.hip, g = (c: number) => (m.p[i * 3 + c] * (1 - k) + m.p[j * 3 + c] * k) / 10000; h.set(h.x + (g(0) - h.x) * w, h.y + (g(1) - h.y) * w, h.z + (g(2) - h.z) * w); }
      first = false;
    }
    for (let n = 0; n < N; n++) this.bones[n].quaternion.copy(q[n]); this.bones[0].position.copy(this.home).addScaledVector(this.hip, this.lift);
  }
  /** Turn the head, and a little of the chest, towards something. */
  private watch(dt: number): void {
    let yaw = 0, pitch = 0; const want = this.look ? 1 : 0; this.keen += (want - this.keen) * (1 - Math.exp(-dt * 4));
    if (this.look) { this.root.updateWorldMatrix(true, false); const p = this.root.worldToLocal(V().copy(this.look)), eye = this.home.y * 1.72; p.y -= eye; yaw = Math.max(-1.25, Math.min(1.25, Math.atan2(p.x, p.z))); pitch = Math.max(-0.5, Math.min(0.55, -Math.atan2(p.y, Math.hypot(p.x, p.z)))); if (Math.abs(Math.atan2(p.x, p.z)) > 2.3) yaw = pitch = 0; }
    const k = 1 - Math.exp(-dt * 5); this.yaw += (yaw - this.yaw) * k; this.pitch += (pitch - this.pitch) * k; if (this.keen < 0.01) return;
    const w = this.world, r = Q(), e = new THREE.Euler(); for (let n = 0; n <= HEAD; n++) { const up = PARENT[n]; if (up < 0) w[n].copy(this.now[n]); else w[n].copy(w[up]).multiply(this.now[n]); }
    for (const [n, part] of [[CHEST, 0.18], [NECK, 0.34], [HEAD, 0.48]] as const) { // turned in the space of the figure, whatever the bones above do
      r.setFromEuler(e.set(this.pitch * part * this.keen, this.yaw * part * this.keen, 0, 'YXZ')); const up = w[PARENT[n]]; w[n].copy(r).multiply(up).multiply(this.now[n]); this.bones[n].quaternion.copy(up).invert().multiply(w[n]); this.now[n].copy(this.bones[n].quaternion);
      for (let c = n + 1; c <= HEAD; c++) w[c].copy(w[PARENT[c]]).multiply(this.now[c]);
    }
  }
  private express(dt: number): void {
    this.next -= dt; if (this.next < 0) { this.blink = 1; this.next = 1.6 + ((this.clock * 13.7) % 1) * 4.2; } this.blink = Math.max(0, this.blink - dt * 6.5);
    this.glanceIn -= dt; if (this.glanceIn < 0) { const r = (n: number) => ((Math.sin(this.clock * n) * 43758.5) % 1) * 0.5; this.glanceTo.set(r(12.9), r(78.2) * 0.4); this.glanceIn = 0.7 + Math.abs(r(39.4)) * 4; } this.glance.lerp(this.glanceTo, 1 - Math.exp(-dt * 22));
    const say = this.talking ? Math.max(0, Math.sin(this.clock * 13.1) * 0.5 + Math.sin(this.clock * 21.7 + 1) * 0.35 + Math.sin(this.clock * 5.3) * 0.4 + 0.12) : 0; this.voice += (say - this.voice) * (1 - Math.exp(-dt * 24));
    this.face.value.set(this.glance.x, this.glance.y, this.eyes ?? Math.sin(Math.min(1, this.blink) * Math.PI), this.voice);
  }
  /** A pose that is laid over everything else, every time, after the movements. */ mould: (() => void) | null = null;
  /** Keep the eyes shut (1) or open (0); null blinks as usual. */ eyes: number | null = null;
  dispose(): void { this.skeleton.dispose(); }
}
const CHEST = bone('spine_03'), NECK = bone('neck_01'), HEAD = bone('Head');
/** Mix b into a, the short way round. */
function mix(a: THREE.Quaternion, b: THREE.Quaternion, w: number): void { const s = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -1 : 1, la = a.length() || 1, lb = b.length() || 1, p = (1 - w) / la, q = (w * s) / lb; a.set(a.x * p + b.x * q, a.y * p + b.y * q, a.z * p + b.z * q, a.w * p + b.w * q).normalize(); }
