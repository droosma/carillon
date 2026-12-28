import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { VNode } from 'preact';
import { moves, playBattle, why, type BattleAct } from '../src/core/battle/battle.ts';
import { HEXES, hexAt, next, onField, WAY_OUT } from '../src/core/battle/field.ts';
import { newClash } from '../src/core/clash.ts';
import { run } from '../src/core/game.ts';
import { survey } from '../src/core/map.ts';
import { byId } from '../src/core/people.ts';
import type { Battle, Fighter, GameState } from '../src/core/types.ts';
import { autoChance } from '../src/core/battle/auto.ts';
import { forgetField, mark, setField, showEvents } from '../src/ui/battle-stage.ts';
import { theatre } from '../src/ui/stage.ts';
import { actionsOf, BattleScreen, chanceKey, chosenOf, onHex, person } from '../src/ui/battle.tsx';
import { FieldFight } from '../src/ui/fight.tsx';
import { listen } from '../src/ui/keys.ts';
import { act, begin, game, leave, loadText, saveText, trial, tryOut, ui } from '../src/ui/session.ts';
import { CELLS } from '../src/core/hex.ts';
import { BARS, frameOf, layoutOf } from '../src/view/battle-view.ts';
import type { Ground } from '../src/view/landing.ts';
import { loadPack } from '../src/view/models.ts';
import { Theatre } from '../src/view/theatre.ts';

const effects = vi.hoisted((): (() => void | (() => void))[] => []);
vi.mock('../src/ui/stage.ts', async original => ({ ...await original<object>(), theatre: {}, skyOf: () => {} }));
vi.mock('../src/audio/sound.ts', () => ({ sound: new Proxy({}, { get: () => () => {} }) }));
vi.mock('../src/view/glow.ts', () => ({ glow: () => new THREE.Texture() }));
vi.mock('preact/hooks', async original => ({ ...await original<object>(), useMemo: (f: () => unknown) => f(), useEffect: (f: () => void) => { effects.push(f); }, useLayoutEffect: () => {}, useRef: (v: unknown) => ({ current: v }), useState: (v: unknown) => [v, () => {}] }));

type Node = VNode<Record<string, any>>;
const all = (n: unknown): Node[] => Array.isArray(n) ? n.flatMap(all) : n && typeof n === 'object' ? [n as Node, ...all((n as Node).props.children)] : [];
const text = (n: unknown): string => Array.isArray(n) ? n.map(text).join('') : typeof n === 'string' || typeof n === 'number' ? String(n) : n && typeof n === 'object' ? text((n as Node).props.children) : '';
const unfold = (n: unknown): Node[] => all(n).flatMap(k => (typeof k.type === 'function' && ['Cards', 'Actions', 'End'].includes(k.type.name) ? [k, ...unfold((k.type as (p: unknown) => unknown)(k.props))] : [k]));
const screen = (): Node[] => unfold(BattleScreen({ s: game() }));
const button = (id: string): Node | undefined => screen().find(n => n.props['data-act'] === id);
const press = (id: string): void => { button(id)!.props.onClick(); };
const words = (cls: string): string => text(screen().filter(n => String(n.props.class ?? '').split(' ').includes(cls)));

const ROLE = { vanguard: 'vanguard', recon: 'pathfinder', engineer: 'wright', signals: 'listener', medic: 'medic', envoy: 'advocate' } as const;

function led(roles: (keyof typeof ROLE)[] = ['vanguard', 'engineer', 'medic']): { s: GameState; b: Battle; us: Fighter[]; them: Fighter[] } {
  Object.assign(ui, { busy: false, hurried: false, toasts: [], battle: { chosen: '', doing: '', at: '' } });
  const s = begin('standard', true, 5); s.stats.trips = 3; s.res.supply = 60; const w = s.worlds[s.flags.first_world]; survey(s, w, 0, 3); w.planets[0].left = 2; ui.stage = 'game';
  const team = s.crew.slice(0, 3); team.forEach((c, i) => { c.role = ROLE[roles[i]]; });
  expect(run(s, { do: 'launch', world: w.i, planet: 0, team: team.map(c => c.id), approach: 'quiet', kits: [] })).toEqual({ ok: true });
  const f = s.field!; s.queue = []; f.step = 'clash'; f.clash = newClash(s, 'bailiffs', { danger: 1 });
  expect(run(s, { do: 'lead' })).toEqual({ ok: true });
  const b = f.clash.battle!;
  return { s, b, us: b.who.filter(p => p.side === 'ours'), them: b.who.filter(p => p.side === 'theirs') };
}
const clear = (b: Battle): void => { b.field.kind = b.field.kind.map(() => 0); };

