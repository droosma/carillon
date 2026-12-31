// What becomes of an outpost, on the screen: the word from there, the four cards, and that what they promise is what the rules give.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VNode } from 'preact';
import { BAL } from '../src/content/balance.ts';
import { POWERS } from '../src/content/powers.ts';
import { PURPOSES } from '../src/content/purposes.ts';
import { advise } from '../src/core/adviser.ts';
import { incomeLines, incomeOf } from '../src/core/income.ts';
import { labour, paceOf } from '../src/core/labour.ts';
import { studyPace } from '../src/core/life.ts';
import { purposeTerms, resident, undecided, warning } from '../src/core/purpose.ts';
import { DAY } from '../src/core/time.ts';
import { Asked } from '../src/ui/map.tsx';
import { away } from '../src/ui/parts.tsx';
import { PurposeBox, PurposeChoice } from '../src/ui/purpose.tsx';
import { begin, ui } from '../src/ui/session.ts';
import { groundOf } from '../src/ui/stage.ts';
import { placeOf } from '../src/core/map.ts';
import type { GameState, PurposeId, World } from '../src/core/types.ts';
import { lab, outposts } from './helpers.ts';

vi.mock('preact/hooks', () => ({ useMemo: (f: () => unknown) => f(), useEffect: () => {}, useState: (v: unknown) => [v, () => {}], useRef: () => ({ current: null }), useLayoutEffect: () => {} }));

type Node = VNode<Record<string, unknown>>;
const OURS = ['Card', 'Lives', 'Resident'];
const nodes = (x: unknown): Node[] => {
  if (Array.isArray(x)) return x.flatMap(nodes); if (!x || typeof x !== 'object') return [];
  const n = x as Node, t = n.type as unknown; return typeof t === 'function' && OURS.includes(t.name) ? nodes((t as (p: unknown) => unknown)(n.props)) : [n, ...nodes(n.props.children)];
};
const words = (x: unknown): string => Array.isArray(x) ? x.map(words).join('') : typeof x === 'string' || typeof x === 'number' ? String(x) : x && typeof x === 'object' ? words((x as Node).props.children) : '';
const has = (n: Node, c: string): boolean => String(n.props.class ?? '').split(' ').includes(c);
const press = (n: Node): void => (n.props.onClick as () => void)();

/** A running game with outposts that have a lab beside two homes, a sensor array and a garden. */
function built(n: number): { s: GameState; worlds: World[] } {
  const s = begin('standard', true, 11), made = outposts(...Array.from({ length: n }, () => 'meadow' as const));
  const worlds = made.s.worlds.filter(w => made.worlds.includes(w)).map(w => (s.worlds[w.i] = w));
  for (const w of worlds) { const at = lab(w, 2); w.planets[0].works.push({ at: at === 1 ? 2 : 1, id: 'mast', left: 0 }, { at: at === 3 ? 4 : 3, id: 'garden', left: 0 }); }
  s.res.supply = 500; ui.stage = 'game'; ui.panel = null; return { s, worlds };
}
const choice = (s: GameState, w: World): Node[] => { ui.purpose = { ...ui.purpose, world: w.i }; return nodes(PurposeChoice({ s })); };
const card = (s: GameState, w: World, id: PurposeId): Node => choice(s, w).find(n => has(n, 'p-card') && has(n, `p-${id}`))!;
const button = (s: GameState, w: World, id: PurposeId): Node => nodes(card(s, w, id)).find(n => has(n, 'p-choose'))!;
const pick = (s: GameState, w: World, id: PurposeId): void => { press(button(s, w, id)); expect(w.purpose).toBeUndefined(); expect(words(button(s, w, id))).toBe('Press again: it stays'); press(button(s, w, id)); expect(w.purpose?.id).toBe(id); };
const line = (s: GameState, res: 'supply' | 'insight' | 'influence', text: string): number => incomeLines(s, res).find(l => l.text === text)?.v ?? 0;
const shownNumber = (v: number): string => `${Math.round(v * 10) / 10}`;

beforeEach(() => { ui.purpose = { world: 0, sure: '', lives: '' }; });

