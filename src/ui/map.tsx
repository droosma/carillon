// The star map and everything round its edge: what we have, what is asked of us, who is free, and where to go next.
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import * as THREE from 'three';
import { BAL } from '../content/balance.ts';
import { BIOMES, FEATURES } from '../content/biomes.ts';
import { EARS, NUMBERS, type NumberId } from '../content/numbers.ts';
import { KITS, RELICS } from '../content/gear.ts';
import { SCENES } from '../content/index.ts';
import { callOf } from '../core/calls.ts';
import { MINORS, POWERS } from '../content/powers.ts';
import { LASTING } from '../content/story.ts';
import { TOPICS } from '../content/topics.ts';
import { sound } from '../audio/sound.ts';
import { SEASONS } from '../content/voices.ts';
import { WORKS } from '../content/works.ts';
import { advise, bringsText, HUSHABLE, NOTHING, numberShown, running, shown, unmet, type Target } from '../core/adviser.ts';
import { bladeBack, bladeOut } from '../core/blade.ts';
import { asks, bestPlanet, echoOf, hazardOf, launchReply, suggest, suggestKits, targets, teamChance, tripCost, tripTime } from '../core/field.ts';
import { ideas, job, landIncome, TILES, working, type Idea } from '../core/ground.ts';
import { neighbours } from '../core/hex.ts';
import { living } from '../core/life.ts';
import { lightYears, placeOf, withheld } from '../core/map.ts';
import { byId, kitSlots, teamCap } from '../core/people.ts';
import { ledger, opinion, powerIds, stance } from '../core/powers.ts';
import { outerOpen, stationCost, stationReply, topicCost } from '../core/station.ts';
import { episode } from '../core/story.ts';
import { fill, list, signed } from '../core/text.ts';
import { clock, now, span, weeks } from '../core/time.ts';
import { signalTime, topicTime } from '../core/labour.ts';
import type { Approach, Crew, GameState, KitId, LastingId, Planet, PowerId, Res, StationEvent, World } from '../core/types.ts';
import { echoDrift, incomeLines, incomeOf, mandateDrift } from '../core/week.ts';
import { globeOf, spot } from '../view/galaxy.ts';
import { addressCost, addressOf, addressPoints, signals } from '../core/address.ts';
import { callerAt, openChoice, PurposeBox, PurposeName, somebodyAt, wayHouses } from './purpose.tsx';
import { resident, undecided } from '../core/purpose.ts';
import { PURPOSES } from '../content/purposes.ts';
import { FOES } from '../content/foes.ts';
import { AddressBox, door as toSignal } from './address.tsx';
import { Signs } from './signs.tsx';
import { Clock, door as toPlace, GoOn, Left, Openings } from './clock.tsx';
import { Icon } from './icons.tsx';
import { Ears, explain, heard } from './numbers.tsx';
import { Trainee } from './training.tsx';
import { hallSlot, trainees } from '../core/training.ts';
import { away, Bar, Button, Count, Crest, cx, Danger, Dots, Face, Health, hideTip, Mask, ResTag, roleName, SKILL_NAME, Strain, Sum, tip } from './parts.tsx';
import { globePicture } from './pictures.ts';
import { act, explaining, game, set, toast, ui, undo, undoName, type Panel, type Plan } from './session.ts';
import { lookAt, theatre } from './stage.ts';

