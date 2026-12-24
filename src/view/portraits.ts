// Head-and-shoulders pictures of everybody, taken from the same figures that stand on the map. Taken once, then kept.
import * as THREE from 'three';
import type { Actor } from './actor.ts';
import { Beast } from './beast.ts';
import { bone } from './bones.ts';
import { actorIn, creature, METRES, modelsFor, person, type Someone } from './figures.ts';
import { geometry, has } from './models.ts';
import { kindOf, planetMesh } from './planets.ts';
import { shared, surfaceMaterial } from './surface.ts';

/** The size of a picture, and the bone that a person's face hangs on. */
const W = 200, H = 220, HEAD = bone('Head');
/** What the lens points at, how much of it fits in the picture from top to bottom, and how far it sticks out towards the lens. */
interface Shot { mid: number; see: number; deep: number }
/** People whose heads need more room than most: a helmet, a hood, feelers. How much to show, and how far above the eyes the middle is. */
const TALL: Record<string, [see: number, up: number]> = {
  foe_removal: [0.62, 0.1], foe_guard: [0.7, 0.16], folk_colloquy: [0.36, 0.05], suit_remainder: [0.34, 0.05], folk_moth: [0.36, 0.05], folk_saltmother: [0.33, 0.03], folk_shepherd: [0.32, 0.03], folk_longtow: [0.3, 0.01],
};

const VERTEX = 'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
/** A soft patch of light on the wall behind whoever sits there. */
const WALL = 'varying vec2 v; uniform vec3 uA, uB; void main() { float d = length((v - vec2(.5, .53)) * vec2(1., 1.1)); gl_FragColor = vec4(mix(uA, uB, smoothstep(.02, .22, d)), 1.); }';
/** From light to what a screen can show, the way film does it. */
const DEVELOP = `varying vec2 v; uniform sampler2D t;
vec3 film(vec3 x) { x *= .7; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main() { gl_FragColor = vec4(pow(film(texture2D(t, v).rgb), vec3(1. / 2.2)), 1.); }`;

