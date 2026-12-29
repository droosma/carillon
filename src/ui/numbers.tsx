// What a number of the top bar is: said once, when it first appears, and again to whoever asks.
import { EARS, NUMBERS, type NumberId } from '../content/numbers.ts';
import { shown, toMeet } from '../core/adviser.ts';
import type { GameState } from '../core/types.ts';
import { Button, hideTip, Mask } from './parts.tsx';
import { act, explaining, game, newNumber, set, ui } from './session.ts';

/** From how much Echo on what can happen. */
export const Ears = ({ echo }: { echo: number }) => <>{EARS.map(([n, t]) => <p key={n} class={echo >= n ? 'bad' : ''}><span>From {n} {t}</span></p>)}</>;
export function explain(id: NumberId): void { hideTip(); set({ explain: id }); }
function understood(id: NumberId): void { if (toMeet(game()) === id) act({ do: 'meet', number: id }); set({ explain: '' }); }
const research = (): void => set({ explain: '', panel: 'research', world: -1, plan: null, slot: null });
export function Explain({ s }: { s: GameState }) {
  const id = explaining(); if (!id) return null; const fresh = !!newNumber(), { name, text, more } = NUMBERS[id];
  return <section class="morning meet" role="dialog" aria-label={name}><header><Mask id="griet" size={44} /><div><small>Colonel Haverkamp</small><h2>{name}</h2></div></header><p class="story">{text}</p>
    {!fresh && (more || id === 'echo') && <div class="sum">{more && <small>{more}</small>}{id === 'echo' && <Ears echo={s.echo} />}</div>}
    {!fresh && id === 'insight' && ui.panel !== 'research' && shown(s, 'research') && <Button wide icon="research" onClick={research}>Open research</Button>}
    <Button kind="gold" wide hot="Enter" onClick={() => understood(id)}>Understood</Button></section>;
}
