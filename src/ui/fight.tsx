// A fight: one thing a round, with the odds and the price of failing on the table. The same for the door of the station.
import { useMemo } from 'preact/hooks';
import { BAL } from '../content/balance.ts';
import { FOES, TACTICS } from '../content/foes.ts';
import { BLADE_HARM, costs, forecast, tacticViews, type TacticView } from '../core/clash.ts';
import { stageOf, standing, teamOf } from '../core/field.ts';
import type { Stage } from '../core/scene.ts';
import { able } from '../core/people.ts';
import { dayOf } from '../core/time.ts';
import type { Clash, Crew, GameState, TacticId } from '../core/types.ts';
import { bestDefenders, defenderCap, defenders, holdOdds, raidTeam } from '../core/week.ts';
import { working } from '../core/mods.ts';
import { peopleOf, useAloud } from './aloud.tsx';
import { asks, Before } from './before.tsx';
import { Icon } from './icons.tsx';
import { BAND, Button, Changes, cx, Dots, Face, Health, hideTip, Key, Mask, OddsBar, OddsSum, SKILL_NAME, Strain, tip } from './parts.tsx';
import { Haul, Team } from './scene.tsx';
import { act, set, trying, ui } from './session.ts';
import { toTitle, tryBattle } from './trial.ts';

const HOT: Record<TacticId, string> = { hold: '1', assault: '2', flank: '3', charge: '4', tone: '5', parley: '6', patch: '7', fallback: '9' };
/** What the price of failing means for the call blade, when somebody is after it. */
function bladeCost(c: Clash, t: TacticId, team: Crew[], lead: Crew): string {
  if (!c.blade) return '';
  const k = costs(c, TACTICS[t]), drivenOff = c.round >= c.rounds || (team.length <= 1 + k.other && team.every(p => p.hp <= (p.id === lead.id ? k.lead : k.other)));
  if (t === 'hold') return drivenOff ? '. They drive us off, and the call blade breaks' : '. The call blade is safe';
  return drivenOff || t === 'fallback' || c.blade <= BLADE_HARM.failure ? ' and the call blade breaks' : ' and the call blade is hit';
}
function Tactics({ c, views, team, pick }: { c: Clash; views: TacticView[]; team: Crew[]; pick: (t: TacticId, lead?: string) => void }) {
  return <div class="tactics">{views.map(v => { const o = v.who.find(k => k.lead.id === ui.leads[`t_${v.id}`]) ?? v.odds, at = v.who.indexOf(o); return <div key={v.id} class={cx('tactic', !v.open && 'locked', v.id)}>
    <button type="button" class="choose" data-hot={HOT[v.id]} aria-disabled={v.open ? undefined : 'true'} onClick={() => { hideTip(); pick(v.id, o.lead.id); }} {...tip(() => <div class="sum"><p class="why">{v.why || v.text}</p><OddsSum odds={o} /></div>)}>
      <span class="label"><Icon name={v.id} size={20} /><b>{v.name}</b><Key k={HOT[v.id]} /></span>
      <span class="row"><strong class={o.chance >= 65 ? 'good' : o.chance < 45 ? 'bad' : ''}>{o.chance}%</strong><OddsBar odds={o} /></span>
      <small class="gain">{v.id === 'parley' ? 'Ends it' : v.id === 'patch' ? 'Mends a wound' : v.id === 'fallback' ? 'Home, with most of it' : v.hits > 1 ? `Takes ${v.hits} resolve` : 'Takes 1 resolve'}</small><small class="loss">{v.why || `If not: ${v.fails(o.lead)}${bladeCost(c, v.id, team, o.lead)}`}</small>
    </button>
    <button type="button" class="lead" aria-label={`${o.lead.short} leads. Somebody else`} onClick={() => { if (v.who.length < 2) return; hideTip(); set({ leads: { ...ui.leads, [`t_${v.id}`]: v.who[(at + 1) % v.who.length].lead.id } }); }}><Face of={o.lead} size={34} /></button>
  </div>; })}</div>;
}
function Score({ s, c, st }: { s: GameState; c: Clash; st: Stage & { team: Crew[] } }) {
  const f = FOES[c.foe], win = useMemo(() => (c.over ? 0 : forecast(s, c, st, 120)), [c.round, c.resolve, c.foe, c.over]);
  return <div class="score"><Mask id={c.foe} size={84} /><div><h2>{f.name}</h2><p>{f.text}</p><p class="bars"><span>Their resolve <Dots n={c.resolve} of={c.full} class="resolve" /></span><span>Rounds left <Dots n={Math.max(0, c.rounds - c.round + 1)} of={c.rounds} /></span>{c.blade !== undefined && <span class="blade" tabIndex={0} {...tip(() => <p class="why">They are after the blade that opens the gate. A setback damages it, a failure breaks it. Hold the perimeter keeps it safe, as long as they do not drive us off.</p>)}>{c.blade ? 'Call blade' : 'Call blade broken'} <Dots n={c.blade} of={BAL.blade.hits} class="blade" />{c.blade > 0 && ` takes ${c.blade} more`}</span>}{!c.over && <span tabIndex={0} {...tip(() => <p class="why">The chance to win from here, if every round is played sensibly.</p>)}>To win <b class={win >= 60 ? 'good' : win < 40 ? 'bad' : ''}>{win}%</b></span>}</p>{(c.edge || c.shield) && !c.over && <p class="hint">{c.edge ? 'The flank is open: anyone else has it easier now. ' : ''}{c.shield ? 'Whoever leads next cannot be hurt.' : ''}</p>}</div></div>;
}
export const OVER: Record<string, string> = { won: 'They have had enough', talked: 'Talked down', fled: 'We got out', driven: 'Driven back', lost: 'Nobody is left standing' };
export function Round({ s, c }: { s: GameState; c: Clash }) { const l = c.last; useAloud(`${c.foe}${c.round}${c.over}`, l ? l.lines : [FOES[c.foe].opening], l ? peopleOf(s, l.who) : {}, l ? 0.9 : 0.5); if (!l) return <p class="story foe-line">{FOES[c.foe].opening}</p>; return <div class={cx('round', l.band)} key={c.round}><p class="story">{l.band && <b>{BAND[l.band].name}. </b>}{l.text}</p><Changes list={l.changes} /></div>; }

