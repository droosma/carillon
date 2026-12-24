// The first screens: loading, the title, and the opening. The opening is played on a set of its own: a lift going down, the control
// level and the gate chamber, made of the same rooms and people as the rest of the game.
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import './title.css';
import { BAL } from '../content/balance.ts';
import { PROLOGUE } from '../content/prologue.ts';
import { Aloud, useAloud, useVoices } from './aloud.tsx';
import { SEASONS, WAITING } from '../content/voices.ts';
import { byId, GRIET } from '../core/people.ts';
import { signed } from '../core/text.ts';
import { addressOf } from '../core/address.ts';
import { rhythm } from '../core/symbols.ts';
import { Sign } from './signs.tsx';
import type { Crew, Difficulty } from '../core/types.ts';
import { sound } from '../audio/sound.ts';
import { LIGHTS } from '../view/gate-shape.ts';
import { signName } from '../view/signs.ts';
import type { Aim, Limits } from '../view/camera.ts';
import { IN_ROOM, person, Piece } from '../view/figures.ts';
import { geometry, has } from '../view/models.ts';
import { surfaceMaterial } from '../view/surface.ts';
import { Water } from '../view/water.ts';
import { ago, pageName, PasteSave, rescue, SaveList, setAside, SettingsForm } from './menu.tsx';
import { Button, cx, Face, Key, Mask, tip } from './parts.tsx';
import { begin, game, knowsTheGame, leave, loadFrom, playing, saves, set, settings, toast, ui, type SaveInfo } from './session.ts';
import { forget, showHome, theatre } from './stage.ts';

// ---- loading ---------------------------------------------------------------------------------------------------------
export let part = 0; export const setPart = (n: number): void => { part = n; };
/** A gate as a small drawing: the wheel, and the water that fills it. */
const WHEEL = 'M12 1.800a10.200 10.200 0 1 0 0 20.400 10.200 10.200 0 1 0 0-20.400zM12 5.200a6.800 6.800 0 1 1 0 13.600 6.800 6.800 0 1 1 0-13.600z', WATER = 'M12 5.900a6.100 6.100 0 1 0 0 12.200 6.100 6.100 0 1 0 0-12.200z';
/** Five gates that fill one after the other: how far along we are. */
export function Loading() {
  const [n, go] = useState(() => Math.floor(Math.random() * WAITING.length)); useEffect(() => { const t = setInterval(() => go(k => k + 1), 2600); return () => clearInterval(t); }, []);
  return <div class="cover loading"><h1>Carillon</h1>{ui.error
    ? <div class="t-broken"><p class="story">{ui.error}</p><Button kind="gold" onClick={() => location.reload()}>Try again</Button></div>
    : <><div class="t-five" role="progressbar" aria-label="Loading" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(part * 100)}>{[0, 1, 2, 3, 4].map(i => { const v = Math.max(0, Math.min(1, part * 5 - i)); return <svg key={i} viewBox="0 0 24 24" class={cx(v >= 1 && 'full')}><path d={WHEEL} /><path d={WATER} class="fill" style={{ clipPath: `inset(${(1 - v) * 100}% 0 0 0)` }} /></svg>; })}</div><p class="hint" key={n} role="status">{WAITING[n % WAITING.length]}</p></>}</div>;
}

// ---- the title -------------------------------------------------------------------------------------------------------
type Leaf = 'new' | 'load' | 'settings' | null;
const LEVELS = Object.keys(BAL.difficulty) as Difficulty[];
/** What a difficulty changes, read from the numbers themselves. */
function facts(id: Difficulty): string[] {
  const d = BAL.difficulty[id], out: string[] = [], per = (n: number) => `${Math.round(Math.abs(n - 1) * 100)}%`;
  const tilt = Math.round(d.odds - d.par * BAL.perPoint); if (tilt) out.push(`Chances about ${signed(tilt)}`); if (d.survive) out.push(`${signed(d.survive)} to survive going down`); if (d.armour) out.push(`${d.armour}% of wounds stopped`);
  if (d.raids !== 1) out.push(`raids ${per(d.raids)} ${d.raids < 1 ? 'rarer' : 'likelier'}`); if (d.hush !== 1) out.push(`the last season ${per(d.hush)} ${d.hush < 1 ? 'slower' : 'faster'}`); return out.length ? out : ['No help, no handicap'];
}
const anySeed = (): number => 1 + Math.floor(Math.random() * 999_998);
/** A number is a map. So is a word. */
const seedOf = (text: string): number => { const t = text.trim(); if (/^\d{1,10}$/.test(t)) return Number(t) | 0; let h = 2166136261; for (const c of t.toLowerCase()) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h | 0; };
const small = (): boolean => innerWidth <= 760;
/** Start afresh, or go on. The picture forgets the last game in both cases. */
function resume(slot: SaveInfo['slot']): void { const why = loadFrom(slot); if (why) toast(why, 'bad'); else forget(); }

