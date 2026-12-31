import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import { habits, continueFrom } from '../tools/bot.ts';
import { BAL } from '../src/content/balance.ts';
import { EPISODES } from '../src/content/index.ts';
import { KITS, RELICS } from '../src/content/gear.ts';
import { havenReply, nearby, onReply, onward } from '../src/core/field.ts';
import { newGame, run, upgrade, VERSION } from '../src/core/game.ts';
import { echoDrift, incomeLines, incomeOf } from '../src/core/income.ts';
import { coming } from '../src/core/labour.ts';
import { studyPace } from '../src/core/life.ts';
import { survey } from '../src/core/map.ts';
import { opinion } from '../src/core/powers.ts';
import { buildingsOf, purposeReply, purposeTerms, resident } from '../src/core/purpose.ts';
import { party, sceneOf, startScene } from '../src/core/scene.ts';
import { silence, raidOdds, defenders, startRaid } from '../src/core/week.ts';
import { DAY, dayOf, now, WEEK } from '../src/core/time.ts';
import { lab, outposts, skip } from './helpers.ts';
import type { GameState, PurposeId, World } from '../src/core/types.ts';

afterEach(() => { delete habits.purpose; });

/** Outposts with a lab beside two homes, a sensor array and a garden. */
function built(n: number): { s: GameState; worlds: World[] } {
  const { s, worlds } = outposts(...Array.from({ length: n }, () => 'meadow' as const));
  for (const w of worlds) { const at = lab(w, 2); w.planets[0].works.push({ at: at === 1 ? 2 : 1, id: 'mast', left: 0 }, { at: at === 3 ? 4 : 3, id: 'garden', left: 0 }); }
  return { s, worlds };
}
const free = (s: GameState, n = 0): string => s.crew.filter(c => c.state === 'ready')[n].id;
const choose = (s: GameState, w: World, purpose: PurposeId, n = 0) => run(s, { do: 'purpose', world: w.i, purpose, ...(purpose === 'research' ? { crew: free(s, n) } : {}) });
const chooseAll = (s: GameState, worlds: World[], purpose: PurposeId): void => { for (const w of worlds) expect(choose(s, w, purpose).ok).toBe(true); };
const line = (s: GameState, res: 'supply' | 'insight' | 'influence', text: string): number => incomeLines(s, res).find(l => l.text === text)?.v ?? 0;

describe('choosing what an outpost becomes', () => {
  it('needs three finished buildings on all planets of the system together', () => {
    const { s, worlds: [w] } = built(1), [first, ...rest] = w.planets[0].works; w.planets[0].works = rest; expect(buildingsOf(w)).toBe(2); expect(purposeReply(s, w, 'haven')).toMatchObject({ ok: false, why: 'Needs 3 buildings in this system. 2 stand.' });
    w.planets.push({ ...w.planets[0], works: [{ ...first, left: 5 }] }); expect(purposeReply(s, w, 'haven').ok).toBe(false); w.planets.at(-1)!.works[0].left = 0; expect(purposeReply(s, w, 'haven')).toEqual({ ok: true });
  });
  it.each([['stripped', (w: World) => { w.station = 0; w.building = 5; }, 'haven'], ['empty', (w: World, s: GameState) => { run(s, { do: 'call_back', world: w.i }); }, 'research']] as const)('counts an earlier one that is %s: the new one is the second', (_, put, id) => {
    const { s, worlds: [a, b] } = built(2); expect(choose(s, a, id).ok).toBe(true); put(a, s);
    expect(purposeTerms(s, b, id).share).toBe(0.5); expect(purposeReply(s, b, id, free(s))).toEqual({ ok: true, note: 'We have one already. It is out of action for now; once it works again, this one brings half.' });
  });
  it('is chosen once and stays, also when buildings go', () => {
    const { s, worlds: [w] } = built(1); expect(choose(s, w, 'haven').ok).toBe(true); expect(choose(s, w, 'trade')).toEqual({ ok: false, why: 'That outpost is a way house already.' }); w.planets[0].works = []; expect(w.purpose!.id).toBe('haven'); expect(line(s, 'supply', 'Keeping our way houses')).toBe(-2);
  });
  it('needs a working outpost, and for a research station somebody who is free', () => {
    const { s, worlds: [w] } = built(1); w.station = 0; expect(purposeReply(s, w, 'haven').ok).toBe(false); w.station = 1; w.silent = true; expect(purposeReply(s, w, 'haven')).toMatchObject({ ok: false, why: 'No answer from there. Not any more.' }); w.silent = false;
    expect(run(s, { do: 'purpose', world: w.i, purpose: 'research' })).toEqual({ ok: false, why: 'Somebody has to live there.' }); for (const c of s.crew) c.state = 'resting'; expect(purposeReply(s, w, 'research').ok).toBe(false);
  });
  it('says before the choice what a second and a third of a kind are worth', () => {
    const { s, worlds: [a, b, c] } = built(3); expect(purposeTerms(s, a, 'haven')).toMatchObject({ share: 1, rest: 1, supply: 2 }); choose(s, a, 'haven'); expect(purposeReply(s, b, 'haven')).toEqual({ ok: true, note: 'We have one already. A second brings half.' }); expect(purposeTerms(s, b, 'haven').share).toBe(0.5); choose(s, b, 'haven');
    expect(purposeReply(s, c, 'haven')).toEqual({ ok: true, note: 'We have two already. A third adds nothing.' }); expect(purposeTerms(s, c, 'haven')).toMatchObject({ share: 0, supply: 2 }); expect(purposeTerms(s, a, 'haven').share).toBe(1); expect(purposeTerms(s, b, 'haven').share).toBe(0.5);
  });
});

