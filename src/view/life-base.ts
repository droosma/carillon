// Life in the base: what moves in each room, what comes out of its pipes, and what the people in it do all day. The rooms do not know
// about any of this: a part that moves is cut out of the room as it was sculpted, and the floor is read off the room itself.
import * as THREE from 'three';
import { IN_ROOM, person, Piece } from './figures.ts';
import { Floor, Walker, type Job } from './life-ground.ts';
import { awake } from './life-lights.ts';
import { rough, share, shuttle, smooth, type Vent, type Weld } from './life.ts';
import { burden, nameless, worker } from './life-works.ts';
import { geometry, has } from './models.ts';

type P3 = [number, number, number];
const RAD = Math.PI / 180,
  dist = (x: number, z: number, a: number, b: number): number => Math.hypot(x - a, z - b);

// ---- parts that move ----------------------------------------------------------------------------------------------------------------------
interface Part {
  /** What belongs to it, in the space of the room. */ in: (x: number, y: number, z: number) => boolean;
  /** What it turns round. */ on: P3;
  /** Its place at this moment; it starts at `on`, unturned. */ go: (o: THREE.Object3D, t: number) => void;
}
/** A drone of the training hall: it hangs there, drifts, and now and then darts aside. */
const target = (x: number, y: number, z: number, own: number): Part => ({
  in: (a, b, c) => Math.hypot(a - x, b - y, c - z) < 0.145,
  on: [x, y, z],
  go: (o, t) => {
    const k = t * 0.31 + own,
      n = Math.floor(k),
      f = smooth(0, 0.16, k - n),
      a = rough(n, own),
      b = rough(n + 1, own);
    o.position.x += (a + (b - a) * f - 0.5) * 0.12;
    o.position.y += 0.012 * Math.sin(t * 2.1 + own * 9) + (rough(n + 1, own + 3) - 0.5) * 0.05;
    o.position.z += 0.02 * Math.sin(t * 1.3 + own * 5);
    o.rotation.y = Math.sin(t * 0.7 + own * 7) * 0.7;
    o.rotation.z = (b - a) * Math.sin(Math.PI * f) * 0.5;
  },
});
/** A cardboard enemy: down, and up again before you know it. */
const dummy = (x: number, z: number, turn: number, own: number): Part => ({
  in: (a, b, c) => b > 0.034 && b < 0.36 && dist(a, c, x, z) < 0.095,
  on: [x, 0.03, z],
  go: (o, t) => {
    const k = t / (4.6 + own) + own,
      f = k - Math.floor(k),
      down = smooth(0.62, 0.7, f) - smooth(0.93, 0.955, f);
    axis.set(Math.cos(turn * RAD), 0, -Math.sin(turn * RAD));
    o.quaternion.setFromAxisAngle(axis, -down * 1.45 + (f > 0.955 ? Math.sin((f - 0.955) * 190) * 0.12 * (1 - f) * 20 : 0));
  },
});
const axis = new THREE.Vector3();
/** Along and across something that is turned: for parts that do not stand square to the room. */
const local = (x: number, z: number, x0: number, z0: number, turn: number): [number, number] => {
  const c = Math.cos(turn * RAD),
    n = Math.sin(turn * RAD),
    a = x - x0,
    b = z - z0;
  return [a * c - b * n, a * n + b * c];
};
const PARTS: Record<string, Part[]> = {
  room_watch: [
    {
      in: (x, y, z) => dist(x, z, 0.5, 0.12) < 0.28 && y > (dist(x, z, 0.5, 0.12) > 0.075 ? 0.062 : 0.16) && x < 0.73 && !(x > 0.61 && z < -0.05),
      on: [0.5, 0.24, 0.12],
      go: (o, t) => {
        const n = Math.floor(t / 11),
          a = rough(n - 1, 4) * 2.6 - 1.3,
          b = rough(n, 4) * 2.6 - 1.3;
        o.rotation.y = a + (b - a) * smooth(0, 5.5, t - n * 11);
      },
    },
  ],
  room_lab: [
    {
      in: (x, y, z) => dist(x, z, 0, -0.19) < 0.155 && y > 0.13 && y < 0.565,
      on: [0, 0.35, -0.185],
      go: (o, t) => {
        o.rotation.y = t * 0.24;
        o.rotation.z = 0.05 * Math.sin(t * 0.5);
        o.position.y += 0.013 * Math.sin(t * 0.9);
      },
    },
  ],
  room_infirmary: [
    {
      in: (x, y, z) => {
        const [a, b] = local(x, z, 0.03, -0.1, -8);
        return Math.abs(a - 0.1) < 0.078 && y > 0.0735 && Math.hypot(y - 0.19, b) > 0.143 && Math.hypot(y - 0.19, b) < 0.24;
      },
      on: [0.03, 0, -0.1],
      go: (o, t) => {
        const d = 0.06 - 0.26 * shuttle(t, 19, 0.1);
        o.position.x += d * Math.cos(8 * RAD);
        o.position.z += d * Math.sin(8 * RAD);
      },
    },
  ],
  room_archive: [
    {
      in: (x, y, z) => dist(x, z, 0, -0.17) < 0.257 && y > 0.15 && y < 0.69,
      on: [0, 0.42, -0.17],
      go: (o, t) => {
        o.rotation.y = t * 0.11;
      },
    },
  ],
  room_strongroom: [
    {
      in: (x, y, z) => dist(x, z, 0, -0.12) < 0.1 && y > 0.2 && y < 0.42,
      on: [0, 0.3, -0.12],
      go: (o, t) => {
        o.rotation.y = t * 0.37;
        o.rotation.x = 0.3 * Math.sin(t * 0.21);
        o.position.y += 0.007 * Math.sin(t * 1.1);
      },
    },
  ],
  room_sluice: [
    {
      in: (x, y, z) => dist(x, z, -0.06, -0.2) < 0.344 && y > -0.1 && y < 0.035,
      on: [-0.06, -0.04, -0.2],
      go: (o, t) => {
        o.rotation.y = -t * 0.62;
      },
    },
  ],
  room_foundry: [
    {
      in: (x, y, z) => Math.hypot(x + 0.02, y - 0.33, z + 0.2) < 0.175 && y > 0.17,
      on: [-0.02, 0.33, -0.2],
      go: (o, t) => {
        const s = 0.05 * Math.sin(t * 2.3) + 0.02 * Math.sin(t * 5.1);
        o.scale.set(1 + s, 1 - s * 1.4, 1 + s * 0.8);
        o.rotation.y = t * 0.3;
        o.rotation.x = 0.12 * Math.sin(t * 0.8);
        o.position.y += 0.01 * Math.sin(t * 1.3);
      },
    },
  ],
  room_drill: [
    target(-0.43, 0.44, -0.22, 0.2),
    target(0.42, 0.36, -0.14, 1.7),
    target(0.06, 0.56, -0.1, 3.1),
    dummy(-0.62, -0.05, 60, 0.3),
    dummy(0.63, 0.12, -62, 1.1),
    dummy(0.52, -0.42, -34, 2.2),
  ],
  // a test: it falls shut within a second, and takes its time to open again
  room_bulkheads: [
    {
      in: (x, y, z) => {
        const [a, b] = local(x, z, 0.335, -0.22, 58);
        return a < -0.05 && a > -0.59 && b > -0.1 && b < 0.15 && y > 0.008 && y < 0.6;
      },
      on: [0.335, 0.3, -0.22],
      go: (o, t) => {
        o.rotation.y = -0.85 * doorShut(t);
      },
    },
  ],
  room_battery: [
    {
      in: (x, y, z) => {
        const [a, b] = local(x, z, 0.13, -0.1, 160);
        return y > 0.088 && a > -0.4 && a < 0.74 && Math.abs(b) < 0.236;
      },
      on: [0.13, 0.088, -0.1],
      go: (o, t) => {
        const k = (t / 9) % 1,
          kick = Math.exp(-k * 9 * 3.2);
        o.rotation.y = 0.1 * Math.sin(t * 0.23) + 0.05 * Math.sin(t * 0.61);
        o.position.x += 0.03 * kick * Math.cos(20 * RAD);
        o.position.z += 0.03 * kick * Math.sin(20 * RAD);
      },
    },
  ],
};
/** How far the blast door is shut, 0 to 1. */
const doorShut = (t: number): number => {
  const s = ((t % 34) + 34) % 34;
  return smooth(3, 3.7, s) - smooth(9, 17, s);
};

