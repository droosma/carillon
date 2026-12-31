// Gathers every written scene in one place.
import type { Encounter, Episode, Scene, StationEvent } from '../core/types.ts';
import { CALLS } from './calls.ts';
import { encounters as anywhere } from './scenes/anywhere.ts';
import { encounters as basics } from './scenes/basics.ts';
import { events as cardsAway } from './scenes/cards_away.ts';
import { events as cardsHome } from './scenes/cards_home.ts';
import { encounters as coda } from './scenes/coda.ts';
import { encounters as cultures } from './scenes/cultures.ts';
import { scenes as epilogues } from './scenes/epilogues.ts';
import { encounters as fights } from './scenes/fights.ts';
import { episodes as finales } from './scenes/finales.ts';
import { encounters as green } from './scenes/green.ts';
import { encounters as grey } from './scenes/grey.ts';
import { encounters as owners } from './scenes/owners.ts';
import { episodes as personal } from './scenes/personal.ts';
import { episodes as season1 } from './scenes/season1.ts';
import { episodes as season2 } from './scenes/season2.ts';
import { episodes as season3 } from './scenes/season3.ts';

export const ENCOUNTERS: Encounter[] = [...basics, ...anywhere, ...green, ...grey, ...owners, ...cultures, ...fights, ...coda];
export const EVENTS: StationEvent[] = [...cardsHome, ...cardsAway];
export const EPISODES: Episode[] = [...season1, ...season2, ...season3, ...finales, ...personal];
export { CALLS };
export const SCENES: Record<string, Scene> = Object.fromEntries([...ENCOUNTERS, ...EVENTS, ...EPISODES, ...CALLS, ...epilogues].map(s => [s.id, s]));
