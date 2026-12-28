// What it looks like when somebody does something: a skill in a situation, or a tactic in a fight, and how the other side answers.
import * as THREE from 'three';
import type { Effects } from './effects.ts';
import { ON_WORLD, type Piece } from './figures.ts';
import type { Floor } from './floor.ts';

export type Noise = 'shot' | 'theirs' | 'blast' | 'pulse' | 'suit';

/** The people on the stage, as far as a deed has to know them. */
export interface Cast {
  readonly floor: Floor;
  readonly effects: Effects;
  /** Everybody of ours who is on their feet, and everybody of theirs. */
  ours(): Piece[];
  theirs(): Piece[];
  /** Is there a fight going on? */
  readonly armed: boolean;
  /** What it sounds like. */
  onNoise: (what: Noise) => void;
  /** Who has a clock of their own says here when something happens. */
  later?(ms: number, f: () => void): void;
}

interface Deed { by: Piece; others: Piece[]; foes: Piece[]; good: boolean }

const OURS = '#5fe4ff', THEIRS = '#ff5236', TEAL = '#7ff0e4', PALE = '#8ff5ea', HEALING = '#8effc0';
const FIGHT = ['assault', 'flank', 'charge', 'tone', 'patch', 'hold', 'fallback'];
const TALK = ['parley', 'accord'];
const up = (v: THREE.Vector3, y: number): THREE.Vector3 => new THREE.Vector3(v.x, v.y + y, v.z);
const middle = (list: Piece[]): THREE.Vector3 => list.reduce((v, p) => v.add(p.root.position), new THREE.Vector3()).divideScalar(Math.max(1, list.length));

export class Deeds {
  private readonly cast: Cast;
  private timers: number[] = [];
  /** The screen that somebody holds up in front of the team, as long as it stands. */
  private screen: { at: THREE.Vector3; wide: number } | null = null;

  constructor(cast: Cast) { this.cast = cast; }

  /** Somebody of ours does what the player chose. The others look on or help, and in a fight whoever is in front of them answers. */
  perform(by: Piece, what: string, good: boolean): void {
    const deed: Deed = { by, others: this.cast.ours().filter(p => p !== by), foes: this.cast.theirs(), good };
    (this.all[what] ?? this.all.use)(deed);
    if (FIGHT.includes(what)) this.answer(deed);
    else if (!TALK.includes(what)) this.later(2600, () => (good ? by.jump() : by.nudge()));
  }
  /** Everything that was still going to happen does not. */
  stop(): void { for (const t of this.timers) window.clearTimeout(t); this.timers = []; this.screen = null; }

