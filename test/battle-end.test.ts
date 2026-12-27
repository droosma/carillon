// The end of a battle: everything that follows is what follows a quick fight.
import { describe, expect, it } from 'vitest';
import { BAL } from '../src/content/balance.ts';
import { LAST_WORDS } from '../src/content/foes.ts';
import { endBattle } from '../src/core/battle/battle.ts';
import { HEXES, WAY_OUT } from '../src/core/battle/field.ts';
import { bladeOut, breakBlade, mendBlade } from '../src/core/blade.ts';
import { newClash, tacticViews } from '../src/core/clash.ts';
import { stageOf, survival, teamOf, thereOf, waysOut } from '../src/core/field.ts';
import { newGame, run } from '../src/core/game.ts';
import { survey } from '../src/core/map.ts';
import { optionViews, startScene } from '../src/core/scene.ts';
import type { Clash, GameState, TacticId } from '../src/core/types.ts';

type Outcome = Exclude<Clash['over'], ''>;
const OUTCOMES: Outcome[] = ['won', 'talked', 'fled', 'driven', 'lost'];
const TACTIC: Record<Outcome, TacticId> = { won: 'hold', talked: 'parley', fled: 'fallback', driven: 'hold', lost: 'hold' };

/** A team of three in front of the wardens, with something to lose and a blade at stake. */
function facing(): GameState {
  const s = newGame(5, 'standard', true); s.stats.trips = 3; s.res.supply = 60; const w = s.worlds[s.flags.first_world]; survey(s, w, 0, 3); w.planets[0].left = 2;
  expect(run(s, { do: 'launch', world: w.i, planet: 0, team: s.crew.slice(0, 3).map(c => c.id), approach: 'quiet', kits: [] })).toEqual({ ok: true });
  const f = s.field!; s.queue = []; f.step = 'clash'; f.clash = newClash(s, 'bailiffs', { danger: 1, blade: 2 }); f.haul = { res: { supply: 20, bellmetal: 8 }, relics: [], kits: ['rope', 'smoke'], study: 12, chords: 0 };
  for (const c of teamOf(s)) c.hp = c.maxHp = 9; teamOf(s)[0].role = 'advocate'; return s;
}
function ready(over: Outcome): GameState {
  const s = facing(), c = s.field!.clash!;
  if (over === 'won') c.resolve = 1;
  return s;
}
/** The same fight, fought as a quick one until it ends the way we ask. */
function quick(from: GameState, over: Outcome): GameState {
  const start = structuredClone(from);
  if (over === 'lost') { const [first, ...others] = teamOf(start); first.hp = 1; for (const p of others) p.hp = 0; }
  if (over === 'driven') start.field!.clash!.round = start.field!.clash!.rounds;
  expect(tacticViews(start, start.field!.clash!, stageOf(start)).some(v => v.id === TACTIC[over] && v.open), over).toBe(true);
  for (let seed = 1; seed < 2000; seed++) { const s = structuredClone(start); s.rng = seed; expect(run(s, { do: 'field_fight', tactic: TACTIC[over] })).toEqual({ ok: true }); if (s.field!.clash!.over === over && (over !== 'fled' || s.field!.clash!.blade === from.field!.clash!.blade)) return s; }
  throw new Error(`no quick fight ends ${over}`);
}
/** The same fight, led on the ground. Winning is played, the other ends come with later rules. */
function led(from: GameState, over: Outcome): GameState {
  const start = structuredClone(from); expect(run(start, { do: 'lead' })).toEqual({ ok: true });
  if (over !== 'won') {
    if (over === 'lost') for (const p of teamOf(start)) p.hp = 0;
    start.field!.clash!.over = over; endBattle(start, start.field!.team[0]); return start;
  }
  const b = start.field!.clash!.battle!, [shooter] = b.who.filter(p => p.side === 'ours'), [target] = b.who.filter(p => p.side === 'theirs');
  b.field.kind = HEXES.map(() => 0); b.resolve = 1;
  for (let seed = 1; seed < 2000; seed++) { const s = structuredClone(start); s.rng = seed; expect(run(s, { do: 'battle', act: { a: 'shoot', who: shooter.id, at: target.id } }).ok).toBe(true); if (s.field!.clash!.over === 'won') return s; }
  throw new Error('no shot wins');
}

