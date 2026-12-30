// The people: who they are, what they are getting better at, who would like to join them, and who did not come back.
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { sound } from '../audio/sound.ts';
import { BAL } from '../content/balance.ts';
import { CREW, PERKS, ROLES, TRAITS } from '../content/crew.ts';
import { ROOMS } from '../content/rooms.ts';
import { shown } from '../core/adviser.ts';
import { bondKey, skillOf } from '../core/checks.ts';
import type { PerkDef, TraitDef } from '../core/defs.ts';
import { person, sum, working } from '../core/mods.ts';
import { bedTime, byId, here, perkChoices, rosterCap } from '../core/people.ts';
import { dismiss, recruit, recruitCost } from '../core/station.ts';
import { fill, list, plural, signed } from '../core/text.ts';
import { now, span, WEEK, weeks } from '../core/time.ts';
import type { Crew as Mate, CrewId, GameState, Mod, PerkId, RoleId, Skill } from '../core/types.ts';
import { incomeOf } from '../core/week.ts';
import { Left, Live } from './clock.tsx';
import './crew.css';
import { Icon } from './icons.tsx';
import { openPanel, openWorld } from './map.tsx';
import { away, Bar, Button, cx, Dots, Face, Health, hideTip, Key, ResTag, roleName, Sheet, SKILL_NAME, Strain, Sum, tip } from './parts.tsx';
import { act, game, set, ui, undo, undoName } from './session.ts';
import { callBack, courseName, learned } from './training.tsx';
import { hallSlot, trainingTime, trainReply } from '../core/training.ts';

