// The way house where a team meets it: at a gate and in the planner of a mission. And the desk card for an attack that was heard.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VNode } from 'preact';
import { FOES } from '../src/content/foes.ts';
import { PURPOSES } from '../src/content/purposes.ts';
import { echoOf, teamOf, tripCost } from '../src/core/field.ts';
import { choosePurpose, shareOf } from '../src/core/purpose.ts';
import { signed } from '../src/core/text.ts';
import { clock, now, weeks } from '../src/core/time.ts';
import type { Expedition, GameState, World } from '../src/core/types.ts';
import { Asked, SystemPanel } from '../src/ui/map.tsx';
import { AtGate, Houses } from '../src/ui/onward.tsx';
import { begin, ui } from '../src/ui/session.ts';
import { lab, outposts } from './helpers.ts';

vi.mock('preact/hooks', () => ({ useMemo: (f: () => unknown) => f(), useEffect: () => {}, useState: (v: unknown) => [v, () => {}], useRef: () => ({ current: null }), useLayoutEffect: () => {} }));
vi.mock('../src/ui/pictures.ts', () => ({ crewPicture: () => '', facePicture: () => '', globePicture: () => '' }));

type Node = VNode<Record<string, unknown>>;
const nodes = (x: unknown): Node[] => {
  if (Array.isArray(x)) return x.flatMap(nodes); if (!x || typeof x !== 'object') return [];
  const n = x as Node, t = n.type as unknown; return typeof t === 'function' && (t as { name: string }).name === 'Houses' ? nodes((t as (p: unknown) => unknown)(n.props)) : [n, ...nodes(n.props.children)];
};
const words = (x: unknown): string => Array.isArray(x) ? x.map(words).join('') : typeof x === 'string' || typeof x === 'number' ? String(x) : x && typeof x === 'object' ? words((x as Node).props.children) : '';
const has = (n: Node, c: string): boolean => String(n.props.class ?? '').split(' ').includes(c);
const press = (n: Node): void => (n.props.onClick as () => void)();

function game(n: number): { s: GameState; worlds: World[] } {
  const s = begin('standard', true, 11), made = outposts(...Array.from({ length: n }, () => 'meadow' as const));
  const worlds = made.s.worlds.filter(w => made.worlds.includes(w)).map(w => (s.worlds[w.i] = w));
  for (const w of worlds) { const at = lab(w, 2); w.planets[0].works.push({ at: at === 1 ? 2 : 1, id: 'mast', left: 0 }, { at: at === 3 ? 4 : 3, id: 'garden', left: 0 }); }
  s.res.supply = 500; ui.stage = 'game'; ui.panel = null; ui.leap = null; return { s, worlds };
}
function atGate(s: GameState, world: number): Expedition {
  const team = s.crew.slice(0, 3); for (const c of team) { c.state = 'away'; c.strain = 2; }
  return s.field = { world, planet: 0, team: team.map(c => c.id), approach: 'quiet', kits: [], stage: 1, stages: 1, finished: true, haul: { res: {}, relics: [], kits: [], study: 0, chords: 0 }, pip: 0, next: null, down: {}, wayHome: false, step: 'gate', run: null, clash: null, seen: [], spent: [], routed: false, report: null };
}
const houses = (s: GameState): Node[] => nodes(Houses({ s, f: s.field! })).filter(n => typeof n.props.onClick === 'function');

beforeEach(() => { ui.leap = null; ui.plan = null; ui.world = -1; });

