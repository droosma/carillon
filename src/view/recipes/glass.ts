import type { Recipe } from './types.ts';
/** Glass desert: the large pieces stand along the rim, where they make a skyline; the middle belongs to whoever comes out of the gate. */
export const recipe: Recipe = {
  tiles: ['glass'],
  gates: [[0, 0.02], [0.05, -0.06], [-0.06, 0.04]],
  scatter: [
    { model: 'glass_splash', n: [1, 2], size: [0.9, 1.2], clear: 0.46, rim: 1, sink: 0.008 },
    { model: 'glass_tube', n: [1, 3], size: [0.85, 1.15], clump: 0.3, clear: 0.42, rim: 1, sink: 0.006 },
    { model: 'glass_slab', n: [3, 5], size: [0.75, 1.25], clump: 0.4, clear: 0.4, rim: 1, sink: 0.008 },
    { model: 'glass_relic', n: [0.8, 0.8], size: [1, 1.15], clear: 0.46, rim: 1, sink: 0.004 },
    { model: 'glass_bubble', n: [1, 3], size: [0.7, 1.05], clump: 0.3, clear: 0.34, sink: 0.006 },
    { model: 'glass_ember', n: [0.9, 0.9], size: [0.85, 1.1], clear: 0.3 },
    { model: 'glass_shard', n: [4, 7], size: [0.7, 1.3], clump: 0.3, clear: 0.26, sink: 0.004 },
  ],
  lights: [{ model: 'glass_ember', at: [0, 0.02, 0], color: '#ff8f4a', reach: 0.42 }],
};