type Tab = 'people' | 'compare' | 'asking' | 'lost';
const SKILLS = Object.keys(SKILL_NAME) as Skill[], ROLE_IDS = Object.keys(ROLES) as RoleId[], TIERS = [2, 3, 4] as const, TOP = BAL.levels.length + 1;
const FOR: Record<Skill, string> = { force: 'Fights, doors, and holding things up.', scout: 'Finding the way, climbing, and staying unseen.', craft: 'Machines, locks, and power that has to stay on.', lore: 'Dead languages, the gates, and medicine.', accord: 'Talking, the law, and being believed.' };
const NUMBER = ['Nobody', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'], few = (n: number): string => (NUMBER[n] ?? `${n}`).toLowerCase();
const ORDER = { ready: 0, resting: 1, hurt: 2, training: 2, posted: 3, away: 3, held: 4, missing: 5, dead: 6 };
const say = (text: string, c: Mate): string => fill(text, { c });
const isLost = (c: Mate): boolean => c.state === 'dead' || c.state === 'missing' || c.state === 'held';

// ---- things the rules know, asked for in advance ---------------------------------------------------------------------
/** Strain only wears off for people who are at the base. A bed counts. */
const atBase = (c: Mate): boolean => c.state === 'ready' || c.state === 'hurt' || c.state === 'training';
/** Seconds at the base for one point of strain to wear off. Infinity when nobody gets any rest. */
const easeTime = (s: GameState): number => { const v = 1 + sum(s, 'rest'); return v > 0 ? WEEK / v : Infinity; };
/** Seconds until the strain is no more than `to`, if nobody sends them out again. Whoever is away has to come back first. */
function restTime(c: Mate, to: number, point: number): number {
  const n = c.strain - to, home = atBase(c); if (n <= 0) return 0; if (point === Infinity) return Infinity;
  const full = (seconds: number): number => Math.ceil(seconds - 1e-4);
  return (home ? 0 : c.left) + full(point * (1 - (home ? c.calm ?? 0 : 0))) + (n - 1) * full(point);
}
/** Why they cannot start a course at all, if that is so. */
const trainWhy = (s: GameState, c: Mate): string => { const r = trainReply(s, c.id, { kind: 'skill', skill: [...SKILLS].sort((a, b) => c.skill[a] - c.skill[b])[0] }); return r.ok || SKILLS.every(k => c.skill[k] >= BAL.training.skillMost) ? '' : r.why; };
/** Would the rules allow it? Tried on a copy, so nothing happens. */
const tryHire = (s: GameState, c: Mate) => recruit({ ...s, res: { ...s.res }, crew: [...s.crew], log: [] }, c.id);
const tryDismiss = (s: GameState, c: Mate) => dismiss({ ...s, log: [] }, c.id);
/** Seconds until new files arrive and the ones we have are closed: every so many weeks, the moment Monday begins. */
function nextFiles(s: GameState): number {
  const e = BAL.recruit.every; let w = (Math.floor(s.week / e) + 1) * e; while (w < BAL.recruit.from) w += e; return (w - 1) * WEEK - now(s);
}
/** What the log book says about somebody. */
const inLog = (s: GameState, c: Mate) => s.log.filter(l => l.text.includes(c.name) || l.text.split(/[\s,.]+/).includes(c.short));
interface Best { v: number; who: Mate[] }
const bestAt = (people: Mate[], k: Skill): Best => { const v = Math.max(0, ...people.map(c => skillOf(c, k))); return { v, who: people.filter(c => skillOf(c, k) === v) }; };

// ---- the panel ---------------------------------------------------------------------------------------------------------
const tabOf = (s: GameState, id: string): Tab => (s.candidates.some(c => c.id === id) ? 'asking' : s.crew.some(c => c.id === id && isLost(c)) ? 'lost' : 'people');
/** A scene or an attack can take the screen while somebody is reading here. When it is over, this is where they were. */
interface Spot { s: GameState; tab: Tab; person: string }
let kept: Spot | null = null;
/** People get better while we look, and then the rows change places. Whichever of them had the focus keeps it. */
function useHeld(box: { current: HTMLElement | null }): void {
  const at = document.activeElement as HTMLElement | null, ours = !!at && !!box.current?.contains(at);
  useLayoutEffect(() => { if (ours && at.isConnected && document.activeElement !== at) at.focus({ preventScroll: true }); });
}
export function Crew({ s }: { s: GameState }) {
  const people = here(s).sort((a, b) => ORDER[a.state] - ORDER[b.state]), lost = s.crew.filter(isLost), beds = rosterCap(s), un = undoName();
  const spot = useRef<Spot>(kept?.s === s ? kept : { s, tab: tabOf(s, ui.person), person: '' }), [tab, turn] = useState<Tab>(spot.current.tab);
  // whoever is on the page stays there, whatever happens to the order of the list
  const by = (id: string) => people.find(c => c.id === id);
  const chosen = by(ui.person) ?? by(spot.current.person) ?? people.find(c => c.choose.length) ?? people[0];
  spot.current = { s, tab, person: chosen?.id ?? '' };
  useEffect(() => () => { const at = spot.current; kept = ui.panel === 'crew' && at.s.queue.length ? at : null; ui.person = ''; }, []);
  const home = tabOf(s, ui.person), known = !!byId(s, ui.person) || s.candidates.some(c => c.id === ui.person);
  useEffect(() => { if (known) turn(home); }, [ui.person, home]);
  const pick = (id: string): void => { hideTip(); set({ person: id }); turn(tabOf(s, id)); };
  // up and down go through the list, wherever the focus is; the picture behind stays where it is
  const step = useRef<(n: number) => void>(() => {}); step.current = n => { const i = people.indexOf(chosen); pick(people[(i + n + people.length) % people.length].id); };
  useEffect(() => { const f = (e: KeyboardEvent) => { if (!e.key.startsWith('Arrow') || e.ctrlKey || e.altKey || e.metaKey) return; e.stopPropagation(); if (tab === 'people' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); step.current(e.key === 'ArrowUp' ? -1 : 1); } }; addEventListener('keydown', f, true); return () => removeEventListener('keydown', f, true); }, [tab]);
  // every page begins at its top
  useEffect(() => { const b = document.querySelector('.crewsheet .body'); if (b) b.scrollTop = 0; }, [tab, chosen?.id]);
  const tabs: [Tab, string, string, number][] = [['people', 'People', 'p', people.length], ['compare', 'Side by side', 'b', 0], ['asking', 'Candidates', 'd', s.candidates.length], ['lost', 'Lost', 'l', lost.length]];
  return <Sheet title="The crew" class="crewsheet" onClose={() => set({ panel: null })}>
    <div class="c-ctabs" role="tablist" aria-label="The crew">{tabs.map(([id, name, hot, n]) => <button type="button" key={id} role="tab" aria-selected={tab === id} data-hot={hot} class={cx('btn quiet', tab === id && 'on', id === 'asking' && n > 0 && 'c-news')} onClick={() => { hideTip(); turn(id); }}><span>{name}{n > 0 && <i>{n}</i>}</span><Key k={hot} /></button>)}</div>
    <div class="c-cside">{un && <Button kind="quiet" icon="undo" hot="u" label={`Take back ${un}`} onClick={undo}>Take back {un}</Button>}<span class="c-beds" tabIndex={0} {...tip(() => <div class="sum"><b>{people.length} people, {beds} beds</b><small>{ROOMS.quarters.name} add beds. The Council pays for {BAL.income.freeCrew} people. After that each one costs {BAL.income.wage} Supply a week.</small></div>)}><Icon name="bed" size={18} />{people.length} of {beds}<span class="sr"> beds taken</span></span></div>
    <div class={cx('c-cbody', `c-${tab}`)} role="tabpanel" key={tab}>{tab === 'people' ? <People s={s} people={people} c={chosen} pick={pick} /> : tab === 'compare' ? <Compare s={s} people={people} pick={pick} /> : tab === 'asking' ? <Asking s={s} people={people} /> : <Lost s={s} lost={lost} />}</div>
  </Sheet>;
}

