// Scenes the rules ask for by name, and a few that fit anywhere.
import type { Encounter } from '../../core/types.ts';

export const encounters: Encounter[] = [
  {
    id: 'quiet_place', title: 'No contacts', called: true,
    text: 'No contacts. No signals, no movement, no heat. For the first time since the gate closed behind you, every instrument is silent. {victim} puts one hand flat on the ground and leaves it there. "It has a pulse," says {victim}. "One beat a minute."',
    options: [
      { id: 'sit', label: 'Lamps off, and rest for an hour', then: { text: 'Nobody uses the radio for an hour. When the lamps come on again, everybody\'s hands are steady.', fx: [['strain', 'all', -1]] } },
      { id: 'gather', label: 'Collect what is useful while it lasts', then: { text: 'Filters, good cable, half a crate of somebody\'s spare parts. You shoulder the packs, and every instrument comes back to life at once.', fx: [['pay', 'supply', 0.4]] } },
    ],
    variants: [
      { text: 'Nothing within range is alive, armed or counting down. {victim} asks the scanner again, and it still says so. In front of you a wall curves up out of the ground, smooth as an eyelid. Where your lamps touch it, it lights up from the inside: a slow drift of gold points, and every one of them is a star.',
        swap: ['gather', { id: 'chart', label: 'Record the wall while nothing stops you', then: { text: 'You photograph all of it. At home they will compare it with our own maps, and find that four of the stars are missing from ours.', fx: [['pay', 'insight', 0.4]] } }] },
      { text: 'The light drops as you come in. The cold lets go of your suits. Then low shelves rise out of the ground, without a sound, each of them exactly as long as one of you. {victim} counts them twice. There is one for everybody, and one left over.',
        swap: ['sit', { id: 'lie', label: 'Lie down on the shelves for an hour', then: { text: 'They are warm, and they fit. You all wake at the same second. The shelf that was left over has a hollow in it now, as if somebody had got up first.', fx: [['strain', 'all', -1]] } }] },
    ],
  },
  {
    id: 'rescue', title: 'One of ours', called: true, tags: ['hazard'],
    text: 'A suit beacon, ours, at three per cent. Then a voice on the emergency channel, hoarse and slow, reading out the same report it must have read every hour: name, position, air. It stops halfway. "Carillon?" it says. "I can see your lights." Between you and the voice the ground has fallen in.',
    options: [
      { id: 'path', label: 'Find a safe way across to them', check: { skill: 'scout', diff: -1, tags: ['hazard'] }, on: {
        success: { text: '{lead} finds a way over and marks every step, because the way back has to carry more. Nobody lets go of anybody until the gate is in sight.', fx: [['rescue']] },
        failure: { text: 'The first way over collapses, and the second costs more than it should. But nobody is spending another night here.', fx: [['rescue']] } } },
      { id: 'carry', label: 'Go straight across and carry them out', check: { skill: 'force', diff: 0, tags: ['hazard'], harm: 'heavy' }, on: {
        success: { text: '{lead} does not stop to test the ground, going or coming. The beacon is at one per cent when somebody switches it off by hand.', fx: [['rescue']] },
        failure: { text: 'The ground goes while {lead} is on the way back. They climb out together, and afterwards neither can say who was carrying whom.', fx: [['rescue']] } } },
    ],
    variants: [
      { text: 'There is writing here in our own alphabet. ALIVE, it says, with an arrow, and under it a stroke for every day since we lost them. The last stroke is an hour old. The arrow points across a slope of wreckage that is still settling. On the other side a lamp goes on, off, and on.',
        swap: ['carry', { id: 'line', label: 'Fire a line across and haul them over', check: { skill: 'craft', diff: 0, tags: ['hazard'], harm: 'heavy' }, on: {
          success: { text: 'The line holds. {lead} brings it in by hand, metre by metre, and does not look up until there is a glove on the end of it, holding on.', fx: [['rescue']] },
          failure: { text: 'The anchor tears out with the line fully loaded. {lead} stops it, with both hands and most of one shoulder, and goes on hauling.', fx: [['rescue']] } } }] },
      { text: 'The scanner has a heartbeat: human, slow, somewhere under the wreckage ahead, and getting faster since your lamps came on. Then the knocking starts, metal on metal. It is the seven notes of our own gate, over and over, so that nobody could possibly take it for anything else.',
        swap: ['path', { id: 'read', label: 'Work out what can be moved safely', check: { skill: 'lore', diff: -1, tags: ['hazard'] }, on: {
          success: { text: 'Two beams carry all of it, {lead} says, and the rest is only lying there. The rest takes ten minutes. The knocking stops when a hand comes through.', fx: [['rescue']] },
          failure: { text: '{lead} is right about every beam but one. It costs an hour and some skin, and then there is a hand, and somebody takes it.', fx: [['rescue']] } } }] },
    ],
  },
  {
    id: 'old_well', title: 'Seven lamps', tier: [1, 2],
    text: 'Nine hundred small lamps are set in the ground, in rows, and all of them are dead except seven. The seven pulse, each in its own rhythm, never together. The others did not fail at random. They went out from the edges inwards. While you watch, one of the seven misses a beat.',
    options: [
      { id: 'open', label: 'Open the panel and take the power store', check: { skill: 'craft', diff: 0, tags: ['ruin', 'tech'] }, on: {
        success: { text: 'Under the lamps lies a power store as long as {lead}\'s arm, nearly full. {lead} leaves just enough in the circuit to keep seven lamps alive.', fx: [['pay', 'supply', 1.2]] },
        failure: { text: 'The cover comes up. So does the charge that has kept seven lamps burning for several centuries, and it goes through {lead}.' } } },
      { id: 'tally', label: 'Write down the seven rhythms', check: { skill: 'lore', diff: 1, tags: ['ruin'] }, on: {
        success: { text: 'Seven rhythms, seven symbols. {lead} writes them in a row, and everybody understands at the same moment. It is the address of a gate, and that gate is still running.', fx: [['chords', 1], ['pay', 'insight', 0.6]] },
        failure: { text: '{lead} has five of them for certain. The sixth changes when anybody looks straight at it. Hours later {lead} still sees it, eyes shut.' } } },
      { id: 'leave', label: 'Take the spare parts and leave it running', then: { text: 'Cable, clamps, a sealed case of new lamps. Somebody had meant to come back and replace the dead ones. You try one. It stays dark.', fx: [['pay', 'supply', 0.5]] } },
    ],
    variants: [
      { text: '{victim} has stepped on a light. It is the size of a thumbnail, set in the ground, and round it are hundreds more in straight rows, all dead. In the middle seven are still going, each keeping its own time. Somebody has scratched a small cross beside every lamp that failed. The last cross is new.',
        swap: ['leave', { id: 'refit', label: 'Fit new lamps from the spare case', then: { text: 'You fit sixty before the case is empty. The sixtieth burns for one second, very bright, and goes out. Underneath the case is a second one, with tools.', fx: [['pay', 'supply', 0.5]] } }] },
      { text: 'From a distance it could be a city at night, seen from orbit. Close up it is a slab of black glass with nine hundred lamps in it. Seven are lit, and beat like seven hearts in seven different bodies. The dead ones are cold when you touch them. The seven are warm, and one is cooling.',
        swap: ['open', { id: 'lift', label: 'Lift the slab and see what feeds it', check: { skill: 'force', diff: 0, tags: ['ruin', 'hazard'] }, on: {
          success: { text: '{lead} gets the edge up, and light pours out from under it. The space below is packed with charged cells, and only one of them is connected.', fx: [['pay', 'supply', 1.2]] },
          failure: { text: 'It comes up a hand\'s width, and something below pulls it back down. {lead} has not let go yet.' } } }] },
    ],
  },
  {
    id: 'salvors', title: 'First come', tier: [1, 3], fight: true, tags: ['combat', 'talk'],
    text: 'Four people in patched pressure suits are cutting the engine out of a crashed lander. The cutter stops. Four helmets turn. Then the beam comes on again, a good deal longer than the work needs, and draws a line on the ground between them and you.',
    options: [
      { id: 'share', label: 'Offer to help, for a share', check: { skill: 'accord', diff: 0, tags: ['talk', 'trade'] }, on: {
        success: { text: '{lead} asks what the engine weighs. They look at each other, and then at how many of you there are. It takes all day, and everybody leaves with something that works.', fx: [['pay', 'supply', 0.8], ['deed', 'trade']] },
        failure: { text: '"We had helpers before," says the one with the cutter. "They wanted a share too."', fx: [['clash', 'salvors']] } } },
      { id: 'sneak', label: 'Wait until they sleep, and take it then', check: { skill: 'scout', diff: 1, tags: ['stealth'] }, on: {
        success: { text: 'Their guard sits facing the gate, because that is where trouble comes from. {lead} comes from the other side, four times.', fx: [['pay', 'supply', 1.3], ['deed', 'theft']] },
        failure: { text: 'A helmet lamp swings round and stops. {lead} is in the middle of it, with both arms full of engine.', fx: [['clash', 'salvors', { strength: 1 }]] } } },
      { id: 'fight', label: 'Take the lander off them', then: { text: 'Nobody calls a warning. The beam swings up, the four suits spread out, and there is nothing left to say.', fx: [['clash', 'salvors', { pay: 1.3 }], ['deed', 'violence']] } },
    ],
    variants: [
      { text: 'TAKEN is burned into the hull of a crashed lander, in letters as high as a door, and the edges are still glowing. Four scavengers climb down when they see you. One has a cutting beam, one a length of rotor blade. The youngest has the pilot\'s seat strapped to her back. It has been wiped clean.',
        swap: ['sneak', { id: 'far_side', label: 'Strip the far side while they guard this one', check: { skill: 'craft', diff: 1, tags: ['stealth', 'tech'] }, on: {
          success: { text: '{lead} takes the hull plates off in silence, passes out what is behind them, and puts the plates back. They are still guarding it when you leave.', fx: [['pay', 'supply', 1.3], ['deed', 'theft']] },
          failure: { text: 'One plate falls. On the other side four people stop talking, and then you hear them run.', fx: [['clash', 'salvors', { strength: 1 }]] } } }] },
      { text: '"That is far enough," says a stranger, on your own radio channel. Four figures are standing on top of a crashed lander with a cutting beam between them. Its distress call is still going out. They have turned it down, but not off. "We answered first," says the voice. "By our rules that makes it ours."',
        swap: ['fight', { id: 'rush', label: 'Rush them before the beam warms up', then: { text: 'It needs four seconds to warm up. You are halfway there when somebody on the hull says so, out loud, to the others.', fx: [['clash', 'salvors', { pay: 1.3 }], ['deed', 'violence']] } }] },
    ],
  },
];
