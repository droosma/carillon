// Creatures and machines with a skeleton of their own (made by tools/art/people/beast.ts). Nothing here is recorded: every movement is
// worked out while it happens. Feet are put down somewhere on the ground and stay there until it is their turn; the body leans over the
// ones that carry it; whatever is heavy comes late and swings on. From the outside a `Beast` is used exactly like an `Actor`.
//
// Each kind has a mind: one function that turns the bones, thirty times a second, from what is going on (`Now`). It also has a paint:
// a few lines of shader code for what makes its skin its own.
import * as THREE from 'three';
import { BONES } from './bones.ts';
import { surfaceMaterial } from './surface.ts';

const { abs, atan2, cos, exp, floor, hypot, max, min, PI, sin, sqrt } = Math, TAU = PI * 2;
type Vec = THREE.Vector3;
type Quat = THREE.Quaternion;
type V3 = [x: number, y: number, z: number];
const vec = (x = 0, y = 0, z = 0): Vec => new THREE.Vector3(x, y, z), quat = (): Quat => new THREE.Quaternion();
const turnOf = (x: number, y = 0, z = 0): Quat => quat().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const ease = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Goes up between a and b, and down again between c and d. */
const hill = (a: number, b: number, c: number, d: number, v: number): number => ease(a, b, v) * (1 - ease(c, d, v));
/** An angle between half a turn left and half a turn right. */
const wrap = (a: number): number => a - TAU * floor(a / TAU + 0.5);
const fract = (v: number): number => v - floor(v);
const step = (edge: number, v: number): number => (v < edge ? 0 : 1);
/** Something between -1 and 1 that wanders about and never quite repeats. */
const drift = (t: number, k: number): number => (sin(t + k * 1.7) + sin(t * 1.618 + k * 4.1) * 0.7 + sin(t * 0.41 + k * 2.3) * 0.8) / 2.5;
/** Always the same number for the same question, 0 to 1. */
const luck = (n: number): number => fract(sin(n * 127.1 + 11.7) * 43758.5453);

/**
 * Follows a value like a weight on a spring: `hz` is how quick it is, `calm` below 1 makes it swing on. However long a step is, it never
 * goes wild.
 */
class Spring {
  speed = 0;
  readonly hz: number;
  readonly calm: number;
  at: number;
  constructor(hz: number, calm = 1, at = 0) { this.hz = hz; this.calm = calm; this.at = at; }
  to(goal: number, dt: number): number {
    const w = this.hz * TAU, x = this.at - goal, v = this.speed;
    if (this.calm >= 1) {
      const e = exp(-w * dt), k = (v + w * x) * dt;
      this.at = goal + (x + k) * e;
      this.speed = (v - w * k) * e;
    } else {
      const z = this.calm * w, r = w * sqrt(1 - this.calm ** 2), e = exp(-z * dt), c = cos(r * dt), s = sin(r * dt);
      this.at = goal + e * (x * c + ((v + z * x) / r) * s);
      this.speed = e * (v * c - ((z * v + w * w * x) / r) * s);
    }
    return this.at;
  }
}

// ---- what it is made of -------------------------------------------------------------------------------------------------------------
/**
 * What the light in it does, read by the material. `uGlow`: how awake it is (0 to 1), how far the pulses have run, how excited it is,
 * and its own time. `uMore` means something else for every kind.
 */
interface Light { uGlow: { value: THREE.Vector4 }; uLine: { value: THREE.Color }; uMore: { value: THREE.Vector4 } }
/** Shader code for one kind. Every piece may be left out. `part` is the kind of part, see PART in tools/art/people/beast.ts. */
interface Paint {
  /** Functions. */ head?: string;
  /** Moves `transformed` in the rest pose, before the bones do. */ bend?: string;
  /** Changes `diffuseColor`. */ colour?: string;
  /** Changes `normal`, `roughnessFactor`, `metalnessFactor`. */ shape?: string;
  /** Adds to `totalEmissiveRadiance`. `was` is the light that is there already. */ glow?: string;
}
const NAMES = /* glsl */ `
uniform vec4 uGlow, uMore; uniform vec3 uLine; varying vec4 vOwn;
float hash1(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
vec3 hash3(vec3 p) {
  return fract(
    sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453
  );
}
float blur3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash1(i), hash1(i + vec3(1, 0, 0)), f.x), mix(hash1(i + vec3(0, 1, 0)), hash1(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash1(i + vec3(0, 0, 1)), hash1(i + vec3(1, 0, 1)), f.x), mix(hash1(i + vec3(0, 1, 1)), hash1(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
}
float cloud3(vec3 p) { return blur3(p) * .55 + blur3(p * 2.1 + 5.) * .28 + blur3(p * 4.3 + 9.) * .17; }
/* cells: x is how far from the middle of the nearest one, y how far from the border with the next, z a number of its own */
vec3 cells(vec3 p) {
  vec3 i = floor(p), f = fract(p), at = vec3(0.); float a = 9., b = 9.;
  for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) {
    vec3 o = vec3(x, y, z), h = hash3(i + o), d = o + h - f; float l = dot(d, d);
    if (l < a) { b = a; a = l; at = i + o; } else if (l < b) b = l;
  }
  return vec3(sqrt(a), sqrt(b) - sqrt(a), hash1(at + 7.));
}
/* how fast something changes along the surface, for every metre, from how much it changes to the next pixel, sideways and up */
vec3 slopeOf(float x, float y) {
  vec3 px = dFdx(vObj), py = dFdy(vObj), n = normalize(vObjN), a = cross(py, n), b = cross(n, px); float k = dot(px, a);
  return (a * x + b * y) * (abs(k) < 1e-12 ? 0. : 1. / k);
}
vec3 slope(float v) { return slopeOf(dFdx(v), dFdy(v)); }
/* how far this point is from where the number is that much, in metres */
float metres(float v, float to) { return abs(v - to) / max(length(slope(v)), 1e-3); }
/* tilt the light as if the surface were this much higher here, in metres */
vec3 tilted(vec3 n, vec3 g) { g *= min(1., 1.6 / max(length(g), 1e-4)); return normalize(n - (vC0 * g.x + vC1 * g.y + vC2 * g.z)); }
vec3 bumped(vec3 n, float high) { return tilted(n, slope(high)); }
/* the same for a height that is a function of the place, k times as high: slower, and smooth */
#define RELIEF(n, high, k) { float h0 = high(vObj); n = tilted(n, slopeOf(high(vObj + dFdx(vObj)) - h0, high(vObj + dFdy(vObj)) - h0) * (k)); }
/* 1 close by; 0 once something of this size, in metres, has become smaller than a pixel */
float fine(float size) { return 1. - smoothstep(.25, .8, length(fwidth(vObj)) / size); }
/* a pulse that runs along a line, s from 0 to 1 */
float runner(float s, float wave, float speed) {
  float k = fract(s / wave - uGlow.y * speed); return pow(k, 7.) + .35 * smoothstep(.12, 0., k);
}
float facing() { return abs(dot(normalize(vNormal), normalize(vViewPosition))); }`;
/** Light in lines and lamps, the same for every kind. */
const LIGHTS = /* glsl */ `
if (part == 1) {
  float s = vOwn.x, on = smoothstep(s - .08, s + .02, uGlow.x * 1.1), mid = smoothstep(0., .8, 1. - abs(vOwn.y * 2. - 1.));
  totalEmissiveRadiance += uLine * on * (.48 + .25 * uGlow.z + (.95 + .75 * uGlow.z) * runner(s, .9, .16)) * (.35 + .9 * mid);
}
if (part == 2) totalEmissiveRadiance += was * (uGlow.x * (.55 + .75 * facing()) * (1. + .5 * uGlow.z) - 1.);`;

/** The shared material of all sculpted things, with a few lines of its own. */
function coat(kind: string, light: Light, grain: number, glass: boolean): THREE.MeshStandardMaterial {
  const paint = PAINT[kind] ?? {}, m = surfaceMaterial({ wind: 0, figure: true, scale: grain });
  if (glass) Object.assign(m, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const base = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => {
    base(sh, r);
    Object.assign(sh.uniforms, light);
    // the shared material turns the directions of the points along with the bones: it wants them as they were in the rest pose
    sh.vertexShader = sh.vertexShader
      .replace(
        'attribute vec4 aWeights, aPal, aMore;',
        'attribute vec4 aWeights, aPal, aMore, aLife; attribute vec2 aFace; varying vec4 vOwn; uniform vec4 uGlow, uMore;'
      )
      .replace('vObjN = objectNormal;', 'vObjN = normal; vOwn = vec4(aFace, aLife.xy);')
      .replace(
        '#include <morphtarget_vertex>', `${paint.bend ? `{ int part = int(aMore.z * 255. + .5); ${paint.bend} }` : ''
      }\n#include <morphtarget_vertex>`);
    const add = (at: string, code: string): void => {
      sh.fragmentShader = sh.fragmentShader.replace(`#include <${at}>`, `${code}\n#include <${at}>`);
    };
    const part = 'int part = int(vMore.z * 255. + .5);';
    add('clipping_planes_pars_fragment', `${NAMES}\n${paint.head ?? ''}`);
    // lines of light and lamps are dark glass when they are out
    add(
      'color_fragment',
      `{ ${part} if (part == 1) diffuseColor.rgb = vec3(.012, .022, .022); if (part == 2) diffuseColor.rgb *= .10 + .5 * uGlow.x; ${paint.colour ?? ''} }`
    );
    if (paint.shape) add('clearcoat_normal_fragment_begin', `{ ${part} ${paint.shape} }`);
    add(
      'lights_physical_fragment',
      `{ ${part} vec3 was = srgbIn(clamp(vTint, 0., 1.)) * clamp(vGlow, 0., 1.) * 2.2; ${LIGHTS} ${paint.glow ?? ''} }`
    );
  };
  m.customProgramCacheKey = () => `${key}-beast-${kind}${glass ? '-glass' : ''}`;
  return m;
}
/** From this kind of part on you can see through things, and they are drawn after everything else. */
const CLEAR = 6;
/** The same points, in two lists of triangles: what is solid, and what is clear. */
const halves = new WeakMap<THREE.BufferGeometry, [solid: THREE.BufferGeometry, clear: THREE.BufferGeometry | null]>();
function split(g: THREE.BufferGeometry): [solid: THREE.BufferGeometry, clear: THREE.BufferGeometry | null] {
  const had = halves.get(g);
  if (had) return had;
  const more = g.getAttribute('aMore'), idx = g.index!, lists: number[][] = [[], []];
  for (let t = 0; t < idx.count; t += 3) {
    const [a, b, c] = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)];
    lists[Math.round(more.getZ(a) * 255) >= CLEAR ? 1 : 0].push(a, b, c);
  }
  const with_ = (list: number[]): THREE.BufferGeometry => {
    const o = new THREE.BufferGeometry();
    for (const [k, v] of Object.entries(g.attributes)) o.setAttribute(k, v);
    o.setIndex(list);
    o.boundingSphere = g.boundingSphere;
    return o;
  };
  const made: [THREE.BufferGeometry, THREE.BufferGeometry | null] = lists[1].length ? [with_(lists[0]), with_(lists[1])] : [g, null];
  halves.set(g, made);
  return made;
}

// ---- legs ---------------------------------------------------------------------------------------------------------------------------
interface LegPlan {
  hip: string;
  knee: string;
  foot: string;
  /** A third joint above the foot, for animals that walk on their toes. */ hock?: string;
  /** When it is its turn, 0 to 1 of a whole round. */ turn: number;
}
interface GaitPlan {
  legs: LegPlan[];
  /** How far one leg travels in a round at full pace, in metres. */ stride: number;
  /** Metres a second at full pace. */ pace: number;
  /** Part of the round that a leg is in the air. */ air: number;
  /** How high it is lifted, in metres. */ high: number;
  /** Seconds for a round when it is only shuffling. */ slow: number;
  /** How far the heel comes up before a step, in radians. */ roll?: number;
  /** How far the toe is in front of the ankle, in metres. */ toe?: number;
  /** How far a foot may be from where it belongs before it is put right, in metres. */ near: number;
}
class Leg {
  readonly plan: LegPlan;
  readonly hip: number;
  readonly knee: number;
  readonly hock: number;
  readonly foot: number;
  /** Where it belongs under the body, on the ground. */ readonly home: Vec;
  /** Moved by the mind: a wider stance, a knee on the ground. */ readonly shift = vec();
  /** Where it stands, in the space of the scene. */ readonly spot = vec();
  /** Which way it points there. */ face = 0;
  /** How far it is through a step, or -1 while it stands. */ air = -1;
  /** How much of the body it carries, 0 to 1. */ load = 1;
  /** 0 just put down, 1 about to be lifted. */ stood = 0;
  /** Seconds since it came down. */ since = 9;
  /** Lift it at the next turn, even if it stands well. */ restless = false;
  /** Above the ground, in metres. */ lift = 0;
  private readonly from = vec();
  private fromFace = 0;
  private was = 0;
  constructor(plan: LegPlan, b: Beast) {
    this.plan = plan;
    this.hip = b.bone(plan.hip);
    this.knee = b.bone(plan.knee);
    this.foot = b.bone(plan.foot);
    this.hock = plan.hock ? b.bone(plan.hock) : -1;
    const p = b.rest[this.foot];
    this.home = vec(p.x, 0, p.z);
  }
  plant(b: Beast): void {
    this.goal(b, this.spot, 0);
    this.face = b.yaw; this.air = -1; this.load = 1; this.lift = 0;
  }
  /** Where it should come down: under its place, `lead` seconds from now. */
  private goal(b: Beast, out: Vec, lead: number): Vec {
    out.copy(this.home).add(this.shift);
    out.y = 0; out.x += b.now.vx * lead; out.z += b.now.vz * lead;
    b.toScene(out);
    out.y = b.groundAt(out);
    return out;
  }
  /** How far it is from where it belongs, in metres. */
  off(b: Beast): number {
    const p = b.toOwn(vec().copy(this.spot));
    return hypot(p.x - this.home.x - this.shift.x, p.z - this.home.z - this.shift.z);
  }
  step(b: Beast, g: GaitPlan, round: number, phase: number, dt: number, going: boolean): void {
    const p = fract(phase + this.plan.turn), turn = p < g.air && (this.was >= g.air || this.was > p), off = this.off(b);
    this.was = p; this.since += dt; this.stood = clamp((p - g.air) / (1 - g.air));
    // whoever is being left behind does not wait for its turn
    const behind = going && this.since > 0.12 && off > g.stride * (1 - g.air) * 0.56;
    if (this.air < 0 && (behind || (turn && (going || this.restless || off > g.near)))) {
      this.from.copy(this.spot); this.fromFace = this.face; this.restless = false; this.air = 0;
    }
    if (this.air >= 0) {
      this.air = min(1, this.air + dt / (g.air * round));
      const to = this.goal(b, vec(), ((1 - this.air) * g.air + (1 - g.air) * 0.5) * round), e = ease(0, 1, this.air);
      this.spot.lerpVectors(this.from, to, e);
      this.face = this.fromFace + wrap(b.yaw - this.fromFace) * e;
      this.lift = g.high * sin(PI * this.air ** 0.85) * (0.55 + 0.45 * min(1, b.now.speed / g.pace));
      if (this.air >= 1) { this.air = -1; this.lift = 0; this.since = 0; }
    }
    this.load += ((this.air < 0 ? 1 : 0) - this.load) * (1 - exp(-dt * 11));
  }
}

// ---- what goes on -------------------------------------------------------------------------------------------------------------------
/** Everything a mind has to know. Shares run from 0 to 1 and never jump. */
export class Now {
  dt = 0;
  /** Its own clock, in seconds. */ t = 0;
  /** 0 to 1, different for everybody. */ seed = 0;
  /** How fast it goes over the ground, in metres a second, and which way in its own space. */ speed = 0; vx = 0; vz = 0;
  /** Radians a second. */ turning = 0;
  walk = 0; aim = 0; work = 0; talk = 0;
  /** Its lights: 1 on, 0 out. */ light = 1;
  /** 1 while it lies down, and how many seconds ago that began, or ended. */ down = 0; fell = 99;
  /** A blow or a shot: 0 to 1 while it lasts, -1 when there is none. `blow` counts them, `way` is what was asked for. */ strike = -1; blow = 0; way = '';
  nod = -1; no = -1;
  /** How hard it was hit just now, and from which side. `struck` is true for one moment only. */ hurt = 0; side = 1; struck = false;
  /** Where it looks, from straight ahead, in radians; `keen` is how much it wants to; `far` how far away that is, in metres. */ yaw = 0; pitch = 0; keen = 0; far = 9;
  /** Where its feet have it: how far the body should lean over them, in metres. */ leanX = 0; leanZ = 0;
}
/** What it does to somebody when it attacks. For whoever draws the effects of a fight. */
export interface Weapon {
  /** A bolt that flies, a steady ray, a crooked arc of current, or a blow that lands where the bone `hand_r` is. */ how: 'bolt' | 'beam' | 'arc' | 'blow';
  color: string;
  /** Seconds between the beginning of the movement and the moment it lands. */ after: number;
}
interface Mind {
  gait?: GaitPlan;
  /** Seconds for a blow, for falling, for getting up. */ blow: number; fall: number; rise: number;
  /** For those who mean us harm: a good moment is a blow, not a nod. */ weapon?: Weapon;
  /** The bone its eyes are in. */ eye: string;
  move(n: Now): void;
}
/** How bones are turned, in radians: x nods, y looks aside, z leans. What is not named stays as it is. */
type Pose = Record<string, V3>;

export class Beast {
  readonly root = new THREE.Group();
  readonly bones: THREE.Bone[] = [];
  /** Something to look at, in the space of the scene. */ look: Vec | null = null;
  /** Is this one speaking? */ talking = false;
  /** 1: its lights are out. */ eyes: number | null = null;
  /** Where every bone begins in the rest pose, and which one it hangs on. */ readonly rest: Vec[]; readonly up: number[];
  /** Where every bone is now, and how it is turned, in its own space, in metres. */ readonly at: Vec[]; readonly q: Quat[];
  readonly now = new Now();
  readonly legs: Leg[] = [];
  readonly light: Light;
  readonly kind: string;
  readonly weapon: Weapon | null;
  /** For portraits: the bone to look at, and how much to show, in metres. */ readonly face: number; readonly frame: number;
  /** Height of the ground at a place in the scene, if somebody knows it. */ static ground: ((x: number, z: number) => number) | null = null;
  yaw = 0;

  private readonly names: string[];
  private readonly mind: Mind;
  private readonly skeleton: THREE.Skeleton;
  private readonly offset: Vec[];
  private readonly props = new Map<string, THREE.Object3D>();
  // where it is in the scene, now and one moment ago
  private readonly here = vec(); private readonly turnedTo = quat(); private size = 1;
  private readonly was = vec(); private readonly wasTurned = quat(); private placed = false;
  // what it is doing
  private state = 'idle'; private since = 0; private then: (() => void) | null = null; private phase: number; private rate = 1;
  private struck: { t: number; long: number; then?: () => void } | null = null;
  private nodded: { t: number; what: 'nod' | 'no'; then?: () => void } | null = null;
  // springs of the whole body
  private readonly side = new Spring(1.5, 0.8); private readonly front = new Spring(1.5, 0.8); private readonly sag = new Spring(5, 1);
  private readonly glance = { yaw: 0, pitch: 0, in: 0 };

