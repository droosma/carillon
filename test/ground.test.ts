import { describe, expect, it } from 'vitest';
import { WORKS } from '../src/content/works.ts';
import { adds, around, explore, gains, ideas, knows, landIncome, lands, MARK, marked, order, stepsOut, TILES, workReply } from '../src/core/ground.ts';
import { newGame, run } from '../src/core/game.ts';
import { sum } from '../src/core/mods.ts';
import { incomeOf } from '../src/core/week.ts';
import { WEEK } from '../src/core/time.ts';
import { skip } from './helpers.ts';
import type { GameState, World } from '../src/core/types.ts';

/** A system that is ours, with its first planet fully explored. */
function settled(seed = 11): { s: GameState; w: World } { const s = newGame(seed), w = s.worlds[s.flags.first_world]; w.know = 3; w.station = 1; for (const p of w.planets) { p.seen = true; p.known = TILES; } s.res.supply = 500; return { s, w }; }

describe('the ground of a planet', () => {
  it('has nineteen hexagons round exactly one gate, and somewhere to begin', () => {
    for (let seed = 1; seed <= 25; seed++) { const s = newGame(seed); for (const w of s.worlds.filter(k => k.kind === 'world')) w.planets.forEach((p, k) => { const l = lands(w, k); expect(l).toHaveLength(TILES); expect(l.filter(t => t === 'gate')).toHaveLength(1); expect(l[0]).toBe('gate'); expect(l[MARK] === 'mark').toBe(marked(w, k)); expect(around(0).filter(t => l[t] === 'rough').length).toBeLessThanOrEqual(1); expect(around(0).some(t => l[t] === 'open' || l[t] === 'rich')).toBe(true); for (const need of ['rich', 'high', 'old'] as const) expect(l.includes(need), `${need} on ${p.name}`).toBe(true); expect(lands(w, k)).toEqual(l); expect([...order(p)].sort((a, b) => a - b)).toEqual(Array.from({ length: TILES }, (_, i) => i)); }); }
  });
  it('is explored from the gate outwards', () => { const { w } = settled(), p = w.planets[0]; p.known = 0; explore(p, 3); expect(p.known).toBe(4); expect(knows(p, 0)).toBe(true); for (const t of order(p).slice(0, 4)) expect(stepsOut(t)).toBeLessThanOrEqual(1); explore(p, 99); expect(p.known).toBe(TILES); });
  it('lets us build only next to the gate or next to what we built, one thing at a time, and only with a way station', () => {
    const { s, w } = settled(), l = lands(w, 0), near = around(0).find(t => l[t] === 'open' || l[t] === 'rich')!, far = Array.from({ length: TILES }, (_, t) => t).find(t => stepsOut(t) === 2 && (l[t] === 'open' || l[t] === 'rich'))!; expect(workReply(s, w, 0, far, 'garden').ok).toBe(false);
    w.station = 0; expect(run(s, { do: 'work', world: w.i, planet: 0, at: near, work: 'garden' }).ok).toBe(false); w.station = 1; const had = s.res.supply; expect(run(s, { do: 'work', world: w.i, planet: 0, at: near, work: 'garden' }).ok).toBe(true); expect(s.res.supply).toBe(had - WORKS.garden.cost); expect(landIncome(w, 'supply')).toBe(0); const next = around(near).find(t => t !== 0 && stepsOut(t) === 2 && l[t] !== 'rough'); void next; const r = workReply(s, w, 0, around(0).find(t => t !== near && l[t] !== 'rough' && l[t] !== 'mark')!, 'garden'); expect(r.ok).toBe(false);
    skip(s, WEEK - 1); expect(w.planets[0].works[0].left).toBe(1); skip(s, 1); expect(w.planets[0].works[0].left).toBe(0); expect(landIncome(w, 'supply')).toBe(WORKS.garden.gives.supply! + (l[near] === 'rich' ? WORKS.garden.plus![0].v : 0)); expect(run(s, { do: 'clear_work', world: w.i, planet: 0, at: near }).ok).toBe(true); expect(landIncome(w, 'supply')).toBe(0);
  });
  it('makes neighbours worth more, and less each time: the second of a kind counts half and the third nothing', () => {
    const { w } = settled(), p = w.planets[0], spot = around(0)[0], next = around(spot).filter(t => t !== 0).slice(0, 3), own = WORKS.barn.gives.supply!, per = WORKS.barn.plus![0].v, worth = (n: number): number => { p.works = next.slice(0, n).map(t => ({ at: t, id: 'garden' as const, left: 0 })); return gains(w, 0, spot, 'barn').reduce((sum, g) => sum + g.v, 0); };
    expect([0, 1, 2, 3].map(worth)).toEqual([own, own + per, own + per * 1.5, own + per * 1.5]);
    p.works = [{ at: spot, id: 'barn', left: 0 }]; expect(adds(w, 0, next[0], 'garden').supply).toBe(WORKS.garden.gives.supply! + (lands(w, 0)[next[0]] === 'rich' ? WORKS.garden.plus![0].v : 0) + per);
  });
  it('counts in the weekly income, quiets the gate with hedges, and stops when the lamp goes out', () => {
    const { s, w } = settled(), before = incomeOf(s, 'supply'), hush = sum(s, 'hush_sound'), near = around(0).filter(t => ['open', 'rich'].includes(lands(w, 0)[t])); w.planets[0].works = [{ at: near[0], id: 'garden', left: 0 }, { at: around(0).find(t => t !== near[0])!, id: 'hedge', left: 0 }]; expect(incomeOf(s, 'supply')).toBeGreaterThan(before); expect(sum(s, 'hush_sound')).toBe(hush + 1); w.silent = true; expect(landIncome(w, 'supply')).toBe(0); expect(sum(s, 'hush_sound')).toBe(hush);
  });
  it('always has a sensible idea, and never one that is refused', () => { for (let seed = 1; seed <= 12; seed++) { const { s, w } = settled(seed); s.study.done.push('overtones', 'drainage', 'good_manners', 'felt_lining'); for (let n = 0; n < 14; n++) { const i = ideas(s, w)[0]; if (!i) break; expect(run(s, { do: 'work', world: w.i, planet: i.planet, at: i.at, work: i.id }).ok).toBe(true); for (const p of w.planets) for (const b of p.works) b.left = 0; } expect(w.planets.reduce((n, p) => n + p.works.length, 0)).toBeGreaterThan(5); } });
});
