// Encounters that fit on any world: twenty-four of them.
import type { Encounter } from '../../core/types.ts';

// They have to be true on an ice world, in a dead city and inside a wrecked ship: no plants, no weather, no view of the sky that matters.
// They set no flags. They read the big decisions, `silent`, `lost`, `visited`, `promise` and the notice.
// The first seven are for danger 1 and 2. They are the first things anybody ever meets: one clear picture each, and full of wonder.

export const encounters: Encounter[] = [
  // ---- the first weeks -----------------------------------------------------------------------------------------
  {
    id: 'any_stove', title: 'Still delivering', tier: [1, 2], tags: ['tech'],
    text: 'Something drops out of orbit, brakes on a column of blue light and lands ten metres from you, in the exact centre of a scorched circle. It is a grey capsule with a hatch and a row of lights that go out one by one. After the last it will leave again. Nobody has lived here for centuries.',
    options: [
      { id: 'door', label: 'Open the hatch before the lights run out', check: { skill: 'craft', diff: 0, tags: ['tech'] }, on: {
        success: { text: '{lead} finds the seam with two lights to go. Inside are power cells, still charged, and a strip of metal with an order on it. It was placed two thousand years ago.', fx: [['pay', 'supply', 1]] },
        failure: { text: 'The hatch gives on the very last light. {lead} is leaning into it when the blue column comes back on.' } } },
      { id: 'baker', label: 'Find the beacon that called it down', check: { skill: 'scout', diff: 1, tags: ['hazard'] }, on: {
        success: { text: '{lead} follows the signal to a buried transmitter, and presses the only key. Far above something acknowledges. Two more capsules land before the power fails.', fx: [['pay', 'supply', 1.2], ['echo', 1]] },
        failure: { text: 'The signal leads {lead} straight across the scorched circle, just as a second capsule comes down to use it.' } } },
      { id: 'wait', label: 'Stand back and let it unload itself', then: { text: 'The last light fades. One crate slides to the ground, and a beam sweeps the circle for somebody to receive it. It rests on each of your faces in turn. Then the capsule leaves.', fx: [['pay', 'supply', 0.45]] } },
    ],
    variants: [
      { text: '"Contact above," says the scanner, and then, "Contact above, closing." {victim} is standing in the middle of a circle of burnt ground, and gets out of it just in time. A grey capsule settles there on blue fire, and starts a countdown in lights. By the depth of the burn, it has done this daily, for centuries, for nobody.',
        swap: ['door', { id: 'pull', label: 'Hold it down and tear the hatch off', check: { skill: 'force', diff: 0, tags: ['tech'] }, on: {
          success: { text: 'The engine lights while {lead} is still pulling. For three seconds the capsule, the hatch and {lead} are all off the ground. Then the hatch lets go, and the cargo follows it down.', fx: [['pay', 'supply', 1]] },
          failure: { text: 'It leaves on schedule. {lead} goes with it, up to about the height of a house.' } } }] },
      { text: 'Four notes, a pause, four notes. A grey capsule has just come down out of orbit on blue light, and it seems to be asking you something. The lamps along its side are going out. All round it are the prints of whoever used to answer, pressed deep, and long since turned to stone.',
        swap: ['baker', { id: 'air', label: 'Work out the answer it is waiting for', check: { skill: 'lore', diff: 1, tags: ['tech'], harm: 'light' }, on: {
          success: { text: 'The same four, backwards. {lead} plays them over the radio, and one whole side of the capsule folds open. Then it adds a fifth note, and waits. Nobody knows what that one asks.', fx: [['pay', 'supply', 1.2]] },
          failure: { text: '{lead} answers. It is the wrong answer, and the capsule takes off without waiting for anybody to step back.' } } }] },
    ],
  },
  {
    id: 'any_bath', title: 'Which way is down', tier: [1, 2], tags: ['hazard', 'tech'],
    text: 'Six crates, a cutting torch and one glove are hanging in the air, turning slowly. Nothing holds them. {victim} throws a bolt after them. It sails in, stops falling, and joins the others. In there gravity has been switched off. At the edge it comes back, twice as strong, and pulls sideways.',
    options: [
      { id: 'lift', label: 'Jump in, grab a crate and kick off', check: { skill: 'force', diff: -1, tags: ['hazard'] }, on: {
        success: { text: '{lead} floats across the middle with both arms round a crate, and leaves the far side like something thrown. The landing is hard, and the crate is full.', fx: [['pay', 'supply', 1]] },
        failure: { text: 'Getting in is easy. On the way out {lead} passes through the edge, where down is in three places at once.' } } },
      { id: 'wheel', label: 'Find the machine that does it, and stop it', check: { skill: 'craft', diff: 1, tags: ['tech'] }, on: {
        success: { text: 'It is a disc no bigger than a coin. {lead} gives it a quarter turn, and everything in the air gets its weight back at once. The crash rolls on for a long time.', fx: [['pay', 'supply', 1.3], ['echo', 1]] },
        failure: { text: '{lead} turns it the wrong way. For a second nothing here weighs anything. Then all of it weighs double, and so does {lead}.' } } },
      { id: 'out', label: 'Throw a line and pull things out', then: { text: 'The line bends at the edge, and {other} has to lean on it all the way. You get most of the crates. You leave the glove. It has begun to point at you.', fx: [['pay', 'supply', 0.6], ['strain', 'other', 1]] } },
    ],
    variants: [
      { text: '"My boots have left the ground," says {victim}, very calmly. You pull {victim.them} back by the belt. In front of you is a space as big as a house with no gravity in it. In the middle hang six crates, a cutting torch and one glove. The edge is the difficult part. There everything falls sideways.',
        swap: ['out', { id: 'same_end', label: 'Make a chain of people, and reach in', then: { text: 'The last one holds on to the ground, the first to nothing at all, and {other} is the link at the edge. The crates come out hand to hand, weightless until they are not.', fx: [['pay', 'supply', 0.6], ['strain', 'other', 1]] } }] },
      { text: 'The dust is falling upwards. It rises in a thin column, slows down, and spreads out among some crates that somebody let go of long ago. One of their gloves is still up there with them. No gravity inside, says the scanner, double at the edge, and at one point a value that it refuses to show.',
        swap: ['wheel', { id: 'way_in', label: 'Drop dust, and map how things fall', check: { skill: 'lore', diff: 1, tags: ['hazard'], harm: 'light' }, on: {
          success: { text: 'Handful by handful {lead} finds a path on which down stays down. It curves in to the middle and out again, a stride wide. Somebody used to walk here every day.', fx: [['pay', 'supply', 1.2]] },
          failure: { text: 'The dust shows {lead} a safe way in. It takes a little longer to show that the way moves.' } } }] },
    ],
  },
  {
    id: 'any_line', title: 'Through traffic', tier: [1, 2], tags: ['talk', 'stealth'],
    text: 'The small transit gate is open, and there is traffic. A sledge glides out of the water at knee height, runs a wide loop round you, and goes back in. Thirty seconds later comes the next. They carry glass cells that burn brighter with every lap. Whoever is loading them is on the next planet, and cannot see you.',
    also: [{ when: ['silent', '>=', 1], text: 'Each sledge has a list of stops on its side. All but one have been painted over, and some of the paint is new.' }],
    options: [
      { id: 'unhook', label: 'Take a cell between two laps', check: { skill: 'scout', diff: 1, tags: ['stealth'] }, on: {
        success: { text: '{lead} lifts out the brightest, puts a dead battery of the same weight in its place, and the sledge glides on. On the next planet somebody will be sitting in the dark tonight.', fx: [['pay', 'supply', 1.5], ['deed', 'theft']] },
        failure: { text: 'The sledge has a hand. It takes {lead} by the wrist, does not slow down, and lets go only at the edge of the gate.', fx: [['deed', 'theft']] } } },
      { id: 'note', label: 'Write a message on a sledge', check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'strain' }, on: {
        success: { text: 'HUMANS. FRIENDLY. HELLO. It comes back with a full crate, and under the words is a drawing of all of you, correct to the last buckle. {lead} spends some time looking for the camera.', fx: [['pay', 'supply', 1], ['deed', 'honesty']] },
        failure: { text: 'The sledge comes back with the words wiped off and the place polished. {lead} tries five languages and a diagram. The sledge is by now extremely clean.' } } },
      { id: 'swap', label: 'Send something of yours, and wait', then: { text: 'Your best lamp glides away between two racks of cells. Three laps later it returns in sixty pieces, each with a label, and behind it comes a crate that was not there before.', fx: [['toll', 0.35], ['pay', 'supply', 0.85], ['deed', 'trade']] } },
    ],
    variants: [
      { text: '{victim} steps over a groove in the ground, and a sledge goes through the place where {victim.their} foot was. It came out of the small transit gate, loaded with glowing cells, and is going back there. Twenty more follow. But the last few are slowing down. Something has jammed in the groove, and the gate has started to flicker.',
        swap: ['swap', { id: 'wring', label: 'Clear the groove before the line stops', then: { text: '{other} works flat on the ground, one arm down, thirty seconds at a time. What comes out is a finger, made of gate alloy. The next sledge stops in front of you, and opens.', fx: [['pay', 'supply', 0.6], ['strain', 'other', 1], ['deed', 'mercy']] } }] },
      { text: 'Every thirty seconds the transit gate lets something through: a silent sledge, stacked with glass cells. It circles this place, the cells brighten, and it goes home to the next planet. Beside its track run footprints, long and narrow, with a heel at both ends. They are fresh. There is nobody in sight, and the next sledge is due.',
        swap: ['note', { id: 'tug', label: 'Stop one, and see who comes', check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'strain' }, on: {
          success: { text: 'Thirty seconds. Then the water bulges, and a very long face looks out of it at {lead}, upside down. It wants to know what is broken. Nothing is, so it stays and trades.', fx: [['pay', 'supply', 1], ['deed', 'honesty']] },
          failure: { text: '{lead} holds it back. The next one comes up behind it, and the next, nose to tail, all of them humming the same rising note, with {lead} in the middle.' } } }] },
    ],
  },
  {
    id: 'any_jar', title: 'The pilot', tier: [1, 2], tags: ['medical'],
    text: 'An escape pod, split open by the landing. The pilot is alive. It has six long limbs, and all of them are stuck fast in rescue foam that has set like stone. One golden eye follows you about. On the wall beside it hundreds of names are carved, a whole ship\'s crew, and behind them hums a full power store.',
    options: [
      { id: 'swelling', label: 'Treat the pilot, then soften the foam', check: { skill: 'lore', diff: -1, tags: ['medical'], harm: 'strain' }, on: {
        success: { text: '{lead} finds a pulse, and then a second one, out of step with the first. Heat does the rest. The pilot unfolds, taller than any of you, and fills your arms with supplies.', fx: [['pay', 'supply', 0.85], ['deed', 'mercy']] },
        failure: { text: '{lead} does everything right, for a body with one heart. It takes half the night to find out that there are two.' } } },
      { id: 'pull', label: 'Break the foam and pull the pilot out', check: { skill: 'force', diff: -1, tags: ['hazard'] }, on: {
        success: { text: 'The foam cracks. Six hands take hold of {lead}, and do not let go until both of them are outside. Then one of the hands opens, and points to the cargo.', fx: [['pay', 'supply', 1.1], ['deed', 'mercy']] },
        failure: { text: 'The foam cracks, and the rest of the pod goes with it. The foam had been holding that up as well.' } } },
      { id: 'break', label: 'Cut through the wall with the names', check: { skill: 'craft', diff: 0, tags: ['ruin'] }, on: {
        success: { text: 'The power store comes out whole, and the foam goes soft without it. The pilot climbs free, walks past you to the pieces of the wall, and begins to put the names in order.', fx: [['pay', 'supply', 1.4], ['deed', 'desecration']] },
        failure: { text: 'The cutter goes through a dozen names, and then into the power store. When {lead} can see again, the golden eye is shut.', fx: [['deed', 'desecration']] } } },
    ],
    variants: [
      { text: 'A lamp is blinking, in no code you know. It belongs to an escape pod. In the pod, in a block of hard rescue foam, lies somebody with six limbs, breathing. One finger is free, and it has been working the switch for days. On the wall within its reach are hundreds of carved names. The last few are crooked.',
        swap: ['break', { id: 'dig', label: 'Unbolt the seat, with the pilot in it', check: { skill: 'craft', diff: 0, tags: ['ruin'] }, on: {
          success: { text: 'Twelve bolts, and the whole block slides out on its own rails. Under the seat is everything a ship thinks a survivor will need. The free finger taps twice: take it.', fx: [['pay', 'supply', 1.3]] },
          failure: { text: 'The eleventh bolt was holding back the ejector. It still works.' } } }] },
      { text: '"It is looking at us," says {victim}. In a torn escape pod, behind hard grey foam, an eye the colour of brass closes and opens. The foam saved its owner in the crash. Now it is crushing all six of its limbs. There are hundreds of names on the pod wall, and no trace of a ship.',
        swap: ['pull', { id: 'feel', label: 'Feel for the release inside the foam', check: { skill: 'scout', diff: -1, tags: ['hazard'] }, on: {
          success: { text: '{lead} works one arm in as far as the shoulder. In there another hand finds it, long and cold, and guides it to the catch. The foam falls into powder.', fx: [['pay', 'supply', 1.1], ['deed', 'mercy']] },
          failure: { text: '{lead} finds a catch, and pulls. It is the one that makes more foam.' } } }] },
    ],
  },
  {
    id: 'any_baby', title: 'Four hundred asleep', tier: [1, 2], tags: ['stealth'],
    text: 'Four hundred machines hang in the air ahead of you in perfect rows, black, smooth, as long as an arm. They are asleep. {victim} breathes out. The nearest one opens a blue eye, looks for the sound, and closes it again. On the far side of them stands a supply store with its door open.',
    options: [
      { id: 'socks', label: 'Radios off, and walk between the rows', check: { skill: 'scout', diff: -1, tags: ['stealth'], harm: 'strain' }, on: {
        success: { text: 'Twenty rows, each of you with a hand on the shoulder in front. In the last row one eye is already open. It watches {lead} go past, there and back, and lets it happen.', fx: [['pay', 'supply', 0.9]] },
        failure: { text: 'A buckle clicks. Four hundred eyes open and look at {lead}, and nobody moves for two hours. Then they all close again, except for one.' } } },
      { id: 'carry', label: 'Crawl under them, dragging the packs', check: { skill: 'force', diff: 0, tags: ['hazard'] }, on: {
        success: { text: 'There is a hand\'s width between them and {lead}\'s back. {lead} makes the trip four times. By the last one they have all sunk a little lower, and it is less than a hand.', fx: [['pay', 'supply', 1.3]] },
        failure: { text: 'A pack touches the lowest row. One machine drops out of the air to see what it was, and it is much heavier than it looks.' } } },
      { id: 'round', label: 'Go round the whole formation', then: { text: 'It costs you most of a day. From the other side you can see what you missed before: every one of them is facing the gate that you came through.', fx: [['pay', 'supply', 0.6], ['strain', 'other', 1]] } },
    ],
    variants: [
      { text: 'The scanner counts four hundred contacts. A moment later you see them too: smooth black machines, hanging in rows just above your heads, asleep. They share one low tone. You feel it in your ribs. "Oh," says {victim}, and it stops. Five seconds pass before it begins again. There is an open supply store on the other side.',
        swap: ['carry', { id: 'hum', label: 'Match the tone, and take it lower', check: { skill: 'lore', diff: 0, tags: ['stealth'], harm: 'light' }, on: {
          success: { text: '{lead} sends their own tone back to them, a shade deeper each time. Row after row, they settle on the ground. You walk across to the store, and take your time.', fx: [['pay', 'supply', 1.2]] },
          failure: { text: '{lead} is slightly too high. For machines like these that is the note for getting up.' } } }] },
      { text: 'One of them is failing. The other three hundred and ninety-nine hang quietly in their rows, black and asleep, between you and an open store. This one sinks, jerks, looks round with one blue eye, and climbs back to its place. Every time it takes longer. When it hits the ground, it will wake them all.',
        swap: ['round', { id: 'rock', label: 'Stay, and recharge the one that is failing', then: { text: '{other} sits under it all night, holding up a cable. Fully charged, it leaves its row, fetches one crate from the store, sets it down before {other}, and goes back to sleep.', fx: [['pay', 'supply', 0.6], ['strain', 'other', 1], ['deed', 'mercy']] } }] },
    ],
  },
  {
    id: 'any_phrases', title: 'Three strangers', tier: [1, 2], tags: ['talk'],
    text: 'Three strangers stop at the same moment as you do. Long suits, too many elbows, and helmets full of amber smoke. One of the helmets is leaking. The tallest reaches slowly for its belt, takes something out, lays it on the ground and steps back. All three are trembling. It is your move.',
    also: [{ when: ['visited', '>=', 4], text: 'You know how that feels. It is not so many planets ago.' }],
    options: [
      { id: 'read_back', label: 'Lay down your weapons, and walk over', check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'strain' }, on: {
        success: { text: '{lead} goes with both hands open. A glove with seven fingers closes round one of them, very carefully, and the smoke turns gold. After that they want you to have half of everything.', fx: [['pay', 'supply', 1]] },
        failure: { text: '{lead} is halfway there when all three helmets turn black. They back off, step by step, and run. The thing on the ground was a lamp.' } } },
      { id: 'maps', label: 'Draw them where you came from', check: { skill: 'lore', diff: 0, tags: ['lattice'], harm: 'light' }, on: {
        success: { text: '{lead} draws our star and the way here. The tallest kneels and adds another star, with six symbols beside it, and room for a seventh: ours. Then, gently, it rubs out four stars that {lead} had drawn.', fx: [['pay', 'insight', 0.6], ['chords', 1]] },
        failure: { text: 'They answer all together, in colours, faster and faster. {lead} tries to follow until there is nothing left to see but colour.' } } },
      { id: 'repack', label: 'Help them seal the leaking helmet', then: { text: 'It takes all your sealant, and an hour of {other} holding the crack shut by hand. The smoke is warm, and tries to get back in. They leave you their heaviest pack.', fx: [['pay', 'supply', 0.6], ['strain', 'other', 1]] } },
    ],
    variants: [
      { text: 'Somebody has set out three objects in front of you: a cube, a coil, and a tool with its power cell taken out. Well behind them stand the owners, in long suits with too many elbows, their helmets full of amber smoke. One helmet leaks. They have clearly rehearsed this. They have never done it.',
        swap: ['repack', { id: 'table', label: 'Set out three things of your own', then: { text: 'A knife, a lamp, a mission patch. They go straight for the patch, all three, and discuss it in flashes of colour. Everything else on the ground, they make clear, is yours.', fx: [['toll', 0.35], ['pay', 'supply', 0.9], ['deed', 'trade']] } }] },
      { text: 'You see their light first. Three helmets full of glowing smoke, one with a leak, come towards you in single file, straight across the ground that your scanner has marked in red. Then they notice you. They stop where they are, hold up all their hands, and wait to be told whether that was right.',
        swap: ['read_back', { id: 'tour', label: 'Lead them out along the safe ground', check: { skill: 'scout', diff: 0, tags: ['hazard'] }, on: {
          success: { text: '{lead} goes ahead and points. Solid. Not solid. Run. They copy every step, even the stumble. On the other side they unstrap a crate, and put it into {lead}\'s arms.', fx: [['pay', 'supply', 1]] },
          failure: { text: '{lead} shows them where nobody should ever step, by stepping there.' } } }] },
    ],
  },
  {
    id: 'any_moving', title: 'After you', tier: [1, 2], tags: ['lattice', 'hazard'],
    nodes: {
      start: {
        text: 'Past the yellow line the floor repeats every step, four seconds later and ten times harder. {victim} throws a bolt across. It lands with a click. Four seconds, and that spot is hammered into a crater. Six crates of equipment stand out there, among a great many old craters.',
        options: [
          { id: 'run', label: 'Run in, take the nearest crate, run out', check: { skill: 'force', diff: -2, tags: ['hazard'], price: 'strain' }, on: {
            success: { text: '{lead} never stops moving. Behind {lead.them} the floor slams down on every footprint in turn, and the last blow lands a hand short of the line.', fx: [['pay', 'supply', 0.65], ['echo', 1]], goto: 'table' },
            failure: { text: '{lead} stumbles, and is still for one second too long. The floor catches up.' } } },
          { id: 'rope', label: 'Send in a cable and winch them out', check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'light' }, on: {
            success: { text: 'A crate takes no steps. Four of them slide over the line on the cable, while the floor goes on beating the place where the hook first touched it.', fx: [['pay', 'supply', 1]] },
            failure: { text: 'The hook drags. The floor repeats that too, all the way up the cable, to where {lead} is holding it.' } } },
        ],
      },
      table: {
        text: 'The next crate is thirty metres in. {other} has been timing it: that far out, the answer comes after two seconds. And further back there is a second rhythm in the floor, which none of you is making.',
        options: [
          { id: 'again', label: 'Go in again, deeper', check: { skill: 'force', diff: 0, tags: ['hazard'], price: 'strain' }, on: {
            success: { text: '{lead} runs from crater to crater, where there is nothing left to hit, and comes back with the crate and no breath.', fx: [['pay', 'supply', 0.65], ['echo', 1]], goto: 'stove' },
            failure: { text: 'Two seconds is less than it sounds. {lead} crosses the last of it on hands and knees, and the floor counts those as well.' } } },
          { id: 'enough', label: 'Stop here, with what you have', then: { text: 'You paint a second line in front of the first, and write beside it what you know. Under your brush there is older paint, and older writing, that says much the same.' } },
        ],
      },
      stove: {
        text: 'One crate is left, by the far wall. Something is walking there: slow, heavy steps that go round it, stop, and go round again. There is nobody in them. The floor has been repeating somebody\'s last walk for centuries, and it has never got any softer.',
        options: [
          { id: 'fetch', label: 'Go for the last crate', check: { skill: 'force', diff: 2, tags: ['hazard'], price: 'strain' }, on: {
            success: { text: '{lead} falls in behind the steps, keeps their pace once round, and walks away with the crate. At the line {lead} looks back. The steps have stopped there too.', fx: [['pay', 'supply', 0.75], ['echo', 1]] },
            failure: { text: 'The steps turn round. {lead} had not thought they could. It takes all of you, and the whole cable, to get {lead} back across the line.' } } },
          { id: 'leave', label: 'Leave it, and count the steps', then: { text: 'Eleven steps, a stop, eleven steps. Somebody stood guard here. You log the rhythm. Halfway to the gate you notice that you are all walking in time to it.' } },
        ],
      },
    },
    variants: [
      { text: '"Stand still," says {victim}. On this side of a yellow line the floor is smooth. On the other side it is nothing but craters, each the size of a boot. A bolt, thrown across, clicks once. Four seconds later the floor hits back. Six crates are standing out there.',
        swap: ['rope', { id: 'sing', label: 'Find what the floor listens to, and deafen it', check: { skill: 'lore', diff: 0, tags: ['lattice'], harm: 'light' }, on: {
          success: { text: 'It listens with one long wire under the tiles. {lead} plays it a tone just beside its own, and for a minute it cannot tell where anybody is. A minute is enough for four crates.', fx: [['pay', 'supply', 1]] },
          failure: { text: '{lead} finds the right tone, and loses it. The floor returns everything it has heard all day, at once, to one address.' } } }] },
      { text: 'An earlier team has left a line of yellow paint. Beyond it stand six crates, and a trail of boot-sized craters that runs towards them and ends halfway. {victim} rolls a bolt across. Four seconds later the floor strikes every spot it touched, in order, hard enough to shake the walls.',
        swap: ['rope', { id: 'ask', label: 'Look for ground it has already broken', check: { skill: 'scout', diff: 0, tags: ['hazard'], harm: 'light' }, on: {
          success: { text: '{lead} tries it with bolts: a crater never answers twice. From one to the next there is a way across, and four crates come out along it.', fx: [['pay', 'supply', 1]] },
          failure: { text: 'Nearly every crater has had its answer. {lead} finds the one that was still waiting.' } } }] },
    ],
  },

  // ---- anywhere at all -----------------------------------------------------------------------------------------
  {
    id: 'any_shelf', title: 'Fair exchange', tier: [1, 4], tags: ['trade', 'talk'],
    text: 'The wall has two hollows. Put a thing in the left one, and a light examines it, and the right one offers something of the same value. {victim} tries a broken compass. The light stays on it for a long time, and offers a torch that burns without fuel. "It was my father\'s," says {victim}, and takes the compass back.',
    also: [{ when: ['choice', 'clog', 'cut'], text: 'Then it draws a small wooden shoe in the air, whole, the way it was before you cut it. You have told nobody here about that.' }],
    options: [
      { id: 'leave', label: 'Give it something you will miss', then: { text: 'It reads in a thing how long it has been carried, and by whom. The left hollow closes. What comes out is worth a good deal more, and nobody feels like saying so.', fx: [['toll', 0.45], ['pay', 'supply', 0.6], ['kit', 'random'], ['deed', 'trade']] } },
      { id: 'good', label: 'Argue with it about the price', check: { skill: 'accord', diff: 1, tags: ['trade', 'talk'], harm: 'light' }, on: {
        success: { text: '{lead} tells it where the thing has been, and what it was needed for there. The light goes over it once more, slowly. Then the right hollow opens again, wider.', fx: [['pay', 'supply', 0.9], ['kit', 'random']] },
        failure: { text: 'It checks the story by shining its light through {lead}. In there it finds several things that {lead} had put away, and makes an offer for them.' } } },
      { id: 'one_what', label: 'Find the flaw in how it counts', check: { skill: 'lore', diff: 2, tags: ['law'], harm: 'normal' }, on: {
        success: { text: 'It pays for age. {lead} bends down and gives it a handful of dust, which is four billion years old. The wall works on that for an hour. Then it opens everything it has.', fx: [['pay', 'supply', 1.6]] },
        failure: { text: '{lead} offers it its own left hollow. It considers that, finds it correct, and takes possession, with {lead}\'s arm still inside.' } } },
    ],
    variants: [
      { text: 'Thousands of customers have left a handprint here, and no two had the same kind of hand. The wall trades. What you put in its left hollow is examined by a light, and the right one offers something of equal worth. But the right one has jammed. The light keeps going from you to the damage, and back.',
        swap: ['good', { id: 'mend', label: 'Repair the side that has jammed', check: { skill: 'craft', diff: 1, tags: ['tech'] }, on: {
          success: { text: '{lead} frees the slide. Behind it is everything the wall still owed to customers who gave up waiting. They have been dead for centuries, so it decides on {lead}.', fx: [['pay', 'supply', 0.8], ['kit', 'random']] },
          failure: { text: 'The slide comes free. There are a few centuries of pressure behind it, and {lead} in front.' } } }] },
      { text: 'GIVE, says the wall in letters of light, trying one script after another until it reaches ours. It has a hollow on the left for what you bring, and one on the right for what it thinks that is worth. "Who decides?" asks {victim}. I DO, says the wall. And then, in smaller letters, HANDS WANTED.',
        swap: ['leave', { id: 'mind', label: 'Be its hands for a day', then: { text: 'Behind the wall the store goes on for kilometres. {other} carries this to there and that to here, following a spot of light, until it goes out. It pays to the second.', fx: [['pay', 'supply', 0.6], ['strain', 'other', 1]] } }] },
    ],
  },
  {
    id: 'any_ear', title: 'A bridge of dust', tier: [1, 4], tags: ['tech'],
    nodes: {
      start: {
        text: 'A machine at the edge of the shaft holds one deep note. Dust rises out of the dark, hangs there, and locks together into a bridge. While the note is steady you can walk on it. It is not very steady. Two hundred paces off, on the far side, lies an unopened cargo container.',
        options: [
          { id: 'split', label: 'One of you steadies it, another crosses', need: ['team', '>=', 2], why: 'It takes two.', check: { skill: 'lore', diff: -1, tags: ['tech'], harm: 'light', apart: true }, on: {
            success: { text: 'Two of the controls matter, {lead} finds, and each of them undoes the other. Out over the shaft the dust turns as hard and grey as slate.', fx: [['pay', 'supply', 0.7]], goto: 'open' },
            failure: { text: '{lead} can hold it for nine seconds. Then it slips, and for one second there is no bridge, only dust. Then nine seconds again.', goto: 'half' } } },
          { id: 'fool', label: 'Look for a setting that holds by itself', check: { skill: 'lore', diff: 0, tags: ['tech'], harm: 'light' }, on: {
            success: { text: 'There are twenty settings, and the last one needs nobody. {lead} lets go of the machine, walks out over the dark, and jumps up and down on it. Then all of you go.', fx: [['pay', 'supply', 1]] },
            failure: { text: 'The last setting needs nobody, for about a minute. {lead} is well out over the shaft when the minute ends. The rope holds.' } } },
          { id: 'shoulder', label: 'Climb down the shaft and up the other side', check: { skill: 'force', diff: -1, tags: ['hazard'], harm: 'light' }, on: {
            success: { text: '{lead} goes down on one rope and up on another, and the cargo comes back the same way. Halfway down there is a ledge with seven doors, all shut, all lit from behind.', fx: [['pay', 'supply', 1.2]] },
            failure: { text: 'The walls of the shaft are made of the same dust. They are solid as long as they can hear the note.' } } },
        ],
      },
      open: {
        text: 'It hums under your boots. When the note wavers you sink in to the ankles, and are pushed up again. A long way down small lights are moving, in rows, all in one direction.',
        options: [
          { id: 'carry', label: 'Bring the cargo over, load by load', check: { skill: 'force', diff: -1, tags: ['hazard'], harm: 'light', apart: true }, on: {
            success: { text: '{lead} learns to walk on the note and stand still when it breaks. It takes six trips. During the last one, the lights below have stopped, and are looking up.', fx: [['pay', 'supply', 1.1]] },
            failure: { text: 'It breaks off with {lead} in the middle, carrying a crate. When it comes back {lead} is holding on to the edge of it, by one hand, without the crate.' } } },
          { id: 'nearest', label: 'Take one crate and come straight back', then: { text: 'One crate, two hundred paces, and no looking down. You call out that it is done. The note stops, the bridge falls, and nobody hears it reach the bottom.', fx: [['pay', 'supply', 0.45]] } },
        ],
      },
      half: {
        text: 'Nine seconds of bridge, one second of nothing. The far side is two hundred paces off. Whoever crosses will be in the air a good many times, and the dust will have to be back before they are.',
        options: [
          { id: 'duck', label: 'Cross it, and jump at every gap', check: { skill: 'scout', diff: -1, tags: ['hazard'], harm: 'light', apart: true }, on: {
            success: { text: '{lead} counts aloud, jumps on nine, and lands on dust that has only just made up its mind. Two crates come back in the same way, thrown ahead.', fx: [['pay', 'supply', 0.7]] },
            failure: { text: '{lead} jumps on nine. This time it is a long second.' } } },
          { id: 'reach', label: 'Hook one crate from this side', then: { text: 'It takes thirty throws, and then nine seconds to drag it all the way over. The dust that comes with it will not settle. It keeps trying to be a bridge.', fx: [['pay', 'supply', 0.4]] } },
        ],
      },
    },
    variants: [
      { text: 'You feel the note through your boots before you see the machine. It stands at the edge of a shaft that has no floor. When it hums, dust climbs out of the dark and sets as hard as stone, all the way across. When it falters, the dust falls. On the other side somebody has left a sealed cargo container.',
        swap: ['shoulder', { id: 'pipe', label: 'Take the machine across with you', check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'light' }, on: {
          success: { text: '{lead} cuts it off its stand and straps it on. Now the bridge begins under {lead}\'s boots, ends five steps ahead, and goes wherever {lead} goes.', fx: [['pay', 'supply', 1.2]] },
          failure: { text: 'Strapped to {lead}, it works perfectly. It works on all the dust there is, including what has got into {lead}\'s suit.' } } }] },
      { text: 'Whoever crossed here last wrote sixteen settings on the machine, and crossed out fifteen. It hums, and the hum lifts dust out of the shaft and makes a bridge of it, for as long as the note is right. Halfway across a boot is standing in the air, upright, on nothing. Beyond it is their cargo.',
        also: [{ when: ['dead', 'maud'], text: 'Maud would have heard which one it was without trying any.' }],
        swap: ['fool', { id: 'list', label: 'Use the one they did not cross out', check: { skill: 'lore', diff: 0, tags: ['tech'], harm: 'light' }, on: {
          success: { text: 'It was the right one, {lead} works out. There was nothing wrong with it but the weight they put on it. You go over one at a time, and carry very little.', fx: [['pay', 'supply', 1]] },
          failure: { text: 'They had not crossed it out because nobody came back to do it. {lead} realises that some way out from the edge.' } } }] },
    ],
  },
  {
    id: 'any_letter', title: 'Eleven seconds', tier: [1, 4], tags: ['talk'],
    nodes: {
      start: {
        text: 'The woman in the relay station has not slept for four days. She plays it to you: eleven seconds of noise from deep space, over and over, with a ship\'s call sign in it. "Everybody I have is on that ship," she says. "I can hear that it is them. I cannot hear what they are saying."',
        also: [{ when: ['done', 'notice'], text: 'It does not end with the health of the Regnant. You notice that you were waiting for it.' }],
        options: [
          { id: 'aloud', label: 'Decode it aloud, as it comes in', check: { skill: 'accord', diff: 0, tags: ['talk'] }, on: {
            success: { text: '{lead} says each word as it comes out of the noise. Engines lost. Coming home the slow way. Six of seven. She holds on to the desk, and asks to hear it again.', fx: [['pay', 'influence', 1.3]] },
            failure: { text: '"Engines lost," says {lead}. "Six of," and stops, too late. There are seven people on that ship. She has been watching {lead}\'s face the whole time.' } } },
          { id: 'first', label: 'Decode it alone before you speak', check: { skill: 'lore', diff: 0, tags: ['talk'], harm: 'strain' }, on: {
            success: { text: 'They have lost their engines, and are drifting home. It will take them nineteen years. Six of the seven are alive. {lead} goes through the list of names twice.', goto: 'knows' },
            failure: { text: '{lead} gets a ship out of it, a course, and the word "six". Where the names should be there is only noise.', goto: 'half' } } },
          { id: 'eat', label: 'Give her power, and decode it together', then: { text: 'With your cells her receiver hears twice as well. She does the tuning, and you write. She says every name aloud before it is complete, up to the one that does not come.', fx: [['toll', 0.25], ['pay', 'influence', 0.8]] } },
        ],
      },
      knows: {
        text: '"You have it," she says. "I can see that you do." Beside the receiver she has written seven names on the wall. The one that is missing from the message is at the top.',
        options: [
          { id: 'date', label: 'Tell her all of it, that name first', check: { skill: 'accord', diff: -2, tags: ['talk'] }, on: {
            success: { text: 'The name, then the nineteen years. After a time she turns the dish to where they will be coming from. Every ship that passes will hear from her who you are.', fx: [['pay', 'influence', 1.15], ['deed', 'honesty']] },
            failure: { text: '{lead} says the name. She nods, and thanks you, and puts the headphones back on. Nothing that {lead} says after that gets through.', fx: [['deed', 'honesty']] } } },
          { id: 'last', label: 'Say they are coming, and stop there', then: { text: 'Nineteen years. She can do nineteen years, she says. She begins to work out how old they will be, all seven of them, and you help her with the sums.', fx: [['pay', 'influence', 0.6], ['deed', 'deceit']] } },
        ],
      },
      half: {
        text: '"Just say it," she says. "I have had four days to think of worse." There are seven names on the wall beside her receiver, and she has moved so that she cannot see them.',
        options: [
          { id: 'guess', label: 'Tell her what you have, and what you guess', check: { skill: 'accord', diff: 2, tags: ['talk'] }, on: {
            success: { text: 'A ship, a course, and six. {lead} does not make it any better than it is. She turns round to the names, and thinks, and lays a finger on one. She is probably right.', fx: [['pay', 'influence', 1], ['deed', 'honesty']] },
            failure: { text: 'Six of them are alive, {lead} guesses. She asks what makes {lead} so sure that it is not six dead. She truly wants to know, and there is no answer.' } } },
          { id: 'teach', label: 'Leave her your decoder, and show her how', then: { text: 'By morning she can work it without you. You are at the airlock when the eleven seconds begin again, and she holds up one hand for silence.', fx: [['pay', 'influence', 0.4]] } },
        ],
      },
    },
    variants: [
      { text: '"You have a decoder," says a woman none of you has ever met, and pulls you into a relay station the size of an airlock. Her receiver is playing eleven seconds of noise. "That is my ship. Seven people. They have been telling me something for four days, and I do not have the key."',
        swap: ['eat', { id: 'answer', label: 'Decode it with her, and send an answer', then: { text: 'Engines lost. Six of seven. Nineteen years. Her answer takes all the power you have brought. It is four words long, and it will be a year on its way.', fx: [['toll', 0.25], ['pay', 'influence', 0.8]] } }] },
      { text: 'Seven names are painted on the wall of the relay station. A woman sits with her back to them, listening. Eleven seconds of static, a ship\'s call sign, eleven seconds of static. She has tried every key she owns. When she turns round she does not ask who you are. She asks what you can decode.',
        also: [{ when: ['choice', 'neighbours', 'kept_dark'], text: 'Not so long ago you left something out of a report yourselves.' }] },
    ],
  },
  {
    id: 'any_ladle', title: 'Iron dust', tier: [1, 4], tags: ['talk'],
    nodes: {
      start: {
        text: 'Iron dust rises from the ground, and stands up as {victim}. It has the height, the suit, even the scratch across the visor. When {victim} lifts a hand, so does it. Then it falls apart, gets up again as {other}, and waits. There is a mind in there, says the scanner. It would like to begin.',
        also: [{ when: ['lost', '>=', 1], text: 'For one second it is somebody who did not come home. None of you has told it about that.' }],
        options: [
          { id: 'try', label: 'Talk to it with your hands', check: { skill: 'accord', diff: 0, tags: ['talk'] }, on: {
            success: { text: 'Us, {lead} shows it. Far away. Hungry. The dust becomes each of them in turn, faster and faster, and then it becomes an arrow. It points to a store that has been shut for centuries.', fx: [['pay', 'supply', 1.3]] },
            failure: { text: '{lead} makes a sign for "friend". It makes the same sign back, with four hands, then with twenty, and closes in from all sides to see if that is right.' } } },
          { id: 'look', label: 'Watch for what it gets wrong', check: { skill: 'lore', diff: 0, tags: ['ruin'], harm: 'strain' }, on: {
            success: { text: 'It has your faces and the way you walk. But every hand it makes has six fingers. It learned hands from somebody else, says {lead}.', goto: 'seen' },
            failure: { text: 'It gets nothing wrong at all. After the third time {lead} is no longer certain which of you is standing where.', goto: 'unseen' } } },
          { id: 'put_in', label: 'Feed it from a spare power cell', then: { text: 'It was starving. It pours itself round the cell and stands up again, sharp in every crease. Then it draws you a map, and at the end of the map is a store.', fx: [['toll', 0.25], ['pay', 'supply', 0.8], ['deed', 'mercy']] } },
        ],
      },
      seen: {
        text: 'It stands before you as {other}, and holds up a hand with six fingers. It looks at that hand. Then it looks at yours.',
        options: [
          { id: 'more', label: 'Hold still, and let it count yours', check: { skill: 'accord', diff: -2, tags: ['talk'] }, on: {
            success: { text: 'Five. It corrects itself, and then shows {lead} everybody it has ever met, life-size, walking past: thirty kinds of people. All of the last ones are running.', fx: [['pay', 'insight', 1.15]] },
            failure: { text: 'It wants to know how the thing is built. It closes round {lead}\'s hand to find out, and it is very strong, and very thorough.' } } },
          { id: 'who_now', label: 'Ask to see the ones with six fingers', then: { text: 'Three tall figures of dust walk away from you, set down something heavy, look back once, and fall apart. You go and dig on that spot.', fx: [['pay', 'supply', 0.55]] } },
        ],
      },
      unseen: {
        text: 'Now there are two of {other}. Both of them look at you, and both lift their shoulders. One of them is made of iron.',
        options: [
          { id: 'busy', label: 'Say your names to it, one by one', check: { skill: 'accord', diff: 2, tags: ['talk'] }, on: {
            success: { text: 'It says {lead}\'s back, in a voice like gravel. So that is what they are for. For the next two hours it recites every name that it has ever heard and not understood.', fx: [['pay', 'insight', 1.1]] },
            failure: { text: 'It says {lead}\'s name from all sides at once, louder every time. It has noticed that this makes {lead} turn round.' } } },
          { id: 'corner', label: 'Let it follow you, and copy everything', then: { text: 'All day it walks beside {other}, and does what {other} does, half a second later. When you find something and start to dig, there are twice as many of you.', fx: [['pay', 'supply', 0.5], ['strain', 'other', 1]] } },
        ],
      },
    },
    variants: [
      { text: 'The footprints fill up again. Then they stand up. Out of iron dust as fine as smoke come boots, legs, a suit, and a visor with the same scratch as {victim}\'s. The figure takes one step, loses its shape, and starts again from the boots. The scanner says that it is alive, and alone, and very weak.',
        swap: ['put_in', { id: 'carry', label: 'Stand still for it until it has you right', then: { text: '{other} stands with both arms out for half the night, while it walks round and round and corrects itself. When it has the face, it goes and brings you what its last visitors left.', fx: [['pay', 'supply', 0.65], ['strain', 'other', 1], ['deed', 'mercy']] } }] },
      { text: '"I am over here," says {victim} on the radio. Then who is that, ten metres ahead, in {victim}\'s suit, waving? You turn your lamps on it. It is made of iron dust from head to foot, and it goes on waving, a little better each time. Behind it more of the dust is getting up.' },
    ],
  },
  {
    id: 'any_tune', title: 'All channels', tier: [1, 3], tags: ['tech'],
    text: 'An emergency beacon has been calling on every channel for three hundred years. This close your radios carry nothing else, and you can feel it in your teeth. It belongs to a lifeboat, sealed, with full stores. Its hatches will not open until somebody confirms that the rescue has arrived.',
    also: [{ when: ['lasting', 'promise'], text: 'You gave the Stillwrights your word about noise. This is not yours. That would be hard to explain.' }],
    options: [
      { id: 'hold', label: 'Tear the beacon off its mount', check: { skill: 'force', diff: -1, tags: ['tech'] }, on: {
        success: { text: 'It comes away with a metre of cable, still screaming, and then it is quiet. After three hundred years nobody here is asking for help. The hatches let go, one after another.', fx: [['pay', 'supply', 1]] },
        failure: { text: 'The mount was built to survive a crash at full speed. It survives {lead}.' } } },
      { id: 'coin', label: 'Build the signal it is waiting for', check: { skill: 'craft', diff: 1, tags: ['tech'], harm: 'light' }, on: {
        success: { text: 'RESCUED, sends {lead}, in a code as old as the boat, loud enough for the whole system. The beacon stops in mid word. Inside are fifty seats, and nobody has ever sat in them.', fx: [['pay', 'supply', 1.2], ['echo', 1]] },
        failure: { text: 'It hears something that is very nearly an answer, and turns up its power to catch the rest. {lead} is holding the aerial.' } } },
      { id: 'bear', label: 'Cut into the stores, and put up with it', then: { text: 'It takes three hours. By the time you are out of range, with clear radios and full packs, {victim} is still answering it.', fx: [['pay', 'supply', 0.6], ['strain', 'victim', 1]] } },
    ],
    variants: [
      { text: 'You can only talk by hand here. Every channel is full of one word, three hundred years old and as loud as on the first day. A lifeboat is sending it, with its stores full and its hatches locked. It wants to be told that help has come, and has strict ideas about how that is said.',
        swap: ['coin', { id: 'twelfth', label: 'Work out what the word means', check: { skill: 'lore', diff: 1, tags: ['tech'], harm: 'light' }, on: {
          success: { text: 'It means "how many". It wants to know how many were saved. {lead} looks through the window at fifty clean seats, and sends the truth. The beacon stops, and the hatches open.', fx: [['pay', 'supply', 1.2], ['echo', 1]] },
          failure: { text: 'It means "how many". Fifty, says {lead}, for fifty seats. It checks. Then it begins again, much louder, and on {lead}\'s channel only.' } } }] },
      { text: '{victim} has taken the headset off, and can still hear it. The call comes through metal and through bone, on every channel at once. A lifeboat is making it. It was launched three hundred years ago with full stores, locked hatches, and nobody on board, and it is still waiting for a rescuer that it can believe in.',
        swap: ['hold', { id: 'behind', label: 'Crawl in behind it and cut the power', check: { skill: 'scout', diff: -1, tags: ['tech'] }, on: {
          success: { text: 'Between the hull and the beacon there is a gap, made for somebody thinner. {lead} gets one arm round the corner, and finds the switch. In the silence the hatches fall open.', fx: [['pay', 'supply', 1]] },
          failure: { text: 'Between the hull and the beacon there is a gap. It is louder in there than anything has a right to be. {lead} comes out again on hands and knees.' } } }] },
    ],
  },
  {
    id: 'any_cup', title: 'Up to the shoulder', tier: [1, 4], tags: ['lattice'],
    text: 'Beside the small transit gate stands a basin full of cold light. Put a hand in, and you feel something beat against it, and below that something else. They are gates, says {victim}. All of them. The near ones are as strong as your own pulse. It is a deep basin, and its edge has been worn down by shoulders.',
    also: [{ when: ['silent', '>=', 1], text: 'Near the bottom there are places where your fingers expect a beat, and nothing comes.' }],
    options: [
      { id: 'near', label: 'Reach in as far as the wrist', check: { skill: 'lore', diff: -3, tags: ['lattice'], harm: 'light', price: 'strain' }, on: {
        success: { text: '{lead} counts the gates of this system, how often they open, and for how long. One of them opened an hour ago. That was not you.', fx: [['pay', 'insight', 0.7]] },
        failure: { text: '{lead} finds a pulse, close by and very quick. It is a while before {lead} understands that there is somebody else\'s hand in there.' } } },
      { id: 'far', label: 'Reach in as far as the elbow', check: { skill: 'lore', diff: 0, tags: ['lattice'] }, on: {
        success: { text: 'Other stars, fainter beats. {lead} holds on to one of them until it comes apart into seven, and that is an address. When {lead} lets go, it holds on a moment longer.', fx: [['pay', 'insight', 0.7], ['chords', 1]] },
        failure: { text: 'There is a current down there. It takes {lead} by the arm, and beats, and beats, until the others get hold of the rest of {lead.them} and pull.' } } },
      { id: 'end', label: 'Reach in to the shoulder, for the rim', check: { skill: 'lore', diff: 2, tags: ['lattice'], harm: 'heavy' }, on: {
        success: { text: 'At the very bottom {lead} feels one beat, another, and then nothing, smooth and cold, like the side of a glass. {lead} keeps still for an hour, to be certain. It is moving.', fx: [['pay', 'insight', 2.1]] },
        failure: { text: 'When they get {lead} out, the arm is white to the shoulder, and has a pulse that is not {lead}\'s. It is an hour before {lead} knows anybody.' } } },
    ],
    variants: [
      { text: 'Somebody has cut instructions into the wall beside the transit gate: a hand, a basin, an arm. The basin is here. It is full to the brim with cold light, and when {victim} dips a finger in, something is beating in there. It is a gate. Under it beats another. Somewhere further down, you realise, is ours.',
        swap: ['near', { id: 'hello', label: 'Tap on the nearest one, and wait', check: { skill: 'accord', diff: -3, tags: ['talk'], harm: 'light' }, on: {
          success: { text: '{lead} taps twice. On the next planet something taps back. Beat by beat it wants to know how many you are, how you breathe, and if it is dark where you are too.', fx: [['pay', 'insight', 0.7]] },
          failure: { text: '{lead} taps. Everything in the basin stops for one second, near and far, as if it had turned its head. Then it all beats at once, up {lead}\'s arm.' } } }] },
      { text: 'The light in the basin does not spill when you knock against it. {victim} puts one hand in, starts to count aloud, and stops, because there are too many. Each of them is a gate: a beat against the fingers, strong if it is near, faint if it is far. {victim} cannot find a bottom to it.' },
    ],
  },
  {
    id: 'any_post', title: 'Eight seconds left', tier: [1, 4], tags: ['tech'],
    nodes: {
      start: {
        text: '{victim} touches a scorched flight recorder, and the bridge of a starship stands round you, life-size, made of light. Its crew walk through you to their posts. An alarm begins. After twelve seconds everything goes out, and the recorder is glowing a dull red. There is more on it. It will not survive being played for long.',
        also: [{ when: ['choice', 'clog', 'sworn'], text: 'The pilot was swearing in a language you have learned to recognise. It is the one they speak in Haven.' }],
        options: [
          { id: 'pull', label: 'Play the next part', check: { skill: 'craft', diff: -2, tags: ['tech'], harm: 'light', price: 'strain' }, on: {
            success: { text: '{lead} feeds it power a drop at a time. The crew are shouting now, without a sound. In the window behind them a planet is coming up, much too fast.', fx: [['pay', 'insight', 0.75], ['echo', 1]], goto: 'second' },
            failure: { text: 'It does not like {lead}\'s power cell. For a moment the fire on the bridge is no longer made of light.' } } },
          { id: 'rings', label: 'Read the instruments over their shoulders', check: { skill: 'lore', diff: 0, tags: ['tech'], harm: 'light' }, on: {
            success: { text: '{lead} stands inside the navigator, and reads the panel through her eyes before it fades. Seven symbols, set by hand, in a hurry. It is the address of a gate.', fx: [['pay', 'insight', 0.5], ['chords', 1]] },
            failure: { text: '{lead} bends down to read the last value just as the panel blows up. The recorder plays that with everything it has.' } } },
        ],
      },
      second: {
        text: 'The casing ticks with heat. One of the crew has turned her back on the window. She is looking at the exact place where you are standing.',
        options: [
          { id: 'pull_two', label: 'Play on', check: { skill: 'craft', diff: 0, tags: ['tech'], price: 'strain' }, on: {
            success: { text: 'Now there is sound as well. None of them is trying to pull up. They are pushing the ship down with all their strength, towards something bright, and one of them is laughing.', fx: [['pay', 'insight', 0.75], ['echo', 1]], goto: 'third' },
            failure: { text: 'The heat comes straight through {lead}\'s gloves. The recorder rolls away, and plays the same half second over and over until it is empty.' } } },
          { id: 'read', label: 'Stop, and write down what you saw', then: { text: 'Between you there were seven faces, two alarms and a date. No two of you saw the same date.' } },
        ],
      },
      third: {
        text: 'White light is leaking from the seams. There are eight seconds left on it. On the bridge everybody has let go of the controls, and is holding on to somebody else.',
        options: [
          { id: 'pull_three', label: 'Play the last eight seconds', check: { skill: 'craft', diff: 2, tags: ['tech'], price: 'strain' }, on: {
            success: { text: 'There is a gate down there, open, and far too small. The ship goes in, all of it. Then you are standing on bare ground, and {lead} is holding a melted box.', fx: [['pay', 'insight', 0.9], ['echo', 1]] },
            failure: { text: 'Seven seconds. Then it goes up in white fire. {lead} was nearest and may have seen the eighth, and will not say.' } } },
          { id: 'wedge', label: 'Let it cool, and leave the end alone', then: { text: 'It fades from white to red to grey. All the way back you look about for the wreck of that ship. There ought to be one.' } },
        ],
      },
    },
    variants: [
      { text: 'One moment {victim} is picking up a black box, and the next you are all on the bridge of a starship. It is made of light, life-size, with a crew that walks straight through you and an alarm that has no sound. It lasts for twelve seconds. The box is hotter than it was. It is not finished.',
        swap: ['rings', { id: 'follow', label: 'Follow the one who leaves the bridge', check: { skill: 'scout', diff: 0, tags: ['ruin'], harm: 'light' }, on: {
          success: { text: '{lead} keeps up with a running figure of light, out across the real ground, to a place where it kneels and hides something. The figure goes out. What it hid is still there.', fx: [['pay', 'insight', 1.1]] },
          failure: { text: '{lead} runs after a figure of light, with both eyes on its back. The figure has no need to look where it is going.' } } }] },
      { text: 'Red light on all sides, and people running through you as if you were not there. It takes you a moment to see that it is they who are not there. All of this is coming out of a flight recorder at {victim}\'s feet, scorched black and already hot. After twelve seconds it stops. It has stopped in the middle.' },
    ],
  },
  {
    id: 'any_window', title: 'Forty questions', tier: [1, 4], tags: ['law', 'talk'],
    nodes: {
      start: {
        text: 'A Reign customs post: one lamp, one officer. Behind him an energy field closes off the tribute store, and to register a visitor he has to lower it. It stays down for as long as the questions last. He has forty of them. He has been here alone for three years. "Species?" he begins, and his voice cracks.',
        also: [
          { when: ['choice', 'hand', 'taken'], text: 'There have been no new orders for weeks. He reads the old ones aloud every morning, to keep his collar calm.' },
          { when: ['choice', 'amerce', 'shaken'], text: 'Legate Amerce was here, he says. She asked him how old the signature on his orders was. He has not slept since.' },
        ],
        options: [
          { id: 'split', label: 'One of you answers, another goes inside', need: ['team', '>=', 2], why: 'It takes two.', check: { skill: 'accord', diff: -1, tags: ['law', 'talk'], harm: 'light', apart: true }, on: {
            success: { text: '{lead} answers in full, with examples. Behind the officer the field sinks into the ground. He does not look round. He is taking some care not to.', fx: [['pay', 'supply', 0.7]], goto: 'hers' },
            failure: { text: '{lead} answers no to the first thirty, to be helpful. It saves a lot of time, and time was what you needed.', goto: 'late' } } },
          { id: 'coat', label: 'Ask him how he has managed out here', check: { skill: 'accord', diff: 0, tags: ['talk'] }, on: {
            success: { text: 'It is not on his form, and he answers it for an hour. Then he lowers the field himself, tells {lead} which shelves are never inspected, and goes to look at the wall.', fx: [['pay', 'supply', 1]] },
            failure: { text: 'He begins to tell {lead}. His collar turns red, and so does every light in the post. {lead} is standing nearest to the door that slams.' } } },
          { id: 'back_door', label: 'Break in from behind while he reads', check: { skill: 'scout', diff: 0, tags: ['stealth'] }, on: {
            success: { text: 'The field has four sides, and only three projectors. {lead} goes in by the fourth, empties two shelves, and pulls the rest forward so that they look full.', fx: [['pay', 'supply', 1.5], ['deed', 'theft']] },
            failure: { text: 'On the fourth side there is no field. There is a gun on a swivel, very old, that wakes up, finds {lead}, and has not forgotten how.', fx: [['deed', 'theft']] } } },
        ],
      },
      hers: {
        text: 'The field is down. Shelves rise into the dark, and everything on them has a tag: a planet, a date, and what is still owing. Through the wall you hear the questions. He has reached number nineteen.',
        options: [
          { id: 'race', label: 'Run for the good shelves at the back', check: { skill: 'scout', diff: -1, tags: ['hazard'], harm: 'light', apart: true }, on: {
            success: { text: '{lead} is outside again, with both arms full, at number thirty-nine. The fortieth is whether you have anything to declare.', fx: [['pay', 'supply', 1.1]] },
            failure: { text: 'Forty comes sooner than it should. The field rises out of the ground, and {lead} is halfway across the line.' } } },
          { id: 'stroll', label: 'Take the nearest crate and walk out', then: { text: 'You are back by number twenty-four. He asks the other sixteen as well, slowly. Some of them are not on the form.', fx: [['pay', 'supply', 0.5]] } },
        ],
      },
      late: {
        text: 'He is at number thirty-four. Behind him the field has begun to flicker, a hand\'s width above the ground. It knows the form as well as he does.',
        options: [
          { id: 'race_late', label: 'Run in, and take what you can reach', check: { skill: 'scout', diff: -1, tags: ['hazard'], harm: 'light', apart: true }, on: {
            success: { text: 'Two crates. The field is already knee high when {lead} jumps it, because the officer is asking, for the third time, how to spell the last answer.', fx: [['pay', 'supply', 0.7]] },
            failure: { text: 'Six questions, and five of them are yes or no. The field comes up with {lead} in the doorway.' } } },
          { id: 'describe', label: 'Stay, and answer the rest properly', then: { text: 'You are the first visitors he has completed. There is an allowance for that, in power cells, and he counts it out to you twice.', fx: [['pay', 'supply', 0.4]] } },
        ],
      },
    },
    variants: [
      { text: '"Please stay where you are," says the officer. "I have lowered the field for you. It rises when the form is finished." This is a Reign customs post, and he is all of it. In front of him are forty questions, behind him the open doors of the tribute store. His hands are shaking. He is at number two.',
        also: [{ when: ['choice', 'hand', 'taken'], text: 'There have been no new orders for weeks. He reads the old ones aloud every morning, to keep his collar calm.' }],
        swap: ['back_door', { id: 'potato', label: 'Forge an order to release the goods', check: { skill: 'craft', diff: 0, tags: ['law'] }, on: {
          success: { text: '{lead} copies the signature from his own standing orders, exact to the hair. He lays the two side by side. "They are always exactly the same," he says slowly, and opens the store.', fx: [['pay', 'supply', 1.5], ['deed', 'deceit']] },
          failure: { text: 'He holds it up to the lamp. "I am so sorry," he says. "I have to," and he presses the alarm. {lead} is on the wrong side of the desk.', fx: [['deed', 'deceit']] } } }] },
      { text: 'By the rules of the Reign, the field behind him stays down for as long as he is asking questions. Behind it is the tribute of fourteen planets. In front of it sits an officer of about twenty, alone, in his dress uniform. He has put it on for you. He has forty questions, and reads the first one twice.' },
    ],
  },
  {
    id: 'any_chain', title: 'Point of reference', tier: [1, 4], tags: ['law', 'talk'],
    text: 'A grey sphere, as big as a head, floats up to you and stops. It is measuring {world} for the Reign. A red line runs out from it across the ground, and whatever the line has passed over is listed, valued and taxed. DO NOT MOVE, says the sphere. YOU ARE THE POINT OF REFERENCE.',
    also: [
      { when: ['choice', 'standing', 'tenant'], text: 'It has your number already. It reads it out to you, as a courtesy.' },
      { when: ['choice', 'standing', 'keeper'], text: 'For your own planet it has one word on file, KEEPER. The entry keeps blinking. It has no rule for that.' },
      { when: ['choice', 'amerce', 'fooled'], text: 'It measures everything twice. Somebody once gave a Legate a false list.' },
    ],
    options: [
      { id: 'still', label: 'Stand still until it has finished', then: { text: 'It needs all day, and it is accurate to the millimetre. Points of reference are entitled to a copy. Yours shows everything on {world} that nobody has ever come back for.', fx: [['pay', 'supply', 0.55], ['deed', 'honesty'], ['opinion', 'escheat', 3, 'stood still for a survey']] } },
      { id: 'drift', label: 'Move a little whenever it looks away', check: { skill: 'scout', diff: 0, tags: ['stealth', 'law'] }, on: {
        success: { text: 'One step here, two steps there. On the finished map there is a strip of {world}, some kilometres long, that belongs to nobody. {lead} knows what is standing in it.', fx: [['pay', 'supply', 1.4], ['deed', 'deceit']] },
        failure: { text: 'At the end it checks its point of reference. Everything is four steps out. The red line comes back, much narrower and brighter, and stops on {lead}.', fx: [['deed', 'deceit']] } } },
      { id: 'against', label: 'Ask what it checks its results against', check: { skill: 'lore', diff: 1, tags: ['law'] }, on: {
        success: { text: 'THE LAST SURVEY. It shows {lead} that as well, a thousand years old. There is a gate on it which is not on the new one. NOT MISSING, says the sphere. CORRECTED.', fx: [['pay', 'insight', 0.7], ['chords', 1]] },
        failure: { text: 'THE LAST SURVEY. And what was that one checked against? {lead} asks this twenty times. The twenty-first answer is a flash that leaves nothing to look at.' } } },
    ],
    variants: [
      { text: 'HOLD STILL, says something behind you. It is a grey sphere with one lens, floating, and it is surveying {world} for the Reign. All that it lists will be taxed. For two hundred years its point of reference was a rock. The rock has moved four millimetres, it says, and could not be fined. So now it is you.',
        also: [{ when: ['choice', 'standing', 'keeper'], text: 'For your own planet it has one word on file, KEEPER. The entry keeps blinking. It has no rule for that.' }],
        swap: ['still', { id: 'better_stone', label: 'Build it a better point of reference', then: { text: '{other} puts up a mast, gets it dead straight, and fixes a lamp to the top. The sphere circles it, twice, and forgets to ask what the rest of you are carrying away.', fx: [['pay', 'supply', 0.6], ['strain', 'other', 1]] } }] },
      { text: 'A red line comes over the ground towards you at walking pace. Where it has been, a small number floats above everything: the wreckage, the stones, your packs. Behind it hovers a grey sphere with the mark of the Reign. DO NOT MOVE, it says, and stops at {victim}. A number appears. It is not a very high one.',
        also: [{ when: ['choice', 'amerce', 'fooled'], text: 'It measures everything twice. Somebody once gave a Legate a false list.' }],
        swap: ['drift', { id: 'link', label: 'Offer to clean it, and shorten its metre', check: { skill: 'craft', diff: 0, tags: ['tech', 'law'] }, on: {
          success: { text: 'While the lens is out {lead} finds the crystal that tells it how long a metre is, and files it. From now on every planet it measures will owe a little less.', fx: [['pay', 'supply', 1.4], ['deed', 'deceit']] },
          failure: { text: 'It thanks {lead}, and measures {lead} once more. {lead} has grown. The red line stops moving, and starts to get hot.', fx: [['deed', 'deceit']] } } }] },
    ],
  },

  // ---- danger 2 and up -----------------------------------------------------------------------------------------
  {
    id: 'any_crates', title: 'Thirty collars', tier: [2, 4], tags: ['talk', 'law'],
    text: 'REPORT, says the heap of collars. REPORT. There are thirty of them, cut through, glowing red. Their owners sit round them in a circle with bare necks. Behind them lies a Reign freighter, its hold full of tribute. "We have stopped," says a woman. "We have not decided what comes next. Until then nobody touches the cargo."',
    also: [
      { when: ['choice', 'runaways', 'sheltered'], text: 'Then she hears where you are from. "You took in the two hundred and twelve," she says, and makes room.' },
      { when: ['choice', 'hand', 'taken'], text: 'The collars have had no other order for weeks. You know why. These people do not.' },
    ],
    options: [
      { id: 'dark', label: 'Slip into the hold while they watch the collars', check: { skill: 'scout', diff: 1, tags: ['stealth'] }, on: {
        success: { text: 'It is hard to look away from a thing that used to own you. Nobody turns round. {lead} takes the best of what six planets had to give.', fx: [['pay', 'supply', 1.6], ['deed', 'theft']] },
        failure: { text: 'The collars notice {lead} first. INTRUDER, they say, all thirty at once. Then thirty people who have had a very bad week stand up.', fx: [['deed', 'theft']] } } },
      { id: 'wages', label: 'Ask them whose cargo it is now', check: { skill: 'accord', diff: 0, tags: ['talk', 'law'], harm: 'strain' }, on: {
        success: { text: 'It was taken from six planets, says one. Then it goes back, says another. {lead} helps them to put that in writing. For taking the news round, you get a share.', fx: [['pay', 'supply', 1], ['deed', 'honesty']] },
        failure: { text: 'Then somebody has to say who collected it. Twenty-nine of them look at the thirtieth. It takes {lead} the rest of the day to get them all to sit down again.' } } },
      { id: 'soup', label: 'Share your rations, and ask what they know', then: { text: 'They have not eaten for two days. Afterwards they talk: routes, codes, and a list of systems where they are no longer sent. Nobody has ever told them why.', fx: [['toll', 0.35], ['pay', 'insight', 0.95], ['deed', 'mercy']] } },
    ],
    variants: [
      { text: 'Thirty people sit on the ground, each with a hand at the throat, where the collar was. The collars lie in the middle, cut through, still glowing, still ordering them to report. Their freighter is full of tribute for the Reign. They will not deliver it, and will not give it away. They landed here, and stopped.',
        also: [{ when: ['choice', 'hand', 'taken'], text: 'The collars have had no other order for weeks. You know why. These people do not.' }],
        swap: ['soup', { id: 'finish', label: 'Deliver it to the Reign yourselves, for pay', check: { skill: 'force', diff: 0, tags: ['trade'], harm: 'light' }, on: {
          success: { text: '{lead} carries it to the depot, load after load, past thirty people who say nothing. The depot pays at once, in full, and thanks {lead} by number.', fx: [['pay', 'supply', 1.4], ['opinion', 'escheat', 3, 'delivered their tribute'], ['opinion', 'quittance', -5, 'carried tribute for the Reign']] },
          failure: { text: 'After the ninth load {lead} can no longer close either hand. Nobody helps, and nobody laughs. The depot sends all of it back: INCOMPLETE.', fx: [['opinion', 'quittance', -5, 'carried tribute for the Reign']] } } }] },
      { text: 'What you took for a fire is a heap of collars, cut and still glowing. Thirty people sit round it, to be sure that it goes out. Behind them stands a Reign freighter with the tribute of six planets. "We carried it for years," says one. "Now we are guarding it. We do not know yet for whom."',
        also: [{ when: ['choice', 'runaways', 'sheltered'], text: '"You are the ones who took in the two hundred and twelve," says somebody, and the circle opens a little.' }],
        swap: ['dark', { id: 'below', label: 'Cut into the hold from underneath', check: { skill: 'craft', diff: 1, tags: ['stealth', 'tech'] }, on: {
          success: { text: '{lead} takes out one plate, then the cargo above it, and then puts the plate back. They will go on guarding that ship for days, with great courage.', fx: [['pay', 'supply', 1.6], ['deed', 'theft']] },
          failure: { text: 'The plate comes out, and all that was standing on it follows. {lead} is underneath, and thirty people have heard it.', fx: [['deed', 'theft']] } } }] },
    ],
  },
  {
    id: 'any_lot', title: 'Getting lighter', tier: [2, 4], tags: ['trade', 'law'],
    text: 'The Longtow trader hangs from the ceiling of her pod by four of her six limbs. The other two hold a sealed case. "My grandmother took it on board at fifty kilos," she says. "It has never been opened. Today it weighs nine. By our rules I have to tell you that." She names a price. It is high.',
    options: [
      { id: 'pay', label: 'Pay what she asks', then: { text: 'She weighs it once more in front of you, for the record. Eight point nine. Inside is a great deal of fine grey dust, and in the dust something that has not lost a gram.', fx: [['toll', 0.45], ['pay', 'insight', 0.55], ['relic', 'random'], ['deed', 'trade']] } },
      { id: 'down', label: 'Ask why she wants to be rid of it', check: { skill: 'accord', diff: 1, tags: ['trade'], harm: 'light' }, on: {
        success: { text: 'It hums at night, she admits, and lately her ship has begun to hum back. {lead} says nothing to that, and goes on saying nothing, and the price comes down by itself.', fx: [['pay', 'insight', 0.8], ['relic', 'random']] },
        failure: { text: 'She tells {lead} all of it, ninety years, night by night. By the end {lead} would give a good deal to be in another room. The case has started to hum.' } } },
      { id: 'rules', label: 'Ask to read the contract it came with', check: { skill: 'lore', diff: 2, tags: ['law'], harm: 'normal' }, on: {
        success: { text: 'It is to be carried, {lead} reads, until somebody asks to see the contract, and then it is theirs. In three generations nobody had asked. She lets go of the ceiling to hand it over.', fx: [['pay', 'insight', 1.1], ['relic', 'random']] },
        failure: { text: 'The last clause is about people who read the contract and do not buy. The pod knows it by heart, and carries it out before she can stop it.' } } },
    ],
    variants: [
      { text: '"Nine kilos," says the trader, and puts the case down with great care. She is Longtow, six-limbed, and older than the pod she lives in. "When my grandmother loaded it, it was fifty. The seal is whole. I am obliged to mention that." The price is high. She plainly expects you to laugh. Then the case moves.',
        swap: ['rules', { id: 'label', label: 'Look the case over for what she missed', check: { skill: 'scout', diff: 2, tags: ['trade'], harm: 'normal' }, on: {
          success: { text: '{lead} finds a hole in the base, fine as a hair. For ninety years something has been leaving through it, grain by grain. She is so glad to know that she wants no money.', fx: [['pay', 'insight', 1.1], ['relic', 'random']] },
          failure: { text: '{lead} finds a hole in the base, fine as a hair, and bends down to look into it. That is when some more comes out.' } } }] },
      { text: 'Among the Longtow a seller has to tell you all she knows. She reads it out. Loaded by her grandmother. Never opened, never dropped. Fifty kilos then, ten last year, nine this morning. "I do not know what is in it," says the trader, "and I know what that does to a price." She names one. It is still high.',
        swap: ['pay', { id: 'everything', label: 'Buy the case, and all its papers', then: { text: 'The best of it is the log: ninety years of weighings. The loss is not steady. It comes in jumps, and the last big one was on the night our gate woke up.', fx: [['toll', 0.6], ['pay', 'insight', 0.7], ['relic', 'random'], ['deed', 'trade']] } }] },
    ],
  },
  {
    id: 'any_rung', title: 'Ninety seconds', tier: [2, 4], tags: ['hazard'],
    text: 'A reactor core is burning in the open, blue, without a sound. Ninety seconds in that light is all that a body can repair. On the far side stands an archive, row upon row of crystal, every one of them lit. Five shadows have been burned into the wall on the way there. One has a hammer for an arm.',
    options: [
      { id: 'breath', label: 'One of you runs in, for ninety seconds', check: { skill: 'scout', diff: -2, tags: ['hazard', 'climb'], harm: 'grave' }, on: {
        success: { text: 'The others count aloud. At thirty {lead} is across. At eighty-eight {lead} is still inside, with something heavy under one arm. At ninety-one a hand comes round the corner, and they pull.', fx: [['pay', 'insight', 1.1], ['relic', 'random']] },
        failure: { text: 'The others count aloud. At ninety {lead} is on the way back. At ninety-five {lead} is on the floor, and they stop counting and go in.' } } },
      { id: 'sail', label: 'Get the shield closed from outside', check: { skill: 'craft', diff: 0, tags: ['tech', 'hazard'] }, on: {
        success: { text: 'The shield never failed. Somebody opened it. {lead} gets the motor to turn, a wall of metal slides across the blue, and you can stand there and read for as long as you like.', fx: [['pay', 'insight', 1.2]] },
        failure: { text: 'It moves by one metre, and jams. All the light that used to fill the room now comes out through the gap, to where {lead} is.' } } },
      { id: 'hook', label: 'Send the camera in on a cable', then: { text: 'You get three minutes of pictures, each one whiter than the last. They show shelves, labels, the wall. In the final picture there are four shadows.', fx: [['pay', 'insight', 0.4]] } },
    ],
    variants: [
      { text: '{victim}\'s counter begins to click, and then to scream. Round the corner a reactor core is burning in the open, a clear, silent blue. Behind it stands an archive of lit crystal. In front of it are five shadows on the wall, with nobody to cast them. One has a hammer for an arm. Ninety seconds is the limit.',
        swap: ['sail', { id: 'bail', label: 'Push a hull plate ahead of you as cover', check: { skill: 'force', diff: 0, tags: ['hazard'] }, on: {
          success: { text: 'It weighs more than {lead} does, and has to stay exactly between {lead} and the light. Eight trips, sideways, a step at a time. The plate will glow for a week.', fx: [['pay', 'insight', 1.1]] },
          failure: { text: 'The plate keeps out the light. It does not keep out the heat, and {lead} cannot put it down until the corner.' } } }] },
      { text: 'Blue light, and no sound at all. A reactor core is burning with its shield open. Others have been here, and left their shadows on the wall: five, one with a hammer for a hand. Beyond the core are shelves of lit crystal, a whole people\'s memory. You have ninety seconds, says the scanner. After that you are the sixth.' },
    ],
  },
  {
    id: 'any_lintel', title: 'On one clamp', tier: [2, 4], tags: ['hazard'],
    text: 'A lifeboat hangs in the mouth of a shaft by its last clamp. "Please do not shout," says the man inside, very quietly, by radio. "It slips when I talk." He has been sitting still for two days. Your lamps find no bottom. Warm air comes up out of the dark in long, even breaths.',
    options: [
      { id: 'place', label: 'One of you climbs out and holds it', check: { skill: 'force', diff: -2, tags: ['hazard'], harm: 'grave' }, on: {
        success: { text: '{lead} takes the weight, and he climbs out over {lead.their} back. Then he climbs in again for the equipment, and asks if {lead} can manage another minute.', fx: [['pay', 'supply', 1.3], ['kit', 'random'], ['deed', 'mercy']] },
        failure: { text: '{lead} takes the weight, and he gets out. Then the clamp breaks, and {lead} does not let go in time.', fx: [['deed', 'mercy']] } } },
      { id: 'prop', label: 'Weld a second cable to the hull', check: { skill: 'craft', diff: 0, tags: ['tech', 'hazard'] }, on: {
        success: { text: 'Every spark moves it by a hair. {lead} welds for an hour, apparently without breathing. When the cable takes the load, the man inside starts talking, and cannot stop.', fx: [['pay', 'supply', 1.1], ['deed', 'mercy']] },
        failure: { text: 'The weld is good. The hull is not. A piece of it comes back past {lead}, very fast, on the end of the cable, and he has slipped another metre.' } } },
      { id: 'turns', label: 'Haul it up by hand, all of you', then: { text: 'A hand\'s width, rest, a hand\'s width. It takes all night. When it tips over the edge he gets out, lies down flat, and holds on to the ground. So do you.', fx: [['pay', 'supply', 0.7], ['strain', 'all', 1], ['deed', 'mercy']] } },
    ],
    variants: [
      { text: '"Stand still, please," says a voice on the radio. It comes from a lifeboat, nose down in a shaft, and from the look of it one clamp is all that keeps it there. The clamp is cracked right through. The man inside has not moved for two days. Round him warm air rises from the dark, stops, and rises again.',
        swap: ['prop', { id: 'really', label: 'Work out why it has not fallen yet', check: { skill: 'lore', diff: 0, tags: ['hazard'], harm: 'normal' }, on: {
          success: { text: 'The clamp is carrying nothing, says {lead}. Something down there is holding the boat up, quite gently. He believes it when he has climbed out, and the clamp falls off, and the boat stays.', fx: [['pay', 'supply', 1.1], ['deed', 'mercy']] },
          failure: { text: 'The clamp is carrying nothing, says {lead}, and puts a hand on it to show him. It had been carrying a little.' } } }] },
      { text: 'SLOWLY, says the window, in mirror writing, so that it can be read from outside. It is the window of a lifeboat, and the lifeboat hangs over a shaft by one clamp, which is bending. Behind the glass a man sits with both hands on his knees. It has been two days. Below him the shaft breathes in.' },
    ],
  },
  {
    id: 'any_luggage', title: 'Nine camps', tier: [2, 4], tags: ['ruin', 'hazard'],
    text: 'The drill goes through a roof, then a floor, and then another roof. {victim} looks at the scan and counts. There are nine camps under you, one on top of the other, each built on the crushed remains of the last. Everybody who ever came here chose this spot, beside the transit gate. None of them packed before leaving.',
    also: [
      { when: ['choice', 'runaways', 'sheltered'], text: 'Behind the first door is a row of hooks, with a cut collar on every hook. The people you took in were carrying theirs.' },
      { when: ['choice', 'clog', 'saved'], text: 'In the fourth camp hangs a pressure suit for a very small child. You think of the wooden shoe at home.' },
    ],
    options: [
      { id: 'top', label: 'Search the camp on top', check: { skill: 'craft', diff: -3, tags: ['ruin'], harm: 'light', price: 'strain' }, on: {
        success: { text: 'Nine bunks, full lockers, helmets on their hooks. {lead} finds the log as well. The last entry is a complaint about noise from the camp below.', fx: [['pay', 'supply', 0.55]] },
        failure: { text: 'The floor of this camp is the roof of the one before. {lead} is the first in three hundred years to stand on that particular piece.' } } },
      { id: 'climb', label: 'Climb down through the shafts to the fifth', check: { skill: 'scout', diff: 0, tags: ['climb', 'ruin'], harm: 'light' }, on: {
        success: { text: 'They were tall, in the fifth, and built in curves, and their store is still sealed. On the way back up {lead} looks at the doors. Every one was barricaded from the inside.', fx: [['pay', 'supply', 1.3]] },
        failure: { text: 'Between the third camp and the fourth the shaft has a bend in it. It was not there on the way down.' } } },
      { id: 'bottom', label: 'Cut your way down to the very first', check: { skill: 'craft', diff: 2, tags: ['ruin', 'hazard'], harm: 'normal', price: 'strain' }, on: {
        success: { text: 'It is one small dome, with a table. On it lies a single object, and beside that somebody has scratched ten strokes. There are nine camps. You are the tenth.', fx: [['pay', 'supply', 1.7], ['relic', 'random']] },
        failure: { text: 'The first camp has been carrying the other eight. For a moment {lead} carries them too.' } } },
    ],
    variants: [
      { text: 'The mound has a door in its side, and another door under that, and another. Nine camps stand here, one on the roof of the other, put up by nine kinds of people who had never heard of each other. The transit gate is right beside them. You had been about to pitch your own on top.',
        also: [{ when: ['choice', 'runaways', 'sheltered'], text: 'Behind the first door is a row of hooks, with a cut collar on every hook. The people you took in were carrying theirs.' }],
        swap: ['climb', { id: 'middle', label: 'Tunnel in from the side, halfway down', check: { skill: 'craft', diff: 0, tags: ['ruin', 'hazard'], harm: 'light' }, on: {
          success: { text: '{lead} comes out in a workshop. The tools are made for three fingers and a very long thumb. All of them are in their places, except for the ones wedged under the door.', fx: [['pay', 'supply', 1.2]] },
          failure: { text: '{lead} takes out one panel. Nine camps shift their weight to discuss it, starting at the top.' } } }] },
      { text: 'The scanner reports ninety people. Then it reports that they are all underneath you, and that they died one century ago, and three, and nine. You are standing on a camp that stands on a camp, down to the ninth. Each was set up here, beside the transit gate, by people who thought it looked safe.' },
    ],
  },
  {
    id: 'any_jack', title: 'Spare parts', tier: [2, 4], tags: ['lattice', 'tech'],
    text: 'The Custodian is mending the transit gate with itself. Both of its legs are gone, and most of one side. It cuts a strip of alloy out of its own chest, hammers it flat, and sets it into the wheel without a seam. Then it measures how much of the gap is left, and how much of itself.',
    also: [{ when: ['crew', 'peg'], text: 'Vesper will ask in what condition you left it. Vesper always asks.' }],
    options: [
      { id: 'wind_down', label: 'Tell it, in its own code, to stop', check: { skill: 'lore', diff: -1, tags: ['lattice'], harm: 'strain' }, on: {
        success: { text: '{lead} finds the signal for the end of a shift. The hammer sinks. It opens its side and hands over its log: every repair to this gate, and after each one a reason.', fx: [['pay', 'insight', 0.9], ['deed', 'mercy']] },
        failure: { text: '{lead} sends the signal for the end of a shift. It answers with another: who takes over? It waits a full hour for {lead} to reply. Then it goes back to work.' } } },
      { id: 'stand', label: 'Hold it up to the gate while it finishes', check: { skill: 'force', diff: -1, tags: ['hazard'] }, on: {
        success: { text: 'It is heavy, and the hammer comes down a finger\'s width from {lead}\'s face, every time. With the last strip in, it takes off a shoulder it no longer needs, and gives it to {lead}.', fx: [['pay', 'bellmetal', 1.2], ['deed', 'mercy']] },
        failure: { text: 'It has to reach a little higher than {lead} can lift it. So it climbs, and {lead} is what it climbs on.' } } },
      { id: 'strip', label: 'Take the rest of it for the alloy', check: { skill: 'craft', diff: 0, tags: ['tech', 'lattice'] }, on: {
        success: { text: 'It does not resist. It goes on holding out strips to the gate, shorter and shorter ones, until {lead} gets to that arm. The gap in the wheel stays as wide as a hand.', fx: [['pay', 'bellmetal', 1.5], ['deed', 'desecration']] },
        failure: { text: 'It does not resist. It does not stop either, and the hammer comes down on time, with {lead} in between.', fx: [['deed', 'desecration']] } } },
    ],
    variants: [
      { text: 'Slow, even strokes of a hammer. At the foot of the transit gate sits what remains of a Custodian: a head, a chest, one arm. The rest is in the gate. You can see where: thirty patches, each a perfect fit, each once a piece of leg. It turns the hammer round, and begins to loosen its hip.',
        also: [{ when: ['crew', 'peg'], text: 'Vesper will ask in what condition you left it. Vesper always asks.' }],
        swap: ['stand', { id: 'drag', label: 'Haul over some wreckage for it to use', check: { skill: 'force', diff: -1, tags: ['hazard'] }, on: {
          success: { text: 'It knocks on what {lead} brings, listens, and accepts it. In an hour the wheel is whole. The strips it had cut from its own side are left over. It pushes them across to {lead}.', fx: [['pay', 'bellmetal', 1.2], ['deed', 'mercy']] },
          failure: { text: 'It knocks on what {lead} brings, listens, and finds it unsuitable. It returns it to {lead}, by the shortest way.' } } }] },
      { text: '"It is only a machine," says {victim}, rather too loudly. The Custodian has one arm left, and that is a hammer. It has been repairing the transit gate for longer than the scanner can measure. When the alloy ran out it began on its own legs. Now it stops, looks at each of you, and you can see it calculate.' },
    ],
  },
  {
    id: 'any_lids', title: 'The explosion', tier: [2, 4], tags: ['stealth', 'hazard'],
    text: 'Somebody has stopped the explosion. A laboratory is blowing apart, and all the pieces hang in the air round it, white hot, as still as stars. {victim} touches one with the end of a rod. It flies off at full speed, straight through a steel wall. In the middle of it all the data core is still in one piece.',
    options: [
      { id: 'step', label: 'Walk in between the fragments', check: { skill: 'scout', diff: -1, tags: ['stealth'], harm: 'light' }, on: {
        success: { text: '{lead} goes first, and the rest step where {lead} stepped. Beside the core is a switch with a handprint on it. From there one pair of boots walked out again, in no hurry.', fx: [['pay', 'insight', 1]] },
        failure: { text: 'One sleeve brushes against one splinter, and it remembers where it was going.' } } },
      { id: 'through', label: 'Put up shields and push straight in', check: { skill: 'force', diff: -1, tags: ['hazard'], harm: 'heavy' }, on: {
        success: { text: 'Whatever {lead}\'s shield touches goes on exploding, one piece at a time, like a hailstorm made of iron. Behind the shield the rest of you strip the laboratory to its frame.', fx: [['pay', 'insight', 1.7], ['echo', 1]] },
        failure: { text: 'The shield stops a hundred pieces. The next has been hanging right behind them all these years, and it is a door.' } } },
      { id: 'take_down', label: 'Clear a path, one fragment at a time', then: { text: 'Close a crate round it, hold on, wait for the bang. By the end of the day you have a path to the core, and everybody jumps when somebody shuts a pack.', fx: [['pay', 'insight', 0.6], ['strain', 'all', 1]] } },
    ],
    variants: [
      { text: '"Nobody move," says {victim}. A splinter of glass is hanging in front of {victim.their} visor, glowing. Behind it hangs another. There are thousands of them, and in the middle stands the laboratory they came from, its walls bent outwards like petals. It blew up, and then something told it to wait. Its data core is still blinking.',
        swap: ['through', { id: 'tie', label: 'Set each one in foam as you pass', check: { skill: 'craft', diff: 0, tags: ['tech', 'stealth'] }, on: {
          success: { text: 'The foam goes hard, and the splinter strains against it, and gives up. {lead} does that three hundred times. The core has recorded the moment itself, and somebody walking out of it.', fx: [['pay', 'insight', 1.3]] },
          failure: { text: '{lead} reaches for one more, and it is not a splinter. It is the thing that went off, and it is not quite done.' } } }] },
      { text: 'From far away it is a flower made of fire. From close by it is an explosion that has stopped. Every wall of the laboratory, every bolt and burning drop of fuel hangs in its place. You can feel the heat. It has hung like this for six hundred years, says the scanner, and the data core is still recording.' },
    ],
  },
  {
    id: 'any_glass', title: 'Every seven hours', tier: [2, 4], tags: ['hazard'],
    text: 'All the craters point in the same direction. Then the scanner finds out why. In orbit is the wreck of an entire fleet, and every seven hours it passes over this place and loses some more of itself. Somebody who lived here cut the times into a post, a whole year of them. The next is in four minutes.',
    options: [
      { id: 'wall', label: 'Drag hull plates together, and get under', check: { skill: 'force', diff: 0, tags: ['hazard'] }, on: {
        success: { text: '{lead} leans two of them together, and you all lie down in between. It is like being inside a drum. Afterwards half a warship\'s stores are lying round you, some of them on fire.', fx: [['pay', 'supply', 1.2]] },
        failure: { text: 'The plates would stop anything. {lead} has just gone back for one more.' } } },
      { id: 'bolthole', label: 'Find where the owner of the post hid', check: { skill: 'scout', diff: 1, tags: ['hazard'], harm: 'light' }, on: {
        success: { text: 'Nobody keeps a list like that without a hole to go to. {lead} finds it with seconds to spare: a hatch, two bunks, full shelves. One of the bunks has never been used.', fx: [['pay', 'supply', 1.2]] },
        failure: { text: 'There is a hole, exactly where {lead} said it would be, and it has a hatch. The hatch is locked. Somebody is still in there, or was.' } } },
      { id: 'flat', label: 'Lie down in the newest crater, and hold on', then: { text: 'Nothing falls in the same place twice, says {other}, and goes on saying it for ten minutes. When you look up, there is useful wreckage everywhere, and a new crater where you had been standing.', fx: [['pay', 'supply', 0.6], ['strain', 'lead', 1], ['strain', 'other', 1]] } },
    ],
    variants: [
      { text: '"That is not a meteor," says {victim}. "It has windows." It comes down a kilometre away, and the ground jumps. A dead fleet is circling up there, lower each time, shedding hull, engines, cargo. The post beside you has a list of hours cut into it. The next is in four minutes. So far the list has been right.',
        swap: ['wall', { id: 'canvas', label: 'Build a field from your spare cells', check: { skill: 'craft', diff: 0, tags: ['hazard', 'tech'] }, on: {
          success: { text: 'Five cells, some tent poles, and a field too thin to see. Things come down, slow, and stop an arm\'s length above {lead}\'s head. A good many of them are crates.', fx: [['pay', 'supply', 1.2]] },
          failure: { text: 'It works for as long as {lead} keeps a hand on both contacts. That is very nearly long enough.' } } }] },
      { text: 'Four minutes, according to the post. Somebody has cut a whole year of times into it, and they agree with your scanner. There are twenty dead warships in orbit. Every seven hours they pass over this place, and every time something falls off. You had wondered about the craters. You are standing in one, and it is still warm.' },
    ],
  },
];
