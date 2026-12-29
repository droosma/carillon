// What the screens say about the Training hall: who trains and what, the choice of who and what, and the news when a course is over.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VNode } from 'preact';
import { BAL } from '../src/content/balance.ts';
import { run } from '../src/core/game.ts';
import { byId, here } from '../src/core/people.ts';
import { skillOf } from '../src/core/checks.ts';
import { weeks, span } from '../src/core/time.ts';
import type { Course, GameState, News, Room, Skill } from '../src/core/types.ts';
import { Schooling } from '../src/ui/crew.tsx';
import { headline } from '../src/ui/beat.ts';
import { go, openPanel, openWorld, SystemPanel } from '../src/ui/map.tsx';
import { trains } from '../src/ui/stage.ts';
import { begin, game, ui } from '../src/ui/session.ts';
import { gain, Hall, hallWhy, promise, Trainee, What, Who } from '../src/ui/training.tsx';
import { skip } from './helpers.ts';

vi.mock('../src/ui/stage.ts', async original => ({ ...await original<object>(), lookAt: () => {} }));
vi.mock('../src/ui/pictures.ts', async original => ({ ...await original<object>(), crewPicture: () => '', globePicture: () => '' }));
vi.mock('../src/ui/parts.tsx', async original => ({ ...await original<object>(), tip: () => ({}) }));

type Node = VNode<Record<string, unknown>>;
/** Draw it, with every part it is made of. */
const nodes = (x: unknown): Node[] => {
  if (Array.isArray(x)) return x.flatMap(nodes); if (!x || typeof x !== 'object') return [];
  const n = x as Node; return typeof n.type === 'function' && n.type.name ? [n, ...nodes((n.type as (p: unknown) => unknown)(n.props))] : [n, ...nodes(n.props.children)];
};
const words = (x: unknown): string => {
  if (Array.isArray(x)) return x.map(words).join(''); if (typeof x === 'string' || typeof x === 'number') return String(x); if (!x || typeof x !== 'object') return '';
  const n = x as Node; return typeof n.type === 'function' && n.type.name ? words((n.type as (p: unknown) => unknown)(n.props)) : words(n.props.children);
};
const buttons = (x: unknown, cls: string): Node[] => nodes(x).filter(n => n.type === 'button' && String(n.props.class).split(' ').includes(cls));
const press = (n: Node): void => (n.props.onClick as (e?: unknown) => void)();

const room = (id: Room['id']): Room => ({ id, left: 0, broken: 0 });
const HALL = 0, NEXT = 1, force: Course = { kind: 'skill', skill: 'force' };
const hall = (s: GameState): unknown => Hall({ s }), put = (s: GameState): Node => nodes(hall(s)).find(n => n.props.class === 'tr-put')!;
beforeEach(() => { const s = begin('standard', false, 11); s.rooms[HALL] = room('drill'); ui.stage = 'game'; ui.panel = 'station'; ui.train = null; });

describe('the hall', () => {
  it('offers the choice when somebody is free', () => { expect(put(game()).props.no).toBeUndefined(); press(put(game())); expect(ui.train).toBe(''); });
  it.each([['there is none', null], ['it is being built', { id: 'drill', left: 60, broken: 0 }], ['it is damaged', { id: 'drill', left: 0, broken: 60 }]] as [string, Room | null][])('says why not when %s', (_, r) => {
    game().rooms[HALL] = r; expect(put(game()).props.no).toBe('Needs a Training hall that works.');
  });
  it('says why not when nobody is free', () => { for (const c of game().crew) c.state = 'away'; expect(hallWhy(game())).toBe('Nobody is free to train.'); });
  it('shows one who trains, what, and how long it still takes, and calls them back', () => {
    const s = game(); run(s, { do: 'train', who: 'idris', course: force }); const t = words(hall(s));
    expect(t).toContain('1 of 1 place taken'); expect(t).toContain('Idris'); expect(t).toContain('Force'); expect(t).toContain('5:00'); expect(put(s).props.no).toContain('One at a time');
    press(nodes(hall(s)).find(n => String(n.props.class).includes('tr-back'))!); expect(byId(game(), 'idris')!.training).toBeUndefined();
  });
  it('shows two, and says that the damaged hall keeps them waiting', () => {
    const s = game(); s.rooms[NEXT] = room('quarters'); run(s, { do: 'train', who: 'idris', course: force }); run(s, { do: 'train', who: 'pilar', course: force });
    expect(words(hall(s))).toContain('2 of 2 places taken'); s.rooms[HALL]!.broken = 60; expect(words(hall(s))).toContain('The hall does not work. They wait.');
  });
  it('names the teacher, or says what one needs', () => {
    expect(words(hall(game()))).toContain(`No teacher at home. Somebody of level ${BAL.training.teacher.level}`); byId(game(), 'maud')!.level = BAL.training.teacher.level;
    expect(words(hall(game()))).toContain('Maud is at home to show them');
  });
});

