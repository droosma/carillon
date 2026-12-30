// Expeditions: planning, the deck of encounters, pressing on or coming home, and what it all adds up to.
import { explore } from './ground.ts';
import { bladeOut, breakBlade, kept, mendBlade } from './blade.ts';
import { learned } from './address.ts';
import { BAL } from '../content/balance.ts';
import { ENCOUNTERS, EPISODES } from '../content/index.ts';
import { BIOMES } from '../content/biomes.ts';
import { KITS, RELICS } from '../content/gear.ts';
import { TOPICS } from '../content/topics.ts';
import { leads, odds, rollBand, skillOf, weigh, type Odds } from './checks.ts';
import { closing, fight, hitBlade, newClash, spoils } from './clash.ts';
import { holds } from './cond.ts';
import { apply, gain, giveRelic, goMissing, RES_NAME, type FxContext } from './fx.ts';
import { gap, neighbours } from './hex.ts';
import { learn, living, quickness } from './life.ts';
import { codaGate, connects, learnNear, placeOf, placesOf, survey, withheld } from './map.ts';
import { carried, common, cost, shared, sum } from './mods.ts';
import { able, bedTime, bondAll, byId, clamp, gainXp, heal, here, kitSlots, settleDown, strain, surviveParts, teamCap, willing } from './people.ts';
import { meet } from './powers.ts';
import { chance, weighted } from './rng.ts';
import { castOf, choose, nodeOf, optionViews, parOf, perilOf, sceneOf, startScene, tellings, type Stage } from './scene.ts';
import { list, note, plural } from './text.ts';
import { span } from './time.ts';
import { onWayHome } from './story.ts';
import { nextWindow } from './income.ts';
import { shareOf } from './purpose.ts';
import { SKILLS, type Approach, type Change, type Check, type Crew, type Encounter, type Expedition, type GameState, type KitId, type Reply, type Res, type Skill, type Tag, type TacticId, type Place, type World, type BiomeId } from './types.ts';

export const teamOf = (s: GameState): Crew[] => (s.field?.team ?? []).map(id => byId(s, id)).filter((c): c is Crew => !!c);
/** Who is still out there: the team without those who are already home. */
export const thereOf = (s: GameState): Crew[] => teamOf(s).filter(c => !s.field!.through?.includes(c.id));
/** Who is on the same side of the gate as this one. */
const beside = (s: GameState, c: Crew): Crew[] => (s.field!.through?.includes(c.id) ? teamOf(s).filter(p => s.field!.through!.includes(p.id)) : thereOf(s));
export const stageOf = (s: GameState): Stage & { team: Crew[] } => { const f = s.field!; return { team: thereOf(s), world: standing(s), kits: f.kits, approach: f.approach, haul: f.haul, stage: Math.max(1, f.stage), pip: f.pip }; };
/** The planet the team is on. */
export const standing = (s: GameState): Place => placeOf(s.worlds[s.field!.world], s.field!.planet);
/** Supply for a trip: the distance from the gate it starts at, and one for everybody who goes. */
export const tripCost = (s: GameState, w: Pick<Place, 'i'>, people: number = BAL.team, a: Approach = 'standard', from: World = s.worlds[0]): number => cost(s, 'trip', BAL.trip.base + BAL.approach[a].supply + Math.max(0, Math.min(BAL.trip.farthest, gap(from, s.worlds[w.i])) + sum(s, 'distance')) * BAL.trip.perRing + people * BAL.trip.perHead);
export const echoOf = (s: GameState, a: Approach, people: number = BAL.team): number => Math.max(1, BAL.approach[a].echo + sum(s, 'echo') + (people > 3 ? BAL.trip.fourthEcho : 0));
/** Something is waiting there that does not care how often we have been. */
export const calling = (s: GameState, w: Place): boolean => !!w.site || w.rescue || (!!w.minor && !s.minors[w.minor].friend && !s.minors[w.minor].lost);
/** Every planet a team could be sent to, as far as the map is concerned. */
export const targets = (s: GameState, w: World): Place[] => (w.kind !== 'world' || w.know < 2 || w.silent || withheld(s, w) ? [] : placesOf(w).filter(p => (p.left > 0 || calling(s, p)) && (p.planet === 0 || w.know === 3 || !!p.site || p.rescue)));
/** Where to go in a system when nobody says: somebody in trouble, the story, then whatever is new. */
export const bestPlanet = (s: GameState, w: World): number => { const list = targets(s, w), worth = (p: Place) => (p.rescue ? 9 : 0) + (p.site ? 7 : 0) + (p.seen ? 0 : 3) + (p.feature ? 2 : 0) + (p.minor ? 2 : 0) - p.planet * 0.1; return [...list].sort((a, b) => worth(b) - worth(a))[0]?.planet ?? 0; };
const no = (why: string): Reply => ({ ok: false, why });
/** What keeps anybody from going to this place, whichever gate they start from. A call blade next to it needs no address. */
function closed(s: GameState, w: Place, byBlade = false): string {
  if (withheld(s, w)) return 'This address has been erased from every list we have found.'; if (s.worlds[w.i].kind !== 'world' || (w.know < 2 && !byBlade)) return 'We have no address for that signal. The address computer could find it.'; if (w.silent) return 'No answer from there. Not any more.';
  if (w.planet > 0 && w.know < 3 && !w.site && !w.rescue) return `Its transit gate only answers from inside the system. A team has to reach ${w.system} first.`; return w.left <= 0 && !calling(s, w) ? 'We have found everything there was to find there.' : '';
}

