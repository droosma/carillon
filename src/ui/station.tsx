// Carillon Base from the inside: eighteen rooms round the gate, what each of them does, and what to put in the next one.
// The picture behind the panel is a cutaway of the same rooms. Clicking one there chooses it here, and the other way round.
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import * as THREE from 'three';
import './station.css';
import { BAL } from '../content/balance.ts';
import { KITS } from '../content/gear.ts';
import { POWERS } from '../content/powers.ts';
import { ROOMS } from '../content/rooms.ts';
import { TOPICS } from '../content/topics.ts';
import { FIRST_ROOMS, firstRoom, shown } from '../core/adviser.ts';
import type { KitDef, RoomDef } from '../core/defs.ts';
import { landIncome } from '../core/ground.ts';
import { labour, paceOf, topicTime } from '../core/labour.ts';
import { roomMods, SLOT_NEIGHBOURS, SLOT_PLACE, sum } from '../core/mods.ts';
import { byId, here, rosterCap } from '../core/people.ts';
import { powerIds } from '../core/powers.ts';
import {
  buildReply, clearRoom, craft, craftable, fit, moveRoom, outerOpen, relicSlots, repair, repairPrice, repairWait, roomCost, roomIds, topicCost,
} from '../core/station.ts';
import { list, signed } from '../core/text.ts';
import { clock, span, WEEK, weeks } from '../core/time.ts';
import type { GameState, KitId, Mod, ModKey, Reply, Res, Room, RoomId, TopicId, World } from '../core/types.ts';
import { chargeTime, echoDrift, holdOdds, incomeOf, mandateDrift, nextWindow, raidOdds, windowsMost } from '../core/week.ts';
import { geometry, has } from '../view/models.ts';
import { shared } from '../view/surface.ts';
import { Left, Live } from './clock.tsx';
import { Icon } from './icons.tsx';
import { openPanel, openWorld } from './map.tsx';
import { Bar, Button, cx, hideTip, Key, RES_NAME, ResTag, Sheet, Sum, tip } from './parts.tsx';
import { act, game, redraw, set, settings, toast, ui, undo, undoName } from './session.ts';
import { theatre } from './stage.ts';
import { courseName, Hall, What, Who } from './training.tsx';
import { hallSlot, trainees } from '../core/training.ts';

const GATE = -1, SLOTS = SLOT_NEIGHBOURS.length, RES: Res[] = ['supply', 'insight', 'influence', 'bellmetal'];
const def = (id: RoomId): RoomDef => ROOMS[id];
const the = (id: RoomId): string => `the ${ROOMS[id].name}`;
/** Some rooms are worth having twice. */
const again = (s: GameState, id: RoomId): string => (s.rooms.some(r => r?.id === id) ? `A second ${ROOMS[id].name}` : ROOMS[id].name);
/** A time in the middle of a sentence. It does not run, and nobody needs it to the second. */
const about = (seconds: number): string => span(Math.max(1, Math.ceil(seconds / 10)) * 10);
const cap = (t: string): string => t[0].toUpperCase() + t.slice(1);
const half = (v: number): string => (v === 0.5 ? '\u00bd' : v % 1 ? `${Math.floor(v)}\u00bd` : `${v}`);
/** "By the Archive: +1 Insight" is a place and a gain. */
const GAINS = new Map<string, string>();
function gainOf(text: string): string {
  const had = GAINS.get(text); if (had) return had; const short = text.split(': ').at(-1)!, m = roomIds.flatMap(id => def(id).beside ?? []).find(b => b.text === text)?.mods[0], on = m && m.on !== 'income' && m.on !== 'cost' ? MEANS[m.on as ModKey] : undefined;
  const out = on && / more$/.test(short) ? `${short} ${on.text}` : m?.on === 'hush_sound' ? `Echo fades ${short}` : short; GAINS.set(text, out); return out;
}
/** The same thing twice is said once. */
const tally = (l: string[]): string[] => [...new Set(l)].map(t => { const n = l.filter(k => k === t).length; return n > 1 ? `${t}, twice` : t; });

// ---- kept until something changes ----------------------------------------------------------------------------------
// The screen is drawn again every second, and trying out every room in every place takes a while. So answers are kept.
const kept = new Map<string, { key: string; v: unknown }>();
/** What `f` said last time, for as long as `key` stays the same. */
function keep<T>(name: string, key: string, f: () => T): T {
  const had = kept.get(name); if (had?.key === key) return had.v as T;
  const v = f(); kept.set(name, { key, v }); return v;
}
/** Everything that decides which room is best where. Time alone changes nothing in it, and neither does what we have in store. */
function mark(s: GameState): string {
  const rooms = s.rooms.map(r => (r ? r.id + (r.left > 0 ? '+' : r.broken > 0 ? '-' : '') : '')).join();
  return [s.seed, rooms, s.study.done, shown(s, 'raids'), ...Object.values(needs(s))].join('|');
}

// ---- trying things out ---------------------------------------------------------------------------------------------
// Everything below asks the rules what would happen, on a copy that is thrown away.
/** A copy to try one station command on: only what those commands touch. */
const copy = (s: GameState): GameState => ({ ...s, res: { ...s.res }, flags: { ...s.flags }, rooms: [...s.rooms], log: [] });
/** The station as it will be when everybody has put their tools down. */
const settled = (s: GameState): GameState => ({ ...s, rooms: s.rooms.map(r => (r ? { ...r, left: 0, broken: 0 } : null)) });
const placed = (s: GameState, slot: number, id: RoomId | null): GameState => { const rooms: (Room | null)[] = [...s.rooms]; rooms[slot] = id && { id, left: 0, broken: 0 }; return { ...s, rooms }; };
const swapped = (s: GameState, a: number, b: number): GameState => { const rooms = [...s.rooms]; [rooms[a], rooms[b]] = [rooms[b], rooms[a]]; return { ...s, rooms }; };
const moveReply = (s: GameState, from: number, to: number): Reply => moveRoom(copy(s), from, to);
const repairReply = (s: GameState): Reply => repair(copy(s));
const refund = (s: GameState, slot: number): number => { const t = copy(s); clearRoom(t, slot); return t.res.supply - s.res.supply; };
/** Why nothing at all can be started now, if that is so. */
const site = (s: GameState): { slot: number; room: Room } | null => { const slot = s.rooms.findIndex(r => r && r.left > 0); return slot < 0 ? null : { slot, room: s.rooms[slot]! }; };

/** What one point of something is worth to us now, in Supply a week. Only for putting a list in order; nothing in the rules depends on it. */
type Taste = (m: Mod) => number;
function needs(s: GameState): Partial<Record<ModKey, number>> {
  const raids = shown(s, 'raids'), near = raids && raidOdds(s) > 0, hurt = s.crew.filter(c => c.state === 'hurt').length, tired = s.crew.filter(c => c.strain >= 2 && c.state !== 'dead').length, full = rosterCap(s) - here(s).length, kept = s.relics.filter(r => r.state === 'kept').length;
  return { defence: near ? 0.36 : raids ? 0.2 : 0.1, raid_resolve: near ? 3 : 1, mend: s.wall < 100 ? 0.9 : 0.25, compute: s.computer.list.length ? 0.05 : 0.03, openings: 9, kits: 3.2, roster: full <= 0 ? 0.9 : full <= 2 ? 0.5 : 0.08, rest: tired > 1 ? 1.2 : 0.5, bed: hurt ? 2.6 : 1.1, survive: 0.09, hush_sound: s.echo >= 25 ? 1.3 : 0.5, chords: 1.2, xp: 0.06, relics: kept >= relicSlots(s) ? 0.9 : 0.15, drift: s.mandate < 45 ? 3 : 1.6, opinion: powerIds.some(p => s.powers[p].met) ? 0.12 : 0.03 };
}
function taste(s: GameState): Taste {
  const v = needs(s); return m => (m.on === 'income' ? m.v * BAL.pay.worth[m.res] : m.on === 'cost' ? -m.v * 0.07 : (v[m.on as ModKey] ?? 0) * m.v);
}
const worth = (s: GameState, of: Taste): number => s.rooms.reduce((n, r, i) => (r ? n + roomMods(s, i, r.id).reduce((k, m) => k + m.mods.reduce((a, b) => a + of(b), 0), 0) : n), 0);

