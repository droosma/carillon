// Open questions, the four ways this could end, and the mission log. ending.tsx takes the decisions from here as well.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { BAL } from '../content/balance.ts';
import { POWERS } from '../content/powers.ts';
import { ROOMS } from '../content/rooms.ts';
import { TOPICS } from '../content/topics.ts';
import { SEASONS } from '../content/voices.ts';
import { WORKS } from '../content/works.ts';
import { RES_NAME } from '../core/fx.ts';
import { place, RADIUS } from '../core/hex.ts';
import { topicTime } from '../core/labour.ts';
import { votes } from '../core/powers.ts';
import { topicCost, topicOpen } from '../core/station.ts';
import { endingsShown, episode, minded, routes, type Route } from '../core/story.ts';
import { list, plural } from '../core/text.ts';
import { now, span, WEEK, weeks } from '../core/time.ts';
import type { ChoiceId, GameState, LogEntry, Res, TopicId, World } from '../core/types.ts';
import { hushPace, incomeOf, keptLit, nextSilent } from '../core/week.ts';
import { globeOf } from '../view/galaxy.ts';
import { Left, Live } from './clock.tsx';
import { Icon } from './icons.tsx';
import { openPanel, openWorld } from './map.tsx';
import { globePicture } from './pictures.ts';
import { Button, cx, Danger, Mask, PHONE, ResTag, Sheet, tip, useMedia } from './parts.tsx';
import { act, set, ui } from './session.ts';
import './questions.css';

/** Written text may lean on a word with *stars*. */
export const said = (text: string) => text.split(/\*([^*]+)\*/).map((t, i) => (i % 2 ? <i key={i} class="lean">{t}</i> : t));

// ---- what we decided ---------------------------------------------------------------------------------------------------------
type Told = [about: string, line: string];
/** Every answer the story remembers, as the log would put it. Only the ones already given are shown. */
const DECIDED: { [K in ChoiceId]: { icon: string; is: Record<string, Told> } } = {
  neighbours: { icon: 'mandate', is: { told: ['The Council', 'We told them everything we found. Nobody can say that we lied.'], kept_dark: ['The Council', 'What they were told on the first night was not the truth.'], found_out: ['The Council', 'We vented the chamber, and they stopped taking our word for anything.'] } },
  clog: { icon: 'relic', is: { cut: ['The shoe from Earth', 'We cut it open for a date. The tree was felled in 1286.'], saved: ['The shoe from Earth', 'We brought it home in a sealed case, untouched.'], left: ['The shoe from Earth', 'We stood it upright on the path, and went where it pointed.'], sworn: ['Haven', 'They will say in front of everyone that we have kept the gate.'], spared: ['Haven', 'The Reign has forgotten them. We left it that way.'] } },
  standing: { icon: 'card', is: { tenant: ['Our name on the demand', 'Signed, as a subject of the Reign.'], keeper: ['Our name on the demand', 'We crossed out "subject" and wrote "keeper".'], unsigned: ['Our name on the demand', 'We refuse it. Nobody here is a subject.'] } },
  remainder: { icon: 'lore', is: { true_story: ['Suun of the Colloquy', 'They asked who taught us to open a gate. We told them the truth.'], tall_story: ['Suun of the Colloquy', 'We claimed seventy years of careful science. They wrote it down.'], crew: ['Remainder', 'We took them in. In Colloquy law they are still dead.'], quoted: ['Remainder', 'We connected them to us, on record. In law they are alive.'], sent_away: ['Suun of the Colloquy', 'They wrote down what they knew, and left with one relay.'] } },
  quiet: { icon: 'quiet', is: { promised: ['The Stillwrights', 'We gave our word: no louder than this, for five widths of their film.'], kept: ['The Stillwrights', 'They asked for quiet. When it mattered, we were quiet.'], broken: ['The Stillwrights', 'They asked for quiet. When it mattered, we were not.'], no_promise: ['The Stillwrights', 'They asked for quiet. We promised nothing.'] } },
  amerce: { icon: 'scout', is: { respected: ['Legate Amerce', 'Her list of what we have is complete, and correct.'], fooled: ['Legate Amerce', 'On her list we are a disused mine.'], shaken: ['Legate Amerce', 'We asked who has seen the Regnant. She could not say.'] } },
  runaways: { icon: 'crew', is: { sheltered: ['The two hundred and twelve', 'They ran to our gate, and they stayed.'], moved_on: ['The two hundred and twelve', 'They had one night here. Then we got them somewhere safer.'], handed_back: ['The two hundred and twelve', 'We told the Reign where they were, and they went back.'], seated: ['The two hundred and twelve', 'They have a vote, the same as any world.'], outside: ['The two hundred and twelve', 'One world, one vote. They do not have a world.'] } },
  overdue: { icon: 'clock', is: { told: ['The overdue shutdown', 'We told everyone we could reach.'], secret: ['The overdue shutdown', 'We know something about the gates that most of them do not.'], shown: ['The overdue shutdown', 'We shut our own gate down first, so that they could hear it wake.'] } },
  collateral: { icon: 'held', is: { line_gone: ['The one they held', 'Home again, for one line burned off our gate.'], home: ['The one they held', 'We got them back, and did not pay.'], held: ['The one they held', 'We refused to pay. They are still over there.'] } },
  hand: { icon: 'advocate', is: { taken: ['The hand of the Regnant', 'We unbolted it and took it with us. It was warm.'], used: ['The hand of the Regnant', 'It signed one order for us.'], left: ['The hand of the Regnant', 'We left it where it was, still signing.'] } },
};
export interface Decision { id: ChoiceId; icon: string; about: string; line: string }
export const decided = (s: GameState, order: readonly ChoiceId[] = Object.keys(DECIDED) as ChoiceId[]): Decision[] => order.flatMap(id => { const d = DECIDED[id], t = d.is[s.choices[id] ?? '']; return t ? [{ id, icon: d.icon, about: t[0], line: t[1] }] : []; });
export const Decisions = ({ of }: { of: Decision[] }) => <ul class="decided">{of.map(d => <li key={d.id}><Icon name={d.icon} size={18} /><span><b>{d.about}</b>{d.line}</span></li>)}</ul>;

