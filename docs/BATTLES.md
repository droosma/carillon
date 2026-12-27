# Battles on a hex grid (plan, nothing built yet)

*The user on 2026-12-24: "yes I want xcom-style battles on a hex grid too, add that to the plan". What follows is a proposal; they have not seen the details.*

The genre is squad tactics in turns. The rules, enemies, maps, names and screens are our own, as everywhere in Carillon: nothing is taken from an existing game.

## What it should feel like

Three or four people you know by name, a place you can see, and one bad choice between a good shot and a safe spot. Five to eight minutes, not half an hour.
Three things make it ours:

- **They break, they do not have to die.** Enemies have *resolve*, as now. Fire, a flank, a fallen leader or a good word costs them resolve; at zero they run or give up.
  Wardens are frightened people, and Custodians can be given something to mend.
- **Noise counts.** Loud weapons and charges raise Echo. A quiet fight is slower and safer for the base.
- **The gate is on the map.** It is the way out: whoever reaches it is safe, and carrying a wounded friend there is a real decision.

## Rules

- **Map:** about 90 to 130 small hexagons round the place where the team stands, on the landscape that is already there. Rocks, wrecks and walls give half or full cover
  towards the sides they stand on; height helps; what you cannot see you cannot hit.
- **A turn:** everybody has two actions: move, shoot, take cover, cover a direction (shoot at the first who moves there), help somebody up, use a kit, talk, carry. Then they move.
- **The call blade** stands on the map near the gate, where the enemy goes for it, and has to be held. An enemy who holds it can call more of its own. Today's
  numbers are the start (`BAL.blade`, "The call blade" in `docs/DESIGN.md`): it takes 2, a broken one is whole again after 3 weeks, and until then the gate is
  no way out by itself.
- **Odds** come from the check system that exists (skills, perks, kits, research, wounds, strain), with cover, distance, height and flank added, and are shown line by line as now.
- **What each role adds:** the present tactics become abilities: hold, flank, charge, resonance pulse, patch up, parley, fall back.
- **Goals differ:** hold for some rounds, get through, get somebody out, silence a machine, reach the gate. Not always "beat everybody".
- **Wounds, strain and death** stay as they are. The clock stands still. A battle can be saved halfway.
- **Attacks on the base** use the gate chamber and the rooms next to it; blast doors, pulse cannon and purge system become things on the map.

## How it fits in the code

- New `src/core/battle.ts`: plain state, commands, no drawing. It ends in the same outcomes as `Clash` (`won`, `talked`, `fled`, `driven`, `lost`), so spoils, story scenes and
  reports go on working unchanged. **Decided by the user (2026-12-24): there is an "Auto resolve".** Before every battle the player chooses: lead it on the grid, or auto resolve.
- 12 kinds of enemies, each with a way of behaving. The computer plays both sides in `tools/sim.ts`, for balance.
- Picture: `landing.ts`, `company.ts`, `deeds.ts` and `siege` already have the ground, the people, the enemies and their movements. New: a grid, cover that matches the
  scenery exactly, aiming, a camera that follows. The path-finder must be repaired first: it has a ticket in the issues.

## Order of work

1. Rules with tests, and battles played by the computer on plain maps.
2. **One battle on one planet, playable in the browser. The user tries it here, before anything else is made.**
3. All kinds of planets and enemies, then attacks on the base, then Antiphon if it exists by then.
4. A first battle that explains itself, sound, balance (the team wins about nine fights in ten today), phone and keyboard.

## For the user to decide

- ~~Lead every fight, or choose each time?~~ **Answered: choose each time, with "Auto resolve".**
- What auto resolve looks like: today's quick fight with its choice of tactics, or one click and the result? *Not discussed. The user's word suggests one click;
  the quick fight could stay as the way it is worked out.* It should be about as good as sensible play, so that nobody is punished for using it, and show the odds beforehand.
- How hard may a lost battle hit? *Proposal: as now.*
