// Our shots in a battle on the field, and what they do to the resolve of the wardens.
import { describe, expect, it } from 'vitest';
import { BAL } from '../src/content/balance.ts';
import type { BattleAct, BattleEvent } from '../src/core/battle/battle.ts';
import { HEXES, hexAt } from '../src/core/battle/field.ts';
import { aim, targets, type Aim } from '../src/core/battle/shots.ts';
import { rollBand } from '../src/core/checks.ts';
import { newClash } from '../src/core/clash.ts';
import { newGame, run } from '../src/core/game.ts';
import { survey } from '../src/core/map.ts';
import type { Band, Battle, Clash, Fighter, GameState } from '../src/core/types.ts';

const ME = () => hexAt(0, 3), FOE = () => hexAt(0, -1);

/** Open ground: one of ours at (0,3), one warden four hexagons away, the others out of the way. */
function set(): GameState {
  const s = newGame(5, 'standard', true); s.stats.trips = 3; s.res.supply = 60; const w = s.worlds[s.flags.first_world]; survey(s, w, 0, 3); w.planets[0].left = 2;
  expect(run(s, { do: 'launch', world: w.i, planet: 0, team: s.crew.slice(0, 3).map(c => c.id), approach: 'quiet', kits: [] })).toEqual({ ok: true });
  const f = s.field!; s.queue = []; f.step = 'clash'; f.clash = newClash(s, 'bailiffs', { danger: 1 }); expect(run(s, { do: 'lead' })).toEqual({ ok: true });
  battle(s).field.kind = HEXES.map(() => 0);
  const places = [ME(), hexAt(-2, 5), hexAt(-3, 5), FOE(), hexAt(5, -5), hexAt(4, -5), hexAt(3, -5)];
  battle(s).who.forEach((p, i) => { p.at = places[i]; });
  return s;
}
const clash = (s: GameState): Clash => s.field!.clash!;
const battle = (s: GameState): Battle => clash(s).battle!;
const fighter = (s: GameState, id: string): Fighter => battle(s).who.find(p => p.id === id)!;
const me = (s: GameState): string => s.field!.team[0];
const crew = (s: GameState, id: string) => s.crew.find(c => c.id === id)!;
const act = (s: GameState, a: BattleAct) => run(s, { do: 'battle', act: a });
const put = (s: GameState, q: number, r: number, kind: 0 | 1 | 2): void => { battle(s).field.kind[hexAt(q, r)] = kind; };
function shot(s: GameState, at = 'foe1', from?: number): Aim { const a = aim(s, me(s), at, from); if ('why' in a) throw new Error(a.why); return a; }
const lines = (a: Aim): Record<string, number> => Object.fromEntries(a.odds.parts.map(p => [p.label, p.v]));
/** A shot that ends the way we ask. */
function fire(from: GameState, band: Band, at = 'foe1'): { s: GameState; events: BattleEvent[] } {
  const o = shot(from, at).odds;
  for (let seed = 1; seed < 1000; seed++) {
    const probe = structuredClone(from); probe.rng = seed; if (rollBand(probe, o).band !== band) continue;
    const s = structuredClone(from); s.rng = seed; const r = act(s, { a: 'shoot', who: me(s), at }); expect(r.ok).toBe(true); return { s, events: r.events! };
  }
  throw new Error(`no roll for ${band}`);
}