/** "a depot", "an embassy". */
export const an = (name: string): string => `${/^[aeiou]/i.test(name) ? 'An' : 'A'} ${name.toLowerCase()}`;
// ---- where to go -----------------------------------------------------------------------------------------------------
const free = (s: GameState, id: string): boolean => byId(s, id)?.state === 'ready';
function draft(s: GameState, w: World, planet: number, old: Plan | null): Plan {
  const p = placeOf(w, planet), kept = old?.world === w.i ? old.team.filter(id => free(s, id)) : [], team = kept.length ? kept : suggest(s, p).map(c => c.id), approach: Approach = !shown(s, 'approach') ? 'quiet' : old?.approach ?? 'standard';
  return { world: w.i, planet, team, approach, kits: old?.world === w.i && old.kits.length ? old.kits : suggestKits(s, p, team.map(id => byId(s, id)!), approach) };
}
/** Open the panel of a system, already filled in. */
export function openWorld(i: number, planet = -1): void {
  const s = game(), w = s.worlds[i]; hideTip(); if (w.kind === 'home') { if (shown(s, 'station')) openPanel('station'); else toast('Carillon Base. Nine hundred metres of rock, and us.'); return; }
  const k = planet >= 0 && w.know >= 2 ? planet : bestPlanet(s, w); set({ world: i, panel: null, land: null, plan: w.know >= 2 ? draft(s, w, k, ui.plan) : null }); lookAt(i);
}
/** Filled in by the planet screen: go down and look at the ground. */
export const door: { down: (world: number, planet: number) => void } = { down: () => {} };
toSignal.show = i => openWorld(i); toPlace.go = t => go(t);
export function openPanel(p: Panel | null, more: Partial<typeof ui> = {}): void { hideTip(); sound.page(); set({ panel: ui.panel === p && !Object.keys(more).length ? null : p, world: -1, plan: null, slot: null, train: null, ...more }); }
export function back(): void { hideTip(); if (ui.panel) set({ panel: null, slot: null, train: null }); else if (ui.world >= 0) set({ world: -1, plan: null }); }
/** The next place worth going to, or the one before it. */
export function nextWorld(step: number): void { const s = game(), list = s.worlds.filter(w => targets(s, w).length).sort((a, b) => (a.site ? 0 : 1) - (b.site ? 0 : 1) || a.ring - b.ring || a.i - b.i); if (!list.length) return; const at = list.findIndex(w => w.i === ui.world); openWorld(list[(at + step + list.length) % list.length].i); }
export function go(t: Target): void {
  switch (t.to) { case 'world': return openWorld(t.world, t.planet); case 'way_station': return openWorld(t.world); case 'purpose': return undecided(game().worlds[t.world]) ? openChoice(t.world) : openWorld(t.world); case 'ground': { const w = game().worlds[t.world], planet = w.planets[t.planet]?.seen ? t.planet : w.planets.findIndex(p => p.seen); return planet < 0 ? openWorld(t.world) : set({ land: { world: t.world, planet, at: t.at, pick: t.work }, world: -1, plan: null, panel: null }); } case 'station': return openPanel('station'); case 'slot': return openPanel('station', { slot: t.slot }); case 'train': { const slot = hallSlot(game()); return slot < 0 ? openPanel('crew', { person: t.crew }) : openPanel('station', { train: t.crew, slot }); } case 'research': return openPanel('research'); case 'threads': case 'endings': return openPanel('questions'); case 'crew': return openPanel('crew'); case 'person': return openPanel('crew', { person: t.crew }); case 'power': return openPanel('envoys', { power: t.power }); case 'card': act({ do: 'open_card', card: t.card }); return; case 'gate': case 'clock': { const box = document.querySelector(t.to === 'gate' ? '.openings' : '.endweek'); box?.classList.remove('look'); requestAnimationFrame(() => box?.classList.add('look')); } }
}
export function putPlan(part: Partial<Plan>): void { const p = ui.plan; if (p) set({ plan: { ...p, ...part, own: true } }); }
export function choosePlanet(planet: number): void { const s = game(), p = ui.plan; if (p) set({ plan: draft(s, s.worlds[p.world], planet, p) }); }
export function toggleSeat(id: string): void {
  const s = game(), p = ui.plan; if (!p) return openPanel('crew', { person: id }); const c = byId(s, id)!; if (p.team.includes(id)) return putPlan({ team: p.team.filter(k => k !== id) }); if (c.state !== 'ready') return toast(`${c.short} ${c.state === 'posted' ? '' : 'is '}${away(c, s.worlds) || 'not free'}.`, 'bad');
  putPlan({ team: p.team.length < teamCap(s) ? [...p.team, id] : [...p.team.slice(0, -1), id] });
}
export function launch(): void { const p = ui.plan; if (!p) return; act({ do: 'launch', world: p.world, planet: p.planet, team: p.team, approach: p.approach, kits: p.kits }); }

