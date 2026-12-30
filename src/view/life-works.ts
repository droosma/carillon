// Our work on a planet: machines that turn, dig and lift, rovers and drones that carry things about, and the people who see to it all.
// Everything here belongs to a building, and is put where that building stands. On a silent planet nothing of it moves.
import type { Circle } from './landing.ts';
import * as THREE from 'three';
import type { BiomeId } from '../core/ids.ts';
import { skyTile } from './cosmos.ts';
import type { Diorama, Placed } from './diorama.ts';
import { actorOf, ON_WORLD, person, Piece, type Someone } from './figures.ts';
import { Glints, type Glint } from './lamps.ts';
import { Herd } from './life-herd.ts';
import { along, Floor, stand, swing, Walker, type Job, type Way } from './life-ground.ts';
import { dice, ease, look, outdoors, relief, rough, share, shed, shuttle, smooth, SPAN, Sparks, Steam, TAU, type Vent, type Weld } from './life.ts';
import type { Level } from './level.ts';
import { geometry, groundAt, has } from './models.ts';
import { hasMoves } from './moves.ts';
import { relief as hills, ROUND, SUNK } from './skin.ts';
import { shared, surfaceMaterial } from './surface.ts';

type P3 = [number, number, number];
/** One hexagon as the landscape has it: where it lies, and what stands on it. */
export interface Patch {
  plot: { q: number; r: number; seen: boolean; core: string; alive?: boolean; idle?: boolean };
  at: THREE.Matrix4;
  back: THREE.Matrix4;
  art: Diorama;
}
export interface Scene {
  patches: Patch[];
  /** The ground of the gate's own hexagon, when a battle has levelled it. */ level?: Level;
  biome: BiomeId;
  look: number;
  silent: boolean;
  home: boolean;
  /** The team stands by the gate: x, z and how wide. Nobody walks through there. */ stage: Circle[];
}

// ---- machines ---------------------------------------------------------------------------------------------------------------------------
/** Puts a part where it is at this moment, in the space of its building. */
type Drive = (o: THREE.Object3D, t: number, seed: number) => void;
interface Part {
  model: string;
  drive: Drive;
}
/** All dishes of a planet turn together, stop, and listen. */
const heading = (t: number): number => {
  const n = Math.floor(t / 17),
    from = rough(n - 1, 4) * TAU,
    to = rough(n, 4) * TAU;
  return from + swing(from, to) * smooth(0, 6.5, t - n * 17);
};
const dish = (model: string, y: number, own: number): Part => ({
  model,
  drive: (o, t) => {
    o.position.y = y;
    o.rotation.y = own + heading(t);
  },
});
const fan = (x: number, y: number, z: number, size: number, speed = 9): Part => ({
  model: 'part_fan',
  drive: (o, t, s) => {
    o.position.set(x, y, z);
    o.rotation.y = -t * speed + s;
    o.scale.setScalar(size);
  },
});
/** What the crane is doing: which way it points, and how far down its hook hangs. The same for its arm, its rope and its load. */
const lift = { turn: 0, drop: 0, yaw: 0, still: 0 },
  ROUND_TRIP = 24;
function crane(t: number): typeof lift {
  const k = (((t / ROUND_TRIP) % 1) + 1) % 1,
    over = smooth(0.02, 0.13, k) - smooth(0.8, 0.93, k),
    down = smooth(0.13, 0.22, k) - smooth(0.7, 0.78, k),
    low = smooth(0.93, 0.97, k) - smooth(0.985, 1, k);
  lift.turn = 0.93 - 0.6 * over;
  lift.drop = 0.045 + 0.071 * down + 0.05 * low;
  lift.yaw = 0.42 - 0.75 * over;
  lift.still = down;
  return lift;
}
/** From the foot of the crane to the wheel at its tip. */
const FOOT: P3 = [0.24, 0.006, -0.17],
  TIP: P3 = [-0.155, 0.35, 0.14];
