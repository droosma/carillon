// What comes in, and what runs down, in a week. The clock spreads it out over the seconds.
import { BAL } from '../content/balance.ts';
import { landIncome } from './ground.ts';
import { income, sum } from './mods.ts';
import { purposeEcho, purposeLines } from './purpose.ts';
import { here } from './people.ts';
import type { GameState, Res } from './types.ts';

export interface Line { text: string; v: number }
/** Where a week's resources come from, line by line. The top bar shows exactly this list. */
export function incomeLines(s: GameState, res: Res): Line[] {
  const out: Line[] = [];
  if (res === 'supply') {
    out.push({ text: `The Council, at Mandate ${s.mandate}`, v: Math.max(BAL.income.least, Math.floor(s.mandate / BAL.income.perMandate)) });
    const pay = Math.max(0, here(s).length - BAL.income.freeCrew) * BAL.income.wage; if (pay) out.push({ text: 'Upkeep for a larger crew', v: -pay });
  }
  if (res === 'insight') out.push({ text: 'Our own analysts', v: BAL.income.insight });
  if (res === 'influence') out.push({ text: 'Word of Carillon spreads', v: BAL.income.influence });
  const posts = s.worlds.reduce((n, w) => n + (w.station === 1 && !w.silent ? w.yield[res] ?? 0 : 0), 0), land = s.worlds.reduce((n, w) => n + landIncome(w, res), 0), more = income(s, res);
  if (posts) out.push({ text: 'Outposts', v: posts });
  if (land) out.push({ text: 'What we built on other planets', v: land });
  if (more) out.push({ text: 'Rooms, friends and treaties', v: more });
  out.push(...purposeLines(s, res));
  return out.filter(l => l.v);
}
export const incomeOf = (s: GameState, res: Res): number => incomeLines(s, res).reduce((n, l) => n + l.v, 0);

/** Nothing in store and more going out than coming in: emergency rations. */
export const broke = (s: GameState): boolean => s.res.supply <= 0 && incomeOf(s, 'supply') < 0;
/** How much of the Echo dies away in a week, before rounding: a part of what is left, so loud weeks are forgotten and loud months are not. */
export const echoFade = (s: GameState): number => (s.echo <= 0 ? 0 : -Math.max(1, (s.echo * (BAL.echo.fade + sum(s, 'hush_sound'))) / 100));
/** The same as a whole number, for the screen. */
export const echoWeek = (s: GameState): number => echoFade(s) + purposeEcho(s);
export const echoDrift = (s: GameState): number => { const v = Math.round(echoWeek(s)); return v === 0 ? 0 : v; };
/** What a week does to the patience of the Council. */
export const mandateDrift = (s: GameState): number => -BAL.mandate.drift[s.season - 1] + sum(s, 'drift') - (broke(s) ? BAL.mandate.broke : 0);
/** Windows the reactor charges at the same time. */
export const windowsFor = (s: GameState): number => Math.max(0, Math.min(BAL.openings.most, BAL.openings.first + sum(s, 'openings')));
/** Seconds for one window to charge. */
export const chargeTime = (s: GameState): number => { const n = windowsFor(s); return n ? BAL.openings.charge / n : Infinity; };
/** Seconds until the next window is ready. Infinity when none is coming. */
export const nextWindow = (s: GameState): number => (s.openings >= windowsMost(s) ? Infinity : (s.drain ?? 0) + (1 - s.charge) * chargeTime(s));
/** Windows it can hold ready. Charging stops when they are all there. */
export const windowsMost = (s: GameState): number => { const n = windowsFor(s); return n ? n + BAL.openings.spare : 0; };
