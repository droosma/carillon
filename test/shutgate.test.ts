// The screen at a shut gate. It is not drawn: the tree it asks for is read, and its buttons are pressed.
import { beforeAll, describe, expect, it, vi, afterAll } from 'vitest';
import type { VNode } from 'preact';
import { breakBlade } from '../src/core/blade.ts';
import { onward, optionViews, stageOf, survival, teamOf, waysOut, type WayOut } from '../src/core/field.ts';
import { run } from '../src/core/game.ts';
import { survey } from '../src/core/map.ts';
import { span } from '../src/core/time.ts';
import type { GameState } from '../src/core/types.ts';
import { ShutGate } from '../src/ui/blade.tsx';
import { OddsSum } from '../src/ui/parts.tsx';
import { listen } from '../src/ui/keys.ts';
import { Field } from '../src/ui/scene.tsx';
import { begin, game, ui } from '../src/ui/session.ts';

vi.mock('../src/audio/sound.ts', () => ({ sound: new Proxy({}, { get: () => () => {} }) }));
// a tip is only drawn on a page: here its words stay on the button, to be read
vi.mock('../src/ui/parts.tsx', async real => ({ ...await real<typeof import('../src/ui/parts.tsx')>(), tip: (body: () => unknown) => ({ 'data-tip': body }) }));

/** A team of three at the gate of a system next to Earth, which stays shut. */
function shut(change: (s: GameState) => void = () => {}): GameState {
  const s = begin('standard', true, 5); s.stats.trips = 3; s.res.supply = 60; const w = s.worlds[s.flags.first_world]; survey(s, w, 0, 3); w.planets[0].left = 2; ui.stage = 'game';
  expect(run(s, { do: 'launch', world: w.i, planet: 0, team: s.crew.slice(0, 3).map(c => c.id), approach: 'quiet', kits: [] })).toEqual({ ok: true });
  for (let i = 0; i < 60 && s.field && s.field.step !== 'gate'; i++) {
    const f = s.field; for (const c of teamOf(s)) { c.hp = c.maxHp; c.strain = Math.min(c.strain, 1); }
    if (f.step === 'clash') { f.clash!.over = 'won'; run(s, { do: 'field_next' }); } else if (f.run!.last) run(s, { do: 'field_next' }); else for (const o of optionViews(s, f.run!, stageOf(s)).filter(o => o.open)) if (run(s, { do: 'field_choose', option: o.id }).ok) break;
  }
  expect(onward(s).length).toBeGreaterThan(0); breakBlade(s, s.worlds[s.field!.world], s.field!.planet); change(s); run(s, { do: 'come_home' }); expect(s.field!.step).toBe('shut'); return s;
}

type Node = VNode<Record<string, any>>;
const all = (n: unknown): Node[] => Array.isArray(n) ? n.flatMap(all) : n && typeof n === 'object' ? [n as Node, ...all((n as Node).props.children)] : [];
const text = (n: unknown): string => Array.isArray(n) ? n.map(text).join('') : typeof n === 'string' || typeof n === 'number' ? String(n) : n && typeof n === 'object' ? text((n as Node).props.children) : '';
const screen = () => all(ShutGate({ s: game(), f: game().field! }));
const rows = () => screen().filter(n => n.type === 'button' && n.props.class === 'choose');
const face = () => screen().find(n => n.type === 'button' && n.props.class === 'lead');
const press = (n: Node) => n.props.onClick({});
const tipOf = (n: Node) => all(n.props['data-tip']());
const words = () => screen().filter(n => n.type === 'p').map(text).join(' ');

