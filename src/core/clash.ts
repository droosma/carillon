// Fights: one tactic a round, odds and stakes on the table, over in four rounds. Used on far worlds and for raids on the station.
import { BAL } from '../content/balance.ts';
import { BLADE_BROKEN } from './battle/gate.ts';
import { FOES, TACTICS } from '../content/foes.ts';
import { harmText, leads, ranked, rollBand, type Odds } from './checks.ts';
import { apply, gear, type FxContext } from './fx.ts';
import { sum, type Part, type Source } from './mods.ts';
import { able, gainXp, payTrade, practises, strain, surgery, rallies, wound } from './people.ts';
import { pick } from './rng.ts';
import { fill } from './text.ts';
import { parOf, type Stage } from './scene.ts';
import type { FoeDef, TacticDef } from './defs.ts';
import type { Band, Change, Clash, Crew, FoeId, GameState, TacticId } from './types.ts';

/** What a round takes from the call blade, under every tactic that leaves it open. */
export const BLADE_HARM = { setback: 1, failure: 2 };
export const tacticIds = Object.keys(TACTICS) as TacticId[];
const foe = (id: FoeId): FoeDef => FOES[id], tactic = (id: TacticId): TacticDef => TACTICS[id];
export interface ClashOptions { danger: number; stage?: number; raid?: boolean; /** Part of a story scene: how loud we are has nothing to do with it. */ story?: boolean; strength?: number; resolve?: number; win?: string; lose?: string; pay?: number; /** How much the call blade takes. 0: it is out of this. */ blade?: number }
export function newClash(s: GameState, id: FoeId, o: ClashOptions): Clash {
  const f = foe(id), [more, better] = BAL.clash.kinds[f.kind], full = Math.max(1, BAL.clash.resolve[o.danger - 1] + more + (o.resolve ?? 0) + (o.raid ? (o.story ? BAL.raid.storyResolve : BAL.raid.resolve[s.season - 1]) : 0)); s.seen[`foe_${id}`] = s.week;
  return { foe: id, resolve: full, full, strength: better + (f.mindless ? BAL.clash.mindless : 0) + (o.strength ?? 0) + (o.raid ? (o.story ? BAL.raid.story[s.season - 1] : BAL.raid.strength[s.season - 1] + Math.max(0, Math.floor((s.echo - BAL.raid.from) / BAL.raid.perStrength))) : 0), round: 1, rounds: o.raid ? BAL.clash.raidRounds : BAL.clash.rounds, used: [], edge: '', shield: false, harm: o.danger + (o.stage ?? 1) - 1 >= BAL.clash.heavyFrom ? 2 : 1, pay: o.pay ?? 1, place: o.raid ? 'station' : 'field', over: '', last: null, win: o.win ?? '', lose: o.lose ?? '', ...(f.blade && o.blade ? { blade: o.blade } : {}) };
}
export interface TacticView {
  id: TacticId; name: string; text: string; odds: Odds;
  /** Everyone who could lead it, best first. */ who: Odds[];
  hits: number; open: boolean; why: string;
  /** What failing costs, in words, for whoever leads. */ fails: (lead: Crew) => string;
}
type FightStage = Stage & { team: Crew[] };
/** Wounds if this goes wrong: the leader, and somebody else. */
export const costs = (c: Clash, t: TacticDef): { lead: number; other: number } => (t.risk === 'none' || t.risk === 'strain' ? { lead: 0, other: 0 } : { lead: c.shield ? 0 : c.harm, other: t.risk === 'two' ? 1 : 0 });
/** The odds of a tactic with each of those who could lead it, best first. */
export function tacticOdds(s: GameState, c: Clash, st: FightStage, id: TacticId): Odds[] {
  const t = tactic(id), diff = t.diff + (id === 'patch' || id === 'fallback' ? 0 : c.strength) + (id === 'parley' ? BAL.clash.talk * Math.max(0, c.resolve - 1) : 0);
  return leads(s, able(st.team), { skill: t.skill, diff, tags: [...t.tags, ...foe(c.foe).tags.filter(k => k !== 'combat')] }, { par: parOf(s, st), pip: st.pip, kits: st.kits, approach: st.approach, lessons: s.lessons, edge: c.edge, also: defence(s, c) }).filter(o => !t.role || practises(s, o.lead, t.role)).sort((a, b) => Number(a.lead.role !== t.role && !!t.role) - Number(b.lead.role !== t.role && !!t.role));
}
export function tacticViews(s: GameState, c: Clash, st: FightStage): TacticView[] {
  const team = able(st.team), f = foe(c.foe), out: TacticView[] = []; if (!team.length) return out;
  for (const id of tacticIds) {
    const t = tactic(id); if (t.place && t.place !== c.place) continue; const may = t.role ? team.filter(p => practises(s, p, t.role!)) : team; if (!may.length) continue;
    const spent = !!t.once && c.used.includes(id), deaf = id === 'parley' && f.mindless, whole = id === 'patch' && !team.some(p => p.hp < p.maxHp);
    const who = tacticOdds(s, c, st, id), k = costs(c, t);
    const fails = (lead: Crew): string => (id === 'parley' ? 'They press harder' : id === 'patch' ? 'The wound stays open' : id === 'fallback' ? `Half of it is left behind, and ${harmText({ lead: k.lead, other: 0, down: false }, lead, rallies(s, lead))}` : t.risk === 'strain' ? `${lead.short} is shaken` : c.shield ? `${lead.short} is safe this round${k.other ? '. Somebody else takes a wound' : ''}` : harmText({ ...k, down: false }, lead, rallies(s, lead)));
    out.push({ id, name: t.name, text: t.text, odds: who[0], who, hits: t.hits, fails, open: !spent && !deaf && !whole, why: spent ? 'Once per fight' : deaf ? 'Nothing there to talk to' : whole ? 'Nobody is wounded' : '' });
  }
  return out;
}
const defence = (s: GameState, c: Clash): Part[] => { const v = c.place === 'station' ? sum(s, 'defence') : 0; return v ? [{ label: 'Base defences', v }] : []; };

