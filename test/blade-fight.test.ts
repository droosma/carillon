// What the fight screen says about the call blade. It is not drawn: the tree it asks for is read.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { VNode } from 'preact';
import { BAL } from '../src/content/balance.ts';
import { newClash } from '../src/core/clash.ts';
import { survey } from '../src/core/map.ts';
import { run } from '../src/core/game.ts';
import { FieldFight } from '../src/ui/fight.tsx';
import { hasIcon } from '../src/ui/icons.tsx';
import * as parts from '../src/ui/parts.tsx';
import { begin, game, ui } from '../src/ui/session.ts';

vi.mock('../src/audio/sound.ts', () => ({ sound: new Proxy({}, { get: () => () => {} }) }));
vi.mock('preact/hooks', () => ({ useMemo: (f: () => unknown) => f(), useEffect: () => {}, useRef: (v: unknown) => ({ current: v }), useState: (v: unknown) => [v, () => {}] }));

type Node = VNode<Record<string, any>>;
const all = (n: unknown): Node[] => Array.isArray(n) ? n.flatMap(all) : n && typeof n === 'object' ? [n as Node, ...all((n as Node).props.children)] : [];
const text = (n: unknown): string => Array.isArray(n) ? n.map(text).join('') : typeof n === 'string' || typeof n === 'number' ? String(n) : n && typeof n === 'object' ? text((n as Node).props.children) : '';
/** The screen with every part of it unfolded that is a function of its own. */
const open = (n: Node): Node[] => all(n).flatMap(k => typeof k.type === 'function' && ['Score', 'Tactics'].includes(k.type.name) ? [k, ...open((k.type as (p: unknown) => Node)(k.props))] : [k]);

const hits = BAL.blade.hits;
beforeAll(() => { BAL.blade.hits = 2; });
afterAll(() => { BAL.blade.hits = hits; });

interface Setup { seed?: number; round?: number; up?: number; alone?: number; hp?: number; hps?: number[]; harm?: number; shield?: boolean }
function fight(blade?: number, { seed = 11, round = 1, up = 3, alone, hp, hps, harm, shield = false }: Setup = {}): Node[] {
  const s = begin('standard', false, seed); s.stats.trips = 1; s.res.supply = 90; ui.stage = 'game'; const w = s.worlds[s.flags.first_world]; survey(s, w, 0, 0); w.planets[0].left = 2;
  expect(run(s, { do: 'launch', world: w.i, planet: 0, team: s.crew.slice(0, 3).map(c => c.id), approach: 'quiet', kits: [] })).toEqual({ ok: true });
  const c = newClash(s, 'bailiffs', { danger: 1, blade: 2 }); if (blade === undefined) delete c.blade; else c.blade = blade; s.field!.clash = c; s.field!.step = 'clash'; c.round = round; c.shield = shield; if (harm) c.harm = harm;
  if (hp) for (const m of s.crew.slice(0, 3)) m.hp = hp;
  hps?.forEach((v, i) => { s.crew[i].hp = v; });
  s.crew.slice(0, 3).forEach((m, i) => { if (alone === undefined ? i >= up : i !== alone) m.hp = 0; });
  return open(FieldFight({ s: game() }) as Node);
}
const score = (screen: Node[]) => screen.find(n => n.type === 'span' && n.props.class === 'blade');
const costs = (screen: Node[]) => Object.fromEntries(screen.filter(n => n.type === 'div' && String(n.props.class).startsWith('tactic ')).map(n => [String(n.props.class).split(' ').at(-1)!, text(all(n).find(k => k.props.class === 'loss'))]));

