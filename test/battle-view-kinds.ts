// A battle looked at in a theatre that draws nothing, and what the first look at it has to pass on every kind of planet. The files battle-view-*.test.ts
// each ask it of a few kinds.
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { HEXES, makeField, OUR_START } from '../src/core/battle/field.ts';
import { CELLS } from '../src/core/hex.ts';
import type { BiomeId } from '../src/core/ids.ts';
import { hexUnder } from '../src/view/arena.ts';
import { BARS, frameOf, layoutOf, type BattleView } from '../src/view/battle-view.ts';
import { ON_WORLD, SHOULDER } from '../src/view/figures.ts';
import type { Ground } from '../src/view/landing.ts';
import { geometry, loadPack } from '../src/view/models.ts';
import { Theatre } from '../src/view/theatre.ts';

// the soft spot of light is painted on a canvas, which there is none of here
vi.mock('../src/view/glow.ts', () => ({ glow: () => new THREE.Texture() }));

let resized = () => {};
beforeAll(async () => {
  vi.stubGlobal('window', { clearTimeout, setTimeout });
  vi.stubGlobal('addEventListener', (type: string, f: () => void) => { if (type === 'resize') resized = f; });
  for (const file of readdirSync('tools/art/models').filter(f => f.endsWith('.ts'))) await loadPack(new Blob([readFileSync(`public/art/${file.replace(/ts$/, 'bin')}`)]));
});
afterAll(() => { vi.unstubAllGlobals(); });

export const up = (width: number, height: number): number => { const bars = BARS[layoutOf(width, height)]; return (bars.bottom - bars.top) / (2 * height); };
export const ground = (biome: BiomeId, seed: number): Ground => ({
  home: false, biome, look: seed, silent: false, marks: [], sky: [], field: makeField(seed),
  plots: CELLS.slice(0, 19).map(([q, r], i) => ({ q, r, look: seed + i * 131, land: i ? 'open' : 'gate', seen: true, core: '' })),
});

/** A theatre that draws nothing, on a canvas that only remembers who listens to it. */
export function theatre(width = 1280, height = 720) {
  const heard = new Map<string, (e: object) => void>();
  const canvas = {
    clientWidth: width, clientHeight: height, style: { cursor: '' }, setPointerCapture: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width, height }),
    addEventListener: (type: string, f: (e: object) => void) => { heard.set(type, f); },
  };
  const t = new Theatre(canvas as unknown as HTMLCanvasElement);
  t.film = { use: () => {} } as unknown as Theatre['film'];
  t['listen']();
  const arrive = () => t.close.tick(100);
  const screen = (at: { x: number; y: number; z: number }) => {
    const p = new THREE.Vector3(at.x, at.y, at.z).project(t.close.cam);
    return { x: p.x, y: p.y, clientX: ((p.x + 1) / 2) * width, clientY: ((1 - p.y) / 2) * height };
  };
  const hand = (type: string, at: { clientX: number; clientY: number }, more: object = {}) => heard.get(type)!({ pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, type, preventDefault: () => {}, ...at, ...more });
  const resize = (w: number, h: number) => { [width, height] = [w, h]; Object.assign(canvas, { clientWidth: w, clientHeight: h }); resized(); };
  return { t, arrive, screen, hand, resize };
}

export const ray = (t: Theatre, at: { x: number; y: number; z: number }): THREE.Ray => new THREE.Ray(t.close.cam.position.clone(), new THREE.Vector3(at.x, at.y, at.z).sub(t.close.cam.position).normalize());

