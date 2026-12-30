# Battles on a hex grid

*The user on 2026-12-24: "yes I want xcom-style battles on a hex grid too, add that to the plan". The first battle is built. It is offered only with `?battle` until the owner
has tried it: see "Where the player finds it". Where the code is: "Battles" in `docs/DESIGN.md`. The numbers live in `BAL.battle`. If this file and the code disagree, the code is right.*

The genre is squad tactics in turns. The rules, enemies, maps, names and screens are our own, as everywhere in Carillon: nothing is taken from an existing game.

## What it should feel like

Three or four people you know by name, a place you can see, and one bad choice between a good shot and a safe spot. Five to eight minutes, not half an hour.
Three things make it ours:

- **They break, they do not have to die.** Enemies have *resolve*. At zero they run.
- **Noise counts.** A charge and a pulse raise Echo.
- **The gate is on the map.** It is the way out: whoever reaches it is safe, and carrying a wounded friend there is a real decision.

## What differs from the plan

The plan of 2026-12-24 was larger. This is where the game is not what it said.

| the plan | what is built |
|---|---|
| About 90 to 130 hexagons round the place where the team stands | 91 hexagons round the gate |
| Height helps | No height |
| Cover a direction | Keep watch: all round, at whoever is seen |
| Help somebody up, use a kit | Surgery for somebody on their feet, and carrying whoever is down. The kits of the trip only count in the odds |
| Hold, flank, charge, resonance pulse, patch up, parley, fall back | One for each role, see "What the roles add". Recon slips through instead of flanking. To fall back is to leave through the gate |
| Resolve also falls by fire and a flank; Custodians can be given something to mend | See "Resolve". Only wardens can be fought |
| An enemy who holds the call blade can call more of its own | Nobody is called: the blade breaks |
| Goals differ: hold, get through, get somebody out, silence a machine, reach the gate | One battle: break their resolve, or get away |
| 12 kinds of enemies, each with a way of behaving | Reign wardens |
| `tools/sim.ts` plays the battles for the balance | `tools/battles.ts` does |

## Decided

- **Lead every fight, or choose each time?** Choose each time, with "Auto resolve" (the owner, 2026-12-24).
- **Auto resolve is one click and the result**, worked out by the quick fight, about as good as sensible play, with the chance shown beforehand. It can also be used halfway.
- **A lost battle hits as hard as a lost fight**, no harder.

The last two were proposals in ticket 13. The owner was asked, and said "don't stop and wait for me you continue" (2026-12-27). They can still change them.

# The first battle, in full

One battle, against Reign wardens, on a planet, near the gate. It can be led when a fight with them begins. It is kept in the fight (`Clash.battle`), so it is saved halfway, and the clock stands still.
The numbers were set on 2026-12-28 with `node tools/battles.ts 300`, the computer on both sides, for each of the four dangers: 93 in 100 or more won (talked included), six or
seven turns in the middle, we hit with 44 to 53 in 100 of our shots, their hits 2.2 to 3.5 a battle of which the suit takes 1.4 to 2.1, 0.8 to 1.2 wounds (the quick fight:
0.1 to 0.2), the call blade broken in 10 to 35 of 100. They live in `BAL.battle` and are there to be changed.

**One target is not met:** at danger 2 the call blade is broken in 35 of 100 (the target: 10 to 30; it was 30 before the suit). Wardens who hit slow our people down, so the one
at the blade has more time. A stronger blade (7 for 6) brings danger 2 to 30 and takes danger 3 from 10 to 6, under the target.

## The field

- **91 hexagons**, radius 5, axial coordinates `q, r` with the directions of `DIRS` in `src/core/hex.ts`. The gate stands in the middle and looks towards `+r`. One hexagon is 0.12 wide on a
  planet: then the whole field lies on the piece of land of the gate, and no two neighbours differ more than 0.05 in height (measured on the meadow and the lantern planets).
- A hexagon is **open**, **low** or **tall**. Nobody can stand on a low or a tall one. Low is up to the waist. Tall is higher than a person, and nothing can be seen through it.
- **The gate** is `(-1,0) (0,0) (1,0)`, tall, and `(-2,0) (2,0)`, low. **The way out** is the two hexagons in front of it, `(0,1)` and `(-1,1)`.
- **The call blade** is on `(1,1)` or `(-2,1)`, next to the way out. It counts as low.
- 5 to 7 more tall ones and 13 to 17 low ones, by the seed of the planet. Two tall ones are never neighbours. Nothing stands on the way out, next to it, next to the blade, or where our people begin.
  Every open hexagon can be reached. The same planet always has the same field.