  constructor(geometry: THREE.BufferGeometry, seed: number) {
    const own = geometry.userData as {
      rest: number[];
      look: Record<string, string>
    }, l = own.look, tree = l.bones.split(',').map(s => s.split(':'));
    this.kind = l.kind;
    this.names = tree.map(([n]) => n);
    this.up = tree.map(([, u]) => this.names.indexOf(u));
    this.rest = tree.map((_, i) => vec(own.rest[i * 3], own.rest[i * 3 + 1], own.rest[i * 3 + 2]));
    this.offset = this.rest.map((p, i) => (this.up[i] < 0 ? p.clone() : p.clone().sub(this.rest[this.up[i]])));
    this.at = this.rest.map(p => p.clone());
    this.q = this.rest.map(quat);
    this.names.forEach((name, i) => {
      const b = new THREE.Bone();
      b.name = name;
      b.position.copy(this.offset[i]);
      this.bones.push(b);
      (this.up[i] < 0 ? this.root : this.bones[this.up[i]]).add(b);
    });
    this.skeleton = new THREE.Skeleton(this.bones, this.rest.map(p => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z)));
    this.face = this.bone(l.face);
    this.frame = +l.frame;
    this.now.seed = luck(seed);
    this.now.t = this.now.seed * 40;
    this.phase = this.now.seed;
    this.light = {
      uGlow: { value: new THREE.Vector4(1, 0, 0, 0) }, uLine: { value: new THREE.Color(l.light) }, uMore: { value: new THREE.Vector4() }
    };
    split(geometry).forEach((g, k) => {
      if (!g) return;
      const mesh = new THREE.SkinnedMesh(g, coat(this.kind, this.light, +l.grain, k === 1));
      mesh.bind(this.skeleton, new THREE.Matrix4());
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = k === 0;
      this.root.add(mesh);
    });
    const make = MINDS[this.kind];
    if (!make) throw new Error(`nobody knows how a "${this.kind}" moves`);
    this.mind = make(this);
    this.weapon = this.mind.weapon ?? null;
    for (const p of this.mind.gait?.legs ?? []) this.legs.push(new Leg(p, this));
  }

  // ---- the same words as an Actor ------------------------------------------------------------------------------------------------
  get doing(): string { return this.state; }
  /** Go over to something: `idle`, `walk`, `aim`, `die`, `get_up`, `talk`, `fix`. What it does not know is standing about. */
  play(name: string, o: { fade?: number; rate?: number; from?: number; then?: () => void } = {}): void {
    if (name === this.state && name !== 'get_up') return;
    const wasDown = this.state === 'die';
    this.state = name; this.since = 0; this.rate = o.rate ?? 1; this.then = o.then ?? null;
    if ((name === 'die') !== wasDown) this.now.fell = 0;
  }
  /** Once, over what goes on: `shoot`, `punch`, `swing` are a blow; `hit_chest`, `hit_head`, `knocked` hurt; `yes` and `no` mean what they say. */
  over(name: string, o: { mask?: string; fade?: number; rate?: number; weight?: number; then?: () => void } = {}): void {
    const n = this.now;
    if (/^(hit|knocked)/.test(name)) {
      n.hurt = name === 'knocked' ? 1.6 : 1;
      n.side = luck(n.t * 7.7) < 0.5 ? -1 : 1;
      n.struck = true;
      o.then?.();
      return;
    }
    if (name === 'no' || (name === 'yes' && !this.mind.weapon)) {
      this.nodded = { t: 0, what: name === 'no' ? 'no' : 'nod', then: o.then };
      return;
    }
    if (this.state === 'die') return;
    // somebody who is already striking finishes that first: heavy things cannot begin again in the middle
    if (this.struck && this.struck.t < 0.6) { o.then?.(); return; }
    this.struck = { t: 0, long: this.mind.blow / (o.rate ?? 1), then: o.then };
    n.blow++;
    n.way = name;
  }
  drop(name: string): void { if (name === 'yes' || name === 'no') this.nodded = null; }
  /** Its feet keep time with the ground by themselves. */ pace(rate: number): void { this.rate = rate; }
  /** Things made for a person's right hand, held by something that has a bone called `grip`. */
  equip(name: string, geometry: THREE.BufferGeometry, material: THREE.Material): void {
    const i = this.names.indexOf('grip'), rest = geometry.userData.rest as number[] | undefined;
    if (i < 0 || !rest) return;
    const h = BONES.indexOf('hand_r') * 3, m = new THREE.Mesh(geometry, material), g = new THREE.Group();
    m.position.set(-rest[h], -rest[h + 1], -rest[h + 2]);
    m.castShadow = true;
    // people hold their arms out to the side when they are made, a creature lets them hang
    g.rotation.z = PI / 2;
    g.add(m);
    g.visible = false;
    this.bones[i].add(g);
    this.props.set(name, g);
  }
  hold(name = ''): void { for (const [k, g] of this.props) g.visible = k === name; }
  dispose(): void { this.skeleton.dispose(); }

  tick(dt: number): void {
    const at = vec(), turned = quat(), k = vec();
    this.root.updateWorldMatrix(true, false);
    this.root.matrixWorld.decompose(at, turned, k);
    this.size = k.y || 1;
    const reach = this.mind.gait ? this.mind.gait.stride : 1, gone = at.distanceTo(this.was) / this.size;
    if (!this.placed || gone > reach * 2 + dt * 14) { // put somewhere else: begin again with both feet on the ground
      this.was.copy(at); this.wasTurned.copy(turned);
      this.stand(at, turned);
      for (const l of this.legs) l.plant(this);
      this.placed = true;
    }
    const steps = clamp(Math.ceil(dt / 0.034), 1, 12), p = vec(), q = quat();
    for (let i = 1; i <= steps; i++) {
      p.lerpVectors(this.was, at, i / steps);
      q.slerpQuaternions(this.wasTurned, turned, i / steps);
      this.step(dt / steps, p, q);
    }
    this.was.copy(at); this.wasTurned.copy(turned);
  }
  private stand(at: Vec, turned: Quat): void {
    this.here.copy(at);
    this.turnedTo.copy(turned);
    const f = vec(0, 0, 1).applyQuaternion(turned);
    this.yaw = atan2(f.x, f.z);
  }
  /** From its own space, in metres, to the scene. */
  toScene(p: Vec): Vec { return p.multiplyScalar(this.size).applyQuaternion(this.turnedTo).add(this.here); }
  /** And back. */
  toOwn(p: Vec): Vec { return p.sub(this.here).applyQuaternion(quat().copy(this.turnedTo).invert()).divideScalar(this.size); }
  groundAt(p: Vec): number {
    const y = Beast.ground?.(p.x, p.z), most = 0.6 * this.size;
    return y === undefined || !(abs(y - this.here.y) < most) ? this.here.y : y;
  }

  // ---- one moment -----------------------------------------------------------------------------------------------------------------
  private step(dt: number, at: Vec, turned: Quat): void {
    const n = this.now, s = this.state, alive = s !== 'die', h = max(dt, 1e-4), wasYaw = this.yaw;
    const soft = (v: number, goal: number, quick: number): number => v + (goal - v) * (1 - exp(-dt * quick));
    const is = (what: RegExp): number => (what.test(s) ? 1 : 0);
    const v = vec().copy(at).sub(this.here).divideScalar(this.size).applyQuaternion(quat().copy(turned).invert());
    this.stand(at, turned);
    n.dt = dt; n.t += dt; n.fell += dt; this.since += dt;
    if (dt > 0.0015) {
      n.vx = soft(n.vx, v.x / h, 14);
      n.vz = soft(n.vz, v.z / h, 14);
      n.turning = soft(n.turning, wrap(this.yaw - wasYaw) / h, 9);
    }
    n.speed = hypot(n.vx, n.vz);
    n.walk = soft(n.walk, alive ? ease(0.05, 0.5, n.speed) : 0, 7);
    n.aim = soft(n.aim, is(/^(aim|crouch|cast|shield)/), 3.2);
    n.work = soft(n.work, is(/^(fix|use|gather|chop|open|push|pick)/), 3.5);
    n.talk = soft(n.talk, alive && (this.talking || is(/^(talk|radio)/)) ? 1 : 0, 3);
    n.light = soft(n.light, alive ? 1 - (this.eyes ?? 0) : 0, alive ? 2.2 : 1.4);
    n.hurt = max(0, n.hurt - dt * 2.4);
    if (!alive) n.down = clamp(n.fell / this.mind.fall);
    else n.down = n.down > 0 ? max(0, n.down - dt / this.mind.rise) : 0;
    this.finish(dt, alive);
    this.watch(dt);
    this.feet(dt);
    const g = this.light.uGlow.value, busy = clamp(n.aim * 0.6 + (n.strike >= 0 ? 0.7 : 0) + n.hurt);
    g.set(n.light, (g.y + dt * (1 + 2.5 * n.aim + 3 * n.hurt)) % 1000, soft(g.z, busy, 8), n.t % 1000);
    this.bones.forEach((b, i) => {
      b.position.copy(this.offset[i]);
      b.quaternion.identity();
      b.scale.setScalar(1);
    });
    this.settle();
    this.mind.move(n);
    n.struck = false;
  }
  /** Movements that end by themselves. */
  private finish(dt: number, alive: boolean): void {
    const n = this.now;
    if (this.then && (this.state === 'get_up' ? n.down <= 0 && this.since > 0.2 : this.since > 1.4 / this.rate)) {
      const f = this.then;
      this.then = null;
      f();
    }
    const s = this.struck;
    if (s) {
      s.t += dt / s.long;
      n.strike = s.t;
      if (s.t >= 1 || !alive) { this.struck = null; n.strike = -1; s.then?.(); }
    }
    const k = this.nodded;
    n.nod = n.no = -1;
    if (k) {
      k.t += dt / 1.2;
      if (k.t >= 1) { this.nodded = null; k.then?.(); } else n[k.what] = k.t;
    }
  }
  /** Where it looks: at what it was given, or round about when there is nothing. */
  private watch(dt: number): void {
    const n = this.now, g = this.glance;
    let keen = 1;
    if (this.look) {
      const p = this.toOwn(vec().copy(this.look)).sub(this.at[this.bone(this.mind.eye)]);
      n.yaw = atan2(p.x, p.z);
      n.pitch = -atan2(p.y, hypot(p.x, p.z));
      n.far = p.length();
    } else {
      g.in -= dt;
      if (g.in < 0) {
        const k = floor(n.t * 3.7) + n.seed * 91;
        g.yaw = (luck(k) - 0.5) * 1.7;
        g.pitch = (luck(k + 0.5) - 0.42) * 0.5;
        g.in = 1.2 + luck(k + 0.2) * 4.5;
      }
      n.yaw = g.yaw; n.pitch = g.pitch; n.far = 6;
      keen = 0.55 * (1 - n.walk);
    }
    n.keen += (keen * (this.state === 'die' ? 0 : 1) - n.keen) * (1 - exp(-dt * 3));
  }
  /** Every foot in its turn; the others stay where they are. */
  private feet(dt: number): void {
    const g = this.mind.gait, n = this.now;
    if (!g || !this.legs.length) return;
    const going = n.speed > 0.06, long = g.stride * (0.45 + 0.55 * min(1, n.speed / g.pace));
    const round = going ? clamp(long / n.speed, g.slow * 0.28, g.slow * 1.5) : g.slow;
    if (
      going || abs(n.turning) > 0.05 || this.legs.some(l => l.air >= 0 || l.restless || l.off(this) > g.near)
    ) this.phase = fract(this.phase + dt / round);
    let x = 0, z = 0, all = 0;
    for (const l of this.legs) {
      l.step(this, g, round, this.phase, dt, going);
      const w = l.load ** 2 + 0.02, p = this.toOwn(vec().copy(l.spot));
      x += (p.x - l.shift.x) * w;
      z += (p.z - l.shift.z) * w;
      all += w;
    }
    const mid = this.legs.reduce((a, l) => a.add(l.home), vec()).divideScalar(this.legs.length);
    n.leanX = this.side.to(x / all - mid.x, dt);
    n.leanZ = this.front.to(z / all - mid.z, dt);
  }

  // ---- for the minds --------------------------------------------------------------------------------------------------------------
  bone(name: string): number {
    const i = this.names.indexOf(name);
    if (i < 0) throw new Error(`${this.kind}: no bone called "${name}"`);
    return i;
  }
  has(name: string): boolean { return this.names.includes(name); }
  /** Turn a bone, on top of how it is turned already. */
  turn(name: string, x: number, y = 0, z = 0): void { this.bones[this.bone(name)].quaternion.multiply(turnOf(x, y, z)); }
  /** Move it from its place, in metres. */
  shift(name: string, x: number, y: number, z: number): void {
    const p = this.bones[this.bone(name)].position;
    p.set(p.x + x, p.y + y, p.z + z);
  }
  swell(name: string, x: number, y = x, z = x): void { this.bones[this.bone(name)].scale.set(x, y, z); }
  /** Lay poses over each other, each with its share: the last one counts most. */
  pose(...list: [Pose, number][]): void {
    const sum = new Map<string, V3>();
    for (const [p, w] of list) {
      if (w <= 0) continue;
      for (const [name, to] of Object.entries(p)) {
        const a = sum.get(name) ?? [0, 0, 0];
        sum.set(name, [mix(a[0], to[0], w), mix(a[1], to[1], w), mix(a[2], to[2], w)]);
      }
      // what the earlier poses did to other bones fades as this one takes over
      for (const [name, a] of sum) if (!(name in p)) sum.set(name, [a[0] * (1 - w), a[1] * (1 - w), a[2] * (1 - w)]);
    }
    for (const [name, a] of sum) this.turn(name, ...a);
  }
  /** Work out where every bone is now. */
  settle(): void {
    for (let i = 0; i < this.bones.length; i++) {
      const b = this.bones[i], u = this.up[i];
      if (u < 0) { this.at[i].copy(b.position); this.q[i].copy(b.quaternion); continue; }
      this.at[i].copy(b.position).multiply(this.bones[u].scale).applyQuaternion(this.q[u]).add(this.at[u]);
      this.q[i].copy(this.q[u]).multiply(b.quaternion);
    }
  }
  /** Give a bone this turn in the space of the beast, whatever it hangs on. */
  aimBone(i: number, q: Quat, share = 1): void {
    const u = this.up[i], b = this.bones[i], own = quat().copy(q);
    if (u >= 0) own.premultiply(quat().copy(this.q[u]).invert());
    if (share < 1) b.quaternion.slerp(own, share); else b.quaternion.copy(own);
    this.q[i].copy(b.quaternion);
    if (u >= 0) this.q[i].premultiply(this.q[u]);
  }
  /**
   * Bend a limb of two bones so that its end comes to `to`. `pole`: where the elbow or the knee should point; left out, it goes where it
   * went in the rest pose. Everything in its own space.
   */
  reach(hip: number, knee: number, end: number, to: Vec, pole?: Vec, share = 1): void {
    const R = this.rest, u = this.up[hip], upQ = u < 0 ? quat() : this.q[u],
      H = this.at[hip].copy(this.bones[hip].position).applyQuaternion(upQ);
    if (u >= 0) H.add(this.at[u]);
    const r1 = vec().subVectors(R[knee], R[hip]), r2 = vec().subVectors(R[end], R[knee]), a = r1.length(), b = r2.length();
    const r0 = vec().subVectors(R[end], R[hip]).normalize(), p0 = vec().copy(r1).addScaledVector(r0, -r1.dot(r0)).normalize();
    const D = vec().subVectors(to, H), d = clamp(D.length(), abs(a - b) + 0.004, (a + b) * 0.9995), dir = D.normalize();
    const p = pole ? vec().copy(pole) : vec().copy(p0).applyQuaternion(upQ);
    p.addScaledVector(dir, -p.dot(dir));
    if (p.lengthSq() < 1e-6) p.set(0, 0, 1);
    p.normalize();
    const c = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
    const K = vec().copy(H).addScaledVector(dir, a * c).addScaledVector(p, a * sqrt(1 - c * c)), F = vec().copy(H).addScaledVector(dir, d);
    const n0 = vec().crossVectors(r0, p0), n1 = vec().crossVectors(dir, p);
    const basis = (x: Vec, n: Vec): Quat => {
      const X = vec().copy(x).normalize();
      return quat().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, n, vec().crossVectors(X, n)));
    };
    this.aimBone(hip, basis(vec().subVectors(K, H), n1).multiply(basis(r1, n0).invert()), share);
    this.at[knee].copy(share < 1 ? vec().copy(r1).applyQuaternion(this.q[hip]).add(H) : K);
    this.aimBone(knee, basis(vec().subVectors(F, K), n1).multiply(basis(r2, n0).invert()), share);
    this.at[end].copy(share < 1 ? vec().copy(r2).applyQuaternion(this.q[knee]).add(this.at[knee]) : F);
  }
  /**
   * Put every foot where it stands and bend the legs to match. `body` is the bone that carries the legs: it sinks when a foot is out of
   * reach. `hold` is how firmly they stand: 0 lets the legs hang as they are. `lay` folds the last part of a leg down on the ground, for
   * somebody who kneels: how far, and which way it points from the foot.
   */
  walkOn(body: string, o: {
    pole?: (l: Leg) => Vec | undefined;
    flat?: number;
    lean?: number;
    hold?: number;
    lay?: (l: Leg) => { how: number; way: Vec }
  } = {}): void {
    const g = this.mind.gait, hold = o.hold ?? 1;
    if (!g || hold < 0.01) return;
    this.settle();
    const ends = this.legs.map(l => this.ankle(l, g, o.flat ?? 1, o.lean ?? 0.35)), R = this.rest;
    const lay = o.lay;
    if (lay) this.legs.forEach((l, i) => {
      const e = ends[i], { how, way } = lay(l);
      if (!e.hock || how <= 0) return;
      const long = e.hock.distanceTo(e.at), to = vec().subVectors(e.hock, e.at).normalize().lerp(way, how).normalize();
      e.at.y = mix(e.at.y, 0.1, how);
      e.q.slerp(quat().setFromUnitVectors(vec(0, 1, 0), to), how);
      e.hock.copy(e.at).addScaledVector(to, long);
      e.hock.y = max(e.hock.y, 0.09);
    });
    let low = 0;
    this.legs.forEach((l, i) => {
      const to = ends[i].hock ?? ends[i].at, H = this.at[l.hip], end = l.hock >= 0 ? l.hock : l.foot;
      const long = (R[l.hip].distanceTo(R[l.knee]) + R[l.knee].distanceTo(R[end])) * 0.994, w = hypot(H.x - to.x, H.z - to.z);
      low = max(low, (H.y - to.y - sqrt(max(0.01, long * long - w * w))) * l.load);
    });
    const sag = this.sag.to(low * hold, this.now.dt);
    if (sag > 1e-4) { this.shift(body, 0, -sag, 0); this.settle(); }
    this.legs.forEach((l, i) => {
      const e = ends[i];
      this.reach(l.hip, l.knee, l.hock >= 0 ? l.hock : l.foot, e.hock ?? e.at, o.pole?.(l), hold);
      if (l.hock >= 0) {
        const to = this.at[l.hock], was = vec().subVectors(R[l.foot], R[l.hock]).normalize(), is = vec().subVectors(e.at, to).normalize();
        this.aimBone(l.hock, quat().setFromUnitVectors(was, is), hold);
        this.at[l.foot].copy(e.at);
      }
      this.aimBone(l.foot, e.q, hold);
    });
    this.settle();
  }
  /** The place of an ankle above its spot, and how the foot is turned: heel up at the end of a step, toe up before the next. */
  private ankle(l: Leg, g: GaitPlan, flat: number, lean: number): { at: Vec; q: Quat; hock?: Vec } {
    const n = this.now, R = this.rest[l.foot], p = this.toOwn(vec().copy(l.spot)), roll = (g.roll ?? 0) * n.walk, toe = g.toe ?? 0.15;
    const x = l.air >= 0
      ? mix(roll, -roll * 0.45, ease(0, 0.75, l.air)) * (1 - ease(0.9, 1, l.air) * 0.4)
      : roll * ease(0.62, 1, l.stood) - roll * 0.27 * (1 - ease(0, 0.12, l.stood)) * min(1, n.walk * 2);
    const y = wrap(l.face - this.yaw), q = turnOf(x * flat, y), at = vec(0, R.y, 0);
    if (x > 0) at.set(0, R.y, -toe).applyQuaternion(q).add(vec(0, 0, toe).applyQuaternion(turnOf(0, y)));
    at.add(p);
    at.y += l.lift;
    if (l.hock < 0) return { at, q };
    const up = vec().subVectors(this.rest[l.hock], R), H = this.at[l.hip], long = up.length();
    const tilt = vec((H.x - at.x) * 0.5, 0, H.z - at.z).multiplyScalar(lean / max(0.4, H.y));
    return { at, q, hock: vec(up.x + tilt.x * long, up.y, up.z + tilt.z * long * 1.6).setLength(long).add(at) };
  }
}

