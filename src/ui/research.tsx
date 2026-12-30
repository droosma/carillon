// What we are finding out, what we brought home, and what is in the store. Three tabs, one shape: everything there is on the
// left, and whatever is chosen explained on the right, with the one or three things you can do about it.
import { signals } from '../core/address.ts';
import { Addresses } from './address.tsx';
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { KITS, RELICS } from '../content/gear.ts';
import { MINORS, POWERS, TREATIES } from '../content/powers.ts';
import { ROOMS } from '../content/rooms.ts';
import { BRANCHES, TOPICS } from '../content/topics.ts';
import { BIOMES } from '../content/biomes.ts';
import { LIFE } from '../content/life.ts';
import { WORKS } from '../content/works.ts';
import { shown } from '../core/adviser.ts';
import type { KitDef, RelicDef, RoomDef, TopicDef, TreatyDef, WorkDef } from '../core/defs.ts';
import { full, workIds } from '../core/ground.ts';
import { working } from '../core/mods.ts';
import { kitSlots } from '../core/people.ts';
import { RES_NAME } from '../core/fx.ts';
import { biomeIds, findings, living } from '../core/life.ts';
import { opinion } from '../core/powers.ts';
import { forecast } from '../core/labour.ts';
import { craft, craftable, findingsBrief, findingsShort, relic, relicReply, relicSlots, roomCost, study, tooSoon, topicCost, topicIds, topicOpen } from '../core/station.ts';
import { endingsShown, routes, type Route } from '../core/story.ts';
import { list, signed } from '../core/text.ts';
import { clock, span, weeks } from '../core/time.ts';
import type { BiomeId, GameState, KitId, MinorId, PowerId, RelicId, Res, TopicId, TreatyId } from '../core/types.ts';
import { incomeLines, incomeOf } from '../core/week.ts';
import { sound } from '../audio/sound.ts';
import { doneAt, Left, Live } from './clock.tsx';
import { Icon } from './icons.tsx';
import { labSpots, understanding, Yield } from './land.tsx';
import { openPanel } from './map.tsx';
import { Button, Crest, cx, Dots, hideTip, Mask, PHONE, ResTag, Sheet, Sum, tip, useMedia } from './parts.tsx';
import './research.css';
import { act, game, set, toast, ui, undo, undoName } from './session.ts';

type Tab = 'topics' | 'signals' | 'shelf' | 'store';
type Branch = keyof typeof BRANCHES;
const T = (id: TopicId): TopicDef => TOPICS[id];
const branches = Object.keys(BRANCHES) as Branch[], kitIds = Object.keys(KITS) as KitId[];

// ---- how long things take --------------------------------------------------------------------------------------------------
const has = (s: GameState, id: TopicId): boolean => s.study.done.includes(id);
const points = (s: GameState, id: TopicId): number => s.study.points[id] ?? 0;
/** What has gone into it so far, as people count. */
const whole = (s: GameState, id: TopicId): number => Math.floor(points(s, id) + 1e-6);
/** Worked out once for every picture of the panel: emptied whenever it is drawn again. */
const times = new Map<string, number>();
/** Seconds until all of these are known, one after the other, as things are now. The share of the address computer counts too. */
function until(s: GameState, ids: TopicId[]): number {
  const key = ids.join(), had = times.get(key); if (had !== undefined) return had; const last = ids.filter(t => !has(s, t)).at(-1), out = last ? forecast(s, { topics: ids.filter(t => !has(s, t)) }).topics.get(last) ?? Infinity : 0; times.set(key, out); return out;
}
/** A running time under a name, or why there is none. */
const long = (n: number): string => (Number.isFinite(n) ? clock(n) : 'nothing coming in');
/** What the rules would answer, without asking them to do it. */
const refusal = (s: GameState, f: (copy: GameState) => { ok: true } | { ok: false; why: string }): string => { const r = f(structuredClone(s)); return r.ok ? '' : r.why; };
/** Everything that has to be known first, nearest last. */
function before(s: GameState, id: TopicId, out: TopicId[] = []): TopicId[] { for (const t of T(id).after) if (!has(s, t) && !out.includes(t)) { before(s, t, out); out.push(t); } return out; }
const leadsTo = (id: TopicId): TopicId[] => topicIds.filter(t => T(t).after.includes(id));
/** Which of the four ways out ask for this, once anybody is thinking about ways out: those where knowing it counts for something. */
function wanted(s: GameState, id: TopicId): Route[] {
  if (T(id).tier < 3 || !endingsShown(s)) return []; const at = (on: boolean): Route[] => routes({ ...s, study: { ...s.study, done: on ? [...s.study.done, id] : s.study.done.filter(t => t !== id) } }), a = at(false), b = at(true); return b.filter((r, i) => r.goals.some((g, k) => g.have > a[i].goals[k].have));
}
type State = 'known' | 'now' | 'open' | 'shut';
const stateOf = (s: GameState, id: TopicId): State => (has(s, id) ? 'known' : s.study.current === id ? 'now' : topicOpen(s, id) ? 'open' : 'shut');

const studyIt = (id: TopicId): boolean => act({ do: 'study', topic: id }).ok;

