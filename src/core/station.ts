// Low Station: rooms, research, relics, recruits, repairs and way stations.
import { BAL } from '../content/balance.ts';
import { KITS, RELICS } from '../content/gear.ts';
import { MINORS, POWERS } from '../content/powers.ts';
import { ROOMS } from '../content/rooms.ts';
import { TOPICS } from '../content/topics.ts';
import type { KitDef, RelicDef, RoomDef, TopicDef } from './defs.ts';
import { gain } from './fx.ts';
import { biomeIds, findings } from './life.ts';
import { cost, roomMods, sum, working } from './mods.ts';
import { byId, clamp, here, join, rosterCap } from './people.ts';
import { befriend, say, stance } from './powers.ts';
import { topicCost } from './labour.ts';
import { note, plural } from './text.ts';
import { now, span, WEEK, weeks } from './time.ts';
import type { Crew, GameState, KitId, MinorId, PowerId, RelicId, Reply, Res, RoomId, TopicId, World } from './types.ts';

const no = (why: string): Reply => ({ ok: false, why }), yes: Reply = { ok: true };
/** The rooms of Carillon Base. What can only stand at Antiphon is not among them: every list, hint and advice starts here. */
export const roomIds = (Object.keys(ROOMS) as RoomId[]).filter(id => (ROOMS[id] as RoomDef).at !== 'far');
export const topicIds = Object.keys(TOPICS) as TopicId[];
export const outerOpen = (s: GameState): boolean => s.study.done.includes('drainage');
export const roomCost = (s: GameState, id: RoomId): [Res, number][] => (Object.entries((ROOMS[id] as RoomDef).cost) as [Res, number][]).map(([k, n]) => [k, k === 'supply' ? cost(s, 'room', n) : n]);
export function buildReply(s: GameState, slot: number, id: RoomId): Reply {
  const d = ROOMS[id] as RoomDef; if (d.at === 'far') return no('That cannot be built here.'); if (s.rooms[slot]) return no('That space is taken.'); if (slot >= 6 && !outerOpen(s)) return no('The outer ring has no power. Reactor Restart would open it.'); if (d.topic && !s.study.done.includes(d.topic)) return no(`Needs ${TOPICS[d.topic].name}.`);
  if (s.rooms.filter(r => r?.id === id).length >= (d.max ?? 1)) return no('One is enough.'); if (s.rooms.filter(r => r && r.left > 0).length >= BAL.build.crews) return no('The construction crew is busy.'); for (const [k, n] of roomCost(s, id)) if (s.res[k] < n) return no(`Needs ${n} ${k === 'supply' ? 'Supply' : 'Alloy'}.`); return yes;
}
export function build(s: GameState, slot: number, id: RoomId): Reply { const r = buildReply(s, slot, id); if (!r.ok) return r; for (const [k, n] of roomCost(s, id)) s.res[k] -= n; s.rooms[slot] = { id, left: weeks((ROOMS[id] as RoomDef).weeks), broken: 0 }; s.flags.housed = 1; note(s, `Construction started: ${ROOMS[id].name}.`, 'base'); return yes; }
/** Move a room, or swap two. Cheap on purpose: nobody can plan a ring they have not seen yet. */
export function moveRoom(s: GameState, from: number, to: number): Reply { if (!s.rooms[from] || from === to) return no('Nothing to move.'); if (to >= 6 && !outerOpen(s)) return no('The outer ring has no power.'); if (s.res.supply < BAL.build.move) return no(`Needs ${BAL.build.move} Supply.`); s.res.supply -= BAL.build.move; [s.rooms[from], s.rooms[to]] = [s.rooms[to], s.rooms[from]]; return yes; }
/** Neighbour bonuses this room would get in this slot, for showing while placing. */
export function fit(s: GameState, slot: number, id: RoomId): string[] { const got = new Set(roomMods(s, slot, id).map(m => m.mods)); return (ROOMS[id].beside ?? []).filter(b => got.has(b.mods)).map(b => b.text); }
/** Clear a room out and get half the Supply back. */
export function clearRoom(s: GameState, slot: number): Reply { const r = s.rooms[slot]; if (!r) return no('Nothing to strip out.'); s.res.supply += Math.floor((ROOMS[r.id].cost.supply ?? 0) / 2); s.rooms[slot] = null; note(s, `Stripped out: ${ROOMS[r.id].name}.`, 'base'); return yes; }
export function repair(s: GameState): Reply { if (s.wall >= 100) return no('Integrity is at its maximum.'); if (repairWait(s) > 0) return no(`The repair crews have done all they can. They can start again in ${span(repairWait(s))}.`); const n = Math.min(BAL.build.repairMost, 100 - s.wall), price = Math.ceil(n / BAL.build.repairPer); if (s.res.supply < price) return no(`Needs ${price} Supply.`); s.res.supply -= price; s.wall = clamp(s.wall + n); s.flags.repaired = now(s) + 1; return yes; }
/** Seconds until the repair crews can be sent out again. */
export const repairWait = (s: GameState): number => (s.flags.repaired ? Math.max(0, s.flags.repaired - 1 + WEEK - now(s)) : 0);
export const repairPrice = (s: GameState): { points: number; price: number } => { const n = Math.min(BAL.build.repairMost, 100 - s.wall); return { points: n, price: Math.ceil(n / BAL.build.repairPer) }; };

