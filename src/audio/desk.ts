// The mixing desk: two sliders, one room to ring in, a limiter at the end, and a list of everything that is sounding so
// that it can be stopped and cleared away. Works on a live context and on an offline one, which is how it is tested.
import { air, chamber, wander, type Pair } from './cast.ts';

export type Room = 'near' | 'hall' | 'far';
export type Side = 'fx' | 'music';
export interface Voice { src: AudioBufferSourceNode; gain: GainNode; nodes: AudioNode[]; at: number; up: number; end: number; tag: string; side: Side }
export interface Play { at?: number; gain?: number; /** Speed, and so pitch. */ rate?: number; pan?: number; room?: Room; side?: Side; /** Cut everything above this pitch. */ low?: number; rise?: number; /** Let it ring this long, then put a hand on it. */ hold?: number; fade?: number; tag?: string }
interface Strip { dry: GainNode; wet: GainNode; hall: GainNode; far: BiquadFilterNode; level: number }
/** One place's quiet: what goes on all the time, and small things that happen now and then. */
export interface Bed { where: string; out: GainNode; nodes: AudioNode[]; sources: AudioScheduledSourceNode[]; clocks: { due: number; go: (t: number) => number }[]; leaving: boolean; /** Has been told to hurry. */ hurried?: boolean }

/** So many nodes and no more. Old, fading sounds give way to new ones. */
const MOST = 60;
export class Desk {
  readonly ctx: BaseAudioContext; readonly fx: Strip; readonly music: Strip; /** Where the voices come in. */ readonly talk: GainNode; /** Somebody is speaking: everything else steps back. */ speaking = false; private spoke = -1; voices = new Set<Voice>(); beds: Bed[] = []; most = MOST; /** Nodes in use now, the fixed ones too. */ live = 0;
  private shelf = new Map<string, AudioBuffer>(); private ducked = 0;
  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx; const press = ctx.createDynamicsCompressor(), trim = ctx.createGain(), edge = ctx.createWaveShaper(), room = ctx.createConvolver(), back = ctx.createGain();
    press.threshold.value = -6; press.knee.value = 4; press.ratio.value = 12; press.attack.value = 0.003; press.release.value = 0.25; trim.gain.value = 0.62;
    // Straight up to six tenths, then bending; it can never pass -3.1 dB, whatever comes in.
    const curve = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.1 * Math.tanh((a - 0.6) / 0.1)); } edge.curve = curve;
    room.buffer = this.cast('chamber', r => chamber(r)); back.gain.value = 1; room.connect(back); back.connect(press); press.connect(trim); trim.connect(edge); edge.connect(ctx.destination);
    const strip = (far: number): Strip => { const dry = ctx.createGain(), wet = ctx.createGain(), hall = ctx.createGain(), lp = ctx.createBiquadFilter(); dry.connect(press); wet.connect(room); hall.gain.value = 0.42; hall.connect(wet); lp.type = 'lowpass'; lp.frequency.value = far; lp.Q.value = 0.3; lp.connect(wet); dry.gain.value = wet.gain.value = 0; return { dry, wet, hall, far: lp, level: -1 }; };
    this.fx = strip(1500); this.music = strip(1300); this.talk = ctx.createGain(); this.talk.connect(press); this.live = 14;
  }
  get now(): number { return this.ctx.currentTime; }
  /** Take a casting from the shelf, or cast it now. */
  cast(name: string, make: (rate: number) => Pair, rate = this.ctx.sampleRate): AudioBuffer { let b = this.shelf.get(name); if (!b) { const p = make(rate); b = this.ctx.createBuffer(2, p[0].length, rate); b.copyToChannel(p[0], 0); b.copyToChannel(p[1], 1); this.shelf.set(name, b); } return b; }
  /** Forget castings nobody needs for now. */
  prune(start: string, keep = new Set<string>()): void { for (const k of [...this.shelf.keys()]) if (k.startsWith(start) && !keep.has(k)) this.shelf.delete(k); }

  /** The sliders, from 0 to 1. Halfway should sound like half. */
  levels(fx: number, music: number): void {
    const m = music * (this.speaking ? 0.4 : this.now < this.ducked ? 0.45 : 1); for (const [s, v, soft] of [[this.fx, fx, 0.04], [this.music, m, 0.25]] as [Strip, number, number][]) { if (s.level === v) continue; const g = v <= 0 ? 0 : v ** 1.5; for (const p of [s.dry.gain, s.wet.gain]) if (s.level < 0) p.setValueAtTime(g, this.now); else p.setTargetAtTime(g, this.now, soft); s.level = v; }
  }
  /** How loud the voices are, from 0 to 1. */
  voice(v: number): void { if (v === this.spoke) return; this.spoke = v; this.talk.gain.setTargetAtTime(v <= 0 ? 0 : 1.5 * v ** 1.4, this.now, 0.03); }
  /** The background steps back for a bell. */
  duck(seconds: number): void { this.ducked = Math.max(this.ducked, this.now + seconds); }

  play(b: AudioBuffer, o: Play = {}): Voice {
    const c = this.ctx, s = o.side === 'music' ? this.music : this.fx, src = c.createBufferSource(), gain = c.createGain(), nodes: AudioNode[] = [src, gain], at = Math.max(this.now + 0.004, o.at ?? 0), rate = o.rate ?? 1, up = at + (o.rise ?? 0.0015), g = o.gain ?? 1; let last: AudioNode = gain;
    src.buffer = b; src.playbackRate.value = rate; src.connect(gain); gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(g, up);
    if (o.low) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.low; f.Q.value = 0.4; last.connect(f); last = f; nodes.push(f); } if (o.pan) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); last.connect(p); last = p; nodes.push(p); }
    const room = o.room ?? 'near'; if (room === 'far') last.connect(s.far); else { last.connect(s.dry); if (room === 'hall') last.connect(s.hall); }
    const v: Voice = { src, gain, nodes, at, up, end: at + b.duration / rate, tag: o.tag ?? '', side: o.side ?? 'fx' }; src.start(at); src.onended = () => this.drop(v); this.voices.add(v); this.live += nodes.length; if (o.hold !== undefined) this.hush(v, Math.max(up, at + o.hold), o.fade ?? 0.2); this.thin(); return v;
  }
  /** A hand on the bell: gone in about `fade` seconds from `t`, without a click. */
  hush(v: Voice, t: number, fade: number): void { if (v.at > t) { this.drop(v); return; } const from = Math.max(t, v.up); if (from + fade >= v.end) return; v.gain.gain.setTargetAtTime(0, from, fade / 6); v.end = from + fade * 1.3; try { v.src.stop(v.end); } catch { /* it had stopped already */ } }
  damp(tag: string, fade = 0.4): void { for (const v of [...this.voices]) if (v.tag === tag) this.hush(v, this.now, fade); }
  /** Nobody can hear us: put everything down. */
  empty(): void { for (const v of [...this.voices]) this.drop(v); }
  private drop(v: Voice): void { if (!this.voices.delete(v)) return; v.src.onended = null; try { v.src.stop(); } catch { /* never started */ } for (const n of v.nodes) n.disconnect(); this.live -= v.nodes.length; }
  /** Too much at once: the oldest go first. In a context that stands still nothing ends by itself, so there they go at once. */
  private thin(): void { if (this.live <= this.most) return; const still = this.ctx.state !== 'running'; let over = this.live - this.most; for (const v of [...this.voices]) { if (over <= 0) break; over -= v.nodes.length; if (still || v.at > this.now || this.live > this.most + 12) this.drop(v); else if (v.end > this.now + 0.12) this.hush(v, this.now, 0.08); } }

  // ---- places ----------------------------------------------------------------------------------------------------------
  bed(where: string, level: number, fade: number): Bed { const out = this.ctx.createGain(); out.gain.setValueAtTime(0, this.now); out.gain.linearRampToValueAtTime(level, this.now + fade); out.connect(this.music.dry); this.live++; const b: Bed = { where, out, nodes: [out], sources: [], clocks: [], leaving: false }; this.beds.push(b); return b; }
  /** Fade a place out and take it apart. */
  leave(b: Bed, fade: number): void {
    if (b.leaving) { if (b.hurried) return; b.hurried = true; } const t = this.now; b.leaving = true; b.clocks = []; const g = b.out.gain, v = g.value; g.cancelScheduledValues(t); g.setValueAtTime(v, t); g.setTargetAtTime(0, t, fade / 5); this.damp(b.where, fade); let left = b.sources.length; const done = () => { if (!this.beds.includes(b)) return; this.beds = this.beds.filter(o => o !== b); for (const n of b.nodes) n.disconnect(); this.live -= b.nodes.length; };
    if (!left) { done(); return; } for (const s of b.sources) { s.onended = () => { if (--left <= 0) done(); }; s.stop(t + fade * 1.4); }
  }
  /** Everything that is due before `ahead` seconds from now is put in the book. */
  tick(ahead: number): void { const t = this.now; for (const b of this.beds) for (const c of b.clocks) for (let i = 0; i < 400 && c.due < t + ahead; i++) { const at = Math.max(c.due, t + 0.03); c.due = at + Math.max(0.05, c.go(at)); } }
}