describe('the word from an outpost', () => {
  it('comes when the third building stands', () => {
    const { s, worlds: [w] } = built(1); w.planets[0].works.at(-1)!.left = 1; expect(undecided(w)).toBe(false);
    const heard: unknown[] = []; labour(s, paceOf(s), (text, _tone, _kind, more) => heard.push({ text, ...more }));
    expect(heard).toContainEqual({ text: `Our outpost on ${w.name} can become something. Somebody there asks for a word with you`, call: true, to: { to: 'purpose', world: w.i } });
  });
  it('lies on the desk with a face, and one click opens the choice', () => {
    const { s, worlds: [w] } = built(1), row = nodes(Asked({ s })).find(n => has(n, 'can-become'))!;
    expect(words(row)).toContain(`Our outpost on ${w.name} can become something`); expect(nodes(row).some(n => (n.type as { name?: string }).name === 'Face')).toBe(true);
    press(row); expect(ui.panel).toBe('purpose'); expect(ui.purpose.world).toBe(w.i);
  });
  it('is mentioned by the adviser until the first outpost has become something', () => {
    const { s, worlds: [w] } = built(1); s.stats.trips = 0; s.week = 9; s.flags.outpost_stands = 1;
    const said = Array.from({ length: 40 }, (_, i) => advise(s, Object.fromEntries(Array.from({ length: i }, (_, k) => [k, s.week - 1])))).find(a => a.rule === 30);
    expect(said?.target).toEqual({ to: 'purpose', world: w.i });
    w.purpose = { id: 'trade', order: 1, against: 'longtow' }; expect(advise(s).rule).not.toBe(30);
  });
});

describe('the four cards', () => {
  it.each([1, 2])('promise what the rules give for number %i of a research station', n => {
    const { s, worlds } = built(2); for (const w of worlds.slice(0, n - 1)) pick(s, w, 'research');
    const w = worlds[n - 1], t = purposeTerms(s, w, 'research'), text = words(card(s, w, 'research')), was = line(s, 'insight', 'Research stations'), pace = studyPace(s, 'meadow');
    expect(text).toContain(`+${shownNumber(t.insight)} Research a week`); expect(text).toContain(`+${shownNumber(t.findings)} findings a week`);
    pick(s, w, 'research'); expect(line(s, 'insight', 'Research stations') - was).toBeCloseTo(t.insight); expect(studyPace(s, 'meadow') - pace).toBeCloseTo(t.findings); expect(text).toContain(`${resident(s, w)!.short} lives there`);
  });
  it.each([1, 2])('promise what the rules give for number %i of a way house', n => {
    const { s, worlds } = built(2); for (const w of worlds.slice(0, n - 1)) pick(s, w, 'haven');
    const w = worlds[n - 1], text = words(card(s, w, 'haven')), was = incomeOf(s, 'supply');
    expect(text).toContain(n === 1 ? 'heals every wound and takes all strain' : 'takes half the wounds and strain'); expect(text).toContain(`${BAL.purpose.haven.supply} Supply a week`); expect(text).toContain('costs Supply and adds Echo'); expect(purposeTerms(s, w, 'haven').rest).toBe(BAL.purpose.shares[n - 1]);
    pick(s, w, 'haven'); expect(was - incomeOf(s, 'supply')).toBeCloseTo(BAL.purpose.haven.supply);
  });
  it.each([[1, 'We hear of an attack 7 days ahead', 7], [2, 'We hear of an attack 4 days earlier than with one', 11]] as const)('promise what the rules give for number %i of a listening post', (n, promise, days) => {
    const { s, worlds } = built(2); for (const w of worlds.slice(0, n - 1)) pick(s, w, 'listening');
    const w = worlds[n - 1], text = words(card(s, w, 'listening')); expect(text).toContain(promise); expect(text).toContain(`+${BAL.purpose.listening.echo} Echo a week`);
    pick(s, w, 'listening'); expect(warning(s)).toBeCloseTo(days * DAY);
  });
  it.each([1, 2])('promise what the rules give for number %i of a trading place', n => {
    const { s, worlds } = built(2); for (const w of worlds.slice(0, n - 1)) pick(s, w, 'trade');
    const w = worlds[n - 1], t = purposeTerms(s, w, 'trade'), text = words(card(s, w, 'trade')), was = line(s, 'influence', 'Trading places');
    expect(text).toContain(`+${shownNumber(t.influence)} Influence a week`); expect(text).toContain(`every ${n * BAL.purpose.trade.every} weeks`); expect(text).toContain(`${POWERS[t.against!].name} likes us less: \u2212${BAL.purpose.trade.dislike}`);
    pick(s, w, 'trade'); expect(line(s, 'influence', 'Trading places') - was).toBeCloseTo(t.influence);
  });
  it('say that a third brings nothing', () => {
    const { s, worlds: [a, b, c] } = built(3); pick(s, a, 'haven'); pick(s, b, 'haven'); const text = words(card(s, c, 'haven'));
    expect(text).toContain('Nothing more: we have two already.'); expect(text).toContain('A third adds nothing.');
  });
  it('say that a third brings something only while one of two is out of action', () => {
    const { s, worlds: [a, b, c] } = built(3); pick(s, a, 'haven'); pick(s, b, 'haven'); a.station = 0; a.building = 5;
    expect(words(card(s, c, 'haven'))).toContain('A third brings something only while one of them is out of action.');
  });
  it('say why one cannot be chosen', () => {
    const { s, worlds: [w] } = built(1); for (const c of s.crew) c.state = 'resting';
    expect(words(card(s, w, 'research'))).toContain('Somebody has to live there.'); const b = button(s, w, 'research'); expect(b.props.no).toBeTruthy(); press(b); press(b); expect(w.purpose).toBeUndefined();
  });
  it('let the player choose who goes to live there', () => {
    const { s, worlds: [w] } = built(1), who = (): Node => nodes(card(s, w, 'research')).find(n => has(n, 'p-who'))!, first = words(who());
    press(who()); expect(words(who())).not.toBe(first); const name = ui.purpose.lives; pick(s, w, 'research'); expect(resident(s, w)!.id).toBe(name); expect(away(resident(s, w)!, s.worlds)).toBe(`lives on ${w.name}`);
  });
});