/** A room, taken apart. */
interface Pieces {
  still: THREE.BufferGeometry;
  parts: { shape: THREE.BufferGeometry; part: Part }[];
}
const taken = new Map<string, Pieces>();
/** The room as it stands, and every part of it that moves. */
export function takeApart(name: string): Pieces {
  const had = taken.get(name);
  if (had) return had;
  const list = PARTS[name] ?? [],
    [still, ...shapes] = share(
      awake(geometry(name)),
      list.map(p => p.in),
    );
  const s: Pieces = { still, parts: list.map((part, i) => ({ part, shape: shapes[i] })).filter(p => p.shape.index!.count > 0) };
  taken.set(name, s);
  return s;
}
/** Everything in a room that moves, hung on the room, and what moves it. */
export class Workings {
  private readonly list: { o: THREE.Object3D; part: Part }[] = [];
  constructor(room: THREE.Mesh, name: string, material: THREE.Material) {
    for (const { shape, part } of takeApart(name).parts) {
      const o = new THREE.Group(),
        m = new THREE.Mesh(shape, material);
      m.position.set(-part.on[0], -part.on[1], -part.on[2]);
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      o.add(m);
      room.add(o);
      this.list.push({ o, part });
    }
    this.tick(0);
  }
  tick(t: number): void {
    for (const { o, part } of this.list) {
      o.position.set(...part.on);
      o.rotation.set(0, 0, 0);
      o.scale.set(1, 1, 1);
      part.go(o, t);
    }
  }
}