interface Offer { id: RoomId; slot: number; score: number; /** Bonuses it would get right here. */ own: string[]; /** Rooms next door that would gain from it. */ helps: { id: RoomId; text: string }[] }
/** What a room would do in one place, for itself and for the rooms next to it. */
function offer(s: GameState, slot: number, id: RoomId, of: Taste, base: number): Offer {
  const was = settled(s), then = placed(was, slot, id), d = def(id);
  const helps = SLOT_NEIGHBOURS[slot].flatMap(n => { const k = s.rooms[n]; if (!k) return []; const had = fit(was, n, k.id); return fit(then, n, k.id).filter(t => !had.includes(t)).map(text => ({ id: k.id, text })); });
  return { id, slot, own: fit(then, slot, id), helps, score: worth(then, of) - base - (d.cost.supply ?? 0) * 0.05 - (d.cost.bellmetal ?? 0) * 0.4 + (id === 'sluice' && shown(s, 'raids') ? 1.5 : 0) };
}
const known = (s: GameState, id: RoomId): boolean => { const t = def(id).topic; return !t || s.study.done.includes(t); };
const enough = (s: GameState, id: RoomId): boolean => s.rooms.filter(r => r?.id === id).length >= (def(id).max ?? 1);
/** Why it cannot be started now, if it cannot. */
const hurdle = (s: GameState, o: Offer): string => { const r = buildReply(s, o.slot, o.id); return r.ok ? '' : r.why; };
/** Rooms we could put here, best first. Money and builders come later. */
function offers(s: GameState, slot: number, key = mark(s)): Offer[] {
  return keep(`offers ${slot}`, key, () => {
    const of = taste(s), base = worth(settled(s), of);
    return roomIds.filter(id => known(s, id) && !enough(s, id)).map(id => offer(s, slot, id, of, base)).sort((a, b) => b.score - a.score);
  });
}
/** The best thing to build next anywhere: something we can pay for if there is anything, or else what to save for. */
function best(s: GameState): Offer | null {
  const key = mark(s), all = keep('best', key, () => {
    const out: Offer[] = []; for (let i = 0; i < SLOTS; i++) if (!s.rooms[i] && (i < 6 || outerOpen(s))) out.push(...offers(s, i, key));
    return out.sort((a, b) => b.score - a.score);
  });
  const pays = new Set(site(s) ? [] : roomIds.filter(id => roomCost(s, id).every(([k, n]) => s.res[k] >= n)));
  return all.find(o => pays.has(o.id)) ?? all[0] ?? null;
}
/** Somewhere this room, and everything round it, would do better. */
function better(s: GameState, from: number): { to: number; gain: string[] } | null {
  return keep(`better ${from}`, mark(s), () => {
    const of = taste(s), was = settled(s); let to = -1, most = worth(was, of) + 0.2;
    for (let i = 0; i < SLOTS; i++) if (i !== from && (i < 6 || outerOpen(s))) {
      const w = worth(swapped(was, from, i), of) - (s.rooms[i] ? 0.15 : 0); if (w > most) { most = w; to = i; }
    }
    if (to < 0) return null; const then = swapped(was, from, to); return gained(then, was, to, from).length ? null : { to, gain: gained(was, then, from, to) };
  });
}
/** Every bonus that is there after a move and was not before. */
function gained(was: GameState, then: GameState, from: number, to: number): string[] { return then.rooms.flatMap((r, i) => { if (!r) return []; const back = i === to ? from : i === from ? to : i, had = was.rooms[back] ? fit(was, back, r.id) : []; return fit(then, i, r.id).filter(t => !had.includes(t)).map(t => (i === to ? t : `${ROOMS[r.id].name}: ${gainOf(t)}`)); }); }

// ---- where a room is, in words -----------------------------------------------------------------------------------------
const WIND = ['east', 'south east', 'south', 'south west', 'west', 'north west', 'north', 'north east'];
const side = (slot: number): string => { const [q, r] = SLOT_PLACE[slot], a = Math.atan2(r * 0.866, q + r / 2); return WIND[(Math.round((a * 4) / Math.PI) + 8) % 8]; };
const spotName = (slot: number): string => (slot < 6 ? `By the gate, ${side(slot)} side` : `Outer ring, ${side(slot)} side`);
function besides(s: GameState, slot: number): string { const n = SLOT_NEIGHBOURS[slot].map(i => s.rooms[i]).filter((r): r is Room => !!r).map(r => the(r.id)); return `${spotName(slot)}${n.length ? `, next to ${list([...new Set(n)])}` : ''}.`; }

// ---- what a number means -------------------------------------------------------------------------------------------------
interface Meaning {
  icon: string; text: string; /** In the table, where there is little space, and there for exactly one. */ short: string; one?: string;
  unit?: string; flip?: boolean; /** What one of them is on the screen. */ per?: number;
}
const MEANS: Partial<Record<ModKey, Meaning>> = {
  openings: { icon: 'opening', text: 'gate windows charging at once', short: 'gate windows', one: 'gate window' }, defence: { icon: 'force', text: 'to defend the base', short: 'to defend' }, raid_resolve: { icon: 'raid', text: 'resolve for attackers', short: 'enemy resolve', flip: true }, roster: { icon: 'bed', text: 'beds', short: 'beds', one: 'bed' }, bed: { icon: 'medic', text: 'in bed for each wound', short: 'a wound', unit: ' min', flip: true, per: WEEK / 60 }, survive: { icon: 'heart', text: 'to survive going down', short: 'to survive' }, rest: { icon: 'strain', text: 'strain eased a week', short: 'strain eased' },
  kits: { icon: 'kit', text: 'kits for each team', short: 'kits a team', one: 'kit a team' }, chords: { icon: 'chord', text: 'addresses a mission', short: 'addresses' }, xp: { icon: 'level', text: 'learned from a mission', short: 'learned', unit: '%' }, hush_sound: { icon: 'echo', text: 'of Echo fades a week', short: 'Echo fades', unit: '%' }, drift: { icon: 'mandate', text: 'Mandate a week', short: 'Mandate a week' }, mend: { icon: 'wall', text: 'Integrity a week', short: 'Integrity a week' }, relics: { icon: 'relic', text: 'relics in storage', short: 'relics stored' }, opinion: { icon: 'envoys', text: 'on good opinions', short: 'opinions', unit: '%' }, compute: { icon: 'chord', text: 'off the cost of an address', short: 'off addresses', unit: '%' },
};
interface Fact { key: string; icon: string; text: string; short: string; unit: string; v: number; lines: { text: string; v: number }[] }
/** Everything the rooms add up to, with what it is made of. */
function facts(s: GameState): Fact[] {
  const out = new Map<string, Fact>(); s.rooms.forEach((r, i) => { if (r && !r.left && !r.broken) for (const src of roomMods(s, i, r.id)) for (const m of src.mods) {
    const k = m.on === 'income' ? `a${RES.indexOf(m.res)}` : m.on === 'cost' ? 'c' : m.on, d = m.on === 'income' ? { icon: m.res, text: `${RES_NAME[m.res]} a week`, short: `${RES_NAME[m.res]} a week` } : m.on === 'cost' ? { icon: 'supply', text: 'on the price of rooms', short: 'price of rooms', unit: '%' } : MEANS[m.on as ModKey]; if (!d) continue; const v = ('flip' in d && d.flip ? -m.v : m.v) * (('per' in d && d.per) || 1), f = out.get(k) ?? { key: k, icon: d.icon, text: d.text, short: ('one' in d && Math.abs(m.v) === 1 && !out.has(k) && d.one) || d.short, unit: ('unit' in d && d.unit) || '', v: 0, lines: [] }; f.v += v; if (f.lines.length) f.short = d.short; f.lines.push({ text: src.label, v }); out.set(k, f);
  } }); const order = ['a0', 'a1', 'a2', 'a3', ...Object.keys(MEANS), 'c']; return [...out.values()].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
}

