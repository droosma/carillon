// The clock: what it moves, what stops it, and what happens while nobody is there.
import { describe, expect, it } from 'vitest';
import { BAL } from '../src/content/balance.ts';
import { EPISODES } from '../src/content/index.ts';
import { TOPICS } from '../src/content/topics.ts';
import { front, newGame, run, upgrade, VERSION } from '../src/core/game.ts';
import { signals } from '../src/core/address.ts';
import { advise, reachable, running } from '../src/core/adviser.ts';
import type { TopicDef } from '../src/core/defs.ts';
import { apply } from '../src/core/fx.ts';
import { tripTime } from '../src/core/field.ts';
import { coming, nextStop } from '../src/core/labour.ts';
import { survey } from '../src/core/map.ts';
import { clock, dateOf, dayOf, now, span, WEEK, weeks } from '../src/core/time.ts';
import { topicIds, topicOpen } from '../src/core/station.ts';
import { lastLit } from '../src/core/story.ts';
import { chargeTime, incomeOf, nextWindow, raidOdds, windowsMost } from '../src/core/week.ts';
import type { GameState, News } from '../src/core/types.ts';
import { play } from '../tools/bot.ts';
import { skip, skipWeek } from './helpers.ts';
import { asWeeks } from './old-saves.ts';

const copy = <T>(t: T): T => JSON.parse(JSON.stringify(t));
const heard = (seed = 6): GameState => { const s = newGame(seed); survey(s, s.worlds[s.flags.first_world], 0, 0); return s; };
const pass = (s: GameState, seconds: number) => run(s, { do: 'pass', seconds });

describe('time', () => {
  it('is written the way people read a clock', () => { expect([0, 5, 60, 125, 3725].map(clock)).toEqual(['0:00', '0:05', '1:00', '2:05', '1:02:05']); expect([1, 40, 60, 150, 300, 3600, 4800].map(span)).toEqual(['1 second', '40 seconds', '1 minute', '2 min 30 s', '5 minutes', '1 hour', '1 h 20 min']); });
  it('knows the day', () => { expect(dayOf(0).name).toBe('Monday'); expect(dayOf(WEEK - 0.01).name).toBe('Sunday'); expect(dateOf(WEEK * 3 + 1)).toEqual({ week: 4, day: 'Monday' }); });
  it('turns a week after two and a half minutes', () => { const s = newGame(3), from = s.second; skip(s, WEEK - from - 1); expect(s.week).toBe(1); skip(s, 1); expect([s.week, s.second]).toEqual([2, 0]); });
});

describe('the clock', () => {
  it('gives the same game however it is cut into pieces', () => {
    const a = heard(12), b = copy(a); for (const s of [a, b]) { run(s, { do: 'study', topic: 'ropework' }); run(s, { do: 'compute', world: signals(s)[0].i }); }
    const go = (s: GameState, step: number): void => { let left = 900; while (left > 0) { if (front(s)) s.queue = []; left -= pass(s, Math.min(step, left)).passed!; } }; go(a, 1); go(b, 37); expect(b).toEqual(a);
  });
  it('pays out exactly a week of income in a week', () => {
    const s = newGame(4), had = s.res.supply, want = incomeOf(s, 'supply'); s.mandate = 60; let seen = had, ups = 0; for (let i = 0; i < WEEK; i++) { skip(s, 1, g => { g.mandate = 60; g.cards = []; }); if (s.res.supply !== seen) { expect(s.res.supply).toBe(seen + 1); seen = s.res.supply; ups++; } } expect(ups).toBe(want);
  });
  it('stands still while a team is out, while somebody waits for an answer, and in a fight', () => {
    const s = newGame(9), w = s.worlds[s.flags.first_world]; expect(run(s, { do: 'launch', world: w.i, team: s.crew.slice(0, 3).map(c => c.id), approach: 'quiet', kits: [] }).ok).toBe(true); const before = JSON.stringify(s); expect(pass(s, 10).ok).toBe(false); expect(JSON.stringify(s)).toBe(before);
    const t = newGame(9); t.queue.push({ type: 'season', n: 2 }); expect(pass(t, 10).ok).toBe(false); run(t, { do: 'proceed' }); expect(pass(t, 10).passed).toBe(10);
  });
  it('charges a mission by what happened out there, not by how long we thought about it', () => {
    expect([tripTime('quiet'), tripTime('standard'), tripTime('bold')]).toEqual([20, 40, 60]); const s = play(5, 'steady', 'standard', {}, 3); s.queue = []; s.field = null; s.owed = 0; s.openings = 1; s.res.supply = 99; for (const c of s.crew) if (c.state !== 'dead') { c.state = 'ready'; c.left = 0; c.strain = 0; c.hp = c.maxHp; }
    s.field = null; const from = now(s); s.owed = 40; s.cards = []; while (s.owed > 0) { s.queue = []; pass(s, s.owed); } expect(now(s) - from).toBe(40); expect(s.owed).toBe(0);
  });
  it('stops at the moment something is finished', () => { const s = newGame(2); s.res.supply = 90; expect(run(s, { do: 'build', slot: 0, room: 'lab' }).ok).toBe(true); expect(s.rooms[0]!.left).toBe(weeks(2)); let lines: News[] = []; for (let i = 0; i < 40 && s.rooms[0]!.left; i++) { s.queue = []; lines = pass(s, 999).lines as News[]; } expect(s.rooms[0]!.left).toBe(0); expect(lines.at(-1)!.call).toBe(true); expect(lines.some(l => /Research lab: operational/.test(l.text))).toBe(true); });
  it('takes no answer to stand for forever: a message runs out by itself', () => { const s = newGame(7); s.week = 5; s.cards.push({ id: 1, scene: 'hom_pot', world: 0, planet: 0, until: now(s) + 30 }); s.nextCard = 2; const news = skip(s, 31); expect(s.cards.some(c => c.id === 1)).toBe(false); expect(news.some(l => l.call && /wants an answer/.test(l.text))).toBe(true); });
});

