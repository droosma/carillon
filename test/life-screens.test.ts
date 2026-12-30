// Life on the screen: every state of a hexagon where something lives, and that what is promised there is what the rules give.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VNode } from 'preact';
import { BAL } from '../src/content/balance.ts';
import { LIFE } from '../src/content/life.ts';
import { advise, firstGround } from '../src/core/adviser.ts';
import { theirShot } from '../src/core/battle/shots.ts';
import { harmText } from '../src/core/checks.ts';
import { newClash } from '../src/core/clash.ts';
import { newGame, run } from '../src/core/game.ts';
import { around, could, full, ideas, knows, lands, order, places, TILES, workReply } from '../src/core/ground.ts';
import { homes, living, studyPace } from '../src/core/life.ts';
import { placeOf } from '../src/core/map.ts';
import { groundOf } from '../src/ui/stage.ts';
import { rallies, wound } from '../src/core/people.ts';
import { findingsBrief } from '../src/core/station.ts';
import { WEEK } from '../src/core/time.ts';
import { choosePlot, ground, labSpots, lit, onResize, PlotPanel, PlotTags, understanding } from '../src/ui/land.tsx';
import { Strip, unstudied } from '../src/ui/map.tsx';
import { habitats, Prices } from '../src/ui/research.tsx';
import { BRANCHES, TOPICS } from '../src/content/topics.ts';
import { topicIds, topicCost } from '../src/core/station.ts';
import { begin, ui } from '../src/ui/session.ts';
import type { GameState, World } from '../src/core/types.ts';
import { lab, outposts, skip } from './helpers.ts';

vi.mock('preact/hooks', () => ({ useMemo: (f: () => unknown) => f(), useEffect: () => {}, useState: (v: unknown) => [v, () => {}], useRef: () => ({ current: null }), useLayoutEffect: () => {} }));
vi.mock('../src/ui/stage.ts', async real => ({ ...await real<object>(), theatre: { land: { preview: () => {}, shine: () => {} }, toPlot: () => {} } }));

type Node = VNode<Record<string, unknown>>;
const OURS = ['Outpost', 'WorkRow'];
const nodes = (x: unknown): Node[] => {
  if (Array.isArray(x)) return x.flatMap(nodes); if (!x || typeof x !== 'object') return [];
  const n = x as Node, t = n.type as unknown; return typeof t === 'function' && OURS.includes(t.name) ? nodes((t as (p: unknown) => unknown)(n.props)) : [n, ...nodes(n.props.children)];
};
const words = (x: unknown): string => Array.isArray(x) ? x.map(words).join('') : typeof x === 'string' || typeof x === 'number' ? String(x) : x && typeof x === 'object' ? words((x as Node).props.children) : '';

/** An outpost on a meadow where one home lies next to the gate, on ground that can be built on. */
function alive(): { s: GameState; w: World; home: number } {
  const s = begin('standard', true, 11), w = s.worlds[s.flags.first_world], p = w.planets[0]; w.know = 3; w.station = 1; w.minor = ''; w.feature = ''; p.biome = 'meadow'; p.seen = true; p.known = TILES; s.res.supply = 500; ui.stage = 'game';
  for (let look = 1; look < 5000; look++) { p.look = look; const l = lands(w, 0), home = around(0).find(t => homes(w, 0).includes(t) && ['open', 'rich'].includes(l[t])); if (home !== undefined && [...labSpots(s, w, 0).keys()].some(t => around(home).includes(t) && around(0).includes(t))) { ui.land = { world: w.i, planet: 0, at: -1 }; return { s, w, home }; } }
  throw new Error('no such ground');
}
const panel = (s: GameState, w: World, at: number): Node[] => { ui.land = { ...ui.land!, at }; return nodes(PlotPanel({ s, w, planet: 0, at })); };
const next = (list: Node[]): Node => list.find(n => String(n.props.class ?? '').split(' ').includes('next'))!;
const press = (n: Node): void => (n.props.onClick as () => void)();

const fill = (w: World): void => { for (let i = 0; i < places(w.planets[0]); i++) w.planets[0].works.push({ at: TILES + i, id: 'garden', left: 0 }); };

beforeEach(() => { ui.land = null; });

