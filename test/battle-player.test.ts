// The simple player for our side: it finishes every battle, the same way every time, and does nothing foolish.
import { beforeAll, describe, expect, it } from 'vitest';
import { moves, playBattle } from '../src/core/battle/battle.ts';
import { HEXES, hexAt, steps, WAY_OUT } from '../src/core/battle/field.ts';
import { playOut, sensible } from '../src/core/battle/player.ts';
import { aim } from '../src/core/battle/shots.ts';
import { cover, sees } from '../src/core/battle/sight.ts';
import { teamOf } from '../src/core/field.ts';
import { newGame, run } from '../src/core/game.ts';
import type { Battle, GameState } from '../src/core/types.ts';
import { facing } from '../tools/arena.ts';
import { measure, type Fought, type Row } from '../tools/measure.ts';
import { CAMPAIGN_LIMIT } from './helpers.ts';

const DANGERS = [1, 2, 3, 4];

function battle(seed: number, danger: number): GameState {
  const s = facing(newGame(seed, 'standard'), danger, seed);
  expect(run(s, { do: 'lead' })).toEqual({ ok: true });
  return s;
}
const of = (s: GameState): Battle => s.field!.clash!.battle!;

function score(s: GameState, who: string, from: number): number {
  return Math.max(0, ...of(s).who.filter(t => t.side === 'theirs' && !t.out).map(t => {
    const a = aim(s, who, t.id, from);
    return 'why' in a ? 0 : a.odds.chance * (t.hp === 1 ? 1.25 : 1) + (a.cover === 0 ? 12 : 0);
  }));
}
function cowers(s: GameState, h: number): 'open' | 'covered' | 'unseen' {
  const seen = of(s).who.filter(t => t.side === 'theirs' && !t.out && sees(of(s).field, h, t.at));
  return !seen.length ? 'unseen' : seen.some(t => cover(of(s).field, h, t.at) === 0) ? 'open' : 'covered';
}

function bare(role: 'vanguard' | 'wright' | 'medic'): GameState {
  const s = battle(5, 1), b = of(s);
  b.field.kind = HEXES.map(() => 0);
  for (const c of teamOf(s)) { c.role = role; c.hp = c.maxHp = 3; }
  return s;
}
const ours = (s: GameState) => of(s).who.filter(p => p.side === 'ours');
const theirs = (s: GameState) => of(s).who.filter(p => p.side === 'theirs');

