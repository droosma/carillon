// A planet from close by: nineteen hexagons, one gate, and what we make of it.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import * as THREE from 'three';
import { BAL } from '../content/balance.ts';
import { BIOMES, FEATURES } from '../content/biomes.ts';
import { LIFE } from '../content/life.ts';
import { MINORS, POWERS } from '../content/powers.ts';
import { LANDS, WORKS } from '../content/works.ts';
import type { LifeDef, WorkDef } from '../core/defs.ts';
import { targets } from '../core/field.ts';
import { around, could, full, gains, ideas, job, knows, lands, order, places as room, TILES, total, working, workReply, type Choice, type Gain } from '../core/ground.ts';
import { CELLS } from '../core/hex.ts';
import { nextWindow } from '../core/income.ts';
import { beside, findings, living, studyPace } from '../core/life.ts';
import { placeOf } from '../core/map.ts';
import { stationCost, stationReply } from '../core/station.ts';
import { clock, span, weeks } from '../core/time.ts';
import type { BiomeId, Crew, GameState, LandId, Planet, Res, WorkId, World } from '../core/types.ts';
import type { Box } from '../view/camera.ts';
import { plotAt } from '../view/landing.ts';
import { wrap } from '../view/skin.ts';
import { Left, Live } from './clock.tsx';
import { Icon } from './icons.tsx';
import { door, openWorld } from './map.tsx';
import { PurposeBox } from './purpose.tsx';
import { Button, cx, Danger, hideTip, RES_NAME, ResTag, tip } from './parts.tsx';
import { act, game, set, toast, ui } from './session.ts';
import { theatre } from './stage.ts';

export function openLand(world: number, planet: number, at = -1): void { const w = game().worlds[world]; hideTip(); if (w.know < 3 && !w.planets[planet].seen) return toast('Nobody has stood there yet. The first team will map the landing site.'); set({ land: { world, planet, at }, world: -1, plan: null, panel: null }); }
door.down = (world, planet) => openLand(world, planet);
export function leaveLand(): void { const l = ui.land; set({ land: null }); if (l) openWorld(l.world, l.planet); }
export function choosePlot(at: number, pick?: WorkId): void { const l = ui.land; if (!l) return; hideTip(); theatre.land.preview(-1, ''); const to = at === l.at && !pick ? -1 : at; set({ land: { ...l, at: to, pick: pick ?? l.pick, sure: undefined, choice: (l.choice ?? 0) + 1 } }); if (to < 0) theatre.toPlot(to); }
export const labSpots = (s: GameState, w: World, planet: number): Map<number, number> => new Map(Array.from({ length: TILES }, (_, t) => t).filter(t => !w.silent && workReply(s, w, planet, t, 'field_lab', true).ok).map(t => [t, beside(w, planet, t)]));
/** What of the screen the bar at the top and the panel leave of the picture. The panel stands at the right, or on a telephone at the bottom. */
export function freeBox(width: number, height: number, bar: number, panel: { left: number; top: number }): Box {
  const gap = 8, aside = panel.left > width / 3;
  return { left: gap, top: bar + gap, right: (aside ? panel.left : width) - gap, bottom: (aside ? height : panel.top) - gap };
}
/** Read from where things are laid out, not from where they are while they slide in. Nothing when the panel is hidden or just gone: its size changes then too. */
export function freeOf(panel: HTMLElement): Box | null {
  const from = panel.offsetParent?.getBoundingClientRect(), bar = panel.closest('.game')?.querySelector('.top')?.getBoundingClientRect(); if (!from || !bar) return null;
  return freeBox(innerWidth, innerHeight, bar.bottom, { left: from.left + panel.offsetLeft, top: from.top + panel.offsetTop });
}
export function onResize(el: Element, then: () => void): () => void { const o = new ResizeObserver(then); o.observe(el); return () => o.disconnect(); }
/** How much of the life next to a hexagon is surveyed, and whether the rules count more: the number never says more than the homes on the screen. */
function touch(w: World, planet: number, at: number): { seen: number; more: boolean } {
  const next = around(at), all = living(w, planet).filter(t => next.includes(t)), seen = all.filter(t => knows(w.planets[planet], t)).length;
  return { seen, more: all.length > seen };
}
const places = (n: number): string => (n === 1 ? 'one place' : `${n} places`);
const inPlaces = (w: World, planet: number, at: number): string => { const { seen, more } = touch(w, planet, at); return !seen ? 'on ground not surveyed yet' : `in ${places(seen)}${more ? ', and more on ground not surveyed yet' : ''}`; };
const tagged = (w: World, planet: number, at: number): string => { const { seen, more } = touch(w, planet, at); return !seen ? 'touches unsurveyed life' : `touches ${seen}${more ? ' and more' : ''}`; };
function choices(s: GameState, w: World, planet: number, at: number): { list: Choice[]; chosen: Choice | undefined } {
  const p = w.planets[planet], list = !w.silent && at >= 0 && knows(p, at) && !p.works.some(k => k.at === at) ? could(s, w, planet, at) : [];
  return { list, chosen: list.find(c => c.id === ui.land?.pick) ?? list[0] };
}
export const lit = (s: GameState, w: World, planet: number, at: number): Map<number, number> =>
  at >= 0 && ((knows(w.planets[planet], at) && living(w, planet).includes(at)) || choices(s, w, planet, at).chosen?.id === 'field_lab') ? labSpots(s, w, planet) : new Map();