/** The staves of a bell, called `skirt_1` and on, at so many degrees: each opens outwards by what `lift` says. */
function openBell(b: Beast, first: number, lift: (side: number, front: number) => number): void {
  for (let k = 0; b.has(`skirt_${k + 1}`); k++) {
    const a = (first + k * 72) * (PI / 180), side = sin(a), front = cos(a);
    b.bones[b.bone(`skirt_${k + 1}`)].quaternion.setFromAxisAngle(vec(front, 0, -side), -lift(side, front));
  }
}

// ---- minds and paints ---------------------------------------------------------------------------------------------------------------
const MINDS: Record<string, (b: Beast) => Mind> = {};
const PAINT: Record<string, Paint> = {};

/**
 * Gate alloy. It shimmers green and copper when you look along it, it is rubbed bare on its edges, and its lines of light lie in grooves.
 * The film in the head shows rings where the bead is: `uMore.xy` is the place of the bead, `uMore.z` how strongly it speaks.
 */
const ALLOY: Paint = {
  colour: /* glsl */ `
if (part == 0) {
  float along = 1. - facing();
  vec3 film = .5 + .5 * cos(6.283 * (vec3(.02, .30, .62) + along * .95 + cloud3(vObj * 2.1) * .8));
  film = mix(vec3(dot(film, vec3(.33))), film, .62);
  diffuseColor.rgb *= mix(vec3(1.), .5 + film * 1.1, .2 + .5 * along);
  if (vOwn.z > .01) {
    float nick = blur3(vObj * 38.) - .5, rub = blur3(vObj * vec3(90., 14., 90.)), edge = metres(vOwn.y, vOwn.y < .5 ? 0. : 1.);
    diffuseColor.rgb = mix(
      diffuseColor.rgb, vec3(.40, .215, .125) * (.75 + .5 * rub), smoothstep(.011, .003, edge + nick * .012) * .75 * (.5 + .5 * fine(.01))
    );
    diffuseColor.rgb *= .9 + .2 * rub;
    diffuseColor.rgb *= 1. - .55 * smoothstep(.0032, .0012, abs(edge - .026)) * fine(.004);
    if (vOwn.w > .02) diffuseColor.rgb *= 1. - .88 * smoothstep(.0205, .0125, metres(vOwn.y, vOwn.w));
  }
  float dust = smoothstep(.35, .95, normalize(vObjN).y + .35 * (cloud3(vObj * 9.) - .5)) * (.35 + .5 * cloud3(vObj * 3.3 + 3.));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.115, .118, .105), dust * .62); gRough = mix(gRough, 1., dust);
}
if (part == 6) {
  vec2 q = vOwn.xy * 2. - 1.; float r = length(q), d = length(q - uMore.xy), wave = .5 + .5 * sin(d * 21. - uGlow.w * (2.2 + 5. * uMore.z));
  float ring = pow(wave, 5.) * exp(-d * 1.5) * (.4 + uMore.z), rim = smoothstep(.72, 1., r);
  diffuseColor = vec4(uLine * .12, (.10 + .30 * ring + .34 * rim) * uGlow.x);
}`,
  shape: /* glsl */ `
if (part == 0) {
  roughnessFactor = clamp(gRough * .95, .34, 1.);
  float cut = 0.;
  if (vOwn.z > .01) cut = .0022 * smoothstep(.0036, .0008, abs(metres(vOwn.y, vOwn.y < .5 ? 0. : 1.) - .026)) * fine(.005);
  if (vOwn.w > .02) cut += .006 * smoothstep(.0205, .008, metres(vOwn.y, vOwn.w)) * fine(.016);
  normal = bumped(normal, -cut);
}
if (part == 6) { roughnessFactor = .08; metalnessFactor = 0.; }`,
  glow: /* glsl */ `
if (part == 6) {
  vec2 q = vOwn.xy * 2. - 1.; float d = length(q - uMore.xy), wave = .5 + .5 * sin(d * 21. - uGlow.w * (2.2 + 5. * uMore.z));
  totalEmissiveRadiance = uLine * (.5 + 1.8 * pow(wave, 5.) * exp(-d * 1.5) * (.5 + uMore.z));
}`,
};

/** A Custodian: slow, exact and heavy. It never makes a movement it does not need, and it does not hurry for anybody. */
MINDS.custodian = b => {
  // how it stands when it has nothing to do, measures somebody, lifts the hammer, swings it round, works, and stops
  const READY: Pose = {
    arm_r: [-0.35, 0, -0.78], fore_r: [-2.3, 0, 0.25], maul: [0.3, PI, 0], arm_l: [-1.12, 0, 0.12], fore_l: [-0.42, 0, 0],
    hand_l: [-0.35, 0, 0]
  };
  const HIGH: Pose = {
    arm_r: [-2.5, 0, -0.38], fore_r: [-0.9, 0, 0], maul: [-0.35, PI, 0], arm_l: [-0.95, 0, 0.55], fore_l: [-0.7, 0, 0],
    waist: [-0.12, 0, 0], chest: [-0.24, -0.3, 0], ring: [0.3, 0, 0]
  };
  const DOWN: Pose = {
    arm_r: [-1.1, 0, 0.1], fore_r: [-0.2, 0, 0], maul: [-0.9, PI, 0], arm_l: [0.5, 0, 0.4], fore_l: [-0.5, 0, 0], waist: [0.3, 0, 0],
    chest: [0.42, 0.3, 0], ring: [-0.5, 0, 0]
  };
  const ROUND: Pose = {
    arm_r: [-0.35, 0, -1.22], fore_r: [-0.2, 0, -0.1], maul: [0, 0, 0], arm_l: [0.2, 0, 0.75], fore_l: [-0.35, 0, 0], chest: [0.12, 0, 0]
  };
  const BUSY: Pose = { arm_l: [-0.95, 0, -0.1], fore_l: [-0.75, 0, 0], hand_l: [0.35, 0, 0], chest: [0.2, 0.1, 0], ring: [0.25, 0, 0] };
  const DARK: Pose = {
    waist: [0.42, 0, 0.03], chest: [0.4, 0.1, -0.06], ring: [0.55, 0.15, 0.1], arm_l: [-0.6, 0, 0.16], fore_l: [-0.42, 0, 0],
    hand_l: [0.4, 0, 0], arm_r: [-0.7, 0, -0.1], fore_r: [-0.35, 0, 0], maul: [0.2, 0, 0]
  };
  const yaw = new Spring(0.7, 0.9), pitch = new Spring(0.9, 0.9), waist = new Spring(0.45, 0.85), low = new Spring(0.9, 0.8);
  const hang = new Spring(0.75, 0.35), wide = new Spring(0.8, 0.4), cog = new Spring(0.9, 0.55), thud = new Spring(3.2, 0.35);
  const backX = new Spring(1.6, 0.4), backZ = new Spring(1.6, 0.4), beadX = new Spring(1.4, 0.6), beadY = new Spring(1.4, 0.6);
  const skirtX = new Spring(0.95, 0.3), skirtZ = new Spring(0.95, 0.3), flare = new Spring(1.8, 0.3);
  const [arm, fore, maul] = ['arm_r', 'fore_r', 'maul'].map(s => b.bone(s)), film = b.light.uMore.value;
  let notch = 0, next = 3, gyro = 0;
  return {
    eye: 'ring', blow: 2.3, fall: 2.9, rise: 3.4, weapon: { how: 'blow', color: '#8ff0e2', after: 1.27 },
    gait: {
      legs: [{ hip: 'thigh_l', knee: 'shin_l', foot: 'foot_l', turn: 0 }, { hip: 'thigh_r', knee: 'shin_r', foot: 'foot_r', turn: 0.5 }],
      stride: 1.62, pace: 1.4, air: 0.42, high: 0.15, slow: 2.1, roll: 0.24, toe: 0.24, near: 0.1,
    },
    move(n) {
      const { dt, t, strike: s } = n, breath = sin(t * 0.9), fall = ease(0, 1, n.down), sweep = n.blow % 3 === 2;
      if (n.struck) { backX.speed -= 1.7 * n.hurt; backZ.speed += 1.1 * n.side; flare.speed += 2.2; }
      const hx = backX.to(0, dt), hz = backZ.to(0, dt);
      for (const l of b.legs) if (l.since < dt * 1.01 && n.walk > 0.2) { thud.speed -= 0.5; flare.speed += 0.5; }
      // a blow: the hammer goes up, waits, and comes down; or it goes once all the way round
      const over = s >= 0 && !sweep, up = over ? hill(0.02, 0.38, 0.47, 0.55, s) : 0, hits = over ? hill(0.48, 0.555, 0.74, 0.99, s) : 0;
      const around = s >= 0 && sweep, out = around ? hill(0.04, 0.3, 0.78, 1, s) : 0,
        spin = around ? -0.75 * hill(0.05, 0.3, 0.34, 0.42, s) + TAU * ease(0.34, 0.8, s) : 0;
      if (over && s > 0.555 && s - dt / 2.3 <= 0.555) { thud.speed -= 2.4; flare.speed += 5; }
      const down = thud.to(0, dt), open = flare.to(0, dt);

      // the wheel in its head moves on by exactly one fifth, now and then
      next -= dt;
      if (next < 0) { notch++; next = 2.4 + luck(floor(t)) * 5; }
      const turned = cog.to(notch * (TAU / 5), dt), awake = 1 - fall;
      const want = clamp(n.yaw, -2.6, 2.6) * n.keen * awake, y = yaw.to(want, dt),
        p = pitch.to(clamp(n.pitch, -0.6, 0.7) * n.keen * awake, dt);
      const w = waist.to(want * 0.6 * (1 - n.walk * 0.6), dt), guard = n.aim * awake;

      // the body over its feet
      const [L, R] = b.legs, sway = n.leanX * 0.6, ahead = n.leanZ * 0.45;
      L.shift.set(0.06 * guard + 0.05 * hits, 0, 0.14 * guard + 0.22 * fall + 0.1 * hits);
      R.shift.set(-0.06 * guard, 0, -0.13 * guard - 0.22 * fall);
      const sink = low.to(0.04 * guard + 0.13 * up + 0.4 * hits + 0.1 * out, dt) + 0.47 * fall;
      b.shift('hips', sway + hz * 0.06, -0.03 - 0.1 * n.walk - sink + down * 0.05 + 0.006 * breath, ahead + hx * 0.05 - 0.08 * hits);
      b.turn('hips', 0.04 * n.walk, w * 0.2, -sway * 0.3);
      b.pose([READY, guard], [BUSY, n.work * awake], [HIGH, up], [DOWN, hits], [ROUND, out], [DARK, fall]);
      b.turn('waist', 0.03 * n.walk + hx * 0.12, w * 0.5 + spin + 0.12 * n.vx, sway * 0.35 + hz * 0.12);
      b.turn('chest', 0.02 * breath + hx * 0.1, w * 0.3 + 0.1 * guard, sway * 0.3 + hz * 0.1);
      b.turn('ring', p * 0.7, y - w - spin * (1 - ease(0.7, 0.8, s)) * 0.12, 0.1 * hz);
      b.turn('wheel', 0, 0, turned);
      gyro += dt * mix(0.55, 1.9, guard) * awake + dt * 5 * n.hurt;
      b.turn('gyro', 0.35 * sin(t * 0.21) + 0.5 * fall, gyro, 0);
      const px = beadX.to(clamp(y * 0.05 + 0.02 * drift(t * 0.7, n.seed * 9), -0.055, 0.055) * awake, dt);
      const py = beadY.to(-p * 0.05 * awake + 0.012 * sin(t * 1.1) - 0.1 * fall, dt);
      b.shift('bead', px, py, 0.01 * sin(t * 0.8));
      film.set(
        (px * cos(turned) + py * sin(turned)) / 0.16, (py * cos(turned) - px * sin(turned)) / 0.16,
        clamp(n.hurt + n.talk * (0.5 + 0.5 * sin(t * 9)) + hits), 0
      );

      // the hammer hangs, comes late, and swings on; the other hand keeps the balance
      const swing = clamp(n.leanX * 2, -0.4, 0.4) * n.walk, idle = 1 - max(guard, up, hits, out, fall),
        h = hang.to(-swing - n.vz * 0.05 + hx * 0.3, dt);
      b.turn('arm_r', h * idle, 0, (-0.04 + wide.to(n.turning * 0.12 + 0.03 * sin(t * 0.7), dt)) * idle);
      b.turn('fore_r', (-0.1 + h * 0.3) * idle, 0, 0);
      b.turn('arm_l', (swing * 0.8 - 0.4 * n.talk) * idle, 0, 0.04 * idle);
      b.turn('fore_l', (-0.18 + swing * 0.3 - 0.5 * n.talk) * idle - 0.25 * n.work * (0.5 + 0.5 * sin(t * 2.4)), 0, 0);
      b.turn('hand_l', -0.08 * idle, 0.2 * sin(t * 0.6) * awake, 0);
      for (let k = 1; k <= 3; k++) { // three fingers: spread to measure, curled at rest, slack when it is off
        const curl = 0.16 + 0.12 * ease(0.6, 1, sin(t * 0.8 + k * 1.3)) + 0.4 * hits + 0.25 * fall - 0.12 * guard, side = [-1, 1, 0][k - 1],
          thumb = k === 3 ? -1 : 1;
        b.turn(`finger_${k}`, curl * thumb * 0.7, 0, side * (0.06 + 0.22 * guard));
        b.turn(`tip_${k}`, curl * thumb * 1.1 + 0.2 * n.talk * sin(t * 2 + k), 0, 0);
      }

      // the bell swings with the legs, and rings when something lands
      const kx = skirtX.to(-n.vz * 0.05 - n.leanZ * 0.3, dt), kz = skirtZ.to(-n.vx * 0.05 + sway * 0.7 + n.turning * 0.05, dt);
      b.walkOn('hips');
      openBell(b, 36, (side, front) => {
        const knee = vec(0, -1, 0).applyQuaternion(b.q[b.legs[side > 0 ? 0 : 1].hip]),
          push = max(0, knee.z * front + knee.x * side * 0.6) * 0.75 * abs(side) ** 0.3;
        return max(-0.1, push + 0.12 * open + 0.02 * breath + 0.1 * fall - kx * front + kz * side);
      });
      if (hits > 0.01) { // the hammer really lands: its face flat on the ground, a step ahead
        b.settle();
        const to = b.toOwn(b.toScene(vec(-0.32, 0, 1.28)).setY(b.groundAt(b.toScene(vec(-0.32, 0, 1.28)))));
        to.y += 0.5;
        const k = ease(0.35, 1, hits);
        b.reach(arm, fore, maul, vec().copy(to).add(vec(0, 0.14 * (1 - k), 0)), vec(-1, 0.4, -0.5), k);
        b.aimBone(maul, turnOf(-PI / 2, 0, 0).multiply(turnOf(0, PI, 0)), k);
      }
    },
  };
};
PAINT.custodian = ALLOY;