describe('the gate', () => {
  it('charges by itself, holds one window in reserve, and then waits', () => { const s = newGame(8); expect(s.openings).toBe(1); s.openings = 0; expect(nextWindow(s)).toBe(BAL.openings.charge); skip(s, BAL.openings.charge - 1); expect(s.openings).toBe(0); expect(skip(s, 1).some(l => l.call && l.kind === 'opening')).toBe(true); expect(s.openings).toBe(1); skip(s, BAL.openings.charge * 3); expect(s.openings).toBe(windowsMost(s)); expect(s.openings).toBe(2); expect(nextWindow(s)).toBe(Infinity); });
  it('charges twice as fast with a second control room, and not at all while it rests', () => { const s = newGame(8); s.rooms[0] = { id: 'console', left: 0, broken: 0 }; expect(chargeTime(s)).toBe(BAL.openings.charge / 2); s.lasting.gate_resting = 0; skip(s, 5); expect(s.openings).toBe(0); expect(chargeTime(s)).toBe(Infinity); });
});

describe('while nobody is there', () => {
  const busy = (): GameState => { const s = heard(14); s.res.supply = 90; run(s, { do: 'study', topic: 'ropework' }); for (const w of signals(s).slice(0, 2)) run(s, { do: 'compute', world: w.i }); run(s, { do: 'build', slot: 1, room: 'lab' }); s.crew[0].hp = 1; s.crew[0].state = 'hurt'; s.crew[0].left = 600; s.openings = 0; s.echo = 90; s.week = 12; s.alone = 1800; return s; };
  it('finishes the work that was under way, and nothing else', () => {
    const s = busy(), was = copy(s), r = run(s, { do: 'away', seconds: 8 * 3600 }); expect(r.ok).toBe(true); expect(s.study.done).toContain('ropework'); expect(s.study.current).toBeNull(); expect(s.computer.list).toEqual([]); expect(s.rooms[1]!.left).toBe(0); expect(s.crew[0].state).toBe('ready'); expect(s.crew[0].hp).toBe(s.crew[0].maxHp); expect(s.openings, 'the gate does not charge by itself').toBe(0);
    for (const k of ['week', 'second', 'mandate', 'echo', 'wall', 'rng', 'season', 'raidRest', 'hush'] as const) expect(s[k], k).toBe(was[k]); expect(s.res.supply).toBe(was.res.supply); expect(s.res.influence).toBe(was.res.influence); expect(s.cards).toEqual(was.cards); expect(s.queue).toEqual([]); expect(raidOdds(s)).toBeGreaterThan(0);
    expect((r.lines as News[]).map(l => l.text).join()).toMatch(/Project complete: Hostile Terrain/); expect((r.lines as News[]).some(l => l.call)).toBe(false);
  });
  it('gives no more for a week away than for the time the work needed', () => { const a = busy(), b = busy(); run(a, { do: 'away', seconds: 4 * 3600 }); run(b, { do: 'away', seconds: 7 * 24 * 3600 }); expect(b).toEqual(a); const again = run(a, { do: 'away', seconds: 3600 }); expect(again.passed).toBe(0); expect(a).toEqual(b); });
  it('works at the same speed as when we are watching', () => { const s = busy(), t = copy(s); run(s, { do: 'away', seconds: 100 }); t.echo = 0; skip(t, 100, g => { g.cards = []; }); expect(s.study.points.ropework).toBeCloseTo(t.study.points.ropework!, 6); expect(s.rooms[1]!.left).toBe(t.rooms[1]!.left); });
  it('can only work ahead for as long as we have worked with it', () => {
    const s = busy(); s.alone = 100; const r = run(s, { do: 'away', seconds: 5000 }); expect(r.passed).toBe(100); expect(s.alone).toBe(0); expect(run(s, { do: 'away', seconds: 5000 }).passed).toBe(0); const had = s.study.points.ropework!; skip(s, 60, g => { g.cards = []; g.echo = 0; }); expect(s.alone).toBe(60 * BAL.clock.alone.gain); expect(run(s, { do: 'away', seconds: 5000 }).passed).toBe(60 * BAL.clock.alone.gain); expect(s.study.points.ropework!).toBeGreaterThan(had);
    const t = newGame(2); skip(t, 4000, g => { g.cards = []; g.echo = 0; g.mandate = 80; }); expect(t.alone).toBe(BAL.clock.alone.most);
  });
  it('does nothing when there is nothing to do', () => { const s = newGame(1); s.openings = 2; const was = copy(s); expect(run(s, { do: 'away', seconds: 99999 }).passed).toBe(0); expect(s).toEqual(was); });
});

