import * as THREE from 'three';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VNode } from 'preact';
import { playBattle, type BattleAct } from '../src/core/battle/battle.ts';
import { HEXES, hexAt, next, WAY_OUT } from '../src/core/battle/field.ts';
import { sensible } from '../src/core/battle/player.ts';
import { targets } from '../src/core/battle/shots.ts';
import { newClash } from '../src/core/clash.ts';
import { run } from '../src/core/game.ts';
import { place } from '../src/core/hex.ts';
import { survey } from '../src/core/map.ts';
import type { Battle, Fighter, GameState } from '../src/core/types.ts';
import { BattleScreen, chosenOf, stepOn } from '../src/ui/battle.tsx';
import { Before } from '../src/ui/before.tsx';
import { listen } from '../src/ui/keys.ts';
import { begin, game, takeBackName, ui } from '../src/ui/session.ts';

const at = HEXES.map(([q, r]) => { const [x, z] = place(q, r); return { x, z }; });
const pan = vi.hoisted(() => ({ times: 0 }));

vi.mock('../src/audio/sound.ts', () => ({ sound: new Proxy({}, { get: () => () => {} }) }));
vi.mock('../src/view/glow.ts', () => ({ glow: () => new THREE.Texture() }));
vi.mock('preact/hooks', async original => ({ ...await original<object>(), useMemo: (f: () => unknown) => f(), useEffect: () => {}, useLayoutEffect: () => {}, useRef: (v: unknown) => ({ current: v }), useState: (v: unknown) => [v, () => {}] }));
vi.mock('../src/ui/stage.ts', async original => {
  const { HEXES: hexes } = await import('../src/core/battle/field.ts'), { place: where } = await import('../src/core/hex.ts');
  const arena = { at: hexes.map(([q, r]) => { const [x, z] = where(q, r); return { x, z }; }) }, grid = { show: () => {}, way: () => {}, shields: () => {}, line: () => {} };
  return { ...await original<object>(), skip: () => false, theatre: { film: {}, place: 'world', battle: { arena, grid }, close: { goal: { yaw: 0 }, pan: () => { pan.times++; } }, follow: () => {}, screenOf: () => null, zoom: () => {} } };
});

type Node = VNode<Record<string, any>>;
const all = (n: unknown): Node[] => Array.isArray(n) ? n.flatMap(all) : n && typeof n === 'object' ? [n as Node, ...all((n as Node).props.children)] : [];
const text = (n: unknown): string => Array.isArray(n) ? n.map(text).join('') : typeof n === 'string' || typeof n === 'number' ? String(n) : n && typeof n === 'object' ? text((n as Node).props.children) : '';
const unfold = (n: unknown): Node[] => all(n).flatMap(k => (typeof k.type === 'function' && ['Cards', 'Actions', 'End'].includes(k.type.name) ? [k, ...unfold((k.type as (p: unknown) => unknown)(k.props))] : [k]));
const screen = (): Node[] => { const s = game(), c = s.field?.clash; return !c ? [] : unfold(c.battle ? BattleScreen({ s }) : Before({ s })); };
const hotOf = (n: Node): string => n.props['data-hot'] ?? (typeof n.type === 'function' && n.type.name === 'Button' ? n.props.hot : undefined) ?? '';
const button = (act: string): Node | undefined => screen().find(n => n.props['data-act'] === act);

/** What else on the page carries the same keys. The battle must win. */
let elsewhere = 0;
const DECOY = { dataset: { hot: 'Space Enter f c x r g l z 1 2 3' }, offsetParent: {}, click: () => { elsewhere++; } };
const heard = new Map<string, (e: object) => void>();
function key(k: string, shift = false, repeat = false): boolean {
  let taken = false;
  heard.get('keydown')!({ key: k === 'Space' ? ' ' : k, code: /^\d$/.test(k) ? `Digit${k}` : k, shiftKey: shift, repeat, preventDefault: () => { taken = true; } });
  return taken;
}

