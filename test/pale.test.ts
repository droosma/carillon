// The gates of the Coda are of pale metal: on a planet and on the star map, and nowhere else.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Galaxy, type SystemView } from '../src/view/galaxy.ts';
import { Landing, type Ground } from '../src/view/landing.ts';
import { geometry, loadPack } from '../src/view/models.ts';

vi.mock('../src/view/glow.ts', () => ({ glow: () => new THREE.Texture() }));

const ground: Ground = { home: false, biome: 'meadow', look: 5, silent: false, marks: [], sky: [], plots: [{ q: 0, r: 0, look: 5, land: 'gate', seen: true, core: '' }] };
const WHEELS = ['gate_small', 'call_blade', 'call_blade_out'];
const paleness = (m: THREE.Material): number => (m.userData as { uPale?: { value: number } }).uPale?.value ?? 0;
/** The things of one model that are drawn. */
const drawn = (scene: THREE.Scene, model: string): THREE.InstancedMesh[] => {
  const want = geometry(model).getAttribute('position'), out: THREE.InstancedMesh[] = [];
  scene.traverse(o => { if (o instanceof THREE.InstancedMesh && o.visible && o.geometry.getAttribute('position') === want) out.push(o); });
  return out;
};
/** How pale every instanced thing of a planet is, by the name of its model. */
const onPlanet = (l: Landing): Record<string, number> => Object.fromEntries(WHEELS.flatMap(model => drawn(l.scene, model).map(m => [model, paleness(m.material as THREE.Material)])));
const others = (l: Landing): number[] => {
  const ours = WHEELS.flatMap(model => drawn(l.scene, model)), out: number[] = [];
  l.scene.traverse(o => { if (o instanceof THREE.Mesh && !ours.includes(o as THREE.InstancedMesh)) out.push(paleness(o.material as THREE.Material)); });
  return out;
};

beforeAll(async () => {
  for (const pack of ['gate', 'terrain', 'flora', 'globes']) await loadPack(new Blob([readFileSync(`public/art/${pack}.bin`)]));
});

describe('the gate on a planet', () => {
  it('has a pale wheel and call blade in the Coda, and leaves everything else as it is', () => {
    const l = new Landing();
    l.show({ ...ground, pale: true });
    expect(onPlanet(l)).toEqual({ gate_small: 1, call_blade: 1 });
    expect(others(l).length).toBeGreaterThan(0);
    expect(others(l).every(v => v === 0)).toBe(true);
  });
  it('is right each time from the Coda to a planet of ours and back', () => {
    const l = new Landing();
    for (const [pale, mute] of [[false, false], [true, true], [false, false], [true, false]]) {
      l.show({ ...ground, pale, mute });
      expect(onPlanet(l)).toEqual({ gate_small: +pale, [mute ? 'call_blade_out' : 'call_blade']: +pale });
    }
  });
});

describe('the wheels on the star map', () => {
  const system = (i: number, coda: boolean): SystemView => ({ i, q: 0, r: 0, home: false, know: 3, part: 0, star: 'gold', look: 3 + i, planets: [{ biome: 'meadow', look: 1, left: true }], silent: false, owner: null, station: false, busy: false, coda });

  it('are pale in the Coda, and no others', () => {
    const map = new Galaxy(), cam = new THREE.PerspectiveCamera(60, 1.6, 0.01, 100);
    cam.position.set(0, 1, 0.8);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    map.update([system(0, false), system(1, true), system(2, true)], true);
    map.tick(0.016, cam);
    const wheels = drawn(map.scene, 'gate_orbit').map(m => [paleness(m.material as THREE.Material), m.count]);
    expect(wheels.sort()).toEqual([[0, 1], [1, 2]]);
  });
});