describe('what can be done', () => {
  it('is all there, with what it costs, and what cannot be done says why in the words of the rules', () => {
    const { s, us } = led(), labels = () => actionsOf(s, chosenOf(s)!).map(a => a.label);
    expect(labels()).toEqual(['Shoot', 'Take cover', 'Keep watch', 'Pick up', 'Leave']);
    expect(text(button('end'))).toContain('End turn');
    expect(button('leave')!.props['aria-disabled']).toBe('true');
    expect(text(button('leave'))).toContain('They are not on the way out.');
    expect(text(button('lift'))).toContain('There is nobody to pick up.');
    expect(text(button('duck'))).toContain('all that is left');
    us[0].actions = 0; ui.battle.chosen = us[0].id;
    for (const id of ['shoot', 'duck', 'watch']) expect(text(button(id)), id).toContain('They have no actions left.');
  });
  it('has the button of the role only for that role', () => {
    const { s, us } = led(['engineer', 'signals', 'medic']);
    const ids = (p: Fighter) => actionsOf(s, p).map(a => a.id);
    expect(ids(us[0])).toContain('charge'); expect(ids(us[1])).toContain('pulse'); expect(ids(us[2])).toContain('patch');
    const other = led(['envoy', 'vanguard', 'recon']);
    expect(actionsOf(other.s, other.us[0]).map(a => a.id)).toContain('talk');
    for (const p of other.us.slice(1)) expect(actionsOf(other.s, p)).toHaveLength(5);
  });
  it('tells the chosen one, their actions and the turn, the resolve and the blade', () => {
    const { s, b, us } = led();
    for (const q of us) expect(words('battle-cards')).toContain(byId(s, q.id)!.short);
    expect(words('battle-score')).toContain('Your turn'); expect(words('battle-score')).toContain('Turn 1 of 12'); expect(words('battle-score')).toContain(`Their resolve`); expect(words('battle-score')).toContain(String(b.resolve));
    b.blade = 1; expect(words('blade')).toContain('Call blade takes 1 more');
    b.blade = null; expect(screen().some(n => n.props.class === 'blade')).toBe(false);
    expect(text(button('end'))).toContain('3 can still do something');
  });
});

