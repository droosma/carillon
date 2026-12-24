// Everything that flashes for a moment: bolts of light, muzzle flashes, sparks, shock waves, screens of vibrating strings. All of it is one mesh and one shader; a new
// one takes the place of the oldest.
import * as THREE from 'three';
import { shared } from './surface.ts';

const MOST = 160;
const KIND = { bolt: 0, flash: 1, ring: 2, spark: 3, screen: 4 } as const;

export class Effects {
  readonly mesh: THREE.Mesh;
  private readonly bright = { value: 1 };
  /** How bright all of it is, 1 for under the open sky. */
  set gain(v: number) { this.bright.value = v; }
  private next = 0;
  private readonly from: THREE.InstancedBufferAttribute; private readonly to: THREE.InstancedBufferAttribute; private readonly hue: THREE.InstancedBufferAttribute; private readonly life: THREE.InstancedBufferAttribute;
  private readonly c = new THREE.Color();
  constructor() {
    const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2); g.index = quad.index; g.setAttribute('position', quad.getAttribute('position')); g.instanceCount = MOST;
    const make = (name: string, size: number): THREE.InstancedBufferAttribute => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MOST * size), size); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.from = make('aFrom', 3); this.to = make('aTo', 3); this.hue = make('aHue', 3); this.life = make('aLife', 4); for (let i = 0; i < MOST; i++) this.life.setXYZW(i, -99, 1, 0, 0);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: shared.uTime, uGain: this.bright },
      vertexShader: /* glsl */ `attribute vec3 aFrom, aTo, aHue; attribute vec4 aLife; uniform float uTime; varying vec2 vP; varying vec3 vC; varying float vT, vKind, vS;
void main() {
  vS = uTime - aLife.x;
  float t = (uTime - aLife.x) / max(aLife.y, .001), size = aLife.w; vP = position.xy; vC = aHue; vT = t; vKind = aLife.z;
  if (t < 0. || t > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  if (vKind < .5) { // a bolt: a short piece of light on its way from one place to the other
    vec4 a = viewMatrix * vec4(mix(aFrom, aTo, clamp(t * 1.35 - .35, 0., 1.)), 1.), b = viewMatrix * vec4(mix(aFrom, aTo, clamp(t * 1.35, 0., 1.)), 1.); vec2 d = normalize(b.xy - a.xy + vec2(1e-5, 0.)); vec4 v = mix(a, b, position.x * .5 + .5); v.xy += vec2(-d.y, d.x) * position.y * size + d * position.x * size; gl_Position = projectionMatrix * v;
  } else if (vKind > 3.5) { // a panel that stands on the ground between two points
    gl_Position = projectionMatrix * viewMatrix * vec4(mix(aFrom, aTo, position.x * .5 + .5) + vec3(0., (position.y * .5 + .5) * size, 0.), 1.);
  } else if (vKind > 1.5 && vKind < 2.5) { gl_Position = projectionMatrix * viewMatrix * vec4(aFrom + vec3(position.x, 0., position.y) * size, 1.); }
  else {
    vec3 p = vKind < 1.5 ? aFrom : aFrom + (aTo - aFrom) * (1. - (1. - t) * (1. - t)) - vec3(0., size * 9. * t * t, 0.); vec4 v = viewMatrix * vec4(p, 1.); v.xy += position.xy * size * (vKind < 1.5 ? .5 + t * .8 : 1. - t * .7); gl_Position = projectionMatrix * v;
  }
}`,
      fragmentShader: /* glsl */ `uniform float uGain; varying vec2 vP; varying vec3 vC; varying float vT, vKind, vS;
void main() {
  float k = 0., hot = 0., r = length(vP), fade = 1. - vT;
  if (vKind < .5) { float across = exp(-vP.y * vP.y * 5.), core = exp(-vP.y * vP.y * 40.), along = smoothstep(-1., .7, vP.x) * smoothstep(1., .85, vP.x); k = across * along * 1.1; hot = core * along * 1.6; }
  else if (vKind < 1.5) { float a = atan(vP.y, vP.x), ray = pow(abs(cos(a * 2.5 + .4)), 24.) * exp(-r * 3.); k = (exp(-r * r * 9.) + ray * .8) * fade * fade * 1.6; hot = exp(-r * r * 38.) * fade * 2.; }
  else if (vKind < 2.5) { float edge = vT * .92, w = .03 + .05 * vT; k = (exp(-pow((r - edge) / w, 2.)) * .30 + exp(-pow((r - edge) / (w * 2.6), 2.)) * step(r, edge) * .10) * fade * fade; hot = exp(-pow((r - edge) / (w * .22), 2.)) * fade * fade * .16; }
  else if (vKind > 3.5) { // strings that sound: each its own length and its own note, all fixed at the foot
    float n = 7., u = (vP.x * .5 + .5) * n, i = floor(u), up = vP.y * .5 + .5, tall = .8 + .18 * sin(i * 2.1 + vC.r * 9.), y = up / tall;
    float swing = sin(y * 3.1416 * (2. + mod(i, 3.))) * sin(vS * (34. + i * 5.)) * .2, off = fract(u) - .5 - swing;
    float open = smoothstep(0., .1, vT) * smoothstep(1., .82, vT), on = step(up, tall * min(1., vS * 5.)) * smoothstep(1., .9, y) * open;
    k = (exp(-off * off * 60.) * .5 + .07) * on; hot = exp(-off * off * 700.) * on * .45 + exp(-pow((y - 1.) * 16., 2.)) * exp(-off * off * 90.) * open * .5;
  }
  else { k = exp(-r * r * 5.) * fade * 1.4; hot = exp(-r * r * 26.) * fade * 1.6; }
  gl_FragColor = vec4((vC * k + vec3(1.) * hot) * uGain, 1.);
}`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 9;
  }
  private put(kind: number, from: THREE.Vector3, to: THREE.Vector3, color: THREE.ColorRepresentation, seconds: number, size: number, wait = 0): void {
    const i = this.next; this.next = (i + 1) % MOST; this.c.set(color); this.from.setXYZ(i, from.x, from.y, from.z); this.to.setXYZ(i, to.x, to.y, to.z); this.hue.setXYZ(i, this.c.r, this.c.g, this.c.b); this.life.setXYZW(i, shared.uTime.value + wait, seconds, kind, size);
    this.from.needsUpdate = this.to.needsUpdate = this.hue.needsUpdate = this.life.needsUpdate = true;
  }
  /** A shot from one place to another, with a flash where it starts and sparks where it lands. */
  shot(from: THREE.Vector3, to: THREE.Vector3, color: THREE.ColorRepresentation, size: number): void { const fly = Math.max(0.12, from.distanceTo(to) / (size * 230)); this.flash(from, color, size * 6.5, 0.2); this.put(KIND.bolt, from, to, color, fly, size); this.burst(to, color, 9, size * 0.7, fly * 0.9); }
  flash(at: THREE.Vector3, color: THREE.ColorRepresentation, size: number, seconds = 0.16, wait = 0): void { this.put(KIND.flash, at, at, color, seconds, size, wait); }
  /** Sparks that fly out and fall. */
  burst(at: THREE.Vector3, color: THREE.ColorRepresentation, n: number, size: number, wait = 0): void {
    this.flash(at, color, size * 6, 0.2, wait); const to = new THREE.Vector3();
    for (let i = 0; i < n; i++) { const a = i * 2.4 + at.x * 90, up = 0.3 + ((i * 7) % 5) / 6, far = size * (9 + ((i * 3) % 4) * 5); to.set(at.x + Math.cos(a) * far, at.y + up * far, at.z + Math.sin(a) * far); this.put(KIND.spark, at, to, color, 0.35 + ((i * 5) % 4) * 0.09, size * 0.8, wait); }
  }
  /** A screen of five panels in a half circle on the ground, open at the back. `way` is where it faces. */
  screen(at: THREE.Vector3, way: number, wide: number, tall: number, color: THREE.ColorRepresentation, seconds: number): void {
    const corner = (i: number): THREE.Vector3 => { const a = way + (i / 5 - 0.5) * 2.7; return new THREE.Vector3(at.x + Math.sin(a) * wide, at.y, at.z + Math.cos(a) * wide); };
    for (let i = 0; i < 5; i++) this.put(KIND.screen, corner(i + 0.04), corner(i + 0.96), color, seconds, tall, Math.abs(i - 2) * 0.09);
  }
  /** A wave over the ground. */
  ring(at: THREE.Vector3, color: THREE.ColorRepresentation, size: number, seconds = 0.8, wait = 0): void { this.put(KIND.ring, at, at, color, seconds, size, wait); }
}
