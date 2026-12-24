# Carillon: how the game works

*This is the map of the rules as they are. The numbers live in `src/content/balance.ts`, the story in `docs/STORY.md`, the voice in
`docs/WRITING.md`, the look in `docs/ART.md`, time in `docs/CLOCK.md`. If this file and the code disagree, the code is right.*

## In one paragraph

You are the new Director of Carillon, a secret base nine hundred metres under the Atacama desert, where an ancient alien gate has begun to answer. The
reactor needs three minutes to charge it for one opening, and all that time the labs, the builders and the medics work on. You calculate the addresses
of other gates, send small teams through, and make the decisions they radio home about, with the odds on the table and the clock standing still. What
they bring back builds the base, pays for research and makes allies. On the planets you have reached you set up outposts and build. Every activation
can be traced, by an empire that says all gates are its property, until in the third season the network starts to go dark from the rim inwards, and
somebody has to decide who gets to say stop.

An original universe. Nothing here uses names, characters, props or plots from an existing film, series, book or game. Keep it so.

## Three distances

| | what you see | what you do |
|---|---|---|
| **The galaxy** | 61 hexagons, about 48 of them a star system with one to three planets and one great gate; dark space between them | decide where to go, who lives where, what falls silent |
| **A planet** | nineteen hexagons round one gate, on the round back of the planet, fog over what nobody has looked at | build, once there is an outpost by the gate |
| **The landing** | the team by the gate, and whoever they have run into | choose, with odds; fight or talk |

Scroll in to go down, scroll out to go back up. The base under the desert is a fourth place: a cutaway of eighteen rooms.

## The clock

The map, the base and every panel run in real time. Whatever lasts is counted in real seconds, and a week of the calendar is two and a half minutes.
There is no end of the week to wait for: an address, a room or an attack comes at its own moment, and the news at the side says so. The calendar only
decides on which day the story, the powers, the post and new recruits have their turn.

- **Missions, fights, scenes and attacks are turn-based.** The clock stands still for them, so thinking costs nothing. At home a mission takes twenty
  seconds for every situation the team has met, and that time goes by when they are back.
- **When nobody is there**, with the page closed or hidden or after four minutes without a hand on the controls, the calendar and the reactor stop, and
  nothing bad can happen. Research, building and healing go on by the real clock until what was under way is finished, but no longer than the base can
  manage alone: ten minutes to begin with, a second more for every second played, and at most half an hour.
- **Three speeds**: 1, 4 and 12 times. It falls back to the first by itself when something is ready or somebody needs an answer. Space stops it, and so do
  the menu and the help.
- **Everything without dice** can be taken back for forty seconds of the clock, or until the next thing that cannot: building, research, the address
  computer, hiring, treaties, promotions.

**Gate windows** charge. Each sends out a team, an envoy, or somebody to set up an outpost. The reactor needs three minutes for one. The Second control room
and Masked Activation each let one more charge at the same time, so the next is ready after a minute and a half, and later after one minute. It can hold one
more than it charges at once, two to begin with, and then it waits for us.

| | at ordinary speed |
|---|---|
| an address, before there is a lab | 4 minutes for a neighbour of Earth, 7 to 11 for one step further |
| a project of the first tier, before there is a lab | 12 minutes, less with Research in store |
| a room | 2½ to 7½ minutes |
| an outpost | 5 minutes |
| something on a planet | 2½ minutes; an excavation, a mine or an embassy 5 |
| a wound | 5 minutes in bed, half of that with a Medical bay |
| a message on the desk | 1½ minutes when it is urgent, 4 for most of them |

The rest, with the words the screens use for it, is in `docs/CLOCK.md`.

## The numbers a player watches

- **Supply** pays for missions, rooms, outposts and everything built on planets. **Research** (`insight` in the code) goes to work as it comes in, and
  is shared between the current project and the address computer. **Influence** is for people: recruits, envoys, treaties. **Alloy** (`bellmetal`) is
  for the largest rooms and for the end.
