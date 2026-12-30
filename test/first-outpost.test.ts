// The first outpost: proposed early, cheaper than the others, and the surface opens where to begin.
import { describe, expect, it, vi } from 'vitest';
import { advise, firstGround, HUSHABLE } from '../src/core/adviser.ts';
import { newGame, run } from '../src/core/game.ts';
import { firstOutpost, stationCost } from '../src/core/station.ts';
import { BAL } from '../src/content/balance.ts';
import { WORKS } from '../src/content/works.ts';
import { showGround } from '../src/ui/beat.ts';
import { begin, ui } from '../src/ui/session.ts';
import type { GameState, World } from '../src/core/types.ts';
import { skip } from './helpers.ts';

const picture = vi.hoisted(() => ({ place: 'map', toPlot: vi.fn() }));
vi.mock('../src/ui/stage.ts', async real => ({ ...await real<object>(), theatre: picture, settle: () => {} }));

/** A new player who is back from the third mission, and walked in the first system. */
function third(s: GameState = newGame(3)): { s: GameState; w: World } {
  const w = s.worlds[s.flags.first_world]; w.know = 3; w.owner = w.minor = ''; for (const p of w.planets) { p.seen = true; p.known = 3; }
  s.stats.trips = 3; s.week = 3; s.queue = []; s.openings = 1; s.res.supply = 40; s.study.current = 'ropework'; s.flags.walked = w.i + 1; s.flags.housed = 1; return { s, w };
}
const hero = (s: GameState) => s.crew.find(c => c.state === 'ready')!;
const build = (s: GameState, w: World) => expect(run(s, { do: 'way_station', world: w.i, crew: hero(s).id }).ok).toBe(true);
const stand = (s: GameState) => skip(s, 2 * 150 + 5, g => { g.cards = []; });

describe('the first outpost', () => {
  it('is proposed after the third mission, for where the team walked, and says why in at most two sentences', () => {
    const { s, w } = third(), a = advise(s);
    expect(a).toMatchObject({ rule: 27, target: { to: 'way_station', world: w.i } });
    expect(a.text).toContain(w.name); expect(a.text).toContain(`${BAL.station.first} Supply`); expect(a.text).toMatch(/a week\.$/);
    expect(a.text.split(/(?<=\.) /).length).toBeLessThanOrEqual(2);
    expect(Object.values(WORKS).some(k => a.text.includes(k.name.toLowerCase()))).toBe(true);
  });

  it('follows the team to the system where the last mission was closed', () => {
    const { s, w } = third(), other = s.worlds.find(k => k !== w && k.kind === 'world' && k.ring >= w.ring && k.i > w.i)!;
    other.know = 3; other.owner = other.minor = ''; for (const p of other.planets) { p.seen = true; p.known = 3; }
    delete s.flags.walked; expect(advise(s).target).toEqual({ to: 'way_station', world: w.i });
    s.field = { step: 'over', world: other.i, stage: 1 } as GameState['field']; expect(run(s, { do: 'field_close' }).ok).toBe(true);
    expect(advise(s)).toMatchObject({ rule: 27, target: { to: 'way_station', world: other.i } });
  });

  it('is not proposed before that, without money, or with nobody free', () => {
    const rules = (change: (s: GameState) => void) => { const { s } = third(); change(s); return advise(s).rule; };
    expect(rules(s => { s.stats.trips = 2; })).not.toBe(27);
    expect(rules(s => { s.res.supply = BAL.station.first - 1; })).not.toBe(27);
    expect(rules(s => { for (const c of s.crew) { c.state = 'away'; c.left = 90; } })).not.toBe(27);
    expect(rules(s => { s.openings = 0; })).not.toBe(27);
    expect(rules(s => { s.res.supply = BAL.station.first; })).toBe(27);
  });

  it('can be waved away, and is then not proposed again', () => {
    const { s } = third(); expect(HUSHABLE.has(27)).toBe(true);
    const quiet = { 27: s.week - 1 }; s.week += 20; s.res.supply = 100;
    expect([15, 27]).not.toContain(advise(s, quiet).rule);
  });

  it('costs less than the ones after it, and is proposed only once', () => {
    const { s, w } = third(); expect(stationCost(s)).toBe(BAL.station.first);
    build(s, w); expect(s.res.supply).toBe(40 - BAL.station.first); expect(stationCost(s)).toBe(BAL.station.supply + BAL.station.more);
    expect(advise(s).rule).not.toBe(27);
    w.station = w.building = 0; w.silent = true; expect(firstOutpost(s)).toBe(false); expect(stationCost(s)).toBe(BAL.station.supply);
  });

  it('leaves the price as it was for an old saved game with outposts', () => {
    const { s, w } = third(); w.station = 1;
    expect(stationCost(s)).toBe(BAL.station.supply + BAL.station.more); expect(advise(s).rule).not.toBe(27);
  });

  it('is answered with where to begin when it stands, until something is built there', () => {
    const { s, w } = third(); build(s, w); expect(firstGround(s)).toBeNull(); stand(s);
    const g = firstGround(s)!; expect(g.world).toBe(w.i);
    s.queue = []; s.wall = 100; s.mandate = 60; const a = advise(s);
    expect(a).toMatchObject({ rule: 28, target: { to: 'ground', world: w.i, planet: g.planet, at: g.at } });
    expect(a.text.split(/(?<=\.) /)).toHaveLength(1);
    s.res.supply = 40; expect(run(s, { do: 'work', world: w.i, planet: g.planet, at: g.at, work: g.id }).ok).toBe(true);
    expect(advise(s).rule).not.toBe(28); expect(firstGround(s)).toBeNull();
  });
});

describe('the surface when the first outpost stands', () => {
  function standing() {
    const { s, w } = third(begin('standard', false, 3)); build(s, w); stand(s); s.queue = [];
    Object.assign(ui, { stage: 'game', panel: null, world: -1, plan: null, land: null, busy: false, back: null, elsewhere: false, explain: '' });
    Object.assign(s.flags, { met_echo: 1, met_mandate: 1, met_wall: 1 });
    return { s, w };
  }

  it('opens with the best place lit up, only the first time', () => {
    const { s, w } = standing(), g = firstGround(s)!;
    showGround(); expect(ui.land).toEqual({ world: w.i, planet: g.planet, at: g.at, pick: g.id });
    ui.land = null; showGround(); expect(ui.land).toBeNull();
  });

  it.each([['the same planet', 0], ['another planet of the system', 1]])('lights the best place for a player who is already on %s', (_, away) => {
    const { s, w } = standing(), g = firstGround(s)!; picture.place = 'world'; picture.toPlot.mockClear();
    ui.land = { world: w.i, planet: (g.planet + away) % w.planets.length, at: -1 };
    showGround(); expect(ui.land).toEqual({ world: w.i, planet: g.planet, at: g.at, pick: g.id }); expect(picture.toPlot).toHaveBeenCalledWith(g.at);
    picture.place = 'map';
  });

  it('waits until the map is in the picture, also after loading a game', () => {
    standing(); picture.place = 'world'; showGround(); expect(ui.land).toBeNull();
    picture.place = 'map'; showGround(); expect(ui.land).not.toBeNull();
  });

  it('waits until the map is free', () => {
    standing(); ui.panel = 'crew'; showGround(); expect(ui.land).toBeNull();
    ui.panel = null; showGround(); expect(ui.land).not.toBeNull();
  });
});