beforeAll(() => {
  vi.stubGlobal('addEventListener', (type: string, f: (e: object) => void) => { heard.set(type, f); });
  vi.stubGlobal('document', { activeElement: null, querySelectorAll: () => [DECOY, ...screen().filter(hotOf).map(n => ({ dataset: { hot: hotOf(n) }, offsetParent: {}, click: () => n.props.onClick({}) }))] });
  for (const name of ['HTMLInputElement', 'HTMLTextAreaElement', 'HTMLSelectElement', 'HTMLButtonElement']) vi.stubGlobal(name, class {});
  listen();
});
afterAll(() => { vi.unstubAllGlobals(); });
beforeEach(() => { elsewhere = 0; pan.times = 0; });

const ROLE = { vanguard: 'vanguard', recon: 'pathfinder', engineer: 'wright', signals: 'listener', medic: 'medic', envoy: 'advocate' } as const;
type Roles = (keyof typeof ROLE)[];

function before(roles: Roles = ['vanguard', 'engineer', 'medic'], seed = 5): GameState {
  Object.assign(ui, { busy: false, hurried: false, toasts: [], panel: null, battle: { chosen: '', doing: '', at: '' } });
  const s = begin('standard', true, seed); s.stats.trips = 3; s.res.supply = 60; const w = s.worlds[s.flags.first_world]; survey(s, w, 0, 3); w.planets[0].left = 2; ui.stage = 'game';
  const team = s.crew.slice(0, roles.length); team.forEach((c, i) => { c.role = ROLE[roles[i]]; });
  expect(run(s, { do: 'launch', world: w.i, planet: 0, team: team.map(c => c.id), approach: 'quiet', kits: [] })).toEqual({ ok: true });
  const f = s.field!; s.queue = []; f.step = 'clash'; f.clash = newClash(s, 'bailiffs', { danger: 1 });
  return s;
}

/** A battle that has just been led, with open ground and the pointer nowhere. */
function led(roles?: Roles): { s: GameState; b: Battle; us: Fighter[]; them: Fighter[] } {
  const s = before(roles); expect(key('1')).toBe(true);
  const b = s.field!.clash!.battle!; b.field.kind = b.field.kind.map(() => 0); key('Escape'); elsewhere = 0;
  return { s, b, us: b.who.filter(p => p.side === 'ours'), them: b.who.filter(p => p.side === 'theirs') };
}

/** The keys that bring the pointer from one hexagon to another, the shortest way. */
function route(from: number, to: number): string[] {
  const seen = new Map<number, string[]>([[from, []]]);
  for (const [i, keys] of seen) for (const k of ['q', 'w', 'e', 'a', 's', 'd']) { const n = stepOn(at, 0, i, k); if (!seen.has(n)) seen.set(n, [...keys, k]); }
  return seen.get(to)!;
}
const free = (b: Battle, from: number): number => next(from).find(i => i >= 0 && !b.who.some(q => q.at === i))!;

