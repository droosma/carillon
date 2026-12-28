// What the screen does with a battle. The pictures and the sound are stand-ins that only write down what they are told.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BattleEvent } from '../src/core/battle/battle.ts';
import { HEXES, hexAt, next } from '../src/core/battle/field.ts';
import { newClash } from '../src/core/clash.ts';
import { run } from '../src/core/game.ts';
import { survey } from '../src/core/map.ts';
import type { Battle, GameState } from '../src/core/types.ts';
import { inBattle, mark, seen, setField, showEvents } from '../src/ui/battle-stage.ts';
import { act, begin, game, loadText, saveText, settings, takeBack, ui } from '../src/ui/session.ts';
import { forget, loadRest, openTheatre, skip, sync } from '../src/ui/stage.ts';
import { BLADES } from '../src/view/gate-shape.ts';

const heard = vi.hoisted(() => {
  const list: { what: string; args: any[]; at: number }[] = [], broken = new Set<string>(), given: Record<string, unknown> = {};
  const stand = (path: string, fixed: Record<string, unknown>): any => new Proxy(function () {}, {
    get: (_, key: string) => { const full = path ? `${path}.${key}` : key; return key === 'then' ? undefined : full in fixed ? fixed[full] : stand(full, fixed); },
    set: (_, key: string, value) => { given[path ? `${path}.${key}` : key] = value; return true; },
    apply: (_, __, args) => { if (broken.has(path)) throw new Error(`${path} is broken`); list.push({ what: path, args, at: Date.now() }); },
  });
  // what the picture answers: who it has wrong, and whether somebody is through the gate yet
  const wrong: string[] = [], doors: (() => void)[] = [];
  const slow = { by: 0 }, takes = (what: string, ms: (args: any[]) => number) => (...args: any[]) => { if (broken.has(what)) throw new Error(`${what} is broken`); list.push({ what, args, at: Date.now() }); return slow.by ? new Promise<void>(done => { setTimeout(done, ms(args) * slow.by); }) : undefined; };
  // a shot that says when it hits, and is over later: only where a test asks for it
  const aimed: { hits: number; over: number } = { hits: 0, over: 0 }, shoots = takes('battle.squad.shoot', () => 700);
  const answers = {
    'battle.squad.walk': takes('battle.squad.walk', args => args[2] * 1000),
    'battle.squad.shoot': (...args: any[]) => {
      if (!aimed.over) return shoots(...args);
      list.push({ what: 'battle.squad.shoot', args, at: Date.now() }); setTimeout(args[3], aimed.hits); return new Promise<void>(done => { setTimeout(done, aimed.over); });
    },
    'battle.squad.differs': (...args: any[]) => { list.push({ what: 'battle.squad.differs', args, at: Date.now() }); return wrong; },
    'battle.squad.leave': (...args: any[]) => { list.push({ what: 'battle.squad.leave', args, at: Date.now() }); return new Promise<void>(done => { doors.push(done); }); },
    // the charge goes off a little after it is thrown
    'battle.squad.throwAt': (...args: any[]) => { list.push({ what: 'battle.squad.throwAt', args, at: Date.now() }); setTimeout(args[2], 1150); return Promise.resolve(); },
  };
  return { list, stand, broken, given, wrong, doors, slow, aimed, answers };
});
vi.mock('../src/view/theatre.ts', () => ({ Theatre: function () { return heard.stand('', { place: 'world', 'company.walking': 0, ...heard.answers }); } }));
vi.mock('../src/audio/sound.ts', () => ({ sound: heard.stand('sound', {}) }));

/** What was told, without the grid and the sky, from `start` on. */
const told = (): string[] => heard.list.map(h => h.what).filter(w => /^(battle\.squad\.|sound\.step|follow)/.test(w) && w !== 'battle.squad.differs');
const calls = (what: string) => heard.list.filter(h => h.what === what);
const last = (what: string) => calls(what).at(-1)!.args;

/** A team of three, led into a battle with four wardens. */
function led(): { s: GameState; b: Battle } {
  forget();
  const s = begin('standard', true, 5); s.stats.trips = 3; s.res.supply = 60; const w = s.worlds[s.flags.first_world]; survey(s, w, 0, 3); w.planets[0].left = 2; ui.stage = 'game';
  expect(run(s, { do: 'launch', world: w.i, planet: 0, team: s.crew.slice(0, 3).map(c => c.id), approach: 'quiet', kits: [] })).toEqual({ ok: true });
  const f = s.field!; s.queue = []; f.step = 'clash'; f.clash = newClash(s, 'bailiffs', { danger: 1 });
  expect(act({ do: 'lead' }).ok).toBe(true); heard.list.length = 0;
  return { s, b: f.clash.battle! };
}
const ended = async (p: Promise<void>): Promise<void> => { await vi.advanceTimersByTimeAsync(20000); await p; };

