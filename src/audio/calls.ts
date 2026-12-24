// Everything that is struck because something happened. Each takes a desk and says what sounds when.
import type { Band } from '../core/types.ts';
import { rhythm, toneOf } from '../core/symbols.ts';
import { chord, frequency } from '../core/tonal.ts';
import { air, bell, blank, blast as blastCast, bolt, boot, door, felt, finish, gust, paper, pulse as pulseCast, ring, shaken, shimmer, swell, wood, type Make } from './cast.ts';
import type { Desk, Play } from './desk.ts';

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
/** The chords are written an octave below where a bell of this size speaks best. */
export const pitches = (q: number, r: number): number[] => chord(q, r).map(n => frequency(n + 12));

// Moulds stand five semitones apart. Between them a bell is played a little faster or slower.
const STEP = 5, LOW = 48, mould = (f: number): number => Math.max(LOW, Math.min(98, LOW + STEP * Math.round((69 + 12 * Math.log2(f / 440) - LOW) / STEP)));
const castBell = (d: Desk, make: Make, m: number) => d.cast(`bell:${make}:${m}`, r => bell(r, frequency(m), make, m + make.length * 100));
/** One stroke on a bell with this strike note. Small bells are kept from being shrill. */
export function stroke(d: Desk, f: number, make: Make, o: Play = {}): void { const m = mould(f); d.play(castBell(d, make, m), { ...o, rate: f / frequency(m), gain: (o.gain ?? 1) * Math.max(0.24, Math.min(1.1, (300 / f) ** 0.45)) }); }
const wooden = (d: Desk, f: number, dull: number, o: Play = {}): void => { const v = 1 + Math.floor(Math.random() * 3); d.play(d.cast(`wood:${f}:${dull}:${v}`, r => wood(r, f, dull, v)), { rate: rnd(0.975, 1.025), ...o }); };
const felted = (d: Desk, f: number, o: Play = {}): void => { d.play(d.cast(`felt:${f}`, r => felt(r, f, 3)), { rate: rnd(0.97, 1.03), ...o }); };

/** Castings worth having ready before anybody asks: one at a time, whenever there is a moment. */
export const WARM: ((d: Desk) => void)[] = [d => d.cast('wood:760:0.45:1', r => wood(r, 760, 0.45, 1)), ...[48, 53, 58, 63, 68, 73, 78, 83, 88, 93, 98].map(m => (d: Desk) => { castBell(d, 'founders', m); }), d => castBell(d, 'town', 53), d => castBell(d, 'town', 73), d => castBell(d, 'town', 68), d => castBell(d, 'hand', 83), d => castBell(d, 'hand', 88), d => d.cast('shaken', r => shaken(r)), d => d.cast('door', r => door(r)), d => d.cast('settling', settling), d => d.cast('air:pink', r => air(r, 'pink'))];

// ---- the gate ----------------------------------------------------------------------------------------------------------
/** Every symbol has a bell of its own. Where each of the seven hangs, from the left foot of the wheel over the top to the right. */
const bellOf = (sign: number): number => frequency(toneOf(sign)), HANGS = [-0.3, -0.34, -0.2, 0, 0.2, 0.34, 0.3, 0.1];
/** A call: every symbol of the address in turn, ours last and deepest, and then the water. */
export function gate(d: Desk, signs: number[]): void {
  d.damp('gate', 0.5); d.damp('touch', 0.3); d.duck(5.4); const t0 = d.now + 0.03, at = rhythm(signs), f = signs.map(bellOf), last = signs.length - 1;
  f.forEach((x, i) => { stroke(d, x, 'founders', { at: t0 + at[i] + (i ? rnd(-0.012, 0.012) : 0), gain: (i === last ? 0.62 : i % 2 ? 0.46 : 0.54) * rnd(0.95, 1.04), pan: HANGS[i], room: 'hall', tag: 'gate' }); });
  // The water goes up like a blind, goes taut, and is quiet.
  const t = t0 + at[last] + 0.18, c = `water:${signs.join('-')}`; d.prune('water:'); d.play(d.cast(c, s => shimmer(s, f, signs[0] * 7 + signs[3] + 90)), { at: t, gain: 0.2, room: 'hall', tag: 'gate' });
  d.play(d.cast('rise', rise), { at: t - 0.05, gain: 0.3, rate: 1 + (signs[1] % 4) * 0.03, room: 'hall', tag: 'gate' });
}
const rise = (rate: number) => { const o = blank(rate, 4.4), up = (x: number) => (x < 0.36 ? (x / 0.36) ** 1.6 : x < 0.44 ? 1 : 0.16 + 0.84 * Math.exp(-(x - 0.44) * 13)) * (1 - x) ** 0.8; gust(o, rate, { dur: 4.4, a: 0.7, f: x => 260 * 11 ** Math.min(1, x / 0.38) * (x > 0.42 ? Math.max(0.3, 1 - (x - 0.42) * 2.2) : 1), q: 1.5, env: up, wide: true }, 21); gust(o, rate, { dur: 4.4, a: 0.22, f: x => 1900 + 3600 * Math.min(1, x / 0.4), q: 0.8, env: x => up(x) * (0.6 + 0.4 * Math.sin(x * 160 + Math.sin(x * 47) * 3)), wide: true }, 25); ring(o, rate, [{ f: 58, a: 0.24, d: 0.7, rise: 0.05, at: 1.62 }, { f: 87, a: 0.12, d: 0.5, rise: 0.05, at: 1.62 }], 3); return finish(o, 0.8, 0.4, rate); };
/** By hand, with a sock on the mallet. */
export function strike(d: Desk, sign: number, place = 3): void { const f = bellOf(sign); d.duck(3); stroke(d, f, 'founders', { gain: 0.6, low: 2600 + f, rise: 0.003, pan: HANGS[place] ?? 0, room: 'hall', tag: 'strike' }); }
/** The deepest bell in an address, far away. */
export function touch(d: Desk, signs: number[]): void { d.damp('touch', 0.35); stroke(d, Math.min(...signs.slice(0, 6).map(bellOf)), 'founders', { gain: 0.17, low: 850, rise: 0.012, room: 'hall', tag: 'touch', hold: 2.6, fade: 1.6 }); }
/** Somebody out there tries the first three notes of their own name. */
export function found(d: Desk, addresses: number[][]): void { d.damp('found', 0.6); if (!addresses.length) return; d.duck(3); let t = d.now + 0.35; addresses.slice(0, 5).forEach((signs, i) => { const p = i % 2 ? 0.45 : -0.45; signs.slice(0, 3).map(bellOf).forEach((f, k) => { stroke(d, f < 400 ? f * 2 : f, 'founders', { at: t, gain: [1, 0.86, 0.95][k] * 0.4, low: 1900, rise: 0.008, pan: p, room: 'far', tag: 'found', hold: 2.2, fade: 1.2 }); t += [0.25, 0.21, 0.52][k] + rnd(-0.012, 0.012); }); }); }

