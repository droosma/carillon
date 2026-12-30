// The powers and the small cultures: opinions, deeds, treaties, and what they do with their week.
import { BAL } from '../content/balance.ts';
import { DEEDS, MINORS, POWERS, TREATIES } from '../content/powers.ts';
import { gap } from './hex.ts';
import { claim } from './map.ts';
import { cost, sum, shared } from './mods.ts';
import { dislikes } from './purpose.ts';
import { chance, pick, weighted } from './rng.ts';
import { note } from './text.ts';
import { now, span, weeks } from './time.ts';
import type { MinorDef, PowerDef, TreatyDef } from './defs.ts';
import type { Change, Deed, Fx, GameState, MinorId, PowerId, Reply, Target, TreatyId } from './types.ts';

export const powerIds = Object.keys(POWERS) as PowerId[], minorIds = Object.keys(MINORS) as MinorId[];
const lim = (n: number, a = -100, b = 100) => Math.max(a, Math.min(b, Math.round(n)));
export interface Line { text: string; v: number }
/** Everything behind a power's opinion, biggest first. */
export function ledger(s: GameState, id: PowerId): Line[] {
  const p = s.powers[id], def = POWERS[id] as PowerDef, out: Line[] = [{ text: 'First impressions', v: def.start }, ...p.opinions.map(o => ({ text: o.text, v: o.v }))], loud = Math.round((def.noise * s.echo) / 100); if (loud) out.push({ text: loud < 0 ? 'They can hear our gate' : 'They like hearing our gate', v: loud });
  for (const t of p.treaties) if (TREATIES[t].needs > 0) out.push({ text: `${TREATIES[t].name}`, v: BAL.powers.treatyWarmth }); const trade = dislikes(s, id); if (trade) out.push({ text: 'Your trading place', v: -trade });
  return out.filter(l => l.v).sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
}
export const opinion = (s: GameState, id: PowerId): number => lim(ledger(s, id).reduce((n, l) => n + l.v, 0));
export type Stance = 'hostile' | 'wary' | 'neutral' | 'friendly' | 'allied';
export const stance = (s: GameState, id: PowerId): Stance => { const o = opinion(s, id); return s.powers[id].treaties.includes('defence') ? 'allied' : o <= -40 ? 'hostile' : o < -10 ? 'wary' : o < 25 ? 'neutral' : 'friendly'; };
/** Add a line to the ledger. The same reason twice adds up instead of repeating. */
export function say(s: GameState, id: PowerId, v: number, text: string, fades = false): void {
  if (v > 0) v = Math.round(v * (1 + sum(s, 'opinion', shared(s.crew.filter(c => c.state !== 'held'))) / 100)); const list = s.powers[id].opinions, same = list.find(o => o.text === text && o.fades === fades); if (same) { same.v = lim(same.v + v, -60, 60); same.week = s.week; } else list.push({ text, v, week: s.week, fades });
}
/** Word gets around. Every power we have met reacts according to taste. */
export function addDeed(s: GameState, deed: Deed): (Line & { id: PowerId })[] {
  const out: (Line & { id: PowerId })[] = []; for (const id of powerIds) { const v = (POWERS[id] as PowerDef).taste[deed]; if (!v || !s.powers[id].met) continue; say(s, id, v, DEEDS[deed], true); out.push({ id, v, text: DEEDS[deed] }); } return out;
}
export function meet(s: GameState, id: PowerId | MinorId): void { const p = id in s.powers ? s.powers[id as PowerId] : s.minors[id as MinorId]; if (p.met) return; p.met = true; note(s, `First contact with ${id in POWERS ? POWERS[id as PowerId].the : MINORS[id as MinorId].the}.`, 'power'); const w = id in s.minors ? s.worlds[s.minors[id as MinorId].world] : s.worlds[s.powers[id as PowerId].seat]; if (w && w.know === 0) w.know = 1; }
export function befriend(s: GameState, id: MinorId, steps: number): void { const m = s.minors[id]; if (!m.met) meet(s, id); m.steps = lim(m.steps + steps, -3, 6); if (!m.friend && m.steps >= BAL.powers.friendSteps && !m.lost) { m.friend = true; s.flags[`friend_${id}`] = s.stats.trips; note(s, `We have friends now: ${MINORS[id].the}.`, 'power'); } else if (m.friend && m.steps < 1) { m.friend = false; note(s, `We are no longer friends of ${MINORS[id].the}.`, 'power'); } }