describe('the keys of a battle', () => {
  it('goes to the next and the one before of ours who can still do something', () => {
    const { us } = led(), chosen = () => chosenOf(game())!.id;
    expect(key('Tab')).toBe(true); expect(chosen()).toBe(us[1].id);
    key('Tab'); key('Tab'); expect(chosen()).toBe(us[0].id);
    key('Tab', true); expect(chosen()).toBe(us[2].id);
    us[1].actions = 0; key('Tab', true); expect(chosen()).toBe(us[0].id);
  });
  it('chooses a person by number, and does nothing for a number nobody has', () => {
    const { us } = led(); key('3'); expect(ui.battle.chosen).toBe(us[2].id); key('2'); expect(ui.battle.chosen).toBe(us[1].id);
    expect(key('5')).toBe(true); expect(ui.battle.chosen).toBe(us[1].id);
  });
  it('keeps the pointer for Enter after a number nobody has', () => {
    const { s, b, us } = led(), p = us[0], to = free(b, p.at);
    for (const k of route(p.at, to)) key(k); key('5'); key('Enter'); expect(s.field!.clash!.battle!.who[0].at).toBe(to);
  });
  it('takes the focus away from a button, so that Enter and Space stay with the battle', () => {
    led(); const blur = vi.fn(), held = Object.assign(new HTMLButtonElement(), { matches: () => false, blur });
    Object.assign(document, { activeElement: held });
    key('w'); Object.assign(document, { activeElement: null }); expect(blur).toHaveBeenCalledOnce();
  });
  const hints = (): string[] => {
    const hint = () => text(screen().find(n => n.props.class === 'battle-hint'));
    const { s, b, us, them } = led(['envoy', 'medic', 'engineer']); them[0].at = free(b, us[0].at); us[2].at = free(b, us[1].at); s.crew.find(c => c.id === us[2].id)!.hp--;
    key('r'); const talk = hint(); key('2'); key('r'); const patch = hint(); key('Escape'); key('3'); key('r'); const aimless = hint();
    for (const k of route(us[2].at, us[0].at)) key(k); key('Enter');
    return [talk, patch, aimless, hint()];
  };
  it('names Enter wherever a second click confirms, with a mouse', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: fine)' }));
    const said = hints(); vi.stubGlobal('matchMedia', undefined);
    for (const hint of said) expect(hint).toContain('Enter');
  });
  it('does not name Enter to a finger', () => {
    for (const hint of hints()) expect(hint).not.toContain('Enter');
  });
  it('moves the pointer with six keys and walks there with Enter', () => {
    const { s, b, us } = led(), p = us[0], to = free(b, p.at);
    for (const k of route(p.at, to)) expect(key(k)).toBe(true);
    expect(p.at).not.toBe(to); expect(key('Enter')).toBe(true); expect(s.field!.clash!.battle!.who[0].at).toBe(to); expect(elsewhere).toBe(0);
  });
  it('aims at the best target with F, goes on with F and the arrows, and shoots with Enter', () => {
    const { s, us } = led(), open = targets(s, us[0].id).map(t => t.at);
    expect(open.length).toBeGreaterThan(2);
    key('f'); expect(ui.battle).toMatchObject({ doing: 'shoot', at: open[0] });
    key('f'); expect(ui.battle.at).toBe(open[1]); expect(us[0].actions).toBe(2);
    key('ArrowRight'); expect(ui.battle.at).toBe(open[2]); key('ArrowLeft'); expect(ui.battle.at).toBe(open[1]);
    key('ArrowUp'); expect(ui.battle.at).toBe(open[2]); key('ArrowDown'); expect(ui.battle.at).toBe(open[1]);
    expect(pan.times).toBe(0);
    expect(key('Enter')).toBe(true); expect(us[0].actions).toBe(0); expect(elsewhere).toBe(0);
  });
  it('leaves the arrows to the camera while nobody is aimed at', () => {
    led(); key('ArrowLeft'); expect(pan.times).toBe(1);
  });
  it('stops aiming with Escape', () => {
    led(); key('f'); expect(key('Escape')).toBe(true); expect(ui.battle).toMatchObject({ doing: '', at: '' });
    key('w'); key('Escape'); key('Enter'); expect(game().field!.clash!.battle!.who[0].actions).toBe(2);
  });
  it('takes cover, keeps watch and ends the turn, and Space is not the clock', () => {
    const { b, us } = led(), speed = ui.speed;
    key('c'); expect(us[0].ducked).toBe(true); key('x'); expect(us[1].watch).toBeGreaterThan(0);
    expect(key('Space')).toBe(true); expect(b.turn).toBe(2); expect(ui.speed).toBe(speed); expect(elsewhere).toBe(0);
  });
  it('does what the role adds with R', () => {
    const { s } = led(['signals', 'medic', 'vanguard']); key('r'); expect(s.field!.clash!.used).toContain('tone');
    led(['engineer', 'medic', 'vanguard']); key('r'); expect(ui.battle.doing).toBe('charge'); key('r'); expect(ui.battle.doing).toBe('');
  });
  it('picks up and puts down with G, and leaves with L', () => {
    const { b, us } = led(), [a, c] = us;
    c.at = free(b, a.at); c.out = 'down'; c.actions = 0;
    key('g'); expect(a.carries).toBe(c.id); key('g'); expect(a.carries).toBeUndefined();
    a.at = WAY_OUT[0]; key('l'); expect(a.out).toBe('left');
  });
  it('counts a key that is held down once, also while the picture moves', () => {
    const { b, us } = led(); key('Space'); expect(b.turn).toBe(2);
    expect(key('Space', false, true)).toBe(true); expect(b.turn).toBe(2);
    ui.busy = true; expect(key('Space', false, true)).toBe(true); ui.busy = false;
    key('c', false, true); expect(us[0].ducked).toBeFalsy(); expect(elsewhere).toBe(0);
  });
  it('does not confirm with a held Enter', () => {
    const { s } = led(['engineer', 'medic', 'vanguard']); key('r'); key('w'); key('Enter'); key('Enter', false, true);
    expect(s.field!.clash!.used).not.toContain('charge'); expect(ui.battle.doing).toBe('charge');
  });
  it('lets the pointer and the arrows repeat', () => {
    const { b, us } = led(), p = us[0], to = free(b, p.at);
    for (const k of route(p.at, to)) key(k, false, true); key('Enter'); expect(game().field!.clash!.battle!.who[0].at).toBe(to);
    key('ArrowLeft', false, true); expect(pan.times).toBeGreaterThan(0);
  });
  it('names the number where more than one can be picked up', () => {
    const { b, us } = led(), [a, c, d] = us;
    c.at = free(b, a.at); c.out = 'down'; d.at = next(a.at).find(i => i >= 0 && !b.who.some(q => q.at === i))!; d.out = 'down'; key('g');
    const hint = () => text(screen().find(n => n.props.class === 'battle-hint'));
    expect(hint()).not.toContain('number');
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: fine)' }));
    const said = hint(); vi.stubGlobal('matchMedia', undefined);
    expect(said).toContain('press their number');
  });
  it('says why a key cannot do its thing', () => {
    led(); expect(key('l')).toBe(true); expect(ui.toasts.map(t => t.text)).toEqual(['They are not on the way out.']);
  });
  it('is shown on the buttons and the cards', () => {
    led(['engineer', 'medic', 'vanguard']);
    for (const [id, hot] of [['shoot', 'f'], ['duck', 'c'], ['watch', 'x'], ['charge', 'r'], ['lift', 'g'], ['leave', 'l'], ['end', 'Space']]) expect(button(id)!.props['data-hot'], id).toBe(hot);
    const cards = screen().filter(n => String(n.props.class ?? '').startsWith('card-mate'));
    expect(cards.map(n => n.props['data-hot'])).toEqual(['1', '2', '3']);
  });
});

