// The front door. Screens read the state and call these commands; nothing else changes the game.
import { compute, computeFirst, computeShare } from './address.ts';
import { lifeTold, meet, numberShown } from './adviser.ts';
import { numberIds } from '../content/numbers.ts';
import type { NumberId } from '../content/numbers.ts';
import { autoResolve } from './battle/auto.ts';
import { lead, playBattle, type BattleAct, type BattleEvent } from './battle/battle.ts';
import { build as raise, clear as clearWork } from './ground.ts';
import { BAL } from '../content/balance.ts';
import { CREW } from '../content/crew.ts';
import { KITS } from '../content/gear.ts';
import { MINORS, POWERS } from '../content/powers.ts';
import { odds } from './checks.ts';
import type { CrewDef } from './defs.ts';
import { bestPlanet, closeEpisode, comeHome, toHaven, fieldChoose, fieldClose, fieldFight, fieldNext, goOn, launch, openGate, pressOn, stageOf, suggest, suggestKits } from './field.ts';
import { apply } from './fx.ts';
import { placeOf, addCoda, hearCoda, makeMap } from './map.ts';
import { byId, clamp, gainXp, named, perkChoices, takePerk } from './people.ts';
import { breakTreaty, gift, giftReply, minorIds, powerIds, say, sign, treatyReply } from './powers.ts';
import { rollBand } from './checks.ts';
import { choose, sceneOf } from './scene.ts';
import { callOf, stageFor, withdraw } from './calls.ts';
import { build, buildStation, clearRoom, craft, dismiss, moveRoom, recruit, relic, repair, study } from './station.ts';
import { beginFinale } from './story.ts';
import { away, closeRaid, lastResort, muster, pass, raidFight, startRaid } from './week.ts';
import { recall, train } from './training.ts';
import { callBack, choosePurpose, settleIn } from './purpose.ts';
import { now, span, WEEK, weeks } from './time.ts';
import { newClash } from './clash.ts';
import { settle } from './life.ts';
import { startScene } from './scene.ts';
import type { Approach, Change, Course, CrewId, Difficulty, EndingId, GameState, KitId, News, PerkId, PowerId, PurposeId, RelicId, Reply, RoomId, SceneRun, TacticId, TopicId, TreatyId, WorkId } from './types.ts';