export function launchReply(s: GameState, w: Place, team: Crew[], kits: KitId[], a: Approach = 'quiet'): Reply {
  if (s.field) return no('A team is already out there.'); const shut = closed(s, w); if (shut) return no(shut); if (!connects(s, s.worlds[0], s.worlds[w.i])) return no(`Our gate only reaches ${codaGate(s)!.name} over there. A team can go on from its gate.`);
  if (s.openings < 1) return no('The gate is still charging.'); if (!team.length) return no('A mission needs somebody on it.'); if (team.length > teamCap(s)) return no(`A team is ${teamCap(s)} people at most.`);
  const away = team.find(c => c.state !== 'ready'), worn = team.find(c => c.strain >= BAL.strain.max); if (away) return no(`${away.short} is not ready.`); if (worn) return no(`${worn.short} is at the limit, and needs time away from the gate.`);
  if (kits.length > kitSlots(s)) return no(`Room for ${plural(kitSlots(s), 'kit')}.`); const price = tripCost(s, w, team.length, a); return s.res.supply < price ? no(`Needs ${price} Supply.`) : { ok: true };
}
export function launch(s: GameState, w: Place, team: Crew[], approach: Approach, kits: KitId[]): Reply {
  const r = launchReply(s, w, team, kits, approach); if (!r.ok) return r; s.res.supply -= tripCost(s, w, team.length, approach); s.openings--; s.echo = clamp(s.echo + echoOf(s, approach, team.length)); s.stats.openings++; s.stats.trips++;
  for (const c of team) { c.state = 'away'; c.trips++; }
  s.field = { world: w.i, planet: w.planet, team: team.map(c => c.id), approach, kits, stage: 0, stages: BAL.approach[approach].stages, finished: false, haul: { res: {}, relics: [], kits: [], study: 0, chords: 0 }, pip: 0, next: null, down: {}, wayHome: false, step: 'scene', run: null, clash: null, seen: [], spent: [], routed: false, report: null };
  note(s, `${list(team.map(c => c.short))} stepped through to ${w.name}.`, 'trip'); arrive(s, w); return { ok: true };
}
/** The team is through. */
function arrive(s: GameState, w: Place): void { if (w.owner && w.owner !== 'earth') meet(s, w.owner); if (w.minor && !s.minors[w.minor].lost) meet(s, w.minor); s.log.at(-1)!.at = w.i; s.flags[`team_${w.biome}`] = 1; advance(s); }

// ---- from gate to gate ---------------------------------------------------------------------------------------------
/** Everywhere a team that stands at a gate could go on to, without coming home first: every gate of that galaxy that we have an address for, and the other planets round the same star. */
export function onward(s: GameState): Place[] {
  const f = s.field; if (!f) return []; const here = s.worlds[f.world]; return s.worlds.filter(w => w.kind === 'world' && connects(s, here, w)).flatMap(w => targets(s, w)).filter(p => !(p.i === f.world && p.planet === f.planet));
}
/** Gates that the call blade here knows although we have no address for them: signals in the six hexagons round this system. */
export function nearby(s: GameState): Place[] {
  const f = s.field; if (!f) return []; const here = s.worlds[f.world]; if (bladeOut(s, here, f.planet)) return [];
  return neighbours(here.i).map(i => s.worlds[i]).filter(w => w.kind === 'world' && w.know === 1 && !w.silent && !withheld(s, w) && connects(s, here, w)).map(w => placeOf(w, 0));
}
export function onReply(s: GameState, w: Place, a: Approach = s.field?.approach ?? 'standard'): Reply {
  const f = s.field; if (f?.step !== 'gate') return no('The team is not at a gate.'); const same = (p: Place) => p.i === w.i && p.planet === w.planet, byBlade = nearby(s).some(same), shut = closed(s, w, byBlade); if (shut) return no(shut); if (!byBlade && !onward(s).some(same)) return no('That gate does not answer this one.');
  const team = teamOf(s), worn = team.find(c => c.strain + BAL.strain.trip + BAL.trip.onStrain > BAL.strain.max); if (worn) return no(`${worn.short} cannot take another gate without a night's sleep.`); const price = tripCost(s, w, team.length, a, s.worlds[f.world]); return (f.haul.res.supply ?? 0) + s.res.supply < price ? no(`Needs ${price} Supply.`) : { ok: true };
}
/** From one gate straight to another. It takes no window of ours, but nobody has slept, and nothing they carry is safe yet. Paid out of what they carry first. */
export function goOn(s: GameState, w: Place, approach: Approach): Reply {
  const r = onReply(s, w, approach); if (!r.ok) return r; if (s.worlds[w.i].know < 2) learned(s, s.worlds[w.i]); const f = s.field!, from = standing(s), team = teamOf(s), price = tripCost(s, w, team.length, approach, s.worlds[f.world]), own = Math.min(price, f.haul.res.supply ?? 0); f.haul.res.supply = (f.haul.res.supply ?? 0) - own; s.res.supply -= price - own;
  s.echo = clamp(s.echo + echoOf(s, approach, team.length)); s.stats.openings++; s.stats.trips++; for (const c of team) c.trips++; apply(s, [['strain', 'all', BAL.strain.trip + BAL.trip.onStrain]], { team, extra: carried(f.kits, f.approach) });
  Object.assign(f, { stops: [...(f.stops ?? []), { world: f.world, planet: f.planet }], before: (f.before ?? 0) + f.stage, world: w.i, planet: w.planet, approach, stage: 0, stages: BAL.approach[approach].stages, finished: false, settled: false, pip: 0, next: null, down: {}, run: null, clash: null, seen: f.seen.filter(k => k !== 'rescue'), spent: [] }); delete f.tried; delete f.opened; delete f.rested;
  salve(s);
  note(s, `${list(team.map(c => c.short))} went on from ${from.name} to ${w.name}.`, 'trip'); arrive(s, w); return { ok: true };
}