beforeAll(async () => { vi.stubGlobal('window', globalThis); await openTheatre({} as HTMLCanvasElement, () => {}); await loadRest(() => {}); });
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => { vi.useFakeTimers(); heard.broken.clear(); heard.wrong.length = 0; heard.slow.by = 0; heard.aimed.over = 0; return async () => { for (const open of heard.doors.splice(0)) open(); await vi.advanceTimersByTimeAsync(0); vi.useRealTimers(); }; });

describe('a battle begins', () => {
  it('puts the field on the screen with everybody in place, and nothing moves', () => {
    forget(); heard.list.length = 0; const { s, b } = led(); heard.list.length = 0; setField(s);
    expect(inBattle(s)).toBe(true);
    expect(last('battle.squad.place')[0].map((p: any) => [p.id, p.hex])).toEqual(b.who.map(p => [p.id, p.at]));
    expect(told().filter(w => /walk|shoot|fall|run/.test(w))).toEqual([]);
  });
});

describe('whose somebody is', () => {
  it('goes into the picture: the side of each, and who leads theirs', () => {
    const { s, b } = led();
    forget(); setField(s);
    const placed = last('battle.squad.place')[0];
    expect(placed.map((p: any) => [p.id, p.side, !!p.head])).toEqual(b.who.map(p => [p.id, p.side, !!p.head]));
    expect(placed.filter((p: any) => p.head)).toHaveLength(1);
  });
});

