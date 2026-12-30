# Making art for Carillon

Everything visible is sculpted in code (`tools/art`), baked to small binary files, and drawn with one shared material.
This guide is the contract: follow it and your models will match the rest.

## The look: science fiction, realistic but cartoony

Think of a very good hand-painted miniature set for a science fiction wargame, photographed in low light: chunky, rounded, exaggerated shapes, real materials, small bright lights. Deep space, strange planets, a secret base, old machines
that still have power. Never cosy, never rural: no cottages, barns, brick chimneys, thatch, bicycles, raincoats, kettles.

- **Strong silhouette first.** It must read at 50 pixels. One big shape, one medium, a few small. Nothing thinner than 0.008 on a tile, or 0.02 on a person.
- **Real materials**, slightly muted colours, small saturated accents. No pure black, no pure white.
- **Light tells the story.** `paint(shape, 'plaster', '#ffa94f', { lamp: 1, vary: 0 })` is a lamp that comes on at dusk: windows, work lights. `{ glow: 0.6 }` is always on: gate lines, screens, engines, warning lights. A few small lights are better than one large one.
- **Wear.** Things are scratched, patched, dusty, used. Somebody works here, or did once.
- **No water anywhere** except the sheet inside a gate. Ice is fine. **No text, letters or logos** on models.
- **Original.** Do not copy or imitate designs, characters, creatures, props, vehicles, architecture or costumes from any film, series, game or book. If something starts to look like something famous, change its shape and its colours until it does not.

### Who builds what: seven design languages