describe('a hexagon where something lives', () => {
  it('says nothing about it before it is surveyed', () => {
    const { s, w, home } = alive(); w.planets[0].known = 1; expect(knows(w.planets[0], home)).toBe(false);
    const text = words(panel(s, w, home)); expect(text).toContain('Not surveyed'); expect(text).not.toContain(LIFE.meadow.name);
  });
  it('lights nothing when it is chosen before it is surveyed', () => {
    const { s, w, home } = alive(); expect(lit(s, w, 0, home).size).toBeGreaterThan(0);
    w.planets[0].known = 1; expect(lit(s, w, 0, home).size).toBe(0);
  });
  it('leads to a lab spot that touches what we have, also when there is no Supply', () => {
    const { s, w, home } = alive(), p = w.planets[0]; s.res.supply = 0;
    press(panel(s, w, home).find(n => words(n) === 'Put a field lab beside it')!);
    expect(around(ui.land!.at).some(t => t === 0 || p.works.some(k => k.at === t))).toBe(true);
  });
  it('gives the reason in place of the lab button on a full planet', () => {
    const { s, w, home } = alive(); fill(w); const text = words(panel(s, w, home));
    expect(text).not.toContain('Put a field lab beside it'); expect(text).toContain(full(w.planets[0])!); expect(text).toContain('All 5 places here are taken.');
  });
  it('offers no lab when there is nothing left to find out', () => {
    const { s, w, home } = alive(); s.life.meadow = 100; const text = words(panel(s, w, home));
    expect(text).not.toContain('Put a field lab beside it'); expect(text).not.toContain('has to stand beside it');
  });
  it('says what it is, how far we understand it, and that a lab has to stand beside it', () => {
    const { s, w, home } = alive(), text = words(panel(s, w, home));
    expect(text).toContain(LIFE.meadow.name); expect(text).toContain(LIFE.meadow.text); expect(text).toContain('We know nothing about it yet.'); expect(text).toContain('has to stand beside it'); expect(text).not.toContain(LIFE.meadow.marvel);
  });
  it('asks for a survey while the ground beside it is unknown, and says no lab fits only when all of it is known', () => {
    const { s, w, home } = alive(), p = w.planets[0]; p.known = order(p).indexOf(home) + 1;
    p.works = around(home).filter(t => t && knows(p, t)).map(at => ({ at, id: 'garden' as const, left: 0 }));
    expect(around(home).some(t => !knows(p, t))).toBe(true); expect(around(home).filter(t => labSpots(s, w, 0).has(t))).toEqual([]);
    const text = words(panel(s, w, home)); expect(text).toContain('has to be surveyed first'); expect(text).not.toContain('No hexagon here can take one');
    p.known = TILES; p.works = around(home).map(at => ({ at, id: 'garden' as const, left: 0 }));
    expect(words(panel(s, w, home))).toContain('No hexagon here can take one');
  });
  it('never counts more life than is surveyed, and says when there is more', () => {
    const { s, w } = alive(), p = w.planets[0]; let hidden = 0;
    for (let n = 1; n <= TILES; n++) {
      p.known = n;
      for (const t of order(p).slice(1, n)) {
        const near = living(w, 0).filter(h => around(t).includes(h)), seen = near.filter(h => knows(p, h)).length;
        if (!labSpots(s, w, 0).has(t)) continue;
        ui.land!.pick = 'field_lab'; const text = words(panel(s, w, t)), places = seen === 1 ? 'one place' : `${seen} places`;
        if (seen < near.length) hidden++;
        expect(text).toContain(`A lab here touches life ${!seen ? 'on ground not surveyed yet' : seen < near.length ? `in ${places}, and more on ground not surveyed yet` : `in ${places}`}.`);
      }
    }
    expect(hidden).toBeGreaterThan(0);
  });
  it('puts a field lab on one of the lit hexagons, and it brings what the rules give', () => {
    const { s, w, home } = alive(), button = panel(s, w, home).find(n => words(n) === 'Put a field lab beside it')!;
    press(button); const at = ui.land!.at; expect(around(home)).toContain(at); expect(ui.land!.pick).toBe('field_lab');
    const spots = labSpots(s, w, 0); expect(spots.has(at)).toBe(true);
    for (let t = 0; t < TILES; t++) expect(spots.has(t)).toBe(workReply(s, w, 0, t, 'field_lab', true).ok);
    const list = panel(s, w, at); expect(words(list)).toContain(`touches life in ${spots.get(at) === 1 ? 'one place' : `${spots.get(at)} places`}`);
    press(next(list)); expect(w.planets[0].works.map(k => [k.at, k.id])).toEqual([[at, 'field_lab']]);
    skip(s, WEEK); expect(studyPace(s, 'meadow')).toBeGreaterThan(0);
    ui.land!.at = -1; expect(words(panel(s, w, home))).toContain(`Being studied: ${studyPace(s, 'meadow')} findings a week.`); expect(words(panel(s, w, home))).toContain('Our field lab stands beside it.');
    expect(words(panel(s, w, at))).toContain('Life next to it');
  });
  it('tells what is remarkable about it once it is understood, and when there is nothing left', () => {
    const { s, w, home } = alive();
    s.life.meadow = 25; expect(understanding(s, 'meadow')).toBe('Seen: 25 of 60 findings to understand it.');
    s.life.meadow = 100; const text = words(panel(s, w, home)); expect(text).toContain('Known.'); expect(text).toContain(LIFE.meadow.marvel);
  });
  it('asks a second time before anything is built on it, and says what it costs', () => {
    const { s, w, home } = alive(); ui.land!.pick = 'garden';
    let b = next(panel(s, w, home)); expect(words(b)).toBe('BuildSomething lives here. Building on it ends it, for good.');
    press(b); expect(w.planets[0].works).toEqual([]); b = next(panel(s, w, home)); expect(words(b)).toContain('Press again to build');
    choosePlot(home); choosePlot(home); expect(words(next(panel(s, w, home)))).not.toContain('Press again');
    press(next(panel(s, w, home))); press(next(panel(s, w, home))); expect(living(w, 0)).not.toContain(home);
    expect(words(panel(s, w, home))).toContain('gone for good'); run(s, { do: 'clear_work', world: w.i, planet: 0, at: home }); expect(words(panel(s, w, home))).toContain('gone for good'); expect(words(panel(s, w, home))).not.toContain(LIFE.meadow.name);
  });
  it('is something the planner tells of until it is studied', () => {
    const { s, w } = alive(); expect(unstudied(s, w, 0)).toBe(true);
    s.life.meadow = 3; expect(unstudied(s, w, 0)).toBe(false);
    s.life = {}; w.planets[0].spoiled = homes(w, 0); expect(unstudied(s, w, 0)).toBe(false);
  });
});