// ---- small pictures --------------------------------------------------------------------------------------------------------
const OWN: Record<string, string> = {
  felt: '<path d="M3 12h2.500l2-6 3 12 2.500-9 1.800 5 1.500-3 1.200 1.500H21"/><path d="M4 20.500h16M4 3.500h16" stroke-dasharray="2 2.500"/>',
  console: '<path d="M3.500 10.500 6 6h12l2.500 4.500V18h-17z"/><path d="M3.500 10.500h17M7.700 10.500V15M12 10.500V15M16.300 10.500V15M9 6V4M15 6V4"/>',
  rest: '<path d="M12 3.500v7"/><path d="M7.500 6.500a7.500 7.500 0 1 0 9 0"/><path d="M9.500 14.500h5"/>',
  drain: '<circle cx="12" cy="12" r="2"/><path d="M12 7.500a4.500 4.500 0 0 1 3.900 2.200l4-2.300A9 9 0 0 0 12 3zM8.100 14.200a4.500 4.500 0 0 1 0-4.500l-4-2.300a9 9 0 0 0 0 9.100zM15.900 14.300a4.500 4.500 0 0 1-3.900 2.200V21a9 9 0 0 0 7.900-4.400z"/>',
  sluice: '<path d="M4 4v16M20 4v16M4 7h5v10H4M20 7h-5v10h5"/><path d="M12 19V5M10 7.500 12 5l2 2.500"/>',
  pennant: '<path d="M6 21V3.500M6 4.500l12.500 4L6 12.500" fill="currentColor"/>',
};
const SIGN: Record<TopicId, string> = {
  felt_lining: 'felt', overtones: 'echo', second_console: 'console', long_ring: 'bold', muffled_strokes: 'bell', rest_notation: 'rest', great_chord: 'chord', way_stations: 'way', drainage: 'drain', breakwater: 'wall', sluice_works: 'sluice', bell_founding: 'bellmetal', counter_ringing: 'tone', breach: 'raid',
  field_dressing: 'medic', ropework: 'danger', fourth_seat: 'crew', light_packs: 'kit', quilted_coats: 'vanguard', long_walks: 'parley', old_hands: 'level', good_manners: 'envoys', plain_language: 'advocate', open_minutes: 'story', asylum: 'hand', mutual_aid: 'accord', precedent: 'lore', standing: 'mandate',
  field_biology: 'scout', tissue_repair: 'medic', cold_sleep: 'clock', calm_compounds: 'parley', field_surgery: 'hand', living_grafts: 'kit', second_wind: 'level',
};
function Sign({ name, size = 20 }: { name: string; size?: number }) { return OWN[name] ? <svg class="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={1.8} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: OWN[name] }} /> : <Icon name={name} size={size} />; }

/** Everything on the shelf and in the store, drawn on a grid of 48. Parts with class f are filled in lightly. */
const ART: Record<RelicId | KitId, string> = {
  umbrella_ferrule: '<path class="f" d="M24 7 38 15v17L24 41 10 32V15z"/><path d="M24 7 38 15v17L24 41 10 32V15zM24 13l9 5v11l-9 6-9-6V18z"/><path d="M19 21l10 6M29 20l-9 8M22 18.500l5 11"/>',
  ninth_index: '<path class="f" d="M15 6l19 5 1 27-20 4-4-18z"/><path d="M15 6l19 5 1 27-20 4-4-18zM15 6l3 17-3 19M18 23l17-3M22 14.500l8 1.800M22.500 28.500l8-1.300M22 34l8-1.500"/><path stroke-dasharray="1 2.600" d="M22 18.500l8 1"/>',
  sleeping_lamp: '<path class="f" d="M24 6c8 0 12 6 12 11.500S32 26 30 30H18c-2-4-6-7-6-12.500S16 6 24 6z"/><path d="M24 6c8 0 12 6 12 11.500S32 26 30 30H18c-2-4-6-7-6-12.500S16 6 24 6zM17 17c2 2.700 4.500 4 7 4s5-1.300 7-4M19 20.500l-1.500 2.200M24 21.500V24M29 20.500l1.500 2.200M18 30v4h12v-4M14 41c0-4 2-7 5-7h10c3 0 5 3 5 7z"/>',
  borrowed_clock: '<circle class="f" cx="20" cy="22" r="13"/><circle cx="20" cy="22" r="13"/><path d="M20 14.500V22l5 3M20 9V5M16.500 5h7M11 32.500 8 38M20 12v.2M10.500 22h.2M20 32v-.2"/><path d="M31.500 25.500H41V42l-2.400-2-2.400 2-2.300-2-2.400 2V28M35 31h3M35 35h3"/>',
  spring_token: '<circle class="f" cx="24" cy="24" r="16"/><circle cx="24" cy="24" r="16"/><circle cx="24" cy="24" r="5"/><path d="M24 8v11M24 29v11M8 24h11M29 24h11M12.700 12.700l7.800 7.800M27.500 27.500l7.800 7.800M35.300 12.700l-7.800 7.800M20.500 27.500l-7.800 7.800"/>',
  bale_hook: '<path class="f" d="M12 7h24a4 4 0 0 1 0 8H12a4 4 0 0 1 0-8z"/><path d="M12 7h24a4 4 0 0 1 0 8H12a4 4 0 0 1 0-8zM14 8.500v5M17 8.500v5M20 8.500v5M28 8.500v5M31 8.500v5M34 8.500v5M23 15v11.500a7 7 0 1 1-11.500 5.300L10 26M25.500 15v11a9.500 9.500 0 1 1-16 7L10 26"/>',
  quiet_thread: '<path class="f" d="M17 13h14v22H17z"/><path d="M14 8h20v5H14zM14 35h20v5H14zM17 13v22M31 13v22M17 18.500l14-2.500M17 23l14-2.500M17 27.500 31 25M17 32l14-2.500M31 29c7-1 10 1 10 4.500S38 38 40 41"/>',
  forged_paper: '<path class="f" d="M11 6h20l6 6v26H11z"/><path d="M26 38H11V6h20l6 6v15M31 6v6h6M16 16h15M16 21h15M16 26h9"/><circle cx="33" cy="32" r="5.500"/><path d="M29.500 36.500 28 43l5-2.500L38 43l-1.500-6.500M31 32l1.500 1.500L35.500 30"/>',
  relief_order: '<path class="f" d="M13 6h22v30H13z"/><path d="M13 6h22v30H13zM18 13h12M18 18h12M18 23h7M24 31v12l-4-3.500M24 43l4-3.500"/><circle cx="24" cy="31" r="4.500"/>',
  first_spoon: '<path class="f" d="M10 34c0-12 5-20 14-22s15 6 14 16-6 13-14 13-14-2-14-7z"/><path d="M10 34c0-12 5-20 14-22s15 6 14 16-6 13-14 13-14-2-14-7zM24 12V6M20 6h8M16 32c0-7 3-12 8-14M31 24l-3 4 3 3-3 5"/>',
  weather_whistle: '<path class="f" d="M14 41V19l10-9 10 9v22z"/><path d="M14 41V19l10-9 10 9v22zM24 10v31M14 25h20M14 33h20"/><path d="M8 17c-3 2-3 6 0 8M40 17c3 2 3 6 0 8M4 13c-4 4-4 12 0 16M44 13c4 4 4 12 0 16" transform="translate(3.600 0) scale(.85 1)"/>',
  held_ribbon: '<path class="f" d="M24 14a10 10 0 1 0 0 20 10 10 0 0 0 0-20z"/><path d="M5 17c9-1 10 3 15 8s11 9 17 5 3-13-5-12-9 7-13 12-9 6-13 3-2-11 5-11M43 17c-5-1-7 0-10 2M5 40c6 0 8-2 11-5M43 40c-6 0-10-3-13-7"/>',
  pressed_letter: '<path class="f" d="M9 40c-2-5 1-8 4-6 1-5 6-5 7-1 2-4 7-3 7 1 3-3 7-1 7 1 3-1 6 1 4 5z"/><path d="M11 33V7h22l4 4v22M33 7v4h4M16 15c1.500-1.500 3 1 4.500 0s3 1 4.500 0 3 1 4.500 0M16 20.500c1.500-1.500 3 1 4.500 0s3 1 4.500 0 3 1 6 0M16 26c1.500-1.500 3 1 4.500 0s3 1 4.500 0M9 40c-2-5 1-8 4-6 1-5 6-5 7-1 2-4 7-3 7 1 3-3 7-1 7 1 3-1 6 1 4 5z"/>',
  church_key: '<circle class="f" cx="24" cy="12" r="8"/><circle cx="24" cy="12" r="8"/><path d="M24 8v8M20 12h8M22 20v22h4V20M26 31h9v3.500h-3v2h3V41h-9M20.500 23h7"/>',
  half_a_bridge: '<path class="f" d="M7 24h34v5l-6 1c-7-6-15-6-22 0l-6-1z"/><path d="M7 24h34v5l-6 1c-7-6-15-6-22 0l-6-1zM7 24l8-9h18l8 9M15 15v9M24 15v9M33 15v9"/><path stroke-dasharray="1 3" d="M9 34v8M16 36v6M24 35v7M32 36v6M39 34v8"/>',
  tooth: '<path class="f" d="M13 9c4-3 7-1 11 0 4-1 7-3 11 0 5 4 2 11 0 16-1.500 4-1 15-4 16s-3-11-7-11-4 12-7 11-2.500-12-4-16c-2-5-5-12 0-16z"/><path d="M13 9c4-3 7-1 11 0 4-1 7-3 11 0 5 4 2 11 0 16-1.500 4-1 15-4 16s-3-11-7-11-4 12-7 11-2.500-12-4-16c-2-5-5-12 0-16zM18 24v-5a2.500 2.500 0 0 1 5 0v5M25 24v-5a2.500 2.500 0 0 1 5 0v5M16 24h16M17 13.500h14"/>',
  jacks_timetable: '<path class="f" d="M6 12l12-4v28L6 40zM30 12l12-4v28l-12 4z"/><path d="M6 12l12-4 12 4 12-4v28l-12 4-12-4-12 4zM18 8v28M30 12v28M10 18l4-1.300M10 24l4-1.300M10 30l4-1.300M22 17.500l4 1.300M22 29.500l4 1.300M34 18.500l4-1.300M34 24.500l4-1.300M34 30.500l4-1.300"/><path stroke-dasharray="1 2.600" d="M22 23.500l4 1.300"/>',
  tuning_stone: '<path class="f" d="M9 35c-5-7 0-18 9-20s16 3 17 11-4 13-12 13-11 0-14-4z"/><path d="M9 35c-5-7 0-18 9-20s16 3 17 11-4 13-12 13-11 0-14-4zM17.500 21v4a3.500 3.500 0 0 0 7 0v-4M21 28.500V34M35 12c3.500 1.500 5.500 4.500 6 8M34 6c7 2 11 7 11.500 14"/>',
  signet: '<path class="f" d="M12 32h24v8H12z"/><path d="M12 32h24v8H12zM16 32c0-5 5-5 5-11 0-3-2-4-2-7a5 5 0 0 1 10 0c0 3-2 4-2 7 0 6 5 6 5 11M9 44h30M16 36h2M22 36h4M30 36h2"/>',
  warm_brick: '<path class="f" d="M8 31c0-8 8-12 17-12s16 4 15 12-8 10-17 10S8 38 8 31z"/><path d="M8 31c0-8 8-12 17-12s16 4 15 12-8 10-17 10S8 38 8 31zM15 29c2-3 5-4 8-4M16 14c-3-3.500 2.500-4.500 0-8.500M24.500 13c-3-3.500 2.500-4.500 0-8.500M33 14c-3-3.500 2.500-4.500 0-8.500"/>',
  rope: '<path class="f" d="M8 18c0-5 7-9 16-9s16 4 16 9v10c0 5-7 9-16 9S8 33 8 28z"/><ellipse cx="24" cy="18" rx="16" ry="9"/><ellipse cx="24" cy="18" rx="8" ry="4"/><path d="M8 18v10c0 5 7 9 16 9s16-4 16-9V18M8 23c0 5 7 9 16 9s16-4 16-9M33 35.500c4 1.500 4 5.500 10 4.500"/>',
  field_kit: '<path class="f" d="M6 16h36v23H6z"/><path d="M9 16h30a3 3 0 0 1 3 3v17a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V19a3 3 0 0 1 3-3zM17 16v-4a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v4M22 21h4v4.500h4.500v4H26V34h-4v-4.500h-4.500v-4H22z"/>',
  smoke: '<path class="f" d="M8 19h15v14H8z"/><path d="M8 19h15v14H8zM12 33l-2 9h7l2-9M23 22l5-3v14l-5-3M12 23h6M12 27h3M33 21c2 3 2 7 0 10M37.500 17c4 5 4 13 0 18M42 13c5.500 8 5.500 18 0 26"/>',
  sample_case: '<path class="f" d="M7 13h34v27H7z"/><path d="M10 13h28a3 3 0 0 1 3 3v21a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3V16a3 3 0 0 1 3-3zM18 13V8.500h12V13M18 13v27M30 13v27M7 22h34M7 31h34"/><circle cx="24" cy="26.500" r="2.200"/><circle cx="12.500" cy="35.500" r="1.800"/><path d="M34 17.500h3"/>',
  felt_boots: '<path class="f" d="M13 7h13v20c4 3 12 2 13 10v2H13z"/><path d="M13 7h13v20c4 3 12 2 13 10v2H13zM13 13h13M13 19h13M13 34h25M21 24h5"/><path stroke-dasharray="1 3" d="M9 44h34"/>',
  gifts: '<path class="f" d="M6 22h36v17H6z"/><path d="M6 22h36v17H6zM6 22l5-13h26l5 13M20 22v4h8v-4"/><circle cx="24" cy="15.500" r="3.500"/><path d="M12 31c2-3 3 3 5 0s3 3 5 0M31 34.500c0-5 5-5 5-5s0 5-5 5zM15 18l1.500-5M33 18l-1.500-5"/>',
  pry_bars: '<path class="f" d="M7 33l6-6 5 5-6 6z"/><path d="M7 33l6-6 5 5-6 6zM15.500 29.500 33 12M33 12l4-1 1-4M38 7l3 3M42 13l2 1M36 3l1 2M40 41 20 21M40 41l3-3M20 21c-4 1-8-1-9-5M20 21c1-4-1-8-5-9"/>',
  shields: '<path class="f" d="M11 13C15 7 33 7 37 13v14c0 8-6 13-13 15-7-2-13-7-13-15z"/><path d="M11 13C15 7 33 7 37 13v14c0 8-6 13-13 15-7-2-13-7-13-15zM11 21h26M12 31h24M24 9v33M17 31c1-3 3-2 3-5M29 21c0-3 3-3 2-6"/>',
  hand_bell: '<path class="f" d="M20 17h8v20h-8z"/><path d="M20 17h8v20h-8zM24 37v7M20 22h8M20 32h8M24 25v4M21 17V9a3 3 0 0 1 6 0v8M14 7c-3 4-3 9 0 13M34 7c3 4 3 9 0 13M9 4c-5 6-5 14 0 20M39 4c5 6 5 14 0 20"/>',
  tape_cutters: '<path class="f" d="M12 30a12 12 0 0 1 24 0v3h-5v-3a7 7 0 0 0-14 0v3h-5z"/><path d="M21 18.500A12 12 0 0 0 12 30c0 7 5 12 12 12s12-5 12-12a12 12 0 0 0-9-11.500M22 23.500A7 7 0 0 0 17 30a7 7 0 0 0 14 0 7 7 0 0 0-5-6.500"/><path d="M24 24V13M20 13h8l-1.500-7h-5zM16 11l-3-2M32 11l3-2M24 28v.200"/>',
  moth_lamp: '<path class="f" d="M27 5l7 14-7 24-10-16z"/><path d="M27 5l7 14-7 24-10-16zM17 27l9-6 8-2M26 21l1-16M26 21l1 22M10 12l3 3M7 23h4M39 30l3 2M40 9l-3 3M12 38l3-3"/>',
  long_spoon: '<path class="f" d="M19 29a6 6 0 1 0 0 12 6 6 0 0 0 0-12z"/><path d="M15 24c-3-9 1-17 10-17s14 7 12 14c-1.500 5-6 6-7 11-.8 3.500-2 6-5 7M20 22c-1-5 1-9 5-9s7 4 5 8c-1 2-3 2-3.500 5"/><circle cx="19" cy="35" r="6"/><circle cx="19" cy="35" r="1.600"/>',
  grazer_coat: '<path class="f" d="M18 7 7 14l3 11 5-2v18h18V23l5 2 3-11-11-7c-1 3-3 4.500-6 4.500S19 10 18 7z"/><path d="M18 7 7 14l3 11 5-2v18h18V23l5 2 3-11-11-7c-1 3-3 4.500-6 4.500S19 10 18 7zM15 23v-5M33 23v-5M26 17l-5 8h6l-5 8"/>',
  graft_gel: '<path class="f" d="M15 14h18l4 8v13c0 4-6 7-13 7s-13-3-13-7V22z"/><path d="M15 14h18l4 8v13c0 4-6 7-13 7s-13-3-13-7V22zM19 14V7h10v7M24 23v12M18 29h12"/>',
  jacks_hammer: '<path class="f" d="M11 8h21l7 6-7 6H11z"/><path d="M11 8h21l7 6-7 6H11zM11 8c-4 2-4 10 0 12M20 20v23h6V20M15 8v12M20 38h6M20 34h6"/>',
};
const Art = ({ id, size = 60 }: { id: RelicId | KitId; size?: number }) => <svg class="rs-art" width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width={1.7} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ART[id] }} />;

