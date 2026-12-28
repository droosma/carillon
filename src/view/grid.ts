import * as THREE from 'three';
import { hexAt, next } from '../core/battle/field.ts';
import { sightTo } from '../core/battle/sight.ts';
import type { Field } from '../core/types.ts';
import type { Arena } from './arena.ts';
import { shared } from './surface.ts';

export type Mark = 'none' | 'near' | 'far' | 'aim' | 'danger' | 'way';

const MARKS: Mark[] = ['none', 'near', 'far', 'aim', 'danger', 'way'];
export const LIFT = 0.007;
const CHEST = 0.04;
const SHIELD = { 1: { high: 0.018, thick: 0.008 }, 2: { high: 0.055, thick: 0.013 } } as const;
const TEAL = new THREE.Color('#5fe0d2'), AMBER = new THREE.Color('#f2b552'), RED = new THREE.Color('#ff5a48'), PALE = new THREE.Color('#eaf3f6'), DARK = new THREE.Color('#05090e');

/** What the colours of a shield are multiplied by: as they are, or lit because it is in the way of a shot. */
const PLAIN = new THREE.Color(1, 1, 1), GLOW = new THREE.Color(4, 0.65, 0.12);

const HEX_VERTEX = /* glsl */ `
attribute vec3 aLook; varying vec2 vP; varying vec3 vLook; uniform float uRadius;
void main() { vP = position.xz / uRadius; vLook = aLook; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.); }`;

const HEX_FRAGMENT = /* glsl */ `
varying vec2 vP; varying vec3 vLook; uniform float uTime, uNight; uniform vec3 uTeal, uAmber, uRed, uPale, uDark;
float band(float d, float from, float to) { float w = max(fwidth(d), .001); return smoothstep(from - w, from + w, d) * (1. - smoothstep(to - w, to + w, d)); }
void main() {
  float d = max(abs(vP.x), max(abs(dot(vP, vec2(.5, .866))), abs(dot(vP, vec2(.5, -.866))))) / .866, r = length(vP);
  int mark = int(vLook.x + .5);
  vec3 c = uTeal; float light = 0., fill = 0., shade = 0.;
  if (mark == 1) { light = band(d, .80, .92); fill = .24; shade = band(d, .92, .99); }
  if (mark == 2) { float a = atan(vP.y, vP.x) * 6. / 6.2832, dash = step(.5, fract(a * 4. + .25)); light = band(d, .80, .90) * dash * .9; fill = .04; shade = band(d, .90, .96) * dash; }
  if (mark == 3) { c = uAmber; float cross = max(1. - step(.075, abs(vP.x)), 1. - step(.075, abs(vP.y))) * step(.30, r) * step(r, .80); light = max(band(r, .46, .60), cross); fill = .08; shade = max(band(r, .60, .68), band(r, .38, .46)); }
  if (mark == 4) { c = uRed; float s = fract((vP.x + vP.y) * 2.2), stripe = step(.7, s) * step(d, .90); light = max(band(d, .84, .92), stripe * .55); fill = .05; shade = band(d, .92, .99); }
  if (mark == 5) { c = uPale; light = max(band(d, .82, .92), band(d, .50, .60)); fill = .10; shade = band(d, .92, .99); }
  vec4 o = vec4(c, max(light * .95, fill * step(d, .92)));
  o = mix(o, vec4(uDark, .6), shade * (1. - light) * (1. - uNight));
  if (vLook.y > .5) { float e = band(d, .84, 1.0); o = mix(o, vec4(uPale, 1.), e); }
  if (vLook.z > .5) {
    float corner = step(.80, r) * band(d, .66 + .03 * sin(uTime * 4.), .98);
    float dot0 = 1. - smoothstep(.12, .17, r);
    o = mix(o, vec4(uPale, 1.), max(corner, dot0));
  }
  if (o.a < .01) discard;
  gl_FragColor = vec4(o.rgb * (1. + uNight * .2), o.a);
}`;

const STROKE_VERTEX = /* glsl */ `
attribute vec3 aStroke; varying vec3 vStroke;
void main() { vStroke = aStroke; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }`;

const STROKE_FRAGMENT = /* glsl */ `
varying vec3 vStroke; uniform float uTime, uNight; uniform vec3 uColor, uDark;
void main() {
  float along = vStroke.x, side = abs(vStroke.y), kind = vStroke.z;
  if (kind > .5 && kind < 1.5 && fract((along - uTime * .05) / .045) > .55) discard;
  float rim = step(.55, side);
  gl_FragColor = vec4(mix(uColor * (1. + uNight * .5), uDark, rim), mix(1., .75, rim));
}`;

interface Point { x: number; y: number; z: number }