/** Vesper: the same machine, the size of a child, and curious. It taps things, and listens to how they sound. */
MINDS.vesper = b => {
  const AIM: Pose = { arm_l: [-1.36, 0, -0.1], fore_l: [-0.14, 0, 0], hand_l: [0.02, 0, 0], arm_r: [-0.5, 0, -0.35], fore_r: [-1.5, 0, 0] };
  const TAP: Pose = { arm_r: [-0.7, 0, -0.5], fore_r: [-1.95, 0.5, 0.5], maul: [0, 0.9, 0] };
  const BUSY: Pose = {
    arm_r: [-0.95, 0, 0.12], fore_r: [-0.75, 0, 0], maul: [-0.8, PI, 0], arm_l: [-1.05, 0, -0.2], fore_l: [-0.5, 0, 0], hand_l: [0.3, 0, 0],
    body: [0.42, 0, 0], ring: [-0.05, 0, 0]
  };
  const SWING: Pose = { arm_r: [-2.3, 0, -0.3], fore_r: [-0.7, 0, 0], maul: [0, PI, 0] };
  const OFF: Pose = {
    arm_l: [-1.2, 0, 0.3], fore_l: [-0.5, 0, 0], hand_l: [0.3, 0, 0], arm_r: [-0.5, 0, 0.1], fore_r: [-0.5, 0, 0], ring: [0.3, 0.2, -0.25]
  };
  const yaw = new Spring(2.1, 0.65), pitch = new Spring(2.1, 0.65), tilt = new Spring(1.5, 0.42), lean = new Spring(1.3, 0.6),
    low = new Spring(2, 0.55);
  const cog = new Spring(1.1, 0.2), flare = new Spring(3.2, 0.2), beadX = new Spring(3, 0.5), beadY = new Spring(3, 0.5),
    backX = new Spring(2.6, 0.35), backZ = new Spring(2.6, 0.35);
  const film = b.light.uMore.value;
  let blink = 2, tapIn = 3, tap = -1, tiltIn = 1, tiltTo = 0, notch = 0, ripple = 0, gyro = 0;
  return {
    eye: 'ring', blow: 0.44, fall: 1.7, rise: 1.9,
    gait: {
      legs: [{ hip: 'thigh_l', knee: 'shin_l', foot: 'foot_l', turn: 0 }, { hip: 'thigh_r', knee: 'shin_r', foot: 'foot_r', turn: 0.5 }],
      stride: 0.5, pace: 1.1, air: 0.46, high: 0.06, slow: 0.85, roll: 0.3, toe: 0.08, near: 0.035,
    },
    move(n) {
      const { dt, t, strike: s } = n, sit = ease(0, 0.4, n.down), over = ease(0.3, 0.75, n.down), awake = 1 - sit, breath = sin(t * 1.5);
      if (n.struck) { backX.speed -= 2.2 * n.hurt; backZ.speed += 1.6 * n.side; cog.speed += 26 * n.side; flare.speed += 5; }
      const hx = backX.to(0, dt), hz = backZ.to(0, dt);
      for (const l of b.legs) if (l.since < dt * 1.01 && n.walk > 0.2) flare.speed += 0.9;

      // now and then, with nothing else to do, it knocks on its own shell and listens
      const calm = n.walk < 0.1 && n.aim < 0.1 && n.work < 0.1 && n.talk < 0.1 && sit < 0.01 && n.nod < 0 && s < 0;
      if (calm && (tapIn -= dt) < 0) { tap = 0; tapIn = 5 + luck(floor(t * 3)) * 7; }
      if (tap >= 0) {
        const was = tap;
        tap += dt / 1.5;
        for (const k of [0.38, 0.62]) if (was < k && tap >= k) {
          flare.speed += 3.2;
          ripple = 1;
          tiltTo = 0.34;
          tiltIn = 2.2;
        } if (tap >= 1) tap = -1;
      }
      const knock = tap < 0 ? 0 : hill(0, 0.24, 0.72, 1, tap),
        beat = tap < 0 ? 0 : max(hill(0.3, 0.38, 0.38, 0.5, tap), hill(0.54, 0.62, 0.62, 0.74, tap));
      const work = t * 1.35, hammering = n.work * awake, down = hammering * hill(0.42, 0.55, 0.55, 0.8, fract(work)),
        listens = fract(work / 5) > 0.75 ? 1 : 0;
      if (hammering > 0.5 && fract(work) >= 0.55 && fract(work - dt * 1.35) < 0.55) { flare.speed += 1.6; ripple = max(ripple, 0.6); }
      ripple = max(0, ripple - dt * 0.9);

      // the head: quick, tilted when it wonders about something
      tiltIn -= dt;
      if (tiltIn < 0) {
        tiltTo = (luck(floor(t * 5)) - 0.5) * 0.75;
        tiltIn = 1.2 + luck(floor(t * 5) + 0.5) * 3.2;
        if (luck(floor(t * 7)) < 0.3) notch++;
      }
      blink -= dt;
      if (blink < -0.17) blink = 1.4 + luck(floor(t * 11)) * 4;
      const lid = blink < 0 ? 0.12 + 0.88 * abs(blink + 0.085) / 0.085 : 1, keen = n.keen * awake;
      const nod = n.nod < 0 ? 0 : sin(n.nod * TAU * 2) * (1 - n.nod), shake = n.no < 0 ? 0 : sin(n.no * TAU * 2) * (1 - n.no),
        hop = n.nod < 0 ? 0 : max(0, sin(n.nod * PI * 2.5)) * (1 - n.nod);
      const y = yaw.to(clamp(n.yaw, -1.9, 1.9) * keen, dt), p = pitch.to(clamp(n.pitch, -0.7, 0.7) * keen, dt),
        curious = lean.to(keen * 0.09 * (1 - n.walk) + 0.05 * n.walk, dt);
      const tilted = tilt.to((tiltTo * (1 - 0.5 * n.walk) + 0.3 * listens * hammering) * awake, dt),
        turned = cog.to(notch * (TAU / 5) + 0.9 * shake, dt);

      // it waddles, and it bounces a little
      const sway = n.leanX * 0.7, sink = low.to(0.012 * breath + 0.02 * n.aim + 0.055 * hammering + 0.012 * down, dt);
      b.shift(
        'hips', sway + hz * 0.05 + 0.2 * over,
        -0.012 - 0.05 * n.walk - sink - 0.1 * sit * (1 - over) - 0.135 * over + 0.05 * hop + 0.012 * n.walk * abs(sin(n.leanX * 14)),
        n.leanZ * 0.5 + hx * 0.05
      );
      const rock = n.down > 0.7 ? 0.09 * exp(-(n.fell - 1.2) * 1.8) * sin((n.fell - 1.2) * 9) : 0;
      b.turn('hips', 0.06 * n.walk, 0, -sway * 1.5 + hz * 0.25 - (1.5 + rock) * over);
      b.pose(
        [AIM, n.aim * awake], [TAP, knock], [BUSY, hammering], [SWING, s >= 0 && n.way !== 'shoot' ? hill(0, 0.35, 0.45, 0.62, s) : 0],
        [OFF, sit]
      );
      b.turn(
        'body', curious + hx * 0.3 + 0.03 * n.talk * sin(t * 3.1), y * 0.35 * (1 - n.walk * 0.5),
        -sway * 1.2 + hz * 0.3 + 0.03 * n.talk * sin(t * 2.3)
      );
      b.turn('ring', p * 0.8 - curious * 0.6 + 0.3 * nod + 0.06 * down, y * 0.65, tilted + sway * 1.3);
      b.turn('wheel', 0, 0, turned);
      gyro += dt * (0.9 + 1.6 * n.aim + 2.2 * n.talk + 9 * n.hurt) * awake;
      b.turn('gyro', 0.3 * sin(t * 0.33) + 0.5 * sit, gyro, 0);
      const px = beadX.to((clamp(y * 0.035, -0.045, 0.045) + 0.012 * drift(t * 1.3, n.seed * 9)) * awake, dt);
      const py = beadY.to(clamp(-p * 0.05 + 0.02 * nod, -0.045, 0.045) * awake - 0.075 * over, dt),
        voice = n.talk * (0.35 + 0.65 * max(0, sin(t * 11) * 0.6 + sin(t * 7.3) * 0.5));
      b.shift('bead', px, py, 0.01);
      b.swell('bead', 1 + 0.25 * voice, lid * (1 + 0.35 * voice), 1);
      film.set(
        (px * cos(turned) + py * sin(turned)) / 0.115, (py * cos(turned) - px * sin(turned)) / 0.115, clamp(n.hurt + voice + ripple), 0
      );

      // arms: one swings against the legs, the hammer hangs behind it
      const idle = 1 - max(n.aim, knock, hammering, sit), swing = clamp(n.leanX * 9, -0.5, 0.5) * n.walk,
        kick = s >= 0 && n.way === 'shoot' ? hill(0, 0.12, 0.15, 0.9, s) : 0;
      b.turn(
        'arm_l', (swing - 0.12 - 0.5 * n.talk * (0.6 + 0.4 * sin(t * 2.7))) * idle - 0.16 * kick, 0,
        (0.1 + 0.05 * breath + 0.2 * hop) * idle
      );
      b.turn('fore_l', (-0.3 - 0.7 * n.talk * (0.6 + 0.4 * sin(t * 3.7 + 1))) * idle - 0.3 * kick, 0, 0);
      b.turn('arm_r', (-swing * 0.7 - 0.08) * idle + 0.35 * beat * knock + 0.75 * down, 0, -(0.1 + 0.2 * hop) * idle + 0.32 * beat);
      b.turn('fore_r', (-0.25 - swing * 0.3) * idle + 0.5 * down, 0, 0);
      const grips = n.aim, open = 0.25 + 0.25 * n.talk * sin(t * 4);
      for (let k = 1; k <= 3; k++) {
        const thumb = k === 3 ? -1 : 1, curl = mix(0.28 + 0.1 * sin(t * 1.1 + k), 0.95, grips) - open * 0.4 * (1 - grips);
        b.turn(`finger_${k}`, curl * thumb * 0.8, 0, [-1, 1, 0][k - 1] * 0.12 * (1 - grips));
        b.turn(`tip_${k}`, curl * thumb * 1.2, 0, 0);
      }
      b.walkOn('hips', { hold: 1 - over });
      const ring = flare.to(0, dt);
      openBell(
        b, 0,
        (side, front) => 0.03 + 0.035 * ring + 0.02 * breath + 0.12 * n.walk * max(0, sin(n.leanX * 16)
          * side) - hx * 0.4 * front + 0.16 * sit * (1 - over)
      );
    },
  };
};
PAINT.vesper = ALLOY;

/** Enamel on steel. Parts with `more` are painted: the paint chips, first along the edges, and rusts where it did. */
const ENAMEL = {
  head: /* glsl */ `
/* x: bare metal, y: the brown rim of a chip, z: how deep into the bare patch */
vec3 chips() {
  float edge = metres(vOwn.x, vOwn.x < .5 ? 0. : 1.);
  if (vOwn.w < .9 && vOwn.w > .7) edge = min(edge, metres(vOwn.y, vOwn.y < .5 ? 0. : 1.)); if (vOwn.w < .7) edge = 1.;
  float worn = cloud3(vObj * 9.) * .60 + blur3(vObj * 41.) * .28 + blur3(vObj * 113.) * .12, k = worn
    - (.66 - .25 * exp(-edge * 48.) - .05 * smoothstep(.5, .1, vObj.y));
  return vec3(smoothstep(0., .03, k), smoothstep(-.10, .01, k), smoothstep(.03, .12, k));
}
void enamel(vec3 k) {
  vec3 rust = mix(vec3(.13, .046, .018), vec3(.29, .115, .042), blur3(vObj * 57.));
  float run = cloud3(vec3(vObj.x * 34., vObj.y * 3.2, vObj.z * 34.)), grime = smoothstep(.45, .8, run) * .34;
  gAlbedo = mix(gAlbedo, gAlbedo * vec3(.56, .43, .32), max(k.y * .7, grime));
  gAlbedo = mix(gAlbedo, mix(rust, vec3(.10, .105, .11), k.z), k.x); gRough = mix(gRough * .62, .8, k.x); gMetal = mix(0., .75, k.x * k.z);
}`,
};
/**
 * `uMore.x`: how narrow the pupil is, `uMore.y`: how loudly it is speaking, `uMore.z`: how far away it is looking, `uMore.w`: the red
 * line.
 */
PAINT.sentry = {
  head: ENAMEL.head,
  colour: /* glsl */ `
if (part == 0 && vOwn.w > .5) {
  if (vOwn.w < .9) {
    float band = vObj.y * 1.2 + abs(vObj.x) * 1.1;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.27, .040, .024), smoothstep(1.375, 1.383, band) * smoothstep(1.51, 1.502, band));
  }
  if (vOwn.z < .06) diffuseColor.rgb = mix(
    diffuseColor.rgb, vec3(.022, .021, .020), smoothstep(.46, .5, abs(fract(vOwn.y * 7.) - .5) * 2.) * .9
  );
  gAlbedo = diffuseColor.rgb; enamel(chips()); diffuseColor.rgb = gAlbedo;
}
if (part == 3) diffuseColor.rgb = vec3(.006, .010, .009);`,
  shape: /* glsl */ `
if (part == 0 && vOwn.w > .5) { vec3 k = chips(); normal = bumped(normal, .0022 * (1. - k.x) * fine(.012)); }
if (part == 0) { roughnessFactor = gRough; metalnessFactor = gMetal; }
if (part == 3) { roughnessFactor = .07; metalnessFactor = 0.; }`,
  glow: /* glsl */ `
if (part == 3) { /* the eye: rings of old glass, and a pupil that narrows */
  float r = length(vOwn.xy * 2. - 1.), pupil = mix(.50, .24, uMore.x), rings = .5 + .5 * cos(r * 34.);
  float lit = 1.7 * smoothstep(pupil, pupil * .45, r) + .5 * smoothstep(.07, 0., abs(r - pupil - .09)) + .30 * rings
    * smoothstep(1., .45, r) + .05;
  totalEmissiveRadiance += uLine * lit * uGlow.x * (1. + .8 * uMore.y);
}
if (part == 5) { /* a light for every heart: two quick beats, and a pause */
  float beat = fract(uGlow.w * (.62 + vOwn.z * .55) + vOwn.z * 7.), on = exp(-beat * 9.) + .7 * exp(-max(0., beat - .22) * 11.)
    * step(.22, beat);
  totalEmissiveRadiance += vec3(.30, 1., .50) * (.10 + 1.7 * on) * uGlow.x;
}
if (part == 7) { /* the red line: dust drifts through it */
  float dust = .55 + .45 * blur3(vec3(vOwn.x * uMore.z * 9., uGlow.w * .8, 3.)), spot = step(.8, vOwn.z);
  float a = mix(dust * .62, 1. - smoothstep(.2, 1., length(vOwn.xy * 2. - 1.)), spot) * uMore.w;
  diffuseColor = vec4(0., 0., 0., clamp(a, 0., 1.)); totalEmissiveRadiance = vec3(1.7, .13, .06);
}`,
};
/** A door sentry: a motor, a gear with play in it, and a question. It is polite until it is not. */
MINDS.sentry = b => {
  const green = new THREE.Color('#74ffa2'), amber = new THREE.Color('#ffc65a'), red = new THREE.Color('#ff3a26'), hue = b.light.uLine.value,
    more = b.light.uMore.value;
  const play = new Spring(2.6, 0.22), eyeYaw = new Spring(2.8, 0.75), eyePitch = new Spring(2.4, 0.75), gun = new Spring(1.1, 0.7),
    out = new Spring(1.5, 0.8), low = new Spring(1.4, 0.6);
  const kick = [new Spring(3.4, 0.85), new Spring(3.4, 0.85)], jolt = new Spring(3.2, 0.25), tiltX = new Spring(2, 0.3),
    tiltZ = new Spring(2, 0.3), bobX = new Spring(0.75, 0.16), bobZ = new Spring(0.75, 0.16);
  const flying = b.rest.map((p, i) => ({ i, p })).filter(({ i }) => b.bones[i].name.startsWith('stone')).map(
    ({ p }) => ({ a: atan2(p.x, p.z), r: hypot(p.x, p.z), y: p.y })
  );
  let heading = 0, goal = 0, running = 0, blink = 3, lids = 1, fired = -1, spin = 0;
  return {
    eye: 'eye', blow: 0.46, fall: 1.5, rise: 2.4, weapon: { how: 'bolt', color: '#ff5236', after: 0.04 },
    gait: {
      legs: [1, 2, 3].map(k => ({ hip: `thigh_${k}`, knee: `shin_${k}`, foot: `foot_${k}`, turn: (k * 2 / 3) % 1 })),
      stride: 0.6, pace: 1.1, air: 0.3, high: 0.09, slow: 1.4, near: 0.14,
    },
    move(n) {
      const { dt, t } = n, fall = ease(0, 1, n.down), awake = 1 - fall, aim = n.aim * awake;
      if (n.struck) { tiltX.speed -= 1.5 * n.hurt; tiltZ.speed += 1.3 * n.side; jolt.speed -= 1; play.speed += 3 * n.side; }
      for (const l of b.legs) if (l.since < dt * 1.01) jolt.speed -= 0.35;

      // the turntable: a motor with one speed. It starts and stops with a jerk, and only when it is really needed
      const want = clamp(n.yaw * (b.look ? 1 : 1.5), -PI, PI) * awake;
      if (abs(want - heading) > (aim > 0.5 ? 0.05 : 0.22)) goal = want;
      const gap = goal - heading, rate = abs(gap) < 0.01 ? 0 : clamp(gap * 9, -1, 1) * mix(1.15, 2.4, aim);
      if (abs(rate - running) > 0.7) play.speed -= (rate - running) * 0.55;
      running = rate * awake;
      heading += running * dt;
      const loose = play.to(0, dt), hum = 0.0016 * sin(t * 61) * (0.4 + min(1, abs(running)));

      // a shot: one barrel at a time
      if (n.strike >= 0 && fired !== n.blow) { fired = n.blow; kick[n.blow % 2].speed -= 5.2; tiltX.speed -= 0.75; jolt.speed -= 0.5; }
      if (n.strike < 0) fired = -1;
      const back = kick.map(k => max(-0.17, k.to(0, dt))), hx = tiltX.to(0, dt), hz = tiltZ.to(0, dt), down = jolt.to(0, dt),
        ready = out.to(aim, dt), sink = low.to(0.07 * aim, dt);
      b.shift('hips', n.leanX * 0.6 + hz * 0.03, -sink - 0.05 * n.walk - 0.31 * fall + down * 0.05 + hum, n.leanZ * 0.6 + hx * 0.05);
      b.turn('hips', hx * 0.2 + 0.17 * fall, 0, hz * 0.2 - n.leanX * 0.12 - 0.12 * fall);
      b.turn('turn', 0, heading + loose * 0.05, 0);
      const up = gun.to((clamp(n.pitch, -0.5, 0.35) * aim + 0.13 * (1 - aim)) * awake + 0.42 * fall, dt);
      b.turn('gun', up + hx * 0.12, 0, 0);
      for (const k of [0, 1]) b.shift(`barrel_${k + 1}`, 0, 0, -0.17 * (1 - ready) + back[k]);

      // the eye goes first, and the rest of it follows
      const y = eyeYaw.to(clamp(wrap(n.yaw - heading), -0.75, 0.75) * n.keen * awake, dt),
        p = eyePitch.to((clamp(n.pitch, -0.6, 0.6) * n.keen + 0.04 * drift(t * 1.3, n.seed * 8)) * awake + 0.3 * fall, dt);
      b.turn('eye', p, y - loose * 0.03, 0.05 * hz + 0.09 * n.talk * sin(t * 1.7) - 0.14 * fall);
      blink -= dt;
      if (blink < -0.2) blink = 2 + luck(floor(t * 5)) * 5;
      const open = (blink < 0 ? abs(blink + 0.1) / 0.1 : 1) * (1 - 0.8 * ease(0.2, 0.9, n.hurt)) * mix(1, 0.24, aim) * (1 - fall);
      lids += (open - lids) * (1 - exp(-dt * 26));
      b.turn('lid_up', -1.2 * lids, 0, 0);
      b.turn('lid_low', 0.76 * lids, 0, 0);
      const click = n.talk * step(0.35, luck(floor(t * 11))) * (0.5 + 0.5 * sin(t * 40));
      if (aim < 0.5) hue.lerpColors(green, amber, aim * 2); else hue.lerpColors(amber, red, aim * 2 - 1);
      more.set(max(aim, 0.6 * click), click, n.far, ease(0.55, 0.95, aim) * n.light);
      b.swell('beam', 1, 1, max(0.3, n.far));

      // the plumb bob: it says which way is down, and when it is angry it says that down is where you are
      const lean = 0.95 * aim + 0.5 * max(0, n.strike), bx = bobX.to(-n.vz * 0.16 - cos(n.yaw) * lean + hx * 0.4, dt),
        bz = bobZ.to(n.vx * 0.16 + sin(n.yaw) * lean, dt);
      b.turn('bob', mix(bx, 1.05, fall), 0, mix(bz, 0.5, fall));

      // stones that have forgotten their weight, until it remembers for them
      spin += dt * mix(0.16, 0.75, aim) * awake;
      const held = n.down > 0 && awake < 1 && n.light < 0.98 && b.doing === 'die' ? max(0, 1 - (n.fell * 1.7) ** 2) : ease(0, 1.8, n.fell);
      flying.forEach((s, k) => {
        const a = s.a + spin * (0.8 + 0.5 * luck(k)) + 0.12 * sin(t * 0.7 + k), burst = 1 + 0.35 * max(0, -back[k % 2]) * 6,
          r = s.r * burst * mix(1.12, 1, held);
        const air = s.y + 0.05 * sin(t * (0.8 + 0.2 * k) + k * 2) + 0.16 * aim,
          y0 = 0.022 + (held < 1 && b.doing === 'die' ? 0.09 * max(0, sin(min(PI, max(0, n.fell - 0.62) * 9))) : 0);
        const i = b.bone(`stone_${k + 1}`);
        b.bones[i].position.set(sin(a) * r - n.vx * 0.2 * held, mix(y0, air, held), cos(a) * r - n.vz * 0.2 * held);
        b.turn(`stone_${k + 1}`, t * 0.3 * held + k, t * 0.4 * held + k * 2, k);
      });
      b.walkOn('hips');
    },
  };
};

/**
 * Soft skin that lets light through. `uMore.x`: where the light is on its way from the mouth (1) to the tail (0), `uMore.y`: how bright
 * it is, `uMore.z`: how well it has fed. On the mantle `vOwn.y` runs outwards.
 */
