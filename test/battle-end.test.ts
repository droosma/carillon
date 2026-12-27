// The end of a battle: everything that follows is what follows a quick fight.
import { describe, expect, it } from 'vitest';
import { LAST_WORDS } from '../src/content/foes.ts';
import { endBattle } from '../src/core/battle/battle.ts';
import { HEXES } from '../src/core/battle/field.ts';
import { bladeOut } from '../src/core/blade.ts';
import { newClash, tacticViews } from '../src/core/clash.ts';
import { stageOf, teamOf } from '../src/core/field.ts';
import { newGame, run } from '../src/core/game.ts';
import { survey } from '../src/core/map.ts';
import { startScene } from '../src/core/scene.ts';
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
