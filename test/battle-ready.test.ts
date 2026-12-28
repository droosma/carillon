// Taking cover and keeping watch, and what the vanguard and recon add.
import { describe, expect, it } from 'vitest';
import { BAL } from '../src/content/balance.ts';
import { moves, type BattleAct, type BattleEvent } from '../src/core/battle/battle.ts';
import { HEXES, hexAt, steps } from '../src/core/battle/field.ts';
import { theirTurn } from '../src/core/battle/foes.ts';
import { aim, targets, theirChance } from '../src/core/battle/shots.ts';
import { sees } from '../src/core/battle/sight.ts';
import { newClash } from '../src/core/clash.ts';
import { newGame, run } from '../src/core/game.ts';
import { survey } from '../src/core/map.ts';
import type { Battle, Fighter, GameState, RoleId } from '../src/core/types.ts';

function led(seed = 5): GameState {
  const s = newGame(seed, 'standard', true); s.stats.trips = 3; s.res.supply = 60; const w = s.worlds[s.flags.first_world]; survey(s, w, 0, 3); w.planets[0].left = 2;
  expect(run(s, { do: 'launch', world: w.i, planet: 0, team: s.crew.slice(0, 3).map(c => c.id), approach: 'quiet', kits: [] })).toEqual({ ok: true });
  const f = s.field!; s.queue = []; f.step = 'clash'; f.clash = newClash(s, 'bailiffs', { danger: 1, blade: 2 }); expect(run(s, { do: 'lead' })).toEqual({ ok: true });
  return s;
}
const battle = (s: GameState): Battle => s.field!.clash!.battle!;
const fighter = (s: GameState, id: string): Fighter => battle(s).who.find(p => p.id === id)!;
const me = (s: GameState): string => s.field!.team[0];
const crew = (s: GameState, id: string) => s.crew.find(c => c.id === id)!;
const act = (s: GameState, a: BattleAct): BattleEvent[] => { const r = run(s, { do: 'battle', act: a }); expect(r).toMatchObject({ ok: true }); return r.events!; };
const shots = (events: BattleEvent[]) => events.filter(e => e.e === 'shot');

/** Open ground with a wall from the gate row. Only those who are placed take part; one of ours is `me`. */
function field(places: Record<string, [number, number]>, role: RoleId = 'medic'): GameState {
  const s = led(); battle(s).field.kind = HEXES.map(() => 0);
  for (const c of s.crew) { c.role = 'medic'; c.hp = c.maxHp = 9; }
  crew(s, me(s)).role = role;
  for (const p of battle(s).who) {
    const to = places[p.id === me(s) ? 'me' : p.id];
    if (to) p.at = hexAt(...to); else { p.out = 'ran'; p.actions = 0; }
  }
  return s;
}
/** A warden behind a wall who has to walk out of it to see anybody. The wall hides the start from `me`. */
function ambush(role: RoleId = 'medic', others: Record<string, [number, number]> = {}): GameState {
  const s = field({ me: [-2, 5], foe1: [3, -5], ...others }, role);
  for (let q = -1; q <= 5; q++) if (hexAt(q, -1) >= 0) battle(s).field.kind[hexAt(q, -1)] = 2;
  return s;
}
/** The events of one whole turn of the wardens, after `me` keeps watch. */
function walkPast(s: GameState): BattleEvent[] { act(s, { a: 'watch', who: me(s) }); return theirTurn(s); }

describe('taking cover', () => {
  it('ends the turn of this person and counts in the odds of the other side until their next turn', () => {
    const s = field({ me: [0, 3], foe1: [0, -1] });
    expect(act(s, { a: 'duck', who: me(s) })).toEqual([{ e: 'duck', who: me(s) }]);
    expect(fighter(s, me(s))).toMatchObject({ actions: 0, ducked: true });
    expect(theirChance(s, hexAt(0, -1), me(s)).parts).toContainEqual({ label: 'Head down', v: -BAL.battle.duck });
    expect(run(s, { do: 'battle', act: { a: 'duck', who: me(s) } }).ok).toBe(false);
    expect(run(s, { do: 'battle', act: { a: 'watch', who: me(s) } }).ok).toBe(false);
    act(s, { a: 'end' });
    expect(fighter(s, me(s))).not.toHaveProperty('ducked');
  });

  it('of a warden is a line in our odds, gone when their next turn begins', () => {
    const s = field({ me: [0, 5], foe1: [0, -5] });
    for (let q = -5; q <= 5; q++) if (hexAt(q, 0) >= 0) battle(s).field.kind[hexAt(q, 0)] = 2;
    act(s, { a: 'end' });
    expect(fighter(s, 'foe1').ducked).toBe(true);
    battle(s).field.kind = HEXES.map(() => 0);
    const a = aim(s, me(s), 'foe1');
    expect('odds' in a && a.odds.parts).toContainEqual(expect.objectContaining({ label: 'They keep their heads down', v: -BAL.battle.duck }));
  });
});

