import type { LastingDef } from '../core/defs.ts';
import type { LastingId } from '../core/ids.ts';

/** Conditions that last a while. Shown as small tags, with the time left. */
export const LASTING: Record<LastingId, LastingDef> = {
  squeezed: { name: 'Pressure from above', text: 'the Council wants returns: Mandate falls 1 faster every week', good: false, mods: [{ on: 'drift', v: -1 }] },
  truce: { name: 'Claim under review', text: 'no attacks until the Reign has decided what we are', good: true, mods: [{ on: 'raid_odds', v: -100 }] },
  no_orders: { name: 'No signature', text: 'the Reign cannot issue an order: no attacks', good: true, mods: [{ on: 'raid_odds', v: -100 }] },
  lodger: { name: 'A courier under our protection', text: 'Tavik eats for three: \u22121 Supply a week', good: false, mods: [{ on: 'income', res: 'supply', v: -1 }] },
  promise: { name: 'A promise of quiet', text: 'we gave the Stillwrights our word: Echo may not rise above what it was then', good: true, mods: [], after: [['choice', 'quiet', 'kept'], ['opinion', 'stillwright', 10, 'You kept your word']] },
  instalments: { name: 'Tribute in instalments', text: '\u22122 Supply a week to the Reign', good: false, mods: [{ on: 'income', res: 'supply', v: -2 }] },
  guests: { name: 'Two hundred and twelve refugees', text: '\u22122 Supply a week', good: false, mods: [{ on: 'income', res: 'supply', v: -2 }] },
  trade_frozen: { name: 'Trade lanes closed', text: 'trade pacts pay nothing', good: false, mods: [] },
  gate_resting: { name: 'Gate shut down', text: 'no gate windows', good: false, mods: [{ on: 'openings', v: -9 }] },
  long_day: { name: 'Reactor surge', text: 'gate windows charge faster, and one more can wait ready', good: true, mods: [{ on: 'openings', v: 1 }] },
  ringing_less: { name: 'Every gate held back', text: 'the Silence moves about a third slower', good: true, mods: [{ on: 'hush', v: 0.35 }] },
  borrowed_masons: { name: 'Repair crews from outside', text: 'the base regains 4 Integrity a week', good: true, mods: [{ on: 'mend', v: 4 }] },
  good_press: { name: 'Good news upstairs', text: 'Mandate falls 1 less every week', good: true, mods: [{ on: 'drift', v: 1 }] },
  bad_sleep: { name: 'Everybody has the same dream', text: 'strain eases one slower every week', good: false, mods: [{ on: 'rest', v: -1 }] },
  on_the_case: { name: 'Wardens on our trail', text: 'attacks are 40% likelier', good: false, mods: [{ on: 'raid_odds', v: 40 }] },
  tailwind: { name: 'Clear signal', text: 'missions cost 40% less Supply', good: true, mods: [{ on: 'cost', what: 'trip', v: -40 }] },
};
