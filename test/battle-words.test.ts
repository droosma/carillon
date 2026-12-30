// What the envoy and the medic add: talking to a warden, and surgery on the field.
import { describe, expect, it } from 'vitest';
import { BAL } from '../src/content/balance.ts';
import { LAST_WORDS } from '../src/content/foes.ts';
import { type BattleAct, type BattleEvent } from '../src/core/battle/battle.ts';
import { HEXES, hexAt } from '../src/core/battle/field.ts';
import { theirTurn } from '../src/core/battle/foes.ts';
import { check, type Word } from '../src/core/battle/words.ts';
import { newClash, tacticViews } from '../src/core/clash.ts';
import { stageOf } from '../src/core/field.ts';
import { newGame, run } from '../src/core/game.ts';
import { survey } from '../src/core/map.ts';
import type { Band, Battle, Fighter, GameState, RoleId } from '../src/core/types.ts';

const ROLES: RoleId[] = ['advocate', 'medic', 'vanguard'];

/** A fight that is about to begin, with an envoy, a medic and a vanguard. */
function fight(seed = 5): GameState {
  const s = newGame(seed, 'standard', true); s.stats.trips = 3; s.res.supply = 60; const w = s.worlds[s.flags.first_world]; survey(s, w, 0, 3); w.planets[0].left = 2;
  expect(run(s, { do: 'launch', world: w.i, planet: 0, team: s.crew.slice(0, 3).map(c => c.id), approach: 'quiet', kits: [] })).toEqual({ ok: true });
  const f = s.field!; s.queue = []; f.step = 'clash'; f.clash = newClash(s, 'bailiffs', { danger: 1, blade: 2 }); f.haul = { res: { supply: 20 }, relics: [], kits: [], study: 12, chords: 0 };
  f.team.forEach((id, i) => Object.assign(crew(s, id), { role: ROLES[i], hp: 9, maxHp: 9, strain: 0 }));
  return s;
}
const crew = (s: GameState, id: string) => s.crew.find(c => c.id === id)!;
const battle = (s: GameState): Battle => s.field!.clash!.battle!;
const fighter = (s: GameState, id: string): Fighter => battle(s).who.find(p => p.id === id)!;
const envoy = (s: GameState): string => s.field!.team[0];
const medic = (s: GameState): string => s.field!.team[1];
const guard = (s: GameState): string => s.field!.team[2];
const tryAct = (s: GameState, a: BattleAct) => run(s, { do: 'battle', act: a });
const act = (s: GameState, a: BattleAct): BattleEvent[] => { const r = tryAct(s, a); expect(r).toMatchObject({ ok: true }); return r.events!; };

/** A led battle on open ground. Ours stand as given, the wardens who are not placed have run. */
function field(places: { envoy?: [number, number]; medic?: [number, number]; guard?: [number, number]; foe1?: [number, number]; foe2?: [number, number] } = {}): GameState {
  const s = fight(); expect(run(s, { do: 'lead' })).toEqual({ ok: true });
  const b = battle(s); b.field.kind = HEXES.map(() => 0);
  const at = { envoy: [0, 3], medic: [0, 4], guard: [-5, 5], foe1: [0, 0], ...places } as Record<string, [number, number]>;
  const names: Record<string, string> = { [envoy(s)]: 'envoy', [medic(s)]: 'medic', [guard(s)]: 'guard' };
  for (const p of b.who) {
    const to = at[names[p.id] ?? p.id];
    if (to) p.at = hexAt(...to); else { p.out = 'ran'; p.actions = 0; }
  }
  return s;
}
/** A die with which this action comes out like that. */
function rolling(s: GameState, a: BattleAct, band: Band): GameState {
  for (let seed = 1; seed < 2000; seed++) {
    const t = structuredClone(s); t.rng = seed;
    const e = tryAct(t, a).events?.[0];
    if (e && (e.e === 'talk' || e.e === 'patch') && e.band === band) { s.rng = seed; return s; }
  }
  throw new Error(`never ${band}`);
}
const talk = (s: GameState, at = 'foe1'): BattleAct => ({ a: 'talk', who: envoy(s), at });
const patch = (s: GameState, whom = envoy(s)): BattleAct => ({ a: 'patch', who: medic(s), whom });
const why = (s: GameState, word: Word, who: string): string => { const o = check(s, word, who); return 'why' in o ? o.why : ''; };

