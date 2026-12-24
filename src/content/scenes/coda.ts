// What happens in the Coda, the small galaxy beyond the rim, and nowhere else. The first gates were made here. Nobody from our galaxy has
// ever come this far, and the Silence has not either.
import type { Encounter } from '../../core/types.ts';

export const encounters: Encounter[] = [
  {
    id: 'coda_first',
    title: 'Home, from outside',
    coda: true,
    called: true,
    text: 'You step out under a black sky with one thing in it: a wheel of light, tilted, as wide as your two hands. Every star that has ever had a name is in there. {victim} covers it with a thumb. Behind you the gate ticks as it cools. It has been used once before.',
    options: [
      {
        id: 'measure',
        label: 'Turn every instrument on that light',
        check: { skill: 'lore', diff: 0, tags: ['lattice'], harm: 'none' },
        on: {
          success: { text: 'From here the whole Lattice fits in one picture: thousands of gates, breathing. At one edge a piece is missing, clean as a bite. You can see which way the Silence is going.', fx: [['pay', 'insight', 2], ['hush', -2], ['flag', 'coda_seen']] },
          failure: { text: 'The picture is a hundred and sixty thousand years old. You have measured, very exactly, a galaxy that is no longer there.', fx: [['pay', 'insight', 0.6]] },
        },
      },
      {
        id: 'gate',
        label: 'Find out who used this gate',
        check: { skill: 'craft', diff: 0, tags: ['tech', 'lattice'], harm: 'none' },
        on: {
          success: { text: 'It has seven blades of pale metal and no inscription, burned away or otherwise. Under the dust, {lead} finds the tool marks. This one was made by hand. All the others are copies.', fx: [['pay', 'bellmetal', 1.4], ['chords', 1], ['flag', 'coda_first_gate']] },
          failure: { text: 'The dust under it has been undisturbed for so long that it has turned to stone. Whoever came through went one way.', fx: [['chords', 1]] },
        },
      },
      {
        id: 'sit',
        label: 'Give everybody ten minutes to look',
        then: { text: 'Nobody speaks. Somebody works out that all the light you have ever seen, on any night, came from inside that smear. Then you check your seals, and go to work.', fx: [['strain', 'all', -2], ['bond', 1]] },
      },
    ],
  },
  {
    id: 'coda_masts',
    title: 'One mast for every star',
    coda: true,
    once: true,
    tags: ['lattice', 'stealth'],
    text: 'Masts to the horizon, thin as wire, tens of thousands of them. Each one hums a note of its own. {ear} walks between them with closed eyes and stops at one that is shaking. "This is ours," says {ear}. "This is what we sound like."',
    cast: { ear: ['maud', 'listener', 'any'] },
    options: [
      {
        id: 'damp',
        label: 'Hold our mast until it is still',
        check: { skill: 'lore', diff: 1, tags: ['lattice'], harm: 'light' },
        on: {
          success: { text: 'It fights like something alive, and then it stops. At Carillon Base every tracking screen loses us at the same moment. It takes Haverkamp a minute to understand that this is good news.', fx: [['echo', -18]] },
          failure: { text: 'It throws {lead} off twice. The second time the masts on both sides start to shake as well, and it is a while before the row is quiet.', fx: [['echo', 4]] },
        },
      },
      {
        id: 'listen',
        label: 'Find the ones that have stopped',
        check: { skill: 'scout', diff: 0, tags: ['ruin'], harm: 'light' },
        on: {
          success: { text: 'A whole field stands still, right up to a sharp line. The masts along that line are slowing down. {lead} writes their notes on a sleeve: these are the next to go.', fx: [['hush', -2], ['pay', 'insight', 1.6]] },
          failure: { text: 'They walk among still masts for four hours, and every one of them is warm. Nobody wants to stay for the night.', fx: [['pay', 'insight', 0.6]] },
        },
      },
      {
        id: 'cut',
        label: 'Take three of the still ones home',
        then: { text: 'They come down without a sound and weigh almost nothing. Folded up, they fill two cases with alloy so pure that it has no colour. Around the gap the others lean in a little.', fx: [['pay', 'bellmetal', 1.6]] },
      },
    ],
  },
  {
    id: 'coda_four',
    title: 'Six blades',
    coda: true,
    once: true,
    tags: ['tech', 'lattice'],
    text: 'A gate in a workshop as wide as a valley, with six blades where seven should be. The seventh lies on a cradle beside it, finished, polished, ready to be lifted. A tool as long as a train is still pointing at the place where it should go.',
    options: [
      {
        id: 'lift',
        label: 'Finish the job',
        check: { skill: 'craft', diff: 2, tags: ['tech', 'hazard'], harm: 'normal' },
        on: {
          triumph: { text: 'The blade goes home with one note, and the valley answers. The new gate opens a finger wide, looks at you all, and closes. Three addresses are burning on the wall.', fx: [['chords', 3], ['pay', 'insight', 2]] },
          success: { text: 'It takes nine hours and every joint in the crane. The blade settles, and a row of lamps comes on that has waited longer than there have been people. Something here is pleased.', fx: [['chords', 2], ['pay', 'insight', 1.2]] },
          failure: { text: 'The tool wakes up before the blade is in place. It finishes the movement it began, and {lead} is standing in the way of it.' },
        },
      },
      {
        id: 'take',
        label: 'The blade is coming with us',
        check: { skill: 'force', diff: 1, tags: ['hazard'], harm: 'normal' },
        on: {
          success: { text: 'Forty tonnes of alloy that nobody has ever used. It rides home on two sledges, humming one long note. At the gate it takes six people to persuade it.', fx: [['pay', 'bellmetal', 2], ['deed', 'theft']] },
          failure: { text: 'It slides off the sledge and goes on sliding, down the valley, singing. It is out of sight before it is out of hearing.', fx: [['pay', 'bellmetal', 0.5]] },
        },
      },
      {
        id: 'read',
        label: 'Copy the drawings and touch nothing',
        then: { text: 'The plans are cut into the floor at full size. It takes a day to walk along them all. On the way back somebody notices that the floor has been swept.', fx: [['pay', 'insight', 1.8]] },
      },
    ],
  },
  {
    id: 'coda_prints',
    title: 'Our own size',
    coda: true,
    once: true,
    tags: ['ruin', 'hazard'],
    text: 'Boot prints in the frost, five pairs, coming this way. {victim} sets a foot into the first one. It fits, down to the worn heel. The tracks run back up the slope to a ledge, and there they stop. There is nobody on the ledge.',
    options: [
      {
        id: 'follow',
        label: 'Go up and stand on the ledge',
        check: { skill: 'scout', diff: 1, tags: ['climb', 'hazard'], harm: 'light' },
        on: {
          success: { text: 'From up there you see a hatch that nobody could see from below, and beside it, in the frost, an arrow drawn with a glove. It is {lead}\'s handwriting. The stores behind the hatch are full.', fx: [['pay', 'supply', 2.2], ['flag', 'coda_prints']] },
          failure: { text: 'The ledge comes away under {lead}. In the fall there is time to see five people on the slope below, looking up, and then nobody.' },
        },
      },
      {
        id: 'draw',
        label: 'Leave a message for whoever comes next',
        then: { text: '{lead} draws an arrow in the frost, for no good reason, and feels better for it. An hour later the scanner finds a store of fuel cells exactly where it points.', fx: [['pay', 'supply', 1.2], ['strain', 'lead', -1]] },
      },
      {
        id: 'cast',
        label: 'Take a cast, and stay off the slope',
        check: { skill: 'lore', diff: 0, tags: ['ruin'], harm: 'none' },
        on: {
          success: { text: 'The frost in the prints is eleven thousand years old. So is the frost under it. The lab will be very quiet about this one.', fx: [['pay', 'insight', 1.7]] },
          failure: { text: 'The cast sets, and the print is gone when you lift it: all five of them, up to the ledge, as if somebody had taken them back.', fx: [['pay', 'insight', 0.5], ['strain', 'lead', 1]] },
        },
      },
    ],
  },
  {
    id: 'coda_answer',
    title: 'It answers first',
    coda: true,
    once: true,
    tags: ['talk', 'lattice'],
    text: '"We hear you, Carillon," says the radio, in a voice that is nobody\'s. "Seven people. One is limping." You are three, and nobody is hurt. {ear} checks the time stamp twice. The signal was sent from this planet, and it will be sent in about four hours.',
    cast: { ear: ['maud', 'listener', 'any'] },
    options: [
      {
        id: 'ask',
        label: 'Ask what happens in four hours',
        check: { skill: 'accord', diff: 1, tags: ['talk'], harm: 'strain' },
        on: {
          success: { text: '"You are standing on it," says the voice. You are fifty metres away when the ground goes. In the hole it leaves lies a cavern full of things that somebody wanted you to have.', fx: [['relic', 'random'], ['pay', 'supply', 1]] },
          failure: { text: '"You asked that," says the voice, and sounds sorry. In four hours somebody turns an ankle, and four strangers in pressure suits walk past in the distance and do not look round.', fx: [['strain', 'all', 1], ['pay', 'insight', 1]] },
        },
      },
      {
        id: 'silent',
        label: 'Say nothing. Wait four hours.',
        then: { text: 'At the exact second the transmitter in {lead}\'s pack switches itself on, says one sentence in a voice that is nobody\'s, and burns out. The recording is worth more than the radio.', fx: [['pay', 'insight', 1.8]] },
      },
      {
        id: 'trace',
        label: 'Find the transmitter before it sends',
        check: { skill: 'craft', diff: 1, tags: ['tech'], harm: 'light' },
        on: {
          success: { text: 'It is a gate blade, alone on a hill, using itself as an antenna. It has been practising our language on the wind. {lead} teaches it a few more words, and it says where the others are.', fx: [['chords', 2], ['deed', 'mercy']] },
          failure: { text: 'You reach the hill as the message goes out. It is much louder than you expected, and it knows your names.' },
        },
      },
    ],
  },
  {
    id: 'coda_day',
    title: 'The air falls down',
    coda: true,
    tags: ['hazard'],
    text: 'The sun touches the horizon, and the air begins to snow. On this planet the whole atmosphere freezes every night and lies on the ground until morning, waist deep. The suits will take the cold. The way back to the gate is two hours. Night lasts for nine days.',
    options: [
      {
        id: 'run',
        label: 'Run with the edge of the light',
        check: { skill: 'scout', diff: 1, tags: ['hazard', 'climb'], harm: 'normal' },
        on: {
          success: { text: 'You run for two hours with the sunset on your heels and the sky coming down behind you. The last ridge is lined with ore that the thaw has washed out. There is just time for two armfuls.', fx: [['pay', 'bellmetal', 1.2], ['pay', 'supply', 0.8]] },
          failure: { text: 'The dark catches you on the last slope. You wade the final hundred metres through blue snow that used to be the air, with frost growing on the inside of the glass.' },
        },
      },
      {
        id: 'burn',
        label: 'Make a fire big enough to breathe',
        check: { skill: 'craft', diff: 1, tags: ['hazard', 'tech'], harm: 'light' },
        on: {
          success: { text: 'One fuel cell, opened carefully, melts a room into the falling sky. You sit in the only weather on the planet, eat, and read what the ice has kept: layer upon layer of nights.', fx: [['pay', 'insight', 1.6], ['strain', 'all', -1]] },
          failure: { text: 'It burns for six minutes and then it has nothing left to burn. In the dark the walls of the room begin to close.' },
        },
      },
      {
        id: 'shell',
        label: 'Dig in and wait for morning',
        cost: { supply: 8 },
        then: { text: 'Nine days in a tent under four metres of air. Everybody has told their best story by the third. On the tenth the sky gets up off the ground, all at once, with a sigh.', fx: [['bond', 1], ['pay', 'supply', 1.4], ['xp', 'all', 1]] },
      },
    ],
    variants: [
      { text: 'You step out into snow up to your hips, and it is breathing. When the sun clears the ridge the snow gets up and becomes a sky. All day there is weather. Now the light is going, the first flakes of air are falling, and the gate is two hours away.' },
      { text: 'Somebody was caught here before you: a tower of empty tanks, each one opened from the inside. The sun is on the horizon. In twenty minutes this planet will put its air down on the ground for nine days, and you are standing two hours from the gate.' },
    ],
  },
  {
    id: 'coda_moon',
    title: 'A door in a moon',
    coda: true,
    once: true,
    tags: ['ruin', 'stealth'],
    text: 'The moon hangs so low that it has scraped a road through the hills. There is a door in the underside of it, and a ladder that reaches down to within a jump of the ground. Once an hour it passes over your heads. Behind the door it is daytime.',
    options: [
      {
        id: 'jump',
        label: 'Jump for the ladder',
        check: { skill: 'force', diff: 1, tags: ['climb', 'hazard'], harm: 'normal' },
        on: {
          success: { text: 'Inside, a small sun on a rail lights a hall of empty suits, for a hundred kinds of body. The last one in the row has two arms, two legs, and your height.', fx: [['relic', 'random'], ['pay', 'insight', 1.4], ['flag', 'coda_suits']] },
          failure: { text: 'Fingers close on the last rung and it is ice. {lead} is carried over two hills before letting go above the softest thing in sight, which is gravel.' },
        },
      },
      {
        id: 'road',
        label: 'Search the road it has scraped',
        check: { skill: 'scout', diff: 0, tags: ['ruin'], harm: 'light' },
        on: {
          success: { text: 'Things have been falling out of that door for a very long time. You fill four cases, and step aside once an hour.', fx: [['pay', 'supply', 1.4], ['pay', 'bellmetal', 0.8]] },
          failure: { text: 'Things are still falling out of that door. This one was heavy.', fx: [['pay', 'supply', 0.5]] },
        },
      },
      {
        id: 'wave',
        label: 'Stand still and see who looks out',
        then: { text: 'On the third pass somebody stands in the door, one arm up. On the fourth it is closed, and on the road stands a case with your boot size on it.', fx: [['kit', 'random'], ['pay', 'insight', 0.6]] },
      },
    ],
  },
  {
    id: 'coda_custodian',
    title: 'The first of them',
    coda: true,
    fight: true,
    tier: [3, 4],
    face: 'jack',
    tags: ['combat', 'tech'],
    text: 'This Custodian is pale, unpainted, and twice the size of any you have met. It was here before it had a name. It looks from {victim} to an empty rack on the wall, measures an arm with one finger, and opens a drawer marked for spare parts.',
    options: [
      { id: 'fight', label: 'Nobody here is a spare part', then: { text: 'The hammer comes up without any hurry. It has never met anything that said no.', fx: [['clash', 'jack', { strength: 1, resolve: 1, pay: 1.8 }]] } },
      {
        id: 'work',
        label: 'Show it that we can do its job',
        check: { skill: 'craft', diff: 1, tags: ['tech', 'lattice'], harm: 'normal' },
        on: {
          success: { text: '{lead} picks up the broken strut from the bench and mends it. The machine tries the joint, tries it again, and closes the drawer. It gives {lead} the next one. This goes on for six hours.', fx: [['pay', 'bellmetal', 1.8]] },
          failure: { text: 'It looks at the weld for a long time. Then it breaks it with two fingers, and turns back to the drawer.', fx: [['clash', 'jack', { strength: 1, pay: 1.4 }]] },
        },
      },
      {
        id: 'out',
        label: 'Back out while it looks for a label',
        check: { skill: 'scout', diff: 0, tags: ['stealth'], harm: 'light' },
        on: {
          success: { text: 'It goes through the drawer label by label, exact to the last. By the time it reaches the word for people, there are none.', fx: [['pay', 'insight', 0.8]] },
          failure: { text: 'It finds the right label at the second drawer. It is faster than anything that size should be.', fx: [['clash', 'jack', { pay: 1.4 }]] },
        },
      },
    ],
    variants: [
      { text: 'A pale Custodian sits in the road with its back to you, sorting bolts by size. It has done this for so long that the piles have become hills. When {victim} steps on one, it stops. The head comes round by itself, and the drawer in its chest slides open.' },
      { text: 'You take it for a statue until it lifts one foot. This Custodian has worn a path a metre deep, round and round a wall with nothing in it. {victim} is standing on the path. It looks for you in its list, and finds a word you can guess.' },
    ],
  },
];
