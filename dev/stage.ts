// The whole stage with made-up people.  ?at=world&biome=lantern&foe=bailiffs&n=3   ?at=station   ?at=home   ?at=map   &t=0.7 time of day  &near=1  &faces
import { Theatre } from '../src/view/theatre.ts';
import { named, recruitFromEarth } from '../src/core/people.ts';
import { newGame } from '../src/core/game.ts';
import { ROOMS } from '../src/content/rooms.ts';
import { CELLS } from '../src/core/hex.ts';
import type { BiomeId } from '../src/core/ids.ts';
const q = new URLSearchParams(location.search), num = (k: string, d: number) => +(q.get(k) ?? d), get = (f: string) => fetch(`/art/${f}`).then(r => { if (!r.ok) throw new Error(f); return r.blob(); });
const th = new Theatre(document.getElementById('c') as HTMLCanvasElement); th.calm = true; th.quality = 'high'; const packs = Object.keys(import.meta.glob('../tools/art/models/*.ts')).map(p => p.split('/').pop()!.replace('.ts', '')); const first = ['gate', 'earth', 'people']; await th.load(get, first, () => {}); await th.more(get, packs.filter(p => !first.includes(p)), () => {}); if (q.has('timing')) { const c = th.company as any, was = c.survey.bind(c); c.survey = () => { const t = performance.now(), r = was(); console.log('survey', Math.round(performance.now() - t), 'ms'); return r; }; } th.use('high'); const s = newGame(num('seed', 4)), crew = [...s.crew], at = q.get('at') ?? 'world'; for (let i = 0; i < 6; i++) crew.push(recruitFromEarth(s)); void named; (window as unknown as { __th: Theatre }).__th = th; th.time(num('t', 0.7), 99); th.day = num('t', 0.7);
const LAND = ['gate', 'mark', 'rich', 'open', 'high', 'old', 'open', 'rich', 'open', 'rough', 'high', 'open', 'seam', 'rich', 'old', 'open', 'rough', 'open', 'high'] as const, WORK: Record<number, string> = q.has('built') ? { 2: 'work_garden', 3: 'work_barn', 4: 'work_mast', 5: 'work_dig', 6: 'work_hedge', 7: 'work_garden', 8: 'work_table', 12: 'work_pit', 11: 'work_site' } : {};
const plots = () => (at === 'home' ? CELLS.slice(0, 1) : CELLS.slice(0, 19)).map(([a, b], i) => ({ q: a, r: b, look: num('look', 7) + i * 131, land: LAND[i], seen: i < num('known', 19), core: LAND[i] === 'mark' ? q.get('mark') ?? 'great_bell' : WORK[i] ?? '' }));
if (at === 'station') { const rooms = Object.keys(ROOMS); th.station.set({ model: 'room_gate', people: crew.slice(0, 2) }, Array.from({ length: 18 }, (_, i) => ({ model: i < rooms.length ? `room_${rooms[i]}` : 'room_empty', people: i % 4 === 1 ? [crew[i % crew.length]] : [] }))); th.toStation(); th.base.to({ dist: num('dist', 9.4) }, true); }
else if (at !== 'map') { th.land.show({ home: at === 'home', biome: (q.get('biome') ?? 'lantern') as BiomeId, look: num('look', 7), silent: q.has('silent'), marks: q.get('marks')?.split(',').map(model => ({ model })) ?? [], sky: ['globe_salt_1', 'globe_giant_2'], plots: plots() }); if (at === 'world') { th.abroad(q.has('coda')); th.company.enter(crew.slice(num('from', 0), num('from', 0) + 3), true); if (q.has('foe')) th.company.meet(q.get('foe')!, num('n', 3)); if (q.has('arm')) th.company.arm(true); if (q.has('do')) th.company.perform(crew[num('from', 0)].id, q.get('do')!, true); } if (at === 'land') { th.toLand(); th.choose({ i: num('held', -1), planet: -1 }); } else th.toWorld(num('near', 1)); th.close.to({ ...(q.has('pitch') ? { pitch: num('pitch', 0.4) } : {}), ...(q.has('dist') ? { dist: num('dist', 1.3) } : {}) }); th.close.to({}, true); }
if (q.has('faces')) for (const c of crew.slice(0, 12)) { const i = new Image(); i.src = th.portraits.of(c); document.getElementById('p')!.append(i); }
let n = 0;
const page = window as unknown as { __ready: boolean; __step: (seconds: number) => void };
if (q.has('film')) { // for tools/film.mjs: time only passes when it is told to, for the timers too
  const waiting: { at: number; f: () => void }[] = []; let now = 0;
  window.setTimeout = ((f: () => void, ms = 0) => waiting.push({ at: now + ms / 1000, f })) as unknown as typeof window.setTimeout;
  for (let k = 0; k < 5; k++) th.frame(1.2);
  page.__step = seconds => { const steps = Math.max(1, Math.round(seconds * 12)), dt = seconds / steps; for (let k = 0; k < steps; k++) { now += dt; for (const w of waiting) if (w.at <= now && w.at > now - dt - 1e-6) w.f(); th.frame(dt); } };
  if (q.has('act')) { th.company.arm(true); th.company.perform(crew[num('from', 0)].id, q.get('act')!, !q.has('bad')); if (q.has('lean')) { th.calm = false; th.focus(crew[num('from', 0)].id); } } if (q.has('enter')) th.company.enter(crew.slice(0, 3));
  page.__ready = true;
} else {
  const f = () => {
    th.frame(n < 6 ? 1.2 : 0.05);
    if (++n < 9) { requestAnimationFrame(f); return; }
    if (q.has('timing') && at === 'world') console.log('view', JSON.stringify(th.company.view(0.86)));
    page.__ready = true;
  };
  f();
}
