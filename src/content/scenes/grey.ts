// Glass desert, ice world, storm mesas, derelict forge and derelict ship: four encounters each.
import type { Encounter } from '../../core/types.ts';

// What these scenes remember, and which one reads it later:
//   gry_flash    you let the unfinished second finish      the next standing shield
//   gry_runner   you took the warm stone from the runner   the next runners in the ice
//   gry_course   you gave a wreck a false position         the next ship that asks
//   gry_survey   you slipped the Captain your hull survey  the next morning's orders
//   gry_aside    you stepped back for the wardens          the next five on the gantry

export const encounters: Encounter[] = [
  // ---- glass desert: ground that was melted in one second, and what that second left behind ----

  {
    id: 'gry_single_file',
    title: 'Down is north',
    biomes: ['glass'],
    tags: ['hazard', 'stealth'],
    text: 'Flat ground, and down is north. The blast that melted this desert in one second left a weight at its centre, and past the last marker things fall towards it sideways. Nine Unbound hang from a cable stretched across level glass, with a cargo pod below them. Their anchor is working loose.',
    also: [
      { when: ['choice', 'runaways', 'sheltered'], text: 'The fifth one on the cable knows the patch on your sleeve. "You took my sister in," she says.' },
    ],
    options: [
      {
        id: 'awning',
        label: 'Melt them a second anchor into the glass',
        check: { skill: 'craft', diff: 0, tags: ['hazard'], harm: 'light' },
        on: {
          success: { text: 'The glass takes the bolt like wax and sets round it. Nine people climb home across flat ground, hand over hand, and open the pod where things stay put.', fx: [['pay', 'supply', 1.1], ['deed', 'mercy']] },
          failure: { text: 'The new anchor holds for a minute, then leaves with a plate of desert. {lead} slides thirty metres across level ground before the safety line bites. The pod goes on falling, north, for hours.' },
        },
      },
      {
        id: 'take',
        label: 'Slip down past them and empty the pod',
        check: { skill: 'scout', diff: 1, tags: ['stealth', 'hazard'], harm: 'light' },
        on: {
          success: { text: '{lead} goes down the blind side with the lamp off and comes back up heavy. Nine people feel the cable lighten. None of them has a hand free to do anything about it.', fx: [['pay', 'supply', 1.5], ['deed', 'theft']] },
          failure: { text: 'A boot slips, and the whole cable swings. A hand closes on {lead}\'s air hose, and a voice asks, quite calmly, whose cargo that is.', fx: [['deed', 'theft']] },
        },
      },
      {
        id: 'turns',
        label: 'Take their places on the cable in turns',
        then: { text: 'Nobody here has rested for thirty hours. You hang in pairs over an empty horizon while they sleep on the level. When their relief arrives with a winch, they pay for every hour.', fx: [['pay', 'supply', 0.7], ['strain', 'lead', 1], ['strain', 'other', 1], ['deed', 'mercy']] },
      },
    ],
    variants: [
      {
        text: 'Somebody has dropped a wrench, and it is still falling: along the ground, past your boots, faster and faster towards the middle of the desert. You follow it to the edge of the strike. Nine Unbound are hanging there from a cable laid across flat glass. A cargo pod swings below them, and the anchor has begun to crack.',
        swap: ['take', {
          id: 'buy',
          label: 'Buy the pod as it hangs',
          then: { text: 'Their leader names a price with her cheek against the glass, and it is low. The pod goes over to your line, and nine people climb out on a cable that has stopped creaking.', fx: [['toll', 0.35], ['pay', 'supply', 0.95], ['deed', 'trade']] },
        }],
      },
      {
        text: '"Do not step over the marker," says the woman on the cable. She is lying on flat ground, holding on with both hands, and her lamp hangs out straight towards the horizon. Eight more hang below her, then a cargo pod. When this desert melted, something stayed behind at the centre, and it pulls. The anchor may last an hour.',
        also: [
          { when: ['choice', 'runaways', 'sheltered'], text: 'The fifth of them has a Carillon ration tin on his belt. He taps it, once, so that you see it.' },
        ],
        swap: ['turns', {
          id: 'drag',
          label: 'Haul the pod up to where down is down',
          check: { skill: 'force', diff: 0, tags: ['hazard'] },
          on: {
            success: { text: 'Every metre the pod weighs a little less. For the last two it weighs nothing, and tries to pass {lead}. Behind it nine people let go of the cable, one by one, and stand.', fx: [['pay', 'supply', 1.2], ['deed', 'mercy']] },
            failure: { text: 'It comes halfway and stops. So does {lead}, underneath it, holding up a ton and a half on a perfectly flat plain until the others get a line round both.', fx: [['deed', 'mercy']] },
          },
        }],
      },
    ],
  },

  {
    id: 'gry_thin_end',
    title: 'The unfinished second',
    biomes: ['glass'],
    tags: ['hazard', 'tech'],
    text: 'Everything here melted in one second, except a circle forty metres wide. A shield still stands over it, and the flash is still on the shield: white fire, motionless, waiting for a gap. Inside you can see a paved yard and an open supply bunker. Travellers have kept it running with their own power cells. The newest is fading.',
    also: [
      { when: ['flag', 'gry_flash'], text: 'The last one you met has finished. There is a crater inside the crater now.' },
    ],
    options: [
      {
        id: 'cool',
        label: 'Bleed the fire off into the desert',
        check: { skill: 'craft', diff: 0, tags: ['tech', 'hazard'], harm: 'light' },
        on: {
          success: { text: '{lead} sinks thirty cables and lets that second out a thread at a time. All night the plain glows to the horizon. At dawn the shield goes out by itself, with nothing left to stop.', fx: [['pay', 'supply', 1]] },
          failure: { text: 'One cable takes all of it. The light goes past {lead} without a sound, and the yard is gone before the sound arrives.' },
        },
      },
      {
        id: 'snap',
        label: 'Break the shield from behind the ridge',
        check: { skill: 'scout', diff: -1, tags: ['hazard'] },
        on: {
          success: { text: 'One shot at the failing cell, and the second finishes. The yard turns to glass like everything else. But the bunker was built for exactly this, and its lower level is still cold.', fx: [['pay', 'supply', 1.2], ['echo', 2], ['deed', 'desecration'], ['flag', 'gry_flash']] },
          failure: { text: 'The ridge is not thick enough. For an instant {lead} can see straight through it. When the light has gone the bunker is a smooth place on the ground.', fx: [['echo', 2], ['deed', 'desecration'], ['flag', 'gry_flash']] },
        },
      },
      {
        id: 'blanket',
        label: 'Wire in one of your own power cells',
        then: { text: 'The fire steps back from the yard by a hand\'s width. Under the junction box is a locker, filled by the others who stopped here, for whoever would do the same.', fx: [['toll', 0.15], ['pay', 'supply', 0.7]] },
      },
    ],
    variants: [
      {
        text: 'There is a road in there. Forty metres of road, with a kerb, under a shield, in a desert that was melted in one second. The flash never got in. It is still pressed against the outside, white and perfectly still. Strangers have kept the shield alive, one power cell after another, and beside the road a bunker stands open.',
        swap: ['cool', {
          id: 'bury',
          label: 'Bury it in sand, and vent it slowly',
          check: { skill: 'craft', diff: 0, tags: ['tech', 'hazard'], harm: 'light' },
          on: {
            success: { text: 'Ten metres of sand and one narrow chimney. For two days a column of white light stands over the desert. On the third morning {lead} walks in along the road.', fx: [['pay', 'supply', 1]] },
            failure: { text: 'The sand melts faster than {lead} can heap it. The chimney closes over, and the second looks for another way out.' },
          },
        }],
      },
      {
        text: 'Eleven power cells from eleven worlds are wired to one shield, each left by somebody passing through. The shield covers a yard and an open bunker. Against the outside of it, frozen, stands the flash that turned the rest of this desert to glass. It only needs a gap. There is an empty socket, and the lights are dimming.',
        also: [
          { when: ['flag', 'gry_flash'], text: 'The last one you met has finished. There is a crater inside the crater now.' },
        ],
        swap: ['blanket', {
          id: 'fence',
          label: 'Leave a warning beacon, and measure the fire',
          then: { text: 'The beacon will talk for two hundred years. Meanwhile {victim} holds a probe to the fire and takes a reading nobody has ever been able to take: the moment itself, standing still.', fx: [['toll', 0.15], ['pay', 'insight', 0.7]] },
        }],
      },
    ],
  },

  {
    id: 'gry_pinhole',
    title: 'Dust that moves',
    biomes: ['glass'],
    tags: ['lattice', 'tech'],
    text: 'No wind, and the dust is moving. It crawls over the glass, gathers into lines, and draws a figure ten metres wide, all loops, perfectly sharp. A minute later it breaks up and draws another. Seven figures, a pause, the same seven. Something under this desert is sounding a gate address, and the ground is its loudspeaker.',
    also: [
      { when: ['silent', '>=', 1], text: 'The pause is longer than it needs to be. It is waiting for somebody to answer.' },
    ],
    options: [
      {
        id: 'lens',
        label: 'Tune the glass until the figures hold still',
        check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'strain' },
        on: {
          success: { text: '{lead} loads the plate with sample weights, gram by gram, until every line is as thin as a hair. Seven figures, seven symbols. {other} sends them back, and the dust agrees.', fx: [['pay', 'insight', 0.6], ['chords', 1]] },
          failure: { text: 'One weight too many. The plate cracks from edge to edge, the note drops, and the dust lies down and is dust.' },
        },
      },
      {
        id: 'ridge',
        label: 'Follow the lines to where they start',
        check: { skill: 'scout', diff: 0, tags: ['climb', 'hazard'], harm: 'light' },
        on: {
          success: { text: 'Every figure leans a little to the west. Two fused ridges further on {lead} finds the source: a mast of dark alloy, sixty metres down in clear glass, with one light on it.', fx: [['pay', 'insight', 1.3]] },
          failure: { text: 'The far side of the ridge hums at a pitch that gets into the legs. {lead} loses the lines, and then the way down.' },
        },
      },
      {
        id: 'wider',
        label: 'Film three rounds, and move on',
        then: { text: 'You have all seven, blurred at the edges. The lab will argue about the fourth for a week. As you leave, the dust closes over your footprints first.', fx: [['pay', 'insight', 0.5]] },
      },
    ],
    variants: [
      {
        text: '{victim} drops a handful of grit to test the footing, and the grit walks away. It joins a line of dust, the line joins a curve, and a figure ten metres wide lies finished on the glass. Then it dissolves and becomes the next. There are seven, repeating: the symbols of a gate, drawn by something deep under your boots.',
        swap: ['lens', {
          id: 'smaller',
          label: 'Cut a smaller plate, and try again',
          check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'strain' },
          on: {
            success: { text: 'On a plate the size of a hatch the lines come up needle sharp. {lead} copies seven figures no bigger than a hand, and two are not what the large ones seemed to say.', fx: [['pay', 'insight', 0.6], ['chords', 1]] },
            failure: { text: 'The small plate has one note of its own and will not be talked out of it. {lead} cuts three more before the calling stops for the day.' },
          },
        }],
      },
      {
        text: 'From the ridge it looks like writing. Close up it is dust, walking across bare glass with no wind to push it, drawing one enormous figure after another. Seven of them, a rest of forty seconds, the same seven again. The whole desert is humming an address, very low, and your fillings hum with it.',
        also: [
          { when: ['silent', '>=', 1], text: 'Forty seconds is how long a gate waits for a reply. You have had reason to time that, lately.' },
        ],
        swap: ['wider', {
          id: 'trace',
          label: 'Walk every line with markers until dark',
          then: { text: 'Two of you run the curves with survey markers, seven kilometres in all, each figure gone before it is finished. By dark you have it in pieces, and in the right order.', fx: [['pay', 'insight', 0.7], ['strain', 'lead', 1], ['strain', 'other', 1]] },
        }],
      },
    ],
  },

  {
    id: 'gry_crack',
    title: 'Soft ground',
    biomes: ['glass'],
    tags: ['hazard', 'medical'],
    face: 'longtow',
    text: 'Centuries after it melted, this stretch has still not set. A Longtow lander stands in it up to the hatch, sinking a hand\'s width an hour. "My reactor keeps the glass soft," says the pilot on the radio. "If I stop the reactor, I freeze. I have had time to consider this." His cargo is still aboard.',
    also: [
      { when: ['treaty', 'longtow'], text: '"Our pact has a clause about salvage," he adds. "I would prefer not to reach it."' },
    ],
    options: [
      {
        id: 'drill',
        label: 'Rig a loop to draw off the heat',
        check: { skill: 'craft', diff: -1, tags: ['tech', 'hazard'], harm: 'light' },
        on: {
          success: { text: '{lead} runs a coolant loop out to cold ground, and round the hull the glass goes from orange to grey. It sets. He climbs out through the roof and divides what he carried.', fx: [['pay', 'supply', 0.9], ['deed', 'mercy'], ['opinion', 'longtow', 4, 'cooled the ground under one of ours']] },
          failure: { text: 'The loop bursts and boils. {lead} gets the pilot out by the roof with smoke coming off both of them, and the lander goes under with its lights on.', fx: [['deed', 'mercy']] },
        },
      },
      {
        id: 'crawl',
        label: 'Cross the soft glass and fetch him',
        check: { skill: 'scout', diff: 0, tags: ['hazard'] },
        on: {
          success: { text: 'It carries anybody who does not stand still. {lead} crosses at a flat run. The pilot comes back the same way, with a crate in every limb that he is not running on.', fx: [['pay', 'supply', 1.2], ['deed', 'mercy'], ['opinion', 'longtow', 4, 'crossed the soft glass for one of ours']] },
          failure: { text: 'It carries {lead}. It does not carry two. They come the last ten metres on their stomachs, on a rope, and the cargo stays in the desert.', fx: [['deed', 'mercy']] },
        },
      },
      {
        id: 'pack',
        label: 'Have him send the cargo across first',
        then: { text: 'Crate by crate it comes over on a cable. By the last one the glass is level with the hatch. Then you fetch him. He thanks you, and mentions the order.', fx: [['pay', 'supply', 0.8], ['opinion', 'longtow', -8, 'asked for the cargo first']] },
      },
    ],
    variants: [
      {
        text: 'Only the top third of the ship is left. Round it the desert glows a dull orange, and every few minutes it lets the hull down a little further. In the hatch sits a Longtow pilot with four arms folded, next to his cargo. His own reactor is melting the ground. Without it the cold would have him by evening.',
        swap: ['drill', {
          id: 'melt',
          label: 'Quench the glass with your coolant',
          check: { skill: 'craft', diff: -1, tags: ['tech', 'hazard'], harm: 'light' },
          on: {
            success: { text: '{lead} empties the tanks in one long arc. The glass screams, turns white, and holds. The pilot steps out on it, testing it with each limb in turn, and starts unloading.', fx: [['pay', 'supply', 0.9], ['deed', 'mercy'], ['opinion', 'longtow', 4, 'cooled the ground under one of ours']] },
            failure: { text: 'Cold on hot, and the crust bursts. {lead} and the pilot come out together on one line. Behind them the lander goes down with everything he had.', fx: [['deed', 'mercy']] },
          },
        }],
      },
      {
        text: '"I advise against coming closer," says the radio. The Longtow it belongs to is standing on the roof of his lander, and the lander is standing in molten glass, at a slight angle. The angle is new. He can leave his reactor on and sink, or turn it off and freeze. The cargo hatch is still clear.',
        also: [
          { when: ['met', 'longtow'], text: 'He addresses you as Carillon before you have said a word. News travels, even from there.' },
        ],
        swap: ['crawl', {
          id: 'poles',
          label: 'Bridge the gap with your shelter panels',
          check: { skill: 'craft', diff: 0, tags: ['hazard'] },
          on: {
            success: { text: 'Each panel floats for about a minute. {lead} lays them one ahead of the other, and the pilot and the best of his cargo are across before the first has finished burning.', fx: [['pay', 'supply', 1.2], ['deed', 'mercy'], ['opinion', 'longtow', 4, 'built a road out for one of ours']] },
            failure: { text: 'The last panel goes under edge first. {lead} has the pilot by a strap, and no longer has anything to stand on. The rope does the rest.', fx: [['deed', 'mercy']] },
          },
        }],
      },
    ],
  },

  // ---- ice world: things frozen between one step and the next ----

  {
    id: 'gry_brick',
    title: 'Mid-step',
    biomes: ['rime'],
    tags: ['hazard', 'stealth'],
    text: 'Sixty people are running through the ice, and have been for nine thousand years. It took them between one step and the next: tall, long-handed, all facing the same way. The one in front clasps a small warm stone to her chest. Round it the ice has never closed. When you lean in, you see that her fingers are soft.',
    also: [
      { when: ['flag', 'gry_runner'], text: 'You have met runners like these before. The one who led those is as hard as the rest of them now.' },
    ],
    options: [
      {
        id: 'brick',
        label: 'Take the warm stone from her hands',
        check: { skill: 'scout', diff: 1, tags: ['stealth', 'hazard'], harm: 'light' },
        on: {
          success: { text: 'The fingers open more easily than they should. Frost crosses the hollow behind {lead}, and has reached her face before you are out of the tunnel. The stone stays warm all the way home.', fx: [['pay', 'supply', 0.4], ['relic', 'warm_brick'], ['deed', 'theft'], ['flag', 'gry_runner']] },
          failure: { text: 'As the stone moves, the ice moves. It shuts on {lead}\'s wrist like a lock. You push the stone back between her hands, and only then does it let go.', fx: [['deed', 'theft']] },
        },
      },
      {
        id: 'wall',
        label: 'Cut out the loads they were carrying',
        check: { skill: 'craft', diff: 0, tags: ['tech', 'hazard'], harm: 'light' },
        on: {
          success: { text: '{lead} cuts along the grain, a thumb\'s width from a sleeve, from a heel. The packs come out whole. They had brought enough for a very long journey, and used a day of it.', fx: [['pay', 'supply', 1]] },
          failure: { text: 'This ice has been under load since they stopped. It lets go in one sheet. When {lead} is dug out, the runners stand where they stood, and the tunnel is gone.' },
        },
      },
      {
        id: 'names',
        label: 'Scan every face, and take nothing',
        then: { text: 'It takes a night. The scanner finds charts, instruments, and nobody looking back. In the one who leads them it finds a heartbeat. One, in the whole of the night.', fx: [['pay', 'insight', 0.55]] },
      },
    ],
    variants: [
      {
        text: '{victim} reaches out for balance and is holding somebody\'s hand. It sticks out of the ice, long, with a joint too many, and it is warm. Behind it stand sixty people caught in mid-step, all running the same way. The first has a small stone pressed to her chest, and round it a hollow full of mild air.',
        also: [
          { when: ['choice', 'clog', 'left'], text: 'You left something where it lay once before. The argument sounds the same this time.' },
        ],
        swap: ['names', {
          id: 'sledge',
          label: 'Dig out the vehicle they were running from',
          check: { skill: 'force', diff: 0, tags: ['hazard'] },
          on: {
            success: { text: '{lead} breaks through to a tracked carrier, doors open, still in gear. The stores have not been touched. The roof has been opened from outside, by something that did not use the hatch.', fx: [['pay', 'supply', 1.3]] },
            failure: { text: 'Above the vehicle the ice is newer, and thin, and there is a space under it. {lead} finds the space.' },
          },
        }],
      },
      {
        text: 'The scanner says sixty statues, and then it gives a temperature. They stand in the ice wall with one foot lifted, stopped halfway through a step. Against the chest of the first is a small warm stone. It has kept a hollow clear around her for nine thousand years. There are tears on her face, and they are wet.',
        also: [
          { when: ['flag', 'gry_runner'], text: 'You have met runners like these before. The one who led those is as hard as the rest of them now.' },
        ],
        swap: ['wall', {
          id: 'door',
          label: 'Thaw a passage to the last three runners',
          check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'light' },
          on: {
            success: { text: 'The last three were carrying for everybody. {lead} brings out sealed canisters one by one, backing away past the faces, and what is in them might have been packed this morning.', fx: [['pay', 'supply', 1]] },
            failure: { text: 'The melt freezes again behind {lead}, as clear as air. It takes the others a moment to see that {lead} is inside the wall now, and knocking.' },
          },
        }],
      },
    ],
  },

  {
    id: 'gry_mitten',
    title: 'Twenty minutes of moon',
    biomes: ['rime'],
    tags: ['hazard'],
    nodes: {
      start: {
        text: 'When the moon comes over, the ice opens. Its pull splits this glacier to the root, twice a day, for twenty minutes, and in the crack hangs the flank of a ship, three cargo bays deep. Then the moon moves on and the walls come together again. The plating round the first bay has been bitten flat.',
        also: [
          { when: ['kit', 'pry_bars'], text: 'Somebody once tried to hold the gap open with a steel jack like yours. It is as thin as foil now.' },
        ],
        options: [
          {
            id: 'crate',
            label: 'Pull what you can from the first bay',
            check: { skill: 'force', diff: -2, tags: ['hazard'], harm: 'light' },
            on: {
              success: { text: 'A locker tears off its mounts and swings out on the line. Two bays further down, something has begun to blink.', fx: [['pay', 'supply', 0.65]], goto: 'twelve' },
              failure: { text: 'The locker jams in the hatch with {lead} on the wrong side of it, and the wall gives its first groan. You bring out {lead}, and nothing else.' },
            },
          },
          {
            id: 'saw',
            label: 'Cut one container loose and winch it up',
            check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'light' },
            on: {
              success: { text: '{lead} cuts only where the hull is already strained, and leaves the last of it to the ice. The container is on the surface with four minutes to spare.', fx: [['pay', 'supply', 1]] },
              failure: { text: 'The cutter is still running when the wall touches the hull. {lead} abandons it and comes up the line with the gap closing at boot height.' },
            },
          },
        ],
      },
      twelve: {
        text: '"Twelve minutes," says {other}. The moon has passed the top of the crack, and the light on the ice has gone from white to blue. The second bay stands open, stacked to the roof with sealed cases. From the third, a long way down, comes that slow blink. The ship has noticed that somebody is here.',
        options: [
          {
            id: 'stove',
            label: 'Strip the second bay',
            check: { skill: 'force', diff: 0, tags: ['hazard'], harm: 'light' },
            on: {
              success: { text: 'Case after case goes up the line. You can touch both walls with your elbows now, and the blinking is faster.', fx: [['pay', 'supply', 0.7]], goto: 'four' },
              failure: { text: 'The stack comes down all at once. {lead} is quick, and the cases are quicker, and by the time the bay is clear there is only time left to climb.' },
            },
          },
          { id: 'enough', label: 'Enough. Climb out now', then: { text: 'The crack shuts behind the last of you with a boom that travels for kilometres. Under your feet something goes on blinking, until the ice is too thick to see it.' } },
        ],
      },
      four: {
        text: 'Four minutes. You are standing sideways, because there is no room left to stand any other way. The third bay holds a single capsule, as long as a person, lit from inside. {other} thinks the blinking is a countdown. By the wear on the lamp, it has started again at every moon for a thousand years.',
        options: [
          {
            id: 'sledge',
            label: 'Go in and bring out the capsule',
            check: { skill: 'force', diff: 1, tags: ['hazard'] },
            on: {
              success: { text: '{lead} drags it clear with ice scraping both shoulders. It is a lifeboat, stocked for one, and never used. The blinking stopped as soon as a hand was laid on it.', fx: [['pay', 'supply', 1]] },
              failure: { text: 'The hatch buckles as {lead} reaches for the handle. You haul {lead} up by the harness through a gap that would not pass a helmet a moment later. The light is still on down there.' },
            },
          },
          { id: 'go', label: 'Leave it, and climb', then: { text: 'From above you watch the gap become a line, and the line disappear. At the next moon it will open, and count again, for whoever comes.' } },
        ],
      },
    },
    variants: [
      {
        text: 'Deep under the glacier something goes off like a cannon, and a blue gap runs past your feet to the horizon. It happens whenever the moon goes over, and it lasts twenty minutes. In the gap a ship is wedged on its side, three cargo bays one below the other. Its hull shows how often the ice has closed.',
        swap: ['saw', {
          id: 'mirror',
          label: 'Jack the gap open with hull beams',
          check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'light' },
          on: {
            success: { text: 'Four beams, and a glacier leaning on them. They buy {lead} six minutes more than the moon allows, singing as they bend, and you are out before the song stops.', fx: [['pay', 'supply', 1]] },
            failure: { text: 'The first beam goes like a gunshot, and the others do not wait for their turn. {lead} is already on the wall by then, climbing, with nothing in hand.' },
          },
        }],
      },
      {
        text: '{victim} has timed it by the moon: nineteen minutes and fifty seconds from the first crack to the last. In between, the glacier stands open, and you can climb down to a ship that has been frozen in it for a thousand years. It has three cargo bays, each deeper than the one before. The deepest has a light on.',
        swap: ['crate', {
          id: 'chop',
          label: 'Kick in the first hatch, and grab',
          check: { skill: 'force', diff: -2, tags: ['hazard'], harm: 'light' },
          on: {
            success: { text: 'The cold has made the hatch as brittle as a plate. {lead} goes through it boot first, and starts passing out cases.', fx: [['pay', 'supply', 0.65]], goto: 'twelve' },
            failure: { text: 'The hatch breaks, and so does the ledge in front of it. {lead} stops at the end of the line, looking down at how far the crack goes.' },
          },
        }],
      },
    ],
  },

  {
    id: 'gry_car',
    title: 'The cable that goes up',
    biomes: ['rime'],
    tags: ['climb', 'tech'],
    nodes: {
      start: {
        text: 'A black cable rises out of the ice and does not come down anywhere. The scanner follows it for two hundred kilometres and gives up. A lift car is locked to its foot. Two kilometres above you hangs a supply platform, with its lamps burning, and beside it the clamp that holds the car.',
        options: [
          {
            id: 'split',
            label: 'One climbs to the clamp, the rest ride',
            need: ['team', '>=', 2],
            why: 'Somebody has to be at each end.',
            check: { skill: 'force', diff: -1, tags: ['climb'], harm: 'light', apart: true },
            on: {
              success: { text: '{lead} is a lamp on the cable, then a spark, then nothing. An hour later the clamp lets go, with a thud you feel through the floor of the car.', fx: [['pay', 'supply', 0.7]], goto: 'moving' },
              failure: { text: '{lead} reaches the clamp with hands that will no longer close, and gets it open most of the way.', goto: 'halfway' },
            },
          },
          {
            id: 'stairs',
            label: 'Everybody climbs the service rungs',
            check: { skill: 'force', diff: 0, tags: ['climb'], harm: 'light' },
            on: {
              success: { text: 'Two kilometres, hand over hand, while the glacier turns into a map of itself. {lead} sets the pace and lets nobody look up. The platform is stocked for a crew of twenty.', fx: [['pay', 'supply', 1.1]] },
              failure: { text: 'The rungs were spaced for longer arms. High up {lead} misses one, and the safety line gives back most of the day\'s climb.' },
            },
          },
          {
            id: 'winch',
            label: 'Feed the car from your own cells',
            check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'light' },
            on: {
              success: { text: '{lead} finds the right pair of contacts by the sound they make. The car wakes, shakes off a ton of ice, and pulls the clamp open by itself.', fx: [['pay', 'supply', 1.1]] },
              failure: { text: 'The car takes everything at once. The cells go white, the car climbs ten metres and drops nine, and {lead} is standing in the door.' },
            },
          },
        ],
      },
      moving: {
        text: 'You rise, smoothly, and then less smoothly, and faster. Ice comes off the car in sheets. The sky outside has darkened, and there are stars in it, at noon. In twelve seconds the platform will pass the door. If you miss it, there is no other stop on the scanner. The brake is a lever as long as an arm.',
        options: [
          {
            id: 'brake',
            label: 'Ease the brake on before the platform',
            check: { skill: 'craft', diff: -1, tags: ['tech', 'hazard'], harm: 'light', apart: true },
            on: {
              success: { text: 'It howls from the top of the scale to the bottom, and stops with the door a hand\'s width from the platform. {lead} does not let go of the lever for some time.', fx: [['pay', 'supply', 1]] },
              failure: { text: 'The lever comes back with nothing on the end of it. The car finds its own way to stop, against the underside of the platform, and half the stores go over the edge.' },
            },
          },
          { id: 'ride', label: 'Strap in, and trust the end stop', then: { text: 'There is one, and you hit it at a speed nobody reads out. Much of what stood on the platform is on the ice now. The cable hums for an hour.', fx: [['pay', 'supply', 0.45], ['strain', 'other', 1]] } },
        ],
      },
      halfway: {
        text: 'A kilometre up, in cloud, the car stops. The clamp has let go by halves: one drive wheel grips the cable, and the other spins free. At every gust you slip by a finger\'s width. Through the floor window there is nothing to see, and rather a lot of it.',
        options: [
          {
            id: 'grease',
            label: 'Climb out and seat the loose wheel',
            check: { skill: 'craft', diff: -1, tags: ['tech', 'climb'], harm: 'light', apart: true },
            on: {
              success: { text: '{lead} rides the last kilometre outside, boots against the housing, leaning on the wheel to keep it true. The platform lights brighten as you come up to them.', fx: [['pay', 'supply', 0.8]] },
              failure: { text: 'The wheel bites without warning, with {lead}\'s sleeve in it, and the car runs the wrong way. It sets you down where you started, slowly, which is the best of it.' },
            },
          },
          { id: 'coats', label: 'Throw out weight until it climbs', then: { text: 'Spare cells, the tool chest, the floor plates nobody is standing on. With each one the car creeps higher, and you wait, and never hear it land.', fx: [['toll', 0.2], ['pay', 'supply', 0.6]] } },
        ],
      },
    },
    variants: [
      {
        text: 'It could be a crack in the sky: one black line, dead straight, from the ice to the top of everything. Up close it is a cable as thick as a house, pulled tight. A lift car waits at its foot, held by a clamp on a platform two kilometres above. The stores on that platform are still lit.',
        swap: ['winch', {
          id: 'cut',
          label: 'Strip the car until it can lift',
          check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'light' },
          on: {
            success: { text: 'Doors, walls, roof. What finally slips the clamp is a floor with a motor under it and people holding on to each other, and it climbs very well.', fx: [['pay', 'supply', 1.1]] },
            failure: { text: 'It becomes light enough while {lead} is still underneath, unbolting. It goes up a metre, reconsiders, and comes down.' },
          },
        }],
      },
      {
        text: 'Every thirty seconds the cable gives a tug, as if somebody at the other end were checking that it is still attached. It leaves the ice beside you and goes straight up, past a lit supply platform at two kilometres, and on, until the instruments lose it. The lift car at its foot is locked. The clamp is up there.',
        swap: ['stairs', {
          id: 'cable',
          label: 'Climb the cable between two tugs',
          check: { skill: 'force', diff: 0, tags: ['climb'], harm: 'light' },
          on: {
            success: { text: 'It lies still for thirty seconds, and that is when you move. {lead} counts, and stops, and counts, for five hours, until there is a platform to roll on to.', fx: [['pay', 'supply', 1.1]] },
            failure: { text: 'One tug comes early. {lead} is between two holds when the whole cable jumps, and the line takes up its slack a long way down.' },
          },
        }],
      },
    ],
  },

  {
    id: 'gry_tins',
    title: 'What the frost wants',
    biomes: ['rime'],
    tags: ['hazard', 'tech'],
    text: 'The frost on the depot wall has turned towards {victim}. Every needle, all at once, like filings to a magnet. When {victim} breathes out it grows by a finger\'s length. There are forty sealed crates in this room, and between them, upright, an empty suit, white to the visor. The frost has finished with whoever wore it.',
    options: [
      {
        id: 'sort',
        label: 'Draw it off with a heat lamp',
        check: { skill: 'craft', diff: -1, tags: ['tech'], harm: 'light' },
        on: {
          success: { text: '{lead} walks the lamp slowly along the far wall, and the frost follows it like a crowd. Behind its back the others empty the room, breathing into their sleeves.', fx: [['pay', 'supply', 1]] },
          failure: { text: 'It drains the lamp in two seconds. Then it turns, every needle, and the next warmest thing in the room is {lead}.' },
        },
      },
      {
        id: 'crates',
        label: 'Run in and out before it reaches you',
        check: { skill: 'force', diff: 0, tags: ['hazard'], harm: 'light' },
        on: {
          success: { text: 'It is fast, but it has to grow, and {lead} only has to run. The last crate comes out with white ferns across the lid, still reaching.', fx: [['pay', 'supply', 1.3]] },
          failure: { text: 'It goes for the breath first. Halfway back {lead} stops, one glove white to the wrist, and has to be pulled out by the belt.' },
        },
      },
      {
        id: 'thaw',
        label: 'Feed it your fuel, and walk past',
        then: { text: 'You set the fuel burning in the far corner. The frost pours over it and builds, all night, something tall, with limbs. You carry out what you can, and nobody shines a light on it.', fx: [['toll', 0.25], ['pay', 'supply', 0.75]] },
      },
    ],
    variants: [
      {
        text: '{victim} wipes the depot window, and the frost comes back while the glove is still there, in the shape of a hand. Then it reaches. Inside stand forty sealed crates, under white needles as long as knives, all leaning towards the window and the warmth behind it. Somebody\'s empty suit is standing in the aisle.',
        swap: ['thaw', {
          id: 'shut',
          label: 'Weld the door, and leave a warning',
          then: { text: 'You paint it in every script you know. One needle comes home in a cold flask. In the lab it points, day and night, at whoever is running a fever.', fx: [['pay', 'insight', 0.6], ['deed', 'honesty']] },
        }],
      },
      {
        text: 'There are flowers in your footprints. White ones, sharp as wire, growing out of the warmth your boots have left. They lead to an open depot, and there is the rest of it: frost from floor to roof, with forty sealed crates inside. As you stop in the doorway, every needle in the room swings round to {victim}.',
        swap: ['sort', {
          id: 'leave_metal',
          label: 'Chill your suits, and go in cold',
          check: { skill: 'craft', diff: -1, tags: ['hazard', 'tech'], harm: 'light' },
          on: {
            success: { text: 'At the temperature of the wall you do not exist. {lead} goes first, heaters off, sideways between the needles. None of them stirs, and the crates go out from hand to numb hand.', fx: [['pay', 'supply', 1]] },
            failure: { text: 'Everybody had thought of the suits. Nobody had thought of the battery on {lead}\'s back, and the frost finds it in the dark.' },
          },
        }],
      },
    ],
  },

  // ---- storm mesas: tables of rock above a storm that never ends, and lightning that goes up ----

  {
    id: 'gry_hats',
    title: 'A bolt kept standing',
    biomes: ['storm'],
    tier: [2, 4],
    tags: ['hazard'],
    text: 'Between two pylons stands a bolt of lightning, and it does not go out. It is as thick as a tree, white, upright, and it has been here long enough to wear a hollow in the rock. The stores are behind it. One breaker drops the bolt, and the breaker springs back unless somebody holds it.',
    also: [
      { when: ['kit', 'grazer_coat'], text: 'The stormhide coat has stood up in its bag.' },
    ],
    options: [
      {
        id: 'pole',
        label: 'One holds the breaker down, to the end',
        check: { skill: 'force', diff: -2, tags: ['hazard'], harm: 'grave' },
        on: {
          success: { text: 'The bolt goes into the breaker instead. {lead} holds it, jaw locked, sleeves smoking, until the last crate is past. The light is back before the hand is off the lever.', fx: [['pay', 'supply', 1.6]] },
          failure: { text: '{lead} holds it until everybody is through, and then a moment longer. The bolt stands up again. {lead} does not.' },
        },
      },
      {
        id: 'crawl',
        label: 'Crawl under it between two pulses',
        check: { skill: 'scout', diff: 0, tags: ['hazard'], harm: 'light' },
        on: {
          success: { text: 'It breathes, if you watch: thick, thin, thick. {lead} goes through on the thin, flat in the hollow, and the crates come back the same way on a line.', fx: [['pay', 'supply', 1]] },
          failure: { text: '{lead} has the rhythm right, and then the rhythm changes. For a moment the light is on both sides at once.' },
        },
      },
      {
        id: 'metal',
        label: 'Take only what lies this side of it',
        then: { text: 'Somebody else got this far, and put down what they were carrying. It has lain here for years, a little melted at the corners. They seem to have gone on without it.', fx: [['pay', 'supply', 0.4]] },
      },
    ],
    variants: [
      {
        text: 'Thunder, one unbroken note of it, for the last two kilometres. Then you see why. Lightning goes up from this mesa as it does from all of them, but somebody has caught one bolt between two pylons and kept it. Behind it lies a depot. In front is a breaker on a spring, worn smooth where a hand would go.',
        swap: ['crawl', {
          id: 'post',
          label: 'Raise a third pylon to draw it aside',
          check: { skill: 'force', diff: 0, tags: ['hazard'], harm: 'light' },
          on: {
            success: { text: '{lead} walks the mast upright, hand over hand. The bolt leans over, considers, and steps across. The way is open now, for you and for anybody after you.', fx: [['pay', 'supply', 1], ['deed', 'mercy']] },
            failure: { text: 'It steps across while the mast is still at an angle, and while {lead} still has both hands on it.' },
          },
        }],
      },
      {
        text: '{other} lifts a hand, and there is a blue flame on every finger. Ahead stands the cause: a lightning bolt as tall as a tower, held between two pylons, burning steadily. Thick cables lead from it into the rock. Nobody knows what it feeds. The depot is on the far side, and the only breaker will not stay down alone.',
        also: [
          { when: ['lost', '>=', 1], text: 'There used to be somebody who would have walked straight to that breaker.' },
        ],
        swap: ['metal', {
          id: 'wait',
          label: 'Wait for the bolt to weaken',
          then: { text: 'On the second night it dims for an hour, as lights do when something very large is switched on elsewhere. You go through then. Nobody has slept, and everything tastes of metal.', fx: [['pay', 'supply', 0.75], ['strain', 'all', 1]] },
        }],
      },
    ],
  },

  {
    id: 'gry_three_pulls',
    title: 'The mesa that came loose',
    biomes: ['storm'],
    tags: ['climb', 'hazard'],
    text: 'One of the mesas has come loose. It slides past the edge at walking pace, a slab of rock the size of a town, with the storm flashing underneath it and a Stormherd camp on top. Somebody there is signalling with a lamp. Power, please send power. And then, with both arms: come no closer.',
    also: [
      { when: ['friend', 'shepherds'], text: 'You have been taught that second signal. It means: do not wake her.' },
    ],
    options: [
      {
        id: 'more',
        label: 'Fire a line across, and send power cells',
        then: { text: 'The cells go over, and storm wool and salvage come back along the same line. As the slab moves on, you notice that it is rising and sinking, very slowly, and very evenly.', fx: [['toll', 0.25], ['pay', 'supply', 0.85]] },
      },
      {
        id: 'wind',
        label: 'Put lines on it, and haul it in',
        check: { skill: 'force', diff: -1, tags: ['hazard'], harm: 'light' },
        on: {
          success: { text: 'For a minute a town\'s weight of rock hangs on {lead} and one winch. It touches the edge. They throw you half their stores, cut your lines, and beg you in signs to be quiet.', fx: [['pay', 'supply', 1.1]] },
          failure: { text: 'The line goes tight, and then it goes mad. Whatever carries that slab has felt the pull, and pulls back. {lead} parts company with most of the winch.' },
        },
      },
      {
        id: 'down',
        label: 'Jump across, and see what carries it',
        check: { skill: 'scout', diff: 1, tags: ['climb', 'hazard'], harm: 'light' },
        on: {
          success: { text: 'Under the rim {lead} finds no gap, only hide. The slab lies on the back of a sleeping leviathan. They have lived on her for three generations, and they pay very well for silence.', fx: [['pay', 'supply', 1.6]] },
          failure: { text: '{lead} lands badly, close to the rim, and looks straight down into an eye, closed, as wide as a hangar door. The Stormherds have thrown {lead} back across before it can open.' },
        },
      },
    ],
    variants: [
      {
        text: '{victim} says the ground is moving, and is nearly right: it is the ground next door. A whole mesa is drifting past, close enough to hit with a stone, lightning climbing its flanks. Stormherds are camped on it round a lamp that is almost out. They sign for power. When you step nearer, they all raise their hands: stop.',
        swap: ['wind', {
          id: 'jib',
          label: 'Run the loading ramp out over the gap',
          check: { skill: 'force', diff: -1, tags: ['hazard', 'tech'], harm: 'light' },
          on: {
            success: { text: '{lead} leans on the ramp until it bites. They carry a sick child across to your medical kit, and cargo behind her, all of them on tiptoe. Nobody will say why.', fx: [['pay', 'supply', 1.1], ['deed', 'mercy']] },
            failure: { text: 'The slab rises by a metre and sinks again, as if it had sighed. The ramp goes with it, and {lead} was at the far end of the ramp.' },
          },
        }],
      },
      {
        text: 'On the map there are nine mesas here. You count ten. The tenth is passing from left to right, slowly, with the storm boiling under it and a Stormherd camp along the top. A lamp flashes at you from the tents: cells empty, please send. At once somebody else runs up and throws a blanket over it.',
        also: [
          { when: ['kit', 'rope'], text: 'There are eighty metres of line in the pack. The gap is seventy, and growing.' },
        ],
        swap: ['more', {
          id: 'note',
          label: 'Send a radio across on the first line',
          then: { text: '"Not so loud," says the radio, as soon as they have it. They say what they need, you send it, and they send back more. In the pauses you hear something breathing. It is not them.', fx: [['toll', 0.25], ['pay', 'supply', 0.85]] },
        }],
      },
    ],
  },

  {
    id: 'gry_kite',
    title: 'Come home',
    biomes: ['storm'],
    tags: ['climb', 'stealth'],
    text: 'Something the size of a bus is caught on the spire: a cargo glider, nobody aboard, one wing jammed in the rock, the storm pulling at the other. Its hold is full. In the nose glows the address of a gate. On the open channel a voice keeps calling it by name. "Come home," it says.',
    also: [
      { when: ['choice', 'neighbours', 'kept_dark'], text: 'You have had to decide before who gets told what. The voice sounds as if it would like to know.' },
    ],
    options: [
      {
        id: 'free',
        label: 'Cut the wing loose, and launch it',
        check: { skill: 'force', diff: 0, tags: ['climb', 'hazard'], harm: 'light' },
        on: {
          success: { text: '{lead} gets a shoulder under the wing and gives it to the wind. It drops, catches, and turns towards the voice. An hour later it is back overhead, and lets go a crate for you.', fx: [['pay', 'supply', 1.2], ['deed', 'honesty']] },
          failure: { text: 'The wind takes the wing, and {lead} with it, for about a second and a half. The glider limps off towards the voice. Nobody there will ever learn who freed it.', fx: [['deed', 'honesty']] },
        },
      },
      {
        id: 'bag',
        label: 'Empty the hold before anybody comes',
        check: { skill: 'scout', diff: 1, tags: ['stealth', 'climb'], harm: 'light' },
        on: {
          success: { text: '{lead} works hanging from one hand, lamp off. Without its cargo the glider slips free by itself. "Good," says the voice. "Good. You are very light. What happened to you?"', fx: [['pay', 'supply', 1.5], ['deed', 'theft']] },
          failure: { text: 'There is a camera in the nose, and it turns to look at {lead}. The calling stops. "Please put that back," says the voice, and the hull goes live under {lead}\'s hand.', fx: [['deed', 'theft']] },
        },
      },
      {
        id: 'label',
        label: 'Copy the address, and leave it hanging',
        then: { text: 'Seven symbols, perfectly clear. On the way down you all switch off the open channel, at about the same moment. Behind you the loose wing knocks on the rock.', fx: [['chords', 1], ['pay', 'insight', 0.15]] },
      },
    ],
    variants: [
      {
        text: '"Your left wing is heavy. Come round. Come home." The voice has been on the open channel all morning. Now you see what it is talking to: an unmanned glider, as big as a bus, nose down on a needle of rock above the storm. The hold is packed. In its navigation core glow the seven symbols of a gate.',
        swap: ['bag', {
          id: 'answer',
          label: 'Answer the voice',
          check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'light' },
          on: {
            success: { text: 'A long silence. Then {lead} is talked through eleven switches by the person who built every one of them, and the glider lifts. The voice asks for your names, and repeats each one carefully.', fx: [['pay', 'influence', 1.1], ['deed', 'honesty']] },
            failure: { text: '{lead} says hello. The voice stops, the glider goes dark, and its hold begins to burn, much too close. They have been found by strangers before.' },
          },
        }],
      },
      {
        text: 'Up goes the wing, and down, and each time the storm drives it deeper into the spire. It is a cargo glider, no pilot, no markings, hold full. On the open channel somebody is asking it whether it can still hear her. Behind the cracked glass of the nose its navigation core shows a gate address, seven symbols long.',
        also: [
          { when: ['silent', '>=', 1], text: 'You have called into an open channel like that yourselves, for a gate that did not answer.' },
        ],
        swap: ['free', {
          id: 'pinnacle',
          label: 'Climb the spire, and unhook the wing',
          check: { skill: 'scout', diff: 0, tags: ['climb'], harm: 'light' },
          on: {
            success: { text: 'At the top there is room for one boot. {lead} lifts the wing tip off the rock, and the wind does the rest. The glider circles once, and drops a crate at your feet.', fx: [['pay', 'supply', 1.2], ['deed', 'honesty']] },
            failure: { text: 'The gust that frees the wing comes early, and the wing sweeps the top of the spire clean. The glider flies home. {lead} is at the end of the safety line, a good way down.', fx: [['deed', 'honesty']] },
          },
        }],
      },
    ],
  },

  {
    id: 'gry_lost_property',
    title: 'Nothing reaches the ground',
    biomes: ['storm'],
    tags: ['hazard', 'talk'],
    text: 'Nothing that falls off this mesa reaches the ground. Far down, the air is as thick as metal, and wrecks float in it, hundreds of them, drifting by with lightning on their hulls. An old Unbound diver hunts them with a harpoon winch. Name plates cover his wall. "Next one in ten minutes," he says. "Are you staying?"',
    also: [
      { when: { any: [['choice', 'amerce', 'respected'], ['choice', 'amerce', 'shaken'], ['choice', 'amerce', 'fooled']] }, text: 'One plate carries the seal of Legate Amerce. "Nobody has ever asked about that crew," he says. "Not even her."' },
    ],
    options: [
      {
        id: 'net',
        label: 'Take the second harpoon',
        check: { skill: 'force', diff: 0, tags: ['hazard'], harm: 'light' },
        on: {
          success: { text: 'The line runs out for a full minute before it bites. Then {lead} and the winch bring ninety tons of freighter up out of the lightning, shedding sparks, with its hold still sealed.', fx: [['pay', 'supply', 1.1]] },
          failure: { text: 'The hull rolls, and the line comes home without it. The winch handle meets {lead} on the way past. "Everybody gets one of those," says the diver.' },
        },
      },
      {
        id: 'claim',
        label: 'Ask about the piece he never sells',
        check: { skill: 'accord', diff: 1, tags: ['talk'], harm: 'strain' },
        on: {
          success: { text: 'A thumb-sized alloy seal, the maker\'s name burned away. It came up without a ship. {lead} asks what he thinks it is, and listens for two hours. Then he puts it in {lead}\'s hand.', fx: [['pay', 'insight', 0.4], ['relic', 'umbrella_ferrule']] },
          failure: { text: '{lead} names a fair price. He looks at the small burned seal, and then at {lead}, and puts it away. "You are the fourth to start with the price," he says.' },
        },
      },
      {
        id: 'expired',
        label: 'Strip yesterday\'s wreck with him, all night',
        then: { text: 'He reads out the name over every bunk before he empties it. You carry until dawn, through corridors that are still at the wrong angle. Your share is exact.', fx: [['pay', 'supply', 0.7], ['strain', 'lead', 1], ['strain', 'other', 1]] },
      },
    ],
    variants: [
      {
        text: 'A ship is passing below the edge of the mesa, upside down, with its cabin lights on. It has come by every nineteen days since he was a boy, says the diver at the winch. What falls here never lands. The deep air is too thick, and the wrecks drift in it for ever. He reaches for his harpoon.',
        swap: ['net', {
          id: 'ledge',
          label: 'Go down on the line and board it',
          check: { skill: 'scout', diff: 0, tags: ['climb', 'hazard'], harm: 'light' },
          on: {
            success: { text: 'The pressure squeezes the suit until it creaks. {lead} has four minutes inside, walking on the ceiling, past doors with light under them. The cargo goes up on the line first.', fx: [['pay', 'supply', 1.1]] },
            failure: { text: 'Two kilometres down the visor begins to sing. {lead} is close enough to read the ship\'s name when the suit gives its second warning, and the winch decides.' },
          },
        }],
      },
      {
        text: 'His walls are made of names. Hundreds of riveted plates, each cut from a hull that fell off these mesas and never landed. They float down there, in air as heavy as metal, and an old Unbound diver fishes for them with a harpoon. "I have most of them by now," he says. "Which one did you come for?"',
        also: [
          { when: ['choice', 'clog', 'saved'], text: 'You keep a child\'s wooden shoe behind glass at home. You know what a wall like this is for.' },
        ],
        swap: ['expired', {
          id: 'hand_in',
          label: 'Give him a name plate you have found',
          then: { text: 'He reads it twice. He has had the rest of that ship for thirty years, and never knew its name. He rivets the plate up. Then he opens the store behind the wall.', fx: [['toll', 0.2], ['pay', 'supply', 0.8], ['deed', 'honesty']] },
        }],
      },
    ],
  },

  // ---- derelict forge: automatic factories of the Unsigned, cold for centuries, still taking orders ----

  {
    id: 'gry_put_back',
    title: 'Built and unbuilt',
    biomes: ['works'],
    tags: ['tech', 'lattice'],
    face: 'jack',
    text: 'The line has metal for one gate, and it never stops. All day the cranes build a wheel, blade by blade. All night a lone Custodian takes it apart and sends the alloy round again. {victim} has pulled a single segment off the pile. The Custodian has walked over, and is holding out its hand.',
    also: [
      { when: ['crew', 'peg'], text: 'Vesper has explained this to you, slowly. A line that stops gets cold. A line that gets cold cracks.' },
    ],
    options: [
      {
        id: 'fill',
        label: 'Give it other metal in exchange',
        then: { text: 'It weighs your spare hull plates, a tool chest, and one of {victim}\'s boot buckles. The mass is right, and it asks nothing else. Tonight\'s gate will have an odd colour at the foot.', fx: [['toll', 0.35], ['pay', 'bellmetal', 0.95]] },
      },
      {
        id: 'pins',
        label: 'Make the segment fail its inspection',
        check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'light' },
        on: {
          success: { text: '{lead} files a hair off one edge. The Custodian measures it, measures it again, and drops it down the reject chute. The others are waiting at the bottom of the chute.', fx: [['pay', 'bellmetal', 1.2]] },
          failure: { text: 'It measures the segment, then the file, then {lead}\'s fingers, one after another. Whatever it finds out of true, it straightens.' },
        },
      },
      {
        id: 'more',
        label: 'Break out the top while the wheel stands',
        check: { skill: 'force', diff: 0, tags: ['hazard'] },
        on: {
          success: { text: 'The finished wheel is awake for one minute a day, and that is when {lead} breaks it. The sound goes a very long way. The Custodian stands under the gap all night, one hand raised.', fx: [['pay', 'bellmetal', 1.4], ['echo', 1], ['deed', 'desecration']] },
          failure: { text: 'The top comes down, and the rest of the wheel comes after it. The Custodian digs out the segments first, in their proper order, and then {lead}.', fx: [['deed', 'desecration']] },
        },
      },
    ],
    variants: [
      {
        text: 'You watch a gate being born. Cranes lower the last segment, light runs round the wheel and closes the circle, and it is perfect. Then a Custodian goes up with its hammer and starts to take it apart. The alloy is all there is. A loose segment lies by your boot. It is counting.',
        swap: ['pins', {
          id: 'cast',
          label: 'Cast it a false segment out of slag',
          check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'light' },
          on: {
            success: { text: 'The right size, the right curve, and worth nothing. The Custodian taps it, listens, and looks at {lead} for some time. Then it builds it in, on the side nobody will see.', fx: [['pay', 'bellmetal', 1.2]] },
            failure: { text: 'It taps the casting once, and the casting falls in half. It hands {lead} both halves and waits, for hours, a hand on {lead}\'s shoulder, for a better one.' },
          },
        }],
      },
      {
        text: 'More than two hundred thousand gates have been finished in this hall, all of them out of the same metal. The count is cut into the wall. A Custodian is taking the latest one apart, while the cranes wait to begin it again. It sees the cutter in {victim}\'s hand, and moves its cart of segments out of reach.',
        also: [
          { when: ['choice', 'standing', 'keeper'], text: 'It looks at each of you, and longest at the one who carries your papers. The cart comes back by half a metre.' },
        ],
        swap: ['more', {
          id: 'barrow',
          label: 'Take the whole cart, and run',
          check: { skill: 'force', diff: 0, tags: ['hazard'] },
          on: {
            success: { text: 'Downhill for one hall, and after that it is all {lead}. The Custodian follows at a walk for five kilometres, picking up what falls off, and stops where the daylight starts.', fx: [['pay', 'bellmetal', 1.4], ['deed', 'theft']] },
            failure: { text: 'The cart has a brake that only the Custodian knows about. It comes on at the ramp. {lead} continues for some distance without it.', fx: [['deed', 'theft']] },
          },
        }],
      },
    ],
  },

  {
    id: 'gry_egg_cup',
    title: 'It still takes orders',
    biomes: ['works'],
    tags: ['tech', 'hazard'],
    text: 'The plate in the floor is warm. Put something on it, and the whole factory turns to look. Arms as long as cranes unfold out of the dark, a beam of sound passes over, and a minute later there are two. {victim} tried it with a glove, and now has three. How much do you dare to show it?',
    options: [
      {
        id: 'box',
        label: 'Copy a case of rations',
        check: { skill: 'craft', diff: -3, tags: ['tech'], harm: 'light' },
        on: {
          success: { text: 'The copies are warm, and better sealed than the original. On every one of them it has corrected the lid.', fx: [['pay', 'supply', 0.65]] },
          failure: { text: 'It wants to know what the case was standing next to. An arm picks up {lead}, turns {lead.them} round once, and puts {lead.them} back harder than necessary.' },
        },
      },
      {
        id: 'chest',
        label: 'Copy a fully charged power cell',
        check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'light' },
        on: {
          success: { text: 'A charged cell is a patient bomb. {lead} taps a warning on the plate, and the beam slows to a crawl around it. You get six, each marked with a sign nobody can read.', fx: [['pay', 'supply', 1]] },
          failure: { text: 'It opens the cell to see how it was made. {lead} had been about to mention that.' },
        },
      },
      {
        id: 'safe',
        label: 'Copy your field generator while it is running',
        check: { skill: 'craft', diff: 3, tags: ['tech', 'hazard'], harm: 'normal' },
        on: {
          success: { text: 'Every arm in the factory comes down for this one. When they lift, two generators are humming side by side, with crates of spares for faults you have not had yet.', fx: [['pay', 'supply', 2]] },
          failure: { text: 'It copies the running field first, with {lead} inside it. For one second there is too much of everything on that plate, and then the plate throws it across the hall.', fx: [['echo', 1]] },
        },
      },
    ],
    variants: [
      {
        text: '{victim} puts a lamp on the floor to tie a boot, and the floor takes it. Lights come on for a kilometre around. Something enormous reads the lamp, twice, and sets down two of them. This factory has not had an order for centuries, and now it leans over you with all its arms out. What else have you brought?',
        swap: ['box', {
          id: 'hinges',
          label: 'Drag a scrapped hull panel onto the plate',
          check: { skill: 'force', diff: -3, tags: ['tech'], harm: 'light' },
          on: {
            success: { text: 'It takes the panel from {lead}, thinks, and hands it back as spare parts for machines you do not own. About half of them fit something.', fx: [['pay', 'supply', 0.65]] },
            failure: { text: 'It accepts the scrap, and sees no reason to stop where the scrap stops and {lead} begins.' },
          },
        }],
      },
      {
        text: 'Seven plates in the floor. On six of them stands what somebody once ordered: six identical engines, finished, dusted, never collected. The seventh is empty and lit. When {victim} sets a flask on it, arms come down out of the dark, a beam of sound passes over, and there are two flasks. The plate stays lit. It wants more.',
        also: [
          { when: ['choice', 'overdue', 'secret'], text: 'You know of one other order that nobody ever came for. It is not mentioned in here.' },
        ],
        swap: ['chest', {
          id: 'hold_chest',
          label: 'Hold a power cell still in the beam',
          check: { skill: 'force', diff: 0, tags: ['tech', 'hazard'], harm: 'light' },
          on: {
            success: { text: 'The beam pushes like a river. {lead} leans into it with the cell at arm\'s length until the hum stops, and there are six more standing on the plate.', fx: [['pay', 'supply', 1]] },
            failure: { text: '{lead} holds it for almost long enough. The beam finds the gap between two fingers, and goes on up the sleeve to see what is there.' },
          },
        }],
      },
    ],
  },

  {
    id: 'gry_monday',
    title: 'One step from waking',
    biomes: ['works'],
    tags: ['tech', 'lattice'],
    text: 'On the assembly cradle lies a Custodian that nobody finished. It has one arm, no face, and a chest standing open and dark. The welder that would have completed it hangs overhead, still charged, and a bar of fresh alloy waits where the second arm should go. It has been one step from waking for centuries.',
    also: [
      { when: ['choice', 'clog', 'cut'], text: 'You have cut a thing open before, to learn how old it was. You learned it. It is still in two pieces.' },
    ],
    options: [
      {
        id: 'pour',
        label: 'Finish it, and switch it on',
        check: { skill: 'craft', diff: 0, tags: ['tech', 'hazard'], harm: 'light' },
        on: {
          success: { text: 'It sits up, studies its two arms, takes off the hammer, and lays it in {lead}\'s hands. Then it walks away into the dark, to a post that is on none of your maps.', fx: [['kit', 'jacks_hammer'], ['pay', 'bellmetal', 0.7], ['echo', 1]] },
          failure: { text: 'The weld runs before {lead} is clear of it, and lights the hall from end to end. The figure lifts its head, once, and goes out. A long way down the line something answers.', fx: [['echo', 1]] },
        },
      },
      {
        id: 'open',
        label: 'Read the orders stored in its chest',
        check: { skill: 'lore', diff: 0, tags: ['ruin'], harm: 'strain' },
        on: {
          success: { text: 'One plate, covered on both sides. {lead} copies the front: a gate, a route, a thousand years of repairs in advance. The back was signed, and the signature has been burned off.', fx: [['pay', 'insight', 0.9], ['deed', 'scholarship']] },
          failure: { text: 'The writing fades as the light touches it. {lead} saves four signs, and the impression that everything had been explained there.' },
        },
      },
      {
        id: 'ladle',
        label: 'Take the alloy bar, and leave it unfinished',
        check: { skill: 'force', diff: 0, tags: ['hazard'], harm: 'light' },
        on: {
          success: { text: 'It is heavier than anything that size has a right to be. At the door {lead} looks round. The figure\'s one hand has turned over, palm up. Nobody saw it move.', fx: [['pay', 'bellmetal', 1.3]] },
          failure: { text: 'The bar was holding the cradle in balance. The cradle swings, and the one good arm comes round with it, hammer first.' },
        },
      },
    ],
    variants: [
      {
        text: '{victim} lifts the sheet, puts it back, and lifts it again. Under it lies a Custodian, complete except for a face and a second arm. The chest is open. The tools lie in the order in which they would have been used, next to a bar of fresh alloy, and one small light on the cradle is still reporting: ready.',
        swap: ['open', {
          id: 'knock',
          label: 'Sound it from head to foot, and draw',
          check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'strain' },
          on: {
            success: { text: '{lead} taps, listens, and draws all night without turning a screw. The drawing shows joints, channels, hollows finer than a hair, and nowhere in it anything that could be an engine.', fx: [['pay', 'insight', 0.9], ['deed', 'scholarship']] },
            failure: { text: 'On the hundredth tap something inside taps back. {lead} loses count, and after that nobody is keen to go on.' },
          },
        }],
      },
      {
        text: 'Eleven empty cradles, and a twelfth that is not. The others got up, long ago, and went to work. This Custodian has no face and no second arm, and its chest is open, and its head is turned towards the door they left by. The alloy for the arm lies beside it. So does the welder, humming.',
        swap: ['ladle', {
          id: 'gutters',
          label: 'Shave alloy from the empty cradles, all night',
          then: { text: 'It comes off in curls, a gram at a time, from eleven cradles. By morning there is a respectable heap. The twelfth has not been touched, and nobody can remember discussing it.', fx: [['pay', 'bellmetal', 0.7], ['strain', 'lead', 1], ['strain', 'other', 1]] },
        }],
      },
    ],
  },

  {
    id: 'gry_dinner',
    title: 'Fit for service',
    biomes: ['works'],
    tags: ['stealth', 'tech'],
    face: 'jack',
    text: 'Twelve Custodians stand along a moving belt and test everything that comes past. One tap, a moment of listening, and it is stamped, or it goes down a slot with a red glow in it. The stores are beyond the far end. One of the twelve has noticed {victim}, and lifts {victim.them}, carefully, onto the belt.',
    also: [
      { when: ['crew', 'peg'], text: 'Vesper tapped everybody at the base on the chest, the first evening. You had taken it for a greeting.' },
    ],
    options: [
      {
        id: 'dish',
        label: 'Walk through carrying parts already stamped',
        check: { skill: 'scout', diff: -1, tags: ['stealth'], harm: 'light' },
        on: {
          success: { text: '{lead} sets the pace, which is exactly that of the belt. Twelve blank faces turn, find the stamp on what you are holding, and turn back. At the end you simply step off.', fx: [['pay', 'supply', 1]] },
          failure: { text: 'That stamp belongs to another belt. It is taken away, and {lead} is put down at the beginning, to come past all twelve of them again. By then somebody has locked the stores.' },
        },
      },
      {
        id: 'whistle',
        label: 'Sound the tone that ends the shift',
        check: { skill: 'craft', diff: 0, tags: ['tech', 'lattice'], harm: 'light' },
        on: {
          success: { text: '{lead} finds the tone in the wall and gives it to all twelve at once. The belt stops. They file out past you with their hammers lowered, and leave the stores standing open.', fx: [['pay', 'supply', 1.3], ['echo', 1]] },
          failure: { text: 'That was the tone for a closer inspection. All twelve come over, and {lead} is the nearest.', fx: [['echo', 1]] },
        },
      },
      {
        id: 'sit',
        label: 'Lie down on the belt, and be tested',
        then: { text: 'A tap on the breastbone. Then a long silence, while it listens to your heart. Twelve times, for each of you. At the end a stamp comes down on every sleeve, and a door opens.', fx: [['pay', 'supply', 0.85], ['strain', 'all', 1]] },
      },
    ],
    variants: [
      {
        text: 'Tap. Silence. Stamp. You hear it three halls before you see the light. Twelve Custodians are working along a belt of finished parts, and whatever fails goes down a slot into the furnace. The stores lie beyond the last of them. They have seen you. The belt slows, and a space is left on it, as long as a person.',
        swap: ['whistle', {
          id: 'hatch',
          label: 'Lift the furnace shutter, and go under',
          check: { skill: 'force', diff: 0, tags: ['hazard'], harm: 'light' },
          on: {
            success: { text: '{lead} holds the shutter up on both shoulders, with the heat at {lead.their} back, while the others go under and come back loaded. The Custodians pay no attention. You are not on the belt.', fx: [['pay', 'supply', 1.2]] },
            failure: { text: 'It is hotter than it looks, and it closes when it wants to. A Custodian comes across, taps {lead} once, listens, and does not reach for the stamp.' },
          },
        }],
      },
      {
        text: '{victim} is already on the belt. It was done with one hand, and quite gently. Twelve Custodians test what comes down this line: a tap, and then they listen. What passes is stamped. What does not goes into the furnace. The stores are on the far side, and every blank face in the hall is turned to {victim}.',
        swap: ['sit', {
          id: 'leave_one',
          label: 'Let them test {victim}, and slip past',
          then: { text: 'Twelve taps and twelve silences. {victim} lies still, trying not to have a flaw. You have emptied two shelves when the stamp comes down. It is a word, and nobody can read it.', fx: [['pay', 'supply', 0.75], ['strain', 'victim', 1]] },
        }],
      },
    ],
  },

  // ---- derelict ship: so large that it has weather, and that nobody has found the bridge ----

  {
    id: 'gry_present',
    title: 'On course',
    biomes: ['hulk'],
    tags: ['talk', 'tech'],
    text: '"Good morning," says the ship, out of every wall at once. "Please confirm our position." It has been lying on this plain for four thousand years. Clouds form in its holds. It believes that it is still flying. The cargo doors stay shut until somebody gives it a course, and it has just heard your boots on the deck.',
    also: [
      { when: ['lasting', 'guests'], text: 'You have two hundred and twelve more people to feed at home. This ship was provisioned for five thousand.' },
      { when: ['flag', 'gry_course'], text: '"Is that the navigator?" it adds. Your last course has been passed on, from wreck to wreck.' },
    ],
    options: [
      {
        id: 'voices',
        label: 'Give it a position it will believe',
        check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'strain' },
        on: {
          success: { text: '{lead} reads out stars, one after another, like a navigator at the end of a long watch. "On course," says the ship, and all along two kilometres of hull the cargo doors begin to open.', fx: [['pay', 'supply', 1.1], ['deed', 'deceit'], ['flag', 'gry_course']] },
          failure: { text: '"That star went out some time ago," says the ship. It does not sound angry. It turns down the lights, one deck after another, and asks nothing more.' },
        },
      },
      {
        id: 'jam',
        label: 'Force a cargo door while it waits',
        check: { skill: 'force', diff: 0, tags: ['tech'], harm: 'light' },
        on: {
          success: { text: '{lead} has the door up on a jack before the ship has finished its question. "We are losing cargo," it says. It is still saying it when you are out of earshot.', fx: [['pay', 'supply', 1.5], ['deed', 'theft']] },
          failure: { text: '"Hull breach," says the ship, and does what it was built to do. The door comes down on the jack, and on {lead}, and locks for the rest of the voyage.' },
        },
      },
      {
        id: 'truth',
        label: 'Tell it that it has landed',
        then: { text: 'Ten minutes of silence. "Did everybody get off?" it asks. Nobody knows what to say. It unlocks the landing stores, and somewhere far aft an engine stops that you had taken for the wind.', fx: [['pay', 'supply', 0.65], ['deed', 'honesty']] },
      },
    ],
    variants: [
      {
        text: 'Lights come on ahead of you, a kilometre of them, leading in. "Crew returning," says a voice in the walls. "What is our position, please?" It is the ship. It came down here four thousand years ago, there are hills of rust where its engines were, and nobody has told it. Its stores are sealed for the voyage.',
        swap: ['truth', {
          id: 'your_names',
          label: 'Say who you are, and ask for shelter',
          then: { text: 'It has a rule for strangers met in deep space, and has never had the chance to use it. You offer it a little fuel, as the rule requires. It opens a guest store.', fx: [['toll', 0.1], ['pay', 'supply', 0.75], ['deed', 'honesty']] },
        }],
      },
      {
        text: 'The deck tilts by two degrees, and straightens. "Course corrected," says the ship. It has been lying on its side on this plain for four thousand years, and it goes on steering. Once a day it asks the crew where they are, so that it can open the stores. There is no crew. Today it has heard footsteps. "Position, please?"',
        also: [
          { when: ['choice', 'remainder', 'quoted'], text: 'You know somebody who is alive because people go on saying so. This may be another.' },
          { when: ['flag', 'gry_course'], text: '"Is that the navigator?" it adds. Your last course has been passed on, from wreck to wreck.' },
        ],
        swap: ['jam', {
          id: 'panel',
          label: 'Find the lock relay, and trip it',
          check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'light' },
          on: {
            success: { text: '{lead} follows the one warm cable in the wall to a relay as tall as a person, and throws it. Seven holds open. The ship logs a fault, and apologises to you for it.', fx: [['pay', 'supply', 1.5], ['deed', 'theft']] },
            failure: { text: 'The relay has a second circuit, in case of mutiny. The ship says that it is sorry, and sends the charge through the handle {lead} is holding.' },
          },
        }],
      },
    ],
  },

  {
    id: 'gry_nearly_there',
    title: 'The Captain speaks',
    biomes: ['hulk'],
    tags: ['talk'],
    nodes: {
      start: {
        text: '"This is the bridge," says the speaker, and eighty Unbound families stop to listen. Nobody has ever found the bridge of this wreck. But every morning the Captain gives the day\'s orders, and for fourteen years those orders have kept them alive. {victim} looks at the scanner. The voice is coming from behind the wall, five metres away.',
        also: [
          { when: ['flag', 'gry_survey'], text: 'The third order of the day is based on a hull survey. It is yours.' },
        ],
        options: [
          {
            id: 'tell',
            label: 'Tell them where the voice comes from',
            check: { skill: 'accord', diff: 0, tags: ['talk'] },
            on: {
              success: { text: 'Nobody shouts. An old man knocks on the wall. "Mirel?" he says. "We had wondered." She comes out with the ship\'s log in her arms, and there is a gate address in it.', fx: [['chords', 1], ['pay', 'influence', 1], ['deed', 'honesty']] },
              failure: { text: 'Eighty families look at the wall, and then at {lead}. "That is the bridge," says a woman, and nobody contradicts her. By evening your packs have been carried outside.', fx: [['deed', 'honesty']] },
            },
          },
          {
            id: 'log',
            label: 'Compare the orders with the ship\'s records',
            check: { skill: 'lore', diff: 0, tags: ['ruin'], harm: 'strain' },
            on: {
              success: { text: 'Fourteen years of orders, fourteen years of pressure readings. {lead} lays one over the other, and there is hardly a gap between them.', goto: 'ring' },
              failure: { text: 'The orders are scratched on hull plates, in several hands, and half of the ship\'s records have burned. {lead} gets three good years out of them, and no peace.', goto: 'muddle' },
            },
          },
          {
            id: 'fetch',
            label: 'Go through the wall',
            check: { skill: 'force', diff: 0, tags: ['tech'], harm: 'light' },
            on: {
              success: { text: 'Two plates and a locked hatch. Behind them: a bunk, a microphone, a woman of thirty with her hands up. "Do not tell them," she says, and shows {lead} where the Captain keeps the reserves.', fx: [['pay', 'supply', 1.2]] },
              failure: { text: 'Behind the plate is a live cable. The speaker coughs. "This is the bridge," it says. "Keep clear of section nine today." That is where {lead} is sitting.' },
            },
          },
        ],
      },
      ring: {
        text: 'Every leak was announced an hour before it opened. Whoever is behind that wall walks the outer hull each night, alone, with a gauge, and reads out at dawn what has to be done. Four years ago the voice changed, very slightly. The first Captain died. By the readings, his successor was out on the hull again the same night.',
        options: [
          {
            id: 'page',
            label: 'Speak to the Captain on a private channel',
            check: { skill: 'accord', diff: -2, tags: ['talk'], harm: 'light' },
            on: {
              success: { text: '"How long have you known?" she asks, and then, at once, whether the patch in section forty will hold. {lead} says it will. She reads you an address out of her father\'s log.', fx: [['chords', 1], ['pay', 'influence', 0.6], ['deed', 'mercy']] },
              failure: { text: 'The channel clicks shut. That evening the bridge announces that the strangers are to be treated kindly, and told nothing. The hall stops talking whenever {lead} comes near.' },
            },
          },
          { id: 'right', label: 'Say nothing, and slip her your hull survey', then: { text: 'You push it under the plate at night. The next morning\'s orders are the best they have ever been. When you leave, fourteen years of readings are lying on your packs, copied by hand.', fx: [['pay', 'insight', 0.65], ['flag', 'gry_survey']] } },
        ],
      },
      muddle: {
        text: 'Some of the orders saved lives. Some sent people aft to look for the bridge, and seven of those are still looking. In one bad month the Captain spoke every hour, and by the end the Captain was crying. Nobody here mentions that. An old man has watched you read all night. He does not ask what you have found.',
        options: [
          {
            id: 'plate',
            label: 'Show the old man the scanner',
            check: { skill: 'accord', diff: 1, tags: ['talk'], harm: 'light' },
            on: {
              success: { text: 'He looks at the five metres for a long time. Then he goes to the wall and tells it that she can come out now. She brings the ship\'s log, and an address.', fx: [['chords', 1], ['pay', 'influence', 0.5], ['deed', 'honesty']] },
              failure: { text: 'He puts his hand over the screen. "It is a very large ship," he says. "Your machine is mistaken." {lead} looks at the hand, and says that it must be.' },
            },
          },
          { id: 'thanks', label: 'Copy the readings, and leave it be', then: { text: 'The pressure logs alone were worth the trip. As you go, the speaker wishes all travellers a safe journey, and names the door that you will be using.', fx: [['pay', 'insight', 0.55]] } },
        ],
      },
    },
    variants: [
      {
        text: 'Six in the morning, by a clock that no longer matches any sun. "This is your Captain," says the wall, and a hall full of Unbound stands up straight. They have lived in this wreck for fourteen years by those orders. None of them has ever seen the Captain, or the bridge. {victim}\'s scanner puts both five metres away.',
        swap: ['fetch', {
          id: 'knock',
          label: 'Tear out the speaker, and follow the wire',
          check: { skill: 'force', diff: 0, tags: ['tech'], harm: 'light' },
          on: {
            success: { text: 'It runs to a hatch behind the bunks. A woman sits there with a microphone in her lap. "Take what you need from the reserves," she tells {lead}. "Only let me finish the orders."', fx: [['pay', 'supply', 1.2]] },
            failure: { text: 'The wire was holding up part of the ceiling. The hall watches {lead} climb out from under it. "Repairs in section two," says another speaker, further off.' },
          },
        }],
      },
      {
        text: '"Section nine will lose pressure at noon," says the speaker. "Move the children. Captain out." They move the children, and at noon section nine blows. Eighty Unbound families are alive in this wreck because of that voice. It speaks from the bridge, it says, which nobody has ever found. {victim}\'s scanner has just found it. It is behind this wall.',
        also: [
          { when: ['lost', '>=', 1], text: 'The orders end with the names of those who did not come back. You keep a list like that.' },
        ],
        swap: ['tell', {
          id: 'stamp',
          label: 'Take a microphone, and question the Captain',
          check: { skill: 'accord', diff: 0, tags: ['talk'] },
          on: {
            success: { text: '"Captain," says {lead}, "what can you see from there?" A minute goes by. "A wall," says the voice, and behind the plate somebody begins to laugh. She brings a gate address out with her.', fx: [['chords', 1], ['pay', 'influence', 1], ['deed', 'honesty']] },
            failure: { text: '"Stars," says the Captain, without a pause, and describes them, one by one. The hall listens with its eyes shut. {lead} gives back the microphone.' },
          },
        }],
      },
    ],
  },

  {
    id: 'gry_three_lights',
    title: 'Under the cloud deck',
    biomes: ['hulk'],
    tags: ['stealth', 'law'],
    face: 'quittance',
    text: 'There are clouds in the main hold, and searchlights under them. Down there a line of Reign wardens is crossing the deck, calling out a number, and waiting. On your gantry, close enough to touch, five fugitives lie flat round a crate. The smallest has both hands clamped over her collar. It is glowing red between her fingers.',
    also: [
      { when: ['choice', 'runaways', 'sheltered'], text: 'One of the five wears a Carillon work jacket, with a bunk number on the sleeve.' },
      { when: ['choice', 'runaways', 'handed_back'], text: 'They have seen whose team you are. Two of them begin to edge back, towards the drop.' },
      { when: ['flag', 'gry_aside'], text: 'The last time, you stepped back. They have heard about it.' },
    ],
    options: [
      {
        id: 'join',
        label: 'Answer for all of them, as your team',
        check: { skill: 'accord', diff: 0, tags: ['talk', 'stealth'], harm: 'light' },
        on: {
          success: { text: '"Survey party," {lead} calls down. The light rests on every face, and longest on the smallest. The officer has been awake for thirty hours. He writes: survey party. The five leave you the crate.', fx: [['pay', 'supply', 1.1], ['deed', 'debt_relief']] },
          failure: { text: '"Then you can tell me the little one\'s name," says the officer. {lead} is one second too slow. They take her down the ladder first.', fx: [['opinion', 'escheat', -3, 'claimed fugitives as crew']] },
        },
      },
      {
        id: 'cable',
        label: 'Drop the lighting rig into the cloud',
        check: { skill: 'force', diff: 0, tags: ['tech'], harm: 'light' },
        on: {
          success: { text: 'It falls burning for four seconds, and every searchlight swings to meet it. When they swing back the gantry is empty. The crate is waiting for you at the next hatch.', fx: [['pay', 'supply', 1.2], ['deed', 'debt_relief'], ['echo', 1]] },
          failure: { text: 'The rig swings before it falls, and comes along the gantry at head height. For a moment {lead} is the brightest thing in the ship.', fx: [['echo', 1]] },
        },
      },
      {
        id: 'aside',
        label: 'Step back, and let the wardens come up',
        then: { text: 'The wardens thank you. Nobody resists. When the lights have gone the crate is still there, and it is not on anybody\'s list. You keep seeing red when you close your eyes.', fx: [['pay', 'supply', 0.8], ['opinion', 'escheat', 4, 'stood aside'], ['opinion', 'quittance', -12, 'stood aside'], ['flag', 'gry_aside']] },
      },
    ],
    variants: [
      {
        text: 'It is raining inside the ship. The main hold is so large that it makes its own weather, and tonight Reign wardens are walking through it with searchlights, reading collar numbers into the fog. Five fugitives press themselves against the wall beside you, a crate between them. Another number is called. One of the five collars lights up red.',
        also: [
          { when: ['choice', 'runaways', 'sheltered'], text: 'One of the five wears a Carillon work jacket, with a bunk number on the sleeve.' },
          { when: ['choice', 'runaways', 'handed_back'], text: 'They have seen whose team you are. Two of them begin to edge back, towards the searchlights.' },
        ],
        swap: ['cable', {
          id: 'run',
          label: 'Show a light, and lead the wardens away',
          check: { skill: 'force', diff: 0, tags: ['stealth'], harm: 'light' },
          on: {
            success: { text: '{lead} takes them up six decks and through the middle of a thunderstorm. When you get back there is only the crate, and on the lid a cut collar, gone dark.', fx: [['pay', 'supply', 1.2], ['deed', 'debt_relief']] },
            failure: { text: 'Wardens are trained for this. They have {lead} on the deck by the second ladder, under a lamp, and ask with real curiosity who is paying for it.', fx: [['opinion', 'escheat', -3, 'led a patrol astray']] },
          },
        }],
      },
      {
        text: 'You can see it all from the gantry: a layer of cloud, searchlights sweeping beneath it, Reign wardens walking in step. They cannot see what is at your feet. Five fugitives, a crate, and a child whose collar has begun to glow. Below, an officer unfolds a warrant. "We know that you are up there," he says, not unkindly.',
        also: [
          { when: ['choice', 'hand', 'taken'], text: 'The warrant is signed by the Regnant. You have the hand that signed it, at home, in a case.' },
          { when: ['flag', 'gry_aside'], text: 'The last time, you stepped back. They have heard about it.' },
        ],
        swap: ['join', {
          id: 'stop_them',
          label: 'Go down, and question the warrant',
          check: { skill: 'accord', diff: 0, tags: ['talk', 'law'] },
          on: {
            success: { text: '{lead} reads it by his own searchlight. It names a ship, and nobody can prove it is this one. The officer looks at the gantry, and at his exhausted line, and calls it off.', fx: [['pay', 'supply', 1.1], ['deed', 'debt_relief']] },
            failure: { text: '"I have lost this argument before," says the officer, "so now I have it afterwards." He keeps {lead} standing in the searchlight until his people have been up and come down again.' },
          },
        }],
      },
    ],
  },

  {
    id: 'gry_day_38',
    title: 'The man in the shaft',
    biomes: ['hulk'],
    tags: ['medical', 'tech'],
    text: 'A man rises past the open hatch, slows, and hangs in mid-air. "Broken arm," he says, and drops out of sight. Ten minutes later he is back. "Three days," he says. Gravity in this shaft pulls towards the middle of the ship, and he has been falling through it from end to end, a load of salvage on his back.',
    options: [
      {
        id: 'set',
        label: 'Talk him through splinting it, pass by pass',
        check: { skill: 'lore', diff: -1, tags: ['medical'], harm: 'strain' },
        on: {
          success: { text: 'One instruction each time he comes up. After twenty passes the arm is bound to his chest, and he can take a rope with the other. He divides the salvage before he will sit down.', fx: [['pay', 'supply', 0.9], ['deed', 'mercy']] },
          failure: { text: '{lead} says left, and he hears it on the way down, as right. It takes all night. He comes out alive, with an arm that points somewhere else, and without the salvage.', fx: [['deed', 'mercy']] },
        },
      },
      {
        id: 'hold',
        label: 'Catch him at the top of his fall',
        check: { skill: 'force', diff: -1, tags: ['hazard', 'tech'], harm: 'light' },
        on: {
          success: { text: 'For one second he weighs nothing. {lead} is out over the shaft on a line, and has him by the harness in that second. Then he weighs what he weighs, and so does the salvage.', fx: [['pay', 'supply', 1.2], ['deed', 'mercy']] },
          failure: { text: '{lead} catches him half a second late, and they go down together. The others get a line on both of them at the next pass but one. The salvage is still falling.', fx: [['deed', 'mercy']] },
        },
      },
      {
        id: 'pancakes',
        label: 'Throw him rations, and catch his salvage',
        then: { text: 'A ration pack up, a crate back, before he drops. It goes on all afternoon. You leave a rope tied to the rail. He says that he will try it when the arm is better.', fx: [['toll', 0.2], ['pay', 'supply', 0.9], ['deed', 'trade']] },
      },
    ],
    variants: [
      {
        text: '"Do not step in!" shouts a man, shooting up past the rail. He stops in the air, level with your eyes, grey with exhaustion. "It pulls to the middle. You never hit anything. You never stop." Then he falls away again, one arm hanging wrong, a salvager\'s load on his back. You have about ten minutes until he comes up.',
        swap: ['pancakes', {
          id: 'sit',
          label: 'Keep him talking until the swing dies down',
          then: { text: 'Two days, somebody always at the rail. He tells you what he passes: forests of pipe, a dark city of cabins, and once, behind glass, an empty room where every screen was on.', fx: [['pay', 'insight', 0.8], ['strain', 'all', 1], ['deed', 'mercy']] },
        }],
      },
      {
        text: 'Every ten minutes a light flies up out of the shaft, hangs still for a second, and falls back. {victim} had taken it for a signal. It is a man with a lamp, a broken arm and a load of salvage. Gravity in there points to the middle of the ship. Three days ago he leaned in too far.',
        swap: ['hold', {
          id: 'dial',
          label: 'Ease down the gravity in the shaft',
          check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'light' },
          on: {
            success: { text: '{lead} finds the right bank of plates and weakens it at every pass. At last he drifts up to the rail like a diver, stays, and will not let go of anybody\'s sleeve.', fx: [['pay', 'supply', 1.2], ['deed', 'mercy']] },
            failure: { text: 'For a moment down is wherever {lead} is standing, and everything loose in the shaft arrives at once. So does he, alive, on top of it. Most of the salvage has gone past.', fx: [['deed', 'mercy']] },
          },
        }],
      },
    ],
  },
];
