// The odds. One formula for every check in the game, and a breakdown the player can read.
import { BAL } from '../content/balance.ts';
import { carried, checkParts, common, person, skillMod, type Part, type Source } from './mods.ts';
import { d100 } from './rng.ts';
import type { Approach, Band, Check, Crew, GameState, Harm, KitId, Price, Skill, Tag } from './types.ts';

export interface CheckContext {
  /** Everything that applies programme-wide, if the caller already has it. */
  all?: Source[];
  par: number;
  /** Added difficulty of this particular moment. */
  pip?: number;
  kits?: KitId[]; approach?: Approach; lessons?: number;
  /** Somebody opened the way: a bonus for anyone but them. */
  edge?: string;
  also?: Part[];
  /** Where the two stand. The cap on help and hindrance does not cut these. */
  ground?: Part[];
}
export interface Odds { chance: number; /** Up to and including these rolls. */ triumph: number; setback: number; lead: Crew; score: number; need: number; parts: Part[] }

/** A person's skill right now, with perks and strain. */
export const skillOf = (c: Crew, k: Skill): number => Math.max(0, c.skill[k] + skillMod(c, k) - (c.strain >= BAL.strain.tired ? 1 : 0));
const sorted = (team: Crew[], k: Skill): { c: Crew; v: number }[] => team.map(c => ({ c, v: skillOf(c, k) })).sort((a, b) => b.v - a.v || (a.c.id < b.c.id ? -1 : 1));
export const ranked = (team: Crew[], k: Skill): Crew[] => sorted(team, k).map(o => o.c);
/** The leader counts in full, the best helper for half, the next for a quarter, the last for an eighth. */
export const weigh = (skills: number[]): number => skills.reduce((n, v, i) => n + v * (BAL.share[i] ?? 0), 0);
export const teamScore = (team: Crew[], k: Skill, lead?: Crew): number => {
  const order = sorted(team, k);
  if (lead) { const i = order.findIndex(o => o.c === lead); order.unshift(...order.splice(i, 1)); }
  return weigh(order.map(o => o.v));
};
export const bondKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** The odds with one particular person in front. */
export function oddsWith(s: GameState, team: Crew[], check: Check, ctx: CheckContext, lead: Crew, all: Source[]): Odds {
  const { skill, tags = [] } = check, score = teamScore(team, skill, lead), need = ctx.par + (ctx.pip ?? 0) + check.diff;
  const base: Part = { label: `Team skill ${fmt(score)} against ${fmt(need)}`, v: Math.round(BAL.perPoint * (score - need)) };
  const mods: Part[] = [...checkParts([...all, ...team.flatMap(person), ...carried(ctx.kits ?? [], ctx.approach)], skill, tags, lead.id), ...(ctx.also ?? [])];
  const friend = team.find(c => c.id === lead.friend && c.hp > 0); if (friend) mods.push({ label: `${friend.short} is there`, v: BAL.bond.v });
  if (ctx.edge && ctx.edge !== lead.id) mods.push({ label: 'The flank is open', v: BAL.clash.flank });
  const total = mods.reduce((n, p) => n + p.v, 0), over = total > BAL.mostMods ? BAL.mostMods - total : total < -BAL.mostMods ? -BAL.mostMods - total : 0; if (over) mods.push({ label: over < 0 ? 'More help than one person can use' : 'It cannot get any worse', v: over });
  mods.push(...(ctx.ground ?? []));
  if (lead.hp < lead.maxHp) mods.push({ label: `${lead.short} is wounded`, v: -BAL.perWound * (lead.maxHp - lead.hp) });
  if (tags.includes('stealth') && team.length > 2) mods.push({ label: `${team.length} people are harder to hide than two`, v: -BAL.perHead * (team.length - 2) });
  if (ctx.lessons) mods.push({ label: 'Lessons learned', v: Math.min(ctx.lessons * BAL.lesson, BAL.lessonMost) });
  if (BAL.difficulty[s.difficulty].odds) mods.push({ label: 'Difficulty setting', v: BAL.difficulty[s.difficulty].odds });
  const chance = Math.max(BAL.floor, Math.min(BAL.ceiling, Math.round(BAL.base + base.v + mods.reduce((n, p) => n + p.v, 0))));
  return { chance, triumph: Math.max(1, Math.round(chance * BAL.triumph)), setback: Math.round(chance + (100 - chance) * BAL.setback), lead, score, need, parts: [{ label: 'Even odds', v: BAL.base }, base, ...mods] };
}
/** Everyone who could lead this, best suggestion first. */
export function leads(s: GameState, team: Crew[], check: Check, ctx: CheckContext): Odds[] {
  const all = ctx.all ?? common(s), list = team.map(c => oddsWith(s, team, check, ctx, c, all)), best = Math.max(...list.map(o => o.chance));
  const rank = (o: Odds): number => o.chance + (check.lead && o.lead.role === check.lead && o.chance >= best - 5 ? 6 : 0) + o.lead.hp * 0.5 - o.lead.strain * 0.1;
  return list.sort((a, b) => rank(b) - rank(a) || (a.lead.id < b.lead.id ? -1 : 1));
}
export const odds = (s: GameState, team: Crew[], check: Check, ctx: CheckContext): Odds => leads(s, team, check, ctx)[0];

