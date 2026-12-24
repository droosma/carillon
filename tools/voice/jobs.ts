// From the recording script to a list of single recordings, and a plan of how they fit together again.
//   node tools/voice/jobs.ts [story card world fight]     writes .cache/voice/jobs.json and .cache/voice/plan.json
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { CREW } from '../../src/content/crew.ts';
import { GIVEN } from '../../src/content/names.ts';
import { keyOf } from '../../src/audio/lines.ts';
import type { Line } from './script.ts';

/** How things are said: whole words, and a few paragraphs that need other words for the ear. */
const SAY = 'tools/voice/say.json', say: { words: Record<string, string>; texts: Record<string, string> } = existsSync(SAY) ? JSON.parse(readFileSync(SAY, 'utf8')) : { words: {}, texts: {} };
const words = Object.entries(say.words).sort((a, b) => b[0].length - a[0].length).map(([w, s]) => ({ re: new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'gu'), s }));
export const aloud = (t: string): string => words.reduce((x, w) => x.replace(w.re, w.s), t);

/** The name that is spoken while recording, and cut out afterwards. It begins and ends with a closed mouth, so the cut is silent. */
export const STAND_IN = 'Kit';
/** Voices that can stand for somebody whose name is only known in the game. */
const CREW_IDS = Object.keys(CREW), KIN: Record<string, string> = { she: 'woman', he: 'man', they: 'someone' };
export interface Job { id: string; voice: string; t: string; /** With a name to be cut out. */ cut?: 1 }
export type Step = { j: string; v?: string } | { w: string; o: Record<string, string> } | { n: string; at: 0 | 1 | 2; own?: 1; j: string };
export interface Plan { key: string; pack: string; steps: Step[] }

let tags = 0; const jobs = new Map<string, Job>(), plans: Plan[] = [], odd: string[] = [];
function job(voice: string, t: string, cut?: 1): string { const said = aloud(t).replace(/\s+/g, ' ').trim(), id = keyOf(`${voice}|${said}`); if (!jobs.has(id)) jobs.set(id, { id, voice, t: said, ...(cut ? { cut } : {}) }); return id; }
const sentences = (t: string): string[] => (t.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)\s*/g) ?? [t]).map(x => x.trim()).filter(Boolean);

