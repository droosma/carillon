// Crew: wounds, strain, growth, friendship, loss and recruiting.
import { BAL } from '../content/balance.ts';
import { CREW, PERKS, ROLES, TRAITS } from '../content/crew.ts';
import { FAMILY, GIVEN, LOOKS, ORIGINS } from '../content/names.ts';
import { bondKey } from './checks.ts';
import { own, person, shared, sum, type Source } from './mods.ts';
import { chance, d100, pick, roll, weighted } from './rng.ts';
import { note } from './text.ts';
import { weeks } from './time.ts';
import type { CrewDef, PerkDef } from './defs.ts';
import type { Change, Crew, CrewId, GameState, PerkId, RoleId, Skill, TraitId } from './types.ts';

export const byId = (s: GameState, id: string): Crew | undefined => s.crew.find(c => c.id === id);
/** The dike-reeve. Not part of the crew: she never goes through the gate, and she is always there to say it when nobody else can. */
export const GRIET: Crew = { id: 'griet', name: 'Colonel Haverkamp', short: 'Haverkamp', role: 'advocate', they: 'she', age: 60, from: 'Carillon Base', bio: 'Deputy director. Thirty years underground on half a budget, and she has never raised her voice. She has never gone through the gate, and nobody has dared to ask why.', look: { skin: '#d9a78a', hair: '#b9b5ad', coat: '#2f3f52', trim: '#c98f5a', head: 1, style: 3, extra: '' }, skill: { force: 2, scout: 2, craft: 3, lore: 4, accord: 6 }, xp: 0, level: 1, perks: [], traits: [], choose: [], hp: 3, maxHp: 3, strain: 0, state: 'ready', left: 0, trips: 0, friend: '' };
export const alive = (s: GameState): Crew[] => s.crew.filter(c => c.state !== 'dead');
export const here = (s: GameState): Crew[] => s.crew.filter(c => c.state !== 'dead' && c.state !== 'missing' && c.state !== 'held');
export const ready = (s: GameState): Crew[] => s.crew.filter(c => c.state === 'ready');
/** Ready, and not worn out. */
export const willing = (s: GameState): Crew[] => ready(s).filter(c => c.strain < BAL.strain.max);
export const able = (team: Crew[]): Crew[] => team.filter(c => c.hp > 0 && c.state !== 'dead' && c.state !== 'missing');
export const rosterCap = (s: GameState): number => BAL.roster + sum(s, 'roster');
export const teamCap = (s: GameState): number => BAL.team + sum(s, 'team');
export const kitSlots = (s: GameState): number => BAL.kits + sum(s, 'kits');
const bad = (text: string, kind = 'crew'): Change => ({ text, tone: 'bad', kind }), good = (text: string, kind = 'crew'): Change => ({ text, tone: 'good', kind });

export function fromDef(id: string, d: CrewDef): Crew {
  const c: Crew = { id, name: d.name, short: d.short, role: d.role, they: d.they, age: d.age, from: d.from, bio: d.bio, look: { ...d.look }, skill: { ...d.skill }, xp: 0, level: 1, perks: [], traits: [...d.traits], choose: [], hp: BAL.health, maxHp: BAL.health, strain: 0, state: 'ready', left: 0, trips: 0, friend: '' };
  return c;
}
export const named = (id: CrewId): Crew => fromDef(id, CREW[id] as CrewDef);

/** A new face from Earth. Leans towards roles the station is short of. */
export function recruitFromEarth(s: GameState): Crew {
  const count = (r: RoleId) => here(s).filter(c => c.role === r).length + s.candidates.filter(c => c.role === r).length * 1.5, role = weighted(s, Object.keys(ROLES) as RoleId[], r => 1 / (1 + count(r) * count(r)))!, def = ROLES[role];
  const taken = new Set([...s.crew, ...s.candidates].map(c => c.short)); let origin = pick(s, ORIGINS), given = pick(s, GIVEN[origin.names]), guard = 0; while (taken.has(given.name) && guard++ < 40) { origin = pick(s, ORIGINS); given = pick(s, GIVEN[origin.names]); }
  const skill = { ...def.start }; for (const k of Object.keys(skill) as Skill[]) if (k !== def.main) skill[k] = Math.max(0, skill[k] + (chance(s, 25) ? 1 : 0) - (chance(s, 25) ? 1 : 0));
  const traits = Object.keys(TRAITS) as TraitId[], earth = traits.filter(t => !['grieving', 'scarred', 'haunted'].includes(t)), first = pick(s, earth), second = chance(s, 40) ? pick(s, earth.filter(t => t !== first && TRAITS[t].good !== TRAITS[first].good)) : null, look = LOOKS(origin.names, () => { const v = roll(s, 0, 9999); return v / 10000; });
  const c = fromDef(`r${s.nextRecruit++}`, { name: `${given.name} ${pick(s, FAMILY[origin.names])}`, short: given.name, role, they: given.they, age: roll(s, 24, 57), from: origin.place, bio: pick(s, origin.lines[role]), skill, traits: second ? [first, second] : [first], look, start: false });
  // later recruits have done something like this before, so one death does not start a slide
  const level = 1 + BAL.recruit.levels.filter(w => s.week > w).length; if (level > 1) { c.xp = BAL.levels[level - 2]; levelUp(c); }
  return c;
}
export function join(s: GameState, c: Crew): void { s.crew.push(c); note(s, `${c.name} joined Carillon.`, 'crew'); }

