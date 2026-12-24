// Cards about the base, the Council that pays for it, and the world above that must not find out.
import type { StationEvent } from '../../core/types.ts';

// People who live up there and come back: Rosario Vilca (seismologist, next ridge), Violeta Carrasco (astronomer),
// Lena Duarte (journalist), General Stavrou, Ms Varga (auditor), Commander Achieng (in orbit), Soledad Rey (reactor technician).
//
// What these cards remember, and which card reads it later:
//   hom_fenna      1: Rosario Vilca measures for us, 2: she has seen the gate    No tracks, and Siege in season2.ts
//   hom_blasting   we told her that it was mining explosives                     No tracks
//   hom_power      the town has its own power plant                              No tracks
//   hom_astronomer somebody stood up for Violeta Carrasco's paper                Addressed to the dark
//   hom_sleepers   eight people walked in their sleep                            One hour without us
//   hom_aloft      1: half the orbital crew stayed up, 2: all of it              One hour without us
//   hom_beads      somebody had died before the beads came                       The side that faces the gate
// Two more are set in personal.ts: per_knock (read by Sixty kilos of sand) and per_moon (read by Addressed to the dark).

export const events: StationEvent[] = [
  // ---- season one: nobody up there has noticed anything yet, except the ones who have -------------------------
  {
    id: 'hom_kettle',
    title: 'Coolant pump two',
    line: 'The gate has started answering our cooling system.',
    when: ['season', '==', 1],
    once: true,
    weight: 14,
    lasts: 2,
    cast: { ear: ['maud', 'listener', 'griet'] },
    text: 'The water in the gate has grown spikes. It stands a hand deep in the sill, bristling, and the points rise and fall with coolant pump two. The pump is humming the second note of a real address, says {ear}. All week we have been knocking on somebody\'s door.',
    also: [
      { when: ['dead', 'maud'], text: 'Maud would have heard it on the first day.' },
      { when: ['lasting', 'lodger'], text: 'Tavik says he could hear it from two systems away. He thought we were doing it on purpose.' },
    ],
    options: [
      {
        id: 'electric',
        label: 'Shut the pump down and fit another',
        then: {
          text: 'The replacement runs rough, and a little hot. In the gate the spikes sink back into flat water, one at a time, the tallest last.',
          fx: [['toll', 0.4], ['echo', -2]],
        },
      },
      {
        id: 'listen',
        label: 'Let it run, and record what answers',
        check: { skill: 'lore', diff: 0, tags: ['lattice'], harm: 'strain' },
        on: {
          success: {
            text: 'After nine hours the spikes change shape, four times, and hold each one. {lead} has a complete address, and the worst headache in the base.',
            fx: [['chords', 1], ['echo', 2]],
          },
          failure: {
            text: 'All night the spikes lean towards {lead}, whichever side of the gate {lead} stands on. Nothing answers. Something may have listened.',
            fx: [['echo', 3]],
          },
        },
      },
      {
        id: 'file',
        label: 'Retune the pump while it is running',
        check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'strain' },
        on: {
          success: {
            text: 'Four grams off the impeller, at three thousand revolutions a minute. The spikes fall flat, and the whole chamber seems to breathe out.',
            fx: [['echo', -4]],
          },
          failure: {
            text: 'Now it runs on two frequencies. The water parts down the middle and stands up on both sides.',
            fx: [['echo', 2]],
          },
        },
      },
    ],
    ignored: { text: 'The pump will go on knocking, day and night.', fx: [['echo', 3]] },
  },
  {
    id: 'hom_lorries',
    title: 'Identical shocks',
    line: 'The seismologist on the next ridge has found a pattern.',
    when: ['season', '==', 1],
    once: true,
    weight: 14,
    lasts: 2,
    text: 'Rosario Vilca runs the earthquake station on the next ridge, alone. She unrolls nine metres of paper across your desk. Every shock on it has the same depth, the same strength and the same length. "The Earth never repeats itself," she says. "This comes from under your telescopes, and it does."',
    also: [
      { when: ['choice', 'neighbours', 'told'], text: 'Eleven governments know the answer. Nobody thought of telling the seismologist.' },
    ],
    options: [
      {
        id: 'show',
        label: 'Take her down to the source',
        then: {
          text: 'The gate opens while she is there. She hardly looks at the water. She kneels, lays both palms on the floor, and smiles. By evening we have her spare generator and her silence.',
          fx: [
            ['if', ['choice', 'neighbours', 'told'], [['mandate', -1]], [['mandate', -4]]],
            ['pay', 'supply', 0.6],
            ['flag', 'hom_fenna', 2],
          ],
        },
      },
      {
        id: 'count',
        label: 'Ask her to measure them for us',
        then: {
          text: '"Then warn me before each one," she says, "so that I can fail to notice it." She wants better sensors as well, and a line to your desk that nobody else can hear.',
          fx: [['toll', 0.5], ['pay', 'influence', 0.5], ['flag', 'hom_fenna', 1]],
        },
      },
      {
        id: 'lost',
        label: 'Tell her we are blasting',
        then: {
          text: 'She writes it down, politely. The blasting licence we now need comes with a truckload of fuel. The Council would like to know who is using explosives next to its secret.',
          fx: [['pay', 'supply', 1], ['mandate', -3], ['flag', 'hom_blasting']],
        },
      },
    ],
    ignored: { text: 'She will publish the pattern, and ask the rest of the world whether they see it too.', fx: [['mandate', -3]] },
  },
  {
    id: 'hom_placement',
    title: 'Wrong direction',
    line: 'An astronomer has found a signal, and it is ours.',
    when: ['season', '==', 1],
    once: true,
    weight: 14,
    text: 'Violeta Carrasco is twenty-four and studies dead stars with the telescopes that are our cover story. They are real, so nobody could refuse her. Last night she found seven clean notes in the noise, and did what any good astronomer would do. She worked out where they came from. It is straight down.',
    options: [
      {
        id: 'down',
        label: 'Take her nine hundred metres straight down',
        then: {
          text: 'She stands in front of the gate until somebody takes the aerial out of her hand. Then she reads the list of signals we cannot place. "You have two of these backwards," she says.',
          fx: [
            ['chords', 1],
            ['if', ['choice', 'neighbours', 'told'], [['mandate', -1]], [['mandate', -3]]],
            ['later', 'hom_report', 3],
          ],
        },
      },
      {
        id: 'cars',
        label: 'Plant a faulty transmitter for her to find',
        then: {
          text: 'She finds it in an hour, and seven real faults that we never knew we had. Then she sends you the direction once more, corrected to four decimals. It is still straight down.',
          fx: [['pay', 'supply', 0.7], ['later', 'hom_report', 3]],
        },
      },
    ],
    ignored: { text: 'She will go on following the signal. She is good at it.', fx: [['later', 'hom_report', 3]] },
  },
  {
    id: 'hom_report',
    title: 'Straight down',
    line: 'Violeta Carrasco has written a paper, and all of it is true.',
    called: true,
    lasts: 2,
    text: '"A Coherent Source Nine Hundred Metres Below the Carillon Array." Violeta Carrasco gives the depth, the power and all seven notes, and in her last paragraph she rules out nature. Nineteen pages, no mistakes. There is a line at the end for the director of the observatory to sign. On paper, that is you.',
    also: [
      { when: ['choice', 'neighbours', 'told'], text: 'It agrees with the report we gave the Council. Hers is better.' },
    ],
    options: [
      {
        id: 'sign',
        label: 'Sign it, and let her publish',
        then: {
          text: 'Three journals reject it as a hoax. Nine scientists do not, and send her measurements of their own that they had never dared to show anybody. She forwards every name to you.',
          fx: [
            ['if', ['choice', 'neighbours', 'told'], [['mandate', -1]], [['mandate', -4]]],
            ['pay', 'influence', 1],
            ['flag', 'hom_astronomer'],
          ],
        },
      },
      {
        id: 'fib',
        label: 'Sign a denial: faulty equipment',
        then: {
          text: 'She does not argue. She turns all twelve telescopes to point straight down, for one minute, so that everybody on the plateau can see it. Then she takes the next flight out.',
          fx: [['mandate', 2]],
        },
      },
      {
        id: 'teacher',
        label: 'Bring her professor down to see it',
        check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'strain' },
        on: {
          success: {
            text: 'He puts one hand on the gate and asks {lead} how many people know. Then he offers us his whole institute, on condition that he may stay the night.',
            fx: [['pay', 'influence', 1.2], ['flag', 'hom_astronomer']],
          },
          failure: {
            text: 'He puts his arm in the water and it comes out dry. He does not believe the water, or {lead}, or the arm. By morning he has told two ministers that he was drugged.',
            fx: [['mandate', -4]],
          },
        },
      },
    ],
    ignored: { text: 'She will send it without a signature, and say why there is none.', fx: [['mandate', -2]] },
  },
  {
    id: 'hom_tour',
    title: 'Eight sleepers',
    line: 'Some of the night shift are walking in their sleep, together.',
    when: ['season', '==', 1],
    once: true,
    weight: 14,
    text: 'At 03:40 eight people leave their bunks, fast asleep, and walk through two locked doors. On the security film the locks open for them. Now they stand in a row in the lower corridor, breathing in step, palms flat against the rock. On the other side of that rock is the gate.',
    options: [
      {
        id: 'point',
        label: 'Search the rock under their hands',
        check: { skill: 'lore', diff: 0, tags: ['lattice'], harm: 'strain' },
        on: {
          success: {
            text: 'Sixteen palms, and between them a crack as thin as a hair, with the hum of the gate coming through it. {lead} fills it with damping foam. All eight turn round and go back to bed.',
            fx: [['echo', -6], ['flag', 'hom_sleepers']],
          },
          failure: {
            text: '{lead} finds only rock. When {lead} touches it, eight sleeping heads turn at the same time. By noon three of them have asked for a transfer, and the Council has asked why.',
            fx: [['mandate', -3], ['flag', 'hom_sleepers']],
          },
        },
      },
      {
        id: 'draw',
        label: 'Put pencils in their hands',
        then: {
          text: 'Eight hands write on the wall, and it is one drawing: seven symbols under a sky full of unknown stars. Awake, none of them can read it. The Council\'s doctors want all eight in quarantine.',
          fx: [['chords', 1], ['pay', 'insight', 0.4], ['mandate', -2], ['flag', 'hom_sleepers']],
        },
      },
      {
        id: 'up',
        label: 'Move their bunks up to the surface',
        then: {
          text: 'Nine hundred metres higher they stay where they are put, and the Council\'s doctors approve. In the morning one of them asks who turned off the singing.',
          fx: [['toll', 0.3], ['mandate', 3], ['flag', 'hom_sleepers']],
        },
      },
    ],
    ignored: { text: 'There will be more of them every night, and the Council\'s doctors will hear of it.', fx: [['mandate', -2]] },
  },
  {
    id: 'hom_ribbon',
    title: 'Four signatures',
    line: 'A general has come to relieve us of the gate.',
    when: ['season', '==', 1],
    once: true,
    weight: 14,
    lasts: 2,
    text: 'General Stavrou has brought forty soldiers, a plan for a gun cradle above the gate, and an order signed by four of the eleven governments. He needs six. "This is a door to every enemy we will ever have," he says, "and you have a physicist guarding it with a loudspeaker."',
    also: [
      { when: ['lasting', 'squeezed'], text: 'Two of the four signed because of what you told them the gate was worth.' },
    ],
    options: [
      {
        id: 'culvert',
        label: 'Put him in charge of the upper fence',
        then: {
          text: 'It runs round forty square kilometres of desert. He walks all of it, finds two holes, and tells the Council that security is improving.',
          fx: [['mandate', 3]],
        },
      },
      {
        id: 'platform',
        label: 'Let him mount his guns in the chamber',
        then: {
          text: 'The Council is delighted. To bolt the guns down his engineers cut through four shield conduits, and the barrels point at the spot where our own teams come home.',
          fx: [['mandate', 7], ['wall', -14]],
        },
      },
      {
        id: 'field',
        label: 'Stand him in front of it, and argue',
        check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'strain' },
        on: {
          success: {
            text: '"Every planet out there has a door like this," says {lead}, "and we have yet to find a gun on one. Ask yourself why." The general does. He goes home two names short.',
            fx: [['mandate', 6]],
          },
          failure: {
            text: 'Halfway through, the lines in the gate light up, one after another, and go out again. The general has stopped listening to {lead}. He is counting his soldiers.',
            fx: [['mandate', -2]],
          },
        },
      },
    ],
    ignored: { text: 'He will ask the Council for the last two names, and mention that you were busy.', fx: [['mandate', -2]] },
  },

  // ---- season two: what we owe, and to whom -----------------------------------------------------------------------
  {
    id: 'hom_bus',
    title: 'Eleven seconds',
    line: 'A journalist has two satellite pictures, and one question.',
    when: ['season', '==', 2],
    once: true,
    weight: 14,
    lasts: 2,
    text: 'Lena Duarte lays two satellite pictures in front of you. In the first, the town of Santa Olaya is a grid of lights on a black plain. In the second, eleven seconds later, there is no town, and above our telescopes the desert is glowing blue. She has thirty-one more pairs. "What do you switch on?"',
    also: [
      { when: ['choice', 'neighbours', 'kept_dark'], text: 'She has read our report about a reactor fault. "One fault," she says. "Thirty-two nights."' },
    ],
    options: [
      {
        id: 'tell',
        label: 'Tell her what we switch on',
        check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'strain' },
        on: {
          success: {
            text: 'She listens to {lead} until dawn, and locks the pictures in our safe herself. "Not yet," she says. "But on the day you tell them, I am the one who writes it."',
            fx: [['pay', 'influence', 0.8], ['mandate', 2]],
          },
          failure: {
            text: 'By noon both pictures are on every screen in the country. The Council is on the line before {lead} has reached the second paragraph.',
            fx: [['if', ['choice', 'neighbours', 'told'], [['mandate', -2]], [['mandate', -6]]]],
          },
        },
      },
      {
        id: 'pay',
        label: 'Build the town its own power plant',
        then: {
          text: 'The hospital in Santa Olaya no longer goes dark when our gate opens. Duarte prints one picture, of the town at night, with every light on.',
          fx: [['toll', 1], ['mandate', 4], ['lasting', 'good_press', 4], ['flag', 'hom_power']],
        },
      },
      {
        id: 'lorries',
        label: 'Lend the town our backup generators',
        then: {
          text: 'Four of them, painted green. In Santa Olaya nobody asks why an observatory owns generators that can survive a bomb.',
          fx: [['toll', 0.4], ['mandate', 3]],
        },
      },
    ],
    ignored: { text: 'She will print both pictures, side by side, without a word underneath.', fx: [['mandate', -5]] },
  },
  {
    id: 'hom_wedding',
    title: 'Keel plate',
    line: 'Haven is building a ship, and wants a piece of Earth.',
    when: { all: [['season', '==', 2], ['friend', 'wake']] },
    once: true,
    weight: 18,
    lasts: 2,
    face: 'wake',
    text: 'Haven is building a ship that can reach Earth without a gate. The flight will take a hundred and ninety years. In every keel they lay, one plate is meant to come from the place where their people began. For seven centuries that plate has been left blank. Now they are asking us.',
    also: [
      { when: ['done', 'wake'], text: 'The slipway begins at the old airlock, under the small wooden shoe.' },
      { when: ['dead', 'odile'], text: 'Odile would have asked them for a cabin.' },
    ],
    options: [
      {
        id: 'dig',
        label: 'Cut it from the coast they left',
        then: {
          text: 'That coast has been under the sea for seven centuries. It takes a survey ship, two divers and a lie to three governments. In Haven the grey stone goes from hand to hand, through nine thousand people.',
          fx: [['mandate', -5], ['friend', 'wake', 1], ['pay', 'influence', 0.5], ['strain', 'all', -1]],
        },
      },
      {
        id: 'bag',
        label: 'Send them a slab of desert rock',
        then: {
          text: 'They thank us, and test it, as engineers do. "Wrong ocean," says the reply. They invite us to the launch all the same, and seat us near the back.',
          fx: [['toll', 0.2], ['strain', 'all', -1]],
        },
      },
      {
        id: 'host',
        label: 'Ask them to lay the keel here',
        then: {
          text: 'Two hundred shipwrights bring it through in sections and weld it beside the gate, on Earth, by hand. When they leave, their scaffolding stays behind, and now it holds up our ceiling.',
          also: [
            { when: ['choice', 'neighbours', 'kept_dark'], text: 'The astronomers upstairs are told that the noise is a drill.' },
          ],
          fx: [['toll', 0.5], ['echo', 5], ['wall', 18]],
        },
      },
    ],
    ignored: { text: 'They will leave the plate blank once more, and remember that they asked.', fx: [['lose', 'influence', 1]] },
  },
  {
    id: 'hom_shed',
    title: 'Heartbeat',
    line: 'An instrument that listens for earthquakes has picked up a heartbeat.',
    when: ['season', '==', 2],
    once: true,
    weight: 14,
    lasts: 2,
    text: 'Rosario Vilca\'s best instrument stands in a sealed vault on the next ridge, waiting for earthquakes. It can feel a truck at ninety kilometres. Since Monday it has been recording a heartbeat. She has not gone in. She left water at the hatch, and in the morning beside the empty bottle lay a grey collar, cut through.',
    also: [
      { when: ['choice', 'runaways', 'handed_back'], text: 'Whoever it is did not come to us. They will have heard what we did with the last ones.' },
      { when: ['choice', 'runaways', 'sheltered'], text: 'Two hundred and twelve others are safe in our corridors. This one was too afraid to ask.' },
    ],
    options: [
      {
        id: 'bed',
        label: 'Bring them down to the base',
        then: {
          text: 'They come in with both eyes shut, certain that it is a trap. An hour later they give us the only thing they stole: the address of a gate that nobody guards.',
          fx: [['chords', 1], ['toll', 0.4], ['deed', 'debt_relief']],
        },
      },
      {
        id: 'change',
        label: 'Let them hide, and say nothing',
        then: {
          text: 'Vilca deletes six nights of heartbeat from the record. On the seventh the vault is empty, and her instrument has been repaired in a place where she never knew it was broken.',
          fx: [
            ['deed', 'mercy'],
            ['if', ['met', 'quittance'], [['opinion', 'quittance', 6, 'A hiding place, and no questions']]],
            ['pay', 'influence', 0.4],
            ['lasting', 'on_the_case', 2],
          ],
        },
      },
      {
        id: 'coins',
        label: 'Take only the collar, to study',
        then: {
          text: 'It is cut clean through, and it is still counting. In the lab it lies dark for days, and glows red each time our gate opens.',
          fx: [['toll', 0.2], ['pay', 'insight', 0.6]],
        },
      },
    ],
    ignored: { text: 'She will have to report it. Somebody else listens to the police radio.', fx: [['lasting', 'on_the_case', 3]] },
  },
  {
    id: 'hom_auditor',
    title: 'Four hundred kilos',
    line: 'The Council\'s auditor has weighed everything, twice.',
    when: ['season', '==', 2],
    once: true,
    weight: 14,
    text: 'Everything that goes through the gate is weighed, and weighed again when it comes back. Ms Varga, who audits us for the Council, has added up every gram. She has allowed for fuel, samples and people. "Carillon is four hundred kilos heavier than it should be," she says. "What came home with you?"',
    also: [
      { when: ['choice', 'neighbours', 'told'], text: 'She read our full report on the flight here. The other planets did not trouble her. The arithmetic does.' },
      { when: ['choice', 'neighbours', 'kept_dark'], text: 'She has also been looking for the reactor fault we reported. She cannot find that either.' },
    ],
    options: [
      {
        id: 'explain',
        label: 'Account for the four hundred kilos',
        check: { skill: 'accord', diff: 0, tags: ['talk', 'law'], harm: 'strain' },
        on: {
          success: {
            text: 'Dust. {lead} shows her the filters, the boots, the seams of the suits, and then her own sleeve, which glows a little in the dark. She signs, and asks whether it washes off.',
            fx: [['mandate', 4], ['lasting', 'good_press', 3]],
          },
          failure: {
            text: '"Dust," says {lead}. Ms Varga has weighed the dust. It comes to three hundred and ninety-one. She draws a circle round the other nine.',
            fx: [['mandate', -3]],
          },
        },
      },
      {
        id: 'ask',
        label: 'Ask what else does not add up',
        then: {
          text: 'The gate itself. It was weighed in 1979, in 1983 and last week, and each time it was heavier. She has made a graph. In forty-six years nobody had put the three numbers on one page.',
          fx: [['pay', 'insight', 1.1], ['mandate', -2]],
        },
      },
      {
        id: 'pay',
        label: 'Sign for it yourself',
        then: {
          text: '"Mass, unexplained, four hundred kilos. Responsible: the Director." She has you initial every page. If it ever moves, it is yours.',
          fx: [['mandate', 1]],
        },
      },
    ],
    ignored: { text: 'She will write "unexplained, possibly alive", and the Council will read it.', fx: [['mandate', -3]] },
  },
  {
    id: 'hom_shelter',
    title: 'No tracks',
    line: 'Somebody is writing down who goes into our lift.',
    when: ['season', '==', 2],
    once: true,
    weight: 14,
    lasts: 2,
    text: 'In open desert, forty metres from the shaft, stands a man in a grey coat with frost on the shoulders. There are no tracks round him. He writes down everyone who uses our lift. Rosario Vilca found him from the next ridge: he keeps so still that her instruments took him for a rock.',
    also: [
      { when: ['flag', 'hom_power'], text: 'At night he turns the page towards the new lights of Santa Olaya, and goes on writing.' },
      { when: ['flag', 'hom_blasting'], text: 'She also asks, politely, whether we have finished blasting.' },
      { when: ['choice', 'standing', 'keeper'], text: 'At the top of his page, she says, stands one word: "Keeper?"' },
    ],
    options: [
      {
        id: 'tea',
        label: 'Bring him water, and talk',
        check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'none', price: 'none' },
        on: {
          success: {
            text: 'It is hot out there, and he was sent without water. He drinks five litres, and asks whether we are all like this. By morning he is gone, and his list is lying in the lift.',
            fx: [['deed', 'mercy'], ['echo', -4]],
          },
          failure: {
            text: 'He pours it out on the sand and watches how it falls. Then he fills half a page. Nobody has offered him anything before, and he reports it as an attempt.',
            fx: [['lasting', 'on_the_case', 3]],
          },
        },
      },
      {
        id: 'hats',
        label: 'Lead him to the wrong shaft',
        check: { skill: 'scout', diff: 0, tags: ['stealth'], harm: 'strain' },
        on: {
          success: {
            text: '{lead} lets him follow a light for fourteen kilometres, to a dead shaft with a good lock on it. He reports that as our position, and somebody over there corrects the map.',
            fx: [['echo', -7]],
          },
          failure: {
            text: 'He follows {lead} for three kilometres and then stops. When {lead} looks round he is drawing: one figure with a lamp, and behind it, in detail, the way home.',
            fx: [['lasting', 'on_the_case', 4]],
          },
        },
      },
      {
        id: 'fenna',
        label: 'Leave him to Rosario Vilca',
        show: ['flag', 'hom_fenna'],
        then: {
          text: 'She shows him how to read an earthquake. By Friday his list is nine pages of shocks from the far side of the planet, with the exact times, and nothing about us.',
          fx: [['echo', -4]],
        },
      },
      {
        id: 'curtain',
        label: 'Use the old air shaft until he goes',
        show: { not: ['flag', 'hom_fenna'] },
        then: {
          text: 'Nine hundred metres of ladder, twice a day. He fills his pages with an empty lift going up and down, and two of us can no longer lift our arms.',
          fx: [['echo', -2], ['strain', 'victim', 1], ['strain', 'other', 1]],
        },
      },
    ],
    ignored: { text: 'He will take his list home.', fx: [['lasting', 'on_the_case', 4]] },
  },

  // ---- season three: they have heard ------------------------------------------------------------------------------
  {
    id: 'hom_potatoes',
    title: 'Landing window',
    line: 'Six people in orbit want to know whether to come home.',
    when: ['season', '==', 3],
    once: true,
    weight: 26,
    text: 'Commander Achieng calls from orbit, four hundred kilometres up. Six people, one capsule, and a landing window closing soon. The next one is in eleven weeks. She has been told what is coming along the Lattice. "If it reaches you, nobody will be left to guide us down," she says. "Do we stay up here, or do we come home?"',
    also: [
      { when: ['choice', 'neighbours', 'found_out'], text: 'They filmed the night you vented the chamber. From up there it looked as if the desert had opened one eye.' },
      { when: ['res', 'wall', '<', 45], text: 'She can see our shield from there, she adds. It has holes in it.' },
    ],
    options: [
      {
        id: 'plant',
        label: 'Tell them to stay up there',
        then: {
          text: 'Achieng has already asked her crew, and none of them had packed. We send up air, food and a second radio. That night the station crosses the sky with every light on.',
          fx: [['toll', 0.5], ['mandate', 5], ['flag', 'hom_aloft', 2], ['later', 'hom_hour', 5]],
        },
      },
      {
        id: 'dunno',
        label: 'Tell her you do not know',
        then: {
          text: '"Thank you," says Achieng. "Everybody else was certain." Three of them land in time. She is one of the other three.',
          fx: [['mandate', 2], ['flag', 'hom_aloft', 1], ['later', 'hom_hour', 5]],
        },
      },
      {
        id: 'eat',
        label: 'Bring them down, with everything they can carry',
        then: {
          text: 'Air tanks, solar film, instruments: we can use all of it. Achieng gets out last and looks up. For the first time in twenty-six years there is nobody there.',
          fx: [['pay', 'supply', 1], ['mandate', -4], ['later', 'hom_hour', 5]],
        },
      },
    ],
    ignored: { text: 'They will not get an answer, so they will come down and leave the station dark.', fx: [['mandate', -2], ['later', 'hom_hour', 5]] },
  },
  {
    id: 'hom_hour',
    title: 'One hour without us',
    line: 'The astronomers want one hour in which we make no noise.',
    called: true,
    lasts: 2,
    text: 'Twelve telescopes are pointed at the part of the sky that has gone dark, and all they can hear is our own reactor. The astronomers ask for one hour. No reactor, no shield, no radio, and everybody nine hundred metres down holding a lamp. For forty-six years this planet has been too loud to hear past us.',
    also: [
      { when: ['flag', 'hom_aloft'], text: 'Commander Achieng will switch off the orbital station too, and pass over us unlit.' },
      { when: { not: ['flag', 'hom_aloft'] }, text: 'The orbital station will pass over halfway through, dark and empty.' },
      { when: ['flag', 'hom_sleepers'], text: 'The eight who walked in their sleep have asked to spend it in the lower corridor, awake.' },
      { when: ['opinion', 'stillwright', '>=', 10], text: 'Three Stillwrights are already here. Nobody heard them arrive.' },
    ],
    options: [
      {
        id: 'stop',
        label: 'Shut everything down for the hour',
        then: {
          text: 'Your own pulse. Rock settling. At minute forty, out of the dark, comes one very slow beat, and everybody in the base turns to face the same wall.',
          fx: [
            ['wall', -12],
            ['mandate', 5],
            ['strain', 'all', -1],
            ['if', ['met', 'stillwright'], [['opinion', 'stillwright', 5, 'An hour without a reactor']]],
          ],
        },
      },
      {
        id: 'slow',
        label: 'Run the reactor as low as it goes',
        check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'strain' },
        on: {
          success: {
            text: '{lead} brings it down to nine watts and holds it there by hand. On the recording, far below the noise, something draws a breath and does not let it go.',
            fx: [['wall', -4], ['mandate', 4], ['strain', 'all', -1]],
          },
          failure: {
            text: 'At minute twenty it stalls. The restart goes through the rock like a hammer, and twelve of the best telescopes on Earth record that, perfectly.',
            fx: [['wall', -10], ['mandate', -1]],
          },
        },
      },
      {
        id: 'run',
        label: 'Keep the shield up, and explain why',
        then: {
          text: 'They understand. They record the hour all the same, and start to subtract us from it, one machine at a time. By morning they have got as far as the lift.',
          fx: [['mandate', 2]],
        },
      },
    ],
    ignored: { text: 'They will take it as a no, and write down that they asked.', fx: [['mandate', -2]] },
  },
  {
    id: 'hom_letters',
    title: 'Addressed to the dark',
    line: 'Our own people are sending messages to a planet that no longer answers.',
    when: { all: [['season', '==', 3], ['silent', '>=', 1]] },
    once: true,
    weight: 14,
    lasts: 3,
    text: 'By day the telescopes listen. By night, it turns out, somebody has been using them to send. Four thousand messages are waiting in the queue, all for the first planet that went dark. By radio they will arrive in three hundred and six years. The guards know that. So do the miners, and two ministers.',
    also: [
      { when: ['flag', 'hom_astronomer'], text: 'Violeta Carrasco keeps the queue in order, and moves her own message to the end of it every night.' },
      { when: { all: [['done', 'per_pilar'], ['dead', 'pilar']] }, text: 'One of them is for Pilar. It asks which way is out.' },
      { when: { all: [['flag', 'per_moon'], ['dead', 'aafke']] }, text: 'Somebody has left the roof hatch unlocked, the way Aafke used to. The Moon is up.' },
    ],
    options: [
      {
        id: 'barge',
        label: 'Give them to the Longtow to carry',
        show: ['met', 'longtow'],
        then: {
          text: 'The captain weighs the crystal in one hand. No gate there any more, so it has to be the slow way. She has never carried anything, she says, that so many people wanted to arrive.',
          fx: [['mandate', 3], ['opinion', 'longtow', 6, 'You trusted them with four thousand messages']],
        },
      },
      {
        id: 'carry',
        label: 'Take them to the last gate that answers',
        show: { not: ['met', 'longtow'] },
        then: {
          text: 'We leave a transmitter there, no bigger than a fist, aimed at the dark. That night, for the first time, the queue gets shorter.',
          fx: [['echo', 4], ['mandate', 5]],
        },
      },
      {
        id: 'keep',
        label: 'Store them until somebody can answer',
        then: {
          text: 'They all fit on one crystal plate. Somebody has scratched the address on the edge by hand, in case whoever finds it has no machine.',
          fx: [['mandate', 2]],
        },
      },
      {
        id: 'open',
        label: 'Read some, to learn what people know',
        then: {
          text: 'Half of them are advice: how to ration light, how to keep air clean in the dark. Some of it is very good. The next night every message in the queue is encrypted.',
          fx: [['pay', 'insight', 0.7], ['mandate', -3]],
        },
      },
    ],
    ignored: { text: 'They will go on sending, and the Council will hear of it from somebody else.', fx: [['mandate', -2]] },
  },
  {
    id: 'hom_class',
    title: 'When the radios die',
    line: 'One person in this base is not afraid of silence.',
    when: ['season', '==', 3],
    once: true,
    weight: 14,
    lasts: 2,
    text: 'Soledad Rey finds faults in the reactor by laying her palm on the casing. She has been deaf since she was four. "You are all afraid of a silence," she writes on the control room glass. "When the radios die, your teams will still have lamps and hands. I can teach them. I have had thirty years\' practice."',
    also: [
      { when: ['met', 'handfast'], text: 'You tell her that on another planet a whole people talks this way. She wants to know when the next gate window is.' },
    ],
    options: [
      {
        id: 'crew',
        label: 'Train every team to talk by hand',
        then: {
          text: 'In the third week a team crosses the test chamber in hard vacuum, radios dead, lamps on their gloves, arguing all the way. Rey sends them back in, to finish the argument faster.',
          fx: [
            ['toll', 0.3],
            ['xp', 'all', 1],
            ['strain', 'all', -1],
            ['if', ['met', 'handfast'], [['friend', 'handfast', 1]]],
          ],
        },
      },
      {
        id: 'lobby',
        label: 'Train everybody, guards and miners included',
        then: {
          text: 'Three hundred people in the old ore hall, three hundred lamps, and not a sound except sleeves. The Council\'s observers came to watch. She hands them lamps too.',
          also: [
            { when: ['room', 'guesthouse'], text: 'A guest from the diplomatic suite joins in, with more hands than the lesson was made for.' },
          ],
          fx: [['toll', 0.4], ['mandate', 5]],
        },
      },
      {
        id: 'write',
        label: 'Let her brief the Council on silence',
        check: { skill: 'lore', diff: 0, tags: ['talk'], harm: 'strain' },
        on: {
          success: {
            text: 'She lays her palm on the recording of the last gate that went dark. "Machines scream before they break," {lead} translates. "This one did not."',
            fx: [['pay', 'insight', 0.6], ['lasting', 'good_press', 3]],
          },
          failure: {
            text: '"What exactly are you afraid of?" she asks them, and {lead} translates. Eleven screens, and nobody on any of them has an answer.',
          },
        },
      },
    ],
    ignored: { text: 'She will teach the miners instead, and miners tell their families everything.', fx: [['mandate', -2]] },
  },

  // ---- any season --------------------------------------------------------------------------------------------------
  {
    id: 'hom_jar',
    title: 'Thirty-one bolts',
    line: 'Colonel Haverkamp has brought you part of the ceiling.',
    once: true,
    face: 'griet',
    text: 'Haverkamp puts a steel bolt on your desk. It is as long as your arm, and until this morning it held up the roof of the gate chamber. "Nobody took it out," she says. "It unscrewed itself. So have thirty others. They all turned the same way, and they were all on the side that faces the gate."',
    options: [
      {
        id: 'ring',
        label: 'Prop the roof, and guard the rest',
        then: {
          text: 'Steel props, two lamps, and {victim} with a spanner, tightening every bolt that starts to move. Towards morning they stop. {Victim} goes on until somebody takes the spanner away.',
          fx: [['toll', 0.4], ['strain', 'victim', 1], ['wall', 2]],
        },
      },
      {
        id: 'dig',
        label: 'Drill up and find what turns them',
        check: { skill: 'craft', diff: 0, tags: ['hazard'], harm: 'strain' },
        on: {
          success: {
            text: 'Two metres up, a vein of gate alloy runs through the rock, and it is spinning, slowly, inside its own hole. {lead} wedges it. Every bolt in the roof stops at once.',
            fx: [['wall', 6]],
          },
          failure: {
            text: 'The drill breaks through into a hollow that is on no survey, and then the hollow comes down to meet it. Clearing the chamber takes everybody, all night.',
            fx: [['wall', -14]],
          },
        },
      },
      {
        id: 'farms',
        label: 'Call in the miners from above',
        show: ['choice', 'neighbours', 'told'],
        then: {
          text: 'Forty of them, and they have wanted to see this roof for years. They bolt it crosswise, against the turn, and go back up with a promise that they will collect.',
          fx: [['wall', 5], ['lose', 'influence', 1]],
        },
      },
    ],
    ignored: { text: 'The other bolts will come out, and then the roof will.', fx: [['wall', -16]] },
  },
  {
    id: 'hom_bearing',
    title: 'The same second',
    line: 'Two machines have broken, one spare exists, and a plane is waiting.',
    once: true,
    text: 'At 02:14 the magnet coil in our shield cracks from end to end. In the same second, two thousand kilometres away, so does its twin, in the reactor that makes medicine for half a continent. Both were cast from one melt. One spare exists. It is on our runway, and the pilot needs a destination.',
    also: [
      { when: ['dead', 'teodor'], text: 'Teodor would have asked the coil what it had heard.' },
    ],
    options: [
      {
        id: 'ours',
        label: 'Put it in our shield',
        then: {
          text: 'The shield closes over us again, and your ears pop. On the surface nineteen hospitals begin to count what they have left.',
          fx: [['wall', 6], ['mandate', -4]],
        },
      },
      {
        id: 'theirs',
        label: 'Send it to the medicine reactor',
        then: {
          text: 'The plane is in the air four minutes later. We patch the shield with what we have, and there is now a place in it where light goes in and does not come out.',
          fx: [['wall', -14], ['mandate', 4]],
        },
      },
      {
        id: 'make',
        label: 'Make a second one from gate alloy',
        show: { not: ['room', 'foundry'] },
        cost: { bellmetal: 1 },
        check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'strain' },
        on: {
          success: {
            text: 'It runs colder than the old one, and it hums when {lead} comes near. Nothing in the theory says that it should. {lead} asks for the theory to be left out of the report.',
            fx: [['wall', 5], ['mandate', 5]],
          },
          failure: {
            text: 'It holds for seventy minutes, and then folds itself up round its own core, tight as a fist. By then the plane has left with the other one.',
            fx: [['wall', -10], ['mandate', -2]],
          },
        },
      },
      {
        id: 'cast',
        label: 'Cast a second one in our foundry',
        show: ['room', 'foundry'],
        cost: { bellmetal: 1 },
        then: {
          text: 'We pour it at four and it is cold by six, which is far too soon. It fits. The pilot takes off with the spare, and with orders never to have been here.',
          fx: [['wall', 5], ['mandate', 5]],
        },
      },
    ],
    ignored: { text: 'The pilot will follow the last order he was given, and fly to the medicine reactor.', fx: [['wall', -14], ['mandate', 2]] },
  },
  {
    id: 'hom_birthday',
    title: 'Somebody else\'s sky',
    line: 'There are stars in the gate.',
    text: 'The gate is shut. A finger of water is left in the sill, and there are stars in it. Above it is nothing but rock, nine hundred metres of it, and these are not our stars. {victim} has been sitting beside the water since the end of the last shift, and has not reported it.',
    also: [
      { when: ['lost', '>=', 1], text: 'On the edge of the sill somebody has pencilled names for the constellations. One is the name of a person who did not come back.' },
    ],
    options: [
      {
        id: 'party',
        label: 'Wake everybody up to see it',
        then: {
          text: 'They lie on the chamber floor with their heads towards the water, under every heater we own, and argue about what to call the bright one. At four o\'clock the bright one moves.',
          fx: [['toll', 0.3], ['strain', 'all', -1]],
        },
      },
      {
        id: 'share',
        label: 'Sit down next to {victim}',
        then: {
          text: 'One of the stars goes behind something very large, and comes out on the other side. Neither of you says a word. Afterwards {victim} sleeps for nine hours.',
          fx: [['strain', 'victim', -3]],
        },
      },
    ],
    ignored: { text: 'Before long the water will be black again.' },
  },
  {
    id: 'hom_stairs',
    title: 'Ten minutes of air',
    line: 'Somebody is sitting in the airlock again, in a sealed suit.',
    when: ['week', '>=', 6],
    once: true,
    cast: { victim: ['veteran'] },
    text: 'A suit holds six hours of air. Every night this week {victim} has gone into the test airlock, sealed the helmet, and sat against the wall until the gauge said ten minutes. The log says "suit test". It has been the same suit every time, and there is nothing wrong with it.',
    also: [
      { when: ['room', 'bulkheads'], text: 'On the inside of the door is a sum in grease pencil: how far you can run before the new blast doors close.' },
      { when: ['dead', 'amadou'], text: 'Amadou used to be awake at this hour, and would have known what to say.' },
    ],
    options: [
      {
        id: 'ask',
        label: 'Sit down outside the glass, and ask',
        check: { skill: 'accord', diff: 0, tags: ['talk', 'medical'], harm: 'none', price: 'none' },
        on: {
          success: {
            text: 'Somebody had ten minutes left, once, on the other end of a radio. "I ran out of things to say after six," says {victim}. Then the helmet comes off.',
            fx: [['strain', 'victim', -3]],
          },
          failure: {
            text: '"Suit test," says {victim}, and switches the light off. Tonight the gauge goes down to nine.',
            fx: [['strain', 'victim', 1]],
          },
        },
      },
      {
        id: 'all',
        label: 'Make it a drill for the whole crew',
        then: {
          text: 'Ten minutes on the gauge, lights out, gate to lift, carrying one of us. The sixth time there are four minutes left over. {Victim} looks at the number for a while, and logs the suit as fit.',
          also: [
            { when: ['dead', 'idris'], text: 'At the lift somebody counts everyone twice, because somebody should.' },
          ],
          fx: [['xp', 'all', 1], ['strain', 'other', 1], ['strain', 'victim', -2]],
        },
      },
      {
        id: 'home',
        label: 'Take the helmet, and send {victim} home',
        then: {
          text: '{Victim} hands it over without a word. The gauge says ten minutes.',
          fx: [['strain', 'victim', -5], ['away', 'victim', 2]],
        },
      },
    ],
    ignored: { text: 'Next time it will be nine minutes, and nobody who knows about it will sleep.', fx: [['lasting', 'bad_sleep', 2]] },
  },
  {
    id: 'hom_coat',
    title: 'Sixty kilos of sand',
    line: 'A mother has opened the coffin we sent her.',
    // Only somebody with a mother who can travel to the fence: not Aafke, Remainder, Ineluct or Vesper.
    when: {
      any: [
        { all: [['lost', '>=', 1], { not: { any: [['dead', 'aafke'], ['dead', 'remainder'], ['dead', 'ineluct'], ['dead', 'peg']] } }] },
        ['lost', '>=', 5],
      ],
    },
    once: true,
    weight: 24,
    text: 'The coffin went home sealed, with a letter about an accident in the mine. This morning a woman is standing at our fence. She had it opened. She holds out an envelope with some of what was in it: sixty kilos of desert sand, levelled with great care. "Where is my child?" she says.',
    also: [
      { when: { all: [['lost', '==', 1], ['dead', 'maud']] }, text: 'Then she tilts her head, and asks what that hum is. Nobody has ever heard it from up here.' },
      { when: { all: [['lost', '==', 1], ['dead', 'idris']] }, text: 'She has counted the guards. Now she counts them again.' },
      { when: { all: [['lost', '==', 1], ['dead', 'pilar']] }, text: 'She has walked the whole fence first, and knows where the hole is.' },
      { when: { all: [['lost', '==', 1], ['dead', 'teodor']] }, text: 'When the lift brings you up to her, she thanks the lift.' },
      { when: { all: [['lost', '==', 1], ['dead', 'amadou']] }, text: 'She has not slept, she says. Nobody in that family ever could.' },
      { when: { all: [['lost', '==', 1], ['dead', 'odile']] }, text: 'She has corrected our letter in two places, and she is right in both.' },
    ],
    options: [
      {
        id: 'gate',
        label: 'Take her down to the gate',
        then: {
          text: 'You tell her which star it was, and who was there. She asks whether it was beautiful. You say that it was. It is the first true thing anybody here has told her.',
          also: [
            { when: ['flag', 'per_knock'], text: 'Before she leaves she knocks on the gate, three times and then twice. Nobody has told her that we do that.' },
          ],
          fx: [
            ['if', ['choice', 'neighbours', 'told'], [['mandate', -1]], [['mandate', -4]]],
            ['strain', 'all', -1],
          ],
        },
      },
      {
        id: 'pumps',
        label: 'Show her the mine, and keep lying',
        then: {
          text: 'You show her a tunnel where nobody has died. She asks for the exact place, so you point at some rock. She puts a letter there, and thanks you.',
          fx: [['lasting', 'bad_sleep', 2]],
        },
      },
      {
        id: 'bell',
        label: 'Take her to the Memorial deck',
        show: ['room', 'loft'],
        then: {
          text: 'You show her which light. She puts her hand round it, and far below in the chamber the water rises by itself, a hand high, and stays up until she lets go.',
          fx: [['echo', 2], ['mandate', 1], ['strain', 'all', -1]],
        },
      },
    ],
    ignored: { text: 'She will find the other families, and tell them to open theirs.', fx: [['lasting', 'bad_sleep', 2], ['mandate', -2]] },
  },
  {
    id: 'hom_soup',
    title: 'One for each of us',
    line: 'Something came through the gate in the night, and it is beating.',
    when: ['week', '>=', 4],
    once: true,
    cast: { nose: ['amadou', 'medic', 'griet'] },
    text: 'At 04:10 the gate opens for two seconds, and a flat black case slides out over the sill. In it, on grey felt, lie glass beads as big as an eye. Every one of them is beating. {nose} has been round the base with a stethoscope. There is one for each of us, and each keeps perfect time.',
    also: [
      { when: ['lasting', 'lodger'], text: 'Tavik\'s is the fast one.' },
    ],
    options: [
      {
        id: 'eat',
        label: 'Let everyone pick up their own',
        then: {
          text: 'Nobody has to be told which. The glass is warm, and for the length of one breath every heart in the base beats together. That night people sleep who have not slept for weeks.',
          fx: [
            ['strain', 'all', -1],
            ['if', ['lost', '>=', 1], [['flag', 'hom_beads']]],
            ['later', 'hom_pot', 3],
          ],
        },
      },
      {
        id: 'test',
        label: 'Examine them before anybody touches one',
        check: { skill: 'lore', diff: -1, tags: ['medical'], harm: 'none', price: 'none' },
        on: {
          success: {
            text: 'They are hollow. There is nothing inside, and the nothing keeps time. {lead} runs upstairs to report it, and behind the glass one bead speeds up.',
            fx: [
              ['pay', 'insight', 0.8],
              ['if', ['lost', '>=', 1], [['flag', 'hom_beads']]],
              ['later', 'hom_pot', 3],
            ],
          },
          failure: {
            text: '{lead} falls asleep at the microscope with one in each hand, and wakes ten hours later with no results at all, and no headache.',
            fx: [
              ['strain', 'lead', -1],
              ['if', ['lost', '>=', 1], [['flag', 'hom_beads']]],
              ['later', 'hom_pot', 3],
            ],
          },
        },
      },
      {
        id: 'back',
        label: 'Seal the case and send it back',
        then: {
          text: 'It goes through at noon. Everybody in the chamber puts a hand on their own chest, to make sure, and keeps it there until the water has gone down.',
          fx: [['echo', -3]],
        },
      },
    ],
    ignored: { text: 'It will slide back the way it came, and somebody will know that we left it shut.', fx: [['lose', 'influence', 1]] },
  },
  {
    id: 'hom_pot',
    title: 'The side that faces the gate',
    line: 'The beads have moved, inside a locked case.',
    called: true,
    lasts: 3,
    text: 'For three weeks the beads have lain in their case, in a locked vault, under a camera. This morning all of them are pressed against one side, the side that faces the gate. The camera shows them lying still, then one dark frame, then this. They are beating faster. Somebody expects an answer.',
    also: [
      { when: { all: [['lost', '>=', 1], { not: ['flag', 'hom_beads'] }] }, text: 'One of us has died since they came. That bead is still beating.' },
    ],
    options: [
      {
        id: 'peas',
        label: 'Open the gate at 04:10, and knock',
        then: {
          text: 'You knock on the gate seven times. Seven knocks come back, each at a different pitch. The beads roll to their places. What you have just been given is an address.',
          fx: [['toll', 0.3], ['chords', 1]],
        },
      },
      {
        id: 'photo',
        label: 'Send them a recording of our own hearts',
        then: {
          text: 'A week later the gate plays something back. It is a crowd, a very large one, in a very high hall, trying to beat in time with us, and getting better at it.',
          fx: [['toll', 0.3], ['pay', 'influence', 0.7]],
        },
      },
      {
        id: 'each',
        label: 'Give everyone their own to carry',
        then: {
          text: 'They go into breast pockets and under pillows. Out in the field, people find that they know, without asking on the radio, that the others are alive.',
          fx: [['strain', 'all', -1]],
        },
      },
    ],
    ignored: { text: 'They will stop, all in the same moment, and not start again.', fx: [['lose', 'influence', 1]] },
  },
];
