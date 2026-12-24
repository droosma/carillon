// Adds up everything that changes a number: research, rooms and their neighbours, relics, friends, treaties, kits, perks, traits.
import { groundMods } from './ground.ts';
import { MINORS, TREATIES, POWERS } from '../content/powers.ts';
import { ROOMS } from '../content/rooms.ts';
import { TOPICS } from '../content/topics.ts';
import { KITS, RELICS } from '../content/gear.ts';
import { PERKS, TRAITS } from '../content/crew.ts';
import { BAL } from '../content/balance.ts';
import { LASTING } from '../content/story.ts';
import type { Approach, Crew, GameState, KitId, LastingId, MinorId, Mod, ModKey, PowerId, Res, RoomId, Skill, Tag } from './types.ts';
import type { LastingDef, MinorDef, PerkDef, RelicDef, RoomDef, TopicDef, TraitDef, TreatyDef, KitDef } from './defs.ts';

export interface Source { label: string; mods: readonly Mod[]; /** Only counts when this person leads the check. */ who?: string }
export interface Part { label: string; v: number }

/** Room slots: 0-5 touch the gate, 6-17 are the outer ring. */
export const SLOT_NEIGHBOURS: number[][] = (() => {
  const inner = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]], outer: number[][] = [], dirs = inner;
  for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) if (Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) === 2) outer.push([q, r]);
  outer.sort((a, b) => Math.atan2(a[1] * 1.5, a[0] + a[1] / 2) - Math.atan2(b[1] * 1.5, b[0] + b[1] / 2)); inner.sort((a, b) => Math.atan2(a[1] * 1.5, a[0] + a[1] / 2) - Math.atan2(b[1] * 1.5, b[0] + b[1] / 2));
  const all = [...inner, ...outer]; return all.map(([q, r]) => dirs.map(([a, b]) => all.findIndex(c => c[0] === q + a && c[1] === r + b)).filter(i => i >= 0));
})();
export const SLOT_PLACE: [number, number][] = (() => { const c: [number, number][] = []; for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) { const d = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)); if (d) c.push([q, r]); } const a = (p: [number, number]) => Math.atan2(p[1] * 1.5, p[0] + p[1] / 2), d = (p: [number, number]) => Math.max(Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[0] + p[1])); return c.sort((x, y) => d(x) - d(y) || a(x) - a(y)); })();

export const working = (s: GameState, id: RoomId): boolean => s.rooms.some(r => r?.id === id && !r.left && !r.broken);
/** What a room gives in a given slot, neighbours included. */
export function roomMods(s: GameState, slot: number, id: RoomId): Source[] {
  const def: RoomDef = ROOMS[id], out: Source[] = [{ label: def.name, mods: def.mods }];
  for (const b of def.beside ?? []) if (b.room === 'gate' ? slot < 6 : SLOT_NEIGHBOURS[slot].some(n => { const r = s.rooms[n]; return r?.id === b.room && !r.left && !r.broken; })) out.push({ label: `${def.name} beside ${b.room === 'gate' ? 'the gate' : ROOMS[b.room].name}`, mods: b.mods });
  return out;
}
/** Everything that applies to the whole programme. */
export function common(s: GameState): Source[] {
  const out: Source[] = s.study.done.map(t => ({ label: TOPICS[t].name, mods: (TOPICS[t] as TopicDef).mods ?? [] }));
  s.rooms.forEach((r, i) => { if (r && !r.left && !r.broken) out.push(...roomMods(s, i, r.id)); });
  for (const r of s.relics) if (r.state === 'kept') out.push({ label: RELICS[r.id].name, mods: (RELICS[r.id] as RelicDef).mods });
  for (const [id, m] of Object.entries(s.minors) as [MinorId, GameState['minors'][MinorId]][]) if (m.friend && !m.lost) out.push({ label: MINORS[id].name, mods: (MINORS[id] as MinorDef).mods });
  for (const id of Object.keys(s.lasting) as LastingId[]) out.push({ label: LASTING[id].name, mods: (LASTING[id] as LastingDef).mods });
  for (const [id, p] of Object.entries(s.powers) as [PowerId, GameState['powers'][PowerId]][]) for (const t of p.treaties) if (t !== 'trade' || s.lasting.trade_frozen === undefined) out.push({ label: `${(TREATIES[t] as TreatyDef).name}, ${POWERS[id].name}`, mods: (TREATIES[t] as TreatyDef).mods ?? [] });
  out.push(...groundMods(s)); return out;
}
export const person = (c: Crew): Source[] => [
  ...c.perks.map(p => ({ label: `${c.short}: ${PERKS[p].name}`, mods: (PERKS[p] as PerkDef).mods, who: (PERKS[p] as PerkDef).reach === 'self' ? c.id : undefined })),
  ...c.traits.map(t => ({ label: `${c.short}: ${TRAITS[t].name}`, mods: (TRAITS[t] as TraitDef).mods, who: c.id })),
];
/** Only what counts for this person alone. */
export const own = (c: Crew): Source[] => person(c).filter(p => p.who);
/** What the people who are standing do for everyone with them. */
export const shared = (team: readonly Crew[]): Source[] => team.filter(c => c.hp > 0 && c.state !== 'dead' && c.state !== 'missing').flatMap(person).filter(p => !p.who);
export const carried = (kits: readonly KitId[], approach?: Approach): Source[] => [...kits.map(k => ({ label: KITS[k].name, mods: (KITS[k] as KitDef).mods })), ...(approach ? [{ label: BAL.approach[approach].name, mods: BAL.approach[approach].mods }] : [])];

const total = (list: Source[], test: (m: Mod) => boolean, lead?: string): number => { let n = 0; for (const s of list) if (!s.who || s.who === lead) for (const m of s.mods) if (test(m)) n += m.v; return n; };
/** Sum of one plain modifier across the programme, plus anything extra (a team, its kits). */
export const sum = (s: GameState, on: ModKey, extra: Source[] = []): number => total([...common(s), ...extra.map(e => ({ ...e, who: undefined }))], m => m.on === on);
export const income = (s: GameState, res: Res): number => total(common(s), m => m.on === 'income' && m.res === res);
export const cost = (s: GameState, what: 'room' | 'station' | 'trip' | 'recruit' | 'treaty', base: number): number => Math.max(0, Math.round(base * (1 + total(common(s), m => m.on === 'cost' && m.what === what) / 100)));
/** A person's own bonus to one of their skills. */
export function skillMod(c: Crew, skill: Skill): number {
  let n = 0; for (const p of c.perks) for (const m of PERKS[p].mods) if (m.on === 'skill' && m.skill === skill) n += m.v;
  for (const t of c.traits) for (const m of TRAITS[t].mods) if (m.on === 'skill' && m.skill === skill) n += m.v; return n;
}
/** Labelled bonuses that apply to one check, biggest first. Same-label parts are merged. */
export function checkParts(list: Source[], skill: Skill, tags: readonly Tag[], lead: string): Part[] {
  const by = new Map<string, number>();
  for (const s of list) if (!s.who || s.who === lead) for (const m of s.mods) if (m.on === 'check' && (!m.skill || m.skill === skill) && (!m.tag || tags.includes(m.tag))) by.set(s.label, (by.get(s.label) ?? 0) + m.v);
  return [...by].filter(([, v]) => v).map(([label, v]) => ({ label, v })).sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
}
