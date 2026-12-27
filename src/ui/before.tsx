// The choice before a fight: lead it on the ground, have it settled at once, or take it tactic by tactic. Only with ?battle, docs/BATTLES.md.
import { useMemo } from 'preact/hooks';
import { FOES } from '../content/foes.ts';
import { autoChance } from '../core/battle/auto.ts';
import { canLead } from '../core/battle/battle.ts';
import { standing } from '../core/field.ts';
import type { Clash, GameState } from '../core/types.ts';
import { useAloud } from './aloud.tsx';
import { Button, Mask } from './parts.tsx';
import { Haul, Team } from './scene.tsx';
import { act, set, trial } from './session.ts';

/** Fights the player has chosen to take tactic by tactic. They are not asked again. */
const byTactic = new WeakSet<Clash>();
export const asks = (s: GameState): boolean => trial && canLead(s) && !byTactic.has(s.field!.clash!);

export function Before({ s }: { s: GameState }) {
  const f = s.field!, c = f.clash!, foe = FOES[c.foe], win = useMemo(() => autoChance(s), [c]);
  useAloud(`${c.foe}${c.round}${c.over}`, [foe.opening], {}, 0.5);
  const tactics = (): void => { byTactic.add(c); set({}); };
  return <><section class="scene fight before" role="dialog" aria-label={`A fight with ${foe.name}`}><header><p class="where"><b>{standing(s).name}</b><span>a fight</span></p><Haul f={f} /></header>
    <div class="score"><Mask id={c.foe} size={84} /><div><h2>{foe.name}</h2><p>{foe.text}</p></div></div><p class="story foe-line">{foe.opening}</p>
    <div class="two"><Button hot="1" no="The battle on the ground is not ready yet."><b>Lead it yourself</b><small>On the ground, one at a time. About six turns.</small><small>Not ready yet, so it cannot be chosen.</small></Button><Button kind="gold" hot="2" onClick={() => act({ do: 'auto' })}><b>Auto resolve</b><small>Over in a moment.</small><small>To win {win}%</small></Button></div>
    <Button kind="quiet" hot="3" class="small by-tactic" onClick={tactics}>Tactic by tactic</Button>
  </section><Team s={s} /></>;
}