export const VERSION = 16;
/** Bring a game that was saved by an earlier version up to date. False when it is too old for that. */
export function upgrade(s: GameState): boolean {
  if (s.version === 4) { addCoda(s); if (s.study.done.includes('long_ring')) hearCoda(s); s.version = 5; }
  if (s.version === 5) { toSeconds(s as unknown as Old); s.version = 6; }
  if (s.version === 6) { s.far = null; s.version = 7; }
  if (s.version === 7) s.version = 8;
  if (s.version === 8) s.version = 9;
  if (s.version === 9) s.version = 10;
  if (s.version === 10) s.version = 11;
  if (s.version === 11) s.version = 12;
  // numbers that were in the bar before they were explained are not explained all at once
  if (s.version === 12) { for (const id of numberIds) if (numberShown(s, id)) meet(s, id); s.version = 13; }
  if (s.version === 13) { s.life = {}; s.version = 14; }
  if (s.version === 14) s.version = 15;
  if (s.version === 15) { s.calls = { next: 0, last: -1, had: [] }; s.version = 16; }
  s.alone ??= BAL.clock.alone.first; if (s.version !== VERSION) return false; settle(s); return true;
}
/** Until version 5 the game moved a week at a time, and everything was counted in weeks. */
interface Old { week: number; second?: number; owed?: number; alone?: number; charge?: number; openings: number; openingsMax?: number; report?: unknown; phase?: string; raidRest: number; rooms: ({ weeks?: number; left?: number; broken: number } | null)[]; crew: OldCrew[]; candidates: OldCrew[]; worlds: { building: number; rescue: { weeks?: number; left?: number } | null; planets: { works: { weeks?: number; left?: number }[] }[] }[]; cards: { until: number }[]; later: { week?: number; at?: number }[]; threads: { since: number }[]; lasting: Record<string, number>; powers: Record<string, { until: Record<string, number> }>; flags: Record<string, number>; field: { stay?: Record<string, number> } | null }
interface OldCrew { weeks?: number; left?: number }
function toSeconds(s: Old): void {
  const at = (week: number): number => (week - 1) * WEEK, turn = (o: { weeks?: number; left?: number }): void => { o.left = weeks(o.weeks ?? 0); delete o.weeks; };
  // an attack came at the end of a week, after everything else that week had happened
  s.second = s.phase === 'night' ? WEEK - 1 : 0; s.owed = 0; s.alone = BAL.clock.alone.first; s.charge = 0; delete s.openingsMax; delete s.report; delete s.phase; s.raidRest = weeks(s.raidRest);
  for (const r of s.rooms) if (r) { turn(r); r.broken = weeks(r.broken); }
  for (const c of [...s.crew, ...s.candidates]) turn(c);
  for (const w of s.worlds) { w.building = weeks(w.building); if (w.rescue) turn(w.rescue); for (const p of w.planets) p.works.forEach(turn); }
  // a last week that counted becomes the moment at which that week ends
  for (const c of s.cards) if (c.until) c.until = at(c.until + 1);
  for (const l of s.later) { l.at = at(l.week ?? s.week); delete l.week; }
  for (const t of s.threads) t.since = at(t.since);
  for (const k of Object.keys(s.lasting)) if (s.lasting[k]) s.lasting[k] = at(s.lasting[k] + 1);
  for (const p of Object.values(s.powers)) for (const k of Object.keys(p.until)) p.until[k] = at(p.until[k]);
  if (s.flags.repaired) s.flags.repaired = at(s.flags.repaired) + 1;
  if (s.field?.stay) for (const k of Object.keys(s.field.stay)) s.field.stay[k] = weeks(s.field.stay[k]);
}
/** `drawn` carries over from earlier campaigns, so the stories you have not read yet come first. */
export function newGame(seed: number, difficulty: Difficulty = 'standard', veteran = false, drawn: Record<string, number> = {}): GameState {
  const s: GameState = {
    version: VERSION, seed, rng: seed | 0, difficulty, week: 1, second: 7, owed: 0, alone: BAL.clock.alone.first, season: 1, res: { ...BAL.start.res }, part: {}, mandate: BAL.start.mandate, echo: BAL.start.echo, wall: 100, openings: BAL.openings.first, charge: 0, worlds: [], crew: [], candidates: [], bonds: {}, nextRecruit: 1,
    rooms: Array.from({ length: 18 }, () => null), far: null, study: { current: null, points: {}, /** How to run a way station is something a water board knows. */ done: ['way_stations'] }, computer: { list: [], share: BAL.address.share, points: {} }, life: {}, kits: (Object.keys(KITS) as KitId[]).filter(k => KITS[k].from === ('start' as string)), relics: [],
    powers: Object.fromEntries(powerIds.map(p => [p, { met: false, seat: 0, strength: BAL.powers.strength[p], opinions: [], treaties: [], until: {}, rival: {} }])) as unknown as GameState['powers'], minors: Object.fromEntries(minorIds.map(m => [m, { met: false, world: 0, steps: 0, friend: false, lost: false }])) as GameState['minors'],
    flags: veteran ? { veteran: 1 } : {}, choices: {}, lasting: {}, later: [], threads: [], done: [], seen: {}, queue: [], cards: [], nextCard: 1, field: null, raid: null, raidRest: 0, hush: 0, hushRate: 0, calls: { next: 0, last: -1, had: [] }, lessons: 0, drawn: { ...drawn }, log: [], stats: { trips: 0, openings: 0, checks: 0, good: 0, lost: 0, saved: 0, raids: 0, raidsWon: 0, found: 0, peak: BAL.start.res.supply }, ending: null,
  };
  makeMap(s); addCoda(s); for (const id of Object.keys(CREW) as CrewId[]) if ((CREW[id] as CrewDef).start) s.crew.push(named(id)); s.log.push({ week: 1, text: 'The gate answered.', kind: 'story' }); return s;
}
const no = (why: string): Reply => ({ ok: false, why });