describe('the screen at a shut gate', () => {
  it('is what the field shows, with the title and the reason', () => {
    const s = shut(); expect((Field({ s }) as Node).type).toBe(ShutGate);
    expect(screen().filter(n => n.type === 'h2').map(text)).toEqual(['The gate stays shut']); expect(words()).toContain('The call blade is broken. Without it nobody opens this gate from here.'); expect(words()).not.toContain('down');
  });
  it('shows every way out with its cost, and why one is not possible', () => {
    const s = shut(s => { s.openings = 0; }), ways = waysOut(s), seen = rows();
    expect(seen).toHaveLength(ways.length); expect(seen.map(text)).toEqual([expect.stringContaining('Mend the blade'), expect.stringContaining('Have the base open the gate'), expect.stringContaining('Wait for the reactor')]);
    expect(text(seen[0])).toContain(`${ways[0].who![0].chance}%`); expect(text(seen[0])).toContain('Once. If it fails, they are shaken.'); expect(text(seen[1])).toContain('Takes a charged gate window'); expect(text(seen[2])).toContain(`Takes ${span(ways[2].wait!)}. Everybody gets more tired.`);
    expect(seen[1].props['aria-disabled']).toBe('true'); expect(text(seen[1])).toContain('The gate is still charging.'); const before = JSON.stringify(s); press(seen[1]); expect(JSON.stringify(game())).toBe(before);
  });
  it('gives the mending to somebody else when the face is pressed', () => {
    const s = shut(), who = waysOut(s)[0].who!; expect(who.length).toBeGreaterThan(1); press(face()!); expect(ui.leads.w_mend).toBe(who[1].lead.id);
    expect(text(face())).toBe(who[1].lead.short); expect(text(rows()[0])).toContain(`${who[1].chance}%`); press(rows()[0]); expect(game().field!.tried).toBe(true);
  });
  it('names the others and their chances in the tip of the face, as a scene does', () => {
    const s = shut(), who = waysOut(s)[0].who!, others = (from: typeof who) => `Click for somebody else: ${from.map(k => `${k.lead.short} ${k.chance}%`).join(', ')}.`;
    const said = () => tipOf(face()!).filter(n => n.type === 'small').map(text), sum = (n: Node) => tipOf(n).find(k => k.type === OddsSum)!.props;
    expect(said()).toEqual([others(who.slice(1))]); expect(sum(face()!)).toEqual({ odds: who[0], skill: 'craft' }); expect(sum(rows()[0])).toEqual({ odds: who[0], skill: 'craft' });
    press(face()!); expect(said()).toEqual([others(who.filter(k => k !== who[1]))]); expect(sum(rows()[0])).toEqual({ odds: who[1], skill: 'craft' });
  });
  it('says in a tip why a way is not possible, as a scene does', () => {
    shut(s => { s.openings = 0; }); expect(tipOf(rows()[1]).map(text)).toEqual(['The gate is still charging.']);
  });
  it('has no face for a mending that cannot be tried', () => { shut(s => { s.field!.routed = true; }); expect(face()).toBeUndefined(); expect(text(rows()[0])).toContain('They are still standing round it.'); });
  it('says that waiting makes it worse for somebody who is down', () => {
    const s = shut(s => { teamOf(s)[0].hp = 0; }), c = teamOf(s)[0];
    expect(words()).toContain(`${c.short} is down. Waiting makes it worse`); expect(words()).toContain(`${survival(s, c).chance}% now, ${survival(s, c, 1).chance}% after`);
  });
  it('does not name somebody who is down but already home', () => {
    shut(s => { teamOf(s)[0].hp = 0; s.field!.through = [s.field!.team[0]]; });
    expect(words()).not.toContain('is down');
  });
  it('ends in the report when the base opens the gate', () => {
    shut(s => { s.openings = 1; }); press(rows()[1]); for (let i = 0; i < 20 && game().field!.step === 'scene'; i++) { const s = game(), f = s.field!; if (f.run!.last) run(s, { do: 'field_next' }); else for (const o of optionViews(s, f.run!, stageOf(s)).filter(o => o.open)) if (run(s, { do: 'field_choose', option: o.id }).ok) break; }
    expect(game().field!.step).toBe('over'); expect(game().field!.report).not.toBeNull();
  });
});

describe('the keys at a shut gate', () => {
  let down: (e: unknown) => void;
  beforeAll(() => {
    vi.stubGlobal('addEventListener', (type: string, f: (e: unknown) => void) => { if (type === 'keydown') down = f; });
    vi.stubGlobal('HTMLInputElement', class {}); vi.stubGlobal('HTMLTextAreaElement', class {}); vi.stubGlobal('HTMLSelectElement', class {}); vi.stubGlobal('HTMLButtonElement', class {});
    vi.stubGlobal('document', { activeElement: null, querySelectorAll: () => rows().map(n => ({ dataset: { hot: n.props['data-hot'] }, offsetParent: {}, click: () => press(n) })) });
    listen();
  });
  afterAll(() => vi.unstubAllGlobals());
  const key = (k: string) => down({ key: k, code: /\d/.test(k) ? `Digit${k}` : k, preventDefault: () => {} });
  const taken = (s: GameState): WayOut['how'] | 'none' => (game().field!.tried ? 'mend' : game().field!.opened ? (game().openings < s.openings ? 'home' : 'wait') : 'none');

  it.each([['1', 1, 'mend'], ['2', 1, 'home'], ['3', 0, 'wait'], ['Enter', 1, 'home'], ['Enter', 0, 'wait']] as const)('takes %s with %i windows for: %s', (k, windows, how) => {
    const before = structuredClone(shut(s => { s.openings = windows; })); key(k); expect(taken(before)).toBe(how);
  });
});
