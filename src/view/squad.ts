// The people of a battle on the field: where they stand, how they walk round things, and how they shoot, duck, carry and fall.
// When something happens is decided elsewhere; this only shows it, and says when it is over.
import * as THREE from 'three';
import type { Arena } from './arena.ts';
import { Deeds, type Cast, type Noise } from './deeds.ts';
import { Effects } from './effects.ts';
import { away, creature, doorOf, faceTo, person, Piece, roomOf, SHOULDER, through, type Someone } from './figures.ts';
import type { Floor } from './floor.ts';
import { Sides } from './sides.ts';
import { hang, sling, unsling } from './slung.ts';

type Side = 'ours' | 'theirs';
export interface Place { id: string; side: Side; hex: number; model: Someone | string; down?: boolean; ducked?: boolean; /** Their leader. */ head?: boolean; /** Who is over their shoulder. */ carries?: string }

interface Member {
  piece: Piece; side: Side; head: boolean; hex: number; room: number;
  ducked: boolean; watching: boolean; leaving: boolean;
  /** How many things they are in the middle of. */
  busy: number;
  /** Ends the promise of the walk they are on, and where that walk goes. */
  arrived?: () => void; way: number[];
  carries?: Member; carriedBy?: Member;
  /** Carried, and already off the ground. */
  held?: boolean;
  /** A step back from a hit on the suit: where to, and the seconds gone. */
  recoil?: { x: number; z: number; t: number };
}

const SPARK = '#ffd9a0';
/** A step back from a hit on the suit: seconds, and how far, in heights of a person. */
const RECOIL = { long: 0.6, far: 0.22 };
const DONE = Promise.resolve();
const UP = new THREE.Vector3(0, 1, 0);

export class Squad implements Cast {
  readonly root = new THREE.Group();
  readonly effects = new Effects();
  readonly sides: Sides;
  readonly floor: Floor;
  /** Everything at once, for people who prefer that. */
  calm = false;
  readonly armed = true;
  onNoise: (what: Noise) => void = () => {};
  private readonly at: Arena['at'];
  private readonly deeds: Deeds;
  private readonly members = new Map<string, Member>();
  private timers: { in: number; f: () => void }[] = [];
  private readonly open = new Set<() => void>();

  constructor(floor: Floor, at: Arena['at']) {
    this.floor = floor; this.at = at; this.effects.gain = floor.gain; this.deeds = new Deeds(this);
    this.sides = new Sides(at);
    this.root.add(this.effects.mesh, this.sides.mesh); floor.scene.add(this.root);
  }

  ours(): Piece[] { return this.standing('ours'); }
  theirs(): Piece[] { return this.standing('theirs'); }
  later(ms: number, f: () => void): void { this.timers.push({ in: ms / 1000, f }); }
  private standing(side: Side): Piece[] { return [...this.members.values()].filter(m => m.side === side && !m.piece.down && !m.leaving).map(m => m.piece); }

  /** Everybody at once, without walking: at the start, and when a saved battle is opened. */
  place(who: Place[]): void {
    this.clear();
    for (const w of who) {
      const body = typeof w.model === 'string' ? creature(w.model, w.id) : person(w.model), piece = new Piece(w.id, body, this.floor.size);
      piece.put(this.spot(w.hex), this.floor.facing); this.root.add(piece.root);
      const m: Member = { piece, side: w.side, head: !!w.head, hex: w.hex, room: typeof w.model === 'string' ? roomOf(w.model) : SHOULDER, ducked: !!w.ducked, watching: false, leaving: false, busy: 0, way: [] };
      this.members.set(w.id, m);
      if (w.down) piece.fall(true); else piece.act(this.stance(m), 0.01);
      piece.tick(5);
    }
    for (const w of who) {
      const m = this.members.get(w.id)!, c = w.carries ? this.members.get(w.carries) : undefined; if (!c) continue;
      m.carries = c; c.carriedBy = m; this.shoulder(m, c);
    }
    this.faceAll(true);
    this.ground();
  }

  /** Who is not where they should be. Whoever is on their way out counts as gone. */
  differs(want: Place[]): string[] {
    const here = new Map([...this.members].filter(([, m]) => !m.leaving && !m.carriedBy?.leaving)), wrong: string[] = [];
    for (const w of want) {
      const m = here.get(w.id); here.delete(w.id);
      if (!m) { wrong.push(`${w.id} is missing`); continue; }
      const hex = m.carriedBy?.hex ?? m.hex;
      if (hex !== w.hex) wrong.push(`${w.id} is on ${hex}, not on ${w.hex}`);
      if (m.piece.down !== !!w.down) wrong.push(`${w.id} ${w.down ? 'is not lying' : 'is lying'}`);
      if (m.carries?.piece.id !== w.carries) wrong.push(`${w.id} carries ${m.carries?.piece.id ?? 'nobody'}, not ${w.carries ?? 'nobody'}`);
    }
    return [...wrong, ...[...here.keys()].map(id => `${id} is still there`)];
  }