describe('the odds of a shot', () => {
  it('lists the open ground, somebody in the open and the distance, and no more', () => {
    const s = set(), a = shot(s), l = lines(a);
    expect(a).toMatchObject({ cover: 0, far: 4, damage: [1, 2] });
    expect(l['A shot across open ground']).toBe(BAL.battle.shot);
    expect(l['They stand in the open']).toBe(BAL.battle.bare);
    expect(l['4 hexagons away']).toBe(-BAL.battle.far);
    for (const label of ['They have half cover', 'They have full cover', 'They keep their heads down']) expect(l).not.toHaveProperty([label]);
  });
  it('takes half and full cover into account', () => {
    for (const [kind, cover, label, v] of [[1, 1, 'They have half cover', -BAL.battle.half], [2, 2, 'They have full cover', -BAL.battle.full]] as const) {
      const s = set(); put(s, 0, 0, kind); if (kind === 2) battle(s).who[0].at = hexAt(2, 1);
      const a = shot(s), l = lines(a);
      expect(a.cover, label).toBe(cover); expect(l[label]).toBe(v); expect(l).not.toHaveProperty(['They stand in the open']);
    }
  });
  it('costs for every hexagon beyond three, and nothing near by', () => {
    const near = set(); battle(near).who[0].at = hexAt(0, 2);
    expect(shot(near).far).toBe(3); expect(Object.keys(lines(shot(near))).filter(k => k.endsWith('hexagons away'))).toEqual([]);
    const far = set(); battle(far).who[0].at = hexAt(0, 5);
    expect(lines(shot(far))['6 hexagons away']).toBe(-3 * BAL.battle.far);
  });
  it('is harder at somebody who keeps their head down', () => {
    const s = set(), open = shot(s).odds.chance; fighter(s, 'foe1').ducked = true;
    expect(lines(shot(s))['They keep their heads down']).toBe(-BAL.battle.duck);
    expect(shot(s).odds.chance).toBeLessThan(open);
  });
  it('keeps full cover, distance and heads down apart, past the cap on help and hindrance', () => {
    const at = (kind: 1 | 2, ducked = false, far = false): number => {
      const s = set(); put(s, 0, 0, kind); battle(s).who[0].at = far ? hexAt(2, 2) : hexAt(2, 1); crew(s, me(s)).skill.force = 6;
      if (ducked) fighter(s, 'foe1').ducked = true;
      return shot(s).odds.chance;
    };
    expect(at(1) - at(2)).toBe(BAL.battle.full - BAL.battle.half);
    expect(at(1) - at(1, true)).toBe(BAL.battle.duck);
    expect(at(1) - at(1, false, true)).toBe(BAL.battle.far);
  });
  it('adds up to the chance that is rolled', () => {
    const s = set(); crew(s, me(s)).skill.force = 6; const o = shot(s).odds;
    expect(o.chance).toBe(o.parts.reduce((n, p) => n + p.v, 0));
    expect(o.chance).toBeGreaterThan(BAL.floor); expect(o.chance).toBeLessThan(BAL.ceiling);
    for (let seed = 1; seed <= 200; seed++) {
      const g = structuredClone(s); g.rng = seed; const probe = structuredClone(g), { roll } = rollBand(probe, o), r = act(g, { a: 'shoot', who: me(g), at: 'foe1' });
      const hurt = (r.events![0] as { hurt: number }).hurt;
      expect(hurt > 0, `roll ${roll} against ${o.chance}`).toBe(roll <= o.chance);
      expect(g.rng).toBe(probe.rng);
    }
  });
  it('is refused without sight, with a reason', () => {
    const s = set(); put(s, 0, 1, 2);
    expect(aim(s, me(s), 'foe1')).toEqual({ why: 'Something tall is in the way.' });
    const before = structuredClone(s); expect(act(s, { a: 'shoot', who: me(s), at: 'foe1' })).toEqual({ ok: false, why: 'Something tall is in the way.' }); expect(s).toEqual(before);
    expect(targets(s, me(s)).map(t => t.at)).not.toContain('foe1');
  });
  it('gives the odds from another hexagon without going there', () => {
    const s = set(); put(s, 0, 1, 2); const before = structuredClone(s), there = hexAt(2, 1), a = shot(s, 'foe1', there);
    expect(s).toEqual(before);
    const moved = structuredClone(s); battle(moved).who[0].at = there;
    expect(a).toEqual(shot(moved));
    expect(aim(s, me(s), 'foe1', hexAt(0, 1))).toEqual({ why: 'Nobody can stand there.' });
    expect(aim(s, me(s), 'foe1', -1)).toEqual({ why: 'Nobody can stand there.' });
  });
  it('is only for somebody of ours who stands, at a warden who stands', () => {
    const s = set();
    for (const [who, at] of [['foe1', me(s)], ['nobody', 'foe1'], [me(s), s.field!.team[1]], [me(s), 'nobody']]) expect(aim(s, who, at), `${who} ${at}`).toHaveProperty('why');
    fighter(s, 'foe1').out = 'down'; expect(aim(s, me(s), 'foe1')).toHaveProperty('why');
    fighter(s, me(s)).out = 'down'; expect(aim(s, me(s), 'foe2')).toEqual({ why: 'They are not on their feet.' });
  });
  it('lists everybody that can be shot at, best first', () => {
    const s = set(); put(s, 0, 0, 1); fighter(s, 'foe2').at = hexAt(2, -1);
    const list = targets(s, me(s));
    expect(list.map(t => t.at).sort()).toEqual(['foe1', 'foe2', 'foe3', 'foe4']);
    expect(list[0].at).toBe('foe2');
    expect(list.map(t => t.aim.odds.chance)).toEqual(list.map(t => t.aim.odds.chance).sort((a, b) => b - a));
  });
});