/** Seconds until a project is known: as things are, and with one more room that we start on as soon as the builders are free. */
function race(s: GameState, id: TopicId, o: Offer): [number, number] {
  const { list, share } = s.computer, done = Math.floor(s.study.points[id] ?? 0), moment = s.week * 100 + Math.floor(s.second / 10);
  return keep(`race ${o.slot} ${o.id}`, [id, done, moment, mark(s), s.res.insight, incomeOf(s, 'insight'), list, share].join('|'), () => {
    // until it stands, the labs go on as they are: the rules play that out, on a copy
    const wait = (site(s)?.room.left ?? 0) + weeks(def(o.id).weeks), t = structuredClone(s); let pace = paceOf(t);
    for (let n = 1; n <= wait; n++) if (labour(t, pace, () => {})) { if (t.study.current !== id) return [n, n]; pace = paceOf(t); }
    return [wait + topicTime(t, id), wait + topicTime(placed(t, o.slot, o.id), id)];
  });
}
/** One sentence on why this room, now. */
function reason(s: GameState, o: Offer): string {
  const hurt = s.crew.filter(c => c.state === 'hurt').map(c => c.short), raids = shown(s, 'raids'), odds = raids ? raidOdds(s) : 0;
  switch (o.id) {
    case 'lab': {
      const t = s.study.current; if (!t) return 'Whatever we research next would go faster.'; const [a, b] = race(s, t, o), name = TOPICS[t].name;
      return a - b >= 10 ? `${name} would be finished in ${about(b)} instead of ${about(a)}.` : `Too late to help with ${name}. Everything after it would go faster.`;
    }
    case 'console': {
      const a = chargeTime(s), b = chargeTime(placed(settled(s), o.slot, o.id));
      if (!Number.isFinite(a)) return 'The gate is shut down. Once it runs again, this charges it faster.';
      return b < a ? `A gate window takes ${span(a)} to charge. With this it takes ${span(b)}.`
        : 'For the moment the reactor charges as fast as it can. That will not last.';
    }
    case 'quarters': return here(s).length >= rosterCap(s) ? `All ${rosterCap(s)} beds are taken. Nobody new can join.` : `${here(s).length} people, ${rosterCap(s)} beds. Recruits need somewhere to sleep.`;
    case 'infirmary': return hurt.length ? `${list(hurt)} ${hurt.length > 1 ? 'are' : 'is'} wounded. The next one would be back on duty sooner.` : 'Nobody is wounded now. Build it while that is true.';
    case 'workshop': return `${workshopKits(s)} kits we do not own yet, and this is where they are made.`;
    case 'watch': case 'bulkheads': case 'battery':
      return odds ? `Within a week: ${odds}% that we are attacked, ${holdOdds(s)}% that we hold.`
        : raids ? 'No attack expected for now. One loud mission can change that.' : 'Our gate opens from both sides.';
    case 'felt': return s.echo > 0 ? `Echo is ${s.echo}, and only ${-echoDrift(s)} of it fades in a week.` : 'Nobody can trace us yet. Every activation changes that.';
    case 'loft': return `Mandate is ${s.mandate}${mandateDrift(s) < 0 ? `, and falls ${-mandateDrift(s)} a week` : ''}. The Council notices how we treat our own.`;
    case 'archive': return 'Every signal we can hear becomes an address sooner.';
    case 'glasshouse': return 'Whatever grows there does not have to come through the gate.';
    case 'drill': return `${here(s).filter(c => c.state !== 'hurt').length} people here who would all learn faster.`;
    case 'strongroom': return `${s.relics.filter(r => r.state === 'kept').length} of ${relicSlots(s)} places in storage are taken.`;
    case 'pumps': return s.wall < 100 ? `Integrity is at ${s.wall}. With this running it comes back by itself.` : 'Integrity is full. With this running it comes back by itself after an attack.';
    case 'guesthouse': { const n = powerIds.filter(p => s.powers[p].met).length; return n ? `We have met ${n === 1 ? 'one power' : `${word(n)} powers`}. Their envoys cannot all breathe our air.` : 'Sooner or later somebody comes to talk. They may not breathe our air.'; }
    case 'foundry': return `${s.res.bellmetal} ${RES_NAME.bellmetal} in store. The largest rooms need more than that.`;
    case 'sluice': return 'If we ever have to open the chamber to vacuum, better on purpose.';
  }
}
const workshopKits = (s: GameState): number => (Object.keys(KITS) as (keyof typeof KITS)[]).filter(k => (KITS[k] as KitDef).from === 'workshop' && !s.kits.includes(k)).length;

// ---- pictures of rooms -----------------------------------------------------------------------------------------------------
// Small pictures for the lists, taken from the rooms themselves, one between two frames. Kept as long as the page is open.
const shots = new Map<string, string>(), asked: string[] = []; const PW = 176, PH = 152;
function roomPicture(model: string): string { const had = shots.get(model); if (had !== undefined) return had; if (!asked.includes(model)) { asked.push(model); if (asked.length === 1) requestAnimationFrame(develop); } return ''; }
function develop(): void { const m = asked[0]; if (!m) return; try { shots.set(m, has(m) ? shoot(m) : ''); } catch (e) { console.warn('No picture', m, e); shots.set(m, ''); } asked.shift(); redraw(); if (asked.length) setTimeout(() => requestAnimationFrame(develop), 0); }
function roomMesh(model: string): THREE.Mesh | null { const any = theatre.station.scene.children.find((o): o is THREE.Mesh => o instanceof THREE.Mesh && o.geometry.name.startsWith('room_')); return any && has(model) ? new THREE.Mesh(geometry(model), any.material) : null; }
let studio: { scene: THREE.Scene; cam: THREE.PerspectiveCamera; plate: THREE.WebGLRenderTarget } | null = null;
function shoot(model: string): string {
  const mesh = roomMesh(model); if (!mesh) return ''; if (!studio) { const scene = new THREE.Scene(), key = new THREE.DirectionalLight('#ffd9a6', 3.1), cam = new THREE.PerspectiveCamera(22, PW / PH, 0.1, 20); key.position.set(-3, 6, 4); scene.environment = theatre.station.scene.environment; scene.environmentIntensity = 0.7; scene.add(key, new THREE.HemisphereLight('#a5c8c2', '#3a2a20', 1)); cam.position.set(0, 4.35, 3.35); cam.lookAt(0, 0.08, 0); studio = { scene, cam, plate: new THREE.WebGLRenderTarget(PW, PH, { type: THREE.HalfFloatType, samples: 4 }) }; }
  const r = theatre.film.renderer, was = r.getRenderTarget(), alpha = r.getClearAlpha(), shadows = r.shadowMap.enabled, night = shared.uNight.value; studio.scene.add(mesh); shared.uNight.value = 0.6; r.shadowMap.enabled = false; r.setClearAlpha(0); r.setRenderTarget(studio.plate); r.clear(); r.render(studio.scene, studio.cam);
  const px = new Uint16Array(PW * PH * 4); r.readRenderTargetPixels(studio.plate, 0, 0, PW, PH, px); r.setRenderTarget(was); r.setClearAlpha(alpha); r.shadowMap.enabled = shadows; shared.uNight.value = night; studio.scene.remove(mesh);
  const cv = document.createElement('canvas'); cv.width = PW; cv.height = PH; const x = cv.getContext('2d')!, img = x.createImageData(PW, PH), film = (v: number) => { v *= 0.8; return 255 * Math.min(1, Math.max(0, (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14))) ** (1 / 2.2); };
  for (let y = 0; y < PH; y++) for (let k = 0; k < PW; k++) { const a = ((PH - 1 - y) * PW + k) * 4, b = (y * PW + k) * 4, o = Math.min(1, THREE.DataUtils.fromHalfFloat(px[a + 3])); for (let c = 0; c < 3; c++) img.data[b + c] = o > 0 ? film(THREE.DataUtils.fromHalfFloat(px[a + c]) / o) : 0; img.data[b + 3] = 255 * o; } x.putImageData(img, 0, 0); return cv.toDataURL('image/png');
}
const Pic = ({ model }: { model: string }) => { const src = roomPicture(model); return <span class="st-pic">{src ? <img src={src} alt="" draggable={false} /> : <Icon name="station" size={26} />}</span>; };

/** Show a room in the picture before anybody has built it. */
let ghost: THREE.Mesh | null = null, under: THREE.Object3D | null = null, ghostAt: { slot: number; id: RoomId } | null = null;
function preview(slot: number | null, id?: RoomId): void {
  const st = theatre?.station; if (!st) return; if (ghost) st.scene.remove(ghost); if (under) under.visible = true; ghost = under = null; const had = !!ghostAt; ghostAt = null; if (slot === null || !id) { if (had) redraw(); return; }
  const at = st.where(slot), mesh = roomMesh(`room_${id}`); if (!mesh) return; under = st.scene.children.find(o => o instanceof THREE.Mesh && o.geometry.name.startsWith('room_') && o.position.distanceTo(at) < 0.01) ?? null; if (under) under.visible = false; mesh.position.copy(at); mesh.position.y = settings.calm ? 0 : 0.3; mesh.castShadow = mesh.receiveShadow = true; st.scene.add(mesh); ghost = mesh; ghostAt = { slot, id }; redraw();
}
/** Time goes on while somebody is choosing. As long as they point at something, every line stays where it was, and only what it says is new. */
function useStill<T>(list: T[], id: (t: T) => unknown): { was: T; now: T }[] {
  const had = useRef(list); if (!ghostAt || had.current.length !== list.length) had.current = list;
  return had.current.flatMap(was => list.filter(t => id(t) === id(was)).map(now => ({ was, now })));
}
/** Point at something in the list and see it in the picture: by mouse, or by moving the focus there. */
const seen = (slot: number, id: RoomId) => ({ onMouseEnter: () => preview(slot, id), onMouseLeave: () => preview(null), onFocusCapture: (e: FocusEvent) => { if ((e.target as HTMLElement).matches(':focus-visible')) preview(slot, id); }, onBlurCapture: () => preview(null) });

