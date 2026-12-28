// Look at models up close. Open with `npm run dev`, or shoot it with tools/shoot.mjs.
//   ?models=lantern_1,lantern_cap_1   these models in a row, on a plain floor. A prefix shows every model that starts with it: ?models=lantern*
//   ?biome=lantern                    three whole worlds made from the recipe      &marks=great_bell   with landmarks
//   ?biome=meadow&battle              one planet with the field of a battle on it, the field as text beside it: . open, o low, # tall, B the blade
//                                     &seed=7 which planet   &pitch=89.9 from straight above   &front from in front of the gate
//                                     &grid=reach the ground one of us can walk to   &grid=shields what covers one hexagon   &grid=free or blocked a line of sight
//   ?biome=meadow&battle&squad&front   three of ours and four wardens on that field. One walks, one lies, one is carried
//                                     &at=1.5 seconds into the walk   &shot_at=0.55 seconds into a shot
//   ?figures=body_vanguard            people, coloured in like the game does       (same as models, but with coat, skin and hair colours)
// Shared: &t=0.8 time of day (0 dawn, 0.5 noon, 1 dusk, 1.4 night)  &spin=30 turn it  &zoom=1.5 closer  &pitch=35 camera angle  &shot for stills
import * as THREE from 'three';
import { Dust, Sun, makeGiant, makeSky } from '../src/view/space.ts';
import { Film, ambient } from '../src/view/film.ts';
import { geometry, groundAt, loadPack, modelNames } from '../src/view/models.ts';
import { loadFaces, loadSurfaces, shared, surfaceMaterial } from '../src/view/surface.ts';
import { compose, type Placed } from '../src/view/diorama.ts';
import { recipeFor } from '../src/view/recipes/index.ts';
import { Lamps } from '../src/view/lamps.ts';
import { Water } from '../src/view/water.ts';
import type { BiomeId } from '../src/core/ids.ts';
import { GATE, HEXES, OUR_START, WAY_OUT, hexAt, makeField, next, path, reach as reachOf, steps, theirStart } from '../src/core/battle/field.ts';
import { cover, sees } from '../src/core/battle/sight.ts';
import { Grid, type Mark } from '../src/view/grid.ts';
import { loadMoves } from '../src/view/moves.ts';
import { modelsFor, ON_WORLD, type Someone } from '../src/view/figures.ts';
import type { Floor } from '../src/view/floor.ts';
import { Squad } from '../src/view/squad.ts';
import { arena } from '../src/view/arena.ts';

