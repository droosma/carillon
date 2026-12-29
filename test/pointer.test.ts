// What lights up under the pointer, and the first days of the base.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VNode } from 'preact';
import { advise, firstRoom, FIRST_ROOMS, shown } from '../src/core/adviser.ts';
import { newGame, run } from '../src/core/game.ts';
import { startScene } from '../src/core/scene.ts';
import { startRaid } from '../src/core/week.ts';
import { SCENES } from '../src/content/index.ts';
import { Tags } from '../src/ui/map.tsx';
import { begin, ui } from '../src/ui/session.ts';
import { loadRest, openTheatre, sync, wire } from '../src/ui/stage.ts';
import type { Hit } from '../src/view/galaxy.ts';
import { play } from '../tools/bot.ts';
import { CAMPAIGN_LIMIT } from './helpers.ts';

const picture = vi.hoisted(() => ({
  place: 'station', film: {}, chosen: null as unknown, company: { clear(): void {} }, siege: { enter(): void {}, arm(): void {}, meet(): void {}, react(): void {}, floor: { door(): void {}, stir(): void {} } }, map: { hub: -1, update(): void {} }, station: { set(): void {} },
  may: (_: { i: number; planet: number }): boolean => true, onPick: (_: unknown, __: string): void => {}, onPast: (): void => {}, onBack: (): void => {},
  async load(): Promise<void> {}, async more(): Promise<void> {}, use(): void {}, start(): void {}, far(): void {}, toChamber(): void {}, toStation(): void {}, toMap(): void {}, toRoom(): void {},
  choose(hit: unknown): void { this.chosen = hit; },
}));
vi.mock('../src/view/theatre.ts', () => ({ Theatre: function () { return picture; } }));
vi.mock('preact/hooks', async original => ({ ...await original<object>(), useRef: () => ({ current: null }), useEffect: () => {}, useLayoutEffect: () => {} }));

const clicked: number[] = [];
beforeAll(async () => { vi.stubGlobal('window', globalThis); await openTheatre({} as HTMLCanvasElement, () => {}); await loadRest(() => {}); wire(() => {}, i => clicked.push(i), () => {}, () => {}, () => {}, () => {}); });
afterAll(() => vi.unstubAllGlobals());

const room: Hit = { i: 0, planet: -1 };
function atBase() {
  const s = begin('standard', true, 7); s.queue = []; Object.assign(ui, { stage: 'game', panel: 'station', slot: 0, busy: false, land: null }); picture.place = 'station'; clicked.length = 0;
  return s;
}
/** Lights up and can be clicked, or neither. */
function answers(hit: Hit): boolean {
  clicked.length = 0; const lit = picture.may(hit); picture.onPick(hit, 'click'); expect(clicked.length > 0).toBe(lit);
  return lit;
}

describe('the picture of the base', () => {
  it('lights up rooms, empty places and the gate while the panel of the base is open', () => {
    atBase();
    for (const i of [-1, 0, 5, 6, 17]) expect(answers({ i, planet: -1 }), `${i}`).toBe(true);
  });

  it('does not light up the corners, which are no rooms', () => {
    atBase();
    expect(answers({ i: 18, planet: -1 })).toBe(false);
  });

  const STATES: [string, (s: ReturnType<typeof atBase>) => void][] = [
    ['a message', s => { s.queue.push({ type: 'scene', run: startScene(s, Object.values(SCENES).find(e => 'place' in e && e.place === 'station')!.id, {}) }); }],
    ['a raid', s => { startRaid(s, 'bailiffs'); ui.guard = [...s.raid!.defenders]; }],
    ['the end of the game', s => { s.ending = 'sealed' as never; }],
    ['no panel', () => { ui.panel = null; }],
    ['a moment that belongs to the picture', () => { ui.busy = true; }],
    ['the title', () => { ui.stage = 'title'; }],
  ];
  it.each(STATES)('neither lights up nor takes a click during %s', (_, make) => {
    const s = atBase(); make(s);
    for (const i of [-1, 0, 6]) expect(answers({ i, planet: -1 })).toBe(false);
  });

  it.each(STATES.slice(0, 3))('takes the light off what was chosen during %s', (_, make) => {
    const s = atBase(); sync(); expect(picture.chosen).toEqual(room);
    make(s); sync();
    expect(picture.chosen).toBeNull();
  });
});

