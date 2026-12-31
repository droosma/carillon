// Haverkamp's one line at a time. The first rule that is true speaks, and clicking the line goes to what it is about.
import { addressCost, addressPoints, signals } from './address.ts';
import { POWERS } from '../content/powers.ts';
import { ROOMS } from '../content/rooms.ts';
import { BAL } from '../content/balance.ts';
import { type NumberId } from '../content/numbers.ts';
import { SCENES } from '../content/index.ts';
import { RES_NAME } from './fx.ts';
import { echoOf, launchReply, suggest, targets } from './field.ts';
import { ideas, prospect, working, type Idea } from './ground.ts';
import { living } from './life.ts';
import { connects } from './map.ts';
import { WORKS } from '../content/works.ts';
import { here, willing } from './people.ts';
import { ledger, opinion, powerIds } from './powers.ts';
import { undecided } from './purpose.ts';
import { buildReply, firstOutpost, fit, repairPrice, repairWait, roomCost, roomIds, stationCost, stationReply, topicIds, topicOpen } from './station.ts';
import { endingsShown, episode, lastLit, routes } from './story.ts';
import { holdOdds, incomeOf, nextWindow, raidOdds, windowsFor } from './week.ts';
import { now, span, WEEK } from './time.ts';
import type { GameState, Place, Res, Target, WorkId, World } from './types.ts';
import type { WorkDef } from './defs.ts';

export type { Target };
export interface Advice { rule: number; text: string; target: Target }

/** Which parts of the game are on screen yet. A new player meets them one at a time; `veteran` opens everything. */
export type System = 'clock' | 'mandate' | 'echo' | 'crew' | 'approach' | 'station' | 'envoys' | 'bold' | 'research' | 'threads' | 'raids' | 'kits' | 'full_lists';
export function shown(s: GameState, k: System): boolean {
  if (s.flags.veteran) return true; const f = s.flags;
  switch (k) { case 'clock': return s.stats.trips >= 1 || s.week > 1; case 'mandate': return s.done.includes('low_water') || s.week > 1; case 'echo': case 'crew': return s.week > 1; case 'approach': return s.stats.trips >= 1 && s.week > 1; case 'station': return s.stats.trips >= 1 || s.week > 1; case 'envoys': return powerIds.some(p => s.powers[p].met); case 'bold': return !!f.fought || s.week >= 4; case 'research': return s.stats.trips >= 1 || s.week > 1; case 'threads': case 'raids': return s.done.includes('notice') || s.week >= 6; case 'kits': return s.kits.length > 0 && s.stats.trips >= 2; case 'full_lists': return s.study.done.length > 0 || s.week >= 6; }
}
/** Is this number in the top bar? */
export function numberShown(s: GameState, id: NumberId): boolean {
  switch (id) { case 'echo': case 'mandate': return shown(s, id); case 'wall': return shown(s, 'raids'); case 'supply': return true; default: return s.week > 1 || s.res[id] !== BAL.start.res[id]; }
}
/** The numbers that Haverkamp brings up by herself, in this order. The stores only light up. */
export const CARDS: NumberId[] = ['echo', 'mandate', 'wall'];
/** In the bar, and nobody has said or asked what it is. A veteran knows them all. */
export const unmet = (s: GameState, id: NumberId): boolean => !s.flags.veteran && !s.flags[`met_${id}`] && numberShown(s, id);
/** The number whose card is due. There is one card between two missions, or one a week when nobody goes. */
export function toMeet(s: GameState): NumberId | null {
  const id = CARDS.find(k => !s.flags[`met_${k}`]), f = s.flags;
  if (!id || !unmet(s, id)) return null;
  return f.card_at !== undefined && s.stats.trips <= f.card_trips && now(s) - f.card_at < WEEK ? null : id;
}
/** `card`: it was the card that came by itself, so the next one waits. */
export function meet(s: GameState, id: NumberId, card = false): void { s.flags[`met_${id}`] = 1; if (card) { s.flags.card_at = now(s); s.flags.card_trips = s.stats.trips; } }
/** What was heard stays heard when something is taken back, and the next card still waits. */
export function stillHeard(from: GameState, to: GameState): void { for (const [k, v] of Object.entries(from.flags)) if (k.startsWith('met_') || k.startsWith('card_')) to.flags[k] = v; }
/** The line about the first life has been on screen: from now on it has a week left. */
export function lifeTold(s: GameState): void { s.flags.met_life ??= s.week; }
/** Every planet we could go to right now: the story first, then new systems, safest and nearest first. */
export const reachable = (s: GameState): Place[] => s.worlds.filter(w => connects(s, s.worlds[0], w)).flatMap(w => targets(s, w)).sort((a, b) => (a.site ? -9 : 0) - (b.site ? -9 : 0) || (a.know === 3 ? 1 : 0) - (b.know === 3 ? 1 : 0) || a.tier - b.tier || a.ring - b.ring || a.i - b.i || a.planet - b.planet);

