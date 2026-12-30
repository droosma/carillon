// Everything that is drawn. One canvas, one renderer, three places to look: the star map, the planet a team has landed on (where a battle is
// also fought), and the station.
// The screens call the methods here; this file knows nothing about the rules.
import * as THREE from 'three';
import type { BiomeId } from '../core/ids.ts';
import { BARS, BattleView, bring, firstLook, frameOf, layoutOf, lookFrom, type Frame, type Layout, type Look } from './battle-view.ts';
import { Rig, type Aim, type Box, type Limits } from './camera.ts';
import { Company } from './company.ts';
import { ChamberFloor, LandFloor } from './floor.ts';
import { Cutaway } from './cutaway.ts';
import { ambient, Film } from './film.ts';
import { frames } from './frames.ts';
import { loadPack } from './models.ts';
import { Galaxy, spot, type Hit } from './galaxy.ts';
import { Landing, type Ground } from './landing.ts';
import { Portraits } from './portraits.ts';
import { makeHomeGalaxy, paintCosmos, setRatio } from './cosmos.ts';
import { paintSkies, Sun } from './space.ts';
import { loadSol } from './planets.ts';
import { loadMoves } from './moves.ts';
import { loadFaces, loadSurfaces, shared } from './surface.ts';

export type Place = 'map' | 'world' | 'station';
export type Quality = 'auto' | 'high' | 'low';
const MAP: Limits = { dist: [1.5, 17], pitch: [0.55, 1.35], reach: 7.5 }, CLOSE: Limits = { dist: [0.3, 3.6], pitch: [0.03, 1.1], reach: 2 }, WIDE: Limits = { dist: [2, 13], pitch: [0.42, 1.25], reach: 2.8 }, CHAMBER: Limits = { dist: [1.6, 5], pitch: [0.3, 1.2], reach: 1 }, BASE: Limits = { dist: [4, 13], pitch: [0.6, 1.3], reach: 3.6 };
export interface Label { el: HTMLElement; at: THREE.Vector3; /** Hidden beyond this camera distance. */ far: number }

