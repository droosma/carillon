// The Training hall. Somebody who is put to training is missed on a mission until they are done, or called back. It goes on by itself.
import { BAL } from '../content/balance.ts';
import { ROLES, SKILL_NAME } from '../content/crew.ts';
import { TACTICS } from '../content/foes.ts';
import { bondKey, skillOf } from './checks.ts';
import { working, SLOT_NEIGHBOURS } from './mods.ts';
import { byId, pairUp } from './people.ts';
import { note, plural } from './text.ts';
import { weeks } from './time.ts';
import type { RoleId, TacticId } from './ids.ts';
import type { Tell } from './labour.ts';
import type { Course, Crew, GameState, Reply, } from './types.ts';

const EPS = 1e-6;
/** Trades whose addition on the ground is not an action that is chosen. */
const QUICK_ONLY: RoleId[] = ['vanguard', 'pathfinder'];
const no = (why: string): Reply => ({ ok: false, why }), yes: Reply = { ok: true };

/** How many can train at once: two when the hall stands next to the Crew quarters. */
export function trainPlaces(s: GameState): number {
  const beside = (slot: number): boolean => SLOT_NEIGHBOURS[slot].some(n => { const r = s.rooms[n]; return r?.id === 'quarters' && !r.left && !r.broken; });
  return s.rooms.reduce((n, r, slot) => Math.max(n, r?.id === 'drill' && !r.left && !r.broken ? (beside(slot) ? 2 : 1) : 0), 0);
}
/** Where the Training hall is: a working one first, and -1 when there is none. */
export const hallSlot = (s: GameState): number => { const ok = s.rooms.findIndex(r => r?.id === 'drill' && !r.left && !r.broken); return ok < 0 ? s.rooms.findIndex(r => r?.id === 'drill') : ok; };
export const trainees = (s: GameState): Crew[] => s.crew.filter(c => c.training);
/** Somebody who has seen enough to show others, at home and rested. They are not away for it. */
export const teacher = (s: GameState): Crew | undefined => s.crew.find(c => c.state === 'ready' && !c.far && c.level >= BAL.training.teacher.level && c.strain < BAL.strain.tired);
const pace = (s: GameState): number => (teacher(s) ? 1 / (1 - BAL.training.teacher.faster) : 1);
/** Seconds until this person is done, as things are now. */
export const trainingTime = (s: GameState, c: Crew): number => (!c.training ? 0 : working(s, 'drill') ? Math.ceil(c.training.left / pace(s) - EPS) : Infinity);

const key = (c: Course): string => (c.kind === 'skill' ? `skill:${c.skill}` : c.kind === 'trade' ? `trade:${c.role}` : `together:${c.with}`);
const mirrored = (who: string, c: Course): Course => (c.kind === 'together' ? { kind: 'together', with: who } : c);
const pupils = (s: GameState, who: string, c: Course): Crew[] => [who, ...(c.kind === 'together' ? [c.with] : [])].map(id => byId(s, id)).filter((p): p is Crew => !!p);
/** Seconds the whole course takes without a teacher: every course somebody has finished makes their next one a week longer. */
export const courseTime = (s: GameState, who: string, c: Course): number => weeks(BAL.training.weeks[c.kind] + Math.max(0, ...pupils(s, who, c).map(p => p.courses ?? 0)));

