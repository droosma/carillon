// The sound of being somewhere. Each place has a floor (one or two things that never stop) and a few habits: small things
// that happen now and then, never on the beat. All of it is quiet enough to forget.
import { bell, blank, creak, blow, finish, fold, glide, gust, ring, swell, dice, type Mode, type Pair } from './cast.ts';
import { frequency } from '../core/tonal.ts';
import { Site, type Bed, type Desk, type Play } from './desk.ts';
import { pitches } from './calls.ts';

const rnd = (a: number, b: number): number => a + Math.random() * (b - a), any = (n: number): number => Math.floor(Math.random() * n), pan = (w = 0.7): number => rnd(-w, w);
interface Place { /** Loudness of the floor. */ level: number; /** Cast ahead of time. */ stock?: [string, (rate: number) => Pair][]; make: (s: Site) => void }

// ---- castings for places -------------------------------------------------------------------------------------------------------
const made = (seconds: number, f: (o: Pair, rate: number) => void, tail = 0.05) => (rate: number): Pair => { const o = blank(rate, seconds); f(o, rate); return finish(o, 0.8, tail, rate); };
const sheepBell = made(0.9, (o, r) => ring(o, r, [{ f: 612, a: 1, d: 0.5 }, { f: 951, a: 0.6, d: 0.36 }, { f: 1490, a: 0.4, d: 0.25 }, { f: 2240, a: 0.2, d: 0.14 }], 4));
const grass = (v: number) => made(1.1, (o, r) => gust(o, r, { dur: 1.1, a: 0.5, f: x => 2300 + v * 500 + 900 * Math.sin(x * 5 + v), q: 0.9, env: swell(0.3 + v * 0.12, 2), wide: true }, 60 + v));
/** A spore lets go: a round drop of a note, going up. */
const spore = (v: number) => made(0.5, (o, r) => { const f = [392, 523, 587, 784][v], c = o[0]; let p = 0; for (let i = 0; i < c.length; i++) { const t = i / r; p += (2 * Math.PI * f * (1 + 0.32 * (1 - Math.exp(-t * 26)))) / r; const y = Math.sin(p) * Math.exp(-t * 11) * Math.min(1, t / 0.006); c[i] += y; o[1][i] += y; } });
/** Glass that is rubbed, not struck: it takes its time to begin. */
const rubbed = (v: number) => made(6.5, (o, r) => { const f = [659.3, 740, 880, 987.8, 1174.7][v], w = dice(v + 3), wob = 3.4 + w() * 1.4; for (const [m, a] of [[1, 1], [2.32, 0.16], [4.25, 0.05]]) for (let s = 0; s < 2; s++) glide(o[s], r, 0, 6.5, x => f * m * (s ? 1.0006 : 0.9994) * (1 + 0.0009 * Math.sin(x * 13 * wob)), x => a * Math.sin(Math.PI * x ** 0.7) ** 2 * (0.86 + 0.14 * Math.sin(x * 40.8 * wob + s))); });
const shard = (v: number) => made(0.8, (o, r) => { const w = dice(v + 21); for (let i = 0; i < 4 + v; i++) { const f = 2300 + w() * 2600, at = w() ** 2 * 0.35; ring(o, r, [{ f, a: 0.4 + w() * 0.6, d: 0.2 + w() * 0.25, at, pan: w() - 0.5 }, { f: f * 1.53, a: 0.25, d: 0.12, at, pan: w() - 0.5 }], i); } });
const ice = (v: number) => made(2.4, (o, r) => { const f = [1, 0.8, 1.25][v]; creak(o, r, { dur: 1.1 + v * 0.45, a: 1, slips: x => [34 + 40 * x, 78 - 50 * x, 26 + 26 * Math.sin(x * 5)][v], body: [[310 * f, 9, 1], [720 * f, 12, 0.7], [1240 * f, 14, 0.35], [140, 5, 0.8]], env: swell(0.6, 1.2) }, v + 5); }, 0.2);
/** A crack runs through a lake: high notes travel faster in ice, so they arrive first. */
const crack = (v: number) => made(1.6, (o, r) => { let p = 0; const n = o[0].length; for (let i = 0; i < n; i++) { const t = i / r, f = 95 + 1900 * Math.exp(-t * (17 + v * 6)) + 260 * Math.exp(-t * 4); p += (2 * Math.PI * f) / r; const y = Math.sin(p) * Math.exp(-t * 6.5) * Math.min(1, t / 0.004); o[0][i] += y; o[1][i] += y * 0.8; } gust(o, r, { dur: 0.05, a: 0.3, f: () => 2600, q: 0.8, env: blow(6, 0.05) }, v); });
const shutter = (v: number) => made(1.5, (o, r) => { const w = dice(v + 40); creak(o, r, { dur: 0.5 + v * 0.1, a: 0.32, slips: x => 90 + 60 * x + 30 * v, body: [[880, 14, 1], [1370, 16, 0.6], [2150, 18, 0.25]], env: swell(0.7, 1.3) }, v + 2); let at = 0.55 + v * 0.1; for (let i = 0; i < 2 + (v % 2); i++) { const g = [1, 0.42, 0.2][i]; ring(o, r, [{ f: 182, a: g, d: 0.16, at }, { f: 437, a: g * 0.7, d: 0.1, at }, { f: 893, a: g * 0.4, d: 0.06, at }, { f: 1610, a: g * 0.2, d: 0.04, at }], i); gust(o, r, { at, dur: 0.02, a: g * 0.6, f: () => 1700, q: 0.7, env: blow(5, 0.05) }, i + v); at += 0.17 + w() * 0.13; } });
/** Teeth over dry salt, drawn towards you. */
const rake = (v: number) => made(1.25, (o, r) => { const w = dice(v + 50), env = swell(0.62, 1.1); gust(o, r, { dur: 1.05, a: 0.34, f: x => 2300 + 900 * x + v * 160, q: 1.1, env, wide: true }, 70 + v); for (let i = 0; i < 90; i++) { const x = w(); gust(o, r, { at: x * 1.02, dur: 0.009, a: env(x) * w(), f: () => 2600 + w() * 2600, q: 1.8, env: blow(4, 0.15), pan: w() - 0.5 }, i + v * 100); } gust(o, r, { at: 0.02, dur: 0.05, a: 0.5, f: () => 420, q: 1, env: blow(4, 0.1) }, v); });
/** Thunder from underneath: it starts as weight and leaves as light. */
const thunder = (v: number) => made(6.5, (o, r) => { const w = dice(v + 60), claps = Array.from({ length: 5 }, () => [w() * 0.6 + 0.08, 0.35 + w() * 0.65]); gust(o, r, { dur: 6.5, a: 1.4, kind: 'low', q: 0.9, f: x => 60 * 14 ** (x ** 1.5), env: x => { let e = 0.3 * Math.sin(Math.PI * Math.min(1, x * 1.4)); for (const [c, g] of claps) if (x > c) e += g * Math.min(1, (x - c) * 40) * Math.exp(-(x - c) * 11); return e * Math.min(1, x * 7) * (1 - x) ** 1.3; }, wide: true }, 80 + v); }, 0.6);
const tick = (v: number) => made(0.5, (o, r) => { const f = [1720, 2060, 1390, 2480][v]; ring(o, r, [{ f, a: 1, d: 0.13 + v * 0.03 }, { f: f * 1.73, a: 0.5, d: 0.08 }, { f: f * 0.41, a: 0.35, d: 0.2 }, { f: f * 2.9, a: 0.2, d: 0.04 }], v); });
const plate = (v: number) => made(3.6, (o, r) => { const f = [71, 88, 63][v], m: Mode[] = [1, 1.58, 2.24, 2.92, 3.46, 4.1, 5.2].map((k, i) => ({ f: f * k, a: 0.9 / (1 + i * 0.5), d: 3.2 / (1 + i * 0.35), rise: 0.09, split: 0.7 })); ring(o, r, m, v); creak(o, r, { dur: 0.9, a: 0.25, slips: x => 30 - 14 * x, body: [[f * 4.1, 10, 1], [f * 7.3, 12, 0.4]], env: swell(0.3) }, v); }, 0.5);
/** A hit on the suit: the iron plate of the old works, struck hard and stopped with a hand. */
export function clang(d: Desk): void { d.play(d.cast('place:plate:1', plate(1)), { gain: 0.45, rate: 2.6, hold: 0.25, fade: 0.3, tag: 'suit' }); }
/** Small life. Everything here is about as large as a thumb and has something to say about it. */
const life = (v: number) => made(0.9, (o, r) => { const calls: [number, number, number, number][][] = [[[0, 0.07, 1250, 1500], [0.11, 0.07, 1250, 1540]], [[0, 0.16, 980, 720]], [[0, 0.035, 2050, 2200], [0.06, 0.035, 2050, 2200], [0.12, 0.035, 2050, 2250], [0.18, 0.06, 2050, 1700]], [[0, 0.11, 620, 860], [0.3, 0.13, 640, 540]], [[0, 0.05, 1640, 1480], [0.21, 0.05, 1640, 1470], [0.4, 0.05, 1600, 1440]]]; for (const [at, dur, a, b] of calls[v]) { let p = 0; const s = Math.round(at * r), n = Math.round(dur * r); for (let i = 0; i < n; i++) { const x = i / n; p += (2 * Math.PI * (a + (b - a) * x)) / r; const y = (Math.sin(p) + 0.22 * Math.sin(2 * p)) * Math.sin(Math.PI * x) ** 1.5; o[0][s + i] += y; o[1][s + i] += y; } } });
const snap = (v: number) => made(0.2, (o, r) => { const w = dice(v + 90); for (let i = 0; i < 1 + v; i++) { const at = i * (0.03 + w() * 0.03); gust(o, r, { at, dur: 0.012, a: 1 - i * 0.2, f: () => 2100 + w() * 1200, q: 2, env: blow(5, 0.06) }, i + v); ring(o, r, [{ f: 480 + w() * 200, a: 0.5, d: 0.05, at }], i); } });
const relay = made(0.5, (o, r) => { for (const [at, g] of [[0, 1], [0.21, 0.6]]) { ring(o, r, [{ f: 640, a: g, d: 0.05, at }, { f: 1500, a: g * 0.5, d: 0.04, at }], 1); gust(o, r, { at, dur: 0.01, a: g * 0.5, f: () => 2400, q: 1, env: blow(5, 0.05) }, 2); } });
const drip = (v: number) => made(0.6, (o, r) => { const f = [720, 910, 610][v]; let p = 0; for (let i = 0; i < o[0].length; i++) { const t = i / r; p += (2 * Math.PI * f * (1 + 0.55 * Math.min(1, t / 0.05) ** 2)) / r; const y = Math.sin(p) * Math.exp(-t * 30) * Math.min(1, t / 0.002); o[0][i] += y; o[1][i] += y; } gust(o, r, { dur: 0.008, a: 0.25, f: () => 3000, q: 1, env: blow(5, 0.05) }, v); });
/** Two strokes of the old pump, made to go round. */
const PUMP = 5.2, pump = (rate: number): Pair => { const o = blank(rate, PUMP + 1.4); for (const [at, g] of [[0.05, 1], [1.36, 0.62], [2.63, 0.96], [3.97, 0.58]]) { ring(o, rate, [{ f: 66, a: g, d: 0.62, rise: 0.035, at }, { f: 99, a: g * 0.55, d: 0.5, rise: 0.03, at }, { f: 164, a: g * 0.42, d: 0.32, rise: 0.02, at }, { f: 247, a: g * 0.2, d: 0.22, rise: 0.02, at }], 2); gust(o, rate, { at: at + 0.12, dur: 0.95, a: 0.2 * g, f: x => 380 + 520 * Math.sin(x * 3), q: 0.8, env: swell(0.4, 1.6), wide: true }, 7 + at); ring(o, rate, [{ f: 540, a: 0.09 * g, d: 0.07, at: at + 0.62, pan: 0.4 }, { f: 1220, a: 0.05 * g, d: 0.05, at: at + 0.62, pan: 0.4 }], 5); } return finish(fold(o, Math.round(PUMP * rate)), 0.8, 0, rate); };
/** Somebody has put the kettle on, and takes it off before it makes a scene. */
const kettle = made(9, (o, r) => { gust(o, r, { dur: 8, a: 0.3, f: x => 900 + 1700 * x, q: 0.9, env: x => (x < 0.93 ? x ** 1.8 : (1 - x) / 0.07 * 0.876) * 0.9, wide: true }, 3); const n = Math.round(4.2 * r), s = Math.round(3.4 * r), w = dice(5); let p = 0, q = 0, j = 0; for (let i = 0; i < n; i++) { const x = i / n, e = x < 0.9 ? (x / 0.9) ** 2 : ((1 - x) / 0.1) ** 1.4, bend = x > 0.9 ? 1 - (x - 0.9) * 1.3 : 0.97 + 0.03 * Math.min(1, x * 2); if (i % 200 === 0) j += (w() - 0.5) * 0.004 - j * 0.1; p += (2 * Math.PI * 1175 * bend * (1 + j)) / r; q += (2 * Math.PI * 1468 * bend * (1 + j)) / r; const y = (Math.sin(p) * 0.3 + Math.sin(q) * 0.17) * e; o[0][s + i] += y * 0.8; o[1][s + i] += y; } ring(o, r, [{ f: 840, a: 0.32, d: 0.12, at: 8.1 }, { f: 1390, a: 0.2, d: 0.08, at: 8.1 }, { f: 260, a: 0.3, d: 0.1, at: 8.1 }], 1); }, 0.1);

