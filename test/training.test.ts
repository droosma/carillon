import { describe, expect, it } from 'vitest';
import { BAL } from '../src/content/balance.ts';
import { advise } from '../src/core/adviser.ts';
import { autoChance } from '../src/core/battle/auto.ts';
import { tacticViews, fight, newClash } from '../src/core/clash.ts';
import { bondKey, rollBand, odds } from '../src/core/checks.ts';
import { newGame, run, upgrade, VERSION } from '../src/core/game.ts';
import { coming, underWay } from '../src/core/labour.ts';
import { byId, here } from '../src/core/people.ts';
import { sum } from '../src/core/mods.ts';
import { trainingTime, trainPlaces, trainReply, trainSecond } from '../src/core/training.ts';
import { launchReply, targets } from '../src/core/field.ts';
import { startRaid } from '../src/core/week.ts';
import { WEEK, weeks } from '../src/core/time.ts';
import type { Course, GameState, Room } from '../src/core/types.ts';
import { skip } from './helpers.ts';

const room = (id: Room['id']): Room => ({ id, left: 0, broken: 0 });
const HALL = 0, NEXT = 1;
function base(quarters = false): GameState {
  const s = newGame(11); s.rooms[HALL] = room('drill'); if (quarters) s.rooms[NEXT] = room('quarters'); return s;
}
const who = (s: GameState, id: string) => byId(s, id)!;
const train = (s: GameState, id: string, course: Course) => run(s, { do: 'train', who: id, course });
const force: Course = { kind: 'skill', skill: 'force' };
const wait = (s: GameState, seconds: number) => skip(s, seconds, g => { g.cards = []; g.threads = []; g.later = []; });

describe('a skill of their own', () => {
  it('takes two weeks and adds one', () => {
    const s = base(), p = who(s, 'idris'), had = p.skill.force; expect(train(s, 'idris', force).ok).toBe(true); expect(p.state).toBe('training'); expect(trainingTime(s, p)).toBe(weeks(2));
    wait(s, weeks(2) - 1); expect(p.skill.force).toBe(had); wait(s, 1); expect(p.skill.force).toBe(had + 1); expect(p.state).toBe('ready'); expect(p.courses).toBe(1); expect(p.training).toBeUndefined();
  });
  it('makes the next course of the same person a week longer', () => {
    const s = base(); train(s, 'idris', force); wait(s, weeks(2)); train(s, 'idris', force); expect(trainingTime(s, who(s, 'idris'))).toBe(weeks(3));
  });
  it('stops one below the highest a skill can be', () => {
    const s = base(), p = who(s, 'idris'); p.skill.force = BAL.training.skillMost - 1; train(s, 'idris', force); wait(s, weeks(2)); expect(p.skill.force).toBe(BAL.training.skillMost); expect(train(s, 'idris', force).ok).toBe(false);
  });
  it('adds nothing when the skill reached that by another way during the course', () => {
    const s = base(), p = who(s, 'idris'); p.skill.force = BAL.training.skillMost - 1; train(s, 'idris', force); p.skill.force = BAL.training.skillMost; wait(s, weeks(2)); expect(p.skill.force).toBe(BAL.training.skillMost); expect(p.courses).toBe(1);
  });
});

