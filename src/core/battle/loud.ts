// What the engineer and signals add: a charge and a resonance pulse. No dice, and both are loud. docs/BATTLES.md, "What the roles add".
import { BAL } from '../../content/balance.ts';
import { TACTICS } from '../../content/foes.ts';
import { byId, payTrade, practises } from '../people.ts';
import type { Battle, Change, Clash, Fighter, GameState, Reply } from '../types.ts';
import type { BattleEvent, Played } from './battle.ts';
import { GATE, HEXES, next, steps } from './field.ts';
import { ready } from './ready.ts';
import { fall, harm, shake, standing } from './shots.ts';

const LOUD = ['charge', 'tone'] as const;
type Loud = (typeof LOUD)[number];
const NOT_THEIRS: Record<Loud, string> = { charge: 'Only an engineer can set a charge.', tone: 'Only signals can send a pulse.' };

const no = (why: string): Reply => ({ ok: false, why });

/** Who does it, or why they cannot. */
function able(s: GameState, c: Clash, who: string, what: Loud): Fighter | string {
  const p = ready(c.battle!, who); if (typeof p === 'string') return p;
  if (!practises(s, byId(s, p.id)!, TACTICS[what].role!)) return NOT_THEIRS[what];
  return c.used.includes(what) ? 'Once per battle.' : p;
}

/** The line for each of the two that has been used. */
export const noise = (c: Clash): Change[] => LOUD.filter(k => c.used.includes(k)).map(() => ({ text: `Echo +${BAL.clash.noise}`, tone: 'bad', kind: 'echo' }));

function spend(s: GameState, c: Clash, p: Fighter, what: Loud): void {
  p.actions--; c.used.push(what); payTrade(s, byId(s, p.id)!, TACTICS[what].role!);
  s.echo = Math.min(100, s.echo + BAL.clash.noise);
}

const within = (b: Battle, to: number): { hurt: Fighter[]; gone: number[] } => ({
  hurt: b.who.filter(p => !p.out && steps(p.at, to) <= 1),
  gone: [to, ...next(to)].filter(i => i >= 0 && b.field.kind[i] !== 0 && i !== b.field.blade && !GATE.includes(i)),
});

/** Who would be hit, and what would be gone: for the screen, before it is chosen. */
export function blast(s: GameState, to: number): { hurt: string[]; gone: number[] } {
  const b = s.field?.clash?.battle; if (!b || !HEXES[to]) return { hurt: [], gone: [] };
  const { hurt, gone } = within(b, to);
  return { hurt: hurt.map(p => p.id), gone };
}

export function charge(s: GameState, who: string, to: number): Played {
  const c = s.field!.clash!, b = c.battle!, p = able(s, c, who, 'charge'); if (typeof p === 'string') return no(p);
  if (p.carries) return no('Their hands are full.');
  if (!HEXES[to]) return no('There is no such place.');
  if (steps(p.at, to) > BAL.battle.reach.charge) return no('That is too far away.');
  spend(s, c, p, 'charge');

  const { hurt, gone } = within(b, to), struck: string[] = [], suits: string[] = [], rallied: string[] = [], fallen: BattleEvent[] = [];
  for (const i of gone) b.field.kind[i] = 0;
  let loss = 0;
  for (const t of hurt) {
    if (t.side === 'ours') {
      const hit = harm(s, t); if (hit.suit) suits.push(t.id); if (hit.rally) rallied.push(t.id); if (!hit.hurt) continue;
      if (!byId(s, t.id)!.hp) fallen.push(...fall(b, t));
    } else {
      t.hp!--; loss++;
      if (!t.hp) { fallen.push(...fall(b, t)); loss += t.head ? 2 : 1; }
    }
    struck.push(t.id);
  }
  const events: BattleEvent[] = [{ e: 'charge', who, to, gone, hurt: struck, suits, ...(rallied.length && { rallied }) }, ...fallen];
  if (standing(b).length) events.push(...shake(c, b, loss));
  else { c.over = 'lost'; events.push({ e: 'over', how: c.over }); }
  return { ok: true, events };
}

export function pulse(s: GameState, who: string): Played {
  const c = s.field!.clash!, b = c.battle!, p = able(s, c, who, 'tone'); if (typeof p === 'string') return no(p);
  spend(s, c, p, 'tone');
  const hit = b.who.filter(t => t.side === 'theirs' && !t.out && steps(p.at, t.at) <= BAL.battle.reach.pulse);
  for (const t of hit) t.pinned = true;
  return { ok: true, events: [{ e: 'pulse', who, hit: hit.map(t => t.id) }, ...shake(c, b, 1)] };
}