- **Our people begin** at the far side in front of the gate: `(-2,5) (-1,5) (-3,5) (-2,4) (0,4)`. **The wardens begin** behind the gate, `r` of -2 or less, one more than we are.
- No height, and no hiding: everybody is always on the screen. Sight only decides who can shoot at whom.
- **Who makes the map:** the rules, from the seed, without knowing the picture. The picture clears what grows there and puts a rock or a trunk of the right size on each low and tall hexagon.
  So cover in the picture and cover in the rules cannot differ. The field may be shown as in a mirror, so that the blade is on the side where it already stands.

## Seeing, and cover

- **Sight** between two hexagons: the straight line from middle to middle. A tall hexagon on it blocks. Where the line runs along the edge of two hexagons, one free side is enough. It works the same both ways.
- **Cover** of somebody against a shooter: the best of the low (half) and tall (full) hexagons next to them, in a direction less than 45 degrees away from the direction of the shooter.
- **In the open**: no cover against this shooter. That is what going round the side of somebody is for.

## A turn

Everybody has **two actions**. Ours first, in any order the player likes. Then theirs.

| | actions | what |
|---|---|---|
| Move | 1 | up to 4 hexagons (2 while carrying). Through our own people, not through the others, and not to where somebody is |
| Shoot | 1, and it ends the turn of this person | see below |
| Take cover | the rest | 20 harder to hit until their next turn |
| Keep watch | the rest | shoots at the first one who moves in sight, once |

## Shooting

**We shoot** with the check that exists (`oddsWith` in `src/core/checks.ts`): `force`, the shooter in front and the others who can stand as help, as in today's fight, with these lines added. The cap on help and hindrance (`BAL.mostMods`) does not cut them, so that where you stand always counts:

| line | |
|---|---|
| A shot across open ground | -5 |
| Half cover / full cover | -20 / -35 |
| In the open | +10 |
| Farther than 3 | -5 for each hexagon beyond it |
| They keep their heads down | -20 |

Better than hoped: 2 damage. It works: 1. At a price: no damage, but they lose one action in their next turn. Gone wrong: nothing.

**They shoot** with one number: 14, and 2 for each step of danger, with the same lines for cover, the open, distance and heads down; at least 5, at most 85. A hit is one wound (`wound` in
`src/core/people.ts`, so armour may take it), but see "The suit". Within 20 above it: a near miss, 1 Strain, once a battle for each person.

In the open and near, their chance is at least twice what it is behind half cover, and twice what it is with the head down. Behind half cover it is the least there is at every danger.

## The suit

Chosen for the owner on 2026-12-28, who can still change it.

Everybody of ours who begins a battle on their feet has a whole suit. **The first hit in a battle costs no health: the suit takes it**, whoever it is from: a warden, a warden on
watch, our own charge. They are thrown off balance: one action less in their next turn. After that a hit is a wound. The suit is not health: surgery does not mend it, and it does
not outlast the battle. Auto resolve halfway does not know it. The vanguard has no second one. `BAL.battle.suit` says how many hits a suit takes. A battle that was saved
without it goes on as if every suit were used.

On the card a whole ring stands round the health, broken (a dashed line) once the suit has taken its hit. The panel about a hexagon says "Your suit still takes one hit". In the picture a
hit on the suit is sparks, a step back and the sound of iron.

**Resolve.** A warden can take 3. Together they have resolve: what `newClash` gives, and 5 for each of them. It falls by the damage, by 1 more when the target stood in the open, by 1 when somebody goes
down and by 2 when that is their leader. **At nothing they all run.** They do not have to die.

## The call blade and the gate

- One warden, whoever is nearest, goes for the blade. Next to it, an action takes 1 of the 6 that it can take (`BAL.battle.blade`; the quick fight has its own number, and Auto resolve halfway gets the same share of that, rounded up). When it breaks, the gate is no way out in this battle, and it stays broken afterwards.
- Whoever stands on the way out may **leave**, for nothing, as long as the blade is whole. They are safe and out of the battle.
- Somebody who is down can be **picked up** by a neighbour (1 action) and carried. Whoever carries cannot shoot. The last one who can stand cannot leave while somebody is still down on the field.

## What the roles add

