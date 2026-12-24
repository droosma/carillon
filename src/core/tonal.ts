// The harmony of a place, for the music that plays there. (What a gate call sounds like comes from its symbols: see symbols.ts.)
// One step along the map's axes is a fifth, a major third or a minor third, so neighbours always share tones.
const BRIGHT = [0, 2, 4, 6, 7, 9, 11];
const mod = (a: number, n: number) => ((a % n) + n) % n;
export const root = (q: number, r: number): number => mod(7 * q + 4 * r, 12);
/** Five notes, low to high, as MIDI note numbers. */
export const chord = (q: number, r: number): number[] => { const n = root(q, r); return [36 + n, 43 + n, 52 + n, 60 + n + BRIGHT[mod(q, 7)], 67 + n + BRIGHT[mod(r, 7)]]; };
export const frequency = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);
