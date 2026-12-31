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
The base opens after the first mission, and Haverkamp leads a new player to a first room: a Research lab or Crew quarters. In the picture, only what a click
does something with lights up under the pointer (`may` in `src/view/theatre.ts`).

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

When Echo, Mandate or Integrity is first in the top bar, Haverkamp says what it is and what to do about it, and the clock waits. There is one such card
between two missions, or one a week when nobody goes, in that order; the line about what to do next waits until the card is closed. Until then the number
stays lit softly. The stores light up once and get no card. A click or a touch on any number explains it, and after a click its card does not come.
The words are in `src/content/numbers.ts`, for the card, the hint and the help. A veteran hears none of it, and a game saved before this was built is not
told what has been in its bar already.

## Trips and checks

A trip costs Supply for the distance and for each person. **Quiet**, **Standard** and **Bold** go one, two or three encounters deep
and add 1, 4 or 7 Echo; every encounter further in pays more and hurts more, and after each one the team may come home with what it has.

A check is 50, plus 7 for every point the team's score is above what the place asks, plus bonuses, never more than 95 or less than 5.
The leader's skill counts in full, helpers for less and less. The result is one of four: better than hoped (a sixth of the good ones),
it works, at a price (two fifths of the others), it goes wrong. What a failure costs is on the button beforehand. Every failure
since the last success makes the next check easier. People who go down are carried home, and whether they live is rolled there.

Fights last four rounds, six at our own gate: one tactic a round, each person's job opening another one.

## Training

Somebody at home can be put to training in the Training hall: one person at a time, two when it stands next to the Crew quarters. Until they are done they
cannot go on a mission, be sent as an envoy or set up an outpost; they still defend the base. The commands are `train` and `recall`, the rules are
in `src/core/training.ts`, the numbers in `BAL.training`.

On screen: the base lists who trains and offers the choice of who and then what (`src/ui/training.tsx`); the crew card has "Train", the mission planner lists who
is in training with "Call back", whoever trains is seen in the hall (`practice` in `src/view/life-base.ts`), and the news of a finished course leads to the next
choice. What a choice promises is asked of the rules on a copy of the game.

| course | takes | gives |
|---|---|---|
| a skill | 2 weeks | +1 in it, at most to 9 |
| a second trade | 3 weeks | the action of another role in a fight, once a mission or attack, for 1 Strain. Once for each person |
| together | 1 week, both places | their bond grows as after two missions |

- Every course somebody has finished makes their next one a week longer.
- A **teacher** is somebody of level 4 or more who is at the base, ready and not tired. While there is one, a course takes a third less.
- It goes on by itself. A damaged hall stops it until it is repaired. Whoever is called back, wounded, taken away, or loses the hall or the partner,
  breaks off, and what they learned counts the next time they take up the same course. The game says so when a course breaks off by itself.
- The Adviser proposes the hall after somebody of the team has missed a check three times, at a price or gone wrong.
- A second trade counts for the four actions that are chosen (charge, pulse, surgery, open a channel) and for the tactics of a quick fight. What a
  Vanguard or Recon does without choosing on the ground stays with that role. The answer to `train` for one of these two trades says so.

The Crew quarters give four beds, and everybody who is at the base loses strain one faster.

## Battles

A fight with Reign wardens on a planet can also be led on a hex grid round the gate: everybody has two actions a turn, cover and sight count, and at no resolve
the wardens run. It can be settled by "Auto resolve" before it begins or halfway, and it ends in the same outcomes as a quick fight, so spoils, story and
reports go on unchanged. **It is offered only with `?battle` in the address of the page** until the owner has tried it. All rules are in `docs/BATTLES.md`, all
numbers in `BAL.battle`.

It is three commands of `run()`: `lead`, `battle` (one `BattleAct`) and `auto`. The state is `Clash.battle`. `playBattle` returns what happened as a list of
`BattleEvent`, and the picture only shows that list.

