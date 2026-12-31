// A situation, two to five things you could do about it, and what came of it. The same panel serves encounters on other planets,
// cards, episodes and personal scenes.
import { BAL } from '../content/balance.ts';
import { KITS, RELICS } from '../content/gear.ts';
import { ARRIVE, HOME } from '../content/voices.ts';
import { callOf, stageFor } from '../core/calls.ts';
import { optionViews, preview, stageOf, standing, survival, teamChance, teamOf, thereOf } from '../core/field.ts';
import { castOf, sceneLines, sceneOf, sceneText, type OptionView, type Stage } from '../core/scene.ts';
import type { Odds } from '../core/checks.ts';
import { list } from '../core/text.ts';
import { span } from '../core/time.ts';
import type { Change, Crew, Expedition, GameState, Outcome, Res, SceneRun, Skill } from '../core/types.ts';
import { Aloud, people, peopleOf, useAloud } from './aloud.tsx';
import { Icon } from './icons.tsx';
import { BAND, Button, Changes, Crest, cx, Danger, Dots, Face, Health, hideTip, Key, Mask, OddsBar, OddsSum, ResTag, SKILL_NAME, Strain, tip } from './parts.tsx';
import { act, set, ui } from './session.ts';
import { ShutGate } from './blade.tsx';
import { AtGate } from './onward.tsx';
import { faceOf } from './stage.ts';
import { callerAt } from './purpose.tsx';

