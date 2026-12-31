import { describe, expect, it } from 'vitest';
import { BAL } from '../src/content/balance.ts';
import { CALLS } from '../src/content/calls.ts';
import { check } from '../tools/check-content.ts';
import { callOf, ring, stageFor } from '../src/core/calls.ts';
import { harmOf, priceOf } from '../src/core/checks.ts';
import { newGame, run, upgrade, VERSION } from '../src/core/game.ts';
import { optionViews, sceneText } from '../src/core/scene.ts';
import { silence, startRaid } from '../src/core/week.ts';
import { TILES } from '../src/core/ground.ts';
import { now, WEEK } from '../src/core/time.ts';
import { outposts, skip } from './helpers.ts';
import type { Call, Fx, GameState, Option, PurposeId, World, WorkId } from '../src/core/types.ts';

const PURPOSES: (PurposeId | undefined)[] = [undefined, 'research', 'haven', 'listening', 'trade'];
const EVERYTHING: WorkId[] = ['field_lab', 'mast', 'dig', 'barn', 'garden', 'table', 'hedge', 'pit'];
const call = (id: string): Call => callOf(id)!;
const options = (c: Call): Option[] => Object.values(c.nodes!).flatMap(n => n.options);
const flat = (fx: readonly Fx[] | undefined): Fx[] => (fx ?? []).flatMap(f => (f[0] === 'if' ? [...flat(f[2]), ...flat(f[3])] : [f]));

interface Setup { purpose?: PurposeId; built: boolean; lives?: boolean }
function outpost({ purpose, built, lives }: Setup, n = 1): { s: GameState; worlds: World[] } {
  const { s, worlds } = outposts(...Array.from({ length: n }, () => 'meadow' as const)); s.week = 10;
  worlds.forEach((w, i) => {
    w.planets[0].works = built ? EVERYTHING.map((id, at) => ({ id, at: at + 1, left: 0 })) : []; w.planets[0].known = 5; if (purpose) w.purpose = { id: purpose, order: i + 1 };
    if (built) w.minor = 'moss';
    if (lives ?? purpose === 'research') { const c = s.crew.filter(k => k.state === 'ready')[0]; c.state = 'posted'; c.post = w.i; c.role = built ? 'listener' : 'medic'; }
  });
  return { s, worlds };
}
const lay = (s: GameState, id: string, w: World): number => { const n = s.nextCard++; s.cards.push({ id: n, scene: id, world: w.i, planet: 0, until: now(s) + WEEK }); return n; };
const front = (s: GameState) => { const q = s.queue[0]; if (q?.type !== 'scene') throw new Error('no scene'); return q.run; };
const views = (s: GameState) => optionViews(s, front(s), stageFor(s, front(s)));