| where | what |
|---|---|
| `src/core/battle/battle.ts` | the start, the turns, the commands and the end |
| `field.ts`, `sight.ts` in `src/core/battle` | the 91 hexagons, the scatter of cover, ways; who sees whom, cover |
| `shots.ts`, `ready.ts`, `gate.ts`, `loud.ts`, `words.ts` in `src/core/battle` | shooting and resolve; watch and cover; the call blade, carrying and leaving; charge and pulse; envoy and medic |
| `foes.ts`, `player.ts` in `src/core/battle` | how the wardens think; a sensible player for our side, for the balance |
| `src/core/battle/auto.ts` | Auto resolve |
| `src/view/arena.ts` | the ground: which model stands on a low or tall hexagon, see `docs/ART.md` |
| `grid.ts`, `sides.ts`, `squad.ts`, `battle-view.ts` in `src/view` | marks on the grid, marks under feet, the people, the camera. `toBattle` in `theatre.ts` puts them together |
| `before.tsx`, `battle.tsx`, `battle-aim.tsx` in `src/ui` | the choice before a fight, the buttons and keys, the odds |
| `battle-stage.ts`, `trial.ts` in `src/ui` | shows the events one after the other; "Try a battle" |
| `tools/battles.ts`, `tools/measure.ts` | many battles by the computer, beside the same as quick fights |

## Symbols

`src/core/symbols.ts`, drawn in `src/view/signs.ts`. A gate is a fixed point in space and time. Its address is written with an alphabet of **28 symbols**:
seven shapes (arch, bowl, sail, wave, ring, echo, branch), and each shape plain, with a light, with a bar, or with two lights. A symbol is named that way, for
example "sail with a bar". The number of a symbol gives both: the rest after division by 7 is the shape, the whole part is the mark.

A call is **seven symbols**, in this order:

| | name on the screen | what it says |
|---|---|---|
| 1 | Along | where the system is along the disc of the galaxy (in the Coda: how far past the rim) |
| 2 | Across | where it is across the disc |
| 3 | Height | how far above or below the disc |
| 4 | Light | when it is: how old the light is that we see |
| 5 | Drift | how far the star has moved since that light left |
| 6 | Pace | how its clocks run against ours |
| 7 | us | the sign of the gate that calls |

The first six belong to the destination. They come from its place on the map and its own number (`look`), so they are the same from every gate, and every
planet round one star shares them. No two systems share the first two. The computer has to find these six, and shows them one by one. The seventh is known:
it is the gate we stand at. So the last symbol of an address changes when a team calls from another gate. Two other gates may have the same sign. The
distances, speeds and clock differences that the screens show beside a symbol are there to read: no rule uses them.

Three symbols mean something by themselves and are never used in any other way. All three are arches:

- the **plain arch** is our own gate;
- the **arch with a bar** is the first gate of the Coda;
- the **arch with two lights** is the other galaxy. A call from one galaxy to the other has it as an extra symbol before the last one, so eight in all.

Every symbol has a bell of its own, from the deepest (ours) upwards on a scale of five notes. A call is played as one stroke per symbol, with a longer
pause before the last. So an address can be read, and it can be heard.

## Addresses

`src/core/address.ts`. A gate we can hear but have no address for is a **signal**. Our own gate needs the address. The address computer turns Research into one: 5 one step
from home, 3 more for every step further, 1.6 times as much without readings (a team that has stood on a system next to it). Up to three signals wait
in line; while there is also a project the computer gets a quarter, half or three quarters of the Research that comes in. Whatever lies in store is
worked off on top of that, a point every four seconds. Harmonic Analysis makes addresses a quarter cheaper, the Lattice core a third. A team that
finishes the first mission in a system brings one address home for nothing, and so do some finds, people and treaties. A team that goes on to a signal
next door with a call blade learns that address on the way, without the computer.

An address is never found at the press of a button: the computer works on it every second, and the fog over the signal thins as it does. The time that
is left stands beside the signal. Only a complete address blows the rest of the fog away.

A gate goes **straight** to any address. The map shows that: one arc of light from Earth to every system we have an address for, high over everything in between, and no lines between neighbours. Distance only matters for the price of an address and of a mission.

## From gate to gate

`onward`, `nearby`, `goOn` and `settle` in `src/core/field.ts`, `connects` in `src/core/map.ts`, the screen in `src/ui/onward.tsx`. A team does not have to come home
after one mission. It can stand at the gate there and call the next one.

**When the choice comes.** After the last encounter, or when the player calls them back between two encounters, the team is at the gate if all of this is
true. If not, they go home. A choice in a scene that sends the team home does so at once, without this. Either way home can be shut: see "The call blade".

- It is the second mission of the game or later (`trip.onFrom`). Every gate they go on to counts as a mission too.
- Nobody is down, and they were not driven back.
- The call blade here is whole.
- At least one other gate can be taken now, as a Quiet mission.

**Where they can go.** Every planet in that galaxy that we have an address for and that still has something to find, or something waiting. That includes the
other planets round the same star, under the usual rule for them: a team has been in the system, or the story or a rescue calls. There are no lines
between neighbours. The one limit is the galaxy (`connects`):

