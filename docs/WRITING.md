# Writing for Carillon

You are writing the words and the choices of a **science fiction** strategy game that people play in a browser tab, for about three hours, once or twice. Read `docs/STORY.md` for the universe. This file is how it should sound and what the
rules need from you.

Everything here is ours: our own places, people, technology and turns. Do not borrow names, lines, scenes, creatures or devices from books, films, shows or other games, and do not write "like" anybody. If a thing you invent reminds you of
something famous, invent another. In particular no words that belong to a famous gate series: no rings, chevrons, dialling, wormholes, irises, symbiotes, ancient gods, or teams with a letter code.

## The voice

**An expedition into the unknown, told by people who are good at their job.** Tension, wonder, and a dry line now and then because somebody has to say something. The reader should want to know what is behind the next door, and be a little afraid of it.

- **Science fiction in every scene.** Alien technology, strange physics, dead cities, other minds, starships, signals, orbits, gravity, radiation, pressure, light. Something in it could exist nowhere on Earth. If the scene would work on a farm, in a village
  or in an office, it is the wrong scene.
- **Put us there.** One strong, precise image first: what they see, hear or feel through the suit. Then what is wrong with it.
- **Stakes at once.** What do we want here, what stands in the way, what can go wrong. Mission language where it helps: telemetry, perimeter, power, hull, reading, contact. Never a wall of jargon: a plain word beats an invented one.
- **Short.** A situation is 2 to 4 sentences and at most 60 words. A result is 1 or 2 sentences and at most 35 words. A button is at most 9 words.
- **Active.** Things move, open, burn, wake up, look back. The team acts; they are not spectators of a joke.
- **Wit is seasoning.** One dry line per scene at most, from a professional under pressure. No whimsy, no cosiness, no kettles, tea, biscuits, gardens, cows, clogs, committees or village life. Nobody is quaint.
- **The Reign is a real threat**, and its soldiers are frightened people. Other species are never comic relief: they are somebody.
- **Mystery is paid in detail.** Hints of the builders, of what happened six centuries ago, of what is coming from the rim. Do not explain them; leave something to find.
- **Danger is real.** When somebody is hurt, one plain sentence. No gore, no last words longer than six.
- **British spelling. Present tense for what is happening. No dashes: use a full stop, a comma or a colon.** Vary how things begin. Avoid "It is not X. It is Y.", lists of exactly three, and a punchline at the end of every result.

Good:
> The city has power. Every window on the far side of the plaza comes on, one after another, and stops at the one above your heads. Pilar's scanner says there has been nobody here for nine thousand years.

> A gate that opens by itself. Behind the water something is knocking, seven times, evenly, and waiting.

Wrong (this is how it used to sound):
> A stone well with an iron lid. Somebody has scratched a tally into the rim. The kettle is on.

### Who sounds like what

| | |
|---|---|
| **Colonel Haverkamp** | Clipped, dry, exact. Thirty years of bad news delivered calmly. |
| **Maud** | Hears it before the instruments do. Unimpressed by rank. |
| **Idris** | Steady. A terrible joke at the worst moment, and everybody accounted for. |
| **Pilar** | Six words or fewer. |
| **Teodor** | Talks to machines and reports their side of it. |
| **Amadou** | Gentle, exact. |
| **Odile** | Enjoys a difficult room. |
| **Aafke** | Curious about Earth, and politely unimpressed. |
| **Remainder** | Formal, and dryly funny about being legally dead. |
| **Ineluct** | Counts aloud when afraid. |
| **Vesper** | Speaks in instructions. We are equipment. |
| **Tavik** | Fast, frightened, honest. |
| **Legate Amerce** | Courteous. Never threatens. Does not need to. |

Recruits have no lines of their own. Write "{lead}" and let anyone be it.

## The format

Files are in `src/content/scenes/`. Types are in `src/core/types.ts`; the compiler knows every id, so a typo is an error. An encounter:

```ts
{ id: 'dead_lock', title: 'Dead lock', biomes: ['works'], tier: [1, 3], tags: ['tech', 'ruin'],
  text: 'The blast door has no controls, only two hollows in the metal, one shaped like a hand. The other is shaped like nothing any of you has ever shaken. Behind it a generator is still running.',
  options: [
    { id: 'balance', label: 'Machine a key for the second hollow', check: { skill: 'craft', diff: 0, tags: ['tech'] },
      on: { success: { text: 'The third casting fits. The door weighs {lead}, thinks about it, and lets go of the wall.', fx: [['pay', 'supply', 1]] },
            failure: { text: 'The door accepts the key and closes the hollow round it, and round {lead}\'s wrist.' } } },
    { id: 'break', label: 'Cut the hinges', check: { skill: 'force', diff: 1, tags: ['tech'] },
      on: { success: { text: 'Nine minutes of white sparks. When it falls, every gate on this planet must have heard it.', fx: [['pay', 'supply', 1.1], ['echo', 1]] },
            failure: { text: 'The alloy drinks the heat and gives it all back at once.' } } },
    { id: 'hold', label: 'Hold it open by hand', then: { text: 'Two of you lean into the hollows while the others strip the room. By the end nobody can feel their arms.', fx: [['pay', 'supply', 0.5], ['strain', 'lead', 1], ['strain', 'other', 1]] } } ],
  variants: [ { text: '...another opening for the same situation...', swap: ['hold', { id: 'wedge', label: '...', then: { text: '...', fx: [['pay', 'supply', 0.5], ['strain', 'all', 1]] } }] } ] }
```