// ---- what comes out of pipes, and who welds ---------------------------------------------------------------------------------------------------
const TANKS: [number, number][] = [
  [-0.573, -0.412],
  [-0.365, -0.532],
  [-0.157, -0.652],
];
export const VENTS: Record<string, Vent[]> = {
  room_pumps: [
    { at: [-0.585, 0.21, -0.02], way: [0.03, 0.22, 0.05], color: '#d6fbf6', life: 2.6, size: [0.016, 0.085], dense: 0.55, rest: 0.4 },
    { at: [0.585, 0.21, -0.02], way: [-0.03, 0.22, 0.05], color: '#d6fbf6', life: 2.8, size: [0.016, 0.085], dense: 0.55, rest: 0.45 },
    { at: [0, 0.64, -0.17], way: [0.03, 0.2, 0.05], color: '#a8fff4', life: 3.4, size: [0.03, 0.12], dense: 0.4, shine: 0.3 },
    { at: [0.22, 0.0, 0.17], way: [0.02, 0.12, 0.04], color: '#8ff5ea', life: 3, size: [0.02, 0.08], dense: 0.4, rest: 0.35, shine: 0.3 },
  ],
  room_quarters: [{ at: [0.6, 0.18, -0.17], way: [-0.01, 0.1, 0.02], color: '#ffeedd', life: 2.2, size: [0.007, 0.026], dense: 0.5 }],
  room_lab: [
    { at: [0.17, 0.09, 0.03], way: [0.14, -0.05, 0.13], color: '#e6dcff', life: 3.6, size: [0.02, 0.085], dense: 0.42 },
    { at: [-0.17, 0.09, 0.03], way: [-0.14, -0.05, 0.12], color: '#e6dcff', life: 3.9, size: [0.02, 0.085], dense: 0.42 },
  ],
  room_infirmary: TANKS.flatMap(([x, z], i) =>
    [-0.05, -0.012, 0.03, 0.056].map((s, k): Vent => ({
      at: [x + s, 0.07, z + Math.sqrt(0.0875 ** 2 - s * s)],
      way: [0, 0.32, 0],
      color: '#c9fff0',
      life: 2.4 + ((i * 3 + k) % 5) * 0.55,
      size: [0.0034, 0.0062],
      dense: 0.6,
      shine: 1,
      bead: true,
    })),
  ),
  room_foundry: [
    { at: [0.55, 0.06, -0.1], way: [0.02, 0.2, 0.02], color: '#ffc48a', life: 2.6, size: [0.02, 0.075], dense: 0.42, shine: 0.35 },
    { at: [0.54, 0.06, 0.035], way: [0.02, 0.17, 0.02], color: '#e8b48a', life: 2.9, size: [0.02, 0.07], dense: 0.32, shine: 0.2 },
    { at: [-0.02, 0.44, -0.2], way: [0.03, 0.24, 0.03], color: '#ffb06a', life: 2.4, size: [0.04, 0.13], dense: 0.26, shine: 0.6 },
  ],
  room_sluice: [
    { at: [-0.18, -0.08, -0.12], way: [0.04, 0.36, 0.06], color: '#ff9a82', life: 3, size: [0.03, 0.15], dense: 0.5, rest: 0.3, shine: 0.3 },
    { at: [0.08, -0.08, -0.26], way: [-0.02, 0.32, 0.06], color: '#ff9a82', life: 3.3, size: [0.03, 0.14], dense: 0.5, rest: 0.4, shine: 0.3 },
  ],
  // it is cold where it comes through: fog runs off the platform
  room_gate: [
    [-0.16, 0.05],
    [0, 0.09],
    [0.16, 0.05],
  ].map(([x, z], i): Vent => ({
    at: [x, 0.05, z - 0.13],
    way: [x * 0.9, -0.012, 0.3],
    color: '#c9f7ef',
    life: 3.6 + i * 0.4,
    size: [0.03, 0.13],
    dense: 0.42,
    shine: 0.22,
  })),
  room_workshop: [{ at: [0.05, 0.39, -0.15], way: [0.03, 0.2, 0.03], color: '#d8dde0', life: 2.4, size: [0.01, 0.07], dense: 0.42, rest: 0.35 }],
  room_building: [
    { at: [-0.33, 0.24, -0.55], way: [0.03, 0.2, 0.05], color: '#cfd6dc', life: 2.6, size: [0.01, 0.075], dense: 0.42, rest: 0.35 },
    { at: [0.33, 0.3, -0.4], way: [0.03, 0.18, 0.04], color: '#cfd6dc', life: 2.6, size: [0.01, 0.065], dense: 0.38, rest: 0.4 },
  ],
  room_strongroom: [
    { at: [-0.41, 0.15, -0.16], way: [-0.03, -0.11, 0.1], color: '#dcecf5', life: 3.4, size: [0.016, 0.06], dense: 0.34 },
    { at: [0.41, 0.15, -0.16], way: [0.03, -0.11, 0.1], color: '#dcecf5', life: 3.6, size: [0.016, 0.06], dense: 0.34 },
  ],
  room_guesthouse: [
    { at: [0.57, 0.27, 0.24], way: [-0.02, 0.12, 0.02], color: '#b9f5d2', life: 2.6, size: [0.008, 0.04], dense: 0.34, rest: 0.6, shine: 0.3 },
  ],
  room_flooded: [{ at: [-0.1, 0.06, -0.05], way: [0.16, 0.02, 0.2], color: '#d3e4ee', life: 6, size: [0.07, 0.2], dense: 0.3 }],
  room_empty: [{ at: [-0.05, 0.03, -0.2], way: [0.12, 0.1, 0.1], color: '#c9b08e', life: 6.5, size: [0.05, 0.17], dense: 0.2 }],
};
export const WELDS: Record<string, Weld[]> = {
  room_workshop: [{ at: [0.052, 0.375, -0.15], way: [0.15, 0.1, 0.9], reach: 0.3, floor: 0.33, busy: 0.55, every: 3.8 }],
  room_building: [
    { at: [-0.325, 0.2, -0.545], way: [0.35, 0.25, 0.8], reach: 0.36, floor: 0.17, busy: 0.6, every: 4.4 },
    { at: [0.33, 0.285, -0.4], way: [0.1, 0.3, 0.9], reach: 0.34, floor: 0.255, busy: 0.4, every: 5.6 },
  ],
};
/** A room that has been hit: a torn cable, and somebody who does what can be done. */
export const TORN: Weld = { at: [-0.18, 0.3, -0.63], way: [0.3, -0.1, 0.8], reach: 0.4, floor: 0.29, busy: 0.12, every: 2.3, color: '#bcd8ff' };

