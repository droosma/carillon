// Carillon Base from above with the lid off: the gate chamber in the middle, a ring of rooms round it, and another round that.
// The crew are at home here: they walk about, work, sit and talk, and so do a dozen people who have no name. What everything does is in
// life-base.ts; this file puts it where it belongs, and keeps it going while people come and go.
import * as THREE from 'three';
import { SLOT_PLACE } from '../core/mods.ts';
import { creature, person, type Someone } from './figures.ts';
import { helper, practice, Shift, STAFF, takeApart, TORN, VENTS, WELDS, Workings, type Practice } from './life-base.ts';
import { indoors, pool } from './life-lights.ts';
import { ease, Sparks, Steam, type Vent, type Weld } from './life.ts';
import { geometry, has } from './models.ts';
import { shared, surfaceMaterial } from './surface.ts';
import { Water } from './water.ts';

export const GAP = 1.77;
/** Somebody who is on a course in this room. */
export interface Trains {
  act: Practice;
  /** One of two who train together. */ pair?: boolean;
}
/** What stands in a slot. */
export interface Slot {
  model: string;
  /** Crew who happen to be in there. */ people: (Someone & { trains?: Trains })[];
  /** Out of order: no power. */ dark?: boolean;
}
interface Cell {
  at: THREE.Vector3;
  mesh: THREE.Mesh | null;
  model: string;
  workings: Workings | null;
  shift: Shift | null;
  /** Who is in there, as one word. */ key: string;
}
const place = (q: number, r: number): THREE.Vector3 => new THREE.Vector3(GAP * (q + r / 2), 0, GAP * 0.866 * r);
/** The six-sided line round a room. */
function line(color: string, opacity: number): THREE.Mesh {
  const s = new THREE.Shape(),
    hole = new THREE.Path();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 6,
      x = Math.cos(a),
      y = Math.sin(a);
    (i ? s.lineTo : s.moveTo).call(s, x * 1.02, y * 1.02);
    (i ? hole.lineTo : hole.moveTo).call(hole, x * 0.95, y * 0.95);
  }
  s.closePath();
  hole.closePath();
  s.holes.push(hole);
  const m = new THREE.Mesh(
    new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, side: THREE.DoubleSide }),
  );
  m.renderOrder = 8;
  m.visible = false;
  m.position.y = 0.06;
  return m;
}

export class Cutaway {
  readonly scene = new THREE.Scene();
  readonly water = new Water();
  open = 0;
  private readonly mat = indoors(surfaceMaterial({ wind: 0 }));
  private readonly out = surfaceMaterial({ wind: 0, states: true });
  private readonly slots: Cell[] = [];
  private readonly hover = line('#8fe6ee', 0.75);
  private readonly held = line('#ffbe6b', 1);
  private readonly key = new THREE.DirectionalLight('#cfe0ea', 1.9);
  private readonly steam = new Steam();
  private readonly sparks = new Sparks(60);
  /** Two real lights: the water in the gate, and whoever is welding. They fall on people too. */
  private readonly glow = new THREE.PointLight('#6ff0dc', 0.5, 1.5, 1.3);
  private readonly torch = new THREE.PointLight('#cfe4ff', 0, 1.9, 1.5);
  /** The wheel in the middle room. Set up once the models are there. */ private wheel: THREE.Mesh | null = null;
  private lean = false;
  private last: [Slot, Slot[]] | null = null;