export function understanding(s: GameState, b: BiomeId): string {
  const { points, step } = findings(s, b), [seen, understood, known] = BAL.life.steps;
  if (step === 3) return 'Known. There is nothing left to find out.';
  if (step === 2) return `Understood: ${points} of ${known} findings to know it.`;
  if (step === 1) return `Seen: ${points} of ${understood} findings to understand it.`;
  return points ? `Glimpsed: ${points} of ${seen} findings to have seen it.` : 'We know nothing about it yet.';
}
const pace = (s: GameState, b: BiomeId): string => { const v = Math.round(studyPace(s, b) * 10) / 10; return v ? `Being studied: ${v} findings a week.` : ''; };

/** How many buildings a planet keeps running, said before anybody runs into it. */
function roomRule(p: Planet): string {
  const [first, second] = BAL.works.morePlaces.filter(n => p.known < n), more = second ? `One more place at ${first} surveyed hexagons, and one at ${second}.` : first ? `One more place at ${first} surveyed hexagons.` : '';
  return `An outpost can keep ${room(p)} buildings running here. ${more}`;
}
const half = (v: number): string => (v === 0.5 ? '\u00bd' : v % 1 ? `${Math.floor(v)}\u00bd` : `${v}`);
export const Yield = ({ of }: { of: Partial<Record<Res, number>> }) => <span class="yield">{(Object.entries(of) as [Res, number][]).filter(([, v]) => v > 0).map(([r, v]) => <ResTag key={r} res={r} n={`+${half(v)}`} />)}</span>;
const Why = ({ list }: { list: Gain[] }) => <>{list.map((g, i) => <p key={i} class="good"><span>{g.text}</span><i>+{half(g.v)} {RES_NAME[g.res]}</i></p>)}</>;

type Work = Planet['works'][number];
/** Seconds until it is finished. Nobody works on it while the outpost is out of order. */
const until = (w: World, b: Pick<Work, 'left'>): number => (working(w) ? b.left : Infinity);
/** How much of it stands already. */
const Rising = ({ b }: { b: Pick<Work, 'id' | 'left'> }) => {
  const all = weeks(WORKS[b.id].weeks); return <Live v={all - b.left} of={all} tone="bronze" label={`${WORKS[b.id].name}, under construction`} />;
};

