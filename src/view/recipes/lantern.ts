import type { Recipe } from './types.ts';
/** The luminous forest: dark trees on stilts, and between them everything that saved up the day. */
export const recipe: Recipe = {
  tiles: ['lantern'],
  gates: [[0, 0], [0.05, -0.06], [-0.06, -0.04], [0.02, -0.1]],
  scatter: [
    { model: 'lantern_stilt', n: [4, 7], size: [0.8, 1.15], clump: 0.5, clear: 0.36, rim: 1, sink: 0.006 },
    { model: 'lantern_husk', n: [3, 5], size: [0.8, 1.15], clump: 0.35, clear: 0.34, rim: 1, sink: 0.012 },
    { model: 'lantern_spire', n: [2, 4], size: [0.8, 1.2], clump: 0.5, clear: 0.34, sink: 0.01 },
    { model: 'lantern_log', n: [0, 1], size: [0.85, 1.1], clear: 0.36, sink: 0.006 },
    { model: 'lantern_stone', n: [1, 2], size: [0.7, 1.1], clear: 0.3, rim: 1, sink: 0.012 },
    { model: 'lantern_cup', n: [2, 4], size: [0.8, 1.2], clump: 0.4, clear: 0.26, sink: 0.004 },
    { model: 'lantern_vein', n: [2, 4], size: [0.8, 1.2], clump: 0.4, clear: 0.25 },
    { model: 'lantern_reed', n: [3, 5], size: [0.8, 1.25], clump: 0.5, clear: 0.24 },
    { model: 'lantern_fern', n: [4, 7], size: [0.75, 1.2], clump: 0.35, clear: 0.24 },
  ],
  lights: [
    { model: 'lantern_stilt', at: [0, 0.01, 0], color: '#cc7d42', reach: 0.28 },
    { model: 'lantern_husk', at: [0.05, 0.01, 0.02], color: '#c4854c', reach: 0.32 },
    { model: 'lantern_spire', at: [0, 0.01, 0], color: '#c07840', reach: 0.3 },
    { model: 'lantern_cup', at: [0, 0.01, 0], color: '#bd8252', reach: 0.18 },
    { model: 'lantern_reed', at: [0, 0.01, 0], color: '#559c8a', reach: 0.17 },
    { model: 'lantern_stone', at: [0, 0.01, 0], color: '#5f9f8d', reach: 0.17 },
  ],
};