describe('what is recommended where something lives', () => {
  it('is a field lab while there is none, and never a building on a home while there is another place', () => {
    const { s, w, home } = alive(), list = ideas(s, w);
    expect(list[0].id).toBe('field_lab'); expect(list.every(i => !living(w, i.planet).includes(i.at))).toBe(true); expect(could(s, w, 0, [...labSpots(s, w, 0).keys()][0])[0].id).toBe('field_lab');
    expect(workReply(s, w, 0, home, 'garden').ok).toBe(true);
    lab(w, 1); expect(ideas(s, w).map(i => i.id)).not.toContain('field_lab');
  });
  it('does not make the first building at the first outpost a lab', () => {
    const { s, w } = alive(); s.flags.first_outpost = w.i + 1; s.flags.outpost_stands = s.week;
    expect(firstGround(s)!.id).not.toBe('field_lab');
  });
});

describe('the first time a team finds life', () => {
  it('is met by the adviser with what a field lab is for, until there is one', () => {
    const { s, w } = alive(); s.flags.veteran = 1; Object.assign(s.flags, { life_found: s.week, life_world: w.i, life_planet: 0 }); s.wall = 100; s.mandate = 60; s.cards = []; s.stats.trips = 3; s.week = 2; s.flags.life_found = 2;
    const a = advise(s); expect(a.rule).toBe(29); expect(a.text).toContain('field lab'); expect(a.text.split(/(?<=\.) /)).toHaveLength(1);
    expect(a.target).toMatchObject({ to: 'ground', world: w.i, planet: 0, work: 'field_lab' });
    lab(w, 1); expect(advise(s).rule).not.toBe(29);
  });
  it('is still said after weeks in which something more urgent spoke, and for one week after it was on screen', () => {
    const { s, w } = alive(); s.flags.veteran = 1; s.mandate = 60; s.cards = []; s.stats.trips = 3; s.week = 2; Object.assign(s.flags, { life_found: 2, life_world: w.i, life_planet: 0 });
    s.wall = 30; s.res.supply = 500; expect(advise(s).rule).toBe(1);
    s.week = 6; s.wall = 100; const say = (Strip({ s }) as unknown as Node), button = nodes(say).find(n => n.props.class === 'say')!;
    expect(advise(s).rule).toBe(29); expect(s.flags.met_life).toBeUndefined();
    (button as unknown as { ref: (el: object) => void }).ref({}); expect(s.flags.met_life).toBe(6);
    s.week = 7; expect(advise(s).rule).toBe(29); s.week = 8; expect(advise(s).rule).not.toBe(29);
  });
  it('is dropped when nothing lives there any more', () => {
    const { s, w } = alive(); s.flags.veteran = 1; s.wall = 100; s.mandate = 60; s.cards = []; s.stats.trips = 3; s.week = 2; Object.assign(s.flags, { life_found: 2, life_world: w.i, life_planet: 0 });
    expect(advise(s).rule).toBe(29); w.planets[0].spoiled = homes(w, 0); expect(advise(s).rule).not.toBe(29);
  });
  it('is remembered when a team first brings findings', () => {
    const s = newGame(5), w = s.worlds[s.flags.first_world];
    expect(run(s, { do: 'launch', world: w.i, planet: 0, team: s.crew.slice(0, 2).map(c => c.id), approach: 'standard', kits: [] }).ok).toBe(true);
    expect(s.flags).toMatchObject({ life_found: 1, life_world: w.i, life_planet: 0 });
  });
});

