import type { Recipe } from './types.ts';
/** The derelict forge: halls without a roof, blades nobody came for, and metal that has started to grow. */
export const recipe: Recipe = {
  tiles: ['works'],
  gates: [[0, 0], [0.02, -0.03], [-0.03, 0.01]],
  scatter: [
    { model: 'works_rib', n: [4, 7], size: [0.95, 1.4], clump: 0.35, clear: 0.36, rim: 1, sink: 0.004 },
    { model: 'works_flue', n: [2, 3], size: [0.85, 1.25], clump: 0.4, clear: 0.36, rim: 1, sink: 0.006 },
    { model: 'works_crucible', n: [0, 1], size: [0.95, 1.2], clear: 0.38, sink: 0.004 },
    { model: 'works_hammer', n: [0, 1], size: [0.95, 1.2], clear: 0.38, sink: 0.004 },
    { model: 'works_blade', n: [2, 3], size: [0.85, 1.25], clear: 0.32, sink: 0.004 },
    { model: 'works_conduit', n: [1, 3], size: [0.85, 1.2], clear: 0.32, sink: 0.004 },
    { model: 'works_slag', n: [2, 4], size: [0.6, 1.2], clump: 0.3, clear: 0.26, sink: 0.008 },
    { model: 'works_scrap', n: [2, 4], size: [0.8, 1.3], clear: 0.26, sink: 0.002 },
    { model: 'works_crystal', n: [4, 7], size: [0.7, 1.2], clump: 0.5, clear: 0.24 },
    { model: 'works_bubble', n: [2, 4], size: [0.8, 1.3], clump: 0.5, clear: 0.24 },
    { model: 'works_hair', n: [4, 7], size: [0.8, 1.3], clump: 0.4, clear: 0.22 },
  ],
  lights: [{ model: 'works_flue', at: [0.06, 0.01, 0.06], color: '#58cfc4', reach: 0.22 }, { model: 'works_crucible', at: [0.05, 0.01, 0.05], color: '#58cfc4', reach: 0.24 }],
};
