// Season two, Tribute: episodes 7 to 13.
import type { Cond, Episode, Fx, Option, Result } from '../../core/types.ts';

// Small things these episodes remember, and who reads them later:
//   s2_same_hand     somebody noticed the signature                             collateral
//   s2_pair          the two wooden shoes are together                          wake
//   s2_owned         we told Haven what we did to their shoe                     wake
//   s2_wake_visited  the wardens went to Haven because it spoke for us          interest, distraint
//   signed_rest      the keeper has authorised one shutdown, our own gate       the_score (season 3)
// The engine sets late_wake and late_jacks when they have to come to us.

/** As soon as its turn comes. */
const SOON: Cond = ['week', '>=', 1];
/** Wardens stay away for a while, unless they were already staying away. */
const LEFT_ALONE: Fx = ['if', ['lasting', 'truce'], [], [['lasting', 'truce', 4]]];

// ---- 8: the same questions, whether we go to them or they come to us ---------------------------------------------
const SHOE: Option[] = [
  {
    id: 'pair',
    label: 'Set ours beside it',
    show: ['choice', 'clog', 'saved'],
    then: {
      text: 'Both soles are worn down along the inside edge. One child, one walk. Nobody in the room makes a sound, and a shipwright of seventy has to sit down.',
      fx: [['flag', 's2_pair']],
      goto: 'spade',
    },
  },
  {
    id: 'fetch',
    label: 'Go back for the other one, with Aafke',
    show: ['choice', 'clog', 'left'],
    then: {
      text: 'It lies beside the path where you left it, under a sun neither of you was born to. Aafke kneels, and does not touch it for a long time. She carries it back inside her jacket.',
      fx: [['echo', 1], ['flag', 's2_pair']],
      goto: 'spade',
    },
  },
  {
    id: 'own',
    label: 'Tell them we cut ours up',
    show: ['choice', 'clog', 'cut'],
    then: {
      text: 'You lay the two halves on the table. A woman of fifty, a pilot by her badge, fits them together. The cut runs straight through the heel. "What did you need to know so badly?" she asks.',
      fx: [['strain', 'all', 1], ['flag', 's2_owned']],
      goto: 'spade',
    },
  },
  {
    id: 'hush',
    label: 'Say nothing about the other one',
    then: {
      text: 'You remark that it is very well preserved. Aafke looks at you a moment longer than the remark deserves.',
      goto: 'spade',
    },
  },
];
const GUARD_OR_SPARE: Option[] = [
  {
    id: 'guard',
    label: 'We\'ll guard you first. Then we\'ll ask.',
    cost: { supply: 20 },
    then: {
      text: 'Nobody has ever offered. Rinkes makes you repeat it, for the record. Our field generators go up round their oldest tower, with one of ours on watch for as long as it takes. After that, she says, Haven will speak for you as loudly as you like.',
      also: [
        { when: ['flag', 'late_wake'], text: '{Victim} goes back with them through the gate, with a rifle and a sleeping bag.' },
        { when: { not: ['flag', 'late_wake'] }, text: 'You will all take the watch in turns, and sleep badly in between.' },
      ],
      fx: [
        ['choice', 'clog', 'sworn'],
        ['friend', 'wake', 3],
        LEFT_ALONE,
        ['if', ['flag', 'late_wake'], [['away', 'victim', 4]], [['lasting', 'bad_sleep', 4]]],
      ],
      goto: 'aafke',
    },
  },
  {
    id: 'spare',
    label: 'Stay out of it. They have forgotten you.',
    then: {
      text: 'Rinkes is silent for a while. "You need an ally," she says, "and you are leaving us our luck." She fills your sled with supplies, and gives you an address that Haven\'s pilots have kept off every chart.',
      fx: [['choice', 'clog', 'spared'], ['friend', 'wake', 3], ['gain', 'supply', 15], ['chords', 1]],
      goto: 'aafke',
    },
  },
];

// ---- 9: before and after calling Amerce -------------------------------------------------------------------------
const NOT_BACK: Option[] = [
  {
    id: 'stay',
    label: 'Find blankets. They are staying.',
    then: {
      text: 'Bunks, corridors, the floor of the lab. By five the only people in the base without a blanket are ours. A child is asleep across the gate console, one hand on the key that closes it.',
      fx: [
        ['choice', 'runaways', 'sheltered'],
        ['lose', 'supply', 12],
        ['lasting', 'guests', 0],
        ['opinion', 'quittance', 20, 'You gave two hundred and twelve people shelter'],
        ['opinion', 'escheat', -15, 'You are sheltering their runaways'],
      ],
      goto: 'scissors',
    },
  },
  {
    id: 'night',
    label: 'One night. Then somewhere safer.',
    need: {
      any: [
        ['stations', '>=', 1],
        ['friend', 'wake'],
        ['friend', 'moths'],
        ['friend', 'moss'],
        ['friend', 'saltmothers'],
        ['friend', 'anvil'],
        ['friend', 'garrison'],
        ['friend', 'shepherds'],
        ['friend', 'handfast'],
      ],
    },
    why: 'Needs an outpost, or a small culture that calls us a friend',
    cost: { supply: 6 },
    then: {
      text: 'They leave before dawn in groups of ten, by a chain of gates that no tracker should be able to follow. The woman who came last goes last again, walking backwards, watching the water.',
      fx: [
        ['choice', 'runaways', 'moved_on'],
        ['openings', -1],
        ['opinion', 'quittance', 8, 'You gave them a night and a head start'],
      ],
      goto: 'scissors',
    },
  },
];

// ---- 11: the empty square, on their wall or on our floor ------------------------------------------------------------
const BOX: Option[] = [
  {
    id: 'tell',
    label: 'Send everyone a copy',
    then: {
      text: 'Two days to scan it, one hour to send it. Then every port, market and archive we know closes its gates, to find out when they were last shut down.',
      fx: [
        ['choice', 'overdue', 'told'],
        ['opinion', 'longtow', 6, 'You sent them the Custodians\' log'],
        ['opinion', 'colloquy', 6, 'You sent them the Custodians\' log'],
        ['opinion', 'stillwright', 6, 'You sent them the Custodians\' log'],
        ['opinion', 'quittance', 6, 'You sent them the Custodians\' log'],
        ['opinion', 'escheat', -10, 'You sent everyone the Custodians\' log'],
        ['lasting', 'trade_frozen', 3],
      ],
      goto: 'issued',
    },
  },
  {
    id: 'wait',
    label: 'Not until we understand it',
    then: {
      text: 'You scan every line of it. Then everyone who was there gives you their word, one at a time, and you make a list of the people who know.',
      fx: [['choice', 'overdue', 'secret'], ['gain', 'insight', 20]],
      goto: 'issued',
    },
  },
  {
    id: 'sign',
    label: 'Can I authorise it?',
    show: ['choice', 'standing', 'keeper'],
    then: {
      text: 'The small one lowers its hammer. "Keeper?" You say yes, and press your palm into the square. The metal is cold, and then it is not. *One gate,* says the new entry. *Own. Short shutdown.* And our gate goes dark.',
      fx: [
        ['choice', 'overdue', 'secret'],
        ['flag', 'signed_rest'],
        ['lasting', 'gate_resting', 1],
        ['echo', -15],
      ],
      goto: 'issued',
    },
  },
];

// ---- 13: the siege ------------------------------------------------------------------------------------------------
/** Forty of them and the Marshal, a little weaker for everything that helps. */
const siege = (strength: number, resolve: number, lose = 'stripped'): Fx => ['clash', 'serjeant', { strength, resolve, win: 'held', lose }];
/** What it is worth to have held. */
const SEEN_OFF: Fx[] = [['power', 'escheat', -6], ['gain', 'supply', 8]];
/** However it went: the refugees look after themselves, nobody pays instalments, and the next season begins. */
const CURTAIN: Fx[] = [['end', 'guests'], ['end', 'instalments'], ['season', 3]];
const AFTERWARDS: Result['also'] = [
  { when: ['lasting', 'guests'], text: 'In the morning two hundred and twelve people start rebuilding the corridor. They have asked for wages, and for a door of their own.' },
  { when: ['lasting', 'instalments'], text: 'Haverkamp strikes the instalments out of the budget with a single line.' },
];