- **Mandate** (0 to 100) is the patience of the Council that pays. It brings in Supply and wears away bit by bit: 1 a week in the first
  season, 2 in the second, 3 in the third. At nothing the shaft is sealed: an ending.
- **Echo** (0 to 100) is how far our gate can be traced. Every activation adds to it, and a tenth of it dies away in a week. From 20 up
  there may be an attack, on any night.
- **Integrity** (0 to 100, `wall`) is what is left of the base. Attacks break it. At nothing the base falls: an ending.

## Trips and checks

A trip costs Supply for the distance and for each person. **Quiet**, **Standard** and **Bold** go one, two or three encounters deep
and add 1, 4 or 7 Echo; every encounter further in pays more and hurts more, and after each one the team may come home with what it has.

A check is 50, plus 7 for every point the team's score is above what the place asks, plus bonuses, never more than 95 or less than 5.
The leader's skill counts in full, helpers for less and less. The result is one of four: better than hoped (a sixth of the good ones),
it works, at a price (two fifths of the others), it goes wrong. What a failure costs is on the button beforehand. Every failure
since the last success makes the next check easier. People who go down are carried home, and whether they live is rolled there.

Fights last four rounds, six at our own gate: one tactic a round, each person's job opening another one.

## Addresses

`src/core/address.ts`. A gate we can hear but have no address for is a **signal**. The address computer turns Research into an address: 5 one step
from home, 3 more for every step further, 1.6 times as much without readings (a team that has stood on a system next to it). Up to three signals wait
in line; while there is also a project the computer gets a quarter, half or three quarters of the Research that comes in. Whatever lies in store is
worked off on top of that, a point every four seconds. Harmonic Analysis makes addresses a quarter cheaper, the Lattice core a third. A team that
finishes the first mission in a system brings one address home for nothing, and so do some finds, people and treaties.

An address is never found at the press of a button: the computer works on it every second, and the fog over the signal thins as it does. The time that
is left stands beside the signal. Only a complete address blows the rest of the fog away.

A gate goes **straight** to any address. The map shows that: one arc of light from Earth to every system we have an address for, high over everything in between, and no lines between neighbours. Distance only matters for the price of an address and of a mission.

## The Coda

`src/core/map.ts` (`addCoda`, `codaGate`, `hearCoda`), scenes in `src/content/scenes/coda.ts`. A second, small galaxy of seven systems far beyond the rim, on cells 61 to 67 of `CELLS`, which touch nothing on the map. It hangs over the map as a faint spiral from the first week.
Long-Range Lock (tier 2, about week 17) lets us hear one signal from it. Its address costs 44 Research, the long call, with an eighth symbol. After that it works like any other system, with three differences: no powers live there, so situations that mention them stay at home (`fitsCoda` in `field.ts`);
the Silence never reaches it; and it has eight situations of its own that come up first, starting with "Home, from outside". Outposts there bring in twice as much Supply, and some Research. The Coda throws its own dice from the seed of the game, so it changes nothing about the rest of a map, and saves of version 4 get one when they are loaded (`upgrade` in `game.ts`).

## Planets

`src/core/ground.ts`. The ground is worked out from the planet's seed: open, fertile, high, ancient ruins, an alloy vein, broken, or
taken by something that was there first. Each encounter surveys three hexagons, an outpost the first ring, and
after that one more every week. With an outpost anywhere in the system we can build on every planet of it that somebody has stood
on, one thing at a time, next to the gate or next to what we built before.

| | needs | brings in a week |
|---|---|---|
| Hydroponics dome | open or fertile ground | 1 Supply, 1 more on fertile ground |
| Supply depot | anything flat | 1 Supply for each dome next to it, at most 3 |
| Sensor array | open, high, old | 1 Research, 1 more on high ground, 1 more beside a landmark |
| Excavation (Harmonic Analysis) | ancient ruins | 2 Research, 1 more beside a sensor array |
| Alloy mine (Reactor Restart) | an alloy vein | half an Alloy |
| Embassy (First Contact Protocol) | one a planet | half an Influence, another half beside the gate |
| Damper field (Resonance Damping) | beside the gate, one a planet | Echo fades a tenth faster |

