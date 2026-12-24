// What moves by itself, out in the open and down in the base: weather, the shade of clouds, wind in what grows, flocks, steam and
// sparks. Nearly all of it is worked out by the graphics card from one clock, shared.uTime: a handful of draw calls, and no work in
// between. What the machines and the people do is in life-works.ts and life-base.ts.
import * as THREE from 'three';
import type { BiomeId } from '../core/ids.ts';
import { skyTile } from './cosmos.ts';
import { ROUND } from './skin.ts';
import { shared } from './surface.ts';

export const TAU = Math.PI * 2;
/** Numbers from 0 to 1 that look like chance and are the same every time. */
export const dice = (seed: number): (() => number) => {
  let s = (Math.floor(seed) * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
};
/** One number for a whole number and a seed. The shaders have the same one, so both know what the other does. */
export const rough = (n: number, seed = 0): number => {
  const v = n * 0.7548777 + seed * 0.5698403;
  return v - Math.floor(v);
};
export const smooth = (a: number, b: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** There and back again, 0 to 1 to 0, with a rest at both ends. */
export const shuttle = (t: number, seconds: number, rest = 0.12): number => {
  const k = (((t / seconds) % 1) + 1) % 1;
  return smooth(rest, 1 - rest, k < 0.5 ? k * 2 : 2 - k * 2);
};
/** A slow machine gets half of everything. The landscape sets this, and the base looks at it too. */
export const ease = { lean: false };

/** Give back what a shape has on the graphics card, except for what it shares with others. */
export function shed(g: THREE.BufferGeometry, shared: (name: string) => boolean): void {
  for (const k of Object.keys(g.attributes)) if (shared(k)) g.deleteAttribute(k);
  if (shared('index')) g.setIndex(null);
  g.dispose();
}
/** Share out the triangles of a model among those who ask for them. What nobody wants comes first, and keeps the name. */
export function share(g: THREE.BufferGeometry, wanted: ((x: number, y: number, z: number) => boolean)[]): THREE.BufferGeometry[] {
  const p = g.getAttribute('position'),
    idx = g.index!,
    whose = new Int8Array(p.count),
    lists: number[][] = [[], ...wanted.map(() => [])];
  for (let i = 0; i < p.count; i++) whose[i] = wanted.findIndex(f => f(p.getX(i), p.getY(i), p.getZ(i))) + 1;
  for (let t = 0; t < idx.count; t += 3) {
    const a = idx.getX(t),
      b = idx.getX(t + 1),
      c = idx.getX(t + 2);
    lists[whose[a] === whose[b] && whose[b] === whose[c] ? whose[a] : 0].push(a, b, c);
  }
  return lists.map((list, n) => {
    const o = new THREE.BufferGeometry();
    for (const k of Object.keys(g.attributes)) o.setAttribute(k, g.attributes[k]);
    o.setIndex(p.count < 65536 ? new THREE.Uint16BufferAttribute(list, 1) : new THREE.Uint32BufferAttribute(list, 1));
    o.boundingSphere = g.boundingSphere;
    o.name = n ? '' : g.name;
    return o;
  });
}

// ---- where the picture is taken from -----------------------------------------------------------------------------------------------
/** What the camera looks at, how far away that is, and how many pixels one unit measures at a distance of one. */
export const eye = { uFocus: { value: new THREE.Vector3() }, uReach: { value: 4 }, uPixel: { value: 600 } };
const ahead = new THREE.Vector3(),
  from = new THREE.Vector3();
/** For `onBeforeRender`: small things are measured in pixels, and stay close to what is being looked at. */
export function look(r: THREE.WebGLRenderer, _scene: THREE.Scene, cam: THREE.Camera): void {
  from.setFromMatrixPosition(cam.matrixWorld);
  cam.getWorldDirection(ahead);
  const far = ahead.y < -0.04 ? Math.min(20, from.y / -ahead.y) : 3,
    plate = r.getRenderTarget();
  eye.uFocus.value.copy(from).addScaledVector(ahead, far);
  eye.uReach.value = far;
  eye.uPixel.value = (cam.projectionMatrix.elements[5] * (plate ? plate.height : r.domElement.height)) / 2;
}

const R = ROUND.toFixed(2);
/** `over`: a point above the round land. `daylight`: how much light falls on something small, unless it shines by itself. */
const COMMON = /* glsl */ `
const float TAU = 6.2831853;
float rough(float n, float s) { return fract(n * .7548777 + s * .5698403); }
vec3 over(vec2 p, float h) {
  float d = max(length(p), 1e-4), a = d / ${R}, r = ${R} + h;
  return vec3(p.x / d * sin(a) * r, cos(a) * r - ${R}, p.y / d * sin(a) * r);
}
vec3 daylight(float own) { return mix(uSunColor * .46 + vec3(.11, .14, .17) * (1. - uNight * .72), vec3(1.), own); }`;
const lights = { uTime: shared.uTime, uNight: shared.uNight, uSun: shared.uSun, uSunColor: shared.uSunColor };
const LIGHTS = 'uniform float uTime, uNight; uniform vec3 uSun, uSunColor;';
/** Colour that covers and light that adds, in one go: alpha says how much of it covers. */
const mixing = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
} as const;
const SQUARE = new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3);
/** A square, drawn many times over, with numbers of its own for every copy. */
function squares(count: number, own: Record<string, [Float32Array, number]>): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', SQUARE);
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.instanceCount = count;
  for (const [k, [data, wide]] of Object.entries(own)) g.setAttribute(k, new THREE.InstancedBufferAttribute(data, wide));
  return g;
}
/** A mesh that never gets culled, in the right order: mist first, then sparks and whatever hangs in the air. */
function airy(g: THREE.BufferGeometry, m: THREE.Material, order: number): THREE.Mesh {
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  mesh.onBeforeRender = look;
  return mesh;
}
const v2 = (a: [number, number]) => ({ value: new THREE.Vector2(...a) }),
  v4 = (...a: number[]) => ({ value: new THREE.Vector4(a[0], a[1], a[2], a[3]) }),
  tone = (c: string) => ({ value: new THREE.Color(c) });

