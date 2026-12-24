import type { Recipe } from './types.ts';
/**
 * Derelict: a piece of a ship too large to see. Her sides stand along the rim and what is left of her insides leans against them; the
 * middle is bare deck, for whoever comes out of the gate. The hexagons round it get about half of this, so a chance of one in two here
 * is a rare thing there.
 */
export const recipe: Recipe = {
  tiles: ['hulk'],
  gates: [[0, 0.04], [-0.06, 0.1], [0.05, 0.12], [-0.02, -0.02]],
  scatter: [
    // the skyline
    { model: 'hulk_arch', n: [0, 1], size: [0.95, 1.15], clear: 0.5, rim: 1, sink: 0.01 },
    { model: 'hulk_rib', n: [0.3, 1.6], size: [0.95, 1.2], clear: 0.5, rim: 1, sink: 0.01 },
    // rooms, decks and what hung between them
    { model: 'hulk_bulkhead', n: [0, 1.2], size: [0.95, 1.1], clear: 0.42, sink: 0.004 },
    { model: 'hulk_corridor', n: [0, 1.2], size: [0.95, 1.1], clear: 0.42, sink: 0.004 },
    { model: 'hulk_fold', n: [0, 1.2], size: [0.9, 1.15], clear: 0.42, sink: 0.004 },
    { model: 'hulk_curtain', n: [0, 1.2], size: [0.9, 1.05], clear: 0.38, sink: 0.004 },
    { model: 'hulk_cable', n: [1, 3], size: [0.75, 1.15], clump: 0.5, clear: 0.36, sink: 0.004 },
    { model: 'hulk_pipe', n: [0, 2], size: [0.85, 1.1], clear: 0.32, sink: 0.004 },
    // what lies about, and what grows
    { model: 'hulk_scrap', n: [1, 3], size: [0.8, 1.2], clump: 0.4, clear: 0.28, sink: 0.004 },
    { model: 'hulk_lichen', n: [3, 6], size: [0.8, 1.4], clump: 0.4, clear: 0.24, sink: 0.002 },
  ],
  // the strips that still glow, and what drips out of the pipes
  lights: [
    { model: 'hulk_pipe', at: [0.1, 0, 0], color: '#93b458', reach: 0.17 },
    { model: 'hulk_bulkhead', at: [0.02, 0, 0.07], color: '#7f9c50', reach: 0.15 },
    { model: 'hulk_corridor', at: [0.3, 0, 0], color: '#7f9c50', reach: 0.16 },
  ],
};