Each thing on a planet makes the next one there 2 Supply dearer, and so does the outer ring.

## Other people

Five **powers** (the Reign, the Longtow, the Colloquy, the Stillwrights, the Unbound) keep a ledger of opinions: every deed is a
line in it with its reason, and it is written on the button before you press it. Opinions open treaties. Eight **small cultures** each
live on one planet, ask for one thing, and give one thing for good.

## The story

Seventeen episodes in three seasons, ten decisions the story remembers, personal scenes for the ten people with names, messages that
arrive at the base. Episodes come when they are due (`from`, `by`, `when`, `after`); some are a place to go to. From season three about
three systems a week fall silent, from the rim inwards; the Silence goes round a great gate that somebody holds.

Four ways out, each with its own demands (`routes` in `src/core/story.ts`) and 120 Supply and 6 Alloy: **Vacant Throne** (hands in
the room and three proofs), **Relay** (great gates in friendly hands), **Citadel** (go in and break it), and **Last Gate**
(shut ours down, properly; free, and the last to be offered). With The New Regnant and three endings nobody chooses that makes eight.

A campaign lasts 36 to 46 weeks, which is 90 to 115 minutes on the clock. Nobody sits through all of them: the time a mission takes goes by in a second
when the team is home, and quiet stretches can be skipped. With everything the clock stands still for, a campaign is about three hours.

## How it is built

- `src/core`: the rules. Plain TypeScript, no browser. The whole game is one JSON object with the state of the dice in it, so a loaded save plays on
  exactly as it would have. Everything the player can do is one `Command` for `run()` in `game.ts`; every refusal is a sentence. The clock is a
  command too: `pass` lets seconds go by and stops when somebody should look, `away` is for the time nobody was there. However the seconds are cut up,
  the same game comes out. `time.ts` has the units, `labour.ts` the work that goes on by itself and how long it will take, `income.ts` what comes in
  and runs down in a week, `week.ts` everything else that happens while the clock runs. All bonuses go through one list (`mods.ts`), so every number
  can explain itself.
- `src/content`: tables and texts. Ids are typed: a scene that mentions something that does not exist will not compile.
- `src/view`: the pictures, in Three.js. Knows nothing about the rules. `src/ui`: the screens, in Preact. `src/ui/stage.ts` ties the two.
  `src/ui/beat.ts` makes the clock run, `clock.tsx` is everything on the screen about time.
- Saves have a version. `upgrade` in `game.ts` gives games of version 4 the Coda, and turns the weeks of version 5 into seconds. Anything older is refused.
- `tools/art`: every model is sculpted in code and baked into small packs. `tools/bot.ts` plays whole campaigns with the public commands.

| | |
|---|---|
| `npm run dev` | play it here |
| `npm test` | the rules, and thirty whole campaigns by bots |
| `npm run sim -- 40 all` | the balance, in one table |
| `node tools/check-content.ts [file]` | read the texts with the real rules |
| `node tools/walk.mjs ...` | the real screens in a browser, step by step, with pictures |
| `node tools/soak.mjs 45 1` | clicks at random through the real screens while the clock runs, and reports errors and dead ends; `--until=12` stops at a week |
| `npm run art` | bake the models |
| `npm run build` | the version that goes online, in `dist/` |

### What a sensible player should meet (used to tune)

A steady player on the ordinary setting finishes between weeks 36 and 45 by a way out they chose, after some 45 missions. About one in eight of them loses
somebody, one in four of those who hurry, and half of those who play at random. The base holds two attacks out of three. On the hard setting one steady
campaign in four ends in the silence. Playing at random nearly always does, and still gets an ending.
