// Deep space. Stars are points of light, sharp on every screen and at real depths, so they slide past each other when the camera
// moves. The clouds between them have fine threads that drift. The slow parts are painted once; the sharpness is added while you look.
import * as THREE from 'three';
import { bakeFlat } from './bake.ts';
import { shared } from './surface.ts';

const lcg = (seed: number) => { let s = ((seed * 48271) % 2147483646) + 1; for (let i = 0; i < 3; i++) s = (s * 16807) % 2147483647; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const tile = { value: null as THREE.Texture | null }, base = { value: null as THREE.Texture | null }, ratio = { value: 1 };
/** How many pixels of the canvas go into one of the page, so that a star is as large on every screen. */
export const setRatio = (r: number): void => { ratio.value = r; };

const NOISE = /* glsl */ `
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float pn(vec2 p, float per) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(h2(mod(i, per)), h2(mod(i + vec2(1, 0), per)), f.x), mix(h2(mod(i + vec2(0, 1), per)), h2(mod(i + vec2(1, 1), per)), f.x), f.y); }
float soft(vec2 p, float per) { float a = .5, s = 0.; for (int i = 0; i < 7; i++) { s += a * pn(p, per); p *= 2.; per *= 2.; a *= .5; } return s; }
float thread(vec2 p, float per) { float a = .5, s = 0., w = 1.; for (int i = 0; i < 7; i++) { float n = 1. - abs(pn(p, per) * 2. - 1.); n *= n; s += a * n * w; w = clamp(n * 1.7, 0., 1.); p *= 2.; per *= 2.; a *= .5; } return s; }`;
/** Paint what does not change. Once, at the start. */
export function paintCosmos(r: THREE.WebGLRenderer, lean = false): void {
  // red: bright threads. green: billows. blue: dark dust. alpha: grain. It repeats without a seam.
  tile.value = bakeFlat(r, `varying vec2 vUv; ${NOISE}
void main() { float P = 6.; vec2 p = vUv * P, w = vec2(soft(p + vec2(1., 4.), P), soft(p + vec2(3., 2.), P)) - .5; gl_FragColor = vec4(thread(p + w * 3.4, P), soft(p + w.yx * 2.6 + 2., P), thread(p + w * 2.1 + 4., P), soft(p * 5. + w * 4., P * 5.)); }`, lean ? 1024 : 2048, { byte: true, repeat: THREE.RepeatWrapping });
  // the large shapes and their colours, and how thick the cloud is
  base.value = bakeFlat(r, `varying vec2 vUv; ${NOISE}
float s(vec2 p) { return soft(p, 512.); }
void main() { vec2 p = (vUv - .5) * 2., q = p * 3.4 + 40., w = vec2(s(q * .8 + 3.), s(q * .8 + 19.)) - .5; float river = exp(-pow((p.y * .9 + p.x * .42 + w.x * 1.1) * 1.9, 2.));
  float a = smoothstep(.44, .74, s(q * .9 + w * 3.)), b = smoothstep(.47, .76, s(q * 1.1 - w * 2.6 + 11.)), c = smoothstep(.50, .78, s(q * 1.5 + w * 1.8 + 27.));
  vec3 k = vec3(.006, .070, .098) * a + vec3(.150, .024, .042) * b * (.30 + river) + vec3(.022, .040, .150) * c + vec3(.170, .090, .034) * river * river * a * .8; gl_FragColor = vec4(k, clamp(max(max(a, b), c * .8) * (.45 + river * .8), 0., 1.)); }`, 1024, { repeat: THREE.MirroredRepeatWrapping });
}

/** The colour of a star, from cool red to hot blue. */
const HUES = ['#ffb38a', '#ffd2a6', '#fff0dc', '#ffffff', '#dfe9ff', '#b9d0ff', '#9cbcff'].map(c => new THREE.Color(c));
const POINT = /* glsl */ `attribute vec4 aStar; attribute float aBeat; uniform float uTime, uRatio; varying vec3 vC; varying float vSize, vMag;
#define SHINE float mag = aStar.w; vMag = mag; vSize = (mag > .93 ? 30. * mag : mag > .7 ? 11. : 4.) * uRatio; gl_PointSize = vSize; vC = aStar.rgb * (.26 + 1.5 * mag * mag * mag) * (1. + .22 * mag * sin(uTime * (1.2 + aBeat * 3.) + aBeat * 80.));
`;
/** Distances are in pixels of the page, so the middle of a star stays small and sharp however large its glow is. */
const DOT = /* glsl */ `varying vec3 vC; varying float vSize, vMag; uniform float uRatio; void main() { vec2 q = (gl_PointCoord - .5) * vSize / uRatio; float d = length(q), core = .62 + vMag * .75, k = exp(-d * d / (core * core)); if (vMag > .7) k += .055 / (1. + d * d * .30) * smoothstep(vSize * .5 / uRatio, 0., d) * 2.; if (vMag > .93) { float l = vSize / uRatio * .17; k += (exp(-abs(q.y) * 1.9) * exp(-abs(q.x) / l) + exp(-abs(q.x) * 1.9) * exp(-abs(q.y) / l)) * .42; } gl_FragColor = vec4(vC * k, 1.); }`;
function points(n: number, seed: number, where: (r: () => number, out: Float32Array, i: number) => void, vertex: string): THREE.Points {
  const r = lcg(seed), pos = new Float32Array(n * 3), star = new Float32Array(n * 4), beat = new Float32Array(n); for (let i = 0; i < n; i++) { where(r, pos, i); const c = HUES[Math.min(6, Math.floor(r() ** 0.9 * 7))]; star.set([c.r, c.g, c.b, r() ** 3.2 * 0.99], i * 4); beat[i] = r(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aStar', new THREE.BufferAttribute(star, 4)); g.setAttribute('aBeat', new THREE.BufferAttribute(beat, 1));
  const p = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: shared.uTime, uRatio: ratio }, vertexShader: `${POINT} void main() { SHINE ${vertex} }`, fragmentShader: DOT })); p.frustumCulled = false; return p;
}

