// The simple player for our side: it finishes every battle, the same way every time, and does nothing foolish.
import { describe, expect, it } from 'vitest';
import { moves, playBattle } from '../src/core/battle/battle.ts';
import { HEXES, hexAt, steps } from '../src/core/battle/field.ts';
import { playOut, sensible } from '../src/core/battle/player.ts';
import { aim } from '../src/core/battle/shots.ts';
import { cover, sees } from '../src/core/battle/sight.ts';
import { teamOf } from '../src/core/field.ts';
import { newGame, run } from '../src/core/game.ts';
import type { Battle, GameState } from '../src/core/types.ts';
import { facing } from '../tools/arena.ts';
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

  it('takes the last one standing through the gate', () => {
    const s = bare('vanguard'), [p, ...rest] = ours(s);
    for (const q of rest) q.out = 'left';
    p.at = hexAt(0, 1); p.actions = 0;
    expect(sensible(s)).toEqual({ a: 'leave', who: p.id });
  });
});
