// The field of a battle on the ground of a planet: what the picture puts there is what the rules say.
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { HEXES, hexAt, makeField, next } from '../src/core/battle/field.ts';
import { arena, hexUnder, WIDE, type Arena } from '../src/view/arena.ts';
import { compose, EDGE, hexDist, lightsOf, type Diorama, type Placed } from '../src/view/diorama.ts';
import { Landing, type Ground } from '../src/view/landing.ts';
import { geometry, groundAt, loadPack } from '../src/view/models.ts';
import { recipeFor } from '../src/view/recipes/index.ts';

// the soft spot of light is painted on a canvas, which there is none of here
vi.mock('../src/view/glow.ts', () => ({ glow: () => new THREE.Texture() }));

beforeAll(async () => {
  for (const file of readdirSync('tools/art/models').filter(f => f.endsWith('.ts'))) await loadPack(new Blob([readFileSync(`public/art/${file.replace(/ts$/, 'bin')}`)]));
});

/** The corners of a model where it stands. */
function corners(p: Placed): THREE.Vector3[] {
  const at = geometry(p.model).getAttribute('position'), m = new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx ?? 0, p.ry, 0)), new THREE.Vector3(p.s, p.s, p.s));
  return Array.from({ length: at.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(m));
}
const ground = (art: Diorama, x: number, z: number): number => {
  const c = Math.cos(art.tile.ry), n = Math.sin(art.tile.ry);
  return groundAt(art.tile.model, x * c - z * n, x * n + z * c);
};
const isGate = (i: number): boolean => HEXES[i][1] === 0 && Math.abs(HEXES[i][0]) <= 2;

/** The steps that the ground of a kind of planet has of itself, under the field: ice has ridges, salt has basins, the dry city has streets below the street. */
const STEP = { meadow: 0.06, lantern: 0.06, rime: 0.11, salt: 0.09, drowned: 0.19, reef: 0.06 };

