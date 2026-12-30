// The hexagons of a planet: every surveyed one says what it is for, and below it stands the next step.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VNode } from 'preact';
import { BAL } from '../src/content/balance.ts';
import { build, clear, could, knows, landIncome, lands, order, TILES, workReply } from '../src/core/ground.ts';
import { nextWindow } from '../src/core/income.ts';
import { clock, span, weeks } from '../src/core/time.ts';
import { LandScreen, PlotPanel } from '../src/ui/land.tsx';
import { surfaceLine } from '../src/ui/map.tsx';
import { begin, ui } from '../src/ui/session.ts';
import type { GameState, LandId, Res, World } from '../src/core/types.ts';
import { skip } from './helpers.ts';

vi.mock('preact/hooks', () => ({ useMemo: (f: () => unknown) => f(), useEffect: (f: () => unknown) => { effects.push(f); }, useState: (v: unknown) => [v, () => {}], useRef: () => ({ current: null }), useLayoutEffect: () => {} }));
vi.mock('../src/ui/stage.ts', async real => ({ ...await real<object>(), theatre: { land: { preview }, toPlot: () => {} } }));
const { effects, preview } = vi.hoisted(() => ({ effects: [] as (() => unknown)[], preview: vi.fn() }));

type Node = VNode<Record<string, unknown>>;
const OURS = ['Outpost', 'WorkRow'];
const nodes = (x: unknown): Node[] => {
  if (Array.isArray(x)) return x.flatMap(nodes); if (!x || typeof x !== 'object') return [];
  const n = x as Node, t = n.type as unknown; return typeof t === 'function' && OURS.includes(t.name) ? nodes((t as (p: unknown) => unknown)(n.props)) : [n, ...nodes(n.props.children)];
};
const words = (x: unknown): string => Array.isArray(x) ? x.map(words).join('') : typeof x === 'string' || typeof x === 'number' ? String(x) : x && typeof x === 'object' ? words((x as Node).props.children) : '';

/** A system a team has been to, its first planet fully surveyed, no outpost yet. */
function surveyed(): { s: GameState; w: World } {
  const s = begin('standard', true, 11), w = s.worlds[s.flags.first_world]; w.know = 3; w.station = 0; w.building = 0; w.owner = w.minor = ''; s.openings = 1; s.res.supply = 500;
  for (const p of w.planets) { p.seen = true; p.known = TILES; } ui.stage = 'game'; ui.land = { world: w.i, planet: 0, at: -1 }; return { s, w };
}
const panel = (s: GameState, w: World, at: number): Node[] => { ui.land = { ...ui.land!, at }; return nodes(PlotPanel({ s, w, planet: 0, at })); };
const step = (list: Node[]): Node => { const found = list.filter(n => String(n.props.class ?? '').split(' ').includes('next')); expect(found).toHaveLength(1); return found[0]; };
const rows = (list: Node[]): Node[] => list.filter(n => n.type === 'button' && String(n.props.class).startsWith('work'));
const press = (n: Node): void => (n.props.onClick as () => void)();
const hex = (w: World, ...kinds: LandId[]): number => lands(w, 0).findIndex(l => kinds.includes(l));

beforeEach(() => { ui.land = null; effects.length = 0; preview.mockClear(); });

describe('the places of a planet', () => {
  it('are on the screen before one runs into the limit, and say when more come', () => {
    const { s, w } = surveyed(), p = w.planets[0]; p.known = BAL.works.opening;
    const whole = (): string => words(nodes(LandScreen({ s })));
    expect(whole()).toContain('0 of 3'); expect(whole()).toContain('One more place at 12 surveyed hexagons, and one at 19.');
    expect(words(panel(s, w, hex(w, 'open')))).toContain('0 of 3 places taken.');
    p.known = 12; ui.land = { ...ui.land!, at: -1 }; expect(whole()).toContain('One more place at 19 surveyed hexagons.');
    p.known = TILES; expect(whole()).toContain('An outpost can keep 5 buildings running here.'); expect(whole()).not.toContain('more place');
  });
});

