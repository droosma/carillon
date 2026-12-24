import type { Recipe } from './types.ts';
/** Storm mesas: open rock round the gate, tables and pylons against the sky, and glass wherever a bolt came out. */
export const recipe: Recipe = {
  tiles: ['storm'],
  gates: [[0, 0]],
  scatter: [
    { model: 'storm_mesa', n: [1, 2], size: [0.8, 1.15], clear: 0.46, rim: 1 },
    { model: 'storm_spire', n: [0, 1], size: [0.9, 1.1], clear: 0.44, rim: 1 },
    { model: 'storm_float', n: [1, 2], size: [0.85, 1.3], clear: 0.38 },
    { model: 'storm_tree', n: [1, 3], size: [0.7, 1.1], clump: 0.3, clear: 0.36 },
    { model: 'storm_slab', n: [2, 4], size: [0.7, 1.25], clump: 0.4, clear: 0.3 },
    { model: 'storm_glass', n: [2, 4], size: [0.7, 1.2], clump: 0.4, clear: 0.28 },
    { model: 'storm_iron', n: [3, 6], size: [0.8, 1.4], clump: 0.6, clear: 0.26 },
  ],
  lights: [
    { model: 'storm_spire', at: [0, 0.02, 0.06], color: '#b9a6ff', reach: 0.4 },
    { model: 'storm_float', at: [0, 0.01, 0], color: '#a893ff', reach: 0.26 },
    { model: 'storm_tree', at: [0, 0.01, 0], color: '#a893ff', reach: 0.18 },
  ],
};