// ---- top -------------------------------------------------------------------------------------------------------------
function Store({ s, res }: { s: GameState; res: Res }) {
  const n = incomeOf(s, res), topic = res === 'insight' && s.study.current ? s.study.current : null, { name, text } = NUMBERS[res];
  return <button type="button" class={cx('store', res, unmet(s, res) && 'unmet', explaining() === res && 'lit')} onAnimationEnd={e => { if (e.target === e.currentTarget) heard(res); }} {...tip(() => <Sum title={name} lines={incomeLines(s, res)} total={n} unit=" a week" note={topic ? `${text} Now: ${TOPICS[topic].name}, ${Math.floor(s.study.points[topic] ?? 0)} of ${topicCost(topic)}, done in ${span(topicTime(s, topic))}.` : `${text} It comes in bit by bit, all week.`} />)} onClick={() => explain(res)}>
    <Icon name={res} size={19} /><span><span><Count v={topic ? Math.floor(s.study.points[topic] ?? 0) : s.res[res]} />{topic && <small>/{topicCost(topic)}</small>}</span>{n !== 0 && <i class={n < 0 ? 'bad' : ''}>{signed(n)} a week</i>}</span><span class="sr">{name}</span></button>;
}
function Gauge({ s, id, v, drift, tone, marks, children }: { s: GameState; id: NumberId; v: number; drift: number; tone: string; marks?: number[]; children?: preact.ComponentChildren }) {
  const { name, icon, text, more } = NUMBERS[id];
  return <button type="button" class={cx('gauge', tone, unmet(s, id) && 'unmet', explaining() === id && 'lit')} {...tip(() => <div class="sum"><b>{name}</b><small>{text}{more && ` ${more}`}</small>{children}</div>)} onClick={() => explain(id)}><Icon name={icon} size={19} /><span><em>{name}</em><Count v={v} /></span><Bar v={v} tone={tone} marks={marks} label={name} />{drift !== 0 && <i>{signed(drift)} a week</i>}</button>;
}
export function Top({ s }: { s: GameState }) {
  const lasting = (Object.keys(s.lasting) as LastingId[]).filter(k => s.lasting[k] !== undefined && LASTING[k]), tab = (p: Panel, icon: string, name: string, hot: string, on: boolean, n = 0) => on && <Button kind="quiet" icon={icon} hot={hot} label={name} on={ui.panel === p} class={cx('tab', n > 0 && 'new')} onClick={() => openPanel(p)}>{name}</Button>;
  return <header class="top">
    <Clock s={s} />
    {!ui.panel && !ui.land && <Openings s={s} />}
    <div class="stores">{(['supply', 'insight', 'influence', 'bellmetal'] as Res[]).filter(r => numberShown(s, r)).map(r => <Store key={r} s={s} res={r} />)}</div>
    {numberShown(s, 'mandate') && <Gauge s={s} id="mandate" v={s.mandate} drift={mandateDrift(s)} tone={s.mandate <= 25 ? 'red' : 'green'} />}
    {numberShown(s, 'echo') && <Gauge s={s} id="echo" v={s.echo} drift={echoDrift(s)} tone={s.echo >= 45 ? 'red' : s.echo >= BAL.raid.from ? 'amber' : 'bronze'} marks={EARS.map(e => e[0])}><Ears echo={s.echo} /></Gauge>}
    {numberShown(s, 'wall') && <Gauge s={s} id="wall" v={s.wall} drift={0} tone={s.wall <= 35 ? 'red' : 'stone'} />}
    {lasting.length > 0 && <div class="lasting">{lasting.map(k => <span key={k} class={LASTING[k].good ? 'good' : 'bad'} tabIndex={0} {...tip(() => <div class="sum"><b>{LASTING[k].name}</b><small>{LASTING[k].text}{k === 'promise' && `: ${s.flags.promise_echo}, weighed every Monday`}{s.lasting[k]! > 0 ? `. ${span(s.lasting[k]! - now(s))} more.` : '.'}</small></div>)}>{LASTING[k].name}{s.lasting[k]! > 0 && <i>{clock(s.lasting[k]! - now(s))}</i>}</span>)}</div>}
    <nav>{tab('station', 'station', 'Base', 's', shown(s, 'station'))}{tab('crew', 'crew', 'Crew', 'c', shown(s, 'crew'), s.crew.filter(c => c.choose.length).length)}{tab('research', 'research', 'Research', 'r', shown(s, 'research') || s.week > 1, (s.study.current || !shown(s, 'research')) && (s.computer.list.length || !signals(s).length || !running(s)) ? 0 : 1)}{tab('envoys', 'envoys', 'Envoys', 'v', shown(s, 'envoys'))}{tab('questions', 'questions', 'Questions', 't', shown(s, 'threads'))}<Button kind="quiet" icon="help" hot="h" label="Names and keys" class="tab short" on={ui.panel === 'help'} onClick={() => openPanel('help')} /><Button kind="quiet" icon="menu" label="Menu" class="tab short" on={ui.panel === 'menu'} onClick={() => openPanel('menu')} /></nav>
  </header>;
}