// ---- research ------------------------------------------------------------------------------------------------
/** The last of each branch has to wait until the silence has begun: before that nobody knows what they are for. */
export const tooSoon = (s: GameState, id: TopicId): boolean => (TOPICS[id] as TopicDef).tier === 4 && s.season < 3;
const STEPS = ['', 'seen', 'understood', 'known'];
const missing = (s: GameState, id: TopicId): { step: 1 | 2 | 3; kinds: number; have: number }[] => ((TOPICS[id] as TopicDef).life ?? []).map(n => ({ ...n, have: biomeIds.filter(b => findings(s, b).step >= n.step).length })).filter(n => n.have < n.kinds);
/** Short enough for the small box of a project. How well we have to know them stands in `findingsShort`. */
export const findingsBrief = (s: GameState, id: TopicId): string => (findingsShort(s, id) ? `lacks ${plural(Math.max(...missing(s, id).map(n => n.kinds - n.have)), 'kind')}` : '');
export function findingsShort(s: GameState, id: TopicId): string {
  const d = TOPICS[id] as TopicDef; if (!d.life) return '';
  if (s.study.points[id] || (d.friend && s.powers[d.friend].met && ['friendly', 'allied'].includes(stance(s, d.friend)))) return '';
  const short = missing(s, id).map(n => `Needs life of ${n.kinds === 1 ? '1 kind of planet' : `${n.kinds} kinds of planets`} ${STEPS[n.step]}: ${n.have} so far.`);
  return short.length && d.friend ? [...short, `Or ${POWERS[d.friend].the} could share it, as a friend.`].join(' ') : short.join(' ');
}
export const topicOpen = (s: GameState, id: TopicId): boolean => !s.study.done.includes(id) && !tooSoon(s, id) && (TOPICS[id] as TopicDef).after.every(t => s.study.done.includes(t)) && !findingsShort(s, id);
export function study(s: GameState, id: TopicId): Reply { if (!topicOpen(s, id)) return no(s.study.done.includes(id) ? 'We know that already.' : (TOPICS[id] as TopicDef).after.every(t => s.study.done.includes(t)) ? (tooSoon(s, id) ? 'We know too little for this. That changes when the Silence comes.' : findingsShort(s, id)) : `First: ${(TOPICS[id] as TopicDef).after.filter(t => !s.study.done.includes(t)).map(t => TOPICS[t].name).join(', ')}.`); s.study.current = id; return yes; }
export { topicCost };
// ---- relics and kits ---------------------------------------------------------------------------------------
export const relicSlots = (s: GameState): number => BAL.relicSlots + sum(s, 'relics');
export function relicReply(s: GameState, id: RelicId, what: 'study' | 'keep' | 'return'): Reply {
  const r = s.relics.find(k => k.id === id), d = RELICS[id] as RelicDef; if (!r || r.state !== 'new' && !(r.state === 'kept' && what !== 'keep')) return no('That has been decided.'); if (what === 'keep' && s.relics.filter(k => k.state === 'kept').length >= relicSlots(s)) return no(`Safe storage for ${relicSlots(s)}. Study one or give one back first.`);
  if (what === 'return') { if (!d.belongs) return no('Nobody we know has a claim to it.'); if (!(d.belongs in s.powers ? s.powers[d.belongs as PowerId].met : s.minors[d.belongs as MinorId].met)) return no('We have not met its owners yet.'); } return yes;
}
export function relic(s: GameState, id: RelicId, what: 'study' | 'keep' | 'return'): Reply {
  const ok = relicReply(s, id, what); if (!ok.ok) return ok; const r = s.relics.find(k => k.id === id)!, d = RELICS[id] as RelicDef;
  if (what === 'study') { r.state = 'studied'; if (s.study.current) s.study.points[s.study.current] = (s.study.points[s.study.current] ?? 0) + d.study; else gain(s, 'insight', d.study); if (d.belongs && d.belongs in s.powers && s.powers[d.belongs as PowerId].met) say(s, d.belongs as PowerId, -BAL.powers.relicKept, `You took something of theirs apart: ${d.name}`); }
  if (what === 'keep') { r.state = 'kept'; if (d.belongs && d.belongs in s.powers && s.powers[d.belongs as PowerId].met) say(s, d.belongs as PowerId, -BAL.powers.relicKept, `You keep something of theirs: ${d.name}`); }
  if (what === 'return') { r.state = 'returned'; if (d.belongs! in s.powers) say(s, d.belongs as PowerId, BAL.powers.relicReturned, `You gave it back: ${d.name}`); else befriend(s, d.belongs as MinorId, 2); s.res.influence += BAL.powers.relicInfluence; note(s, `${d.name}: returned to ${d.belongs! in POWERS ? POWERS[d.belongs as PowerId].the : MINORS[d.belongs as MinorId].the}.`, 'power'); } return yes;
}
export const craftable = (s: GameState): KitId[] => (working(s, 'workshop') ? (Object.keys(KITS) as KitId[]).filter(k => (KITS[k] as KitDef).from === 'workshop' && !s.kits.includes(k)) : []);
export function craft(s: GameState, id: KitId): Reply { if (!craftable(s).includes(id)) return no('The Engineering bay cannot make that.'); const c = (KITS[id] as KitDef).cost ?? 10; if (s.res.supply < c) return no(`Needs ${c} Supply.`); s.res.supply -= c; s.kits.push(id); return yes; }