describe.each(['meadow', 'lantern', 'rime', 'salt', 'drowned', 'reef'] as const)('the field of a battle on a %s planet', biome => {
  const planets = () => Array.from({ length: 40 }, (_, i) => {
    const seed = i * 977 + 1, art = compose({ biome, seed, marks: i % 4 ? [] : [{ model: 'great_bell' }] }), field = makeField(seed);
    return { seed, art, field, a: arena(art, field, seed, biome) };
  });
  let all: ReturnType<typeof planets>;
  beforeAll(() => { all = planets(); });

  /** The things on the field, by the hexagon under the middle of their model. */
  const onField = (a: Arena): Map<number, Placed[]> => {
    const by = new Map<number, Placed[]>();
    for (const p of a.props) {
      const mid = new THREE.Box3().setFromPoints(corners(p)).getCenter(new THREE.Vector3()), i = hexUnder(a, mid.x, mid.z);
      if (i >= 0) by.set(i, [...(by.get(i) ?? []), p]);
    }
    return by;
  };

  it('has exactly one thing in the middle of every low and tall hexagon, and none elsewhere', () => {
    for (const { a, field, seed } of all) {
      const by = onField(a);
      HEXES.forEach((_, i) => {
        const want = field.kind[i] && !isGate(i) && i !== field.blade ? 1 : 0, here = by.get(i) ?? [];
        expect(here.length, `seed ${seed}, hexagon ${HEXES[i]}`).toBe(want);
        for (const p of here) {
          const mid = new THREE.Box3().setFromPoints(corners(p)).getCenter(new THREE.Vector3());
          expect(Math.hypot(mid.x - a.at[i].x, mid.z - a.at[i].z), p.model).toBeLessThan(0.02);
        }
      });
    }
  });

  it('has exactly the lights of what stands there', () => {
    for (const { a, seed } of all) expect(a.lights, `seed ${seed}`).toEqual(a.props.flatMap(p => lightsOf(recipeFor(biome), p)));
    // a lantern planet has plants that glow, some of which make way for the field
    if (biome === 'lantern') expect(all.some(({ a, art }) => art.lights.some(l => !a.lights.includes(l)))).toBe(true);
  });

  it('has things of the right size that stay on their own hexagon', () => {
    for (const { a, field, seed } of all) {
      for (const [i, [p]] of onField(a)) {
        const points = corners(p), box = new THREE.Box3().setFromPoints(points), where = `seed ${seed}, ${p.model}`;
        const high = box.max.y - a.at[i].y;
        const local = points.map(v => v.clone().sub(new THREE.Vector3(p.x, 0, p.z)).applyAxisAngle(new THREE.Vector3(0, 1, 0), -p.ry));
        const own = new THREE.Box3().setFromPoints(local), across = Math.max(own.max.x - own.min.x, own.max.z - own.min.z);
        expect(high, where).toBeGreaterThanOrEqual(field.kind[i] === 1 ? 0.05 : 0.15);
        expect(high, where).toBeLessThanOrEqual(field.kind[i] === 1 ? 0.07 : 0.24);
        if (field.kind[i] === 1) expect(across, where).toBeGreaterThanOrEqual(0.1);
        expect(across, where).toBeLessThanOrEqual(field.kind[i] === 1 ? 0.13 : 0.14);
        const h = a.at[i];
        for (const n of next(i).filter(n => n >= 0)) {
          const dx = (a.at[n].x - h.x) / WIDE, dz = (a.at[n].z - h.z) / WIDE;
          expect(Math.max(...points.map(v => (v.x - h.x) * dx + (v.z - h.z) * dz)), where).toBeLessThanOrEqual(WIDE / 2 + 0.02);
        }
      }
    }
  });

  it('leaves room for a person on every open hexagon', () => {
    for (const { a, art, field, seed } of all) {
      const points = [...a.props, a.blade, art.gate].flatMap(p => corners(p).map(v => ({ v, model: p.model })));
      // what is under the ground, as the foundation of the gate, is in nobody's way
      const low = points.filter(({ v }) => { const up = v.y - ground(art, v.x, v.z); return up > 0.005 && up < 0.2; });
      HEXES.forEach((_, i) => {
        if (field.kind[i]) return;
        const near = low.filter(({ v }) => Math.hypot(v.x - a.at[i].x, v.z - a.at[i].z) < 0.04);
        expect([...new Set(near.map(p => p.model))], `seed ${seed}, hexagon ${HEXES[i]}`).toEqual([]);
      });
    }
  });

  it('stands the blade on its hexagon, on the side where it was, leaning at the gate', () => {
    for (const { a, art, field } of all) {
      const side = (p: { x: number; z: number }) => (p.x - art.gate.x) * Math.cos(art.gate.ry) - (p.z - art.gate.z) * Math.sin(art.gate.ry);
      expect(hexUnder(a, a.blade.x, a.blade.z)).toBe(field.blade);
      expect(Math.sign(side(a.blade))).toBe(Math.sign(side(art.blade!)));
      const [q, r] = HEXES[field.blade];
      expect(a.mirror).toBe(Math.sign(q + r / 2) !== Math.sign(side(art.blade!)));
      const far = Math.hypot(a.blade.x - art.gate.x, a.blade.z - art.gate.z);
      expect(Math.cos(a.blade.ry) * (art.gate.x - a.blade.x) - Math.sin(a.blade.ry) * (art.gate.z - a.blade.z)).toBeCloseTo(far, 6);
    }
    expect(new Set(all.map(p => p.a.mirror)).size).toBe(2);
  });

  it('keeps neighbours as neighbours, on the tile and at nearly the same height', () => {
    for (const { a, seed } of all) {
      HEXES.forEach((_, i) => {
        const h = a.at[i], where = `seed ${seed}, hexagon ${HEXES[i]}`;
        expect(hexUnder(a, h.x, h.z), where).toBe(i);
        expect(hexDist(h.x, h.z), where).toBeLessThanOrEqual(EDGE);
        for (const n of next(i).filter(n => n >= 0)) {
          expect(Math.hypot(a.at[n].x - h.x, a.at[n].z - h.z), where).toBeCloseTo(WIDE, 4);
          expect(Math.abs(a.at[n].y - h.y), where).toBeLessThanOrEqual(STEP[biome]);
        }
      });
      expect(hexUnder(a, a.at[hexAt(0, 0)].x + 2, a.at[hexAt(0, 0)].z)).toBe(-1);
    }
  });

  it('has cover of its own, two kinds of low and two of tall', () => {
    const used = [1, 2].map(k => new Set(all.flatMap(({ a, field }) => [...onField(a)].filter(([i]) => field.kind[i] === k).map(([, [p]]) => p.model))));
    for (const models of used) {
      expect(models.size).toBeGreaterThanOrEqual(2);
      if (biome !== 'meadow') for (const model of models) expect(model.startsWith(`${biome}_`), model).toBe(true);
    }
  });

  it('costs no more draw calls than the landing without a battle', () => {
    const l = new Landing(), calls = () => (l as unknown as { root: THREE.Group }).root.children.length;
    for (const { seed, field } of all) {
      const planet: Ground = { home: false, biome, look: seed, silent: false, marks: [], sky: [], plots: [{ q: 0, r: 0, look: seed, land: 'gate', seen: true, core: '' }] };
      l.show(planet);
      const bare = calls();
      l.show({ ...planet, field });
      expect(calls(), `seed ${seed}`).toBeLessThanOrEqual(bare);
    }
  });

  it('is what the landing shows, also on a slower machine and with people there', () => {
    const { seed, field } = all[1];
    const planet: Ground = { home: false, biome, look: seed, silent: false, marks: [], sky: [], plots: [{ q: 0, r: 0, look: seed, land: 'gate', seen: true, core: '' }] };
    const l = new Landing(), drawn = () => (l as unknown as { root: THREE.Group }).root.children.reduce((n, m) => n + (m as THREE.InstancedMesh).count, 0);
    l.show(planet);
    const bare = l.site!.art;
    l.show({ ...planet, field });
    const art = l.site!.art, a = arena(bare, field, seed, biome);
    expect([art.props, art.lights, art.blade, art.gate]).toEqual([a.props, a.lights, a.blade, bare.gate]);
    l.lean = true;
    l.makeRoom([[0, 0, 2]]);
    expect(drawn()).toBe(3 + a.props.length);
    l.show(planet);
    expect(l.site!.art).toEqual(bare);
  });
});
