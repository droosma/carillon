// Season three, The Silence: episodes 14 to 17.
import type { Cond, Episode, Fx, Option } from '../../core/types.ts';

// Small flags of this file, and who reads them:
//   scr_longtow, scr_colloquy, scr_stillwright, scr_quittance   warned in The Shutdown Order; the others find out in The Assembly
//   signed_rest   from season2.ts: our gate has been shut down once already            The Shutdown Order
//   dh_ours       our colleague came with us out of the Citadel                        the way out
//   dh_map        Tavik has drawn the way                                              the way out
//   dh_boy        the boy with the cup has talked to us                                finales.ts
//   com_reason    we asked why nobody had contradicted us                              epilogues.ts
// The rules read `papers`, `hand_taken`, `hand_used` and `i_decide`.
// The air cylinder borrowed in First Dark comes back in The Shutdown Order, and in the last line of Relay (epilogues.ts).

const POWERS = ['longtow', 'colloquy', 'stillwright', 'quittance'] as const;
/** Everyone we have met except the Reign. */
const everyone = (v: number, why: string): Fx[] => POWERS.map((p): Fx => ['if', ['met', p], [['opinion', p, v, why]]]);
/** The cultures that live furthest out. */
const rim = (steps: number): Fx[] => (['garrison', 'shepherds', 'moths'] as const).map((m): Fx => ['if', ['met', m], [['friend', m, steps]]]);

/** What the rim says depends on what we sent it, or did not. */
const FROM_THE_RIM: Fx[] = [
  ['if', ['choice', 'overdue', 'told'], rim(1)],
  ['if', ['choice', 'overdue', 'secret'], rim(-1)],
  ['if', ['choice', 'quiet', 'kept'], [['flag', 'felt_marks']]],
];

/** The ones we did not warn hear about it from the ones we did. */
const FOUND_OUT: Fx[] = POWERS.map((p): Fx => [
  'if',
  { all: [['choice', 'overdue', 'secret'], ['met', p], { not: ['flag', `scr_${p}`] }] },
  [['opinion', p, -10, 'You warned the others and not us']],
]);

/** After The Assembly everybody without a world of their own is either in or out, unless we already sent them back. */
const LEFT_OUT: Fx = ['if', { not: ['choice', 'runaways', 'handed_back'] }, [['choice', 'runaways', 'outside']]];

// ---- the room behind the sixth door: four things, and two free hands ------------------------------------------------

/** When too few of us could walk they took Tavik instead. */
const DOCKET_HELD: Cond = { all: [['choice', 'collateral', 'held'], { not: ['held'] }] };
const has = (flag: string): Cond => ({ not: ['flag', flag] });

/** The same four things, on the way to the second one or on the way out. */
const carry = (goto: string, order: string): Option[] => [
  {
    id: 'hand',
    label: 'The hand that signs',
    show: has('hand_taken'),
    then: {
      text: 'Four bolts, and it comes off warm. {other} wraps it in a scarf and feels the fingers close. From this moment nobody in the Reign can sign an arrest, a raid or a reprieve.',
      fx: [
        ['flag', 'hand_taken'],
        ['if', { not: ['flag', 'hand_used'] }, [['choice', 'hand', 'taken']]],
        ['lasting', 'no_orders', 4],
      ],
      goto,
    },
  },
  {
    id: 'papers',
    label: 'The first page, and what Haven sent',
    show: has('papers'),
    then: {
      text: 'The page comes away clean along an old fold. Haven\'s messages fill two packs: seven hundred and forty slates, one for every year, recorded, sealed and filed in order. Not one seal is broken.',
      fx: [['flag', 'papers'], ['gain', 'insight', 12]],
      goto,
    },
  },
  {
    id: 'ours',
    label: 'Our colleague, from the next cell',
    show: { any: [['held'], DOCKET_HELD] },
    then: {
      text: 'The cell next door is warm, white and very clean. The bolt is on the outside.',
      also: [
        { when: ['held'], text: '{ours} is on {ours.their} feet already, boots laced. "I had got as far as the hinges," says {ours}.' },
        { when: DOCKET_HELD, text: 'Tavik has his back to the wall and both hands up. He lowers them one at a time. "I thought you would be busy," he says.' },
      ],
      fx: [['if', ['held'], [['flag', 'dh_ours']]], ['free'], ['choice', 'collateral', 'home'], ['mandate', 4]],
      goto,
    },
  },
  {
    id: 'sign',
    label: 'One order, in his name',
    show: has('hand_used'),
    then: {
      text: 'You lay a blank order under the pen. The arm lifts with a small click, and waits. In six hundred years nobody has told it what he wants.',
      fx: [['flag', 'hand_used'], ['choice', 'hand', 'used']],
      goto: order,
    },
  },
];

