// The world while the clock runs: what the powers do, who comes to the door, how far the silence has moved. Everything has its own
// moment in the week. The clock stands still as soon as something needs the player.
import { BAL } from '../content/balance.ts';
import { callOf, ring, withdraw } from './calls.ts';
import { FOES } from '../content/foes.ts';
import { LASTING } from '../content/story.ts';
import { ROOMS } from '../content/rooms.ts';
import type { FoeDef, LastingDef } from './defs.ts';
import { closing, fight, forecast, newClash } from './clash.ts';
import { apply, gain } from './fx.ts';
import { lookRound } from './ground.ts';
import { broke, echoWeek, incomeOf, mandateDrift } from './income.ts';
import { labour, paceOf, underWay, type Pace, type Tell } from './labour.ts';
import { sum, working } from './mods.ts';
import { able, bedTime, byId, clamp, gainXp, here, mourn, recruitFromEarth, rosterCap, settleDown, strain, teamCap } from './people.ts';
import { lapse, powerDay, powerIds, quarrel, say } from './powers.ts';
import { listener, resident, sendHome, tradeWeek, warning } from './purpose.ts';
import { chance, pick, weighted } from './rng.ts';
import { episode, expire, lastLit, minded, overdue, post, silentNear, tellStory } from './story.ts';
import { note } from './text.ts';
import { DAY, now, span, WEEK, weeks } from './time.ts';
import type { Change, Clash, Crew, FoeId, GameState, LastingId, Meter, News, Reply, Res, StationEvent, TacticId, World } from './types.ts';
import { SCENES } from '../content/index.ts';

export { chargeTime, echoDrift, incomeLines, incomeOf, mandateDrift, nextWindow, windowsFor, windowsMost, type Line } from './income.ts';