PAINT.leech = {
  bend: /* glsl */ `
if (aLife.y > .3 && aLife.y < .7) { /* feelers taste the air */
  float k = max(0., position.z - .84), when = uGlow.w * 2.3 + aLife.x * 40.;
  transformed.xy += vec2(sin(when), cos(when * 1.3 + 1.)) * k * k * 2.6;
}`,
  head: /* glsl */ `
float along() { return clamp((vObj.z + .8) / 1.6, 0., 1.); }
/* how brightly the light shines through at a point: a spark, what trails behind it, and what is left of the last meal */
float inner(float u) {
  float d = u - uMore.x;
  return uMore.y * (exp(-d * d * 420.) * 1.05 + step(0., d) * exp(-d * 7.) * .38) + uMore.z * (.24 + .12 * sin(u * 24. + uGlow.w * 1.7));
}
float folds(vec3 p) { return .0030 * pow(.5 + .5 * cos(p.z * 205. + 2.5 * blur3(p * 9.)), 2.) * step(vOwn.w, .3) + .0035 * blur3(p * 34.); }
float veins() {
  float v = abs(cloud3(vObj * vec3(17., 5., 9.) + 3.) - .5), w = abs(blur3(vObj * vec3(38., 9., 25.)) - .5);
  return smoothstep(.045, .0, v) + .5 * smoothstep(.05, .0, w); }`,
  colour: /* glsl */ `
if (part == 4) {
  float u = along(), back = smoothstep(.0, .55, vObjN.y),
    blot = smoothstep(.50, .60, cloud3(vObj * vec3(10., 10., 6.5)) + .10 * exp(-vObj.x * vObj.x * 90.));
  float freckle = smoothstep(.66, .74, blur3(vObj * 74.));
  if (vOwn.w < .3) {
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.175, .105, .185), blot * back * .78); diffuseColor.rgb *= 1. - .35 * freckle * back;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.16, .085, .21), exp(-vObj.x * vObj.x * 900.) * back * .5);
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.72, .55, .80), min(1., veins()) * .42);
}`,
  shape: /* glsl */ `
if (part == 4) {
  RELIEF(normal, folds, fine(.018)) roughnessFactor = .30 + .16 * blur3(vObj * 21.); metalnessFactor = 0.;
}`,
  glow: /* glsl */ `
if (part == 4) {
  float u = along(), lit = inner(u), gut = exp(-vObj.x * vObj.x * 260.), web = min(1., veins()), thin = vOwn.w > .8 ? 1. : 0., side = 1.
    - facing();
  float through = thin > .5 ? (.18 + .55 * web) * (1. - .6 * vOwn.y) : gut * .95 + web * .42 * exp(-vObj.x * vObj.x * 26.) + .10;
  if (vOwn.w > .3 && vOwn.w < .7) through = .25;
  totalEmissiveRadiance += uLine * lit * through * uGlow.x * .85 + diffuseColor.rgb * vec3(1., .72, .74) * (.10 + .20 * pow(side, 2.));
}
if (part == 5) {
  float lit = vOwn.w > .3 ? .35 + uGlow.z * 1.5 + .5 * uMore.z : inner(vOwn.z) * 1.05 + .04; totalEmissiveRadiance += uLine * lit * uGlow.x;
}`,
};
/** A power leech. It walks from sucker to sucker, and when it stands still the front of it searches the air: blind, and in no hurry. */
MINDS.leech = b => {
  const N = 9, LONG = 1.6, SEG = LONG / (N - 1), MID = 0.062, STRIDE = 1.1;
  const spine = Array.from({ length: N }, (_, k) => b.bone(`spine_${k}`)),
    rims = ['l', 'r'].map(s => spine.map((_, k) => b.bone(`rim_${s}_${k}`)));
  // two suckers: where they stand in the scene, how far they are through a step, and how high
  const feet = [-1, 1].map(s => ({ s, spot: vec(), from: vec(), air: -1, lift: 0, set: false }));
  const swayY = new Spring(0.42, 0.7), swayP = new Spring(0.5, 0.7), rear = new Spring(0.8, 0.6), squeeze = new Spring(1.7, 0.3),
    lunge = new Spring(3.2, 0.7), side = new Spring(1.4, 0.35), more = b.light.uMore.value;
  const P = spine.map(() => vec()), yaws = new Array<number>(N).fill(0);
  let phase = 0, taste = 0, tasteIn = 0, tasteP = 0, fed = 0, spark = 1.4, meal = 2;
  /** A curve that leaves the ground straight up at one end and comes straight down at the other, as long as the body. */
  const arch = (A: Vec, B: Vec, up: number, out: Vec[]): void => {
    const d = A.distanceTo(B), way = vec().subVectors(B, A).setY(0).normalize();
    let lo = 0, hi = 1.4;
    const at = (k: number, t: number): Vec => {
      const flat = clamp(1 - k / 0.5), c1 = vec().copy(A).addScaledVector(way, 0.33 * d * flat).add(vec(0, k, 0)),
        c2 = vec().copy(B).addScaledVector(way, -0.33 * d * flat).add(vec(0, k * up, 0)), s = 1 - t;
      return vec().addScaledVector(A, s ** 3).addScaledVector(c1, 3 * s * s * t).addScaledVector(c2, 3 * s * t * t).addScaledVector(B, t ** 3);
    };
    const line = (k: number): Vec[] => Array.from({ length: 17 }, (_, i) => at(k, i / 16)),
      size = (l: Vec[]): number => l.slice(1).reduce((n, p, i) => n + p.distanceTo(l[i]), 0);
    for (let i = 0; i < 7; i++) { const k = (lo + hi) / 2; if (size(line(k)) < LONG) lo = k; else hi = k; }
    const l = line((lo + hi) / 2), all = size(l);
    let seg = 0, gone = 0;
    for (let k = 0; k < N; k++) {
      const want = (k / (N - 1)) * all;
      while (seg < 15 && gone + l[seg].distanceTo(l[seg + 1]) < want) { gone += l[seg].distanceTo(l[seg + 1]); seg++; }
      out[k].lerpVectors(l[seg], l[seg + 1], clamp((want - gone) / Math.max(1e-5, l[seg].distanceTo(l[seg + 1]))));
    }
  };
  const loop = spine.map(() => vec());
  return {
    eye: `spine_${N - 1}`, blow: 1.15, fall: 1.3, rise: 1.8, weapon: { how: 'arc', color: '#6cc0ff', after: 0.36 },
    move(n) {
      const { dt, t, strike: s } = n, fall = ease(0, 1, n.down), awake = 1 - fall, w = n.walk * awake;
      if (n.struck) { squeeze.speed += 3.6 * n.hurt; side.speed += 2.4 * n.side; }
      const tight = squeeze.to(0, dt), bent = side.to(0, dt);

      // suckers: while one holds on, the other reaches
      const moving = n.speed > 0.05 && awake > 0.5, round = clamp(STRIDE / max(0.05, n.speed), 0.45, 2.4);
      if (moving || feet.some(f => f.air >= 0)) phase = fract(phase + dt / round);
      feet.forEach((f, i) => {
        const p = fract(phase + i * 0.5), rest = f.s < 0 ? -0.78 : 0.5, home = mix(rest, f.s * 0.5, w), spot = (lead: number): Vec => {
          const q = b.toScene(vec(n.vx * lead, 0, home + n.vz * lead));
          q.y = b.groundAt(q);
          return q;
        };
        const off = f.set ? b.toOwn(vec().copy(f.spot)).sub(vec(0, 0, home)).setY(0).length() : 9;
        if (off > 2.2) { f.spot.copy(spot(0)); f.set = true; f.air = -1; }
        if (f.air < 0 && p < 0.25 && (moving || off > 0.3)) { f.air = 0; f.from.copy(f.spot); }
        if (f.air >= 0) {
          const a = p < 0.5 ? max(f.air, p / 0.5) : 1;
          f.air = a;
          f.spot.lerpVectors(f.from, spot((0.5 - min(0.5, p) + 0.25) * round), ease(0, 1, a));
          f.lift = 0.2 * sin(PI * a) * (f.s > 0 ? 1 : 0.55);
          if (a >= 1) { f.air = -1; f.lift = 0; }
        }
      });
      const [A, B] = feet.map(f => b.toOwn(vec().copy(f.spot)).add(vec(0, MID * 0.7 + f.lift, 0)));
      arch(A, B, feet[1].air >= 0 ? 0.55 : 1, loop);

      // standing still: most of it lies down, the front rises and feels about
      tasteIn -= dt;
      if (tasteIn < 0) {
        taste = (luck(floor(t * 3.3) + n.seed * 50) - 0.5) * 2.3;
        tasteP = luck(floor(t * 4.1) + n.seed * 70);
        tasteIn = 1.4 + luck(floor(t * 2.7)) * 2.6;
      }
      const aim = n.aim * awake, back = s < 0 ? 0 : hill(0.02, 0.24, 0.28, 0.36, s),
        bite = lunge.to(s < 0 ? 0 : hill(0.27, 0.35, 0.5, 0.95, s), dt),
        up = rear.to((0.35 + 0.22 * tasteP + 0.42 * aim + 0.3 * back) * awake, dt);
      const sure = max(aim, s < 0 ? 0 : 1), turn = swayY.to(mix(taste * 0.55, clamp(n.yaw, -1.5, 1.5) * n.keen, sure) * awake, dt),
        nose = swayP.to(mix(0.5 * (tasteP - 0.6), clamp(-n.pitch, -0.5, 0.5), sure), dt);
      const start = mix(0.62, 0.34, up), peak = 1.5 * up * (1 - 0.72 * bite), heading = atan2(-A.x * 0.4, 1);
      P[0].copy(A).setY(max(A.y, MID * 0.7));
      for (let k = 0; k < N; k++) {
        const u = k / (N - 1), rise = ease(start, start + 0.24, u) * (1 - ease(0.8, 1, u) * 0.9),
          limp = fall * 0.75 * sin(u * 5.2 + n.seed * 9);
        const yaw = heading + turn * ease(start - 0.15, 1, u) + 0.12 * sin(u * 5 - t * 1.1) * awake + limp + bent * (u - 0.4) * 0.7,
          pitch = peak * rise + nose * ease(0.8, 1, u) * awake;
        yaws[k] = yaw;
        if (k) P[k].copy(P[k - 1]).add(
          vec(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch)).multiplyScalar(SEG * (1 + 0.34 * bite - 0.3 * tight * awake))
        );
      }
      const go = ease(0, 1, w), lieLow = 1 - 0.42 * fall;
      for (let k = 0; k < N; k++) P[k].lerp(loop[k], go);

      // light: something small and blue goes in at the front and travels back
      spark -= dt * (0.34 + 0.25 * aim);
      if (spark < -0.35) { spark = 1.15; meal = 0.55 + 0.45 * luck(floor(t)); }
      if (s >= 0.36 && s - dt / 1.15 < 0.36) { fed = 1; spark = 1.05; meal = 1.6; }
      fed = max(0.12, fed - dt * 0.07);
      more.set(spark, meal * (0.75 + 0.5 * aim), fed * 0.8, 0);

      for (let k = 0; k < N; k++) {
        const u = k / (N - 1), i = spine[k], f = vec().subVectors(P[min(N - 1, k + 1)], P[max(0, k - 1)]).normalize();
        const hx = P[N - 1].x - P[0].x, hz = P[N - 1].z - P[0].z, yaw = mix(yaws[k], atan2(hx, hz), go), L = vec(cos(yaw), 0, -sin(yaw)),
          up2 = vec().crossVectors(f, L).normalize();
        L.crossVectors(up2, f).normalize();
        const bulge = 0.36 * exp(-(((u - spark) / 0.1) ** 2)) * min(1.2, meal), breath = 0.03 * sin(t * 1.3 - u * 3) * awake,
          squash = 1 + 0.35 * tight * awake;
        const bone = b.bones[i];
        bone.position.copy(P[k]);
        bone.position.y = max(bone.position.y, MID * 0.75 * lieLow);
        bone.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(L, up2, f));
        bone.scale.set((1 + 0.45 * bulge + breath) * squash * (1 + 0.1 * fall), (1 + bulge + breath) * squash * lieLow, 1);
        // the mantle ripples from front to back; it spreads when it threatens somebody
        const wave = (0.2 + 0.26 * w + 0.14 * aim) * awake, flat = P[k].y < 0.12 ? 1 : 0;
        rims.forEach((r, q) => {
          const way = q ? -1 : 1,
            a = 0.1 * flat + 0.34 * aim * ease(0.3, 0.8, u) - 0.12 * (1 - flat) + wave * sin(u * 9 + t * (2.2 + 5 * w + 2 * aim) + q * 0.9)
              - 0.45 * tight;
          b.bones[r[k]].quaternion.setFromAxisAngle(vec(0, 0, 1), way * max(a, flat ? -0.05 : -0.8));
        });
      }
      const open = 0.92 + 0.05 * sin(t * 2.1) + 0.3 * bite + 0.12 * aim + 0.1 * back - 0.2 * fall;
      b.swell('mouth', open, open, 1 + 0.25 * bite);
    },
  };
};

/** Shell that something grew by itself: pores, rings of growth, and light that gets in at the edges. */
const CHITIN = /* glsl */ `
float shellHeight(vec3 p) { return .0042 * blur3(p * 26.) - .0030 * smoothstep(.62, .78, blur3(p * 61.)); }
vec3 shellColour(vec3 c) {
  float blot = smoothstep(.46, .66, cloud3(vObj * 5.3 + vOwn.z * 9.)), dots = smoothstep(.64, .76, blur3(vObj * 61.));
  c = mix(c, c * vec3(.60, .47, .55), blot * .62); c *= 1. - .30 * dots * fine(.03);
  return mix(c, vec3(.075, .070, .052), smoothstep(.55, .0, vObj.y) * .18);
}`;
/** The wreck and whoever wears it. `uMore.x` flickers with one of its landing lights. */
PAINT.crab = {
  bend: /* glsl */ `
if (part == 4 && aLife.y > .45) {
  float k = aFace.x * aFace.x, when = uGlow.w * 1.9 + aLife.x * 9.;
  transformed += vec3(sin(when) * .13, cos(when * 1.27) * .16, sin(when * .7) * .06) * k;
}
else if (part == 4 && aLife.y > .35) {
  float k = aFace.x, when = uGlow.w * 5.1 + aLife.x * 30.;
  transformed += vec3(sin(when) * .012, 0., cos(when) * .016) * k; }`,
  head: `${ENAMEL.head}${CHITIN}
/* seams between the plates of a hull, and the rivets along them: x a seam, y a rivet */
vec2 plates() {
  vec2 n = vec2(6., 9.), g = vec2(vOwn.x * n.x, vOwn.y * n.y + .5 * step(.5, fract(vOwn.x * n.x * .5))), d = abs(fract(g + .5) - .5) / n;
  float a = d.x / max(length(slope(vOwn.x)), .02), b = d.y / max(length(slope(vOwn.y)), .02), s = min(a, b);
  float row = a < b ? fract(vOwn.y * 74.) : fract(vOwn.x * 31.), dot2 = length(vec2(s - .030, (row - .5) * (a < b ? .062 : .055)));
  return vec2(smoothstep(.0085, .004, s), smoothstep(.0115, .007, dot2));
}`,
  colour: /* glsl */ `
if (part == 0 && vOwn.w > .5) {
  gAlbedo = diffuseColor.rgb;
  if (vOwn.w < .7) {
    float band = abs(vObj.y - 1.40),
      patchy = step(.80, hash1(floor(vec3(vOwn.x * 6., vOwn.y * 9. + .5 * step(.5, fract(vOwn.x * 3.)), 3.))));
    gAlbedo = mix(gAlbedo, vec3(.42, .19, .045), smoothstep(.062, .056, band));
    gAlbedo = mix(gAlbedo, vec3(.40, .38, .31), smoothstep(.010, .005, abs(band - .080)));
    gAlbedo = mix(gAlbedo, vec3(.235, .215, .18), patchy * .85);
  }
  enamel(chips());
  if (vOwn.w < .7) { /* black tiles below, for coming down through air; some have fallen off */
    vec2 g = vec2((vObj.z + vObj.x * .12) * 9., vObj.y * 9. + abs(vObj.x) * 5.), id = floor(g), f = abs(fract(g) - .5);
    float hot = smoothstep(1.215, 1.205, vObj.y), gone = step(.9, hash1(vec3(id, 2.)));
    vec3 tile = vec3(.030, .029, .031) * (.7 + .7 * hash1(vec3(id, 5.))); tile *= 1. - .7 * smoothstep(.44, .48, max(f.x, f.y)) * fine(.02);
    tile = mix(tile, vec3(.17, .10, .055), gone);
    gAlbedo = mix(gAlbedo, tile, hot); gRough = mix(gRough, .82, hot); gMetal *= 1. - hot;
  }
  if (vOwn.w < .7) {
    vec2 p = plates(); gAlbedo *= 1. - .62 * p.x * fine(.014); gAlbedo = mix(gAlbedo, gAlbedo * 1.35 + .012, p.y * fine(.02));
  }
  float up = normalize(vObjN).y, moss = smoothstep(.30, .85, up + .55 * (cloud3(vObj * 5.) - .52)) * step(1.5, vObj.y);
  gAlbedo = mix(gAlbedo, mix(vec3(.050, .072, .028), vec3(.135, .150, .055), blur3(vObj * 46.)), moss * .88);
  gRough = mix(gRough, 1., moss); gMetal *= 1. - moss;
  diffuseColor.rgb = gAlbedo;
}
if (part == 4) diffuseColor.rgb = shellColour(diffuseColor.rgb);
if (part == 3) diffuseColor.rgb = vec3(.25);`,
  shape: /* glsl */ `
if (part == 0) {
  if (vOwn.w > .5) {
    float high = .0022 * (1. - chips().x) * fine(.012);
    if (vOwn.w < .7) { vec2 p = plates(); high += (.0045 * p.y - .005 * p.x) * fine(.016); } normal = bumped(normal, high);
  }
  roughnessFactor = gRough; metalnessFactor = gMetal;
}
if (part == 4) { RELIEF(normal, shellHeight, fine(.03)) roughnessFactor = .36 + .22 * blur3(vObj * 17.); metalnessFactor = 0.; }`,
  glow: /* glsl */ `
if (part == 4) totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .74, .62) * (.05 + .22 * pow(1. - facing(), 2.5));
if (part == 3) totalEmissiveRadiance = vec3(2.6, 2.25, 1.65) * uGlow.x * (vOwn.z > .5 ? uMore.x : 1.)
  * (.5 + .5 * smoothstep(1., .2, length(vOwn.xy * 2. - 1.)));
if (part == 5) totalEmissiveRadiance += vec3(1.9, .42, .14) * uGlow.x * exp(-fract(uGlow.w * .42) * 7.);
if (part == 7) { /* light on dust */
  float k = 1. - vOwn.x, dust = .7 + .5 * cloud3(vObj * 4. - vec3(0., uGlow.w * .06, uGlow.w * .1));
  diffuseColor = vec4(0., 0., 0., k * k * .30 * pow(facing(), 1.6) * dust * uGlow.x * (vOwn.z > .5 ? uMore.x : 1.));
  totalEmissiveRadiance = vec3(1.5, 1.28, .92);
}`,
};
/** A hull crab. It keeps its hatch towards you, taps about with ten legs, and when it has had enough it folds up and is a wreck again. */
MINDS.crab = b => {
  const THREAT: Pose = {
    claw_r_1: [-0.62, -0.62, 0], claw_r_2: [-0.42, 0.25, 0], claw_l_1: [-0.75, 0.6, 0], claw_l_2: [-0.4, -0.2, 0], head: [-0.12, 0, 0]
  };
  const COCKED: Pose = { claw_r_1: [-0.3, -0.75, 0], claw_r_2: [-0.2, 0.75, 0], claw_l_1: [0.1, 0.35, 0] };
  const LASH: Pose = {
    claw_r_1: [-0.42, 0.72, 0], claw_r_2: [0.05, -0.95, 0], claw_r_3: [0.1, 0.2, 0], claw_l_1: [0.15, 0.4, 0], head: [0.1, 0.15, 0]
  };
  const rise = new Spring(1.0, 0.5), tuck = new Spring(1.9, 0.75), hullX = new Spring(1.15, 0.24), hullZ = new Spring(1.05, 0.24),
    hullY = new Spring(1.6, 0.4), yaw = new Spring(0.7, 0.7), eyeY = new Spring(2.6, 0.6), eyeP = new Spring(2.6, 0.6);
  const lash = new Spring(3.4, 0.6), snapR = new Spring(5, 0.6), snapL = new Spring(3, 0.6), swing = new Spring(0.8, 0.12),
    whip = new Spring(2.1, 0.12), more = b.light.uMore.value;
  const R = b.rest,
    [r1, r2, r3, r4, l1, l2, l3, l4] = ['r_1', 'r_2', 'r_3', 'r_4', 'l_1', 'l_2', 'l_3', 'l_4'].map(k => b.bone(`claw_${k}`)),
    eyes = ['l', 'r'].map(k => b.bone(`stalk_${k}`));
  /** The hinge of a claw: its thumb opens away from the finger below it. */
  const hinge = [[r3, r4], [l3, l4]].map(([a, c]) => vec().subVectors(R[c], R[a]).normalize().cross(vec(0, 1, 0)).normalize());
  const across = (a: number, c: number, to: Vec): Quat => quat().setFromUnitVectors(vec().subVectors(R[c], R[a]).setY(0).normalize(), to);
  let peek = [0, 0], peekIn = 0, flicker = 1, flickerIn = 2, folded = false;
  return {
    eye: 'head', blow: 1.05, fall: 2.1, rise: 2.6, weapon: { how: 'blow', color: '#ffdf9a', after: 0.47 },
    gait: {
      legs: (['l', 'r'] as const).flatMap(
        (s, i) => [1, 2, 3, 4].map(
          k => ({ hip: `thigh_${s}_${k}`, knee: `shin_${s}_${k}`, foot: `foot_${s}_${k}`, turn: fract(((k + i) % 2) * 0.5 + k * 0.07) })
        )
      ),
      stride: 1.15, pace: 1.6, air: 0.36, high: 0.2, slow: 1.3, near: 0.1,
    },
    move(n) {
      const { dt, t, strike: s } = n, fall = ease(0, 0.8, n.down), awake = 1 - ease(0, 0.35, n.down), aim = n.aim * awake,
        breath = sin(t * 1.15);
      if (n.struck) { hullX.speed -= 1.5 * n.hurt; hullZ.speed += 1.2 * n.side; hullY.speed -= 1.2; whip.speed += 4; }
      for (const l of b.legs) if (l.since < dt * 1.01 && n.walk > 0.2) {
        hullY.speed -= 0.22;
        hullZ.speed += (l.home.x > 0 ? 0.16 : -0.16);
        whip.speed += 0.5;
      }
      const hid = tuck.to(max(fall, 0.42 * ease(0.15, 0.8, n.hurt)), dt), up = rise.to(0.17 * aim, dt), hx = hullX.to(-n.vz * 0.02, dt),
        hz = hullZ.to(0, dt), hy = hullY.to(0, dt);
      if (folded !== n.down > 0 && n.down < 1) { folded = n.down > 0 && b.doing === 'die'; for (const l of b.legs) l.restless = true; }
      for (const l of b.legs) { // legs come in close when it folds up, and stand wide when it threatens
        const out = vec().copy(l.home).setY(0).sub(vec(R[l.hip].x, 0, R[l.hip].z)).normalize();
        l.shift.copy(out).multiplyScalar(folded ? -0.3 : 0.1 * aim);
        if (l.off(b) > 0.12 && l.air < 0 && (folded || aim > 0.5)) l.restless = true;
      }

      const y = yaw.to(clamp(n.yaw, -1.2, 1.2) * n.keen * awake * 0.32, dt);
      b.shift('hips', n.leanX * 0.5, 0.012 * breath * awake + up - 0.845 * hid + hy * 0.03, n.leanZ * 0.4 - 0.05 * hid);
      b.turn('hips', -0.07 * aim + 0.04 * n.walk, y, -n.leanX * 0.12);
      b.turn('hull', hx * 0.12 + 0.012 * sin(t * 0.8) * awake - 0.05 * fall, 0, hz * 0.12 + 0.016 * sin(t * 0.61) * awake + 0.09 * fall);
      b.turn('mast', 0.05 * whip.to(-n.vz, dt), 0, 0.03 * sin(t * 2.2) * awake + 0.04 * whip.at);
      b.turn('strut', swing.to(n.vz * 0.25 + hx, dt) * 0.35, 0, 0.12 * sin(t * 0.9) - 0.3 * hid + hz * 0.2);

      // claws: at rest they feel about; the big one cocks, lashes out and snaps
      const cock = s < 0 ? 0 : hill(0, 0.32, 0.36, 0.45, s), hit = lash.to(s < 0 ? 0 : hill(0.34, 0.44, 0.56, 0.95, s), dt),
        calm = (1 - max(aim, cock, hit)) * awake;
      b.pose([THREAT, aim], [COCKED, cock], [LASH, clamp(hit)]);
      const feel = (k: number, w: number): number => drift(t * w, n.seed * 20 + k) * calm;
      b.turn('claw_r_1', 0.1 * feel(1, 0.7) + 0.06 * aim * sin(t * 2.3), 0.12 * feel(2, 0.55), 0);
      b.turn('claw_r_2', 0, 0.16 * feel(3, 0.8), 0);
      b.turn('claw_l_1', 0.16 * feel(4, 1.1) + 0.08 * aim * sin(t * 2.9), 0.2 * feel(5, 0.9), 0);
      b.turn('claw_l_2', 0.1 * feel(6, 1.3), 0.25 * feel(7, 1.1), 0);
      const wideR = snapR.to(
        (0.12 + 0.12 * max(0, feel(8, 0.9)) + 0.62 * aim + 0.75 * cock) * (s >= 0.44 && s < 0.8 ? 0 : 1) * (1 - hid), dt
      ), wideL = snapL.to((0.16 + 0.45 * aim + 0.3 * ease(0.3, 0.9, sin(t * 1.7 + n.seed * 9)) * calm) * (1 - hid), dt);
      b.bones[r4].quaternion.setFromAxisAngle(hinge[0], max(-0.09, wideR));
      b.bones[l4].quaternion.setFromAxisAngle(hinge[1], max(-0.09, wideL));

      // the head comes out of the door to look, each eye for itself, and goes back in when something hits it
      b.shift('head', 0, 0.01 * breath, 0.07 * aim + 0.1 * clamp(hit) - 0.3 * hid);
      b.turn('head', eyeP.at * 0.25, eyeY.at * 0.22, 0);
      peekIn -= dt;
      if (peekIn < 0) { peek = [luck(floor(t * 7)) - 0.5, luck(floor(t * 7) + 0.4) - 0.5]; peekIn = 0.5 + luck(floor(t * 5)) * 2.5; }
      const ey = eyeY.to(clamp(n.yaw - y, -1.1, 1.1) * n.keen * awake, dt), ep = eyeP.to(clamp(n.pitch, -0.5, 0.5) * n.keen * awake, dt);
      eyes.forEach((i, k) => {
        b.bones[i].quaternion.copy(
          turnOf(ep * 0.7 + peek[k] * 0.4 * awake + 1.1 * hid, ey * 0.6 + peek[1 - k] * 0.5 * awake, (k ? -1 : 1) * (-0.12 - 0.1 * peek[k]))
        );
      });
      b.turn('feeler_l', 0.3 * drift(t * 1.3, 3) * awake + 0.5 * hid, 0.3 * drift(t * 1.1, 5) * awake - 0.4 * hid, 0);
      b.turn('feeler_r', 0.3 * drift(t * 1.2, 7) * awake + 0.5 * hid, 0.3 * drift(t * 0.9, 9) * awake + 0.4 * hid, 0);

      flickerIn -= dt;
      if (flickerIn < 0) flickerIn = flicker > 0.5 && luck(floor(t * 13)) < 0.6 ? 0.05 + 0.1 * luck(floor(t * 17)) : 0.4
        + luck(floor(t * 3)) * 3.5;
      flicker = flickerIn < 0.12 ? 0.15 : 1;
      more.x += (flicker - more.x) * (1 - exp(-dt * 30));

      b.walkOn('hips', { flat: 0 });
      const shut = ease(0.35, 0.95, hid);
      if (shut > 0.01) { // the big claw comes across the hatch, like a door
        b.settle();
        const q = b.q[b.bone('hips')], at = b.at[b.bone('hips')],
          own = (x: number, y2: number, z: number): Vec => vec(x, y2, z).applyQuaternion(q).add(at);
        b.reach(r1, r2, r3, own(-0.4, 0.31, 0.86), vec(-1, -0.2, 0.3), shut);
        b.aimBone(r3, quat().copy(q).multiply(across(r3, r4, vec(1, 0, 0.05))), shut);
        b.reach(l1, l2, l3, own(0.3, 0.2, 0.62), vec(1, -0.2, 0), shut);
        b.aimBone(l3, quat().copy(q).multiply(across(l3, l4, vec(-1, 0, -0.1).normalize())), shut);
      }
    },
  };
};