const clash = (s: GameState): Clash => s.field!.clash!;
/** What the end of the fight left, whatever happened on the way to it. */
const left = (s: GameState) => ({
  haul: s.field!.haul, blade: clash(s).blade, broken: bladeOut(s, s.worlds[s.field!.world], s.field!.planet), down: over(s) === 'lost' ? Object.keys(s.field!.down).sort() : [],
  said: clash(s).last!.changes.filter(c => c.kind === 'blade' || c.kind === 'haul'), supply: s.res.supply, escheat: s.powers.escheat,
});
const over = (s: GameState): Clash['over'] => clash(s).over;
function next(s: GameState) {
  s.rng = 7; expect(run(s, { do: 'field_next' })).toEqual({ ok: true }); const f = s.field!;
  return { step: f.step, node: f.run?.node, haul: f.haul, title: f.report?.title, routed: f.report?.routed, clash: f.clash };
}

describe('the end of a battle', () => {
  for (const how of OUTCOMES) it(`${how}: leaves what a quick fight leaves, and goes on as it does`, () => {
    const from = ready(how), a = quick(from, how), b = led(from, how);
    expect(over(b)).toBe(how);
    expect(left(b)).toEqual(left(a));
    expect(left(b).broken).toBe(how === 'driven' || how === 'lost');
    const after = next(b); expect(after).toEqual(next(a)); expect(after.clash).toBeNull();
  });

  for (const how of OUTCOMES) it(`${how}: has last words`, () => {
    const s = led(ready(how), how), last = clash(s).last!, name = teamOf(s).find(p => p.id === last.lead)!.short;
    expect(LAST_WORDS[how]).toHaveLength(3);
    expect(LAST_WORDS[how]).toContain(last.lines![0]);
    expect(last.text.startsWith(last.lines![0].replace('{lead}', name))).toBe(true);
    expect(last.who).toEqual({ lead: last.lead });
    expect(last).not.toHaveProperty('tactic');
  });

  it('leaves a blade alone that nobody was after', () => {
    for (const how of ['driven', 'lost'] as const) {
      const from = ready(how); delete clash(from).blade; const s = led(from, how);
      expect(left(s).broken, how).toBe(false);
    }
  });

  it('breaks the blade when the wardens have taken all it can take, however the battle ends', () => {
    const from = ready('talked'); clash(from).blade = 0;
    expect(left(led(from, 'talked')).broken).toBe(true);
  });
});

describe('a story scene that began the fight', () => {
  for (const [how, node] of [['won', 'held'], ['talked', 'held'], ['fled', 'stripped'], ['driven', 'stripped']] as const) it(`goes on at ${node} when it is ${how}`, () => {
    const from = ready(how), f = from.field!;
    f.run = startScene(from, 'distraint', stageOf(from)); Object.assign(f.clash!, { win: 'held', lose: 'stripped' }); delete f.clash!.blade;
    const a = quick(from, how), b = led(from, how), after = next(b);
    expect(after).toEqual(next(a)); expect(after).toMatchObject({ step: 'scene', node, clash: null });
  });
});

