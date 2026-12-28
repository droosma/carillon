import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { VNode } from 'preact';
import { moves } from '../src/core/battle/battle.ts';
import { HEXES, hexAt, makeField, next, steps } from '../src/core/battle/field.ts';
import { coveredBy } from '../src/core/battle/sight.ts';
import { aim, shoot, targets, theirChance, toll } from '../src/core/battle/shots.ts';
import { check } from '../src/core/battle/words.ts';
import { newClash } from '../src/core/clash.ts';
import { run } from '../src/core/game.ts';
import { CELLS } from '../src/core/hex.ts';
import { survey } from '../src/core/map.ts';
import { byId } from '../src/core/people.ts';
import type { Battle, Fighter, GameState } from '../src/core/types.ts';
import { beside, clearOf, dangerAt, figure, hides, name, shotKeep, stack, under, type Box, type Keep } from '../src/ui/battle-aim.tsx';
import { BattleScreen, onHex, wheel } from '../src/ui/battle.tsx';
import { begin, game, ui } from '../src/ui/session.ts';
import { BARS, layoutOf } from '../src/view/battle-view.ts';
import { Grid } from '../src/view/grid.ts';
import type { Ground } from '../src/view/landing.ts';
import { loadPack } from '../src/view/models.ts';
import { Theatre } from '../src/view/theatre.ts';

vi.mock('../src/audio/sound.ts', () => ({ sound: new Proxy({}, { get: () => () => {} }) }));
vi.mock('../src/view/glow.ts', () => ({ glow: () => new THREE.Texture() }));
vi.mock('preact/hooks', async original => ({ ...await original<object>(), useMemo: (f: () => unknown) => f(), useEffect: () => {}, useLayoutEffect: () => {}, useRef: (v: unknown) => ({ current: v }), useState: (v: unknown) => [v, () => {}] }));

type Node = VNode<Record<string, any>>;
const OPENED = ['AimLayer', 'Shot', 'Word', 'Surgery', 'Charge', 'Stand', 'Panel', 'Why', 'OddsSum'];
const unfold = (n: unknown): unknown => {
  if (Array.isArray(n)) return n.map(unfold);
  if (!n || typeof n !== 'object') return n;
  const k = n as Node;
  if (typeof k.type === 'function' && OPENED.includes(k.type.name)) return unfold((k.type as (p: unknown) => unknown)(k.props));
  return { ...k, props: { ...k.props, children: unfold(k.props.children) } };
};
const all = (n: unknown): Node[] => Array.isArray(n) ? n.flatMap(all) : n && typeof n === 'object' ? [n as Node, ...all((n as Node).props.children)] : [];
const text = (n: unknown): string => Array.isArray(n) ? n.map(text).join('') : typeof n === 'string' || typeof n === 'number' ? String(n) : n && typeof n === 'object' ? text((n as Node).props.children) : '';
const screen = (): Node[] => all(unfold(BattleScreen({ s: game() })));
const having = (cls: string): Node[] => screen().filter(n => String(n.props.class ?? '').split(' ').includes(cls));
const panel = (kind: string): Node | undefined => having('aim-panel').find(n => String(n.props.class).includes(kind));

const ROLE = { vanguard: 'vanguard', recon: 'pathfinder', engineer: 'wright', signals: 'listener', medic: 'medic', envoy: 'advocate' } as const;

function led(roles: (keyof typeof ROLE)[] = ['vanguard', 'engineer', 'medic'], seed = 5): { s: GameState; b: Battle; us: Fighter[]; them: Fighter[] } {
  Object.assign(ui, { busy: false, hurried: false, toasts: [], battle: { chosen: '', doing: '', at: '' } });
  const s = begin('standard', true, seed); s.stats.trips = 3; s.res.supply = 60; const w = s.worlds[s.flags.first_world]; survey(s, w, 0, 3); w.planets[0].left = 2; ui.stage = 'game';
  const team = s.crew.slice(0, 3); team.forEach((c, i) => { c.role = ROLE[roles[i]]; });
  expect(run(s, { do: 'launch', world: w.i, planet: 0, team: team.map(c => c.id), approach: 'quiet', kits: [] })).toEqual({ ok: true });
  const f = s.field!; s.queue = []; f.step = 'clash'; f.clash = newClash(s, 'bailiffs', { danger: 1 });
  expect(run(s, { do: 'lead' })).toEqual({ ok: true });
  const b = f.clash.battle!;
  onHex(s, -1, 'hover');
  return { s, b, us: b.who.filter(p => p.side === 'ours'), them: b.who.filter(p => p.side === 'theirs') };
}
const clear = (b: Battle): void => { b.field.kind = b.field.kind.map(() => 0); };
const sum = (node: Node): [string, string][] => all(node).filter(n => n.type === 'p').flatMap(n => { const [a, b] = all(n.props.children).filter(k => k.type === 'span' || k.type === 'i'); return a && b ? [[text(a), text(b)] as [string, string]] : []; });
const signedAs = (v: number): string => (v > 0 ? `+${Math.round(v)}` : v < 0 ? `−${Math.abs(Math.round(v))}` : '0');