// ---- havens ------------------------------------------------------------------------------------------------------
export const havens = (s: GameState): World[] => { const f = s.field; return f ? s.worlds.filter(w => shareOf(s, w, 'haven') > 0 && connects(s, s.worlds[f.world], w)) : []; };
const weary = (c: Crew): boolean => c.hp < c.maxHp || c.strain > 0;
export function havenReply(s: GameState, w: World): Reply {
  const f = s.field; if (f?.step !== 'gate') return no('The team is not at a gate.'); if (!havens(s).includes(w)) return no('We have no way house there that this gate reaches.'); if (f.rested) return no('They have rested already.');
  const team = teamOf(s); if (!team.some(weary)) return no('Nobody needs to rest.'); if (w.i === f.world) return { ok: true };
  const price = tripCost(s, w, team.length, 'quiet', s.worlds[f.world]); return (f.haul.res.supply ?? 0) + s.res.supply < price ? no(`Needs ${price} Supply.`) : { ok: true };
}
export function toHaven(s: GameState, w: World): Reply {
  const r = havenReply(s, w); if (!r.ok) return r; const f = s.field!, team = teamOf(s), share = shareOf(s, w, 'haven');
  if (w.i !== f.world) {
    const price = tripCost(s, w, team.length, 'quiet', s.worlds[f.world]), own = Math.min(price, f.haul.res.supply ?? 0); f.haul.res.supply = (f.haul.res.supply ?? 0) - own; s.res.supply -= price - own; s.echo = clamp(s.echo + echoOf(s, 'quiet', team.length)); s.stats.openings++;
    Object.assign(f, { stops: [...(f.stops ?? []), { world: f.world, planet: f.planet }], before: (f.before ?? 0) + f.stage, world: w.i, planet: 0, stage: 0, finished: false, settled: true }); delete f.tried; delete f.opened; note(s, `${list(team.map(c => c.short))} went to the way house on ${w.name}.`, 'trip');
  }
  for (const c of team) { heal(c, Math.ceil((c.maxHp - c.hp) * share)); strain(c, -Math.ceil(c.strain * share)); }
  f.rested = true; f.before = (f.before ?? 0) + 1; (f.told ??= []).push({ text: `The team rested in the way house on ${w.name}`, tone: 'good', kind: 'heal' }); return { ok: true };
}

// ---- the deck ----------------------------------------------------------------------------------------------------
/** Everything that could happen here, with how likely it is. The planner uses the same list to say what a world asks for. */
export function deck(s: GameState, w: Place, team?: Crew[], approach?: Approach, skip: string[] = []): { e: Encounter; v: number }[] {
  const x = { team, world: w, approach }, out: { e: Encounter; v: number }[] = [];
  for (const e of ENCOUNTERS as Encounter[]) {
    if (!!e.coda !== !!w.coda && (e.coda || !fitsCoda(e))) continue;
    if (e.called || skip.includes(e.id) || (e.once && s.seen[e.id] !== undefined) || (e.once && e.minor && s.flags[`friend_${e.minor}`] === s.stats.trips) || (e.biomes && !e.biomes.includes(w.biome)) || (e.tier && (w.tier < e.tier[0] || w.tier > e.tier[1]))) continue;
    if ((e.minor && (w.minor !== e.minor || s.minors[e.minor].lost)) || (e.power && w.owner !== e.power) || (e.feature && w.feature !== e.feature) || !holds(s, e.when, x)) continue;
    let v = e.weight ?? 10; if (e.coda) v *= 14; if (e.minor) v *= 12; if (e.power) v *= 4; if (e.feature) v *= w.seen ? 2 : 6; if (e.biomes) v *= 2; out.push({ e, v });
  }
  return out;
}
/** Out in the Coda nobody has ever heard of the powers of our own galaxy, so situations about them stay at home. */
const OURS = /Reign|Regnant|Unbound|Longtow|Colloquy|Stillwright|Haven|warden|collar|Luminary|Palimpsest|Breathkeep|Anvil|Garrison|Stormherd|Handfast|scaveng|bailiffs|removal_men|serjeant|salvors|"quittance"|"escheat"/i;
const local = new Map<string, boolean>();
const fitsCoda = (e: Encounter): boolean => { let v = local.get(e.id); if (v === undefined) local.set(e.id, (v = !e.minor && !e.power && !OURS.test(JSON.stringify(e)))); return v; };
/** A story never comes round again before all the others have had their turn. */
function draw(s: GameState): { scene: string; pip: number } {
  const f = s.field!, w = standing(s), all = deck(s, w, thereOf(s), f.approach, f.seen), odds = BAL.fights[w.tier - 1] * BAL.approach[f.approach].fights, wantFight = s.stats.trips > 1 && chance(s, odds);
  let pool = all.filter(d => !!d.e.fight === wantFight); if (!pool.length) pool = all; const least = Math.min(...pool.map(d => s.drawn[d.e.id] ?? 0)), pick = weighted(s, pool.filter(d => (s.drawn[d.e.id] ?? 0) === least || ((d.e.minor || d.e.power || d.e.feature || d.e.coda) && s.seen[d.e.id] === undefined)), d => d.v);
  const pip = weighted(s, BAL.pips, p => p[0])![1]; return { scene: pick?.e.id ?? 'quiet_place', pip: s.stats.trips === 1 ? Math.min(0, pip) : pip };
}
/** What the team can tell about the next moment before deciding to go and meet it. */
export interface Preview { fight: boolean; tags: Tag[]; pip: number; peril: number }
export function preview(s: GameState): Preview | null {
  const f = s.field; if (!f?.next) return null; const e = sceneOf(f.next.scene) as Encounter; return { fight: !!e.fight, tags: tagsOf(e), pip: f.next.pip, peril: s.worlds[f.world].tier + f.stage };
}
export function tagsOf(e: Encounter): Tag[] {
  if (e.tags?.length) return e.tags.slice(0, 2); const n = new Map<Tag, number>(); for (const o of (e.nodes ? Object.values(e.nodes) : [{ options: e.options ?? [] }]).flatMap(k => k.options)) for (const t of o.check?.tags ?? []) n.set(t, (n.get(t) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1]).slice(0, 2).map(p => p[0]);
}
/** On to the next moment. */
function advance(s: GameState): void {
  const f = s.field!, w = standing(s); let id: string, pip = 0;
  if (w.rescue && !f.seen.includes('rescue')) id = 'rescue'; else if (w.coda && s.seen.coda_first === undefined) id = 'coda_first'; else if (w.site && !f.seen.includes(w.site)) { id = w.site; s.worlds[w.i].site = ''; s.threads = s.threads.filter(t => t.id !== id); } else { const n = f.next ?? draw(s); id = n.scene; pip = n.pip; }
  f.stage++; watch(s, w); f.pip = pip; f.next = null; f.seen.push(id); const told = s.drawn[id] ?? 0; s.drawn[id] = told + 1; f.run = startScene(s, id, stageOf(s), w.i, '', told % tellings(id), w.planet); f.clash = null; f.step = 'scene';
}