describe('each button leads to the right command', () => {
  it('walks to a hexagon in reach, and picks somebody by their card or their place', () => {
    const { s, b, us } = led(), p = us[0]; clear(b);
    const to = next(p.at).find(i => i >= 0 && !b.who.some(q => q.at === i))!;
    onHex(s, to, 'click'); expect(p.at).toBe(to); expect(p.actions).toBe(1);
    person(s, us[2].id); expect(ui.battle.chosen).toBe(us[2].id);
    onHex(s, us[1].at, 'click'); expect(ui.battle.chosen).toBe(us[1].id);
  });
  it('aims at a warden with the first click and shoots with the second', () => {
    const { s, b, us, them } = led(), p = us[0]; clear(b);
    onHex(s, them[0].at, 'click'); expect(ui.battle).toMatchObject({ doing: 'shoot', at: them[0].id }); expect(p.actions).toBe(2); expect(words('battle-hint')).toMatch(/\d+% to hit/);
    onHex(s, them[0].at, 'click'); expect(p.actions).toBe(0); expect(ui.battle.chosen).toBe(us[1].id);
  });
  it('aims with Shoot and fires with a second press', () => {
    const { us } = led(); clear(game().field!.clash!.battle!);
    press('shoot'); expect(ui.battle.doing).toBe('shoot'); expect(us[0].actions).toBe(2); press('shoot'); expect(us[0].actions).toBe(0);
  });
  it('takes cover, keeps watch and ends the turn', () => {
    const { s, b, us } = led(); clear(b);
    press('duck'); expect(us[0].ducked).toBe(true);
    press('watch'); expect(us[1].watch).toBeGreaterThan(0);
    press('end'); expect(s.field!.clash!.over || b.turn).toBe(2);
  });
  it('shows a charge before it is thrown, also over our own people', () => {
    const { s, b, us } = led(['engineer', 'medic', 'vanguard']), p = us[0]; clear(b);
    us[1].at = next(p.at).find(i => i >= 0)!;
    press('charge'); onHex(s, us[1].at, 'click');
    expect(p.actions).toBe(2); expect(words('battle-hint')).toContain(byId(s, us[1].id)!.short); expect(words('battle-hint')).toContain('Click again to throw.');
    onHex(s, us[1].at, 'click'); expect(p.actions).toBe(1); expect(s.field!.clash!.used).toContain('charge');
  });
  it('sends a pulse at once', () => {
    const { s } = led(['signals', 'medic', 'vanguard']); press('pulse'); expect(s.field!.clash!.used).toContain('tone');
  });
  it('treats a neighbour, and opens a channel to somebody who can hear, with a second click', () => {
    const m = led(['medic', 'engineer', 'vanguard']), [medic, friend] = m.us; clear(m.b);
    friend.at = next(medic.at).find(i => i >= 0)!; byId(m.s, friend.id)!.hp = 1;
    press('patch'); expect(ui.battle).toMatchObject({ doing: 'patch', at: friend.id }); person(m.s, friend.id); expect(m.s.field!.clash!.used).toContain('patch');
    const e = led(['envoy', 'engineer', 'vanguard']), [envoy] = e.us; clear(e.b);
    e.them[0].at = next(envoy.at).find(i => i >= 0 && !e.b.who.some(q => q.at === i))!;
    press('talk'); expect(ui.battle).toMatchObject({ doing: 'talk', at: e.them[0].id }); onHex(e.s, e.them[0].at, 'click'); expect(envoy.actions).toBe(1);
  });
  it('picks up whoever is down beside them, puts them down again, and leaves by the way out', () => {
    const { b, us } = led(), [a, c] = us; clear(b);
    c.at = next(a.at).find(i => i >= 0)!; c.out = 'down'; c.actions = 0;
    press('lift'); expect(a.carries).toBe(c.id);
    press('drop'); expect(a.carries).toBeUndefined(); expect(c.out).toBe('down');
    a.at = WAY_OUT[0]; press('leave'); expect(a.out).toBe('left');
  });
  it('auto resolves from the corner', () => {
    const { s } = led(), auto = screen().find(n => String(n.props.class).includes('battle-auto'))!;
    expect(text(auto.props.children)).toMatch(/Auto resolve, \d+% to win/); auto.props.onClick(); expect(s.field!.clash!.over).toBeTruthy(); expect(s.field!.clash!.battle).toBeUndefined();
  });
  it('says why they cannot walk to a hexagon, in the words of the rules', () => {
    const { s, b, us } = led(), p = us[0]; clear(b);
    const far = HEXES.findIndex((_, i) => !moves(s, p.id).has(i) && !b.who.some(q => q.at === i));
    const no = why(s, { a: 'move', who: p.id, to: far }); expect(no).not.toBe('');
    onHex(s, far, 'click'); expect(ui.toasts.map(t => t.text)).toEqual([no]); expect(p.actions).toBe(2);
  });
  it('starts the next battle with nothing aimed, after one that was auto resolved', () => {
    const { s } = led(['engineer', 'medic', 'vanguard']); press('charge'); expect(ui.battle.doing).toBe('charge');
    screen().find(n => String(n.props.class).includes('battle-auto'))!.props.onClick();
    s.field!.clash = newClash(s, 'bailiffs', { danger: 1 });
    expect(act({ do: 'lead' }).ok).toBe(true); expect(ui.battle).toEqual({ chosen: '', doing: '', at: '' });
  });
  it('asks again how likely winning is when somebody leaves or is hurt within a turn', () => {
    const { s, b, us } = led(), keys = [chanceKey(s)];
    byId(s, us[0].id)!.hp -= 1; keys.push(chanceKey(s));
    us[1].out = 'left'; keys.push(chanceKey(s));
    s.field!.clash!.used.push('charge'); keys.push(chanceKey(s));
    expect(new Set(keys).size).toBe(4); expect(b.turn).toBe(1);
  });
  it('lets the keyboard press a button after a click that only made the picture hurry', () => {
    const heard = new Map<string, (e: object) => void>();
    vi.stubGlobal('addEventListener', (type: string, f: (e: object) => void) => { heard.set(type, f); });
    vi.stubGlobal('document', { activeElement: null, querySelectorAll: () => [] });
    try {
      const { us } = led(); listen(); ui.busy = true; heard.get('pointerdown')!({}); expect(ui.hurried).toBe(true);
      ui.busy = false; heard.get('keydown')!({ key: 'Tab', code: 'Tab', ctrlKey: true });
      press('duck'); expect(us[0].ducked).toBe(true);
    } finally { vi.unstubAllGlobals(); }
  });
  it('does nothing with a click that only made the picture hurry', () => {
    const { s, us } = led(); ui.hurried = true; press('duck'); onHex(s, us[1].at, 'click'); expect(us[0].ducked).toBeUndefined(); expect(ui.battle.chosen).toBe('');
  });
});