/** Way stations where nobody is building anything, with the best thing they could do that we can pay for. */
let idleKey = '', idleList: { w: World; i: Idea }[] = [];
function idle(s: GameState): { w: World; i: Idea }[] {
  const ours = s.worlds.filter(w => working(w)), key = `${s.seed}|${s.week}|${s.res.supply}|${s.study.done.length}|${ours.map(w => `${w.i}:${w.planets.map(p => p.known + '.' + p.works.map(b => `${b.at}${b.left > 0 ? '+' : '.'}`).join('')).join()}`).join()}`; if (key === idleKey) return idleList;
  idleKey = key; idleList = ours.flatMap(w => { const i = job(w) ? undefined : ideas(s, w).find(k => k.cost <= s.res.supply); return i ? [{ w, i }] : []; }).sort((a, b) => b.i.worth - a.i.worth); return idleList;
}
// ---- left: what is asked of us -------------------------------------------------------------------------------------------
export function Asked({ s }: { s: GameState }) {
  const t = s.threads.map(k => ({ k, e: episode(k.id) })).filter(o => o.e), hands = idle(s), grown = s.worlds.filter(undecided), free = s.computer.list.length || (s.stats.trips < 1 && s.week < 2) || !running(s) ? [] : signals(s), rows = [
    ...s.cards.map(c => { const e = SCENES[c.scene] as StationEvent, left = c.until ? c.until - now(s) : 0, w = s.worlds[c.world], call = !!callOf(c.scene), say = (t: string): string => fill(t, call ? { host: resident(s, w) } : {}, placeOf(w, c.planet)); return { key: `c${c.id}`, icon: 'card', face: e.face ?? '', ...(call ? { of: callerAt(s, w) } : {}), title: e.title, line: call ? `${w.name} is calling. ${say(e.line)}` : e.line, when: left > 0 ? clock(left) : '', hot: left > 0 && left <= BAL.clock.soon * 2, open: () => act({ do: 'open_card', card: c.id }), about: e.ignored ? `If nobody answers: ${call ? say(e.ignored.text) : e.ignored.text}` : '' }; }),
    ...(s.coming ? [{ key: 'coming', icon: 'raid', face: '', title: `${FOES[s.coming.foe].name}, at our gate`, line: 'Heard by our listening post.', when: clock(s.coming.at - now(s)), hot: true, open: () => openPanel('station'), about: '' }] : []),
    ...grown.slice(0, 1).map(w => ({ key: 'grown', icon: 'way', face: '', of: somebodyAt(w), can: true, title: grown.length > 1 ? `${grown.length} outposts can become something` : `Our outpost on ${w.name} can become something`, line: grown.length > 1 ? `Somebody on ${w.name} asks for a word with you.` : 'Somebody there asks for a word with you.', when: '', hot: false, open: () => openChoice(w.i), about: '' })),
    ...free.slice(0, 1).map(w => ({ key: 'computer', icon: 'chord', face: '', title: 'The address computer is idle', line: `${free.length} ${free.length === 1 ? 'signal' : 'signals'} without an address. The nearest takes ${Math.ceil(addressCost(s, w) - addressPoints(s, w))} Research, about ${span(signalTime(s, w))}.`, when: '', hot: false, open: () => openWorld(w.i), about: 'Research turns a signal into an address, and an address into somewhere to go.' })),
    ...hands.slice(0, 1).map(({ w, i }) => ({ key: 'idle', icon: 'craft', face: '', title: hands.length > 1 ? `${hands.length} outposts have nothing to build` : `Nothing under construction on ${w.planets[i.planet].name}`, line: `${an(WORKS[i.id].name)} there would bring ${bringsText(i.id, i.adds)}, for ${i.cost} Supply.`, when: '', hot: false, open: () => set({ land: { world: w.i, planet: i.planet, at: i.at, pick: i.id }, world: -1, plan: null, panel: null }), about: 'Every outpost can build one thing at a time on the planets round its star.' })),
    ...s.relics.filter(r => r.state === 'new').map(r => ({ key: `r${r.id}`, icon: 'relic', face: '', title: RELICS[r.id].name, line: 'Analyse it, keep it, or give it back.', when: '', hot: false, open: () => openPanel('research'), about: '' })),
    ...s.crew.filter(c => c.choose.length && c.state !== 'dead').map(c => ({ key: `p${c.id}`, icon: 'level', face: '', title: `${c.short} has earned something`, line: 'Two ways to be better at it.', when: '', hot: false, open: () => openPanel('crew', { person: c.id }), about: '' })),
  ];
  return <aside class="asked" aria-label="What is asked of us">
    {t.length ? t.slice(0, 2).map(({ k, e }) => <button type="button" key={k.id} class="question" onClick={() => openWorld(k.world)}><Icon name="story" size={17} /><span><b>{e!.title}</b>{e!.hook}<em>{s.worlds[k.world].planets[s.worlds[k.world].siteOn]?.name}{e!.expires ? `, ${clock(k.since + weeks(e!.expires) - now(s))} left` : ''}</em></span></button>) : shown(s, 'mandate') && <p class="season">{SEASONS[s.season].question}</p>}
    {rows.slice(0, 5).map((r, i) => <button type="button" key={r.key} class={cx('card', r.hot && 'tonight', 'can' in r && 'can-become')} data-hot={i === 0 ? 'm' : undefined} {...(r.about ? tip(() => <p class="why">{r.about}</p>) : {})} onClick={r.open}>{'of' in r && r.of ? <Face of={r.of} size={40} /> : r.face ? <Mask id={r.face} size={40} /> : <Icon name={r.icon} size={20} />}<span><b>{r.title}</b>{r.line}{r.when && <em>{r.when}</em>}</span></button>)}
    {rows.length > 5 && <p class="more">and {rows.length - 5} more</p>}
  </aside>;
}

// ---- right: who is out there ---------------------------------------------------------------------------------------------
const STANCE = { hostile: 'Hostile', wary: 'Wary', neutral: 'Undecided', friendly: 'Friendly', allied: 'Close friends' };
export function Seals({ s }: { s: GameState }) {
  const met = powerIds.filter(p => s.powers[p].met); if (!met.length) return null;
  return <aside class="seals" aria-label="The powers">{met.map((p: PowerId) => { const o = opinion(s, p); return <button type="button" key={p} class={stance(s, p)} aria-label={`${POWERS[p].name}, ${STANCE[stance(s, p)]}, ${signed(o)}`} onClick={() => openPanel('envoys', { power: p })} {...tip(() => <Sum title={`${POWERS[p].name}: ${STANCE[stance(s, p)].toLowerCase()}`} lines={ledger(s, p).slice(0, 7)} total={o} note={`They want ${POWERS[p].wants}.`} />)}><Crest id={p} size={34} /><i>{signed(o)}</i></button>; })}</aside>;
}

