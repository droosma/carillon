// Between the seasons, and after the last one: the title cards, the last page of the log, the Memorial deck and the reckoning.
import { useEffect, useRef, useState } from 'preact/hooks';
import { sound } from '../audio/sound.ts';
import { BAL } from '../content/balance.ts';
import { ROLES } from '../content/crew.ts';
import { SCENES } from '../content/index.ts';
import { ROOMS } from '../content/rooms.ts';
import { SEASONS } from '../content/voices.ts';
import { Aloud, people, useAloud } from './aloud.tsx';
import { holds } from '../core/cond.ts';
import { byId, GRIET } from '../core/people.ts';
import { EPILOGUE, episode } from '../core/story.ts';
import { fill, list } from '../core/text.ts';
import { BLADES, bladeAt, edges, REACH } from '../view/gate-shape.ts';
import type { ChoiceId, Crew, EndingId, GameState } from '../core/types.ts';
import { Button, cx, tip } from './parts.tsx';
import { decided, Decisions, said } from './questions.tsx';
import { act, leave, set, settings, ui } from './session.ts';
import { showHome, showLattice, showThrone, theatre } from './stage.ts';

/** The seven blades of a gate as one line drawing, 40 by 40. */
const WHEEL = Array.from({ length: BLADES }, (_, k) => {
  const point = (t: number, side: 0 | 1): string => {
    const a = bladeAt(k) + REACH * 0.94 * (1 - 2 * t), r = edges(t)[side] * 36;
    return `${(20 + Math.cos(a) * r).toFixed(2)} ${(20 - Math.sin(a) * r).toFixed(2)}`;
  };
  const along = Array.from({ length: 13 }, (_, i) => i / 12);
  return `M${along.map(t => point(t, 1)).join('L')}L${along.reverse().map(t => point(t, 0)).join('L')}z`;
}).join('');
/** A small gate with a light in it. For the seasons, for the endings, and for the dead. */
export function Lamp({ size = 40, class: cls }: { size?: number; class?: string }) {
  return <svg class={cx('lamp', cls)} width={size} height={size} viewBox="0 0 40 40" aria-hidden="true"><circle class="well" cx="20" cy="20" r="14.4" /><path class="niche" d={WHEEL} /><circle class="halo" cx="20" cy="20" r="9.5" /><path class="flame" d="M20 13.500v13" /></svg>;
}

// ---- between two seasons -----------------------------------------------------------------------------------------------------
export function SeasonCard({ n }: { n: 1 | 2 | 3 }) {
  const s = SEASONS[n], name = ['one', 'two', 'three'][n - 1]; useEffect(() => { sound.page(); const t = setTimeout(() => theatre?.shift(0, 0), 0); return () => clearTimeout(t); }, [n]); useAloud(`season${n}`, [s.question, s.text], {}, 0.8);
  return <section class={`seasoncard s${n}`} role="dialog" aria-label={`Season ${name}: ${s.title}`}>
    <p class="count3" aria-hidden="true">{[1, 2, 3].map(k => <Lamp key={k} size={26} class={k < n ? 'lit' : k === n ? 'lit now' : ''} />)}</p>
    <small>Season {name}</small><h1>{s.title}</h1><p class="ask">{s.question}</p><p class="story">{said(s.text)}</p>
    <Button kind="gold" hot="Enter" onClick={() => act({ do: 'proceed' })}>Go on</Button>
  </section>;
}

