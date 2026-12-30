// One planet from close by: a landscape of nineteen hexagons round one gate, on the round back of the planet itself, with the other
// planets of the system in its sky. The team lands by the gate; the player builds on the rest. Only one planet is shown at a time.
import * as THREE from 'three';
import type { BiomeId, LandId } from '../core/ids.ts';
import type { Field } from '../core/types.ts';
import { arena, type Arena } from './arena.ts';
import { compose, EDGE, hexDist, type Diorama, type Placed } from './diorama.ts';
import { homeTile } from './home.ts';
import { Lamps } from './lamps.ts';
import { ease, eye, outdoors, sky, Weather } from './life.ts';
import { OURS_AT_HOME, partsOf, under, Works } from './life-works.ts';
import { LIGHTS, OPENING } from './gate-shape.ts';
import { glow } from './glow.ts';
import { geometry, groundAt, has } from './models.ts';
import { makeAir, relief, ROUND, skin, SUNK, wrap } from './skin.ts';
import { makeStarDome } from './cosmos.ts';
import { kindOf, lightPlanet, planetMesh } from './planets.ts';
import { makeSky } from './space.ts';
import { shared, surfaceMaterial } from './surface.ts';
import { Water } from './water.ts';

/** One hexagon: what the ground is like, whether anybody has looked at it, and what we have built there. */
export interface Plot {
  q: number;
  r: number;
  look: number;
  land: LandId;
  seen: boolean;
  /** Model of the building, or of what was there first. */ core: string;
  alive?: boolean;
  faces?: number;
  idle?: boolean;
}
export interface Ground {
  home: boolean;
  biome: BiomeId;
  look: number;
  silent: boolean;
  /** The call blade is broken. */ mute?: boolean;
  /** The metal of the gate and of the call blade is pale, as everywhere in the Coda. */ pale?: boolean;
  /** Landmarks next to the gate, biggest first. */ marks: { model: string; size?: number; room?: number }[];
  /** Models of the planets that hang in the sky. */ sky: string[];
  /** The hexagons round the gate. The first one is the gate's own. */ plots: Plot[];
  /** A battle is fought here: this is its field. */ field?: Field;
}
/** A round piece of ground: x, z, how wide, and from what height on nothing may stand there. Without a height that is everything. */
export type Circle = [x: number, z: number, wide: number, above?: number];
export interface Site {
  ground: Ground;
  at: THREE.Vector3;
  art: Diorama;
  water: Water;
  /** Kept free of trees and stones while people stand there. */ clear: Circle[];
  /** The field, when a battle is fought here. */ arena?: Arena;
  /** The picture of the gate's tile on the levelled ground of that field. */ levelled?: THREE.BufferGeometry;
}
interface Piece {
  plot: Plot;
  at: THREE.Matrix4;
  back: THREE.Matrix4;
  art: Diorama;
  /** Its tile among the drawn instances. */ tile: { mesh: THREE.InstancedMesh; i: number } | null;
}
const GROWS: Partial<Record<BiomeId, [model: string, size: number]>> = {
  meadow: ['meadow_kelp', 0.62], lantern: ['lantern_fern', 2.8], rime: ['rime_frost', 1.3], salt: ['salt_rose', 2.8], storm: ['storm_tree', 0.45], works: ['works_hair', 3.2], reef: ['reef_fan', 0.6], hulk: ['hulk_lichen', 2.4],
};
const BED: [x: number, z: number, size: number][] = [[0, -0.14, 1], [-0.24, 0.04, 0.85], [0.23, -0.02, 0.9], [-0.08, 0.2, 0.7], [0.14, 0.18, 0.75], [-0.19, -0.2, 0.65], [0.2, -0.22, 0.6], [0.02, 0.03, 0.9], [-0.36, -0.1, 0.6], [0.34, 0.14, 0.6], [0.05, 0.36, 0.55], [-0.04, -0.36, 0.55]];
/** Distance between two hexagons: just enough to see where one ends. */
const STEP = 0.885;
/** From the middle of a hexagon to each of its corners. */
const CORNER = 0.87;
/** How far the line of light of a call blade is dimmed where the light has not climbed to yet. */
const UNLIT = 0.85;
export const plotAt = (q: number, r: number): [number, number] => [Math.sqrt(3) * (q + r / 2) * STEP, 1.5 * r * STEP];
/** What the ground of a tile looks like on average, for things that have to match it. */
const soils = new Map<string, string>();
function soilOf(tile: string): string {
  const had = soils.get(tile);
  if (had) return had;
  const g = geometry(tile),
    p = g.getAttribute('position'),
    up = g.getAttribute('normal'),
    tint = g.getAttribute('aTint'),
    sum = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < p.count; i++)
    if (up.getY(i) > 0.72 && p.getY(i) > -0.16 && p.getY(i) < 0.24 && tint.getW(i) < 0.05) {
      n++;
      for (let c = 0; c < 3; c++) sum[c] += tint.getComponent(i, c);
    }
  const c = n ? `#${new THREE.Color().setRGB(sum[0] / n, sum[1] / n, sum[2] / n, THREE.SRGBColorSpace).getHexString()}` : '#8d9455';
  soils.set(tile, c);
  return c;
}