// ---- what there is to do ------------------------------------------------------------------------------------------------------------------------
/** Where, which way to look in degrees (0 towards us, 180 to the back wall, -90 left, 90 right), what, and for how long. */
type Task = [
  x: number,
  z: number,
  face: number,
  act: string,
  seconds: number,
  more?: Omit<Partial<Job>, 'look'> & { /** Stays there. */ stays?: boolean; /** Looks at this place in the room. */ gaze?: P3 },
];
/** The seats were made for people without knees: this much higher than the floor. */
const SEAT = 0.05,
  SCAN = { tool: 'scanner' },
  TORCH = { tool: 'welder' };
export const TASKS: Record<string, Task[]> = {
  room_gate: [
    [-0.46, -0.25, -150, 'use', 10],
    [-0.29, 0.22, 140, 'arms', 12, { gaze: [0, 0.34, -0.16] }],
    [0.46, -0.25, 150, 'use', 10],
    [0.31, 0.24, -142, 'lantern', 10, SCAN],
    [-0.2, 0.5, 5, 'idle', 12],
    [0.19, 0.5, -10, 'radio', 9],
    [0.04, 0.33, 180, 'arms', 10, { gaze: [0, 0.34, -0.16] }],
  ],
  room_watch: [
    [-0.229, -0.309, 206, 'sit', 34, { up: SEAT, now: ['use'] }],
    [0.229, -0.309, 154, 'sit', 34, { up: SEAT, now: ['use'] }],
    [0, 0.1, 180, 'arms', 9, { gaze: [0.3, 0.45, -0.6] }],
    [0.27, 0.28, 125, 'use', 8],
    [-0.47, -0.03, -90, 'use', 9],
    [-0.12, 0.33, 15, 'radio', 9],
  ],
  room_quarters: [
    [-0.24, 0.114, 180, 'sit', 40, { up: 0.006, now: ['yes'] }],
    [0.02, -0.079, 0, 'sit_talk', 40, { up: 0.006, talk: true }],
    [0.24, 0.114, 180, 'sit_talk', 36, { up: 0.006, talk: true }],
    [0.54, -0.2, 90, 'use', 8],
    [-0.5, -0.22, -90, 'open', 6],
    [0.05, 0.4, 175, 'arms', 8],
  ],
  room_lab: [
    [-0.36, -0.31, -150, 'use', 12],
    [0.36, -0.31, 150, 'use', 12],
    [0, 0.22, 180, 'lantern', 10, SCAN],
    [0.42, 0.3, 125, 'gather', 7],
    [-0.49, -0.07, -90, 'open', 5],
    [-0.2, 0.34, 20, 'arms', 8],
  ],
  room_infirmary: [
    [-0.1, 0.15, 180, 'use', 11, { gaze: [-0.12, 0.17, -0.09] }],
    [0.33, -0.36, 150, 'use', 10],
    [-0.27, -0.33, -150, 'lantern', 9, SCAN],
    [-0.42, 0.22, -60, 'radio', 8],
    [0.28, 0.24, -120, 'arms', 8],
  ],
  room_workshop: [
    [0.02, 0.19, 180, 'fix', 15, TORCH],
    [-0.49, -0.1, -90, 'use', 10],
    [0.4, 0.0, -112, 'use', 9],
    [0.36, -0.34, 150, 'pick', 6],
    [-0.44, 0.22, -70, 'gather', 7],
    [0.12, 0.37, 5, 'arms', 6],
  ],
  room_pumps: [
    [0.645, 0.375, -146, 'use', 12],
    [-0.27, 0.35, 155, 'arms', 9, { gaze: [0, 0.35, -0.17] }],
    [-0.42, 0.13, -125, 'use', 9],
    [0.33, 0.25, -140, 'lantern', 8, SCAN],
  ],
  room_felt: [
    [0.022, -0.045, 16, 'sit', 90, { up: 0.095, shut: true }],
    [0.26, 0.36, -150, 'idle', 26],
  ],
  room_bulkheads: [
    [-0.52, -0.11, 180, 'use', 9],
    [-0.4, 0.3, 40, 'arms', 14, { gaze: [0.1, 0.3, 0.1] }],
    [-0.5, 0.04, -90, 'use', 8],
    [0.05, 0.42, 170, 'radio', 9],
  ],
  room_battery: [
    [0.42, 0.085, 36, 'use', 11],
    [-0.3, 0.28, 140, 'arms', 9],
    [-0.02, 0.36, -170, 'lantern', 8, SCAN],
    [-0.49, 0.0, -90, 'use', 8],
  ],
  room_guesthouse: [
    [0.515, 0.014, -78, 'sit_talk', 44, { up: 0.07, talk: true }],
    [0.06, 0.12, 180, 'use', 9],
    [0.24, 0.12, 80, 'talk', 14, { talk: true }],
    [-0.36, 0.24, -60, 'arms', 8],
  ],
  room_archive: [
    [-0.461, 0.145, 248, 'sit', 38, { up: SEAT, now: ['use'] }],
    [0.461, 0.145, 112, 'sit', 38, { up: SEAT, now: ['use'] }],
    [-0.06, 0.3, 180, 'arms', 10, { gaze: [0, 0.42, -0.17] }],
    [0.17, 0.3, -165, 'lantern', 9, SCAN],
  ],
  room_drill: [
    [-0.1, 0.02, 90, 'punch', 13],
    [0.1, 0.02, -90, 'shield', 13],
    [0.02, 0.33, -120, 'aim', 9, { tool: 'sidearm', now: ['shoot', 'shoot'] }],
    [-0.28, 0.36, 160, 'arms', 8],
    [0.34, 0.33, -20, 'sway', 6],
  ],
  room_console: [
    [-0.313, -0.135, 195, 'sit', 36, { up: SEAT, now: ['use'] }],
    [0.313, -0.135, 165, 'sit', 36, { up: SEAT, now: ['use'] }],
    [0, -0.118, 180, 'sit', 36, { up: SEAT, now: ['use'] }],
    [-0.4, 0.27, 175, 'arms', 9, { gaze: [0, 0.4, -0.7] }],
    [0.5, 0.22, 130, 'radio', 10],
    [0.156, -0.417, 172, 'sit', 36, { up: SEAT, now: ['use'] }],
  ],
  room_strongroom: [
    [0, 0.27, 0, 'arms', 15],
    [-0.24, 0.05, -120, 'lantern', 9, SCAN],
    [0.24, 0.05, 120, 'lantern', 9, SCAN],
    [0.3, 0.33, 20, 'idle', 9],
  ],
  room_sluice: [
    [0.41, 0.27, 145, 'use', 9],
    [-0.06, 0.34, 180, 'arms', 10, { gaze: [-0.06, 0, -0.2] }],
    [-0.46, 0.3, -60, 'use', 8],
  ],
  room_foundry: [
    [0.39, 0.0, 90, 'gather', 9],
    [0.0, 0.35, 180, 'arms', 8, { gaze: [0, 0.33, -0.2] }],
    [-0.36, 0.25, -70, 'use', 9],
    [0.33, 0.26, -140, 'cast', 7],
  ],
  // nobody gives orders here
  room_loft: [
    [-0.013, 0.033, -150, 'sit', 80, { up: 0.02, gaze: [-0.4, 0.25, -0.6] }],
    [-0.36, -0.2, -150, 'idle', 34, { gaze: [-0.55, 0.2, -0.5] }],
    [0.36, -0.14, 150, 'arms', 20, { gaze: [0.5, 0.4, -0.7] }],
  ],
  room_empty: [
    [-0.2, -0.28, 180, 'lantern', 9, SCAN],
    [0.2, -0.26, 180, 'fix', 12, TORCH],
    [0.1, 0.33, -30, 'use', 7],
    [-0.37, 0.27, -100, 'gather', 7],
  ],
  room_building: [
    [-0.262, -0.42, -150, 'aim', 24, TORCH],
    [-0.3, 0.3, -100, 'gather', 7],
    [0.3, 0.05, 160, 'use', 8],
    [0.1, 0.28, -20, 'arms', 6],
    [0.38, 0.31, 100, 'gather', 6],
  ],
  dark: [
    [-0.13, 0.05, -160, 'fix', 18, TORCH],
    [0.25, 0.25, 150, 'lantern', 9, SCAN],
  ],
};
/** How many people without a name a room gets, if there are enough of them. */
export const STAFF: Record<string, number> = {
  room_gate: 2,
  room_building: 2,
  room_workshop: 1,
  room_infirmary: 1,
  room_console: 2,
  room_drill: 2,
  room_watch: 1,
  room_lab: 1,
  room_pumps: 1,
  room_foundry: 1,
  room_battery: 1,
  room_bulkheads: 1,
  room_archive: 1,
  room_sluice: 1,
  room_strongroom: 1,
  room_quarters: 2,
  room_guesthouse: 1,
  room_loft: 1,
  room_empty: 1,
};
/** Where two people stop to talk. */
const MEET: Record<string, [number, number]> = {
  room_gate: [-0.05, 0.4],
  room_felt: [0.3, 0.4],
  room_drill: [-0.05, 0.4],
  room_console: [-0.05, 0.27],
};