export function Title() {
  const [leaf, turn] = useState<Leaf>(null), list = [...saves()].sort((a, b) => b.when - a.when), last = list[0], spoken = useVoices();
  useEffect(() => { showHome(small() ? 1.1 : 0.66, 1.13, 0.018); return () => { theatre.drift = 0; }; }, []);
  useEffect(() => { const place = () => (small() ? theatre.shift(0, leaf ? 0.3 : 0.07) : theatre.shift(leaf ? 0.25 : 0.2, -0.03)); place(); addEventListener('resize', place); return () => { removeEventListener('resize', place); theatre.shift(0, 0); }; }, [leaf]);
  const open = (l: Leaf) => { sound.page(); if (l === 'new') begin('standard', knowsTheGame(), anySeed()); else if (playing()) leave(); turn(l); }; // the new game exists while it is being chosen: that is how we know its first address
  return <div class={cx('cover', 't-front', leaf && 'open')}>
    <div class="t-mast"><h1>Carillon</h1><p class="story">For forty-six years the gate under the desert ignored us. Eleven days ago it answered. You are the new Director.</p></div>
    {!leaf ? <nav class="t-doors" aria-label="Start">
      {last && <Button kind="gold" hot="Enter" class="t-door first" label={`Continue, week ${last.week}`} onClick={() => resume(last.slot)}><b>Continue</b><small>Week {last.week}, {SEASONS[last.season as 1 | 2 | 3].title}. {ago(last.when)}.</small></Button>}
      <Button kind={last ? 'plain' : 'gold'} hot={last ? 'n' : 'Enter'} class="t-door" onClick={() => open('new')}><b>New game</b><small>{last ? 'Another Director, other stars.' : 'Three seasons. About three hours.'}</small>{import.meta.env.DEV && <i hidden>keeper</i>}</Button>
      <div class="t-lesser"><Button kind="quiet" icon="story" hot="l" onClick={() => open('load')}>Load</Button><Button kind="quiet" icon="sound" hot="s" onClick={() => open('settings')}>Settings</Button></div>
    </nav> : <section class="t-leaf" role="dialog" aria-label={NAMES[leaf]}><header><h2>{NAMES[leaf]}</h2><Button kind="quiet" icon="back" hot="Escape" label="Back to the title" onClick={() => open(null)}>Back</Button></header>
      {leaf === 'new' ? <NewGame /> : leaf === 'load' ? <><SaveList open={resume} /><PasteSave /></> : <SettingsForm />}</section>}
    <footer>Textures: Poly Haven, CC0. People and movements: based on work by Quaternius, CC0. Planet maps: Solar System Scope, CC BY 4.0.{spoken && ' Voices: invented for this game with Qwen3-TTS, Apache 2.0; none of them belongs to a real person.'} Fonts: Chakra Petch and Exo 2, SIL OFL.</footer>
  </div>;
}
const NAMES: Record<Exclude<Leaf, null>, string> = { new: 'New game', load: 'Load', settings: 'Settings' };

