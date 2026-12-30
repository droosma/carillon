// What an outpost becomes: the word from somebody there, the four cards, and what one sees of it afterwards.
import { BAL } from '../content/balance.ts';
import { POWERS } from '../content/powers.ts';
import { PURPOSES } from '../content/purposes.ts';
import { WORKS } from '../content/works.ts';
import { working } from '../core/ground.ts';
import { connects } from '../core/map.ts';
import { byId } from '../core/people.ts';
import { buildingsOf, purposeIds, purposeReply, purposeTerms, resident, shareOf, type Terms } from '../core/purpose.ts';
import { span, weeks, WEEK } from '../core/time.ts';
import type { Crew, GameState, PurposeId, World } from '../core/types.ts';
import { nameless } from '../view/life-works.ts';
import { Icon } from './icons.tsx';
import { back, openPanel } from './map.tsx';
import { Button, cx, Face, hideTip, Sheet } from './parts.tsx';
import { act, set, ui } from './session.ts';
import './purpose.css';

const P = BAL.purpose;
export const signOf = (id: PurposeId): string => `p_${id}`;
export const PurposeName = ({ id, size = 14 }: { id: PurposeId; size?: number }) => <><Icon name={signOf(id)} size={size} />{PURPOSES[id].name}</>;
/** The first person one sees walking about at the outpost. */
export const somebodyAt = (w: World): ReturnType<typeof nameless> => nameless((w.planets[0].look * 3 + 1) % 91, 'hand');
export const openChoice = (world: number): void => openPanel('purpose', { purpose: { world, sure: '', lives: '' } });
export const spare = (s: GameState): Crew[] => s.crew.filter(c => c.state === 'ready' && !c.far).sort((a, b) => a.level - b.level);
export const chosenToLive = (s: GameState): Crew | undefined => spare(s).find(c => c.id === ui.purpose.lives) ?? spare(s)[0];

const num = (v: number): string => `${Math.round(v * 10) / 10}`;
/** What it brings here, in numbers from the rules. */
export function givesLines(s: GameState, id: PurposeId, t: Terms): string[] {
  if (!t.share) return ['Nothing more: we have two already.'];
  if (id === 'research') {
    const list = [t.insight > 0 ? `+${num(t.insight)} Research a week from the ${WORKS.mast.name.toLowerCase()}s here` : '', t.findings > 0 ? `+${num(t.findings)} findings a week from the ${WORKS.field_lab.name.toLowerCase()}s here` : ''].filter(Boolean);
    return list.length ? list : [`Nothing until a ${WORKS.field_lab.name.toLowerCase()} or a ${WORKS.mast.name.toLowerCase()} here has something to bring.`];
  }
  if (id === 'haven') return [t.rest === 1 ? 'A rest there heals every wound and takes all strain' : 'A rest there takes half the wounds and strain, rounded up', 'A team at a gate that reaches it can go there, and go on'];
  if (id === 'listening') return [t.share === 1 ? `We hear of an attack ${t.warning} days ahead` : `We hear of an attack ${t.warning} days earlier than with one`, 'Those that our Echo brings, not those of a story'];
  return [`+${num(t.influence)} Influence a week`, `About every ${num(t.goodsEvery / WEEK)} weeks a kit or a relic we cannot make, or ${BAL.kitSpare} Supply when none is left`];
}
/** What it costs, here. */
export function costLines(id: PurposeId, t: Terms, who?: Crew): string[] {
  if (id === 'research') return [`${who ? who.short : 'One of the crew'} lives there, goes on no missions and guards no gate`];
  if (id === 'haven') return [`${t.supply} Supply a week`, 'Going there costs Supply, as any gate does'];
  if (id === 'listening') return [`+${t.echo} Echo a week`];
  return [`${POWERS[t.against!].name} likes us less: \u2212${P.trade.dislike}`];
}

/** The face of whoever would go and live there. A click gives the next. */
function Lives({ s, who }: { s: GameState; who: Crew }) {
  const list = spare(s), next = (): void => { hideTip(); set({ purpose: { ...ui.purpose, lives: list[(list.indexOf(who) + 1) % list.length].id } }); };
  return <button type="button" class="p-who" onClick={next} aria-label={`${who.short}. Somebody else`}><Face of={who} size={34} /><span><b>{who.short}</b><small>{list.length > 1 ? 'Somebody else' : 'Nobody else is free'}</small></span></button>;
}

