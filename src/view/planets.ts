// Planets seen from space. One sphere and one shader for all of them: ground, ice, cloud, air, and what glows in the dark. Everything is
// worked out from the planet's own seed, and it stays sharp however close the camera comes.
import * as THREE from 'three';
import { skyTile } from './cosmos.ts';
import { shared } from './surface.ts';

export interface World { /** Low, middle and high ground. */ low: string; mid: string; high: string; air: string; cloud: string; /** What shines at night, and how much. */ night: string; /** Share of the ground under the low colour. */ level: number; /** How broken the ground is. */ rough: number; clouds: number; shine: number; /** 0 land, 1 bands of cloud, 2 cracks that glow, 3 plates of metal, 4 craters. */ kind: number }
export const WORLDS: Record<string, World> = {
  earth: { low: '#0b4a94', mid: '#3f7a2c', high: '#c09a5c', air: '#6fb7ff', cloud: '#ffffff', night: '#ffc27a', level: 0.55, rough: 1, clouds: 0.47, shine: 0.9, kind: 0 },
  mercury: { low: '#4b443e', mid: '#857a6e', high: '#bdb2a2', air: '#000000', cloud: '#ffffff', night: '#000000', level: 0.4, rough: 1, clouds: 0, shine: 0.1, kind: 4 },
  moon1: { low: '#4a4c50', mid: '#7d7f82', high: '#b9b7b0', air: '#000000', cloud: '#ffffff', night: '#000000', level: 0.4, rough: 1, clouds: 0, shine: 0.05, kind: 4 },
  venus: { low: '#b07f3e', mid: '#dfb876', high: '#f7e7c2', air: '#ffe0a0', cloud: '#fff', night: '#000', level: 0.5, rough: 1, clouds: 0, shine: 0.15, kind: 1 },
  mars: { low: '#6a2f1c', mid: '#b4572f', high: '#dc9a68', air: '#e8a070', cloud: '#ffe9d8', night: '#000000', level: 0.42, rough: 1, clouds: 0.05, shine: 0.1, kind: 0 },
  jupiter: { low: '#8a4a2e', mid: '#d5a274', high: '#f5e4c6', air: '#ffcf9a', cloud: '#fff', night: '#000', level: 0.5, rough: 1, clouds: 0, shine: 0.1, kind: 1 },
  saturn: { low: '#b08a54', mid: '#dcbf88', high: '#f6e8c4', air: '#ffe2a8', cloud: '#fff', night: '#000', level: 0.5, rough: 1, clouds: 0, shine: 0.1, kind: 1 },
  uranus: { low: '#7fc4cc', mid: '#9ed9de', high: '#c9f0f0', air: '#b8f4ff', cloud: '#fff', night: '#000', level: 0.5, rough: 1, clouds: 0, shine: 0.2, kind: 1 },
  neptune: { low: '#1d3f9a', mid: '#3767c8', high: '#8fb4f0', air: '#7fa8ff', cloud: '#fff', night: '#000', level: 0.5, rough: 1, clouds: 0, shine: 0.2, kind: 1 },
  meadow: { low: '#0a5a6e', mid: '#2f8a52', high: '#b85a3a', air: '#6fe0d0', cloud: '#e9fff8', night: '#7dffd8', level: 0.40, rough: 1, clouds: 0.42, shine: 0.55, kind: 0 },
  lantern: { low: '#0d1f33', mid: '#24324d', high: '#5a4a78', air: '#8d9dff', cloud: '#c5ceff', night: '#7af0ff', level: 0.42, rough: 1.1, clouds: 0.40, shine: 0.3, kind: 2 },
  glass: { low: '#b98a52', mid: '#e0b878', high: '#fff0cf', air: '#ffd9a0', cloud: '#fff4e0', night: '#ffb060', level: 0.36, rough: 0.8, clouds: 0.16, shine: 1.2, kind: 0 },
  rime: { low: '#4f86a8', mid: '#a9d0e4', high: '#ffffff', air: '#9fdcff', cloud: '#ffffff', night: '#8fd8ff', level: 0.40, rough: 1.3, clouds: 0.36, shine: 0.8, kind: 2 },
  drowned: { low: '#3d3a3a', mid: '#746a5e', high: '#a59a86', air: '#c9b08a', cloud: '#e4d3b8', night: '#ffcf7a', level: 0.45, rough: 0.9, clouds: 0.34, shine: 0.25, kind: 3 },
  salt: { low: '#8f7f86', mid: '#d3bfc2', high: '#fdf6f2', air: '#e8d5dd', cloud: '#ffffff', night: '#ffd9c0', level: 0.35, rough: 0.9, clouds: 0.02, shine: 0.5, kind: 4 },
  storm: { low: '#3a3350', mid: '#7a5c78', high: '#d9a884', air: '#b49bff', cloud: '#d7c8ff', night: '#b9a6ff', level: 0.40, rough: 1, clouds: 0.85, shine: 0.2, kind: 1 },
  works: { low: '#15181c', mid: '#33383d', high: '#6d5a48', air: '#ff9a5c', cloud: '#7a6a60', night: '#ff7a30', level: 0.42, rough: 1, clouds: 0.22, shine: 0.5, kind: 3 },
  reef: { low: '#6d5f4a', mid: '#b8a684', high: '#ece2c8', air: '#ffe2a8', cloud: '#fff2d8', night: '#ffd9a0', level: 0.38, rough: 1.2, clouds: 0.22, shine: 0.25, kind: 0 },
  moon: { low: '#4a4c50', mid: '#7d7f82', high: '#b9b7b0', air: '#000000', cloud: '#ffffff', night: '#000000', level: 0.40, rough: 1, clouds: 0, shine: 0.1, kind: 4 },
  rust: { low: '#5a2f22', mid: '#9a5a3c', high: '#cf9a70', air: '#5a2c18', cloud: '#ffffff', night: '#000000', level: 0.42, rough: 1, clouds: 0, shine: 0.1, kind: 4 },
  ice: { low: '#5d7f92', mid: '#a8c4cf', high: '#eef8fb', air: '#1c3a48', cloud: '#ffffff', night: '#000000', level: 0.40, rough: 1, clouds: 0, shine: 0.6, kind: 2 },
  giant_1: { low: '#8a4a2e', mid: '#d39a68', high: '#f6dfb8', air: '#ffcf9a', cloud: '#fff', night: '#000', level: 0.5, rough: 1, clouds: 0, shine: 0.1, kind: 1 },
  giant_2: { low: '#1f4f78', mid: '#5aa0c4', high: '#c8ecf2', air: '#9fe0ff', cloud: '#fff', night: '#000', level: 0.5, rough: 1, clouds: 0, shine: 0.1, kind: 1 },
  giant_3: { low: '#4f3a74', mid: '#9a78b4', high: '#e6cfe8', air: '#d9b8ff', cloud: '#fff', night: '#000', level: 0.5, rough: 1, clouds: 0, shine: 0.1, kind: 1 },
};
/** Everything one planet needs, in the order the shader reads it. */
export const ATTRS = { aLow: 4, aMid: 4, aHigh: 4, aAir: 4, aGlow: 4, aCloudC: 4, aMood: 4, aSun: 4, aSunC: 4 } as const;
/** Maps of our own planets: a layer for each name below, and Earth's clouds as the last one. */
const maps = { value: null as THREE.DataArrayTexture | null }; const SOL_LAYERS = ['earth', 'mercury', 'venus', 'moon1', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];
export async function loadSol(file: Blob): Promise<void> {
  const img = await createImageBitmap(file, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), layers = SOL_LAYERS.length + 1, w = img.width, h = img.height / layers, cv = new OffscreenCanvas(w, img.height), g = cv.getContext('2d', { willReadFrequently: true })!; g.drawImage(img, 0, 0);
  const t = new THREE.DataArrayTexture(new Uint8Array(g.getImageData(0, 0, w, img.height).data.buffer), w, h, layers); t.wrapS = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; maps.value = t;
}
const colours = new Map<string, Record<string, number[]>>(), rgb = (c: string): number[] => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
/** `mood`: silent, chosen. `sun`: where the light comes from, and how strong it is. */
export function dress(kind: string, seed: number, mood: [number, number], sun: number[], light: number[], far: number): Record<string, number[]> {
  const w = WORLDS[kind] ?? WORLDS.moon; let c = colours.get(kind); if (!c) colours.set(kind, (c = { aLow: [...rgb(w.low), w.level], aMid: [...rgb(w.mid), w.rough], aHigh: [...rgb(w.high), w.shine], aAir: [...rgb(w.air), w.clouds], aGlow: [...rgb(w.night), w.kind], aCloudC: [...rgb(w.cloud), 0] }));
  const layer = maps.value ? SOL_LAYERS.indexOf(kind) : -1; if (layer >= 0) return { ...c, aMid: [0.62, 0.62, 0.62, w.rough], aGlow: [0, 0, 0, 5], aAir: [c.aAir[0], c.aAir[1], c.aAir[2], 0], aCloudC: [1, 1, 1, layer], aMood: [mood[0], mood[1], far, 0], aSun: sun, aSunC: [light[0], light[1], light[2], 1] };
  return { ...c, aCloudC: [c.aCloudC[0], c.aCloudC[1], c.aCloudC[2], seed % 977], aMood: [mood[0], mood[1], far, 0], aSun: sun, aSunC: [light[0], light[1], light[2], 1] };
}
export function planetMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ uniforms: { uTime: shared.uTime, uTile: skyTile, uMaps: maps }, transparent: true,
    vertexShader: /* glsl */ `attribute vec4 aLow, aMid, aHigh, aAir, aGlow, aCloudC, aMood, aSun, aSunC; varying vec3 vO, vN, vW; varying vec4 vLow, vMid, vHigh, vAir, vGlow, vCloud, vMood, vSun; varying vec3 vSunC; varying mat3 vTurn;
void main() { vO = position; mat4 m = modelMatrix;
#ifdef USE_INSTANCING
  m = m * instanceMatrix;
#endif
  vTurn = mat3(normalize(m[0].xyz), normalize(m[1].xyz), normalize(m[2].xyz)); vec4 w = m * vec4(position, 1.); vW = w.xyz; vN = vTurn * normalize(position); vLow = aLow; vMid = aMid; vHigh = aHigh; vAir = aAir; vGlow = aGlow; vCloud = aCloudC; vMood = aMood; vSun = aSun; vSunC = aSunC.rgb; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `varying vec3 vO, vN, vW; varying vec4 vLow, vMid, vHigh, vAir, vGlow, vCloud, vMood, vSun; varying vec3 vSunC; varying mat3 vTurn; uniform float uTime; uniform sampler2D uTile; uniform highp sampler2DArray uMaps;