// ---- the list, and one person --------------------------------------------------------------------------------------------
function People({ s, people, c, pick }: { s: GameState; people: Mate[]; c: Mate; pick: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null); useHeld(box);
  useEffect(() => { const b = box.current, on = b?.querySelector<HTMLElement>('.c-crow.on'); if (!b || !on) return; if (b.contains(document.activeElement)) on.focus({ preventScroll: true }); const x = on.offsetLeft - b.offsetLeft, y = on.offsetTop - b.offsetTop; if (x < b.scrollLeft || x + on.offsetWidth > b.scrollLeft + b.clientWidth) b.scrollLeft = x - 40; if (y < b.scrollTop || y + on.offsetHeight > b.scrollTop + b.clientHeight) b.scrollTop = y - 40; }, [c?.id]);
  if (!c) return <p class="story">There is nobody left on base. The gate is still humming.</p>;
  return <>
    <div class={cx('c-clist', people.length > 8 && 'c-tight')} ref={box} role="group" aria-label="Everybody on base">{people.map(p => <Row key={p.id} c={p} on={p === c} pick={pick} />)}</div>
    <Person key={c.id} s={s} c={c} people={people} pick={pick} />
  </>;
}
function Row({ c, on, pick }: { c: Mate; on: boolean; pick: (id: string) => void }) {
  const why = away(c, game().worlds), up = c.choose.length > 0;
  return <button type="button" class={cx('c-crow', on && 'on', c.state)} aria-pressed={on} aria-label={`${c.name}, ${roleName(c)}, level ${c.level}, ${why || 'on base'}${up ? ', has something to choose' : ''}`} onClick={() => pick(c.id)}>
    <Face of={c} size={46} /><b>{c.name}</b><span class="c-short">{c.short}</span><em class={cx(!why && 'c-ok')}>{up ? <span class="c-earned"><Icon name="level" size={14} />choose</span> : why || 'on base'}</em>
    <span class="c-row"><Icon name={c.role} size={14} /><span class="c-role">{roleName(c)}</span> <i>{c.level}</i></span><span class="c-row c-body"><Health of={c} /><Strain of={c} /></span>
  </button>;
}
function Person({ s, c, people, pick }: { s: GameState; c: Mate; people: Mate[]; pick: (id: string) => void }) {
  const last = inLog(s, c).at(-1), go = tryDismiss(s, c);
  const till = (word: string, then: string) => <>{word}{c.left > 0 && <>, {then} <Left s={c.left} /></>}</>;
  const stand = c.state === 'hurt' ? till('In bed', 'fit again in') : c.state === 'resting' ? till('Resting', 'back in')
    : c.state === 'training' ? <>In the Training hall: {courseName(s, c.training!.course)}, <Left s={trainingTime(s, c)} /></> : c.state === 'posted' ? <>Lives on {s.worlds[c.post!].name}, at our research station. <Button class="small" icon="back" onClick={() => act({ do: 'call_back', world: c.post! })}>Call back</Button> <Button kind="quiet" class="small" onClick={() => openWorld(c.post!)}>Who takes over</Button></> : c.state === 'away' ? till('Away', 'back in') : c.strain >= BAL.strain.max ? 'On base, and worn out'
    : c.strain >= BAL.strain.tired ? 'On base, tired, and willing' : 'On base, ready to go';
  return <article class="c-person" aria-label={c.name}>
    <section class="c-hero"><Face of={c} size={164} class="c-portrait" />
      <div class="c-who"><h2>{c.name}</h2><p class="c-meta"><Icon name={c.role} size={17} /> <b {...tip(() => <p class="why">{ROLES[c.role].text}</p>)}>{roleName(c)}</b>, {c.age}, from {c.from}. Level {c.level}.</p><p class="story">{c.bio}</p>
        <p class={cx('c-stand', (c.state !== 'ready' || c.strain >= BAL.strain.tired) && 'c-off')}><Icon name={c.state === 'hurt' || c.state === 'resting' ? 'bed' : c.state === 'away' ? 'away' : c.state === 'training' ? 'level' : c.strain >= BAL.strain.tired ? 'strain' : 'check'} size={16} /><span>{stand}{c.state === 'away' && last ? <small>{last.text}</small> : null}</span></p>{shown(s, 'station') && <Schooling s={s} c={c} />}</div>
      <div class="c-skills"><h3>What {c.short} can do <small>best here</small></h3>{SKILLS.map(k => <SkillRow key={k} c={c} k={k} best={bestAt(people, k)} pick={pick} />)}</div>
    </section>
    <Career s={s} c={c} />
    <section class="c-three">
      <Shape s={s} c={c} />
      <div class="c-nature"><h3>{say('What {c.they} {c.is} like', c)}</h3>{c.traits.length ? c.traits.map(t => { const d = TRAITS[t] as TraitDef; return <p key={t} class="c-trait"><Sign good={d.good} /><span><b>{d.name}</b><small>{d.text}</small></span></p>; }) : <p class="hint">Nothing that anybody has noticed yet.</p>}</div>
      <Together s={s} c={c} pick={pick} no={go.ok ? undefined : go.why} />
    </section>
  </article>;
}
/** The way to the Training hall, and what they have learned there. */
export function Schooling({ s, c }: { s: GameState; c: Mate }) {
  const had = learned(c), why = c.training ? '' : working(s, 'drill') ? trainWhy(s, c) : 'Needs a Training hall that works.';
  return <div class="c-school">{c.training ? <Button class="small" icon="undo" onClick={() => callBack(c.id)}>{c.training.course.kind === 'together' ? 'Call both back' : 'Call back'}</Button>
    : <Button class="small" icon="level" no={why || undefined} onClick={() => openPanel('station', { train: c.id, slot: hallSlot(s) })}>Train</Button>}
    <small>{[had, why].filter(Boolean).join('. ') || 'No courses yet.'}</small></div>;
}
const Sign = ({ good }: { good: boolean }) => <i class={cx('c-sign', good ? 'good' : 'bad')} role="img" aria-label={good ? 'Good' : 'Bad'}><Icon name={good ? 'plus' : 'minus'} size={12} /></i>;