const atTip = (o: THREE.Object3D, turn: number, down: number, t: number, loose: number): void => {
  const c = Math.cos(turn),
    n = Math.sin(turn),
    s = loose * 0.012;
  o.position.set(
    FOOT[0] + TIP[0] * c + TIP[2] * n + Math.sin(t * 1.9) * s,
    FOOT[1] + TIP[1] - down,
    FOOT[2] - TIP[0] * n + TIP[2] * c + Math.cos(t * 1.6) * s,
  );
};
/** Where the ore gets on the belt, and where it falls off. */
const BELT: [P3, P3] = [
  [-0.02, 0.05, 0.035],
  [0.182, 0.218, -0.075],
];
const onBelt = (i: number): Part => ({
  model: 'part_ore',
  drive: (o, t, s) => {
    const k = (t * 0.075 + i / 6 + s) % 1,
      up = Math.min(1, k / 0.88),
      fall = Math.max(0, k - 0.88) / 0.12,
      [a, b] = BELT;
    o.position.set(
      a[0] + (b[0] - a[0]) * up + fall * 0.05,
      a[1] + (b[1] - a[1]) * up + 0.018 - fall * fall * 0.03,
      a[2] + (b[2] - a[2]) * up - fall * 0.027,
    );
    o.rotation.set(i * 1.3 + fall * 2, i * 2.1, i);
    o.scale.setScalar(smooth(0, 0.05, k) * (1 - smooth(0.97, 1, k)) * (0.85 + 0.3 * rough(i, 2)));
  },
});
const PARTS: Record<string, Part[]> = {
  work_mast: [dish('part_dish_1', 0.4, -0.49), dish('part_dish_2', 0.305, 1.36), dish('part_dish_3', 0.235, -1.54), fan(0.2014, 0.13, 0.083, 0.0235)],
  work_garden: [
    fan(-0.062, 0.121, 0.284, 0.0255, 7),
    { model: 'part_gantry', drive: (o, t, s) => o.position.set(-0.062, 0.108, -0.172 + 0.29 * shuttle(t + s * 9, 21, 0.04)) },
  ],
  work_barn: [
    fan(-0.1262, 0.199, -0.0797, 0.0305, 8),
    {
      model: 'part_loader',
      drive: (o, t, s) => {
        const k = shuttle(t + s * 7, 13, 0.2) * 0.085;
        o.position.set(0.128 - 0.927 * k, 0.012 + 0.0006 * Math.sin(t * 23), 0.17 + 0.375 * k);
        o.rotation.y = 2.758;
      },
    },
  ],
  work_pit: [
    {
      model: 'part_drill',
      drive: (o, t, s) => {
        const k = ((((t + s * 5) / 7.5) % 1) + 1) % 1,
          down = smooth(0.06, 0.62, k) - smooth(0.68, 0.84, k);
        o.position.set(-0.1, 0.05 - 0.052 * down + (k > 0.1 && k < 0.66 ? 0.0009 * Math.sin(t * 57) : 0), 0);
        o.rotation.y = -t * 4.2 - (k < 0.66 ? smooth(0.05, 0.66, k) * 14 : 14);
      },
    },
    ...[0, 1, 2, 3, 4, 5].map(onBelt),
  ],
  work_dig: [{ model: 'part_carriage', drive: (o, t, s) => o.position.set(-0.09 + 0.125 * (shuttle(t + s * 8, 17, 0.06) * 2 - 1), 0.1065, 0.208) }],
  work_site: [
    {
      model: 'part_crane',
      drive: (o, t) => {
        o.position.set(...FOOT);
        o.rotation.y = crane(t).turn;
      },
    },
    {
      model: 'part_rope',
      drive: (o, t) => {
        const c = crane(t);
        atTip(o, c.turn, 0, t, 0);
        o.scale.y = c.drop;
      },
    },
    {
      model: 'part_plate',
      drive: (o, t) => {
        const c = crane(t);
        atTip(o, c.turn, c.drop, t, 1 - c.still);
        o.rotation.set(
          Math.sin(t * 1.6) * 0.05 * (1 - c.still),
          c.yaw + Math.sin(t * 0.8) * 0.12 * (1 - c.still),
          Math.sin(t * 1.9) * 0.06 * (1 - c.still),
        );
      },
    },
  ],
};
/** What comes out of a building, in its own space. */
const VENTS: Record<string, Vent[]> = {
  work_garden: [
    { at: [0.312, 0.19, -0.13], way: [0.05, 0.17, 0.02], color: '#eef4f4', life: 3.2, size: [0.008, 0.05], dense: 0.5, rest: 0.45 },
    { at: [0.315, 0.145, 0.066], way: [0.05, 0.13, 0.02], color: '#eef4f4', life: 2.8, size: [0.006, 0.04], dense: 0.42, rest: 0.6 },
  ],
  work_barn: [{ at: [-0.19, 0.05, -0.12], way: [-0.05, 0.05, -0.03], color: '#e6ecec', life: 2.4, size: [0.01, 0.045], dense: 0.4, rest: 0.6 }],
  work_pit: [
    { at: [-0.1, 0.05, 0], way: [0.05, 0.1, 0.03], color: '#b9a88e', life: 2.8, size: [0.018, 0.075], dense: 0.62, rest: 0.22 },
    { at: [0.2, 0.21, -0.085], way: [0.03, 0.03, 0.01], color: '#a89a86', life: 1.7, size: [0.01, 0.036], dense: 0.4 },
  ],
  work_dig: [{ at: [-0.07, 0.05, 0.03], way: [0.05, 0.12, 0.02], color: '#c9b99c', life: 4.2, size: [0.02, 0.085], dense: 0.34, rest: 0.4 }],
  work_site: [{ at: [0.095, 0.19, 0.05], way: [0.03, 0.15, 0.02], color: '#cfd6dc', life: 2.6, size: [0.006, 0.045], dense: 0.42, rest: 0.35 }],
};
/** Signal lights, and light that swells and fades. The day dims them, but for the ones that warn. */
const SIGNS: Record<string, Glint[]> = {
  work_mast: [
    { at: [0, 0.613, 0], color: '#ff4a30', size: 0.05, beat: 'blink', day: 1 },
    { at: [-0.17, 0.053, 0.0635], color: '#5fe0d2', size: 0.022, beat: 'fire', day: 0.3 },
  ],
  work_barn: [{ at: [-0.0582, 0.273, -0.1208], color: '#ff5a36', size: 0.045, beat: 'blink', day: 1 }],
  work_pit: [
    { at: [-0.1, 0.395, 0], color: '#ff9b3a', size: 0.045, beat: 'blink', day: 1 },
    { at: [-0.1, 0.05, 0], color: '#5fe0d2', size: 0.085, beat: 'pulse', day: 0.22, soft: true },
  ],
  work_dig: [{ at: [-0.05, 0.13, 0.05], color: '#5fe0d2', size: 0.12, beat: 'pulse', day: 0.2, soft: true }],
  work_table: [{ at: [0, 0.058, 0], color: '#ffd9a0', size: 0.07, beat: 'pulse', day: 0.35, soft: true }],
  work_garden: [{ at: [-0.062, 0.113, 0.355], color: '#dcebff', size: 0.03, beat: 'steady', day: 0.3 }],
  work_field_lab: [{ at: [0.205, 0.25, -0.03], color: '#ffd27a', size: 0.075, beat: 'pulse', day: 1, soft: true }],
  work_site: [{ at: [0.24, 0.075, -0.12], color: '#ff9b3a', size: 0.04, beat: 'blink', day: 1 }],
  // one post hands it on to the next
  work_hedge: [-41, -24.6, -8.2, 8.2, 24.6, 41].map((d, i): Glint => {
    const a = (d * Math.PI) / 180,
      h = [0.19, 0.225, 0.255, 0.255, 0.225, 0.19][i];
    return {
      at: [Math.sin(a) * 0.572, 0.006 + h * 0.78, 0.5 - Math.cos(a) * 0.572],
      color: '#9f84ff',
      size: 0.05,
      beat: 'pulse',
      phase: 1 - i * 0.11,
      day: 0.4,
      soft: true,
    };
  }),
};
const WELDS: Record<string, Weld[]> = {
  work_site: [{ at: [0.095, 0.185, 0.06], way: [-0.2, 0.35, 0.9], reach: 0.16, floor: 0.17, busy: 0.62, every: 4.2 }],
};

/** Something to do near a building: where in its own space, which way to look (0 is to the front), and what. */
type Task = [
  x: number,
  z: number,
  turn: number,
  act: string,
  seconds: number,
  more?: Partial<Job> & { /** Stays there and never walks. */ stays?: boolean },
];
const BACK = Math.PI;
const TASKS: Record<string, Task[]> = {
  work_garden: [
    [-0.03, 0.4, BACK + 0.2, 'use', 7],
    [0.31, 0.15, BACK, 'use', 8],
    [0.2, 0.3, BACK, 'gather', 9],
    [0.05, 0.36, 2.6, 'arms', 6],
  ],
  work_barn: [
    [0.27, 0.3, -2.2, 'gather', 8],
    [-0.15, 0.3, BACK, 'use', 6],
    [0.02, 0.27, 1.9, 'talk', 6, { talk: true }],
    [-0.3, 0.13, -1.2, 'use', 6],
  ],
  work_mast: [
    [-0.17, 0.125, BACK, 'use', 12],
    [0.02, 0.27, BACK, 'fix', 11, { tool: 'welder' }],
    [0.2, 0.22, BACK, 'use', 6],
    [-0.08, 0.26, 2.7, 'lantern', 8, { tool: 'scanner' }],
  ],
  work_dig: [
    [-0.02, 0.1, 2.6, 'fix', 60, { stays: true, up: 0.012 }],
    [0.1, 0.3, -2.2, 'gather', 10],
    [-0.2, 0.31, 2.5, 'lantern', 9, { tool: 'scanner' }],
    [0.24, 0.13, BACK, 'use', 8],
  ],
  work_pit: [
    [0.215, 0.215, BACK, 'gather', 10],
    [0.03, 0.18, -2.3, 'use', 9],
    [-0.2, 0.25, 2.6, 'arms', 7],
    [0.09, 0.3, BACK, 'fix', 11, { tool: 'welder' }],
  ],
  work_table: [
    [0.119, 0.024, -1.77, 'sit_talk', 40, { stays: true, talk: true, up: 0.024 }],
    [-0.119, 0.024, 1.77, 'sit', 40, { stays: true, up: 0.024 }],
    [0.03, 0.34, BACK, 'arms', 14],
    [-0.05, 0.36, 0.4, 'talk', 9, { talk: true }],
  ],
  work_hedge: [
    [0.18, 0.075, 2.7, 'use', 12],
    [-0.1, 0.04, -2.9, 'lantern', 9, { tool: 'scanner' }],
  ],
  work_field_lab: [
    [-0.12, 0.21, BACK, 'lantern', 12, { tool: 'scanner' }],
    [0.12, 0.22, BACK + 0.2, 'use', 9],
    [0.3, 0.1, -2.2, 'gather', 8],
  ],
  work_site: [
    [0.095, 0.155, BACK, 'aim', 26, { tool: 'welder' }],
    [-0.09, 0.31, BACK, 'gather', 9],
    [0.19, 0.01, 2.2, 'use', 9],
    [-0.2, 0.2, 2.2, 'arms', 7],
    [0.32, 0.16, -2.7, 'gather', 8],
  ],
};
/** Who gets people first when there are not enough of them. */
const WANTED = ['work_site', 'work_dig', 'work_pit', 'work_field_lab', 'work_mast', 'work_barn', 'work_table', 'work_garden', 'work_hedge'];
/** How many people a building has. */
const CREW: Record<string, number> = {
  work_garden: 1,
  work_barn: 1,
  work_mast: 1,
  work_dig: 2,
  work_pit: 2,
  work_table: 3,
  work_hedge: 1,
  work_field_lab: 1,
  work_site: 2,
};