describe('the six directions', () => {
  const SCREEN = { e: 30, w: 90, q: 150, a: 210, s: 270, d: 330 };
  it.each([0.08, 1.7, -2.4, Math.PI])('lie on the screen as the keys do, seen from %f, also as in a mirror', yaw => {
    const middle = hexAt(0, 0);
    for (const places of [at, at.map(p => ({ x: -p.x, z: p.z }))]) {
      const reached = Object.entries(SCREEN).map(([k, degrees]) => {
        const to = stepOn(places, yaw, middle, k), eye = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
        eye.position.set(Math.sin(yaw) * 20, 40, Math.cos(yaw) * 20); eye.lookAt(0, 0, 0); eye.updateMatrixWorld();
        const seen = new THREE.Vector3(places[to].x, 0, places[to].z).applyMatrix4(eye.matrixWorldInverse);
        const off = ((Math.atan2(seen.y, seen.x) * 180) / Math.PI - degrees + 540) % 360 - 180;
        expect(Math.abs(off), k).toBeLessThan(40);
        return to;
      });
      expect(new Set(reached).size).toBe(6);
    }
  });
  it('stays at the edge of the field', () => {
    const edge = hexAt(0, 5); expect(stepOn(at, 0, edge, 's')).toBe(edge);
  });
});

