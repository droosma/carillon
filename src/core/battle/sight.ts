import type { Field } from '../types.ts';
import { HEXES, hexAt, next, steps } from './field.ts';

const ROW = 0.866, HAIR = 0.001;

const middle = (i: number): [x: number, y: number] => { const [q, r] = HEXES[i]; return [q + r / 2, r * ROW]; };

function hexUnder(x: number, y: number): number {
  const r = y / ROW, q = x - r / 2, s = -q - r;
  let a = Math.round(q), b = Math.round(r);
  const c = Math.round(s), da = Math.abs(a - q), db = Math.abs(b - r), dc = Math.abs(c - s);
  if (da > db && da > dc) a = -b - c;
  else if (db > dc) b = -a - c;
  return hexAt(a, b);
}

export function sees(f: Field, a: number, b: number): boolean {
  if (a > b) return sees(f, b, a);
  const n = steps(a, b), [ax, ay] = middle(a), [bx, by] = middle(b);
  const dx = bx - ax, dy = by - ay, long = Math.hypot(dx, dy);
  const free = (side: number): boolean => {
    for (let k = 1; k < n; k++) {
      const i = hexUnder(ax + dx * k / n - side * HAIR * dy / long, ay + dy * k / n + side * HAIR * dx / long);
      if (f.kind[i] === 2) return false;
    }
    return true;
  };
  return free(1) || free(-1);
}

function facing(who: number, from: number): number[] {
  const [x, y] = middle(who), [fx, fy] = middle(from), dx = fx - x, dy = fy - y;
  return next(who).filter(i => {
    if (i < 0 || i === from) return false;
    const [nx, ny] = middle(i), ex = nx - x, ey = ny - y;
    return dx * ex + dy * ey > Math.SQRT1_2 * Math.hypot(dx, dy) * Math.hypot(ex, ey);
  });
}

export function cover(f: Field, who: number, from: number): 0 | 1 | 2 {
  return facing(who, from).reduce<0 | 1 | 2>((best, i) => f.kind[i] > best ? f.kind[i] : best, 0);
}

export function coveredBy(f: Field, who: number, from: number): number[] {
  const best = cover(f, who, from);
  return best === 0 ? [] : facing(who, from).filter(i => f.kind[i] === best);
}
