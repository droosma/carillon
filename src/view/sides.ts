// Whose somebody is, on the ground under their feet. Ours: a closed ring. Theirs: a ring broken into three arcs, and their leader has
// one more arc inside it. The shape says it as well as the colour.
import * as THREE from 'three';
import { hexAt } from '../core/battle/field.ts';
import type { Arena } from './arena.ts';
import { slopeOf } from './grid.ts';
import { shared } from './surface.ts';

export type Kind = 'ours' | 'theirs' | 'head';
export interface Foot { at: THREE.Vector3; kind: Kind; down: boolean }

const KINDS: Kind[] = ['ours', 'theirs', 'head'];
const LIFT = 0.004, ACROSS = 0.7, DOWN = 1 / 3;
const TEAL = new THREE.Color('#5fe0d2'), RED = new THREE.Color('#ff927c'), DARK = new THREE.Color('#05090e');

const VERTEX = /* glsl */ `
attribute vec2 aWho; varying vec2 vP, vWho; uniform float uRadius;
void main() {
  vec2 near = normalize(vec2(viewMatrix[0][2], viewMatrix[2][2])), p = position.xz / uRadius;
  vP = vec2(dot(p, vec2(near.y, -near.x)), dot(p, near)); vWho = aWho;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.);
}`;

const FRAGMENT = /* glsl */ `
varying vec2 vP, vWho; uniform vec3 uTeal, uRed, uDark; uniform float uNight;
float band(float d, float from, float to) { float w = max(fwidth(d), .001); return smoothstep(from - w, from + w, d) * (1. - smoothstep(to - w, to + w, d)); }
void main() {
  float r = length(vP), w = max(fwidth(r), .001), a = atan(vP.x, vP.y);
  int kind = int(vWho.x + .5);
  float light = band(r, .78, .97), shade = band(r, .68, 1.);
  if (kind > 0) {
    light = band(r, .74, .98); shade = band(r, .63, 1.);
    float open = smoothstep(-w, w, (abs(mod(a, 2.0944) - 1.0472) - .42) * r);
    light *= open; shade *= open;
  }
  if (kind == 2) {
    float inner = 1. - smoothstep(-w, w, (abs(a) - 1.05) * r);
    light = max(light, band(r, .44, .62) * inner); shade = max(shade, band(r, .36, .70) * inner);
  }
  vec4 o = mix(vec4(uDark, shade * .65 * (1. - uNight * .4)), vec4(kind == 0 ? uTeal : uRed, kind == 0 ? .8 : .92), light);
  o.a *= vWho.y;
  if (o.a < .01) discard;
  gl_FragColor = o;
}`;

export class Sides {
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly at: Arena['at'];
  private readonly slopes: [x: number, z: number][];
  private readonly who: THREE.InstancedBufferAttribute;

  constructor(at: Arena['at']) {
    this.at = at;
    this.slopes = at.map((_, i) => slopeOf(at, i));
    const o = at[hexAt(0, 0)], e = at[hexAt(1, 0)], radius = Math.hypot(e.x - o.x, e.z - o.z) * ACROSS / 2;
    const shape = new THREE.PlaneGeometry(radius * 2, radius * 2).rotateX(-Math.PI / 2);
    this.who = new THREE.InstancedBufferAttribute(new Float32Array(at.length * 2), 2);
    shape.setAttribute('aWho', this.who);
    this.mesh = new THREE.InstancedMesh(shape, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -20,
      uniforms: { uNight: shared.uNight, uRadius: { value: radius }, uTeal: { value: TEAL }, uRed: { value: RED }, uDark: { value: DARK } },
      vertexShader: VERTEX, fragmentShader: FRAGMENT,
    }), at.length);
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    // under the marks of the grid, which are drawn over it
    this.mesh.renderOrder = 1;
  }

  show(feet: Foot[]): void {
    const m = new THREE.Matrix4();
    feet.forEach(({ at: p, kind, down }, k) => {
      let i = 0, near = Infinity;
      this.at.forEach((h, n) => { const d = (h.x - p.x) ** 2 + (h.z - p.z) ** 2; if (d < near) { near = d; i = n; } });
      const h = this.at[i], [gx, gz] = this.slopes[i], y = Math.max(p.y, h.y + gx * (p.x - h.x) + gz * (p.z - h.z)) + LIFT;
      this.mesh.setMatrixAt(k, m.set(1, 0, 0, p.x, gx, 1, gz, y, 0, 0, 1, p.z, 0, 0, 0, 1));
      this.who.setXY(k, KINDS.indexOf(kind), down ? DOWN : 1);
    });
    this.mesh.count = feet.length;
    this.mesh.visible = feet.length > 0;
    this.mesh.instanceMatrix.needsUpdate = this.who.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
