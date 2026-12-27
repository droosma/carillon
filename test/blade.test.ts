// The call blade: whole until something breaks it, and whole again in its own time.
import { describe, expect, it } from 'vitest';
import { BAL } from '../src/content/balance.ts';
import { bladeBack, bladeOut, breakBlade, mendBlade } from '../src/core/blade.ts';
import { rollBand } from '../src/core/checks.ts';
import { forecast, newClash, tacticViews } from '../src/core/clash.ts';
import { ENCOUNTERS } from '../src/content/index.ts';
import { startScene } from '../src/core/scene.ts';
import { startRaid } from '../src/core/week.ts';
import { onReply, onward, optionViews, stageOf, teamOf, waysOut } from '../src/core/field.ts';
import { newGame, run, upgrade, VERSION, type Command } from '../src/core/game.ts';
import { continueFrom, play, type Style } from '../tools/bot.ts';
import { chargeTime, nextWindow } from '../src/core/income.ts';
import { survey } from '../src/core/map.ts';
import { now, weeks } from '../src/core/time.ts';
import { CAMPAIGN_LIMIT, skip } from './helpers.ts';
import type { Band, Clash, FoeId, GameState, TacticId, World } from '../src/core/types.ts';

const world = (s: GameState): World => s.worlds[s.flags.first_world];

describe('the call blade', () => {
  it('is whole everywhere in a new game', () => { const s = newGame(5); for (const w of s.worlds) w.planets.forEach((_, i) => expect(bladeOut(s, w, i), `${w.name} ${i}`).toBe(false)); expect(bladeOut(s, s.worlds.find(w => w.kind === 'home')!, 0)).toBe(false); });
  it('is out for three weeks once broken, on that planet only', () => { const s = newGame(5), w = world(s); breakBlade(s, w, 0); expect(bladeOut(s, w, 0)).toBe(true); expect(bladeBack(s, w, 0)).toBe(weeks(3)); expect(bladeOut(s, w, 1)).toBe(false); });
  it('is whole again when the time is up', () => { const s = newGame(5), w = world(s); breakBlade(s, w, 0); skip(s, weeks(3)); expect(bladeOut(s, w, 0)).toBe(false); expect(bladeBack(s, w, 0)).toBe(0); });
  it('does not break at the gate we look after', () => { const s = newGame(5), w = world(s); w.station = 1; breakBlade(s, w, 0); expect(bladeOut(s, w, 0)).toBe(false); breakBlade(s, w, 1); expect(bladeOut(s, w, 1)).toBe(true); });
  it('cannot be broken at home', () => { const s = newGame(5), home = s.worlds.find(w => w.kind === 'home')!; breakBlade(s, home, 0); expect(bladeOut(s, home, 0)).toBe(false); expect(home.planets[0]).not.toHaveProperty('blade'); });
  it('is whole in a game saved by version 7', () => { const s = newGame(5); s.version = 7; expect(upgrade(s)).toBe(true); expect(s.version).toBe(VERSION); expect(bladeOut(s, world(s), 0)).toBe(false); });
  it('has nothing at stake in a fight saved by version 7', () => { const s = atGate(), f = s.field!; f.step = 'clash'; f.clash = newClash(s, 'bailiffs', { danger: 1 }); s.version = 7; expect(upgrade(s)).toBe(true); expect(s.field!.clash!.blade).toBeUndefined(); expect(brokenHere(s)).toBe(false); });
  it('lets a team saved by version 7 go home from a mission and from a stop at a gate', () => {
    for (const step of ['between', 'gate'] as const) { const s = atGate(); s.field!.step = step; s.version = 7; expect(upgrade(s)).toBe(true); expect(comeHome(s).ok, step).toBe(true); expect(s.field!.step, step).not.toBe('shut'); }
  });
  it('stays broken in a saved game until it is mended', () => { const s = newGame(5); breakBlade(s, world(s), 0); const back = JSON.parse(JSON.stringify(s)) as GameState; expect(bladeOut(back, world(back), 0)).toBe(true); mendBlade(world(back), 0); expect(world(back).planets[0]).not.toHaveProperty('blade'); });
});

