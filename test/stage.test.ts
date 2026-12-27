// What the screen does with a trip, and when. The pictures and the sound are stand-ins that only write down what they are told.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { addressOf } from '../src/core/address.ts';
import { breakBlade, mendBlade } from '../src/core/blade.ts';
import { onward, optionViews, stageOf } from '../src/core/field.ts';
import { run } from '../src/core/game.ts';
import { codaGate, hearCoda, survey } from '../src/core/map.ts';
import { opening } from '../src/core/symbols.ts';
import type { GameState } from '../src/core/types.ts';
import { loadRest, openTheatre, sync } from '../src/ui/stage.ts';
import { act, begin, game, settings, ui } from '../src/ui/session.ts';

const heard = vi.hoisted(() => {
  const list: { what: string; args: unknown[]; at: number }[] = [];
  const stand = (path: string, fixed: Record<string, unknown>): any => new Proxy(function () {}, {
    get: (_, key: string) => { const full = path ? `${path}.${key}` : key; return key === 'then' ? undefined : full in fixed ? fixed[full] : stand(full, fixed); },
    set: () => true,
    apply: (_, __, args) => { list.push({ what: path, args, at: Date.now() }); },
  });
  return { list, stand };
});
vi.mock('../src/view/theatre.ts', () => ({ Theatre: function () { return heard.stand('', { place: 'world', 'company.walking': 0 }); } }));
vi.mock('../src/audio/sound.ts', () => ({ sound: heard.stand('sound', {}) }));

const named = (what: string, ...args: unknown[]) => heard.list.findIndex(h => h.what === what && args.every((a, i) => h.args[i] === a));
const since = (from: string, to: number) => heard.list[to].at - heard.list[named(from)].at;
/** Get through whatever happens on a planet, without a scratch, until the gate. */
function toGate(s: GameState): void {
  for (let i = 0; i < 60 && s.field && s.field.step !== 'gate' && s.field.step !== 'over'; i++) {
    const f = s.field; for (const c of s.crew) if (f.team.includes(c.id)) { c.hp = c.maxHp; c.strain = Math.min(c.strain, 1); }
    if (f.step === 'between') run(s, { do: 'come_home' }); else if (f.step === 'clash') { f.clash!.over = 'won'; run(s, { do: 'field_next' }); } else if (f.run!.last) run(s, { do: 'field_next' }); else for (const o of optionViews(s, f.run!, stageOf(s)).filter(o => o.open)) if (run(s, { do: 'field_choose', option: o.id }).ok) break;
  }
}
/** A game with a system next to Earth, ready for a team to leave for it. */
function ready() {
  const s = begin('standard', true, 5); s.stats.trips = 3; s.res.supply = 60; const w = s.worlds[s.flags.first_world]; survey(s, w, 0, 3); w.planets[0].left = 2; ui.stage = 'game';
  return { s, w, launch: { do: 'launch', world: w.i, planet: 0, team: s.crew.slice(0, 3).map(c => c.id), approach: 'quiet', kits: [] } as const };
}

beforeAll(async () => { vi.stubGlobal('window', globalThis); await openTheatre({} as HTMLCanvasElement, () => {}); });
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => { vi.useFakeTimers(); return () => { vi.useRealTimers(); }; });

describe('the gate a team flies to', () => {
  it('opens at the last bell, and goes dark once the picture is on the planet', async () => {
    const { s, w, launch } = ready(), bells = opening(addressOf(s, w)).open * 1000; heard.list.length = 0;
    expect(act({ ...launch, team: [...launch.team], kits: [] }).ok).toBe(true); await vi.advanceTimersByTimeAsync(bells - 10);
    expect(named('map.open')).toBe(-1); await vi.advanceTimersByTimeAsync(5000);
    const open = named('map.open', w.i, true), dark = named('map.open', w.i, false);
    expect(since('sound.gate', open)).toBeCloseTo(bells, -1); expect(named('map.ring', w.i)).toBeGreaterThan(open);
    expect(named('land.show')).toBeGreaterThan(open); expect(dark).toBeGreaterThan(named('land.show'));
  });
  it('does not wait for the bells again when the team has already walked through another gate', async () => {
    const { launch } = ready(), s = game(); expect(run(s, { ...launch, team: [...launch.team], kits: [] }).ok).toBe(true); toGate(s);
    const next = onward(s).find(p => p.i !== s.field!.world)!; heard.list.length = 0;
    expect(act({ do: 'go_on', world: next.i, planet: next.planet, approach: 'quiet' }).ok).toBe(true); await vi.advanceTimersByTimeAsync(20000);
    const open = named('map.open', next.i, true);
    expect(since('toPlanet', open)).toBeCloseTo(1950, -1); expect(named('land.show')).toBeGreaterThan(open); expect(named('map.open', next.i, false)).toBeGreaterThan(named('land.show'));
  });
});