function Card({ s, w, id }: { s: GameState; w: World; id: PurposeId }) {
  const who = id === 'research' ? chosenToLive(s) : undefined, t = purposeTerms(s, w, id), r = purposeReply(s, w, id, who?.id), sure = ui.purpose.sure === id;
  const pick = (): void => {
    if (!r.ok) return; if (!sure) { set({ purpose: { ...ui.purpose, sure: id } }); return; }
    if (act({ do: 'purpose', world: w.i, purpose: id, ...(who ? { crew: who.id } : {}) }).ok) { set({ purpose: { ...ui.purpose, sure: '' } }); back(); }
  };
  return <article class={cx('p-card', `p-${id}`, !r.ok && 'no')} aria-label={PURPOSES[id].name}>
    <h3><PurposeName id={id} size={20} /></h3><p class="story">{PURPOSES[id].gives}.</p>
    <ul class="p-gives">{givesLines(s, id, t).map(l => <li key={l}>{l}</li>)}</ul>
    <p class="p-label">Costs</p><ul class="p-costs">{costLines(id, t, who).map(l => <li key={l}>{l}</li>)}</ul>
    {who && <Lives s={s} who={who} />}
    {r.ok && r.note && <p class="hint late">{r.note}</p>}{!r.ok && <p class="hint late">{r.why}</p>}
    <Button wide kind={sure ? 'gold' : 'plain'} class="p-choose" no={r.ok ? undefined : r.why} onClick={pick}>{sure ? 'Press again: it stays' : 'Choose'}</Button>
  </article>;
}

export function PurposeChoice({ s }: { s: GameState }) {
  const w = s.worlds[ui.purpose.world];
  return <Sheet class="p-sheet" title={`What shall ${w.name} become?`} sub="One of four, and it stays that." onClose={back}>
    <div class="p-cards">{purposeIds.map(id => <Card key={id} s={s} w={w} id={id} />)}</div>
  </Sheet>;
}

function Resident({ s, w }: { s: GameState; w: World }) {
  const c = resident(s, w), next = chosenToLive(s), no = !working(w) ? 'The outpost has to be running.' : undefined;
  return <div class="p-resident">
    {c ? <><p class="p-lives"><Face of={c} size={34} /><span><b>{c.name}</b> lives on {w.name}, and goes on no missions.</span></p>
      <Button class="small" icon="back" onClick={() => act({ do: 'call_back', world: w.i })}>Call {c.short} back</Button></>
      : <p class="hint late">Nobody lives there, so it brings nothing.</p>}
    {next && <><Lives s={s} who={next} /><Button class="small" icon="crew" no={no} onClick={() => act({ do: 'settle_in', world: w.i, crew: next.id })}>{c ? `${next.short} takes over` : `${next.short} moves in`}</Button></>}
    <p class="hint">Whoever comes back is home after {span(weeks(P.back))}.</p>
  </div>;
}

/** In the panel of a system and of its planets: what the outpost is, or could be. */
export function PurposeBox({ s, w }: { s: GameState; w: World }) {
  const id = w.purpose?.id;
  if (w.silent) return id ? <p class="hint late">Our {PURPOSES[id].name.toLowerCase()} there is lost.</p> : null;
  if (!id) {
    if (w.station !== 1) return null; const n = buildingsOf(w);
    return n < P.buildings ? <p class="hint">With {P.buildings} buildings in this system the outpost can become something. {n} {n === 1 ? 'stands' : 'stand'}.</p>
      : <Button wide icon="way" class="decide" onClick={() => openChoice(w.i)}>Decide what this outpost becomes</Button>;
  }
  const on = working(w), lived = id !== 'research' || !!resident(s, w), t = purposeTerms(s, w, id);
  return <div class={`waybox purposebox p-${id}`}><h3><PurposeName id={id} size={18} /></h3>
    {!on && <p class="hint late">Silent: out of action until the outpost runs again.</p>}
    {on && lived && <><ul class="p-gives">{givesLines(s, id, t).map(l => <li key={l}>{l}</li>)}</ul>{id !== 'research' && <><p class="p-label">Costs</p><ul class="p-costs">{costLines(id, t).map(l => <li key={l}>{l}</li>)}</ul></>}</>}
    {id === 'research' && <Resident s={s} w={w} />}
  </div>;
}

/** Way houses whose gates the gate of this system reaches. */
export const wayHouses = (s: GameState, from: World): World[] => s.worlds.filter(w => shareOf(s, w, 'haven') > 0 && connects(s, from, w));
export const livesOn = (s: GameState, id: string): string => { const c = byId(s, id); return c?.state === 'posted' ? s.worlds[c.post!].name : ''; };