/** One skill: what they came with, what they have learned, what is missing today, and who is best at it. */
function SkillRow({ c, k, best, pick }: { c: Mate; k: Skill; best: Best; pick: (id: string) => void }) {
  const now = skillOf(c, k), came = (CREW[c.id as CrewId]?.skill[k] ?? Math.max(0, c.skill[k] - (c.level - 1))), learned = c.skill[k] - came, adds = (mods: readonly Mod[]) => mods.reduce((n, m) => n + (m.on === 'skill' && m.skill === k ? m.v : 0), 0);
  const own = [...c.perks.map(p => ({ text: PERKS[p].name, v: adds((PERKS[p] as PerkDef).mods) })), ...c.traits.map(t => ({ text: TRAITS[t].name, v: adds((TRAITS[t] as TraitDef).mods) }))].filter(l => l.v), full = c.skill[k] + own.reduce((n, l) => n + l.v, 0), tired = now - full;
  const lines = [{ text: 'To begin with', v: came }, ...(learned ? [{ text: `Learned by level ${c.level}`, v: learned }] : []), ...own, ...(tired ? [{ text: 'Tired', v: tired }] : [])], mine = best.who.includes(c), top = best.who[0];
  return <div class="c-skill"><button type="button" class="c-line" aria-label={`${SKILL_NAME[k]} ${now}`} {...tip(() => <Sum title={`${SKILL_NAME[k]} ${now}`} lines={lines} total={now} note={`${FOR[k]} When ${c.short} leads, each point is worth ${BAL.perPoint} in a hundred. When somebody else does, ${c.short} still helps.`} />)}><Icon name={k} size={18} /><span>{SKILL_NAME[k]}</span><span class="c-pips" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <i key={i} class={i < Math.min(now, c.skill[k]) ? 'on' : i < now ? 'c-more' : i < full ? 'c-gone' : ''} />)}</span><b class={tired ? 'bad' : ''}>{now}</b></button>
    {mine ? <span class="c-top c-me" aria-label="Nobody here is better"><Icon name="star" size={16} /></span> : <button type="button" class="c-top" aria-label={`Best here: ${top.name}, ${best.v}`} onClick={() => pick(top.id)} {...tip(() => <p class="why">Best here: {list(best.who.map(p => p.short))}, {best.v}</p>)}><Face of={top} size={22} /><i>{best.v}</i></button>}</div>;
}

/** The way from level one to level five. Three times there are two doors, and they go through one. */
function Career({ s, c }: { s: GameState; c: Mate }) {
  const had = useRef(c.perks.length), open = perkChoices(c), faster = sum(s, 'xp', person(c)), xp = Math.floor(c.xp);
  const lines = <div class="sum"><b>{xp} experience</b><small>A mission brings {BAL.xp.stage} for every encounter, an attack on the base {BAL.xp.raid} if we hold. {faster ? `${c.short} learns ${Math.abs(faster)}% ${faster > 0 ? 'faster' : 'slower'} than that. ` : ''}Every level is one more in every skill. The first three also bring a choice.</small></div>;
  const head = (n: number) => { const from = n > 2 ? BAL.levels[n - 3] : 0, to = BAL.levels[n - 2], done = c.level >= n, next = c.level === n - 1; return <button type="button" class={cx('c-stage', done && 'c-done', next && 'c-next')} {...tip(() => lines)}><b>Level {n}</b><span>{done ? 'reached' : next ? `${xp} of ${to}${n < TOP ? ' experience' : ''}` : `at ${to}`}</span><Bar v={done ? 1 : next ? Math.max(0.02, (c.xp - from) / (to - from)) : 0} of={1} tone="bronze" label={`Towards level ${n}`} /><i class="c-knot">{done && <Icon name="check" size={11} />}</i></button>; };
  return <section class={cx('c-career', open.length > 0 && 'c-waiting')}>{open.length > 0 && <p class="c-call"><Icon name="level" size={17} /> {c.short} has earned this. Choose one of the two. {c.choose.length > 1 ? 'There is another after it.' : 'It can be taken back straight away.'}</p>}
    <div class="c-path">{TIERS.map(t => { const two = (Object.keys(PERKS) as PerkId[]).filter(p => PERKS[p].role === c.role && PERKS[p].tier === t), taken = two.some(p => c.perks.includes(p)), now = open.includes(two[0]); return <div key={t} class="c-tier">{head(t)}{two.map((p, i) => <Perk key={p} c={c} id={p} is={c.perks.includes(p) ? 'taken' : taken ? 'passed' : now ? 'open' : 'later'} just={c.perks.length > had.current && c.perks.at(-1) === p} hot={now ? 'ab'[i] : undefined} />)}</div>; })}
      <div class="c-tier c-end">{head(TOP)}<p class={cx('c-perk c-last', c.level >= TOP ? 'c-taken' : 'c-later')}><b>{c.level >= TOP ? 'Nothing left to learn' : 'The last one'}</b><small>One more in every skill.</small></p></div></div>
  </section>;
}
const WORD = { taken: 'Chosen', passed: 'Not chosen', open: 'Choose', later: '' };
function Perk({ c, id, is, just, hot }: { c: Mate; id: PerkId; is: keyof typeof WORD; just: boolean; hot?: string }) {
  const d = PERKS[id] as PerkDef, body = <><b>{is === 'taken' && <Icon name="check" size={15} />}{d.name}{hot && <Key k={hot} />}</b><small>{d.text}</small></>, about = tip(() => <div class="sum"><b>{d.name}</b><small>{d.text}</small><small>{d.mods.every(m => m.on === 'skill' || m.on === 'health') ? 'For good.' : d.reach === 'self' ? `Counts for ${c.short} alone.` : `Counts for everybody in the team, whenever ${c.short} is along.`}{is === 'later' ? ` To be chosen at level ${d.tier}.` : is === 'passed' ? ` ${c.short} chose the other one.` : ''}</small></div>);
  return is === 'open' ? <button type="button" class="c-perk c-open" data-hot={hot} {...about} onClick={() => { hideTip(); ui.person = c.id; act({ do: 'perk', crew: c.id, perk: id }); }}>{body}</button> : <div class={cx('c-perk', `c-${is}`, just && 'c-just')} tabIndex={0} {...about}>{body}{WORD[is] && <span class="sr">{WORD[is]}</span>}</div>;
}

