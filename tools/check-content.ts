// Reads written scenes with the real rules and says what is wrong with them.
//   node tools/check-content.ts                      everything
//   node tools/check-content.ts src/content/scenes/green.ts   one file, with a table of what each choice is worth
import { basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BAL } from '../src/content/balance.ts';
import { BIOMES } from '../src/content/biomes.ts';
import { FOES } from '../src/content/foes.ts';
import { LIFE } from '../src/content/life.ts';
import { CALLS, ENCOUNTERS, EPISODES, EVENTS, SCENES } from '../src/content/index.ts';
import { harmAt, harmOf, leads, priceOf } from '../src/core/checks.ts';
import { newGame } from '../src/core/game.ts';
import type { BiomeId, Cond, Crew, Encounter, Episode, FoeId, Fx, GameState, Node, Option, Result, Scene, StationEvent } from '../src/core/types.ts';

export interface Problem { id: string; where: string; what: string; level: 'error' | 'warning' }
const words = (t: string): number => t.trim().split(/\s+/).filter(Boolean).length;
const PARTS = new Set(['they', 'them', 'their', 'theirs', 'was', 'has', 'is', 'self', 'full']), OLD = /\b(escheat|distraint|mortmain|arrears|remainder|tierce|quint|nominal|lattice|entail|usufruct|lien|escrow)\b/i, AMERICAN = /\b(colou?r(?<!colour)|gray|harbor|honor|favor|center|theater|traveler|traveling|plow|jewelry|neighbor|rumor|parlor|labor|armor|mold|pajamas|ax|toward)\b/i, WORN = /\b(ancient|mysterious|eldritch|ethereal|tapestry|testament|whispers?|shimmer(s|ing)?|suddenly|somehow|palpable|echoes of|otherworldly|unfathomable|loom(s|ing)?)\b/i;
const TWIST = /\b(is|was|are|were)n?'?t? not? [^.]{2,40}\. (It|They|He|She|This|That) (is|was|are|were) /;
function style(t: string, most: number, bad: (what: string, level?: Problem['level']) => void): void {
  const n = words(t.replace(/\{[^}]+\}/g, 'x')); if (n > most) bad(`${n} words, at most ${most}`, n > most * 1.25 ? 'error' : 'warning'); if (/[\u2013\u2014]| - /.test(t)) bad('a dash: use a full stop, a comma or a colon'); if (/\.\.\.|\u2026/.test(t)) bad('an ellipsis'); if ((t.match(/!/g) ?? []).length > 1) bad('more than one exclamation mark', 'warning');
  const am = t.match(AMERICAN); if (am) bad(`"${am[0]}": British spelling, please`); const w = t.match(WORN); if (w) bad(`"${w[0]}" is a worn word`, 'warning');
}
/** What lives on the planets: a name, one sentence, and what is remarkable about it. */
export function checkLife(list: Record<string, { name: string; text: string; marvel: string }> = LIFE): Problem[] {
  const out: Problem[] = []; for (const [id, l] of Object.entries(list)) for (const [where, t, most] of [['name', l.name, 3], ['text', l.text, 25], ['marvel', l.marvel, 25]] as const) { const bad = (what: string, level: Problem['level'] = 'error') => out.push({ id: `life ${id}`, where, what, level }); if (!t) bad('no text'); else { style(t, most, bad); if (TWIST.test(t)) bad('"It is not X. It is Y."', 'warning'); } } return out;
}
type Any = Scene & Partial<Encounter> & Partial<Episode> & Partial<StationEvent>;
const kindOf = (s: Any): 'encounter' | 'card' | 'episode' | 'epilogue' => (ENCOUNTERS.some(e => e.id === s.id) || s.variants || s.biomes || s.fight ? 'encounter' : 'line' in s ? 'card' : 'season' in s ? 'episode' : EVENTS.some(e => e.id === s.id) ? 'card' : EPISODES.some(e => e.id === s.id) ? 'episode' : s.id.startsWith('ending_') ? 'epilogue' : 'encounter');
const nodesOf = (s: Any): Record<string, Node> => s.nodes ?? { start: { text: s.text ?? '', also: s.also, options: s.options ?? [] } };
const results = (o: Option): [string, Result][] => (o.on ? (Object.entries(o.on) as [string, Result][]) : o.then ? [['then', o.then]] : []);
const effects = (fx: readonly Fx[] | undefined): Fx[] => (fx ?? []).flatMap(f => (f[0] === 'if' ? [f, ...effects(f[2]), ...effects(f[3])] : [f]));
const mentions = (c: Cond | undefined, k: string): boolean => !c ? false : Array.isArray(c) ? c[0] === k : 'all' in c ? c.all.some(x => mentions(x, k)) : 'any' in c ? c.any.some(x => mentions(x, k)) : mentions(c.not, k);

