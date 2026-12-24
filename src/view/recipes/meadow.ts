import type { Recipe } from './types.ts';
/** Verdant: a wilderness that owes nothing to ours. Trees stand together, and leave the middle to whoever comes out of the gate. */
export const recipe: Recipe = {
  tiles: ['meadow'],
  gates: [[0, 0], [0.05, -0.06], [-0.06, -0.04], [0.02, -0.1]],
  scatter: [
    { model: 'meadow_tier', n: [5, 8], size: [0.8, 1.2], clump: 0.5, clear: 0.36, rim: 1, sink: 0.012 },
    { model: 'meadow_mast', n: [3, 6], size: [0.75, 1.15], clump: 0.6, clear: 0.36, rim: 1, sink: 0.01 },
    { model: 'meadow_kelp', n: [1, 3], size: [0.8, 1.1], clump: 0.3, clear: 0.34, sink: 0.004 },
    { model: 'meadow_snag', n: [0, 1], size: [0.8, 1.1], clear: 0.36, sink: 0.012 },
    { model: 'meadow_log', n: [0, 1], size: [0.85, 1.1], clear: 0.36, sink: 0.006 },
    { model: 'meadow_crag', n: [1, 2], size: [0.7, 1.15], clear: 0.32, rim: 1, sink: 0.012 },
    { model: 'rock', n: [1, 3], size: [0.35, 0.85], tilt: 10, sink: 0.014 },
    { model: 'meadow_sail', n: [1, 2], size: [0.7, 1.05], clump: 0.3, clear: 0.3 },
    { model: 'meadow_broad', n: [2, 4], size: [0.7, 1.15], clump: 0.4, clear: 0.24 },
    { model: 'meadow_hoop', n: [1, 2], size: [0.8, 1.2], clear: 0.28, sink: 0.004 },
    { model: 'meadow_fern', n: [4, 7], size: [0.7, 1.2], clump: 0.35, clear: 0.24 },
    { model: 'meadow_grass', n: [3, 6], size: [0.75, 1.2], clump: 0.4, clear: 0.24 },
    { model: 'meadow_bloom', n: [2, 4], size: [0.8, 1.2], clump: 0.5, clear: 0.22 },
  ],
};