/** Wounds and strain, and how long it is until they are gone. */
function Shape({ s, c }: { s: GameState; c: Mate }) {
  const { tired, max } = BAL.strain, hurt = c.maxHp - c.hp, inBed = c.state === 'hurt', worn = c.strain >= max, weary = c.strain >= tired;
  // a new medical bay does nothing for people who are in bed already, so the bar goes by the longest time it has seen
  const bed = useRef(0); bed.current = inBed ? Math.max(bed.current, c.left, bedTime(s, c)) : 0;
  const point = easeTime(s), eases = c.strain > 0 && atBase(c) && point < Infinity, wait = restTime(c, worn ? max - 1 : weary ? tired - 1 : 0, point);
  const how = worn ? 'Has had enough. ' : weary ? 'Tired, and worse at everything. ' : '', then = worn ? 'Fit to go' : weary ? 'Better' : 'Gone';
  return <div class="c-shape"><h3>{say('How {c.they} {c.is}', c)}</h3>
    <p tabIndex={0} {...tip(() => <Wounds s={s} c={c} />)}><Icon name="heart" size={17} /><span><b>Health <Health of={c} /></b>
      <small>{!hurt ? 'No wounds.' : <>{plural(hurt, 'wound')}, {inBed ? <>fit again in <Left s={c.left} /></> : 'not treated yet'}.</>}</small>
      {inBed && <Live v={bed.current - c.left} of={bed.current} label="Healed" />}</span></p>
    <p tabIndex={0} {...tip(() => <Nerves s={s} c={c} />)}><Icon name="strain" size={17} />
      <span><b>Strain <Dots n={c.strain} of={max} class={cx('c-nerves', weary && 'c-much')} /></b>
        <small>{!c.strain ? 'Sleeping well.' : wait === Infinity ? `${how}It does not ease at the moment.` : <>{how}{then} in <Left s={wait} />.</>}</small>
        {eases && <Live key={c.strain} v={(c.calm ?? 0) * point} of={point} label="The next point of strain" />}</span></p>
  </div>;
}
function Wounds({ s, c }: { s: GameState; c: Mate }) {
  const one = bedTime(s, { ...c, hp: c.maxHp - 1 });
  return <div class="sum"><b>Health, {c.hp} of {c.maxHp}</b>
    <small>At the moment one wound is {span(one)} in bed, and takes {BAL.perWound} off every chance when {c.short} leads.</small>
    <small>{say('At nothing {c} goes down, and the others have to get {c.them} home.', c)}</small></div>;
}
function Nerves({ s, c }: { s: GameState; c: Mate }) {
  const { tired, max } = BAL.strain, point = easeTime(s), all = restTime(c, 0, point);
  const rid = all > 0 && all < Infinity ? ` Left alone, ${c.short} is rid of it in ${span(all)}.` : '';
  return <div class="sum"><b>Strain, {c.strain} of {max}</b>
    <small>Every mission adds some, and so does everything that goes wrong. From {tired} somebody is tired, and worse at everything.
      At {max} nobody is cleared to go.</small>
    <small>{point < Infinity ? `On base it eases by one every ${span(point)}.` : 'Nobody gets any rest at the moment, so it does not ease.'}{rid}</small></div>;
}