// ---- bottom: who is free, and what now -------------------------------------------------------------------------------------
/** Put on the button of the line about the first life, so that it counts from when it can be read. */
const told = (el: HTMLElement | null): void => { if (el && game().flags.met_life === undefined) act({ do: 'life_told' }); };
export function Strip({ s }: { s: GameState }) {
  const list = s.crew.filter(c => c.state !== 'dead'), order = { ready: 0, resting: 1, hurt: 2, training: 2, posted: 3, away: 3, held: 4, missing: 5, dead: 6 }, a = advise(s, ui.quiet), undoable = undoName();
  return <footer class="strip">
    <div class={cx('advice', explaining() && 'waits')}><Mask id="griet" size={38} /><button type="button" class="say" ref={a.rule === 29 && !explaining() && !ui.back && !ui.elsewhere ? told : undefined} onClick={() => go(a.target)}>{a.text}</button>{HUSHABLE.has(a.rule) && <button type="button" class="hush" aria-label="Not now" onClick={() => set({ quiet: { ...ui.quiet, [a.rule]: s.week - 1 } })}><Icon name="close" size={13} /></button>}</div>
    {shown(s, 'crew') || ui.plan ? <div class="crew" role="group" aria-label="Crew">{[...list].sort((x, y) => order[x.state] - order[y.state]).map(c => <Mate key={c.id} c={c} />)}</div> : <span />}
    <div class="endweek">
      {undoable && <Button kind="quiet" icon="undo" hot="u" label={`Take back ${undoable}`} onClick={undo} tip={() => <p class="why">Take back {undoable}</p>} />}
      <GoOn s={s} look={NOTHING.has(a.rule)} />
    </div>
  </footer>;
}
function Mate({ c }: { c: Crew }) {
  const seat = ui.plan ? ui.plan.team.indexOf(c.id) : -1, why = away(c, game().worlds);
  return <button type="button" class={cx('mate', c.state, seat >= 0 && 'in', c.choose.length > 0 && 'up')} aria-pressed={ui.plan ? seat >= 0 : undefined} aria-label={`${c.name}, ${roleName(c)}${why ? `, ${why}` : ''}`} onClick={() => toggleSeat(c.id)} onContextMenu={e => { e.preventDefault(); openPanel('crew', { person: c.id }); }} {...tip(() => <CrewTip c={c} />)}><Face of={c} size={50} /><b>{c.short}</b><span class="row"><Icon name={c.role} size={13} /><Health of={c} /><Strain of={c} /></span>{why && c.state !== 'ready' && <em>{why}</em>}{c.choose.length > 0 && <Icon name="level" size={15} class="promo" />}</button>;
}
export function CrewTip({ c }: { c: Crew }) { return <div class="sum"><b>{c.name}</b><small>{roleName(c)}, level {c.level}, from {c.from}</small>{(Object.keys(SKILL_NAME) as (keyof typeof SKILL_NAME)[]).map(k => <p key={k}><span>{SKILL_NAME[k]}</span><i>{c.skill[k]}</i></p>)}<small>{c.bio}</small></div>; }

// ---- names in the picture ----------------------------------------------------------------------------------------------------
const brokenFor = (s: GameState, w: World, planet: number): string => `The call blade there is broken, for another ${span(bladeBack(s, w, planet))}.`;
/** On the map it stands once for the whole system, however many of its planets have a broken blade. The tags let the pointer through, so the words show while the system is pointed at or open. */
function brokenOn(s: GameState, w: World): string { const names = w.planets.filter((_, k) => bladeOut(s, w, k)).map(p => p.name); return names.length ? `Call blade broken on ${list(names)}` : ''; }
const counted = (n: number, one: string): string => `${n || 'No'} ${one}${n === 1 ? '' : 's'}`;
/** What waits at the base: "3 rooms, 3 places free". */
function waiting(s: GameState): string { const built = s.rooms.filter(Boolean).length, open = outerOpen(s) ? s.rooms.length : 6; return `${counted(built, 'room')}, ${counted(open - built, 'place').toLowerCase()} free`; }
function Tag({ s, w }: { s: GameState; w: World }) {
  const ref = useRef<HTMLDivElement>(null); useLayoutEffect(() => { const at = spot(w.q, w.r).add(new THREE.Vector3(0, -0.1, 0.66)); theatre.labels.set(w.i, { el: ref.current!, at, far: 9.5 }); return () => { theatre.labels.delete(w.i); }; }, [w.i]);
  const calc = s.computer.list.indexOf(w.i), on = ui.world === w.i || ui.hover === w.i || ui.leap?.world === w.i, home = w.kind === 'home', base = home && on && shown(s, 'station'), left = w.planets.filter((p, k) => p.left > 0 && (k === 0 || w.know === 3)).length, danger = !home && w.know >= 2 && !w.silent, broken = danger ? brokenOn(s, w) : '';
  return <div class={cx('tag', `k${w.know}`, on && 'on', w.silent && 'silent', w.know === 2 && 'fresh')} ref={ref}><b>{base ? 'Base' : w.know >= 2 ? w.name : w.silent ? '' : on || calc >= 0 || w.coda ? (w.coda ? 'Beyond the rim' : 'Unknown signal') : ''}</b>{base && <em>{waiting(s)}</em>}{w.know === 1 && !w.silent && (calc >= 0 || (on && addressPoints(s, w) > 0)) && <span class="calc"><Icon name="chord" size={13} /><Bar v={addressPoints(s, w)} of={addressCost(s, w)} tone="beam" />{calc === 0 ? clock(signalTime(s, w)) : calc > 0 ? 'in line' : ''}</span>}{danger && <span><Danger tier={w.tier} />{w.know === 3 && w.planets.map((p, k) => <i key={k} class={cx('orb', p.left > 0 && 'left')} />)}{w.site && <Icon name="story" size={14} class="site" />}{w.rescue && <Icon name="rescue" size={14} class="sos" />}{w.minor && <Icon name="hand" size={14} class={s.minors[w.minor].friend ? 'friend' : ''} />}{w.feature === 'great_bell' && <Icon name="bell" size={14} class="bell" />}{w.station === 1 && <Icon name="way" size={14} class="way" />}{broken && <Icon name="blade" size={14} class="broken" label={broken} />}{working(w) && (['supply', 'insight', 'influence', 'bellmetal'] as Res[]).map(r => ({ r, n: landIncome(w, r) + (w.yield[r] ?? 0) })).filter(o => o.n > 0).map(o => <span key={o.r} class={`res ${o.r} mini`}><Icon name={o.r} size={13} />{o.n % 1 ? o.n.toFixed(1) : o.n}</span>)}{job(w) && <Icon name="craft" size={13} class="busy" />}{!left && !w.site && !w.rescue && w.know === 3 && <em>done</em>}</span>}{w.purpose && !w.silent && <em class={cx('purpose', `p-${w.purpose.id}`, !working(w) && 'off')}><PurposeName id={w.purpose.id} size={13} /></em>}{on && broken && <em class="broken">{broken}</em>}</div>;
}
/** While a system is close by, its planets have names too. */
function PlanetTags({ s, w }: { s: GameState; w: World }) {
  const box = useRef<HTMLDivElement>(null); useEffect(() => { const list = w.planets.map((_, k) => ({ el: box.current!.children[k] as HTMLElement, at: new THREE.Vector3(), far: 4.6 })); list.forEach((l, k) => theatre.labels.set(1000 + k, l)); theatre.onFrame = () => list.forEach((l, k) => { l.at.copy(theatre.map.centre(w.i, k)); l.at.y -= theatre.map.sizeOf(w.i, k) * 1.35; }); return () => { theatre.onFrame = () => {}; list.forEach((_, k) => theatre.labels.delete(1000 + k)); }; }, [w.i]);
  return <div ref={box}>{w.planets.map((p, k) => <div key={k} class={cx('tag orbiter', ui.plan?.planet === k && 'on')}><b>{w.know === 3 || k === 0 ? p.name : ''}</b>{bladeOut(s, w, k) && <span><Icon name="blade" size={14} class="broken" label={brokenFor(s, w, k)} /></span>}</div>)}</div>;
}
export function Tags({ s }: { s: GameState }) { const w = ui.world >= 0 ? s.worlds[ui.world] : null; return <div class="tags" aria-hidden="true">{s.worlds.filter(k => k.kind !== 'void' && k.know >= 1).map(k => <Tag key={k.i} s={s} w={k} />)}{w && w.know >= 2 && w.kind === 'world' && <PlanetTags key={w.i} s={s} w={w} />}</div>; }