/** What comes after the report of a fight on a planet. */
export function leaveReport(go: () => void) {
  if (!trying()) return <Button kind="gold" hot="Enter" onClick={go}>Go on</Button>;
  return <><p class="story">Was it exciting? Was it clear? Was it too long? What was missing?</p><div class="two"><Button kind="gold" hot="Enter" onClick={tryBattle}>Another one</Button><Button onClick={toTitle}>To the first screen</Button></div></>;
}

export function FieldFight({ s }: { s: GameState }) {
  const f = s.field!, c = f.clash!, st = stageOf(s); if (asks(s)) return <Before s={s} />;
  return <><section class="scene fight" role="dialog" aria-label={`A fight with ${FOES[c.foe].name}`}><header><p class="where"><b>{standing(s).name}</b><span>a fight</span></p><Haul f={f} /></header><Score s={s} c={c} st={st} /><Round s={s} c={c} />{c.over ? <><h3>{OVER[c.over]}</h3>{leaveReport(() => act({ do: 'field_next' }))}</> : <Tactics c={c} views={tacticViews(s, c, st)} team={able(st.team)} pick={(tactic, lead) => act({ do: 'field_fight', tactic, lead })} />}</section><Team s={s} /></>;
  void teamOf; void SKILL_NAME;
}

// ---- somebody at our own door --------------------------------------------------------------------------------------------------
/** Attacks come at night, and the clock on the wall says which one. A fight inside a story leaves the hour to the story. */
function hour(s: GameState): string {
  const d = dayOf(s.second), m = Math.floor(d.part * 24 * 60), two = (n: number): string => String(n).padStart(2, '0');
  return s.raid?.scene ? `week ${s.week}` : `week ${s.week}, ${d.name} ${two(Math.floor(m / 60))}:${two(m % 60)}`;
}
export function RaidScreen({ s }: { s: GameState }) {
  const r = s.raid!, c = r.clash, foe = FOES[r.foe];
  if (r.step === 'muster') return <Muster s={s} />;
  if (r.step === 'over' || (c && c.over)) return <section class="scene fight" role="dialog" aria-label="How it ended"><header><p class="where"><b>Carillon Base</b><span>{hour(s)}</span></p></header><div class="title"><Mask id={r.foe} size={84} /><h2>{r.step === 'over' ? (r.won ? 'The base held' : r.flooded ? 'Chamber purged' : 'They got what they came for') : OVER[c!.over]}</h2></div>{r.lines.length > 0 ? <Changes list={r.lines} /> : c && <Round s={s} c={c} />}<Button kind="gold" hot="Enter" onClick={() => act({ do: 'proceed' })}>{r.step === 'over' ? 'Assess the damage' : 'Go on'}</Button></section>;
  const team = raidTeam(s); return <><section class="scene fight" role="dialog" aria-label={`${foe.name} in the gate chamber`}><header><p class="where"><b>The gate chamber</b><span>{hour(s)}</span></p></header><Score s={s} c={c!} st={{ team }} /><Round s={s} c={c!} /><Tactics c={c!} views={tacticViews(s, c!, { team })} team={able(team)} pick={(tactic, lead) => act({ do: 'raid_fight', tactic, lead })} />{!r.scene && <Flood s={s} />}</section><div class="team">{team.map(m => <div key={m.id} class={cx('mate', m.hp <= 0 && 'down')}><Face of={m} size={58} /><b>{m.short}</b><span class="row"><Icon name={m.role} size={13} /><Health of={m} /><Strain of={m} /></span></div>)}</div></>;
}
function Flood({ s }: { s: GameState }) { return <Button kind="red" icon="wall" class="flood" onClick={() => act({ do: 'last_resort' })} tip={() => <p class="why">The gate chamber is opened to vacuum. It ends at once, and nobody else is hurt. {working(s, 'sluice') ? 'The purge system keeps the damage small.' : 'Without a purge system it tears through half the base, and they still take something.'}</p>}>Purge the chamber</Button>; }
let picked: string[] = [], asked: unknown = null;
/** Who stands behind the door. Already filled in with the best we have. */
function Muster({ s }: { s: GameState }) {
  const r = s.raid!, all = defenders(s), cap = defenderCap(s); if (asked !== r) { asked = r; picked = bestDefenders(s).map(c => c.id); } picked = picked.filter(id => all.some(c => c.id === id)); const odds = holdOdds(s, all.filter(c => !picked.includes(c.id)).map(c => c.id)), foe = FOES[r.foe];
  ui.guard = picked;
  const turn = (id: string) => { picked = picked.includes(id) ? picked.filter(k => k !== id) : [...picked, id].slice(-cap); set({}); };
  return <section class="scene fight muster" role="dialog" aria-label="Hostiles at the gate"><header><p class="where"><b>Carillon Base</b><span>{hour(s)}</span></p></header><div class="title"><Mask id={r.foe} size={96} /><div><h2>Hostiles at the gate</h2><p>{foe.name}. {foe.text}</p></div></div>
    <h3>Who defends it? <small>{picked.length} of {cap}</small></h3><div class="picks">{all.map(c => <button type="button" key={c.id} class={cx('mate', picked.includes(c.id) && 'in')} aria-pressed={picked.includes(c.id)} onClick={() => turn(c.id)}><Face of={c} size={52} /><b>{c.short}</b><span class="row"><Icon name={c.role} size={13} /><Health of={c} /></span></button>)}</div>
    {!r.scene && <p class="facts"><span>Chance to hold</span> <b class={odds >= 60 ? 'good' : odds < 40 ? 'bad' : ''}>{picked.length ? odds : 0}%</b></p>}
    {!all.length ? <Button kind="gold" hot="Enter" onClick={() => act({ do: 'last_resort' })}>Nobody can stand. Open the doors</Button> : <div class="two">{!r.scene && <Flood s={s} />}<Button kind="gold" icon="hold" hot="Enter" no={picked.length ? undefined : 'Somebody has to defend the gate.'} onClick={() => act({ do: 'muster', team: picked })}>Take positions</Button></div>}</section>;
}
