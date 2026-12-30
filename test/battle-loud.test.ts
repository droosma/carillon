// What the engineer and signals add: a charge and a resonance pulse.
import { describe, expect, it } from 'vitest';
import { BAL } from '../src/content/balance.ts';
import { type BattleAct, type BattleEvent } from '../src/core/battle/battle.ts';
import { GATE, HEXES, hexAt, steps } from '../src/core/battle/field.ts';
import { blast } from '../src/core/battle/loud.ts';
import { cover, sees } from '../src/core/battle/sight.ts';
import { newClash } from '../src/core/clash.ts';
import { newGame, run } from '../src/core/game.ts';
import { survey } from '../src/core/map.ts';
import type { Battle, Fighter, GameState, RoleId } from '../src/core/types.ts';

const ROLES: RoleId[] = ['wright', 'listener', 'vanguard'];

/** A led battle on an open field, with an engineer, signals and a vanguard. Who is not placed has run off. */
function field(at: Partial<Record<string, [number, number]>> = {}): GameState {
  const s = newGame(5, 'standard', true); s.stats.trips = 3; s.res.supply = 60; const w = s.worlds[s.flags.first_world]; survey(s, w, 0, 3); w.planets[0].left = 2;
  expect(run(s, { do: 'launch', world: w.i, planet: 0, team: s.crew.slice(0, 3).map(c => c.id), approach: 'quiet', kits: [] })).toEqual({ ok: true });
  const f = s.field!; s.queue = []; f.step = 'clash'; f.clash = newClash(s, 'bailiffs', { danger: 1, blade: 2 }); f.haul = { res: { supply: 20 }, relics: [], kits: [], study: 12, chords: 0 };
  f.team.forEach((id, i) => Object.assign(crew(s, id), { role: ROLES[i], hp: 9, maxHp: 9, strain: 0 }));
  expect(run(s, { do: 'lead' })).toEqual({ ok: true });
  const b = battle(s); b.field.kind = HEXES.map((_, i) => i === b.field.blade ? 1 : 0); for (const i of GATE) b.field.kind[i] = 1;
  const place: Partial<Record<string, [number, number]>> = { engineer: [0, 3], signals: [-2, 4], guard: [-5, 5], foe1: [0, -2], foe2: [-1, -3], ...at };
  const names: Record<string, string> = { [f.team[0]]: 'engineer', [f.team[1]]: 'signals', [f.team[2]]: 'guard' };
  for (const p of b.who) {
    const to = place[names[p.id] ?? p.id];
    if (to) p.at = hexAt(...to); else { p.out = 'ran'; p.actions = 0; }
    delete p.suit;
  }
  return s;
}
const crew = (s: GameState, id: string) => s.crew.find(c => c.id === id)!;
const battle = (s: GameState): Battle => s.field!.clash!.battle!;
const fighter = (s: GameState, id: string): Fighter => battle(s).who.find(p => p.id === id)!;
const engineer = (s: GameState): string => s.field!.team[0];
const signals = (s: GameState): string => s.field!.team[1];
const guard = (s: GameState): string => s.field!.team[2];
const tryAct = (s: GameState, act: BattleAct) => run(s, { do: 'battle', act });
function act(s: GameState, a: BattleAct): BattleEvent[] { const r = tryAct(s, a); expect(r).toMatchObject({ ok: true }); return r.events!; }
const charge = (s: GameState, q: number, r: number): BattleAct => ({ a: 'charge', who: engineer(s), to: hexAt(q, r) });
const pulse = (s: GameState): BattleAct => ({ a: 'pulse', who: signals(s) });

