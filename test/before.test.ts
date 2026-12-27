// The choice before a fight. It is not drawn: the tree it asks for is read, as in blade-fight.test.ts.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VNode } from 'preact';

vi.mock('../src/audio/sound.ts', () => ({ sound: new Proxy({}, { get: () => () => {} }) }));
vi.mock('preact/hooks', () => ({ useMemo: (f: () => unknown) => f(), useEffect: () => {}, useRef: (v: unknown) => ({ current: v }), useState: (v: unknown) => [v, () => {}] }));
afterEach(() => { vi.unstubAllGlobals(); });

type Node = VNode<Record<string, any>>;
const all = (n: unknown): Node[] => Array.isArray(n) ? n.flatMap(all) : n && typeof n === 'object' ? [n as Node, ...all((n as Node).props.children)] : [];
const text = (n: unknown): string => Array.isArray(n) ? n.map(text).join('') : typeof n === 'string' || typeof n === 'number' ? String(n) : n && typeof n === 'object' ? text((n as Node).props.children) : '';

/** The game as a page with this address loads it, in a fight. */
async function page(search?: string, { foe = 'bailiffs', place = 'field' as 'field' | 'station' } = {}) {
  vi.resetModules(); if (search !== undefined) vi.stubGlobal('location', { search });
  const { newClash } = await import('../src/core/clash.ts'), { survey } = await import('../src/core/map.ts'), { run } = await import('../src/core/game.ts'), { autoChance } = await import('../src/core/battle/auto.ts');
  const { FieldFight } = await import('../src/ui/fight.tsx'), { Before } = await import('../src/ui/before.tsx'), session = await import('../src/ui/session.ts');
  const s = session.begin('standard', false, 11); s.stats.trips = 1; s.res.supply = 90; const w = s.worlds[s.flags.first_world]; survey(s, w, 0, 0); w.planets[0].left = 2;
  expect(run(s, { do: 'launch', world: w.i, planet: 0, team: s.crew.slice(0, 3).map(c => c.id), approach: 'quiet', kits: [] })).toEqual({ ok: true });
  s.field!.clash = { ...newClash(s, foe as 'bailiffs', { danger: 1 }), place }; s.field!.step = 'clash';
  /** The screen, with the choice unfolded when it is there. */
  const screen = (): Node[] => all(FieldFight({ s: session.game() })).flatMap(n => (n.type === Before ? [n, ...all(Before(n.props as unknown as { s: typeof s }))] : [n]));
  const button = (hot: string) => screen().find(n => n.props.hot === hot)!;
  return { session, screen, button, autoChance, choice: () => screen().filter(n => n.type === Before).length };
}
const names = (screen: Node[]) => screen.map(n => (typeof n.type === 'function' ? n.type.name : ''));

describe('before a fight', () => {
  it.each([undefined, '', '?other=1'])('is the screen of today with the address %j', async search => {
    const p = await page(search); expect(p.session.trial).toBe(false); expect(p.choice()).toBe(0); expect(names(p.screen())).toEqual(expect.arrayContaining(['Score', 'Round', 'Tactics']));
  });
  it('is a choice with ?battle, once, with the chance of the rules', async () => {
    const p = await page('?battle'); expect(p.session.trial).toBe(true); expect(p.choice()).toBe(1); expect(names(p.screen())).not.toContain('Tactics');
    const words = text(p.screen().filter(n => n.props.hot)); expect(words).toContain('On the ground, one at a time. About six turns.'); expect(words).toContain(`Over in a moment.To win ${p.autoChance(p.session.game())}%`); expect(words).toContain('Tactic by tactic');
    expect(['1', '2', '3'].map(k => text(p.button(k).props.children).match(/^(Lead it yourself|Auto resolve|Tactic by tactic)/)![0])).toEqual(['Lead it yourself', 'Auto resolve', 'Tactic by tactic']);
    expect(p.screen().some(n => n.props.hot === 'Enter')).toBe(false);
  });
  it.each<[string, { foe?: string; place?: 'station' }]>([['a Custodian', { foe: 'jack' }], ['a fight in the base', { place: 'station' }]])('is not offered for %s', async (_, setup) => {
    expect((await page('?battle', setup)).choice()).toBe(0);
  });
  it('leads the fight on the ground with Lead it yourself', async () => {
    const p = await page('?battle'), lead = p.button('1'); expect(lead.props.no).toBeUndefined(); expect(text(lead.props.children)).not.toMatch(/not ready|cannot be chosen/i); lead.props.onClick(); expect(p.session.game().field!.clash!.battle).toBeDefined(); expect(p.choice()).toBe(0);
  });
  it('settles the fight with Auto resolve', async () => {
    const p = await page('?battle'); p.button('2').props.onClick(); expect(p.session.game().field!.clash!.over).toBeTruthy(); expect(p.choice()).toBe(0);
  });
  it('opens the fight of today with Tactic by tactic, and does not ask again', async () => {
    const p = await page('?battle'); p.button('3').props.onClick(); expect(p.choice()).toBe(0); expect(names(p.screen())).toContain('Tactics'); expect(p.session.game().field!.clash!.round).toBe(1);
    expect(p.session.act({ do: 'field_fight', tactic: 'hold' }).ok).toBe(true); expect(p.choice()).toBe(0);
  });
  it('stands in one column on a phone, so that nothing scrolls sideways at 390 px', () => {
    const css = readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8'), phone = css.slice(css.indexOf('@media (max-width:760px){')); expect(phone).toContain('.before .two{grid-template-columns:1fr}');
  });
});
