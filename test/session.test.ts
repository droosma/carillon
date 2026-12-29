// What the screen adds to the rules about time: taking things back, coming back, and the news.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, begin, change, comeBack, elapse, game, goOnHere, loadText, planning, saveText, saveTo, tellNews, ui, undo, undoName } from '../src/ui/session.ts';
import { still } from '../src/ui/beat.ts';
import { back, choosePlanet, openWorld, putPlan, toggleSeat } from '../src/ui/map.tsx';
import { signals } from '../src/core/address.ts';
import { meet } from '../src/core/adviser.ts';
import { survey } from '../src/core/map.ts';
import { now } from '../src/core/time.ts';

beforeEach(() => { const s = begin('standard', true, 6); survey(s, s.worlds[s.flags.first_world], 0, 0); s.res.supply = 90; });
vi.mock('../src/ui/stage.ts', async original => ({ ...await original<object>(), lookAt: () => {} }));

describe('taking something back', () => {
  it('gives back what it cost, but not the time', () => {
    act({ do: 'study', topic: 'ropework' }); elapse(20); const had = game().res.supply; act({ do: 'build', slot: 0, room: 'lab' }); expect(game().res.supply).toBeLessThan(had); const from = now(game()); let left = 15; while (left > 0) left -= elapse(left).passed;
    const points = game().study.points.ropework!; expect(undoName()).toBe('building'); expect(undo()).toBe(true); expect(now(game())).toBe(from + 15); expect(game().rooms[0]).toBeNull(); expect(game().res.supply).toBeGreaterThanOrEqual(had); expect(game().study.points.ropework).toBeCloseTo(points, 6);
  });
  it('is possible for a while, and then no longer', () => { act({ do: 'build', slot: 0, room: 'lab' }); elapse(30); expect(undoName()).toBe('building'); let left = 20; while (left > 0) { game().queue = []; left -= elapse(left).passed; } expect(undoName()).toBe(''); expect(undo()).toBe(false); });
});
describe('coming back', () => {
  it('does not take back what was done before an absence', () => { game().alone = 1800; act({ do: 'study', topic: 'ropework' }); act({ do: 'build', slot: 0, room: 'lab' }); expect(undoName()).toBe('building'); comeBack(700); expect(undoName()).toBe(''); expect(game().rooms[0]!.left).toBe(0); });
  it('tells what the labs did, once, and leaves the calendar alone', () => {
    game().alone = 1800; act({ do: 'study', topic: 'ropework' }); act({ do: 'compute', world: signals(game())[0].i }); const at = now(game()); comeBack(5400); expect(now(game())).toBe(at); expect(ui.back?.seconds).toBe(5400); expect(ui.back!.lines.some(l => /Hostile Terrain/.test(l.text))).toBe(true); expect(ui.back!.lines.some(l => /Address calculated/.test(l.text))).toBe(true); ui.back = null; comeBack(5400); expect(ui.back).toBeNull();
  });
  it('says nothing after a moment, and nothing when nothing was finished', () => { act({ do: 'study', topic: 'ropework' }); comeBack(20); expect(ui.back).toBeNull(); expect(game().study.points.ropework).toBeGreaterThan(0.3); comeBack(0.2); comeBack(-50); comeBack(Number.NaN); expect(ui.back).toBeNull(); });
  it('counts the time since the automatic save when a game is continued, and not for any other save', () => {
    game().alone = 1800; act({ do: 'study', topic: 'ropework' }); const text = JSON.stringify({ ...JSON.parse(saveText()), when: Date.now() - 7_200_000 }); expect(loadText(text)).toBe(''); expect(game().study.done).not.toContain('ropework'); expect(ui.back).toBeNull(); expect(loadText(text, true)).toBe(''); expect(game().study.done).toContain('ropework'); expect(ui.back!.seconds).toBeGreaterThan(7000); expect(ui.speed).toBe(0);
  });
});
describe('the news', () => { it('keeps the last thirty lines', () => { ui.feed = []; for (let i = 0; i < 40; i++) tellNews([{ text: `n${i}`, tone: 'plain', kind: 'story', at: i }]); expect(ui.feed).toHaveLength(30); expect(ui.feed.at(-1)!.text).toBe('n39'); expect(new Set(ui.feed.map(f => f.id)).size).toBe(30); }); });