// ---- how it went ---------------------------------------------------------------------------------------------------------
const N = (midi: number): number => frequency(midi);
/** Four signatures. Better than hoped: two small bells, and a third that was not expected, high and open.
 *  Works: a knock and one round bell. At a price: a bell that a hand stops, wood, and a lower one after it.
 *  Wrong: wood, stepping down, and a large bell with a glove over it. No dice: a pencil put down. */
export function outcome(d: Desk, band: Band | null): void {
  d.damp('outcome', 0.25); const t = d.now + 0.02, tag = 'outcome', room = 'hall' as const;
  if (band === 'triumph') { wooden(d, 620, 0.2, { at: t, gain: 0.2, tag }); stroke(d, N(72), 'founders', { at: t + 0.09, gain: 0.34, room, tag, pan: -0.15 }); stroke(d, N(79), 'hand', { at: t + 0.115, gain: 0.4, room, tag, pan: 0.2 }); stroke(d, N(86), 'hand', { at: t + 0.52, gain: 0.54, room, tag, pan: 0.3 }); stroke(d, N(60), 'founders', { at: t + 0.53, gain: 0.26, room, tag }); }
  else if (band === 'success') { wooden(d, 540, 0.3, { at: t, gain: 0.36, tag }); stroke(d, N(67), 'founders', { at: t + 0.13, gain: 0.52, room, tag, hold: 2.4, fade: 1.6 }); }
  else if (band === 'setback') { stroke(d, N(76), 'town', { at: t, gain: 0.52, room, tag, hold: 0.3, fade: 0.16, pan: -0.1 }); wooden(d, 400, 0.45, { at: t + 0.33, gain: 0.42, tag, pan: 0.1 }); stroke(d, N(69), 'town', { at: t + 0.52, gain: 0.34, low: 1900, room, tag, hold: 1.5, fade: 1.2, pan: 0.12 }); }
  else if (band === 'failure') { wooden(d, 300, 0.5, { at: t, gain: 0.44, tag, pan: -0.1 }); wooden(d, 225, 0.55, { at: t + 0.21, gain: 0.46, tag, pan: 0.05 }); stroke(d, N(53), 'town', { at: t + 0.46, gain: 0.5, low: 520, rise: 0.008, room, tag, hold: 0.7, fade: 0.9 }); felted(d, 92, { at: t + 0.455, gain: 0.4, tag }); }
  else { wooden(d, 470, 0.6, { at: t, gain: 0.24, tag }); }
}
export function alarm(d: Desk): void { d.damp('alarm', 0.3); d.duck(5); const t = d.now + 0.02; d.play(d.cast('shaken', r => shaken(r)), { at: t, gain: 0.34, pan: 0.18, room: 'hall', tag: 'alarm' }); [2.25, 2.72, 3.2].forEach((x, i) => d.play(d.cast('door', r => door(r)), { at: t + x + rnd(-0.015, 0.015), gain: [0.62, 0.55, 0.72][i], rate: rnd(0.97, 1.03), pan: -0.1, room: 'hall', tag: 'alarm' })); }

