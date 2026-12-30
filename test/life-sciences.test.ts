import { describe, expect, it } from 'vitest';
import { BAL } from '../src/content/balance.ts';
import { KITS } from '../src/content/gear.ts';
import { TOPICS } from '../src/content/topics.ts';
import { newClash } from '../src/core/clash.ts';
import type { TopicDef } from '../src/core/defs.ts';
import { EPISODES } from '../src/content/index.ts';
import { onReply, onward } from '../src/core/field.ts';
import { newGame, run } from '../src/core/game.ts';
import { survey } from '../src/core/map.ts';
import { paceOf, topicCost } from '../src/core/labour.ts';
import { findings, studyPace } from '../src/core/life.ts';
import { sum } from '../src/core/mods.ts';
import { bedTime, surgery, surviveParts, wound } from '../src/core/people.ts';
import { study, topicIds, topicOpen } from '../src/core/station.ts';
import { WEEK } from '../src/core/time.ts';
import type { BiomeId, Crew, GameState, TopicId } from '../src/core/types.ts';
import { lab, offer, outposts, skip } from './helpers.ts';

const LIFE_TOPICS = (Object.keys(TOPICS) as TopicId[]).filter(id => TOPICS[id].branch === 'life');
const KINDS: BiomeId[] = ['meadow', 'rime', 'salt'];
const POINTS = [0, 25, 60, 100];
const know = (s: GameState, ...list: [step: 1 | 2 | 3, kinds: number][]): void => { s.life = {}; let i = 0; for (const [step, kinds] of list) for (; i < kinds; i++) s.life[KINDS[i]] = POINTS[step]; };
const why = (s: GameState, id: TopicId): string => { const r = study(structuredClone(s), id); return r.ok ? '' : r.why; };
const late = (): GameState => { const s = newGame(5); s.season = 3; s.week = 32; return s; };
const learn = (s: GameState, ...ids: TopicId[]): void => { s.study.done.push(...ids); };
function mission(s: GameState, medic = false): Crew[] {
  const w = s.worlds[s.flags.first_world], team = [...s.crew].sort((a, b) => Number((b.role === 'medic') === medic) - Number((a.role === 'medic') === medic)).slice(0, 2);
  expect(run(s, { do: 'launch', world: w.i, planet: 0, team: team.map(c => c.id), approach: 'standard', kits: s.kits.includes('graft_gel') ? ['graft_gel'] : [] }).ok).toBe(true); return team;
}

describe('Life sciences while the field lab is not offered', () => {
  it('is offered on no screen, whatever we know', () => {
    const s = late(); know(s, [3, 3]);
    for (const id of LIFE_TOPICS) { expect(topicIds).not.toContain(id); expect(topicOpen(s, id)).toBe(false); expect(run(s, { do: 'study', topic: id }).ok).toBe(false); }
  });
});

