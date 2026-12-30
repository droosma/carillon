import { BAL } from '../content/balance.ts';
import { KITS, RELICS } from '../content/gear.ts';
import { POWERS } from '../content/powers.ts';
import { PURPOSES, purposeFlag } from '../content/purposes.ts';
import { gain, giveRelic } from './fx.ts';
import { gains, working } from './ground.ts';
import { gap } from './hex.ts';
import { studyPace } from './life.ts';
import { byId } from './people.ts';
import { pick } from './rng.ts';
import { note } from './text.ts';
import { weeks } from './time.ts';
import type { Crew, GameState, KitId, PowerId, PurposeId, RelicId, Reply, Res, World } from './types.ts';

const P = BAL.purpose, no = (why: string): Reply => ({ ok: false, why });
export const purposeIds = Object.keys(PURPOSES) as PurposeId[];
export const buildingsOf = (w: World): number => w.planets.reduce((n, p) => n + p.works.filter(k => k.left <= 0).length, 0);
export const resident = (s: GameState, w: World): Crew | undefined => s.crew.find(c => c.state === 'posted' && c.post === w.i);
const active = (s: GameState, id: PurposeId): World[] => s.worlds.filter(w => w.purpose?.id === id && working(w));
const giving = (s: GameState, id: PurposeId): World[] => active(s, id).filter(w => id !== 'research' || !!resident(s, w)).sort((a, b) => a.purpose!.order - b.purpose!.order);
const shareAt = (rank: number): number => P.shares[rank] ?? 0;
export function shareOf(s: GameState, w: World, id: PurposeId): number {
  if (w.purpose?.id !== id) return 0; const rank = giving(s, id).indexOf(w); return rank < 0 ? 0 : shareAt(rank);
}

const arrays = (w: World): number => w.planets.reduce((n, p, k) => n + p.works.filter(b => b.id === 'mast' && b.left <= 0).reduce((sum, b) => sum + gains(w, k, b.at, b.id).reduce((v, g) => v + (g.res === 'insight' ? g.v : 0), 0), 0), 0);
export const labsBonus = (s: GameState, w: World): number => P.research * shareOf(s, w, 'research');
const findingsFrom = (s: GameState, w: World, bonus: number): number => [...new Set(w.planets.map(p => p.biome))].reduce((n, b) => n + studyPace(s, b, o => (o === w ? bonus : labsBonus(s, o))) - studyPace(s, b, o => (o === w ? 0 : labsBonus(s, o))), 0);
export const warning = (s: GameState): number => weeks(P.listening.weeks * giving(s, 'listening').reduce((n, w) => n + shareOf(s, w, 'listening'), 0));
export const listener = (s: GameState): World | undefined => giving(s, 'listening')[0];
export const purposeEcho = (s: GameState): number => active(s, 'listening').length * P.listening.echo;
export const dislikes = (s: GameState, id: PowerId): number => active(s, 'trade').filter(w => w.purpose!.against === id).length * P.trade.dislike;

export function purposeLines(s: GameState, res: Res): { text: string; v: number }[] {
  if (res === 'supply') return [{ text: 'Keeping our havens', v: -active(s, 'haven').length * P.haven.supply }];
  if (res === 'insight') return [{ text: 'Research stations', v: giving(s, 'research').reduce((n, w) => n + arrays(w) * labsBonus(s, w), 0) }];
  if (res === 'influence') return [{ text: 'Trading places', v: giving(s, 'trade').reduce((n, w) => n + P.trade.influence * shareOf(s, w, 'trade'), 0) }];
  return [];
}

export function againstFor(s: GameState, w: World): PowerId {
  const others = (Object.keys(POWERS) as PowerId[]).filter(p => p !== 'escheat'), met = others.filter(p => s.powers[p].met), far = (p: PowerId): number => gap(w, s.worlds[s.powers[p].seat]);
  return [...(met.length ? met : others)].sort((a, b) => far(a) - far(b))[0];
}

export interface Terms { share: number; insight: number; findings: number; rest: number; warning: number; influence: number; goodsEvery: number; supply: number; echo: number; lives: boolean; against?: PowerId }
export function purposeTerms(s: GameState, w: World, id: PurposeId): Terms {
  const had = giving(s, id), rank = w.purpose?.id === id && had.includes(w) ? had.indexOf(w) : had.length, share = shareAt(rank);
  const terms: Terms = { share, insight: 0, findings: 0, rest: 0, warning: 0, influence: 0, goodsEvery: 0, supply: 0, echo: 0, lives: false };
  if (id === 'research') return { ...terms, insight: arrays(w) * P.research * share, findings: findingsFrom(s, w, P.research * share), lives: true };
  if (id === 'haven') return { ...terms, rest: share, supply: P.haven.supply };
  if (id === 'listening') return { ...terms, warning: weeks(P.listening.weeks * share), echo: P.listening.echo };
  return { ...terms, influence: P.trade.influence * share, goodsEvery: share ? weeks(P.trade.every / share) : 0, against: w.purpose?.against ?? againstFor(s, w) };
}