// ---- the end ---------------------------------------------------------------------------------------------------------------------
/** The last page of the log, paragraph by paragraph: what always happened, and then what happened because of us. */
interface Leaf { /** As written, and with the names filled in. */ line: string; text: string; who: Record<string, Crew | undefined> }
function pages(s: GameState, id: EndingId): Leaf[] {
  const e = SCENES[EPILOGUE(id)]; if (!e) return [{ line: '', text: '', who: {} }]; const cast: Record<string, Crew | undefined> = {};
  for (const [name, wanted] of Object.entries(e.cast ?? {})) for (const w of wanted) { const c = w === 'held' ? s.crew.find(k => k.state === 'held') : w === 'griet' ? GRIET : byId(s, w); if (c) { cast[name] = c; break; } }
  return [e.text ?? '', ...(e.also ?? []).filter(a => holds(s, a.when)).map(a => a.text)].map(line => ({ line, text: fill(line, cast), who: cast }));
}
/** The picture behind it: Earth, a little later in the day than before. While it shows, the stage must not go back to the station by itself. */
function useDusk(day: number, near: number, side: number): void {
  useEffect(() => {
    ui.stage = 'epilogue' as typeof ui.stage; try { showHome(near, day, 0.012); theatre.time(day, settings.calm || day < 0.5 ? 9 : 0.12); } catch (e) { console.error('No picture behind the ending', e); } // the last pages have to be readable without it
    const t = setTimeout(() => theatre.shift(innerWidth > 760 ? side : 0, 0), 0); return () => clearTimeout(t);
  }, [day, near, side]);
}
/** What lies behind the last page: where, whether the gate is dead by then, and what time of day it is when the page opens and when it closes. */
const BEHIND: Record<EndingId, { place: 'home' | 'lattice' | 'throne'; dark?: boolean; from: number; to: number; near?: number }> = {
  quiet_title: { place: 'home', dark: true, from: 1.34, to: 1.02 },
  rounds: { place: 'lattice', from: 1, to: 1 },
  foreclosure: { place: 'home', dark: true, from: 0.9, to: 1.2, near: 0.86 },
  new_reeve: { place: 'throne', from: 0.62, to: 0.9 },
  high_water: { place: 'home', dark: true, from: 0.16, to: 0.6, near: 0.72 },
  drowned: { place: 'home', dark: true, from: 1.3, to: 1.12, near: 1.2 },
  closed: { place: 'home', dark: true, from: 0.78, to: 1.02, near: 1.1 },
  silenced: { place: 'home', dark: true, from: 1.4, to: 1.4, near: 1.3 },
};
/** The picture behind the page: every ending has its own. While it shows, the stage must not go back to the station by itself. */
function useBehind(s: GameState, id: EndingId, far: number): void {
  const b = BEHIND[id], day = b.from + (b.to - b.from) * far;
  useEffect(() => {
    ui.stage = 'epilogue' as typeof ui.stage; let stop = (): void => {};
    try {
      if (b.place === 'lattice') stop = showLattice(s);
      else if (b.place === 'throne') { if (far === 0) showThrone(s, day); else theatre.time(day, 0.12); }
      else { showHome(b.near ?? 1, day, 0.012, b.dark); if (far > 0) theatre.time(day, settings.calm ? 9 : 0.12); }
    } catch (e) { console.error('No picture behind the ending', e); } // the last pages have to be readable without it
    const t = setTimeout(() => theatre.shift(innerWidth > 760 ? -0.2 : 0, 0), 0);
    return () => { clearTimeout(t); stop(); };
  }, [id, day]);
}
type Part = 'page' | 'deck' | 'sums';
export function Ending({ s, id }: { s: GameState; id: EndingId }) {
  // the words come before `proceed`, everything after it follows: this component is made anew in between
  const [part, go] = useState<Part>(s.ending ? 'deck' : 'page');
  return <div class={cx('ending', `on-${part}`)}>{part === 'page' ? <Page key={id} s={s} id={id} next={() => { if (!s.ending) act({ do: 'proceed' }); go('deck'); }} /> : part === 'deck' ? <Deck s={s} next={() => go('sums')} /> : <Reckoning s={s} id={id} again={() => go('page')} />}</div>;
}
function Page({ s, id, next }: { s: GameState; id: EndingId; next: () => void }) {
  const [all] = useState(() => pages(s, id)), [n, turn] = useState(0), last = n === all.length - 1, title = SCENES[EPILOGUE(id)]?.title ?? ''; useBehind(s, id, n / Math.max(1, all.length - 1));
  const to = (k: number) => { sound.page(); turn(k); }; useAloud(`${id}${n}`, [all[n].line], people(all[n].who), n ? 0.5 : 1.6);
  return <section class={cx('lastpage', n === 0 && 'first')} role="dialog" aria-label={title}>
    <header><small>Week {s.week}</small><h1>{title}</h1></header>
    <p class="story" key={n} aria-live="polite">{said(all[n].text)}</p>
    <footer><Button kind="gold" hot="Enter" onClick={() => (last ? next() : to(n + 1))}>{last ? 'Close the log' : 'Go on'}</Button>
      {n > 0 && <button type="button" class="btn quiet" data-hot="ArrowLeft" aria-label="The paragraph before" onClick={() => to(n - 1)}>Back</button>}<Aloud lines={[all[n].line]} who={people(all[n].who)} />
      <span class="leaves" role="img" aria-label={`Paragraph ${n + 1} of ${all.length}`}>{all.map((_, i) => <i key={i} class={cx(i < n && 'read', i === n && 'here')} />)}</span></footer>
  </section>;
}