describe('a research station', () => {
  it('brings half as much again from its labs and arrays, a second a quarter, a third nothing', () => {
    const { s, worlds: [a, b, c] } = built(3), labs = studyPace(s, 'meadow'), insight = incomeOf(s, 'insight'), terms = purposeTerms(s, a, 'research'); expect(terms.findings).toBe(5); expect(terms.insight).toBeGreaterThan(0);
    choose(s, a, 'research'); expect(incomeOf(s, 'insight') - insight).toBe(terms.insight); expect(studyPace(s, 'meadow') - labs).toBe(terms.findings);
    choose(s, b, 'research'); expect(line(s, 'insight', 'Research stations')).toBe(terms.insight * 1.5); choose(s, c, 'research'); expect(line(s, 'insight', 'Research stations')).toBe(terms.insight * 1.5);
  });
  it('says before the choice what a further lab on the same kind of planet really adds', () => {
    const { s, worlds: [a, b] } = built(2); a.planets[0].works[0].order = 1; b.planets[0].works[0].order = 2; const had = studyPace(s, 'meadow'), terms = purposeTerms(s, b, 'research');
    expect(terms.findings).toBe(2.5); choose(s, b, 'research'); expect(studyPace(s, 'meadow') - had).toBe(terms.findings); expect(purposeTerms(s, b, 'research').findings).toBe(terms.findings);
  });
  it('costs one of the crew, who goes nowhere until called back', () => {
    const { s, worlds: [w] } = built(1), who = free(s); choose(s, w, 'research'); const c = s.crew.find(k => k.id === who)!;
    expect(resident(s, w)).toBe(c); expect(c.state).toBe('posted'); expect(defenders(s)).not.toContain(c); expect(run(s, { do: 'dismiss', crew: who }).ok).toBe(false);
    expect(run(s, { do: 'launch', world: s.flags.first_world, team: [who], approach: 'quiet', kits: [] })).toMatchObject({ ok: false, why: `${c.short} is not ready.` });
    expect(run(s, { do: 'call_back', world: w.i })).toEqual({ ok: true }); expect(c.state).toBe('away'); expect(line(s, 'insight', 'Research stations')).toBe(0); skip(s, BAL.purpose.back * WEEK); expect(c.state).toBe('ready'); expect(c.post).toBeUndefined();
  });
  it('can be taken over by somebody else', () => {
    const { s, worlds: [w] } = built(1); choose(s, w, 'research'); const old = resident(s, w)!, next = free(s); expect(run(s, { do: 'settle_in', world: w.i, crew: next })).toEqual({ ok: true }); expect(resident(s, w)!.id).toBe(next); expect(old.state).toBe('away'); expect(line(s, 'insight', 'Research stations')).toBeGreaterThan(0);
  });
  it('lets nobody live at an outpost that is something else', () => { const { s, worlds: [w] } = built(1); choose(s, w, 'haven'); expect(run(s, { do: 'settle_in', world: w.i, crew: free(s) }).ok).toBe(false); expect(run(s, { do: 'call_back', world: w.i }).ok).toBe(false); });
});

