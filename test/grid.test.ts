import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { HEXES, hexAt, next } from '../src/core/battle/field.ts';
import type { Field } from '../src/core/types.ts';
import { Grid, type Mark } from '../src/view/grid.ts';

const at = (mirror: boolean) => HEXES.map(([q, r]) => ({ x: (mirror ? -1 : 1) * 0.12 * (q + r / 2), y: 0.3, z: 0.12 * 0.866 * r }));
const middle = hexAt(0, 2), low = next(middle)[0], tall = next(middle)[3];
const field: Field = { kind: HEXES.map((_, i) => (i === low ? 1 : i === tall ? 2 : 0)), blade: hexAt(1, 1) };
const sides = next(middle).map(n => field.kind[n]);
const marks = (over: Record<number, Mark> = {}): Mark[] => HEXES.map((_, i) => over[i] ?? 'none');

const parts = (g: Grid) => g.root.children as [THREE.InstancedMesh, THREE.InstancedMesh, THREE.Mesh, THREE.Mesh];
const drawn = (g: Grid): number[] => {
  const [hexes] = parts(g), m = new THREE.Matrix4();
  if (!hexes.visible) return [];
  return HEXES.map((_, i) => i).filter(i => { hexes.getMatrixAt(i, m); return m.determinant() !== 0; });
};

describe('the grid on the ground of a battle', () => {
  it('draws nothing for a hexagon that says nothing', () => {
    const g = new Grid(at(false), field);
    g.show(marks(), -1, -1);
    expect(drawn(g)).toEqual([]);
    g.show(marks({ 3: 'near', 9: 'far' }), 20, 30);
    expect(drawn(g)).toEqual([3, 9, 20, 30]);
    g.show(marks({ 9: 'far' }), -1, -1);
    expect(drawn(g)).toEqual([9]);
  });

  it('changes only what differs', () => {
    const g = new Grid(at(false), field), [hexes] = parts(g);
    const look = hexes.geometry.getAttribute('aLook') as THREE.InstancedBufferAttribute;
    g.show(marks({ 3: 'near', 9: 'far' }), -1, -1);
    const versions = [look.version, hexes.instanceMatrix.version];
    g.show(marks({ 3: 'near', 9: 'far' }), -1, -1);
    expect([look.version, hexes.instanceMatrix.version]).toEqual(versions);
    look.clearUpdateRanges();
    hexes.instanceMatrix.clearUpdateRanges();
    g.show(marks({ 3: 'near', 9: 'danger' }), -1, -1);
    expect(look.updateRanges).toEqual([{ start: 27, count: 3 }]);
    expect(hexes.instanceMatrix.updateRanges).toEqual([{ start: 144, count: 16 }]);
    expect(look.version).toBeGreaterThan(versions[0]);
    g.show(marks({ 3: 'far', 9: 'danger' }), -1, -1);
    expect(look.updateRanges.map(r => r.start)).toEqual([27, 9]);
  });

  it.each([false, true])('puts a low and a high shield on the right sides (mirror: %s)', mirror => {
    const places = at(mirror), g = new Grid(places, field), [, bars] = parts(g);
    g.shields(middle, sides);
    expect(bars.count).toBe(2);
    const found = [0, 1].map(k => {
      const m = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Quaternion();
      bars.getMatrixAt(k, m); m.decompose(p, q, s);
      const side = [low, tall].find(n => Math.hypot(p.x - (places[n].x + places[middle].x) / 2, p.z - (places[n].z + places[middle].z) / 2) < 0.01);
      const along = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
      expect(along.x * (places[side!].x - places[middle].x) + along.z * (places[side!].z - places[middle].z)).toBeCloseTo(0, 6);
      return { side, high: s.y };
    });
    const height = (n: number) => found.find(f => f.side === n)!.high;
    expect(height(tall)).toBeGreaterThan(height(low) * 2);
    g.shields(middle, [0, 0, 0, 0, 0, 0]);
    expect([bars.count, bars.visible]).toEqual([0, false]);
  });

  it('draws all of it with four draw calls, and only what was asked for', () => {
    const g = new Grid(at(false), field), [, , walk, sight] = parts(g);
    expect(g.root.children).toHaveLength(4);
    g.way([middle, next(middle)[1]]);
    g.line(middle, hexAt(0, -3), false);
    expect([walk.visible, sight.visible]).toEqual([true, true]);
    g.way([]);
    g.line(-1, -1, true);
    expect([walk.visible, sight.visible]).toEqual([false, false]);
  });

  it('stands still in calm mode', () => {
    const g = new Grid(at(false), field), [hexes] = parts(g), time = (hexes.material as THREE.ShaderMaterial).uniforms.uTime;
    g.tick(0.5);
    g.calm = true;
    g.tick(0.5);
    expect(time.value).toBe(0.5);
  });

  it('leaves nothing in the scene when it is disposed', () => {
    const g = new Grid(at(false), field), scene = new THREE.Scene();
    scene.add(g.root);
    g.show(marks({ 3: 'aim' }), -1, -1);
    g.dispose();
    expect(scene.children).toEqual([]);
    expect(g.root.children).toEqual([]);
  });
});
