// The lights in the rooms of the base. The rooms are sculpted in one piece, so here every light in them is found again: each lamp,
// key, screen and line on a screen is a patch of glowing triangles that hangs together. What it is can be told from its size and from
// what it lies on, and then the material makes it behave: keys blink, lines are drawn again and again, bars dance, tubes fail.
import * as THREE from 'three';
import { skyTile } from './cosmos.ts';
import { FLICKER } from './lamps.ts';
import { RIPPLES } from './life.ts';
import { shared } from './surface.ts';

/** What a light does. The place in this list is its number in the shader. */
const KINDS = [
  'none',
  'key',
  'screen',
  'line',
  'bar',
  'strip',
  'faulty',
  'beacon',
  'core',
  'fire',
  'chase',
  'candle',
  'liquid',
  'charge',
  'coil',
  'crystal',
  'off',
] as const;
export type Kind = (typeof KINDS)[number];
export interface Light {
  kind: Kind;
  at: [number, number, number];
  /** Width and height as one looks at it. */ w: number;
  h: number;
  /** How much of that is really lit: little for a line. */ fill: number;
  glow: number;
  corners: number;
  /** A number of its own, 0 to 1. */ own: number;
}
interface Found extends Light {
  points: number[];
  side: THREE.Vector3;
  top: THREE.Vector3;
  face: THREE.Vector3;
  low: [number, number];
}

const off = (l: Light, x: number, z: number): number => Math.hypot(l.at[0] - x, l.at[2] - z);
/** Where size alone does not tell what something is. By room; a room that is not here goes by the general rules. */
const KNOWN: Record<string, (l: Light) => Kind | undefined> = {
  room_infirmary: l => (l.at[0] < 0 && l.at[2] < -0.3 ? (l.w > 0.1 ? 'liquid' : 'off') : off(l, 0.13, -0.08) < 0.05 ? 'candle' : undefined),
  room_pumps: l => (off(l, 0, -0.17) < 0.06 ? (l.w > 0.5 ? 'chase' : 'core') : undefined),
  room_foundry: l =>
    off(l, -0.02, -0.2) < 0.2 || (l.at[0] > 0.45 && l.w > 0.15 && l.h > 0.05)
      ? 'fire'
      : l.at[0] < -0.3 && l.at[1] > 0.09 && l.at[2] < 0
        ? 'key'
        : undefined,
  room_loft: l => (l.at[2] > 0.5 ? 'strip' : l.w < 0.07 && l.h > 0.05 ? 'candle' : l.w < 0.05 ? 'candle' : 'none'),
  room_felt: l => (l.w > 0.38 && l.at[2] < 0 ? 'candle' : l.at[1] > 0.4 ? 'beacon' : undefined),
  room_strongroom: l => (l.at[2] > 0.5 ? 'strip' : l.w > 0.12 ? (l.fill < 0.5 ? 'candle' : 'none') : 'key'),
  room_sluice: l => (l.at[1] < -0.1 ? 'core' : l.at[1] > 0.36 ? 'beacon' : undefined),
  room_bulkheads: l => (l.at[1] > 0.56 && l.w < 0.12 ? 'beacon' : l.w > 0.2 && l.at[2] < -0.5 ? 'none' : undefined),
  room_battery: l =>
    l.at[1] > 0.33 && l.w < 0.1 && l.at[0] < -0.6
      ? 'beacon'
      : l.at[0] > 0.1 && l.at[2] < -0.33 && l.h > 0.08
        ? 'charge'
        : l.at[1] > 0.2 && off(l, 0, -0.15) < 0.55
          ? 'coil'
          : undefined,
  room_guesthouse: l => (off(l, 0.03, -0.24) < 0.1 ? 'core' : l.h > 0.15 ? 'candle' : undefined),
  room_archive: l => (off(l, 0, -0.17) < 0.29 && l.w > 0.3 && l.h < 0.35 && l.fill < 0.4 ? 'candle' : undefined),
  room_lab: l =>
    off(l, 0, -0.18) < 0.16 && l.at[1] > 0.2 && l.glow > 0.5 && l.w < 0.25
      ? 'crystal'
      : off(l, 0, -0.18) < 0.24
        ? 'candle'
        : l.at[1] > 0.26 && l.w > 0.18 && l.h < 0.04
          ? 'faulty'
          : undefined,
  room_drill: l => (l.w > 0.4 && l.at[2] < -0.3 ? 'chase' : l.at[1] > 0.26 && l.w > 0.18 && l.h < 0.04 && l.at[0] > 0.2 ? 'faulty' : undefined),
  room_workshop: l => (l.at[1] > 0.26 && l.at[2] < -0.4 && l.w > 0.1 && l.h < 0.04 ? 'faulty' : off(l, 0.11, -0.13) < 0.2 ? 'candle' : undefined),
  room_gate: l => (l.w > 0.8 || (l.at[1] < 0.05 && l.at[2] < 0.42 && Math.abs(off(l, 0, 0) - 0.53) < 0.06) ? 'chase' : undefined),
  room_empty: l => (l.w > 0.1 && l.at[0] > 0.2 && l.at[1] > 0.25 ? 'faulty' : l.w < 0.04 ? 'beacon' : undefined),
  room_building: l => (l.at[0] > 0.2 && l.w < 0.03 ? 'off' : undefined),
  room_flooded: () => 'beacon',
};
/** Where the ring lies whose lights run round, by room. */
const HUB: Record<string, [number, number]> = { room_pumps: [0, -0.17], room_drill: [0, -0.4], room_gate: [0, 0] };