describe('a second trade', () => {
  const medic: Course = { kind: 'trade', role: 'medic' };
  const learned = () => { const s = base(); train(s, 'idris', medic); wait(s, weeks(3)); return s; };
  it('takes three weeks, once for each person, and never their own', () => {
    const s = base(); expect(train(s, 'idris', { kind: 'trade', role: 'vanguard' }).ok).toBe(false); train(s, 'idris', medic); expect(trainingTime(s, who(s, 'idris'))).toBe(weeks(3));
    wait(s, weeks(3)); expect(who(s, 'idris').trade).toBe('medic'); expect(train(s, 'idris', { kind: 'trade', role: 'wright' }).ok).toBe(false);
  });
  it('lets them do the thing of that role once a mission, for Strain', () => {
    const s = learned(), p = who(s, 'idris'); p.hp = 2; s.raid = null; startRaid(s, 'bailiffs'); const clash = newClash(s, 'bailiffs', { danger: 1, raid: true });
    const patch = () => tacticViews(s, clash, { team: [p] }).find(t => t.id === 'patch');
    expect(patch()?.open).toBe(true); const strained = p.strain; expect(fight(s, clash, 'patch', { team: [p] }, { team: [p] }).ok).toBe(true); expect(p.strain).toBe(strained + BAL.training.price); expect(patch()).toBeUndefined();
  });
  it('is not used up by asking what auto resolve would do', () => {
    const s = learned(), p = who(s, 'idris'); who(s, 'amadou').state = 'away'; p.hp = 1; s.res.supply = 60; const place = s.worlds.flatMap(w => targets(s, w))[0];
    expect(run(s, { do: 'launch', world: place.i, planet: place.planet, team: ['idris'], approach: 'quiet', kits: [] }).ok).toBe(true); s.queue = []; s.field!.step = 'clash'; s.field!.clash = newClash(s, 'bailiffs', { danger: 1 });
    const before = structuredClone(s); autoChance(s); expect(s).toEqual(before);
  });
  it('says so when a trade adds nothing on the ground', () => {
    const s = base(), reply = (role: 'pathfinder' | 'medic') => trainReply(s, 'idris', { kind: 'trade', role });
    expect(reply('pathfinder')).toEqual({ ok: true, note: 'On the ground round a gate this trade adds nothing. It counts in a quick fight.' }); expect(reply('medic')).toEqual({ ok: true });
  });
  it('leaves the lead to somebody whose own trade it is', () => {
    const s = learned(), p = who(s, 'idris'), doctor = who(s, 'amadou'); p.skill.lore = 9; doctor.hp = 2; const clash = newClash(s, 'bailiffs', { danger: 1 });
    expect(tacticViews(s, clash, { team: [p, doctor] }).find(t => t.id === 'patch')!.odds.lead.id).toBe('amadou');
  });
});

describe('two people together', () => {
  const pair: Course = { kind: 'together', with: 'pilar' };
  it('needs both places of a hall beside the Crew quarters', () => {
    const s = base(); expect(trainPlaces(s)).toBe(1); expect(trainReply(s, 'idris', pair).ok).toBe(false);
    s.rooms[NEXT] = room('quarters'); expect(trainPlaces(s)).toBe(2); expect(trainReply(s, 'idris', pair).ok).toBe(true);
  });
  it('takes a week and grows their bond as two missions do', () => {
    const s = base(true); train(s, 'idris', pair); expect(who(s, 'pilar').state).toBe('training'); wait(s, weeks(1));
    expect(s.bonds[bondKey('idris', 'pilar')]).toBe(2); expect([who(s, 'idris').state, who(s, 'pilar').state]).toEqual(['ready', 'ready']); expect(who(s, 'pilar').courses).toBe(1);
  });
  it('is called off for both', () => {
    const s = base(true); train(s, 'idris', pair); run(s, { do: 'recall', who: 'pilar' }); expect([who(s, 'idris').state, who(s, 'pilar').state]).toEqual(['ready', 'ready']); expect(s.bonds[bondKey('idris', 'pilar')]).toBeUndefined();
  });
});

