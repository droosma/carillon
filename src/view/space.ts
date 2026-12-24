// Everything that is not a world: the deep sky, the disc of ice and dust the worlds float in, the sun and its day.
import * as THREE from 'three';
import { bakeRound } from './bake.ts';
import { SKYDETAIL, skyTile } from './cosmos.ts';
import { shared } from './surface.ts';

export const CELLS = 11; // the map is 11 x 11 axial cells, -5..5
const NOISE = /* glsl */ `
float h13(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h13(i), h13(i + vec3(1, 0, 0)), f.x), mix(h13(i + vec3(0, 1, 0)), h13(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h13(i + vec3(0, 0, 1)), h13(i + vec3(1, 0, 1)), f.x), mix(h13(i + vec3(0, 1, 1)), h13(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * n3(p); p = p * 2.03 + vec3(1.7, 9.2, 4.1); a *= .5; } return s; }`;

const skies: THREE.ShaderMaterial[] = [];
/** The nebula is painted once, all around; only the stars and the sun are worked out while you look. */
export function paintSkies(r: THREE.WebGLRenderer, size = 768): void {
  const t = bakeRound(r, /* glsl */ `varying vec3 vD; ${NOISE}
void main() {
  vec3 d = normalize(vD); float warp = fbm(d * 2.1 + 3.), cloud = fbm(d * 2.6 + warp * 1.9), fine = fbm(d * 7. + warp * 2.), lane = smoothstep(.42, .72, fbm(d * 3.7 - warp * 1.3 + 11.)), band = exp(-pow(dot(d, normalize(vec3(.35, .55, -.75))) * 1.9, 2.)); // one broad river of light across the sky
  vec3 c = vec3(.0045, .0075, .012); c += vec3(.026, .082, .100) * smoothstep(.32, .82, cloud) * (.40 + band * 1.3); c += vec3(.260, .098, .090) * pow(smoothstep(.45, .9, cloud * .7 + fine * .45), 1.6) * band * 1.4; c += vec3(.034, .100, .082) * smoothstep(.5, .9, fine) * (.2 + band * .7); c *= 1. - .82 * lane * (.35 + band * .65); gl_FragColor = vec4(c, lane);
}`, size); for (const m of skies) m.uniforms.uCloud.value = t;
}
export function makeSky(): THREE.Mesh {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uSun: shared.uSun, uSunColor: shared.uSunColor, uNight: shared.uNight, uTime: shared.uTime, uCloud: { value: null }, uTile: skyTile },
    vertexShader: `varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `varying vec3 vD; uniform vec3 uSun, uSunColor; uniform float uNight, uTime; uniform samplerCube uCloud; ${SKYDETAIL}