describe('a hexagon without an outpost', () => {
  it('shows what could stand there, at most three, and one button that starts the outpost', () => {
    const { s, w } = surveyed(), at = hex(w, 'open'), list = panel(s, w, at);
    expect(rows(list).length).toBeGreaterThan(0); expect(rows(list).length).toBeLessThanOrEqual(3); expect(words(list)).toMatch(/\+\d½? (Research|Supply) a week/);
    const b = step(list); expect(words(b)).toContain(`Build an outpost first: ${BAL.station.first} Supply, ${span(weeks(BAL.station.weeks))}`); expect(b.props.no).toBeUndefined(); expect(words(list)).toMatch(/goes, and is away for/);
    press(b); expect(w.building).toBeGreaterThan(0);
    const after = step(panel(s, w, at)); expect(words(after)).toContain('The outpost is being built'); expect(after.props.no).toBeTruthy(); expect(nodes(after.props.children).some(n => n.props.s === w.building)).toBe(true);
  });
  it('has something to say and one next step on every surveyed hexagon', () => {
    const { s, w } = surveyed();
    for (let at = 0; at < TILES; at++) { const list = panel(s, w, at); expect(words(list).length).toBeGreaterThan(20); step(list); }
  });
  it('says why an outpost cannot be started, and what to do about it', () => {
    const why = (change: (s: GameState, w: World) => void): string => { const { s, w } = surveyed(); change(s, w); const list = panel(s, w, hex(w, 'open')); expect(step(list).props.no).toBeTruthy(); return words(list); };
    expect(why(s => { s.openings = 0; s.charge = 0.5; })).toContain('The next gate window is there in');
    const { s } = surveyed(); s.openings = 0; expect(Number.isFinite(nextWindow(s))).toBe(true); expect(why(t => { t.openings = 0; })).toContain(clock(nextWindow(s)));
    expect(why(t => { t.res.supply = 0; })).toContain(`Needs ${BAL.station.first} Supply, and we have 0.`);
    expect(why(t => { for (const c of t.crew) { c.state = 'away'; c.left = 90; } })).toContain(`Nobody is free. The first one is back in ${clock(90)}.`);
    expect(why((_, w) => { w.know = 2; })).toContain('A team has to go there first.');
    expect(why((t) => { t.study.done = []; })).toContain('Research');
    expect(why((_, w) => { w.silent = true; })).toContain('Not any more.');
  });
});

describe('a hexagon with an outpost', () => {
  it('builds what is chosen, and it brings what was promised', () => {
    const { s, w } = surveyed(); w.station = 1; const at = order(w.planets[0]).find(t => knows(w.planets[0], t) && could(s, w, 0, t).length > 1 && workReply(s, w, 0, t, could(s, w, 0, t)[1].id).ok)!, second = could(s, w, 0, at)[1];
    ui.land!.pick = second.id; const list = panel(s, w, at), b = step(list); expect(words(b)).toBe('Build'); expect(rows(list).find(n => n.props['aria-pressed'])).toBe(rows(list)[1]);
    const had = (Object.keys(second.adds) as Res[]).map(r => [r, landIncome(w, r)] as const); press(b); expect(w.planets[0].works.map(k => [k.at, k.id])).toEqual([[at, second.id]]);
    skip(s, weeks(2)); for (const [r, n] of had) expect(landIncome(w, r) - n).toBe(second.adds[r]);
    const built = panel(s, w, at); expect(built.some(n => String(n.props.class ?? '').includes('next'))).toBe(false); expect(words(built)).toContain('Dismantle');
  });
  it('says on the button why it cannot be built yet', () => {
    const { s, w } = surveyed(); w.station = 1; const far = lands(w, 0).findIndex((l, t) => t > 6 && l === 'open'), list = panel(s, w, far);
    expect(rows(list).length).toBeGreaterThan(0); expect(step(list).props.no).toBe('It has to touch the gate, or something we built.'); expect(words(list)).toContain('It has to touch the gate');
  });
  it('lists the rest when asked', () => {
    const { s, w } = surveyed(); w.station = 1; s.study.done.push('overtones', 'drainage', 'good_manners', 'felt_lining'); const at = [1, 2, 3, 4, 5, 6].find(t => could(s, w, 0, t).length > 3)!;
    const list = panel(s, w, at); expect(rows(list)).toHaveLength(3); ui.land!.all = true; expect(rows(panel(s, w, at))).toHaveLength(could(s, w, 0, at).length);
  });
});