export interface RoundResult { changes: Change[]; band: Band }
export function fight(s: GameState, c: Clash, id: TacticId, st: FightStage, x: FxContext, leadId?: string, /** The views of this very moment, if the caller has them already. */ views = tacticViews(s, c, st)): { ok: true; r: RoundResult } | { ok: false; why: string } {
  const v = views.find(t => t.id === id); if (!v) return { ok: false, why: 'Nobody here can do that.' }; if (!v.open) return { ok: false, why: v.why };
  const o = leadId ? v.who.find(k => k.lead.id === leadId) : v.odds; if (!o) return { ok: false, why: 'They cannot lead that.' };
  const t = tactic(id), { roll, band } = rollBand(s, o), won = band === 'triumph' || band === 'success', part = band === 'setback', lead = o.lead, changes: Change[] = [], extra: Source[] = gear(x), safe = c.shield, k = costs(c, t);
  const say = (text: string, tone: Change['tone'], kind = 'clash') => changes.push({ text, tone, kind }), other = () => ranked(able(st.team), 'force').find(p => p !== lead), nerve = () => { strain(lead, 1); say(`${lead.short} is shaken`, 'bad', 'strain'); };
  if (t.once) c.used.push(id); c.edge = ''; c.shield = false; x.lead = lead; if (t.role) changes.push(...payTrade(s, lead, t.role)); if (gainXp(s, lead, BAL.xp.lead)) say(`${lead.short} has learned something new`, 'good', 'level');
  const hit = (n: number) => { c.resolve = Math.max(0, c.resolve - n); say(n > 1 ? `They lose ${n} resolve` : 'They lose 1 resolve', 'good'); };
  if (t.once && (id === 'charge' || id === 'tone')) { s.echo = Math.min(100, s.echo + BAL.clash.noise); say(`Echo +${BAL.clash.noise}`, 'bad', 'echo'); }
  if (id === 'fallback') { c.over = band === 'failure' ? 'driven' : 'fled'; if (band === 'failure') changes.push(...wound(s, lead, k.lead, extra)); }
  else if (id === 'parley') { if (won) c.over = 'talked'; else if (part) { hit(1); nerve(); } else { c.strength++; say('They press harder', 'bad'); nerve(); } }
  else if (id === 'patch') { const p = able(st.team).filter(q => q.hp < q.maxHp).sort((a, b) => a.hp - b.hp)[0]; if ((won || part) && p) { surgery(s, p, band === 'triumph' ? 2 : 1); say(`${p.short} is patched up`, 'good', 'heal'); } else say('The wound stays open', 'plain'); }
  else if (won || part) {
    hit(t.hits + (band === 'triumph' ? 1 : 0)); if (part) { if (t.risk === 'strain') nerve(); else if (id !== 'hold') { if (safe) say(`${lead.short} would have been hurt`, 'good', 'armour'); else changes.push(...wound(s, lead, 1, extra)); } }
    if (id === 'flank') { c.edge = lead.id; say(`The flank is open. Whoever leads next: +${BAL.clash.flank}`, 'good'); } if (id === 'tone') { c.shield = true; say('The field holds. Whoever leads next cannot be hurt', 'good'); }
  } else { if (t.risk === 'strain') nerve(); else { strain(lead, BAL.strain.failure); if (safe) say(`${lead.short} would have been hurt`, 'good', 'armour'); changes.push(...wound(s, lead, k.lead, extra)); const p = k.other ? other() : undefined; if (p) changes.push(...wound(s, p, k.other, extra)); } }
  c.round++; if (!c.over && c.place === 'field' && !able(st.team).length) c.over = 'lost'; // far from home, beating them is no use if nobody can walk
  if (!c.over && c.resolve <= 0) c.over = 'won'; if (!c.over && !able(st.team).length) c.over = 'lost'; if (!c.over && c.round > c.rounds) c.over = 'driven';
  if (id !== 'hold' && (part || band === 'failure')) hitBlade(c, part ? BLADE_HARM.setback : BLADE_HARM.failure, changes); if (c.over === 'driven' || c.over === 'lost') hitBlade(c, c.blade ?? 0, changes);
  const line = pick(s, won || part ? t.good : t.bad); c.last = { tactic: id, band, chance: o.chance, roll, lead: lead.id, text: fill(line, { lead }), lines: [line], who: { lead: lead.id }, changes };
  return { ok: true, r: { changes, band } };
}
/** The call blade takes so much, and breaks when it can take no more. */
export function hitBlade(c: Clash, n: number, changes: Change[]): void {
  if (!c.blade) return; c.blade = Math.max(0, c.blade - n); changes.push({ text: c.blade ? 'The call blade is hit' : BLADE_BROKEN, tone: 'bad', kind: 'blade' });
}
/** What a beaten enemy leaves behind. Nothing, if you talked them round: they still need it. */
export const spoils = (s: GameState, c: Clash, x: FxContext): Change[] => (c.over === 'won' ? apply(s, foe(c.foe).spoils, { ...x, times: c.pay }) : []);
export const closing = (c: Clash): string => { const f = foe(c.foe); return c.over === 'won' ? f.broken : c.over === 'talked' ? f.talked ?? f.broken : c.over === 'lost' || c.over === 'driven' ? f.routed : ''; };

