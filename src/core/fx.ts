// Carries out effects from the content and reports each one in plain words.
import { BAL } from '../content/balance.ts';
import { explore, TILES } from './ground.ts';
import { KITS, RELICS } from '../content/gear.ts';
import { MINORS, POWERS } from '../content/powers.ts';
import { LASTING } from '../content/story.ts';
import { TOPICS } from '../content/topics.ts';
import { learnNear, locate, sense } from './map.ts';
import { own, shared, sum, type Source } from './mods.ts';
import { holds, type CondContext } from './cond.ts';
import { bondKey } from './checks.ts';
import { byId, clamp, die, gainXp, heal, here, join, named, pairUp, recruitFromEarth, settleDown, strain, wound } from './people.ts';
import { addDeed, befriend, meet, say, opinion } from './powers.ts';
import { ROOMS } from '../content/rooms.ts';
import { pick, shuffle, weighted } from './rng.ts';
import { note, signed } from './text.ts';
import { now, span, weeks } from './time.ts';
import type { LastingDef, RelicDef } from './defs.ts';
import type { Change, Crew, EndingId, FoeId, Fx, GameState, Haul, KitId, MinorId, Place, PowerId, RelicId, Res, TopicId, Who } from './types.ts';

export interface FxContext {
  team: Crew[]; lead?: Crew; victim?: Crew; other?: Crew; world?: Place;
  /** On an expedition: where finds are carried. */ haul?: Haul; approach?: string;
  extra?: Source[];
  /** What one ordinary haul is worth at this moment, before it is turned into Supply or anything else. */
  stake?: number;
  /** Multiplies `pay`: more for a triumph, half for a setback. */
  times?: number;
  // set by effects, read by whoever is running the scene
  clash?: { foe: FoeId; win?: string; lose?: string; strength?: number; resolve?: number; pay?: number }; home?: boolean; ending?: EndingId;
}
/** What an 'if' among the effects looks at. The button of a choice and what follows must see the same. */
export const ifContext = ({ team, world, approach }: Pick<FxContext, 'team' | 'world' | 'approach'>): CondContext => ({ team, world, approach });
export const RES_NAME: Record<Res, string> = { supply: 'Supply', bellmetal: 'Alloy', influence: 'Influence', insight: 'Research' };
const ch = (text: string, tone: Change['tone'], kind: string): Change => ({ text, tone, kind });
/** Everything the team carries, and what its members do for each other. */
export const gear = (x: Pick<FxContext, 'team' | 'extra'>): Source[] => [...shared(x.team), ...(x.extra ?? [])];

