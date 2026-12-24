// Pools of lamplight, and small lights that blink. Real lights are far too expensive by the hundred, so each lamp gets a soft disc on
// the ground that only shows after dark, and each signal light a small star that always faces us.
import * as THREE from 'three';
import { shared } from './surface.ts';

/** How a light behaves: it burns, it is a tube that is about to fail, it flashes once in a while, it swells and fades, or it is a fire. */
export const BEAT = { steady: 0, faulty: 1, blink: 2, pulse: 3, fire: 4 } as const;
export type Beat = keyof typeof BEAT;
/** The same in the shader: how bright a light is now. `own` is a number of its own, so that no two keep time. */
export const FLICKER = /* glsl */ `
float chance(float n, float s) { return fract(n * .7548777 + s * .5698403); }
float flicker(float kind, float own, float t) {
  if (kind < .5) return .93 + .07 * sin(t * 2.3 + own * 40.);
  if (kind < 1.5) {
    float k = t * .33 + own * 9., bad = step(.52, chance(floor(k), own)) * step(fract(k), .42);
    return mix(1., mix(.10, 1., step(.46, chance(floor(t * 19.), own + .3))), bad);
  }
  if (kind < 2.5) { float f = fract(t * .55 + own); return .03 + smoothstep(0., .03, f) * (1. - smoothstep(.09, .24, f)); }
  if (kind < 3.5) { float f = .5 + .5 * sin(t * 1.5 + own * 6.2832); return .30 + .70 * f * f; }
  return .72 + .16 * sin(t * 9.1 + own * 50.) * sin(t * 5.7 + own * 21.) + .12 * sin(t * 14.3 + own * 9.);
}`;

export class Lamps {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private readonly o = new THREE.Object3D();
  private readonly c = new THREE.Color();
  private readonly beat: THREE.InstancedBufferAttribute;
  constructor(most = 900) {
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -40,
      uniforms: { uNight: shared.uNight, uTime: shared.uTime },
      vertexShader: /* glsl */ `attribute float aBeat; varying vec2 vP; varying vec3 vC; uniform float uTime; ${FLICKER}
void main() {
  vP = position.xz * 2.; vC = instanceColor * flicker(aBeat, fract(instanceMatrix[3].x * 7.13 + instanceMatrix[3].z * 5.37), uTime);
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
}`,
      fragmentShader: /* glsl */ `varying vec2 vP; varying vec3 vC; uniform float uNight;
void main() { float d = length(vP); if (d > 1.) discard; gl_FragColor = vec4(vC * pow(1. - d, 2.2) * uNight * .85, 1.); }`,
    });
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    g.setAttribute('aBeat', (this.beat = new THREE.InstancedBufferAttribute(new Float32Array(most), 1)));
    this.mesh = new THREE.InstancedMesh(g, m, most);
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.renderOrder = 4;
  }
  clear(): void {
    this.n = 0;
    this.mesh.count = 0;
  }
  add(x: number, y: number, z: number, reach: number, color: THREE.ColorRepresentation = '#ffb35c', beat: Beat = 'steady'): void {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    const m = this.mesh,
      i = this.n++;
    this.o.position.set(x, y + 0.012, z);
    this.o.scale.set(reach * 2, 1, reach * 2);
    this.o.updateMatrix();
    m.setMatrixAt(i, this.o.matrix);
    m.setColorAt(i, this.c.set(color));
    this.beat.setX(i, BEAT[beat]);
    m.count = this.n;
    m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = this.beat.needsUpdate = true;
  }
}

