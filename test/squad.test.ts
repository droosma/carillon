import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { HEXES, hexAt, makeField, path } from '../src/core/battle/field.ts';
import type * as Figures from '../src/view/figures.ts';
import type { Floor } from '../src/view/floor.ts';
import { loadMoves } from '../src/view/moves.ts';
import { Squad, type Place } from '../src/view/squad.ts';

/** Figures without models: one mesh, and a skeleton that does nothing. */
vi.mock('../src/view/figures.ts', async original => {
  const real = await original<typeof Figures>(), THREE = await import('three'), { surfaceMaterial } = await import('../src/view/surface.ts');
  const somebody = () => {
    const body = new THREE.Group(); body.add(new THREE.Mesh(new THREE.BufferGeometry(), surfaceMaterial({ figure: true })));
    body.userData.actor = { tick: () => {}, play: () => {}, pace: () => {}, over: () => {}, hold: () => {}, doing: '', talking: false, bones: [] };
    return body;
  };
  return { ...real, person: somebody, creature: somebody, roomOf: () => real.SHOULDER };
});

const WIDE = 0.12, SIZE = 0.122;
const at = HEXES.map(([q, r]) => ({ x: WIDE * (q + r / 2), y: 0, z: WIDE * 0.866 * r }));
const stage = { gain: 1, scene: new THREE.Scene(), ready: true, size: SIZE, facing: 0, spot: (x: number, z: number) => new THREE.Vector3(x, 0, z), height: () => 0, stir: () => {}, clear: () => {}, door: () => {} } as unknown as Floor;
const ours = (id: string, hex: number, more: Partial<Place> = {}): Place => ({ id, side: 'ours', hex, model: 'us', ...more });
const theirs = (id: string, hex: number): Place => ({ id, side: 'theirs', hex, model: 'them' });

function squad(who: Place[], calm = false, floor = stage): Squad { const s = new Squad(floor, at); s.calm = calm; s.place(who); return s; }
const piece = (s: Squad, id: string) => s['members'].get(id)!.piece;
const where = (s: Squad, id: string) => piece(s, id).root.position;
const off = (s: Squad, id: string, hex: number): number => Math.hypot(where(s, id).x - at[hex].x, where(s, id).z - at[hex].z);
/** Has this promise been kept by now? */
function kept(p: Promise<void>): () => boolean { let done = false; void p.then(() => { done = true; }); return () => done; }
async function run(s: Squad, seconds: number, each?: () => void): Promise<void> {
  for (let t = 0; t < seconds; t += 1 / 60) { s.tick(1 / 60); each?.(); }
  await Promise.resolve();
}

const field = makeField(7), open = (from: number, to: number) => path(field, from, to);
const FIVE = [hexAt(-2, 5), ...longWay()];
function longWay(): number[] {
  const from = hexAt(-2, 5);
  return HEXES.map((_, i) => path(field, from, i)).find(w => w.length === 6 && w.some((h, i) => i > 1 && !sameLine(w[i - 2], w[i - 1], h)))!.slice(1);
}
function sameLine(a: number, b: number, c: number): boolean {
  return HEXES[b][0] - HEXES[a][0] === HEXES[c][0] - HEXES[b][0] && HEXES[b][1] - HEXES[a][1] === HEXES[c][1] - HEXES[b][1];
}