describe('older saves', () => {
  it('are turned from weeks into seconds, and play on', () => {
    for (const seed of [3, 11, 19]) {
      const s = play(seed, 'steady', 'standard', {}, 16); s.field = null; s.raid = null; s.queue = []; s.owed = 0; for (const c of s.crew) if (c.state === 'away' && !c.left) c.state = 'ready';
      const old = asWeeks(s); old.cards = [{ id: 900, scene: 'hom_pot', world: 0, planet: 0, until: s.week }]; (old as unknown as { later: unknown[] }).later = [{ scene: 'hom_hour', week: s.week + 3, world: 0, planet: 0 }]; old.lasting = { truce: s.week + 2 }; old.threads = [];
      expect(upgrade(old)).toBe(true); expect(old.version).toBe(VERSION); expect(JSON.stringify(old)).not.toMatch(/"weeks":/); expect(old.cards[0].until - now(old)).toBe(WEEK); expect(old.later[0].at - now(old)).toBe(3 * WEEK); expect(old.lasting.truce! - now(old)).toBe(3 * WEEK);
      for (const c of old.crew) expect(Number.isInteger(c.left), c.id).toBe(true); for (let i = 0; i < 3; i++) skipWeek(old); expect(old.week).toBeGreaterThan(s.week + 1);
    }
  });
});

describe('what cannot be missed', () => {
  it('warns before somebody runs out of air, and stops the rush when it happens', () => {
    const s = newGame(5), w = s.worlds[s.flags.first_world], c = s.crew[4]; c.state = 'missing'; w.rescue = { crew: [c.id], left: 100, on: 0 }; const news = skip(s, 100); const warn = news.find(l => /The air on/.test(l.text))!; expect(warn.call).toBe(true); expect(warn.to).toEqual({ to: 'world', world: w.i, planet: 0 }); expect(news.find(l => /was never found/.test(l.text))!.call).toBe(true); expect(c.state).toBe('dead');
  });
  it('says when one of our outposts falls silent, and stays calm about places we never saw', () => {
    const s = newGame(12); s.season = 3; s.week = 31; s.flags.hush_since = 30; const last = [...s.worlds].filter(w => w.kind === 'world' && !w.coda && !w.owner && !w.minor && w.ring === 4); for (const w of last) { w.know = 3; w.station = 1; } const news = skip(s, 1500, g => { g.cards = []; g.echo = 0; g.mandate = 90; }), ours = news.filter(l => /our outpost with it/.test(l.text)); expect(ours.length).toBeGreaterThan(0); expect(ours.every(l => l.call)).toBe(true); expect(news.filter(l => l.kind === 'hush' && !/outpost/.test(l.text)).every(l => !l.call)).toBe(true);
  });
});