// ---- the choices -----------------------------------------------------------------------------------------------------------
/** The face of who leads. A click gives the next best, round and round. */
function leadButton(id: string, who: Odds[], odds: Odds, skill: Skill | null) {
  const other = (): void => { if (who.length < 2) return; hideTip(); set({ leads: { ...ui.leads, [id]: who[(who.indexOf(odds) + 1) % who.length].lead.id } }); };
  return <button type="button" class="lead" aria-label={`${odds.lead.short} leads. Somebody else`} onClick={other} {...tip(() => <div class="sum"><OddsSum odds={odds} skill={skill} />{who.length > 1 && <small>Click for somebody else: {who.filter(k => k !== odds).map(k => `${k.lead.short} ${k.chance}%`).join(', ')}.</small>}</div>)}><Face of={odds.lead} size={46} /><em>{odds.lead.short}</em></button>;
}
interface Choice { key: string; n: number; /** Where the choice of who leads is kept. */ memory: string; who: Odds[]; skill: Skill | null; open: boolean; why?: string; label: string; /** Enter takes it too. */ enter?: boolean; meta: (lead?: Crew) => preact.ComponentChildren; crests?: preact.ComponentChildren; pick: (lead?: string) => void }
/** The card of one choice, with the face of who leads beside it. */
export function choiceCard({ key, n, memory, who, skill, open, why, label, enter, meta, crests, pick }: Choice) {
  const odds = who.find(k => k.lead.id === ui.leads[memory]) ?? who[0] ?? null, tone = !odds ? '' : odds.chance >= 65 ? 'good' : odds.chance < 45 ? 'bad' : '', num = `${n + 1}`;
  return <div key={key} class={cx('option', !open && 'locked', !odds && 'sure')} style={{ '--n': n } as preact.CSSProperties}>
    {odds && leadButton(memory, who, odds, skill)}
    <button type="button" class="choose" data-hot={enter ? `${num} Enter` : num} aria-disabled={open ? undefined : 'true'} onClick={() => { hideTip(); pick(odds?.lead.id); }} {...(odds ? tip(() => <OddsSum odds={odds} skill={skill} />) : why ? tip(() => <p class="why">{why}</p>) : {})}>
      <span class="label"><Key k={num} />{enter && <Key k="Enter" />}<b>{label}</b>{odds && <strong class={tone}>{odds.chance}%</strong>}</span>
      {odds && <OddsBar odds={odds} />}
      <span class="meta">{meta(odds?.lead)}{!open && why && <i class="loss">{why}</i>}</span>
      {crests}
    </button>
  </div>;
}
export function Choices({ views, pick }: { views: OptionView[]; pick: (id: string, lead?: string) => void }) {
  return <div class="options">{views.map((o, i) => choiceCard({
    key: o.id, n: i, memory: o.id, who: o.who, skill: o.skill, open: o.open, why: o.why, label: o.label, pick: lead => pick(o.id, lead),
    meta: lead => <>{o.skill && <i class="skill"><Icon name={o.skill} size={14} />{SKILL_NAME[o.skill]}</i>}{o.cost.map(([r, n]) => <i key={r} class="cost">Costs <ResTag res={r} n={n} /></i>)}{o.reward && <i class="gain">{o.reward}</i>}{lead && o.fails(lead) && <i class="loss">If not: {o.fails(lead)}</i>}</>,
    crests: o.crests.length > 0 && <span class="crests">{o.crests.map(c => <Crest key={c.id} id={c.id} size={20} v={c.v} />)}</span>,
  }))}</div>;
}
/** What came of it. The needle runs along the bar before the words appear. */
export function Result({ last, next, label = 'Go on' }: { last: Outcome; next: () => void; label?: string }) {
  const lead = last.band && last.chance ? last : null, triumph = Math.round(last.chance * BAL.triumph), setback = Math.round(last.chance + (100 - last.chance) * BAL.setback);
  return <div class={cx('result', last.band ?? 'sure')} key={`${last.option}${last.roll}`}>
    <p class="did">{last.label}</p>
    {lead && <div class="roll"><OddsBar odds={{ chance: last.chance, triumph, setback }} roll={last.roll} /><b>{BAND[last.band!].name}</b></div>}
    <p class="story">{last.text}</p>
    <Changes list={last.changes} />
    <Button kind="gold" hot="Enter" onClick={next}>{label}</Button>
  </div>;
}
function Panel({ s, run, st, head, pick, next, later, first, caller }: { s: GameState; run: SceneRun; st: Stage; head: preact.ComponentChildren; pick: (id: string, lead?: string) => void; next: () => void; later?: () => void; /** What is said on arrival, before anything else. */ first?: { line: string; a?: Crew }; caller?: Parameters<typeof Face>[0]['of'] }) {
  const scene = sceneOf(run.scene), who = faceOf(run), { last } = run, lines = last ? last.lines : [...(first ? [first.line] : []), ...sceneLines(s, run, st)], cast = last ? peopleOf(s, last.who) : { ...people(castOf(s, run)), a: first?.a };
  useAloud(`${run.scene}|${run.node}|${last ? `${last.option}${last.roll}` : ''}`, lines, cast, last?.band ? 1 : 0.5);
  return <section class={cx('scene', run.episode && 'episode')} role="dialog" aria-label={scene.title}>
    <header>{head}</header>
    <div class="title">{caller ? <Face of={caller} size={76} /> : who && <Mask id={who} size={84} />}<h2>{scene.title}</h2><Aloud lines={lines} who={cast} /></div>
    {run.last ? <Result last={run.last} next={next} /> : <><p class="story" key={run.node}>{sceneText(s, run, st)}</p><Choices views={optionViews(s, run, st)} pick={pick} /></>}
    {later && !run.last && <Button kind="quiet" hot="Escape" class="later" onClick={later}>Think about it</Button>}
  </section>;
}

