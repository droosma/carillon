// The scene language: conditions inside effects, fights in the middle of a story, rescues, promises, late episodes.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EPISODES, SCENES } from '../src/content/index.ts';
import { apply } from '../src/core/fx.ts';
import { front, newGame, run } from '../src/core/game.ts';
import { byId, here } from '../src/core/people.ts';
import { opinion } from '../src/core/powers.ts';
import { sceneText, startScene } from '../src/core/scene.ts';
import { due, overdue, tellStory } from '../src/core/story.ts';
import { silence } from '../src/core/week.ts';
import { skipWeek } from './helpers.ts';
import type { Episode, GameState, Scene } from '../src/core/types.ts';

const added: string[] = [];
const put = (sc: Scene | Episode): void => { SCENES[sc.id] = sc; added.push(sc.id); if ('season' in sc) EPISODES.push(sc); };
let s: GameState;
beforeEach(() => { s = newGame(7); s.week = 9; });
afterEach(() => { for (const id of added.splice(0)) { delete SCENES[id]; const i = EPISODES.findIndex(e => e.id === id); if (i >= 0) EPISODES.splice(i, 1); } });
const open = (id: string) => { s.queue.push({ type: 'scene', run: startScene(s, id, {}) }); };

describe('effects', () => {
  it('decides an "if" at the moment it happens', () => {
    apply(s, [['if', ['choice', 'standing', 'keeper'], [['gain', 'supply', 5]], [['lose', 'supply', 5]]]], { team: here(s) }); expect(s.res.supply).toBe(35);
    s.choices.standing = 'keeper'; apply(s, [['if', ['choice', 'standing', 'keeper'], [['gain', 'supply', 5]], [['lose', 'supply', 5]]]], { team: here(s) }); expect(s.res.supply).toBe(40);
  });
  it('brings everyone home from a rescue', () => {
    const w = s.worlds.find(k => k.kind === 'world' && k.know === 2)!, lost = s.crew[0], team = s.crew.slice(1, 3).map(c => c.id);
    apply(s, [['missing', lost.id as 'maud']], { team: here(s), world: placeOf(w) }); expect(lost.state).toBe('missing'); expect(w.rescue?.crew).toEqual([lost.id]);
    expect(run(s, { do: 'launch', world: w.i, team, approach: 'quiet', kits: [] }).ok).toBe(true); expect(s.field!.run!.scene).toBe('rescue');
    run(s, { do: 'field_choose', option: 'path' }); expect(w.rescue).toBeNull(); expect(s.stats.saved).toBe(1); expect(s.field!.team).toContain(lost.id);
    for (let i = 0; i < 40 && s.field; i++) { const f = s.field; run(s, f.step === 'over' ? { do: 'field_close' } : f.step === 'between' ? { do: 'come_home' } : f.run?.last ? { do: 'field_next' } : { do: 'field_choose', option: optionViews(s, f.run!, stageOf(s)).find(o => o.open)!.id }); }
    expect(s.field).toBeNull(); expect(['ready', 'resting', 'hurt', 'dead']).toContain(byId(s, lost.id)!.state);
  });
  it('takes nobody when hardly anyone is left standing', () => {
    s.crew.slice(3).forEach(c => { c.state = 'hurt'; c.hp = 1; }); apply(s, [['hold', 'veteran']], { team: here(s) }); expect(s.crew.some(c => c.state === 'held')).toBe(false);
  });
});

describe('scenes', () => {
  it('runs its opening effects, casts who is held, and lets Griet speak last', () => {
    put({ id: 't_a', title: 'T', begin: [['hold', 'veteran']], cast: { taken: ['held'], voice: ['aafke', 'griet'] }, text: '{taken} is gone, says {voice}.', options: [{ id: 'ok', label: 'Go on' }] }); s.crew[1].trips = 9; open('t_a');
    const q = front(s)!; if (q.type !== 'scene') throw new Error('no scene'); expect(s.crew[1].state).toBe('held'); expect(sceneText(s, q.run, {})).toBe(`${s.crew[1].short} is gone, says Haverkamp.`);
  });
  it('comes back to the story after a fight, at the right place', () => {
    put({ id: 't_b', title: 'T', nodes: { start: { text: 'They come.', options: [{ id: 'hold', label: 'Hold', then: { text: 'Here they are.', fx: [['clash', 'bailiffs', { win: 'yes', lose: 'no' }]] } }] }, yes: { text: 'You held.', options: [{ id: 'k', label: 'Good', then: { text: 'Good.', fx: [['mandate', 5]] } }] }, no: { text: 'You did not.', options: [{ id: 'k', label: 'Well', then: { text: 'Well.', fx: [['wall', -20]] } }] } } });
    open('t_b'); expect(run(s, { do: 'answer', option: 'hold' }).ok).toBe(true); expect(s.raid).toBeNull(); expect(run(s, { do: 'proceed' }).ok).toBe(true); expect(front(s)!.type).toBe('raid'); expect(run(s, { do: 'last_resort' }).ok).toBe(false);
    const wall = s.wall; run(s, { do: 'muster', team: s.crew.slice(0, 4).map(c => c.id) }); for (let i = 0; i < 30 && !s.raid!.clash!.over; i++) run(s, { do: 'raid_fight', tactic: 'hold' }); run(s, { do: 'proceed' }); expect(s.wall).toBe(wall); const won = s.raid!.won; run(s, { do: 'proceed' });
    const q = front(s)!; if (q.type !== 'scene') throw new Error('no scene'); expect(q.run.node).toBe(won ? 'yes' : 'no'); expect(q.run.last).toBeNull(); run(s, { do: 'answer', option: 'k' }); run(s, { do: 'proceed' }); expect(front(s)).toBeNull(); expect(s.raid).toBeNull();
  });
  it('ends by itself when nothing comes after the fight', () => {
    put({ id: 't_c', title: 'T', season: 1, n: 99, from: 1, by: 99, hook: '', recap: 'It happened.', place: 'station', text: 'They come.', options: [{ id: 'hold', label: 'Hold', then: { text: 'Here they are.', fx: [['clash', 'bailiffs']] } }] } as Episode);
    open('t_c'); run(s, { do: 'answer', option: 'hold' }); run(s, { do: 'proceed' }); run(s, { do: 'muster', team: s.crew.slice(0, 4).map(c => c.id) }); for (let i = 0; i < 30 && !s.raid!.clash!.over; i++) run(s, { do: 'raid_fight', tactic: 'hold' }); run(s, { do: 'proceed' }); run(s, { do: 'proceed' }); expect(front(s)).toBeNull(); expect(s.done).toContain('t_c');
  });
});

