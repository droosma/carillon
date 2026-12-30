// The team stands at a gate. Home, with everything they carry, or on to another gate that we have an address for: then the star map
// opens round the gate where they are.
import { useEffect, useMemo } from 'preact/hooks';
import { BAL } from '../content/balance.ts';
import { BIOMES } from '../content/biomes.ts';
import { MINORS } from '../content/powers.ts';
import { addressOf, signalName } from '../core/address.ts';
import { shown } from '../core/adviser.ts';
import { asks, echoOf, havenReply, havens, nearby, onReply, onward, standing, teamChance, teamOf, tripCost } from '../core/field.ts';
import { apart, codaGate } from '../core/map.ts';
import { episode } from '../core/story.ts';
import { signed } from '../core/text.ts';
import { span } from '../core/time.ts';
import type { Approach, Expedition, GameState, Place, World } from '../core/types.ts';
import { Icon } from './icons.tsx';
import { Button, Changes, cx, Danger, Face, ResTag, SKILL_NAME, tip } from './parts.tsx';
import { Haul, Team } from './scene.tsx';
import { act, set, ui } from './session.ts';
import { Signs } from './signs.tsx';
import { leapTo } from './stage.ts';
import { bladeWarning, Tags } from './map.tsx';
import './onward.css';

const at = (p: Place): string => `${p.i}:${p.planet}`;
/** What makes a place worth the trouble, best first. */
const pull = (p: Place): number => (p.rescue ? 9 : 0) + (p.site ? 7 : 0) + (p.know === 2 ? 4 : 0) + (p.feature === 'great_bell' ? 3 : 0) + (p.minor ? 2 : 0) + (p.seen ? 0 : 1);
/** Choose another place on the map, by clicking on it or from the list. */
export function chooseStop(s: GameState, world: number, planet = -1): void {
  const list = [...onward(s), ...nearby(s)].filter(p => p.i === world), p = list.find(k => k.planet === planet) ?? [...list].sort((a, b) => pull(b) - pull(a))[0]; if (p && ui.leap) set({ leap: { ...ui.leap, world: p.i, planet: p.planet } });
}
/** Our way houses that this gate reaches: rest there, be treated, and go on from there. */
export function Houses({ s, f }: { s: GameState; f: Expedition }) {
  const list = havens(s), team = teamOf(s); if (!list.length) return null;
  return <div class="houses">{list.map(w => { const r = havenReply(s, w), here = w.i === f.world, price = tripCost(s, w, team.length, 'quiet', s.worlds[f.world]); return <Button key={w.i} wide icon="p_haven" no={r.ok ? undefined : r.why} onClick={() => act({ do: 'to_haven', world: w.i })}>{here ? `Rest in our way house here` : `Go to the way house on ${w.name}: ${price} Supply, Echo ${signed(echoOf(s, 'quiet', team.length))}`}</Button>; })}</div>;
}
/** The way so far: Earth, and every gate since. */
function Way({ s, f }: { s: GameState; f: Expedition }) { return f.stops?.length ? <p class="way" aria-label="The way so far">{['Earth', ...f.stops.map(k => s.worlds[k.world].planets[k.planet].name), standing(s).name].map((n, i) => <span key={i}>{i > 0 && <Icon name="next" size={13} />}{n}</span>)}</p> : null; }

/** What the screen says about the way home, from the gate of this system. */
export function atGateText(s: GameState, w: Pick<World, 'i' | 'coda'>): string {
  if (!w.coda) return 'One address leads home. But a gate answers to any address, and there are others in the book.';
  return isCrossing(s, w.i) ? 'From here a single call reaches home, and only from here. But every other gate of this galaxy answers too.' : 'Home is two calls away: back to the first gate, and on from there. Every other gate of this galaxy answers too.';
}

export function AtGate({ s, f }: { s: GameState; f: Expedition }) {
  if (ui.leap) return <Leap s={s} f={f} />; const w = standing(s), list = onward(s), blind = nearby(s), team = teamOf(s);
  const open = (): void => { if (!list.length && !blind.length) return; const best = [...list].sort((a, b) => pull(b) - pull(a) || tripCost(s, a, team.length, f.approach, s.worlds[f.world]) - tripCost(s, b, team.length, f.approach, s.worlds[f.world]))[0] ?? blind[0]; set({ leap: { world: best.i, planet: best.planet, approach: shown(s, 'approach') ? f.approach : 'quiet' } }); };
  return <><section class="scene between atgate" role="dialog" aria-label="At the gate">
    <header><p class="where"><b>{w.name}</b> <Danger tier={w.tier} /></p><Haul f={f} /></header><div class="title"><h2>At the gate</h2></div><Way s={s} f={f} />
    <p class="story">{atGateText(s, w)}</p>
    {blind.length > 0 && <p class="story">The call blade here also knows gates that we have no address for.</p>}
    {!!f.told?.length && <Changes list={f.told} />}
    <p class="hint">Going on takes no gate window from the base. It costs Supply, everybody gets more tired, and what they carry is only safe at home.</p>
    <Houses s={s} f={f} />
    <div class="two"><Button icon="opening" hot="o" no={list.length || blind.length ? undefined : 'No gate we know answers from here.'} onClick={open}>On to another gate</Button><Button kind="gold" icon="way" hot="Enter" onClick={() => act({ do: 'come_home' })}>Home</Button></div>
  </section><Team s={s} /></>;
}

