import { beforeEach, describe, expect, it } from 'vitest';
import type { VNode } from 'preact';
import { Clock, Openings } from '../src/ui/clock.tsx';
import { Top } from '../src/ui/map.tsx';
import { begin, game, ui } from '../src/ui/session.ts';

type Node = VNode<Record<string, unknown>>;
const bar = (): Node[] => [(Top({ s: game() }) as Node).props.children].flat(2).filter(Boolean) as Node[];
const at = (type: unknown): number => bar().findIndex(n => n.type === type);

beforeEach(() => { begin('standard', false, 11); ui.stage = 'game'; });

describe('the gate windows', () => {
  it('stand in the bar, on the line of the clock and before the stores', () => { expect(at(Openings)).toBe(at(Clock) + 1); expect(bar()[at(Openings) + 1].props.class).toBe('stores'); });
  it('are not there while a screen of the base is open', () => { ui.panel = 'crew'; expect(at(Openings)).toBe(-1); });
  it('are not there on a planet', () => { ui.land = { world: 0, planet: 0, at: 0 }; expect(at(Openings)).toBe(-1); });
});