export class Landing {
  readonly scene = new THREE.Scene();
  readonly lamps = new Lamps(900);
  site: Site | null = null;
  pieces: Piece[] = [];
  /** What moves by itself: the weather, and whatever we have running here. */ readonly weather = new Weather();
  readonly works = new Works();
  /** Nothing that flashes. */ calm = false;
  private stale = false;
  private readonly live = outdoors(surfaceMaterial({ states: true }));
  private readonly soils = new Map<string, THREE.MeshStandardMaterial>();
  private readonly round = outdoors(surfaceMaterial({ wind: 0 }));
  private readonly plain = outdoors(surfaceMaterial());
  private readonly root = new THREE.Group();
  private readonly beyond = new THREE.Group();
  private readonly above = new THREE.Group();
  private readonly rim: THREE.Mesh;
  private readonly pick0: THREE.Mesh;
  private readonly ghost = new THREE.Group();
  private readonly wheel = outdoors(surfaceMaterial({ states: true }));
  private readonly blade = outdoors(surfaceMaterial({ states: true }));
  private shining = new Set<number>();
  private marked: [hover: number, held: number] = [-1, -1];
  private biome: BiomeId = 'meadow';
  private climbed = 0;
  /** From where to where the line of light runs up the blade, in the space of its model. */
  private line: [foot: number, tip: number] = [0, 0];
  private readonly blades = new THREE.Group();
  private light: THREE.Texture | null = null;
  private want = { lit: 0, open: false };
  private key = '';
  private wild = '';
  private readonly o = new THREE.Object3D();
  private readonly m = new THREE.Matrix4();
  constructor() {
    const line = (color: string, opacity: number) => {
      const shape = new THREE.Shape(),
        hole = new THREE.Path(),
        a = 0.858,
        b = 0.806;
      for (let i = 0; i <= 6; i++) {
        const t = (i * Math.PI) / 3 + Math.PI / 6;
        (i ? shape.lineTo : shape.moveTo).call(shape, Math.cos(t) * a, Math.sin(t) * a);
        (i ? hole.lineTo : hole.moveTo).call(hole, Math.cos(t) * b, Math.sin(t) * b);
      }
      shape.holes.push(hole);
      const g = new THREE.ShapeGeometry(shape);
      g.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(
        g,
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity,
          depthTest: false,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
        }),
      );
      m.visible = false;
      m.renderOrder = 6;
      m.matrixAutoUpdate = false;
      return m;
    };
    this.rim = line('#7fc4b0', 0.5);
    this.pick0 = line('#ffcb85', 0.95);
    this.scene.add(
      makeSky(),
      makeStarDome(),
      makeAir({ uSun: shared.uSun, uSunColor: shared.uSunColor, uNight: shared.uNight }),
      this.lamps.mesh,
      this.beyond,
      this.root,
      this.above,
      this.rim,
      this.pick0,
      this.ghost,
      this.blades,
      this.weather.group,
      this.works.group,
    );
  }
  /** Fewer small things, for slower machines. The base looks at this too. */
  get lean(): boolean {
    return ease.lean;
  }
  set lean(on: boolean) {
    if (on === ease.lean) return;
    ease.lean = on;
    if (this.site) {
      this.weather.set(this.kind(), this.site.ground.look, soilOf(this.pieces[0].art.tile.model));
      this.stale = true;
    }
  }
  private kind(): BiomeId | 'home' {
    const g = this.site!.ground;
    return g.home ? 'home' : g.biome;
  }

  show(g: Ground): void {
    const key = JSON.stringify(g);
    if (key === this.key) return;
    this.key = key;
    for (const m of [this.wheel, this.blade]) (m.userData as { uPale: { value: number } }).uPale.value = g.pale ? 1 : 0;
    if (this.site) {
      const { mesh } = this.site.water;
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    this.biome = g.biome;
    const grown = g.home ? homeTile() : compose({ biome: g.biome, seed: g.look, marks: g.marks }),
      field = g.field && arena(grown, g.field, g.look, g.home ? 'meadow' : g.biome),
      art = field ? { ...grown, props: field.props, gate: field.gate, blade: field.blade, lights: field.lights } : grown,
      water = new Water(),
      a = art.gate;
    if (g.mute && art.blade) art.blade = { ...art.blade, model: 'call_blade_out' };
    water.mesh.position.set(a.x, a.y, a.z);
    water.mesh.rotation.y = a.ry;
    water.mesh.scale.setScalar(a.s);
    water.mesh.visible = !g.silent;
    this.scene.add(water.mesh);
    water.shine.value = 0;
    this.dial(0, false);
    this.call(0);
    this.hang(water.mesh, a.model);
    const clear = this.site?.ground.look === g.look && this.site.ground.biome === g.biome ? this.site.clear : [];
    this.site = { ground: g, at: new THREE.Vector3(), art, water, clear, arena: field };
    this.pieces = g.plots.map((plot, i) => {
      const [x, z] = plotAt(plot.q, plot.r),
        at = wrap(x, z);
      return {
        plot,
        at,
        back: at.clone().invert(),
        tile: null,
        art: i === 0 ? art : this.settled(plot, compose({ biome: g.biome, seed: plot.look, bare: this.dress(plot) })),
      };
    });
    this.above.clear();
    g.sky
      .filter(n => kindOf(n) || has(n))
      .forEach((model, i) => {
        const kind = kindOf(model),
          m = kind ? planetMesh(kind, g.look + i * 31) : new THREE.Mesh(geometry(model), this.plain),
          side = i % 2 ? 1 : -1,
          far = 30 + i * 10;
        m.position.set(side * (8.5 + i * 5), 7.5 - i * 1.6, -far);
        m.scale.setScalar(2 - i * 0.35);
        m.rotation.set(0.3, g.look + i, 0.2 * side);
        this.above.add(m);
      });
    this.planet(g);
    this.build();
    this.weather.set(this.kind(), g.look, soilOf(this.pieces[0].art.tile.model));
    const high = a.y + OPENING.y * a.s;
    sky.uGate.value.set(a.x, high, a.z, g.silent ? 0 : 1);
    sky.uGateWay.value.set(Math.sin(a.ry), 0, Math.cos(a.ry));
  }
  private hang(water: THREE.Object3D, model: string): void {
    for (const b of this.blades.children) (b as THREE.Sprite).material.dispose();
    this.blades.clear();
    this.blades.position.copy(water.position);
    this.blades.rotation.copy(water.rotation);
    this.blades.scale.copy(water.scale);
    if (!has(model)) return;
    const wheel = new THREE.Mesh(geometry(model)),
      ray = new THREE.Raycaster(),
      map = (this.light ??= glow());
    for (const [x, y] of LIGHTS) {
      ray.set(new THREE.Vector3(x, y, 2), new THREE.Vector3(0, 0, -1));
      const z = ray.intersectObject(wheel)[0]?.point.z ?? 0.1,
        b = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: '#a4f5e8', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      b.position.set(x, y, z + 0.02);
      b.scale.setScalar(0.22);
      this.blades.add(b);
    }
  }
  /** The lights of the wheel, and whether its water stands. */
  dial(lit: number, open: boolean): void {
    this.want = { lit, open };
  }
  /** Light climbs the call blade: 0 dark, 1 to the tip. Follows the bells of the address. */
  call(part: number): void {
    this.climbed = THREE.MathUtils.clamp(part, 0, 1);
    this.climb();
  }
  private climb(): void {
    const own = this.blade.userData as { uFlat: { value: THREE.Vector3 }; uClimb: { value: number } },
      [foot, tip] = this.line,
      over = 0.001;
    own.uFlat.value.z = UNLIT;
    own.uClimb.value = this.climbed ? foot + (tip - foot) * this.climbed + over : foot - over;
  }
  /** Where the model glows, from its lowest point to its highest. */
  private lineOf(model: string): [number, number] {
    if (!has(model)) return [0, 0];
    const g = geometry(model),
      p = g.getAttribute('position'),
      tint = g.getAttribute('aTint');
    let foot = Infinity,
      tip = -Infinity;
    for (let i = 0; i < p.count; i++)
      if (tint.getW(i) > 0.3) {
        foot = Math.min(foot, p.getY(i));
        tip = Math.max(tip, p.getY(i));
      }
    return tip > foot ? [foot, tip] : [0, 0];
  }
  private answer(s: Site, dt: number): void {
    const to = (now: number, on: boolean) => now + THREE.MathUtils.clamp((on && !s.ground.silent ? 1 : 0) - now, -dt * 4, dt * 4);
    s.water.shine.value = to(s.water.shine.value, this.want.open);
    (this.wheel.userData as { uFlat: { value: THREE.Vector3 } }).uFlat.value.z = 0.92 * (1 - s.water.shine.value);
    this.blades.children.forEach((b, i) => {
      const m = (b as THREE.Sprite).material;
      m.opacity = to(m.opacity, i < this.want.lit);
    });
  }
  private dress(p: Plot): NonNullable<Parameters<typeof compose>[0]['bare']> {
    if (!p.seen) return { room: 9, keep: 0 };
    const base = p.land === 'high' || !p.core ? `land_${p.land}` : '';
    if (p.land === 'mark') return { core: p.core, room: 0.36, keep: 0.6 };
    if (p.core) return { base: p.land === 'high' ? base : '', core: p.core, room: 0.44, keep: 0.45 };
    if (p.land === 'open') return { room: 0.34, keep: 0.5 };
    return { base, room: p.land === 'rough' ? 0.4 : 0.38, keep: 0.6 };
  }
  private settled(p: Plot, art: Diorama): Diorama {
    if (p.faces !== undefined) for (const q of art.props) if (q.model === p.core) q.ry = p.faces;
    const grows = p.alive && GROWS[this.biome];
    if (!grows) return art;
    const [family, size] = grows,
      model = has(`${family}_1`) ? `${family}_1` : family,
      high = art.props.some(q => q.model.startsWith('land_high'));
    for (const [i, [x, z, s]] of BED.entries()) {
      const top = high && Math.hypot(x, z) < 0.2 ? 0.33 : 0,
        t = art.tile,
        c = Math.cos(t.ry),
        n = Math.sin(t.ry);
      art.props.push({ model, x, y: groundAt(t.model, x * c - z * n, x * n + z * c) + top, z, ry: i * 2.4 + p.look, s: size * s });
    }
    return art;
  }
  shine(list: number[]): void {
    this.shining = new Set(list);
    this.mark(...this.marked);
  }
  /** The rest of the planet: its round back, and the same trees and stones as far as one can see. */
  private planet(g: Ground): void {
    const biome = g.home ? 'meadow' : g.biome,
      key = `${g.home ? 'home' : biome}|${g.look}|${g.silent}|${this.lean}`;
    if (key === this.wild) return;
    this.wild = key;
    for (const c of this.beyond.children) if (c instanceof THREE.InstancedMesh) c.dispose();
    this.beyond.clear();
    const tile = g.home ? (has('plateau') ? 'plateau' : 'meadow_1') : this.pieces[0].art.tile.model,
      skinned = new THREE.Mesh(skin(tile, g.look), this.round);
    skinned.receiveShadow = true;
    skinned.position.y = 0;
    this.beyond.add(skinned);
    let s = (g.look * 2654435761) >>> 0 || 1;
    const r = () => {
        s ^= s << 13;
        s >>>= 0;
        s ^= s >>> 17;
        s ^= s << 5;
        s >>>= 0;
        return s / 4294967296;
      },
      by = new Map<string, THREE.Matrix4[]>(),
      pool: Placed[] =
        g.home && has('desert_rock_1')
          ? [
              ['desert_rock_1', 0.4],
              ['desert_rock_1', 0.6],
              ['desert_rock_2', 0.35],
              ['desert_rock_2', 0.85],
            ].map(([model, s]) => ({ model: model as string, x: 0, y: 0, z: 0, ry: 0, s: s as number }))
          : compose({ biome, seed: g.look + 3, bare: { room: 0, keep: 1.4 } }).props.filter(p => has(p.model)),
      reach = g.home ? 1.3 : 4.1;
    if (!pool.length) return;
    const place = new THREE.Matrix4(),
      turn = new THREE.Matrix4();
    for (let i = 0; i < (this.lean ? 110 : g.home ? 220 : 340); i++) {
      const a = r() * 6.283,
        d = reach + r() ** 1.5 * 9.5,
        x = Math.cos(a) * d,
        z = Math.sin(a) * d,
        p = pool[Math.floor(r() * pool.length)],
        lift = relief(x, z, g.look);
      if (lift < -0.32) continue;
      place.copy(wrap(x, z)).multiply(turn.makeTranslation(0, lift - SUNK - 0.02, 0));
      this.o.position.set(0, 0, 0);
      this.o.rotation.set(p.rx ?? 0, r() * 6.283, 0);
      this.o.scale.setScalar(p.s * (0.85 + r() * 0.7));
      this.o.updateMatrix();
      const key = `${d < 5.4 ? 'near' : 'far'} ${p.model}`;
      by.set(key, [...(by.get(key) ?? []), place.clone().multiply(this.o.matrix)]);
    }
    // what stands beyond the reach of the shadows does not have to be drawn for them either
    for (const [key, list] of by) {
      const [where, model] = key.split(' '),
        m = new THREE.InstancedMesh(geometry(model), this.plain, list.length);
      list.forEach((k, i) => m.setMatrixAt(i, k));
      m.frustumCulled = false;
      m.castShadow = where === 'near';
      m.receiveShadow = true;
      this.beyond.add(m);
    }
  }
  /** How high a thing reaches above where it stands. */
  private tall(p: Placed): number {
    const g = geometry(p.model);
    if (!g.boundingBox) g.computeBoundingBox();
    return g.boundingBox!.max.y * p.s;
  }
  /** How far a thing reaches sideways, crown and all. */
  reach(p: Placed): number {
    const g = geometry(p.model);
    if (!g.boundingBox) g.computeBoundingBox();
    const b = g.boundingBox!;
    return (Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2) * p.s;
  }
  /** The material of whatever brings a patch of ground with it. `states`: for things drawn many at a time. */
  private soil(states = true): THREE.MeshStandardMaterial {
    const color = soilOf(this.pieces[0].art.tile.model),
      key = `${color}${states}`;
    let m = this.soils.get(key);
    if (!m) this.soils.set(key, (m = outdoors(surfaceMaterial({ states, slots: { 1: color } }))));
    return m;
  }
  private build(): void {
    const s = this.site;
    if (!s) return;
    this.stale = true;
    this.marked = [-1, -1];
    for (const c of this.root.children) {
      const m = c as THREE.InstancedMesh;
      if (m.geometry.userData.levelled) m.geometry.dispose();
      m.dispose();
    }
    this.root.clear();
    this.lamps.clear();
    const marks = new Set(s.ground.marks.map(m => m.model)),
      mute = s.ground.silent ? 1 : 0,
      /** What the levelled tile is filed under: it is not drawn together with others of its kind. */ own0 = `${s.art.tile.model} levelled`,
      by = new Map<string, { m: THREE.Matrix4; dim: number; piece: Piece | null }[]>(),
      at = new THREE.Vector3(),
      put = (p: Placed, base: THREE.Matrix4, dim: number, piece: Piece | null = null, filed = p.model) => {
        if (!has(p.model)) return;
        const o = this.o;
        o.position.set(p.x, p.y, p.z);
        o.rotation.set(p.rx ?? 0, p.ry, 0);
        o.scale.setScalar(p.s);
        o.updateMatrix();
        by.set(filed, [...(by.get(filed) ?? []), { m: base.clone().multiply(o.matrix), dim, piece }]);
      };
    this.pieces.forEach((piece, n) => {
      const { plot, art } = piece,
        dark = plot.seen || n === 0 ? 0 : 0.72;
      put(art.tile, piece.at, dark, piece, n === 0 && s.arena ? own0 : art.tile.model);
      if (n === 0) {
        put(art.gate, piece.at, 0);
        if (art.blade) put(art.blade, piece.at, 0);
      }
      if (!plot.seen && n) {
        const v = `land_mist_${1 + (plot.look % 2)}`;
        if (has(v)) put({ model: v, x: 0, y: 0.03, z: 0, ry: ((plot.look % 6) * Math.PI) / 3, s: 1 }, piece.at, 0);
        return;
      }
      // what stands on a field of battle is cover: none of it may be left out
      const field = n === 0 ? s.arena : undefined;
      art.props.forEach((p, i) => {
        if (!has(p.model)) return;
        if ((this.lean && !field && p.s <= 0.9 && i % 2) || (s.ground.home && OURS_AT_HOME.has(p.model))) return;
        if (!field?.cover.has(p) && !marks.has(p.model) && s.clear.length) {
          at.set(p.x, p.y, p.z).applyMatrix4(piece.at);
          const w = this.reach(p) * 0.8,
            top = at.y + this.tall(p);
          // beside a field only what stands in the way of the picture goes: a circle with a height
          if (s.clear.some(([x, z, r, above]) => (!field || above !== undefined) && top > (above ?? -9) && Math.hypot(at.x - x, at.z - z) < r + w)) return;
        }
        put(p, piece.at, 0);
      });
      if (!mute)
        for (const l of art.lights) {
          at.set(l.x, l.y, l.z).applyMatrix4(piece.at);
          this.lamps.add(at.x, at.y, at.z, l.reach, l.color);
        }
    });
    for (const [filed, list] of by) {
      const levelled = filed === own0,
        model = levelled ? s.art.tile.model : filed,
        src = levelled ? (s.levelled ??= s.arena!.level.picture(geometry(model))) : geometry(model),
        g = new THREE.BufferGeometry();
      g.userData.levelled = levelled;
      g.name = src.name;
      g.setIndex(src.index);
      for (const k of Object.keys(src.attributes)) g.setAttribute(k, src.attributes[k]);
      const st = new Float32Array(list.length * 4);
      list.forEach((e, i) => st.set([mute, e.dim, 0, -99], i * 4));
      g.setAttribute('aState', new THREE.InstancedBufferAttribute(st, 4));
      const own = model === s.art.gate.model ? this.wheel : model === s.art.blade?.model ? this.blade : /^(land|work)_/.test(model) ? this.soil() : this.live,
        m = new THREE.InstancedMesh(g, own, list.length);
      list.forEach((e, i) => {
        m.setMatrixAt(i, e.m);
        if (e.piece) e.piece.tile = { mesh: m, i };
      });
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      this.root.add(m);
    }
    this.mark(...this.marked);
    this.line = this.lineOf(s.art.blade?.model ?? '');
    this.climb();
  }
  /**
   * Height of the ground anywhere on the nineteen hexagons. They lie on a round planet, so they tilt, and the edge of one can lie over the
   * edge of the next: the highest counts.
   */
  height(x: number, z: number): number {
    let best = -9;
    const v = new THREE.Vector3();
    for (const p of this.pieces) {
      under(p.back, x, z, v);
      if (hexDist(v.x, v.z) > 0.78) continue;
      const t = p.art.tile,
        c = Math.cos(t.ry),
        n = Math.sin(t.ry),
        field = p === this.pieces[0] ? this.site?.arena : undefined;
      best = Math.max(best, v.setY(field ? field.level.at(v.x, v.z) : groundAt(t.model, v.x * c - v.z * n, v.x * n + v.z * c)).applyMatrix4(p.at).y);
    }
    return best;
  }
  /** Which hexagon is under a ray, or -1. */
  pick(ray: THREE.Ray): number {
    let best = -1,
      near = Infinity;
    const r = new THREE.Ray(),
      v = new THREE.Vector3();
    this.pieces.forEach((p, i) => {
      r.copy(ray).applyMatrix4(p.back);
      const t = -(r.origin.y - 0.05) / r.direction.y;
      if (!(t > 0) || t > near) return;
      r.at(t, v);
      if (hexDist(v.x, v.z) < EDGE + 0.015) {
        near = t;
        best = i;
      }
    });
    return best;
  }
  /** The middle of a hexagon, a little above the ground. */
  centre(i: number, up = 0): THREE.Vector3 {
    const p = this.pieces[i];
    return p ? new THREE.Vector3(0, up, 0).applyMatrix4(p.at) : new THREE.Vector3();
  }
  corners(i: number): THREE.Vector3[] {
    const p = this.pieces[i];
    return p ? Array.from({ length: 6 }, (_, k) => new THREE.Vector3(Math.cos(((k + 0.5) * Math.PI) / 3) * CORNER, 0.05, Math.sin(((k + 0.5) * Math.PI) / 3) * CORNER).applyMatrix4(p.at)) : [];
  }
  mark(hover: number, held: number): void {
    this.marked = [hover, held];
    for (const [mesh, i, y] of [
      [this.rim, hover, 0.05],
      [this.pick0, held, 0.055],
    ] as const) {
      const p = this.pieces[i];
      mesh.visible = !!p;
      if (p) mesh.matrix.copy(p.at).multiply(this.m.makeTranslation(0, y, 0));
    }
    this.pieces.forEach((p, i) => {
      if (!p.tile) return;
      const a = p.tile.mesh.geometry.getAttribute('aState') as THREE.InstancedBufferAttribute,
        v = i === held ? 0.9 : i === hover ? 0.55 : this.shining.has(i) ? 0.4 : 0;
      if (a.getZ(p.tile.i) !== v) {
        a.setZ(p.tile.i, v);
        a.needsUpdate = true;
      }
    });
  }
  /** Show what a building would look like, before anything is paid. */
  preview(i: number, model: string): void {
    this.ghost.clear();
    const p = this.pieces[i];
    if (!p || !has(model)) return;
    const y = groundAt(p.art.tile.model, 0, 0),
      base = p.at.clone().multiply(new THREE.Matrix4().makeTranslation(0, y, 0));
    for (const [name, at] of [[model, new THREE.Matrix4()] as const, ...partsOf(model).map(k => [k.model, k.at] as const)]) {
      const m = new THREE.Mesh(geometry(name), name === model ? this.soil(false) : this.plain);
      m.castShadow = m.receiveShadow = true;
      m.applyMatrix4(at.clone().premultiply(base));
      this.ghost.add(m);
    }
  }
  /** Make room for people. */
  makeRoom(spots: Circle[]): void {
    if (!this.site || (!spots.length && !this.site.clear.length)) return;
    this.site.clear = spots;
    this.build();
  }
  /** The gate opens: its water jumps. */
  ring(strength = 1): void {
    if (this.site) this.site.water.stir.value = strength;
    this.works.startle();
  }
  tick(dt: number): void {
    const s = this.site,
      stir = s?.water.stir.value ?? 0;
    if (s) this.answer(s, dt);
    sky.uGate.value.w = s && !s.ground.silent ? s.water.shine.value * (1 + stir * 2.2) : 0;
    if (this.stale && s) {
      this.stale = false;
      const g = s.ground;
      this.works.set(
        { patches: this.pieces, biome: g.biome, look: g.look, silent: g.silent, home: g.home, stage: s.clear, level: s.arena?.level },
        soilOf(this.pieces[0].art.tile.model),
      );
    }
    this.weather.tick(dt, this.calm);
    this.works.tick(dt, eye.uReach.value);
    // lightning: the sky itself lights up. Whoever sets the time of day sets this light again for every picture
    const fill = this.weather.flash > 0.01 ? this.scene.children.find(o => o instanceof THREE.HemisphereLight) : undefined;
    if (fill) fill.intensity += this.weather.flash * 2.6;
    s?.water.tick(dt);
    for (const m of this.above.children) {
      m.rotation.y += dt * 0.01;
      if (m instanceof THREE.InstancedMesh) lightPlanet(m, shared.uSun.value);
    }
  }
}
export { ROUND };