/** Chance to win a fight with sensible play. A quick stand-in for the real thing, close enough to plan by. */
export function forecast(s: GameState, c: Clash, st: FightStage, runs = 300): number {
  const list = tacticViews(s, c, st).filter(t => t.open && t.hits > 0); if (!list.length) return 0; const guard = Math.max(0, Math.min(BAL.armourMost, sum(s, 'armour'))) / 100, tmp = { rng: (s.rng ^ 0x5bd1e995) | 0 }, start = able(st.team).reduce((n, p) => n + p.hp, 0);
  const value = (t: TacticView) => (t.odds.chance / 100) * t.hits - (1 - t.odds.chance / 100) * (costs(c, tactic(t.id)).lead + costs(c, tactic(t.id)).other) * 0.35, best = [...list].sort((a, b) => value(b) - value(a)), second = (k: TacticView): boolean => !!tactic(k.id).role && k.odds.lead.role !== tactic(k.id).role; let won = 0;
  for (let i = 0; i < runs; i++) {
    let hp = start, left = c.resolve; const used = new Set<string>();
    for (let round = c.round; round <= c.rounds && left > 0 && hp > 0; round++) {
      const t = best.find(k => !((tactic(k.id).once || second(k)) && used.has(k.id))); if (!t) break; used.add(t.id); const p = Math.max(BAL.floor, t.odds.chance - (start - hp) * 3), r = 1 + Math.floor(rand(tmp) * 100), k = costs(c, tactic(t.id));
      if (r <= p / 6) left -= t.hits + 1; else if (r <= p) left -= t.hits; else if (r <= p + (100 - p) * BAL.setback) { left -= t.hits; if (t.id !== 'hold' && rand(tmp) >= guard) hp--; } else for (let q = 0; q < k.lead + k.other; q++) if (rand(tmp) >= guard) hp--;
    }
    if (left <= 0) won++;
  }
  return Math.round((100 * won) / runs);
}
const rand = (s: { rng: number }): number => { s.rng = (s.rng + 0x6d2b79f5) | 0; let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
