import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { gone, Piece } from '../src/view/figures.ts';
import { frames } from '../src/view/frames.ts';
import { Floor } from '../src/view/life-ground.ts';
import { loadMoves } from '../src/view/moves.ts';
import { surfaceMaterial } from '../src/view/surface.ts';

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
});