describe('the simple player', () => {
  for (const danger of DANGERS) it(`ends 40 battles of danger ${danger} within twelve turns, with acts that are all accepted`, () => {
    for (let seed = 1; seed <= 40; seed++) {
      const s = battle(seed, danger);
      playOut(s);
      expect(s.field!.clash!.over, `seed ${seed}`).not.toBe('');
      expect(of(s).turn, `seed ${seed}`).toBeLessThanOrEqual(12);
    }
  }, CAMPAIGN_LIMIT);

  it('plays the same battle twice from the same seed', () => {
    const play = () => { const s = battle(11, 2), log: unknown[] = []; playOut(s, (a, e) => log.push(a, e)); return { log, end: s }; };
    expect(play()).toEqual(play());
  });

  it('does not look at the dice, and changes nothing by thinking', () => {
    const s = battle(3, 3), before = structuredClone(s), act = sensible(s);
    expect(s).toEqual(before);
    for (const rng of [1, 2, 99]) expect(sensible({ ...s, rng })).toEqual(act);
  });

  it('does not end a move in the open beside a free covered hexagon that is as good for its shot', () => {
    let looked = 0;
    for (const danger of DANGERS) for (let seed = 1; seed <= 10; seed++) {
      const s = battle(seed, danger);
      while (!s.field!.clash!.over) {
        const act = sensible(s);
        if (act.a === 'move' && cowers(s, act.to) === 'open') {
          looked++;
          const p = of(s).who.find(q => q.id === act.who)!, reachable = moves(s, p.id), cost = reachable.get(act.to)!, left = (h: number, c: number) => (p.actions - c > 0 ? score(s, p.id, h) : 0);
          const better = [...reachable, [p.at, 0] as [number, number]].filter(([h, c]) => c <= cost && steps(h, act.to) === 1 && cowers(s, h) === 'covered' && left(h, c) >= left(act.to, cost));
          expect(better, `seed ${seed}, danger ${danger}`).toEqual([]);
        }
        expect(playBattle(s, act).ok).toBe(true);
      }
    }
    expect(looked).toBeGreaterThan(0);
  }, CAMPAIGN_LIMIT);

  it('sets a charge when it takes two wardens and none of ours', () => {
    const s = bare('wright'), [a, b] = theirs(s), [p] = ours(s);
    for (const q of ours(s).slice(1)) q.out = 'left';
    for (const t of theirs(s).slice(2)) t.out = 'ran';
    p.at = hexAt(0, 3); a.at = hexAt(0, 1); b.at = hexAt(1, 1);
    of(s).blade = 2;
    expect(sensible(s).a).toBe('charge');
  });

  it('treats the neighbour with one health', () => {
    const s = bare('medic'), [p, q] = ours(s);
    p.at = hexAt(-2, 5); q.at = hexAt(-1, 5);
    const who = teamOf(s); who[0].hp = 2; who[1].hp = 1; who[1].role = 'vanguard';
    q.actions = 0;
    expect(sensible(s)).toEqual({ a: 'patch', who: p.id, whom: q.id });
  });

  it('treats whoever is wounded when there is no good shot, and keeps the shot when there is one', () => {
    const s = bare('medic'), [p, q] = ours(s), [a, ...others] = theirs(s);
    for (const t of others) t.out = 'ran';
    p.at = hexAt(-2, 5); q.at = hexAt(-1, 5); a.at = hexAt(2, -5);
    const who = teamOf(s); who[1].hp = 2; who[1].role = 'vanguard';
    q.actions = 0;
    expect(sensible(s)).toEqual({ a: 'patch', who: p.id, whom: q.id });
    a.at = hexAt(-2, 3);
    for (const c of who) c.skill.force = 9;
    expect(sensible(s).a).not.toBe('patch');
  });

  it('walks to whoever is wounded when there is no good shot', () => {
    const s = bare('medic'), [p, q, ...rest] = ours(s), [a, ...others] = theirs(s);
    for (const r of rest) r.out = 'left';
    for (const t of others) t.out = 'ran';
    p.at = hexAt(-4, 5); q.at = hexAt(-1, 5); a.at = hexAt(5, -5);
    for (const h of [hexAt(4, -5), hexAt(4, -4), hexAt(5, -4)]) of(s).field.kind[h] = 2;
    const who = teamOf(s); who[1].hp = 2; who[1].role = 'vanguard';
    q.actions = 0;
    const act = sensible(s);
    expect(act).toMatchObject({ a: 'move', who: p.id });
    expect(act.a === 'move' && steps(act.to, q.at)).toBe(1);
  });

  it('keeps watch with the vanguard when a warden is about to come round', () => {
    const s = bare('vanguard'), [p, ...rest] = ours(s), [a, ...others] = theirs(s);
    for (const q of rest) q.out = 'left';
    for (const t of others) t.out = 'ran';
    p.at = hexAt(0, 3); a.at = hexAt(0, -2);
    for (const h of [hexAt(0, 1), hexAt(0, 2), hexAt(-1, 2)]) of(s).field.kind[h] = 2;
    expect(sees(of(s).field, p.at, a.at)).toBe(false);
    expect(sensible(s)).toEqual({ a: 'watch', who: p.id });
  });

  it('takes the last one standing through the gate', () => {
    const s = bare('vanguard'), [p, ...rest] = ours(s);
    for (const q of rest) q.out = 'left';
    p.at = hexAt(0, 1); p.actions = 0;
    expect(sensible(s)).toEqual({ a: 'leave', who: p.id });
  });

  it('picks up whoever lies beside them, carries them to the gate and takes them through', () => {
    const s = bare('vanguard'), [p, q, ...rest] = ours(s);
    for (const r of rest) r.out = 'left';
    q.out = 'down'; q.actions = 0;
    p.at = hexAt(-2, 5); q.at = hexAt(-1, 5);
    expect(sensible(s)).toEqual({ a: 'lift', who: p.id, whom: q.id });
    expect(playBattle(s, sensible(s)).ok).toBe(true);
    const far = (h: number) => Math.min(...WAY_OUT.map(g => steps(h, g))), before = far(p.at), act = sensible(s);
    expect(act).toMatchObject({ a: 'move', who: p.id });
    expect(act.a === 'move' && far(act.to)).toBeLessThan(before);
    playOut(s);
    expect([p.out, q.out, s.field!.clash?.over ?? 'fled']).toEqual(['left', 'left', 'fled']);
  });

  it('walks to somebody who is down further away', () => {
    const s = bare('vanguard'), [p, q, ...rest] = ours(s);
    for (const r of rest) r.out = 'left';
    q.out = 'down'; q.actions = 0;
    p.at = hexAt(-4, 5); q.at = hexAt(2, 2);
    const act = sensible(s);
    expect(act.a === 'move' && steps(act.to, q.at)).toBeLessThan(steps(p.at, q.at));
  });

  it('goes back when the call blade can take 1 more and somebody is down', () => {
    const s = bare('vanguard'), [p, q, r, ...rest] = ours(s);
    for (const k of rest) k.out = 'left';
    r.out = 'down'; r.actions = 0;
    p.at = hexAt(-2, 5); r.at = hexAt(-1, 5); q.at = hexAt(0, 4);
    teamOf(s)[0].hp = 1;
    of(s).blade = 2;
    expect(sensible(s).a).not.toBe('lift');
    of(s).blade = 1;
    expect(sensible(s)).toEqual({ a: 'lift', who: p.id, whom: r.id });
    expect(playBattle(s, sensible(s)).ok).toBe(true);
    expect(sensible(s).a).not.toBe('drop');
  });

  it('puts a friend down and fights when more lie there than can be carried', () => {
    const s = bare('vanguard'), [p, q, r, ...rest] = ours(s);
    for (const k of rest) k.out = 'left';
    for (const k of [q, r]) { k.out = 'down'; k.actions = 0; }
    p.at = hexAt(-2, 5); q.at = hexAt(-1, 5); r.at = hexAt(0, 4);
    expect(sensible(s).a).not.toBe('lift');
    expect(playBattle(s, { a: 'lift', who: p.id, whom: q.id }).ok).toBe(true);
    expect(sensible(s)).toEqual({ a: 'drop', who: p.id });
    expect(playBattle(s, sensible(s)).ok).toBe(true);
    expect(['lift', 'drop', 'leave']).not.toContain(sensible(s).a);
  });

  it('sends a pulse for three wardens in reach, not for two', () => {
    const s = bare('vanguard'), [p, ...rest] = ours(s), [a, b, c, ...others] = theirs(s);
    for (const q of rest) q.out = 'left';
    for (const t of others) t.out = 'ran';
    teamOf(s)[0].role = 'listener';
    p.at = hexAt(0, 3); a.at = hexAt(0, 1); b.at = hexAt(1, 1); c.at = hexAt(-5, 0);
    expect(sensible(s).a).not.toBe('pulse');
    c.at = hexAt(-1, 2);
    expect(sensible(s)).toEqual({ a: 'pulse', who: p.id });
  });

  it('opens a channel when their resolve is 4, not when it is 5', () => {
    const s = bare('vanguard'), [p, ...rest] = ours(s), [a, ...others] = theirs(s);
    for (const q of rest) q.out = 'left';
    for (const t of others) t.out = 'ran';
    teamOf(s)[0].role = 'advocate';
    for (const c of teamOf(s)) c.skill.accord = 6;
    p.at = hexAt(0, 3); a.at = hexAt(0, 1);
    of(s).resolve = 5;
    expect(sensible(s).a).not.toBe('talk');
    of(s).resolve = 4;
    expect(sensible(s)).toEqual({ a: 'talk', who: p.id, at: a.id });
  });
});

