// A battle from the first screen: what it makes, that it leaves the saved game alone, and that the door is only there with ?battle.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VNode } from 'preact';
import { led } from '../tools/measure.ts';
import { trialGame } from '../src/ui/trial.ts';

vi.mock('../src/audio/sound.ts', () => ({ sound: new Proxy({}, { get: () => () => {} }) }));
vi.mock('preact/hooks', () => ({ useMemo: (f: () => unknown) => f(), useEffect: () => {}, useLayoutEffect: () => {}, useRef: (v: unknown) => ({ current: v }), useState: (v: unknown) => [typeof v === 'function' ? (v as () => unknown)() : v, () => {}] }));
vi.mock('../src/ui/stage.ts', async original => ({ ...await original<object>(), forget: () => {} }));
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

type Node = VNode<Record<string, any>>;
const all = (n: unknown): Node[] => Array.isArray(n) ? n.flatMap(all) : n && typeof n === 'object' ? [n as Node, ...all((n as Node).props.children)] : [];
const text = (n: unknown): string => Array.isArray(n) ? n.map(text).join('') : typeof n === 'string' || typeof n === 'number' ? String(n) : n && typeof n === 'object' ? text((n as Node).props.children) : '';

/** The page as it loads with this address, with a storage of its own. */
async function page(search: string, hash = '') {
  vi.resetModules(); vi.stubGlobal('location', { search, hash });
  const box = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { box.set(k, v); }, removeItem: (k: string) => { box.delete(k); } });
  const { BattleScreen } = await import('../src/ui/battle.tsx'), session = await import('../src/ui/session.ts'), trial = await import('../src/ui/trial.ts'), { Title } = await import('../src/ui/title.tsx'), { FieldFight } = await import('../src/ui/fight.tsx'), { canLead } = await import('../src/core/battle/battle.ts');
  const door = () => all(Title()).find(n => text(n).includes('Try a battle') && n.props.onClick);
  /** The buttons after the report. */
  const after = () => all(FieldFight({ s: session.game() })).filter(n => n.type === 'p' || n.props.onClick);
  /** The same, at the end of a battle that was led by hand. */
  const afterLed = () => { const screen = BattleScreen({ s: session.game() }) as Node; return all((screen.type as (p: object) => Node)(screen.props)).filter(n => n.type === 'p' || n.props.onClick); };
  return { box, session, trial, door, after, afterLed, canLead };
}

describe('the address that asks for a battle', () => {
  it.each([['?battle', ''], ['?battle,', ''], ['?battle.', ''], ['?battle)', ''], ['?battle**', ''], ['?Battle', ''], ['?battle=1', ''], ['?from=mail&battle', ''], ['', '#battle']])('may be written %s%s', async (search, hash) => { expect((await page(search, hash)).door()).toBeDefined(); });
  it.each([['', ''], ['?battles', ''], ['?x=battle', ''], ['', '#top']])('is not %s%s', async (search, hash) => { expect((await page(search, hash)).door()).toBeUndefined(); });
});

describe('the games that are made', () => {
  it('are thirty times valid, with a fight that can be led, and never the same field twice in a row', async () => {
    const p = await page('?battle'), { upgrade } = await import('../src/core/game.ts'), { run } = await import('../src/core/game.ts');
    let last = '';
    for (let n = 1; n <= 30; n++) {
      const s = p.trial.trialGame(n), f = s.field!, who = f.team.map(id => s.crew.find(c => c.id === id)!);
      expect(upgrade(structuredClone(s))).toBe(true); expect(s.week).toBe(11); expect(s.queue).toEqual([]); expect(s.raid).toBeNull();
      expect(who.map(c => c.role)).toEqual(['vanguard', 'pathfinder', ...(n % 2 ? ['wright', 'medic'] : ['advocate', 'listener'])]); expect(who.every(c => c.level > 1 && c.hp === c.maxHp && !c.choose.length)).toBe(true);
      expect(s.worlds[f.world].planets[f.planet].biome).toBe(n % 3 ? 'meadow' : 'lantern'); expect(f.clash).toMatchObject({ foe: 'bailiffs', blade: 2, place: 'field', over: '' });
      expect(p.canLead(s)).toBe(true); expect(run(s, { do: 'lead' })).toEqual({ ok: true });
      const field = JSON.stringify(f.clash!.battle!.field); expect(field).not.toBe(last); last = field;
    }
  });
});

describe('a saved game', () => {
  it('is the same before, during and after a trial, also when the page is closed in the middle', async () => {
    vi.useFakeTimers(); const p = await page('?battle'), { session, trial } = p;
    session.begin('standard', false, 11); expect(session.saveTo('auto')).toBe(true); const saved = new Map(p.box); session.leave();
    trial.tryBattle(); expect(session.trying()).toBe(true); expect(session.ui.stage).toBe('game');
    expect(session.act({ do: 'lead' }).ok).toBe(true); vi.advanceTimersByTime(5000);
    expect(session.saveTo('auto')).toBe(false); expect(session.saveTo('one')).toBe(false); expect(p.box).toEqual(saved);
    expect(session.act({ do: 'auto' }).ok).toBe(true); vi.advanceTimersByTime(5000); expect(p.box).toEqual(saved);
    trial.toTitle(); expect(session.playing()).toBe(false); expect(session.trying()).toBe(false); expect(session.ui.stage).toBe('title'); expect(p.box).toEqual(saved);
    expect(session.loadFrom('auto')).toBe(''); expect(session.game().seed).toBe(11); expect(session.saveTo('auto')).toBe(true);
  });
});

