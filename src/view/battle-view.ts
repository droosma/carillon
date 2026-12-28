// A battle as it is looked at: the grid and the people on the ground of the field, the hexagon under a pointer, and where the camera
// stands. When what happens is decided elsewhere.
import * as THREE from 'three';
import { hexAt } from '../core/battle/field.ts';
import type { Field } from '../core/types.ts';
import { hexUnder, WIDE, type Arena } from './arena.ts';
import type { Aim, Limits, Rig } from './camera.ts';
import type { Placed } from './diorama.ts';
import type { Floor } from './floor.ts';
import { Grid, slopeOf } from './grid.ts';
import type { Circle, Site } from './landing.ts';
import { geometry, has } from './models.ts';
import { Squad } from './squad.ts';

/** How steeply one looks at first. */
const PITCH = 0.9;
/** Twelve ways to look, all from in front of the gate, the straightest first: of two that show as much, the first is taken. */
const TURNS = [0.08, 0.24, 0.4, 0.56, 0.72, 0.88].flatMap(a => [a, -a]);
/** As close as this to see faces. */
const NEAR = 0.5;
/** What has to be seen of a hexagon: its middle, a little off the ground, where its mark is drawn. */
const MARK = 0.012;

export class BattleView {
  readonly arena: Arena;
  readonly grid: Grid;
  readonly squad: Squad;
  private readonly slopes: [x: number, z: number][];

  constructor(floor: Floor, arena: Arena, field: Field) {
    this.arena = arena;
    this.grid = new Grid(arena.at, field);
    this.squad = new Squad(floor, arena.at);
    this.slopes = arena.at.map((_, i) => slopeOf(arena.at, i));
    floor.scene.add(this.grid.root);
  }

  /** The hexagon under a ray, or -1. */
  pick({ origin: o, direction: d }: THREE.Ray): number {
    let best = -1, near = Infinity, beside = -1, off = WIDE * 0.65;
    this.arena.at.forEach((h, i) => {
      const [gx, gz] = this.slopes[i], t = (h.y + gx * (o.x - h.x) + gz * (o.z - h.z) - o.y) / (d.y - gx * d.x - gz * d.z);
      if (!(t > 0)) return;
      const x = o.x + d.x * t, z = o.z + d.z * t, far = Math.hypot(x - h.x, z - h.z);
      if (hexUnder(this.arena, x, z) === i) { if (t < near) { near = t; best = i; } }
      // two hexagons that tilt differently leave a sliver between them
      else if (far < off) { off = far; beside = i; }
    });
    return best >= 0 ? best : beside;
  }

  tick(dt: number, calm = false): void {
    this.grid.calm = this.squad.calm = calm;
    this.grid.tick(dt);
    this.squad.tick(dt);
  }

  clear(): void {
    this.squad.clear();
    this.squad.root.removeFromParent();
    this.squad.sides.dispose();
    const { geometry: sparks, material } = this.squad.effects.mesh;
    sparks.dispose(); (material as THREE.Material).dispose();
    this.grid.dispose();
  }
}

// ---- the camera ------------------------------------------------------------------------------------------------------------------
export const BARS = { wide: { top: 96, bottom: 150 }, mid: { top: 196, bottom: 150 }, narrow: { top: 196, bottom: 216 }, short: { top: 116, bottom: 92 } };
export type Layout = keyof typeof BARS;
export function layoutOf(width: number, height: number): Layout {
  if (width >= 1000) return 'wide';
  if (height <= 500) return 'short';
  return width <= 760 ? 'narrow' : 'mid';
}
export interface Frame { low: number; high: number }
export function frameOf(width: number, height: number): Frame {
  const bars = BARS[layoutOf(width, height)], low = -1 + (2 * bars.bottom) / height;
  return { low, high: Math.max(low + 0.2, 1 - (2 * bars.top) / height) };
}
const HEAD = 0.11;

/** How far away the camera has to be for the whole field to be in the picture. */
function fit(rig: Rig, at: Arena['at'], aim: Aim, frame: Frame): number {
  const corners = at.flatMap(h => Array.from({ length: 6 }, (_, k) => new THREE.Vector3(h.x + (Math.cos((k * Math.PI) / 3) * WIDE) / 2, h.y, h.z + (Math.sin((k * Math.PI) / 3) * WIDE) / 2)));
  corners.push(...at.map(h => new THREE.Vector3(h.x, h.y + HEAD, h.z)));
  const low = frame.low + 0.02, high = Math.min(0.9, frame.high - 0.02), p = new THREE.Vector3();
  let near = NEAR, far = 12;
  for (let n = 0; n < 16; n++) {
    const dist = (near + far) / 2, cam = rig.would({ ...aim, dist });
    if (corners.every(c => { p.copy(c).project(cam); return Math.abs(p.x) < 0.96 && p.y > low && p.y < high; })) far = dist;
    else near = dist;
  }
  return far;
}