describe('aiming', () => {
  it.each(['charge', 'patch', 'talk', 'shoot'] as const)('draws no way and no reach while a %s is aimed', doing => {
    const { s, b, us, them } = led(); clear(b);
    const to = next(us[0].at).find(i => i >= 0 && !b.who.some(q => q.at === i))!, drawn: Record<string, any[]> = {};
    const grid = new Proxy({}, { get: (_, key: string) => (...args: any[]) => { drawn[key] = args; } });
    theatre.battle = { grid } as unknown as Theatre['battle'];
    try {
      mark(s, us[0].id, to, null);
      expect(drawn.way[0]).toEqual([us[0].at, to]); expect(drawn.show[0]).toContain('near');
      mark(s, us[0].id, to, doing === 'shoot' || doing === 'talk' ? them[0].id : null, -1, doing);
      expect(drawn.way[0]).toEqual([]); expect(drawn.show[0]).not.toContain('near'); expect(drawn.show[0]).not.toContain('far');
    } finally { theatre.battle = undefined as unknown as Theatre['battle']; }
  });
});

describe('the hint', () => {
  const ROOM = 150;
  it('has what to do first, and is short enough for its box with the longest names', () => {
    const { s, b, us, them } = led(['engineer', 'medic', 'envoy']), seenHints: string[] = [];
    us.forEach((p, i) => { byId(s, p.id)!.short = ['Haverkamp', 'Salvatore', 'Agnieszka'][i]; });
    clear(b); const centre = hexAt(0, 0), spots = [centre, ...next(centre)];
    [...us, ...them].slice(0, spots.length).forEach((p, i) => { p.at = spots[i]; });
    b.field.kind = b.field.kind.map((_, i) => (spots.includes(i) ? 1 : 0));
    byId(s, us[0].id)!.hp = 1;
    const tell = (p: Fighter, doing: typeof ui.battle.doing, at = ''): string => { ui.battle = { chosen: p.id, doing, at }; const hint = words('battle-hint'); seenHints.push(hint); return hint; };
    expect(tell(us[0], 'charge', String(centre))).toMatch(/^Click again to throw\. Hits .*Haverkamp/);
    expect(tell(us[0], 'shoot', them[0].id)).toMatch(/^Click again to shoot\./);
    expect(tell(us[1], 'patch', us[0].id)).toMatch(/^Click them again to operate\./);
    expect(tell(us[2], 'talk', them[0].id)).toMatch(/^Click them again to speak\./);
    for (const doing of ['', 'charge', 'patch', 'talk', 'lift'] as const) tell(us[0], doing);
    us[0].actions = 0; tell(us[0], '');
    for (const p of us) p.out = 'down'; tell(us[0], '');
    for (const hint of seenHints) expect(hint.length, hint).toBeLessThanOrEqual(ROOM);
  });
  it('has the whole width of a narrow screen, above the team', () => {
    const css = readFileSync(new URL('../src/ui/battle.css', import.meta.url), 'utf8');
    expect(css).toContain('.battle-head{max-height:100px;overflow:hidden;padding:4px 4px 0;gap:2px}');
    expect(css).toContain('top:100px;justify-content:center;gap:4px;max-height:calc(var(--top-narrow) - 100px)');
  });
});

