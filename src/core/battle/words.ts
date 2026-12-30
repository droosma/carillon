// What the envoy and the medic add: talking to a warden, and surgery on the field. docs/BATTLES.md, "What the roles add".
import { BAL } from '../../content/balance.ts';
import { TACTICS } from '../../content/foes.ts';
import type { RoleId } from '../ids.ts';
import { rollBand, type Odds } from '../checks.ts';
import { tacticOdds } from '../clash.ts';
import { stageOf } from '../field.ts';
import { byId, gainXp, payTrade, practises, strain, surgery } from '../people.ts';
import type { Band, Battle, Fighter, GameState, Reply } from '../types.ts';
import type { BattleEvent, Played } from './battle.ts';
import { steps } from './field.ts';
import { ready } from './ready.ts';
import { shake, standing } from './shots.ts';
import { sees } from './sight.ts';

export type Word = 'talk' | 'patch';

const TACTIC = { talk: 'parley', patch: 'patch' } as const;
const NOT_THEIRS: Record<Word, string> = { talk: 'Only an envoy can open a channel.', patch: 'Only a medic can do surgery.' };
export const TALK: Record<Band, number> = { triumph: 4, success: 2, setback: 1, failure: 0 };
export const NERVES: Record<Band, number> = { triumph: 0, success: 0, setback: 1, failure: 1 };
export const HEALS: Record<Band, number> = { triumph: 2, success: 1, setback: 1, failure: 0 };

const no = (why: string): Reply => ({ ok: false, why });

const hears = (b: Battle, p: Fighter, t: Fighter): string => {
  if (steps(p.at, t.at) > BAL.battle.reach.talk) return 'They are too far away.';
  return sees(b.field, p.at, t.at) ? '' : 'Something tall is in the way.';
};

const treats = (s: GameState, p: Fighter, q: Fighter): string => {
  if (q === p || steps(p.at, q.at) > 1) return 'They are not next to them.';
  const c = byId(s, q.id)!;
  return c.hp < c.maxHp ? '' : 'They are not wounded.';
};

/** The check for an action of a role, with every reason: for the screen, before it is chosen. */
export function check(s: GameState, act: Word, who: string): Odds | { why: string } {
  const c = s.field?.clash, b = c?.battle; if (!c || !b || c.over) return { why: 'There is no battle.' };
  const p = ready(b, who); if (typeof p === 'string') return { why: p };
  const role: RoleId = TACTICS[TACTIC[act]].role!; if (!practises(s, byId(s, p.id)!, role)) return { why: NOT_THEIRS[act] };
  if (act === 'talk' && !b.who.some(t => t.side === 'theirs' && !t.out && !hears(b, p, t))) return { why: 'Nobody who could listen is near enough and in sight.' };
  if (act === 'patch') {
    if (c.used.includes('patch')) return { why: 'Once per battle.' };
    if (p.carries) return { why: 'Their hands are full.' };
    if (!standing(b).some(q => !treats(s, p, q))) return { why: 'Nobody next to them is wounded.' };
  }
  const st = stageOf(s), team = st.team.filter(m => !b.who.find(q => q.id === m.id)?.out);
  return tacticOdds(s, c, { ...st, team }, TACTIC[act]).find(o => o.lead.id === p.id)!;
}

/** One action of one of ours, and the die. */
function attempt(s: GameState, p: Fighter, o: Odds, act: Word): Band {
  p.actions--;
  payTrade(s, o.lead, TACTICS[TACTIC[act]].role!);
  const { band } = rollBand(s, o);
  if (!p.learned) { p.learned = true; gainXp(s, o.lead, BAL.xp.lead); }
  return band;
}

export function talk(s: GameState, who: string, at: string): Played {
  const o = check(s, 'talk', who); if ('why' in o) return no(o.why);
  const c = s.field!.clash!, b = c.battle!, p = b.who.find(q => q.id === who)!;
  const t = b.who.find(q => q.id === at && q.side === 'theirs' && !q.out); if (!t) return no('There is nobody to talk to.');
  const why = hears(b, p, t); if (why) return no(why);

  const band = attempt(s, p, o, 'talk');
  (t.heard ??= []).push(p.id);
  strain(o.lead, NERVES[band]);
  const events: BattleEvent[] = [{ e: 'talk', who, at, band }, ...shake(c, b, TALK[band], 'talked')];
  return { ok: true, events };
}

export function patch(s: GameState, who: string, whom: string): Played {
  const o = check(s, 'patch', who); if ('why' in o) return no(o.why);
  const c = s.field!.clash!, b = c.battle!, p = b.who.find(q => q.id === who)!;
  const q = standing(b).find(k => k.id === whom); if (!q) return no('There is nobody on their feet to treat.');
  const why = treats(s, p, q); if (why) return no(why);

  const band = attempt(s, p, o, 'patch');
  c.used.push('patch');
  surgery(s, byId(s, q.id)!, HEALS[band]);
  return { ok: true, events: [{ e: 'patch', who, whom, band }] };
}

/** Their turn begins: what was said to them in ours now counts. */
export function settle(b: Battle): void {
  for (const p of b.who) {
    delete p.spares; delete p.held;
    if (p.heard) p.spares = p.heard;
    delete p.heard;
  }
}

/** A warden who has somebody else in sight before an action keeps to that: it cannot step out of their sight to be alone with the envoy. */
export function weigh(b: Battle, p: Fighter): void {
  if (p.spares && standing(b).some(q => !p.spares!.includes(q.id) && sees(b.field, p.at, q.at))) p.held = true;
}

/** Whom of ours this warden would shoot at from a hexagon: not an envoy they listened to, unless there is nobody else. */
export function marked(b: Battle, from: number, p?: Fighter): Fighter[] {
  const seen = standing(b).filter(q => sees(b.field, from, q.at)), others = seen.filter(q => !p?.spares?.includes(q.id));
  return others.length || p?.held && standing(b).some(q => !p.spares?.includes(q.id)) ? others : seen;
}