describe('the people of a battle', () => {
  beforeAll(() => loadMoves(new Blob([readFileSync('public/art/moves.bin')])));

  it('walks over five hexagons, round corners, passing each, and ends at the last', async () => {
    const s = squad([ours('a', FIVE[0])]), nearest = FIVE.map(() => Infinity), done = kept(s.walk('a', FIVE));
    expect(FIVE).toHaveLength(6);
    await run(s, 12, () => FIVE.forEach((h, i) => { nearest[i] = Math.min(nearest[i], off(s, 'a', h)); }));
    expect(Math.max(...nearest)).toBeLessThan(0.02);
    expect(off(s, 'a', FIVE[5])).toBeLessThan(1e-6);
    expect(done()).toBe(true);
  });
  it.each([0.8, 5])('walks over five hexagons in the %s seconds it is given', async seconds => {
    const s = squad([ours('a', FIVE[0])]), done = kept(s.walk('a', FIVE, seconds));
    await run(s, seconds * 0.9);
    expect(done()).toBe(false);
    expect(off(s, 'a', FIVE[5])).toBeGreaterThan(0.01);
    await run(s, seconds * 0.1 + 0.05);
    expect(done()).toBe(true);
    expect(off(s, 'a', FIVE[5])).toBeLessThan(1e-6);
  });
  it('does not stand still at a corner', async () => {
    const s = squad([ours('a', FIVE[0])]), steps: number[] = [], done = kept(s.walk('a', FIVE)), last = where(s, 'a').clone();
    for (let i = 0; i < 900 && !done(); i++) {
      s.tick(1 / 60); await Promise.resolve();
      steps.push(where(s, 'a').distanceTo(last)); last.copy(where(s, 'a'));
    }
    const middle = steps.slice(30, -30);
    expect(middle.length).toBeGreaterThan(100);
    expect(Math.min(...middle)).toBeGreaterThan(Math.max(...middle) * 0.5);
  });
  it('walks two at the same time', async () => {
    const a = open(hexAt(-2, 5), hexAt(-2, 3)), b = open(hexAt(0, 4), hexAt(0, 2)), s = squad([ours('a', a[0]), ours('b', b[0])]);
    const one = kept(s.walk('a', a)), two = kept(s.walk('b', b));
    await run(s, 6);
    expect([one(), two()]).toEqual([true, true]);
    expect(off(s, 'a', a.at(-1)!)).toBeLessThan(1e-6);
    expect(off(s, 'b', b.at(-1)!)).toBeLessThan(1e-6);
  });
  it('leaves no promise hanging when it is cleared', async () => {
    const s = squad([ours('a', FIVE[0]), ours('b', hexAt(0, 4)), theirs('f', hexAt(0, -3))]);
    const all = [s.walk('a', FIVE), s.shoot('b', 'f', true), s.fall('f'), s.leave('b'), s.run(['a'])].map(kept);
    await run(s, 0.2);
    s.clear(); await Promise.resolve();
    expect(all.map(done => done())).toEqual([true, true, true, true, true]);
    expect(s.root.children).toEqual([s.effects.mesh, s.sides.mesh]);
  });
  it('keeps the promise of a walk that another walk replaces', async () => {
    const s = squad([ours('a', FIVE[0])]), first = kept(s.walk('a', FIVE));
    await run(s, 0.5);
    s.walk('a', [FIVE[1], FIVE[0]]); await Promise.resolve();
    expect(first()).toBe(true);
  });
  it('faces the nearest of the others when standing still', () => {
    const s = squad([ours('a', hexAt(-2, 4)), theirs('near', hexAt(1, -2)), theirs('far', hexAt(5, -5))]);
    expect(Math.abs(piece(s, 'a').root.rotation.y)).toBeCloseTo(Math.PI);
    expect(piece(s, 'near').root.rotation.y).toBeCloseTo(0);
  });
  it('does not let somebody who is down walk or shoot', async () => {
    const s = squad([ours('a', FIVE[0], { down: true }), theirs('f', hexAt(0, -3))]), shot = vi.fn(); s.onNoise = shot;
    const done = [s.walk('a', FIVE), s.shoot('a', 'f', true)].map(kept);
    await run(s, 3);
    expect(done.map(d => d())).toEqual([true, true]);
    expect(off(s, 'a', FIVE[0])).toBeLessThan(1e-6);
    expect(shot).not.toHaveBeenCalled();
  });
  it('shoots, and is over afterwards', async () => {
    const s = squad([ours('a', hexAt(0, 3)), theirs('f', hexAt(0, -3))]), shot = vi.fn(); s.onNoise = shot;
    const done = kept(s.shoot('a', 'f', true));
    expect(done()).toBe(false);
    await run(s, 2);
    expect(shot.mock.calls).toEqual([['shot']]);
    expect(done()).toBe(true);
  });
  it('says that a shot hits once, just after it is fired and not before', async () => {
    const s = squad([ours('a', hexAt(0, 3)), theirs('f', hexAt(0, -3))]), said: string[] = [];
    const fire = vi.spyOn(s['deeds'], 'fire').mockImplementation(() => { said.push('fire'); });
    void s.shoot('a', 'f', true, () => said.push('lands'));
    await run(s, 0.4);
    expect(said).toEqual([]);
    await run(s, 0.1);
    expect(said).toEqual(['fire']);
    await run(s, 2);
    expect(said).toEqual(['fire', 'lands']);
    fire.mockRestore();
  });
  it.each<[string, boolean, string, string]>([['calm', true, 'a', 'f'], ['nobody shoots', false, 'nobody', 'f'], ['nobody is aimed at', false, 'a', 'nobody']])('says at once, and only once, that a shot hits when %s', async (_, calm, who, at) => {
    const s = squad([ours('a', hexAt(0, 3)), theirs('f', hexAt(0, -3))], calm), lands = vi.fn();
    void s.shoot(who, at, true, lands);
    expect(lands).toHaveBeenCalledTimes(1);
    await run(s, 2);
    expect(lands).toHaveBeenCalledTimes(1);
  });
  it('stops where they are when they fall on the way', async () => {
    const s = squad([ours('a', FIVE[0])]), done = kept(s.walk('a', FIVE));
    await run(s, 1.5);
    void s.fall('a');
    const stopped = where(s, 'a').clone();
    await run(s, 3);
    expect(done()).toBe(true);
    expect(where(s, 'a').distanceTo(stopped)).toBeLessThan(1e-6);
    expect(Math.min(...FIVE.map(h => off(s, 'a', h)))).toBeLessThan(1e-6);
  });
  it('carries: both are at the same place after a walk, and apart again once put down', async () => {
    const s = squad([ours('a', FIVE[0]), ours('b', hexAt(-1, 5), { down: true })]);
    void s.lift('a', 'b'); await run(s, 1.5);
    void s.walk('a', FIVE); await run(s, 12);
    expect(where(s, 'b').toArray()).toEqual(where(s, 'a').toArray());
    expect(piece(s, 'b').root.children[0].position.y).toBeGreaterThan(SIZE / 2);
    s.drop('a'); s.tick(0.1);
    expect(piece(s, 'b').root.children[0].position.y).toBe(0);
    expect(where(s, 'b').distanceTo(where(s, 'a'))).toBeGreaterThan(0.02);
  });
  it('takes somebody up only once the one who carries has bent down', async () => {
    const b = hexAt(-1, 5), s = squad([ours('a', FIVE[0]), ours('b', b, { down: true })]);
    void s.lift('a', 'b'); await run(s, 0.3);
    expect(off(s, 'b', b)).toBeLessThan(1e-6);
    await run(s, 0.4);
    expect(where(s, 'b').toArray()).toEqual(where(s, 'a').toArray());
  });
  it('leaves somebody where they lie when they are put down before they were taken up', async () => {
    const b = hexAt(-1, 5), s = squad([ours('a', FIVE[0]), ours('b', b, { down: true })]);
    void s.lift('a', 'b'); await run(s, 0.3);
    s.drop('a'); await run(s, 1);
    expect(off(s, 'b', b)).toBeLessThan(1e-6);
    expect(s['members'].get('b')!.hex).toBe(b);
  });
  it('puts the carried one down in the hexagon where the one who carries falls on the way, on the ground', async () => {
    const slope = (x: number, z: number) => x * 0.5 + z * 0.3;
    const s = squad([ours('a', FIVE[0]), ours('b', hexAt(-1, 5), { down: true })], false, { ...stage, height: slope } as Floor);
    void s.lift('a', 'b'); await run(s, 1.5);
    void s.walk('a', FIVE); await run(s, 1.5);
    void s.fall('a'); await run(s, 2);
    const a = s['members'].get('a')!, b = s['members'].get('b')!;
    expect(b.hex).toBe(a.hex);
    expect(off(s, 'b', a.hex)).toBeLessThan(WIDE / 2);
    expect(where(s, 'b').y).toBeCloseTo(slope(where(s, 'b').x, where(s, 'b').z), 9);
  });
  it('looks at somebody else once the one they faced has fallen', async () => {
    const s = squad([ours('a', hexAt(-2, 4)), theirs('near', hexAt(1, -2)), theirs('far', hexAt(5, -5))]);
    const facing = () => piece(s, 'a').actor.look!.x;
    expect(facing()).toBeCloseTo(where(s, 'near').x);
    void s.fall('near'); await run(s, 1.5);
    expect(facing()).toBeCloseTo(where(s, 'far').x);
  });
  it('ducks, watches, and gets up again', async () => {
    const s = squad([ours('a', hexAt(0, 3))]), a = piece(s, 'a');
    s.duck('a', true); expect(a.rest).toBe('crouch');
    s.duck('a', false); s.watch('a', true); expect(a.rest).toBe('aim');
    s.watch('a', false); expect(a.rest).toBe('idle');
    void s.fall('a'); expect(a.down).toBe(true);
    s.rise('a'); expect(a.down).toBe(false);
  });
  it('throws, and the charge goes off before it is over', async () => {
    const s = squad([ours('a', hexAt(0, 3))]), noise = vi.fn(); s.onNoise = noise;
    const done = kept(s.throwAt('a', hexAt(0, 0)));
    await run(s, 1);
    expect([done(), noise.mock.calls]).toEqual([false, []]);
    await run(s, 1.1);
    expect([done(), noise.mock.calls]).toEqual([true, [['blast']]]);
  });
  it('sends a pulse, and is over afterwards', async () => {
    const s = squad([ours('a', hexAt(0, 3))]), noise = vi.fn(); s.onNoise = noise;
    const done = kept(s.pulse('a'));
    await run(s, 2.5);
    expect([done(), noise.mock.calls]).toEqual([false, [['pulse']]]);
    await run(s, 0.6);
    expect(done()).toBe(true);
  });
  it('says when the charge goes off, and when the wave of a pulse is out, within the time a battle gives them', async () => {
    const s = squad([ours('a', hexAt(0, 3))]), blast = vi.fn(), wave = vi.fn();
    void s.throwAt('a', hexAt(0, 0), blast);
    await run(s, 1.1);
    expect(blast).not.toHaveBeenCalled();
    await run(s, 0.1);
    expect(blast).toHaveBeenCalledTimes(1);
    await run(s, 1);
    void s.pulse('a', wave);
    await run(s, 1.3);
    expect(wave).not.toHaveBeenCalled();
    await run(s, 0.2);
    expect(wave).toHaveBeenCalledTimes(1);
  });
  it('says both at once when calm, and nobody flinches then', () => {
    const s = squad([ours('a', hexAt(0, 3)), theirs('f', hexAt(0, -3))], true), lands = vi.fn(), over = vi.spyOn(piece(s, 'f').actor, 'over');
    void s.throwAt('a', hexAt(0, 0), lands); void s.pulse('a', lands); s.flinch(['f']);
    expect([lands.mock.calls.length, over.mock.calls.length]).toEqual([2, 0]);
  });
  it('makes only those flinch who are on their feet', () => {
    const s = squad([ours('a', hexAt(0, 3)), theirs('f', hexAt(0, -3)), { ...theirs('g', hexAt(1, -3)), down: true }]);
    const hit = ['a', 'f', 'g'].map(id => vi.spyOn(piece(s, id).actor, 'over'));
    s.flinch(['f', 'g', 'nobody']);
    expect(hit.map(h => h.mock.calls.length)).toEqual([0, 1, 0]);
  });
  it('talks, and the other answers', async () => {
    const s = squad([ours('a', hexAt(0, 3)), theirs('f', hexAt(0, -3))]), a = piece(s, 'a').actor, f = piece(s, 'f').actor;
    const done = kept(s.talk('a', 'f'));
    await run(s, 0.5);
    expect([a.talking, !!f.talking, done()]).toEqual([true, false, false]);
    await run(s, 2);
    expect([a.talking, f.talking, done()]).toEqual([false, true, false]);
    await run(s, 1.3);
    expect([f.talking, done()]).toEqual([false, true]);
  });
  it('treats somebody, and is over afterwards', async () => {
    const s = squad([ours('a', hexAt(0, 3)), ours('b', hexAt(1, 3))]), a = piece(s, 'a');
    const play = vi.spyOn(a.actor, 'play'), done = kept(s.treat('a', 'b'));
    expect(play.mock.calls.at(-1)?.[0]).toBe('fix');
    await run(s, 3);
    expect(done()).toBe(false);
    await run(s, 0.7);
    expect([play.mock.calls.at(-1)?.[0], done()]).toEqual(['idle', true]);
  });
  it('casts no shadow of the carried one once the one who carries is through the water', async () => {
    const s = squad([ours('a', hexAt(0, 1)), ours('b', hexAt(0, 2), { down: true })]), mesh = piece(s, 'b').root.children[0].children[0];
    mesh.castShadow = true;
    void s.lift('a', 'b'); await run(s, 1.5);
    void s.leave('a');
    let early = 0;
    await run(s, 6, () => { if (s['members'].has('b') && where(s, 'a').z < 0 && mesh.castShadow) early++; });
    expect(early).toBe(0);
  });
  it('takes the one who is carried along through the gate', async () => {
    const s = squad([ours('a', hexAt(0, 1)), ours('b', hexAt(-1, 1), { down: true })]);
    void s.lift('a', 'b'); await run(s, 1.5);
    const done = kept(s.leave('a'));
    await run(s, 6);
    expect(done()).toBe(true);
    expect(s.root.children).toEqual([s.effects.mesh, s.sides.mesh]);
  });
  it('runs away from the gate without leaving the hexagon, and is gone', async () => {
    const s = squad([theirs('f', hexAt(0, -3))]), done = kept(s.run(['f']));
    const root = piece(s, 'f').root;
    await run(s, 3);
    expect(done()).toBe(true);
    expect(Math.hypot(root.position.x - at[hexAt(0, -3)].x, root.position.z - at[hexAt(0, -3)].z)).toBeLessThan(WIDE / 2);
    expect(s.root.children).toEqual([s.effects.mesh, s.sides.mesh]);
  });
  it('has somebody over the shoulder right from the start', async () => {
    const s = squad([ours('a', FIVE[0], { carries: 'b' }), ours('b', FIVE[0], { down: true })]);
    expect(Math.hypot(where(s, 'b').x - where(s, 'a').x, where(s, 'b').z - where(s, 'a').z)).toBeLessThan(1e-6);
    await run(s, 0.2);
    expect(s.differs([ours('a', FIVE[0], { carries: 'b' }), ours('b', FIVE[0], { down: true })])).toEqual([]);
    s.walk('a', FIVE); await run(s, 12);
    expect(s.differs([ours('a', FIVE[5], { carries: 'b' }), ours('b', FIVE[5], { down: true })])).toEqual([]);
  });
  it('says who is not where they should be', () => {
    const s = squad([ours('a', FIVE[0]), ours('b', FIVE[1]), ours('c', hexAt(0, 4))]);
    expect(s.differs([ours('a', FIVE[0]), ours('b', FIVE[1]), ours('c', hexAt(0, 4))])).toEqual([]);
    expect(s.differs([ours('a', FIVE[2], { down: true }), ours('b', FIVE[1], { carries: 'c' }), ours('d', FIVE[3])])).toEqual([
      `a is on ${FIVE[0]}, not on ${FIVE[2]}`, 'a is not lying', 'b carries nobody, not c', 'd is missing', 'c is still there',
    ]);
  });
  it('counts whoever is on their way through the gate as gone, with whoever they carry', () => {
    const s = squad([ours('a', FIVE[0], { carries: 'b' }), ours('b', FIVE[0], { down: true }), ours('c', hexAt(0, 4))]);
    void s.leave('a');
    expect(s.differs([ours('c', hexAt(0, 4))])).toEqual([]);
  });
  it('strikes at a hexagon, and is over afterwards', async () => {
    const s = squad([theirs('f', FIVE[0])]), done = kept(s.hit('f', FIVE[1]));
    await run(s, 0.5);
    expect(done()).toBe(false);
    await run(s, 0.3);
    expect(done()).toBe(true);
  });
  it('puts everything there at once when calm', async () => {
    const s = squad([ours('a', FIVE[0]), ours('b', hexAt(-1, 5)), theirs('f', hexAt(0, -3))], true);
    const done = [s.walk('a', FIVE)].map(kept);
    expect(off(s, 'a', FIVE[5])).toBeLessThan(1e-6);
    done.push(...[s.shoot('a', 'f', true), s.fall('b'), s.lift('a', 'b'), s.throwAt('f', FIVE[0]), s.pulse('f'), s.talk('f', 'a'), s.treat('f', 'f')].map(kept));
    expect(where(s, 'b').toArray()).toEqual(where(s, 'a').toArray());
    done.push(...[s.leave('a'), s.run(['f'])].map(kept));
    await Promise.resolve();
    expect(done.map(d => d())).toEqual(done.map(() => true));
    expect(s.root.children).toEqual([s.effects.mesh, s.sides.mesh]);
  });
});

