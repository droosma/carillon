// The Coda: a small galaxy beyond the rim that only the long call reaches.
import { describe, expect, it } from 'vitest';
import { addressCost, calculate, signals } from '../src/core/address.ts';
import { newGame, upgrade, type Command, run } from '../src/core/game.ts';
import { DISC, neighbours } from '../src/core/hex.ts';
import { codaGate, learnNear, lightYears, placeOf, sense } from '../src/core/map.ts';
import { ENCOUNTERS } from '../src/content/index.ts';
import { nextSilent, silence } from '../src/core/week.ts';
import { deck } from '../src/core/field.ts';
import type { GameState } from '../src/core/types.ts';
import { skip } from './helpers.ts';
import { asWeeks } from './old-saves.ts';

const coda = (s: GameState) => s.worlds.filter(w => w.coda);
const heard = (seed = 3): GameState => { const s = newGame(seed); s.study.current = 'long_ring'; s.study.done.push('felt_lining'); s.study.points.long_ring = 200; skip(s, 2); return s; };
describe('the Coda', () => {
  it('is seven systems that touch nothing on the map', () => { const s = newGame(1); expect(coda(s)).toHaveLength(7); for (const w of coda(s)) { expect(w.know).toBe(0); expect(w.planets.length).toBeGreaterThan(1); for (const n of neighbours(w.i)) expect(s.worlds[n].coda).toBe(true); } for (const w of s.worlds.slice(0, DISC)) for (const n of neighbours(w.i)) expect(n).toBeLessThan(DISC); });
  it('is the same for the same seed, and leaves the rest of the map alone', () => { const a = newGame(7), b = newGame(7), old = structuredClone(a); old.worlds = old.worlds.slice(0, DISC); old.version = 5; const past = asWeeks(old); past.version = 4; expect(coda(a)).toEqual(coda(b)); expect(upgrade(past)).toBe(true); expect(past.worlds).toEqual(a.worlds); expect(past.version).toBe(a.version); });
  it('refuses saves that are too old', () => { const s = newGame(1); s.version = 3; expect(upgrade(s)).toBe(false); });
  it('is heard for the first time with long-range lock, and costs a great deal to work out', () => {
    const quiet = newGame(3); expect(signals(quiet).some(w => w.coda)).toBe(false); const s = heard(), w = codaGate(s)!; expect(w.know).toBe(1); expect(signals(s)).toContain(w); expect(addressCost(s, w)).toBeGreaterThan(30); expect(lightYears(w)).toBeGreaterThan(160000);
    expect(run(s, { do: 'compute', world: w.i } as Command).ok).toBe(true); calculate(s, addressCost(s, w)); expect(w.know).toBe(2); expect(coda(s).filter(o => o.know === 1).length).toBe(6);
  });
  it('is never found by looking around at home, and the other way round', () => { const s = newGame(5); learnNear(s, 1, 80); sense(s, 1, 80); expect(coda(s).every(w => w.know === 0)).toBe(true); const c = codaGate(s)!, had = s.worlds.slice(0, DISC).map(w => w.know); c.know = 2; learnNear(s, c.i, 3); expect(s.worlds.slice(0, DISC).map(w => w.know)).toEqual(had); expect(coda(s).filter(w => w.know === 2).length).toBeGreaterThan(1); });
  it('never falls silent', () => { const s = newGame(2); s.season = 3; for (let w = nextSilent(s)[0]; w; w = nextSilent(s)[0]) silence(s, w, []); expect(coda(s).some(w => w.silent)).toBe(false); });
  it('has situations of its own, and none about the powers of our galaxy', () => { const s = heard(), here = deck(s, placeOf(codaGate(s)!), s.crew.slice(0, 3), 'standard', []), home = deck(s, placeOf(s.worlds[1]), s.crew.slice(0, 3), 'standard', []); expect(here.length).toBeGreaterThan(12); expect(here.filter(d => d.e.coda).length).toBeGreaterThan(5); expect(here.some(d => d.e.power || d.e.minor)).toBe(false); expect(home.some(d => d.e.coda)).toBe(false); expect(ENCOUNTERS.filter(e => e.coda).length).toBe(8); });
});
