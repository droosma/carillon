// The first hit in a battle is taken by the suit. docs/BATTLES.md, "The suit".
import { describe, expect, it } from 'vitest';
import { BAL } from '../src/content/balance.ts';
import type { BattleAct, BattleEvent } from '../src/core/battle/battle.ts';
import { HEXES, hexAt } from '../src/core/battle/field.ts';
import { theirTurn } from '../src/core/battle/foes.ts';
import { keepWatch } from '../src/core/battle/ready.ts';
import { theirChance } from '../src/core/battle/shots.ts';
import { newClash } from '../src/core/clash.ts';
import { newGame, run } from '../src/core/game.ts';
import { survey } from '../src/core/map.ts';
import type { Battle, Fighter, GameState } from '../src/core/types.ts';

function led(): GameState {
  const s = newGame(5, 'standard', true); s.stats.trips = 3; s.res.supply = 60; const w = s.worlds[s.flags.first_world]; survey(s, w, 0, 3); w.planets[0].left = 2;
  expect(run(s, { do: 'launch', world: w.i, planet: 0, team: s.crew.slice(0, 3).map(c => c.id), approach: 'quiet', kits: [] })).toEqual({ ok: true });
  const f = s.field!; s.queue = []; f.step = 'clash'; f.clash = newClash(s, 'bailiffs', { danger: 1 }); f.team.forEach(id => Object.assign(crew(s, id), { role: 'wright', hp: 3, maxHp: 3 }));
  expect(run(s, { do: 'lead' })).toEqual({ ok: true });
  return s;
}
const crew = (s: GameState, id: string) => s.crew.find(c => c.id === id)!;
const battle = (s: GameState): Battle => s.field!.clash!.battle!;
const fighter = (s: GameState, id: string): Fighter => battle(s).who.find(p => p.id === id)!;
const me = (s: GameState): string => s.field!.team[0];
const act = (s: GameState, a: BattleAct): BattleEvent[] => { const r = run(s, { do: 'battle', act: a }); expect(r).toMatchObject({ ok: true }); return r.events!; };

/** Open ground: one of ours and these wardens. Everybody else has run. */
function duel(wardens = 1, us = hexAt(0, 2)): GameState {
  const s = led(), b = battle(s); b.field.kind = HEXES.map(() => 0); b.blade = null;
  const theirs = b.who.filter(p => p.side === 'theirs'), stay = [me(s), ...theirs.slice(0, wardens).map(p => p.id)];
  for (const p of b.who) if (!stay.includes(p.id)) { p.out = 'ran'; p.actions = 0; }
  fighter(s, me(s)).at = us; theirs.slice(0, wardens).forEach((p, i) => { p.at = hexAt(i, 0); p.actions = 1; });
  return s;
}
/** The same battle with a die with which every shot of theirs hits. */
function hitting(from: GameState, shots: number): { s: GameState; events: BattleEvent[] } {
  for (let seed = 1; seed < 5000; seed++) {
    const s = structuredClone(from); s.rng = seed; const events = theirTurn(s);
    if (events.filter(e => e.e === 'shot' && e.band === 'success').length === shots) return { s: Object.assign(structuredClone(from), { rng: seed }), events };
  }
  throw new Error('no such die');
}
const shots = (events: BattleEvent[]) => events.filter(e => e.e === 'shot');