// ---- raids ---------------------------------------------------------------------------------------------------
/** The chance in a hundred of an attack within a week, as loud as we are now. */
export const raidOdds = (s: GameState): number => (s.week < BAL.raid.earliest || s.raidRest > 0 || s.powers.escheat.treaties.includes('stay') ? 0 : Math.max(0, Math.min(BAL.raid.most, Math.round((s.echo - BAL.raid.from) * BAL.raid.perEcho * (1 + sum(s, 'raid_odds') / 100) * BAL.difficulty[s.difficulty].raids))));
export const defenders = (s: GameState): Crew[] => here(s).filter(c => c.state !== 'away' && c.state !== 'posted' && c.state !== 'hurt' && c.hp > 0);
export const defenderCap = (s: GameState): number => teamCap(s) + 1;
export const bestDefenders = (s: GameState): Crew[] => [...defenders(s)].sort((a, b) => b.skill.force * 2 + b.skill.scout + b.hp - (a.skill.force * 2 + a.skill.scout + a.hp)).slice(0, defenderCap(s));
function raidFoe(s: GameState): FoeId { const tier = s.season, list = (Object.keys(FOES) as FoeId[]).filter(f => (FOES[f] as FoeDef).tags.includes('law') && (FOES[f] as FoeDef).tier[0] <= tier + 1 && (FOES[f] as FoeDef).tier[1] >= tier); return weighted(s, list.length ? list : (Object.keys(FOES) as FoeId[]), () => 1)!; }
export function startRaid(s: GameState, foe?: FoeId, more: { strength?: number; resolve?: number; scene?: boolean } = {}): void {
  const id = foe ?? raidFoe(s); s.raid = { foe: id, strength: more.strength ?? 0, resolve: (more.resolve ?? 0) - sum(s, 'raid_resolve'), defenders: bestDefenders(s).map(c => c.id), step: 'muster', won: false, clash: null, lines: [], flooded: false, scene: !!more.scene }; s.queue.unshift({ type: 'raid' }); s.stats.raids++; s.flags.raid_week = s.week; s.raidRest = weeks(BAL.raid.rest);
}
export const raidTeam = (s: GameState): Crew[] => (s.raid?.defenders ?? []).map(id => byId(s, id)).filter((c): c is Crew => !!c);
/** Would the people at home hold the door if it happened now? */
export function holdOdds(s: GameState, without: string[] = []): number { const team = [...defenders(s)].filter(c => !without.includes(c.id)).sort((a, b) => b.skill.force - a.skill.force).slice(0, defenderCap(s)); if (!team.length) return 0; return forecast(s, raidClash(s, raidGuess(s)), { team }); }
const raidGuess = (s: GameState): FoeId => (Object.keys(FOES) as FoeId[]).filter(f => (FOES[f] as FoeDef).tags.includes('law') && (FOES[f] as FoeDef).tier[0] <= s.season)[0] ?? (Object.keys(FOES) as FoeId[])[0];
const raidClash = (s: GameState, foe: FoeId): Clash => { const seen = s.seen[`foe_${foe}`], c = newClash(s, foe, { danger: BAL.raid.danger[s.season - 1], raid: true, story: !!s.raid?.scene, resolve: -sum(s, 'raid_resolve') }); if (seen === undefined) delete s.seen[`foe_${foe}`]; else s.seen[`foe_${foe}`] = seen; return c; };
export function muster(s: GameState, ids: string[]): Reply { const r = s.raid; if (!r || r.step !== 'muster') return { ok: false, why: 'Nobody is attacking us.' }; const ok = new Set(defenders(s).map(c => c.id)); if (!ids.length) return { ok: false, why: 'Somebody has to hold the gate chamber.' }; if (ids.length > defenderCap(s) || ids.some(i => !ok.has(i))) return { ok: false, why: `At most ${defenderCap(s)} people, all of them able to stand.` }; r.defenders = ids; r.clash = newClash(s, r.foe, { danger: BAL.raid.danger[s.season - 1], raid: true, strength: r.strength, resolve: r.resolve }); r.step = 'clash'; return { ok: true }; }
export function raidFight(s: GameState, id: TacticId, lead?: string): Reply { const r = s.raid, c = r?.clash; if (!r || !c || c.over) return { ok: false, why: 'There is no fight.' }; const team = raidTeam(s), f = fight(s, c, id, { team }, { team }, lead); return f.ok ? { ok: true } : f; }
/** The way out that always works, and always costs. */
export function lastResort(s: GameState): Reply { const r = s.raid; if (!r || r.step === 'over') return { ok: false, why: 'Nobody is attacking us.' }; if (r.scene && defenders(s).length) return { ok: false, why: 'Not this time. There are people in there.' }; r.flooded = true; const c = r.clash; if (c) c.over = 'fled'; endRaid(s, false); return { ok: true }; }
export function endRaid(s: GameState, won: boolean): void {
  const r = s.raid!, say = (text: string, tone: Change['tone'], kind: string) => r.lines.push({ text, tone, kind }), meter = (k: Meter, n: number) => { const b = s[k]; s[k] = clamp(b + n); const d = s[k] - b; if (d) say(`${k === 'wall' ? 'Integrity' : k === 'mandate' ? 'Mandate' : 'Echo'} ${d > 0 ? '+' : '\u2212'}${Math.abs(d)}`, (k === 'echo') === d > 0 ? 'bad' : 'good', k); }; r.won = won; r.step = 'over';
  if (r.scene) { if (won) s.stats.raidsWon++; } // the story says what it means
  else if (won) { s.stats.raidsWon++; meter('mandate', BAL.raid.winMandate); meter('echo', -BAL.raid.winEcho); s.powers.escheat.strength = Math.max(0, s.powers.escheat.strength - BAL.raid.winPower); gain(s, 'supply', BAL.raid.winSupply); say(`+${BAL.raid.winSupply} Supply in gear they left behind`, 'good', 'supply'); }
  else if (r.flooded) { const sluice = working(s, 'sluice'); meter('wall', sluice ? -BAL.raid.floodSluice : -BAL.raid.floodPlain); if (!sluice) breakRoom(s, say); meter('echo', -BAL.raid.winEcho); say(sluice ? 'The gate chamber is open to vacuum. Nothing in it moves' : 'Part of the base went into vacuum with them. It is quiet now', 'plain', 'raid'); }
  else { meter('wall', -BAL.raid.loseWall); meter('mandate', BAL.raid.loseMandate); const n = Math.min(s.res.supply, Math.round(s.res.supply * BAL.raid.loseSupply)); if (n) { s.res.supply -= n; say(`They took ${n} Supply`, 'bad', 'supply'); } breakRoom(s, say); }
  const stood = raidTeam(s); for (const c of stood.filter(p => p.hp <= 0 && p.state !== 'dead')) for (const l of settleDown(s, c, { danger: BAL.raid.danger[s.season - 1], team: stood }, 'Carillon Base').changes) r.lines.push(l);
  for (const c of stood) { if (c.state === 'dead') continue; gainXp(s, c, won ? BAL.xp.raid : Math.round(BAL.xp.raid / 2)); strain(c, 1); const bed = bedTime(s, c); if (bed) { c.state = 'hurt'; c.left = bed; say(`${c.short}: in bed for ${span(bed)}`, 'bad', 'wound'); } }
  note(s, won ? `Attack beaten back: ${FOES[r.foe].name}.` : r.flooded ? 'We vented the gate chamber to stop the attack.' : `The base was breached: ${FOES[r.foe].name}.`, 'raid');
}
function breakRoom(s: GameState, say: (t: string, tone: Change['tone'], k: string) => void): void { const list = s.rooms.filter(r => r && !r.left && !r.broken); if (!list.length) return; const r = pick(s, list)!; r.broken = weeks(BAL.raid.breakWeeks); say(`${ROOMS[r.id].name}: wrecked, ${span(r.broken)} to repair`, 'bad', 'room'); }
export function closeRaid(s: GameState): Reply { const r = s.raid; if (!r) return { ok: false, why: 'Nobody is attacking us.' }; if (r.step === 'clash' && r.clash?.over) { endRaid(s, r.clash.over === 'won' || r.clash.over === 'talked'); if (r.clash.last) { const t = closing(r.clash); if (t) r.lines.unshift({ text: t, tone: 'plain', kind: 'raid' }); } return { ok: true }; } if (r.step !== 'over') return { ok: false, why: 'It is not over yet.' }; s.raid = null; s.queue = s.queue.filter(q => q.type !== 'raid'); const q = s.queue[0]; if (r.scene && q?.type === 'scene' && q.run.fight) { q.run.fought = r.won ? 'won' : 'lost'; const to = r.won ? q.run.fight.win : q.run.fight.lose; delete q.run.fight; if (to) { q.run.node = to; q.run.last = null; } else q.run.last = { ...q.run.last!, goto: '' }; } return { ok: true }; }