/** For when there is no space for a name. */
const SIGN: Record<RoomId, string> = { watch: 'scout', quarters: 'bed', lab: 'insight', infirmary: 'medic', workshop: 'craft', pumps: 'wall', felt: 'silent', bulkheads: 'hold', battery: 'raid', guesthouse: 'envoys', archive: 'chord', drill: 'level', console: 'opening', strongroom: 'relic', sluice: 'danger', foundry: 'bellmetal', loft: 'bell', glasshouse: 'supply' };

// ---- names and links in the picture -------------------------------------------------------------------------------------------
const NARROW = 760, small = (): boolean => innerWidth <= NARROW;
/** Which part of the screen is free for the picture, as shares of it: left, top, right, bottom. */
function free(): [number, number, number, number] { const e = document.querySelector('.sheet.station')?.getBoundingClientRect(), top = document.querySelector('.top')?.getBoundingClientRect().bottom ?? 0; return !e ? [0, 0, 1, 1] : small() ? [0, top / innerHeight, 1, e.top / innerHeight] : [0, top / innerHeight, e.left / innerWidth, 1]; }
/** Put the station, or one room and what is next to it, in the middle of what is free. */
function frame(s: GameState, slot: number | null): void {
  theatre.toRoom(slot); const rig = theatre.base, [l, t, r, b] = free(), k = 2 * Math.tan((rig.cam.fov * Math.PI) / 360), aspect = innerWidth / innerHeight, all = slot === null, wide = outerOpen(s) || (slot ?? 0) >= 6, w = all ? (wide ? 9.4 : 6.3) : 5.6, h = all ? (wide ? 7.9 : 5) : 4.6, dist = Math.max(w / (k * aspect * (r - l)), h / (k * (b - t)));
  if (rig.limits.dist[1] < dist * 1.15) rig.limits = { ...rig.limits, dist: [rig.limits.dist[0], dist * 1.15] }; const fog = theatre.station.scene.fog; if (fog instanceof THREE.Fog) { fog.near = Math.max(11, dist + 1.5); fog.far = Math.max(24, dist + 14); }
  const p = all ? { x: 0, z: 0.1 } : theatre.station.where(slot); rig.to({ x: p.x * (all ? 1 : small() ? 0.85 : 0.6), z: p.z * (all ? 1 : small() ? 0.85 : 0.6) + 0.12, dist });
  if (small()) { rig.shift.x = 0; rig.shift.y = 0.5 - (t + b) / 2; } else rig.shift.x = (l + r) / 2 - 0.5;
}
interface Link { a: number; b: number; text: string; plan?: boolean }
/** Every pair of rooms that helps each other now. */
function links(s: GameState): Link[] {
  const out: Link[] = []; s.rooms.forEach((r, i) => { if (!r || r.left || r.broken) return; for (const b of def(r.id).beside ?? []) if (fit(s, i, r.id).includes(b.text)) out.push({ a: i, b: b.room === 'gate' ? GATE : SLOT_NEIGHBOURS[i].find(n => { const k = s.rooms[n]; return k?.id === b.room && !k.left && !k.broken; })!, text: gainOf(b.text) }); }); return out;
}
/** Nothing is drawn in the corner while it waits for its place. */
const OFF = { transform: 'translate(-999px,-999px)' };
function Signs({ s, from, held }: { s: GameState; from: number | null; /** The one with the light on it. */ held: number | null }) {
  const box = useRef<HTMLDivElement>(null), plan = ghostAt, then = plan ? placed(settled(s), plan.slot, plan.id) : null, now = links(s), soon = then && plan ? links(then).filter(l => (l.a === plan.slot || l.b === plan.slot) && !now.some(k => k.a === l.a && k.b === l.b)).map(l => ({ ...l, plan: true })) : [], ties = [...now.filter(l => !plan || (l.a !== plan.slot && l.b !== plan.slot)), ...soon];
  useLayoutEffect(() => {
    const v = new THREE.Vector3(), u = new THREE.Vector3(), tick = (dt: number) => {
      const el = box.current; if (!el || theatre.place !== 'station') return; const cam = theatre.base.cam, w = theatre.canvas.clientWidth, h = theatre.canvas.clientHeight, st = theatre.station; if (ghost && ghost.position.y > 0) ghost.position.y = Math.max(0, ghost.position.y - dt * 1.6);
      const px = (Math.abs(u.copy(st.where(2)).project(cam).x - v.copy(st.where(GATE)).project(cam).x) * w) / 2; el.style.setProperty('--room', `${Math.round(px || 100)}px`); el.classList.toggle('tight', px < 172); el.classList.toggle('tiny', px < 112);
      for (const c of el.children as HTMLCollectionOf<HTMLElement>) { const a = +c.dataset.a!, b = c.dataset.b; v.copy(st.where(a)); if (b !== undefined) v.lerp(u.copy(st.where(+b)), 0.5).setY(0.04); else v.add(u.set(0, 0.02, 0.5)); v.project(cam); c.style.transform = `translate(${(((v.x + 1) / 2) * w).toFixed(1)}px,${(((1 - v.y) / 2) * h).toFixed(1)}px)`; }
    }; theatre.onFrame = tick; tick(0); return () => { if (theatre.onFrame === tick) theatre.onFrame = () => {}; };
  }, []);
  useLayoutEffect(() => { theatre.onFrame(0); });
  const open = outerOpen(s), was = from !== null ? settled(s) : null, moving = from !== null ? s.rooms[from] : null;
  return <div class="tags st-signs" aria-hidden="true" ref={box}>
    <div class={cx('tag', held === GATE && 'on')} style={OFF} data-a={GATE} key="gate"><b>The gate</b></div>
    {s.rooms.map((r, i) => { const ghosted = plan?.slot === i ? plan.id : null, aim = moving && was && i !== from && (i < 6 || open) ? fit(swapped(was, from!, i), i, moving.id) : null; if (!r && !ghosted && i >= 6 && !open) return null; return <div key={i} style={OFF} data-a={i} class={cx('tag', held === i && 'on', !r && !ghosted && 'none', ghosted && 'plan', aim && 'aim', !!r?.broken && 'broken')}>
      {(aim?.length || ghosted || r) && <i class={cx('mark', aim?.length ? 'good' : !ghosted && r?.broken ? 'bad' : '')}><Icon name={aim?.length ? 'plus' : !ghosted && r?.broken ? 'danger' : !ghosted && r?.left ? 'clock' : SIGN[ghosted ?? r!.id]} size={14} /></i>}{ghosted ? <b>{ROOMS[ghosted].name}</b> : r ? <b>{ROOMS[r.id].name}</b> : aim ? null : <em>empty</em>}
      {!ghosted && r?.id === 'drill' && i === hallSlot(s) && trainees(s).map(c => <em key={c.id} class="tr-sign">{c.short}: {courseName(s, c.training!.course)}</em>)}
      {ghosted ? null : aim ? (aim.length ? tally(aim.map(gainOf)).map(t => <em key={t} class="good">{t}</em>) : r ? null : <em>no bonus</em>) : r ? <>{r.broken > 0 && <em class="bad"><Icon name="danger" size={13} /> wrecked</em>}<Due r={r} /></> : null}</div>; })}
    {!moving && ties.map(l => <div key={`${l.a}.${l.b}`} style={OFF} data-a={l.a} data-b={l.b} class={cx('tag st-tie', l.plan && 'plan', (l.plan || held === l.a || held === l.b) && 'on')}><i><Icon name="bond" size={14} /></i><em>{l.text}</em></div>)}
  </div>;
}

// ---- keys -----------------------------------------------------------------------------------------------------------------------
const ARROW: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
/** The nearest room on that side, as the picture is turned now. */
function step(from: number, [dx, dy]: [number, number]): number {
  const at = theatre.station.where(from), yaw = theatre.base.now.yaw, c = Math.cos(yaw), n = Math.sin(yaw); let to = from, near = 1e9;
  for (let i = GATE; i < SLOTS; i++) { if (i === from) continue; const p = theatre.station.where(i), x = p.x - at.x, z = p.z - at.z, a = x * c - z * n, b = x * n + z * c, d = Math.hypot(a, b), k = (a * dx + b * dy) / d; if (k < 0.45) continue; const cost = d / k ** 1.5 + Math.abs(p.x) * 0.01; if (cost < near) { near = cost; to = i; } } return to;
}

