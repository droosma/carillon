// The voices. Finds the recording that belongs to a written line, fetches only the file it is in, and speaks it part by part:
// the narrator, whoever is quoted in a voice of their own, and the names of the people who happen to be on the team.
import { keyOf } from './lines.ts';

/** Who is who in a text: the name between braces, and the person behind it. */
export type Who = Record<string, { id: string; short: string; they: 'she' | 'he' | 'they' } | undefined>;
/** Where a recording lies in its file: first byte, and how many. */
type Clip = [number, number];
/** One voice from start to end. `v`: whose, unless it is the narrator. */
interface Said { c: Clip; v?: string }
/** Said by somebody who is only known now: one recording for each voice it could be. */
interface Theirs { w: string; o: Record<string, Clip> }
/** A sentence of the narrator with somebody's name in it: what comes before the name, and after it. `at`: which way of saying the name fits. */
interface Named { n: string; at: 0 | 1 | 2; a?: Clip; b?: Clip; /** Whether the name belongs to somebody: "Maud's". */ own?: 1 }
type Item = Said | Theirs | Named;
export interface Index { packs: string[]; lines: Record<string, [number, Item[]]>; names: Record<string, Clip[]> }

/** What the mixing desk has to offer. */
export interface Stage { ctx: BaseAudioContext; out: AudioNode; hush(on: boolean): void }
/** Seconds between two voices, between two lines, and round a name. */
const TURN = 0.1, LINE = 0.38, JOIN = 0.012;
/** Which recording of a name fits where: at the start of a sentence, inside it, at the end. Measured against names in natural sentences. */
const TAKE = [0, 0, 1] as const;

let stage: () => Stage | null = () => null, index: Promise<Index | null> | null = null, turn = 0, playing: AudioBufferSourceNode[] = [];
const files = new Map<string, Promise<ArrayBuffer | null>>(), subs = new Set<() => void>();
export type State = 'still' | 'loading' | 'speaking';
let state: State = 'still';
const now = (s: State): void => { if (state === s) return; state = s; stage()?.hush(s === 'speaking'); for (const f of subs) f(); };

const get = async (path: string): Promise<Response | null> => { try { const r = await fetch(new URL(`voice/${path}`, document.baseURI)); return r.ok ? r : null; } catch { return null; } };
const book = (): Promise<Index | null> => (index ??= get('index.json').then(r => (r ? (r.json() as Promise<Index>) : null)).catch(() => null));
/** A file, once. The last few are kept: people go back and forth between two scenes, not between twenty. */
function file(name: string): Promise<ArrayBuffer | null> {
  let f = files.get(name); if (f) { files.delete(name); files.set(name, f); return f; }
  f = get(`${name}.mp3`).then(r => (r ? r.arrayBuffer() : null)).catch(() => null); files.set(name, f); void f.then(b => { if (!b) files.delete(name); }); for (const k of files.keys()) { if (files.size <= 8) break; if (k !== 'names') files.delete(k); } return f;
}
/** Decoded, and cut to where the sound really begins and ends: every format adds a little silence of its own. */
async function hear(s: Stage, name: string, c: Clip): Promise<AudioBuffer | null> {
  const all = await file(name); if (!all) return null; let b: AudioBuffer; try { b = await s.ctx.decodeAudioData(all.slice(c[0], c[0] + c[1])); } catch { return null; }
  const d = b.getChannelData(0); let i = 0, k = d.length - 1; while (i < k && Math.abs(d[i]) < 0.0016) i++; while (k > i && Math.abs(d[k]) < 0.0016) k--; i = Math.max(0, i - Math.round(b.sampleRate * 0.004)); k = Math.min(d.length, k + Math.round(b.sampleRate * 0.004)); if (k - i < 64) return null;
  const out = s.ctx.createBuffer(1, k - i, b.sampleRate); out.copyToChannel(d.subarray(i, k), 0); return out;
}
const kinOf = (o: Record<string, Clip>, p: { id: string; they: string } | undefined): Clip | undefined => (p && (o[p.id] ?? o[p.they])) || o.they || o.she || o.he;

