import { describe, expect, it } from 'vitest';
import { BAL } from '../src/content/balance.ts';
import { farther } from '../tools/bot.ts';
import { reachable } from '../src/core/adviser.ts';
import { breakBlade } from '../src/core/blade.ts';
import { nearby, onward, onReply, launchReply, tripCost } from '../src/core/field.ts';
import { newGame, run } from '../src/core/game.ts';
import { gap, neighbours } from '../src/core/hex.ts';
import { codaGate, placeOf, survey } from '../src/core/map.ts';
import { SKILLS, type GameState, type World } from '../src/core/types.ts';
import { atGateText } from '../src/ui/onward.tsx';

/** A team of three that has just done what it came for, at the gate of a system next to Earth. */
function atGate(seed = 5): GameState {
  const s = newGame(seed, 'standard', true); s.stats.trips = 3; s.res.supply = 60; const w = s.worlds[s.flags.first_world]; survey(s, w, 0, 3); w.planets[0].left = 2;
  expect(run(s, { do: 'launch', world: w.i, planet: 0, team: s.crew.slice(0, 3).map(c => c.id), approach: 'quiet', kits: [] })).toEqual({ ok: true }); done(s); return s;
}
/** Get through whatever happens there, without a scratch. */
function done(s: GameState): void {
  for (let i = 0; i < 60 && s.field && s.field.step !== 'gate' && s.field.step !== 'over'; i++) {
    const f = s.field; for (const c of s.crew) if (f.team.includes(c.id)) { c.hp = c.maxHp; c.strain = Math.min(c.strain, 1); }
    if (f.step === 'between') run(s, { do: 'come_home' }); else if (f.step === 'clash') { f.clash!.over = 'won'; run(s, { do: 'field_next' }); } else if (f.run!.last) run(s, { do: 'field_next' }); else { let ok = false; for (const o of ['a', ...ids(s)]) if (run(s, { do: 'field_choose', option: o }).ok) { ok = true; break; } if (!ok) throw new Error('stuck'); }
  }
}
import { optionViews, stageOf } from '../src/core/field.ts';
const ids = (s: GameState): string[] => optionViews(s, s.field!.run!, stageOf(s)).filter(o => o.open).map(o => o.id);
const other = (s: GameState): World => s.worlds[onward(s).find(p => p.i !== s.field!.world)!.i];

describe('from gate to gate', () => {
  it('stops at the gate when there is somewhere else to go, and asks', () => { const s = atGate(); expect(s.field!.step).toBe('gate'); expect(s.openings).toBe(0); expect(onward(s).length).toBeGreaterThan(0); expect(onward(s).every(p => !(p.i === s.field!.world && p.planet === s.field!.planet))).toBe(true); });
  it('goes on without a window of ours, for supplies, noise and strength', () => {
    const s = atGate(), w = other(s), had = s.res.supply + (s.field!.haul.res.supply ?? 0), echo = s.echo, tired = s.crew.slice(0, 3).map(c => c.strain), from = s.field!.world, price = tripCost(s, placeOf(w, 0), 3, 'quiet', s.worlds[from]);
    expect(run(s, { do: 'go_on', world: w.i, planet: 0, approach: 'quiet' })).toEqual({ ok: true }); expect(s.field!.world).toBe(w.i); expect(s.field!.stops).toEqual([{ world: from, planet: 0 }]); expect(s.field!.stage).toBe(1); expect(s.openings).toBe(0); expect(s.res.supply + (s.field!.haul.res.supply ?? 0)).toBe(had - price); expect(s.echo).toBeGreaterThan(echo);
    s.crew.slice(0, 3).forEach((c, i) => expect(c.strain).toBe(tired[i] + BAL.strain.trip + BAL.trip.onStrain)); expect(s.log.at(-1)!.text).toMatch(/went on from/);
  });
  it('brings everything home at once, and all of it took time', () => {
    const s = atGate(), first = s.field!.world, w = other(s), known = s.field!.found!.length; run(s, { do: 'go_on', world: w.i, planet: 0, approach: 'quiet' }); done(s); expect(s.worlds[first].know).toBe(3); expect(s.worlds[w.i].know).toBe(3); if (s.field!.step === 'gate') run(s, { do: 'come_home' }); for (let i = 0; i < 20 && s.field!.step !== 'over'; i++) done(s);
    expect(s.field!.report!.found.length).toBeGreaterThanOrEqual(known); expect(s.crew.slice(0, 3).every(c => c.state !== 'away')).toBe(true); const before = s.owed; run(s, { do: 'field_close' }); expect(s.owed - before).toBeGreaterThanOrEqual(2 * BAL.clock.situation); expect(s.field).toBeNull();
  });
  it('is cheaper between neighbours than from Earth', () => { const s = newGame(7), far = s.worlds.find(w => w.ring === 4 && w.kind === 'world')!, next = s.worlds.filter(w => w.kind === 'world' && !w.coda && w !== far).sort((a, b) => Math.hypot(a.q - far.q, a.r - far.r) - Math.hypot(b.q - far.q, b.r - far.r))[0]; expect(tripCost(s, placeOf(next), 3, 'standard', far)).toBeLessThan(tripCost(s, placeOf(far), 3, 'standard')); });
  it('is not for people who are exhausted, or down', () => { const s = atGate(), w = other(s); s.crew[0].strain = BAL.strain.max - 1; expect(onReply(s, placeOf(w, 0)).ok).toBe(false); s.crew[0].strain = 0; expect(onReply(s, placeOf(w, 0)).ok).toBe(true); s.res.supply = 0; s.field!.haul.res.supply = 0; expect(onReply(s, placeOf(w, 0)).ok).toBe(false); });
  it('never carries anybody on a first mission past the gate', () => { const s = newGame(5); const w = s.worlds[s.flags.first_world]; run(s, { do: 'launch', world: w.i, team: s.crew.slice(0, 3).map(c => c.id), approach: 'quiet', kits: [] }); done(s); expect(s.field!.step).toBe('over'); });
});
/** A signal next door to the gate the team stands at, that the call blade there knows. */
function signalNextDoor(s: GameState): World {
  const w = s.worlds[neighbours(s.field!.world).find(i => s.worlds[i].kind === 'world' && i !== 0)!]; w.know = 1; w.silent = false; w.minor = w.owner = w.feature = ''; return w;
}
const reaches = (s: GameState, w: World): boolean => nearby(s).some(p => p.i === w.i);