// ---- the screen ----------------------------------------------------------------------------------------------------------------------
export function Station({ s }: { s: GameState }) {
  const slot = ui.slot !== null && ui.slot < SLOTS ? ui.slot : null, [from, carry] = useState<number | null>(null), [aim, point] = useState<number | null>(null), hands = useRef({ from, aim }), room = slot !== null && slot >= 0 ? s.rooms[slot] : null; hands.current = { from, aim };
  // While a room is in the air nothing is chosen, so that every click in the picture is a place to put it down.
  const pickUp = (i: number | null) => { preview(null); hideTip(); point(null); carry(i); if (i !== null) set({ slot: null }); };
  const put = (to: number) => { preview(null); if (from === null) return; if (to === from) { pickUp(null); set({ slot: from }); } else if (to === GATE) { toast('The gate stays where it is.', 'bad'); set({ slot: null }); } else if (act({ do: 'move_room', from, to }).ok) { pickUp(null); set({ slot: to }); } else set({ slot: null }); };
  useEffect(() => { if (from !== null && slot !== null) put(slot); }, [slot]);
  // Every redraw lights up what is chosen, and that is nothing now. So the light goes back to the room in the air before the next frame.
  useEffect(() => {
    if (from === null) return; let on = true; queueMicrotask(() => { if (on) theatre.choose({ i: aim ?? from, planet: -1 }); }); return () => { on = false; };
  });
  useEffect(() => { if (from !== null && !s.rooms[from]) carry(null); if (ui.slot !== null && ui.slot >= SLOTS) set({ slot: null }); }); // the picture has corners that are not rooms
  useEffect(() => { preview(null); }, [slot]); useEffect(() => { frame(s, from === null ? slot : null); }, [from === null ? slot : 'air', outerOpen(s)]);
  useEffect(() => {
    const again = () => frame(s, ui.slot), key = (e: KeyboardEvent) => { const d = ARROW[e.key]; if (!d || e.ctrlKey || e.metaKey || e.altKey || ui.busy) return; e.preventDefault(); e.stopPropagation(); hideTip(); (document.activeElement as HTMLElement | null)?.blur?.(); const h = hands.current; if (h.from === null) return set({ slot: step(ui.slot ?? GATE, d) });
      let to = h.aim ?? h.from; for (let n = 0; n < 4; n++) { const next = step(to, d); if (next === to) return; to = next; if (to === h.from) return point(null); if (to !== GATE && moveReply(game(), h.from, to).ok) return point(to); } };
    const was = theatre.base.limits, fog = theatre.station.scene.fog as THREE.Fog | null, near = fog?.near ?? 0, far = fog?.far ?? 0; addEventListener('keydown', key, true); addEventListener('resize', again); const t = requestAnimationFrame(again);
    return () => { cancelAnimationFrame(t); removeEventListener('keydown', key, true); removeEventListener('resize', again); preview(null); theatre.base.limits = was; if (fog) { fog.near = near; fog.far = far; } };
  }, []);
  useEffect(() => { // a soft edge for as long as there is more below it
    const el = document.querySelector<HTMLElement>('.sheet.station .body'); if (!el) return; const look = () => el.classList.toggle('more-below', el.scrollHeight - el.clientHeight - el.scrollTop > 6); look(); const o = new ResizeObserver(look); for (const c of el.children) o.observe(c); o.observe(el); el.addEventListener('scroll', look, { passive: true }); return () => { o.disconnect(); el.removeEventListener('scroll', look); };
  }, [slot, from, s.rooms, aim]);
  useEffect(() => { document.querySelector('.sheet.station .body')?.scrollTo(0, 0); }, [slot, from, ui.train]);
  // the choice of who trains and what takes the place of the panel, with the hall in the picture behind it
  const choosing = from === null && ui.train !== null && (slot === null || (slot >= 0 && s.rooms[slot]?.id === 'drill')), pupil = choosing && ui.train ? byId(s, ui.train) : undefined;
  useEffect(() => { if (ui.train !== null && slot !== null && s.rooms[slot]?.id !== 'drill') set({ train: null }); }, [slot]);
  const back = () => { hideTip(); preview(null); if (choosing) set({ train: pupil ? '' : null }); else if (from !== null) { pickUp(null); set({ slot: from }); } else if (slot !== null) set({ slot: null }); else openPanel('station'); }, took = undoName();
  const [title, sub, body]: [string, string, ComponentChildren] = choosing ? (pupil ? [`What ${pupil.short} learns`, 'What it gives, and how long they are away.', <What key={pupil.id} s={s} c={pupil} />] : ['Who trains', 'Whoever trains is missed on a mission until they are done, or called back.', <Who key="who" s={s} />])
    : from !== null && s.rooms[from] ? [`Moving ${the(s.rooms[from]!.id)}`, `Choose a place for it, here or in the picture. It costs ${BAL.build.move} Supply.`, <Move key="move" s={s} from={from} to={aim} put={put} />]
    : slot === null ? ['Carillon Base', count(s), <Overview key="all" s={s} />] : slot === GATE ? ['Gate chamber', 'Every other room is cut round it.', <GateRoom key="gate" s={s} />]
    : room ? [ROOMS[room.id].name, besides(s, slot), <RoomPanel key={`r${slot}`} s={s} slot={slot} room={room} pickUp={pickUp} />] : slot >= 6 && !outerOpen(s) ? ['Sealed', spotName(slot) + '. No power, no air.', <Sealed key="wet" s={s} />] : ['An empty room', besides(s, slot), <Empty key={`e${slot}`} s={s} slot={slot} />];
  return <><Signs s={s} from={from} held={from === null ? slot : aim ?? from} /><Sheet side class="station" title={title} sub={sub} onClose={back}>{body}{(took || slot !== null || from !== null || choosing) && <footer class="st-foot">{(slot !== null || from !== null || choosing) && <Button kind="quiet" icon="back" onClick={back}>{choosing ? 'Back' : from !== null ? 'Leave it where it is' : 'Whole base'}</Button>}{took && <Button kind="quiet" icon="undo" hot="u" onClick={() => { preview(null); undo(); }}>Take back {took}</Button>}</footer>}</Sheet></>;
}
const NUMBER = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], word = (n: number): string => NUMBER[n] ?? `${n}`;
function count(s: GameState): string { const all = s.rooms.filter((r): r is Room => !!r), up = all.filter(r => !r.left && !r.broken).length, bad = all.filter(r => r.broken).length, open = outerOpen(s) ? SLOTS : 6, wet = SLOTS - open; return `${all.length ? `${cap(word(up))} online, ${bad ? `${word(bad)} wrecked, ` : ''}${word(open - all.length)} empty` : `${cap(word(open))} empty rooms round one gate`}${wet ? `, ${word(wet)} sealed` : ''}.`; }

// ---- nothing chosen: the whole station ---------------------------------------------------------------------------------------------------
function Overview({ s }: { s: GameState }) {
  const busy = site(s), sums = facts(s), none = !s.rooms.some(Boolean), wall = shown(s, 'raids') || s.wall < 100, sinking = wall && s.wall <= 35;
  const wrecked = s.rooms.flatMap((r, i) => (r && r.broken > 0 ? [{ r, i }] : []));
  // what somebody points at stays the suggestion, even when a better one can be paid for just then
  const at = ghostAt, next = (at && !s.rooms[at.slot] && offers(s, at.slot).find(o => o.id === at.id)) || best(s);
  return <div class="st-all">
    {sinking && <Wall key="wall" s={s} first />}
    {none && <p class="story">Nine hundred metres of rock overhead, and one gate that answers. The rooms round it have lights, air and nothing else.</p>}
    {busy && <Building slot={busy.slot} room={busy.room} />}
    {s.rooms.some(r => r?.id === 'drill') && <Hall s={s} />}
    {firstRoom(s) ? <FirstRooms s={s} /> : next ? <Next s={s} o={next} busy={!!busy} /> : <p class="hint">{outerOpen(s) ? 'Every room we know how to build is built.' : <>The inner ring is full. The outer ring has twelve more rooms and no power. <TopicLink s={s} id="drainage" /> would open it.</>}</p>}
    {wrecked.length > 0 && <div class="st-wreck">{wrecked.map(({ r, i }) => <button type="button" key={i} onClick={() => set({ slot: i })}>
      <Icon name="danger" size={17} /><span>{ROOMS[r.id].name}, wrecked<Due r={r} /></span></button>)}</div>}
    <h3>What the rooms bring us</h3>
    {sums.length ? <div class="st-facts">{sums.map(f => <div key={f.key} tabIndex={0} class={`r-${f.icon}`} {...tip(() => <Sum title={cap(f.text)} lines={f.lines} total={f.lines.length > 1 ? Math.round(f.v * 100) / 100 : undefined} unit={f.unit} />)}><Icon name={f.icon} size={19} /><b>{f.v < 0 ? '\u2212' : '+'}{half(Math.abs(f.v))}{f.unit}</b><small>{f.short}</small></div>)}</div>
      : <p class="hint">{busy ? 'Nothing yet. A room counts from the moment it is finished.'
        : 'Nothing yet. A finished room works for us every week, and harder next to the right neighbour.'}</p>}
    {wall && !sinking && <Wall key="wall" s={s} />}
    <WayStations s={s} />
  </div>;
}
const Building = ({ slot, room }: { slot: number; room: Room }) => <button type="button" class="st-card" onClick={() => set({ slot })}>
  <Pic model="room_building" /><span><small>Under construction</small><b>{ROOMS[room.id].name}</b><Due r={room} /></span></button>;