export class Portraits {
  private readonly r: THREE.WebGLRenderer;
  private readonly studio = new THREE.Scene();
  private readonly cam = new THREE.PerspectiveCamera(24, W / H, 0.05, 20);
  private readonly wall = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShaderMaterial({ uniforms: { uA: { value: new THREE.Color() }, uB: { value: new THREE.Color('#101917') } }, vertexShader: VERTEX, fragmentShader: WALL }));
  /** The picture as light, twice as large as it has to be, and the finished one. */
  private readonly light = new THREE.WebGLRenderTarget(W * 2, H * 2, { type: THREE.HalfFloatType, samples: 4 });
  private readonly print = new THREE.WebGLRenderTarget(W, H);
  private readonly darkroom = new THREE.Scene();
  private readonly flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly done = new Map<string, string>();

  constructor(r: THREE.WebGLRenderer, env: THREE.Texture) {
    this.r = r; this.studio.environment = env; this.studio.environmentIntensity = 0.75;
    const key = new THREE.DirectionalLight('#ffe3bd', 3.4), rim = new THREE.DirectionalLight('#8fd0c0', 1.6); key.position.set(-2.2, 2.6, 3); rim.position.set(2.5, 1.6, -2.2);
    this.studio.add(key, rim, new THREE.HemisphereLight('#b9d2d6', '#3a2f2a', 0.7), this.wall);
    this.darkroom.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, uniforms: { t: { value: this.light.texture } }, vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: DEVELOP })));
  }

  /** Picture of a crew member. */
  of(c: Someone): string {
    const l = c.look, far = c.id === 'remainder' || c.id === 'peg';
    return this.take(`${c.id}|${c.role}|${l.skin}|${l.hair}|${l.coat}|${l.head}|${l.style}`, () => person(c), far ? '#1b4152' : '#33524c', g => this.sit(g, `suit_${c.id}`));
  }
  /** Picture of whoever a scene is about: a power, a small culture, an enemy, or one of a few people with names. Empty when there is none. */
  face(id: string, tone = '#4a3d33'): string {
    const m = modelsFor(id)[0]; return m ? this.take(`face:${id}`, () => creature(m), tone, g => this.sit(g, m)) : '';
  }
  /** A planet, for a list. */
  globe(model: string, seed = 1): string {
    const kind = kindOf(model); if (!kind && !has(model)) return '';
    return this.take(`globe:${model}:${seed}`, () => {
      const g = new THREE.Group(), m = kind ? planetMesh(kind, seed) : new THREE.Mesh(geometry(model), surfaceMaterial({ wind: 0, figure: true })), size = new THREE.Box3().setFromObject(m), tall = kind ? 2 : size.max.y - size.min.y;
      m.position.y = kind ? 0.5 : -size.min.y / tall; m.scale.setScalar(1 / tall); g.add(m); return g;
    }, '#0b1a24', () => ({ mid: 0.5, see: kind ? 1.12 : 1.16, deep: 0.25 }));
  }

  /** Somebody sits for a picture: standing still, chin up, looking into the lens. */
  private sit(g: THREE.Group, model: string): Shot {
    const a = actorIn(g) as Actor | Beast, at = new THREE.Vector3();
    a.eyes = 0; a.look = new THREE.Vector3(0.05, 1.02, 3); for (let i = 0; i < 6; i++) a.tick(0.4);
    g.updateMatrixWorld(true); a.eyes = null; a.look = null;
    if (a instanceof Beast) { at.setFromMatrixPosition(a.bones[a.face].matrixWorld); return { mid: at.y, see: a.frame / METRES, deep: Math.max(0.05, at.z) }; }
    const [see, up] = TALL[model] ?? [0.265, 0.03];
    return { mid: at.setFromMatrixPosition(a.bones[HEAD].matrixWorld).y + up, see, deep: 0.05 };
  }

  private take(key: string, make: () => THREE.Group, tone: string, pose: (g: THREE.Group) => Shot): string {
    const had = this.done.get(key); if (had) return had;
    const g = make(), { mid, see, deep } = pose(g), away = see / 2 / Math.tan((this.cam.fov * Math.PI) / 360); g.rotation.y = -0.38; this.studio.add(g);
    this.cam.position.set(0, mid + away * 0.1, away + deep); this.cam.lookAt(0, mid, 0);
    this.wall.position.set(0, mid, -1.4 - deep); this.wall.scale.setScalar(Math.max(1, see * 1.5)); (this.wall.material.uniforms.uA.value as THREE.Color).set(tone);
    // it has its own sun, and gives back the one that was there
    const { r } = this, was = r.getRenderTarget(), sun = shared.uSun.value.clone(), tint = shared.uSunColor.value.clone(), night = shared.uNight.value, shadows = r.shadowMap.enabled;
    shared.uSun.value.set(0.6, 0.5, -0.6).normalize(); shared.uSunColor.value.set(1.2, 1, 0.8); shared.uNight.value = 0.3; r.shadowMap.enabled = false;
    r.setRenderTarget(this.light); r.clear(); r.render(this.studio, this.cam); r.setRenderTarget(this.print); r.render(this.darkroom, this.flat);
    const px = new Uint8Array(W * H * 4); r.readRenderTargetPixels(this.print, 0, 0, W, H, px);
    r.setRenderTarget(was); r.shadowMap.enabled = shadows; shared.uSun.value.copy(sun); shared.uSunColor.value.copy(tint); shared.uNight.value = night; this.studio.remove(g);
    const url = picture(px); this.done.set(key, url); return url;
  }
}
/** Pixels, bottom row first, as a picture for the page. */
function picture(px: Uint8Array): string {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d')!, image = c.createImageData(W, H), row = W * 4;
  for (let y = 0; y < H; y++) image.data.set(px.subarray((H - 1 - y) * row, (H - y) * row), y * row);
  c.putImageData(image, 0, 0); return canvas.toDataURL('image/webp', 0.92);
}