const many = (name: string, n: number, f: (v: number) => (rate: number) => Pair): [string, (rate: number) => Pair][] => Array.from({ length: n }, (_, v) => [`place:${name}:${v}`, f(v)]);
/** Play one of a family. */
const one = (s: Site, name: string, n: number, f: (v: number) => (rate: number) => Pair, o: Play): void => { const v = any(n); s.play(`place:${name}:${v}`, f(v), o); };

// ---- the places ------------------------------------------------------------------------------------------------------------------
/** Systems that can be heard from here. Told by the game; without a game there is only our own. */
export const heard: { list: () => [number, number][] } = { list: () => [] };
let last: [number, number] = [0, 0];
const deep = (d: Desk, f: number, o: Play): void => { const m = f < 90 ? 48 : f < 150 ? 53 : 63; d.play(d.cast(`bell:founders:${m}`, r => bell(r, frequency(m), 'founders', m + 800)), { side: 'music', tag: 'map', ...o, rate: f / frequency(m) }); };

export const PLACES: Record<string, Place> = {
  /** Wind in grass, and a long way off an animal that belonged to somebody. */
  meadow: { level: 0.58, stock: [...many('grass', 3, grass), ['place:sheep', sheepBell]], make(s) {
    const a = s.filter('bandpass', 420, 0.5), g = s.gain(0.5), b = s.filter('highpass', 2600, 0.4), h = s.gain(-0.17), n = s.air('pink'); s.line(n, a, g); s.line(n, b, h); s.drift(0.22, [a.frequency, 190], [g.gain, 0.32], [h.gain, -0.13]);
    s.now(2, t => { one(s, 'grass', 3, grass, { at: t, gain: rnd(0.05, 0.12), rate: rnd(0.7, 1.1), pan: pan() }); return rnd(3, 9); }); s.now(11, t => { const p = pan(), n = 1 + any(3); for (let i = 0, x = 0; i < n; i++, x += rnd(0.3, 0.8)) s.play('place:sheep', sheepBell, { at: t + x, gain: rnd(0.1, 0.2), rate: rnd(0.985, 1.01), pan: p, room: 'far' }); return rnd(24, 50); });
  } },
  /** Two very large things asleep, not quite in step. */
  lantern: { level: 0.5, stock: many('spore', 4, spore), make(s) {
    const n = s.air('brown', 1.3); for (const [f, speed, w] of [[330, 0.095, 0.5], [520, 0.071, 0.3]]) { const b = s.filter('bandpass', f, 0.8), g = s.gain(w * 0.55), l = s.tone(speed), k = s.gain(w * 0.5), m = s.gain(f * 0.3); s.line(n, b, g); l.connect(k); k.connect(g.gain); l.connect(m); m.connect(b.frequency); }
    const glow = s.gain(0.022); for (const f of [146.8, 220.6, 277.4]) s.tone(f).connect(glow); s.line(glow); s.drift(0.13, [glow.gain, 0.016]);
    s.now(3, t => { const p = pan(), k = 1 + any(3); for (let i = 0; i < k; i++) one(s, 'spore', 4, spore, { at: t + i * rnd(0.16, 0.3), gain: rnd(0.05, 0.11), pan: p + i * 0.1, room: 'hall' }); return rnd(4, 11); });
  } },
  /** The desert hums to itself, one held note over another. */
  glass: { level: 0.34, stock: [...many('rubbed', 5, rubbed), ...many('shard', 3, shard)], make(s) {
    const n = s.air('pink'), b = s.filter('bandpass', 1500, 1.1), g = s.gain(0.3), l = s.filter('lowpass', 260), h = s.gain(0.35); s.line(n, b, g); s.line(n, l, h); s.drift(0.16, [b.frequency, 480], [g.gain, 0.18]);
    s.now(0.6, t => { one(s, 'rubbed', 5, rubbed, { at: t, gain: rnd(0.045, 0.085), rate: Math.random() < 0.3 ? 0.5 : 1, pan: pan(0.6), room: 'hall' }); return rnd(2.6, 6.5); }); s.now(7, t => { one(s, 'shard', 3, shard, { at: t, gain: rnd(0.025, 0.05), rate: rnd(0.85, 1.1), pan: pan(0.8), room: 'hall' }); return rnd(9, 22); });
  } },
  /** Cold air, and ice that shifts its weight. */
  rime: { level: 0.34, stock: [...many('ice', 3, ice), ...many('crack', 2, crack)], make(s) {
    const n = s.air('pink', 0.8), b = s.filter('bandpass', 760, 1.6), g = s.gain(0.42), l = s.filter('lowpass', 170), h = s.gain(0.8); s.line(n, b, g); s.line(n, l, h); s.drift(0.19, [b.frequency, 260], [g.gain, 0.3]);
    s.now(4, t => { one(s, 'ice', 3, ice, { at: t, gain: rnd(0.1, 0.22), rate: rnd(0.6, 1), pan: pan(), room: 'hall' }); return rnd(8, 19); }); s.now(10, t => { one(s, 'crack', 2, crack, { at: t, gain: rnd(0.16, 0.3), rate: rnd(0.75, 1.15), pan: pan(0.9), room: 'far' }); return rnd(13, 34); });
  } },
  /** Wind through rooms nobody uses, and one shutter that has not given up. */
  drowned: { level: 0.48, stock: many('shutter', 3, shutter), make(s) {
    const n = s.air('pink'), a = s.filter('bandpass', 196, 5), g = s.gain(0.85), b = s.filter('bandpass', 415, 7), h = s.gain(0.5), l = s.filter('lowpass', 420), k = s.gain(0.22); s.line(n, a, g); s.line(n, b, h); s.line(n, l, k); s.drift(0.17, [g.gain, 0.6], [a.frequency, 16]); s.drift(0.23, [h.gain, 0.4], [b.frequency, 45]);
    s.now(5, t => { const p = pan(0.6), k = Math.random() < 0.35 ? 2 : 1; for (let i = 0; i < k; i++) one(s, 'shutter', 3, shutter, { at: t + i * rnd(1.7, 2.6), gain: rnd(0.1, 0.2), rate: rnd(0.88, 1.04), pan: p, room: 'hall' }); return rnd(8, 24); });
  } },
  /** Somebody sweeps the steps. They stop to look at the view. */
  salt: { level: 0.5, stock: many('rake', 3, rake), make(s) {
    const n = s.air('pink', 1.1), b = s.filter('bandpass', 980, 0.5), g = s.gain(0.36), h = s.filter('highpass', 4200, 0.4), k = s.gain(-0.06); s.line(n, b, g); s.line(n, h, k); s.drift(0.2, [b.frequency, 300], [g.gain, 0.2]); let left = 5, side = -0.3;
    s.now(2.5, t => { one(s, 'rake', 3, rake, { at: t, gain: rnd(0.1, 0.16), rate: rnd(0.92, 1.05), pan: side, room: 'hall' }); if (--left > 0) return rnd(1.55, 1.85); left = 3 + any(5); side = Math.max(-0.7, Math.min(0.7, side + rnd(-0.4, 0.4))); return rnd(9, 20); });
  } },
  /** Weather underneath your feet. */
  storm: { level: 0.26, stock: many('thunder', 3, thunder), make(s) {
    const n = s.air('pink'), a = s.filter('bandpass', 300, 0.6), g = s.gain(0.55), b = s.filter('bandpass', 1050, 2.2), h = s.gain(0.14), w = s.air('brown', 0.7), l = s.filter('lowpass', 210), k = s.gain(0.5); s.line(n, a, g); s.line(n, b, h); s.line(w, l, k); s.drift(0.34, [a.frequency, 130], [g.gain, 0.34]); s.drift(0.27, [b.frequency, 420], [h.gain, 0.12]);
    s.now(3.5, t => { one(s, 'thunder', 3, thunder, { at: t, gain: rnd(0.26, 0.42), rate: rnd(0.8, 1.15), pan: pan(0.6), room: 'hall' }); return rnd(11, 26); });
  } },
  /** Iron gives its last warmth back, a tick at a time, slower and slower. */
  works: { level: 0.3, stock: [...many('tick', 4, tick), ...many('plate', 3, plate)], make(s) {
    const w = s.air('brown', 0.6), l = s.filter('lowpass', 240), k = s.gain(0.62), n = s.air('pink'), b = s.filter('bandpass', 620, 3), g = s.gain(0.14); s.line(w, l, k); s.line(n, b, g); s.drift(0.12, [k.gain, 0.2], [g.gain, 0.1]); let gap = 0.5, v = 0, p = 0.3;
    s.now(1.5, t => { s.play(`place:tick:${v}`, tick(v), { at: t, gain: rnd(0.05, 0.11), rate: rnd(0.985, 1.01), pan: p, room: 'hall' }); gap *= rnd(1.12, 1.5); if (gap < 4.5) return gap; gap = rnd(0.35, 0.8); v = any(4); p = pan(0.8); return rnd(3, 8); }); s.now(8, t => { one(s, 'plate', 3, plate, { at: t, gain: rnd(0.1, 0.17), rate: rnd(0.9, 1.25), pan: pan(0.6), room: 'hall' }); return rnd(18, 40); });
  } },
  /** Wind over ribs, like breath over bottles, and the neighbours. */
  reef: { level: 0.62, stock: [...many('life', 5, life), ...many('snap', 3, snap)], make(s) {
    const n = s.air('pink'), l = s.filter('lowpass', 520, 0.4), k = s.gain(0.24); s.line(n, l, k); for (const [f, w, sp] of [[174.6, 0.8, 0.15], [261.6, 0.5, 0.21]]) { const b = s.filter('bandpass', f, 14), g = s.gain(w * 0.6); s.line(n, b, g); s.drift(sp, [g.gain, w * 0.6], [b.frequency, 4]); }
    s.now(1.5, t => { one(s, 'snap', 3, snap, { at: t, gain: rnd(0.03, 0.1), rate: rnd(0.7, 1.3), pan: pan(0.9) }); return Math.random() < 0.4 ? rnd(0.12, 0.4) : rnd(1, 4.5); }); s.now(4, t => { const v = any(5), p = pan(0.7), r = rnd(0.85, 1.1); s.play(`place:life:${v}`, life(v), { at: t, gain: rnd(0.05, 0.1), rate: r, pan: p, room: 'hall' }); if (Math.random() < 0.55) s.play(`place:life:${v}`, life(v), { at: t + rnd(0.7, 1.4), gain: rnd(0.02, 0.05), rate: r * rnd(0.9, 1.08), pan: -p, room: 'hall' }); return rnd(4, 12); });
  } },
  /** The ship is dead. Something in it is still on. */
  hulk: { level: 0.17, stock: [...many('plate', 3, plate), ['place:relay', relay]], make(s) {
    const mix = s.gain(0.5); for (const [f, a] of [[55, 0.3], [82.6, 0.2], [110.3, 0.2], [165.4, 0.1], [220.9, 0.045]]) { const o = s.tone(f), g = s.gain(a); o.connect(g); g.connect(mix); } s.line(mix); const n = s.air('pink'), b = s.filter('bandpass', 340, 0.7), g = s.gain(0.24); s.line(n, b, g); s.drift(0.1, [mix.gain, 0.16], [g.gain, 0.1]);
    s.now(7, t => { one(s, 'plate', 3, plate, { at: t, gain: rnd(0.14, 0.24), rate: rnd(0.75, 1.05), pan: pan(0.7), room: 'far' }); return rnd(14, 32); }); s.now(5, t => { s.play('place:relay', relay, { at: t, gain: rnd(0.04, 0.08), rate: rnd(0.92, 1.05), pan: pan(0.8), room: 'hall' }); return rnd(10, 28); });
  } },
  /** Home: the pump, a drip, and now and then the kettle. */
  station: { level: 0.8, stock: [['place:pump', pump], ...many('drip', 3, drip), ['place:kettle', kettle]], make(s) {
    const p = s.loop(s.d.cast('place:pump', pump)), g = s.gain(0.27), n = s.air('pink', 0.7), l = s.filter('lowpass', 330), k = s.gain(0.24); s.line(p, g); s.line(n, l, k); s.drift(0.11, [k.gain, 0.08]);
    s.now(3, t => { one(s, 'drip', 3, drip, { at: t, gain: rnd(0.05, 0.12), rate: rnd(0.92, 1.08), pan: 0.45, room: 'hall' }); return Math.random() < 0.25 ? rnd(0.5, 0.9) : rnd(3, 10); }); s.now(rnd(22, 45), t => { s.play('place:kettle', kettle, { at: t, gain: 0.075, pan: -0.5, room: 'hall' }); return rnd(95, 210); });
  } },
  /** The systems we know, each saying part of its name, slowly, from where it is. Each follows on one it shares a tone with. */
  map: { level: 0.34, make(s) {
    const mix = s.gain(0.05); for (const f of [65.4, 98.3, 130.6]) s.tone(f).connect(mix); s.line(mix); const n = s.air('brown', 0.5), l = s.filter('lowpass', 300), k = s.gain(0.26); s.line(n, l, k); s.drift(0.09, [mix.gain, 0.03], [k.gain, 0.12]);
    s.now(1.2, t => {
      const all = heard.list(), near = all.filter(([q, r]) => (q !== last[0] || r !== last[1]) && Math.max(Math.abs(q - last[0]), Math.abs(r - last[1]), Math.abs(q + r - last[0] - last[1])) <= 2), from = near.length ? near : all, [q, r] = from[any(from.length)] ?? [0, 0]; last = [q, r]; const f = pitches(q, r), p = Math.max(-0.7, Math.min(0.7, (q + r / 2) * 0.16));
      // The low bell first; then perhaps one or two of the others, in no hurry.
      deep(s.d, f[0] / 2, { at: t, gain: rnd(0.18, 0.24), low: 900, rise: 0.05, pan: p, room: 'hall' }); let x = 0; for (const i of [[], [2], [1, 2], [2, 3], [1]][any(5)]) { x += rnd(1.3, 2.4); deep(s.d, f[i] / 2, { at: t + x, gain: rnd(0.09, 0.13), low: 1200, rise: 0.03, pan: p + rnd(-0.1, 0.1), room: 'hall' }); } return x + rnd(6.5, 12);
    });
  } },
};


/** Move to a place, or to silence. */
export function go(d: Desk, where: string, fade = 3): Bed | null { for (const b of d.beds) d.leave(b, b.leaving ? 0.25 : fade); const p = PLACES[where]; if (!p) return null; const b = d.bed(where, p.level, fade); p.make(new Site(d, b)); return b; }