/** A room that is being built or repaired: a bar that fills, and the time it still takes. */
function Due({ r }: { r: Room }) {
  const left = r.left || r.broken, of = weeks(r.left > 0 ? def(r.id).weeks : BAL.raid.breakWeeks); if (left <= 0) return null;
  return <span class="st-due"><Live v={of - left} of={of} tone={r.left > 0 ? 'bronze' : 'red'} label={r.left > 0 ? 'Construction' : 'Repairs'} /><Left s={left} /></span>;
}
/** How long until we could pay for this, at what comes in now. */
function saving(s: GameState, id: RoomId): string {
  const short = roomCost(s, id).filter(([k, n]) => s.res[k] < n), what = list(short.map(([k, n]) => `${n - s.res[k]} ${RES_NAME[k]}`)); if (!what) return '';
  const wait = Math.max(...short.map(([k, n]) => { const per = incomeOf(s, k); return per > 0 ? ((n - s.res[k] - (s.part[k] ?? 0)) * WEEK) / per : Infinity; }));
  return `${what} short.${wait < weeks(30) ? ` About ${about(wait)}.` : ' Teams sometimes bring it home.'}`;
}
/** The first visit: two rooms to start with, each in the best place for it. */
function FirstRooms({ s }: { s: GameState }) {
  const free = s.rooms.flatMap((r, i) => (!r && (i < 6 || outerOpen(s)) ? [i] : [])), all = free.flatMap(i => offers(s, i)).sort((a, b) => b.score - a.score);
  return <><h3>The first room</h3>{FIRST_ROOMS.map((id, i) => <Next key={id} s={s} o={all.find(o => o.id === id)!} busy={false} label="Start with" hot={i === 0} />)}</>;
}
function Next({ s, o, busy, label, hot = true }: { s: GameState; o: Offer; busy: boolean; label?: string; hot?: boolean }) {
  const d = def(o.id), short = saving(s, o.id), no = hurdle(s, o);
  return <section class={cx('st-next', busy && 'later')} aria-label="What to build next" {...seen(o.slot, o.id)}>
    <button type="button" class="st-card" onClick={() => set({ slot: o.slot })} {...tip(() => <div class="sum"><b>{d.name}</b><small>{d.text}</small><p><span>{besides(s, o.slot)}</span></p></div>)}><Pic model={`room_${o.id}`} /><span><small>{label ?? (busy ? 'After that' : short ? 'Worth saving for' : 'Haverkamp would build')}</small><b>{again(s, o.id)}</b><em>{cap(d.gives)}</em></span></button>
    <p class="story">{reason(s, o)}</p><Bonuses o={o} />{!busy && short && <p class="st-short">{short}</p>}
    {busy ? null : <Button wide kind={short ? 'plain' : 'gold'} hot={hot ? 'Enter' : undefined} no={no ? short || no : undefined} onClick={() => raise(o)}><span class="st-pay">Build it {o.slot < 6 ? 'by the gate' : 'in the outer ring'} for <Price s={s} id={o.id} /></span></Button>}
  </section>;
}
const raise = (o: Offer): void => { hideTip(); if (act({ do: 'build', slot: o.slot, room: o.id }).ok) { preview(null); set({ slot: o.slot }); } };
const Price = ({ s, id }: { s: GameState; id: RoomId }) => <>{roomCost(s, id).map(([k, n]) => <span key={k} class={cx('st-cost', s.res[k] < n && 'short')}><ResTag res={k} n={n} /></span>)}</>;
const Bonuses = ({ o }: { o: Offer }) => (o.own.length || o.helps.length ? <ul class="st-ties">{o.own.map(t => <li key={t}><Icon name="bond" size={15} />{t}</li>)}{o.helps.map(h => <li key={h.id + h.text}><Icon name="hand" size={15} />Helps {the(h.id)}: {gainOf(h.text)}</li>)}</ul> : null);

function Wall({ s, first }: { s: GameState; first?: boolean }) {
  const { points, price } = repairPrice(s), wait = repairWait(s), r = repairReply(s), mend = sum(s, 'mend'), low = s.wall <= 35;
  const no = wait > 0 ? 'The repair crews have done all they can for now.' : r.ok ? undefined : r.why;
  return <section class={cx('st-wall', first && 'first')}>
    <h3>Integrity <small>{s.wall} of 100{mend > 0 && s.wall < 100 ? `, +${mend} a week` : ''}</small></h3>
    <Bar v={s.wall} tone={low ? 'red' : 'stone'} label="Integrity" />
    {s.wall >= 100 ? <p>Shields up, doors sound. Nothing to repair.</p> : <div><p>{low ? 'At nothing the base falls.' : 'Attacks break it.'}</p>
      <Button hot="p" icon="wall" kind={low && !wait ? 'gold' : 'plain'} no={no} onClick={() => act({ do: 'repair' })}><span class="st-pay">
        {wait > 0 ? <>Repair again in <Left s={wait} /></> : <>Repair {points} for <span class="st-cost"><ResTag res="supply" n={price} /></span></>}</span></Button></div>}
  </section>;
}
function WayStations({ s }: { s: GameState }) {
  const kept = s.worlds.filter(w => (w.station === 1 || w.building > 0) && !w.silent), known = s.study.done.includes('way_stations'), pays = (w: World): [Res, number][] => RES.map(r => [r, w.station === 1 ? (w.yield[r] ?? 0) + landIncome(w, r) : 0] as [Res, number]).filter(([, n]) => n > 0);
  return <><h3>Outposts {kept.length > 0 && <small>{kept.filter(w => w.station === 1).length} running</small>}</h3>{kept.length ? <div class="st-ways">{kept.map(w => <button type="button" key={w.i} onClick={() => openWorld(w.i)}><Icon name="way" size={17} /><b>{w.name}</b>{w.station === 1 ? <span class="yield">{pays(w).map(([r, n]) => <ResTag key={r} res={r} n={`+${half(n)}`} />)}</span> : <small>ready in <Left s={w.building} /></small>}</button>)}</div>
    : <p class="hint">{known ? 'None yet. An outpost is a pressurised module by a gate we have visited, with one of us in it. Choose a system on the map.' : <>None yet. <TopicLink s={s} id="way_stations" /> comes first.</>}</p>}</>;
}
/** The name of a project, and the way to it. */
function TopicLink({ s, id }: { s: GameState; id: TopicId }) {
  const now = s.study.current === id, pts = Math.floor(s.study.points[id] ?? 0), open = shown(s, 'research');
  return <button type="button" class="st-topic" onClick={e => { e.stopPropagation(); if (open) openPanel('research', { topic: id }); }} {...tip(() => <div class="sum"><b>{TOPICS[id].name}</b><small>{TOPICS[id].text}</small><p class="good"><span>{TOPICS[id].gives}</span></p><p><span>{now ? 'In progress' : pts ? 'Paused' : 'Not started'}</span><i>{pts} of {topicCost(id)}</i></p>{!open && <small>The labs start with the first mission.</small>}</div>)}><Icon name={now ? 'research' : 'lock'} size={14} />{TOPICS[id].name}{now && ` ${pts}/${topicCost(id)}`}</button>;
}

