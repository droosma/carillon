// The story director: which episode is due, what is still unanswered, and how close each ending is.
import { BAL } from '../content/balance.ts';
import { EPISODES, EVENTS } from '../content/index.ts';
import { callOf, settle } from './calls.ts';
import { holds } from './cond.ts';
import { apply } from './fx.ts';
import { gap } from './hex.ts';
import { placeOf } from './map.ts';
import { byId, here } from './people.ts';
import { opinion, votes } from './powers.ts';
import { chance, weighted } from './rng.ts';
import { startScene } from './scene.ts';
import { note } from './text.ts';
import { now, weeks } from './time.ts';
import type { Card, Change, EndingId, Episode, GameState, StationEvent, World } from './types.ts';

export const episode = (id: string): Episode | undefined => EPISODES.find(e => e.id === id);
const event = (id: string): StationEvent | undefined => EVENTS.find(e => e.id === id);
const known = (s: GameState, id: string): boolean => s.done.includes(id) || s.threads.some(t => t.id === id) || s.queue.some(q => q.type === 'scene' && q.run.scene === id);

/** A world for an episode that has to be travelled to. Prefers somewhere new, near, and not already busy. */
function siteFor(s: GameState, e: Episode): World | null {
  if (typeof e.place === 'string') return null; const p = e.place, fits = (w: World, strict: boolean) => w.kind === 'world' && !w.coda && !w.silent && !w.site && !w.rescue && (!p.minor || w.minor === p.minor) && (!p.owner || w.owner === p.owner) && (!p.feature || w.feature === p.feature) && (p.minor || p.owner || p.feature || ((!strict || (w.ring >= p.ring[0] && w.ring <= p.ring[1])) && (!p.biome || !strict || w.planets.some((k, i) => k.biome === p.biome && (i === 0 || w.know === 3))) && !w.owner && !w.minor));
  let list = s.worlds.filter(w => fits(w, true)); if (!list.length) list = s.worlds.filter(w => fits(w, false)); return list.sort((a, b) => score(b) - score(a))[0] ?? null;
  function score(w: World): number { return (w.know === 2 ? 6 : w.know === 3 ? (w.planets.some(k => !k.seen) ? 5 : 2) : w.know === 1 ? 2 : 0) - w.ring * 0.8 + (w.look % 100) / 90; }
}
/** Put an episode in front of the player: now, or as a question on the wall with a world to visit. */
/** Is it this episode's turn? Its condition brings it forward inside its window; the last week forces it. */
export function due(s: GameState, e: Episode): boolean {
  if (s.week < e.from) return false; if (e.after) { const at = s.flags[`done_${e.after[0]}`]; if (at === undefined || s.week < at + e.after[1]) return false; } return s.week >= e.by || (!!e.when && holds(s, e.when));
}
/** Something that happens on the way back to the gate, whichever way the trip went. */
export const onWayHome = (s: GameState): Episode | undefined => EPISODES.find(e => e.place === 'way_home' && !e.finale && !known(s, e.id) && due(s, e));
export function offer(s: GameState, e: Episode): boolean {
  if (e.place === 'way_home') return false; if (e.place === 'station') { s.queue.push({ type: 'scene', run: startScene(s, e.id, {}) }); return true; }
  const w = siteFor(s, e); if (!w) { if (!e.late) return false; s.flags[`late_${e.id}`] = 1; s.queue.push({ type: 'scene', run: startScene(s, e.id, {}, 0, e.late) }); return true; } w.site = e.id; w.siteOn = siteOn(w, e); if (w.know < 2) w.know = 2; s.threads.push({ id: e.id, since: now(s), world: w.i }); note(s, `${e.hook} (${w.planets[w.siteOn].name})`, 'story'); return true;
}
/** Which planet: the one the story is about, or one that nobody has seen, but never one we could not reach yet. */
function siteOn(w: World, e: Episode): number { const p = e.place; if (typeof p === 'string' || p.minor || p.owner) return 0; if (p.feature) return w.featureOn; if (w.know < 3) return 0; const like = w.planets.findIndex(k => k.biome === p.biome), fresh = w.planets.findIndex(k => !k.seen); return p.biome && like >= 0 ? like : Math.max(0, fresh); }
/** What can wait no longer: questions nobody went to, and scenes whose moment has come. Looked at every second. */
export function overdue(s: GameState): Change[] {
  const out: Change[] = [], at = now(s);
  for (const t of [...s.threads]) {
    const e = episode(t.id); if (!e?.expires || at - t.since < weeks(e.expires)) continue; s.threads = s.threads.filter(k => k !== t); const w = s.worlds[t.world]; if (w.site === t.id) w.site = '';
    if (e.late) { s.flags[`late_${t.id}`] = 1; s.queue.push({ type: 'scene', run: startScene(s, e.id, {}, w.i, e.late) }); continue; }
    s.done.push(t.id); s.flags[`missed_${t.id}`] = 1; out.push({ text: `Too late: ${e.title}`, tone: 'bad', kind: 'story' }, ...apply(s, e.missed, { team: here(s) }));
  }
  for (const l of [...s.later]) if (l.at <= at) { s.later = s.later.filter(k => k !== l); const e = episode(l.scene); if (e) { if (!known(s, e.id)) offer(s, e); } else if (event(l.scene)) deal(s, event(l.scene)!, l.world, l.planet); }
  return out;
}
const messages = (s: GameState): number => s.cards.filter(c => !callOf(c.scene)).length;
/** Once a week: at most one episode, or a quiet moment with somebody. */
export function tellStory(s: GameState): void {
  if (s.queue.some(q => q.type === 'scene')) return; const main = EPISODES.find(e => !e.personal && !e.finale && e.place !== 'way_home' && !known(s, e.id) && due(s, e)); if (main) { offer(s, main); return; }
  if (messages(s) || !chance(s, BAL.story.personal)) return; const own = EPISODES.find(e => e.personal && !known(s, e.id) && byId(s, e.personal)?.state === 'ready' && s.week >= e.from && holds(s, e.when)); if (own) offer(s, own);
}
/** Once a week: perhaps something lands on the desk. */
export function post(s: GameState): Card | null {
  if (s.week < BAL.story.cardsFrom || messages(s) >= BAL.story.mostCards || !chance(s, BAL.story.cardOdds)) return null;
  const list = (EVENTS as StationEvent[]).filter(e => !e.called && !(e.once && s.seen[e.id] !== undefined) && !s.cards.some(c => c.scene === e.id) && holds(s, e.when)), e = weighted(s, list, k => (k.weight ?? 10) * (s.seen[k.id] === undefined ? 2 : Math.min(0.6, 0.02 * (s.week - s.seen[k.id]))));
  return e ? deal(s, e, 0) : null;
}
/** How long a message waits for an answer, in seconds. */
export const cardLife = (e: StationEvent): number => (e.lasts === 0 ? 0 : BAL.clock.card + weeks((e.lasts ?? 1) - 1));
export function deal(s: GameState, e: StationEvent, world: number, planet = 0): Card { const life = cardLife(e), c: Card = { id: s.nextCard++, scene: e.id, world, planet, until: life ? now(s) + life : 0 }; s.cards.push(c); return c; }
/** Cards left alone take the answer printed on them. */
export function expire(s: GameState): Change[] {
  const out: Change[] = [], at = now(s); for (const c of [...s.cards]) if (c.until && c.until <= at) { s.cards = s.cards.filter(k => k !== c); const e = event(c.scene); s.seen[c.scene] = s.week; const call = callOf(c.scene); if (call) out.push(...settle(s, c, call)); if (e?.ignored) out.push({ text: `${e.title}: ${e.ignored.text}`, tone: 'plain', kind: 'card' }, ...apply(s, e.ignored.fx, { team: here(s), world: placeOf(s.worlds[c.world], c.planet) })); } return out;
}

