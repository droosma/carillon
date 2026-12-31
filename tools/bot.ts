// A player that never gets tired. Used by the balance run and by the tests: it only uses the public commands.
import { BAL } from '../src/content/balance.ts';
import { stageFor } from '../src/core/calls.ts';
import { gap } from '../src/core/hex.ts';
import { advise, reachable, shown } from '../src/core/adviser.ts';
import { sensibleTactic } from '../src/core/battle/auto.ts';
import { tacticViews } from '../src/core/clash.ts';
import { havens, havenReply, launchReply, preview, standing, stageOf, suggest, suggestKits, survival, targets, teamChance, thereOf, onward, nearby, onReply, waysOut } from '../src/core/field.ts';
import { front, newGame, perkChoices, run, type Command } from '../src/core/game.ts';
import { signals } from '../src/core/address.ts';
import { could, working, gains, ideas, job, order, places, TILES, total, value as yieldWorth, workIds, workReply } from '../src/core/ground.ts';
import { beside, findings, living, studyPace } from '../src/core/life.ts';
import { here, rosterCap, willing } from '../src/core/people.ts';
import { trainees, trainPlaces, trainReply } from '../src/core/training.ts';
import { ROLES } from '../src/content/crew.ts';
import { giftReply, opinion, powerIds, treatyReply } from '../src/core/powers.ts';
import { buildingsOf, purposeIds, purposeReply, resident } from '../src/core/purpose.ts';
import { now, WEEK } from '../src/core/time.ts';
import { RES_NAME } from '../src/core/fx.ts';
import { optionViews, type OptionView } from '../src/core/scene.ts';
import { buildReply, craftable, fit, relicReply, repairPrice, roomIds, stationReply, topicOpen, topicIds, recruitCost, firstOutpost } from '../src/core/station.ts';
import { endingsShown, routes } from '../src/core/story.ts';
import { bestDefenders, holdOdds, raidOdds, raidTeam } from '../src/core/week.ts';
import { SKILLS, type Clash, type Course, type Crew, type Difficulty, type PurposeId, type GameState, type Res, type Place, type RoleId, type TacticId, type TreatyId, type World, type WorkId } from '../src/core/types.ts';

/** steady: plans like a careful person. eager: loud and greedy. random: picks anything that is allowed. */
export type Style = 'steady' | 'eager' | 'random';
export interface Hooks { step?: (s: GameState, c: Command, ok: boolean, why: string) => void; /** Seconds of thought on the map before every mission, while the clock runs. */ think?: number; /** Nobody is put to training. */ noSchool?: boolean }
/** How often it looks up from the map when nothing calls. */
const LOOK = 30;
const pickFrom = (n: number, r: () => number) => Math.floor(r() * n);