describe('what happened', () => {
  it('is shown one after the other, each waiting for the last', async () => {
    const { s, b } = led(), [a] = b.who, foe = b.who.find(p => p.side === 'theirs')!;
    const list: BattleEvent[] = [
      { e: 'move', who: a.id, path: [a.at, a.at + 1, a.at + 2] }, { e: 'shot', who: a.id, at: foe.id, band: 'success', hurt: 1 }, { e: 'down', who: foe.id },
      { e: 'duck', who: a.id }, { e: 'watch', who: foe.id }, { e: 'resolve', left: 1, lost: 1 },
    ];
    const start = Date.now(), done = showEvents(s, list);
    expect(ui.busy).toBe(true);
    await ended(done);
    expect(ui.busy).toBe(false);
    const at = (what: string) => calls(what)[0].at - start;
    expect(told().slice(0, 10)).toEqual(['follow', 'sound.step', 'battle.squad.walk', 'follow', 'battle.squad.shoot', 'follow', 'battle.squad.fall', 'battle.squad.duck', 'battle.squad.watch', 'battle.squad.duck']);
    expect(last('battle.squad.walk')).toEqual([a.id, [a.at, a.at + 1, a.at + 2], 0.32]);
    expect(last('battle.squad.shoot')).toEqual([a.id, foe.id, true, expect.any(Function), false]);
    expect([at('battle.squad.walk'), at('battle.squad.shoot'), at('battle.squad.fall')]).toEqual([0, 320, 1020]);
    expect(at('battle.squad.duck')).toBe(1920);
    expect(calls('battle.squad.place')).toEqual([]);
  });

  it('lets heads come up when a side begins, and sends the others running when they give up', async () => {
    const { s, b } = led(), theirs = b.who.filter(p => p.side === 'theirs');
    for (const p of theirs) p.out = 'ran';
    await ended(showEvents(s, [{ e: 'turn', side: 'theirs', turn: 1 }, { e: 'over', how: 'won' }]));
    expect(calls('battle.squad.duck').map(h => h.args)).toEqual(expect.arrayContaining(theirs.map(p => [p.id, false])));
    expect(last('battle.squad.run')).toEqual([theirs.map(p => p.id)]);
  });

  it('gives a breath between two wardens, and ends the turn of four within 8 seconds', async () => {
    const { s, b } = led(), ours = b.who[0], theirs = b.who.filter(p => p.side === 'theirs'), path = [0, 1, 2, 3, 4];
    const turn = (down: boolean): BattleEvent[] => [{ e: 'turn', side: 'theirs', turn: 1 }, ...theirs.flatMap((p): BattleEvent[] => [{ e: 'move', who: p.id, path }, { e: 'shot', who: p.id, at: ours.id, band: 'success', hurt: 1 }, ...(down ? [{ e: 'down', who: ours.id } as const] : [])])];
    await ended(showEvents(s, turn(false).slice(0, 5)));
    expect(calls('battle.squad.walk')[1].at - calls('battle.squad.shoot')[0].at).toBe(950);
    const start = Date.now(); let over = 0;
    await ended(showEvents(s, turn(true)).then(() => { over = Date.now(); }));
    expect(over - start).toBeLessThanOrEqual(8000);
  });

  it('is shown after what is still being shown', async () => {
    const { s, b } = led(), [a, c] = b.who;
    const one = showEvents(s, [{ e: 'move', who: a.id, path: [a.at, a.at + 1] }]), two = showEvents(s, [{ e: 'move', who: c.id, path: [c.at, c.at + 1] }]);
    await vi.advanceTimersByTimeAsync(10);
    expect(calls('battle.squad.walk').length).toBe(1);
    await ended(Promise.all([one, two]).then(() => {}));
    expect(calls('battle.squad.walk').length).toBe(2);
    expect(ui.busy).toBe(false);
  });

  it('goes by at once after a click, and leaves nothing out', async () => {
    const { s, b } = led(), foe = b.who.find(p => p.side === 'theirs')!;
    foe.out = 'down'; b.who[1].ducked = true;
    const done = showEvents(s, [{ e: 'move', who: b.who[0].id, path: [b.who[0].at, b.who[0].at + 1] }, { e: 'down', who: foe.id }, { e: 'duck', who: b.who[1].id }]);
    await vi.advanceTimersByTimeAsync(10);
    expect(skip()).toBe(true);
    await vi.advanceTimersByTimeAsync(0); await done;
    expect(ui.busy).toBe(false);
    const placed = last('battle.squad.place')[0];
    expect(placed.map((p: any) => [p.id, p.hex])).toEqual(b.who.map(p => [p.id, p.at]));
    expect(placed.find((p: any) => p.id === foe.id).down).toBe(true);
    expect(placed.find((p: any) => p.id === b.who[1].id).ducked).toBe(true);
    expect(calls('battle.squad.fall')).toEqual([]);
  });

  it('comes all at once in calm mode, with a moment between two people', async () => {
    const { s, b } = led(), [a, c] = b.who;
    settings.calm = true;
    try {
      await ended(showEvents(s, [{ e: 'move', who: a.id, path: [a.at, a.at + 1] }, { e: 'shot', who: a.id, at: 'foe1', band: 'failure', hurt: 0 }, { e: 'duck', who: c.id }]));
    } finally { settings.calm = false; }
    const [walk] = calls('battle.squad.walk'), [shot] = calls('battle.squad.shoot'), duck = calls('battle.squad.duck')[0];
    expect([shot.at - walk.at, duck.at - shot.at]).toEqual([0, 200]);
  });

  it('does not show again what a click has already put in place', async () => {
    const { s, b } = led(), [a, c] = b.who;
    const one = showEvents(s, [{ e: 'move', who: a.id, path: [a.at, a.at + 1] }]), two = showEvents(s, [{ e: 'move', who: c.id, path: [c.at, c.at + 1] }]);
    await vi.advanceTimersByTimeAsync(10);
    expect(skip()).toBe(true);
    await ended(Promise.all([one, two]).then(() => {}));
    expect(calls('battle.squad.walk').length).toBe(1);
    expect(calls('battle.squad.place').length).toBe(1);
    expect(ui.busy).toBe(false);
    await ended(showEvents(s, [{ e: 'move', who: c.id, path: [c.at, c.at + 1] }]));
    expect(calls('battle.squad.walk').length).toBe(2);
  });

  it('leaves cover and watch to the last of what waits to be shown', async () => {
    const { s, b } = led(), [a, c] = b.who;
    c.ducked = true;
    const one = showEvents(s, [{ e: 'move', who: a.id, path: [a.at, a.at + 1] }]), two = showEvents(s, [{ e: 'duck', who: c.id }]);
    await ended(Promise.all([one, two]).then(() => {}));
    expect(calls('battle.grid.show').length).toBe(1);
  });

  it('takes calm mode as it is now, also when it was changed after the field was shown', async () => {
    const { s, b } = led(), [a] = b.who, step = (): BattleEvent[] => [{ e: 'move', who: a.id, path: [a.at, a.at + 1] }];
    expect(heard.given['battle.squad.calm']).toBe(false);
    settings.calm = true;
    try {
      await ended(showEvents(s, step()));
      expect(heard.given['battle.squad.calm']).toBe(true);
      expect(last('battle.squad.walk')[2]).toBe(0);
    } finally { settings.calm = false; }
    await ended(showEvents(s, step()));
    expect(heard.given['battle.squad.calm']).toBe(false);
    expect(last('battle.squad.walk')[2]).toBe(0.16);
  });

  it('rejects, and does not throw, when the field cannot be shown', async () => {
    const { s } = led();
    forget(); heard.broken.add('battle.squad.place');
    let done!: Promise<void>;
    expect(() => { done = showEvents(s, []); }).not.toThrow();
    await expect(done).rejects.toThrow('broken');
  });

  it('frees the screen again when something goes wrong', async () => {
    const { s, b } = led();
    heard.broken.add('battle.squad.walk');
    const done = expect(showEvents(s, [{ e: 'move', who: b.who[0].id, path: [b.who[0].at, b.who[0].at + 1] }])).rejects.toThrow('broken');
    await vi.advanceTimersByTimeAsync(1000); await done;
    expect(ui.busy).toBe(false);
  });

  it('follows the commands of the rules', async () => {
    const { b } = led(), who = b.who[0].id;
    expect(act({ do: 'battle', act: { a: 'duck', who } }).ok).toBe(true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(calls('battle.squad.duck')[0].args).toEqual([who, true]);
    expect(act({ do: 'battle', act: { a: 'end' } }).ok).toBe(true);
    expect(ui.busy).toBe(true);
    await vi.advanceTimersByTimeAsync(10000);
    expect(ui.busy).toBe(false);
    expect(told().some(w => /walk|shoot|watch/.test(w))).toBe(true);
  });
});

describe('the screen and the picture', () => {
  function hitTwice() {
    const { s, b } = led(), [a] = b.who, foe = b.who.find(p => p.side === 'theirs')!, c = s.crew.find(p => p.id === a.id)!;
    c.hp = 2; c.strain = 0; const resolve = b.resolve;
    const list: BattleEvent[] = [
      { e: 'turn', side: 'theirs', turn: 1 }, { e: 'shot', who: foe.id, at: a.id, band: 'success', hurt: 1 },
      { e: 'shot', who: foe.id, at: a.id, band: 'setback', hurt: 0, near: true }, { e: 'shot', who: foe.id, at: a.id, band: 'success', hurt: 1 },
      { e: 'down', who: a.id }, { e: 'turn', side: 'ours', turn: 2 },
    ];
    const apply = () => { c.hp = 0; c.strain = 1; a.out = 'down'; a.actions = 0; b.turn = 2; b.resolve = resolve; };
    return { s, b, a, c, list, apply };
  }
  const card = (s: GameState, id: string) => { const w = seen(s).who[id]; return [w.hp, w.strain, w.actions, w.out ?? '']; };

  it('has on the card what has been seen at that moment, and not what comes', async () => {
    const { s, a, list, apply } = hitTwice();
    const before = card(s, a.id);
    const done = showEvents(s, list); apply();
    const moments: unknown[] = [];
    for (let i = 0; i < 100; i++) {
      const now = JSON.stringify(card(s, a.id));
      if (moments.at(-1) !== now) moments.push(now);
      await vi.advanceTimersByTimeAsync(100);
    }
    await done;
    expect(moments.map(m => JSON.parse(m as string))).toEqual([before, [1, 0, 2, ''], [1, 1, 2, ''], [0, 1, 2, ''], [0, 1, 0, 'down']]);
    expect(seen(s).turn).toBe(2);
  });

  it('has a hit on the card as soon as the picture says it lands, and counts it once', async () => {
    const { s, a, list, apply } = hitTwice();
    heard.aimed.hits = 300; heard.aimed.over = 900;
    const before = card(s, a.id), start = Date.now(), done = showEvents(s, list); apply();
    await vi.advanceTimersByTimeAsync(299);
    expect(card(s, a.id)).toEqual(before);
    await vi.advanceTimersByTimeAsync(1);
    expect(card(s, a.id)).toEqual([1, 0, 2, '']);
    await vi.advanceTimersByTimeAsync(700);
    expect(calls('battle.squad.shoot')[1].at - start).toBe(900);
    expect(card(s, a.id)).toEqual([1, 0, 2, '']);
    await ended(done);
  });

  it('has what the rules have at once when somebody hurries in the middle', async () => {
    const { s, a, list, apply } = hitTwice();
    const done = showEvents(s, list); apply();
    await vi.advanceTimersByTimeAsync(800);
    expect(card(s, a.id)).toEqual([1, 0, 2, '']);
    skip(); await vi.advanceTimersByTimeAsync(0); await done;
    expect(card(s, a.id)).toEqual([0, 1, 0, 'down']);
  });

  it('does not count a shot that lands after somebody hurried and something new is being shown', async () => {
    const { s, a, list, apply } = hitTwice();
    const done = showEvents(s, list); apply();
    await vi.advanceTimersByTimeAsync(0);
    const late = last('battle.squad.shoot')[3];
    skip(); await vi.advanceTimersByTimeAsync(0); await done;
    const next = showEvents(s, [{ e: 'move', who: a.id, path: [a.at, a.at + 1, a.at + 2] }]);
    await vi.advanceTimersByTimeAsync(0);
    const then = card(s, a.id);
    late();
    expect(card(s, a.id)).toEqual(then);
    await ended(next);
  });

  it('has what the rules of another battle have, when the state is replaced while something is shown', async () => {
    const { s, a, list, apply } = hitTwice();
    const done = showEvents(s, list); apply();
    const other = structuredClone(s), who = other.field!.clash!.battle!.who;
    who.push({ ...who.find(p => p.side === 'theirs')!, id: 'newcomer' });
    expect(seen(other).who.newcomer).toBeDefined();
    expect(seen(other).who[a.id].out).toBe('down');
    await ended(done);
  });

  it('keeps what was there before a command until its picture has been seen', async () => {
    const { s, b } = led(), [a] = b.who;
    expect(act({ do: 'battle', act: { a: 'duck', who: a.id } }).ok).toBe(true);
    expect([a.actions, ui.busy, seen(s).who[a.id].actions]).toEqual([0, true, 2]);
    await vi.advanceTimersByTimeAsync(5000);
    expect([ui.busy, seen(s).who[a.id].actions]).toEqual([false, 0]);
  });

  it('tells the resolve and the blade when they are seen', async () => {
    const { s, b } = led(), [a] = b.who; b.blade = 2;
    expect(act({ do: 'battle', act: { a: 'duck', who: a.id } }).ok).toBe(true);
    await vi.advanceTimersByTimeAsync(5000);
    const resolve = b.resolve, done = showEvents(s, [{ e: 'talk', who: a.id, at: 'foe1', band: 'success' }, { e: 'resolve', left: resolve - 2, lost: 2 }, { e: 'blade', who: 'foe1', left: 1 }]);
    b.resolve -= 2; b.blade = 1;
    await vi.advanceTimersByTimeAsync(100);
    expect([seen(s).resolve, seen(s).blade]).toEqual([resolve, 2]);
    await ended(done);
    expect([seen(s).resolve, seen(s).blade]).toEqual([resolve - 2, 1]);
  });

  it('begins nothing before what came before has been seen, on a computer three times as slow', async () => {
    const { s, b } = led(), [a, c] = b.who; heard.slow.by = 3;
    const start = Date.now(), done = showEvents(s, [{ e: 'move', who: a.id, path: [a.at, a.at + 1, a.at + 2] }, { e: 'shot', who: a.id, at: 'foe1', band: 'failure', hurt: 0 }, { e: 'move', who: c.id, path: [c.at, c.at + 1] }]);
    let over = 0; void done.then(() => { over = Date.now() - start; });
    await ended(done);
    const at = (what: string, i = 0) => calls(what)[i].at - start;
    expect([at('battle.squad.shoot'), at('battle.squad.walk', 1), over]).toEqual([960, 3060, 3540]);
    expect(calls('battle.squad.place')).toEqual([]);
  });

  it('waits no more than 3 seconds for a picture that is stuck, and then puts everybody in place', async () => {
    const { s, b } = led(), [a] = b.who, start = Date.now(); heard.slow.by = 1000;
    await ended(showEvents(s, [{ e: 'move', who: a.id, path: [a.at, a.at + 1] }, { e: 'duck', who: a.id }]));
    expect(calls('battle.squad.duck')[0].at - start).toBe(3160);
    expect(last('battle.squad.place')[0].map((p: any) => [p.id, p.hex])).toEqual(b.who.map(p => [p.id, p.at]));
  });
});

describe('leaving, carrying, talking and the blade', () => {
  const ids = (b: Battle) => [b.who[0].id, b.who[1].id, b.who.find(p => p.side === 'theirs')!.id];
  /** Every kind of these events: the call it leads to, and how long the next one waits for it. */
  const TABLE: [name: string, event: (a: string, c: string, foe: string) => BattleEvent, what: string, args: (a: string, c: string, foe: string, b: Battle) => unknown[], ms: number][] = [
    ['leaving', a => ({ e: 'leave', who: a }), 'battle.squad.leave', a => [a], 1600],
    ['picking up', (a, c) => ({ e: 'lift', who: a, whom: c }), 'battle.squad.lift', (a, c) => [a, c], 900],
    ['putting down', (a, c) => ({ e: 'drop', who: a, whom: c }), 'battle.squad.drop', a => [a], 300],
    ['talking', (a, _, f) => ({ e: 'talk', who: a, at: f, band: 'success' }), 'battle.squad.talk', (a, _, f) => [a, f], 2200],
    ['surgery', (a, c) => ({ e: 'patch', who: a, whom: c, band: 'success' }), 'battle.squad.treat', (a, c) => [a, c], 2000],
    ['a blow at the blade', (_, __, f) => ({ e: 'blade', who: f, left: 1 }), 'battle.squad.hit', (_, __, f, b) => [f, b.field.blade], 700],
    ['the blow that breaks it', (_, __, f) => ({ e: 'blade', who: f, left: 0 }), 'battle.squad.hit', (_, __, f, b) => [f, b.field.blade], 1100],
    ['a charge', (a, _, f) => ({ e: 'charge', suits: [], who: a, to: hexAt(0, 0), gone: [], hurt: [f] }), 'battle.squad.throwAt', a => [a, hexAt(0, 0), expect.any(Function)], 1900],
    ['a pulse', (a, _, f) => ({ e: 'pulse', who: a, hit: [f] }), 'battle.squad.pulse', a => [a, expect.any(Function)], 1600],
  ];

  it.each(TABLE)('shows %s, and waits for it', async (_, event, what, args, ms) => {
    const { s, b } = led(), [a, c, foe] = ids(b), start = Date.now();
    setTimeout(() => { for (const open of heard.doors.splice(0)) open(); }, 100);
    await ended(showEvents(s, [event(a, c, foe), { e: 'duck', who: a }]));
    expect(last(what)).toEqual(args(a, c, foe, b));
    expect(calls(what)[0].at - start).toBe(0);
    expect(calls('battle.squad.duck')[0].at - start).toBe(ms);
  });

  it.each(TABLE)('puts everything where the rules have it when %s is cut short', async (_, event) => {
    const { s, b } = led(), [a, c, foe] = ids(b);
    const done = showEvents(s, [event(a, c, foe), { e: 'duck', who: a }]);
    await vi.advanceTimersByTimeAsync(100);
    expect(skip()).toBe(true);
    await vi.advanceTimersByTimeAsync(0); await done;
    expect(last('battle.squad.place')[0].map((p: any) => [p.id, p.hex])).toEqual(b.who.map(p => [p.id, p.at]));
    expect(calls('battle.squad.duck').filter(h => h.args[1])).toEqual([]);
  });

  it('lights the gate until the last of them is through', async () => {
    const { s, b } = led(), [a, c] = b.who;
    await ended(showEvents(s, [{ e: 'leave', who: a.id }, { e: 'leave', who: c.id }]));
    expect(calls('land.dial').map(h => h.args)).toEqual([[BLADES, true], [BLADES, true]]);
    heard.doors[0](); await vi.advanceTimersByTimeAsync(0);
    expect(calls('land.dial').length).toBe(2);
    heard.doors[1](); await vi.advanceTimersByTimeAsync(0);
    expect(last('land.dial')).toEqual([0, false]);
  });

  it('keeps somebody and the friend they took through out of the picture, also after opening the saved game', async () => {
    const { s, b } = led(), [a, c, d] = b.who;
    a.out = 'left'; c.out = 'left';
    await ended(showEvents(s, [{ e: 'leave', who: a.id, with: c.id }]));
    await ended(showEvents(s, [{ e: 'duck', who: d.id }]));
    const there = b.who.filter(p => p !== a && p !== c).map(p => p.id);
    expect(last('battle.squad.differs')[0].map((p: any) => p.id)).toEqual(there);
    const text = saveText(); forget(); heard.list.length = 0;
    expect(loadText(text)).toBe(''); sync();
    expect(last('battle.squad.place')[0].map((p: any) => p.id)).toEqual(there);
  });

  it('opens a saved game with the one who is carried over the shoulder', () => {
    const { b } = led(), [a, c] = b.who;
    a.carries = c.id; c.out = 'carried'; c.actions = 0; c.at = a.at;
    const text = saveText(); forget(); heard.list.length = 0;
    expect(loadText(text)).toBe(''); sync();
    const placed = last('battle.squad.place')[0];
    expect(placed.find((p: any) => p.id === a.id).carries).toBe(c.id);
    expect(placed.find((p: any) => p.id === c.id)).toMatchObject({ hex: a.at, down: true });
  });

  it('puts the broken blade there and leaves everybody where they are', async () => {
    const { s, b } = led(), foe = b.who.find(p => p.side === 'theirs')!;
    b.blade = 0;
    await ended(showEvents(s, [{ e: 'blade', who: foe.id, left: 0 }]));
    expect(calls('breakBlade').length).toBe(1);
    expect(calls('battle.squad.place')).toEqual([]);
    expect(calls('toBattle')).toEqual([]);
  });

  it('breaks the blade in the picture also when a click cuts the blow off before it is shown', async () => {
    const { s, b } = led(), [a, , foe] = ids(b);
    b.blade = 0;
    const done = showEvents(s, [{ e: 'duck', who: a }, { e: 'talk', who: a, at: foe, band: 'failure' }, { e: 'blade', who: foe, left: 0 }]);
    await vi.advanceTimersByTimeAsync(10);
    expect(skip()).toBe(true);
    await vi.advanceTimersByTimeAsync(0); await done;
    expect(calls('breakBlade').length).toBe(1);
  });

  it('leaves the picture alone when it is as the rules say, and otherwise puts it right and says so', async () => {
    const { s, b } = led(), [a] = b.who, said = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await ended(showEvents(s, [{ e: 'duck', who: a.id }]));
      expect(calls('battle.squad.place')).toEqual([]);
      expect(said).not.toHaveBeenCalled();
      heard.wrong.push(`${a.id} is missing`);
      await ended(showEvents(s, [{ e: 'duck', who: a.id }]));
      expect(calls('battle.squad.place').length).toBe(1);
      expect(said).toHaveBeenCalledWith(expect.stringContaining(`${a.id} is missing`));
    } finally { said.mockRestore(); }
  });
});