const q = new URLSearchParams(location.search), num = (k: string, d: number) => +(q.get(k) ?? d), t = num('t', 0.74), still = q.has('shot'), spin = (num('spin', 0) * Math.PI) / 180;
const get = (f: string) => fetch(`/art/${f}`).then(r => { if (!r.ok) throw new Error(`${f} ${r.status}`); return r.blob(); });
const canvas = document.getElementById('c') as HTMLCanvasElement, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, innerWidth / innerHeight, 0.02, 200), film = new Film(canvas, scene, cam); film.size(innerWidth, innerHeight, still ? 1 : Math.min(devicePixelRatio, 2));
const packs = Object.keys(import.meta.glob('../tools/art/models/*.ts')).map(p => p.split('/').pop()!.replace('.ts', '')); await Promise.all([loadSurfaces(get), get('faces.webp').then(loadFaces), get('moves.bin').then(loadMoves), ...packs.map(p => get(`${p}.bin`).then(loadPack).catch(e => console.log(`pack ${p}: ${e.message}`)))]);
scene.environment = ambient(film.renderer); scene.environmentIntensity = 0.5; const sky = makeSky(); scene.add(sky);
let squad: Squad | null = null;
const lamps = new Lamps(); scene.add(lamps.mesh); let reach = 1, grid: Grid | undefined;
const mesh = (name: string, mat: THREE.Material) => { const m = new THREE.Mesh(geometry(name), mat); m.castShadow = m.receiveShadow = true; return m; }, waters: Water[] = [];
if (q.has('battle')) {
  const mat = surfaceMaterial(), seed = num('seed', 7), field = makeField(seed), d = compose({ biome: (q.get('biome') ?? 'meadow') as BiomeId, seed }), a = arena(d, field, seed, (q.get('biome') ?? 'meadow') as BiomeId);
  const put = (p: Placed) => { const m = mesh(p.model, mat); m.position.set(p.x, p.y, p.z); m.rotation.set(p.rx ?? 0, p.ry, 0); m.scale.setScalar(p.s); scene.add(m); return m; };
  put(d.tile); a.props.forEach(put); put(a.blade); const w = new Water(); put(a.gate).add(w.mesh); waters.push(w); for (const l of a.lights) lamps.add(l.x, l.y, l.z, l.reach, l.color);
  reach = 1.2; const p = (num('pitch', q.has('front') ? 34 : 89.9) * Math.PI) / 180, dist = 3.1 / num('zoom', 1), way = d.gate.ry + spin, mid = a.at[HEXES.findIndex(([x, y]) => x === 0 && y === 0)];
  const want = q.get('grid'); let focus = -1;
  if (want) {
    grid = new Grid(a.at, field); grid.calm = still; scene.add(grid.root);
    const marks: Mark[] = HEXES.map(() => 'none'), foes = theirStart(field, seed, 4), me = OUR_START[1], sidesOf = (i: number) => next(i).map(n => (n < 0 ? 0 : field.kind[n]));
    const walk = reachOf(field, me, 8, i => !foes.includes(i));
    if (want === 'reach') {
      for (const [i, n] of walk) if (n > 0) marks[i] = foes.some(f => sees(field, f, i) && cover(field, i, f) === 0) ? 'danger' : n <= 4 ? 'near' : 'far';
      for (const i of WAY_OUT) marks[i] = 'way';
      for (const f of foes) marks[f] = 'aim';
      const goal = [...walk].filter(([i, n]) => n === 4 && marks[i] === 'near')[0]?.[0] ?? me;
      grid.show(marks, goal, me); grid.way(path(field, me, goal, i => !foes.includes(i)));
    } else if (want === 'shields') {
      const kinds = (i: number) => new Set(sidesOf(i).filter(Boolean)).size, apart = (i: number) => next(i).every(n => !GATE.includes(n));
      const best = HEXES.map((_, i) => i).filter(i => !field.kind[i] && apart(i)).sort((x, y) => kinds(y) - kinds(x) || HEXES[y][1] - HEXES[x][1])[0];
      grid.show(marks, best, -1); grid.shields(best, sidesOf(best)); focus = best;
    } else {
      const free = want === 'free', open = HEXES.map((_, i) => i).filter(i => !field.kind[i]);
      const pair = open.filter(i => HEXES[i][1] >= 1).flatMap(from => open.map(to => [from, to])).find(([from, to]) => steps(from, to) === 5 && sees(field, from, to) === free && GATE.every(g => steps(from, g) + steps(g, to) > 6)) ?? [me, foes[0]];
      marks[pair[1]] = 'aim';
      grid.show(marks, -1, pair[0]); grid.line(pair[0], pair[1], free);
    }
  }
  const eye = a.at[focus] ?? mid; cam.position.set(eye.x + Math.sin(way) * Math.cos(p) * dist, eye.y + Math.sin(p) * dist, eye.z + Math.cos(way) * Math.cos(p) * dist); cam.lookAt(eye.x, eye.y, eye.z);
  if (q.has('squad')) { const near = a.at[hexAt(0, 0)]; cam.position.x += near.x - eye.x; cam.position.z += near.z - eye.z; cam.lookAt(near.x, near.y, near.z); }
  if (q.has('squad')) {
    const tc = Math.cos(d.tile.ry), tn = Math.sin(d.tile.ry), height = (x: number, z: number) => groundAt(d.tile.model, x * tc - z * tn, x * tn + z * tc), c = Math.cos(d.gate.ry), n = Math.sin(d.gate.ry);
    const floor: Floor = { scene, ready: true, size: ON_WORLD, facing: d.gate.ry, gain: 1, invaded: false, ours: [], theirs: [], height, spot: (side, out) => { const x = d.gate.x + side * c + out * n, z = d.gate.z - side * n + out * c; return new THREE.Vector3(x, height(x, z), z); }, tops: () => height, clear: () => {}, stir: () => {}, door: () => {} };
    const crew = (id: string, role: Someone['role'], coat: string): Someone => ({ id, role, look: { skin: '#c68a63', hair: '#2a211c', coat, trim: '#f0d9a8', style: 1, head: 0.4, extra: '' } });
    // the walk goes to &to=q,r, round whatever lies between
    const open = HEXES.map((_, i) => i).filter(i => !field.kind[i] && HEXES[i][1] >= 1), far = (i: number, j: number) => { const [x, y] = HEXES[i], [u, v] = HEXES[j]; return Math.max(Math.abs(x - u), Math.abs(y - v), Math.abs(x + y - u - v)); };
    const from = OUR_START[0], [tq, tr] = (q.get('to') ?? '2,2').split(',').map(Number), way = path(field, from, hexAt(tq, tr));
    const wardens = theirStart(field, seed, 4).sort((i, j) => HEXES[i][1] - HEXES[j][1]), taken = new Set([...way, ...wardens]), free = open.filter(i => !taken.has(i) && HEXES[i][1] >= 2), clear = (i: number) => next(i).every(n => n < 0 || !field.kind[n]), carrier = free.find(i => clear(i) && far(i, from) >= 2)!, lying = free.find(i => far(i, carrier) === 1)!;
    const s = (squad = new Squad(floor, a.at)), warden = modelsFor('bailiffs'), shooter = free.find(i => i !== carrier && i !== lying && far(i, carrier) >= 3)!;
    s.place([{ id: 'ada', side: 'ours', hex: from, model: crew('ada', 'vanguard', '#c2622d') }, { id: 'ben', side: 'ours', hex: carrier, model: crew('ben', 'medic', '#3f7d8c') }, { id: 'cyn', side: 'ours', hex: shooter, model: crew('cyn', 'pathfinder', '#6f8a3a') },
      { id: 'dov', side: 'ours', hex: lying, model: crew('dov', 'wright', '#8a5a9a'), down: true }, ...wardens.map((hex, i) => ({ id: `foe${i + 1}`, side: 'theirs' as const, hex, model: warden[i % warden.length], down: i === 3 }))]);
    const fallen = s['members'].get('foe4')!.piece; fallen.put(fallen.root.position.clone(), d.gate.ry + Math.PI / 2); // across the view, so that it shows that this one lies
    let time = 0; const run = (seconds: number) => { for (let t = 0; t < seconds - 1e-6; t += 1 / 60) { time += 1 / 60; shared.uTime.value = time; s.tick(1 / 60); } };
    void s.lift('ben', 'dov'); run(2);
    void s.walk('ada', way); const moment = num('at', 1.5), shot = q.has('shot_at') ? num('shot_at', 0.55) : 0;
    run(moment - shot); if (shot) { void s.shoot('cyn', 'foe1', true); run(shot); }
    console.log(`walk ${way.map(h => HEXES[h].join(',')).join(' ')}`);
  }
  // the rows as they are seen with the front of the gate at the bottom
  const rows = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5].map(r => { const line = Array(21).fill(' '); HEXES.forEach(([x, y], i) => { if (y === r) line[10 + (a.mirror ? -1 : 1) * (2 * x + y)] = i === field.blade ? 'B' : '.o#'[field.kind[i]]; }); return line.join(''); });
  const text = document.createElement('pre'); text.textContent = `${q.get('biome') ?? 'meadow'}, seed ${seed}${a.mirror ? ', mirrored' : ''}\n\n${rows.join('\n')}\n\n. open  o low  # tall  B blade`; text.style.cssText = 'position:fixed;left:16px;top:8px;margin:0;font:16px/1.25 monospace;color:#fff;text-shadow:0 1px 2px #000'; if (!q.has('squad')) document.body.append(text);
} else if (q.has('biome')) {
  const mat = surfaceMaterial(), dust = new Dust(); scene.add(makeGiant(), dust.mesh); const biome = q.get('biome') as BiomeId, marks = q.get('marks')?.split(',').map(model => ({ model }));
  [[0, 0], [1, 0], [0, 1], [-1, 1]].slice(0, num('n', 3)).forEach(([a, b], i) => { const d = compose({ biome, seed: num('seed', 7) + i * 31, marks }), g = new THREE.Group(); g.position.set(1.73205 * (a + b / 2) - 0.87, 0, 1.5 * b - 0.6); const put = (p: Placed) => { const m = mesh(p.model, mat); m.position.set(p.x, p.y, p.z); m.rotation.set(p.rx ?? 0, p.ry, 0); m.scale.setScalar(p.s); g.add(m); return m; }; put(d.tile); d.props.forEach(put); if (d.blade) put(d.blade); const w = new Water(); put(d.gate).add(w.mesh); waters.push(w); for (const l of d.lights) lamps.add(g.position.x + l.x, l.y, g.position.z + l.z, l.reach, l.color); scene.add(g); if (i === 0) console.log(`${d.props.length} things on the first world, ${[...new Set(d.props.map(p => p.model))].join(', ')}`); }); void recipeFor;
  reach = 1.9; const p = (num('pitch', 42) * Math.PI) / 180, dist = 6.4 / num('zoom', 1); cam.position.set(Math.sin(spin) * Math.cos(p) * dist, Math.sin(p) * dist, Math.cos(spin) * Math.cos(p) * dist); cam.lookAt(0, -0.05, 0.05);
} else {
  const figures = q.has('figures'), want = (q.get('models') ?? q.get('figures') ?? '*').split(','), all = modelNames(), names = want.flatMap(w => (w.endsWith('*') ? all.filter(n => n.startsWith(w.slice(0, -1))) : all.includes(w) ? [w] : (console.log(`no model called ${w}`), [])));
  const mat = surfaceMaterial(figures ? { slots: { 1: '#c98f68', 2: '#3a2417', 3: '#c2622d', 4: '#f0d9a8', 5: '#b8392f' }, wind: 0 } : {}), list = names.map(n => { const g = geometry(n); g.computeBoundingBox(); return { n, b: g.boundingBox!.clone() }; }); const cell = Math.max(0.05, ...list.map(o => Math.max(o.b.max.x - o.b.min.x, (o.b.max.z - o.b.min.z) * 0.9))) * 1.12, tall = Math.max(...list.map(o => o.b.max.y - Math.max(-0.2, o.b.min.y))), cols = Math.max(1, Math.min(list.length, Math.ceil(Math.sqrt(list.length * Math.max(1, (innerWidth / innerHeight) * (tall / cell) * 0.9))))), rows = Math.ceil(list.length / cols);
  const depth = Math.max(cell, tall * 1.15), labels: { e: HTMLElement; p: THREE.Vector3 }[] = []; list.forEach((o, i) => { const m = mesh(o.n, mat), x = ((i % cols) - (cols - 1) / 2) * cell, z = (Math.floor(i / cols) - (rows - 1) / 2) * depth; m.position.set(x, -Math.max(-0.3, Math.min(0, o.b.min.y)) * 0, z); m.rotation.y = spin; scene.add(m); const e = document.createElement('i'); e.textContent = o.n; document.body.append(e); labels.push({ e, p: new THREE.Vector3(x, Math.min(0, o.b.min.y) * 0, z + cell * 0.42) }); });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#4a5552', roughness: 1 })); floor.position.y = Math.min(0, ...list.map(o => (o.b.min.y < -0.3 ? o.b.min.y : 0))) - 0.002; floor.receiveShadow = true; scene.add(floor);
  const w = cols * cell, h = rows * depth, p = (num('pitch', 24) * Math.PI) / 180, fov = Math.tan((cam.fov * Math.PI) / 360), dist = Math.max((h * Math.sin(p) + tall * Math.cos(p)) / 2 / fov, w / 2 / (fov * cam.aspect)) * 1.12 / num('zoom', 1) + depth * 0.4; cam.position.set(0, tall * 0.42 + Math.sin(p) * dist, Math.cos(p) * dist); cam.lookAt(0, tall * 0.42, 0); reach = Math.max(w, h) * 0.75; cam.updateMatrixWorld(); for (const l of labels) { const v = l.p.clone().project(cam); l.e.style.left = `${((v.x + 1) / 2) * innerWidth}px`; l.e.style.top = `${((1 - v.y) / 2) * innerHeight}px`; } console.log(list.map(o => `${o.n} ${(geometry(o.n).index!.count / 3) | 0} tris, ${(o.b.max.y - Math.max(-0.2, o.b.min.y)).toFixed(2)} tall`).join('; '));
}
const sun = new Sun(still ? 1536 : 3072, reach * 1.25); scene.add(sun.light, sun.light.target, sun.fill); sun.set(t); const clock = new THREE.Timer(); let frames = 0;
function frame() { clock.update(); const dt = clock.getDelta(); shared.uTime.value += squad ? (still ? 0 : dt) : still ? 0.4 : dt; if (!still) squad?.tick(dt); waters.forEach(w => w.tick(dt)); grid?.tick(dt); film.render(dt); if (++frames < 2 || !still) requestAnimationFrame(frame); else (window as any).__ready = true; }
frame();