/** Few places left to go: only now is a new address worth half of our Research. */
export const running = (s: GameState): boolean => reachable(s).length < 5;

export const FIRST_ROOMS = ['lab', 'quarters'] as const;
/** The base has just opened to a new player, and nothing has ever been built in it. */
export const firstRoom = (s: GameState): boolean => !s.flags.veteran && !s.flags.housed && s.stats.trips < 3 && shown(s, 'station') && !s.rooms.some(Boolean) && FIRST_ROOMS.some(id => buildReply(s, 0, id).ok);
/** The system to propose for the first outpost: where the team walked last, if it can be done there. */
function walked(s: GameState): World | undefined {
  const open = s.worlds.filter(w => stationReply(s, w).ok);
  return open.find(w => w.i === (s.flags.walked ?? 0) - 1) ?? open.sort((a, b) => a.ring - b.ring || a.i - b.i)[0];
}
/** The first outpost of the game stands, and nothing has been built round it yet: the best place to begin. */
export function firstGround(s: GameState): (Idea & { world: number }) | null {
  const w = s.worlds[(s.flags.first_outpost ?? 0) - 1];
  if (!w || !s.flags.outpost_stands || !working(w) || w.planets.some(p => p.works.length)) return null;
  const i = ideas(s, w).find(k => !(WORKS[k.id] as WorkDef).studies); return i ? { ...i, world: w.i } : null;
}
/** Lines that can be waved away for a while, and lines that say there is nothing to do. */
export const HUSHABLE = new Set([2, 3, 6, 8, 9, 11, 13, 14, 15, 18, 22, 23, 25, 26, 27, 28, 29, 30]), NOTHING = new Set([19, 20, 21]);