function paths(start: GameState, lengths: number[] = [], deep = 0): number[] {
  const run_ = front(start), open = views(start).filter(o => o.open); expect(open.length, `${run_.scene}/${run_.node}`).toBeGreaterThan(0); expect(sceneText(start, run_, stageFor(start, run_))).not.toMatch(/\{|someone/);
  for (const o of open) {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40 && seen.size < (o.odds ? 2 : 1); seed++) {
      const s = structuredClone(start); s.rng = seed * 977; expect(run(s, { do: 'answer', option: o.id })).toEqual({ ok: true });
      const last = front(s).last!, way = !o.odds || last.band === 'triumph' || last.band === 'success' ? 'well' : last.band === 'setback' ? 'well' : 'badly'; if (seen.has(way)) continue; seen.add(way);
      expect(last.text).not.toMatch(/\{|someone/); expect(last.label).not.toMatch(/\{/);
      expect(run(s, { do: 'proceed' })).toEqual({ ok: true });
      if (s.queue[0]?.type === 'scene') paths(s, lengths, deep + 1); else lengths.push(deep + 1);
    }
  }
  return lengths;
}

describe('the twelve calls', () => {
  it('are two for each purpose and four for any outpost', () => {
    expect(CALLS).toHaveLength(12);
    for (const p of PURPOSES) expect(CALLS.filter(c => c.purpose === p), p ?? 'any').toHaveLength(p ? 2 : 4);
  });
  it('have no mistakes in their texts', () => { expect(check(CALLS as never).filter(p => p.level === 'error' || p.where !== '')).toEqual([]); });
  it('have two or three steps of two to four choices', () => {
    for (const c of CALLS) { const nodes = Object.values(c.nodes!); expect(nodes.length, c.id).toBeGreaterThanOrEqual(2); expect(nodes.length, c.id).toBeLessThanOrEqual(3); for (const n of nodes) { expect(n.options.length, c.id).toBeGreaterThanOrEqual(2); expect(n.options.length, c.id).toBeLessThanOrEqual(4); } }
  });
  it.each(CALLS.map(c => c.id))('%s has a choice that depends on what was built or who lives there', id => {
    expect(options(call(id)).some(o => ['built', 'resident', 'owner'].includes((o.need as unknown[] | undefined)?.[0] as string))).toBe(true);
  });
  it('wound or kill only through a choice that says it is dangerous', () => {
    for (const c of CALLS) {
      for (const o of options(c)) {
        const hurts = (!!o.check && (!['none', 'strain'].includes(harmOf(o.check)) || priceOf(o.check) === 'wound')) || [o.then, ...Object.values(o.on ?? {})].some(r => flat(r?.fx).some(f => ['wound', 'kill', 'missing'].includes(f[0])));
        expect(hurts, `${c.id}, ${o.id}`).toBe(o.label.startsWith('Dangerous:'));
      }
      expect(flat(c.ignored.fx).some(f => ['wound', 'kill', 'missing'].includes(f[0])), c.id).toBe(false);
    }
  });
  const cases = CALLS.flatMap(c => [true, false].map(built => ({ id: c.id, built })));
  it.each(cases)('every path of $id ends, built: $built', ({ id, built }) => {
    const c = call(id), purposes = c.purpose ? [c.purpose] : PURPOSES;
    for (const purpose of purposes) {
      const { s, worlds: [w] } = outpost({ purpose, built }); expect(run(s, { do: 'open_card', card: lay(s, id, w) })).toEqual({ ok: true });
      for (const n of paths(s)) { expect(n).toBeGreaterThanOrEqual(2); expect(n).toBeLessThanOrEqual(3); }
    }
  });
  it.each(CALLS.map(c => c.id))('%s can be answered when nobody at the base can stand in', id => {
    const c = call(id), { s, worlds: [w] } = outpost({ purpose: c.purpose, built: false }); for (const m of s.crew) if (m.state === 'ready') m.state = 'away';
    run(s, { do: 'open_card', card: lay(s, id, w) }); expect(views(s).some(o => o.open)).toBe(true);
  });
  it('opens a choice for what was built, and shuts it without', () => {
    for (const built of [true, false]) { const { s, worlds: [w] } = outpost({ purpose: 'research', built }); run(s, { do: 'open_card', card: lay(s, 'call_visitor', w) }); expect(views(s).find(o => o.id === 'lab')!.open).toBe(built); }
  });
  it('looks round the outpost when a choice surveys', () => {
    const { s, worlds: [w] } = outpost({ built: false }); run(s, { do: 'open_card', card: lay(s, 'call_dust', w) }); run(s, { do: 'answer', option: 'doors' }); run(s, { do: 'proceed' }); front(s).node = 'after';
    const known = w.planets[0].known; expect(run(s, { do: 'answer', option: 'walk' })).toEqual({ ok: true }); expect(w.planets[0].known).toBe(known + 3); expect(front(s).last!.changes.map(k => k.text)).toContain('3 hexagons surveyed');
  });
  it.each([
    { left: 0, stakes: '+3 Research', change: '+3 Research', research: 3 },
    { left: 1, stakes: 'a hexagon surveyed', change: 'A hexagon surveyed', research: 0 },
  ])('says what a survey brings with $left left to survey', ({ left, stakes, change, research }) => {
    const { s, worlds: [w] } = outpost({ built: false }); for (const p of w.planets) if (p.seen) p.known = TILES; w.planets[0].known = TILES - left;
    run(s, { do: 'open_card', card: lay(s, 'call_dust', w) }); run(s, { do: 'answer', option: 'doors' }); run(s, { do: 'proceed' }); front(s).node = 'after';
    expect(views(s).find(o => o.id === 'walk')!.reward).toBe(stakes);
    const insight = s.res.insight; expect(run(s, { do: 'answer', option: 'walk' })).toEqual({ ok: true }); expect(s.res.insight - insight).toBe(research); expect(front(s).last!.changes.map(k => k.text)).toContain(change); expect(w.planets[0].known).toBe(TILES);
  });
  it('opens the Listener choice only when a Listener lives there', () => {
    for (const built of [true, false]) {
      const { s, worlds: [w] } = outpost({ purpose: 'research', built }); run(s, { do: 'open_card', card: lay(s, 'call_gap', w) }); front(s).node = 'over';
      expect(views(s).find(o => o.id === 'call')!.open).toBe(built);
    }
  });
  it('puts the strain on whoever lives there', () => {
    const { s, worlds: [w] } = outpost({ purpose: 'research', built: false }), host = s.crew.find(c => c.post === w.i)!; run(s, { do: 'open_card', card: lay(s, 'call_gap', w) });
    const before = host.strain; expect(run(s, { do: 'answer', option: 'watch' })).toEqual({ ok: true }); expect(host.strain).toBeGreaterThan(before); expect(front(s).last!.changes.map(k => k.text)).toContain(`${host.short} is shaken`);
  });
});

function listen(s: GameState, weeks: number): { week: number; world: number; scene: string }[] {
  const came: { week: number; world: number; scene: string }[] = []; let seen = s.nextCard;
  for (let i = 0; i < weeks * 2; i++) skip(s, WEEK / 2, g => { for (const c of g.cards) if (c.id >= seen && callOf(c.scene)) { came.push({ week: g.week, world: c.world, scene: c.scene }); seen = c.id + 1; } });
  return came;
}
describe('when an outpost calls', () => {
  const three = (): { s: GameState; worlds: World[] } => { const o = outpost({ purpose: 'haven', built: false }, 3); o.s.season = 1; return o; };
  it('about once in five weeks, and never twice running from one place', () => {
    const gaps: number[] = [];
    for (let seed = 1; seed <= 6; seed++) {
      const { s } = three(); s.rng = seed * 977; s.season = 3; s.hush = -1e9; const came = listen(s, 40); expect(came.length).toBeGreaterThan(4);
      came.slice(1).forEach((c, i) => { expect(c.world).not.toBe(came[i].world); gaps.push(c.week - came[i].week); });
    }
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(BAL.calls.soonest); const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length; expect(mean).toBeGreaterThan(3.5); expect(mean).toBeLessThan(6);
  });
  it('brings every call that fits before any comes again', () => {
    const { s } = three(), came = listen(s, 60).map(c => c.scene), fitting = CALLS.filter(c => !c.purpose || c.purpose === 'haven').map(c => c.id);
    expect(came.length).toBeGreaterThan(fitting.length); expect(new Set(came.slice(0, fitting.length))).toEqual(new Set(fitting));
  });
  it('never while a scene waits, in the week of an attack, or while another call waits', () => {
    const due = (): GameState => { const { s } = three(); s.calls.next = s.week; return s; };
    expect(ring(due())).not.toBeNull();
    const waiting = due(); waiting.queue.push({ type: 'season', n: 2 }); expect(ring(waiting)).toBeNull();
    const attacked = due(); startRaid(attacked); attacked.raid = null; attacked.queue = []; expect(ring(attacked)).toBeNull(); attacked.week++; expect(ring(attacked)).not.toBeNull(); attacked.calls.next = attacked.week; expect(ring(attacked)).toBeNull();
    const coming = due(); coming.coming = { at: now(coming) + 200, foe: 'bailiffs' }; expect(ring(coming)).toBeNull();
  });
  it('waits for a second outpost when there is only one and it has called', () => {
    const { s } = outpost({ built: false }); s.calls.next = s.week; expect(ring(s)).not.toBeNull(); s.cards = []; s.calls.next = s.week; expect(ring(s)).toBeNull();
  });
  it('only from a research station where somebody lives', () => {
    const { s, worlds: [w] } = outpost({ purpose: 'research', built: false, lives: false }); s.calls.next = s.week; const card = ring(s)!; expect(callOf(card.scene)!.purpose).toBeUndefined(); expect(w.purpose!.id).toBe('research');
  });
  it('can wait a week, and then the outpost settles it and says so', () => {
    const { s, worlds: [w] } = outpost({ purpose: 'research', built: false }), host = s.crew.find(c => c.post === w.i)!; lay(s, 'call_gap', w);
    const insight = s.res.insight; skip(s, WEEK - 1); expect(s.cards.filter(c => callOf(c.scene))).toHaveLength(1);
    const news = skip(s, 2); expect(s.cards.filter(c => callOf(c.scene))).toHaveLength(0); expect(news.map(n => n.text)).toContain(`Nineteen seconds, ${w.name}: ${host.short} changed the receiver and wrote the gap off as a fault.`); expect(s.res.insight).toBeGreaterThan(insight); expect(s.log.some(l => l.text.startsWith('Nineteen seconds'))).toBe(true);
  });
  it('breaks off when the outpost goes silent', () => {
    const { s, worlds: [w] } = outpost({ built: false }); lay(s, 'call_dust', w); silence(s, w, []); const supply = s.res.supply, news = skip(s, 2);
    expect(s.cards).toHaveLength(0); expect(news.map(n => n.text)).toContain(`The call from ${w.name} has broken off`); expect(s.res.supply).toBeLessThanOrEqual(supply + 1);
  });
  it('cannot be opened once the outpost is gone', () => {
    const { s, worlds: [w] } = outpost({ built: false }), n = lay(s, 'call_dust', w); w.station = 0; expect(run(s, { do: 'open_card', card: n })).toEqual({ ok: false, why: 'The call has broken off.' }); expect(s.cards).toHaveLength(0);
  });
  it('does not take a place in the rest of the post', () => {
    const { s, worlds: [w] } = outpost({ built: false }); s.week = 20; for (let i = 0; i < BAL.story.mostCards; i++) lay(s, 'call_dust', w);
    let others = false; for (let i = 0; i < 20 && !others; i++) { for (const c of s.cards) c.until = now(s) + WEEK; skip(s, WEEK / 2); others = s.cards.some(c => !callOf(c.scene)); }
    expect(others).toBe(true);
  });
});

describe('a saved game', () => {
  it('goes on in the middle of a call', () => {
    const { s, worlds: [w] } = outpost({ purpose: 'haven', built: true }); run(s, { do: 'open_card', card: lay(s, 'call_pilot', w) }); run(s, { do: 'answer', option: 'embassy' });
    const saved = JSON.parse(JSON.stringify(s)) as GameState; expect(upgrade(saved)).toBe(true); expect(run(saved, { do: 'proceed' })).toEqual({ ok: true }); expect(views(saved).find(o => o.id === 'dome')!.open).toBe(true); expect(run(saved, { do: 'answer', option: 'dome' })).toEqual({ ok: true }); run(saved, { do: 'proceed' }); expect(saved.queue).toHaveLength(0);
  });
  it('from the version before has had no calls yet', () => {
    const old = newGame(11) as Partial<GameState> & GameState; delete (old as Partial<GameState>).calls; old.version = 15; expect(upgrade(old)).toBe(true); expect(old.version).toBe(VERSION); expect(old.calls).toEqual({ next: 0, last: -1, had: [] });
  });
});