describe('keeping watch', () => {
  it('ends the turn of this person and is over at their next turn', () => {
    const s = field({ me: [0, 5], foe1: [0, -5] });
    expect(act(s, { a: 'watch', who: me(s) })).toEqual([{ e: 'watch', who: me(s) }]);
    expect(fighter(s, me(s))).toMatchObject({ actions: 0, watch: 1 });
    act(s, { a: 'end' });
    expect(fighter(s, me(s))).not.toHaveProperty('watch');
  });

  it('shoots once, at the first hexagon that is seen, and the walk goes on', () => {
    const s = ambush(), from = fighter(s, 'foe1').at; fighter(s, me(s)).at = hexAt(-4, 2);
    const events = walkPast(s);
    const n = events.findIndex(e => e.e === 'shot' && e.who === me(s)), at = fighter(s, me(s)).at;
    expect(events[n]).toMatchObject({ e: 'shot', who: me(s), at: 'foe1', watch: true });
    expect(shots(events).filter(e => e.who === me(s))).toHaveLength(1);
    const walked = events.slice(0, n).flatMap(e => e.e === 'move' ? e.path.slice(1) : []);
    expect(events[0]).toMatchObject({ e: 'move', who: 'foe1', path: expect.arrayContaining([from]) });
    expect(sees(battle(s).field, at, walked.at(-1)!)).toBe(true);
    for (const h of walked.slice(0, -1)) expect(sees(battle(s).field, at, h)).toBe(false);
    if (fighter(s, 'foe1').out) return;
    expect(events[n + 1]).toMatchObject({ e: 'move', who: 'foe1' });
    expect((events[n + 1] as Extract<BattleEvent, { e: 'move' }>).path[0]).toBe(walked.at(-1));
  });

  it('has no more shots for a second warden, and a vanguard has two', () => {
    for (const [role, n] of [['medic', 1], ['vanguard', 2]] as const) {
      const s = ambush(role, { foe2: [4, -5] });
      expect(shots(walkPast(s)).filter(e => e.who === me(s)), role).toHaveLength(n);
      expect(fighter(s, me(s)).watch).toBe(0);
    }
  });

  it('leaves a walker who is down on the way where they were hit', () => {
    let downed = 0;
    for (let seed = 1; seed < 300 && !downed; seed++) {
      const s = ambush(); s.rng = seed; fighter(s, 'foe1').hp = 1;
      const events = walkPast(s); if (!events.some(e => e.e === 'down')) continue;
      downed++;
      const hit = events.findIndex(e => e.e === 'down'), walks = events.filter(e => e.e === 'move');
      expect(events.slice(hit).filter(e => e.e === 'move')).toEqual([]);
      expect(fighter(s, 'foe1')).toMatchObject({ out: 'down', at: walks.at(-1)!.path.at(-1) });
    }
    expect(downed).toBe(1);
  });

  it('of a warden shoots at one of ours who walks past, but not at recon', () => {
    for (const [role, n] of [['medic', 1], ['pathfinder', 0]] as const) {
      const s = field({ me: [-2, 3], foe1: [0, -3] }, role); Object.assign(fighter(s, 'foe1'), { watch: 1 });
      const events = act(s, { a: 'move', who: me(s), to: hexAt(1, 2) });
      expect(shots(events), role).toHaveLength(n);
      expect(events.filter(e => e.e === 'move'), role).toHaveLength(n + 1);
      expect(fighter(s, 'foe1').watch).toBe(1 - n);
      expect(fighter(s, me(s)).at).toBe(hexAt(1, 2));
    }
  });

  it('that goes close by is no strain for a vanguard', () => {
    const strained = (role: RoleId) => {
      let n = 0;
      for (let seed = 1; seed < 200; seed++) {
        const s = field({ me: [-2, 3], foe1: [0, -3] }, role); s.rng = seed; fighter(s, 'foe1').watch = 1; const before = crew(s, me(s)).strain;
        act(s, { a: 'move', who: me(s), to: hexAt(1, 2) }); n += crew(s, me(s)).strain - before;
      }
      return n;
    };
    expect(strained('medic')).toBeGreaterThan(0);
    expect(strained('vanguard')).toBe(0);
  });
});