/** A team of three that has just done what it came for, at the gate of a system next to Earth. */
function atGate(seed = 5): GameState {
  const s = newGame(seed, 'standard', true); s.stats.trips = 3; s.res.supply = 60; const w = s.worlds[s.flags.first_world]; survey(s, w, 0, 3); w.planets[0].left = 2;
  expect(run(s, { do: 'launch', world: w.i, planet: 0, team: s.crew.slice(0, 3).map(c => c.id), approach: 'quiet', kits: [] })).toEqual({ ok: true }); done(s); return s;
}
/** Get through whatever happens there, without a scratch. */
function done(s: GameState): void {
  for (let i = 0; i < 60 && s.field && s.field.step !== 'gate' && s.field.step !== 'shut' && s.field.step !== 'over'; i++) {
    const f = s.field; for (const c of s.crew) if (f.team.includes(c.id)) { c.hp = c.maxHp; c.strain = Math.min(c.strain, 1); }
    if (f.step === 'between') run(s, { do: 'come_home' }); else if (f.step === 'clash') { f.clash!.over = 'won'; run(s, { do: 'field_next' }); } else if (f.run!.last) run(s, { do: 'field_next' }); else { let ok = false; for (const o of ['a', ...ids(s)]) if (run(s, { do: 'field_choose', option: o }).ok) { ok = true; break; } if (!ok) throw new Error('stuck'); }
  }
}
const ids = (s: GameState): string[] => optionViews(s, s.field!.run!, stageOf(s)).filter(o => o.open).map(o => o.id);
const breakHere = (s: GameState): void => breakBlade(s, s.worlds[s.field!.world], s.field!.planet);
const brokenHere = (s: GameState): boolean => bladeOut(s, s.worlds[s.field!.world], s.field!.planet);
const comeHome = (s: GameState) => run(s, { do: 'come_home' });
function shut(before: (s: GameState) => void = () => {}): GameState {
  const s = atGate(); breakHere(s); before(s); expect(comeHome(s)).toEqual({ ok: true }); expect(s.field!.step).toBe('shut'); return s;
}
const open = (s: GameState, how: 'mend' | 'home' | 'wait', lead?: string) => run(s, { do: 'open_gate', how, lead });
const way = (s: GameState, how: 'mend' | 'home' | 'wait') => waysOut(s).find(w => w.how === how)!;
const strains = (s: GameState): number[] => teamOf(s).map(c => c.strain);
const rest = (s: GameState): void => { for (const c of teamOf(s)) c.strain = 0; };
const report = (s: GameState): void => { done(s); expect(s.field!.step).toBe('over'); expect(s.field!.report).not.toBeNull(); };
function mendRolling(from: GameState, bands: Band[], at = 0): GameState {
  const o = way(from, 'mend').who![at];
  for (let seed = 1; seed < 1000; seed++) { const probe = structuredClone(from); probe.rng = seed; if (!bands.includes(rollBand(probe, o).band)) continue; const s = structuredClone(from); s.rng = seed; expect(open(s, 'mend', at ? o.lead.id : undefined)).toEqual({ ok: true }); return s; }
  throw new Error(`no roll for ${bands}`);
}

