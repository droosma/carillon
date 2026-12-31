// Runs written scenes: who is in them, which choices are open, and what a choice leads to.
// Encounters, station cards and episodes all go through here.
import { BAL } from '../content/balance.ts';
import { SCENES } from '../content/index.ts';
import { DEEDS, POWERS } from '../content/powers.ts';
import { ROLES } from '../content/crew.ts';
import { LASTING } from '../content/story.ts';
import { harmAt, harmOf, harmText, leads, priceOf, rollBand, skillOf, type CheckContext, type Odds } from './checks.ts';
import { holds, type CondContext } from './cond.ts';
import { apply, gear, ifContext, payOf, RES_NAME, stakeOf, surveyable, tollOf, type FxContext } from './fx.ts';
import { able, byId, gainXp, GRIET, here, settleDown, strain, rallies, wound } from './people.ts';
import { carried } from './mods.ts';
import { powerIds } from './powers.ts';
import { pick, shuffle } from './rng.ts';
import { fill, type Cast } from './text.ts';
import type { PowerDef } from './defs.ts';
import { placeOf } from './map.ts';
import type { Band, CastWho, Change, Check, Crew, Encounter, Fx, GameState, KitId, Approach, Haul, Node, Option, Outcome, PowerId, Res, Result, Scene, SceneRun, Skill, Place } from './types.ts';

/** Where a scene plays out. At the station there is no team: whoever is best steps in. */
export interface Stage { team?: Crew[]; world?: Place; kits?: KitId[]; approach?: Approach; haul?: Haul; /** How far in: 1 for the first encounter. */ stage?: number; pip?: number }
export interface OptionView { id: string; label: string; open: boolean; why: string; cost: [Res, number][]; /** The odds with the suggested leader. */ odds: Odds | null; /** Everyone who could lead it, best first. */ who: Odds[]; skill: Skill | null; tags: readonly string[]; /** How each power we know will take it. */ crests: { id: PowerId; v: number }[]; /** What it brings if it works. */ reward: string; /** What it costs if it fails, whoever leads. */ stakes: string; fails: (lead: Crew) => string }

export const sceneOf = (id: string): Scene => { const s = SCENES[id]; if (!s) throw new Error(`There is no scene called "${id}"`); return s; };
export const nodeOf = (run: SceneRun): Node => {
  const s = sceneOf(run.scene), first = !s.nodes || run.node === 'start'; let n: Node; if (s.nodes) { n = s.nodes[run.node]; if (!n) throw new Error(`Scene "${run.scene}" has no part called "${run.node}"`); } else n = { text: s.text ?? '', also: s.also, options: s.options ?? [] };
  const v = first && run.v ? (s as Encounter).variants?.[run.v - 1] : undefined; return v ? { ...n, text: v.text, also: v.also, options: v.swap ? n.options.map(o => (o.id === v.swap![0] ? v.swap![1] : o)) : n.options } : n;
};
/** How many ways there are to tell this. */
export const tellings = (id: string): number => 1 + ((sceneOf(id) as Encounter).variants?.length ?? 0);

/** Everyone who could step into a scene, given where it happens. */
const present = (s: GameState, st: Stage): Crew[] => (st.team ? able(st.team) : here(s).filter(c => c.state !== 'away' && c.state !== 'posted' && c.hp > 0));
/** The people a check is made with: the team, or the three best at the station. */
export const party = (s: GameState, st: Stage, skill: Skill): Crew[] => (st.team ? able(st.team) : [...present(s, st)].sort((a, b) => skillOf(b, skill) - skillOf(a, skill) || a.id.localeCompare(b.id)).slice(0, 3));
export const parOf = (s: GameState, st: Stage): number => (st.world && st.team ? BAL.par.world[st.world.tier - 1] : BAL.par.station[s.season - 1]) + BAL.difficulty[s.difficulty].par;

