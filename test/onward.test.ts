import { describe, expect, it } from 'vitest';
import { BAL } from '../src/content/balance.ts';
import { reachable } from '../src/core/adviser.ts';
import { onward, onReply, launchReply, tripCost } from '../src/core/field.ts';
import { newGame, run } from '../src/core/game.ts';
import { codaGate, placeOf, survey } from '../src/core/map.ts';
import type { GameState, World } from '../src/core/types.ts';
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
describe('between two galaxies', () => {
  it('says at a gate how the way home really goes', () => {
    const s = newGame(11, 'standard', true), gate = codaGate(s)!, beyond = s.worlds.find(w => w.coda && w !== gate)!, ours = s.worlds[s.flags.first_world];
    expect(atGateText(s, ours)).toBe('One address leads home. But a gate answers to any address, and there are others in the book.');
    expect(atGateText(s, gate)).toBe('From here a single call reaches home, and only from here. But every other gate of this galaxy answers too.');
    expect(atGateText(s, beyond)).toBe('Home is two calls away: back to the first gate, and on from there. Every other gate of this galaxy answers too.');
  });
  it('there is one way across: our gate and the first one there', () => {
    const s = newGame(11, 'standard', true); s.study.done.push('long_ring'); s.stats.trips = 9; s.res.supply = 200; const gate = codaGate(s)!, all = s.worlds.filter(w => w.coda), team = s.crew.slice(0, 3); for (const w of all) w.know = 2;
    expect(launchReply(s, placeOf(gate), team, []).ok).toBe(true); const beyond = all.find(w => w !== gate)!, r = launchReply(s, placeOf(beyond), team, []); expect(r.ok).toBe(false); expect(r.ok ? '' : r.why).toContain(gate.name); expect(reachable(s).some(p => p.i === beyond.i)).toBe(false); expect(reachable(s).some(p => p.i === gate.i)).toBe(true);
    s.seen.coda_first = 1; run(s, { do: 'launch', world: gate.i, planet: 0, team: team.map(c => c.id), approach: 'quiet', kits: [] }); done(s); expect(s.field!.step).toBe('gate'); const list = onward(s); expect(list.some(p => p.i === beyond.i)).toBe(true); expect(list.every(p => s.worlds[p.i].coda)).toBe(true); expect(run(s, { do: 'go_on', world: beyond.i, planet: 0, approach: 'quiet' }).ok).toBe(true);
  });
});
