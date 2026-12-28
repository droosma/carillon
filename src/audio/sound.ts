// What the game can be heard doing. Every symbol of the gates has a bell; calling a gate plays its address.
// Everything is made in code: cast.ts casts bells, wood and weather, desk.ts mixes, calls.ts and places.ts say what sounds
// when. Screens only use what is listed here. Every call is safe at any time: before the first click, muted, or hidden.
import type { Band } from '../core/types.ts';
import { standing } from '../core/field.ts';
import { front } from '../core/game.ts';
import { game, playing, settings, ui } from '../ui/session.ts';
import * as calls from './calls.ts';
import { Desk } from './desk.ts';
import { go, heard, PLACES, clang } from './places.ts';
import { voice } from './voice.ts';

let desk: Desk | null = null, live: AudioContext | null = null, broken = false, where = '', timer = 0, queue: ((d: Desk) => void)[] = [], tolls: number[] = [], lastToll = -9, fadeOut = 0;
heard.list = () => (playing() ? game().worlds.filter(w => w.kind !== 'void' && w.know >= 2 && !w.silent).map(w => [w.q, w.r]) : []);
const loud = (): [number, number] => (settings.muted ? [0, 0] : [settings.sound, settings.music].map(v => Math.max(0, Math.min(1, +v || 0))) as [number, number]);
const away = (): boolean => typeof document !== 'undefined' && document.hidden;

/** Where the game is by its own account, by the same rules as the picture (sync in stage.ts). A new or loaded game, or an
 *  opened station, needs no call to place(). While something moves, and outside the game, place() decides. */
function look(): void {
  if (ui.stage !== 'game' || ui.busy || !playing()) return; const s = game(); if (s.ending) return;
  where = s.field ? standing(s).biome : front(s) || ui.panel === 'station' ? 'station' : ui.land ? s.worlds[ui.land.world].planets[ui.land.planet].biome : 'map';
}
/** A few times a second: follow the sliders, look ahead, cast one thing for later, and sleep when nobody can hear us. */
function beat(): void {
  if (!desk || !live) return; const [a, b] = loud(), on = !away() && (a + b > 0 || (!settings.muted && settings.voice > 0));
  desk.levels(a, b); desk.voice(settings.muted ? 0 : settings.voice);
  if (!on) { tolls = []; if (live.state === 'running' && (away() || (fadeOut ||= live.currentTime + 0.4) < live.currentTime)) { const d = desk; void live.suspend().then(() => d.empty()).catch(() => {}); } return; }
  look(); fadeOut = 0; if (live.state !== 'running') { void live.resume().catch(() => {}); return; }
  const here = desk.beds.find(x => !x.leaving); if ((here?.where ?? '') !== (b > 0 && where in PLACES ? where : '')) enter(b > 0 ? where : '');
  desk.tick(1); if (tolls.length && desk.now >= lastToll + 1) { lastToll = desk.now; calls.toll(desk, tolls.shift()!); }
  queue.shift()?.(desk);
}
function enter(place: string): void {
  if (!desk) return; const d = desk, old = d.beds.filter(b => !b.leaving).map(b => b.where); go(d, place); queue = queue.filter(f => !stocking.has(f)); stocking.clear();
  for (const [name, make] of PLACES[place]?.stock ?? []) { const f = (x: Desk) => { x.cast(name, make); }; stocking.add(f); queue.unshift(f); }
  // What only another place needs is let go, a while after it has faded.
  if (old.length) queue.push(x => { const keep = new Set((PLACES[where]?.stock ?? []).map(s => s[0])); x.prune('place:', keep); });
}
const stocking = new Set<(d: Desk) => void>();
/** Do it, if anybody can hear it. */
function hear(f: (d: Desk) => void): void { if (!desk || !live || broken || away() || loud()[0] <= 0) return; if (live.state !== 'running' && desk.voices.size > 8) return; try { desk.levels(...loud()); f(desk); } catch (e) { broken = true; console.warn('Sound is off:', e); } }
/** The same small sound twice within a blink is one sound. */
const lately = new Map<string, number>(); const once = (name: string, ms: number, f: (d: Desk) => void): void => { const t = performance.now(); if (t - (lately.get(name) ?? -1e9) < ms) return; lately.set(name, t); hear(f); };

/** The voices speak through the same desk. */
voice.connect(() => { const d = desk; return !d || !live || broken || settings.muted || settings.voice <= 0 ? null : { ctx: live, out: d.talk, hush: on => { d.speaking = on; } }; });

export const sound = {
  /** After the first click: browsers allow no sound before that. */
  wake(): void {
    if (broken || typeof AudioContext === 'undefined') return;
    try {
      if (!live) { live = new AudioContext({ latencyHint: 'interactive' }); desk = new Desk(live); desk.levels(...loud()); queue = [...calls.WARM]; timer = setInterval(beat, 160) as unknown as number; document.addEventListener('visibilitychange', beat); }
      if (live.state !== 'running' && live.state !== 'closed' && !away() && loud()[0] + loud()[1] > 0) void live.resume().catch(() => {});
    } catch (e) { broken = true; clearInterval(timer); console.warn('No sound here:', e); }
  },
  /** A gate is called: a bell for every symbol, then the water. */ gate(signs: number[]): void { once('gate', 150, d => calls.gate(d, signs)); },
  /** One symbol, struck by hand. `place`: which blade it is on, from the left foot of the wheel. */ strike(sign: number, place = 3): void { once(`strike${place}`, 60, d => calls.strike(d, sign, place)); },
  /** The pointer picks up a system: the deepest bell in its address, softly. */ touch(signs: number[]): void { once('touch', 60, d => calls.touch(d, signs)); },
  /** The sound of being somewhere: a kind of planet, the map, or the station. Anything else is silence. */ place(to: string): void { where = to; },
  /** New addresses light up. */ found(addresses: number[][]): void { once('found', 150, d => calls.found(d, addresses)); },
  /** How a roll came out. */ outcome(band: Band | null): void { once('outcome', 80, d => calls.outcome(d, band)); },
  step(): void { once('step', 120, calls.step); }, build(): void { once('build', 120, calls.build); }, night(): void { once('night', 400, calls.night); }, page(): void { once('page', 70, calls.page); }, click(): void { once('click', 45, calls.click); }, refuse(): void { once('refuse', 120, calls.refuse); },
  /** In a fight: a shot, a charge going off, a pulse of sound, a hit that a suit takes. */ fight(what: 'shot' | 'theirs' | 'blast' | 'pulse' | 'suit'): void { once(what, 45, d => (what === 'suit' ? clang(d) : what === 'blast' ? calls.blast(d) : what === 'pulse' ? calls.pulse(d) : calls.shot(d, what === 'theirs'))); },
  /** Somebody is at the door. */ alarm(): void { once('alarm', 1500, calls.alarm); },
  /** One bell for each name. Names called together wait for each other. */ toll(n: number): void { if (!desk || away() || loud()[0] <= 0) return; if (tolls.length < 8) tolls.push(n); if (desk.now >= lastToll + 1) { lastToll = desk.now; const next = tolls.shift()!; hear(d => calls.toll(d, next)); } },
};
/** For the test bench: how much is going on. */
export const inside = (): { nodes: number; voices: number; beds: string[]; state: string } => ({ nodes: desk?.live ?? 0, voices: desk?.voices.size ?? 0, beds: desk?.beds.map(b => b.where + (b.leaving ? '-' : '')) ?? [], state: live?.state ?? 'none' });