describe('charge', () => {
  it('lists somebody whom Revival Reflex gets up again as rallied, and nobody as down', () => {
    const s = field({ engineer: [0, 2], guard: [0, 0] }); s.study.done.push('second_wind'); crew(s, guard(s)).hp = 1;
    const events = act(s, charge(s, 0, 0));
    expect(events[0]).toMatchObject({ e: 'charge', rallied: [guard(s)] });
    expect(events.filter(e => e.e === 'down')).toEqual([]); expect(crew(s, guard(s)).hp).toBe(1); expect(fighter(s, guard(s)).out).toBeUndefined();
  });
  /** Two wardens, each with something low or tall between it and the engineer, and the charge between them. */
  const covered = () => {
    const s = field({ engineer: [0, 2], foe1: [0, -2], foe2: [2, -3], foe3: [-4, 0] });
    battle(s).field.kind[hexAt(0, -1)] = 2; battle(s).field.kind[hexAt(1, -2)] = 1;
    return s;
  };

  it('hurts both wardens and takes their cover away', () => {
    const s = covered(), b = battle(s), from = fighter(s, engineer(s)).at, one = fighter(s, 'foe1').at, resolve = b.resolve;
    expect(sees(b.field, from, one)).toBe(false);
    expect(cover(b.field, one, from)).toBe(2);
    const events = act(s, charge(s, 1, -2));
    expect(events).toEqual([
      { e: 'charge', who: engineer(s), to: hexAt(1, -2), gone: [hexAt(1, -2), hexAt(0, -1)], hurt: ['foe1', 'foe2'], suits: [] },
      { e: 'resolve', left: resolve - 2, lost: 2 },
    ]);
    expect([fighter(s, 'foe1').hp, fighter(s, 'foe2').hp, fighter(s, 'foe3').hp]).toEqual([2, 2, 3]);
    expect(sees(b.field, from, one)).toBe(true);
    expect(cover(b.field, one, from)).toBe(0);
    expect(fighter(s, engineer(s)).actions).toBe(1);
  });

  it('says beforehand who would be hit and what would be gone', () => {
    const s = covered(), before = structuredClone(s);
    expect(blast(s, hexAt(1, -2))).toEqual({ hurt: ['foe1', 'foe2'], gone: [hexAt(1, -2), hexAt(0, -1)] });
    expect(s).toEqual(before);
  });

  it('keeps the field as it is now with the battle', () => {
    const s = covered(); act(s, charge(s, 1, -2));
    const saved: GameState = JSON.parse(JSON.stringify(s));
    expect(battle(saved).field.kind[hexAt(0, -1)]).toBe(0);
  });

  it('hurts one of ours within 1 as well, unless the armour takes it', () => {
    const s = field({ guard: [0, -1] });
    for (let seed = 1; seed < 200; seed++) {
      const t = structuredClone(s); t.rng = seed; const e = act(t, charge(t, 0, -1))[0], had = crew(t, guard(t)).hp;
      expect(e).toMatchObject({ hurt: had < 9 ? [guard(t), 'foe1'] : ['foe1'] });
      expect(had).toBeGreaterThanOrEqual(8);
    }
    let kept = 0, lost = 0;
    for (let seed = 1; seed < 200; seed++) {
      const t = structuredClone(s); t.rng = seed; t.difficulty = 'story'; act(t, charge(t, 0, -1));
      if (crew(t, guard(t)).hp === 9) kept++; else lost++;
    }
    expect(kept).toBeGreaterThan(0);
    expect(lost).toBeGreaterThan(0);
  });

  it('leaves one of ours who is down alone', () => {
    const s = field({ guard: [0, -1] });
    Object.assign(fighter(s, guard(s)), { out: 'down', actions: 0 }); crew(s, guard(s)).hp = 0;
    expect(blast(s, hexAt(0, -1)).hurt).toEqual(['foe1']);
    expect(act(s, charge(s, 0, -1))[0]).toMatchObject({ hurt: ['foe1'] });
    expect(crew(s, guard(s)).hp).toBe(0);
  });

  it('leaves the gate and the blade standing', () => {
    const s = field({ engineer: [0, 3] }), b = battle(s), blade = b.field.blade;
    const [q] = HEXES[blade], beside: [number, number] = [q < 0 ? -1 : 0, 1];
    expect(steps(blade, hexAt(...beside))).toBe(1);
    const e = act(s, charge(s, ...beside))[0];
    expect(e).toMatchObject({ e: 'charge', gone: [] });
    for (const i of [...GATE, blade]) expect(b.field.kind[i]).toBe(1);
  });

  it('downs a warden, and a leader costs them more', () => {
    const s = field({ foe3: [-4, 0] }), resolve = battle(s).resolve; fighter(s, 'foe1').hp = 1;
    const events = act(s, charge(s, 0, -1));
    expect(events).toContainEqual({ e: 'down', who: 'foe1' });
    expect(events.at(-1)).toEqual({ e: 'resolve', left: resolve - 3, lost: 3 });
  });

  it('ends the battle as won when it takes the last resolve', () => {
    const s = field(); battle(s).resolve = 1;
    expect(act(s, charge(s, 0, -1)).at(-1)).toEqual({ e: 'over', how: 'won' });
    expect(s.field!.clash!.over).toBe('won');
  });

  it('ends the battle as lost when it downs the last of ours', () => {
    const s = field({ signals: undefined, guard: undefined, engineer: [0, 2] });
    crew(s, engineer(s)).hp = 1; battle(s).resolve = 1;
    const events = act(s, charge(s, 0, 2));
    expect(events.at(-1)).toEqual({ e: 'over', how: 'lost' });
    expect(s.field!.clash!.over).toBe('lost');
  });

  it('is refused twice, by somebody else, too far, or with full hands', () => {
    const s = field();
    expect(tryAct(s, { a: 'charge', who: signals(s), to: hexAt(0, 0) })).toEqual({ ok: false, why: 'Only an engineer can set a charge.' });
    expect(tryAct(s, charge(s, 0, -2))).toEqual({ ok: false, why: 'That is too far away.' });
    expect(tryAct(s, { a: 'charge', who: engineer(s), to: -1 })).toEqual({ ok: false, why: 'There is no such place.' });
    fighter(s, engineer(s)).carries = guard(s);
    expect(tryAct(s, charge(s, 0, -1))).toEqual({ ok: false, why: 'Their hands are full.' });
    delete fighter(s, engineer(s)).carries;
    act(s, charge(s, 0, -1));
    expect(tryAct(s, charge(s, 0, -1))).toEqual({ ok: false, why: 'Once per battle.' });
  });
});

