import { placeOf } from '../src/core/map.ts';
import { describe, expect, it } from 'vitest';
import { CELLS, DISC, indexOf, neighbours, ring } from '../src/core/hex.ts';
import { chord } from '../src/core/tonal.ts';
import { newGame, run, type Command } from '../src/core/game.ts';
import { odds, rollBand, teamScore } from '../src/core/checks.ts';
import { suggest, asks } from '../src/core/field.ts';
import { incomeLines, incomeOf, raidOdds, holdOdds } from '../src/core/week.ts';
import { ledger, opinion, say } from '../src/core/powers.ts';
import type { GameState } from '../src/core/types.ts';

const copy = <T>(t: T): T => JSON.parse(JSON.stringify(t));
describe('map', () => {
  it('has 61 cells and seven more outside our galaxy, a unique chord each, and neighbours that agree', () => { expect(DISC).toBe(61); expect(CELLS).toHaveLength(DISC + 7); expect(new Set(CELLS.map(c => chord(...c).join())).size).toBe(CELLS.length); for (let i = 0; i < CELLS.length; i++) for (const n of neighbours(i)) expect(neighbours(n)).toContain(i); expect(indexOf(0, 0)).toBe(0); expect(ring(-2, 5)).toBe(5); });
  it('gives every seed a connected map with one known world, all powers and all small cultures', () => {
    for (let seed = 1; seed <= 60; seed++) { const s = newGame(seed), real = s.worlds.filter(w => w.kind === 'world' && !w.coda), seen = new Set([0]), todo = [0]; while (todo.length) for (const n of neighbours(todo.pop()!)) if (!seen.has(n) && s.worlds[n].kind !== 'void') { seen.add(n); todo.push(n); } expect(real.every(w => seen.has(w.i))).toBe(true);
      expect(real.filter(w => w.know === 2)).toHaveLength(1); expect(new Set(real.map(w => w.owner).filter(Boolean)).size).toBe(5); expect(new Set(real.map(w => w.minor).filter(Boolean)).size).toBe(8); expect(real.filter(w => w.feature === 'great_bell')).toHaveLength(7); expect(new Set(real.map(w => w.name)).size).toBe(real.length); }
  });
});
describe('odds', () => {
  it('shows a breakdown that adds up to the number on screen', () => { const s = newGame(3), team = s.crew.slice(0, 3), o = odds(s, team, { skill: 'scout', diff: 0, tags: ['hazard'] }, { par: 4, lessons: 1 }); const raw = o.parts.reduce((n, p) => n + p.v, 0); expect(o.chance).toBe(Math.max(5, Math.min(95, Math.round(raw)))); expect(o.parts.some(p => p.label === 'Lessons learned' && p.v === 8)).toBe(true); });
  it('rolls what it shows', () => { const s = newGame(9), o = odds(s, s.crew.slice(0, 3), { skill: 'force', diff: 0 }, { par: 4 }); let good = 0; const n = 20000; for (let i = 0; i < n; i++) { const b = rollBand(s, o).band; if (b === 'success' || b === 'triumph') good++; } expect(Math.abs((100 * good) / n - o.chance)).toBeLessThan(1.2); });
  it('makes a better team better', () => { const s = newGame(4), c = s.crew; expect(teamScore(c.slice(0, 3), 'lore')).toBeGreaterThan(teamScore(c.slice(1, 3), 'lore')); });
});
describe('bookkeeping', () => {
  it('income lines add up, and the ledger adds up to the opinion', () => { const s = newGame(5); expect(incomeLines(s, 'supply').reduce((n, l) => n + l.v, 0)).toBe(incomeOf(s, 'supply')); s.powers.longtow.met = true; say(s, 'longtow', 12, 'a'); say(s, 'longtow', -5, 'b'); expect(ledger(s, 'longtow').reduce((n, l) => n + l.v, 0)).toBe(opinion(s, 'longtow')); });
  it('has no raids while nobody can hear us', () => { const s = newGame(6); s.week = 12; s.echo = 20; expect(raidOdds(s)).toBe(0); s.echo = 60; expect(raidOdds(s)).toBeGreaterThan(15); const h = holdOdds(s); expect(h).toBeGreaterThan(5); expect(h).toBeLessThan(100); });
  it('looking at the odds never changes the game', () => { const s = newGame(8), before = JSON.stringify(s), w = placeOf(s.worlds.find(k => k.know === 2)!); asks(s, w, suggest(s, w)); holdOdds(s); incomeOf(s, 'insight'); expect(JSON.stringify(s)).toBe(before); });
});
describe('saves', () => {
  it('a loaded save plays out exactly like the original', () => { const a = newGame(21), w = placeOf(a.worlds.find(k => k.know === 2)!), go = { do: 'launch', world: w.i, team: suggest(a, w).map(c => c.id), approach: 'standard', kits: [] } satisfies Command; expect(run(a, go).ok).toBe(true); const b = copy(a); const step = (s: GameState) => { const o = s.field!.run!; run(s, { do: 'field_choose', option: s.field!.run!.scene === o.scene ? firstOption(s) : '' }); }; step(a); step(b); expect(b).toEqual(a); });
});
const firstOption = (s: GameState): string => { for (const id of ['open', 'share', 'path', 'sit', 'tally']) { const t = copy(s); if (run(t, { do: 'field_choose', option: id }).ok) return id; } return ''; };