// ---- an empty room ---------------------------------------------------------------------------------------------------------------------------
function Empty({ s, slot }: { s: GameState; slot: number }) {
  const all = useStill(offers(s, slot).map(o => ({ o, no: hurdle(s, o) })), r => r.o.id), busy = site(s);
  const locked = roomIds.filter(id => !known(s, id) && !enough(s, id));
  const ready = all.filter(r => !r.was.no).map(r => r.now), poor = all.filter(r => r.was.no).map(r => r.now);
  const title = !poor.length ? '' : ready.length ? 'Too expensive for now' : busy || poor.some(r => !r.no) ? '' : 'Nothing we can afford yet';
  return <div class="st-list">
    {busy && <p class="st-note"><Icon name="craft" size={17} />
      <span>We have one construction crew, and they are on {the(busy.room.id)}. <Left s={busy.room.left} /></span></p>}
    {[...ready.map(({ o, no }, i) => <Row key={o.id} s={s} o={o} no={no} first={i === 0} />), title && <h3 key="title">{title}</h3>,
      ...poor.map(({ o, no }, i) => <Row key={o.id} hot={!ready.length && i === 0} s={s} o={o} no={no} quiet={busy ? '' : saving(s, o.id)} />)]}
    {!all.length && <p class="hint">Everything we know how to build is there already. New rooms come out of research.</p>}
    {locked.length > 0 && <><h3>Needs research</h3><div class="st-locked">{locked.map(id => <div key={id} {...seen(slot, id)}><span><b>{ROOMS[id].name}</b><small>{cap(def(id).gives)}</small></span><TopicLink s={s} id={def(id).topic!} /></div>)}</div></>}
  </div>;
}
function Row({ s, o, no, first, hot = first, quiet }: { s: GameState; o: Offer; no: string; first?: boolean; hot?: boolean; quiet?: string }) {
  const d = def(o.id), miss = (d.beside ?? []).filter(b => !o.own.includes(b.text));
  return <button type="button" class={cx('st-row', first && 'first')} data-hot={hot ? 'Enter' : undefined} aria-disabled={no ? 'true' : undefined} {...seen(o.slot, o.id)} {...tip(() => <div class="sum"><b>{d.name}</b><small>{d.text}</small>{o.own.map(t => <p key={t} class="good"><span>{t}</span></p>)}{miss.map(b => <p key={b.text}><span>Not here. {b.text}</span></p>)}{no && <p class="bad"><span>{no}</span></p>}</div>)} onClick={() => raise(o)}>
    <Pic model={`room_${o.id}`} /><span class="what"><b>{d.name}{first && <Key k="Enter" />}</b><small>{s.rooms.some(r => r?.id === o.id) ? 'A second one. ' : ''}{cap(d.gives)}</small></span><span class="price"><Price s={s} id={o.id} /><small>{span(weeks(d.weeks))}</small></span>
    {(first || o.own.length > 0 || o.helps.length > 0 || quiet) && <span class="more">{first && <em class="story">{reason(s, o)}</em>}<Bonuses o={o} />{quiet && <small>{quiet}</small>}</span>}</button>;
}
function Sealed({ s }: { s: GameState }) {
  const id: TopicId = 'drainage', now = s.study.current === id, pts = s.study.points[id] ?? 0, cost = topicCost(id), open = shown(s, 'research');
  return <div class="st-wet"><p class="story">{TOPICS[id].text}</p><div class="st-gives"><Icon name="research" size={19} /><span><b>{TOPICS[id].name}</b><small>{TOPICS[id].gives}</small></span></div>
    {(now || pts > 0) && <><Live v={pts} of={cost} label={TOPICS[id].name} />
      <p class="hint">{Math.floor(pts)} of {cost}. {now ? <>Finished in <Left s={topicTime(s, id)} /></> : 'Paused for something else.'}</p></>}
    {open ? <Button wide icon="research" hot="Enter" kind={now ? 'plain' : 'gold'} onClick={() => openPanel('research', { topic: id })}>
      {now ? 'See the research' : 'Choose it in Research'}</Button>
      : <p class="hint">The labs start with the first mission. This can be one of the first projects.</p>}</div>;
}
/** How far the reactor is with the next gate window. */
const Charge = ({ s }: { s: GameState }) => <span class="st-due">
  <Live v={chargeTime(s) - nextWindow(s)} of={chargeTime(s)} tone="bronze" label="Charge of the next window" /><Left s={nextWindow(s)} /></span>;
function GateRoom({ s }: { s: GameState }) {
  const near = roomIds.filter(id => def(id).beside?.some(b => b.room === 'gate')), raids = shown(s, 'raids'), more = (['second_console', 'muffled_strokes'] as TopicId[]).filter(t => !s.study.done.includes(t));
  const most = windowsMost(s), wait = nextWindow(s), odds = raidOdds(s);
  return <div class="st-gate"><p class="story">A wheel six metres high and a sheet of water standing on its edge. For forty-six years it did nothing at all. Then it moved.</p>
    <div class="facts">
      <p><span>Gate windows ready</span><b>{most ? `${s.openings} of ${most}` : 'None, the gate is shut down'}</b></p>
      {most > 0 && <p><span>The next one</span>{Number.isFinite(wait) ? <Charge s={s} /> : <b>once one is used</b>}</p>}
      <p><span>Echo</span><b>{s.echo}, {signed(echoDrift(s))} a week</b></p>
      {raids && <p><span>Attack within a week</span><b class={odds >= 15 ? 'bad' : ''}>{odds}%</b></p>}
      {raids && <p><span>If it comes, we hold</span><b>{holdOdds(s)}%</b></p>}
    </div>
    {most > 0 && <p class="hint">A window takes {span(chargeTime(s))} to charge.
      {more.length > 0 && <> It goes faster with {more.map((t, i) => <span key={t}>{i ? ' and ' : ''}<TopicLink s={s} id={t} /></span>)}</>}</p>}
    <h3>Rooms that work better next to it</h3><ul class="st-near">{near.map(id => { const at = s.rooms.findIndex((r, i) => r?.id === id && i < 6), any = s.rooms.findIndex(r => r?.id === id), t = def(id).beside!.find(b => b.room === 'gate')!.text; return <li key={id} class={at >= 0 ? 'had' : ''}><Icon name={at >= 0 ? 'check' : 'bond'} size={16} />{any >= 0 ? <button type="button" onClick={() => set({ slot: at >= 0 ? at : any })}>{ROOMS[id].name}</button> : <b>{ROOMS[id].name}</b>}<small>{cap(gainOf(t))}</small></li>; })}</ul></div>;
}

