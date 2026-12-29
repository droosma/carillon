import { BAL } from '../../content/balance.ts';
import { closing, fight, tacticViews } from '../clash.ts';
import { fieldFight, stageOf, thereOf } from '../field.ts';
import { carried } from '../mods.ts';
import { able, byId } from '../people.ts';
import { fill } from '../text.ts';
import { BLADE_BROKEN } from './gate.ts';
import { noise } from './loud.ts';
import type { Stage } from '../scene.ts';
import type { Change, Clash, Crew, GameState, Reply, TacticId } from '../types.ts';

const HURT = 0.55, TRIES = 150, OTHER_DICE = 0x5bd1e995;

export function sensibleTactic(s: GameState, c: Clash, st: Stage & { team: Crew[] }, views = tacticViews(s, c, st)): TacticId {
  const team = able(st.team), hp = team.reduce((n, p) => n + p.hp, 0), left = c.rounds - c.round + 1;
  const open = views.filter(v => v.open);
  const worth = (t: (typeof open)[number]): number => {
    const p = t.odds.chance / 100, fail = 1 - p, down = t.odds.lead.hp <= c.harm ? 1.6 : 1;
    if (t.id === 'parley') return p * (c.resolve + 0.4) - fail * 0.6;
    if (t.id === 'patch') return team.some(m => m.hp === 1) && left > 2 ? p * 1.1 : -1;
    if (t.id === 'fallback') return hp <= team.length || (left === 1 && c.resolve > 2) ? 1 : -2;
    const hits = Math.min(c.resolve, t.hits);
    return p * hits + fail * 0.4 * hits - fail * 0.6 * (c.harm + (t.id === 'assault' ? 1 : 0)) * HURT * down - (t.id === 'hold' ? 0 : fail * 0.4 * HURT) + (t.id === 'flank' && left > 1 ? 0.12 : 0) + (t.id === 'tone' && left > 1 ? 0.15 : 0);
  };
  return [...open].sort((a, b) => worth(b) - worth(a))[0].id;
}

function quick(c: Clash): Clash {
  if (!c.battle) return c;
  const { battle, ...rest } = c, left = Math.max(1, Math.ceil((c.rounds * (BAL.battle.turns + 1 - battle.turn)) / BAL.battle.turns));
  return { ...rest, rounds: c.round - 1 + left };
}

/** Who still fights: nobody who is through the gate. */
const stillThere = (s: GameState, c: Clash): Crew[] => thereOf(s).filter(p => !c.battle?.who.some(f => f.id === p.id && f.out === 'left'));

export function autoChance(s: GameState): number {
  const begun = s.field?.clash; if (!begun || begun.over) return 0;
  const c = quick(begun), st = { ...stageOf(s), team: stillThere(s, begun) }, extra = carried(s.field!.kits, s.field!.approach), dice = { rng: (s.rng ^ OTHER_DICE) | 0 }; let won = 0;
  for (let i = 0; i < TRIES; i++) {
    const game: GameState = { ...s, rng: dice.rng, stats: { ...s.stats }, flags: { ...s.flags }, field: { ...s.field!, traded: [...(s.field!.traded ?? [])] } }, clash: Clash = { ...c, used: [...c.used] };
    const team = st.team.map(p => ({ ...p, skill: { ...p.skill }, choose: [...p.choose] })), stage = { ...st, team };
    while (!clash.over && able(team).length) {
      const views = tacticViews(game, clash, stage), r = fight(game, clash, sensibleTactic(game, clash, stage, views), stage, { team, world: st.world, extra }, undefined, views); if (!r.ok) throw new Error(r.why);
    }
    dice.rng = game.rng; if (clash.over === 'won' || clash.over === 'talked') won++;
  }
  return Math.round((100 * won) / TRIES);
}

type Round = NonNullable<Clash['last']>;

const wounds = (r: Round): number => r.changes.filter(k => k.kind === 'wound' || k.kind === 'down').length;
const badness = (r: Round): number => wounds(r) * BAL.clash.rounds + (r.band === 'failure' ? 2 : r.band === 'setback' ? 1 : 0);

function told(rounds: Round[]): Round[] {
  const worst = rounds.reduce((a, b) => (badness(b) > badness(a) ? b : a));
  return [...new Set([rounds[0], ...(badness(worst) ? [worst] : []), rounds.at(-1)!])].sort((a, b) => rounds.indexOf(a) - rounds.indexOf(b));
}

function added(changes: Change[]): Change[] {
  const out = new Map<string, Change>(), totals = new Map<string, number>();
  const total = (key: string, n: string): number => { const sum = (totals.get(key) ?? 0) + Number(n); totals.set(key, sum); return sum; };
  for (const k of changes) {
    const resolve = k.text.match(/^They lose (\d+) resolve$/), echo = k.text.match(/^Echo \+(\d+)$/), hurt = k.text.match(/^(.+) is (?:down|wounded \(.*\))$/);
    if (resolve) { const n = total('resolve', resolve[1]); out.set('resolve', { ...k, text: `They lose ${n} resolve` }); }
    else if (echo) out.set('echo', { ...k, text: `Echo +${total('echo', echo[1])}` });
    else { const key = hurt ? `hurt ${hurt[1]}` : k.kind === 'blade' ? 'blade' : k.text; out.delete(key); out.set(key, k); }
  }
  return [...out.values()];
}

function report(s: GameState, c: Clash, rounds: Round[], /** What was so before the first of these rounds. */ before: Change[]): Round {
  const end = closing(c), last = rounds.at(-1)!;
  const said = new Map(told(rounds).map(r => [fill(r.lines![0], { lead: byId(s, r.lead)! }), r]));
  const spoken = [...said.values()].filter(r => r.lead === last.lead || !/\{lead\b/i.test(r.lines![0])).map(r => r.lines![0]);
  return { lead: last.lead, text: [...said.keys(), ...(end ? [end] : [])].join(' '), lines: [...spoken, ...(end ? [end] : [])], who: { lead: last.lead }, changes: added([...before, ...rounds.flatMap(r => r.changes)]) };
}

export function autoResolve(s: GameState): Reply {
  const f = s.field, begun = f?.clash; if (!f || !begun || f.step !== 'clash' || begun.over) return { ok: false, why: 'There is no fight.' };
  const there = stillThere(s, begun), c = quick(begun), rounds: Round[] = []; f.clash = c;
  const before: Change[] = [...(begun.battle ? noise(begun) : []), ...(begun.battle?.blade === 0 ? [{ text: BLADE_BROKEN, tone: 'bad', kind: 'blade' } as const] : [])];
  while (!c.over) {
    const r = fieldFight(s, sensibleTactic(s, c, { ...stageOf(s), team: there }), undefined, there); if (!r.ok) throw new Error(r.why);
    rounds.push(c.last!);
  }
  c.last = report(s, c, rounds, before);
  return { ok: true };
}
