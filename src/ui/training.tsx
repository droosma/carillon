// The Training hall on the screen: who trains, what, how long it still takes, and the choice of who and what in two steps.
import './training.css';
import { BAL } from '../content/balance.ts';
import { PERKS, ROLES, TRAITS } from '../content/crew.ts';
import { TACTICS } from '../content/foes.ts';
import { skillOf } from '../core/checks.ts';
import { working } from '../core/mods.ts';
import { byId, here } from '../core/people.ts';
import { list, plural } from '../core/text.ts';
import { span, weeks } from '../core/time.ts';
import type { Course, Crew, GameState, Reply, RoleId, Skill } from '../core/types.ts';
import { hallSlot, teacher, trainees, trainingTime, trainPlaces, trainReply, train } from '../core/training.ts';
import { Left, Live } from './clock.tsx';
import { Icon } from './icons.tsx';
import { Button, cx, Face, hideTip, roleName, SKILL_NAME } from './parts.tsx';
import { act, set } from './session.ts';

const SKILLS = Object.keys(SKILL_NAME) as Skill[], ROLE_IDS = Object.keys(ROLES) as RoleId[];

/** The action of a role, as it is called in a fight. */
export const actionOf = (role: RoleId): string => TACTICS[ROLES[role].tactic as keyof typeof TACTICS].name;
/** What a course is, in a few words. */
export function courseName(s: GameState, c: Course): string {
  return c.kind === 'skill' ? SKILL_NAME[c.skill] : c.kind === 'trade' ? `Second trade: ${actionOf(c.role)}` : `Together with ${byId(s, c.with)?.short ?? 'somebody'}`;
}

/** The rules asked what a course would be, on a copy that is thrown away: what is promised here is what they give. */
export function promise(s: GameState, who: string, course: Course): { reply: Reply; seconds: number; teacher?: Crew } {
  const reply = trainReply(s, who, course), t: GameState = { ...s, crew: s.crew.map(c => ({ ...c })), log: [] };
  if (!train(t, who, course).ok) return { reply, seconds: 0 };
  return { reply, seconds: trainingTime(t, byId(t, who)!), teacher: teacher(t) };
}
/** What a course in a skill gives this person: "Craft 3 to 4". */
export function gain(c: Crew, skill: Skill): string {
  return `${SKILL_NAME[skill]} ${skillOf(c, skill)} to ${skillOf({ ...c, skill: { ...c.skill, [skill]: c.skill[skill] + 1 } }, skill)}`;
}
const weakest = (c: Crew): Skill => [...SKILLS].sort((a, b) => c.skill[a] - c.skill[b])[0];
/** Why nobody at all can be put to training now, if that is so. */
export function hallWhy(s: GameState): string {
  if (!working(s, 'drill')) return 'Needs a Training hall that works.';
  const answers = here(s).filter(c => !c.training).map(c => trainReply(s, c.id, { kind: 'skill', skill: weakest(c) }));
  if (answers.some(r => r.ok)) return '';
  if (trainees(s).length >= trainPlaces(s)) return trainPlaces(s) < 2 ? 'One at a time. Next to the Crew quarters the Training hall takes two.' : 'The Training hall is full.';
  return 'Nobody is free to train.';
}
/** What somebody has from the hall so far. */
export function learned(c: Crew): string {
  return [c.trade ? `Second trade: ${actionOf(c.trade)}` : '', c.courses ? `${plural(c.courses, 'course')} finished` : ''].filter(Boolean).join('. ');
}

export const openTraining = (who: string): void => { hideTip(); set({ train: who }); };
export function callBack(who: string): void { hideTip(); act({ do: 'recall', who }); }

/** One of those who train, with how far they are, and the way to call them back. */
export function Trainee({ s, c }: { s: GameState; c: Crew }) {
  const t = c.training!, left = trainingTime(s, c), pair = t.course.kind === 'together' ? byId(s, t.course.with) : undefined;
  return <div class="tr-one"><Face of={c} size={40} />
    <span class="tr-what"><b>{c.short}</b><small>{courseName(s, t.course)}</small><span class="st-due"><Live v={t.all - t.left} of={t.all} tone="bronze" label={`Training of ${c.short}`} /><Left s={left} /></span>{!Number.isFinite(left) && <small>The hall does not work. They wait.</small>}</span>
    <Button class="small tr-back" icon="undo" label={pair ? `Call ${c.short} and ${pair.short} back` : `Call ${c.short} back`} onClick={() => callBack(c.id)} tip={() => <p class="why">What was learned so far counts when the course is taken up again.</p>}>{pair ? 'Call both back' : 'Call back'}</Button></div>;
}