describe('the marks that say whose somebody is', () => {
  beforeAll(() => loadMoves(new Blob([readFileSync('public/art/moves.bin')])));

  const rings = (s: Squad) => {
    const { mesh } = s.sides, who = mesh.geometry.getAttribute('aWho'), m = new THREE.Matrix4();
    return Array.from({ length: mesh.count }, (_, i) => {
      mesh.getMatrixAt(i, m);
      const p = new THREE.Vector3().setFromMatrixPosition(m);
      return { x: +p.x.toFixed(4), z: +p.z.toFixed(4), kind: ['ours', 'theirs', 'head'][who.getX(i)], strength: +who.getY(i).toFixed(2) };
    });
  };
  /** What there should be: one under everybody on the field who is not over a shoulder. */
  const expected = (s: Squad) => [...s['members'].values()].filter(m => !m.leaving && !m.held).map(m => ({ x: +m.piece.root.position.x.toFixed(4), z: +m.piece.root.position.z.toFixed(4), kind: m.head ? 'head' : m.side, strength: m.piece.down ? 0.33 : 1 }));
  const start = (calm = false) => squad([ours('a', FIVE[0]), ours('b', hexAt(-1, 5)), theirs('f', hexAt(0, -3)), { ...theirs('g', hexAt(1, -3)), head: true }], calm);

  it('are under everybody at once, with the side of each, and the leader of theirs apart', () => {
    const s = start();
    expect(rings(s)).toEqual(expected(s));
    expect(rings(s).map(r => r.kind)).toEqual(['ours', 'ours', 'theirs', 'head']);
    expect(rings(s).map(r => r.strength)).toEqual([1, 1, 1, 1]);
  });

  it.each([false, true])('are where they belong after each kind of event (calm: %s)', async calm => {
    const s = start(calm), foe = hexAt(0, -3);
    const events: [string, () => unknown][] = [
      ['walk', () => s.walk('a', FIVE)], ['shoot', () => s.shoot('a', 'f', true)], ['duck', () => s.duck('a', true)], ['watch', () => s.watch('f', true)],
      ['fall', () => s.fall('b')], ['lift', () => s.lift('a', 'b')], ['walk back', () => s.walk('a', [...FIVE].reverse())], ['drop', () => s.drop('a')], ['rise', () => s.rise('b')],
      ['talk', () => s.talk('a', 'f')], ['treat', () => s.treat('a', 'a')], ['hit', () => s.hit('f', foe)], ['throw', () => s.throwAt('a', foe)], ['pulse', () => s.pulse('a')], ['flinch', () => s.flinch(['f'])],
      ['leave', () => s.leave('a')], ['run', () => s.run(['f', 'g'])],
    ];
    for (const [what, happen] of events) {
      void happen(); await run(s, 12);
      expect(rings(s), what).toEqual(expected(s));
    }
    expect(rings(s).map(r => r.kind)).toEqual(['ours']);
  });

  it('go along with whoever walks', async () => {
    const s = start();
    void s.walk('a', FIVE); await run(s, 1.5);
    expect(off(s, 'a', FIVE[0])).toBeGreaterThan(0.02);
    expect(off(s, 'a', FIVE[5])).toBeGreaterThan(0.02);
    expect(rings(s)).toEqual(expected(s));
  });

  it('are faint under whoever is down, and none under whoever is carried or gone', async () => {
    const s = start();
    void s.fall('f'); await run(s, 2);
    expect(rings(s)[2]).toMatchObject({ kind: 'theirs', strength: 0.33 });
    void s.lift('a', 'f'); await run(s, 2);
    expect(rings(s).map(r => r.kind)).toEqual(['ours', 'ours', 'head']);
    void s.leave('a');
    s.tick(1 / 60);
    expect(rings(s).map(r => r.kind)).toEqual(['ours', 'head']);
    s.clear();
    expect([s.sides.mesh.count, s.sides.mesh.visible]).toEqual([0, false]);
  });

  it('lie on the slope of the ground', () => {
    const rise = at.map(h => ({ ...h, y: h.x * 0.4 + h.z * 0.2 })), s = new Squad({ ...stage, height: (x: number, z: number) => x * 0.4 + z * 0.2 } as Floor, rise), m = new THREE.Matrix4();
    s.place([ours('a', hexAt(1, 2))]);
    s.sides.mesh.getMatrixAt(0, m);
    const centre = new THREE.Vector3().setFromMatrixPosition(m), edge = new THREE.Vector3(0.03, 0, 0.02).applyMatrix4(m);
    expect(edge.y - centre.y).toBeCloseTo(0.03 * 0.4 + 0.02 * 0.2, 6);
  });

  it('are drawn in one call for all of them, under the marks of the grid and behind what stands in front', () => {
    const s = start(), { mesh } = s.sides;
    expect(s.root.children.filter(c => c instanceof THREE.InstancedMesh && c !== s.effects.mesh)).toEqual([mesh]);
    expect(mesh.count).toBe(4);
    expect([mesh.material.depthTest, mesh.material.depthWrite, mesh.renderOrder < 2]).toEqual([true, false, true]);
  });
});

