// The hexagons of a planet: every surveyed one says what it is for, and below it stands the next step.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VNode } from 'preact';
import { BAL } from '../src/content/balance.ts';
import { could, knows, landIncome, lands, order, TILES, workReply } from '../src/core/ground.ts';
import { nextWindow } from '../src/core/income.ts';
import { clock, span, weeks } from '../src/core/time.ts';
import { PlotPanel } from '../src/ui/land.tsx';
import { begin, ui } from '../src/ui/session.ts';
import type { GameState, LandId, Res, World } from '../src/core/types.ts';
import { skip } from './helpers.ts';

vi.mock('preact/hooks', () => ({ useMemo: (f: () => unknown) => f(), useEffect: () => {}, useState: (v: unknown) => [v, () => {}], useRef: () => ({ current: null }), useLayoutEffect: () => {} }));
vi.mock('../src/ui/stage.ts', async real => ({ ...await real<object>(), theatre: { land: { preview: () => {} }, toPlot: () => {} } }));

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

beforeEach(() => { ui.land = null; });

describe('a hexagon without an outpost', () => {
  it('shows what could stand there, at most three, and one button that starts the outpost', () => {
    const { s, w } = surveyed(), at = hex(w, 'open'), list = panel(s, w, at);
    expect(rows(list).length).toBeGreaterThan(0); expect(rows(list).length).toBeLessThanOrEqual(3); expect(words(list)).toMatch(/\+\d½? (Research|Supply) a week/);
    const b = step(list); expect(words(b)).toContain(`Build an outpost first: 12 Supply, ${span(weeks(BAL.station.weeks))}`); expect(b.props.no).toBeUndefined(); expect(words(list)).toMatch(/goes, and is away for/);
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
    expect(why(t => { t.res.supply = 0; })).toContain('Needs 12 Supply, and we have 0.');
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
