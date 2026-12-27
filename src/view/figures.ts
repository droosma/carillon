// Everybody who stands in a landscape or in a room. People are put together from a suit and a head that share one skeleton, and coloured in
// from their look; creatures and machines have skeletons of their own. All of them are 1 high here and get scaled to where they stand.
import * as THREE from 'three';
import { GRIET } from '../core/people.ts';
import type { Crew, FoeId, MinorId, PowerId } from '../core/types.ts';
import type { Floor } from './floor.ts';
import { Actor, type Act } from './actor.ts';
import { Beast } from './beast.ts';
import { geometry, has, variants } from './models.ts';
import { move } from './moves.ts';
import { leavingCopy, surfaceMaterial } from './surface.ts';

/** How tall a person is on a world, and in a room of the station. */
export const ON_WORLD = 0.122, IN_ROOM = 0.36;
/** The height in metres that counts as 1. */
export const METRES = 1.8;
/** Half the room a person takes up from shoulder to shoulder, for somebody of height 1. */
export const SHOULDER = 0.255;

// ---- who looks like what ------------------------------------------------------------------------------------------------------
const FOE: Record<FoeId, string[]> = {
  bailiffs: ['foe_bailiff_1', 'foe_bailiff_2'],
  removal_men: ['foe_removal'],
  serjeant: ['foe_serjeant', 'foe_bailiff_1', 'foe_bailiff_2'],
  night_guard: ['foe_guard'],
  jack: ['foe_jack'],
  jack_shift: ['foe_jack'],
  salvors: ['foe_salvor', 'foe_salvor_2'],
  house_crabs: ['foe_crab'],
  glass_wasps: ['foe_wasp'],
  grazer_bull: ['foe_grazer'],
  lamp_eaters: ['foe_eater'],
  door_wardens: ['foe_warden'],
};
const FOLK: Record<PowerId | MinorId, string[]> = {
  escheat: ['foe_bailiff_1', 'foe_bailiff_2'],
  longtow: ['folk_longtow'],
  colloquy: ['folk_colloquy'],
  stillwright: ['folk_stillwright'],
  quittance: ['folk_quittance'],
  wake: ['folk_wake', 'folk_wake_2'],
  moths: ['folk_moth'],
  moss: ['folk_moss'],
  saltmothers: ['folk_saltmother'],
  anvil: ['folk_smith'],
  garrison: ['folk_soldier'],
  shepherds: ['folk_shepherd'],
  handfast: ['folk_handfast'],
};
/** People with a name who are not in the crew. */
const ALONE: Record<string, string[]> = { griet: ['suit_griet'], amerce: ['foe_amerce'], docket: ['foe_docket'] };
/** Model names for whoever a scene or a fight is about. */
export const modelsFor = (face: string): string[] => (FOE[face as FoeId] ?? FOLK[face as PowerId] ?? ALONE[face] ?? []).filter(has);

/** One number for a name, always the same. */
const luck = (s: string): number => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);
const SKINS = ['#e6b899', '#d9a27c', '#c68a63', '#a8714a', '#7a4e34', '#5a3a28', '#ecc3a2'];
const HAIRS = ['#2a211c', '#1c1512', '#4a3524', '#7a5a3a', '#8a7a6a', '#a9a49a'];
const EYES = ['#5a3a22', '#3f2a1a', '#6b4a2a', '#4a7a96', '#5d7a4c', '#6f7f86', '#7a5a2e'];
const RED = '#b8392f';

// ---- putting them together ------------------------------------------------------------------------------------------------------
/** What people can take in their hands. */
const TOOLS = ['sidearm', 'scanner', 'medkit', 'welder', 'charge', 'emitter'] as const;
const coats = new Map<string, THREE.Material>();
const metal = surfaceMaterial({ wind: 0, figure: true, scale: 2.4 });
/** Colours for the parts of a model that take the colours of the wearer: 1 skin, 2 hair, 3 coat, 4 trim, 5 warnings, 6 eyes, 7 trousers. */
type Slots = Partial<Record<1 | 2 | 3 | 4 | 5 | 6 | 7, THREE.ColorRepresentation>>;