export function startScene(s: GameState, id: string, st: Stage, world = st.world?.i ?? 0, node = '', v = 0, planet = st.world?.planet ?? 0): SceneRun {
  const def = sceneOf(id); if (def.begin) apply(s, def.begin, { team: st.team ?? present(s, st), world: placeOf(s.worlds[world], planet), haul: st.haul, approach: st.approach });
  const free = shuffle(s, present(s, st)), cast: Record<string, string> = {}, used = new Set<string>();
  const find = (w: CastWho): Crew | undefined => (w === 'any' ? free.find(p => !used.has(p.id)) : w === 'griet' ? GRIET : w === 'held' ? s.crew.find(p => p.state === 'held') : w === 'resident' ? s.crew.find(p => p.state === 'posted' && p.post === world) : w === 'veteran' ? [...free].filter(p => !used.has(p.id)).sort((a, b) => b.trips - a.trips || a.id.localeCompare(b.id))[0] : w in ROLES ? free.filter(p => p.role === w && !used.has(p.id)).sort((a, b) => b.level - a.level)[0] : free.find(p => p.id === w) ?? (st.team ? undefined : here(s).find(p => p.id === w)));
  for (const [name, wanted] of Object.entries(def.cast ?? {})) for (const w of wanted) { const c = find(w); if (c && !used.has(c.id)) { cast[name] = c.id; used.add(c.id); break; } }
  const rest = free.filter(p => !used.has(p.id)); cast.victim ??= (rest[0] ?? free[0])?.id ?? ''; cast.other ??= (rest[1] ?? free.find(p => p.id !== cast.victim) ?? free[0])?.id ?? '';
  s.seen[id] = s.week; return { scene: id, node: def.nodes ? node || 'start' : '', ...(v ? { v } : {}), cast, world, planet, last: null, episode: 'season' in def };
}
/** Who is who. Whoever takes the lead is never also the one it happens to, as long as there is somebody else. */
export function castOf(s: GameState, run: SceneRun, lead?: Crew): Cast {
  const out: Cast = {}; for (const [k, id] of Object.entries(run.cast)) out[k] = id === GRIET.id ? GRIET : byId(s, id); if (!lead) return out; out.lead = lead;
  for (const k of ['victim', 'other']) if (out[k] === lead) { const next = (s.field ? s.field.team.filter(id => !s.field!.through?.includes(id)).map(id => byId(s, id)) : here(s)).find(c => c && c !== lead && c.hp > 0 && c !== out.victim && c !== out.other); if (next) out[k] = next; } return out;
}
/** The people in a text, by id: small enough to keep. */
export const idsOf = (cast: Cast): Record<string, string> => Object.fromEntries(Object.entries(cast).flatMap(([k, c]) => (c ? [[k, c.id]] : [])));
/** Where a scene takes place. */
export const at = (s: GameState, run: SceneRun): Place => placeOf(s.worlds[run.world], run.planet);
const condition = (s: GameState, st: Stage): CondContext => ({ team: st.team, world: st.world, approach: st.approach, kits: st.kits }) as CondContext;
/** What is told right now, as it was written: the situation, and whatever the story remembers. */
export function sceneLines(s: GameState, run: SceneRun, st: Stage): string[] { const n = nodeOf(run), x = condition(s, st); return [n.text, ...(n.also ?? []).filter(a => holds(s, a.when, x)).map(a => a.text)]; }
export const sceneText = (s: GameState, run: SceneRun, st: Stage): string => sceneLines(s, run, st).map(t => fill(t, castOf(s, run), at(s, run))).join(' ');

