import { afterEach, describe, expect, it } from 'vitest';
import { SCENES } from '../src/content/index.ts';
import { stageFor } from '../src/core/calls.ts';
import { newGame } from '../src/core/game.ts';
import { placeOf } from '../src/core/map.ts';
import { choose, optionViews, startScene, type OptionView, type Stage } from '../src/core/scene.ts';
import { outposts } from './helpers.ts';
import type { Change, Cond, Fx, GameState, MinorId, Option, PowerId } from '../src/core/types.ts';

const told = ['supply', 'bellmetal', 'influence', 'insight', 'mandate', 'echo', 'wall'];
const yes: Cond = ['flag', 'yes'], no: Cond = ['flag', 'no'];
const gainOf = (n: number): Fx[] => [['gain', 'supply', n]];

afterEach(() => { delete SCENES.t_if; });

function button(fx: Fx[]) {
  SCENES.t_if = { id: 't_if', title: 'T', text: 'T', options: [{ id: 'a', label: 'A', then: { text: 'T', fx } }] };
  const s = newGame(7); s.flags.yes = 1;
  const run = startScene(s, 't_if', {}), reward = optionViews(s, run, {})[0].reward, r = choose(s, run, 'a', {});
  if (!r.ok) throw new Error(r.why);
  return { reward, follows: r.outcome.changes.map(c => c.text).join(', ') };
}

describe('a button with an "if"', () => {
  const cases: [string, Fx[], string][] = [
    ['holds', [['if', yes, gainOf(1), gainOf(2)]], '+1 Supply'],
    ['does not hold', [['if', no, gainOf(1), gainOf(2)]], '+2 Supply'],
    ['holds and has no other part', [['if', yes, gainOf(1)]], '+1 Supply'],
    ['does not hold and has no other part', [['if', no, gainOf(1)]], ''],
    ['is inside another one', [['if', yes, [['if', no, gainOf(1), gainOf(2)]], gainOf(3)]], '+2 Supply'],
    ['asks for people at the station', [['if', ['team', '>', 0], gainOf(1), gainOf(2)]], '+1 Supply'],
    ['asks for the place at the station', [['if', ['tier', '==', 1], [['if', ['owner', 'none'], gainOf(1), gainOf(2)]], gainOf(3)]], ''],
  ];
  it.each(cases)('shows what follows when it %s', (_, fx, shown) => {
    const { reward, follows } = button(fx);
    expect(reward).toBe(follows);
    if (shown) expect(reward).toBe(shown);
  });
});

describe('a button with a check', () => {
  it.each(['success', 'failure'] as const)('decides an "if" after a %s with the people who make the check', want => {
    const fx: Fx[] = [['if', ['team', '>', 3], gainOf(1), gainOf(2)]], result = { text: 'T', fx };
    SCENES.t_if = { id: 't_if', title: 'T', text: 'T', options: [{ id: 'a', label: 'A', check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'none' }, on: { success: result, failure: result } }] };
    let tried = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const s = newGame(7), run = startScene(s, 't_if', {}); s.rng = seed * 977;
      const view = optionViews(s, run, {})[0], r = choose(s, run, 'a', {});
      if (!r.ok) throw new Error(r.why);
      if (r.outcome.band !== want) continue;
      tried++;
      expect(want === 'success' ? view.reward : view.stakes).toBe('+2 Supply');
      expect(r.outcome.changes.map(c => c.text)).toContain('+2 Supply');
    }
    expect(tried).toBeGreaterThan(0);
  });
});

describe('the words on a button', () => {
  it.each<[string, Fx, string]>([
    ['a lasting condition', ['lasting', 'truce', 4], 'Claim under review'],
    ['somebody away', ['away', 'victim', 4], 'someone is away'],
    ['strain that eases', ['strain', 'all', -1], 'less strain'],
    ['strain', ['strain', 'all', 1], 'strain'],
    ['a slower Silence', ['hush', -1], 'the Silence slows'],
    ['a faster Silence', ['hush', 1], 'the Silence speeds up'],
  ])('name %s', (_, f, words) => { expect(button([f]).reward).toBe(words); });
});

const hasIf = (o: Option): boolean => [o.then, ...Object.values(o.on ?? {})].some(r => r?.fx?.some(f => f[0] === 'if'));
const atomsOf = (c: Cond | undefined): Cond[] => (!c ? [] : Array.isArray(c) ? [c] : 'all' in c ? c.all.flatMap(atomsOf) : 'any' in c ? c.any.flatMap(atomsOf) : atomsOf(c.not));
const inFx = (fx: readonly Fx[] | undefined): Cond[] => (fx ?? []).flatMap(f => (f[0] === 'if' ? [...atomsOf(f[1]), ...inFx(f[2]), ...inFx(f[3])] : []));

function make(s: GameState, c: Cond): void {
  if (!Array.isArray(c)) return;
  if (c[0] === 'flag') s.flags[c[1]] = 1;
  else if (c[0] === 'choice') s.choices[c[1]] = c[2];
  else if (c[0] === 'lasting') s.lasting[c[1]] = 0;
  else if (c[0] === 'met') { if (c[1] in s.powers) s.powers[c[1] as PowerId].met = true; else s.minors[c[1] as MinorId].met = true; }
  else if (c[0] === 'lost') s.crew[s.crew.length - 1].state = 'dead';
  else if (c[0] === 'held') s.crew[s.crew.length - 2].state = 'held';
  else if (c[0] === 'built') s.worlds.filter(w => w.station === 1).forEach(w => { w.planets[0].works = [{ id: c[1], at: 1, left: 0 }]; });
  else throw new Error(`the test cannot make "${c[0]}" true yet`);
}