describe('open a channel', () => {
  it.each([['triumph', 4, 0], ['success', 2, 0], ['setback', 1, 1], ['failure', 0, 1]] as const)('%s: their resolve falls by %i, the strain is %i', (band, lost, nerves) => {
    const s = field(), resolve = battle(s).resolve, events = act(rolling(s, talk(s), band), talk(s));
    expect(events).toEqual([{ e: 'talk', who: envoy(s), at: 'foe1', band }, ...(lost ? [{ e: 'resolve', left: resolve - lost, lost }] : [])]);
    expect(battle(s).resolve).toBe(resolve - lost);
    expect(s.field!.clash!.resolve).toBe(Math.ceil(s.field!.clash!.full * (resolve - lost) / battle(s).full));
    expect(crew(s, envoy(s)).strain).toBe(nerves);
    expect(fighter(s, envoy(s)).actions).toBe(1);
  });

  it('is refused to anybody but an envoy', () => {
    const s = field();
    for (const who of [medic(s), guard(s)]) {
      expect(why(s, 'talk', who)).toBe('Only an envoy can open a channel.');
      expect(tryAct(s, { a: 'talk', who, at: 'foe1' })).toEqual({ ok: false, why: 'Only an envoy can open a channel.' });
    }
  });

  it('is refused from too far away', () => {
    const s = field({ envoy: [0, 5], foe1: [0, -1] });
    expect(why(s, 'talk', envoy(s))).toBe('Nobody who could listen is near enough and in sight.');
    expect(tryAct(s, talk(s)).ok).toBe(false);
    const t = field({ envoy: [0, 5], foe1: [0, -1], foe2: [0, 2] });
    expect(tryAct(t, talk(t))).toEqual({ ok: false, why: 'They are too far away.' });
    fighter(t, 'foe1').at = hexAt(0, 0);
    act(t, talk(t));
  });

  it('is refused to somebody who is not in sight', () => {
    const s = field(); battle(s).field.kind[hexAt(0, 2)] = 2;
    expect(why(s, 'talk', envoy(s))).toBe('Nobody who could listen is near enough and in sight.');
    const t = field({ foe2: [2, 1] }); battle(t).field.kind[hexAt(0, 2)] = 2;
    expect(tryAct(t, talk(t))).toEqual({ ok: false, why: 'Something tall is in the way.' });
  });

  it('is refused without an action, and to nobody', () => {
    const s = field();
    expect(tryAct(s, talk(s, 'foe9'))).toEqual({ ok: false, why: 'There is nobody to talk to.' });
    fighter(s, envoy(s)).actions = 0;
    expect(tryAct(s, talk(s))).toEqual({ ok: false, why: 'They have no actions left.' });
  });

  it('ends the battle as talked when the last resolve goes by a word: no spoils', () => {
    const s = field(), supply = s.field!.haul.res.supply; battle(s).resolve = 2;
    const events = act(rolling(s, talk(s), 'success'), talk(s));
    expect(events.at(-1)).toEqual({ e: 'over', how: 'talked' });
    expect(s.field!.clash).toMatchObject({ over: 'talked', resolve: 0 });
    expect(fighter(s, 'foe1').out).toBe('ran');
    expect(LAST_WORDS.talked).toContain(s.field!.clash!.last!.lines![0]);
    expect(s.field!.clash!.last!.lead).toBe(envoy(s));
    expect(s.field!.clash!.last!.changes).toEqual([]);
    expect(s.field!.haul.res.supply).toBe(supply);
  });

  it('ends as won, with spoils, when the last resolve goes by a shot', () => {
    const s = field(), supply = s.field!.haul.res.supply!; battle(s).resolve = 1;
    for (let seed = 1; seed < 500 && !s.field!.clash!.over; seed++) {
      const t = structuredClone(s); t.rng = seed; act(t, { a: 'shoot', who: guard(t), at: 'foe1' });
      if (t.field!.clash!.over) Object.assign(s, t);
    }
    expect(s.field!.clash!.over).toBe('won');
    expect(s.field!.haul.res.supply).toBeGreaterThan(supply);
  });
});