describe('the turn of the wardens', () => {
  it('lets nothing be pressed but skipping', () => {
    const { s, b } = led(); clear(b);
    press('end'); ui.busy = true;
    const shown = screen(), deeds = shown.filter(n => n.props['data-act']);
    expect(text(shown)).toContain('Their turn'); expect(text(shown.filter(n => n.props.class === 'small'))).toContain('Skip');
    for (const n of deeds) expect(n.props['aria-disabled'], n.props['data-act']).toBe('true');
    const before = JSON.stringify(s);
    for (const n of deeds) n.props.onClick();
    onHex(s, hexAt(0, 3), 'click'); person(s, b.who[1].id);
    expect(JSON.stringify(s)).toBe(before);
    ui.busy = false; expect(words('battle-score')).toContain('Your turn');
  });
});

describe('the last action of somebody', () => {
  it('chooses the next one who can still act', () => {
    const { us } = led(); us[1].actions = 0; press('duck'); expect(ui.battle.chosen).toBe(us[2].id);
  });
  it('turns End turn golden when nobody has one left', () => {
    const { us } = led(); for (const p of us) p.actions = 0;
    expect(String(button('end')!.props.class)).toContain('gold'); expect(text(button('end'))).toContain('Nobody has an action left');
  });
});

describe('the end of a battle', () => {
  it.each([['won', 'They have had enough'], ['talked', 'Talked down'], ['fled', 'We got out'], ['driven', 'Driven back'], ['lost', 'Nobody is left standing']] as const)('shows what it came to when it is %s, and goes on', (how, title) => {
    const { s } = led(), c = s.field!.clash!;
    c.over = how; c.last = { lead: s.field!.team[0], text: 'It is over.', lines: ['It is over.'], who: {}, changes: [{ text: 'Echo +1', tone: 'bad', kind: 'echo' }] };
    const shown = screen(), end = unfold(shown.find(n => typeof n.type === 'function' && n.type.name === 'End'));
    expect(text(shown)).toContain(title); expect(end.some(n => typeof n.type === 'function' && n.type.name === 'Round')).toBe(true);
    end.find(n => n.props.hot === 'Enter')!.props.onClick(); expect(s.field?.clash ?? null).toBeNull();
  });
});

describe('a question about an action', () => {
  it('is answered as the action would be, and changes nothing', () => {
    const seen = new Set<string>();
    for (const roles of [['engineer', 'signals', 'medic'], ['envoy', 'vanguard', 'recon']] as (keyof typeof ROLE)[][]) {
      const { s, b, us, them } = led(roles);
      const situations: (() => void)[] = [() => {}, () => { for (const p of us) p.actions = 0; }, () => { for (const p of us) p.actions = 2; us[0].at = WAY_OUT[0]; us[1].out = 'down'; us[1].at = next(us[2].at).find(i => i >= 0)!; }, () => { b.blade = 0; us[0].carries = us[1].id; us[1].out = 'carried'; }, () => { s.field!.clash!.used.push('charge', 'tone', 'patch'); delete us[0].carries; us[1].out = undefined; us[2].out = 'down'; }];
      for (const situation of situations) {
        situation();
        for (const p of us) {
          const acts: BattleAct[] = [{ a: 'move', who: p.id, to: 0 }, { a: 'move', who: p.id, to: next(p.at).find(i => i >= 0)! }, { a: 'shoot', who: p.id, at: them[0].id }, { a: 'talk', who: p.id, at: them[0].id }, { a: 'patch', who: p.id, whom: us[1].id }, { a: 'charge', who: p.id, to: p.at }, { a: 'charge', who: p.id, to: 0 }, { a: 'pulse', who: p.id }, { a: 'duck', who: p.id }, { a: 'watch', who: p.id }, { a: 'leave', who: p.id }, { a: 'lift', who: p.id, whom: us[1].id }, { a: 'lift', who: p.id, whom: us[2].id }, { a: 'drop', who: p.id }, { a: 'end' }];
          for (const a of acts) {
            const before = JSON.stringify(s), answer = why(s, a), real = playBattle(structuredClone(s), a);
            expect(answer).toBe(real.ok ? '' : real.why); expect(JSON.stringify(s)).toBe(before); seen.add(a.a + (answer ? ' no' : ' yes'));
          }
        }
      }
    }
    for (const a of ['move', 'shoot', 'talk', 'patch', 'charge', 'pulse', 'duck', 'watch', 'leave', 'lift', 'drop']) expect([...seen], a).toContain(`${a} no`);
    for (const a of ['move', 'duck', 'watch', 'charge', 'pulse', 'end', 'leave', 'lift']) expect([...seen], a).toContain(`${a} yes`);
  });
});