function freeReply(c: Crew | undefined): Reply { return !c ? no('Somebody has to live there.') : c.state !== 'ready' || c.far ? no(`${c.short} is not ready.`) : { ok: true }; }
function outpostReply(w: World): Reply { if (w.silent) return no('No answer from there. Not any more.'); return working(w) ? { ok: true } : no(w.building ? 'The outpost has to be finished first.' : 'Needs an outpost there first.'); }
export function purposeReply(s: GameState, w: World, id: PurposeId, crew?: string): Reply {
  if (purposeFlag.unoffered) return no('Not offered yet.'); const out = outpostReply(w); if (!out.ok) return out; if (w.purpose) return no(`That outpost is a ${PURPOSES[w.purpose.id].name.toLowerCase()} already.`);
  const n = buildingsOf(w); if (n < P.buildings) return no(`Needs ${P.buildings} buildings in this system. ${n} stand.`);
  if (id === 'research') { const free = freeReply(crew ? byId(s, crew) : s.crew.find(c => freeReply(c).ok)); if (!free.ok) return free; }
  const share = shareAt(giving(s, id).length);
  return share === 1 ? { ok: true } : { ok: true, note: share ? 'We have one already. A second brings half.' : 'We have two already. A third adds nothing.' };
}
export function sendHome(c: Crew): void { c.state = 'away'; c.left = weeks(P.back); delete c.post; }
function moveIn(s: GameState, w: World, c: Crew): void { const old = resident(s, w); if (old) sendHome(old); c.state = 'posted'; c.post = w.i; note(s, `${c.name} moved to the research station on ${w.name}.`, 'crew'); }
export function choosePurpose(s: GameState, w: World, id: PurposeId, crew?: string): Reply {
  const r = purposeReply(s, w, id, crew); if (!r.ok) return r; const c = crew ? byId(s, crew) : undefined; if (id === 'research' && !c) return no('Somebody has to live there.');
  w.purpose = { id, order: 1 + Math.max(0, ...s.worlds.map(o => o.purpose?.order ?? 0)), ...(id === 'trade' ? { against: againstFor(s, w), goods: 0 } : {}) };
  note(s, `Our outpost on ${w.name} is a ${PURPOSES[id].name.toLowerCase()} now.`, 'base'); if (id === 'research') moveIn(s, w, c!); return { ok: true };
}
export function settleIn(s: GameState, w: World, crew: string): Reply {
  if (w.purpose?.id !== 'research') return no('Nobody lives there.'); const out = outpostReply(w); if (!out.ok) return out; const c = byId(s, crew), free = freeReply(c); if (!free.ok) return free; moveIn(s, w, c!); return { ok: true };
}
export function callBack(s: GameState, w: World): Reply { const c = resident(s, w); if (!c) return no('Nobody of ours lives there.'); sendHome(c); return { ok: true }; }

export function tradeWeek(s: GameState, say: (text: string) => void): void {
  for (const w of giving(s, 'trade')) {
    const p = w.purpose!; p.goods = (p.goods ?? 0) + shareOf(s, w, 'trade'); if (p.goods < P.trade.every) continue; p.goods -= P.trade.every;
    const kits = (Object.keys(KITS) as KitId[]).filter(k => KITS[k].from === 'find' && !s.kits.includes(k)), relics = (Object.keys(RELICS) as RelicId[]).filter(r => !s.relics.some(o => o.id === r));
    const found = [...kits, ...relics], id = found.length ? pick(s, found) : undefined;
    if (!id) { gain(s, 'supply', BAL.kitSpare); say(`The trading place on ${w.name} sends ${BAL.kitSpare} Supply`); }
    else if (id in KITS) { s.kits.push(id as KitId); say(`The trading place on ${w.name} has a kit for us: ${KITS[id as KitId].name}`); }
    else { giveRelic(s, id as RelicId); say(`The trading place on ${w.name} has a relic for us: ${RELICS[id as RelicId].name}`); }
  }
}
