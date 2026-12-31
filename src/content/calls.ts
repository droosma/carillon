import type { Call, Fx } from '../core/types.ts';

const HOST = { host: ['resident' as const] };
const wary = { harm: 'strain' as const, price: 'strain' as const };
const risk = { harm: 'normal' as const, price: 'wound' as const };
const found = (fx: Fx[], text: string, goto?: string) => ({ text, fx, ...(goto ? { goto } : {}) });

export const CALLS: Call[] = [
  {
    id: 'call_visitor', purpose: 'research', when: ['resident'], cast: HOST, title: 'Something on the bench', line: '{host} is whispering. Something native is inside the station.',
    ignored: { text: 'The visitor will have the heater, and {host} will log what it does.', fx: [['gain', 'insight', 3]] }, did: '{host} let it keep the heater, and logged it for a week.',
    nodes: {
      start: {
        text: '"Something came up through the lower hatch," says {host}, very quietly. "It is on the sample bench. It is about the size of a helmet, and it has not stopped looking at the heater."',
        options: [
          { id: 'lab', label: 'Ask the field lab what it is', need: ['built', 'field_lab'], why: 'Needs a field lab there', then: { text: 'The long lenses have watched this kind for weeks. It hunts warmth, sheds skin when frightened, and has nothing to bite with.', goto: 'warm' } },
          { id: 'talk', label: 'Talk {host} through a closer look', check: { skill: 'lore', diff: 0, tags: ['beast'], ...wary },
            on: { success: found([], '{lead} reads it off the camera: no teeth, no stinger, very cold. {host} breathes out.', 'warm'), failure: found([], '{lead} guesses wrong. The thing startles, and goes down the crawlway like poured oil.', 'loose') } },
          { id: 'seal', label: 'Have {host} seal the bench room', then: { text: 'The hatch closes. Something small drums on the other side of it, and then not on the other side.', goto: 'loose' } },
        ],
      },
      warm: {
        text: 'It has folded itself round the heater. Under it, on the bench, are three grey spheres that were not there before.',
        options: [
          { id: 'hatch', label: 'Let it stay until they hatch', then: found([['gain', 'insight', 8], ['strain', 'resident', 1]], '{host} sleeps in the corridor for a week and writes down everything. All three hatch.') },
          { id: 'box', label: 'Build it a warm box outside', check: { skill: 'craft', diff: -1, tags: ['tech'], ...wary },
            on: { success: found([['survey', 2], ['gain', 'insight', 4]], 'It moves into the box, then leads {host} on a long walk to show off the neighbourhood.'), failure: found([['gain', 'insight', 2]], 'The box holds heat for one night. The visitor leaves, taking its spheres, and offended.') } },
          { id: 'out', label: 'Put it out, eggs and all', then: found([['gain', 'insight', 2]], 'Out it goes, clutching all three. {host} photographs the moult it left on the bench.') },
        ],
      },
      loose: {
        text: 'It is in the service crawlway, chewing cable insulation. The station lights go out one row at a time.',
        options: [
          { id: 'patch', label: 'Splice the cable with depot spares', need: ['built', 'barn'], why: 'Needs a supply depot there', then: found([['gain', 'insight', 5]], 'The depot has the right gauge in stock. The lights come back, and the visitor goes home full.') },
          { id: 'catch', label: 'Send somebody through to catch it', check: { skill: 'scout', diff: 0, tags: ['beast'], ...wary },
            on: { success: found([['gain', 'insight', 6]], '{lead} crawls forty metres with a sample sack and comes out holding it. It purrs, or something like it.'), failure: found([['lose', 'supply', 4]], '{lead} comes out empty-handed. It has finished the cable and started on the second.') } },
          { id: 'cold', label: 'Turn off the heat and wait', then: found([['gain', 'insight', 3], ['strain', 'resident', 1]], 'At minus twenty it gives up and walks out. So, nearly, does {host}.') },
        ],
      },
    },
  },
  {
    id: 'call_gap', purpose: 'research', when: ['resident'], cast: HOST, title: 'Nineteen seconds', line: '{host} has found a hole in the readings.',
    ignored: { text: '{host} will change the receiver and write the gap off as a fault.', fx: [['gain', 'insight', 2]] }, did: '{host} changed the receiver and wrote the gap off as a fault.',
    nodes: {
      start: {
        text: '{host} sends a week of readings with a hole in them: nineteen seconds every night, the same nineteen. "Either the instrument is faulty, or something walks past the dish."',
        options: [
          { id: 'dish', label: 'Turn a second dish on it', need: ['built', 'mast'], why: 'Needs a sensor array there', then: { text: 'Two dishes, two angles. It is no fault. Something passes overhead, very low and very cold.', goto: 'over' } },
          { id: 'strip', label: 'Strip the receiver and check it', check: { skill: 'craft', diff: 0, tags: ['tech'], ...wary },
            on: { success: found([], 'The receiver is perfect, {lead} reports. So the gap is out there, and moving.', 'over'), failure: found([], '{lead} cracks a seal. Now the gap lasts all night.', 'dark') } },
          { id: 'watch', label: 'Have {host} sit up and watch', then: { text: 'At second eight a shape crosses the stars. {host} drops the flask.', fx: [['strain', 'resident', 1]], goto: 'over' } },
        ],
      },
      over: {
        text: 'It is a survey drone, older than any map we have, sinking a little lower every night. A hatch on its belly still opens and closes.',
        options: [
          { id: 'call', label: 'Let {host} answer it in kind', need: ['resident', 'listener'], why: 'Needs a Listener living there', then: found([['gain', 'bellmetal', 1], ['gain', 'insight', 5]], '{host} hums its own handshake back. The drone settles on the pad, as gently as a falling glove.') },
          { id: 'winch', label: 'Dangerous: snag it with a winch line', check: { skill: 'force', diff: 0, tags: ['hazard'], ...risk },
            on: { success: found([['gain', 'bellmetal', 1], ['gain', 'insight', 4]], '{lead} hooks it on the third pass and rides the line out. The frame is half alloy.'), failure: found([['echo', 1]], 'The line goes taut with {lead} still holding it. The drone does not notice.') } },
          { id: 'record', label: 'Let it pass, and record it', then: found([['gain', 'insight', 6]], 'Forty passes, forty recordings. The hatch is counting something, down from a very large number.') },
        ],
      },
      dark: {
        text: 'With the receiver in pieces {host} can hear it unaided: a soft tick overhead, moving, and nothing on any screen.',
        options: [
          { id: 'rebuild', label: 'Rebuild it from our spares', then: found([['lose', 'supply', 5], ['gain', 'insight', 7]], 'The new receiver picks it up at once: an old drone, still on its rounds.') },
          { id: 'sleep', label: 'Shut everything down and go to bed', then: found([['gain', 'insight', 1], ['echo', -1]], '"Gladly," says {host}. The ticking goes by once more, and does not come back.') },
        ],
      },
    },
  },

  {
    id: 'call_pilot', purpose: 'haven', title: 'One crate, one pilot', line: 'A stranger with a humming crate asks for a bunk.',
    ignored: { text: 'The duty hand will give the pilot a bunk and lock the stores.', fx: [['lose', 'supply', 2], ['gain', 'influence', 1]] }, did: 'The duty hand gave the pilot a bunk and locked the stores.',
    nodes: {
      start: {
        text: 'Out of the gate at {world}, on an empty air tank, walks a lone pilot in a patched suit with a crate under one arm. They ask for a bunk. The crate hums.',
        options: [
          { id: 'embassy', label: 'Receive them in the embassy', need: ['built', 'table'], why: 'Needs an embassy there', then: { text: 'Behind the glass, in their own air, they take the helmet off and talk for an hour.', goto: 'talk' } },
          { id: 'ask', label: 'Ask what is in the crate', check: { skill: 'accord', diff: 0, tags: ['talk'], ...wary },
            on: { success: found([], '{lead} asks as if it hardly mattered. The pilot opens the lid.', 'talk'), failure: found([], 'The pilot hugs the crate, takes the bunk, and says nothing more.', 'night') } },
          { id: 'bunk', label: 'Give them a bunk and lock up', then: { text: 'The pilot sleeps with one arm over the crate. Our duty hand does not sleep at all.', fx: [['lose', 'supply', 1]], goto: 'night' } },
        ],
      },
      talk: {
        text: 'The crate holds seed cores from a station that has gone silent, still alive. The people they were meant for are gone. "You have air," says the pilot. "What else have you got?"',
        options: [
          { id: 'dome', label: 'Plant them in the dome', need: ['built', 'garden'], why: 'Needs a hydroponics dome there', then: found([['gain', 'supply', 7], ['gain', 'insight', 3]], 'They take in one night. By the end of the week the dome is crowded and smells of pepper.') },
          { id: 'buy', label: 'Buy them with filters and air', then: found([['lose', 'supply', 4], ['gain', 'insight', 8]], 'Eleven cores, labelled in a neat hand. The pilot counts the filters twice and leaves happy.') },
          { id: 'stay', label: 'Ask the pilot to stay on', cost: { supply: 8 }, then: found([['recruit', 'random'], ['gain', 'insight', 2]], 'A long silence. "You would have me?" They sign on, and give the crate to the labs as a joining present.') },
        ],
      },
      night: {
        text: 'At four in the morning the crate stops humming. The pilot sits on the floor beside it, not moving, and says it is cold.',
        options: [
          { id: 'heater', label: 'Rig a heater to the crate', check: { skill: 'craft', diff: 0, tags: ['tech'], ...wary },
            on: { success: found([['gain', 'supply', 6]], '{lead} talks our hand through it. The hum returns, and the pilot leaves a seed core as payment.'), failure: found([['lose', 'supply', 3]], 'The heater blows the house circuit. The pilot picks up the silent crate and walks back through the gate.') } },
          { id: 'warm', label: 'Turn up the heat everywhere', then: found([['lose', 'supply', 4], ['gain', 'influence', 1]], 'An expensive night. In the morning the pilot presses a hand to their chest, and means it.') },
        ],
      },
    },
  },
  {
    id: 'call_fever', purpose: 'haven', title: 'Fever in bunk two', line: 'Five strangers at the way house, and one is burning.',
    ignored: { text: 'The duty hand will seal their room and pass in food and water.', fx: [['lose', 'supply', 4], ['gain', 'influence', 1]] }, did: 'The duty hand sealed their room and passed in food until the fever broke.',
    nodes: {
      start: {
        text: 'Five travellers are resting at the way house on {world}, their suits marked with a star nobody here knows. One is running a fever. Their translator manages only nouns: "Bed. Hot. Again."',
        options: [
          { id: 'depot', label: 'Open the depot medical crates', need: ['built', 'barn'], why: 'Needs a supply depot there', then: { text: 'Something in crate nine agrees with them. The fever turns before midnight.', fx: [['lose', 'supply', 2]], goto: 'better' } },
          { id: 'medic', label: 'Talk the duty hand through it', check: { skill: 'lore', diff: 0, tags: ['medical'], ...wary },
            on: { success: found([], '{lead} works it out from the colour of the patient, which is green going on grey.', 'better'), failure: found([], '{lead} recommends rest. By evening there are two of them in bunks.', 'worse') } },
          { id: 'seal', label: 'Seal the five in one room', then: { text: 'They understand a shut hatch. They do not like it.', goto: 'worse' } },
        ],
      },
      better: {
        text: 'By morning the patient is sitting up. Their captain lays a thin dull plate on the table and pushes it across with two fingers.',
        options: [
          { id: 'take', label: 'Accept the plate', then: found([['gain', 'bellmetal', 1]], 'It is gate alloy, rolled thinner than we know how to roll it.') },
          { id: 'routes', label: 'Ask for their routes instead', then: found([['chords', 1]], 'The captain thinks, shrugs with both shoulders, and draws seven symbols in spilt salt.') },
          { id: 'refuse', label: 'Push it back: no charge', then: found([['gain', 'influence', 2]], 'The captain stares at the plate, then at our duty hand, and says the noun for house.') },
        ],
      },
      worse: {
        text: 'Two are down now, then three. Our duty hand is counting masks, and there are not many to count.',
        options: [
          { id: 'locals', label: 'Ask the neighbours for help', need: ['owner', 'minor'], why: 'Nobody else lives there', then: found([['friend', 'here', 1]], 'The neighbours have met this fever before. They bring something bitter and are thanked in nouns.') },
          { id: 'nurse', label: 'Dangerous: go in and nurse them', check: { skill: 'accord', diff: 0, tags: ['medical'], ...risk },
            on: { success: found([['gain', 'influence', 2], ['gain', 'insight', 4]], '{lead} spends three nights among them, and comes out with their thanks and a notebook full of their biology.'), failure: found([['gain', 'influence', 1]], '{lead} catches it. They recover. The visitors leave looking ashamed.') } },
          { id: 'hatch', label: 'Pass food through the hatch', then: found([['lose', 'supply', 5], ['gain', 'influence', 1]], 'A week of trays. All five walk out thin, upright and polite.') },
        ],
      },
    },
  },

  {
    id: 'call_numbers', purpose: 'listening', title: 'Somebody reading numbers', line: 'The listening post has a voice under the noise.',
    ignored: { text: 'The duty hand will log the numbers and leave the band alone.', fx: [['gain', 'insight', 3]] }, did: 'The duty hand logged the numbers for a week and left the band alone.',
    nodes: {
      start: {
        text: 'Under the carrier noise at {world}, a tired, level voice is reading numbers. It has not stopped for two days. This morning it read out the address of the post itself.',
        options: [
          { id: 'bearing', label: 'Take a bearing with the dishes', need: ['built', 'mast'], why: 'Needs a sensor array there', then: { text: 'The dishes agree. It is close, small, and going round the same star as we are.', goto: 'source' } },
          { id: 'books', label: 'Match it against Reign signal books', check: { skill: 'lore', diff: 0, tags: ['law'], ...wary },
            on: { success: found([], '{lead} has it: a wreck warning, in a form nobody has used for eighty years. The numbers say where.', 'source'), failure: found([], '{lead} reads it as a challenge, and drafts the reply.', 'answer') } },
          { id: 'reply', label: 'Answer on the same band', then: { text: 'Our duty hand says good morning, and gives no name.', fx: [['echo', 2]], goto: 'answer' } },
        ],
      },
      source: {
        text: 'It is a buoy, tumbling slowly, with a locker and a log. Somebody left it to warn whoever came after.',
        options: [
          { id: 'haul', label: 'Haul it in and open the locker', check: { skill: 'craft', diff: 0, tags: ['tech'], ...wary },
            on: { success: found([['gain', 'supply', 7], ['gain', 'insight', 2]], '{lead} has the locker open in an hour: rations, cells and a note that says good luck.'), failure: found([['gain', 'insight', 2]], 'The locker is welded shut. {lead} settles for the serial numbers.') } },
          { id: 'log', label: 'Copy the log, leave it reading', then: found([['gain', 'insight', 7]], 'Eighty years of who passed, and when. The buoy carries on warning them.') },
        ],
      },
      answer: {
        text: 'The voice stops. Then it asks, slower: "Who is this?" Behind it something far larger has started to listen.',
        options: [
          { id: 'quiet', label: 'Say nothing and power down', then: found([['echo', -3]], 'Nine hours in the dark. The voice asks twice more, and gives up.') },
          { id: 'clerk', label: 'Answer as a bored Reign clerk', check: { skill: 'accord', diff: 1, tags: ['talk', 'law'], ...wary },
            on: { success: found([['gain', 'influence', 2]], '{lead} complains about the forms until the other end apologises and signs off.'), failure: found([['echo', 4]], '{lead} gets one title wrong. There is a long pause, and a polite thank you.') } },
        ],
      },
    },
  },
  {
    id: 'call_storm', purpose: 'listening', title: 'Every speaker at once', line: 'A storm is coming, and something is talking inside it.',
    ignored: { text: 'The duty hand will pull the fuses and sit the storm out.', fx: [['lose', 'supply', 3]] }, did: 'The duty hand pulled the fuses, sat the storm out, and patched the antenna.',
    nodes: {
      start: {
        text: 'Magnetic weather is walking towards the post on {world}. Every speaker crackles, and inside the crackle a fleet is talking, closer than anything has a right to be.',
        options: [
          { id: 'damper', label: 'Run the damper field at full', need: ['built', 'hedge'], why: 'Needs a damper field there', then: { text: 'The pylons hum. The storm parts round the post, and one channel comes through clean.', fx: [['echo', -3]], goto: 'fleet' } },
          { id: 'turn', label: 'Get out and turn the antenna', check: { skill: 'scout', diff: 0, tags: ['hazard'], ...wary },
            on: { success: found([], '{lead} talks our hand round the mast, a degree at a time, until the voices sharpen.', 'fleet'), failure: found([['strain', 'lead', 1]], '{lead} calls them back in as the first bolt takes the mast.', 'blown') } },
          { id: 'fuses', label: 'Pull the fuses and sit tight', then: { text: 'Dark, noise, and then a very loud bang from outside.', goto: 'blown' } },
        ],
      },
      fleet: {
        text: 'Three haulers, lost and drifting, are reading their cargo aloud to anybody who will give them a course out.',
        options: [
          { id: 'guide', label: 'Talk them out, for a fee', check: { skill: 'accord', diff: 0, tags: ['trade'], ...wary },
            on: { success: found([['gain', 'supply', 9]], '{lead} brings all three out. The fee comes through the gate in sacks.'), failure: found([['echo', 2]], 'They take {lead} for a pirate, and say so on every band.') } },
          { id: 'list', label: 'Listen, and file the cargo lists', then: found([['gain', 'insight', 6]], 'Who ships what to whom, out here. The analysts have not been this happy all year.') },
        ],
      },
      blown: {
        text: 'The storm has passed. The big antenna lies in the dust, folded in the middle.',
        options: [
          { id: 'spares', label: 'Rebuild it from depot spares', need: ['built', 'barn'], why: 'Needs a supply depot there', then: found([['gain', 'insight', 4]], 'Every part is on the shelf. It is standing again by supper.') },
          { id: 'stores', label: 'Send a new mast through', then: found([['lose', 'supply', 6], ['gain', 'insight', 5]], 'The new one hears further than the old one did.') },
          { id: 'whip', label: 'Manage with the short antenna', then: found([['gain', 'insight', 1]], 'It hears next door well enough, and next door has nothing to say.') },
        ],
      },
    },
  },

  {
    id: 'call_price', purpose: 'trade', title: 'The price doubles', line: 'A trader on the pad wants an answer before we blink.',
    ignored: { text: 'The duty hand will pay the first price for the coolant.', fx: [['lose', 'supply', 3], ['gain', 'influence', 1]] }, did: 'The duty hand paid the first price, and the trader left content.',
    nodes: {
      start: {
        text: 'A hauler has set down at {world} with coolant to sell, at a price that doubles whenever our duty hand blinks. Two very large crew stand behind the trader, saying nothing.',
        options: [
          { id: 'embassy', label: 'Move the haggling into the embassy', need: ['built', 'table'], why: 'Needs an embassy there', then: { text: 'Glass between them, and the large crew left outside. The price stops moving.', goto: 'terms' } },
          { id: 'haggle', label: 'Haggle, and do not blink', check: { skill: 'accord', diff: 0, tags: ['trade'], ...wary },
            on: { success: found([['gain', 'supply', 3]], '{lead} stares down a being with no eyelids, and takes a discount home.', 'terms'), failure: found([], '{lead} blinks.', 'sour') } },
          { id: 'pay', label: 'Pay the first price', then: { text: 'The trader is so surprised that they check the money twice.', fx: [['lose', 'supply', 4]], goto: 'terms' } },
        ],
      },
      terms: {
        text: 'The trader relaxes, and lifts a cloth in the hold. Under it sits a navigation core, cut out of somebody\'s ship. "No questions," they say.',
        options: [
          { id: 'buy', label: 'Buy it, and ask nothing', cost: { supply: 6 }, then: found([['chords', 1], ['echo', 1]], 'It gives up one good address. It also sends a small signal home, once.') },
          { id: 'ask', label: 'Ask one question anyway', check: { skill: 'lore', diff: 0, tags: ['ruin'], ...wary },
            on: { success: found([['gain', 'insight', 7], ['gain', 'influence', 1]], '{lead} asks which ship. It is one we have records of, and the trader would rather we kept them quiet.'), failure: found([], '{lead} asks. The cloth drops, the hatch shuts, and that is the answer.') } },
          { id: 'leave', label: 'Leave it under the cloth', then: found([['gain', 'influence', 1]], '"Careful people," says the trader. It will be said elsewhere, as praise.') },
        ],
      },
      sour: {
        text: 'The trader begins to load up again, slowly, and mentions that a Reign clerk pays well for the location of places like this.',
        options: [
          { id: 'show', label: 'Show them a full depot and wait', need: ['built', 'barn'], why: 'Needs a supply depot there', then: found([['gain', 'influence', 1]], 'Rows of crates, floor to roof. The trader decides we are worth more as customers than as news.') },
          { id: 'block', label: 'Dangerous: stand in the cargo hatch', check: { skill: 'force', diff: 0, tags: ['combat'], ...risk },
            on: { success: found([['gain', 'supply', 5], ['gain', 'influence', 1]], '{lead} stands there until the talk turns friendly, and the coolant comes out at half price.'), failure: found([['echo', 3]], 'The large crew move {lead} out of the way. The hauler leaves in a hurry.') } },
          { id: 'silence', label: 'Buy their silence', then: found([['lose', 'supply', 6]], 'They take the money and swear on their engines. It is the best oath they have.') },
        ],
      },
    },
  },
  {
    id: 'call_sled', purpose: 'trade', title: 'No crew, thirty crates', line: 'A cargo sled has arrived alone, asking for a signature.',
    ignored: { text: 'The duty hand will stack the crates unsigned and charge storage.', fx: [['gain', 'supply', 3]] }, did: 'The duty hand stacked the crates unsigned, and charged the owner storage.',
    nodes: {
      start: {
        text: 'Through the gate on {world} comes a cargo sled, alone: no crew, no manifest, thirty crates, and a beacon that asks politely for a signature.',
        options: [
          { id: 'depot', label: 'Store it in the depot unsigned', need: ['built', 'barn'], why: 'Needs a supply depot there', then: { text: 'The depot has room, and a loader that signs nothing.', goto: 'crates' } },
          { id: 'terms', label: 'Read the beacon terms first', check: { skill: 'lore', diff: -1, tags: ['law'], ...wary },
            on: { success: found([], 'Clause sixty: unsigned goods may be inspected. {lead} likes clause sixty.', 'crates'), failure: found([], '{lead} presses the wrong plate. The beacon thanks us for signing.', 'owner') } },
          { id: 'sign', label: 'Sign for it', then: { text: 'The beacon chimes and goes quiet, which is never free.', goto: 'owner' } },
        ],
      },
      crates: {
        text: 'The first crate holds air filters, an old pattern and sound. The second one is ticking.',
        options: [
          { id: 'tick', label: 'Dangerous: open the ticking crate', check: { skill: 'craft', diff: 0, tags: ['tech', 'hazard'], ...risk },
            on: { success: found([['gain', 'bellmetal', 1], ['gain', 'insight', 4]], 'A pressure clock in a shell of gate alloy. {lead} stops it and keeps both.'), failure: found([['gain', 'supply', 2]], 'The crate bites: a spring lock, under load. {lead} saves what did not fly.') } },
          { id: 'filters', label: 'Keep the filters, send the rest', then: found([['gain', 'supply', 8]], 'The sled leaves lighter. The ticking goes with it.') },
        ],
      },
      owner: {
        text: 'The owner arrives an hour behind it, very small, very angry and holding a bill.',
        options: [
          { id: 'table', label: 'Settle it over the embassy table', need: ['built', 'table'], why: 'Needs an embassy there', then: found([['gain', 'influence', 2]], 'Two hours of tiny fists on a large table. They leave as a customer.') },
          { id: 'dispute', label: 'Dispute the bill', check: { skill: 'accord', diff: 0, tags: ['trade', 'law'], ...wary },
            on: { success: found([['gain', 'supply', 6]], '{lead} finds that the owner owes us for the parking.'), failure: found([['lose', 'supply', 6]], '{lead} loses on a technicality that was, admittedly, in large type.') } },
          { id: 'split', label: 'Pay, and charge them storage', then: found([['lose', 'supply', 3], ['gain', 'influence', 1]], 'Honour is satisfied on both sides, and nobody is pleased.') },
        ],
      },
    },
  },

  {
    id: 'call_hollow', title: 'The floor rings', line: 'The drill has broken into something hollow.',
    ignored: { text: 'The duty hand will lower a camera, map what shows, and cap the hole.', fx: [['gain', 'insight', 4]] }, did: 'The duty hand mapped the hollow with a camera and capped it.',
    nodes: {
      start: {
        text: 'Our drill at {world} has punched through into a hollow, and the floor of the outpost rings like a struck pipe. A torch dropped down the hole is a long time landing.',
        options: [
          { id: 'crew', label: 'Bring the excavation crew over', need: ['built', 'dig'], why: 'Needs an excavation there', then: { text: 'They shore the shaft properly, with a ladder and lights.', goto: 'hall' } },
          { id: 'line', label: 'Dangerous: go down on a line', check: { skill: 'scout', diff: 0, tags: ['climb'], ...risk },
            on: { success: found([], '{lead} touches down forty metres below, on a floor that somebody swept.', 'hall'), failure: found([], 'The edge gives way while {lead} is still on the line.', 'slide') } },
          { id: 'camera', label: 'Lower a camera on a cable', then: { text: 'The picture swings, then settles on straight walls.', goto: 'hall' } },
        ],
      },
      hall: {
        text: 'A square room, swept clean. Twelve stone shelves, and on one of them something wrapped in foil that has never dulled.',
        options: [
          { id: 'lift', label: 'Lift it off the shelf', check: { skill: 'lore', diff: 1, tags: ['ruin'], ...wary },
            on: { success: found([['relic', 'random']], '{lead} has our hand slide a tray under it without changing the weight. Nothing else moves.'), failure: found([['echo', 3]], 'The shelf sinks a finger\'s width. Somewhere below, a note sounds and goes on sounding.') } },
          { id: 'map', label: 'Map the room, touch nothing', then: found([['gain', 'insight', 6], ['survey', 2]], 'The walls turn out to be a plan of the country round about. We take a copy.') },
        ],
      },
      slide: {
        text: 'Rubble pours down and the ringing stops, which is worse. The hole is half choked and still warm.',
        options: [
          { id: 'fill', label: 'Backfill it and survey round it', then: found([['survey', 1]], 'Walking the edges turns up where the hollow runs, and where not to drill again.') },
          { id: 'shore', label: 'Shore it up and try again', check: { skill: 'craft', diff: 0, tags: ['tech'], ...wary },
            on: { success: found([['gain', 'insight', 8]], '{lead} gets the shaft open again. Under the rubble is a wall of writing.'), failure: found([['lose', 'supply', 4]], 'The second fall takes the props with it. {lead} calls it off.') } },
        ],
      },
    },
  },
  {
    id: 'call_dust', title: 'A wall of dust', line: 'Weather is coming, and the seals are old.',
    ignored: { text: 'The duty hand will shut the inner doors and wait it out.', fx: [['lose', 'supply', 4]] }, did: 'The duty hand shut the inner doors, waited it out and replaced the filters.',
    nodes: {
      start: {
        text: 'A brown wall a kilometre high is crossing the plain towards the outpost on {world}. There is about an hour. The north seals were due for changing last month.',
        options: [
          { id: 'seals', label: 'Fit new seals from the depot', need: ['built', 'barn'], why: 'Needs a supply depot there', then: { text: 'Done with ten minutes to spare. The dust goes over without finding a way in.', goto: 'after' } },
          { id: 'patch', label: 'Patch the old seals by hand', check: { skill: 'craft', diff: 0, tags: ['hazard'], ...wary },
            on: { success: found([], '{lead} talks our hand through every joint. They hold.', 'after'), failure: found([], '{lead} misses one. It whistles, then it howls.', 'inside') } },
          { id: 'shutters', label: 'Dangerous: go out and drop the shutters', check: { skill: 'force', diff: -1, tags: ['hazard'], ...risk },
            on: { success: found([], '{lead} gets the last shutter down as the light goes brown.', 'after'), failure: found([], 'The wind picks {lead} up and puts {lead.them} down somewhere else.', 'inside') } },
          { id: 'doors', label: 'Close the inner doors and wait', then: { text: 'The outer room fills like a sand glass.', goto: 'inside' } },
        ],
      },
      after: {
        text: 'The wind has scoured the hillside to bare rock. Things show this morning that did not show yesterday.',
        options: [
          { id: 'walk', label: 'Walk the new ground', then: found([['survey', 3]], 'Our duty hand walks until the air runs short, and comes back with a much better map.') },
          { id: 'metal', label: 'Pick up the loose metal', then: found([['if', ['built', 'pit'], [['gain', 'bellmetal', 1]], [['gain', 'supply', 6]]]], 'A cargo pod, split open long ago. The mine crew, where there is one, knows which pieces are alloy.') },
        ],
      },
      inside: {
        text: 'There is dust in the air plant. The duty hand is breathing through a sock.',
        options: [
          { id: 'dome', label: 'Let the dome carry the air', need: ['built', 'garden'], why: 'Needs a hydroponics dome there', then: found([['gain', 'insight', 3]], 'The plants do the work of the plant. The duty hand sleeps among them and takes readings.') },
          { id: 'filters', label: 'Send fresh filters through', then: found([['lose', 'supply', 5]], 'Two crates through the gate, and breathing is free again.') },
          { id: 'wash', label: 'Strip and wash the air plant', check: { skill: 'craft', diff: 0, tags: ['tech'], ...wary },
            on: { success: found([['gain', 'insight', 4]], '{lead} finds the dust is mostly tiny shells, and bags a sample.'), failure: found([['strain', 'lead', 1], ['lose', 'supply', 2]], '{lead} is still finding parts at midnight.') } },
        ],
      },
    },
  },
  {
    id: 'call_stones', title: 'Stones on the step', line: 'Lights came to the outpost in the night.',
    ignored: { text: 'The duty hand will leave the stones and keep the floodlights on.', fx: [['gain', 'insight', 2]] }, did: 'The duty hand photographed the stones and kept the floodlights on.',
    nodes: {
      start: {
        text: 'At night a line of small lights came to the edge of ours at {world}, and stopped. This morning there is a neat stack of grey stones on the step.',
        options: [
          { id: 'ask', label: 'Ask them in as neighbours', need: ['owner', 'minor'], why: 'Nobody else lives there', then: { text: 'The neighbours do not come in. They do stay to talk, which is new.', fx: [['friend', 'here', 1]], goto: 'gift' } },
          { id: 'lab', label: 'Ask the field lab who they are', need: ['built', 'field_lab'], why: 'Needs a field lab there', then: { text: 'The lenses have them: long grazers with lamps on their backs, building cairns as they go.', goto: 'gift' } },
          { id: 'leave', label: 'Leave something on the step', check: { skill: 'accord', diff: 0, tags: ['talk'], ...wary },
            on: { success: found([], '{lead} chooses a steel washer. By morning it sits on top of a taller stack.', 'gift'), failure: found([], '{lead} chooses a ration bar. It is returned, opened.', 'gone') } },
          { id: 'lights', label: 'Turn on every floodlight', then: { text: 'Everything beyond the fence goes very still, and then very empty.', goto: 'gone' } },
        ],
      },
      gift: {
        text: 'Next night the stones are laid out flat: the gate, the outpost, and a third mark off to the east.',
        options: [
          { id: 'walk', label: 'Walk out to the third mark', check: { skill: 'scout', diff: 0, tags: ['ruin'], ...wary },
            on: { success: found([['survey', 3], ['gain', 'insight', 4]], '{lead} guides our hand to a dry cistern full of old tools.'), failure: found([['survey', 1]], '{lead} loses the bearing. The hand comes home by the lamps of strangers.') } },
          { id: 'copy', label: 'Copy the pattern for analysis', then: found([['gain', 'insight', 5]], 'The spacing is exact to a hair. Somebody out there has a very good eye.') },
        ],
      },
      gone: {
        text: 'No lights tonight. The stones are still there, each one turned over.',
        options: [
          { id: 'restack', label: 'Stack them as they were', then: found([['gain', 'influence', 1], ['gain', 'insight', 2]], 'A week later there is one more stone on top. We take it that we are forgiven.') },
          { id: 'sample', label: 'Send one home for testing', then: found([['gain', 'insight', 5], ['echo', 1]], 'The stone is warm on the inside, and stays warm.') },
        ],
      },
    },
  },
  {
    id: 'call_count', title: 'The count is short', line: 'Stores are going missing with the hatch shut.',
    ignored: { text: 'The duty hand will seal the panel and write off the bricks.', fx: [['lose', 'supply', 4]] }, did: 'The duty hand sealed the panel and wrote off the bricks.',
    nodes: {
      start: {
        text: 'The duty hand on {world} has counted the stores twice. Nine ration bricks are gone, the hatch log is blank, and something scratches behind the wall.',
        options: [
          { id: 'loader', label: 'Check the depot loader records', need: ['built', 'barn'], why: 'Needs a supply depot there', then: { text: 'The loader has been carrying a passenger. It gets off at panel six.', goto: 'found' } },
          { id: 'panel', label: 'Open the panel and look in', check: { skill: 'scout', diff: 0, tags: ['beast'], ...wary },
            on: { success: found([], '{lead} has the light off and the panel open without a sound.', 'found'), failure: found([], '{lead} says to reach in. The hand thinks better of it, too late for the torch.', 'bitten') } },
          { id: 'trap', label: 'Set a trap with one brick', then: { text: 'The brick goes. The trap stays empty. The panel behind it is now loose.', fx: [['lose', 'supply', 1]], goto: 'found' } },
        ],
      },
      found: {
        text: 'Behind the panel is a nest of cable ends and ration foil, and in it a small many-legged tenant with its young.',
        options: [
          { id: 'study', label: 'Hand the nest to the field lab', need: ['built', 'field_lab'], why: 'Needs a field lab there', then: found([['gain', 'insight', 9]], 'They build with our foil and sing to their young. The lab asks for a second nest.') },
          { id: 'move', label: 'Move the whole nest outdoors', then: found([['gain', 'supply', 4]], 'The family moves. Under the nest are seven of the nine bricks, barely chewed.') },
          { id: 'corner', label: 'Leave them their corner', then: found([['lose', 'supply', 2], ['gain', 'insight', 5]], 'One brick a week buys a close view of how something alien brings up children.') },
        ],
      },
      bitten: {
        text: 'Something in there has jaws, and has used them on the torch.',
        options: [
          { id: 'seal', label: 'Seal it in, write off the bricks', then: found([['lose', 'supply', 4]], 'The panel is welded. The scratching moves to the other wall.') },
          { id: 'gloves', label: 'Dangerous: go in with heavy gloves', check: { skill: 'force', diff: 0, tags: ['beast'], ...risk },
            on: { success: found([['gain', 'supply', 6]], '{lead} comes out with the tenant in one fist and most of the bricks in the other.'), failure: found([['lose', 'supply', 2]], 'It goes through the glove. {lead} decides it can have the wall.') } },
        ],
      },
    },
  },
];