describe('a new version of the page', () => {
  it('takes nothing of a trial with it, and all of an ordinary game', async () => {
    vi.useFakeTimers(); const { session, trial } = await page('?battle');
    expect(session.snapshot()).toEqual({}); trial.tryBattle(); expect(session.snapshot()).toEqual({});
    trial.toTitle(); session.begin('standard', false, 11); session.set({ speed: 2 }); expect(session.snapshot()).toEqual({ save: session.saveText(), speed: 2 });
  });
});

describe('what was chosen in a trial', () => {
  it('is forgotten in the game that comes after it', async () => {
    const { session, trial } = await page('?battle'), none = { chosen: '', doing: '', at: '' }, left = () => { trial.tryBattle(); session.set({ battle: { chosen: 'idris', doing: 'shoot', at: 'x' } }); trial.toTitle(); };
    session.begin('standard', false, 11); const save = session.saveText();
    left(); session.begin('standard', false, 12); expect(session.ui.battle).toEqual(none);
    left(); expect(session.loadText(save)).toBe(''); expect(session.ui.battle).toEqual(none);
  });
});

describe('taking back', () => {
  it('does not reach into the trial before this one, or into the game after it', async () => {
    const { session, trial } = await page('?battle');
    const cower = () => { session.act({ do: 'lead' }); const p = session.game().field!.clash!.battle!.who[0]; expect(session.act({ do: 'battle', act: { a: 'duck', who: p.id } }).ok).toBe(true); expect(session.takeBackName()).toMatch(/took cover/); };
    session.begin('standard', false, 11); const save = session.saveText();
    trial.tryBattle(); cower(); trial.tryBattle(); expect(session.takeBackName()).toBe(''); expect(session.takeBack()).toBe(false);
    cower(); trial.toTitle(); expect(session.takeBackName()).toBe('');
    trial.tryBattle(); cower(); session.begin('standard', false, 12); expect(session.takeBackName()).toBe('');
    trial.tryBattle(); cower(); expect(session.loadText(save)).toBe(''); expect(session.takeBackName()).toBe('');
  });
});

describe('the door on the first screen', () => {
  it.each(['', '?other=1'])('is not there with the address %j', async search => { expect((await page(search)).door()).toBeUndefined(); });
  it('starts a battle at once, and after the report offers another one or the first screen', async () => {
    const p = await page('?battle'); p.door()!.props.onClick(); expect(p.canLead(p.session.game())).toBe(true);
    const first = p.session.game(); p.session.act({ do: 'auto' });
    const end = p.after(); expect(text(end)).toContain('Was it exciting? Was it clear? Was it too long? What was missing?'); expect(text(end)).not.toContain('Go on');
    const button = (word: string) => end.find(n => n.props.onClick && text(n) === word)!;
    button('Another one').props.onClick(); expect(p.session.game()).not.toBe(first); expect(p.canLead(p.session.game())).toBe(true);
    button('To the first screen').props.onClick(); expect(p.session.ui.stage).toBe('title'); expect(p.session.playing()).toBe(false);
  });
  it('offers the same after a battle that was led by hand', async () => {
    const p = await page('?battle'); p.door()!.props.onClick(); expect(p.session.act({ do: 'lead' }).ok).toBe(true); (await import('../src/core/battle/player.ts')).playOut(p.session.game());
    expect(p.session.game().field!.clash).toMatchObject({ over: expect.any(String), battle: {} }); expect(p.session.game().field!.clash!.over).not.toBe(''); const words = p.afterLed().map(n => text(n));
    expect(words).toContain('Another one'); expect(words).toContain('To the first screen'); expect(words).not.toContain('Go on');
  });
  it('leaves an ordinary game with its Go on', async () => {
    const p = await page('?battle'), { trial, session } = p; const s = trial.trialGame(1); session.begin('standard', false, 11); Object.assign(session.game(), s); session.act({ do: 'auto' });
    expect(p.after().map(n => text(n))).toContain('Go on');
  });
});

describe('how hard the trial is', () => {
  it('is as hard as a battle of a campaign, a little on the hard side, and no team always wins', () => {
    const rows = Array.from({ length: 100 }, (_, i) => ({ team: (i + 1) % 2, ...led(trialGame(i + 1)) }));
    const share = (r: typeof rows, f: (k: (typeof rows)[number]) => boolean) => r.filter(f).length / r.length;
    const mean = (f: (k: (typeof rows)[number]) => number) => rows.reduce((n, k) => n + f(k), 0) / rows.length;
    const good = (k: (typeof rows)[number]) => k.how === 'won' || k.how === 'talked', middle = rows.map(k => k.turns).sort((a, b) => a - b)[50];
    const within = (value: number, least: number, most: number) => { expect(value).toBeGreaterThanOrEqual(least); expect(value).toBeLessThanOrEqual(most); };
    within(share(rows, good), 0.8, 0.98);
    within(middle, 5, 9);
    within(mean(k => k.hits) / mean(k => k.shots), 0.4, 0.65);
    within(mean(k => k.wounds), 0.7, 2.5);
    within(share(rows, k => k.blade), 0.08, 0.45);
    for (const team of [0, 1]) expect(share(rows.filter(k => k.team === team), good)).toBeLessThan(1);
  }, 120_000);
});