describe('the one who was spoken to', () => {
  const shots = (events: BattleEvent[], by = 'foe1') => events.filter(e => e.e === 'shot' && e.who === by).map(e => e.e === 'shot' && e.at);
  const spokenTo = (s: GameState): GameState => act(rolling(s, talk(s), 'failure'), talk(s)) && s;
  /** The envoy in the open and close, the medic behind cover and farther. */
  const two = () => { const s = field({ envoy: [0, 2], medic: [-3, 4], guard: [-5, 5] }); battle(s).blade = null; battle(s).field.kind[hexAt(-2, 3)] = 1; fighter(s, guard(s)).out = 'ran'; return s; };

  it('does not shoot at the envoy in the next turn, but does in the one after', () => {
    const quiet = two();
    expect(shots(theirTurn(structuredClone(quiet)))).toContain(envoy(quiet));
    const s = spokenTo(two()), events = act(s, { a: 'end' });
    expect(shots(events)).not.toContain(envoy(s));
    expect(fighter(s, 'foe1').spares).toEqual([envoy(s)]);
    const later = act(s, { a: 'end' });
    expect(fighter(s, 'foe1')).not.toHaveProperty('spares');
    expect(shots(later)).toContain(envoy(s));
  });

  it('does not step behind something tall to be alone with the envoy', () => {
    const s = field({ envoy: [0, 2], medic: [0, -5] }); battle(s).blade = null; fighter(s, guard(s)).out = 'ran';
    battle(s).field.kind[hexAt(1, -5)] = 2; battle(s).field.kind[hexAt(2, -5)] = 1;
    fighter(s, 'foe1').spares = [envoy(s)];
    expect(shots(theirTurn(s))).not.toContain(envoy(s));
    expect(act(s, { a: 'move', who: envoy(s), to: hexAt(1, 2) }).filter(e => e.e === 'shot')).toEqual([]);
  });

  it('does not fire at the envoy from the watch it keeps after that turn', () => {
    const s = field({ envoy: [0, 2], medic: [-3, 4] }); fighter(s, 'foe1').spares = [envoy(s)]; fighter(s, 'foe1').watch = 1;
    expect(act(s, { a: 'move', who: envoy(s), to: hexAt(1, 2) }).filter(e => e.e === 'shot')).toEqual([]);
    expect(fighter(s, 'foe1').watch).toBe(1);
  });

  it('shoots at the envoy when there is nobody else', () => {
    const s = field({ envoy: [0, 2], medic: [-3, 4] }); battle(s).blade = null;
    for (const id of [medic(s), guard(s)]) fighter(s, id).out = 'ran';
    expect(shots(act(spokenTo(s), { a: 'end' }))).toContain(envoy(s));
  });
});

describe('field surgery', () => {
  const hurt = () => { const s = field(); crew(s, envoy(s)).hp = 3; return s; };

  it.each([['triumph', 2], ['success', 1], ['setback', 1], ['failure', 0]] as const)('%s heals %i', (band, healed) => {
    const s = hurt(), events = act(rolling(s, patch(s), band), patch(s));
    expect(events).toEqual([{ e: 'patch', who: medic(s), whom: envoy(s), band }]);
    expect(crew(s, envoy(s)).hp).toBe(3 + healed);
    expect(fighter(s, medic(s)).actions).toBe(1);
    expect(s.field!.clash!.used).toContain('patch');
  });

  it('closes one wound more with Cellular Surgery', () => {
    const s = hurt(); s.study.done.push('field_surgery'); act(rolling(s, patch(s), 'success'), patch(s));
    expect(crew(s, envoy(s)).hp).toBe(5); expect(s.field!.aided).toBe(true);
  });

  it('is done once a battle', () => {
    const s = hurt(); act(s, patch(s));
    expect(why(s, 'patch', medic(s))).toBe('Once per battle.');
    expect(tryAct(s, patch(s))).toEqual({ ok: false, why: 'Once per battle.' });
  });

  it('is refused to anybody but a medic', () => {
    const s = hurt();
    expect(why(s, 'patch', envoy(s))).toBe('Only a medic can do surgery.');
    expect(tryAct(s, { a: 'patch', who: guard(s), whom: envoy(s) })).toEqual({ ok: false, why: 'Only a medic can do surgery.' });
  });

  it('is refused when nobody next to the medic is wounded', () => {
    const s = field();
    expect(why(s, 'patch', medic(s))).toBe('Nobody next to them is wounded.');
    crew(s, guard(s)).hp = 3; crew(s, medic(s)).hp = 3;
    expect(why(s, 'patch', medic(s))).toBe('Nobody next to them is wounded.');
    expect(tryAct(s, patch(s, guard(s))).ok).toBe(false);
  });

  it('is only for a neighbour who is wounded and can stand', () => {
    const s = field({ guard: [1, 3] }); crew(s, guard(s)).hp = 3;
    expect(tryAct(s, patch(s))).toEqual({ ok: false, why: 'They are not wounded.' });
    crew(s, envoy(s)).hp = 3; fighter(s, envoy(s)).at = hexAt(0, 1);
    expect(tryAct(s, patch(s))).toEqual({ ok: false, why: 'They are not next to them.' });
    fighter(s, envoy(s)).out = 'down';
    expect(tryAct(s, patch(s))).toEqual({ ok: false, why: 'There is nobody on their feet to treat.' });
  });

  it('needs free hands and an action', () => {
    const s = hurt(); fighter(s, medic(s)).carries = guard(s);
    expect(why(s, 'patch', medic(s))).toBe('Their hands are full.');
    delete fighter(s, medic(s)).carries; fighter(s, medic(s)).actions = 0;
    expect(why(s, 'patch', medic(s))).toBe('They have no actions left.');
  });
});