// ---- moving about with the arrow keys ----------------------------------------------------------------------------------------
const WAY: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
/** The nearest thing in that direction, wherever it is drawn. Choosing follows moving. */
function roam(e: KeyboardEvent): void {
  const way = WAY[e.key], from = (e.target as HTMLElement).closest<HTMLElement>('[data-roam]') ?? (e.currentTarget as HTMLElement).querySelector<HTMLElement>('[data-roam][tabindex="0"]'); if (!way || !from) return; e.preventDefault(); e.stopPropagation();
  const mid = (el: HTMLElement) => { const b = el.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }, [x, y] = mid(from); let best: HTMLElement | null = null, least = Infinity;
  for (const el of (e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[data-roam]')) { const [a, b] = mid(el), along = (a - x) * way[0] + (b - y) * way[1], aside = Math.abs((a - x) * way[1]) + Math.abs((b - y) * way[0]); if (el === from || along < 6) continue; const d = along + aside * 2.4; if (d < least) { least = d; best = el; } }
  if (best) { best.focus(); best.click(); }
}
/** A tip for the pointer only: with the keyboard the panel on the right already says it. */
const hover = (body: () => ComponentChildren): Record<string, unknown> => ({ ...tip(body), onFocus: undefined, onBlur: undefined });

// ---- the panel ---------------------------------------------------------------------------------------------------------------
const TABS: { id: Tab; name: string; icon: string }[] = [{ id: 'topics', name: 'Projects', icon: 'research' }, { id: 'signals', name: 'Addresses', icon: 'chord' }, { id: 'shelf', name: 'Relics', icon: 'relic' }, { id: 'store', name: 'Kit', icon: 'kit' }];
/** Where something is waiting. `ui.topic` may ask for a tab by name, or for one topic. */
function first(s: GameState): Tab { if (ui.topic === 'shelf' || ui.topic === 'store' || ui.topic === 'signals') return ui.topic; if (!shown(s, 'research') && !s.relics.some(r => r.state === 'new')) return 'signals'; if (ui.topic && ui.topic in TOPICS && !has(s, ui.topic as TopicId) && s.study.current !== ui.topic) return 'topics'; return s.relics.some(r => r.state === 'new') || !shown(s, 'research') ? 'shelf' : 'topics'; }

export function Research({ s }: { s: GameState }) {
  times.clear(); const [tab, turn] = useState<Tab>(() => first(s)), body = useRef<HTMLDivElement>(null), fresh = s.relics.filter(r => r.state === 'new').length, may = shown(s, 'research'), back = undoName(), idle = may && !s.study.current && topicIds.some(t => topicOpen(s, t));
  // the keyboard always stands on something: on opening, on another tab, and when the thing it stood on has gone
  const stand = (): void => { if (!matchMedia(PHONE).matches && !matchMedia('(hover:none)').matches) body.current?.querySelector<HTMLElement>('[data-roam][tabindex="0"]')?.focus({ preventScroll: true }); };
  useLayoutEffect(stand, [tab]); const lost = (_e?: unknown, tries = 6): void => { setTimeout(() => { if (document.activeElement !== document.body || !body.current) return; stand(); if (tries > 1) lost(0, tries - 1); }, 60); }; useEffect(() => { lost(); }, [s.relics.map(r => r.state).join(), s.kits.length, s.study.current]);
  const go = (t: Tab): void => { hideTip(); sound.page(); ui.topic = t === 'topics' ? '' : t; turn(t); }, count = { topics: 0, signals: 0, shelf: fresh, store: 0 };
  return <Sheet title="Research" class="rs" sub={<Status s={s} may={may} />} onClose={() => set({ panel: null, topic: '' })}>
    <div class="rs-bar"><div class="rs-tabs" role="group" aria-label="Part of the panel">{TABS.map((t, i) => <Button key={t.id} kind="quiet" icon={t.icon} hot={`${i + 1}`} on={tab === t.id} class={cx((count[t.id] > 0 || (t.id === 'topics' && idle) || (t.id === 'signals' && !s.computer.list.length && signals(s).length > 0)) && 'wait')} no={t.id === 'topics' && !may ? `The labs start with the first mission. ${RES_NAME.insight} is saved up until then.` : undefined} onClick={() => (t.id === 'topics' && !may ? toast('The labs start with the first mission.', 'bad') : go(t.id))}>{t.name}{count[t.id] > 0 && <em>{count[t.id]}<i> new</i></em>}</Button>)}</div>
      {back && <Button kind="quiet" icon="undo" hot="u" class="rs-undo" label={`Take back ${back}`} onClick={undo}>Take back {back}</Button>}</div>
    <div class={cx('rs-two', `at-${tab}`)} ref={body} onKeyDown={roam} onFocusOut={lost}>{tab === 'topics' ? <Topics s={s} /> : tab === 'signals' ? <Addresses s={s} /> : tab === 'shelf' ? <Shelf s={s} /> : <Store s={s} toTopic={id => { set({ topic: id }); go('topics'); }} />}</div>
  </Sheet>;
}
/** One line under the title that is true on every tab: what is being studied, and how that is going. */
function Status({ s, may }: { s: GameState; may: boolean }) {
  const id = s.study.current, n = incomeOf(s, 'insight'), hand = s.res.insight, sums = tip(() => <Sum title={RES_NAME.insight} lines={incomeLines(s, 'insight')} total={n} unit=" a week" note={s.computer.list.length ? (id ? `The address computer takes ${s.computer.share}% of it. The rest goes into the project.` : 'All of it goes to the address computer until there is a project.') : id ? 'All of it goes into the project, a little every second.' : 'Nobody is using it, so it is saved up.'} />);
  return <span class="rs-status">{id ? <><span><i>Project </i><b>{TOPICS[id].name}</b></span><Live v={points(s, id)} of={topicCost(id)} tone="bronze" label={TOPICS[id].name} /><span>{whole(s, id)} of {topicCost(id)}</span><b class="rs-run"><Left s={until(s, [id])} /></b></> : !may ? <span>No projects yet. {hand > 0 ? `${hand} ${RES_NAME.insight} saved for the first one.` : `${RES_NAME.insight} is saved up until then.`}</span> : topicIds.every(t => has(s, t)) ? <span>Every project is complete. What we still do not know is out there.</span> : <span class="rs-idle">No project is running.{hand > 0 && <> {hand} {RES_NAME.insight} in hand<i>, waiting for a project</i>.</>}</span>}<span class="rs-rate" tabIndex={0} {...sums}><ResTag res="insight" n={signed(n)} /> a week</span></span>;
}

// ---- one: topics ---------------------------------------------------------------------------------------------------------------
const ALIVE: Record<BiomeId, string> = {
  meadow: '<ellipse cx="12" cy="8" rx="5" ry="5.500"/><path d="M12 13.500V21M10.500 14c-3 1-4 3-4 6M13.500 14c3 1 4 3 4 6"/>',
  lantern: '<path d="M12 3 8.500 9 10 21h4l1.500-12zM4 9v4M20 9v4M6.500 16v2M17.500 16v2"/>',
  glass: '<path d="M4 15l5-5 9 1 3 3-6 2zM8 16l-3 4M13 16v4M17 15l3 4M9 10 6 6"/>',
  rime: '<path d="M7 9c0-4 10-4 10 0s-10 4-10 0zM8.500 11 5 21M12 12v9M15.500 11 19 21"/>',
  drowned: '<path d="M7 17c-3-7 3-10 8-8l4-4v7c0 4-4 6-7 5M9 17l-3 4M13 17l1 4"/>',
  salt: '<path d="M12 6l3 5 6 1-4 4 1 5-6-3-6 3 1-5-4-4 6-1z"/><circle cx="12" cy="13.500" r="1.800"/>',
  storm: '<path d="M5 11c2-5 12-5 14 0l-7 2zM7 12l-4 9M10 13l-1 8M14 13l1 8M17 12l4 9M13 2l-3 4h4l-3 3"/>',
  works: '<path d="M3 20h18M5 20c0-6 3-4 3-9M9 20c0-8 4-6 3-13M13 20c0-5 4-4 4-11M17 20c0-3 3-2 3-6"/>',
  reef: '<path d="M4 9c4-5 12-5 16 0M7 8v13M11 6.500V21M15 6.500V21M18 8v13"/>',
  hulk: '<path d="M4 19c-1-4 3-6 5-4 0-5 6-6 7-1 4-1 6 3 4 5zM9 19v-1M14 18v.200M17 19v-1"/>',
};
const SEEN = ['never seen', 'seen', 'understood', 'known'];
export function habitats(s: GameState, b: BiomeId): string {
  const all = s.worlds.filter(w => w.kind === 'world' && w.know >= 2 && !w.silent).flatMap(w => w.planets.flatMap((p, k) => (p.biome === b && (k === 0 || w.know === 3 || p.seen) && living(w, k).length ? [{ name: p.name, lab: p.works.some(o => o.id === 'field_lab'), ours: w.station === 1, full: !!full(p), fits: () => labSpots(s, w, k).size > 0 }] : [])));
  if (!all.length) return 'No planet with it is on our map yet.';
  const name = (l: typeof all): string => `${list(l.slice(0, 3).map(p => p.name))}${l.length > 3 ? ` and ${l.length - 3} more` : ''}`, studied = all.filter(p => p.lab), rest = all.filter(p => !p.lab), fit = rest.filter(p => p.ours && p.fits()), ours = fit.filter(p => !p.full), taken = fit.filter(p => p.full), other = rest.filter(p => !p.ours);
  return [studied.length && `A field lab already stands on ${name(studied)}.`, ours.length && `A lab could go up on ${name(ours)}.`, other.length && `${name(other)} would need an outpost first.`, taken.length && `All places on ${name(taken)} are taken.`].filter(Boolean).join(' ') || `No hexagon on ${name(rest)} can take a lab yet.`;
}
function about(s: GameState, b: BiomeId): string { const { step } = findings(s, b); return `${BIOMES[b].name}, ${step ? `${LIFE[b].name.toLowerCase()}, ` : ''}${SEEN[step]}. ${findings(s, b).points ? `${understanding(s, b)} ` : ''}${step === 3 ? '' : habitats(s, b)}`; }
function Signs10({ s }: { s: GameState }) {
  const [at, pick] = useState<BiomeId | ''>('');
  return <div class="rs-life"><div role="group" aria-label="What we know of life, by kind of planet">{biomeIds.map(b => { const { step } = findings(s, b); return <button type="button" key={b} class={cx('rs-sign', `s${step}`, at === b && 'on')} aria-label={about(s, b)} aria-pressed={at === b} onClick={() => pick(at === b ? '' : b)} {...hover(() => <p class="why">{about(s, b)}</p>)}><svg class="icon" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={1.8} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ALIVE[b] }} /></button>; })}</div>
    <p aria-live="polite">{at ? about(s, at) : 'What we know of life out there. Point at a sign, or touch it.'}</p></div>;
}
/** Where each topic stands in its branch: how far along, and in which of two rows. */
const AT: Record<TopicId, [number, number]> = {
  overtones: [0, 0], felt_lining: [0, 1], second_console: [1, 0], long_ring: [1, 1], muffled_strokes: [2, 1], rest_notation: [3, 1], great_chord: [4, 0.5],
  way_stations: [0, 0], drainage: [0, 1], sluice_works: [1, 0], breakwater: [1, 1], bell_founding: [2, 1], counter_ringing: [3, 1], breach: [4, 0.5],
  field_dressing: [0, 0], ropework: [0, 1], fourth_seat: [1, 0], light_packs: [1, 1], quilted_coats: [2.5, 0], long_walks: [2.5, 1], old_hands: [4, 0.5],
  good_manners: [0, 0], plain_language: [0, 1], asylum: [1, 0], open_minutes: [1, 1], mutual_aid: [2.5, 0], precedent: [2.5, 1], standing: [4, 0.5],
  field_biology: [0, 0], tissue_repair: [0, 1], cold_sleep: [1, 0], calm_compounds: [1, 1], field_surgery: [2.5, 0], living_grafts: [2.5, 1], second_wind: [4, 0.5],
};
const WIDE = 0.87, LONG = 4 + WIDE, TALL = 0.44, ROW = (lane: number): number => 0.25 + lane * 0.5;
const COLS: { tier: number; from: number; to: number }[] = [{ tier: 1, from: 0, to: 1 }, { tier: 2, from: 1, to: 2 }, { tier: 3, from: 2, to: 4 }, { tier: 4, from: 4, to: LONG }];
const pc = (n: number): string => `${(100 * n).toFixed(2)}%`;
/** Left to right on a table, top to bottom on a phone. */
function box(id: TopicId, down: boolean): Record<string, string> { const [c, l] = AT[id]; return down ? { left: pc(0.25 + l * 0.5 - 0.235), top: pc(c / (4 + 0.7)), width: pc(0.47), height: pc(0.7 / 4.7) } : { left: pc(c / LONG), top: pc(ROW(l) - TALL / 2), width: pc(WIDE / LONG), height: pc(TALL) }; }
function line(a: TopicId, b: TopicId, down: boolean): string {
  const [c1, l1] = AT[a], [c2, l2] = AT[b]; if (down) { const x1 = 0.25 + l1 * 0.5, x2 = 0.25 + l2 * 0.5, y1 = (c1 + 0.7) / 4.7, y2 = c2 / 4.7, k = y2 - 0.3 / 4.7; return `M${x1} ${y1}V${k}C${x1} ${(k + y2) / 2} ${x2} ${(k + y2) / 2} ${x2} ${y2}`; }
  const x1 = (c1 + WIDE) / LONG, x2 = c2 / LONG, y1 = ROW(l1), y2 = ROW(l2), k = Math.max(x1, x2 - (l2 === 0.5 ? 0.42 : 0.16) / LONG), m = (k + x2) / 2; return y1 === y2 ? `M${x1} ${y1}H${x2}` : `M${x1} ${y1}H${k}C${m} ${y1} ${m} ${y2} ${x2} ${y2}`;
}
/** The order in which they are read: branch by branch, from the beginning. */
const READ = [...topicIds].sort((a, b) => branches.indexOf(T(a).branch) - branches.indexOf(T(b).branch) || AT[a][0] - AT[b][0] || AT[a][1] - AT[b][1]);
function Topics({ s }: { s: GameState }) {
  const start = (): TopicId => (ui.topic in TOPICS ? (ui.topic as TopicId) : s.study.current ?? READ.find(t => topicOpen(s, t)) ?? 'great_chord'), id = start(), down = useMedia('(max-width:1240px), (max-height:680px)'), path = [...before(s, id), id], known = s.study.done.length;
  const pick = (t: TopicId, e?: MouseEvent): void => { hideTip(); if (t === id && e && e.detail === 0 && stateOf(s, t) !== 'known' && stateOf(s, t) !== 'now') { studyIt(t); return; } set({ topic: t }); }, shownBranches = down ? [T(id).branch] : branches;
  return <>
    <div class={cx('rs-tree', down && 'down')}>
      {down ? <div class="rs-chips" role="group" aria-label="Branches">{branches.map(b => { const all = READ.filter(t => T(t).branch === b); return <button type="button" key={b} class={cx('rs-chip', T(id).branch === b && 'on', s.study.current && T(s.study.current).branch === b && 'now')} aria-pressed={T(id).branch === b} onClick={() => pick(all.find(t => s.study.current === t) ?? all.find(t => topicOpen(s, t)) ?? all[0])}><b>{BRANCHES[b].name}</b><small>{all.filter(t => has(s, t)).length} of {all.length}</small></button>; })}</div>
        : <div class="rs-cols" aria-hidden="true"><span class="rs-known"><b>{known}</b> of {topicIds.length} known</span><div>{COLS.map(c => { const t = topicIds.find(k => T(k).tier === c.tier)!; return <span key={c.tier} style={{ left: pc(c.from / LONG), width: pc((c.to - c.from) / LONG) }}>{tooSoon(s, t) && <em><Icon name="lock" size={13} /> not yet</em>}</span>; })}</div></div>}
      {shownBranches.map(b => { const all = topicIds.filter(t => T(t).branch === b), n = all.filter(t => has(s, t)).length; return <section key={b} class={cx('rs-band', b === 'life' && 'life')} aria-label={`${BRANCHES[b].name}. ${BRANCHES[b].text}`}>
        {b === 'life' && <Signs10 s={s} />}
        {!down && <div class="rs-name" {...hover(() => <p class="why">{BRANCHES[b].text}</p>)}><h3>{BRANCHES[b].name}</h3><p>{BRANCHES[b].text}</p><Prices branch={b} /><Dots n={n} of={all.length} /></div>}
        <div class="rs-plot"><svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">{all.flatMap(t => T(t).after.map(a => { const lit = path.includes(t) && (path.includes(a) || (has(s, a) && t !== id) || a === id || (t === id && has(s, a))) && !has(s, t); return { k: `${a}${t}`, d: line(a, t, down), c: cx(has(s, t) ? 'known' : has(s, a) ? 'open' : 'shut', lit && 'lit') }; })).sort((x, y) => +x.c.includes('lit') - +y.c.includes('lit')).map(e => <path key={e.k} d={e.d} class={e.c} />)}</svg>
          {all.map(t => <Node key={t} s={s} id={t} on={t === id} path={path.includes(t)} style={box(t, down)} pick={pick} />)}</div>
      </section>; })}
    </div>
    <TopicCard s={s} id={id} pick={pick} key={id} />
  </>;
}
/** What the projects of one branch cost, from the first to the last: on its row, because not every branch pays the same. */
export function Prices({ branch }: { branch: Branch }) {
  const each = [...new Set(topicIds.filter(t => T(t).branch === branch).map(topicCost))].sort((a, b) => a - b);
  return <div class="rs-prices"><ResTag res="insight" n={each.join(' \u00b7 ')} /></div>;
}
/** A round sign with a ring that fills up. */
function Medal({ s, id, size }: { s: GameState; id: TopicId; size: number }) {
  const st = stateOf(s, id), part = st === 'known' ? 0 : Math.min(100, (100 * points(s, id)) / topicCost(id));
  return <span class={cx('rs-medal', st)} style={{ width: `${size}px`, height: `${size}px` }}><Sign name={SIGN[id]} size={Math.round(size * 0.66)} /><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16.500" />{part > 0 && <circle class="part" cx="18" cy="18" r="16.500" pathLength={100} stroke-dasharray={`${part} 100`} />}</svg>{st === 'known' && <i><Icon name="check" size={12} /></i>}</span>;
}
/** The few words under a name. */
function brief(s: GameState, id: TopicId): string {
  switch (stateOf(s, id)) { case 'known': return 'known'; case 'now': return Number.isFinite(until(s, [id])) ? `${clock(until(s, [id]))} to go` : 'nothing coming in'; case 'open': return long(until(s, [id])); case 'shut': { const a = before(s, id); return a.length ? `after ${a.length} ${a.length === 1 ? 'other' : 'others'}` : findingsBrief(s, id) || 'too early'; } }
}
function Node({ s, id, on, path, style, pick }: { s: GameState; id: TopicId; on: boolean; path: boolean; style: Record<string, string>; pick: (t: TopicId, e?: MouseEvent) => void }) {
  const st = stateOf(s, id), w = wanted(s, id), d = T(id);
  return <button type="button" data-roam tabIndex={on ? 0 : -1} class={cx('rs-node', st, on && 'on', path && !on && 'path')} style={style} aria-pressed={on} aria-label={`${d.name}, ${st === 'now' ? 'being studied, ' : st === 'shut' ? 'closed, ' : st === 'open' ? 'open, ' : ''}${brief(s, id)}${w.length ? `, needed for ${list(w.map(r => r.name))}` : ''}`} onClick={e => pick(id, e as unknown as MouseEvent)} {...(on ? {} : hover(() => <div class="sum"><b>{d.name}</b><small>{gives(s, id).join(' ')}</small></div>))}>
    <Medal s={s} id={id} size={30} /><span><b>{d.name}</b><small>{brief(s, id)}</small></span>{w.map(r => <em key={r.id} class="rs-flag"><Sign name="pennant" size={12} />{r.name}</em>)}</button>;
}
/** What it does, sentence by sentence, leaving out what is listed underneath anyway. */
function gives(s: GameState, id: TopicId, card = false): string[] {
  const all = T(id).gives.split(/(?<=\.)\s+/), need = (t: string) => /^Needed for /.test(t), hide = card && unlocks(id), out = all.filter(t => !need(t) && !(hide && /^Unlocks /.test(t))); if (all.some(need)) { if (!endingsShown(s)) out.push('It leads to something larger. We cannot see yet to what.'); else if (!card) out.push(...all.filter(need)); } return out;
}
function Row({ icon, name, children, about }: { icon: string; name: string; children?: ComponentChildren; about?: () => ComponentChildren }) { return <li {...(about ? { tabIndex: 0, ...tip(about) } : {})}><Icon name={icon} size={19} /><span><b>{name}</b>{children}</span></li>; }
const cap = (t: string): string => t[0].toUpperCase() + t.slice(1);
function Unlocks({ s, id }: { s: GameState; id: TopicId }) {
  const d = T(id), works = workIds.filter(w => (id === 'way_stations' ? !(WORKS[w] as WorkDef).topic : (WORKS[w] as WorkDef).topic === id)), deals = (Object.keys(TREATIES) as TreatyId[]).filter(t => (TREATIES[t] as TreatyDef).topic === id);
  const rows = [
    ...(d.rooms ?? []).map(r => { const k = ROOMS[r] as RoomDef; return <Row key={r} icon="station" name={k.name} about={() => <div class="sum"><b>{k.name}</b><small>{k.text}</small><p><span>To build</span><i>{roomCost(s, r).map(([q, n]) => <ResTag key={q} res={q} n={n} />)}</i></p><p><span>Takes</span><i>{span(weeks(k.weeks))}</i></p>{k.beside?.map(b => <p key={b.text} class="good"><span>{b.text}</span></p>)}</div>}><small>A room. {cap(k.gives)}.</small></Row>; }),
    ...(d.kits ?? []).map(k => <Row key={k} icon="kit" name={KITS[k].name} about={() => <div class="sum"><b>{KITS[k].name}</b><small>{KITS[k].text}</small></div>}><small>Kit, delivered at once. {KITS[k].gives}.</small></Row>),
    ...works.map(w => { const k = WORKS[w] as WorkDef; return <Row key={w} icon="flag" name={k.name} about={() => <div class="sum"><b>{k.name}</b><small>{k.text}</small>{k.plus?.map(p => <p key={p.text} class="good"><span>For {p.text}</span><i>+{p.v} {RES_NAME[p.res]}</i></p>)}<p><span>To build</span><i><ResTag res="supply" n={k.cost} /></i></p></div>}><small>On planets. {Object.values(k.gives).some(v => v! > 0) ? <Yield of={k.gives as Partial<Record<Res, number>>} /> : `${cap(k.says ?? k.plus?.map(p => `better for ${p.text}`).join(', ') ?? '')}.`}</small></Row>; }),
    ...deals.map(t => <Row key={t} icon="treaty" name={TREATIES[t].name} about={() => <div class="sum"><b>{TREATIES[t].name}</b><small>{TREATIES[t].text}</small></div>}><small>A treaty, for powers that trust us enough.</small></Row>),
  ];
  return rows.length ? <ul class="rs-list">{rows}</ul> : null;
}
const unlocks = (id: TopicId): boolean => !!(T(id).rooms?.length || T(id).kits?.length || workIds.some(w => (WORKS[w] as WorkDef).topic === id));

