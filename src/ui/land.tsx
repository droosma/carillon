// A planet from close by: nineteen hexagons, one gate, and what we make of it.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import * as THREE from 'three';
import { BAL } from '../content/balance.ts';
import { BIOMES, FEATURES } from '../content/biomes.ts';
import { MINORS } from '../content/powers.ts';
import { LANDS, WORKS } from '../content/works.ts';
import type { WorkDef } from '../core/defs.ts';
import { targets } from '../core/field.ts';
import { adds, gains, ideas, job, knows, lands, order, TILES, total, workCost, workIds, working, workReply, type Gain } from '../core/ground.ts';
import { CELLS } from '../core/hex.ts';
import { placeOf } from '../core/map.ts';
import { stationCost, stationReply } from '../core/station.ts';
import { clock, span, weeks } from '../core/time.ts';
import type { GameState, LandId, Planet, Res, WorkId, World } from '../core/types.ts';
import { plotAt } from '../view/landing.ts';
import { wrap } from '../view/skin.ts';
import { Left, Live } from './clock.tsx';
import { Icon } from './icons.tsx';
import { door, openWorld } from './map.tsx';
import { Button, cx, Danger, hideTip, RES_NAME, ResTag, tip } from './parts.tsx';
import { act, game, set, toast, ui } from './session.ts';
import { theatre } from './stage.ts';