/**
 * Wet hide with the scars that lightning leaves: they fill with light when it is charged. `uMore.x`: how much charge there is, `uMore.y`:
 * a bolt comes out of the sky, `uMore.z`: sparks cross the gap between its horns. `more` tells the materials apart: 0.3 plates, 0.5
 * fringe, 0.7 horn, 0.9 porcelain.
 */
PAINT.grazer = {
  bend: /* glsl */ `
if (part == 5) {
  float k = aFace.x, up = clamp(uMore.x, 0., 1.), when = uGlow.w * 1.3 + aLife.x * 11., side = position.x < 0. ? -1. : 1.;
  transformed += vec3(side * .40, .52, 0.) * k * up;
  transformed += vec3(sin(when), 0., cos(when * .83)) * .07 * k * (1. - up) + vec3(sin(when * 23.), cos(when * 19.), sin(when * 17.)) * .012
    * k * up;
}
if (part == 7) {
  float n = floor(aFace.x * 40. + .5), beat = floor(uGlow.w * 15. + aLife.x * 7.), big = step(.65, aLife.x);
  vec3 j = fract(sin(vec3(dot(vec2(n, beat), vec2(127.1, 311.7)),
    dot(vec2(n, beat), vec2(269.5, 183.3)), dot(vec2(n, beat), vec2(113.5, 71.9)))) * 43758.5453)
    - .5;
  transformed += j * mix(.11, .85, big) * sqrt(max(0., sin(3.14159 * aFace.x)));
}`,
  head: /* glsl */ `
/* a tree of lines, as lightning draws them in skin: a few thick ones, and finer ones that grow out of those */
float scars(vec3 p) {
  float a = abs(cloud3(p * 1.9 + 4.) - .5), b = abs(blur3(p * 5.7 + a * 2.) - .5), c = abs(blur3(p * 15. + b) - .5);
  return smoothstep(.017, .003, a) + .75 * smoothstep(.035, .005, b) * smoothstep(.125, .02, a) + .5 * smoothstep(.06, .01, c)
    * smoothstep(.11, .0, b) * smoothstep(.17, .03, a);
}
float wrinkles(vec3 p) { p *= vec3(1., 1.9, 1.); return blur3(p * 11.) * .7 + abs(blur3(p * 23.) - .5) * .55; }
/* the mask: how far down it is, and how near the next pit in one of its four rows */
float mask() { return smoothstep(.70, .78, vObj.z) * step(2.2, vObj.y); }
float pits() {
  float down = dot(vObj - vec3(0., 3.24, .82), vec3(0., -.73, .68)), side = abs(vObj.x),
    front = smoothstep(.05, .25, dot(normalize(vObjN), vec3(0., .68, .73)));
  float a = abs(side - .050 - .05 * down), b = abs(side - .105 - .12 * down), k = abs(fract(down * 12.5) - .5) / 12.5,
    l = abs(fract(down * 12.5 + .5) - .5) / 12.5;
  return smoothstep(.0155, .009, min(length(vec2(a, k)), length(vec2(b, l)))) * front * smoothstep(-.02, .06, down)
    * smoothstep(.80, .68, down) * mask();
}
float hideHeight(vec3 p) { return .013 * wrinkles(p) * (1. - .75 * mask()) + .005 * min(1., scars(p)) * (1. - mask()); }`,
  colour: /* glsl */ `
if (part == 4) {
  float belly = smoothstep(2.95, 2.45, vObj.y) * smoothstep(1.9, 2.5, vObj.y), back = smoothstep(-.2, .8, vObjN.y), w = wrinkles(vObj),
    m = mask(), s = min(1., scars(vObj)) * (1. - m), high = step(1.75, vObj.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36, .33, .36), belly * .66 * (1. - back) * (1. - m));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.028, .033, .062), back * .55 * (1. - m));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.020, .023, .036), smoothstep(1.9, .7, vObj.y) * .75);
  diffuseColor.rgb *= mix(.60 + .66 * w, .88 + .2 * w, m);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .46, .55), s * high * .30);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.030, .024, .024), pits());
}
if (part == 0 && vOwn.w > .2 && vOwn.w < .4) { /* a plate: storm-coloured, in rings, one for every year */
  float along = 1. - facing(), ring = .5 + .5 * cos(vOwn.x * 46. + 2. * blur3(vObj * 5.));
  vec3 film = .5 + .5 * cos(6.283 * (vec3(.55, .42, .22) + along * .9 + cloud3(vObj * 2.4) * .8));
  diffuseColor.rgb *= mix(vec3(1.), .5 + film * 1.2, .35 + .4 * along); diffuseColor.rgb *= .78 + .3 * ring;
}
if (part == 0 && vOwn.w > .6 && vOwn.w < .8) {
  float ring = .5 + .5 * cos(vOwn.x * 150.); diffuseColor.rgb *= .70 + .36 * ring * fine(.05) + .16 * blur3(vObj * vec3(60., 8., 60.));
}
if (part == 3) diffuseColor.rgb *= .7;
if (part == 7) {
  float big = step(.65, vOwn.z), on = big > .5 ? uMore.y : clamp(uMore.z, 0., 1.);
  float beat = hash1(vec3(floor(uGlow.w * 15. + vOwn.z * 7.), vOwn.z * 91., 2.));
  diffuseColor = vec4(0., 0., 0., on * step(big > .5 ? .12 : .35, beat) * uGlow.x); }`,
  shape: /* glsl */ `
if (part == 4) {
  RELIEF(normal, hideHeight, fine(.04)) normal = bumped(normal, -.006 * pits() * fine(.02));
  roughnessFactor = .50 - .16 * smoothstep(.1, .9, vObjN.y); metalnessFactor = 0.;
}
if (part == 0 && vOwn.w > .2 && vOwn.w < .4) {
  normal = bumped(normal, .007 * cos(vOwn.x * 46. + 2. * blur3(vObj * 5.)) * fine(.05)); roughnessFactor = .42; metalnessFactor = .55;
}
if (part == 0 && vOwn.w > .6 && vOwn.w < .8) { normal = bumped(normal, .004 * cos(vOwn.x * 150.) * fine(.05)); roughnessFactor = .40; }
if (part == 0 && vOwn.w > .8) roughnessFactor = .22;`,
  glow: /* glsl */ `
float beat = .72 + .28 * hash1(vec3(floor(uGlow.w * 13.), 1., 4.)), charge = uMore.x * uGlow.x * beat;
if (part == 4) {
  float s = min(1., scars(vObj)) * (1. - mask()), run = fract(uGlow.y * .22 - vObj.z * .34 + vObj.y * .25);
  totalEmissiveRadiance += uLine * pits() * charge * 1.3;
  totalEmissiveRadiance += uLine * s * charge * smoothstep(1.7, 2.4, vObj.y) * (.25 + 1.5 * pow(run, 5.)) + diffuseColor.rgb
    * vec3(.7, .85, 1.1) * .16 * pow(1. - facing(), 2.);
}
if (part == 0 && vOwn.w > .2 && vOwn.w < .4) {
  float edge = max(smoothstep(.72, 1., vOwn.x), smoothstep(.72, 1., abs(vOwn.y * 2. - 1.)));
  totalEmissiveRadiance += uLine * charge * (.06 + .75 * edge * edge) * (.5 + .5 * sin(uGlow.w * 6. + vOwn.z * 40.));
}
if (part == 3) totalEmissiveRadiance += vec3(.75, .85, 1.) * charge * (.45 + .4 * sin(uGlow.w * 17. + vOwn.z * 23.));
if (part == 5) totalEmissiveRadiance += uLine * charge * smoothstep(.72, 1., vOwn.x) * .9;
if (part == 7) totalEmissiveRadiance = vec3(1.9, 2.2, 3.) * 1.5;`,
};
/** A stormgrazer. Everything about it takes its time; then every hair on it stands up, and it is too late to be somewhere else. */
MINDS.grazer = b => {
  const HIGH: Pose = { neck_1: [-0.2, 0, 0], neck_2: [-0.22, 0, 0], neck_3: [-0.08, 0, 0], head: [0.16, 0, 0], jaw: [0.12, 0, 0] };
  const CALL: Pose = {
    neck_1: [-0.26, 0, 0], neck_2: [-0.24, 0, 0], neck_3: [-0.14, 0, 0], head: [0.02, 0, 0], jaw: [0.5, 0, 0], chest: [-0.07, 0, 0]
  };
  const GIVE: Pose = {
    neck_1: [0.34, 0, 0], neck_2: [0.2, 0, 0], neck_3: [0.16, 0, 0], head: [0.62, 0, 0], jaw: [0.36, 0, 0], chest: [0.07, 0, 0]
  };
  const DOWN: Pose = {
    neck_1: [0.62, 0.12, 0], neck_2: [0.3, 0.16, 0], neck_3: [-0.12, 0.14, 0], head: [-0.62, 0.1, 0.16], jaw: [0.06, 0, 0],
    tail_1: [0.5, 0.2, 0], tail_2: [0.3, 0.2, 0]
  };
  const yaw = new Spring(0.32, 0.8), pitch = new Spring(0.36, 0.8), high = new Spring(0.45, 0.7), toss = new Spring(0.9, 0.55),
    give = new Spring(2.2, 0.6), back = new Spring(0.9, 0.3), roll = new Spring(0.8, 0.3), thud = new Spring(1.8, 0.25);
  const tailY = new Spring(0.45, 0.2), tailX = new Spring(0.5, 0.25), line = b.light.uLine.value, bright = line.clone(),
    more = b.light.uMore.value, skyBone = b.bone('sky'), tip = b.bone('hand_r');
  let charge = 0.12, sniff = 5, spark = 2, sparks = 0;
  return {
    eye: 'head', blow: 2.7, fall: 3.6, rise: 4.2, weapon: { how: 'arc', color: '#b9ccff', after: 1.36 },
    gait: {
      legs: [['bl', 0], ['fl', 0.24], ['br', 0.5], ['fr', 0.74]].map(
        ([n, turn]) => ({ hip: `thigh_${n}`, knee: `shin_${n}`, hock: `hock_${n}`, foot: `foot_${n}`, turn: turn as number })
      ),
      stride: 2.9, pace: 1.9, air: 0.32, high: 0.4, slow: 3, near: 0.22, roll: 0.35, toe: 0.2,
    },
    move(n) {
      const { dt, t, strike: s } = n, front = ease(0.02, 0.5, n.down), rear = ease(0.26, 0.8, n.down), limp = ease(0.45, 1, n.down),
        awake = 1 - ease(0, 0.3, n.down), aim = n.aim * awake, breath = sin(t * 0.8);
      if (n.struck) { back.speed -= 0.9 * n.hurt; roll.speed += 0.6 * n.side; toss.speed += 1.8; sparks = max(sparks, 0.7); }
      for (const l of b.legs) if (l.since < dt * 1.01) thud.speed -= 0.35;
      const hx = back.to(0, dt), hz = roll.to(0, dt), down = thud.to(0, dt);

      // it calls a bolt down between its horns, holds it for a moment, and gives it away
      const call = toss.to(s < 0 ? 0 : hill(0.0, 0.2, 0.33, 0.44, s), dt), gives = give.to(s < 0 ? 0 : hill(0.38, 0.46, 0.6, 0.98, s), dt),
        sky = s < 0 ? 0 : hill(0.2, 0.21, 0.33, 0.36, s);
      const full = s < 0 ? 0 : hill(0.2, 0.24, 0.5, 0.62, s),
        to = (0.1 + 0.62 * aim + 1.5 * full) * awake + (n.down > 0 && awake < 1 ? 0.7 * (1 - rear) : 0);
      charge += (to - charge) * (1 - exp(-dt * (to > charge ? 9 : 1.6)));
      spark -= dt;
      if (spark < 0) { spark = mix(3.5, 0.5, aim) * (0.4 + luck(floor(t * 9))); sparks = 1; }
      sparks = max(0, sparks - dt * 2.6);
      more.set(charge, sky, max(sparks * (0.35 + 0.65 * aim) > 0.25 ? 1 : 0, full > 0.3 ? 1 : 0) * awake, 0);
      line.copy(bright).multiplyScalar(0.12 + 0.8 * min(1.5, charge));

      // the body, over legs as long as a house is high
      const sway = n.leanX * 0.55;
      b.shift(
        'hips', sway, 0.018 * breath - 0.03 - 0.07 * n.walk + down * 0.05 - 0.05 * aim - 2.12 * rear + hx * 0.03,
        n.leanZ * 0.35 - 0.2 * rear
      );
      b.turn('hips', 0.62 * (front - rear) + 0.03 * hx - 0.05 * limp, 0.03 * n.vx, -sway * 0.12 + hz * 0.05 + 0.07 * limp);
      b.turn('spine', 0.012 * breath + 0.03 * front, -sway * 0.12, sway * 0.05);
      b.turn('chest', 0.012 * breath, -sway * 0.16, sway * 0.08 + hz * 0.05);

      // the head swings low over the ground, slowly from side to side; now and then it is lifted, to taste the weather
      sniff -= dt;
      if (sniff < -3.4) sniff = 5 + luck(floor(t)) * 8;
      const lift = high.to(sniff < 0 && aim < 0.3 && n.walk < 0.4 ? 0.75 : 0, dt) * awake,
        graze = (1 - max(aim, lift, n.walk * 0.8)) * awake, look = clamp(n.yaw, -1.5, 1.5) * n.keen * awake;
      const y = yaw.to(mix(look, 0.42 * drift(t * 0.33, n.seed * 11), graze * (b.look ? 0.35 : 1)), dt),
        p = pitch.to((clamp(n.pitch, -0.3, 0.45) * n.keen * 0.5 + 0.12 * drift(t * 0.41, n.seed * 17) * graze) * awake, dt);
      b.pose([HIGH, max(aim, lift)], [CALL, clamp(call)], [GIVE, clamp(gives)], [DOWN, limp]);
      const nodding = 0.035 * n.walk * sin(n.leanZ * 6);
      b.turn('neck_1', p * 0.3 + nodding + 0.1 * graze + hx * 0.05, y * 0.3 - sway * 0.2, 0);
      b.turn('neck_2', p * 0.3 + nodding + 0.02 * breath + 0.06 * graze, y * 0.3, 0);
      b.turn('neck_3', p * 0.2, y * 0.2, 0.05 * drift(t * 0.5, 3) * graze);
      b.turn('head', p * 0.3 - nodding - 0.05 * graze + hx * 0.1, y * 0.25, 0.09 * drift(t * 0.37, n.seed * 5) * graze + hz * 0.1);
      b.turn('jaw', (0.05 + 0.06 * max(0, sin(t * 0.9)) * graze + 0.2 * lift) * awake + 0.04 * n.talk * sin(t * 6), 0, 0);
      const ty = tailY.to(0.5 * drift(t * 0.6, n.seed * 7) * awake + n.turning * 0.3, dt), tx = tailX.to(-0.35 * aim - 0.2 * n.vz, dt);
      b.turn('tail_1', tx, ty * 0.5, 0);
      b.turn('tail_2', tx, ty * 0.7, 0);
      b.turn('tail_3', tx, ty * 0.8, 0);

      b.settle();
      b.bones[skyBone].position.copy(b.at[tip]); // the bolt comes straight down, wherever the horns are

      // kneeling: first in front, and the long bones lie down under it
      for (const l of b.legs) { const f = l.home.z > -1; l.shift.set(0, 0, 0.05 * aim * (f ? 1 : -1) + (f ? -0.35 * front : 0.25 * rear)); }
      b.walkOn('hips', {
        lean: 0.5,
        lay: l => (l.home.z > -1 ? { how: front, way: vec(0, 0.05, 1) } : { how: rear, way: vec(0, 0.05, -1) }),
        pole: l => (
          n.down <= 0 ? undefined : l.home.z > -1 ? vec(l.home.x * mix(0, 1.2, front), mix(-0.1, 0.5, front), -1)
          : vec(l.home.x * mix(0, 1.6, rear), 0.4 * rear, 1)
        ),
      });
    },
  };
};

