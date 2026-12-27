// "Where to?" and the gates that only the call blade knows: in the list, and nothing told about them.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VNode } from 'preact';
import { BIOMES } from '../src/content/biomes.ts';
import { addressOf, signalName } from '../src/core/address.ts';
import { breakBlade } from '../src/core/blade.ts';
import { nearby, onward, optionViews, stageOf } from '../src/core/field.ts';
import { run } from '../src/core/game.ts';
import { neighbours } from '../src/core/hex.ts';
import { apart, survey } from '../src/core/map.ts';
import { signName } from '../src/view/signs.ts';
import type { GameState, World } from '../src/core/types.ts';
import { AtGate, chooseStop, Leap } from '../src/ui/onward.tsx';
import { begin, ui } from '../src/ui/session.ts';

vi.mock('preact/hooks', () => ({ useMemo: (f: () => unknown) => f(), useEffect: () => {}, useState: (v: unknown) => [v, () => {}], useRef: () => ({ current: null }), useLayoutEffect: () => {} }));

type Node = VNode<Record<string, unknown>>;
const nodes = (x: unknown): Node[] => Array.isArray(x) ? x.flatMap(nodes) : x && typeof x === 'object' ? [x as Node, ...nodes((x as Node).props.children)] : [];
const words = (x: unknown): string => Array.isArray(x) ? x.map(words).join('') : typeof x === 'string' || typeof x === 'number' ? String(x) : x && typeof x === 'object' ? words((x as Node).props.children) : '';
/** Everything a player could read or hear read out: the text, and every label and reason. */
const told = (x: unknown): string => [words(x), ...nodes(x).flatMap(n => Object.values(n.props).filter(v => typeof v === 'string')), ...nodes(x).flatMap(n => Object.entries(n.props).filter(([k]) => k === 'list').map(([, v]) => (v as number[]).map(signName).join(' ')))].join(' | ');

/** A team at the gate of a system next to Earth, with one signal next door. */
function atGate(): { s: GameState; near: World } {
  const s = begin('standard', true, 5); s.stats.trips = 3; s.res.supply = 60; ui.stage = 'game'; const w = s.worlds[s.flags.first_world]; survey(s, w, 0, 3); w.planets[0].left = 2;
  run(s, { do: 'launch', world: w.i, planet: 0, team: s.crew.slice(0, 3).map(c => c.id), approach: 'quiet', kits: [] });
  for (let i = 0; i < 60 && s.field && s.field.step !== 'gate' && s.field.step !== 'over'; i++) {
    const f = s.field; for (const c of s.crew) if (f.team.includes(c.id)) { c.hp = c.maxHp; c.strain = Math.min(c.strain, 1); }
    if (f.step === 'between') run(s, { do: 'come_home' }); else if (f.step === 'clash') { f.clash!.over = 'won'; run(s, { do: 'field_next' }); } else if (f.run!.last) run(s, { do: 'field_next' }); else for (const o of optionViews(s, f.run!, stageOf(s)).filter(o => o.open)) if (run(s, { do: 'field_choose', option: o.id }).ok) break;
  }
  expect(s.field!.step).toBe('gate'); const round = neighbours(s.field!.world).map(i => s.worlds[i]).filter(o => o.kind === 'world' && o.i !== 0);
  for (const o of round) if (o.know === 1) o.silent = true;
  const near = round[0]; near.know = 1; near.silent = false; near.minor = near.owner = near.feature = ''; expect(nearby(s).map(p => p.i)).toEqual([near.i]); return { s, near };
}
const gate = (s: GameState): unknown => AtGate({ s, f: s.field! });
const leap = (s: GameState): unknown => Leap({ s, f: s.field! });
const options = (panel: unknown): Node[] => nodes(panel).filter(n => n.props.role === 'option');
const send = (panel: unknown): Node => nodes(panel).find(n => n.props.class === 'sends')!;
const open = (s: GameState): void => { (nodes(gate(s)).find(n => n.props.hot === 'o')!.props.onClick as () => void)(); };
const LINE = 'The call blade here also knows gates that we have no address for.';

beforeEach(() => { ui.leap = null; });

describe('"Where to?" beside a signal', () => {
  it('says so at the gate', () => { const { s } = atGate(); expect(words(gate(s))).toContain(LINE); });
  it('lists it last, by number and distance only', () => {
    const { s, near } = atGate(); open(s); const list = options(leap(s)), from = s.worlds[s.field!.world];
    expect(list.length).toBeGreaterThan(1); expect(words(list.at(-1))).toBe(`${signalName(near)}${apart(from, near)} light-years, no address: the call blade knows the wayunknown`);
  });
  it('tells nothing about it when it is chosen on the map, and shows no symbols', () => {
    const { s, near } = atGate(); open(s); chooseStop(s, near.i); expect(ui.leap).toMatchObject({ world: near.i, planet: 0 });
    const panel = leap(s), text = told(panel), there = near.planets[0];
    expect(options(panel).find(n => n.props['aria-selected'])).toBe(options(panel).at(-1));
    expect(text).toContain('What it asks: unknown'); expect(words(panel)).toContain('Usual chance unknown');
    for (const secret of [near.name, there.name, BIOMES[there.biome].name.toLowerCase(), 'It sends', ...addressOf(s, near).slice(0, 6).map(signName)]) if (secret) expect(words(options(panel).at(-1))).not.toContain(secret);
    expect(text).not.toContain(near.name); expect(text).not.toContain(there.name); expect(nodes(panel).some(n => n.props.label === 'It sends')).toBe(false); expect(send(panel).props.no).toBeUndefined();
  });
  it('is an ordinary system with a name after the visit', () => {
    const { s, near } = atGate(); open(s); chooseStop(s, near.i); (send(leap(s)).props.onClick as () => void)(); expect(s.field!.world).toBe(near.i); expect(near.know).toBeGreaterThanOrEqual(2); expect(onward(s).every(p => p.i !== near.i || p.planet !== 0)).toBe(true);
  });
});

describe('"Where to?" and a broken call blade', () => {
  const warned = (s: GameState): boolean => words(leap(s)).includes('The call blade there is broken');
  it('says so before the team goes on to that gate, and still lets them go', () => {
    const { s } = atGate(); open(s); const to = onward(s)[0]; chooseStop(s, to.i, to.planet); expect(warned(s)).toBe(false);
    breakBlade(s, s.worlds[to.i], to.planet); expect(warned(s)).toBe(true); expect(send(leap(s)).props.no).toBeUndefined();
  });
});

describe('"Where to?" with no signal near', () => {
  it('is as before', () => {
    const { s, near } = atGate(); near.silent = true; expect(words(gate(s))).not.toContain(LINE); open(s); const panel = leap(s);
    expect(words(panel)).not.toContain('unknown'); expect(options(panel).length).toBe(Math.min(5, onward(s).length));
  });
});
