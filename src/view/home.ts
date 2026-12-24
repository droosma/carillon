// Earth, as the title screen and the prologue show it: our site on a high plateau in the Atacama desert, with the rock lifted off the
// shaft, so that one can see what stands at the bottom of it.
import type { Diorama, Placed } from './diorama.ts';
import { groundAt, has } from './models.ts';

const COOL = '#bcd8f0', WARM = '#ffb35c', TEAL = '#5fe0d2';
let made: Diorama | null = null;
export function homeTile(): Diorama {
  if (made) return made; const ready = has('plateau'), TILE = ready ? 'plateau' : 'meadow_1'; // until the pack `earth` is loaded: bare ground and the gate
  const props: Placed[] = [], lights: Diorama['lights'] = [], g = (x: number, z: number) => groundAt(TILE, x, z), whole: Placed = { model: TILE, x: 0, y: 0, z: 0, ry: 0, s: 1 };
  const put = (model: string, x: number, z: number, ry = 0, s = 1, y = g(x, z) - 0.004) => { if (ready && has(model)) props.push({ model, x, y, z, ry, s }); }, light = (x: number, z: number, reach: number, color = WARM, y = g(x, z)) => { if (ready) lights.push({ x, y, z, color, reach }); };
  put('shaft_works', 0, 0, 0, 1, 0); // galleries, lift, cables and lamps: made to fit the tile exactly
  // the telescopes that everybody may know about, and the mine that everybody has forgotten
  put('dish_1', -0.45, -0.42, 0.35); put('dish_2', -0.09, -0.665, 0.1); put('dish_2', -0.655, -0.16, 0.55, 0.92); put('headframe', 0.385, -0.425, -0.736); light(0.44, -0.47, 0.1);
  // where the people live and work
  put('site_block_1', 0.628, -0.1, -1.22); light(0.55, -0.05, 0.17); put('site_block_2', -0.622, 0.08, 1.2); light(-0.55, 0.12, 0.15);
  put('site_truck', 0.33, 0.47, -2.0); light(0.26, 0.44, 0.09, '#ffe0b0'); put('site_truck', 0.05, -0.57, 1.45, 0.95);
  for (const [x, z, ry, sx, sz] of [[-0.47, 0.36, 2.0, 0.12, 0], [0.5, 0.3, -1.25, -0.12, 0.04], [0.19, -0.66, 0.1, 0, 0.09]]) { put('floodlight', x, z, ry); light(x + sx, z + sz, 0.21, COOL); }
  for (const [x, z, n, s] of [[-0.3, -0.62, 1, 0.6], [0.6, -0.3, 2, 0.4], [0.16, 0.72, 1, 0.5], [-0.33, 0.6, 2, 0.4], [0.36, -0.62, 1, 0.45]]) put(`desert_rock_${n}`, x, z, x * 9 + z * 5, s);
  // the floor of the gate chamber
  const low = g(0, 0.05), gate: Placed = { model: 'gate', x: 0, y: low + 0.042, z: -0.045, ry: 0.12, s: 0.4 }; light(0, 0.07, 0.3, TEAL, low); light(-0.24, 0.1, 0.16, COOL, low); light(0.26, 0.08, 0.16, COOL, low); light(-0.02, 0.27, 0.17, COOL, low); light(-0.35, -0.16, 0.1, WARM, -0.165);
  const spots: Diorama['spots'] = ([[0.02, 0.19], [-0.085, 0.21], [0.115, 0.215], [-0.13, 0.275], [0.03, 0.285], [0.18, 0.26], [-0.05, 0.33], [0.13, 0.46], [-0.16, 0.48]] as const).map(([x, z]) => [x, g(x, z), z]);
  const all: Diorama = { tile: whole, props, gate, lights, spots }; if (ready) made = all; return all;
}
