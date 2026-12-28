// The call blade and the gate: they come for the blade, we carry our friends and leave.
import { describe, expect, it } from 'vitest';
import { BAL } from '../src/content/balance.ts';
import { EPISODES } from '../src/content/index.ts';
import { moves, type BattleAct, type BattleEvent } from '../src/core/battle/battle.ts';
import { HEXES, hexAt, steps, WAY_OUT } from '../src/core/battle/field.ts';
import { theirTurn } from '../src/core/battle/foes.ts';
import { BLADE_BROKEN, strike } from '../src/core/battle/gate.ts';
import { aim, targets } from '../src/core/battle/shots.ts';
import { bladeOut } from '../src/core/blade.ts';
import { newClash } from '../src/core/clash.ts';
import { newGame, run } from '../src/core/game.ts';
import { survey } from '../src/core/map.ts';
import type { Battle, Fighter, GameState } from '../src/core/types.ts';

function led(seed = 5, blade = 2): GameState {
  const s = newGame(seed, 'standard', true); s.stats.trips = 3; s.res.supply = 60; const w = s.worlds[s.flags.first_world]; survey(s, w, 0, 3); w.planets[0].left = 2;
  expect(run(s, { do: 'launch', world: w.i, planet: 0, team: s.crew.slice(0, 3).map(c => c.id), approach: 'quiet', kits: [] })).toEqual({ ok: true });
  const f = s.field!; s.queue = []; f.step = 'clash'; f.clash = newClash(s, 'bailiffs', { danger: 1, blade }); f.haul = { res: { supply: 20 }, relics: [], kits: [], study: 12, chords: 0 };
  for (const c of s.crew) { c.role = 'medic'; c.hp = c.maxHp = 9; }
  expect(run(s, { do: 'lead' })).toEqual({ ok: true });
  return s;
}
const battle = (s: GameState): Battle => s.field!.clash!.battle!;
const fighter = (s: GameState, id: string): Fighter => battle(s).who.find(p => p.id === id)!;
const who = (s: GameState, i: number): string => s.field!.team[i];
const crew = (s: GameState, id: string) => s.crew.find(c => c.id === id)!;
const broken = (s: GameState): boolean => bladeOut(s, s.worlds[s.field!.world], s.field!.planet);
const tryAct = (s: GameState, a: BattleAct) => run(s, { do: 'battle', act: a });
const act = (s: GameState, a: BattleAct): BattleEvent[] => { const r = tryAct(s, a); expect(r).toMatchObject({ ok: true }); return r.events!; };
const BLADE = () => hexAt(1, 1);

/** Open ground with the blade at (1,1). `a`, `b`, `c` are ours; only those who are placed take part. */
function field(places: Record<string, [number, number]>, blade = 2): GameState {
  const s = led(5, blade), b = battle(s); b.field.kind = HEXES.map(() => 0); b.field.blade = BLADE(); b.field.kind[BLADE()] = 1; b.blade = blade || null;
  const names: Record<string, string> = { [who(s, 0)]: 'a', [who(s, 1)]: 'b', [who(s, 2)]: 'c' };
  b.who = b.who.filter(p => p.side === 'theirs' || places[names[p.id]]);
  for (const p of b.who) {
    const to = places[names[p.id] ?? p.id];
    if (to) p.at = hexAt(...to); else { p.out = 'ran'; p.actions = 0; }
    delete p.suit;
  }
  return s;
}
function down(s: GameState, i: number): void { const p = fighter(s, who(s, i)); p.out = 'down'; p.actions = 0; crew(s, p.id).hp = 0; }
/** A die with which a warden's shot lands. */
function hitting(s: GameState): GameState {
  for (let seed = 1; seed < 500; seed++) {
    const t = structuredClone(s); t.rng = seed; if (theirTurn(t).some(e => e.e === 'down')) { s.rng = seed; return s; }
  }
  throw new Error('nobody falls');
}

