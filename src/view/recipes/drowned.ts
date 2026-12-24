import type { Recipe } from './types.ts';
/** Dead city: towers that lean together over an empty square. The middle stays open; whoever built this did not like to be hemmed in. */
export const recipe: Recipe = {
  tiles: ['drowned'],
  gates: [[0, 0.02], [0.04, -0.02], [-0.05, 0], [0.02, 0.06]],
  scatter: [
    { model: 'drowned_trine', n: [0, 1], size: [0.92, 1.08], clear: 0.42, rim: 1 },
    { model: 'drowned_pair', n: [1, 2], size: [0.9, 1.1], clear: 0.42, rim: 1 },
    { model: 'drowned_shard', n: [3, 5], size: [0.85, 1.15], clear: 0.4, rim: 1, clump: 0.3 },
    { model: 'drowned_low', n: [2, 4], size: [0.85, 1.15], clear: 0.4, rim: 1, clump: 0.3 },
    { model: 'drowned_span', n: [0, 1], size: [0.95, 1.05], clear: 0.42, rim: 1 },
    { model: 'drowned_tram', n: [0, 1], size: [0.95, 1.05], clear: 0.4 },
    { model: 'drowned_idol', n: [0, 1], size: [0.9, 1.15], clear: 0.34 },
    { model: 'drowned_lamp', n: [2, 4], size: [0.9, 1.15], clear: 0.42 },
    { model: 'drowned_litter', n: [2, 4], size: [0.85, 1.1], clear: 0.26 },
  ],
  lights: [
    { model: 'drowned_lamp', at: [0, 0, 0], color: '#ffe08a', reach: 0.2 },
    { model: 'drowned_trine', at: [0, 0.01, 0], color: '#ffe08a', reach: 0.26 },
    { model: 'drowned_tram', at: [0, 0, 0.06], color: '#ffe89a', reach: 0.3 },
    { model: 'drowned_low', at: [0, 0, 0.12], color: '#ffd070', reach: 0.18 },
  ],
};