**Longer scenes** use `nodes` instead of `text` and `options`: `{ start: { text, options }, next: { ... } }`, and a result says `goto: 'next'`. A result without `goto` ends the scene.

**Names in text.** `{lead}` is whoever takes the check (only in results). `{victim}` and `{other}` are two people who are there. `{world}` is the planet, `{system}` its star system, `{owner}` whoever holds it. Pronouns follow: `{lead.they}`, `{lead.them}`, `{lead.their}`, `{lead.theirs}`, `{lead.self}`, `{lead.is}`, `{lead.was}`, `{lead.has}`; capital first letter for a capital: `{Lead.They}`. Other verbs do not change by themselves: write "{Lead.They} {lead.has} gone" or, better, use the name. Give people roles with `cast: { ear: ['maud', 'listener', 'griet'] }` and write `{ear}`. In a line of dialogue use `{ear}`, never "Maud", unless she is certain to be alive and present.

**Buttons** never contain `{lead}`: the player picks who leads after reading them. They say what you do, not how you feel about it.

**`also`** adds a sentence when something is true: `also: [{ when: ['choice', 'clog', 'saved'], text: '...' }]`. This is how the story remembers. Use it generously and keep each one short.

## Where a scene happens

Every hexagon on the map is a star system with one great gate and one to three planets (docs/STORY.md, "What a world is"). A scene happens on **one planet**: `{world}` is its name, `{system}` is the name of the star system. On the gate planet the two are the same, so never write both in one sentence. A team may have come through a transit gate from the planet next door, and may see it in the sky: that is worth a line now and then. Never write that this is the only planet, or that the others cannot be reached. There is **no open water anywhere in this universe except inside a gate**: seas have left, rivers are salt or dust, ice is fine, wells and cups are fine.

## What the rules do for you

**Never write amounts in an encounter.** Say what share of a fair haul it is: `['pay', 'supply', 1]`. The rules know how dangerous the place is and how deep in the team is.

| | share |
|---|---|
| a sure thing | 0.35 to 0.6 |
| a fair test | 1.0 |
| harder, or a price attached | 1.2 to 1.4 |
| greedy | 1.6 to 1.9 |

Pay in `supply` most of the time, `insight` (Research) for finding things out, `influence` for people, `bellmetal` (Alloy) rarely: forges, great gates, Custodians. A price: `['toll', 0.25]` is a quarter of a haul. A relic, an address (`['chords', 1]`), a kit or a friend is worth about half a haul: pay less beside it.

**Exact amounts** belong in episodes and cards only. To judge them: a week brings about 10 Supply in season one and 15 to 25 later. A trip costs 6 to 10 and brings home 10 to 20. A room costs 20 to 28. Influence trickles in, one every second week, so 1 is something and 4 is a lot. Mandate runs from 0 to 100, starts at 60 and falls 1 a week, later 2. Echo runs from 0 to 100, is usually between 15 and 40, and a tenth of it is gone again in a week: +4 is an ordinary opening, +10 is a bad week. On cards you can also use `pay` and `toll`, which grow with the seasons by themselves.

**Never write what a failure hurts.** The rules wound or shake whoever led, by how deep in they are. You write the sentence, so that it fits somebody being hurt *or* only shaken, unless you set the harm yourself. Change it only with `harm` on the check: `'none'`, `'strain'` (nobody can be hurt), `'light'` (default for lore and accord: nerves near home, a wound further in), `'normal'` (default for force, scout and craft), `'heavy'`, `'grave'` (they go down. Only where the button makes that plain, never at danger 1, never the only way). Add effects to a failure only when something else goes wrong too: Echo, a deed, a fight.

**Never write triumphs and setbacks unless you have something to say.** Left out, a triumph is a success that pays half as much again, and a setback is a success at half pay with a price (`price: 'wound' | 'strain' | 'echo'`), with a sentence added.

**Difficulty** is relative to the place: `-3` safe, `-1` friendly, `0` fair, `+1` awkward, `+2` hard, `+3` greedy. The best person for the job succeeds about three times in four at 0.

**Tags** decide which kits, perks and research help. One or two per check, honestly: `combat stealth lattice law medical hazard tech talk trade beast climb ruin`. (`lattice` is anything to do with the gates and the machines of the Unsigned.)

**Deeds** travel: `['deed', 'mercy']` and every power hears of it and has an opinion. mercy, violence, theft, scholarship, trade, noise, honesty, deceit, debt_relief, desecration. Put them on the option where the player can see them coming, on success and usually on failure too.

**Safety has a price.** A check where nobody can be hurt (`harm: 'strain'`) pays about a fifth less than one where somebody can.

**A free way out does not exist.** Every option costs something or pays less. There must always be at least one option any team can take: no `need`, no check that only one role can do.