// ---- the wall ------------------------------------------------------------------------------------------------------------------
/** Three seasons, and how far into this one we are. The last has no date: it is as far on as the dark is. */
function Track({ s }: { s: GameState }) {
  const from = [1, BAL.story.seasonTwo, BAL.story.seasonThree], at = s.season - 1, all = s.worlds.filter(w => w.kind === 'world' && !w.coda);
  const part = s.season === 3 ? all.filter(w => w.silent).length / all.length : (s.week + s.second / WEEK - from[at]) / (from[at + 1] - from[at]);
  return <ol class="track" aria-label="The three seasons" style={{ '--v': `${Math.max(3, Math.min(100, part * 100)).toFixed(1)}%` }}>
    {([1, 2, 3] as const).map((n, i) => <li key={n} class={cx(s.season > n && 'past', s.season === n && 'now')} aria-current={s.season === n || undefined}>
      <i /><b>{s.season >= n ? SEASONS[n].title : i === 1 ? 'Season two' : 'Season three'}</b>
      <small>{s.season === n ? `week ${s.week}` : s.season > n ? 'behind us' : `by week ${from[i]}`}</small></li>)}
  </ol>;
}
const steps = (n: number): string => (n === 1 ? 'one step from Earth' : `${n} steps from Earth`);
function Thread({ s, t, first }: { s: GameState; t: GameState['threads'][number]; first: boolean }) {
  const e = episode(t.id), w = s.worlds[t.world]; if (!e || !w) return null;
  const p = w.planets[w.siteOn] ?? w.planets[0], globe = p ? globePicture(globeOf(p)) : '', face = e.face ?? e.nodes?.start?.face;
  const all = weeks(e.expires ?? 0), left = Math.max(0, t.since + all - now(s)), soon = left <= 2 * WEEK;
  return <article class={cx('thread', all > 0 && left <= WEEK && 'last')}>
    <span class="pic">{globe ? <img src={globe} alt="" draggable={false} /> : <Icon name="story" size={30} />}{face && <Mask id={face} size={46} />}</span>
    <div><h4>{e.title}</h4><p class="story">{e.hook}</p>
      <p class="where"><b>{p?.name ?? w.name}</b><span>{p && p.name !== w.name ? `${w.name}, ` : ''}{steps(w.ring)}</span><Danger tier={w.tier} /></p></div>
    <div class="act"><Button kind={first ? 'gold' : 'plain'} icon="opening" hot={first ? 'Enter' : undefined} onClick={() => openWorld(w.i, w.siteOn)}>Plan the mission</Button>
      {all > 0 ? <>
        <p class={cx('left', soon && 'soon')}><Live v={left} of={all} tone={soon ? 'red' : 'bronze'} label="Time left" /><Left s={left} /></p>
        <small tabIndex={0} {...tip(() => <p class="why">If no team has gone by then, {e.late ? 'it comes to our own gate, and we meet it there' : 'it ends without us'}.</p>)}>
          {e.late ? 'After that it comes to us' : 'After that it is too late'}</small>
      </> : <p class="left"><span>It can wait</span></p>}</div>
  </article>;
}
const STATE = (r: Route): string => { const n = r.goals.filter(g => g.have >= g.need).length; return r.ready ? 'ready' : `${n} of ${r.goals.length}`; };
function Wall({ s, turn }: { s: GameState; turn: (t: Tab) => void }) {
  const open = s.threads.filter(t => episode(t.id)), done = decided(s), ends = endingsShown(s), late = s.season >= 3;
  const ways = <>
      <h3>How this could end</h3>
      {ends ? <div class="ways">{routes(s).map(r => <button type="button" key={r.id} class={cx(r.ready && 'ready')} onClick={() => { chosen = r.id; turn('ends'); }}><Emblem id={r.id} /><b>{r.name}</b><small>{r.ready ? <><Icon name="check" size={14} /> everything is in place</> : `${STATE(r)} in place`}</small></button>)}</div> : <p class="hint">Too early to say. Once the Reign has put a price on the Earth, in week {BAL.story.seasonTwo} at the latest, this shows four ways out and what each of them needs.</p>}
  </>, choices = <>
      <h3>What we decided{done.length > 0 && <small>{plural(done.length, 'decision')} others remember</small>}</h3>
      {done.length ? <Decisions of={done} /> : <p class="hint">Nothing yet. The decisions that other people will remember are listed here once they are made. Sooner or later somebody brings each of them up.</p>}
  </>;
  return <div class={cx('wall', late && 'late')}>
    <section class="ours">
      <div class="asking"><div><small>The question now</small><p>{SEASONS[s.season].question}</p></div><Track s={s} /></div>
      <h3>Waiting for a team</h3>
      {open.map((t, i) => <Thread key={t.id} s={s} t={t} first={i === 0} />)}
      {!open.length && <div class="nothing"><Icon name="questions" size={30} /><p class="story">{s.stats.trips < 2 ? 'Nothing out there has asked for us yet.' : 'Nothing out there is waiting for a team just now.'}</p><p class="hint">New questions find us by themselves: through the gate, over the sensors, or on the way home from a mission. One that needs a team is listed here with its destination, and with the time it will wait.</p></div>}
      {late ? choices : ways}
    </section>
    <aside>
      {late && <Silence s={s} />}
      {late ? ways : choices}
    </aside>
  </div>;
}