function TopicCard({ s, id, pick }: { s: GameState; id: TopicId; pick: (t: TopicId) => void }) {
  const d = T(id), st = stateOf(s, id), cost = topicCost(id), have = points(s, id), n = until(s, [id]), hand = s.res.insight, cur = s.study.current, first = d.after.filter(t => !has(s, t)), all = before(s, id), sumAll = [...all, id].reduce((k, t) => k + topicCost(t) - points(s, t), 0), path = st === 'shut' ? until(s, [...all, id]) : 0, line = s.computer.list.length > 0, no = st === 'shut' ? refusal(s, c => study(c, id)) : '', next = leadsTo(id), w = wanted(s, id), todo = (d.rooms ?? []).filter(r => !s.rooms.some(k => k?.id === r));
  const link = (t: TopicId) => <button type="button" key={t} class={cx('rs-link', stateOf(s, t))} onClick={() => pick(t)}><Sign name={SIGN[t]} size={16} />{TOPICS[t].name}{has(s, t) && <Icon name="check" size={13} />}</button>;
  return <aside class={cx('rs-card', st)} aria-live="polite">
    <div class="rs-scroll">
      <header><Medal s={s} id={id} size={52} /><div><small>{BRANCHES[d.branch].name}{st === 'known' ? ', known' : st === 'now' ? ', being studied' : st === 'open' ? ', open' : ', closed'}</small><h2>{d.name}</h2></div></header>
      <p class="story">{d.text}</p>
      {gives(s, id, true).map((g, i) => <p key={i} class="rs-gives">{g}</p>)}
      <Unlocks s={s} id={id} />
      {w.map(r => <p key={r.id} class="rs-need"><Sign name="pennant" size={16} /><span><b>{r.name} needs this.</b> {r.line}</span></p>)}
      {st === 'shut' && <div class="rs-first"><h3>First</h3>{first.length > 0 && <div class="rs-links">{first.map(link)}</div>}{findingsShort(s, id) && <p class="hint"><Icon name="scout" size={16} /> {findingsShort(s, id)}</p>}{tooSoon(s, id) && <p class="hint"><Icon name="clock" size={16} /> {refusal({ ...s, study: { ...s.study, done: [...s.study.done, ...d.after] } }, c => study(c, id))}</p>}{all.length > 0 && <p class="hint">This and everything before it: {Math.ceil(sumAll)} {RES_NAME.insight}{Number.isFinite(path) ? `, about ${span(path)} at this rate` : ''}.</p>}</div>}
      {next.length > 0 && st !== 'shut' && <div class="rs-first"><h3>Leads to</h3><div class="rs-links">{next.map(link)}</div></div>}
    </div>
    <footer><p class="rs-short"><b>{d.name}</b><span>{gives(s, id).join(' ')}</span></p>{st === 'known' ? <><p class="rs-done"><Icon name="check" size={18} /><span>We know this{d.mods && !todo.length ? ', and it counts everywhere' : ''}.{todo.length > 0 && ` Still to be built: ${list(todo.map(r => ROOMS[r].name))}.`}</span></p>{todo.length > 0 && <Button wide icon="station" onClick={() => openPanel('station')}>To the base</Button>}</> : <>
      <p class={cx('rs-cost', st === 'now' && 'rs-running')}><span>{have > 0 || st === 'now' ? `${whole(s, id)} of ${cost} ${RES_NAME.insight}` : `${cost} ${RES_NAME.insight}`}</span><b>{st === 'shut' ? '' : !Number.isFinite(n) ? 'nothing coming in' : st === 'now' ? <Left s={n} /> : span(n)}</b></p>{(have > 0 || st === 'now') && <Live v={have} of={cost} tone="bronze" label="Progress" />}
      {st === 'now' ? <p class="hint">{line ? `The address computer takes ${s.computer.share}% first, and that is counted here. ` : hand > 0 ? `${hand} more in store is being worked through. ` : ''}{!Number.isFinite(n) ? '' : n <= s.alone ? `Done at ${doneAt(n)} on your own clock, whether you are here or not. ` : `Done at ${doneAt(n)} on your own clock. Without you the labs can work ahead for ${span(s.alone)}. `}You can switch at any time: what has been invested stays.</p> : <><Button kind="gold" wide icon="research" hot="Enter" no={no || undefined} onClick={() => studyIt(id)}>{cur && !no ? 'Switch to this project' : 'Start this project'}</Button>
        {!no && (cur && whole(s, cur) > 0 ? <p class="hint">The {whole(s, cur)} {RES_NAME.insight} in {TOPICS[cur].name} stays there until you come back to it.</p> : hand > 0 ? <p class="hint">The {hand} {RES_NAME.insight} in store goes in first, and faster than usual.{line && ' The address computer takes its share.'}</p> : null)}</>}</>}</footer>
  </aside>;
}