describe('a charge and a pulse', () => {
  /** Two hexagons with cover that the charge takes, and one elsewhere that stays. */
  function charged() {
    const { s, b } = led(), [a] = b.who, foe = b.who.find(p => p.side === 'theirs')!;
    const to = hexAt(0, -2), gone = [to, hexAt(1, -2)], stays = hexAt(-3, 0);
    b.field.kind = HEXES.map(() => 0); b.field.kind[stays] = 1;
    for (const i of gone) b.field.kind[i] = 1;
    setField(s); heard.list.length = 0;
    const blow = () => { for (const i of gone) b.field.kind[i] = 0; };
    return { s, b, a, foe, to, gone, stays, blow, event: { e: 'charge', suits: [], who: a.id, to, gone, hurt: [foe.id] } as BattleEvent };
  }
  const cleared = () => calls('clearCover').flatMap(h => h.args[0] as number[]);

  it('takes the cover away when the charge lands, with a flinch, and follows the place it is thrown at', async () => {
    const { s, a, to, gone, stays, foe, blow, event } = charged();
    blow();
    const done = showEvents(s, [event]);
    await vi.advanceTimersByTimeAsync(1100);
    expect(calls('follow').map(h => h.args)).toEqual([[to]]);
    expect(calls('battle.squad.throwAt')[0].args.slice(0, 2)).toEqual([a.id, to]);
    expect([cleared(), calls('battle.squad.flinch')]).toEqual([[], []]);
    await vi.advanceTimersByTimeAsync(100);
    expect(calls('clearCover').map(h => h.args)).toEqual([[gone]]);
    expect(last('battle.squad.flinch')).toEqual([[foe.id]]);
    await ended(done);
    expect(cleared()).not.toContain(stays);
    expect(calls('battle.squad.place')).toEqual([]);
    expect(calls('toBattle')).toEqual([]);
  });

  it('has the cover gone, and only that, when a click cuts it short', async () => {
    const { s, gone, stays, blow, event } = charged();
    blow();
    const done = showEvents(s, [event]);
    await vi.advanceTimersByTimeAsync(100);
    expect(skip()).toBe(true);
    await vi.advanceTimersByTimeAsync(0); await done;
    expect(cleared()).toEqual(expect.arrayContaining(gone));
    expect(cleared()).not.toContain(stays);
  });

  it('opens a saved game without the cover that is gone', () => {
    const { gone, stays, blow } = charged();
    blow();
    const text = saveText(); forget(); heard.list.length = 0;
    expect(loadText(text)).toBe(''); sync();
    const kind = last('toBattle')[0].field.kind;
    expect([...gone, stays].map(i => kind[i])).toEqual([0, 0, 1]);
    expect(cleared()).not.toContain(stays);
  });

  it('follows signals for a pulse, and whoever is hit flinches when the wave is out', async () => {
    const { s, a, foe } = charged();
    await ended(showEvents(s, [{ e: 'pulse', who: a.id, hit: [foe.id] }]));
    expect(calls('follow')[0].args).toEqual([a.at]);
    last('battle.squad.pulse')[1]();
    expect(last('battle.squad.flinch')).toEqual([[foe.id]]);
  });
});