  constructor() {
    this.water.shine.value = 0;
    this.scene.background = new THREE.Color('#060a0f');
    this.scene.fog = new THREE.Fog('#060a0f', 11, 24);
    const k = this.key,
      c = k.shadow.camera;
    k.position.set(-4.5, 9, 3.5);
    k.castShadow = true;
    k.shadow.mapSize.set(2048, 2048);
    c.left = c.bottom = -5.6;
    c.right = c.top = 5.6;
    c.near = 1;
    c.far = 22;
    k.shadow.normalBias = 0.02;
    k.shadow.radius = 3;
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(26, 48).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#161c22', roughness: 1 }),
    );
    floor.position.y = -0.24;
    floor.receiveShadow = true;
    this.glow.position.set(0, 0.34, 0.08);
    this.scene.add(
      k,
      new THREE.HemisphereLight('#9cc4d6', '#2a2622', 0.85),
      floor,
      this.hover,
      this.held,
      this.steam.mesh,
      this.sparks.mesh,
      this.glow,
      this.torch,
    );
    for (const [q, r] of [[0, 0], ...SLOT_PLACE]) this.slots.push({ at: place(q, r), mesh: null, model: '', workings: null, shift: null, key: '' });
    // the pictures in the lists are taken with the same material, and there the gate is not next door
    pool.uPool.value.w = 0;
    this.scene.onBeforeRender = () => {
      pool.uPool.value.w = (1.25 + 0.5 * this.water.stir.value) * this.lit;
    };
    this.scene.onAfterRender = () => {
      pool.uPool.value.w = 0;
    };
  }
  private get lit(): number {
    return 0.12 + 0.88 * this.water.shine.value;
  }
  /** A room without power: no colour, no lamps. */
  private wrecked(name: string): THREE.Mesh {
    const src = geometry(name),
      g = new THREE.BufferGeometry();
    g.setIndex(src.index);
    for (const k of Object.keys(src.attributes)) g.setAttribute(k, src.attributes[k]);
    g.setAttribute('aState', new THREE.InstancedBufferAttribute(new Float32Array([0.85, 0.35, 0, -99]), 4));
    const m = new THREE.InstancedMesh(g, this.out, 1);
    m.setMatrixAt(0, new THREE.Matrix4());
    m.frustumCulled = false;
    return m;
  }
  private raise(): void {
    if (this.wheel || !has('gate')) return;
    const m = (this.wheel = new THREE.Mesh(geometry('gate'), this.mat)),
      w = this.water.mesh;
    for (const o of [m, w]) {
      o.position.set(0, 0.03, -0.16);
      o.scale.setScalar(0.74);
      this.scene.add(o);
    }
    m.castShadow = m.receiveShadow = true;
  }

  set(gate: Slot, slots: Slot[]): void {
    this.raise();
    this.last = [gate, slots];
    const all = [gate, ...slots],
      staff = this.roster(all);
    let changed = false;
    all.forEach((s, i) => {
      const had = this.slots[i],
        look = s.model + (s.dark ? ' dark' : ''),
        name = has(s.model) ? s.model : has('room_empty') ? 'room_empty' : '';
      if (had.model !== look) {
        changed = true;
        if (had.mesh) this.scene.remove(had.mesh);
        had.model = look;
        had.mesh = had.workings = null;
        had.shift?.clear();
        had.shift = null;
        had.key = '';
        if (name) {
          const m = (had.mesh = s.dark ? this.wrecked(name) : new THREE.Mesh(takeApart(name).still, this.mat));
          m.position.copy(had.at);
          m.castShadow = m.receiveShadow = true;
          this.scene.add(m);
          if (!s.dark) had.workings = new Workings(m, name, this.mat);
        }
      }
      if (!name) return;
      // who belongs here, then as many others as there are to spare. Whoever was here already goes on with what they were doing
      const sick = s.people.find(c => name === 'room_infirmary' && !s.dark && (c as { state?: string }).state === 'hurt'),
        pupils = s.dark ? [] : s.people.filter(c => c.trains),
        crew = s.people.map(c => ({
          id: c === sick ? `${c.id} in bed` : c.trains && !s.dark ? `${c.id} ${c.trains.act} ${pupils.indexOf(c)}${c.trains.pair ? ' with another' : ''}` : c.id,
          body: () => person(c),
          ill: c === sick,
          job: c.trains && !s.dark ? practice(c.trains.act, pupils.indexOf(c), !!c.trains.pair) : undefined,
        })),
        others = Array.from({ length: staff[i] }, (_, n) => ({
          id: `staff${i}.${n}`,
          body: () => helper(i * 5 + n * 3 + 2, s.dark ? 'dark' : name),
          ill: false,
          job: undefined,
        })),
        everybody = [...crew, ...others],
        key = everybody.map(p => p.id).join();
      if (key === had.key) return;
      had.key = key;
      const shift = (had.shift ??= new Shift(s.dark ? 'dark' : name, had.at, (i * 0.618 + 0.13) % 1));
      shift.keep(new Set(everybody.map(p => p.id)));
      for (const p of everybody) if (!shift.walkers.some(w => w.piece.id === p.id)) this.scene.add(shift.add(p.id, p.body(), { ill: p.ill, job: p.job }).root);
    });
    if (changed) this.pipes(all);
  }
  /** Shares out the people without a name: the gate and places where something is being built come first, and full rooms get nobody. */
  private roster(all: Slot[]): number[] {
    let left = ease.lean ? 5 : 14;
    const want = all.map(s => (s.dark ? 1 : (STAFF[s.model] ?? 0))),
      out = all.map(() => 0),
      rank = (s: Slot, i: number) =>
        i === 0 ? 0 : s.dark || s.model === 'room_building' ? 1 : s.model === 'room_empty' || s.model === 'room_flooded' ? 4 : 2,
      order = all.map((_, i) => i).sort((a, b) => rank(all[a], a) - rank(all[b], b) || a - b);
    // in the first weeks there is nothing yet, and people are measuring it up
    let empty = Math.max(1, 5 - all.filter(s => !/_(empty|flooded|gate)$/.test(s.model)).length);
    for (const round of [0, 1])
      for (const i of order) {
        if (left <= 0 || out[i] > round || out[i] >= want[i] || all[i].people.length + out[i] >= 3) continue;
        if (all[i].model === 'room_empty' && empty-- <= 0) continue;
        if (round === 1 && all[i].people.length) continue;
        out[i]++;
        left--;
      }
    return out;
  }
  /** Steam and sparks of all rooms together. */
  private pipes(all: Slot[]): void {
    const vents: Vent[] = [],
      welds: Weld[] = [],
      at = (p: [number, number, number], i: number): [number, number, number] => {
        const o = this.slots[i].at;
        return [p[0] + o.x, p[1], p[2] + o.z];
      };
    all.forEach((s, i) => {
      if (s.dark) {
        welds.push({ ...TORN, at: at(TORN.at, i) });
        return;
      }
      for (const v of VENTS[s.model] ?? []) vents.push({ ...v, at: at(v.at, i) });
      for (const w of WELDS[s.model] ?? []) welds.push({ ...w, at: at(w.at, i) });
    });
    this.steam.set(vents);
    this.sparks.set(welds);
  }

  pick(ray: THREE.Ray): number {
    const p = new THREE.Vector3(),
      t = (0.1 - ray.origin.y) / ray.direction.y;
    if (!(t > 0)) return -2;
    ray.at(t, p);
    let best = -2,
      near = 0.9;
    this.slots.forEach((s, i) => {
      const d = Math.hypot(s.at.x - p.x, s.at.z - p.z);
      if (d < near) {
        near = d;
        best = i - 1;
      }
    });
    return best;
  }
  /** Slot -1 is the gate room. */
  mark(hover: number, held: number): void {
    const go = (m: THREE.Mesh, i: number) => {
      const s = i >= -1 ? this.slots[i + 1] : null;
      m.visible = !!s;
      if (s) m.position.set(s.at.x, m.position.y, s.at.z);
    };
    go(this.hover, hover);
    go(this.held, held);
  }
  where(slot: number): THREE.Vector3 {
    return this.slots[slot + 1].at;
  }
  /** The gate chamber itself, for whoever has to know where its floor is. */
  get chamber(): THREE.Mesh | null {
    return this.slots[0]?.mesh ?? null;
  }
  /** Whoever works in the gate chamber steps out of the way, or comes back. */
  evacuate(on: boolean): void {
    for (const w of this.slots[0]?.shift?.walkers ?? []) w.root.visible = !on;
  }
  /** Underground it is always evening. */
  light(): void {
    shared.uNight.value = 0.8;
    shared.uSun.value.set(-0.38, 0.76, 0.3).normalize();
    shared.uSunColor.value.set(0.82, 0.92, 1).multiplyScalar(0.45);
  }
  tick(dt: number): void {
    const t = shared.uTime.value;
    if (this.lean !== ease.lean && this.last) {
      this.lean = ease.lean;
      for (const s of this.slots) s.key = '';
      this.set(...this.last);
      this.pipes([this.last[0], ...this.last[1]]);
    }
    this.water.tick(dt);
    const shine = this.water.shine,
      step = dt * 4;
    shine.value += Math.max(-step, Math.min(step, this.open - shine.value));
    for (const s of this.slots) {
      s.workings?.tick(t);
      s.shift?.tick(dt, t, ease.lean);
    }
    // the light of the water is never still; and one torch at a time lights up the walls round it
    this.glow.intensity = (0.5 + 0.09 * Math.sin(t * 1.9) + 0.06 * Math.sin(t * 3.7 + 1) + this.water.stir.value * 0.9) * this.lit;
    let best = 0;
    this.sparks.list.forEach((w, i) => {
      const b = this.sparks.bright(i, t);
      if (b > best) {
        best = b;
        this.torch.position.set(w.at[0] + w.way[0] * 0.06, w.at[1] + 0.05, w.at[2] + w.way[2] * 0.06);
      }
    });
    this.torch.intensity = best * 1.5;
  }
}
export { creature };