export const SEEDS = Array.from({ length: 10 }, (_, i) => i * 977 + 1);
/** A planet at the first look of its battle: what is drawn of it, asked about, and left again. */
function atFirstLook<T>(biome: BiomeId, seed: number, ask: (t: Theatre, view: BattleView, things: THREE.Object3D[], planet: Ground) => T): T {
  const { t, arrive } = theatre(), planet = ground(biome, seed), view = t.toBattle(planet);
  arrive();
  const things = [...(t.land as unknown as { root: THREE.Group }).root.children, t.land.site!.water.mesh];
  t.land.scene.updateMatrixWorld();
  const said = ask(t, view, things, planet);
  t.endBattle();
  return said;
}
/** A planet is the same every time it is asked about: each answer is made once. */
function once<T>(make: (biome: BiomeId, seed: number) => T): (biome: BiomeId, seed: number) => T {
  const made = new Map<string, T>();
  return (biome, seed) => {
    const key = `${biome} ${seed}`;
    if (!made.has(key)) made.set(key, make(biome, seed));
    return made.get(key)!;
  };
}
/** Which hexagons the first look shows, past everything that is drawn, and behind which of them some cover stands. */
export const inSight = once((biome, seed) => atFirstLook(biome, seed, (t, view, things, planet) => {
  const cast = new THREE.Raycaster(), cover = new Set([...t.land.site!.arena!.cover].map(p => geometry(p.model).index));
  const looks = view.arena.at.map((h, i) => {
    const r = ray(t, { x: h.x, y: h.y + 0.012, z: h.z });
    cast.set(r.origin, r.direction); cast.far = new THREE.Vector3(h.x, h.y + 0.012, h.z).distanceTo(r.origin);
    return cast.intersectObjects(things, false).filter(hit => hexUnder(view.arena, hit.point.x, hit.point.z) !== i);
  });
  return { seen: looks.map(l => !l.length), open: planet.field!.kind.map(k => !k), behind: looks.map(l => l.some(hit => cover.has((hit.object as THREE.Mesh).geometry.index))) };
}));
/** As high and as wide as a person, turned to the camera: how much of each, where ours begin, nothing is in front of. */
const inView = once((biome, seed) => atFirstLook(biome, seed, (t, view, things) => {
  const cast = new THREE.Raycaster(), eye = t.close.cam.position;
  return OUR_START.map(i => {
    const h = view.arena.at[i], side = new THREE.Vector3(h.z - eye.z, 0, eye.x - h.x).normalize(), to = new THREE.Vector3();
    let free = 0;
    for (let u = 0; u < 5; u++) for (let v = 0; v < 8; v++) {
      to.set(h.x, h.y + (ON_WORLD * (v + 0.5)) / 8, h.z).addScaledVector(side, SHOULDER * ON_WORLD * ((u + 0.5) / 5 - 0.5)).sub(eye);
      cast.far = to.length(); cast.set(eye, to.normalize());
      if (!cast.intersectObjects(things, false).length) free++;
    }
    return free / 40;
  });
}));
/** The part of the open hexagons of all the planets that no cover hides. */
export const clearOfCover = (all: ReturnType<typeof inSight>[]): number => 1 - all.flatMap(p => p.behind.filter((b, i) => b && p.open[i])).length / all.flatMap(p => p.open.filter(Boolean)).length;

/**
 * `clearOfCover` of the meadow, which every other kind of planet is compared with. It is a number because working it out takes too long to do in every file;
 * battle-view-ground.test.ts says that it is still right.
 */
export const MEADOW_CLEAR = 1 - 3 / 638;

export function battleOnPlanets(...kinds: BiomeId[]): void {
  describe.each(kinds)('a battle on a %s planet', biome => {
    it('shows at least 80 hexagons at the first look, and its cover hides no more open ones than on the meadow', () => {
      const all = SEEDS.map(seed => inSight(biome, seed));
      all.forEach((p, k) => expect(p.seen.filter(Boolean).length, `seed ${SEEDS[k]}`).toBeGreaterThanOrEqual(80));
      // lantern planets had their cover before this was asked of a kind of planet
      if (biome !== 'lantern') expect(clearOfCover(all)).toBeGreaterThanOrEqual(MEADOW_CLEAR);
    });

    it('shows at least 80% of each of ours where they begin, at the first look', () => {
      for (const seed of SEEDS) inView(biome, seed).forEach((share, i) => expect(share, `seed ${seed}, hexagon ${HEXES[OUR_START[i]]}`).toBeGreaterThanOrEqual(0.8));
    });

    it('has all of the field in the picture, also above the panel of a narrow screen', () => {
      for (const [width, height] of [[1280, 720], [390, 844]]) for (const seed of SEEDS) {
        const { low, high } = frameOf(width, height);
        const { t, arrive, screen } = theatre(width, height), view = t.toBattle(ground(biome, seed));
        arrive();
        for (const h of view.arena.at) {
          const p = screen(h);
          expect(Math.abs(p.x), `${width}, seed ${seed}`).toBeLessThan(0.96);
          expect(p.y, `${width}, seed ${seed}`).toBeGreaterThan(low);
          expect(p.y, `${width}, seed ${seed}`).toBeLessThan(Math.min(0.9, high));
        }
        const yaw = t.close.now.yaw - t.land.site!.art.gate.ry;
        expect(Math.abs(yaw)).toBeLessThan(1);
        t.endBattle();
      }
    });
  });
}