const context = (s: GameState, st: Stage): CheckContext => ({ par: parOf(s, st), pip: st.pip, kits: st.kits, approach: st.approach, lessons: s.lessons });
/** Danger plus how far in. Decides what a failure costs. */
export const perilOf = (s: GameState, st: Stage): number => (st.world && st.team ? st.world.tier + (st.stage ?? 1) - 1 : s.season);
/** Who can do this: everyone, or, when the team has split up, those who have not had their turn. */
const crewFor = (s: GameState, run: SceneRun, st: Stage, c: Check): Crew[] => party(s, st, c.skill).filter(p => !c.apart || !run.used?.includes(p.id));
/** Who goes along with this leader. The first half of a split team is one person, or two out of four. */
const halfWith = (run: SceneRun, people: Crew[], c: Check, lead: Crew): Crew[] => (!c.apart || run.used?.length ? people : [lead, ...people.filter(p => p !== lead).sort((a, b) => skillOf(b, c.skill) - skillOf(a, c.skill)).slice(0, Math.max(0, Math.floor(people.length / 2) - 1))]);
const candidates = (s: GameState, run: SceneRun, st: Stage, people: Crew[], c: Check): Odds[] => (c.apart && !run.used?.length ? people.map(p => leads(s, halfWith(run, people, c, p), c, context(s, st)).find(o => o.lead === p)!).sort((a, b) => b.chance - a.chance) : leads(s, people, c, context(s, st)));
export function optionViews(s: GameState, run: SceneRun, st: Stage): OptionView[] {
  const x = condition(s, st), out: OptionView[] = [], fx: FxContext = { team: st.team ?? [], world: at(s, run), haul: st.haul, stake: stakeOf(s, { world: st.world, haul: st.haul }) };
  for (const o of nodeOf(run).options) {
    if (o.show && !holds(s, o.show, x)) continue; const cost = Object.entries(o.cost ?? {}) as [Res, number][], short = cost.find(([k, n]) => s.res[k] < n), people = o.check ? crewFor(s, run, st, o.check) : [], open = !short && holds(s, o.need, x) && (!o.check || people.length > 0);
    const ifs = ifContext({ team: st.team ?? (o.check ? party(s, st, o.check.skill) : present(s, st)), world: at(s, run), approach: st.approach });
    const who = o.check && people.length ? candidates(s, run, st, people, o.check) : [], bad = o.on?.failure, good = o.on ? o.on.success : o.then, harm = o.check ? harmAt(perilOf(s, st), harmOf(o.check)) : null, more = bad ? stakes(s, flat(s, bad.fx, ifs), fx) : '';
    out.push({ id: o.id, label: fill(o.label, castOf(s, run, who[0]?.lead), at(s, run)), open, why: open ? '' : short ? `Needs ${short[1]} ${RES_NAME[short[0]]}` : o.why ?? 'Not possible now', cost, odds: who[0] ?? null, who, skill: o.check?.skill ?? null, tags: o.check?.tags ?? [], crests: crests(s, flat(s, good?.fx, ifs)), reward: stakes(s, flat(s, good?.fx, ifs), fx), stakes: more, fails: lead => [harm && harmOf(o.check!) !== 'none' ? harmText(harm, lead, rallies(s, lead)) : '', more].filter(Boolean).join(', ') });
  }
  // one closed door at most: enough to make the player want a different team next time, not a wall of grey
  const closed = out.filter(o => !o.open && !o.cost.length); for (const c of closed.slice(1)) out.splice(out.indexOf(c), 1); return out;
}
/** Effects as they would really happen now, with every 'if' decided. */
const flat = (s: GameState, fx: readonly Fx[] | undefined, x: CondContext): Fx[] => (fx ?? []).flatMap((f): Fx[] => (f[0] === 'if' ? flat(s, holds(s, f[1], x) ? f[2] : f[3], x) : [f]));
/** Which powers would hear of it, and how they would feel. Only those we know, and only if it is worth showing. */
function crests(s: GameState, fx?: Fx[]): { id: PowerId; v: number }[] {
  const sum = new Map<PowerId, number>(); for (const f of fx ?? []) { if (f[0] === 'opinion' && f[1] !== 'owner') sum.set(f[1], (sum.get(f[1]) ?? 0) + f[2]); if (f[0] === 'deed') for (const id of powerIds) { const v = (POWERS[id] as PowerDef).taste[f[1]]; if (v) sum.set(id, (sum.get(id) ?? 0) + v); } }
  return [...sum].filter(([id, v]) => s.powers[id].met && Math.abs(v) >= 3).map(([id, v]) => ({ id, v }));
}
/** A few plain words for what is at stake, built from the effects themselves so it can never be wrong. */
export function stakes(s: GameState, fx: Fx[] | undefined, x: FxContext): string {
  const w: string[] = []; for (const f of fx ?? []) switch (f[0]) {
    case 'pay': w.push(`+${payOf(s, x, f[1], f[2])} ${RES_NAME[f[1]]}`); break; case 'toll': w.push(`\u2212${tollOf(s, x, f[1])} Supply`); break; case 'gain': w.push(`+${f[2]} ${RES_NAME[f[1]]}`); break; case 'lose': w.push(`\u2212${f[2]} ${RES_NAME[f[1]]}`); break; case 'wound': w.push(f[1] === 'all' ? 'everyone wounded' : f[2] > 1 ? `${f[2]} wounds` : 'a wound'); break; case 'strain': if (f[2]) w.push(f[2] > 0 ? 'strain' : 'less strain'); break;
    case 'echo': w.push(`Echo ${f[1] > 0 ? '+' : '\u2212'}${Math.abs(f[1])}`); break; case 'mandate': w.push(`Mandate ${f[1] > 0 ? '+' : '\u2212'}${Math.abs(f[1])}`); break; case 'wall': w.push(`Integrity ${f[1] > 0 ? '+' : '\u2212'}${Math.abs(f[1])}`); break;
    case 'relic': w.push('a relic'); break; case 'survey': { const n = surveyable(s, x, f[1]); w.push(!n ? `+${f[1]} Research` : n === 1 ? 'a hexagon surveyed' : `${n} hexagons surveyed`); break; } case 'kit': w.push('new kit'); break; case 'chords': w.push(f[1] > 1 ? `${f[1]} addresses` : 'an address'); break; case 'locate': w.push('an address'); break; case 'recruit': w.push('someone joins'); break; case 'study': w.push(`${f[2]} Research`); break; case 'missing': w.push('someone goes missing'); break; case 'kill': w.push('a death'); break; case 'clash': w.push('a fight'); break; case 'friend': w.push(f[2] > 0 ? 'friendship' : 'bad blood'); break; case 'home': w.push('the mission ends'); break; case 'hold': w.push('someone is held'); break; case 'free': w.push('they come back'); break; case 'openings': w.push(f[1] > 0 ? 'another gate window' : 'a gate window lost'); break; case 'lasting': w.push(LASTING[f[1]].name); break; case 'away': w.push('someone is away'); break; case 'hush': w.push(f[1] < 0 ? 'the Silence slows' : 'the Silence speeds up'); break; default: break;
  } return [...new Set(w)].join(', ');
}