describe('without ?battle', () => {
  it('has no way into a battle on the ground', () => {
    const { s } = led(); delete s.field!.clash!.battle;
    expect(trial).toBe(false);
    const tree = all(FieldFight({ s: game() }));
    expect(tree.some(n => typeof n.type === 'function' && n.type.name === 'Before')).toBe(false);
  });
});

describe('the room the screen takes', () => {
  beforeAll(async () => {
    vi.stubGlobal('window', { clearTimeout, setTimeout }); vi.stubGlobal('addEventListener', () => {});
    for (const file of readdirSync('tools/art/models').filter(f => f.endsWith('.ts'))) await loadPack(new Blob([readFileSync(`public/art/${file.replace(/ts$/, 'bin')}`)]));
  });
  afterAll(() => { vi.unstubAllGlobals(); });
  const css = readFileSync(new URL('../src/ui/battle.css', import.meta.url), 'utf8'), phone = css.slice(css.indexOf('@media (max-width:760px){'));

  it.each([[1280, 720], [1920, 1080], [390, 844], [768, 1024], [900, 700], [667, 375], [844, 390]])('leaves everybody on the field in sight at %ix%i', (width, height) => {
    const bars = BARS[layoutOf(width, height)];
    for (const seed of [1, 978, 1955, 2932]) {
      const { b } = led(); const canvas = { clientWidth: width, clientHeight: height, style: {}, addEventListener: () => {} };
      const t = new Theatre(canvas as unknown as HTMLCanvasElement); t.film = { use: () => {} } as unknown as Theatre['film'];
      const ground: Ground = { home: false, biome: 'meadow', look: seed, silent: false, marks: [], sky: [], field: b.field, plots: CELLS.slice(0, 19).map(([q, r], i) => ({ q, r, look: seed + i * 131, land: i ? 'open' : 'gate', seen: true, core: '' })) };
      const view = t.toBattle(ground); t.close.tick(100);
      for (const p of b.who.filter(onField)) for (const high of [0, 0.1]) {
        const h = view.arena.at[p.at], at = new THREE.Vector3(h.x, h.y + high, h.z).project(t.close.cam), x = ((at.x + 1) / 2) * width, y = ((1 - at.y) / 2) * height;
        const where = `${p.id} at ${HEXES[p.at]}, seed ${seed}`;
        expect(x, where).toBeGreaterThan(0); expect(x, where).toBeLessThan(width);
        expect(y, where).toBeGreaterThan(bars.top); expect(y, where).toBeLessThan(height - bars.bottom);
      }
      t.endBattle();
    }
  });
  it('is no more than the camera knows of, and never a third of the field at 1280x720', () => {
    expect(css).toContain('.battle-head{position:absolute;left:0;right:0;top:0;max-height:var(--top)');
    expect(css).toContain('max-height:calc(var(--bottom) - 14px)'); expect(css).toContain('height:calc(var(--bottom) - 18px)');
    expect(BARS.wide.top + BARS.wide.bottom).toBeLessThan(720 * 0.35);
  });
  it('stands above and below the field on a phone, with nothing sideways at 390 px', () => {
    expect(phone).toContain('grid-template-columns:repeat(4,1fr)');
    expect(phone).toContain('.game .btn.deed,.game .btn.deed.end{width:auto;min-width:0');
    expect(phone).toContain('height:calc(var(--bottom-narrow) - 8px)');
    expect(5 * 70 + 4 * 4).toBeLessThanOrEqual(390);
  });
  it('keeps the team and what they can do apart, on a tablet and on a phone on its side', () => {
    expect([[1280, 720], [1000, 700], [999, 700], [768, 1024], [761, 700], [760, 844], [390, 844], [844, 390], [667, 375]].map(([w, h]) => layoutOf(w, h)))
      .toEqual(['wide', 'wide', 'mid', 'mid', 'mid', 'narrow', 'narrow', 'short', 'short']);
    expect(css).toContain('@media (min-width:761px) and (max-width:999px) and (min-height:501px){');
    expect(css).toContain('top:var(--top);justify-content:center;max-height:calc(var(--top-mid) - var(--top))');
    expect(css).toContain('@media (max-width:999px) and (max-height:500px){');
    expect(css).toContain('max-height:calc(var(--top-short) - 64px)');
  });
  it('keeps the free part of the picture the right way up, however low the screen is', () => {
    for (const [width, height] of [[667, 375], [390, 300], [1280, 200], [800, 320]]) { const { low, high } = frameOf(width, height); expect(high, `${width}x${height}`).toBeGreaterThan(low); }
  });
});

