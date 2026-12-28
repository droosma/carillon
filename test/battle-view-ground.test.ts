// The first look at a battle on the ground that people know: a file of its own, because Vitest runs only files side by side.
import { describe, expect, it } from 'vitest';
import { battleOnPlanets, clearOfCover, inSight, MEADOW_CLEAR, SEEDS } from './battle-view-kinds.ts';

battleOnPlanets('meadow', 'lantern');

describe('the meadow, which the other kinds are compared with', () => {
  it('still has as much of its open hexagons clear of cover as they are held to', () => {
    expect(clearOfCover(SEEDS.map(seed => inSight('meadow', seed)))).toBe(MEADOW_CLEAR);
  });
});
