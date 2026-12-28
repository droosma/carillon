// Every kind of planet is in one of the files that ask a few kinds what a battle on them has to pass.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BIOMES } from '../src/content/biomes.ts';

describe('the files of the kinds of planets', () => {
  it.each([['arena', 'fieldOnPlanets'], ['battle-view', 'battleOnPlanets']])('have every kind once in test/%s-*.test.ts', (start, ask) => {
    const files = readdirSync('test').filter(f => f.startsWith(`${start}-`) && f.endsWith('.test.ts'));
    const asked = files.flatMap(f => [...readFileSync(`test/${f}`, 'utf8').matchAll(new RegExp(`^${ask}\\((.*)\\);`, 'gm'))].flatMap(m => [...m[1].matchAll(/'(\w+)'/g)].map(k => k[1])));
    expect(asked.sort()).toEqual(Object.keys(BIOMES).sort());
  });
});