/** Small tools for building a place. */
export class Site {
  readonly d: Desk; readonly b: Bed;
  constructor(d: Desk, b: Bed) { this.d = d; this.b = b; }
  private keep<T extends AudioNode>(n: T): T { this.b.nodes.push(n); this.d.live++; return n; }
  gain(v: number): GainNode { const g = this.keep(this.d.ctx.createGain()); g.gain.value = v; return g; }
  filter(type: BiquadFilterType, f: number, q = 0.7): BiquadFilterNode { const n = this.keep(this.d.ctx.createBiquadFilter()); n.type = type; n.frequency.value = f; n.Q.value = q; return n; }
  loop(b: AudioBuffer, rate = 1): AudioBufferSourceNode { const s = this.keep(this.d.ctx.createBufferSource()); s.buffer = b; s.loop = true; s.playbackRate.value = rate; s.start(this.d.now, Math.random() * b.duration); this.b.sources.push(s); return s; }
  air(kind: 'pink' | 'brown', rate = 1): AudioBufferSourceNode { return this.loop(this.d.cast(`air:${kind}`, r => air(r, kind)), rate); }
  tone(f: number, type: OscillatorType = 'sine'): OscillatorNode { const o = this.keep(this.d.ctx.createOscillator()); o.type = type; o.frequency.value = f; o.start(this.d.now); this.b.sources.push(o); return o; }
  /** Let something wander by `depth` either way. Speed 1 is a new direction every second. */
  drift(speed: number, ...to: [AudioParam, number][]): void { const s = this.loop(this.d.cast('air:wander', r => wander(r), 8000), speed); for (const [p, depth] of to) { const g = this.gain(depth); s.connect(g); g.connect(p); } }
  /** Connect a row of nodes, ending in the place itself. */
  line(...n: AudioNode[]): void { [...n, this.b.out].reduce((a, b) => a.connect(b)); }
  /** Something that happens now and then: does it, and says how many seconds until the next time. */
  now(first: number, go: (t: number) => number): void { this.b.clocks.push({ due: this.d.now + first, go }); }
  play(name: string, make: (rate: number) => Pair, o: Play): void { this.d.play(this.d.cast(name, make), { side: 'music', tag: this.b.where, ...o }); }
}
