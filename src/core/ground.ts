// A planet from close by: nineteen hexagons round one gate. What the ground is like, what we have built on it, and what that
// brings in. The ground itself is worked out from the planet's seed; only what we know and what we built is stored.
import { BAL } from '../content/balance.ts';
import { BIOMES } from '../content/biomes.ts';
import { TOPICS } from '../content/topics.ts';
import { LANDS, WORKS } from '../content/works.ts';
import type { BiomeDef, WorkDef } from './defs.ts';
import { indexOf, neighbours, ring, CELLS } from './hex.ts';
import { beside, findings, living, nextLab, spoil } from './life.ts';
import { weeks } from './time.ts';
import type { GameState, LandId, Planet, Reply, Res, WorkId, World } from './types.ts';

/** The gate is number 0, then the six next to it, then twelve more. */
export const TILES = 19;
/** Where a landmark stands: just behind the gate, so that it is in every picture of the place. */
export const MARK = indexOf(0, -1);
/** What the screens offer. */
export const workIds = Object.keys(WORKS) as WorkId[];
export const around = (at: number): number[] => neighbours(at).filter(n => n < TILES);
export const stepsOut = (at: number): number => ring(...CELLS[at]);
const no = (why: string): Reply => ({ ok: false, why });
export const lcg = (seed: number) => { let s = ((seed * 48271) % 2147483646) + 1; for (let i = 0; i < 4; i++) s = (s * 16807) % 2147483647; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

/** Something stands on this planet that was there first: a great bell, a village, the seat of a power. */
export const marked = (w: World, planet: number): boolean => (!!w.feature && w.featureOn === planet) || (planet === 0 && !!w.minor);
const BASE: Partial<Record<LandId, number>> = { open: 6, rich: 2.6, high: 2.4, old: 1.6, seam: 0.5, rough: 3 };
const memo = new Map<string, LandId[]>();
/** What every hexagon of a planet is like. Always the same for the same planet. */
export function lands(w: World, planet: number): LandId[] {
  const p = w.planets[planet], mark = marked(w, planet), key = `${p.biome}|${p.look}|${mark}`, had = memo.get(key); if (had) return had;
  const r = lcg(p.look + 77), lean = (BIOMES[p.biome] as BiomeDef).lands, kinds = Object.keys(BASE) as LandId[], weight = (k: LandId) => BASE[k]! + (lean[k] ?? 0), all = kinds.reduce((n, k) => n + weight(k), 0);
  const out: LandId[] = Array.from({ length: TILES }, () => { let v = r() * all; return kinds.find(k => (v -= weight(k)) < 0) ?? 'open'; }); out[0] = 'gate'; if (mark) out[MARK] = 'mark';
  // somewhere to begin: no more than one bad hexagon next to the gate, and something worth walking to
  const near = around(0).filter(t => out[t] !== 'mark'), bad = near.filter(t => out[t] === 'rough'); for (const t of bad.slice(1)) out[t] = 'open'; if (!near.some(t => out[t] === 'open' || out[t] === 'rich')) out[near[Math.floor(r() * near.length)]] = 'open';
  const far = Array.from({ length: TILES - 7 }, (_, i) => i + 7); for (const k of ['rich', 'high', 'old'] as LandId[]) if (!out.includes(k)) { const spare = far.filter(t => out[t] === 'open' || out[t] === 'rough'); if (spare.length) out[spare[Math.floor(r() * spare.length)]] = k; }
  if (memo.size > 900) memo.clear(); memo.set(key, out); return out;
}
/** The order in which a planet is explored: the gate, what lies next to it, and then the rest. */
export function order(p: Pick<Planet, 'look'>): number[] { const r = lcg(p.look + 5), mix = (list: number[]) => list.map(t => ({ t, v: r() })).sort((a, b) => a.v - b.v).map(o => o.t); return [0, ...mix([1, 2, 3, 4, 5, 6]), ...mix(Array.from({ length: TILES - 7 }, (_, i) => i + 7))]; }
export const knows = (p: Planet, at: number): boolean => p.known >= TILES || order(p).indexOf(at) < p.known;
export const explore = (p: Planet, n: number): number => { const was = p.known; p.known = Math.min(TILES, Math.max(1, p.known) + n); return p.known - was; };

// ---- what it brings in -------------------------------------------------------------------------------------------------
export interface Gain { text: string; res: Res; v: number }
/** What a building brings on this spot, reason by reason. Buildings still being put up count as if they were finished when `soon` is set. */
export function gains(w: World, planet: number, at: number, id: WorkId, soon = false): Gain[] {
  const d = WORKS[id] as WorkDef, land = lands(w, planet), works = w.planets[planet].works, out: Gain[] = (Object.entries(d.gives) as [Res, number][]).map(([res, v]) => ({ text: d.name, res, v }));
  for (const b of d.plus ?? []) { if (b.land) { if (land[at] === b.land) out.push({ text: b.text, res: b.res, v: b.v }); continue; } const n = around(at).filter(t => (b.beside === 'gate' || b.beside === 'mark' ? land[t] === b.beside : works.some(k => k.at === t && k.id === b.beside && (soon || k.left <= 0)))).length; if (n) out.push({ text: b.text, res: b.res, v: b.v * BAL.works.near.slice(0, n).reduce((sum, share) => sum + share, 0) }); }
  return out;
}
export const total = (list: Gain[]): Partial<Record<Res, number>> => { const out: Partial<Record<Res, number>> = {}; for (const g of list) out[g.res] = (out[g.res] ?? 0) + g.v; return out; };
/** What a building adds to the whole planet, its neighbours included: a garden next to a barn is worth more than a garden. */
export function adds(w: World, planet: number, at: number, id: WorkId): Partial<Record<Res, number>> {
  const p = w.planets[planet], sum = (works: Planet['works']) => { const was = p.works; p.works = works; try { return total(works.flatMap(k => gains(w, planet, k.at, k.id, true))); } finally { p.works = was; } }, before = sum(p.works), after = sum([...p.works, { at, id, left: 0 }]), out: Partial<Record<Res, number>> = {}; for (const k of Object.keys(after) as Res[]) { const v = after[k]! - (before[k] ?? 0); if (v) out[k] = v; } return out;
}
/** Is the land round this gate bringing anything in? */
export const working = (w: World): boolean => w.station === 1 && !w.silent;
export function landIncome(w: World, res: Res): number { if (!working(w)) return 0; let n = 0; w.planets.forEach((p, k) => { for (const b of p.works) if (b.left <= 0) for (const g of gains(w, k, b.at, b.id)) if (g.res === res) n += g.v; }); return n; }

// ---- building ----------------------------------------------------------------------------------------------------------------
/** How many buildings a planet can keep running. More than that stands only in a game saved before there was a limit. */
export const places = (p: Planet): number => BAL.works.places + BAL.works.morePlaces.filter(n => p.known >= n).length;
/** Why nothing more can be built on a planet, if it is full. */
export function full(p: Planet): string | undefined {
  const n = places(p), built = p.works.length; if (built < n) return undefined;
  const next = BAL.works.morePlaces.find(k => p.known < k), more = next ? `Survey ${next} hexagons for one more place` : '';
  if (built > n) {
    const wider = BAL.works.morePlaces.find(k => places({ ...p, known: k }) > built), ran = `${built} buildings run here, and there are ${n} places. All of them go on working`;
    return wider ? `${ran}. Survey ${wider} hexagons to make room for another, or dismantle until fewer than ${n} stand.` : `${ran}, but nothing more can be built until fewer than ${n} stand.`;
  }
  return `All ${n} places here are taken. ${more ? `${more}, or dismantle something.` : 'Dismantle something to build something else.'}`;
}
export const workCost = (w: World, planet: number, at: number, id: WorkId): number => WORKS[id].cost + BAL.works.more * w.planets[planet].works.length + (stepsOut(at) > 1 ? BAL.works.far : 0);
/** What is being built in this system right now. One thing at a time, like anywhere. */
export const job = (w: World): { planet: number; at: number; id: WorkId; left: number } | null => { for (let k = 0; k < w.planets.length; k++) { const b = w.planets[k].works.find(o => o.left > 0); if (b) return { planet: k, ...b }; } return null; };
/** `bare`: only whether the ground would take it. The outpost, what it has to touch, the crew and the money are not asked about. */
export function workReply(s: GameState, w: World, planet: number, at: number, id: WorkId, bare = false): Reply {
  const p = w.planets[planet], d = WORKS[id] as WorkDef; if (!p) return no('No such planet.'); if (w.silent) return no('No answer from there. Not any more.'); if (!bare && w.station !== 1) return no(w.building ? 'The outpost has to be finished first.' : 'Needs an outpost beside the gate first.');
  if (!p.seen) return no('None of us has stood there yet.'); if (!knows(p, at)) return no('That ground has not been surveyed yet.'); const land = lands(w, planet)[at]; if (land === 'gate' || land === 'mark') return no('That spot is taken.'); if (p.works.some(k => k.at === at)) return no('We have built there already.'); if (land === 'rough') return no(LANDS.rough.text);
  if (d.topic && !s.study.done.includes(d.topic)) return no(`Needs ${TOPICS[d.topic].name}.`); if (!d.on.includes(land)) return no(`${d.name}: needs ${d.on.map(k => LANDS[k].name.toLowerCase()).join(' or ')}.`); if (d.most && p.works.filter(k => k.id === id).length >= d.most) return no('One is enough for a planet.');
  if (d.next === 'gate' && !around(at).includes(0)) return no('It has to stand next to the gate.'); if (d.studies) { if (living(w, planet).includes(at)) return no('It studies what lives here. It has to stand next to it, not on it.'); if (!beside(w, planet, at)) return no('Nothing lives next to this spot.'); }
  if (bare) return { ok: true }; const taken = full(p); if (taken) return no(taken); if (!around(at).some(t => t === 0 || p.works.some(k => k.at === t))) return no('It has to touch the gate, or something we built.'); if (job(w)) return no(`The crew is still on the ${WORKS[job(w)!.id].name.toLowerCase()}. One thing at a time.`);
  const price = workCost(w, planet, at, id); if (s.res.supply < price) return no(`Needs ${price} Supply.`);
  return living(w, planet).includes(at) ? { ok: true, note: 'Something lives here. Building on it ends it, for good.' } : { ok: true };
}
export function build(s: GameState, w: World, planet: number, at: number, id: WorkId): Reply { const r = workReply(s, w, planet, at, id); if (!r.ok) return r; s.res.supply -= workCost(w, planet, at, id); spoil(w, planet, at); w.planets[planet].works.push({ at, id, left: weeks(WORKS[id].weeks), ...((WORKS[id] as WorkDef).studies && { order: nextLab(s) }) }); return r; }
/** Take something down. Half of what it cost comes back. */
export function clear(s: GameState, w: World, planet: number, at: number): Reply { const p = w.planets[planet], k = p?.works.find(b => b.at === at); if (w.silent) return no('No answer from there. Not any more.'); if (!k) return no('Nothing of ours stands there.'); p.works = p.works.filter(b => b !== k); s.res.supply += Math.floor(WORKS[k.id].cost / 2); return { ok: true }; }

const WORTH: Record<Res, number> = { supply: 1, insight: 1.5, influence: 3, bellmetal: 6 };
export const value = (id: WorkId, more: Partial<Record<Res, number>>): number => (Object.entries(more) as [Res, number][]).reduce((n, [k, x]) => n + x * WORTH[k], 0) + (WORKS[id].mods ? 1.2 : 0);
const study = (s: GameState, w: World, planet: number, at: number, id: WorkId): number => ((WORKS[id] as WorkDef).studies && findings(s, w.planets[planet].biome).points < BAL.life.most ? 100 + beside(w, planet, at) : 0);
export interface Choice { id: WorkId; adds: Partial<Record<Res, number>>; cost: number; /** What has to be found out first. */ locked?: string }
/** What could stand on a hexagon, the best first: what we know how to build, then what we would have to find out about. */
export function could(s: GameState, w: World, planet: number, at: number): Choice[] {
  const clever: GameState = { ...s, study: { ...s.study, done: [...s.study.done, ...workIds.flatMap(id => (WORKS[id] as WorkDef).topic ?? [])] } };
  return workIds.filter(id => workReply(clever, w, planet, at, id, true).ok).map(id => { const t = (WORKS[id] as WorkDef).topic, more = adds(w, planet, at, id), cost = workCost(w, planet, at, id); return { id, adds: more, cost, locked: t && !s.study.done.includes(t) ? `Needs ${TOPICS[t].name}.` : undefined, worth: study(s, w, planet, at, id) || value(id, more) / cost }; })
    .sort((a, b) => Number(!!a.locked) - Number(!!b.locked) || b.worth - a.worth).map(({ worth: _, ...c }) => c);
}
/** The best that could stand next to the gate of a system, before there is an outpost: what we know how to build, on ground we have surveyed. */
export function prospect(s: GameState, w: World): Choice | undefined {
  return w.planets.flatMap((p, planet) => (p.seen ? around(0).filter(at => knows(p, at)).flatMap(at => could(s, w, planet, at).filter(c => !c.locked)) : []))
    .filter(c => value(c.id, c.adds) > 0 && Object.values(c.adds).some(v => v > 0)).sort((a, b) => value(b.id, b.adds) / b.cost - value(a.id, a.adds) / a.cost)[0];
}
export interface Idea { planet: number; at: number; id: WorkId; adds: Partial<Record<Res, number>>; cost: number; worth: number }
/** Everything that could be built in a system, best value first. Money is not asked about. Where something lives is proposed only when nothing else is left. */
export function ideas(s: GameState, w: World): Idea[] {
  if (!working(w) || job(w)) return []; const rich: GameState = { ...s, res: { ...s.res, supply: 999 } }, out: Idea[] = [];
  w.planets.forEach((p, planet) => { if (!p.seen) return; for (const at of order(p).slice(1, p.known)) for (const id of workIds) if (workReply(rich, w, planet, at, id).ok) { const more = adds(w, planet, at, id), cost = workCost(w, planet, at, id), worth = study(s, w, planet, at, id) || value(id, more) / cost; if (worth > 0) out.push({ planet, at, id, adds: more, cost, worth }); } });
  const away = out.filter(i => !living(w, i.planet).includes(i.at));
  return (away.length ? away : out).sort((a, b) => b.worth - a.worth);
}
/** Once a week the people at an outpost have a look round. */
export function lookRound(w: World): void { if (working(w)) for (const p of w.planets) if (p.seen) explore(p, BAL.works.perWeek); }
/** Felt hedges and the like count for everybody. */
export function groundMods(s: GameState): { label: string; mods: WorkDef['mods'] & {} }[] { const out: { label: string; mods: WorkDef['mods'] & {} }[] = []; for (const w of s.worlds) if (working(w)) for (const p of w.planets) for (const b of p.works) { const m = (WORKS[b.id] as WorkDef).mods; if (m && b.left <= 0) out.push({ label: `${WORKS[b.id].name}, ${p.name}`, mods: m }); } return out; }
