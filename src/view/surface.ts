// The one material every sculpted model uses. It samples the surface strips from three sides (so nothing needs UVs),
// blends up to four surfaces per model, and reads tint, soft shadow, lamps and wind from the vertices.
import * as THREE from 'three';
import { SURFACE_INFO, SURFACES } from '../../tools/art/surfaces.ts';

const N = SURFACES.length, SIZE = 512;
export interface Shared { uTime: { value: number }; uNight: { value: number }; uSun: { value: THREE.Vector3 }; uSunColor: { value: THREE.Color }; uColour: { value: THREE.DataArrayTexture | null }; uDetail: { value: THREE.DataArrayTexture | null } }
/** Values shared by every material: change once, seen everywhere. */
export const shared: Shared = { uTime: { value: 0 }, uNight: { value: 0 }, uSun: { value: new THREE.Vector3(0.5, 0.5, 0.5) }, uSunColor: { value: new THREE.Color(1, 0.9, 0.75) }, uColour: { value: null }, uDetail: { value: null } };

/** The painted faces: a man on the left, a woman on the right, as a share of the colour of the skin. */
export const faces = { value: null as THREE.Texture | null };
export async function loadFaces(file: Blob): Promise<void> { const t = new THREE.Texture(await createImageBitmap(file, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true; faces.value = t; }
const info = SURFACES.map(s => SURFACE_INFO[s]);
const ALLOY = SURFACES.indexOf('bronze');
const list = (f: (i: (typeof info)[number]) => number) => `float[${N}](${info.map(i => f(i).toFixed(3)).join(',')})`;
const HEAD = /* glsl */ `
uniform float uTime, uNight; uniform vec3 uSun, uSunColor; uniform highp sampler2DArray uColour, uDetail; uniform vec3 uSlot[8]; uniform vec3 uFlat; uniform float uGhost, uClimb, uPale;
varying vec3 vObj, vObjN, vTint; varying vec4 vWeights, vMore; flat varying vec4 vPal; varying vec3 vC0, vC1, vC2; varying float vAo, vGlow; varying vec4 vState;
#ifdef FIGURE
uniform vec4 uLeave; uniform float uFade; varying vec3 vWorld;
#endif
#ifdef PERSON
varying vec4 vFace; uniform vec4 uAct; uniform sampler2D uFaces;
#endif
#ifdef STARLIT
varying vec4 vStar; varying vec3 vStarC, vBall;
#endif
const float METAL[${N}] = ${list(i => i.metal)}; const float ROUGH[${N}] = ${list(i => i.rough)}; const float SCALE[${N}] = ${list(i => i.scale)}; const float BUMP[${N}] = ${list(i => i.bump)};`;

/** x: silent (drained of colour, lamps out). y: only sensed (a dark shape). z: picked out by the mouse. w: the moment it rises out of the dust. */
export type State = [silent: number, dim: number, lit: number, born: number];
export const RISE = 0.02;
export interface SurfaceOptions { /** For people: a little light of their own and a bright edge, so that they stand out from the ground at dusk. */ figure?: boolean; /** The mesh has an instanced `aState` attribute, see State. */ states?: boolean; /** Lit by its own star instead of the sun: needs instanced `aStar` (position, brightness) and `aStarC` (colour). */ starlit?: boolean; slots?: Partial<Record<1 | 2 | 3 | 4 | 5 | 6 | 7, THREE.ColorRepresentation>>; /** For people with a skeleton: skin, eyes and a face that moves. */ person?: boolean; /** Texture scale for models shown much larger or smaller than map size. */ scale?: number; wind?: number }
export function surfaceMaterial(o: SurfaceOptions = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1 });
  const slot = Array.from({ length: 8 }, (_, i) => new THREE.Color(i && o.slots?.[i as 1] !== undefined ? o.slots[i as 1]! : 0xffffff));
  const own = { uSlot: { value: slot }, uFlat: { value: new THREE.Vector3(o.scale ?? 1, o.wind ?? 1, 0) }, uGhost: { value: 0 }, uPale: { value: 0 }, uClimb: { value: -1e3 }, uAct: { value: new THREE.Vector4() }, uLeave: { value: new THREE.Vector4() }, uFade: { value: 0 } };
  m.userData = own; if (o.states) m.defines = { ...m.defines, STATES: '' }; if (o.starlit) m.defines = { ...m.defines, STARLIT: '' }; if (o.figure) m.defines = { ...m.defines, FIGURE: '' }; if (o.person) m.defines = { ...m.defines, PERSON: '' };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, shared, own, { uFaces: faces });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aWeights, aPal, aMore; attribute vec4 aTint; attribute float aAo;