export function Leap({ s, f }: { s: GameState; f: Expedition }) {
  const leap = ui.leap!, from = s.worlds[f.world], team = teamOf(s), n = team.length, all = useMemo(() => [...onward(s).map(p => ({ p, blind: false, chance: teamChance(s, p, team, leap.approach, f.kits) })).sort((a, b) => pull(b.p) - pull(a.p) || b.chance - a.chance), ...nearby(s).map(p => ({ p, blind: true, chance: 0 }))], [f.world, f.planet, s.stats.trips, leap.approach]);
  const now = all.find(o => o.p.i === leap.world && o.p.planet === leap.planet) ?? all[0], known = all.filter(o => !o.blind), list = [...known.slice(0, 5), ...(known.indexOf(now) >= 5 ? [now] : []), ...all.filter(o => o.blind)]; useEffect(() => { if (now) leapTo(from.i, now.p.i, now.p.planet); }, [now?.p.i, now?.p.planet]); if (!now) return null;
  const { p, chance, blind } = now, to = s.worlds[p.i], price = tripCost(s, p, n, leap.approach, from), ok = onReply(s, p, leap.approach), need = blind ? [] : asks(s, p, team, leap.approach, f.kits).filter(a => a.dots > 0).sort((a, b) => b.share - a.share).slice(0, 3), story = p.site && !blind ? episode(p.site) : null;
  return <><Tags s={s} /><section class="scene leap" role="dialog" aria-label="Where to">
    <header><p class="where"><b>From {standing(s).name}</b></p><Haul f={f} /></header><div class="title"><h2>Where to?</h2></div><Way s={s} f={f} />
    <div class="stops" role="listbox" aria-label="Places this gate reaches">{list.map((o, i) => <button type="button" role="option" key={at(o.p)} aria-selected={o === now} class={cx('stop', o === now && 'on')} data-hot={i < 9 ? `${i + 1}` : undefined} onClick={() => chooseStop(s, o.p.i, o.p.planet)} {...(o.blind ? tip(() => <p class="why">Nobody has looked at this. Only the gate knows what is there.</p>) : {})}>
      {o.blind ? <><b>{signalName(s.worlds[o.p.i])}</b><small>{`${apart(from, s.worlds[o.p.i])} light-years, no address: the call blade knows the way`}</small><em>unknown</em></> : <><b>{o.p.name}</b><small>{o.p.i === f.world ? 'the same star' : `${apart(from, s.worlds[o.p.i])} light-years`}, {BIOMES[o.p.biome].name.toLowerCase()}{o.p.rescue && <Icon name="rescue" size={14} class="sos" />}{o.p.site && <Icon name="story" size={14} class="site" />}{o.p.minor && s.minors[o.p.minor].met && <Icon name="hand" size={14} label={MINORS[o.p.minor].name} />}{o.p.feature === 'great_bell' && <Icon name="bell" size={14} />}</small>
      <Danger tier={o.p.tier} /><i class={o.chance >= 65 ? 'good' : o.chance < 45 ? 'bad' : ''}>{o.chance}%</i></>}</button>)}</div>
    {all.length > list.length && <p class="hint">{all.length - list.length} more on the map.</p>}
    {story && <p class="story call"><Icon name="story" size={17} /> {story.hook}</p>}
    {bladeWarning(s, to, p.planet)}
    {blind ? <p class="asks">What it asks: unknown</p> : <div class="asks" aria-label="What it asks">{need.map(a => { const lead = team.find(c => c.id === a.lead); return <div key={a.skill}><Icon name={a.skill} size={18} /><span>{SKILL_NAME[a.skill]}</span>{lead && <><Face of={lead} size={24} /><b class={a.chance >= 65 ? 'good' : a.chance < 45 ? 'bad' : ''}>{a.chance}%</b></>}</div>; })}</div>}
    {shown(s, 'approach') && <div class="approach" role="radiogroup" aria-label="How">{(['quiet', 'standard', 'bold'] as Approach[]).filter(a => a !== 'bold' || shown(s, 'bold')).map(a => <button type="button" role="radio" key={a} aria-checked={leap.approach === a} class={cx(leap.approach === a && 'on')} onClick={() => set({ leap: { ...leap, approach: a } })} {...tip(() => <p class="why">{BAL.approach[a].text} At home every situation takes {span(BAL.clock.situation)}.</p>)}><Icon name={a} size={18} /><b>{BAL.approach[a].name}</b><small>{BAL.approach[a].stages} deep, Echo {signed(echoOf(s, a, n))}</small></button>)}</div>}
    <div class="launch"><div><span>Usual chance {blind ? <b>unknown</b> : <b class={chance >= 65 ? 'good' : chance < 45 ? 'bad' : ''}>{chance}%</b>}</span><span>Strain +{BAL.strain.trip + BAL.trip.onStrain} each</span><span {...tip(() => <p class="why">Paid out of what they carry first, and then from the stores at home.</p>)}>Costs <ResTag res="supply" n={price} /></span></div>
      <div class="two"><Button icon="back" hot="Escape" onClick={() => set({ leap: null })}>Back</Button><Button kind="gold" icon="opening" hot="Enter" class="sends" no={ok.ok ? undefined : ok.why} onClick={() => act({ do: 'go_on', world: p.i, planet: p.planet, approach: leap.approach })}><span>Open the gate{to !== from && !blind && <Signs list={addressOf(s, to, from)} size={17} label="It sends" />}</span></Button></div></div>
  </section></>;
}
/** Is this the one gate that reaches home from the other galaxy? */
export const isCrossing = (s: GameState, i: number): boolean => codaGate(s)?.i === i;