/** Under the star map: a sheet of cloud far below, and stars from just under the systems to very far away. */
export function makeDeepField(): THREE.Group {
  const g = new THREE.Group(), cloud = new THREE.Mesh(new THREE.PlaneGeometry(300, 300).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ depthWrite: false, uniforms: { uTime: shared.uTime, uTile: tile, uBase: base }, vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `varying vec2 vP; uniform float uTime; uniform sampler2D uTile, uBase;
void main() { vec4 b = texture2D(uBase, vP / 96. + .5); vec2 way = (b.rg - .04) * 2.4; float t = uTime;
  vec4 one = texture2D(uTile, vP * .021 + way + vec2(t * .00045, t * .0002)), two = texture2D(uTile, vP * .058 - way * .6 + vec2(-t * .0009, t * .0006)), far = texture2D(uTile, vP * .15 + one.rg * .10);
  float bright = pow(one.r, 2.2) * 2.6 + pow(two.r, 2.6) * 1.5 * b.a, body = .16 + one.g * one.g * 1.9, dust = smoothstep(.34, .72, two.b * .55 + one.b * .6) * smoothstep(.05, .5, b.a);
  vec3 c = b.rgb * (body + bright) * (.72 + far.g * .56) + b.rgb * b.rgb * bright * 5.; c *= 1. - .85 * dust; c = mix(vec3(dot(c, vec3(.3, .5, .2))), c, .82) * .40; c += vec3(.0030, .0048, .0088); gl_FragColor = vec4(c * smoothstep(150., 60., length(vP)), 1.); }` }));
  cloud.position.y = -13; cloud.renderOrder = -12; g.add(cloud);
  const layer = (n: number, seed: number, top: number, depth: number) => { const p = points(n, seed, (r, o, i) => { const d = top + depth * r(), wide = 13 + d * 1.55; let x = (r() * 2 - 1) * wide, z = (r() * 2 - 1) * wide - d * 0.55; if (r() < 0.3) { x = x * 0.25 + Math.sin(i * 1.7) * wide * 0.6; z = z * 0.25 + Math.cos(i * 2.3) * wide * 0.45 - d * 0.4; } o.set([x, -d, z], i * 3); }, 'gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);'); p.renderOrder = -11; g.add(p); };
  layer(6500, 5, 14, 60); layer(1500, 9, 3, 9); layer(420, 21, 0.9, 2); return g;
}
/** All around, for a place to stand: stars that never come closer. Hidden behind the ground and the air of a planet. */
export function makeStarDome(n = 4200): THREE.Points { const p = points(n, 31, (r, o, i) => { const z = r() * 2 - 1, a = r() * 6.2832, q = Math.sqrt(1 - z * z); o.set([q * Math.cos(a), z, q * Math.sin(a)], i * 3); }, 'vec4 v = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = v.xyww;'); p.renderOrder = -9; return p; }
/** For the sky of a planet: threads and dust for a cloud seen in direction `d`, sharp however far one zooms in. */
export const SKYDETAIL = /* glsl */ `uniform sampler2D uTile; vec4 threads(vec3 d, float k) { vec3 w = pow(abs(d), vec3(6.)); w /= w.x + w.y + w.z; return texture2D(uTile, d.yz * k) * w.x + texture2D(uTile, d.xz * k + .31) * w.y + texture2D(uTile, d.xy * k + .67) * w.z; }`;
export const skyTile = tile;