// ---- scenes that take over the screen --------------------------------------------------------------------------
export const front = (s: GameState) => s.queue[0] ?? null;
export function openCard(s: GameState, id: number): Reply { const c = s.cards.find(k => k.id === id); if (!c) return no('That moment has passed.'); if (callOf(c.scene) && withdraw(s).length && !s.cards.includes(c)) return no('The call has broken off.'); if (s.queue.length) return no('One crisis at a time.'); s.queue.push({ type: 'scene', run: startScene(s, c.scene, stageFor(s, { scene: c.scene, world: c.world, planet: c.planet } as SceneRun), c.world, '', 0, c.planet), card: c.id }); return { ok: true }; }
/** Back to the tray, if nothing has been said yet. */
export function closeCard(s: GameState): Reply { const q = front(s); if (q?.type !== 'scene' || q.card === undefined || q.run.last || (sceneOf(q.run.scene).nodes && q.run.node !== 'start')) return no('It needs an answer now.'); s.queue.shift(); return { ok: true }; }
export function answer(s: GameState, option: string, lead?: string): Reply {
  const q = front(s); if (q?.type !== 'scene' || q.run.last) return no('Nothing to answer.'); const r = choose(s, q.run, option, stageFor(s, q.run), lead); if (!r.ok) return r; if (q.card !== undefined) { s.cards = s.cards.filter(c => c.id !== q.card); q.card = undefined; }
  if (r.x.ending) s.queue.push({ type: 'ending', id: r.x.ending });
  if (r.x.clash) q.run.fight = { foe: r.x.clash.foe, strength: r.x.clash.strength ?? 0, resolve: r.x.clash.resolve ?? 0, win: r.x.clash.win ?? '', lose: r.x.clash.lose ?? '' };
  return { ok: true };
}
/** Continue after reading a result, a season card, or an ending. */
export function proceed(s: GameState): Reply {
  const q = front(s); if (!q) return no('Nothing is waiting.'); if (q.type === 'raid') { const r = closeRaid(s), next = front(s); return r.ok && next?.type === 'scene' && next.run.fought && next.run.last ? proceed(s) : r; } if (q.type === 'season') { s.queue.shift(); return { ok: true }; } if (q.type === 'ending') { s.ending = q.id; s.queue = []; return { ok: true }; }
  const r = q.run; if (!r.last) return no('Choose first.');
  if (r.fight) { startRaid(s, r.fight.foe, { strength: r.fight.strength, resolve: r.fight.resolve, scene: true }); return { ok: true }; } // it goes in front; closing it brings this scene back
  if (r.last.goto) { r.node = r.last.goto; r.last = null; return { ok: true }; } if (r.episode && !s.done.includes(r.scene)) closeEpisode(s, r.scene); s.queue.shift(); return { ok: true };
}

// ---- envoys ------------------------------------------------------------------------------------------------------
export function envoyReply(s: GameState, id: PowerId, crew?: string): Reply { if (!s.powers[id].met) return no('No contact yet.'); if (s.openings < 1) return no('The gate is still charging.'); if (s.res.supply < BAL.envoy.supply) return no(`Needs ${BAL.envoy.supply} Supply.`); if ((s.powers[id].until.talk ?? 0) > now(s)) return no(`They have closed the channel. They will talk again in ${span(s.powers[id].until.talk! - now(s))}.`); if (crew && byId(s, crew)?.state !== 'ready') return no('They are not ready.'); return { ok: true }; }
export const envoyOdds = (s: GameState, crew: string) => { const c = byId(s, crew)!; return odds(s, [c], { skill: 'accord', diff: 0, tags: ['talk'] }, { par: BAL.envoy.par }); };
export function envoy(s: GameState, id: PowerId, crew: string): Reply & { lines?: Change[] } {
  const ok = envoyReply(s, id, crew); if (!ok.ok) return ok; const c = byId(s, crew)!, o = envoyOdds(s, crew), { band } = rollBand(s, o); s.openings--; s.res.supply -= BAL.envoy.supply; s.echo = clamp(s.echo + 1); c.state = 'resting'; c.left = weeks(1); gainXp(s, c, BAL.xp.stage + BAL.xp.lead); const v = BAL.envoy.gain[band]; say(s, id, v, v > 0 ? 'Your envoys' : 'An envoy who gave offence'); s.res.influence += band === 'triumph' ? 2 : band === 'success' ? 1 : 0;
  const text = { triumph: `${c.short} came back with a sealed gift and a frequency to call them on.`, success: `${c.short} was heard to the end, and told to come again.`, setback: `${c.short} was heard. They promised nothing.`, failure: `${c.short} named one of their dead aloud, and was escorted back to the gate.` }[band]; return { ok: true, lines: [{ text, tone: v > 0 ? 'good' : 'bad', kind: id }, { text: `${POWERS[id].name} ${v > 0 ? '+' : '\u2212'}${Math.abs(v)}`, tone: v > 0 ? 'good' : 'bad', kind: id }] };
}

