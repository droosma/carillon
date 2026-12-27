// What the screens say about the call blade: in the planner, in the word list and on the research screen.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VNode } from 'preact';
import { bladeOut, breakBlade } from '../src/core/blade.ts';
import { survey } from '../src/core/map.ts';
import { Addresses } from '../src/ui/address.tsx';
import { openWorld, SystemPanel } from '../src/ui/map.tsx';
import { groups, lookUp } from '../src/ui/menu.tsx';
import { begin, game, ui } from '../src/ui/session.ts';

vi.mock('../src/ui/stage.ts', async original => ({ ...await original<object>(), lookAt: () => {} }));
vi.mock('../src/ui/pictures.ts', async original => ({ ...await original<object>(), globePicture: () => '' }));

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
