// Shots from both sides, and what ours do to the resolve of the wardens. docs/BATTLES.md, "Shooting" and "Resolve".
import { BAL } from '../../content/balance.ts';
import { FOES } from '../../content/foes.ts';
import { oddsWith, rollBand, type Odds } from '../checks.ts';
import { stageOf, thereOf } from '../field.ts';
import { gear } from '../fx.ts';
import { carried, common, type Part } from '../mods.ts';
import { able, byId, clamp, gainXp, rallies, strain, wound } from '../people.ts';
import { d100 } from '../rng.ts';
import { parOf } from '../scene.ts';
import type { Band, Battle, Clash, Field, Fighter, GameState, Tag } from '../types.ts';
import type { BattleEvent, Played } from './battle.ts';
import { HEXES, steps } from './field.ts';
import { setDown } from './gate.ts';
import { cover, sees } from './sight.ts';

export interface Aim { odds: Odds; cover: 0 | 1 | 2; far: number; /** What it does when it works, and better than hoped. */ damage: [number, number] }

const DAMAGE: [number, number] = [1, 2];
const HURT: Record<Band, number> = { triumph: DAMAGE[1], success: DAMAGE[0], setback: 0, failure: 0 };

/** The shot of this one at that one, with every reason. When there is no shot, `why` says what is in the way. */
export function aim(s: GameState, who: string, at: string, from?: number): Aim | { why: string } {
  const c = s.field?.clash, b = c?.battle; if (!c || !b || c.over) return { why: 'There is no battle.' };
  const p = b.who.find(q => q.id === who && q.side === 'ours'), t = b.who.find(q => q.id === at && q.side === 'theirs');
  if (!p) return { why: 'Nobody of ours by that name is here.' }; if (p.out) return { why: 'They are not on their feet.' };
  if (p.carries) return { why: 'Their hands are full.' };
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
export function shake(c: Clash, b: Battle, n: number, how: 'won' | 'talked' = 'won'): BattleEvent[] {
  const lost = Math.min(n, b.resolve); if (!lost) return [];
  b.resolve -= lost; c.resolve = Math.ceil(c.full * b.resolve / b.full);
  const events: BattleEvent[] = [{ e: 'resolve', left: b.resolve, lost }]; if (b.resolve) return events;
  for (const q of b.who) if (q.side === 'theirs' && !q.out) { q.out = 'ran'; q.actions = 0; }
  c.over = how;
  return [...events, { e: 'over', how: c.over }];
}

export function fall(b: Battle, t: Fighter): BattleEvent[] {
  t.out = 'down'; t.actions = 0; delete t.pinned; delete t.ducked; delete t.watch;
  return [{ e: 'down', who: t.id }, ...setDown(b, t)];
}

export const standing = (b: Battle): Fighter[] => b.who.filter(p => p.side === 'ours' && !p.out);

/** What a hit on a warden does: the health it takes, and what that takes from their resolve. */
export function toll(t: Fighter, behind: Aim['cover'], damage: number): { hurt: number; loss: number } {
  const hurt = Math.min(damage, t.hp!);
  return { hurt, loss: hurt + (behind === 0 ? 1 : 0) + (hurt < t.hp! ? 0 : t.head ? 2 : 1) };
}

/** One of ours lets go of a shot that there is: the die, the damage and what it does to their resolve. */
function loose(s: GameState, p: Fighter, t: Fighter, a: Aim, watch: { watch?: true } = {}): BattleEvent[] {
  const c = s.field!.clash!, b = c.battle!;
  const { band } = rollBand(s, a.odds), { hurt, loss } = toll(t, a.cover, HURT[band]);
  if (!p.learned) { p.learned = true; gainXp(s, a.odds.lead, BAL.xp.lead); }
  const events: BattleEvent[] = [{ e: 'shot', who: p.id, at: t.id, band, hurt, ...watch }];
  if (band === 'setback') t.pinned = true;
  if (!hurt) return events;

  t.hp! -= hurt;
  if (!t.hp) events.push(...fall(b, t));
  events.push(...shake(c, b, loss));
  return events;
}

export function shoot(s: GameState, who: string, at: string): Played {
  const a = aim(s, who, at); if ('why' in a) return { ok: false, why: a.why };
  const b = s.field!.clash!.battle!, p = b.who.find(q => q.id === who)!, t = b.who.find(q => q.id === at)!;
  if (p.actions < 1) return { ok: false, why: 'They have no actions left.' };
  p.actions = 0;
  return { ok: true, events: loose(s, p, t, a) };
}

/** A hit on one of ours: the suit takes it, or it is one wound unless armour takes it. Says what it cost in health. */
export function harm(s: GameState, p: Fighter): { hurt: number; suit?: true; rally?: true } {
  if (p.suit) { p.suit--; p.pinned = true; return { hurt: 0, suit: true }; }
  const f = s.field!, who = byId(s, p.id)!, had = who.hp, fallen = rallies(s, who);
  wound(s, who, 1, gear({ team: thereOf(s), extra: carried(f.kits, f.approach) }));
  return { hurt: had - who.hp, ...(fallen && f.rallied?.includes(who.id) && { rally: true as const }) };
}

/** A warden shoots at one of ours, with a chance out of a hundred. */
export function theirShot(s: GameState, p: Fighter, at: Fighter, chance: number, watch: { watch?: true } = {}): BattleEvent[] {
  const c = s.field!.clash!, b = c.battle!, who = byId(s, at.id)!, roll = d100(s), shot = { e: 'shot' as const, who: p.id, at: at.id, ...watch };
  p.actions = 0; delete p.idle;
  if (roll > chance) {
    if (roll > chance + BAL.battle.grazed || at.shaken || who.role === 'vanguard') return [{ ...shot, band: 'failure', hurt: 0 }];
    at.shaken = true; strain(who, 1);
    return [{ ...shot, band: 'setback', hurt: 0, near: true }];
  }
  const events: BattleEvent[] = [{ ...shot, band: 'success', ...harm(s, at) }];
  if (who.hp > 0) return events;
  events.push(...fall(b, at));
  if (!standing(b).length) { c.over = 'lost'; events.push({ e: 'over', how: c.over }); }
  return events;
}

/** The shot of somebody who keeps watch, at somebody who is walking past, with the odds of this moment. */
export function watchShot(s: GameState, p: Fighter, at: Fighter): BattleEvent[] {
  p.watch!--;
  if (p.side === 'theirs') return theirShot(s, p, at, theirChance(s, p.at, at.id).chance, { watch: true });
  const a = aim(s, p.id, at.id);
  return 'why' in a ? [] : loose(s, p, at, a, { watch: true });
}