/** A led battle with three, out of which these have left through the gate, the way it is done on the ground. */
function apart(gone: number[] = [0], before: (s: GameState) => void = () => {}): GameState {
  const s = facing(); for (const p of teamOf(s)) p.strain = 0; before(s);
  expect(run(s, { do: 'lead' })).toEqual({ ok: true });
  for (const i of gone) {
    const who = s.field!.team[i], p = clash(s).battle!.who.find(q => q.id === who)!; p.at = WAY_OUT[0];
    expect(run(s, { do: 'battle', act: { a: 'leave', who } })).toMatchObject({ ok: true });
  }
  return s;
}
/** Their last turn. The blade has been standing until now. */
function driven(s: GameState): GameState {
  clash(s).battle!.turn = 12; expect(run(s, { do: 'battle', act: { a: 'end' } })).toMatchObject({ ok: true }); expect(over(s)).toBe('driven'); return s;
}
function atShutGate(gone: number[] = [0], before: (s: GameState) => void = () => {}): GameState {
  const s = driven(apart(gone, before)); expect(run(s, { do: 'field_next' })).toEqual({ ok: true }); expect(s.field!.step).toBe('shut'); return s;
}
const wait = (s: GameState): void => { s.openings = 0; expect(run(s, { do: 'open_gate', how: 'wait' })).toEqual({ ok: true }); };
/** Read and answer whatever the way home brings. */
function home(s: GameState): void {
  for (let i = 0; i < 20 && s.field!.step === 'scene'; i++) {
    if (s.field!.run!.last) run(s, { do: 'field_next' }); else for (const o of optionViews(s, s.field!.run!, stageOf(s)).filter(o => o.open)) if (run(s, { do: 'field_choose', option: o.id }).ok) break;
  }
  expect(s.field!.step).toBe('over');
}
const ids = (list: { id: string }[]): string[] => list.map(p => p.id);