/** Missions, and the one person they look out for. */
function Together({ s, c, pick, no }: { s: GameState; c: Mate; pick: (id: string) => void; no?: string }) {
  const friend = c.friend ? byId(s, c.friend) : undefined, near = s.crew.filter(o => o !== c && !o.friend && !isLost(o)).map(o => ({ o, n: s.bonds[bondKey(c.id, o.id)] ?? 0 })).sort((a, b) => b.n - a.n)[0], book = inLog(s, c).filter(l => l.kind === 'trip' || l.kind === 'crew' || l.kind === 'base').slice(-6).reverse(), since = s.log.find(l => l.text === `${c.name} joined Carillon.`)?.week;
  return <div class="c-together"><h3>Through the gate <Button kind="quiet" class="small c-leave" no={no} onClick={() => { if (act({ do: 'dismiss', crew: c.id }).ok) set({ person: '' }); }} tip={() => <p class="why">{c.short} leaves Carillon for good. It can be taken back straight away.</p>}>Send {c.short} home</Button></h3>
    {friend ? <button type="button" class="c-friend" onClick={() => pick(friend.id)} {...tip(() => <p class="why">{signed(BAL.bond.v)} when {c.short} leads and {friend.short} is there. If one of them dies, the other will not be all right for a while.</p>)}><Face of={friend} size={34} /><span><b>Looks out for {friend.short}</b><small>{friend.state === 'missing' ? 'and has not left the gate chamber since' : friend.state === 'held' ? 'and asks for news every morning' : `${signed(BAL.bond.v)} when they are out together`}</small></span></button>
      : near && near.n > 0 ? <div class="c-friend" tabIndex={0} {...tip(() => <p class="why">After {BAL.bond.trips} missions together two people begin to look out for each other: {signed(BAL.bond.v)} when they are both there.</p>)}><Face of={near.o} size={34} /><span><b>Getting on with {near.o.short}</b><small>{near.n >= BAL.bond.trips ? 'One more mission together' : <><Dots n={near.n} of={BAL.bond.trips} /> {near.n} of {BAL.bond.trips} missions together</>}</small></span></div>
      : <p class="hint">Looks out for nobody in particular yet. That takes {BAL.bond.trips} missions with the same person.</p>}
    <p class="c-trips" tabIndex={0} {...tip(() => <div class="sum"><b>In the log</b>{book.length ? book.map((l, i) => <small key={i}>Week {l.week}. {l.text}</small>) : <small>Nothing yet.</small>}</div>)}><Icon name="opening" size={17} /><span>{c.trips ? plural(c.trips, 'mission') : 'Has not stepped through yet'}{since ? `, here since week ${since}` : ''}{book[0] && <small>Last: {book[0].text}</small>}</span></p>
  </div>;
}

// ---- everybody next to each other -------------------------------------------------------------------------------------------
type Sort = Skill | 'level' | 'name';
/** A heading that sorts the table when it is pressed, and puts it back when it is pressed again. */
function Head({ id, by, sort, children, cls }: { id: Sort; by: Sort; sort: (by: Sort) => void; children: ComponentChildren; cls?: string }) {
  const on = by === id && id !== 'name';
  return <th scope="col" class={cls} aria-sort={by === id ? 'descending' : 'none'}>
    <button type="button" class={cx(on && 'on')} onClick={() => sort(by === id ? 'name' : id)}>{children}{on && <Icon name="down" size={12} />}</button></th>;
}
function Compare({ s, people, pick }: { s: GameState; people: Mate[]; pick: (id: string) => void }) {
  const [by, sort] = useState<Sort>('name'), all = [...people, ...s.candidates], value = (c: Mate) => (by === 'level' ? c.level * 1000 + c.xp : skillOf(c, by as Skill)), rows = by === 'name' ? all : [...all].sort((a, b) => value(b) - value(a)), best = Object.fromEntries(SKILLS.map(k => [k, bestAt(people, k)])) as Record<Skill, Best>;
  const box = useRef<HTMLDivElement>(null), head = { by, sort }; useHeld(box);
  return <div class="c-matrix" ref={box}><table class={cx(rows.length > 10 && 'c-tight')}>
    <thead><tr><Head {...head} id="name" cls="c-n">Who</Head><Head {...head} id="level" cls="c-l">Level</Head>
      {SKILLS.map(k => <Head {...head} key={k} id={k} cls="c-k"><Icon name={k} size={17} /><span>{SKILL_NAME[k]}</span></Head>)}
      <th scope="col" class="c-h">Health</th><th scope="col" class="c-h">Strain</th><th scope="col" class="c-w">Where</th></tr></thead>
    <tbody>{rows.map(c => { const asks = s.candidates.includes(c); return <tr key={c.id} class={cx(c.state, asks && 'c-asks')} onClick={() => pick(c.id)}><th scope="row"><button type="button"><Face of={c} size={34} /><span><b>{c.short}</b><small><Icon name={c.role} size={13} /> {roleName(c)}</small></span></button></th><td class="c-l">{c.level}</td>{SKILLS.map(k => { const v = skillOf(c, k), top = !asks && best[k].who.includes(c); return <td key={k} class={cx('c-k', top && 'c-top', asks && v > best[k].v && 'c-top')}><span>{v}{(top || (asks && v > best[k].v)) && <Icon name="star" size={13} label="best" />}</span><Bar v={v} of={12} tone={top ? 'bronze' : ''} /></td>; })}<td class="c-h"><Health of={c} /></td><td class="c-h">{c.strain ? <Strain of={c} /> : <small>none</small>}</td><td class={cx('c-w', !asks && !!away(c) && 'c-off')}>{asks ? 'candidate' : away(c) || 'on base'}</td></tr>; })}</tbody></table>
    <p class="hint">Today's numbers, with perks and strain. A star is the best we have. Choose a heading to sort by it.</p></div>;
}

