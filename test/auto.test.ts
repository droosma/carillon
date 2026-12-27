import { describe, expect, it } from 'vitest';
import { FOES, TACTICS } from '../src/content/foes.ts';
import { autoChance, sensibleTactic } from '../src/core/battle/auto.ts';
import { BLADE_BROKEN } from '../src/core/battle/gate.ts';
import { newClash } from '../src/core/clash.ts';
import { stageOf, teamOf } from '../src/core/field.ts';
import { newGame, run } from '../src/core/game.ts';
import { survey } from '../src/core/map.ts';
import { fill } from '../src/core/text.ts';
import type { Change, Clash, GameState } from '../src/core/types.ts';
import { play } from '../tools/bot.ts';
import { CAMPAIGN_LIMIT } from './helpers.ts';

function facing(seed = 1): GameState {
  const s = newGame(5, 'standard', true); s.stats.trips = 3; s.res.supply = 60; const w = s.worlds[s.flags.first_world]; survey(s, w, 0, 3); w.planets[0].left = 2;
  expect(run(s, { do: 'launch', world: w.i, planet: 0, team: s.crew.slice(0, 3).map(c => c.id), approach: 'quiet', kits: [] })).toEqual({ ok: true });
  const f = s.field!; s.queue = []; f.step = 'clash'; f.clash = newClash(s, 'bailiffs', { danger: 2, blade: 2 }); f.haul = { res: { supply: 20, bellmetal: 8 }, relics: [], kits: ['rope', 'smoke'], study: 12, chords: 0 };
  teamOf(s)[0].role = 'advocate'; s.rng = seed * 977; return s;
}
const clash = (s: GameState): Clash => s.field!.clash!;
const won = (s: GameState): boolean => clash(s).over === 'won' || clash(s).over === 'talked';
function auto(from: GameState): GameState { const s = structuredClone(from); expect(run(s, { do: 'auto' })).toEqual({ ok: true }); return s; }
function byHand(from: GameState): { s: GameState; changes: Change[] } {
  const s = structuredClone(from), changes: Change[] = [];
  while (!clash(s).over) { expect(run(s, { do: 'field_fight', tactic: sensibleTactic(s, clash(s), stageOf(s)) })).toEqual({ ok: true }); changes.push(...clash(s).last!.changes); }
  return { s, changes };
}
function next(from: GameState) {
  const s = structuredClone(from); s.rng = 7; expect(run(s, { do: 'field_next' })).toEqual({ ok: true }); const f = s.field!;
  return { step: f.step, haul: f.haul, title: f.report?.title, routed: f.report?.routed, clash: f.clash };
}
function halfway(seed = 1): GameState {
  const s = facing(seed); expect(run(s, { do: 'lead' })).toEqual({ ok: true });
  const c = clash(s), b = c.battle!, warden = b.who.find(p => p.side === 'theirs')!;
  b.turn = 4; b.resolve = Math.ceil(b.full / 2); c.resolve = Math.ceil((c.full * b.resolve) / b.full); warden.hp! -= 1;
  expect(c.resolve).toBeLessThan(c.full); expect(c.over).toBe('');
  return s;
}
const SENTENCES = Object.values(TACTICS).flatMap(t => [...t.good, ...t.bad]);
function sentences(s: GameState): number {
  let rest = clash(s).last!.text, n = 0;
  for (const line of SENTENCES) for (const p of teamOf(s)) { const said = fill(line, { lead: p }); while (rest.includes(said)) { rest = rest.replace(said, ''); n++; } }
  expect([FOES.bailiffs.broken, FOES.bailiffs.talked, FOES.bailiffs.routed, '']).toContain(rest.trim());
  return n;
}
function campaignFights(seeds: number, difficulty: GameState['difficulty'] = 'standard'): GameState[] {
  const fights: GameState[] = [];
  for (let seed = 1; seed <= seeds; seed++) play(seed, 'steady', difficulty, { step: (g, _, ok) => { const c = g.field?.clash; if (ok && g.field?.step === 'clash' && c && !c.over && !c.last) fights.push(structuredClone(g)); } });
  return fights;
}
function reallyWon(from: GameState): number {
  let n = 0;
  for (let seed = 1; seed <= 300; seed++) if (won(auto({ ...structuredClone(from), rng: seed * 977 }))) n++;
  return n / 3;
}

function through(from: GameState, ...gone: number[]): GameState {
  for (const i of gone) { const p = clash(from).battle!.who.find(q => q.id === from.field!.team[i])!; p.out = 'left'; p.actions = 0; }
  return from;
}
const person = (s: GameState, i: number) => teamOf(s)[i];
function named(s: GameState, i: number): boolean {
  const last = clash(s).last!, p = person(s, i), said = [last.text, ...last.changes.map(c => c.text), ...last.lines!.map(line => fill(line, { lead: byLead(s) }))].join(' ');
  return last.lead === p.id || new RegExp(`\\b${p.short}\\b`).test(said);
}
const byLead = (s: GameState) => teamOf(s).find(p => p.id === clash(s).last!.lead)!;

