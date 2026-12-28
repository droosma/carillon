// The turn of the wardens: where they go, whom they shoot at, and how a battle ends when they have their way.
import { describe, expect, it } from 'vitest';
import { BAL } from '../src/content/balance.ts';
import type { BattleEvent } from '../src/core/battle/battle.ts';
import { HEXES, hexAt, movesOf, reach } from '../src/core/battle/field.ts';
import { theirTurn, toShot, worth } from '../src/core/battle/foes.ts';
import { goer } from '../src/core/battle/gate.ts';
import { theirChance } from '../src/core/battle/shots.ts';
import { cover, sees } from '../src/core/battle/sight.ts';
import { newClash } from '../src/core/clash.ts';
import { newGame, run } from '../src/core/game.ts';
import { survey } from '../src/core/map.ts';
import type { Battle, Fighter, GameState } from '../src/core/types.ts';

/** Runs this with other numbers than the balance has now, for a rule that the balance does not reach. */
function withBattle(think: Partial<typeof BAL.battle.think>, aim: Partial<typeof BAL.battle>, run: () => void): void {
  const before = { ...BAL.battle, think: { ...BAL.battle.think } };
  try { Object.assign(BAL.battle.think, think); Object.assign(BAL.battle, aim); run(); }
  finally { Object.assign(BAL.battle.think, before.think); Object.assign(BAL.battle, before, { think: BAL.battle.think }); }
}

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
const put = (s: GameState, q: number, r: number, kind: 0 | 1 | 2): void => { battle(s).field.kind[hexAt(q, r)] = kind; };
const end = (s: GameState): BattleEvent[] => { const r = run(s, { do: 'battle', act: { a: 'end' } }); expect(r.ok).toBe(true); return r.events!; };

/** Open ground, one of ours and one warden. Everybody else is out of it. */
function duel(us: number, them: number): GameState {
  const s = led(); battle(s).field.kind = HEXES.map(() => 0); battle(s).blade = null;
  for (const p of battle(s).who) if (p.id !== me(s) && p.id !== 'foe1') { p.out = 'ran'; p.actions = 0; }
  delete fighter(s, me(s)).suit;
  fighter(s, me(s)).at = us; fighter(s, 'foe1').at = them;
  return s;
}
/** Ours only end their turn, until it is over. Gives back every event, and where the wardens were when they fired. */
function watch(seed: number) {
  const s = led(seed), events: BattleEvent[] = [], at = new Map(battle(s).who.map(p => [p.id, p.at])), shots: { from: number; to: number }[] = [];
  for (let turn = 0; turn < BAL.battle.turns && !s.field!.clash!.over; turn++) {
    for (const e of end(s)) {
      events.push(e);
      if (e.e === 'move') { expect(e.path[0]).toBe(at.get(e.who)); at.set(e.who, e.path.at(-1)!); }
      if (e.e === 'shot') shots.push({ from: at.get(e.who)!, to: at.get(e.at)! });
    }
  }
  return { s, events, shots };
}