export function openLand(world: number, planet: number, at = -1): void { const w = game().worlds[world]; hideTip(); if (w.know < 3 && !w.planets[planet].seen) return toast('Nobody has stood there yet. The first team will map the landing site.'); set({ land: { world, planet, at }, world: -1, plan: null, panel: null }); }
door.down = (world, planet) => openLand(world, planet);
export function leaveLand(): void { const l = ui.land; set({ land: null }); if (l) openWorld(l.world, l.planet); }
export function choosePlot(at: number): void { const l = ui.land; if (!l) return; hideTip(); theatre.land.preview(-1, ''); set({ land: { ...l, at: at === l.at ? -1 : at } }); theatre.toPlot(at === l.at ? -1 : at); }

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
/** Small signs over the hexagons: what stands there and what it brings, or what the ground would be good for. */
function PlotTags({ w, planet }: { w: World; planet: number }) {
  const box = useRef<HTMLDivElement>(null), p = w.planets[planet], land = lands(w, planet);
  useLayoutEffect(() => {
    HANGS.forEach((at, i) => theatre.labels.set(2000 + i, { el: box.current!.children[i] as HTMLElement, at, far: 99 }));
    return () => HANGS.forEach((_, i) => theatre.labels.delete(2000 + i));
  }, []);
  const sign = (l: LandId, i: number) => {
    if (!knows(p, i)) return null; if (i === 0) return <b>The gate</b>; const b = p.works.find(k => k.at === i);
    if (b) return <><b>{WORKS[b.id].name}</b>{w.silent ? null : b.left <= 0 ? <Yield of={total(gains(w, planet, i, b.id))} />
      : <span class="calc"><Rising b={b} /><em><b><Left s={until(w, b)} /></b></em></span>}</>;
    const old = l !== 'mark' ? '' : planet === 0 && w.minor ? MINORS[w.minor].name : w.feature ? FEATURES[w.feature].name : '';
    return old ? <b>{old}</b> : l === 'open' || l === 'rough' ? null : <em>{LANDS[l].name}</em>;
  };
  return <div ref={box} class="plots">{land.map((l, i) => <div key={i} class={cx('tag plot', ui.land?.at === i && 'on', l)}>{sign(l, i)}</div>)}</div>;
}
/** Everything the best idea for a system rests on. The clock is not part of it, so it does not have to be found again every second. */
const ground = (s: GameState, w: World): string => {
  const plots = w.planets.map(p => `${p.seen ? p.known : 0}:${p.works.map(b => `${b.at}${b.id}${b.left > 0 ? '+' : ''}`)}`);
  return `${working(w)}|${s.study.done.length}|${plots.join('|')}`;
};
export function LandScreen({ s }: { s: GameState }) {
  const l = ui.land!, w = s.worlds[l.world], p = w.planets[l.planet], place = placeOf(w, l.planet), at = l.at, busy = job(w), here = working(w);
  const more = targets(s, w).some(t => t.planet === l.planet), sum: Partial<Record<Res, number>> = {};
  const best = useMemo(() => ideas(s, w).find(i => i.planet === l.planet), [w, l.planet, ground(s, w)]);
  if (here) for (const b of p.works) if (b.left <= 0) for (const g of gains(w, l.planet, b.at, b.id)) sum[g.res] = (sum[g.res] ?? 0) + g.v;
  useEffect(() => () => { theatre.land.preview(-1, ''); hideTip(); }, [at, w.silent]);
  return <>
    <div class="tags"><PlotTags key={`${w.i}.${l.planet}`} w={w} planet={l.planet} /></div>
    <section class="system landpanel" aria-label={p.name}>
      <header>
        <div><h2>{p.name}</h2><p>{BIOMES[p.biome].name}{w.planets.length > 1 ? `, round ${w.name}` : ''} <Danger tier={w.tier} /></p></div>
        <Button kind="quiet" icon="back" hot="Escape" label="Back to the stars" onClick={leaveLand} />
      </header>
      {w.planets.length > 1 && <div class="hops">{w.planets.map((k, n) => k.seen
        && <Button key={n} kind="quiet" on={n === l.planet} onClick={() => openLand(w.i, n)}>{k.name}</Button>)}</div>}
      {w.silent ? <p class="story">Nothing answers there any more. This is the last picture we have.</p>
      : at > 0 ? <PlotPanel s={s} w={w} planet={l.planet} at={at} /> : <>
        <p class="story">{BIOMES[p.biome].text}</p>
        <div class="facts"><p><span>Surveyed</span><b>{p.known} of {TILES}</b></p><p><span>Built</span><b>{p.works.filter(b => b.left <= 0).length}</b></p>
          <p><span>Brings in every week</span>{Object.keys(sum).length ? <Yield of={sum} /> : <b>nothing yet</b>}</p></div>
        {!w.station && <Lamp s={s} w={w} />}
        {here && busy && <div class="works"><Rising b={busy} />
          <p class="hint">They are building: {WORKS[busy.id].name.toLowerCase()} on {w.planets[busy.planet].name}. <Left s={busy.left} /></p></div>}
        {here && !busy && <p class="hint">Choose a hexagon to build on. New structures have to touch the gate, or something we built.</p>}
        {best && <Button wide icon={Object.keys(best.adds)[0] ?? 'station'} onClick={() => choosePlot(best.at)}>
          Recommended: {WORKS[best.id].name.toLowerCase()}</Button>}
      </>}
      {more && <div class="launch"><Button wide icon="opening" hot="o" onClick={() => { set({ land: null }); openWorld(w.i, l.planet); }}>
        {place.seen ? 'Send another team' : 'Send a team'}</Button></div>}
    </section>
  </>;
}
function Lamp({ s, w }: { s: GameState; w: World }) {
  const known = s.study.done.includes('way_stations'), all = weeks(BAL.station.weeks);
  if (w.building) return <div class="waybox"><h3>An outpost first</h3><p>The module is being pressurised. <Left s={w.building} /></p>
    <Live v={all - w.building} of={all} tone="bronze" label="The outpost, under construction" /></div>;
  const who = s.crew.filter(c => c.state === 'ready').sort((a, b) => a.level - b.level)[0], ok = stationReply(s, w, who);
  const why = !who ? 'Nobody is free.' : ok.ok ? undefined : ok.why, build = (): void => { if (who) act({ do: 'way_station', world: w.i, crew: who.id }); };
  return <div class="waybox"><h3>An outpost first</h3>
    <p>{!known ? 'We cannot keep anybody alive out there yet. It is one of the research projects.' : <>
      A pressurised module beside the gate, a beacon, and one of us inside. After that we can build on every planet round this star.
      {who && ` ${who.short} would be away for ${span(all)}.`}</>}</p>
    {known && <Button icon="way" no={why} onClick={build}>Build it for {stationCost(s)} Supply</Button>}</div>;
}
/** One hexagon: what it is, what stands on it, or what could. */
function PlotPanel({ s, w, planet, at }: { s: GameState; w: World; planet: number; at: number }) {
  const p = w.planets[planet], l = lands(w, planet)[at], known = knows(p, at), b = p.works.find(k => k.at === at), name = l === 'mark' ? (planet === 0 && w.minor ? MINORS[w.minor].name : w.feature ? FEATURES[w.feature].name : LANDS.mark.name) : LANDS[l].name;
  if (!known) return <div class="plotbox"><h3>Not surveyed</h3><p class="story">Cloud, and whatever is under it. {order(p).indexOf(at) < p.known + 3 ? 'The next team will map it.' : 'It is a long way from the gate.'}</p></div>;
  if (b) {
    const list = gains(w, planet, at, b.id), d = WORKS[b.id] as WorkDef;
    return <div class="plotbox"><h3>{d.name}</h3><p class="story">{d.text}</p>
      {b.left > 0 && <div class="works"><Rising b={b} />
        <p class="hint">{working(w) ? <>Finished in <Left s={b.left} />.</> : 'Work stands still until the outpost is running again.'}</p></div>}
      {b.left <= 0 && <div class="sum"><Why list={list} />{d.says && <p class="good"><span>{d.says}</span></p>}
        {!list.length && !d.says && <p class="bad"><span>Nothing next to it yet that it could help</span></p>}</div>}
      <Button kind="quiet" icon="close" onClick={() => act({ do: 'clear_work', world: w.i, planet, at })}>Dismantle</Button></div>;
  }
  const list = workIds.map(id => ({ id, r: workReply(s, w, planet, at, id) })), fits = list.filter(o => o.r.ok || (!/^(\w| )+: needs|next to the gate|One is enough/.test(o.r.why) && WORKS[o.id].on.includes(l)));
  return <div class="plotbox"><h3>{name}</h3><p class="story">{l === 'mark' && w.feature && planet === w.featureOn ? FEATURES[w.feature].text : LANDS[l].text}</p>
    {!fits.length ? <p class="hint">{l === 'rough' || l === 'mark' ? 'Nothing can be built here.' : 'Nothing we can build would stand here.'}</p> : <div class="works">{fits.map(({ id, r }) => <WorkRow key={id} s={s} w={w} planet={planet} at={at} id={id} no={r.ok ? undefined : r.why} />)}</div>}</div>;
}
function WorkRow({ w, planet, at, id, no }: { s: GameState; w: World; planet: number; at: number; id: WorkId; no?: string }) {
  const d = WORKS[id] as WorkDef, more = adds(w, planet, at, id), own = gains(w, planet, at, id, true);
  const plus = (d.plus ?? []).filter(k => !own.some(g => g.text === k.text));
  const about = tip(() => <div class="sum"><b>{d.name}</b><small>{d.text}</small><Why list={own} />
    {plus.map((k, i) => <p key={i}><span>For {k.text}</span><i>+{half(k.v)} {RES_NAME[k.res]}</i></p>)}
    {d.says && <p class="good"><span>{d.says}</span></p>}{no && <p class="why">{no}</p>}</div>);
  const put = () => {
    hideTip(); if (!act({ do: 'work', world: w.i, planet, at, work: id }).ok) return;
    theatre.land.preview(-1, ''); set({ land: { world: w.i, planet, at: -1 } }); theatre.toPlot(-1);
  };
  return <button type="button" class="work" aria-disabled={no ? 'true' : undefined} {...about} onClick={put}
    onMouseEnter={() => theatre.land.preview(at, `work_${id}`)} onMouseLeave={() => theatre.land.preview(-1, '')}>
    <b>{d.name}</b>{Object.keys(more).length ? <Yield of={more} /> : <small>{d.says ?? 'nothing next to it yet'}</small>}
    <span class="price"><ResTag res="supply" n={workCost(w, planet, at, id)} />
      <small><Icon name="clock" size={13} /> {clock(weeks(d.weeks))}</small></span></button>;
}
export { Icon };
