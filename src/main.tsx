// Starts everything: the picture, the interface, the keys.
import { render } from 'preact';
import './ui/fonts.css';
import './ui/style.css';
import { App } from './ui/app.tsx';
import { connect } from './ui/cloud.ts';
import { startClock } from './ui/beat.ts';
import { listen } from './ui/keys.ts';
import { back, openWorld } from './ui/map.tsx';
import { chooseStop } from './ui/onward.tsx';
import { choosePlot, leaveLand, openLand } from './ui/land.tsx';
import { act, begin, game, loadText, playing, redraw, saveText, set, trying, ui } from './ui/session.ts';
import { forget, loadRest, openTheatre, theatre, wire } from './ui/stage.ts';
import { setPart } from './ui/title.tsx';

if (import.meta.env.DEV) (window as unknown as { __c: unknown }).__c = { act, game, set, ui, openWorld, get theatre() { return theatre; }, begin: (seed: number, weeks = 0) => { forget(); begin('standard', weeks > 0, seed); if (weeks) game().week = 1; set({ stage: 'game' }); } }; // for scripts that play the game
interface Hot { data?: Kept; snapshot?: (f: () => unknown) => void; ready?: (f: (d: Kept) => void) => unknown }
interface Kept { save?: string; /** How fast the clock was running. */ speed?: 0 | 1 | 2 | 3 }
const hot = (window as unknown as { claude?: { hot?: Hot } }).claude?.hot;
void connect();
render(<App />, document.getElementById('app')!); listen(); startClock();
try {
  await openTheatre(document.getElementById('view') as HTMLCanvasElement, p => { setPart(p); redraw(); });
  wire(h => (ui.leap ? chooseStop(game(), h.i, h.planet) : openWorld(h.i, h.planet)), i => set({ slot: i === ui.slot || i < -1 ? null : i }), () => (ui.leap ? undefined : ui.land ? leaveLand() : back()), i => choosePlot(i), openLand, leaveLand); set({ stage: 'title' }); setPart(0); await loadRest(p => { setPart(p); if (ui.stage !== 'title') redraw(); }); redraw();
  // when a new version arrives while somebody is playing, the page comes back exactly where it was
  hot?.snapshot?.(() => (playing() && !trying() ? { save: saveText(), speed: ui.speed } : {})); const back2 = (d: Kept | undefined) => { if (d?.save) { forget(); loadText(d.save, true); set({ speed: d.speed ?? 0 }); } }; if (hot?.ready) void hot.ready(back2); else back2(hot?.data);
  (window as unknown as { __ready: boolean }).__ready = true;
} catch (e) { console.error(e); set({ error: 'The picture could not be started. This game needs WebGL 2: try another browser, or switch on hardware acceleration.' }); }
