// Creatures with a skeleton of their own, and people next to them for the scale.
//   ?show=model:what:seconds:turn,...    what is a movement (idle, walk, aim, die, talk, fix), or one with a moment in it: aim>shoot,
//                                        idle>hit_chest, die>get_up. Seconds count from that moment. A person is suit_m*face_idris.
//   &d=distance &y=height &x= &up= &fov= &gap= &side=     where the camera is
//   ?stage puts them on the real stage, see beasts-stage.ts
//   &look=x,y,z  what they look at   &hold=sidearm (needs &packs=people,beasts)   &talk   &pace=1.5 metres a second   &night=0..1   &shot for stills   &packs=people,beasts   &bare: no floor
import * as THREE from 'three';
import { Actor } from '../src/view/actor.ts';
import { Beast } from '../src/view/beast.ts';
import { ambient, Film } from '../src/view/film.ts';
import { geometry, loadPack } from '../src/view/models.ts';
import { loadMoves } from '../src/view/moves.ts';
import { loadFaces, loadSurfaces, shared, surfaceMaterial } from '../src/view/surface.ts';

if (new URLSearchParams(location.search).has('stage')) { await import('./beasts-stage.ts'); await new Promise(() => {}); }
const q = new URLSearchParams(location.search), num = (k: string, d: number) => +(q.get(k) ?? d), still = q.has('shot');
const get = (f: string) => fetch(`/art/${f}`).then(r => r.blob()), canvas = document.getElementById('c') as HTMLCanvasElement;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(num('fov', 24), innerWidth / innerHeight, 0.05, 90);
const film = new Film(canvas, scene, cam);
film.size(innerWidth, innerHeight, still ? 1 : Math.min(devicePixelRatio, 2));
const show = (q.get('show') ?? 'foe_jack:idle:1:0.4').split(',').map(s => s.split(':'));
const packs = (q.get('packs') ?? (show.some(([n]) => n.includes('*')) ? 'people,beasts' : 'beasts')).split(',');
await Promise.all([loadSurfaces(get), get('faces.webp').then(loadFaces), get('moves.bin').then(loadMoves)]);
for (const p of packs) await get(`${p}.bin`).then(loadPack);