describe('where they go', () => {
  it.each([0, 3])('stands behind the low one, not in the open, with one of ours in sight, after %i turns without a shot', idle => {
    const us = hexAt(0, 1), s = duel(us, hexAt(2, -2)); put(s, 0, -1, 1); fighter(s, 'foe1').idle = idle;
    expect(cover(battle(s).field, fighter(s, 'foe1').at, us)).toBe(0);
    theirTurn(s);
    expect(cover(battle(s).field, fighter(s, 'foe1').at, us)).toBe(1);
  });

  it('comes round to the open side of somebody when the odds are clearly better', () => {
    const s = duel(hexAt(0, 1), hexAt(0, -2)); put(s, 0, 0, 1);
    expect(cover(battle(s).field, hexAt(0, 1), hexAt(0, -2))).toBe(1);
    const events = theirTurn(s), at = fighter(s, 'foe1').at;
    expect(cover(battle(s).field, hexAt(0, 1), at)).toBe(0);
    expect(events.map(e => e.e)).toEqual(['move', 'shot']);
  });

  it('comes nearer when it can see nobody', () => {
    const us = hexAt(0, 5), them = hexAt(0, -5), s = duel(us, them);
    for (let q = -5; q <= 2; q++) put(s, q, 1, 2);
    expect(sees(battle(s).field, them, us)).toBe(false);
    const far = () => reach(battle(s).field, us, HEXES.length).get(fighter(s, 'foe1').at)!, before = far();
    theirTurn(s);
    expect(far()).toBeLessThan(before);
  });

  it('does not end in sight of all of ours when a covered hexagon is as near', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const s = led(seed), b = battle(s), p = fighter(s, 'foe1'), ours = b.who.filter(q => q.side === 'ours');
      for (const q of b.who) if (q.side === 'theirs' && q !== p) { q.out = 'ran'; q.actions = 0; }
      if (ours.some(q => sees(b.field, p.at, q.at))) continue;
      const walk = ours.map(q => reach(b.field, q.at, HEXES.length)), near = (h: number) => Math.min(...walk.map(w => w.get(h)!));
      const bare = (h: number) => ours.every(q => sees(b.field, h, q.at) && cover(b.field, h, q.at) === 0);
      p.actions = 1;
      const could = [...movesOf(b, p)].filter(([, cost]) => cost === 1).map(([h]) => h);
      theirTurn(s);
      if (bare(p.at)) expect(could.filter(h => !bare(h) && near(h) <= near(p.at)), `seed ${seed}`).toEqual([]);
    }
  });

  it('counts no risk in a far, covered hexagon in sight, only the walk to a shot, however many of ours see it', () => withBattle({ shoot: 10 }, {}, () => {
    const them = hexAt(0, -5), s = duel(hexAt(0, 5), them); put(s, 0, -4, 1);
    const other = fighter(s, s.field!.team[1]);
    const far = new Map([[them, 2]]), value = () => worth(s, them, 1, far), alone = value();
    delete other.out; other.at = hexAt(1, 4);
    for (const at of [fighter(s, me(s)).at, other.at]) {
      expect(sees(battle(s).field, them, at)).toBe(true);
      expect(cover(battle(s).field, them, at)).toBe(1);
      expect(theirChance(s, them, at === other.at ? other.id : me(s)).chance).toBeLessThan(BAL.battle.think.shoot);
    }
    expect(alone).toBe(-2 * BAL.battle.think.step);
    expect(value()).toBe(alone);
  }));

  it('fears a hexagon less the longer it has had no shot, down to the least', () => {
    const T = BAL.battle.think, s = duel(hexAt(0, 3), hexAt(0, -1)), p = fighter(s, 'foe1');
    const value = (idle: number) => worth(s, p.at, 0, new Map([[p.at, 0]]), new Map([[p.at, 0]]), { ...p, idle });
    expect(value(1)).toBeCloseTo(value(0) * (1 - T.wear));
    expect(value(3)).toBeCloseTo(value(0) * T.nerve);
    expect(value(10)).toBeCloseTo(value(3));
  });

  it('counts the turns without a shot, and begins again after one', () => {
    const us = hexAt(0, 5), s = duel(us, hexAt(0, -5));
    for (let q = -5; q <= 2; q++) put(s, q, 1, 2);
    end(s); expect(fighter(s, 'foe1').idle).toBe(1);
    const near = duel(hexAt(0, 2), hexAt(0, 0)); fighter(near, 'foe1').idle = 4;
    theirTurn(near);
    expect(fighter(near, 'foe1').idle).toBeUndefined();
  });

  it('comes round the side of somebody in full cover far away, instead of waiting', () => {
    const us = hexAt(0, 5), them = hexAt(0, -5), s = duel(us, them), p = () => fighter(s, 'foe1'); put(s, 0, 4, 2);
    expect(theirChance(s, them, me(s)).chance).toBeLessThan(BAL.battle.think.want);
    const fired: BattleEvent[] = [];
    for (let turn = 0; turn < 3 && !fired.length; turn++) fired.push(...end(s).filter(e => e.e === 'shot'));
    expect(fired).not.toEqual([]);
    expect(cover(battle(s).field, us, p().at)).toBeLessThan(2);
  });

  it('never shoots at somebody it cannot see, and never through a tall one', () => {
    let fired = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const { s, shots } = watch(seed); fired += shots.length;
      for (const q of shots) expect(sees(battle(s).field, q.from, q.to), `seed ${seed}`).toBe(true);
    }
    expect(fired).toBeGreaterThan(100);
  });
});