describe('the suit', () => {
  it('is whole for everybody who begins on their feet, and nobody of theirs has one', () => {
    const s = led();
    for (const p of battle(s).who) expect(p.suit, p.id).toBe(p.side === 'ours' ? BAL.battle.suit : undefined);
  });

  it('takes the first hit: the same health, one action less in the next turn, and the event says so. The second is a wound', () => {
    const from = hitting(duel(), 1).s, events = act(from, { a: 'end' });
    expect(shots(events)).toEqual([{ e: 'shot', who: 'foe1', at: me(from), band: 'success', hurt: 0, suit: true }]);
    expect(crew(from, me(from)).hp).toBe(3);
    expect(fighter(from, me(from))).toMatchObject({ suit: 0, actions: 1 });
    Object.assign(fighter(from, 'foe1'), { at: hexAt(0, 0), actions: 1 });
    const again = hitting(from, 1).s;
    theirTurn(again);
    expect(crew(again, me(again)).hp).toBe(2);
  });

  it('takes one hit of two in one turn', () => {
    const { s } = hitting(duel(2), 2), events = act(s, { a: 'end' });
    expect(shots(events).map(e => e.e === 'shot' && [e.hurt, e.suit ?? false])).toEqual([[0, true], [1, false]]);
    expect(crew(s, me(s)).hp).toBe(2);
    expect(fighter(s, me(s)).actions).toBe(1);
  });

  it('takes a hit from a watch, during our own turn, and the turn after it has one action less', () => {
    const from = duel(); keepWatch(from, fighter(from, 'foe1'));
    for (let seed = 1; ; seed++) {
      expect(seed).toBeLessThan(500);
      const s = structuredClone(from); s.rng = seed;
      const events = act(s, { a: 'move', who: me(s), to: hexAt(1, 2) });
      if (!events.some(e => e.e === 'shot' && e.suit)) continue;
      expect(crew(s, me(s)).hp).toBe(3);
      expect(fighter(s, me(s))).toMatchObject({ suit: 0, pinned: true, actions: 1 });
      fighter(s, 'foe1').out = 'ran';
      act(s, { a: 'end' });
      expect(fighter(s, me(s)).actions).toBe(1);
      return;
    }
  });

  it('takes our own charge', () => {
    const s = duel(), b = battle(s), at = fighter(s, me(s)).at;
    const events = act(s, { a: 'charge', who: me(s), to: at });
    expect(events[0]).toMatchObject({ e: 'charge', hurt: [], suits: [me(s)] });
    expect(crew(s, me(s)).hp).toBe(3);
    expect(b.who.find(p => p.id === me(s))).toMatchObject({ suit: 0, pinned: true });
  });

  it('is used up in a saved battle that does not have it', () => {
    const from = duel(); delete fighter(from, me(from)).suit;
    const { s } = hitting(JSON.parse(JSON.stringify(from)) as GameState, 1);
    theirTurn(s);
    expect(crew(s, me(s)).hp).toBe(2);
  });

  it('does not come back with surgery', () => {
    const s = duel(), p = fighter(s, me(s)), friend = battle(s).who.filter(q => q.side === 'ours')[1];
    delete friend.out; Object.assign(friend, { actions: 2, at: hexAt(1, 2) });
    crew(s, friend.id).role = 'medic'; crew(s, me(s)).hp = 1; p.suit = 0;
    act(s, { a: 'patch', who: friend.id, whom: me(s) });
    expect(p.suit).toBe(0);
  });

  it('is not known to Auto resolve halfway, which wounds as before', () => {
    const from = duel();
    let same = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const whole = structuredClone(from), spent = structuredClone(from); whole.rng = spent.rng = seed; delete fighter(spent, me(spent)).suit;
      for (const s of [whole, spent]) expect(run(s, { do: 'auto' }).ok).toBe(true);
      expect(crew(whole, me(whole))).toEqual(crew(spent, me(spent)));
      if (crew(whole, me(whole)).hp < 3) same++;
    }
    expect(same).toBeGreaterThan(0);
  });
});

describe('their chance at danger 1 to 4', () => {
  const chance = (tier: number, how: 'open' | 'half' | 'ducked'): number => {
    const s = duel(1, hexAt(0, 3)); s.worlds[s.field!.world].tier = tier as 1;
    if (how === 'half') battle(s).field.kind[hexAt(0, 2)] = 1;
    if (how === 'ducked') fighter(s, me(s)).ducked = true;
    return theirChance(s, hexAt(0, 0), me(s)).chance;
  };

  it.each([1, 2, 3, 4])('is at least twice as high in the open as behind half cover, and as with the head down, at danger %i', tier => {
    expect(chance(tier, 'open')).toBeGreaterThanOrEqual(2 * chance(tier, 'half'));
    expect(chance(tier, 'open')).toBeGreaterThanOrEqual(2 * chance(tier, 'ducked'));
  });
});
