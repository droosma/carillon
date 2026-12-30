// Makes the clock run. Ten times a second it looks how much real time has gone by, and lets the game have it. The clock stands
// still during missions, fights, scenes and plans; while nobody is there, only the work goes on.
import { addressOf } from '../core/address.ts';
import { firstGround, shown } from '../core/adviser.ts';
import { front } from '../core/game.ts';
import { sixOf } from '../core/symbols.ts';
import { clockReply } from '../core/week.ts';
import type { News } from '../core/types.ts';
import { sound } from '../audio/sound.ts';
import { act, comeBack, elapse, explaining, game, onAct, planning, playing, redraw, saveTo, set, tellNews, toast, ui } from './session.ts';
import { nextStop } from '../core/labour.ts';
import { door } from './clock.tsx';
import { settle, theatre } from './stage.ts';

/** Seconds of the game for every real second. */
export const SPEEDS = [0, 1, 4, 12] as const;
/** When a team comes home, the time it was away goes by at this rate. */
const CATCH_UP = 60;
/** After this long without a hand on the controls we take it that nobody is there. */
const NOBODY = 240_000;

/** Why the clock is not running, or nothing if it is. */
export type Still = '' | 'paused' | 'reading' | 'menu' | 'planning' | 'busy' | 'early';
export function still(): Still {
  if (!playing() || ui.stage !== 'game') return 'busy'; const s = game(); if (ui.busy || !clockReply(s).ok) return 'busy'; if (!shown(s, 'clock')) return 'early'; if (ui.back || ui.elsewhere || explaining() || ui.panel === 'purpose') return 'reading';
  if (s.owed > 0) return ''; if (ui.panel === 'menu' || ui.panel === 'help') return 'menu'; if (planning()) return 'planning'; return ui.speed ? '' : 'paused';
}
export function setSpeed(n: 0 | 1 | 2 | 3): void { if (ui.speed === n) return; sound.click(); set({ speed: n, idle: false }); }
let lately: 1 | 2 | 3 = 1;
/** Stop, or go on at the speed we had. */
export function togglePause(): void { if (ui.speed) { lately = ui.speed; setSpeed(0); } else setSpeed(lately === 3 ? 1 : lately); }

/** Never faster than ordinary: something wants the player's attention. */
const calm = (): void => { if (ui.speed > 1) ui.speed = 1; };
/** One step slower or faster. */
export const shift = (by: number): void => setSpeed(Math.max(0, Math.min(3, ui.speed + by)) as 0 | 1 | 2 | 3);

/** The line that is heard: a call comes before somebody whose course is over. */
export const headline = (lines: News[]): News | undefined => lines.find(l => l.call) ?? lines.find(l => l.face);

/** A sound for what matters, and back to an ordinary pace. */
function announce(lines: News[], catching: boolean): void {
  tellNews(lines); const wanted = (l: News): boolean => !!l.call || !!l.face /* a course that is over: there is a next one to choose */, call = headline(lines); if (!call) return;
  // behind a panel the news cannot be seen: what matters is said over it
  if (ui.panel || ui.land) for (const l of lines.filter(wanted)) toast(l.text, l.tone, 7000);
  // the address of the very system we are looking at
  if (call.kind === 'chord' && call.to?.to === 'world' && ui.world === call.to.world && !ui.plan) door.go(call.to); if (!catching) calm(); const s = game();
  if (call.kind === 'chord' && call.to?.to === 'world') { const w = s.worlds[call.to.world]; sound.found([addressOf(s, w)]); } else if (call.kind === 'insight') sound.outcome('success'); else if (call.kind === 'card') sound.page(); else if (call.kind === 'opening') sound.touch(sixOf(s.worlds[0])); else sound.build();
}

let last = 0, part = 0, drawn = 0, touched = 0, hidden = 0, wall = 0, /** Since when nobody has touched anything, and what was finished since. */ alone = 0, unseen: News[] = [];
/** The first outpost stands: the first time that there is room for it, the surface opens with the best place lit up. */
export function showGround(): void {
  if (!playing() || ui.stage !== 'game' || ui.busy) return; const s = game(), g = s.flags.met_ground ? null : firstGround(s); if (!g) return;
  const there = ui.land?.world === g.world; if (!there && (theatre?.place !== 'map' || ui.panel || ui.world >= 0 || ui.land || ui.back || ui.elsewhere || s.field || front(s) || s.ending || explaining())) return;
  act({ do: 'seen_ground' }); calm(); set({ land: { world: g.world, planet: g.planet, at: g.at, pick: g.id }, plan: null }); if (there) theatre?.toPlot(g.at);
}

function beat(): void {
  const t = performance.now(), dt = Math.min(1000, t - last), w = Date.now(), slept = w - wall; last = t; wall = w; if (document.hidden) return;
  // a computer that was asleep does not say so; the clock on the wall does
  if (slept > 5000 && playing() && ui.stage === 'game') { comeBack(slept / 1000); return; }
  showGround(); const why = still(); if (why) { part = 0; return; }
  const s = game(), catching = s.owed > 0, gone = !catching && t - touched > NOBODY; if (gone !== ui.idle) { alone = w; set({ idle: gone }); }
  part += (dt / 1000) * (catching ? CATCH_UP : gone ? 1 : SPEEDS[ui.speed]); let n = Math.floor(part); if (n < 1) return;
  // skipping ahead ends at the thing that was promised, not a little after it
  const goal = ui.speed === 3 && !gone && !catching ? Math.ceil(nextStop(s)?.seconds ?? Infinity) : Infinity, there = n >= goal; if (there) n = goal;
  const r = elapse(catching ? Math.min(n, s.owed) : n, gone); part = r.passed < n ? 0 : part - n; if (gone) unseen.push(...r.lines); announce(r.lines, catching); if (there) calm(); if (ui.speed > 1 && !gone) theatre?.map.hurry(r.passed * 0.17);
  if (s.queue.length) { calm(); settle(); } if (r.lines.length || s.queue.length || explaining() || t - drawn > 240) { drawn = t; redraw(); }
}
/** Called once, at the start. */
export function startClock(): void {
  onAct(c => { if (c.do === 'launch' || c.do === 'field_close' || c.do === 'open_card') calm(); });
  last = touched = performance.now(); wall = Date.now(); setInterval(beat, 100);
  const here = (): void => { touched = performance.now(); if (!ui.idle) return; const lines = unseen; unseen = []; set({ idle: false, ...(lines.length ? { back: { seconds: (Date.now() - alone) / 1000, lines, worked: 0 } } : {}) }); };
  for (const e of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(e, here, { passive: true, capture: true });
  const leave = (): void => { if (hidden) return; hidden = Date.now(); if (playing() && ui.stage === 'game') saveTo('auto'); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { leave(); return; } const was = hidden; hidden = 0; last = touched = performance.now(); if (was && playing() && ui.stage === 'game') comeBack((Date.now() - was) / 1000); });
  addEventListener('pagehide', leave);
}
