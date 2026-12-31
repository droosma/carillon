// Decides whether something in the content applies right now.
import { opinion } from './powers.ts';
import { working } from './mods.ts';
import type { Cmp, Cond, Crew, GameState, MinorId, Place, PowerId } from './types.ts';

const cmp = (a: number, op: Cmp, b: number): boolean => (op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : op === '>=' ? a >= b : op === '==' ? a === b : a !== b);
export interface CondContext { team?: Crew[]; world?: Place; approach?: string; kits?: string[] }
export function holds(s: GameState, c: Cond | undefined, x: CondContext = {}): boolean {
  if (!c) return true;
  if (!Array.isArray(c)) return 'all' in c ? c.all.every(k => holds(s, k, x)) : 'any' in c ? c.any.some(k => holds(s, k, x)) : !holds(s, c.not, x);
  switch (c[0]) {
    case 'flag': return c.length === 2 ? (s.flags[c[1]] ?? 0) > 0 : cmp(s.flags[c[1]] ?? 0, c[2], c[3]);
    case 'choice': return s.choices[c[1]] === c[2];
    case 'lasting': return s.lasting[c[1]] !== undefined;
    case 'held': return s.crew.some(p => p.state === 'held');
    case 'week': return cmp(s.week, c[1], c[2]);
    case 'season': return cmp(s.season, c[1], c[2]);
    case 'res': return cmp(c[1] === 'mandate' || c[1] === 'echo' || c[1] === 'wall' ? s[c[1]] : s.res[c[1]], c[2], c[3]);
    case 'far': return !!s.far && s.far.left <= 0 && s.crew.some(p => p.far && p.state !== 'dead' && p.state !== 'missing');
    case 'topic': return s.study.done.includes(c[1]);
    case 'room': return working(s, c[1]);
    case 'kit': return x.kits ? x.kits.includes(c[1]) : s.kits.includes(c[1]);
    case 'relic': return s.relics.some(r => r.id === c[1] && r.state !== 'returned');
    case 'met': return c[1] in s.powers ? s.powers[c[1] as PowerId].met : s.minors[c[1] as MinorId].met;
    case 'opinion': return s.powers[c[1]].met && cmp(opinion(s, c[1]), c[2], c[3]);
    case 'friend': return s.minors[c[1]].friend && !s.minors[c[1]].lost;
    case 'treaty': return c.length === 2 ? s.powers[c[1]].treaties.length > 0 : s.powers[c[1]].treaties.includes(c[2]);
    case 'crew': return s.crew.some(p => p.id === c[1] && p.state !== 'dead' && p.state !== 'missing' && p.state !== 'held');
    case 'dead': return s.crew.some(p => p.id === c[1] && p.state === 'dead');
    case 'lost': return cmp(s.crew.filter(p => p.state === 'dead').length, c[1], c[2]);
    case 'visited': return cmp(s.worlds.filter(w => w.kind === 'world' && w.know === 3).length, c[1], c[2]);
    case 'stations': return cmp(s.worlds.filter(w => w.station === 1).length, c[1], c[2]);
    case 'silent': return cmp(s.worlds.filter(w => w.silent && w.kind === 'world').length, c[1], c[2]);
    case 'power': return cmp(s.powers[c[1]].strength, c[2], c[3]);
    case 'done': return s.done.includes(c[1]);
    case 'built': return !!x.world && s.worlds[x.world.i].planets.some(p => p.works.some(b => b.id === c[1] && b.left <= 0));
    case 'resident': return s.crew.some(p => p.state === 'posted' && p.post === x.world?.i && (!c[1] || p.role === c[1]));
    case 'role': return !!x.team?.some(p => p.role === c[1] && p.hp > 0);
    case 'team': return cmp(x.team?.filter(p => p.hp > 0).length ?? 0, c[1], c[2]);
    case 'biome': return x.world?.biome === c[1];
    case 'tier': return cmp(x.world?.tier ?? 1, c[1], c[2]);
    case 'owner': return c[1] === 'none' ? !x.world?.owner && !x.world?.minor : c[1] === 'minor' ? !!x.world?.minor : x.world?.owner === c[1];
    case 'approach': return x.approach === c[1];
  }
}
