// What a number of the top bar is: Echo, Mandate and Integrity are brought up once, and all of them say it to whoever asks.
import { EARS, NUMBERS, type NumberId } from '../content/numbers.ts';
import { shown } from '../core/adviser.ts';
import type { GameState } from '../core/types.ts';
import { Button, hideTip, Mask } from './parts.tsx';
import { act, explaining, game, newNumber, set, ui } from './session.ts';

/** From how much Echo on what can happen. */
export const Ears = ({ echo }: { echo: number }) => <>{EARS.map(([n, t]) => <p key={n} class={echo >= n ? 'bad' : ''}><span>From {n} {t}</span></p>)}</>;
/** Asking counts as hearing it: its card does not come any more. */
export function explain(id: NumberId): void {
  hideTip(); if (!ui.explain && newNumber() === id) return;
  heard(id); set({ explain: id });
}
/** It has lit up, or somebody asked. */
export function heard(id: NumberId): void { if (!game().flags[`met_${id}`]) act({ do: 'meet', number: id }); }
function understood(id: NumberId): void { if (!ui.explain && newNumber() === id) act({ do: 'meet', number: id, card: true }); set({ explain: '' }); }
const research = (): void => set({ explain: '', panel: 'research', world: -1, plan: null, slot: null });
export function Explain({ s }: { s: GameState }) {
  const id = explaining(); if (!id) return null; const fresh = !ui.explain, { name, text, more } = NUMBERS[id];
  return <section class="morning meet" role="dialog" aria-label={name}><header><Mask id="griet" size={44} /><div><small>Colonel Haverkamp</small><h2>{name}</h2></div></header><p class="story">{text}</p>
    {!fresh && (more || id === 'echo') && <div class="sum">{more && <small>{more}</small>}{id === 'echo' && <Ears echo={s.echo} />}</div>}
    {!fresh && id === 'insight' && ui.panel !== 'research' && shown(s, 'research') && <Button wide icon="research" onClick={research}>Open research</Button>}
    <Button kind="gold" wide hot="Enter" onClick={() => understood(id)}>Understood</Button></section>;
}