describe('a project of Life sciences', () => {
  offer();
  const needs: [TopicId, [1 | 2 | 3, number][], [1 | 2 | 3, number][], string][] = [
    ['field_biology', [], [[1, 1]], 'Needs life of 1 kind of planet seen: 0 so far.'],
    ['tissue_repair', [[1, 1]], [[2, 1]], 'Needs life of 1 kind of planet understood: 0 so far.'],
    ['cold_sleep', [[2, 1]], [[2, 2]], 'Needs life of 2 kinds of planets understood: 1 so far.'],
    ['calm_compounds', [[2, 1]], [[2, 2]], 'Needs life of 2 kinds of planets understood: 1 so far.'],
    ['field_surgery', [[2, 3]], [[3, 1], [2, 3]], 'Needs life of 1 kind of planet known: 0 so far.'],
    ['living_grafts', [[3, 1], [2, 2]], [[2, 3]], 'Needs life of 3 kinds of planets understood: 2 so far.'],
    ['second_wind', [[3, 2]], [[3, 3]], 'Needs life of 3 kinds of planets known: 2 so far.'],
  ];
  it('is one of seven', () => { expect(needs.map(n => n[0])).toEqual(LIFE_TOPICS); });
  it.each(needs)('%s is closed with the reason in words until the findings are there', (id, short, enough, reason) => {
    const s = late(); know(s, ...short); expect(topicOpen(s, id)).toBe(false); expect(why(s, id)).toContain(reason);
    know(s, ...enough); expect(topicOpen(s, id)).toBe(true); expect(run(s, { do: 'study', topic: id }).ok).toBe(true);
  });
  it('is done once, and then counts', () => {
    const s = late(); know(s, [1, 1]); run(s, { do: 'study', topic: 'field_biology' }); s.study.points.field_biology = topicCost('field_biology') - 0.01; s.res.insight = 5; skip(s, 5);
    expect(s.study.done).toContain('field_biology'); expect(sum(s, 'findings')).toBe(25); expect(topicOpen(s, 'field_biology')).toBe(false); expect(why(s, 'field_biology')).toBe('We know that already.');
  });
  it.each([['tissue_repair', 'longtow'], ['cold_sleep', 'colloquy'], ['living_grafts', 'stillwright']] as const)('%s is shared by %s as a friend', (id, power) => {
    const s = late(); expect(why(s, id)).toContain('could share it, as a friend.'); s.powers[power].met = true; s.powers[power].opinions = [{ text: 'x', v: -5, week: 1, fades: false }]; expect(topicOpen(s, id)).toBe(false);
    s.powers[power].opinions = [{ text: 'x', v: 60, week: 1, fades: false }]; expect(topicOpen(s, id)).toBe(true);
    s.study.points[id] = 3; s.powers[power].opinions = []; expect(topicOpen(s, id)).toBe(true);
  });
  it('can be had another way in three cases, and only those', () => { expect(LIFE_TOPICS.filter(id => (TOPICS[id] as TopicDef).friend)).toHaveLength(3); });
  it('costs a little less than a project of the other branches: the outposts, the labs and the findings are a price too', () => { BAL.life.study.forEach((price, i) => { expect(price).toBeLessThan(BAL.study[i]); expect(price).toBeGreaterThan(BAL.study[i] * 3 / 4); }); expect(LIFE_TOPICS.map(topicCost)).toEqual([12, 12, 24, 24, 40, 40, 60]); expect(topicCost('old_hands')).toBe(BAL.study[3]); });
  it('has every finding it asks for within reach of three good labs, well inside a campaign', () => {
    const { s, worlds } = outposts(...KINDS); worlds.forEach(w => lab(w, 3)); skip(s, 9 * WEEK); for (const b of KINDS) expect(findings(s, b).step).toBe(3);
  });
});