export function check(list: Any[]): Problem[] {
  const out: Problem[] = [], ids = new Map<string, number>(); for (const e of [...ENCOUNTERS, ...EVENTS, ...EPISODES, ...CALLS]) ids.set(e.id, (ids.get(e.id) ?? 0) + 1); let twist = 0, noun = 0;
  for (const s of list) {
    const kind = kindOf(s), bad = (where: string, what: string, level: Problem['level'] = 'error') => out.push({ id: s.id, where, what, level }), nodes = nodesOf(s), names = new Set(['victim', 'other', 'world', 'system', 'owner', ...Object.keys(s.cast ?? {})]), long = kind === 'episode' || kind === 'epilogue';
    if (!/^[a-z][a-z0-9_]*$/.test(s.id)) bad('id', 'use small letters, digits and underscores'); if ((ids.get(s.id) ?? 0) > 1) bad('id', 'this id is used twice'); if (!s.title) bad('title', 'missing'); else if (words(s.title) > 6) bad('title', 'at most six words');
    const prose = (where: string, t: string, most: number, lead: boolean) => {
      if (!t) { bad(where, 'no text'); return; } style(t, most, (what, level) => bad(where, what, level)); if (TWIST.test(t)) twist++;
      for (const m of t.matchAll(/\{(\w+)(?:\.(\w+))?\}/g)) { const key = m[1][0].toLowerCase() + m[1].slice(1); if (key === 'lead' ? !lead : !names.has(key)) bad(where, key === 'lead' ? '{lead} is only known after a choice' : `nobody is called {${key}} here: add them to cast`); if (m[2] && !PARTS.has(m[2].toLowerCase())) bad(where, `{${m[1]}.${m[2]}} is not something I can fill in`); }
      if (/\{[^}]*$/.test(t)) bad(where, 'a { that never closes');
    };
    const cap = kind === 'encounter' ? 60 : kind === 'card' ? 60 : kind === 'epilogue' ? 140 : 75, hit = new Set<string>(), first = (s.nodes ? nodes.start?.text : s.text) ?? ''; if (/^(A|An|The) /.test(first)) noun++;
    if (s.nodes && !s.nodes.start) bad('nodes', 'the first node must be called "start"'); if (s.nodes && (s.text || s.options)) bad('nodes', 'use either nodes or text and options, not both');
    const walk = (n: string) => { if (hit.has(n) || !nodes[n]) return; hit.add(n); for (const o of [...nodes[n].options, ...(n === 'start' ? (s.variants ?? []).flatMap(v => (v.swap ? [v.swap[1]] : [])) : [])]) for (const [, r] of results(o)) { if (r.goto) walk(r.goto); for (const f of effects(r.fx)) if (f[0] === 'clash' && f[2]) { if (f[2].win) walk(f[2].win); if (f[2].lose) walk(f[2].lose); } } }; walk('start'); if (s.late) walk(s.late);
    for (const n of Object.keys(nodes)) if (!hit.has(n)) bad(n, 'nothing leads to this node');
    const option = (o: Option, at: string, all: Option[]) => {
      const n = words(o.label); if (n > 9) bad(at, `button of ${n} words, at most 9`); if (/\{lead/.test(o.label)) bad(at, 'a button cannot name the leader: the player still has to pick'); if (OLD.test(o.label)) bad(at, `"${o.label.match(OLD)![0]}" is an old word: not on a button`); for (const m of o.label.matchAll(/\{(\w+)/g)) if (!names.has(m[1]) && m[1] !== 'lead') bad(at, `nobody is called {${m[1]}} here`);
      if (!!o.check !== !!o.on) bad(at, 'a check needs `on`, and `on` needs a check'); if (!o.check && !o.then) bad(at, 'nothing happens: add `then`'); if (o.need && !o.why) bad(at, 'say why it is closed: `why`'); if (o.check && (o.check.diff < -4 || o.check.diff > 4)) bad(at, 'difficulty runs from -4 to +4'); if (o.check && !o.check.tags?.length) bad(at, 'give the check one or two tags', 'warning'); if ((o.check?.tags?.length ?? 0) > 3) bad(at, 'at most three tags');
      if (o.check?.harm === 'grave' && ((s.tier?.[0] ?? 1) < 2 || all.length < 2) && kind === 'encounter') bad(at, 'grave harm only from danger 2, and never as the only way');
      for (const [band, r] of results(o)) {
        prose(`${at}, ${band}`, r.text, long ? 60 : 38, true); for (const a of r.also ?? []) prose(`${at}, ${band}, also`, a.text, 30, true); if (r.goto && !nodes[r.goto]) bad(`${at}, ${band}`, `goes to "${r.goto}", which does not exist`);
        for (const f of effects(r.fx)) {
          if (kind === 'encounter' && (f[0] === 'gain' || f[0] === 'lose')) bad(`${at}, ${band}`, `an amount (${f.join(' ')}): use pay or toll`); if (kind === 'encounter' && f[0] === 'wound' && o.check) bad(`${at}, ${band}`, 'the rules wound people after a failed check: remove this, or set `harm`'); if (f[0] === 'pay' && (f[2] <= 0 || f[2] > 2.2)) bad(`${at}, ${band}`, `pays ${f[2]}: a share between 0.1 and 2`);
          if (f[0] === 'later' && !SCENES[f[1]]) bad(`${at}, ${band}`, `sets "${f[1]}" for later, which does not exist`, 'warning'); if (f[0] === 'clash') { const foe = FOES[f[1] as FoeId] as (typeof FOES)[FoeId] & { biomes?: BiomeId[] }; if (kind === 'encounter' && !s.called) { const [a, b] = s.tier ?? [1, 4]; if (a < foe.tier[0] || b > foe.tier[1]) bad(at, `${foe.name} live at danger ${foe.tier.join(' to ')}: set tier`, 'warning'); if (foe.biomes && (!s.biomes || s.biomes.some(k => !foe.biomes!.includes(k)))) bad(at, `${foe.name} live only in ${foe.biomes.join(', ')}: set biomes`); } }
        }
      }
    };
    for (const [n, node] of Object.entries(nodes)) {
      prose(n, node.text, cap, false); for (const a of node.also ?? []) prose(`${n}, also`, a.text, 40, false); const k = node.options.length; if (kind !== 'epilogue' && !k) bad(n, 'no options: a dead end'); if (k > 5) bad(n, 'more than five options'); if (kind === 'encounter' && n === 'start' && k < 2) bad(n, 'a choice needs two options'); if (new Set(node.options.map(o => o.id)).size < k) bad(n, 'two options with one id');
      for (const o of node.options) option(o, `${n}, ${o.id}`, node.options);
      if (k && !node.options.some(o => !o.need && !o.show && !o.cost)) bad(n, 'everybody must be able to do at least one of these: one option without show, need or cost');
    }
    if (kind === 'encounter') { for (const [i, v] of (s.variants ?? []).entries()) { prose(`variant ${i + 1}`, v.text, cap, false); if (v.swap) { if (!nodes.start?.options.some(o => o.id === v.swap![0])) bad(`variant ${i + 1}`, `swaps "${v.swap[0]}", which is not there`); option(v.swap[1], `variant ${i + 1}, ${v.swap[1].id}`, nodes.start?.options ?? []); } } if (!s.called && (s.variants?.length ?? 0) < 2 && !s.once && !s.minor) bad('variants', 'two more ways to tell it, please', 'warning'); if (s.fight && !JSON.stringify(nodes).includes('"clash"')) bad('fight', 'marked as a fight, but nobody fights'); if (!s.fight && !s.called && Object.values(nodes).some(n => n.options.some(o => !o.check && effects(o.then?.fx).some(f => f[0] === 'clash')))) bad('fight', 'a certain fight: mark it `fight: true`', 'warning'); }
    if (kind === 'card') { if (!s.line) bad('line', 'one line for the card'); else prose('line', s.line, 16, false); if (s.lasts !== 0 && !s.ignored) bad('ignored', 'say what happens when nobody answers'); if (s.ignored) prose('ignored', s.ignored.text, 22, false); }
    if (kind === 'episode') { if (!s.recap) bad('recap', 'missing'); else prose('recap', s.recap, 26, false); if (!s.hook && !s.finale && !s.personal) bad('hook', 'missing'); if (s.expires && !s.late && !s.missed) bad('expires', 'say what is lost: `missed`, or give a `late` node'); if (s.late && !nodes[s.late]) bad('late', 'that node does not exist'); if (mentions(s.when, 'role')) bad('when', 'roles are only known on an expedition'); }
  }
  if (list.length > 7 && noun / list.length > 0.55) out.push({ id: '(the whole file)', where: 'openings', what: `${noun} of ${list.length} scenes open with A, An or The: vary them`, level: 'warning' }); if (twist > Math.max(2, list.length / 8)) out.push({ id: '(the whole file)', where: 'style', what: `"It is not X. It is Y." ${twist} times: once is plenty`, level: 'warning' });
  return out;
}

// ---- what a choice is worth --------------------------------------------------------------------------------------
/** In Supply: a wound, by danger. Going down is worth so many wounds, because some of them do not get up. */
const WOUND = [4, 5, 6.5, 8], DOWN = 6, LEVEL = [0, 1, 3, 4];
/** Every mixed team of three, as good as people are when they go to places this dangerous. */
function teams(s: GameState, danger: number): Crew[][] { const all = s.crew.map(c => ({ ...c, traits: [], hp: 3, skill: Object.fromEntries(Object.entries(c.skill).map(([k, v]) => [k, v + LEVEL[danger - 1]])) as Crew['skill'] })), out: Crew[][] = []; for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) for (let c = b + 1; c < all.length; c++) { const t = [all[a], all[b], all[c]]; out.push(t); for (let i = 0; i < 3; i++) out.push(t.map((m, j) => (i === j ? { ...m, hp: 1 } : m))); } return out; }
function worthOf(fx: readonly Fx[] | undefined, stake: number, times: number, danger: number): number { let n = 0; for (const f of fx ?? []) switch (f[0]) { case 'pay': n += stake * f[2] * times; break; case 'toll': n -= stake * f[1]; break; case 'echo': n -= 0.7 * f[1]; break; case 'strain': n -= 1.5 * f[2] * (f[1] === 'all' ? 3 : 1); break; case 'relic': n += 8; break; case 'kit': n += 6; break; case 'chords': n += 4 * f[1]; break; case 'friend': n += 8 * f[2]; break; case 'recruit': n += 15; break; case 'opinion': n += 0.3 * f[2]; break; case 'wound': n -= WOUND[danger - 1] * f[2] * (f[1] === 'all' ? 3 : 1); break; case 'clash': { const p = Math.max(0.1, Math.min(0.95, 0.68 - 0.1 * (f[2]?.resolve ?? 0) - 0.11 * (f[2]?.strength ?? 0))); n += p * stake * (f[2]?.pay ?? 1) - (1.5 - p) * WOUND[danger - 1] * 0.9; break; } case 'if': n += worthOf(f[2], stake, times, danger); break; } return n; }
export function values(s: GameState, e: Any, danger: number, team: Crew[], options: Option[], used: string[] = [], deep = 0): { o: Option; v: number; chance: number }[] {
  const stake = BAL.pay.world[danger - 1] * BAL.pay.stage[1], par = BAL.par.world[danger - 1], next = (r: Result | undefined, u: string[]): number => (r?.goto && deep < 5 ? Math.max(...values(s, e, danger, team, nodesOf(e)[r.goto].options, u, deep + 1).map(k => k.v), 0) : 0);
  return options.flatMap(o => {
    const role = o.need && Array.isArray(o.need) && o.need[0] === 'role' ? o.need[1] : null; if (role && !team.some(c => c.role === role)) return []; if (!o.check) return [{ o, v: worthOf(o.then?.fx, stake, 1, danger) + next(o.then, used) - Object.values(o.cost ?? {}).reduce((a, b) => a + b, 0), chance: 100 }];
    const pool = o.check.apart ? team.filter(c => !used.includes(c.id)) : team; if (!pool.length) return []; const alone = o.check.apart && !used.length; return [(alone ? pool.flatMap(c => leads(s, [c], o.check!, { par, all: [] })) : leads(s, pool, o.check, { par, all: [] })).map(k => { const p = k.chance / 100, h = harmAt(danger + 1, harmOf(o.check!)), w = WOUND[danger - 1], price = priceOf(o.check!) === 'wound' ? w * (k.lead.hp <= 1 ? DOWN : 1) : priceOf(o.check!) === 'echo' ? 1.4 : priceOf(o.check!) === 'none' ? 0 : 1.5, u = [...used, k.lead.id];
    const hurt = harmOf(o.check!) === 'none' ? 0 : 1.5 + w * (h.down || (h.lead && k.lead.hp <= h.lead) ? DOWN : h.lead) + w * h.other, set = o.on!.setback ?? o.on!.success; return { o, v: p * (worthOf(o.on!.success.fx, stake, 1 + 1 / 12, danger) + next(o.on!.success, u)) + (1 - p) * 0.4 * (worthOf(set.fx, stake, 0.5, danger) - price + next(set, u)) + (1 - p) * 0.6 * (worthOf(o.on!.failure.fx, stake, 1, danger) - hurt + next(o.on!.failure, u)), chance: k.chance }; }).sort((x, y) => y.v - x.v)[0]];
  });
}
/** For how many teams each option is the best one. An option nobody would pick is not a choice. */
export function table(e: Any): { text: string; dull: string[] } {
  const s = newGame(1), [a, b] = e.tier ?? [1, 4], best = new Map<string, number>(), mean = new Map<string, number[]>(), opts = nodesOf(e).start.options; let n = 0; for (let d = a; d <= b; d++) for (const t of teams(s, d)) { const v = values(s, e, d, t, opts); if (!v.length) continue; n++; for (const k of v) mean.set(k.o.id, [...(mean.get(k.o.id) ?? []), k.v / BAL.pay.world[d - 1]]); const top = v.sort((x, y) => y.v - x.v)[0]; best.set(top.o.id, (best.get(top.o.id) ?? 0) + 1); }
  const share = (id: string) => Math.round((100 * (best.get(id) ?? 0)) / Math.max(1, n)), avg = (l: number[]) => l.reduce((x, y) => x + y, 0) / Math.max(1, l.length); return { text: opts.map(o => `${o.id} ${share(o.id)}% (${avg(mean.get(o.id) ?? [0]).toFixed(2)})`).join('   '), dull: opts.filter(o => share(o.id) < 4 || share(o.id) > 88).map(o => `${o.id} is ${share(o.id) > 88 ? 'nearly always' : 'almost never'} the best choice (${share(o.id)}%)`) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const file = process.argv[2], from = file ? ((await import(pathToFileURL(resolve(file)).href)) as Record<string, unknown>) : null, list = (from ? Object.values(from).filter(Array.isArray).flat() : Object.values(SCENES)) as Any[], scenes = list.filter(s => s && typeof s === 'object' && 'id' in s && ('options' in s || 'nodes' in s || 'text' in s));
  const found = [...check(scenes), ...(file ? [] : checkLife())], all = scenes.reduce((n, s) => n + words(JSON.stringify(s).replace(/[^\p{L}\p{N}'\s]/gu, ' ')), 0); if (file) for (const e of scenes) if (kindOf(e) === 'encounter' && !e.called && nodesOf(e).start) { const t = table(e); console.log(`${e.id.padEnd(22)} ${t.text}`); for (const d of t.dull) found.push({ id: e.id, where: 'balance', what: `${d}. Fine now and then, if the story or a deed makes up for it`, level: 'warning' }); }
  for (const p of found.sort((a, b) => (a.level === b.level ? 0 : a.level === 'error' ? -1 : 1))) console.log(`${p.level === 'error' ? 'ERROR  ' : 'warning'} ${p.id}: ${p.where}: ${p.what}`); const e = found.filter(p => p.level === 'error').length, biomes = Object.keys(BIOMES).length; void biomes;
  console.log(`\n${file ? basename(file) : 'everything'}: ${scenes.length} scenes, about ${all} words, ${e} errors, ${found.length - e} warnings`); process.exit(e ? 1 : 0);
}