describe('while what happened is being shown', () => {
  const card = (id: string): Node => screen().find(n => n.type === 'button' && String(n.props['aria-label'] ?? '').startsWith(`${byId(game(), id)!.short}, `))!;
  const health = (id: string): number => all(card(id)).find(n => typeof n.type === 'function' && n.type.name === 'Health')!.props.of.hp;
  const auto = (): string => words('battle-auto');
  const drawn = <T>(test: () => Promise<T>): Promise<T> => {
    const quiet: any = new Proxy({}, { get: () => () => {} });
    Object.assign(theatre, { toBattle: () => {}, follow: () => {}, clearCover: () => {}, breakBlade: () => {}, land: quiet, battle: { squad: new Proxy({}, { get: (_, key) => () => (key === 'differs' ? [] : undefined) }), grid: quiet } });
    vi.stubGlobal('window', globalThis); vi.useFakeTimers();
    return test().finally(async () => { await vi.advanceTimersByTimeAsync(20000); forgetField(); vi.useRealTimers(); vi.unstubAllGlobals(); for (const key of Object.keys(theatre)) delete (theatre as unknown as Record<string, unknown>)[key]; });
  };
  const walk = (p: Fighter, from: number) => ({ e: 'move' as const, who: p.id, path: [from, from, from, from, from, from] });
  const over = async (done: Promise<void>): Promise<void> => { await vi.advanceTimersByTimeAsync(20000); await done; };

  it('has the card, the buttons and the auto resolve chance of before the command until it has been seen', () => drawn(async () => {
    const { s, us } = led(), [p, q] = us; setField(s);
    const actions = (): string[] => ['shoot', 'duck', 'watch'].map(id => text(button(id)));
    ui.battle.chosen = q.id; const theirButtons = actions(); ui.battle.chosen = p.id;
    const then = { health: health(p.id), label: card(p.id).props['aria-label'], auto: auto() };
    const from = p.at; press('duck');
    const done = showEvents(s, [walk(p, from)]);
    for (const k of us) byId(s, k.id)!.hp = 1;
    q.actions = 0;
    expect(ui.busy).toBe(true);
    expect({ health: health(p.id), label: card(p.id).props['aria-label'], auto: auto() }).toEqual(then);
    expect(actions()).toEqual(theirButtons);
    await over(done);
    expect(ui.busy).toBe(false);
    expect(health(p.id)).toBe(1); expect(card(p.id).props['aria-label']).toContain('0 actions left');
    ui.battle.chosen = q.id; expect(actions()).not.toEqual(theirButtons);
    expect(auto()).toBe(`Auto resolve, ${autoChance(s)}% to win`); expect(auto()).not.toBe(then.auto);
  }));

  it('has no button still aimed once the shot has been given', () => drawn(async () => {
    const { s, b, us, them } = led(); clear(b); setField(s);
    press('shoot'); expect(button('shoot')!.props['aria-pressed']).toBe(true);
    press('shoot');
    const done = showEvents(s, [walk(us[0], us[0].at), { e: 'duck', who: them[0].id }]);
    expect([ui.busy, button('shoot')!.props['aria-pressed']]).toEqual([true, false]);
    await over(done);
  }));

  it('keeps somebody chosen who goes down, until they are seen to fall', () => drawn(async () => {
    for (let rng = 1; rng < 200; rng++) {
      const { s, b, us, them } = led(); clear(b); s.rng = rng; const [p] = us, from = p.at;
      byId(s, p.id)!.hp = 1; for (const t of them) t.watch = 2; setField(s); ui.battle.chosen = p.id;
      const to = next(from).find(i => i >= 0 && !b.who.some(q => q.at === i))!;
      onHex(s, to, 'click');
      if (p.out !== 'down') { forgetField(); continue; }
      const done = showEvents(s, [walk(p, from), { e: 'down', who: p.id }]);
      expect([ui.busy, card(p.id).props['aria-pressed']]).toEqual([true, true]);
      await over(done);
      expect(card(p.id).props['aria-label']).toContain('down'); expect(card(p.id).props['aria-pressed']).toBe(false);
      return;
    }
    expect.unreachable('nobody went down');
  }));

  it('keeps the auto resolve button, and no end, until the last of the fight has been seen', () => drawn(async () => {
    const { s, us } = led(), [p] = us, ending = () => screen().some(n => typeof n.type === 'function' && n.type.name === 'End'); setField(s);
    screen(); press('duck');
    const done = showEvents(s, [walk(p, p.at)]); s.field!.clash!.over = 'won';
    expect([ending(), auto().startsWith('Auto resolve')]).toEqual([false, true]);
    await over(done);
    expect([ending(), auto()]).toEqual([true, '']);
  }));

  it('tells no chance to win that has not been worked out for this battle', () => drawn(async () => {
    led(); screen();
    const { s } = led(); setField(s); ui.busy = true;
    expect(auto()).toBe('Auto resolve');
    ui.busy = false;
    expect(auto()).toBe(`Auto resolve, ${autoChance(s)}% to win`);
  }));
});