class Stroke {
  private readonly position: number[] = [];
  private readonly stroke: number[] = [];
  private put(p: Point, along: number, side: number, kind: number): void { this.position.push(p.x, p.y, p.z); this.stroke.push(along, side, kind); }
  bar(a: Point, b: Point, wide: number, from: number, kind: number): number {
    const dx = b.x - a.x, dz = b.z - a.z, long = Math.hypot(dx, dz) || 1, ox = -dz / long * wide / 2, oz = dx / long * wide / 2, to = from + long;
    const corner = (p: Point, side: number): Point => ({ x: p.x + ox * side, y: p.y, z: p.z + oz * side });
    for (const [p, along, side] of [[a, from, -1], [b, to, -1], [b, to, 1], [a, from, -1], [b, to, 1], [a, from, 1]] as const) this.put(corner(p, side), along, side, kind);
    return to;
  }
  write(g: THREE.BufferGeometry): void {
    g.dispose();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('aStroke', new THREE.Float32BufferAttribute(this.stroke, 3));
  }
}

/** How the ground of a hexagon tilts, from where its neighbours lie: the rise for a step in x and in z. */
export function slopeOf(at: Arena['at'], i: number): [x: number, z: number] {
  const o = at[i];
  let xx = 0, xz = 0, zz = 0, xy = 0, zy = 0;
  for (const n of next(i)) {
    if (n < 0) continue;
    const dx = at[n].x - o.x, dy = at[n].y - o.y, dz = at[n].z - o.z;
    xx += dx * dx; xz += dx * dz; zz += dz * dz; xy += dx * dy; zy += dz * dy;
  }
  const det = xx * zz - xz * xz;
  return det ? [(xy * zz - zy * xz) / det, (zy * xx - xy * xz) / det] : [0, 0];
}