  // ---- what everybody can do -----------------------------------------------------------------------------------------
  private readonly all: Record<string, (d: Deed) => void> = {
    assault: ({ by, others, good }) => {
      by.busy('aim', 3.2); this.volley(by, 3, 300, good);
      others.forEach((o, i) => this.volley(o, 2, 480 + i * 210, good && i === 0));
    },
    flank: ({ by, others, good }) => {
      this.step(by, 0.09, 0.08, () => { by.busy('crouch', 2.6, 'sidearm'); this.volley(by, 3, 350, good); });
      others.forEach((o, i) => this.volley(o, 1, 500 + i * 300, false));
    },
    charge: ({ by, foes, good }) => this.lob(by, () => (foes.length ? middle(foes) : by.root.position), () => { if (good) for (const f of foes) f.nudge(); }),
    tone: ({ by, foes, good }) => this.resound(by, () => { if (good) foes.forEach((f, i) => this.later(180 + i * 90, () => f.nudge())); }),
    patch: ({ by, others }) => {
      this.mend(by);
      others.forEach((o, i) => this.volley(o, 2, 600 + i * 260, false));
    },
    hold: ({ by, others, foes, good }) => {
      by.busy('cast', 3, 'emitter'); this.raise([by, ...others], foes[0]);
      others.forEach((o, i) => { o.busy('crouch', 2.8, 'sidearm'); this.volley(o, 2, 900 + i * 240, good); });
    },
    fallback: ({ by, others }) => [by, ...others].forEach((o, i) => this.volley(o, 1, 200 + i * 220, false)),
    parley: d => this.talk(d),
    accord: d => this.talk(d),
    force: ({ by }) => by.busy('push', 2.2, ''),
    scout: ({ by }) => this.step(by, 0.05, 0.12, () => by.busy('crouch', 1.8, '')),
    craft: ({ by }) => { by.busy('fix', 3.4, 'welder'); for (let k = 0; k < 11; k++) this.later(650 + k * 230, () => this.weld(by, k)); },
    lore: ({ by }) => {
      by.busy('lantern', 3, 'scanner'); this.cast.effects.flash(this.chest(by), PALE, 0.03 * this.unit, 2.6, 0.3);
      for (let k = 0; k < 3; k++) this.later(500 + k * 700, () => this.waves(by, PALE, 2, 0.36, 1.5, 0));
    },
    use: ({ by }) => by.once('use'),
  };
  /** They answer: always a little, and in earnest when it went wrong. */
  private answer({ by, others, foes, good }: Deed): void {
    const team = [by, ...others];
    foes.slice(0, 3).forEach((f, i) => {
      for (let k = 0; k < (good ? 1 : 2); k++) {
        const at = k || i ? team[(i + k) % team.length] : by;
        this.later((good ? 900 : 1300) + i * 330 + k * 520, () => this.fire(f, at, true, !good && i === 0));
      }
    });
  }
  /** Nobody talks over the barrel of a gun: weapons down, and up again afterwards if there is still a fight. */
  private talk({ by, foes }: Deed): void {
    const everybody = [...this.cast.ours(), ...this.cast.theirs()], first = foes[0];
    if (this.cast.armed) {
      for (const p of everybody) p.act('idle', 0.6);
      this.later(5400, () => { if (this.cast.armed) for (const p of everybody) if (!p.down) p.act('aim', 0.5); });
    }
    this.step(by, 0.035, 0.012); by.talk(true);
    this.later(3400, () => by.talk(false)); this.later(2200, () => first?.talk(true)); this.later(5200, () => first?.talk(false));
  }

  // ---- what one person does, also outside a fight of tactics -----------------------------------------------------------
  /** A charge in hand, thrown, and it goes off. */
  lob(by: Piece, ground: () => THREE.Vector3, then?: () => void): void {
    by.busy('aim', 1.8, 'charge'); by.once('throw');
    this.later(1150, () => { this.blast(ground()); then?.(); });
  }
  /** The emitter is raised, and its waves go over the ground. */
  resound(by: Piece, then?: () => void, after = 1630): void {
    by.busy('cast', 2.9, 'emitter'); this.later(500, () => this.cast.onNoise('pulse'));
    this.later(after, () => {
      by.once('cast_go'); this.cast.effects.flash(this.chest(by), TEAL, 0.05 * this.unit, 0.3); this.waves(by, TEAL, 4, 0.42, 0.85, 0.1);
      then?.();
    });
  }
  /** The medkit is out, and there is light where it works. */
  mend(by: Piece, on: Piece = by): void {
    by.busy('fix', 3.6, 'medkit');
    for (let k = 0; k < 4; k++) this.cast.effects.flash(up(on.root.position, on.size * 0.35), HEALING, 0.03 * this.unit, 0.5, 0.8 + k * 0.6);
  }