describe('a listening post', () => {
  const loud = (posts: number) => { const { s, worlds } = built(3); s.week = 10; chooseAll(s, worlds.slice(0, posts), 'listening'); return { s, worlds }; };
  const warned = (s: GameState): void => { for (let i = 0; i < 40 && !s.coming; i++) { s.echo = 100; skip(s, WEEK / 7); } };
  it('costs one Echo a week for each', () => {
    const quiet = loud(0).s, two = loud(2).s; quiet.echo = two.echo = 30; expect(echoDrift(two) - echoDrift(quiet)).toBe(2);
  });
  it.each([[1, 7], [2, 11], [3, 11]])('of which there are %i says %i days ahead who comes, and they come by night', (posts, days) => {
    const { s } = loud(posts); let seen = false; for (let i = 0; i < 100 && !seen; i++) { s.echo = 100; const r = run(s, { do: 'pass', seconds: WEEK }); expect(r.ok).toBe(true); seen = !!s.coming; if (seen) expect(r.lines!.at(-1)).toMatchObject({ call: true, kind: 'raid' }); s.queue = []; }
    const lead = s.coming!.at - now(s); expect(seen).toBe(true); expect(lead).toBeGreaterThanOrEqual(days * DAY - 1); expect(lead).toBeLessThanOrEqual(days * DAY + 1); expect(dayOf(s.coming!.at % WEEK).part).toBeGreaterThan(0.05); expect(dayOf(s.coming!.at % WEEK).part).toBeLessThan(0.2); expect(s.raid).toBeNull(); expect(coming(s).some(c => c.kind === 'raid')).toBe(true);
  });
  it('sees the attack come when it said', () => {
    const { s } = loud(1); warned(s); const { at, foe } = s.coming!; skip(s, at - now(s) - 1); expect(s.raid).toBeNull(); s.echo = 100; run(s, { do: 'pass', seconds: 1 }); expect(s.raid!.foe).toBe(foe); expect(s.coming).toBeUndefined();
  });
  it('still sees it come after another fight at our gate', () => {
    const { s } = loud(1); warned(s); const said = { ...s.coming! }; startRaid(s, said.foe, { scene: true }); expect(s.coming).toEqual(said); s.raid = null; s.queue = []; skip(s, said.at - now(s) - 1); s.echo = 100; run(s, { do: 'pass', seconds: 1 }); expect(s.raid!.foe).toBe(said.foe); expect(s.coming).toBeUndefined();
  });
  it('sees them turn back when tribute is paid in time', () => {
    const { s } = loud(1); warned(s); s.powers.escheat.treaties.push('stay'); expect(raidOdds(s)).toBe(0); skip(s, 2 * WEEK); expect(s.coming).toBeUndefined(); expect(s.raid).toBeNull();
  });
  it('that is gone says nothing: the attack comes at once', () => {
    const { s, worlds: [w] } = loud(1); silence(s, w, []); for (let i = 0; i < 100 && !s.raid; i++) { s.echo = 100; run(s, { do: 'pass', seconds: WEEK }); expect(s.coming).toBeUndefined(); s.queue = []; } expect(s.raid).not.toBeNull();
  });
});