describe('what Life sciences gives', () => {
  offer();
  it('brings findings in a quarter faster, from labs and from teams', () => {
    const { s, worlds: [w] } = outposts('meadow'); lab(w, 2); learn(s, 'field_biology'); expect(studyPace(s, 'meadow')).toBe(12.5);
    const t = newGame(5); learn(t, 'field_biology'); t.worlds[t.flags.first_world].planets[0].biome = 'meadow'; mission(t); t.field!.haul.findings = { meadow: 8 }; t.field!.step = 'between'; t.done.push(...EPISODES.filter(e => e.place === 'way_home').map(e => e.id));
    expect(run(t, { do: 'come_home' }).ok).toBe(true); expect(t.field!.step).toBe('over'); expect(findings(t, 'meadow').points).toBe(10);
  });
  it('takes a third off the time in bed', () => {
    const s = newGame(5), c = s.crew[0]; c.hp = c.maxHp - 2; const before = bedTime(s, c); learn(s, 'tissue_repair'); expect(bedTime(s, c)).toBe(Math.ceil(before * 0.67));
  });
  it('adds six to surviving a fall', () => {
    const s = newGame(5), p = { danger: 2, team: s.crew.slice(0, 2) }, before = surviveParts(s, s.crew[0], p).chance; learn(s, 'cold_sleep'); expect(surviveParts(s, s.crew[0], p).chance).toBe(before + 6);
  });
  it('eases strain one faster', () => { const s = newGame(5), before = paceOf(s).ease; learn(s, 'calm_compounds'); expect(paceOf(s).ease).toBe(2 * before); });
  it('lets surgery close one wound more, once a mission', () => {
    const s = newGame(5); learn(s, 'field_surgery'); const [a] = mission(s, true); a.hp = 1; surgery(s, a, 0); expect(a.hp).toBe(1); surgery(s, a, 1); expect(a.hp).toBe(3); a.hp = 1; surgery(s, a, 1); expect(a.hp).toBe(2);
  });
  it('counts in a fight that the medic patches up', () => {
    for (let seed = 1; ; seed++) {
      const s = newGame(5); learn(s, 'field_surgery'); const [a, b] = mission(s, true); s.rng = seed; b.hp = 1; s.field!.step = 'clash'; s.field!.clash = newClash(s, 'salvors', { danger: 1 });
      expect(run(s, { do: 'field_fight', tactic: 'patch', lead: a.id }).ok).toBe(true); if (b.hp > 1) { expect(b.hp).toBe(3); return; }
    }
  });
  it('closes a wound on the way with the graft gel, once, and hands the kit over', () => {
    const s = late(); know(s, [2, 3]); run(s, { do: 'study', topic: 'living_grafts' }); s.study.points.living_grafts = topicCost('living_grafts') - 0.01; s.res.insight = 5; skip(s, 5); expect(s.kits).toContain('graft_gel'); expect(KITS.graft_gel.gives).toBeTruthy();
    learn(s, 'light_packs'); s.openings = 1; const [a, b] = mission(s); a.hp = 1; b.hp = 2; s.field!.step = 'between'; s.field!.next = null; expect(run(s, { do: 'press_on' }).ok).toBe(true); expect([a.hp, b.hp]).toEqual([2, 2]);
    s.field!.step = 'between'; expect(run(s, { do: 'press_on' }).ok).toBe(true); expect([a.hp, b.hp]).toEqual([2, 2]); expect(s.field!.told!.map(c => c.text)).toContain(`The graft gel closes a wound: ${a.short}`);
  });
  it('closes a wound with the graft gel on the way home', () => {
    const s = late(); s.kits.push('graft_gel'); learn(s, 'light_packs'); s.openings = 1; const [a] = mission(s); s.done.push(...EPISODES.filter(e => e.place === 'way_home').map(e => e.id));
    a.hp = 1; s.field!.step = 'between'; expect(run(s, { do: 'come_home' }).ok).toBe(true); expect(s.field!.step).toBe('over'); expect(a.hp).toBe(2); expect(s.field!.salved).toBe(true);
  });
  it('closes a wound with the graft gel when going on to another gate, and not again after that', () => {
    const s = newGame(5, 'standard', true); s.stats.trips = 3; s.res.supply = 60; s.kits.push('graft_gel'); learn(s, 'light_packs'); const w = s.worlds[s.flags.first_world]; survey(s, w, 0, 3); w.planets[0].left = 2;
    const [a, b] = s.crew; expect(run(s, { do: 'launch', world: w.i, planet: 0, team: [a.id, b.id], approach: 'quiet', kits: ['graft_gel'] }).ok).toBe(true);
    s.field!.step = 'gate'; s.field!.run = null; a.hp = 1; const to = onward(s).find(p => onReply(s, p, 'quiet').ok)!;
    expect(run(s, { do: 'go_on', world: to.i, planet: to.planet, approach: 'quiet' }).ok).toBe(true); expect(a.hp).toBe(2);
    b.hp = 1; s.field!.step = 'between'; s.field!.next = null; expect(run(s, { do: 'press_on' }).ok).toBe(true); expect(b.hp).toBe(1);
  });
  it('gets somebody up the first time they go down in a mission, and only then', () => {
    const s = newGame(5); learn(s, 'second_wind'); const [a, b] = mission(s);
    expect(wound(s, a, 3).map(c => c.text).join()).toContain('gets up again'); expect(a.hp).toBe(1); wound(s, b, 3); expect(b.hp).toBe(1); wound(s, a, 1); expect(a.hp).toBe(0);
  });
  it('does nothing for those who are not on a mission', () => { const s = newGame(5); learn(s, 'second_wind'); const c = s.crew[0]; wound(s, c, 3); expect(c.hp).toBe(0); });
  it('leaves everybody losable and inside the limits, with everything known', () => {
    const s = newGame(5); s.study.done = Object.keys(TOPICS) as TopicId[]; const [a, b] = mission(s);
    expect(surviveParts(s, a, { danger: 1, team: [a, b] }).chance).toBeLessThanOrEqual(BAL.survive.most); expect(sum(s, 'armour')).toBeLessThanOrEqual(BAL.armourMost);
    for (let i = 0; i < 40 && a.hp; i++) wound(s, a, 3); expect(a.hp).toBe(0);
  });
});
