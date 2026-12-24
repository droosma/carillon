// Hex map maths. Axial coordinates, pointy-top hexes, Earth at 0,0.
export const RADIUS = 4;
export const DIRS: [number, number][] = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
export const ring = (q: number, r: number): number => Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
export const gap = (a: { q: number; r: number }, b: { q: number; r: number }): number => ring(a.q - b.q, a.r - b.r);
/** Every cell of the disc, centre first, ring by ring. A cell's position in this list is its world index. */
const disc: [number, number][] = (() => { const out: [number, number][] = []; for (let q = -RADIUS; q <= RADIUS; q++) for (let r = -RADIUS; r <= RADIUS; r++) if (ring(q, r) <= RADIUS) out.push([q, r]); return out.sort((a, b) => ring(...a) - ring(...b) || Math.atan2(a[1] * 1.5, a[0] + a[1] / 2) - Math.atan2(b[1] * 1.5, b[0] + b[1] / 2)); })();
/** How many cells the map itself has. What comes after them lies outside our galaxy. */
export const DISC = disc.length;
/** The Coda: seven systems of a small galaxy far beyond the rim. No cell of it touches the map. */
export const CODA: [number, number] = [5, -10];
export const CELLS: [number, number][] = [...disc, CODA, ...DIRS.map(([q, r]): [number, number] => [CODA[0] + q, CODA[1] + r])];
const lookup = new Map(CELLS.map(([q, r], i) => [q * 100 + r, i]));
export const indexOf = (q: number, r: number): number => lookup.get(q * 100 + r) ?? -1;
export const neighbours = (i: number): number[] => { const [q, r] = CELLS[i]; return DIRS.map(([a, b]) => indexOf(q + a, r + b)).filter(n => n >= 0); };
/** Centre of a cell on the map plane. */
export const place = (q: number, r: number): [number, number] => [Math.sqrt(3) * (q + r / 2), 1.5 * r];
