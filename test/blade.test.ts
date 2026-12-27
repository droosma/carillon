// The call blade: whole until something breaks it, and whole again in its own time.
import { describe, expect, it } from 'vitest';
import { bladeBack, bladeOut, breakBlade, mendBlade } from '../src/core/blade.ts';
import { newGame, upgrade, VERSION } from '../src/core/game.ts';
import { weeks } from '../src/core/time.ts';
import { skip } from './helpers.ts';
import type { GameState, World } from '../src/core/types.ts';

const world = (s: GameState): World => s.worlds[s.flags.first_world];

describe('the call blade', () => {
  it('is whole everywhere in a new game', () => { const s = newGame(5); for (const w of s.worlds) w.planets.forEach((_, i) => expect(bladeOut(s, w, i), `${w.name} ${i}`).toBe(false)); expect(bladeOut(s, s.worlds.find(w => w.kind === 'home')!, 0)).toBe(false); });
  it('is out for three weeks once broken, on that planet only', () => { const s = newGame(5), w = world(s); breakBlade(s, w, 0); expect(bladeOut(s, w, 0)).toBe(true); expect(bladeBack(s, w, 0)).toBe(weeks(3)); expect(bladeOut(s, w, 1)).toBe(false); });
  it('is whole again when the time is up', () => { const s = newGame(5), w = world(s); breakBlade(s, w, 0); skip(s, weeks(3)); expect(bladeOut(s, w, 0)).toBe(false); expect(bladeBack(s, w, 0)).toBe(0); });
  it('does not break at the gate we look after', () => { const s = newGame(5), w = world(s); w.station = 1; breakBlade(s, w, 0); expect(bladeOut(s, w, 0)).toBe(false); breakBlade(s, w, 1); expect(bladeOut(s, w, 1)).toBe(true); });
  it('cannot be broken at home', () => { const s = newGame(5), home = s.worlds.find(w => w.kind === 'home')!; breakBlade(s, home, 0); expect(bladeOut(s, home, 0)).toBe(false); expect(home.planets[0]).not.toHaveProperty('blade'); });
  it('is whole in a game saved by version 7', () => { const s = newGame(5); s.version = 7; expect(upgrade(s)).toBe(true); expect(s.version).toBe(VERSION); expect(bladeOut(s, world(s), 0)).toBe(false); });
  it('stays broken in a saved game until it is mended', () => { const s = newGame(5); breakBlade(s, world(s), 0); const back = JSON.parse(JSON.stringify(s)) as GameState; expect(bladeOut(back, world(back), 0)).toBe(true); mendBlade(world(back), 0); expect(world(back).planets[0]).not.toHaveProperty('blade'); });
});