describe('whoever left a battle through the gate', () => {
  it('is not at the shut gate: only the two others wait, pay and can mend', () => {
    const s = atShutGate(), [gone, ...others] = s.field!.team, before = teamOf(s).map(p => p.strain);
    expect(ids(thereOf(s))).toEqual(others);
    expect(ids(waysOut(s)[0].who!.map(o => o.lead)).sort()).toEqual([...others].sort());
    const mending = structuredClone(s); mending.field!.routed = false;
    expect(run(mending, { do: 'open_gate', how: 'mend', lead: gone })).toEqual({ ok: false, why: 'They cannot do this one.' });
    wait(s);
    expect(teamOf(s).map((p, i) => p.strain - before[i])).toEqual([0, BAL.blade.strain, BAL.blade.strain]);
  });

  it('is untouched by the waiting that weakens whoever is down', () => {
    const s = atShutGate([0], k => { teamOf(k)[1].hp = 0; }), down = s.field!.team[1], person = () => teamOf(s)[0];
    const before = structuredClone(person()), now = survival(s, teamOf(s)[1]).chance;
    expect(survival(s, teamOf(s)[1], 1).chance).toBeLessThan(now);
    wait(s);
    expect(s.field!.down[down]).toBe(1);
    expect({ hp: person().hp, strain: person().strain }).toEqual({ hp: before.hp, strain: before.strain });
  });

  it('does not get weaker when they were carried through', () => {
    const s = apart([], k => { teamOf(k)[1].hp = 0; }), [carrier, down] = s.field!.team, b = clash(s).battle!;
    const p = b.who.find(q => q.id === carrier)!, q = b.who.find(k => k.id === down)!; p.at = WAY_OUT[0]; p.carries = down; q.at = p.at;
    expect(run(s, { do: 'battle', act: { a: 'leave', who: carrier } })).toMatchObject({ ok: true });
    driven(s); expect(run(s, { do: 'field_next' })).toEqual({ ok: true }); expect(s.field!.through).toEqual([carrier, down]);
    wait(s); expect(s.field!.down[down]).toBe(0);
  });

  it('is in the same report as the others, once', () => {
    const s = atShutGate(), team = [...s.field!.team]; for (const p of teamOf(s)) p.hp = 5;
    wait(s); home(s);
    expect(s.field!.team).toEqual(team); expect(teamOf(s).map(p => p.state)).toEqual(['hurt', 'hurt', 'hurt']);
    for (const p of teamOf(s)) expect(s.field!.report!.lines.filter(l => l.text.startsWith(`${p.short}: in bed`)), p.short).toHaveLength(1);
  });

  it('comes back when the battle is won, and the trip goes on with three', () => {
    const from = apart(); from.field!.stages = 3; clash(from).battle!.field.kind = HEXES.map(() => 0); clash(from).battle!.resolve = 1;
    const b = clash(from).battle!, shooter = b.who.find(p => p.side === 'ours' && !p.out)!, target = b.who.find(p => p.side === 'theirs')!;
    for (let seed = 1; seed < 2000; seed++) {
      const s = structuredClone(from); s.rng = seed; expect(run(s, { do: 'battle', act: { a: 'shoot', who: shooter.id, at: target.id } }).ok).toBe(true);
      if (over(s) !== 'won') continue;
      expect(run(s, { do: 'field_next' })).toEqual({ ok: true }); expect(s.field!.step).toBe('between');
      expect(s.field!.through).toBeUndefined(); expect(thereOf(s)).toHaveLength(3); return;
    }
    throw new Error('no shot wins');
  });

  it('is home too when auto resolve ends badly with the blade broken', () => {
    const from = apart(); clash(from).blade = clash(from).battle!.blade = 0;
    for (let seed = 1; seed < 2000; seed++) {
      const s = structuredClone(from); s.rng = seed; expect(run(s, { do: 'auto' })).toEqual({ ok: true });
      if (over(s) === 'won' || over(s) === 'talked') { expect(s.field!.through).toBeUndefined(); continue; }
      expect(s.field!.through).toEqual([s.field!.team[0]]); return;
    }
    throw new Error('auto resolve never ends badly');
  });

  it('stays home through the rest of a trip that goes on: no scene, no next battle, no gate further on', () => {
    const from = apart([0]); from.field!.run = startScene(from, 'distraint', stageOf(from)); Object.assign(clash(from), { win: 'held', lose: 'stripped' });
    const s = driven(from), gone = s.field!.team[0];
    expect(run(s, { do: 'field_next' })).toEqual({ ok: true }); expect(s.field!.step).toBe('scene');
    expect(ids(stageOf(s).team)).not.toContain(gone); expect(Object.values(s.field!.run!.cast)).not.toContain(gone);
    const next = structuredClone(s); next.field!.step = 'clash'; next.field!.clash = newClash(next, 'bailiffs', { danger: 1 });
    expect(run(next, { do: 'lead' })).toEqual({ ok: true }); expect(ids(clash(next).battle!.who.filter(p => p.side === 'ours'))).toEqual(s.field!.team.slice(1));
    const quickly = structuredClone(s); quickly.field!.step = 'clash'; quickly.field!.clash = newClash(quickly, 'bailiffs', { danger: 1 });
    expect(run(quickly, { do: 'field_fight', tactic: 'hold' })).toEqual({ ok: true }); expect(quickly.field!.opened).toBeUndefined(); expect(over(quickly)).toBe('');
    s.field!.step = 'between'; s.field!.routed = false; mendBlade(s.worlds[s.field!.world], s.field!.planet);
    expect(run(s, { do: 'come_home' })).toEqual({ ok: true }); expect(s.field!.step).not.toBe('gate');
  });

  it('pays for fleeing a story fight when nobody is out there to play how it was lost', () => {
    const s = apart([0], k => { k.field!.run = startScene(k, 'distraint', stageOf(k)); Object.assign(clash(k), { win: 'held', lose: 'stripped' }); delete clash(k).blade; });
    Object.assign(clash(s), { harm: 9, resolve: 99, rounds: 40 });
    breakBlade(s, s.worlds[s.field!.world], s.field!.planet);
    for (let seed = 1; seed < 2000; seed++) {
      const k = structuredClone(s); k.rng = seed; expect(run(k, { do: 'auto' })).toEqual({ ok: true });
      if (over(k) !== 'fled' || teamOf(k).slice(1).some(p => p.hp > 0)) continue;
      expect(k.field!.haul.res.supply).toBe(Math.floor(20 * BAL.clash.keepFled));
      expect(clash(k).last!.changes.filter(c => c.kind === 'haul').map(c => c.text)).toEqual(['A quarter of what you carried is left behind']);
      expect(run(k, { do: 'field_next' })).toEqual({ ok: true }); expect(k.field!.step).toBe('over'); return;
    }
    throw new Error('auto resolve never leaves the two lying');
  });

  it('gives their part in a scene to somebody who can stand', () => {
    const s = driven(apart([0], k => { teamOf(k)[1].hp = 0; const f = k.field!; f.run = startScene(k, 'distraint', stageOf(k)); f.run.cast = { hands: f.team[0] }; Object.assign(clash(k), { win: 'held', lose: 'stripped' }); }));
    expect(s.field!.run!.cast.hands).toBe(s.field!.team[2]);
  });
});