const COUNT: Record<number, string> = { 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Nine', 10: 'Ten', 11: 'Eleven', 12: 'Twelve' }, SPARE = 7;
/** One light for each of us who died. Each comes on by itself, with one stroke. */
function Deck({ s, next }: { s: GameState; next: () => void }) {
  const dead = s.crew.filter(c => c.state === 'dead').sort((a, b) => (a.lost?.week ?? 0) - (b.lost?.week ?? 0)), [on, light] = useState(0), all = on >= dead.length, away = s.crew.filter(c => c.state === 'held' || c.state === 'missing'), row = useRef<HTMLUListElement>(null); useDusk(1.3, 1.25, 0);
  useEffect(() => { if (all) return; const t = setTimeout(() => { sound.toll(on); light(on + 1); }, on === 0 ? 1500 : dead.length > 9 ? 1300 : 1900); return () => clearTimeout(t); }, [on, all]);
  useEffect(() => { if (on > 0) row.current?.querySelectorAll('li.on')[on - 1]?.scrollIntoView({ block: 'center', behavior: settings.calm ? 'auto' : 'smooth' }); }, [on]);
  const size = dead.length > 8 ? 48 : 60, side = dead.length === 1 ? 2 : dead.length < 4 ? 1 : 0, dark = (n: number, key: string) => Array.from({ length: n }, (_, i) => <li key={key + i} class="spare" aria-hidden="true"><Lamp size={size} /></li>);
  return <section class={cx('deck', !dead.length && 'empty', dead.length > 8 && 'many')} role="dialog" aria-label={ROOMS.loft.name}>
    <header><small>Carillon Base, week {s.week}</small><h1>{ROOMS.loft.name}</h1></header>
    <ul class="niches" ref={row}>{dead.length ? dark(side, 'l') : dark(SPARE, 'n')}{dead.map((c, i) => <li key={c.id} class={cx(i < on && 'on')} aria-hidden={i >= on || undefined}><Lamp size={size} class={i < on ? 'lit now' : ''} /><b>{c.name}</b><span>{ROLES[c.role].name}</span>{c.lost && <small>Week {c.lost.week}, {c.lost.world === 'the station' ? 'at the base' : c.lost.world}</small>}</li>)}{dead.length > 0 && dark(side, 'r')}</ul>
    <footer aria-live="polite">{all && <>
      <p class="story">{dead.length ? `${dead.length === 1 ? 'One light' : `${COUNT[dead.length] ?? dead.length} lights`}. On this deck nobody gives orders.` : `${COUNT[SPARE]} places were cut in the rock, in case. Not one light was ever needed.`}</p>
      {away.length > 0 && <p class="story away">{list(away.map(c => c.name))} {away.length > 1 ? 'have no place here, and are' : 'has no place here, and is'} still expected home.</p>}</>}
      <Button kind={all ? 'gold' : 'quiet'} hot="Enter" onClick={() => { if (all) next(); else { sound.toll(on); light(dead.length); } }}>{all ? 'Leave the deck' : 'Light the rest together'}</Button></footer>
  </section>;
}

// ---- the reckoning ----------------------------------------------------------------------------------------------------------------
/** The four that somebody chooses, and the four that happen. */
const ENDINGS: EndingId[] = ['quiet_title', 'rounds', 'foreclosure', 'high_water', 'new_reeve', 'drowned', 'closed', 'silenced'];
/** Which decisions weighed most in this ending, heaviest first. */
const WEIGHED: Record<EndingId, ChoiceId[]> = {
  quiet_title: ['standing', 'remainder', 'runaways', 'amerce', 'clog', 'neighbours'], rounds: ['overdue', 'clog', 'standing', 'remainder', 'runaways', 'quiet'], foreclosure: ['overdue', 'collateral', 'amerce', 'hand', 'runaways', 'neighbours'], high_water: ['overdue', 'collateral', 'clog', 'remainder', 'neighbours', 'runaways'],
  new_reeve: ['hand', 'runaways', 'standing', 'amerce', 'collateral', 'neighbours'], drowned: ['neighbours', 'amerce', 'runaways', 'clog', 'standing', 'quiet'], closed: ['neighbours', 'clog', 'standing', 'quiet', 'runaways', 'amerce'], silenced: ['quiet', 'overdue', 'runaways', 'clog', 'collateral', 'neighbours'],
};
function Reckoning({ s, id, again }: { s: GameState; id: EndingId; again: () => void }) {
  useDusk(0.12, 1.1, 0); const worlds = s.worlds.filter(w => w.kind === 'world'), seen = worlds.filter(w => w.know === 3).length, walked = worlds.reduce((n, w) => n + w.planets.filter(p => p.seen).length, 0), dead = s.crew.filter(c => c.state === 'dead').length, told = s.done.filter(k => episode(k) && !s.flags[`missed_${k}`]).length, st = s.stats, been = new Set<string>([...settings.finished, id]), big = decided(s, WEIGHED[id]).slice(0, 5);
  const sums: [number, string, string][] = [
    [s.week, s.week === 1 ? 'week' : 'weeks', `difficulty: ${BAL.difficulty[s.difficulty].name}`], [seen, seen === 1 ? 'system' : 'systems', `of ${worlds.length} on the map`], [walked, walked === 1 ? 'planet' : 'planets', 'with our footprints on them'], [st.trips, st.trips === 1 ? 'mission' : 'missions', st.checks ? `${st.good} of ${st.checks} attempts went well` : 'and nothing attempted'],
    [told, told === 1 ? 'question' : 'questions', 'answered on the way'], [s.crew.length, 'people', dead ? `${dead} of them ${dead === 1 ? 'has' : 'have'} a light` : 'and nobody died'], [st.raidsWon, st.raidsWon === 1 ? 'raid held' : 'raids held', st.raids ? `of ${st.raids}` : 'nobody ever attacked'], [st.found, st.found === 1 ? 'find' : 'finds', 'brought home'],
  ];
  return <section class="reckoning" role="dialog" aria-label="The reckoning">
    <header><div><small>Carillon, week {s.week}</small><h1>{SCENES[EPILOGUE(id)]?.title}</h1></div></header>
    <dl>{sums.map(([n, what, more]) => <div key={what}><dt><b>{n}</b> {what}</dt><dd>{more}</dd></div>)}</dl>
    <div class="halves">
      <div><h3>What it turned on</h3>{big.length ? <Decisions of={big} /> : <p class="hint">It ended before anything was decided.</p>}</div>
      <div><h3>Endings<small>{been.size} of {ENDINGS.length} seen</small></h3><ol class="been">{ENDINGS.map((e, i) => <li key={e} class={cx(been.has(e) && 'seen', e === id && 'this')} {...(been.has(e) ? {} : tip(() => <p class="why">{i < 4 ? 'One of the four that somebody has to choose.' : 'This one is on nobody\'s list. It happens when something else gives way.'}</p>))}><Lamp size={20} class={been.has(e) ? 'lit' : ''} /><span>{been.has(e) ? SCENES[EPILOGUE(e)]?.title : 'Not yet seen'}</span>{e === id && <small>this time</small>}</li>)}</ol></div>
    </div>
    <footer><p class="story">The log before this one ended with two words. The next Director gets yours.</p><Button kind="quiet" onClick={again}>Read the last page again</Button><Button kind="gold" hot="Enter" onClick={() => { leave(); set({ stage: 'title', panel: null }); }}>To the title</Button></footer>
  </section>;
}