describe('a saved battle', () => {
  it('opens as it was: everybody in place, the ones who are down lying, and nothing moves', () => {
    const { s, b } = led(); b.who[1].out = 'down'; b.who[1].actions = 0;
    const text = saveText(); forget(); heard.list.length = 0;
    expect(loadText(text)).toBe(''); sync();
    const again = game().field!.clash!.battle!, placed = last('battle.squad.place')[0];
    expect(calls('toBattle').length).toBe(1);
    expect(last('toBattle')[0].field).toEqual(s.field!.clash!.battle!.field);
    expect(placed.map((p: any) => [p.id, p.hex, p.down])).toEqual(again.who.map(p => [p.id, p.at, p.out === 'down']));
    expect(told().filter(w => /walk|shoot|fall|run/.test(w))).toEqual([]);
    sync(); expect(calls('toBattle').length).toBe(1);
  });
});

describe('the end of a battle', () => {
  it('stays on the field until the player goes on, and then is as after an ordinary fight', async () => {
    const { s, b } = led(), foe = b.who.find(p => p.side === 'theirs')!;
    b.field.kind = HEXES.map(() => 0); b.resolve = 1; foe.hp = 1;
    b.who[0].at = hexAt(0, 3); foe.at = hexAt(0, 4);
    for (let i = 0; i < 40 && !s.field!.clash!.over; i++) { b.who[0].actions = 2; expect(act({ do: 'battle', act: { a: 'shoot', who: b.who[0].id, at: foe.id } }).ok).toBe(true); }
    await vi.advanceTimersByTimeAsync(20000);
    expect(s.field!.clash!.over).toBe('won');
    expect(s.field!.clash!.last).not.toBeNull();
    heard.list.length = 0; sync();
    expect(calls('land.show')).toEqual([]);
    expect(calls('endBattle')).toEqual([]);
    expect(act({ do: 'field_next' }).ok).toBe(true); sync();
    expect(inBattle(s)).toBe(false);
    expect(calls('endBattle').length).toBe(1);
    expect(last('land.show')[0].field).toBeUndefined();
    expect(last('company.enter')[0].map((c: any) => c.id)).toEqual(s.field!.team);
  });
});

