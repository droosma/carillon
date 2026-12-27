// The team stands at a gate that stays shut: the call blade is broken. Three ways out, and what each one costs.
import { survival, teamOf, standing, waysOut, type WayOut } from '../core/field.ts';
import { list } from '../core/text.ts';
import { span } from '../core/time.ts';
import type { Expedition, GameState } from '../core/types.ts';
import { Icon } from './icons.tsx';
import { cx, Danger, Face, hideTip, Key, OddsBar, OddsSum, tip } from './parts.tsx';
import { Haul, Team } from './scene.tsx';
import { act, set, ui } from './session.ts';

const LABEL: Record<WayOut['how'], string> = { mend: 'Mend the blade', home: 'Have the base open the gate', wait: 'Wait for the reactor' };
const COST: Record<WayOut['how'], (w: WayOut) => string> = { mend: () => 'Once. If it fails, they are shaken.', home: () => 'Takes a charged gate window', wait: w => `Takes ${span(w.wait!)}. Everybody gets more tired.` };
const LEAD = 'w_mend';

export function ShutGate({ s, f }: { s: GameState; f: Expedition }) {
  const w = standing(s), ways = waysOut(s), first = ways.find(o => o.how !== 'mend' && o.reply.ok)?.how, down = teamOf(s).filter(c => c.hp <= 0);
  return <><section class="scene between shutgate" role="dialog" aria-label="The gate stays shut">
    <header><p class="where"><b>{w.name}</b> <Danger tier={w.tier} /></p><Haul f={f} /></header><div class="title"><h2>The gate stays shut</h2></div>
    <p class="story">The call blade is broken. Without it nobody opens this gate from here.</p>
    {down.length > 0 && <p class="story call bad"><Icon name="heart" size={17} /> {list(down.map(c => c.short))} {down.length > 1 ? 'are' : 'is'} down. Waiting makes it worse, and so does work on the blade: {down.map(c => `${survival(s, c).chance}% now, ${survival(s, c, 1).chance}% after`).join('; ')}.</p>}
    <div class="options">{ways.map((o, i) => {
      const who = o.reply.ok ? o.who : undefined, odds = who ? who.find(k => k.lead.id === ui.leads[LEAD]) ?? who[0] : null, key = `${i + 1}`;
      const other = (): void => { if (!who || who.length < 2) return; hideTip(); set({ leads: { ...ui.leads, [LEAD]: who[(who.indexOf(odds!) + 1) % who.length].lead.id } }); };
      return <div key={o.how} class={cx('option', !o.reply.ok && 'locked', !odds && 'sure')} style={{ '--n': i } as preact.CSSProperties}>
        {odds && <button type="button" class="lead" aria-label={`${odds.lead.short} leads. Somebody else`} onClick={other} {...tip(() => <div class="sum"><OddsSum odds={odds} skill="craft" /></div>)}><Face of={odds.lead} size={46} /><em>{odds.lead.short}</em></button>}
        <button type="button" class="choose" data-hot={o.how === first ? `${key} Enter` : key} aria-disabled={o.reply.ok ? undefined : 'true'} onClick={() => { hideTip(); act({ do: 'open_gate', how: o.how, lead: odds?.lead.id }); }}>
          <span class="label"><Key k={key} />{o.how === first && <Key k="Enter" />}<b>{LABEL[o.how]}</b>{odds && <strong class={odds.chance >= 65 ? 'good' : odds.chance < 45 ? 'bad' : ''}>{odds.chance}%</strong>}</span>
          {odds && <OddsBar odds={odds} />}
          <span class="meta">{COST[o.how](o)}{!o.reply.ok && <i class="loss">{o.reply.why}</i>}</span>
        </button>
      </div>;
    })}</div>
  </section><Team s={s} /></>;
}