describe('who', () => {
  const rows = () => buttons(Who({ s: game() }), 'tr-who');
  const all = () => nodes(Who({ s: game() })).filter(n => typeof n.type === 'function' && n.type.name === 'Person');
  it('shows everybody with what they are good and bad at, and asks what next', () => {
    expect(all()).toHaveLength(here(game()).length); const first = rows()[0];
    for (const k of ['Force', 'Scout', 'Craft', 'Lore', 'Accord']) expect(words(first)).toContain(k);
    expect(nodes(first).some(n => n.props.class === 'good')).toBe(true); expect(nodes(first).some(n => n.props.class === 'bad')).toBe(true); press(first); expect(ui.train).toBe(here(game())[0].id);
  });
  it('greys whoever cannot, with the reason', () => {
    byId(game(), here(game())[0].id)!.hp = 1; const first = rows()[0]; expect(first.props['aria-disabled']).toBe('true'); expect(words(first)).toContain('is wounded'); press(first); expect(ui.train).toBeNull();
  });
});

describe('what', () => {
  const options = (who = 'idris') => buttons(What({ s: game(), c: byId(game(), who)! }), 'tr-course');
  const titled = (title: string, who = 'idris') => options(who).find(n => words(nodes(n).find(k => k.type === 'b')) === title)!;
  it('promises what the rules give, for every skill', () => {
    for (const k of ['force', 'scout', 'craft', 'lore', 'accord'] as Skill[]) {
      const c = byId(game(), 'idris')!, title = gain(c, k), had = skillOf(c, k), t = structuredClone(game()), p = promise(game(), 'idris', { kind: 'skill', skill: k });
      expect(words(titled(title))).toContain(span(p.seconds)); run(t, { do: 'train', who: 'idris', course: { kind: 'skill', skill: k } }); skip(t, p.seconds, g => { g.cards = []; g.threads = []; g.later = []; });
      expect(skillOf(byId(t, 'idris')!, k)).toBe(had + 1); expect(title).toContain(`${had} to ${had + 1}`);
    }
  });
  it('gives the shorter time when somebody shows them', () => { byId(game(), 'maud')!.level = BAL.training.teacher.level; const p = promise(game(), 'idris', force); expect(p.teacher?.id).toBe('maud'); expect(p.seconds).toBe(Math.ceil((weeks(2) * 2) / 3)); });
  it('puts them to it with one press, and shows the hall', () => {
    press(titled(gain(byId(game(), 'idris')!, 'force'))); expect(byId(game(), 'idris')!.training?.course).toEqual(force); expect([ui.train, ui.slot]).toEqual([null, HALL]);
  });
  it('says why two together cannot, in a hall with one place', () => { const together = titled('With Pilar'); expect(together.props['aria-disabled']).toBe('true'); expect(words(together)).toContain('One at a time'); });
});

describe('the way there', () => {
  it('starts at the next choice for whoever the news is about, and ends with the panel', () => {
    go({ to: 'train', crew: 'idris' }); expect([ui.panel, ui.train, ui.slot]).toEqual(['station', 'idris', HALL]); openPanel('crew'); expect(ui.train).toBeNull();
  });
  it('opens the crew card when there is no hall any more', () => {
    game().rooms[HALL] = null; go({ to: 'train', crew: 'idris' }); expect([ui.panel, ui.person, ui.train, ui.slot]).toEqual(['crew', 'idris', null, null]);
  });
  it('hears a call before a finished course, and a finished course when nothing calls', () => {
    const done: News = { at: 0, text: 'done', tone: 'good', kind: 'crew', face: 'idris' }, call: News = { at: 0, text: 'call', tone: 'good', kind: 'gate', call: true };
    expect(headline([done, call])).toBe(call); expect(headline([done])).toBe(done);
  });
  it('says how much closer two have grown', () => {
    const s = game(); s.rooms[NEXT] = room('quarters'); run(s, { do: 'train', who: 'idris', course: { kind: 'together', with: 'pilar' } }); s.cards = []; s.threads = [];
    let line: News | undefined; for (let n = 0; n < weeks(1) && !line;) { const r = run(s, { do: 'pass', seconds: weeks(1) - n }); if (!r.ok) throw new Error(r.why); n += r.passed!; line = (r.lines as News[]).find(l => l.face); s.queue = []; }
    expect(line?.text).toBe(`Idris and Pilar have finished training together: a bond as from ${BAL.training.bond} more missions`);
  });
  it('tells what changed, with the face', () => {
    const s = game(), had = skillOf(byId(s, 'idris')!, 'force'); run(s, { do: 'train', who: 'idris', course: force }); s.cards = []; s.threads = [];
    let line: News | undefined; for (let n = 0; n < weeks(2) && !line;) { const r = run(s, { do: 'pass', seconds: weeks(2) - n }); if (!r.ok) throw new Error(r.why); n += r.passed!; line = (r.lines as News[]).find(l => l.face); s.queue = []; }
    expect(line).toMatchObject({ text: `Idris has finished training: Force ${had} to ${had + 1}`, face: 'idris', to: { to: 'train', crew: 'idris' } });
  });
});

