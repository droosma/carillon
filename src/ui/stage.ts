// The stagehand. Keeps the pictures in step with the game: which place we are looking at, who stands there, and what
// happens between two decisions. The rules decide everything first; this file only shows it.
import { FOES } from '../content/foes.ts';
import { POWERS } from '../content/powers.ts';
import { addressCost, addressOf, addressPoints } from '../core/address.ts';
import { opening, rhythm, sixOf } from '../core/symbols.ts';
import { front } from '../core/game.ts';
import { byId } from '../core/people.ts';
import { bladeOut } from '../core/blade.ts';
import { standing, thereOf } from '../core/field.ts';
import { nodeOf, sceneOf } from '../core/scene.ts';
import { codaGate, placeOf } from '../core/map.ts';
import { around, knows, lands, working } from '../core/ground.ts';
import { living } from '../core/life.ts';
import { CELLS, gap } from '../core/hex.ts';
import { raidTeam } from '../core/week.ts';
import type { FoeId } from '../core/ids.ts';
import type { Change, Clash, Crew, GameState, Place, SceneRun, Skill, World } from '../core/types.ts';
import { sound } from '../audio/sound.ts';
import { globeOf, type Hit, type SystemView } from '../view/galaxy.ts';
import type { Slot, Trains } from '../view/cutaway.ts';
import type { Practice } from '../view/life-base.ts';
import { ROLES } from '../content/crew.ts';
import { hallSlot, trainees } from '../core/training.ts';
import { plotAt, type Ground, type Plot } from '../view/landing.ts';
import { Theatre } from '../view/theatre.ts';
import { BLADES } from '../view/gate-shape.ts';
import { forgetField, inBattle, showEvents, showingField, setField } from './battle-stage.ts';
import { game, onAct, onRefuse, onTakeBack, playing, redraw, set, settings, ui } from './session.ts';

export let theatre: Theatre;
/** The title screen needs only these. */
const FIRST = ['gate', 'earth', 'people'];
/** The rest comes in behind it. */
const REST = ['rooms', 'globes', 'flora', 'terrain', 'homes', 'reign', 'cultures', 'aliens', 'beasts', 'landmarks', 'ground', 'built', 'lantern', 'glass', 'rime', 'drowned', 'salt', 'storm', 'works', 'reef', 'hulk'];
/** Is everything here that a game needs? Until then there is only the title. */
export let whole = false;
/** The hosted game carries its models as text, because plain binary files are not served to everybody. */
function bytes(text: string): Uint8Array<ArrayBuffer> { const raw = atob(text), out = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i); return out; }
export async function openTheatre(canvas: HTMLCanvasElement, step: (part: number) => void): Promise<void> {
  theatre = new Theatre(canvas); theatre.calm = settings.calm; theatre.company.onNoise = theatre.siege.onNoise = what => sound.fight(what); const get = async (file: string): Promise<Blob> => { const text = import.meta.env.PROD && file.endsWith('.bin'), name = text ? file.replace('.bin', '.json') : file, r = await fetch(new URL(`art/${name}`, document.baseURI)); if (!r.ok) throw new Error(`${name}: ${r.status}`); return text ? new Blob([bytes((await r.json()) as string)]) : r.blob(); };
  await theatre.load(get, FIRST, step); theatre.use(settings.quality); theatre.start();
  fetchRest = async more => { await theatre.more(get, REST, more); whole = true; };
}
let fetchRest: (step: (part: number) => void) => Promise<void> = async () => {};
/** Load what a game needs. Call it once the title is on the screen. */
export const loadRest = (step: (part: number) => void): Promise<void> => fetchRest(step);

// ---- waiting, and not waiting --------------------------------------------------------------------------------------
let hurry: (() => void) | null = null;
/** A pause that any key or click cuts short. Says whether one did. */
export const pause = (ms: number, until?: Promise<unknown>): Promise<boolean> => new Promise(done => { const t = setTimeout(() => end(false), settings.calm && !until ? Math.min(ms, 220) : ms), cut = (): void => end(true); function end(short: boolean) { clearTimeout(t); if (hurry === cut) hurry = null; done(short); } hurry = cut; void until?.then(() => end(false)); });
export const skip = (): boolean => { if (!hurry) return false; hurry(); return true; };

