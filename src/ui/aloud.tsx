// Reading aloud. A screen says which written lines it shows and who is in them; this starts the voice when the lines appear, stops it
// when they go, and offers one small button to hear them again or to have quiet.
import { useEffect, useRef, useState } from 'preact/hooks';
import { voice, type Who } from '../audio/voice.ts';
import { byId, GRIET } from '../core/people.ts';
import type { Cast } from '../core/text.ts';
import type { GameState } from '../core/types.ts';
import { Button } from './parts.tsx';
import { change, settings, ui } from './session.ts';
import { theatre } from './stage.ts';

/** The people in a text, as the voice wants to know them. */
export const people = (cast: Cast): Who => cast as Who;
export const peopleOf = (s: GameState, ids: Record<string, string> = {}): Who => Object.fromEntries(Object.entries(ids).map(([k, id]) => [k, id === GRIET.id ? GRIET : byId(s, id)]));
/** Whoever speaks moves their mouth, if they are in the picture. */
const talks = (who: string, seconds: number): void => { if (theatre?.film && theatre.place === 'world') theatre.company.say(seconds, who); };
const speak = (lines: readonly string[], who: Who, wait = 0): void => { void voice.say(lines, who, wait, talks); };

/** Read these lines as soon as they are on the screen. `key`: changes when they do. `wait`: seconds, for something that has to land first. */
export function useAloud(key: string, lines: readonly string[] | undefined, who: Who = {}, wait = 0): void {
  const now = useRef({ lines, who }); now.current = { lines, who }; const ready = !ui.busy && !!lines?.length;
  useEffect(() => { if (!ready || !settings.aloud) return; speak(now.current.lines!, now.current.who, wait); return () => voice.stop(); }, [key, ready]);
}
/** Hear it again, or stop. Only there when something has been recorded. */
export function Aloud({ lines, who = {} }: { lines: readonly string[] | undefined; who?: Who }) {
  const [known, tell] = useState(false), [state, turn] = useState(voice.state), key = lines?.join('|') ?? '';
  useEffect(() => { let on = true; tell(false); if (lines?.length) void voice.knows(lines).then(k => { if (on) tell(k); }); return () => { on = false; }; }, [key]);
  useEffect(() => voice.watch(() => turn(voice.state)), []); if (!known || settings.muted || settings.voice <= 0) return null; const on = state !== 'still';
  const press = (): void => { if (on) { voice.stop(); return; } speak(lines!, who); };
  return <Button kind="quiet" icon={on ? 'voice' : 'mute'} hot="v" class="aloud" on={on} label={on ? 'Stop reading' : 'Read this aloud'} onClick={press} tip={() => <p class="why">{on ? 'Stop reading.' : 'Read this aloud.'} {settings.aloud ? 'Scenes are read by themselves. The menu can change that.' : 'Scenes are not read by themselves. The menu can change that.'}</p>} />;
}
/** Are there voices in this version of the game? */
export function useVoices(): boolean { const [on, tell] = useState(false); useEffect(() => { void voice.any().then(tell); }, []); return on; }
/** For the menu: read by itself or not. */
export const readAloud = (on: boolean): void => { change({ aloud: on }); if (!on) voice.stop(); };