describe('their way to the blade', () => {
  it('a warden reaches it, takes it in two actions, and then nobody leaves', () => {
    const s = field({ a: [-1, 1], foe1: [3, -2] }), events: BattleEvent[] = [];
    fighter(s, who(s, 0)).at = hexAt(-5, 5); for (let q = -5; q <= 0; q++) battle(s).field.kind[hexAt(q, 3)] = 2;
    for (let turn = 0; turn < 3 && battle(s).blade; turn++) events.push(...act(s, { a: 'end' }));
    expect(events.filter(e => e.e === 'blade')).toEqual([{ e: 'blade', who: 'foe1', left: 1 }, { e: 'blade', who: 'foe1', left: 0 }]);
    expect(s.field!.clash!.blade).toBe(0);
    expect(broken(s)).toBe(true);
    fighter(s, who(s, 0)).at = WAY_OUT[0];
    expect(tryAct(s, { a: 'leave', who: who(s, 0) })).toMatchObject({ ok: false, why: `${BLADE_BROKEN}.` });
  });

  it('counts in a battle on its own scale, and leaves the quick fight its share', () => {
    const s = led(5, BAL.blade.hits), b = battle(s), c = s.field!.clash!, p = fighter(s, 'foe1');
    expect(b.blade).toBe(BAL.battle.blade);
    expect(c.blade).toBe(BAL.blade.hits);
    const left = Array.from({ length: BAL.battle.blade }, () => { strike(s, p); return c.blade; });
    expect(left).toEqual([2, 2, 1, 1, 1, 0]);
  });

  it('is the one who has the shortest walk to it, and the next one when that one is out', () => {
    const s = field({ a: [1, -5], foe1: [5, -5], foe2: [3, -2] }), far = () => steps(fighter(s, 'foe1').at, BLADE());
    const start = fighter(s, 'foe1').at, before = far(), events: BattleEvent[] = [];
    for (let turn = 0; turn < 3 && battle(s).blade === 2; turn++) events.push(...act(s, { a: 'end' }));
    expect(events.filter(e => e.e === 'blade').map(e => e.who)).toContain('foe2');
    expect(events.filter(e => e.e === 'blade' && e.who !== 'foe2')).toEqual([]);
    expect(far()).toBeGreaterThanOrEqual(before);

    const t = field({ a: [1, -5], foe1: [5, -5], foe2: [3, -2] });
    expect(fighter(t, 'foe1').at).toBe(start);
    fighter(t, 'foe2').out = 'down';
    act(t, { a: 'end' });
    expect(steps(fighter(t, 'foe1').at, BLADE())).toBeLessThan(before);
  });

  it('says in the report that the blade is broken', () => {
    const s = field({ a: [-5, 5], foe1: [2, 0] }, 1);
    for (let q = -5; q <= 0; q++) battle(s).field.kind[hexAt(q, 3)] = 2;
    battle(s).turn = BAL.battle.turns; act(s, { a: 'end' });
    expect(s.field!.clash!.over).toBe('driven');
    expect(s.field!.clash!.last!.changes.filter(k => k.kind === 'blade')).toEqual([{ text: BLADE_BROKEN, tone: 'bad', kind: 'blade' }]);
  });

  it('comes even with one of ours beside the blade, and can be shot', () => {
    const s = field({ a: [0, 1], foe1: [3, -3] }), before = steps(fighter(s, 'foe1').at, BLADE());
    act(s, { a: 'end' });
    expect(steps(fighter(s, 'foe1').at, BLADE())).toBeLessThan(before);
    expect(targets(s, who(s, 0)).map(t => t.at)).toContain('foe1');
  });

  it('is nobody when no blade is at stake, and leaving works', () => {
    const s = field({ a: [0, 1], b: [0, 5], foe1: [3, -2] }, 0);
    expect(battle(s).blade).toBeNull();
    expect(act(s, { a: 'end' }).filter(e => e.e === 'blade')).toEqual([]);
    fighter(s, who(s, 0)).at = WAY_OUT[0]; fighter(s, who(s, 0)).out = undefined;
    expect(act(s, { a: 'leave', who: who(s, 0) })).toEqual([{ e: 'leave', who: who(s, 0) }]);
  });
});