// ---- out there --------------------------------------------------------------------------------------------------------------
export function Haul({ f }: { f: Expedition }) {
  const h = f.haul, res = (Object.entries(h.res) as [Res, number][]).filter(([, n]) => n > 0); if (!res.length && !h.relics.length && !h.kits.length && !h.chords && !h.study) return <span class="haul none">Nothing carried yet</span>;
  return <span class="haul" aria-label="What the team carries">{res.map(([r, n]) => <ResTag key={r} res={r} n={n} />)}{h.relics.map(r => <i key={r} {...tip(() => <div class="sum"><b>{RELICS[r].name}</b><small>{RELICS[r].text}</small></div>)}><Icon name="relic" size={17} /></i>)}{h.kits.map(k => <i key={k} {...tip(() => <div class="sum"><b>{KITS[k].name}</b><small>{KITS[k].gives}</small></div>)}><Icon name="kit" size={17} /></i>)}{h.chords > 0 && <i><Icon name="chord" size={17} />{h.chords}</i>}{h.study > 0 && <i><Icon name="research" size={17} />{h.study}</i>}</span>;
}
export function Team({ s }: { s: GameState }) { return <div class="team" role="group" aria-label="The team">{thereOf(s).map(c => { const down = c.hp <= 0; return <div key={c.id} class={cx('mate', down && 'down')} {...(down ? tip(() => { const v = survival(s, c); return <div class="sum"><b>{c.short} is down</b>{v.parts.map((p, i) => <p key={i} class={p.v < 0 ? 'bad' : 'good'}><span>{p.label}</span><i>{p.v > 0 ? '+' : ''}{p.v}</i></p>)}<p class="total"><span>Lives, if we go home now</span><i>{v.chance}%</i></p></div>; }) : {})}><Face of={c} size={58} /><b>{c.short}</b><span class="row"><Icon name={c.role} size={13} /><Health of={c} /><Strain of={c} /></span>{down && <em>down, {survival(s, c).chance}%</em>}</div>; })}</div>; }
function Where({ s, f }: { s: GameState; f: Expedition }) { const w = standing(s); return <><p class="where"><b>{w.name}</b> <Danger tier={w.tier} />{f.wayHome ? <span>on the way back</span> : f.stages > 1 && <span class="stage"><Dots n={f.stage} of={f.stages} /></span>}</p><Haul f={f} /></>; }

