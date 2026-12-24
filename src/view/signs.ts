// The alphabet of the gates: twenty-eight symbols, drawn with the same stroke as the blades of a gate, thin at the tail and full in the
// middle. There are seven shapes, and each comes plain, with a light, with a bar, or with two lights. The plain arch is our own; the
// other two that mean something by themselves, the first gate of the Coda and the other galaxy, are arches as well.
import { ALPHABET } from '../core/symbols.ts';

type P = [x: number, y: number];
/** One stroke: a cubic curve on a grid of 24, and how full it is in the middle. */
type Stroke = [from: P, a: P, b: P, to: P, full?: number];
interface Form { strokes: Stroke[]; /** Where a light goes, a bar, and two lights. */ light: P; bar: Stroke; two: [P, P] }

const FORMS: Form[] = [
  // the arch
  { strokes: [[[4.6, 20], [3.6, 4.2], [20.4, 4.2], [19.4, 20], 1.5]], light: [12, 15.4], bar: [[8.6, 17.6], [10.8, 16.4], [13.2, 16.4], [15.4, 17.6], 1.05], two: [[9.3, 16.2], [14.7, 16.2]] },
  // the bowl, tipped to one side
  { strokes: [[[4.2, 5.4], [3.6, 17.6], [13.4, 21.6], [20.2, 13.4], 1.55]], light: [13.4, 8.4], bar: [[9.6, 10.4], [12.4, 9.4], [15, 7.4], [16.4, 4.6], 1.05], two: [[11, 10], [16.6, 6.4]] },
  // the sail
  { strokes: [[[7, 3.6], [20.4, 4.8], [21, 16.6], [8.6, 20.4], 1.55]], light: [9, 11.8], bar: [[4, 13.4], [6.8, 11.6], [9.4, 11.4], [12, 12.4], 1.05], two: [[8.4, 9.2], [7.2, 15]] },
  // the wave
  { strokes: [[[3.8, 14.6], [6.2, 1.2], [13, 4.6], [12, 12], 1.25], [[12, 12], [11, 19.4], [17.8, 22.8], [20.2, 9.4], 1.25]], light: [17.2, 5.4], bar: [[3.6, 20.4], [5.2, 18.2], [7.4, 17], [10, 16.8], 1.05], two: [[17.2, 5.2], [6.8, 18.8]] },
  // the open ring
  { strokes: [[[17.8, 5.6], [7.4, 0.6], [0.8, 12.6], [8.2, 18.6], 1.4], [[8.2, 18.6], [13.4, 22.4], [21, 18.8], [20, 11.4], 1.2]], light: [12.6, 12.2], bar: [[11.4, 12.8], [14, 11.4], [17, 9], [20.6, 4], 1], two: [[10.2, 11.6], [15, 13.4]] },
  // the echo: one stroke, and the same again behind it
  { strokes: [[[4.4, 6.6], [11.4, 8.6], [11.4, 15.4], [4.4, 17.4], 1.3], [[11, 3.4], [21.2, 6.6], [21.2, 17.4], [11, 20.6], 1.45]], light: [4.6, 12], bar: [[9.8, 13.2], [12.4, 11.8], [17, 11.4], [21.6, 12], 1], two: [[13.4, 9.2], [13.4, 14.8]] },
  // the branch
  { strokes: [[[4.4, 4], [5.4, 13.2], [18.6, 13.2], [19.6, 4], 1.35], [[12.4, 10.6], [10.8, 14], [11.4, 17.4], [13, 20.8], 1.2]], light: [12, 5.4], bar: [[7.8, 6.2], [10.2, 4.8], [13.8, 4.8], [16.2, 6.2], 1.05], two: [[7.4, 17], [17, 17]] },
];

const n2 = (v: number): string => v.toFixed(2);
/** The outline of a stroke, both sides of its line. */
function blade([p, a, b, q, full = 1.4]: Stroke): string {
  const left: string[] = [], right: string[] = [], N = 18;
  for (let i = 0; i <= N; i++) {
    const t = i / N, u = 1 - t, at = (k: 0 | 1): number => u * u * u * p[k] + 3 * u * u * t * a[k] + 3 * u * t * t * b[k] + t * t * t * q[k], way = (k: 0 | 1): number => 3 * u * u * (a[k] - p[k]) + 6 * u * t * (b[k] - a[k]) + 3 * t * t * (q[k] - b[k]);
    const dx = way(0), dy = way(1), l = Math.hypot(dx, dy) || 1, w = 0.42 + (full - 0.42) * Math.sin(Math.PI * t ** 0.86) ** 0.8;
    left.push(`${n2(at(0) - (dy / l) * w)} ${n2(at(1) + (dx / l) * w)}`); right.unshift(`${n2(at(0) + (dy / l) * w)} ${n2(at(1) - (dx / l) * w)}`);
  }
  return `M${left.join('L')}A.42 .42 0 0 0 ${right[0]}L${right.slice(1).join('L')}A.42 .42 0 0 0 ${left[0]}z`;
}
const dot = ([x, y]: P, r = 1.55): string => `M${n2(x - r)} ${n2(y)}a${r} ${r} 0 1 0 ${n2(2 * r)} 0a${r} ${r} 0 1 0 ${n2(-2 * r)} 0z`;

/** Every symbol as one filled shape, 24 by 24. For the screens, and for light on metal. */
export const SIGNS: string[] = Array.from({ length: ALPHABET }, (_, n) => {
  const f = FORMS[n % FORMS.length], mark = Math.floor(n / FORMS.length);
  return f.strokes.map(blade).join('') + (mark === 1 ? dot(f.light, 1.75) : mark === 2 ? blade(f.bar) : mark === 3 ? f.two.map(p => dot(p)).join('') : '');
});
/** What they are called, for people who cannot see them. */
const SHAPES = ['arch', 'bowl', 'sail', 'wave', 'ring', 'echo', 'branch'], MARKS = ['', ' with a light', ' with a bar', ' with two lights'];
export const signName = (n: number): string => SHAPES[n % FORMS.length] + MARKS[Math.floor(n / FORMS.length)];