// ---- two: the shelf ----------------------------------------------------------------------------------------------------------
type What = 'study' | 'keep' | 'return';
interface Effect { text: string; tone: 'good' | 'bad' | 'plain'; icon: string }
const isPower = (id: string): id is PowerId => id in POWERS;
const owner = (id: PowerId | MinorId) => (isPower(id) ? POWERS[id] : MINORS[id]);
const met = (s: GameState, id: PowerId | MinorId): boolean => (isPower(id) ? s.powers[id].met : s.minors[id].met);
/** What each choice would do. The rules carry it out on a copy, and this reads the difference. */
function effects(s: GameState, id: RelicId, what: What): Effect[] {
  const c = structuredClone(s), d = RELICS[id] as RelicDef, cur = s.study.current; if (!relic(c, id, what).ok) return []; const out: Effect[] = [];
  if (what === 'study') { const ends = !!cur && (c.study.points[cur] ?? 0) >= topicCost(cur); out.push({ text: `${d.study} ${RES_NAME.insight} ${cur ? `for ${TOPICS[cur].name}` : 'in hand, for the next project'}`, tone: 'good', icon: 'insight' }); if (ends && cur) out.push({ text: `That completes ${TOPICS[cur].name}`, tone: 'good', icon: 'check' }); }
  if (what === 'keep') out.push({ text: cap(d.keeps), tone: 'good', icon: 'star' });
  if (d.belongs && met(s, d.belongs)) {
    if (isPower(d.belongs)) { const v = opinion(c, d.belongs) - opinion(s, d.belongs); if (v) out.push({ text: `${owner(d.belongs).name}: ${signed(v)}`, tone: v > 0 ? 'good' : 'bad', icon: 'envoys' }); }
    else if (c.minors[d.belongs].friend && !s.minors[d.belongs].friend) out.push({ text: `${owner(d.belongs).name} will call us friends`, tone: 'good', icon: 'hand' }); else if (c.minors[d.belongs].steps > s.minors[d.belongs].steps) out.push({ text: `${owner(d.belongs).name} will remember it`, tone: 'good', icon: 'hand' });
  }
  const inf = c.res.influence - s.res.influence; if (inf) out.push({ text: `${signed(inf)} ${RES_NAME.influence}`, tone: 'good', icon: 'influence' }); return out;
}
const WHAT: Record<What, { name: string; icon: string; hot: string; about: string }> = { study: { name: 'Study it', icon: 'research', hot: 'd', about: 'We take it apart and record everything it does. It will not do it again.' }, keep: { name: 'Keep it', icon: 'relic', hot: 'k', about: 'It stays in storage, awake, and works for us.' }, return: { name: 'Give it back', icon: 'hand', hot: 'g', about: 'It goes back through the gate to its owners, and they will know who sent it.' } };