// ---- what the player can do ----------------------------------------------------------------------------------
export function treatyReply(s: GameState, id: PowerId, t: TreatyId): Reply {
  const p = s.powers[id], d = TREATIES[t] as TreatyDef, name = POWERS[id].name; if (!p.met) return { ok: false, why: 'No contact yet.' }; if (p.treaties.includes(t)) return { ok: false, why: 'That is signed already.' }; if ((d.only && d.only !== id) || d.not?.includes(id)) return { ok: false, why: `${name} will never sign that.` };
  if (d.topic && !s.study.done.includes(d.topic)) return { ok: false, why: 'Needs more projects in Diplomacy.' }; if ((p.until.talk ?? 0) > now(s)) return { ok: false, why: `They have closed the channel. They will talk again in ${span(p.until.talk! - now(s))}.` }; if (opinion(s, id) < d.needs) return { ok: false, why: `They do not trust us enough yet (${opinion(s, id)} of ${d.needs}).` };
  if (s.res.influence < treatyCost(s, t).influence) return { ok: false, why: `Needs ${treatyCost(s, t).influence} Influence.` }; if (s.res.supply < treatyCost(s, t).supply) return { ok: false, why: `Needs ${treatyCost(s, t).supply} Supply.` }; return { ok: true };
}
export const treatyCost = (s: GameState, t: TreatyId): { influence: number; supply: number } => { const d = TREATIES[t] as TreatyDef; return { influence: cost(s, 'treaty', d.influence), supply: (d.supply ?? 0) + (d.only === 'escheat' ? Math.round(s.week * BAL.powers.stayPerWeek) : 0) }; };
/** Signs it. Returns effects to carry out. */
export function sign(s: GameState, id: PowerId, t: TreatyId): readonly Fx[] {
  const d = TREATIES[t] as TreatyDef, c = treatyCost(s, t), p = s.powers[id]; s.res.influence -= c.influence; s.res.supply -= c.supply; p.treaties.push(t); if (d.weeks) p.until[t] = now(s) + weeks(d.weeks); note(s, `Signed: ${d.name} with ${POWERS[id].the}.`, 'power'); s.mandate = lim(s.mandate + BAL.mandate.treaty, 0);
  for (const o of powerIds) if (o !== id && s.powers[o].met && (s.powers[o].rival[id] ?? 0) >= 50) say(s, o, -BAL.powers.rivalSting, `Dealing with ${POWERS[id].the}`); return d.sign ?? [];
}
export function breakTreaty(s: GameState, id: PowerId, t: TreatyId): void { const p = s.powers[id]; p.treaties = p.treaties.filter(k => k !== t); delete p.until[t]; say(s, id, -BAL.powers.breakSting, `You broke the ${TREATIES[t].name.toLowerCase()}`); p.until.talk = now(s) + weeks(BAL.powers.sulk); note(s, `Broke the ${TREATIES[t].name.toLowerCase()} with ${POWERS[id].the}.`, 'power'); }
export function giftReply(s: GameState, id: PowerId): Reply { return !s.powers[id].met ? { ok: false, why: 'No contact yet.' } : (s.powers[id].until.aid ?? 0) > now(s) ? { ok: false, why: `Another gift this soon would look like fear. Wait ${span(s.powers[id].until.aid! - now(s))}.` } : s.res.supply < BAL.powers.gift ? { ok: false, why: `Needs ${BAL.powers.gift} Supply.` } : { ok: true }; }
export function gift(s: GameState, id: PowerId): void { s.res.supply -= BAL.powers.gift; say(s, id, (POWERS[id] as PowerDef).gift, 'You sent supplies'); s.powers[id].until.aid = now(s) + weeks(BAL.powers.giftRest); }