describe('the chance shown before auto resolve', () => {
  it('is within 8 of what is really won, for each of 40 fights of a campaign', () => {
    const all = campaignFights(8), fights = Array.from({ length: 40 }, (_, i) => all[Math.floor((i * all.length) / 40)]);
    expect(all.length).toBeGreaterThanOrEqual(40);
    let doubtful = 0;
    for (const [i, from] of fights.entries()) {
      const really = reallyWon(from);
      expect(Math.abs(autoChance(from) - really), `fight ${i}: shown ${autoChance(from)}, won ${really}`).toBeLessThanOrEqual(8);
      if (really < 90) doubtful++;
    }
    expect(doubtful).toBeGreaterThan(3);
  }, CAMPAIGN_LIMIT * 3);

  it('is within 8 halfway a battle too', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const from = halfway(seed);
      expect(Math.abs(autoChance(from) - reallyWon(from))).toBeLessThanOrEqual(8);
    }
  });

  it('is the same for the same moment, and asking changes nothing', () => {
    for (const from of [facing(), halfway()]) {
      const before = structuredClone(from), said = autoChance(from);
      expect(autoChance(from)).toBe(said);
      expect(from).toEqual(before);
    }
  });

  it('is quick to work out', () => {
    const from = facing(), start = performance.now();
    for (let i = 0; i < 20; i++) autoChance(from);
    console.log(`autoChance: ${((performance.now() - start) / 20).toFixed(1)} ms`);
  });
});

describe('auto resolve', () => {
  it('ends a fight that is about to begin, with the haul and the next step of a quick fight', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const from = facing(seed), a = auto(from), b = byHand(from).s;
      expect(clash(a).over).not.toBe('');
      expect(clash(a).over).toBe(clash(b).over);
      expect(a.field!.haul).toEqual(b.field!.haul);
      expect(a.res).toEqual(b.res);
      expect(teamOf(a)).toEqual(teamOf(b));
      expect(a.flags.fought).toBe(1);
      expect(next(a)).toEqual(next(b));
    }
  });

  it('takes over a battle halfway, and the resolve that was gone stays gone', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const from = halfway(seed), left = clash(from).resolve, s = auto(from);
      expect(left).toBeLessThan(clash(from).full);
      expect(clash(s).over).not.toBe('');
      expect(clash(s).battle).toBeUndefined();
      expect(clash(s).resolve).toBeLessThanOrEqual(left);
      expect(next(s).clash).toBeNull();
    }
  });

  it('has less time the later it takes over a battle', () => {
    const early = halfway(), late = structuredClone(early); clash(late).battle!.turn = 12;
    expect(autoChance(late)).toBeLessThan(autoChance(early));
  });

  it('tells it in at most three sentences, with no change twice', () => {
    let most = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const s = auto(seed % 2 ? facing(seed) : halfway(seed)), last = clash(s).last!, texts = last.changes.map(c => c.text), n = sentences(s);
      expect(n).toBeGreaterThan(0); expect(n).toBeLessThanOrEqual(3); most = Math.max(most, n);
      expect(new Set(texts).size).toBe(texts.length);
      expect(texts.filter(t => t.startsWith('They lose')).length).toBeLessThanOrEqual(1);
      expect(last).not.toHaveProperty('tactic');
    }
    expect(most).toBe(3);
  });

  it('gives the voice only sentences that are true of the one it names', () => {
    let shorter = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const s = auto(seed % 2 ? facing(seed) : halfway(seed)), last = clash(s).last!, lead = teamOf(s).find(p => p.id === last.who!.lead)!;
      expect(last.lead).toBe(lead.id);
      for (const line of last.lines!) expect(last.text).toContain(fill(line, { lead }));
      const spoken = last.lines!.filter(line => SENTENCES.includes(line)).length;
      expect(spoken).toBeGreaterThan(0);
      if (spoken < sentences(s)) shorter++;
    }
    expect(shorter).toBeGreaterThan(0);
  });

  it('adds up what all rounds changed, and keeps the latest state of each person in its real order', () => {
    const total = (list: Change[], what: RegExp) => list.reduce((n, c) => n + Number(c.text.match(what)?.[1] ?? 0), 0);
    const hurt = (c: Change) => c.text.match(/^(.+) is (?:down|wounded \(.*\))$/)?.[1];
    const stateOf = (list: Change[]) => list.filter(c => !/^(They lose|Echo \+)/.test(c.text)).map(c => c.text);
    const latest = (list: Change[]) => { const key = (c: Change) => hurt(c) ?? (c.kind === 'blade' ? 'blade' : c.text); return list.filter((c, i) => !list.slice(i + 1).some(d => key(d) === key(c))); };
    let echoes = 0, wounds = 0, blades = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const from = facing(seed); teamOf(from)[1].role = 'wright'; teamOf(from)[2].role = 'listener';
      const a = auto(from), b = byHand(from), told = clash(a).last!.changes, all = b.changes;
      expect(total(told, /^They lose (\d+)/)).toBe(total(all, /^They lose (\d+)/));
      expect(total(told, /^Echo \+(\d+)/)).toBe(total(all, /^Echo \+(\d+)/));
      expect(stateOf(told)).toEqual(stateOf(latest(all)));
      for (const p of teamOf(a)) {
        const lines = told.filter(c => hurt(c) === p.short); if (!lines.length) continue;
        expect(lines).toHaveLength(1);
        if (!all.some(c => c.text === `${p.short} is patched up`)) expect(lines[0].text).toBe(p.hp > 0 ? `${p.short} is wounded (${p.hp} of ${p.maxHp})` : `${p.short} is down`);
        wounds++;
      }
      echoes += total(told, /^Echo \+(\d+)/);
      blades += told.filter(c => c.kind === 'blade').length;
      expect(told.filter(c => c.kind === 'blade').length).toBeLessThanOrEqual(1);
    }
    expect(Math.min(echoes, wounds, blades)).toBeGreaterThan(0);
  });

  it('is refused when there is no fight, or it is over', () => {
    const no = { ok: false, why: 'There is no fight.' };
    expect(run(newGame(1), { do: 'auto' })).toEqual(no);
    const s = auto(facing()), before = structuredClone(s);
    expect(run(s, { do: 'auto' })).toEqual(no);
    expect(s).toEqual(before);
    expect(autoChance(s)).toBe(0);
  });

  it('wins as often as the chance says and as the bot does, for the teams of a campaign', () => {
    const fights = campaignFights(4);
    expect(fights.length).toBeGreaterThan(10);
    let autos = 0, bots = 0, said = 0;
    for (const from of fights) {
      said += autoChance(from);
      for (let seed = 1; seed <= 300; seed++) {
        const start = { ...structuredClone(from), rng: seed * 977 };
        if (won(auto(start))) autos++;
        if (won(byHand(start).s)) bots++;
      }
    }
    expect(autos).toBe(bots);
    expect(Math.abs(autos / (3 * fights.length) - said / fights.length)).toBeLessThanOrEqual(6);
  }, CAMPAIGN_LIMIT * 3);
});