describe('a trading place', () => {
  it('brings Influence, one, then a half, then nothing', () => {
    const { s, worlds: [a, b, c] } = built(3), got: number[] = []; for (const w of [a, b, c]) { choose(s, w, 'trade'); got.push(line(s, 'influence', 'Trading places')); } expect(got).toEqual([1, 1.5, 1.5]);
  });
  it('is liked less by one power, named before the choice', () => {
    const { s, worlds: [w] } = built(1), against = purposeTerms(s, w, 'trade').against!, had = opinion(s, against); expect(against).not.toBe('escheat'); choose(s, w, 'trade'); expect(w.purpose!.against).toBe(against); expect(opinion(s, against)).toBe(had - BAL.purpose.trade.dislike); w.silent = true; expect(opinion(s, against)).toBe(had);
  });
  it('has something we cannot make, now and then', () => {
    const { s, worlds: [w] } = built(1); choose(s, w, 'trade'); const before = () => s.kits.filter(k => KITS[k].from === 'find').length + s.relics.length, had = before();
    skip(s, (BAL.purpose.trade.every - 1) * WEEK); expect(before()).toBe(had); const news = skip(s, 2 * WEEK); expect(before()).toBe(had + 1); expect(news.some(n => n.text.startsWith(`The trading place on ${w.name}`))).toBe(true);
  });
  it('sends Supply when there is nothing left that we do not have', () => {
    const { s, worlds: [w] } = built(1); choose(s, w, 'trade'); s.kits = Object.keys(KITS) as typeof s.kits; s.relics = (Object.keys(RELICS) as (keyof typeof RELICS)[]).map(id => ({ id, state: 'studied' as const })); w.purpose!.goods = BAL.purpose.trade.every - 1;
    expect(skip(s, WEEK).map(n => n.text)).toContain(`The trading place on ${w.name} sends ${BAL.kitSpare} Supply`);
  });
});

describe('an outpost that is lost', () => {
  it('gives nothing when its world goes silent, and whoever lived there comes home', () => {
    const { s, worlds: [a, b] } = built(2); choose(s, a, 'research'); choose(s, b, 'haven'); const c = resident(s, a)!, lines: { text: string }[] = [];
    silence(s, a, lines as never); silence(s, b, []); expect(c.state).toBe('away'); expect(lines.map(l => l.text)).toContain(`${c.short} comes home from ${a.name}`); expect(line(s, 'insight', 'Research stations')).toBe(0); expect(line(s, 'supply', 'Keeping our way houses')).toBe(0);
  });
  it('that wardens strip sends its resident home, and takes somebody again when it runs', () => {
    const { s, worlds: [w] } = built(1); choose(s, w, 'research'); const c = resident(s, w)!; s.week = 10;
    for (let i = 0; i < 200 && w.station; i++) { s.echo = 100; s.raidRest = 1000; skip(s, WEEK / 7); }
    expect(w.station).toBe(0); expect(c.state).not.toBe('posted'); expect(w.purpose!.id).toBe('research'); s.echo = 0; skip(s, 2 * WEEK); expect(run(s, { do: 'settle_in', world: w.i, crew: free(s) })).toEqual({ ok: true });
  });
});

/** A team of three at the gate after a mission, in a game with havens. */
function atGate(havens: number, away: (s: GameState, there: World) => void = () => {}): { s: GameState; worlds: World[]; there: World } {
  const s = newGame(5, 'standard', true), there = s.worlds[s.flags.first_world]; s.stats.trips = 3; s.res.supply = 200; survey(s, there, 0, 3); there.planets[0].left = 2;
  const worlds = [there, ...s.worlds.filter(w => w.kind === 'world' && !w.coda && w !== there)].slice(0, 3);
  for (const w of worlds.slice(0, havens)) { w.station = 1; w.know = 3; w.planets[0].works = [1, 2, 3].map(at => ({ at, id: 'garden' as const, left: 0 })); choose(s, w, 'haven'); }
  expect(run(s, { do: 'launch', world: there.i, planet: 0, team: s.crew.slice(0, 3).map(c => c.id), approach: 'quiet', kits: [] })).toEqual({ ok: true }); away(s, there);
  for (let i = 0; i < 60 && !['gate', 'over'].includes(s.field!.step); i++) { const f = s.field!; for (const c of s.crew) if (f.team.includes(c.id)) { c.hp = c.maxHp; c.strain = 1; } if (f.step === 'between') run(s, { do: 'come_home' }); else if (f.step === 'clash') { f.clash!.over = 'won'; run(s, { do: 'field_next' }); } else if (f.run!.last) run(s, { do: 'field_next' }); else { const options = sceneOf(f.run!.scene).nodes?.[f.run!.node]?.options ?? sceneOf(f.run!.scene).options!; options.some(o => run(s, { do: 'field_choose', option: o.id }).ok); } }
  return { s, worlds, there };
}
const team = (s: GameState) => s.crew.filter(c => s.field!.team.includes(c.id));