// ---- small things that drift through the air ---------------------------------------------------------------------------------------
/** One kind of small thing in the air. Distances are in hexagon sizes: a person is 0.12 tall, and 0.07 a second is a light breeze. */
export interface Drift {
  many: number;
  colors: [string, string];
  /** 0: lit by the sun. 1: shines by itself. */ shine: number;
  /** Radius, from and to. */ size: [number, number];
  /** The smallest and largest it may be on the screen, in pixels. */ pixels: [number, number];
  /** Height above the land, from and to. */ band: [number, number];
  /** Downwards, a second. Less than nothing rises. */ fall: number;
  wind: [number, number];
  /** How far it wanders, and how quickly. */ roam: [number, number];
  /** Drawn out along its way, in seconds. */ streak?: number;
  /** 0: steady. 1: goes out and comes back. */ wink?: number;
  /** How solid it is. */ dense?: number;
  /** 1: only after dark. */ dusk?: number;
  /** It is made of what lies on the ground there. */ dust?: boolean;
}
/** The air is a block that repeats itself, in three sizes: a small one for close by, a large one for the view from above. */
function drifting(d: Drift, seed: number, soil: string): THREE.Mesh {
  const r = dice(seed + 11),
    many = ease.lean ? Math.ceil(d.many / 2) : d.many,
    m = new THREE.ShaderMaterial({
      ...mixing,
      uniforms: {
        ...lights,
        ...eye,
        uWind: v2(d.wind),
        uBand: v2(d.band),
        uSize: v4(...d.size, ...d.pixels),
        uMove: v4(d.fall, ...d.roam, d.streak ?? 0),
        uFrom: tone(d.dust ? dusty(d.colors[0], soil) : d.colors[0]),
        uTo: tone(d.dust ? dusty(d.colors[1], soil) : d.colors[1]),
        uLook: v4(d.shine, d.wink ?? 0, d.dense ?? 1, d.dusk ?? 0),
      },
      vertexShader: /* glsl */ `attribute vec4 aSeed; varying vec2 vAt; varying vec4 vTone; ${LIGHTS}
uniform vec3 uFocus, uFrom, uTo; uniform float uReach, uPixel; uniform vec2 uWind, uBand; uniform vec4 uSize, uMove, uLook; ${COMMON}
void main() {
  vAt = position.xy; vTone = vec4(0.);
  float own = fract(aSeed.w * 3.), k = .7 + .6 * own, block = 1.7 * pow(2.45, floor(aSeed.w * 3.)), part = block / uReach;
  float show = smoothstep(.5, .95, part) * (1. - smoothstep(6., 9., part)) * mix(1., uNight, uLook.w);
  if (show < .01) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 p = mod(aSeed.xz * block + uWind * uTime * k - uFocus.xz + block * .5, block) - block * .5;
  float rim = 1. - smoothstep(.36, .5, max(abs(p.x), abs(p.y)) / block);
  float tall = uBand.y - uBand.x, up = fract(aSeed.y - uMove.x * uTime * k / tall), w = uTime * uMove.z * k + own * 40.;
  vec3 roam = vec3(sin(w) + sin(w * 1.7 + 2.), .6 * sin(w * 1.3 + own * 9.), cos(w * .9 + 1.) + sin(w * 2.1)) * uMove.y;
  vec4 v = viewMatrix * vec4(over(p + uFocus.xz + roam.xz, uBand.x + up * tall + roam.y), 1.);
  float r = mix(uSize.x, uSize.y, fract(own * 7.3)), px = uPixel * r / max(-v.z, .05), real = clamp(px, uSize.z, uSize.w);
  r *= real / px; show *= clamp(px / uSize.z, .4, 1.);
  vec2 go = (viewMatrix * vec4(vec3(uWind.x, -uMove.x, uWind.y) * k * uMove.w, 0.)).xy; float far = length(go);
  vec2 along = far > 1e-5 ? go / far : vec2(0., 1.); v.xy += vec2(along.y, -along.x) * position.x * r + along * position.y * (r + far * .5);
  float wink = .5 + .5 * sin(uTime * (1.2 + own * 2.6) + own * 90.), beat = mix(1., 1.7 * wink * wink * wink, uLook.y);
  vTone.rgb = mix(uFrom, uTo, fract(own * 3.7)) * daylight(uLook.x) * (1. + uLook.x * .9);
  vTone.a = show * rim * beat * uLook.z * smoothstep(0., .1, up) * smoothstep(1., .88, up);
  gl_Position = projectionMatrix * v;
}`,
      fragmentShader: /* glsl */ `varying vec2 vAt; varying vec4 vTone; uniform vec4 uLook;
void main() {
  float d = dot(vAt, vAt); if (d > 1.) discard;
  float a = vTone.a * (1. - d) * (1. - d * .5); gl_FragColor = vec4(vTone.rgb * a, a * (1. - uLook.x));
}`,
    });
  return airy(squares(many, { aSeed: [new Float32Array(many * 4).map(() => r()), 4] }), m, 9);
}

// ---- mist, and sand that creeps over the ground --------------------------------------------------------------------------------------
/** The colour of dust: a pale version of the ground it comes from. */
export const dusty = (color: string, soil: string): string =>
  `#${new THREE.Color(soil).lerp(new THREE.Color(color), 0.45).multiplyScalar(1.25).getHexString()}`;
/** How high the ground is, as a picture of the whole landscape, so that mist can lie in the hollows. */
export const relief = { uLand: { value: null as THREE.DataTexture | null } };
/** Half the width of that picture. */
export const SPAN = 4.6;
export interface Veil {
  color: string;
  dense: number;
  /** Heights of its sheets above the land. */ at: number[];
  wind: [number, number];
  /** Smaller numbers make larger patches. */ grain: number;
  /** How much longer than wide its patches are, along the wind. */ long: number;
  /** 0: lit by the sun. 1: shines by itself. */ shine?: number;
  /** It is made of what lies on the ground there, and has its colour. */ dust?: boolean;
}
/**
 * Sheets of it, one above the other. Seen from the side they fade, or one would see where each of them ends; and they fade towards the
 * water in the gate and the people in front of it, or they would cut a straight line across them.
 */
function veil(v: Veil, soil: string): THREE.Mesh {
  const rings = 22,
    spokes = 56,
    pos: number[] = [0, 0, 0],
    index: number[] = [],
    levels = ease.lean ? v.at.slice(0, 1) : v.at;
  for (let i = 1; i <= rings; i++)
    for (let k = 0; k < spokes; k++) {
      const a = (k / spokes) * TAU,
        d = (i / rings) * 5.4,
        me = 1 + (i - 1) * spokes + k,
        next = 1 + (i - 1) * spokes + ((k + 1) % spokes);
      pos.push(Math.cos(a) * d, 0, Math.sin(a) * d);
      if (i === 1) index.push(0, next, me);
      else index.push(me - spokes, next - spokes, me, next - spokes, next, me);
    }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.setAttribute('aLevel', new THREE.InstancedBufferAttribute(new Float32Array(levels), 1));
  g.instanceCount = levels.length;
  const len = Math.hypot(...v.wind) || 1,
    m = new THREE.ShaderMaterial({
      ...mixing,
      side: THREE.DoubleSide,
      uniforms: {
        ...lights,
        ...relief,
        uTile: skyTile,
        uColor: tone(v.dust ? dusty(v.color, soil) : v.color),
        uDense: { value: v.dense / Math.sqrt(levels.length / v.at.length) },
        uWay: v4(v.wind[0] / len, v.wind[1] / len, len, v.shine ?? 0),
        uGrain: v2([v.grain / v.long, v.grain]),
        uGate: sky.uGate,
        uGateWay: sky.uGateWay,
      },
      vertexShader: /* glsl */ `attribute float aLevel; varying vec2 vP; varying vec3 vW; varying float vH, vN; ${LIGHTS} ${COMMON}
void main() {
  vP = position.xz; vN = aLevel * 37.; vH = aLevel + .008 * sin(uTime * .3 + vP.x * 2. + vP.y * 1.4 + vN);
  vW = over(vP, vH); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}`,
      fragmentShader: /* glsl */ `varying vec2 vP; varying vec3 vW; varying float vH, vN; ${LIGHTS}
uniform sampler2D uLand, uTile; uniform vec3 uColor, uGateWay; uniform float uDense; uniform vec4 uWay, uGate; uniform vec2 uGrain; ${COMMON}
void main() {
  float above = vH - texture2D(uLand, vW.xz / ${(SPAN * 2).toFixed(2)} + .5).r;
  float soft = smoothstep(0., .07, above) * (1. - .85 * smoothstep(.1, .3, above)) * smoothstep(5.3, 3.9, length(vP)); if (soft < .01) discard;
  vec2 q = vec2(dot(vP, uWay.xy), dot(vP, vec2(-uWay.y, uWay.x))) * uGrain, run = vec2(uTime * uWay.z * uGrain.x, 0.);
  float n = texture2D(uTile, q - run + vN).g * .58 + texture2D(uTile, q * 2.17 - run * 1.6 + vN * .7 + .37).g * .42;
  // people stand in front of the gate, and a sheet of mist would cut them off at the knees: it leaves a clearing there
  soft *= smoothstep(.2, .62, distance(vW.xz, uGate.xz + uGateWay.xz * .25)) * .96 + .04;
  vec3 gate = vW - uGate.xyz; float beside = dot(gate, uGateWay);
  soft *= max(smoothstep(0., .10, abs(beside)), smoothstep(.17, .27, length(gate - uGateWay * beside)));
  float slant = abs(cameraPosition.y - vW.y) / length(cameraPosition - vW);
  float a = smoothstep(.45, .70, n); a = a * a * (1.6 - .6 * a) * uDense * soft * smoothstep(.02, .26, slant);
  gl_FragColor = vec4(uColor * daylight(uWay.w) * a, a * (1. - uWay.w));
}`,
    });
  return airy(g, m, 7);
}