// ---- the silence -------------------------------------------------------------------------------------------
/** It goes round these for as long as they are true: a great bell that somebody is minding, a place the story still needs, and people who never used bells. */
export const keptLit = (s: GameState, w: World): boolean => (w.feature === 'great_bell' && minded(s, w)) || !!w.site || (w.minor === 'handfast' && !s.minors.handfast.lost);
/** In what order the systems fall silent: from the rim inwards, and where we keep a lamp lit a little later. Whoever has listened well enough can know this. */
export const nextSilent = (s: GameState): World[] => s.worlds.filter(w => w.kind === 'world' && !w.coda && !w.silent && !keptLit(s, w)).map(w => ({ w, v: w.ring * 1000 - (w.station ? 300 : 0) + ((w.look * 7919 + s.seed) % 600) })).sort((a, b) => b.v - a.v).map(o => o.w);
/** Systems that fall silent in a week, at this moment of the story. */
export function hushPace(s: GameState): number { if (s.season < 3) return 0; const age = s.week - (s.flags.hush_since ?? s.week); return (BAL.hush.rate + Math.max(0, age) * BAL.hush.grow) * (1 - Math.min(BAL.hush.most, sum(s, 'hush'))) * BAL.difficulty[s.difficulty].hush; }
export function silence(s: GameState, w: World, lines: Change[]): void { w.silent = true; s.computer.list = s.computer.list.filter(i => i !== w.i); const had = w.station || w.building; sendBack(s, w, c => lines.push({ text: `${c.short} comes home from ${w.name}`, tone: 'plain', kind: 'crew' })); w.station = 0; w.building = 0; if (w.site) { const id = w.site; w.site = ''; s.threads = s.threads.filter(t => t.id !== id); if (episode(id)?.late) s.later.push({ scene: id, at: now(s) + weeks(1), world: 0, planet: 0 }); else { s.done.push(id); s.flags[`missed_${id}`] = 1; } } if (w.rescue) loseMissing(s, w, lines); if (w.know >= 2) lines.push({ text: `${w.name} has gone silent${had ? ', and our outpost with it' : ''}`, tone: 'bad', kind: 'hush' }); note(s, `${w.name} went silent.`, 'hush'); s.log.at(-1)!.at = w.i; }
function loseMissing(s: GameState, w: World, lines: Change[]): void { for (const id of w.rescue?.crew ?? []) { const c = byId(s, id); if (c?.state === 'missing') { c.state = 'dead'; s.stats.lost++; if (c.lost) c.lost.how = 'never found'; lines.push({ text: `${c.short} was never found`, tone: 'bad', kind: 'death' }); note(s, `${c.name} was never found.`, 'crew'); } } w.rescue = null; }

