import type { Recipe } from './types.ts';
/** Salt terraces: an evaporation works without end. The machines stand along the rim, and leave the swept floor round the gate alone. */
export const recipe: Recipe = {
  tiles: ['salt'],
  gates: [[0, 0]],
  scatter: [
    { model: 'salt_tower', n: [1, 2], size: [0.85, 1.12], clear: 0.44, rim: 1 },
    { model: 'salt_arch', n: [0, 1], size: [0.9, 1.1], clear: 0.42, rim: 1 },
    { model: 'salt_pipe', n: [1, 2], size: [0.9, 1.05], clear: 0.42, rim: 1 },
    { model: 'salt_fin', n: [1, 2], size: [0.9, 1.1], clear: 0.38 },
    { model: 'salt_valve', n: [1, 2], size: [0.9, 1.1], clear: 0.3 },
    { model: 'salt_crystal', n: [2, 4], size: [0.65, 1.15], clump: 0.5, clear: 0.32 },
    { model: 'salt_plate', n: [2, 4], size: [0.7, 1.15], clear: 0.28 },
    { model: 'salt_rose', n: [2, 5], size: [0.75, 1.2], clump: 0.6, clear: 0.26 },
  ],
  lights: [
    { model: 'salt_tower', at: [0.01, 0.02, 0.1], color: '#ffb072', reach: 0.42 },
    { model: 'salt_arch', at: [-0.03, 0.02, 0.02], color: '#ffb884', reach: 0.34 },
    { model: 'salt_valve_1', at: [0, 0.01, 0.07], color: '#ffb884', reach: 0.16 },
  ],
};