export function rollBand(s: GameState, o: Odds): { roll: number; band: Band } {
  const roll = d100(s), band: Band = roll <= o.triumph ? 'triumph' : roll <= o.chance ? 'success' : roll <= o.setback ? 'setback' : 'failure';
  s.stats.checks++; if (band === 'triumph' || band === 'success') { s.stats.good++; s.lessons = 0; } else { s.flags.not_good = (s.flags.not_good ?? 0) + 1; if (band === 'failure') s.lessons++; }
  return { roll, band };
}

// ---- what it costs when it goes wrong ------------------------------------------------------------------------
const PHYSICAL: Tag[] = ['combat', 'hazard', 'beast', 'climb', 'tech'];
export const harmOf = (c: Check): Harm => c.harm ?? (c.tags?.some(t => PHYSICAL.includes(t)) || c.skill === 'force' || c.skill === 'scout' || c.skill === 'craft' ? 'normal' : 'light');
export const priceOf = (c: Check): Price => c.price ?? (c.tags?.includes('stealth') ? 'echo' : harmOf(c) === 'strain' || harmOf(c) === 'none' || c.skill === 'lore' || c.skill === 'accord' ? 'strain' : 'wound');
export interface Harmed { lead: number; other: number; down: boolean }
/** Wounds for a failure, given how deep in they are. */
export function harmAt(peril: number, harm: Harm): Harmed {
  const last = BAL.harm.length - 1; if (harm === 'none' || harm === 'strain') return BAL.harm[0]; if (harm === 'grave') return BAL.harm[last];
  const p = Math.max(1, Math.min(last, peril)), steps = [0, 1, 3, 5, 6], at = steps.findLastIndex(k => k <= p), to = Math.max(0, Math.min(steps.length - 1, at + (harm === 'light' ? -1 : harm === 'heavy' ? 1 : 0)));
  return BAL.harm[harm === 'normal' ? p : steps[to]];
}
/** The same in words, with a name in it. */
export function harmText(h: Harmed, lead: Crew, getsUp = false): string {
  if (h.down || (h.lead && lead.hp <= h.lead)) return getsUp ? `${lead.short} falls, and gets up again` : `${lead.short} goes down`;
  if (!h.lead) return `${lead.short} is shaken`;
  return `${lead.short} takes ${h.lead === 1 ? 'a wound' : `${h.lead} wounds`}${h.other ? ', somebody else one' : ''}`;
}
const fmt = (n: number): string => (Math.round(n * 2) / 2).toString();
