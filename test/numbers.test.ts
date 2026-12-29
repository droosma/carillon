// The numbers of the top bar: each is explained once, when it first appears, and again to whoever asks.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VNode } from 'preact';
import { NUMBERS, numberIds, type NumberId } from '../src/content/numbers.ts';
import { meet, toMeet } from '../src/core/adviser.ts';
import { newGame, run, upgrade, VERSION } from '../src/core/game.ts';
import { WEEK } from '../src/core/time.ts';
import { still, togglePause } from '../src/ui/beat.ts';
import { Strip, Top } from '../src/ui/map.tsx';
import { groups } from '../src/ui/menu.tsx';
import { listen } from '../src/ui/keys.ts';
import { Explain } from '../src/ui/numbers.tsx';
import { act, begin, explaining, game, loadText, saveText, ui, undo } from '../src/ui/session.ts';
import type { GameState } from '../src/core/types.ts';

vi.mock('../src/ui/stage.ts', async original => ({ ...await original<object>(), lookAt: () => {} }));

type Node = VNode<Record<string, unknown>>;
const nodes = (n: unknown): Node[] => (Array.isArray(n) ? n.flatMap(nodes) : n && typeof n === 'object' ? [n as Node, ...nodes((n as Node).props.children)] : []);
const words = (n: unknown): string => (Array.isArray(n) ? n.map(words).join('') : typeof n === 'string' || typeof n === 'number' ? String(n) : n && typeof n === 'object' ? words((n as Node).props.children) : '');
const card = (): Node | null => Explain({ s: game() }) as Node | null;
const understood = (): void => { (nodes(card()).find(n => n.props.kind === 'gold')!.props.onClick as () => void)(); };
const all = (): void => { for (let id = explaining(); id; id = explaining()) understood(); };
const inBar = (id: NumberId): Node => { const found = nodes((Top({ s: game() }) as Node).props.children).find(n => n.props.id === id || n.props.res === id)!; return (found.type as (p: unknown) => Node)(found.props); };

beforeEach(() => { begin('standard', false, 11); ui.stage = 'game'; });

const week = (): void => { game().second += WEEK; };
const mission = (): void => { game().stats.trips++; };
const click = (id: NumberId): void => { (inBar(id).props.onClick as () => void)(); };