export function advise(s: GameState, quiet: Record<number, number> = {}): Advice {
  const may = (rule: number, weeks: number) => quiet[rule] === undefined || s.week - quiet[rule] > weeks || quiet[rule] === s.week, say = (rule: number, text: string, target: Target): Advice => ({ rule, text, target });
  const free = willing(s), can = s.openings > 0 && free.length >= 2, near = reachable(s).filter(w => launchReply(s, w, free.slice(0, 1), []).ok), fresh = near.find(w => w.know === 2);
  if (s.wall <= 35 && repairPrice(s).price <= s.res.supply && !repairWait(s)) return say(1, `Integrity is ${s.wall}. At zero the base falls. Repairs first, Director. The gate can wait.`, { to: 'station' });
  if (s.mandate <= 25 && shown(s, 'mandate') && may(2, 3)) { const t = s.threads[0]; return say(2, t ? `Mandate is ${s.mandate}. At zero the Council seals the shaft. "${episode(t.id)?.title}" is still unanswered. An answer would buy us time.` : `Mandate is ${s.mandate}. At zero the Council seals the shaft. Show them a system they have not seen.`, t ? { to: 'world', world: t.world } : fresh ? { to: 'world', world: fresh.i } : { to: 'clock' }); }
  if (s.week === 1 && s.stats.trips > 0 && !s.flags.veteran && may(3, 99)) return say(3, 'The clock is running now, Director: a week every two and a half minutes. It stops while a team is out, while you plan a mission, and when somebody needs an answer. The space bar stops it too.', { to: 'clock' });
  const lost = s.worlds.find(w => w.rescue && !w.silent); if (lost && can) { const c = s.crew.find(p => p.id === lost.rescue!.crew[0]); return say(4, `${c?.short ?? 'Somebody'} is still on ${lost.planets[lost.rescue!.on].name}. Air for ${span(lost.rescue!.left)}. I have not written the letter. Do not make me.`, { to: 'world', world: lost.i, planet: lost.rescue!.on }); }
  const last = s.cards.find(c => c.until && c.until - now(s) <= 45); if (last && may(5, 0)) return say(5, 'One message on your desk is about to expire. Silence is an answer too, and they will act on it.', { to: 'card', card: last.id });
  if (firstRoom(s) && may(26, 99)) return say(26, 'The rooms round the gate are ours to fill now, Director. Start with a Research lab, or with Crew quarters.', { to: 'station' });
  if (shown(s, 'raids')) { const p = raidOdds(s); if (p >= 8 && can && may(6, 1)) { const q = holdOdds(s), k = [...free].sort((a, b) => b.skill.force - a.skill.force)[0]; if (q < 60) return say(6, `This week: ${p} in a hundred that the Reign comes through our gate, ${q} in a hundred that we hold. Keep ${k.short} here.`, { to: 'clock' }); } }
  const lit = lastLit(s); if (lit.length <= 3 && s.season >= 3) { const r = [...routes(s)].sort((a, b) => part(b) - part(a))[0]; return say(7, `${lit.length === 1 ? `${lit[0].name} is the last system next to us that is still lit. When it goes dark` : `Only ${lit.length === 2 ? 'two' : 'three'} systems next to us are still lit. When the last goes dark`}, nobody will ever hear us again. ${r.ready ? `${r.name} is ready. Say the word, Director, and say it soon.` : `${r.name} is the closest we have to an answer.`}`, { to: 'endings' }); }
  if (s.stats.trips >= 3 && firstOutpost(s) && free.length && may(27, 99)) { const w = walked(s); if (w) { const best = prospect(s, w); return say(27, `We have walked on ${w.name}, and our first outpost there costs only ${stationCost(s)} Supply. What we build round it pays every week${best ? `: ${WORKS[best.id].name.toLowerCase()}, ${gainText(best.adds)}` : ''}.`, { to: 'way_station', world: w.i }); } }
  const ground = firstGround(s); if (ground && s.week <= s.flags.outpost_stands + 1 && may(28, 99)) return say(28, `Our outpost on ${s.worlds[ground.world].name} stands, and I would begin on the lit ground: ${WORKS[ground.id].name.toLowerCase()}, for ${ground.cost} Supply.`, { to: 'ground', world: ground.world, planet: ground.planet, at: ground.at, work: ground.id });
  const alive = lifeFound(s); if (alive && may(29, 99)) return say(29, `Your team saw something alive on ${s.worlds[alive.world].planets[alive.planet].name}, Director: a field lab beside it, at an outpost there, would study it and teach us better medicine.`, alive.target);
  const open = !s.worlds.some(w => w.purpose) && s.worlds.find(undecided); if (open && may(30, 99)) return say(30, `Our outpost on ${open.name} has grown enough to become one thing, Director, and to stay it. Look at all four before you choose.`, { to: 'purpose', world: open.i });
  const next = [BAL.raid.from, 45, 70].find(m => s.echo < m && s.echo + echoOf(s, 'standard') >= m && s.echo + echoOf(s, 'quiet') < m); if (next && can && shown(s, 'approach') && may(8, 2)) return say(8, `Echo is ${s.echo}. One more standard mission takes it past ${next}, and they will hear us. A quiet one would not.`, fresh ? { to: 'world', world: fresh.i } : { to: 'clock' });
  const money = s.res.supply + incomeOf(s, 'supply'); if (money < 8 && may(9, 2)) return say(9, `${s.res.supply} Supply. One short mission, and no margin.`, { to: 'clock' });
  if (shown(s, 'research') && !s.study.current && topicIds.some(t => topicOpen(s, t))) return say(10, s.study.done.length < 2 && s.res.insight > 0 ? `${s.res.insight} Research, and nobody using it. Choose a project. We are not the only ones studying that gate.` : 'The lab has no project. Choose one. Whoever is listening to us has not stopped work.', { to: 'research' });
  if (!s.computer.list.length && (s.stats.trips > 0 || s.week > 1) && may(23, 1) && running(s)) { const l = signals(s); if (l.length) return say(23, `${l.length === 1 ? 'One signal' : `${l.length} signals`} without an address, and the computer is idle. The nearest needs ${Math.ceil(addressCost(s, l[0]) - addressPoints(s, l[0]))} Research.`, { to: 'world', world: l[0].i }); }
  const up = here(s).find(c => c.choose.length); if (up && may(11, 1)) return say(11, `${up.short} is not the person we sent out the first time. Two ways to train that. Pick one.`, { to: 'person', crew: up.id });
  if (shown(s, 'station') && (s.flags.not_good ?? 0) >= BAL.training.propose && !s.rooms.some(r => r?.id === 'drill') && may(25, 3)) { const slot = Array.from({ length: 18 }, (_, i) => i).filter(i => buildReply(s, i, 'drill').ok).sort((a, b) => fit(s, b, 'drill').length - fit(s, a, 'drill').length)[0]; if (slot !== undefined) return say(25, `${s.flags.not_good} times now, somebody of ours was not good enough out there. That can be practised here, where it does not hurt. A Training hall costs ${roomCost(s, 'drill')[0][1]} Supply.`, { to: 'slot', slot, room: 'drill' }); }
  const site = near.find(w => w.site); if (site && can) return say(12, `Destination ${site.name}: "${episode(site.site)?.title}". We have a gate window, and ${free.length} people ready. I would not leave this one waiting.`, { to: 'world', world: site.i, planet: site.planet });
  if (endingsShown(s) && may(13, 2)) { const r = [...routes(s)].sort((a, b) => part(b) - part(a))[0]; if (r.ready) return say(13, `Everything is in place for ${r.name}. Say the word, Director. Nobody can take it back afterwards.`, { to: 'endings' }); if (s.season >= 3) { const g = r.goals.find(k => k.have < k.need)!; return say(13, `${r.name} fails without this: ${g.text.toLowerCase()}. We have ${g.have} of ${g.need}.`, { to: 'endings' }); } }
  for (const id of powerIds) if (id !== 'escheat' && s.powers[id].met && may(14, 4)) { const l = ledger(s, id).filter(k => k.v < 0)[0]; if (l && opinion(s, id) <= -20) return say(14, `We have a problem with ${POWERS[id].the}. Top of their list: ${l.text.toLowerCase()}. I would send an envoy.`, { to: 'power', power: id }); }
  if (can && !firstOutpost(s) && free.length >= 4 && s.res.supply >= 22 && may(15, 3)) { const w = s.worlds.find(k => stationReply(s, k).ok && (!targets(s, k).length || k.feature === 'great_bell')); if (w) return say(15, `${w.name} is surveyed. An outpost there costs ${stationCost(s)} Supply, and gives us ground to build on. I like having a second address.`, { to: 'way_station', world: w.i }); }
  if (may(22, 1)) for (const w of s.worlds) { const i = w.station === 1 ? ideas(s, w)[0] : undefined; if (i && i.cost + 6 <= s.res.supply) return say(22, `The ground on ${w.planets[i.planet].name} is surveyed, and empty. Best option: ${WORKS[i.id].name.toLowerCase()}, ${bringsText(i.id, i.adds)}, for ${i.cost} Supply.`, { to: 'ground', world: w.i, planet: i.planet, at: i.at, work: i.id }); }
  if (shown(s, 'station') && may(18, 3)) for (const id of roomIds) for (let slot = 0; slot < 18; slot++) if (buildReply(s, slot, id).ok && fit(s, slot, id).length && s.res.supply >= 1.5 * (ROOMS[id].cost.supply ?? 0)) return say(18, `${s.res.supply} Supply in storage, protecting nobody. ${ROOMS[id].name}: we can afford it, and I have the right place for it.`, { to: 'slot', slot, room: id });
  if (can && fresh) return say(16, `The gate is ready, and so are ${free.length} people. ${fresh.name} is close, danger ${fresh.tier}. None of us has ever stood there.`, { to: 'world', world: fresh.i });
  if (can && near.length) return say(17, near[0].seen ? `No new address yet. Research will buy us one. Until then: we have not seen all of ${near[0].name}, and something there has seen us.` : `${near[0].system} has another planet: ${near[0].name}. Its transit gate is live. Nobody of ours has tried it.`, { to: 'world', world: near[0].i, planet: near[0].planet });
  const waiting = s.cards.filter(c => c.until).sort((a, b) => a.until - b.until)[0]; if (waiting) return say(24, `There is a message on your desk, "${SCENES[waiting.scene].title}", and it will not lie there for long.`, { to: 'card', card: waiting.id });
  if (s.openings > 0 && free.length < 2) return say(19, 'Everybody is spent. Leave the gate shut, and let them sleep. Tired people do not come back.', { to: 'clock' }); void suggest;
  if (s.openings < 1 && windowsFor(s) > 0) { const left = nextWindow(s); return say(21, left > 25 ? `The reactor needs ${span(left)} to charge the gate. Nothing else needs you. Let the clock run faster, Director. I will stop it when it matters.` : 'The gate is nearly charged. Decide where the next team goes.', { to: 'clock' }); }
  return say(20, 'Nothing here needs you, Director. Let the clock run. If the gate opens by itself, I will wake you.', { to: 'clock' });
}
function lifeFound(s: GameState): { world: number; planet: number; target: Target } | null {
  const f = s.flags; if (!f.life_found || (f.met_life !== undefined && s.week > f.met_life + 1) || s.worlds.some(w => w.planets.some(p => p.works.some(k => (WORKS[k.id] as WorkDef).studies)))) return null;
  const world = f.life_world, planet = f.life_planet, w = s.worlds[world]; if (w.silent || !living(w, planet).length) return null; const lab = ideas(s, w).find(i => i.planet === planet && (WORKS[i.id] as WorkDef).studies);
  return { world, planet, target: lab ? { to: 'ground', world, planet, at: lab.at, work: lab.id } : { to: 'world', world, planet } };
}
export const bringsText = (id: WorkId, adds: Partial<Record<Res, number>>): string => (WORKS[id] as WorkDef).studies ? 'findings of what lives there' : gainText(adds) || 'a quieter gate';
/** "2 Supply a week". */
export const gainText = (g: Partial<Record<Res, number>>): string => { const l = (Object.entries(g) as [Res, number][]).filter(([, v]) => v > 0).map(([k, v]) => `${v} ${RES_NAME[k]}`); return l.length ? `${l.join(' and ')} a week` : ''; };
const part = (r: ReturnType<typeof routes>[number]): number => r.goals.reduce((n, g) => n + Math.min(1, g.have / g.need), 0) / r.goals.length;
