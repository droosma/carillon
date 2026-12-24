// The foundry. Everything that can be struck, blown or creaked is cast here once, as a short piece of sound worked out
// in code, and then played again and again at other pitches. One voice then costs three nodes, whatever is inside it.

/** Left and right. */
export type Pair = [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];
export const blank = (rate: number, seconds: number): Pair => { const n = Math.ceil(rate * seconds); return [new Float32Array(n), new Float32Array(n)]; };
/** Chance for castings: the same seed always gives the same bell. */
export function dice(seed: number): () => number { let a = (seed * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const sides = (pan: number): [number, number] => { const a = ((pan + 1) * Math.PI) / 4; return [Math.cos(a) * Math.SQRT2, Math.sin(a) * Math.SQRT2]; };

/** One way in which a thing can shake. */
export interface Mode { f: number; a: number; /** Seconds to fall 60 dB. */ d: number; /** Two nearly equal pitches, this many hertz apart: they beat. */ split?: number; /** Seconds to come up. */ rise?: number; at?: number; pan?: number }
/** Let a set of modes ring out. */
export function ring(out: Pair, rate: number, modes: Mode[], seed = 1): Pair {
  const rnd = dice(seed), size = out[0].length;
  for (const m of modes) {
    if (m.f > rate * 0.44) continue; const from = Math.round((m.at ?? 0) * rate), n = Math.min(size - from, Math.ceil(m.d * rate * 1.3)), k = 1 - Math.exp(-1 / (rate * (m.rise ?? 0.0012))), [pl, pr] = sides(m.pan ?? 0), twins = m.split ? [-0.5, 0.5] : [0];
    for (const w of twins) {
      // Each twin leans to one ear, as the two halves of a real bell do when you stand near it.
      const om = (2 * Math.PI * (m.f + w * (m.split ?? 0))) / rate, r = 10 ** (-3 / (m.d * rate)), c = 2 * Math.cos(om) * r, rr = r * r, near = 0.74 + rnd() * 0.12, far = 0.68 + rnd() * 0.1, gl = m.a * pl * (!m.split ? 1 : w < 0 ? near : 1 - near), gr = m.a * pr * (!m.split ? 1 : w < 0 ? 1 - far : far), L = out[0], R = out[1];
      let y1 = 0, y2 = -Math.sin(om) / r, up = 0; for (let i = from, e = from + n; i < e; i++) { const y = c * y1 - rr * y2; y2 = y1; y1 = y; up += (1 - up) * k; const v = y * up; L[i] += v * gl; R[i] += v * gr; }
    }
  }
  return out;
}

export interface Gust { at?: number; dur: number; a: number; /** Pitch of the filter, from start (0) to end (1). */ f: (x: number) => number; q?: number; /** Loudness from start to end; begins and ends at nothing. */ env: (x: number) => number; kind?: 'low' | 'band' | 'high'; pan?: number; wide?: boolean }
/** Noise through a filter that moves: breath, paper, grit, thunder. */
export function gust(out: Pair, rate: number, o: Gust, seed = 1): Pair {
  const from = Math.round((o.at ?? 0) * rate), n = Math.min(out[0].length - from, Math.round(o.dur * rate)), [pl, pr] = sides(o.pan ?? 0), k = 1 / (o.q ?? 0.8), kind = o.kind ?? 'band';
  for (let side = 0; side < (o.wide ? 2 : 1); side++) {
    const rnd = dice(seed + side * 77); let s1 = 0, s2 = 0, e0 = o.env(0);
    for (let b = 0; b < n; b += 32) {
      const x = b / n, m = Math.min(32, n - b), g = Math.tan((Math.PI * Math.min(o.f(x), rate * 0.45)) / rate), a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2, e1 = o.env(Math.min(1, (b + m) / n));
      for (let j = 0; j < m; j++) { const v0 = rnd() * 2 - 1, v3 = v0 - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; const y = (kind === 'band' ? v1 * k : kind === 'low' ? v2 : v0 - k * v1 - v2) * o.a * (e0 + ((e1 - e0) * j) / m), i = from + b + j; if (o.wide) out[side][i] += y; else { out[0][i] += y * pl; out[1][i] += y * pr; } }
      e0 = e1;
    }
  }
  return out;
}
/** A blow that dies away: up in a moment, gone by the end. */
export const blow = (sharp = 5, up = 0.02) => (x: number): number => (x < up ? x / up : Math.exp(-sharp * (x - up)) * (1 - x));
/** Swells and sinks again; `top` is where it is loudest. */
export const swell = (top = 0.5, power = 1.5) => (x: number): number => Math.sin(Math.PI * (x < top ? x / top / 2 : 0.5 + (x - top) / (1 - top) / 2)) ** power;

/** Something that sticks and slips, many times a second: a hinge, a hull, a lake of ice. */
export function creak(out: Pair, rate: number, o: { at?: number; dur: number; a: number; /** Slips a second. */ slips: (x: number) => number; body: [number, number, number][]; env: (x: number) => number; pan?: number; rough?: number }, seed = 1): Pair {
  const rnd = dice(seed), from = Math.round((o.at ?? 0) * rate), n = Math.min(out[0].length - from, Math.round(o.dur * rate)), push = new Float32Array(n), [pl, pr] = sides(o.pan ?? 0);
  for (let i = 0; i < n;) { const x = i / n, e = o.env(x) * (0.6 + rnd() * 0.6); for (let j = 0; j < 24 && i + j < n; j++) push[i + j] += e * Math.sin((j / 24) * Math.PI) * (rnd() < 0.5 ? 0.8 : 1); i += Math.max(30, Math.round((rate / o.slips(x)) * (1 + (rnd() - 0.5) * (o.rough ?? 0.35)))); }
  for (const [f, q, a] of o.body) { const g = Math.tan((Math.PI * f) / rate), k = 1 / q, a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2; let s1 = 0, s2 = 0; for (let i = 0; i < n; i++) { const v3 = push[i] - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; const y = v1 * a * o.a; out[0][from + i] += y * pl; out[1][from + i] += y * pr; } }
  return out;
}

/** The same peak for every casting, no step at the very end, and nothing below hearing in between. */
export function finish(p: Pair, peak = 0.8, tail = 0.03, rate = 48000): Pair {
  let top = 0; for (const c of p) { let m = 0; for (const v of c) m += v; m /= c.length; for (let i = 0; i < c.length; i++) { const v = Math.abs(c[i]); if (v > top) top = v; } }
  const g = top > 0 ? peak / top : 0, n = p[0].length, t = Math.min(n, Math.round(tail * rate)); for (const c of p) { for (let i = 0; i < n; i++) c[i] *= g; for (let i = 0; i < t; i++) c[n - 1 - i] *= i / t; } return p;
}
/** Make something that can go round for ever: what rings on after the end is laid over the beginning. */
export function fold(p: Pair, n: number): Pair { return p.map(c => { const o = c.slice(0, n); for (let i = n; i < c.length; i++) o[i % n] += c[i]; return o; }) as Pair; }
/** Lay one casting into another. */
export function lay(out: Pair, from: Pair, start: number, gain: number, speed = 1): void { for (let s = 0; s < 2; s++) { const a = from[s], b = out[s], n = Math.min(b.length - start, Math.floor((a.length - 1) / speed)); for (let i = 0; i < n; i++) { const x = i * speed, j = x | 0; b[start + i] += (a[j] + (a[j + 1] - a[j]) * (x - j)) * gain; } } }

/** A tone whose pitch and loudness move slowly: worked out every 32 steps, and turned in between. */
export function glide(c: Float32Array, rate: number, at: number, dur: number, f: (x: number) => number, env: (x: number) => number): void { const from = Math.round(at * rate), n = Math.min(c.length - from, Math.round(dur * rate)); let re = 1, im = 0, e0 = env(0); for (let b = 0; b < n; b += 32) { const m = Math.min(32, n - b), w = (2 * Math.PI * f(b / n)) / rate, cs = Math.cos(w), sn = Math.sin(w), e1 = env(Math.min(1, (b + m) / n)); for (let j = 0; j < m; j++) { const t = re * cs - im * sn; im = re * sn + im * cs; re = t; c[from + b + j] += im * (e0 + ((e1 - e0) * j) / m); } const k = 1 / Math.hypot(re, im); re *= k; im *= k; e0 = e1; } }

// ---- bells -----------------------------------------------------------------------------------------------------------
/** Who cast it. The founders tuned the third partial to a major third, so that a chord of five sweetens itself. Our own
 *  town bells have the old minor third: you can hear whose bell it is. A hand bell is nearly all prime and twelfth. */
export type Make = 'founders' | 'town' | 'hand';
//                   ratio  loud  rings  beats  (hum, prime, tierce, quint, nominal, tenth, eleventh, twelfth, and up)
const PROFILE: Record<Make, [number, number, number, number][]> = {
  founders: [[0.5, 0.3, 9, 0.22], [1, 0.46, 6, 0.37], [1.25, 0.36, 5.6, 0.53], [1.5, 0.16, 3, 0.8], [2, 0.85, 4, 0.61], [2.51, 0.32, 2, 1.1], [2.67, 0.16, 1.5, 0], [3.01, 0.52, 2.2, 0.9], [4.17, 0.4, 1.3, 1.4], [5.44, 0.27, 0.8, 0], [6.81, 0.18, 0.5, 0], [8.24, 0.12, 0.32, 0]],
  town: [[0.5, 0.32, 10, 0.26], [0.997, 0.42, 5.8, 0.41], [1.195, 0.52, 5.8, 0.66], [1.506, 0.2, 2.8, 0.9], [2, 0.9, 3.8, 0.73], [2.5, 0.32, 1.9, 1.3], [2.66, 0.24, 1.5, 0], [3.01, 0.56, 2.1, 1], [4.2, 0.43, 1.25, 1.7], [5.47, 0.3, 0.75, 0], [6.86, 0.2, 0.48, 0], [8.3, 0.13, 0.32, 0]],
  hand: [[1, 0.8, 3.4, 0.7], [2.02, 0.07, 1.2, 0], [2.99, 0.42, 1.7, 1.6], [4.12, 0.06, 0.6, 0], [5.42, 0.16, 0.5, 2.2], [7.9, 0.07, 0.25, 0]],
};
/** A bell whose strike note is `f`. Small ones ring shorter, and their inner parts melt together. */
export function bell(rate: number, f: number, make: Make, seed = 1): Pair {
  const small = Math.max(0, Math.min(1, Math.log2(f / 700) / 2)), hold = Math.min(1.25, (262 / f) ** 0.42), rnd = dice(seed), modes: Mode[] = PROFILE[make].map(([x, a, d, beat], i) => ({ f: f * x * (1 + (i > 4 ? (rnd() - 0.5) * 0.008 : 0)), a: a * (make === 'hand' ? 1 : i === 0 ? 1 - small * 0.65 : i === 2 || i === 3 || i === 5 || i === 6 ? 1 - small * 0.6 : i > 6 ? (1 - small * 0.5) * (f < 200 ? 1.35 : 1) : 1), d: d * (make === 'hand' ? Math.min(1.5, (900 / f) ** 0.4) : hold), split: beat * (0.8 + rnd() * 0.5) * (1 + small), rise: x < 1 ? 0.035 : x <= 1.3 ? 0.006 : 0.0012 }));
  const out = blank(rate, Math.min(11, Math.max(...modes.map(m => m.d)) * 0.95)), top = Math.min(6500, f * 5);
  ring(out, rate, modes, seed + 1);
  // The clapper: iron on bronze, over in a hundredth of a second, and a little weight under it.
  gust(out, rate, { dur: 0.03, a: 0.5 * (1 - small * 0.55), f: x => top * (1 - 0.6 * x), q: 0.7, env: blow(7, 0.03) }, seed + 2); if (f < 500) gust(out, rate, { dur: 0.09, a: 0.35, f: () => 240, q: 0.9, env: blow(6, 0.03) }, seed + 3);
  return finish(out, 0.8, 0.6, rate);
}

// ---- wood, felt and paper ---------------------------------------------------------------------------------------------
/** A block of wood. `dull` 0 is a hard stick, 1 is a finger in a glove. */
export function wood(rate: number, f: number, dull = 0.3, seed = 1): Pair { const o = blank(rate, 0.32), s = 1 - dull; ring(o, rate, [{ f, a: 1, d: 0.17 - dull * 0.05, rise: 0.0008 + dull * 0.003 }, { f: f * 2.41, a: 0.5 * s, d: 0.09 }, { f: f * 3.92, a: 0.34 * s * s, d: 0.055 }, { f: f * 6.3, a: 0.2 * s * s, d: 0.03 }, { f: f * 0.53, a: 0.22, d: 0.12, rise: 0.003 }], seed); gust(o, rate, { dur: 0.018, a: 0.45 * s + 0.08, f: () => 900 + 3200 * s, q: 0.8, env: blow(5, 0.06) }, seed); return finish(o, 0.8, 0.02, rate); }
/** Felt on felt: almost only weight. */
export function felt(rate: number, f: number, seed = 1): Pair { const o = blank(rate, 0.3); ring(o, rate, [{ f, a: 1, d: 0.16, rise: 0.005 }, { f: f * 1.7, a: 0.35, d: 0.1, rise: 0.004 }], seed); gust(o, rate, { dur: 0.07, a: 0.5, f: () => 420, q: 0.6, env: blow(4, 0.12) }, seed); return finish(o, 0.8, 0.02, rate); }
/** A heavy door, knocked on by somebody with a right to. */
export function door(rate: number, seed = 1): Pair { const o = blank(rate, 0.7), r = dice(seed); ring(o, rate, [[98, 1, 0.34], [151, 0.8, 0.26], [214, 0.65, 0.2], [322, 0.5, 0.14], [468, 0.36, 0.1], [705, 0.24, 0.07], [1130, 0.14, 0.05]].map(([f, a, d]) => ({ f: f * (0.98 + r() * 0.04), a, d, rise: 0.001 })), seed); gust(o, rate, { dur: 0.025, a: 0.7, f: () => 1500, q: 0.6, env: blow(5, 0.05) }, seed); return finish(o, 0.8, 0.03, rate); }
/** One sheet, turned. */
export function paper(rate: number, seed = 1): Pair { const o = blank(rate, 0.36), r = dice(seed); gust(o, rate, { dur: 0.32, a: 0.5, f: x => 2600 + 2600 * Math.sin(x * 2.6), q: 0.7, env: swell(0.35, 2), pan: -0.15 }, seed); for (let i = 0; i < 7; i++) gust(o, rate, { at: 0.04 + r() * 0.2, dur: 0.012, a: 0.35 * r(), f: () => 3400 + r() * 1800, q: 1.2, env: blow(4, 0.1), pan: 0.1 }, seed + i); gust(o, rate, { at: 0.23, dur: 0.06, a: 0.3, f: () => 520, q: 0.8, env: blow(4, 0.15) }, seed + 9); return finish(o, 0.8, 0.02, rate); }
/** A boot on grit: heel, then sole. */
export function boot(rate: number, seed = 1): Pair { const o = blank(rate, 0.34), r = dice(seed); for (const [at, a] of [[0, 1], [0.085 + r() * 0.02, 0.6]]) { gust(o, rate, { at, dur: 0.05, a: 0.9 * a, f: () => 210, q: 0.8, kind: 'low', env: blow(4, 0.12) }, seed + at * 100); for (let i = 0; i < 9; i++) gust(o, rate, { at: at + r() * 0.07, dur: 0.012, a: 0.4 * a * r(), f: () => 1500 + r() * 2400, q: 1.4, env: blow(4, 0.15), pan: r() - 0.5 }, seed + i); } return finish(o, 0.8, 0.02, rate); }

/** A hand bell, shaken: the clapper meets both sides, never twice alike. One casting, because fourteen bells would be fourteen voices. */
export function shaken(rate: number, seed = 1): Pair {
  const r = dice(seed), one = bell(rate, 1244, 'hand', seed), two = bell(rate, 1251, 'hand', seed + 5), out = blank(rate, 3.4); let t = 0.02;
  for (let i = 0; i < 15; i++) { const x = i / 14; lay(out, i % 2 ? two : one, Math.round(t * rate), (i % 2 ? 0.62 : 1) * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, x * 1.25 + 0.1))) * (0.85 + r() * 0.3) * 0.5, 0.996 + r() * 0.008); t += (i === 7 ? 0.16 : 0.098) * (0.88 + r() * 0.24) * (1 + x * x * 0.25); }
  // The hand closes round it.
  const n = out[0].length, a = Math.round((t + 0.25) * rate); for (const c of out) for (let i = a; i < n; i++) c[i] *= Math.exp(-(i - a) / (rate * 0.16)); return finish(out, 0.8, 0.1, rate);
}
/** Light on rising water: small glassy tones of one chord, each a little higher, then a trembling that comes to rest. */
export function shimmer(rate: number, tones: number[], seed = 1): Pair {
  const r = dice(seed), out = blank(rate, 4.2), high = [...tones.slice(1).map(f => f * 2), ...tones.slice(2).map(f => f * 4)].filter(f => f < 5200).sort((a, b) => a - b), modes: Mode[] = [];
  for (let i = 0; i < 20; i++) { const x = i / 19, f = high[Math.min(high.length - 1, Math.floor(x * high.length + r() * 0.9))]; modes.push({ f: f * (0.998 + r() * 0.004), a: (0.2 + 0.5 * x) * (900 / (600 + f)), d: 0.7 + r() * 0.9, rise: 0.02 + r() * 0.03, at: 1.45 * x ** 0.85 + r() * 0.05, pan: (r() - 0.5) * 1.5 }); }
  for (const f of high.slice(-5)) modes.push({ f, a: 0.32 * (900 / (600 + f)), d: 3.4, rise: 0.35, at: 1.2, split: 3.1 + r() * 1.6 }); return finish(ring(out, rate, modes, seed), 0.8, 0.5, rate);
}

