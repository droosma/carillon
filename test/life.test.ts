import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { checkLife } from '../tools/check-content.ts';
import { BIOMES } from '../src/content/biomes.ts';
import { EPISODES } from '../src/content/index.ts';
import { LIFE } from '../src/content/life.ts';
import { newGame, run, upgrade, VERSION } from '../src/core/game.ts';
import { around, ideas, lands, TILES, workIds, workReply } from '../src/core/ground.ts';
import { findings, homes, living, studyPace } from '../src/core/life.ts';
import { underWay } from '../src/core/labour.ts';
import { WEEK } from '../src/core/time.ts';
import { asWeeks } from './old-saves.ts';
import { skip } from './helpers.ts';
import type { BiomeId, GameState, World } from '../src/core/types.ts';

const biomes = Object.keys(BIOMES) as BiomeId[];
function planets(n: number): { w: World; k: number }[] {
  const out: { w: World; k: number }[] = [];
  for (let seed = 1; out.length < n; seed++) for (const w of newGame(seed).worlds.filter(o => o.kind === 'world')) w.planets.forEach((_, k) => { if (out.length < n) out.push({ w, k }); });
  return out;
}
/** A game in which a few systems are ours, and their first planets fully explored and of the kind asked for. */
function outposts(...kinds: BiomeId[]): { s: GameState; worlds: World[] } {
  const s = newGame(11), worlds = s.worlds.filter(w => w.kind === 'world').slice(0, kinds.length);
  worlds.forEach((w, i) => { w.know = 3; w.station = 1; w.minor = ''; w.feature = ''; const p = w.planets[0]; p.biome = kinds[i]; p.seen = true; p.known = TILES; });
  s.res.supply = 500; return { s, worlds };
}
/** Gives a planet ground on which a lab has exactly so many homes next to it, and puts the lab there. */
function lab(w: World, n: number): number {
  const p = w.planets[0];
  for (let look = 1; look < 5000; look++) {
    p.look = look; const h = homes(w, 0), at = Array.from({ length: TILES - 1 }, (_, i) => i + 1).find(t => !h.includes(t) && !['rough', 'mark'].includes(lands(w, 0)[t]) && around(t).filter(o => h.includes(o)).length === n);
    if (at !== undefined) { p.works = [{ at, id: 'field_lab', left: 0 }]; return at; }
  }
  throw new Error(`no ground with ${n} homes beside one spot`);
}

describe('what lives on a planet', () => {
  it('lives in the same places on the same planet, never on the gate, the landmark or broken ground', () => {
    for (const { w, k } of planets(200)) {
      const h = homes(w, k), l = lands(w, k), grows = w.planets[k].biome === 'works' || w.planets[k].biome === 'hulk';
      expect(homes(w, k)).toEqual(h); expect(new Set(h).size).toBe(h.length); expect(grows ? [1] : [2, 3]).toContain(h.length);
      for (const t of h) expect(['gate', 'mark', 'rough']).not.toContain(l[t]);
    }
  });
  it('leaves the ground of every planet as it was', () => {
    expect(createHash('sha256').update(planets(200).map(({ w, k }) => lands(w, k).join()).join(';')).digest('hex')).toBe('c48e5c2409dc2ead5597df686343b6d3dd093b6263bd9d9461cb130dd1b58680');
  });
  it('has a plant or an animal for every kind of planet, in words that pass the check', () => { expect(Object.keys(LIFE).sort()).toEqual([...biomes].sort()); expect(checkLife()).toEqual([]); });
});