describe('a battle that is led', () => {
  const DANGERS_MEASURED = [1, 2, 3, 4];
  let rows: Row[] = [];
  beforeAll(() => { rows = Array.from({ length: 120 }, (_, i) => measure(i + 1, DANGERS_MEASURED)).flat(); }, 6 * CAMPAIGN_LIMIT);

  for (const danger of DANGERS_MEASURED) it(`is about as long, as hard and as dear as it should be at danger ${danger}`, () => {
    const there = rows.filter(r => r.danger === danger), avg = (v: (r: Row) => number) => there.reduce((n, r) => n + v(r), 0) / there.length;
    const percent = (v: (k: Fought) => boolean) => 100 * avg(r => Number(v(r.led)));
    const turns = there.map(r => r.led.turns).sort((a, b) => a - b), at = (part: number) => turns[Math.floor(part * (turns.length - 1))];
    const within = (value: number, least: number, most: number, what: string) => { expect(value, what).toBeGreaterThanOrEqual(least); expect(value, what).toBeLessThanOrEqual(most); };
    within(percent(k => k.how === 'won' || k.how === 'talked'), 88, 100, 'won');
    within(at(0.5), 4, 8, 'turns, median');
    within(at(0.1), 3, 12, 'turns, one in ten is shorter');
    within(100 * avg(r => r.led.hits) / avg(r => r.led.shots), 40, 65, 'our shots that hit');
    within(avg(r => r.led.wounds) - avg(r => r.quick.wounds), 0, 1.4, 'wounds more than in the quick fight');
    within(percent(k => k.blade), 3, 42, 'the blade broken');
    for (const role of new Set(there.flatMap(r => r.roles))) {
      const has = there.filter(r => r.roles.includes(role));
      within(has.filter(r => r.led.used.includes(role)).length / has.length, 0.1, 1, role);
    }
  });
});