// ---- the end of a week, and the end of somebody ------------------------------------------------------------------------------
/** The pumps slow down, a pipe lets go of its warmth, somebody closes a door. */
const settling = (rate: number) => { const o = blank(rate, 4.2); for (let i = 0, t = 0.05; i < 6; i++) { const a = 0.9 * (1 - i / 7); ring(o, rate, [{ f: 74 - i * 3, a, d: 0.5, rise: 0.03, at: t }, { f: 148 - i * 6, a: a * 0.5, d: 0.3, rise: 0.03, at: t }, { f: 231 - i * 9, a: a * 0.2, d: 0.2, rise: 0.02, at: t }], i); gust(o, rate, { at: t + 0.08, dur: 0.34 + i * 0.05, a: 0.16 * (1 - i / 7), f: x => 700 - 380 * x, q: 0.8, env: swell(0.3), wide: true }, 40 + i); t += 0.36 + i * 0.085; } for (const [t, f, a] of [[1.32, 1830, 0.1], [1.95, 1660, 0.07], [2.9, 1510, 0.05]]) ring(o, rate, [{ f, a, d: 0.16, at: t, pan: 0.5 }, { f: f * 1.62, a: a * 0.6, d: 0.09, at: t, pan: 0.5 }], 7); return finish(o, 0.8, 0.5, rate); };
export function night(d: Desk): void { d.damp('night', 0.5); d.duck(6); const t = d.now + 0.02; d.play(d.cast('settling', settling), { at: t, gain: 0.42, tag: 'night' }); wooden(d, 170, 0.5, { at: t + 1.02, gain: 0.34, pan: -0.3, room: 'hall', tag: 'night' }); wooden(d, 240, 0.4, { at: t + 1.13, gain: 0.18, pan: -0.3, room: 'hall', tag: 'night' }); stroke(d, N(53), 'town', { at: t + 1.62, gain: 0.55, low: 3200, rise: 0.003, room: 'hall', tag: 'night' }); }
/** One bell for one name. No two names have the same bell. */
const NAMES = [56, 59, 54, 61, 57, 52, 60, 55, 58];
export function toll(d: Desk, n: number): void { const i = Math.abs(Math.round(n)) || 0, m = NAMES[i % NAMES.length] + (((i * 37) % 11) - 5) * 0.06; d.duck(4); d.damp('toll', 5); stroke(d, N(m), 'town', { gain: 0.5, low: 2400 + ((i * 53) % 7) * 260, rise: 0.003, pan: (((i * 29) % 9) - 4) * 0.05, room: 'hall', tag: 'toll' }); }

// ---- hands and feet -------------------------------------------------------------------------------------------------------------
export function build(d: Desk): void { const t = d.now + 0.01; [[0, 330, 0.5], [0.17, 330, 0.4], [0.3, 415, 0.56]].forEach(([x, f, g], i) => wooden(d, f, 0.3, { at: t + x + rnd(-0.008, 0.008), gain: g, pan: 0.1 * i - 0.1, tag: 'build' })); felted(d, 105, { at: t + 0.3, gain: 0.3, tag: 'build' }); }
export function step(d: Desk): void { const t = d.now + 0.01; [0, 0.4, 0.78].forEach((x, i) => d.play(d.cast(`boot:${i}`, r => boot(r, i + 1)), { at: t + x + rnd(-0.02, 0.02), gain: 0.36 - i * 0.07, rate: rnd(0.94, 1.06), pan: i % 2 ? 0.16 : -0.16, tag: 'step' })); }
export function page(d: Desk): void { const v = 1 + Math.floor(Math.random() * 3); d.damp('page', 0.08); d.play(d.cast(`paper:${v}`, r => paper(r, v)), { gain: 0.2, rate: rnd(0.94, 1.08), tag: 'page' }); }
export function click(d: Desk): void { wooden(d, 760, 0.45, { gain: 0.16, tag: 'click' }); }
export function refuse(d: Desk): void { const t = d.now + 0.005; d.damp('refuse', 0.05); felted(d, 175, { at: t, gain: 0.42, tag: 'refuse' }); felted(d, 148, { at: t + 0.125, gain: 0.36, tag: 'refuse' }); }

// ---- fights ---------------------------------------------------------------------------------------------------------------------------
/** A shot: ours are higher, theirs lower and rougher. No two are quite the same. */
export function shot(d: Desk, theirs: boolean): void { const v = 1 + Math.floor(Math.random() * 3); d.play(d.cast(`bolt:${theirs}:${v}`, r => bolt(r, theirs ? 820 : 1500, v)), { gain: 0.3, rate: 0.94 + Math.random() * 0.12, pan: theirs ? 0.35 : -0.35, tag: 'shot' }); }
export function blast(d: Desk): void { d.duck(4); d.play(d.cast('blast', r => blastCast(r)), { gain: 0.62, tag: 'blast' }); }
export function pulse(d: Desk): void { d.duck(3); d.play(d.cast('pulse', r => pulseCast(r)), { gain: 0.42, tag: 'pulse' }); }