describe('the way houses a gate reaches', () => {
  it('offers a rest where the team is', () => {
    const { s, worlds: [w] } = game(1); choosePurpose(s, w, 'haven'); const f = atGate(s, w.i), [b] = houses(s);
    expect(words(b)).toBe('Rest in our way house here'); expect(b.props.no).toBeUndefined();
    press(b); expect(f.rested).toBe(true); expect(teamOf(s).every(c => c.strain === 0)).toBe(true);
  });
  it('names the price of one at another gate, and takes the team there', () => {
    const { s, worlds: [a, w] } = game(2); choosePurpose(s, w, 'haven'); const f = atGate(s, a.i), [b] = houses(s), price = tripCost(s, w, 3, 'quiet', a), echo = echoOf(s, 'quiet', 3), was = { supply: s.res.supply, echo: s.echo };
    expect(words(b)).toBe(`Go to the way house on ${w.name}: ${price} Supply, Echo ${signed(echo)}`); expect(b.props.no).toBeUndefined();
    press(b); expect(f.world).toBe(w.i); expect(was.supply - s.res.supply).toBe(price); expect(s.echo - was.echo).toBe(echo);
  });
  it('says why when the Supply is missing', () => {
    const { s, worlds: [a, w] } = game(2); choosePurpose(s, w, 'haven'); const f = atGate(s, a.i); s.res.supply = 0; const [b] = houses(s);
    expect(b.props.no).toBe(`Needs ${tripCost(s, w, 3, 'quiet', a)} Supply.`); press(b); expect(f.world).toBe(a.i);
  });
  it('shows nothing when we have none', () => {
    const { s, worlds: [a] } = game(1); atGate(s, a.i); expect(Houses({ s, f: s.field! })).toBeNull();
  });
});

describe('the screen at the gate', () => {
  const screen = (s: GameState): Node[] => nodes(AtGate({ s, f: s.field! }));
  const onwardButton = (s: GameState): Node => screen(s).find(n => n.props.icon === 'opening')!;
  it('offers the way house when it is the only thing in reach', () => {
    const { s, worlds: [a, w] } = game(2); choosePurpose(s, w, 'haven'); for (const k of s.worlds) if (k !== a && k !== w) k.kind = 'void';
    for (const p of [a, w].flatMap(k => k.planets)) p.left = 0; atGate(s, a.i);
    expect(screen(s).some(n => words(n).startsWith(`Go to the way house on ${w.name}`))).toBe(true);
    const b = onwardButton(s); expect(b.props.no).toBe('No gate we know answers from here.'); press(b); expect(ui.leap).toBeNull();
  });
  it('opens the map when there is somewhere to go on to', () => {
    const { s, worlds: [a, w] } = game(2); choosePurpose(s, w, 'haven'); atGate(s, a.i); const b = onwardButton(s);
    expect(b.props.no).toBeUndefined(); press(b); expect(ui.leap).not.toBeNull();
  });
});

describe('the planner of a mission', () => {
  const planner = (s: GameState, w: World): string => {
    ui.world = w.i; ui.plan = { world: w.i, planet: 0, team: s.crew.slice(0, 3).map(c => c.id), approach: 'quiet', kits: [] };
    return words(nodes(SystemPanel({ s })).filter(n => has(n, 'hint')));
  };
  it('says which way houses the gate there reaches', () => {
    const { s, worlds: [a, w] } = game(2); s.stats.trips = 9; a.planets[0].left = 3; expect(planner(s, a)).not.toContain(`${PURPOSES.haven.name} in reach`);
    choosePurpose(s, w, 'haven'); expect(shareOf(s, w, 'haven')).toBe(1); expect(planner(s, a)).toContain(`${PURPOSES.haven.name} in reach: ${w.name}.`);
  });
});

describe('the desk', () => {
  it('shows an attack that was heard, with who and when, and opens the station', () => {
    const { s } = game(1); s.coming = { at: now(s) + weeks(1), foe: 'bailiffs' }; const row = nodes(Asked({ s })).find(n => has(n, 'tonight'))!;
    expect(words(row)).toContain(`${FOES.bailiffs.name}, at our gate`); expect(words(row)).toContain(clock(weeks(1))); press(row); expect(ui.panel).toBe('station');
  });
  it('gathers the outposts that can become something in one row', () => {
    const { s, worlds: [a] } = game(3), rows = nodes(Asked({ s })).filter(n => has(n, 'can-become'));
    expect(rows).toHaveLength(1); expect(words(rows[0])).toContain('3 outposts can become something'); press(rows[0]); expect(ui.purpose.world).toBe(a.i);
  });
});