// ---- commands ------------------------------------------------------------------------------------------------------
export type Command =
  | { do: 'launch'; world: number; /** Left out: wherever something is waiting. */ planet?: number; team: string[]; approach: Approach; kits: KitId[] } | { do: 'field_choose'; option: string; lead?: string } | { do: 'field_fight'; tactic: TacticId; lead?: string } | { do: 'field_next' } | { do: 'press_on' } | { do: 'come_home' } /** From the gate where the team stands to another one. */ | { do: 'go_on'; world: number; planet?: number; approach: Approach } | { do: 'field_close' }
  /** Lead the fight that is about to begin. */ | { do: 'lead' } | { do: 'battle'; act: BattleAct } | { do: 'auto' }
  | { do: 'open_gate'; how: 'mend' | 'home' | 'wait'; lead?: string }
  /** The adviser's line about the first life has been on screen. */ | { do: 'life_told' }
  /** A number of the top bar has been explained. */ | { do: 'meet'; number: NumberId; /** Its card was closed. */ card?: boolean }
  /** The surface has been shown where to begin. */ | { do: 'seen_ground' }
  | { do: 'open_card'; card: number } | { do: 'close_card' } | { do: 'answer'; option: string; lead?: string } | { do: 'proceed' }
  | { do: 'build'; slot: number; room: RoomId } | { do: 'move_room'; from: number; to: number } | { do: 'clear_room'; slot: number } | { do: 'repair' } | { do: 'study'; topic: TopicId } | { do: 'relic'; relic: RelicId; what: 'study' | 'keep' | 'return' } | { do: 'craft'; kit: KitId }
  | { do: 'recruit'; crew: string } | { do: 'dismiss'; crew: string } | { do: 'perk'; crew: string; perk: PerkId } | { do: 'way_station'; world: number; crew: string }
  /** Put somebody to training in the Training hall, or call them back. */ | { do: 'train'; who: string; course: Course } | { do: 'recall'; who: string }
  /** Build something on a planet, or take it down. */ | { do: 'work'; world: number; planet: number; at: number; work: WorkId } | { do: 'clear_work'; world: number; planet: number; at: number }
  /** The address computer: put a signal in line or take it out, move it to the front, or change its share of our Research. */ | { do: 'compute'; world: number } | { do: 'compute_first'; world: number } | { do: 'compute_share'; share: number }
  | { do: 'purpose'; world: number; purpose: PurposeId; crew?: string } | { do: 'settle_in'; world: number; crew: string } | { do: 'call_back'; world: number } | { do: 'to_haven'; world: number }
  | { do: 'treaty'; power: PowerId; treaty: TreatyId } | { do: 'break_treaty'; power: PowerId; treaty: TreatyId } | { do: 'gift'; power: PowerId } | { do: 'envoy'; power: PowerId; crew: string }
  | { do: 'muster'; team: string[] } | { do: 'raid_fight'; tactic: TacticId; lead?: string } | { do: 'last_resort' } | { do: 'finale'; route: 'quiet_title' | 'rounds' | 'foreclosure' | 'high_water' }
  /** The clock: so many seconds go by. `away`: they went by while nobody was at the controls. */ | { do: 'pass'; seconds: number } | { do: 'away'; seconds: number };