/**
 * Cut crystal. Every face catches the light for itself, the corners split it into colours, and there is a warm core. `uMore.x`: how
 * complete the lens is, `uMore.y`: how strongly it burns.
 */
PAINT.wasps = {
  head: /* glsl */ `
vec3 rainbow(float k) { return clamp(.5 + .62 * cos(6.2832 * (vec3(0., .33, .67) + k)), 0., 1.); }
/* light that has been through a stone: it comes from somewhere behind, bent, and a little differently for every colour */
vec3 through(vec3 n, float seed) {
  vec3 v = normalize(vViewPosition), sum = vec3(0.);
  for (int c = 0; c < 3; c++) {
    vec3 r = refract(-v, n, .70 - .035 * float(c)); r = reflect(r, normalize(n.zxy + seed - .5));
    r = transformDirectionByInverseViewMatrix(r, viewMatrix);
    float sky = smoothstep(.0, .42, r.y + .3 * (hash1(vec3(seed * 91., 3., 7.)) - .5)), sun = pow(max(0., dot(r, uSun)), 14.);
    sum[c] = .015 + .62 * sky + 3.2 * sun;
  }
  return sum;
}`,
  colour: /* glsl */ `
if (part == 4) { diffuseColor.rgb = vec3(.030, .036, .040); gRough = .06; gMetal = 0.; }
if (part == 6 && vOwn.w > .7) { /* a cut face: nearly nothing, or a flash */
  vec3 n = normalize(vC0 * vObjN.x + vC1 * vObjN.y + vC2 * vObjN.z) * (gl_FrontFacing ? 1. : -1.), lit = through(n, vOwn.x);
  float rim = pow(1. - abs(dot(n, normalize(vViewPosition))), 2.4), k = dot(lit, vec3(.33));
  vec3 c = lit * mix(vec3(.70, .90, 1.), rainbow(vOwn.x * 2. + rim), .42) * .85 + rainbow(rim * 1.6 + vOwn.x) * rim * .55;
  totalEmissiveRadiance += c + vec3(1., .86, .55) * uMore.x * .16;
  diffuseColor = vec4(vec3(.006, .010, .012), clamp(.20 + .55 * k + .55 * rim, 0., .94));
} else if (part == 6) {
  float edge = min(metres(vOwn.y, vOwn.y < .5 ? 0. : 1.), metres(vOwn.x, 1.)),
    vein = max(smoothstep(.07, .02, abs(fract(vOwn.x * 4. + vOwn.y * .8) - .5) * .35), smoothstep(.05, .0, abs(vOwn.y - .34)));
  float k = 1. - facing(), cell = hash1(floor(vec3(vOwn.x * 4. + vOwn.y * .8 + .5, step(.34, vOwn.y), vOwn.z * 90.)));
  vec3 hue = rainbow(k * 1.5 + vOwn.x * .5 + vOwn.z * 3. + cell * .22); float rim = smoothstep(.0045, .0015, edge);
  diffuseColor = vec4(mix(vec3(.10, .13, .15), hue * .45, .5 + .4 * k), clamp(.10 + .16 * k + .34 * vein + .62 * rim, 0., .9));
  totalEmissiveRadiance += hue * (.10 + .42 * k * k) + vec3(.60, .66, .68) * rim * .85 + vec3(.24) * vein * .6;
}
if (part == 7) diffuseColor = vec4(0.);`,
  shape: /* glsl */ `
if (part == 4) { roughnessFactor = .10; metalnessFactor = 0.; }
if (part == 6) { roughnessFactor = .06; metalnessFactor = 0.; }`,
  glow: /* glsl */ `
if (part == 4) totalEmissiveRadiance += vec3(.30, .36, .38) * (.15 + .5 * pow(1. - facing(), 2.));
if (part == 2) totalEmissiveRadiance += vec3(1.5, .72, .16) * uGlow.x * (.65 + .35 * sin(uGlow.w * 5. + vOwn.z * 50.) + .9 * uGlow.z);
if (part == 7) {
  float a = 0.; vec3 c = vec3(1.5, 1.28, .86);
  if (vOwn.z < .4) a = uMore.y * (.05 + .75 * vOwn.x * vOwn.x * vOwn.x) * (.75 + .25 * cloud3(vObj * 9. - vec3(0., 0., uGlow.w * 2.)));
  else if (vOwn.z > .7) { float r = length(vOwn.xy * 2. - 1.); a = uMore.y * exp(-r * r * 6.); c *= 2.2; }
  else {
    float r = length(vOwn.xy * 2. - 1.), w = .5 + .5 * sin(r * 34. - uGlow.w * 5.);
    a = uMore.x * smoothstep(1., .82, r) * (.05 + .10 * w + .30 * smoothstep(.80, .95, r) + .25 * uMore.y * exp(-r * r * 5.));
    c = mix(vec3(.75, .95, 1.1), rainbow(r * 1.4 - .1), .55);
  }
  diffuseColor = vec4(0., 0., 0., clamp(a * uGlow.x, 0., 1.)); totalEmissiveRadiance = c;
}`,
};
/** Nine glass wasps. Each has its own way through the air; when it matters they are one eye. */
MINDS.wasps = b => {
  const N = 9, more = b.light.uMore.value, middle = b.bone('middle'), focus = vec(), quick = vec(), way = quat();
  const flock = Array.from({ length: N }, (_, k) => {
    const bone = b.bone(`body_${k}`), a = (k / (N - 1)) * TAU;
    // eight of them make a ring of panes, the ninth is the middle
    const pane = k === N - 1 ? vec() : vec(cos(a) * (k % 2 ? 0.36 : 0.27), sin(a) * (k % 2 ? 0.36 : 0.27), 0);
    return {
      k, bone, tail: b.bone(`tail_${k}`), wings: ['l', 'r'].map(s => [b.bone(`wing_${s}_${k}`), b.bone(`hind_${s}_${k}`)]), pane, spin: a,
      at: vec().copy(b.rest[bone]), v: vec(), yaw: luck(k) * TAU, roll: 0, nose: 0, to: vec(0, 1, 0), wait: luck(k + 9) * 2, land: vec(
        (luck(k * 3.1) - 0.5) * 1.5, 0.028, (luck(k * 5.7) - 0.5) * 1.3
      ), lie: turnOf(
        (luck(k * 2.3) - 0.5) * 2.2, luck(k * 7.7) * TAU, 1.2 + luck(k * 9.1) * 1.4
      ), beat: luck(k * 4.4) * TAU, dropped: 0,
    };
  });
  let lens = 0, scare = 0;
  return {
    eye: 'middle', blow: 1.5, fall: 1.1, rise: 1.6, weapon: { how: 'beam', color: '#ffe6a8', after: 0.62 },
    move(n) {
      const { dt, t, strike: s } = n, alive = b.doing !== 'die' ? 1 : 0;
      if (n.struck) {
        scare = 1;
        for (const w of flock) w.v.add(
          vec(drift(w.k * 9.1 + t, 1), 0.4 + 0.6 * luck(w.k + t), drift(w.k * 5.3 + t, 2)).multiplyScalar(2.6)
        );
      }
      scare = max(0, scare - dt * 1.3);
      const gather = max(n.aim * 0.86, s < 0 ? 0 : hill(0, 0.24, 0.72, 1, s)) * alive * (1 - scare),
        burn = s < 0 ? 0 : hill(0.36, 0.44, 0.62, 0.74, s) * alive;
      lens += (gather - lens) * (1 - exp(-dt * 4.5));
      // the lens hangs above the ground and turns its face to whoever it is about
      focus.set(0.05 * drift(t * 0.7, 4), 1.42 + 0.05 * sin(t * 0.9), 0.05);
      quick.set(-n.vx, 0, -n.vz).multiplyScalar(0.12);
      way.setFromEuler(new THREE.Euler(clamp(n.pitch, -0.7, 0.8), n.yaw * n.keen, 0, 'YXZ'));
      b.bones[middle].position.copy(focus);
      b.bones[middle].quaternion.copy(way);
      b.swell('ray', 1, 1, max(0.4, n.far));
      more.set(ease(0.6, 1, lens), burn, 0, 0);

      for (const w of flock) {
        w.wait -= dt;
        const near = w.k % 3 === 0 ? 0.55 : 0.85;
        if (w.wait < 0) { // somewhere else to be
          w.wait = 0.35 + luck(w.k * 3.7 + floor(t * 5)) * 1.7;
          const a = luck(w.k + floor(t * 3)) * TAU, r = near * sqrt(luck(w.k * 2 + floor(t * 7)));
          w.to.set(cos(a) * r, 0.62 + 1.15 * luck(w.k * 5 + floor(t * 4)), sin(a) * r * 0.9);
        }
        const home = vec().copy(w.to).add(quick), stiff = mix(9, 46, lens), drag = mix(2.6, 11, lens);
        if (lens > 0.01) home.lerp(vec().copy(w.pane).applyAxisAngle(vec(0, 0, 1), t * 0.35).applyQuaternion(way).add(focus), lens);
        if (alive && n.down <= 0.02) {
          w.dropped = 0;
          const pull = vec().subVectors(home, w.at).multiplyScalar(stiff),
            jitter = vec(drift(t * 5 + w.k, 1), drift(t * 6 + w.k, 2), drift(t * 5.5 + w.k, 3)).multiplyScalar(5.5 * (1 - lens * 0.9));
          w.v.addScaledVector(pull.add(jitter), dt).multiplyScalar(exp(-drag * dt * 0.5));
          for (const o of flock) if (o !== w && lens < 0.4) {
            const d = vec().subVectors(w.at, o.at), l = d.length();
            if (l < 0.3 && l > 1e-4) w.v.addScaledVector(d, ((0.3 - l) / l) * 14 * dt);
          }
          w.at.addScaledVector(w.v, dt);
          w.at.y = max(0.25, w.at.y);
        } else if (!alive) { // all at once, like a window
          w.dropped += dt;
          w.v.multiplyScalar(exp(-dt * 3)); w.v.y -= 9.8 * dt;
          w.at.addScaledVector(w.v, dt);
          if (w.at.y < w.land.y) { w.at.y = w.land.y; w.v.set(w.v.x * 0.3, abs(w.v.y) > 1.2 ? abs(w.v.y) * 0.22 : 0, w.v.z * 0.3); }
        } else { w.at.lerp(vec().copy(w.to).setY(max(0.6, w.to.y)), 1 - exp(-dt * 2.4 * (1.2 - n.down))); w.v.set(0, 0.5, 0); }

        const fast = hypot(w.v.x, w.v.z), body = b.bones[w.bone], flying = alive && n.down < 0.9 ? 1 : 0;
        if (fast > 0.15 && lens < 0.6) w.yaw += wrap(atan2(w.v.x, w.v.z) - w.yaw) * (1 - exp(-dt * 7));
        w.nose += (clamp(-w.v.y * 0.35 + 0.18 * fast, -0.7, 0.8) - w.nose) * (1 - exp(-dt * 9));
        w.roll += (clamp(wrap(atan2(w.v.x, w.v.z) - w.yaw) * -0.5, -0.8, 0.8) - w.roll) * (1 - exp(-dt * 6));
        body.position.copy(w.at);
        const free = turnOf(w.nose, w.yaw, w.roll),
          panes = quat().copy(way).multiply(turnOf(0, 0, w.spin + t * 0.35 + (w.k === N - 1 ? t : 0))).multiply(turnOf(-PI / 2, 0, 0));
        body.quaternion.copy(free).slerp(panes, ease(0.25, 0.95, lens));
        if (!alive || !flying) body.quaternion.slerp(w.lie, alive ? n.down : ease(0.05, 0.4, w.dropped));

        // wings: a blur while they hang in the air, panes laid out flat in the lens, folded anyhow on the ground
        w.beat += dt * mix(74, 30, lens) * flying;
        const flap = sin(w.beat) * mix(0.95, 0.12, lens) * flying, still = 1 - flying;
        w.wings.forEach(([wing, hind], side) => {
          const z = side ? -1 : 1;
          b.bones[wing].quaternion.copy(
            turnOf(0.25 * cos(w.beat) * flying * (1 - lens), z * (0.12 * lens + 0.5 * still), z * (0.18 + flap - 0.25 * still))
          );
          b.bones[hind].quaternion.copy(
            turnOf(
              0.2 * cos(w.beat - 0.7) * flying * (1 - lens), z * (-0.1 * lens + 0.35 * still),
              z * (0.08 + sin(w.beat - 0.8) * mix(0.8, 0.12, lens) * flying - 0.2 * still)
            )
          );
        });
        b.bones[w.tail].quaternion.copy(
          turnOf(-0.18 - 0.35 * lens + 0.12 * sin(t * 3 + w.k) + 0.5 * still, 0.1 * sin(t * 2.1 + w.k * 2), 0)
        );
      }
    },
  };
};

