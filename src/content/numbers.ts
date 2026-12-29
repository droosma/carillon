// The numbers of the top bar: what each one is and what one can do about it. The card, the click, the hint and the help say the same words.
import { BAL } from './balance.ts';

export type NumberId = 'echo' | 'mandate' | 'wall' | 'supply' | 'insight' | 'influence' | 'bellmetal';
/** From this much Echo on, this can happen. */
export const EARS = [[BAL.raid.from, 'Reign patrols may find our gate'], [45, 'the Reign sends somebody to look at us'], [70, 'they come in force']] as const;
/** In the order in which they are introduced when several are new at once. `text`: two sentences. `more`: the thresholds. */
export const NUMBERS: Record<NumberId, { name: string; icon: string; text: string; more?: string }> = {
  echo: { name: 'Echo', icon: 'echo', text: `Echo is how far others can hear our gate, and from ${BAL.raid.from} on somebody may come and look. Open it less, or send quiet teams, and it dies away.`, more: `About ${BAL.echo.fade}% of what is left dies away every week, a little at a time.` },
  mandate: { name: 'Mandate', icon: 'mandate', text: 'Mandate is the patience of the eleven governments that pay for this, and at nothing they close the shaft. Reach new systems and answer the big questions, and it rises.', more: `Every ${BAL.income.perMandate} points bring 1 Supply a week. It runs down by itself, a little at a time, and holding the base helps too.` },
  wall: { name: 'Integrity', icon: 'wall', text: 'Integrity is what is left of the base, and attacks take from it until at nothing it falls. Keep it up with repairs, ordered from the base screen.', more: 'The purge system breaks it too.' },
  supply: { name: 'Supply', icon: 'supply', text: 'Supply is food, fuel and spare parts, and no team leaves without it. Bring it home from missions, and spend it with care.', more: 'Missions, rooms, outposts, repairs and everything we build on a planet are paid in Supply.' },
  insight: { name: 'Research', icon: 'insight', text: 'Research is what we have found out, and it feeds our projects and gate addresses. Choose a project, and send teams where there is something to learn.', more: 'It goes by itself into the address computer and the current project.' },
  influence: { name: 'Influence', icon: 'influence', text: 'Influence is what others would do for us, when we ask for recruits, envoys or treaties. Treat people well out there, and it grows.' },
  bellmetal: { name: 'Alloy', icon: 'bellmetal', text: 'Alloy is the dark metal that gates are made of, needed for the largest rooms and for the end of all this. It is rare, so look for it at forges and great gates.' },
};
export const numberIds = Object.keys(NUMBERS) as NumberId[];