describe('in the picture', () => {
  it.each([[force, { act: 'push' }], [{ kind: 'skill', skill: 'scout' }, { act: 'aim' }], [{ kind: 'skill', skill: 'craft' }, { act: 'fix' }], [{ kind: 'skill', skill: 'accord' }, { act: 'talk' }], [{ kind: 'trade', role: 'wright' }, { act: 'fix' }], [{ kind: 'together', with: 'pilar' }, { act: 'talk', pair: true }]] as [Course, object][])('does what is trained: %o', (course, seen) => {
    expect(trains({ ...byId(game(), 'idris')!, training: { course, left: 1, all: 1 } })).toEqual(seen);
  });
});

describe('the crew card', () => {
  const card = (who = 'idris'): unknown => Schooling({ s: game(), c: byId(game(), who)! });
  const button = (x: unknown): Node => nodes(x).find(n => n.props.icon === 'level' || n.props.icon === 'undo')!;
  beforeEach(() => { ui.panel = 'crew'; });

  it('opens the choice for this person', () => {
    const b = button(card()); expect(words(b)).toBe('Train'); expect(b.props.no).toBeUndefined(); expect(words(card())).toContain('No courses yet.');
    press(b); expect([ui.panel, ui.train, ui.slot]).toEqual(['station', 'idris', HALL]);
  });
  it.each([['no working hall', () => { game().rooms[HALL] = null; }, 'Needs a Training hall that works.'], ['wounds', () => { byId(game(), 'idris')!.hp = 1; }, 'Idris is wounded.']])('cannot train because of %s, and says so', (_, spoil, why) => {
    spoil(); expect(button(card()).props.no).toBe(why); expect(words(card())).toContain(why);
  });
  it('calls somebody back', () => {
    run(game(), { do: 'train', who: 'idris', course: force }); const b = button(card()); expect(words(b)).toBe('Call back');
    press(b); expect(byId(game(), 'idris')!.training).toBeUndefined(); expect(words(button(card()))).toBe('Train');
  });
  it('says what was learned', () => { byId(game(), 'idris')!.courses = 2; expect(words(card())).toContain('2 courses finished'); });
});

describe('the planner', () => {
  const planner = (): Node[] => {
    const s = game(), w = s.worlds.find(o => o.kind !== 'home')!; w.know = 3; ui.panel = null; openWorld(w.i);
    const walk = (x: unknown): Node[] => (Array.isArray(x) ? x.flatMap(walk) : !x || typeof x !== 'object' ? [] : [x as Node, ...walk((x as Node).props.children)]);
    return walk(SystemPanel({ s }));
  };
  const listed = (): Node[] => planner().filter(n => n.type === Trainee);

  it('lists nobody while nobody trains', () => { expect(planner().some(n => n.props.class === 'seats')).toBe(true); expect(listed()).toEqual([]); });
  it('lists who trains, and calls them back', () => {
    run(game(), { do: 'train', who: 'idris', course: force }); const [one] = listed(); expect(words(one)).toContain('Idris');
    press(nodes(one).find(n => String(n.props.class).includes('tr-back'))!); expect(byId(game(), 'idris')!.training).toBeUndefined();
  });
  it('says that they wait when no hall works', () => {
    run(game(), { do: 'train', who: 'idris', course: force }); game().rooms[HALL]!.broken = 60; expect(words(listed()[0])).toContain('The hall does not work. They wait.');
  });
});