/** The skeleton of a figure. A creature's is used exactly like that of a person. */
export const actorIn = (g: THREE.Object3D): Actor => g.userData.actor as Actor;

/** Put somebody together from models that share one skeleton. */
export function actorOf(names: string[], slots: Slots, id: string): THREE.Group {
  const key = `${names.join('+')} ${JSON.stringify(slots)} ${id}`;
  let mat = coats.get(key);
  if (!mat) coats.set(key, (mat = surfaceMaterial({ wind: 0, figure: true, person: true, scale: 2.4, slots })));
  const { rest, base } = geometry(names[0]).userData as { rest: number[]; base: string }, sex = base === 'female' ? 'f' : 'm';
  const a = new Actor(rest, names.map(n => ({ geometry: geometry(n), material: mat })), (mat.userData as { uAct: Act }).uAct, luck(id));
  for (const tool of TOOLS) { const n = `tool_${tool}_${sex}`; if (has(n)) a.equip(tool, geometry(n), mat); }
  a.root.scale.setScalar(1 / METRES); a.play('idle'); a.tick(0.001);
  const g = new THREE.Group(); g.add(a.root); g.userData.actor = a; return g;
}
/** Creatures and machines. A detail of Custodians moves as one: they all count the same seconds. */
function beastOf(name: string, id: string): THREE.Group {
  const b = new Beast(geometry(name), name === 'foe_jack' ? 1 : luck(id));
  for (const tool of TOOLS) { const n = `tool_${tool}_m`; if (has(n)) b.equip(tool, geometry(n), metal); }
  b.root.scale.setScalar(1 / METRES); b.tick(0.001);
  const g = new THREE.Group(); g.add(b.root); g.userData.actor = b; return g;
}

export type Someone = Pick<Crew, 'id' | 'role' | 'look'> & { they?: Crew['they'] };
/** Which suit and which head somebody has. People with a name have their own; everybody else gets one of the general ones. */
function parts(c: Someone): string[] {
  const n = luck(c.id), woman = c.they === 'she' || (c.they !== 'he' && n % 2 === 0), s = woman ? 'f' : 'm', faces = variants(`face_${s}`);
  const suit = [`suit_${c.id}`, `suit_${c.role}_${s}`].find(has) ?? `suit_${s}`, own = `face_${c.id}`;
  return [suit, has(own) ? own : faces[(Math.max(0, c.look.style) + Math.floor(c.look.head * 97)) % faces.length]];
}
const duller = (c: THREE.ColorRepresentation): THREE.Color => new THREE.Color(c).lerp(new THREE.Color('#31373c'), 0.66);

/** A crew member, one unit tall, feet at the origin, facing +z. */
export function person(c: Someone): THREE.Group {
  if (has(`crew_${c.id}`)) return beastOf(`crew_${c.id}`, c.id);
  const l = c.look;
  return actorOf(parts(c), { 1: l.skin, 2: l.hair, 3: l.coat, 4: l.trim, 5: RED, 6: EYES[luck(c.id + l.skin) % EYES.length], 7: duller(l.coat) }, c.id);
}
/** Anybody else, by the name of a model. The ones with the bones of a person move like people, the others in their own way. */
export function creature(name: string, id = name): THREE.Group {
  if (name === 'suit_griet') return person(GRIET);
  const own = geometry(name).userData as { base?: string; look?: Record<string, string> };
  if (own.base === 'beast') return beastOf(name, id);
  const n = luck(id), slots = { 1: SKINS[n % SKINS.length], 2: HAIRS[(n >> 2) % HAIRS.length], 3: '#6f7478', 4: '#c9c6bc', 6: EYES[n % EYES.length], 7: '#4b5055' };
  return actorOf([name], { ...slots, ...own.look }, id);
}
/** Half the room a creature takes up, as a share of the height of a person; people need about a quarter. For whoever decides where everybody stands. */
export function roomOf(name: string): number {
  const { look } = geometry(name).userData as { look?: Record<string, string> };
  return look?.room ? +look.room / METRES : 0.255;
}

