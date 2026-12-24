// Short lines that are not scenes: arriving, coming home, waiting, and what is said when the person who should have said it is dead.
import type { BiomeId, CrewId } from '../core/types.ts';
import type { SeasonDef } from '../core/defs.ts';

/** Said as the team comes through. {a} is one of them. */
export const ARRIVE: Record<BiomeId, string[]> = {
  meadow: [
    'Breathable, says the visor. {a} checks it three times before believing it.',
    'Two moons in daylight. The forest leans towards the smaller one.',
    'The leaves turn over as you pass, all of them, to look.',
    '{a} plants a marker beacon. Something in the trees repeats its signal.',
    'Waist-high growth, blue at the root. A path opens in it, unasked.',
    'No birdsong. {a} notices first, and stops walking.',
  ],
  lantern: [
    'The forest lights up where you stand, and goes dark behind you.',
    '{a} switches off the lamp. The glow holds. So does the breathing.',
    'Spore count rising. Seals closed. Nobody touches the pale ones.',
    'Every trunk pulses at the same rate. It is {a}\'s heart rate.',
    'Your shadows fall four ways, and one of them is late.',
    'Light runs through the canopy ahead of you, passing on the news.',
  ],
  glass: [
    'Something melted this desert from horizon to horizon. In one afternoon, says {a}.',
    'Visors to black. The ground is brighter than the sun.',
    'Every footstep sings. Far out on the plain, another footstep sings back.',
    '{a} looks down. There are towers under the glass, still standing.',
    'The sun has not moved since you came through.',
    'A crack follows {a} across the plain, and stops when {a} stops.',
  ],
  rime: [
    'Minus ninety. {a}\'s breath freezes inside the filter and tinkles.',
    'Lights under the ice, in a straight line, a long way down.',
    'Suit heaters at full. You have five hours, and then you have none.',
    'The ice booms. {a} times it. Whatever is down there keeps time.',
    'Snow is falling upwards round the gate, very slowly.',
    'A hand-shaped hollow in the ice wall. {a} counts seven fingers.',
  ],
  drowned: [
    'Forty thousand windows. As {a} looks up, one of them goes dark.',
    'The street lights come on for you, one block ahead.',
    'No dust, no bones, no damage. Every door in the avenue stands open.',
    'Your radio finds a local channel. It is somebody breathing in.',
    '{a} steps on a kerb, and the whole avenue starts to hum.',
    'The towers have no stairs. Whoever lived here did not need them.',
  ],
  salt: [
    'No air, no wind. White terraces, and lights moving along the highest.',
    'Your boots make no sound. {a} keeps looking back for the prints.',
    'Stars at noon. The horizon is so sharp it looks cut.',
    'An engine is running under the plain. {a} feels it in both knees.',
    'Oxygen: six hours. {a} taps the gauge. Still six hours.',
    'Somebody has raked the salt round the gate. Perfect circles, no footprints.',
  ],
  storm: [
    'The lightning goes up. {a} says to stay low, and does not joke.',
    'The gate stands on a mesa. Below it, the clouds are circling.',
    'Static crawls over {a}\'s visor and settles into a grid.',
    'Something enormous turns over inside the storm, and goes back to grazing.',
    'Thunder before the flash. {a} checks the clock, then checks it again.',
    'Gusts of two hundred. Clip on, all of you, and lean.',
  ],
  works: [
    'A production line eleven kilometres long. Every machine faces the gate.',
    '{a} lays a glove on the furnace. Cold for centuries. It ticks once.',
    'Half a wheel hangs from the crane, exactly where work stopped.',
    'Your lamps reach the ceiling on the second try.',
    'Fresh oil on the rails. {a} holds up a wet fingertip.',
    'Rows of alloy hammers on the wall. One hook is empty.',
  ],
  reef: [
    'That is no mountain range, says {a}. It has a spine.',
    'You came out inside the skull. Daylight falls in through one eye.',
    'Ribs as high as launch towers. Something has strung wire between them.',
    '{a} knocks on the bone. A kilometre away, something knocks back.',
    'The teeth are taller than the gate. Nobody has found the lower jaw.',
    'It died facing the gate. So did all the others.',
  ],
  hulk: [
    'It is raining in the main corridor. The clouds are on deck nine.',
    'Emergency lighting, says {a}. After six thousand years, still an emergency.',
    'A door closes far aft. Then the next one. Then a nearer one.',
    'Gravity pulls to the left here. {a} walks on the wall.',
    'The ship asks you something, in a voice that has worn out.',
    'The hull is open to the stars. The air stays in regardless.',
  ],
};

