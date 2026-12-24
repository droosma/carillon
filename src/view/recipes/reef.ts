import type { Recipe } from './types.ts';
/** Bone fields: ribs stand in groups, as they did in life, with room between one animal and the next. Crystals are where the light is at night. */
export const recipe: Recipe = {
  tiles: ['reef'],
  gates: [[0, 0.02], [0.04, -0.03], [-0.05, 0.03]],
  scatter: [
    { model: 'reef_arch', n: [0, 1], size: [0.92, 1.12], clear: 0.44, rim: 1 },
    { model: 'reef_skull', n: [0, 1], size: [0.9, 1.1], clear: 0.44 },
    { model: 'reef_rib', n: [3, 6], size: [0.85, 1.3], clump: 0.55, clear: 0.38, rim: 1, sink: 0.01 },
    { model: 'reef_ring', n: [1, 2], size: [0.85, 1.2], clear: 0.38 },
    { model: 'reef_fan', n: [0, 2], size: [0.85, 1.25], clear: 0.38, rim: 1 },
    { model: 'reef_row', n: [0, 1], size: [0.9, 1.3], clear: 0.34 },
    { model: 'reef_stump', n: [1, 3], size: [0.8, 1.2], clump: 0.3, clear: 0.32 },
    { model: 'reef_tine', n: [1, 3], size: [0.8, 1.25], clump: 0.4, clear: 0.28, tilt: 6 },
    { model: 'reef_burrow', n: [0, 1], size: [0.85, 1.2], clear: 0.3 },
    { model: 'reef_bits', n: [3, 6], size: [0.8, 1.3], clump: 0.3, clear: 0.22 },
  ],
  lights: [
    { model: 'reef_stump_1', at: [0, 0, 0], color: '#ffae4a', reach: 0.26 },
    { model: 'reef_stump_2', at: [0, 0, 0], color: '#5fe0a4', reach: 0.24 },
    { model: 'reef_ring_1', at: [0, 0, 0], color: '#ffae4a', reach: 0.24 },
    { model: 'reef_ring_2', at: [0, 0, 0], color: '#5fe0a4', reach: 0.3 },
    { model: 'reef_skull', at: [0, 0, 0.12], color: '#ffae4a', reach: 0.4 },
    { model: 'reef_bits_2', at: [0, 0, 0], color: '#ffae4a', reach: 0.14 },
    { model: 'reef_bits_3', at: [0, 0, 0], color: '#5fe0a4', reach: 0.14 },
  ],
};
