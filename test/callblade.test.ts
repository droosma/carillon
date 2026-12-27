// The call blade on a planet: which model stands there, and how far its light has climbed.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Landing, type Ground } from '../src/view/landing.ts';
import { geometry, has, loadPack } from '../src/view/models.ts';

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

const load = async (...packs: string[]): Promise<void> => {
  for (const pack of packs) await loadPack(new Blob([readFileSync(`public/art/${pack}.bin`)]));
};
/** How many things of the ground are drawn. */
const things = (l: Landing): number =>
  (l as unknown as { root: THREE.Group }).root.children.reduce((n, m) => n + (m as THREE.InstancedMesh).count, 0);

beforeAll(() => load('gate', 'terrain'));

// has to run first: a pack that is loaded stays loaded
describe('a planet while the pack of its flora is not there', () => {
  it('makes room for people and leaves out what it has no art for', () => {
    const l = new Landing();
    l.show(ground);
    const art = l.site!.art;
    expect(art.props.some(p => !has(p.model))).toBe(true);
    expect(() => l.makeRoom([[0, 0, 0.3]])).not.toThrow();
    expect(stands(l, art.gate.model)).toBe(true);
  });
});

describe('a planet with all its art', () => {
  beforeAll(() => load('flora'));
  it('draws the tile, the gate, the blade and everything that grows there', () => {
    const l = new Landing();
    l.show(ground);
    const { props } = l.site!.art;
    expect(props.length).toBeGreaterThan(0);
    expect(things(l)).toBe(3 + props.length);
  });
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