/** Said when they are back. {a} is one of them. */
export const HOME: Record<'well' | 'hurt' | 'driven' | 'lost', string[]> = {
  well: [
    'All signatures home. Haverkamp closes the gate and starts breathing again.',
    '{a} pulls off the helmet and just stands there, smelling Earth.',
    'Helmets off, and everybody talks at once. The recorder gets all of it.',
    'Decontamination, nine minutes. Through the glass, {a} is already drawing a map.',
    'The same number back as went out. Control is on its feet.',
    'Alien dust on the ramp. {a} looks back at the water, and grins.',
  ],
  hurt: [
    '{a} walks down the ramp unaided, and folds up at the bottom of it.',
    'Medical team to the chamber. {a} says it can wait. It cannot.',
    'All home. One of the suits is sealed with somebody else\'s belt.',
    'The gate shuts. In the quiet, everyone can hear how {a} is breathing.',
    'They carry {a} past control. {a} lifts one thumb at the glass.',
    'Blood on the ramp, and none of it alien. Everybody came back.',
  ],
  driven: [
    'They come through running. "Shut it!" shouts {a}. "Shut it now!"',
    'The water closes behind {a}. Something hits it from the other side.',
    'Scorched armour, empty magazines, most of the equipment left behind.',
    '{a} keeps a rifle on the gate for an hour after it goes dark.',
    'Nobody sits down. {a} asks how thick the blast doors are.',
    'Mission time: a third of what was planned. Nobody asks why, yet.',
  ],
  lost: [
    'Haverkamp counts them down the ramp. She waits. The gate stays open.',
    'One signature short. {a} keeps saying the call sign into the radio.',
    '{a} comes down the ramp carrying two helmets.',
    'We held the gate until the reactor alarms went. Nobody else came.',
    'The debrief lasts four minutes. {a} looks at the empty chair for all of them.',
    'There is a locker nobody opens tonight.',
  ],
};

/** The sentence before somebody else speaks, when the person who should have is dead. One for each season. */
export const MISSED: Partial<Record<CrewId, string[]>> = {
  maud: [
    'Maud would have heard it before the alarm did. I needed the alarm.',
    'It is in Maud\'s notes, underlined twice. I have only now understood it.',
    'I slowed it down, the way Maud would have. Listen.',
  ],
  idris: [
    'Idris would have had a joke for this. A dreadful one.',
    'I have counted us twice. Somebody has to, now.',
    'Idris would be standing between you and that door. So I am.',
  ],
  pilar: [
    'Pilar would have found the exit before the question. I found the question.',
    'Two ways out of here. Pilar would have known a third.',
    'Pilar needed six words for this. Forgive me, I need more.',
  ],
  teodor: [
    'Teodor would have asked the machine. I had to read the manual.',
    'The console still answers in his voice. He recorded the warnings himself.',
    'I put my hand on the casing, as he did. It is running hot.',
  ],
  amadou: [
    'Amadou left instructions for this. The first is: "Breathe. Then look."',
    'He would have been awake already. I had to be woken.',
    'Amadou would ask how you are before he told you. How are you?',
  ],
  odile: [
    'Odile would have enjoyed this. I have only survived reading it.',
    'She left a file for this. It is labelled "When they lie".',
    'Odile would let them speak first. So I let them. Here it is.',
  ],
  aafke: [
    'Aafke would have told you what this means in Haven. I can only guess.',
    'In Haven they would have sent her to say this. They asked me.',
    'I have her helmet recorder here. She had already worked it out.',
  ],
  remainder: [
    'Remainder would demand a source. The source is Remainder.',
    'In their law they had been dead for a while. In ours, not. I quote them.',
    'Remainder wrote it down for whoever came next. That is me.',
  ],
  ineluct: [
    'This has not been counted. Ineluct would be ashamed of us.',
    'I have the slate. It comes to one fewer than yesterday.',
    'Ineluct\'s count stops at this line. I will carry on from there.',
  ],
  peg: [
    'Vesper would have repaired this by now, and inspected us afterwards.',
    'We have not been inspected since Vesper. I still stand up straight.',
    'Vesper listed me as equipment, serviceable. I am trying to be.',
  ],
};

/** While something loads. */
export const WAITING: string[] = [
  'Bringing the reactor up to power.',
  'Pressurising the gate chamber.',
  'Listening for all seven symbols.',
  'Rotating twelve telescopes. Slowly. They are old.',
  'Sealing blast doors one to nine.',
  'Blast door six reports open. Checking.',
  'Blast door six was never open.',
  'Counting heartbeats in the chamber. One too many.',
  'Counting again. Correct this time.',
  'Calculating stellar drift since 1287.',
  'Comparing this sky with yesterday\'s. Two stars short.',
  'Something is knocking. Checking the schedule.',
  'Venting coolant. The voices are only steam.',
  'Encrypting the Director\'s log.',
  'Waiting for an answer from the rim.',
  'Water rising. Stand clear of the gate.',
];

export const SEASONS: Record<1 | 2 | 3, SeasonDef> = {
  1: {
    title: 'First Signal',
    question: 'Who was here before us?',
    text: 'The gate under the desert opens on other suns. You have six people, a reactor older than most of them, and hundreds of signals nobody can explain. Every activation sends a pulse through the Lattice. Something out there keeps a record of them.',
  },
  2: {
    title: 'Tribute',
    question: 'What do we owe, and who says so?',
    text: 'The Reign has seen the base, and knows the way back. Four hundred systems pay for having used a gate once. Now somebody is working out what Earth owes, with interest. They are in no hurry. They have our address.',
  },
  3: {
    title: 'The Silence',
    question: 'Who gets to say stop?',
    text: 'The farthest gate no longer answers. No attack, no wreckage, no distress call: the lights were still on when the signal ended. Whatever did it is moving inwards from the rim, star by star. Every night the long-range sensors hear a little less.',
  },
};
