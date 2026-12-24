// Renderer and final image: soft glow, filmic contrast, a little vignette.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

export class Film {
  readonly renderer: THREE.WebGLRenderer; readonly composer: EffectComposer; readonly bloom: UnrealBloomPass; private pass: RenderPass; readonly grade: ShaderPass; scale = 1;
  constructor(canvas: HTMLCanvasElement, scene: THREE.Scene, camera: THREE.Camera, samples = 4) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples })); this.pass = new RenderPass(scene, camera); this.composer.addPass(this.pass);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), 0.42, 0.65, 1.0); this.composer.addPass(this.bloom);
    this.grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uFade: { value: 1 }, uExposure: { value: 1.12 } }, vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: /* glsl */ `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uTime, uFade, uExposure;
vec3 filmic(vec3 x) { x *= .62; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main() { vec3 c = texture2D(tDiffuse, vUv).rgb * uExposure; vec2 q = vUv - .5; c *= 1. - dot(q, q) * .5; c = filmic(c); float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, 1.06);
  c = mix(c * vec3(.94, 1.0, 1.05), c * vec3(1.04, 1.0, .95), smoothstep(.12, .7, l)); c = pow(max(c, 0.), vec3(1. / 2.2)); c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.; gl_FragColor = vec4(c * uFade, 1.); }` });
    this.composer.addPass(this.grade);
  }
  use(scene: THREE.Scene, camera: THREE.Camera): void { this.pass.scene = scene; this.pass.camera = camera; }
  /** Smooth edges cost memory and time; on a slow machine they go last. */
  smooth(samples: number): void { for (const t of [this.composer.renderTarget1, this.composer.renderTarget2]) if (t.samples !== samples) { t.samples = samples; t.dispose(); } }
  size(w: number, h: number, dpr: number): void { this.renderer.setPixelRatio(1); const W = Math.round(w * dpr * this.scale), H = Math.round(h * dpr * this.scale); this.renderer.setSize(W, H, false); this.composer.setPixelRatio(1); this.composer.setSize(W, H); }
  render(dt: number): void { this.grade.uniforms.uTime.value = (this.grade.uniforms.uTime.value + dt) % 10; this.composer.render(dt); }
}
/** Soft light from all around: cool from below, warm from the sun's side. */
export function ambient(renderer: THREE.WebGLRenderer): THREE.Texture {
  const s = new THREE.Scene(), m = new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 d; void main() { vec3 n = normalize(d); vec3 c = mix(vec3(.05, .075, .085), vec3(.22, .29, .33), smoothstep(-.6, .9, n.y)); c += vec3(1.5, 1.15, .8) * pow(max(dot(n, normalize(vec3(-.3, .5, -.8))), 0.), 6.); c += vec3(.10, .30, .30) * pow(max(dot(n, normalize(vec3(.7, .1, .7))), 0.), 3.); gl_FragColor = vec4(c, 1.); }' });
  s.add(new THREE.Mesh(new THREE.SphereGeometry(5, 32, 16), m)); const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, 0.03).texture; p.dispose(); return t;
}