function open(s: GameState, c: Cond | undefined, want = true): void {
  if (!c) return;
  if (!Array.isArray(c)) { if ('not' in c) open(s, c.not, !want); else ('all' in c ? c.all : c.any).forEach(k => open(s, k, want)); }
  else if (want) make(s, c);
  else if (c[0] === 'flag') delete s.flags[c[1]];
  else if (c[0] === 'choice') delete s.choices[c[1]];
}

function states(atoms: Cond[]): Cond[][] {
  const all = [...new Map(atoms.map(a => [JSON.stringify(a), a])).values()];
  return [[], all, ...all.map(a => [a]), ...all.map(a => all.filter(b => b !== a))];
}

const SURPRISES: Record<string, string[]> = {
  'hom_shed//change': ['longtow'],
  'the_bill/total/sender': ['escheat', 'quittance'],
};

const WORDS: Record<string, RegExp> = { relic: /a relic/, kit: /new kit/, chord: /address|hexagon/, death: /a death/, missing: /goes missing|someone is held/, opening: /gate window/ };
function onButton(c: Change, shown: string, view: OptionView, powers: string[], bad: boolean): boolean {
  if (told.includes(c.kind)) return shown.includes(c.text.replace(/, carried$/, ''));
  if (powers.includes(c.kind) && / [+\u2212]\d+(:|$)/.test(c.text)) return !bad && view.crests.some(k => k.id === c.kind);
  if (/joined us|^Closer to|^Further from/.test(c.text)) return /friendship|bad blood/.test(shown);
  if (c.kind === 'lasting') return shown.includes(c.text.split(':')[0]);
  if (/ is away for | stays behind for /.test(c.text)) return shown.includes('someone is away');
  if (/ is back with us| is found, alive/.test(c.text)) return shown.includes('they come back');
  if (/ is steadier$/.test(c.text)) return shown.includes('less strain');
  if (/ is shaken$/.test(c.text)) return shown.includes(c.text) || /(^|, )strain/.test(shown);
  if (c.kind === 'hush') return shown.includes(c.text.includes('slows') ? 'the Silence slows' : 'the Silence speeds up');
  return !!WORDS[c.kind]?.test(shown);
}

describe('every option with an "if" in the content', () => {
  const found = Object.values(SCENES).flatMap(sc => [
    ...(sc.nodes ? Object.entries(sc.nodes).flatMap(([node, n]) => n.options.map(o => ({ sc, node, o, v: 0 }))) : (sc.options ?? []).map(o => ({ sc, node: '', o, v: 0 }))),
    ...((sc as { variants?: { swap?: [string, Option] }[] }).variants ?? []).flatMap((t, i) => (t.swap ? [{ sc, node: sc.nodes ? 'start' : '', o: t.swap[1], v: i + 1 }] : [])),
  ].filter(f => hasIf(f.o)));
  it('is found', () => { expect(found.length).toBeGreaterThan(20); });

  it.each(found.map(f => [`${f.sc.id}/${f.node}/${f.o.id}${f.v ? `#${f.v}` : ''}`, f] as const))('%s brings what its button shows', (name, { sc, node, o, v }) => {
    const results = [o.then, ...Object.values(o.on ?? {})], atoms = results.flatMap(r => inFx(r?.fx)), hidden = new Set<string>();
    let tried = 0;
    for (const known of [false, true]) for (const truths of states(atoms)) {
      for (let seed = 1; seed <= (o.check ? 40 : 1); seed++) {
        const { s, worlds } = outposts('meadow'); s.week = 10; s.mandate = 50; s.echo = 50; s.wall = 50;
        Object.assign(s.res, { supply: 500, bellmetal: 500, influence: 500, insight: 500 });
        if (known) Object.values(s.powers).forEach(p => { p.met = true; }); truths.forEach(c => make(s, c)); open(s, o.show); open(s, o.need);
        const call = stageFor(s, { scene: sc.id, world: worlds[0].i, planet: 0 }), st: Stage = call.world ? call : { team: s.crew.slice(0, 3), world: placeOf(worlds[0]) };
        for (const stage of call.world ? [st] : [st, {}]) {
          const g = structuredClone(s), run = startScene(g, sc.id, stage, worlds[0].i, node, v); g.rng = seed * 977;
          const view = optionViews(g, run, stage).find(k => k.id === o.id);
          if (!view?.open) continue;
          const powers = Object.keys(g.powers);
          const r = choose(g, run, o.id, stage);
          if (!r.ok) throw new Error(r.why);
          const band = r.outcome.band;
          if (band && band !== 'success' && band !== 'failure' && !o.on?.[band]) continue;
          tried++;
          const bad = band === 'failure', lead = view.who.find(k => k.lead.id === r.outcome.lead)?.lead ?? view.who[0]?.lead, shown = bad ? view.fails(lead!) : view.reward;
          for (const c of r.outcome.changes.slice(view.cost.length)) if (!onButton(c, shown, view, powers, bad)) hidden.add(c.kind);
          if (r.x.clash) expect(shown).toContain('a fight');
        }
      }
    }
    expect(tried).toBeGreaterThan(0);
    expect([...hidden].sort()).toEqual(SURPRISES[name] ?? []);
  });
});