function solid(p: Placed): THREE.Mesh {
  const m = new THREE.Mesh(geometry(p.model));
  m.position.set(p.x, p.y, p.z); m.rotation.set(p.rx ?? 0, p.ry, 0); m.scale.setScalar(p.s);
  m.updateMatrixWorld();
  return m;
}

/** How many hexagons have nothing in front of them. What stands on a hexagon does not hide that hexagon. */
function seen(arena: Arena, things: THREE.Object3D[], eye: THREE.Vector3): number {
  const ray = new THREE.Raycaster(), to = new THREE.Vector3();
  return arena.at.filter((h, i) => {
    to.set(h.x, h.y + MARK, h.z).sub(eye);
    const far = to.length();
    ray.set(eye, to.divideScalar(far)); ray.far = far;
    return ray.intersectObjects(things, false).every(hit => hexUnder(arena, hit.point.x, hit.point.z) === i);
  }).length;
}

/** Circles along the lines from the hexagons to the eye: whatever reaches up into one of them is in the way. */
function sightLines(at: Arena['at'], eye: THREE.Vector3): Circle[] {
  const cells = new Map<string, Circle>(), p = new THREE.Vector3(), mark = new THREE.Vector3();
  for (const h of at) {
    mark.set(h.x, h.y + MARK, h.z);
    const long = mark.distanceTo(eye);
    for (let d = WIDE / 2; d < long; d += 0.04) {
      p.lerpVectors(mark, eye, d / long);
      if (p.y - h.y > 0.8) break;
      const key = `${Math.round(p.x / 0.05)} ${Math.round(p.z / 0.05)}`, had = cells.get(key);
      if (!had || p.y < had[3]!) cells.set(key, [p.x, p.z, 0.04, p.y]);
    }
  }
  return [...cells.values()];
}

export interface Look { aim: Aim; limits: Limits; /** What has to make way. */ room: Circle[] }

/** The first look at a battle: at the middle of the field, from where most of it can be seen. */
export function firstLook(rig: Rig, site: Site, frame: Frame): Look {
  const arena = site.arena!, { gate, props } = site.art, middle = arena.at[hexAt(0, 0)];
  const marks = new Set(site.ground.marks.map(m => m.model));
  const things: THREE.Object3D[] = [gate, arena.blade, ...props.filter(p => arena.cover.has(p) || marks.has(p.model))].filter(p => has(p.model)).map(solid);
  if (site.water.mesh.visible) { site.water.mesh.updateMatrixWorld(); things.push(site.water.mesh); }
  let best: Aim | null = null, most = -1;
  for (const turn of TURNS) {
    const aim: Aim = { x: middle.x, y: middle.y, z: middle.z, dist: 0, yaw: gate.ry + turn, pitch: PITCH };
    aim.dist = fit(rig, arena.at, aim, frame);
    const count = seen(arena, things, rig.would(aim).position);
    if (count > most) { most = count; best = aim; }
  }
  return lookFrom(rig, arena, best!, frame);
}

/** The same look on a screen of another size or shape: as far away as it takes now. */
export function lookFrom(rig: Rig, arena: Arena, from: Aim, frame: Frame): Look {
  const middle = arena.at[hexAt(0, 0)], aim = { ...from, dist: fit(rig, arena.at, from, frame) };
  const limits: Limits = { dist: [NEAR, aim.dist * 1.25], pitch: [0.55, 1.2], reach: Math.hypot(middle.x, middle.z) + WIDE * 5.5 };
  return { aim, limits, room: sightLines(arena.at, rig.would(aim).position) };
}

/**
 * Where the camera has to look for a point to be within the middle two thirds of the free part of the picture: as little away from where it looks now as
 * will do. Null when the point is there already.
 */
export function bring(rig: Rig, at: { x: number; y: number; z: number }, frame: Frame): { x: number; z: number } | null {
  const from = rig.goal, middle = (frame.high + frame.low) / 2, half = (frame.high - frame.low) / 3, p = new THREE.Vector3();
  const there = (t: number) => ({ x: from.x + (at.x - from.x) * t, z: from.z + (at.z - from.z) * t });
  const inside = (t: number): boolean => { p.set(at.x, at.y, at.z).project(rig.would({ ...from, ...there(t) })); return Math.abs(p.x) <= 2 / 3 && Math.abs(p.y - middle) <= half; };
  if (inside(0)) return null;
  let short = 0, enough = 1;
  for (let n = 0; n < 12; n++) { const t = (short + enough) / 2; if (inside(t)) enough = t; else short = t; }
  return there(enough);
}