// ---- the silence -----------------------------------------------------------------------------------------------------------------
/** Only somebody who has listened for its length can say where it goes next. */
const foretold = (s: GameState): boolean => !!s.flags.felt_marks || s.study.done.includes('rest_notation');
/** Seconds until so many more systems are dark. It goes a little faster every week, and that is counted in. */
function darkIn(s: GameState, n: number): number {
  const rate = hushPace(s), more = hushPace({ ...s, week: s.week + 1 }) - rate, far = Math.max(0, n - s.hush);
  return WEEK * (more > 1e-6 ? (Math.sqrt(rate * rate + 2 * more * far) - rate) / more : far / rate);
}
const PACE = 'From the rim inwards, and a little faster every week. When every system one step from Earth is dark, we are next.';
const FRESH = 'It has only just reached the rim. Once the clock runs, the sensors can say how fast it goes.';
function Silence({ s }: { s: GameState }) {
  const all = s.worlds.filter(w => w.kind === 'world'), awake = all.filter(w => !w.silent), knows = foretold(s);
  const queue = nextSilent(s), next = knows ? queue.slice(0, 3) : [], kept = awake.filter(w => keptLit(s, w));
  const rate = Math.round(s.hushRate * 10) / 10, u = 54 / RADIUS;
  const at = (w: World) => { const [x, y] = place(w.q, w.r); return { x: x * u, y: y * u }; };
  return <section class="silence">
    <h3>The Silence</h3>
    <div class="chart">
      <svg viewBox="-102 -90 204 180" role="img" aria-label={`${awake.length} of ${all.length} systems still answer`}>
        {s.worlds.filter(w => w.kind !== 'void').map(w => { const { x, y } = at(w), soon = next.indexOf(w); return w.kind === 'home' ? <path key={w.i} class="home" d={`M${x} ${y - 9}l7.800 4.500v9l-7.800 4.500-7.800-4.500v-9z`} /> : w.silent ? <path key={w.i} class="gone" d={`M${x - 4} ${y}h8`} /> : <g key={w.i} class={cx(w.know >= 2 ? 'lit' : 'dim', soon >= 0 && 'soon')}><circle cx={x} cy={y} r={w.know >= 2 ? 5.4 : 3.8} />{soon >= 0 && <circle class="mark" cx={x} cy={y} r={10} />}</g>; })}
      </svg>
      <div><p class="big"><b>{awake.length}</b> of {all.length}</p><p>systems still answer</p>
        <p class="rate" tabIndex={0} {...tip(() => <p class="why">{rate > 0 ? PACE : FRESH}</p>)}>{rate > 0 ? <><b>{rate}</b> a week, and rising</> : 'It has only just begun'}</p>
        {rate > 0 && queue.length > 0 && <div class="dark">
          <p><span>The next in</span><Left s={darkIn(s, 1)} /></p>
          <Live v={Math.max(0, s.hush)} of={1} tone="red" label="The next system to go dark" />
          <p><span>The last in</span><Left s={darkIn(s, queue.length)} /></p></div>}</div>
    </div>
    <p class="legend" aria-hidden="true"><span><i class="l1" />answers</span>{awake.some(w => w.know < 2) && <span><i class="l2" />not found yet</span>}{next.length > 0 && <span><i class="l3" />next</span>}<span><i class="l4" />dark</span></p>
    {knows ? <>
      <p class="next"><span>Next to go dark:</span> {next.map((w, i) => { const more = i < next.length - 1; return <span key={w.i}>
        <span class="whole">{w.know >= 2 ? <button type="button" class="link" onClick={() => openWorld(w.i)}>{w.name}{w.station ? ', with our outpost' : ''}</button> : 'one we never found'}{more ? ',' : '.'}</span>
        {more && ' then '}</span>; })}</p>
      {kept.length > 0 && <p class="hint" tabIndex={0} {...tip(() => <p class="why">It goes round a great gate in friendly hands, a world that still needs a team, and people who never used gates. That lasts only as long as it is true.</p>)}>Passed over for now: {kept.some(w => w.know >= 2) ? list(kept.filter(w => w.know >= 2).slice(0, 4).map(w => w.name)) : 'some we never found'}.</p>}
    </> : <p class="hint">It has an order, but we cannot read it. {TOPICS.rest_notation.name} would let us, and would slow it down. {topicOpen(s, 'rest_notation') ? 'Our people could start on that now.' : ''}</p>}
  </section>;
}

