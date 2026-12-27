// The team stands at a gate that stays shut: the call blade is broken. Three ways out, and what each one costs.
import { survival, thereOf, standing, waysOut, type WayOut } from '../core/field.ts';
import { list } from '../core/text.ts';
import { span } from '../core/time.ts';
import type { Expedition, GameState } from '../core/types.ts';
import { Icon } from './icons.tsx';
import { Danger } from './parts.tsx';
import { choiceCard, Haul, Team } from './scene.tsx';
import { act } from './session.ts';

const LABEL: Record<WayOut['how'], string> = { mend: 'Mend the blade', home: 'Have the base open the gate', wait: 'Wait for the reactor' };
const COST: Record<WayOut['how'], (w: WayOut) => string> = { mend: () => 'Once. If it fails, they are shaken.', home: () => 'Takes a charged gate window', wait: w => `Takes ${span(w.wait!)}. Everybody gets more tired.` };
const LEAD = 'w_mend';

export function ShutGate({ s, f }: { s: GameState; f: Expedition }) {
  const w = standing(s), ways = waysOut(s), first = ways.find(o => o.how !== 'mend' && o.reply.ok)?.how, down = thereOf(s).filter(c => c.hp <= 0);
  return <><section class="scene between shutgate" role="dialog" aria-label="The gate stays shut">
    <header><p class="where"><b>{w.name}</b> <Danger tier={w.tier} /></p><Haul f={f} /></header><div class="title"><h2>The gate stays shut</h2></div>
    <p class="story">The call blade is broken. Without it nobody opens this gate from here.</p>
    {down.length > 0 && <p class="story call bad"><Icon name="heart" size={17} /> {list(down.map(c => c.short))} {down.length > 1 ? 'are' : 'is'} down. Waiting makes it worse, and so does work on the blade: {down.map(c => `${survival(s, c).chance}% now, ${survival(s, c, 1).chance}% after`).join('; ')}.</p>}
    <div class="options">{ways.map((o, i) => choiceCard({
      key: o.how, n: i, memory: LEAD, who: (o.reply.ok && o.who) || [], skill: 'craft', open: o.reply.ok, why: o.reply.ok ? undefined : o.reply.why, label: LABEL[o.how], enter: o.how === first,
      meta: () => COST[o.how](o), pick: lead => act({ do: 'open_gate', how: o.how, lead }),
    }))}</div>
  </section><Team s={s} /></>;
}