// ---- who trains ------------------------------------------------------------------------------------------------------------------------------
/** What somebody who is on a course is seen doing in the hall. */
export type Practice = 'push' | 'aim' | 'fix' | 'use' | 'talk';
const PRACTICE: Record<Practice, Partial<Job>> = {
  push: { act: 'push' },
  aim: { act: 'aim', tool: 'sidearm', now: ['shoot', 'shoot'] },
  fix: { act: 'fix', tool: 'welder' },
  use: { act: 'lantern', tool: 'scanner' },
  talk: { act: 'talk', talk: true },
};
/** Where the first and the second of them stand, and which way they look: alone, back to back, or two together, face to face. */
const SPOTS: Record<'alone' | 'pair', [number, number, number][]> = {
  alone: [
    [-0.1, 0.02, -90],
    [0.1, 0.02, 90],
  ],
  pair: [
    [-0.11, 0.02, 90],
    [0.11, 0.02, -90],
  ],
};
/** The job of a course. It goes on until they are taken out of the room. */
export function practice(what: Practice, nth: number, pair: boolean): Job & { stays: true } {
  const list = SPOTS[pair ? 'pair' : 'alone'],
    [x, z, face] = list[nth % list.length];
  return { x, z, face: face * RAD, act: 'idle', seconds: 1e9, ...PRACTICE[what], stays: true };
}