describe('auto resolve with somebody through the gate', () => {
  it('never wounds, shakes or names the one who is through', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const gone = seed % 3, from = through(halfway(seed), gone), s = auto(from);
      expect(clash(s).over).not.toBe('');
      expect(person(s, gone)).toEqual(person(from, gone));
      expect(named(s, gone), clash(s).last!.text).toBe(false);
    }
  });

  it('does not touch somebody who was carried through', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const from = through(halfway(seed), 1); person(from, 1).hp = 0;
      const s = auto(from);
      expect(person(s, 1)).toEqual(person(from, 1));
      expect(named(s, 1)).toBe(false);
    }
  });

  it('shows the chance of the two who are left', () => {
    let all = 0, two = 0;
    for (let seed = 1; seed <= 5; seed++) {
      const from = through(halfway(seed), 0), shown = autoChance(from);
      expect(Math.abs(shown - reallyWon(from))).toBeLessThanOrEqual(8);
      all += autoChance(halfway(seed)); two += shown;
    }
    expect(two).toBeLessThan(all);
  });

  it('ends with one person left, and names nobody else', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const from = through(halfway(seed), 0, 1), s = auto(from);
      expect(clash(s).over).not.toBe('');
      expect(clash(s).last!.lead).toBe(person(s, 2).id);
      for (const i of [0, 1]) { expect(person(s, i)).toEqual(person(from, i)); expect(named(s, i)).toBe(false); }
    }
  });

  it('is fled, and not lost, when the one who is left goes down, and the others get home past a broken blade', () => {
    let fell = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const from = through(halfway(seed), 0, 1); person(from, 2).hp = 1;
      const s = auto(from);
      expect(clash(s).over).not.toBe('lost');
      if (person(s, 2).hp > 0) continue;
      fell++;
      expect(clash(s).over).toBe('fled');
      expect(s.field!.down).toHaveProperty(person(s, 2).id);
      expect(s.field!.haul.res.supply).toBe(15);
      expect(run(s, { do: 'field_next' })).toEqual({ ok: true });
      expect(s.field!.step).not.toBe('shut');
    }
    expect(fell).toBeGreaterThan(0);
  });

  it('says once that the blade broke before', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const from = halfway(seed); clash(from).blade = clash(from).battle!.blade = 0;
      const s = auto(from);
      expect(clash(s).last!.changes.filter(c => c.text === BLADE_BROKEN)).toHaveLength(1);
      expect(clash(s).last!.changes.filter(c => c.kind === 'blade')).toHaveLength(1);
    }
  });

  it('is as before when nobody is through', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const from = halfway(seed), quickly = structuredClone(from); delete clash(quickly).battle; clash(quickly).rounds = 3;
      const a = auto(from), b = byHand(quickly).s;
      expect(clash(a).over).toBe(clash(b).over);
      expect(a.field).toEqual({ ...b.field!, clash: clash(a) });
      expect(teamOf(a)).toEqual(teamOf(b));
      expect(a.res).toEqual(b.res);
      expect(a.rng).toBe(b.rng);
    }
  });
});
