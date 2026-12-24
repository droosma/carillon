// Verdant, luminous forest, dead city, bone fields and salt terraces: four encounters each.
import type { Encounter } from '../../core/types.ts';

// What these scenes remember:
//   grn_calf    a hatchling from the bone fields went into our gate      the next hatchling

export const encounters: Encounter[] = [
  // ---- verdant: forests that notice you, and the people who live by their rules ----

  {
    id: 'grn_lane',
    title: 'Borrowed face',
    biomes: ['meadow'],
    tags: ['talk', 'stealth'],
    text: 'Every leaf within a kilometre has turned its pale side towards you. Ahead the trunks have closed into a wall round a crashed supply lander. In the one gap a figure is growing out of the ground, quickly, and the face it is making is the one it can see in {victim}\'s visor.',
    also: [
      { when: ['choice', 'standing', 'keeper'], text: 'It asks what you are for. You keep a gate, you say, and all the leaves turn over.' },
      { when: ['choice', 'standing', 'tenant'], text: 'It asks who you belong to. You signed something about that once, and nobody answers.' },
    ],
    options: [
      {
        id: 'talk',
        label: 'Answer it, and negotiate a way in',
        check: { skill: 'accord', diff: 0, tags: ['talk', 'law'], harm: 'strain' },
        on: {
          success: { text: 'It asks how many of you there are. "One," says {lead}, after a moment, and means everybody. The wall opens. By evening the forest beyond the next ridge knows your names.', fx: [['pay', 'influence', 1]] },
          failure: { text: 'It repeats {lead}\'s answer in {lead}\'s own voice, and then so does every tree for a kilometre, until nobody can hear themselves think.' },
        },
      },
      {
        id: 'hedge',
        label: 'Slip past while it studies somebody else',
        check: { skill: 'scout', diff: -1, tags: ['stealth'] },
        on: {
          success: { text: 'It can only attend to one face at a time. {lead} is into the lander and out again with full crates before its gaze has crossed the width of a visor.', fx: [['pay', 'supply', 1]] },
          failure: { text: 'The roots feel {lead}\'s heartbeat long before the face turns round. The gap closes with {lead} in it.' },
        },
      },
      {
        id: 'sit',
        label: 'Stand still until it has learnt you',
        then: { text: 'Eleven hours without moving, while tendrils read your suits seam by seam. At dusk the wall opens. The crates have already been carried out to you.', fx: [['pay', 'supply', 0.8], ['strain', 'all', 1]] },
      },
    ],
    variants: [
      {
        text: 'You have passed the same fallen trunk four times, walking in a straight line. The forest is moving round you. When you stop, it stops, and out of the moss rises something your height, wearing a rough copy of {victim}\'s face. Behind it, through the last gap in the trees, you can see a crashed supply lander.',
        also: [
          { when: ['choice', 'standing', 'keeper'], text: 'It asks what you are for. You keep a gate, you say, and all the leaves turn over.' },
        ],
        swap: ['sit', {
          id: 'refused',
          label: 'Let it take a copy of everyone',
          then: { text: 'Leaves press against every visor, one by one, and keep the shape. At nightfall the crates are brought to the treeline by figures who have your faces, and nearly have your walk.', fx: [['pay', 'supply', 0.8], ['strain', 'all', 1]] },
        }],
      },
      {
        text: 'The lander came down here eight years ago, and the forest has kept it: hull whole, cargo dry, trunks grown round it like fingers. There is one way through. In it stands a thing of bark and white root that had no face when you arrived. Now it has {victim}\'s, and it is trying out the mouth.',
        swap: ['talk', {
          id: 'lift',
          label: 'Tear it out of the gap',
          check: { skill: 'force', diff: 0, tags: ['combat'] },
          on: {
            success: { text: 'It comes out of the ground with the sound of a cable parting. For three seconds the entire forest flinches, and that is how long {lead} needs.', fx: [['pay', 'supply', 1.2], ['deed', 'violence']] },
            failure: { text: 'It has roots as far as the horizon. {lead} has two arms.', fx: [['deed', 'violence']] },
          },
        }],
      },
    ],
  },

  {
    id: 'grn_dew',
    title: 'Flare warning',
    biomes: ['meadow'],
    tags: ['talk', 'stealth'],
    text: 'Forty minutes until the star flares. Two hundred sleepers hang under a leaf the size of a hangar roof, sealed in heatproof silk, safe until it is over. Their fuel cells are stacked outside in the open. Somebody should have brought those in before the long sleep, and nobody did.',
    also: [
      { when: ['lasting', 'guests'], text: 'Two hundred and twelve people at the base could stay warm on this for a month.' },
    ],
    options: [
      {
        id: 'wake',
        label: 'Wake one of them and ask',
        check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'strain' },
        on: {
          success: { text: 'Three eyes open, one after another. They take in the sky, the cells and {lead}, in that order. Then she cuts herself down and shows you how to lift them without setting them off.', fx: [['pay', 'supply', 1], ['deed', 'honesty']] },
          failure: { text: 'She wakes with a stranger\'s light in her eyes and screams at a pitch that goes straight through {lead}\'s helmet. None of the others so much as turns.' },
        },
      },
      {
        id: 'take',
        label: 'Take the cells and leave no trace',
        check: { skill: 'scout', diff: 1, tags: ['stealth'] },
        on: {
          success: { text: 'Not one cocoon moves. {lead} seals the last crate as the sky goes white. When it is over two hundred people will wake up cold.', fx: [['pay', 'supply', 1.5], ['deed', 'theft']] },
          failure: { text: 'The last cell but one is wired to a cocoon. An arm comes out of it, with more joints than an arm needs, and closes on {lead}\'s air line.', fx: [['deed', 'theft']] },
        },
      },
      {
        id: 'fill',
        label: 'Carry theirs into the shade first',
        then: { text: 'The last of their cells is under the leaf with ninety seconds left. You keep what you are still able to lift, and watch from the shade as the plain burns blue.', fx: [['pay', 'supply', 0.75], ['strain', 'lead', 1], ['strain', 'other', 1], ['deed', 'mercy']] },
      },
    ],
    variants: [
      {
        text: 'The leaf has begun to close, as it does before every flare, and two hundred people are asleep on the underside of it. It will keep them alive. It will not reach as far as their fuel cells, which stand in rows on open ground. By {victim}\'s radiation counter you have half an hour.',
        also: [
          { when: ['lasting', 'guests'], text: 'Two hundred and twelve people at the base could stay warm on this for a month.' },
        ],
        swap: ['wake', {
          id: 'gong',
          label: 'Sound the alarm on every frequency',
          then: { text: 'Two hundred cocoons split at once. They look at the sky, form a chain, and pass the last cells to you as payment. Half the sector must have heard it too.', fx: [['pay', 'supply', 0.8], ['echo', 3], ['deed', 'noise']] },
        }],
      },
      {
        text: 'A red line runs from the wrist of the lowest sleeper to a rack of fuel cells out in the open. If the star flares, she is meant to wake and pull them in. The line has been bitten through. Two hundred of her people hang asleep above her, and the star is about to flare.',
        swap: ['wake', {
          id: 'flowers',
          label: 'Wake the one with the red line',
          check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'strain' },
          on: {
            success: { text: 'She looks at the cut end of the line, and then at the sky, and is running before the silk is off her legs. You carry one rack for every two of hers.', fx: [['pay', 'supply', 1], ['deed', 'honesty']] },
            failure: { text: 'She sees the cut line in {lead}\'s hand, and draws the obvious conclusion, at the top of three voices.' },
          },
        }],
      },
    ],
  },

  {
    id: 'grn_second_bell',
    title: 'Do not let go',
    biomes: ['meadow'],
    tags: ['talk', 'climb'],
    nodes: {
      start: {
        text: 'Sixty people are holding down a ship that grew. It is a seed pod as long as a freighter, straining at sixty lines, and when a lamp on the spire turns green they all release together. The lamp is nine days late. Whoever lets go first leaves the others to be dragged into the sky.',
        also: [
          { when: { any: [['choice', 'overdue', 'told'], ['choice', 'overdue', 'secret'], ['choice', 'overdue', 'shown']] }, text: 'You know of another order that never came.' },
        ],
        options: [
          {
            id: 'both',
            label: 'One climbs the spire, the others stay below',
            need: ['team', '>=', 2],
            why: 'It takes somebody on the spire and somebody below.',
            check: { skill: 'scout', diff: -1, tags: ['climb'], harm: 'light', apart: true },
            on: {
              success: { text: 'Two hundred metres of living spire, hung with ration packs that nobody has come up to eat. {lead} reaches the lamp and asks the signaller what she is waiting for.', fx: [['pay', 'supply', 0.7]], goto: 'seen' },
              failure: { text: 'The spire leans away from anything that touches it. Halfway up it leans the other way, and {lead} stops there with both arms round it.', goto: 'unseen' },
            },
          },
          {
            id: 'sit',
            label: 'Get all sixty to release together',
            check: { skill: 'accord', diff: 0, tags: ['talk'] },
            on: {
              success: { text: '{lead} counts it down with one raised hand. Sixty lines go slack. One man had tied his on, and there is just time to cut it. The pod rises without a sound.', fx: [['pay', 'influence', 1]] },
              failure: { text: 'Fifty-nine let go. The pod swings on the last line, low and fast, through the place where {lead} is standing, and everybody grabs hold again.' },
            },
          },
          {
            id: 'climb',
            label: 'All climb up and ask the signaller',
            check: { skill: 'scout', diff: -1, tags: ['climb'], harm: 'light', price: 'strain' },
            on: {
              success: { text: 'One man has tied himself to his line, she says, and would go up with it. {lead} slides down, takes the line from him, and the lamp turns green. The stores on the spire are yours.', fx: [['pay', 'supply', 1.05]] },
              failure: { text: 'The signaller does not take her eyes off the sixty lines, even when {lead} comes past her platform for the second time, going down.' },
            },
          },
        ],
      },
      seen: {
        text: 'From the lamp you can see what the holders cannot. One old man\'s hands gave out days ago, and he has lashed the line round his chest. If the lamp turns green now he goes up with it. He has told nobody. The signaller has been watching him for nine days.',
        options: [
          {
            id: 'handfuls',
            label: 'Ask everyone to spare him one hand',
            check: { skill: 'accord', diff: -1, tags: ['talk'], harm: 'light', apart: true },
            on: {
              success: { text: 'Nobody says his name. They lean across, one after another, until so many hands are on his line that it hangs loose, and the knot comes undone. The lamp turns green.', fx: [['pay', 'influence', 1.1]] },
              failure: { text: 'He hears what is being said about him and pulls the knot tighter. {lead} spends the rest of the day holding him to the ground by the belt.' },
            },
          },
          {
            id: 'own',
            label: 'Cut him free and anchor his line',
            then: { text: 'Your best climbing gear now holds his line to a rock. He sits down for the first time in nine days, and above you the lamp has already changed.', fx: [['toll', 0.25], ['pay', 'influence', 0.7]] },
          },
        ],
      },
      unseen: {
        text: 'Someone is stuck halfway up the spire, shouting something important. The wind takes every word. Sixty faces have turned to look, the lines have begun to swing, and the pod is pulling harder than it was a minute ago.',
        options: [
          {
            id: 'missed',
            label: 'Tell them the lamp has turned green',
            check: { skill: 'accord', diff: -1, tags: ['talk'], harm: 'light', apart: true },
            on: {
              success: { text: 'They can all see that it is red. Nobody says so. Sixty lines go slack, one man leaves the ground with his, and {lead} cuts him loose at three metres.', fx: [['pay', 'influence', 0.7], ['deed', 'deceit']] },
              failure: { text: '"It is red," says the nearest of them. Sixty lines snap tight again, with {lead} standing in the middle of them.', fx: [['deed', 'deceit']] },
            },
          },
          {
            id: 'first',
            label: 'Let go first, since you are strangers',
            then: { text: 'You take over one line and open your hands. It whips away into the sky. For a second nobody breathes. Then everybody lets go, and one man has to be cut from his.', fx: [['pay', 'influence', 0.4]] },
          },
        ],
      },
    },
    variants: [
      {
        text: 'What you took for a cloud has lines hanging from it. There are sixty, and on every line somebody is leaning back with bleeding hands. The thing above them is a seed pod, ripe nine days ago. They will release it together when the lamp on the spire says so, and the lamp says nothing.',
        swap: ['climb', {
          id: 'ring',
          label: 'Go up and turn the lamp green yourselves',
          then: { text: 'It howls as well as shines. Sixty lines fly. One man had tied himself on, and it takes two of you to keep him on this planet. The signaller turns her back on you.', fx: [['pay', 'supply', 0.7], ['echo', 2], ['deed', 'noise']] },
        }],
      },
      {
        text: 'Up on the spire a woman has one hand on the switch, and has had it there for nine days. Below her sixty people are holding down a seed pod as long as a freighter. When her lamp turns green they may all let go. She is looking at one of them, and she is not pressing it.',
        also: [
          { when: { any: [['choice', 'overdue', 'told'], ['choice', 'overdue', 'secret'], ['choice', 'overdue', 'shown']] }, text: 'You know of another order that never came.' },
        ],
        swap: ['climb', {
          id: 'kneel',
          label: 'Take hold of a line and stay',
          then: { text: 'The man beside you has lashed himself to his line, and asks you to keep it to yourselves. You take it from him. Within the hour the lamp turns green.', fx: [['pay', 'supply', 0.5], ['strain', 'lead', 1], ['strain', 'other', 1], ['deed', 'mercy']] },
        }],
      },
    ],
  },

  {
    id: 'grn_hedge',
    title: 'Where the light ends',
    biomes: ['meadow'],
    tags: ['talk', 'law'],
    nodes: {
      start: {
        text: 'Two peoples share these trees. By treaty one has everything in the light and the other everything in the dark. But the forest has grown for three centuries, and the line between them has climbed thirty metres, into a hatchery. At dawn a Reign surveyor comes to record it. What he records stays.',
        also: [
          { when: { any: [['choice', 'amerce', 'respected'], ['choice', 'amerce', 'fooled'], ['choice', 'amerce', 'shaken']] }, text: 'You have seen what becomes of a thing once it is on the Legate\'s list.' },
          { when: ['choice', 'hand', 'taken'], text: 'Nobody can sign his report any more. The hand that did it is in your vault.' },
        ],
        options: [
          {
            id: 'talk',
            label: 'Negotiate a border both can live with',
            check: { skill: 'accord', diff: 0, tags: ['talk', 'law'] },
            on: {
              success: { text: 'The border, they agree at last, will be an hour and not a height. One side has the hatchery by day, the other by night. They leave you what they bargained with.', fx: [['pay', 'influence', 0.6], ['kit', 'long_spoon']] },
              failure: { text: 'Their word for border is also their word for wound. {lead} learns this in the middle of a sentence, on a branch, with both sides closing in.' },
            },
          },
          {
            id: 'look',
            label: 'Search the trunks for the first line',
            check: { skill: 'scout', diff: 0, tags: ['ruin'], harm: 'strain' },
            on: {
              success: { text: 'At dusk the light goes flat, and the same pale scar shows on every trunk in the forest, dead level, thirty metres below the hatchery. That is the line they signed.', goto: 'line' },
              failure: { text: 'At dusk the scars come up on every trunk, pale and dead level. There are five of them, one above the other. Each was somebody\'s treaty.', goto: 'lines' },
            },
          },
          {
            id: 'door',
            label: 'Give the hatchery a light of its own',
            then: { text: 'Your spare lamps hang under the eggs, with a switch on each side. The surveyor will have to record a border that can be turned off.', fx: [['toll', 0.25], ['pay', 'influence', 0.7]] },
          },
        ],
      },
      line: {
        text: 'It is a long climb down. Between the scar and the hatchery lie thirty metres of forest, and ten generations have been born there on the wrong side of the line. Both delegations stand on one branch and look up at it, and nobody says whose it has been.',
        options: [
          {
            id: 'shake',
            label: 'Get both to sign on the old scar',
            check: { skill: 'accord', diff: -3, tags: ['talk', 'law'] },
            on: {
              success: { text: 'Thirty metres go back to the dark, and the hatchery stays where it is, as a guest. Each side cuts a mark in the scar. What they bargained with, they leave to you.', fx: [['pay', 'influence', 0.5], ['kit', 'long_spoon']] },
              failure: { text: 'The one from the crowns has always known about the scar, and says so. The branch empties very fast, and {lead} is still on it.' },
            },
          },
          {
            id: 'pegs',
            label: 'Mark the scar with beacons and withdraw',
            then: { text: 'From the ground you see forty beacons blinking in a level line, and small lights above and below them, going slowly from one to the next.', fx: [['pay', 'influence', 0.5]] },
          },
        ],
      },
      lines: {
        text: 'Five scars on one trunk. The people of the light have chosen the lowest and the people of the dark the highest, and each delegation is already sitting on its favourite. The surveyor\'s ship is a new star, low in the east.',
        options: [
          {
            id: 'one',
            label: 'Talk them round to one of the five',
            check: { skill: 'accord', diff: 2, tags: ['talk', 'law'] },
            on: {
              success: { text: '{lead} finds the one scar with claw marks both above and below it, all the same age. They made that one together. What they bargained with is yours.', fx: [['pay', 'influence', 0.5], ['kit', 'long_spoon']] },
              failure: { text: 'By midnight they agree on a single point: {lead} is leaving this tree, and not by the way {lead} came up.' },
            },
          },
          {
            id: 'latch',
            label: 'Light the hatchery, and leave the line open',
            then: { text: 'One switch above, one below. Both sides test theirs at the same moment. Three hundred eggs flicker, and for the first time all night nobody says anything.', fx: [['toll', 0.25], ['pay', 'influence', 0.6]] },
          },
        ],
      },
    },
    variants: [
      {
        text: 'The eggs lie exactly on the border. Above them, in the light, live the people who laid them. Below, in the dark, live the people who own the branch. Three centuries ago the light ended thirty metres further down, but trees grow. At dawn a Reign surveyor will write down where it ends now, and that will be that.',
        also: [
          { when: { any: [['choice', 'amerce', 'respected'], ['choice', 'amerce', 'fooled'], ['choice', 'amerce', 'shaken']] }, text: 'You have seen what becomes of a thing once it is on the Legate\'s list.' },
        ],
        swap: ['door', {
          id: 'move',
          label: 'Carry the eggs up above the line',
          then: { text: 'Three hundred of them, one at a time, warm through the glove and ticking. At first light the last one is out of the dark, and nobody has any feeling left in their legs.', fx: [['pay', 'influence', 0.6], ['strain', 'all', 1]] },
        }],
      },
      {
        text: 'Hang still on the rope and you can see both nations at once: lit platforms above you, and below you eyes. Their treaty gives one side the light and the other the dark. The trees have grown since, and the dark has climbed thirty metres, into a hatchery. A Reign surveyor lands at dawn to record it for good.',
        swap: ['door', {
          id: 'fell',
          label: 'Bring down the crowns before he lands',
          check: { skill: 'force', diff: 0, tags: ['hazard'] },
          on: {
            success: { text: 'The eggs go down first, on ropes. By dawn the crowns have followed, and there is light all the way to the ground. The surveyor stands in it and cannot find a border.', fx: [['pay', 'influence', 1.2], ['deed', 'desecration']] },
            failure: { text: 'The crown was meant to fall the other way. It has eighty metres to come, and {lead} has four seconds.', fx: [['deed', 'desecration']] },
          },
        }],
      },
    ],
  },

  // ---- luminous forest: light that means something, and what it does to a mind ----

  {
    id: 'grn_soles',
    title: 'One beat a minute',
    biomes: ['lantern'],
    tags: ['medical', 'stealth'],
    face: 'quittance',
    text: 'The light here slows a human heart to one beat a minute. A Reign collar that hears next to nothing for ten years writes its wearer off as dead, and opens. Forty people lie in rows under the trees, a wake date and a payment strapped to every chest. One date passed nineteen years ago. Their lookout is asleep too.',
    also: [
      { when: ['choice', 'runaways', 'handed_back'], text: 'Two hundred and twelve others asked you for a quicker way out. You sent them back.' },
      { when: ['choice', 'runaways', 'sheltered'], text: 'Your guests at the base would know some of these faces.' },
    ],
    options: [
      {
        id: 'coins',
        label: 'Take the payments and let them sleep',
        check: { skill: 'scout', diff: -1, tags: ['stealth'], harm: 'light' },
        on: {
          success: { text: 'Forty packets, and not one pulse changes. The last holds a child\'s drawing of a door, and nothing else. Somebody had thought that might be enough.', fx: [['pay', 'supply', 1.4], ['deed', 'theft'], ['opinion', 'quittance', -6, 'robbed sleepers who could not wake']] },
          failure: { text: 'A collar glows red under {lead}\'s hand, then the one beside it, then the whole row. Somebody sits up with a cutting torch.', fx: [['deed', 'theft'], ['opinion', 'quittance', -6, 'robbed sleepers who could not wake']] },
        },
      },
      {
        id: 'watchman',
        label: 'Bring the lookout round, and nobody else',
        check: { skill: 'lore', diff: 0, tags: ['medical'], harm: 'strain' },
        on: {
          success: { text: '{lead} shades his face and talks until his heart remembers its pace. He gives you the lamp that was supposed to keep him awake, and walks off to find the nineteen-year-old date.', fx: [['relic', 'sleeping_lamp'], ['deed', 'mercy']] },
          failure: { text: 'He wakes shouting the alarm he was trained to give. All along the row hearts begin to race, and forty collars start counting again from the beginning.', fx: [['opinion', 'quittance', -5, 'set forty collars counting again']] },
        },
      },
      {
        id: 'carry',
        label: 'Carry the overdue one out of the light',
        check: { skill: 'force', diff: -1, tags: ['hazard'], harm: 'light', price: 'strain' },
        on: {
          success: { text: 'Past the last tree her heart picks up, and the open collar drops into {lead}\'s hands. She asks what year it is. Then she laughs until she has to sit down, and pays double.', fx: [['pay', 'supply', 1.1], ['deed', 'mercy']] },
          failure: { text: 'Halfway out {lead}\'s own pulse is down to six. The others find them both against a trunk, eyes open, lit from below.', fx: [['deed', 'mercy']] },
        },
      },
    ],
    variants: [
      {
        text: '"Asleep" is the wrong word, says the scanner: forty bodies, one heartbeat a minute each. The light does that. After ten years a Reign collar takes its wearer for dead and lets go. Each has a wake date and a payment strapped on. The first date is nineteen years gone, and the lookout has gone under with them.',
        also: [
          { when: ['choice', 'runaways', 'handed_back'], text: 'Two hundred and twelve others asked you for a quicker way out. You sent them back.' },
        ],
        swap: ['carry', {
          id: 'stay',
          label: 'Stand his watch for him until morning',
          then: { text: 'You walk the row all night behind black visors, checking each other\'s pulse. At first light you wake the overdue one. She pays, and asks you who won.', fx: [['pay', 'supply', 0.7], ['strain', 'lead', 1], ['strain', 'other', 1], ['deed', 'mercy']] },
        }],
      },
      {
        text: 'Her collar is open. It must have opened years ago, and she is still lying in it, under a tree that shines like a surgical lamp, with a wake date on her chest that passed nineteen years back. Thirty-nine others lie beside her with their collars still shut, waiting to be declared dead. Nobody is keeping watch.',
        swap: ['watchman', {
          id: 'her',
          label: 'Wake the overdue one, very slowly',
          check: { skill: 'lore', diff: -1, tags: ['medical'], harm: 'strain' },
          on: {
            success: { text: '"Is it open?" she asks, before her eyes are. {lead} puts the collar in her hands. She tells you what nineteen years of that light looks like from inside, and {lead} writes fast.', fx: [['pay', 'insight', 0.8], ['deed', 'mercy']] },
            failure: { text: 'Her heart starts like an engine, and the others hear it. Thirty-nine pulses climb, and thirty-nine collars begin their count again.', fx: [['opinion', 'quittance', -5, 'set forty collars counting again']] },
          },
        }],
      },
    ],
  },

  {
    id: 'grn_breath',
    title: 'One thought, nine minutes',
    biomes: ['lantern'],
    tags: ['hazard'],
    nodes: {
      start: {
        text: 'Every nine minutes the forest has a thought. It crosses the trees as a wall of blue light, and whoever it catches has that thought as well, instead of their own. In the dark between two of them you could reach the middle, where the charge hangs in pods.',
        options: [
          {
            id: 'run',
            label: 'Run in behind it, out before the next',
            check: { skill: 'scout', diff: -2, tags: ['hazard'], price: 'strain' },
            on: {
              success: { text: '{lead} follows the blue wall in, cuts pods in the dark with the timer counting aloud, and is out again as the far edge begins to glow.', fx: [['pay', 'supply', 0.65]], goto: 'again' },
              failure: { text: 'It catches {lead} in mid-stride. For one minute {lead} is eleven thousand trees, and trees do not put out a hand when they fall.' },
            },
          },
          {
            id: 'find',
            label: 'Find out what it is thinking',
            check: { skill: 'lore', diff: 0, tags: ['hazard'], harm: 'light' },
            on: {
              success: { text: '{lead} lets only the edge of it touch one hand, a dozen times, and takes notes. It is counting the stars it can see. Tonight it came out one short, and it is counting again.', fx: [['pay', 'insight', 1]] },
              failure: { text: '{lead} leans in too far, and gets an answer. It is an hour before the others can persuade {lead.them} that {lead.they} {lead.has} a body.' },
            },
          },
        ],
      },
      again: {
        text: 'Seven minutes this time. The next one is already gathering at the edge, brighter than the last, and there is a dark patch in it the size and shape of your team.',
        options: [
          {
            id: 'more',
            label: 'Go in again',
            check: { skill: 'scout', diff: 0, tags: ['hazard'], price: 'strain' },
            on: {
              success: { text: 'A second load. {lead} comes out saying "we" about everything, rapidly, and stops after a while.', fx: [['pay', 'supply', 0.65]], goto: 'last' },
              failure: { text: 'Blue from the left, and then blue from the right. {lead} is standing where they meet.' },
            },
          },
          {
            id: 'enough',
            label: 'One load is enough',
            then: { text: 'Behind you the light goes twice round the trees you emptied, and lingers.' },
          },
        ],
      },
      last: {
        text: 'Four minutes. Only the largest pods are left, so full that the air bends round them. All about them the trunks have begun to glow at the root, before their turn.',
        options: [
          {
            id: 'most',
            label: 'Go in for the big ones',
            check: { skill: 'scout', diff: 2, tags: ['hazard'], price: 'strain' },
            on: {
              success: { text: 'The light is at {lead}\'s heels the whole way out. At the last tree it stops, a metre short, like something that has made up its mind.', fx: [['pay', 'supply', 0.75]] },
              failure: { text: 'You bring {lead} out on a line. {Lead.They} {lead.is} smiling, and can give you the date of every storm for six hundred years.' },
            },
          },
          {
            id: 'stop',
            label: 'Stop while your thoughts are your own',
            then: { text: 'You leave a beacon with the numbers on it for whoever comes next. Nine, seven, four.' },
          },
        ],
      },
    },
    variants: [
      {
        text: 'Two old pressure suits stand among the trees, upright, facing the same way, with somebody still in them. Then the blue light comes through, a wall of it, and you understand: that is the forest thinking, and anyone it touches thinks along. It passes every nine minutes. The pods of charge you came for hang in the middle.',
        swap: ['find', {
          id: 'scarves',
          label: 'Line the helmets with foil and stay in',
          check: { skill: 'craft', diff: 0, tags: ['hazard'], harm: 'light' },
          on: {
            success: { text: 'Three layers of alloy foil, earthed at the heel. The next thought parts round {lead} and closes again behind, and {lead} goes on cutting.', fx: [['pay', 'supply', 1]] },
            failure: { text: '{lead} does everybody else\'s helmet first, and then {lead.their} own, with the light already on {lead.their} hands.' },
          },
        }],
      },
      {
        text: '{victim} stops in the middle of a sentence, and says a number, very large, in a flat voice. Then the blue light has passed, and {victim} asks what is wrong. It crosses the forest every nine minutes, tree to tree, like an idea. In the dark in between, pods full of charge hang within reach, a long way in.',
      },
    ],
  },

  {
    id: 'grn_snore',
    title: 'The seventh colour',
    biomes: ['lantern'],
    tags: ['hazard', 'lattice'],
    when: ['team', '>=', 2],
    text: 'Forty minutes in, {victim}\'s eyes have started to give off light. Seven colours, always in the same order. {victim} is calm, has not blinked, and has begun to walk ahead of the scouts as if the route were marked on the ground. Wherever {victim} looks, the trees repeat it.',
    also: [
      { when: ['lasting', 'bad_sleep'], text: 'Nobody has slept in weeks. This, says {victim}, is better.' },
    ],
    options: [
      {
        id: 'follow',
        label: 'Follow, and disturb nothing',
        check: { skill: 'scout', diff: -1, tags: ['stealth'] },
        on: {
          success: { text: '{victim} lays both hands on a trunk, and it opens along a seam. Inside stand sealed crates from a ship that nobody ever reported missing. Then the light goes out, and {victim} asks why everybody is staring.', fx: [['pay', 'supply', 1]] },
          failure: { text: 'The trees were taking {victim} to the others. There are dozens, standing close together with their eyes lit. Somebody has to push in among them and pull.' },
        },
      },
      {
        id: 'tune',
        label: 'Read the seven colours as symbols',
        check: { skill: 'lore', diff: 1, tags: ['lattice'], harm: 'light' },
        on: {
          success: { text: '{lead} walks backwards in front of {victim} for a kilometre with a spectrometer. Seven colours, seven symbols. It is an address, and our gate has never heard it.', fx: [['pay', 'insight', 0.7], ['chords', 1]] },
          failure: { text: '{lead} plays the sequence back by torchlight, with one colour wrong. Every tree goes dark. {victim} turns round, and comes for the torch.' },
        },
      },
      {
        id: 'wake',
        label: 'Cover {victim.their} eyes and turn back',
        then: { text: 'Under the blindfold {victim}\'s head keeps turning towards it, all the way out. You load what lies along the path, and nobody talks.', fx: [['pay', 'supply', 0.5], ['strain', 'victim', 1], ['strain', 'other', 1]] },
      },
    ],
    variants: [
      {
        text: 'The path was dark when you came in. It is lit now, trunk after trunk, red, white, green, violet, gold, blue, and a colour none of you can name. {other} works out the cause: the trees are copying {victim}, whose eyes are flashing the same seven, over and over. {victim} says there is nothing the matter, and walks on.',
        swap: ['wake', {
          id: 'turn',
          label: 'Sedate {victim.them} and carry {victim.them} out',
          then: { text: 'Even unconscious {victim} pulls to one side of the stretcher, like a needle. You load what you pass on the way out, and do not look in that direction.', fx: [['pay', 'supply', 0.5], ['strain', 'victim', 1], ['strain', 'other', 1]] },
        }],
      },
      {
        text: '"They were expecting somebody taller," says {victim}, to nobody on the team. {Victim.Their} eyes are lit from inside, seven colours in turn, and all round you the trees are flashing the same seven back. It started a kilometre ago. It is getting faster, and {victim} is walking faster with it.',
        swap: ['follow', {
          id: 'ask',
          label: 'Ask the forest, through {victim.them}, what it wants',
          check: { skill: 'accord', diff: 0, tags: ['talk'] },
          on: {
            success: { text: '"To be rid of this," says {victim}, and a trunk splits open on a full cargo of sealed crates. "They said they would come back. You have the same number of eyes."', fx: [['pay', 'supply', 1.1]] },
            failure: { text: '"Stay," says {victim}, in a voice with no breath in it, and every trunk within reach leans in.' },
          },
        }],
      },
    ],
  },

  {
    id: 'grn_boots_by_beds',
    title: 'The slow middle',
    biomes: ['lantern'],
    tags: ['hazard'],
    text: 'The forest shines blue at the edge, amber further in, and deep red in the middle, where the light has to climb out of slow time. An hour in the amber is three days out here. In the red, seven figures in suits are running towards you. They have not finished the step they were taking when you arrived.',
    options: [
      {
        id: 'green',
        label: 'Stay in the blue and strip the edge',
        check: { skill: 'scout', diff: -3, tags: ['hazard'], harm: 'light', price: 'strain' },
        on: {
          success: { text: 'The fuel pods are small out here, and light. When you come out every watch on the team is eleven minutes slow. The seven have put a foot down.', fx: [['pay', 'supply', 0.6]] },
          failure: { text: '{lead} reaches in for one more pod. The hand is in slow time and the shoulder is not, and the blood has to find its own way between them.' },
        },
      },
      {
        id: 'amber',
        label: 'Go in as far as the amber',
        check: { skill: 'scout', diff: 0, tags: ['hazard'] },
        on: {
          success: { text: '{lead} reports twenty minutes, no contact, pods the size of fuel drums. You have been standing here since yesterday.', fx: [['pay', 'supply', 1.1]] },
          failure: { text: 'The line goes in at walking pace and comes back stretched. The ground was moving, says {lead}. It was moving at different speeds.' },
        },
      },
      {
        id: 'red',
        label: 'Go in to where they are running',
        check: { skill: 'scout', diff: 3, tags: ['hazard'], harm: 'heavy' },
        on: {
          success: { text: '{lead} comes back with one red pod, hot as a reactor, and does not stop at the edge. "They are not running to us," {lead} says. "Keep walking."', fx: [['pay', 'supply', 1.9]] },
          failure: { text: 'It takes four days to winch {lead} back. For {lead} it was a single fall, and it is not quite over yet.' },
        },
      },
    ],
    variants: [
      {
        text: 'A winch stands at the edge of the forest with its drum still turning, one click an hour. The cable runs in through blue light, through amber, and into the red, where time has almost stopped. Somebody at the far end is falling. They have been falling since before your grandparents were born. The richest pods hang beside them.',
        swap: ['red', {
          id: 'rope_end',
          label: 'Go past the end of the cable',
          check: { skill: 'scout', diff: 3, tags: ['hazard'], harm: 'heavy' },
          on: {
            success: { text: '{lead} brings out one red pod, and has moved a rock while in there. In about eighty years somebody is going to land next to it and not on it.', fx: [['pay', 'supply', 1.9]] },
            failure: { text: '{lead} comes over the radio an octave too low, calling for help. When you reach {lead.them}, {lead.they} {lead.has} not called yet.' },
          },
        }],
      },
      {
        text: 'There is a voice on the emergency channel, too deep to hear. You feel it in the ribs. It comes from the red heart of the forest, where time runs four thousand times slower than it does here at the blue edge, and it has been saying one word since you landed. Speeded up, the word is "don\'t".',
        swap: ['red', {
          id: 'note',
          label: 'Go in to whoever is calling',
          check: { skill: 'scout', diff: 3, tags: ['hazard'], harm: 'heavy' },
          on: {
            success: { text: '{lead} stays for what feels like a minute, and brings out one red pod. By then the next word has begun. Speeded up, it is {lead}\'s name.', fx: [['pay', 'supply', 1.9]] },
            failure: { text: 'The voice climbs as {lead} goes in, until it is somebody shouting at an ordinary speed. That is when {lead} sees why.' },
          },
        }],
      },
    ],
  },

  // ---- dead city: a metropolis of nobody we know, dry, empty, and still switched on ----

  {
    id: 'grn_columns',
    title: 'Weight per floor',
    biomes: ['drowned'],
    tags: ['ruin', 'climb'],
    text: 'In the lobby a dropped bolt falls. On the tenth floor it drifts. Somewhere past the fortieth it goes up. The tower makes its own gravity, less of it on every storey, and the plates that do it are still running. Through the glass roof you can see furniture, neatly arranged, standing on the ceiling.',
    also: [
      { when: ['res', 'wall', '<', 50], text: 'At home nine hundred metres of rock are resting on less than they used to. You could use a machine like this.' },
    ],
    options: [
      {
        id: 'here',
        label: 'Strip the lobby, where things still fall',
        check: { skill: 'craft', diff: -3, tags: ['ruin'], harm: 'light', price: 'strain' },
        on: {
          success: { text: '{lead} frees four small plates and stacks them. The stack weighs nothing until you turn it over.', fx: [['pay', 'supply', 0.6]] },
          failure: { text: 'One plate comes loose with the current still in it. For about a second, down is where {lead} is standing.' },
        },
      },
      {
        id: 'fourth',
        label: 'Brace the shaft and work the middle floors',
        check: { skill: 'craft', diff: 0, tags: ['ruin', 'climb'] },
        on: {
          success: { text: '{lead} sends full crates down the shaft with one finger. On every landing the dust holds the same thing: footprints, thousands of them, all going up.', fx: [['pay', 'supply', 1.1]] },
          failure: { text: 'Between two floors the pull changes its mind. {lead} is halfway across the shaft with a crate that weighs, all at once, what it should.' },
        },
      },
      {
        id: 'attic',
        label: 'Go to the top, where it pulls upwards',
        check: { skill: 'craft', diff: 3, tags: ['ruin', 'climb'], harm: 'heavy' },
        on: {
          success: { text: '{lead} walks out on the ceiling and unbolts the master plate. The roof hatch beside it is open. Thousands of footprints lead to the edge of it, and over.', fx: [['pay', 'supply', 1.9]] },
          failure: { text: 'The rail gives. {lead} falls eight metres, upwards, and stops against the last pane of glass before the sky.' },
        },
      },
    ],
    variants: [
      {
        text: 'Something as big as a truck is hanging in the atrium, turning slowly, twelve floors up. It is a generator, and it is there because nothing in this tower weighs what it should: the pull gets weaker with every storey, and near the top it changes sign. The plates that do it are still warm.',
        also: [
          { when: ['res', 'wall', '<', 50], text: 'At home nine hundred metres of rock are resting on less than they used to. You could use a machine like this.' },
        ],
        swap: ['fourth', {
          id: 'piano',
          label: 'Bring down the drifting generator',
          check: { skill: 'craft', diff: 0, tags: ['ruin', 'climb'] },
          on: {
            success: { text: '{lead} tows it down on a cable, floor by floor, and has it on the loader in the lobby one second before it remembers that it weighs nine tonnes.', fx: [['pay', 'supply', 1.1]] },
            failure: { text: 'It drifts down obediently for six floors. On the third it remembers that it weighs nine tonnes. {lead} is holding the cable.' },
          },
        }],
      },
      {
        text: 'Dust falls upwards in this stairwell, very slowly, like snow in reverse. {victim} lets go of a torch and it hangs there. Every storey of the tower pulls a little less than the one below, and the last few pull the other way. Whatever does that is still drawing power, and is bolted to the floors.',
        swap: ['fourth', {
          id: 'fourth_door',
          label: 'Rig a counterweight and ride halfway up',
          check: { skill: 'craft', diff: 0, tags: ['ruin', 'climb'] },
          on: {
            success: { text: 'A sack of rubble goes down, {lead} goes up. The doors on the twentieth floor are all open and the beds are all empty. Beside each stand three weighted boots, left behind.', fx: [['pay', 'supply', 1.1]] },
            failure: { text: 'The sack of rubble gets lighter on the way, and so does {lead}, but not at the same rate.' },
          },
        }],
      },
    ],
  },

  {
    id: 'grn_ship',
    title: 'Caught',
    biomes: ['drowned'],
    tier: [2, 4],
    tags: ['ruin', 'climb'],
    text: 'A freighter hangs nose down over the avenue, eleven metres off the ground. It was crashing, six hundred years ago, when the city caught it, and the city has not let go since. Four field pylons are holding it. One is flickering, and is newer than the other three. The cargo doors are open.',
    options: [
      {
        id: 'prop',
        label: 'Steady the pylons before anybody goes near',
        check: { skill: 'craft', diff: 0, tags: ['ruin', 'hazard'] },
        on: {
          success: { text: '{lead} shifts the load on to the three good pylons, a little at a time, with one palm on the casing. The ship sinks by a hand\'s width, and stays there.', fx: [['pay', 'supply', 1]] },
          failure: { text: 'The flicker jumps to the pylon {lead} is working on. Eleven metres become eight, all at once, and the street jumps with them.' },
        },
      },
      {
        id: 'aboard',
        label: 'One of you boards it, and hopes it holds',
        check: { skill: 'scout', diff: -2, tags: ['climb', 'hazard'], harm: 'grave' },
        on: {
          success: { text: 'It drops once, a full metre, with {lead} in the hold. {lead} waits for the rest of it. When that does not come, crates begin to appear in the doorway again.', fx: [['pay', 'supply', 1.6]] },
          failure: { text: 'The new pylon goes dark. The freighter finishes its crash, six hundred years late, with {lead} on board.' },
        },
      },
      {
        id: 'fallen',
        label: 'Collect what has already dropped out',
        then: { text: 'Split crates, loose cells, a drum of good cable. Everybody works bent double and looking up.', fx: [['pay', 'supply', 0.35]] },
      },
    ],
    variants: [
      {
        text: 'The shadow comes first, ship-shaped, on a street with nothing in it. Then {victim} looks up. Eleven metres overhead hangs the bow of a freighter that was falling when the city\'s defences closed on it, and has been about to land for six hundred years. Of the four pylons that hold it one has been replaced. Recently.',
        swap: ['prop', {
          id: 'anchor',
          label: 'Moor it to the towers with its own cable',
          check: { skill: 'craft', diff: 0, tags: ['ruin', 'hazard'] },
          on: {
            success: { text: '{lead} runs the docking cable round two towers and winches until it sings. If the city lets go now, there are eighty floors on either side that will not.', fx: [['pay', 'supply', 1]] },
            failure: { text: 'The cable holds. The tower holds. The balcony between them, where {lead} is standing, was decoration.' },
          },
        }],
      },
      {
        text: 'Loose grit is floating off the pavement here, and so is one corner of {victim}\'s map. You are at the edge of a lifting field. In the middle of it, nose down, hangs a freighter that the city caught as it crashed, six centuries ago. Four pylons hold it, one of them newer than the rest. Its hold is open.',
        swap: ['fallen', {
          id: 'cup',
          label: 'Work underneath until the grit comes down',
          then: { text: 'You watch the grit, not the ship. The moment it drops everybody is running, arms full, and behind you the freighter comes down by one more metre.', fx: [['pay', 'supply', 0.4]] },
        }],
      },
    ],
  },

  {
    id: 'grn_gates',
    title: 'Two plates',
    biomes: ['drowned'],
    tags: ['tech', 'ruin'],
    nodes: {
      start: {
        text: 'Step on the plate, and a bridge of solid light runs out from the tower, two hundred metres above the street, and stops in mid-air. The other half would start at the tower opposite, if there were anybody there to step on that one. In the gap between hangs a cargo tram, unlit, on nothing you can see.',
        also: [
          { when: ['choice', 'neighbours', 'told'], text: 'The Council has asked for pictures. These will not calm anybody.' },
          { when: ['choice', 'neighbours', 'kept_dark'], text: 'The Council believes that you are mending a reactor.' },
        ],
        options: [
          {
            id: 'both',
            label: 'Somebody on each plate, both halves at once',
            need: ['team', '>=', 2],
            why: 'It takes somebody in each tower.',
            check: { skill: 'craft', diff: -1, tags: ['tech'], harm: 'light', apart: true },
            on: {
              success: { text: 'Under {lead}\'s hands the near half stops trembling and turns white. The tram slides on to the end of it, and the first crate falls out of the door.', fx: [['pay', 'supply', 0.7]], goto: 'south' },
              failure: { text: '{lead} gives it too much. The light flares, throws {lead} off the plate, and comes back a metre narrower.', goto: 'late' },
            },
          },
          {
            id: 'north',
            label: 'All here, and stretch this half across',
            check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'light', price: 'strain' },
            on: {
              success: { text: '{lead} feeds the whole tower into one plate. Sixty floors go dark, one by one, and with each the light creeps out a little further, until it touches the tram.', fx: [['pay', 'supply', 1.2]] },
              failure: { text: 'The light reaches the tram. The return current reaches {lead}, through both gloves.' },
            },
          },
          {
            id: 'rules',
            label: 'All study the wall behind the plate',
            check: { skill: 'lore', diff: 0, tags: ['ruin'] },
            on: {
              success: { text: 'It is a count of crossings. Every evening for a thousand years somebody stood on each plate, {lead} works out. Then comes one evening when somebody stood on this one until morning.', fx: [['pay', 'insight', 1]] },
              failure: { text: 'The wall lights up to help {lead} read. It was built for other eyes, and has no idea what it is doing to these.' },
            },
          },
        ],
      },
      south: {
        text: 'From the far tower you cannot see the near one. The tram rocks between you, and the two halves of the bridge flicker out of step. Out of this plate runs a cable as thick as an arm, over the edge and across the gap, towards the others.',
        options: [
          {
            id: 'knock',
            label: 'Send a pulse down the cable',
            check: { skill: 'lore', diff: -1, tags: ['tech'], harm: 'light', apart: true },
            on: {
              success: { text: 'Three pulses out. A long nothing. Then three come back, the halves begin to beat together, and the tram runs home on solid light with every door open.', fx: [['pay', 'supply', 1.1]] },
              failure: { text: 'The answer comes back stronger than it was sent. {lead} is still holding the cable.' },
            },
          },
          {
            id: 'count',
            label: 'Count to three hundred, and switch on',
            then: { text: 'The two of you turn out to be one second apart. The tram tips, and half its cargo goes to the street, two hundred metres down. The other half is yours.', fx: [['pay', 'supply', 0.45]] },
          },
        ],
      },
      late: {
        text: 'The near half is back, thin and shaking. The tram has tipped, and crates are sliding out of it one at a time, and take six seconds to reach the street. There is still the plate on this side, and a cable that runs across to the other.',
        options: [
          {
            id: 'knock',
            label: 'Pulse the cable, and try once more',
            check: { skill: 'lore', diff: -1, tags: ['tech'], harm: 'light', apart: true },
            on: {
              success: { text: 'One pulse for go. What is left of the bridge holds for nine seconds, and the tram needs eight.', fx: [['pay', 'supply', 0.7]] },
              failure: { text: 'One pulse for go. The bridge goes. {lead} gets both hands back inside the tower with nothing to spare.' },
            },
          },
          {
            id: 'silt',
            label: 'Go down and collect what has fallen',
            then: { text: 'Not much survives two hundred metres. You pick through it until dark, while the stump of light overhead goes on flickering at the tower opposite.', fx: [['pay', 'supply', 0.4]] },
          },
        ],
      },
    },
    variants: [
      {
        text: 'Every evening, at the same minute, the tower lights a bridge, and the bridge gets halfway. Two hundred metres up it ends in a clean edge, waiting for its other half from the tower opposite. A loaded tram has been hanging in the gap since the last time both came on. Each half has a plate to stand on.',
        also: [
          { when: ['choice', 'neighbours', 'told'], text: 'The Council has asked for pictures. These will not calm anybody.' },
        ],
        swap: ['north', {
          id: 'oil',
          label: 'Wire both plates to one switch',
          check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'light', price: 'strain' },
          on: {
            success: { text: 'One foot now lights both halves, and they meet without a seam. In the tower opposite the windows come on, floor after floor, as if somebody had been told to expect you.', fx: [['pay', 'supply', 1.2]] },
            failure: { text: 'The far plate wakes up first, and asks the near one for everything it has missed. {lead} is the shortest way there.' },
          },
        }],
      },
      {
        text: '{victim} puts one boot on the plate, and two hundred metres of nothing turn into road. It is made of light, it takes your weight, and it stops exactly halfway to the next tower. Beyond the edge hangs a tram with its cargo still strapped in. The other half would need somebody over there, on a second plate.',
        also: [
          { when: ['choice', 'neighbours', 'kept_dark'], text: 'The Council believes that you are mending a reactor.' },
        ],
        swap: ['north', {
          id: 'push',
          label: 'Walk out to the edge and haul',
          check: { skill: 'force', diff: 0, tags: ['hazard'] },
          on: {
            success: { text: 'From above the bridge is white. From on it you see straight down. {lead} gets a line on the tram, looks at nothing else, and pulls until it comes.', fx: [['pay', 'supply', 1.1]] },
            failure: { text: 'The bridge is solid for anyone who does not hurry. The tram comes loose, and {lead} hurries.' },
          },
        }],
      },
    ],
  },

  {
    id: 'grn_key',
    title: 'The way she walked',
    biomes: ['drowned'],
    tags: ['ruin', 'tech'],
    text: 'This vault has no lock. In front of it is a strip of floor, and the floor knows how its owner walked. Step on it and her last prints light up beside your own: three feet, a long stride, a slight limp. They come out of the vault and turn left. Inside, something is still drawing power.',
    also: [
      { when: ['relic', 'church_key'], text: 'There is a key in your vault at home that has outlived its door. This is the reverse.' },
    ],
    options: [
      {
        id: 'cast',
        label: 'Build a frame that walks like her',
        check: { skill: 'craft', diff: 0, tags: ['ruin', 'tech'] },
        on: {
          success: { text: 'Three struts, two hinges, and the limp in the right place. The frame takes four steps, the floor glows, and the vault opens for somebody who left eight centuries ago.', fx: [['pay', 'supply', 1]] },
          failure: { text: 'The frame gets the third step wrong. The floor that knows its owner also knows what to do about everybody else.' },
        },
      },
      {
        id: 'spare',
        label: 'Follow the prints and see where she went',
        check: { skill: 'lore', diff: 1, tags: ['ruin'], harm: 'light' },
        on: {
          success: { text: 'Eleven streets, no hesitation, up to a dead transit platform. Her destination still glows on the board, seven symbols, one way. She was carrying something heavy, says {lead}, and she stopped once to look back.', fx: [['pay', 'insight', 0.6], ['chords', 1]] },
          failure: { text: 'By the sixth street {lead} is limping, and cannot stop. The floor has begun to light up under {lead} in threes.' },
        },
      },
      {
        id: 'wall',
        label: 'Cut in through the wall instead',
        then: { text: 'The wall heals behind the torch, so somebody has to stand in the gap while the rest empty the room. You take it in turns. It squeezes.', fx: [['pay', 'supply', 0.5], ['strain', 'lead', 1], ['strain', 'other', 1]] },
      },
    ],
    variants: [
      {
        text: 'The whole street remembers. Wherever you tread, old footprints glow for a moment beside yours, thousands of them, three-toed, in a hurry, all going one way. Only one set comes out of the vault on the corner, and its door reacts when you cross them. It opens to a walk, then, and the walk was hers.',
        also: [
          { when: ['relic', 'church_key'], text: 'There is a key in your vault at home that has outlived its door. This is the reverse.' },
        ],
        swap: ['wall', {
          id: 'small',
          label: 'Leave the vault, and do the small doors',
          then: { text: 'The small doors open for anyone, and close again after forty seconds. Nineteen rooms, nineteen sprints, and in every room the lights come on and a voice says the same two words.', fx: [['pay', 'supply', 0.5], ['strain', 'lead', 1], ['strain', 'other', 1]] },
        }],
      },
      {
        text: 'The vault says no. It says it in light, across the floor, every time one of you steps up to it, and then it shows you what it was hoping for: a line of prints from three narrow feet, one of them dragging a little. Its owner left eight hundred years ago. It has kept the power on.',
        swap: ['cast', {
          id: 'wax',
          label: 'Learn to walk the way she did',
          check: { skill: 'craft', diff: 0, tags: ['ruin', 'tech'] },
          on: {
            success: { text: 'Twelve kilos on the left hip, and a third foot on a pole. {lead} limps four steps as somebody else, and the door opens and turns up the heating.', fx: [['pay', 'supply', 1]] },
            failure: { text: 'Three steps are perfect. At the fourth the floor asks {lead} something, politely, and then less politely.' },
          },
        }],
      },
    ],
  },

  // ---- bone fields: skeletons the size of towns, with their own weather and their own tenants ----

  {
    id: 'grn_boots',
    title: 'Answered',
    biomes: ['reef'],
    tags: ['beast', 'medical'],
    text: 'Something in the great rib has answered {victim}\'s radio. The bone splits, and out swims a calf, as long as an arm, clear as glass, moving through thin air as if it were deep. It has been alive for three minutes and is already growing dim. It is trying to get inside the radio.',
    also: [
      { when: ['flag', 'grn_calf'], text: 'The last one went into our gate and did not come out. The night crew still watches the water.' },
    ],
    options: [
      {
        id: 'hat',
        label: 'Give it power and find out what it needs',
        check: { skill: 'lore', diff: -1, tags: ['medical', 'beast'], harm: 'strain' },
        on: {
          success: { text: 'It drains two battery packs, turns over slowly in the air, and folds itself up into a hard dark seed. {lead} finds a pulse in it: one beat an hour. It can wait.', fx: [['pay', 'insight', 0.8], ['deed', 'mercy']] },
          failure: { text: 'Two packs, four, and it goes on getting dimmer. {lead} leaves the radio on for a long time after it has stopped answering.', fx: [['deed', 'mercy']] },
        },
      },
      {
        id: 'run',
        label: 'Run with it to the gate',
        check: { skill: 'force', diff: -1, tags: ['hazard', 'beast'] },
        on: {
          success: { text: '{lead} runs the whole way with it wound round one arm, humming on the radio\'s frequency. It goes into the standing water like a thrown knife. At the base nobody sees it come out.', fx: [['pay', 'insight', 1.1], ['deed', 'mercy'], ['flag', 'grn_calf']] },
          failure: { text: 'It weighs nothing and pulls like a kite. {lead} goes down on the last slope, and it swims on alone towards the gate, dimmer and dimmer, and is not there any more.', fx: [['deed', 'mercy']] },
        },
      },
      {
        id: 'eggs',
        label: 'Cut a dozen more out of the bone',
        check: { skill: 'craft', diff: 0, tags: ['ruin'] },
        on: {
          success: { text: '{lead} saws out twelve dark seeds in their sockets, every one of them ticking. The one that hatched goes out while nobody is looking at it.', fx: [['pay', 'insight', 1.3], ['deed', 'desecration']] },
          failure: { text: 'The rib has been under load since the animal fell. {lead} saws through the one part that was keeping it quiet.', fx: [['deed', 'desecration']] },
        },
      },
    ],
    variants: [
      {
        text: '{victim} calls in a routine position report, and forty metres of dead bone reply. Then the rib cracks from the inside. What comes out is all fins and light, as long as an arm, and it swims straight through the air to {victim}\'s radio and presses itself against the battery. It is fading as you watch.',
        also: [
          { when: ['flag', 'grn_calf'], text: 'The last one went into our gate and did not come out. The night crew still watches the water.' },
        ],
        swap: ['hat', {
          id: 'tea',
          label: 'Give it all your power, and go cold',
          then: { text: 'Heaters off, lamps off. It circles the battery packs until they are flat, and folds up into a seed. By its last light you can see how many there are in this rib. Thousands.', fx: [['pay', 'insight', 0.5], ['strain', 'lead', 1], ['strain', 'other', 1], ['deed', 'mercy']] },
        }],
      },
      {
        text: 'The skeleton you are standing in is four kilometres long. The animal looking at {victim} is as long as an arm. It has just hatched out of a rib, transparent, swimming in the empty air, because somebody switched on a radio. It lives on current. It has used up nearly all it was born with getting here.',
      },
    ],
  },

  {
    id: 'grn_lids',
    title: 'Warm-blooded',
    biomes: ['reef'],
    tags: ['beast', 'stealth'],
    text: 'The inside of the skull is tiled from floor to dome with flat pale animals, overlapping like slates. Something glints beneath them: ship parts, whole hulls\' worth, carried in and kept. {victim} breathes out. Where the warm air touches the wall, two hundred of them lift their edges and turn to face it.',
    options: [
      {
        id: 'sun',
        label: 'Cross at noon, when bone is blood-warm',
        check: { skill: 'scout', diff: -1, tags: ['stealth', 'beast'] },
        on: {
          success: { text: 'At noon the whole skull is at thirty-seven degrees, and so is {lead}. They ripple and settle while {lead} slides hull plates out from under them, one warm thing among ten thousand.', fx: [['pay', 'supply', 1]] },
          failure: { text: 'A cloud crosses the eye socket. The bone cools by a few degrees, and {lead} is the warmest thing in the room.' },
        },
      },
      {
        id: 'grab',
        label: 'Rush the biggest piece and tear it loose',
        check: { skill: 'force', diff: 0, tags: ['beast'], harm: 'heavy' },
        on: {
          success: { text: '{lead} has a drive housing off the wall and rolling before the first of them lets go. Behind it the entire dome comes down in one sheet, a second late.', fx: [['pay', 'supply', 1.2]] },
          failure: { text: 'They do not bite. They cover. It takes everybody to peel {lead} out, layer by layer, and the last layer has to be cut.' },
        },
      },
      {
        id: 'dark',
        label: 'Switch off your heating and crawl in',
        then: { text: 'At two degrees they take you for rock. You work until nobody can close a hand. One of them settles on {other}\'s back, and has to be left there until it is bored.', fx: [['pay', 'supply', 0.6], ['strain', 'all', 1]] },
      },
    ],
    variants: [
      {
        text: 'A ship\'s nameplate, polished until it shines. A row of turbine blades, sorted by length. Somebody has made a collection in here, inside a skull the size of a stadium, and you are admiring it when the wall it hangs on opens ten thousand edges and leans towards the heat of your lamps.',
        swap: ['grab', {
          id: 'pegs',
          label: 'Lower a heater in at the far end',
          check: { skill: 'craft', diff: 0, tags: ['beast'] },
          on: {
            success: { text: '{lead} feeds the heater in through the ear. Ten thousand animals pour across the dome towards it, and the wall they leave behind is solid metal.', fx: [['pay', 'supply', 1.1]] },
            failure: { text: 'The heater burns out after four minutes. {lead} had allowed for ten.' },
          },
        }],
      },
      {
        text: 'This skull has a climate. Every few minutes cold air drops from the crown to the floor, and as it passes, the walls lie flat: they are alive, ten thousand thin pale animals side by side, and they turn towards anything warm. Behind them, wedged into the bone, is the best part of a wrecked ship.',
        swap: ['sun', {
          id: 'behind',
          label: 'Move only when the cold air falls',
          check: { skill: 'scout', diff: -1, tags: ['stealth', 'beast'] },
          on: {
            success: { text: 'Each time the cold comes down they flatten, and {lead} moves. Six falls of air to get in, seven to get out with a full pack.', fx: [['pay', 'supply', 1]] },
            failure: { text: 'The seventh fall of air is warm. Even in here the weather can change.' },
          },
        }],
      },
    ],
  },

  {
    id: 'grn_ear',
    title: 'Six thousand skies',
    biomes: ['reef'],
    tags: ['ruin'],
    text: 'The eye has outlasted the animal. It lies in its socket like a fallen observatory, a clear lens twenty metres across, and in it, layer under layer, hangs every sky the creature ever swam through. The top one has too many stars in it. To see the deepest you would have to break it open.',
    also: [
      { when: ['choice', 'clog', 'cut'], text: 'You have cut something up before to learn how old it was. It was a shoe.' },
      { when: ['choice', 'clog', 'saved'], text: 'There is a shoe at home that you would not let anybody cut.' },
    ],
    options: [
      {
        id: 'split',
        label: 'Break it open and read every layer',
        check: { skill: 'force', diff: -1, tags: ['ruin'] },
        on: {
          success: {
            text: 'It parts with a crack that rolls round the skull and comes back. Six thousand skies lie open to the air, already clouding over. Now and then there is one without a single star in it.',
            also: [{ when: { any: [['choice', 'overdue', 'told'], ['choice', 'overdue', 'secret'], ['choice', 'overdue', 'shown']] }, text: 'You know now what those are.' }],
            fx: [['pay', 'insight', 1.2], ['deed', 'desecration']],
          },
          failure: { text: 'It has been under tension since the day it formed. All of that comes out at once, on the side where {lead} is holding the wedge.', fx: [['deed', 'desecration']] },
        },
      },
      {
        id: 'lamp',
        label: 'Shine a laser through and read it whole',
        check: { skill: 'lore', diff: 1, tags: ['ruin'], harm: 'light' },
        on: {
          success: {
            text: 'The skies come up on the bone behind it, one by one, and {lead} calls out the names of stars that are gone. Some are black from edge to edge. The black ones come at even intervals.',
            also: [{ when: { any: [['choice', 'overdue', 'told'], ['choice', 'overdue', 'secret'], ['choice', 'overdue', 'shown']] }, text: 'You know now what those are.' }],
            fx: [['pay', 'insight', 1.2], ['deed', 'scholarship']],
          },
          failure: { text: '{lead} finds the last thing it ever saw. It was very close, it was looking back, and now it is on the wall, forty metres high.' },
        },
      },
      {
        id: 'rubbing',
        label: 'Photograph the top layers and leave it whole',
        then: { text: 'You get the last forty years of its life. In every one of them there are fewer stars along the same edge of the sky.', fx: [['pay', 'insight', 0.45]] },
      },
    ],
    variants: [
      {
        text: 'It is night in the socket, and noon everywhere else. The stars in there are sharp and steady, and there are far too many of them. You are looking into the eye of a thing that has been dead for an age, twenty metres of clear lens, which kept each sky it ever saw in a layer of its own.',
        also: [
          { when: ['choice', 'clog', 'cut'], text: 'You have cut something up before to learn how old it was. It was a shoe.' },
        ],
        swap: ['rubbing', {
          id: 'hum',
          label: 'Send seven pulses in, and see what returns',
          then: { text: 'Six come straight back. You wait, long enough for somebody to start packing. Then the seventh arrives, from much deeper down, and a little louder than you sent it.', fx: [['pay', 'insight', 0.5], ['echo', 1]] },
        }],
      },
      {
        text: '"That is not a reflection," says {victim}. In the great clear lens under the brow of the skull there are stars, thousands more than hang over this planet. The eye laid down one layer for every year it was open, each with a sky in it, and it was open for six thousand years. The oldest lie at the centre.',
        swap: ['split', {
          id: 'core',
          label: 'Drill one thin core through every layer',
          check: { skill: 'craft', diff: 0, tags: ['ruin', 'tech'] },
          on: {
            success: { text: '{lead} draws out a rod as thin as a finger with six thousand nights in it, end to end. Held up to the light, it sparkles. Here and there it does not.', fx: [['pay', 'insight', 1.1]] },
            failure: { text: 'The drill goes in smoothly as far as the first black layer. There it stops dead, and {lead} goes on turning.' },
          },
        }],
      },
    ],
  },

  {
    id: 'grn_spine',
    title: 'Storm in the ribs',
    biomes: ['reef'],
    tags: ['hazard', 'ruin'],
    nodes: {
      start: {
        text: 'There is a thunderstorm inside the ribcage, and it never leaves. Every strike runs down the spine, and the spine transmits: four clean tones, and then three bursts of noise, where the great vertebrae have slipped out of contact. Seven clean ones would be an address.',
        also: [
          { when: ['role', 'listener'], text: 'Your signals officer has stopped walking, and is holding up four fingers, then seven.' },
          { when: ['lasting', 'promise'], text: 'You have given the Stillwrights your word about noise.' },
        ],
        options: [
          {
            id: 'dig',
            label: 'Lever the nearest vertebra back into place',
            check: { skill: 'force', diff: -2, tags: ['hazard'], harm: 'light', price: 'strain' },
            on: {
              success: { text: 'Forty tonnes of bone drop home. The next strike runs straight through, and a fifth tone comes up out of the static, clear and very loud.', fx: [['pay', 'insight', 0.7], ['echo', 1]], goto: 'three' },
              failure: { text: 'The bar slips between two strikes. The third strike finds the bar.' },
            },
          },
          {
            id: 'study',
            label: 'Leave it broken, and work from four',
            check: { skill: 'lore', diff: 0, tags: ['ruin'], harm: 'light' },
            on: {
              success: { text: '{lead} models the entire spine from the four notes it can still give. It was never a voice. These animals crossed between stars by listening for the gates.', fx: [['pay', 'insight', 1]] },
              failure: { text: '{lead} lays a hand on the bone to feel how long it is between strikes. Not as long as it was.' },
            },
          },
        ],
      },
      three: {
        text: 'Five tones, and you no longer need a radio to hear them. The storm has drifted closer, as if to look. The next gap was made on purpose: somebody has driven steel wedges between the bones, to keep this thing quiet, and has oiled them since.',
        options: [
          {
            id: 'rags',
            label: 'Knock the wedges out',
            check: { skill: 'force', diff: 0, tags: ['hazard'], price: 'strain' },
            on: {
              success: { text: 'The wedges leave like shells. The sixth tone arrives in everybody\'s teeth, and higher up the spine, in the bone, a window lights up.', fx: [['pay', 'insight', 0.6], ['echo', 1]], goto: 'four' },
              failure: { text: 'The first wedge comes out easily. It was holding back the other five.' },
            },
          },
          {
            id: 'three_is_fine',
            label: 'Stop at five',
            then: { text: 'You lever the fifth vertebra out again, and the static closes over the gap. The storm goes back to its usual end of the ribcage.' },
          },
        ],
      },
      four: {
        text: 'Six. The storm stands directly overhead now, and every tool you carry has begun to hum. The last gap is right under the skull, and people live in it: a hatch, a lamp, five faces, pale lines round their necks where the collars were. They wedged this spine open so that the Reign would never hear it.',
        options: [
          {
            id: 'family',
            label: 'Get them out, and let it close',
            check: { skill: 'force', diff: 2, tags: ['hazard'], price: 'strain' },
            on: {
              success: { text: '{lead} holds the gap on one shoulder while five people crawl out underneath. The spine says all seven, once. Then they help {lead} to force it open again.', fx: [['pay', 'insight', 0.5], ['chords', 1], ['echo', 1]] },
              failure: { text: 'The bone begins to close with a child still inside. {lead} gets in its way.' },
            },
          },
          {
            id: 'four_is_fine',
            label: 'Stop at six',
            then: { text: 'Six tones and a gap. A hand comes out of the hatch, palm towards you, and stays there until you have put the wedges back.' },
          },
        ],
      },
    },
    variants: [
      {
        text: 'Lightning again, and again it does not go to ground. It runs the length of the backbone over your heads, vertebra by vertebra, and your radio picks up four clean tones and three bursts of static. Three of the great bones have slipped apart. Without the gaps there would be seven, and seven is an address.',
        also: [
          { when: ['lasting', 'promise'], text: 'You have given the Stillwrights your word about noise.' },
        ],
        swap: ['study', {
          id: 'sing',
          label: 'Transmit the missing three yourselves',
          check: { skill: 'lore', diff: 0, tags: ['lattice'], harm: 'light' },
          on: {
            success: { text: 'The first guess is wrong, and the second makes the ribs groan. At the third the whole storm stops for a breath, and {lead} writes it down with a shaking hand.', fx: [['pay', 'insight', 1.1], ['echo', 1]] },
            failure: { text: 'One guess is nearly right. The entire spine leans into it, and so does the lightning.' },
          },
        }],
      },
      {
        text: 'Somebody was here before you with a hydraulic press. They got four of the great vertebrae back into line, and now, whenever the storm in the ribcage strikes the spine, those four transmit, one clean tone each. The next three only crackle. The press is still standing under the fifth. Beside it lies one glove.',
        swap: ['dig', {
          id: 'shovel',
          label: 'Take over the press and finish the fifth',
          check: { skill: 'force', diff: -2, tags: ['hazard'], harm: 'light', price: 'strain' },
          on: {
            success: { text: 'Eleven strokes, and the fifth bone drops into line. The next strike goes straight through it, and the static in your ears turns into a single held tone.', fx: [['pay', 'insight', 0.7], ['echo', 1]], goto: 'three' },
            failure: { text: 'The press was live. {lead} had been wondering about the glove.' },
          },
        }],
      },
    ],
  },

  // ---- salt terraces: brine boiling off in a vacuum, and the people in suits who work it ----

  {
    id: 'grn_weighed',
    title: 'What you breathed',
    biomes: ['salt'],
    tags: ['trade', 'law'],
    text: 'The inner door of the airlock has shut behind you. The outer one has not opened. Between them sits a keeper in white ceramic, reading a gauge. For seven hours you have breathed air that these works have kept going for centuries. The lithium you cut is out there on the sled. The keeper names a price.',
    also: [
      { when: ['done', 'collateral'], text: 'The last people who put a figure on one of you sent a receipt.' },
      { when: { all: [['done', 'the_bill'], { not: ['done', 'collateral'] }] }, text: 'You have been sent a longer bill than this one.' },
    ],
    options: [
      {
        id: 'haggle',
        label: 'Bargain, on as little breath as possible',
        check: { skill: 'accord', diff: 1, tags: ['trade', 'talk'], harm: 'light', price: 'strain' },
        on: {
          success: { text: '{lead} speaks slowly, breathes shallowly, and lets the pauses do the work. The needle barely stirs. The keeper watches it with something close to respect, and takes a third off.', fx: [['pay', 'supply', 1.3]] },
          failure: { text: 'Arguing uses air. {lead} argues well, and at length, and the keeper simply lets the pressure in the lock go down to match.' },
        },
      },
      {
        id: 'pay',
        label: 'Pay in full, from your own cylinders',
        then: { text: 'The needle climbs by the width of a hair. The keeper lays a glove on the gauge, as one might touch a face, and the outer door opens.', fx: [['toll', 0.45], ['pay', 'supply', 1], ['deed', 'trade']] },
      },
      {
        id: 'sweat',
        label: 'Bill them for the water you breathed out',
        check: { skill: 'lore', diff: 2, tags: ['law'], harm: 'normal' },
        on: {
          success: { text: 'Every breath left water in their filters, says {lead}, and on this plain water costs more than air. The keeper does the sum twice, and then opens the valve marked with what the works owe.', fx: [['pay', 'supply', 1.4]] },
          failure: { text: 'There is a rule for that. Whoever disputes the air waits outside it. The outer door opens before {lead}\'s helmet is quite sealed.' },
        },
      },
    ],
    variants: [
      {
        text: 'There is frost on the ceiling of the lock, a hand thick. It is breath, the keeper explains: everybody\'s, back to the first shift, and it all goes round again. You have used seven hours of it. Your lithium is waiting outside on the sled, the outer door is shut, and there is the matter of the price.',
        also: [
          { when: ['done', 'collateral'], text: 'The last people who put a figure on one of you sent a receipt.' },
        ],
        swap: ['haggle', {
          id: 'check',
          label: 'Ask to test the gauge',
          check: { skill: 'craft', diff: 1, tags: ['tech', 'trade'], harm: 'light', price: 'strain' },
          on: {
            success: { text: 'It reads low, {lead} finds, and has done for two hundred years. They have a third more air than they ever dared to use. The keeper sits very still, and then breathes in.', fx: [['pay', 'supply', 1.3], ['deed', 'honesty']] },
            failure: { text: '{lead} has the gauge open when the valve behind it moves, for the first time since it was fitted.' },
          },
        }],
      },
      {
        text: '"Seven hours, all of you, two of them running," says the voice in the airlock. The keeper has read it off a needle. Out here air is the only money there is, and you have spent a good deal of theirs. Through the port in the outer door you can see your sled, loaded with lithium, in hard sunlight.',
        swap: ['haggle', {
          id: 'over',
          label: 'Leave by the service lock instead',
          check: { skill: 'scout', diff: 1, tags: ['stealth'] },
          on: {
            success: { text: 'A floor hatch, a crawl, a hard jump on to the sled. When you look back the keeper is still at the gauge, naming a lower price to an empty lock.', fx: [['pay', 'supply', 1.5], ['deed', 'theft']] },
            failure: { text: 'The service lock has a keeper too. She is about ten years old, and has her hand on the outer valve.', fx: [['deed', 'theft']] },
          },
        }],
      },
    ],
  },

  {
    id: 'grn_hand_wide',
    title: 'Hold the light',
    biomes: ['salt'],
    tags: ['trade', 'talk'],
    text: 'A hundred and forty people in pressure suits stand on the terrace, each holding a mirror, and all the light comes together in one crystal the size of a house. It has to cool evenly or it will shatter, so nobody has lowered their arms for four days. You need a piece of it for the reactor.',
    also: [
      { when: ['done', 'commons'], text: 'You have seen more people than this agree on something. Once.' },
    ],
    options: [
      {
        id: 'agree',
        label: 'Get all of them to turn as one',
        check: { skill: 'accord', diff: 0, tags: ['talk', 'trade'] },
        on: {
          success: { text: '{lead} stands where they can all see, and moves one arm. A hundred and forty beams follow it, off the crystal and out over the plain. It cools without a crack. Then, slowly, they all sit down.', fx: [['pay', 'influence', 1]] },
          failure: { text: 'They follow {lead}\'s arm perfectly. They are still following it when {lead} points to {lead.self}.' },
        },
      },
      {
        id: 'slab',
        label: 'Cut a piece while it is still hot',
        check: { skill: 'craft', diff: 1, tags: ['tech'] },
        on: {
          success: { text: '{lead}\'s wire goes through in seven seconds. The crystal rings, on a plain without air, and everybody hears it through the soles of their boots.', fx: [['pay', 'supply', 1.1], ['echo', 1]] },
          failure: { text: 'A flaw runs on ahead of the wire. One whole face of the crystal lets go, white hot, on {lead}\'s side.' },
        },
      },
      {
        id: 'pinch',
        label: 'Relieve them one by one, for splinters',
        then: { text: 'You hold each mirror for one minute while its owner lies flat on the salt. A hundred and forty minutes, a hundred and forty splinters, and nobody on the team can raise an arm.', fx: [['pay', 'supply', 0.5], ['strain', 'lead', 1], ['strain', 'other', 1], ['deed', 'trade']] },
      },
    ],
    variants: [
      {
        text: 'You came over the ridge towards what looked like a second sun, on the ground. It is a crystal, tall as a house, and a hundred and forty suited figures are keeping it alight with mirrors. If one beam slips it cracks. They are in their fourth day. Reactor-grade, says {victim}, if there is any way to get a piece.',
        swap: ['pinch', {
          id: 'sweep',
          label: 'Carry coolant down the line, for splinters',
          then: { text: 'Every suit on the terrace is close to boiling. You go along the line and back with the coolant hose, eleven times, never once stepping into a beam.', fx: [['pay', 'supply', 0.5], ['strain', 'lead', 1], ['strain', 'other', 1], ['deed', 'trade']] },
        }],
      },
      {
        text: 'One mirror has started to shake. On this terrace that matters: there are a hundred and forty of them, held by hand, and together they keep a single great crystal hot until it is ready to cool. This is the fourth day of five. The boy with the shaking mirror is looking straight ahead. You came to buy a piece.',
        swap: ['slab', {
          id: 'new_step',
          label: 'Build frames to hold the mirrors',
          check: { skill: 'craft', diff: 1, tags: ['tech', 'hazard'] },
          on: {
            success: { text: '{lead} drills a hundred and forty posts into the salt. One after another the mirrors are set down, and the light does not move. People stand about looking at their own hands.', fx: [['pay', 'supply', 1.2]] },
            failure: { text: 'The first post goes in crooked. Its beam slides off the crystal, across the terrace, and over {lead}.' },
          },
        }],
      },
    ],
  },

  {
    id: 'grn_uncle',
    title: 'Shift nine',
    biomes: ['salt'],
    tags: ['talk', 'medical'],
    nodes: {
      start: {
        text: '"Shift nine, all well, coming up." At the end of every shift the voice arrives from deep inside the salt, and the whole crew stops work to answer it. She has been saying it for four hundred years. Next month the cutters reach her, and nobody is willing to be at the controls.',
        also: [
          { when: { all: [['room', 'loft'], ['lost', '>', 0]] }, text: 'On your own memorial deck there is a light for each of yours. The lights do not talk.' },
          { when: ['choice', 'remainder', 'quoted'], text: 'You keep a dead scholar alive yourselves, by quoting them on the record. Nobody on the team smiles.' },
        ],
        options: [
          {
            id: 'ask',
            label: 'Ask them what she is waiting to hear',
            check: { skill: 'accord', diff: 0, tags: ['talk'] },
            on: {
              success: {
                text: 'The oldest takes the microphone. "Shift nine, you are relieved." The voice stops halfway through its next word. When they cut her out there is a white disc in her glove, and they give it to you.',
                also: [{ when: ['met', 'saltmothers'], text: 'You have seen one before. It is somebody\'s hour at the wheel.' }],
                fx: [['pay', 'influence', 0.7], ['relic', 'spring_token']],
              },
              failure: { text: '"As long as she is coming up, she is not dead," says the youngest. {lead} looks for an answer to that. The voice has one: all well, coming up.' },
            },
          },
          {
            id: 'look',
            label: 'Read the rest of her suit\'s signal first',
            check: { skill: 'lore', diff: 0, tags: ['medical'], harm: 'strain' },
            on: {
              success: { text: 'Under the voice runs a second channel: pulse, pressure, one door. {lead} goes through her last hour twice, to be certain, and then asks for the oldest of the crew.', goto: 'lunch' },
              failure: { text: 'There is something underneath the voice. {lead} turns it up before knowing what it is, on the open channel. It is knocking.', goto: 'frightened' },
            },
          },
          {
            id: 'window',
            label: 'Clear the salt to her visor, and stop',
            then: { text: 'It costs you two cutting lasers. At the end of the shift there is a face behind clear crystal, and when the voice comes they turn towards it to answer.', fx: [['toll', 0.25], ['pay', 'influence', 0.7]] },
          },
        ],
      },
      lunch: {
        text: 'They have always believed that she was left behind, and everything here is built on it: nobody goes out alone, nobody is ever not answered. The signal says that she shut the pressure door herself, from her own side, and that thirty-nine people walked out because of it.',
        options: [
          {
            id: 'tell',
            label: 'Tell them who closed the door',
            check: { skill: 'accord', diff: -3, tags: ['talk'] },
            on: {
              success: {
                text: 'The oldest is quiet for so long that {lead} checks the radio. Then she walks to the cutter and starts it herself. In the glove there is a white disc, and you are to have it.',
                also: [{ when: ['met', 'saltmothers'], text: 'You have seen one before. It is somebody\'s hour at the wheel.' }],
                fx: [['pay', 'influence', 0.5], ['relic', 'spring_token']],
              },
              failure: { text: '"Then they heard it close," says the oldest, "and they went on walking." {lead} had hoped that nobody would think of that.' },
            },
          },
          {
            id: 'write',
            label: 'Leave them the recording, and go',
            then: { text: 'You are on the ridge when the shift ends. The voice says what it always says. For the first time in four hundred years they answer it with something else.', fx: [['pay', 'influence', 0.5]] },
          },
        ],
      },
      frightened: {
        text: 'Nobody moves. It goes on beneath the voice, even and slow, somebody\'s fist on the inside of a door. They had always been told that it was quick.',
        options: [
          {
            id: 'mend',
            label: 'Find out what the knocking means',
            check: { skill: 'accord', diff: 2, tags: ['talk'] },
            on: {
              success: {
                text: '"Count it," says {lead}. Thirty-nine, a pause, and thirty-nine again. She was counting the others out. The oldest starts the cutter, and what was in her glove is yours.',
                fx: [['pay', 'influence', 0.5], ['relic', 'spring_token']],
              },
              failure: { text: 'Whatever {lead} says next, the knocking goes on underneath it.' },
            },
          },
          {
            id: 'lamp',
            label: 'Give them a filter for it, and go',
            then: { text: 'One of your signal processors takes the knocking out, and they thank you. That night, on an open channel, you hear somebody switch it off to listen.', fx: [['toll', 0.25], ['pay', 'influence', 0.55]] },
          },
        ],
      },
    },
    variants: [
      {
        text: 'At the end of the shift they count themselves back in. Thirty-nine voices, and then a gap, and then a fortieth, from somewhere inside the salt: "All well, coming up." She was buried four hundred years ago, and her suit has never stopped reporting. The cutters will reach her next month. This morning the whole crew refused to start them.',
        also: [
          { when: ['choice', 'remainder', 'quoted'], text: 'You keep a dead scholar alive yourselves, by quoting them on the record. Nobody on the team smiles.' },
        ],
        swap: ['window', {
          id: 'plate',
          label: 'Stand in her place for one count',
          then: { text: 'Thirty-nine voices, and then one of yours. The salt says its line as well, a second later. Nobody thanks you. Nobody lets go of your arm, either.', fx: [['pay', 'influence', 0.4]] },
        }],
      },
      {
        text: 'Every working channel on this plain is kept free for one minute, at the end of every shift. You find out why when a woman\'s voice says that shift nine is all well and coming up. She is eighty metres inside the salt, and has been for four centuries. They have stopped cutting, because they are nearly through to her.',
        also: [
          { when: { all: [['room', 'loft'], ['lost', '>', 0]] }, text: 'On your own memorial deck there is a light for each of yours. The lights do not talk.' },
        ],
        swap: ['ask', {
          id: 'cut',
          label: 'Cut the last metres yourselves',
          check: { skill: 'craft', diff: 0, tags: ['ruin'] },
          on: {
            success: {
              text: '{lead} takes off the last of it with a hot wire and opens the suit radio. The voice stops. All over the plain people are breathing on an open channel. What she was holding, they give to you.',
              also: [{ when: ['met', 'saltmothers'], text: 'You have seen one before. It is somebody\'s hour at the wheel.' }],
              fx: [['pay', 'influence', 0.7], ['relic', 'spring_token']],
            },
            failure: { text: 'Whatever pressure buried her is still in there behind the last few centimetres, and has been waiting just as long.' },
          },
        }],
      },
    ],
  },

  {
    id: 'grn_swept',
    title: 'Where shadows stay',
    biomes: ['salt'],
    tags: ['stealth', 'talk'],
    text: 'Every shadow that has ever fallen on this terrace is still there. The salt takes them like film: haulers, sleds, something with wings, each a grey outline where it stood. In the middle are ninety blocks of fuel salt, unguarded. Whoever goes to fetch one will be on record for ten thousand years.',
    also: [
      { when: ['choice', 'standing', 'unsigned'], text: 'You once refused to put your name to a single sheet of paper.' },
    ],
    options: [
      {
        id: 'walk',
        label: 'Walk out in full sunlight and ask',
        check: { skill: 'accord', diff: 0, tags: ['talk', 'trade'], harm: 'strain' },
        on: {
          success: { text: '{lead} stops in the middle, opens both hands, and holds still until it takes. On the far edge a figure in a mirrored suit reads the new shadow, and waves the sled in.', fx: [['pay', 'supply', 1], ['deed', 'honesty']] },
          failure: { text: '{lead} hesitates halfway. The salt records that too: one shadow with too many arms, all of them pointing at the blocks.' },
        },
      },
      {
        id: 'rope',
        label: 'Go in on a line, during the eclipse',
        check: { skill: 'scout', diff: 1, tags: ['stealth', 'climb'] },
        on: {
          success: { text: 'For eleven minutes the next planet covers the sun. {lead} goes down the line, works by touch, and is back on the ridge before the terrace can see again.', fx: [['pay', 'supply', 1.5], ['deed', 'theft']] },
          failure: { text: 'The sun comes round the edge of the planet early. {lead} is on the line with a block under each arm, and on this terrace always will be.', fx: [['deed', 'theft']] },
        },
      },
      {
        id: 'sweep',
        label: 'Work a shift for them in the glare',
        then: { text: 'You scrape spent salt from sunrise until your air runs low. By then your shadows are all over the upper terrace, bent double, and nobody here will ever ask who you are.', fx: [['pay', 'supply', 0.75], ['strain', 'lead', 1], ['strain', 'other', 1], ['deed', 'trade']] },
      },
    ],
    variants: [
      {
        text: '{victim} lifts one foot off the salt, and the shadow of the boot stays behind. So have all the others: a whole plain of grey figures, lying where the sun once put them, some with loads, two of them fighting. In the middle, with a wide clear margin round it, stands an unguarded stack of fuel salt.',
        swap: ['sweep', {
          id: 'leave',
          label: 'Leave something better in their place',
          then: { text: 'A cutting laser and a full tool case, and your own shadows beside them, standing upright with nothing in their hands. Here that is a signed contract.', fx: [['toll', 0.35], ['pay', 'supply', 0.8], ['deed', 'trade']] },
        }],
      },
      {
        text: 'Ninety blocks of fuel salt, enough to run an outpost for a year, and nothing between you and them but light. The terrace under it is sensitive. It has kept the outline of everybody who ever crossed, and at the edge a figure in a mirrored suit is reading them on hands and knees. It has seen you.',
        swap: ['walk', {
          id: 'barefoot',
          label: 'Lay down your weapons and walk over',
          check: { skill: 'accord', diff: 0, tags: ['talk', 'trade'], harm: 'strain' },
          on: {
            success: { text: 'The reader studies the shadows you left with the weapons, and then the ones without. It has been a long time, says the voice in your helmets, since anybody sent both. Take what you came for.', fx: [['pay', 'supply', 1], ['deed', 'honesty']] },
            failure: { text: 'Without a rifle {lead}\'s shadow is only a person with raised arms. The terrace has a great many of those. The reader looks at them, and shuts the lock.' },
          },
        }],
      },
    ],
  },
];
