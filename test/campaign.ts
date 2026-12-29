// Plays whole campaigns and stops at the first broken rule. Plain checks: this runs millions of times.
import { it } from 'vitest';
import { play, type Style } from '../tools/bot.ts';
import type { GameState } from '../src/core/types.ts';
import { CAMPAIGN_LIMIT } from './helpers.ts';

function rules(s: GameState): string {
  for (const k of ['supply', 'bellmetal', 'insight', 'influence'] as const) if (!(s.res[k] >= 0)) return `${k} is ${s.res[k]}`;
  for (const k of ['mandate', 'echo', 'wall'] as const) if (!(s[k] >= 0 && s[k] <= 100)) return `${k} is ${s[k]}`;
  if (!(s.openings >= 0 && s.openings <= 9)) return `openings is ${s.openings}`; const ids = new Set<string>();
  for (const m of s.crew) { if (ids.has(m.id)) return `${m.id} is on the crew twice`; ids.add(m.id); if (!(m.hp >= 0 && m.hp <= m.maxHp)) return `${m.id} has ${m.hp} health`; if (new Set(m.perks).size !== m.perks.length) return `${m.id} has a perk twice`; if (m.state === 'training' && !m.training) return `${m.id} trains nothing`; if (!s.field && m.state === 'away' && !m.left) return `${m.id} never came home`; if (m.state === 'missing' && !s.worlds.some(w => w.rescue?.crew.includes(m.id))) return `${m.id} is missing nowhere`; if (m.skill.force > 10 || m.skill.lore > 10) return `${m.id} is too good`; }
  for (const w of s.worlds) if (w.silent && (w.station || w.site || w.rescue)) return `${w.name} is silent and busy`; if (s.field && s.raid) return 'out and under attack at once'; if (!(s.second >= 0 && s.second < 150)) return `second ${s.second}`; if (!(s.charge >= 0 && s.charge < 1)) return `charge ${s.charge}`; for (const [k, v] of Object.entries(s.part)) if (!(Math.abs(v) < 1.001)) return `${k} has ${v} parts`; return '';
}
export const campaigns = (style: Style, from: number, count: number): void => { for (let i = 0; i < count; i++) it(`${style} ${from + i} keeps the rules from start to end`, () => { let last = ''; const s = play(from + i, style, 'standard', { step: (g, c) => { const bad = rules(g); if (bad) throw new Error(`week ${g.week}, after ${last || 'start'} then ${JSON.stringify(c)}: ${bad}`); last = c.do; } }); if (!s.ending && s.week < 55) throw new Error('stopped early'); JSON.parse(JSON.stringify(s)); }, CAMPAIGN_LIMIT); };
