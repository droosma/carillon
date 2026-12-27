// What the screens say about the call blade: in the planner, in the word list and on the research screen.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VNode } from 'preact';
import { SCENES } from '../src/content/index.ts';
import { BAL } from '../src/content/balance.ts';
import { BIOMES } from '../src/content/biomes.ts';
import { bladeOut, breakBlade } from '../src/core/blade.ts';
import { survey } from '../src/core/map.ts';
import type { Card } from '../src/core/types.ts';
import { Addresses } from '../src/ui/address.tsx';
import { openWorld, SystemPanel, Tags } from '../src/ui/map.tsx';
import { groups, lookUp } from '../src/ui/menu.tsx';
import { begin, game, ui } from '../src/ui/session.ts';

vi.mock('../src/ui/stage.ts', async original => ({ ...await original<object>(), lookAt: () => {} }));
vi.mock('../src/ui/pictures.ts', async original => ({ ...await original<object>(), globePicture: () => '' }));
vi.mock('../src/ui/parts.tsx', async original => ({ ...await original<object>(), tip: (body: () => unknown) => ({ 'data-tip': body }) }));

vi.mock('preact/hooks', async original => ({ ...await original<object>(), useRef: () => ({ current: null }), useEffect: () => {}, useLayoutEffect: () => {} }));

type Node = VNode<Record<string, unknown>>;
const nodes = (x: unknown): Node[] => Array.isArray(x) ? x.flatMap(nodes) : x && typeof x === 'object' ? [x as Node, ...nodes((x as Node).props.children)] : [];
const words = (x: unknown): string => Array.isArray(x) ? x.map(words).join('') : typeof x === 'string' || typeof x === 'number' ? String(x) : x && typeof x === 'object' ? words((x as Node).props.children) : '';
const paragraphs = (x: unknown): string[] => nodes(x).filter(n => n.type === 'p').map(n => words(n).trim());

let near = 0;
beforeEach(() => { const s = begin('standard', false, 11); s.stats.trips = 1; s.res.supply = 90; ui.stage = 'game'; near = s.flags.first_world; survey(s, s.worlds[near], 0, 0); for (const k of s.worlds[near].planets) k.left = 2; });

const planner = (planet = 0): unknown => { openWorld(near, planet); expect(ui.plan!.planet).toBe(planet); return SystemPanel({ s: game() }); };
const warning = (panel: unknown): string[] => paragraphs(panel).filter(t => t.includes('call blade'));
const atButton = (panel: unknown): string[] => warning(nodes(panel).find(n => n.props.class === 'launch'));
const send = (panel: unknown): Node => nodes(panel).find(n => n.props.class === 'sends')!;