| from | reaches |
|---|---|
| any gate of our galaxy | every gate of our galaxy |
| our own gate at Carillon | also the first gate of the Coda |
| the first gate of the Coda | also our own gate, and every gate of the Coda |
| any other gate of the Coda | every gate of the Coda |

**Next door.** The call blade of a gate also knows the signals in the six hexagons round its system (`nearby`), so `go_on` takes a team to the first planet
of one without an address. The address is learned on the way (`learned` in `src/core/address.ts`). Not from Earth, and not while the blade is out.
"Where to?" lists such a gate last, as "Signal 17" with its distance, and tells nothing else about it: no name, danger, chance or symbols.

So our gate cannot send a team to the other systems of the Coda. They go to the first gate, and go on from there. **Home** is not in this list: it is
always on offer to a team that can choose, from every system.

**What happens at each stop**, before the choice (`settle`, once for every stop): new addresses and a new system on the map, Mandate for a new system,
a great gate counted, experience for the team, and one mission less left to find on that planet. An address found here can be used at once.

**What it costs.** Going on uses no gate window of the base. It does cost:

- **Supply**: the distance in hexagons from the gate where they stand (at most 7, and nothing round the same star), one for each person, and the extra of
  the approach (0, 1 or 3). Bonuses can change it. It is paid from what the team carries first, then from the stores at home.
- **Strain**: `strain.trip` + `trip.onStrain`, so 2 for each person, before anything that changes strain. Coming home costs the usual 1 on top. The limit is 5:
  one person on 4 or 5 keeps the whole team from going on.
- **Echo**, as for any activation of that approach.
- **Time**: the situations of all stops are counted, and go by at home when the team is back.

The approach is chosen again at each gate. The kits stay the same. Wounds stay. What the team carries grows with every stop, and it is only theirs when
they are home: if they are driven back or run, part of it is left behind.

## The call blade

`src/core/blade.ts` (`hasBlade`, `kept`, `bladeBack`, `breakBlade`, `mendBlade`), the fight in `src/core/clash.ts`, `waysOut` and `openGate` in
`src/core/field.ts`, the numbers in `BAL.blade`, the screen in `src/ui/blade.tsx`. A call blade is one blade that stands apart from a gate. With it a team
opens the gate from the other side.

**Who has one.** Every gate but ours, the transit gates and the gates of the Coda too.

**What breaks it.** Some enemies go for it (`blade` in `src/content/foes.ts`): Reign wardens, Reign breakers, Marshal Drace, Throne guards, scavengers, glass
wasps, a stormgrazer, power leeches and door sentries. Custodians and hull crabs leave it alone. In a fight with one of those on a planet the blade takes
`hits` (2):

- A setback takes 1 and a failure takes 2, with every tactic but one. Hold the perimeter keeps it safe.
- It breaks outright when the team is driven back or nobody can stand, Hold the perimeter or not.

A battle that is led on the ground has its own rules for the blade, and `battle.blade` in place of `hits`: see "Battles".

No blade is at stake in a fight that belongs to an episode of the story, in a raid, at a gate that one of us looks after, or where the blade is already
broken. A broken blade is whole again after `mend` (3) weeks: a Custodian puts it right. A team can still be sent to a gate with a broken blade, and the
planner says so before it goes. The list of planets and the tag of the system on the star map show the broken blade too.

**The shut gate.** A team that would go home from a broken blade, and has somebody left standing, stays where it is, and cannot go on to another gate either. A
team that has to be carried goes home without this. There are three ways out:

| | open when | what it costs | then |
|---|---|---|---|
| **Mend the blade**: a Craft check (tags `tech`, `lattice`) | once at each stop, and not when the team was driven back | at a price or gone wrong, whoever leads takes 1 Strain | better than hoped or it works: the blade is whole, and the team goes on as after any mission. At a price: they get home, the blade stays broken. Gone wrong: still shut |
| **Have the base open the gate** | a gate window is charged | that window | home |
| **Wait for the reactor** | no gate window is charged | until the next window is ready, at most `waitMost` (180 seconds), and `strain` (1 Strain) for everybody. The time goes by at home when the team is back, and the reactor charges nothing in it | home |

The base and the wait add the Echo of a Quiet activation. Mending adds none. Somebody who is down has a worse chance to live after an attempt to mend or
after a wait, as after a step further in.

