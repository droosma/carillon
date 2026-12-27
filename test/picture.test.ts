import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { BiomeId } from '../src/core/ids.ts';
import { Company } from '../src/view/company.ts';
import { compose, EDGE, hexDist, type Look, type Placed } from '../src/view/diorama.ts';
import { gone, Piece } from '../src/view/figures.ts';
import type { Floor as Stage } from '../src/view/floor.ts';
import { frames } from '../src/view/frames.ts';
import { Galaxy, seat, toward } from '../src/view/galaxy.ts';
import { homeTile } from '../src/view/home.ts';
import { Floor } from '../src/view/life-ground.ts';
import { layFloor } from '../src/view/life-works.ts';
import { geometry, has, loadPack } from '../src/view/models.ts';
import { loadMoves } from '../src/view/moves.ts';
import { RISE, surfaceMaterial } from '../src/view/surface.ts';
import { Theatre } from '../src/view/theatre.ts';

/** A floor like that of a planet with things standing about, the same one as in tools/checks/floor.mjs. */
function floor(seed: number): { f: Floor; r: () => number } {
  let q = seed * 7919 + 1;
  const f = new Floor(5, 0.05, -9), r = () => (q = (q * 48271) % 2147483647) / 2147483647, a = r() * 9, b = r() * 9, tall = r() < 0.4 ? 0 : r() * 0.05;
  for (let i = 0; i < f.high.length; i++) {
    const x = f.x(i), z = f.z(i);
    f.high[i] = tall * (Math.sin(x * 1.7 + a) + Math.cos(z * 2.1 + b));
    if (Math.hypot(x, z) > 4.3) f.shut[i] = 1;
  }
  for (let i = 0; i < 25; i++) f.block((r() - 0.5) * 7, (r() - 0.5) * 7, 0.03 + r() * 0.12);
  f.settle();
  return { f, r };
}

describe('the path-finder', () => {
  it('ends, also on the floors where it used to run away', () => {
    const { f, r } = floor(4), inner = f as unknown as { push: (q: number, v: number) => void }, push = inner.push.bind(f);
    let n = 0;
    inner.push = (q, v) => { if (++n > 100_000) throw new Error('ran away'); push(q, v); };
    for (let k = 0; k < 12; k++) {
      n = 0;
      const from = [(r() - 0.5) * 6, (r() - 0.5) * 6], to = [(r() - 0.5) * 6, (r() - 0.5) * 6];
      expect(f.way(from[0], from[1], to[0], to[1], 0.055, 0.42, 0.25), `route ${k}`).not.toBeNull();
    }
  });
});

describe('the picture', () => {
  afterEach(() => { vi.restoreAllMocks(); });
  it('goes on after a frame that went wrong, and says so once', () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {}), drawn: number[] = [];
    let again: ((t: number) => void) | null = null, n = 0;
    frames(dt => { if (++n === 2 || n === 3) throw new RangeError('Invalid array length'); drawn.push(dt); }, f => { again = f; }, 0);
    for (const t of [50, 100, 150, 200, 5000]) { const now = again!; again = null; now(t); expect(again).not.toBeNull(); }
    expect(drawn).toEqual([0.05, 0.05, 0.1]);
    expect(said).toHaveBeenCalledTimes(1);
  });
});