/** The hall: who trains, who shows them, and the way to put somebody else to it. */
export function Hall({ s }: { s: GameState }) {
  const list2 = trainees(s), places = trainPlaces(s), shows = teacher(s), no = hallWhy(s);
  return <section class="tr-hall" aria-label="Training"><h3>Training {places > 0 && <small>{list2.length} of {places} {places > 1 ? 'places' : 'place'} taken</small>}</h3>
    {list2.map(c => <Trainee key={c.id} s={s} c={c} />)}
    {places > 0 && <p class="hint">{shows ? `${shows.short} is at home to show them: a third less time.` : `No teacher at home. Somebody of level ${BAL.training.teacher.level}, rested, takes a third off.`}</p>}
    <Button wide kind={no ? 'plain' : 'gold'} icon="level" class="tr-put" no={no || undefined} onClick={() => openTraining('')}>Put somebody to training</Button>
    {no && <p class="hint tr-why">{no}</p>}
  </section>;
}

/** Step one: who. */
export function Who({ s }: { s: GameState }) {
  return <div class="tr-list" role="group" aria-label="Who trains">{here(s).map(c => <Person key={c.id} s={s} c={c} />)}</div>;
}
function Person({ s, c }: { s: GameState; c: Crew }) {
  const p = promise(s, c.id, { kind: 'skill', skill: weakest(c) }), no = c.training ? `${c.short} is already training.` : p.reply.ok || c.skill[weakest(c)] >= BAL.training.skillMost ? '' : p.reply.why;
  const values = SKILLS.map(k => skillOf(c, k)), high = Math.max(...values), low = Math.min(...values), had = learned(c);
  return <button type="button" class="tr-row tr-who" aria-disabled={no ? 'true' : undefined} onClick={() => !no && openTraining(c.id)}>
    <Face of={c} size={48} />
    <span class="tr-what"><b>{c.name}</b><small>{roleName(c)}, level {c.level}</small>
      <span class="tr-skills">{SKILLS.map((k, i) => <span key={k} class={cx(values[i] === high && 'good', values[i] === low && 'bad')}><Icon name={k} size={14} />{SKILL_NAME[k]} {values[i]}</span>)}</span>
      {c.traits.length > 0 && <small class="tr-traits">{c.traits.map(t => <span key={t} class={TRAITS[t].good ? 'good' : 'bad'}>{TRAITS[t].name}</span>)}</small>}
      {c.perks.length > 0 && <small>Good at: {list(c.perks.map(k => PERKS[k].name))}</small>}
      {had && <small>{had}</small>}
      {no ? <small class="tr-no">{no}</small> : <small class="tr-teacher">{p.teacher ? `Teacher: ${p.teacher.short}` : 'No teacher at home'}</small>}
    </span></button>;
}

/** Step two: what, with what it gives this person and how long they are away. */
export function What({ s, c }: { s: GameState; c: Crew }) {
  const others = here(s).filter(o => o !== c && !o.far), trades = ROLE_IDS.filter(r => r !== c.role);
  const row = (course: Course, title: string, about: string) => <Option key={title} s={s} c={c} course={course} title={title} about={about} />;
  return <div class="tr-list">
    <div class="tr-head"><Face of={c} size={48} /><span class="tr-what"><b>{c.name}</b><small>{roleName(c)}, level {c.level}</small></span></div>
    <h3>A skill of their own</h3>
    {SKILLS.map(k => row({ kind: 'skill', skill: k }, c.skill[k] < BAL.training.skillMost ? gain(c, k) : `${SKILL_NAME[k]} ${skillOf(c, k)}`, ''))}
    <h3>A second trade</h3>
    {c.trade ? <p class="hint">{c.short} has one: {actionOf(c.trade)}.</p> : trades.map(r => row({ kind: 'trade', role: r }, actionOf(r), `${ROLES[r].name}. Once a mission, for ${BAL.training.price} Strain.`))}
    <h3>Together with somebody <small>a bond as from {BAL.training.bond} missions</small></h3>
    {others.map(o => row({ kind: 'together', with: o.id }, `With ${o.short}`, `${roleName(o)}. Both are away.`))}
  </div>;
}
function Option({ s, c, course, title, about }: { s: GameState; c: Crew; course: Course; title: string; about: string }) {
  const p = promise(s, c.id, course), pick = (): void => { hideTip(); if (act({ do: 'train', who: c.id, course }).ok) set({ train: null, slot: hallSlot(s) }); };
  return <button type="button" class="tr-row tr-course" aria-disabled={p.reply.ok ? undefined : 'true'} onClick={() => p.reply.ok && pick()}>
    <span class="tr-what"><b>{title}</b>{about && <small>{about}</small>}{p.reply.ok ? p.reply.note && <small class="tr-no">{p.reply.note}</small> : <small class="tr-no">{p.reply.why}</small>}</span>
    {p.reply.ok && <span class="tr-time"><b>{span(p.seconds || weeks(BAL.training.weeks[course.kind]))}</b><small>{p.teacher ? `with ${p.teacher.short}` : 'away'}</small></span>}
  </button>;
}