| role | |
|---|---|
| Vanguard | **Holds.** Keeps watch for two shots instead of one, and near misses do not get to them |
| Recon | **Slips through.** Moves 6. Nobody who keeps watch shoots at them |
| Engineer | **Charge**, once. 1 action, up to 4 away, over cover: 1 damage to everybody within 1, low and tall there are gone. Echo |
| Signals | **Resonance pulse**, once. 1 action: every warden within 3 loses an action in their next turn, resolve falls by 1. Echo |
| Medic | **Field surgery**, once. 1 action, a neighbour who can stand: mends a wound, with today's check. It works or at a price: 1 health, better than hoped 2 |
| Envoy | **Open a channel.** 1 action, somebody in sight within 5. Today's check. It works: resolve falls by 2, better than hoped by 4. At a price: 1, and a Strain. Gone wrong: a Strain. Whoever is spoken to does not shoot at the envoy in their next turn, nor from the watch they keep after it, unless there is nobody else. A warden who has somebody else in sight cannot step out of their sight to get around this |

A charge needs free hands, like a shot. It never takes the gate or the blade away. A charge or a pulse in a battle is also the one of that fight: Auto resolve cannot use it again.

Echo as today: `BAL.clash.noise`.

## How it ends

| | when | as today |
|---|---|---|
| `won` | their resolve is gone | with spoils |
| `talked` | their resolve is gone by a word | no spoils |
| `fled` | everybody is through the gate, those who are down as well | a quarter of what they carry is left |
| `driven` | twelve turns are over: more of them are coming | half is left, and the blade is broken |
| `lost` | nobody can stand | everything is left, and the blade is broken |

**Auto resolve halfway** knows where everybody is. Whoever is through the gate does not fight, cannot be wounded, is not named in the report, and counts as home.
The chance that is shown is that of the people who are still there. When none of those can stand any more, the battle is `fled` and not `lost`: a quarter of what was
carried is left behind, those who are through go home even when the blade is broken, and those who still lie there have to live through it as after a lost fight.
A blade that broke before is in the report.

**Who has left is safe, also after the battle** (chosen for the owner on 2026-12-27, who can still change it):

- **Won or talked round:** the ground is ours. Whoever had left comes back through the gate, and the trip goes on with everybody.
- **Driven, or Auto resolve that ends badly, with a broken blade:** whoever had left is home. Only the others stand at the shut gate: they mend, wait or are fetched, and only they pay for it
  (Strain, the check, who is down). Whoever is home cannot carry anybody who is down out there. A team that is apart does not go on to another gate.
  A story fight that has a losing branch of its own goes on there. When nobody who can stand is left out there to play it, the usual loss is taken instead.
- **Home at last:** everybody is in the same report, with what the trip brought.

A battle belongs to a `Clash` and ends in it, so spoils, story and reports go on as they are. `clash.resolve` follows the resolve of the battle in proportion, so that Auto resolve can take over at any moment.

## What the screen shows before a choice

All numbers come from the rules (`src/ui/battle-aim.tsx`).

- **A warden who is aimed at:** the chance, every line of the odds, the health and the resolve that a hit takes. The arrows or the wheel go to the next warden.
- **While Shoot is chosen:** each warden who can be hit has their chance above them.
- **A hexagon in reach:** how many wardens can hit there and the highest chance, the cover against each of them, and the best shot from there.
- **A charge:** who it hits, our own people in red, and the cover that it takes away.
- **Where the panel about a warden stands:** right, left, above or below them, else in a corner: where it leaves free the warden, whoever shoots and the line between them. It stays there
  while the camera moves, as long as that holds, or until another place hides less than half as much. A second panel that would hide the shooter or the line is left out. Chances above heads that would lie over one another: the farther one moves up.
- **On a narrow screen:** that panel shows its first line only; **why** opens the rest, and it stays open for the battle. Opened, it is at most 180 px high and scrolls.
- **On a touch screen:** the first touch shows, the second touch does it.

## Keys, and taking back

Every button shows its key. In a battle the keys below do only this. A key that is held down counts once. Only Tab, Escape, the pointer keys and the arrows repeat.

| key | what |
|---|---|
| Tab, Shift+Tab | the next one of ours who can still do something, or the one before |
| 1 to 5 | choose this person |
| Q W E, A S D | move the pointer one hexagon, in the direction as it lies on the screen: W is always away from the player |
| Enter | go there, or shoot |
| F | aim at the best target; again, or the arrows, the next one |
| C, X | take cover, keep watch |
| R | what the role adds |
| G | pick up, or put down |
| L | leave |
| Space | end the turn |
| Z | take back |
| Escape | stop aiming |

