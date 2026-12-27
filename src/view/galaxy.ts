// The star map. Every system the programme knows is a small model of itself: a star, its planets, one gate, in a hexagon
// of its own, with dark space between it and the next. It is given a list of systems and keeps the picture in step.
// It knows nothing about the rules.
import { ATTRS, dress, kindOf, planetGeometry, smallPlanetGeometry, planetMaterial } from './planets.ts';
import { CODA } from '../core/hex.ts';
import { makeDeepField, makeSpiral, skyTile } from './cosmos.ts';
import * as THREE from 'three';
import type { BiomeId } from '../core/ids.ts';
import { OPENING } from './gate-shape.ts';
import { geometry, has } from './models.ts';

import { RISE, shared, surfaceMaterial } from './surface.ts';

export type StarKind = 'amber' | 'gold' | 'white' | 'blue' | 'red' | 'twin';
export interface PlanetView { biome: BiomeId | 'earth'; look: number; /** There is still something here to look at. */ left: boolean }
export interface SystemView {
  i: number; q: number; r: number; home: boolean;
  /** 0: a light in the sky. 1: a signal, still behind the fog. 2: we have the address. 3: we have been there. */
  know: 0 | 1 | 2 | 3;
  /** How much of its address has been worked out, 0 to 1. The fog thins as it grows. */
  part: number;
  star: StarKind; look: number;
  planets: { biome: string; look: number; /** Still something to find. */ left: boolean }[];
  silent: boolean; /** The colour of whoever holds it. */ owner: string | null; station: boolean;
  /** Something of ours works there and sends things home. */ busy: boolean;
  /** In the small galaxy beyond the rim, and the one gate there that ours can reach. */ coda?: boolean; cross?: boolean;
}
export interface Hit { i: number; /** -1: the system as a whole. */ planet: number }

/** Half the width of a hexagon, and of the space it stands in. The difference is the dark between two systems. */
export const EDGE = 0.64, CELL = 0.866;
export const spot = (q: number, r: number): THREE.Vector3 => new THREE.Vector3(1.73205 * (q + r / 2), 0, 1.5 * r);
const hexDist = (x: number, z: number): number => Math.max(Math.abs(x), Math.abs(x) * 0.5 + Math.abs(z) * 0.866);
const STAR: Record<StarKind, { color: string; light: string; size: number }> = { amber: { color: '#ff9a3c', light: '#ffc48a', size: 0.095 }, gold: { color: '#ffc65c', light: '#ffe2b0', size: 0.093 }, white: { color: '#ffe9cf', light: '#fff4e6', size: 0.086 }, blue: { color: '#8fbcff', light: '#cfe0ff', size: 0.108 }, red: { color: '#ff5a34', light: '#ffa184', size: 0.074 }, twin: { color: '#ffb257', light: '#ffd9ae', size: 0.058 } };
/** Radians a second along an orbit. The Earth needs ten minutes, whatever is farther out needs longer, and a moon needs two. */
const pace = (orbit: number, moon = false): number => (Math.PI * 2) / (moon ? 120 : Math.max(330, Math.min(3000, 600 * (orbit / 0.19) ** 1.5)));

export const seat = (y: number, mood: number): number => y - RISE * mood;
/** One step towards open or dark: there in about a quarter of a second. */
export const toward = (now: number, on: boolean, dt: number): number => now + ((on ? 1 : 0) - now) * (1 - Math.exp(-dt * 12));

