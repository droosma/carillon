// A battle on the field, played with commands.
import { describe, expect, it } from 'vitest';
import { BAL } from '../src/content/balance.ts';
import { moves, type BattleAct } from '../src/core/battle/battle.ts';
import { HEXES, makeField, next, OUR_START, reach, theirStart } from '../src/core/battle/field.ts';
import { newClash } from '../src/core/clash.ts';
import { survey } from '../src/core/map.ts';
import { newGame, run, upgrade, VERSION } from '../src/core/game.ts';
import type { Battle, Fighter, FoeId, GameState } from '../src/core/types.ts';

/** A team of three with a fight on a planet in front of them. */
function facing(foe: FoeId = 'bailiffs', raid = false): GameState {
  const s = newGame(5, 'standard', true); s.stats.trips = 3; s.res.supply = 60; const w = s.worlds[s.flags.first_world]; survey(s, w, 0, 3); w.planets[0].left = 2;
  expect(run(s, { do: 'launch', world: w.i, planet: 0, team: s.crew.slice(0, 3).map(c => c.id), approach: 'quiet', kits: [] })).toEqual({ ok: true });
  const f = s.field!; s.queue = []; f.step = 'clash'; f.clash = newClash(s, foe, { danger: 1, raid }); return s;
}
function led(): GameState { const s = facing(); expect(run(s, { do: 'lead' })).toEqual({ ok: true }); return s; }
const battle = (s: GameState): Battle => s.field!.clash!.battle!;
const ours = (s: GameState): Fighter[] => battle(s).who.filter(p => p.side === 'ours');
const theirs = (s: GameState): Fighter[] => battle(s).who.filter(p => p.side === 'theirs');
const act = (s: GameState, a: BattleAct) => run(s, { do: 'battle', act: a });
const go = (s: GameState, who: string, to: number) => act(s, { a: 'move', who, to });
/** The first hexagon that is so many steps from the first of ours, over open ground and round the wardens, with nobody on it. */
function away(s: GameState, dist: number): number {
  const b = battle(s), p = ours(s)[0], shut = new Set(theirs(s).map(q => q.at)), taken = new Set(b.who.map(q => q.at));
  const found = [...reach(b.field, p.at, HEXES.length, i => !shut.has(i))].find(([i, n]) => n === dist && !taken.has(i));
  expect(found, `a hexagon ${dist} away`).toBeDefined(); return found![0];
}
/** Open ground with nothing on it, to set a case up by hand. */
function bare(s: GameState): Battle { const b = battle(s); b.field.kind = HEXES.map(() => 0); return b; }

describe('beginning a battle', () => {
  it('puts everybody on a hexagon of their own, ours where they begin', () => {
    const s = led(), b = battle(s), look = s.worlds[s.field!.world].planets[0].look;
    expect(b.field).toEqual(makeField(look));
    expect(new Set(b.who.map(p => p.at)).size).toBe(b.who.length);
    expect(ours(s).map(p => p.id)).toEqual(s.field!.team);
    expect(ours(s).map(p => p.at)).toEqual(OUR_START.slice(0, 3));
    expect(theirs(s).map(p => p.id)).toEqual(['foe1', 'foe2', 'foe3', 'foe4']);
    expect(theirs(s).map(p => p.at)).toEqual(theirStart(b.field, look, 4));
    expect(theirs(s).filter(p => p.head).length).toBe(1);
    for (const p of theirs(s)) expect(p.hp).toBe(BAL.battle.health);
    for (const p of b.who) { expect(p.actions).toBe(2); expect(p.out).toBeUndefined(); expect(b.field.kind[p.at]).toBe(0); }
    expect(b.turn).toBe(1);
    expect(b.resolve).toBe(s.field!.clash!.full + BAL.battle.perFoe * 4);
    expect(b.full).toBe(b.resolve);
  });

  it('has one warden more than there are people who can stand, and leaves the others lying', () => {
    const s = facing(), hurt = s.crew.find(c => c.id === s.field!.team[1])!; hurt.hp = 0;
    expect(run(s, { do: 'lead' })).toEqual({ ok: true });
    expect(theirs(s).length).toBe(3);
    expect(ours(s)[1]).toMatchObject({ id: hurt.id, out: 'down', actions: 0 });
    act(s, { a: 'end' });
    expect(ours(s).map(p => p.actions)).toEqual([2, 0, 2]);
  });

  it('is refused for another enemy, a raid, a fight that has begun, and twice', () => {
    const other = facing('salvors'); expect(run(other, { do: 'lead' })).toEqual({ ok: false, why: 'Only a fight with wardens on a planet can be led.' });
    const raid = facing('bailiffs', true); expect(run(raid, { do: 'lead' })).toEqual({ ok: false, why: 'Only a fight with wardens on a planet can be led.' });
    const begun = facing(); expect(run(begun, { do: 'field_fight', tactic: 'hold' })).toEqual({ ok: true }); expect(run(begun, { do: 'lead' }).ok).toBe(false);
    const twice = led(), before = structuredClone(twice); expect(run(twice, { do: 'lead' }).ok).toBe(false); expect(twice).toEqual(before);
    for (const s of [other, raid]) expect(s.field!.clash!.battle).toBeUndefined();
    const none = newGame(1); expect(run(none, { do: 'lead' }).ok).toBe(false); expect(act(none, { a: 'end' }).ok).toBe(false);
  });

  it('closes the quick fight', () => {
    expect(run(led(), { do: 'field_fight', tactic: 'hold' })).toEqual({ ok: false, why: 'This one is led on the ground.' });
  });
});