let timers: number[] = [];
const later = (seconds: number, f: () => void): void => { timers.push(window.setTimeout(f, seconds * 1000)); };
/** `blade`: how far the light has climbed the call blade. */
function gate(lit: number, open: boolean, blade = 0): void { timers.forEach(clearTimeout); timers = []; theatre.land.call(blade); theatre.land.dial(lit, open); }
/** The gate is opened from where the team stands. `blade`: the call blade there does it, and its light climbs with the bells. */
async function dial(signs: number[], blade: boolean): Promise<void> {
  const { lit, open } = opening(signs, settings.calm); gate(0, false); lit.forEach((at, i) => later(at, () => { if (blade) theatre.land.call(settings.calm ? 1 : (i + 1) / signs.length); theatre.land.dial(Math.min(i + 1, BLADES), false); })); await pause(open * 1000);
  gate(BLADES, true, blade ? 1 : 0);
}
async function through(): Promise<void> { theatre.company.exit(); await pause(theatre.company.walking * 1000); if (!settings.calm) { gate(0, false); await pause(300); } }

// ---- the map ---------------------------------------------------------------------------------------------------------
export function systemView(s: GameState, w: World): SystemView {
  const home = w.kind === 'home', owned = w.owner && w.owner !== 'earth' && (w.know >= 2 || s.powers[w.owner].met) ? POWERS[w.owner].color : w.station === 1 ? '#d99a5e' : null;
  return { i: w.i, q: w.q, r: w.r, home, know: w.know, star: w.star, look: w.look, planets: w.planets.map(p => ({ biome: home ? 'earth' : p.biome, look: p.look, left: p.left > 0 && (w.know === 3 || p === w.planets[0]) })), silent: w.silent, owner: owned, station: w.station === 1, part: w.know === 1 ? Math.min(1, addressPoints(s, w) / Math.max(1, addressCost(s, w))) : 0, busy: w.station === 1 || working(w), cross: w === codaGate(s), coda: !!w.coda };
}
const systems = (s: GameState): SystemView[] => s.worlds.filter(w => w.kind !== 'void').map(w => systemView(s, w));