describe('the grid', () => {
  it('shows the reach, who can be shot at, the way and the shields, with little red', () => {
    const { s, b } = led(), [a] = b.who, foe = b.who.find(p => p.side === 'theirs')!;
    b.field.kind = HEXES.map(() => 0); a.at = hexAt(0, 3); foe.at = hexAt(0, -3); b.field.kind[hexAt(1, 2)] = 1;
    const hover = hexAt(0, 2);
    mark(s, a.id, hover, foe.id);
    const [marks, here, chosen] = last('battle.grid.show');
    expect([here, chosen]).toEqual([hover, a.at]);
    expect(marks[hover]).toBe('danger');
    expect(marks.filter((m: string) => m === 'danger').length).toBe(1);
    expect(marks[foe.at]).toBe('aim');
    expect(marks).toContain('near');
    expect(marks).toContain('far');
    expect(last('battle.grid.way')[0]).toEqual([a.at, hover]);
    expect(last('battle.grid.shields')[0]).toBe(hover);
    expect(last('battle.grid.shields')[1]).toContain(1);
    expect(last('battle.grid.line')).toEqual([a.at, foe.at, true]);
    mark(s, '', -1, null);
    expect(last('battle.grid.show')[0].every((m: string) => m === 'none')).toBe(true);
  });
  it('paints in red what a charge will hit, also at the edge of the field', () => {
    const { s, b } = led(), [a] = b.who;
    for (const to of [hexAt(0, 0), HEXES.findIndex((_, i) => next(i).includes(-1))]) {
      mark(s, a.id, -1, null, to);
      const marks = last('battle.grid.show')[0] as string[], red = marks.flatMap((m, i) => (m === 'danger' ? [i] : []));
      expect(red).toEqual([to, ...next(to).filter(i => i >= 0)].sort((x, y) => x - y));
      expect(marks.length).toBe(HEXES.length);
    }
  });
});