/** Whether they can do in a fight what this role does: by their own trade, or by their second one, once a mission. */
export const practises = (s: GameState, c: Crew, role: RoleId): boolean => c.role === role || (c.trade === role && !(s.raid ?? s.field)?.traded?.includes(c.id));
/** Using the second trade costs, and is used up. Nothing happens for somebody whose own trade it is. */
export function payTrade(s: GameState, c: Crew, role: RoleId): Change[] {
  const at = s.raid ?? s.field; if (c.role === role || !at) return []; (at.traded ??= []).push(c.id); strain(c, BAL.training.price); return [bad(`${c.short} is not used to that, and it takes it out of them`, 'strain')];
}
/** Wound someone. Armour may stop each hit. At zero they are down: whether they live is settled when somebody gets them home. */
export function wound(s: GameState, c: Crew, hits: number, extra: Source[] = []): Change[] {
  if (c.hp <= 0 || !hits) return [];
  const guard = Math.min(BAL.armourMost, sum(s, 'armour', [...own(c), ...extra])) + BAL.difficulty[s.difficulty].armour; let taken = 0;
  for (let i = 0; i < hits; i++) if (!chance(s, guard)) taken++; if (!taken) return [good(`The armour takes it. ${c.short} is unhurt`, 'armour')];
  c.hp = Math.max(0, c.hp - taken);
  if (!c.hp && rally(s, c)) return [bad(`${c.short} goes down, and gets up again (${c.hp} of ${c.maxHp})`, 'wound')]; return [bad(c.hp > 0 ? `${c.short} is wounded (${c.hp} of ${c.maxHp})` : `${c.short} is down`, c.hp > 0 ? 'wound' : 'down')];
}
export const rallies = (s: GameState, c: Crew): boolean => !!s.field?.team.includes(c.id) && !s.raid && !s.field.rallied?.includes(c.id) && !!sum(s, 'rally');
function rally(s: GameState, c: Crew): boolean {
  const f = s.field; if (!f || !rallies(s, c)) return false;
  (f.rallied ??= []).push(c.id); c.hp = Math.min(c.maxHp, sum(s, 'rally')); return true;
}
export function surgery(s: GameState, c: Crew, n: number): void {
  if (!n) return; heal(c, n); const f = s.field; if (!f?.team.includes(c.id) || s.raid || f.aided || c.hp >= c.maxHp) return; const more = sum(s, 'surgery'); if (more) { heal(c, more); f.aided = true; }
}
export interface Peril { danger: number; team: Crew[]; extra?: Source[]; /** Times the team has pressed on since. */ pressed?: number }
/** Chance to live through going down, line by line. */
export function surviveParts(s: GameState, c: Crew, p: Peril): { chance: number; parts: { label: string; v: number }[] } {
  const B = BAL.survive, up = p.team.filter(m => m !== c && m.hp > 0), parts = [{ label: 'Carried out in time', v: B.base }]; const add = (label: string, v: number) => { if (v) parts.push({ label, v }); };
  add(`Danger ${p.danger}`, -B.perDanger * Math.max(0, p.danger - 1)); if (up.some(m => m.role === 'medic')) add('A medic is still standing', B.medic); add('Research, rooms and gear', sum(s, 'survive', [...own(c), ...shared(p.team), ...(p.extra ?? [])]));
  add('The team went deeper', -B.pressed * (p.pressed ?? 0)); if (!up.length) add('Nobody left to carry them', -B.allDown); add('Difficulty setting', BAL.difficulty[s.difficulty].survive); return { chance: clamp(parts.reduce((n, q) => n + q.v, 0), B.least, B.most), parts };
}
/** They are home, or they are not. */
export function settleDown(s: GameState, c: Crew, p: Peril, where: string): { alive: boolean; changes: Change[] } {
  const odds = surviveParts(s, c, p).chance, r = d100(s); if (r <= odds) return { alive: true, changes: [bad(`${c.short} lives (needed ${odds} or less, rolled ${r})`, 'down')] };
  return { alive: false, changes: [bad(`${c.short} is dead (needed ${odds} or less, rolled ${r})`, 'death'), ...die(s, c, where)] };
}