describe('resonance pulse', () => {
  it('leaves the wardens within 3 one action, and those at 4 two', () => {
    const s = field({ signals: [0, 3], foe1: [0, 0], foe2: [0, -1] }), resolve = battle(s).resolve; battle(s).blade = null; battle(s).field.kind[hexAt(0, 1)] = 2;
    expect(act(s, pulse(s))).toEqual([{ e: 'pulse', who: signals(s), hit: ['foe1'] }, { e: 'resolve', left: resolve - 1, lost: 1 }]);
    expect(fighter(s, 'foe1').pinned).toBe(true);
    expect(fighter(s, 'foe2')).not.toHaveProperty('pinned');
    const doing = (events: BattleEvent[], who: string) => events.filter(e => (e.e === 'move' || e.e === 'shot' || e.e === 'duck' || e.e === 'watch') && e.who === who).length;
    const events = act(s, { a: 'end' });
    expect(doing(events, 'foe1')).toBe(1);
    expect(doing(events, 'foe2')).toBe(2);
    expect(fighter(s, 'foe1').actions).toBe(0);
  });

  it('can be sent while signals carry somebody', () => {
    const s = field({ guard: [-2, 4] });
    Object.assign(fighter(s, guard(s)), { out: 'carried', actions: 0 }); crew(s, guard(s)).hp = 0;
    fighter(s, signals(s)).carries = guard(s);
    expect(act(s, pulse(s))[0]).toMatchObject({ e: 'pulse', who: signals(s) });
    expect(fighter(s, signals(s)).carries).toBe(guard(s));
  });

  it('ends the battle as won when it takes the last resolve', () => {
    const s = field(); battle(s).resolve = 1;
    expect(act(s, pulse(s)).at(-1)).toEqual({ e: 'over', how: 'won' });
    expect(s.field!.clash!.over).toBe('won');
  });

  it('is refused twice, and to somebody else', () => {
    const s = field();
    expect(tryAct(s, { a: 'pulse', who: engineer(s) })).toEqual({ ok: false, why: 'Only signals can send a pulse.' });
    act(s, pulse(s));
    expect(tryAct(s, pulse(s))).toEqual({ ok: false, why: 'Once per battle.' });
  });
});

describe('the noise', () => {
  const line = { text: `Echo +${BAL.clash.noise}`, tone: 'bad', kind: 'echo' };

  it('raises Echo once for each, and the report says so', () => {
    const s = field(), echo = s.echo;
    act(s, charge(s, 0, -1));
    expect(s.echo).toBe(echo + BAL.clash.noise);
    battle(s).resolve = 1; act(s, pulse(s));
    expect(s.echo).toBe(echo + 2 * BAL.clash.noise);
    expect(s.field!.clash!.last!.changes.filter(k => k.kind === 'echo')).toEqual([line, line]);
  });

  it('is still in the report after Auto resolve takes over, and the two are spent', () => {
    const s = field(); act(s, charge(s, 0, -1)); act(s, pulse(s));
    expect(run(s, { do: 'auto' })).toEqual({ ok: true });
    const clash = s.field!.clash!;
    expect(clash.last!.changes.filter(k => k.kind === 'echo')).toEqual([{ ...line, text: `Echo +${2 * BAL.clash.noise}` }]);
    expect(clash.used.filter(k => k === 'charge')).toHaveLength(1);
    expect(clash.used.filter(k => k === 'tone')).toHaveLength(1);
  });
});

describe('a second trade, loud', () => {
  const second = (trade: RoleId) => { const s = field({ guard: [0, 2] }); crew(s, guard(s)).trade = trade; return s; };

  it.each([
    ['charge', 'wright', 'Only an engineer can set a charge.', (s: GameState): BattleAct => ({ a: 'charge', who: guard(s), to: hexAt(0, 0) })],
    ['pulse', 'listener', 'Only signals can send a pulse.', (s: GameState): BattleAct => ({ a: 'pulse', who: guard(s) })],
  ] as const)('%s: once a mission, for Strain', (_, trade, refused, made) => {
    const s = second(trade); act(s, made(s));
    expect(crew(s, guard(s)).strain).toBe(BAL.training.price);
    expect(s.field!.traded).toEqual([guard(s)]);
    expect(fighter(s, guard(s)).actions).toBe(1);
    expect(tryAct(s, made(s))).toEqual({ ok: false, why: refused });
    s.field!.clash!.used = [];
    expect(tryAct(s, made(s))).toEqual({ ok: false, why: refused });
    expect(crew(s, guard(s)).strain).toBe(BAL.training.price);
  });

  it('costs nothing for somebody whose own trade it is', () => {
    const s = field(); act(s, charge(s, 0, 0)); act(s, pulse(s));
    expect([crew(s, engineer(s)).strain, crew(s, signals(s)).strain]).toEqual([0, 0]);
    expect(s.field!.traded).toBeUndefined();
  });
});
