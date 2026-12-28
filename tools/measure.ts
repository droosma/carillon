// One battle of a team of a real campaign, led on the ground and as today's quick fight. For tools/battles.ts and the test of the balance.
import { BAL } from '../src/content/balance.ts';
import { TACTICS } from '../src/content/foes.ts';
import { sensibleTactic } from '../src/core/battle/auto.ts';
import { playOut } from '../src/core/battle/player.ts';
import { stageOf, teamOf } from '../src/core/field.ts';
import { run } from '../src/core/game.ts';
import type { RoleId } from '../src/core/ids.ts';
import type { Clash, GameState, TacticId } from '../src/core/types.ts';
import { facing } from './arena.ts';
import { play } from './bot.ts';

export const WEEKS = [3, 10, 18, 28];

export interface Fought { how: Clash['over']; turns: number; wounds: number; down: number; blade: boolean; shots: number; hits: number; theirShots: number; theirHits: number; suits: number; used: RoleId[] }
export interface Row { danger: number; roles: RoleId[]; led: Fought; quick: Fought }

const outcome = (s: GameState, turns: number): Fought => {
  const c = s.field!.clash!, team = teamOf(s);
  return { how: c.over, turns, wounds: team.reduce((n, p) => n + p.maxHp - p.hp, 0), down: team.filter(p => p.hp <= 0).length, blade: c.blade === 0, shots: 0, hits: 0, theirShots: 0, theirHits: 0, suits: 0, used: [] };
};

export function led(from: GameState): Fought {
  const s = structuredClone(from), r = run(s, { do: 'lead' }); if (!r.ok) throw new Error(r.why);
  const role = (id: string) => s.crew.find(c => c.id === id)?.role, used = new Set<RoleId>(); let shots = 0, hits = 0, theirShots = 0, theirHits = 0, suits = 0;
  playOut(s, (_, events) => {
    for (const e of events) {
      if (e.e === 'shot') { const hit = e.band === 'success' || e.band === 'triumph'; if (role(e.who)) { shots++; if (hit) hits++; } else { theirShots++; if (hit) theirHits++; } }
      if (e.e === 'shot' && e.suit) suits++;
      if (e.e === 'charge') suits += e.suits.length;
      if (e.e === 'watch' && role(e.who) === 'vanguard') used.add('vanguard');
      if (e.e === 'move' && role(e.who) === 'pathfinder' && e.path.length - 1 > BAL.battle.move) used.add('pathfinder');
      if (e.e === 'charge' || e.e === 'pulse' || e.e === 'patch' || e.e === 'talk') used.add(role(e.who)!);
    }
  });
  return { ...outcome(s, s.field!.clash!.battle!.turn), shots, hits, theirShots, theirHits, suits, used: [...used] };
}

function quick(from: GameState): Fought {
  const s = structuredClone(from), used = new Set<RoleId>(); let rounds = 0;
  while (!s.field!.clash!.over) {
    const tactic: TacticId = sensibleTactic(s, s.field!.clash!, stageOf(s)), r = run(s, { do: 'field_fight', tactic }); if (!r.ok) throw new Error(r.why);
    const role = TACTICS[tactic].role; if (role) used.add(role); rounds++;
  }
  return { ...outcome(s, rounds), used: [...used] };
}

function campaign(seed: number, weeks: number[]): GameState[] {
  const at: GameState[] = [], last = Math.max(...weeks);
  const end = play(seed, 'steady', 'standard', { step: g => { for (const w of weeks) if (!at[w] && g.week > w) at[w] = structuredClone(g); } }, last);
  return weeks.map(w => at[w] ?? end);
}

/** A campaign of this seed, and in it a battle of each of these dangers. */
export function measure(seed: number, dangers: number[]): Row[] {
  const games = campaign(seed, dangers.map(d => WEEKS[d - 1]));
  return dangers.map((danger, i) => {
    const s = facing(games[i], danger, seed);
    return { danger, roles: [...new Set(teamOf(s).map(c => c.role))], led: led(s), quick: quick(s) };
  });
}