void main() {
  vec3 d = normalize(vD); vec4 cloud = textureCube(uCloud, d), one = threads(d, .62), two = threads(d, 1.7); float dust = smoothstep(.36, .74, two.b * .5 + one.b * .6);
  vec3 c = cloud.rgb * (.22 + one.g * one.g * 1.7 + pow(one.r, 2.2) * 2.4 + pow(two.r, 2.6) * 1.2) * (1. - .7 * dust);
  float a = max(dot(d, uSun), 0.); c += uSunColor * (pow(a, 900.) * 14. + pow(a, 60.) * .32 + pow(a, 7.) * .055) * (1. - uNight * .9);
  gl_FragColor = vec4(c, 1.);
}`,
  });
  skies.push(m); const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); sky.frustumCulled = false; sky.renderOrder = -10; return sky;
}

/** The disc. Worlds sweep a gap in it; gate openings roll through it as rings; silent worlds take the sparkle out of it. */
export class Dust {
  readonly mesh: THREE.Mesh;
  /** Per cell: x = world present (0..1), y = silence (0..1). Index (q+5)*11 + (r+5). */
  readonly cells = new Float32Array(CELLS * CELLS * 2);
  private pulses = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -1, 0));
  private tint = Array.from({ length: 6 }, () => new THREE.Color(1, 1, 1));
  private next = 0;
  constructor(size = 60) {
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uSun: shared.uSun, uSunColor: shared.uSunColor, uNight: shared.uNight, uTime: shared.uTime, uCell: { value: this.cells }, uPulse: { value: this.pulses }, uTint: { value: this.tint } },
      vertexShader: `varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `varying vec3 vW; uniform vec3 uSun, uSunColor, uTint[6]; uniform float uNight, uTime; uniform vec2 uCell[${CELLS * CELLS}]; uniform vec4 uPulse[6]; ${NOISE}
vec3 hexNear(vec2 p) { float q = .57735 * p.x - .33333 * p.y, r = .66667 * p.y, s = -q - r, a = round(q), b = round(r), c = round(s); vec3 e = abs(vec3(a - q, b - r, c - s)); if (e.x > e.y && e.x > e.z) a = -b - c; else if (e.y > e.z) b = -a - c; return vec3(a, b, length(p - vec2(1.73205 * (a + b * .5), 1.5 * b))); }
vec2 cellAt(vec2 h) { if (max(max(abs(h.x), abs(h.y)), abs(h.x + h.y)) > 5.5) return vec2(0.); return uCell[int(h.x + 5.5) * ${CELLS} + int(h.y + 5.5)]; }
float grains(vec2 p, float f, float density, vec3 H, float fade) { vec2 q = p * f, i = floor(q); vec2 r = h22(i); float k = length(fract(q) - .2 - r * .6), on = step(1. - density, h12(i + 17.)); vec2 tilt = (h22(i + 41.) - .5) * 1.25; float face = max(dot(normalize(vec3(tilt.x, 1., tilt.y)), H), 0.);
  return on * smoothstep(.24, .02, k) * (pow(face, 90.) * 9. + .05) * (.6 + .4 * sin(uTime * (1. + r.x * 2.) + r.y * 40.)) * fade; }
void main() {
  vec2 p = vW.xz; float R = length(p); vec3 V = normalize(cameraPosition - vW), H = normalize(V + uSun), hx = hexNear(p); vec2 cell = cellAt(hx.xy); float quiet = cell.y;
  vec2 dir = p / max(R, .001); float ringy = n3(vec3(R * 2.6, dir * .9 + 3.)) * .5 + n3(vec3(R * 7.5, dir * 1.7 + 9.)) * .35 + n3(vec3(R * 19., dir * 2.4 + 17.)) * .15; // fine grooves, like a planet's rings
  float puff = fbm(vec3(p * .55, uTime * .01)), dens = mix(.35, 1., smoothstep(.2, .75, ringy)) * mix(.45, 1.15, smoothstep(.3, .7, puff));
  float gap = mix(1., smoothstep(.86, 1.10, hx.z), cell.x), lip = cell.x * exp(-pow((hx.z - 1.02) / .06, 2.)); dens = dens * gap + lip * .5;
  float wave = 0.; vec3 waveC = vec3(0.); for (int i = 0; i < 6; i++) { if (uPulse[i].z < 0.) continue; float d = length(p - uPulse[i].xy), rad = uPulse[i].z * 3.4, w = .16 + rad * .035, k = exp(-pow((d - rad) / w, 2.)) + .45 * exp(-pow((d - rad + w * 2.6) / (w * .8), 2.)); k *= uPulse[i].w * exp(-uPulse[i].z * .42); wave += k; waveC += k * uTint[i]; }
  dens *= 1. + wave * 1.2; float edge = smoothstep(27., 12., R);
  float px = max(length(dFdx(p)), length(dFdy(p))), g = grains(p, 26., .5, H, 1. - smoothstep(.01, .034, px)) * 1.1 + grains(p + 5.3, 58., .55, H, 1. - smoothstep(.006, .016, px)) * .8 + grains(p + 9.1, 120., .6, H, 1. - smoothstep(.0035, .009, px)) * .55;
  float lobe = pow(max(H.y, 0.), 46.), wide = pow(max(H.y, 0.), 9.); vec3 sun = uSunColor * (1. - uNight * .93), gold = sun * vec3(1.15, .74, .42), c = vec3(.022, .050, .068) * (.6 + .5 * uSun.y) + sun * vec3(.012, .017, .020) + gold * wide * .075; // body of the haze: cool, warming towards the sun
  c += (gold * (lobe * .42 + g * (wide * 1.7 + lobe * 7.)) + sun * g * .12) * (1. - quiet * .95); c += vec3(.45, .62, .75) * g * uNight * .10; c = mix(c, vec3(dot(c, vec3(.33))) * vec3(.86, .88, 1.) * .55, quiet * .8);
  c += waveC * (.30 + g * 2.6); float a = clamp(dens * (.24 + lobe * .28 + wide * .10 + wave * .4), 0., .9) * edge;
  gl_FragColor = vec4(c * dens * edge, a);
}`,
    });
    m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; // light adds, body covers
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), m); this.mesh.position.y = -0.3; this.mesh.renderOrder = 5;
  }
  setCell(q: number, r: number, world: number, silence: number): void { const i = ((q + 5) * CELLS + r + 5) * 2; this.cells[i] = world; this.cells[i + 1] = silence; }
  /** A gate opens at x,z: the sound rolls outwards. */
  pulse(x: number, z: number, strength = 1, color: THREE.ColorRepresentation = '#bfe8dc'): void { this.pulses[this.next].set(x, z, 0, strength); this.tint[this.next].set(color); this.next = (this.next + 1) % 6; }
  tick(dt: number): void { for (const p of this.pulses) if (p.z >= 0) { p.z += dt; if (p.z > 9) p.z = -1; } }
  /** For stills: put a wave somewhere without waiting for it. */
  freeze(i: number, x: number, z: number, age: number, strength: number, color: THREE.ColorRepresentation): void { this.pulses[i].set(x, z, age, strength); this.tint[i].set(color); }
}

