import { describe, expect, it } from 'vitest';
import { ROOMS } from '../src/content/rooms.ts';
import type { RoomDef } from '../src/core/defs.ts';
import { newGame, run } from '../src/core/game.ts';
import { buildReply, roomIds } from '../src/core/station.ts';
import type { GameState, RoomId } from '../src/core/types.ts';

const all = Object.keys(ROOMS) as RoomId[], at = (id: RoomId) => (ROOMS[id] as RoomDef).at;
/** A game in which nothing else stands in the way: everything is known, paid for and empty. */
function rich(): GameState {
  const s = newGame(7, 'standard');
  s.res.supply = 999; s.res.bellmetal = 99; s.rooms = s.rooms.map(() => null); s.queue = [];
  for (const id of all) { const t = (ROOMS[id] as RoomDef).topic; if (t && !s.study.done.includes(t)) s.study.done.push(t); }
  if (!s.study.done.includes('drainage')) s.study.done.push('drainage');
  return s;
}

describe('rooms of the other base', () => {
  const far = all.filter(id => at(id) === 'far');
  it('are refused at Carillon Base, and cost nothing', () => {
    expect(far).toContain('glasshouse');
    for (const id of far) {
      const s = rich(), before = s.res.supply;
      for (let slot = 0; slot < 18; slot++) expect(buildReply(s, slot, id).ok, `${id} in ${slot}`).toBe(false);
      expect(run(s, { do: 'build', slot: 0, room: id }).ok).toBe(false);
      expect(s.res.supply).toBe(before);
      expect(s.rooms.every(r => !r)).toBe(true);
    }
  });
  it('are not in the list that every screen, hint and advice starts from', () => { for (const id of far) expect(roomIds).not.toContain(id); });
  it('leave the others as they were', () => {
    expect(roomIds).toEqual(all.filter(id => !far.includes(id)));
    for (const id of roomIds) expect(buildReply(rich(), 0, id), id).toEqual({ ok: true });
  });
});
