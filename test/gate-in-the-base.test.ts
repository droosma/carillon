import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { startRaid } from '../src/core/week.ts';
import { act, begin, ui } from '../src/ui/session.ts';
import { loadRest, openTheatre, sync, theatre } from '../src/ui/stage.ts';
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

vi.mock('../src/view/theatre.ts', () => ({
  Theatre: class {
    film = {};
    place = 'station';
    company = { clear(): void {} };
    siege = {};
    map = { hub: -1, update(): void {} };
    station = { set(): void {} };
    async load(): Promise<void> {}
    async more(): Promise<void> {}
    use(): void {}
    start(): void {}
    far(): void {}
    choose(): void {}
    toChamber(): void {}
  },
}));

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

async function attack(): Promise<{ s: ReturnType<typeof begin>; company: Company; base: Cutaway }> {
  const { base, company } = chamber();
  await openTheatre({} as HTMLCanvasElement, () => {});
  await loadRest(() => {});
  Object.assign(theatre, { siege: company });
  const s = begin('standard', true, 7);
  s.queue = [];
  startRaid(s, 'bailiffs');
  ui.stage = 'game';
  ui.guard = [...s.raid!.defenders];
  return { s, company, base };
}

describe('the gate in the base during an attack', () => {
  it('is open from the muster until the clash is over, even with attackers still standing', async () => {
    const { s, company, base } = await attack();
    const shine = (): number => { sync(); run(base, 0.5); return base.water.shine.value; };

    expect(s.raid!.step).toBe('muster');
    expect(shine()).toBe(1);

    expect(act({ do: 'muster', team: ui.guard }).ok).toBe(true);
    expect(s.raid!.clash!.over).toBeFalsy();
    expect(shine()).toBe(1);

    s.raid!.clash!.over = 'lost';
    expect(s.raid!.clash!.resolve).toBeGreaterThan(0);
    expect(shine()).toBe(0);
    expect(shine()).toBe(0);
  });

  it('leaves nobody of the attackers in the chamber after a purge, also when the picture is drawn again', async () => {
    const { s, company } = await attack();
    sync();
    expect(act({ do: 'muster', team: ui.guard }).ok).toBe(true);
    s.raid!.clash!.resolve = 1;
    sync();
    expect(company.theirs().length).toBeGreaterThan(0);

    expect(act({ do: 'last_resort' }).ok).toBe(true);
    sync();
    expect(company.theirs()).toEqual([]);
    sync();
    expect(company.theirs()).toEqual([]);
  });

  it('keeps the attackers in the chamber after a fight that was lost without a purge', async () => {
    const { s, company } = await attack();
    sync();
    expect(act({ do: 'muster', team: ui.guard }).ok).toBe(true);
    sync();
    s.raid!.clash!.over = 'lost';
    sync();
    sync();
    expect(company.theirs().length).toBeGreaterThan(0);
  });
});