describe('the odds of the check', () => {
  it('are those of the quick fight for the same people and the same resolve', () => {
    for (const lost of [0, 0.5]) {
      const s = fight(); crew(s, envoy(s)).hp = 4;
      expect(run(s, { do: 'lead' })).toEqual({ ok: true });
      const c = s.field!.clash!, b = c.battle!;
      b.resolve -= Math.floor(b.full * lost); c.resolve = Math.ceil(c.full * b.resolve / b.full);
      b.field.kind = HEXES.map(() => 0);
      fighter(s, envoy(s)).at = hexAt(0, 3); fighter(s, medic(s)).at = hexAt(0, 4); fighter(s, 'foe1').at = hexAt(0, 0);
      const views = tacticViews(s, c, stageOf(s));
      expect(check(s, 'talk', envoy(s))).toEqual(views.find(v => v.id === 'parley')!.odds);
      expect(check(s, 'patch', medic(s))).toEqual(views.find(v => v.id === 'patch')!.odds);
    }
  });

  it('get better for talking when they are failing', () => {
    const s = field(), before = check(s, 'talk', envoy(s));
    s.field!.clash!.resolve = 1;
    const after = check(s, 'talk', envoy(s));
    expect('why' in before || 'why' in after ? 0 : after.chance - before.chance).toBeGreaterThan(0);
    expect(BAL.clash.talk).toBeGreaterThan(0);
  });
});

describe('a second trade, by word and by hand', () => {
  const second = (trade: RoleId) => { const s = field({ guard: [1, 3] }); crew(s, guard(s)).trade = trade; crew(s, envoy(s)).hp = 3; return s; };

  it.each([
    ['talk', 'advocate', 'Only an envoy can open a channel.', (s: GameState): BattleAct => ({ a: 'talk', who: guard(s), at: 'foe1' })],
    ['patch', 'medic', 'Only a medic can do surgery.', (s: GameState): BattleAct => ({ a: 'patch', who: guard(s), whom: envoy(s) })],
  ] as const)('%s: once a mission, for Strain', (word, trade, refused, made) => {
    const s = second(trade); act(rolling(s, made(s), 'success'), made(s));
    expect(crew(s, guard(s)).strain).toBe(BAL.training.price);
    expect(s.field!.traded).toEqual([guard(s)]);
    expect(fighter(s, guard(s)).actions).toBe(1);
    expect(why(s, word, guard(s))).toBe(refused);
    s.field!.clash!.used = [];
    expect(tryAct(s, made(s))).toEqual({ ok: false, why: refused });
    expect(crew(s, guard(s)).strain).toBe(BAL.training.price);
  });

  it('costs nothing for somebody whose own trade it is', () => {
    const s = field(); crew(s, envoy(s)).hp = 3;
    act(rolling(s, talk(s), 'success'), talk(s)); act(rolling(s, patch(s), 'success'), patch(s));
    expect([crew(s, envoy(s)).strain, crew(s, medic(s)).strain]).toEqual([0, 0]);
    expect(s.field!.traded).toBeUndefined();
  });
});