// ---- how it could end --------------------------------------------------------------------------------------------------------------
const P = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;
/** A small drawing for each way out: an empty chair at the end of a hall, lights in a ring with one dark, six doors one behind the other, a wheel with its field gone. */
export function Emblem({ id }: { id: Route['id'] }) {
  return <svg class="emblem" viewBox="0 0 96 48" aria-hidden="true" {...P}>{id === 'quiet_title' ? <><path d="M41 38V11l7-6 7 6v27M41 26h14M37 38h22M33 43h30" />{[8, 17, 26].map(x => <g key={x} opacity=".7"><path d={`M${x} 43V33M${96 - x} 43V33`} /><circle cx={x} cy={28} r="2.200" /><circle cx={96 - x} cy={28} r="2.200" /></g>)}</>
    : id === 'rounds' ? <><ellipse cx="48" cy="24" rx="36" ry="17" stroke-dasharray="1 5" />{Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * Math.PI * 2 - Math.PI / 2, x = 48 + Math.cos(a) * 36, y = 24 + Math.sin(a) * 17; return <circle key={i} cx={x} cy={y} r="3.800" fill={i === 2 ? 'var(--ink)' : 'currentColor'} />; })}<path d="M48 18v12M42 21v6M54 21v6" opacity=".7" /></>
      : id === 'foreclosure' ? <>{[0, 1, 2, 3, 4].map(i => <path key={i} opacity={1 - i * 0.13} d={`M${16 + i * 6.4} 43V${6 + i * 5.2}l${6 - i} ${-3 + i * 0.4}h${52 - i * 10.8}l${6 - i} ${3 - i * 0.4}V43`} />)}<path d="M8 43h80" /></>
        : <><path d="M36.54 12.13A16.5 16.5 0 0 1 56.25 9.71Q58.77 9.70 61.98 9.01M55.75 9.43A16.5 16.5 0 0 1 64.14 27.43Q64.92 29.83 66.58 32.66M64.25 26.87A16.5 16.5 0 0 1 49.72 40.41Q47.69 41.90 45.50 44.35M50.30 40.34A16.5 16.5 0 0 1 32.93 30.71Q30.88 29.23 27.88 27.91M33.17 31.23A16.5 16.5 0 0 1 36.96 11.74Q37.73 9.34 38.06 6.07" /><circle cx="48" cy="24" r="8" opacity=".45" stroke-dasharray="1 4" /></>}</svg>;
}
interface Way {
  text: string; /** Seconds it still takes: a countdown right after the text, and what comes after that. */ left?: number; more?: string;
  go?: { name: string; icon: string; to: () => void };
}
/** What each goal of `routes` is about, in the order the rules give them. The names on screen come from the rules. */
const ABOUT: Record<Route['id'], string[]> = { quiet_title: ['votes', 'lent', 'dead', 'kept', 'topic', 'commons', 'supply', 'bellmetal'], rounds: ['gates', 'topic', 'the_score', 'commons', 'supply', 'bellmetal'], foreclosure: ['strength', 'topic', 'dead_hand', 'supply', 'bellmetal'], high_water: ['the_score', 'topic'] };
const PROJECT: Record<Route['id'], TopicId> = { quiet_title: 'standing', rounds: 'great_chord', foreclosure: 'breach', high_water: 'rest_notation' };
const about = (r: Route, i: number): string => (ABOUT[r.id].length === r.goals.length ? ABOUT[r.id][i] : '');
/** An estimate, for a sentence: nobody needs the seconds of a quarter of an hour. */
const rough = (seconds: number): string => span(seconds < 120 ? seconds : Math.round(seconds / 60) * 60);
/** How to get further with one goal, with the numbers of today. */
function wayTo(s: GameState, r: Route, i: number): Way {
  const g = r.goals[i], done = g.have >= g.need, what = about(r, i);
  switch (what) {
    case 'topic': {
      const id = PROJECT[r.id], d = TOPICS[id], cost = topicCost(id), have = Math.floor((s.study.points[id] ?? 0) + 1e-6);
      if (done) return { text: s.study.done.includes(id) ? d.text : 'There is no time left to need this.' };
      const go = { name: 'To research', icon: 'research', to: () => openPanel('research', { topic: id }) };
      const before = d.after.filter(t => !s.study.done.includes(t)), time = topicTime(s, id), dry = !Number.isFinite(time);
      if (s.study.current === id) return { text: `In progress: ${have} of ${cost} ${RES_NAME.insight}. ${dry ? 'None is coming in.' : 'We know it in'}`, left: dry ? undefined : time, go };
      if (topicOpen(s, id)) return { text: `We can start on it now. It takes ${cost - have} ${RES_NAME.insight}${dry ? ', and none is coming in' : `, about ${rough(time)} as things are`}.`, go };
      if (before.length) return { text: `First we need ${list(before.map(t => TOPICS[t].name))}.`, go };
      return { text: 'We do not know enough for that yet. It opens in season three.', go };
    }
    case 'supply': case 'bellmetal': {
      if (done) return { text: 'In store. It is spent when we begin.' };
      const n = incomeOf(s, what), short = g.need - g.have, name = (d: { name: string }): string => d.name.toLowerCase();
      const more = what === 'supply' ? `A ${name(WORKS.garden)} or another outpost brings more.`
        : `It comes from the ${name(ROOMS.foundry)}, from an ${name(WORKS.pit)}, and from dangerous planets.`;
      if (n <= 0) return { text: `${short} short, and none coming in by itself.`, more };
      const left = ((short - (s.part[what] ?? 0)) * WEEK) / n;
      return { text: `${short} short. At ${Math.round(n * 10) / 10} a week, if we spend nothing, that takes`, left, more };
    }
    case 'commons': case 'the_score': case 'dead_hand': {
      const e = episode(what)!, t = s.threads.find(k => k.id === what), w = t && s.worlds[t.world];
      if (done) return { text: s.done.includes(what) ? e.recap : 'It is almost here. There is nothing left to find out.' };
      if (!w && s.week < e.from) return { text: `We cannot go and get this. It finds us, in week ${e.from} at the earliest.` };
      if (!w) return { text: `${e.hook} It can come at any moment now, and by week ${e.by} at the latest.` };
      const go = { name: 'Plan the mission', icon: 'opening', to: () => openWorld(w.i, w.siteOn) };
      const where = `"${e.title}" is waiting for a team on ${w.planets[w.siteOn].name}`;
      return e.expires ? { text: `${where}, for another`, left: t.since + weeks(e.expires) - now(s), go } : { text: `${where}.`, go };
    }
    case 'votes': { const from = votes(s).from; return { text: `${from.length ? `With us: ${from.map(f => (f.n > 1 ? `${f.name} (${f.n})` : f.name)).join(', ')}.` : 'Nobody yet.'}${done ? '' : ` ${g.hint ?? ''}`}`, go: done ? undefined : { name: 'To the envoys', icon: 'envoys', to: () => openPanel('envoys') } }; }
    case 'gates': { const all = s.worlds.filter(w => w.feature === 'great_bell' && !w.silent), ours = all.filter(w => minded(s, w)), named = ours.filter(w => w.know >= 2).map(w => w.name), far = ours.length - named.length, not = all.find(w => w.know === 3 && !minded(s, w)); return { text: `${ours.length ? `So far: ${list([...named, ...(far ? [`${far} we have not found`] : [])])}. ` : ''}${not && !done ? `Still open: ${not.name}. ` : ''}${done ? '' : g.hint ?? ''}`, go: not && !done ? { name: not.name, icon: 'opening', to: () => openWorld(not.i, not.featureOn) } : undefined }; }
    case 'strength': return { text: `${POWERS.escheat.name} stands at ${s.powers.escheat.strength}. It has to be ${BAL.finale.breakAt} or less.${done ? '' : ` ${g.hint ?? ''}`}` };
  }
  return { text: done ? 'In place.' : g.hint ?? '' };
}
/** How far one goal has got, for its bar: to the fraction, where it moves by itself. */
function far(s: GameState, r: Route, i: number): { v: number; of: number } | null {
  const g = r.goals[i], what = about(r, i), id = PROJECT[r.id]; if (g.have >= g.need) return null;
  if (what === 'topic') return s.study.current === id ? { v: s.study.points[id] ?? 0, of: topicCost(id) } : null;
  return g.need > 1 ? { v: g.have + (what === 'supply' || what === 'bellmetal' ? s.part[what] ?? 0 : 0), of: g.need } : null;
}
const BEGIN: Record<Route['id'], { say: string; what: string }> = {
  quiet_title: { say: 'Say that the throne is empty', what: 'Everyone goes to the Citadel, and you speak.' },
  rounds: { say: 'Send out the schedule', what: 'The great gates take our command, and every system goes dark in its turn.' },
  foreclosure: { say: 'Enter the Citadel', what: 'We go in through six doors, and down to the engine.' },
  high_water: { say: 'Shut our gate down', what: 'We close our own gate from this side, for good.' },
};
let chosen: Route['id'] | '' = '';
function WayOut({ s, r, open, pick, narrow }: { s: GameState; r: Route; open: boolean; pick: () => void; narrow: boolean }) {
  const first = r.goals.findIndex(g => g.have < g.need), [at, look] = useState(-1), i = at < 0 ? first : at, g = r.goals[i], way = g ? wayTo(s, r, i) : null, costs = r.goals.flatMap((k, n) => { const w = about(r, n); return w === 'supply' || w === 'bellmetal' ? [{ res: w as Res, n: k.need }] : []; }), missing = r.goals.filter(k => k.have < k.need);
  const inside = <>
    <ul>{r.goals.map((k, n) => {
      const ok = k.have >= k.need, many = k.need > 1, bar = far(s, r, n);
      const label = `${k.text}: ${many ? `${k.have} of ${k.need}` : ok ? 'in place' : 'not yet'}`;
      return <li key={k.text}><button type="button" class={cx(ok && 'ok', n === i && 'on')} aria-pressed={n === i} aria-label={label} onClick={() => look(n)}>
        <span class="box">{ok && <Icon name="check" size={13} />}</span><span class="what">{k.text}</span>
        {many && <b>{Math.min(k.have, 999)}<small> of {k.need}</small></b>}{bar && <Live {...bar} tone="bronze" />}</button></li>;
    })}</ul>
    <div class="how">{way ? <>
      <p>{way.text}{way.left !== undefined && <> <Left s={way.left} />.</>}{way.more && ` ${way.more}`}</p>
      {way.go && <Button kind="quiet" class="small" icon={way.go.icon} onClick={way.go.to}>{way.go.name}</Button>}
    </> : <p>{BEGIN[r.id].what} It starts at once, it is the last mission, and there is no way back from it.</p>}</div>
    <div class="begin"><p>{costs.length ? <>Takes {costs.map(k => <ResTag key={k.res} res={k.res} n={k.n} />)}</> : 'Costs nothing but the gate'}</p><Button kind={r.ready ? 'gold' : 'plain'} wide no={r.ready ? undefined : `Still missing: ${missing.map(k => k.text.toLowerCase()).join(', ')}.`} onClick={() => { if (!r.ready) return; if (act({ do: 'finale', route: r.id }).ok) set({ panel: null }); }}>{BEGIN[r.id].say}</Button></div>
  </>;
  return <article class={cx('wayout', r.ready && 'ready', open && 'open')}>
    {narrow ? <button type="button" class="face" aria-expanded={open} onClick={pick}><Emblem id={r.id} /><span><h4>{r.name}</h4><small>{STATE(r)}{r.ready ? '' : ' in place'}</small></span><Icon name="down" size={18} /></button> : <header class="face"><Emblem id={r.id} /><h4>{r.name}</h4></header>}
    {(!narrow || open) && <><p class="line">{r.line}</p>{inside}</>}
  </article>;
}
function Ends({ s }: { s: GameState }) {
  const narrow = useMedia(PHONE), all = routes(s), [open, pick] = useState<string>(chosen || (all.find(r => r.ready) ?? all[0]).id); useEffect(() => { chosen = ''; }, []);
  if (!endingsShown(s)) return <div class="unwritten"><div aria-hidden="true">{all.map(r => <span key={r.id}><Emblem id={r.id} /><i /><i /><i /></span>)}</div><p class="story">There are four ways out of this. Nobody can see them yet.</p><p class="hint">Once the Reign has put a price on the Earth, in week {BAL.story.seasonTwo} at the latest, this page shows all four, and what each of them still needs. Until then there is nothing to choose, and nothing you can miss.</p></div>;
  return <div class="wayouts">{all.map(r => <WayOut key={r.id} s={s} r={r} narrow={narrow} open={open === r.id} pick={() => pick(open === r.id ? '' : r.id)} />)}</div>;
}