/** Find every separate light of a room. */
function find(g: THREE.BufferGeometry): Found[] {
  const p = g.getAttribute('position'),
    tint = g.getAttribute('aTint'),
    more = g.getAttribute('aMore'),
    idx = g.index!,
    up = new Int32Array(p.count).map((_, i) => i),
    of = (t: number) => [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)];
  const lit = (i: number) => tint.getW(i) > 0.35 || more.getX(i) > 0.5,
    root = (i: number): number => {
      while (up[i] !== i) {
        up[i] = up[up[i]];
        i = up[i];
      }
      return i;
    },
    tris = new Map<number, number[]>();
  for (let t = 0; t < idx.count; t += 3) {
    const c = of(t);
    if (c.every(lit)) {
      up[root(c[0])] = root(c[1]);
      up[root(c[1])] = root(c[2]);
    }
  }
  for (let t = 0; t < idx.count; t += 3) {
    const c = of(t);
    if (!c.every(lit)) continue;
    const r = root(c[0]),
      l = tris.get(r);
    if (l) l.push(t);
    else tris.set(r, [t]);
  }
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3(),
    e = new THREE.Vector3(),
    f = new THREE.Vector3(),
    watcher = new THREE.Vector3(0, 0.62, 0.78),
    out: Found[] = [];
  for (const list of tris.values()) {
    // the side of it that one sees from the front and from above
    const face = new THREE.Vector3(),
      points = new Set<number>();
    let area = 0;
    for (const t of list) {
      const [i, j, k] = of(t);
      points.add(i).add(j).add(k);
      a.fromBufferAttribute(p, i);
      e.subVectors(b.fromBufferAttribute(p, j), a).cross(f.subVectors(c.fromBufferAttribute(p, k), a));
      const l = e.length();
      if (e.dot(watcher) > l * 0.25) {
        area += l / 2;
        face.addScaledVector(e, l);
      }
    }
    if (face.lengthSq() < 1e-16) face.copy(watcher);
    face.normalize();
    const side = new THREE.Vector3(face.z, 0, -face.x);
    if (side.lengthSq() < 0.02) side.set(1, 0, 0);
    side.normalize();
    const top = new THREE.Vector3().crossVectors(face, side).normalize(),
      mid = new THREE.Vector3();
    let u0 = 9,
      u1 = -9,
      v0 = 9,
      v1 = -9,
      glow = 0;
    for (const i of points) {
      a.fromBufferAttribute(p, i);
      mid.add(a);
      const u = a.dot(side),
        v = a.dot(top);
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      v0 = Math.min(v0, v);
      v1 = Math.max(v1, v);
      glow += tint.getW(i);
    }
    mid.divideScalar(points.size);
    const w = u1 - u0,
      h = v1 - v0;
    out.push({
      kind: 'none',
      at: [mid.x, mid.y, mid.z],
      w,
      h,
      fill: area / Math.max(1e-6, w * h),
      glow: glow / points.size,
      corners: points.size,
      own: Math.abs(Math.sin(mid.x * 127.1 + mid.y * 311.7 + mid.z * 74.7) * 43758.5453) % 1,
      points: [...points],
      side,
      top,
      face,
      low: [u0, v0],
    });
  }
  const screens = out.filter(l => l.glow < 0.72 && l.w > 0.09 && l.w < 0.8 && l.h > 0.06 && l.h < 0.5 && l.fill > 0.4),
    known = KNOWN[g.name];
  for (const s of screens) s.kind = 'screen';
  for (const l of out) {
    a.set(...l.at);
    const on =
      l.kind === 'screen'
        ? null
        : screens.find(
            s =>
              Math.abs(a.dot(s.side) - s.low[0] - s.w / 2) < s.w / 2 &&
              Math.abs(a.dot(s.top) - s.low[1] - s.h / 2) < s.h / 2 &&
              Math.abs(a.dot(s.face) - b.set(...s.at).dot(s.face)) < 0.035,
          );
    if (on) l.kind = l.fill < 0.42 && l.w > 0.09 ? 'line' : l.h > l.w * 1.5 && l.h > 0.028 ? 'bar' : 'key';
    else if (l.w > 0.2 && l.h < 0.05) l.kind = 'strip';
    else if (l.w < 0.2 && l.h < 0.07 && l.w > l.h * 0.8 && l.corners < 45) l.kind = 'key';
    l.kind = known?.(l) ?? l.kind;
  }
  const bank = out.filter(l => l.kind === 'charge').sort((p1, p2) => p1.at[0] - p2.at[0]);
  bank.forEach((l, i) => {
    l.own = i / bank.length;
  });
  return out;
}
export const lightsOf = (g: THREE.BufferGeometry): Light[] => find(g);

