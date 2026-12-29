// Where those who train stand in the hall: never two on one spot, whoever started first.
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { Cutaway, type Slot } from '../src/view/cutaway.ts';

interface Stands { id: string; x: number; z: number }
const rooms = vi.hoisted(() => ({ shifts: [] as { walkers: { piece: { id: string }; job?: { x: number; z: number } }[] }[] }));

vi.mock('../src/view/models.ts', async original => ({ ...await original<object>(), has: (name: string) => name === 'room_drill' }));
vi.mock('../src/view/figures.ts', async original => ({ ...await original<object>(), person: () => null }));
vi.mock('../src/view/life-base.ts', async original => {
  const { BufferGeometry, Object3D } = await import('three');
  class Shift {
    walkers: { piece: { id: string; actor: unknown }; root: InstanceType<typeof Object3D>; job?: { x: number; z: number } }[] = [];
    constructor() { rooms.shifts.push(this); }
    add(id: string, _: unknown, o: { job?: { x: number; z: number } }) { const w = { piece: { id, actor: null }, root: new Object3D(), job: o.job }; this.walkers.push(w); return w; }
    keep(ids: Set<string>): void { this.walkers = this.walkers.filter(w => ids.has(w.piece.id)); }
    clear(): void { this.walkers = []; }
    tick(): void {}
  }
  return { ...await original<object>(), Shift, STAFF: {}, VENTS: {}, WELDS: {}, Workings: class {}, takeApart: () => ({ still: new BufferGeometry() }) };
});

const hall = (...who: string[]): Slot => ({ model: 'room_drill', people: who.map(id => ({ id, trains: { act: 'push' } })) as unknown as Slot['people'] });
/** Show these in turn, and say after each where they stand. */
function seen(...turns: string[][]): Stands[][] {
  rooms.shifts.length = 0;
  const base = new Cutaway(), slots = (base as unknown as { slots: object[] }).slots;
  slots.push(...[0, 1].map(() => ({ at: new THREE.Vector3(), mesh: null, model: '', workings: null, shift: null, key: '' })));
  return turns.map(t => { base.set({ model: '', people: [] }, [hall(...t)]); return rooms.shifts[0].walkers.map(w => ({ id: w.piece.id.split(' ')[0], x: w.job!.x, z: w.job!.z })); });
}

describe('two who train on their own', () => {
  it.each([
    ['the later of the crew starts first', [['b'], ['a', 'b']]],
    ['the earlier of the crew starts first', [['a'], ['a', 'b']]],
    ['one finishes and a third starts', [['a', 'b'], ['b'], ['b', 'c']]],
  ])('never share a spot when %s', (_, turns) => {
    for (const [n, stands] of seen(...turns).entries()) {
      expect(stands.map(s => s.id).sort()).toEqual(turns[n]);
      expect(new Set(stands.map(s => `${s.x} ${s.z}`)).size).toBe(stands.length);
    }
  });
});