describe('the suit', () => {
  const card = (short: string): Node => screen().find(n => String(n.props['aria-label'] ?? '').startsWith(`${short},`))!;
  const ring = (short: string): string => String(all(card(short)).find(n => String(n.props.class ?? '').split(' ').includes('suit'))!.props.class);

  it('is a whole ring round the health on the card, and broken once it has taken its hit, also in words', () => {
    const { s, us } = led(), short = byId(s, us[0].id)!.short;
    expect(card(short).props['aria-label']).toContain('suit whole'); expect(ring(short)).toBe('suit');
    us[0].suit = 0;
    expect(card(short).props['aria-label']).toContain('suit broken'); expect(ring(short)).toBe('suit broken');
  });
});

describe('what runs later than its drawing', () => {
  const gone: [string, () => unknown][] = [
    ['Auto resolve', () => act({ do: 'auto' })],
    ['To the first screen', () => leave()],
    ['another trial', () => tryOut(structuredClone(game()))],
    ['a loaded game', () => loadText(saveText())],
  ];
  const drawn = (then: (later: { paint: () => void; drawings: string[] }) => void): void => {
    const drawings: string[] = [], grid = new Proxy({}, { get: (_, key: string) => () => { drawings.push(key); } });
    Object.assign(theatre, { battle: { grid } });
    vi.useFakeTimers();
    try {
      effects.length = 0; BattleScreen({ s: game() }); for (const effect of effects) effect();
      then({ paint: () => { vi.advanceTimersByTime(1); }, drawings });
    } finally { vi.clearAllTimers(); vi.useRealTimers(); for (const key of Object.keys(theatre)) delete (theatre as unknown as Record<string, unknown>)[key]; }
  };

  it('draws while the battle is on', () => { led(); drawn(({ paint, drawings }) => { paint(); expect(drawings).toContain('show'); }); });

  it.each(gone)('draws nothing after %s', (_, end) => {
    led(); drawn(({ paint, drawings }) => { end(); paint(); expect(drawings).toEqual([]); });
  });

  it.each(gone)('takes no pointer and no wheel after %s', (_, end) => {
    const { them } = led();
    drawn(({ drawings }) => {
      end(); ui.battle = { chosen: '', doing: 'shoot', at: '' };
      theatre.onHex(them[0].at, 'hover'); theatre.onHex(them[0].at, 'click');
      expect(theatre.onWheel(1)).toBe(false);
      expect(drawings).toEqual([]); expect(ui.battle).toEqual({ chosen: '', doing: 'shoot', at: '' });
    });
  });
});