describe('the fight screen and the call blade', () => {
  it.each([[2, 'Call blade  takes 2 more'], [1, 'Call blade  takes 1 more'], [0, 'Call blade broken ']])('shows a blade that takes %i in dots and in words', (n, words) => {
    const span = score(fight(n))!; expect(text(span)).toBe(words); expect(all(span).find(k => k.type === parts.Dots)!.props).toMatchObject({ n, of: 2 });
  });
  it('says under hold that the blade is safe, and under every other tactic that a failure breaks it', () => {
    const lines = costs(fight(2)); expect(lines.hold).toMatch(/^If not: .+\. The call blade is safe$/);
    const others = Object.entries(lines).filter(([id, line]) => id !== 'hold' && line.startsWith('If not')); expect(others.length).toBeGreaterThan(2);
    for (const [id, line] of others) expect(line, id).toMatch(/ and the call blade breaks$/);
  });
  it('says in the last round that hold gets us driven off and breaks the blade', () => {
    const c = newClash(begin('standard', false, 11), 'bailiffs', { danger: 1 }), lines = costs(fight(2, { round: c.rounds }));
    expect(lines.hold).toMatch(/^If not: .+\. They drive us off, and the call blade breaks$/); expect(lines.fallback).toMatch(/ and the call blade breaks$/);
  });
  it.each<[string, Setup, boolean]>([
    ['full health', {}, true],
    ['1 health', { hp: 1 }, false],
    ['2 health against a wound of 2', { hp: 2, harm: 2 }, false],
    ['1 health behind the shield', { hp: 1, shield: true }, true],
  ])('tells one who stands alone, with %s, what a failure of hold does', (_, setup, safe) => {
    expect(costs(fight(2, { up: 1, ...setup })).hold).toMatch(safe ? /\. The call blade is safe$/ : /\. They drive us off, and the call blade breaks$/);
  });
  it.each<[string, Setup, string, string]>([
    ['one alone with full health', { alone: 2 }, 'flank', 'is hit'],
    ['one alone with 1 health', { alone: 2, hp: 1 }, 'flank', 'breaks'],
    ['one alone with 2 health against a wound of 2', { alone: 2, hp: 2, harm: 2 }, 'flank', 'breaks'],
    ['two with full health', { up: 2 }, 'assault', 'is hit'],
    ['two who can both fall', { up: 2, hp: 1 }, 'assault', 'breaks'],
    ['two of whom only the leader can fall', { up: 2, hps: [2, 1] }, 'assault', 'is hit'],
    ['two of whom only the other can fall', { up: 2, hps: [1, 2] }, 'assault', 'is hit'],
    ['two who can both fall but for the shield', { up: 2, hp: 1, shield: true }, 'assault', 'is hit'],
  ])('tells %s what a failure does to a blade that takes 3', (_, setup, tactic, fate) => {
    expect(costs(fight(3, setup))[tactic]).toMatch(new RegExp(` and the call blade ${fate}$`));
  });
  it('says that a failure only hits a blade that takes 3, except when falling back', () => {
    const { hold, fallback, ...others } = costs(fight(3)); expect(hold).toMatch(/\. The call blade is safe$/); expect(fallback).toMatch(/ and the call blade breaks$/);
    const lines = Object.entries(others).filter(([, line]) => line.startsWith('If not')); expect(lines.length).toBeGreaterThan(2);
    for (const [id, line] of lines) expect(line, id).toMatch(/ and the call blade is hit$/);
  });
  it('tells in the tip that hold keeps the blade safe only while we are not driven off', () => {
    const tip = vi.spyOn(parts, 'tip'); fight(2); const words = tip.mock.calls.map(([body]) => text((body as () => unknown)())); tip.mockRestore();
    expect(words).toContain('They are after the blade that opens the gate. A setback damages it, a failure breaks it. Hold the perimeter keeps it safe, as long as they do not drive us off.');
  });
  it('never breaks the blade in a round of hold in which the screen said safe', () => {
    let safe = 0, broke = 0;
    for (const up of [1, 2, 3]) for (const hp of [1, 2, 3]) for (let seed = 1; seed <= 200; seed++) {
      const at = `seed ${seed}, ${up} standing, health ${hp}`, said = costs(fight(1 + (seed % 2), { seed, up, hp, round: 1 + (seed % 4), harm: 1 + ((seed >> 2) % 2), shield: seed % 5 === 0 })).hold.endsWith('The call blade is safe');
      expect(run(game(), { do: 'field_fight', tactic: 'hold' }), at).toEqual({ ok: true });
      const left = game().field!.clash!.blade;
      if (said) { safe++; expect(left, at).toBeGreaterThan(0); } else if (left === 0) broke++;
    }
    expect(safe).toBeGreaterThan(500); expect(broke).toBeGreaterThan(100);
  }, 60_000);
  it('says nothing under the tactics once the blade is broken', () => { expect(Object.values(costs(fight(0))).join(' ')).not.toContain('call blade'); });
  it('says nothing when nobody is after a blade', () => {
    const screen = fight(); expect(score(screen)).toBeUndefined(); expect(Object.values(costs(screen)).join(' ')).not.toContain('call blade'); expect(screen.map(n => text(n)).join(' ')).not.toContain('Call blade');
  });
  it('has an icon for what happens to the blade', () => { expect(hasIcon('blade')).toBe(true); });
});