// ---- what they do ------------------------------------------------------------------------------------------------
type Say = (text: string, tone: Change['tone'], kind: string, more?: { call?: boolean; to?: Target }) => void;
/** Treaties that have run their time. Looked at every second. */
export function lapse(s: GameState, tell: Say): boolean {
  let any = false, at = now(s);
  for (const id of powerIds) { const p = s.powers[id]; for (const t of p.treaties) if (p.until[t] !== undefined && p.until[t]! <= at) { p.treaties = p.treaties.filter(k => k !== t); delete p.until[t]; any = true; if (p.met) tell(`${TREATIES[t].name} with ${POWERS[id].the} has expired`, 'bad', id, { to: { to: 'power', power: id } }); } }
  return any;
}
/** Once a week each power has its day: old words fade, treaties are thought over, borders move. */
export function powerDay(s: GameState, id: PowerId, tell: Say): void {
  const p = s.powers[id], def = POWERS[id] as PowerDef;
  if (s.week % 2) for (const o of p.opinions) if (o.fades && o.v) o.v -= Math.sign(o.v);
  p.opinions = p.opinions.filter(o => o.v);
  for (const t of [...p.treaties]) if (TREATIES[t].needs > 0 && opinion(s, id) < TREATIES[t].needs - 25) { p.treaties = p.treaties.filter(k => k !== t); delete p.until[t]; p.until.talk = now(s) + weeks(3); tell(`${POWERS[id].name} withdrew from the ${TREATIES[t].name.toLowerCase()}`, 'bad', id, { call: true, to: { to: 'power', power: id } }); }
  p.strength = lim(p.strength + (chance(s, 40) ? 1 : 0), 0, 100);
  const held = s.worlds.filter(w => w.owner === id && !w.silent).length; if (!held || held >= BAL.powers.mostTiles[id === 'escheat' ? 1 : 0] || !chance(s, def.grows)) return;
  const w = claim(s, id); if (!w) return; const m = w.minor as MinorId | '';
  if (m) { s.minors[m].lost = true; s.minors[m].friend = false; if (s.minors[m].met) tell(`${POWERS[id].name} took ${w.name} from ${MINORS[m].the}`, 'bad', id); note(s, `${MINORS[m].name} fell to ${POWERS[id].the}.`, 'power'); }
  else if (p.met && w.know >= 1) tell(`${POWERS[id].name} claimed ${w.know >= 2 ? w.name : 'a system we know only as a signal'}`, id === 'escheat' ? 'bad' : 'plain', id);
}
/** Now and then one of them takes a system from another. */
export function quarrel(s: GameState, tell: Say): void {
  if (!chance(s, BAL.powers.quarrel)) return; const a = pick(s, powerIds), b = weighted(s, powerIds.filter(k => k !== a), k => s.powers[a].rival[k] ?? 0); if (!b) return;
  const mine = s.worlds.filter(w => w.owner === a), t = s.worlds.filter(w => w.owner === b && w.feature !== 'seat' && !w.silent).find(w => mine.some(m => gap(m, w) === 1));
  if (t && chance(s, 50 + (s.powers[a].strength - s.powers[b].strength) / 2)) { t.owner = a; if (s.powers[a].met || s.powers[b].met) tell(`${POWERS[a].name} took ${t.know >= 2 ? t.name : 'a border system'} from ${POWERS[b].the}`, 'plain', a); }
}
/** Hands in the room: everyone who would stand up and be counted. */
export function votes(s: GameState): { total: number; from: { name: string; n: number }[] } {
  // a world that was a friend when it went quiet keeps its hand: the Longtow bring it in writing
  const from: { name: string; n: number }[] = []; for (const id of powerIds) if (id !== 'escheat' && s.powers[id].met && opinion(s, id) >= BAL.finale.voteAt) from.push({ name: POWERS[id].name, n: 1 }); for (const id of minorIds) if (s.minors[id].friend && !s.minors[id].lost) from.push({ name: MINORS[id].name, n: 1 });
  if (s.choices.runaways === 'seated') from.push({ name: 'The Custodians', n: 1 }, { name: 'The two hundred and twelve', n: 1 }); if (s.flags.i_decide) from.push({ name: 'You, for everybody', n: 3 }); return { total: from.reduce((n, f) => n + f.n, 0), from };
}
export const giftOf = (id: MinorId): string => (MINORS[id] as MinorDef).gift;