function NewGame() {
  const knows = knowsTheGame(), [level, pick] = useState<Difficulty>('standard'), [veteran, been] = useState(knows), [text, write] = useState(() => (playing() ? String(game().seed) : '')), seed = text.trim() ? seedOf(text) : null;
  const again = (more: { level?: Difficulty; veteran?: boolean; text?: string }) => { if (more.level) pick(more.level); if (more.veteran !== undefined) been(more.veteran); if (more.text !== undefined) write(more.text); const t = more.text ?? text; begin(more.level ?? level, more.veteran ?? veteran, t.trim() ? seedOf(t) : anySeed()); };
  const old = rescue(), start = (stage: 'prologue' | 'game') => { setAside(); if (!playing()) begin(level, veteran, seed ?? anySeed()); forget(); sound.page(); set({ stage }); };
  const first = playing() ? game().worlds.find(w => w.kind === 'world' && w.know >= 2) : undefined;
  return <div class="t-newgame">
    <div class="t-hards" role="group" aria-label="How hard">{LEVELS.map((id, i) => { const d = BAL.difficulty[id]; return <button type="button" key={id} class={cx('t-hard', level === id && 'on')} aria-pressed={level === id} data-hot={`${i + 1}`} onClick={() => again({ level: id })}><b>{d.name}</b><Key k={`${i + 1}`} /><span>{d.text}</span><small>{facts(id).join(', ')}.</small></button>; })}</div>
    <button type="button" class={cx('t-been', veteran && 'on')} role="switch" aria-checked={veteran} data-hot="p" onClick={() => again({ veteran: !veteran })}><i /><span><b>I have played before</b><small>{veteran ? 'The whole base is open from week one.' : knows ? 'By the look of the log, you have. This opens the whole base from week one.' : 'Leave this off, and each part of the base opens when you need it.'}</small></span><Key k="p" /></button>
    <div class="t-seedrow"><label for="seed">Map</label><input id="seed" type="text" value={text} maxLength={24} autocomplete="off" spellcheck={false} placeholder="any" onInput={e => again({ text: e.currentTarget.value })} /><Button kind="quiet" hot="m" icon="dice" onClick={() => again({ text: String(anySeed()) })}>Another</Button><small {...tip(() => <p class="why">The same word or number always makes the same stars. Give it to somebody, and compare.</p>)} tabIndex={0}>{first ? <>First address: <b>{first.name}</b></> : 'Any word or number will do.'}</small></div>
    {old && <p class={cx('t-old', !old.to && 'bad')}>{old.to ? `Your game from week ${old.week} moves to ${pageName(old.to)}, under Load.` : `All three slots are full, so your game from week ${old.week} will be overwritten. Clear a slot under Load to keep it.`}</p>}
    <div class="t-beginrow"><Button kind="gold" wide hot="Enter" onClick={() => start('prologue')}>{veteran ? 'Begin with the opening' : 'Begin'}</Button>{veteran && <Button wide hot="o" onClick={() => start('game')}>Begin at the map</Button>}</div>
  </div>;
}

// ---- the set of the opening ----------------------------------------------------------------------------------------------
type Scene = 'lift' | 'control' | 'chamber';
const FREE: Limits = { dist: [0.4, 14], pitch: [0.05, 1.4], reach: 4 }, WHEEL_SIZE = 0.92, /** People in the chamber are smaller, so that the gate is six metres high. */ SMALL = 0.25;
const STAFF: [Crew['role'], string, string, string, string, number, number, string][] = [['vanguard', '#b98260', '#2a1d18', '#3b434b', '#e0762f', 0.1, 4, 'cap'], ['wright', '#8a5a3c', '#1d1613', '#d9dbd6', '#e0762f', 0.5, 0, 'glasses'], ['listener', '#e0b090', '#5a3d28', '#46616e', '#d9dbd6', 0.9, 2, ''], ['pathfinder', '#edc7a6', '#c9c3b6', '#5c4a3c', '#e0762f', 0.4, 7, '']];
/** The guard who rides down with you, and three of the shift on the control level. */
const staff = (i: number): Pick<Crew, 'id' | 'role' | 'look'> => { const [role, skin, hair, coat, trim, head, style, extra] = STAFF[i]; return { id: `staff${i}`, role, look: { skin, hair, coat, trim, head, style, extra } }; };