/** Long stretches in pieces of a few sentences: a voice that reads on and on begins to wander. */
function breaths(t: string, most = 48): string[] { const out: string[] = []; let now = ''; for (const s of sentences(t)) { if (now && `${now} ${s}`.split(/\s+/).length > most) { out.push(now); now = ''; } now = `${now} ${s}`.trim(); } if (now) out.push(now); const last = out.at(-1)!; if (out.length > 1 && last.split(/\s+/).length < 7) { out.pop(); out[out.length - 1] += ` ${last}`; } return out; }
/** "says Maud.", "she asks.": needed on paper, not when Maud has just said it herself. */
const KNOWN = ['he', 'she', 'they', 'it', '\\{\\w+\\}', 'Haverkamp', 'Tavik', 'Suun', 'Amerce', 'Drace', 'the Marshal', ...Object.values(CREW).map(c => c.short)].join('|'), SAYS = 'says?|asks?|answers?|adds?|repl(?:y|ies)|calls?|shouts?', TAG_ONLY = new RegExp(`^(?:(?:${SAYS}) (?:${KNOWN})|(?:${KNOWN}) (?:${SAYS}))[.,]?$`, 'i');
function steps(line: Line): Step[] {
  const out: Step[] = [];
  for (const [i, p] of line.parts.entries()) {
    if (i && p.voice === 'narrator' && line.parts[i - 1].voice !== 'narrator' && TAG_ONLY.test(p.t.trim())) { tags++; continue; }
    if (p.voice.startsWith('@')) { const slot = p.voice.slice(1), t = p.t.replace(/\{\w+\}/g, 'my friend'), who = ['victim', 'lead', 'other'].includes(slot) ? CREW_IDS : [...CREW_IDS, 'griet'], o: Record<string, string> = {}; for (const c of who) o[c] = job(c, t); for (const [k, v] of Object.entries(KIN)) o[k] = job(v, t); out.push({ w: slot, o }); continue; }
    if (!/\{/.test(p.t)) { for (const b of breaths(p.t)) out.push({ j: job(p.voice, b), ...(p.voice === 'narrator' ? {} : { v: p.voice }) }); continue; }
    if (p.voice !== 'narrator') { out.push({ j: job(p.voice, p.t.replace(/,? ?\{\w+\}(?=[.,!?])/g, '').replace(/\{\w+\}/g, 'your friend')), v: p.voice }); continue; }
    let calm = ''; const flush = (): void => { for (const b of calm ? breaths(calm) : []) out.push({ j: job('narrator', b) }); calm = ''; };
    for (const s of sentences(p.t)) {
      const names = [...s.matchAll(/\{(\w+)\}('s)?/g)]; if (!names.length) { calm = `${calm} ${s}`.trim(); continue; }
      // places and owners have plain words for the ear, and so has a second name in one sentence
      let n = 0, slot = '', own = false; const t = s.replace(/\{(\w+)\}('s)?/g, (_m, k: string, o?: string) => { const low = k[0].toLowerCase() + k.slice(1); if (low === 'world' || low === 'system') return 'this place'; if (low === 'owner') return 'the owners'; if (n++) return `the other${o ? "'s" : ''}`; slot = low; own = !!o; return `${STAND_IN}${o ?? ''}`; });
      if (!slot) { calm = `${calm} ${t}`.trim(); continue; } if (n > 1) odd.push(s); flush();
      const i = t.indexOf(STAND_IN), after = t.slice(i + STAND_IN.length + (own ? 2 : 0)); out.push({ n: slot, at: i < 2 ? 0 : /^[.!?]*$/.test(after) ? 2 : 1, ...(own ? { own: 1 as const } : {}), j: job('narrator', t, 1) });
    }
    flush();
  }
  return out;
}
const kinds = process.argv.slice(2), script = (JSON.parse(readFileSync('.cache/voice/script.json', 'utf8')) as Line[]).filter(l => !kinds.length || kinds.includes(l.kind));
for (const l of script) plans.push({ key: l.key, pack: l.pack, steps: steps(say.texts[l.key] ? { ...l, parts: l.parts.map((p, i) => (l.parts.length === 1 && i === 0 ? { ...p, t: say.texts[l.key] } : p)) } : l) });
// every name, said in four ways: first in a sentence, inside one, last, and with something that belongs to it
const names: Record<string, string[]> = {}, all = new Map<string, string>(); for (const c of Object.values(CREW)) all.set(c.short.toLowerCase(), c.short); all.set('haverkamp', 'Haverkamp'); for (const list of Object.values(GIVEN)) for (const g of list as { name: string }[]) all.set(g.name.toLowerCase(), g.name);
for (const [k, name] of all) names[k] = [`${name} took it, and left.`, `And after that, ${name} took it.`, `And the last one out, was ${name}.`, `And after that, ${name}'s pack.`].map(t => job('narrator', t, 1));
writeFileSync('.cache/voice/jobs.json', JSON.stringify([...jobs.values()])); writeFileSync('.cache/voice/plan.json', JSON.stringify({ plans, names, spoken: Object.fromEntries([...all].map(([k, n]) => [k, aloud(n)])) }));
const secs = [...jobs.values()].reduce((n, j) => n + j.t.split(/\s+/).length / 2.65, 0), by: Record<string, number> = {}; for (const j of jobs.values()) by[j.voice] = (by[j.voice] ?? 0) + 1;
console.log(`${plans.length} texts, ${jobs.size} recordings, about ${(secs / 60).toFixed(0)} minutes of speech; ${[...jobs.values()].filter(j => j.cut).length} with a name to cut, ${odd.length} with two names, ${tags} bare "says X" left out`); console.log(Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', '));