describe('where a kind of life could be studied', () => {
  const sign = (s: GameState, w: World): string => { for (const o of s.worlds) if (o !== w) for (const p of o.planets) if (p.biome === 'meadow') p.biome = 'salt'; return habitats(s, 'meadow'); };
  it('is a planet with an outpost and ground for a lab', () => {
    const { s, w } = alive(); expect(sign(s, w)).toBe(`A lab could go up on ${w.planets[0].name}.`);
  });
  it('is not proposed again where a lab stands', () => {
    const { s, w } = alive(); lab(w, 1); expect(sign(s, w)).toBe(`A field lab already stands on ${w.planets[0].name}.`);
  });
  it('asks for an outpost where there is none', () => {
    const { s, w } = alive(); w.station = 0; expect(sign(s, w)).toBe(`${w.planets[0].name} would need an outpost first.`);
  });
  it('says that all places are taken on a full planet', () => {
    const { s, w } = alive(); fill(w); expect(sign(s, w)).toBe(`All places on ${w.planets[0].name} are taken.`);
  });
  it('is not a planet where no hexagon can take a lab', () => {
    const { s, w } = alive(); w.planets[0].known = 1; expect(sign(s, w)).toBe(`No hexagon on ${w.planets[0].name} can take a lab yet.`);
  });
});

describe('a project that findings keep shut', () => {
  it('names what is missing', () => {
    const { s } = outposts(); expect(findingsBrief(s, 'cold_sleep')).toBe('lacks 2 kinds'); expect(findingsBrief(s, 'field_surgery')).toBe('lacks 3 kinds'); expect(findingsBrief(s, 'field_biology')).toBe('lacks 1 kind');
    s.life = { meadow: 60, rime: 60 }; expect(findingsBrief(s, 'cold_sleep')).toBe('');
  });
});