// ---- people -------------------------------------------------------------------------------------------------
export const recruitCost = (s: GameState): number => cost(s, 'recruit', BAL.recruit.influence);
export function recruit(s: GameState, id: string): Reply { const c = s.candidates.find(k => k.id === id); if (!c) return no('The file is closed. They are no longer available.'); if (here(s).length >= rosterCap(s)) return no(`Beds for ${rosterCap(s)}. Crew quarters would add more.`); if (s.res.influence < recruitCost(s)) return no(`Needs ${recruitCost(s)} Influence.`); if (s.res.supply < BAL.recruit.supply) return no(`Needs ${BAL.recruit.supply} Supply.`); s.res.influence -= recruitCost(s); s.res.supply -= BAL.recruit.supply; s.candidates = s.candidates.filter(k => k !== c); join(s, c); return yes; }
export function dismiss(s: GameState, id: string): Reply { const c = byId(s, id); if (!c || c.state === 'away' || c.state === 'posted' || c.state === 'missing' || c.state === 'dead') return no('They are not here.'); if (here(s).length <= 3) return no('We are too few already.'); s.crew = s.crew.filter(k => k !== c); note(s, `${c.name} left Carillon.`, 'crew'); return yes; }

// ---- way stations -------------------------------------------------------------------------------------------
const outposts = (s: GameState): number => s.worlds.filter(w => (w.station || w.building) && !w.silent).length;
export const firstOutpost = (s: GameState): boolean => !s.flags.outpost && !outposts(s);
export const stationCost = (s: GameState): number => cost(s, 'station', firstOutpost(s) ? BAL.station.first : BAL.station.supply + BAL.station.more * outposts(s));
export function stationReply(s: GameState, w: World, c?: Crew): Reply { if (w.kind !== 'world') return no('That is home.'); if (!s.study.done.includes('way_stations')) return no('Needs Outpost Modules.'); if (w.know < 3) return no('A team has to go there first.'); if (w.silent) return no('No answer from there. Not any more.'); if (w.station || w.building) return no('We have an outpost there already.'); if (w.owner && w.owner !== 'earth') return no(`That system belongs to ${POWERS[w.owner].the}.`); if (w.minor && !s.minors[w.minor].friend) return no('People live here. We need to be friends first.'); if (s.openings < 1) return no('The gate is still charging.'); if (s.res.supply < stationCost(s)) return no(`Needs ${stationCost(s)} Supply.`); if (c && c.state !== 'ready') return no(`${c.short} is not ready.`); return yes; }
export function buildStation(s: GameState, w: World, c: Crew): Reply { const r = stationReply(s, w, c); if (!r.ok) return r; s.res.supply -= stationCost(s); if (firstOutpost(s)) s.flags.first_outpost = w.i + 1; s.flags.outpost = 1; s.openings--; s.echo = clamp(s.echo + 1); w.building = weeks(BAL.station.weeks); c.state = 'away'; c.left = weeks(BAL.station.weeks); note(s, `${c.short} is setting up an outpost on ${w.name}.`, 'base'); return yes; }