// ---- a planet to stand on ----------------------------------------------------------------------------------------------
const FEATURE: Record<string, string> = { great_bell: 'great_bell', vault: 'vault', wreck: 'wreck', spring: 'spring', quarry: 'quarry' };
/** The call blade of the planet on the screen is broken. */
let mute = false;
/** The gate here is not opened from here: the blade is broken, or the base does it. */
let fromHome = false;
const bladeBroken = (s: GameState): boolean => bladeOut(s, s.worlds[s.field!.world], s.field!.planet);
function labLook(w: World, at: number, alive: number[]): { faces?: number; idle?: boolean } {
  const to = around(at).find(t => alive.includes(t)); if (to === undefined || !working(w)) return { idle: true };
  const [x, z] = plotAt(...CELLS[at]), [a, b] = plotAt(...CELLS[to]); return { faces: Math.atan2(a - x, b - z) };
}
/** The ground of a planet as it is now. `whole`: as if we had seen all of it. */
export function groundOf(s: GameState, p: Place, whole = false): Ground {
  const w = s.worlds[p.i], planet = w.planets[p.planet], marks: { model: string; size?: number; room?: number }[] = [], old = p.minor ? `home_${p.minor}` : p.feature === 'seat' && p.owner && p.owner !== 'earth' ? `seat_${p.owner}` : FEATURE[p.feature] ?? '';
  if (w.station === 1 && p.planet === 0) marks.push({ model: 'way_station' }); if (w.purpose && working(w) && p.planet === 0) marks.push({ model: `outpost_${w.purpose.id}`, room: 0.16 }); if (p.rescue) marks.push({ model: 'rescue_flag' }); if (p.owner && p.owner !== 'earth') marks.push({ model: `claim_${p.owner}` });
  const home = w.kind === 'home', land = home ? [] : lands(w, p.planet), alive = home ? [] : living(w, p.planet), plots: Plot[] = home ? [{ q: 0, r: 0, look: 1, land: 'gate', seen: true, core: '' }] : land.map((l, i) => { const b = planet.works.find(k => k.at === i), seen = whole || knows(planet, i); return { q: CELLS[i][0], r: CELLS[i][1], look: p.look + i * 131, land: l, seen, core: l === 'mark' ? old : b ? (b.left > 0 ? 'work_site' : `work_${b.id}`) : '', ...(seen && !w.silent && alive.includes(i) && { alive: true }), ...(b?.id === 'field_lab' && b.left <= 0 && labLook(w, i, alive)) }; });
  const sky = w.planets.filter((_, k) => k !== p.planet).map(k => globeOf(k)); if (sky.length < 2) sky.push(`globe_giant_${1 + (w.look % 3)}`);
  return { home: w.kind === 'home', biome: p.biome, look: p.look, silent: p.silent, mute: bladeOut(s, w, p.planet), pale: !!w.coda, marks, sky: sky.slice(0, 2), plots };
}
/** The sky over that ground, and its gate dark. */
export function skyOf(p: Place): void { theatre.abroad(!!p.coda); theatre.time(0.2 + (((p.look * 7919) % 97) / 97) * 0.72, 9); gate(0, false); }
function show(s: GameState, p: Place, whole = false): void { const g = groundOf(s, p, whole); mute = !!g.mute; theatre.land.show(g); skyOf(p); }
/** Earth as a picture, behind the first screens and the last. `near` 1: all of it, 0.5: the gate. `day`: 0 dawn to 1 dusk, 1.3 night. `dark`: the gate is dead and every lamp is out. */
export function showHome(near = 1, day = 0.8, drift = 0.02, dark = false): void {
  theatre.company.clear();
  theatre.land.show({ home: true, biome: 'meadow', look: 1, silent: dark, marks: [], sky: ['globe_moon_1'], plots: [{ q: 0, r: 0, look: 1, land: 'gate', seen: true, core: '' }] });
  theatre.time(day, 9); theatre.drift = settings.calm ? 0 : drift; theatre.toHome(near); gate(0, true);
}
/** The gate below the throne, with its guards in line. */
export function showThrone(s: GameState, day: number): void {
  const at = s.worlds[s.powers.escheat.seat];
  show(s, { ...placeOf(at, 0), feature: 'seat', owner: 'escheat', silent: false }, true);
  theatre.time(day, 9); theatre.company.parade('night_guard', 8); gate(0, true); theatre.drift = settings.calm ? 0 : 0.012; theatre.toWorld(1.2);
}
/** Every system we know, from far away, and a light that goes round them from one to the next. Gives back how to stop it. */
export function showLattice(s: GameState): () => void {
  theatre.company.clear(); theatre.map.update(systems(s), true); theatre.toMap(0, 0, 12.5);
  const round = s.worlds.filter(w => w.know >= 2 && !w.coda).sort((a, b) => a.ring - b.ring || Math.atan2(a.r, a.q) - Math.atan2(b.r, b.q));
  let n = 0; const beat = setInterval(() => { const w = round[n++ % Math.max(1, round.length)]; if (w) theatre.map.ring(w.i, 0.9, '#a8f5e8'); }, settings.calm ? 1400 : 420);
  return () => clearInterval(beat);
}
let landed = '';
/** The team is standing there. `calm`: they were there already. */
function land(s: GameState, calm: boolean): void { const f = s.field!; landed = `${f.world}:${f.planet}:${s.stats.openings}`; show(s, standing(s)); fromHome = !!f.opened || mute; if (!calm) gate(BLADES, true); theatre.company.enter(thereOf(s).map(c => c), calm, () => theatre.land.dial(0, false)); theatre.toWorld(); meet(s); for (const c of thereOf(s)) if (c.hp <= 0) theatre.company.react(c.id, 'down'); }
export const faceOf = (run: SceneRun): string => nodeOf(run)?.face ?? sceneOf(run.scene)?.face ?? '';
const CROWD = { plain: 3, crowd: 5, elite: 2, boss: 1 };
const strong = (foe: FoeId): number => (foe === 'serjeant' ? 3 : CROWD[FOES[foe].kind]);
/** How many of them are still standing. */
const standingFoes = (c: Clash): number => (c.over === 'won' || c.over === 'talked' ? 0 : Math.max(1, Math.ceil((strong(c.foe) * c.resolve) / c.full)));