// ---- who would like to work here ----------------------------------------------------------------------------------------------
function Asking({ s, people }: { s: GameState; people: Mate[] }) {
  const list2 = s.candidates, wait = nextFiles(s), price = recruitCost(s);
  return <>
    <div class={cx('c-roles', !list2.length && 'c-tall')} aria-label="What we have">{ROLE_IDS.map(r => { const have = people.filter(c => c.role === r), n = have.length; return <div key={r} class={cx('c-kind', !n && 'c-none')} tabIndex={0} {...tip(() => <div class="sum"><b>{ROLES[r].plural}</b><small>{ROLES[r].text}{n ? ` We have ${list(have.map(c => c.short))}.` : ''}</small></div>)}><Icon name={r} size={20} /><span>{n === 1 ? ROLES[r].name : ROLES[r].plural}</span><b>{n || 'none'}</b>{!list2.length && <><small>{ROLES[r].text}</small><p>{have.map(c => <Face key={c.id} of={c} size={34} />)}{!n && 'Nobody does this'}</p></>}</div>; })}</div>
    {list2.length ? <>
      <p class="c-lead-in story">{list2.length === 1 ? 'One file' : `${NUMBER[list2.length] ?? list2.length} files`} from the Council. Nobody has told them yet
        what the work is. <span class="hint">{list2.length === 1 ? 'The file closes' : 'The files close'} in <Left s={wait} />.</span></p>
      <div class="c-letters">{list2.map((c, i) => <Letter key={c.id} s={s} c={c} people={people} hot={'ab'[i]} />)}</div></>
      : <div class="c-nobody"><Icon name="crew" size={46} /><div>
        <p class="story">{s.week >= BAL.recruit.from ? 'No files at the moment. The Council is looking.'
          : 'The Council is going through personnel files, looking for people who are very good and will not be missed for a while.'}</p>
        <p>The next files arrive in <b><Left s={wait} /></b>, {few(BAL.recruit.offers)} at a time.
          Taking somebody on costs <ResTag res="influence" n={price} /> and <ResTag res="supply" n={BAL.recruit.supply} />.</p>
        <p class="hint">If there are ever fewer than {few(BAL.recruit.floor)} of us, the Council sends somebody without being asked.</p></div></div>}
  </>;
}
function Letter({ s, c, people, hot }: { s: GameState; c: Mate; people: Mate[]; hot: string }) {
  const ok = tryHire(s, c), peers = people.filter(p => p.role === c.role).sort((a, b) => b.level - a.level).slice(0, 2), wage = incomeOf({ ...s, crew: [...s.crew, c] }, 'supply') - incomeOf(s, 'supply'), best = SKILLS.map(k => bestAt(people, k));
  return <article class="c-letter" aria-label={c.name}>
    <div class="c-head"><Face of={c} size={112} class="c-portrait" /><div><h2>{c.name}</h2><p class="c-meta"><Icon name={c.role} size={16} /> <b>{roleName(c)}</b>, {c.age}, from {c.from}. Level {c.level}.</p><p class="story">{c.bio}</p><p class="c-does">{ROLES[c.role].text}</p></div></div>
    <table class="c-versus"><thead><tr><td />{SKILLS.map(k => <th key={k} scope="col"><Icon name={k} size={17} /><span>{SKILL_NAME[k]}</span></th>)}</tr></thead><tbody>
      <tr class="c-new"><th scope="row">{c.short}</th>{SKILLS.map((k, i) => { const v = skillOf(c, k); return <td key={k} class={cx(v > best[i].v && 'c-top')}>{v}{v > best[i].v && <Icon name="star" size={13} label="better than anybody we have" />}</td>; })}</tr>
      {peers.map(p => <tr key={p.id}><th scope="row">{p.short}, level {p.level}</th>{SKILLS.map(k => { const d = skillOf(c, k) - skillOf(p, k); return <td key={k}>{skillOf(p, k)}{d !== 0 && <i class={d > 0 ? 'good' : 'bad'}>{signed(d)}</i>}</td>; })}</tr>)}
      {!peers.length && <tr class="c-no"><th scope="row" colSpan={6}>We have no {ROLES[c.role].name.toLowerCase()} at all.</th></tr>}
      <tr class="c-best"><th scope="row">Best we have</th>{best.map((b, i) => <td key={i}>{b.v}</td>)}</tr></tbody></table>
    <div class="c-traits">{c.traits.map(t => { const d = TRAITS[t] as TraitDef; return <p key={t} class="c-trait"><Sign good={d.good} /><span><b>{d.name}</b><small>{d.text}</small></span></p>; })}{perkChoices(c).length > 0 && <p class="c-arrives"><Icon name="level" size={17} /><span><b>Arrives with a choice to make</b><small>{perkChoices(c).map(p => PERKS[p].name).join(', or ')}</small></span></p>}</div>
    <div class="c-hire"><p><ResTag res="influence" n={recruitCost(s)} /> <ResTag res="supply" n={BAL.recruit.supply} /><small>{!ok.ok ? ok.why : wage < 0 ? `and ${-wage} Supply a week` : 'no weekly cost: the Council pays'}</small></p><Button kind="gold" icon="hand" hot={hot} no={ok.ok ? undefined : ok.why} onClick={() => { if (act({ do: 'recruit', crew: c.id }).ok) set({ person: c.id }); }}>Take {c.short} on</Button></div>
  </article>;
}