  walk(id: string, path: number[], seconds?: number): Promise<void> {
    const m = this.up(id); if (!m || !path.length) return DONE;
    m.arrived?.();
    return this.promise(done => {
      const end = path[path.length - 1], points = path.map(h => this.spot(h));
      const over = (): void => { m.arrived = undefined; m.hex = end; m.way = []; done(); this.faceAll(this.calm); };
      m.arrived = done; m.way = path; m.hex = end;
      if (this.calm) { m.piece.put(points[points.length - 1], m.piece.root.rotation.y); this.hang(m); over(); }
      else { m.piece.look(null); m.piece.follow(points, over, seconds); }
    });
  }

  shoot(id: string, at: string, hits: boolean, lands: () => void = () => {}, suit = false): Promise<void> {
    const m = this.up(id), t = this.members.get(at); if (!m || !t || m.carries) { lands(); return DONE; }
    if (this.calm) { m.piece.put(m.piece.root.position.clone(), faceTo(m.piece, m.piece.root.position, t.piece.root.position)); this.onNoise(m.side === 'theirs' ? 'theirs' : 'shot'); if (suit) this.onNoise('suit'); lands(); return DONE; }
    return this.deed(m, 1.3, t.piece.root.position, () => {
      m.piece.act('aim', 0.2); this.later(450, () => { this.deeds.fire(m.piece, t.piece, m.side === 'theirs', hits, suit); this.later(110, () => { if (suit) this.clang([at], m.piece.root.position); lands(); }); });
    });
  }

  duck(id: string, on: boolean): void { const m = this.members.get(id); if (m) { m.ducked = on; m.piece.act(this.stance(m)); } }
  watch(id: string, on: boolean): void { const m = this.members.get(id); if (m) { m.watching = on; m.piece.act(this.stance(m)); } }

  fall(id: string): Promise<void> {
    const m = this.members.get(id); if (!m || m.piece.down) return DONE;
    this.halt(m); this.drop(id); m.ducked = m.watching = false; if (m.recoil) this.stagger(m, RECOIL.long); m.piece.act('idle'); m.piece.fall(true);
    if (this.calm) { m.piece.tick(5); this.faceAll(true); return DONE; }
    return this.promise(done => this.later(1200, () => { done(); this.faceAll(false); }));
  }

  stumble(id: string): Promise<void> {
    const m = this.members.get(id); if (!m || m.piece.down || this.calm) return DONE;
    m.piece.fall(true);
    return this.promise(done => this.later(900, () => { m.piece.fall(false); this.faceAll(false); done(); }));
  }

  rise(id: string): void {
    const m = this.members.get(id); if (!m || !m.piece.down || m.carriedBy) return;
    m.piece.fall(false); if (this.calm) { m.piece.tick(5); m.piece.tick(5); }
    this.faceAll(this.calm);
  }

  /** Take somebody over the shoulder. Whoever was still standing falls first. */
  lift(id: string, whom: string): Promise<void> {
    const m = this.up(id), w = this.members.get(whom); if (!m || !w || m === w || m.carries || w.carriedBy) return DONE;
    if (!w.piece.down) void this.fall(whom);
    m.carries = w; w.carriedBy = m;
    const take = (): void => { if (w.carriedBy === m) { w.hex = m.hex; w.piece.look(null); this.shoulder(m, w); } };
    if (this.calm) { take(); return DONE; }
    return this.deed(m, 0.9, w.piece.root.position, () => { m.piece.act('fix', 0.2); this.later(600, take); });
  }

  /** Put down whoever this one carries, at their side. */
  drop(id: string): void {
    const m = this.members.get(id), w = m?.carries; if (!m || !w) return;
    m.carries = w.carriedBy = undefined;
    if (!w.held) return;
    w.held = false; w.hex = m.hex; unsling(m.piece, w.piece);
    const { position, rotation } = m.piece.root, side = m.piece.size * 0.35, p = position.clone();
    p.x += Math.cos(rotation.y) * side; p.z -= Math.sin(rotation.y) * side; p.y = this.floor.height(p.x, p.z);
    w.piece.root.children[0].position.set(0, 0, 0); w.piece.put(p, rotation.y + Math.PI / 2);
  }

