// The people in front of a gate: our own, and whoever they have run into. Where everybody stands, who looks at whom, and from where the
// player sees it best. What they do when something happens is in deeds.ts.
import * as THREE from 'three';
import { Deeds, type Cast, type Noise } from './deeds.ts';
import { Effects } from './effects.ts';
import { creature, modelsFor, person, Piece, roomOf, type Door, type Someone } from './figures.ts';
import type { Floor, Spot } from './floor.ts';

/** Half the room a person takes up from shoulder to shoulder, for somebody of height 1. */
const SHOULDER = 0.255;
/** Where somebody has a place, and half the room they take up. */
interface Taken { at: THREE.Vector3; room: number }
/** Nobody stands further to the side than this, as an angle from the middle of the picture. */
const FRAME = 0.4;
/** How high the camera looks, and how far from the gate the middle of the stage is, in the same measure. */
const HEART = 0.61, STAGE = 1.64;
/** The camera's choices: how steep, and how far to one side. */
const STEEP = [0.25, 0.34, 0.46, 0.6, 0.76, 0.92], SHALLOW = [0.06, 0.12, 0.2, 0.3], TURNS = [0.22, -0.22, 0.5, -0.5, 0.8, -0.8, 1.15, -1.15];

const between = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

export class Company implements Cast {
  readonly root = new THREE.Group();
  readonly effects = new Effects();
  readonly floor: Floor;
  /** The camera stays low here, because there is something in the sky worth seeing. */
  low = false;
  armed = false;
  onNoise: (what: Noise) => void = () => {};
  private readonly deeds: Deeds;
  private readonly team = new Map<string, Piece>();
  private others: Piece[] = [];
  /** People who are on their way out. */
  private going: Piece[] = [];
  /** Who the others are, in one word. */
  private about = '';
  private readonly places = new Map<Piece, Taken>();
  /** Where the player looks from, once that is known. */
  private eye: THREE.Vector3 | null = null;
  /** The angle that was chosen for this place. Everything in the way was taken away for it, so it stays. */
  private angle: { yaw: number; pitch: number } | null = null;

  constructor(floor: Floor) {
    this.floor = floor; this.effects.gain = floor.gain; this.deeds = new Deeds(this);
    this.root.add(this.effects.mesh); floor.scene.add(this.root);
  }

  ours(): Piece[] { return [...this.team.values()].filter(p => !p.down); }
  theirs(): Piece[] { return this.others.filter(p => !p.down); }
  private everybody(): Piece[] { return [...this.team.values(), ...this.others]; }

  // ---- where they stand --------------------------------------------------------------------------------------------------
  /** The middle of the stage, for the camera. */
  centre(): THREE.Vector3 { return this.floor.ready ? this.floor.spot(0.08 * this.floor.size, STAGE * this.floor.size) : new THREE.Vector3(); }
  /** Where somebody of the team stands. */
  whereIs(id: string): THREE.Vector3 | null { return this.team.get(id)?.root.position ?? null; }