vec4 look(vec3 p, float k) { vec3 w = pow(abs(normalize(p)), vec3(5.)); w /= w.x + w.y + w.z; return texture2D(uTile, p.yz * k + .13) * w.x + texture2D(uTile, p.xz * k + .47) * w.y + texture2D(uTile, p.xy * k + .71) * w.z; }
vec4 blur(vec3 p, float k) { vec3 w = pow(abs(normalize(p)), vec3(5.)); w /= w.x + w.y + w.z; return texture2D(uTile, p.yz * k + .13, 4.5) * w.x + texture2D(uTile, p.xz * k + .47, 4.5) * w.y + texture2D(uTile, p.xy * k + .71, 4.5) * w.z; }
float h1(float n) { return fract(sin(n * 91.7) * 4375.85); }
float ground(vec3 p, float seed, float kind, out vec4 fine) { vec3 q = p + vec3(h1(seed), h1(seed + 3.), h1(seed + 7.)) * 9.; vec4 a0 = blur(q, .17), a = mix(a0, look(q, .17), .55), b = look(q + a0.rgb * .30, .52); fine = look(q + a0.brg * .12, 1.55);
  if (kind > .5 && kind < 1.5) { vec4 c0 = blur(q * vec3(1., 2.2, 1.), .42); float y = p.y * 5.5 + (a0.g - .5) * 1.5 + (c0.g - .5) * .9; vec4 swirl = look(q * vec3(1., 2.6, 1.) + c0.rgb * .5, .36); return clamp(.5 + .34 * sin(y * 3.1 + h1(seed) * 6.) + .20 * sin(y * 8.7) + (swirl.g - .5) * .42, 0., 1.); }
  if (kind > 3.5) { float c = 0.; for (int i = 0; i < 3; i++) { float s = i == 0 ? 2.1 : i == 1 ? 4.3 : 8.6; vec3 z = p * s + seed * .37 + float(i) * 5.3, id = floor(z); float best = 0.; for (int j = 0; j < 8; j++) { vec3 k = id + vec3(j & 1, (j >> 1) & 1, (j >> 2) & 1) - .5; k = floor(k + .5); vec3 o3 = fract(sin(vec3(dot(k, vec3(12.7, 31.1, 7.4)), dot(k, vec3(26.9, 18.3, 24.6)), dot(k, vec3(11.3, 27.1, 12.5)))) * 4375.5); float d = length(z - k - o3 * .7 + .1) / (.26 + .34 * o3.x), rim = exp(-pow((d - 1.) * 5.5, 2.)); best = abs(d) < 1.6 ? max(abs(best), 0.) > .001 ? best : (rim * .55 - smoothstep(1., .55, d) * .8) * step(.45, o3.y) : best; } c += best * (i == 0 ? .30 : i == 1 ? .20 : .11); } return clamp(a.g * .70 + b.g * .26 + c - .02, 0., 1.); }
  return clamp(a.g * 1.05 + (b.r - .35) * .55 + (fine.r - .35) * .22 - .12, 0., 1.); }