// ---- the floor -----------------------------------------------------------------------------------------------------------------------------------
const floors = new Map<string, Floor>();
/** Where one can walk in a room, read off the room itself: whatever is higher than a cable and lower than a head stands in the way. */
export function floorOf(name: string): Floor {
  const had = floors.get(name);
  if (had) return had;
  const f = new Floor(0.9, 0.03, -9),
    g = geometry(name),
    p = g.getAttribute('position'),
    idx = g.index!,
    { n, high, shut } = f,
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3();
  for (let t = 0; t < idx.count; t += 3) {
    a.fromBufferAttribute(p, idx.getX(t));
    b.fromBufferAttribute(p, idx.getX(t + 1));
    c.fromBufferAttribute(p, idx.getX(t + 2));
    const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
    if (Math.abs(area) < 1e-9 || Math.min(a.y, b.y, c.y) > 0.34) continue;
    const i0 = f.index(Math.min(a.x, b.x, c.x), Math.min(a.z, b.z, c.z)),
      i1 = f.index(Math.max(a.x, b.x, c.x), Math.max(a.z, b.z, c.z));
    for (let k = Math.floor(i0 / n); k <= Math.floor(i1 / n); k++)
      for (let i = i0 % n; i <= i1 % n; i++) {
        const x = i * f.cell - f.half,
          z = k * f.cell - f.half,
          u = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / area,
          w = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / area;
        if (u < -0.02 || w < -0.02 || u + w > 1.02) continue;
        const y = a.y + (b.y - a.y) * u + (c.y - a.y) * w,
          at = k * n + i;
        if (y >= 0.05) {
          if (y < 0.33) shut[at] = 1;
        } else if (area < 0) high[at] = Math.max(high[at], y); // only what faces up is floor
      }
  }
  for (let i = 0; i < high.length; i++) {
    const x = Math.abs(f.x(i)),
      z = Math.abs(f.z(i));
    if (high[i] < -8) {
      high[i] = 0;
      shut[i] = 1;
    }
    if (Math.max(x, x * 0.5 + z * 0.866) > 0.735) shut[i] = 1;
  }
  if (name === 'room_bulkheads') f.block(0.12, -0.02, 0.27);
  if (name === 'room_sluice') f.block(-0.06, -0.2, 0.36);
  if (name === 'room_gate') for (const x of [-0.24, -0.08, 0.08, 0.24]) f.block(x, -0.15, 0.17); // the wheel itself is not part of the room
  f.settle();
  floors.set(name, f);
  return f;
}