export function whom(x: FxContext, who: Who, s: GameState): Crew[] {
  const up = x.team.filter(c => c.state !== 'dead' && c.state !== 'missing');
  if (who === 'all') return up; if (who === 'lead') return x.lead ? [x.lead] : up.slice(0, 1); if (who === 'victim') return x.victim && x.victim.state !== 'dead' ? [x.victim] : up.slice(0, 1); if (who === 'other') return x.other ? [x.other] : up.slice(-1);
  if (who === 'resident') return s.crew.filter(c => c.state === 'posted' && c.post === x.world?.i);
  if (who === 'held') return s.crew.filter(c => c.state === 'held'); if (who === 'veteran') return [...up].sort((a, b) => b.trips - a.trips || a.id.localeCompare(b.id)).slice(0, 1);
  const m = up.find(c => c.role === who || c.id === who); if (m) return [m]; const named2 = byId(s, who); return named2 && named2.state !== 'dead' && named2.state !== 'missing' ? [named2] : [];
}
/** How many of `n` hexagons are left to survey where this happens. */
export const surveyable = (s: GameState, x: Pick<FxContext, 'world'>, n: number): number => Math.min(n, (x.world ? s.worlds[x.world.i].planets : []).reduce((t, p) => t + (p.seen ? TILES - Math.max(1, p.known) : 0), 0));
export function apply(s: GameState, list: readonly Fx[] | undefined, x: FxContext): Change[] {
  const out: Change[] = []; for (const f of list ?? []) out.push(...one(s, f, x)); return out;
}
function one(s: GameState, f: Fx, x: FxContext): Change[] {
  const place = x.world?.name ?? 'Carillon Base';
  switch (f[0]) {
    case 'pay': { const n = payOf(s, x, f[1], f[2]); return one(s, ['gain', f[1], n], x); }
    case 'toll': return one(s, ['lose', 'supply', tollOf(s, x, f[1])], x);
    case 'gain': { const n = f[2]; if (x.haul) { x.haul.res[f[1]] = (x.haul.res[f[1]] ?? 0) + n; return [ch(`+${n} ${RES_NAME[f[1]]}, carried`, 'good', f[1])]; } gain(s, f[1], n); return [ch(`+${n} ${RES_NAME[f[1]]}`, 'good', f[1])]; }
    case 'lose': { let n = f[2]; if (x.haul) { const h = Math.min(n, x.haul.res[f[1]] ?? 0); x.haul.res[f[1]] = (x.haul.res[f[1]] ?? 0) - h; n -= h; } const k = Math.min(n, s.res[f[1]]); s.res[f[1]] -= k; return [ch(`\u2212${f[2]} ${RES_NAME[f[1]]}`, 'bad', f[1])]; }
    case 'mandate': case 'echo': case 'wall': { const b = s[f[0]]; s[f[0]] = clamp(b + f[1]); const d = s[f[0]] - b; if (!d) return []; const up = d > 0, fine = f[0] === 'echo' ? !up : up; return [ch(`${f[0] === 'mandate' ? 'Mandate' : f[0] === 'echo' ? 'Echo' : 'Integrity'} ${signed(d)}`, fine ? 'good' : 'bad', f[0])]; }
    case 'wound': return whom(x, f[1], s).flatMap(c => { const out = wound(s, c, f[2], gear(x)); if (c.hp <= 0 && !s.field && !s.raid) out.push(...settleDown(s, c, { danger: 1, team: here(s) }, place).changes); return out; });
    case 'heal': return whom(x, f[1], s).filter(c => c.hp < c.maxHp).map(c => { heal(c, f[2]); return ch(`${c.short} is patched up`, 'good', 'heal'); });
    case 'strain': return whom(x, f[1], s).map(c => { const n = f[2] > 0 ? Math.max(0, f[2] + sum(s, 'strain', [...own(c), ...gear(x)])) : f[2]; if (!n) return null; strain(c, n); return ch(n > 0 ? `${c.short} is shaken` : `${c.short} is steadier`, n > 0 ? 'bad' : 'good', 'strain'); }).filter((c): c is Change => !!c);
    case 'xp': return whom(x, f[1], s).flatMap(c => (gainXp(s, c, f[2]) ? [ch(`${c.short} has learned something new`, 'good', 'level')] : []));
    case 'missing': return whom(x, f[1], s).map(c => { goMissing(s, c, x.world); return ch(`${c.short} is missing`, 'bad', 'missing'); });
    case 'rescue': return rescue(s, x);
    case 'bond': { const a = x.lead ?? x.team[0]; for (const c of whom(x, 'all', s)) if (a && c !== a) { const k = bondKey(a.id, c.id); s.bonds[k] = (s.bonds[k] ?? 0) + f[1]; } return pairUp(s, whom(x, 'all', s)); }
    case 'if': return apply(s, holds(s, f[1], ifContext(x)) ? f[2] : f[3], x);
    case 'kill': return whom(x, f[1], s).flatMap(c => [ch(`${c.short} is dead`, 'bad', 'death'), ...die(s, c, place)]);
    case 'trait': return whom(x, f[1], s).map(c => { if (!c.traits.includes(f[2])) c.traits.push(f[2]); return ch(`${c.short} is changed by this`, 'plain', 'crew'); });
    case 'recruit': { const c = f[1] === 'random' ? recruitFromEarth(s) : named(f[1]); if (byId(s, c.id)) return []; join(s, c); return [ch(`${c.name} joins Carillon`, 'good', 'crew')]; }
    case 'relic': { const id = f[1] === 'random' ? randomRelic(s, x) : f[1]; if (!id || s.relics.some(r => r.id === id) || x.haul?.relics.includes(id)) { return one(s, ['gain', 'insight', BAL.relicSpare], x); } if (x.haul) x.haul.relics.push(id); else giveRelic(s, id); return [ch(`Found: ${RELICS[id].name}`, 'good', 'relic')]; }
    case 'kit': { const id = f[1] === 'random' ? pick(s, [...(Object.keys(KITS) as KitId[]).filter(k => KITS[k].from === 'find' && !s.kits.includes(k)), null]) : f[1]; if (!id || s.kits.includes(id) || x.haul?.kits.includes(id)) return one(s, ['gain', 'supply', BAL.kitSpare], x); if (x.haul) x.haul.kits.push(id); else s.kits.push(id); return [ch(`New kit: ${KITS[id].name}`, 'good', 'kit')]; }
    case 'study': { const id = f[1] === 'current' ? s.study.current : f[1]; if (f[1] === 'current' && x.haul) { x.haul.study += f[2]; return [ch(`Data worth ${f[2]} Research, carried`, 'good', 'insight')]; } if (!id || s.study.done.includes(id)) { gain(s, 'insight', f[2]); return [ch(`+${f[2]} Research`, 'good', 'insight')]; } s.study.points[id] = (s.study.points[id] ?? 0) + f[2]; return [ch(`+${f[2]} Research into ${TOPICS[id as TopicId].name}`, 'good', 'insight')]; }
    case 'chords': { const n = f[1]; if (x.haul) { x.haul.chords += n; return [ch(n === 1 ? 'A new address, recorded' : `${n} new addresses, recorded`, 'good', 'chord')]; } const got = learnNear(s, x.world?.i ?? 0, n); return got.length ? [ch(got.length === 1 ? `New address: ${got[0].name}` : `${got.length} new addresses`, 'good', 'chord')] : []; }
    case 'sense': { const k = sense(s, x.world?.i ?? 0, f[1]); return k ? [ch(`New signals: ${k}`, 'good', 'chord')] : []; }
    case 'locate': { const w = locate(s, f[1], x.world?.i ?? 0); return w ? [ch(`Address recovered: ${w.name}`, 'good', 'chord')] : []; }
    case 'opinion': { const id = f[1] === 'owner' ? x.world?.owner : f[1]; if (!id || id === 'earth') return []; if (!s.powers[id].met) meet(s, id); const before = opinion(s, id); say(s, id, f[2], f[3]); const d = opinion(s, id) - before; return d ? [ch(`${POWERS[id].name} ${signed(d)}`, d > 0 ? 'good' : 'bad', id)] : []; }
    case 'friend': { const id = (f[1] === 'here' ? x.world?.minor : f[1]) as MinorId | ''; if (!id) return []; const was = s.minors[id].friend; befriend(s, id, f[2]); return [ch(s.minors[id].friend && !was ? `${cap(MINORS[id].the)} joined us: ${MINORS[id].gift}` : f[2] > 0 ? `Closer to ${MINORS[id].the}` : `Further from ${MINORS[id].the}`, f[2] > 0 ? 'good' : 'bad', id)]; }
    case 'deed': return addDeed(s, f[1]).map(d => ch(`${POWERS[d.id].name} ${signed(d.v)}: ${d.text}`, d.v > 0 ? 'good' : 'bad', d.id));
    case 'meet': if (f[1] in s.powers ? s.powers[f[1] as PowerId].met : s.minors[f[1] as MinorId].met) return []; meet(s, f[1]); return [ch(`First contact: ${f[1] in POWERS ? POWERS[f[1] as PowerId].the : MINORS[f[1] as MinorId].the}`, 'plain', f[1])];
    case 'hold': if (here(s).filter(c => c.state !== 'hurt' && c.hp > 0).length < BAL.holdFloor) return []; return whom(x, f[1], s).map(c => { c.state = 'held'; c.left = 0; note(s, `The Reign is holding ${c.name}.`, 'crew'); return ch(`${c.short} is a prisoner of the Reign`, 'bad', 'missing'); });
    case 'free': return s.crew.filter(c => c.state === 'held').map(c => { c.state = 'resting'; c.left = weeks(1); note(s, `${c.name} is back. The Reign let go.`, 'crew'); return ch(`${c.short} is back with us`, 'good', 'crew'); });
    // in the middle of a trip it means: stays behind when the others go home
    case 'away': return whom(x, f[1], s).map(c => { if (s.field?.team.includes(c.id)) { (s.field.stay ??= {})[c.id] = weeks(f[2]); return ch(`${c.short} stays behind for ${long(f[2])}`, 'plain', 'crew'); } c.state = 'away'; c.left = weeks(f[2]); return ch(`${c.short} is away for ${long(f[2])}`, 'plain', 'crew'); });
    case 'survey': { const w = x.world && s.worlds[x.world.i]; let left = f[1]; for (const p of w?.planets ?? []) if (p.seen) left -= explore(p, left); const n = f[1] - left; if (!n) { gain(s, 'insight', f[1]); return [ch(`+${f[1]} Research`, 'good', 'insight')]; } return [ch(n === 1 ? 'A hexagon surveyed' : `${n} hexagons surveyed`, 'good', 'chord')]; }
    case 'break_rooms': return shuffle(s, s.rooms.filter(r => r && r.left <= 0 && r.broken <= 0)).slice(0, f[1]).map(r => { r!.broken = weeks(BAL.raid.breakWeeks); return ch(`${ROOMS[r!.id].name}: out of action for ${span(r!.broken)}`, 'bad', 'room'); });
    case 'choice': s.choices[f[1]] = f[2]; return [];
    case 'lasting': s.lasting[f[1]] = f[2] ? now(s) + weeks(f[2]) : 0; if (f[1] === 'promise') s.flags.promise_echo = s.echo; return [ch(`${LASTING[f[1]].name}: ${LASTING[f[1]].text}`, (LASTING[f[1]] as LastingDef).good ? 'good' : 'bad', 'lasting')];
    case 'end': delete s.lasting[f[1]]; return [];
    case 'flag': s.flags[f[1]] = f.length === 3 ? f[2] : 1; return [];
    case 'bump': s.flags[f[1]] = (s.flags[f[1]] ?? 0) + f[2]; return [];
    case 'clash': x.clash = { foe: f[1], ...(f[2] ?? {}) }; return [];
    case 'later': s.later.push({ scene: f[1], at: now(s) + Math.max(5, weeks(f[2])), world: x.world?.i ?? 0, planet: x.world?.planet ?? 0 }); return [];
    case 'power': s.powers[f[1]].strength = clamp(s.powers[f[1]].strength + f[2], 0, 100); return [ch(`${POWERS[f[1]].name} ${f[2] < 0 ? 'lost strength' : 'gained strength'}`, f[1] === 'escheat' ? (f[2] < 0 ? 'good' : 'bad') : f[2] < 0 ? 'bad' : 'good', f[1])];
    case 'openings': s.openings = Math.max(0, s.openings + f[1]); return [ch(f[1] > 0 ? `${f[1] > 1 ? `${f[1]} more gate windows` : 'One more gate window'}` : f[1] < -1 ? 'The gate has lost its charge' : 'A gate window is lost', f[1] > 0 ? 'good' : 'bad', 'opening')];
    case 'hush': s.hush = Math.max(-8, s.hush + f[1]); return [ch(f[1] < 0 ? 'The Silence slows' : 'The Silence gathers speed', f[1] < 0 ? 'good' : 'bad', 'hush')];
    case 'season': if (s.season < f[1]) { s.season = f[1]; s.queue.push({ type: 'season', n: f[1] }); note(s, `Season ${f[1] === 2 ? 'two: Tribute' : 'three: The Silence'}.`, 'story'); } return [];
    case 'home': x.home = true; return [];
    case 'ending': x.ending = f[1]; return [];
  }
}
/** The worth of one stage right now, in Supply. Deeper, harder and more dangerous places are worth more. */
export const stakeOf = (s: GameState, x: Pick<FxContext, 'world' | 'haul'>): number => { const P = BAL.pay, f = s.field; return f && x.haul ? P.world[(x.world?.tier ?? 1) - 1] * P.stage[Math.max(0, Math.min(P.stage.length, f.stage) - 1)] * (1 + P.pip * f.pip) : P.station[s.season - 1]; };
export const payOf = (s: GameState, x: FxContext, res: Res, share: number): number => Math.max(1, Math.round(((x.stake ?? stakeOf(s, x)) * share * (x.times ?? 1)) / BAL.pay.worth[res]));
export const tollOf = (s: GameState, x: FxContext, share: number): number => Math.max(1, Math.round((x.stake ?? stakeOf(s, x)) * share));
export function gain(s: GameState, res: Res, n: number): void { s.res[res] = Math.max(0, Math.round(s.res[res] + n)); if (res === 'supply') s.stats.peak = Math.max(s.stats.peak, s.res.supply); }
export function giveRelic(s: GameState, id: RelicId): void { if (s.relics.some(r => r.id === id)) return; s.relics.push({ id, state: 'new' }); s.mandate = clamp(s.mandate + BAL.mandate.relic); s.stats.found++; note(s, `Relic brought back: ${RELICS[id].name}.`, 'trip'); }
function randomRelic(s: GameState, x: FxContext): RelicId | null { const t = x.world?.tier ?? 1, own = new Set([...s.relics.map(r => r.id), ...(x.haul?.relics ?? [])]); return weighted(s, (Object.keys(RELICS) as RelicId[]).filter(r => !own.has(r)), r => { const [a, b] = (RELICS[r] as RelicDef).tier; return t >= a && t <= b ? 10 : 0; }); }
export function goMissing(s: GameState, c: Crew, at?: Place): void { c.state = 'missing'; c.hp = Math.max(1, c.hp); c.lost = { week: s.week, world: at?.name ?? 'nowhere', how: 'missing' }; if (at) { const w = s.worlds[at.i]; w.rescue ??= { crew: [], left: 0, on: at.planet }; w.rescue.crew.push(c.id); w.rescue.left = weeks(BAL.rescueWeeks); w.rescue.on = at.planet; } note(s, `${c.name} is missing on ${at?.name ?? 'the far side'}.`, 'crew'); }
/** Whoever was missing here gets up, or is picked up, and walks home with the rest. */
function rescue(s: GameState, x: FxContext): Change[] {
  const w = x.world && s.worlds[x.world.i], out: Change[] = []; for (const id of w?.rescue?.crew ?? []) { const c = byId(s, id); if (c?.state !== 'missing') continue; c.state = 'away'; c.hp = Math.max(1, c.hp); delete c.lost; strain(c, 1); s.stats.saved++; if (s.field && !s.field.team.includes(id)) s.field.team.push(id); out.push(ch(`${c.short} is found, alive`, 'good', 'crew')); note(s, `${c.name} was found alive on ${x.world!.name}.`, 'crew'); }
  if (w) w.rescue = null; if (out.length) { s.mandate = clamp(s.mandate + BAL.mandate.rescue); out.push(ch(`Mandate +${BAL.mandate.rescue}`, 'good', 'mandate')); } return out;
}
/** How long somebody is gone. Some are gone for the rest of the story, and nobody counts that in minutes. */
const long = (n: number): string => (n > 20 ? 'a long time' : span(weeks(n)));
const cap = (t: string): string => t[0].toUpperCase() + t.slice(1);