describe('a hit on the suit', () => {
  it('is on the card only when it has been seen, with no health lost, and the picture is told', async () => {
    const { s, b } = led(), [a] = b.who, foe = b.who.find(p => p.side === 'theirs')!;
    const done = showEvents(s, [{ e: 'shot', who: foe.id, at: a.id, band: 'success', hurt: 0, suit: true }]);
    const hp = seen(s).who[a.id].hp;
    expect(seen(s).who[a.id].suit).toBe(1);
    await ended(done);
    expect(last('battle.squad.shoot')).toEqual([foe.id, a.id, true, expect.any(Function), true]);
    expect(hp).toBe(s.crew.find(c => c.id === a.id)!.hp);
  });
});

describe('a move that is taken back', () => {
  it('is taken back in the picture and in what the screen reads, too', () => {
    const { s, b } = led(); setField(s);
    const p = b.who[0], was = p.at, to = next(was).find(i => i >= 0 && !b.field.kind[i] && !b.who.some(q => q.at === i))!;
    expect(act({ do: 'battle', act: { a: 'move', who: p.id, to } }).ok).toBe(true); heard.list.length = 0;
    expect(takeBack()).toBe(true);
    expect(last('battle.squad.place')[0].find((q: any) => q.id === p.id).hex).toBe(was);
    expect(seen(game()).who[p.id].actions).toBe(2); expect(inBattle(game())).toBe(true);
  });
});