// ---- endings -----------------------------------------------------------------------------------------------
export interface Goal { text: string; have: number; need: number; /** What would count, for the player who asks. */ hint?: string }
export interface Route { id: 'quiet_title' | 'rounds' | 'foreclosure' | 'high_water'; name: string; line: string; goals: Goal[]; ready: boolean; episode: string }
const topic = (s: GameState, t: GameState['study']['done'][number]) => (s.study.done.includes(t) ? 1 : 0), yes = (b: boolean) => (b ? 1 : 0);
/** Somebody who is on our side lives here: our own way station, a friend, or a power that thinks well of us. */
export const minded = (s: GameState, w: World): boolean => w.station === 1 || (!!w.minor && s.minors[w.minor].friend) || (!!w.owner && w.owner !== 'earth' && w.owner !== 'escheat' && opinion(s, w.owner) >= BAL.finale.bellAt);
export const friendlyBells = (s: GameState): number => s.worlds.filter(w => w.feature === 'great_bell' && !w.silent && minded(s, w)).length;
/** What must be said in the hall, and what lets you say it. Each can be had from more than one place. */
export const proofs = (s: GameState): { lent: boolean; dead: boolean; kept: boolean } => ({
  lent: !!s.flags.papers || (s.choices.remainder === 'quoted' && s.choices.collateral !== 'line_gone'),
  dead: !!s.flags.hand_taken || (s.done.includes('dead_hand') && (s.choices.amerce === 'respected' || s.choices.amerce === 'shaken')),
  kept: s.choices.clog === 'sworn' || !!s.flags.papers || (s.minors.moss.friend && s.minors.wake.met),
});
/** Hands needed: your own record counts for and against you. */
export const handsNeeded = (s: GameState): number => Math.min(BAL.finale.handsMost, BAL.finale.hands - yes(s.choices.standing === 'keeper') + yes(s.choices.standing === 'tenant') + yes(s.choices.neighbours === 'kept_dark') + yes(!!s.flags.hand_used));
export const bellsNeeded = (s: GameState): number => Math.max(BAL.finale.bellsLeast, BAL.finale.bells - yes(s.choices.standing === 'keeper') - yes(s.choices.overdue === 'shown') + yes(s.choices.overdue === 'secret'));
/** The four ways this can end on purpose. Shown from the end of season one, with live counts. */
export function routes(s: GameState): Route[] {
  const stores: Goal[] = [{ text: 'Supply laid by', have: s.res.supply, need: BAL.finale.supply }, { text: 'Alloy laid by', have: s.res.bellmetal, need: BAL.finale.bellmetal }];
  const make = (id: Route['id'], name: string, line: string, goals: Goal[]): Route => ({ id, name, line, goals, ready: goals.every(g => g.have >= g.need), episode: `finale_${id}` }), p = proofs(s), met = s.done.includes('commons');
  return [
    make('quiet_title', 'Vacant Throne', 'Stand in the hall of the Citadel, say in front of everybody whose gates these are, and ask who disputes it.', [{ text: 'Hands in the room', have: votes(s).total, need: handsNeeded(s), hint: 'Every power that trusts us raises one, and so does every small culture that calls us a friend.' }, { text: 'Proof that the gates were only lent', have: yes(p.lent), need: 1, hint: 'Their own ledger would show it. So would a scholar whose word still counts.' }, { text: 'Proof of what sits on the throne', have: yes(p.dead), need: 1, hint: 'Something carried out of the Citadel, or somebody inside who has begun to doubt.' }, { text: 'Proof that we are the keepers', have: yes(p.kept), need: 1, hint: 'Haven could swear to it. So could the ledger, or something that remembers every footstep.' }, { text: 'Legal Standing', have: topic(s, 'standing'), need: 1 }, { text: 'Everyone in one room', have: yes(met), need: 1 }, ...stores]),
    make('rounds', 'Relay', 'One system at a time goes dark, by choice, while the others keep watch.', [{ text: 'Great gates in friendly hands', have: friendlyBells(s), need: bellsNeeded(s), hint: 'A great gate counts when our outpost stands beside it, or when it stands in a friend\'s system.' }, { text: 'Master Key', have: topic(s, 'great_chord'), need: 1 }, { text: 'What the Silence is', have: yes(s.done.includes('the_score')), need: 1 }, { text: 'Everyone in one room', have: yes(met), need: 1 }, ...stores]),
    make('foreclosure', 'Citadel', 'Go in through six locked doors, and break whatever gives the orders.', [{ text: 'Their strength brought down', have: Math.max(0, BAL.finale.startStrength - s.powers.escheat.strength), need: BAL.finale.startStrength - BAL.finale.breakAt, hint: 'Beat their wardens, hold the base, and help the people they collared.' }, { text: 'Breach Doctrine', have: topic(s, 'breach'), need: 1 }, { text: 'The way in', have: yes(s.done.includes('dead_hand')), need: 1 }, ...stores]),
    make('high_water', 'Last Gate', 'Shut our own gate down from this side, for good, and let the Silence pass.', [{ text: 'What the Silence is', have: yes(s.done.includes('the_score') || silentNear(s)), need: 1 }, { text: 'Shutdown Protocol', have: yes(topic(s, 'rest_notation') > 0 || silentNear(s)), need: 1 }]),
  ];
}
/** The silence is one step from home: the last way out opens without conditions. */
/** The systems next to Earth that still answer. When the last one goes dark it is over. */
export const lastLit = (s: GameState): GameState['worlds'] => s.worlds.filter(w => w.kind === 'world' && w.ring === 1 && !w.silent);
export const silentNear = (s: GameState): boolean => s.season >= 3 && !s.worlds.some(w => w.kind === 'world' && !w.coda && w.ring >= 3 && !w.silent);
export const endingsShown = (s: GameState): boolean => s.season >= 2 || !!s.flags.endings_shown;
/** Begin the last episode of a route. */
export function beginFinale(s: GameState, id: Route['id']): { ok: true } | { ok: false; why: string } { const r = routes(s).find(k => k.id === id)!; if (!r.ready) return { ok: false, why: 'We are not ready. Not everything is in place.' }; const e = episode(r.episode); if (!e) return { ok: false, why: 'Not yet.' }; if (s.queue.length || s.field || s.raid) return { ok: false, why: 'One crisis at a time. Finish this one first.' }; if (id !== 'high_water') { s.res.supply -= BAL.finale.supply; s.res.bellmetal -= BAL.finale.bellmetal; } s.queue.push({ type: 'scene', run: startScene(s, e.id, {}) }); return { ok: true }; }
export const EPILOGUE = (id: EndingId): string => `ending_${id}`;
export const distance = gap;