describe('leaving', () => {
  beforeAll(() => loadMoves(new Blob([readFileSync('public/art/moves.bin')])));
  /** A figure without a model: one mesh, and a skeleton that does nothing. */
  function somebody(shared: THREE.Material): { piece: Piece; mesh: THREE.Mesh; body: THREE.Group } {
    const body = new THREE.Group(), mesh = new THREE.Mesh(new THREE.BufferGeometry(), shared);
    mesh.castShadow = true; body.add(mesh); body.userData.actor = { tick: () => {}, play: () => {}, pace: () => {}, doing: 'walk' };
    return { piece: new Piece('somebody', body, 0.5), mesh, body };
  }
  const worn = (mesh: THREE.Mesh) => (mesh.material as THREE.Material).userData as { uFade: { value: number }; uLeave: { value: THREE.Vector4 } };

  it('takes a second', () => {
    expect([gone(0), gone(0.5), gone(3)]).toEqual([0, 0.5, 1]);
  });
  it('fades without getting smaller, on a material of their own', () => {
    const shared = surfaceMaterial({ figure: true }), { piece, mesh, body } = somebody(shared);
    piece.leave(); piece.tick(0.25);
    expect(mesh.material).not.toBe(shared);
    expect(worn(mesh).uFade.value).toBe(0.25);
    expect(mesh.castShadow).toBe(true);
    piece.tick(0.5);
    expect(mesh.castShadow).toBe(false);
    piece.tick(0.5);
    expect(body.visible).toBe(false);
    expect(body.scale.x).toBe(0.5);
    expect(shared.userData.uFade.value).toBe(0);
    piece.release();
    expect(mesh.material).toBe(shared);
    expect(mesh.castShadow).toBe(true);
  });
  it('takes what they carry with them', () => {
    const shared = surfaceMaterial({ figure: true }), { piece, mesh, body } = somebody(shared);
    const tool = new THREE.Mesh(new THREE.BufferGeometry(), shared), other = new THREE.Mesh(new THREE.BufferGeometry(), surfaceMaterial({ figure: true }));
    body.add(tool, other); piece.leave(); piece.tick(0.5);
    expect(tool.material).toBe(mesh.material);
    expect([worn(tool).uFade.value, worn(other).uFade.value]).toEqual([0.5, 0.5]);
  });
  it('through a door ends at its water, and is not faded on the way there', () => {
    const { piece, mesh, body } = somebody(surfaceMaterial({ figure: true }));
    piece.put(new THREE.Vector3(0, 0, 1), 0); piece.walk(new THREE.Vector3(0, 0, -0.4));
    piece.leave({ at: new THREE.Vector3(), way: new THREE.Vector3(0, 0, -1) });
    expect(worn(mesh).uLeave.value.toArray()).toEqual([0, 0, -1, 0]);
    piece.tick(0.1);
    expect(worn(mesh).uFade.value).toBe(0);
    for (let i = 0; i < 100 && !piece.resting; i++) piece.tick(0.1);
    expect(mesh.castShadow).toBe(false);
    for (let i = 0; i < 11; i++) piece.tick(0.1);
    expect(body.visible).toBe(false);
    expect(body.scale.x).toBe(0.5);
  });

  /** A company on bare, level ground, with the gate at the middle and its front towards +z. */
  function company(): Company {
    const stage = { gain: 1, scene: new THREE.Scene(), ready: true, size: 0.5, facing: 0, spot: (x: number, z: number) => new THREE.Vector3(x, 0, z), height: () => 0, stir: () => {}, clear: () => {}, door: () => {} };
    return new Company(stage as unknown as Stage);
  }
  function standing(x: number, z: number): { piece: Piece; body: THREE.Group } {
    const { piece, body } = somebody(surfaceMaterial({ figure: true }));
    piece.put(new THREE.Vector3(x, 0, z), 0); return { piece, body };
  }

  it('knows how long a walk still takes, the wait included', () => {
    const { piece } = standing(0, 1), { piece: waiting } = standing(0, 1), to = new THREE.Vector3();
    expect(piece.due).toBe(0);
    piece.walk(to); waiting.walk(to, { wait: 2 });
    expect(waiting.due).toBeCloseTo(piece.due + 2);
    const all = waiting.due;
    waiting.tick(0.5);
    expect(waiting.due).toBeCloseTo(all - 0.5);
    for (let i = 0; i < 1000 && !waiting.resting; i++) waiting.tick(0.1);
    expect(waiting.due).toBe(0);
  });
  it('is over for the team when the last of them has arrived', () => {
    const c = company(), first = standing(0, 1).piece, last = standing(0.3, 1).piece;
    c['team'].set('first', first); c['team'].set('last', last); c.exit();
    expect(last.due).toBeGreaterThan(first.due);
    expect(c.walking).toBeCloseTo(last.due + 0.1);
    for (let t = c.walking; t > 0; t -= 0.05) c.tick(0.05);
    expect([first.resting, last.resting]).toEqual([true, true]);
    expect(c.walking).toBeCloseTo(0.1);
  });
  it('turns those who are dismissed away from the team, and fades them', () => {
    const c = company(), { piece, body } = standing(0, 2);
    c['team'].set('ours', standing(0, 1).piece); c['others'].push(piece); c['about'] = 'them';
    c.meet('');
    for (let i = 0; i < 100; i++) c.tick(0.05);
    expect(piece.root.position.z).toBeCloseTo(2.3);
    expect(body.visible).toBe(false);
  });
  it('lets those who are swept out go on into the water when they are dismissed', () => {
    const c = company(), { piece, body } = standing(0, 2);
    c['team'].set('ours', standing(0, 1).piece); c['others'].push(piece); c['about'] = 'them';
    c.sweep(); c.tick(0.5); c.meet('');
    for (let i = 0; i < 200; i++) c.tick(0.05);
    expect(piece.root.position.z).toBeLessThan(0);
    expect(body.visible).toBe(false);
  });
});

describe('a gate on the star map', () => {
  it('ends round its water, whether it is selected, pointed at or neither', () => {
    for (const mood of [0, 0.6, 1]) expect(seat(0.05, mood) + RISE * mood, `mood ${mood}`).toBeCloseTo(0.05, 6);
  });
  it('opens and goes dark again in about a quarter of a second', () => {
    expect(toward(0, true, 0.25)).toBeGreaterThan(0.9);
    expect(toward(1, false, 0.25)).toBeLessThan(0.1);
  });
  it('gets as far in ten short frames as in one long one', () => {
    let now = 0;
    for (let k = 0; k < 10; k++) now = toward(now, true, 0.05);
    expect(Math.abs(now - toward(0, true, 0.5))).toBeLessThan(0.02);
  });
  it('is at rest, open or dark, when the map comes back on the screen', () => {
    const places = new Map([0, 1].map(i => [i, { shine: 0.4, open: false }])), map = Object.assign(Object.create(Galaxy.prototype) as Galaxy, { places });
    map.open(1, true);
    expect(places.get(1)).toEqual({ shine: 0.4, open: true });
    const theatre = Object.assign(Object.create(Theatre.prototype) as Theatre, { map, place: 'world', times: [], dip: () => {}, eye: () => ({}), film: { use: () => {} }, canvas: { style: {} } });
    (theatre as unknown as { go(p: string): void }).go('map');
    expect([places.get(0)!.shine, places.get(1)!.shine]).toEqual([0, 1]);
  });
});