  /** A place to stand near a point: level with the gate, not in a crack and not on a rock, and clear of everybody who has a place already, also from where the player looks. The nearest one that will do. */
  private stand([side, out]: Spot, others: Iterable<Taken> = [], room = SHOULDER): THREE.Vector3 {
    const { floor } = this, { size } = floor, u = size / 0.122, top = floor.tops(), level = floor.spot(0, 1.3 * size).y, seen = this.seen(others, room);
    let best = floor.spot(side, out), least = Infinity;
    for (let k = 0; k < 40; k++) {
      const r = k ? 0.022 + 0.0042 * k : 0, a = k * 2.4, p = floor.spot(side + Math.cos(a) * r * u, Math.max(0.8 * size, out + Math.sin(a) * r * u));
      const h = top(p.x, p.z), foot = 0.16 * size, rough = Math.max(...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => Math.abs(top(p.x + x * foot, p.z + z * foot) - h))) / u;
      const slope = Math.abs(p.y - level) / u, buried = Math.abs(h - p.y) > 0.03 * u ? 1.5 : 0; // under something, or over a hole
      const price = r * 2 + Math.max(0, slope - 0.035) * 14 + Math.max(0, rough - 0.02) * 9 + buried + seen(p);
      if (price < least) { least = price; best = p; }
      if (price < 0.02) break;
    }
    best.y = Math.max(best.y, floor.height(best.x, best.z)); return best;
  }
  /** How bad a place is for the picture: outside the frame, or in front of or behind somebody else. */
  private seen(others: Iterable<Taken>, room: number): (p: THREE.Vector3) => number {
    const { eye } = this, { size } = this.floor, u = size / 0.122;
    const bearing = (p: THREE.Vector3): number => (eye ? Math.atan2(p.x - eye.x, p.z - eye.z) : 0), far = (p: THREE.Vector3): number => (eye ? Math.hypot(p.x - eye.x, p.z - eye.z) : 0);
    const taken = [...others].map(o => ({ at: o.at, way: bearing(o.at), far: far(o.at), wide: (o.room + room) * size })), ahead = bearing(this.centre());
    return p => {
      const way = bearing(p), away = far(p); let price = eye ? Math.max(0, between(way, ahead) - FRAME) * 6 : 0;
      for (const o of taken) {
        if (eye) price += (Math.max(0, o.wide - between(way, o.way) * Math.min(away, o.far)) / u) * 7; // side by side, as the camera sees it
        price += (Math.max(0, o.wide * 1.2 - Math.hypot(p.x - o.at.x, p.z - o.at.z)) / u) * 20;
      }
      return price;
    };
  }

  // ---- where the player looks from ----------------------------------------------------------------------------------------
  /** The best place for a camera: a little to one side and not too high, unless something is in the way. */
  view(dist: number): { yaw: number; pitch: number } {
    const { floor, low } = this, base = floor.facing; let best = { yaw: base + 0.22, pitch: low ? 0.12 : 0.34 };
    if (!floor.ready) return best;
    if (this.angle) { this.watchFrom(this.angle.yaw, this.angle.pitch, dist); return this.angle; }
    const top = floor.tops(), show = this.worthSeeing(), p = new THREE.Vector3(), eye = new THREE.Vector3(); let least = Infinity;
    for (const pitch of low ? SHALLOW : STEEP) for (const turn of TURNS) {
      this.behind(base + turn, pitch, dist, eye); let hidden = 0;
      for (const { at, worth } of show) for (let k = 1; k <= 26; k++) if (p.lerpVectors(at, eye, k / 26), top(p.x, p.z) > p.y - 0.004) { hidden += worth; break; }
      const price = hidden * 0.8 + (pitch - (low ? SHALLOW : STEEP)[0]) * 2.4 + (Math.abs(turn) - 0.22) * 0.8 + (turn < 0 ? 0.1 : 0);
      if (price < least) { least = price; best = { yaw: base + turn, pitch }; }
    }
    this.watchFrom(best.yaw, best.pitch, dist); return best;
  }
  /** From now on the player looks from there, so nobody should stand in front of anybody else. */
  watchFrom(yaw: number, pitch: number, dist: number): void { this.eye = this.behind(yaw, pitch, dist, this.eye ?? new THREE.Vector3()); }
  private behind(yaw: number, pitch: number, dist: number, out: THREE.Vector3): THREE.Vector3 {
    const c = this.centre(), flat = Math.cos(pitch) * dist;
    return out.set(c.x + Math.sin(yaw) * flat, c.y + HEART * this.floor.size + Math.sin(pitch) * dist, c.z + Math.cos(yaw) * flat);
  }
  /** What has to be in sight, and how much it matters: faces most, then the gate, then bodies, and feet hardly at all. */
  private worthSeeing(): { at: THREE.Vector3; worth: number }[] {
    const { floor } = this, lift = (v: THREE.Vector3, y: number): THREE.Vector3 => { const w = v.clone(); w.y += y * floor.size; return w; };
    const people = [...floor.ours.slice(0, 3), ...floor.theirs.slice(0, 3)].map(s => this.stand(s));
    return [...people.map(at => ({ at: lift(at, 0.86), worth: 1 })), ...people.map(at => ({ at: lift(at, 0.45), worth: 0.55 })), ...people.map(at => ({ at: lift(at, 0.2), worth: 0.2 })), { at: lift(floor.spot(0, 0.25 * floor.size), 1.64), worth: 1.2 }];
  }
  /** Nothing may grow where people are going to stand, or between them and whoever is watching. */
  private makeRoom(): void {
    const { floor } = this, turn = this.view(0.86).yaw - floor.facing;
    const aisle = [0.36, 0.5, 0.64, 0.8, 0.98, 1.16].map((d, i) => ({ at: floor.spot(Math.sin(turn) * d, 0.2 + Math.cos(turn) * d), r: 0.15 + i * 0.035 }));
    const places = [...floor.ours, ...floor.theirs].map(([side, out]) => floor.spot(side, out)), room = [...places.map(at => ({ at, r: 0.055 })), ...aisle];
    floor.clear(room); this.angle = this.view(0.86); // now that the plants are gone: this is how the player will see them
    // and whatever still sticks up into the line between a face and the player goes as well
    const sight = places.flatMap(p => [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9].map(t => { const at = p.clone().lerp(this.eye!, t); return { at, r: 0.035, above: at.y + 0.12 * floor.size * (1 - t) }; }));
    floor.clear([...room, ...sight]);
  }

  // ---- who is there ------------------------------------------------------------------------------------------------------------
  private last: { in: number; then: () => void } | null = null;
  /** The team steps out of the water one by one. `calm` puts them there at once. */
  enter(team: Someone[], calm = false, through?: () => void): void {
    this.clear(); const { floor } = this; if (!floor.ready) return;
    if (through && !calm) this.last = { in: 0.4 + (team.length - 1) * 0.55 + 0.7, then: through };
    if (!floor.invaded) this.makeRoom();
    const facing = floor.facing + (floor.invaded ? Math.PI : 0.7); if (!calm) floor.stir();
    team.forEach((c, i) => {
      const p = this.add(new Piece(c.id, person(c), floor.size), floor.ours[i % floor.ours.length]), to = this.places.get(p)!.at; this.team.set(c.id, p);
      if (calm) p.put(to, facing);
      else { p.put(floor.spot(0, 0.02), floor.facing); p.walk(to, { wait: 0.4 + i * 0.55, face: facing }); }
    });
    this.watch();
  }
  private add(p: Piece, spot: Spot, room = SHOULDER): Piece { this.places.set(p, { at: this.stand(spot, this.places.values(), room), room }); this.root.add(p.root); return p; }

  /** Who is in front of them: a face from a scene, or an enemy with so many left. Nobody when empty. */
  meet(who: string, count = 1): void {
    const { floor } = this; if (!floor.ready) return;
    const models = modelsFor(who), n = models.length ? Math.max(1, Math.min(floor.theirs.length, count)) : 0;
    if (who !== this.about) { this.dismiss(); this.about = who; }
    if (floor.invaded && n > this.others.length) { floor.door(true); floor.stir(); }
    while (this.theirs().length < n && this.others.length < floor.theirs.length) this.arrive(who, models[this.others.length % models.length]);
    for (const p of this.theirs().slice(n)) p.fall(true);
    if (this.armed) for (const p of this.theirs()) p.act('aim');
    this.watch();
  }
  /** One more of them. */
  private arrive(who: string, model: string): void {
    const { floor } = this, i = this.others.length, spot = floor.theirs[i], p = this.add(new Piece(`${who}${i}`, creature(model, `${who}${i}`), floor.size), spot, roomOf(model)), to = this.places.get(p)!.at;
    const from = floor.invaded ? floor.spot(0, 0.02) : floor.spot(spot[0] + 0.22, spot[1] + 0.05), face = floor.facing + (floor.invaded ? 0 : -0.9);
    p.put(from, face); p.walk(to, { wait: floor.invaded ? 0.2 + i * 0.5 : i * 0.12, face }); this.others.push(p);
  }
  /** Those who were there turn away from our people, walk a little and fade. Whoever is lying down fades where they are. */
  private dismiss(): void {
    this.floor.door(false);
    const { floor } = this, team = [...this.team.values()];
    const from = team.length ? team.reduce((sum, p) => sum.add(p.root.position), new THREE.Vector3()).divideScalar(team.length) : this.centre();
    for (const p of this.others) {
      if (!p.down) {
        const way = p.root.position.clone().sub(from).setY(0).normalize(), to = p.root.position.clone().addScaledVector(way, 0.6 * floor.size);
        to.y = floor.height(to.x, to.z); p.look(null); p.walk(to, { face: Math.atan2(way.x, way.z) });
      }
      p.leave(); this.going.push(p); this.places.delete(p);
    }
    this.others = [];
  }
  /** The water of the gate, and the way into it. */
  private door(): Door { const { floor } = this; return { at: floor.spot(0, 0), way: new THREE.Vector3(-Math.sin(floor.facing), 0, -Math.cos(floor.facing)) }; }
  /** Walk into the water, and one step beyond it, so that all of them is through: more of a step for the bigger ones. */
  private through(p: Piece, door: Door, o: { wait?: number; face?: number } = {}): void {
    const step = this.floor.size * (0.2 + 2 * (this.places.get(p)?.room ?? SHOULDER));
    p.walk(door.at.clone().addScaledVector(door.way, step), o); p.leave(door);
  }
  /** Guards in two lines, from the gate towards whoever is watching, face to face. */
  parade(who: string, n: number): void {
    this.enter([], true); const { floor } = this, models = modelsFor(who); if (!models.length) return;
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1, row = Math.floor(i / 2), p = new Piece(`${who}${i}`, creature(models[i % models.length], `${who}${i}`), floor.size);
      p.put(floor.spot(side * (0.15 + row * 0.012), 0.14 + row * 0.115), floor.facing - side * 1.25); this.root.add(p.root); this.others.push(p);
    }
  }
  /** The air leaves the room, and takes everybody with it who has no business here. */
  sweep(): void {
    const { floor, effects } = this, door = this.door(), at = floor.spot(0, 2 * floor.size); floor.stir(1); floor.door(false);
    effects.flash(at, '#e8fbff', 9 * floor.size, 0.9); for (let k = 0; k < 3; k++) effects.ring(at, '#d8f4ff', 5 * floor.size, 1.1, k * 0.16);
    for (const p of this.theirs()) { p.fall(true); this.through(p, door); }
  }
  /** Back through the gate. */
  exit(): void {
    const { floor } = this; if (!floor.ready) return;
    this.last = null; this.meet(''); floor.stir(); const door = this.door();
    [...this.team.values()].forEach((p, i) => { p.fall(false); this.through(p, door, { wait: 0.1 + i * 0.3, face: floor.facing + Math.PI }); });
  }
  /** How long the last of them needs to get there, in seconds. */
  get walking(): number { return Math.max(0, ...[...this.team.values()].map(p => p.due)) + 0.1; }
  clear(): void {
    this.floor.door(false); this.deeds.stop(); for (const p of [...this.everybody(), ...this.going]) { p.release(); this.root.remove(p.root); }
    this.angle = null; this.last = null; this.team.clear(); this.places.clear(); this.others = []; this.going = []; this.about = '';
    if (this.floor.ready) this.floor.clear([]);
  }

  // ---- what they do --------------------------------------------------------------------------------------------------------------
  /** Something happened to somebody. */
  react(id: string, how: 'good' | 'bad' | 'down' | 'up'): void {
    const p = this.team.get(id); if (!p) return;
    if (how === 'good') p.jump(); else if (how === 'bad') p.nudge(); else p.fall(how === 'down');
  }
  /** Somebody of the team does what the player chose: a skill in a situation, or a tactic in a fight. */
  perform(id: string, what: string, good: boolean): void { const p = this.team.get(id); if (p && !p.down) this.deeds.perform(p, what, good); }
  /** Weapons up, or down again, on both sides. */
  arm(on: boolean): void { this.armed = on; for (const p of [...this.ours(), ...this.theirs()]) p.act(on ? 'aim' : 'idle'); if (on) this.watch(); }
  /** The first of the others says something, for so many seconds. */
  /** Somebody talks: one of the crew by name, or whoever they have met. */
  say(seconds: number, who = ''): void { const p = (who && this.ours().find(k => k.id === who)) || this.theirs()[0]; if (!p) return; p.talk(true); window.setTimeout(() => p.talk(false), seconds * 1000); }
  /** Everybody looks at somebody: the team at whoever is in front of them, the others at the team. */
  private watch(): void {
    const ours = [...this.team.values()], theirs = this.theirs(), { size } = this.floor;
    const face = (p: Piece, at: Piece | undefined): void => {
      if (!at) { p.look(null); return; }
      const to = this.places.get(at)?.at ?? at.root.position, from = this.places.get(p)?.at ?? p.root.position, way = Math.atan2(to.x - from.x, to.z - from.z);
      p.look(new THREE.Vector3(to.x, to.y + size * 0.9, to.z)); p.turn(way);
    };
    ours.forEach((p, i) => face(p, theirs[i % Math.max(1, theirs.length)])); theirs.forEach((p, i) => face(p, ours[i % Math.max(1, ours.length)]));
  }
  tick(dt: number): void {
    if (this.last && (this.last.in -= dt) <= 0) { this.last.then(); this.last = null; }
    for (const p of [...this.everybody(), ...this.going]) p.tick(dt);
  }
}