/** Where something lives, a team sees some of it at every encounter, and a medic sees more. It counts when they are home. */
function watch(s: GameState, w: Place): void { if (!living(s.worlds[w.i], w.planet).length) return; if (!s.flags.life_found) Object.assign(s.flags, { life_found: s.week, life_world: w.i, life_planet: w.planet }); const seen = (s.field!.haul.findings ??= {}); seen[w.biome] = (seen[w.biome] ?? 0) + (able(thereOf(s)).some(c => c.role === 'medic') ? BAL.life.medic : BAL.life.team); }

// ---- one moment ---------------------------------------------------------------------------------------------------
export function fieldChoose(s: GameState, id: string, lead?: string): Reply {
  const f = s.field; if (!f?.run || f.step !== 'scene' || f.run.last) return no('No decision to make here.'); const r = choose(s, f.run, id, stageOf(s), lead); if (!r.ok) return r; if (r.outcome.band) f.spent.push(r.outcome.option); const x = r.x;
  if (x.ending) s.queue.push({ type: 'ending', id: x.ending }); if (x.clash) f.clash = newClash(s, x.clash.foe, { ...x.clash, danger: s.worlds[f.world].tier, stage: f.stage, blade: bladeAtStake(s) }); s.flags.going_home = x.home ? 1 : 0; downed(s); return { ok: true };
}
/** How much the call blade takes in a fight here and now. The story, a gate one of us looks after and a blade that is already out are left alone. */
const bladeAtStake = (s: GameState): number => { const f = s.field!, w = s.worlds[f.world]; return f.run?.episode || kept(w, f.planet) || bladeOut(s, w, f.planet) ? 0 : BAL.blade.hits; };
/** Note who is down, so that every step further in counts against them. */
const downed = (s: GameState): void => { for (const c of teamOf(s)) if (c.hp <= 0 && c.state === 'away') s.field!.down[c.id] ??= 0; };
/** After reading what happened. */
export function fieldNext(s: GameState): Reply {
  const f = s.field; if (!f) return no('No team is out there.'); const up = able(thereOf(s)).length > 0;
  if (f.step === 'clash') {
    const c = f.clash!; if (!c.over) return no('The fight is not over.'); const good = c.over === 'won' || c.over === 'talked', to = good ? c.win : c.over === 'lost' ? '' : c.lose; f.clash = null;
    if (to && f.run && up) { f.run.node = to; f.run.last = null; f.step = 'scene'; return { ok: true }; } endEpisode(s); if (!good) return f.wayHome ? goHome(s, c.over !== 'fled') : finish(s, c.over !== 'fled'); return f.wayHome ? goHome(s, false) : pause(s);
  }
  if (f.step !== 'scene' || !f.run?.last) return no('Choose first.'); if (!up) { f.clash = null; keep(f, BAL.clash.keepLost); return f.wayHome ? goHome(s, true) : finish(s, true); } if (f.clash) { f.step = 'clash'; return { ok: true }; }
  if (s.flags.going_home) { s.flags.going_home = 0; endEpisode(s); return f.wayHome ? goHome(s, f.routed) : leave(s, false); } if (f.run.last.goto) { f.run.node = f.run.last.goto; f.run.last = null; return { ok: true }; }
  endEpisode(s); return f.wayHome ? goHome(s, f.routed) : pause(s);
}
const endEpisode = (s: GameState): void => { const r = s.field?.run; if (r?.episode && !s.done.includes(r.scene)) closeEpisode(s, r.scene); };
export function closeEpisode(s: GameState, id: string): void { s.done.push(id); s.flags[`done_${id}`] = s.week; s.mandate = clamp(s.mandate + BAL.mandate.episode); s.threads = s.threads.filter(t => t.id !== id); const e = EPISODES.find(k => k.id === id); if (e) note(s, e.recap, 'story'); }
/** Press on or come home. What waits is drawn now, so the player can look before deciding. */
function pause(s: GameState): Reply { const f = s.field!; explore(s.worlds[f.world].planets[f.planet], BAL.works.perStage); f.finished = f.stage >= f.stages; if (f.finished) return finish(s, false); f.step = 'between'; f.next = draw(s); return { ok: true }; }
function salve(s: GameState): void {
  const f = s.field!; if (f.salved || !sum(s, 'salve', carried(f.kits))) return; const c = able(teamOf(s)).filter(p => p.state === 'away' && p.hp < p.maxHp).sort((a, b) => a.hp - b.hp)[0]; if (!c) return;
  heal(c, sum(s, 'salve', carried(f.kits))); f.salved = true; (f.told ??= []).push({ text: `The graft gel closes a wound: ${c.short}`, tone: 'good', kind: 'heal' });
}
/** Time goes by for whoever is down out there. */
const longer = (f: Expedition): void => { for (const id of Object.keys(f.down)) if (!f.through?.includes(id)) f.down[id]++; };
export function pressOn(s: GameState): Reply { const f = s.field; if (f?.step !== 'between') return no('Not now.'); longer(f); salve(s); advance(s); return { ok: true }; }
export function comeHome(s: GameState): Reply { const f = s.field; if (f?.step === 'gate') return leave(s, false); if (f?.step !== 'between') return no('Not now.'); return finish(s, false); }