const sendBack = (s: GameState, w: World, say: (c: Crew) => void): void => { const c = resident(s, w); if (c) { sendHome(c); say(c); } };

// ---- the clock -----------------------------------------------------------------------------------------------
const RES: Res[] = ['supply', 'bellmetal', 'influence'], METERS: Meter[] = ['mandate', 'echo', 'wall'], EPS = 1e-6;
/** When things happen, in seconds from the start of a week. Attacks come at night, whichever night it is. */
const STORY = 4, POST = 92, PATROL = 128, CALL = 140, QUARREL = 66, POWER = (n: number): number => 34 + n * 21, NIGHTS = new Set(Array.from({ length: 7 }, (_, d) => Math.round((d + 0.12) * DAY)));
/** What a second is worth while nothing changes. */
interface Flow extends Pace { res: Record<Res, number>; meter: Record<Meter, number>; hush: number }
const flowOf = (s: GameState): Flow => ({ ...paceOf(s), res: { supply: incomeOf(s, 'supply'), bellmetal: incomeOf(s, 'bellmetal'), influence: incomeOf(s, 'influence'), insight: 0 }, meter: { mandate: mandateDrift(s), echo: echoWeek(s), wall: sum(s, 'mend') }, hush: hushPace(s) });
/** A weekly amount, second by second. Whole units only; the rest waits. True when a unit came or went. */
function drip(s: GameState, k: Res | Meter, perWeek: number, move: (n: number) => void): boolean {
  if (!perWeek) return false; const all = (s.part[k] ?? 0) + perWeek / WEEK, n = all >= 1 - EPS ? Math.floor(all + EPS) : all <= -1 + EPS ? Math.ceil(all - EPS) : 0; s.part[k] = all - n; if (n) move(n); return n !== 0;
}
/** One second in the world. True when the flow has to be worked out again. */
function world(s: GameState, f: Flow, tell: Tell, lines: News[]): boolean {
  let turn = false; const mandate = s.mandate, near = s.season >= 3 && silentNear(s), add = (list: Change[], call = false): void => { if (list.length) turn = true; for (const c of list) lines.push({ ...c, at: now(s), ...(call ? { call } : {}) }); };
  s.second++; if (s.second >= WEEK) { s.second = 0; s.week++; newWeek(s, tell, add); turn = true; }
  // stores and meters
  for (const k of RES) if (drip(s, k, f.res[k], n => gain(s, k, n)) && k === 'supply' && s.res.supply <= 0) turn = true;
  for (const k of METERS) if (drip(s, k, f.meter[k], n => { s[k] = clamp(s[k] + n); })) turn = true; const poor = broke(s); if (poor && !s.flags.rations) { turn = true; tell('Supply has run out. We are on emergency rations, and the Council is watching', 'bad', 'mandate', { call: true }); } if (poor) s.flags.rations = 1; else if (s.flags.rations) { s.flags.rations = 0; turn = true; }
  for (const m of [25, 10]) if (mandate > m && s.mandate <= m) tell(`Mandate is down to ${m}. At nothing the Council seals the shaft`, 'bad', 'mandate', { call: true });
  if (s.raidRest > 0) s.raidRest--;
  // the silence
  if (s.season >= 3) { s.flags.hush_since ??= s.week; s.hushRate = f.hush; s.hush += f.hush / WEEK; while (s.hush >= 1) { s.hush--; const w = nextSilent(s)[0]; if (!w) break; const ours = w.station > 0 || w.building > 0 || !!w.rescue || !!w.site, gone: Change[] = []; silence(s, w, gone); const lit = lastLit(s).length; if (w.ring === 1 && lit) gone.push({ text: `${lit === 1 ? 'One system' : `${lit} systems`} next to us still lit. When the last goes dark, it is over`, tone: 'bad', kind: 'hush' }); add(gone, ours || w.ring === 1); if (!near && silentNear(s)) tell('The whole outer half of the Lattice is dark. The Silence is coming for us next', 'bad', 'hush', { call: true, to: { to: 'endings' } }); turn = true; } if (!lastLit(s).length) { s.queue.push({ type: 'ending', id: 'silenced' }); return true; } }
  // whatever runs out
  const at = now(s); for (const w of s.worlds) if (w.rescue) { w.rescue.left--; if (w.rescue.left === BAL.clock.last) tell(`The air on ${w.name} lasts another ${span(BAL.clock.last)}`, 'bad', 'missing', { call: true, to: { to: 'world', world: w.i, planet: w.rescue.on } }); if (w.rescue.left <= 0) { const gone: Change[] = []; loseMissing(s, w, gone); add(gone, true); } }
  // our word to the Stillwrights is weighed once a week, when a loud night has had time to die away
  if (s.second === 0 && s.lasting.promise !== undefined && s.echo > (s.flags.promise_echo ?? 100)) { delete s.lasting.promise; s.choices.quiet = 'broken'; say(s, 'stillwright', -BAL.powers.wordBroken, 'You broke your word'); tell(`Echo rose above ${s.flags.promise_echo}. We broke our word to the Stillwrights`, 'bad', 'lasting', { call: true, to: { to: 'power', power: 'stillwright' } }); turn = true; }
  for (const id of Object.keys(s.lasting) as LastingId[]) if (s.lasting[id] && s.lasting[id]! <= at) { delete s.lasting[id]; const d = LASTING[id] as LastingDef; tell(`Over: ${d.name.toLowerCase()}`, d.good ? 'bad' : 'good', 'lasting'); add(apply(s, d.after, { team: here(s) })); turn = true; }
  if (lapse(s, tell)) turn = true; add(withdraw(s)); add(expire(s)); for (const c of s.cards) if (c.until === at + BAL.clock.soon) tell(`"${SCENES[c.scene].title}" wants an answer within ${span(BAL.clock.soon)}`, 'plain', 'card', { call: true, to: { to: 'card', card: c.id } });
  for (const k of s.threads) { const e = episode(k.id); if (e?.expires && k.since + weeks(e.expires) === at + BAL.clock.last) tell(`"${e.title}" waits another ${span(BAL.clock.last)}, and no longer`, 'bad', 'story', { call: true, to: { to: 'world', world: k.world } }); } const asked = new Set(s.threads.map(k => k.id)), lying = new Set(s.cards.map(c => c.id)); add(overdue(s), true);
  // everybody has a day of the week
  const t = s.second; if (t === STORY) tellStory(s); if (t === POST) post(s); if (t === CALL) ring(s);
  // whatever is new on the desk or on the map is said out loud
  for (const k of s.threads) if (!asked.has(k.id)) { const w = s.worlds[k.world]; tell(`A question that needs a team, on ${w.planets[w.siteOn]?.name ?? w.name}: ${episode(k.id)?.title}`, 'plain', 'story', { call: true, to: { to: 'world', world: k.world, planet: w.siteOn } }); }
  for (const c of s.cards) if (!lying.has(c.id)) tell(callOf(c.scene) ? `${s.worlds[c.world].name} is calling: ${SCENES[c.scene].title}` : `A message: ${SCENES[c.scene].title}`, 'plain', 'card', { call: true, to: { to: 'card', card: c.id } });
  powerIds.forEach((id, n) => { if (t === POWER(n)) { powerDay(s, id, tell); turn = true; } }); if (t === QUARREL) { quarrel(s, tell); turn = true; }
  if (t === PATROL) stripped(s, tell); for (const w of s.worlds) if (w.station === 1 && t === (w.i * 17) % WEEK) lookRound(w);
  if (NIGHTS.has(t) && !s.queue.length && !s.coming) { const p = raidOdds(s) / 100; if (p > 0 && chance(s, 100 * (1 - (1 - p) ** (1 / 7)))) approach(s, tell); }
  if (s.coming && s.coming.at <= now(s) && !s.queue.length) { if (s.powers.escheat.treaties.includes('stay')) { delete s.coming; tell('The wardens have had their tribute, and turn back', 'good', 'raid'); } else { const { foe } = s.coming; delete s.coming; startRaid(s, foe); } }
  if (s.mandate <= 0) s.queue.push({ type: 'ending', id: 'closed' }); else if (s.wall <= 0) s.queue.push({ type: 'ending', id: 'drowned' });
  return turn;
}
function approach(s: GameState, tell: Tell): void {
  const lead = warning(s); if (!lead) { startRaid(s); return; } const foe = raidFoe(s); let at = now(s) + Math.floor(lead); while (!NIGHTS.has(at % WEEK)) at++; s.coming = { at, foe }; tell(`The listening post on ${listener(s)!.name} hears them: ${FOES[foe].name}, at our gate in ${span(at - now(s))}`, 'bad', 'raid', { call: true, to: { to: 'station' } });
}
/** Monday, midnight: seasons turn, new files arrive from Earth, and people get over things. */
function newWeek(s: GameState, tell: Tell, add: (list: Change[]) => void): void {
  if (s.season === 1 && s.week >= BAL.story.seasonTwo) { s.season = 2; s.queue.push({ type: 'season', n: 2 }); } if (s.season === 2 && s.week >= BAL.story.seasonThree) { s.season = 3; s.queue.push({ type: 'season', n: 3 }); } if (s.season >= 3) s.flags.hush_seen = 1;
  add(mourn(s)); tradeWeek(s, text => tell(text, 'good', 'station', { call: true })); if (s.week % BAL.recruit.every === 0) { s.candidates = []; if (s.week >= BAL.recruit.from) { for (let i = 0; i < BAL.recruit.offers; i++) s.candidates.push(recruitFromEarth(s)); tell('New personnel files from the Council', 'plain', 'crew', { to: { to: 'crew' } }); } }
  if (here(s).length < BAL.recruit.floor && here(s).length < rosterCap(s)) { const c = recruitFromEarth(s); s.crew.push(c); tell(`${c.name} has been sent down to us. We did not have to ask`, 'good', 'crew', { to: { to: 'person', crew: c.id } }); }
}
/** Once a week wardens may find one of our outposts. */
function stripped(s: GameState, tell: Tell): void { for (const w of s.worlds) if (w.station === 1 && !w.silent && !w.coda && chance(s, BAL.raid.station * (s.echo / 100) * (s.powers.escheat.treaties.includes('stay') ? 0 : 1) * Math.max(0.2, 1 - sum(s, 'defence') / 60))) { sendBack(s, w, c => tell(`${c.short} comes home from ${w.name}`, 'bad', 'crew', { to: { to: 'person', crew: c.id } })); w.station = 0; w.building = weeks(1); tell(`Wardens stripped our outpost on ${w.name}. ${span(w.building)} to get it running again`, 'bad', 'raid', { call: true, to: { to: 'world', world: w.i } }); } }