// ---- on the stage ------------------------------------------------------------------------------------------------------------------
/** What goes with a movement. */
const IN_HAND: Record<string, string> = { aim: 'sidearm', crouch: 'sidearm', cast: 'emitter', fix: 'welder' };
/** Beyond this many metres somebody jogs. */
const FAR = 6;

/** Leaving, from 0 (all there) to 1 (gone), after so many seconds: a second to walk through or fade. */
export const gone = (seconds: number): number => Math.min(1, Math.max(0, seconds));
/** A gate to leave by: a point in the water, and the way they walk through it. */
export interface Door { at: THREE.Vector3; way: THREE.Vector3 }
/** The water of the gate, and the way into it. */
export const doorOf = (floor: Floor): Door => ({ at: floor.spot(0, 0), way: new THREE.Vector3(-Math.sin(floor.facing), 0, -Math.cos(floor.facing)) });
/** What a part of somebody wore before they began to leave, and what it wears now. */
interface Worn { mesh: THREE.Mesh; was: THREE.Material; now: THREE.MeshStandardMaterial; shadow: boolean }

/** The part of a walk that goes into speeding up, and into slowing down. */
const SOFT = 0.16;

/** Walk into the water, and one step beyond it, so that all of them is through: more of a step for the bigger ones. */
export function through(p: Piece, door: Door, room: number, o: { wait?: number; face?: number; then?: () => void } = {}): void {
  p.walk(door.at.clone().addScaledVector(door.way, p.size * (0.2 + 2 * room)), o); p.leave(door);
}
/** Look somebody in the face, and turn that way. */
export function faceTo(p: Piece, from: THREE.Vector3, to: THREE.Vector3): number {
  const way = Math.atan2(to.x - from.x, to.z - from.z);
  p.look(new THREE.Vector3(to.x, to.y + p.size * 0.9, to.z)); p.turn(way); return way;
}
/** Turn away from a point, walk so far, and fade. Whoever is lying down fades where they are. */
export function away(p: Piece, from: THREE.Vector3, far: number, floor: Floor): void {
  if (!p.down) {
    const way = p.root.position.clone().sub(from).setY(0).normalize(), to = p.root.position.clone().addScaledVector(way, far);
    to.y = floor.height(to.x, to.z); p.look(null); p.walk(to, { face: Math.atan2(way.x, way.z) });
  }
  p.leave();
}

/** Somebody standing somewhere: they walk, turn, nod, get hurt and fall. */
export class Piece {
  readonly root = new THREE.Group();
  readonly id: string;
  readonly size: number;
  readonly actor: Actor;
  /** What this one does when nothing else is going on. */
  rest = 'idle';
  /** Lying down. */
  down = false;
  private readonly body: THREE.Group;
  /** A walk: from where to where, how much of it is done, how long it takes, and what comes next. */
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private done = 1;
  private wait = 0;
  private long = 0.5;
  private then: (() => void) | null = null;
  private face = 0;
  /** This stretch carries on from the one before, or goes on into the next. */
  private going = false;
  private onward = false;
  /** Metres of the whole way, of which this stretch may be a part. */
  private far = 0;
  /** Seconds left of what they are busy with. */
  private left = 0;
  /** Seconds they have been going, the water they go through if any, and their own copies of what they wear. */
  private since = 0;
  private leaving = false;
  private door: THREE.Vector4 | null = null;
  /** Whose arrival at the water starts the count. */
  private lead: Piece = this;
  private worn: Worn[] = [];

  constructor(id: string, body: THREE.Group, size: number) {
    this.id = id; this.size = size; this.body = body; this.actor = actorIn(body);
    this.root.add(body); body.scale.setScalar(size);
  }
  get resting(): boolean { return this.done >= 1; }
  /** Seconds until they are where they are going. */
  get due(): number { return this.resting ? 0 : Math.max(0, this.wait) + (1 - this.done) * this.long; }

