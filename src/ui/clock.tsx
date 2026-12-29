// Everything on the screen that is about time: the clock, what comes next, the news as it happens, and what went on without us.
import { useEffect, useState } from 'preact/hooks';
import { SEASONS } from '../content/voices.ts';
import { shown, type Target } from '../core/adviser.ts';
import { coming, nextStop } from '../core/labour.ts';
import { byId } from '../core/people.ts';
import { clock, dayOf, now, span, WEEK } from '../core/time.ts';
import type { GameState, News } from '../core/types.ts';
import { chargeTime, clockReply, holdOdds, nextWindow, raidOdds, windowsMost } from '../core/week.ts';
import { setSpeed, still, togglePause } from './beat.ts';
import { Icon } from './icons.tsx';
import { Button, Changes, cx, Face, Key, tip } from './parts.tsx';
import './clock.css';
import { goOnHere, loadFrom, redraw, set, ui, type FeedItem } from './session.ts';
import { forget } from './stage.ts';

/** Filled in by the map: how to go where something is. */
export const door: { go: (t: Target) => void } = { go: () => {} };

/** The time on the player's own wall at which something is done, if it is left alone. */
export const doneAt = (seconds: number): string => new Date(Date.now() + seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
/** How long something still takes, on the player's own clock. */
export const Left = ({ s, icon = 'clock' }: { s: number; icon?: string }) => <span class="left-time" role="timer" aria-live="off" title={Number.isFinite(s) ? `${span(s)} at ordinary speed: done at ${doneAt(s)}` : undefined}><Icon name={icon} size={14} />{Number.isFinite(s) ? clock(s) : 'waiting'}</span>;
/** A bar that keeps moving between two seconds. */
export const Live = ({ v, of, tone = '', label }: { v: number; of: number; tone?: string; label?: string }) => <span class={cx('bar live', tone)} role="meter" aria-live="off" aria-label={label} aria-valuenow={Math.floor(v)} aria-valuemin={0} aria-valuemax={of}><i style={{ width: `${Math.max(0, Math.min(100, (100 * v) / Math.max(1e-6, of)))}%` }} /></span>;

const WHY: Record<string, string> = { paused: 'Paused', reading: 'Waiting for you', menu: 'Waiting', planning: 'Waiting for your plan', busy: '', early: '' };
const RATE = ['', 'An hour or so every second. A week takes two and a half minutes.', 'Four times as fast.', 'Twelve times as fast, until something needs you.'];
/** The time of day, for something to look at. */
const hour = (part: number): string => { const m = Math.floor(part * 24 * 60); return `${String(Math.floor(m / 60)).padStart(2, '0')}:00`; };

/** In the top bar: the week, and the four ways time can go by. */
export function Clock({ s }: { s: GameState }) {
  const d = dayOf(s.second), why = still(), live = !why, on = shown(s, 'clock'), hold = why === 'planning' || why === 'reading' || why === 'menu', part = s.second / WEEK;
  if (!on) return <div class="week"><b>Week {s.week}</b><em>{SEASONS[s.season].title}</em></div>;
  return <div class={cx('time', live ? 'runs' : 'stands', ui.idle && 'idle')}>
    <button type="button" class="dial" data-hot="Space" aria-label={ui.speed ? 'Stop the clock' : 'Let the clock run'} onClick={togglePause} {...tip(() => <div class="sum"><b>{ui.speed ? 'Stop the clock' : 'Let the clock run'} <Key k="Space" /></b><small>The clock runs in real time: a week is {span(WEEK)}. It stops by itself for missions, fights, and everything that needs an answer, so you can think for as long as you like. While you are away the labs and the builders go on, and nothing bad can happen.</small></div>)}>
      <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17.500" /><circle class="run" cx="20" cy="20" r="17.500" pathLength={100} stroke-dasharray={`${(part * 100).toFixed(2)} 100`} /></svg><Icon name={ui.speed ? 'pause' : 'play'} size={17} /></button>
    <span class="date" {...tip(() => <div class="sum"><b>Week {s.week}, {d.name}</b><small>{SEASONS[s.season].title}. {SEASONS[s.season].question}</small></div>)}><b>Week {s.week}</b><small>{hold ? WHY[why] : ui.speed === 0 ? 'Paused' : ui.idle ? 'Nobody here' : `${d.name.slice(0, 3)} ${hour(d.part)}`}</small></span>
    <span class="speeds" role="group" aria-label="Speed">{([1, 2, 3] as const).map(n => <button type="button" key={n} class={cx(ui.speed === n && 'on')} aria-pressed={ui.speed === n} aria-label={['', 'Ordinary speed', 'Fast', 'As fast as it goes'][n]} data-hot={`${n}`} onClick={() => setSpeed(n)} {...tip(() => <p class="why">{RATE[n]} <Key k={`${n}`} /></p>)}><Icon name={`speed${n}`} size={17} /></button>)}</span>
  </div>;
}

/** Bottom right: on to whatever comes next. */
export function GoOn({ s, look }: { s: GameState; look: boolean }) {
  const next = nextStop(s), ok = clockReply(s), raids = shown(s, 'raids'), fast = ui.speed === 3 && !still(); if (!shown(s, 'clock')) return null;
  return <>
    <Button kind={look ? 'gold' : 'plain'} icon={fast ? 'pause' : 'speed3'} hot="e" class="goon" no={ok.ok ? undefined : ok.why} onClick={() => setSpeed(fast ? 0 : 3)} tip={() => <div class="sum"><b>{fast ? 'Stop here' : 'On to what comes next'}</b><small>The clock runs twelve times as fast, and slows down by itself when something is ready or somebody needs you.</small>{coming(s).slice(0, 5).map((c, i) => <p key={i}><span>{c.text}</span><i>{clock(c.seconds)}</i></p>)}</div>}>
      <b>{fast ? 'Stop here' : 'Skip ahead'}</b>{next && <small>{next.text} in {clock(next.seconds)}</small>}</Button>
    {raids && <p tabIndex={0} {...tip(() => <div class="sum"><b>If they come</b><small>The chance that something hostile comes through our gate within a week, as loud as we are now, and the chance that the people at the base would stop it. Echo brings them. People at home, the right rooms and a truce keep them out.</small></div>)}><span class={raidOdds(s) >= 15 ? 'bad' : ''}>Attack {raidOdds(s)}%</span><span>Hold {holdOdds(s)}%</span></p>}
  </>;
}

/** Top centre: the windows that are ready, and the one that is charging. */
export function Openings({ s }: { s: GameState }) {
  const most = windowsMost(s), wait = nextWindow(s), room = Math.max(most, s.openings), one = chargeTime(s);
  return <div class="openings" role="img" aria-label={`${s.openings} of ${most} gate windows ready${Number.isFinite(wait) ? `, the next in ${span(wait)}` : ''}`} {...tip(() => <div class="sum"><b>{s.openings} of {most} gate windows ready</b><small>{most ? <>Each window sends out one team, or somebody to set up an outpost. The reactor needs {span(one)} to charge one, and holds at most {most} ready. A second control room would make it faster.</> : 'The gate is shut down. Nothing charges until it is started again.'}</small></div>)}>
    {Array.from({ length: room }, (_, i) => i === s.openings && Number.isFinite(wait) ? <span key={i} class="charging"><svg viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="13" pathLength={100} stroke-dasharray={`${(s.charge * 100).toFixed(2)} 100`} /></svg><Icon name="opening" size={20} /></span> : <Icon key={i} name="opening" size={24} class={i < s.openings ? 'on' : ''} />)}
    {Number.isFinite(wait) && <small>{clock(wait)}</small>}</div>;
}

const KIND: Record<string, string> = { insight: 'research', chord: 'chord', room: 'station', station: 'way', crew: 'crew', opening: 'opening', card: 'card', raid: 'raid', hush: 'silent', mandate: 'mandate', lasting: 'clock', story: 'story', death: 'dead', missing: 'rescue' };
/** For how long a line stays on the screen, in real milliseconds. */
const STAYS = 14000;
const seen = new Map<number, number>();
/** The news, as it happens. It goes away by itself; a click goes to where it is. */
export function Feed({ s }: { s: GameState }) {
  const [, turn] = useState(0); useEffect(() => { const t = setInterval(() => turn(n => n + 1), 1000); return () => clearInterval(t); }, []);
  const t = performance.now(); for (const f of ui.feed) if (!seen.has(f.id)) seen.set(f.id, t); const fresh = ui.feed.filter(f => t - seen.get(f.id)! < STAYS * (f.call ? 1.6 : 1)).reverse(), list = [...fresh.filter(f => f.call), ...fresh.filter(f => !f.call)].slice(0, 4).sort((a, b) => a.id - b.id), drop = (id: number): void => { ui.feed = ui.feed.filter(f => f.id !== id); redraw(); };
  if (!list.length) return null; const open = (f: FeedItem): void => { drop(f.id); if (f.to) door.go(f.to); };
  return <div class="feed" role="log" aria-label="News">{list.map(f => <button type="button" key={f.id} class={cx('news', f.tone, f.call && 'call')} onClick={() => open(f)}>{faceOf(s, f) ?? <Icon name={KIND[f.kind] ?? (f.kind in s.powers ? 'envoys' : 'story')} size={17} />}<span>{f.text}</span><small aria-hidden="true">{ago(now(s) - f.at)}</small></button>)}</div>;
}
const faceOf = (s: GameState, f: FeedItem) => { const c = f.face ? byId(s, f.face) : undefined; return c ? <Face of={c} size={30} /> : null; };
const ago = (n: number): string => (n < 3 ? 'now' : clock(n));

/** What matters most comes first, and of the gate only how it is now. */
const FIRST = ['insight', 'chord', 'room', 'station', 'crew', 'opening'];
const sorted = (list: News[]): News[] => { const gate = list.findLast(l => l.kind === 'opening'); return list.filter(l => l.kind !== 'opening' || l === gate).sort((a, b) => FIRST.indexOf(a.kind) - FIRST.indexOf(b.kind)); };
/** After a break: what the labs, the builders and the medics did without us. */
export function Back() {
  const b = ui.back; if (!b) return null; const list = sorted(b.lines), done = (): void => set({ back: null, speed: 1 });
  return <section class="morning back" role="dialog" aria-label="While you were away"><header><small>Away for {span(b.seconds)}</small><h2>While you were gone</h2></header><p class="story">{b.worked ? `The base worked ahead for ${span(b.worked)}, and then waited for you.` : 'The base worked on.'} Nobody came through the gate, and nothing ran out.</p><Changes list={list.slice(0, 9)} />{list.length > 9 && <p class="hint">and {list.length - 9} more</p>}<Button kind="gold" wide hot="Enter" icon="play" onClick={done}>Let the clock run</Button></section>;
}
/** The same game is open twice, and the other one is further. */
export function Elsewhere() {
  if (!ui.elsewhere) return null; return <section class="morning back" role="alertdialog" aria-label="This game went on in another tab"><header><small>Two tabs, one game</small><h2>It went on elsewhere</h2></header><p class="story">This game has been played further in another tab. Nothing has been written over it.</p><div class="two"><Button kind="gold" hot="Enter" onClick={() => { forget(); loadFrom('auto'); }}>Open the newer one</Button><Button onClick={goOnHere}>Go on with this one</Button></div></section>;
}
/** Large and quiet, in the middle: the game is standing still. */
export const Paused = () => (still() === 'paused' && !ui.panel && !ui.land && ui.world < 0 ? <button type="button" class="stopped" onClick={togglePause}><Icon name="play" size={20} /> Paused <Key k="Space" /></button> : null);
