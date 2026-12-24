import { describe, expect, it } from 'vitest';
import { BAL } from '../src/content/balance.ts';
import { bestPlanet, launchReply, optionViews, stageOf, targets } from '../src/core/field.ts';
import { newGame, run } from '../src/core/game.ts';
import { placeOf, sister, survey } from '../src/core/map.ts';
import { echoDrift, incomeOf, keptLit } from '../src/core/week.ts';
import { skipWeek } from './helpers.ts';
import type { GameState } from '../src/core/types.ts';

const optionsOf = (s: GameState): string[] => optionViews(s, s.field!.run!, stageOf(s)).filter(o => o.open).map(o => o.id);

describe('star systems', () => {
  it('gives every system one to three planets, all different, with names of their own', () => {
    const sizes = [0, 0, 0, 0];
    for (let seed = 1; seed <= 40; seed++) {
      const s = newGame(seed), names = new Set<string>();
      for (const w of s.worlds.filter(k => k.kind === 'world')) {
        sizes[w.planets.length]++; expect(w.planets[0].name).toBe(w.name); expect(new Set(w.planets.map(p => p.biome)).size).toBe(w.planets.length);
        for (const p of w.planets) { expect(names.has(p.name), p.name).toBe(false); names.add(p.name); expect(p.left).toBeGreaterThan(0); }
        expect(w.featureOn).toBeLessThan(w.planets.length); if (w.feature === 'great_bell') expect(w.featureOn).toBe(0);
      }
    }
    expect(sizes[0]).toBe(0); for (const n of [1, 2, 3]) expect(sizes[n]).toBeGreaterThan(100);
  });
  it('numbers the other planets of a system in order', () => { expect(sister('Foxfire', 2)).toBe('Foxfire II'); expect(sister('Dead Heat', 3)).toBe('Dead Heat III'); for (const w of newGame(4).worlds.filter(k => k.kind === 'world')) expect(w.planets.map(p => p.name)).toEqual([w.name, `${w.name} II`, `${w.name} III`].slice(0, w.planets.length)); });
  it('reaches the other planets only after somebody has stood at the gate', () => {
    const s = newGame(5), w = s.worlds[s.flags.first_world], team = s.crew.slice(0, 3); expect(w.planets.length).toBe(2); expect(targets(s, w).map(p => p.planet)).toEqual([0]); expect(launchReply(s, placeOf(w, 1), team, []).ok).toBe(false);
    survey(s, w, 0, 1); expect(targets(s, w).map(p => p.planet)).toEqual([0, 1]); expect(bestPlanet(s, w)).toBe(1); expect(launchReply(s, placeOf(w, 1), team, []).ok).toBe(true);
  });
  it('sends the team to the planet that was asked for, and uses up a visit there', () => {
    const s = newGame(9), w = s.worlds[s.flags.first_world]; survey(s, w, 0, 1); s.res.supply = 60; const before = w.planets.map(p => p.left);
    expect(run(s, { do: 'launch', world: w.i, planet: 1, team: s.crew.slice(0, 3).map(c => c.id), approach: 'quiet', kits: [] }).ok).toBe(true); expect(s.field!.run!.planet).toBe(1);
    for (let n = 0; n < 60 && s.field; n++) {
      const f = s.field; if (f.step === 'over') run(s, { do: 'field_close' }); else if (f.step === 'between') run(s, { do: 'come_home' }); else if (f.step === 'clash') run(s, f.clash!.over ? { do: 'field_next' } : { do: 'field_fight', tactic: 'hold' });
      else if (f.run!.last) run(s, { do: 'field_next' }); else if (!optionsOf(s).some(o => run(s, { do: 'field_choose', option: o }).ok)) throw new Error('stuck');
    }
    expect(s.field).toBeNull(); expect(w.planets[1].left).toBe(before[1] - 1); expect(w.planets[0].left).toBe(before[0]); expect(w.planets[1].seen).toBe(true); expect(w.planets[1].last).toMatch(/^Week 1/);
  });
});

describe('what a week does', () => {
  it('lets a tenth of the Echo die away, never less than one', () => { const s = newGame(3); s.echo = 60; expect(echoDrift(s)).toBe(-6); s.echo = 3; expect(echoDrift(s)).toBe(-1); s.echo = 0; expect(echoDrift(s)).toBe(0); s.echo = 50; s.study.done.push('felt_lining'); expect(echoDrift(s)).toBe(-6); });
  it('keeps the halves of an income until they make a whole', () => { const s = newGame(3); expect(incomeOf(s, 'influence')).toBe(BAL.income.influence); const start = s.res.influence, seen: number[] = []; for (let i = 0; i < 4; i++) { skipWeek(s, g => { g.cards = []; g.echo = 0; }); seen.push(s.res.influence - start); } expect(seen).toEqual([0, 1, 1, 2]); });
  it('does not let the silence take a great bell that somebody minds, or a place the story needs', () => {
    const s = newGame(12); s.season = 3; s.week = 30; for (const p of Object.values(s.powers)) p.met = true; const bell = s.worlds.find(w => w.feature === 'great_bell' && !w.owner)!, site = s.worlds.find(w => w.kind === 'world' && w.ring === 4 && w !== bell)!; expect(keptLit(s, bell)).toBe(false); bell.station = 1; site.site = 'x'; expect(keptLit(s, bell) && keptLit(s, site)).toBe(true);
    for (let i = 0; i < 16 && !s.ending; i++) skipWeek(s, g => { g.cards = []; g.echo = 0; g.mandate = 90; g.wall = 100; bell.station = 1; site.site = 'x'; }); expect(bell.silent).toBe(false); expect(site.silent).toBe(false); expect(s.worlds.filter(w => w.silent).length).toBeGreaterThan(24);
  });
});