export const voice = {
  /** Called by the sound desk: where to speak. Null as long as the browser allows no sound. */
  connect(f: () => Stage | null): void { stage = f; },
  get state(): State { return state; },
  watch(f: () => void): () => void { subs.add(f); return () => { subs.delete(f); }; },
  /** Have the file ready before it is needed. */
  async ready(lines: readonly string[]): Promise<void> { const b = await book(); if (!b) return; for (const l of lines) { const e = b.lines[keyOf(l)]; if (e) void file(b.packs[e[0]]); } },
  /** Has the game been recorded at all? */
  async any(): Promise<boolean> { const b = await book(); return !!b && Object.keys(b.lines).length > 100; },
  /** Is there anything recorded for these lines? */
  async knows(lines: readonly string[]): Promise<boolean> { const b = await book(); return !!b && lines.some(l => keyOf(l) in b.lines); },
  stop(): void { turn++; for (const p of playing) { p.onended = null; try { p.stop(); } catch { /* it was over */ } p.disconnect(); } playing = []; now('still'); },
  /** Speak these written lines. `talks`: told when somebody other than the narrator speaks, and for how long. Ends by itself. */
  async say(lines: readonly string[], who: Who = {}, wait = 0, talks: (voice: string, seconds: number) => void = () => {}): Promise<void> {
    voice.stop(); const mine = turn, s = stage(), gone = (): boolean => mine !== turn; if (!s) return; now('loading'); const b = await book(); if (gone()) return; const list = lines.map(l => b?.lines[keyOf(l)]).filter(e => !!e); if (!b || !list.length) { now('still'); return; }
    let at = s.ctx.currentTime + 0.06 + wait, first = true; for (const [p] of list) void file(b.packs[p]);
    const put = (x: AudioBuffer, t: number): number => { const n = s.ctx.createBufferSource(), g = s.ctx.createGain(); n.buffer = x; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.004); g.gain.setValueAtTime(1, Math.max(t + 0.004, t + x.duration - 0.004)); g.gain.linearRampToValueAtTime(0, t + x.duration); n.connect(g); g.connect(s.out); n.start(t); playing.push(n); n.onended = () => { g.disconnect(); playing = playing.filter(k => k !== n); }; return t + x.duration; };
    for (const [pack, items] of list) {
      const from = b.packs[pack];
      for (const [k, it] of items.entries()) {
        const parts: { x: AudioBuffer; gap: number }[] = []; let says = '';
        if ('n' in it) {
          const p = who[it.n], clips = p ? b.names[p.short.toLowerCase()] : undefined, call = clips?.[it.own ? 3 : TAKE[it.at]] ?? clips?.[0]; const [x, y, z] = await Promise.all([it.a ? hear(s, from, it.a) : null, call ? hear(s, 'names', call) : null, it.b ? hear(s, from, it.b) : null]);
          // without the name the sentence would be about nobody: then rather nothing
          if (y) { if (x) parts.push({ x, gap: JOIN }); parts.push({ x: y, gap: JOIN }); if (z) parts.push({ x: z, gap: 0 }); }
        } else { const c = 'w' in it ? kinOf(it.o, who[it.w]) : it.c, x = c ? await hear(s, from, c) : null; if (x) parts.push({ x, gap: 0 }); says = 'w' in it ? who[it.w]?.id ?? '' : it.v ?? ''; }
        if (gone()) return; if (!parts.length) continue; at = Math.max(at + (first ? 0 : k ? TURN : LINE), s.ctx.currentTime + 0.03); if (first) { first = false; now('speaking'); }
        const start = at; for (const p of parts) at = put(p.x, at) + p.gap; if (says) window.setTimeout(() => { if (!gone()) talks(says, at - start); }, Math.max(0, (start - s.ctx.currentTime) * 1000));
        // stay a little ahead, not a whole chapter
        while (at - s.ctx.currentTime > 7) { await new Promise(r => setTimeout(r, 400)); if (gone()) return; }
      }
    }
    while (at > s.ctx.currentTime + 0.02) { await new Promise(r => setTimeout(r, 120)); if (gone()) return; } now('still');
  },
};