interface Body { near: string; far: string; orbit: number; size: number; phase: number; spin: number; lean: number; planet: number; gate: boolean; /** Goes round another body instead of the star. */ round: number; ring: string; belt: boolean }
const lcg = (seed: number) => { let s = ((seed * 48271) % 2147483646) + 1; for (let i = 0; i < 3; i++) s = (s * 16807) % 2147483647; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

/** The model that stands for a planet, near by. */
export const globeOf = (p: { biome: string; look: number }): string => (p.biome === 'earth' ? 'globe_earth' : `globe_${p.biome}_${1 + (p.look % 2)}`);
/** Our own system, from the inside out. Sizes and distances are squeezed, or the Earth would be smaller than a pixel, but the order and the differences are right. */
const SOL: { name: string; orbit: number; size: number; ring?: string }[] = [
  { name: 'mercury', orbit: 0.122, size: 0.0072 }, { name: 'venus', orbit: 0.152, size: 0.0142 }, { name: 'earth', orbit: 0.194, size: 0.0155 }, { name: 'mars', orbit: 0.236, size: 0.0102 }, { name: 'belt', orbit: 0.264, size: 0.012 },
  { name: 'jupiter', orbit: 0.326, size: 0.041 }, { name: 'saturn', orbit: 0.446, size: 0.034, ring: '1' }, { name: 'uranus', orbit: 0.546, size: 0.0225 }, { name: 'neptune', orbit: 0.6, size: 0.0215 },
];
/** How far a ring reaches, in sizes of its planet. */
const RING = 2.08;
/** What goes round this star, always the same for the same system: worlds of rock near the star, giants farther out, and room between them all. */
export function bodies(s: Pick<SystemView, 'home' | 'look' | 'planets' | 'star'>): Body[] {
  const r = lcg(s.look + 11), out: Body[] = [], start = r() * 6.283;
  const add = (b: Partial<Body>, model: string): number => { out.push({ near: `globe_${model}`, far: `far_${model}`, orbit: 0, size: 0.02, phase: 0, spin: 0.018 + r() * 0.016, lean: -0.3 - r() * 0.12, planet: -1, gate: false, round: -1, ring: '', belt: false, ...b }); return out.length - 1; };
  const moon = (at: number, size: number, orbit: number, kind = 1 + Math.floor(r() * 3)): void => { add({ round: at, orbit, size, phase: r() * 6.283 }, `moon_${kind}`); };
  if (s.home) {
    SOL.forEach((b, k) => { const phase = start + k * 2.4, own = b.name === 'earth'; if (b.name === 'belt') { add({ orbit: b.orbit, belt: true, phase }, 'moon_1'); return; } const at = add({ orbit: b.orbit, size: b.size, phase, planet: own ? 0 : -1, gate: own, ring: b.ring ?? '', lean: b.ring ? 0.42 : -0.34 }, b.name); if (own) add({ round: at, orbit: 0.027, size: 0.0044, phase: 2.2 }, 'moon1'); });
    return out;
  }
  // the order: the world with the gate somewhere in the middle, other rock on either side, one or two giants outside
  type Slot = { size: number; wide: number; make: (orbit: number, phase: number) => void };
  const rock = (): Slot => { const size = 0.0065 + r() * 0.006; return { size, wide: size, make: (orbit, phase) => { add({ orbit, phase, size }, `moon_${1 + Math.floor(r() * 3)}`); } }; };
  const giant = (): Slot => { const ring = r() < 0.5, size = ring ? 0.027 + r() * 0.007 : 0.032 + r() * 0.01, g = 1 + Math.floor(r() * 3); return { size, wide: ring ? size * RING : size + 0.014, make: (orbit, phase) => { const at = add({ orbit, phase, size, ring: ring ? `${g}` : '', lean: 0.34 + r() * 0.2 }, `giant_${g}`); if (!ring && r() < 0.7) moon(at, 0.005 + r() * 0.002, size + 0.011); } }; };
  const belt = (): Slot => ({ size: 0.012, wide: 0.013, make: (orbit, phase) => { add({ orbit, phase, belt: true }, 'moon_1'); } });
  const worlds = s.planets.map((p, k): Slot => { const size = (k ? 0.0145 + r() * 0.004 : 0.0175) * (p.biome === 'hulk' ? 0.95 : 1), pet = r() < 0.4; return { size, wide: size + (pet ? 0.014 : 0), make: (orbit, phase) => { const at = add({ orbit, phase, size, planet: k, gate: k === 0, spin: p.biome === 'hulk' ? 0.008 : 0.018 + r() * 0.014 }, `${p.biome}_${1 + (p.look % 2)}`); if (pet) moon(at, 0.0034 + r() * 0.0014, size + 0.0095); } }; });
  const inner = [rock(), ...worlds.slice(1).filter((_, k) => k % 2 === 0)], outer = [...worlds.slice(1).filter((_, k) => k % 2 === 1), ...(r() < 0.55 ? [belt()] : []), giant(), ...(r() < 0.6 ? [giant()] : []), ...(r() < 0.35 ? [rock()] : [])];
  const row = [...inner, worlds[0], ...outer], from = STAR[s.star].size + (s.star === 'twin' ? 0.085 : 0.022), to = 0.605, solid = row.reduce((n, b) => n + b.wide * 2, 0), gap = Math.max(0.006, (to - from - solid) / row.length), tight = Math.min(1, (to - from) / (solid + gap * row.length));
  let at = from; row.forEach((b, k) => { at += (gap * (0.7 + r() * 0.6) * 0.5 + b.wide) * tight; b.make(at, start + k * 2.4 + (r() - 0.5) * 0.4); at += (gap * 0.5 + b.wide) * tight; });
  return out;
}

const GLSL = /* glsl */ `
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * n2(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= .5; } return s; }`;
const QUAD = () => new THREE.PlaneGeometry(2, 2);

/** One kind of thing, drawn many times. Grows when it has to. */
class Swarm {
  mesh!: THREE.InstancedMesh; n = 0; private room = 0; readonly own: Record<string, THREE.InstancedBufferAttribute> = {}; private readonly m = new THREE.Matrix4();
  private readonly scene: THREE.Scene; private readonly geo: THREE.BufferGeometry; private readonly mat: THREE.Material; private readonly more: Record<string, number>; private readonly order: number;
  constructor(scene: THREE.Scene, geo: THREE.BufferGeometry, mat: THREE.Material, more: Record<string, number> = {}, order = 0, room = 24) { this.scene = scene; this.geo = geo; this.mat = mat; this.more = more; this.order = order; this.grow(room); }
  private grow(room: number): void {
    const old = this.mesh, was = { ...this.own }, g = new THREE.BufferGeometry(); g.setIndex(this.geo.index); for (const k of Object.keys(this.geo.attributes)) g.setAttribute(k, this.geo.attributes[k]);
    for (const [k, size] of Object.entries(this.more)) { const a = new THREE.InstancedBufferAttribute(new Float32Array(room * size), size); a.setUsage(THREE.DynamicDrawUsage); if (was[k]) (a.array as Float32Array).set(was[k].array as Float32Array); g.setAttribute(k, a); this.own[k] = a; }
    this.mesh = new THREE.InstancedMesh(g, this.mat, room); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.renderOrder = this.order; if (old) { (this.mesh.instanceMatrix.array as Float32Array).set(old.instanceMatrix.array as Float32Array); this.scene.remove(old); old.dispose(); } this.scene.add(this.mesh); this.room = room;
  }
  begin(): void { this.n = 0; }
  put(m: THREE.Matrix4 | null, more: Record<string, number[]> = {}): void { if (this.n >= this.room) this.grow(Math.ceil(this.room * 1.6) + 4); this.mesh.setMatrixAt(this.n, m ?? this.m); for (const k in more) { const a = this.own[k]; (a.array as Float32Array).set(more[k], this.n * a.itemSize); } this.n++; }
  end(): void { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true; for (const k in this.own) this.own[k].needsUpdate = true; }
}

interface Place { s: SystemView; at: THREE.Vector3; bodies: Body[]; here: THREE.Vector3[]; born: number; stir: number; /** 0 dark, 1 a door. */ shine: number; /** Where shine is going. */ open: boolean; warm: number; /** Fog that is still over it, 0 to 1. */ fog: number; key: string }

export class Galaxy {
  readonly scene = new THREE.Scene(); readonly places = new Map<number, Place>(); /** Simpler picture for slower machines. */ lean = false;
  private readonly globe = surfaceMaterial({ states: true, starlit: true }); /** The wheels of the Coda. */ private readonly paleWheel = surfaceMaterial({ states: true, starlit: true }); private readonly globes = new Map<string, Swarm>(); private readonly stars: Swarm; private readonly halos: Swarm; private readonly sparks: Swarm; private readonly planets: Swarm; /** Planets that are small on the screen. */ private readonly specks: Swarm; private readonly plates: Swarm; private readonly marks: Swarm; private readonly fog: Swarm; private readonly orbits: Swarm; private readonly water: Swarm; private readonly rings: Swarm; private readonly arcs: Swarm; private readonly deep: THREE.Mesh;
  private readonly pulses = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -1, 0)); private readonly tints = Array.from({ length: 6 }, () => new THREE.Color(1, 1, 1)); private next = 0;
  private readonly coda: { group: THREE.Group; on: { value: number } }; private codaTo = 0; private readonly look = new THREE.Vector3(); private readonly qf = new THREE.Quaternion(); private hover: Hit | null = null; private held: Hit | null = null; private readonly line: THREE.Mesh; private readonly lineU = { uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uOn: { value: 0 }, uC: { value: new THREE.Color('#ffd9a0') }, uTime: shared.uTime, uAspect: { value: 1.7 } }; private lineTo = 0;
  private readonly frustum = new THREE.Frustum(); private readonly ball = new THREE.Sphere(new THREE.Vector3(), 0.95); private readonly m = new THREE.Matrix4(); private readonly p = new THREE.Vector3(); private readonly qn = new THREE.Quaternion(); private readonly sc = new THREE.Vector3(); private readonly e = new THREE.Euler(); private readonly c = new THREE.Color(); private readonly m4 = new THREE.Matrix4();

  constructor() {
    (this.paleWheel.userData as { uPale: { value: number } }).uPale.value = 1;
    const s = this.scene, u = { uTime: shared.uTime }, add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;
    this.deep = this.makeDeep(); s.background = new THREE.Color('#020306'); s.add(makeDeepField(), this.deep); const far = spot(...CODA); this.coda = makeSpiral(far.x, far.z, 5.6); s.add(this.coda.group);
    // the hexagon a system stands in: a thin line, a little light on the floor, a tint when somebody lives here
    this.plates = new Swarm(s, QUAD().rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...add, uniforms: u, vertexShader: `attribute vec4 aLook, aMood, aGlow; varying vec2 vP; varying vec4 vL, vM, vG; void main() { vP = position.xz; vL = aLook; vM = aMood; vG = aGlow; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }`,
      fragmentShader: /* glsl */ `varying vec2 vP; varying vec4 vL, vM, vG; uniform float uTime; ${GLSL}
void main() { // aLook: colour, how strongly owned. aMood: known, hover, held, silent. aGlow: the star's colour, how much of it
  vec2 a = abs(vP); float d = max(a.x, a.x * .5 + a.y * .866), px = fwidth(d), r = length(vP), A = ${EDGE.toFixed(3)}, off = d - A, line = smoothstep(px * 1.5 + .0028, px * .35, abs(off)), glow = exp(-abs(off) * (off > 0. ? 34. : 15.));
  float corner = smoothstep(.93, 1., r * .866 / A), sensed = 1. - step(1.5, vM.x), ang = atan(vP.y, vP.x), part = clamp((vM.x - 1.) / .49, 0., 1.) * sensed, drawn = step(fract(ang / 6.28318 + .25), part) * sensed, dash = mix(1., max(smoothstep(.35, .5, abs(fract(ang * 9.5493) - .5)), drawn), sensed); // the outline fills up while the address is worked out
  float inside = smoothstep(px, -px, off), rim = inside * smoothstep(.30, 0., -off), pool = exp(-r * r * 9.) * inside;
  float seen = smoothstep(2.2, 2.8, vM.x); vec3 line3 = mix(vL.rgb, vec3(1., .86, .62), vM.z * .8) * (.17 + seen * .10 + vL.w * .62 + corner * (.55 + vL.w * .4) + vM.y * .6 + vM.z * .75) * mix(1., .5, sensed);
  vec3 c = line3 * line * dash + vL.rgb * glow * (.022 + vL.w * .10 + vM.y * .08 + vM.z * .07) * mix(1., .3, sensed) + vL.rgb * rim * rim * (.012 + vL.w * .16 + vM.y * .06) * mix(1., .35, sensed) + vG.rgb * pool * vG.a * .085 + vG.rgb * inside * vG.a * .006;
  c += vec3(.32, .85, .78) * line * drawn * .55;
  float inner = smoothstep(px * 1.5 + .003, px * .4, abs(d - A + .035)) * vM.z; c += vec3(1., .80, .50) * inner * .5;
  c = mix(c, vec3(dot(c, vec3(.33))) * vec3(.55, .62, .72), vM.w * .9); gl_FragColor = vec4(c, 1.); }` }), { aLook: 4, aMood: 4, aGlow: 4 }, 1, 64);
    // the fog over a signal without an address
    this.fog = new Swarm(s, QUAD().rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...u, uTile: skyTile }, vertexShader: `attribute vec4 aFog; varying vec2 vP; varying vec4 vF; void main() { vP = position.xz; vF = aFog; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }`,
      fragmentShader: /* glsl */ `varying vec2 vP; varying vec4 vF; uniform float uTime; uniform sampler2D uTile;
void main() { // aFog: how much is left, a seed, silent. Thick in the middle, torn at the edges, and never quite still
  vec2 a = abs(vP); float off = max(a.x, a.x * .5 + a.y * .866) - ${EDGE.toFixed(3)}, t = uTime * .007, r = length(vP); vec4 far = texture2D(uTile, vP * .11 + vF.y * .137 + vec2(t, -t * .6)), mid = texture2D(uTile, vP * .29 + far.rg * .30 + vF.y * .31 - vec2(t * 1.5, t)), fine = texture2D(uTile, vP * .74 + mid.rg * .16 + vec2(-t, t * 2.));
  float n = far.g * .50 + mid.g * .34 + fine.g * .16, body = smoothstep(.10, -.34, off + (n - .5) * .62), hold = vF.x * 1.25, thick = smoothstep(1.02 - hold, 1.55 - hold, n + body * .62), wisp = pow(mid.r, 1.7) * .60 + pow(fine.r, 2.2) * .30;
  vec3 c = mix(vec3(.010, .016, .028), vec3(.060, .082, .120), n * n * 1.7) + vec3(.080, .105, .150) * wisp * body; c = mix(c, c * .35, vF.z); gl_FragColor = vec4(c, clamp(thick * body * 1.12, 0., .95)); }` }), { aFog: 4 }, 5, 40);
    this.orbits = new Swarm(s, ringGeometry(), new THREE.ShaderMaterial({ ...add, uniforms: u, side: THREE.DoubleSide, vertexShader: `attribute vec4 aRing, aInk; varying float vA, vS; varying vec4 vI; varying float vDot; void main() { float a = position.x, side = position.y; vec3 c = instanceMatrix[3].xyz + vec3(cos(a), 0., sin(a)) * aRing.x; vec4 v = viewMatrix * vec4(c, 1.); float w = max(.0016, -v.z * .00052) * aRing.w; c += vec3(cos(a), 0., sin(a)) * side * w * 1.5; vA = a - aRing.y; vS = side * 1.5; vI = aInk; vDot = aRing.z; gl_Position = projectionMatrix * viewMatrix * vec4(c, 1.); }`,
      fragmentShader: `varying float vA, vS; varying vec4 vI; varying float vDot; void main() { float back = mod(-vA, 6.28318), k = .20 + .85 * exp(-back * 1.25); if (vDot > .5) k = .5 * smoothstep(.30, .12, abs(fract(vA * vDot) - .5)); gl_FragColor = vec4(vI.rgb * vI.a * k * smoothstep(1.5, .5, abs(vS)), 1.); }` }), { aRing: 4, aInk: 4 }, 2, 160);
    this.stars = new Swarm(s, new THREE.IcosahedronGeometry(1, 5), new THREE.ShaderMaterial({ uniforms: u, vertexShader: `attribute vec4 aHue; varying vec3 vN, vO, vV; varying vec4 vC; void main() { vO = position; vC = aHue; vec4 w = instanceMatrix * vec4(position, 1.); vN = normalize(mat3(instanceMatrix) * position); vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `varying vec3 vN, vO, vV; varying vec4 vC; uniform float uTime;
float h3(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
void main() { vec3 n = normalize(vO); float t = uTime * .10, f = max(dot(normalize(vN), normalize(vV)), 0.), a = n3(n * 4. + vec3(t, 0., -t)), b = n3(n * 11. + a * 2.4 + vec3(0., t * 1.6, 0.)), c = 1. - abs(2. * n3(n * 21. + b * 1.8 - t) - 1.), grain = b * .55 + c * .45, spot = smoothstep(.70, .80, n3(n * 3.1 + 7. - t * .3)) * smoothstep(.2, .6, f);
  vec3 deep = vC.rgb * vC.rgb, hot = mix(vC.rgb, vec3(1.), .55), col = mix(deep * 1.25, hot * 1.9, smoothstep(.16, .74, grain)) * (.72 + .55 * pow(f, .6)); col = mix(col, deep * .62, spot * .42); col += vC.rgb * pow(1. - f, 2.2) * 1.9; // a ball of light: its edge glows, its spots are only darker fire
  vec3 ash = vec3(.050, .052, .058) * (.5 + grain) + vec3(.9, .22, .05) * pow(smoothstep(.62, .95, grain), 2.) * .5; gl_FragColor = vec4(mix(col, ash, vC.a), 1.); }` }), { aHue: 4 }, 0, 80);
    this.halos = new Swarm(s, QUAD(), new THREE.ShaderMaterial({ ...add, uniforms: u, vertexShader: `attribute vec4 aHue; varying vec2 vP; varying vec4 vC; varying float vS; void main() { vP = position.xy; vC = aHue; float size = length(instanceMatrix[0].xyz); vec4 v = viewMatrix * vec4(instanceMatrix[3].xyz, 1.); vS = instanceMatrix[3].x * 3. + instanceMatrix[3].z; v.xy += position.xy * size; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `varying vec2 vP; varying vec4 vC; varying float vS; uniform float uTime; void main() { float r = length(vP); if (r > 1.) discard; float a = atan(vP.y, vP.x), fade = (1. - r) * (1. - r), ray = pow(abs(cos(a * 2. + .3 + vS)), 60.) * .30 + pow(abs(cos(a * 3. - .2 + vS * 2.)), 90.) * .16, k = exp(-r * r * 30.) * .85 + .020 / (r * r + .018) * fade + ray * exp(-r * 5.) * fade; gl_FragColor = vec4(vC.rgb * k * vC.a * (.96 + .04 * sin(uTime * 1.7 + vS)), 1.); }` }), { aHue: 4 }, 3, 80);
    const cover = planetMaterial(); this.planets = new Swarm(s, planetGeometry(), cover, ATTRS, 1, 30); this.specks = new Swarm(s, smallPlanetGeometry(), cover, ATTRS, 1, 160);
    this.sparks = new Swarm(s, QUAD(), new THREE.ShaderMaterial({ ...add, uniforms: u, vertexShader: `attribute vec4 aHue; varying vec2 vP; varying vec4 vC; varying float vS; void main() { vP = position.xy; vC = aHue; vS = instanceMatrix[3].x * 5. + instanceMatrix[3].z * 3.; vec4 v = viewMatrix * vec4(instanceMatrix[3].xyz, 1.); v.xy += position.xy * length(instanceMatrix[0].xyz); gl_Position = projectionMatrix * v; }`,
      fragmentShader: `varying vec2 vP; varying vec4 vC; varying float vS; uniform float uTime; void main() { float r = length(vP), px = fwidth(vP.x); if (r > 1.) discard; float fade = (1. - r) * (1. - r), core = smoothstep(.055 + px * 1.4, .035, r), glow = .0045 / (r * r + .006) * fade, beam = (exp(-abs(vP.y) / (px * .8 + .006)) * exp(-abs(vP.x) * 5.5) + exp(-abs(vP.x) / (px * .8 + .006)) * exp(-abs(vP.y) * 5.5)) * fade * .55; gl_FragColor = vec4(mix(vC.rgb, vec3(1.), core * .75) * (core * 1.5 + glow + beam) * vC.a * (.88 + .12 * sin(uTime * 1.9 + vS)), 1.); }` }), { aHue: 4 }, 3, 80);
    const sheet = new THREE.CircleGeometry(OPENING.r + 0.008, 40).translate(0, OPENING.y, 0);
    this.water = new Swarm(s, sheet, new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, vertexShader: `attribute vec3 aStir; varying vec2 vP; varying vec3 vS; void main() { vP = position.xy; vS = aStir; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying vec2 vP; varying vec3 vS; uniform float uTime; void main() { vec2 c = vP - vec2(0., ${OPENING.y}); float r = length(c), t = uTime + vS.y, h = cos(r * 34. - t * 2.6) * exp(-r * 1.6) * .5 + sin(c.x * 21. + t * 1.1) * sin(c.y * 17. - t * .9) * .4 + vS.x * sin(r * 50. - t * 14.) * .8, line = pow(1. - smoothstep(0., .26, abs(h + .05)), 2.), deep = smoothstep(.5, 0., length(c)); vec3 k = mix(vec3(.016, .085, .092), vec3(.030, .170, .165), deep); k = mix(vec3(.004, .010, .012), k, vS.z) + (vec3(.45, .90, .82) * line * .26 + vec3(.35, .80, .70) * smoothstep(.20, .0, r) * .16) * vS.z; gl_FragColor = vec4(k * (1.15 + vS.x * 1.6 * vS.z), 1.); }` }), { aStir: 3 }, 0, 40);
    this.rings = new Swarm(s, new THREE.RingGeometry(1.32, 2.08, 72, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: u, vertexShader: `attribute vec4 aStar, aStarC; varying vec3 vO, vW, vMid; varying vec4 vS, vC; void main() { vO = position; vec4 w = instanceMatrix * vec4(position, 1.); vW = w.xyz; vMid = instanceMatrix[3].xyz; vS = aStar; vC = aStarC; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `varying vec3 vO, vW, vMid; varying vec4 vS, vC; ${GLSL}
void main() { float r = length(vO.xz), t = (r - 1.32) / .76, b = n2(vec2(r * 26., vC.w)) * .55 + n2(vec2(r * 71., vC.w + 4.)) * .45, gap = 1. - smoothstep(.02, .008, abs(t - .58)) * .9, a = smoothstep(0., .06, t) * smoothstep(1., .93, t) * (.35 + .75 * b) * gap; vec3 k = mix(vec3(.86, .70, .50), vec3(.62, .74, .76), step(1.5, vC.w)) * (.45 + .75 * b);
  vec3 L = normalize(vMid - vS.xyz), d = vW - vMid; float along = dot(d, L), size = length(vO) > 0. ? length(d) / r : 1., shade = along > 0. ? smoothstep(.86, 1.06, length(d - L * along) / size) : 1.; gl_FragColor = vec4(k * vC.rgb * (.10 + 1.05 * shade) * vS.w, a * .92); }` }), { aStar: 4, aStarC: 4 }, 2, 12);
    this.marks = new Swarm(s, QUAD(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: u, vertexShader: `attribute vec4 aHue; varying vec2 vP; varying vec4 vC; void main() { vP = position.xy * 1.35; vC = aHue; vec4 v = viewMatrix * vec4(instanceMatrix[3].xyz, 1.); v.xy += position.xy * 1.35 * length(instanceMatrix[0].xyz); gl_Position = projectionMatrix * v; }`,
      fragmentShader: `varying vec2 vP; varying vec4 vC; uniform float uTime; void main() { float r = length(vP), px = fwidth(vP.x), a = atan(vP.y, vP.x) - 1.5708, ring = smoothstep(.17 + px, .10, abs(r - .80)), k = abs(fract(a / 1.25664 + .5) - .5) * 1.25664 * .8, bead = smoothstep(.27 + px, .14, length(vec2(k, r - .80))), core = smoothstep(.8, .1, r) * .30, back = smoothstep(1.32, .92, r) * .62; vec3 c = vC.rgb * ring * .85 + vec3(.80, 1., .95) * bead + vC.rgb * core * (1. + .25 * sin(uTime * 2. + vC.a * 9.)); gl_FragColor = vec4(c, max(back, max(ring, bead)) * smoothstep(0., .1, vC.a)); }` }), { aHue: 4 }, 7, 60);
    // a gate goes straight to any address it knows: one arc of light from Earth to each of them, high over everything in between
    this.arcs = new Swarm(s, stripGeometry(48), new THREE.ShaderMaterial({ ...add, depthTest: false, side: THREE.DoubleSide, uniforms: { ...u, uAspect: this.lineU.uAspect }, vertexShader: `attribute vec4 aFrom, aTo, aHue; uniform float uAspect; varying float vT, vS, vL; varying vec4 vC; vec3 at(float t) { vec3 p = mix(aFrom.xyz, aTo.xyz, t); p.y += sin(t * 3.14159) * (.10 + .13 * length(aTo.xyz - aFrom.xyz)); return p; } void main() { float t = position.x; vec4 a = projectionMatrix * viewMatrix * vec4(at(t), 1.), b = projectionMatrix * viewMatrix * vec4(at(t + .01), 1.); vec2 d = (b.xy / b.w - a.xy / a.w) * vec2(uAspect, 1.); d = normalize(d + 1e-6); a.xy += vec2(-d.y / uAspect, d.x) * position.y * .0034 * a.w; vT = t; vS = position.y; vC = aHue; vL = length(aTo.xyz - aFrom.xyz); gl_Position = a; }`,
      fragmentShader: `varying float vT, vS, vL; varying vec4 vC; uniform float uTime; void main() { float side = exp(-vS * vS * 4.), ends = smoothstep(0., .5 / vL, vT) * smoothstep(1., 1. - .5 / vL, vT), one = fract(uTime * .55 / vL + vC.a * 7.3), two = 1. - fract(uTime * .42 / vL + vC.a * 3.1), head = 0.; if (fract(vC.a) > .005) head = exp(-pow((vT - one) * vL * 7., 2.)) + .7 * exp(-pow((vT - two) * vL * 7., 2.)); gl_FragColor = vec4(vC.rgb * side * ends * (floor(vC.a) * .1 + .11 + head * 1.1), 1.); }` }), { aFrom: 4, aTo: 4, aHue: 4 }, 6, 60);
    this.line = this.makeLine(); s.add(this.line);
  }

  /** The waves a gate sends through space when it opens, just under the systems. */
  private makeDeep(): THREE.Mesh {
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uPulse: { value: this.pulses }, uTint: { value: this.tints } }, vertexShader: `varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: /* glsl */ `varying vec2 vP; uniform vec4 uPulse[6]; uniform vec3 uTint[6];
void main() { vec3 wave = vec3(0.); for (int i = 0; i < 6; i++) { if (uPulse[i].z < 0.) continue; float d = length(vP - uPulse[i].xy), rad = uPulse[i].z * 3.4, k = exp(-pow((d - rad) / (.05 + rad * .018), 2.)) + .45 * exp(-pow((d - rad + .4) / (.09 + rad * .03), 2.)); wave += k * uPulse[i].w * exp(-uPulse[i].z * .55) * uTint[i]; } gl_FragColor = vec4(wave * .22, 1.); }` });
    const g = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), m); g.position.y = -0.5; g.renderOrder = -4; return g;
  }
  /** The way a team would go: an arc of light from home. */
  private makeLine(): THREE.Mesh {
    const n = 72, pos = new Float32Array((n + 1) * 6), idx: number[] = []; for (let i = 0; i <= n; i++) { pos.set([i / n, -1, 0, i / n, 1, 0], i * 6); if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: this.lineU, vertexShader: `uniform vec3 uA, uB; uniform float uAspect; varying float vT, vS; vec3 at(float t) { vec3 p = mix(uA, uB, t); p.y += sin(t * 3.14159) * (.10 + .10 * length(uB - uA)); return p; } void main() { float t = position.x; vec4 a = projectionMatrix * viewMatrix * vec4(at(t), 1.), b = projectionMatrix * viewMatrix * vec4(at(t + .01), 1.); vec2 d = (b.xy / b.w - a.xy / a.w) * vec2(uAspect, 1.); d = normalize(d + 1e-6); a.xy += vec2(-d.y / uAspect, d.x) * position.y * .0055 * a.w; vT = t; vS = position.y; gl_Position = a; }`,
      fragmentShader: `varying float vT, vS; uniform float uOn, uTime; uniform vec3 uC; void main() { float run = smoothstep(uOn, uOn - .08, vT), dash = .45 + .55 * smoothstep(.2, .5, abs(fract(vT * 22. - uTime * .7) - .5)), head = exp(-pow((fract(uTime * .33) - vT) * 14., 2.)), side = 1. - abs(vS); gl_FragColor = vec4(uC * run * side * (dash * .55 + head * 1.6) * smoothstep(0., .06, vT), 1.); }` })); mesh.frustumCulled = false; mesh.renderOrder = 7; mesh.visible = false; return mesh;
  }

  /** Bring the picture in step with the game. */
  update(list: SystemView[], calm = false): void {
    const now = shared.uTime.value, keep = new Set<number>(); let late = 0;
    for (const s of list) {
      keep.add(s.i); const key = `${s.look}|${s.planets.map(p => p.biome + p.look).join()}`, had = this.places.get(s.i); if (had && had.key === key) { if (had.s.know < 2 && s.know >= 2 && !calm) { had.born = now + 0.14 * late++; this.pulse(had.at.x, had.at.z, 0.5, '#ffe2b4'); } had.s = s; continue; }
      const b = bodies(s); this.places.set(s.i, { s, at: spot(s.q, s.r), bodies: b, here: b.map(() => new THREE.Vector3()), born: calm || s.know < 2 ? -99 : now + 0.14 * late++, stir: 0, shine: 0, open: false, warm: 0, fog: s.know === 1 ? 1 - s.part * 0.72 : 0, key });
    }
    for (const i of this.places.keys()) if (!keep.has(i)) this.places.delete(i);
    const there = list.filter(s => s.coda); this.codaTo = there.some(s => s.know >= 2) ? 1 : there.some(s => s.know === 1) ? 0.55 : 0; // it brightens when we hear it, and again when we can go
  }
  mark(hover: Hit | null, held: Hit | null): void { this.hover = hover; this.held = held; }
  /** Show the way from one system to another, or stop showing it. */
  /** The gate that is calling, when it is not ours. */ hub = -1;
  course(from: number, to: number | null, color: THREE.ColorRepresentation = '#ffd9a0'): void { const a = this.places.get(from), b = to === null ? undefined : this.places.get(to); this.lineTo = b ? 1.08 : 0; if (!a || !b) return; this.lineU.uA.value.copy(this.centre(from, 0)); this.lineU.uB.value.copy(this.centre(b.s.i, 0)); this.lineU.uC.value.set(color); this.lineU.uOn.value = 0; }
  pulse(x: number, z: number, strength = 1, color: THREE.ColorRepresentation = '#bfe8dc'): void { this.pulses[this.next].set(x, z, 0, strength); this.tints[this.next].set(color); this.next = (this.next + 1) % 6; }
  /** A gate opens here. */
  ring(i: number, strength = 1, color?: THREE.ColorRepresentation): void { const p = this.places.get(i); if (!p) return; const c = this.centre(i, 0); p.stir = strength; this.pulse(c.x, c.z, strength, color); }
  /** Open the gate of a system, or let it go dark again. */
  open(i: number, on: boolean): void { const p = this.places.get(i); if (p) p.open = on; }
  /** The map comes back on the screen: no gate is still on its way to open or dark. */
  rest(): void { for (const p of this.places.values()) p.shine = p.open ? 1 : 0; }
  /** For stills: put a wave somewhere without waiting for it. */
  freeze(k: number, i: number, age: number, strength: number, color: THREE.ColorRepresentation): void { const c = this.centre(i, 0); this.pulses[k].set(c.x, c.z, age, strength); this.tints[k].set(color); }

  /** Where the middle of a system, or one of its planets, is at this moment. */
  /** Seconds the planets have gained by hurrying, and are still going to gain. */ private ahead = 0; private rush = 0;
  /** Time goes by: every planet runs along its orbit for a moment. */
  hurry(seconds: number): void { this.rush += seconds; }
  centre(i: number, planet = -1): THREE.Vector3 { const p = this.places.get(i); if (!p) return new THREE.Vector3(); const k = planet < 0 ? -1 : p.bodies.findIndex(b => b.planet === planet); return k < 0 ? p.at.clone() : this.orbit(p, k, new THREE.Vector3()); }
  sizeOf(i: number, planet: number): number { return this.places.get(i)?.bodies.find(b => b.planet === planet)?.size ?? 0.08; }
  private orbit(p: Place, k: number, out: THREE.Vector3): THREE.Vector3 { const b = p.bodies[k], own = b.round >= 0, a = b.phase - (shared.uTime.value + this.ahead) * pace(b.orbit, own); if (own) this.orbit(p, b.round, out); else out.copy(p.at); out.x += Math.cos(a) * b.orbit; out.z += Math.sin(a) * b.orbit; if (own) out.y += Math.sin(a) * b.orbit * 0.3; return out; }

  /** What is under a ray. Planets only when the camera is close enough to mean one. */
  pick(ray: THREE.Ray, close: boolean): Hit | null {
    let best: Hit | null = null, near = Infinity; const p = this.p, ball = new THREE.Sphere(); for (const s of this.places.values()) {
      if (s.s.know < 1) continue; if (close && s.s.know >= 2) for (let k = 0; k < s.bodies.length; k++) { const b = s.bodies[k]; if (b.planet < 0) continue; ball.set(this.orbit(s, k, new THREE.Vector3()), Math.max(b.size * 1.6, ray.origin.distanceTo(s.at) * 0.011)); if (ray.intersectSphere(ball, p)) { const d = p.distanceTo(ray.origin); if (d < near) { near = d; best = { i: s.s.i, planet: b.planet }; } } }
    } if (best) return best; const t = -(ray.origin.y + 0.1) / ray.direction.y; if (!(t > 0)) return null; ray.at(t, p); for (const s of this.places.values()) if (s.s.know >= 1 && hexDist(p.x - s.at.x, p.z - s.at.z) < EDGE + 0.05) return { i: s.s.i, planet: -1 }; return null;
  }

  private swarm(model: string, mat: THREE.Material = this.globe): Swarm | null { const key = mat === this.globe ? model : `pale ${model}`; let b = this.globes.get(key); if (!b) { if (!has(model)) return null; b = new Swarm(this.scene, geometry(model), mat, { aState: 4, aStar: 4, aStarC: 3 }, 0, model.startsWith('far') ? 12 : 4); b.begin(); this.globes.set(key, b); } return b; }
  /** Once per frame, after the camera has moved. */
  tick(dt: number, cam: THREE.PerspectiveCamera): void { if (this.rush > 0.01) { const go = Math.min(this.rush, this.rush * Math.min(1, dt * 2.6) + dt); this.ahead += go; this.rush -= go; }
    const now = shared.uTime.value; for (const p of this.pulses) if (p.z >= 0) { p.z += dt; if (p.z > 7) p.z = -1; } this.lineU.uOn.value += Math.max(-dt * 3, Math.min(dt * 1.6, this.lineTo - this.lineU.uOn.value)); this.coda.on.value += (this.codaTo - this.coda.on.value) * (1 - Math.exp(-dt * 0.8)); this.line.visible = this.lineU.uOn.value > 0.01; this.lineU.uAspect.value = cam.aspect;
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const all = [this.stars, this.halos, this.sparks, this.planets, this.specks, this.plates, this.marks, this.fog, this.orbits, this.water, this.rings, this.arcs, ...this.globes.values()]; for (const b of all) b.begin();
    for (const p of this.places.values()) {
      const s = p.s; this.ball.center.copy(p.at); p.stir = Math.max(0, p.stir - dt * 0.6); p.shine = toward(p.shine, p.open, dt); if (!this.frustum.intersectsSphere(this.ball)) continue; const kind = STAR[s.star], up = ease((now - p.born) / 1.3), far = cam.position.distanceTo(p.at), near = far < (this.lean ? 5 : 18), mute = s.silent ? 1 : 0;
      if (s.know === 0) { if (s.coda) continue; this.dot(p, 0.055, this.c.set(kind.light), 0.5); continue; } const veil = s.know === 1 ? 1 - s.part * 0.72 : 0; p.fog += (veil - p.fog) * (1 - Math.exp(-dt * 1.3)); if (p.fog > 0.012) { this.m.compose(this.p.set(p.at.x, 0.012, p.at.z), this.qn.identity(), this.sc.setScalar(1)); this.fog.put(this.m, { aFog: [p.fog, s.look % 61, mute, 0] }); } if (s.know === 1) this.dot(p, 0.075 + 0.035 * s.part, this.c.set(kind.light), 0.7 + 0.5 * s.part);
      const warm = this.hover?.i === s.i ? 1 : 0, held = this.held?.i === s.i ? 1 : 0; p.warm += (warm - p.warm) * Math.min(1, dt * 12); const ink = this.c.set(s.owner ?? '#5fa08e'), own = s.owner ? 1 : s.home ? 0.6 : 0, light = new THREE.Color(kind.light);
      this.m.compose(this.p.set(p.at.x, -0.13, p.at.z), this.qn.identity(), this.sc.setScalar(1)); this.plates.put(this.m, { aLook: [ink.r, ink.g, ink.b, own], aMood: [s.know === 1 ? 1 + 0.49 * s.part : s.know, p.warm, held, mute], aGlow: [light.r, light.g, light.b, s.know === 1 ? 0.25 : (1 - mute) * up] }); if (s.know === 1) continue;
      // the star
      const star = (x: number, z: number, size: number, color: THREE.Color) => { this.m.compose(this.p.set(p.at.x + x, 0, p.at.z + z), this.qn.setFromEuler(this.e.set(0.3, now * 0.05, 0)), this.sc.setScalar(size * (0.4 + 0.6 * up))); this.stars.put(this.m, { aHue: [color.r, color.g, color.b, mute] }); if (!mute) { this.m.compose(this.p, this.qn.identity(), this.sc.setScalar(size * (3.4 + 3 * Math.min(1, Math.max(0, (far - 1.2) / 5))))); this.halos.put(this.m, { aHue: [color.r, color.g, color.b, (0.3 + 0.45 * Math.min(1, Math.max(0, (far - 1.2) / 5))) * up] }); } }, hue = new THREE.Color(kind.color);
      if (s.star === 'twin') { const a = now * 0.35 + s.look, d = 0.068; star(Math.cos(a) * d, Math.sin(a) * d, kind.size, hue); star(-Math.cos(a) * d, -Math.sin(a) * d, kind.size * 0.72, new THREE.Color('#9fc6ff')); } else star(0, 0, kind.size, hue);
      // everything that goes round it
      const high4 = [p.at.x + 0.12, 0.62, p.at.z + 0.34, 1 - mute * 0.72], star4 = [p.at.x, 0.16, p.at.z, 1 - mute * 0.72], col3 = [light.r, light.g, light.b];
      for (let k = 0; k < p.bodies.length; k++) {
        const b = p.bodies[k], at = this.orbit(p, k, p.here[k]), chosen = held && this.held!.planet === b.planet && b.planet >= 0, touched = warm && this.hover!.planet === b.planet && b.planet >= 0, grow = ease((now - p.born - 0.12 * k) / 1.2), live = b.planet >= 0 && s.planets[b.planet].left && !mute;
        if (b.round < 0) { const o = chosen ? [1, 0.8, 0.5, 1.5] : live ? [0.62, 0.82, 0.74, 0.62] : [0.42, 0.56, 0.6, 0.3]; if (mute) o[3] *= 0.4; this.m.makeTranslation(p.at.x, -0.004, p.at.z); this.orbits.put(this.m, { aRing: [b.orbit * grow, b.phase - (now + this.ahead) * pace(b.orbit), b.belt ? 14 : 0, chosen || touched ? 1.7 : 1], aInk: o }); }
        if (b.belt) { if (near) this.belt(p, b, star4, col3, mute, grow); continue; }
        const fat = b.planet >= 0 ? Math.max(1, Math.min(1.6, (far * 0.0036) / b.size)) : 1, size = b.size * fat * grow * (touched ? 1.08 : 1), lean = b.lean, kind = kindOf(b.near), state = [mute, 0, chosen ? 0.6 : touched ? 1 : 0, -99];
        this.qn.setFromEuler(this.e.set(lean, 0, 0)); const spun = new THREE.Quaternion().setFromEuler(this.e.set(0, now * b.spin + b.phase * 3, 0)); this.m.compose(at, this.qn.clone().multiply(spun), this.sc.setScalar(size)); if (kind) (size / far > 0.02 ? this.planets : this.specks).put(this.m, dress(kind, s.look * 7 + k * 131, [mute, chosen ? 1 : touched ? 0.6 : 0], high4, col3, 0)); else this.swarm(near ? b.near : b.far)?.put(this.m, { aState: state, aStar: star4, aStarC: col3 });
        if (b.ring) { this.m.compose(at, new THREE.Quaternion().setFromEuler(this.e.set(lean + 0.1, 0, 0.24)), this.sc.setScalar(size)); this.rings.put(this.m, { aStar: star4, aStarC: [...col3, +b.ring] }); }
        if (b.gate) { // it stands on top of its world and leans towards whoever is looking, so that it is always a circle; from far away it is larger than life
          const wheel = this.swarm('gate_orbit', s.coda ? this.paleWheel : this.globe), close = far < 1.7, tall = size * 1.6, to = this.look.subVectors(cam.position, at); this.p.copy(at);
          if (!close) { const wide = far * 0.0062 * grow; this.p.y += size + wide * 1.05; this.m.compose(this.p, this.qf.identity(), this.sc.setScalar(wide)); this.marks.put(this.m, { aHue: mute ? [0.32, 0.36, 0.42, 0.2] : [0.30, 0.86, 0.78, 0.2 + ((s.look % 71) / 71) * 0.8] }); continue; }
          this.qf.setFromEuler(this.e.set(-Math.atan2(to.y, Math.hypot(to.x, to.z)) * 0.72, Math.atan2(to.x, to.z), 0, 'YXZ')); this.e.order = 'XYZ';
          this.p.y += size * 0.93; this.m.compose(this.p, this.qf, this.sc.setScalar(tall)); if (!mute) this.water.put(this.m, { aStir: [p.stir, s.look % 10, p.shine] });
          this.p.y = seat(this.p.y, state[2]); this.m.compose(this.p, this.qf, this.sc); wheel?.put(this.m, { aState: state, aStar: [at.x + to.x, at.y + to.y + 1, at.z + to.z, star4[3]], aStarC: [0.9, 1, 1] });
        }
      }
    }
    // one line of light for every gate that can be called: from Earth, or from wherever the team stands; into the other galaxy there is one, and from there on the others
    const list = [...this.places.values()], home = list.find(p => p.s.home), cross = list.find(p => p.s.cross), hub = (this.hub >= 0 && this.places.get(this.hub)) || null; if (home) for (const p of list) {
      const start: Place | null | undefined = hub ?? (p.s.coda && p !== cross ? cross : home); if (!start || p === start || p.s.know < 2 || p.s.silent || (hub && !!p.s.coda !== !!hub.s.coda && !(p === cross && hub === home) && !(p === home && hub === cross))) continue; const from = this.centre(start.s.i, 0), to = this.centre(p.s.i, 0), busy = p.s.busy ? 0.02 + ((p.s.look % 89) / 89) * 0.9 : 0, near = this.hover?.i === p.s.i || this.held?.i === p.s.i ? 3 : 0;
      this.arcs.put(null, { aFrom: [from.x, from.y + 0.04, from.z, 0], aTo: [to.x, to.y + 0.04, to.z, 0], aHue: [0.42, 0.86, 0.78, near + busy] });
    }
    for (const b of all) b.end(); for (const b of this.globes.values()) b.end();
  }
  private dot(p: Place, size: number, c: THREE.Color, k: number): void { this.m.compose(this.p.set(p.at.x, -0.05, p.at.z), this.qn.identity(), this.sc.setScalar(size * 2.6)); this.sparks.put(this.m, { aHue: [c.r, c.g, c.b, k] }); }
  private belt(p: Place, b: Body, star4: number[], col3: number[], mute: number, grow: number): void { const g = this.swarm('rock_1'), r = lcg(p.s.look + 77), now = shared.uTime.value; if (!g) return; for (let i = 0; i < 38; i++) { const a = (i / 38) * 6.283 + r() * 0.2 - now * pace(b.orbit) + b.phase, d = (b.orbit + (r() - 0.5) * 0.035) * grow; this.m.compose(this.p.set(p.at.x + Math.cos(a) * d, (r() - 0.5) * 0.02, p.at.z + Math.sin(a) * d), this.qn.setFromEuler(this.e.set(r() * 6, r() * 6 + now * 0.2, r() * 6)), this.sc.setScalar(0.02 + r() ** 2 * 0.05)); g.put(this.m, { aState: [mute, 0, 0, -99], aStar: star4, aStarC: col3 }); } }
}
const ease = (t: number): number => { const k = Math.max(0, Math.min(1, t)); return 1 - (1 - k) ** 3; };
/** A ribbon: x runs from 0 to 1 along it, y is the side. */
function stripGeometry(n: number): THREE.BufferGeometry { const pos = new Float32Array((n + 1) * 6), idx: number[] = []; for (let i = 0; i <= n; i++) { pos.set([i / n, -1, 0, i / n, 1, 0], i * 6); if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); return g; }
/** A flat band round a circle: x is the angle, y the side. */
function ringGeometry(): THREE.BufferGeometry { const n = 96, pos = new Float32Array((n + 1) * 6), idx: number[] = []; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; pos.set([a, -1, 0, a, 1, 0], i * 6); if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); return g; }