/** A light one looks into: a signal on a mast, the lamp of a drone, a warning light. */
export interface Glint {
  at: [number, number, number];
  color: string;
  /** Radius of its glow. */ size: number;
  beat?: Beat;
  /** Where in its rhythm it starts, 0 to 1. */ phase?: number;
  /** How much of it is left by day. */ day?: number;
  /** Only a glow, without a bright heart. */ soft?: boolean;
}
export class Glints {
  readonly mesh: THREE.Mesh;
  private readonly at: THREE.InstancedBufferAttribute;
  private readonly color: THREE.InstancedBufferAttribute;
  private readonly how: THREE.InstancedBufferAttribute;
  private readonly c = new THREE.Color();
  private readonly g: THREE.InstancedBufferGeometry;
  /** The colours as they were given. */ private readonly full: Float32Array;
  constructor(most = 160) {
    const g = (this.g = new THREE.InstancedBufferGeometry()),
      wide = (n: number) => {
        const a = new THREE.InstancedBufferAttribute(new Float32Array(most * n), n);
        a.setUsage(THREE.DynamicDrawUsage);
        return a;
      };
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = 0;
    g.setAttribute('aAt', (this.at = wide(4)));
    g.setAttribute('aHue', (this.color = wide(3)));
    g.setAttribute('aHow', (this.how = wide(4)));
    this.full = new Float32Array(most * 3);
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uNight: shared.uNight, uTime: shared.uTime },
      vertexShader: /* glsl */ `attribute vec4 aAt, aHow; attribute vec3 aHue; varying vec2 vP; varying vec3 vC; varying float vHeart;
uniform float uTime, uNight; ${FLICKER}
void main() {
  float now = flicker(aHow.x, aHow.y, uTime); vP = position.xy; vHeart = aHow.w; vC = aHue * now * mix(aHow.z, 1., uNight);
  vec4 v = modelViewMatrix * vec4(aAt.xyz, 1.); v.xy += position.xy * max(aAt.w, .0036 * -v.z) * (.75 + .25 * now); v.z += aAt.w * .7;
  gl_Position = aAt.w > 0. ? projectionMatrix * v : vec4(2., 2., 2., 1.);
}`,
      fragmentShader: /* glsl */ `varying vec2 vP; varying vec3 vC; varying float vHeart;
void main() {
  float d = length(vP), halo = 1. - d; if (d > 1.) discard;
  vec3 c = vC * (halo * halo * halo * .8 + smoothstep(.26, .08, d) * 1.7 * vHeart);
  gl_FragColor = vec4(c + smoothstep(.16, .03, d) * max(vC.r, max(vC.g, vC.b)) * 1.1 * vHeart, 1.);
}`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 11;
  }
  get count(): number {
    return this.g.instanceCount;
  }
  clear(): void {
    this.g.instanceCount = 0;
  }
  /** Returns its number, for lights that move. */
  add(l: Glint): number {
    const i = this.g.instanceCount;
    if (i >= this.at.count) return -1;
    this.g.instanceCount = i + 1;
    this.at.setXYZW(i, ...l.at, l.size);
    this.c.set(l.color);
    this.color.setXYZ(i, this.c.r, this.c.g, this.c.b);
    this.full.set([this.c.r, this.c.g, this.c.b], i * 3);
    this.how.setXYZW(i, BEAT[l.beat ?? 'steady'], l.phase ?? (i * 0.618) % 1, l.day ?? 0.55, l.soft ? 0 : 1);
    this.at.needsUpdate = this.color.needsUpdate = this.how.needsUpdate = true;
    return i;
  }
  move(i: number, x: number, y: number, z: number): void {
    if (i < 0) return;
    this.at.setXYZ(i, x, y, z);
    this.at.needsUpdate = true;
  }
  /** For lights that somebody else switches: how bright this one is now, 0 to 1. */
  dim(i: number, to: number): void {
    if (i < 0) return;
    const w = Math.abs(this.at.getW(i)),
      k = i * 3,
      c = this.full;
    this.at.setW(i, to > 0.02 ? w : -w);
    this.color.setXYZ(i, c[k] * to, c[k + 1] * to, c[k + 2] * to);
    this.at.needsUpdate = this.color.needsUpdate = true;
  }
}