## The twelve kinds of encounter

Use these shapes; they are balanced. X and Y are the two skills the place asks for. Vary them, and vary the order of the buttons.

| | the question | options |
|---|---|---|
| 1 One right key | Did you bring the right person? | X `0` pays 1.0 · Y `+1` pays 1.1, Echo +1 · sure 0.5 and two people strained |
| 2 Two ways through | Fast and bruising, or clever and loud? | X `-1` pays 1.0 · Y `+1` pays 1.2, light, Echo +1 |
| 3 Read first, or speak first | Improve the odds, or trust the talker? | accord `0` pays 1.2 · lore `0` `harm: 'strain'` pays nothing and leads to a second node: accord `-3` (or `+2` if it failed) pays 1.0 · a gift: toll 0.25, pays 0.7 |
| 4 Take it, or ask for it | More now, or a friend later? | scout `+1` stealth pays 1.5, deed theft · accord `0` pays 1.0, `harm: 'strain'`, deed honesty · swap: toll 0.35, pays 0.8, deed trade |
| 5 The named price | Pay, haggle, or find the hole in it? | pay: toll 0.45, pays 1.0 · accord `+1` pays 1.3 · lore `+2` pays 1.4, `harm: 'normal'` |
| 6 One of you has to | Risk a named person for the best pay? | X `-2` **grave** pays 1.6 · Y `0` pays 1.0 · sure 0.35. Danger 2 and up |
| 7 The clock | Once more, or is that enough? | X `-2`, then `0`, then `+2`, each pays 0.65 and Echo +1, a failure ends it, "enough" is free after the first · Y `0` pays 1.0, light |
| 8 The deep shelf | How greedy? | one skill, three depths: `-3` light 0.6 · `0` 1.1 · `+3` heavy 1.9 |
| 9 The standoff | Do you want this fight, and on whose terms? | talk `0` pays 0.8, failure: the fight, `{ strength: 1, pay: 1 }` · scout `0` harm none price none: success the fight with `{ resolve: -2, pay: 1.1 }`, setback `{ resolve: -1, pay: 1.1 }`, failure `{ strength: 1, pay: 1.1 }` · fight now `{ pay: 1.3 }`, deed violence |
| 10 The casualty | Mercy, muscle, or salvage? | lore `-1` medical, `harm: 'strain'`, pays 0.8, deed mercy · force `-1` pays 1.1, deed mercy · craft `0` pays 1.3, and they remember |
| 11 The quiet crossing | Is this team too big for this? | scout `-1` stealth pays 1.0 · force `0` heavy pays 1.2 · the long way: pays 0.6, everybody strained |
| 12 Two places at once | Do you have two good people, or one? | split up: X `-1` `apart: true` light pays 0.7, then a node with Y `-1` `apart: true` light pays 1.1 (0.7 if the first half failed), needs `['team', '>=', 2]` · all here: X `0` pays 1.0 · all there: Y `0` pays 1.0 |

**What places ask for:** meadow accord + scout · lantern lore + scout · glass craft + scout · rime force + craft · drowned lore + craft · salt accord + craft · storm force + scout · works craft + force · reef lore + force · hulk accord + force.

**Variants.** Two per encounter: another opening for the same situation, and usually one option swapped for another of the same worth (`swap: [oldId, option]`). A player who meets the scene again next year should think it is new. Same facts, other object.

**Fights** (`fight: true`) are kind 9. The foe must fit: look at `biomes` and `tier` in `src/content/foes.ts`. Those with `mindless: true` cannot be talked to; use craft or lore for the first option instead.

## Episodes, cards, and the rest

**Episodes** are in `docs/STORY.md`, with their buttons and effects. Turn each into nodes: an opening that earns the decision, the decision, and what follows. Three to six nodes, 250 to 600 words in all. The player should be able to guess roughly what a button costs before pressing it. Exact amounts (`gain`, `lose`, `mandate`, `echo`) are fine here. `hook` is one line for the wall of questions before it has been played, `recap` one line for the log after.

**Cards** (`StationEvent`) arrive beside the map. `line` is one sentence on the card, `text` the situation, 2 or 3 options, `lasts` in weeks, and `ignored` is what happens if nobody answers: its text is printed on the card beforehand, so write it as a warning in the future tense, "They will take it as a no." Cards happen at the base: no danger, no wounds unless the button says so; `pay` works here too.

**Time on a card.** A countdown runs beside every card, so never name a deadline in its line, its text, its buttons or `ignored`: no "tonight", "tomorrow", "by midnight", no number of weeks. What happens after the decision may take as many nights as it likes.

**Personal scenes** are episodes with `personal: 'maud'` and so on: under 150 words, two options, about one person and one ordinary thing.

## Before you hand in

`node tools/check-content.ts <file>` reads your file with the real rules and tells you what is wrong: too long, a dead end, a name nobody has, an amount where a share should be, a button with an old word in it. For encounters it also prints, per option, how often it is the best choice over all teams, and what it is worth. Aim for every option between 10% and 70%; a deed or the story may justify an exception. Hand in when there are no errors and you can defend every warning. Then read everything aloud, once, and cut what you would skip.