  /** Into the water of the gate, with whoever they carry. */
  leave(id: string): Promise<void> {
    const m = this.up(id); if (!m) return DONE;
    m.arrived?.(); m.leaving = true; m.piece.look(null);
    if (this.calm) { this.remove(m); this.faceAll(true); return DONE; }
    return this.promise(done => {
      const door = doorOf(this.floor);
      this.floor.stir(); through(m.piece, door, m.room, { then: () => this.later(1000, () => { this.remove(m); done(); }) });
      m.carries?.piece.leave(door, m.piece);
      this.faceAll(false);
    });
  }

  /** A blow against what stands on that hexagon, with sparks where it lands. */
  hit(id: string, hex: number): Promise<void> {
    const m = this.up(id); if (!m || this.calm) return DONE;
    const at = this.spot(hex);
    return this.deed(m, 0.7, at, () => {
      m.piece.once('throw');
      this.later(350, () => {
        const p = at.clone().lerp(m.piece.root.position, 0.25); p.y += m.piece.size * 0.6;
        this.effects.flash(p, SPARK, m.piece.size * 0.5, 0.3); this.effects.burst(p, SPARK, 24, m.piece.size * 0.05);
      });
    });
  }

  /** Away from the gate, and gone. They stay within their own hexagon, so that they run through nothing. */
  run(ids: string[]): Promise<void> {
    const gone = ids.map(id => this.members.get(id)).filter(m => !!m && !m.leaving).map(m => m!); if (!gone.length) return DONE;
    for (const m of gone) { this.drop(m.piece.id); m.arrived?.(); m.leaving = true; }
    if (this.calm) { gone.forEach(m => this.remove(m)); this.faceAll(true); return DONE; }
    return this.promise(done => {
      for (const m of gone) away(m.piece, this.floor.spot(0, 0), 0.45 * m.piece.size, this.floor);
      this.faceAll(false);
      this.later(1400, () => { gone.forEach(m => this.remove(m)); done(); });
    });
  }

  throwAt(id: string, hex: number, lands: () => void = () => {}): Promise<void> {
    const m = this.up(id); if (!m || m.carries) { lands(); return DONE; }
    if (this.calm) { this.onNoise('blast'); lands(); return DONE; }
    const at = this.spot(hex);
    return this.deed(m, 1.9, at, () => this.deeds.lob(m.piece, () => at, lands));
  }

  pulse(id: string, lands: () => void = () => {}): Promise<void> {
    const m = this.up(id); if (!m) { lands(); return DONE; }
    if (this.calm) { this.onNoise('pulse'); lands(); return DONE; }
    return this.deed(m, 2.9, null, () => this.deeds.resound(m.piece, () => this.later(180, lands), 1200));
  }

  flinch(ids: string[]): void { if (!this.calm) for (const id of ids) this.up(id)?.piece.nudge(); }

  /** Their suits take it: sparks on them and a step back from where it came, and the sound of metal. Not the flinch of a wound. */
  clang(ids: string[], from: THREE.Vector3): void {
    if (!ids.length) return;
    this.onNoise('suit');
    if (this.calm) return;
    for (const id of ids) {
      const m = this.up(id); if (!m) continue;
      const { position, rotation } = m.piece.root, size = m.piece.size, chest = position.clone(); chest.y += size * 0.6;
      this.effects.flash(chest, SPARK, size * 0.45, 0.25); this.effects.burst(chest, SPARK, 30, size * 0.045);
      const away = position.clone().sub(from).setY(0).normalize().applyAxisAngle(UP, -rotation.y);
      m.recoil = { x: away.x * size * RECOIL.far, z: away.z * size * RECOIL.far, t: 0 };
    }
  }

  /** Nobody talks over the barrel of a gun: weapons down on both ends, one says something, the other answers. */
  talk(id: string, to: string): Promise<void> {
    const m = this.up(id), t = this.members.get(to); if (!m || !t || this.calm) return DONE;
    const answers = !t.piece.down && !t.leaving;
    if (answers) void this.deed(t, 3.6, m.piece.root.position, () => {
      t.piece.act('idle'); this.later(1900, () => t.piece.talk(true)); this.later(3400, () => t.piece.talk(false));
    });
    return this.deed(m, 3.6, t.piece.root.position, () => { m.piece.act('idle'); m.piece.talk(true); this.later(1700, () => m.piece.talk(false)); });
  }