describe('the field lab', () => {
  it('is offered on no screen', () => { const { s, worlds: [w] } = outposts('meadow'); expect(workIds).not.toContain('field_lab'); expect(ideas(s, w).map(i => i.id)).not.toContain('field_lab'); });
  it('stands next to life, not on it, and one on a planet', () => {
    const { s, worlds: [w] } = outposts('meadow'), p = w.planets[0], all = Array.from({ length: TILES - 1 }, (_, i) => i + 1);
    let at = -1; for (let look = 1; at < 0; look++) { p.look = look; const h = homes(w, 0), l = lands(w, 0); at = around(0).find(t => !h.includes(t) && ['open', 'rich'].includes(l[t]) && around(t).some(o => h.includes(o))) ?? -1; }
    const h = homes(w, 0), l = lands(w, 0), built = (skip: number) => all.filter(t => t !== skip && !['mark', 'rough'].includes(l[t])).map(t => ({ at: t, id: 'garden' as const, left: 0 }));
    for (const t of h) { p.works = built(t); expect(workReply(s, w, 0, t, 'field_lab')).toMatchObject({ ok: false, why: expect.stringContaining('not on it') }); }
    for (const t of all.filter(t => !h.includes(t) && !['mark', 'rough'].includes(l[t]) && !around(t).some(o => h.includes(o)))) { p.works = built(t); expect(workReply(s, w, 0, t, 'field_lab')).toMatchObject({ ok: false }); }
    p.works = []; expect(run(s, { do: 'work', world: w.i, planet: 0, at, work: 'field_lab' }).ok).toBe(true); expect(studyPace(s, 'meadow')).toBe(0); skip(s, WEEK); expect(studyPace(s, 'meadow')).toBeGreaterThanOrEqual(6);
    const other = around(at).find(t => t !== 0 && !h.includes(t) && !['mark', 'rough'].includes(l[t]))!; expect(workReply(s, w, 0, other, 'field_lab')).toMatchObject({ ok: false, why: 'One is enough for a planet.' });
  });
  it.each([[1, 6], [2, 10], [3, 12]])('beside %i homes brings %i findings a week', (n, pace) => {
    const { s, worlds: [w] } = outposts('meadow'); lab(w, n); expect(studyPace(s, 'meadow')).toBe(pace); expect(underWay(s)).toBe(true); skip(s, WEEK); expect(findings(s, 'meadow')).toEqual({ points: pace, step: 0 });
  });
  it('adds only half for a second lab on the same kind, so the same lab is always worth more on another', () => {
    const pace = (kind: BiomeId, n: number, m: number) => { const { s, worlds: [a, b] } = outposts('meadow', kind); lab(a, n); lab(b, m); return studyPace(s, 'meadow') + (kind === 'meadow' ? 0 : studyPace(s, kind)); };
    for (const first of [1, 2, 3]) for (const second of [1, 2, 3]) expect(pace('rime', first, second)).toBeGreaterThan(pace('meadow', first, second));
    expect(pace('meadow', 2, 1)).toBe(10 + 3); expect(pace('meadow', 1, 3)).toBe(12 + 3);
  });
  it('has three steps, and stops at a hundred', () => {
    const { s } = outposts(); for (const [v, step] of [[24, 0], [25, 1], [60, 2], [99.99, 2], [100, 3]] as const) { s.life.meadow = v; expect(findings(s, 'meadow').step).toBe(step); }
    const o = outposts('meadow'); lab(o.worlds[0], 3); o.s.life.meadow = 98; skip(o.s, WEEK); expect(findings(o.s, 'meadow')).toEqual({ points: 100, step: 3 }); expect(underWay(o.s)).toBe(false);
  });
  it('brings nothing while its outpost is silent or gone, and nothing is forgotten', () => {
    const { s, worlds: [w] } = outposts('meadow'); lab(w, 2); skip(s, WEEK); w.silent = true; expect(studyPace(s, 'meadow')).toBe(0); w.silent = false; w.station = 0; expect(studyPace(s, 'meadow')).toBe(0); skip(s, WEEK); expect(findings(s, 'meadow').points).toBe(10);
  });
});

describe('building on life', () => {
  it('is allowed, says what it costs beforehand, and ends that life for good', () => {
    const { s, worlds: [w] } = outposts('meadow'), p = w.planets[0];
    let at = -1; for (let look = 1; at < 0; look++) { p.look = look; at = homes(w, 0).find(t => around(0).includes(t) && ['open', 'rich'].includes(lands(w, 0)[t])) ?? -1; }
    const r = workReply(s, w, 0, at, 'garden'); expect(r.ok && r.note).toMatch(/ends it/); const before = homes(w, 0);
    expect(run(s, { do: 'work', world: w.i, planet: 0, at, work: 'garden' }).ok).toBe(true); expect(p.spoiled).toEqual([at]); expect(living(w, 0)).toEqual(before.filter(t => t !== at)); expect(homes(w, 0)).toEqual(before);
    skip(s, 2 * WEEK); run(s, { do: 'clear_work', world: w.i, planet: 0, at }); expect(living(w, 0)).not.toContain(at);
  });
});

describe('a team where something lives', () => {
  const trip = (medic: boolean, biome: BiomeId = 'meadow') => {
    const s = newGame(5), w = s.worlds[s.flags.first_world]; w.planets[0].biome = biome;
    const team = s.crew.filter(c => (c.role === 'medic') === medic).slice(0, medic ? 1 : 2);
    expect(run(s, { do: 'launch', world: w.i, planet: 0, team: team.map(c => c.id), approach: 'standard', kits: [] }).ok).toBe(true); return { s, w };
  };
  it('brings five findings for an encounter, eight with a medic, and they count at home', () => {
    expect(trip(false).s.field!.haul.findings).toEqual({ meadow: 5 }); const { s } = trip(true); expect(s.field!.haul.findings).toEqual({ meadow: 8 }); expect(findings(s, 'meadow').points).toBe(0);
    s.done.push(...EPISODES.filter(e => e.place === 'way_home').map(e => e.id)); s.field!.step = 'between'; expect(run(s, { do: 'come_home' }).ok).toBe(true); expect(s.field!.step).toBe('over'); expect(findings(s, 'meadow').points).toBe(8);
  });
  it('brings nothing from a planet where all life is gone', () => {
    const s = newGame(5), w = s.worlds[s.flags.first_world]; w.planets[0].spoiled = homes(w, 0);
    expect(run(s, { do: 'launch', world: w.i, planet: 0, team: s.crew.slice(0, 2).map(c => c.id), approach: 'standard', kits: [] }).ok).toBe(true); expect(s.field!.haul.findings).toBeUndefined();
  });
});

describe('a saved game', () => {
  it('goes on from version 7, from the version before this one and from the present one', () => {
    for (const version of [7, VERSION - 1, VERSION]) { const s = newGame(5); s.version = version; if (version < VERSION) delete (s as Partial<GameState>).life; expect(upgrade(s)).toBe(true); expect(s.version).toBe(VERSION); expect(s.life).toEqual({}); skip(s, WEEK); expect(s.week).toBe(2); }
    const old = asWeeks(newGame(5)); delete (old as Partial<GameState>).life; expect(upgrade(old)).toBe(true); expect(old.life).toEqual({});
  });
});