// ---- under an open sky ---------------------------------------------------------------------------------------------------------------
/** What the weather does to everything that stands on the land. Shared by all materials of the landscape. */
export const sky = {
  /** How far the clouds have come: sideways and forwards. Then their grain, and how dark their shade is. */ uCloud: v4(0, 0, 0.1, 0.5),
  /** Which way the wind blows, how hard, and how much the lights in what grows here answer each other. */ uWind: v4(1, 0, 0.5, 0),
  /** The water in the gate, where it hangs and how bright it is; and which way it looks. */ uGate: v4(0, 0, 0, 0),
  uGateWay: { value: new THREE.Vector3(0, 0, 1) },
};
/** Light that has gone through moving water: bright threads that never lie still. `p` in lengths of about one thread. */
export const RIPPLES = /* glsl */ `
float ripples(vec2 p) {
  float a = texture2D(uTile, p * .16 + vec2(uTime * .011, uTime * .007)).r, b = texture2D(uTile, p * .21 - vec2(uTime * .009, -uTime * .012) + .3).r;
  return min(a, b) * 2.4;
}`;
/** Put a material out in the open: clouds pass over it, gusts go through its leaves, and the gate throws its light on it. */
export function outdoors(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const own = m.onBeforeCompile,
    key = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => {
    own.call(m, sh, r);
    Object.assign(sh.uniforms, sky, { uTile: skyTile });
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec4 vOver; uniform vec4 uCloud, uWind; uniform sampler2D uTile;`,
      )
      .replace(
        '#include <morphtarget_vertex>',
        /* glsl */ `
#ifdef USE_INSTANCING
  mat4 stands = modelMatrix * instanceMatrix;
#else
  mat4 stands = modelMatrix;
#endif
  vec2 here = stands[3].xz; float wave = sin(dot(here, uWind.xy) * 2.1 - uTime * 1.7 + sin(dot(here, vec2(-uWind.y, uWind.x)) * 1.6) * .9);
  wave = .5 + .5 * wave; float gust = uWind.z * (.25 + wave * wave) * (1. + .22 * sin(uTime * 5.3 + here.x * 9. + position.y * 6.));
  transformed += normalize(vec3(uWind.x, 0., uWind.y) * mat3(stands)) * aMore.y * gust * .034;
  float pulse = .5 + .5 * max(sin(length(here - vec2(1.4, -.8)) * 2.7 - uTime * 1.15), sin(length(here + vec2(2.1, -1.3)) * 3.3 - uTime * .83 + 2.));
  vGlow *= mix(1., .45 + .95 * pulse * pulse * pulse, uWind.w);`,
      )
      .replace(
        '#include <fog_vertex>',
        /* glsl */ `#include <fog_vertex>
  vOver = stands * vec4(transformed, 1.); vec2 shade = (vOver.xz - uSun.xz * vOver.y / max(uSun.y, .3)) * uCloud.z - uCloud.xy;
  vOver.w = 1. - uCloud.w * smoothstep(.49, .575, textureLod(uTile, shade, 3.).g * .7 + textureLod(uTile, shade * 2.3 + .4, 3.).g * .3);`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        'void main() {',
        `varying vec4 vOver; uniform vec4 uGate; uniform vec3 uGateWay; uniform sampler2D uTile; ${RIPPLES}
void main() {`,
      )
      .replace(
        'vec3 totalDiffuse =',
        /* glsl */ `
  reflectedLight.directDiffuse *= vOver.w; reflectedLight.directSpecular *= vOver.w;
  vec3 toGate = vOver.xyz - uGate.xyz; float off = length(toGate);
  if (uGate.w > .01 && off < .85) {
    float near1 = 1. - off / .85, lit = near1 * near1 * uGate.w * (.10 + .90 * uNight) * (.45 + .55 * abs(dot(toGate, uGateWay)) / max(off, .02));
    reflectedLight.directDiffuse += gAlbedo * vec3(.36, 1., .88) * lit * (.35 + 1.9 * ripples(vOver.xz * 12. + vOver.y * 7.));
  }
  vec3 totalDiffuse =`,
      );
  };
  m.customProgramCacheKey = () => `${key}-outdoors`;
  return m;
}

// ---- animals in the distance ---------------------------------------------------------------------------------------------------------
/** A flock. Everybody flies the same way a moment after the one in front, so a turn runs through all of them like a wave. */
export interface Flock {
  many: number;
  /** Width of its wings. */ size: number;
  /** Colour of the body, and of the tips. */ colors: [string, string];
  /** Its own light after dark. */ shine?: number;
  /** How far out it flies, how high, and how fast it goes round. */ path: [number, number, number];
  /** How wide the group is, sideways and up; and how many seconds the last is behind the first. */ spread: [number, number, number];
  /** Wing beats a second, how far the wings go, and how much of the time it glides. */ beat: [number, number, number];
  /** What it is shaped like: length of the wings, their depth, how far they sweep back, tail, and body. */ shape: {
    span: number;
    deep: number;
    sweep: number;
    tail: number;
    body: number;
    /** A second pair of wings. */ twin?: boolean;
    /** Swims with its tail instead. */ swim?: boolean;
  };
}
type Corner = [x: number, y: number, z: number, /** How far out on a wing. */ out: number, /** 0 body, 1 tips. */ color: number];
/** Triangles for one of them, nose to +z: a body, wings in four pieces each so that they bend, and a tail in two points. */
function hull(s: Flock['shape']): THREE.InstancedBufferGeometry {
  const pos: number[] = [],
    how: number[] = [],
    tri = (...p: Corner[]) => {
      for (const [x, y, z, w, c] of p) {
        pos.push(x, y, z);
        how.push(w, c);
      }
    };
  const b = s.body,
    w = b * 0.2,
    nose: Corner = [0, 0, b * 0.5, 0, 0],
    top: Corner = [0, w * 0.8, b * 0.08, 0, 0],
    low: Corner = [0, -w * 0.5, 0, 0, 0.25],
    rear: Corner = [0, 0, -b * 0.5, 0, 0.4];
  for (const k of [1, -1]) {
    const flank: Corner = [w * k, 0, b * 0.05, 0, 0];
    tri(nose, flank, top);
    tri(top, flank, rear);
    tri(nose, low, flank);
    tri(flank, low, rear);
    for (const [z0, len, deep] of s.twin
      ? [
          [b * 0.16, 1, 1],
          [-b * 0.2, 0.72, 0.8],
        ]
      : [[b * 0.1, 1, 1]]) {
      const half = (s.span / 2) * len,
        chord = s.deep * deep,
        at = (out: number, back: number): Corner => {
          const full = Math.sqrt(Math.max(0, 1 - out ** 2.4)),
            z = z0 - s.sweep * out * out + (back ? -chord * 0.52 * full : chord * 0.48 * full);
          return [(w * 0.6 + half * out) * k, 0.012 * (1 - out), z, out * k, out * 0.85 + back * 0.15];
        };
      const cut = [0, 0.3, 0.6, 0.84, 1];
      for (let i = 0; i < 4; i++) {
        const a0 = at(cut[i], 0),
          a1 = at(cut[i], 1),
          b0 = at(cut[i + 1], 0),
          b1 = at(cut[i + 1], 1);
        tri(a0, b0, a1);
        if (i < 3) tri(b0, b1, a1);
      }
    }
    if (s.tail) tri(rear, [w * 0.5 * k, 0, -b * 0.42, 0, 0.5], [w * 1.6 * k, 0.01, -b * 0.5 - s.tail, 0, 1]);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aHow', new THREE.Float32BufferAttribute(how, 2));
  return g;
}
const FLYING = /* glsl */ `attribute vec2 aHow; attribute vec4 aPlace; uniform vec4 uPath, uBeat, uForm; varying vec3 vW; varying float vTip;
vec3 way(float t) {
  float a = t * uPath.z + uPath.w; vec2 p = vec2(sin(a) + .42 * sin(a * 2.3 + 1.), cos(a * .83 + uPath.w) + .38 * sin(a * 1.7 + 4.));
  return over(p * uPath.x, uPath.y * (1. + .2 * sin(a * 1.9)));
}
vec3 flying() {
  float own = aPlace.w, t = uTime - aPlace.z; vec3 c = way(t), f = normalize(way(t + .15) - c), next = normalize(way(t + .75) - way(t + .6));
  vec3 up = normalize(c + vec3(0., ${R}, 0.)), right = normalize(cross(f, up)); up = cross(right, f);
  float bank = clamp(dot(cross(f, next), up) * -5., -1.1, 1.1), cb = cos(bank), sb = sin(bank);
  vec3 side = right * cb + up * sb; vec3 top = up * cb - right * sb;
  c += right * (aPlace.x + .03 * sin(t * .7 + own * 20.)) + up * (aPlace.y + .025 * sin(t * .9 + own * 31.));
  float rest = smoothstep(-.2, .3, sin(t * .8 + own * 5.) + 1. - uBeat.z * 2.), b = t * uBeat.x * (.92 + .16 * own) * TAU + own * TAU;
  vec3 p = position; float out1 = abs(aHow.x), flap = mix(.12, sin(b - out1 * .9) * uBeat.y, rest);
  if (uForm.y > .5) p.x += sin(b + p.z / uForm.x * 5.) * uForm.x * .09 * smoothstep(.3, -.5, p.z / uForm.x);
  p.y += abs(p.x) * sin(flap) * (.6 + .5 * out1) * step(.001, out1); p.x *= mix(1., cos(flap), step(.001, out1)); p *= uForm.x * (.85 + .3 * own);
  vTip = aHow.y; return c + side * p.x + top * p.y + f * p.z;
}`;
function flock(f: Flock, seed: number): THREE.Mesh {
  const r = dice(seed + 5),
    many = ease.lean ? Math.ceil(f.many / 2) : f.many,
    g = hull(f.shape),
    own = new Float32Array(many * 4);
  for (let i = 0; i < many; i++) {
    const a = r() * TAU,
      d = Math.sqrt(r());
    own.set([Math.cos(a) * d * f.spread[0], Math.sin(a) * d * f.spread[1], r() * f.spread[2], r()], i * 4);
  }
  g.setAttribute('aPlace', new THREE.InstancedBufferAttribute(own, 4));
  g.instanceCount = many;
  const uniforms = {
    ...lights,
    uPath: v4(...f.path, r() * 40),
    uBeat: v4(...f.beat, 0),
    uForm: v4(f.size, f.shape.swim ? 1 : 0, f.shine ?? 0, 0),
    uBody: tone(f.colors[0]),
    uTip: tone(f.colors[1]),
  };
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms,
    vertexShader: `${LIGHTS} ${COMMON} ${FLYING}\nvoid main() { vW = flying(); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
    fragmentShader: /* glsl */ `varying vec3 vW; varying float vTip; ${LIGHTS} uniform vec3 uBody, uTip; uniform vec4 uForm;
void main() {
  vec3 n = cross(dFdx(vW), dFdy(vW)), v = normalize(cameraPosition - vW); float l = length(n);
  n = l > 1e-12 ? n / l : vec3(0., 1., 0.); if (dot(n, v) < 0.) n = -n;
  float sun = dot(n, uSun); vec3 c = mix(uBody, uTip, smoothstep(.35, .8, vTip));
  vec3 lit = uSunColor * (max(sun, 0.) * 1.15 + .35 * max(-sun, 0.)) + mix(vec3(.16, .15, .14), vec3(.26, .33, .38), n.y * .5 + .5) * (1. - uNight * .7);
  gl_FragColor = vec4(c * lit + c * uForm.z * (.25 + 1.5 * uNight) * (.6 + .4 * sin(uTime * 2.1 + vTip * 2.)), 1.);
}`,
  });
  const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  depth.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${LIGHTS} ${COMMON} ${FLYING}`)
      .replace('#include <begin_vertex>', 'vec3 transformed = flying();');
  };
  depth.customProgramCacheKey = () => 'flock';
  const mesh = airy(g, m, 0);
  mesh.customDepthMaterial = depth;
  mesh.castShadow = true;
  return mesh;
}

// ---- steam, smoke and dust -----------------------------------------------------------------------------------------------------------
/** A place where something comes out: steam from a pipe, smoke, dust where a drill goes in. */
export interface Vent {
  at: [number, number, number];
  /** Which way it goes, and how far in its life. */ way: [number, number, number];
  color: string;
  /** Seconds until it is gone. */ life: number;
  /** Width at the start and at the end. */ size: [number, number];
  dense: number;
  /** 0: all the time. More: it comes in bursts, and rests in between for so much of the time. */ rest?: number;
  /** 0: lit from outside. 1: shines. */ shine?: number;
  /** A bubble instead of a puff. */ bead?: boolean;
}
/** Every puff of every vent in one draw call. Give it a new list whenever that changes. */
export class Steam {
  readonly mesh: THREE.Mesh;
  private readonly each: number;
  constructor(each = 9) {
    this.each = each;
    const m = new THREE.ShaderMaterial({
      ...mixing,
      uniforms: { ...lights, uTile: skyTile },
      vertexShader: /* glsl */ `attribute vec3 aAt, aWay, aHabit; attribute vec4 aPuff, aTone; varying vec2 vAt; varying vec4 vTone, vMore; ${LIGHTS} ${COMMON}
void main() {
  float t = uTime / aPuff.y + aPuff.x, age = fract(t), n = floor(t), own = rough(n, aPuff.x * 97.), a = own * TAU, bead = aHabit.z;
  float born = (n - aPuff.x) * aPuff.y, open = step(aHabit.x, fract(born * .13 + aHabit.y * .1 + dot(aAt, vec3(1.7, .3, 2.9))));
  vec3 p = aAt + aWay * age * (1.25 - .25 * age) + vec3(cos(a), 0., sin(a)) * aPuff.w * .35 * mix(age, 1., bead);
  vec4 v = modelViewMatrix * vec4(p, 1.); float turn = a + uTime * (own - .5) * .7;
  v.xy += mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy * mix(aPuff.z, aPuff.w, sqrt(age));
  float fade = mix((1. - age) * (1. - age * .6), smoothstep(1., .85, age), bead);
  vAt = position.xy; vMore = vec4(own, age, aHabit.yz); vTone = vec4(aTone.rgb * daylight(aHabit.y), aTone.a * open * smoothstep(0., .14, age) * fade);
  gl_Position = vTone.a < .004 ? vec4(2., 2., 2., 1.) : projectionMatrix * v;
}`,
      fragmentShader: /* glsl */ `varying vec2 vAt; varying vec4 vTone, vMore; uniform sampler2D uTile;
void main() {
  float d = dot(vAt, vAt), a; if (d > 1.) discard;
  if (vMore.w > .5) { vec2 shine = vAt - vec2(-.3, .35); a = .18 + .8 * smoothstep(.35, .8, d) + smoothstep(.12, .02, dot(shine, shine)); }
  else {
    float n = texture2D(uTile, vAt * .1 + vMore.x * 7.).g * .62 + texture2D(uTile, vAt * .24 - vMore.x * 3. + vMore.y * .03).g * .38;
    a = (1. - d) * (1. - d * .4) * smoothstep(.43 + .10 * vMore.y, .72, n + .13 * (1. - d));
  }
  a *= vTone.a; gl_FragColor = vec4(vTone.rgb * a, a * (1. - vMore.z));
}`,
    });
    this.mesh = airy(squares(0, {}), m, 8);
    this.mesh.visible = false;
  }
  set(vents: Vent[]): void {
    const each = ease.lean ? Math.ceil(this.each / 2) : this.each,
      n = vents.length * each,
      at = new Float32Array(n * 3),
      way = new Float32Array(n * 3),
      puff = new Float32Array(n * 4),
      color = new Float32Array(n * 4),
      habit = new Float32Array(n * 3),
      c = new THREE.Color();
    vents.forEach((v, i) => {
      for (let k = 0; k < each; k++) {
        const j = i * each + k;
        at.set(v.at, j * 3);
        way.set(v.way, j * 3);
        puff.set([(k + rough(i, 3) * 0.7) / each, v.life, ...v.size], j * 4);
        c.set(v.color);
        color.set([c.r, c.g, c.b, v.dense], j * 4);
        habit.set([v.rest ?? 0, v.shine ?? 0, v.bead ? 1 : 0], j * 3);
      }
    });
    shed(this.mesh.geometry, k => k === 'position');
    this.mesh.geometry = squares(n, { aAt: [at, 3], aWay: [way, 3], aPuff: [puff, 4], aTone: [color, 4], aHabit: [habit, 3] });
    this.mesh.visible = n > 0;
  }
}

// ---- sparks ---------------------------------------------------------------------------------------------------------------------------
/** Somebody is welding: the place, which way the sparks fly, how far, and how low the floor is below it. */
export interface Weld {
  at: [number, number, number];
  way: [number, number, number];
  reach: number;
  floor: number;
  color?: string;
  /** The share of the time that it is on. */ busy?: number;
  /** Seconds from one start to the next. */ every?: number;
}
/** Is the torch on now, and how bright is it? The shader works out the same. */
export function arc(time: number, seed: number, every = 3.4, busy = 0.6): number {
  const t = time / every + seed * 0.37,
    n = Math.floor(t),
    on = t - n < busy * (0.7 + 0.6 * rough(n, seed)) ? 1 : 0;
  return on * (0.45 + 0.55 * rough(Math.floor(time * 21), seed + 1));
}
export class Sparks {
  readonly mesh: THREE.Mesh;
  list: Weld[] = [];
  private readonly each: number;
  constructor(each = 46) {
    this.each = each;
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { ...lights, ...eye },
      vertexShader: /* glsl */ `attribute vec4 aAt, aWay, aSpark; attribute vec3 aHue; varying vec2 vAt; varying vec3 vC;
${LIGHTS} uniform float uPixel; ${COMMON}
void main() {
  vAt = position.xy; vC = vec3(0.); float life = .28 + .5 * aSpark.y, t = uTime / life + aSpark.x, n = floor(t), age = fract(t) * life, old = age / life;
  float cycle = (n - aSpark.x) * life / aSpark.w + aSpark.z * .37, k = floor(cycle), busy = aWay.w * (.7 + .6 * rough(k, aSpark.z));
  if (cycle - k > busy) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 lot = vec3(rough(n, aSpark.x * 71.), rough(n, aSpark.x * 133. + .4), rough(n, aSpark.x * 211. + .7));
  float reach = length(aWay.xyz), a = lot.x * TAU; vec3 way = aWay.xyz / reach, s = normalize(cross(way, vec3(.31, .9, .17))), u = cross(s, way);
  vec3 v0 = (way + (s * cos(a) + u * sin(a)) * lot.y * .9) * reach * (.5 + 1.3 * lot.z), g = vec3(0., -reach * 2.6, 0.);
  vec3 p = aAt.xyz + v0 * age + .5 * g * age * age, v1 = v0 + g * age;
  float low = aAt.y - aAt.w; if (p.y < low) { p.y = low + (low - p.y) * .35; v1.y *= -.35; }
  vec4 v = modelViewMatrix * vec4(p, 1.); vec2 go = (modelViewMatrix * vec4(v1 * .028, 0.)).xy;
  float far = length(go), r = max(reach * .012, 1.1 * -v.z / uPixel);
  vec2 along = far > 1e-6 ? go / far : vec2(0., 1.); v.xy += vec2(along.y, -along.x) * position.x * r + along * position.y * (r + far * .5);
  vC = mix(vec3(1.), aHue, smoothstep(0., .25, old)) * mix(vec3(1.), vec3(1., .42, .16), smoothstep(.35, 1., old)) * (1. - old * old) * 4.2;
  gl_Position = projectionMatrix * v;
}`,
      fragmentShader:
        'varying vec2 vAt; varying vec3 vC; void main() { float d = dot(vAt, vAt); if (d > 1.) discard; gl_FragColor = vec4(vC * (1. - d) * (1. - d), 1.); }',
    });
    this.mesh = airy(squares(0, {}), m, 10);
    this.mesh.visible = false;
  }
  set(list: Weld[]): void {
    this.list = list;
    const each = ease.lean ? Math.ceil(this.each / 2) : this.each,
      n = list.length * each,
      at = new Float32Array(n * 4),
      way = new Float32Array(n * 4),
      spark = new Float32Array(n * 4),
      hue = new Float32Array(n * 3),
      c = new THREE.Color();
    list.forEach((w, i) => {
      for (let k = 0; k < each; k++) {
        const j = i * each + k;
        at.set([...w.at, w.floor], j * 4);
        way.set([w.way[0] * w.reach, w.way[1] * w.reach, w.way[2] * w.reach, w.busy ?? 0.6], j * 4);
        spark.set([(k + 0.5) / each, rough(k, i + 2), i, w.every ?? 3.4], j * 4);
        c.set(w.color ?? '#ffc36a');
        hue.set([c.r, c.g, c.b], j * 3);
      }
    });
    shed(this.mesh.geometry, k => k === 'position');
    this.mesh.geometry = squares(n, { aAt: [at, 4], aWay: [way, 4], aSpark: [spark, 4], aHue: [hue, 3] });
    this.mesh.visible = n > 0;
  }
  /** How bright torch `i` is now, 0 to 1. */ bright(i: number, time = shared.uTime.value): number {
    const w = this.list[i];
    return w ? arc(time, i, w.every ?? 3.4, w.busy ?? 0.6) : 0;
  }
}

// ---- the weather of each kind of planet ------------------------------------------------------------------------------------------------
interface Climate {
  drifts: Drift[];
  veils: Veil[];
  /** How dark the shade of the clouds is, how large they are (smaller is larger), and how fast they go. */ cloud: [number, number, number];
  /** How hard it blows, and how much the lights in the plants answer each other. */ wind: [number, number];
  flocks: Flock[];
  /** Lightning, in strokes a minute. */ bolts?: number;
}
/** Glints that come and go on the ground, where something catches the sun. */
const glitter = (many: number, colors: [string, string]): Drift => ({
  many,
  colors,
  shine: 0.9,
  size: [0.0016, 0.0034],
  pixels: [1, 4],
  band: [0, 0.07],
  fall: 0,
  wind: [0, 0],
  roam: [0, 0],
  wink: 1,
});
const CLIMATE: Record<BiomeId | 'home', Climate> = {
  // pollen in the sun, and small lights in the grass at night
  meadow: {
    drifts: [
      {
        many: 620,
        colors: ['#fff0c4', '#e9d2ff'],
        shine: 0.2,
        size: [0.002, 0.0046],
        pixels: [1.1, 7],
        band: [0.01, 0.8],
        fall: 0.012,
        wind: [0.075, 0.03],
        roam: [0.03, 0.5],
        dense: 0.85,
      },
      {
        many: 240,
        colors: ['#d8ff9a', '#ffd9f2'],
        shine: 1,
        size: [0.0018, 0.0034],
        pixels: [1.2, 5],
        band: [0.01, 0.2],
        fall: 0,
        wind: [0.01, 0],
        roam: [0.04, 0.6],
        wink: 1,
        dusk: 1,
      },
    ],
    veils: [{ color: '#dfe6e2', dense: 0.2, at: [0.02, 0.05, 0.085], wind: [0.05, 0.02], grain: 0.13, long: 1.5 }],
    cloud: [0.62, 0.075, 0.011],
    wind: [0.75, 0],
    flocks: [
      {
        many: 24,
        size: 0.085,
        colors: ['#e8dcc4', '#c2543a'],
        path: [2.7, 0.92, 0.115],
        spread: [0.42, 0.16, 1.7],
        beat: [2.1, 0.75, 0.45],
        shape: { span: 1.3, deep: 0.26, sweep: 0.2, tail: 0.5, body: 0.62 },
      },
    ],
  },
  // spores that shine and rise, and towers that talk in light
  lantern: {
    drifts: [
      {
        many: 760,
        colors: ['#7ff0e0', '#ffc46a'],
        shine: 1,
        size: [0.0018, 0.0052],
        pixels: [1.1, 8],
        band: [0, 0.85],
        fall: -0.022,
        wind: [0.018, 0.01],
        roam: [0.05, 0.35],
        wink: 0.8,
        dense: 0.8,
      },
    ],
    veils: [{ color: '#b9c9c2', dense: 0.3, at: [0.025, 0.06, 0.1], wind: [0.03, 0.012], grain: 0.14, long: 1.4 }],
    cloud: [0.45, 0.07, 0.006],
    wind: [0.3, 1],
    flocks: [
      {
        many: 22,
        size: 0.055,
        colors: ['#3b5a58', '#ffb14a'],
        shine: 0.9,
        path: [2.2, 0.62, 0.075],
        spread: [0.6, 0.24, 3.5],
        beat: [3.4, 1, 0.2],
        shape: { span: 1.25, deep: 0.42, sweep: -0.12, tail: 0, body: 0.5, twin: true },
      },
    ],
  },
  // sand that runs over the dunes in snakes, and glass that catches the sun
  glass: {
    drifts: [
      {
        many: 820,
        colors: ['#f3dcae', '#fff1d0'],
        shine: 0.1,
        size: [0.0014, 0.0028],
        pixels: [0.9, 3.5],
        band: [0, 0.2],
        fall: 0,
        wind: [0.62, 0.2],
        roam: [0.012, 2.2],
        streak: 0.05,
        dense: 0.7,
        dust: true,
      },
      glitter(420, ['#ffffff', '#a9f5ea']),
    ],
    veils: [{ color: '#fff0cf', dense: 0.95, at: [0.014, 0.04], wind: [0.42, 0.14], grain: 0.34, long: 3.6, dust: true }],
    cloud: [0.22, 0.05, 0.02],
    wind: [0.9, 0],
    flocks: [
      {
        many: 13,
        size: 0.085,
        colors: ['#8fb7b4', '#e9fffb'],
        path: [2.9, 1.15, 0.09],
        spread: [0.6, 0.12, 2.2],
        beat: [0.9, 0.35, 0.85],
        shape: { span: 1.9, deep: 0.15, sweep: 0.32, tail: 0.22, body: 0.5 },
      },
    ],
  },
  // snow, and a skin of it that creeps over the ice
  rime: {
    drifts: [
      {
        many: 1300,
        colors: ['#ffffff', '#dcecff'],
        shine: 0.12,
        size: [0.0024, 0.0048],
        pixels: [1.2, 7],
        band: [0, 1.15],
        fall: 0.1,
        wind: [0.13, 0.05],
        roam: [0.03, 0.9],
        streak: 0.02,
      },
    ],
    veils: [{ color: '#f4f9ff', dense: 0.9, at: [0.014, 0.04, 0.075], wind: [0.42, 0.14], grain: 0.44, long: 4 }],
    cloud: [0.4, 0.06, 0.02],
    wind: [1, 0],
    flocks: [
      {
        many: 16,
        size: 0.1,
        colors: ['#eef3f6', '#4a5a68'],
        path: [2.6, 0.85, 0.1],
        spread: [0.5, 0.12, 1.4],
        beat: [1.5, 0.6, 0.55],
        shape: { span: 1.7, deep: 0.2, sweep: 0.1, tail: 0.12, body: 0.55 },
      },
    ],
  },
  // dust that has hung here since they left
  drowned: {
    drifts: [
      {
        many: 900,
        colors: ['#ffe7b8', '#fff6e2'],
        shine: 0.35,
        size: [0.0014, 0.003],
        pixels: [1, 4.5],
        band: [0, 0.8],
        fall: 0.003,
        wind: [0.008, 0.004],
        roam: [0.02, 0.16],
        wink: 0.35,
        dense: 0.8,
      },
    ],
    veils: [{ color: '#d8c79c', dense: 0.16, at: [0.03, 0.08], wind: [0.012, 0.006], grain: 0.12, long: 1.2 }],
    cloud: [0.35, 0.06, 0.004],
    wind: [0.12, 0],
    flocks: [
      {
        many: 34,
        size: 0.045,
        colors: ['#3a3634', '#7a6a58'],
        path: [1.7, 0.8, 0.2],
        spread: [0.4, 0.3, 1.5],
        beat: [3.6, 0.8, 0.5],
        shape: { span: 1.6, deep: 0.2, sweep: 0.42, tail: 0.28, body: 0.55 },
      },
    ],
  },
  // no air at all: nothing drifts, but charged dust climbs straight up in the sun and falls back
  salt: {
    drifts: [
      {
        many: 520,
        colors: ['#ffffff', '#ffe9e0'],
        shine: 0.5,
        size: [0.0013, 0.0026],
        pixels: [0.9, 3.5],
        band: [0, 0.5],
        fall: -0.05,
        wind: [0, 0],
        roam: [0, 0],
        wink: 0.5,
        dense: 0.8,
      },
      glitter(700, ['#ffffff', '#ffd6cc']),
    ],
    veils: [],
    cloud: [0, 0.1, 0],
    wind: [0, 0],
    flocks: [],
  },
  // charge that falls upwards, and mesas that are struck from below
  storm: {
    drifts: [
      {
        many: 760,
        colors: ['#cfe4ff', '#9fb8ff'],
        shine: 1,
        size: [0.0009, 0.0015],
        pixels: [0.8, 2.2],
        band: [0, 1.5],
        fall: -1.25,
        wind: [0.16, 0.05],
        roam: [0.004, 5],
        streak: 0.045,
        wink: 0.85,
        dense: 0.9,
      },
      {
        many: 460,
        colors: ['#c9a87c', '#e6cfa4'],
        shine: 0.1,
        size: [0.0014, 0.003],
        pixels: [0.9, 3.5],
        band: [0, 0.3],
        fall: 0,
        wind: [0.6, 0.18],
        roam: [0.02, 2],
        streak: 0.05,
        dense: 0.6,
        dust: true,
      },
    ],
    veils: [{ color: '#d9cbb8', dense: 0.62, at: [0.015, 0.05], wind: [0.42, 0.13], grain: 0.4, long: 3.6, dust: true }],
    cloud: [0.75, 0.085, 0.034],
    wind: [1.25, 0],
    bolts: 9,
    flocks: [
      {
        many: 8,
        size: 0.13,
        colors: ['#3a4048', '#8d9aa8'],
        shine: 0.06,
        path: [2.4, 1.05, 0.06],
        spread: [0.8, 0.2, 6],
        beat: [0.5, 0.42, 0.55],
        shape: { span: 1.7, deep: 0.62, sweep: 0.5, tail: 0.95, body: 0.62 },
      },
    ],
  },
  // a fire that never quite went out
  works: {
    drifts: [
      {
        many: 460,
        colors: ['#ff8a3a', '#ffd08a'],
        shine: 1,
        size: [0.0013, 0.003],
        pixels: [1, 5],
        band: [0, 0.95],
        fall: -0.085,
        wind: [0.03, 0.02],
        roam: [0.045, 1.2],
        wink: 0.6,
      },
      {
        many: 320,
        colors: ['#5a524c', '#2f2b28'],
        shine: 0,
        size: [0.0018, 0.0036],
        pixels: [1.1, 5],
        band: [0, 1],
        fall: 0.035,
        wind: [0.04, 0.02],
        roam: [0.05, 0.7],
        dense: 0.8,
      },
    ],
    veils: [{ color: '#b79f8c', dense: 0.2, at: [0.03, 0.07, 0.12], wind: [0.045, 0.02], grain: 0.13, long: 1.6 }],
    cloud: [0.5, 0.07, 0.009],
    wind: [0.3, 0],
    flocks: [
      {
        many: 9,
        size: 0.05,
        colors: ['#4a5550', '#5fe0d2'],
        shine: 1,
        path: [2.8, 0.7, 0.13],
        spread: [0.22, 0.05, 1.1],
        beat: [0.4, 0.06, 0.2],
        shape: { span: 0.9, deep: 0.5, sweep: 0.5, tail: 0.18, body: 0.9 },
      },
    ],
  },
  // mist between the ribs, and shoals that swim in it
  reef: {
    drifts: [
      {
        many: 620,
        colors: ['#bff5ea', '#fff0d8'],
        shine: 0.55,
        size: [0.0018, 0.0042],
        pixels: [1.1, 6.5],
        band: [0, 0.95],
        fall: -0.004,
        wind: [0.02, 0.012],
        roam: [0.07, 0.3],
        wink: 0.45,
        dense: 0.75,
      },
    ],
    veils: [{ color: '#dfeae4', dense: 0.3, at: [0.03, 0.06, 0.095, 0.135], wind: [0.035, 0.016], grain: 0.12, long: 1.5 }],
    cloud: [0.42, 0.065, 0.008],
    wind: [0.35, 0],
    flocks: [
      {
        many: 46,
        size: 0.055,
        colors: ['#7fa6a4', '#eafff8'],
        shine: 0.15,
        path: [2.1, 0.55, 0.14],
        spread: [0.34, 0.2, 1.9],
        beat: [1.7, 0.25, 0.1],
        shape: { span: 0.5, deep: 0.3, sweep: 0.26, tail: 0.24, body: 1, swim: true },
      },
    ],
  },
  // a wreck with weather: drizzle, low cloud, and the odd spark
  hulk: {
    drifts: [
      {
        many: 520,
        colors: ['#cfe8e6', '#b8d8d0'],
        shine: 0.3,
        size: [0.0008, 0.0014],
        pixels: [0.7, 2],
        band: [0, 1.3],
        fall: 0.95,
        wind: [0.05, 0.02],
        roam: [0.003, 2],
        streak: 0.05,
        dense: 0.6,
      },
      {
        many: 260,
        colors: ['#e7ff9a', '#bff5c8'],
        shine: 1,
        size: [0.0014, 0.003],
        pixels: [1, 5],
        band: [0, 0.5],
        fall: 0,
        wind: [0.01, 0.01],
        roam: [0.05, 0.5],
        wink: 1,
        dense: 0.8,
      },
    ],
    veils: [{ color: '#c9d8cf', dense: 0.2, at: [0.03, 0.07, 0.115], wind: [0.05, 0.02], grain: 0.13, long: 1.7 }],
    cloud: [0.5, 0.075, 0.01],
    wind: [0.4, 0],
    flocks: [
      {
        many: 20,
        size: 0.055,
        colors: ['#8a5a34', '#f0c25a'],
        path: [2.3, 0.7, 0.11],
        spread: [0.45, 0.2, 2.4],
        beat: [4.2, 0.9, 0.3],
        shape: { span: 1.2, deep: 0.36, sweep: 0.05, tail: 0.1, body: 0.55, twin: true },
      },
    ],
  },
  // the high desert above the base, on Earth
  home: {
    drifts: [
      {
        many: 420,
        colors: ['#f0d9b4', '#fff3dc'],
        shine: 0.2,
        size: [0.0012, 0.0024],
        pixels: [0.9, 3],
        band: [0, 0.35],
        fall: 0,
        wind: [0.16, 0.05],
        roam: [0.02, 1],
        dense: 0.6,
      },
    ],
    veils: [],
    cloud: [0.3, 0.07, 0.008],
    wind: [0.4, 0],
    flocks: [],
  },
};

/** The weather over one landscape. */
export class Weather {
  readonly group = new THREE.Group();
  private climate: Climate = CLIMATE.home;
  private key = '';
  private readonly bolt: THREE.Mesh;
  private seed = 1;
  private struck = -9;
  /** How bright the sky is lit up now, 0 to 1. */ flash = 0;
  constructor() {
    // a stroke: a crooked ribbon from the ground to far above it, with two side branches
    this.bolt = airy(
      new THREE.BufferGeometry(),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { ...eye, uOn: { value: 0 } },
        vertexShader: /* glsl */ `
          attribute vec4 aEdge; varying float vX, vA; uniform float uPixel;
          void main() {
            vX = aEdge.w; vA = aEdge.y; vec4 v = viewMatrix * modelMatrix * vec4(position, 1.);
            v.x += aEdge.w * max(aEdge.x, 1.5 * -v.z / uPixel); gl_Position = projectionMatrix * v;
          }`,
        fragmentShader: /* glsl */ `
          varying float vX, vA; uniform float uOn;
          void main() { float d = 1. - abs(vX); gl_FragColor = vec4((vec3(.45, .6, 1.) * d * .8 + smoothstep(.55, .85, d) * 5.) * vA * uOn, 1.); }`,
      }),
      10,
    );
    this.bolt.visible = false;
  }
  /** Another landscape, or the same one again. */
  set(kind: BiomeId | 'home', seed: number, soil: string): void {
    const key = `${kind}|${seed}|${ease.lean}`;
    if (key === this.key) return;
    this.key = key;
    this.seed = seed;
    for (const c of this.group.children)
      if (c instanceof THREE.Mesh && c !== this.bolt) {
        shed(c.geometry, k => c.geometry.getAttribute(k) === SQUARE);
        (c.material as THREE.Material).dispose();
      }
    this.group.clear();
    const c = (this.climate = CLIMATE[kind]);
    this.group.add(
      ...c.veils.map(v => veil(v, soil)),
      ...c.drifts.map((d, i) => drifting(d, seed + i, soil)),
      ...c.flocks.map((f, i) => flock(f, seed + i)),
      this.bolt,
    );
    const [x, z] = c.drifts[0]?.wind ?? [0, 0],
      l = Math.hypot(x, z),
      still = l < 1e-4;
    this.flash = 0;
    sky.uCloud.value.set(rough(seed, 1), rough(seed, 2), c.cloud[1], c.cloud[0]);
    sky.uWind.value.set(still ? 1 : x / l, still ? 0 : z / l, ...c.wind);
  }
  /** `calm`: nothing that flashes. */
  tick(dt: number, calm = false): void {
    const c = this.climate,
      w = sky.uWind.value;
    sky.uCloud.value.x += w.x * c.cloud[2] * dt;
    sky.uCloud.value.y += w.y * c.cloud[2] * dt;
    if (!c.bolts || calm) {
      this.flash = 0;
      this.bolt.visible = false;
      return;
    }
    const every = 60 / c.bolts,
      t = shared.uTime.value / every,
      n = Math.floor(t),
      at = (t - n - rough(n, this.seed) * 0.6) * every; // so many seconds after this stroke
    if (at >= 0 && at < 1.2 && this.struck !== n) {
      this.struck = n;
      this.strike(n);
    }
    const again = at - 0.16;
    this.flash = at < 0 ? 0 : Math.exp(-at * 9) + (again > 0 ? 0.65 * Math.exp(-again * 6) : 0);
    this.bolt.visible = this.flash > 0.03;
    ((this.bolt.material as THREE.ShaderMaterial).uniforms.uOn as { value: number }).value = Math.min(1, this.flash * 1.4);
  }
  /** Where it strikes this time. */
  private strike(n: number): void {
    const r = dice(n * 17 + this.seed),
      a = r() * TAU,
      d = 1.6 + r() * 2.6,
      x = Math.cos(a) * d,
      z = Math.sin(a) * d - 0.6,
      pos: number[] = [],
      edge: number[] = [],
      index: number[] = [];
    const line = (p: THREE.Vector3, tall: number, wide: number, lean: number, steps: number): THREE.Vector3[] => {
      const out = [p.clone()];
      for (let i = 1; i <= steps; i++)
        out.push(new THREE.Vector3(p.x + (r() - 0.5) * 0.16 + lean * (i / steps), p.y + (tall * i) / steps, p.z + (r() - 0.5) * 0.16));
      out.forEach((q, i) => {
        const k = pos.length / 3;
        for (const s of [-1, 1]) {
          pos.push(q.x, q.y, q.z);
          edge.push(wide * (1 - (i / steps) * 0.6), 1 - i / (steps + 1), 0, s);
        }
        if (i) index.push(k - 2, k - 1, k, k - 1, k + 1, k);
      });
      return out;
    };
    const trunk = line(new THREE.Vector3(x, 0.05 - (d * d) / (2 * ROUND), z), 2.6, 0.013, (r() - 0.5) * 0.7, 15);
    line(trunk[5], 0.9, 0.006, 0.55, 7);
    line(trunk[8], 0.8, 0.005, -0.5, 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 4));
    g.setIndex(index);
    this.bolt.geometry.dispose();
    this.bolt.geometry = g;
  }
}
