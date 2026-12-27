// Our shots at the wardens, and what they do to their resolve. docs/BATTLES.md, "Shooting" and "Resolve".
import { BAL } from '../../content/balance.ts';
import { FOES } from '../../content/foes.ts';
import { oddsWith, rollBand, type Odds } from '../checks.ts';
import { stageOf } from '../field.ts';
import { common, type Part } from '../mods.ts';
import { able, byId, clamp, gainXp } from '../people.ts';
import { parOf } from '../scene.ts';
import type { Band, Battle, Clash, Field, Fighter, GameState, Tag } from '../types.ts';
import type { BattleEvent, Played } from './battle.ts';
import { HEXES, steps } from './field.ts';
import { cover, sees } from './sight.ts';

export interface Aim { odds: Odds; cover: 0 | 1 | 2; far: number; /** What it does when it works, and better than hoped. */ damage: [number, number] }

const DAMAGE: [number, number] = [1, 2];
const HURT: Record<Band, number> = { triumph: DAMAGE[1], success: DAMAGE[0], setback: 0, failure: 0 };

/** The shot of this one at that one, with every reason. When there is no shot, `why` says what is in the way. */
export function aim(s: GameState, who: string, at: string, from?: number): Aim | { why: string } {
  const c = s.field?.clash, b = c?.battle; if (!c || !b || c.over) return { why: 'There is no battle.' };
  const p = b.who.find(q => q.id === who && q.side === 'ours'), t = b.who.find(q => q.id === at && q.side === 'theirs');
  if (!p) return { why: 'Nobody of ours by that name is here.' }; if (p.out) return { why: 'They are not on their feet.' };
  if (!t || t.out) return { why: 'There is nobody to shoot at.' };
  const place = from ?? p.at; if (from !== undefined && (!HEXES[from] || b.field.kind[from] !== 0)) return { why: 'Nobody can stand there.' };
  if (!sees(b.field, place, t.at)) return { why: 'Something tall is in the way.' };

  const B = BAL.battle, behind = cover(b.field, t.at, place), far = steps(place, t.at), ground: Part[] = [{ label: 'A shot across open ground', v: B.shot }];
  if (behind) ground.push(behind === 1 ? { label: 'They have half cover', v: -B.half } : { label: 'They have full cover', v: -B.full });
  else ground.push({ label: 'They stand in the open', v: B.bare });
  if (far > B.near) ground.push({ label: `${far} hexagons away`, v: -B.far * (far - B.near) });
  if (t.ducked) ground.push({ label: 'They keep their heads down', v: -B.duck });

  const st = stageOf(s), shooter = byId(s, p.id)!, team = able(st.team).filter(m => !b.who.find(q => q.id === m.id)?.out);
  const tags: Tag[] = ['combat', ...FOES[c.foe].tags.filter(k => k !== 'combat')];
  const odds = oddsWith(s, team, { skill: 'force', diff: c.strength, tags }, { par: parOf(s, st), pip: st.pip, kits: st.kits, approach: st.approach, lessons: s.lessons, ground }, shooter, common(s));
  return { odds, cover: behind, far, damage: [...DAMAGE] };
}

/** Everybody this one could shoot at now, best first. */
export function targets(s: GameState, who: string): { at: string; aim: Aim }[] {
  const b = s.field?.clash?.battle, p = b?.who.find(q => q.id === who); if (!b || !p || p.actions < 1) return [];
  return b.who.flatMap(t => { const a = aim(s, who, t.id); return 'why' in a ? [] : [{ at: t.id, aim: a }]; }).sort((x, y) => y.aim.odds.chance - x.aim.odds.chance || x.aim.far - y.aim.far);
}

/** What the ground says about a shot at one of ours who stands there, for somebody who shoots from there. */
export function theirGround(f: Field, at: number, from: number): Part[] {
  const B = BAL.battle, behind = cover(f, at, from), far = steps(at, from), parts: Part[] = [];
  if (behind) parts.push(behind === 1 ? { label: 'Half cover', v: -B.half } : { label: 'Full cover', v: -B.full });
  else parts.push({ label: 'In the open', v: B.bare });
  if (far > B.near) parts.push({ label: `${far} hexagons away`, v: -B.far * (far - B.near) });
  return parts;
}

/** Their chance to hit this one of ours from a hexagon, line by line. `where` asks about another place than where they are. */
export function theirChance(s: GameState, from: number, at: string, where?: number): { chance: number; parts: Part[] } {
  const b = s.field?.clash?.battle, p = b?.who.find(q => q.id === at && q.side === 'ours');
  if (!b || !p || p.out || !sees(b.field, from, where ?? p.at)) return { chance: 0, parts: [] };
  const B = BAL.battle, danger = s.worlds[s.field!.world].tier;
  const parts: Part[] = [{ label: 'Wardens with rifles', v: B.theirs }, { label: `Danger ${danger}`, v: B.perDanger * danger }, ...theirGround(b.field, where ?? p.at, from)];
  if (p.ducked) parts.push({ label: 'Head down', v: -B.duck });
  return { chance: clamp(parts.reduce((n, q) => n + q.v, 0), B.least, B.most), parts };
}

/** Their resolve falls. The fight follows in proportion, and at nothing they all run. */
function shake(c: Clash, b: Battle, n: number): BattleEvent[] {
  const lost = Math.min(n, b.resolve); if (!lost) return [];
  b.resolve -= lost; c.resolve = Math.ceil(c.full * b.resolve / b.full);
  const events: BattleEvent[] = [{ e: 'resolve', left: b.resolve, lost }]; if (b.resolve) return events;
  for (const q of b.who) if (q.side === 'theirs' && !q.out) { q.out = 'ran'; q.actions = 0; }
  c.over = 'won';
  return [...events, { e: 'over', how: c.over }];
}

function fall(t: Fighter): void { t.out = 'down'; t.actions = 0; delete t.pinned; delete t.ducked; }

export function shoot(s: GameState, who: string, at: string): Played {
  const a = aim(s, who, at); if ('why' in a) return { ok: false, why: a.why };
  const c = s.field!.clash!, b = c.battle!, p = b.who.find(q => q.id === who)!, t = b.who.find(q => q.id === at)!;
  if (p.actions < 1) return { ok: false, why: 'They have no actions left.' };

  const { band } = rollBand(s, a.odds), hurt = Math.min(HURT[band], t.hp!);
  p.actions = 0; if (!p.learned) { p.learned = true; gainXp(s, a.odds.lead, BAL.xp.lead); }
  const events: BattleEvent[] = [{ e: 'shot', who, at, band, hurt }];
  if (band === 'setback') t.pinned = true;
  if (!hurt) return { ok: true, events };

  t.hp! -= hurt;
  let loss = hurt + (a.cover === 0 ? 1 : 0);
  if (!t.hp) { fall(t); events.push({ e: 'down', who: at }); loss += t.head ? 2 : 1; }
  events.push(...shake(c, b, loss));
  return { ok: true, events };
}