describe('leaving', () => {
  it('costs nothing, and with everybody through it is fled, with three quarters of the haul and nobody lost', () => {
    const s = field({ a: [0, 1], b: [-1, 1], foe1: [3, -5] });
    fighter(s, who(s, 0)).actions = 0;
    expect(act(s, { a: 'leave', who: who(s, 0) })).toEqual([{ e: 'leave', who: who(s, 0) }]);
    expect(fighter(s, who(s, 0)).out).toBe('left');
    const events = act(s, { a: 'leave', who: who(s, 1) });
    expect(events).toEqual([{ e: 'leave', who: who(s, 1) }, { e: 'over', how: 'fled' }]);
    expect(s.field!.haul.res.supply).toBe(Math.floor(20 * BAL.clash.keepFled));
    expect(broken(s)).toBe(false);
    for (const id of s.field!.team.slice(0, 2)) expect(crew(s, id)).toMatchObject({ state: 'away', hp: 9 });
  });

  it('is only from the way out, and only for somebody on their feet', () => {
    const s = field({ a: [0, 2], b: [0, 1], foe1: [3, -5] });
    expect(tryAct(s, { a: 'leave', who: who(s, 0) }).ok).toBe(false);
    down(s, 1);
    expect(tryAct(s, { a: 'leave', who: who(s, 1) }).ok).toBe(false);
  });

  it('is refused to the last one who can stand while somebody is down', () => {
    const s = field({ a: [0, 1], b: [0, 3], foe1: [3, -5] }); down(s, 1);
    expect(tryAct(s, { a: 'leave', who: who(s, 0) })).toMatchObject({ ok: false, why: `Nobody leaves ${crew(s, who(s, 1)).short} here.` });
  });
});