/** Said before a team is sent to a gate that will stay shut behind them. */
export function bladeWarning(s: GameState, w: World, planet: number) { return bladeOut(s, w, planet) && <p class="hint late"><Icon name="opening" size={15} /> {brokenFor(s, w, planet)} The way home costs a gate window, a repair, or time.</p>; }

// ---- one system: its planets, and the plan ---------------------------------------------------------------------------------------
/** What waits down there. */
export const surfaceLine = (p: Planet): string => {
  const done = p.works.filter(b => b.left <= 0).length, going = p.works.length - done;
  return `Surface: ${p.known} of ${TILES} surveyed, ${done ? `${done} built` : going ? '' : 'nothing built'}${done && going ? ', ' : ''}${going ? `${going} being built` : ''}`;
};
export const unstudied = (s: GameState, w: World, planet: number): boolean => living(w, planet).length > 0 && !s.life[w.planets[planet].biome] && !w.planets[planet].works.some(k => k.id === 'field_lab');
/** How far away it is. A gate does not care, but people do. */
const FAR = (w: World): string => `${lightYears(w)} light-years from Earth`;
function Holder({ s, w }: { s: GameState; w: World }) { if (w.owner && w.owner !== 'earth' && (s.powers[w.owner].met || w.know === 3)) return <span class="holder"><Crest id={w.owner} size={20} /> {POWERS[w.owner].name}</span>; if (w.station) return <span class="holder">{w.purpose ? <><PurposeName id={w.purpose.id} size={16} /></> : <><Icon name="way" size={16} /> Our outpost</>}</span>; if (w.building) return <span class="holder"><Icon name="way" size={16} /> Outpost in {clock(w.building)}</span>; return null; }
export function SystemPanel({ s }: { s: GameState }) {
  const w = s.worlds[ui.world]; if (!w) return null; const close = () => back();
  if (w.know < 2 || w.silent || !ui.plan) return <section class="system slim" aria-label="A system"><header><div><h2>{w.know >= 2 ? w.name : w.coda ? 'Beyond the rim' : 'Unknown signal'}</h2><p>{FAR(w)}</p></div><Button kind="quiet" icon="close" hot="Escape" label="Close" onClick={close} /></header><p class="story">{w.silent ? 'Nothing answers there any more. The last thing anybody saw was the lights, still on.' : withheld(s, w) ? 'This gate answers to nobody. Its address has been taken out of every record we have seen, and somebody went to great trouble over that.' : w.coda ? 'This one does not come from our galaxy. Its address has an eighth symbol, and no gate has sent that one in longer than anybody can say. The computer can work it out, but it will take everything we have.': 'A gate is running there. We can hear it, but it answers only to its own address: where it is, and when. The light we have of it is old, and the star has moved on.'}</p><AddressBox s={s} w={w} />{w.silent && <PurposeBox s={s} w={w} />}{!w.silent && !withheld(s, w) && <p class="hint">Nearby: {neighbours(w.i).map(n => s.worlds[n]).filter(n => n.know >= 2 && n.kind !== 'void').map(n => n.name).join(', ') || 'nothing we know yet'}.</p>}</section>;
  const plan = ui.plan, p = placeOf(w, plan.planet), team = plan.team.map(id => byId(s, id)!).filter(Boolean), cap = teamCap(s), ok = launchReply(s, p, team, plan.kits, plan.approach), open = targets(s, w), need = asks(s, p, team, plan.approach, plan.kits).filter(a => a.dots > 0).sort((a, b) => b.share - a.share), chance = team.length ? teamChance(s, p, team, plan.approach, plan.kits) : 0, slots = kitSlots(s), story = w.site && w.siteOn === p.planet ? episode(w.site) : null, going = open.some(o => o.planet === p.planet);
  return <section class="system" aria-label={w.name}>
    <header><div><h2>{w.name}</h2><p>{FAR(w)} <Danger tier={w.tier} /> <Holder s={s} w={w} /></p></div><Button kind="quiet" icon="close" hot="Escape" label="Close" onClick={close} /></header>
    <div class="planets" role="tablist" aria-label="Planets">{w.planets.map((k, n) => { const locked = n > 0 && w.know < 3 && !open.some(o => o.planet === n), src = globePicture(globeOf(k), w.look * 7 + n * 131), broken = bladeOut(s, w, n) && brokenFor(s, w, n); return <button type="button" role="tab" key={n} aria-selected={n === p.planet} aria-disabled={locked || undefined} class={cx('planet', n === p.planet && 'on', locked && 'locked', k.left <= 0 && 'spent')} onClick={() => (locked ? toast(`The transit gate there only answers from ${w.name}. A team has to go there first.`) : choosePlanet(n))} {...tip(() => <><p class="why">{locked ? `Its transit gate only answers from ${w.name}. A team has to go there first.` : BIOMES[k.biome].text}</p>{broken && <p class="why">{broken}</p>}</>)}>{src ? <img src={src} alt="" draggable={false} /> : <Icon name="chord" size={26} />}<b>{locked ? 'Out of reach' : k.name}</b><small>{locked ? <Icon name="lock" size={13} /> : BIOMES[k.biome].name}</small>{n === 0 && <Icon name="opening" size={14} class="gate" label="The gate is here" />}{broken && <Icon name="blade" size={15} class="broken" label={broken} />}</button>; })}</div>
    <div class="about">{story ? <p class="story call"><Icon name="story" size={17} /> {story.hook}</p> : p.rescue ? <p class="story call"><Icon name="rescue" size={17} /> {w.rescue!.crew.map(id => byId(s, id)?.short).join(' and ')} {w.rescue!.crew.length > 1 ? 'are' : 'is'} still there. Air for <Left s={w.rescue!.left} />.</p> : <p class="story">{p.minor && s.minors[p.minor].met ? MINORS[p.minor].text : p.feature && p.seen ? FEATURES[p.feature].text : hazardOf(p)}</p>}{unstudied(s, w, p.planet) && <p class="hint alive"><Icon name="scout" size={15} /> Something lives here that nobody has studied.</p>}{w.planets[p.planet].last && <p class="hint">{w.planets[p.planet].last}</p>}{p.minor && s.minors[p.minor].met && !s.minors[p.minor].friend && <p class="hint">They ask for: {MINORS[p.minor].asks}</p>}</div>
    {p.seen && <Button wide icon="down" hot="g" class="ground" onClick={() => door.down(w.i, p.planet)}>{surfaceLine(w.planets[p.planet])}</Button>}
    {going ? <>
      <h3>What it asks</h3>
      <div class="asks">{need.map(a => { const lead = team.find(c => c.id === a.lead); return <div key={a.skill}><Icon name={a.skill} size={18} /><span>{SKILL_NAME[a.skill]}</span><Dots n={a.dots} of={3} />{lead ? <><Face of={lead} size={24} /><b class={a.chance >= 65 ? 'good' : a.chance < 45 ? 'bad' : ''}>{a.chance}%</b></> : <b>\u2013</b>}</div>; })}</div>
      <h3>Who goes <Button kind="quiet" hot="a" class="small" onClick={() => putPlan({ team: suggest(s, p).map(c => c.id) })}>Best team</Button></h3>
      <div class="seats">{Array.from({ length: cap }, (_, i) => { const c = team[i]; return c ? <button type="button" key={i} class="seat" onClick={() => toggleSeat(c.id)} aria-label={`${c.name}. Leave at home`} {...tip(() => <CrewTip c={c} />)}><Face of={c} size={54} /><b>{c.short}</b><span class="row"><Icon name={c.role} size={13} /><Health of={c} /></span></button> : <span key={i} class="seat empty"><Icon name="plus" size={18} /><small>pick below</small></span>; })}</div>
      {trainees(s).length > 0 && <div class="tr-list" aria-label="In training"><h3>In training</h3>{trainees(s).map(c => <Trainee key={c.id} s={s} c={c} />)}</div>}
      {shown(s, 'approach') && <div class="approach" role="radiogroup" aria-label="How">{(['quiet', 'standard', 'bold'] as Approach[]).filter(a => a !== 'bold' || shown(s, 'bold')).map(a => <button type="button" role="radio" key={a} aria-checked={plan.approach === a} class={cx(plan.approach === a && 'on')} onClick={() => putPlan({ approach: a })} {...tip(() => <div class="sum"><b>{BAL.approach[a].name}</b><small>{BAL.approach[a].text} Each one deeper is worth more, and more dangerous. You can always pull out sooner. At home every situation takes {span(BAL.clock.situation)}, however long you think about it.</small></div>)}><Icon name={a} size={18} /><b>{BAL.approach[a].name}</b><small>{BAL.approach[a].stages} deep, {clock(tripTime(a))}, Echo {signed(echoOf(s, a, Math.max(1, team.length)))}</small></button>)}</div>}
      {slots > 0 && shown(s, 'kits') && <div class="kits">{Array.from({ length: slots }, (_, i) => <KitSlot key={i} s={s} plan={plan} i={i} />)}</div>}
      <div class="launch">{late(s, plan.approach) && <p class="hint late"><Icon name="clock" size={15} /> {late(s, plan.approach)}</p>}{bladeWarning(s, w, p.planet)}<div><span {...tip(() => <p class="why">The chance that an ordinary situation there goes well, with this team.</p>)}>Usual chance <b class={chance >= 65 ? 'good' : chance < 45 ? 'bad' : ''}>{chance}%</b></span><span>Costs <ResTag res="supply" n={tripCost(s, p, Math.max(1, team.length), plan.approach)} /></span></div><Button kind="gold" wide icon="opening" hot="Enter" class="sends" no={ok.ok ? undefined : ok.why} onClick={launch}><span>Open the gate<Signs list={addressOf(s, w)} size={17} label="It sends" /></span></Button></div>
    </> : <p class="hint">Nothing new to find on {p.name}.</p>}
    <Way s={s} w={w} plan={plan} />{going && wayHouses(s, w).length > 0 && s.stats.trips + 1 >= BAL.trip.onFrom && <p class="hint"><Icon name="p_haven" size={14} /> {PURPOSES.haven.name} in reach: {list(wayHouses(s, w).map(k => k.name))}. A team that holds out there can rest and be treated, and go on from there.</p>}
    <PurposeBox s={s} w={w} />
  </section>;
}
/** What will have run out by the time they are back. */
function late(s: GameState, a: Approach): string {
  const back = now(s) + s.owed + tripTime(a), card = s.cards.find(c => c.until && c.until <= back), lost = s.worlds.find(w => w.rescue && w.rescue.left <= tripTime(a) && w.i !== ui.world), asked = s.threads.find(k => { const e = episode(k.id); return e?.expires && k.since + weeks(e.expires) <= back && k.world !== ui.world; });
  return lost ? `The air on ${lost.name} runs out before they are back.` : card ? `"${SCENES[card.scene].title}" expires before they are back.` : asked ? `"${episode(asked.id)!.title}" will be over before they are back.` : '';
}
function KitSlot({ s, plan, i }: { s: GameState; plan: Plan; i: number }) {
  const k = plan.kits[i], list = s.kits.filter(x => x === k || !plan.kits.includes(x)), turn = (step: number) => { const all: (KitId | undefined)[] = [undefined, ...list], next = all[(all.indexOf(k) + step + all.length) % all.length], kits = [...plan.kits]; if (next) kits[i] = next; else kits.splice(i, 1); putPlan({ kits: kits.filter(Boolean) }); };
  return <button type="button" class={cx('kit', !k && 'empty')} onClick={() => turn(1)} onContextMenu={e => { e.preventDefault(); turn(-1); }} {...tip(() => <div class="sum"><b>{k ? KITS[k].name : 'Nothing packed'}</b><small>{k ? `${KITS[k].text} ${KITS[k].gives}` : 'Click to choose from what we own.'}</small></div>)}><Icon name="kit" size={17} /><span>{k ? KITS[k].name : 'Pack something'}<small>{k ? KITS[k].gives : `${s.kits.length} kits in the store`}</small></span></button>;
}
/** A way station: somebody stays, and the lamp is lit. */
function Way({ s, w, plan }: { s: GameState; w: World; plan: Plan }) {
  if (!shown(s, 'station') || !s.study.done.includes('way_stations') || w.know < 3 || w.station || w.building || (w.owner && w.owner !== 'earth')) return null; const idle = s.crew.filter(c => c.state === 'ready' && !plan.team.includes(c.id)).sort((a, b) => a.level - b.level)[0] ?? s.crew.filter(c => c.state === 'ready').sort((a, b) => a.level - b.level)[0], ok = stationReply(s, w, idle);
  return <div class="waybox"><h3>An outpost</h3><p>{(Object.entries(w.yield) as [Res, number][]).filter(([, n]) => n > 0).map(([r, n]) => <ResTag key={r} res={r} n={n} plus />)} a week{w.feature === 'great_bell' ? ', and somebody to hold the Great Gate' : ''}. {idle ? `${idle.short} stays for ${span(weeks(BAL.station.weeks))}.` : ''}</p><Button icon="way" no={!idle ? 'Nobody is free.' : ok.ok ? undefined : ok.why} onClick={() => idle && act({ do: 'way_station', world: w.i, crew: idle.id })}>Build it for {stationCost(s)} Supply</Button></div>;
}
