import type { PurposeId } from '../core/ids.ts';

export const PURPOSES: Record<PurposeId, { name: string; gives: string; takes: string }> = {
  research: { name: 'Research station', gives: 'Field labs and sensor arrays there bring more', takes: 'One of the crew lives there, and goes on no missions' },
  haven: { name: 'Way house', gives: 'A team at a gate can go there, rest, be treated, and go on without coming home', takes: 'Supply every week' },
  listening: { name: 'Listening post', gives: 'Hears days ahead when our Echo brings somebody to our gate', takes: 'Echo every week' },
  trade: { name: 'Trading place', gives: 'Influence, and now and then a kit or a relic we cannot make', takes: 'One power likes us less' },
};
