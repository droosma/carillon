// Seeded chance. The generator's position lives in the save, so loading a save does not reroll anything.
export interface HasRng { rng: number }
export const next = (s: HasRng): number => { s.rng = (s.rng + 0x6d2b79f5) | 0; let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Whole number from a to b, both included. */
export const roll = (s: HasRng, a: number, b: number): number => a + Math.floor(next(s) * (b - a + 1));
export const d100 = (s: HasRng): number => roll(s, 1, 100);
export const chance = (s: HasRng, percent: number): boolean => next(s) * 100 < percent;
export const pick = <T>(s: HasRng, list: readonly T[]): T => list[Math.floor(next(s) * list.length)];
export const shuffle = <T>(s: HasRng, list: readonly T[]): T[] => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const weighted = <T>(s: HasRng, list: readonly T[], weight: (t: T) => number): T | null => { let sum = 0; for (const t of list) sum += Math.max(0, weight(t)); if (sum <= 0) return null; let at = next(s) * sum; for (const t of list) { at -= Math.max(0, weight(t)); if (at < 0) return t; } return list[list.length - 1]; };