describe('taking back', () => {
  const walk = (b: Battle, p: Fighter): void => { const to = free(b, p.at); key('Escape'); for (const k of route(p.at, to)) key(k); key('Enter'); expect(game().field!.clash!.battle!.who.find(q => q.id === p.id)!.at).toBe(to); };
  const now = () => game().field!.clash!.battle!;

  it('puts everything back as it was, also the actions, and says what it takes back', () => {
    const { s, b, us } = led(), was = structuredClone(s);
    walk(b, us[0]);
    expect(text(button('back'))).toContain(`Take back: ${s.crew[0].short} walked`); expect(button('back')!.props['data-hot']).toBe('z');
    expect(key('z')).toBe(true); expect(game()).toEqual(was); expect(now()).toBe(b); expect(button('back')).toBeUndefined(); expect(elsewhere).toBe(0);
  });
  it('goes back twice in a row', () => {
    const { s, b, us } = led(), was = structuredClone(s);
    walk(b, us[0]); const between = structuredClone(game()); walk(b, us[0]);
    key('z'); expect(game()).toEqual(between); key('z'); expect(game()).toEqual(was);
  });
  it('takes back picking up and putting down', () => {
    const { s, b, us } = led(), [a, c] = us;
    c.at = free(b, a.at); c.out = 'down'; c.actions = 0; const was = structuredClone(s);
    key('g'); const up = structuredClone(game()); key('g'); expect(takeBackName()).toMatch(/put .* down/);
    key('z'); expect(game()).toEqual(up); expect(takeBackName()).toMatch(/picked up/); key('z'); expect(game()).toEqual(was);
  });
  it.each([['c', 'took cover'], ['x', 'kept watch']])('takes back what %s does, and says so', (k, said) => {
    const { s, us } = led(), was = structuredClone(s);
    key(k); expect(takeBackName()).toBe(`${s.crew[0].short} ${said}`); expect(us[0].actions).toBe(0);
    key('z'); expect(game()).toEqual(was); expect(takeBackName()).toBe('');
  });
  it('takes back the last thing first, whoever did it', () => {
    const { s, b, us } = led(), was = structuredClone(s);
    walk(b, us[0]); const walked = structuredClone(game()); key('2'); key('c'); const covered = structuredClone(game()); key('1'); key('x');
    key('z'); expect(game()).toEqual(covered); key('z'); expect(game()).toEqual(walked); key('z'); expect(game()).toEqual(was);
  });
  it.each([
    ['a shot', ['vanguard', 'engineer', 'medic'], ['2', 'f', 'Enter']],
    ['leaving', ['vanguard', 'engineer', 'medic'], ['2', 'l']],
    ['a pulse', ['vanguard', 'signals', 'medic'], ['2', 'r']],
    ['the end of the turn', ['vanguard', 'engineer', 'medic'], ['Space']],
  ] as [string, Roles, string[]][])('has nothing to take back after %s', (_, roles, keys) => {
    const { b, us } = led(roles); us[1].at = WAY_OUT[0]; walk(b, us[0]);
    for (const k of keys) key(k);
    expect(takeBackName()).toBe(''); expect(button('back')).toBeUndefined();
    const then = structuredClone(game()); key('z'); expect(game()).toEqual(then);
  });
  it('has nothing to take back after a charge', () => {
    const { b, us } = led(); walk(b, us[0]); key('2'); key('r'); for (const k of route(us[1].at, us[1].at)) key(k); key('w'); key('Enter'); key('Enter');
    expect(game().field!.clash!.used).toContain('charge'); expect(takeBackName()).toBe('');
  });
  it.each([['a word', 'talk', ['envoy', 'medic', 'engineer']], ['surgery', 'patch', ['medic', 'vanguard', 'engineer']]] as [string, string, Roles][])('has nothing to take back after %s', (_, act, roles) => {
    const { s, b, us, them } = led(roles); them[0].at = free(b, us[0].at); s.crew.find(c => c.id === us[1].id)!.hp--;
    us[1].at = next(us[0].at).find(i => i >= 0 && !b.who.some(q => q.at === i))!;
    key('3'); walk(b, us[2]); expect(takeBackName()).not.toBe(''); key('1'); key('r'); expect(ui.battle.doing).toBe(act); key('Enter');
    expect(game().field!.clash!.battle!.who[0].actions).toBeLessThan(2); expect(takeBackName()).toBe('');
  });
  it('has nothing to take back after a walk that drew a shot from a watch', () => {
    const { s, b, us, them } = led(); walk(b, us[0]); them[0].watch = 1; const rng = s.rng; key('2'); walk(b, us[1]);
    expect(game().rng).not.toBe(rng); expect(takeBackName()).toBe('');
  });
});