class Opening {
  readonly scene = new THREE.Scene(); private readonly sets: Record<Scene, THREE.Group> = { lift: new THREE.Group(), control: new THREE.Group(), chamber: new THREE.Group() }; private readonly people: Piece[] = []; private readonly passing: THREE.Object3D[] = [];
  readonly water = new Water(); readonly glows: THREE.Sprite[] = []; private readonly lit: number[] = LIGHTS.map(() => 0); private readonly day = new THREE.SpotLight('#ffe6c4', 0, 7, 0.95, 0.7, 1.1); private readonly key = new THREE.DirectionalLight('#cfe4f2', 2); private readonly cool = new THREE.HemisphereLight('#8fb4c6', '#2a2320', 0.7); private readonly lamp = new THREE.PointLight('#ffe2b8', 0, 2.6, 1.4);
  /** In the chamber. */ readonly maud: Piece; private shaking = 0; private t = 0; private flood = 0; private floodTo = 0; private keyTo = 2; private readonly was: { limits: Limits; aim: Aim }; private at: Scene | null = null; private readonly beat = (dt: number): void => this.tick(dt);
  constructor() {
    const mat = surfaceMaterial({ wind: 0 }), put = (to: THREE.Group, model: string, x = 0, y = 0, z = 0, s = 1, turn = 0): THREE.Mesh | null => { if (!has(model)) return null; const m = new THREE.Mesh(geometry(model), mat); m.position.set(x, y, z); m.rotation.y = turn; m.scale.setScalar(s); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
    this.scene.background = new THREE.Color('#04070a'); this.scene.fog = new THREE.Fog('#04070a', 3.4, 8.5); this.scene.environment = theatre.station.scene.environment; this.scene.environmentIntensity = 0.45; this.was = { limits: theatre.base.limits, aim: { ...theatre.base.goal } };
    const k = this.key; k.position.set(-2.2, 5, 2.8); k.castShadow = true; k.shadow.mapSize.set(2048, 2048); const c = k.shadow.camera; c.left = c.bottom = -1.7; c.right = c.top = 1.7; c.near = 1; c.far = 12; k.shadow.normalBias = 0.01; k.shadow.radius = 3; this.lamp.position.set(0, 0.74, 0.05);
    const d = this.day; d.position.set(0, 0.5, -0.75); d.target.position.set(0, 0.12, 1.2); d.castShadow = true; d.shadow.mapSize.set(1024, 1024); d.shadow.normalBias = 0.01; this.scene.add(k, this.cool, this.lamp, d, d.target, ...Object.values(this.sets));
    const stand = (to: THREE.Group, who: Pick<Crew, 'id' | 'role' | 'look'>, x: number, z: number, face: number, size = IN_ROOM, on: (THREE.Object3D | null)[] = []): Piece => { let y = 0.02; const under = on.filter((o): o is THREE.Object3D => !!o); if (under.length) { for (const o of under) o.updateMatrixWorld(); y = new THREE.Raycaster(new THREE.Vector3(x, 0.3, z), new THREE.Vector3(0, -1, 0)).intersectObjects(under)[0]?.point.y ?? y; } const p = new Piece(who.id, person(who), size).put(new THREE.Vector3(x, y, z), face); to.add(p.root); this.people.push(p); return p; }, maud = (playing() && byId(game(), 'maud')) || staff(2);
    const { lift, control, chamber } = this.sets; this.cage(put); stand(lift, staff(0), 0.13, 0, -0.5, IN_ROOM * 1.06);
    const hall = put(control, has('room_console') ? 'room_console' : 'room_watch'); stand(control, staff(1), -0.3, 0.2, 2.6, IN_ROOM, [hall]); stand(control, staff(2), 0.3, 0.16, -2.5, IN_ROOM, [hall]); stand(control, staff(3), 0.02, 0.36, 0.5, IN_ROOM, [hall]); stand(control, staff(0), 0.5, 0.38, -0.9, IN_ROOM, [hall]);
    this.office = new THREE.Group(); const desk = put(this.office, 'room_watch'); control.add(this.office); stand(this.office, GRIET, 0.02, 0.14, 0.25, IN_ROOM * 1.05, [desk]); this.hall = control.children.filter(o => o !== this.office);
    // the chamber, and the cavern round it
    const room = put(chamber, 'room_gate'), wheel = put(chamber, 'gate', 0, 0.02, -0.12, WHEEL_SIZE), w = this.water.mesh; for (const [q, r2] of [[-1, 0], [1, 0], [0, -1], [1, -1], [1, -2], [-1, -1], [2, -1]]) put(chamber, 'room_empty', 1.77 * (q + r2 / 2), 0, 1.77 * 0.866 * r2);
    w.position.set(0, 0.02, -0.12); w.scale.setScalar(WHEEL_SIZE); this.water.open.value = 0; w.visible = false; chamber.add(w); this.maud = stand(chamber, maud, 0.42, 0.24, -2.6, SMALL, [room, wheel]); stand(chamber, GRIET, -0.46, 0.4, 2.5, SMALL * 1.05, [room, wheel]); const ray = new THREE.Raycaster(), light = glow();
    for (const [x, y] of LIGHTS) { let z = 0.1; if (wheel) { wheel.updateMatrixWorld(); ray.set(new THREE.Vector3(x * WHEEL_SIZE, 0.02 + y * WHEEL_SIZE, 2), new THREE.Vector3(0, 0, -1)); z = ray.intersectObject(wheel)[0]?.point.z ?? 0; } const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: light, color: '#a4f5e8', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); g.position.set(x * WHEEL_SIZE, 0.02 + y * WHEEL_SIZE, z + 0.02); g.scale.setScalar(0.2); chamber.add(g); this.glows.push(g); }
  }
  /** Haverkamp's end of the control level, and the rest of it. Only one is shown. */ private readonly office: THREE.Group; private readonly hall: THREE.Object3D[];
  /** A steel cage on its way down. The shaft goes past it, not the other way round. */
  private cage(put: (to: THREE.Group, model: string, x?: number, y?: number, z?: number, s?: number, turn?: number) => THREE.Mesh | null): void {
    const to = this.sets.lift, steel = new THREE.MeshStandardMaterial({ color: '#59646d', metalness: 0.6, roughness: 0.5 }), dark = new THREE.MeshStandardMaterial({ color: '#262d33', metalness: 0.5, roughness: 0.7 }), orange = new THREE.MeshStandardMaterial({ color: '#d2692a', metalness: 0.2, roughness: 0.6 }), white = new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#ffeccc', emissiveIntensity: 3 }), W = 0.42, H = 0.82;
    const bar = (m: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, root: THREE.Object3D = to) => { const b = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.3), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; root.add(b); return b; };
    bar(dark, 0, -0.03, 0, W * 2 + 0.08, 0.05, W * 2 + 0.08); for (let i = 0; i < 9; i++) bar(steel, -W + 0.1 * i + 0.02, 0.004, 0, 0.055, 0.02, W * 2 - 0.04); bar(dark, 0, H, 0, W * 2 + 0.08, 0.05, W * 2 + 0.08);
    for (const x of [-W, W]) for (const z of [-W, W]) bar(steel, x, H / 2, z, 0.05, H, 0.05); for (const y of [0.12, 0.42]) { bar(orange, 0, y, -W, W * 2, 0.035, 0.03); for (const x of [-W, W]) bar(orange, x, y, 0, 0.03, 0.035, W * 2); }
    for (let i = 1; i < 14; i++) { const p = -W + (i * W * 2) / 14; bar(dark, p, H / 2, -W, 0.007, H, 0.007); for (const x of [-W, W]) bar(dark, x, H / 2, p, 0.007, H, 0.007); } for (let i = 1; i < 12; i++) { const y = (i * H) / 12; bar(dark, 0, y, -W, W * 2, 0.007, 0.007); for (const x of [-W, W]) bar(dark, x, y, 0, 0.007, 0.007, W * 2); }
    bar(white, 0, H - 0.034, 0, 0.34, 0.016, 0.09); bar(orange, -0.27, 0.08, -0.27, 0.2, 0.15, 0.16); bar(steel, -0.27, 0.165, -0.27, 0.21, 0.02, 0.17); bar(dark, W - 0.03, 0.44, 0.26, 0.03, 0.14, 0.09); bar(white, W - 0.05, 0.47, 0.26, 0.006, 0.03, 0.03);
    // rock on three sides, and a frame with two lamps at every level
    for (let i = 0; i < 6; i++) { const level = new THREE.Group(), y = i * TALL; for (let n = 0; n < 9; n++) { const a = Math.PI * (0.02 + (n / 8) * 0.96), far = 1.18 + ((n * 7 + i * 3) % 4) * 0.06, r = put(level, `rock_${1 + ((n + i) % 3)}`, Math.cos(a) * far, ((n * 5 + i) % 3) * 0.2 - 0.2, -Math.sin(a) * far, 1, n * 1.7 + i); if (r) { r.geometry.computeBoundingSphere(); r.scale.setScalar(0.52 / (r.geometry.boundingSphere?.radius || 1)); } }
      bar(steel, 0, 0, -0.72, 1.6, 0.05, 0.06, level); for (const x of [-0.72, 0.72]) { bar(steel, x, 0, 0, 0.06, 0.05, 1.5, level); bar(steel, x, TALL / 2, -0.72, 0.05, TALL, 0.05, level); bar(white, x * 0.72, 0.045, -0.68, 0.11, 0.035, 0.03, level); } level.position.y = y; this.passing.push(level); to.add(level); }
    const back = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 9, 24, 1, true), new THREE.MeshStandardMaterial({ color: '#1c1714', roughness: 1, side: THREE.BackSide })); to.add(back);
  }
  enter(): void { theatre.toStation(); theatre.film.use(this.scene, theatre.base.cam); theatre.base.limits = FREE; theatre.onFrame = this.beat; }
  /** Give the base its camera back. */
  exit(): void { if (theatre.onFrame === this.beat) theatre.onFrame = () => {}; this.key.dispose(); this.day.dispose(); theatre.base.limits = this.was.limits; theatre.base.to(this.was.aim, true); if (theatre.place === 'station') theatre.film.use(theatre.station.scene, theatre.base.cam); }
  look(where: Scene, a: Partial<Aim>, from?: Partial<Aim>, office = false): void {
    const cut = this.at !== where || (where === 'control' && this.office.visible !== office); if (cut && this.at) theatre.dip(); this.at = where; for (const [k, g] of Object.entries(this.sets)) g.visible = k === where; this.office.visible = office; for (const o of this.hall) o.visible = !office; this.keyTo = where === 'lift' ? 0.25 : where === 'chamber' ? 1.1 : 1.7; if (cut) this.key.intensity = this.keyTo; this.lamp.intensity = where === 'lift' ? 1.5 : 0;
    theatre.base.haste = settings.calm ? 14 : 1.3; if (cut) theatre.base.to({ ...a, ...(settings.calm ? {} : from) }, true); theatre.base.to(a);
  }
  /** The floor moves, and so does everything on it. */ shake(): void { this.shaking = 1; for (const p of this.people) p.nudge(); }
  strike(i: number): void { this.lit[i] = 1; }
  dim(): void { this.lit.fill(0); }
  /** The gate fills. */ open(): void { this.floodTo = 1; this.water.mesh.visible = true; this.water.stir.value = 1; }
  /** Dry again, for somebody who turns back a page. */ close(): void { this.dim(); this.floodTo = this.flood = 0; this.water.mesh.visible = false; }
  private tick(dt: number): void {
    this.t += dt; this.shaking = Math.max(0, this.shaking - dt * 0.36); const e = settings.calm ? 0 : this.shaking, on = this.sets.control.position; on.set(Math.sin(this.t * 47) * 0.006 * e, Math.sin(this.t * 61) * 0.005 * e, Math.sin(this.t * 53) * 0.005 * e);
    if (this.at === 'lift' && !settings.calm) { for (const g of this.passing) { g.position.y += dt * 1.15; if (g.position.y > TALL * 3) g.position.y -= TALL * 6; } this.lamp.intensity = 1.5 * (0.93 + 0.07 * Math.sin(this.t * 31) * Math.sin(this.t * 7)); }
    for (const p of this.people) p.tick(dt); this.water.tick(dt); this.flood += (this.floodTo - this.flood) * (1 - Math.exp(-dt * 0.9)); this.water.open.value = this.flood > 0.985 ? 1 : this.flood; this.day.intensity = this.flood * 20; const dim = 1 - e * 0.5 * (Math.sin(this.t * 23) > 0.2 ? 1 : 0); this.key.intensity += (this.keyTo * dim * (1 - this.flood * 0.45) - this.key.intensity) * (1 - Math.exp(-dt * 12)); this.cool.intensity = 0.7 * dim;
    this.glows.forEach((g, i) => { const to = this.lit[i] ? 0.95 + Math.sin(this.t * 3 + i) * 0.05 : 0.17 + Math.sin(this.t * 1.8 - i * 0.9) * 0.1, m = g.material; m.opacity += (to - m.opacity) * (1 - Math.exp(-dt * 7)); g.scale.setScalar(0.13 + m.opacity * 0.15); });
  }
  /** Where a cell is on the screen, in pixels. */
  where(i: number): [number, number] { const p = this.glows[i].getWorldPosition(new THREE.Vector3()).project(theatre.base.cam); return [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight]; }
}
/** Height of one level of the shaft. */
const TALL = 0.8;
function glow(): THREE.Texture { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.18, '#ffffffb0'); g.addColorStop(0.5, '#ffffff2b'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }

// ---- the opening ---------------------------------------------------------------------------------------------------
/** What each page looks at. The camera starts a little way off and comes nearer while you read. */
const SHOTS: { at: Scene; aim: Partial<Aim>; from?: Partial<Aim>; office?: boolean }[] = [
  { at: 'lift', aim: { x: 0, y: 0.38, z: 0, dist: 1.9, yaw: 0.3, pitch: 0.2 }, from: { dist: 3, pitch: 0.42, yaw: 0.05 } },
  { at: 'lift', aim: { x: 0.08, y: 0.34, z: 0, dist: 1.2, yaw: -0.2, pitch: 0.1 } },
  { at: 'control', aim: { x: 0, y: 0.22, z: 0, dist: 2, yaw: 0.16, pitch: 0.38 }, from: { dist: 2.9, pitch: 0.6, yaw: -0.15 } },
  { at: 'control', office: true, aim: { x: -0.06, y: 0.22, z: 0, dist: 1.35, yaw: -0.3, pitch: 0.26 }, from: { dist: 2.4, pitch: 0.6 } },
  { at: 'chamber', aim: { x: 0, y: 0.34, z: -0.1, dist: 2.7, yaw: 0.36, pitch: 0.25 }, from: { dist: 4.6, pitch: 0.7, yaw: -0.25 } },
  { at: 'chamber', aim: { x: 0.1, y: 0.33, z: 0, dist: 1.75, yaw: -0.3, pitch: 0.16 } },
  { at: 'chamber', aim: { x: 0.02, y: 0.4, z: -0.05, dist: 2.05, yaw: 0.26, pitch: 0.2 } },
  { at: 'chamber', aim: { x: 0, y: 0.42, z: -0.1, dist: 2.4, yaw: 0, pitch: 0.12 } },
  { at: 'chamber', aim: { x: 0.2, y: 0.36, z: -0.05, dist: 2.35, yaw: 0.45, pitch: 0.19 } },
];
/** How deep the lift is when a page opens, and when it has been read. */
const DEPTH: Record<number, [number, number]> = { 0: [664, 742], 1: [798, 861] };
/** Said while the player sends the address, one after each symbol. */
const AFTER = ['Every needle in the chamber moves at once.', 'Maud lifts one hand: wait for it to fade. Now the next.', '"That is where," says Maud. "Now when."', 'That one reaches your ribs before your ears.', 'The floodlights dim. Nobody has touched them.', '"And the last one is us," says Maud.', 'Silence. Then the gate plays all seven back.'];
/** The gate wants them in the order in which they are written. */
const WRONG = 'It sounds, and goes out again. They have to come in order.';
const NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'];