describe('two tabs with one game', () => {
  const box = new Map<string, string>();
  beforeEach(() => { box.clear(); Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { box.set(k, v); }, removeItem: (k: string) => { box.delete(k); } } }); });
  it('never writes over a game that went on somewhere else', () => {
    expect(saveTo('auto')).toBe(true); const theirs = JSON.stringify({ ...JSON.parse(saveText()), when: Date.now() + 5000, state: { ...game(), week: 15 } }); box.set('carillon:save:auto', theirs); ui.speed = 2;
    expect(saveTo('auto')).toBe(false); expect(box.get('carillon:save:auto')).toBe(theirs); expect(ui.elsewhere).toBe(true); expect(ui.speed).toBe(0); expect(saveTo('one')).toBe(true);
    goOnHere(); expect(ui.elsewhere).toBe(false);
  });
  it('writes over an older one without asking', () => { box.set('carillon:save:auto', JSON.stringify({ version: 5, when: Date.now() - 9e6, state: {} })); expect(saveTo('auto')).toBe(true); expect(ui.elsewhere).toBe(false); });
});
describe('two absences in a row', () => { it('are told together', () => { game().alone = 1800; act({ do: 'build', slot: 0, room: 'lab' }); act({ do: 'study', topic: 'ropework' }); comeBack(310); const first = ui.back!.lines.length; expect(first).toBeGreaterThan(0); comeBack(1500); expect(ui.back!.lines.length).toBeGreaterThan(first); expect(ui.back!.seconds).toBe(1810); expect(ui.back!.lines.some(l => /Research lab/.test(l.text))).toBe(true); }); });
describe('the clock while a system is open', () => {
  let near = 0, far = 0;
  beforeEach(() => {
    const s = begin('standard', false, 11); meet(s, 'supply'); s.stats.trips = 1; ui.stage = 'game'; near = s.flags.first_world; far = s.worlds.find(w => w.kind === 'world' && w.i !== near && w.planets.length)!.i; survey(s, s.worlds[near], 0, 0); survey(s, s.worlds[far], 0, 0);
  });
  const goesOn = () => { expect(planning()).toBe(false); expect(still()).toBe(''); };
  const waits = () => { expect(planning()).toBe(true); expect(still()).toBe('planning'); };
  const change_team = () => toggleSeat(ui.plan!.team[0]);
  it('goes on with nothing open', goesOn);
  it('goes on when a system with an address is opened', () => { openWorld(near); expect(ui.plan).not.toBeNull(); goesOn(); });
  it('goes on when a signal is opened', () => { openWorld(signals(game())[0].i); expect(ui.plan).toBeNull(); goesOn(); });
  it('goes on when another planet of it is chosen', () => { openWorld(near); openWorld(near, 1); expect(ui.plan!.planet).toBe(1); goesOn(); });
  it('waits once a crew member is taken off the team', () => { openWorld(near); change_team(); waits(); });
  it('waits once the approach is changed', () => { openWorld(near); putPlan({ approach: 'quiet' }); expect(ui.plan!.approach).toBe('quiet'); waits(); });
  it('waits once a kit is packed', () => { openWorld(near); putPlan({ kits: [game().kits[0]] }); waits(); });
  it('goes on when another planet is chosen after a change', () => { openWorld(near); change_team(); waits(); choosePlanet(1); expect(ui.plan!.planet).toBe(1); goesOn(); });
  it('goes on once the panel is closed', () => { openWorld(near); change_team(); back(); goesOn(); });
  it('goes on when another system is opened after that', () => { openWorld(near); change_team(); openWorld(far); expect(ui.plan!.world).toBe(far); goesOn(); });
  it('goes on with the setting off', () => { change({ wait: false }); try { openWorld(near); change_team(); expect(ui.plan!.own).toBe(true); goesOn(); } finally { change({ wait: true }); } });
});