describe('what a reviewer found', () => {
  it('announces a question that needs a team, and a message that was set for later', () => {
    const e = EPISODES.find(k => typeof k.place === 'object' && 'ring' in k.place && !k.personal && !k.finale)!, s = newGame(4); s.done.push(...EPISODES.filter(k => k !== e).map(k => k.id)); s.week = e.by; if (e.after) s.flags[`done_${e.after[0]}`] = 1; s.later.push({ scene: 'hom_pot', at: now(s) + 40, world: 0, planet: 0 }); const news = skipWeek(s), q = news.find(l => /needs a team/.test(l.text))!;
    expect(q.call).toBe(true); expect(q.text).toContain(e.title); expect(q.to).toMatchObject({ to: 'world', world: s.threads[0].world }); expect(news.some(l => l.call && l.text.startsWith('A message'))).toBe(true);
  });
  it('does not let anybody sleep through an attack', () => { const s = play(7, 'eager', 'standard', {}, 14); s.field = null; s.queue = [{ type: 'raid' }]; s.raid = { foe: 'bailiffs', strength: 0, resolve: 0, defenders: [], step: 'muster', won: false, clash: null, lines: [], flooded: false, scene: false }; s.crew[0].state = 'hurt'; s.crew[0].hp = 1; s.crew[0].left = 30; const was = copy(s); expect(run(s, { do: 'away', seconds: 5000 }).passed).toBe(0); expect(s).toEqual(was); });
  it('puts somebody who was hurt at the base to bed, and gets them out again', () => { const s = newGame(5), c = s.crew[1]; apply(s, [['wound', c.id as 'maud', 1]], { team: s.crew }); for (let i = 0; i < 9 && c.hp === c.maxHp; i++) apply(s, [['wound', c.id as 'maud', 1]], { team: s.crew }); expect(c.hp).toBeLessThan(c.maxHp); skip(s, 1); expect(c.state).toBe('hurt'); skip(s, 900, g => { g.cards = []; }); expect(c.state).toBe('ready'); expect(c.hp).toBe(c.maxHp); });
  it('weighs a promise of quiet on Mondays, not at the loudest moment', () => { const s = newGame(6); s.week = 9; s.powers.stillwright.met = true; s.echo = 28; apply(s, [['lasting', 'promise', 5]], { team: [] }); s.flags.promise_echo = 30; s.echo = 32; skip(s, WEEK - s.second - 1, g => { g.cards = []; }); expect(s.choices.quiet).toBeUndefined(); skip(s, 2); expect(s.echo).toBeLessThanOrEqual(30); expect(s.lasting.promise).toBeDefined(); s.echo = 60; skipWeek(s, g => { g.cards = []; }); expect(s.choices.quiet).toBe('broken'); });
  it('speaks in whole numbers, and never says that nothing waits while a message does', () => {
    const s = heard(6), w = signals(s)[0]; s.stats.trips = 2; s.week = 5; run(s, { do: 'compute', world: w.i }); skip(s, 47, g => { g.cards = []; }); run(s, { do: 'compute', world: w.i }); expect(advise(s).text).not.toMatch(/\d\.\d{3}/);
    const t = newGame(8); t.week = 6; t.stats.trips = 4; t.openings = 0; t.res.supply = 30; t.computer.list = [99]; t.study.current = 'ropework'; t.cards.push({ id: 5, scene: 'hom_pot', world: 0, planet: 0, until: now(t) + 80 }); const a = advise(t, Object.fromEntries(Array.from({ length: 24 }, (_, i) => [i, 6]))); expect(a.text).not.toMatch(/Nothing (else|here) needs you/);
  });
  it('does not play a week twice when an old game was saved during a night attack', () => { const s = play(5, 'steady', 'standard', {}, 12); s.field = null; s.raid = null; s.queue = []; s.owed = 0; const old = asWeeks(s) as unknown as { phase: string }; old.phase = 'night'; const g = old as unknown as GameState; expect(upgrade(g)).toBe(true); expect(g.second).toBe(WEEK - 1); });
  it('is the same game at every speed, in the third season too', () => { const a = play(12, 'steady', 'standard', {}, 31); a.field = null; a.raid = null; a.queue = []; a.owed = 0; a.ending = null; const b = copy(a), go = (s: GameState, step: number): void => { let left = 1200; while (left > 0 && !s.ending) { s.queue = []; s.raid = null; left -= pass(s, Math.min(step, left)).passed ?? left; } }; go(a, 1); go(b, 12); expect(b).toEqual(a); });
});