describe('at a shut gate', () => {
  it('stops there instead of going home, only while the blade is broken', () => {
    const s = shut(); expect(s.field!.report).toBeNull(); expect(s.crew.slice(0, 3).every(c => c.state === 'away')).toBe(true); expect(comeHome(s).ok).toBe(false);
    const whole = atGate(); expect(comeHome(whole).ok).toBe(true); expect(whole.field!.step).not.toBe('shut'); report(whole);
  });
  it('asks at once after the last situation, with no choice to go on', () => {
    const s = newGame(5, 'standard', true); s.stats.trips = 3; s.res.supply = 60; const w = s.worlds[s.flags.first_world]; run(s, { do: 'launch', world: w.i, planet: 0, team: s.crew.slice(0, 3).map(c => c.id), approach: 'quiet', kits: [] }); breakHere(s); done(s); expect(s.field!.step).toBe('shut');
  });
  it('is opened from home for one window and the noise of a quiet activation', () => {
    const s = shut(); expect(way(s, 'home').reply.ok).toBe(false); expect(open(s, 'home').ok).toBe(false); s.openings = 2; const echo = s.echo, openings = s.stats.openings;
    expect(open(s, 'home')).toEqual({ ok: true }); expect(s.openings).toBe(1); expect(s.echo).toBeGreaterThan(echo); expect(s.stats.openings).toBe(openings + 1); report(s);
  });
  it('is opened by the base when no window is charged, after a wait that costs strength', () => {
    const s = shut(rest); s.openings = 1; expect(open(s, 'wait').ok).toBe(false); s.openings = 0; s.charge = 0.5; const other = structuredClone(s); other.openings = 1; open(other, 'home');
    const owed = s.owed, echo = s.echo, wait = way(s, 'wait').wait!; expect(wait).toBeLessThanOrEqual(BAL.blade.waitMost); expect(open(s, 'wait')).toEqual({ ok: true }); expect(s.owed).toBe(owed + wait); expect(s.charge).toBe(0); expect(s.echo).toBeGreaterThan(echo);
    expect(strains(s)).toEqual(strains(other).map(n => n + BAL.blade.strain)); report(s);
  });
  it('can be waited out when the reactor gives no windows at all', () => {
    const s = shut(); s.lasting.gate_resting = now(s) + weeks(1); s.openings = 0; expect(nextWindow(s)).toBe(Infinity); const owed = s.owed; expect(open(s, 'wait')).toEqual({ ok: true }); expect(s.owed).toBe(owed + BAL.blade.waitMost); report(s);
  });
  it('can be mended, and then the team may go on', () => {
    const s = mendRolling(shut(rest), ['triumph', 'success']); expect(brokenHere(s)).toBe(false); expect(s.field!.step).toBe('gate');
    const to = onward(s).find(p => onReply(s, p, 'quiet').ok)!; expect(run(s, { do: 'go_on', world: to.i, planet: to.planet, approach: 'quiet' })).toEqual({ ok: true }); expect(s.field!.tried).toBeUndefined(); expect(s.field!.opened).toBeUndefined();
  });
  it('works this once after a setback, and costs the leader strain', () => {
    const from = shut(rest), lead = way(from, 'mend').who![0].lead.id, at = from.field!.team.indexOf(lead), other = structuredClone(from); other.openings = 1; open(other, 'home');
    const s = mendRolling(from, ['setback']); expect(brokenHere(s)).toBe(true); expect(s.field!.opened).toBe(true); expect(strains(s)).toEqual(strains(other).map((n, i) => n + (i === at ? 1 : 0))); report(s);
  });
  it('cannot be mended a second time after a failure, and another way is left', () => {
    const from = shut(rest), lead = way(from, 'mend').who![0].lead.id, s = mendRolling(from, ['failure']); expect(s.field!.step).toBe('shut'); expect(brokenHere(s)).toBe(true); expect(teamOf(s).map(c => c.strain)).toEqual(s.field!.team.map(id => (id === lead ? 1 : 0)));
    expect(way(s, 'mend').reply.ok).toBe(false); expect(open(s, 'mend').ok).toBe(false); expect(waysOut(s).some(w => w.reply.ok)).toBe(true); s.openings = 0; expect(open(s, 'wait')).toEqual({ ok: true }); report(s);
  });
  it('is mended by whoever the player puts in front', () => {
    const from = shut(rest), lead = way(from, 'mend').who![1].lead.id, s = mendRolling(from, ['failure'], 1); expect(teamOf(s).map(c => c.strain)).toEqual(s.field!.team.map(id => (id === lead ? 1 : 0)));
  });
  it('is not mended by somebody who is not there or cannot stand', () => {
    const s = shut(k => { const c = teamOf(k)[0]; c.hp = 0; k.field!.down[c.id] = 0; }), id = s.field!.team[0], rng = s.rng;
    for (const lead of ['nobody', id]) expect(open(s, 'mend', lead), lead).toEqual({ ok: false, why: 'They cannot do this one.' });
    expect(s.field!.tried).toBeUndefined(); expect(s.field!.down[id]).toBe(0); expect(s.rng).toBe(rng); expect(s.field!.step).toBe('shut');
  });
  it('gives no window back for the time the base spent opening it', () => {
    const s = shut(); s.openings = 0; s.charge = 0; const wait = way(s, 'wait').wait!; expect(open(s, 'wait')).toEqual({ ok: true }); report(s); s.field = null; s.queue = [];
    expect(nextWindow(s)).toBe(wait + chargeTime(s)); skip(s, wait); expect(s.openings).toBe(0); expect(s.charge).toBe(0); expect(s).not.toHaveProperty('drain'); skip(s, 1); expect(s.charge).toBeGreaterThan(0);
  });
  it('cannot be mended by a team that was driven back', () => {
    const s = shut(k => { k.field!.routed = true; }); expect(way(s, 'mend').reply).toEqual({ ok: false, why: 'They are still standing round it.' }); expect(open(s, 'mend').ok).toBe(false); s.openings = 1; expect(open(s, 'home').ok).toBe(true); done(s); expect(s.field!.report!.routed).toBe(true);
  });
  it('always leaves at least one way, whoever is there and however many windows there are', () => {
    for (let seed = 1; seed <= 200; seed++) {
      let n = seed; const roll = (k: number): number => (n = (n * 48271) % 2147483647) % k;
      const s = newGame(seed, 'standard', true); s.stats.trips = 3; s.res.supply = 200; s.openings = 1; const w = s.worlds[s.flags.first_world], pool = [...s.crew], team = Array.from({ length: 1 + roll(Math.min(3, pool.length)) }, () => pool.splice(roll(pool.length), 1)[0].id);
      expect(run(s, { do: 'launch', world: w.i, planet: 0, team, approach: 'quiet', kits: [] }), `seed ${seed}`).toEqual({ ok: true }); breakHere(s); s.field!.step = 'between'; s.field!.routed = roll(2) === 0; comeHome(s); expect(s.field!.step).toBe('shut');
      if (roll(2)) s.field!.tried = true; s.openings = roll(5); expect(waysOut(s).some(x => x.reply.ok), `seed ${seed}`).toBe(true);
    }
  });
  it('makes somebody who is down weaker by trying to mend or by waiting, not by being opened from home', () => {
    for (const [how, windows, more] of [['mend', 0, 1], ['wait', 0, 1], ['home', 1, 0]] as const) {
      const s = shut(k => { const c = teamOf(k)[0]; c.hp = 0; k.field!.down[c.id] = 0; }), id = s.field!.team[0]; s.openings = windows; expect(open(s, how), how).toEqual({ ok: true }); expect(s.field!.down[id], how).toBe(more);
    }
  });
  it('is not asked when nobody can stand', () => {
    const s = atGate(); breakHere(s); for (const c of teamOf(s)) c.hp = 0; expect(comeHome(s).ok).toBe(true); expect(s.field!.step).toBe('over');
  });
  it('is nothing to ask about anywhere else', () => { const s = atGate(); expect(waysOut(s)).toEqual([]); expect(open(s, 'home').ok).toBe(false); });
});