| | shapes | materials and colours | light |
|---|---|---|---|
| **Carillon** (ours) | rounded pressure modules, thick frames, folding legs, hatches, exposed cables, dishes, crates; practical, bolted together | off-white composite (`plaster` #d9dbd6), dark grey frames (`hull` #3b434b), signal orange accents (#e0762f) | cool white work light, small amber windows |
| **The Unsigned** (gates, forges, vaults, Custodians) | great wheels of seven curved blades, half sunk in the ground, long flowing curves, no corners, no seams, burned patches where a name was | near-black alloy with a green and copper sheen (`bronze` #3f4a47 to #6b5a48) | thin turquoise lines (#5fe0d2, glow) that follow the curves |
| **The Reign** | tall, narrow, strictly symmetrical; stacked bands, broken hoops, blade fins; many identical slits | bone-white ceramic (`plaster` #cfc6b8), oxblood red (#7c2323), grey | hard red points and slits |
| **The Longtow** | fat hulls, patched plates, winches, towing eyes, cargo bales | ochre and teal paint over steel (`hull`, `rust`) | round warm portholes |
| **The Colloquy** | rising spirals, open ribs, thin masts, small things hovering near by | pale blue-grey and ivory | fine blue threads of light |
| **The Stillwrights** | soft matte masses without one hard edge, baffles, cushions the size of cars | warm greys, muted lavender (`cloth`) | none, or very dim violet |
| **The Unbound** | things built inside other things: containers, cut hull panels, nets, ladders, awnings of foil | every colour, none of it matching | strings of mixed little lamps |

## Whose somebody is, in a battle

Everybody on the field has a thin mark under their feet: ours a closed teal ring, a warden a red ring broken into three arcs, their leader the same with one more arc inside. The shape says it as well as the colour. It is softer than the marks of the grid (`src/view/sides.ts`).

## The ground of a battle

The rules say which of the 91 hexagons are open, low or tall (`src/core/battle/field.ts`). `src/view/arena.ts` turns a planet into that ground: it takes away what
grows on the field and what hangs low over it, and puts one thing in the middle of every low and tall hexagon. The gate and the call blade fill their own.
The ground under the field is levelled (`src/view/level.ts`): no step of more than 0.03 between hexagons and at most 0.006 of detail, so that the grid and everybody can be seen. Nothing is baked again.

| | what it means | height above the ground | width |
|---|---|---|---|
| low | half cover, up to the waist | 0.05 to 0.07 | 0.1 to 0.13 |
| tall | full cover, nothing is seen through it | 0.15 to 0.24 | at most 0.14 |

| kind of planet | low | tall |
|---|---|---|
| meadow | `rock_1`, `rock_2`, `rock_3`, `meadow_crag_2` | `meadow_snag_1`, `meadow_tier_2` |
| lantern | `lantern_stone_1`, `lantern_stone_2` | `lantern_spire_2`; `lantern_husk_2` with a smaller `lantern_spire_2` in it |
| rime, ice | `rime_slab_1`, `rime_slab_2` | `rime_slab_3`, `rime_pipes_1` |
| salt | `salt_fin_1`, `salt_valve_2` | `salt_crystal_1`, `salt_crystal_3` |
| drowned lands | `drowned_low_1`, `drowned_low_2`, sunk into the paving | `drowned_shard_1`, `drowned_shard_2` |
| reef | `reef_stump_1`, `reef_stump_2`: they have lamps, but no bone without one is closed enough | three ribs that stand close together as one thing: `reef_rib_2`, or two of them with `reef_rib_3` |
| glass desert | `glass_splash_1`, `glass_splash_2` | `glass_tube_1`, `glass_tube_2` |
| storm plains | `storm_mesa_2`; `storm_mesa_1` sunk to a stump | a smaller `storm_mesa_3` or `storm_mesa_1` standing on a larger one |
| works | `works_conduit_2`, `works_slag_1` | two `works_rib_3`, or two of them with a `works_rib_2`: the closed flues have lamps |
| hulks | `hulk_fold_1`, `hulk_fold_2` | `hulk_rib_1`; two `hulk_rib_2` back to back |

Nothing with a lamp of its own in the recipe of its planet, where another model will do: at night it draws the eye away from the people.

Cover has to be believed at a glance: from the side it is closed. On the mean of eight sides, a tall thing hides at least half of a person who stands right behind it,
and a low thing at least a quarter. When no single model does that, two to four pieces close together make one thing (the tall things of the reef, one of the lantern
forest). A charge clears them together.

One hexagon is `WIDE` (0.12) from side to side. A model may stick out at most 0.02 over its edge.

**Another kind of planet.** Every kind has a row above, and the types say so: a new biome does not compile without its cover.

1. In `src/view/arena.ts`, give the biome `low` and `tall` in `COVER`. Each entry is the model, the size that brings it to the height above, and, if needed, how far it is
   raised off the ground (less than zero sinks it). A thing of several pieces is a list of entries, each with its place from the middle and its turn.
2. Add the biome to one of the `test/arena-*.test.ts` and one of the `test/battle-view-*.test.ts` files, two or three kinds to a file (`test/arena.test.ts` says when a kind is
   in none), and run `npx vitest run test/arena test/battle-view`. `test/arena-kinds.ts` and `test/battle-view-kinds.ts` hold what a kind has to pass.
   They check the sizes, how much of a person each thing hides, that there is room on every open hexagon, that the cover hides no more of the field than on the meadow,
   and that the ground is level under the field: one limit for all kinds.

Where the ground falls away from the gate, its foundation stands clear of it. In a battle the gate is then let in a few millimetres, so that nobody stands in the stone.

Models that glow bring their lights with them, from the recipe of the biome.

## The call blade

One blade of the wheel on its own, set upright on its tail in broken rock beside the gate, leaning towards it. **Never a panel with symbols**, a console or
a keypad. Two models in `tools/art/models/gate.ts`:

| model | what it shows |
|---|---|
| `call_blade` | whole. Its line of light climbs from foot to tip with the bells of an address, when the team opens the gate with it |
| `call_blade_out` | broken through and dead: the upper part lies where it fell |

`compose` in `src/view/diorama.ts` stands it beside every gate on a planet, not at home. `src/view/landing.ts` swaps in the broken one and lights the whole one.

In the Coda the metal of a gate and of a call blade is pale, worn ivory-grey. It is not a second model: `uPale` on the material recolours the `bronze` alloy, and the lines and lights stay as they are.

## Units

One world tile is a hexagon with corner radius 0.87, corners along z, about 1.5 wide. Y is up, ground is near y = 0.
On a tile a person is 0.105 tall, a pressure module 0.14 to 0.2, a tree 0.3 to 0.6, a great landmark up to 0.7.
People and creatures (`figures` packs) are sculpted at **person height = 1.0** and scaled down by the game. Facing **+z**, standing on y = 0.
Station rooms are their own hexagon with corner radius 1.0; a person in a room is 0.34 tall.

## Files

| What | Where |
|---|---|
| Your models | `tools/art/models/<pack>.ts`, exporting `models: Model[]`. Own file per pack; never edit someone else's. |
| Shared building blocks | `tools/art/parts.ts`: `chunk` (a tile), `inside`, `boulder`, `conifer`, `broadleaf`, `house`, `lamp`, `fence`. Read-only for you: put new helpers in your own file. |
| The kit | `tools/art/sdf.ts` (read it first, it is short), `mesher.ts` (the `Model` options), `surfaces.ts` (the 20 surfaces). Read-only. |
| How a biome is put together | `src/view/recipes/<biome>.ts`, exporting `recipe: Recipe` (see `types.ts` there and `meadow.ts` as the example). |

Good examples of how to work with the kit: `models/terrain.ts` (tiles), `models/gate.ts` (a landmark), `models/globes.ts`, `models/ground.ts`. Look at how they are made, not at what they show.

## With Blender (a trial, no model in the game uses it yet)

Clay-like shapes (rock, creatures, ruins, gates) stay in the kit above: it melts forms together, and that is what they need. For **machines and buildings** it is weak: edges get soft and small parts run into
each other. Those can be made in Blender instead, still in code: `tools/art/blender/kit.py` has the parts, soft shadow and worn edges, `depot.py` is the example, `pack.ts` writes the form the game reads.
```
blender -b --factory-startup -P tools/art/blender/depot.py -- depot.json
node tools/art/blender/pack.ts public/art/<pack>.bin depot.json
```
Everything in this guide holds there too: units, colours, at most 4 surfaces, budgets. Shadow is only measured at corners, so give a large face that needs a gradient more corners.
Tried with Blender 5.0.1. `tools/art/build.ts` does not know about it yet.

## Budgets

| | triangles | `res` | notes |
|---|---|---|---|
| Tile | 3000-4500 | 0.018-0.022 | `walk: true`, 2 variants per biome. Build on `chunk({...})` so all worlds share the broken-rock underside. Ground between y = -0.1 and 0.3. Leave some flat ground near the middle for the gate and people. |
| Scattered prop | 120-900 | 0.007-0.012 | Drawn 10 to 20 times per world, so keep it cheap. 2 or 3 variants named `thing_1`, `thing_2`. |
| Landmark | 900-3500 | 0.007-0.012 | Up to 0.5 wide. |
| Figure | 1500-3200 | 0.012-0.018 | Whole body. |
| Room | 3000-6000 | 0.012-0.016 | |

At most **4 surfaces per model** (more are dropped with a warning). A grid over 24 million cells is refused: raise `res` or give tight `bounds`.

## Working

```
node tools/art/build.ts <pack> --list          bake one pack (seconds) and list triangles and sizes
node tools/shoot.mjs --size=1000x600 out.png '/dev/view.html?shot&models=thing*'          look at models on a plain floor
node tools/shoot.mjs --size=1000x600 out.png '/dev/view.html?shot&biome=lantern'          three finished worlds from your recipe
   options in the URL: &t=1.4 night, &spin=140 from behind, &zoom=1.6, &pitch=60, &seed=3, &marks=great_bell,way_station, &figures=body* (coloured like crew)
```
Give several `out.png '/url'` pairs to one command to shoot them at the same time; that is much faster than one by one. A shot takes about 12 seconds.
Then **open the PNG and look at it**, critically, as an art director: silhouette, material, colour, scale, whether it says what it is
without its label. Fix and shoot again. Two or three rounds is normal. Check the biome in daylight and at night.
Put screenshots in your own scratch folder, not in the project.

Tips: `blend(k, ...)` melts parts together like clay, `union` keeps them crisp. `lumpy` for organic, `chiselled` for stone, `layered` for cliffs.
`caps` covers upward faces (snow, moss, dust). `finish` changes colour per vertex by position, slope or crevice. `slab` extrudes any outline;
`lathe` spins one. `mirror` builds the other half. `paint` goes on each part before you combine them. Surfaces are sampled by position, so nothing needs UVs.