export function play(seed: number, style: Style, difficulty: Difficulty = 'standard', hooks: Hooks = {}, most = 60): GameState {
  return continueFrom(newGame(seed, difficulty), style, seed, hooks, most);
}
/** Take over a game wherever it is. */
export function continueFrom(s: GameState, style: Style, seed: number, hooks: Hooks = {}, most = 60): GameState {
  let q = seed * 7919 + 13; const r = () => { q = (q * 48271) % 2147483647; return q / 2147483647; };
  const act = (c: Command): boolean => { const a = run(s, c); hooks.step?.(s, c, a.ok, a.ok ? '' : a.why); return a.ok; };
  let guard = 0;
  while (!s.ending && s.week <= most) {
    if (++guard > 40000) throw new Error(`stuck in week ${s.week}: field ${s.field?.step}, front ${front(s)?.type}`);
    if (s.field) { field(s, style, r, act); continue; }
    const f = front(s); if (f) { if (f.type === 'scene') { if (f.run.last) act({ do: 'proceed' }); else { const o = best(s, optionViews(s, f.run, stageFor(s, f.run)), style, r); if (!o) throw new Error(`no open option in ${f.run.scene}/${f.run.node}`); act({ do: 'answer', option: o.id }); } } else if (f.type === 'raid') raid(s, style, r, act); else act({ do: 'proceed' }); continue; }
    if (s.owed > 0) { act({ do: 'pass', seconds: s.owed }); continue; }
    if (s.cards.length && (style !== 'random' || r() < 0.3)) { if (act({ do: 'open_card', card: s.cards[0].id })) continue; }
    manage(s, style, r, act, !hooks.noSchool); if (style !== 'random' && s.week % 5 === 0 && s.second < LOOK) advise(s); if (front(s)) continue;
    if (hooks.think && s.openings > 0 && outing(s, style, r)) { act({ do: 'pass', seconds: hooks.think }); if (front(s)) continue; }
    const go = outing(s, style, r); if (go && act(go)) continue; act({ do: 'pass', seconds: LOOK });
  }
  return s;
}
const WORTH: Record<Res, number> = { supply: 1, insight: 1.5, influence: 3, bellmetal: 6 };
const PAID = new RegExp(`([+\\u2212])(\\d+) (${Object.values(RES_NAME).join('|')})`, 'g');
const resNamed = new Map((Object.keys(RES_NAME) as Res[]).map(k => [RES_NAME[k], k]));
export const reward = (text: string): number => { let n = 0; for (const [, sign, v, what] of text.matchAll(PAID)) n += (sign === '+' ? 1 : -1) * Number(v) * WORTH[resNamed.get(what)!]; for (const [, sign, v] of text.matchAll(/Echo ([+\u2212])(\d+)/g)) n -= (sign === '+' ? 1 : -1) * Number(v) * 0.7; if (/(?<!less )strain/.test(text)) n -= 2; if (/relic/.test(text)) n += 9; if (/address/.test(text)) n += 4; if (/new kit/.test(text)) n += 6; if (/joins|friendship/.test(text)) n += 12; return n; };
/** What a failure hurts, in the same coin. Dying is dear. */
const pain = (text: string, hp: number): number => (/goes down/.test(text) ? 14 + (hp > 1 ? 4 : 0) : /(\d) wounds/.test(text) ? 4.5 * Number(text.match(/(\d) wounds/)![1]) : /a wound/.test(text) ? 4 : /shaken/.test(text) ? 1.5 : 0) + (/somebody else one/.test(text) ? 4 : 0) + (/missing|death/.test(text) ? 25 : 0);
const worth = (o: OptionView): number => { const p = o.odds ? o.odds.chance / 100 : 1, good = reward(o.reward) + (/a fight/.test(o.reward) ? 4 : 0), fails = o.odds ? o.fails(o.odds.lead) : ''; return p * 1.08 * good + (1 - p) * 0.4 * (good * 0.5 - 2.5) - (1 - p) * 0.6 * (pain(fails, o.odds?.lead.hp ?? 3) - (/a fight/.test(fails) ? 1 : 0)) - o.cost.reduce((n, c) => n + c[1], 0) + o.crests.reduce((n, c) => n + c.v * 0.3, 0); };
function best(s: GameState, list: OptionView[], style: Style, r: () => number): OptionView | undefined { const open = list.filter(o => o.open); void s; if (style === 'random') return open[pickFrom(open.length, r)]; return [...open].sort((a, b) => worth(b) - worth(a))[0]; }
function fightWith(s: GameState, c: Clash, st: Parameters<typeof sensibleTactic>[2], style: Style, r: () => number): TacticId {
  if (style !== 'random') return sensibleTactic(s, c, st);
  const open = tacticViews(s, c, st).filter(v => v.open); return open[pickFrom(open.length, r)].id;
}
function field(s: GameState, style: Style, r: () => number, act: (c: Command) => boolean): void {
  const f = s.field!; if (f.step === 'over') { act({ do: 'field_close' }); return; } const team = thereOf(s);
  if (f.step === 'shut') { act(wayOut(s, style, r)); return; }
  if (f.step === 'between') { act({ do: style === 'random' ? (r() < 0.5 ? 'press_on' : 'come_home') : wise(s, style) ? 'press_on' : 'come_home' }); return; }
  if (f.step === 'gate') { const rest = style === 'random' ? null : retreat(s); if (rest && act(rest)) return; const to = farther(s, style, r); if (!to || !act(to)) act({ do: 'come_home' }); return; }
  if (f.step === 'clash') { if (f.clash!.over) act({ do: 'field_next' }); else act({ do: 'field_fight', tactic: fightWith(s, f.clash!, stageOf(s), style, r) }); return; }
  if (f.run!.last) { act({ do: 'field_next' }); return; } const o = best(s, optionViews(s, f.run!, stageOf(s)), style, r); if (!o) throw new Error(`no open option in ${f.run!.scene}/${f.run!.node} with ${team.map(c => c.role)}`); act({ do: 'field_choose', option: o.id });
}
/** Out through a shut gate. A window when there is one to spare, a repair when the odds are good, and otherwise patience. */
function wayOut(s: GameState, style: Style, r: () => number): Command {
  const open = waysOut(s).filter(w => w.reply.ok); if (style === 'random') return { do: 'open_gate', how: open[pickFrom(open.length, r)].how };
  const chance = open.find(w => w.how === 'mend')?.who![0].chance ?? 0, sure = chance >= 65 || (chance >= 50 && s.openings < 1 && thereOf(s).every(c => c.hp > 0));
  return { do: 'open_gate', how: sure ? 'mend' : open.some(w => w.how === 'home') ? 'home' : 'wait' };
}
/** Standing at a gate: is it worth going on to the next one without coming home first? Only for people who are whole and rested, and when nobody at home could go instead. */
export function farther(s: GameState, style: Style, r: () => number): Command | null {
  const f = s.field!, team = thereOf(s), stops = f.stops?.length ?? 0, list = onward(s), blind = nearby(s); if (style === 'random') { const all = [...list, ...blind], p = r() < 0.4 ? all[pickFrom(all.length, r)] : undefined; return p ? { do: 'go_on', world: p.i, planet: p.planet, approach: f.approach } : null; }
  const abroad = !!s.worlds[f.world].coda, tired = Math.max(...team.map(c => c.strain)), hurt = team.reduce((n, c) => n + c.maxHp - c.hp, 0); if (stops >= (style === 'eager' || abroad ? 2 : 1) || tired > (style === 'eager' ? 2 : 1) || hurt > (style === 'eager' ? 1 : 0) || (!abroad && s.openings > 0 && willing(s).length >= 3)) return null;
  const here = standing(s), guess = (p: Place): Place => ({ ...here, i: p.i, planet: p.planet, ring: p.ring, tier: Math.min(4, here.tier + 1) as Place['tier'], owner: '', minor: '', feature: '', site: '', rescue: false, seen: false, know: 2 });
  const approach = style === 'eager' ? 'standard' : 'quiet', pick = (choices: { to: Place; p: Place }[]) => choices.sort((a, b) => rough(s, b.p) - rough(s, a.p)).slice(0, 6).filter(o => onReply(s, o.to, approach).ok).map(o => ({ ...o, odds: teamChance(s, o.p, team, approach, f.kits) })).filter(o => o.odds >= (style === 'eager' ? 52 : 60)).sort((a, b) => value(s, b.p, b.odds) - value(s, a.p, a.odds))[0];
  const good = (hurt ? undefined : pick(blind.map(to => ({ to, p: guess(to) })))) ?? pick(list.map(to => ({ to, p: to }))); return good ? { do: 'go_on', world: good.to.i, planet: good.to.planet, approach } : null;
}
function retreat(s: GameState): Command | null {
  const f = s.field!, team = thereOf(s); if (!team.some(c => c.hp < c.maxHp || c.strain >= 3)) return null;
  const w = havens(s).filter(k => havenReply(s, k).ok).sort((a, b) => Number(b.i === f.world) - Number(a.i === f.world) || gap(s.worlds[f.world], a) - gap(s.worlds[f.world], b))[0];
  return w && (w.i === f.world || team.some(c => c.hp < c.maxHp)) ? { do: 'to_haven', world: w.i } : null;
}
/** Look at what is round the corner, and at who is still standing. */
function wise(s: GameState, style: Style): boolean {
  const f = s.field!, n = preview(s)!, team = thereOf(s), up = team.filter(c => c.hp > 0), hurt = team.reduce((k, c) => k + c.maxHp - c.hp, 0), w = standing(s), odds = teamChance(s, w, up, f.approach, f.kits) - n.pip * 7, bold = style === 'eager' ? 12 : 0; if (team.some(c => c.hp <= 0) && survival(s, team.find(c => c.hp <= 0)!, 1).chance < 60 + bold) return false;
  return odds + bold - hurt * (n.peril >= 5 ? 9 : n.peril >= 3 ? 6 : 3) - (n.fight ? 6 : 0) - (up.some(c => c.hp === 1) ? n.peril * 2 : 0) > 38;
}
function raid(s: GameState, style: Style, r: () => number, act: (c: Command) => boolean): void { const k = s.raid!; if (k.step === 'muster') { const d = bestDefenders(s); if (!d.length) act({ do: 'last_resort' }); else act({ do: 'muster', team: d.map(c => c.id) }); return; } if (k.step === 'over' || k.clash?.over) { act({ do: 'proceed' }); return; } const t = raidTeam(s), hp = t.reduce((n, c) => n + c.hp, 0); if (!k.scene && hp <= 2 && k.clash!.resolve > 1) { act({ do: 'last_resort' }); return; } act({ do: 'raid_fight', tactic: fightWith(s, k.clash!, { team: t }, style, r) }); }
/** What a finding a week is worth in a plan, beside what `value` gives for the rest. */
const FINDING = 0.5;
export type Plan = { at: number; id: WorkId }[];
/** What everything on a planet is worth together, in the same coin as the ideas. */
function planWorth(w: World, planet: number): number {
  return w.planets[planet].works.reduce((n, k) => n + yieldWorth(k.id, total(gains(w, planet, k.at, k.id))) + (k.id === 'field_lab' ? FINDING * BAL.life.lab.slice(0, beside(w, planet, k.at)).reduce((sum, v) => sum + v, 0) : 0), 0);
}
/** The best that could stand on a surveyed planet when money and time do not count: it tries every next building on the `width` best plans so far. Nothing is built where something lives. */
export function bestPlan(s: GameState, w: World, planet: number, width = 40): Plan {
  const p = w.planets[planet], had = p.works, spots = order(p).slice(1, p.known).filter(at => !living(w, planet).includes(at));
  const rich: GameState = { ...s, res: { ...s.res, supply: 9999 }, study: { ...s.study, done: [...topicIds] } };
  let beam: { works: typeof had; worth: number }[] = [{ works: [], worth: 0 }], best = beam[0];
  try {
    for (let n = 0; n < places(p); n++) {
      const next = new Map<string, typeof best>();
      for (const plan of beam) {
        p.works = plan.works;
        for (const at of spots) for (const id of workIds) if (workReply(rich, w, planet, at, id).ok) {
          const works = [...plan.works, { at, id, left: 0 }], key = works.map(k => `${k.at}:${k.id}`).sort().join(); if (next.has(key)) continue;
          p.works = works; next.set(key, { works, worth: planWorth(w, planet) }); p.works = plan.works;
        }
      }
      beam = [...next.values()].sort((a, b) => b.worth - a.worth).slice(0, width); if (!beam.length) break; if (beam[0].worth > best.worth) best = beam[0];
    }
  } finally { p.works = had; }
  return best.works.map(({ at, id }) => ({ at, id }));
}
const PLAN = ['console', 'lab', 'workshop', 'quarters', 'felt', 'infirmary', 'watch', 'pumps', 'archive', 'bulkheads', 'guesthouse', 'drill', 'loft', 'strongroom', 'battery', 'sluice', 'foundry'];
/** Told to with `first` in `tools/sim.ts`: all of Life sciences before anything else, to see what that costs. */
export const habits: { lifeFirst: boolean; purpose?: 'choose' | 'none' | PurposeId } = { lifeFirst: false };
const PURPOSES_OF_A_KIND: Record<PurposeId, number> = { research: 2, haven: 1, listening: 2, trade: 2 };
function purposes(s: GameState, act: (c: Command) => boolean): void {
  const want = habits.purpose; if (!want || want === 'none') return;
  const spare = (): string | undefined => (willing(s).length > 5 ? [...willing(s)].sort((a, b) => a.level - b.level)[0].id : undefined);
  const many = (id: PurposeId): number => s.worlds.filter(w => w.purpose?.id === id && working(w)).length;
  const fit = (w: World, id: PurposeId): number => (id === 'research' ? w.planets.reduce((n, p) => n + p.works.filter(k => k.id === 'mast' || k.id === 'field_lab').length, 0) : 2);
  for (const w of s.worlds) if (working(w)) {
    if (w.purpose) { const who = w.purpose.id === 'research' && !resident(s, w) ? spare() : undefined; if (who) act({ do: 'settle_in', world: w.i, crew: who }); continue; }
    if (buildingsOf(w) < BAL.purpose.buildings) continue;
    const id = (want === 'choose' ? purposeIds : [want]).filter(p => many(p) < PURPOSES_OF_A_KIND[p] && purposeReply(s, w, p).ok && (p !== 'research' || !!spare())).sort((a, b) => many(a) - many(b) || fit(w, b) - fit(w, a))[0];
    if (id) act({ do: 'purpose', world: w.i, purpose: id, ...(id === 'research' ? { crew: spare() } : {}) });
  }
}
const LIFE = ['field_biology', 'tissue_repair', 'cold_sleep', 'calm_compounds', 'field_surgery', 'living_grafts', 'second_wind'];
const TOPIC = ['way_stations', 'overtones', 'field_biology', 'second_console', 'felt_lining', 'field_dressing', 'tissue_repair', 'fourth_seat', 'drainage', 'plain_language', 'good_manners', 'long_ring', 'ropework', 'light_packs', 'open_minutes', 'asylum', 'breakwater', 'quilted_coats', 'muffled_strokes', 'mutual_aid', 'precedent', 'standing', 'rest_notation', 'great_chord', 'cold_sleep', 'calm_compounds', 'living_grafts', 'field_surgery', 'second_wind', 'long_walks', 'old_hands', 'bell_founding', 'counter_ringing', 'breach', 'sluice_works'];
/** Planets we could go to and have not finished with: nobody calculates more addresses than they can use. */
const targetsLeft = (s: GameState): number => s.worlds.reduce((n, w) => n + targets(s, w).length, 0);
/** What a sensible person would have somebody practise: their own trade first, then another one, then with somebody, then more of their own. */
function courses(s: GameState, c: Crew): Course[] {
  const { main, second } = ROLES[c.role], own: Course[] = [main, second].map(skill => ({ kind: 'skill', skill })), trade: Course = { kind: 'trade', role: c.role === 'medic' ? 'vanguard' : 'medic' };
  const together: Course[] = willing(s).filter(o => o !== c && !o.friend && !c.friend).map(o => ({ kind: 'together', with: o.id }));
  return c.courses === 1 ? [trade, ...own] : c.courses === 2 ? [...together, ...own] : [...own, trade];
}
/** Fill the Training hall, as long as enough people are left for a mission. */
function school(s: GameState, style: Style, r: () => number, act: (c: Command) => boolean): void {
  if (style === 'random') {
    const all = here(s); if (!all.length) return;
    const c = all[pickFrom(all.length, r)], roles = Object.keys(ROLES) as RoleId[], other = all[pickFrom(all.length, r)];
    if (c.training) { if (r() < 0.02) act({ do: 'recall', who: c.id }); } else if (trainPlaces(s) && r() < 0.2) { const list: Course[] = [{ kind: 'skill', skill: SKILLS[pickFrom(SKILLS.length, r)] }, { kind: 'trade', role: roles[pickFrom(roles.length, r)] }, { kind: 'together', with: other.id }]; act({ do: 'train', who: c.id, course: list[pickFrom(list.length, r)] }); }
    return;
  }
  while (trainees(s).length < trainPlaces(s) && willing(s).length > 4) {
    const next = [...willing(s)].sort((a, b) => (a.courses ?? 0) - (b.courses ?? 0)).flatMap(c => courses(s, c).map(course => ({ who: c.id, course }))).find(o => trainReply(s, o.who, o.course).ok);
    if (!next || !act({ do: 'train', ...next })) break;
  }
}
function labs(s: GameState, style: Style, r: () => number, act: (c: Command) => boolean): void {
  for (const w of s.worlds) {
    if (w.station !== 1 || w.silent || job(w)) continue;
    const spots = w.planets.flatMap((p, planet) => (p.seen ? order(p).slice(1, Math.min(TILES, p.known)).filter(at => workReply(s, w, planet, at, 'field_lab').ok).map(at => ({ planet, at, worth: (findings(s, p.biome).points >= BAL.life.most ? 0 : studyPace(s, p.biome) ? 1 : 10) * 10 + beside(w, planet, at) })) : [])).filter(o => o.worth >= 10);
    const spot = style === 'random' ? spots[pickFrom(spots.length, r)] : spots.sort((a, b) => b.worth - a.worth)[0]; if (spot) act({ do: 'work', world: w.i, planet: spot.planet, at: spot.at, work: 'field_lab' });
  }
}
/** A sensible person leaves the last place of a planet free while its life is not studied anywhere. */
export function keptForLab(s: GameState, w: World, planet: number): boolean {
  const p = w.planets[planet];
  return places(p) - p.works.length <= 1 && !p.works.some(k => k.id === 'field_lab') && living(w, planet).length > 0 && findings(s, p.biome).points < BAL.life.most && !studyPace(s, p.biome)
    && order(p).slice(1, p.known).some(at => could(s, w, planet, at).some(c => c.id === 'field_lab'));
}
/** Late in the game a person picks a way out and saves up for it. */
const saving = (s: GameState): boolean => s.week >= 31 && endingsShown(s) && routes(s).some(k => k.id !== 'high_water' && k.goals.filter(g => !/laid by/.test(g.text)).every(g => g.have >= g.need * 0.8));
function manage(s: GameState, style: Style, r: () => number, act: (c: Command) => boolean, teach: boolean): void {
  const save = style !== 'random' && saving(s);
  for (const c of here(s)) while (c.choose.length) { const p = perkChoices(c); if (!act({ do: 'perk', crew: c.id, perk: p[pickFrom(p.length, r)] })) break; }
  for (const x of s.relics) if (x.state === 'new') act({ do: 'relic', relic: x.id, what: relicReply(s, x.id, 'keep').ok ? 'keep' : relicReply(s, x.id, 'return').ok ? 'return' : 'study' });
  if (style === 'random') { if (r() < 0.06) { const l = signals(s); if (l.length) act({ do: 'compute', world: l[pickFrom(l.length, r)].i }); } } else if (targetsLeft(s) < 7) while (s.computer.list.length < 2) { const w = signals(s).find(k => !s.computer.list.includes(k.i)); if (!w || !act({ do: 'compute', world: w.i })) break; }
  if (shown(s, 'research') && !s.study.current) { const open = topicIds.filter(t => topicOpen(s, t)); if (open.length) act({ do: 'study', topic: style === 'random' ? open[pickFrom(open.length, r)] : ((habits.lifeFirst ? [...LIFE, ...TOPIC] : TOPIC).find(t => open.includes(t as never)) as never) }); }
  if (style !== 'random') purposes(s, act);
  if (s.coming && style !== 'random' && holdOdds(s) < 75 && treatyReply(s, 'escheat', 'stay').ok) act({ do: 'treaty', power: 'escheat', treaty: 'stay' });
  if (s.wall < (s.coming ? 80 : 60) && repairPrice(s).price + 6 < s.res.supply) act({ do: 'repair' });
  if (!save && shown(s, 'station') && s.res.supply > (style === 'eager' ? 12 : 20)) for (const id of style === 'random' ? [roomIds[pickFrom(roomIds.length, r)]] : (s.flags.not_good ?? 0) >= BAL.training.propose ? ['drill', ...PLAN] : PLAN) { const slots = Array.from({ length: 18 }, (_, i) => i).filter(i => buildReply(s, i, id as never).ok); if (!slots.length) continue; slots.sort((a, b) => fit(s, b, id as never).length - fit(s, a, id as never).length); if (act({ do: 'build', slot: slots[0], room: id as never })) break; }
  if (!save) labs(s, style, r, act);
  if (!save) for (const w of s.worlds) if (w.station === 1 && !w.silent) { const list = ideas(s, w).filter(i => i.id !== 'field_lab' && (style === 'random' || (!living(w, i.planet).includes(i.at) && !keptForLab(s, w, i.planet)))).filter(i => i.cost + (style === 'eager' ? 4 : 10) <= s.res.supply), i = style === 'random' ? list[pickFrom(list.length, r)] : list[0]; if (i) act({ do: 'work', world: w.i, planet: i.planet, at: i.at, work: i.id }); }
  if (teach) school(s, style, r, act);
  for (const k of craftable(s)) if (s.res.supply > 30) { act({ do: 'craft', kit: k }); break; }
  if (here(s).length < Math.min(rosterCap(s), 12)) for (const c of [...s.candidates]) if (s.res.influence >= recruitCost(s) + 1) act({ do: 'recruit', crew: c.id });
  for (const p of powerIds) if (s.powers[p].met) { const order: TreatyId[] = p === 'escheat' ? (raidOdds(s) >= 14 && holdOdds(s) < 55 ? ['stay'] : []) : ['trade', 'dampers', 'research', 'chords', 'sabotage', 'defence']; for (const t of order) if (treatyReply(s, p, t).ok && s.res.influence > 3) { act({ do: 'treaty', power: p, treaty: t }); break; } if (!save && p !== 'escheat' && opinion(s, p) < 22 && s.res.supply > 45 && giftReply(s, p).ok) act({ do: 'gift', power: p }); }
  if (endingsShown(s)) { const ok = routes(s).find(k => k.ready && (k.id !== 'high_water' || s.week > 44)); if (ok) act({ do: 'finale', route: ok.id }); }
}
const rough = (s: GameState, w: Place): number => (w.rescue ? 50 : 0) + (w.site ? 40 : 0) + (w.know === 2 ? 6 : w.seen ? 0 : 3) + (w.minor ? 5 : 0) + (w.feature === 'great_bell' ? 4 : 0) - w.ring - Math.abs(w.tier - (s.week < 9 ? 1 : s.week < 20 ? 2 : s.week < 32 ? 3 : 4)) * 3;
/** What an ordinary stage there is worth to this team, wounds counted. */
export const value = (s: GameState, w: Place, odds: number): number => { const p = odds / 100, pay = BAL.pay.world[w.tier - 1], hurt = [2.5, 4, 7, 10][w.tier - 1]; return p * 1.08 * pay + (1 - p) * 0.4 * (pay * 0.5 - 2) - (1 - p) * 0.6 * hurt; };
function outing(s: GameState, style: Style, r: () => number): Command | null {
  if (s.openings < 1) return null; const list = reachable(s), free = willing(s); if (style !== 'random' && free.length && firstOutpost(s)) { const a = advise(s); if (a.rule === 27 && a.target.to === 'way_station') return { do: 'way_station', world: a.target.world, crew: [...free].sort((x, y) => x.level - y.level)[0].id }; }
  if (!list.length || free.length < (style === 'random' ? 1 : 2)) return null;
  if (style !== 'random' && s.study.done.includes('way_stations') && free.length > 4 && s.res.supply > 24) { const w = s.worlds.find(k => stationReply(s, k).ok && (!targets(s, k).length || k.feature === 'great_bell')); if (w) { const c = [...free].sort((a, b) => a.level - b.level)[0]; return { do: 'way_station', world: w.i, crew: c.id }; } }
  const near = [...list].sort((a, b) => rough(s, b) - rough(s, a)).slice(0, 8);
  const w = style === 'random' ? list[pickFrom(list.length, r)] : near.map(k => { const odds = teamChance(s, k, suggest(s, k)); return { k, v: value(s, k, odds + (style === 'eager' ? 8 : 0)) * 2 + (k.know === 2 ? 3 : 0) + (k.site ? 20 : 0) + (k.rescue ? 40 : 0) + (k.feature === 'great_bell' ? 4 : 0) + (k.minor ? 5 : 0) }; }).sort((a, b) => b.v - a.v)[0].k;
  const team = style === 'random' ? free.slice(0, 1 + pickFrom(Math.min(3, free.length), r)) : suggest(s, w), approach = style === 'random' ? (['quiet', 'standard', 'bold'] as const)[pickFrom(3, r)] : style === 'eager' ? 'bold' : s.echo > 40 ? 'quiet' : 'standard'; if (style !== 'random' && s.coming && s.coming.at - now(s) < WEEK && holdOdds(s, team.map(c => c.id)) < 60) return null;
  const ok = (['bold', 'standard', 'quiet'] as const).slice(approach === 'bold' ? 0 : approach === 'standard' ? 1 : 2).find(a => launchReply(s, w, team, [], a).ok); if (!ok) return null;
  return { do: 'launch', world: w.i, planet: w.planet, team: team.map(c => c.id), approach: ok, kits: suggestKits(s, w, team, ok) };
}