/** A fight with the wardens beside the gate, with a blade that takes two. */
function fighting(foe: FoeId = 'bailiffs'): GameState {
  const s = atGate(), f = s.field!; f.step = 'clash'; f.clash = newClash(s, foe, { danger: 1, blade: 2 }); f.clash.resolve = f.clash.full = 9; for (const c of teamOf(s)) { c.hp = c.maxHp = 9; c.strain = 0; } return s;
}
/** One round that ends the way we ask. */
function round(from: GameState, tactic: TacticId, band: Band): GameState {
  const v = tacticViews(from, from.field!.clash!, stageOf(from)).find(t => t.id === tactic)!;
  for (let seed = 1; seed < 1000; seed++) { const probe = structuredClone(from); probe.rng = seed; if (rollBand(probe, v.odds).band !== band) continue; const s = structuredClone(from); s.rng = seed; expect(run(s, { do: 'field_fight', tactic })).toEqual({ ok: true }); return s; }
  throw new Error(`no roll for ${band}`);
}
const clash = (s: GameState): Clash => s.field!.clash!;
const said = (s: GameState): string[] => clash(s).last!.changes.filter(c => c.kind === 'blade').map(c => c.text);

describe('a fight beside the call blade', () => {
  it('takes two from the blade on a failure, and breaks the blade of that planet', () => { const s = round(fighting(), 'flank', 'failure'); expect(clash(s).blade).toBe(0); expect(brokenHere(s)).toBe(true); expect(bladeOut(s, s.worlds[s.field!.world], s.field!.planet + 1)).toBe(false); expect(said(s)).toEqual(['The call blade is broken. Nobody opens this gate from here']); });
  it('takes one on a setback', () => { const s = round(fighting(), 'flank', 'setback'); expect(clash(s).blade).toBe(1); expect(brokenHere(s)).toBe(false); expect(said(s)).toEqual(['The call blade is hit']); });
  it('takes nothing on a success', () => { const s = round(fighting(), 'flank', 'success'); expect(clash(s).blade).toBe(2); expect(said(s)).toEqual([]); });
  it('takes nothing while the perimeter holds', () => { const s = round(fighting(), 'hold', 'failure'); expect(clash(s).blade).toBe(2); expect(brokenHere(s)).toBe(false); });
  it('breaks the blade when we are driven back, even holding', () => { const from = fighting(); clash(from).round = clash(from).rounds; const s = round(from, 'hold', 'success'); expect(clash(s).over).toBe('driven'); expect(brokenHere(s)).toBe(true); });
  it('breaks the blade when nobody is left standing', () => { const from = fighting(); const last = structuredClone(from); for (const p of teamOf(last).slice(1)) p.hp = 0; teamOf(last)[0].hp = 1; const out = round(last, 'hold', 'failure'); expect(clash(out).over).toBe('lost'); expect(brokenHere(out)).toBe(true); });
  it('is not gone for by a Custodian', () => { for (const id of ['jack', 'jack_shift'] as const) { const s = fighting(id); expect(clash(s).blade, id).toBeUndefined(); expect(brokenHere(round(s, 'hold', 'success')), id).toBe(false); } });
  it('does not change the chance to win', () => { const s = fighting(), bare = { ...clash(s) }; delete bare.blade; expect(forecast(s, clash(s), stageOf(s))).toBe(forecast(s, bare, stageOf(s))); });
});