export function fieldFight(s: GameState, id: TacticId, lead?: string, /** Who still fights, when not the whole team does. */ there?: Crew[]): Reply {
  const f = s.field, c = f?.clash; if (!f || !c || f.step !== 'clash' || c.over) return no('There is no fight.'); if (c.battle) return no('This one is led on the ground.'); const st = stageOf(s); if (there) st.team = there; const x: FxContext = { team: st.team, world: st.world, haul: f.haul, extra: carried(f.kits, f.approach) }, r = fight(s, c, id, st, x, lead); if (!r.ok) return r; downed(s);
  // whoever is through the gate has fled, and no call blade holds them back
  if (st.team.length < thereOf(s).length && !able(st.team).length) { c.over = 'fled'; f.opened = true; }
  if (c.over) closeFight(s, there); else if (c.blade === 0) breakBlade(s, s.worlds[f.world], f.planet);
  return { ok: true };
}
/** What follows from the end of a fight on a planet, however it was fought: spoils, what is left behind, the last words, the blade. */
export function closeFight(s: GameState, /** Who still fought, when not everybody did. */ there?: Crew[]): void {
  const f = s.field!, c = f.clash!, last = c.last!, x: FxContext = { team: thereOf(s), world: standing(s), haul: f.haul, extra: carried(f.kits, f.approach) };
  downed(s); if (c.over === 'driven' || c.over === 'lost') hitBlade(c, c.blade ?? 0, last.changes); if (c.blade === 0) breakBlade(s, s.worlds[f.world], f.planet);
  // the gate shuts between those who are through it and those who are not
  const good = c.over === 'won' || c.over === 'talked', gone = good ? [] : thereOf(s).filter(p => (c.battle ? c.battle.who.some(q => q.id === p.id && q.out === 'left') : there && !there.includes(p)));
  if (gone.length && bladeOut(s, s.worlds[f.world], f.planet)) { f.through = [...(f.through ?? []), ...gone.map(p => p.id)]; recast(s); }
  const end = closing(c), say = (text: string) => last.changes.push({ text, tone: 'bad', kind: 'haul' }); last.changes.push(...spoils(s, c, x)); if (end) { last.text = `${last.text} ${end}`; last.lines?.push(end); }
  if (!c.lose || c.over === 'lost' || !able(thereOf(s)).length) { if (c.over === 'fled') { if (keep(f, BAL.clash.keepFled)) say('A quarter of what you carried is left behind'); } else if (c.over === 'driven') { if (keep(f, BAL.clash.keepDriven)) say('Half of what you carried is left behind'); } else if (c.over === 'lost' && keep(f, BAL.clash.keepLost)) say('There is nobody left to carry anything'); }
}
/** A situation that goes on after the fight happens to those who are still there. */
function recast(s: GameState): void {
  const cast = s.field!.run?.cast ?? {}, there = thereOf(s), pool = (able(there).length ? able(there) : there).map(c => c.id);
  for (const [k, id] of Object.entries(cast)) if (s.field!.through!.includes(id)) cast[k] = pool.find(p => !Object.values(cast).includes(p)) ?? pool[0] ?? id;
}
/** Leave part of the haul behind. Says whether there was anything to leave. */
function keep(f: Expedition, share: number): boolean { const h = f.haul, had = Object.values(h.res).some(n => n) || h.relics.length > 0 || h.study > 0 || Object.values(h.findings ?? {}).some(n => n); for (const k of Object.keys(h.res) as Res[]) h.res[k] = Math.floor(h.res[k]! * share); h.relics.splice(Math.ceil(h.relics.length * share)); h.kits.splice(Math.ceil(h.kits.length * share)); h.study = Math.floor(h.study * share); for (const b of Object.keys(h.findings ?? {}) as BiomeId[]) h.findings![b] = Math.floor(h.findings![b]! * share); return had; }