describe('the planner', () => {
  it('says that the blade is broken and for how long, and still sends the team', () => {
    breakBlade(game(), game().worlds[near], 0); const panel = planner();
    expect(atButton(panel)).toEqual(['The call blade there is broken, for another 7 min 30 s. The way home costs a gate window, a repair, or time.']);
    expect(send(panel).props.no).toBeUndefined(); (send(panel).props.onClick as () => void)(); expect(game().field?.world).toBe(near);
  });
  it('says nothing about a whole blade', () => { expect(warning(planner())).toEqual([]); });
  it('says nothing on another planet of the same system', () => { breakBlade(game(), game().worlds[near], 0); expect(bladeOut(game(), game().worlds[near], 1)).toBe(false); const panel = planner(1); expect(send(panel)).toBeDefined(); expect(warning(panel)).toEqual([]); });
});
const inPanel = (panel: unknown): string[] => paragraphs(panel).filter(t => t.includes('before they are back'));
const lateAtButton = (panel: unknown): string[] => paragraphs(nodes(panel).find(n => n.props.class === 'launch')).filter(t => t.includes('before they are back') || t.includes('call blade'));
const expiring = (): void => { game().cards.push({ id: 1, scene: Object.keys(SCENES)[0], world: near, planet: 0, born: 0, until: 1 } as Card); };
describe('the warning about what runs out', () => {
  const EXPIRES = () => `"${Object.values(SCENES)[0].title}" expires before they are back.`;
  it('stands with the button that sends the team', () => { expiring(); const panel = planner(); expect(lateAtButton(panel)).toEqual([EXPIRES()]); expect(inPanel(panel)).toEqual([EXPIRES()]); });
  it('is not there when nothing runs out', () => { game().cards = []; game().threads = []; expect(inPanel(planner())).toEqual([]); });
  it('comes first when the blade is broken as well', () => { expiring(); breakBlade(game(), game().worlds[near], 0); expect(lateAtButton(planner())).toEqual([EXPIRES(), expect.stringContaining('call blade')]); });
});
describe('the word list', () => {
  it('has the call blade beside the gate, and finds it under other words', () => {
    const all = groups(game()), out = all.find(g => g.words.some(w => w.word === 'Gate'))!;
    expect(out.words.map(w => w.word)).toContain('Call blade');
    for (const q of ['controller', 'way home', 'open the gate', 'call blade']) expect(lookUp(all, q).map(w => w.word), q).toContain('Call blade');
  });
});
describe('the research screen', () => {
  it('says that only Earth has to calculate addresses', () => { expect(paragraphs(Addresses({ s: game() }))[0]).toMatch(/Research works out the six\. Only we have to: every other gate has a call blade that does it by itself\. We have \d+ planets? left to visit with the addresses we already know\.$/); });
});
const labels = (x: unknown): string[] => nodes(x).filter(n => n.props.name === 'blade').map(n => String(n.props.label));
const OURS = ['Tag', 'PlanetTags'];
const drawn = (x: unknown): unknown[] => nodes(x).flatMap(n => { if (typeof n.type !== 'function' || !OURS.includes(n.type.name)) return []; const out = (n.type as (p: unknown) => unknown)(n.props); return [out, ...drawn(out)]; });
describe('a broken blade at a glance', () => {
  const HERE = 'The call blade there is broken, for another 7 min 30 s.';
  const inList = (): string[][] => nodes(planner()).filter(n => n.props.role === 'tab').map(labels);
  const tags = (): unknown[] => drawn(Tags({ s: game() }));
  const onMap = (): string[] => labels(tags()).filter(t => t !== HERE);
  const overPlanets = (): string[] => labels(tags()).filter(t => t === HERE);
  const another = (): number => { const s = game(), w = s.worlds.find(k => k.kind === 'world' && k.i !== near)!; survey(s, w, 0, 0); return w.i; };
  const name = (planet: number): string => game().worlds[near].planets[planet].name;

  it('marks that planet and its system, not another planet and not another system', () => {
    another(); breakBlade(game(), game().worlds[near], 0);
    const [first, ...rest] = inList(); expect(first).toEqual([HERE]); expect(rest.length).toBeGreaterThan(0); expect(rest.flat()).toEqual([]);
    expect(overPlanets()).toEqual([HERE]); ui.world = -1; expect(onMap()).toEqual([`Call blade broken on ${name(0)}`]);
  });
  it('says it in the tip of that planet in the list, under what the planet is like', () => {
    const tips = (): string[][] => nodes(planner()).filter(n => n.props.role === 'tab').map(n => paragraphs((n.props['data-tip'] as () => unknown)()));
    const like = game().worlds[near].planets.map(p => BIOMES[p.biome].text), whole = like.map(t => [t]);
    expect(tips()).toEqual(whole);
    breakBlade(game(), game().worlds[near], 0); expect(tips()).toEqual([[like[0], HERE], ...whole.slice(1)]);
  });
  it('marks a planet with nothing left to find', () => { game().worlds[near].planets[0].left = 0; breakBlade(game(), game().worlds[near], 0); expect(inList()[0]).toEqual([HERE]); });
  it('marks the system once for two broken blades and names both planets', () => {
    breakBlade(game(), game().worlds[near], 0); breakBlade(game(), game().worlds[near], 1); openWorld(near, 0); ui.world = -1;
    expect(onMap()).toEqual([`Call blade broken on ${name(0)} and ${name(1)}`]);
  });
  it('can be read on the map while the system is pointed at', () => {
    breakBlade(game(), game().worlds[near], 0); ui.world = -1; const read = (): boolean => words(nodes(tags()).filter(n => n.type === 'em')).includes('Call blade broken');
    expect(read()).toBe(false); ui.hover = near; expect(read()).toBe(true); ui.hover = -1;
  });
  it('is gone when the blade is whole again', () => {
    breakBlade(game(), game().worlds[near], 0); game().week += BAL.blade.mend;
    expect(inList().flat()).toEqual([]); expect(labels(tags())).toEqual([]);
  });
});