describe('which fights have a blade', () => {
  /** The same team, in a fight that a situation on this planet starts. */
  function met(before: (s: GameState) => void = () => {}, episode = false, foe: FoeId = 'bailiffs'): Clash {
    const from = atGate(), at = from.field!;
    for (const e of ENCOUNTERS.filter(k => k.fight)) for (let seed = 1; seed <= 20; seed++) for (let i = 0; i < 6; i++) {
      const s = structuredClone(from), f = s.field!; s.rng = seed; f.run = startScene(s, e.id, stageOf(s), at.world, '', 0, at.planet); f.step = 'scene'; const option = ids(s)[i]; if (!option) break;
      f.run.episode = episode; before(s); if (run(s, { do: 'field_choose', option }).ok && f.clash?.foe === foe) return f.clash;
    }
    throw new Error('no fight');
  }
  it('has one in a fight with wardens on a planet', () => { expect(met().blade).toBe(BAL.blade.hits); expect(BAL.blade.hits).toBeGreaterThan(0); });
  it('has none in a fight with a Custodian', () => { expect(met(undefined, false, 'jack').blade).toBeUndefined(); });
  it('has none in the story', () => { expect(met(undefined, true).blade).toBeUndefined(); });
  it('has none where one of us lives', () => { expect(met(s => { s.worlds[s.field!.world].station = 1; }).blade).toBeUndefined(); });
  it('has none once the blade is out', () => { expect(met(breakHere).blade).toBeUndefined(); });
  it('has none in a raid', () => { const s = newGame(5, 'standard', true); startRaid(s, 'bailiffs'); expect(run(s, { do: 'muster', team: s.crew.slice(0, 3).map(c => c.id) })).toEqual({ ok: true }); expect(s.raid!.clash!.blade).toBeUndefined(); });
});

describe('the bots at a shut gate', () => {
  /** What a careful player does first at this gate. */
  function first(s: GameState): Command {
    let did: Command | undefined; continueFrom(structuredClone(s), 'steady', 1, { step: (_, c, ok) => { expect(ok, c.do).toBe(true); did ??= c; } }, s.week); return did!;
  }
  /** A shut gate where the best of them has about this chance to mend the blade. */
  function odds(from: number, to: number, windows: number): GameState {
    for (let seed = 1; seed <= 40; seed++) for (let craft = 0; craft <= 10; craft++) {
      const s = atGate(seed); for (const c of teamOf(s)) c.skill.craft = craft; breakHere(s); comeHome(s); if (s.field?.step !== 'shut') continue; s.openings = windows; const chance = way(s, 'mend').who![0].chance; if (chance >= from && chance <= to) return s;
    }
    throw new Error(`no gate with odds from ${from} to ${to}`);
  }
  const how = (s: GameState) => { const c = first(s); return c.do === 'open_gate' ? c.how : c.do; };
  it('mend when the odds are good, even with a window to spare', () => { expect(how(odds(65, 100, 1))).toBe('mend'); });
  it('mend on fair odds only when no window is charged and nobody is down', () => {
    expect(how(odds(50, 64, 0))).toBe('mend'); expect(how(odds(50, 64, 1))).toBe('home');
    const s = odds(50, 64, 0), c = teamOf(s)[0]; c.hp = 0; s.field!.down[c.id] = 0; expect(how(s)).toBe('wait');
  });
  it('have home open the gate on poor odds, or else wait', () => { expect(how(odds(0, 49, 1))).toBe('home'); expect(how(odds(0, 49, 0))).toBe('wait'); });
  for (const style of ['steady', 'eager', 'random'] as Style[]) for (let seed = 1; seed <= 5; seed++) it(`${style} ${seed} ends although every blade is broken`, () => {
    let shutGates = 0;
    const s = play(seed, style, 'standard', { step: (g, c, ok) => { if (c.do === 'open_gate') { expect(ok).toBe(true); shutGates++; } if (ok && (c.do === 'launch' || c.do === 'go_on')) breakHere(g); } });
    expect(s.ending).toBeTruthy(); expect(shutGates).toBeGreaterThan(0);
  }, CAMPAIGN_LIMIT);
});