  put(p: THREE.Vector3, face: number): this {
    for (const v of [this.root.position, this.from, this.to]) v.copy(p);
    this.done = 1; this.face = this.root.rotation.y = face; return this;
  }
  /** Go there, in the time that walking takes. */
  walk(p: THREE.Vector3, o: { wait?: number; face?: number; then?: () => void; part?: { going: boolean; onward: boolean; far: number; pace?: number } } = {}): void {
    this.from.copy(this.root.position); this.to.copy(p); this.then = o.then ?? null; if (o.face !== undefined) this.face = o.face;
    this.going = o.part?.going ?? false; this.onward = o.part?.onward ?? false;
    if (this.from.distanceTo(p) < 0.002) { this.then?.(); return; }
    this.far = o.part?.far ?? this.metres;
    const forced = o.part?.pace, pace = this.far > FAR ? 3.2 : 1.55;
    this.done = 0; this.wait = o.wait ?? 0; this.long = forced ? this.metres / forced : o.part ? this.metres / pace / this.share + (+!this.going + +!this.onward) * 0.125 : this.metres / pace + 0.25;
  }
  /** Through these points in turn, without stopping in between. `seconds`: how long the whole way takes, when it is not at their own pace. */
  follow(way: THREE.Vector3[], then?: () => void, seconds?: number): void {
    const points = way.filter((p, i) => p.distanceTo(i ? way[i - 1] : this.root.position) >= 0.002);
    if (!points.length) { then?.(); return; }
    const far = (points.reduce((n, p, i) => n + p.distanceTo(i ? points[i - 1] : this.root.position), 0) / this.size) * METRES;
    const leg = (i: number): void => {
      const onward = i < points.length - 1;
      this.walk(points[i], { then: onward ? () => leg(i + 1) : then, part: { going: i > 0, onward, far, pace: seconds ? far / seconds : undefined } });
    };
    leg(0);
  }
  private get metres(): number { return (this.from.distanceTo(this.to) / this.size) * METRES; }
  turn(face: number): void { this.face = face; }
  /** Fall over, or get up. */
  fall(down: boolean): void {
    if (down === this.down) return;
    const a = this.actor; this.down = down; a.eyes = down ? 1 : null;
    if (down) a.play('die', { fade: 0.15 }); else a.play('get_up', { fade: 0.35, then: () => a.play(this.rest, { fade: 0.4 }) });
  }
  /** That hurt, or went wrong. */
  nudge(): void { this.actor.over(luck(this.id) % 2 ? 'hit_chest' : 'hit_head', { fade: 0.08 }); }
  /** That went well. */
  jump(): void { this.actor.over('yes', { fade: 0.25 }); }
  /** How somebody goes. Through a door they end at the surface of its water, part by part. Without one they fade. */
  leave(door?: Door, lead: Piece = this): void {
    if (this.leaving) return;
    this.leaving = true; this.lead = lead;
    if (door) { const n = door.way.clone().setY(0).normalize(); this.door = new THREE.Vector4(n.x, n.y, n.z, n.dot(door.at)); }
    const copies = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    this.body.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      const was = o.material as THREE.MeshStandardMaterial;
      let now = copies.get(was);
      if (!now) { copies.set(was, (now = leavingCopy(was))); if (this.door) (now.userData.uLeave.value as THREE.Vector4).copy(this.door); }
      this.worn.push({ mesh: o, was, now, shadow: o.castShadow }); o.material = now;
    });
  }
  /** Give back what was shared with others, once they are off the stage. */
  release(): void {
    for (const w of this.worn) { w.mesh.material = w.was; w.mesh.castShadow = w.shadow; w.now.dispose(); }
    this.worn = [];
  }
  /** Look at something, or at nothing in particular. */
  look(p: THREE.Vector3 | null): void { this.actor.look = p; }
  /** Say something: the mouth moves, and the hands too. */
  talk(on: boolean): void {
    const a = this.actor; if (a.talking === on) return;
    a.talking = on; if (!this.down && this.resting) a.play(on ? 'talk' : this.rest, { fade: 0.45 });
  }
  /** Do something from now on: `fix`, `aim`, `arms`, `use`. Without a name: back to standing around. */
  act(name = this.rest, fade = 0.35): void {
    this.rest = name; this.actor.hold(IN_HAND[name] ?? '');
    if (!this.down && this.resting) this.actor.play(name, { fade });
  }
  /** Do something for so many seconds, with a tool in hand if it needs one, and then go back to standing around. */
  busy(name: string, seconds: number, tool?: string): void {
    const back = this.rest === 'aim' ? 'aim' : 'idle';
    this.act(name, 0.3); if (tool !== undefined) this.actor.hold(tool);
    this.rest = back; this.left = seconds;
  }
  /** Once, over whatever goes on: `shoot`, `throw`, `yes`. */
  once(name: string): void { this.actor.over(name, { fade: 0.12 }); }

  tick(dt: number): void {
    const a = this.actor, { body } = this;
    if (this.left > 0 && (this.left -= dt) <= 0) this.act(this.rest, 0.4);
    if (this.wait > 0) this.wait -= dt;
    else if (this.done < 1) {
      const reached = this.done + dt / this.long, long = this.long;
      if ((this.done = Math.min(1, reached)) >= 1) {
        const next = this.then, onward = this.onward; this.then = null; this.root.position.copy(this.to);
        if (!this.down && !onward) a.play(a.talking ? 'talk' : this.rest, { fade: 0.3 });
        next?.();
        if (onward && this.done === 0) this.done = Math.min(0.99, ((reached - 1) * long) / this.long); // what was left of this frame
      }
    }
    this.stride(dt, a);
    if (this.leaving) this.vanish(dt);
    if (body.visible) a.tick(dt);
  }
  /** Somebody who walks through water begins to count when they have arrived; by then there is nothing left of them to see. */
  private vanish(dt: number): void {
    if (!this.door || this.lead.resting) this.since += dt;
    const share = gone(this.since), d = this.door, p = this.lead.root.position, through = !!d && d.x * p.x + d.y * p.y + d.z * p.z > d.w;
    this.body.visible = share < 1;
    for (const w of this.worn) { w.now.userData.uFade.value = share; w.mesh.castShadow = w.shadow && share <= 0.5 && !through; }
  }
  /** How much of the time of a stretch counts, once speeding up and slowing down are taken off. */
  private get share(): number { return 1 - ((this.going ? 0 : SOFT) + (this.onward ? 0 : SOFT)) / 2; }
  /** One step of a walk: speed up, keep the pace, slow down; the feet keep time with the ground. */
  private stride(dt: number, a: Actor): void {
    const { position } = this.root;
    if (this.done >= 1) { position.copy(this.to); this.steer(dt, this.face); return; }
    if (this.wait > 0) return;
    const k = this.done, up = this.going ? 0 : SOFT, off = this.onward ? 0 : SOFT, before = position.clone();
    const way = k < up ? (k * k) / (2 * up) : k > 1 - off ? this.share - ((1 - k) * (1 - k)) / (2 * off) : k - up / 2;
    position.lerpVectors(this.from, this.to, Math.min(1, way / this.share));
    const speed = ((before.distanceTo(position) / this.size) * METRES) / Math.max(dt, 1e-4), gait = this.far > FAR ? 'jog' : 'walk';
    if (a.doing !== gait) a.play(gait, { fade: 0.22 });
    a.pace(Math.max(0.35, Math.min(2.2, speed / Math.max(0.2, move(gait).speed))));
    this.steer(dt, Math.atan2(this.to.x - this.from.x, this.to.z - this.from.z), 9);
  }
  private steer(dt: number, to: number, quick = 6): void {
    const r = this.root.rotation, d = Math.atan2(Math.sin(to - r.y), Math.cos(to - r.y));
    r.y += d * (1 - Math.exp(-dt * quick));
  }
}