// ---- the log book --------------------------------------------------------------------------------------------------------------------
const KIND: Record<LogEntry['kind'], { icon: string; name: string }> = { story: { icon: 'story', name: 'Story' }, trip: { icon: 'opening', name: 'Missions' }, crew: { icon: 'crew', name: 'People' }, power: { icon: 'envoys', name: 'Powers' }, raid: { icon: 'raid', name: 'Raids' }, hush: { icon: 'silent', name: 'Silence' }, base: { icon: 'station', name: 'Base' } };
let sieve: LogEntry['kind'] | '' | 'told' = '';
function Told({ s }: { s: GameState }) {
  return useMemo(() => {
    const when = (id: string) => s.flags[`done_${id}`] ?? s.week, all = s.done.map(id => episode(id)).filter(e => !!e);
    all.sort((a, b) => when(a.id) - when(b.id) || (a.personal ? 1 : 0) - (b.personal ? 1 : 0) || a.n - b.n);
    if (!all.length) return <div class="told"><p class="hint">Every question that gets an answer is recorded here, with the answer.</p></div>;
    return <div class="told">{all.map(e => {
      const missed = !!s.flags[`missed_${e.id}`], week = s.flags[`done_${e.id}`];
      return <article key={e.id} class={cx(missed && 'missed')}><h4>{e.title}{week !== undefined && <small>week {week}</small>}</h4>
        {e.hook && !e.finale && <p class="asked-then">{e.hook}</p>}<p class="story">{missed ? 'No team went. It ended without us.' : e.recap}</p></article>;
    })}</div>;
  }, [s, s.done.length]);
}
/** Every line of the log, newest week first. It gets long, so it is only written out again when there is something new in it. */
function Book({ s, f }: { s: GameState; f: LogEntry['kind'] | '' }) {
  return useMemo(() => {
    const weeks: { week: number; list: LogEntry[] }[] = [];
    for (const l of s.log) if (!f || l.kind === f) { if (weeks[0]?.week === l.week) weeks[0].list.push(l); else weeks.unshift({ week: l.week, list: [l] }); }
    const there = (l: LogEntry): boolean => l.at !== undefined && s.worlds[l.at]?.know >= 2 && !s.worlds[l.at].silent;
    return <div class="weeks" tabIndex={0} role="region" aria-label="The log, newest first">{weeks.map(w => <section key={w.week}>
      <h4><small>week</small>{w.week}</h4>
      <ul>{w.list.map((l, i) => <li key={i} class={`k-${l.kind}`}><Icon name={KIND[l.kind].icon} size={16} label={KIND[l.kind].name} />
        {there(l) ? <button type="button" class="link" onClick={() => openWorld(l.at!)}>{l.text}</button> : <span>{l.text}</span>}</li>)}</ul>
    </section>)}</div>;
  }, [s, s.log.length, f]);
}
function Log({ s }: { s: GameState }) {
  const narrow = useMedia(PHONE), [f, sift] = useState(narrow || sieve !== 'told' ? sieve : ''), pick = (k: typeof sieve) => { sieve = k; sift(k); };
  const has = (Object.keys(KIND) as LogEntry['kind'][]).filter(k => s.log.some(l => l.kind === k));
  return <div class="logbook">
    {!narrow && <section><h3>The story so far<small>{plural(s.done.length, 'question')} answered</small></h3><Told s={s} /></section>}
    <section>
      <div class="sieve" role="group" aria-label="Show only">{narrow && <Button kind="quiet" on={f === 'told'} icon="lore" onClick={() => pick('told')}>So far</Button>}<Button kind="quiet" on={!f} onClick={() => pick('')}>Everything</Button>{has.map(k => <Button key={k} kind="quiet" icon={KIND[k].icon} on={f === k} onClick={() => pick(f === k ? '' : k)}>{KIND[k].name}</Button>)}</div>
      {f === 'told' ? <Told s={s} /> : <Book s={s} f={f} />}
    </section>
  </div>;
}

// ---- all of it ---------------------------------------------------------------------------------------------------------------------------
type Tab = 'wall' | 'ends' | 'log';
const TABS: [Tab, string, string][] = [['wall', 'Open questions', '1'], ['ends', 'How it could end', '2'], ['log', 'Mission log', '3']];
export function Questions({ s }: { s: GameState }) {
  const ready = endingsShown(s) && routes(s).some(r => r.ready), [tab, turn] = useState<Tab>(ui.topic === 'endings' || (ready && !s.threads.length && s.done.includes('commons')) ? 'ends' : 'wall');
  return <Sheet class={cx('questions', `on-${tab}`)} title="Questions" sub={<span class="tabs" role="group" aria-label="Pages">{TABS.map(([id, name, hot]) => <Button key={id} kind="quiet" hot={hot} on={tab === id} class={cx(id === 'ends' && ready && 'gleam')} onClick={() => turn(id)}>{name}</Button>)}</span>} onClose={() => set({ panel: null })}>
    {tab === 'wall' ? <Wall s={s} turn={turn} /> : tab === 'ends' ? <Ends s={s} /> : <Log s={s} />}
  </Sheet>;
}