describe('their chance', () => {
  const lines = (s: GameState, from: number, where?: number) => Object.fromEntries(theirChance(s, from, me(s), where).parts.map(p => [p.label, p.v]));

  it('lists the rifle, the danger, the open and the distance', () => {
    const s = duel(hexAt(0, 3), hexAt(0, -1)), B = BAL.battle, c = theirChance(s, hexAt(0, -1), me(s));
    expect(lines(s, hexAt(0, -1))).toEqual({ 'Wardens with rifles': B.theirs, 'Danger 1': B.perDanger, 'In the open': B.bare, '4 hexagons away': -B.far });
    expect(c.chance).toBe(c.parts.reduce((n, p) => n + p.v, 0));
  });

  it('counts cover, heads down, and another place to stand', () => {
    const B = BAL.battle, s = duel(hexAt(0, 3), hexAt(0, 0));
    put(s, 0, 2, 1); expect(lines(s, hexAt(0, 0))['Half cover']).toBe(-B.half); expect(lines(s, hexAt(0, 0))).not.toHaveProperty(['In the open']);
    put(s, 0, 0, 2); expect(lines(s, hexAt(2, 1), hexAt(0, -1))['Full cover']).toBe(-B.full);
    fighter(s, me(s)).ducked = true; expect(lines(s, hexAt(0, 0))['Head down']).toBe(-B.duck);
    const before = structuredClone(s); theirChance(s, hexAt(0, 0), me(s), hexAt(2, 2)); expect(s).toEqual(before);
  });

  it('is never below the least or above the most', () => {
    const s = duel(hexAt(0, 3), hexAt(0, -5)); put(s, 0, 2, 1); fighter(s, me(s)).ducked = true;
    expect(theirChance(s, hexAt(0, -5), me(s)).chance).toBe(BAL.battle.least);
    const near = duel(hexAt(0, 3), hexAt(0, 2)); Object.assign(near.worlds[near.field!.world], { tier: 100 });
    expect(theirChance(near, hexAt(0, 2), me(near)).chance).toBe(BAL.battle.most);
  });

  it('is nothing without sight', () => {
    const s = duel(hexAt(0, 3), hexAt(0, -1)); put(s, 0, 1, 2);
    expect(theirChance(s, hexAt(0, -1), me(s))).toEqual({ chance: 0, parts: [] });
  });
});