describe('the wardens', () => {
  it('keep watch when they have no shot worth it and one of ours could come into sight in one move', () => {
    const s = field({ me: [0, 5], foe1: [0, -5] }); fighter(s, 'foe1').actions = 1;
    for (const at of [[1, -5], [-1, -4], [0, -4]]) battle(s).field.kind[hexAt(at[0], at[1])] = 1;
    const shoot = BAL.battle.think.shoot;
    try {
      BAL.battle.think.shoot = BAL.battle.least + 1;
      expect(theirChance(s, hexAt(0, -5), me(s)).chance).toBeLessThan(BAL.battle.think.shoot);
      expect(theirTurn(s)).toEqual([{ e: 'watch', who: 'foe1' }]);
      expect(fighter(s, 'foe1').watch).toBe(1);
    } finally { BAL.battle.think.shoot = shoot; }
  });

  it('take cover when nobody can', () => {
    const s = field({ me: [0, 5], foe1: [0, -5] }); fighter(s, 'foe1').actions = 1;
    for (let q = -5; q <= 5; q++) if (hexAt(q, 0) >= 0) battle(s).field.kind[hexAt(q, 0)] = 2;
    expect(theirTurn(s)).toEqual([{ e: 'duck', who: 'foe1' }]);
  });
});

describe('how far one action goes', () => {
  it('is 6 hexagons for recon and 4 for the others', () => {
    for (const [role, far] of [['pathfinder', BAL.battle.slip], ['medic', BAL.battle.move]] as const) {
      const s = field({ me: [-2, 5] }, role), one = [...moves(s, me(s))].filter(([, cost]) => cost === 1);
      expect(Math.max(...one.map(([h]) => steps(hexAt(-2, 5), h))), role).toBe(far);
      act(s, { a: 'move', who: me(s), to: one.find(([h]) => steps(hexAt(-2, 5), h) === far)![0] });
      expect(fighter(s, me(s)).actions, role).toBe(1);
    }
  });
});

describe('whole battles', () => {
  /** Ours shoot when they can, else walk nearer and then keep watch or take cover, by turns. */
  function play(seed: number) {
    const s = led(seed), c = s.field!.clash!, seen = new Set<string>();
    while (!c.over) {
      expect(battle(s).turn, `seed ${seed}`).toBeLessThanOrEqual(BAL.battle.turns);
      for (const p of battle(s).who.filter(q => q.side === 'ours')) {
        const note = (a: BattleAct) => { for (const e of act(s, a)) seen.add(e.e === 'shot' && e.watch ? 'watch shot' : e.e); };
        if (c.over || p.out) continue;
        let [mark] = targets(s, p.id);
        if (!mark) {
          const to = [...moves(s, p.id)].filter(([, cost]) => cost === 1).map(([h]) => h).sort((a, b) => HEXES[a][1] - HEXES[b][1])[0];
          if (to !== undefined) note({ a: 'move', who: p.id, to });
          [mark] = targets(s, p.id);
        }
        if (c.over || p.out || p.actions < 1) continue;
        note(mark ? { a: 'shoot', who: p.id, at: mark.at } : { a: (battle(s).turn % 2 ? 'watch' : 'duck'), who: p.id });
      }
      if (!c.over) for (const e of act(s, { a: 'end' })) seen.add(e.e === 'shot' && e.watch ? 'watch shot' : e.e);
    }
    return seen;
  }

  it('still end within 12 turns, for 100 seeds', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 100; seed++) for (const e of play(seed)) seen.add(e);
    expect([...seen]).toEqual(expect.arrayContaining(['watch', 'duck', 'watch shot', 'over']));
  });
});
