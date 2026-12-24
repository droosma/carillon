import type { Recipe } from './types.ts';
/**
 * Ice world. Large pieces stand along the rim and leave the middle open. Half a thing (0.8) means: on the hexagon of the gate, and hardly
 * anywhere else, because there is only one lamp that still works.
 */
export const recipe: Recipe = {
  tiles: ['rime'],
  gates: [[0, 0.02], [0.06, 0.04], [-0.06, 0.04]],
  scatter: [
    { model: 'rime_beacon', n: [0.8, 0.8], size: [1, 1.1], clear: 0.44, rim: 1, sink: 0.004 },
    { model: 'rime_wall', n: [0.9, 1], size: [0.95, 1.15], clear: 0.46, rim: 1, sink: 0.006 },
    { model: 'rime_pipes', n: [0.8, 1.8], size: [0.85, 1.15], clear: 0.46, rim: 1, sink: 0.008 },
    { model: 'rime_cave', n: [0.4, 0.9], size: [1, 1.2], clear: 0.5, rim: 1, sink: 0.006 },
    { model: 'rime_geyser', n: [0.3, 1.1], size: [0.85, 1.1], clear: 0.44, rim: 1, sink: 0.004 },
    { model: 'rime_machine', n: [0.4, 0.9], size: [0.9, 1.05], clear: 0.42, rim: 1, sink: 0.004 },
    { model: 'rime_slab', n: [2, 4], size: [0.75, 1.2], clump: 0.45, clear: 0.38, rim: 1, sink: 0.01 },
    { model: 'rime_frost', n: [2, 4], size: [0.7, 1.2], clump: 0.5, clear: 0.3, sink: 0.004 },
    { model: 'rime_block', n: [4, 7], size: [0.7, 1.3], clump: 0.3, clear: 0.26, sink: 0.004 },
  ],
  lights: [
    { model: 'rime_beacon', at: [0, 0.03, 0], color: '#ffa63f', reach: 0.5 },
    { model: 'rime_cave', at: [-0.05, 0.01, 0.1], color: '#3f9fd8', reach: 0.34 },
  ],
};