**Outposts.** One of us looks after the blade beside the gate of the outpost: the gate planet of that system, not its other planets. It does not break. An
outpost that is set up while the blade is broken does not mend it any sooner.

## The Coda

`src/core/map.ts` (`addCoda`, `codaGate`, `hearCoda`), scenes in `src/content/scenes/coda.ts`. A second, small galaxy of seven systems far beyond the rim, on cells 61 to 67 of `CELLS`, which touch nothing on the map. It hangs over the map as a faint spiral from the first week.
Long-Range Lock (tier 2, about week 17) lets us hear one signal from it. Its address costs 44 Research, the long call, with an eighth symbol. After that it works like any other system, with three differences: no powers live there, so situations that mention them stay at home (`fitsCoda` in `field.ts`);
the Silence never reaches it; and it has eight situations of its own that come up first, starting with "Home, from outside". Outposts there bring in twice as much Supply, and some Research. The Coda throws its own dice from the seed of the game, so it changes nothing about the rest of a map, and saves of version 4 get one when they are loaded (`upgrade` in `game.ts`).

## Planets

`src/core/ground.ts`. The ground is worked out from the planet's seed: open, fertile, high, ancient ruins, an alloy vein, broken, or
taken by something that was there first. Each encounter surveys three hexagons, an outpost the first ring, and
after that one more every week. With an outpost anywhere in the system we can build on every planet of it that somebody has stood
on, one thing at a time, next to the gate or next to what we built before.

Every surveyed hexagon can be chosen, with or without an outpost. It says what the ground is, shows the three best things that could stand
there (`could` in `ground.ts`: the rules of building, without asking about the outpost, the reach, the crew or the money) and has one button
below: start the outpost, see how long it takes, or build.

| | needs | brings in a week |
|---|---|---|
| Hydroponics dome | open or fertile ground | 2 Supply, 1 more on fertile ground |
| Supply depot | open, fertile, ancient ruins | 1 Supply, 4 more beside a dome |
| Sensor array | open, high, old | 1 Research, 2 more on high ground, 1 more beside a landmark |
| Excavation (Harmonic Analysis) | ancient ruins | 2 Research, 1 more beside a sensor array |
| Alloy mine (Reactor Restart) | an alloy vein | 1 Alloy |
| Embassy (First Contact Protocol) | one a planet | 1 Influence, half more beside the gate |
| Damper field (Resonance Damping) | beside the gate, one a planet | Echo fades a tenth faster, 2 Research beside a sensor array |
| Field lab | beside something living, one a planet | findings, see "Life" |

**Places.** An outpost can keep three buildings running on a planet (`BAL.works.places`), one more when 12 hexagons are surveyed and one more at 19
(`morePlaces`): five at most. A saved game with more keeps all of them running, and nothing more can be built there until fewer stand than there
are places. The screen says how many places are taken before anybody runs into it.

**Neighbours.** The first neighbour of a kind counts fully, the second half, a third adds nothing (`near`).

**A real choice.** `bestPlan` in `tools/bot.ts` looks for the best five buildings of a surveyed planet, without asking about money. Over 200 planets
each of the eight kinds has to be in at least 15 of 100 plans and none in more than 70 (`test/works-plans.test.ts`). It values a unit as the ideas do
(`value` in `ground.ts`) and a finding a week as half of 1 Supply. Change a number in `works.ts` and that test says whether it still holds.
The costs do not enter the plan. They hold the income of a campaign where it was (`node tools/sim.ts 40 steady standard`).

Each thing on a planet makes the next one there 2 Supply dearer, and so does the outer ring.

### The first outpost

A choice has to come early enough to matter, so the first outpost of a game costs 8 Supply (`BAL.station.first`); each one after it costs as before,
12 and 3 more for each one we have. After the third mission Haverkamp proposes it, once: for the system the team walked in last, with what could stand
there and why (`advise` in `adviser.ts`, rule 27). She does not while there is no gate window, not enough Supply or nobody free, and the line can be
waved away for good. When it stands she says where to begin, and the first time that the map is free the surface opens with that hexagon lit up
(`firstGround`, and `showGround` in `src/ui/beat.ts`).

### What an outpost becomes

`src/core/purpose.ts`, the numbers in `BAL.purpose`, the names in `src/content/purposes.ts`. When three finished buildings stand in a system, on all its
planets together, the outpost may become one thing, once. It stays that, also when buildings are taken down. The screen is `src/ui/purpose.tsx`: a card
on the desk with the face of somebody there, the four cards with the numbers of this outpost, and a second press before it is final. The star map says
under the name what each outpost has become, and a few things beside its gate show it (`outpost_*` in `tools/art/models/landmarks.ts`). On every screen
the second purpose is a **way house**; in the code it is `haven`, because Haven is the name of a culture.