export function Field({ s }: { s: GameState }) {
  const f = s.field!, st = stageOf(s); if (f.step === 'over') return <Home s={s} f={f} />; if (f.step === 'between') return <Between s={s} f={f} />; if (f.step === 'gate') return <AtGate s={s} f={f} />; if (f.step === 'shut') return <ShutGate s={s} f={f} />; if (!f.run) return null; const w = standing(s), first = f.stage <= 1 && !f.run.last && !f.wayHome, told = first ? ARRIVE[w.biome][(w.look + s.week) % ARRIVE[w.biome].length] : '', a = thereOf(s)[w.look % thereOf(s).length], line = told.replace(/\{a\}/g, a.short);
  return <><Panel s={s} run={f.run} st={st} head={<Where s={s} f={f} />} pick={(option, lead) => act({ do: 'field_choose', option, lead })} next={() => act({ do: 'field_next' })} first={told ? { line: told, a } : undefined} />{line && <p class="arrive" key={w.look}>{line}</p>}<Team s={s} /></>;
}
const HARD: [number, string][] = [[4, 'much harder than the last'], [2, 'harder than usual'], [0, 'about as hard as you would expect'], [-9, 'easier than usual']];
/** Go on, or go home with what there is. */
function Between({ s, f }: { s: GameState; f: Expedition }) {
  const n = preview(s), w = standing(s), team = thereOf(s), up = team.filter(c => c.hp > 0), chance = n ? Math.max(5, Math.min(95, teamChance(s, w, up, f.approach, f.kits) - n.pip * BAL.perPoint)) : 0, down = team.filter(c => c.hp <= 0), pay = BAL.pay.stage[Math.min(f.stage, BAL.pay.stage.length - 1)] / BAL.pay.stage[Math.max(0, f.stage - 1)];
  return <><section class="scene between" role="dialog" aria-label="Press on, or pull out">
    <header><Where s={s} f={f} /></header><div class="title"><h2>Press on, or pull out?</h2></div>
    {n && <p class="story">{n.fight ? 'Movement ahead. Somebody is waiting for us, and they are armed.' : `Next on the scanner: ${list(n.tags.slice(0, 2).map(t => TAG[t] ?? t)) || 'something it cannot name'}.`} It looks {HARD.find(([k]) => n.pip >= k)![1]}.</p>}
    <div class="facts"><p><span>Usual chance</span><b class={chance >= 65 ? 'good' : chance < 45 ? 'bad' : ''}>{chance}%</b></p><p><span>Worth</span><b class="good">{Math.round((pay - 1) * 100)}% more than the last</b></p><p><span>If it goes wrong</span><b class="bad">{n && n.peril >= 5 ? 'somebody may not get up' : n && n.peril >= 3 ? 'two wounds, or worse' : 'a wound'}</b></p></div>
    {down.length > 0 && <p class="story call bad"><Icon name="heart" size={17} /> {list(down.map(c => c.short))} {down.length > 1 ? 'are' : 'is'} down. Every step further makes it worse: {down.map(c => `${survival(s, c).chance}% now, ${survival(s, c, 1).chance}% after the next`).join('; ')}.</p>}
    <p class="hint">Pulling out keeps everything. If the team is driven back, half of it is lost.</p>
    <div class="two"><Button kind={down.length || chance < 45 ? 'gold' : 'plain'} icon="way" hot="h" onClick={() => act({ do: 'come_home' })}>Back to the gate</Button><Button kind={down.length || chance < 45 ? 'plain' : 'gold'} icon="next" hot="Enter" onClick={() => act({ do: 'press_on' })}>Press on, {f.stage + 1} of {f.stages}</Button></div>
  </section><Team s={s} /></>;
}
const TAG: Record<string, string> = { combat: 'hostiles', stealth: 'patrols', lattice: 'gate technology', law: 'Reign law', medical: 'life signs, weak ones', hazard: 'unstable ground', tech: 'active machinery', talk: 'a transmission', trade: 'somebody who wants to deal', beast: 'something large and alive', climb: 'a vertical drop', ruin: 'ancient structures' };
/** Back at the gate: what the trip was worth. */
function Home({ s, f }: { s: GameState; f: Expedition }) {
  const r = f.report!, team = teamOf(s), lost = team.some(c => c.state === 'dead' || c.state === 'missing'), hurt = team.some(c => c.state === 'hurt'), kind = lost ? 'lost' : r.routed ? 'driven' : hurt ? 'hurt' : 'well', who = team.find(c => c.state === 'hurt') ?? team[0], told = HOME[kind][(s.stats.trips + f.world) % HOME[kind].length], line = told.replace(/\{a\}/g, who?.short ?? 'Somebody'); useAloud(`home${s.stats.trips}`, [told], { a: who }, 0.4);
  // however long it took to decide, this is what goes by at home
  const took: Change = { text: `At home that took ${span(Math.max(1, f.stage + (f.before ?? 0)) * BAL.clock.situation)}`, tone: 'plain', kind: 'clock' };
  return <section class={cx('scene over', kind)} role="dialog" aria-label={r.title}><header><p class="where"><b>{standing(s).name}</b><span>week {s.week}</span></p></header><div class="title"><h2>{r.title}</h2></div><p class="story">{line}</p><Changes list={[...r.lines, took]} /><Button kind="gold" hot="Enter" onClick={() => act({ do: 'field_close' })}>Debrief done</Button></section>;
}

// ---- at home ----------------------------------------------------------------------------------------------------------------
export function StationScene({ s, run, card }: { s: GameState; run: SceneRun; card?: number }) {
  const scene = sceneOf(run.scene) as { personal?: string; finale?: boolean; season?: number };
  const w = callOf(run.scene) ? s.worlds[run.world] : undefined;
  return <Panel s={s} run={run} st={stageFor(s, run)} caller={w && callerAt(s, w)} head={<p class="where"><b>{w ? w.name : 'Carillon Base'}</b><span>{w ? `calling, week ${s.week}` : run.episode && scene.personal ? 'a quiet moment' : `week ${s.week}`}</span></p>} pick={(option, lead) => act({ do: 'answer', option, lead })} next={() => act({ do: 'proceed' })} later={card !== undefined ? () => act({ do: 'close_card' }) : undefined} />;
}