export function die(s: GameState, c: Crew, where: string, how = 'killed'): Change[] {
  c.state = 'dead'; c.hp = 0; c.left = 0; c.lost = { week: s.week, world: where, how }; s.stats.lost++; const m = Math.round(BAL.mandate.death * (s.rooms.some(r => r?.id === 'loft' && !r.left && !r.broken) ? 0.5 : 1)); s.mandate = clamp(s.mandate + m); note(s, `${c.name} was ${how} at ${where}.`, 'crew');
  const out: Change[] = [bad(`Mandate ${m}`, 'mandate')];
  for (const o of here(s)) if (o.friend === c.id) { o.friend = ''; strain(o, 2); if (!o.traits.includes('grieving')) o.traits.push('grieving'); out.push(bad(`${o.short} is grieving`)); }
  return out;
}
export function strain(c: Crew, n: number): void { c.strain = Math.max(0, Math.min(BAL.strain.max, c.strain + n)); }
export function heal(c: Crew, n: number): void { if (c.state !== 'dead') c.hp = Math.min(c.maxHp, c.hp + n); }

/** Seconds in bed for someone in this shape. */
export const bedTime = (s: GameState, c: Crew): number => (c.hp >= c.maxHp ? 0 : Math.ceil(weeks(Math.max(1, (c.maxHp - c.hp) * Math.max(1, BAL.weeksPerWound - sum(s, 'bed')) - sum(s, 'heal'))) * (1 - sum(s, 'recovery') / 100)));

export function gainXp(s: GameState, c: Crew, n: number): boolean { c.xp = Math.round((c.xp + n * (1 + sum(s, 'xp', person(c)) / 100)) * 10) / 10; return levelUp(c); }
/** Every level makes them a little better at everything. */
function levelUp(c: Crew): boolean {
  let up = false; while (c.level < BAL.levels.length + 1 && c.xp >= BAL.levels[c.level - 1]) { c.level++; up = true; for (const k of Object.keys(c.skill) as Skill[]) c.skill[k] = Math.min(10, c.skill[k] + 1); if (c.level >= 2 && c.level <= 4) c.choose.push(c.level); } return up;
}
export const perkChoices = (c: Crew): PerkId[] => (c.choose.length ? (Object.entries(PERKS) as [PerkId, PerkDef][]).filter(([, p]) => p.role === c.role && p.tier === c.choose[0]).map(([id]) => id) : []);
export function takePerk(s: GameState, c: Crew, id: PerkId): boolean {
  if (!perkChoices(c).includes(id)) return false; c.perks.push(id); c.choose.shift();
  const more = (PERKS[id] as PerkDef).mods.find(m => m.on === 'health'); if (more) { c.maxHp += more.v; c.hp += more.v; } void s; return true;
}
/** After a trip together. Everybody has one person they look out for, once they have been through enough. */
export function bondAll(s: GameState, team: Crew[]): Change[] {
  const t = team.filter(c => c.state !== 'dead' && c.state !== 'missing');
  for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) { const k = bondKey(t[i].id, t[j].id); s.bonds[k] = (s.bonds[k] ?? 0) + 1; } return pairUp(s, t);
}
export function pairUp(s: GameState, t: Crew[]): Change[] {
  const out: Change[] = [], pairs: { a: Crew; b: Crew; n: number }[] = []; for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) { const n = s.bonds[bondKey(t[i].id, t[j].id)] ?? 0; if (n >= BAL.bond.trips) pairs.push({ a: t[i], b: t[j], n }); }
  for (const { a, b } of pairs.sort((x, y) => y.n - x.n)) if (!a.friend && !b.friend) { a.friend = b.id; b.friend = a.id; out.push(good(`${a.short} and ${b.short} would go back for each other now`, 'bond')); } return out;
}
/** Grief takes longer than a week, but not much longer. */
export function mourn(s: GameState): Change[] {
  const out: Change[] = [];
  for (const c of here(s)) if (c.traits.includes('grieving') && chance(s, 25)) { c.traits = c.traits.filter(t => t !== 'grieving'); out.push(good(`${c.short} is sleeping again`)); }
  return out;
}
export const clamp = (n: number, a = 0, b = 100): number => Math.max(a, Math.min(b, Math.round(n)));