describe('while somebody trains', () => {
  const told = (s: GameState) => { const all: string[] = []; trainSecond(s, text => all.push(text)); return all; };
  it('is told when a course breaks off by itself, for one or for two', () => {
    const s = base(); train(s, 'idris', force); who(s, 'idris').hp = 1; expect(told(s)).toEqual(['Idris had to stop training']); expect(told(s)).toEqual([]);
    const t = base(true); train(t, 'idris', { kind: 'together', with: 'pilar' }); who(t, 'pilar').hp = 1; expect(told(t)).toEqual(['Idris and Pilar had to stop training']);
  });
  it('is missed on a mission', () => {
    const s = base(), p = who(s, 'idris'), place = s.worlds.flatMap(w => targets(s, w))[0]; expect(launchReply(s, place, [p], []).ok).toBe(true); train(s, 'idris', force); expect(launchReply(s, place, [p], [])).toEqual({ ok: false, why: 'Idris is not ready.' });
  });
  it('takes one person at a time', () => { const s = base(); train(s, 'idris', force); expect(train(s, 'pilar', force).ok).toBe(false); });
  it('can be called back, and what was learned counts for its part', () => {
    const s = base(), p = who(s, 'idris'), had = p.skill.force; train(s, 'idris', force); wait(s, weeks(1)); expect(run(s, { do: 'recall', who: 'idris' }).ok).toBe(true); expect(p.state).toBe('ready'); expect(p.skill.force).toBe(had); expect(p.courses).toBeUndefined();
    train(s, 'idris', force); expect(trainingTime(s, p)).toBe(weeks(1));
  });
  it('waits while the hall is damaged, and breaks off when it is taken down', () => {
    const s = base(), p = who(s, 'idris'); train(s, 'idris', force); s.rooms[HALL]!.broken = weeks(1); wait(s, weeks(1) - 1); expect(p.training!.left).toBe(weeks(2)); expect(trainingTime(s, p)).toBe(Infinity);
    wait(s, weeks(1)); expect(p.training!.left).toBeLessThan(weeks(2)); run(s, { do: 'clear_room', slot: HALL }); wait(s, 1); expect(p.state).toBe('ready'); expect(p.training).toBeUndefined(); expect(p.learnt!['skill:force']).toBeGreaterThan(0);
  });
  it('breaks off when they are wounded at home, and they go to bed', () => {
    const s = base(), p = who(s, 'idris'); train(s, 'idris', force); p.hp = 1; wait(s, 1); expect(p.state).toBe('hurt'); expect(p.training).toBeUndefined();
  });
  it('goes on in a game that was saved and loaded, and while nobody is at the controls', () => {
    const a = base(); train(a, 'idris', force); wait(a, 40); const b = JSON.parse(JSON.stringify(a)) as GameState; wait(a, 100); wait(b, 100); expect(b).toEqual(a);
    b.alone = 3600; expect(underWay(b)).toBe(true); run(b, { do: 'away', seconds: 3600 }); expect(who(b, 'idris').courses).toBe(1); expect(who(b, 'idris').state).toBe('ready');
  });
  it('is told about, and can be taken back', () => {
    const s = base(); train(s, 'idris', force); expect(coming(s).find(c => c.text === 'Idris has finished training')?.seconds).toBe(weeks(2));
  });
});

describe('a teacher', () => {
  const taught = () => { const s = base(); who(s, 'maud').level = BAL.training.teacher.level; train(s, 'idris', force); return s; };
  it('takes a third off, and stays at the base', () => {
    const s = taught(); expect(who(s, 'maud').state).toBe('ready'); expect(trainingTime(s, who(s, 'idris'))).toBe(Math.ceil((weeks(2) * 2) / 3)); wait(s, weeks(2) * 2 / 3); expect(who(s, 'idris').courses).toBe(1);
  });
  it('helps only while they are there', () => {
    const s = taught(), p = who(s, 'idris'); wait(s, 100); who(s, 'maud').state = 'away'; who(s, 'maud').left = WEEK * 9; expect(trainingTime(s, p)).toBe(weeks(2) - 150);
  });
});

describe('the rooms and the Adviser', () => {
  it('lets strain ease faster beside beds for four more', () => { const s = newGame(11); expect(sum(s, 'rest')).toBe(0); s.rooms[NEXT] = room('quarters'); expect(sum(s, 'rest')).toBe(1); });
  it('proposes the hall once the team failed three checks, whoever it was', () => {
    const s = newGame(11); s.week = 4; s.stats.trips = 3; s.res.supply = 80; s.openings = 0; s.cards = []; s.study.current = 'field_dressing'; const fail = (id: string) => { while (rollBand(s, odds(s, [who(s, id)], { skill: 'lore', diff: 30 }, { par: 9 })).roll <= odds(s, [who(s, id)], { skill: 'lore', diff: 30 }, { par: 9 }).chance); };
    fail('idris'); fail('pilar'); expect(advise(s).rule).not.toBe(25); fail('maud'); expect(advise(s)).toMatchObject({ rule: 25, target: { to: 'slot', room: 'drill' } });
  });
});

describe('a game saved before', () => {
  it('goes on', () => { const s = newGame(5); s.version = VERSION - 1; expect(upgrade(s)).toBe(true); expect(s.version).toBe(VERSION); expect(here(s).every(c => !c.training)).toBe(true); wait(s, WEEK); expect(s.week).toBeGreaterThan(1); });
});