/** One order in his name. */
const orders = (goto: string): Option[] => [
  {
    id: 'free_them',
    label: 'Every debt on one world is cancelled',
    then: {
      text: 'You pick the world with the longest list. The signature takes a second and a half, and it is beautiful. Tomorrow a whole city of collars will go from red to grey, and open.',
      fx: [['power', 'escheat', -8], ['deed', 'debt_relief'], ['gain', 'influence', 2]],
      goto,
    },
  },
  {
    id: 'no_visits',
    label: 'No more raids on Carillon',
    then: {
      text: 'It signs that as readily as it signed every raid. By tomorrow the wardens will have a sealed order to leave us alone, and nobody they dare to ask why.',
      fx: [['lasting', 'truce', 0]],
      goto,
    },
  },
  {
    id: 'rest_now',
    label: 'A third of their gates shut down',
    then: {
      text: 'Their own crews can do that by hand, if somebody orders it. The pen lifts. Far below, in the root of the mountain, an engine that you had taken for silence drops by half a tone.',
      fx: [['lasting', 'ringing_less', 0], ['echo', -10], ['if', ['met', 'stillwright'], [['opinion', 'stillwright', 12, 'A third of the Reign\'s gates went quiet']]]],
      goto,
    },
  },
];

export const episodes: Episode[] = [
  // ---- 14 --------------------------------------------------------------------------------------------------------
  {
    id: 'world_quiet',
    title: 'First Dark',
    season: 3,
    n: 14,
    from: 27,
    by: 30,
    after: ['distraint', 1],
    when: ['done', 'distraint'],
    hook: 'A gate on the rim should have answered by now.',
    recap: 'We opened a gate to a world we know, and nothing answered. We still have their air cylinder.',
    place: 'station',
    cast: { ear: ['maud', 'listener', 'griet'] },
    face: 'maud',
    nodes: {
      start: {
        text: 'A settlement on the rim once gave {victim} an air cylinder, because {victim.their} own was empty. This morning it goes back, full. The address locks: seven clean tones. The gate stays dry. You can see straight through it to the floodlights on the far wall. The last of us to leave that place looked round once, and every light in it was on.',
        options: [
          {
            id: 'again',
            label: 'Send the address again, by hand',
            then: {
              text: '{ear} holds each tone until the rock hums with it. Nothing is wrong with the signal. It leaves, and it goes on leaving.',
              fx: [['echo', 1], ...FROM_THE_RIM],
              goto: 'decide',
            },
          },
          {
            id: 'nearer',
            label: 'Open a nearer gate, to test ours',
            then: {
              text: 'Water slams into the wheel. On the other side a sentry you know raises a hand, puzzled. You close it and lock on to the rim again. Floodlights. The far wall.',
              fx: [['echo', 1], ...FROM_THE_RIM],
              goto: 'decide',
            },
          },
        ],
      },
      decide: {
        text: 'On the star map upstairs the system has gone out, name and all. By noon the whole base has found a reason to be in the chamber. There are eleven people at that address whom we know by name. {other} has both hands on the reactor coupling. {ear} is holding up one finger for silence.',
        also: [
          { when: ['dead', 'maud'], text: 'Maud would have heard it go.' },
          { when: ['choice', 'overdue', 'told'], text: 'They had read the Custodians\' log, because we sent it to them. They had air and food in for a year.' },
          { when: ['choice', 'overdue', 'secret'], text: 'A message comes in from the system next to theirs. It is two words long. *You knew.*' },
          { when: ['choice', 'quiet', 'kept'], text: 'Overnight somebody has fixed three small grey discs to the edge of the map. Those will be next.' },
        ],
        options: [
          {
            id: 'people',
            label: 'Get our people off the rim',
            then: {
              text: 'They come through until dark in whatever they were wearing, some of them carrying strangers. {other} counts. When the last gate closes behind them there is one bunk for every three.',
              also: [{ when: ['met', 'moths'], text: 'The Luminary has sent its delegates with them. They fill the upper corridor with tall, folded, anxious light.' }],
              fx: [
                ['openings', -3],
                ['lose', 'supply', 10],
                ['mandate', 4],
                ['if', ['met', 'moths'], [['friend', 'moths', 1]], [['gain', 'influence', 2]]],
                ['later', 'the_score', 4],
              ],
              goto: 'strip',
            },
          },
          {
            id: 'ring',
            label: 'Full power. Somebody is still there.',
            then: {
              text: 'For three seconds there is water, and in the water a lit corridor, and somebody running towards you with an arm stretched out. Then floodlights, and the far wall. Every other gate in the sector has heard us shout.',
              fx: [
                ['echo', 10],
                ['hush', 1],
                ['choice', 'quiet', 'broken'],
                ['if', ['met', 'stillwright'], [['deed', 'noise']]],
                ['later', 'the_score', 4],
              ],
              goto: 'strip',
            },
          },
          {
            id: 'stop',
            label: 'Everybody stop. Shut it down. Listen.',
            then: {
              text: 'For a week nothing runs in the base that can be switched off. {ear} lies on the floor of the chamber with one ear against the gate. On the sixth night {ear} sits up. The dark has an edge, says {ear}, and the edge is moving at a steady speed.',
              fx: [
                ['lasting', 'gate_resting', 1],
                ['choice', 'quiet', 'kept'],
                ['if', ['met', 'stillwright'], [['opinion', 'stillwright', 10, 'You stopped, and listened']]],
                ['later', 'the_score', 2],
              ],
              goto: 'strip',
            },
          },
        ],
      },
      strip: {
        text: 'At two in the morning the gate opens from outside. The alarm is flashing, and it makes no sound at all. Out of the water comes a Stillwright, grey, soft, as big as a cargo pod. It stops in front of {victim}, who has fallen asleep against the air cylinder. "Are full," it says. {ear} is the first to put the two halves together. *The gates are full.*',
        face: 'stillwright',
        options: [
          {
            id: 'hang',
            label: 'Hang the cylinder by the gate, marked BORROWED',
            then: {
              text: 'Two brackets, at shoulder height. Within a week the steel is bright on one side, where people touch it on their way out.',
              fx: [['strain', 'all', -1]],
            },
          },
          {
            id: 'use',
            label: 'Keep it charged, ready to go back',
            then: {
              text: '{other} strips the valve, fills it to the last bar and puts it down for the next crossing to the rim. The Council asks for a date. You leave that line open, and they let you.',
              fx: [['mandate', 2]],
            },
          },
        ],
      },
    },
  },

  // ---- 15 --------------------------------------------------------------------------------------------------------
  {
    id: 'the_score',
    title: 'The Shutdown Order',
    season: 3,
    n: 15,
    from: 29,
    by: 34,
    hook: 'The dark is crossing the map at a steady speed. Something must have set it.',
    recap: 'The Lattice must shut down, and has waited six hundred years for one signature. The dark worlds are alive.',
    place: 'station',
    cast: { ear: ['maud', 'listener', 'griet'] },
    face: 'maud',
    nodes: {
      start: {
        text: '{Ear} lays the Custodians\' log on the table, and beside it the hour at which each star went out. They fit. "It is a shutdown," says {ear}. "Ordered six hundred years ago, and never authorised. So now the Lattice is doing it by force. A gate that is shut down in time can be started again. A gate still running when the Silence arrives shatters." Nobody in the room looks down at ours.',
        options: [
          {
            id: 'long',
            label: 'Ask why it has to shut down',
            then: {
              text: 'Every crossing leaves a charge behind, says {ear}. Once in an age it has to drain, and that takes a year in the dark. It was due in 1427. We have added to it ourselves, twice a mission.',
              goto: 'card',
            },
          },
          {
            id: 'crack',
            label: 'Ask what a shattering gate sounds like',
            then: {
              text: '{ear} has one recording. A single high note, climbing, for four seconds. Then something like a glass continent coming down. Nobody asks to hear it twice.',
              goto: 'card',
            },
          },
        ],
      },
      card: {
        text: 'A Longtow hauler is in orbit, a kilometre long, and twelve telescopes are pretending to look elsewhere. Its pilot has brought a square of hull plate from the first dark world. She has sold it to nobody, which is unheard of. *All well. No gate. Is anyone coming?* On the back is scratched an air cylinder. There is no monster. There are people sitting in the dark, and everyone else still has a gate running.',
        face: 'longtow',
        options: [
          {
            id: 'everyone',
            label: 'Warn everyone. Close what you can.',
            then: {
              text: 'It goes to every address we have, in the clear, with the rule first. They were braced for an enemy. What they are asked to do is stop trading, close their own gates, and trust the dark.',
              fx: [
                ['choice', 'overdue', 'told'],
                ['lasting', 'trade_frozen', 0],
                ['lasting', 'ringing_less', 0],
                ['deed', 'honesty'],
                ['mandate', 2],
              ],
              goto: 'line',
            },
          },
          {
            id: 'some',
            label: 'Warn only the ones who can help',
            then: {
              text: 'Two couriers, two sealed cases, no copies. {ear} writes the message out twice and leaves the space for a name empty.',
              fx: [['choice', 'overdue', 'secret'], ['gain', 'influence', 5]],
              goto: 'whom',
            },
          },
          {
            id: 'first',
            label: 'We shut down first, and show them',
            then: {
              text: 'You close our gate while the whole Lattice is listening. The water sinks into the floor, and nobody in the base sleeps. Then seven tones arrive, from somebody who had promised to send them. It rises. Every world that is still awake hears it start.',
              fx: [
                ['choice', 'overdue', 'shown'],
                ['if', ['flag', 'signed_rest'], [['lasting', 'gate_resting', 1]], [['lasting', 'gate_resting', 2]]],
                ['echo', -15],
                ...everyone(10, 'You shut down first, and came back'),
              ],
              goto: 'line',
            },
          },
        ],
      },
      whom: {
        text: 'Whoever hears it from you will act, and will remember that you came to them. The others will hear in the end, because no one can hide a thing that puts out stars. Then they will ask who knew, and since when. The couriers are suited up. Two names.',
        options: [
          {
            id: 'boats_books',
            label: 'The Longtow and the Colloquy',
            then: {
              text: 'One will carry it and the other will prove it. Within a day the Colloquy has corrected our arithmetic, and the Longtow have asked what the correction is worth.',
              fx: [['opinion', 'longtow', 15, 'You told us what the Silence is'], ['opinion', 'colloquy', 15, 'You told us what the Silence is'], ['flag', 'scr_longtow'], ['flag', 'scr_colloquy']],
              goto: 'line',
            },
          },
          {
            id: 'quiet_hidden',
            label: 'The Stillwrights and the Unbound',
            then: {
              text: 'The Stillwrights knew. That somebody came to tell them is new, and one of them follows our courier home. The Unbound read it on their feet, and ask which wrecks have the thickest hulls.',
              fx: [['opinion', 'stillwright', 15, 'You told us what the Silence is'], ['opinion', 'quittance', 15, 'You told us what the Silence is'], ['flag', 'scr_stillwright'], ['flag', 'scr_quittance']],
              goto: 'line',
            },
          },
          {
            id: 'boats_hidden',
            label: 'The Longtow and the Unbound',
            then: {
              text: 'Between them they know every way round a locked door. Neither will keep it in writing. {ear} says it aloud, twice, to a pilot and a smuggler who refuse to look at each other.',
              fx: [['opinion', 'longtow', 15, 'You told us what the Silence is'], ['opinion', 'quittance', 15, 'You told us what the Silence is'], ['flag', 'scr_longtow'], ['flag', 'scr_quittance']],
              goto: 'line',
            },
          },
          {
            id: 'books_quiet',
            label: 'The Colloquy and the Stillwrights',
            then: {
              text: 'The scholars ask for our source. Our source is standing behind us, as big as a cargo pod, and has been standing there all along. Every relay in the room turns round to look at it.',
              fx: [['opinion', 'colloquy', 15, 'You told us what the Silence is'], ['opinion', 'stillwright', 15, 'You told us what the Silence is'], ['flag', 'scr_colloquy'], ['flag', 'scr_stillwright']],
              goto: 'line',
            },
          },
        ],
      },
      line: {
        text: 'A Stillwright has been waiting in the gate chamber for three days, to finish its sentence. "Empty them," it says, and no wall repeats it. {ear} carries a lamp to the foot of the gate and reads out the third line, the last thing the builders left to anyone. *Let me rest.* Upstairs Haverkamp wipes the word THREAT off the map. She does not write another one.',
        face: 'stillwright',
        also: [
          { when: ['choice', 'collateral', 'line_gone'], text: '{Ear} has to read it from the resin cast. The alloy has been blank since we let the Reign burn it.' },
          { when: ['choice', 'quiet', 'kept'], text: 'Before it goes the Stillwright leans its whole side against our gate, and the hum sinks by half.' },
        ],
        options: [
          {
            id: 'bed',
            label: 'Send everybody to their bunks',
            then: { text: 'Nobody argues. You stay a little longer, one hand on the alloy. It is warmer than it was a month ago.', fx: [['strain', 'all', -1]] },
          },
          {
            id: 'ways',
            label: 'Work out tonight who could authorise it',
            then: {
              text: 'By morning four plans are on the wall. One needs a throne room, one needs seven great gates, one needs explosives. The last needs us never to see any of them again.',
              fx: [['gain', 'insight', 12]],
            },
          },
        ],
      },
    },
  },

  // ---- 16 --------------------------------------------------------------------------------------------------------
  {
    id: 'dead_hand',
    title: 'Dead Hand',
    season: 3,
    n: 16,
    from: 30,
    by: 38,
    after: ['the_score', 1],
    when: ['done', 'the_score'],
    hook: 'One man has to sign, and nobody has seen him in six hundred years. We have his address.',
    recap: 'The Regnant has been dead for six hundred years. He was only the keeper. A machine signs his orders.',
    place: { ring: [3, 4], owner: 'escheat', feature: 'seat' },
    expires: 7,
    late: 'key',
    cast: { ours: ['held', 'griet'] },
    face: 'night_guard',
    nodes: {
      start: {
        text: 'Five doors stood open for you, one behind the other, down into the dark side of the Citadel. The sixth is shut. Twelve Throne guards stand before it in black ceramic, and all twelve of them are facing the door. At dawn a boy goes in between them with a covered cup. He comes out with yesterday\'s. It is still full.',
        options: [
          {
            id: 'ask',
            label: 'Ask the guard what is behind the door',
            check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'light' },
            on: {
              success: {
                text: 'Nobody has ever asked them. Visor turns to visor. Then the eldest lays a gauntlet against the door, and it swings. It was never locked. None of the twelve will look in.',
                goto: 'office',
              },
              failure: {
                text: '"The Regnant is in good health," say twelve voices, and twelve pairs of hands take hold of {lead}. It leaves nobody at the door. The rest of you walk in.',
                goto: 'office',
              },
            },
          },
          {
            id: 'tray',
            label: 'Slip in behind the boy',
            check: { skill: 'scout', diff: 0, tags: ['stealth'] },
            on: {
              success: { text: 'The guard salute the cup, visors down. It lasts four seconds. {lead} uses three of them, and pulls the last of you through by the harness.', goto: 'office' },
              failure: { text: 'The boy stops and looks straight at {lead}. He says nothing. A guard sees him looking. {lead} goes through that door with a blade coming down behind.', goto: 'office' },
            },
          },
          {
            id: 'panel',
            label: 'Cut in from the next corridor',
            check: { skill: 'craft', diff: 0, tags: ['tech', 'ruin'] },
            on: {
              success: { text: 'Behind the stone is a service hatch, and its bolts are only finger tight. Somebody, a very long time ago, expected to have to come back in.', goto: 'office' },
              failure: { text: 'The wall is thicker than the scan said, and it lets go all at once. {lead} is underneath, and does not make a sound.', fx: [['echo', 3]], goto: 'office' },
            },
          },
        ],
      },
      key: {
        text: 'One of Tavik\'s boots lies on your desk, slit along the sole. Out of it has come a sliver of black ceramic. It opens every door that a courier of the Reign may be sent to. In the Citadel there is one that no courier has ever been sent to. He hid the key four years ago, and has been walking on it since.',
        face: 'docket',
        also: [
          { when: { not: DOCKET_HELD }, text: '"I wanted to forget that I had it," says Tavik. "You can\'t. It clicks."' },
          { when: DOCKET_HELD, text: 'He was wearing his other pair when they took him.' },
        ],
        options: [
          {
            id: 'tonight',
            label: 'Take it, and go tonight',
            then: {
              text: 'Three of you cross in courier grey, with sealed orders that have nothing in them. Nobody stops a courier. At the sixth door the guard step aside for the key, and look at the floor.',
              fx: [['echo', 4]],
              goto: 'office',
            },
          },
          {
            id: 'boots',
            label: 'Find him new boots, and get a map',
            show: { not: DOCKET_HELD },
            then: {
              text: 'He draws it on the back of his own arrest warrant, fast, with the patrols in red. His hand only shakes at the last door. Three of you go in with it folded small.',
              fx: [['lose', 'supply', 8], ['flag', 'dh_map']],
              goto: 'office',
            },
          },
        ],
      },
      office: {
        text: 'It is a small room. A coat on a hook. A cup, still warm. A chair with its back to you, and there is dust on the chair and nowhere else. On the desk stands a machine with a man\'s right hand on the end of its arm, cast in dark alloy, life size, holding a pen. While you watch it signs an order, waits for the ink to dry, and turns the page.',
        also: [
          { when: ['held'], text: 'Through the wall you can hear collars being stacked, one by one, and a voice counting them. It is {ours}.' },
          { when: DOCKET_HELD, text: 'Through the wall somebody is reciting courier routes under his breath, very fast. It is Tavik.' },
        ],
        options: [
          {
            id: 'coat',
            label: 'Search the coat',
            then: {
              text: 'A ration gone to stone, a stub of pencil, and a list in small neat writing. *North conduit. Reset the clocks. Sign the shutdown, tonight.* The last one is not crossed out.',
              fx: [['choice', 'hand', 'left']],
              goto: 'first',
            },
          },
          {
            id: 'book',
            label: 'Read the open ledger',
            then: {
              text: 'It is a watch log. *North conduit. Long gallery. Gate. Gate. Gate. Shutdown due tomorrow.* After that comes one line a night for six hundred years, all of them the same. *Everything in order.* Every signature matches to a hair.',
              fx: [['choice', 'hand', 'left']],
              goto: 'first',
            },
          },
        ],
      },
      first: {
        text: 'You turn back to the first page. *The gates, lent to the keeper, for his life.* That is all he ever had. He walked the rounds and signed the shutdowns. He had your job. One night he sat down in that chair, and somebody was too frightened to write it in the book. There are boots in the corridor. Whatever you take, you can carry two things.',
        options: [
          ...carry('second', 'order_first'),
          {
            id: 'nothing',
            label: 'Take nothing. Leave him his room.',
            then: {
              text: 'You close the ledger and straighten the pen. {other} picks up the cup and drinks it to the bottom, because in six hundred years nobody has.',
              fx: [['if', ['met', 'colloquy'], [['opinion', 'colloquy', 8, 'You left a dead man\'s desk as it was']]], ['strain', 'all', -1]],
              goto: 'out',
            },
          },
        ],
      },
      order_first: {
        text: 'The Lattice wants a living hand. It has refused this one every night for six hundred years. The Reign is less particular: whatever stands on this sheet will be carried out by morning, by people who will not ask who wanted it. You have one sheet.',
        options: orders('second'),
      },
      second: {
        text: 'The boots have stopped. A question, an answer, a voice you cannot make out. You have one hand free, and less than a minute.',
        options: [
          ...carry('out', 'order_second'),
          {
            id: 'enough',
            label: 'That is enough. Go.',
            then: { text: 'You leave the chair exactly as it was. Nobody says why.', goto: 'out' },
          },
        ],
      },
      order_second: {
        text: 'The Lattice wants a living hand. It has refused this one every night for six hundred years. The Reign is less particular: whatever stands on this sheet will be carried out by morning, by people who will not ask who wanted it. You have one sheet.',
        options: orders('out'),
      },
      out: {
        text: 'One light step outside, and the small clink of a cup on a tray. He is early. There is the way you came in. And in the wall behind the desk there is an open shaft, where six centuries of signed orders have dropped into the dark.',
        options: [
          {
            id: 'follow',
            label: 'Follow {ours}',
            show: ['flag', 'dh_ours'],
            check: { skill: 'scout', diff: -3, tags: ['stealth'], harm: 'light' },
            on: {
              success: { text: '"Nineteen steps, left, and not that door," says {ours}, who has listened to this corridor for weeks. You are under open sky before the alarm.' },
              failure: { text: 'They have moved a patrol since {ours} last listened. {lead} meets it at the corner, and holds it there while the rest of you go past.', fx: [['echo', 2]] },
            },
          },
          {
            id: 'lid',
            label: 'Go by the map Tavik drew',
            show: ['flag', 'dh_map'],
            check: { skill: 'scout', diff: -2, tags: ['stealth'], harm: 'light' },
            on: {
              success: { text: 'Every patrol marked in red comes round its corner to the second, and finds an empty passage. At the last gate he has written: *now run.*' },
              failure: { text: 'The map is four years old. One wall is newer than that, and {lead} finds it at a run.', fx: [['echo', 2]] },
            },
          },
          {
            id: 'post',
            label: 'Go down the shaft',
            check: { skill: 'force', diff: 0, tags: ['hazard'] },
            on: {
              success: { text: 'Ninety metres of dark, braced on knees and elbows, in a river of paper. {lead} goes first and breaks every fall but one. At the bottom stand crates for a garrison that no longer exists.', fx: [['gain', 'supply', 6]] },
              failure: { text: 'Ninety metres. The paper at the bottom was cleared away an hour ago, and {lead} went first.' },
            },
          },
          {
            id: 'boy',
            label: 'Wait for the boy, and talk to him',
            check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'light' },
            on: {
              success: {
                text: '"I know," says the boy. "Everyone who carries it knows. We tell the next one, and nobody else." He holds the door open, and tells {lead} which stairs are empty until noon.',
                fx: [['gain', 'influence', 3], ['flag', 'dh_boy']],
              },
              failure: { text: 'He sees {lead} standing beside that chair, and screams. The cup breaks. Every alarm in the Citadel goes off, and some of them have waited six hundred years for it.', fx: [['echo', 5]] },
            },
          },
        ],
      },
    },
  },

  // ---- 17 --------------------------------------------------------------------------------------------------------
  {
    id: 'commons',
    title: 'The Assembly',
    season: 3,
    n: 17,
    from: 35,
    by: 41,
    after: ['dead_hand', 2],
    when: { any: [['topic', 'standing'], ['topic', 'great_chord'], ['topic', 'breach'], ['topic', 'rest_notation']] },
    hook: 'Everyone we have ever helped is coming here, on the same night, to the same room.',
    recap: 'They all came. We settled who gets a voice, and then they used it.',
    place: 'station',
    cast: { clerk: ['remainder', 'odile', 'griet'] },
    face: 'griet',
    nodes: {
      start: {
        text: 'The mess hall was built for forty. Tonight one end of it is chilled until the wall is white with frost, and the other is lit deep red, for eyes that cannot bear our lamps. A Longtow clan hangs from the ceiling cables. Half of these peoples have never agreed on anything. Two of them are still at war. When you walk in, every one of them stops talking.',
        also: [
          { when: ['friend', 'moss'], text: 'The Palimpsest has sent a piece of itself in a sealed dish. It already knows everyone who has ever sat at this table.' },
          { when: ['friend', 'garrison'], text: 'The old soldier of the Last Garrison has taken the seat by the door, and has checked who is armed.' },
          { when: ['choice', 'overdue', 'secret'], text: 'The ones you did not warn are standing together, nearest the way out.' },
        ],
        options: [
          {
            id: 'kettle',
            label: 'Say nothing. Let them see each other.',
            then: {
              text: 'It lasts four minutes. Then something with a great many joints moves over, so that somebody small can see. A spare breathing mask is passed along the wall from hand to claw to hand.',
              fx: [...FOUND_OUT, ['gain', 'influence', 1]],
              goto: 'how',
            },
          },
          {
            id: 'read',
            label: 'Read out what has to be decided',
            then: {
              text: 'There are fourteen points, and until the first is settled nobody will be left to argue the others. No one interrupts. When you have finished, a voice from the ceiling asks for number six again, slower.',
              fx: [...FOUND_OUT, ['gain', 'insight', 4]],
              goto: 'how',
            },
          },
        ],
      },
      how: {
        text: 'It has to be settled before the dark reaches the next star, and nobody has said how a room like this settles anything. One person could do it in an hour. "That is how it was done last time," says {clerk}, writing. Outside in the corridor stand those who have no world to speak for: refugees, deserters, machines. They are listening for whether they come into it.',
        also: [{ when: ['choice', 'runaways', 'handed_back'], text: 'Somebody has set out an empty chair with 212 painted on the back. Nobody has sat in it, or moved it.' }],
        options: [
          {
            id: 'worlds',
            label: 'One world, one vote',
            then: {
              text: 'It is clear and it is quick, and every power in the room approves. In the corridor somebody picks up a pack. Somebody else says: wait. Let us at least hear how it ends.',
              fx: [...everyone(5, 'One world, one vote'), LEFT_OUT],
              goto: 'window',
            },
          },
          {
            id: 'keepers',
            label: 'Whoever keeps something gets a vote',
            then: {
              text: '"Keeps what?" asks a scholar, with an edge to it. From the corridor a Custodian answers: "Time." The doors are opened. It takes a while before they believe it, and then they come in and line the walls.',
              also: [{ when: ['choice', 'runaways', 'handed_back'], text: 'The chair with the number on it stays empty.' }],
              fx: [
                ['if', ['choice', 'runaways', 'handed_back'], [['if', ['met', 'quittance'], [['opinion', 'quittance', 12, 'You kept a chair free']]]], [['choice', 'runaways', 'seated']]],
                ['if', ['met', 'colloquy'], [['opinion', 'colloquy', -10, 'You gave a vote to people with no world']]],
                ['if', ['met', 'longtow'], [['opinion', 'longtow', -10, 'You gave a vote to people with no world']]],
                ['gain', 'influence', 2],
              ],
              goto: 'window',
            },
          },
          {
            id: 'me',
            label: 'There is no time. I will decide.',
            then: {
              text: 'Nobody objects. You can feel the whole room put something down, and you can feel where it lands. {clerk} strikes out the heading VOTES, and does not write another.',
              fx: [['flag', 'i_decide'], LEFT_OUT, ['mandate', 4]],
              goto: 'yours',
            },
          },
        ],
      },
      window: {
        text: 'They want something small to practise on. The Stillwrights ask for the damper field: the hum of our gate hurts them. The Longtow hear with their bones, and inside that field they are deaf. Up go hands, wings, lights. They are counted, and counted again by somebody who does not trust the first count. A tie. The vote that is missing is yours.',
        also: [
          { when: ['friend', 'handfast'], text: 'The Handfast show the room how: hold it up, hold it still, and look to see who else has theirs up.' },
          { when: ['friend', 'moss'], text: 'The Palimpsest has no hands. Its dish grows warm, and {clerk} records that as a yes.' },
          { when: ['silent', '>=', 1], text: 'One vote has come in writing, from a world in the dark. A Longtow holds it up.' },
          { when: ['choice', 'runaways', 'seated'], text: 'At the back, for the first time, there is a hammer in the air among the hands.' },
        ],
        options: [
          {
            id: 'open',
            label: 'Vote to leave the field off',
            then: {
              text: 'The Stillwrights draw together and bear it. Within the hour three Longtow have climbed down and stand between them and the gate, for whatever good it does. By midnight all fourteen points are settled.',
              fx: [['if', ['met', 'longtow'], [['opinion', 'longtow', 6, 'You left us our hearing']]], ['strain', 'all', -1]],
            },
          },
          {
            id: 'shut',
            label: 'Vote to switch the field on',
            then: {
              text: 'The hum dies. Along the ceiling the Longtow take hold of one another, and somebody taps every speech down the line for them, wrist to wrist. By midnight all fourteen points are settled.',
              fx: [['if', ['met', 'stillwright'], [['opinion', 'stillwright', 6, 'You switched the damper field on']]], ['strain', 'all', -1]],
            },
          },
        ],
      },
      yours: {
        text: 'By nine you have settled eleven points. It is quick, and you are good at it. The twelfth is the damper field: the hum of the gate hurts the Stillwrights. You say on. At the second table an old Breathkeeper turns grey. His breather takes its rhythm from sound. He looks at the switch, and then at you, and moves his chair to where the field is thinner.',
        options: [
          {
            id: 'close',
            label: 'Get up and switch it off yourself',
            then: {
              text: 'It was no trouble, he says, as soon as he can say anything. By ten you have finished. You have been right about nearly everything, as far as anyone will tell you.',
              fx: [['gain', 'influence', 2]],
            },
          },
          {
            id: 'why',
            label: 'Ask him why he did not say so',
            then: {
              text: '"I thought you would have a reason," he says, between breaths. The whole room waits to hear it.',
              fx: [['strain', 'all', -1], ['gain', 'insight', 6], ['flag', 'com_reason']],
            },
          },
        ],
      },
    },
  },
];