// ---- those who are not here -----------------------------------------------------------------------------------------------------
const placeText = (world: string): string => (!world || world === 'nowhere' ? '' : /^Carillon Base$|^the far side$/i.test(world) ? ` ${world === 'Carillon Base' ? 'at' : 'on'} ${world}` : ` on ${world}`);
function fate(c: Mate): string { const l = c.lost; if (!l) return 'Did not come back.'; return l.how === 'never found' ? `Went missing${placeText(l.world)} in week ${l.week}, and was never found.` : `${l.how[0].toUpperCase()}${l.how.slice(1)}${placeText(l.world)} in week ${l.week}.`; }
/** Somebody who can still be brought home. Whoever is missing has air for so long and no longer. */
function Absent({ s, c }: { s: GameState; c: Mate }) {
  const w = s.worlds.find(k => k.rescue?.crew.includes(c.id)), air = w?.rescue?.left ?? 0, held = c.state === 'held';
  const week = held ? s.log.findLast(l => l.text.includes(c.name) && l.text.includes('The Reign is holding'))?.week : c.lost?.week;
  const since = week ? ` since week ${week}` : '', where = placeText(c.lost?.world ?? '');
  return <div class="c-absent"><Face of={c} size={72} />
    <div><b>{c.name}</b><small>{roleName(c)}, level {c.level}, {plural(c.trips, 'mission')}</small>
      <p>{held ? say(`A prisoner of the Reign${since}. Somebody will have to talk {c.them} out of there.`, c) : `Missing${where}${since}.`}
        {w && <> Air for <Left s={air} />.</>}</p>
      {w && <Live v={air} of={weeks(BAL.rescueWeeks)} tone={air <= WEEK ? 'red' : 'amber'} label="Air left" />}</div>
    {w && <Button kind="gold" icon="rescue" onClick={() => openWorld(w.i, w.rescue!.on)}>{say('Go and look for {c.them}', c)}</Button>}</div>;
}
function Lost({ s, lost }: { s: GameState; lost: Mate[] }) {
  const dead = lost.filter(c => c.state === 'dead').sort((a, b) => (a.lost?.week ?? 0) - (b.lost?.week ?? 0)), out = lost.filter(c => c.state !== 'dead'), loft = working(s, 'loft');
  return <>
    {out.length > 0 && <section class="c-out"><h3>Not home yet</h3>{out.map(c => <Absent key={c.id} s={s} c={c} />)}</section>}
    <section class={cx('c-loft', !dead.length && 'c-empty')} aria-label={ROOMS.loft.name}><div class="c-beam" aria-hidden="true" />
      {dead.length ? <div class="c-lights">{dead.map(c => <Light key={c.id} s={s} c={c} />)}</div> : <div class="c-lights" aria-hidden="true">{[0, 1, 2, 3, 4].map(i => <Lamp key={i} />)}</div>}
      {!dead.length && <p class="story">{out.length ? 'None of these is on. Bring them back before one has to be.' : 'Everybody who stepped through has come back. None of these has ever been switched on.'}</p>}
      <p class="hint">{loft ? ROOMS.loft.text : dead.length ? <>For now their lights are in the gate chamber. A {ROOMS.loft.name} would give them a room of their own: {ROOMS.loft.gives}.</> : <>One light for each of us who does not come back. A {ROOMS.loft.name} would give them a room of their own.</>}{!loft && shown(s, 'station') && <Button kind="quiet" class="small" icon="station" onClick={() => openPanel('station')}>To the base</Button>}</p>
    </section>
  </>;
}
const Lamp = () => <svg class="c-lamp" viewBox="0 0 72 34" width="72" height="34" aria-hidden="true"><path d="M31 0h10v9H31z" fill="#26313a" /><path d="M24 8h24l10 17H14z" fill="#3b464f" /><path d="M24 8h24l1.800 3H22.200z" fill="#5c6a75" /><path d="M12 25h48v4H12z" fill="#1d262d" /><path class="c-lens" d="M17 29h38l-3 3H20z" /></svg>;
/** One of us, under a light of their own. Touching it turns the light up for a moment. */
function Light({ s, c }: { s: GameState; c: Mate }) {
  const [n, up] = useState(0), friend = c.friend ? byId(s, c.friend) : undefined;
  return <article class="c-lostone"><button type="button" class="c-lit" aria-label={`Turn up the light for ${c.short}`} onClick={() => { sound.toll(1); up(n + 1); }}><Lamp /><i key={n} class={cx('c-cone', n > 0 && 'c-bright')} /><Face of={c} size={92} /></button>
    <h2>{c.name}</h2><p class="c-meta">{roleName(c)}, {c.age}, from {c.from}</p><p class="story">{c.bio}</p><p>{fate(c)}</p><small>{plural(c.trips, 'mission')}{friend ? `. Looked out for ${friend.short}.` : '.'}</small></article>;
}