describe('a haven', () => {
  it('rests and treats a team in its system, which goes on from there', () => {
    const { s, there } = atGate(1), [a] = team(s); a.hp = 1; a.strain = BAL.strain.max; const before = s.field!.before ?? 0;
    expect(run(s, { do: 'to_haven', world: there.i })).toEqual({ ok: true }); expect(a.hp).toBe(a.maxHp); expect(a.strain).toBe(0); expect(s.field!.step).toBe('gate'); expect(s.field!.before).toBe(before + 1);
    a.hp = 1; expect(havenReply(s, there)).toEqual({ ok: false, why: 'They have rested already.' });
    const next = s.worlds.find(w => w !== there && w.kind === 'world' && w.know >= 2 && w.planets[0].left > 0 && !w.silent)!; expect(run(s, { do: 'go_on', world: next.i, planet: 0, approach: 'quiet' })).toEqual({ ok: true }); expect(s.field!.rested).toBeUndefined();
  });
  it('can be gone to from another gate, for Supply and noise', () => {
    const { s, worlds: [, haven] } = atGate(0); haven.station = 1; haven.know = 3; haven.planets[0].works = [1, 2, 3].map(at => ({ at, id: 'garden' as const, left: 0 })); choose(s, haven, 'haven');
    const [a] = team(s); a.hp = 1; const had = s.res.supply + (s.field!.haul.res.supply ?? 0), echo = s.echo;
    expect(run(s, { do: 'to_haven', world: haven.i })).toEqual({ ok: true }); expect(s.field!.world).toBe(haven.i); expect(a.hp).toBe(a.maxHp); expect(s.res.supply + (s.field!.haul.res.supply ?? 0)).toBeLessThan(had); expect(s.echo).toBeGreaterThan(echo);
    s.done.push(...EPISODES.filter(e => e.place === 'way_home').map(e => e.id)); expect(run(s, { do: 'come_home' })).toEqual({ ok: true }); expect(s.field!.step).toBe('over'); expect(a.state).toBe('ready');
  });
  it('that is the second does half, and the third nothing', () => {
    const { s, worlds: [, b, c] } = atGate(3), [a] = team(s); a.strain = 4;
    expect(havenReply(s, c)).toMatchObject({ ok: false }); expect(run(s, { do: 'to_haven', world: b.i })).toEqual({ ok: true }); expect(a.strain).toBe(2);
  });
  it.each([[1, 'gate'], [0, 'over']])('of which there are %i stops a team that has nowhere else to go at step %s', (havens, step) => {
    const { s } = atGate(havens, (s, there) => { s.done.push(...EPISODES.filter(e => e.place === 'way_home').map(e => e.id)); for (const w of s.worlds) if (w !== there) w.silent = true; there.planets.forEach((p, i) => { if (i) p.left = 0; }); there.planets[0].left = 1; });
    expect(onward(s).filter(p => onReply(s, p, 'quiet').ok)).toEqual([]); expect(nearby(s)).toEqual([]); expect(s.field!.step).toBe(step);
  });
  it('has nothing for a team that is whole', () => { const { s, there } = atGate(1); for (const c of team(s)) c.strain = 0; expect(havenReply(s, there)).toEqual({ ok: false, why: 'Nobody needs to rest.' }); });
});

describe('a saved game of 0.4.0', () => {
  const old = (): GameState => JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/save-0.4.0.json.gz', import.meta.url))).toString()) as GameState;
  it('goes on, and its outposts can become something', () => {
    const s = old(); expect(s.version).toBe(14); expect(upgrade(s)).toBe(true); expect(s.version).toBe(VERSION);
    const w = s.worlds.find(o => o.station === 1 && buildingsOf(o) >= 3)!, week = s.week; expect(purposeReply(s, w, 'listening')).toEqual({ ok: true });
    habits.purpose = 'choose'; continueFrom(s, 'steady', 1, {}, week + 12); expect(s.week > week || !!s.ending).toBe(true); expect(s.worlds.some(o => o.purpose)).toBe(true);
  }, 60_000);
});

describe('whoever lives at a research station', () => {
  it('is in no scene at the base', () => {
    const { s, worlds: [w] } = built(1); choose(s, w, 'research'); const c = resident(s, w)!;
    for (const skill of ['force', 'scout', 'craft', 'lore', 'accord'] as const) expect(party(s, {}, skill)).not.toContain(c);
    for (let i = 0; i < 20; i++) expect(Object.values(startScene(s, 'quiet_place', {}).cast)).not.toContain(c.id);
  });
});
