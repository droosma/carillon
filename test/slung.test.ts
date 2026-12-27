// Somebody over a shoulder, with the real figures: nobody goes through anybody, and put down they lie as anybody who fell.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { HEXES, hexAt } from '../src/core/battle/field.ts';
import { bone, BONES } from '../src/view/bones.ts';
import type { Someone } from '../src/view/figures.ts';
import type { Floor } from '../src/view/floor.ts';
import { loadPack } from '../src/view/models.ts';
import { loadMoves } from '../src/view/moves.ts';
import { Squad, type Place } from '../src/view/squad.ts';

const WIDE = 0.12, SIZE = 0.122;
const at = HEXES.map(([q, r]) => ({ x: WIDE * (q + r / 2), y: 0, z: WIDE * 0.866 * r }));
const floor = { gain: 1, scene: new THREE.Scene(), ready: true, size: SIZE, facing: 0, spot: (x: number, z: number) => new THREE.Vector3(x, 0, z), height: () => 0, stir: () => {}, clear: () => {}, door: () => {} } as unknown as Floor;
const somebody = (id: string, they: 'she' | 'he'): Someone => ({ id, they, role: 'medic', look: { skin: '#c68a63', hair: '#2a211c', coat: '#3f7d8c', trim: '#f0d9a8', style: 1, head: 0.4, extra: '' } });
const small = somebody('small', 'she'), big = somebody('big', 'he');
const beast = somebody('peg', 'he');
const START = hexAt(-2, 5), BESIDE = hexAt(-1, 5);
const who = (carrier: Someone, carried: Someone, carries = false): Place[] => [
  { id: 'a', side: 'ours', hex: START, model: carrier, carries: carries ? 'b' : undefined },
  { id: 'b', side: 'ours', hex: carries ? START : BESIDE, model: carried, down: true },
];

function squad(people: Place[], calm = false): Squad { const s = new Squad(floor, at); s.calm = calm; s.place(people); return s; }
function run(s: Squad, seconds: number, each?: () => void): void { for (let t = 0; t < seconds; t += 1 / 60) { s.tick(1 / 60); each?.(); } }
const piece = (s: Squad, id: string) => s['members'].get(id)!.piece;
/** Where a bone is, in metres for somebody of the size of a person. */
const joint = (s: Squad, id: string, name: string) => piece(s, id).actor.bones[bone(name)].getWorldPosition(new THREE.Vector3()).multiplyScalar(1.8 / SIZE);
/** How far the head of the one who carries is from the body of the other. */
function clear(s: Squad): number {
  const head = joint(s, 'a', 'Head'), body = new THREE.Line3(joint(s, 'b', 'pelvis'), joint(s, 'b', 'spine_03'));
  return body.closestPointToPoint(head, true, new THREE.Vector3()).distanceTo(head);
}
/** How close the arm that holds comes to the legs it holds. */
function free(s: Squad): number {
  const line = (id: string, from: string, to: string) => new THREE.Line3(joint(s, id, from), joint(s, id, to));
  const arm = [line('a', 'upperarm_r', 'lowerarm_r'), line('a', 'lowerarm_r', 'hand_r')];
  const legs = ['l', 'r'].flatMap(x => [line('b', `thigh_${x}`, `calf_${x}`), line('b', `calf_${x}`, `foot_${x}`)]);
  const on = new THREE.Vector3(), near = new THREE.Vector3();
  let least = Infinity;
  for (const part of arm) for (let t = 0; t <= 1; t += 0.05) for (const leg of legs) least = Math.min(least, leg.closestPointToPoint(part.at(t, on), true, near).distanceTo(on));
  return least;
}
/** The belly that is carried, seen from the shoulder it rests on. */
function resting(s: Squad): THREE.Vector3 {
  const back = -piece(s, 'a').root.rotation.y, belly = joint(s, 'b', 'pelvis').lerp(joint(s, 'b', 'spine_01'), 0.5);
  return belly.sub(joint(s, 'a', 'upperarm_r')).applyAxisAngle(new THREE.Vector3(0, 1, 0), back);
}
const turns = (s: Squad, id: string) => piece(s, id).actor.bones.map(b => b.quaternion.clone().normalize());
const hung = BONES.filter(n => /^(pelvis|spine|neck|Head|upperarm|lowerarm|thigh|calf)/.test(n));
async function lifted(carrier: Someone, carried: Someone, calm = false): Promise<Squad> {
  const s = squad(who(carrier, carried), calm);
  void s.lift('a', 'b'); run(s, 3); await Promise.resolve();
  return s;
}

