// The sheet of water that hangs in an open gate. The only water in the game.
import * as THREE from 'three';
import { OPENING } from './gate-shape.ts';
import { shared } from './surface.ts';

export class Water {
  readonly mesh: THREE.Mesh;
  /** 0 closed and empty, 1 open and taut. */ readonly open = { value: 1 };
  readonly shine = { value: 1 };
  /** Kick it: a stone in a pond. Decays by itself. */ readonly stir = { value: 0 };
  readonly chord = { value: new THREE.Vector3(3, 5, 7) };
  constructor() {
    const g = new THREE.CircleGeometry(OPENING.r + 0.006, 96).translate(0, OPENING.y, 0);
    const m = new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: shared.uTime,
        uSun: shared.uSun,
        uSunColor: shared.uSunColor,
        uNight: shared.uNight,
        uOpen: this.open,
        uStir: this.stir,
        uShine: this.shine,
        uChord: this.chord,
      },
      vertexShader: /* glsl */ `
        varying vec2 vP; varying vec3 vW, vN, vX, vY;
        void main() {
          mat3 m = mat3(modelMatrix); vN = normalize(m * vec3(0., 0., 1.)); vX = normalize(m * vec3(1., 0., 0.)); vY = normalize(m * vec3(0., 1., 0.));
          vP = position.xy; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      // `wave`: standing waves, and the chord decides their figure. Towards the middle the figure fades, or it would end in a knot.
      // `line`: bright threads where the surface stands still. Nothing negative is ever raised to a power: that whites out the whole picture.
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying vec3 vW, vN, vX, vY; uniform vec3 uSun, uSunColor, uChord; uniform float uTime, uNight, uOpen, uStir, uShine;
        float wave(vec2 p) {
          vec2 c = p - vec2(0., ${OPENING.y}); float r = length(c), a = atan(c.y, c.x), t = uTime;
          float s = cos(r * 46. - t * 2.6) * exp(-r * 1.8) * .35;
          s += cos(r * (22. + uChord.x * 3.)) * cos(a * uChord.y) * cos(t * 1.7) * .34 * smoothstep(.01, .11, r);
          s += sin(c.x * (17. + uChord.z) + t * 1.1) * sin(c.y * (15. + uChord.x) - t * .9) * .28;
          s += (sin(c.x * 31. + t * 2.1 + sin(c.y * 19. + t)) + sin(c.y * 37. - t * 1.7 + sin(c.x * 23. - t * 1.3))) * .10;
          return s * (1. + uStir * 2.4) + uStir * sin(r * 70. - t * 14.) * exp(-r * 3.) * .8;
        }
        void main() {
          float e = .004, h = wave(vP), hx = wave(vP + vec2(e, 0.)) - h, hy = wave(vP + vec2(0., e)) - h, off = length(vP - vec2(0., ${OPENING.y}));
          vec3 V = normalize(cameraPosition - vW), side = dot(vN, V) < 0. ? -vN : vN, n = normalize(side - (vX * hx + vY * hy) / e * .034 * uShine);
          float edge = clamp(1. - dot(n, V), 0., 1.), f = .04 + .96 * edge * edge * edge * edge; vec3 R = reflect(-V, n);
          vec3 sky = mix(vec3(.02, .05, .055), vec3(.34, .52, .50), smoothstep(-.35, .8, R.y)) + uSunColor * pow(clamp(dot(R, uSun), 0., 1.), 60.) * 5.;
          float deep = smoothstep(.46, .0, off), still = 1. - smoothstep(.0, .16, abs(h + .05)), top = max(h, 0.);
          float line = still * still * still * .55 + top * top * top * top * .9;
          vec3 body = mix(vec3(.010, .050, .052), vec3(.050, .235, .215), deep * .9 + h * .16);
          body = mix(vec3(.004, .010, .012), body, uShine);
          vec3 thread = mix(vec3(.62, .95, .86), vec3(1., .80, .70), smoothstep(.1, .9, vP.y));
          vec3 c = mix(body, sky, f) + (thread * line * (.55 + uNight * .5) + vec3(.35, .80, .70) * deep * (.10 + .22 * uNight)) * uShine;
          float grow = smoothstep(1. - uOpen, 1. - uOpen + .12, 1. - off * 2.4);
          gl_FragColor = vec4(c * (1. + uStir * .8 * uShine), uOpen > .995 ? .97 : grow * .97);
        }`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.renderOrder = 6;
  }
  tick(dt: number): void {
    this.stir.value = Math.max(0, this.stir.value - dt * 0.7);
  }
}
