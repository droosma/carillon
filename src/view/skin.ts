// The rest of the planet: a piece of its round surface under and behind the hexagons, in the same materials as the tiles.
import * as THREE from 'three';
import { geometry } from './models.ts';

/** Radius of the little planet, and how deep the middle hexagon sits in it. */
export const ROUND = 12.5, SUNK = 0.34;
const h3 = (x: number, y: number, z: number): number => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function n3(x: number, y: number, z: number): number { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t: number) => t * t * (3 - 2 * t), a = f(x - i), b = f(y - j), c = f(z - k), m = (p: number, q: number, t: number) => p + (q - p) * t, h = (p: number, q: number, r: number) => h3(i + p, j + q, k + r); return m(m(m(h(0, 0, 0), h(1, 0, 0), a), m(h(0, 1, 0), h(1, 1, 0), a), b), m(m(h(0, 0, 1), h(1, 0, 1), a), m(h(0, 1, 1), h(1, 1, 1), a), b), c); }
const fbm = (x: number, y: number, z: number): number => n3(x, y, z) * 0.55 + n3(x * 2.1 + 5, y * 2.1, z * 2.1) * 0.28 + n3(x * 4.3, y * 4.3 + 9, z * 4.3) * 0.17;
/** The slope at a point of the plane, wrapped round the planet: where it goes, and how it is turned. */
export function wrap(x: number, z: number): THREE.Matrix4 { const d = Math.hypot(x, z), a = d / ROUND, m = new THREE.Matrix4(); if (d < 1e-5) return m; const axis = new THREE.Vector3(z / d, 0, -x / d); return m.makeTranslation((x / d) * Math.sin(a) * ROUND, (Math.cos(a) - 1) * ROUND, (z / d) * Math.sin(a) * ROUND).multiply(new THREE.Matrix4().makeRotationAxis(axis, a)); }

const kept = new Map<string, THREE.BufferGeometry>();
/** Hills and hollows of the land beyond the hexagons, above or below the round shape. Flat, and out of sight, underneath them. */
export function relief(x: number, z: number, seed: number): number { const d = Math.hypot(x, z), out = Math.min(1, Math.max(0, (d - 3.1) / 1.6)), s = seed % 97; return (fbm(x * 0.42 + s, s * 0.7, z * 0.42) - 0.5) * 1.15 * out + (fbm(x * 1.6 + s, 3, z * 1.6) - 0.5) * 0.24 * (0.3 + out * 0.7); }
export function skin(tile: string, seed: number): THREE.BufferGeometry {
  const key = `${tile}|${seed % 7}`, had = kept.get(key); if (had) return had; const src = geometry(tile), at = (n: string) => src.getAttribute(n) as THREE.BufferAttribute, P = at('position'), N = at('normal'), T = at('aTint'), W = at('aWeights'), L = at('aPal'), M = at('aMore');
  // the ground of the tile as it is seen from above, from its darkest to its lightest piece
  const top: number[] = []; for (let i = 0; i < P.count; i++) if (N.getY(i) > 0.72 && P.getY(i) > -0.16 && P.getY(i) < 0.24 && T.getW(i) < 0.05 && M.getX(i) < 0.05) top.push(i); if (!top.length) top.push(0); const light = (i: number) => T.getX(i) * 0.3 + T.getY(i) * 0.6 + T.getZ(i) * 0.1; top.sort((a, b) => light(a) - light(b));
  const rings = 58, spokes = 132, far = 1.72, n = 1 + rings * spokes, pos = new Float32Array(n * 3), tint = new Uint8Array(n * 4), wei = new Uint8Array(n * 4), pal = new Uint8Array(n * 4), more = new Uint8Array(n * 4), ao = new Uint8Array(n).fill(235), index: number[] = [], v = new THREE.Vector3(), up = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const ring = i ? Math.floor((i - 1) / spokes) + 1 : 0, k = i ? (i - 1) % spokes : 0, a = ((k + (ring % 2) * 0.5) / spokes) * Math.PI * 2, d = far * ROUND * (ring / rings) ** 1.55, x = Math.cos(a) * d, z = Math.sin(a) * d, lift = relief(x, z, seed), w = wrap(x, z); v.setFromMatrixPosition(w); up.setFromMatrixColumn(w, 1); v.addScaledVector(up, lift - SUNK); pos.set([v.x, v.y, v.z], i * 3);
    const q = fbm(x * 0.8 + 40, seed % 31, z * 0.8) * 0.7 + (lift + 0.5) * 0.35, o = top[Math.max(0, Math.min(top.length - 1, Math.floor((q * 1.3 - 0.15) * top.length)))], o2 = top[Math.floor(h3(i, 1, 2) * top.length)];
    for (let c = 0; c < 4; c++) { tint[i * 4 + c] = c < 3 ? Math.round((T.getComponent(o, c) * 0.8 + T.getComponent(o2, c) * 0.2) * 255) : 0; wei[i * 4 + c] = Math.round(W.getComponent(o, c) * 255); pal[i * 4 + c] = Math.round(L.getComponent(o, c) * 255); } if (lift < -0.1) ao[i] = 200;
  }
  for (let k = 0; k < spokes; k++) index.push(0, 1 + ((k + 1) % spokes), 1 + k);
  for (let r = 1; r < rings; r++) for (let k = 0; k < spokes; k++) { const a = 1 + (r - 1) * spokes + k, b = 1 + (r - 1) * spokes + ((k + 1) % spokes), c = 1 + r * spokes + k, d = 1 + r * spokes + ((k + 1) % spokes); if (r % 2) index.push(a, b, c, b, d, c); else index.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals(); const f = g.getAttribute('normal') as THREE.BufferAttribute, nor = new Int8Array(n * 4); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) nor[i * 4 + c] = Math.round(f.getComponent(i, c) * 127);
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); for (const [name, a] of [['aTint', tint], ['aWeights', wei], ['aPal', pal], ['aMore', more]] as [string, Uint8Array<ArrayBuffer>][]) g.setAttribute(name, new THREE.BufferAttribute(a, 4, true)); g.setAttribute('aAo', new THREE.BufferAttribute(ao, 1, true)); kept.set(key, g); return g;
}
/** Air: a thin bright edge where the planet ends and the sky begins. */
export function makeAir(shared: { uSun: { value: THREE.Vector3 }; uSunColor: { value: THREE.Color }; uNight: { value: number } }): THREE.Mesh {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...shared, uAir: { value: new THREE.Color('#7fb7c4') } }, vertexShader: 'varying vec3 vN, vP; void main() { vN = normalize(normal); vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }', fragmentShader: 'varying vec3 vN, vP; uniform vec3 uSun, uSunColor, uAir; uniform float uNight; void main() { vec3 v = normalize(cameraPosition - vP); float k = clamp(-dot(vN, v), 0., 1.), edge = pow(smoothstep(0., .42, k), 1.6) * .8; float day = .25 + .75 * clamp(dot(vN, uSun) * .8 + .5, 0., 1.); gl_FragColor = vec4(mix(uAir, uSunColor * .6, .35) * edge * day * (1. - uNight * .75), 1.); }' });
  const air = new THREE.Mesh(new THREE.SphereGeometry(ROUND + 0.75, 96, 48), m); air.position.y = -ROUND - SUNK; air.renderOrder = -1; return air;
}