describe('the card of a number', () => {
  it('does not come for a store, at the start or later', () => {
    expect(explaining()).toBe(''); game().week = 2; all(); for (const id of ['supply', 'insight', 'influence', 'bellmetal'] as NumberId[]) expect(game().flags[`met_${id}`], id).toBeUndefined();
  });
  it('comes once in each gap between missions, with one mission in the middle of each week, and never two', () => {
    const gaps: string[][] = [[]];
    const hear = (): void => { const id = explaining(); if (!id) return; expect(card()!.props['aria-label']).toBe(NUMBERS[id].name); gaps.at(-1)!.push(id); understood(); expect(explaining()).toBe(''); };
    for (let w = 1; w <= 4; w++) {
      game().week = w; game().second = 0; if (w === 3) game().done.push('notice'); hear();
      game().second = WEEK / 2; mission(); gaps.push([]); hear();
    }
    expect(gaps).toEqual([[], ['echo'], ['mandate'], ['wall'], []]);
  });
  it('for Mandate waits for the next mission, but no longer than a week', () => {
    game().week = 2; expect(explaining()).toBe('echo'); understood(); expect(explaining()).toBe(''); week(); expect(explaining()).toBe('mandate');
  });
  it('for Mandate comes after Echo, even when Mandate is in the bar first', () => {
    game().done.push('low_water'); expect(inBar('mandate').props.class).toContain('unmet'); expect(explaining()).toBe('');
  });
  it('says what it is in at most two sentences, and has one button', () => {
    for (const id of numberIds) expect(NUMBERS[id].text.split(/\.\s|\.$/).filter(Boolean).length, id).toBeLessThanOrEqual(2);
    game().week = 2; expect(nodes(card()).filter(n => n.props.onClick).map(n => words(n))).toEqual(['Understood']);
  });
  it('does not come after its number was clicked', () => {
    game().week = 2; all(); click('mandate'); expect(explaining()).toBe('mandate'); understood(); mission(); expect(explaining()).toBe('');
  });
  it('comes back after another number was asked about over it', () => {
    game().week = 2; click('echo'); expect(game().flags.met_echo).toBeUndefined(); click('supply'); expect(explaining()).toBe('supply'); understood(); expect(explaining()).toBe('echo');
  });
  it('keeps the line about what to do next waiting', () => {
    const advice = (): string => String(nodes(Strip({ s: game() })).find(n => String(n.props.class).startsWith('advice'))!.props.class);
    game().week = 2; expect(advice()).toContain('waits'); understood(); expect(advice()).toBe('advice');
  });
  it('is not said again after loading', () => {
    game().week = 2; expect(explaining()).toBe('echo'); understood(); expect(loadText(saveText())).toBe(''); expect(game().flags.met_echo).toBe(1); expect(explaining()).toBe(''); mission(); expect(explaining()).toBe('mandate');
  });
  it('is not said to a veteran, and nothing lights up', () => { begin('standard', true, 11); ui.stage = 'game'; game().week = 6; expect(explaining()).toBe(''); expect(inBar('echo').props.class).not.toContain('unmet'); expect(inBar('supply').props.class).not.toContain('unmet'); });
  it('is not said for what an old save has had in its bar for weeks, and is for what comes later', () => {
    const old = newGame(11); old.week = 3; old.version = 12; expect(upgrade(old)).toBe(true); expect(old.version).toBe(VERSION); expect(toMeet(old)).toBeNull(); old.done.push('notice'); expect(toMeet(old)).toBe('wall');
  });
  it('waits while something else is going on', () => {
    game().week = 2; const s = game(); for (const hold of [() => { ui.busy = true; }, () => { ui.panel = 'menu'; }, () => { s.queue.push({ type: 'season', n: 2 }); }, () => { s.field = {} as GameState['field']; }]) { hold(); expect(explaining()).toBe(''); ui.busy = false; ui.panel = null; s.queue = []; s.field = null; }
    expect(explaining()).toBe('echo');
  });
  it('leaves the screen to a mission that starts while an explanation is open', () => {
    ui.explain = 'supply'; expect(explaining()).toBe('supply'); game().field = {} as GameState['field']; expect(explaining()).toBe(''); game().field = null; expect(explaining()).toBe('supply');
  });
  it('that was asked for opens over the news of an absence, and no card comes there by itself', () => {
    game().week = 2; ui.back = { seconds: 90, lines: [], worked: 0 }; expect(explaining()).toBe(''); click('echo'); expect(explaining()).toBe('echo'); understood(); expect(explaining()).toBe(''); expect(ui.back).not.toBeNull();
  });
  it('stops the clock, which goes on at the speed it had', () => {
    game().week = 2; ui.speed = 2; expect(still()).toBe('reading'); all(); expect(still()).toBe(''); expect(ui.speed).toBe(2); togglePause(); expect(still()).toBe('paused');
  });
  it('stays explained when something is taken back, and leaves it possible to take back', () => {
    game().week = 2; game().res.supply = 90; expect(act({ do: 'study', topic: 'ropework' }).ok).toBe(true); expect(explaining()).toBe('echo'); understood(); expect(undo()).toBe(true); expect(game().study.current).toBeNull(); expect(explaining()).toBe('');
  });
  it('lights up in the bar, softly until it is explained', () => {
    game().week = 2; expect(inBar('echo').props.class).toContain('lit'); expect(inBar('mandate').props.class).toContain('unmet'); expect(inBar('mandate').props.class).not.toMatch(/\blit\b/); click('mandate'); expect(inBar('mandate').props.class).not.toContain('unmet');
  });
  it('is a light that a store shows once', () => {
    expect(inBar('supply').props.class).toContain('unmet'); const self = {}; (inBar('supply').props.onAnimationEnd as (e: object) => void)({ target: {}, currentTarget: self }); expect(inBar('supply').props.class).toContain('unmet');
    (inBar('supply').props.onAnimationEnd as (e: object) => void)({ target: self, currentTarget: self }); expect(inBar('supply').props.class).not.toContain('unmet'); expect(explaining()).toBe('');
  });
});

