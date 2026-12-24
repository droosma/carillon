// Season one, First Signal: episodes 1 to 6.
import type { Episode, Fx } from '../../core/types.ts';

// Two small things are remembered besides the big decisions:
//   s1_accident  Suun has published how the gate was really woken (read in The Legate)
//   s1_seal      we took the red seal home from the first world (read in Unscheduled Activation)
// Amerce is only `fooled` when it works: her list then says "disused mine", and the demand is made out for that, at half price.

/** The season is over, and with it whatever we promised the Council. */
const CURTAIN: Fx[] = [['end', 'squeezed'], ['season', 2]];

export const episodes: Episode[] = [
  // ---- 1 -----------------------------------------------------------------------------------------------------
  {
    id: 'low_water',
    title: 'Need to Know',
    season: 1,
    n: 1,
    from: 1,
    by: 2,
    hook: 'The Council is on the line. What do they hear?',
    recap: 'The first team came home from another sun, and eleven governments wanted to know what we had done.',
    place: 'station',
    face: 'griet',
    cast: { ear: ['maud', 'listener', 'any', 'griet'] },
    nodes: {
      start: {
        text: 'The first people to walk under another sun stand behind decontamination glass. The dust from their suits has settled on it in five even bands. {Ear} wipes the glass clean. The bands come back. Haverkamp holds out a red handset. "The Council, Director. All eleven governments. They saw the power draw, and they would like to know what it was."',
        also: [
          { when: ['lost', '>=', 1], text: 'One suit hangs empty. There was nobody to bring home in it.' },
          { when: ['choice', 'clog', 'saved'], text: 'Behind the team, in a sealed case, lies a child\'s wooden shoe.' },
          { when: ['choice', 'clog', 'cut'], text: 'In the lab next door a child\'s wooden shoe lies under a lamp, in two halves.' },
          { when: ['choice', 'clog', 'left'], text: 'The helmet footage is paused on a child\'s wooden shoe, standing upright in alien dust.' },
        ],
        options: [
          {
            id: 'reads',
            label: 'Ask how much they know already',
            then: {
              text: '"That we used more power in nine minutes than in the last nine years," says Haverkamp, one hand over the receiver. "Seven of them want to be reassured. The other four have only asked who else knows."',
              goto: 'decide',
            },
          },
          {
            id: 'would',
            label: 'Ask what she would tell them',
            then: {
              text: '"The truth, and then I would count the leaks," says Haverkamp. "Or a lie, and then I would count the days. I have kept this place alive on both. They cost about the same."',
              goto: 'decide',
            },
          },
        ],
      },
      decide: {
        text: 'Eleven small lights burn on the console, one for each government. Behind the glass somebody from the team has started to laugh and cannot stop. "Whatever you say now, we shall be living in it for years," says Haverkamp. A voice comes on the line, very far away and very awake. "Director? What happened down there?"',
        options: [
          {
            id: 'told',
            label: 'Tell them everything we found',
            then: {
              text: 'Silence, eleven lights wide. Then all of them speak at once. By morning three governments have leaked, and a general wants the gate under his own command. But nobody can say you lied, and two of them have quietly sent you a private number.',
              fx: [['choice', 'neighbours', 'told'], ['mandate', -6], ['gain', 'influence', 2], ['later', 'first_hail', 1]],
              goto: 'night',
            },
          },
          {
            id: 'pump',
            label: 'Report a reactor fault',
            then: {
              text: 'A coolant fault, you say. Contained. One by one the lights go out, relieved. At dawn a transport lands on the plateau with spare parts for something that never broke. Haverkamp signs for them. "Now we have two secrets," she says.',
              fx: [['choice', 'neighbours', 'kept_dark'], ['gain', 'supply', 10], ['later', 'first_hail', 1]],
              goto: 'night',
            },
          },
          {
            id: 'worth',
            label: 'Tell them what it could be worth',
            then: {
              text: 'Metal that nothing can scratch, you say. Energy from nowhere. You leave out the planet, and you say "perhaps" twice. Before sunrise four cargo planes are on the plateau, with a schedule of the results that are expected. The word "perhaps" is not in it.',
              fx: [['choice', 'neighbours', 'kept_dark'], ['gain', 'supply', 20], ['lasting', 'squeezed', 0], ['later', 'first_hail', 1]],
              goto: 'night',
            },
          },
        ],
      },
      night: {
        text: 'At three the base is asleep, and you are alone with the gate. It is dark. The floor of the frame has drained, except for one thin line of water along the sill. While you watch, a drop gathers in the middle of it, trembles, and lets go. It falls upwards, and does not come down.',
        options: [
          {
            id: 'times',
            label: 'Log the time of every drop',
            then: {
              text: 'Forty-one drops by morning. {Ear} puts the times on a graph and goes quiet. "The gaps are getting shorter," says {ear}. "By a hair. Every single one." The curve runs off the edge of the paper, and nobody goes to fetch a longer sheet.',
              fx: [['gain', 'insight', 2]],
            },
          },
          {
            id: 'chair',
            label: 'Keep watch until morning',
            then: {
              text: 'One by one the others come down and sit beside you on the cold rock. Three generations waited here for something to happen, and never saw this. Another drop goes up. When the floodlights come on at six, not one of you has slept, and everybody looks rested.',
              fx: [['strain', 'all', -1]],
            },
          },
        ],
      },
    },
  },

  // ---- 2 -----------------------------------------------------------------------------------------------------
  {
    id: 'footprints',
    title: 'Somebody\'s Shoe',
    season: 1,
    n: 2,
    from: 1,
    by: 1,
    hook: 'Are we the first people to walk here?',
    recap: 'On the first world, under the dust, we found a path, and on it a shoe that came from Earth.',
    place: 'way_home',
    nodes: {
      start: {
        text: 'Four hundred metres from the gate, {victim}\'s boot breaks through the grey dust of {world} and strikes something hard. A path. Hundreds of feet have packed it solid, under a sun no human being was ever supposed to see. It runs straight to the gate. Then {victim} kneels, and turns a lamp on the prints. They all point the other way.',
        options: [
          {
            id: 'sweep',
            label: 'Clear more of the dust',
            then: {
              text: 'Wide prints along the edges. Small ones in the middle, where you would keep the children. Near the back, somebody dragged one leg the whole way. The visor measures the stride and offers a match: human.',
              goto: 'shoe',
            },
          },
          {
            id: 'walk',
            label: 'Follow it without touching it',
            then: {
              text: 'Your lamps slide along the edge. In places it is scuffed, where people kept turning round to look at the gate behind them. As far as the light reaches, not one of them went back.',
              goto: 'shoe',
            },
          },
        ],
      },
      shoe: {
        text: 'It lies on its side in the dust, no longer than {victim}\'s hand. A child\'s shoe, hollowed out of a single piece of wood. The scanner names the wood: willow. Willow grows on one planet that we know of, and you left it this morning. Somebody\'s child walked on from here with one foot bare.',
        options: [
          {
            id: 'cut',
            label: 'Cut it open. We need a date.',
            then: {
              text: 'Nine strokes of the saw, very loud in the helmets. In the lab three people count the growth lines separately, and write down their answers without a word. All three have written the same year. The tree was felled in 1286.',
              fx: [['choice', 'clog', 'cut'], ['gain', 'insight', 12]],
              goto: 'tape',
            },
          },
          {
            id: 'saved',
            label: 'Bring it home untouched',
            then: {
              text: 'It crosses between two suns in a sealed case, in {victim}\'s arms. By evening half the base has found a reason to walk past it. The Council asks for a photograph, and then for another. For once nobody asks what all this is costing.',
              fx: [['choice', 'clog', 'saved'], ['mandate', 3]],
              goto: 'tape',
            },
          },
          {
            id: 'left',
            label: 'Leave it here. Follow the path.',
            then: {
              text: '{Victim} stands it upright, toe pointing the way they went. The path climbs a ridge and ends at a slab of black stone. Seven symbols have been cut in it, by hand. An address. They left it for whoever came looking.',
              fx: [['choice', 'clog', 'left'], ['chords', 1], ['strain', 'all', -1]],
              goto: 'tape',
            },
          },
        ],
      },
      tape: {
        text: 'The gate is as you left it, except for a red seal the size of a coin, pressed on to its lowest blade. It was not there this morning. On the thermal camera it burns white. One line of wet footprints leads out of the gate as far as the seal, and back in again. The prints are still wet.',
        options: [
          {
            id: 'take',
            label: 'Prise it off and take it',
            then: {
              text: 'It lets go with a click. All the way home it stays exactly as warm as a hand. Under magnification the back is covered in script, the same few words four thousand times over, in no language anybody has on file.',
              fx: [['gain', 'insight', 2], ['flag', 's1_seal']],
            },
          },
          {
            id: 'leave',
            label: 'Touch nothing. Radios off. Home, now.',
            then: {
              text: 'Lamps out. You go through one at a time, close together, each with a hand on the pack in front. The last thing {victim} sees before the water is one red spark in the dark, slowly cooling.',
              fx: [['echo', -2]],
            },
          },
        ],
      },
    },
  },

  // ---- 3 -----------------------------------------------------------------------------------------------------
  {
    id: 'notice',
    title: 'Unscheduled Activation',
    season: 1,
    n: 3,
    from: 3,
    by: 3,
    hook: 'Who else knows that we are here?',
    recap: 'The gate opened from the other side, and a boy came through with a demand seven centuries old.',
    place: 'station',
    face: 'docket',
    cast: { ear: ['maud', 'listener', 'any', 'griet'], law: ['odile', 'advocate', 'griet'] },
    nodes: {
      start: {
        face: 'griet',
        text: 'Ten past four in the morning. The gate alarm has been tested every month since 1979, and this is not a test. Water is filling the gate, and every hand in the control room is off the controls. Seven tones, evenly spaced. A pause. Seven tones. {Ear} stands barefoot in the control room, listening. "That is us," says {ear}. "That is our address."',
        options: [
          {
            id: 'lights',
            label: 'Floodlights on. Let them see us.',
            then: {
              text: 'Every lamp in the cavern comes on at once. On the far side of the water a shadow flinches and covers its face. For a long moment it stays where it is. Then it lifts both arms and walks forward.',
              goto: 'courier',
            },
          },
          {
            id: 'wake',
            label: 'Rifles to the chamber. Lights out.',
            then: {
              text: 'Ninety seconds. They take up positions in the dark, some with armour over bare skin, and fourteen safety catches come off. In the middle of the wheel the water begins to bulge.',
              goto: 'courier',
            },
          },
        ],
      },
      courier: {
        text: 'Out climbs a boy of nineteen, soaked and shaking, both hands up. A band of grey ceramic is locked round his neck. In one fist he holds a letter, and the letter is dry. Fourteen rifles follow him down the ramp. "Please don\'t," he says. "I\'m Tavik. I only carry them. I found you by ear. I\'m good at it. The others aren\'t, yet."',
        also: [
          { when: ['flag', 's1_seal'], text: 'Then he sees the red seal in its sample jar, and shuts his eyes. "That\'s mine," he says. "I mark where I\'ve listened."' },
        ],
        options: [
          {
            id: 'others',
            label: 'Ask him who the others are',
            then: {
              text: '"Wardens," says Tavik. "They come forty at a time. They\'re not bad people. They\'re frightened, same as me." He looks at the rifles, and then at the rock overhead, working something out. "Only they bring cutters."',
              goto: 'close',
            },
          },
          {
            id: 'basin',
            label: 'Lower the rifles. Bring him a blanket.',
            then: {
              text: 'He looks at the blanket for some time before he understands that it is for him. When somebody reaches out to dry his neck he jerks away. "Not the collar," he says. "It counts that."',
              goto: 'close',
            },
          },
        ],
      },
      close: {
        text: 'Haverkamp has not taken her eyes off the gate. "Can we shut it down?" "We can stop opening it," says {ear}. "We can\'t stop it being opened." For forty-six years this base has counted on nine hundred metres of rock. Tavik holds out the letter. Somebody has to sign for it, he says, or he can\'t go home.',
        options: [
          {
            id: 'without',
            label: 'Ask what happens if nobody signs',
            then: {
              text: 'The collar answers for him. It glows a dull red, and the tendons stand out in his neck. "It goes on my account," says Tavik, when he can speak again. "There\'s a lot on it already. I was born with some."',
              goto: 'letter',
            },
          },
          {
            id: 'open',
            label: 'Take it, and have it read aloud',
            then: {
              text: 'The sheet is as heavy as slate. Black script crawls across it, hesitates, and rearranges itself into letters you can read. {Law} puts on gloves before touching it.',
              also: [{ when: ['crew', 'odile'], text: '"Oh, this is beautiful," says Odile. "A declaration of war with a line for our signature."' }],
              goto: 'letter',
            },
          },
        ],
      },
      letter: {
        text: '{Law} reads it out, and with every line the chamber gets quieter. "To the occupants. Our records show one gate in use at your position, the property of the Reign. No tribute has been received since December 1287. Acknowledge receipt. The Regnant is in good health."',
        also: [
          { when: ['choice', 'clog', 'cut'], text: 'December 1287. The tree for that shoe was felled the year before.' },
          { when: ['choice', 'clog', 'saved'], text: 'At the back somebody says it aloud: "The shoe."' },
          { when: ['choice', 'clog', 'left'], text: 'You think of a shoe on another planet, pointing the way they went.' },
        ],
        options: [
          {
            id: 'health',
            label: 'Ask what is wrong with the Regnant',
            then: {
              text: '"Nothing," says Tavik. "It says so. They all say so, every letter." He frowns. It is the first time anybody has asked him, and you can see the question going in.',
              goto: 'sign',
            },
          },
          {
            id: 'rent',
            label: 'Ask how much they think we owe',
            then: {
              text: '"That\'s a different office," says Tavik. "They\'re still adding it up." He glances at the armed people, the cables, the lights. "They put more staff on it the day your gate came on."',
              goto: 'sign',
            },
          },
        ],
      },
      sign: {
        text: 'At the foot of the sheet a line glows, waiting for a name. Under it stands one word: subject. "Careful," says {law}. "This is no receipt. Whoever signs as a subject agrees that there is somebody to be subject to." The gate is still open. Tavik holds out a pen, and his hand is not steady.',
        options: [
          {
            id: 'tenant',
            label: 'Sign as subject. Buy us time.',
            then: {
              text: 'The sheet drinks the ink. Your name turns red, then black, and the collar fades back to grey. "They\'ll leave you alone for a bit now," says Tavik from the ramp. "They like it when it\'s settled." Haverkamp writes down the date, and presses hard.',
              fx: [['choice', 'standing', 'tenant'], ['meet', 'escheat'], ['opinion', 'escheat', 8, 'You signed as subject'], ['lasting', 'truce', 8]],
            },
          },
          {
            id: 'keeper',
            label: 'Cross out "subject". Write "keeper".',
            then: {
              text: 'Tavik reads it twice. "Keeper of what?" You look up at the gate. "Nobody\'s ever changed a word before," he says. "I didn\'t know it let you." He carries the letter back into the water at arm\'s length, as if it might go off.',
              fx: [['choice', 'standing', 'keeper'], ['meet', 'escheat'], ['opinion', 'escheat', -3, 'You altered their demand']],
            },
          },
          {
            id: 'unsigned',
            label: 'Refuse. Nobody here is a subject.',
            then: {
              text: 'The collar burns red. Tavik looks at the water, then at you. "Then I want to stay," he says, very fast. "Is there a word for that?" {Law} tells him the word. By noon he has drawn you an address from memory, and named the people who will want to hear about this.',
              fx: [['choice', 'standing', 'unsigned'], ['meet', 'escheat'], ['opinion', 'escheat', -8, 'You refused to sign'], ['opinion', 'quittance', 8, 'You gave the courier asylum'], ['lasting', 'lodger', 0], ['chords', 1]],
            },
          },
        ],
      },
    },
  },

  // ---- 4 -----------------------------------------------------------------------------------------------------
  {
    id: 'citation',
    title: 'Peer Review',
    season: 1,
    n: 4,
    from: 5,
    by: 7,
    when: ['visited', '>=', 2],
    hook: 'What will the record say about humanity?',
    recap: 'Suun of the Colloquy entered humanity in a record nine thousand years long, on our word alone.',
    place: 'station',
    face: 'sum',
    nodes: {
      start: {
        text: 'Eleven small machines come out of the water before their owner does. They spread through the chamber without a sound and stop, each in front of a different face. The one watching {victim} is a hand\'s breadth away. Then the scholar steps through, stooping, taller than the floodlights. "I am Suun, of the Colloquy. You are a gap in our record, with a noise in it. I have come to correct that."',
        also: [
          { when: ['lasting', 'lodger'], text: 'At the back Tavik says he may have mentioned us to somebody.' },
        ],
        options: [
          {
            id: 'tea',
            label: 'Let the relays scan the base',
            then: {
              text: 'They go through walls we had thought were solid. A minute later they are back, having read every screen, every label and the tattoo on {victim}\'s shoulder. "You count in tens," says Suun, with something very like tenderness. "Because of the hands."',
              goto: 'question',
            },
          },
          {
            id: 'matter',
            label: 'Ask why the record matters',
            then: {
              text: '"With us, to be alive is to be connected," says Suun. "Nobody is connected to you. I came through that gate prepared to meet the dead." All eleven relays blink. "I am so glad to have been wrong."',
              goto: 'question',
            },
          },
        ],
      },
      question: {
        text: 'The relays close in until they hang in a circle round you, humming. On the other end of them nine thousand years of minds have stopped what they were doing. "One question," says Suun. "It is for the first line. No species as young as yours has ever opened a gate unaided. Who taught you?" Behind the control room glass Haverkamp shakes her head, by a centimetre.',
        also: [
          { when: ['choice', 'neighbours', 'kept_dark'], text: 'The Council has never thought of asking that.' },
          { when: ['choice', 'clog', 'saved'], text: 'One relay breaks away to hover over the case with the shoe.' },
          { when: ['choice', 'standing', 'keeper'], text: 'They have already entered you as "Keeper, self-declared".' },
        ],
        options: [
          {
            id: 'accident',
            label: 'Nobody. It was an accident.',
            then: {
              text: 'You play them the recording: the hum of the gate, slowed down, by a physicist with a week to go and nothing to lose. The relays stop dead in the air. Suun asks to hear it again. Within days nine worlds know how humanity woke the Lattice, and so does an embarrassed Council.',
              fx: [['choice', 'remainder', 'true_story'], ['meet', 'colloquy'], ['opinion', 'colloquy', 10, 'You gave a true account'], ['mandate', -3], ['flag', 's1_accident']],
              goto: 'proof',
            },
          },
          {
            id: 'village',
            label: 'People who vanished from Earth in 1287',
            then: {
              text: 'One relay goes dark for a minute, and comes back brighter. "There are such people," says Suun slowly. "They transmit one message every year. It was never answered, so it was classified as background noise." On your star map a point of light appears where there was nothing.',
              fx: [['choice', 'remainder', 'true_story'], ['meet', 'colloquy'], ['opinion', 'colloquy', 6, 'You named your source'], ['locate', 'wake']],
              goto: 'proof',
            },
          },
          {
            id: 'study',
            label: 'Seventy years of careful science',
            then: {
              text: 'It sounds magnificent. {Victim} studies the floor. Suun bows, and leaves you a gift between equals: a sliver of glass with more physics in it than Earth has done in a century. They will not hear of taking your results now. Somebody will come and read them, in time.',
              fx: [['choice', 'remainder', 'tall_story'], ['meet', 'colloquy'], ['opinion', 'colloquy', 4, 'Seventy years of careful science'], ['gain', 'insight', 20]],
              goto: 'proof',
            },
          },
        ],
      },
      proof: {
        text: 'Suun reads you the entry before it goes out. One line, for nine thousand years of readers, and it is generous. "It carries my name," they say, "so I shall have to carry it." They turn to the gate, and stop. Ten relays are circling them. Eleven came through. The last one hangs behind {victim}, lens wide open, listening to {victim.them} breathe.',
        options: [
          {
            id: 'wrong',
            label: 'Ask what happens if a line is false',
            then: {
              text: '"It is cut out," says Suun, "and so is whoever wrote it." For one heartbeat every relay hangs still, the way people do when somebody names a disease. "It is quite painless, I am told. Nobody has ever been able to ask."',
              fx: [['gain', 'insight', 2]],
            },
          },
          {
            id: 'carry',
            label: 'Hold out a hand to the relay',
            then: {
              text: 'It lands on your palm, cold and almost weightless, and for one second you can hear them: millions of voices, all in the middle of a sentence. Then Suun lifts it off with both hands, and the cavern is very quiet.',
              fx: [['opinion', 'colloquy', 2, 'You returned a stray relay']],
            },
          },
        ],
      },
    },
  },

  // ---- 5 -----------------------------------------------------------------------------------------------------
  {
    id: 'felt',
    title: 'Signal Discipline',
    season: 1,
    n: 5,
    from: 7,
    by: 9,
    when: ['res', 'echo', '>', 20],
    hook: 'How far away can they hear us?',
    recap: 'Three Stillwrights heard us from forty light years off. They brought dampers, and two words.',
    place: 'station',
    face: 'stillwright',
    cast: { ear: ['maud', 'listener', 'any', 'griet'] },
    nodes: {
      start: {
        text: 'You wake because the sound has stopped. The machinery is running, you can feel it in the floor, and you cannot hear it. You cannot hear your own boots on the steel. In the gate chamber stand three soft grey shapes, each as big as a cargo pod. {Ear} drops a wrench, to be sure. It hits the deck, bounces twice, and makes no sound at all.',
        options: [
          {
            id: 'morning',
            label: 'Speak to them',
            then: {
              text: 'Your mouth moves, and the words die on your lips, as if the air had closed round them. All three lean towards you, slowly, and stay there. They heard you. It dawns on you that they have been hearing you for weeks.',
              goto: 'bells',
            },
          },
          {
            id: 'feel',
            label: 'Put a hand on the nearest one',
            then: {
              text: 'The surface is warm. It gives, and goes on giving, until you are in up to the elbow. Deep inside, something beats once. You count to forty before it beats again.',
              goto: 'bells',
            },
          },
        ],
      },
      bells: {
        text: 'The largest lowers a stack of grey panels to the floor and turns to the gate. For a long time it only gathers itself. Then a voice arrives in your ribs, without troubling your ears. "The gates," it says. You wait for the rest. A quarter of an hour goes by. One of the others leans against it, as you would with somebody who has carried a great weight.',
        options: [
          {
            id: 'which',
            label: 'Point at the gate. What about it?',
            then: {
              text: 'The three of them turn to one another, and the air thickens until your eardrums ache. No answer comes that you can hear. Then the smallest begins to unroll something across the floor.',
              goto: 'strip',
            },
          },
          {
            id: 'wait',
            label: 'Wait for the rest of the sentence',
            then: {
              text: 'An hour. You hold back a cough, though it would make no sound. Your own pulse becomes the loudest thing in the world. When you look down there is something on the floor in front of you.',
              goto: 'strip',
            },
          },
        ],
      },
      strip: {
        text: 'A ribbon of grey film, with a spike of light on it for every time we have opened the gate. They have felt each one, forty light years away. The panels are dampers: they would hide us. In return the largest lays a limb across the film, just past the last spike. No louder than this. Beyond it are five blank widths. For that long, says {ear}.',
        also: [
          { when: ['res', 'echo', '>=', 35], text: 'Towards the end the spikes run together into one white bar.' },
          { when: ['choice', 'standing', 'unsigned'], text: 'One spike is red. Tavik points at it, and then at himself.' },
        ],
        options: [
          {
            id: 'word',
            label: 'Promise: no louder than this, for that long',
            then: {
              text: 'You lay your hand beside the great grey limb. They hang the panels themselves, without a tool. When they have gone you can hear a pencil roll across a desk three rooms away. On the long-range screens our trace sinks like a lamp being turned down.',
              fx: [['choice', 'quiet', 'promised'], ['meet', 'stillwright'], ['opinion', 'stillwright', 15, 'You gave your word'], ['lasting', 'promise', 5], ['echo', -12]],
              goto: 'rest',
            },
          },
          {
            id: 'buy',
            label: 'Buy the dampers. Promise nothing.',
            cost: { supply: 14 },
            then: {
              text: 'They study the crates of fuel and rations for a long time. Perhaps they have never been paid before. They take the crates, one by one, with great care, and leave half the panels. The film stays on the floor, with its five widths still blank.',
              fx: [['choice', 'quiet', 'no_promise'], ['meet', 'stillwright'], ['echo', -6]],
              goto: 'rest',
            },
          },
          {
            id: 'sorry',
            label: 'Refuse. We have only just started.',
            then: {
              text: 'They pick up the panels. As they go the sound comes back all at once, and it turns out that you had been shouting. At the water the smallest stops, and adds one more spike to the film. Behind it the gate is charging again, faster than it ever has.',
              fx: [['choice', 'quiet', 'no_promise'], ['meet', 'stillwright'], ['opinion', 'stillwright', -12, 'You would not be quiet'], ['lasting', 'long_day', 1]],
              goto: 'rest',
            },
          },
        ],
      },
      rest: {
        text: 'For a week nobody can leave it alone. The gates are what? Watching. Broken. Armed. Alive. It all goes up on the glass wall of the control room, under the two words, until somebody wipes off the last guess because it was costing people their sleep. {Ear} has not written anything. {Ear} has been playing back the floor sensors.',
        options: [
          {
            id: 'ask',
            label: 'Ask {ear} what the sensors picked up',
            then: {
              text: '"They didn\'t stop," says {ear}, and turns up the gain. Under the noise of the base something is still moving, enormous and slow. "That was no pause. That is one sentence, and we have heard the beginning of it."',
              fx: [['gain', 'insight', 3]],
            },
          },
          {
            id: 'wipe',
            label: 'Clear the wall. Everybody back to work.',
            then: {
              text: 'The guesses go. Whoever holds the cloth has the sense to leave the first two words. In a day or so people stop looking up at them, which is not the same as forgetting, but it lets them sleep.',
              fx: [['strain', 'all', -1]],
            },
          },
        ],
      },
    },
  },

  // ---- 6 -----------------------------------------------------------------------------------------------------
  // The end of the season, and a conversation. It is not marked `finale`: the director never deals those by itself.
  {
    id: 'assessment',
    title: 'The Legate',
    season: 1,
    n: 6,
    from: 11,
    by: 13,
    when: ['res', 'echo', '>', 45],
    hook: 'What will they take, once they have seen it?',
    recap: 'Legate Amerce came alone to inspect the Earth, and read us the first line on our own gate.',
    place: 'station',
    face: 'amerce',
    nodes: {
      start: {
        text: 'The gate opens at nine exactly, to the second. Out of the water walks a woman in grey, alone, unarmed and perfectly dry. Nobody has ever come through dry. "Good morning," she says to fourteen rifles. "Legate Amerce. I am here to inspect this planet before it is taken. Shall we begin with whatever you are proudest of?"',
        also: [
          { when: ['choice', 'standing', 'tenant'], text: 'She thanks you for your signature. Most people\'s are illegible, she says. The hand shakes so.' },
          { when: ['choice', 'standing', 'keeper'], text: '"You will be the keeper," she adds, and looks at you a moment longer than she needs to.' },
          { when: ['choice', 'standing', 'unsigned'], text: '"You look well, Tavik," she adds, without turning her head. Tavik has stopped breathing.' },
        ],
        options: [
          {
            id: 'coat',
            label: 'Show her round the base yourself',
            then: {
              text: 'She asks how thick the rock is, and who sleeps badly. She asks Haverkamp how anybody keeps a reactor alive for thirty years on half a budget. In thirty years the Council has never asked that. Haverkamp answers for an hour, and only afterwards goes white.',
              goto: 'lunch',
            },
          },
          {
            id: 'list',
            label: 'Ask to see her list',
            then: {
              text: 'A slate of black glass with nothing on it but the word "Earth". "I like this part of the morning," says Amerce. "Nothing is anybody\'s yet." By noon it holds the reactor, the telescopes and the Moon. She has admired each of them aloud, and meant it.',
              goto: 'lunch',
            },
          },
        ],
      },
      lunch: {
        text: 'In the mess she eats what everybody eats, and tells you about a moon whose people heard that she was coming. Nine million of them put out every light and sat in the dark, holding their breath. She waited. On the fourth day somebody laughed. "So I wrote down one child, laughing," says Amerce. "It was all I had found." Nobody asks her what happened next.',
        also: [
          { when: ['choice', 'remainder', 'tall_story'], text: '"Seventy years of careful science," she says to {victim}. "In a base that is forty-six years old. I did enjoy that."' },
          { when: ['lost', '>=', 1], text: 'She has noticed which chair everybody walks round. She does not enter it.' },
        ],
        options: [
          {
            id: 'long',
            label: 'Ask how long she has done this',
            then: {
              text: '"Thirty-one years. A hundred and nine worlds." Above her high collar, almost out of sight, runs a second one, of grey ceramic. "In my first year I used to ask what it was all for," says Amerce. She folds her napkin into four, and then into eight.',
              goto: 'door',
            },
          },
          {
            id: 'missing',
            label: 'Ask what happens to things she misses',
            then: {
              text: '"Then we cannot take them," says Amerce, "and you can never claim them. What I have not seen was never yours. The law is quite exact." She puts down her fork. "People hear the first half and stop listening. I do try to say it slowly."',
              goto: 'door',
            },
          },
        ],
      },
      door: {
        text: 'One corridor is left. Behind the last door are the star maps, everything we have carried home, and the names of those who went to fetch it. What she sees can be taken. What you hide you can never claim. Amerce stops, folds her hands, and studies the ceiling. "I imagine the lighting sometimes fails down here," she says. "Do take your time."',
        options: [
          {
            id: 'everything',
            label: 'Open the door. Show her everything.',
            then: {
              text: 'It takes until midnight. She lifts each object as if its owner were watching, and asks {victim} how {victim.their} name is spelled. The Council receives a copy. Eleven governments wake up to find out what they are worth, and to whom.',
              fx: [['choice', 'amerce', 'respected'], ['opinion', 'escheat', 10, 'You showed us everything'], ['mandate', -6]],
              goto: 'stand',
            },
          },
          {
            id: 'pumps',
            label: 'Kill the power. Show her a dead mine.',
            check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'strain' },
            on: {
              success: {
                text: '{lead} has nine minutes, two fuses and a great deal of black sheeting. Amerce walks past dead screens and ore carts from 1978. "Disused mine, one," she writes. Then she lays her palm on a cable that ought to be cold, looks at {lead}, and writes nothing else.',
                fx: [['choice', 'amerce', 'fooled']],
                goto: 'stand',
              },
              failure: {
                text: 'It goes well until a sheet starts to beep. Behind it stands {lead}, with an armful of star maps and a suit alarm that will not switch off. "That was a good one," says Amerce. "I do have to report that you tried." The report goes out through the gate at full power.',
                fx: [['choice', 'amerce', 'respected'], ['echo', 8], ['opinion', 'escheat', -10, 'You hid things from the Legate']],
                goto: 'stand',
              },
            },
          },
          {
            id: 'who',
            label: 'Ask when she last saw the Regnant',
            check: { skill: 'accord', diff: 0, tags: ['talk', 'law'], harm: 'strain' },
            on: {
              success: {
                text: '"One does not see him," says Amerce. "He signs." {lead} asks who has seen him, then. Amerce opens her mouth to say. The silence goes on for a long time. At her throat grey ceramic flickers red, and she puts a hand over it, and puts the slate away.',
                fx: [['choice', 'amerce', 'shaken'], ['gain', 'influence', 2], ['opinion', 'escheat', -4, 'You asked who has seen the Regnant']],
                goto: 'stand',
              },
              failure: {
                text: '"One does not see him," says Amerce. "And who commands you?" {lead} begins with eleven governments, and is still explaining when she starts to take notes. "Eleven," she says, "and they do not agree. Thank you. That is most helpful." The Council receives a copy.',
                fx: [['choice', 'amerce', 'respected'], ['mandate', -6]],
                goto: 'stand',
              },
            },
          },
        ],
      },
      stand: {
        text: 'She is nearly at the gate when she stops. In the control room somebody has left the recording running: the hum of the gate, slowed down, the sound that woke it. Amerce stands with one glove on. "I have passed through four hundred gates," she says. "They all make that noise. I have never known anybody listen to it."',
        also: [
          { when: ['flag', 's1_accident'], text: 'She has read Suun\'s account of it. She had taken it for an insult.' },
        ],
        options: [
          {
            id: 'tell',
            label: 'Tell her how it woke the gate',
            then: {
              text: '"By accident," Amerce repeats. She asks to hear it from the beginning. She ought to be writing this down. You notice that she is not, and she notices you noticing. Then she walks to the gate, faster than she has walked all day.',
              goto: 'line',
            },
          },
          {
            id: 'wait',
            label: 'Say nothing. Let it play.',
            then: {
              text: 'It runs to the end, and begins again. On the lowest note Amerce turns her head towards the foot of the gate, as if somebody down there had spoken. She takes off the other glove.',
              goto: 'line',
            },
          },
        ],
      },
      line: {
        text: 'She kneels on the wet steel and runs her thumb along the foot of our gate, where you have only ever seen scratches. "This one still has its inscription," she says. "They were burned off. On every gate there is, they were burned off." Her thumb goes back to the beginning, and before she can stop herself she reads aloud: "I carry whoever answers."',
        options: [
          {
            id: 'next',
            label: 'Ask her to read the second line',
            then: {
              text: 'Her thumb is already on it. "No," says Amerce. It is the first thing today that she has not softened. The collar at her throat is glowing. She walks into the gate without a goodbye, and this time the water soaks her to the skin.',
              fx: [['gain', 'insight', 3]],
              goto: 'gone',
            },
          },
          {
            id: 'up',
            label: 'Offer her a hand up',
            then: {
              text: 'She weighs almost nothing, and for a moment she does not let go. "Cover that," she says, very quietly. "Before somebody sends me back for it." Then she puts on both gloves, and is a Legate again, and is gone.',
              fx: [['gain', 'influence', 1]],
              goto: 'gone',
            },
          },
        ],
      },
      gone: {
        face: 'ineluct',
        text: 'An hour later Haverkamp finds a stranger sitting in the dark under the reactor stairs, one finger on a rivet. They came through behind the Legate this morning, past nine cameras and fourteen rifles, unseen. "Three hundred and eighty-eight," they are saying, much too fast. "Three hundred and eighty-nine. Ineluct. Census. I am to stay until I have finished counting you."',
        options: [
          {
            id: 'chair',
            label: 'Post a guard on them',
            then: {
              text: '"One guard," says Ineluct, and writes it down. The pen shakes, then steadies. Some time later they look up at him. "You have not slept," they say. "There is no column for that. There ought to be."',
              fx: CURTAIN,
            },
          },
          {
            id: 'finish',
            label: 'Ask what happens when they finish',
            then: {
              text: '"Then the demand will be exact," says Ineluct. They look up: nine hundred metres of rock, nine doors, all those lights. Their finger moves to the next rivet, and rests there. "I can count slowly," they say.',
              fx: CURTAIN,
            },
          },
        ],
      },
    },
  },
];