// ---- home ------------------------------------------------------------------------------------------------------------
/** Back at the gate. When there is somewhere else to go from there, and everybody can still stand, they may choose. */
function finish(s: GameState, routed: boolean): Reply {
  const f = s.field!, team = teamOf(s); if (routed || f.routed || f.through?.length || bladeOut(s, s.worlds[f.world], f.planet) || s.stats.trips < BAL.trip.onFrom || team.some(c => c.hp <= 0 || c.state !== 'away')) return leave(s, routed); const was = f.step; f.step = 'gate'; settle(s, team);
  if ([...onward(s), ...nearby(s)].some(p => onReply(s, p, 'quiet').ok) || havens(s).some(w => havenReply(s, w).ok)) { f.run = null; f.clash = null; f.next = null; return { ok: true }; } f.step = was; return leave(s, false);
}
/** What a place gave us, apart from what the team carries: new addresses, a new system on the map, and whatever its people learned. Once for every stop. */
function settle(s: GameState, home: Crew[]): void {
  const f = s.field!; if (f.settled) return; f.settled = true; const w = standing(s), sys = s.worlds[f.world], told = (f.told ??= []), say = (text: string, tone: Change['tone'], kind: string) => told.push({ text, tone, kind });
  // any way home shows at least one new neighbour, so the map never stalls
  const first = w.know < 3, known = s.worlds.filter(o => o.know >= 2 && targets(s, o).length).length, count = home.length ? Math.max(known < 2 ? 1 : 0, (f.finished || s.stats.trips <= BAL.map.kindTrips ? BAL.map.learnFull : BAL.map.learn) - (first ? 0 : 1)) + sum(s, 'chords', shared(home)) : 0, found = survey(s, sys, w.planet, count); if (f.haul.chords && home.length) { found.push(...learnNear(s, w.i, f.haul.chords)); f.haul.chords = 0; } if (found.length) say(found.length === 1 ? `New address: ${found[0].name}` : `New addresses: ${list(found.map(o => o.name))}`, 'good', 'chord'); f.found = [...(f.found ?? []), ...found.map(o => o.i)];
  if (first && home.length) { s.mandate = clamp(s.mandate + BAL.mandate.newWorld); say(`Mandate +${BAL.mandate.newWorld}: a new system`, 'good', 'mandate'); } const spot = sys.planets[w.planet]; explore(spot, 0); if (spot.left > 0) spot.left--; spot.last = `Week ${s.week}: everybody was still standing`;
  if (w.feature === 'great_bell' && home.length && !s.flags[`bell_${w.i}`]) { s.flags[`bell_${w.i}`] = 1; s.flags.bells = (s.flags.bells ?? 0) + 1; say(`Great gates found: ${s.flags.bells} of ${s.worlds.filter(o => o.feature === 'great_bell').length}`, 'good', 'bell'); }
  f.levelled ??= []; for (const c of home) if (gainXp(s, c, BAL.xp.stage * f.stage) && !f.levelled.includes(c.id)) f.levelled.push(c.id);
}
/** Heading home. If the story has something for the way back, it comes first. */
function leave(s: GameState, routed: boolean): Reply {
  const f = s.field!, up = able(thereOf(s)).length > 0; if (up && !f.opened && bladeOut(s, s.worlds[f.world], f.planet)) { f.routed ||= routed; f.step = 'shut'; f.run = null; f.clash = null; f.next = null; return { ok: true }; }
  const e = up ? onWayHome(s) : undefined; if (!e) return goHome(s, routed || f.routed); f.routed = routed; f.wayHome = true; f.next = null; f.pip = 0; f.seen.push(e.id); f.clash = null; f.run = startScene(s, e.id, stageOf(s)); f.step = 'scene'; return { ok: true };
}
export interface WayOut { how: 'mend' | 'home' | 'wait'; reply: Reply; who?: Odds[]; wait?: number }
const MEND: Check = { skill: 'craft', diff: 0, tags: ['tech', 'lattice'] };
export function waysOut(s: GameState): WayOut[] {
  const f = s.field; if (f?.step !== 'shut') return [];
  const who = leads(s, able(thereOf(s)), MEND, { par: parOf(s, stageOf(s)), kits: f.kits, approach: f.approach, lessons: s.lessons });
  return [
    { how: 'mend', who, reply: f.routed ? no('They are still standing round it.') : f.tried ? no('We have tried. It is beyond us here.') : { ok: true } },
    { how: 'home', reply: s.openings < 1 ? no('The gate is still charging.') : { ok: true } },
    { how: 'wait', wait: Math.ceil(Math.min(nextWindow(s), BAL.blade.waitMost)), reply: s.openings < 1 ? { ok: true } : no('A gate window is charged. Home can open the gate now.') },
  ];
}
export function openGate(s: GameState, how: WayOut['how'], lead?: string): Reply {
  const way = waysOut(s).find(w => w.how === how); if (!way) return no('The gate is not shut.'); if (!way.reply.ok) return way.reply;
  const f = s.field!, team = thereOf(s);
  if (how === 'mend') {
    const o = lead ? way.who!.find(k => k.lead.id === lead) : way.who![0]; if (!o) return no('They cannot do this one.'); longer(f); f.tried = true; const { band } = rollBand(s, o);
    if (band === 'triumph' || band === 'success') { mendBlade(s.worlds[f.world], f.planet); return finish(s, f.routed); }
    strain(o.lead, 1); if (band === 'failure') return { ok: true };
  } else {
    if (how === 'home') s.openings--; else { longer(f); for (const c of team) strain(c, BAL.blade.strain); s.owed += way.wait!; s.charge = 0; s.drain = (s.drain ?? 0) + way.wait!; }
    s.echo = clamp(s.echo + echoOf(s, 'quiet', team.length)); s.stats.openings++;
  }
  f.opened = true; return leave(s, f.routed);
}
/** Chance that somebody who is down lives, if the team turns back now. Shown before every step further in. */
export const survival = (s: GameState, c: Crew, more = 0) => { const f = s.field!; return surviveParts(s, c, { danger: s.worlds[f.world].tier, team: beside(s, c), extra: carried(f.kits, f.approach), pressed: (f.down[c.id] ?? 0) + more }); };
/** The gate closes behind them. */
function goHome(s: GameState, routed: boolean): Reply {
  const f = s.field!, w = standing(s), sys = s.worlds[f.world], team = teamOf(s), lines: Change[] = [], say = (text: string, tone: Change['tone'], kind: string) => lines.push({ text, tone, kind }), extra = carried(f.kits, f.approach), none = !able(thereOf(s)).length; salve(s); f.routed = routed; f.run = null; f.clash = null; f.next = null; f.step = 'over';
  if (routed) { s.mandate = clamp(s.mandate + BAL.mandate.rout); say(`Mandate \u2212${-BAL.mandate.rout}: the team was driven back`, 'bad', 'rout'); }
  // everyone's odds first, then the dice: whoever dies first does not change the odds of the next
  const down = team.filter(c => c.state === 'away' && c.hp <= 0).map(c => ({ c, p: { danger: w.tier, team: [...beside(s, c)], extra, pressed: f.down[c.id] ?? 0 } })); for (const { c, p } of down) { const r = settleDown(s, c, p, w.name); lines.push(...r.changes); if (r.alive && none && !f.through?.includes(c.id) && chance(s, BAL.leftBehind)) { goMissing(s, c, w); say(`${c.short} did not make it back to the gate`, 'bad', 'missing'); } }
  const home = team.filter(c => c.state === 'away'), bonus = 1 + sum(s, 'haul', [...extra, ...shared(home)]) / 100;
  for (const k of Object.keys(f.haul.res) as Res[]) { const n = Math.round(f.haul.res[k]! * bonus); if (n) { gain(s, k, n); say(`+${n} ${RES_NAME[k]}`, 'good', k); } }
  for (const r of f.haul.relics) { giveRelic(s, r); say(RELICS[r].name, 'good', 'relic'); } for (const k of f.haul.kits) if (!s.kits.includes(k)) { s.kits.push(k); say(KITS[k].name, 'good', 'kit'); }
  if (f.haul.study) { const id = s.study.current; if (id) { s.study.points[id] = (s.study.points[id] ?? 0) + f.haul.study; say(`+${f.haul.study} Research into ${TOPICS[id].name}`, 'good', 'insight'); } else { gain(s, 'insight', f.haul.study); say(`+${f.haul.study} Research`, 'good', 'insight'); } }
  for (const [b, n] of Object.entries(f.haul.findings ?? {}) as [BiomeId, number][]) learn(s, b, n * quickness(s));
  settle(s, home); if (f.haul.chords && home.length) { const more = learnNear(s, w.i, f.haul.chords); f.haul.chords = 0; if (more.length) { f.told!.push({ text: `${more.length === 1 ? 'New address' : 'New addresses'}: ${list(more.map(o => o.name))}`, tone: 'good', kind: 'chord' }); f.found!.push(...more.map(o => o.i)); } }
  lines.push(...f.told!); const spot = sys.planets[w.planet]; apply(s, [['strain', 'all', BAL.strain.trip]], { team: home, extra });
  for (const c of home) { const bed = bedTime(s, c), stay = f.stay?.[c.id]; if (stay) { c.left = stay; say(`${c.short} stays behind for ${span(stay)}`, 'plain', 'crew'); } else if (bed) { c.state = 'hurt'; c.left = bed; say(`${c.short}: in bed for ${span(bed)}`, 'bad', 'wound'); } else { c.state = 'ready'; c.left = 0; if (c.strain >= BAL.strain.tired) say(`${c.short} is worn out`, 'bad', 'strain'); } }
  lines.push(...bondAll(s, home)); const lost = team.filter(c => c.state === 'dead' || c.state === 'missing'); spot.last = `Week ${s.week}: ${lost.length ? `${list(lost.map(c => c.short))} ${lost[0].state === 'dead' ? 'died' : 'went missing'}` : home.some(c => c.state === 'hurt') ? `${list(home.filter(c => c.state === 'hurt').map(c => c.short))} hurt` : 'everyone back'}${Object.entries(f.haul.res).filter(([, n]) => n).map(([k, n]) => `, ${n} ${RES_NAME[k as Res]}`).join('')}`;
  f.report = { title: !home.length ? 'Nobody came back' : lost.length ? 'Back, but not all of them' : routed ? 'Driven back' : 'Everybody is back', lines, routed, levelled: f.levelled!, found: f.found! }; return { ok: true };
}
/** What a mission takes at home: the clock stands still while the player thinks, and catches up when they are back. */
export const tripTime = (a: Approach): number => BAL.approach[a].stages * BAL.clock.situation;
export function fieldClose(s: GameState): Reply { if (s.field?.step !== 'over') return no('The team is still out there.'); s.owed += Math.max(1, s.field.stage + (s.field.before ?? 0)) * BAL.clock.situation; s.flags.walked = s.field.world + 1; s.field = null; const e = EPISODES.find(k => k.id === 'low_water'); if (e && s.stats.trips === 1 && !s.done.includes(e.id) && !s.queue.length) s.queue.push({ type: 'scene', run: startScene(s, e.id, {}) }); return { ok: true }; }