// ---- a room that stands -------------------------------------------------------------------------------------------------------------------------
/** What is going on in there. */
function inside(s: GameState, id: RoomId): ComponentChildren {
  const t = s.study.current;
  switch (id) {
    case 'watch': case 'bulkheads': case 'battery': case 'sluice': return shown(s, 'raids') ? `Within a week: ${raidOdds(s)}% that we are attacked, ${holdOdds(s)}% that we hold.` : 'Nothing hostile has come through our gate yet.';
    case 'quarters': return `${here(s).length} people, ${rosterCap(s)} beds.`;
    case 'lab': case 'archive': {
      if (!t) return 'No project chosen.'; const pts = s.study.points[t] ?? 0, cost = topicCost(t);
      return <>In progress: {TOPICS[t].name}, {Math.floor(pts)} of {cost}.
        <span class="st-due"><Live v={pts} of={cost} label={TOPICS[t].name} /><Left s={topicTime(s, t)} /></span></>;
    }
    case 'infirmary': { const l = s.crew.filter(c => c.state === 'hurt'); return l.length ? `Wounded: ${list(l.map(c => `${c.short} (${clock(c.left)})`))}.` : 'Nobody is in it.'; }
    case 'pumps': return `Integrity is at ${s.wall}.`;
    case 'felt': return `Echo is ${s.echo}. ${-echoDrift(s)} of it fades in a week.`;
    case 'console': {
      const most = windowsMost(s); return most ? <>{s.openings} of {most} gate windows ready.{Number.isFinite(nextWindow(s)) && <Charge s={s} />}</> : 'The gate is shut down.';
    }
    case 'strongroom': return `${s.relics.filter(r => r.state === 'kept').length} of ${relicSlots(s)} places in storage are taken.`;
    case 'loft': { const d = s.crew.filter(c => c.state === 'dead').map(c => c.short); return d.length ? `Lit for ${list(d)}.` : 'No lights yet.'; }
    case 'guesthouse': { const p = powerIds.filter(k => s.powers[k].met); return p.length ? `Ready for ${list(p.map(k => POWERS[k].the))}.` : 'No guests yet.'; }
    case 'foundry': return `${s.res.bellmetal} ${RES_NAME.bellmetal} in store.`;
    case 'workshop': return craftable(s).length ? '' : 'It has made everything it knows how to make.';
  }
}
const LEADS: Partial<Record<RoomId, ['crew' | 'research' | 'envoys', string]>> = { lab: ['research', 'See the research'], archive: ['research', 'See the research'], quarters: ['crew', 'See the crew'], infirmary: ['crew', 'See the crew'], drill: ['crew', 'See the crew'], guesthouse: ['envoys', 'See the envoys'], strongroom: ['research', 'See what we found'] };
function RoomPanel({ s, slot, room, pickUp }: { s: GameState; slot: number; room: Room; pickUp: (i: number) => void }) {
  const d = def(room.id), had = fit(s, slot, room.id), later = fit(settled(s), slot, room.id), better1 = better(s, slot), up = !room.left && !room.broken, lead = LEADS[room.id], back = refund(s, slot), poor = s.res.supply < BAL.build.move ? `Needs ${BAL.build.move} Supply.` : undefined, line = up ? inside(s, room.id) : '', helped = links(settled(s)).filter(l => l.b === slot && l.a !== slot);
  const where = (id: RoomId): string => { const i = s.rooms.findIndex(r => r?.id === id); return i < 0 ? (known(s, id) ? 'we have none' : `needs ${TOPICS[def(id).topic!].name}`) : 'too far away'; };
  return <div class="st-room">
    {room.left > 0 && <div class="st-state"><Icon name="craft" size={19} /><span><b>Under construction</b><Due r={room} /></span></div>}
    {room.broken > 0 && <div class="st-state broken"><Icon name="danger" size={19} />
      <span><b>Wrecked</b>Until it is repaired it does nothing, for us or for the rooms next to it.<Due r={room} /></span></div>}
    <p class="story">{d.text}</p>
    <div class="st-gives"><Icon name={up ? 'check' : 'clock'} size={19} /><span><b>{cap(d.gives)}</b>{line && <small>{line}</small>}</span></div>
    {lead && up && shown(s, lead[0]) && <Button kind="quiet" class="st-go" icon={lead[0]} onClick={() => openPanel(lead[0])}>{lead[1]}</Button>}
    {room.id === 'workshop' && up && <Bench s={s} />}
    {room.id === 'drill' && <Hall s={s} />}
    {((d.beside?.length ?? 0) > 0 || helped.length > 0) && <><h3>Next door</h3><ul class="st-near">
      {(d.beside ?? []).map(b => { const on = had.includes(b.text), soon = !on && later.includes(b.text); return <li key={b.text} class={on ? 'had' : soon ? 'soon' : ''}><Icon name={on ? 'check' : soon ? 'clock' : 'bond'} size={16} /><b>{b.room === 'gate' ? 'The gate' : ROOMS[b.room].name}</b><small>{gainOf(b.text)}{on ? '' : soon ? ', when both are working' : b.room === 'gate' ? ', but not from here' : `, but ${where(b.room)}`}</small></li>; })}
      {helped.map(l => <li key={`h${l.a}`} class="had"><Icon name="hand" size={16} /><button type="button" onClick={() => set({ slot: l.a })}>{ROOMS[s.rooms[l.a]!.id].name}</button><small>gets {l.text} from this</small></li>)}
    </ul></>}
    {better1 && better1.gain.length > 0 && <div class="st-better" onMouseEnter={() => preview(better1.to, room.id)} onMouseLeave={() => preview(null)}><p><b>It would do better {spotName(better1.to).toLowerCase().replace(/^outer/, 'in the outer')}</b>{better1.gain.map(t => <small key={t}><Icon name="bond" size={14} /> {t}</small>)}</p><Button hot="b" no={poor} onClick={() => { preview(null); if (act({ do: 'move_room', from: slot, to: better1.to }).ok) set({ slot: better1.to }); }}><span class="st-pay">Move it there <ResTag res="supply" n={BAL.build.move} /></span></Button></div>}
    <div class="two st-acts"><Button icon="move" hot="m" no={poor} onClick={() => pickUp(slot)}><span class="st-pay">Move <ResTag res="supply" n={BAL.build.move} /></span></Button><Button icon="close" hot="x" onClick={() => act({ do: 'clear_room', slot })} tip={() => <p class="why">{room.left > 0 ? 'Stop the work and' : 'Take everything out and'} get {back} Supply back.</p>}><span class="st-pay">{room.left > 0 ? 'Cancel' : 'Strip out'} <ResTag res="supply" n={back} plus /></span></Button></div>
  </div>;
}
/** What the workshop can make. */
function Bench({ s }: { s: GameState }) {
  const makes = craftable(s); if (!makes.length) return null;
  return <><h3>Make something</h3><div class="st-kits">{makes.map(k => { const d = KITS[k] as KitDef, r = craft({ ...copy(s), kits: [...s.kits] }, k); return <button type="button" key={k} aria-disabled={r.ok ? undefined : 'true'} {...tip(() => <div class="sum"><b>{d.name}</b><small>{d.text}</small>{!r.ok && <p class="bad"><span>{r.why}</span></p>}</div>)} onClick={() => { hideTip(); act({ do: 'craft', kit: k }); }}><Icon name="kit" size={17} /><span><b>{d.name}</b><small>{cap(d.gives)}</small></span><ResTag res="supply" n={kitPrice(s, k)} /></button>; })}</div></>;
}
/** What it costs, asked of the rules with a full purse. */
function kitPrice(s: GameState, k: KitId): number { const t = { ...copy(s), kits: [...s.kits] }, purse = 1000; t.res.supply = purse; craft(t, k); return purse - t.res.supply; }

// ---- a room in the air ---------------------------------------------------------------------------------------------------------------------------------
interface Place { i: number; v: number; more: string[]; less: string[]; swap: Room | null }
/** Everywhere it could go, best first. */
function places(s: GameState, from: number): Place[] {
  const all = keep(`places ${from}`, mark(s), () => {
    const was = settled(s), of = taste(s), base = worth(was, of), out: Place[] = [];
    for (let i = 0; i < SLOTS; i++) if (i !== from && (i < 6 || outerOpen(s))) {
      const then = swapped(was, from, i); out.push({ i, v: worth(then, of) - base, more: gained(was, then, from, i), less: gained(then, was, i, from), swap: s.rooms[i] });
    }
    return out.sort((a, b) => b.v - a.v || (a.swap ? 1 : 0) - (b.swap ? 1 : 0) || a.i - b.i);
  });
  return all.filter(o => moveReply(s, from, o.i).ok);
}
function Move({ s, from, to, put }: { s: GameState; from: number; to: number | null; put: (to: number) => void }) {
  const id = s.rooms[from]!.id, at = fit(settled(s), from, id), all = useStill(places(s, from), o => o.i).map(o => o.now);
  const aimed = all.find(o => o.i === to), good = all.filter(o => o.v > 0.05 && o !== aimed).slice(0, aimed ? 4 : 5), rows = aimed ? [aimed, ...good] : good;
  useEffect(() => { if (to !== null && to >= 0) preview(to, id); else preview(null); return () => preview(null); }, [to]);
  return <div class="st-list"><p class="st-note"><Icon name="bond" size={17} /><span>{at.length ? `Where it is now. ${at.join('. ')}.` : 'Where it is now it gets nothing from its neighbours.'}</span></p>
    {rows.map((o, k) => <button type="button" key={o.i} class={cx('st-row place', k === 0 && 'first')} data-hot={k === 0 ? 'Enter' : undefined} {...seen(o.i, id)} onClick={() => put(o.i)}><span class="what"><b>{spotName(o.i)}{k === 0 && <Key k="Enter" />}</b><small>{o.swap ? `Changes places with ${the(o.swap.id)}` : 'Empty now'}</small></span><span class={cx('price', o.more.length && !o.less.length ? 'good' : o.less.length && !o.more.length ? 'bad' : '')}>{o.more.length ? (o.less.length ? 'a trade' : 'better') : o.less.length ? 'worse' : 'the same'}</span>{(o.less.length > 0 || o.more.length > 0) && <span class="more"><ul class="st-ties">{tally(o.more).map(t => <li key={t}><Icon name="plus" size={15} />{t}</li>)}{tally(o.less).map(t => <li key={`-${t}`} class="bad"><Icon name="minus" size={15} />{t}</li>)}</ul></span>}</button>)}
    <p class="hint">{good.length ? 'Anywhere else it does no better.' : 'It would do no better anywhere else.'} Any room in the picture will take it. If there is something there already, the two change places.</p>
  </div>;
}