void main() {
  vec3 o = normalize(vO), n = normalize(vN), v = normalize(cameraPosition - vW), L = normalize(vSun.xyz - vW); float seed = floor(vCloud.a + .5), kind = floor(vGlow.a + .5), px = length(fwidth(vO)), face = max(dot(n, v), 0.); vec4 fine, f2; float h = ground(o, seed, kind, fine);
  bool real = kind > 4.5; vec3 photo = vec3(0.); float veilMap = 0.;
  if (real) { // a map of the real thing, wrapped round it; the seam at the back gets the gradients of its neighbours
    float lon = atan(o.x, o.z) / 6.28318, lat = asin(clamp(o.y, -1., 1.)) / 3.14159; vec2 uv = vec2(lon + .5, .5 - lat), wrapUv = vec2(fract(lon + 1.), uv.y), gx = dFdx(uv), gy = dFdy(uv), wx = dFdx(wrapUv), wy = dFdy(wrapUv); if (abs(wx.x) + abs(wy.x) < abs(gx.x) + abs(gy.x)) { gx.x = wx.x; gy.x = wy.x; }
    photo = pow(textureGrad(uMaps, vec3(uv, seed), gx, gy).rgb, vec3(2.2)); h = .5; if (seed < .5) { vec2 cu = uv + vec2(uTime * .0006, 0.); veilMap = textureGrad(uMaps, vec3(cu, 9.), gx, gy).r; h = .5 + .5 * step(photo.b, max(photo.r, photo.g) * 1.05); } }
  // the shape of the ground, from how its height changes across the screen
  vec3 dx = dFdx(vW), dy = dFdy(vW); float hx = dFdx(h), hy = dFdy(h); vec3 r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1); vec3 g = sign(det) * (hx * r1 + hy * r2); float calm = 1. - smoothstep(.012, .070, px), deep = ((kind > .5 && kind < 1.5) ? .010 : .055 * vMid.a) * calm; float size = length(vW - (vW - n)) ; vec3 bump = normalize(abs(det) * n - g * deep * length(vTurn[0]) * .16);
  float lv = vLow.a, sea = 1. - smoothstep(lv - .012 - px, lv + .012 + px, h), up = smoothstep(lv, 1., h); vec3 col = mix(vMid.rgb, vHigh.rgb, smoothstep(.10, .62, up + (fine.g - .5) * .42)); col = mix(col, vLow.rgb * (.75 + fine.g * .5), sea); col *= .72 + fine.r * .62;
  if (kind > .5 && kind < 1.5) { col = mix(mix(vLow.rgb, vMid.rgb, smoothstep(.12, .52, h)), vHigh.rgb, smoothstep(.55, .92, h)) * (.86 + fine.g * .3); sea = 0.; bump = n; }
  if (kind > 2.5 && kind < 3.5) { vec2 cell = abs(fract(vec2(atan(o.z, o.x) * 7., o.y * 11.) + floor(h * 5.) * .37) - .5); float seam = smoothstep(.5, .5 - .03 - px * 9., max(cell.x, cell.y)); col *= mix(.62, 1.06, seam); }
  if (real) { col = photo * (vMid.rgb * 1.6); sea = seed < .5 ? 1. - (h - .5) * 2. : 0.; bump = n; }
  float caps = smoothstep(.80, .92, abs(o.y) + (fine.g - .5) * .22) * step(kind, .5); col = mix(col, vec3(.70, .80, .88), caps * .85);
  float light = dot(bump, L), day = smoothstep(-.10, .22, dot(n, L)), lit = max(light, 0.) * smoothstep(-.12, .10, dot(n, L));
  // clouds go round on their own, and throw a little shade
  float turn = uTime * .006 + seed; mat2 rot = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)); vec3 c = o; c.xz = rot * c.xz; vec4 c0 = blur(c + seed, .16), c1 = look(c + (c0.rgb - .4) * .8 + seed, .34), c2 = look(c + (blur(c + seed, .5).rgb - .4) * .5 + seed, 1.05); float veil = smoothstep(1. - vAir.a * .82, 1.08 - vAir.a * .52, c1.g * .72 + c2.r * .50 + c2.g * .16) * step(.01, vAir.a);
  if (real) veil = smoothstep(.18, .85, veilMap) * step(seed, .5);
  vec3 hv = normalize(L + v); float spec = pow(max(dot(bump, hv), 0.), mix(18., 90., sea)) * vHigh.a * (.18 + sea * 1.1) * day; float fill = .5 + .5 * dot(bump, v); vec3 k = col * vSunC * (lit * 1.55) + col * (vSunC * .10 + vec3(.085, .120, .165)) * (.35 + fill) + vSunC * spec * .8;
  k = mix(k, vCloud.rgb * (vSunC * (max(dot(n, L), 0.) * 1.15 * day + .06) + vec3(.060, .085, .115)), veil * .90);
  // the night side
  float dark = 1. - smoothstep(-.16, .10, dot(n, L)), town = 0.; if (real) town = 0.; else if (kind < .5) town = smoothstep(.66, .86, fine.a) * smoothstep(.48, .66, look(o + seed, .8).g) * (1. - sea); else if (kind > 1.5 && kind < 2.5) town = smoothstep(.58, .86, fine.r) * .75 + smoothstep(.70, .92, look(o + seed, .6).r) * .6; else if (kind > 2.5 && kind < 3.5) town = smoothstep(.62, .80, fine.a) * .9; else if (kind < 1.5) town = pow(max(0., sin(uTime * (2. + h1(seed + floor(uTime * 1.3)) * 9.) + seed)), 40.) * smoothstep(.6, .9, look(o + floor(uTime * 1.3) * .37, .5).r) * step(.5, vAir.a) * 2.; k += vGlow.rgb * town * (dark + (kind > 1.5 && kind < 2.5 ? .12 : 0.)) * (1. - veil * .8) * 1.25;
  // air: a thin bright edge on the side of the light
  float edge = pow(1. - face, 2.8); k += vAir.rgb * vSunC * edge * smoothstep(-.35, .55, dot(n, L)) * 1.35; k = mix(k, k * .55, vMood.x * .6); k = mix(k, vec3(dot(k, vec3(.33))) * vec3(.62, .70, .82) * .55, vMood.x * .92); k += k * vMood.y * .28; k *= mix(1., vSun.w, .85);
  float rim = smoothstep(0., .10 + px * 2., face); gl_FragColor = vec4(k, rim); }` });
}

const sphere = (across: number, down: number): (() => THREE.BufferGeometry) => { let g: THREE.BufferGeometry | null = null; return () => (g ??= new THREE.SphereGeometry(1, across, down)); };
const ball = sphere(56, 36);
export const planetGeometry = ball;
/** The same with a fifth of the triangles, for a planet of a few dozen pixels. Everything one sees on it is drawn by the shader, so only the outline is a little less round. */
export const smallPlanetGeometry = sphere(24, 16);
/** What kind of planet a model name stands for: "globe_rime_2", "globe_moon_1", "globe_giant_3". Empty for a wreck, which is a model of its own. */
export function kindOf(model: string): string { const m = /^(?:globe|far)_(.+?)(?:_(\d+))?$/.exec(model); if (!m) return ''; const [, name, n] = m; if (name === 'hulk' || name === 'clouds') return ''; if (name === 'moon1') return 'moon1'; if (name === 'moon') return ['moon', 'rust', 'ice'][(+(n ?? 1) - 1) % 3]; if (name === 'giant') return `giant_${n ?? 1}`; return name in WORLDS ? name : 'moon'; }
let single: THREE.ShaderMaterial | null = null;
/** One planet by itself: for a picture in a list, or in the sky above a landing site. */
export function planetMesh(kind: string, seed: number, sun: [number, number, number] = [-6, 5, 8], light: [number, number, number] = [1, 0.96, 0.9]): THREE.InstancedMesh {
  const src = ball(), g = new THREE.BufferGeometry(); g.setIndex(src.index); for (const k of Object.keys(src.attributes)) g.setAttribute(k, src.attributes[k]); const d = dress(kind, seed, [0, 0], [...sun, 1], light, 0); for (const k of Object.keys(ATTRS)) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(d[k]), 4));
  const m = new THREE.InstancedMesh(g, (single ??= planetMaterial()), 1); m.setMatrixAt(0, new THREE.Matrix4()); m.frustumCulled = false; return m;
}
/** Move the light of a planet that stands by itself. */
export function lightPlanet(m: THREE.InstancedMesh, dir: THREE.Vector3): void { const a = m.geometry.getAttribute('aSun') as THREE.InstancedBufferAttribute; a.setXYZ(0, dir.x * 1e4, dir.y * 1e4, dir.z * 1e4); a.needsUpdate = true; }
