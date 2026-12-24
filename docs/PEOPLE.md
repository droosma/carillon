# Making people and creatures

People have a real skeleton, real faces and hands, and move with a library of recorded movements. You sculpt what they wear and carry; the kit does the rest.
Read `tools/art/models/people.ts` first (the field suit is the reference for quality), then `tools/art/people/*.ts`. `docs/ART.md` still holds for materials and for the design languages.

## The look

Halfway between cartoon and real life. Natural proportions (about 6.7 heads tall), large readable shapes, a clear silhouette, a few saturated colours on a quiet base.
Materials you could touch: woven cloth that falls and folds, leather with worn edges, painted metal with chips, ceramic, rubber. Think of costumes and props made by hand for a film and lit by a good cameraman:
the world is dense and a little dark, and the people in it are colourful and distinct. Nobody is a doll, nobody is a superhero, nobody is naked or dressed to please.
**Original.** Nothing may look like a character, uniform, helmet, weapon, creature or vehicle from a film, series, game or book. If it reminds you of something famous, change its shape and its colours until it does not.

## The kit

A `Person` is `{ name, body, layers, parts, look? }`, baked by `tools/art/build.ts` like any other model (put it in `export const models`).
- **`new Body({ base: 'male' | 'female', tall, head, hands, feet, shoulders, hips, trunk, limbs, arms, legs, neck }, bend?)`**: the anatomy below. Everything is in **metres**, in the rest pose: standing, **arms straight out to the sides**, palms down, facing **+z**, left is +x. `body.joint('hand_l')` gives the place of a bone; the names are in `src/view/bones.ts`. `bend` changes the shape: `shaped({ jaw, nose, ... })` for faces, or your own function for people who are not quite human (long skulls, heavy brows).
- **Layers** are sculpted with `sdf.ts` and `wear.ts`, each meshed by itself so that edges stay sharp. Without `on` it is cloth and follows the body; with `on: 'calf_l'` it is hard and fixed to that bone. `tris` is what you spend on it, `res` how fine it is (0.007 for large cloth, 0.0045 for gear, 0.003 for small things). `whole: true` for things that are thin, hollow or partly inside others (hair, straps in the air, weapons).
- **`cloth(body, thick, region, { folds, drape, loose })`** falls over the body, `drape` bridges the hollows between muscles (0.02 to 0.04 for a coat). **`plate`** is a crisp shell. Regions: `band(y0, y1)`, `sleeve(x0, x1)`, `above`, `below`, `inside(x)`, `front(z)`, `half(normal, d)`, joined with `both(...)`. `onBody(body, shape, y, angle, out)` puts something on the trunk, `onLimb` in `people.ts` on a limb.
- **Parts** are ready-made mesh: `head(body)`, `hands(body, glove or null)`, hair from the source. Hair is a layer: `hair`, `strand`, `bun`, `beard` in `people/hair.ts`.
- **Slots** take the colours of whoever wears it: paint near-white and give `{ slot }`: 1 skin, 2 hair, 3 coat, 4 trim, 6 eyes, 7 trousers. Fixed colours: leave the slot out, or give the person a `look: { 1: '#8a96a8', 6: '#e0a030' }`.
- A long coat or a robe hangs below the hips: make the region a cone round both legs, and it takes its weights from both. Keep it above the ankles, or it folds into the feet.

### What goes wrong
- Folds are up to 0.011 deep on top of the thickness. Whatever lies over cloth has to be thicker than cloth + folds + 0.002, or the cloth pokes through in rags. The jacket is 0.014, so things on it start at 0.027.
- Capes, tails, antennae and floating things need a bone: hang them on `spine_03`, `Head` or `hand_r`.
- A shape that is thinner than twice `res` falls apart.
- Never put a `//` comment inside a line of shader code: it swallows the rest of the line.

## Looking at them

```
node tools/art/build.ts <pack> --list
node tools/shoot.mjs --size=1300x640 out.png '/dev/figures.html?shot&packs=people,<pack>&show=foe_bailiff_1:idle:0.6:0.3,foe_bailiff_1:walk:0.5:1.2,foe_bailiff_1:aim:0.5:0.6'
```
`show=model:movement:second:turn,...`. Several models on one skeleton: `suit_m*face_idris`. Also `&d=` distance, `&y=` height to look at, `&gap=`, `&fov=`, `&hold=sidearm`, `&talk`, `&look=x,y,z`, `&night=1`.
Movements: idle talk walk stroll jog sprint crouch sneak fix use pick push die hit_chest hit_head roll aim shoot reload punch swing sit cast arms lantern no yes radio rail call get_up throw carry knocked shield bash shuffle sway claw gather chop open.
In the game itself: `/dev/stage.html?at=world&biome=meadow&n=3&foe=bailiffs&shot` (biomes: meadow lantern glass rime drowned salt storm works reef hulk).

**Look at every model from the front, from behind, walking, and in whatever it does in the game (aiming, talking, falling). At 100 pixels tall it has to read at a glance; close up its face has to hold.**

## Budgets
A person: 16,000 to 26,000 triangles all in, at most 45 KB packed for each 5,000. A tool: 700. A creature: 4,000 to 12,000.
