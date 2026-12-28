// The Help page tells the keys of a battle only where a battle can be begun, docs/BATTLES.md, "Where the player finds it".
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/audio/sound.ts', () => ({ sound: new Proxy({}, { get: () => () => {} }) }));
afterEach(() => { vi.unstubAllGlobals(); });

async function groups(search: string): Promise<string[]> {
  vi.resetModules(); vi.stubGlobal('location', { search });
  const { KEYS } = await import('../src/ui/menu.tsx');
  return KEYS.map(g => g.name);
}

describe('the keys on the Help page', () => {
  it('say nothing about a battle without ?battle', async () => { expect(await groups('')).not.toContain('In a battle'); });
  it('have the battle with ?battle', async () => { expect(await groups('?battle')).toContain('In a battle'); });
});