describe('their shot', () => {
  /** One of ours two hexagons from a warden who has one action, and the same with a die that ends the way we ask. */
  function shot(how: 'hit' | 'near' | 'wide', set: (s: GameState) => void = () => {}) {
    const from = duel(hexAt(0, 2), hexAt(0, 0)); fighter(from, 'foe1').actions = 1; set(from);
    const chance = theirChance(from, hexAt(0, 0), me(from)).chance;
    for (let seed = 1; seed < 2000; seed++) {
      const s = structuredClone(from); s.rng = seed; const events = theirTurn(s), e = events.find(x => x.e === 'shot');
      expect(e, 'a shot').toBeDefined(); const roll = 1 + Math.floor(rand(seed) * 100);
      if (how === (roll <= chance ? 'hit' : roll <= chance + BAL.battle.grazed ? 'near' : 'wide')) return { s, events, from };
    }
    throw new Error(`no roll for ${how}`);
  }
  const rand = (seed: number): number => { const s = (seed + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  it('is one wound when it hits', () => {
    const { s, events, from } = shot('hit');
    expect(events).toEqual([{ e: 'shot', who: 'foe1', at: me(s), band: 'success', hurt: 1 }]);
    expect(crew(s, me(s)).hp).toBe(crew(from, me(from)).hp - 1);
  });

  it('may be taken by the armour', () => {
    const from = duel(hexAt(0, 2), hexAt(0, 0)); fighter(from, 'foe1').actions = 1; from.difficulty = 'story';
    let taken = 0;
    for (let seed = 1; seed < 500; seed++) {
      const s = structuredClone(from); s.rng = seed; const e = theirTurn(s)[0] as Extract<BattleEvent, { e: 'shot' }>;
      expect(e.hurt).toBe(crew(from, me(from)).hp - crew(s, me(s)).hp);
      if (e.band === 'success' && !e.hurt) taken++;
    }
    expect(taken).toBeGreaterThan(0);
  });

  it('that goes close by is a strain once, and not twice', () => {
    const { s, events, from } = shot('near');
    expect(events).toEqual([{ e: 'shot', who: 'foe1', at: me(s), band: 'setback', hurt: 0, near: true }]);
    expect(crew(s, me(s)).strain).toBe(crew(from, me(from)).strain + 1);
    expect(fighter(s, me(s)).shaken).toBe(true);
    const again = shot('near', g => { fighter(g, me(g)).shaken = true; });
    expect(again.events).toEqual([{ e: 'shot', who: 'foe1', at: me(again.s), band: 'failure', hurt: 0 }]);
    expect(crew(again.s, me(again.s)).strain).toBe(crew(again.from, me(again.from)).strain);
  });

  it('that goes wide is nothing', () => {
    const { s, events, from } = shot('wide');
    expect(events).toEqual([{ e: 'shot', who: 'foe1', at: me(s), band: 'failure', hurt: 0 }]);
    expect(crew(s, me(s))).toEqual(crew(from, me(from)));
  });

  it('puts somebody down, and with nobody standing the battle is lost', () => {
    const { s, events } = shot('hit', g => { crew(g, me(g)).hp = 1; });
    expect(events).toEqual([{ e: 'shot', who: 'foe1', at: me(s), band: 'success', hurt: 1 }, { e: 'down', who: me(s) }, { e: 'over', how: 'lost' }]);
    expect(fighter(s, me(s))).toMatchObject({ out: 'down', actions: 0 });
    expect(s.field!.clash!.over).toBe('lost');
  });
});

describe('a battle in which ours only end their turn', () => {
  it('ends lost or driven within 12 turns, for 100 seeds', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const { s, events } = watch(seed), c = s.field!.clash!;
      expect(['lost', 'driven'], `seed ${seed}`).toContain(c.over);
      expect(battle(s).turn, `seed ${seed}`).toBeLessThanOrEqual(BAL.battle.turns);
      expect(events.at(-1)).toEqual({ e: 'over', how: c.over });
      expect(c.last, `seed ${seed}`).not.toBeNull(); expect(c.blade).toBe(0);
    }
  });

  it('has every warden of the battle of seed 5 shoot by turn 5', () => {
    const s = led(5), fired = new Set<string>();
    for (let turn = 1; turn <= 5 && !s.field!.clash!.over; turn++) for (const e of end(s)) if (e.e === 'shot') fired.add(e.who);
    expect([...fired].sort()).toEqual(battle(s).who.filter(p => p.side === 'theirs').map(p => p.id).sort());
  });

  function press(seed: number): GameState {
    const s = led(seed), c = s.field!.clash!, waited = new Map<string, number>();
    while (!c.over) {
      const to = battle(s).blade ? goer(battle(s)) : undefined;
      const before = battle(s).who.filter(p => p.side === 'theirs' && !p.out).map(p => ({ p, at: p.at, goes: p === to?.who ? to.walk : toShot(s, p) }));
      const events = end(s);
      for (const { p, at, goes } of before) {
        const did = events.some(e => (e.e === 'shot' || e.e === 'blade') && e.who === p.id);
        const n = did || goes.get(p.at)! < goes.get(at)! ? 0 : (waited.get(p.id) ?? 0) + 1;
        waited.set(p.id, n);
        expect(n, `seed ${seed}, turn ${battle(s).turn}, ${p.id}`).toBeLessThanOrEqual(3);
      }
    }
    return s;
  }

  it('has no warden idle for more than three turns, in 100 battles', () => {
    for (let seed = 1; seed <= 100; seed++) press(seed);
  });

  it('has all of ours down before turn 12 in 60 of 100 battles, with wardens who shoot and think as at first', () => withBattle({ wear: 0.2, nerve: 0.55, blade: 9, better: 3, want: 25, shoot: 10 }, { theirs: 14, perDanger: 3, perFoe: 3, suit: 0 }, () => {
    let early = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const { s } = watch(seed);
      if (s.field!.clash!.over === 'lost' && battle(s).turn < BAL.battle.turns) early++;
    }
    expect(early).toBeGreaterThanOrEqual(60);
  }));

  it('is driven after the last turn, not lost, in at least 70 of 100 battles with the numbers of the balance', () => {
    let driven = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const { s } = watch(seed);
      if (s.field!.clash!.over === 'driven' && battle(s).turn === BAL.battle.turns) driven++;
    }
    expect(driven).toBeGreaterThanOrEqual(70);
  });

  it('has no warden wait behind the others in the battle of seed 296', () => {
    press(296);
  });

  it('has no warden stand still while ours close every way to a shot, in the battle of seed 858', () => {
    press(858);
  });

  it('is driven after the last turn', () => {
    const s = duel(hexAt(0, 5), hexAt(0, -5)); battle(s).turn = BAL.battle.turns;
    expect(end(s).at(-1)).toEqual({ e: 'over', how: 'driven' });
    expect(s.field!.clash!.over).toBe('driven');
    expect(run(s, { do: 'battle', act: { a: 'end' } }).ok).toBe(false);
  });

  it('gives the same events for the same seed', () => {
    for (const seed of [1, 7, 42]) expect(watch(seed).events).toEqual(watch(seed).events);
  });
});
