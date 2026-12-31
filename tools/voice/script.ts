// Turns every written text into a recording script: who says what, and where somebody's name has to be filled in.
//   node tools/voice/script.ts [out.json]      out: .cache/voice/script.json, and .cache/voice/quotes.json for the casting
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { CALLS, ENCOUNTERS, EPISODES, EVENTS, SCENES } from '../../src/content/index.ts';
import { FOES, LAST_WORDS, TACTICS } from '../../src/content/foes.ts';
import { PROLOGUE } from '../../src/content/prologue.ts';
import { ARRIVE, HOME, SEASONS } from '../../src/content/voices.ts';
import { BAL } from '../../src/content/balance.ts';
import { keyOf } from '../../src/audio/lines.ts';

/** One stretch of speech by one voice. `t` is what is said; {name} stands for somebody who is only known in the game. */
export interface Part { voice: string; t: string }
export interface Line { key: string; pack: string; kind: 'story' | 'card' | 'world' | 'fight'; text: string; parts: Part[] }
type Any = Record<string, any>; // eslint-disable-line

/** Which voice says a quotation: worked out by hand and by reading, see cast.json. Without an entry the narrator reads it. */
const CAST = 'tools/voice/cast.json', cast: Record<string, string> = existsSync(CAST) ? JSON.parse(readFileSync(CAST, 'utf8')) : {};
export const quoteKey = (text: string, n: number): string => `${keyOf(text)}.${n}`;

/** Written words as they are said. */
export function spoken(t: string): string {
  return t.replace(/\*/g, '').replace(/\bDr\b\.?/g, 'Doctor').replace(/\bCol\b\.?/g, 'Colonel').replace(/(\d),(\d{3})/g, '$1$2').replace(/\s+/g, ' ').trim();
}
/** Narration and quotations, one after the other. A quotation keeps its closing comma, which says that the sentence goes on. */
export function cut(text: string): { quote: boolean; t: string }[] {
  const out: { quote: boolean; t: string }[] = []; let at = 0; for (const m of text.matchAll(/"([^"]+)"/g)) { const before = text.slice(at, m.index).trim(); if (before) out.push({ quote: false, t: before }); out.push({ quote: true, t: m[1].trim() }); at = m.index! + m[0].length; } const rest = text.slice(at).trim(); if (rest) out.push({ quote: false, t: rest }); return out;
}
function parts(text: string): Part[] {
  const list = cut(text), out: Part[] = []; let q = 0;
  for (const c of list) { const voice = c.quote ? cast[quoteKey(text, q++)] ?? 'narrator' : 'narrator', t = spoken(c.t); if (!/[\p{L}\p{N}]/u.test(t)) continue; const last = out.at(-1); if (last && last.voice === voice) last.t += /^[.,;:!?]/.test(t) ? t : ` ${t}`; else out.push({ voice, t }); }
  return out;
}

const lines = new Map<string, Line>(), quotes: { id: string; scene: string; face: string; text: string; quote: string }[] = [];
function add(pack: string, kind: Line['kind'], text: string | undefined, face = ''): void {
  if (!text) return; const key = keyOf(text); if (lines.has(key)) return; lines.set(key, { key, pack, kind, text, parts: parts(text) }); let n = 0; for (const c of cut(text)) if (c.quote) quotes.push({ id: quoteKey(text, n++), scene: pack, face, text, quote: c.t });
}
for (const p of PROLOGUE as unknown as Any[]) add('opening', 'story', p.text, p.speaker);
for (const s of Object.values(SEASONS) as unknown as Any[]) for (const t of [s.question, s.text]) add('opening', 'story', t);
for (const [id, s] of Object.entries(SCENES) as [string, Any][]) {
  const kind = EPISODES.some(e => e.id === id) || id.startsWith('ending_') ? 'story' : EVENTS.some(e => e.id === id) || CALLS.some(e => e.id === id) ? 'card' : ENCOUNTERS.some(e => e.id === id) ? 'world' : 'story';
  const nodes: Any[] = s.nodes ? Object.values(s.nodes) : [{ text: s.text, also: s.also, options: s.options ?? [] }]; for (const v of s.variants ?? []) nodes.push({ text: v.text, also: v.also, options: v.swap ? [v.swap[1]] : [] });
  for (const n of nodes) { const face = n.face ?? s.face ?? ''; add(id, kind, n.text, face); for (const a of n.also ?? []) add(id, kind, a.text, face); for (const o of n.options ?? []) for (const r of [o.on?.triumph, o.on?.success, o.on?.setback, o.on?.failure, o.then].filter(Boolean)) { add(id, kind, r.text, face); for (const a of r.also ?? []) add(id, kind, a.text, face); } }
}
for (const t of [...BAL.priceHard, ...BAL.priceSoft, ...BAL.priceLoud]) add('fights', 'fight', t);
for (const [id, f] of Object.entries(FOES) as [string, Any][]) for (const t of [f.opening, f.broken, f.routed, f.talked]) add('fights', 'fight', t, id);
for (const t of Object.values(TACTICS) as unknown as Any[]) for (const x of [...t.good, ...t.bad]) add('fights', 'fight', x);
for (const x of Object.values(LAST_WORDS).flat()) add('fights', 'fight', x);
for (const list of Object.values(ARRIVE) as unknown as string[][]) for (const t of list) add('arrivals', 'world', t);
for (const list of Object.values(HOME) as unknown as string[][]) for (const t of list) add('arrivals', 'world', t);

const out = process.argv[2] ?? '.cache/voice/script.json'; mkdirSync('.cache/voice', { recursive: true }); const all = [...lines.values()]; writeFileSync(out, JSON.stringify(all)); writeFileSync('.cache/voice/quotes.json', JSON.stringify(quotes, null, 0));
const words = (l: Line[]): number => l.reduce((n, x) => n + x.parts.reduce((k, p) => k + p.t.split(/\s+/).length, 0), 0);
for (const k of ['story', 'card', 'world', 'fight'] as const) { const l = all.filter(x => x.kind === k); console.log(`${k.padEnd(6)} ${String(l.length).padStart(5)} texts ${String(words(l)).padStart(6)} words, about ${(words(l) / 160).toFixed(0)} minutes`); }
console.log(`${quotes.length} quotations, ${quotes.filter(q => cast[q.id]).length} with a voice; ${new Set(all.map(l => l.pack)).size} packs; names in ${all.filter(l => l.parts.some(p => /\{/.test(p.t))).length} texts`);