describe('a gate next door, without an address', () => {
  it('is known to the call blade here, and to nobody at home', () => {
    const s = atGate(), w = signalNextDoor(s); expect(reaches(s, w)).toBe(true); expect(nearby(s).every(p => p.planet === 0)).toBe(true); expect(onward(s).some(p => p.i === w.i)).toBe(false); expect(onReply(s, placeOf(w, 0)).ok).toBe(true);
    s.field = null; s.openings = 1; expect(launchReply(s, placeOf(w, 0), s.crew.slice(0, 3), [])).toEqual({ ok: false, why: 'We have no address for that signal. The address computer could find it.' });
  });
  it('gives its address to a team that goes there', () => {
    const s = atGate(), w = signalNextDoor(s), next = neighbours(w.i).map(i => s.worlds[i]);
    expect(run(s, { do: 'go_on', world: w.i, planet: 0, approach: 'quiet' })).toEqual({ ok: true }); expect(s.field!.world).toBe(w.i); expect(w.know).toBe(2); expect(next.every(o => o.know > 0)).toBe(true);
    done(s); if (s.field!.step === 'gate') run(s, { do: 'come_home' }); done(s); expect(w.know).toBe(3);
  });
  it('takes it out of the computer, which goes on with the next one', () => {
    const s = atGate(), w = signalNextDoor(s); s.computer.list = [w.i, 99]; s.computer.points[w.i] = 3;
    run(s, { do: 'go_on', world: w.i, planet: 0, approach: 'quiet' }); expect(s.computer.list).toEqual([99]); expect(s.computer.points[w.i]).toBeUndefined();
  });
  it('is not one further off, silent or withheld', () => {
    const s = atGate(), here = s.worlds[s.field!.world], far = s.worlds.find(w => w.kind === 'world' && !w.coda && gap(here, w) === 2)!; far.know = 1; expect(reaches(s, far)).toBe(false); expect(onReply(s, placeOf(far, 0)).ok).toBe(false);
    const w = signalNextDoor(s); w.silent = true; expect(reaches(s, w)).toBe(false); expect(onReply(s, placeOf(w, 0)).ok).toBe(false);
    w.silent = false; w.minor = 'wake'; expect(reaches(s, w)).toBe(false); expect(onReply(s, placeOf(w, 0)).ok).toBe(false);
  });
  it('is out of reach while the blade here is out', () => {
    const s = atGate(), w = signalNextDoor(s), f = s.field!; breakBlade(s, s.worlds[f.world], f.planet); expect(nearby(s)).toEqual([]); expect(onReply(s, placeOf(w, 0)).ok).toBe(false);
  });
});
describe('the bots and a gate without an address', () => {
  /** A team at a gate where the only place to go on to is one signal next door, and nobody at home who could go. */
  function onlyNextDoor(): { s: GameState; w: World } {
    const s = atGate(), w = signalNextDoor(s), here = s.field!.world; s.openings = 0; for (const c of s.crew) { c.strain = 0; for (const k of SKILLS) c.skill[k] = 10; }
    for (const o of s.worlds) if (o !== w && o.i !== 0) { if (o.i === here) for (const p of o.planets) p.left = 0; else o.know = o.know ? 1 : 0; if (o.i !== here && neighbours(here).includes(o.i)) o.silent = true; }
    return { s, w };
  }
  const first = () => 0;
  it('is somewhere a careful team that is whole and rested goes', () => { const { s, w } = onlyNextDoor(); expect(onward(s)).toEqual([]); expect(farther(s, 'steady', first)).toEqual({ do: 'go_on', world: w.i, planet: 0, approach: 'quiet' }); });
  it('comes before a gate we have an address for, unless somebody is hurt', () => {
    const s = atGate(), w = signalNextDoor(s); s.openings = 0; for (const c of s.crew) { c.strain = 0; for (const k of SKILLS) c.skill[k] = 10; }
    expect(onward(s).length).toBeGreaterThan(0); expect(farther(s, 'eager', first)).toMatchObject({ world: w.i }); s.crew[0].hp--; const to = farther(s, 'eager', first); expect(to).not.toBeNull(); expect(to).not.toMatchObject({ world: w.i });
  });
  it('is not for a team with a scratch, or with more strain than its style takes', () => {
    const { s } = onlyNextDoor(); s.crew[0].hp--; expect(farther(s, 'steady', first)).toBeNull(); expect(farther(s, 'eager', first)).toBeNull(); s.crew[0].hp++;
    s.crew[0].strain = 2; expect(farther(s, 'steady', first)).toBeNull(); expect(farther(s, 'eager', first)).not.toBeNull();
  });
  it('is judged without looking at what is there', () => {
    const { s, w } = onlyNextDoor(), before = [farther(s, 'steady', first), farther(s, 'eager', first)]; w.tier = 4; w.owner = 'escheat'; w.featureOn = 0; w.feature = 'great_bell'; w.planets[0].biome = 'storm'; w.planets[0].seen = true;
    expect([farther(s, 'steady', first), farther(s, 'eager', first)]).toEqual(before);
  });
  it('is one of the places a bot that does not care may pick', () => { const { s, w } = onlyNextDoor(); expect(farther(s, 'random', first)).toMatchObject({ do: 'go_on', world: w.i }); });
});
describe('between two galaxies', () => {
  it('says at a gate how the way home really goes', () => {
    const s = newGame(11, 'standard', true), gate = codaGate(s)!, beyond = s.worlds.find(w => w.coda && w !== gate)!, ours = s.worlds[s.flags.first_world];
    expect(atGateText(s, ours)).toBe('One address leads home. But a gate answers to any address, and there are others in the book.');
    expect(atGateText(s, gate)).toBe('From here a single call reaches home, and only from here. But every other gate of this galaxy answers too.');
    expect(atGateText(s, beyond)).toBe('Home is two calls away: back to the first gate, and on from there. Every other gate of this galaxy answers too.');
  });
  it('a call blade knows the gates round it in its own galaxy, and none of the other', () => {
    const s = atGate(), gate = codaGate(s)!, beyond = s.worlds[neighbours(gate.i)[0]]; beyond.know = 1; gate.know = 1;
    expect(nearby(s).every(p => !s.worlds[p.i].coda)).toBe(true); expect(onReply(s, placeOf(gate, 0)).ok).toBe(false);
    s.field!.world = gate.i; s.field!.planet = 0; expect(nearby(s).some(p => p.i === beyond.i)).toBe(true); expect(nearby(s).every(p => s.worlds[p.i].coda)).toBe(true); expect(onReply(s, placeOf(beyond, 0)).ok).toBe(true);
  });
  it('there is one way across: our gate and the first one there', () => {
    const s = newGame(11, 'standard', true); s.study.done.push('long_ring'); s.stats.trips = 9; s.res.supply = 200; const gate = codaGate(s)!, all = s.worlds.filter(w => w.coda), team = s.crew.slice(0, 3); for (const w of all) w.know = 2;
    expect(launchReply(s, placeOf(gate), team, []).ok).toBe(true); const beyond = all.find(w => w !== gate)!, r = launchReply(s, placeOf(beyond), team, []); expect(r.ok).toBe(false); expect(r.ok ? '' : r.why).toContain(gate.name); expect(reachable(s).some(p => p.i === beyond.i)).toBe(false); expect(reachable(s).some(p => p.i === gate.i)).toBe(true);
    s.seen.coda_first = 1; run(s, { do: 'launch', world: gate.i, planet: 0, team: team.map(c => c.id), approach: 'quiet', kits: [] }); done(s); expect(s.field!.step).toBe('gate'); const list = onward(s); expect(list.some(p => p.i === beyond.i)).toBe(true); expect(list.every(p => s.worlds[p.i].coda)).toBe(true); expect(run(s, { do: 'go_on', world: beyond.i, planet: 0, approach: 'quiet' }).ok).toBe(true);
  });
});
describe('a gate where only a signal is in reach', () => {
  it('still stops the team there, and lets it go home', () => {
    const s = newGame(5, 'standard', true); s.stats.trips = 3; s.res.supply = 60; const w = s.worlds[s.flags.first_world]; survey(s, w, 0, 3); w.planets[0].left = 2;
    run(s, { do: 'launch', world: w.i, planet: 0, team: s.crew.slice(0, 3).map(c => c.id), approach: 'quiet', kits: [] }); s.field!.world = w.i; const near = signalNextDoor(s);
    for (const o of s.worlds) if (o !== near && o !== w) o.silent = true;
    for (const p of w.planets) p.left = 0; w.site = ''; w.minor = ''; s.field!.settled = true;
    done(s); expect(s.field!.step).toBe('gate'); expect(onward(s)).toEqual([]); expect(reaches(s, near)).toBe(true); expect(run(s, { do: 'come_home' })).toEqual({ ok: true });
  });
});