function free(p: Crew): string {
  if (p.training) return `${p.short} is already training.`; if (p.far) return `${p.short} lives at Antiphon.`; if (p.state !== 'ready') return `${p.short} is not ready.`;
  return p.hp < p.maxHp ? `${p.short} is wounded.` : '';
}
export function trainReply(s: GameState, who: string, c: Course): Reply {
  const p = byId(s, who); if (!p) return no('They are not here.');
  if (!working(s, 'drill')) return no('Needs a Training hall that works.');
  const other = c.kind === 'together' ? byId(s, c.with) : undefined; if (c.kind === 'together' && (!other || other === p)) return no('It takes two people.');
  const why = free(p) || (other ? free(other) : ''); if (why) return no(why);
  if (trainees(s).length + (other ? 2 : 1) > trainPlaces(s)) return no(trainPlaces(s) < 2 ? 'One at a time. Next to the Crew quarters the Training hall takes two.' : 'The Training hall is full.');
  if (c.kind === 'skill' && p.skill[c.skill] >= BAL.training.skillMost) return no(`Training cannot teach ${p.short} more of that.`);
  if (c.kind === 'trade' && p.trade) return no(`${p.short} has a second trade already.`);
  if (c.kind !== 'trade') return yes;
  if (c.role === p.role) return no('That is their own trade.');
  return QUICK_ONLY.includes(c.role) ? { ok: true, note: 'On the ground round a gate this trade adds nothing. It counts in a quick fight.' } : yes;
}
export function train(s: GameState, who: string, c: Course): Reply {
  const r = trainReply(s, who, c); if (!r.ok) return r;
  const all = courseTime(s, who, c), list = pupils(s, who, c), theirs = (p: Crew): Course => (p.id === who ? { ...c } : mirrored(who, c)), done = Math.min(...list.map(p => p.learnt?.[key(theirs(p))] ?? 0));
  for (const p of list) { p.state = 'training'; p.training = { course: theirs(p), left: all * (1 - done), all }; }
  note(s, `${list.map(p => p.short).join(' and ')} started training.`, 'crew'); return yes;
}
/** Out of the course, with what was learned kept for the next time it is taken up. */
function breakOff(p: Crew): void {
  const t = p.training!, done = 1 - t.left / t.all; if (done > EPS) (p.learnt ??= {})[key(t.course)] = done;
  delete p.training; if (p.state === 'training') p.state = 'ready';
}
export function recall(s: GameState, who: string): Reply {
  const p = byId(s, who); if (!p?.training) return no('They are not training.');
  for (const q of pupils(s, who, p.training.course)) if (q.training) breakOff(q);
  return yes;
}

function learn(s: GameState, p: Crew, c: Course): string {
  if (c.kind === 'skill') {
    const had = skillOf(p, c.skill); if (p.skill[c.skill] < BAL.training.skillMost) p.skill[c.skill]++; const has = skillOf(p, c.skill);
    return has > had ? `${p.short} has finished training: ${SKILL_NAME[c.skill]} ${had} to ${has}` : `${p.short} has finished training`;
  }
  if (c.kind === 'trade') { p.trade = c.role; return `${p.short} has learned a second trade: ${TACTICS[ROLES[c.role].tactic as TacticId].name}`; }
  const other = byId(s, c.with)!, k = bondKey(p.id, other.id); s.bonds[k] = (s.bonds[k] ?? 0) + BAL.training.bond; pairUp(s, [p, other]);
  return `${p.short} and ${other.short} have finished training together: a bond as from ${plural(BAL.training.bond, 'more mission')}`;
}
/** Whether this person can go on with the course: something else may have taken them, or the hall. */
function holds(s: GameState, p: Crew): boolean {
  const c = p.training!.course, partner = c.kind === 'together' ? byId(s, c.with) : undefined;
  if (p.state !== 'training' || p.hp < p.maxHp || !s.rooms.some(r => r?.id === 'drill')) return false;
  return c.kind !== 'together' || (partner?.training?.course.kind === 'together' && partner.training.course.with === p.id && partner.state === 'training' && partner.hp >= partner.maxHp);
}
/** One second of training. True when somebody is done. */
export function trainSecond(s: GameState, tell: Tell): boolean {
  for (const p of trainees(s)) {
    if (!p.training || holds(s, p)) continue;
    const off: Crew[] = [];
    for (const q of pupils(s, p.id, p.training.course)) if (q.training && (q === p || !holds(s, q))) { breakOff(q); if (q.state !== 'dead') off.push(q); }
    if (!off.length) continue;
    const text = `${off.map(q => q.short).join(' and ')} had to stop training`;
    tell(text, 'bad', 'crew', { to: { to: 'person', crew: off[0].id } }); note(s, `${text}.`, 'crew');
  }
  if (!working(s, 'drill')) return false;
  const step = pace(s); let done = false;
  for (const p of trainees(s)) p.training!.left -= step;
  for (const p of trainees(s)) {
    if (!p.training || p.training.left > EPS) continue;
    const c = p.training.course, list = pupils(s, p.id, c), text = learn(s, p, c); done = true;
    for (const q of list) { delete q.learnt?.[key(q.training!.course)]; delete q.training; q.state = 'ready'; q.courses = (q.courses ?? 0) + 1; }
    tell(text, 'good', 'crew', { to: { to: 'train', crew: p.id }, face: p.id }); note(s, `${text}.`, 'crew');
  }
  return done;
}