scene.background = new THREE.Color('#2c343b');
scene.environment = ambient(film.renderer);
scene.environmentIntensity = 0.6;
shared.uNight.value = num('night', 0.25);
shared.uSun.value.set(-0.45, 0.62, 0.64).normalize();
shared.uSunColor.value.set(1.15, 0.98, 0.78);
const dim = 1 - 0.75 * Math.max(0, num('night', 0.25) - 0.25), wide = Math.max(4, num('d', 7) * 0.7);
const key = new THREE.DirectionalLight('#ffe6c4', 3.1 * dim), rim = new THREE.DirectionalLight('#8fc6ff', 1.7);
key.position.set(-3, 4.6, 4.2).multiplyScalar(3); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.normalBias = 0.012;
Object.assign(key.shadow.camera, { left: -wide, right: wide, top: wide, bottom: -wide, far: 60 });
rim.position.set(3.5, 3, -4);
scene.add(key, rim, new THREE.HemisphereLight('#a9c4d8', '#4a4038', 0.7 * dim));
const floor = new THREE.Mesh(new THREE.CircleGeometry(24, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#3d454b', roughness: 0.95 }));
floor.receiveShadow = true;
if (!q.has('bare')) scene.add(floor);

const CREW: Record<string, string[]> = { idris: ['#a8714a', '#2a211c', '#c2622d', '#f0d9a8', '#5a3a22'], pilar: ['#d9a27c', '#3a2417', '#4c7a52', '#e8e2cf', '#5a3a22'], maud: ['#e6b899', '#d9d6cf', '#5b6f86', '#d8b45a', '#4a7a96'] };
const target = q.get('look')?.split(',').map(Number), all: { tick(dt: number): void; root: THREE.Group; speed: number }[] = [];
const gaps = q.get('gap')?.split('/').map(Number) ?? [1.4], place = show.map((_, i) => show.slice(0, i).reduce((n, _s, k) => n + gaps[Math.min(k, gaps.length - 1)], 0));
show.forEach(([names, act = 'idle', at = '1', turn = '0.35'], i) => {
  const parts = names.split('*'), g = geometry(parts[0]), [base, once] = act.split('>');
  let a: Actor | Beast;
  if (g.userData.base === 'beast') {
    a = new Beast(g, i * 3 + num('seed', 1));
    if (q.has('hold')) {
      a.equip('it', geometry(`tool_${q.get('hold')}_m`), surfaceMaterial({ wind: 0, figure: true, scale: 2.4 }));
      a.hold('it');
    }
  }
  else {
    const l = CREW[parts.at(-1)!.split('_').pop()!] ?? CREW.idris, face = { value: new THREE.Vector4() }, slots = { 1: l[0], 2: l[1], 3: l[2], 4: l[3], 6: l[4], 7: '#4b5055' };
    const mat = surfaceMaterial({ wind: 0, figure: true, person: true, slots, scale: 2.4 });
    (mat.userData as { uAct: unknown }).uAct = face;
    a = new Actor(g.userData.rest as number[], parts.map(n => ({ geometry: geometry(n), material: mat })), face, i * 3 + 1);
  }
  a.root.position.x = place[i] - place.at(-1)! / 2; a.root.rotation.y = +turn;
  if (q.has('talk')) a.talking = true;
  if (target) a.look = new THREE.Vector3(...(target as [number, number, number]));
  scene.add(a.root);
  // run it up to the moment that was asked for; whoever walks arrives at its place just then
  const walks = /^(walk|jog)/.test(base), pace = num('pace', base === 'jog' ? 2.4 : 1.5), before = once ? (base === 'die' ? 5 : 2.4) : base === 'die' ? 1.5 : 2, total = before + +at, h = 1 / 60;
  const way = new THREE.Vector3(Math.sin(+turn), 0, Math.cos(+turn)), end = a.root.position.clone();
  if (base === 'die') a.play('idle'); else a.play(base);
  if (still) for (let s = 0; s < total; s += h) {
    if (walks) a.root.position.copy(end).addScaledVector(way, -pace * (total - s - h));
    if (base === 'die' && !once && s >= before && a.doing !== 'die') { a.play('die'); a.eyes = 1; }
    if (once && base === 'die' && a.doing === 'idle' && s < before) { a.play('die'); a.eyes = 1; }
    if (once && s >= before && s - h < before) { if (once === 'get_up') { a.eyes = null; a.play('get_up'); } else a.over(once); }
    a.tick(h);
  }
  all.push(Object.assign(a, { speed: walks && !still ? pace : 0 }) as unknown as (typeof all)[number]);
});
const y = num('y', 1), d = num('d', 7), s = num('side', 0);
cam.position.set(num('x', 0) + Math.sin(s) * d, y + num('up', 0.12) * d, Math.cos(s) * d);
cam.lookAt(num('x', 0), y, 0); cam.updateMatrixWorld();
console.log(show.map(([m]) => `${m} ${m.split('*').reduce((k, g) => k + geometry(g).index!.count / 3, 0)}`).join(', '));
const clock = new THREE.Timer();
let n = 0;
function frame(): void {
  clock.update();
  const dt = still ? 0.0001 : Math.min(0.1, clock.getDelta());
  shared.uTime.value += dt;
  if (!still) for (const a of all) { a.root.position.x += Math.sin(a.root.rotation.y) * a.speed * dt; a.root.position.z += Math.cos(a.root.rotation.y) * a.speed * dt; if (a.root.position.length() > 9) a.root.rotation.y += dt * 1.5; a.tick(dt); }
  film.render(dt);
  if (++n < 3 || !still) requestAnimationFrame(frame); else (window as unknown as { __ready: boolean }).__ready = true;
}
frame();
