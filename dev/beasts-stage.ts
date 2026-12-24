// The creatures on the real stage: beasts.html?stage&foe=jack&n=2&biome=works. My own pack is loaded last, because older packs still hold
// creatures with the same names.
//   &arm weapons up   &t=0.7 time of day   &near=1 closer or further   &after=2 seconds to wait   &team=idris,peg   &shoot=0.5 they
//   attack, so many seconds ago   &down=1 how many of them have fallen   &yaw= &pitch= &dist= &face=jack: only portraits
import { newGame } from '../src/core/game.ts';
import { CELLS } from '../src/core/hex.ts';
import type { BiomeId, CrewId } from '../src/core/ids.ts';
import { named } from '../src/core/people.ts';
import { Beast } from '../src/view/beast.ts';
import { loadPack } from '../src/view/models.ts';
import { Theatre } from '../src/view/theatre.ts';

const q = new URLSearchParams(location.search), num = (k: string, d: number) => +(q.get(k) ?? d);
const get = (f: string) => fetch(`/art/${f}`).then(r => { if (!r.ok) throw new Error(f); return r.blob(); });
const canvas = document.getElementById('c') as HTMLCanvasElement;
canvas.style.cssText = 'width:100%;height:100%';
const th = new Theatre(canvas);
th.calm = true;
th.quality = 'high';
const packs = Object.keys(import.meta.glob('../tools/art/models/*.ts')).map(p => p.split('/').pop()!.replace('.ts', '')).filter(p => p !== 'beasts');
const first = ['gate', 'earth', 'people'];
await th.load(get, first, () => {});
await th.more(get, packs.filter(p => !first.includes(p)), () => {});
await get('beasts.bin').then(loadPack);
th.use('high');

const s = newGame(num('seed', 4)), page = window as unknown as { __ready: boolean };
if (q.has('face')) {
  const row = document.createElement('div');
  row.style.cssText = 'position:fixed;inset:0;display:flex;flex-wrap:wrap;gap:12px;padding:12px;background:#0d1316';
  for (const id of q.get('face')!.split(',')) {
    const i = new Image();
    i.src = id === 'peg' ? th.portraits.of(named('peg' as CrewId)) : th.portraits.face(id);
    i.style.cssText = 'width:200px;height:220px;background:#22302c';
    row.append(i);
  }
  document.body.append(row);
  await new Promise(r => setTimeout(r, 400));
  page.__ready = true;
} else {
  th.time(num('t', 0.7), 99);
  th.day = num('t', 0.7);
  const LAND = ['gate', 'mark', 'rich', 'open', 'high', 'old', 'open', 'rich', 'open', 'rough', 'high', 'open', 'seam', 'rich', 'old', 'open', 'rough', 'open', 'high'] as const;
  const plots = CELLS.slice(0, 19).map(([a, b], i) => ({ q: a, r: b, look: num('look', 7) + i * 131, land: LAND[i], seen: true, core: LAND[i] === 'mark' ? 'great_bell' : '' }));
  th.land.show({ home: false, biome: (q.get('biome') ?? 'meadow') as BiomeId, look: num('look', 7), silent: false, marks: [], sky: ['globe_salt_1', 'globe_giant_2'], plots });
  th.abroad(false);
  Beast.ground = (x, z) => th.company.floor.height(x, z);
  const team = q.get('team')?.split(',').map(id => s.crew.find(c => c.id === id) ?? named(id as CrewId)) ?? s.crew.slice(0, 3);
  th.company.enter(team, true);
  if (q.has('foe')) th.company.meet(q.get('foe')!, num('n', 1));
  if (q.has('arm')) th.company.arm(true);
  th.toWorld(num('near', 1));
  const aim: Record<string, number> = {};
  for (const k of ['yaw', 'pitch', 'dist', 'y']) if (q.has(k)) aim[k] = num(k, 0);
  th.close.to(aim);
  th.close.to({}, true);
  // let everybody walk to their places, and then as long as was asked for; nothing is drawn until the end
  const draw = th.film.render;
  th.film.render = () => {};
  for (let k = 0; k < 7; k++) th.frame(1);
  for (const p of th.company.theirs().slice(0, num('down', 0))) p.fall(true);
  if (q.has('talk')) for (const p of th.company.theirs()) p.talk(true);
  for (let k = 0; k < num('after', 1) * 20; k++) th.frame(0.05);
  if (q.has('shoot')) {
    for (const p of th.company.theirs()) p.once('shoot');
    for (let k = 0; k < num('shoot', 0.5) * 30; k++) th.frame(1 / 30);
  }
  th.film.render = draw;
  let n = 0;
  const f = (): void => {
    th.frame(0.001);
    if (++n < 2) { requestAnimationFrame(f); return; }
    const gl = th.film.renderer.getContext(); // wait until it has really been drawn
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    page.__ready = true;
  };
  f();
}
