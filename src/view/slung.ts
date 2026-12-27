// Somebody over a shoulder: folded at the hips, legs in front, arms and head hanging behind, and the one who carries holds on to the legs.
// Every turn here is in the space of the figure, from the pose the bones rest in.
import * as THREE from 'three';
import { Actor } from './actor.ts';
import { bone, PARENT } from './bones.ts';
import { REST } from './moves.ts';
import type { Piece } from './figures.ts';

type V3 = [x: number, y: number, z: number];
const turn = (x: number, y = 0, z = 0): THREE.Quaternion => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
const RAD = Math.PI / 180;
/** Upside down, and still facing the same way; and the other way about, for legs that hang in front. */
const HEAD_DOWN = turn(0, 0, Math.PI), BACK = turn(0, Math.PI);
/** From the shoulder joint to the belly that rests on it, in metres: out to the side, and up. */
const OUT = 0.11, UP = 0.17;

/** How a bone is turned now, in the space of the figure. */
function facing(a: Actor, i: number): THREE.Quaternion {
  const q = a.bones[i].quaternion.clone();
  for (let up = PARENT[i]; up >= 0; up = PARENT[up]) q.premultiply(a.bones[up].quaternion);
  return q;
}
/** Give a bone this turn in the space of the figure, whatever the bones above it do. */
function set(a: Actor, name: string, world: THREE.Quaternion): void {
  const i = bone(name), up = PARENT[i];
  a.bones[i].quaternion.copy(up < 0 ? world : facing(a, up).invert().multiply(world));
}
const lay = (a: Actor, name: string, by: THREE.Quaternion): void => set(a, name, by.clone().multiply(REST[bone(name)]));
/** Let a limb point somewhere: the bone, turned from `from` until the next one lies that way. */
function point(a: Actor, name: string, next: string, to: V3, from: THREE.Quaternion): void {
  const i = bone(name), rest = a.bones[bone(next)].position.clone().normalize().applyQuaternion(REST[i]).applyQuaternion(from);
  lay(a, name, new THREE.Quaternion().setFromUnitVectors(rest, new THREE.Vector3(...to).normalize()).multiply(from));
}
/** How far forward one thigh is of the other: nothing when standing, to and fro in a walk. */
function step(a: Actor): number {
  const forward = (s: 'l' | 'r') => a.bones[bone(`calf_${s}`)].position.clone().normalize().applyQuaternion(facing(a, bone(`thigh_${s}`))).z;
  return forward('r') - forward('l');
}

/** Hanging over a shoulder. The arms swing by `swing`, in radians. */
function hangs(a: Actor, swing: number): void {
  for (const [name, lean] of [['pelvis', 90], ['spine_01', 50], ['spine_02', 25], ['spine_03', 12], ['neck_01', 6], ['Head', -4]] as const) lay(a, name, turn(lean * RAD).multiply(HEAD_DOWN));
  for (const [s, x] of [['l', 1], ['r', -1]] as const) {
    point(a, `thigh_${s}`, `calf_${s}`, [0.03 * x, -0.9, 0.44], BACK);
    point(a, `calf_${s}`, `foot_${s}`, [0, -1, 0.04], BACK);
    const arm: V3 = [-0.06 * x, -Math.cos(swing), Math.sin(swing) - 0.04];
    point(a, `upperarm_${s}`, `lowerarm_${s}`, arm, HEAD_DOWN);
    point(a, `lowerarm_${s}`, `hand_${s}`, [arm[0], arm[1], arm[2] + 0.1], HEAD_DOWN);
  }
}
/** Carrying somebody over the right shoulder: a lean away from the weight, and the right arm round their outer leg, hand on the front of it. */
function holds(a: Actor): void {
  const low = bone('spine_01');
  set(a, 'spine_01', turn(6 * RAD, 0, -6 * RAD).multiply(facing(a, low)));
  const still = new THREE.Quaternion();
  point(a, 'upperarm_r', 'lowerarm_r', [-0.79, -0.57, 0.21], still);
  point(a, 'lowerarm_r', 'hand_r', [-0.58, -0.57, 0.58], still);
  point(a, 'hand_r', 'middle_01_r', [0.7, -0.1, 0.7], still);
  a.hold();
}

/** Only who has the bones of a person can carry like this, or be carried. */
const people = (m: Piece, w: Piece): boolean => m.actor instanceof Actor && w.actor instanceof Actor;

/** From now on they are over that shoulder. */
export function sling(m: Piece, w: Piece, calm: () => boolean): void {
  if (!people(m, w)) return;
  m.actor.mould = () => holds(m.actor);
  w.actor.mould = () => hangs(w.actor, calm() ? 0 : step(m.actor) * 0.12);
  m.actor.tick(0); w.actor.tick(0);
}
/** And no longer. */
export function unsling(m: Piece, w: Piece): void {
  if (!people(m, w)) return;
  m.actor.mould = w.actor.mould = null;
  m.actor.tick(0); w.actor.tick(0);
  m.act(m.rest);
}
/** Put the belly of the one who is carried on the shoulder of the one who carries, and let it go along with every step. */
export function hang(m: Piece, w: Piece): void {
  const { root } = w, body = root.children[0];
  root.position.copy(m.root.position); root.rotation.y = m.root.rotation.y;
  const joint = (p: Piece, name: string) => root.worldToLocal(p.actor.bones[bone(name)].getWorldPosition(new THREE.Vector3()));
  if (!people(m, w)) {
    // whoever has no bones of a person lies across, level with the shoulders
    root.rotation.y += Math.PI / 2;
    const hips = w.actor.bones.find(b => b.name === 'pelvis'), middle = new THREE.Vector3();
    if (hips) root.worldToLocal(hips.getWorldPosition(middle)).sub(body.position);
    body.position.set(-middle.x, m.size * 0.83 - middle.y, -middle.z);
    return;
  }
  const belly = joint(w, 'pelvis').lerp(joint(w, 'spine_01'), 0.5).sub(body.position);
  const shoulder = joint(m, 'upperarm_r'); shoulder.x -= (OUT * m.size) / 1.8; shoulder.y += (UP * (m.size + w.size)) / 3.6;
  body.position.copy(shoulder).sub(belly);
}
