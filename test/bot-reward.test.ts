import { describe, expect, it } from 'vitest';
import { RES_NAME } from '../src/core/fx.ts';
import { reward } from '../tools/bot.ts';

describe('what the bot sees in the words of a button', () => {
  it.each(Object.values(RES_NAME))('counts %s that is paid and that is taken', name => {
    expect(reward(`+2 ${name}`)).toBeGreaterThan(0);
    expect(reward(`\u22122 ${name}`)).toBeLessThan(0);
  });
});