describe('promises and late episodes', () => {
  const quietWeek = () => { skipWeek(s, g => { g.cards = []; g.raidRest = 999; }); };
  it('keeps count of our word to the Stillwrights', () => {
    s.powers.stillwright.met = true; s.echo = 20; apply(s, [['lasting', 'promise', 5], ['echo', -12]], { team: [] }); expect(s.flags.promise_echo).toBe(20); for (let i = 0; i < 6; i++) quietWeek(); expect(s.lasting.promise).toBeUndefined(); expect(s.choices.quiet).toBe('kept');
  });
  it('and notices when we break it', () => {
    s.powers.stillwright.met = true; s.echo = 20; apply(s, [['lasting', 'promise', 5]], { team: [] }); const was = opinion(s, 'stillwright'); s.echo = 40; quietWeek(); expect(s.choices.quiet).toBe('broken'); expect(opinion(s, 'stillwright')).toBeLessThan(was); expect(s.lasting.promise).toBeUndefined();
  });
  it('brings an episode to the station when nobody went to it, or when its world goes silent', () => {
    const e = { id: 't_d', title: 'T', season: 2, n: 98, from: 1, by: 9, hook: 'Go.', recap: 'Went.', place: { ring: [1, 3] }, expires: 2, late: 'door', nodes: { start: { text: 'There.', options: [{ id: 'a', label: 'A' }] }, door: { text: 'Here.', options: [{ id: 'a', label: 'A' }] } } } as Episode; put(e); const others = EPISODES.filter(o => o !== e).map(o => o.id); s.done.push(...others);
    expect(due(s, e)).toBe(true); tellStory(s); const t = s.threads.find(k => k.id === 't_d')!; expect(s.worlds[t.world].site).toBe('t_d'); s.week += 2; s.queue = []; overdue(s); const q = front(s)!; if (q.type !== 'scene') throw new Error('no scene'); expect(q.run.node).toBe('door'); expect(s.flags.late_t_d).toBe(1);
    s = newGame(8); s.week = 9; s.done.push(...others); tellStory(s); const at = s.threads.find(k => k.id === 't_d')!; silence(s, s.worlds[at.world], []); expect(s.done).not.toContain('t_d'); expect(s.later.some(l => l.scene === 't_d')).toBe(true);
  });
  it('pays nothing for trade while trade has stopped', async () => {
    const { incomeOf } = await import('../src/core/week.ts'); s.powers.longtow.met = true; const before = incomeOf(s, 'supply'); s.powers.longtow.treaties.push('trade'); expect(incomeOf(s, 'supply')).toBeGreaterThan(before); s.lasting.trade_frozen = 0; expect(incomeOf(s, 'supply')).toBe(before);
  });
});
import { launchReply, optionViews, stageOf } from '../src/core/field.ts';
import { placeOf, learnNear, locate, withheld } from '../src/core/map.ts';
it('keeps two places off every list until the story gets there', () => {
  const s = newGame(31), wake = s.worlds[s.minors.wake.world], seat = s.worlds[s.powers.escheat.seat]; expect(withheld(s, wake) && withheld(s, seat)).toBe(true); learnNear(s, 0, 91); expect(wake.know).toBeLessThan(2); expect(seat.know).toBeLessThan(2); expect(locate(s, 'wake', 0)).toBeNull();
  wake.know = 2; expect(launchReply(s, placeOf(wake), s.crew.slice(0, 3), []).ok).toBe(false); s.threads.push({ id: 'wake', since: 1, world: wake.i }); expect(withheld(s, wake)).toBe(false); expect(launchReply(s, placeOf(wake), s.crew.slice(0, 3), []).ok).toBe(true);
});
import { newClash as clashFor } from '../src/core/clash.ts';
import { fieldFight, fieldNext } from '../src/core/field.ts';
it('sends the team home when a fight ends and nobody can walk', () => {
  for (let seed = 1; seed < 60; seed++) {
    const s = newGame(seed); s.res.supply = 90; const w = s.worlds[s.flags.first_world], team = s.crew.slice(0, 1); expect(run(s, { do: 'launch', world: w.i, team: team.map(c => c.id), approach: 'standard', kits: [] }).ok).toBe(true);
    const f = s.field!; f.clash = clashFor(s, 'bailiffs', { danger: 1 }); f.clash.resolve = 1; f.step = 'clash'; team[0].hp = 1; let guard = 0; while (s.field?.step === 'clash' && !f.clash?.over && guard++ < 9) fieldFight(s, 'charge'); while (s.field && s.field.step === 'clash' && !f.clash?.over && guard++ < 20) fieldFight(s, 'hold');
    if (team[0].hp > 0) continue; expect(f.clash!.over).toBe('lost'); fieldNext(s); expect(s.field!.step === 'over' || s.field!.wayHome).toBe(true);
  }
});