describe('what a player ran into', () => {
  const calm = (g: GameState): void => { g.cards = []; g.queue = []; g.raid = null; g.threads = []; g.later = []; };
  it('is not told to calculate addresses while there are plenty of places to go', () => {
    const s = play(9, 'steady', 'standard', {}, 16); s.field = null; s.raid = null; s.queue = []; s.computer.list = []; for (const w of s.worlds) if (w.kind === 'world' && !w.coda && w.know < 2) w.know = 1;
    expect(reachable(s).length).toBeGreaterThanOrEqual(5); expect(running(s)).toBe(false); expect(advise(s).rule).not.toBe(23); for (const w of s.worlds) if (w.know >= 2 && w.kind === 'world') for (const k of w.planets) k.left = 0; expect(running(s)).toBe(reachable(s).length < 5);
  });
  it('hears that the Silence is at the door, and how many systems are left', () => {
    const s = play(12, 'steady', 'standard', {}, 31); s.field = null; s.ending = null; s.owed = 0; calm(s); s.season = 3; s.flags.hush_since = s.week - 9; for (const w of s.worlds) if (w.kind === 'world' && !w.coda) w.silent = w.ring > 1; const near = lastLit(s).length; expect(near).toBeGreaterThan(1);
    const news: News[] = []; for (let i = 0; i < 400 && lastLit(s).length === near; i++) { calm(s); s.mandate = 60; s.wall = 100; news.push(...((pass(s, 5).lines ?? []) as News[])); } const line = news.find(l => /next to us still lit/.test(l.text))!; expect(line.call).toBe(true); expect(line.text).toMatch(near === 2 ? /^One system/ : new RegExp(`^${near - 1} systems`));
    calm(s); while (lastLit(s).length > 3) lastLit(s)[0].silent = true; s.wall = 100; s.mandate = 60; for (const w of s.worlds) w.rescue = null; const a = advise(s); expect(a.rule).toBe(7); expect(a.target).toEqual({ to: 'endings' });
  });
  it('is stopped when the patience of the Council runs out', () => { const s = newGame(3); s.week = 20; s.season = 2; s.mandate = 26; s.flags.veteran = 1; const news: News[] = []; for (let i = 0; i < 300 && s.mandate > 24; i++) { calm(s); news.push(...((pass(s, 5).lines ?? []) as News[])); } expect(news.some(l => l.call && /Mandate is down to 25/.test(l.text))).toBe(true); });
  it('is not asked to choose a project when there is none', () => { const s = newGame(4); s.week = 20; s.season = 2; s.flags.veteran = 1; s.study.current = null; for (const id of topicIds) if ((TOPICS[id] as TopicDef).tier < 4) s.study.done.push(id); expect(topicIds.some(t => topicOpen(s, t))).toBe(false); expect(advise(s).rule).not.toBe(10); });
  it('only skips to things worth stopping for', () => { const s = newGame(4); s.week = 6; s.stats.trips = 3; s.openings = 9; const c = s.crew[0]; c.state = 'hurt'; c.hp = 1; c.left = 40; run(s, { do: 'build', slot: 0, room: 'lab' }); expect(coming(s)[0].text).toContain(c.short); expect(nextStop(s)!.kind).toBe('room'); });
  it('is promised a quiet mission only when it stays under the mark', () => { const s = newGame(8); s.week = 7; s.flags.veteran = 1; s.study.current = 'ropework'; s.openings = 1; for (const [echo, rule] of [[17, true], [19, false]] as const) { s.echo = echo; expect(advise(s).rule === 8).toBe(rule); } });
});