/** Press what it takes to do this. */
function pressed(act: BattleAct, say: (k: string) => void): void {
  const s = game(), b = s.field!.clash!.battle!, ours = b.who.filter(p => p.side === 'ours'), number = (id: string): string => `${ours.findIndex(p => p.id === id) + 1}`;
  if (ui.battle.doing || ui.battle.at) say('Escape');
  if (act.a === 'end') return say('Space');
  if (chosenOf(s)!.id !== act.who) say(number(act.who));
  say('Escape');
  const p = ours.find(q => q.id === act.who)!, point = (to: number): void => route(p.at, to).forEach(say);
  switch (act.a) {
    case 'move': point(act.to); return say('Enter');
    case 'shoot': say('f'); for (let i = 0; i < b.who.length && ui.battle.at !== act.at; i++) say('f'); return say('Enter');
    case 'talk': say('r'); point(b.who.find(q => q.id === act.at)!.at); return say('Enter');
    case 'patch': say('r'); point(b.who.find(q => q.id === act.whom)!.at); return say('Enter');
    case 'charge': say('r'); point(act.to); say('Enter'); return say('Enter');
    case 'pulse': return say('r');
    case 'duck': return say('c');
    case 'watch': return say('x');
    case 'leave': return say('l');
    case 'drop': return say('g');
    case 'lift': say('g'); if (ui.battle.doing === 'lift') say(number(act.whom)); return;
  }
}

describe('a whole battle with the keyboard only', () => {
  it.each([[5, ['vanguard', 'engineer', 'medic']], [11, ['envoy', 'signals', 'recon']], [23, ['medic', 'engineer', 'signals']]] as [number, Roles][])('goes from the choice to the report, seed %i', (seed, roles) => {
    before(roles, seed);
    const keys: string[] = [], say = (k: string): void => { keys.push(k); key(k); };
    say('1'); expect(game().field!.clash!.battle).toBeTruthy();
    for (let n = 0; n < 400 && !game().field!.clash!.over; n++) {
      const act = sensible(game()), want = structuredClone(game());
      expect(playBattle(want, act).ok).toBe(true);
      pressed(act, say);
      expect(game(), JSON.stringify(act)).toEqual(want);
    }
    expect(game().field!.clash!.over).toBeTruthy();
    const report = screen().find(n => typeof n.type === 'function' && n.type.name === 'End')!;
    expect(report).toBeTruthy();
    say('Enter'); expect(game().field?.clash ?? null).toBeNull();
    if (process.env.KEYS) console.log(`seed ${seed}: ${keys.join(' ')}`);
  });
});