/** Somebody comes through our own gate. First only the water moves; once people have been sent to meet them, they step out. */
let besieged = '';
function siege(s: GameState): void {
  const r = s.raid!, c = r.clash, ready = r.step === 'muster', guard = (ready ? ui.guard.map(id => byId(s, id)) : raidTeam(s)).filter(p => p !== undefined), { siege: stage } = theatre, who = `${s.stats.raids}:${guard.map(p => p.id).join()}`;
  theatre.toChamber();
  if (who !== besieged) { besieged = who; stage.enter(guard, true); stage.arm(true); }
  if (ready) { stage.floor.door(true); stage.floor.stir(); return; }
  if (!c) return;
  stage.arm(!c.over); if (!r.flooded) stage.meet(c.foe, standingFoes(c)); if (c.over) stage.floor.door(false); for (const p of guard) stage.react(p.id, p.hp > 0 ? 'up' : 'down');
}
/** Whoever they are looking at now. */
function meet(s: GameState): void { const f = s.field; if (!f) return; if (f.step === 'clash' && f.clash) { theatre.company.arm(!f.clash.over); theatre.company.meet(f.clash.foe, standingFoes(f.clash)); return; } theatre.company.arm(false); const face = f.step === 'scene' && f.run ? faceOf(f.run) : '', words = f.run ? nodeOf(f.run)?.text ?? '' : ''; theatre.company.meet(face, 2); if (face && /["“]/.test(words)) theatre.company.say(Math.min(9, 2 + words.length / 30)); }

// ---- the station -------------------------------------------------------------------------------------------------------
/** What somebody on a course is seen doing: what a skill is used for, and what a role is best at. */
const PRACTICE: Record<Skill, Practice> = { force: 'push', scout: 'aim', craft: 'fix', lore: 'use', accord: 'talk' };
export const trains = (c: Crew): Trains => { const k = c.training!.course; return k.kind === 'together' ? { act: 'talk', pair: true } : { act: PRACTICE[k.kind === 'skill' ? k.skill : ROLES[k.role].main] }; };
/** Everybody at home is somewhere: people with nothing to do sit in the rooms that suit them. */
function rooms(s: GameState): void {
  const hall = hallSlot(s), training = hall >= 0 && s.rooms[hall]!.left <= 0 ? trainees(s) : [], home = s.crew.filter(c => !training.includes(c) && (c.state === 'ready' || c.state === 'resting' || c.state === 'hurt' || c.state === 'training')), open = s.rooms.map((r, i) => (r && r.left <= 0 ? i : -1)).filter(i => i >= 0), beds = open.filter(i => s.rooms[i]!.id === 'infirmary'), at = new Map<number, Crew[]>(), put = (i: number, c: Crew) => at.set(i, [...(at.get(i) ?? []), c]);
  // whoever is on a course is in the hall, doing what they learn: they are there before anybody else
  for (const c of training) put(hall, { ...c, trains: trains(c) } as Crew);
  home.forEach((c, k) => { const spots = c.state === 'hurt' && beds.length ? beds : open; const i = k < 2 || !spots.length ? -1 : spots[(k * 7 + s.week) % spots.length]; if ((at.get(i)?.length ?? 0) < 3) put(i, c); });
  const outer = s.study.done.includes('drainage'), slots: Slot[] = s.rooms.map((r, i) => ({ model: r ? (r.left > 0 ? 'room_building' : `room_${r.id}`) : i >= 6 && !outer ? 'room_flooded' : 'room_empty', people: at.get(i) ?? [], dark: !!r && r.broken > 0 })); theatre.station.set({ model: 'room_gate', people: at.get(-1) ?? [] }, slots);
}

// ---- in step -----------------------------------------------------------------------------------------------------------
let doing = 0, before = '';
/** After every change: look at the right place, with the right things in it. */
export function sync(): void {
  if (!whole || !theatre?.film || !playing() || ui.stage !== 'game') return; theatre.drift = 0; const s = game(), fresh = before === ''; theatre.far(s.worlds.some(w => w.coda && w.know > 0)); theatre.map.update(systems(s), fresh || settings.calm); before = 'x'; if (doing) return;
  if (inBattle(s)) { theatre.map.hub = -1; landed = ''; fromHome = !!s.field!.opened || bladeBroken(s); if (!showingField(s)) { setField(s); sound.place(standing(s).biome); } return; }
  if (s.field) { if (ui.leap) return; theatre.map.hub = -1; if (forgetField()) theatre.endBattle(); if (landed !== `${s.field.world}:${s.field.planet}:${s.stats.openings}`) land(s, true); else if (theatre.place !== 'world') { theatre.map.course(0, null); theatre.toWorld(1.35); sound.place(standing(s).biome); } if (mute !== bladeBroken(s)) show(s, standing(s)); fromHome = !!s.field.opened || mute; return; } landed = ''; theatre.map.hub = -1;
  const f = front(s); if (s.ending || f?.type === 'ending') { theatre.choose(null); return; } if (ui.land && !f && ui.panel !== 'station') { show(s, placeOf(s.worlds[ui.land.world], ui.land.planet)); theatre.company.clear(); if (theatre.place !== 'world' || !theatre.wide) { theatre.toLand(); } theatre.choose({ i: ui.land.at, planet: -1 }); return; }
  const inside = !!f || ui.panel === 'station'; if (inside) { rooms(s); if (f?.type === 'raid') { siege(s); theatre.choose(null); return; } if (theatre.place !== 'station') { theatre.toStation(); if (ui.panel !== 'station') theatre.toRoom(null); } } else if (theatre.place !== 'map') theatre.toMap();
  theatre.choose(theatre.place === 'station' ? (f || ui.slot === null ? null : { i: ui.slot, planet: -1 }) : ui.world >= 0 ? { i: ui.world, planet: ui.plan?.planet ?? -1 } : null);
}
/** A new or loaded game: nothing of the last one stays on screen. */
export function forget(): void { before = ''; landed = ''; if (forgetField()) theatre.endBattle(); theatre.company.clear(); }

/** Glide to a system and open its panel. */
export function lookAt(i: number): void { const w = game().worlds[i]; theatre.toMap(w.q, w.r, Math.min(3.5, theatre.rig.goal.dist)); }

/** Something has come up by itself. For a moment keys and clicks are not taken for an answer to it. */
export function settle(ms = 550): void { doing++; set({ busy: true }); window.setTimeout(() => { doing--; set({ busy: doing > 0 }); sync(); }, ms); }
/** Something that takes a moment. Panels step aside until it is over. */
export async function act1(f: () => Promise<void>): Promise<void> { doing++; set({ busy: true }); try { await f(); } finally { doing--; set({ busy: doing > 0 }); sync(); } }

/** How long the camera takes to reach a planet, in seconds. */
const MOVE = 1.95;
let calls = 0;
/** Put the symbols of a call on the screen for as long as its bells ring. */
function calling(signs: number[], name: string): void { const id = ++calls; set({ call: { id, signs, name } }); window.setTimeout(() => { if (ui.call?.id === id) set({ call: null }); }, settings.calm ? 1500 : rhythm(signs).at(-1)! * 1000 + 1500); }
/** Fly to the gate of a planet. It stays dark for `wait` seconds, while the camera moves and any bells still ring, and then opens. */
async function flight(i: number, planet: number, wait: number): Promise<void> {
  theatre.toPlanet(i, planet); await pause(wait * 1000); theatre.map.open(i, true); theatre.map.ring(i, 1.1); await pause(420);
}
/** From the moment the gate opens until the team stands on the other side. */
export const depart = (): Promise<void> => act1(async () => {
  const s = game(), f = s.field!, w = s.worlds[f.world]; theatre.map.update(systems(s), true); theatre.map.ring(0, 1); theatre.map.course(0, w.i, '#bfe8dc'); const signs = addressOf(s, w); sound.gate(signs); calling(signs, standing(s).name); await flight(w.i, f.planet, opening(signs, settings.calm).open);
  theatre.dark(true); await pause(300); land(s, settings.calm); theatre.map.open(w.i, false); sound.place(standing(s).biome); theatre.dark(false); await pause(900);
});
/** The star map as it looks from the gate where the team stands, and the way it would go. */
export function leapTo(from: number, to: number, planet: number): void {
  const s = game(), a = s.worlds[from], b = s.worlds[to]; if (theatre.place !== 'map') { theatre.map.update(systems(s), true); sound.place('map'); } else if (b.know >= 2) sound.touch(sixOf(b));
  theatre.map.hub = from; theatre.toMap((a.q + b.q) / 2, (a.r + b.r) / 2, Math.max(3.6, Math.min(11, 3.1 + gap(a, b) * 1.25))); theatre.map.course(from, to === from ? null : to, '#ffd9a0'); theatre.choose({ i: to, planet });
}
/** Out of one gate and into the next. */
const onwards = (from: World): Promise<void> => act1(async () => {
  const s = game(), f = s.field!, w = s.worlds[f.world]; if (w === from) { sound.step(); await pause(300); } else {
    const signs = addressOf(s, w, from); if (theatre.place !== 'world') theatre.toWorld(1.35); sound.gate(signs); calling(signs, standing(s).name); await dial(signs, !fromHome); await through();
    theatre.toMap(from.q, from.r, 3.6); theatre.map.update(systems(s), true); theatre.map.hub = from.i; theatre.map.ring(from.i, 1); theatre.map.course(from.i, w.i, '#bfe8dc'); await flight(w.i, f.planet, MOVE);
  }
  theatre.dark(true); await pause(300); theatre.map.course(0, null); land(s, settings.calm); theatre.map.open(w.i, false); sound.place(standing(s).biome); theatre.dark(false); await pause(900);
});
/** Home again. */
export const homeward = (found: number[]): Promise<void> => act1(async () => {
  const back = addressOf(game(), game().worlds[0], game().worlds[ui.from]); sound.gate(back); calling(back, 'Earth'); await dial(back, !fromHome); await through(); theatre.dark(true); await pause(280); theatre.company.clear(); landed = ''; theatre.map.course(0, null); const s = game(), at = found.length ? s.worlds[found[0]] : null; theatre.toMap(0, 0, 7.4); theatre.dark(false); sound.place('map'); theatre.map.update(systems(s), false); await pause(500); if (at) { for (const i of found) theatre.map.ring(i, 0.7, '#ffe2b4'); sound.found(found.map(i => addressOf(s, s.worlds[i]))); await pause(500); }
});

const tone = (list: Change[], id: string, s: GameState): 'down' | null => { const c = byId(s, id); void list; return c && c.hp <= 0 ? 'down' : null; };
onRefuse(() => sound.refuse());
onTakeBack(() => { if (theatre?.film) setField(game()); });
onAct((c, r) => {
  if (!theatre?.film) return; const s = game(), f = s.field;
  if (c.do === 'lead' || c.do === 'battle') { void showEvents(s, r.events ?? []).catch(e => console.error(e)); return; }
  if (c.do === 'launch') { set({ world: -1, plan: null, land: null, panel: null, leads: {} }); void depart(); return; }
  if (c.do === 'field_close') { void homeward(ui.found); return; }
  if (c.do === 'go_on' && f) { const from = s.worlds[f.stops!.at(-1)!.world]; set({ leap: null, leads: {} }); void onwards(from); return; }
  if (f && (c.do === 'field_choose' || c.do === 'field_fight')) {
    const last = c.do === 'field_choose' ? f.run?.last : f.clash?.last;
    if (c.do === 'field_fight') theatre.toWorld(0.8);
    if (last) {
      const good = last.band === null || last.band === 'success' || last.band === 'triumph', chosen = 'option' in last ? nodeOf(f.run!)?.options.find(o => o.id === last.option) : undefined;
      if (last.lead) { theatre.company.perform(last.lead, c.do === 'field_fight' ? c.tactic : chosen?.check?.skill ?? '', good); theatre.focus(last.lead, c.do === 'field_fight' ? 2.4 : 3.2); }
      for (const p of thereOf(s)) if (tone(last.changes, p.id, s)) setTimeout(() => theatre.company.react(p.id, 'down'), 1500);
      sound.outcome(last.band ?? null);
    }
    if (c.do === 'field_fight') meet(s);
  }
  if (c.do === 'last_resort') { theatre.siege.sweep(); sound.fight('blast'); }
  if (c.do === 'raid_fight') {
    const last = s.raid?.clash?.last; if (last?.lead) theatre.siege.perform(last.lead, c.tactic, last.band === 'success' || last.band === 'triumph');
  }
  if (f && (c.do === 'field_next' || c.do === 'press_on')) { if (c.do === 'press_on') sound.step(); meet(s); if (f.step === 'over') { ui.found = f.report?.found ?? []; ui.from = f.world; } theatre.toWorld(f.step === 'clash' ? 0.8 : f.step === 'over' ? 1.35 : 1); }
  if (f && c.do === 'open_gate') landed = `${f.world}:${f.planet}:${s.stats.openings}`;
  if (f && (c.do === 'come_home' || c.do === 'open_gate')) { ui.found = f.report?.found ?? []; ui.from = f.world; meet(s); theatre.toWorld(1.35); }
  if (c.do === 'answer' || c.do === 'raid_fight') { const q = front(s), band = c.do === 'raid_fight' ? s.raid?.clash?.last?.band : q?.type === 'scene' ? q.run.last?.band : null; if (band) sound.outcome(band); }
  if (c.do === 'build' || c.do === 'move_room' || c.do === 'work') sound.build();
});

/** Whether a click on this, in the picture as it is now, does anything. */
function chooses(hit: Hit): boolean {
  if (ui.busy || !playing() || ui.stage !== 'game') return false; const s = game(); if (s.ending || front(s)) return false;
  if (theatre.place === 'station') return ui.panel === 'station' && !s.field && hit.i < s.rooms.length;
  return theatre.place === 'map' || (!!ui.land && !s.field);
}
/** What the pointer does to the picture. */
export function wire(open: (hit: Hit) => void, slot: (i: number) => void, back: () => void, plot: (i: number) => void, down: (world: number, planet: number) => void, up: () => void): void {
  theatre.onPast = way => { if (ui.busy || !playing() || ui.stage !== 'game') return; if (way === 'out' && ui.land) up(); else if (way === 'in' && ui.plan && !ui.panel && !front(game())) down(ui.plan.world, ui.plan.planet); };
  theatre.may = chooses;
  theatre.onPick = (hit, how) => { if (how === 'hover') { const i = theatre.place === 'map' ? hit?.i ?? -1 : -1; if (i !== ui.hover) { ui.hover = i; redraw(); } return; } if (ui.busy || !playing()) return; if (theatre.place === 'station') { if (how === 'click' && chooses(hit ?? { i: -1, planet: -1 })) slot(hit?.i ?? -2); return; } if (theatre.place === 'world' && ui.land) { if (how === 'click') plot(hit?.i ?? -1); return; } if (theatre.place !== 'map' || front(game())) return; if (hit && how === 'open' && ui.world === hit.i && ui.plan) { down(hit.i, hit.planet >= 0 ? hit.planet : ui.plan.planet); return; } if (hit) { if (!ui.leap || game().worlds[hit.i].know >= 2) sound.touch(sixOf(game().worlds[hit.i])); open(hit); } else if (how === 'click') back(); };
  theatre.onBack = back;
}