/** The Coda: a small spiral galaxy far beyond the rim, seen at a slant. `on` runs from a smear of light nobody pays attention to (0) to a place one can go (1). */
export function makeSpiral(x: number, z: number, wide: number): { group: THREE.Group; on: { value: number } } {
  const group = new THREE.Group(), on = { value: 0 }, arms = 3, wind = 2.7;
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: shared.uTime, uTile: tile, uOn: on }, vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `varying vec2 vP; uniform float uTime, uOn; uniform sampler2D uTile;
void main() {
  float r = length(vP), a = atan(vP.y, vP.x) + uTime * .004, swirl = a * ${arms}. - log(max(r, .02)) * ${(arms * wind).toFixed(2)}; vec2 q = vec2(cos(-uTime * .004) * vP.x - sin(-uTime * .004) * vP.y, sin(-uTime * .004) * vP.x + cos(-uTime * .004) * vP.y);
  vec4 cloud = texture2D(uTile, q * .55 + .3), fine = texture2D(uTile, q * 1.7 + cloud.rg * .08);
  float arm = pow(.5 + .5 * cos(swirl + (cloud.g - .4) * 3.2), 2.4), fade = smoothstep(1., .25, r), core = exp(-r * r * 46.) * 1.5 + exp(-r * 7.) * .55, lane = smoothstep(.36, .70, fine.b) * arm * smoothstep(.10, .3, r);
  vec3 c = mix(vec3(.36, .50, 1.), vec3(1., .80, .56), exp(-r * 4.5)) * (arm * fade * (.20 + cloud.g * .55 + fine.r * .5) + core); c += vec3(1., .34, .46) * pow(fine.r, 4.) * arm * fade * 1.5; c *= 1. - .72 * lane; c += vec3(.30, .38, .60) * fade * fade * .05;
  gl_FragColor = vec4(c * (.16 + .62 * uOn), 1.); }` }));
  disc.scale.setScalar(wide); disc.renderOrder = -8; group.add(disc);
  const stars = points(2600, 77, (r, o, i) => { const d = r() ** 0.72 * 0.96, a = (Math.floor(r() * arms) / arms) * Math.PI * 2 + Math.log(Math.max(d, 0.02)) * wind + (r() - 0.5) * (0.9 - d * 0.35) + (r() < 0.25 ? r() * 6.28 : 0); o.set([Math.cos(a) * d * wide, (r() - 0.5) * 0.1 * (1 - d) * wide, Math.sin(a) * d * wide], i * 3); }, 'gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);'); stars.renderOrder = -7; group.add(stars);
  group.position.set(x, -1.6, z); group.rotation.set(0.24, 0, -0.1); return { group, on };
}
/** Our own galaxy, seen from outside: it hangs in the sky of every planet in the Coda, as wide as two hands at arm's length. */
export function makeHomeGalaxy(): THREE.Group {
  const { group, on } = makeSpiral(0, 0, 17), holder = new THREE.Group(); on.value = 0.62; group.position.set(0, 0, 0); group.rotation.set(1.02, 0.12, 0.42); holder.add(group); return holder;
}