export const episodes: Episode[] = [
  // ---- 7 ---------------------------------------------------------------------------------------------------------
  {
    id: 'the_bill',
    title: 'Seven Hundred and Forty Years',
    season: 2,
    n: 7,
    from: 13,
    by: 15,
    after: ['assessment', 2],
    when: SOON,
    place: 'station',
    face: 'docket',
    hook: 'Legate Amerce\'s list has reached the Reign. Somebody there is adding it up.',
    recap: 'The Reign sent us a demand for one crossing in 1287, with seven centuries of interest.',
    cast: { law: ['odile', 'advocate', 'griet'], ear: ['maud', 'listener', 'griet'] },
    nodes: {
      start: {
        text: 'The sled comes out of the gate at noon, floating a hand above the floor, and Tavik stops it with his whole weight. It carries slates of black ceramic. The first is a demand. Behind it stand the reminders, one for every year since 1287, each under a red seal, each with the same note: *no answer from this gate*.',
        also: [
          { when: ['choice', 'standing', 'keeper'], text: 'It is addressed to *our subject*. Somebody has struck that out, written *keeper?* beside it, and gone no further.' },
          { when: ['choice', 'standing', 'tenant'], text: 'It is addressed to *our subject*. Your own signature has been burned into the slate below, letter for letter.' },
          { when: ['choice', 'standing', 'unsigned'], text: 'Tavik has not worked for them in months. The routing seal still gives him as the courier.' },
        ],
        options: [
          {
            id: 'total',
            label: 'Read the demand',
            then: { text: 'One crossing, December 1287. Two hundred and twelve persons, tribute unpaid. Then the interest begins. It runs to the foot of the slate, over the edge, and up the back.', goto: 'total' },
          },
        ],
      },
      total: {
        text: 'Ineluct, who was left here to count us, offers to read the sum aloud. They are still reading when the shift changes. {Law} does the conversion. The Earth is not worth that much, with its crust, its oceans and everyone alive on it. The last line is almost kind. *The Reign accepts instalments.*',
        face: 'escheat',
        also: [
          { when: ['choice', 'amerce', 'fooled'], text: 'Ineluct taps the slate. On Amerce\'s list we are one disused mine. Disused mines pay half.' },
          { when: ['choice', 'amerce', 'shaken'], text: 'A demand this size needs the Legate\'s seal. The place for Amerce\'s is empty.' },
        ],
        options: [
          {
            id: 'pay',
            label: 'Pay the first instalment',
            show: { not: ['choice', 'amerce', 'fooled'] },
            cost: { supply: 20 },
            then: {
              text: 'Forty crates go into the water. The answer is back within the hour: the Reign thanks its subject, twice. Haverkamp reads it at arm\'s length and files it under enemy correspondence.',
              also: [{ when: ['choice', 'standing', 'keeper'], text: 'Tavik stops at the word *subject*. "You wrote *keeper*," he says. "I told people that. I told a lot of people."' }],
              fx: [['choice', 'standing', 'tenant'], ['lasting', 'instalments', 0], ['lasting', 'truce', 8]],
              goto: 'radiator',
            },
          },
          {
            id: 'pay_half',
            label: 'Pay the first instalment, as a disused mine',
            show: ['choice', 'amerce', 'fooled'],
            cost: { supply: 10 },
            then: {
              text: 'Twenty crates go into the water. The answer is back within the hour. The Reign thanks its subject, and advises us to seal the shaft.',
              also: [{ when: ['choice', 'standing', 'keeper'], text: 'Tavik stops at the word *subject*. "You wrote *keeper*," he says. "I told people that. I told a lot of people."' }],
              fx: [['choice', 'standing', 'tenant'], ['lasting', 'instalments', 0], ['lasting', 'truce', 8]],
              goto: 'radiator',
            },
          },
          {
            id: 'lines',
            label: 'Contest it, line by line',
            check: { skill: 'accord', diff: 0, tags: ['law'], harm: 'strain' },
            on: {
              success: {
                text: 'The tariff is for gates in service. {lead} asks them to prove, in writing, that ours was in service in 1287. On every slate at once the total goes dark. It will take them a while to light it again.',
                fx: [LEFT_ALONE, ['flag', 's2_same_hand']],
                goto: 'corridor',
              },
              failure: {
                text: 'Every objection carries a fee, and so does withdrawing it. After nine hours {lead} owes the Reign more than this morning, and two governments have to lend their names to end the session.',
                fx: [['lose', 'influence', 2]],
                goto: 'radiator',
              },
            },
          },
          {
            id: 'sender',
            label: 'Send it back',
            then: {
              text: 'Tavik looks at the sled, and at the water. Haverkamp puts her shoulder to it beside him. Three tonnes of ceramic go through at a run, and the pulse slams out across half the Lattice.',
              fx: [
                ['opinion', 'escheat', -12, 'You sent the demand back'],
                ['opinion', 'quittance', 10, 'You sent the demand back'],
                ['echo', 5],
                ['if', ['choice', 'standing', 'tenant'], [['choice', 'standing', 'unsigned']]],
              ],
              goto: 'radiator',
            },
          },
          {
            id: 'nobody',
            label: 'No subject lives here. Only a keeper.',
            show: ['choice', 'standing', 'keeper'],
            then: {
              text: 'Tavik reads the address again, and you watch him work it out. A demand addressed to nobody has to go back to where it was issued and begin again. That is forty systems in. He has never seen them hurry.',
              fx: [['lasting', 'truce', 6]],
              goto: 'radiator',
            },
          },
        ],
      },
      corridor: {
        text: '{Law} is not finished. The reminders stand along the ring corridor in order, and {law} walks past them with a lamp. For a hundred and forty years the Regnant\'s signature grows old. It leans, it slips, it shakes. In 1427 it is steady again. From there to the last slate it does not change by a hair.',
        options: [
          {
            id: 'ask',
            label: 'Ask Tavik how the Regnant is',
            then: {
              text: '"In good health," says Tavik, before you have finished. Then he looks along the corridor, at six hundred identical names, and puts a hand against the wall.',
              fx: [['gain', 'influence', 1]],
              goto: 'radiator',
            },
          },
          {
            id: 'keep',
            label: 'Keep two slates, and say nothing',
            then: {
              text: 'You lay 1431 over 1902 and shine a laser through both. One signature. The slates go into the safe under a false label, and the lamp goes off.',
              fx: [['gain', 'insight', 6]],
              goto: 'radiator',
            },
          },
        ],
      },
      radiator: {
        text: 'The oldest slate has something on the back. The courier of 1288 never got an answer here, so he listened for where those people had gone, and scratched it into the ceramic for whoever came after him. *Not here. Try*, and then seven symbols.',
        face: 'griet',
        also: [
          { when: ['met', 'wake'], text: 'We know those seven. We have stood under the towers of Haven.' },
          { when: { not: ['met', 'wake'] }, text: 'Whoever lost that small wooden shoe kept walking, and this is where to.' },
        ],
        options: [
          {
            id: 'play',
            label: 'Send the seven, barely above silence',
            then: {
              text: 'The water does not rise. It trembles. Through it come a siren, heavy machinery, and a voice calling the next shift to work, in a language that died out on Earth seven hundred years ago.',
              fx: [['locate', 'wake'], ['echo', 1], ['strain', 'all', -1]],
            },
          },
          {
            id: 'log',
            label: 'Log the seven, and turn the telescopes',
            then: {
              text: 'Twelve dishes swing round on the plateau. By morning one star on Haverkamp\'s screen is talking: traffic control, a radiation forecast, somebody singing.',
              fx: [['locate', 'wake'], ['gain', 'insight', 4]],
            },
          },
        ],
      },
    },
  },

  // ---- 8 ---------------------------------------------------------------------------------------------------------
  {
    id: 'wake',
    title: 'Haven',
    season: 2,
    n: 8,
    from: 14,
    by: 19,
    after: ['the_bill', 1],
    when: SOON,
    place: { ring: [2, 3], minor: 'wake' },
    expires: 5,
    late: 'visitors',
    face: 'wake',
    hook: 'Two hundred and twelve people walked out under another star. Somebody should find out how that went.',
    recap: 'We found nine thousand humans under another star, and Aafke Rungholt came home with us.',
    nodes: {
      start: {
        text: 'White towers, and between them the ribs of a starship on its stocks, with welders at work along the spine. Nine thousand people live here. The young woman in the airlock has a flight jacket, a sidearm, and a question she has clearly saved up. "Aafke Rungholt," she says. "Is it true you only have the one planet?"',
        also: [{ when: ['friend', 'wake'], text: 'She has met some of us before. She still finds it hard to believe.' }],
        options: [
          {
            id: 'follow',
            label: 'Say yes, and follow her in',
            then: { text: '"Just the one," she repeats, and tries not to look sorry for you. The inner door opens. People have stopped work on every level to see you pass, and an old man puts out a hand to find out whether {victim} is solid.', goto: 'door' },
          },
        ],
      },
      door: {
        text: 'Their first airlock was cut from the hull of something that was already a wreck in 1287. Above it, behind glass, hangs a child\'s wooden shoe. The seals on that door have been replaced nineteen times, says Aafke. Nobody has ever moved the shoe. It is the left.',
        also: [
          { when: ['choice', 'clog', 'saved'], text: 'The right one is in your pack, in a sealed case.' },
          { when: ['choice', 'clog', 'left'], text: 'You have seen the right one. You left it lying in the dust.' },
          { when: ['choice', 'clog', 'cut'], text: 'The right one is in your pack, in two halves, with a laboratory number on each.' },
        ],
        options: SHOE,
      },
      visitors: {
        text: 'Nobody went to Haven, so Haven has come here. Eight people in white pressure suits stand in our gate chamber, looking up at nine hundred metres of the planet their families left. "Is it true you only have the one?" asks the youngest. Her name is Aafke Rungholt. She unwraps a child\'s wooden shoe, a left one, and sets it on the console.',
        also: [
          { when: ['choice', 'clog', 'saved'], text: 'She has already seen the other one, in its case.' },
          { when: ['choice', 'clog', 'left'], text: 'You have seen the right one. You left it lying in the dust.' },
          { when: ['choice', 'clog', 'cut'], text: 'The right one is in the lab, in two halves, with a number on each.' },
        ],
        options: SHOE,
      },
      spade: {
        text: 'Dieuwer Rinkes speaks for the council. She shows you a plate from their first hull, with words cut into it by hand. *Whoever cannot hold their stretch of wall says so, and steps back. Whoever steps up has the wall, and the work.* "The wall keeps the air in," says Aafke. "We learn that one before we learn to read."',
        also: [
          { when: ['flag', 'late_wake'], text: 'It crossed between the stars strapped into a crash seat. Haverkamp reads it twice, and stands a little straighter.' },
          { when: { not: ['flag', 'late_wake'] }, text: 'It hangs in the council chamber. Below it are the names of everyone who ever stepped back, with thanks.' },
        ],
        options: [
          {
            id: 'rent',
            label: 'Ask if they ever paid the Reign',
            then: { text: '"Once a year we tell them no," says Rinkes, and dims the lights. The transmissions come up one behind the other, until the air is full of them.', goto: 'letters' },
          },
        ],
      },
      letters: {
        text: 'Seven hundred and forty transmissions, one each December: where they live, that they are well, that they are not paying. No answer, ever. "An answer would be a ruling," says Rinkes. "So our file stays shut. If we speak for you, somebody has to open it. And then the wardens go to whoever spoke."',
        also: [
          { when: ['flag', 's2_pair'], text: 'She looks at the two shoes. "Then we all speak," she says. "Nine thousand voices. Let them work out whom to arrest."' },
          { when: ['flag', 's2_owned'], text: 'The pilot has not put down the two halves.' },
          { when: ['choice', 'standing', 'tenant'], text: 'She knows that you signed as a subject. She does not mention it. She lets the lights stay low until you have thought of it yourself.' },
        ],
        options: [
          {
            id: 'stand',
            label: 'Ask them to say it with us',
            show: { not: ['choice', 'clog', 'cut'] },
            then: {
              text: 'Rinkes opens the channel months early, which has never been done, and gives the Reign our name beside Haven\'s.',
              also: [
                { when: ['flag', 's2_pair'], text: 'Behind her the whole city says it too. It takes eleven minutes, and the towers ring with it.' },
                { when: { not: ['flag', 's2_pair'] }, text: 'She speaks alone, so that they will know whom to come for. Then she orders the children moved to the inner towers.' },
              ],
              fx: [
                ['choice', 'clog', 'sworn'],
                ['friend', 'wake', 3],
                LEFT_ALONE,
                ['if', ['flag', 's2_pair'], [], [['flag', 's2_wake_visited']]],
              ],
              goto: 'aafke',
            },
          },
          {
            id: 'stand_owned',
            label: 'Ask them to stand with us, even so',
            show: { all: [['choice', 'clog', 'cut'], ['flag', 's2_owned']] },
            check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'strain' },
            on: {
              success: {
                text: '"You cut it up to learn how old we are," says the pilot. "Then you know how long we have been saying no." She speaks first. She keeps the halves.',
                fx: [['choice', 'clog', 'sworn'], ['friend', 'wake', 3], LEFT_ALONE, ['flag', 's2_wake_visited']],
                goto: 'aafke',
              },
              failure: {
                text: 'They are listening, until {lead} says "sample". The pilot stands, wishes everyone a quiet watch, and takes the two halves home.',
                goto: 'again',
              },
            },
          },
          {
            id: 'stand_date',
            label: 'Show them the date, and ask',
            show: { all: [['choice', 'clog', 'cut'], { not: ['flag', 's2_owned'] }] },
            check: { skill: 'accord', diff: 2, tags: ['talk'], harm: 'strain' },
            on: {
              success: {
                text: 'The tree was felled in 1286. It proves everything they have ever told their children, and the chamber roars. At the back one family walks out without a word. The channel opens without them.',
                fx: [['choice', 'clog', 'sworn'], ['friend', 'wake', 3], LEFT_ALONE, ['flag', 's2_wake_visited']],
                goto: 'aafke',
              },
              failure: {
                text: '"How do you know that?" asks a woman near the door. {lead} explains about the blade, and the laser, and the lab. Halfway through, the seats begin to empty.',
                goto: 'again',
              },
            },
          },
          ...GUARD_OR_SPARE,
        ],
      },
      again: {
        text: 'Nobody has said no. They have said that it is late. Rinkes takes her hand off the transmitter, and waits to hear whether there was anything else.',
        options: GUARD_OR_SPARE,
      },
      aafke: {
        text: 'Aafke is standing at the gate with a flight case. The straps are worn from being packed and unpacked for years. "Somebody has to find out what you are like," she says. "I put in for it when I was nine. Nobody else applied."',
        face: 'aafke',
        options: [
          {
            id: 'carry',
            label: 'Ask what is in the case',
            then: { text: 'Nine thousand questions, one from everybody in Haven, and a toothbrush. The card on top was written by a child. *Does it hurt when it rains?*', fx: [['recruit', 'aafke'], ['strain', 'all', -1]] },
          },
          {
            id: 'dike',
            label: 'Show her the plateau at dawn',
            then: { text: 'She has never stood outside without a suit. The stars go out one by one. Then she sees a line of silver, very far down in the west. "The sea," you tell her. "And you just leave it there," says Aafke.', fx: [['recruit', 'aafke'], ['xp', 'aafke', 3]] },
          },
        ],
      },
    },
  },

  // ---- 9 ---------------------------------------------------------------------------------------------------------
  {
    id: 'interest',
    title: 'Two Hundred and Twelve',
    season: 2,
    n: 9,
    from: 17,
    by: 21,
    after: ['wake', 2],
    when: SOON,
    place: 'station',
    face: 'quittance',
    hook: 'Tavik has told somebody about us. He says he only told one person.',
    recap: 'Two hundred and twelve people cut off their collars and ran to our gate.',
    cast: { counter: ['idris', 'vanguard', 'griet'], medic: ['amadou', 'medic', 'griet'] },
    nodes: {
      start: {
        text: 'Ten past three in the morning. The alarm, the rifles, the water climbing. Then people, at a dead run, and they keep coming. Every neck is burned raw. Every hand holds a grey collar, cut through, some of them still glowing. The last one out presses something into your palm. It is a cutting wire, no longer than a finger.',
        also: [{ when: ['lasting', 'lodger'], text: 'Tavik is at the blast doors in his socks, waving them in. "I told one person," he says. "One."' }],
        options: [
          {
            id: 'count',
            label: 'Find out how many there are',
            then: { text: '{Counter} is counting already, down the rows, pointing with two fingers. Nobody pushes. They hold still for it. They have been counted all their lives.', goto: 'number' },
          },
        ],
      },
      number: {
        text: '{Counter} counts them twice, goes up to the safe without a word, and comes back with our copy of the demand. It goes on the floor in front of the first row. Two hundred and twelve in 1287. Two hundred and twelve tonight. "Somebody out there will think we do this on purpose," says {counter}.',
        face: 'griet',
        options: [
          {
            id: 'soup',
            label: 'Ask what they need',
            then: { text: 'Water, and somewhere to sit. {Medic} is already on the floor with the burn gel, starting with the smallest neck.', goto: 'floor' },
          },
        ],
      },
      floor: {
        text: 'There are rations for forty. The others say that they have eaten, one after another, all the way to the wall. The woman who came last wants to tell you something before you hear it elsewhere. "There is a reward for us," she says. "We voted that you should know. It is a good one."',
        face: 'quittance',
        also: [
          { when: ['flag', 's2_wake_visited'], text: 'Haven has sent blankets. The wardens called there after it spoke for us, and cut the new starship off its stocks. The message does not blame you. It only says so once.' },
          { when: ['choice', 'neighbours', 'kept_dark'], text: 'The supply lift comes down at six. Nobody who rides in it has been told about any of this.' },
          { when: ['lasting', 'instalments'], text: 'Three of them know the stencil on our crates. It was their job to unload what you paid.' },
        ],
        options: [
          ...NOT_BACK,
          {
            id: 'amerce',
            label: 'Open a channel to Amerce',
            then: { text: 'Seven tones. She answers before the last one has died away. She must have been sitting beside it.', goto: 'corner_desk' },
          },
        ],
      },
      corner_desk: {
        text: 'In the water stands the bridge of a Reign command ship, lit red from end to end. Two hundred and twelve collars have stopped reporting. Legate Amerce asks how many people you have there, and you tell her. She reaches out and switches off the recorder. "The channel is poor," she says. "If I hear that number again, a ship has to leave."',
        face: 'amerce',
        also: [
          { when: ['choice', 'amerce', 'shaken'], text: 'She is not looking at you. She is looking past you, at the bare necks.' },
          { when: ['choice', 'amerce', 'fooled'], text: 'On the chart behind her we are still one disused mine.' },
        ],
        options: [
          {
            id: 'again',
            label: 'Say the number again',
            then: {
              text: 'They line up in the order they came. Nobody has to tell them. "Keep the wire," says the woman at the end. "They will search us." When the water is flat {victim} walks out of the chamber, and is not seen for some time.',
              fx: [
                ['choice', 'runaways', 'handed_back'],
                ['opinion', 'escheat', 20, 'You handed back their subjects'],
                ['opinion', 'quittance', -40, 'You gave people back to the Reign'],
                ['lasting', 'truce', 8],
                ['strain', 'all', 1],
                ['away', 'victim', 2],
              ],
              goto: 'scissors',
            },
          },
          {
            id: 'wrong',
            label: 'Say that you miscounted',
            then: {
              text: '"It happens," says Legate Amerce, and for a moment she looks as if it had happened to her. The channel closes. Somebody has just done you a favour, and it will be on somebody\'s account.',
              fx: [['lose', 'influence', 1]],
              goto: 'still_here',
            },
          },
        ],
      },
      still_here: {
        text: 'They have heard every word. Nobody runs. There is nowhere left to run to. A boy shifts along the wall to make a space, and you see that it is for you.',
        face: 'quittance',
        options: NOT_BACK,
      },
      scissors: {
        text: 'Morning. Two hundred and twelve cut collars lie on the floor of the chamber, and in your pocket is the wire that did it. One wire, for all of them. The people at the end of that line must have waited for hours, in the dark, with the alarm already running.',
        face: 'griet',
        also: [
          { when: ['choice', 'runaways', 'sheltered'], text: 'Out in the corridor somebody small is explaining the gate to somebody smaller.' },
          { when: ['choice', 'runaways', 'moved_on'], text: 'The blankets are stacked by size. On top is a note in eleven alphabets, and every line of it says thank you.' },
          { when: ['choice', 'runaways', 'handed_back'], text: 'The collars are stacked by size. They did that while they were waiting for you to decide.' },
        ],
        options: [
          {
            id: 'nail',
            label: 'Hang the wire beside the gate',
            then: { text: 'Low enough for a child to reach. Haverkamp asks what it is for. "The next ones," you say. She turns a lamp, so that it can be seen from the water.', fx: [['gain', 'influence', 1]] },
          },
          {
            id: 'drawer',
            label: 'Take a collar apart',
            then: { text: 'There is a counter in it, a transmitter, and a coil that burns. The lab spends all day looking for the part that could make the number go down. There is no such part.', fx: [['gain', 'insight', 4]] },
          },
        ],
      },
    },
  },

  // ---- 10 --------------------------------------------------------------------------------------------------------
  {
    id: 'remainder',
    title: 'Severed',
    season: 2,
    n: 10,
    from: 19,
    by: 23,
    after: ['interest', 2],
    when: SOON,
    place: 'station',
    face: 'sum',
    hook: 'Suun has stopped answering. So has every archive that ever mentioned them.',
    recap: 'The Colloquy declared Suun dead for what they wrote about us. Then Suun came to see us.',
    cast: { law: ['odile', 'advocate', 'griet'] },
    nodes: {
      start: {
        text: 'Eleven relays used to circle Suun\'s head. This morning there is one. It flies the old orbit and slows down at each of the ten gaps. Suun was joined to nine thousand years of thought, every waking second. "It is extremely quiet," they say. "I should mention that I am dead."',
        options: [
          {
            id: 'who',
            label: 'Ask who says so',
            then: {
              text: '"Everybody," says Suun. In their law a mind is alive for as long as it is connected. Four days ago the Colloquy withdrew what Suun wrote about us, and then withdrew Suun. Ten relays went dark in the air, and fell.',
              also: [
                { when: ['choice', 'remainder', 'true_story'], text: 'The entry said that we had opened a gate without anybody\'s permission. It was correct. That was the offence.' },
                { when: ['choice', 'remainder', 'tall_story'], text: 'The entry said that we had earned the gate by seventy years of science. Somebody checked.' },
              ],
              goto: 'page',
            },
          },
        ],
      },
      page: {
        text: 'They are asking for work. They have also read what almost nobody has: the first entry in the Reign\'s ledger. "One sentence," says Suun. "I can recite it. You could never use it. The dead do not testify." There is a message from the Colloquy, too. They would take it as a courtesy if we had seen nobody.',
        also: [{ when: ['choice', 'neighbours', 'kept_dark'], text: 'Haverkamp has brought up the Council\'s official record. Eleven governments can read it. So far it does not say what came through that gate.' }],
        options: [
          {
            id: 'alive',
            label: 'You look alive to me',
            then: {
              text: '"On what evidence?" asks Suun. You tell them that they are standing in your light. Suun looks down at a shadow three metres long, with one small shadow circling it, and for a while says nothing at all.',
              fx: [['choice', 'remainder', 'crew'], ['opinion', 'colloquy', -15, 'You took in somebody they had severed']],
              goto: 'name',
            },
          },
          {
            id: 'quote',
            label: 'Then we connect you to us. On record.',
            show: { not: ['choice', 'remainder', 'tall_story'] },
            cost: { influence: 3 },
            then: {
              text: 'By their own law, a public record that quotes you is a connection. It takes three favours to have the Council\'s accepted as one. After that, one empty line stands between Suun and being alive.',
              also: [{ when: ['choice', 'neighbours', 'kept_dark'], text: 'It will be read. By Friday eleven governments will know what you did not tell them.' }],
              fx: [
                ['choice', 'remainder', 'quoted'],
                ['if', ['choice', 'neighbours', 'kept_dark'], [['mandate', -8], ['choice', 'neighbours', 'told']]],
              ],
              goto: 'minutes',
            },
          },
          {
            id: 'quote_dear',
            label: 'Put you on record, and correct our lie',
            show: ['choice', 'remainder', 'tall_story'],
            cost: { influence: 5 },
            then: {
              text: 'No scholar believes a word we say about our science now. It takes five favours, and every one of them begins with the truth: we played the gate its own hum, it opened, and we do not know why.',
              also: [{ when: ['choice', 'neighbours', 'kept_dark'], text: 'The governments read it too. By Friday they will know what else you did not tell them.' }],
              fx: [
                ['choice', 'remainder', 'quoted'],
                ['if', ['choice', 'neighbours', 'kept_dark'], [['mandate', -8], ['choice', 'neighbours', 'told']]],
              ],
              goto: 'minutes',
            },
          },
          {
            id: 'go',
            label: 'Write it down for us, and go',
            then: {
              text: 'They write for two nights. On the third they step through the gate with their one relay, and do not say where they are going. The sentence is exact. Under it stands the name of a dead scholar. {Law} looks at that for some time, and closes the folder.',
              fx: [
                ['choice', 'remainder', 'sent_away'],
                ['gain', 'insight', 15],
                ['opinion', 'colloquy', 8, 'You saw nobody'],
              ],
            },
          },
        ],
      },
      minutes: {
        text: 'Haverkamp starts the recorder. "Something you said," she tells Suun. "Then your name, so that it belongs to somebody." Suun unfolds to their full height, under the cables. The relay has stopped dead in the air.',
        face: 'griet',
        options: [
          {
            id: 'tea',
            label: 'Record what they said about the quiet',
            then: {
              text: '"It is extremely quiet." Haverkamp plays it back, with the name. Nothing in the room changes. Then the relay starts to move again, and crosses the first of the ten gaps without slowing down.',
              fx: [['strain', 'all', -1]],
              goto: 'name',
            },
          },
          {
            id: 'first',
            label: 'Record their first words about us',
            then: {
              text: '"They were listening before they knew that anyone was there." Haverkamp plays it back twice. In forty-six years nobody down here has put it better.',
              fx: [['gain', 'insight', 5]],
              goto: 'name',
            },
          },
        ],
      },
      name: {
        text: 'The name Suun has already been given to somebody younger. They will need another. "There is a term in that first entry," they say, "for whatever is still there when a loan has run out." {Law} gets it first. "Remainder," says {law}. The relay flies one very fast circle.',
        face: 'remainder',
        also: [{ when: ['choice', 'remainder', 'crew'], text: 'No court will ever hear that entry from them. They say so once, so that nobody has to bring it up.' }],
        options: [
          {
            id: 'mug',
            label: 'Cut them a key card',
            then: { text: 'They hold it to the reader. The light turns green, and nine tonnes of blast door get out of their way. They do this four more times.', fx: [['recruit', 'remainder'], ['strain', 'remainder', -2]] },
          },
          {
            id: 'rota',
            label: 'Put the name on the gate roster',
            then: { text: 'Remainder reads the list of everyone who may step through, from the top down to their own line. "Present tense," they tell the relay.', fx: [['recruit', 'remainder'], ['xp', 'remainder', 2]] },
          },
        ],
      },
    },
  },

  // ---- 11 --------------------------------------------------------------------------------------------------------
  {
    id: 'jacks',
    title: 'The Custodians\' Log',
    season: 2,
    n: 11,
    from: 21,
    by: 25,
    after: ['remainder', 1],
    when: SOON,
    place: { ring: [2, 4], biome: 'works' },
    expires: 4,
    late: 'clock',
    face: 'jack',
    hook: 'In a forge that died centuries ago, something is still hammering.',
    recap: 'The Custodians showed us a shutdown that is six hundred years overdue. Vesper followed us home.',
    cast: { ear: ['maud', 'listener', 'remainder', 'any'] },
    nodes: {
      start: {
        text: 'The forge on {world} has been cold for centuries, and something in it is hammering. Seven figures of gate alloy stand along an empty casting bed, each with a hammer for one arm, striking in turn. There is nothing under the hammers. After the seventh stroke they stop, turn round together, and face the wall.',
        options: [
          {
            id: 'wall',
            label: 'Go and see what is on the wall',
            then: { text: 'The smallest, no taller than a child, is burning a mark into the metal with one fingertip. It moves aside by exactly the width of a person.', goto: 'wall' },
          },
        ],
      },
      wall: {
        text: 'It is a log. Every gate has its own bright line, with a gap wherever that gate was shut down. The lines fall from the roof to the height of your knee, and there the gaps stop, all of them, in one night. {Ear} works it out: six hundred years ago. Below that every entry says *shutdown overdue, awaiting authorisation*.',
        options: [
          {
            id: 'whose',
            label: 'Ask whose authorisation',
            then: { text: 'It points at the end of tonight\'s entry. Then it points up into the dark, at the last ones from before, and waits for you to see the difference.', goto: 'box' },
          },
        ],
      },
      clock: {
        text: 'At seven in the morning the gate opens by itself. A figure of gate alloy walks out, no taller than a child, with a hammer for one arm. It strikes our gate, listens, and strikes again. Then it unrolls forty metres of foil along the floor: every gate, every shutdown, up to one night six hundred years ago. After that each entry says *shutdown overdue, awaiting authorisation*.',
        options: [
          {
            id: 'whose',
            label: 'Ask whose authorisation',
            then: { text: 'It walks the whole length of the foil to tonight\'s entry, lays its hammer beside the end of the line, and looks at you.', goto: 'box' },
          },
        ],
      },
      box: {
        text: 'Every entry ends in a square the size of a palm. The old ones have a handprint burned into them. The rest are empty. "Notify all stations," says the small Custodian. "Or authorise. Or stand clear." {Ear} has not moved. "Send this out and nobody will dare to open a gate," {ear} says. "Hide it, and they\'ll ask how long we knew."',
        also: [{ when: ['choice', 'standing', 'keeper'], text: 'Above the squares runs a single word, worn almost flat. {Ear} makes it out: *keeper*.' }],
        options: BOX,
      },
      issued: {
        text: 'The small Custodian takes {victim} by the arm, burns a number into a strip of alloy, and closes it round {victim.their} wrist. Then it does the next one. When it gets to you, you hold out your arm. "Equipment, issued," it says. "Report damage. Report wear."',
        face: 'peg',
        options: [
          {
            id: 'read',
            label: 'Read the back of the tag',
            then: { text: '*Property of the evening shift.* The Custodian is the evening shift. It has been, alone, for nine hundred years. Somebody says "Vesper", and it looks round.', fx: [['recruit', 'peg'], ['strain', 'all', -1]] },
          },
          {
            id: 'tie',
            label: 'Make it a tag of its own',
            then: { text: 'It holds quite still while you fasten it. "State designation," it says. It has only ever had a number. It works evenings, so you tell it Vesper, and it repeats the word until it has it exactly.', fx: [['recruit', 'peg'], ['xp', 'peg', 3]] },
          },
        ],
      },
    },
  },

  // ---- 12 --------------------------------------------------------------------------------------------------------
  {
    id: 'collateral',
    title: 'Collateral',
    season: 2,
    n: 12,
    from: 23,
    by: 27,
    after: ['jacks', 2],
    when: SOON,
    place: 'station',
    face: 'ineluct',
    begin: [['hold', 'veteran']],
    hook: 'The Reign has stopped sending demands. Tavik says that this is worse.',
    recap: 'The Reign held one of ours against the debt. The price was a line of old writing.',
    cast: { taken: ['held'], law: ['odile', 'advocate', 'griet'] },
    nodes: {
      start: {
        text: 'A mapped planet, an easy route, home by noon. At noon the gate opens, and one slate slides out across the floor. *Received: one. Mass, as found. Condition, used. Held against the debt. The Regnant is in good health.*',
        also: [
          { when: ['flag', 's2_same_hand'], text: 'You know that signature. It has not changed since 1427.' },
          { when: ['held'], text: 'The name on it is {taken}. {Taken.Their} helmet has come back as well, cleaned and recharged, because the receipt was for a person.' },
          { when: { not: ['held'] }, text: 'The name on it is Tavik. He had gone out alone, to warn somebody, and told nobody here. His satchel has come back, with everything in it sorted.' },
        ],
        options: [
          {
            id: 'show',
            label: 'Show it to Ineluct',
            then: { text: 'The census officer is where they always are, on a crate outside the blast doors. They have reached two million and six.', goto: 'silence' },
          },
        ],
      },
      silence: {
        text: 'Ineluct has counted aloud ever since Amerce left them here: breaths, bolts, footsteps. The whole base has learned to talk over it. They read the slate, and stop. Four seconds later Haverkamp comes round the corner with a hand on her sidearm, to find out what has failed. "One," says Ineluct. "They took one."',
        options: [
          {
            id: 'back',
            label: 'Turn the slate over',
            then: {
              text: 'The terms are on the back.',
              also: [
                { when: ['held'], text: 'Haverkamp hangs the helmet in its place, between the others.' },
                { when: { not: ['held'] }, text: 'Haverkamp hangs the satchel where he will look for it.' },
              ],
              goto: 'terms',
            },
          },
        ],
      },
      terms: {
        text: 'One of ours, returned unharmed, for ten minutes at our gate with a cutting torch. They want the inscription. It has been burned off every other gate in the Lattice, and nobody has ever said why. We can read one line of the three. {Law} has been kneeling in front of the other two since noon.',
        face: 'escheat',
        also: [
          { when: ['choice', 'remainder', 'quoted'], text: 'Remainder\'s testimony rests on what is written there. They have not said so. They have only asked when you will decide.' },
          { when: ['choice', 'runaways', 'handed_back'], text: 'You once sent two hundred and twelve people back through that gate. Their receipt looked like this one.' },
        ],
        options: [
          {
            id: 'file',
            label: 'Let them burn it off',
            then: {
              text: 'The man they send carries the torch in a padded case and looks at nobody. It takes him nine minutes. {Law} has worked all night, so there is a cast of the three lines, in resin, in a crate. On the gate there is a smooth place, too hot to touch.',
              also: [
                { when: ['held'], text: '{Taken} walks out of the water on Monday, tells everyone {taken.they} {taken.is} fine, and sleeps with the light on.' },
                { when: { not: ['held'] }, text: 'Tavik walks out of the water on Monday. He looks at the smooth place first, and then at you.' },
              ],
              fx: [['choice', 'collateral', 'line_gone'], ['opinion', 'escheat', 5, 'You let them have the inscription'], ['free']],
              goto: 'chair',
            },
          },
          {
            id: 'coats',
            label: 'Suit up. We are getting them back.',
            then: {
              text: 'Nobody asks who is meant by "we". Ineluct takes a marker and draws a Reign depot on the blast door, to scale, from memory, down to the last guard.',
              fx: [['openings', -1], ['lose', 'supply', 8]],
              goto: 'counter',
            },
          },
          {
            id: 'no',
            label: 'Tell them no',
            then: {
              text: 'You write it across their own receipt. Within days people we have never met are repeating it, in systems we cannot reach. Then a message comes, in a voice you know. "I\'m warm. I\'m fed. They have me sorting collars. There are a great many collars."',
              fx: [['choice', 'collateral', 'held'], ['gain', 'influence', 2], ['strain', 'all', 1]],
              goto: 'chair',
            },
          },
          {
            id: 'amerce',
            label: 'Contact Amerce. Privately.',
            show: { any: [['choice', 'amerce', 'respected'], ['choice', 'amerce', 'shaken']] },
            then: {
              text: 'Two words come back, *recording error*, and below them: *allow for delay*. Her messages used to come from a command ship. This one comes from an ice moon with a single transmitter.',
              fx: [['choice', 'collateral', 'home'], ['away', 'held', 2]],
              goto: 'chair',
            },
          },
        ],
      },
      counter: {
        text: 'The depot is cut into a moon that nobody bothered to name. One airlock, one counter, one long vault behind it, twelve guards. At the fourth hour they change over, says Ineluct. For ninety seconds there are twenty-four of them in the lock, and each believes that somebody else is on duty.',
        face: 'bailiffs',
        options: [
          {
            id: 'four',
            label: 'Slip in during the changeover',
            check: { skill: 'scout', diff: 0, tags: ['stealth'], harm: 'strain' },
            on: {
              success: { text: 'Twenty-four helmets are coming off at once, hissing. {lead} takes everyone along the wall behind them, close enough to read the names on their collars, and through.', goto: 'long_room' },
              failure: { text: 'A guard has dropped a glove. He bends down for it, and finds himself looking at {lead}\'s boots.', goto: 'awake' },
            },
          },
          {
            id: 'bell',
            label: 'Walk up and present the receipt',
            check: { skill: 'accord', diff: 0, tags: ['law', 'talk'], harm: 'strain' },
            on: {
              success: { text: '"We have come to collect," says {lead}. The clerk turns the slate over, and over again. It is valid. Nobody has ever brought one back before. He raises the barrier, and goes to find out what happens next.', goto: 'long_room' },
              failure: { text: 'The clerk reads both sides with great care. "This was issued to be kept," he tells {lead}, quite gently. His other hand is already on the alarm.', goto: 'awake' },
            },
          },
        ],
      },
      long_room: {
        text: 'The vault goes back further than the lamps do. On the shelves is everything that was ever held against a debt: engines, front doors, a pressure suit made for a child. Under one light stands a table with a hill of grey collars on it, all open, waiting for necks.',
        face: 'bailiffs',
        also: [
          { when: ['held'], text: '{Taken} looks up, sees who it is, and puts one collar down without a sound.' },
          { when: { not: ['held'] }, text: 'Tavik looks up, sees who it is, and starts to shake.' },
        ],
        options: [
          {
            id: 'walk',
            label: 'Close up round them, and walk out',
            check: { skill: 'force', diff: -1, tags: ['combat'], harm: 'none' },
            on: {
              success: {
                text: 'Nobody runs until the last corner. Then everybody runs. On our side of the water {lead} counts heads, gets one more than this morning, and counts again for the pleasure of it.',
                fx: [['choice', 'collateral', 'home'], ['free'], ['bond', 5]],
                goto: 'chair',
              },
              failure: {
                text: 'A bulkhead drops that was not in the drawing. It comes down between you and the table, and two of us have to be carried home. Through the glass a hand goes up, and stays up until you are out of sight.',
                fx: [['choice', 'collateral', 'held'], ['wound', 'lead', 1], ['wound', 'other', 1]],
                goto: 'chair',
              },
            },
          },
          {
            id: 'hinges',
            label: 'Cut out through the back wall',
            check: { skill: 'craft', diff: -1, tags: ['tech'], harm: 'none' },
            on: {
              success: {
                text: 'Behind the shelves there is forty centimetres of moon, and behind that an old freight lock. {lead} is through in four minutes. By the time the alarm starts, the last of us is out.',
                fx: [['choice', 'collateral', 'home'], ['free'], ['bond', 5]],
                goto: 'chair',
              },
              failure: {
                text: 'The wall goes, and the shelves go with it, six centuries of other people\'s lives. Two of us are underneath. Those who can still walk can carry two, and there are three.',
                fx: [['choice', 'collateral', 'held'], ['wound', 'lead', 1], ['wound', 'other', 1]],
                goto: 'chair',
              },
            },
          },
        ],
      },
      awake: {
        text: 'All twenty-four are on duty now, shields locked edge to edge. Behind the visors they look about twenty. Over their heads you can see a long vault, one light, and a table with a hill of grey collars on it. Somebody has pushed the chair back and is standing up.',
        face: 'bailiffs',
        options: [
          {
            id: 'through',
            label: 'Go through the middle of them',
            check: { skill: 'force', diff: 1, tags: ['combat'], harm: 'none' },
            on: {
              success: {
                text: 'Locked shields cannot turn. {lead} finds the two that do not quite meet and goes in there, and the line comes apart from the middle outwards.',
                fx: [['choice', 'collateral', 'home'], ['free'], ['bond', 5]],
                goto: 'chair',
              },
              failure: {
                text: 'They hold. Two of us go down against the shields. The guards pass them back over the top, hand to hand, very carefully, and close the line again.',
                fx: [['choice', 'collateral', 'held'], ['wound', 'lead', 1], ['wound', 'other', 1]],
                goto: 'chair',
              },
            },
          },
          {
            id: 'leave',
            label: 'Go home while everyone can walk',
            then: {
              text: 'From behind the shields a voice you know calls out that it is all right, that it is warm in there, and to go. So you go. Ineluct\'s drawing is still on the blast door.',
              fx: [['choice', 'collateral', 'held'], ['strain', 'all', 1]],
              goto: 'chair',
            },
          },
        ],
      },
      chair: {
        text: 'Ineluct\'s crate is empty that evening. They have moved into the gate chamber, just inside the door, where everybody who leaves has to pass them. They are counting again. They have started from one.',
        face: 'ineluct',
        options: [
          {
            id: 'what',
            label: 'Ask what they are counting now',
            then: { text: '"You," says Ineluct. "Before this I was counting what you would fetch." They listen to somebody\'s boots go by. "It is a smaller number. I find it harder to say."', fx: [['recruit', 'ineluct'], ['strain', 'all', -1]] },
          },
          {
            id: 'cushion',
            label: 'Give them the gate log',
            then: { text: 'One column for everyone who left, one for everyone who came back. Ineluct adds up both. "These ought to be equal," they say, and they do not give the log back.', fx: [['recruit', 'ineluct'], ['strain', 'ineluct', -2], ['xp', 'ineluct', 2]] },
          },
        ],
      },
    },
  },

  // ---- 13 --------------------------------------------------------------------------------------------------------
  {
    id: 'distraint',
    title: 'Siege',
    season: 2,
    n: 13,
    from: 25,
    by: 29,
    after: ['collateral', 2],
    when: { all: [['res', 'echo', '>', 70], { any: [{ not: ['choice', 'runaways', 'handed_back'] }, ['week', '>=', 27]] }] },
    place: 'station',
    face: 'serjeant',
    hook: 'The Reign has a list of everything we have. The first item is the reactor.',
    recap: 'Marshal Drace came for the reactor with forty wardens. That same night the farthest gate vanished.',
    cast: { hands: ['idris', 'vanguard', 'griet'], ear: ['maud', 'listener', 'griet'] },
    nodes: {
      start: {
        text: 'The gate opens straight through our shields. Forty wardens come out of it in armour, two by two, and behind them Marshal Drace, helmet off, so that you can see who is speaking. "I have orders to empty this base, Director," says the Marshal. "Tonight. I would be grateful if nobody made me good at it." The list is in Amerce\'s hand. The reactor comes first.',
        also: [
          { when: ['choice', 'amerce', 'fooled'], text: 'It says: *one mine, disused. One reactor, small.* Drace looks up at four storeys of it, and turns the list over.' },
          { when: ['lasting', 'instalments'], text: 'You say that we have been paying. "You have been paying the interest," says Drace.' },
          { when: ['choice', 'runaways', 'handed_back'], text: 'Item thirty is a cutting wire. You gave them the people, and they have come for that as well.' },
        ],
        options: [
          {
            id: 'farms',
            label: 'Ask what happens to the town above us',
            then: { text: 'Drace reads the list down to the last item, and then again from the top. "There is no town on here," says the Marshal.', goto: 'pumps' },
          },
        ],
      },
      pumps: {
        text: 'Three thousand people are asleep in the miners\' town on the plateau. If the reactor is cut out while it is running, the mountain goes, and the town with it. {Hands} has the inner doors half closed and somebody behind each of them. Haverkamp has moved to the vent controls, and is looking at you.',
        face: 'griet',
        also: [
          { when: ['choice', 'neighbours', 'told'], text: 'There is a direct line to the surface. You told the governments the truth, so whoever answers will know what a gate is.' },
          { when: ['choice', 'runaways', 'sheltered'], text: 'The woman who came last has pushed through to the front. She would like her wire back.' },
          { when: ['flag', 's2_wake_visited'], text: 'Six people from Haven are on the inner doors. The wardens called on them first, for speaking up for us. They know what gets taken, and in what order.' },
          { when: ['crew', 'ineluct'], text: '"Forty-one," says Ineluct, from beside the door.' },
        ],
        options: [
          {
            id: 'hold',
            label: 'Hold them, room by room',
            then: {
              text: '"Make every room expensive," says {hands}, "and nobody dies for a corridor." The first door shuts on an armoured glove, opens to let it out, and shuts again.',
              fx: [
                ['if', ['choice', 'amerce', 'fooled'],
                  [['if', ['flag', 's2_wake_visited'], [siege(-1, -1)], [siege(-1, 0)]]],
                  [['if', ['flag', 's2_wake_visited'], [siege(0, -1)], [siege(0, 0)]]]],
              ],
            },
          },
          {
            id: 'sea',
            label: 'Purge the chamber',
            then: {
              text: 'Haverkamp does it herself. Every vent to the surface opens at once and the air goes up nine hundred metres of shaft, howling. Forty wardens slam their visors down and leave by the only way there is. Then part of the mountain comes down after the air.',
              also: [
                { when: ['room', 'sluice'], text: 'The purge system does in four seconds what it was built to do.' },
                { when: { not: ['room', 'sluice'] }, text: 'There is no purge system. There are the vents of the old mine, and charges that the miners left behind in 1978.' },
              ],
              fx: [['wall', -20], ['mandate', -15], ['choice', 'neighbours', 'found_out']],
              goto: 'salt',
            },
          },
          {
            id: 'bell',
            label: 'Call the garrison and the miners down',
            show: ['choice', 'neighbours', 'told'],
            then: {
              text: '{Ear} says one sentence into the telephone. Then the lift starts, and does not stop. Soldiers from the plateau, and the night shift from the next mine along, with drills and helmet lamps. Hundreds of them, and not one is on the Marshal\'s list.',
              also: [{ when: ['flag', 'hom_fenna'], text: 'In front walks Rosario Vilca from the next ridge. She felt forty pairs of boots land, she says, and came to see whose.' }],
              fx: [['mandate', 10], siege(-2, -3, 'on_the_stairs')],
            },
          },
          {
            id: 'scissors',
            label: 'Let the refugees talk to them',
            show: ['choice', 'runaways', 'sheltered'],
            then: {
              text: 'The woman who came last walks out alone, and holds up the wire until the front rank has seen what it is. Then she offers it to the nearest warden. His collar begins to glow. His hand is shaking, but it is moving. Behind her, from old habit, the others have formed a line.',
              fx: [siege(-1, -3)],
            },
          },
        ],
      },
      held: {
        text: 'By four in the morning it is over. Drace goes from one end of the chamber to the other, helping wardens to their feet, and comes at last to you, with the list. There are boot marks on it. "I have to enter why it was not carried out," says the Marshal. "I have never needed that field before."',
        face: 'serjeant',
        also: [{ when: ['choice', 'runaways', 'sheltered'], text: 'A dozen of the forty have not formed up with the rest. They are sitting against the wall with bare necks, breathing.' }],
        options: [
          {
            id: 'in_use',
            label: 'Tell Drace to write "in good hands"',
            then: {
              text: 'The Marshal looks round, at the burned doors, the stretchers, the reactor still running. "That is a permitted entry," says Drace slowly. "It has always been a permitted entry." They leave their cutting gear behind. It is heavy, and nobody has ordered them to carry it.',
              fx: [['opinion', 'escheat', 5, 'You gave the Marshal something to write'], ['mandate', 4], ...SEEN_OFF],
              goto: 'line',
            },
          },
          {
            id: 'said_no',
            label: 'Tell Drace to write "they refused"',
            then: {
              text: 'It is entered, in those words, with the time. Within a week people are reading that page aloud in cities where nobody had known that it was possible.',
              fx: [['gain', 'influence', 2], ['power', 'escheat', -4], ...SEEN_OFF],
              goto: 'line',
            },
          },
        ],
      },
      stripped: {
        text: 'By three they have stripped two rooms to the rock and started on the reactor, with a seal on every bolt they draw. The hum has dropped by half a tone. Dust is coming down from cracks that were not there yesterday. Drace holds up a hand. They will hear you, if it is quick.',
        face: 'removal_men',
        options: [
          {
            id: 'finish',
            label: 'Shut it down, and let them take half',
            then: {
              text: 'A cold reactor kills nobody. They take one core of the two, and the lights with it. Everyone who can stand goes into the galleries with steel props, and holds the mountain up until morning.',
              fx: [['wall', -35], ['lose', 'supply', 10], ['break_rooms', 2]],
              goto: 'line',
            },
          },
          {
            id: 'beds',
            label: 'Offer them our stores and quarters instead',
            then: {
              text: 'Drace adds it up on the back of the list. It comes out, barely. They bolt the reactor shut again and leave with two whole rooms, down to the mattresses. Not everything that has started to fall can be stopped.',
              fx: [['wall', -20], ['lose', 'supply', 25], ['break_rooms', 2], ['lasting', 'bad_sleep', 4], ['strain', 'all', 1]],
              goto: 'line',
            },
          },
        ],
      },
      on_the_stairs: {
        text: 'They have a reactor core on the sled, and there it stays. The way out is through the gate chamber, and the chamber is full of miners. Nobody lifts a weapon. They just stand there, four hundred helmet lamps, all pointing the same way. Drace goes through the list for what to do about a town.',
        face: 'serjeant',
        options: [
          {
            id: 'back',
            label: 'Ask everyone to help put it back',
            then: {
              text: 'It takes eighty people, and half of them are wardens. By the time the core is seated the west gallery has come down, and everybody is grey with the same dust.',
              fx: [['wall', -10], ['mandate', 3]],
              goto: 'line',
            },
          },
          {
            id: 'swap',
            label: 'Let them take our stores instead',
            then: {
              text: 'The miners load the sled themselves. Drace lists every crate, signs for it, and salutes. It is not quite clear whom. The wardens go home with something to show, and nobody hurt on the way out.',
              fx: [['lose', 'supply', 15], ['opinion', 'escheat', 4, 'You did not send the Marshal home empty']],
              goto: 'line',
            },
          },
        ],
      },
      salt: {
        text: 'The blast threw dust three kilometres into the night, and there is not a window left in the miners\' town. They are at the lift head before you are, coats over their nightclothes, looking down into the shaft. Light is coming up it, and a hum. "That," says the woman in front, "is not a telescope."',
        face: 'griet',
        options: [
          {
            id: 'show',
            label: 'Take them down and show them',
            then: {
              text: 'Nine hundred metres, forty at a time. They look at the gate, the scorched rock, the armoured glove on the floor. "When were you going to tell us?" says the woman. Several people begin an answer.',
              fx: [['mandate', 3], ['strain', 'all', 1]],
              goto: 'line',
            },
          },
          {
            id: 'fields',
            label: 'Offer to rebuild the town',
            then: {
              text: '"All of it?" she says. All of it, says Haverkamp, and names the sum, and signs for it on the bonnet of a truck. It is the first true document this place has ever issued.',
              fx: [['lose', 'supply', 15], ['gain', 'influence', 2]],
              goto: 'line',
            },
          },
        ],
      },
      line: {
        text: 'It is a while before anybody sees that one of them is still here. A young warden is on his knees at the foot of the gate, with a cutting torch. The inscription is the last item on the list, and nobody has told him to stop.',
        face: 'bailiffs',
        also: [
          { when: ['choice', 'collateral', 'line_gone'], text: 'It was burned off weeks ago. He is going over the place with his thumb, to be sure.' },
          { when: { not: ['choice', 'collateral', 'line_gone'] }, text: 'The flame is a hand\'s breadth from the second line.' },
          { when: ['choice', 'neighbours', 'found_out'], text: 'He had chained himself to the gate while the air went out.' },
        ],
        options: [
          {
            id: 'kneel',
            label: 'Kneel down beside him',
            then: { text: 'He turns the flame down. "We are told to look at the flame," he says. "Never at the words. I looked. I can\'t read them."', goto: 'said' },
          },
        ],
      },
      said: {
        text: '"I belong to whoever keeps me."',
        face: 'jack',
        also: [
          { when: ['crew', 'peg'], text: 'It is Vesper, behind you, carrying a door. Every Custodian knows the words by heart. Nobody had ever requested them.' },
          { when: { not: ['crew', 'peg'] }, text: 'It comes through the water, in a voice like metal cooling, from a forge where some shift is still at work. Every Custodian knows the words by heart. Nobody had ever requested them.' },
          { when: ['choice', 'collateral', 'line_gone'], text: 'It is said to the smooth place, as if the line were still there.' },
        ],
        options: [
          {
            id: 'who',
            label: 'Wait for him to put the torch out',
            then: { text: 'It takes him a while. "And who does?" he asks. "Keep it?" He looks at the props, the stretchers, the people asleep on their feet with tools in their hands. Then he lays the torch down, quite carefully, and steps through without it.', goto: 'quiet' },
          },
        ],
      },
      quiet: {
        text: 'The noise dies. {Ear} has one hand up, and everybody has learned to stop for that. Under every silence there is the Lattice, hundreds of gates, humming, and {ear} knows them as other people know faces. {Ear} goes through them all, and then once more. "The farthest one," says {ear}. "There\'s a hole where it was."',
        also: [{ when: ['choice', 'overdue', 'told'], text: 'Out there they have read the log. Somebody may have had time to do something about it.' }],
        options: [
          {
            id: 'log',
            label: 'Put it in the log, with the time',
            then: {
              text: '04.50. *One gate fewer.* Haverkamp reads it over your shoulder. In all these months she has never asked you what something meant. She asks you now.',
              also: AFTERWARDS,
              fx: [['mandate', 1], ...CURTAIN],
            },
          },
          {
            id: 'bed',
            label: 'Send everyone to sleep, and stay',
            then: {
              text: 'They go. You sit down in front of the gate, in the dust, and listen until morning to the place where a sound used to be.',
              also: AFTERWARDS,
              fx: [['strain', 'all', -1], ...CURTAIN],
            },
          },
        ],
      },
    },
  },
];