/** Bands the author did not write borrow the text of a success. The rules add what a setback costs. */
function resultFor(s: GameState, o: Option, band: Band): Result & { /** What it cost, as a sentence of its own. */ cost?: string } {
  const on = o.on!; if (on[band]) return on[band]!; if (band === 'triumph') return on.success;
  const price = priceOf(o.check!); return { ...on.success, cost: pick(s, price === 'echo' ? BAL.priceLoud : price === 'wound' ? BAL.priceHard : BAL.priceSoft) };
}
/** Take an option, with somebody in front. Fills run.last with everything the screen needs. The caller looks at `x` for fights, trips home and endings. */
export function choose(s: GameState, run: SceneRun, id: string, st: Stage, leadId?: string): { ok: true; x: FxContext; outcome: Outcome } | { ok: false; why: string } {
  const view = optionViews(s, run, st).find(o => o.id === id), o = nodeOf(run).options.find(k => k.id === id); if (!view || !o) return { ok: false, why: 'That is not an option here.' }; if (!view.open) return { ok: false, why: view.why };
  const od = leadId ? view.who.find(k => k.lead.id === leadId) ?? null : view.odds; if (o.check && !od) return { ok: false, why: 'They cannot do this one.' };
  for (const [k, n] of view.cost) s.res[k] -= n; let band: Band | null = null, rolled = 0, res: Result & { cost?: string }, lead: Crew | undefined;
  const changes: Change[] = view.cost.map(([k, n]) => ({ text: `\u2212${n} ${RES_NAME[k]}`, tone: 'plain', kind: k }));
  if (o.check && od) { const r = rollBand(s, od); band = r.band; rolled = r.roll; lead = od.lead; res = resultFor(s, o, band); if (o.check.apart) (run.used ??= []).push(...halfWith(run, crewFor(s, run, st, o.check), o.check, lead).map(p => p.id)); if (gainXp(s, lead, BAL.xp.lead)) changes.push({ text: `${lead.short} has learned something new`, tone: 'good', kind: 'level' }); } else res = o.then ?? { text: '' };
  const people = st.team ?? (o.check ? party(s, st, o.check.skill) : present(s, st)), second = lead ? people.find(c => c !== lead && c.hp > 0) : undefined;
  const who = castOf(s, run, lead ?? people[0]), x: FxContext = { team: people, lead: lead ?? people[0], victim: who.victim, other: second ?? who.other, world: at(s, run), haul: st.haul, approach: st.approach, extra: carried(st.kits ?? [], st.approach), stake: stakeOf(s, { world: st.world, haul: st.haul }), times: band === 'triumph' ? BAL.pay.triumph : band === 'setback' ? BAL.pay.setback : 1 };
  const now = condition(s, st), lines = [res.text, ...(res.cost ? [res.cost] : []), ...(res.also ?? []).filter(a => holds(s, a.when, now)).map(a => a.text)], names = castOf(s, run, lead ?? people[0]), text = lines.map(t => fill(t, names, at(s, run))).join(' ');
  changes.push(...apply(s, res.fx, x)); if (o.check && lead && band) changes.push(...consequences(s, o.check, band, lead, x, st));
  const outcome: Outcome = { option: id, label: view.label, band, chance: od?.chance ?? 0, roll: rolled, lead: lead?.id ?? '', text, lines, who: idsOf(names), changes, goto: res.goto ?? '' }; run.last = outcome;
  return { ok: true, x, outcome };
}
/** What a setback or a failure costs, on top of what the text says. Authors never have to write this down. */
function consequences(s: GameState, c: Check, band: Band, lead: Crew, x: FxContext, st: Stage): Change[] {
  const out: Change[] = [], nerve = (n: number) => { if (n > 0) out.push(...apply(s, [['strain', 'lead', n]], x)); };
  if (band === 'setback') { const p = priceOf(c); if (p === 'wound') out.push(...apply(s, [['wound', 'lead', 1]], x)); if (p === 'strain') nerve(1); if (p === 'echo') out.push(...apply(s, [['echo', 2]], x)); }
  if (band === 'failure' && harmOf(c) !== 'none') { const h = harmAt(perilOf(s, st), harmOf(c)); strain(lead, BAL.strain.failure); if (!h.lead && !h.down) out.push({ text: `${lead.short} is shaken`, tone: 'bad', kind: 'strain' }); if (h.lead) out.push(...wound(s, lead, h.down ? lead.hp : h.lead, gear(x))); if (h.other && x.other && x.other !== lead) out.push(...wound(s, x.other, h.other, gear(x))); if (!st.team && !s.raid && lead.hp <= 0) out.push(...settleDown(s, lead, { danger: s.season, team: here(s) }, 'Carillon Base').changes); }
  return out;
}
export const deedText = (d: keyof typeof DEEDS): string => DEEDS[d];
export type { Check };