  // ---- what it is made of ----------------------------------------------------------------------------------------------
  /** Distances were chosen for people on a planet. Indoors everybody is bigger. */
  private get unit(): number { return this.cast.floor.size / ON_WORLD; }
  private later(ms: number, f: () => void): void { if (this.cast.later) this.cast.later(ms, f); else this.timers.push(window.setTimeout(f, ms)); }
  /** Where somebody can be hit, and where their weapon ends. */
  private chest(p: Piece): THREE.Vector3 { return up(p.root.position, p.size * 0.72); }
  private muzzle(p: Piece, at: THREE.Vector3): THREE.Vector3 {
    const hand = p.actor.bones.find(b => b.name === 'hand_r'); if (!hand) return this.chest(p);
    const v = hand.getWorldPosition(new THREE.Vector3()), way = at.clone().sub(v).normalize();
    return up(v.addScaledVector(way, p.size * 0.09), p.size * 0.02);
  }
  /** Walk a little: to the side and forwards, as seen from the gate. */
  private step(p: Piece, side: number, out: number, then?: () => void): void {
    const { floor } = this.cast, g = floor.facing, c = Math.cos(g), n = Math.sin(g), to = p.root.position.clone(), ahead = floor.invaded ? -out : out;
    to.x += (side * c + ahead * n) * this.unit; to.z += (ahead * c - side * n) * this.unit; to.y = floor.height(to.x, to.z);
    p.walk(to, { face: p.root.rotation.y, then });
  }
  private volley(who: Piece, n: number, from: number, hits: boolean): void {
    for (let k = 0; k < n; k++) this.later(from + k * 430, () => { const foes = this.cast.theirs(); this.fire(who, foes[k % Math.max(1, foes.length)], false, hits && k % 2 === 0); });
  }
  /** One shot, ours or theirs. `hits`: whoever it is meant for feels it; otherwise it goes wide. `suit`: it arrives, and their suit takes it. */
  fire(who: Piece, at: Piece | undefined, theirs: boolean, hits: boolean, suit = false): void {
    if (who.down || !at) return;
    who.once('shoot');
    const { effects } = this.cast, shield = theirs ? this.screen : null, to = this.chest(at), miss = (hits && !shield ? 0.012 : 0.07) * this.unit, k = performance.now();
    to.x += Math.sin(k * 0.91) * miss; to.y += Math.sin(k * 1.7) * miss * 0.7; to.z += Math.cos(k * 1.3) * miss;
    if (shield) { // it gets no further than the screen
      const from = who.root.position, a = Math.atan2(from.x - shield.at.x, from.z - shield.at.z) + Math.sin(k) * 0.12;
      to.set(shield.at.x + Math.sin(a) * shield.wide, to.y, shield.at.z + Math.cos(a) * shield.wide); effects.flash(to, TEAL, who.size * 0.9, 0.35, 0.1);
    }
    effects.shot(this.muzzle(who, to), to, theirs ? THEIRS : OURS, who.size * 0.05); this.cast.onNoise(theirs ? 'theirs' : 'shot');
    if (hits && !shield && !suit) this.later(110, () => { if (!at.down) at.nudge(); });
  }
  private blast(ground: THREE.Vector3): void {
    const { effects } = this.cast, u = this.unit, at = up(ground, 0.03 * u);
    effects.flash(at, '#ffb35a', 0.34 * u, 0.42); effects.flash(at.clone().add(new THREE.Vector3(0.03 * u, 0.05 * u, 0)), '#ff7a3a', 0.2 * u, 0.6, 0.05);
    effects.burst(at, '#ffb35a', 34, 0.014 * u); effects.ring(at, '#ffcf8a', 0.5 * u); this.cast.onNoise('blast');
  }
  /** Waves over the ground, round somebody's feet. */
  private waves(p: Piece, color: string, n: number, wide: number, seconds: number, apart: number): void {
    for (let k = 0; k < n; k++) this.cast.effects.ring(up(p.root.position, (0.008 + k * 0.01) * this.unit), color, (wide + k * 0.05) * this.unit, seconds, k * apart);
  }
  private weld(p: Piece, k: number): void {
    const { effects } = this.cast, ahead = p.size * 0.41, a = p.root.rotation.y, at = up(p.root.position, p.size * 0.2);
    at.x += Math.sin(a) * ahead; at.z += Math.cos(a) * ahead;
    effects.flash(at, '#8fd0ff', (0.03 + (k % 3) * 0.008) * this.unit, 0.22); effects.burst(at, k % 3 ? '#ffd9a0' : '#bfe4ff', 6, 0.0046 * this.unit);
  }
  /** Somebody holds up a screen of light in front of the team. While it stands, nothing gets through. */
  private raise(team: Piece[], foe: Piece | undefined): void {
    const { effects, floor } = this.cast, at = middle(team), front = foe?.root.position ?? floor.spot(0.3 * this.unit, 0.2 * this.unit);
    const wide = Math.max(...team.map(p => Math.hypot(p.root.position.x - at.x, p.root.position.z - at.z))) + 0.05 * this.unit, way = Math.atan2(front.x - at.x, front.z - at.z);
    this.later(350, () => { this.screen = { at, wide }; effects.screen(at, way, wide, team[0].size * 1.25, '#5fe0d6', 2.9); this.cast.onNoise('pulse'); });
    this.later(3100, () => { this.screen = null; });
  }
}