export class Grid {
  readonly root = new THREE.Group();
  calm = false;
  private readonly at: Arena['at'];
  private readonly field: Field;
  private readonly wide: number;
  private readonly time = { value: 0 };
  private readonly hexes: THREE.InstancedMesh;
  private readonly looks: THREE.InstancedBufferAttribute;
  private readonly lies: THREE.Matrix4[];
  private readonly bars: THREE.InstancedMesh;
  private readonly walk: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly sight: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor(at: Arena['at'], field: Field) {
    this.at = at; this.field = field;
    const o = at[hexAt(0, 0)], e = at[hexAt(1, 0)];
    this.wide = Math.hypot(e.x - o.x, e.z - o.z);
    const radius = this.wide / Math.sqrt(3) * 0.95, turn = Math.atan2(-(e.z - o.z), e.x - o.x);

    const shape = new THREE.CircleGeometry(radius, 6, Math.PI / 6).rotateX(-Math.PI / 2);
    this.looks = new THREE.InstancedBufferAttribute(new Float32Array(at.length * 3), 3);
    shape.setAttribute('aLook', this.looks);
    const flat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -30,
      uniforms: { uTime: this.time, uNight: shared.uNight, uRadius: { value: radius }, uTeal: { value: TEAL }, uAmber: { value: AMBER }, uRed: { value: RED }, uPale: { value: PALE }, uDark: { value: DARK } },
      vertexShader: HEX_VERTEX, fragmentShader: HEX_FRAGMENT,
    });
    this.hexes = new THREE.InstancedMesh(shape, flat, at.length);
    this.lies = at.map((_, i) => this.lie(i, turn));
    const nothing = new THREE.Matrix4().makeScale(0, 0, 0);
    at.forEach((_, i) => this.hexes.setMatrixAt(i, nothing));
    this.hexes.visible = false;
    this.hexes.renderOrder = 2;

    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), normal = box.getAttribute('normal');
    const shade = Array.from({ length: normal.count }, (_, i) => (normal.getY(i) > 0.5 ? PALE : TEAL.clone().multiplyScalar(Math.abs(normal.getZ(i)) > 0.5 ? 0.75 : 0.3)).toArray()).flat();
    box.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
    this.bars = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ vertexColors: true }), 6);
    this.bars.count = 0;
    this.bars.visible = false;
    for (let i = 0; i < 6; i++) this.bars.setColorAt(i, PLAIN);

    const stroke = (depthTest: boolean): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> => {
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, depthTest, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40,
        uniforms: { uTime: this.time, uNight: shared.uNight, uColor: { value: PALE.clone() }, uDark: { value: DARK } },
        vertexShader: STROKE_VERTEX, fragmentShader: STROKE_FRAGMENT,
      }));
      mesh.visible = false; mesh.frustumCulled = false;
      return mesh;
    };
    this.walk = stroke(true); this.walk.renderOrder = 3;
    this.sight = stroke(false); this.sight.renderOrder = 4;
    this.hexes.frustumCulled = this.bars.frustumCulled = false;
    this.root.add(this.hexes, this.bars, this.walk, this.sight);
  }

  private lie(i: number, turn: number): THREE.Matrix4 {
    const o = this.at[i], [gx, gz] = slopeOf(this.at, i);
    const slope = new THREE.Matrix4().set(1, 0, 0, o.x, gx, 1, gz, o.y + LIFT, 0, 0, 1, o.z, 0, 0, 0, 1);
    return slope.multiply(new THREE.Matrix4().makeRotationY(turn));
  }

  show(marks: Mark[], here: number, chosen: number): void {
    const look = this.looks.array as Float32Array, nothing = new THREE.Matrix4().makeScale(0, 0, 0);
    let changed = false, any = false;
    for (let i = 0; i < this.at.length; i++) {
      const mark = Math.max(0, MARKS.indexOf(marks[i] ?? 'none')), points = i === here ? 1 : 0, picked = i === chosen ? 1 : 0, o = i * 3;
      const drawn = mark + points + picked > 0;
      any ||= drawn;
      if (look[o] === mark && look[o + 1] === points && look[o + 2] === picked) continue;
      look[o] = mark; look[o + 1] = points; look[o + 2] = picked;
      this.hexes.setMatrixAt(i, drawn ? this.lies[i] : nothing);
      this.looks.addUpdateRange(o, 3);
      this.hexes.instanceMatrix.addUpdateRange(i * 16, 16);
      changed = true;
    }
    this.hexes.visible = any;
    if (changed) this.looks.needsUpdate = this.hexes.instanceMatrix.needsUpdate = true;
  }

  /** The shields of a hexagon. Those towards a hexagon in `glow` light up: they are in the way of a shot. */
  shields(hex: number, sides: (0 | 1 | 2)[], glow: number[] = []): void {
    let count = 0;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    if (hex >= 0) next(hex).forEach((n, d) => {
      const cover = sides[d];
      if (n < 0 || !cover) return;
      const a = this.at[hex], b = this.at[n], dx = b.x - a.x, dz = b.z - a.z, { high, thick } = SHIELD[cover];
      const where = new THREE.Vector3(a.x + dx * 0.46, a.y + (b.y - a.y) * 0.46 + LIFT, a.z + dz * 0.46);
      q.setFromAxisAngle(up, Math.atan2(dx, dz));
      m.compose(where, q, new THREE.Vector3(this.wide * 0.4, high, thick));
      this.bars.setColorAt(count, glow.includes(n) ? GLOW : PLAIN);
      this.bars.setMatrixAt(count++, m);
    });
    this.bars.count = count;
    this.bars.visible = count > 0;
    this.bars.instanceMatrix.needsUpdate = this.bars.instanceColor!.needsUpdate = true;
  }

  way(path: number[]): void {
    this.walk.visible = path.length > 1;
    if (!this.walk.visible) return;
    const points = path.map(i => ({ x: this.at[i].x, y: this.at[i].y + LIFT * 2, z: this.at[i].z })), s = new Stroke(), wide = this.wide * 0.17;
    let along = 0;
    for (let i = 1; i < points.length; i++) along = s.bar(points[i - 1], points[i], wide, along, 1);
    const end = points[points.length - 1], last = points[points.length - 2], dx = end.x - last.x, dz = end.z - last.z, long = Math.hypot(dx, dz), ux = dx / long, uz = dz / long, size = this.wide * 0.3;
    for (const side of [-1, 1]) s.bar({ x: end.x - (ux + uz * side) * size, y: end.y, z: end.z - (uz - ux * side) * size }, end, wide, 0, 0);
    s.write(this.walk.geometry);
  }

  line(from: number, to: number, clear: boolean): void {
    this.sight.visible = from >= 0 && to >= 0 && from !== to;
    if (!this.sight.visible) return;
    const over = (i: number): Point => ({ x: this.at[i].x, y: this.at[i].y + CHEST, z: this.at[i].z });
    const a = over(from), b = over(to), s = new Stroke(), wide = this.wide * 0.16, size = this.wide * 0.27;
    const part = (t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
    const mark = (p: Point, corners: [number, number][]): void => { for (let i = 1; i < corners.length; i += 2) s.bar({ x: p.x + corners[i - 1][0] * size, y: p.y, z: p.z + corners[i - 1][1] * size }, { x: p.x + corners[i][0] * size, y: p.y, z: p.z + corners[i][1] * size }, wide, 0, 0); };
    mark(a, [[-0.4, 0], [0.4, 0], [0, -0.4], [0, 0.4]]);
    if (clear) {
      s.bar(a, b, wide, 0, 0);
      mark(b, [[-1, 0], [0, -1], [0, -1], [1, 0], [1, 0], [0, 1], [0, 1], [-1, 0]]);
    } else {
      const lost = sightTo(this.field, from, to), at = part(lost < 1 ? lost : 0.5);
      const along = s.bar(a, at, wide, 0, 0);
      s.bar(at, b, wide * 0.7, along, 1);
      mark(at, [[-1, -1], [1, 1], [-1, 1], [1, -1]]);
    }
    (this.sight.material.uniforms.uColor.value as THREE.Color).copy(clear ? AMBER : RED);
    s.write(this.sight.geometry);
  }

  tick(dt: number): void {
    if (!this.calm) this.time.value += dt;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const mesh of [this.hexes, this.bars, this.walk, this.sight]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    this.hexes.dispose(); this.bars.dispose();
    this.root.clear();
  }
}
