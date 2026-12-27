# The clock

*How time works since 24 December 2026. The rules are in `src/core/time.ts`, `labour.ts`, `income.ts` and `week.ts`; the running clock on the
screen is `src/ui/beat.ts` and `src/ui/clock.tsx`.*

## In one paragraph

The game runs in real time. Everything that lasts is counted in **real seconds**; a week of the calendar is two and a half minutes (`WEEK` = 150).
Research, addresses, building, healing and the reactor that charges the gate move every second, and so do income, Echo, Mandate and the Silence.
There is no "end of the week" any more, no "tonight", and no morning report: everything happens at its own moment and appears in the news at the side.

## What stops it

| | the world (dangers, calendar, income, the reactor) | the work (research, building, healing) |
|---|---|---|
| on the map, in the base and in every panel | runs | runs |
| paused with Space, in the menu or the help | stands still | stands still |
| a mission, a fight, a scene, an attack | stands still: these are turn-based, think as long as you like | stands still |
| a mission plan, once the player has changed it (who goes, how deep, a kit), if the setting to wait is on | stands still until the gate opens or the plan is closed; choosing another system or planet starts a new plan, and looking does not stop it | stands still |
| the team is home again | catches up: 20 seconds for every situation they met | the same |
| page closed or hidden, or nobody at the controls for four minutes | stands still, and the gate does not charge | **goes on, by the real clock**, until what was under way is finished; not during an attack |

So nothing bad ever happens while the player is away, and thinking never costs anything.

The base can only **work ahead alone** for as long as somebody has worked with it (`alone` in the state): ten minutes to begin with, half a second for every
second played, at most half an hour. Without that limit, closing the page again and again would be the best way to play.

## Speeds

1, 4 and 12 times. "Skip ahead" (E) is the fastest one; the clock falls back to ordinary speed by itself when something is finished or somebody
needs an answer (`call` in the news).

## Words and units on the screen

- A countdown that runs: `clock(seconds)` gives `4:05`. In a sentence: `span(seconds)` gives `5 minutes`, `2 min 30 s`, `40 seconds`.
- Amounts stay "a week" (`+6 Research a week`): the calendar still exists.
- Never write "tonight", "next week", "this week" (for something the player waits for), "end the week", "morning report", or a number of weeks as a
  waiting time. Story texts may speak about nights and weeks as people do, as long as they do not contradict a countdown.
- The gate has **windows** that charge: 3 minutes for one, shared by up to three at once, and one more than that can wait ready.
- Research points are fractions inside the rules. On the screen always whole: `Math.floor`.

## For content writers

Content still speaks of weeks (`weeks: 2`, `['lasting', 'truce', 4]`, `lasts: 2`): the rules turn them into seconds. A card without `lasts` waits 90 seconds.