// ---- planning ------------------------------------------------------------------------------------------------
export interface Ask { skill: Skill; /** 0-3 dots: how often this place asks for it. */ dots: number; share: number; chance: number; /** Who would lead it. */ lead: string }
/** What this world tends to ask for, and how this team would do. Built from the real deck, so it never lies. */
export function asks(s: GameState, w: Place, team: Crew[], approach: Approach = 'standard', kits: KitId[] = []): Ask[] {
  const tally = new Map<Skill, { v: number; diffs: number[] }>(SKILLS.map(k => [k, { v: 0, diffs: [] }])); let all = 0; const add = (c: Check, v: number) => { const t = tally.get(c.skill)!; t.v += v; t.diffs.push(c.diff); all += v; };
  for (const { e, v } of deck(s, w, undefined, approach)) { const checks = (e.nodes ? Object.values(e.nodes) : [{ options: e.options ?? [] }]).flatMap(n => n.options).filter(o => o.check); for (const o of checks) add(o.check!, v / checks.length); }
  // half of what a place asks for is what places like it always ask for
  for (const k of BIOMES[w.biome].asks) tally.get(k)!.v += all * 0.25 || 1; all = all * 1.5 || 2;
  const sources = team.length ? common(s) : [], ctx = { par: BAL.par.world[w.tier - 1] + BAL.difficulty[s.difficulty].par, kits, approach, lessons: s.lessons, all: sources };
  return SKILLS.map(skill => { const t = tally.get(skill)!, share = t.v / all, mid = [...t.diffs].sort((a, b) => a - b)[Math.floor(t.diffs.length / 2)] ?? 0, o = team.length ? odds(s, team, { skill, diff: mid }, ctx) : null; return { skill, share, dots: share <= 0.05 ? 0 : share < 0.18 ? 1 : share < 0.3 ? 2 : 3, chance: o?.chance ?? 0, lead: o?.lead.id ?? '' }; });
}
/** One number for the planner: how often this team would do well there. */
export const teamChance = (s: GameState, w: Place, team: Crew[], approach: Approach = 'standard', kits: KitId[] = []): number => (team.length ? Math.round(asks(s, w, team, approach, kits).reduce((n, a) => n + a.share * a.chance, 0)) : 0);
/** The best team we could send right now: good at what the place asks for, and rested. */
export function suggest(s: GameState, w: Place): Crew[] {
  const pool = willing(s), size = Math.min(teamCap(s), pool.length, w.tier >= 3 ? 4 : 3), need = asks(s, w, []).filter(a => a.share > 0), team: Crew[] = [], table = new Map(pool.map(c => [c, need.map(a => skillOf(c, a.skill))]));
  const worth = (t: Crew[]) => need.reduce((n, a, i) => n + a.share * weigh(t.map(c => table.get(c)![i]).sort((x, y) => y - x)), 0) - t.reduce((n, c) => n + c.strain * 0.25, 0) + new Set(t.map(c => c.role)).size * 0.12 + (t.some(c => c.role === 'medic') ? 0.2 * w.tier : 0);
  while (team.length < size) { const best = pool.filter(c => !team.includes(c)).map(c => ({ c, v: worth([...team, c]) })).sort((a, b) => b.v - a.v || a.c.id.localeCompare(b.c.id))[0]; if (!best) break; team.push(best.c); } return team;
}
/** Kits that suit this world best. */
export function suggestKits(s: GameState, w: Place, team: Crew[], approach: Approach): KitId[] {
  if (!kitSlots(s) || !s.kits.length) return []; const tags = new Map<Tag, number>(); let all = 0; for (const { e, v } of deck(s, w, undefined, approach)) for (const o of (e.nodes ? Object.values(e.nodes) : [{ options: e.options ?? [] }]).flatMap(n => n.options)) for (const t of o.check?.tags ?? []) { tags.set(t, (tags.get(t) ?? 0) + v); all += v; }
  const skills = new Map(asks(s, w, team, approach).map(a => [a.skill, a.share])), worth = (k: KitId): number => KITS[k].mods.reduce((n, m) => n + (m.on === 'check' ? m.v * (m.tag ? (tags.get(m.tag) ?? 0) / Math.max(1, all) : m.skill ? skills.get(m.skill) ?? 0 : 1) : m.on === 'survive' ? m.v * 0.04 * w.tier : m.on === 'armour' ? m.v * 0.05 * w.tier : m.on === 'haul' ? m.v * 0.2 : m.on === 'salve' ? m.v * w.tier : 0), 0);
  return [...s.kits].map(k => ({ k, v: worth(k) })).sort((a, b) => b.v - a.v).slice(0, kitSlots(s)).map(o => o.k);
}
export const hazardOf = (w: Pick<Place, 'biome'>): string => BIOMES[w.biome].hazard;
export { castOf, nodeOf, optionViews, perilOf, here, skillOf, apply };