describe('a hit on the suit', () => {
  beforeAll(() => loadMoves(new Blob([readFileSync('public/art/moves.bin')])));

  it('is a step back with sparks and the sound of metal, not the flinch of a wound, and they stay on their hexagon', async () => {
    const s = squad([ours('a', hexAt(0, 3)), theirs('t', hexAt(0, 0))]), body = piece(s, 'a').root.children[0], heard: string[] = [];
    s.onNoise = what => { heard.push(what); };
    const flinch = vi.spyOn(piece(s, 'a'), 'nudge'), done = kept(s.shoot('t', 'a', true, () => {}, true));
    let far = 0;
    await run(s, 3, () => { far = Math.max(far, Math.hypot(body.position.x, body.position.z)); });
    expect(far).toBeGreaterThan(SIZE * 0.1);
    expect(Math.hypot(body.position.x, body.position.z)).toBe(0);
    expect(off(s, 'a', hexAt(0, 3))).toBeLessThan(1e-6);
    expect(heard).toContain('suit');
    expect(flinch).not.toHaveBeenCalled();
    expect(done()).toBe(true);
  });
});

describe('somebody who goes down and gets up again', () => {
  it('lies for a moment, and stands again', async () => {
    const s = squad([ours('a', FIVE[0])]), a = piece(s, 'a'), done = kept(s.stumble('a'));
    expect(a.down).toBe(true); await run(s, 1.5); expect(done()).toBe(true); expect(a.down).toBe(false);
  });
});