describe('moving', () => {
  it('costs one action up to 4 hexagons, two up to 8, and no further', () => {
    for (const [dist, cost] of [[4, 1], [5, 2], [8, 2], [9, 0]]) {
      const s = led(); bare(s); const p = ours(s)[0], to = away(s, dist), from = p.at;
      expect(moves(s, p.id).get(to), `${dist}`).toBe(cost || undefined);
      expect(go(s, p.id, to).ok, `${dist}`).toBe(cost > 0);
      expect(p.at).toBe(cost ? to : from); expect(p.actions).toBe(2 - cost);
    }
  });

  it('is refused onto somebody, onto a low and onto a tall hexagon', () => {
    const s = led(), b = bare(s), [p, friend] = ours(s), free = next(p.at).filter(i => i >= 0 && !b.who.some(q => q.at === i));
    b.field.kind[free[0]] = 1; b.field.kind[free[1]] = 2; theirs(s)[0].at = free[2];
    for (const to of [friend.at, free[0], free[1], free[2], p.at, -1]) { expect(moves(s, p.id).has(to), `${to}`).toBe(false); expect(go(s, p.id, to).ok, `${to}`).toBe(false); }
    expect(p.actions).toBe(2);
  });

  it('goes through a friend and not through a warden', () => {
    for (const side of ['ours', 'theirs'] as const) {
      const s = led(), b = bare(s), p = ours(s)[0], [first, ...others] = next(p.at).filter(i => i >= 0), inTheWay = side === 'ours' ? ours(s)[1] : theirs(s)[0];
      for (const i of others) b.field.kind[i] = 2;
      inTheWay.at = first; ours(s)[2].at = HEXES.length - 1;
      const beyond = next(first).find(i => i >= 0 && i !== p.at && !others.includes(i) && !b.who.some(q => q.at === i))!;
      expect(go(s, p.id, beyond).ok, side).toBe(side === 'ours');
    }
  });

  it('is refused with no actions left, and for a warden', () => {
    const s = led(); bare(s); const p = ours(s)[0];
    expect(go(s, p.id, away(s, 5)).ok).toBe(true);
    expect(moves(s, p.id).size).toBe(0);
    expect(go(s, p.id, away(s, 1))).toEqual({ ok: false, why: 'They have no actions left.' });
    expect(go(s, 'foe1', away(s, 1)).ok).toBe(false);
  });

  it('tells the whole way', () => {
    const s = led(); bare(s); const p = ours(s)[0], from = p.at, to = away(s, 6), r = go(s, p.id, to);
    expect(r.events).toEqual([{ e: 'move', who: p.id, path: expect.any(Array) }]);
    const way = (r.events![0] as { path: number[] }).path;
    expect(way.length).toBe(7); expect(way[0]).toBe(from); expect(way.at(-1)).toBe(to);
    way.slice(1).forEach((i, k) => expect(next(way[k])).toContain(i));
  });
});

describe('ending the turn', () => {
  it('counts one on and gives everybody two actions again', () => {
    const s = led(); bare(s); const p = ours(s)[0]; go(s, p.id, away(s, 5));
    const events = act(s, { a: 'end' }).events!;
    expect(events[0]).toEqual({ e: 'turn', side: 'theirs', turn: 1 }); expect(events.at(-1)).toEqual({ e: 'turn', side: 'ours', turn: 2 });
    for (const e of events.slice(1, -1)) if ('who' in e) expect(theirs(s).map(q => q.id)).toContain(e.who);
    expect(battle(s).turn).toBe(2);
    for (const q of ours(s)) expect(q.actions).toBe(2);
    for (const q of theirs(s)) expect(q.actions).toBe(0);
  });
});

describe('a saved battle', () => {
  it('goes on where it was, with the same result', () => {
    const s = led(); go(s, ours(s)[0].id, [...moves(s, ours(s)[0].id).keys()][0]);
    const back = JSON.parse(JSON.stringify(s)) as GameState;
    expect(back).toEqual(s);
    const to = [...moves(s, ours(s)[1].id).keys()].at(-1)!;
    for (const g of [s, back]) { expect(go(g, ours(g)[1].id, to).ok).toBe(true); act(g, { a: 'end' }); }
    expect(back).toEqual(s);
  });

  it('loads when it was saved by the version before, also in the middle of a fight', () => {
    const calm = newGame(5); calm.version = VERSION - 1; expect(upgrade(calm)).toBe(true); expect(calm.version).toBe(VERSION);
    const s = facing(); run(s, { do: 'field_fight', tactic: 'hold' }); const old = JSON.parse(JSON.stringify(s)) as GameState, fight = structuredClone(old.field!.clash);
    old.version = VERSION - 1; expect(upgrade(old)).toBe(true); expect(old.version).toBe(VERSION); expect(old.field!.clash).toEqual(fight);
  });
});
