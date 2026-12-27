import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { Company } from '../src/view/company.ts';
import { Cutaway } from '../src/view/cutaway.ts';
import { ChamberFloor } from '../src/view/floor.ts';

vi.mock('../src/view/figures.ts', async original => {
  const { Group } = await import('three');
  class Piece {
    readonly root = new Group();
    readonly id: string;
    down = false;
    constructor(id: string) { this.id = id; }
    put(): void {}
    walk(): void {}
    look(): void {}
    turn(): void {}
    act(): void {}
    leave(): void {}
    release(): void {}
    fall(): void { this.down = true; }
  }
  return { ...await original<object>(), Piece, person: () => null, creature: () => null, modelsFor: (who: string) => (who ? [who] : []), roomOf: () => 0.255 };
});

const run = (base: Cutaway, seconds: number): void => { for (let t = 0; t < seconds; t += 0.05) base.tick(0.05); };

function chamber(): { base: Cutaway; company: Company } {
  const base = new Cutaway(), floor = new ChamberFloor(base);
  Object.defineProperty(floor, 'ready', { value: true });
  floor.spot = (side, out) => new THREE.Vector3(side, 0, out);
  floor.height = () => 0;
  floor.tops = () => () => -9;
  return { base, company: new Company(floor) };
}

describe('the gate in the base', () => {
  it('is dark at rest, and its light is low but not out', () => {
    const { base } = chamber();
    run(base, 1);
    expect(base.water.shine.value).toBe(0);
    const light = base.scene.children.find((o): o is THREE.PointLight => o instanceof THREE.PointLight)!;
    expect(light.intensity).toBeGreaterThan(0);
    expect(light.intensity).toBeLessThan(0.1);
  });

  it('shines within about a quarter of a second when somebody comes through', () => {
    const { base, company } = chamber();
    company.meet('bailiffs', 3);
    run(base, 0.1);
    expect(base.water.shine.value).toBeGreaterThan(0);
    expect(base.water.shine.value).toBeLessThan(1);
    run(base, 0.2);
    expect(base.water.shine.value).toBe(1);
  });

  for (const [how, close] of [
    ['the chamber is purged', (c: Company) => c.sweep()],
    ['they are sent away', (c: Company) => c.meet('')],
    ['the chamber is cleared', (c: Company) => c.clear()],
  ] as const) it(`goes dark again when ${how}`, () => {
    const { base, company } = chamber();
    company.meet('bailiffs', 3);
    run(base, 0.5);
    close(company);
    run(base, 0.5);
    expect(base.water.shine.value).toBe(0);
  });
});
