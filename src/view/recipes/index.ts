// All biome recipes. Files that do not exist yet fall back to the meadow, so the map always draws.
import type { BiomeId } from '../../core/ids.ts';
import type { Recipe } from './types.ts';
const found = import.meta.glob<{ recipe: Recipe }>('./*.ts', { eager: true });
export const recipeFor = (b: BiomeId): Recipe => (found[`./${b}.ts`] ?? found['./meadow.ts']).recipe;