| | what it gives | what it costs |
|---|---|---|
| Research station | field labs and sensor arrays there bring half as much again | one of the crew lives there: no missions, no defence of the base |
| Way house | a team at a gate can rest and be treated there, and go on | 2 Supply a week |
| Listening post | says a week ahead who comes, when our Echo brings somebody | 1 Echo a week |
| Trading place | 1 Influence a week, and every six weeks a kit or a relic that we cannot make (5 Supply when we have them all) | one power likes it less, 12 points; which one is said before |

- **A second of the same kind gives half, a third nothing.** The order of choosing counts, among those that work. Each one costs in full. For the way house,
  half means half of the wounds and of the Strain. For the listening post, the two together warn eleven days ahead: whole days, because attacks come by night.
  Before the choice, an earlier one that is out of action only for now counts too, and the card says so.
- **The commands** are `purpose`, `settle_in` (somebody else lives at the research station), `call_back` and `to_haven`. `purposeTerms` says what a purpose
  would give and cost at this outpost, before the choice.
- **Who lives there** is in the state `posted`. Called back, or relieved, they are a week on the way. A research station where nobody lives gives nothing.
- **Lost.** While the world is silent, or wardens have stripped the outpost, it gives and costs nothing, and whoever lived there comes home.
- **A way house** is reached from any gate of its galaxy (in the system itself it costs nothing; from another gate, the Supply and Echo of a Quiet mission, and
  no Strain). A team that comes back from a mission stops at the gate when a way house could help it, also when it has nowhere else to go. Once at each stop,
  and it takes the time of one situation. Somebody who is down still goes home.
- **A listening post** turns an attack into a warning (`coming` in the state): the odds are rolled as before, and the attack comes on the first night after the warning time. Tribute that
  is paid in time turns them back. Another fight at our gate during the warning does not call the announced attack off: it still comes.
- **The bots** choose with `purpose` in `tools/sim.ts`, or one kind alone with `research`, `haven`, `listening` or `trade` (at most two of a kind, one
  way house). `none` chooses nothing and prints the same extra lines.

### Calls from the outposts

The texts are in `src/content/calls.ts`, the rules in `src/core/calls.ts`, the numbers in `BAL.calls`. An outpost calls now and then: something happens
there, and the player answers in two choices. A call is a message like the others, with the face of whoever lives there, or else of whoever is on duty.

- **About once in five weeks**, over all outposts together, and never twice running from the same one. It comes late on a Sunday, after the last night on
  which anybody can attack. It does not come while a scene waits, while another call waits, while an attack is announced, or in a week that had an attack.
- **Twelve calls**: two for each purpose, four for any working outpost. A research station calls about itself only when somebody lives there. The outpost that
  called last cannot call. From the calls that fit the other outposts, the game takes one that came the fewest times. Thus a call can come again while a call
  that fits only the last caller has not come yet.
- **What stands there** opens a choice (`['built', ...]`), and so does whoever lives there (`['resident']`, with a role if need be, or the culture of that system).
- **It waits a week.** Then the outpost settles it (`ignored`) and says what it did (`did`). A call from an outpost that goes quiet, or that no longer fits, breaks off.
- **Only a button that begins with "Dangerous:" can wound or kill.** Everything else costs nerves, Supply or Echo at the most. A test holds this.
- Calls have no recordings yet, and do not count against the three messages that may lie on the desk.

## Life

`src/core/life.ts`, `src/content/life.ts`. Every kind of planet has one plant or animal. Two or three of the nineteen hexagons of a planet are its home, one
on a derelict forge or a derelict ship: only what grows on the wreck lives there. The homes come from the planet's seed, as the ground does, but as a layer of
their own, and are never the gate, the landmark or broken ground.