describe('with Revival Reflex', () => {
  const out = () => {
    const s = newGame(5, 'standard', true), w = s.worlds[s.flags.first_world]; s.study.done.push('second_wind');
    expect(run(s, { do: 'launch', world: w.i, planet: 0, team: s.crew.slice(0, 2).map(c => c.id), approach: 'standard', kits: [] }).ok).toBe(true);
    return { s, c: s.crew[0] };
  };
  it('does not say that somebody goes down when they will get up', () => {
    const { s, c } = out(), harm = { lead: 9, other: 0, down: false };
    expect(harmText(harm, c, rallies(s, c))).toBe(`${c.short} falls, and gets up again`);
    wound(s, c, 9); expect(harmText(harm, c, rallies(s, c))).toBe(`${c.short} goes down`);
  });
  it('tells the picture of a battle that such a hit is a fall and getting up', () => {
    const { s, c } = out(), f = s.field!; f.step = 'clash'; f.clash = newClash(s, 'bailiffs', { danger: 1 }); expect(run(s, { do: 'lead' }).ok).toBe(true);
    const b = f.clash.battle!, them = b.who.find(p => p.side === 'theirs')!, me = b.who.find(p => p.id === c.id)!;
    let shot; for (let n = 0; n < 50 && !shot; n++) { me.suit = 0; c.hp = 1; delete f.rallied; const e = theirShot(s, them, me, 100)[0]; if (f.rallied) shot = e; }
    expect(shot).toMatchObject({ e: 'shot', hurt: 0, rally: true }); expect(c.hp).toBe(1); expect(me.out).toBeUndefined();
  });
});

describe('a world that has gone silent', () => {
  it('names no life, offers no lab and no work, and says what happened', () => {
    const { s, w, home } = alive(); w.silent = true;
    const list = panel(s, w, home), text = words(list);
    expect(text).not.toContain(LIFE.meadow.name); expect(text).not.toContain('field lab'); expect(text).toContain('Nothing has been heard of it');
    expect(list.filter(n => (n.type as { name?: string }).name === 'WorkRow' || n.props.choice)).toEqual([]);
    expect(labSpots(s, w, 0).size).toBe(0); expect(lit(s, w, 0, home).size).toBe(0);
  });
  it('takes the name and the plants off the hexagon of a surveyed home', () => {
    const { s, w, home } = alive(), tag = (): Node => ((PlotTags({ w, planet: 0, spots: new Map() }) as unknown as Node).props.children as Node[])[home];
    const grown = () => groundOf(s, placeOf(w, 0)).plots.filter(p => p.alive);
    const shown = () => String(tag().props.class).split(' ').includes('life');
    expect(words(tag())).toContain(LIFE.meadow.name); expect(shown()).toBe(true); expect(grown().length).toBeGreaterThan(0);
    w.silent = true;
    expect(words(tag())).not.toContain(LIFE.meadow.name); expect(words(tag())).not.toContain('alive'); expect(shown()).toBe(false); expect(grown()).toEqual([]);
  });
});

describe('the picture of a chosen hexagon', () => {
  it('is asked for again on every choice, also of the hexagon that is chosen already', () => {
    const { home } = alive();
    choosePlot(home, 'garden'); const first = ui.land!.choice!; choosePlot(home, 'garden');
    expect(ui.land!.at).toBe(home); expect(ui.land!.choice).toBeGreaterThan(first);
  });
  it('is made again when the panel changes its size, until the choice is gone', () => {
    let resized = () => {}; const seen: unknown[] = [], stop = vi.fn(), moved = vi.fn(), panel = {} as Element;
    vi.stubGlobal('ResizeObserver', class { constructor(f: () => void) { resized = f; } observe(el: unknown) { seen.push(el); } disconnect = stop; });
    const done = onResize(panel, moved); expect(seen).toEqual([panel]);
    resized(); resized(); expect(moved).toHaveBeenCalledTimes(2);
    done(); expect(stop).toHaveBeenCalled(); vi.unstubAllGlobals();
  });
});

describe('what the recommendation rests on', () => {
  it('changes when that kind of life is known', () => {
    const { s, w } = alive(), before = ground(s, w); s.life.meadow = 100;
    expect(ground(s, w)).not.toBe(before);
  });
});

describe('the price on the row of a branch', () => {
  it('is what its projects cost, in all five branches', () => {
    for (const b of Object.keys(BRANCHES) as (keyof typeof BRANCHES)[]) {
      const shown = nodes(Prices({ branch: b })).find(n => (n.type as { name?: string }).name === 'ResTag')!.props.n;
      const costs = [...new Set(topicIds.filter(t => TOPICS[t].branch === b).map(topicCost))].sort((x, y) => x - y);
      expect(String(shown).split(' \u00b7 ').map(Number), b).toEqual(costs);
    }
    expect(nodes(Prices({ branch: 'life' })).find(n => n.props.res === 'insight')!.props.n).toBe(BAL.life.study.join(' \u00b7 '));
  });
});