function Shelf({ s }: { s: GameState }) {
  const fresh = s.relics.filter(r => r.state === 'new'), kept = s.relics.filter(r => r.state === 'kept'), past = s.relics.filter(r => r.state === 'studied' || r.state === 'returned'), room = relicSlots(s), slim = useMedia(PHONE), [at, pick] = useState<RelicId | '' | null>(null), id = at && s.relics.some(r => r.id === at) ? at : at === '' ? null : fresh[0]?.id ?? (slim ? null : kept[0]?.id) ?? null, strong = shown(s, 'station') && !s.rooms.some(r => r?.id === 'strongroom');
  const does = (what: What): void => { if (!id) return; if (act({ do: 'relic', relic: id, what }).ok) { const next = game().relics.find(r => r.state === 'new' && r.id !== id); pick(next?.id ?? (slim ? '' : id)); } };
  const tile = (r: GameState['relics'][number], cls: string, size: number, line?: string) => [<button type="button" key={r.id} data-roam tabIndex={r.id === id ? 0 : -1} aria-pressed={r.id === id} class={cx('rs-tile', cls, r.id === id && 'on')} onClick={() => { hideTip(); pick(slim && r.id === id ? '' : r.id); }}><Art id={r.id} size={size} /><span><b>{RELICS[r.id].name}</b>{line && <small>{line}</small>}</span></button>, slim && r.id === id && <RelicCard s={s} id={r.id} key={`${r.id}+`} does={does} />];
  return <>
    <div class="rs-left">
      {fresh.length > 0 && <><h3>Just brought back <small>{fresh.length === 1 ? 'In quarantine until you decide.' : 'In quarantine until you decide about each of them.'}</small></h3><div class="rs-new">{fresh.map(r => tile(r, 'fresh', 74, RELICS[r.id].text))}</div></>}
      <h3>In safe storage <small>{kept.length} of {room} cells taken</small></h3>
      <div class="rs-shelf">{kept.map(r => tile(r, 'kept', 62, cap(RELICS[r.id].keeps)))}{Array.from({ length: Math.max(0, room - kept.length) }, (_, i) => <span key={i} class="rs-tile rs-gap"><span><b>Empty cell</b><small>A relic kept here works for us all the time.</small></span></span>)}{strong && <button type="button" data-roam tabIndex={id ? -1 : 0} class="rs-tile rs-more" onClick={() => openPanel('station')}><Icon name="station" size={26} /><span><b>{ROOMS.strongroom.name}</b><small>{cap(ROOMS.strongroom.gives)}. It can be built in the base.</small></span></button>}</div>
      {past.length > 0 && <><h3>Decided <small>What became of the others.</small></h3><div class="rs-past">{past.map(r => tile(r, 'past', 34, r.state === 'studied' ? 'studied' : `with ${(RELICS[r.id] as RelicDef).belongs ? owner((RELICS[r.id] as RelicDef).belongs!).the : 'its owner'}`))}</div></>}
      {!s.relics.length && <p class="story rs-none">The cells are sealed, lit and empty. Sometimes a team finds a thing that still works, and that nobody on Earth can explain. It will be brought here, and you decide what happens to it.</p>}
    </div>
    {id ? !slim && <RelicCard s={s} id={id} key={id} does={does} /> : slim && s.relics.length > 0 ? null : <aside class="rs-card"><div class="rs-scroll"><header><div><small>When a team brings one back</small><h2>Three ways to go</h2></div></header><ul class="rs-list rs-ways">{(['study', 'keep', 'return'] as What[]).map(k => <Row key={k} icon={WHAT[k].icon} name={WHAT[k].name}><small>{k === 'study' ? `A large amount of ${RES_NAME.insight} at once. The relic is gone.` : k === 'keep' ? 'A lasting effect, for as long as it is here. Cells are few.' : 'If we have met its owners, they will remember who sent it.'}</small></Row>)}</ul><p class="hint">A relic we keep can still be studied or given back later. The other two are final.</p></div></aside>}
  </>;
}
function RelicCard({ s, id, does }: { s: GameState; id: RelicId; does: (w: What) => void }) {
  const d = RELICS[id] as RelicDef, r = s.relics.find(k => k.id === id)!, known = d.belongs && met(s, d.belongs), open = r.state === 'new' || r.state === 'kept', whats: What[] = r.state === 'kept' ? ['study', 'return'] : ['study', 'keep', 'return'];
  return <aside class={cx('rs-card', r.state)} aria-live="polite">
    <div class="rs-scroll">
      <header class="rs-big"><Art id={id} size={104} /><div><small>{r.state === 'new' ? 'New' : r.state === 'kept' ? 'In safe storage' : r.state === 'studied' ? 'Studied' : 'Given back'}</small><h2>{d.name}</h2></div></header>
      <p class="story">{d.text}</p>
      <p class="rs-whose">{d.belongs && known ? <>{isPower(d.belongs) ? <Crest id={d.belongs} size={28} /> : <Mask id={d.belongs} size={30} />}<span>{r.state === 'returned' ? <>It is back with <b>{owner(d.belongs).the}</b>.</> : r.state === 'studied' ? <>It belonged to <b>{owner(d.belongs).the}</b>.</> : <>It belongs to <b>{owner(d.belongs).the}</b>.</>}</span></> : <><Icon name="help" size={20} /><span>{d.belongs ? 'It has owners. We have not met them yet.' : 'Nobody we know has a claim to it.'}</span></>}</p>
      {r.state === 'kept' && <p class="rs-gives">{cap(d.keeps)}, for as long as it is here.</p>}
      {r.state === 'studied' && <p class="hint">It gave us {d.study} {RES_NAME.insight}. What is left of it no longer reacts to anything.</p>}
    </div>
    {open && <footer class="rs-acts">{whats.map(k => { const a = relicReply(s, id, k), no = a.ok ? undefined : a.why, w = WHAT[k]; return <button type="button" key={k} class="rs-act" data-hot={w.hot} aria-disabled={no ? 'true' : undefined} {...tip(() => <p class="why">{no ?? w.about}</p>)} onClick={() => { hideTip(); does(k); }}><Icon name={w.icon} size={22} /><span><b>{w.name}</b>{no ? <small>{no}</small> : effects(s, id, k).map((e, i) => <small key={i} class={e.tone}>{e.text}</small>)}</span><kbd aria-hidden="true">{w.hot.toUpperCase()}</kbd></button>; })}</footer>}
  </aside>;
}