  treat(id: string, whom: string): Promise<void> {
    const m = this.up(id), w = this.members.get(whom); if (!m || !w || this.calm) return DONE;
    return this.deed(m, 3.6, m === w ? null : w.piece.root.position, () => this.deeds.mend(m.piece, w.piece));
  }

  tick(dt: number): void {
    const due: (() => void)[] = [];
    this.timers = this.timers.filter(t => (t.in -= dt) > 0 || (due.push(t.f), false));
    for (const m of this.members.values()) { m.piece.tick(dt); this.stagger(m, dt); }
    for (const m of this.members.values()) this.hang(m);
    for (const f of due) f();
    this.ground();
  }

  /** Nobody is left, and nothing is waited for any more. */
  clear(): void {
    this.timers = [];
    for (const m of [...this.members.values()]) this.remove(m);
    for (const done of [...this.open]) done();
    this.ground();
  }

  // ---------------------------------------------------------------------------------------------------------------------------------
  /** The middle of a hexagon, on the ground. */
  spot(hex: number): THREE.Vector3 { const { x, z } = this.at[hex]; return new THREE.Vector3(x, this.floor.height(x, z), z); }
  /** Somebody who is on their feet and on the field. */
  private up(id: string): Member | undefined { const m = this.members.get(id); return m && !m.piece.down && !m.leaving ? m : undefined; }
  /** A mark under everybody who is on the field and not over a shoulder. */
  private ground(): void {
    this.sides.show([...this.members.values()].filter(m => !m.leaving && !m.held).map(m => ({ at: m.piece.root.position, kind: m.head ? 'head' : m.side, down: m.piece.down })));
  }
  /** The body goes back and comes again; where they stand stays the same. */
  private stagger(m: Member, dt: number): void {
    const r = m.recoil; if (!r) return;
    r.t += dt;
    const k = r.t >= RECOIL.long ? 0 : Math.sin(Math.PI * Math.sqrt(r.t / RECOIL.long)), body = m.piece.root.children[0].position;
    body.x = r.x * k; body.z = r.z * k;
    if (!k) m.recoil = undefined;
  }
  private stance(m: Member): string { return m.ducked ? 'crouch' : m.watching ? 'aim' : 'idle'; }
  private promise(run: (done: () => void) => void): Promise<void> {
    return new Promise(resolve => {
      const done = (): void => { if (this.open.delete(done)) resolve(); };
      this.open.add(done); run(done);
    });
  }
  /** Something that takes a while: turned that way, and afterwards back to how they stood. */
  private deed(m: Member, seconds: number, at: THREE.Vector3 | null, start: () => void): Promise<void> {
    return this.promise(done => {
      if (at) faceTo(m.piece, m.piece.root.position, at);
      m.busy++; start();
      this.later(seconds * 1000, () => { m.busy--; if (!m.leaving) m.piece.act(this.stance(m)); done(); this.faceAll(false); });
    });
  }
  /** A walk that is broken off ends on the nearest hexagon of its way. */
  private halt(m: Member): void {
    if (!m.arrived) return;
    const { position, rotation } = m.piece.root, near = (h: number): number => Math.hypot(this.at[h].x - position.x, this.at[h].z - position.z);
    m.hex = m.way.reduce((a, b) => (near(b) < near(a) ? b : a));
    m.piece.put(this.spot(m.hex), rotation.y); m.arrived(); m.arrived = undefined; m.way = [];
  }
  /** Whoever stands still looks at the nearest of the others. */
  private faceAll(at: boolean): void {
    for (const m of this.members.values()) {
      const p = m.piece; if (p.down || m.leaving || m.busy || !p.resting) continue;
      const here = p.root.position, others = m.side === 'ours' ? this.theirs() : this.ours();
      const nearest = others.sort((a, b) => a.root.position.distanceTo(here) - b.root.position.distanceTo(here))[0];
      if (!nearest) { p.look(null); continue; }
      const way = faceTo(p, here, nearest.root.position);
      if (at) p.put(here.clone(), way);
    }
  }
  private shoulder(m: Member, w: Member): void { w.held = true; sling(m.piece, w.piece, () => this.calm); this.hang(m); }
  private hang(m: Member): void { if (m.carries?.held) hang(m.piece, m.carries.piece); }
  private remove(m: Member): void {
    const { id } = m.piece;
    if (m.carries) this.remove(m.carries);
    const by = m.carriedBy;
    if (by) { by.carries = undefined; if (m.held) unsling(by.piece, m.piece); }
    m.piece.release(); this.root.remove(m.piece.root); this.members.delete(id);
  }
}