/** How much light the camera lets in on bright planets, and how bright something has to be there before it glows. */
const WHITE: Partial<Record<BiomeId, [number, number]>> = { salt: [0.66, 2.1], rime: [0.9, 1.5], glass: [0.86, 1.6], reef: [0.8, 1.7], drowned: [0.92, 1.4], hulk: [0.96, 1.3], storm: [1, 1.2] };
export class Theatre {
  readonly canvas: HTMLCanvasElement; readonly map = new Galaxy(); readonly land = new Landing(); readonly company: Company; readonly station = new Cutaway(); /** Whoever is fighting in our own gate chamber. */ readonly siege: Company; private readonly chamber: ChamberFloor; readonly rig: Rig; readonly close: Rig; readonly base: Rig; film!: Film; portraits!: Portraits;
  readonly sun = new Sun(3072, 8.5); place: Place = 'map'; /** On a planet: looking at the whole landscape instead of at the team. */ wide = false; readonly labels = new Map<number, Label>(); quality: Quality = 'auto'; /** Shorter movements for people who prefer that. */ calm = false;
  /** A system and perhaps one of its planets; in the station a slot number as `i`. */ onPick: (hit: Hit | null, how: 'hover' | 'click' | 'open') => void = () => {}; onBack: () => void = () => {}; /** Somebody keeps zooming where the camera can go no further: into a planet, or back out to the stars. */ onPast: (way: 'in' | 'out') => void = () => {}; private push = 0; /** Every frame, after the cameras have moved. */ onFrame: (dt: number) => void = () => {};
  /** A battle is being fought on the planet, and this is how it is looked at. */ fighting = false; battle: BattleView | null = null;
  /** The hexagon of a battle under the pointer, -1 when it is over none. */ onHex: (hex: number, how: 'hover' | 'click' | 'touch') => void = () => {}; /** The wheel during a battle. True when it was used for something else than coming closer. */ onWheel: (way: 1 | -1) => boolean = () => false; private over = -1; private dragging = false;
  private peace: { goal: Aim; now: Aim; limits: Limits; wide: boolean; shift: { x: number; y: number }; set: number; ground: Ground; look: Look; tall: boolean; layout: Layout } | null = null;
  /** Time of day: 0 dawn, 0.5 noon, 1 dusk, 1.4 deep night. */ day = 0.72; private dayTo = 0.72; private dayRate = 0.6;
  private w = 1; private h = 1; private fadeAt = 0; private fadeTo = 1; private hover: Hit | null = null; private held: Hit | null = null; private readonly ray = new THREE.Raycaster(); private ready = false; private fast = 0; private still = false; private readonly v = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement) { this.canvas = canvas; this.company = new Company(new LandFloor(this.land)); this.chamber = new ChamberFloor(this.station); this.siege = new Company(this.chamber); this.rig = new Rig({ x: 0, y: 0, z: 0.3, dist: 7.6, yaw: 0, pitch: 0.86 }, MAP); this.close = new Rig({ x: 0, y: 0.1, z: 0, dist: 2, yaw: 0.2, pitch: 0.4 }, CLOSE); this.base = new Rig({ x: 0, y: 0, z: 0.35, dist: 9.4, yaw: 0, pitch: 0.98 }, BASE, 34); }

  /** Fetch the art. `get` returns a file by name; `step` is told how far along it is, 0 to 1. */
  /** What the first picture needs: the surfaces, the people who walk about in it, and a few packs. */
  async load(get: (file: string) => Promise<Blob>, packs: string[], step: (part: number) => void): Promise<void> {
    let done = 0; const all = packs.length + 4, one = async (f: string) => { const b = await get(f); step(++done / all); return b; };
    this.film = new Film(this.canvas, this.map.scene, this.rig.cam); await Promise.all([loadSurfaces(one), one('faces.webp').then(loadFaces), one('moves.bin').then(loadMoves), ...packs.map(async p => loadPack(await one(`${p}.bin`)))]);
    const env = ambient(this.film.renderer); for (const s of [this.map.scene, this.land.scene, this.station.scene]) { s.environment = env; s.environmentIntensity = 0.5; }
    this.land.scene.add(this.sun.light, this.sun.light.target, this.sun.fill); this.portraits = new Portraits(this.film.renderer, env); paintCosmos(this.film.renderer); paintSkies(this.film.renderer); this.ready = true; this.size(); this.listen();
  }
  /** Everything else, a few files at a time, while the first picture is already moving. */
  async more(get: (file: string) => Promise<Blob>, packs: string[], step: (part: number) => void): Promise<void> {
    const jobs: (() => Promise<unknown>)[] = [() => get('sol.webp').then(loadSol), ...packs.map(p => () => get(`${p}.bin`).then(loadPack))], all = jobs.length; let done = 0;
    await Promise.all(Array.from({ length: 4 }, async () => { for (let job = jobs.shift(); job; job = jobs.shift()) { await job(); step(++done / all); } }));
  }
  size(): void { this.w = this.canvas.clientWidth || innerWidth; this.h = this.canvas.clientHeight || innerHeight; if (!this.ready) return; const dpr = Math.max(1, Math.min(devicePixelRatio || 1, Theatre.STEPS[this.level].dpr)); setRatio(dpr); this.film.size(this.w, this.h, dpr); for (const r of [this.rig, this.close, this.base]) r.size(this.w, this.h); }

  // ---- where to look ---------------------------------------------------------------------------------------------
  private eye(): Rig { return this.place === 'station' ? this.base : this.place === 'world' ? this.close : this.rig; }
  private go(p: Place): void { if (p === this.place) return; this.quiet = 0; this.times.length = 0; if (p === 'map') this.map.rest(); this.dip(); this.place = p; this.film.use(p === 'station' ? this.station.scene : p === 'world' ? this.land.scene : this.map.scene, this.eye().cam); this.hover = null; this.canvas.style.cursor = ''; }
  /** To the star map: wherever we were, or looking at one system. */
  toMap(q?: number, r?: number, dist?: number): void { this.endBattle(); this.along = null; this.go('map'); this.rig.limits = MAP; this.rig.haste = this.calm ? 14 : 4.2; const a: Partial<Aim> = { y: 0, yaw: 0, pitch: 0.86, dist: dist ?? Math.max(3.4, this.rig.goal.dist) }; if (q !== undefined && r !== undefined) { const p = spot(q, r); a.x = p.x; a.z = p.z + 0.06; } this.rig.to(a); }
  /** Close enough to a planet to fall into it. */
  toPlanet(i: number, planet: number): void { const p = this.map.centre(i, planet); this.rig.haste = this.calm ? 14 : 3.4; this.rig.limits = { ...MAP, dist: [0.26, 17] }; this.rig.to({ x: p.x, y: 0.012, z: p.z, dist: 0.42, pitch: 0.46 }); this.along = { i, planet, at: p }; }
  private milky: THREE.Group | null = null; private away = false;
  /** On a planet outside our galaxy, where ours hangs in the sky. */
  abroad(on: boolean): void { this.away = this.company.low = on; if (on && !this.milky) this.land.scene.add((this.milky = makeHomeGalaxy())); if (this.milky) this.milky.visible = on; }
  /** Behind the team, a little to the left, so that a panel on the right never covers it. */
  private hang(yaw: number): void { if (!this.milky || !this.away) return; const a = yaw + Math.PI + 0.2, up = 0.175; this.milky.position.set(Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up)).multiplyScalar(66); this.milky.rotation.y = yaw; }
  /** Whether the small galaxy beyond the rim is somewhere one can look: the camera may go that far then. */
  far(on: boolean): void { MAP.reach = on ? 18 : 7.5; }
  /** The planet the camera stays with. It moves along its orbit, so the camera has to. */ private along: { i: number; planet: number; at: THREE.Vector3 } | null = null;
  private keepUp(): void { const a = this.along; if (!a) return; if (this.rig.goal.dist > 1.4) { this.along = null; return; } const p = this.map.centre(a.i, a.planet), dx = p.x - a.at.x, dz = p.z - a.at.z; a.at.copy(p); this.rig.goal.x += dx; this.rig.goal.z += dz; this.rig.now.x += dx; this.rig.now.z += dz; }
  /** Down on the ground, with people on it. `near` is 1 for a scene, less for a fight, more for a wide view. */
  toWorld(near = 1): void { this.endBattle(); window.clearTimeout(this.leaning); this.leant = null; const was = this.wide ? 'map' : this.place; this.wide = false; this.close.limits = CLOSE; const c = this.company.centre(), v = this.company.view(0.86 * near), a: Aim = { x: c.x, y: c.y + (this.away ? 0.15 : 0.075), z: c.z, dist: 0.86 * near, yaw: v.yaw, pitch: v.pitch }; this.hang(v.yaw); this.go('world'); this.close.haste = this.calm ? 14 : 2.6; if (was !== 'world') this.close.to({ ...a, y: 0.02, dist: 3.4, pitch: 0.66, yaw: a.yaw - 0.35 }, true); this.close.to(a); }
  /** Lean in towards somebody while they do something, and back again afterwards. */
  focus(id: string, seconds = 3): void {
    const at = this.company.whereIs(id); if (!at || this.calm || this.wide || this.fighting || this.place !== 'world') return;
    window.clearTimeout(this.leaning); const from = (this.leant ??= { ...this.close.goal }), share = 0.58;
    this.close.haste = 2.1; this.close.to({ x: from.x + (at.x - from.x) * share, y: from.y + (at.y + 0.07 - from.y) * share, z: from.z + (at.z - from.z) * share, dist: from.dist * 0.66 });
    this.leaning = window.setTimeout(() => { this.leant = null; if (this.place === 'world' && !this.wide) { this.close.haste = 1.7; this.close.to(from); } }, seconds * 1000);
  }
  private leaning = 0; /** Where the camera was before it leaned in. */ private leant: Aim | null = null;
  /** Radians a second that the camera goes round by itself, for a view to look at. */ drift = 0;
  /** Earth, small and round, with a pumping station on it. `near` is 1 for the whole of it, less for the gate. */
  toHome(near = 1): void { this.endBattle(); const was = this.place === 'world' && this.wide; this.wide = true; this.go('world'); this.close.limits = WIDE; this.close.haste = this.calm ? 14 : 1.6; const a: Aim = { x: 0, y: 0.1, z: 0, dist: 4.1 * near, yaw: was ? this.close.goal.yaw : 0.3, pitch: 0.5 }; if (!was) this.close.to({ ...a, dist: 6.4 * near, pitch: 0.72 }, true); this.close.to(a); }
  /** The whole landscape round the gate, to build on. */
  toLand(): void { this.framed = null; this.endBattle(); const was = this.place === 'world' && this.wide; this.wide = true; this.go('world'); this.close.limits = WIDE; this.close.haste = this.calm ? 14 : 3; const a: Aim = { x: 0, y: 0, z: 0.25, dist: this.landDist(), yaw: 0, pitch: 0.84 }; if (!was) this.close.to({ ...a, dist: 12.6, pitch: 1.1 }, true); this.close.to(a); }
  /** A telephone held upright is narrow: from further off, so that the hexagons round the gate are all in the picture. */
  private landDist(): number { return this.w <= 760 && this.h > this.w ? 13 : 9.6; }
  /** All of the landscape again, or one hexagon whole inside the free part of the screen, with as many of `also` as go with it. `choice` names one
   *  time of choosing: until the next one the picture follows the panel, but not once the player has looked elsewhere by hand. */
  toPlot(i: number, also: number[] = [], free: Box = { left: 0, top: 0, right: this.w, bottom: this.h }, choice = ''): void {
    const aim = () => JSON.stringify(this.close.goal), was = this.framed; this.framed = null;
    if (i < 0) return this.close.to({ x: 0, y: 0, z: 0.25, dist: this.landDist() });
    if (choice && was?.choice === choice && was.aim !== aim()) { this.framed = was; return; }
    const to = this.close.bring(this.land.corners(i), also.filter(k => k !== i).map(k => this.land.corners(k)), free); if (to) this.close.to(to);
    if (choice) this.framed = { choice, aim: aim() };
  }
  private framed: { choice: string; aim: string } | null = null;
  /** The gate chamber from close by, for when somebody comes through uninvited. */
  toChamber(): void {
    this.endBattle(); const near = this.inChamber; this.inChamber = true; this.chamber.evacuate(true); this.go('station'); this.base.limits = CHAMBER; this.base.haste = this.calm ? 14 : near ? 3 : 1.9;
    const a: Aim = { x: 0, y: 0.12, z: 0.32, dist: 2.75, yaw: 0.3, pitch: 0.72 }; this.base.to(a); this.siege.watchFrom(a.yaw, a.pitch, a.dist);
  }
  private inChamber = false;
  toStation(): void { this.endBattle(); if (this.inChamber) { this.inChamber = false; this.siege.clear(); this.chamber.evacuate(false); this.base.to({ x: 0, y: 0, z: 0.35, dist: 9.4, yaw: 0, pitch: 0.98 }); } this.base.limits = BASE; this.go('station'); this.base.haste = this.calm ? 14 : 6; }
  // ---- a battle --------------------------------------------------------------------------------------------------------
  /** The ground with its field, the grid and the people, seen so that the whole of it is in the picture. `ground` has a field. */
  toBattle(ground: Ground): BattleView {
    this.endBattle(); window.clearTimeout(this.leaning); this.company.clear(); this.drift = 0;
    const leant = this.place === 'world' && !this.wide ? this.leant : null; this.leant = null;
    const rig = this.close, was = this.place, before = { goal: { ...(leant ?? rig.goal) }, now: { ...rig.now }, limits: rig.limits, wide: this.wide, shift: { ...rig.shift } };
    const drawn = { ...ground, field: { ...ground.field!, kind: [...ground.field!.kind] } };
    this.land.show(drawn);
    const site = this.land.site!, { layout, tall, up, frame } = this.screen();
    this.shift(0, up);
    const look = firstLook(rig, site, frame);
    this.land.makeRoom(look.room);
    this.peace = { ...before, set: up, ground: drawn, look, tall, layout }; this.fighting = true; this.wide = false;
    const battle = (this.battle = new BattleView(new LandFloor(this.land), site.arena!, ground.field!));
    battle.squad.onNoise = what => this.company.onNoise(what);
    this.go('world'); this.hang(look.aim.yaw); rig.limits = look.limits; rig.haste = this.calm ? 14 : 2.6;
    if (was !== 'world') rig.to(this.calm ? look.aim : { ...look.aim, dist: look.aim.dist * 1.2 }, true);
    rig.to(look.aim, this.calm);
    return battle;
  }
  /** The call blade of the field breaks: the broken one stands there, and nothing else moves. */
  breakBlade(): void {
    const p = this.peace; if (!p || !this.battle || p.ground.mute) return;
    p.ground = { ...p.ground, mute: true }; this.land.show(p.ground);
  }
  clearCover(hexes: number[]): void {
    const p = this.peace, field = p?.ground.field; if (!p || !field || !this.battle || !hexes.some(i => field.kind[i])) return;
    p.ground = { ...p.ground, field: { ...field, kind: field.kind.map((k, i) => (hexes.includes(i) ? 0 : k)) } }; this.land.show(p.ground);
  }
  private screen(): { layout: Layout; tall: boolean; up: number; frame: Frame } {
    const width = this.canvas.clientWidth || this.w, height = this.canvas.clientHeight || this.h, layout = layoutOf(width, height);
    this.close.size(width, height);
    const bars = BARS[layout];
    return { layout, tall: height > width, up: (bars.bottom - bars.top) / (2 * height), frame: frameOf(width, height) };
  }
  /** The window has another size in the middle of a battle. */
  private refit(): void {
    const p = this.peace; if (!p || !this.battle) return;
    const rig = this.close, { layout, tall, up, frame } = this.screen(), turned = tall !== p.tall || layout !== p.layout;
    if (rig.shift.x === 0 && rig.shift.y === p.set) { this.shift(0, up); p.set = up; }
    const look = lookFrom(rig, this.battle.arena, p.look.aim, frame);
    rig.limits = look.limits; p.tall = tall; p.layout = layout;
    // a phone that is turned gets to see the whole field again; otherwise the player's own view stays
    if (!turned) return rig.to({});
    if (this.land.site!.clear === p.look.room) { this.land.makeRoom(look.room); p.look = look; }
    rig.to(look.aim, this.calm);
  }
  /** Give back the camera, its limits and the ordinary ground. Every other place to look at does this by itself. */
  endBattle(): void {
    const p = this.peace; if (!p || !this.battle) return;
    this.battle.clear(); this.battle = null; this.peace = null; this.fighting = this.dragging = false; this.over = -1; this.canvas.style.cursor = '';
    const rig = this.close; rig.limits = p.limits; Object.assign(rig.goal, p.goal); Object.assign(rig.now, p.now); this.wide = p.wide;
    if (rig.shift.x === 0 && rig.shift.y === p.set) this.shift(p.shift.x, p.shift.y);
    // room that somebody else has asked for in the meantime stays
    if (this.land.site?.clear === p.look.room) this.land.makeRoom([]);
    // whoever has shown other ground in the meantime keeps it
    if (this.land.site?.ground === p.ground) this.land.show({ ...p.ground, field: undefined });
  }
  /** Bring this into view when it is not, a little, and only then. */
  follow(hex: number): void {
    const at = this.battle?.arena.at[hex]; if (!at || this.dragging) return;
    const to = bring(this.close, at, this.screen().frame); if (!to) return;
    this.close.haste = this.calm ? 14 : 2.6; this.close.to(to, this.calm);
  }
  /** Where a point above a hexagon of the battle is on the screen, in pixels. Null when it is behind the camera. */
  screenOf(hex: number, high = 0): { x: number; y: number } | null {
    const h = this.battle?.arena.at[hex]; if (!h) return null;
    const p = this.v.set(h.x, h.y + high, h.z).project(this.close.cam);
    return p.z < 1 ? { x: ((p.x + 1) / 2) * this.w, y: ((1 - p.y) / 2) * this.h } : null;
  }
  private hexAt(e: { clientX: number; clientY: number }): number { this.aim(e); return this.battle!.pick(this.ray.ray); }
  private point(hex: number): void { if (hex === this.over) return; this.over = hex; this.canvas.style.cursor = hex < 0 ? '' : 'pointer'; this.onHex(hex, 'hover'); }

  /** Look at one room, or at all of them. */
  toRoom(slot: number | null): void { if (slot === null) this.base.to({ x: 0, z: 0.35, dist: 9.4 }); else { const p = this.station.where(slot); this.base.to({ x: p.x * 0.55, z: p.z * 0.55 + 0.25, dist: 7.4 }); } }
  /** Room for panels: shift the picture by a share of the screen. */
  shift(x: number, y = 0): void { for (const r of [this.rig, this.close, this.base]) { r.shift.x = x; r.shift.y = y; } }
  /** A quick dip to black, for changes of place that cannot be travelled. */
  dip(): void { this.fadeAt = 0; this.fadeTo = 1; }
  dark(on: boolean): void { this.fadeTo = on ? 0 : 1; }
  /** Let the light move to another time of day. A bigger rate is quicker. */
  time(t: number, rate = 0.6): void { this.dayTo = t; this.dayRate = rate; }
  /** One whole night goes by, and it is this time in the morning. */
  night(then: number, seconds = 3): void { this.dayTo = 1.6 + then; this.dayRate = (this.dayTo - this.day) / (this.calm ? 0.8 : seconds); }
  choose(hit: Hit | null): void { this.held = hit; this.mark(); }
  /** Whether a click on this does anything. Nothing else lights up under the pointer. */
  may: (hit: Hit) => boolean = () => true;
  private unpoint(): void { this.hover = null; this.mark(); this.canvas.style.cursor = ''; this.onPick(null, 'hover'); }
  /** Where the mouse is over the picture, while no button is down. */ private rest: { clientX: number; clientY: number } | null = null;
  private seek(): void {
    if (!this.rest || this.fighting || (this.place === 'world' && !this.wide)) return; const found = this.at(this.rest), h = found && this.may(found) ? found : null;
    if (h?.i === this.hover?.i && h?.planet === this.hover?.planet) return; this.hover = h; this.mark(); this.canvas.style.cursor = h ? 'pointer' : ''; this.onPick(h, 'hover');
  }
  /** The mark follows what may be chosen, also while the mouse does not move. */
  private prune(): void { if (this.hover && !this.may(this.hover)) this.unpoint(); else this.seek(); }
  private mark(): void { if (this.place === 'station') this.station.mark(this.hover?.i ?? -2, this.held?.i ?? -2); else if (this.place === 'map') this.map.mark(this.hover, this.held); else this.land.mark(this.wide ? this.hover?.i ?? -1 : -1, this.wide ? this.held?.i ?? -1 : -1); }

  // ---- hands ---------------------------------------------------------------------------------------------------------
  private aim(e: { clientX: number; clientY: number }): void { const b = this.canvas.getBoundingClientRect(); this.ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), this.eye().cam); }
  private at(e: { clientX: number; clientY: number }): Hit | null { this.aim(e); if (this.place === 'world') { const k = this.wide ? this.land.pick(this.ray.ray) : -1; return k < 0 ? null : { i: k, planet: -1 }; } if (this.place === 'map') return this.map.pick(this.ray.ray, this.rig.now.dist < 5.2); const i = this.station.pick(this.ray.ray); return i < -1 ? null : { i, planet: -1 }; }
  private listen(): void {
    const c = this.canvas, down = new Map<number, { x: number; y: number }>(); let moved = 0, pinch = 0; const rig = () => this.eye();
    addEventListener('resize', () => { this.size(); this.refit(); }); c.addEventListener('contextmenu', e => { e.preventDefault(); if (moved < 6) this.onBack(); });
    c.addEventListener('pointerdown', e => { this.rest = null; down.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (down.size === 1) moved = 0; c.setPointerCapture(e.pointerId); pinch = 0; });
    c.addEventListener('pointermove', e => {
      const p = down.get(e.pointerId); if (!p) { if (e.pointerType !== 'mouse') return; this.rest = { clientX: e.clientX, clientY: e.clientY }; if (this.fighting) this.point(this.hexAt(e)); else this.seek(); return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy); if (down.size === 2) { this.dragging = true; const [a, b] = [...down.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) this.zoom(pinch / d); pinch = d; return; }
      if (moved < 4) return; this.dragging = true; if ((this.place === 'world' && !this.wide && !this.fighting) || e.shiftKey || e.buttons === 2 || e.buttons === 4) rig().turn(dx, dy); else rig().pan(dx, dy);
    });
    const up = (e: PointerEvent) => { const had = down.delete(e.pointerId); if (had && moved < 6 && e.button === 0 && e.type === 'pointerup') { if (this.fighting) this.onHex(this.hexAt(e), e.pointerType === 'mouse' ? 'click' : 'touch'); else if (this.place !== 'world' || this.wide) this.onPick(this.at(e), 'click'); } if (!down.size) { pinch = 0; this.dragging = false; if (e.pointerType === 'mouse' && e.type === 'pointerup') this.rest = { clientX: e.clientX, clientY: e.clientY }; } }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('pointerleave', () => { if (!down.size) this.rest = null; if (!down.size && this.fighting) this.point(-1); if (!down.size && this.hover) this.unpoint(); });
    c.addEventListener('dblclick', e => { if (this.place === 'map') this.onPick(this.at(e), 'open'); }); c.addEventListener('wheel', e => { e.preventDefault(); if (this.fighting && !e.ctrlKey && e.deltaY && this.onWheel(e.deltaY > 0 ? 1 : -1)) return; this.zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0016)); }, { passive: false });
  }

  /** Closer or further away; past the end of the range it leads to the next picture. */
  zoom(f: number): void { const r = this.eye(), was = r.goal.dist; r.zoom(f); if (Math.abs(r.goal.dist - was) > 1e-4 || this.place === 'station' || this.fighting) { this.push = 0; return; } this.push += Math.log(f); if (Math.abs(this.push) < 0.32) return; const way = this.push < 0 ? 'in' : 'out'; this.push = 0; if ((way === 'in') === (this.place === 'map')) this.onPast(way); }

  // ---- the clock -----------------------------------------------------------------------------------------------------
  start(): void { frames(dt => { if (!this.still) this.frame(dt); }); }
  /** Stop the clock, for pictures taken by a script. */ freeze(on: boolean): void { this.still = on; }
  frame(dt: number): void {
    shared.uTime.value += dt; this.day += Math.max(-dt * this.dayRate, Math.min(dt * this.dayRate, this.dayTo - this.day)); if (this.day >= 1.6) { this.day -= 1.6; this.dayTo -= 1.6; }
    this.prune();
    this.fadeAt += Math.max(-dt * 4, Math.min(dt * 3, this.fadeTo - this.fadeAt)); this.film.grade.uniforms.uFade.value = this.fadeAt;
    if (this.drift && this.place === 'world') this.close.goal.yaw += dt * this.drift; this.eye().tick(dt); if (this.place === 'station') { this.station.light(); this.station.tick(dt); if (this.inChamber) this.siege.tick(dt); } else if (this.place === 'world') { this.sun.reach(this.wide ? 4.9 : 1.9); this.sun.set(this.day, this.v.set(0, 0, 0)); this.land.tick(dt); this.company.tick(dt); this.battle?.tick(dt, this.calm); this.stick(); } else { this.keepUp(); this.map.tick(dt, this.rig.cam); this.stick(); }
    this.aperture(dt); this.film.render(dt); this.onFrame(dt); this.pace(dt);
  }
  /** Keep the name tags on their worlds. */
  /** White planets need a smaller aperture, or snow and salt burn out. It closes and opens slowly, the way eyes do. */
  private aperture(dt: number): void {
    const biome = this.place === 'world' ? this.land.site?.ground.biome : undefined, [light, glow] = (biome && !this.land.site?.ground.home && WHITE[biome]) || [1.12, 1], k = 1 - Math.exp(-dt * 2.2), u = this.film.grade.uniforms.uExposure;
    u.value += (light - u.value) * k; this.film.bloom.threshold += (glow - this.film.bloom.threshold) * k;
  }
  private stick(): void { const eye = this.eye(), cam = eye.cam, d = eye.now.dist; for (const l of this.labels.values()) { const p = this.v.copy(l.at).project(cam), on = p.z < 1 && Math.abs(p.x) < 1.15 && Math.abs(p.y) < 1.15; l.el.style.transform = on ? `translate(${(((p.x + 1) / 2) * this.w).toFixed(1)}px,${(((1 - p.y) / 2) * this.h).toFixed(1)}px)` : 'translate(-999px,-999px)'; l.el.classList.toggle('far', d > l.far); } }
  /**
   * If the machine cannot keep up, give up things that are hardly seen, one at a time. The picture itself is never made
   * coarser than the screen: a blurred map is worse than a slow one.
   */
  private static readonly STEPS = [{ dpr: 2, lean: false, bloom: true, shadow: 3072, samples: 4 }, { dpr: 1.5, lean: false, bloom: true, shadow: 3072, samples: 4 }, { dpr: 1.25, lean: false, bloom: true, shadow: 2048, samples: 4 }, { dpr: 1, lean: false, bloom: true, shadow: 2048, samples: 4 }, { dpr: 1, lean: true, bloom: true, shadow: 1024, samples: 4 }, { dpr: 1, lean: true, bloom: false, shadow: 1024, samples: 2 }];
  private level = 0; private readonly times: number[] = []; private quiet = 0; private readonly tried = new Map<number, number>();
  /** Judge by the ordinary frame, not by the one in which something had to be loaded. */
  private pace(dt: number): void {
    if (this.quality !== 'auto') return; this.quiet += dt; if (this.quiet < 1.5) return; this.times.push(dt); if (this.times.length < 80) return; const mid = this.times.sort((a, b) => a - b)[40]; this.times.length = 0;
    if (mid > 0.034 && this.level < Theatre.STEPS.length - 1) { this.tried.set(this.level, (this.tried.get(this.level) ?? 0) + 1); this.step(this.level + 1); } else if (mid < 0.0185 && this.level > 0 && (this.tried.get(this.level - 1) ?? 0) < 2 && ++this.fast > 5) this.step(this.level - 1);
  }
  private step(level: number): void { this.level = level; this.fast = 0; this.quiet = 0; this.times.length = 0; const s = Theatre.STEPS[level]; this.film.bloom.enabled = s.bloom; this.film.smooth(s.samples); this.map.lean = this.land.lean = s.lean; const map = this.sun.light.shadow; if (map.mapSize.x !== s.shadow) { map.mapSize.set(s.shadow, s.shadow); map.map?.dispose(); map.map = null; } this.size(); }
  use(q: Quality): void { this.quality = q; if (!this.ready) return; this.tried.clear(); this.step(q === 'low' ? 4 : q === 'high' ? 0 : 1); }
}