/** Commands that roll no dice. The screen may offer to undo these for a while. */
export const UNDOABLE = new Set<Command['do']>(['build', 'move_room', 'clear_room', 'repair', 'study', 'relic', 'craft', 'recruit', 'dismiss', 'perk', 'way_station', 'work', 'clear_work', 'compute', 'compute_first', 'compute_share', 'treaty', 'break_treaty', 'gift', 'train', 'recall', 'purpose', 'settle_in', 'call_back']);
export function run(s: GameState, c: Command): Reply & { lines?: (Change | News)[]; passed?: number; events?: BattleEvent[] } {
  if (s.ending) return no('It is over.');
  switch (c.do) {
    case 'launch': { if (s.queue.length) return no('Something needs your answer first.'); const team = c.team.map(i => byId(s, i)).filter(p => !!p); return launch(s, placeOf(s.worlds[c.world], c.planet ?? bestPlanet(s, s.worlds[c.world])), team, c.approach, c.kits); }
    case 'field_choose': return fieldChoose(s, c.option, c.lead); case 'field_fight': { const r = fieldFight(s, c.tactic, c.lead); if (r.ok) s.flags.fought = 1; return r; } case 'field_next': return fieldNext(s); case 'auto': { const r = autoResolve(s); if (r.ok) s.flags.fought = 1; return r; } case 'lead': return lead(s); case 'battle': return playBattle(s, c.act); case 'press_on': return pressOn(s); case 'come_home': return comeHome(s); case 'go_on': return goOn(s, placeOf(s.worlds[c.world], c.planet ?? bestPlanet(s, s.worlds[c.world])), c.approach); case 'field_close': return fieldClose(s); case 'open_gate': return openGate(s, c.how, c.lead);
    case 'meet': meet(s, c.number, c.card); return { ok: true }; case 'seen_ground': s.flags.met_ground = 1; return { ok: true }; case 'life_told': lifeTold(s); return { ok: true };
    case 'open_card': return openCard(s, c.card); case 'close_card': return closeCard(s); case 'answer': return answer(s, c.option, c.lead); case 'proceed': return proceed(s);
    case 'build': return build(s, c.slot, c.room); case 'move_room': return moveRoom(s, c.from, c.to); case 'clear_room': return clearRoom(s, c.slot); case 'repair': return repair(s); case 'work': return raise(s, s.worlds[c.world], c.planet, c.at, c.work); case 'clear_work': return clearWork(s, s.worlds[c.world], c.planet, c.at); case 'compute': return compute(s, s.worlds[c.world]); // the work itself takes time
    case 'compute_first': return computeFirst(s, s.worlds[c.world]); case 'compute_share': return computeShare(s, c.share); case 'study': return study(s, c.topic); case 'relic': return relic(s, c.relic, c.what); case 'craft': return craft(s, c.kit);
    case 'recruit': return recruit(s, c.crew); case 'dismiss': return dismiss(s, c.crew); case 'perk': { const p = byId(s, c.crew); return p && takePerk(s, p, c.perk) ? { ok: true } : no('That is not an option for them.'); } case 'train': return train(s, c.who, c.course); case 'recall': return recall(s, c.who); case 'way_station': { const p = byId(s, c.crew); return p ? buildStation(s, s.worlds[c.world], p) : no('Somebody has to stay there and hold it.'); }
    case 'purpose': return choosePurpose(s, s.worlds[c.world], c.purpose, c.crew); case 'settle_in': return settleIn(s, s.worlds[c.world], c.crew); case 'call_back': return callBack(s, s.worlds[c.world]); case 'to_haven': return toHaven(s, s.worlds[c.world]);
    case 'treaty': { const r = treatyReply(s, c.power, c.treaty); return r.ok ? { ok: true, lines: apply(s, sign(s, c.power, c.treaty), { team: [] }) } : r; } case 'break_treaty': breakTreaty(s, c.power, c.treaty); return { ok: true }; case 'gift': { const r = giftReply(s, c.power); if (r.ok) gift(s, c.power); return r; } case 'envoy': return envoy(s, c.power, c.crew);
    case 'muster': return muster(s, c.team); case 'raid_fight': { const r = raidFight(s, c.tactic, c.lead); if (r.ok) s.flags.fought = 1; return r; } case 'last_resort': return lastResort(s); case 'finale': return beginFinale(s, c.route); case 'pass': return pass(s, c.seconds); case 'away': return away(s, c.seconds);
  }
}
export { stageOf, suggest, suggestKits, perkChoices, newClash, MINORS };
export type { EndingId };