describe('somebody who is carried', () => {
  beforeAll(async () => {
    await loadMoves(new Blob([readFileSync('public/art/moves.bin')]));
    await loadPack(new Blob([readFileSync('public/art/people.bin')]));
    await loadPack(new Blob([readFileSync('public/art/beasts.bin')]));
  });

  it.each([['small', 'big', small, big], ['big', 'small', big, small], ['big', 'big', big, somebody('other', 'he')]] as const)(
    'stays out of the head of a %s one who carries a %s one, standing and in every part of a step', async (_a, _b, carrier, carried) => {
      const s = await lifted(carrier, carried);
      expect(clear(s)).toBeGreaterThan(0.15);
      expect(free(s)).toBeGreaterThan(0.1);
      const from = piece(s, 'a').root.position.clone(), doing = new Set<string>();
      let least = Infinity, leg = Infinity;
      void s.walk('a', [START, BESIDE, hexAt(0, 4)]);
      run(s, 6, () => { least = Math.min(least, clear(s)); leg = Math.min(leg, free(s)); doing.add(piece(s, 'a').actor.doing); });
      expect(piece(s, 'a').root.position.distanceTo(from)).toBeGreaterThan(WIDE);
      expect(doing).toContain('walk');
      expect(least).toBeGreaterThan(0.15);
      expect(leg).toBeGreaterThan(0.1);
    });

  it('has the hand of the one who carries on the outer leg', async () => {
    const s = await lifted(small, big), hand = joint(s, 'a', 'middle_01_r');
    const leg = new THREE.Line3(joint(s, 'b', 'thigh_l'), joint(s, 'b', 'calf_l')), shin = new THREE.Line3(joint(s, 'b', 'calf_l'), joint(s, 'b', 'foot_l'));
    expect(Math.min(...[leg, shin].map(l => l.closestPointToPoint(hand, true, new THREE.Vector3()).distanceTo(hand)))).toBeLessThan(0.15);
  });

  it('lies across a carrier without the bones of a person, its hips over the middle', async () => {
    const s = await lifted(beast, big), root = piece(s, 'a').root.position;
    const hips = joint(s, 'b', 'pelvis').multiplyScalar(SIZE / 1.8).sub(root);
    expect(hips.x).toBeCloseTo(0, 3);
    expect(hips.z).toBeCloseTo(0, 3);
    expect(hips.y).toBeCloseTo(0.83 * SIZE, 3);
  });

  it('lies across the shoulders of a person when it has no bones of a person itself', async () => {
    const s = await lifted(big, beast), a = piece(s, 'a'), b = piece(s, 'b');
    expect(b.root.position.distanceTo(a.root.position)).toBeLessThan(1e-6);
    expect(b.root.rotation.y - a.root.rotation.y).toBeCloseTo(Math.PI / 2);
    expect(b.root.children[0].position.distanceTo(new THREE.Vector3(0, 0.83 * SIZE, 0))).toBeLessThan(1e-9);
    expect(a.actor.mould).toBeFalsy();
  });

  it('lets go when the one who is carried is taken off the field', async () => {
    const s = await lifted(big, small, true);
    void s.run(['b']);
    expect(piece(s, 'a').actor.mould).toBeNull();
  });

  it('hangs with head and hands below the hips, on the outside of the right shoulder', async () => {
    const s = await lifted(small, big), hips = joint(s, 'b', 'pelvis').y;
    for (const name of ['Head', 'hand_l', 'hand_r', 'foot_l', 'foot_r']) expect(joint(s, 'b', name).y, name).toBeLessThan(hips);
    const belly = resting(s);
    expect(belly.x).toBeLessThan(0);
    expect(belly.y).toBeGreaterThan(0);
    expect(joint(s, 'b', 'Head').y).toBeLessThan(joint(s, 'a', 'neck_01').y);
  });

  it('goes along with every step of the shoulder, arms swinging', async () => {
    const s = await lifted(big, small), rest = resting(s), hanging = turns(s, 'b')[bone('upperarm_r')];
    let furthest = 0, swung = 0;
    void s.walk('a', [START, BESIDE, hexAt(0, 4)]);
    run(s, 4, () => {
      furthest = Math.max(furthest, resting(s).distanceTo(rest));
      if (piece(s, 'a').actor.doing === 'walk') swung = Math.max(swung, turns(s, 'b')[bone('upperarm_r')].angleTo(hanging));
    });
    expect(furthest).toBeLessThan(0.03);
    expect(swung).toBeGreaterThan(0.02);
  });

  it('keeps the arms still in the calm setting', async () => {
    const s = await lifted(big, small, true), before = turns(s, 'b');
    void s.walk('a', [START, BESIDE]); run(s, 0.1);
    for (const n of hung) expect(turns(s, 'b')[bone(n)].angleTo(before[bone(n)]), n).toBeLessThan(1e-3);
  });

  it('is in the same pose when a saved game is opened', async () => {
    const s = await lifted(small, big), saved = squad(who(small, big, true));
    run(saved, 3);
    for (const n of hung) expect(turns(saved, 'b')[bone(n)].angleTo(turns(s, 'b')[bone(n)]), n).toBeLessThan(1e-3);
    expect(resting(saved).distanceTo(resting(s))).toBeLessThan(0.02);
  });

  it('lies on the ground once put down, every bone as after a normal fall', async () => {
    const s = await lifted(small, big), fell = squad(who(small, big));
    s.drop('a'); run(s, 3); run(fell, 3);
    const body = piece(s, 'b').root.children[0];
    expect(body.position.toArray()).toEqual([0, 0, 0]);
    expect(piece(s, 'b').root.position.y).toBe(0);
    BONES.forEach((n, i) => {
      expect(turns(s, 'b')[i].angleTo(turns(fell, 'b')[i]), n).toBeLessThan(1e-3);
      expect(piece(s, 'b').actor.bones[i].position.distanceTo(piece(fell, 'b').actor.bones[i].position), n).toBeLessThan(1e-3);
    });
    expect(piece(s, 'a').actor.mould).toBeNull();
  });
});