/** Why the clock cannot run now, if it cannot. */
export function clockReply(s: GameState): Reply { if (s.ending) return { ok: false, why: 'It is over.' }; if (s.field) return { ok: false, why: 'The clock at home waits for the team.' }; if (s.queue.length || s.raid) return { ok: false, why: 'Something needs your answer first.' }; return { ok: true }; }
export interface Passed { /** Seconds that really went by. */ passed: number; lines: News[] }
/** Let so many seconds go by. Stops early when something takes over the screen, or when somebody should have a look. */
export function pass(s: GameState, seconds: number): Reply & Partial<Passed> {
  const ok = clockReply(s); if (!ok.ok) return ok; const lines: News[] = [], tell: Tell = (text, tone, kind, more) => { lines.push({ text, tone, kind, at: now(s), ...more }); }; let f = flowOf(s), n = 0;
  while (n < seconds) { n++; const a = labour(s, f, tell), b = world(s, f, tell, lines); if (s.queue.length || lines.some(l => l.call)) break; if (a || b) f = flowOf(s); }
  s.owed = Math.max(0, s.owed - n); s.alone = Math.min(BAL.clock.alone.most, s.alone + n * BAL.clock.alone.gain); return { ok: true, passed: n, lines };
}
/** The player was not there. Work that was under way goes on by the real clock, for as long as the base can manage alone; the calendar
 *  stands still, and nothing bad can happen. Without that limit the best way to play would be not to play. */
export function away(s: GameState, seconds: number): Reply & Partial<Passed> {
  if (s.ending) return { ok: false, why: 'It is over.' }; if (s.raid) return { ok: true, passed: 0, lines: [] }; // nobody sleeps through an attack
  const lines: News[] = [], tell: Tell = (text, tone, kind, more) => { lines.push({ text, tone, kind, at: now(s), ...more, call: false }); }; let p = paceOf(s), n = 0; const most = Math.floor(Math.min(seconds, s.alone));
  while (n < most && underWay(s)) { n++; if (labour(s, p, tell, true)) p = paceOf(s); }
  s.alone -= n;
  return { ok: true, passed: n, lines };
}
export { able };
export type { Reply, StationEvent };
