// The shape of a gate: a wheel of seven curved blades round a round sheet of standing water. One blade for each symbol of an address.
// Shared by the sculpted wheel, the water inside it, the drawings and the opening of the game.

/** The round opening: its radius, and the height of its middle above the floor. Only the very lowest part of the wheel is sunk into the floor. */
export const OPENING = { r: 0.4, y: 0.42 } as const;
/** How many blades there are, and how far each one reaches to either side of its middle, in radians. Neighbours overlap. */
export const BLADES = 7, REACH = 0.66;
/** The middle of a blade, as an angle from the right-hand side. The first is at the top, the rest follow clockwise. */
export const bladeAt = (k: number): number => Math.PI / 2 - (k * 2 * Math.PI) / BLADES;
/** Inner and outer edge of a blade; `t` runs from its thin tail (0) to its tip (1), which bends away from the circle. */
export function edges(t: number): [inner: number, outer: number] {
  const lift = Math.max(0, (t - 0.66) / 0.34), inner = OPENING.r + 0.058 * lift * lift, belly = Math.sin(Math.PI * Math.min(1, Math.max(0, t)) ** 0.82);
  return [inner, inner + 0.014 + 0.08 * Math.max(0, belly) ** 0.85];
}
/** The light in the middle of each blade, in the order in which an address is written: up from the left foot, over the top, and down to the
 *  right foot. That last one is always our own. */
export const ORDER = [4, 5, 6, 0, 1, 2, 3] as const;
export const LIGHTS: [x: number, y: number][] = ORDER.map(k => {
  const [a, b] = edges(0.5), r = (a + b) / 2, at = bladeAt(k);
  return [Math.cos(at) * r, OPENING.y + Math.sin(at) * r];
});
const round = (r: number): [number, number][] => Array.from({ length: 64 }, (_, i) => { const a = -Math.PI / 2 + ((i + 0.5) / 64) * Math.PI * 2; return [Math.cos(a) * r, OPENING.y + Math.sin(a) * r]; });
/** Plain outlines, for small drawings of a gate. */
export const INNER = round(OPENING.r), OUTER = round(OPENING.r + 0.09);