/** Where the sign of each hexagon hangs. The same on every planet, so it does not matter whether the picture is there already. */
const HANGS = CELLS.slice(0, TILES).map(([q, r]) => new THREE.Vector3(0, 0.02, 0).applyMatrix4(wrap(...plotAt(q, r))).add(new THREE.Vector3(0, 0, 0.42)));
const OVER = CELLS.slice(0, TILES).map(([q, r]) => new THREE.Vector3(0, 0.3, 0).applyMatrix4(wrap(...plotAt(q, r))));
/** Small signs over the hexagons: what stands there and what it brings, or what the ground would be good for. */
export function PlotTags({ w, planet, spots }: { w: World; planet: number; spots: Map<number, number> }) {
  const box = useRef<HTMLDivElement>(null), p = w.planets[planet], land = lands(w, planet), alive = w.silent ? [] : living(w, planet);
  useLayoutEffect(() => {
    HANGS.forEach((at, i) => theatre.labels.set(2000 + i, { el: box.current!.children[i] as HTMLElement, at: knows(p, i) && alive.includes(i) ? OVER[i] : at, far: 99 }));
    return () => HANGS.forEach((_, i) => theatre.labels.delete(2000 + i));
  }, [alive.join(), p.known]);
  const sign = (l: LandId, i: number) => {
    if (!knows(p, i)) return null; if (i === 0) return <b>The gate</b>; const b = p.works.find(k => k.at === i);
    if (b) return <><b>{WORKS[b.id].name}</b>{w.silent ? null : b.left <= 0 ? <Yield of={total(gains(w, planet, i, b.id))} />
      : <span class="calc"><Rising b={b} /><em><b><Left s={until(w, b)} /></b></em></span>}</>;
    if (alive.includes(i)) return <><b>{LIFE[p.biome].name}</b><em>alive</em></>;
    if (spots.has(i)) return <><b>Lab here</b><em>{tagged(w, planet, i)}</em></>;
    const old = l !== 'mark' ? '' : planet === 0 && w.minor ? MINORS[w.minor].name : w.feature ? FEATURES[w.feature].name : '';
    return old ? <b>{old}</b> : l === 'open' || l === 'rough' ? null : <em>{LANDS[l].name}</em>;
  };
  return <div ref={box} class="plots">{land.map((l, i) => <div key={i} class={cx('tag plot', ui.land?.at === i && 'on', knows(p, i) && alive.includes(i) && 'life', spots.has(i) && !alive.includes(i) && 'lit', l)}>{sign(l, i)}</div>)}</div>;
}
/** Everything the best idea for a system rests on. The clock is not part of it, so it does not have to be found again every second. */
export const ground = (s: GameState, w: World): string => {
  const plots = w.planets.map(p => `${p.seen ? p.known : 0}:${p.works.map(b => `${b.at}${b.id}${b.left > 0 ? '+' : ''}`)}`);
  const open = w.planets.map(p => findings(s, p.biome).points < BAL.life.most);
  return `${working(w)}|${s.study.done.length}|${open.join()}|${plots.join('|')}`;
};
export function LandScreen({ s }: { s: GameState }) {
  const l = ui.land!, w = s.worlds[l.world], p = w.planets[l.planet], place = placeOf(w, l.planet), at = l.at, busy = job(w), here = working(w);
  const more = targets(s, w).some(t => t.planet === l.planet), sum: Partial<Record<Res, number>> = {};
  const best = useMemo(() => ideas(s, w).find(i => i.planet === l.planet), [w, l.planet, ground(s, w)]);
  if (here) for (const b of p.works) if (b.left <= 0) for (const g of gains(w, l.planet, b.at, b.id)) sum[g.res] = (sum[g.res] ?? 0) + g.v;
  useEffect(() => () => hideTip(), [at, w.silent]);
  const spots = lit(s, w, l.planet, at), shining = [...spots.keys()].join();
  useEffect(() => { theatre.land.shine([...spots.keys()]); return () => theatre.land.shine([]); }, [w.i, l.planet, shining]);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = panel.current; if (at < 0 || !el) return;
    return onResize(el, () => { const free = freeOf(el); if (free) theatre.toPlot(at, [...spots.keys()], free, `${w.i}.${l.planet}.${at}.${l.choice ?? 0}`); });
  }, [w.i, l.planet, at, l.choice, shining]);
  return <>
    <div class="tags"><PlotTags key={`${w.i}.${l.planet}`} w={w} planet={l.planet} spots={spots} /></div>
    <section ref={panel} class="system landpanel" aria-label={p.name}>
      <header>
        <div><h2>{p.name}</h2><p>{BIOMES[p.biome].name}{w.planets.length > 1 ? `, round ${w.name}` : ''} <Danger tier={w.tier} /></p></div>
        <Button kind="quiet" icon="back" hot="Escape" label="Back to the stars" onClick={leaveLand} />
      </header>
      {w.planets.length > 1 && <div class="hops">{w.planets.map((k, n) => k.seen
        && <Button key={n} kind="quiet" on={n === l.planet} onClick={() => openLand(w.i, n)}>{k.name}</Button>)}</div>}
      {w.silent && <p class="story">Nothing answers there any more. This is the last picture we have.</p>}
      {at >= 0 ? <PlotPanel key={`${w.i}.${l.planet}.${at}`} s={s} w={w} planet={l.planet} at={at} /> : !w.silent && <>
        <p class="story biome">{BIOMES[p.biome].text}</p>
        <div class="facts"><p><span>Surveyed</span><b>{p.known} of {TILES}</b></p><p><span>Places taken</span><b>{p.works.length} of {room(p)}</b></p>
          <p><span>Brings in every week</span>{Object.keys(sum).length ? <Yield of={sum} /> : <b>nothing yet</b>}</p></div>
        <p class="hint">{full(p) ?? roomRule(p)}</p>
        {!w.station && <Lamp s={s} w={w} />}{!!w.station && <PurposeBox s={s} w={w} />}
        {here && busy && <div class="works"><Rising b={busy} />
          <p class="hint">They are building: {WORKS[busy.id].name.toLowerCase()} on {w.planets[busy.planet].name}. <Left s={busy.left} /></p></div>}
        {here && !busy && !full(p) && <p class="hint">Choose a hexagon to build on. New structures have to touch the gate, or something we built.</p>}
        {best && <Button wide icon={Object.keys(best.adds)[0] ?? 'station'} onClick={() => choosePlot(best.at, best.id)}>
          Recommended: {WORKS[best.id].name.toLowerCase()}</Button>}
      </>}
      <Steps p={p} at={at} />
      {more && (at < 0 || !knows(p, at) || w.know < 3) && <div class="launch"><Button wide icon="opening" hot="o" onClick={() => { set({ land: null }); openWorld(w.i, l.planet); }}>
        {place.seen ? 'Send another team' : 'Send a team'}</Button></div>}
    </section>
  </>;
}
function Lamp({ s, w }: { s: GameState; w: World }) {
  return <div class="waybox"><h3>An outpost first</h3>
    <p>A pressurised module beside the gate, a beacon, and one of us inside. After that we can build on every planet round this star.</p>
    <div class="step"><Outpost s={s} w={w} /></div></div>;
}
/** Why no outpost can be started, and what to do about it. */
function outpostWhy(s: GameState, w: World, who?: Crew): string {
  const ok = stationReply(s, w, who);
  if (!s.study.done.includes('way_stations')) return 'We cannot keep anybody alive out there yet. Choose Outpost Modules under Research.';
  if (w.silent) return 'No answer from there. Not any more. There is nothing left to do here.';
  if (w.know < 3) return 'A team has to go there first. Send one.';
  if (w.owner && w.owner !== 'earth') return `That system belongs to ${POWERS[w.owner].the}. An outpost has to go somewhere else.`;
  if (w.minor && !s.minors[w.minor].friend) return 'People live here. We need to be friends first: send a team, and help them with what they ask.';
  if (s.openings < 1) return Number.isFinite(nextWindow(s)) ? `The gate is still charging. The next gate window is there in ${clock(nextWindow(s))}.` : 'No gate window is charging. The base has to power the gate again first.';
  if (s.res.supply < stationCost(s)) return `Needs ${stationCost(s)} Supply, and we have ${s.res.supply}. Teams bring it home, and more comes in every week.`;
  if (!who) { const back = Math.min(...s.crew.filter(c => c.state !== 'dead' && c.left > 0).map(c => c.left)); return Number.isFinite(back) ? `Nobody is free. The first one is back in ${clock(back)}.` : 'Nobody is free. Somebody has to come home first.'; }
  return ok.ok ? '' : ok.why;
}
/** The one step towards an outpost: start it, or see how long it still takes. */
function Outpost({ s, w }: { s: GameState; w: World }) {
  const all = weeks(BAL.station.weeks);
  if (w.building) return <><Button wide class="next" icon="way" no="It is being built already."><>The outpost is being built: <Left s={w.building} /></></Button>
    <Live v={all - w.building} of={all} tone="bronze" label="The outpost, under construction" /></>;
  const who = s.crew.filter(c => c.state === 'ready').sort((a, b) => a.level - b.level)[0], why = w.silent ? outpostWhy(s, w) : outpostWhy(s, w, who);
  return <><Button wide class="next" icon="way" hot="Enter" no={why || undefined} onClick={() => { if (!why) act({ do: 'way_station', world: w.i, crew: who.id }); }}>Build an outpost first: {stationCost(s)} Supply, {span(all)}</Button>
    <p class={cx('hint', why && 'late')}>{why || `${who.short} goes, and is away for ${span(all)}.`}</p></>;
}
/** What the choice would bring, in words. */
const brings = (c: Choice): string => (Object.entries(c.adds) as [Res, number][]).map(([r, v]) => `${v > 0 ? '+' : ''}${half(v)} ${RES_NAME[r]} a week`).join(', ') || (WORKS[c.id] as WorkDef).says || 'nothing next to it yet';
/** How many of the things that could stand on a hexagon are shown before asking for the rest. */
const FIRST = 3;
/** One hexagon: what it is, what stands on it or could, and below that the next step. */
export function PlotPanel({ s, w, planet, at }: { s: GameState; w: World; planet: number; at: number }) {
  const p = w.planets[planet], l = lands(w, planet)[at], known = knows(p, at), b = p.works.find(k => k.at === at), name = l === 'mark' ? (planet === 0 && w.minor ? MINORS[w.minor].name : w.feature ? FEATURES[w.feature].name : LANDS.mark.name) : LANDS[l].name;
  const here = working(w), { list, chosen } = choices(s, w, planet, at), all = !!ui.land?.all, first = list.slice(0, FIRST), shownList = all ? list : !chosen || first.includes(chosen) ? first : [...first.slice(0, -1), chosen], outline = chosen ? `work_${chosen.id}` : '';
  const home = known && living(w, planet).includes(at), alive = home && !w.silent, ended = known && !!p.spoiled?.includes(at), gone = ended && <p class="hint late">Something lived here. We built on it, and it is gone for good.</p>;
  const look = () => theatre.land.preview(outline ? at : -1, outline);
  useEffect(() => { const soon = setTimeout(look); return () => { clearTimeout(soon); theatre.land.preview(-1, ''); }; }, [w.i, planet, at, outline]);
  const outpost = w.station !== 1 || w.silent ? <Outpost s={s} w={w} /> : null;
  if (!known) return <div class="plotbox"><h3>Not surveyed</h3><p class="story">Cloud, and whatever is under it. {order(p).indexOf(at) < p.known + 3 ? 'The next team will map it.' : 'It is a long way from the gate.'}</p></div>;
  if (b) {
    const found = gains(w, planet, at, b.id), d = WORKS[b.id] as WorkDef;
    return <div class="plotbox"><h3>{d.name}</h3><p class="story">{d.text}</p>{gone}
      {d.studies && !w.silent && <div class="sum"><p class={beside(w, planet, at) ? 'good' : 'bad'}><span>{beside(w, planet, at) ? `Life next to it, ${inPlaces(w, planet, at)}: ${LIFE[p.biome].name.toLowerCase()}` : 'Nothing lives next to it any more'}</span></p></div>}
      {d.studies && !w.silent && <p class="hint">{understanding(s, p.biome)} {pace(s, p.biome)}</p>}
      {b.left > 0 && !w.silent && <div class="works"><Rising b={b} />
        <p class="hint">{here ? <>Finished in <Left s={b.left} />.</> : 'Work stands still until the outpost is running again.'}</p></div>}
      {b.left <= 0 && !w.silent && <div class="sum"><Why list={found} />{d.says && <p class="good"><span>{d.says}</span></p>}
        {!found.length && !d.says && <p class="bad"><span>Nothing next to it yet that it could help</span></p>}</div>}
      {outpost && <div class="step">{outpost}</div>}
      {!w.silent && <Button kind="quiet" icon="close" onClick={() => act({ do: 'clear_work', world: w.i, planet, at })}>Dismantle</Button>}</div>;
  }
  const ok = chosen && workReply(s, w, planet, at, chosen.id), why = ok && !ok.ok ? chosen.locked ?? ok.why : '', best = here && !chosen ? ideas(s, w).find(i => i.planet === planet) : undefined, busy = here && !chosen ? job(w) : null;
  const note = !why && ok && ok.ok ? ok.note : undefined, key = `${at}:${chosen?.id}`, sure = ui.land?.sure === key;
  const put = () => {
    if (why) return; if (note && !sure) { set({ land: { ...ui.land!, sure: key } }); return; }
    if (!act({ do: 'work', world: w.i, planet, at, work: chosen!.id }).ok) return;
    theatre.land.preview(-1, ''); set({ land: { world: w.i, planet, at: -1 } }); theatre.toPlot(-1);
  };
  return <div class="plotbox"><h3>{alive ? LIFE[p.biome].name : name}</h3><p class="story">{alive ? LIFE[p.biome].text : l === 'mark' && w.feature && planet === w.featureOn ? FEATURES[w.feature].text : LANDS[l].text}</p>{gone}
    {home && w.silent && <p class="hint late">Something lived here. Nothing has been heard of it since the world went silent.</p>}
    {alive && lifeBox(s, w, planet, at)}
    {!alive && chosen?.id === 'field_lab' && <p class="hint alive">A lab here touches life {inPlaces(w, planet, at)}.</p>}
    {chosen ? <div class="works">{shownList.map(c => <WorkRow key={c.id} w={w} planet={planet} at={at} choice={c} on={c === chosen} look={look} />)}
      {list.length > FIRST && !all && <Button kind="quiet" class="small" onClick={() => set({ land: { ...ui.land!, all: true } })}>{list.length - FIRST} more</Button>}</div>
      : !w.silent && <p class="hint">{l === 'gate' || l === 'mark' || l === 'rough' ? 'Nothing can be built here.' : 'Nothing we can build would stand here.'}</p>}
    {chosen && !w.silent && !full(p) && <p class="hint">{p.works.length} of {room(p)} places taken. {roomRule(p)}</p>}
    <div class="step">{outpost ?? (chosen ? <><Button wide class="next" icon="craft" hot="Enter" no={why || undefined} onClick={put}>{note ? <span class="twice"><b>{sure ? 'Press again to build' : 'Build'}</b><small>{note}</small></span> : 'Build'}</Button>{why && <p class="hint late">{why}</p>}</>
      : busy ? <><Button wide class="next" icon="craft" no="One thing at a time.">They are building: {WORKS[busy.id].name.toLowerCase()} on {w.planets[busy.planet].name}. <Left s={busy.left} /></Button><Rising b={busy} /></>
      : best && <Button wide class="next" icon={Object.keys(best.adds)[0] ?? 'station'} onClick={() => choosePlot(best.at, best.id)}>Recommended: {WORKS[best.id].name.toLowerCase()}</Button>)}</div>
  </div>;
}
function lifeBox(s: GameState, w: World, planet: number, at: number) {
  const p = w.planets[planet], life = LIFE[p.biome] as LifeDef, { step } = findings(s, p.biome), lab = p.works.find(k => (WORKS[k.id] as WorkDef).studies);
  const near = [...labSpots(s, w, planet)].filter(([t]) => around(at).includes(t)).map(([t, n]) => ({ t, n: n + (around(t).some(o => o === 0 || p.works.some(k => k.at === o)) ? 10 : 0) })).sort((a, b) => b.n - a.n)[0];
  const unseen = around(at).some(t => !knows(p, t));
  return <div class="lifebox">{step >= 2 && <p class="story">{life.marvel}</p>}
    <p class="hint">{understanding(s, p.biome)} {pace(s, p.biome)}</p>
    {step < 3 && <><p class="hint alive">{lab ? (around(at).includes(lab.at) ? 'Our field lab stands beside it.' : 'Our field lab on this planet stands elsewhere. One is enough for a planet.') : near ? 'A field lab has to stand beside it, not on it. The lit hexagons would do.' : unseen ? 'A field lab has to stand beside it, not on it. The ground beside it has to be surveyed first: the next team maps more of it, and so does an outpost, week by week.' : 'A field lab has to stand beside it, not on it. No hexagon here can take one.'}</p>{!lab && near && (full(p) ? <p class="hint late">{full(p)}</p> : <Button wide icon="scout" onClick={() => choosePlot(near.t, 'field_lab')}>Put a field lab beside it</Button>)}</>}</div>;
}
function WorkRow({ w, planet, at, choice, on, look }: { w: World; planet: number; at: number; choice: Choice; on: boolean; look: () => void }) {
  const id = choice.id, d = WORKS[id] as WorkDef, own = gains(w, planet, at, id, true);
  const plus = (d.plus ?? []).filter(k => !own.some(g => g.text === k.text));
  const about = tip(() => <div class="sum"><b>{d.name}</b><small>{d.text}</small><Why list={own} />
    {plus.map((k, i) => <p key={i}><span>For {k.text}</span><i>+{half(k.v)} {RES_NAME[k.res]}</i></p>)}
    {d.says && <p class="good"><span>{d.says}</span></p>}{choice.locked && <p class="why">{choice.locked}</p>}</div>);
  return <button type="button" class={cx('work', on && 'on', choice.locked && 'locked')} aria-pressed={on} {...about} onClick={() => { hideTip(); set({ land: { ...ui.land!, pick: id, sure: undefined } }); }}
    onMouseEnter={() => theatre.land.preview(at, `work_${id}`)} onMouseLeave={look}>
    <b>{d.name}</b><small>{brings(choice)}{choice.locked ? `. ${choice.locked}` : ''}</small>
    <span class="price"><ResTag res="supply" n={choice.cost} />
      <small><Icon name="clock" size={13} /> {clock(weeks(d.weeks))}</small></span></button>;
}
/** The surveyed hexagons one after another, for a keyboard, and for a finger that finds them small. */
function Steps({ p, at }: { p: Planet; at: number }) {
  const list = order(p).slice(0, p.known), i = list.indexOf(at), go = (step: number) => choosePlot(list[i < 0 ? (step > 0 ? 0 : list.length - 1) : (i + step + list.length) % list.length]);
  return <div class="steps"><Button kind="quiet" class="small" hot="p" label="Previous hexagon" onClick={() => go(-1)}>Previous</Button><span>Hexagons</span><Button kind="quiet" class="small" hot="n" label="Next hexagon" onClick={() => go(1)}>Next</Button></div>;
}
export { Icon };
