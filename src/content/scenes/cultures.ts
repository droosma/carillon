// The eight small cultures: meeting them, and doing the one thing they need.
import type { Encounter, Fx } from '../../core/types.ts';

// Seven of them have three scenes each: first contact, the thing they need, and a return as friends.
//   cul_<id>_...   the first contact sets <id>_hello the moment it opens, however it goes
// Haven is met in episode 8, so its two scenes come after that.
// Two small things are remembered besides:
//   cul_scar_kept     the Palimpsest still carries the landing          read when you come back
//   cul_let_in        Reign soldiers found shelter with the Luminary   read when you come back

/** The service settles it, whether or not first contact went well: two steps is a friend. */
const FRIENDS: Fx = ['friend', 'here', 2];

export const encounters: Encounter[] = [
  // ---- the Luminary ------------------------------------------------------------------------------------------
  // Light is a person's opinion, and so it is the person. Whatever carries the light is only the carrier.
  {
    id: 'cul_moths_division',
    title: 'What carries the light',
    minor: 'moths',
    once: true,
    when: { not: ['flag', 'moths_hello'] },
    begin: [['flag', 'moths_hello']],
    face: 'moths',
    tags: ['talk', 'law'],
    text: 'Three hundred winged bodies, each twice your height, hang in the dark above you with colours running along their wings. They split into two spirals, turning opposite ways round {victim}\'s helmet lamp. The translator finds one sentence. "Motion: that the light is the visitor, and be freed from what carries it."',
    also: [{ when: ['role', 'advocate'], text: 'Your envoy points out that nobody has asked what carries it.' }],
    options: [
      {
        id: 'which_way',
        label: 'Work out which spiral means no',
        check: { skill: 'lore', diff: 0, tags: ['law', 'talk'] },
        on: {
          success: {
            text: 'The spiral that dims as it turns is against. {lead} dims a lamp and walks it into the stream. Three hundred wings falter. A light that votes to keep its carrier must be fond of it.',
            fx: [['friend', 'here', 1], ['pay', 'influence', 0.8]],
          },
          failure: { text: 'That spiral means at once. Something strong and very careful takes hold of {lead}\'s helmet, and begins to look for the seam.' },
        },
      },
      {
        id: 'ledge',
        label: 'Leave a lamp high up, and return dark',
        check: { skill: 'scout', diff: -1, tags: ['climb'] },
        on: {
          success: {
            text: '{lead} fixes a lamp twenty metres up a glowing trunk and climbs down in darkness. The lamp does nothing. The dark thing moves, chooses, looks up. Both spirals come apart in a storm of new colours.',
            fx: [['friend', 'here', 1], ['pay', 'influence', 1]],
          },
          failure: { text: 'The trunk\'s skin tears. The lamp stays where it is, and {lead} does not. The whole House watches the lamp, to see how it will manage alone.' },
        },
      },
      {
        id: 'still',
        label: 'Stand still, and let them count',
        then: {
          text: 'Carried. They lift the lamp away, helmet and all, and {victim} breathes spores with empty hands. Then somebody sees {victim.their} eyes following the light. It comes back faster than it went.',
          fx: [['friend', 'here', 1], ['pay', 'influence', 0.4], ['strain', 'victim', 1], ['strain', 'other', 1]],
        },
      },
    ],
  },
  {
    id: 'cul_moths_lamp',
    title: 'Nine days in the air',
    minor: 'moths',
    when: { all: [['flag', 'moths_hello'], { not: ['friend', 'moths'] }] },
    face: 'moths',
    tags: ['climb', 'law'],
    nodes: {
      start: {
        text: 'Four hundred of them are circling in a shaft half a kilometre deep, and have been for nine days. The fixed light they vote around has failed. Without it the count cannot end, and nobody may land before it does. One drops past you with her wings gone dark. They need a light up there that holds still.',
        options: [
          {
            id: 'climb',
            label: 'Climb the shaft and mount a new light',
            check: { skill: 'scout', diff: -1, tags: ['climb'] },
            on: {
              success: { text: '{lead} climbs through the beat of eight hundred wings and bolts a lamp where the old one stood. All the way down the shaft the spiral tightens, and finds its centre.', goto: 'tie' },
              failure: { text: 'Halfway up, the downdraught of the whole House takes {lead} off the wall. The spiral opens to let the falling body through. The rope stops it two metres above the floor.' },
            },
          },
          {
            id: 'trunk',
            label: 'Kill every lamp, and look for the old light',
            check: { skill: 'lore', diff: 1, tags: ['hazard'] },
            on: {
              success: { text: 'In full darkness {lead} finds it on the ultraviolet scope. It never failed. It has aged out of the colours they can see. One filter in the beam, and four hundred heads turn.', goto: 'tie' },
              failure: { text: 'The spores like the dark. {lead} reports one light, then nine, then a long conversation with the ninth. The team carries {lead.them} out by the straps.' },
            },
          },
          {
            id: 'pole',
            label: 'Burn your own reserves as the light',
            then: {
              text: 'Every power cell you carry feeds one lamp, held overhead in relays by people whose suits are going cold. Your arms shake. The light does not.',
              fx: [['toll', 0.6], ['strain', 'all', 1]],
              goto: 'tie',
            },
          },
        ],
      },
      tie: {
        text: 'The count stops at two hundred each way. A tie goes to whoever holds the light. Motion: forty Reign soldiers have crashed in the forest, and something is hunting them. Swing the light, and they can follow it here. Then the Reign will know where the House sits. Four hundred faces turn to you.',
        options: [
          {
            id: 'aye',
            label: 'Swing the light: guide them in',
            then: {
              text: 'Thirty-one of them reach the foot of the shaft, look up, and lower their rifles. Nobody had told them that this existed. All four hundred come down to see to the wounded, the noes included.',
              fx: [FRIENDS, ['deed', 'mercy'], ['pay', 'influence', 0.7], ['flag', 'cul_let_in']],
            },
          },
          {
            id: 'no',
            label: 'Keep it still: hide the House',
            then: {
              text: 'Carried. Then each of the two hundred who lost flies down to one who won, and folds a wing over them. They stay like that until the voices on the open channel have stopped.',
              fx: [FRIENDS, ['pay', 'influence', 1.1]],
            },
          },
          {
            id: 'stump',
            label: 'Ask for an hour to lead them elsewhere',
            check: { skill: 'scout', diff: 0, tags: ['beast'], harm: 'strain' },
            on: {
              success: {
                text: '{lead} finds the forty and walks them out of the forest by a dark way, with the hunter a hundred metres behind. They never see the House. It withdraws the motion, and lands as one.',
                fx: [FRIENDS, ['deed', 'mercy'], ['pay', 'influence', 1.3]],
              },
              failure: {
                text: '{lead} finds the forty, and so does the thing that hunts them. There is only one light to run for. The House enters that as your answer, and opens the lower doors.',
                fx: [FRIENDS, ['flag', 'cul_let_in']],
              },
            },
          },
        ],
      },
    },
    variants: [
      {
        text: 'It is snowing in the shaft. {victim} catches a flake, and it is a scale off a wing. Half a kilometre of voters is spiralling overhead, and has not landed in nine days: the fixed light at the top has gone, and a count without a centre never closes. They ask for a light. It has to hold still.',
      },
    ],
  },
  {
    id: 'cul_moths_against',
    title: 'A seat in the House',
    minor: 'moths',
    once: true,
    when: ['friend', 'moths'],
    face: 'moths',
    tags: ['talk', 'law'],
    text: 'High in the shaft, among four hundred moving lights, hangs one that is new. It is yours: a seat in the House. It will be counted in every vote, including those you are not here for. So they have to ask, before they set it burning. How should you vote when you are away?',
    also: [
      { when: ['flag', 'cul_let_in'], text: 'At the foot of the shaft a few of the soldiers you guided in are still here. They have learned to vote with torches.' },
      { when: ['choice', 'overdue', 'told'], text: 'Since you sent them the Custodians\' log, they shut their own gate down one night in two. That vote was close.' },
    ],
    options: [
      {
        id: 'against',
        label: 'Against. Somebody always should be.',
        then: {
          text: 'Your light goes a deep, stubborn red. From today no motion passes without an argument, and nobody who loses here loses alone. They break off a splinter of it, for you to carry.',
          fx: [['kit', 'moth_lamp'], ['pay', 'influence', 0.7]],
        },
      },
      {
        id: 'carry',
        label: 'Fly a vote with them, and show them',
        check: { skill: 'scout', diff: 0, tags: ['talk'], harm: 'strain' },
        on: {
          success: {
            text: 'A harness, two bearers, and a dive through four hundred wings. {lead} leans when it feels right. Above, the light studies how {lead} makes up a mind, and learns to do it that way.',
            fx: [['kit', 'moth_lamp'], ['pay', 'influence', 1.1]],
          },
          failure: {
            text: '{lead} spends the vote with both eyes shut. The light records a long hesitation, and keeps it. There are members, they say, who would do well to learn that.',
            fx: [['kit', 'moth_lamp'], ['pay', 'influence', 0.3]],
          },
        },
      },
      {
        id: 'case',
        label: 'Argue that nobody absent should vote',
        check: { skill: 'lore', diff: 0, tags: ['law', 'talk'], harm: 'strain' },
        on: {
          success: {
            text: 'There is an empire, says {lead}, that is run by somebody who is never in the room. It takes an hour. Then they put your light out, by four votes, and give you a splinter that still burns.',
            fx: [['kit', 'moth_lamp'], ['pay', 'influence', 1.1], ['deed', 'honesty']],
          },
          failure: {
            text: '{lead} is so fair to both sides that the House breaks into five spirals, which has never happened. They hand over a splinter of the light to make it stop.',
            fx: [['kit', 'moth_lamp']],
          },
        },
      },
    ],
  },

  // ---- the Palimpsest ----------------------------------------------------------------------------------------
  // It answers a touch by repeating it with one thing changed. The change is the question. It cannot forget, and for
  // it remembering is feeling.
  {
    id: 'cul_moss_boots',
    title: 'One stud too many',
    minor: 'moss',
    once: true,
    when: { not: ['flag', 'moss_hello'] },
    begin: [['flag', 'moss_hello']],
    face: 'moss',
    tags: ['hazard', 'ruin'],
    text: 'Below the ice lies a black plain, seamless, alive to the horizon. {victim} sets down one boot. The ground closes over the print, and ten metres ahead the same print rises, exact to the scratch across the heel. Only this one has six studs. {victim}\'s boot has five.',
    also: [{ when: ['done', 'footprints'], text: 'Far out, very small, stands the print of a child in one wooden shoe.' }],
    options: [
      {
        id: 'ice',
        label: 'Answer with bare hands, at forty below',
        check: { skill: 'force', diff: 0, tags: ['hazard'] },
        on: {
          success: {
            text: '{lead} presses both palms down and holds them there. The ground returns them with six fingers, then with four, then with five, and stops. It was asking. That was the answer.',
            fx: [['friend', 'here', 1], ['pay', 'insight', 0.9]],
          },
          failure: { text: 'The cold comes up through {lead}\'s palms like a current. The ground takes the shape of both hands, and is slow to give back the originals.' },
        },
      },
      {
        id: 'canvas',
        label: 'Machine a sixth stud, and step again',
        check: { skill: 'craft', diff: 0, tags: ['hazard', 'ruin'] },
        on: {
          success: {
            text: '{lead} fits the stud and treads. The print comes back with seven. A ripple runs to the horizon and returns. Nobody has ever answered it in its own language before.',
            fx: [['friend', 'here', 1], ['pay', 'insight', 0.9]],
          },
          failure: { text: 'The stud goes in crooked. The plain sends the print back crooked, and then a thousand crooked prints, hard as iron, rising under everybody\'s feet.' },
        },
      },
      {
        id: 'button',
        label: 'Give it something it has never touched',
        then: {
          text: 'A power cell sinks without a mark. Then a second one rises beside {victim}, grown, black, still wet. It works. The plain keeps the first, and waits for what you will say next.',
          fx: [['friend', 'here', 1], ['toll', 0.3]],
        },
      },
    ],
  },
  {
    id: 'cul_moss_hand',
    title: 'The landing',
    minor: 'moss',
    when: { all: [['flag', 'moss_hello'], { not: ['friend', 'moss'] }] },
    face: 'moss',
    tags: ['hazard', 'ruin'],
    nodes: {
      start: {
        text: 'The plain has opened a hollow in the shape of {victim}\'s hand, to the last crease. {victim} has not touched it today. Walk away, and another opens in front of you. The cold in it would stop a drill. The scanner finds a pulse down there, a little fast. It is {victim}\'s.',
        options: [
          {
            id: 'hold',
            label: 'Give it a hand, and do not pull away',
            check: { skill: 'force', diff: 0, tags: ['hazard'] },
            on: {
              success: { text: 'Nineteen minutes. {lead} loses the fingers first, and then the border between hand and ground. When it lets go, the whole plain is awake. It wanted somebody steady for what comes next.', goto: 'boots' },
              failure: { text: 'After six minutes {lead} can no longer tell which of the two is shaking. It takes the whole team to pull {lead.them} loose. The hollow stays open, waiting.' },
            },
          },
          {
            id: 'sock',
            label: 'Heat a glove, and wire a pulse through it',
            check: { skill: 'craft', diff: 0, tags: ['medical', 'hazard'] },
            on: {
              success: { text: 'A glove, a heating coil, and {lead}\'s heartbeat sent down a wire. The plain explores every joint. It knows perfectly well what this is. It accepts the thought.', goto: 'boots' },
              failure: { text: 'The coil runs hot. The flinch travels to the horizon and comes back as a wave a metre high, with {lead} on top of it.' },
            },
          },
          {
            id: 'turns',
            label: 'Go in relays until it has had enough',
            then: {
              text: 'Fourteen hours, and every heater you brought. It never seems to mind whose hand it is. Towards the end it begins to warm the hollow by itself.',
              fx: [['toll', 0.8], ['strain', 'all', 1]],
              goto: 'boots',
            },
          },
        ],
      },
      boots: {
        text: 'Prints rise across a square kilometre: hundreds of people standing close together, then running. Over them all lies one shape, the belly of a Reign landing ship, hull number and all. It is three centuries old, and the edges are still hot. The Palimpsest cannot forget, and for it remembering is feeling. It lifts those edges towards you.',
        options: [
          {
            id: 'keep',
            label: 'Cut the marks deeper: it is the only witness',
            then: {
              text: 'You work along the hull until the number could be read from orbit. The plain shakes the whole time. It lets you finish.',
              fx: [FRIENDS, ['pay', 'insight', 1], ['flag', 'cul_scar_kept']],
            },
          },
          {
            id: 'smooth',
            label: 'Help it forget',
            then: {
              text: 'With heat and the flat of your hands you close the wound, metre by metre. Under the last of it the ground goes slack. That night it holds each of you at exactly body temperature.',
              fx: [FRIENDS, ['deed', 'mercy'], ['pay', 'insight', 0.4], ['strain', 'all', -1]],
            },
          },
          {
            id: 'draw',
            label: 'Scan every mark, then help it forget',
            check: { skill: 'craft', diff: 0, tags: ['ruin', 'law'], harm: 'strain' },
            on: {
              success: {
                text: 'A day and a night of scans: every heel, the hull number, who was holding whose hand. Then {lead} closes it. From now on you will do the remembering.',
                fx: [FRIENDS, ['deed', 'scholarship'], ['pay', 'insight', 1.3]],
              },
              failure: {
                text: 'It goes over {lead}\'s scan and finds one child missing. It will not let go of anything until the copy is true. By dark it has decided to carry all of them itself.',
                fx: [FRIENDS, ['pay', 'insight', 0.3], ['flag', 'cul_scar_kept']],
              },
            },
          },
        ],
      },
    },
    variants: [
      {
        text: 'Overnight the plain has taken a mould of {victim}\'s left hand, though nobody put one down. It lies open in the black ground, colder than the ice above, with a pulse going in it. On the scanner the pulse quickens whenever {victim} comes closer. So does {victim}\'s. It wants the real one.',
      },
    ],
  },
  {
    id: 'cul_moss_visitor',
    title: 'Where you never walked',
    minor: 'moss',
    once: true,
    when: ['friend', 'moss'],
    face: 'moss',
    tags: ['hazard', 'talk'],
    text: 'Your own footprints lead away from the gate, fresh, across the black plain. None of you has been that way. Behind them run seven other sets, some of them barefoot. The Palimpsest has been walking your shape ahead of somebody, for days, and they have followed it to a crack in the ice. There is heat in there.',
    also: [{ when: ['flag', 'cul_scar_kept'], text: 'The trail swings wide round the landing, and hurries.' }],
    options: [
      {
        id: 'bread',
        label: 'Leave heaters and rations where the trail ends',
        then: {
          text: 'You do not call out. From the ridge you look back once. A new line of your prints is walking to the crack, with nobody in it. It stops beside the crates.',
          fx: [['toll', 0.3], ['deed', 'mercy'], ['pay', 'influence', 1]],
        },
      },
      {
        id: 'knock',
        label: 'Follow yourselves to the end, and call',
        check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'strain' },
        on: {
          success: {
            text: 'Seven people with cut collars. They were lost for nine days behind your footprints, and they want to know why you never once turned round. {lead} sits down in the ice and tells them.',
            fx: [['pay', 'influence', 1.4], ['deed', 'mercy']],
          },
          failure: { text: 'Behind the ice a safety catch clicks. {lead} explains to a wall who you are, for most of an hour. Then the heat goes out, and there is nobody there to explain to.' },
        },
      },
      {
        id: 'again',
        label: 'Ask the ground who they are, by hand',
        check: { skill: 'force', diff: 0, tags: ['hazard'], harm: 'light' },
        on: {
          success: {
            text: 'They are not the first it has led. {lead} holds the cold for an hour, and it gives up a letter from somebody before them, centuries old. The page is gone. The words are still growing.',
            fx: [['relic', 'pressed_letter'], ['pay', 'insight', 0.7]],
          },
          failure: { text: 'The cold is up to {lead}\'s elbow before the answer is finished. What comes through is half a name, and a number from a collar.', fx: [['pay', 'insight', 0.3]] },
        },
      },
    ],
  },

  // ---- the Breathkeepers -------------------------------------------------------------------------------------
  // Air is made by pushing the wheel, so to breathe is to belong and to owe. You cannot give your hour away. What
  // you have earned with it you may give to anybody.
  {
    id: 'cul_salt_broom',
    title: 'The empty place at the wheel',
    minor: 'saltmothers',
    once: true,
    when: { not: ['flag', 'saltmothers_hello'] },
    begin: [['flag', 'saltmothers_hello']],
    face: 'saltmothers',
    tags: ['talk', 'hazard'],
    text: 'Outside there is no air. Inside, eight hundred people are turning a wheel sixty metres across, and it makes every breath on this planet. They do not stop for you. But they look at the tanks on {victim}\'s back the way you would look at a weapon, and then at one gap at the rim, where nobody is pushing.',
    also: [{ when: { any: [['choice', 'runaways', 'moved_on'], ['choice', 'runaways', 'sheltered']] }, text: 'Two places from the gap leans a woman with the scar of a collar round her neck. She nods at it, hard.' }],
    options: [
      {
        id: 'sweep',
        label: 'Take the empty place, and push',
        check: { skill: 'craft', diff: 0, tags: ['talk'] },
        on: {
          success: {
            text: 'Eleven centuries have worn a limp into the wheel, one short beat in every nine. {lead} feels for it, finds it, and leans. At the hub a needle climbs by the width of a hair.',
            fx: [['friend', 'here', 1], ['pay', 'supply', 1.1]],
          },
          failure: { text: '{lead} pushes in perfect time. The wheel does not keep perfect time. On the ninth beat the bar comes round early, with eight hundred people behind it.' },
        },
      },
      {
        id: 'whose',
        label: 'Take off a mask, and ask to breathe',
        check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'light' },
        on: {
          success: {
            text: 'It tastes of hot metal and other people. "Now you owe us," says the shift leader, and all along the rim they smile. {lead} takes a moment to understand that this is the word for welcome.',
            fx: [['friend', 'here', 1], ['pay', 'influence', 0.8]],
          },
          failure: { text: '{lead} asks what a breath costs. Nobody has ever put it that way. Round the whole hall people close their mouths, to make up for what the question used.' },
        },
      },
      {
        id: 'noon',
        label: 'Wait outside until your own air runs low',
        then: {
          text: 'Fourteen hours on the open plain, with the gauges falling. When the last of you is on reserve the lock opens. They had wondered whether you would ever need anybody.',
          fx: [['friend', 'here', 1], ['pay', 'supply', 0.35], ['strain', 'all', 1]],
        },
      },
    ],
  },
  {
    id: 'cul_salt_turn',
    title: 'The second hour',
    minor: 'saltmothers',
    when: { all: [['flag', 'saltmothers_hello'], { not: ['friend', 'saltmothers'] }] },
    face: 'saltmothers',
    tags: ['hazard', 'talk'],
    nodes: {
      start: {
        text: 'You have been given an hour at the wheel: the second of the ninth night. Until you have pushed, you live in the low gallery, on air that others have finished with. This is the ninth day. Lips are blue. {victim} is laughing at a wall. Your own tanks hang behind glass, full, not even locked.',
        options: [
          {
            id: 'talk',
            label: 'Sit among them, and breathe as they do',
            check: { skill: 'accord', diff: 0, tags: ['talk', 'hazard'], harm: 'normal' },
            on: {
              success: { text: 'The whole gallery breathes together, slow and shallow, one long wave from wall to wall. {lead} finds the edge of it and brings the team in. By evening everybody\'s lips are the right colour.', goto: 'hour' },
              failure: { text: '{lead} gasps straight across the rhythm, and cannot stop. Two strangers give up their own hour to carry {lead.them} to better air. Yours goes by at the wheel with nobody in it.' },
            },
          },
          {
            id: 'dew',
            label: 'Build a scrubber out of suit parts',
            check: { skill: 'craft', diff: 0, tags: ['hazard'] },
            on: {
              success: { text: 'A fan, two cartridges and half a suit: one honest breath in four. An engineer comes down to look at it. She takes out a single screw, turns it round, and makes it two.', goto: 'hour' },
              failure: { text: 'There is salt in the cartridge, and what {lead} breathes for an hour is not quite air. When the second hour is called, nobody from Earth can stand up.' },
            },
          },
          {
            id: 'buy',
            label: 'Buy air that somebody has already earned',
            then: {
              text: 'A man sells you his bunk by the vent for nearly everything you carry. It is more than he has ever owned. Then he goes below to sit in your place, and will not look at you.',
              fx: [['toll', 0.8], ['deed', 'trade'], ['strain', 'victim', 1]],
              goto: 'hour',
            },
          },
        ],
      },
      hour: {
        text: 'The bar is in your hands. Beside you stands a Reign warden, shot down here a year ago. His collar burns him if he works for anyone but the Regnant. He has never pushed. He lives below on used air, and his lungs are failing. He looks at your hour. Nobody here may give one away: they told you twice.',
        options: [
          {
            id: 'give',
            label: 'Step aside, and let him push',
            then: {
              text: 'He pushes for an hour with the collar burning into his neck, and sleeps upstairs that night. They have no word for what you did, so nobody mentions it. Your tanks come back filled past the red line.',
              fx: [['deed', 'mercy'], ['pay', 'influence', 1], ['pay', 'supply', 0.7]],
            },
          },
          {
            id: 'take',
            label: 'Take your whole hour, as you were told',
            then: {
              text: 'Sixty minutes, with his breathing beside you. Then forty people get up and fill his flask out of their own, as they do every night. An hour cannot be given. What it earns can.',
              fx: [FRIENDS, ['pay', 'supply', 0.6]],
            },
          },
          {
            id: 'then_what',
            label: 'Push, and ask how he could be counted',
            check: { skill: 'accord', diff: 0, tags: ['talk', 'law'], harm: 'strain' },
            on: {
              success: {
                text: '"Whoever moves the wheel," says the shift leader. So {lead} takes the bar, and the warden pushes {lead}. The collar thinks about it, and stays grey. On the board, a name goes up.',
                fx: [FRIENDS, ['deed', 'mercy'], ['pay', 'influence', 1]],
              },
              failure: {
                text: 'The shift leader recites the law from its first line, and is still reciting when the hour is over. {lead} is counted. The warden goes back down. She looks after him for a long time.',
                fx: [FRIENDS],
              },
            },
          },
        ],
      },
    },
    variants: [
      {
        text: '{other} has counted the breaths you have left in the low gallery, and then wished not to have started. Nine days on used air. Tonight, in the second hour, you push the wheel, and after that you may breathe like anybody else. The engine beats through the floor. Your own full tanks hang behind glass, unlocked.',
      },
    ],
  },
  {
    id: 'cul_salt_jars',
    title: 'Four minutes',
    minor: 'saltmothers',
    once: true,
    when: ['friend', 'saltmothers'],
    face: 'saltmothers',
    tags: ['hazard', 'talk'],
    text: 'The main bearing is failing. To change it they have to stop the wheel for four minutes, and it has not stopped in eleven centuries. Nobody alive knows what this hall is like without the sound. There are three jobs that no Breathkeeper can bring themselves to do. They have sent for friends.',
    options: [
      {
        id: 'home',
        label: 'Go in under the wheel and change it',
        check: { skill: 'craft', diff: -1, tags: ['hazard'], harm: 'normal' },
        on: {
          success: {
            text: 'Three minutes fifty. {lead} drives the last pin home by touch, and six thousand tonnes begin to move above {lead.their} head. They open a store for you that has been sealed since the first shift.',
            fx: [['pay', 'supply', 1.5]],
          },
          failure: { text: 'The old bearing comes out in pieces, one of them fast. Somebody else has to push the new one in past {lead}. There are nine seconds left.', fx: [['pay', 'supply', 0.4]] },
        },
      },
      {
        id: 'plum',
        label: 'Pull the brake: be the one who stops it',
        then: {
          text: 'You pull. The sound dies, and eight hundred people look at you. For four minutes not one of them says what you have done. Then it turns. An old man thanks you for being somebody else.',
          fx: [['pay', 'influence', 0.9]],
        },
      },
      {
        id: 'party',
        label: 'Stand in the dark hall and keep them calm',
        check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'strain' },
        on: {
          success: {
            text: '{lead} counts for them, aloud: in, and out. By the third minute eight hundred people are breathing to a stranger\'s voice. When the wheel starts, nobody notices for a whole breath.',
            fx: [['pay', 'influence', 1.4]],
          },
          failure: { text: 'In the second minute somebody screams that it will never start, and the hall runs for the locks. It starts. Afterwards they find it hard to look at one another, or at {lead}.', fx: [['pay', 'influence', 0.4]] },
        },
      },
    ],
  },

  // ---- the Anvil ---------------------------------------------------------------------------------------------
  // They see by echo, and hear what a thing is made of. A flaw you admit to is strength they can count on.
  {
    id: 'cul_anvil_cup',
    title: 'Something that is not there',
    minor: 'anvil',
    once: true,
    when: { not: ['flag', 'anvil_hello'] },
    begin: [['flag', 'anvil_hello']],
    face: 'anvil',
    tags: ['talk', 'tech'],
    text: 'The hammers stop. Out of the dark come clicks, quick and dry, and seven huge smiths turn faces without eyes in your direction. The clicks run over the walls, the crane, the crates at your feet. Your suits swallow them. As far as the Anvil can tell, a piece of nothing has just walked in and is breathing.',
    also: [{ when: ['done', 'assessment'], text: 'By the door hangs a Reign seal, filed down until it says nothing at all.' }],
    options: [
      {
        id: 'tool',
        label: 'Hang metal on your suits, to be seen',
        check: { skill: 'craft', diff: 0, tags: ['tech', 'talk'], harm: 'light' },
        on: {
          success: {
            text: 'Tools, buckles, spare plate, all placed to answer in the shape of a person. {lead} steps forward, ringing. Seven heads follow. A hand like a door stops a centimetre from {lead.their} face. "There," says the oldest.',
            fx: [['friend', 'here', 1], ['pay', 'influence', 0.8]],
          },
          failure: { text: 'By ear, what {lead} has built is four metres tall, has six legs, and has its mouth open. The hammers come up.' },
        },
      },
      {
        id: 'bang',
        label: 'Strike their anvil once, with everything',
        check: { skill: 'force', diff: 0, tags: ['talk'], harm: 'light' },
        on: {
          success: {
            text: 'The note fills the hall and comes back with everything in it, you included. For one second they have you from all sides at once, down to the bones. "Again," says the oldest.',
            fx: [['friend', 'here', 1], ['pay', 'supply', 1]],
          },
          failure: { text: 'The anvil is gate alloy. It returns the whole blow up both of {lead}\'s arms, and tells seven strangers precisely how frightened the person holding the hammer is.' },
        },
      },
      {
        id: 'nervous',
        label: 'Open a helmet, and let them listen',
        then: {
          text: '{victim} stands bareheaded while seven of them bend down to a heart going at a hundred and thirty. "It is afraid," says the oldest, "and it stayed." They press a warm offcut into {victim.their} hand.',
          fx: [['friend', 'here', 1], ['deed', 'honesty'], ['pay', 'supply', 0.2], ['strain', 'victim', 1]],
        },
      },
    ],
  },
  {
    id: 'cul_anvil_spoon',
    title: 'A link in the bridge',
    minor: 'anvil',
    when: { all: [['flag', 'anvil_hello'], { not: ['friend', 'anvil'] }] },
    face: 'anvil',
    tags: ['tech'],
    nodes: {
      start: {
        text: 'The bridge over the casting pit hangs from twelve thousand links, and no two were made by the same hands. Everyone they trust has one in it. They give you a bar of gate alloy, a hammer and a cold anvil. Your link goes in the middle. The whole night shift will be walking on it.',
        options: [
          {
            id: 'alone',
            label: 'One of you makes it, start to finish',
            check: { skill: 'craft', diff: 0, tags: ['tech'] },
            on: {
              success: { text: 'Cold alloy only moves if you hit it where it was already thinking of going. It takes {lead} eight hours to hear that, and one to make the link.', goto: 'crack' },
              failure: { text: 'The alloy bends, considers, and springs straight. The hammer goes past {lead}\'s ear on its way across the hall. They leave the gap in the bridge open.' },
            },
          },
          {
            id: 'together',
            label: 'Strike it in turn, all of you',
            check: { skill: 'force', diff: 0, tags: ['tech'] },
            on: {
              success: { text: '{lead} leads and the rest fall in behind, blow after blow, until the bar gives up and curves. Around you the forge has gone quiet. They are listening to how you do it.', goto: 'crack' },
              failure: { text: 'Somebody loses the count. The next blow lands on the end of the bar, and the other end lands on {lead}.' },
            },
          },
          {
            id: 'guided',
            label: 'Let a smith\'s hands do the work',
            then: {
              text: 'Hands like warm stone close over yours, and in a minute there is a perfect link. He knows who made it. So does everybody in the hall. They pay you for your trouble, in alloy.',
              fx: [['pay', 'bellmetal', 0.9]],
            },
          },
        ],
      },
      crack: {
        text: 'It goes from hand to hand. Each of them clicks at it once, and each time the same tiny flaw answers: a crack inside the curve, too fine to see. Nobody mentions it. The oldest walks out along the bridge and holds your link over the gap, with two hundred metres of dark below. "Is it finished?" she asks.',
        options: [
          {
            id: 'yes',
            label: 'Show her the crack, and offer it anyway',
            then: {
              text: 'You put her finger on it, and tell her when it went. "Then we know where to listen," she says, and hangs it. Every link here has a flaw somebody owned up to. That is why it holds.',
              fx: [FRIENDS, ['deed', 'honesty'], ['pay', 'influence', 0.4]],
            },
          },
          {
            id: 'again',
            label: 'Say no, and take it back to the anvil',
            check: { skill: 'craft', diff: 0, tags: ['tech'] },
            on: {
              success: {
                text: 'Ten more hours. The crack closes, and the link comes out uglier and answers clean. That night the whole shift walks out over the pit, stops in the middle, and jumps.',
                fx: [FRIENDS, ['pay', 'bellmetal', 1.7]],
              },
              failure: {
                text: 'The crack runs, and {lead} is holding two hooks. The oldest clicks at one, then at the other. "You stopped," she says, "one blow late." They let you keep the metal.',
                fx: [['pay', 'bellmetal', 0.4]],
              },
            },
          },
        ],
      },
    },
    variants: [
      {
        text: 'There is a gap in the middle of the bridge, one link wide. Below it are two hundred metres of dark, and at the bottom something is still molten. The Anvil hang their lives on this chain, and each link was made by somebody they trust. They hold out a hammer. The next one is yours.',
      },
    ],
  },
  {
    id: 'cul_anvil_hinge',
    title: 'Exactly the right red',
    minor: 'anvil',
    once: true,
    when: ['friend', 'anvil'],
    face: 'anvil',
    tags: ['tech', 'talk'],
    text: 'A young smith lays a Reign collar in your hands. She forged it herself, and it counts nothing. Tonight she will wear it into a labour camp, to show sixteen people how theirs come open. She needs your eyes for one thing: the light on it. Is it right? It is. It is exactly the right red.',
    options: [
      {
        id: 'nothing',
        label: 'Tell her the truth: it is perfect',
        then: {
          text: 'The hammers stop. The oldest takes the young one\'s face between her hands and clicks at it once, slowly, to keep it. The metal she leaves on her bench is for you.',
          fx: [['deed', 'honesty'], ['pay', 'influence', 0.55], ['pay', 'bellmetal', 0.4]],
        },
      },
      {
        id: 'terrible',
        label: 'Tell her the red is wrong',
        then: {
          text: 'She believes you. Why would she not? She will need a year to start again, and in the camp sixteen people go on waiting. The oldest puts alloy in your hand without a word. She heard it.',
          fx: [['deed', 'deceit'], ['pay', 'bellmetal', 0.95]],
        },
      },
      {
        id: 'look',
        label: 'Go over it until you find a fault',
        check: { skill: 'craft', diff: 1, tags: ['tech'], harm: 'strain' },
        on: {
          success: {
            text: 'Two hours under a lens. The light is right, and the hinge is too good: no Reign workshop ever cut one so clean. She laughs out loud, takes a file, and makes it worse.',
            fx: [['pay', 'bellmetal', 1.4]],
          },
          failure: {
            text: '{lead} spends two hours looking for a reason to keep her here. Everybody in the hall can hear that there is none. She is already fastening it round her neck.',
            fx: [['pay', 'bellmetal', 0.5]],
          },
        },
      },
    ],
  },

  // ---- the Last Garrison -------------------------------------------------------------------------------------
  // She knows perfectly well that the war is over. If posts ended whenever a sentry thought so, no wall would ever
  // have held.
  {
    id: 'cul_garrison_halt',
    title: 'All stations report',
    minor: 'garrison',
    once: true,
    when: { not: ['flag', 'garrison_hello'] },
    begin: [['flag', 'garrison_hello']],
    face: 'garrison',
    tags: ['talk', 'hazard'],
    text: 'Forty gun turrets swing round and find you. Forty voices report ready, one after another, along a kilometre of fortress wall. {victim} hears it first: it is the same voice every time, recorded at different ages. The last one is live, and very old. "Identify," it says. The barrels hum.',
    options: [
      {
        id: 'honest',
        label: 'Say that you know she is alone',
        check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'light' },
        on: {
          success: {
            text: '"So do I," she says. One by one the turrets go back to sleep, in order of seniority. "The last people who worked it out tried to use it. You told me. Come in out of the lightning."',
            fx: [['friend', 'here', 1], ['deed', 'honesty'], ['pay', 'influence', 0.8]],
          },
          failure: { text: '"Then you also know how much time I have had to practise," she says. A line of rock turns to vapour, one metre in front of {lead}.' },
        },
      },
      {
        id: 'stand',
        label: 'Cross the open ground with empty hands',
        check: { skill: 'force', diff: -1, tags: ['hazard'] },
        on: {
          success: {
            text: 'Lightning climbs out of the rock on both sides of {lead}, and forty barrels follow every step. At the foot of the wall a small door opens. "I have always wondered," she says, "whether I would fire."',
            fx: [['friend', 'here', 1], ['pay', 'influence', 1]],
          },
          failure: { text: 'The guns hold. The lightning does not take her orders. It is looking for the tallest thing on the mesa, and there is {lead}.' },
        },
      },
      {
        id: 'roster',
        label: 'Find the blind spot, and get inside',
        check: { skill: 'scout', diff: -1, tags: ['stealth'] },
        on: {
          success: {
            text: 'Forty turrets are wired to one seat, and {lead} is standing behind it. "Strake," says the woman in it, without turning round. "Sergeant. Once, I would have had you at the second stair."',
            fx: [['friend', 'here', 1], ['pay', 'insight', 0.9]],
          },
          failure: { text: 'The blind spot is real. She has known about it for a hundred and ninety years, and she is standing in it, with a rifle.' },
        },
      },
    ],
  },
  {
    id: 'cul_garrison_words',
    title: 'Every six hours',
    minor: 'garrison',
    when: { all: [['flag', 'garrison_hello'], { not: ['friend', 'garrison'] }] },
    face: 'garrison',
    tags: ['law', 'hazard'],
    nodes: {
      start: {
        text: 'Every six hours Strake lays her palm on a steel plate. If she is late, the fortress will conclude that it has fallen, and fire on everything within two hundred kilometres. Your gate is within forty. Only the stand-down order releases it, in the right words, from somebody else. She may not tell you what they are.',
        options: [
          {
            id: 'orders',
            label: 'Recover the words from the burned order book',
            check: { skill: 'lore', diff: 1, tags: ['ruin', 'law'], harm: 'normal' },
            on: {
              success: { text: 'Fire took the command post a century ago. Under infrared {lead} lifts the order off the ash, line by line. One gap is left, the length of a name. It is hers.', goto: 'wall' },
              failure: { text: 'The ash keeps its shape until {lead} breathes. The fortress notices a stranger bent over its orders, and closes the blast door without checking what is in it.' },
            },
          },
          {
            id: 'drill',
            label: 'Enlist, and let her train you',
            check: { skill: 'force', diff: -1, tags: ['hazard'] },
            on: {
              success: { text: 'Recruits have to shout the order at the end of every lap, in armour, along the top of the wall. By dawn {lead} could say it unconscious, and very nearly does.', goto: 'wall' },
              failure: { text: 'The training course was built for soldiers half as tall again, and nobody has disarmed it. {lead} gets as far as the third wall.' },
            },
          },
          {
            id: 'watch',
            label: 'Share her watches until she slips',
            then: {
              text: 'Three days and nights, on your own fuel. In the last hour she falls asleep on her feet beside you, and says the whole order, word for word, to somebody who is not there.',
              fx: [['toll', 0.7], ['strain', 'all', 1]],
              goto: 'wall',
            },
          },
        ],
      },
      wall: {
        text: 'You say the words. Behind the walls a kilometre of machinery stops to listen. "Confirmed," says the fortress, in the voice of an officer long dead. "State who holds this post." Strake has her pack on one shoulder. It has been ready for a century. She looks at the plate, and then at you. Ninety seconds.',
        options: [
          {
            id: 'close',
            label: 'Say that nobody does: the war is over',
            check: { skill: 'accord', diff: 0, tags: ['law', 'talk'], harm: 'strain' },
            on: {
              success: {
                text: '"On whose authority?" it asks. "Everybody who lives in range," says {lead}. Forty guns sink on their mounts. Strake salutes the wall, and then keeps her hand up a while longer, against the light.',
                also: [{ when: ['choice', 'standing', 'keeper'], text: '"Logged," it adds. "Relieved by: the keeper of a gate." It has a code for that.' }],
                fx: [FRIENDS, ['pay', 'influence', 1.3]],
              },
              failure: { text: '"Authority not recognised." {lead} explains the Council, the peace, the two centuries. It listens to all of it. With four seconds left Strake puts her pack down, and her hand on the plate.' },
            },
          },
          {
            id: 'noon',
            label: 'Say that you do, and hold it',
            then: {
              text: 'It tests its new command for a night and a day: false alarms, true ones, an hour with the lights out. One of you is always at the plate. Then you give your first order, which is rest.',
              fx: [FRIENDS, ['strain', 'all', 1]],
            },
          },
          {
            id: 'coat',
            label: 'Build it a palm that never tires',
            check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'light' },
            on: {
              success: {
                text: 'Gel, a heater, a pump for the pulse. {lead} sets it on the plate, and nobody breathes. It holds. Forty guns will go on trusting it for as long as the pump runs. Strake leaves you the stores.',
                fx: [FRIENDS, ['pay', 'supply', 1.2]],
              },
              failure: { text: 'It knows her pulse better than you do. For nine seconds it is deceived. Then forty barrels turn inward, and Strake crosses the room faster than anybody her age should.' },
            },
          },
          {
            id: 'order',
            label: 'Give it the sealed order you found',
            show: ['relic', 'relief_order'],
            then: {
              text: 'It is dated a hundred and ninety years ago. The fortress reads it once and goes dark, deck by deck. Strake reads it twice, down to the courier\'s name. "So he did set out," she says.',
              fx: [FRIENDS, ['pay', 'influence', 1.4]],
            },
          },
        ],
      },
    },
    variants: [
      {
        text: 'An alarm sounds in the fortress, and Strake is out of her bunk before it is loud. Palm on the plate, count of three, silence. She has not slept longer than six hours in a hundred and ninety years. If she did, forty guns would fire on everything in range. One order ends it. She may not say it herself.',
      },
    ],
  },
  {
    id: 'cul_garrison_leave',
    title: 'Thirty-nine beacons',
    minor: 'garrison',
    once: true,
    when: ['friend', 'garrison'],
    face: 'garrison',
    tags: ['hazard', 'climb'],
    text: 'With its guns asleep, the fortress can hear again. Strake has come back to play you what it picked up: thirty-nine helmet beacons, deep in the storm below the mesa. Her company went down there to find out why no orders came. That was a hundred and ninety years ago. Thirty-eight of them lie still. One is moving.',
    options: [
      {
        id: 'boards',
        label: 'Go down for the thirty-eight',
        check: { skill: 'force', diff: -1, tags: ['hazard'] },
        on: {
          success: {
            text: 'Twenty descents, on a cable, through lightning. {lead} brings up the helmets and Strake sets them along the wall, facing out. Then she turns them round, one by one, to face home.',
            fx: [['pay', 'influence', 1.3]],
          },
          failure: { text: 'Twice the storm swings {lead} into the cliff. One helmet comes up. Strake reads the name inside it, and says that this one would have been worth it by himself.', fx: [['pay', 'influence', 0.3]] },
        },
      },
      {
        id: 'fires',
        label: 'Light the whole wall, so they can see it',
        then: {
          text: 'You empty your reserve cells into the searchlights, and the mesa stands white above the storm. Strake stays at the rail all night. Towards morning the one that is moving changes direction.',
          fx: [['toll', 0.3], ['pay', 'influence', 0.8]],
        },
      },
      {
        id: 'stair',
        label: 'Climb down after the one that moves',
        check: { skill: 'scout', diff: -1, tags: ['climb'] },
        on: {
          success: {
            text: 'The helmet is caught in the hide of something vast that has circled in the storm ever since. At the far end of its circle, {lead} sees a gate that is on none of your charts.',
            fx: [['chords', 1], ['pay', 'insight', 0.7]],
          },
          failure: { text: 'The ladder ends before the storm does. {lead} hangs from the last rung until the beacon passes underneath, close enough to read, too fast to reach.' },
        },
      },
    ],
  },

  // ---- the Stormherds ----------------------------------------------------------------------------------------
  // Everybody carries the charge of the sky they walked under. You make it equal before you touch, or you both burn.
  {
    id: 'cul_shepherds_dinner',
    title: 'Thirty paces',
    minor: 'shepherds',
    once: true,
    when: { not: ['flag', 'shepherds_hello'] },
    begin: [['flag', 'shepherds_hello']],
    face: 'shepherds',
    tags: ['beast', 'talk'],
    text: 'A leviathan slides over the rim of the mesa, four hundred metres of it, trailing roots of lightning. Nine riders drop from its flank and stop exactly thirty paces away. One of them throws you the end of a copper line, and holds up the other. Every hair on {victim}\'s body is standing. So is every hair on hers.',
    also: [{ when: ['season', '==', 3], text: 'Behind them the sky is crowded. This year all the herds have turned back early from the rim.' }],
    options: [
      {
        id: 'ask',
        label: 'Ask what the line is for',
        check: { skill: 'accord', diff: 0, tags: ['talk', 'beast'], harm: 'light' },
        on: {
          success: {
            text: '"You are full of another sky," she says. "I am full of this one. Whoever touches first, burns." She and {lead} let both skies run out into the rock, slowly. Then she takes off her glove.',
            fx: [['friend', 'here', 1], ['pay', 'influence', 0.8]],
          },
          failure: { text: '{lead} steps closer, to hear the answer. Twenty-nine paces. The air between them goes white.' },
        },
      },
      {
        id: 'smell',
        label: 'Walk under the animal, and let it feed',
        check: { skill: 'force', diff: -1, tags: ['beast'] },
        on: {
          success: {
            text: 'A root of blue fire comes down over {lead}, tastes the charge of another world, and drinks it to the last spark. Nine riders have forgotten to look calm. "It has never done that," says one.',
            fx: [['friend', 'here', 1], ['pay', 'supply', 1]],
          },
          failure: { text: 'It feeds. It is thorough about it. {lead} lands twenty metres further on, with smoking boots, and it follows to see whether there is any more.' },
        },
      },
      {
        id: 'rain',
        label: 'Let {victim} pick up the line',
        then: {
          text: 'The copper jumps in {victim}\'s fist and every lamp on the mesa flares. Then two people from two worlds stand there, level, unable to open their hands. She starts laughing first.',
          fx: [['friend', 'here', 1], ['strain', 'victim', 1]],
        },
      },
    ],
  },
  {
    id: 'cul_shepherds_watch',
    title: 'The waking mind',
    minor: 'shepherds',
    when: { all: [['flag', 'shepherds_hello'], { not: ['friend', 'shepherds'] }] },
    face: 'shepherds',
    tags: ['beast', 'hazard'],
    nodes: {
      start: {
        text: 'The herd steers by waking minds. It feels them as you would feel heat, and never drifts far from one. So for twenty generations some rider has always been awake. Tonight all nine want to sleep at once. {victim} is given a whistle, in case. Overhead six leviathans turn, slowly, and begin to attend to you.',
        options: [
          {
            id: 'edge',
            label: 'Spread out along the rim, and draw them',
            check: { skill: 'scout', diff: 0, tags: ['beast', 'hazard'] },
            on: {
              success: { text: 'Something the size of a street slides off towards the open sky. {lead} runs the rim beneath it, thinking as loudly as a person can. High up, a head as big as a house comes round.', goto: 'storm' },
              failure: { text: 'The largest finds {lead} so interesting that it comes down to look, and brings its charge along. Nine riders are on their feet before {lead} is.' },
            },
          },
          {
            id: 'gap',
            label: 'Stand under the herd, and stay angry',
            check: { skill: 'force', diff: 0, tags: ['beast'] },
            on: {
              success: { text: 'Anger carries furthest. {lead} stands under the herd all night and thinks about one thing that was never put right. By moonset six leviathans are lying round {lead.them} like hills.', goto: 'storm' },
              failure: { text: 'Anger carries. The bull comes down to see who has done this to {lead}, with its weather all round it. Somebody blows the whistle.' },
            },
          },
          {
            id: 'fires',
            label: 'Burn every flare, and let nobody sit down',
            then: {
              text: 'Flares, stimulants, arguments. Somebody starts on the prime numbers. By three in the morning the herd hangs so low that you can feel it wait for the next one.',
              fx: [['toll', 0.8], ['strain', 'all', 1]],
              goto: 'storm',
            },
          },
        ],
      },
      storm: {
        text: 'Before dawn a front climbs over the rim, black, veined with blue: the richest feeding in a year. The herd wakes as one animal. Between it and the storm lie nine sleepers in a row, roped to the rock. The whistle is in {victim}\'s hand. Four hours. No two of them have ever dreamed at the same time.',
        options: [
          {
            id: 'whistle',
            label: 'Blow the whistle, and wake them',
            then: {
              text: 'In forty seconds all nine are up and aloft, and the herd swings clear. "Four hours," says the eldest. She makes you show her the clock. "All of us?"',
              fx: [['pay', 'supply', 1.4]],
            },
          },
          {
            id: 'turn',
            label: 'Climb the lead animal, and turn it',
            check: { skill: 'force', diff: 0, tags: ['beast'], harm: 'heavy' },
            on: {
              success: {
                text: '{lead} goes up its flank on a grapple, through the lightning, and stands on the ridge above one eye until it turns. The other five follow. Far below nine people sleep on, until noon.',
                fx: [FRIENDS, ['pay', 'supply', 1.3]],
              },
              failure: { text: 'It does not notice {lead} at all, and then it does. The discharge throws all nine sleepers off the rock, and the herd passes a metre above them. Nobody is asleep any more.' },
            },
          },
          {
            id: 'carry',
            label: 'Cut the sleepers loose and carry them clear',
            check: { skill: 'scout', diff: 0, tags: ['stealth', 'beast'] },
            on: {
              success: {
                text: 'Nine knots, four minutes. {lead} lays the last one behind the ridge as the rock where he slept goes up in blue fire. He turns over, and says a word that the eighth is just saying too.',
                fx: [FRIENDS, ['pay', 'influence', 0.9]],
              },
              failure: { text: 'The fifth opens her eyes on a stranger, a knife and a thunderhead, and screams. It saves everybody, {lead} included. It is also the end of the night.' },
            },
          },
        ],
      },
    },
    variants: [
      {
        text: '"Do not think of nothing," says the eldest rider. "They will leave." Six leviathans hang over the camp, held there by one waking mind. For twenty generations it has been a rider\'s. Tonight it is to be yours, so that nine people can sleep at once. She gives {victim} a whistle. She is gone before it stops swinging.',
      },
    ],
  },
  {
    id: 'cul_shepherds_calf',
    title: 'It drinks light',
    minor: 'shepherds',
    once: true,
    when: ['friend', 'shepherds'],
    face: 'shepherds',
    tags: ['beast', 'climb'],
    text: 'The riders named a young leviathan after your base. It is sixty metres long now. It has wrapped itself round the gate, and is drinking the lines of light out of the wheel. The herd leaves on tonight\'s storm and cannot wait for it. Neither can you: that is your way home, and it is going dim.',
    options: [
      {
        id: 'push',
        label: 'Haul it off by the roots',
        check: { skill: 'force', diff: 0, tags: ['beast'] },
        on: {
          success: {
            text: 'Cables, a winch, and {lead} in front with both arms round a root of living fire. It lets go with a crack that lights the mesa, and leaves half a tonne of charged hide behind.',
            fx: [['pay', 'supply', 1.5]],
          },
          failure: { text: 'It believes that {lead} wants to play. It has only ever played with things of its own size.' },
        },
      },
      {
        id: 'kettle',
        label: 'Lure it away with a live power cell',
        check: { skill: 'scout', diff: -1, tags: ['beast', 'climb'] },
        on: {
          success: {
            text: '{lead} walks ahead of it along the ridge with a cell on a pole, until the herd takes it back. On the last height it sounds seven notes at the dark, and an unknown gate answers.',
            fx: [['chords', 1], ['pay', 'supply', 0.8]],
          },
          failure: { text: 'It takes the cell. It takes the pole. {lead} lets go of the pole a little later than would have been wise.' },
        },
      },
      {
        id: 'sit',
        label: 'Sit with it until it has had enough',
        then: {
          text: 'You lie against its side while the gate goes nearly black. It hums as it drinks: seven notes, over and over, and they are not your gate\'s. It has fed on another one. You write them down.',
          fx: [['chords', 1], ['pay', 'supply', 0.4], ['strain', 'all', 1]],
        },
      },
    ],
  },

  // ---- the Handfast ------------------------------------------------------------------------------------------
  // They are deaf, as we have five fingers. It is not what these scenes are about. Talk is hands, light and place:
  // full hands are a closed mouth, and where you stand is part of what you say.
  {
    id: 'cul_handfast_bridge',
    title: 'Your hands are full',
    minor: 'handfast',
    once: true,
    when: { not: ['flag', 'handfast_hello'] },
    begin: [['flag', 'handfast_hello']],
    face: 'handfast',
    tags: ['talk'],
    text: 'A single rib, two kilometres long, bridges the drop. Three hundred climbers are on it, hauling, passing, talking with their hands, while signals of light run ahead of them through the bone. They see you, and all of it stops. They are looking at your hands. Lamps, scanners, rifles. You have arrived with your mouths shut.',
    options: [
      {
        id: 'through',
        label: 'Put it all down, and climb across bare-handed',
        check: { skill: 'force', diff: 0, tags: ['talk'], harm: 'light' },
        on: {
          success: {
            text: 'Halfway over, the light in the bone begins to keep pace with {lead}. At the far end a woman takes both of {lead.their} hands, turns them palm up, and shows them to the rest. "This one talks."',
            fx: [['friend', 'here', 1], ['pay', 'influence', 1.2]],
          },
          failure: { text: '{lead} reaches for a row of lit studs, and it is somebody\'s sentence. Forty people lose their place in it. A large hand comes down and moves {lead} to a colder hold, further out.' },
        },
      },
      {
        id: 'copy',
        label: 'Work out how they pass, and do that',
        check: { skill: 'lore', diff: 0, tags: ['talk'], harm: 'light' },
        on: {
          success: {
            text: 'A touch at the elbow, and it means "behind you, going left". {lead} has it by the third climber. The fourth answers without looking round, and the whole bridge starts to move again, with you in it.',
            fx: [['friend', 'here', 1], ['pay', 'insight', 0.8]],
          },
          failure: { text: '{lead} touches the wrong side of the wrong elbow, and has told a man with half a tonne on his back to let go. He does. The load misses the team by a metre.' },
        },
      },
      {
        id: 'wait',
        label: 'Sling everything, show your palms, and wait',
        then: {
          text: 'An hour in the wind with empty hands held out. Then a rigger swings down to {victim}, inspects all ten fingers, and asks something that needs no translator. "What took you so long?"',
          fx: [['friend', 'here', 1], ['pay', 'influence', 0.3], ['strain', 'victim', 1]],
        },
      },
    ],
  },
  {
    id: 'cul_handfast_hello',
    title: 'Where you stand',
    minor: 'handfast',
    when: { all: [['flag', 'handfast_hello'], { not: ['friend', 'handfast'] }] },
    face: 'handfast',
    tags: ['talk'],
    nodes: {
      start: {
        text: 'They have examined your translator and switched it off. It speaks for you, they say, and they would rather you did. Strangers are heard on the Wall: two hundred metres of lit bone, where your position is half your grammar. An engineer called Two Anchors will teach you hello. It is a long sentence, and it starts at the bottom.',
        options: [
          {
            id: 'practise',
            label: 'Learn it on the ground until it is right',
            check: { skill: 'lore', diff: 1, tags: ['talk'], harm: 'light' },
            on: {
              success: { text: 'By dusk {lead} has stopped translating and begun to look. Who, to whom, how certain: it all goes into one movement. Two Anchors asks a question, gets an answer, and points up.', goto: 'aunt' },
              failure: { text: '{lead} informs her, clearly and with conviction, that Earth is a kind of rope. She thinks about it. "Tomorrow," she signs, and that at least is understood.' },
            },
          },
          {
            id: 'stairs',
            label: 'Start climbing, and learn it on the way',
            check: { skill: 'force', diff: -1, tags: ['hazard', 'talk'] },
            on: {
              success: { text: 'Up there it makes sense. Higher is more certain, left is longer ago. {lead} learns the past tense by hanging in it from one arm, with Two Anchors correcting from below.', goto: 'aunt' },
              failure: { text: '{lead} leans out to finish a thought, and there is nothing there to hold the end of it. The rope does its work, and so does the wall.' },
            },
          },
          {
            id: 'lamp',
            label: 'Lay your best equipment open at her feet',
            then: {
              text: 'You open the housings, so that she can see how each thing works and what you will be without. Two Anchors looks it over for a long time. "That was a sentence," she signs.',
              fx: [['toll', 0.7], ['strain', 'victim', 1]],
              goto: 'aunt',
            },
          },
        ],
      },
      aunt: {
        text: 'Two thousand people hang above and below you, watching. Two Anchors asks what they came to ask. They have never used the gates. But whenever one opens, anywhere, their instruments feel it in the bone, and it has been getting worse for years. "Is that you?" she signs. "And what do you want with it?"',
        also: [{ when: ['silent', '>', 0], text: 'Lately some of those tremors have stopped, one by one. She shows you the dates. You know them.' }],
        options: [
          {
            id: 'knock',
            label: 'Tell them everything, including who follows you',
            check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'strain' },
            on: {
              success: {
                text: '{lead} tells it: the gate, the empire, the lights going out. Hands pass each sentence up the Wall. At the end two thousand people make one sign that none of them has made before. It is your name.',
                fx: [FRIENDS, ['deed', 'honesty'], ['pay', 'influence', 1.3]],
              },
              failure: { text: 'Height is certainty. {lead} says that you mean no harm from the very top of the Wall, and two thousand people look up at somebody who cannot possibly know that.' },
            },
          },
          {
            id: 'learn',
            label: 'Say that you came to talk, nothing more',
            then: {
              text: 'By now that is even true. She keeps {victim} on the Wall until the lights are turned down, asking about your machines, your dead, your sky. In all that time nobody up there looks away.',
              fx: [FRIENDS, ['strain', 'victim', 1]],
            },
          },
          {
            id: 'mend',
            label: 'Ask to see what the tremors have damaged',
            check: { skill: 'craft', diff: 0, tags: ['tech', 'talk'], harm: 'light' },
            on: {
              success: {
                text: 'One joint in the main span keeps slipping, a little further each time a gate opens. {lead} reseats it while Two Anchors holds the light and the conversation. They let you choose from the tool store.',
                fx: [FRIENDS, ['pay', 'supply', 1.3]],
              },
              failure: { text: 'The joint is under more load than {lead} thinks. Two Anchors gets both hands to it in time, and has none left to talk with. It is a long way down for everybody.' },
            },
          },
        ],
      },
    },
    variants: [
      {
        text: '{victim} is forty metres up a wall of glowing bone, and has just declared war on a bridge. It was meant to be hello. Here your position is half your grammar, and that was one hold too far left. They have switched your translator off: they want to hear it from you. Two Anchors, who builds bridges, signs "again".',
      },
    ],
  },
  {
    id: 'cul_handfast_winch',
    title: 'Under tension',
    minor: 'handfast',
    once: true,
    when: ['friend', 'handfast'],
    face: 'handfast',
    tags: ['law', 'talk'],
    text: 'Here a treaty is a cable. Each side holds one end, and for as long as it is taut it is law. This one has joined two towers for sixty years, and both want it down. Nine tonnes. If one side lets go first, the other loses its tower, and each is quite sure about the other.',
    options: [
      {
        id: 'count',
        label: 'Hang from the middle, and give the signal',
        check: { skill: 'accord', diff: 0, tags: ['law', 'talk'], harm: 'strain' },
        on: {
          success: {
            text: 'Now whoever cheats drops {lead} first. One raised hand, two towers watching, and it falls. The cable comes down in one piece, and {lead} on a line of {lead.their} own. The crews are already arguing, as neighbours.',
            fx: [['pay', 'influence', 1.5]],
          },
          failure: { text: '{lead} gives the signal, and neither side moves. Both had been so sure of being cheated that nobody had planned any further. The cable trembles for an hour, with {lead} in the middle.', fx: [['pay', 'influence', 0.4]] },
        },
      },
      {
        id: 'terms',
        label: 'Find out what the treaty says',
        check: { skill: 'lore', diff: 0, tags: ['law'], harm: 'strain' },
        on: {
          success: {
            text: 'It is woven into the strands, to be read by touch, and nobody has read it in years. {lead} goes along it hand over hand. "Until the great rib stops moving." It stopped nineteen years ago.',
            fx: [['pay', 'insight', 1.3]],
          },
          failure: { text: 'It is woven into the strands, to be read by touch. {lead} reads for six hours above the drop, with great care. It is the maintenance schedule.', fx: [['pay', 'insight', 0.4]] },
        },
      },
      {
        id: 'take',
        label: 'Take over both ends yourselves',
        then: {
          text: 'You lock both ends to your own anchors, and two crews lift their hands away, finger by finger. The treaty is yours now. So is a strand of it, in a knot that takes two to undo.',
          fx: [['relic', 'held_ribbon'], ['pay', 'influence', 0.3], ['strain', 'victim', 1]],
        },
      },
    ],
  },

  // ---- Haven -------------------------------------------------------------------------------------------------
  // It lies seven hundred and forty light years from Earth, so the light of the crossing is arriving now.
  {
    id: 'cul_wake_questions',
    title: 'Light from December 1287',
    minor: 'wake',
    once: true,
    when: ['done', 'wake'],
    face: 'wake',
    tags: ['talk'],
    text: 'Haven\'s telescope array is wider than Haven itself, and tonight it points at Earth. The light coming in now left on the night of the crossing. The whole city watches the image build: a coast, a storm, a gap in the cloud. No light on the beach. The astronomer turns to {victim}. "Did nobody look for us?"',
    also: [{ when: ['crew', 'aafke'], text: 'Aafke has not looked at the image yet. She says so twice.' }],
    options: [
      {
        id: 'truth',
        label: 'Say that nobody on Earth knows',
        check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'light' },
        on: {
          success: {
            text: 'The storm took the coast, says {lead}, and everybody who could have told us. We are looking now. It stays quiet for a while. Then: the light of the next night arrives tomorrow. Would you stay for it?',
            fx: [['deed', 'honesty'], ['pay', 'influence', 1.5]],
          },
          failure: { text: '"Then you do not know," says the astronomer. She logs it beside the image with the hour and {lead}\'s name, and nine thousand people go home without talking.', fx: [['deed', 'honesty'], ['pay', 'influence', 0.4]] },
        },
      },
      {
        id: 'lanterns',
        label: 'Say they did: the cloud hides the lights',
        then: {
          text: 'It goes through the crowd like warmth. People hold on to each other. The astronomer thanks you, quietly. She has measured that cloud all evening, and knows to the metre where it was.',
          fx: [['deed', 'deceit'], ['pay', 'influence', 0.9]],
        },
      },
      {
        id: 'box',
        label: 'Open Earth\'s archives, and search together',
        then: {
          text: 'You hold a channel open all night and send whatever survives of that winter. By morning half the city is reading. Somebody has found the first name, in a list of the drowned, spelled wrong.',
          fx: [['toll', 0.4], ['deed', 'scholarship'], ['pay', 'influence', 0.8], ['pay', 'insight', 0.5]],
        },
      },
    ],
  },
  {
    id: 'cul_wake_length',
    title: 'Section Fourteen',
    minor: 'wake',
    once: true,
    when: ['done', 'wake'],
    face: 'wake',
    tags: ['law', 'talk'],
    text: 'A wall of force thirty kilometres round keeps the dust storms off Haven, and every section belongs to whoever holds it. Fourteen is Earth\'s. It has been kept for us since the first year, crewed by others in our name. Tonight a front is coming, at a thousand kilometres an hour. The crew asks: is it ours, or yours?',
    also: [
      { when: ['choice', 'clog', 'spared'], text: 'You would not stand beside them against the Reign. They have kept fourteen lit all the same.' },
      { when: ['choice', 'clog', 'sworn'], text: 'Since they stood beside you against the Reign, somebody has repainted our name.' },
    ],
    options: [
      {
        id: 'give',
        label: 'Step back, and let them have it',
        then: {
          text: 'You say the words that are on the council wall. Earth goes dark on the board for the first time in seven centuries, and the crew\'s own names come on instead. No section burns brighter that night.',
          fx: [['pay', 'influence', 0.9]],
        },
      },
      {
        id: 'mow',
        label: 'Step up, and hold it yourselves tonight',
        check: { skill: 'force', diff: -1, tags: ['hazard'] },
        on: {
          success: {
            text: 'Six hours in a noise like falling gravel, with {lead} on the manual feed. Fourteen dips twice. It does not go down. At dawn Haven pays you what it pays any wall crew.',
            fx: [['pay', 'supply', 1.5]],
          },
          failure: { text: 'The feed kicks {lead} across the bay. The crew you had relieved never went to bed. They have fourteen burning again in twelve seconds.', fx: [['pay', 'supply', 0.4]] },
        },
      },
      {
        id: 'share',
        label: 'Offer to hold it together, under both names',
        check: { skill: 'accord', diff: 0, tags: ['law', 'talk'], harm: 'light' },
        on: {
          success: {
            text: 'No section has ever had two names. The council sits through the storm to settle whether that is a crack in the wall or a wall twice as thick. At dawn both names are on the board.',
            fx: [['pay', 'influence', 1.5], ['deed', 'honesty']],
          },
          failure: { text: '"Two names," says the crew chief. "So when it drops, each of us waits for the other." {lead} is still looking for the answer when the front hits.', fx: [['pay', 'influence', 0.4]] },
        },
      },
    ],
  },
];