describe('the outpost afterwards', () => {
  const box = (s: GameState, w: World): string => words(nodes(PurposeBox({ s, w })));
  const buttons = (s: GameState, w: World): Node[] => nodes(PurposeBox({ s, w })).filter(n => typeof n.props.onClick === 'function');
  it('says how many buildings are still missing', () => {
    const { s, worlds: [w] } = built(1); w.planets[0].works.pop(); expect(box(s, w)).toContain('With 3 buildings in this system the outpost can become something. 2 stand.');
  });
  it('offers the choice when it has grown enough', () => {
    const { s, worlds: [w] } = built(1); expect(box(s, w)).toContain('Decide what this outpost becomes'); press(buttons(s, w)[0]); expect(ui.panel).toBe('purpose');
  });
  it('shows what it is, and changes the picture', () => {
    const { s, worlds: [w] } = built(1); const before = groundOf(s, placeOf(w, 0)).marks.map(m => m.model); pick(s, w, 'haven');
    expect(box(s, w)).toContain('heals every wound'); expect(groundOf(s, placeOf(w, 0)).marks.map(m => m.model)).toEqual([...before, 'outpost_haven']);
  });
  it('says so when it is silent, and when it is lost', () => {
    const { s, worlds: [w] } = built(1); pick(s, w, 'haven'); w.station = 0; w.building = 5; expect(box(s, w)).toContain('Out of action until the outpost runs again'); expect(box(s, w)).not.toContain('Silent'); expect(box(s, w)).not.toContain('heals');
    w.building = 0; w.silent = true; expect(box(s, w)).toContain(`Our ${PURPOSES.haven.name.toLowerCase()} there is lost.`);
  });
  it('lets somebody be called back, and somebody else take over', () => {
    const { s, worlds: [w] } = built(1); pick(s, w, 'research'); const first = resident(s, w)!;
    const over = buttons(s, w).find(n => words(n).endsWith('takes over'))!; press(over); const second = resident(s, w)!; expect(second).not.toBe(first); expect(first.state).toBe('away');
    press(buttons(s, w).find(n => words(n) === `Call ${second.short} back`)!); expect(resident(s, w)).toBeUndefined(); expect(box(s, w)).toContain('Nobody lives there, so it brings nothing.');
  });
});
