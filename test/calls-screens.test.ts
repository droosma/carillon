import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VNode } from 'preact';
import { run } from '../src/core/game.ts';
import { resident } from '../src/core/purpose.ts';
import { now, WEEK } from '../src/core/time.ts';
import { Crew } from '../src/ui/crew.tsx';
import { Asked } from '../src/ui/map.tsx';
import { StationScene } from '../src/ui/scene.tsx';
import { begin, ui } from '../src/ui/session.ts';
import type { GameState, World } from '../src/core/types.ts';
import { outposts } from './helpers.ts';

vi.mock('preact/hooks', () => ({ useMemo: (f: () => unknown) => f(), useEffect: () => {}, useState: (v: unknown) => [typeof v === 'function' ? v() : v, () => {}], useRef: (v: unknown) => ({ current: v ?? null }), useLayoutEffect: () => {} }));
vi.mock('../src/ui/stage.ts', async original => ({ ...await original<object>(), lookAt: () => {} }));
vi.mock('../src/ui/pictures.ts', async original => ({ ...await original<object>(), crewPicture: () => '', facePicture: () => '', globePicture: () => '' }));
vi.mock('../src/ui/parts.tsx', async original => ({ ...await original<object>(), tip: () => ({}) }));

type Node = VNode<Record<string, unknown>>;
const open = (n: Node): unknown => typeof n.type === 'function' && n.type.name ? (n.type as (p: unknown) => unknown)(n.props) : n.props.children;
const nodes = (x: unknown): Node[] => Array.isArray(x) ? x.flatMap(nodes) : !x || typeof x !== 'object' ? [] : [x as Node, ...nodes(open(x as Node))];
const words = (x: unknown): string => Array.isArray(x) ? x.map(words).join('') : typeof x === 'string' || typeof x === 'number' ? String(x) : !x || typeof x !== 'object' ? '' : words(open(x as Node));
const press = (n: Node): void => (n.props.onClick as () => void)();
const named = (x: unknown, name: string): Node[] => nodes(x).filter(n => (n.type as { name?: string }).name === name);

function station(): { s: GameState; w: World } {
  const s = begin('standard', true, 11), made = outposts('meadow'), w = made.s.worlds[made.worlds[0].i]; s.worlds[w.i] = w; w.purpose = { id: 'research', order: 1 };
  const c = s.crew.find(k => k.state === 'ready')!; c.state = 'posted'; c.post = w.i; ui.stage = 'game'; ui.panel = null; return { s, w };
}
const lay = (s: GameState, w: World): void => { s.cards = [{ id: 1, scene: 'call_gap', world: w.i, planet: 0, until: now(s) + WEEK }]; };

beforeEach(() => { ui.purpose = { world: 0, sure: '', lives: '' }; vi.stubGlobal('document', { activeElement: null }); });

describe('a call', () => {
  it('lies on the desk with the face of whoever lives there, and says where it comes from', () => {
    const { s, w } = station(), c = resident(s, w)!; lay(s, w);
    const row = nodes(Asked({ s })).find(n => n.type === 'button' && words(n).includes('Nineteen seconds'))!;
    expect(words(row)).toContain(`${w.name} is calling. ${c.short} has found a hole in the readings.`); expect(named(row, 'Face')[0].props.of).toBe(c);
  });
  it('is answered on the same panel as a scene at the base, with that face', () => {
    const { s, w } = station(), c = resident(s, w)!; lay(s, w); expect(run(s, { do: 'open_card', card: 1 })).toEqual({ ok: true }); const q = s.queue[0]; if (q.type !== 'scene') throw new Error('no scene');
    const panel = StationScene({ s, run: q.run, card: 1 }), text = words(panel);
    expect(text).toContain(w.name); expect(text).toContain('calling, week'); expect(text).not.toContain('Carillon Base'); expect(text).toContain(`${c.short} sends a week of readings`); expect(named(panel, 'Face')[0].props.of).toBe(c); expect(text).toContain('Think about it');
  });
});

describe('the crew card of somebody at a research station', () => {
  const card = (s: GameState, id: string): Node => { ui.panel = 'crew'; ui.person = id; return nodes(Crew({ s })).find(n => n.props.class === 'c-person')!; };
  const button = (x: Node, text: string): Node => nodes(x).find(n => typeof n.props.onClick === 'function' && words(n) === text)!;
  it('says where they live, and calls them back', () => {
    const { s, w } = station(), c = resident(s, w)!, person = card(s, c.id);
    expect(words(person)).toContain(`Lives on ${w.name}, at our research station.`); press(button(person, 'Call back')); expect(resident(s, w)).toBeUndefined(); expect(c.state).toBe('away');
  });
  it('leads to the outpost, to choose who takes over', () => {
    const { s, w } = station(); press(button(card(s, resident(s, w)!.id), 'Who takes over')); expect(ui.world).toBe(w.i); expect(ui.panel).toBeNull();
  });
});
