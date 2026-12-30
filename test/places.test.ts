// How many buildings a planet keeps running, and what happens to a game that had more of them.
import { describe, expect, it } from 'vitest';
import { around, build, full, ideas, knows, landIncome, lands, places, TILES, workReply } from '../src/core/ground.ts';
import { newGame, upgrade, VERSION } from '../src/core/game.ts';
import type { GameState, World } from '../src/core/types.ts';

function settled(): { s: GameState; w: World } { const s = newGame(11), w = s.worlds[s.flags.first_world]; w.know = 3; w.station = 1; for (const p of w.planets) { p.seen = true; p.known = TILES; } s.res.supply = 500; return { s, w }; }
const free = (w: World): number[] => Array.from({ length: TILES - 1 }, (_, i) => i + 1).filter(t => ['open', 'rich'].includes(lands(w, 0)[t]) && knows(w.planets[0], t) && !w.planets[0].works.some(k => k.at === t));
const domes = (w: World, n: number): void => { for (let i = 0; i < n; i++) w.planets[0].works.push({ at: free(w)[0], id: 'garden', left: 0 }); };

describe('the places of a planet', () => {
  it('are three, and one more at 12 and at 19 surveyed hexagons', () => {
    const { w } = settled(), p = w.planets[0];
    expect([1, 7, 11, 12, 18, 19].map(known => { p.known = known; return places(p); })).toEqual([3, 3, 3, 4, 4, 5]);
  });
  it('take no further building when they are all taken, and say what would help', () => {
    const { s, w } = settled(), p = w.planets[0], at = around(0).find(t => ['open', 'rich'].includes(lands(w, 0)[t]))!;
    p.known = 7; p.works = []; for (let i = 0; i < 3; i++) p.works.push({ at: TILES + i, id: 'garden', left: 0 });
    expect(build(s, w, 0, at, 'garden')).toEqual({ ok: false, why: 'All 3 places here are taken. Survey 12 hexagons for one more place, or dismantle something.' });
    p.known = TILES; expect(build(s, w, 0, at, 'garden').ok).toBe(true); expect(full(p)).toBeUndefined();
  });
  it('say that surveying makes room, on a planet with more buildings than places', () => {
    const { w } = settled(), p = w.planets[0]; p.works = []; for (let i = 0; i < 4; i++) p.works.push({ at: TILES + i, id: 'garden', left: 0 });
    p.known = 7; expect(full(p)).toBe('4 buildings run here, and there are 3 places. All of them go on working. Survey 19 hexagons to make room for another, or dismantle until fewer than 3 stand.');
    p.known = TILES; expect(places(p)).toBeGreaterThan(p.works.length); expect(full(p)).toBeUndefined();
  });
  it('are not proposed on a full planet', () => {
    const { s, w } = settled(); domes(w, 5);
    expect(ideas(s, w).filter(i => i.planet === 0)).toEqual([]);
  });
  it('leave a saved game with nine buildings all nine, running, and say why there is no tenth', () => {
    const { s, w } = settled(); domes(w, 9);
    const saved = JSON.parse(JSON.stringify(s)) as GameState; saved.version = VERSION;
    expect(upgrade(saved)).toBe(true);
    const there = saved.worlds[w.i], p = there.planets[0];
    expect(p.works).toHaveLength(9); expect(landIncome(there, 'supply')).toBe(landIncome(w, 'supply')); expect(landIncome(there, 'supply')).toBeGreaterThanOrEqual(18);
    const at = Array.from({ length: TILES - 1 }, (_, i) => i + 1).find(t => ['open', 'high', 'old'].includes(lands(there, 0)[t]) && !p.works.some(k => k.at === t))!;
    expect(workReply(saved, there, 0, at, 'mast')).toEqual({ ok: false, why: '9 buildings run here, and there are 5 places. All of them go on working, but nothing more can be built until fewer than 5 stand.' });
  });
});