describe('a shot', () => {
  it('does 2 damage when better than hoped, 1 when it works', () => {
    for (const [band, hurt] of [['triumph', 2], ['success', 1]] as const) {
      const { s, events } = fire(set(), band);
      expect(events[0], band).toEqual({ e: 'shot', who: me(s), at: 'foe1', band, hurt });
      expect(fighter(s, 'foe1').hp).toBe(BAL.battle.health - hurt);
    }
  });
  it('at a price does no damage, and takes one action of their next turn', () => {
    const { s, events } = fire(set(), 'setback');
    expect(events).toEqual([{ e: 'shot', who: me(s), at: 'foe1', band: 'setback', hurt: 0 }]);
    expect(fighter(s, 'foe1')).toMatchObject({ hp: BAL.battle.health, pinned: true });
    fighter(s, 'foe1').at = hexAt(0, -5); for (let q = -5; q <= 2; q++) put(s, q, 1, 2);
    const free = structuredClone(s); delete fighter(free, 'foe1').pinned;
    const done = (g: GameState): number => act(g, { a: 'end' }).events!.filter(e => 'who' in e && e.who === 'foe1').length;
    expect(done(s)).toBe(1); expect(done(free)).toBe(2); expect(fighter(s, 'foe1').pinned).toBeUndefined();
  });
  it('does nothing when it goes wrong', () => {
    const from = set(), { s, events } = fire(from, 'failure');
    expect(events).toEqual([{ e: 'shot', who: me(s), at: 'foe1', band: 'failure', hurt: 0 }]);
    expect(fighter(s, 'foe1')).toEqual(fighter(from, 'foe1')); expect(battle(s).resolve).toBe(battle(from).resolve);
  });
  it('ends the turn of the shooter and of nobody else', () => {
    const { s } = fire(set(), 'failure');
    expect(battle(s).who.filter(p => p.side === 'ours').map(p => p.actions)).toEqual([0, 2, 2]);
    expect(targets(s, me(s))).toEqual([]);
    expect(act(s, { a: 'shoot', who: me(s), at: 'foe1' })).toEqual({ ok: false, why: 'They have no actions left.' });
  });
  it('teaches the shooter once a battle', () => {
    const from = set(), { s } = fire(from, 'failure'), xp = crew(s, me(s)).xp;
    expect(xp).toBeGreaterThan(crew(from, me(from)).xp);
    act(s, { a: 'end' }); expect(act(s, { a: 'shoot', who: me(s), at: 'foe1' }).ok).toBe(true);
    expect(crew(s, me(s)).xp).toBe(xp);
  });
});

describe('the turn of a side', () => {
  it('brings every head up again, on both sides', () => {
    const s = set(); Object.assign(fighter(s, 'foe1'), { ducked: true, pinned: true }); fighter(s, me(s)).ducked = true;
    expect(act(s, { a: 'end' }).ok).toBe(true);
    expect(fighter(s, 'foe1').ducked).toBeUndefined(); expect(fighter(s, me(s)).ducked).toBeUndefined();
  });
});

describe('resolve', () => {
  const lost = (from: GameState, band: Band): number => battle(from).resolve - battle(fire(from, band).s).resolve;
  const covered = (): GameState => { const s = set(); put(s, 0, 0, 1); return s; };

  it('falls by the damage, and by one more in the open', () => {
    expect(lost(covered(), 'success')).toBe(1);
    expect(lost(covered(), 'triumph')).toBe(2);
    expect(lost(set(), 'success')).toBe(2);
    expect(lost(set(), 'triumph')).toBe(3);
  });
  it('falls by one more for somebody who goes down, and by two for their leader', () => {
    for (const [at, more] of [['foe2', 1], ['foe1', 2]] as const) {
      const from = covered(); fighter(from, 'foe2').at = FOE(); fighter(from, 'foe1').at = at === 'foe1' ? FOE() : hexAt(5, -5);
      if (at === 'foe1') fighter(from, 'foe2').at = hexAt(5, -5);
      fighter(from, at).hp = 1;
      const { s, events } = fire(from, 'triumph', at);
      expect(events.map(e => e.e), at).toEqual(['shot', 'down', 'resolve']);
      expect(events[2]).toEqual({ e: 'resolve', left: battle(s).resolve, lost: 1 + more });
      expect(fighter(s, at)).toMatchObject({ hp: 0, out: 'down', actions: 0 });
      act(s, { a: 'end' }); expect(fighter(s, at).actions).toBe(0);
    }
  });
  it('is followed by the resolve of the fight, in proportion', () => {
    const { s } = fire(set(), 'triumph'), b = battle(s), c = clash(s);
    expect(c.resolve).toBe(Math.ceil(c.full * b.resolve / b.full));
    const last = set(); battle(last).resolve = 4; const after = fire(last, 'success').s;
    expect(battle(after).resolve).toBe(2); expect(clash(after).resolve).toBe(1); expect(clash(after).over).toBe('');
  });
  it('at nothing sends all of them running, and the battle is won', () => {
    const from = set(); battle(from).resolve = 2; fighter(from, 'foe2').hp = 0; fighter(from, 'foe2').out = 'down';
    const { s, events } = fire(from, 'triumph');
    expect(events.slice(1)).toEqual([{ e: 'resolve', left: 0, lost: 2 }, { e: 'over', how: 'won' }]);
    expect(clash(s).over).toBe('won'); expect(clash(s).resolve).toBe(0);
    expect(battle(s).who.filter(p => p.side === 'theirs').map(p => p.out)).toEqual(['ran', 'down', 'ran', 'ran']);
    const before = structuredClone(s), other = s.field!.team[1];
    for (const a of [{ a: 'shoot', who: other, at: 'foe1' }, { a: 'move', who: other, to: hexAt(-1, 4) }, { a: 'end' }] as BattleAct[]) expect(act(s, a).ok, a.a).toBe(false);
    expect(s).toEqual(before);
  });
});