const woken = new Map<string, THREE.BufferGeometry>();
/** The same room, but its lights know what they are. */
export function awake(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const had = woken.get(g.name);
  if (had) return had;
  const n = g.getAttribute('position').count,
    p = g.getAttribute('position'),
    lamp = new Uint8Array(n * 4),
    out = new THREE.BufferGeometry(),
    v = new THREE.Vector3(),
    hub = HUB[g.name] ?? [0, 0];
  for (const l of find(g)) {
    const kind = KINDS.indexOf(l.kind);
    if (!kind) continue;
    for (const i of l.points) {
      v.fromBufferAttribute(p, i);
      const u = l.kind === 'chase' ? Math.atan2(v.x - hub[0], v.z - hub[1]) / (Math.PI * 2) + 0.5 : (v.dot(l.side) - l.low[0]) / Math.max(1e-4, l.w);
      lamp.set([Math.round(l.own * 255), kind, Math.round(u * 255), Math.round(((v.dot(l.top) - l.low[1]) / Math.max(1e-4, l.h)) * 255)], i * 4);
    }
  }
  for (const k of Object.keys(g.attributes)) out.setAttribute(k, g.attributes[k]);
  out.setAttribute('aLamp', new THREE.BufferAttribute(lamp, 4, true));
  out.setIndex(g.index);
  out.boundingSphere = g.boundingSphere;
  out.name = g.name;
  woken.set(g.name, out);
  return out;
}