describe('a world that no longer answers', () => {
  it('lets nothing be dismantled, and pays nothing back', () => {
    const { s, w } = surveyed(), at = hex(w, 'open'); w.planets[0].works = [{ at, id: 'garden', left: 0 }]; w.silent = true;
    const list = panel(s, w, at); expect(words(list)).not.toContain('Dismantle'); expect(words(list)).not.toContain('a week');
    expect(clear(s, w, 0, at).ok).toBe(false); expect(s.res.supply).toBe(500); expect(w.planets[0].works).toHaveLength(1);
  });
});

describe('while the crew is busy', () => {
  it('says what is being built where nothing else can be done', () => {
    const { s, w } = surveyed(); w.station = 1; const at = [1, 2, 3, 4, 5, 6].find(t => could(s, w, 0, t).some(c => !c.locked))!;
    expect(build(s, w, 0, at, could(s, w, 0, at)[0].id).ok).toBe(true);
    const list = panel(s, w, 0), b = step(list); expect(words(b)).toContain('They are building:'); expect(b.props.no).toBeTruthy(); expect(nodes(b.props.children).some(n => n.props.s === w.planets[0].works[0].left)).toBe(true);
  });
});

describe('the line about the surface', () => {
  it('counts only what is finished as built', () => {
    const { w } = surveyed(), p = w.planets[0];
    expect(surfaceLine(p)).toBe(`Surface: ${TILES} of ${TILES} surveyed, nothing built`);
    p.works = [{ at: 1, id: 'garden', left: 30 }]; expect(surfaceLine(p)).toBe(`Surface: ${TILES} of ${TILES} surveyed, 1 being built`);
    p.works = [{ at: 1, id: 'garden', left: 0 }]; expect(surfaceLine(p)).toBe(`Surface: ${TILES} of ${TILES} surveyed, 1 built`);
    p.works.push({ at: 2, id: 'garden', left: 30 }); expect(surfaceLine(p)).toBe(`Surface: ${TILES} of ${TILES} surveyed, 1 built, 1 being built`);
  });
});

describe('stepping through the hexagons', () => {
  const steps = (s: GameState): Node[] => {
    const find = (x: unknown): Node | undefined => Array.isArray(x) ? x.map(find).find(Boolean) : x && typeof x === 'object' ? ((x as Node).type as { name?: string }).name === 'Steps' ? x as Node : find((x as Node).props.children) : undefined;
    const n = find(LandScreen({ s }))!; return nodes((n.type as unknown as (p: unknown) => unknown)(n.props)).filter(k => k.props.hot);
  };
  const go = (s: GameState, key: 'p' | 'n'): number => { press(steps(s).find(n => n.props.hot === key)!); return ui.land!.at; };

  it('goes round the surveyed hexagons in the order of exploring, both ways', () => {
    const { s, w } = surveyed(), p = w.planets[0]; p.known = 4; const list = order(p).slice(0, 4);
    expect([1, 2, 3, 4, 5].map(() => go(s, 'n'))).toEqual([...list, list[0]]);
    expect([1, 2].map(() => go(s, 'p'))).toEqual([list[3], list[2]]);
  });
  it('starts at an end when no surveyed hexagon is chosen', () => {
    const { s, w } = surveyed(), p = w.planets[0]; p.known = 4; const list = order(p).slice(0, 4), dark = order(p)[TILES - 1];
    for (const from of [-1, dark]) {
      ui.land = { world: w.i, planet: 0, at: from }; expect(go(s, 'n')).toBe(list[0]);
      ui.land = { world: w.i, planet: 0, at: from }; expect(go(s, 'p')).toBe(list[3]);
    }
  });
});

describe('the outline of the chosen building', () => {
  it('stands on the hexagon as soon as it is chosen, and goes when it is left', () => {
    vi.useFakeTimers();
    const { s, w } = surveyed(), at = hex(w, 'open'), [first, second] = could(s, w, 0, at);
    for (const choice of [first, second]) {
      ui.land!.pick = choice === first ? undefined : choice.id; effects.length = 0; panel(s, w, at);
      const leave = effects.map(f => f()); vi.runAllTimers(); expect(preview).toHaveBeenLastCalledWith(at, `work_${choice.id}`);
      for (const f of leave) (f as () => void)(); expect(preview).toHaveBeenLastCalledWith(-1, '');
    }
    vi.useRealTimers();
  });
});