/** Felt: it takes light in and gives nothing back, except along the edge, where the hairs stand up. `uMore.x`: how loudly it speaks. */
PAINT.stillwright = {
  head: /* glsl */ `
float feltHeight(vec3 p) { return .016 * blur3(p * 7.) + .0045 * blur3(p * 31.); }`,
  colour: /* glsl */ `
if (part == 4) {
  float soft = cloud3(vObj * 2.3 + vOwn.z * 5.), hair = blur3(vObj * vec3(170., 60., 170.)),
    worn = smoothstep(.55, .75, cloud3(vObj * 5.1 + 7.));
  diffuseColor.rgb *= .80 + .36 * soft; diffuseColor.rgb *= mix(1., .82 + .36 * hair, fine(.02));
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.16, 1.08, .98), worn * .5);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.105, .095, .090), smoothstep(.34, .02, vObj.y) * .55);
}
`,
  shape: /* glsl */ `
if (part == 4) { RELIEF(normal, feltHeight, 1.) roughnessFactor = 1.; metalnessFactor = 0.; }`,
  glow: /* glsl */ `
if (part == 4) {
  float k = 1. - abs(dot(normal, normalize(vViewPosition)));
  totalEmissiveRadiance += diffuseColor.rgb * vec3(.92, .88, 1.1) * (pow(k, 2.4) * .36 + .05);
  /* the voice: a light far inside, that comes through where one band ends and the next begins */
  float h = dot(vObj - vec3(0., 1.86, .42), vec3(-.3907, .9782, .2079)) / 1.074 + .062, front = smoothstep(.55, .72, vObj.z)
    * smoothstep(.40, .16, abs(vObj.x)) * step(1.6, vObj.y);
  totalEmissiveRadiance += uLine * uMore.x * uGlow.x * front * (exp(-h * h * 1500.) * 1.1 + exp(-h * h * 120.) * .28);
}`,
};
/** A Stillwright: it moves like something asleep. Everything happens a moment later than you expect, and then a little further. */
MINDS.stillwright = b => {
  const NAP: Pose = { neck: [0.16, 0, 0.05], head: [0.24, 0, 0.07] };
  const HEED: Pose = { neck: [-0.16, 0, 0], head: [-0.2, 0, 0], chest: [-0.05, 0, 0] };
  const HEAP: Pose = {
    belly: [0.12, 0, 0.2], chest: [0.2, 0, 0.32], neck: [0.3, 0, 0.3], head: [0.35, 0.2, 0.3], arm_l: [0.25, 0, 0.12],
    arm_r: [0.1, 0, -0.22]
  };
  const yaw = new Spring(0.2, 0.75), pitch = new Spring(0.25, 0.75), swayX = new Spring(0.32, 0.35), swayZ = new Spring(0.32, 0.35),
    clench = new Spring(0.9, 0.5), open = new Spring(0.9, 0.7), wake = new Spring(0.22, 0.7), lagX = new Spring(0.55, 0.3),
    lagZ = new Spring(0.55, 0.3);
  const more = b.light.uMore.value, fins = b.bones.map((_, i) => i).filter(i => b.bones[i].name.startsWith('fin_')),
    hems = b.bones.map((_, i) => i).filter(i => b.bones[i].name.startsWith('hem_')),
    out = [...fins, ...hems].map(i => vec(b.rest[i].x, 0, b.rest[i].z).normalize());
  let doze = 0, word = 0;
  return {
    eye: 'head', blow: 2, fall: 3, rise: 4,
    move(n) {
      const { dt, t } = n, fall = ease(0, 1, n.down), awake = 1 - fall;
      if (n.struck) { clench.speed += 2.4 * n.hurt; swayZ.speed += 0.3 * n.side; }
      const tight = clamp(clench.to(0, dt), -0.4, 1), heed = wake.to(max(n.aim, n.talk * 0.7, n.keen > 0.8 ? 0.3 : 0) * awake, dt);
      // one breath takes eight seconds; the head sinks a little with each, and then remembers
      const air = sin(t * 0.78), hold = air + 0.25 * sin(t * 1.56),
        nap = ease(0, 1, fract(t * 0.052 + n.seed)) * (1 - ease(0.93, 1, fract(t * 0.052 + n.seed)));
      doze += ((1 - heed) * (0.35 + 0.65 * nap) - doze) * (1 - exp(-dt * 0.9));
      const y = yaw.to(clamp(n.yaw, -1.3, 1.3) * n.keen * awake * 0.75, dt), p = pitch.to(clamp(n.pitch, -0.3, 0.4) * n.keen * awake, dt);
      const x = swayX.to(-n.vx * 0.05 + 0.02 * drift(t * 0.21, n.seed * 9), dt),
        z = swayZ.to(-n.vz * 0.07 + 0.02 * drift(t * 0.17, n.seed * 5), dt), lx = lagX.to(x, dt), lz = lagZ.to(z, dt);
      const nod = n.nod < 0 ? 0 : sin(n.nod * PI), no = n.no < 0 ? 0 : sin(n.no * TAU) * (1 - n.no);

      const step = 0.05 * n.walk * sin(t * 2.6), full = 1 + 0.022 * hold * awake - 0.09 * tight + 0.03 * heed;
      b.shift(
        'hips', step * 0.7 + x * 0.3 - 0.25 * fall, 0.016 * hold * awake - 0.02 * tight - 0.2 * fall + 0.012 * n.walk * sin(t * 5.2),
        z * 0.3
      );
      b.turn('hips', z * 0.4 + 0.05 * n.walk, y * 0.2, -x * 0.5 - step * 0.6 + 0.2 * fall);
      b.swell('hips', full * (1 + 0.14 * fall), (1 + 0.02 * hold * awake - 0.05 * tight) * (1 - 0.26 * fall), full * (1 + 0.12 * fall));
      b.pose([NAP, doze], [HEED, heed], [HEAP, fall]);
      b.turn('belly', lz * 0.5 + 0.014 * hold, y * 0.18, -lx * 0.5 + step * 0.4);
      b.turn('chest', lz * 0.5 - 0.02 * hold * awake + 0.1 * nod, y * 0.2 + 0.1 * no, -lx * 0.5 + step * 0.5);
      b.turn('neck', p * 0.4 + 0.25 * nod - 0.02 * hold, y * 0.22 + 0.16 * no, 0.03 * drift(t * 0.3, 2));
      b.turn('head', p * 0.5 + 0.3 * nod + 0.1 * tight - 0.03 * hold, y * 0.24 + 0.2 * no, 0.04 * drift(t * 0.26, 6) * awake);

      // two words at a time, and then a long nothing
      word = n.talk > 0.3 ? fract(word + dt / 5.2) : 0.6;
      const says = n.talk * max(hill(0.02, 0.07, 0.13, 0.2, word), hill(0.22, 0.27, 0.36, 0.46, word)),
        lips = clamp(open.to(0.08 * heed + says, dt)), hum = 0.85 + 0.15 * sin(t * 13);
      more.x = 0.05 + 1.15 * lips * hum;

      // sleeves rest on the belly, and go up and down with it
      for (const [side, s] of [['l', 1], ['r', -1]] as const) {
        b.turn(
          `arm_${side}`, -0.05 * hold * awake - 0.16 * says - 0.1 * heed + lz * 0.4, s * (0.05 * tight),
          s * (0.03 * hold + 0.14 * heed + 0.12 * tight) + lx * 0.3
        );
        b.turn(`fore_${side}`, -0.04 * hold - 0.2 * says * (s > 0 ? 1 : 0.4), s * -0.1 * says, 0);
        b.turn(`hand_${side}2`, 0.06 * sin(t * 0.78 - 0.8), s * 0.06 * sin(t * 0.5 + s), 0);
      }
      // the ruff opens from the middle outwards with every breath, wide when it listens, and shuts when something hurts
      const mid = (fins.length - 1) / 2;
      fins.forEach((i, k) => {
        const late = abs(k - mid) * 0.32, rise = 0.12 * sin(t * 0.78 - late) * awake + 0.09 * sin(t * 2.2 - late * 2) * says,
          lean = 0.04 - 0.34 * heed + 0.26 * doze - rise + 0.4 * fall;
        const o = out[k];
        b.bones[i].quaternion.setFromAxisAngle(vec(o.z, 0, -o.x), lean - 0.42 * clamp(tight));
        b.bones[i].quaternion.multiply(turnOf(0, 0.1 * sin(t * 0.6 + k * 1.3) * awake, 0));
      });
      // the hem feels its way over the ground, one fold after the other
      hems.forEach((i, k) => {
        const o = out[fins.length + k], a = atan2(o.x, o.z), wave = sin(a * 3 - t * mix(0.5, 4.2, n.walk)),
          ripple = (0.012 + 0.055 * n.walk) * wave, front = o.z * n.walk;
        b.bones[i].position.add(
          vec(
            o.x * (ripple * 1.4 + 0.05 * hold * 0.4), max(-0.06, 0.05 * n.walk * max(0, sin(a * 3 - t * 4.2 + 1.2)) - 0.03 * fall),
            o.z * (ripple * 1.4) + 0.06 * front
          )
        );
      });
    },
  };
};

/**
 * Moss that remembers. Every cell of a net over its skin holds one print; it sinks in, stays for a while, is grown over, and then the
 * moss remembers something else. `uMore.x`: how busily it is remembering, `uMore.y`: how deep the hand in its middle is.
 */
PAINT.moss = {
  bend: /* glsl */ `
if (part == 0 && aLife.y > .4 && aLife.y < .6) {
  float k = max(0., position.y - .2) * .02, when = uGlow.w * 1.6 + aLife.x * 20. + position.x * 3.;
  transformed += vec3(sin(when), 0., cos(when * .8)) * k; }`,
  head: /* glsl */ `
float dot2(vec2 p, vec2 a, vec2 r) { return (length((p - a) / r) - 1.) * min(r.x, r.y); }
float bar(vec2 p, vec2 a, vec2 b, float r) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)) - r; }
/* prints, in metres, about the middle of a cell: below 0 is where something pressed */
float bareFoot(vec2 p) {
  float d = min(dot2(p, vec2(.004, -.085), vec2(.030, .040)), dot2(p, vec2(-.004, .035), vec2(.045, .040)));
  d = min(d, bar(p, vec2(.014, -.07), vec2(.016, .02), .021));
  d = min(d, dot2(p, vec2(-.031, .096), vec2(.017, .021)));
  for (int i = 0; i < 4; i++) {
    float k = float(i); d = min(d, dot2(p, vec2(-.004 + .0165 * k, .101 - .0085 * k * (.6 + .25 * k)), vec2(.0095 - .0008 * k, .012)));
  } return d;
}
float boot(vec2 p) {
  float sole = min(dot2(p, vec2(0., .045), vec2(.052, .085)), max(dot2(p, vec2(0., -.085), vec2(.042, .050)), -.4)), gap = abs(p.y + .036)
    - .012, bars = abs(fract(p.y * 34.) - .5) / 34. - .0085;
  return max(max(sole, -gap), step(.0, p.y + .03) * bars);
}
float handPrint(vec2 p) {
  float d = dot2(p, vec2(0., -.035), vec2(.050, .054));
  for (int i = 0; i < 4; i++) {
    float k = float(i) - 1.5; d = min(d, bar(p, vec2(k * .024, .01), vec2(k * .034, .098 - .011 * k * k - .004 * k), .0108));
  } return min(d, bar(p, vec2(-.036, -.045), vec2(-.083, .012), .0125));
}
float paw(vec2 p) {
  float d = dot2(p, vec2(0., -.045), vec2(.036, .030));
  for (int i = -1; i < 2; i++) {
    float k = float(i); d = min(d, bar(p, vec2(k * .022, -.02), vec2(k * .066, .082 - .022 * abs(k)), .014 - .003 * abs(k)));
    d = min(d, dot2(p, vec2(k * .075, .108 - .024 * abs(k)), vec2(.006, .012)));
  } return d;
}
float hoof(vec2 p) {
  p.x = abs(p.x); return min(max(dot2(p, vec2(.012, .01), vec2(.040, .066)), .006 - p.x), dot2(p, vec2(.024, -.085), vec2(.011, .015)));
}
float track(vec2 p) {
  float v = abs(fract(p.y * 17. + abs(p.x) * 9.) - .5) / 17. - .013;
  return max(max(abs(p.x) - .058, .006 - abs(p.x)), max(v, abs(p.y) - .17));
}
float fern(vec2 p) {
  float d = bar(p, vec2(0., -.13), vec2(0., .125), .0035), k = clamp(floor((p.y + .115) / .022 + .5), 0., 9.), y = -.115 + k * .022,
    l = .062 * (1. - k / 11.);
  return min(d, bar(vec2(abs(p.x), p.y), vec2(0., y), vec2(l, y + l * .55), .0062));
}
float spiral(vec2 p) {
  float r = length(p), a = atan(p.y, p.x) / 6.2832, t = log(max(r, .004) / .012) / .82 - a, d = abs(fract(t + .5) - .5) * r * .82;
  return max(d - r * .15 - .002, r - .092);
}
float cogPrint(vec2 p) {
  float r = length(p), a = atan(p.y, p.x), t = smoothstep(-.3, .3, sin(a * 9.)); return max(r - .070 - .017 * t, .030 - r);
}
float bell(vec2 p) { p.y *= .72; float r = length(p); return min(abs(r - .082) - .012, r - .026); }
float printed(vec2 p, float kind) {
  if (kind < 1.) return bareFoot(p); if (kind < 2.) return boot(p); if (kind < 3.) return handPrint(p); if (kind < 4.) return paw(p);
  if (kind < 5.) return hoof(p);
  if (kind < 6.) return track(p); if (kind < 7.) return fern(p); if (kind < 8.) return spiral(p); if (kind < 9.) return cogPrint(p);
  return bell(p);
}
const vec2 NET = vec2(9., 9.);
/* x: how deep something has pressed here, y: the edge it pushed up, z: how fresh it is */
vec3 prints(vec2 own, vec2 size) {
  vec2 g = own.yx * NET; vec3 sum = vec3(0.);
  for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) {
    vec2 id = floor(g) + vec2(i, j), key = vec2(mod(id.x, NET.x), id.y); vec3 h = hash3(vec3(key, 3.));
    float clock = uGlow.w * (.030 + .022 * h.x) + h.y * 9., turn = floor(clock), age = clock - turn; vec3 q = hash3(vec3(key, turn + 11.));
    vec2 p = (id + .5 + (q.xy - .5) * .5 - g) * -size; float a = q.z * 6.2832;
    p = vec2(cos(a) * p.x + sin(a) * p.y, cos(a) * p.y - sin(a) * p.x) / (.92 + .5 * h.z);
    if (dot(p, p) > .05 || id.y < 1.) continue;
    float life = smoothstep(0., .08, age) * smoothstep(1., .62, age) * step(hash1(vec3(key, turn)), .80),
      d = printed(p, floor(hash1(vec3(key, turn + 5.)) * 10.));
    sum.x = max(sum.x, smoothstep(.0055, -.0075, d) * life); sum.y = max(sum.y, exp(-pow((d - .011) / .008, 2.)) * life);
    sum.z = max(sum.z, smoothstep(.0055, -.0075, d) * life * smoothstep(.35, .0, age));
  }
  return sum;
}
/* the one that was made last, or that will be made next: a hand in the middle of its chest */
float palm(vec2 own, vec2 size) { vec2 p = (own.yx * NET - vec2(.25, .555) * NET) * size; p.x = -p.x; return handPrint(p / 1.75) * 1.75; }
vec2 cell() { return vec2(1. / max(length(slope(vOwn.y * NET.x)), .5), 1. / max(length(slope(vOwn.x * NET.y)), .5)); }
float skinHeight(vec2 own, vec2 size) {
  vec3 k = prints(own, size); float h = palm(own, size);
  return .020 * k.y - .034 * k.x + uMore.y * (.016 * exp(-pow((h - .018) / .013, 2.)) - .040 * smoothstep(.010, -.012, h));
}
float cushions(vec3 p) {
  vec3 c = cells(p * 15. + blur3(p * 5.) * 1.2);
  return .013 * smoothstep(.0, .6, c.y) * (.5 + c.z) + .007 * blur3(p * 52.); }`,
  colour: /* glsl */ `
if (part == 4) {
  vec3 c = cells(vObj * 15. + blur3(vObj * 5.) * 1.2); float crease = smoothstep(.20, .0, c.y); diffuseColor.rgb *= .80 + .40 * c.z;
  diffuseColor.rgb *= 1. - .40 * crease; diffuseColor.rgb *= .78 + .46 * blur3(vObj * 71.);
  if (vOwn.w > .9) {
    vec2 size = cell(); vec3 k = prints(vOwn.xy, size);
    float h = palm(vOwn.xy, size), deep = max(k.x, uMore.y * smoothstep(.010, -.012, h)),
      rim = max(k.y, uMore.y * exp(-pow((h - .018) / .013, 2.)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.030, .021, .012) * (.7 + .7 * blur3(vObj * 38.)), deep * .90);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.20, .25, .070), rim * .60);
  }
}`,
  shape: /* glsl */ `
if (part == 4) {
  RELIEF(normal, cushions, fine(.03))
  if (vOwn.w > .9) {
    vec2 size = cell(), o = vOwn.xy; float h0 = skinHeight(o, size);
    normal = tilted(normal, slopeOf(skinHeight(o + dFdx(o), size) - h0, skinHeight(o + dFdy(o), size) - h0));
  }
  roughnessFactor = .92; metalnessFactor = 0.;
}`,
  glow: /* glsl */ `
if (part == 4) {
  float k = 1. - facing(); totalEmissiveRadiance += diffuseColor.rgb * vec3(.85, 1.05, .55) * (.05 + .30 * k * k);
  if (vOwn.w > .9) {
    vec2 size = cell(); vec3 q = prints(vOwn.xy, size); float h = palm(vOwn.xy, size);
    totalEmissiveRadiance += uLine * uGlow.x
      * (q.z * (.015 + .16 * uMore.x) + uMore.y * uMore.z * (smoothstep(.0, -.03, h) * .22 + .16 * exp(-pow((h - .004) / .006, 2.))));
  }
}`,
};
/** The Palimpsest. It does not walk: it sinks where it is and comes up where it wants to be. */
MINDS.moss = b => {
  const AWAY: Pose = { arm_1: [0.15, 0.25, 0.1], palm: [0.4, 0, 0], fingers: [0.9, 0, 0] };
  const GREET: Pose = { arm_1: [-0.12, 0.1, -0.08], arm_2: [-0.2, 0, 0], palm: [-0.1, 0, 0], fingers: [-0.12, 0, 0] };
  const yaw = new Spring(0.3, 0.7), pitch = new Spring(0.35, 0.7), swayX = new Spring(0.4, 0.3), swayZ = new Spring(0.4, 0.3),
    sunk = new Spring(0.6, 0.85), reach = new Spring(0.45, 0.6), dent = new Spring(1.1, 0.4), more = b.light.uMore.value;
  const rises = [1, 2, 3, 4, 5].map(k => b.bone(`rise_${k}`));
  let busy = 0, press = 0;
  return {
    eye: 'rise_4', blow: 2, fall: 3.2, rise: 3.4,
    move(n) {
      const { dt, t } = n, fall = ease(0, 1, n.down), awake = 1 - fall;
      if (n.struck) { dent.speed += 2.2 * n.hurt; swayZ.speed -= 0.5; swayX.speed += 0.4 * n.side; }
      // on its way it is only a swelling in the ground
      const deep = sunk.to(max(fall * 0.98, 0.9 * n.walk), dt), d = clamp(deep, -0.08, 1), hit = dent.to(0, dt),
        up = 1 - 0.84 * d + 0.012 * sin(t * 0.7) - 0.06 * hit;
      b.swell('root', 1 + 0.28 * d + 0.06 * hit, max(0.12, up), 1 + 0.34 * d + 0.06 * hit);
      b.shift('root', 0, 0.03 * n.walk * abs(sin(t * 5)), 0);

      const y = yaw.to(clamp(n.yaw, -1.2, 1.2) * n.keen * awake, dt),
        p = pitch.to((clamp(n.pitch, -0.3, 0.5) * 0.5 + 0.1) * n.keen * awake, dt);
      const x = swayX.to(0.05 * drift(t * 0.31, n.seed * 9), dt), z = swayZ.to(0.05 * drift(t * 0.27, n.seed * 6) - 0.05 * n.vz, dt),
        nod = n.nod < 0 ? 0 : sin(n.nod * PI), no = n.no < 0 ? 0 : sin(n.no * TAU) * (1 - n.no);
      rises.forEach((i, k) => {
        const u = (k + 1) / 5, late = t * 0.6 - k * 0.7, air = 0.035 * sin(late) * awake + 0.05 * n.talk * sin(t * 2.4 - k * 0.9);
        b.bones[i].quaternion.copy(
          turnOf(
            (p * 0.3 + z * 0.7 + 0.26 * nod * u + 0.14 * n.talk * u * 0.4) * (1 - d) - 0.1 * d, y * 0.2 + 0.15 * no,
            -x * 0.7 + 0.05 * sin(t * 0.43 - k) * awake
          )
        );
        b.bones[i].scale.set(1 + air, 1, 1 + air);
        // what one bone swells by, the next one takes back, so that a bulge travels upwards
        if (k) b.bones[i].scale.multiply(vec(1 / (1 + 0.035 * sin(late + 0.7) * awake), 1, 1 / (1 + 0.035 * sin(late + 0.7) * awake)));
      });

      // the hand: it grows out of its side when there is somebody to give it to
      const near = b.look && n.far < 7 ? 0.35 : 0,
        out = clamp(reach.to(max(n.talk, nod, near * 0.8, n.aim * 0.6) * awake * (1 - n.walk), dt), 0, 1.1), wave = n.talk * sin(t * 1.7);
      b.pose([AWAY, 1], [GREET, clamp(out)]);
      b.swell('arm_1', mix(0.34, 1, ease(0, 1, out)));
      b.turn('arm_1', 0.06 * sin(t * 0.8), 0.12 * wave, 0.08 * wave);
      b.turn('palm', 0.12 * wave, 0.1 * sin(t * 0.9), 0.12 * sin(t * 1.1) * out);
      b.turn('fingers', 0.12 * sin(t * 1.4) - 0.2 * wave, 0, 0);

      busy += (max(n.talk, 0.5 * n.hurt) - busy) * (1 - exp(-dt * 1.5));
      press += ((0.25 + 0.75 * max(n.talk, n.keen * (b.look ? 0.8 : 0.2), nod)) * awake - press) * (1 - exp(-dt * 0.8));
      more.set(busy, press, 0.4 + 0.6 * busy + 0.15 * sin(t * 2.1), 0);
    },
  };
};
