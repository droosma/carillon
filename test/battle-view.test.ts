// How a battle is looked at: the camera, and the hexagon under the pointer.
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { HEXES, hexAt, makeField, OUR_START } from '../src/core/battle/field.ts';
import { CELLS } from '../src/core/hex.ts';
import { hexUnder, WIDE } from '../src/view/arena.ts';
import { BARS, frameOf, layoutOf, type BattleView, type Frame } from '../src/view/battle-view.ts';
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

type Biome = 'meadow' | 'lantern' | 'rime' | 'salt' | 'drowned' | 'reef' | 'glass' | 'storm' | 'works' | 'hulk';
const up = (width: number, height: number): number => { const bars = BARS[layoutOf(width, height)]; return (bars.bottom - bars.top) / (2 * height); };
const ground = (biome: Biome, seed: number): Ground => ({
  home: false, biome, look: seed, silent: false, marks: [], sky: [], field: makeField(seed),
  plots: CELLS.slice(0, 19).map(([q, r], i) => ({ q, r, look: seed + i * 131, land: i ? 'open' : 'gate', seen: true, core: '' })),
});

/** A theatre that draws nothing, on a canvas that only remembers who listens to it. */
function theatre(width = 1280, height = 720) {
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

const ray = (t: Theatre, at: { x: number; y: number; z: number }): THREE.Ray => new THREE.Ray(t.close.cam.position.clone(), new THREE.Vector3(at.x, at.y, at.z).sub(t.close.cam.position).normalize());

const SEEDS = Array.from({ length: 10 }, (_, i) => i * 977 + 1);
/** A planet at the first look of its battle: what is drawn of it, asked about, and left again. */
function atFirstLook<T>(biome: Biome, seed: number, ask: (t: Theatre, view: BattleView, things: THREE.Object3D[], planet: Ground) => T): T {
  const { t, arrive } = theatre(), planet = ground(biome, seed), view = t.toBattle(planet);
  arrive();
  const things = [...(t.land as unknown as { root: THREE.Group }).root.children, t.land.site!.water.mesh];
  t.land.scene.updateMatrixWorld();
  const said = ask(t, view, things, planet);
  t.endBattle();
  return said;
}
/** A planet is the same every time it is asked about: each answer is made once. */
function once<T>(make: (biome: Biome, seed: number) => T): (biome: Biome, seed: number) => T {
  const made = new Map<string, T>();
  return (biome, seed) => {
    const key = `${biome} ${seed}`;
    if (!made.has(key)) made.set(key, make(biome, seed));
    return made.get(key)!;
  };
}
/** Which hexagons the first look shows, past everything that is drawn, and behind which of them some cover stands. */
const inSight = once((biome, seed) => atFirstLook(biome, seed, (t, view, things, planet) => {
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
const clearOfCover = (all: ReturnType<typeof inSight>[]): number => 1 - all.flatMap(p => p.behind.filter((b, i) => b && p.open[i])).length / all.flatMap(p => p.open.filter(Boolean)).length;

let meadow = 0;
beforeAll(() => { meadow = clearOfCover(SEEDS.map(seed => inSight('meadow', seed))); });

describe.each(['meadow', 'lantern', 'rime', 'salt', 'drowned', 'reef', 'glass', 'storm', 'works', 'hulk'] as const)('a battle on a %s planet', biome => {
  const seeds = SEEDS;

  it('shows at least 80 hexagons at the first look, and its cover hides no more open ones than on the meadow', () => {
    const all = seeds.map(seed => inSight(biome, seed));
    all.forEach((p, k) => expect(p.seen.filter(Boolean).length, `seed ${seeds[k]}`).toBeGreaterThanOrEqual(80));
    // lantern planets had their cover before this was asked of a kind of planet
    if (biome !== 'lantern') expect(clearOfCover(all)).toBeGreaterThanOrEqual(meadow);
  });

  it('shows at least 80% of each of ours where they begin, at the first look', () => {
    for (const seed of seeds) inView(biome, seed).forEach((share, i) => expect(share, `seed ${seed}, hexagon ${HEXES[OUR_START[i]]}`).toBeGreaterThanOrEqual(0.8));
  });

  it('has all of the field in the picture, also above the panel of a narrow screen', () => {
    for (const [width, height] of [[1280, 720], [390, 844]]) for (const seed of seeds) {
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

describe('the pointer on a battle', () => {
  it('finds every hexagon under a ray at its middle, from four directions, and none outside the field', () => {
    for (const biome of ['meadow', 'lantern'] as const) {
      const { t, arrive } = theatre(), view = t.toBattle(ground(biome, 7));
      for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        t.close.to({ yaw, pitch: 0.55 }); arrive();
        view.arena.at.forEach((h, i) => expect(view.pick(ray(t, h)), `${biome}, yaw ${yaw}, hexagon ${HEXES[i]}`).toBe(i));
        const o = view.arena.at[hexAt(0, 0)], e = view.arena.at[hexAt(5, 0)];
        expect(view.pick(ray(t, { x: o.x + (e.x - o.x) * 1.3, y: e.y, z: o.z + (e.z - o.z) * 1.3 }))).toBe(-1);
        expect(view.pick(new THREE.Ray(t.close.cam.position.clone(), new THREE.Vector3(0, 1, 0)))).toBe(-1);
      }
    }
  });

  it('finds a hexagon close by wherever two of them meet', () => {
    for (const biome of ['meadow', 'lantern'] as const) for (const seed of [7, 978, 1955]) {
      const { t, arrive } = theatre(), view = t.toBattle(ground(biome, seed)), at = view.arena.at;
      for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        t.close.to({ yaw, pitch: 0.55 }); arrive();
        at.forEach((a, i) => at.forEach((b, j) => {
          if (j <= i || Math.hypot(a.x - b.x, a.z - b.z) > WIDE * 1.1) return;
          for (const off of [-0.25, 0, 0.25]) {
            const on = { x: (a.x + b.x) / 2 - (b.z - a.z) * off, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 + (b.x - a.x) * off };
            const got = view.pick(ray(t, on)), where = `${biome} ${seed}, yaw ${yaw}, between ${HEXES[i]} and ${HEXES[j]} at ${off}`;
            expect(got, where).toBeGreaterThanOrEqual(0);
            // the two tilt differently, so a neighbour that stands higher may be in front of the edge
            expect(Math.hypot(at[got].x - on.x, at[got].z - on.z), where).toBeLessThan(WIDE);
          }
        }));
      }
    }
  });

  it('tells of the hexagon under the mouse and of a click, and not of a drag', () => {
    const { t, arrive, screen, hand } = theatre(), view = t.toBattle(ground('meadow', 7)), said: [number, string][] = [], other = vi.fn();
    t.onHex = (hex, how) => said.push([hex, how]);
    t.onPick = other;
    arrive();
    const i = hexAt(1, 2), p = screen(view.arena.at[i]);
    hand('pointermove', p); hand('pointermove', p);
    hand('pointerdown', p); hand('pointerup', p);
    hand('pointerleave', p);
    expect(said).toEqual([[i, 'hover'], [i, 'click'], [-1, 'hover']]);
    hand('pointerdown', p); hand('pointermove', { clientX: p.clientX + 40, clientY: p.clientY }); hand('pointerup', p);
    expect(said).toHaveLength(3);
    expect(other).not.toHaveBeenCalled();
  });
});

describe('the camera of a battle', () => {
  const still = (t: Theatre) => ({ ...t.close.goal });

  it('moves with a drag, turns with the right button and zooms with the wheel, within its limits', () => {
    const { t, arrive, hand } = theatre(), at = { clientX: 600, clientY: 300 };
    t.toBattle(ground('meadow', 7)); arrive();
    const drag = (buttons: number) => { const from = still(t); hand('pointerdown', at); hand('pointermove', { clientX: 660, clientY: 340 }, { buttons }); hand('pointerup', at); return from; };
    let from = drag(1);
    expect([t.close.goal.yaw, Math.hypot(t.close.goal.x - from.x, t.close.goal.z - from.z) > 0.01]).toEqual([from.yaw, true]);
    from = drag(2);
    expect([t.close.goal.x, t.close.goal.yaw !== from.yaw]).toEqual([from.x, true]);
    from = still(t);
    hand('wheel', at, { deltaY: -60 });
    expect(t.close.goal.dist).toBeLessThan(from.dist);
    t.close.to({ pitch: 0, dist: 100 });
    expect(t.close.goal.pitch).toBe(0.55);
    expect(t.close.goal.dist).toBeLessThan(6);
    t.close.to({ pitch: 2, dist: 0 });
    expect([t.close.goal.pitch, t.close.goal.dist]).toEqual([1.2, 0.5]);
  });

  it('gives the wheel to the screen first, but never a pinch on a pad', () => {
    const { t, arrive, hand } = theatre(), at = { clientX: 600, clientY: 300 }, used = vi.fn(() => true);
    t.toBattle(ground('meadow', 7)); arrive(); t.onWheel = used;
    const from = still(t);
    hand('wheel', at, { deltaY: -60 });
    expect([used.mock.calls.length, t.close.goal.dist]).toEqual([1, from.dist]);
    hand('wheel', at, { deltaY: -60, ctrlKey: true });
    expect(used).toHaveBeenCalledTimes(1);
    expect(t.close.goal.dist).toBeLessThan(from.dist);
  });

  it('follows only what is near the edge, a little, and never while somebody drags', () => {
    for (const [width, height] of [[1280, 720], [390, 844]]) {
      const free = frameOf(width, height), middle = (free.high + free.low) / 2;
      const { t, arrive, screen, hand } = theatre(width, height), view = t.toBattle(ground('meadow', 7));
      arrive();
      t.close.to({ dist: t.close.goal.dist * 0.3 }); arrive();
      let from = still(t);
      t.follow(hexAt(0, 0));
      expect(t.close.goal).toEqual(from);
      const edge = view.arena.at[hexAt(-5, 5)];
      expect(Math.abs(screen(edge).x)).toBeGreaterThan(2 / 3);
      hand('pointerdown', screen(view.arena.at[0])); hand('pointermove', { clientX: 5, clientY: 5 });
      from = still(t);
      t.follow(hexAt(-5, 5));
      expect(t.close.goal).toEqual(from);
      hand('pointerup', { clientX: 5, clientY: 5 });
      t.close.to({ x: view.arena.at[hexAt(0, 0)].x, z: view.arena.at[hexAt(0, 0)].z }); arrive();
      from = still(t);
      t.follow(hexAt(-5, 5));
      expect(t.close.goal).not.toEqual(from);
      expect(Math.hypot(t.close.goal.x - edge.x, t.close.goal.z - edge.z)).toBeGreaterThan(WIDE);
      expect(t.close.now.x).toBe(from.x);
      arrive();
      const p = screen(edge);
      expect(Math.abs(p.x)).toBeLessThanOrEqual(2 / 3 + 0.01);
      expect(Math.abs(p.y - middle)).toBeLessThanOrEqual((free.high - free.low) / 3 + 0.01);
    }
  });

  it('is held still by two fingers', () => {
    const { t, arrive, hand } = theatre();
    t.toBattle(ground('meadow', 7)); arrive();
    hand('pointerdown', { clientX: 600, clientY: 300 }); hand('pointerdown', { clientX: 700, clientY: 300 }, { pointerId: 2 });
    hand('pointermove', { clientX: 750, clientY: 300 }, { pointerId: 2 });
    const from = still(t);
    t.follow(hexAt(-5, 5));
    expect(t.close.goal).toEqual(from);
  });

  it('fits the field again when the screen is turned in a battle', () => {
    const { t, arrive, screen, resize } = theatre(844, 390), view = t.toBattle(ground('meadow', 7));
    const inPicture = ({ low, high }: Frame) => view.arena.at.every(h => { const p = screen(h); return Math.abs(p.x) < 0.96 && p.y > low && p.y < Math.min(0.9, high); });
    for (const [width, height] of [[390, 844], [844, 390]]) {
      resize(width, height); arrive();
      expect(t.close.shift.y).toBeCloseTo(up(width, height));
      expect(inPicture(frameOf(width, height)), `${width}`).toBe(true);
    }
    t.close.to({ dist: 1 }, true);
    resize(850, 390);
    expect(t.close.goal.dist).toBe(1);
  });

  it('leaves alone a sideways shift that was asked for in the battle', () => {
    const { t, resize } = theatre();
    t.toBattle(ground('meadow', 7));
    t.shift(-0.17);
    resize(1200, 720);
    t.endBattle();
    expect(t.close.shift.x).toBe(-0.17);
  });

  it('keeps the room that was asked for in the battle', () => {
    const { t } = theatre(), room: [number, number, number][] = [[0.4, 0.4, 0.2]];
    t.toBattle(ground('meadow', 7));
    t.land.makeRoom(room);
    t.toWorld();
    expect(t.land.site!.clear).toEqual(room);
  });

  it('goes back to where it was before it leaned in', () => {
    const { t, arrive } = theatre(), planet = ground('meadow', 7);
    t.land.show({ ...planet, field: undefined }); t.place = 'world';
    t.company.whereIs = () => new THREE.Vector3(0.5, 0, 0.5);
    const goal = still(t);
    t.focus('somebody'); t.focus('somebody'); arrive();
    expect(t.close.goal).not.toEqual(goal);
    t.toBattle(planet);
    t.endBattle();
    expect(t.close.goal).toEqual(goal);
  });

  it('blows cover away and leaves the camera, the people and all other cover as they were', () => {
    for (const biome of ['meadow', 'lantern'] as const) {
      const { t, arrive } = theatre(), planet = ground(biome, 7), view = t.toBattle(planet), kind = planet.field!.kind;
      arrive();
      const things = () => [...t.land.site!.arena!.cover], before = things(), camera = { ...t.close.goal }, squad = view.squad;
      const gone = kind.flatMap((k, i) => (k && i !== planet.field!.blade ? [i] : [])).slice(-2);
      t.clearCover([]);
      expect(things()[0]).toBe(before[0]);
      for (const i of gone) kind[i] = 0;
      t.breakBlade();
      expect(things()).toEqual(before);
      t.clearCover(gone);
      expect(things()).toHaveLength(before.length - 2);
      for (const p of things()) expect(before).toContainEqual(p);
      expect([t.close.goal, t.battle, view.squad]).toEqual([camera, view, squad]);
      expect(t.land.site!.ground.mute).toBe(true);
      t.endBattle();
      expect(t.land.site!.ground.field).toBeUndefined();
    }
  });

  it('jumps there in calm mode', () => {
    const { t, arrive } = theatre();
    t.calm = true;
    t.toBattle(ground('meadow', 7)); arrive();
    t.close.to({ dist: 1 }, true);
    t.follow(hexAt(-5, 5));
    expect(t.close.now).toEqual(t.close.goal);
  });

  it('gives everything back when the battle is left', () => {
    for (const leave of [(t: Theatre) => t.endBattle(), (t: Theatre) => t.toWorld()]) {
      const { t } = theatre(390, 844), planet = ground('lantern', 7), peace = { ...planet, field: undefined };
      t.land.show(peace); t.place = 'world';
      const limits = t.close.limits, goal = still(t), art = t.land.site!.art, names = () => t.land.scene.children.length, children = names();
      const view: BattleView = t.toBattle(planet);
      expect([t.place, t.fighting, t.battle]).toEqual(['world', true, view]);
      expect(t.land.scene.children).toContain(view.grid.root);
      expect(t.close.limits).not.toBe(limits);
      expect(t.close.shift.y).toBeCloseTo(up(390, 844));
      leave(t);
      expect([t.fighting, t.battle]).toEqual([false, null]);
      expect(t.land.scene.children).not.toContain(view.grid.root);
      expect(t.land.scene.children).not.toContain(view.squad.root);
      expect(names()).toBe(children);
      expect(t.land.site!.ground.field).toBeUndefined();
      expect(t.land.site!.art).toEqual(art);
      expect(t.land.site!.clear).toEqual([]);
      expect(t.close.shift.y).toBe(0);
      if (leave.toString().includes('endBattle')) { expect(t.close.limits).toBe(limits); expect(t.close.goal).toEqual(goal); }
      else expect(t.close.limits.dist).toEqual([0.3, 3.6]);
    }
  });
});