describe('the pointer in the picture', () => {
  async function eye(may: () => boolean) {
    const { Theatre } = await vi.importActual<typeof import('../src/view/theatre.ts')>('../src/view/theatre.ts'), moves = new Map<string, (e: unknown) => void>(), heard: unknown[] = [];
    const canvas = { style: { cursor: '' }, addEventListener: (what: string, f: (e: unknown) => void) => moves.set(what, f) };
    vi.stubGlobal('addEventListener', () => {});
    const t = Object.assign(Object.create(Theatre.prototype), { canvas, place: 'station', hover: null, fighting: false, may, at: () => room, mark: () => {}, onPick: (h: unknown) => heard.push(h) });
    t.listen();
    return { t, canvas, heard, move: () => moves.get('pointermove')!({ pointerId: 1, pointerType: 'mouse' }) };
  }

  it('gets a hand over what can be chosen, and loses it as soon as that is over', async () => {
    let open = true; const { t, canvas, heard, move } = await eye(() => open);
    move(); expect(canvas.style.cursor).toBe('pointer'); expect(t.hover).toEqual(room);
    open = false; t.prune(); expect(canvas.style.cursor).toBe(''); expect(t.hover).toBeNull(); expect(heard.at(-1)).toBeNull();
  });

  it('gets no hand and no light over what cannot be chosen', async () => {
    const { t, canvas, move } = await eye(() => false);
    move(); expect(canvas.style.cursor).toBe(''); expect(t.hover).toBeNull();
  });
});

/** A new player who is back from the first mission. */
const back = () => { const s = newGame(3); s.stats.trips = 1; s.queue = []; return s; };

describe('the first room', () => {
  it('opens after the first mission', () => {
    const s = newGame(3); expect(shown(s, 'station')).toBe(false);
    s.stats.trips = 1; expect(shown(s, 'station')).toBe(true);
  });

  it('is led to by the adviser in two sentences, with a choice of two rooms', () => {
    const a = advise(back());
    expect(a.target).toEqual({ to: 'station' });
    expect(a.text.split(/(?<=\.) /)).toHaveLength(2);
    expect(a.text).toContain('Research lab'); expect(a.text).toContain('Crew quarters');
    expect(FIRST_ROOMS).toEqual(['lab', 'quarters']);
  });

  it('can be left alone', () => {
    const s = back(), a = advise(s);
    expect(advise(s, { [a.rule]: s.week - 1 }).rule).not.toBe(a.rule);
  });

  it('is offered only the first time, and not to a veteran or a game that is well under way', () => {
    const s = back(); expect(run(s, { do: 'build', slot: 0, room: 'quarters' }).ok).toBe(true); expect(firstRoom(s)).toBe(false);
    s.rooms[0] = null; expect(firstRoom(s)).toBe(false);
    expect(firstRoom(Object.assign(back(), { flags: { veteran: 1 } }))).toBe(false);
    const old = back(); old.stats.trips = 20; expect(firstRoom(old)).toBe(false);
  });

  it('is chosen by a new player before the third mission', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      let trips = Infinity;
      play(seed, 'steady', 'standard', { step: (g, c, ok) => { if (ok && c.do === 'build') trips = Math.min(trips, g.stats.trips); } }, 4);
      expect(trips, `seed ${seed}`).toBeLessThanOrEqual(2);
    }
  }, CAMPAIGN_LIMIT);
});

describe('Earth on the star map', () => {
  type Node = VNode<Record<string, unknown>>;
  const words = (x: unknown): string => Array.isArray(x) ? x.map(words).join('') : typeof x === 'string' || typeof x === 'number' ? String(x) : x && typeof x === 'object' ? words((x as Node).props.children) : '';
  const earth = (): string => { const tag = ((Tags({ s: begun }) as Node).props.children as Node[]).flat()[0]; return words((tag.type as (p: unknown) => unknown)(tag.props)); };
  let begun: ReturnType<typeof begin>;
  beforeEach(() => { begun = begin('standard', false, 3); ui.stage = 'game'; ui.world = -1; ui.hover = 0; });

  it('says what waits at the base when it is pointed at', () => {
    begun.stats.trips = 1; expect(earth()).toBe('BaseNo rooms, 6 places free');
    for (const [slot, id] of ['lab', 'quarters', 'infirmary'].entries()) begun.rooms[slot] = { id: id as 'lab', left: 0, broken: 0 };
    expect(earth()).toBe('Base3 rooms, 3 places free');
  });

  it('keeps its own name before the base is open, and when nobody points at it', () => {
    expect(earth()).not.toContain('Base');
    begun.stats.trips = 1; ui.hover = -1; expect(earth()).not.toContain('Base');
  });
});