#ifdef PERSON
attribute vec2 aFace; attribute vec4 aLife;
#endif
#ifdef STATES
attribute vec4 aState;
#endif
#ifdef STARLIT
attribute vec4 aStar; attribute vec3 aStarC;
#endif
${HEAD.replace(/const float[\s\S]*/, '')}`).replace('#include <begin_vertex>', `#include <begin_vertex>
vObj = position; vObjN = objectNormal; vTint = aTint.rgb; vGlow = aTint.a; vAo = aAo; vWeights = aWeights; vPal = floor(aPal * 255. + .5); vMore = aMore;
mat3 toView = mat3(modelViewMatrix);
#ifdef PERSON
  vObjN = normal; vFace = vec4(aFace, aLife.xy); transformed += vec3(0., -.011, -.003) * aLife.x * uAct.w;
#endif
#ifdef USE_SKINNING
  toView = toView * mat3(skinMatrix);
#endif
#ifdef USE_INSTANCING
  toView = toView * mat3(instanceMatrix); float phase = instanceMatrix[3].x * 3.1 + instanceMatrix[3].z * 2.3;
#else
  float phase = 0.;
#endif
#ifdef STARLIT
vStar = vec4((viewMatrix * vec4(aStar.xyz, 1.)).xyz, aStar.w); vStarC = aStarC; vBall = normalize(toView * position);
#endif
vC0 = normalize(toView[0]); vC1 = normalize(toView[1]); vC2 = normalize(toView[2]);
#ifdef STATES
  vState = aState; float up = clamp((uTime - aState.w) / 1.6, 0., 1.); up = 1. - pow(1. - up, 3.); float lift = (up - 1.) * 1.5 + aState.z * ${RISE};
#else
  vState = vec4(0.);