export function Prologue() {
  const [n, go] = useState(0), [struck, hit] = useState(0), [wrong, miss] = useState(0), [answered, answer] = useState(false), p = PROLOGUE[n], set3d = useRef<Opening | null>(null), timers = useRef<number[]>([]), box = useRef<HTMLDivElement>(null), end = () => set({ stage: 'game' }), last = n === PROLOGUE.length - 1;
  const later = (f: () => void, ms: number) => { timers.current.push(window.setTimeout(f, settings.calm ? Math.min(ms, 300) : ms)); };
  const signs = useMemo(() => { if (!playing()) begin('standard', false); const s = game(); return addressOf(s, s.worlds[s.flags.first_world]); }, []), beats = rhythm(signs);
  useEffect(() => { const e = (set3d.current = new Opening()); e.enter(); const place = () => (small() ? theatre.shift(0, 0.2) : theatre.shift(0, 0.115)); place(); addEventListener('resize', place); return () => { removeEventListener('resize', place); timers.current.forEach(clearTimeout); theatre.shift(0, 0); e.exit(); }; }, []);
  useEffect(() => {
    const e = set3d.current!, shot = SHOTS[n] ?? SHOTS[SHOTS.length - 1], far = small() ? (shot.at === 'chamber' ? 1.45 : 1.3) : 1; e.look(shot.at, { ...shot.aim, dist: shot.aim.dist! * far }, shot.from && { ...shot.from, dist: shot.from.dist! * far }, shot.office); sound.place('station'); e.maud.turn(p.speaker === 'maud' ? -0.35 : -2.6);
    const hum = (from: number): void => signs.forEach((g, i) => later(() => sound.strike(g, i), from + beats[i] * 1000)); if (n === 1) hum(900); if (n === 2) { later(() => e.shake(), 500); hum(500); } if (last) e.open();
  }, [n]);
  const turn = (to: number) => { sound.page(); timers.current.forEach(clearTimeout); timers.current = []; if (PROLOGUE[to].do === 'strike') { hit(0); miss(0); answer(false); } if (to < PROLOGUE.length - 1) set3d.current?.close(); go(to); }, next = () => (last ? end() : turn(n + 1));
  const strike = (i: number) => {
    if (answered) return; sound.strike(signs[i], i); const e = set3d.current!; const el = box.current?.children[i]; if (el instanceof HTMLElement) { el.classList.remove('rung'); void el.offsetWidth; el.classList.add('rung'); } if (i < struck) return; if (i > struck) { miss(wrong + 1); return; }
    e.strike(i); miss(0); hit(i + 1); if (i + 1 < signs.length) return;
    answer(true); later(() => e.dim(), 1500); signs.forEach((_, k) => later(() => e.strike(k), 2300 + beats[k] * 1000)); later(() => { sound.gate(signs); theatre.land.ring(1); }, 2300); later(() => e.open(), 4200); later(() => turn(n + 1), 6200); // it takes a breath, and says it back
  };
  useAloud(`page${n}`, [p.text], {}, n ? 0.7 : 1.4); const speaker = p.speaker === 'maud' && playing() ? byId(game(), 'maud') : undefined;
  return <div class={cx('t-tale', p.do === 'strike' && 'striking')}>
    <Button kind="quiet" hot="Escape" class="t-skip" onClick={end}>Skip the opening</Button>
    {DEPTH[n] && <Depth key={n} from={DEPTH[n][0]} to={DEPTH[n][1]} />}
    {p.do === 'strike' && <Bells stage={set3d} signs={signs} struck={struck} box={box} done={answered} strike={strike} />}
    <section class="t-page" key={n} aria-live="polite">
      {p.speaker && <span class="t-who">{p.speaker === 'griet' ? <Mask id="griet" size={104} /> : speaker && <Face of={speaker} size={104} />}</span>}
      <div class="t-words"><p class="story">{p.text}</p>{last && <Log />}
        {p.do === 'strike' && <div class="symbols wide t-sent" role="img" aria-label={`${struck} of ${signs.length} symbols sent`}>{[[0, 3, 'where'], [3, 6, 'when'], [6, 7, 'us']].map(([a, b, name]) => <span class="part" key={name}>{signs.slice(+a, +b).map((g, k) => { const i = +a + k; return <span key={i} class={cx('sym', i < struck && 'on', i === struck && 'now', i === 6 && 'own')}><Sign n={g} size={25} /></span>; })}<small>{name}</small></span>)}</div>}
        <div class="t-foot">{p.do === 'strike' ? <p class="t-after" key={`${struck}:${wrong}`}>{wrong ? WRONG : struck ? AFTER[struck - 1] : 'Touch the seven lights in order, or press 1 to 7.'}</p> : <Button kind="gold" hot="Enter" onClick={next}>{p.button ?? 'Go on'}</Button>}
          {n > 0 && !answered && <Button kind="quiet" icon="back" label="The page before" onClick={() => turn(n - 1)} />}<Aloud lines={[p.text]} /><span class="t-leafs" role="img" aria-label={`Page ${n + 1} of ${PROLOGUE.length}`}>{PROLOGUE.map((_, i) => <i key={i} class={cx(i === n && 'on', i < n && 'past')} />)}</span></div></div>
    </section>
  </div>;
}
/** Seven lights on the gate, each with its symbol. The buttons stay where the lights are, whatever the camera does. */
function Bells({ stage, signs, struck, box, done, strike }: { stage: { current: Opening | null }; signs: number[]; struck: number; box: { current: HTMLDivElement | null }; done: boolean; strike: (i: number) => void }): ComponentChildren {
  useEffect(() => { let id = 0; const f = () => { const e = stage.current, b = box.current; if (e && b) signs.forEach((_, i) => { const [x, y] = e.where(i); (b.children[i] as HTMLElement).style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; }); id = requestAnimationFrame(f); }; f(); return () => cancelAnimationFrame(id); }, []);
  return <div class={cx('t-bells', done && 'done')} ref={box} role="group" aria-label="Seven lights on the gate">{signs.map((g, i) => <button type="button" key={i} class={cx(i < struck && 'struck', i === struck && 'next')} data-hot={`${i + 1}`} aria-label={`Send the ${NTH[i]} symbol: ${signName(g)}`} onClick={() => strike(i)}><i /><Sign n={g} size={26} /><b>{i + 1}</b></button>)}</div>;
}
/** The last thing your predecessor wrote, and the first thing you do. */
function Log() { const line = playing() ? game().log[0]?.text ?? '' : ''; return <div class="t-logpaper" aria-label={`The log says: ${line}`}><b>Director's log</b>{['Nothing.', 'Nothing.', 'It moved.'].map((t, i) => <p key={i} aria-hidden="true">{t}</p>)}<p class="ours"><span>{line}</span></p></div>; }
/** The counter in the lift. */
function Depth({ from, to }: { from: number; to: number }) { const [m, go] = useState(settings.calm ? to : from); useEffect(() => { if (settings.calm) return; const t = setInterval(() => go(k => { if (k + 1 >= to) clearInterval(t); return Math.min(to, k + 1); }), 170); return () => clearInterval(t); }, []); return <div class="t-depth" role="img" aria-label="The depth counter is running"><small>Depth</small><b>{m}</b><i>m</i></div>; }