describe('carrying', () => {
  const rescue = () => { const s = field({ a: [0, 3], b: [0, 4], foe1: [3, -5] }); down(s, 1); return s; };

  it('lifts a neighbour for one action, walks 2 for an action, and leaves with them: fled', () => {
    const s = rescue(), a = who(s, 0), b = who(s, 1), events = act(s, { a: 'lift', who: a, whom: b });
    expect(events).toEqual([{ e: 'lift', who: a, whom: b }]);
    expect(fighter(s, a)).toMatchObject({ actions: 1, carries: b });
    expect(fighter(s, b)).toMatchObject({ out: 'carried', at: fighter(s, a).at });
    for (const h of moves(s, a).keys()) expect(steps(fighter(s, a).at, h)).toBeLessThanOrEqual(BAL.battle.carry);
    events.push(...act(s, { a: 'move', who: a, to: WAY_OUT[0] }));
    expect(fighter(s, b).at).toBe(WAY_OUT[0]);
    events.push(...act(s, { a: 'leave', who: a }));
    expect(events.slice(-2)).toEqual([{ e: 'leave', who: a, with: b }, { e: 'over', how: 'fled' }]);
    expect(s.field!.down).toHaveProperty([b]);
    s.done.push(...EPISODES.map(e => e.id));
    expect(run(s, { do: 'field_next' })).toEqual({ ok: true });
    expect(s.field!.step).toBe('over');
    expect(['hurt', 'dead']).toContain(crew(s, b).state);
  });

  it('leaves no hand free to shoot or to keep watch', () => {
    const s = rescue(), a = who(s, 0); act(s, { a: 'lift', who: a, whom: who(s, 1) });
    expect(aim(s, a, 'foe1')).toEqual({ why: 'Their hands are full.' });
    expect(tryAct(s, { a: 'watch', who: a }).ok).toBe(false);
    expect(targets(s, a)).toEqual([]);
  });

  it('takes a neighbour who is down, with an action and empty hands', () => {
    const s = field({ a: [0, 3], b: [0, 5], c: [1, 3], foe1: [3, -5] }), a = who(s, 0), b = who(s, 1), c = who(s, 2);
    expect(tryAct(s, { a: 'lift', who: a, whom: c }).ok).toBe(false);
    down(s, 1); down(s, 2);
    expect(tryAct(s, { a: 'lift', who: a, whom: b }).ok).toBe(false);
    act(s, { a: 'lift', who: a, whom: c });
    fighter(s, b).at = hexAt(0, 4);
    expect(tryAct(s, { a: 'lift', who: a, whom: b }).ok).toBe(false);
    act(s, { a: 'drop', who: a });
    fighter(s, a).actions = 0;
    expect(tryAct(s, { a: 'lift', who: a, whom: b }).ok).toBe(false);
  });

  it('can be put down for nothing, and then picked up again', () => {
    const s = rescue(), a = who(s, 0), b = who(s, 1); act(s, { a: 'lift', who: a, whom: b }); fighter(s, a).actions = 0;
    expect(act(s, { a: 'drop', who: a })).toEqual([{ e: 'drop', who: a, whom: b }]);
    expect(fighter(s, a)).not.toHaveProperty('carries');
    expect(fighter(s, b)).toMatchObject({ out: 'down', at: fighter(s, a).at });
    expect(tryAct(s, { a: 'drop', who: a }).ok).toBe(false);
    act(s, { a: 'end' }); act(s, { a: 'lift', who: a, whom: b });
  });

  it('ends with both on the ground when the one who carries goes down, and both can be lifted', () => {
    const s = field({ a: [0, 3], b: [0, 4], c: [-5, 5], foe1: [0, 0] }, 0), a = who(s, 0), b = who(s, 1), c = who(s, 2); down(s, 1);
    for (let q = -5; q <= -3; q++) battle(s).field.kind[hexAt(q, 4)] = 2;
    act(s, { a: 'lift', who: a, whom: b });
    crew(s, a).hp = 1;
    const events = act(hitting(s), { a: 'end' });
    expect(events).toContainEqual({ e: 'down', who: a });
    expect(events).toContainEqual({ e: 'drop', who: a, whom: b });
    expect(fighter(s, a)).toMatchObject({ out: 'down' });
    expect(fighter(s, a)).not.toHaveProperty('carries');
    expect(fighter(s, b).out).toBe('down');
    expect(steps(fighter(s, a).at, fighter(s, b).at)).toBeLessThanOrEqual(1);
    for (const whom of [a, b]) {
      const t = structuredClone(s); fighter(t, c).at = hexAt(0, 4);
      if (steps(hexAt(0, 4), fighter(t, whom).at) > 1) fighter(t, c).at = fighter(t, whom).at;
      expect(act(t, { a: 'lift', who: c, whom })).toEqual([{ e: 'lift', who: c, whom }]);
    }
  });
});

describe('a battle in which ours only run for the gate', () => {
  it('always lets somebody do something until it is over', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const s = led(seed), c = s.field!.clash!;
      for (const id of s.field!.team) crew(s, id).hp = 2;
      const somebodyCanAct = () => { if (!c.over) expect(s.field!.team.some(id => !fighter(s, id).out), `seed ${seed}`).toBe(true); };
      for (let turn = 0; turn < BAL.battle.turns && !c.over; turn++) {
        for (const id of s.field!.team) {
          const p = fighter(s, id);
          for (const q of s.field!.team) if (!c.over && !p.out) { tryAct(s, { a: 'lift', who: id, whom: q }); somebodyCanAct(); }
          if (!c.over && !p.out && !WAY_OUT.includes(p.at)) {
            const to = [...moves(s, id).keys()].sort((x, y) => steps(x, WAY_OUT[0]) - steps(y, WAY_OUT[0]))[0];
            if (to !== undefined) { act(s, { a: 'move', who: id, to }); somebodyCanAct(); }
          }
          if (!c.over && !p.out) { tryAct(s, { a: 'leave', who: id }); somebodyCanAct(); }
        }
        if (!c.over) { act(s, { a: 'end' }); somebodyCanAct(); }
      }
      expect(c.over, `seed ${seed}`).not.toBe('');
      if (c.over === 'fled') expect(battle(s).who.filter(p => p.side === 'ours').map(p => p.out)).toEqual(['left', 'left', 'left']);
    }
  });
});