#endif
float sway = aMore.y * uFlat.y; transformed.x += sway * .012 * sin(uTime * 1.3 + phase + position.y * 7.); transformed.z += sway * .009 * cos(uTime * 1.1 + phase * 1.3 + position.y * 6.);`);
    sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
#ifdef FIGURE
  vWorld = (modelMatrix * vec4(transformed, 1.)).xyz;
#endif
#ifdef STATES
  mvPosition = viewMatrix * (vec4(0., lift, 0., 0.) + modelMatrix * instanceMatrix * vec4(transformed, 1.)); gl_Position = projectionMatrix * mvPosition;
#endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}
vec3 dirt; float gRough, gMetal, gPale = 0., vGlowEye = 0.; vec3 gNormal, gAlbedo;
vec3 srgbIn(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
/* somebody who is leaving: nothing past the water of the door, and ever fewer points, in a pattern that stays put on the screen so that nothing has to be sorted */
void leaving() {
#ifdef FIGURE
  if (dot(uLeave.xyz, vWorld) > uLeave.w || fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) < uFade) discard;
#endif
}
void surface() {
  vec3 n = normalize(vObjN), a = pow(abs(n), vec3(5.)); a /= a.x + a.y + a.z;
  vec3 p = vObj * uFlat.x, dx = dFdx(p), dy = dFdy(p); vec3 col = vec3(0.), bend = vec3(0.); float rough = 0., metal = 0., alloy = 0., sum = 0.;
  for (int i = 0; i < 4; i++) {
    float w = vWeights[i]; if (w < .02) continue; int L = int(vPal[i] + .5); float s = SCALE[L]; vec3 c = vec3(0.), b = vec3(0.); float r = 0.;
    if (a.x > .02) { vec2 u = p.zy * s, gx = dx.zy * s, gy = dy.zy * s; vec3 q = textureGrad(uDetail, vec3(u, L), gx, gy).rgb; c += a.x * textureGrad(uColour, vec3(u, L), gx, gy).rgb; b += a.x * vec3(0., q.y - .5, q.x - .5); r += a.x * q.z; }
    if (a.y > .02) { vec2 u = p.xz * s, gx = dx.xz * s, gy = dy.xz * s; vec3 q = textureGrad(uDetail, vec3(u, L), gx, gy).rgb; c += a.y * textureGrad(uColour, vec3(u, L), gx, gy).rgb; b += a.y * vec3(q.x - .5, 0., .5 - q.y); r += a.y * q.z; }
    if (a.z > .02) { vec2 u = p.xy * s, gx = dx.xy * s, gy = dy.xy * s; vec3 q = textureGrad(uDetail, vec3(u, L), gx, gy).rgb; c += a.z * textureGrad(uColour, vec3(u, L), gx, gy).rgb; b += a.z * vec3(q.x - .5, q.y - .5, 0.); r += a.z * q.z; }
    float h = w * (.35 + 1.3 * dot(c, vec3(.333))); h = h * h; // brighter bits of a surface win at borders, so edges look grown rather than faded
    col += c * h; bend += b * BUMP[L] * h; rough += clamp(r * ROUGH[L] * 1.05, .04, 1.) * h; metal += METAL[L] * h; if (L == ${ALLOY}) alloy += h; sum += h;
  }
  if (sum < 1e-5) { col = vec3(.5); rough = .9; sum = 1.; } // never divide by nothing: one bad pixel would white out the whole glow
  col /= sum; bend /= sum; gRough = rough / sum; gMetal = metal / sum; vec3 slot = uSlot[int(vMore.z * 255. + .5)];
  gAlbedo = srgbIn(clamp(vTint, 0., 1.)) * slot * pow(col * 2., vec3(1.7)) * mix(1., mix(.22, 1., uNight), vMore.x);
  gPale = uPale * smoothstep(.15, .45, alloy / sum) * (1. - step(.3, vGlow)) * (1. - step(.1, vMore.x)); // the alloy of a wheel made by hand: worn ivory-grey metal, its lines and lights as they are
  gAlbedo = mix(gAlbedo, vec3(.86, .80, .66) * (.78 + 1.6 * min(dot(gAlbedo, vec3(.3, .55, .15)), .2)), gPale); gRough = mix(gRough, clamp(gRough, .3, .46), gPale); gMetal = mix(gMetal, .5, gPale);
#ifdef PERSON
  int part = int(vMore.z * 255. + .5);
  if (part == 1) { // skin: the painted face, a mouth that opens, lines that come with the years, and light that sinks in a little
    gRough = .56; gMetal = 0.; if (vFace.x > .001) { vec2 f = vFace.xy; vec4 look = texture2D(uFaces, f); vec3 q = look.rgb * 2.; float years = (1. - look.a) * vFace.w; gAlbedo = slot * pow(mix(vec3(dot(q, vec3(.33))), q, .9), vec3(2.05)) * mix(1., .93 + .07 * col.r * 2., .5); vec2 m = f.x < .5 ? vec2(.1770, .5150) : vec2(.6780, .5060), d = (f - m) / vec2(.0215, .0040 + .0200 * uAct.w); float hole = smoothstep(1.05, .72, length(d - vec2(0., .55 * uAct.w))) * smoothstep(.10, .40, uAct.w); gAlbedo *= 1. - vec3(.40, .52, .55) * years; gAlbedo = mix(gAlbedo, gAlbedo * vec3(.94, .90, .90), vFace.w * .5); gAlbedo = mix(gAlbedo, vec3(.040, .010, .010), hole * .92); }
    gAlbedo *= mix(vec3(1.), vec3(1.10, .93, .88), (1. - vAo) * .6);
  }
  if (part == 6) { // an eye: white, iris, pupil, a light in it, and a lid that comes down
    vec2 e = (vFace.xy * 2. - 1.) * 1.02, g = e - uAct.xy * vec2(.30, .26); float r = length(g), a2 = atan(g.y, g.x), iris = smoothstep(.52, .47, r), pupil = smoothstep(.235, .19, r), ring = smoothstep(.38, .52, r) * iris;
    vec3 white = vec3(.74, .71, .67) * (1. - .55 * smoothstep(-.1, .75, e.y)) * (1. - .28 * smoothstep(.5, 1., abs(e.x))), rays = slot * (.55 + .75 * smoothstep(.50, .12, r) + .22 * sin(a2 * 19.) * sin(a2 * 7. + 1.)) * (1. - .72 * ring) * (1.15 - .9 * smoothstep(-.2, .5, g.y) * .7); gAlbedo = mix(mix(white, rays, iris), vec3(.006), pupil); gRough = .12; gMetal = 0.;
    float lid = smoothstep(-.06, .06, e.y - mix(1.25, -1.05, uAct.z)); gAlbedo = mix(gAlbedo, uSlot[1] * .62, lid); gRough = mix(gRough, .6, lid); vGlowEye = (1. - lid) * smoothstep(.115, .05, length(g - vec2(-.16, .20))) * .9;
  }
#endif
  gAlbedo = mix(gAlbedo, vec3(dot(gAlbedo, vec3(.3, .55, .15))) * vec3(.62, .66, .74) + .012, vState.x * .94); gAlbedo = mix(gAlbedo, vec3(.030, .042, .050) * (.6 + dot(gAlbedo, vec3(.8))), vState.y); vec3 on = normalize(n + bend * 1.7); gNormal = normalize(vC0 * on.x + vC1 * on.y + vC2 * on.z);
}`)
      .replace('#include <map_fragment>', 'leaving(); surface(); diffuseColor.rgb = gAlbedo;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;')
      .replace('#include <normal_fragment_maps>', 'normal = gNormal; if (!gl_FrontFacing) normal = -normal;')
      .replace('#include <emissivemap_fragment>', `float dark = uNight;
#ifdef STARLIT
  dark = smoothstep(.12, -.30, dot(normalize(vBall), normalize(vStar.xyz + vViewPosition)));
#endif
  totalEmissiveRadiance += srgbIn(clamp(vTint, 0., 1.)) * (clamp(vGlow, 0., 1.) * 2.2 + clamp(vMore.x, 0., 1.) * vec3(1.12, .74, .40) * (dark * 3.4 + .12)) * (1. - max(vState.x, vState.y)) * (1. - uFlat.z * step(uClimb, vObj.y)); totalEmissiveRadiance += gAlbedo * vState.z * .22;
totalEmissiveRadiance += vec3(vGlowEye) + gAlbedo * gPale * .13 * (1. - max(vState.x, vState.y));
#ifdef FIGURE
  float edge = 1. - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0., 1.); totalEmissiveRadiance += gAlbedo * vec3(1., .94, .84) * (.2 + .1 * dark) + vec3(.62, .78, .74) * pow(edge, 3.) * .16;
#endif`)
      .replace('#include <aomap_fragment>', `float ao = vAo * vAo; reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao; reflectedLight.directDiffuse *= mix(.45, 1., vAo); reflectedLight.directSpecular *= vAo;
#ifdef STARLIT
  { vec3 v = normalize(vViewPosition), L = normalize(vStar.xyz + vViewPosition); float nl = dot(normal, L), globe = dot(normalize(vBall), L), lit = smoothstep(-.06, .85, nl) * smoothstep(-.42, .12, globe), open = mix(.42, 1., vAo) * vStar.w;
    reflectedLight.directDiffuse += gAlbedo * vec3(.17, .27, .36) * (.35 + .65 * max(dot(normal, v), 0.)) * (.4 + .6 * vAo); // starlight from everywhere else, so the night side still has a shape
    reflectedLight.directDiffuse += vStarC * gAlbedo * lit * 2.15 * open; float rim = pow(1. - max(dot(normal, v), 0.), 2.6); reflectedLight.directDiffuse += vStarC * gAlbedo * rim * .8 * open * smoothstep(-.35, .5, nl);
    vec3 H = normalize(L + v); float sharp = mix(90., 7., gRough); reflectedLight.directSpecular += vStarC * mix(vec3(.05), gAlbedo, gMetal) * pow(max(dot(normal, H), 0.), sharp) * (sharp * .06 + .5) * lit * open; }
#else
  { vec3 v = normalize(vViewPosition); float rim = pow(1. - max(dot(normal, v), 0.), 3.); vec3 L = normalize((viewMatrix * vec4(uSun, 0.)).xyz);
    reflectedLight.directDiffuse += uSunColor * gAlbedo * rim * .55 * vAo * max(0., .35 + dot(normal, L)); // warm edge light
    float thin = vMore.y; reflectedLight.directDiffuse += uSunColor * gAlbedo * vec3(1.1, 1.2, .5) * thin * .5 * pow(max(dot(-v, L), 0.), 2.) * vAo; } // light through leaves
#endif`);
  };
  m.customProgramCacheKey = () => `surface${o.states ? '-states' : ''}${o.starlit ? '-starlit' : ''}${o.figure ? '-figure' : ''}${o.person ? '-person' : ''}`;
  return m;
}
/** The same material with a door and a fade of its own, for one who is leaving. Everything else stays shared, so the face and the lights go on. */
export function leavingCopy(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const copy = new THREE.MeshStandardMaterial().copy(m), own = { uLeave: { value: new THREE.Vector4() }, uFade: { value: 0 } };
  copy.defines = { ...m.defines }; copy.userData = { ...m.userData, ...own };
  copy.onBeforeCompile = (sh, r) => { m.onBeforeCompile(sh, r); Object.assign(sh.uniforms, own); };
  copy.customProgramCacheKey = () => m.customProgramCacheKey();
  return copy;
}
/** Depth material for shadows, so swaying things cast swaying shadows is not worth the cost: plain depth is used. */

export async function loadSurfaces(get: (file: string) => Promise<Blob>): Promise<void> {
  const [c, d] = await Promise.all(['colour.webp', 'detail.webp'].map(async f => createImageBitmap(await get(f), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })));
  const px = (img: ImageBitmap) => { const cv = new OffscreenCanvas(img.width, img.height), g = cv.getContext('2d', { willReadFrequently: true })!; g.drawImage(img, 0, 0); return g.getImageData(0, 0, img.width, img.height).data; };
  const make = (data: Uint8Array) => { const t = new THREE.DataArrayTexture(data as Uint8Array<ArrayBuffer>, SIZE, SIZE, N); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
  shared.uColour.value = make(new Uint8Array(px(c).buffer));
  const src = px(d), out = new Uint8Array(SIZE * SIZE * 4 * N); // three grey columns become red, green, blue
  for (let y = 0, o = 0; y < SIZE * N; y++) for (let x = 0; x < SIZE; x++, o += 4) { const r = y * SIZE * 3; out[o] = src[(r + x) * 4]; out[o + 1] = src[(r + SIZE + x) * 4]; out[o + 2] = src[(r + SIZE * 2 + x) * 4]; out[o + 3] = 255; }
  shared.uDetail.value = make(out);
}