// ---- what a room does to a sound ----------------------------------------------------------------------------------------
/** The gate chamber: concrete, bronze, seven metres of clay. The high notes go first. */
export function chamber(rate: number, seconds = 3.1): Pair {
  const out = blank(rate, seconds), n = out[0].length;
  for (let s = 0; s < 2; s++) { const c = out[s], r = dice(11 + s); let low = 0; for (let i = 0; i < n; i++) { const t = i / rate, k = 0.75 * Math.exp(-t * 1.9) + 0.045; low += ((r() * 2 - 1) - low) * k; c[i] = low * 10 ** ((-3 * t) / 2.7) * Math.min(1, t / 0.03 + 0.05) * (1 + 1.2 / (1 + t * 9)) / Math.sqrt(k); } for (let e = 0; e < 7; e++) { const at = Math.round((0.011 + e * 0.0083 + r() * 0.006) * rate); c[at] += (r() < 0.5 ? -1 : 1) * 2.4 * 0.8 ** e; } }
  return finish(out, 0.8, 0.2, rate);
}
/** Noise that can go round: 'pink' is air, 'brown' is weight. */
export function air(rate: number, kind: 'pink' | 'brown', seconds = 9): Pair {
  const n = Math.round(rate * seconds), x = Math.round(rate * 0.5), out = [0, 1].map(s => { const r = dice(s * 31 + (kind === 'pink' ? 3 : 8)), c = new Float32Array(n + x); let a = 0, b = 0, d = 0, m = 0; for (let i = 0; i < n + x; i++) { const w = r() * 2 - 1; if (kind === 'pink') { a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; d = 0.57 * d + w * 1.0526913; c[i] = a + b + d + w * 0.1848; } else { m = m * 0.9965 + w * 0.06; a += (m - a) * 0.0055; c[i] = m - a; } } const o = c.slice(0, n); for (let i = 0; i < x; i++) { const t = i / x; o[i] = c[i] * Math.sqrt(t) + c[n + i] * Math.sqrt(1 - t); } let e = 0; for (const v of o) e += v * v; const g = 0.2 / Math.sqrt(e / n); let mean = 0; for (const v of o) mean += v; mean /= n; for (let i = 0; i < n; i++) o[i] = (o[i] - mean) * g; return o; });
  return out as Pair;
}
/** A line that wanders between -1 and 1 and never repeats itself in an obvious way: gusts, tides, attention. One point a second. */
export function wander(rate: number, seconds = 24, seed = 5): Pair { const r = dice(seed), p = Array.from({ length: seconds }, () => r() * 2 - 1), n = rate * seconds, c = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / rate, j = Math.floor(t), x = t - j, k = (1 - Math.cos(Math.PI * x)) / 2; c[i] = p[j] * (1 - k) + p[(j + 1) % seconds] * k; } return [c, c]; }

