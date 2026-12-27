// The call blade on a planet: which model stands there, and how far its light has climbed.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Landing, type Ground } from '../src/view/landing.ts';
import { geometry, loadPack } from '../src/view/models.ts';

// the soft spot of light is painted on a canvas, which there is none of here
vi.mock('../src/view/glow.ts', () => ({ glow: () => new THREE.Texture() }));

const ground: Ground = { home: false, biome: 'meadow', look: 5, silent: false, marks: [], sky: [], plots: [{ q: 0, r: 0, look: 5, land: 'gate', seen: true, core: '' }] };
/** Is a model of that name among the things that are drawn? */
const stands = (l: Landing, model: string): boolean => {
  const want = geometry(model).getAttribute('position');
  let found = false;
  l.scene.traverse(o => { found ||= o instanceof THREE.InstancedMesh && o.geometry.getAttribute('position') === want; });
  return found;
};
type Blade = { uFlat: { value: THREE.Vector3 }; uClimb: { value: number } };

beforeAll(async () => {
  for (const pack of ['gate', 'terrain', 'flora']) await loadPack(new Blob([readFileSync(`public/art/${pack}.bin`)]));
});

describe('the call blade on a planet', () => {
  it('is the broken one when it is out, and a change of that alone builds the planet again', () => {
    const l = new Landing();
    l.show(ground);
    expect([stands(l, 'call_blade'), stands(l, 'call_blade_out')]).toEqual([true, false]);
    const before = l.site;
    l.show({ ...ground, mute: true });
    expect(l.site).not.toBe(before);
    expect([stands(l, 'call_blade'), stands(l, 'call_blade_out')]).toEqual([false, true]);
  });
  it('is lit from the foot upwards, never beyond the tip', () => {
    const l = new Landing();
    l.show(ground);
    const own = (l as unknown as { blade: THREE.Material }).blade.userData as Blade,
      height = (part: number): number => { l.call(part); return own.uClimb.value; },
      [dark, half, full] = [0, 3 / 7, 1].map(height);
    expect(half).toBeGreaterThan(dark);
    expect(full).toBeGreaterThan(half);
    expect(height(2)).toBe(full);
    expect(full).toBeLessThan(geometry('call_blade').boundingBox?.max.y ?? 0.5);
    expect(own.uFlat.value.z).toBeGreaterThan(0);
  });
});