The findings pay for [Life sciences](#life-sciences).

**What shows it.** A surveyed home has the name of what lives there on it and the word *alive*, with its animals (`src/view/life-herd.ts`) and plants (`GROWS` in
`src/view/landing.ts`) gathered on it. Choosing it says how far we understand it and offers a spot for a lab; while a lab is being placed, the hexagons where it
would touch life are lit, with the number. The planner says when something lives on a planet that nobody has studied, Research has a sign for each of the ten
kinds, and the first team that finds life gets one line from Haverkamp, which waits until it has been on screen. The lab turns its glass to what it studies, and its lamp is lit while somebody works.

A **field lab** (one a planet, anything flat) stands next to a home, not on it. It brings findings of that kind of planet: 6 a week beside one home, 10 beside
two, 12 beside three. The lab built first on a kind of planet counts in full and each further one half, so a further lab never adds more than half of what
it would bring on a kind that nobody studies yet. Findings run from 0 to 100 for each of the ten kinds: 25 is *seen*, 60 *understood*, 100 *known*. They grow by the second, like research.

A team on a planet with life brings 3 findings home for each encounter, 5 with a medic. What it carries shrinks with the rest of the haul when it is driven off.

Building on a home is allowed and ends that life for good; taking the building down does not bring it back. `workReply` says so beforehand in
its `note`, and the screen asks twice. `ideas` stays off a home while there is another place, and puts a field lab first where there is life and no lab. A saved game in which something already stands on a home gets that
home moved, when it is opened, to the nearest hexagon that could be a home and has nothing on it (`moved` on the planet). Only when there is none is it lost.

### Life sciences

A fifth branch of research (`src/content/topics.ts`). Each project asks for Research and for findings. A project that findings keep
closed says which ones are missing (`findingsShort` in `src/core/station.ts`). A project that has had Research stays open.

| project | Research | findings on | a friend who shares it | gives |
|---|---|---|---|---|
| Field Biology | 12 | 1 kind seen | | findings come in a quarter faster |
| Tissue Repair | 12 | 1 kind understood | the Longtow | a third less time in bed |
| Stasis Medicine | 24 | 2 kinds understood | the Colloquy | +6 to survive going down |
| Calming Compounds | 24 | 2 kinds understood | | strain eases one faster |
| Cellular Surgery | 40 | 1 kind known, 3 understood | | once a mission, surgery closes one wound more |
| Living Grafts | 40 | 3 kinds understood | the Stillwrights | the Graft gel: one wound closed on the way, once a mission |
| Revival Reflex (tier 4) | 60 | 3 kinds known | | the first time somebody goes down in a mission, they get up with 1 health |

A friend is a power that is friendly or has a defence treaty with us. Research here costs a little less than in the other branches (`BAL.life.study`), because
it has cost outposts and labs already: the findings are the brake, not the price. Whoever goes for life with everything may finish all seven. That is a way to play, and it takes a risk: the way out comes later.
`node tools/sim.ts 400 steady standard` counts what the bots finish; with `first` they put life before everything else. In 400 campaigns each, "silenced" was 2% for the
careful order and 11% for life first. Prices as in the other branches gave 12% to 22%, a third dearer 24% to 36%.

The modifiers of these projects: `findings` and `recovery` are percent, `surgery` and `salve` are wounds closed, `rally` is the health somebody gets up with.
A mission notes who has had Revival Reflex (`rallied`) and whether Cellular Surgery (`aided`) and the Graft gel (`salved`) are used.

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
- Saves have a version. `upgrade` in `game.ts` gives games of version 4 the Coda, and turns the weeks of version 5 into seconds. Anything older is refused. Version 15 brought what an outpost becomes, and added nothing to an old game. Version 16 brought the calls from the outposts: an old game has had none yet.
- `tools/art`: every model is sculpted in code and baked into small packs. `tools/bot.ts` plays whole campaigns with the public commands.

| | |
|---|---|
| `npm run dev` | play it here |
| `npm test` | the rules, and thirty whole campaigns by bots |
| `npm run sim -- 40 all` | the balance, in one table |
| `node tools/battles.ts 300` | the balance of battles: three hundred for each danger, on the ground and as quick fights |
| `node tools/check-content.ts [file]` | read the texts with the real rules |
| `node tools/walk.mjs ...` | the real screens in a browser, step by step, with pictures |
| `node tools/soak.mjs 45 1` | clicks at random through the real screens while the clock runs, and reports errors and dead ends; `--until=12` stops at a week |
| `node tools/soak.mjs 60 1 --battle` | the same through one "Try a battle" after the other |
| `npm run art` | bake the models |
| `npm run build` | the version that goes online, in `dist/` |

### What a sensible player should meet (used to tune)

A steady player on the ordinary setting finishes between weeks 36 and 45 by a way out they chose, after some 45 missions. About one in eight of them loses
somebody, one in four of those who hurry, and half of those who play at random. The base holds two attacks out of three. On the hard setting one steady
campaign in four ends in the silence. Playing at random nearly always does, and still gets an ending.
