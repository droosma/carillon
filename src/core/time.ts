// Time. The game runs on real seconds: everything that lasts is counted in them, and the calendar follows from them.
// A week at Carillon is two and a half minutes on the player's own clock.
import type { GameState } from './types.ts';

/** Seconds in a week of the calendar. */
export const WEEK = 150;
export const DAY = WEEK / 7;
/** The content speaks of weeks; the rules count in seconds. */
export const weeks = (n: number): number => Math.round(n * WEEK);
/** Seconds of game time since the first Monday. The clock stands still during missions, fights and decisions. */
export const now = (s: Pick<GameState, 'week' | 'second'>): number => (s.week - 1) * WEEK + s.second;

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
/** The day of the week, and how far into it we are (0 to 1). */
export const dayOf = (second: number): { name: string; n: number; part: number } => { const d = Math.max(0, Math.min(6.9999, second / DAY)), n = Math.floor(d); return { name: DAYS[n], n, part: d - n }; };
/** Week and day of any moment. */
export const dateOf = (at: number): { week: number; day: string } => ({ week: 1 + Math.floor(at / WEEK), day: dayOf(((at % WEEK) + WEEK) % WEEK).name });

/** For a clock that is running: "2:05", "1:02:05". */
export function clock(seconds: number): string {
  const t = Math.max(0, Math.ceil(seconds - 1e-6)), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60, two = (n: number): string => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}
/** For a sentence: "40 seconds", "2 min 30 s", "5 minutes", "1 h 20 min". */
export function span(seconds: number): string {
  const t = Math.max(0, Math.round(seconds)); if (t < 60) return `${t} ${t === 1 ? 'second' : 'seconds'}`;
  const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60; if (h) return m ? `${h} h ${m} min` : `${h} ${h === 1 ? 'hour' : 'hours'}`;
  return s ? `${m} min ${s} s` : `${m} ${m === 1 ? 'minute' : 'minutes'}`;
}