/** The water of the gate as a source of light: where its middle hangs, and how bright it is. */
export const pool = { uPool: { value: new THREE.Vector4(0, 0.34, -0.16, 1) } };
/** Make a material live indoors: its lights behave, and the water throws its light on the walls. */
export function indoors(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const own = m.onBeforeCompile,
    key = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => {
    own.call(m, sh, r);
    Object.assign(sh.uniforms, pool, { uTile: skyTile, uTime: shared.uTime });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aLamp; flat varying vec2 vLamp; varying vec2 vOn; varying vec3 vRoom;')
      .replace(
        '#include <fog_vertex>',
        '#include <fog_vertex>\n  vLamp = aLamp.xy; vOn = aLamp.zw; vRoom = (modelMatrix * vec4(transformed, 1.)).xyz;',
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        'void main() {',
        /* glsl */ `flat varying vec2 vLamp; varying vec2 vOn; varying vec3 vRoom; uniform vec4 uPool; uniform sampler2D uTile; ${RIPPLES} ${FLICKER}
float alive() {
  int k = int(vLamp.y * 255. + .5); if (k == 0) return 1.;
  float own = vLamp.x, t = uTime, u = vOn.x, v = vOn.y, s;
  if (k == 1) { s = floor(t * (.4 + own * 2.4) + own * 17.); return mix(.10, 1.15, step(.3, chance(s, own * 9.))); }
  if (k == 2) {
    s = fract(v * .5 + t * .11 + own);
    return .86 + .07 * sin(v * 95. + t * 4.) + .24 * smoothstep(.05, 0., abs(s - .5)) - .4 * step(.988, chance(floor(t * 11.), own));
  }
  if (k == 3) { s = fract(t * .34 + own - u); return .15 + 1.5 * exp(-s * 4.4); }
  if (k == 4) {
    s = .2 + .8 * abs(sin(t * (1.1 + own * 2.3) + own * 40.) * .7 + .3 * sin(t * (4.1 + own * 3.) + own * 11.));
    return mix(.08, 1.1, step(v, s));
  }
  if (k == 5) return .74 + .8 * smoothstep(.15, 0., abs(fract(u - t * .15 + own) - .5));
  if (k == 6) return flicker(1., own, t);
  if (k == 7) { s = max(0., sin(t * 3.4 + own * 6.28)); s *= s; return .12 + 1.6 * s * s; }
  if (k == 8) { s = .5 + .5 * sin(t * 2.3 - vRoom.y * 17. + own); return .5 + .85 * s * s; }
  if (k == 9) return .70 + .16 * sin(t * 2.9 + own * 9. + vRoom.x * 20.) + .12 * sin(t * 7.3 + own * 31. + vRoom.y * 40.);
  if (k == 10) { s = fract(u * 3. - t * .12); return .28 + 1.15 * s * s * s; }
  if (k == 11) return .80 + .24 * sin(t * (.5 + own * .7) + own * 44.) * sin(t * (.23 + own * .3) + own * 13.);
  if (k == 12) return .72 + .30 * sin(vRoom.y * 34. - t * 1.7 + own * 9.) * sin(vRoom.x * 26. + t * .9);
  if (k == 13) { s = fract(t / 9.); return mix(.10, 1.2, step(v, clamp(s * 5. - own * 4., 0., 1.))); }
  if (k == 14) { s = fract(t / 9.); return .22 + s * s * s * .9 + 2.4 * smoothstep(.05, 0., s); }
  if (k == 15) {
    vec3 f = cross(dFdx(vRoom), dFdy(vRoom));
    s = dot(f / max(length(f), 1e-12), vec3(.42, .78, .46));
    return .22 + 1.15 * s * s + .18 * sin(t * .9 + own * 9.);
  }
  return .1;
}
void main() {`,
      )
      .replace(
        '#include <lights_physical_fragment>',
        /* glsl */ `float now = alive(); totalEmissiveRadiance *= now; diffuseColor.rgb *= mix(.3, 1., min(now, 1.));
#include <lights_physical_fragment>`,
      )
      .replace(
        'vec3 totalDiffuse =',
        /* glsl */ `
  vec3 toPool = uPool.xyz - vRoom; float away = length(toPool);
  if (away < 1.05) {
    float dim = 1. - away / 1.05, before = min(1., abs(toPool.z) / max(away, .02) * 1.6);
    float faces = max(dot(normal, normalize((viewMatrix * vec4(toPool, 0.)).xyz)), 0.);
    float lit = dim * dim * uPool.w * (.25 + .75 * faces) * (.4 + .6 * before);
    reflectedLight.directDiffuse += diffuseColor.rgb * vec3(.30, 1., .86) * lit * (.25 + 2.1 * ripples(vRoom.xz * 8.5 + vRoom.y * 5.));
  }
  vec3 totalDiffuse =`,
      );
  };
  m.customProgramCacheKey = () => `${key}-indoors`;
  return m;
}