describe('the keys while an explanation is open', () => {
  let down: (e: object) => void, pressed: number;
  const key = (k: string): boolean => { let taken = false; down({ key: k, code: k, preventDefault: () => { taken = true; } }); return taken; };
  const focus = (inCard: boolean): void => {
    class Held { matches = (): boolean => true; closest = (q: string): object | null => (inCard && q === '.meet' ? this : null); }
    vi.stubGlobal('HTMLButtonElement', Held);
    vi.stubGlobal('document', { activeElement: new Held(), querySelectorAll: () => [{ dataset: { hot: 'Enter' }, offsetParent: {}, click: () => { pressed++; understood(); } }] });
  };
  beforeEach(() => {
    pressed = 0; vi.stubGlobal('addEventListener', (type: string, f: (e: object) => void) => { if (type === 'keydown') down = f; });
    for (const name of ['HTMLInputElement', 'HTMLTextAreaElement', 'HTMLSelectElement']) vi.stubGlobal(name, class {});
    listen(); all(); game().week = 2; ui.explain = 'echo'; game().flags.met_echo = 1;
  });
  afterEach(() => { vi.unstubAllGlobals(); });
  it('answers it with Enter even when a gauge behind it has the focus', () => {
    focus(false); all(); ui.explain = 'echo'; expect(key('Enter')).toBe(true); expect(pressed).toBe(1); expect(explaining()).toBe('');
  });
  it('does not let Space press what is behind it', () => { focus(false); expect(key(' ')).toBe(true); expect(pressed).toBe(0); });
  it('leaves the keys of the browser alone', () => {
    focus(false); for (const k of ['F5', 'F11', 'F12', 'ArrowDown', 'PageDown', 'n']) expect(key(k), k).toBe(false); expect(pressed).toBe(0); expect(explaining()).toBe('echo');
  });
  it('lets Tab through, and lets a focused button of the card answer for itself', () => {
    focus(true); for (const k of ['Tab', 'Enter', ' ']) expect(key(k), k).toBe(false); expect(pressed).toBe(0);
  });
});

describe('the way from Insight to research', () => {
  const button = (): Node | undefined => nodes(card()).find(n => n.props.icon === 'research');
  beforeEach(() => { game().week = 2; all(); });
  it('is offered on the card that was asked for, and leads to the research panel', () => {
    ui.explain = 'insight'; expect(words(button())).toBe('Open research'); (button()!.props.onClick as () => void)(); expect(ui.explain).toBe(''); expect(ui.panel).toBe('research');
  });
  it('is not offered when the research panel is already open', () => { ui.panel = 'research'; ui.explain = 'insight'; expect(card()).not.toBeNull(); expect(button()).toBeUndefined(); });
});

describe('the bar', () => {
  beforeEach(() => { game().week = 2; game().done.push('notice'); for (const id of ['echo', 'mandate', 'wall'] as NumberId[]) meet(game(), id); });
  it('says of every number that changes how much in a week', () => {
    for (const id of ['supply', 'echo', 'mandate'] as NumberId[]) expect(words(nodes(inBar(id)).filter(n => n.type === 'i')), id).toMatch(/^[+\u2212-]\d+ a week$/);
  });
  it('opens the same explanation on a click, with the thresholds, and stops the clock for it', () => {
    for (const id of numberIds) {
      (inBar(id).props.onClick as () => void)(); expect(explaining()).toBe(id); expect(still()).toBe('reading'); expect(words(card())).toContain(NUMBERS[id].text); if (NUMBERS[id].more) expect(words(card())).toContain(NUMBERS[id].more);
      understood(); expect(explaining()).toBe('');
    }
    (inBar('echo').props.onClick as () => void)(); expect(nodes(card()).some(n => typeof n.type === 'function' && n.props.echo === game().echo)).toBe(true);
  });
  it('is explained in the help with the same words', () => {
    const help = groups(game()).flatMap(g => g.words); for (const id of numberIds) expect(help.find(w => w.word === NUMBERS[id].name)!.text, id).toContain(NUMBERS[id].text);
  });
});

describe('the rules', () => { it('record it with a command', () => { const s = newGame(2); s.week = 2; expect(run(s, { do: 'meet', number: 'echo', card: true }).ok).toBe(true); expect(toMeet(s)).toBeNull(); s.stats.trips++; expect(toMeet(s)).toBe('mandate'); }); });