/** One shot of light: a hard edge that falls away in pitch, and the air closing behind it. */
export function bolt(rate: number, high = 1500, seed = 1): Pair {
  const o = blank(rate, 0.42); for (const [s, c] of o.entries()) { glide(c, rate, 0, 0.16, x => high * Math.exp(-x * 2.1) + 90, x => 0.8 * blow(5, 0.02)(x)); glide(c, rate, 0.004 + s * 0.003, 0.2, x => high * 0.51 * Math.exp(-x * 1.7) + 60, x => 0.45 * blow(4, 0.02)(x)); }
  gust(o, rate, { dur: 0.05, a: 0.55, f: x => 5200 - 3000 * x, q: 0.7, env: blow(4, 0.05) }, seed); gust(o, rate, { at: 0.03, dur: 0.34, a: 0.2, f: x => 900 - 500 * x, q: 0.6, env: blow(4, 0.1) }, seed + 1); return finish(o, 0.8, 0.04, rate);
}
/** Something large comes down: a blow in the chest, then what it threw into the air. */
export function blast(rate: number, seed = 1): Pair {
  const o = blank(rate, 1.9), r = dice(seed); for (const c of o) glide(c, rate, 0, 0.9, x => 96 * Math.exp(-x * 2.4) + 26, x => 1.1 * blow(4, 0.01)(x)); gust(o, rate, { dur: 0.6, a: 0.9, f: x => 1500 * Math.exp(-x * 3) + 90, q: 0.5, kind: 'low', env: blow(5, 0.01) }, seed);
  for (let i = 0; i < 26; i++) gust(o, rate, { at: 0.18 + r() * 1.2, dur: 0.03 + r() * 0.04, a: 0.22 * r(), f: () => 500 + r() * 2200, q: 1.8, env: blow(5, 0.08), pan: r() * 1.6 - 0.8 }, seed + i + 3); return finish(o, 0.85, 0.2, rate);
}
/** One frequency at full power: it climbs until the air itself lets go. */
export function pulse(rate: number, seed = 1): Pair {
  const o = blank(rate, 2.1); for (const [s, c] of o.entries()) { for (const [k, a] of [[1, 0.5], [1.5, 0.3], [2.01, 0.26]] as const) glide(c, rate, 0, 1.15, x => 220 * k * (1 + 0.9 * x * x) * (1 + s * 0.003), x => a * x * x * (x > 0.97 ? (1 - x) / 0.03 : 1)); glide(c, rate, 1.13, 0.85, x => 420 * Math.exp(-x * 1.5) + 40, x => 0.95 * blow(4, 0.01)(x)); }
  gust(o, rate, { at: 1.13, dur: 0.5, a: 0.6, f: x => 3800 * Math.exp(-x * 2) + 200, q: 0.5, env: blow(4, 0.01) }, seed); return finish(o, 0.8, 0.15, rate);
}