// ---- the people in one room ------------------------------------------------------------------------------------------------------------------------
/** Everybody in one room, and who does what. */
export class Shift {
  readonly walkers: Walker[] = [];
  readonly name: string;
  private readonly at: THREE.Vector3;
  private readonly jobs: (Job & { stays?: boolean })[];
  private meet = 8;
  private readonly seed: number;
  constructor(name: string, at: THREE.Vector3, seed: number) {
    this.name = name;
    this.at = at;
    this.seed = seed;
    this.meet = 6 + rough(seed, 7) * 10;
    this.jobs = (TASKS[name] ?? TASKS.room_empty).map(([x, z, face, act, seconds, more]) => {
      const { gaze, ...rest } = more ?? {};
      return { x, z, face: face * RAD, act, seconds, look: gaze ? new THREE.Vector3(...gaze).add(at) : null, ...rest };
    });
  }
  /** Somebody comes in, and is already busy. */
  add(id: string, body: THREE.Group, o: { /** Lies in bed. */ ill?: boolean; /** Has this to do and nothing else. */ job?: Job & { stays: true } } = {}): Walker {
    const n = this.walkers.length,
      w = new Walker(new Piece(id, body, IN_ROOM), floorOf(has(this.name) ? this.name : 'room_empty'), this.at, k => this.next(k), {
        crate: burden(),
      }),
      r = rough(n + 1, this.seed);
    w.pace = 0.95 + r * 0.3;
    w.narrow = 0.24;
    if (o.ill) w.begin({ x: 0.115, z: -0.12, face: 98 * RAD, act: 'lie', seconds: 1e9, up: 0.17 }, 0);
    else if (o.job) w.begin(o.job, r * 1e-9);
    else w.begin(this.jobs.find(k => !this.taken(k, w)) ?? this.jobs[0], r * 0.7); // what matters most stands first in the list
    this.walkers.push(w);
    return w;
  }
  /** Somebody is there already, or this one cannot do that: whoever has no knees does not sit. */
  private taken(j: Job, me: Walker): boolean {
    return (!me.piece.actor && /^sit/.test(j.act)) || this.walkers.some(w => w !== me && w.job && Math.hypot(w.job.x - j.x, w.job.z - j.z) < 0.12);
  }
  private next(w: Walker): Job | null {
    const now = w.job,
      free = this.jobs.filter(j => !this.taken(j, w) && !(now && j.x === now.x && j.z === now.z));
    if (!free.length) return now ?? null;
    const j = free[Math.floor(Math.random() * free.length)];
    return { ...j, seconds: j.seconds * (0.7 + Math.random() * 0.7), load: LOADS.has(this.name) && j.act !== 'sit' && Math.random() < 0.35 };
  }
  /** Once in a while two people walk up to each other and talk. */
  private gather(): void {
    const free = this.walkers.filter(w => w.job && !w.going && !STUCK.test(w.job.act) && !w.job.with && !(w.job as Job & { stays?: boolean }).stays);
    if (free.length < 2) return;
    const [a, b] = free.sort(() => Math.random() - 0.5),
      [x, z] = MEET[this.name] ?? [0, 0.35],
      left = a.x < b.x ? a : b,
      right = left === a ? b : a,
      seconds = 10 + Math.random() * 7;
    left.give({ x: x - 0.07, z, face: 90 * RAD, act: 'chat', seconds, with: right.root, turn: 0 });
    right.give({ x: x + 0.07, z: z + 0.01, face: -90 * RAD, act: 'chat', seconds, with: left.root, turn: 1 });
  }
  tick(dt: number, time: number, slow: boolean): void {
    if ((this.meet -= dt) < 0) {
      this.meet = 16 + Math.random() * 16;
      this.gather();
    }
    for (const w of this.walkers) w.tick(dt, time, slow);
  }
  /** Only these stay. */
  keep(ids: Set<string>): void {
    for (const w of this.walkers.filter(k => !ids.has(k.piece.id))) {
      w.root.removeFromParent();
      w.piece.actor.dispose();
      this.walkers.splice(this.walkers.indexOf(w), 1);
    }
  }
  clear(): void {
    for (const w of this.walkers) {
      w.root.removeFromParent();
      w.piece.actor.dispose();
    }
    this.walkers.length = 0;
  }
}
const STUCK = /^(sit|lie|punch|shield|chat|aim)/,
  LOADS = new Set(['room_workshop', 'room_building', 'room_quarters', 'room_gate', 'room_foundry', 'room_empty', 'room_strongroom']);
/** Somebody for a room: in a hat where things are being built, with a face everywhere else. */
export const helper = (n: number, name: string): THREE.Group =>
  name === 'room_building' || name === 'room_empty' || name === 'dark' ? worker(n) : person(nameless(n));
