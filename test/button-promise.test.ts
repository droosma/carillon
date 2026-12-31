import { afterEach, describe, expect, it } from 'vitest';
import { SCENES } from '../src/content/index.ts';
import { stageFor } from '../src/core/calls.ts';
import { newGame } from '../src/core/game.ts';
import { placeOf } from '../src/core/map.ts';
import { choose, optionViews, startScene, type Stage } from '../src/core/scene.ts';
import { outposts } from './helpers.ts';
import type { Cond, Fx, GameState, MinorId, Option, PowerId, Scene } from '../src/core/types.ts';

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

const parts = (s: Scene): Option[] => [
  ...(s.nodes ? Object.values(s.nodes).flatMap(n => n.options) : s.options ?? []),
  ...((s as { variants?: { swap?: [string, Option] }[] }).variants ?? []).flatMap(v => (v.swap ? [v.swap[1]] : [])),
];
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

describe('every option with an "if" in the content', () => {
  const found = Object.values(SCENES).flatMap(sc => [...(sc.nodes ? Object.keys(sc.nodes) : [''])].flatMap(node => {
    const options = sc.nodes ? sc.nodes[node].options : parts(sc);
    return options.filter(hasIf).map(o => ({ sc, node, o }));
  }));

  it('is found', () => { expect(found.length).toBeGreaterThan(20); });

  it.each(found.map(f => [`${f.sc.id}/${f.node}/${f.o.id}`, f] as const))('%s brings what its button shows', (_, { sc, node, o }) => {
    const results = [o.then, ...Object.values(o.on ?? {})], atoms = results.flatMap(r => inFx(r?.fx));
    let tried = 0;
    for (const truths of states(atoms)) {
      for (let seed = 1; seed <= (o.check ? 12 : 1); seed++) {
        const { s, worlds } = outposts('meadow'); s.week = 10; s.mandate = 50; s.echo = 50; s.wall = 50;
        Object.assign(s.res, { supply: 500, bellmetal: 500, influence: 500, insight: 500 });
        truths.forEach(c => make(s, c)); open(s, o.show); open(s, o.need);
        const call = stageFor(s, { scene: sc.id, world: worlds[0].i, planet: 0 }), st: Stage = call.world ? call : { team: s.crew.slice(0, 3), world: placeOf(worlds[0]) };
        for (const stage of call.world ? [st] : [st, {}]) {
          const g = structuredClone(s), run = startScene(g, sc.id, stage, worlds[0].i, node); g.rng = seed * 977;
          const view = optionViews(g, run, stage).find(v => v.id === o.id);
          if (!view?.open) continue;
          const met = Object.fromEntries(Object.entries(g.powers).map(([id, p]) => [id, p.met]));
          const r = choose(g, run, o.id, stage);
          if (!r.ok) throw new Error(r.why);
          const band = r.outcome.band;
          if (band === 'setback' || band === 'triumph') continue;
          tried++;
          const bad = band === 'failure', shown = bad ? view.stakes : view.reward;
          for (const c of r.outcome.changes.slice(view.cost.length)) {
            if (told.includes(c.kind)) expect(shown).toContain(c.text.replace(/, carried$/, ''));
            if (!bad && met[c.kind] && Math.abs(Number(c.text.match(/[+\u2212]\d+/)?.[0].replace('\u2212', '-'))) >= 3) expect(view.crests.map(k => k.id)).toContain(c.kind);
            if (/joined us|^Closer to|^Further from/.test(c.text)) expect(shown).toMatch(/friendship|bad blood/);
          }
          if (r.x.clash) expect(shown).toContain('a fight');
        }
      }
    }
    expect(tried).toBeGreaterThan(0);
  });
});