// ---- three: the store ----------------------------------------------------------------------------------------------------------
const make = (id: KitId): void => { if (act({ do: 'craft', kit: id }).ok) { sound.build(); toast(`Ready: ${KITS[id].name}.`, 'good'); } };
function Store({ s, toTopic }: { s: GameState; toTopic: (id: TopicId) => void }) {
  const can = craftable(s), made = kitIds.filter(k => (KITS[k] as KitDef).from === 'workshop' && !s.kits.includes(k)), find = kitIds.filter(k => (KITS[k] as KitDef).from === 'find' && !s.kits.includes(k)).length, cast = kitIds.filter(k => (KITS[k] as KitDef).from === 'topic' && !s.kits.includes(k)), slim = useMedia(PHONE), [at, pick] = useState<KitId | null>(null), id = at ?? (slim ? null : can[0] ?? s.kits[0] ?? made[0] ?? 'rope'), shop = s.rooms.find(r => r?.id === 'workshop'), on = working(s, 'workshop'), n = kitSlots(s), by = (Object.keys(TOPICS) as TopicId[]).find(t => T(t).mods?.some(m => m.on === 'kits'));
  const tile = (k: KitId, cls: string, price?: number) => [<button type="button" key={k} data-roam tabIndex={k === id || (!id && k === 'rope') ? 0 : -1} aria-pressed={k === id} class={cx('rs-tile', cls, k === id && 'on')} onClick={e => { hideTip(); if (k === id && !slim && e.detail === 0 && can.includes(k)) { pick(k); make(k); } else pick(slim && k === id ? null : k); }}><Art id={k} size={50} /><span><b>{KITS[k].name}</b><small>{KITS[k].gives}</small></span>{price !== undefined && <span class="rs-price"><ResTag res="supply" n={price} /></span>}</button>, slim && k === id && <KitCard s={s} id={k} key={`${k}+`} toTopic={toTopic} n={n} build={k => { pick(k); make(k); }} />];
  return <>
    <div class="rs-left">
      <h3>Ready to go <small>{n > 0 ? `A team can take ${n === 1 ? 'one of these' : `${['', '', 'two', 'three', 'four'][n] ?? n} of these`}. Kit is never used up.` : s.kits.length ? '' : 'The racks are empty.'}</small></h3>
      {n < 1 && <p class="rs-warn"><Icon name="kit" size={18} /><span>Teams cannot carry kit yet. {on ? '' : `The ${ROOMS.workshop.name} would change that`}{by && !has(s, by) && <>{on ? '' : ', and so would '}<button type="button" class="rs-link" onClick={() => toTopic(by)}><Sign name={SIGN[by]} size={16} />{TOPICS[by].name}</button></>}</span></p>}
      {s.kits.length ? <div class="rs-kits">{s.kits.map(k => tile(k, 'have'))}</div> : n > 0 && <p class="hint">The racks are empty. Kit is chosen when a team goes out, and makes one kind of moment safer.</p>}
      {made.length > 0 && <><h3>{on ? `The ${ROOMS.workshop.name} can make` : `The ${ROOMS.workshop.name} would make`} <small>{on ? 'Ready the same day.' : shop ? (shop.left > 0 ? `It is finished in ${span(shop.left)}.` : `It is out of order for ${span(shop.broken)}.`) : 'We have not built it yet.'}</small>{!shop && shown(s, 'station') && <Button kind="quiet" icon="station" class="small" onClick={() => openPanel('station')}>To the base</Button>}</h3><div class="rs-kits">{made.map(k => tile(k, on ? (s.res.supply >= (KITS[k] as KitDef).cost! ? 'make' : 'make poor') : 'far', (KITS[k] as KitDef).cost))}</div></>}
      {(cast.length > 0 || find > 0) && <><h3>Beyond our workshop</h3><div class="rs-kits">{cast.map(k => tile(k, 'far'))}{find > 0 && <span class="rs-tile rs-gap"><Icon name="scout" size={28} /><span><b>{find === 1 ? 'One more thing' : `${find} more things`}</b><small>Nobody on Earth can make these. A team may bring one back.</small></span></span>}</div></>}
    </div>
    {!slim && id && <KitCard s={s} id={id} key={id} toTopic={toTopic} n={n} build={k => { pick(k); make(k); }} />}
  </>;
}
function KitCard({ s, id, toTopic, n, build }: { s: GameState; id: KitId; toTopic: (id: TopicId) => void; n: number; build: (id: KitId) => void }) {
  const d = KITS[id] as KitDef, have = s.kits.includes(id), src = topicIds.find(t => T(t).kits?.includes(id)), on = working(s, 'workshop'), no = have || d.from !== 'workshop' ? '' : !on ? `Needs the ${ROOMS.workshop.name}, up and running.` : refusal(s, c => craft(c, id));
  return <aside class={cx('rs-card', have && 'known')} aria-live="polite">
    <div class="rs-scroll"><header class="rs-big"><Art id={id} size={104} /><div><small>{have ? 'Ready to go' : d.from === 'workshop' ? (on ? 'We can make this' : `From the ${ROOMS.workshop.name}`) : 'Not ours yet'}</small><h2>{d.name}</h2></div></header><p class="story">{d.text}</p>{d.gives.split(/, (?=[+\d])/).map(g => <p key={g} class="rs-gives">{g}</p>)}
      <p class="hint">Only for the team that carries it. {n > 0 ? 'Choose it when you plan a mission.' : ''}</p></div>
    <footer>{have ? <p class="rs-done"><Icon name="check" size={18} /> Checked, charged and in its rack.</p> : d.from === 'workshop' ? <><p class="rs-cost"><span>{d.cost} {RES_NAME.supply}</span><b>we have {s.res.supply}</b></p><Button kind="gold" wide icon="craft" hot="Enter" no={no || undefined} onClick={() => build(id)}>Make it</Button>{no && <p class="hint">{no}</p>}</> : src ? <><p class="hint">It comes with</p><div class="rs-links"><button type="button" class={cx('rs-link', stateOf(s, src))} onClick={() => toTopic(src)}><Sign name={SIGN[src]} size={16} />{TOPICS[src].name}</button></div></> : null}</footer>
  </aside>;
}
