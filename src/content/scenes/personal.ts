// One small scene for each of the named crew.
import type { Episode } from '../../core/types.ts';

// These only open when that person is at home and rested, so their names can be used freely.
// Two of them leave something behind that a card may notice later (see cards_home.ts):
//   per_knock  everybody knocks on the gate before stepping through, three times and then twice
//   per_moon   Aafke has the key to the roof hatch

export const episodes: Episode[] = [
  {
    id: 'per_maud',
    title: 'Eleven kilohertz',
    personal: 'maud',
    season: 1,
    n: 101,
    from: 4,
    by: 60,
    hook: '',
    recap: 'Maud can no longer hear the highest note of the gate, and told us so.',
    place: 'station',
    face: 'maud',
    text: 'Maud plays you four recordings of the gate and asks which one is different. The fourth has a new note in it, very high, like a wire being drawn through glass. "I thought so," she says. "It is on the screen. I have listened for nine days, and there is nothing there." She has not told anybody else.',
    options: [
      {
        id: 'hear',
        label: 'Try to describe it to her',
        then: {
          text: 'You do it badly. Cold, you say. Thin. Leaving. She makes you start again until, an hour later, she shuts her eyes and nods. "Oh," says Maud. "It is asking something."',
          fx: [['strain', 'maud', -3]],
        },
      },
      {
        id: 'complain',
        label: 'Offer to be her ears above that',
        then: {
          text: '"You have no training and no patience," says Maud, and hands you the second pair of headphones. From now on, one evening a week, she tells you what you are hearing.',
          fx: [['strain', 'maud', -1], ['bond', 1]],
        },
      },
    ],
  },
  {
    id: 'per_idris',
    title: 'Three, then two',
    personal: 'idris',
    season: 1,
    n: 102,
    from: 6,
    by: 60,
    hook: '',
    recap: 'Idris told us why he knocks on the gate.',
    place: 'station',
    face: 'idris',
    text: 'Before he steps through, Idris knocks on the gate, three times and then twice. He learnt it four kilometres down, outside a dead submarine. It means: we know you are in there. For six hours somebody inside knocked back. He got the hatch open in seven.',
    options: [
      {
        id: 'ask',
        label: 'Ask him who it was',
        then: {
          text: 'He gives you nine names, and what their families told him about each. Then he tells you the worst joke you have ever heard. It was found in one of their pockets, he says. Somebody has to keep telling it.',
          fx: [['strain', 'idris', -3]],
        },
      },
      {
        id: 'hang',
        label: 'Make it standing procedure',
        then: {
          text: 'By the end of the week every team does it, three and then two, on the way out. On the way home they do it again from the other side, and whoever is on duty knocks back.',
          fx: [['strain', 'all', -1], ['flag', 'per_knock']],
        },
      },
    ],
  },
  {
    id: 'per_pilar',
    title: 'One door',
    personal: 'pilar',
    season: 1,
    n: 103,
    from: 8,
    by: 60,
    hook: '',
    recap: 'Pilar does not sleep in rooms with one door.',
    place: 'station',
    face: 'pilar',
    text: 'Pilar\'s bunk has not been slept in since she came. The motion sensors find her at three in the morning, in a crawlway above the reactor, curled round a lamp, asleep. She once spent nine days behind a rockfall. "Cabins have one door," she says, and waits to hear whether that is a problem.',
    options: [
      {
        id: 'ring',
        label: 'Have a second door cut in her cabin',
        then: {
          text: 'The miners do it in one night, through a metre of rock, and we owe them for it. Pilar tries the new hatch in both directions. She sleeps for ten hours. "Good door," she says.',
          fx: [['lose', 'influence', 1], ['strain', 'pilar', -3]],
        },
      },
      {
        id: 'wait',
        label: 'Ask her to show you the ways out',
        then: {
          text: 'It takes until morning, mostly on your stomach. The plans of this base show four ways to the surface. "Eleven," says Pilar at the top, in the wind. "Two are bad."',
          fx: [['strain', 'pilar', -1], ['xp', 'pilar', 2]],
        },
      },
    ],
  },
  {
    id: 'per_teodor',
    title: 'Last contact',
    personal: 'teodor',
    season: 1,
    n: 104,
    from: 9,
    by: 60,
    hook: '',
    recap: 'A probe that Teodor built has said its last word.',
    place: 'station',
    face: 'teodor',
    text: 'Twenty-six years ago Teodor built the thrusters of a probe that is now far beyond the last planet. Once a year it has the power to say that it is still there. This is the last year. "It sounds tired," says Teodor. "It has been very polite about it."',
    options: [
      {
        id: 'home',
        label: 'Send him to the people who launched it',
        then: {
          text: 'Nine old engineers in a dark control room, and one line on a screen. He comes back with a spare valve in his pocket. It was the twin, he says, and nobody had told it.',
          fx: [['strain', 'teodor', -5], ['away', 'teodor', 2]],
        },
      },
      {
        id: 'needs',
        label: 'Turn our twelve telescopes towards it',
        then: {
          text: 'It comes in at dawn, fainter than a snowflake landing. Teodor answers by hand, though his answer will take most of a day to arrive. "I told it that we got through a door," he says. "It always wanted to know."',
          fx: [['strain', 'teodor', -2], ['xp', 'teodor', 1]],
        },
      },
    ],
  },
  {
    id: 'per_amadou',
    title: 'Day nine of twenty-one',
    personal: 'amadou',
    season: 1,
    n: 105,
    from: 11,
    by: 60,
    hook: '',
    recap: 'Amadou spends his nights outside the quarantine glass.',
    place: 'station',
    face: 'amadou',
    cast: { host: ['amadou'] },
    text: 'Three in the morning, quarantine. Amadou sits on the floor with his back against the glass. On the other side, back to back with him, sits a technician on day nine of twenty-one. Something from another planet glows softly under the man\'s fingernails. Nobody is talking. It helps, says Amadou, and there is no study.',
    options: [
      {
        id: 'stay',
        label: 'Sit down next to him',
        then: {
          text: 'Towards five the blue light goes out in one of the ten fingers. The man holds it up to show you. Amadou writes down the time, and for once his own hand is not quite steady.',
          fx: [['strain', 'amadou', -2]],
        },
      },
      {
        id: 'relieve',
        label: 'Send him to bed, and take over',
        then: {
          text: 'He goes, because you made it an order. At five {other} takes over from you without being asked. By the end of the week there is a rota on the wall, and the technician has never sat alone.',
          fx: [['strain', 'amadou', -1], ['strain', 'other', -1]],
        },
      },
    ],
  },
  {
    id: 'per_odile',
    title: 'A better offer',
    personal: 'odile',
    season: 2,
    n: 106,
    from: 13,
    by: 60,
    hook: '',
    recap: 'Odile was offered the highest post on Earth, and is still here.',
    place: 'station',
    face: 'odile',
    text: 'The Council has offered Odile its highest post: a tower, a staff of nine hundred, and daylight. It is what she has worked for since she was nineteen. The answer is due tonight. She has written four refusals, each more gracious than the last, and she cannot find a reason that is not classified.',
    options: [
      {
        id: 'difficulty',
        label: 'Report that her reply was lost',
        then: {
          text: 'You blame the gate. The gate, you write, has been swallowing signals. "Every time?" asks Odile. For as long as necessary, you say. She has not laughed like that since she got here.',
          fx: [['mandate', -1], ['strain', 'odile', -3]],
        },
      },
      {
        id: 'contract',
        label: 'Make her a better offer',
        then: {
          text: 'No daylight. No staff. Four hundred systems, all of them furious, and nobody else to send. "Furious?" says Odile, and sits up. She tears up five letters, one of them yes.',
          fx: [['lose', 'influence', 1], ['strain', 'odile', -2], ['xp', 'odile', 2]],
        },
      },
    ],
  },
  {
    id: 'per_aafke',
    title: 'The word for it',
    personal: 'aafke',
    season: 2,
    n: 107,
    from: 20,
    by: 60,
    hook: '',
    recap: 'Aafke has seen the Moon.',
    place: 'station',
    face: 'aafke',
    text: 'Haven has no moon. In seven hundred years the word has come to mean something you miss and never saw. Aafke has been on Earth for weeks, nine hundred metres under the real one, and has not asked to go up. "It is only a rock," she says. "I have read about it. What if it is only a rock?"',
    options: [
      {
        id: 'ring',
        label: 'Take her up, with a line to Haven',
        then: {
          text: 'It is full, and it lights the desert to the edge. She stands under it for four minutes. Then she takes the radio and says one word, and nine thousand people hear it used for the thing itself.',
          fx: [['echo', 1], ['strain', 'aafke', -3]],
        },
      },
      {
        id: 'umbrella',
        label: 'Give her the key to the roof hatch',
        then: {
          text: 'She carries it for three days before she uses it. After that she is up there every clear night, drawing. "It is only a rock," she reports. "I should like to go."',
          fx: [['strain', 'aafke', -1], ['xp', 'aafke', 2], ['flag', 'per_moon']],
        },
      },
    ],
  },
  {
    id: 'per_remainder',
    title: 'The first thing forgotten',
    personal: 'remainder',
    season: 2,
    n: 108,
    from: 23,
    by: 60,
    hook: '',
    recap: 'Remainder has forgotten something, for the first time in their life.',
    place: 'station',
    face: 'remainder',
    text: 'Remainder has reported to the medical bay with an injury. This morning they could not recall the name of their first teacher. Among eleven million joined minds nothing is ever lost, and nobody there has a word for this. "There is a hole," says Remainder, "and it has edges. How do you people walk about?"',
    options: [
      {
        id: 'correct',
        label: 'Ask the Colloquy for the name',
        then: {
          text: 'You sign the request yourself, since their signature no longer counts. The answer is one word, and under it, against all their rules, an unsigned line: she asks after you as well.',
          fx: [['strain', 'remainder', -2], ['opinion', 'colloquy', 3, 'You asked after one of their teachers']],
        },
      },
      {
        id: 'true',
        label: 'Ask what they do remember',
        then: {
          text: 'A hand correcting theirs. A smell of hot dust. A door that stuck. It goes on until midnight. "None of this was in the record," says Remainder slowly. "I believe that this part was only ever mine."',
          fx: [['strain', 'remainder', -3]],
        },
      },
    ],
  },
  {
    id: 'per_peg',
    title: 'Inspection',
    personal: 'peg',
    season: 2,
    n: 109,
    from: 25,
    by: 60,
    hook: '',
    recap: 'Vesper inspects us every night, for cracks.',
    place: 'station',
    face: 'peg',
    text: 'In the dead of night Vesper goes from bunk to bunk, without a light. At each of them the hammer comes down, as lightly as a fingertip, on the sole of a foot. Vesper listens to how it sounds and makes an entry in a log. We are being checked for cracks.',
    also: [
      { when: ['lost', '>=', 1], text: 'At the empty bunks there is nothing to tap. Vesper taps the frame, and logs that.' },
    ],
    options: [
      {
        id: 'stand',
        label: 'Ask to see your own entry',
        then: {
          text: '"Director. One. Worn. Within tolerance." There is an instruction underneath, and Vesper reads it aloud, so that everybody in the room can hear it. "Do not replace."',
          fx: [['strain', 'all', -1]],
        },
      },
      {
        id: 'paint',
        label: 'Tap Vesper, and listen',
        then: {
          text: 'It rings for most of a minute, and deep inside something answers late. Vesper has gone completely still. "Last inspected," says Vesper at last, "six hundred years ago. Enter it in the log. Repeat tomorrow."',
          fx: [['strain', 'peg', -3], ['xp', 'peg', 2]],
        },
      },
    ],
  },
  {
    id: 'per_ineluct',
    title: 'One too many',
    personal: 'ineluct',
    season: 3,
    n: 110,
    from: 27,
    by: 60,
    hook: '',
    recap: 'Ineluct counted us, and found one more than before.',
    place: 'station',
    face: 'ineluct',
    text: 'On thirty-one planets Ineluct has never been out by a single person. Tonight they have counted Carillon four times, aloud, from the reactor to the lift, and four times there is one more than on the list. Their collar is off, and their hands are shaking. "An officer does not make this mistake," says Ineluct.',
    options: [
      {
        id: 'wait',
        label: 'Count with them, once more',
        then: {
          text: 'You go from room to room. At the last door Ineluct says the number, and you point. It takes a while. A census officer is never counted. Ineluct looks down at their own coat as if somebody had just walked in.',
          fx: [['strain', 'ineluct', -3]],
        },
      },
      {
        id: 'about',
        label: 'Tell them to correct the list',
        then: {
          text: 'The pen stays above the paper for a long time. Under "name" they write Ineluct. Under "property of" they write nothing, and then sit looking at the nothing with great interest.',
          fx: [['strain', 'ineluct', -1], ['trait', 'ineluct', 'curious']],
        },
      },
    ],
  },
];