// ---- Earth ----------------------------------------------------------------------------------------------------------------------------------
/** What the landscape leaves to us on Earth, because part of it moves. */
export const OURS_AT_HOME = new Set(['dish_1', 'dish_2', 'shaft_works']);
/** The part of it that moves, and how. The telescopes follow one another round the sky; the lift goes up and down. */
const AT_HOME: Record<string, { in: (x: number, y: number, z: number) => boolean; drive: Drive }> = {
  dish_1: {
    in: (_x, y) => y > 0.0345,
    drive: (o, t) => {
      o.rotation.y = 0.55 * Math.sin(t * 0.045) + 0.25 * Math.sin(t * 0.021 + 1);
    },
  },
  dish_2: {
    in: (_x, y) => y > 0.0745,
    drive: (o, t) => {
      o.rotation.y = 0.55 * Math.sin(t * 0.045 - 0.25) + 0.25 * Math.sin(t * 0.021 + 0.9);
    },
  },
  shaft_works: {
    in: (x, y, z) => {
      const c = Math.cos(-0.8378),
        n = Math.sin(-0.8378),
        a = x - 0.3233,
        b = z + 0.2911;
      return y > -0.048 && y < 0.037 && Math.abs(a * c - b * n) < 0.0387 && Math.abs(a * n + b * c) < 0.0387;
    },
    drive: (o, t) => {
      o.position.y = -0.218 + 0.335 * shuttle(t, 44, 0.2);
    },
  },
};
const HOME_SIGNS: Record<string, Glint[]> = {
  headframe: [{ at: [0, 0.43, 0.045], color: '#ff5a3a', size: 0.045, beat: 'blink', day: 1 }],
  site_block_1: [{ at: [0.05, 0.16, -0.045], color: '#ff5a3a', size: 0.034, beat: 'blink', day: 1 }],
  site_truck: [{ at: [0, 0.078, 0.052], color: '#ff9a3c', size: 0.024, beat: 'blink', day: 1 }],
};
const HOME_VENTS: Record<string, Vent[]> = {
  site_block_2: [{ at: [0.118, 0.035, -0.055], way: [0.03, 0.12, 0.02], color: '#eef4f4', life: 3, size: [0.008, 0.045], dense: 0.5, rest: 0.3 }],
  headframe: [{ at: [0.05, 0.06, -0.2], way: [0.04, 0.12, 0.02], color: '#e8e4dc', life: 3.4, size: [0.007, 0.045], dense: 0.4, rest: 0.4 }],
};

// ---- people without a name ------------------------------------------------------------------------------------------------------------
const SKIN = ['#e6b899', '#d9a27c', '#c68a63', '#a8714a', '#7a4e34', '#5a3a28', '#ecc3a2'],
  HAIR = ['#2a211c', '#1c1512', '#4a3524', '#7a5a3a', '#8a7a6a', '#a9a49a', '#6b3d26'];
/** What people at work wear: quiet colours, with something on it that one sees from far away. */
const WORN: [coat: string, trim: string][] = [
  ['#8c948f', '#e0762f'],
  ['#5f6f7a', '#e8c04a'],
  ['#8f8468', '#e0762f'],
  ['#56655c', '#e8c04a'],
  ['#6d6470', '#d9dbd6'],
  ['#a59a84', '#e0762f'],
  ['#4f5d68', '#d9dbd6'],
];
/** Somebody who works for us, made up from a number. The same number is always the same person. */
export function nameless(n: number, kind = 'staff'): Someone & { they: 'she' | 'he' } {
  const r = dice(n * 7 + 3),
    [coat, trim] = WORN[Math.floor(r() * WORN.length)],
    they = r() < 0.5 ? 'she' : 'he',
    at = <T>(list: T[]): T => list[Math.floor(r() * list.length)];
  return {
    id: `${kind}${n}`,
    role: 'staff' as Someone['role'],
    they,
    look: { skin: at(SKIN), hair: at(HAIR), coat, trim, head: r(), style: Math.floor(r() * 10), extra: '' },
  };
}
/** The same people in the open: a hood, a mask and a hat instead of a face. */
export function worker(n: number): THREE.Group {
  const c = nameless(n, 'hand'),
    s = c.they === 'he' ? 'm' : 'f',
    names = [`suit_staff_${s}`, `head_work_${s}`];
  if (!hasMoves() || !names.every(has)) return person(c);
  return actorOf(
    names,
    {
      1: c.look.skin,
      2: c.look.hair,
      3: c.look.coat,
      4: c.look.trim,
      6: '#5a3a22',
      7: new THREE.Color(c.look.coat).lerp(new THREE.Color('#31373c'), 0.6),
    },
    c.id,
  );
}
/** What people carry about: a crate, in metres, held in front of them. */
export function burden(model = 'part_crate', wide = 0.42): THREE.Mesh | null {
  if (!has(model)) return null;
  const m = new THREE.Mesh(geometry(model), box()),
    k = wide / 0.064;
  m.scale.setScalar(k);
  m.position.set(0, 0.98, 0.42);
  m.castShadow = true;
  return m;
}
let boxes: THREE.Material | null = null;
const box = (): THREE.Material => (boxes ??= surfaceMaterial({ wind: 0 }));