**Taking back:** Z takes back a walk, picking up, putting down, taking cover or keeping watch, the last one first, whoever did it.
Every other action ends the way back, and so does a roll of the dice, for example a shot from a watch.
The game is then exactly as it was before that action.
It is not part of a save.

## How they think

For every hexagon within reach of one action a warden works out what it is worth (`BAL.battle.think`):

```
the best chance to hit somebody from there (nothing under `shoot` 5, the least chance there is, or without an action left)
- fear x the sum, over ours who see it, of `seen` 45 and the lines for cover, the open and distance there
- `step` 3 for each hexagon to walk to one with a shot worth taking (`want` 20), when there is none here
```

Go there when it is more than `better` 2 above staying, otherwise shoot the one who is easiest to hit, otherwise keep watch or take cover. When equal: the lower number.

- **A shot worth taking.** Once a turn each warden looks for every open hexagon where their best chance is `want` or better, and counts the steps to the nearest one, over the ground, round ours and round the other wardens. When there
  is no such hexagon, they count to the nearest of ours. When the other wardens close every way, they count through them. When our people,
  standing or down, close every way, they count through everybody, so that they still close in. When our people fill every nearer hexagon, the warden can only wait.
- **Fear wears off.** `fear` is 0.2. It is multiplied by `1 - wear x turns without a shot`, with `wear` 0.25, and never by less than `nerve` 0.4, so that half cover stays worth more than the open. A shot puts it back.
- The one who goes for the blade counts the way to the blade instead, `blade` 5 for each hexagon.

The danger of a fight is the tier of the world. They never look at a die that is still to be rolled. The computer plays our side too, for `tools/battles.ts` and for the balance.

**Our side, played by the computer** (`src/core/battle/player.ts`). Whoever has least health goes first. A hexagon is worth the best shot from there (1.25 times when the warden can
take only 1 more, 12 more when they stand in the open, nothing without an action left), less 0.55 times the chances of the wardens to hit there, and less 2 for each hexagon to the nearest
warden when nobody can be seen. Go when that is more than 3 better, shoot from 20 in 100, otherwise keep watch. A charge is for two wardens or more, a pulse for three, a word when their
resolve is 4 or less. Surgery is for a neighbour with 1 health, and for any wounded neighbour when the best shot from here is under 50 in 100; with no wounded neighbour and no such shot, the medic first walks
to a hexagon that is not exposed beside somebody who is wounded, or, when that is more than one action away, one action nearer to whoever has least health. With no such shot the vanguard keeps watch when a warden who is out of its sight can walk into it with one move. Carry and leave when only one is left standing, or when the call blade can take 1 more and it goes badly.
When more people lie there than those who stand can carry, nobody can go, because the last one does not leave anybody behind. Then whoever carries somebody puts them down and fights on.

## Where the player finds it

Only with the word `battle` in the address of the page (`?battle`) until the owner has tried it. Capitals, `#battle` and a comma or full stop behind it are fine too: links are copied out of sentences. With it: "Lead it yourself", "Auto resolve" or "Tactic by tactic" (the quick fight, round by round) before a fight with wardens
on a planet, and "Try a battle" on the first screen, which starts one at once.

**Try a battle:** open the game with `?battle` in the address and choose "Try a battle" on the first screen (key `b`), then "Lead it yourself" or "Auto resolve". `trialGame` in
`src/ui/trial.ts` makes the game with the rules: ten weeks in the base, then a team of four lands on a meadow planet (every third time on a lantern planet) of a danger 3 world, against wardens. The second and the fourth of the team
are one level further than the others. The battle is meant to be a little on the hard side: `test/trial.test.ts` lets the computer play 100 trials and fails when they become much easier or much harder. After
the report there is "Another one" and "To the first screen". Nothing of it is saved.
`node tools/soak.mjs 60 1 --battle` clicks through battles at random and reports errors and dead ends.

## Left for later

- All kinds of planets. A fight on a planet that is neither meadow nor lantern can be led today, and its cover is that of the meadow: see "The ground of a battle" in `docs/ART.md`.
- Other enemies, each with a way of behaving: Custodians who can be given something to mend.
- Other goals, height, hiding, reinforcements through the gate, covering one direction only, kits that are used on the field.
- Attacks on the base, in the gate chamber and the rooms next to it, with the blast doors, the pulse cannon and the purge system on the map. Then Antiphon, if it exists by then.
- A first battle that explains itself, and sound of its own.
