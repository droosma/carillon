// A stand-in deck with the right shape and no story: twelve kinds of encounter, spread the way the real one will be.
// Used to balance the numbers before, and apart from, the writing.
import { BIOMES } from '../src/content/biomes.ts';
import { FOES } from '../src/content/foes.ts';
import { ENCOUNTERS, SCENES } from '../src/content/index.ts';
import type { BiomeId, Check, Encounter, FoeId, Fx, Node, Option, Res, Skill, Tag } from '../src/core/types.ts';

const TAGS: Record<Skill, Tag[][]> = { force: [['hazard'], ['climb']], scout: [['hazard'], ['climb'], ['beast']], craft: [['tech'], ['ruin']], lore: [['ruin'], ['lattice'], ['medical']], accord: [['talk'], ['trade']] };
const RES: Res[] = ['supply', 'supply', 'insight', 'supply', 'supply', 'influence', 'supply', 'insight', 'bellmetal'];
const SPREAD: Skill[] = ['scout', 'craft', 'lore', 'force', 'accord', 'scout', 'craft', 'force', 'lore'];

function build(kind: number, id: string, X: Skill, Y: Skill, res: Res, k: number): Encounter {
  const pay = (n: number): Fx[] => [['pay', res, n]], tag = (s: Skill): Tag[] => TAGS[s][k % TAGS[s].length];
  const roll = (oid: string, skill: Skill, diff: number, n: number, more: Partial<Check> = {}, fx: Fx[] = [], fail: Fx[] = []): Option => ({ id: oid, label: `${skill} ${diff}`, check: { skill, diff, tags: tag(skill), ...more }, on: { success: { text: 'ok', fx: [...pay(n), ...fx] }, failure: { text: 'no', fx: fail } } });
  const sure = (n: number, fx: Fx[] = []): Option => ({ id: 'sure', label: 'sure', then: { text: 'fine', fx: [...pay(n), ...fx] } }), some = (options: Option[], more: Partial<Encounter> = {}): Encounter => ({ id, title: id, text: 'text', options, ...more });
  const two: Fx[] = [['strain', 'lead', 1], ['strain', 'other', 1]];
  switch (kind) {
    case 1: return some([roll('x', X, 0, 1), roll('y', Y, 1, 1.1, {}, [['echo', 1]]), sure(0.5, two)]);
    case 2: return some([roll('x', X, -1, 1), roll('y', Y, 1, 1.2, { harm: 'light' }, [['echo', 1]])]);
    case 3: { const say = (oid: string, diff: number): Node => ({ text: 'then', options: [{ ...roll(oid, 'accord', diff, 1), id: oid }] }); const read = roll('read', 'lore', 0, 0.01, { harm: 'strain' }); read.on = { success: { text: 'read', goto: 'read' }, failure: { text: 'misread', goto: 'misread' } }; return { id, title: id, nodes: { start: { text: 'text', options: [roll('x', 'accord', 0, 1.2, { harm: 'light', price: 'strain' }), read, sure(0.7, [['toll', 0.25]])] }, read: say('talk', -3), misread: say('talk', 2) } }; }
    case 4: return some([roll('take', 'scout', 1, 1.5, { tags: ['stealth'] }), roll('ask', 'accord', 0, 1, { harm: 'strain' }), sure(0.8, [['toll', 0.35]])]);
    case 5: return some([sure(1, [['toll', 0.45]]), roll('x', 'accord', 1, 1.3, { harm: 'light', price: 'strain' }), roll('y', 'lore', 2, 1.4)]);
    case 6: return some([roll('in', X, -2, 1.6, { harm: 'grave' }), roll('rig', Y, 0, 1), sure(0.35)], { tier: [2, 4] });
    case 7: { const go = (diff: number, to: string): Option => { const o = roll('more', X, diff, 0.65, { price: 'strain' }, [['echo', 1]]); if (to) { o.on!.success.goto = to; } return o; }, stop: Option = { id: 'stop', label: 'stop', then: { text: 'enough' } }; return { id, title: id, nodes: { start: { text: 'text', options: [go(-2, 'b'), roll('grab', Y, 0, 1, { harm: 'light' })] }, b: { text: 'again', options: [go(0, 'c'), stop] }, c: { text: 'again', options: [go(2, ''), stop] } } }; }
    case 8: return some([roll('near', X, -3, 0.6, { harm: 'light', price: 'strain' }), roll('mid', X, 0, 1.1), roll('back', X, 3, 1.9, { harm: 'heavy' })]);
    case 10: return some([roll('treat', 'lore', -1, 0.8, { harm: 'strain', tags: ['medical'] }), roll('carry', 'force', -1, 1.1), roll('search', 'craft', 0, 1.3)]);
    case 11: return some([roll('creep', 'scout', -1, 1, { tags: ['stealth'] }), roll('rush', 'force', 0, 1.2, { harm: 'heavy' }), sure(0.6, [['strain', 'all', 1]])]);
    default: { const first = roll('split', X, -1, 0.7, { harm: 'light', apart: true }); first.on!.success.goto = 'both'; first.on!.failure.goto = 'half'; const second = (n: number): Node => ({ text: 'then', options: [roll('other', Y, -1, n, { harm: 'light', apart: true })] }); return { id, title: id, nodes: { start: { text: 'text', options: [{ ...first, need: ['team', '>=', 2], why: 'alone' }, roll('here', X, 0, 1), roll('there', Y, 0, 1)] }, both: second(1.1), half: second(0.7) } }; }
  }
}
/** The way into a fight: talk, climb, or go. */
function standoff(id: string, foe: FoeId, k: number): Encounter {
  const deaf = FOES[foe].mindless, X: Skill = deaf ? (k % 2 ? 'craft' : 'lore') : 'accord';
  return { id, title: id, fight: true, tags: ['combat', X === 'accord' ? 'talk' : 'tech'], tier: FOES[foe].tier, biomes: (FOES[foe] as { biomes?: BiomeId[] }).biomes, text: 'text', options: [
    { id: 'talk', label: 'talk', check: { skill: X, diff: 0, tags: X === 'accord' ? ['talk'] : ['tech'], harm: 'strain' }, on: { success: { text: 'ok', fx: [['pay', 'supply', 0.8]] }, failure: { text: 'no', fx: [['clash', foe, { strength: 1, pay: 1 }]] } } },
    { id: 'above', label: 'above', check: { skill: 'scout', diff: 0, tags: ['climb'], harm: 'none', price: 'none' }, on: { success: { text: 'ok', fx: [['clash', foe, { resolve: -2, pay: 1.1 }]] }, setback: { text: 'so so', fx: [['clash', foe, { resolve: -1, pay: 1.1 }]] }, failure: { text: 'no', fx: [['clash', foe, { strength: 1, pay: 1.1 }]] } } },
    { id: 'fight', label: 'fight', then: { text: 'go', fx: [['clash', foe, { pay: 1.3 }]] } } ] };
}
/** Swap the written deck for this one. */
export function synth(): void {
  const list: Encounter[] = [], kinds = [1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12]; let k = 0; const next = (biome?: BiomeId) => { const kind = kinds[k % kinds.length], [a, b] = biome ? BIOMES[biome].asks : [SPREAD[k % SPREAD.length], SPREAD[(k + 4) % SPREAD.length]], flip = k % 2 === 1; const e = build(kind, `synth_${k}`, flip ? b : a, flip ? a : b === a ? 'scout' : b, RES[k % RES.length], k); if (biome) e.biomes = [biome]; list.push(e); k++; return e; };
  for (let i = 0; i < 24; i++) next(); for (const b of Object.keys(BIOMES) as BiomeId[]) for (let i = 0; i < 4; i++) next(b); (['escheat', 'longtow', 'colloquy', 'stillwright', 'quittance'] as const).forEach(p => { next().power = p; }); const foes = (Object.keys(FOES) as FoeId[]).filter(f => FOES[f].kind !== 'boss'); for (let i = 0; i < 18; i++) list.push(standoff(`synth_fight_${i}`, foes[i % foes.length], i));
  // a few of them have something else to find
  list.forEach((e, i) => { const o = (e.options ?? []).find(p => p.on); if (o && i % 6 === 0) o.on!.success.fx!.push(['chords', 1]); if (o && i % 11 === 3) o.on!.success.fx = [['pay', 'supply', 0.5], ['relic', 'random']]; if (o && i % 13 === 5) o.on!.success.fx!.push(['kit', 'random']); });
  const keep = ENCOUNTERS.filter(e => e.called); ENCOUNTERS.length = 0; ENCOUNTERS.push(...keep, ...list); for (const e of list) SCENES[e.id] = e;
}