// ---- dust behind a wheel ----------------------------------------------------------------------------------------------------------------
/** Puffs that stay where they were made, and thin out. */
class Trail {
  readonly mesh: THREE.Mesh;
  private readonly born: THREE.InstancedBufferAttribute;
  private n = 0;
  private readonly many: number;
  readonly color = { value: new THREE.Color('#c9b48c') };
  constructor(many = 72) {
    this.many = many;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.born = new THREE.InstancedBufferAttribute(new Float32Array(many * 4).fill(-99), 4);
    this.born.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aBorn', this.born);
    g.instanceCount = many;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: { uTime: shared.uTime, uNight: shared.uNight, uSunColor: shared.uSunColor, uColor: this.color, uTile: skyTile },
        vertexShader: /* glsl */ `
          attribute vec4 aBorn; varying vec2 vP; varying float vA, vOwn; uniform float uTime;
          void main() {
            vP = position.xy; vOwn = aBorn.w; float t = (uTime - aBorn.w) / 2.6;
            vA = t < 0. || t > 1. ? 0. : (1. - t) * (1. - t) * smoothstep(0., .08, t) * .75;
            vec4 v = modelViewMatrix * vec4(aBorn.xyz + vec3(.03, .035, .012) * t, 1.);
            v.xy += position.xy * mix(.012, .055, sqrt(max(t, 0.)));
            gl_Position = vA > 0. ? projectionMatrix * v : vec4(2., 2., 2., 1.);
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; varying float vA, vOwn; uniform vec3 uColor, uSunColor; uniform float uNight; uniform sampler2D uTile;
          void main() {
            float d = dot(vP, vP); if (d > 1.) discard;
            float a = vA * (1. - d) * smoothstep(.34, .72, texture2D(uTile, vP * .13 + vOwn * 3.7).g + .15 * (1. - d));
            gl_FragColor = vec4(uColor * (uSunColor * .46 + vec3(.11, .14, .17) * (1. - uNight * .72)) * a, a);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
  }
  puff(x: number, y: number, z: number): void {
    this.born.setXYZW(this.n, x, y, z, shared.uTime.value);
    this.n = (this.n + 1) % this.many;
    this.born.needsUpdate = true;
  }
  clear(): void {
    (this.born.array as Float32Array).fill(-99);
    this.born.needsUpdate = true;
  }
}

// ---- what drives and what flies -----------------------------------------------------------------------------------------------------------
/** Where the wheels of a rover are, seen from above. */
const WHEELS: [number, number][] = [
    [1, 0.05],
    [1, 0],
    [1, -0.05],
    [-1, 0.05],
    [-1, 0],
    [-1, -0.05],
  ],
  RIM = 0.0185,
  AXLE = 0.043;
/** Where vehicles stop: x, z and height. */
interface Yard {
  x: number;
  z: number;
  y: number;
}
interface Rover {
  body: THREE.Group;
  crate: THREE.Mesh;
  wheels: THREE.Mesh[];
  ways: Way[];
  /** Which way it takes now, and in which direction. */ leg: number;
  far: number;
  speed: number;
  face: number;
  wait: number;
  full: boolean;
  lamp: number[];
  dust: number;
  roll: number;
}
interface Drone {
  body: THREE.Group;
  crate: THREE.Mesh;
  left: THREE.Mesh;
  rotors: THREE.Mesh[];
  stops: Yard[];
  leg: number;
  t: number;
  lamp: number;
  tilt: number;
  was: number;
  face: number;
  /** The size of what it left behind. */ rests: number;
}
/** How high a drone flies over the land: over nearly everything that stands there. */
const HIGH = 0.95;

const metal = outdoors(surfaceMaterial({ states: true, wind: 0 })),
  painted = outdoors(surfaceMaterial({ wind: 0 }));
/** Many of one model that can all be moved. */
function crowd(model: string, n: number, mute: number, src = geometry(model)): THREE.InstancedMesh {
  const g = new THREE.BufferGeometry(),
    state = new Float32Array(n * 4);
  g.setIndex(src.index);
  for (const k of Object.keys(src.attributes)) g.setAttribute(k, src.attributes[k]);
  for (let i = 0; i < n; i++) state.set([mute, 0, 0, -99], i * 4);
  g.setAttribute('aState', new THREE.InstancedBufferAttribute(state, 4));
  g.name = model;
  const m = new THREE.InstancedMesh(g, metal, n);
  m.castShadow = m.receiveShadow = true;
  m.frustumCulled = false;
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return m;
}
const solid = (model: string): THREE.Mesh => {
  const m = new THREE.Mesh(geometry(model), painted);
  m.castShadow = m.receiveShadow = true;
  return m;
};

// ---- the ground they go over ----------------------------------------------------------------------------------------------------------------
/** What a model puts on the ground. Worked out once for every model. */
interface Print {
  /** Corners that somebody could walk into. */ solid: Float32Array;
  /** Triangles that are too large to be judged by their corners. */ large: Float32Array;
  /** Triangles one can walk on. */ ground: Float32Array;
}
const prints = new Map<string, Print>();
function print(model: string): Print {
  const had = prints.get(model);
  if (had) return had;
  const g = geometry(model),
    p = g.getAttribute('position'),
    more = g.getAttribute('aMore'),
    n = g.getAttribute('normal'),
    idx = g.index!,
    solid: number[] = [],
    large: number[] = [],
    ground: number[] = [],
    plateau = model.startsWith('land_high'),
    earth = /^(work|land)_/.test(model);
  const isGround = (i: number) => (plateau ? n.getY(i) > 0.5 : earth && Math.round(more.getZ(i) * 255) === 1 && n.getY(i) > 0.35);
  for (let i = 0; i < p.count; i++) if (!isGround(i) && p.getY(i) > 0.012) solid.push(p.getX(i), p.getY(i), p.getZ(i));
  for (let i = 0; i < idx.count; i += 3) {
    const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)],
      far = (a: number, b: number) => Math.hypot(p.getX(a) - p.getX(b), p.getZ(a) - p.getZ(b)) > 0.045,
      to = t.every(isGround) ? ground : far(t[0], t[1]) || far(t[1], t[2]) || far(t[2], t[0]) ? large : null;
    if (to) for (const k of t) to.push(p.getX(k), p.getY(k), p.getZ(k));
  }
  const out = { solid: new Float32Array(solid), large: new Float32Array(large), ground: new Float32Array(ground) };
  prints.set(model, out);
  return out;
}
const m4 = new THREE.Matrix4(),
  v = new THREE.Vector3(),
  a3 = new THREE.Vector3(),
  b3 = new THREE.Vector3(),
  c3 = new THREE.Vector3(),
  o3 = new THREE.Object3D();
const placing = (p: Placed, base: THREE.Matrix4): THREE.Matrix4 => {
  o3.position.set(p.x, p.y, p.z);
  o3.rotation.set(p.rx ?? 0, p.ry, 0);
  o3.scale.setScalar(p.s);
  o3.updateMatrix();
  return m4.multiplyMatrices(base, o3.matrix);
};
/** Where a vertical line through x, z meets the plane of a hexagon, in the space of that hexagon. */
export function under(back: THREE.Matrix4, x: number, z: number, out: THREE.Vector3): THREE.Vector3 {
  const e = back.elements;
  return out.set(x, -(e[1] * x + e[9] * z + e[13]) / e[5], z).applyMatrix4(back);
}
/** Heights of the whole landscape, and what stands in the way on it. */
export function layFloor(s: Scene, reach = 4.3): Floor {
  const f = new Floor(s.home ? 1 : SPAN, s.home ? 0.02 : 0.05, -9),
    { n, high, shut } = f;
  if (s.home) reach = 0.95;
  for (const p of s.patches) {
    const cx = p.at.elements[12],
      cz = p.at.elements[14],
      t = p.art.tile,
      c = Math.cos(t.ry),
      q = Math.sin(t.ry),
      i0 = f.index(cx - 0.92, cz - 0.92),
      i1 = f.index(cx + 0.92, cz + 0.92);
    for (let k = Math.floor(i0 / n); k <= Math.floor(i1 / n); k++)
      for (let i = i0 % n; i <= i1 % n; i++) {
        const x = i * f.cell - f.half,
          z = k * f.cell - f.half;
        under(p.back, x, z, v);
        if (Math.max(Math.abs(v.x), Math.abs(v.x) * 0.5 + Math.abs(v.z) * 0.866) > 0.79) continue;
        const up = s.level && p === s.patches[0] ? s.level.at(v.x, v.z) : groundAt(t.model, v.x * c - v.z * q, v.x * q + v.z * c),
          y = v.setY(up).applyMatrix4(p.at).y,
          at = k * n + i;
        if (y > high[at]) high[at] = y;
      }
  }
  for (let i = 0; i < high.length; i++)
    if (high[i] < -8) {
      const x = f.x(i),
        z = f.z(i),
        d = Math.hypot(x, z),
        a = Math.min(1.2, d / ROUND);
      high[i] = s.home ? -0.3 : (Math.cos(a) - 1) * ROUND + Math.cos(a) * (hills(x, z, s.look) - SUNK);
      shut[i] = 1;
      f.gap[i] = 2;
    } else if (Math.hypot(f.x(i), f.z(i)) > reach) shut[i] = 1;
  if (!s.home) f.close();
  for (const p of s.patches) {
    if (!p.plot.seen && p !== s.patches[0]) continue;
    const all = (p === s.patches[0] ? [...p.art.props, p.art.gate, ...(p.art.blade ? [p.art.blade] : [])] : p.art.props).filter(q => has(q.model));
    for (const prop of all) {
      const { ground } = print(prop.model);
      if (!ground.length) continue;
      placing(prop, p.at);
      lay(f, ground, m4, (at, y) => {
        if (y > high[at]) high[at] = y;
      });
    }
    for (const prop of all) {
      const { solid, large } = print(prop.model);
      placing(prop, p.at);
      lay(f, large, m4, (at, y) => {
        if (y - high[at] > 0.02 && y - high[at] < 0.15) shut[at] = 1;
      });
      for (let i = 0; i < solid.length; i += 3) {
        v.fromArray(solid, i).applyMatrix4(m4);
        const at = f.index(v.x, v.z),
          up = v.y - high[at];
        if (up > 0.02 && up < 0.15) shut[at] = 1;
      }
    }
  }
  for (const [x, z, r] of s.stage) f.block(x, z, r);
  f.settle();
  return f;
}
/** Go over triangles, nine numbers each: every square below one is told how high it is there. */
function lay(f: Floor, list: Float32Array, m: THREE.Matrix4, tell: (at: number, y: number) => void): void {
  for (let n = 0; n < list.length; n += 9) {
    const a = a3.fromArray(list, n).applyMatrix4(m),
      b = b3.fromArray(list, n + 3).applyMatrix4(m),
      c = c3.fromArray(list, n + 6).applyMatrix4(m),
      area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
    if (Math.abs(area) < 1e-9) continue;
    const i0 = f.index(Math.min(a.x, b.x, c.x), Math.min(a.z, b.z, c.z)),
      i1 = f.index(Math.max(a.x, b.x, c.x), Math.max(a.z, b.z, c.z));
    for (let k = Math.floor(i0 / f.n); k <= Math.floor(i1 / f.n); k++)
      for (let i = i0 % f.n; i <= i1 % f.n; i++) {
        const x = i * f.cell - f.half,
          z = k * f.cell - f.half,
          u = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / area,
          w = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / area;
        if (u >= -0.02 && w >= -0.02 && u + w <= 1.02) tell(k * f.n + i, a.y + (b.y - a.y) * u + (c.y - a.y) * w);
      }
  }
}

/** Something we have built: which, where, how large, and a number of its own. */
interface Building {
  idle?: boolean;
  name: string;
  base: THREE.Matrix4;
  size: number;
  seed: number;
}

// ---- all of it, for one landscape -------------------------------------------------------------------------------------------------------------
export class Works {
  readonly group = new THREE.Group();
  floor: Floor | null = null;
  private readonly glints = new Glints();
  private readonly steam = new Steam();
  private readonly sparks = new Sparks();
  private readonly trail = new Trail();
  private readonly movers = new THREE.Group();
  private readonly herd = new Herd();
  /** Whoever animals run away from. */ private foes: { x: number; z: number }[] = [];
  private parts: { mesh: THREE.InstancedMesh; i: number; base: THREE.Matrix4; seed: number; drive: Drive }[] = [];
  private crowds: THREE.InstancedMesh[] = [];
  private folk: Walker[] = [];
  private rovers: Rover[] = [];
  private drones: Drone[] = [];
  private silent = false;
  private readonly o = new THREE.Object3D();
  private readonly m = new THREE.Matrix4();
  private torches: number[] = [];
  private readonly spot = { x: 0, z: 0, face: 0 };
  constructor() {
    this.group.add(this.movers, this.herd.group, this.steam.mesh, this.trail.mesh, this.sparks.mesh, this.glints.mesh);
    this.glints.mesh.onBeforeRender = look;
  }

  /** Another landscape, or something has been built. */
  set(s: Scene, soil: string): void {
    this.clear();
    this.silent = s.silent;
    const floor = (this.floor = layFloor(s));
    if (!s.home) this.picture(floor);
    this.trail.color.value.set(soil).lerp(new THREE.Color('#d9c9ae'), 0.35);
    const mine = this.buildings(s),
      vents: Vent[] = [],
      welds: Weld[] = [];
    this.machines(mine, s.silent);
    if (!s.silent) for (const b of mine) if (!b.idle) this.outfit(b, vents, welds);
    const post = s.silent || s.home ? undefined : s.patches[0].art.props.find(p => p.model === 'way_station');
    if (post) this.outpost(post, s, vents);
    if (s.home) this.site(s, vents, welds);
    this.steam.set(vents);
    this.sparks.set(welds);
    this.place(shared.uTime.value);
    if (s.silent) return;
    const homes = s.patches.flatMap(p => (p.plot.alive ? [new THREE.Vector3().setFromMatrixPosition(p.at)] : []));
    this.herd.set(s.home ? null : s.biome, floor, s.look, s.stage, homes.map(h => [h.x, h.z]));
    const yards = mine.map(b => this.yard(b.base, b.name, floor));
    this.people(s, floor, mine, post);
    this.vehicles(
      s,
      floor,
      mine.map((b, i) => ({ name: b.name, yard: yards[i] })),
    );
    this.foes = [...this.folk, ...this.rovers.map(r => r.body.position)];
  }
  /** Everything we have built here, and where it stands. */
  private buildings(s: Scene): Building[] {
    const out: Building[] = [];
    for (const p of s.patches) {
      const prop = p.plot.seen && PARTS_OR_PEOPLE.has(p.plot.core) ? p.art.props.find(q => q.model === p.plot.core) : undefined;
      if (prop)
        out.push({ name: prop.model, base: placing(prop, p.at).clone(), size: prop.s, seed: rough(p.plot.q * 7 + p.plot.r * 13, s.look % 50), idle: p.plot.idle });
    }
    return out;
  }
  /** The parts that move: all of one kind are drawn together. */
  private machines(mine: Building[], silent: boolean): void {
    const all = mine.flatMap(b => (PARTS[b.name] ?? []).filter(p => has(p.model)).map(p => ({ ...p, b })));
    for (const model of new Set(all.map(p => p.model))) {
      const same = all.filter(p => p.model === model),
        mesh = crowd(model, same.length, silent ? 1 : 0);
      same.forEach(({ drive, b }, i) => this.parts.push({ mesh, i, base: b.base, seed: b.seed, drive }));
      this.crowds.push(mesh);
      this.movers.add(mesh);
    }
  }
  /** What a building breathes out, what blinks on it, and who welds there. */
  private outfit({ name, base, size }: Building, vents: Vent[], welds: Weld[]): void {
    for (const e of VENTS[name] ?? []) vents.push({ ...e, at: put(e.at, base), way: turned(e.way, base) });
    for (const e of SIGNS[name] ?? []) this.glints.add({ ...e, at: put(e.at, base), size: e.size * size });
    for (const e of WELDS[name] ?? []) {
      welds.push({ ...e, at: put(e.at, base), way: turned(e.way, base) });
      this.torches.push(this.glints.add({ at: put(e.at, base), color: '#bfe0ff', size: 0.075, day: 1 }));
    }
  }
  /** The gate opens: whatever lives there makes off. */
  startle(): void {
    this.herd.startle();
  }
  /** Our own site on Earth: what turns there, what blinks, and fog that runs off the platform of the gate. */
  private site(s: Scene, vents: Vent[], welds: Weld[]): void {
    const { art, at } = s.patches[0],
      g = art.gate;
    for (const [model, { in: test, drive }] of Object.entries(AT_HOME)) {
      const all = art.props.filter(p => p.model === model);
      if (!all.length || !has(model)) continue;
      const [still, part] = share(geometry(model), [test]),
        a = crowd(model, all.length, 0, still),
        b = crowd(model, all.length, 0, part);
      all.forEach((p, i) => {
        const base = placing(p, at).clone();
        a.setMatrixAt(i, base);
        this.parts.push({ mesh: b, i, base, seed: i, drive });
      });
      this.crowds.push(a, b);
      this.movers.add(a, b);
    }
    for (const p of art.props) {
      const base = placing(p, at).clone();
      for (const e of HOME_SIGNS[p.model] ?? []) this.glints.add({ ...e, at: put(e.at, base) });
      for (const e of HOME_VENTS[p.model] ?? []) vents.push({ ...e, at: put(e.at, base), way: turned(e.way, base) });
    }
    for (const x of [-0.09, 0, 0.09])
      vents.push({
        at: [g.x + x, g.y + 0.008, g.z + 0.04],
        way: [x * 0.8, -0.02, 0.17],
        color: '#c9f7ef',
        life: 3.6 + x * 5,
        size: [0.014, 0.06],
        dense: 0.42,
        shine: 0.22,
      });
    welds.push({ at: [0.292, g.y + 0.01, 0.1], way: [-0.6, 0.5, 0.5], reach: 0.1, floor: 0.03, busy: 0.5, every: 5.2 });
    this.torches.push(this.glints.add({ at: [0.292, g.y + 0.012, 0.1], color: '#bfe0ff', size: 0.05, day: 1 }));
  }
  /** The heights, as a picture for the mist to lie on. */
  private picture(f: Floor): void {
    const had = relief.uLand.value,
      data = had && had.image.width === f.n ? (had.image.data as Uint16Array) : new Uint16Array(f.n * f.n);
    for (let i = 0; i < data.length; i++)
      data[i] = THREE.DataUtils.toHalfFloat(f.gap[i] === 2 ? 1 : Math.hypot(f.x(i), f.high[i] + ROUND, f.z(i)) - ROUND); // no mist beyond the edge
    if (had?.image.data === data) {
      had.needsUpdate = true;
      return;
    }
    had?.dispose();
    const t = new THREE.DataTexture(data, f.n, f.n, THREE.RedFormat, THREE.HalfFloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    relief.uLand.value = t;
  }
  /** A place beside a building where a vehicle can stop. */
  private yard(base: THREE.Matrix4, name: string, floor: Floor): Yard | null {
    for (const [x, z] of [
      [0.08, 0.46],
      [-0.15, 0.46],
      [0.42, 0.24],
      [-0.42, 0.24],
      [0.46, 0],
      [-0.46, 0],
      [0.3, -0.44],
      [-0.3, -0.44],
    ]) {
      v.set(x, 0, name === 'work_hedge' ? z - 0.14 : z).applyMatrix4(base);
      if (Math.hypot(v.x, v.z) < 4 && floor.room(v.x, v.z) > 0.055) return { x: v.x, z: v.z, y: floor.y(v.x, v.z) };
    }
    return null;
  }

  /** The module beside the gate: a light on its highest point, and what it breathes out. */
  private outpost(p: Placed, s: Scene, vents: Vent[]): void {
    const at = placing(p, s.patches[0].at),
      g = geometry(p.model).getAttribute('position');
    let top = 0;
    for (let i = 0; i < g.count; i++) if (g.getY(i) > g.getY(top)) top = i;
    v.fromBufferAttribute(g, top).applyMatrix4(at);
    this.glints.add({ at: [v.x, v.y + 0.004, v.z], color: '#ff5a36', size: 0.045, beat: 'blink', day: 1 });
    vents.push({
      at: [v.x + 0.05, v.y - 0.12, v.z],
      way: [0.05, 0.13, 0.02],
      color: '#eef4f4',
      life: 3,
      size: [0.007, 0.045],
      dense: 0.42,
      rest: 0.45,
    });
  }
  private people(s: Scene, floor: Floor, mine: Building[], post?: Placed): void {
    const origin = new THREE.Vector3(),
      size = s.home ? 0.074 : ON_WORLD,
      most = ease.lean ? 3 : 9,
      r = dice(s.look + 17),
      turnOf = (b: THREE.Matrix4) => Math.atan2(b.elements[8], b.elements[10]);
    const jobs = mine.map(b =>
      (b.idle ? [] : TASKS[b.name] ?? []).map(([x, z, turn, act, seconds, more]): Job & { stays?: boolean } => {
        v.set(x, 0, z).applyMatrix4(b.base);
        return { x: v.x, z: v.z, face: turn + turnOf(b.base), act, seconds, ...more };
      }),
    );
    const open = (j: Job, me?: Walker) =>
      floor.room(j.x, j.z) > 0.01 && !this.folk.some(w => w !== me && w.job && Math.hypot(w.job.x - j.x, w.job.z - j.z) < 0.07);
    const order = mine.map((_, i) => i).sort((a, b) => WANTED.indexOf(mine[a].name) - WANTED.indexOf(mine[b].name)); // where there is most to see comes first
    let n = 0;
    const add = (first: Job, next: (w: Walker) => Job | null) => {
      const who = (s.look * 3 + n * 7 + 1) % 91,
        w = new Walker(new Piece(`hand${who}`, worker(who), size), floor, origin, next, { round: !s.home, crate: burden() });
      w.begin(first, r() * 0.8);
      w.pace = 1 + r() * 0.35;
      this.movers.add(w.root);
      this.folk.push(w);
      n++;
    };
    order.forEach(i => {
      const b = mine[i],
        list = jobs[i],
        fixed = list.filter(j => j.stays),
        free = list.filter(j => !j.stays && open(j));
      let left = CREW[b.name] ?? 1;
      for (const j of fixed)
        if (left > 0 && n < most) {
          add(j, () => j);
          left--;
        }
      while (left-- > 0 && n < most && free.length) {
        let at = Math.floor(r() * free.length);
        const home = free,
          near = mine.map((_, k) => k).filter(k => k !== i && Math.hypot(jobs[k][0]?.x - free[0].x, jobs[k][0]?.z - free[0].z) < 2.1);
        // mostly round their own building, and now and then something has to go to the next one
        add(home[at], w => {
          if (near.length && r() < 0.22) {
            const other = jobs[near[Math.floor(r() * near.length)]].filter(j => !j.stays && open(j, w));
            if (other.length) return { ...other[Math.floor(r() * other.length)], load: r() < 0.7 };
          }
          for (let k = 0; k < 6; k++) {
            at = (at + 1 + Math.floor(r() * (home.length - 1))) % home.length;
            if (open(home[at], w)) break;
          }
          return { ...home[at], seconds: home[at].seconds * (0.7 + r() * 0.8), load: r() < 0.25 };
        });
      }
    });
    // one of us lives in the outpost, and is hardly ever inside
    if (post) {
      const list = [0, 1, 2, 3, 4, 5, 6, 7]
        .map((i): Job => {
          const a = post.ry + (i * TAU) / 8,
            x = post.x + Math.sin(a) * 0.25,
            z = post.z + Math.cos(a) * 0.25;
          return { x, z, face: a + BACK * (i % 3 ? 1 : 0), act: ['use', 'arms', 'gather', 'lantern'][i % 4], seconds: 8 + r() * 8 };
        })
        .filter(j => floor.room(j.x, j.z) > 0.03);
      if (list.length) {
        let i = Math.floor(r() * list.length);
        add(list[i], () => list[(i = (i + 1 + Math.floor(r() * 2)) % list.length)]);
      }
    }
    if (s.home) this.earth(floor, add, r);
  }
  /** On Earth: a few people on the plateau, and some at the bottom of the shaft. */
  private earth(floor: Floor, add: (first: Job, next: (w: Walker) => Job | null) => void, r: () => number): void {
    const top: Job[] = [
      [-0.36, 0.42, 0.5, 'talk'],
      [0.42, 0.4, -2.4, 'use'],
      [0.52, 0.12, -0.9, 'arms'],
      [-0.52, -0.02, 1.4, 'use'],
      [-0.3, 0.5, -2.2, 'arms'],
    ].map(([x, z, face, act]) => ({ x: x as number, z: z as number, face: face as number, act: act as string, seconds: 7 + r() * 8 }));
    const low: Job[] = [
      [0.15, 0.2, -2.6, 'use'],
      [-0.17, 0.17, 2.4, 'lantern'],
      [0.05, 0.28, BACK, 'arms'],
      [0.25, 0.075, 1.0, 'fix'],
      [-0.24, 0.02, 1.6, 'use'],
    ].map(([x, z, face, act]) => ({ x: x as number, z: z as number, face: face as number, act: act as string, seconds: 8 + r() * 8 }));
    for (const [list, many] of [
      [low, ease.lean ? 1 : 3],
      [top, ease.lean ? 1 : 3],
    ] as const) {
      const open = list.filter(j => floor.room(j.x, j.z) > 0.004),
        taken = (j: Job, me: Walker) => this.folk.some(w => w !== me && w.job && Math.hypot(w.job.x - j.x, w.job.z - j.z) < 0.06);
      for (let i = 0; i < Math.min(many, open.length); i++) {
        let at = i;
        add(open[at], w => {
          for (let k = 0; k < 6; k++) {
            at = (at + 1 + Math.floor(r() * (open.length - 1))) % open.length;
            if (!taken(open[at], w)) break;
          }
          return open[at];
        });
      }
    }
  }

  private vehicles(s: Scene, floor: Floor, mine: { name: string; yard: Yard | null }[]): void {
    const r = dice(s.look + 41),
      stops = mine.filter((b): b is { name: string; yard: Yard } => !!b.yard);
    if (!stops.length || !has('rover') || !has('drone')) return;
    const g = s.patches[0].art.gate,
      c = Math.cos(g.ry),
      n = Math.sin(g.ry),
      door = ([side, out]: [number, number]): Yard => {
        const x = g.x + side * c + out * n,
          z = g.z - side * n + out * c;
        return { x, z, y: floor.y(x, z) };
      },
      gate = (
        [
          [-0.2, 0.34],
          [0.2, 0.34],
          [0, 0.42],
          [-0.34, 0.16],
          [0.34, 0.16],
        ] as [number, number][]
      )
        .map(door)
        .find(y => floor.room(y.x, y.z) > 0.06);
    // rovers: from one place to every other that can be reached over the ground
    const busy = s.stage.length > 0,
      starts: Yard[] = [...(gate && !busy ? [gate] : []), ...stops.map(b => b.yard)],
      ways: Way[][] = [];
    for (let i = 0; i < Math.min(starts.length, 3) && ways.length < (ease.lean ? 1 : 2); i++) {
      const from = starts[i],
        all: Way[] = [];
      for (const to of starts) {
        if (to === from || all.length > 4) continue;
        const w = floor.way(from.x, from.z, to.x, to.z, 0.055, 0.42, 0.25);
        if (w && w.long > 0.6) all.push(w);
      }
      if (all.length) ways.push(all);
      if (stops.length < 4) break;
    }
    for (const w of ways) this.rovers.push(this.rover(w, r));
    if (this.rovers.length)
      this.roads(
        this.rovers.flatMap(k => k.ways),
        floor,
      );
    // drones: high over everything, between two places
    const depot = stops.find(b => b.name === 'work_barn')?.yard ?? (busy ? undefined : gate) ?? stops[0].yard,
      others = stops.map(b => b.yard).filter(y => y !== depot);
    if (others.length)
      for (let i = 0; i < (ease.lean || others.length < 3 ? 1 : 2); i++) {
        const mineOf = others.filter((_, k) => k % 2 === i % 2 || others.length < 2);
        if (mineOf.length) this.drones.push(this.drone([depot, ...mineOf], r));
      }
  }
  private rover(ways: Way[], r: () => number): Rover {
    const body = new THREE.Group(),
      crate = solid('part_crate'),
      wheels = WHEELS.map(([side, z]) => {
        const w = solid('rover_wheel');
        w.position.set(side * AXLE, RIM, z);
        body.add(w);
        return w;
      });
    body.add(solid('rover'), crate);
    crate.position.set(0, 0.041, -0.037);
    crate.rotation.y = Math.PI / 2;
    this.movers.add(body);
    const lamp = ease.lean
      ? []
      : [
          this.glints.add({ at: [0, 0, 0], color: '#fff1d0', size: 0.03, day: 0.45 }),
          this.glints.add({ at: [0, 0, 0], color: '#ffb04a', size: 0.026, beat: 'blink', day: 1 }),
        ];
    const first = Math.floor(r() * ways.length);
    along(ways[first], ways[first].long * 0.5 * r(), this.spot);
    return {
      body,
      crate,
      wheels,
      ways,
      leg: first * 2,
      far: ways[first].long * 0.5 * r(),
      speed: 0,
      face: this.spot.face,
      wait: r() * 3,
      full: r() < 0.5,
      lamp,
      dust: 0,
      roll: 0,
    };
  }
  private drone(stops: Yard[], r: () => number): Drone {
    const body = new THREE.Group(),
      crate = solid('part_crate'),
      left = solid('part_crate'),
      rotors = [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ].map(([a, b]) => {
        const m = solid('part_rotor');
        m.scale.setScalar(0.0215);
        m.position.set(a * 0.047, 0.0065, b * 0.043);
        m.castShadow = false;
        body.add(m);
        return m;
      });
    body.add(solid('drone'), crate);
    crate.position.y = -0.073;
    crate.rotation.y = Math.PI / 2;
    left.visible = false;
    this.movers.add(body, left);
    return {
      body,
      crate,
      left,
      rotors,
      stops,
      leg: Math.floor(r() * 4) * 2,
      t: r() * 6,
      lamp: this.glints.add({ at: [0, 0, 0], color: '#ff5a36', size: 0.034, beat: 'blink', day: 1 }),
      tilt: 0,
      was: 0,
      face: r() * TAU,
      rests: 0,
    };
  }
  /** Tracks in the ground, and a grating wherever a road goes over a crack. */
  private roads(ways: Way[], floor: Floor): void {
    const pos: number[] = [],
      uv: number[] = [],
      index: number[] = [],
      planks: THREE.Matrix4[] = [],
      at = { x: 0, z: 0, face: 0 };
    const bridge = (x: number, z: number, face: number) => {
      if (planks.some(p => Math.hypot(p.elements[12] - x, p.elements[14] - z) < 0.075)) return;
      const s = Math.sin(face) * 0.06,
        c = Math.cos(face) * 0.06;
      stand(o3, x, Math.max(floor.y(x, z), (floor.y(x + s, z + c) + floor.y(x - s, z - c)) / 2) + 0.004, z, face);
      o3.rotateX(Math.atan2(floor.y(x - s, z - c) - floor.y(x + s, z + c), 0.12) * 0.8);
      o3.scale.setScalar(1);
      o3.updateMatrix();
      planks.push(o3.matrix.clone());
    };
    for (const w of ways) {
      const n = Math.ceil(w.long / 0.045);
      let gap = -1;
      for (let i = 0; i <= n; i++) {
        const far = (i / n) * w.long;
        along(w, far, at);
        const nx = Math.cos(at.face) * 0.052,
          nz = -Math.sin(at.face) * 0.052,
          k = pos.length / 3;
        for (const e of [-1, 1]) {
          const x = at.x + nx * e,
            z = at.z + nz * e;
          pos.push(x, floor.y(x, z) + 0.004, z);
          uv.push(e, far, Math.min(i, n - i) / 4);
        }
        if (i) index.push(k - 2, k - 1, k, k - 1, k + 1, k);
        const over = floor.cracked(at.x, at.z) || floor.cracked(at.x + nx * 0.6, at.z + nz * 0.6) || floor.cracked(at.x - nx * 0.6, at.z - nz * 0.6);
        if (over && gap < 0) gap = far;
        else if (!over && gap >= 0) {
          const wide = far - gap,
            many = wide > 0.26 ? 0 : Math.max(1, Math.round(wide / 0.11));
          for (let j = 0; j < many; j++) {
            along(w, gap + (wide * (j + 0.5)) / many - 0.0225, at);
            bridge(at.x, at.z, at.face);
          }
          gap = -1;
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aRoad', new THREE.Float32BufferAttribute(uv, 3));
    g.setIndex(index);
    // it darkens whatever it lies on, so it fits every kind of ground
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -30,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.ZeroFactor,
      blendDst: THREE.SrcColorFactor,
      vertexShader:
        'attribute vec3 aRoad; varying vec3 vR; void main() { vR = aRoad; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */ `
        varying vec3 vR;
        float h(float n) { return fract(sin(n * 91.7) * 43758.5); }
        void main() {
          float rut = smoothstep(.26, .10, abs(abs(vR.x) - .76)), tread = .72 + .28 * step(.35, fract(vR.y * 74.));
          float n = vR.y * 23., worn = mix(h(floor(n)), h(floor(n) + 1.), fract(n));
          float a = (rut * tread * .46 + smoothstep(1., .2, abs(vR.x)) * .10) * (.55 + .6 * worn) * smoothstep(0., 1., vR.z);
          gl_FragColor = vec4(mix(vec3(1.), vec3(.40, .34, .30), a), 1.);
        }`,
    });
    const road = new THREE.Mesh(g, m);
    road.frustumCulled = false;
    road.renderOrder = 3;
    this.movers.add(road);
    if (planks.length && has('part_plank')) {
      const c = crowd('part_plank', planks.length, 0);
      planks.forEach((p, i) => c.setMatrixAt(i, p));
      this.crowds.push(c);
      this.movers.add(c);
    }
  }

  /** Move every part to where it is now. */
  private place(t: number): void {
    const { o, m } = this;
    for (const c of this.crowds) c.instanceMatrix.needsUpdate = true;
    for (const p of this.parts) {
      o.position.set(0, 0, 0);
      o.rotation.set(0, 0, 0);
      o.scale.set(1, 1, 1);
      p.drive(o, t, p.seed);
      o.updateMatrix();
      p.mesh.setMatrixAt(p.i, m.multiplyMatrices(p.base, o.matrix));
    }
  }
  tick(dt: number, far: number): void {
    if (this.silent) return;
    const t = shared.uTime.value;
    this.place(t);
    for (const f of this.folk) f.tick(dt, t, far > 5);
    this.herd.tick(dt, t, this.foes);
    for (const r of this.rovers) this.drive(r, dt, far);
    for (const d of this.drones) this.fly(d, dt, t);
    this.torches.forEach((g, i) => this.glints.dim(g, this.sparks.bright(i, t)));
  }
  private drive(r: Rover, dt: number, far: number): void {
    const floor = this.floor!,
      way = r.ways[r.leg >> 1],
      out = !(r.leg & 1),
      at = this.spot;
    if (r.wait > 0) {
      r.wait -= dt;
      if (r.wait < 1.1 && r.wait + dt >= 1.1) r.full = !r.full;
      if (r.wait <= 0) {
        r.leg = out ? r.leg + 1 : 2 * Math.floor(rough(r.leg + Math.floor(shared.uTime.value), 5) * r.ways.length);
        r.far = 0;
        r.speed = 0;
      }
    } else {
      along(way, out ? r.far : way.long - r.far, at);
      const want = out ? at.face : at.face + Math.PI,
        off = swing(r.face, want),
        rest = way.long - r.far,
        top = 0.17 * Math.max(0.05, 1 - Math.abs(off) * 1.3);
      r.speed += (Math.min(top, Math.sqrt(Math.max(0, rest)) * 0.35 + 0.01) - r.speed) * (1 - Math.exp(-dt * 3.2));
      r.face += Math.max(-1.7 * dt, Math.min(1.7 * dt, off));
      r.far += r.speed * dt;
      if (r.far >= way.long - 0.004) r.wait = 4.5 + 3 * rough(r.leg, r.far);
      r.dust += r.speed * dt;
      if (r.dust > 0.034 && far < 12) {
        r.dust = 0;
        const b = r.body.position;
        this.trail.puff(b.x - Math.sin(r.face) * 0.07, b.y + 0.008, b.z - Math.cos(r.face) * 0.07);
      }
    }
    along(way, out ? r.far : way.long - r.far, at);
    const s = Math.sin(r.face),
      c = Math.cos(r.face),
      y = (a: number, b: number) => floor.y(at.x + s * b + c * a, at.z + c * b - s * a),
      f = y(0, 0.05),
      k = y(0, -0.05),
      l = y(0.035, 0),
      q = y(-0.035, 0),
      mid = Math.max((f + k) / 2, (l + q) / 2, floor.y(at.x, at.z) - 0.006);
    const b = r.body;
    b.position.set(at.x, mid + 0.001 + 0.0009 * Math.sin(shared.uTime.value * 31) * Math.min(1, r.speed * 9), at.z);
    b.rotation.set(-Math.atan2(f - k, 0.1), r.face, Math.atan2(l - q, 0.07), 'YXZ');
    r.roll += (r.speed * dt) / RIM;
    for (const w of r.wheels) w.rotation.x = r.roll;
    const size = r.crate.scale.x + ((r.full ? 1 : 0.001) - r.crate.scale.x) * (1 - Math.exp(-dt * 7));
    r.crate.scale.setScalar(size);
    r.crate.visible = size > 0.02;
    if (r.lamp.length) {
      this.glints.move(r.lamp[0], at.x + s * 0.075, b.position.y + 0.042, at.z + c * 0.075);
      v.set(-0.0265, 0.134, 0.0105).applyEuler(b.rotation).add(b.position);
      this.glints.move(r.lamp[1], v.x, v.y, v.z);
    }
  }
  /** Up, across, down, and a moment of hovering while the claw opens. */
  private fly(d: Drone, dt: number, t: number): void {
    const n = d.stops.length - 1,
      trip = d.leg >> 1,
      target = d.stops[1 + (trip % n)],
      loaded = !(d.leg & 1),
      from = loaded ? d.stops[0] : target,
      to = loaded ? target : d.stops[0],
      span = Math.hypot(to.x - from.x, to.z - from.z),
      GO = span / 0.5 + 1.6,
      UP = 2.4,
      HANG = 1.8;
    d.t += dt;
    if (d.t > UP * 2 + GO + HANG) {
      d.t = 0;
      d.leg++;
      if (loaded) d.rests = 1;
      return;
    }
    const a = smooth(UP * 0.55, UP * 0.55 + GO + UP * 0.6, d.t),
      rise = smooth(0, UP, d.t),
      fall = smooth(UP + GO, UP * 2 + GO, d.t),
      x = from.x + (to.x - from.x) * a,
      z = from.z + (to.z - from.z) * a,
      land = this.floor!.y(x, z),
      low = from.y * (1 - a) + to.y * a + 0.084,
      high = Math.max(land, low - 0.3) + HIGH; // never lower than what is below it
    const y = d.t < UP ? low + (high - low) * rise : high + (low - high) * fall,
      speed = ((a - d.was) * span) / Math.max(dt, 1e-3),
      push = d.was > a ? 0 : speed;
    d.was = a;
    d.tilt += (Math.min(0.5, push * 0.75) - d.tilt) * (1 - Math.exp(-dt * 2.5));
    if (span > 0.01) d.face += swing(d.face, Math.atan2(to.x - from.x, to.z - from.z)) * (1 - Math.exp(-dt * 1.6));
    const b = d.body;
    b.position.set(x + 0.004 * Math.sin(t * 1.7), y + 0.006 * Math.sin(t * 2.3), z + 0.004 * Math.cos(t * 1.4));
    b.rotation.set(d.tilt, d.face, 0.04 * Math.sin(t * 1.3), 'YXZ');
    d.rotors.forEach((m, i) => {
      m.rotation.y = (i % 3 ? 1 : -1) * t * 29;
    });
    d.crate.visible = loaded;
    d.rests = loaded ? Math.max(0, d.rests - dt * 0.6) : d.rests;
    d.left.visible = !loaded || d.rests > 0;
    if (d.left.visible) {
      const p = loaded ? d.stops[1 + ((trip - 1 + n) % n)] : target;
      d.left.position.set(p.x, p.y, p.z);
      d.left.rotation.y = 0.7;
      d.left.scale.setScalar(Math.max(0.01, d.rests));
    }
    v.set(0, 0.0085, -0.05).applyEuler(b.rotation).add(b.position);
    this.glints.move(d.lamp, v.x, v.y, v.z);
  }
  clear(): void {
    for (const c of this.crowds) {
      shed(c.geometry, k => k !== 'aState');
      c.dispose();
    }
    for (const f of this.folk) f.piece.actor.dispose();
    this.movers.traverse(o => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.ShaderMaterial) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
    this.movers.clear();
    this.herd.clear();
    this.foes = [];
    this.parts = [];
    this.crowds = [];
    this.folk = [];
    this.rovers = [];
    this.drones = [];
    this.torches = [];
    this.glints.clear();
    this.steam.set([]);
    this.sparks.set([]);
    this.trail.clear();
  }
}
const PARTS_OR_PEOPLE = new Set([...Object.keys(PARTS), ...Object.keys(TASKS)]);
const put = (p: P3, m: THREE.Matrix4): P3 => {
    v.set(...p).applyMatrix4(m);
    return [v.x, v.y, v.z];
  },
  turned = (p: P3, m: THREE.Matrix4): P3 => {
    const l = Math.hypot(...p);
    v.set(...p).transformDirection(m);
    return [v.x * l, v.y * l, v.z * l];
  };
/** The parts of a building as they are when nobody has started them: for a picture of it before it is built. */
export function partsOf(model: string): { model: string; at: THREE.Matrix4 }[] {
  return (PARTS[model] ?? [])
    .filter(p => has(p.model))
    .map((p, i) => {
      o3.position.set(0, 0, 0);
      o3.rotation.set(0, 0, 0);
      o3.scale.set(1, 1, 1);
      p.drive(o3, 6, i * 0.2);
      o3.updateMatrix();
      return { model: p.model, at: o3.matrix.clone() };
    });
}