/** A huge banded world far below the disc. Pure scenery: it gives the eye a sense of scale. */
export function makeGiant(): THREE.Mesh {
  const m = new THREE.ShaderMaterial({ uniforms: { uSun: shared.uSun, uSunColor: shared.uSunColor, uNight: shared.uNight, uTime: shared.uTime }, vertexShader: `varying vec3 vO, vN, vW; void main() { vO = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `varying vec3 vO, vN, vW; uniform vec3 uSun, uSunColor; uniform float uNight, uTime; ${NOISE}
void main() { vec3 o = normalize(vO), n = normalize(vN), V = normalize(cameraPosition - vW); float w = fbm(o * vec3(3., 9., 3.) + vec3(uTime * .004, 0., 0.)), b = o.y * 7. + w * 1.5, k = .5 + .5 * sin(b * 2.4), j = fbm(vec3(o.x * 5., b * 2.2, o.z * 5.));
  vec3 c = mix(vec3(.10, .20, .23), vec3(.52, .47, .38), k); c = mix(c, vec3(.60, .33, .24), smoothstep(.52, .78, j)); c *= .7 + .6 * j; float l = dot(n, uSun), lit = smoothstep(-.12, .55, l), rim = pow(1. - max(dot(n, V), 0.), 3.2);
  c = c * (uSunColor * lit * .62 + vec3(.006, .012, .018)) + vec3(.20, .52, .60) * rim * (.10 + lit * .75) * (1. - uNight * .6); gl_FragColor = vec4(c, 1.); }` });
  const g = new THREE.Mesh(new THREE.SphereGeometry(1, 72, 48), m); g.position.set(12, -21, -30); g.scale.setScalar(11); g.rotation.set(0.35, 0, 0.42); g.renderOrder = -5; return g;
}

/** Drifting rocks in the disc, for scale. */
export function makeRocks(geos: THREE.BufferGeometry[], mat: THREE.Material, count = 260, clear: (x: number, z: number) => boolean = () => true): THREE.Group {
  const g = new THREE.Group(); let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const geo of geos) {
    const im = new THREE.InstancedMesh(geo, mat, Math.ceil(count / geos.length)), o = new THREE.Object3D(); let n = 0;
    for (let i = 0; i < im.count * 6 && n < im.count; i++) { const a = rnd() * 6.283, d = 1.5 + rnd() ** 0.7 * 17, x = Math.cos(a) * d, z = Math.sin(a) * d; if (!clear(x, z)) continue; o.position.set(x, -0.34 + (rnd() - 0.5) * 0.22, z); o.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6); o.scale.setScalar(0.25 + rnd() ** 3 * 1.5); o.updateMatrix(); im.setMatrixAt(n++, o.matrix); }
    im.count = n; im.castShadow = im.receiveShadow = true; g.add(im);
  }
  return g;
}

/** The sun's day. t: 0 dawn, 0.5 noon, 1 dusk, 1.3 to 1.4 deep night, 1.6 dawn again. */
export class Sun {
  readonly light = new THREE.DirectionalLight(0xffffff, 3); readonly fill = new THREE.HemisphereLight(0x8fb2c4, 0x2a2220, 0.5); t = 0.3;
  constructor(shadow = 4096, reach = 11) {
    const c = this.light.shadow.camera; this.light.castShadow = true; this.light.shadow.mapSize.set(shadow, shadow); c.left = c.bottom = -reach; c.right = c.top = reach; c.near = 1; c.far = 60; this.light.shadow.normalBias = 0.018; this.light.shadow.bias = -0.0004; this.light.shadow.radius = 2.5;
  }
  /** Narrow the shadows to what is being looked at, so they stay sharp up close. */
  reach(r: number): void { const c = this.light.shadow.camera; if (Math.abs(c.right - r) < r * 0.04) return; c.left = c.bottom = -r; c.right = c.top = r; c.updateProjectionMatrix(); }
  set(t: number, look: THREE.Vector3 = new THREE.Vector3()): void {
    this.t = t; const late = t > 1.4, night = late ? 1 - THREE.MathUtils.smoothstep(t, 1.4, 1.6) : THREE.MathUtils.smoothstep(t, 0.92, 1.3), day = late ? 0 : Math.min(t, 1), az = THREE.MathUtils.lerp(-2.45, -0.55, day), el = 0.16 + Math.sin(Math.PI * THREE.MathUtils.clamp(day, 0.03, 0.97)) * 0.62;
    const sun = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)), moon = new THREE.Vector3(-0.55, 0.62, -0.56).normalize(), dir = sun.clone().lerp(moon, night).normalize();
    const low = 1 - THREE.MathUtils.smoothstep(el, 0.15, 0.62), warm = new THREE.Color('#fff1dc').lerp(new THREE.Color('#ffa05c'), low * 0.8), col = warm.lerp(new THREE.Color('#7fa4d8'), night);
    this.light.color.copy(col); this.light.intensity = THREE.MathUtils.lerp(4.4 - low * 0.7, 0.62, night); this.light.position.copy(look).addScaledVector(dir, 30); this.light.target.position.copy(look); this.light.target.updateMatrixWorld();
    this.fill.intensity = THREE.MathUtils.lerp(0.55, 0.24, night); shared.uSun.value.copy(dir); shared.uSunColor.value.copy(col).multiplyScalar(THREE.MathUtils.lerp(1.5, 0.35, night)); shared.uNight.value = night;
  }
}