const BIOMES: BiomeId[] = ['meadow', 'lantern', 'glass', 'rime', 'drowned', 'salt', 'storm', 'works', 'reef', 'hulk'];
const planets = (biome: BiomeId): Look[] => Array.from({ length: 40 }, (_, i) => ({ biome, seed: i * 977 + 1, marks: i % 4 ? [] : [{ model: 'great_bell' }] }));

/** Is this point inside the box round that part of a thing that is as low as the blade? */
function inside(p: Placed, x: number, z: number): boolean {
  if (p.y > 0.4 || !has(p.model)) return false;
  const at = geometry(p.model).getAttribute('position'), v = new THREE.Vector3(), box = new THREE.Box2();
  for (let i = 0; i < at.count; i++) if (v.fromBufferAttribute(at, i).y * p.s >= 0.03 && v.y * p.s <= 0.15) box.expandByPoint(new THREE.Vector2(v.x, v.z));
  v.set(x - p.x, 0, z - p.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), -p.ry).divideScalar(p.s);
  return box.containsPoint(new THREE.Vector2(v.x, v.z));
}

describe('the call blade beside a gate', () => {
  // no packs are loaded yet: the layout is compared without the art, so that a rebuilt model does not change it
  it('leaves everything else on every planet where it was', () => {
    const layout = (look: Look): string => {
      const { tile, props, gate, lights, spots } = compose(look);
      return JSON.stringify({ tile, props, gate, lights, spots }, (_, v) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v));
    };
    expect(Object.fromEntries(BIOMES.map(b => [b, createHash('sha256').update(planets(b).map(layout).join('\n')).digest('hex').slice(0, 16)]))).toMatchInlineSnapshot(`
      {
        "drowned": "44fb2ddf4e23cfa9",
        "glass": "a5faa2211dae7029",
        "hulk": "07ade176e8669ef6",
        "lantern": "9bde1a39f25e6cc6",
        "meadow": "f670aa98c5a596bb",
        "reef": "502a6e717dddf238",
        "rime": "709a0a74507e014b",
        "salt": "32916046f1f72bc2",
        "storm": "0c5a197d522e33ce",
        "works": "707de16bbf718c10",
      }
    `);
  });

  describe('with the art in place', () => {
    beforeAll(async () => {
      for (const file of readdirSync('tools/art/models').filter(f => f.endsWith('.ts'))) await loadPack(new Blob([readFileSync(`public/art/${file.replace(/ts$/, 'bin')}`)]));
    });
    it.each(BIOMES)('has a free place on %s', biome => {
      for (const look of planets(biome)) {
        const { gate, blade, props, spots } = compose(look), where = `seed ${look.seed}`;
        expect(blade).toMatchObject({ model: 'call_blade', s: gate.s });
        const { x, z, ry } = blade!, far = Math.hypot(x - gate.x, z - gate.z);
        // the model leans to its +x side: that side has to point at the gate
        expect(Math.cos(ry) * (gate.x - x) - Math.sin(ry) * (gate.z - z)).toBeCloseTo(far, 6);
        expect(far, where).toBeGreaterThanOrEqual(0.17);
        expect(far, where).toBeLessThanOrEqual(0.26);
        expect(hexDist(x, z), where).toBeLessThanOrEqual(EDGE);
        expect(props.filter(p => Math.hypot(p.x - x, p.z - z) < 0.05 || inside(p, x, z)).map(p => p.model), where).toEqual([]);
        expect(spots.filter(p => Math.hypot(p[0] - x, p[2] - z) < 0.05), where).toEqual([]);
      }
    });
    it.each(BIOMES)('cannot be walked through on %s', biome => {
      const look = planets(biome)[1], art = compose(look), { x, z } = art.blade!;
      const room = (a: typeof art): number => layFloor({ patches: [{ plot: { q: 0, r: 0, seen: true, core: '' }, at: new THREE.Matrix4(), back: new THREE.Matrix4(), art: a }], biome, look: look.seed, silent: false, home: false, stage: [] }).room(x, z);
      expect(room(art)).toBe(0);
      expect(room({ ...art, blade: undefined })).toBeGreaterThan(0);
    });
  });

  it('is not at our own gate', () => {
    expect(homeTile().blade).toBeUndefined();
  });
});