describe('a way out of a shut gate', () => {
  it.each(['home', 'wait'] as const)('moves the camera as the way home does, and does not land the team again: %s', async how => {
    await loadRest(() => {});
    const { launch } = ready(), s = game(); expect(run(s, { ...launch, team: [...launch.team], kits: [] }).ok).toBe(true); toGate(s);
    breakBlade(s, s.worlds[s.field!.world], s.field!.planet); run(s, { do: 'come_home' }); expect(s.field!.step).toBe('shut'); s.openings = how === 'home' ? 1 : 0; sync(); heard.list.length = 0;
    expect(act({ do: 'open_gate', how }).ok).toBe(true); sync(); await vi.advanceTimersByTimeAsync(5000);
    expect(named('toWorld', 1.35)).toBeGreaterThan(-1); expect(named('company.meet')).toBeGreaterThan(-1); expect(named('land.show')).toBe(-1);
  });
});

describe('the call blade', () => {
  /** A team at the gate of a planet, about to come home. */
  function atGate(): GameState {
    const { launch } = ready(), s = game(); expect(run(s, { ...launch, team: [...launch.team], kits: [] }).ok).toBe(true); toGate(s); return s;
  }
  /** Through whatever the story has for the way back. */
  function back(s: GameState): void { for (let i = 0; i < 20 && s.field!.step !== 'over'; i++) toGate(s); expect(s.field!.step).toBe('over'); }
  const lights = () => heard.list.filter(h => h.what === 'land.call').map(h => h.args[0] as number);
  async function goHome(): Promise<void> {
    heard.list.length = 0; expect(act({ do: 'field_close' }).ok).toBe(true); sync(); await vi.advanceTimersByTimeAsync(20000);
  }

  it('is lit to the tip with the bells, before the water moves, on the way home', async () => {
    await loadRest(() => {}); const s = atGate(); sync(); expect(run(s, { do: 'come_home' }).ok).toBe(true); back(s); sync(); await goHome();
    const tip = named('land.call', 1), water = named('land.dial', 7, true), rising = lights().slice(0, lights().indexOf(1) + 1).filter(p => p > 0);
    expect(rising.slice(0, 7)).toEqual([1, 2, 3, 4, 5, 6, 7].map(i => i / 7));
    expect(tip).toBeGreaterThan(-1); expect(water).toBeGreaterThan(tip);
  });
  it('comes on in one step in calm mode', async () => {
    await loadRest(() => {}); const s = atGate(); settings.calm = true;
    try { sync(); run(s, { do: 'come_home' }); back(s); sync(); await goHome(); expect([...new Set(lights())].sort()).toEqual([0, 1]); } finally { settings.calm = false; }
  });
  it('stays dark when the base has opened the gate', async () => {
    await loadRest(() => {}); const s = atGate(), planet = () => s.worlds[s.field!.world];
    breakBlade(s, planet(), s.field!.planet); run(s, { do: 'come_home' }); s.openings = 1; sync();
    expect(act({ do: 'open_gate', how: 'home' }).ok).toBe(true); expect(s.field!.opened).toBe(true);
    back(s); mendBlade(planet(), s.field!.planet); sync(); await goHome();
    expect(named('land.dial', 7, true)).toBeGreaterThan(-1); expect(lights().filter(p => p > 0)).toEqual([]);
  });
  it('is shown broken as soon as it breaks during a visit', async () => {
    await loadRest(() => {}); const { launch } = ready(), s = game(); run(s, { ...launch, team: [...launch.team], kits: [] }); sync();
    breakBlade(s, s.worlds[s.field!.world], s.field!.planet); heard.list.length = 0; sync();
    expect(heard.list.find(h => h.what === 'land.show')!.args[0]).toMatchObject({ mute: true });
    heard.list.length = 0; sync(); expect(named('land.show')).toBe(-1);
  });
});

describe('the planet a team stands on', () => {
  it('has pale metal at its gate in the Coda, and only there', async () => {
    const shown = async (coda: boolean): Promise<unknown> => {
      const { s, launch } = ready(); hearCoda(s); const far = codaGate(s)!; far.know = 2; heard.list.length = 0;
      expect(act({ ...launch, world: coda ? far.i : launch.world, team: [...launch.team], kits: [] }).ok).toBe(true); await vi.advanceTimersByTimeAsync(30000);
      return (heard.list[named('land.show')].args[0] as { pale: boolean }).pale;
    };
    expect(await shown(true)).toBe(true);
    expect(await shown(false)).toBe(false);
  });
});