describe('aiming at somebody', () => {
  it('shows the chance that the rules roll, with every line and its sign', () => {
    const { s, b, us, them } = led(); clear(b);
    const a = aim(s, us[0].id, them[0].id); if ('why' in a) throw new Error(a.why);
    onHex(s, them[0].at, 'click');
    const shot = panel('shot')!;
    expect(text(all(shot).find(n => n.type === 'strong'))).toBe(`${a.odds.chance}%`);
    expect(sum(shot).slice(0, -1)).toEqual(a.odds.parts.map(p => [p.label, signedAs(p.v)]));
    expect(sum(shot).at(-1)).toEqual(['Chance', `${a.odds.chance}%`]);
    expect(sum(shot).some(([, v]) => v.startsWith('−'))).toBe(true);
    expect(text(shot)).toContain('Health −1, or 2');
  });

  it('says what a hit costs them as the shot then does it', () => {
    const seen = new Set<number>();
    for (let seed = 1; seed <= 40; seed++) {
      const { s, b, us, them } = led(['vanguard', 'engineer', 'medic'], 5); clear(b); s.rng = seed * 7919;
      const t = them[seed % 2 ? 0 : 1]; if (seed % 3 === 0) t.hp = 1;
      const a = aim(s, us[0].id, t.id); if ('why' in a) throw new Error(a.why);
      const tolls = a.damage.map(d => toll(t, a.cover, d)), before = b.resolve, played = shoot(s, us[0].id, t.id);
      const e = played.events!.find(k => k.e === 'shot')!; if (e.e !== 'shot' || !e.hurt) continue;
      const want = tolls[e.band === 'triumph' ? 1 : 0];
      expect([e.hurt, before - b.resolve]).toEqual([want.hurt, Math.min(before, want.loss)]); seen.add(want.loss);
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it('hangs a chance over every warden who can be hit, and goes on to the next with the arrows and the wheel', () => {
    const { s, b, us } = led(); clear(b);
    const open = targets(s, us[0].id); expect(open.length).toBeGreaterThan(1);
    expect(having('aim-tag')).toEqual([]);
    onHex(s, b.who.find(q => q.id === open[0].at)!.at, 'click');
    expect(having('aim-tag').map(n => [n.props['data-hex'], text(n)])).toEqual(open.map(t => [b.who.find(q => q.id === t.at)!.at, `${t.aim.odds.chance}%`]));
    screen().find(n => n.props['aria-label'] === 'The next warden')!.props.onClick(); expect(ui.battle.at).toBe(open[1].at);
    screen().find(n => n.props['aria-label'] === 'The warden before')!.props.onClick(); expect(ui.battle.at).toBe(open[0].at);
    expect(wheel(s, -1)).toBe(true); expect(ui.battle.at).toBe(open.at(-1)!.at);
    expect(us[0].actions).toBe(2);
  });

  it('takes one step for one movement of the hand, however long it goes on', () => {
    const { s, b, us } = led(); clear(b);
    const open = targets(s, us[0].id); onHex(s, b.who.find(q => q.id === open[0].at)!.at, 'click');
    let now = 1e7; const clock = vi.spyOn(performance, 'now').mockImplementation(() => now);
    for (let i = 0; i < 60; i++, now += 16) wheel(s, 1);
    expect(ui.battle.at).toBe(open[1].at);
    now += 200; wheel(s, 1); expect(ui.battle.at).toBe(open[2 % open.length].at);
    clock.mockRestore();
  });

  it('leaves the wheel to the camera when nobody is aimed at', () => {
    const { s } = led(); expect(wheel(s, 1)).toBe(false);
  });

  it('shows the chance of the rules for a word and for surgery', () => {
    const e = led(['envoy', 'engineer', 'vanguard']); clear(e.b);
    e.them[0].at = next(e.us[0].at).find(i => i >= 0 && !e.b.who.some(q => q.at === i))!;
    Object.assign(ui.battle, { chosen: e.us[0].id, doing: 'talk', at: e.them[0].id });
    const word = check(e.s, 'talk', e.us[0].id); if ('why' in word) throw new Error(word.why);
    expect(sum(panel('word')!).at(-1)).toEqual(['Chance', `${word.chance}%`]);
    expect(sum(panel('word')!).slice(0, -1)).toEqual(word.parts.map(p => [p.label, signedAs(p.v)]));

    expect(text(panel('word'))).toContain('At a price −1 and a StrainGone wrong: a Strain');

    const m = led(['medic', 'engineer', 'vanguard']), [medic, friend] = m.us; clear(m.b);
    friend.at = next(medic.at).find(i => i >= 0)!; byId(m.s, friend.id)!.hp = 1;
    Object.assign(ui.battle, { chosen: medic.id, doing: 'patch', at: friend.id });
    const patch = check(m.s, 'patch', medic.id); if ('why' in patch) throw new Error(patch.why);
    expect(sum(panel('surgery')!).at(-1)).toEqual(['Chance', `${patch.chance}%`]);
    expect(sum(panel('surgery')!).slice(0, -1)).toEqual(patch.parts.map(p => [p.label, signedAs(p.v)]));
  });
});

describe('pointing at a hexagon', () => {
  it('counts the wardens who can hit there and the highest chance, for ten hexagons of three fields', () => {
    let hit = 0;
    for (const seed of [5, 11, 23]) {
      const { s, b, us, them } = led(['vanguard', 'engineer', 'medic'], seed), p = us[0];
      const reach = [...moves(s, p.id).keys()], ten = Array.from({ length: 10 }, (_, i) => reach[Math.floor((i * reach.length) / 10)]);
      expect(new Set(ten).size).toBe(10);
      for (const hex of ten) {
        const chances = them.map(t => theirChance(s, t.at, p.id, hex).chance).filter(c => c > 0);
        const shots = them.map(t => aim(s, p.id, t.id, hex)).flatMap(a => ('why' in a ? [] : [a.odds.chance]));
        onHex(s, hex, 'hover');
        const said = text(panel('stand'));
        expect(said, `seed ${seed}, hexagon ${hex}`).toContain(chances.length ? `${chances.length} can hit you there, at most ${Math.max(...chances)}%` : 'Nobody can hit you there');
        expect(said).toContain(shots.length ? `Best shot ${Math.max(...shots)}%` : 'Nobody to shoot at from there');
        expect(dangerAt(s, p, hex)!.from).toHaveLength(chances.length);
        hit += chances.length;
      }
      expect(b.who.length).toBeGreaterThan(3);
    }
    expect(hit).toBeGreaterThan(0);
  });

  it('says which cover there is against each warden, and what stands beside it', () => {
    const { s, b, us, them } = led(), p = us[0], hex = hexAt(0, 0), [half, full, open] = them; clear(b);
    them.slice(3).forEach(t => { t.out = 'ran'; });
    us.slice(1).forEach((q, i) => { q.at = hexAt(-2 + i, 4); });
    p.at = hexAt(0, 1); half.at = hexAt(3, 0); full.at = hexAt(-4, 2); open.at = hexAt(1, -2);
    b.field.kind[hexAt(1, 0)] = 1; b.field.kind[hexAt(-1, 0)] = 2;
    onHex(s, hex, 'hover');
    const stand = panel('stand')!, lines = all(stand).filter(n => n.props.class === 'aim-line').map(text);
    const line = (t: Fighter, said: string): string => `${name(s, t)}, ${said}${theirChance(s, t.at, p.id, hex).chance}%`;
    expect(lines.sort()).toEqual([line(half, 'half cover'), line(full, 'full cover'), line(open, 'in the open')].sort());
    expect(text(stand)).toContain('Beside it: 1 tall and 1 low cover');
  });

  it('says nothing about a hexagon that is out of reach', () => {
    const { s, us } = led(), far = us[1].at; onHex(s, far, 'hover');
    expect(dangerAt(s, us[0], far)).toBeNull(); expect(panel('stand')).toBeUndefined();
  });

  it('shows with the first touch and walks with the second', () => {
    const { s, us } = led(), p = us[0], from = p.at, [to, other] = [...moves(s, p.id).keys()];
    onHex(s, to, 'touch'); expect(p.at).toBe(from); expect(panel('stand')!.props['data-hex']).toBe(to); expect(text(having('battle-hint'))).toContain('Touch it again');
    onHex(s, other, 'touch'); expect(p.at).toBe(from); expect(panel('stand')!.props['data-hex']).toBe(other);
    onHex(s, other, 'touch'); expect(p.at).toBe(other);
  });
});

describe('a charge', () => {
  it('says in red whom of ours it would hit, by name, and what would be gone', () => {
    const { s, b, us, them } = led(['engineer', 'medic', 'vanguard']), [p, friend] = us; clear(b);
    const to = next(p.at).find(i => i >= 0)!, [mine, stone, wall] = next(to).filter(i => i >= 0 && i !== p.at);
    friend.at = mine; b.field.kind[stone] = 1; b.field.kind[wall] = 2; them[0].at = to;
    ui.battle.doing = 'charge'; onHex(s, to, 'hover');
    const said = panel('charge')!, red = all(said).filter(n => n.props.class === 'bad');
    expect(text(red)).toContain('Hits our own'); expect(text(red)).toContain(byId(s, friend.id)!.short);
    expect(text(said)).toContain(`Hits ${name(s, them[0])}, 1 each`); expect(text(said)).toContain('Gone: 1 low and 1 tall cover');
    expect(s.field!.clash!.used).toEqual([]);
  });

  it('says why it cannot go there', () => {
    const { s, them } = led(['engineer', 'medic', 'vanguard']); ui.battle.doing = 'charge'; onHex(s, them[0].at, 'hover');
    expect(text(panel('charge'))).toContain('That is too far away.');
  });
});

describe('where a panel goes', () => {
  const room = { left: 6, top: 96, right: 1274, bottom: 570 }, size = { w: 260, h: 240 };
  it('stands right of its point, else left of it', () => {
    expect(beside({ x: 500, y: 300 }, size, room)).toEqual({ x: 534, y: 180 });
    expect(beside({ x: 1200, y: 300 }, size, room)).toEqual({ x: 906, y: 180 });
  });
  it('stays between the bars, and goes above or below on a narrow screen', () => {
    expect(beside({ x: 500, y: 560 }, size, room).y).toBe(330);
    const phone = { left: 6, top: 196, right: 384, bottom: 628 };
    expect(beside({ x: 195, y: 560 }, { w: 216, h: 200 }, phone)).toEqual({ x: 87, y: 326 });
    expect(beside({ x: 195, y: 250 }, { w: 216, h: 200 }, phone)).toEqual({ x: 87, y: 284 });
  });
});

describe('two panels at once', () => {
  const room = { left: 6, top: 96, right: 1274, bottom: 570 }, size = { w: 260, h: 240 };
  const covers = (p: { x: number; y: number }, b: { left: number; top: number; right: number; bottom: number }): boolean => p.x < b.right && p.x + size.w > b.left && p.y < b.bottom && p.y + size.h > b.top;
  it('keeps the second clear of the first', () => {
    const shot = { left: 534, top: 180, right: 794, bottom: 420 };
    for (const at of [{ x: 500, y: 300 }, { x: 520, y: 200 }, { x: 800, y: 330 }, { x: 640, y: 500 }]) {
      const to = clearOf(at, size, room, shot)!;
      expect(covers(to, shot), `${at.x}, ${at.y}`).toBe(false);
      expect(to.x >= room.left && to.x + size.w <= room.right && to.y >= room.top && to.y + size.h <= room.bottom).toBe(true);
    }
  });
  it('leaves the second out when there is no room for both', () => {
    expect(clearOf({ x: 195, y: 400 }, size, { left: 6, top: 196, right: 384, bottom: 628 }, { left: 60, top: 300, right: 320, bottom: 540 })).toBeNull();
  });
});

describe('the shield in the way', () => {
  it('lights up, and the others do not', () => {
    const field = { kind: HEXES.map(() => 0 as 0 | 1 | 2), blade: hexAt(1, 1) }, from = hexAt(0, 3), at = hexAt(0, -1);
    const around = [...next(at)].sort((x, y) => steps(x, from) - steps(y, from)), behind = around[0], aside = around[5];
    field.kind[behind] = 2; field.kind[aside] = 1;
    expect(coveredBy(field, at, from)).toEqual([behind]);
    const g = new Grid(HEXES.map(([q, r]) => ({ x: 0.12 * (q + r / 2), y: 0.3, z: 0.104 * r })), field), bars = g.root.children[1] as THREE.InstancedMesh, colour = new THREE.Color();
    const lit = (): boolean[] => Array.from({ length: bars.count }, (_, i) => { bars.getColorAt(i, colour); return colour.r > 1; });
    g.shields(at, next(at).map(n => field.kind[n]), [behind]); expect(lit().filter(Boolean)).toHaveLength(1); expect(lit()).toHaveLength(2);
    g.shields(at, next(at).map(n => field.kind[n])); expect(lit()).toEqual([false, false]);
  });
});

const shared = (a: Box, b: Box): number => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

describe('a panel about a shot, seen with the camera of the first look', () => {
  beforeAll(async () => {
    vi.stubGlobal('window', { clearTimeout, setTimeout });
    vi.stubGlobal('addEventListener', () => {});
    for (const file of readdirSync('tools/art/models').filter(f => f.endsWith('.ts'))) await loadPack(new Blob([readFileSync(`public/art/${file.replace(/ts$/, 'bin')}`)]));
  });
  afterAll(() => { vi.unstubAllGlobals(); });

  const ground = (seed: number): Ground => ({
    home: false, biome: 'meadow', look: seed, silent: false, marks: [], sky: [], field: makeField(seed),
    plots: CELLS.slice(0, 19).map(([q, r], i) => ({ q, r, look: seed + i * 131, land: i ? 'open' : 'gate', seen: true, core: '' })),
  });

  function looking(width: number, height: number, seed: number) {
    const canvas = { clientWidth: width, clientHeight: height, style: { cursor: '' } };
    const t = new Theatre(canvas as unknown as HTMLCanvasElement);
    t.film = { use: () => {} } as unknown as Theatre['film'];
    Object.assign(t, { w: width, h: height });
    const g = ground(seed); t.toBattle(g); t.close.tick(100);
    expect(t.screenOf(hexAt(0, 0))!.x).toBeGreaterThan(width / 4);
    const bars = BARS[layoutOf(width, height)];
    return { t, field: g.field!, room: { left: 6, top: bars.top, right: width - 6, bottom: height - bars.bottom }, screenOf: (hex: number, high: number) => t.screenOf(hex, high) };
  }

  function shots(kind: (0 | 1 | 2)[], seed: number): [number, number][] {
    let n = seed * 7919 + 1; const roll = (): number => (n = (n * 48271) % 2147483647);
    const open = kind.flatMap((k, i) => (k ? [] : [i])), list: [number, number][] = [];
    while (list.length < 10) { const a = open[roll() % open.length], b = open[roll() % open.length]; if (steps(a, b) >= 2 && steps(a, b) <= 7) list.push([a, b]); }
    return list;
  }

  const tagOf = (at: { x: number; y: number }): Box => ({ left: at.x - 21, top: at.y - 22, right: at.x + 21, bottom: at.y });
  type Look = ReturnType<typeof looking>;
  const keepOf = (l: Look, a: number, b: number): Keep => shotKeep(l.screenOf, a, b, tagOf(l.screenOf(b, 0.14)!))!;
  const put = (l: Look, to: number, size: { w: number; h: number }, keep: Keep, was?: number) => {
    const p = beside(l.screenOf(to, 0)!, size, l.room, keep, was);
    return { side: p.side!, box: { left: p.x, top: p.y, right: p.x + size.w, bottom: p.y + size.h } };
  };

  it.each([
    ['1280x720', 1280, 720, { w: 262, h: 285 }],
    ['390x844, closed', 390, 844, { w: 216, h: 55 }],
    ['390x844, open', 390, 844, { w: 310, h: 180 }],
  ] as const)('leaves who is aimed at free, and nearly always the shooter and the line (%s)', (_, width, height, size) => {
    let total = 0, covered = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const l = looking(width, height, seed);
      for (const [from, to] of shots(l.field.kind, seed)) {
        const keep = keepOf(l, from, to), { box } = put(l, to, size, keep);
        for (const k of keep.target) expect(shared(box, k), `seed ${seed}, ${from} at ${to}`).toBe(0);
        expect(box.left >= l.room.left && box.right <= l.room.right && box.top >= l.room.top && box.bottom <= l.room.bottom).toBe(true);
        total++; if (shared(box, keep.shooter) > 0 || under(keep.line, box) > 0) covered++;
      }
      l.t.endBattle();
    }
    expect(total).toBe(200);
    if (size.h < 100 || width > 1000) expect(covered, 'the shooter or the line').toBeLessThanOrEqual(10);
  });

  it('stays where it is while the camera moves a little', () => {
    let clean = 0, total = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const l = looking(1280, 720, seed), size = { w: 262, h: 285 }, aimed = shots(l.field.kind, seed).map(([from, to]) => ({ from, to, side: put(l, to, size, keepOf(l, from, to)).side }));
      const { goal } = l.t.close; l.t.close.to({ x: goal.x + 0.03, yaw: goal.yaw + 0.03 }, true); l.t.close.tick(100);
      for (const { from, to, side } of aimed) {
        const keep = keepOf(l, from, to), now = put(l, to, size, keep, side);
        total++; if (now.side === side) clean++; else expect(hides(now.box, keep)).toBe(0);
      }
      l.t.endBattle();
    }
    expect(clean / total).toBeGreaterThan(0.9);
  });

  it('keeps the chances of five wardens side by side readable', () => {
    for (const [width, height] of [[1280, 720], [390, 844]]) for (let seed = 1; seed <= 20; seed++) {
      const l = looking(width, height, seed);
      for (const row of [-3, 0, 2]) for (let picked = 0; picked < 5; picked++) {
        const tags = Array.from({ length: 5 }, (_, i) => ({ ...l.screenOf(hexAt(i - 2, row), 0.14)!, w: 42, h: 22, picked: i === picked }));
        const lifts = stack(tags), boxes = tags.map((t, i) => ({ left: t.x - 21, right: t.x + 21, top: t.y - 22 - lifts[i], bottom: t.y - lifts[i] }));
        expect(lifts[picked]).toBe(0);
        lifts.forEach(up => expect(up).toBeLessThanOrEqual(44));
        boxes.forEach((a, i) => boxes.slice(i + 1).forEach(b => expect(shared(a, b), `${width}, seed ${seed}, row ${row}`).toBeLessThanOrEqual((42 * 22) / 3)));
      }
      l.t.endBattle();
    }
  });
});

describe('what has to be seen', () => {
  it('measures the part of a line under a box', () => {
    const box = { left: 10, top: 0, right: 20, bottom: 10 };
    expect(under([{ x: 0, y: 5 }, { x: 40, y: 5 }], box)).toBeCloseTo(10);
    expect(under([{ x: 0, y: 20 }, { x: 40, y: 20 }], box)).toBe(0);
    expect(under([{ x: 15, y: 5 }, { x: 15, y: 30 }], box)).toBeCloseTo(5);
  });
  it('moves a panel off the shooter who stands right of the one aimed at', () => {
    const shooter = figure({ x: 700, y: 330 }, { x: 700, y: 290 }), target = figure({ x: 400, y: 330 }, { x: 400, y: 290 });
    const keep: Keep = { shooter, target: [target], line: [{ x: 700, y: 310 }, { x: 400, y: 310 }], others: [] };
    const room = { left: 6, top: 96, right: 1274, bottom: 570 }, size = { w: 260, h: 240 }, to = beside({ x: 400, y: 330 }, size, room, keep);
    expect(to.x).toBe(400 - 34 - 260);
  });

  const room = { left: 6, top: 96, right: 1274, bottom: 570 }, size = { w: 260, h: 240 }, at = { x: 400, y: 330 };
  const aimed = (shooterAt: number, others: Box[] = []): Keep => {
    const shooter = figure({ x: shooterAt, y: 330 }, { x: shooterAt, y: 290 }), target = figure(at, { x: 400, y: 290 });
    return { shooter, target: [target], line: [{ x: shooterAt, y: 310 }, { x: 400, y: 310 }], others };
  };
  const boxed = (p: { x: number; y: number }): Box => ({ left: p.x, top: p.y, right: p.x + size.w, bottom: p.y + size.h });

  it('leaves the chances above other wardens free when there is a free place', () => {
    const open = beside(at, size, room, aimed(150));
    const tags = [0, 1, 2].map(i => ({ left: 450 + i * 60, top: 200, right: 492 + i * 60, bottom: 222 }));
    const to = beside(at, size, room, aimed(150, tags));
    expect(tags.some(t => shared(boxed(open), t) > 0)).toBe(true);
    for (const t of tags) expect(shared(boxed(to), t)).toBe(0);
    expect(hides(boxed(to), aimed(150, tags))).toBe(0);
  });

  it('leaves its place when that hides the shooter and another hides only a little of other chances', () => {
    const strip = [{ left: room.left, top: 333, right: room.right, bottom: 335 }];
    const had = beside(at, size, room, aimed(150, strip));
    expect(had.side).toBe(0);
    const keep = aimed(500, strip), now = beside(at, size, room, keep, had.side);
    expect(now.side).not.toBe(had.side);
    expect(shared(boxed(now), keep.shooter)).toBe(0);
    expect(under(keep.line, boxed(now))).toBe(0);
  });

  it('keeps its place when only other chances are under it and every place hides some', () => {
    const strip = [{ left: room.left, top: 333, right: room.right, bottom: 335 }];
    expect(beside(at, size, room, aimed(700, strip), 1).side).toBe(1);
  });

  const small = { w: 200, h: 120 }, corner = { left: 1000, top: 96, right: 1260, bottom: 336 };
  const second = (p: { x: number; y: number }): Box => ({ left: p.x, top: p.y, right: p.x + small.w, bottom: p.y + small.h });

  it('puts a second panel where the shooter and the line stay free', () => {
    const keep = aimed(500), plain = clearOf(at, small, room, corner)!, to = clearOf(at, small, room, corner, keep)!;
    expect(shared(second(plain), keep.shooter)).toBeGreaterThan(0);
    expect(shared(second(to), keep.shooter)).toBe(0);
    expect(under(keep.line, second(to))).toBe(0);
    expect(shared(second(to), corner)).toBe(0);
  });

  it('leaves the second panel out when every free place hides the shooter or the line', () => {
    expect(clearOf(at, small, room, corner, { ...aimed(500), shooter: { ...room } })).toBeNull();
    const across: [{ x: number; y: number }, { x: number; y: number }][] = [[{ x: room.left, y: room.top }, { x: room.right, y: room.bottom }]];
    const tall = { w: 260, h: 460 }, left = { left: 6, top: 96, right: 266, bottom: 556 };
    expect(clearOf(at, tall, room, left)).not.toBeNull();
    expect(clearOf(at, tall, room, left, { ...aimed(500), line: across[0] })).toBeNull();
  });
});

describe('chances above wardens who stand behind one another', () => {
  it('lifts a farther one at most two heights, and leaves at least half of each to read', () => {
    const tags = [100, 96, 92, 88].map((y, i) => ({ x: 200, y, w: 42, h: 22, picked: i === 0 }));
    const lifts = stack(tags), boxes = tags.map((t, i) => ({ left: 179, right: 221, top: t.y - 22 - lifts[i], bottom: t.y - lifts[i] }));
    expect(lifts[0]).toBe(0);
    lifts.forEach(up => expect(up).toBeLessThanOrEqual(44));
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach(b => expect(shared(a, b)).toBeLessThanOrEqual((42 * 22) / 2)));
  });
});

describe('the why of a shot', () => {
  it('is closed at first, opens with a touch and stays open for the next warden', () => {
    const { s, b, us, them } = led(); clear(b);
    onHex(s, them[0].at, 'click');
    const why = (): Node => all(panel('shot')).find(n => String(n.props.class ?? '').includes('aim-why'))!;
    const shut = (): boolean => String(panel('shot')!.props.class).split(' ').includes('shut');
    expect(shut()).toBe(true); expect(us[0].actions).toBe(2);
    why().props.onClick(); expect(shut()).toBe(false);
    screen().find(n => n.props['aria-label'] === 'The next warden')!.props.onClick(); expect(shut()).toBe(false);
  });
});
