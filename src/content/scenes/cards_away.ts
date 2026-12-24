// Messages that reach the base from the powers, the small cultures and the deep.
import type { StationEvent } from '../../core/types.ts';

// These cards set no flags of their own. What they remember is in the ledgers of opinion.

export const events: StationEvent[] = [
  // ---- first contact -------------------------------------------------------------------------------------------------------
  {
    id: 'first_hail',
    title: 'Open frequency',
    line: 'A ship nine years away is hailing us on an open frequency.',
    called: true,
    once: true,
    lasts: 2,
    face: 'longtow',
    text: 'All twelve telescopes swing round to a point between two stars. Something a kilometre long is out there, nine years from here by its own engines, and it has a voice, dry and in no hurry. "New gate, good evening. We are the Longtow. We sell addresses. Ten of what you live on, or your exact position."',
    also: [
      { when: ['choice', 'neighbours', 'kept_dark'], text: 'The Council believes in a reactor fault. A reactor fault does not say good evening.' },
    ],
    options: [
      {
        id: 'pay',
        label: 'Pay them ten Supply',
        cost: { supply: 10 },
        then: {
          text: 'There is an empty cargo pod on the far side of our gate, they say, with our name on it. There is. The dust on it is years deep. Seven notes come back, clear as glass.',
          fx: [['meet', 'longtow'], ['chords', 1], ['deed', 'trade']],
        },
      },
      {
        id: 'tell',
        label: 'Tell them exactly where we are',
        then: {
          text: 'A long breath, through more than one throat. "That is worth more than ten." They send an address. By morning three other ships have wished us good evening.',
          fx: [['meet', 'longtow'], ['chords', 1], ['deed', 'honesty'], ['echo', 4]],
        },
      },
      {
        id: 'wave',
        label: 'Return the greeting, and give nothing away',
        then: {
          text: '"Careful," says the voice, and it sounds like praise. "We shall say that there is nobody here worth the detour." The carrier wave stops.',
          fx: [['meet', 'longtow'], ['echo', -2]],
        },
      },
    ],
    ignored: { text: 'They will note that nobody answered, and sell the note.', fx: [['meet', 'longtow']] },
  },

  // ---- for people who are liked ---------------------------------------------------------------------------------------
  {
    id: 'way_story',
    title: 'Sixty seconds of voice',
    line: 'Somebody wants to buy the voice of one of our people.',
    when: ['opinion', 'longtow', '>=', 20],
    once: true,
    weight: 18,
    lasts: 2,
    face: 'longtow',
    text: 'The Longtow have sixty seconds of {victim} talking on an open channel, picked up in passing. A buyer in the Reign has offered a fortune for it, and will not say what it is for. "We would have sold it by now," says the captain. "But you are friends, so we are asking you first. Once."',
    options: [
      {
        id: 'sell',
        label: 'Let them sell it, for a share',
        then: {
          text: 'The buyer pays at once. Nine nights later somebody on an empty channel calls {victim} by name, over and over, in {victim}\'s own voice.',
          fx: [['pay', 'supply', 1.4], ['strain', 'victim', 1]],
        },
      },
      {
        id: 'buy',
        label: 'Outbid the Reign, and erase it',
        then: {
          text: 'The captain plays it once more, so that {victim} can hear the end, and wipes it. Sixty seconds of clean static. {Victim} asks for a copy of that.',
          fx: [['toll', 0.6], ['strain', 'victim', -3], ['opinion', 'longtow', 6, 'Bought a voice, and set it free']],
        },
      },
      {
        id: 'true',
        label: 'Offer a better recording, for everyone',
        check: { skill: 'accord', diff: 0, tags: ['talk', 'trade'], harm: 'strain' },
        on: {
          success: {
            text: '{lead} and {victim} say who we are and what we are doing here, in one take. The Longtow sell it to every ship in range. A voice that everybody owns is no use to a forger.',
            fx: [['pay', 'supply', 1.3], ['deed', 'honesty']],
          },
          failure: {
            text: '"Sincere," says the captain, after a while. In their language it is the word for a cargo that nobody will take.',
          },
        },
      },
    ],
    ignored: { text: 'They will take it to another market, and we will not hear who bought it.', fx: [['strain', 'victim', 1]] },
  },
  {
    id: 'way_sentence',
    title: 'Room for one',
    line: 'The Colloquy offers to keep one of our dead alive.',
    when: { all: [['opinion', 'colloquy', '>=', 12], ['lost', '>=', 1]] },
    once: true,
    weight: 24,
    lasts: 3,
    face: 'colloquy',
    text: 'One small relay has come through the gate alone, unlit. In the law of the Colloquy you are alive for as long as you are connected, and they have heard that we lost somebody. Tell this one what you remember, and it will carry that person into the shared mind, for good. It has room for one memory.',
    also: [
      { when: { all: [['dead', 'idris'], ['lost', '==', 1]] }, text: 'Everybody remembers the same joke of his. Nobody wants it to be the thing that lasts nine thousand years.' },
      { when: { all: [['dead', 'maud'], ['lost', '==', 1]] }, text: 'Maud would have wanted to know its frequency response before she said a word to it.' },
      { when: { all: [['dead', 'teodor'], ['lost', '==', 1]] }, text: 'Most of what he had to say, he said to machines. This one is listening.' },
      { when: ['lost', '>=', 3], text: 'One. People stand in front of it for a while, and go away again.' },
    ],
    options: [
      {
        id: 'send',
        label: 'Give it one memory, and let it go',
        then: {
          text: 'It takes until midnight to agree which. The relay lights up, says a few words in a voice you know, and leaves. Somewhere, now, a million minds remember that morning.',
          fx: [['strain', 'all', -1], ['pay', 'influence', 1]],
        },
      },
      {
        id: 'keep',
        label: 'Give it the name, and keep the memory',
        then: {
          text: 'A name cannot be connected, they reply. But the relay does not leave. It hangs beside the gate all night, unlit, while people sit under it and talk.',
          fx: [['strain', 'all', -2]],
        },
      },
      {
        id: 'ask',
        label: 'Ask to hear one of theirs',
        then: {
          text: 'The voice belongs to a scholar four thousand years dead. She is in the middle of a warning about the gates. She has never been able to remember how it ended.',
          fx: [['pay', 'insight', 1.1], ['opinion', 'colloquy', 4, 'Asked after their dead']],
        },
      },
    ],
    ignored: { text: 'It will wait in the dark beside the gate, and then go home empty.' },
  },
  {
    id: 'way_press',
    title: 'The release machine',
    line: 'The Unbound need us to hide something that the Reign would burn worlds for.',
    when: ['opinion', 'quittance', '>=', 20],
    once: true,
    weight: 20,
    face: 'quittance',
    text: 'Four strangers carry a sealed crate out of the gate, and three are gone before the water is still. Inside, warm as an animal, is the only machine that can forge a Reign release. It has opened nine thousand collars. "Not for long," says the fourth, one foot in the gate. "The wardens are two worlds behind us."',
    also: [
      { when: ['choice', 'runaways', 'sheltered'], text: 'Some of the refugees come to see it. One lays a palm on the casing, and cannot say anything.' },
      { when: ['choice', 'standing', 'tenant'], text: 'They know that you signed as a subject. "So did all of us," says the fourth.' },
    ],
    options: [
      {
        id: 'hide',
        label: 'Hide it down in the reactor level',
        then: {
          text: 'It sits bolted between the coolant pumps, under a radiation sign. When they have fetched it, one release is lying in the tray. The name is blank. It is for you.',
          fx: [['relic', 'forged_paper'], ['lasting', 'on_the_case', 2]],
        },
      },
      {
        id: 'print',
        label: 'Run it all night, then move it on',
        then: {
          text: 'It needs a name for each. {victim} reads them in until dawn, and cannot stop. On worlds none of us will ever see, four hundred collars fall open.',
          fx: [['toll', 0.5], ['pay', 'influence', 1], ['strain', 'victim', 1], ['deed', 'debt_relief']],
        },
      },
      {
        id: 'cart',
        label: 'Refuse, but give them supplies to run',
        then: {
          text: 'He nods, and is through the gate before you have finished explaining. A week later the empty crate comes back. Seven symbols are cut into the lid.',
          fx: [['toll', 0.4], ['chords', 1]],
        },
      },
    ],
    ignored: { text: 'They will not ask twice. They will drop it into a star, sooner than lose it.', fx: [['opinion', 'quittance', -8, 'Let the release machine burn']] },
  },

  // ---- for people who are not --------------------------------------------------------------------------------------------
  {
    id: 'way_socks',
    title: 'No sound at four',
    line: 'At four this morning every alarm in the base went silent.',
    when: ['opinion', 'stillwright', '<=', -15],
    once: true,
    weight: 18,
    face: 'stillwright',
    text: 'On every siren, speaker and sensor in the base sits a soft grey disc, slightly warm. Press one and you stop hearing your own breath. They were not there at midnight. Whoever fixed them came through two blast doors, past nine guards and a motion detector, and is roughly the size of a cargo pod.',
    also: [
      { when: ['choice', 'quiet', 'broken'], text: 'You gave the Stillwrights your word, and broke it. The largest disc is on your own intercom.' },
    ],
    options: [
      {
        id: 'leave',
        label: 'Leave them in place for a week',
        then: {
          text: 'To anybody listening, we have ceased to exist. On the fifth night a coolant line bursts, and its alarm screams for six hours without a sound.',
          fx: [['echo', -9], ['wall', -12], ['opinion', 'stillwright', 5, 'Left the silence in place']],
        },
      },
      {
        id: 'back',
        label: 'Collect them all, and carry them back',
        then: {
          text: 'Three grey shapes wait in a place where your boots make no noise. They count the discs. Then one leans its silence over {victim}, briefly, like a hand on a shoulder.',
          fx: [['opinion', 'stillwright', 11, 'Brought every damper back'], ['echo', 3], ['strain', 'victim', -1]],
        },
      },
      {
        id: 'unpick',
        label: 'Open one, to see how it works',
        check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'strain' },
        on: {
          success: {
            text: 'Thirteen layers, each one tuned to cancel the layer outside it. {lead} closes it again, nearly as well, and goes to measure the walls of the gate chamber.',
            fx: [['study', 'felt_lining', 12], ['echo', -3]],
          },
          failure: {
            text: 'It opens, and lets out everything it has swallowed since four o\'clock, in one second.',
            fx: [['opinion', 'stillwright', -4, 'Broke one of their dampers']],
          },
        },
      },
    ],
    ignored: { text: 'People will prise them off one by one, and it will be noticed.', fx: [['echo', -3], ['opinion', 'stillwright', -6, 'Threw their dampers away']] },
  },
  {
    id: 'way_lost',
    title: 'Wanted: this sound',
    line: 'The Reign has put a price on the sound of our gate.',
    when: { all: [['season', '>=', 2], ['opinion', 'escheat', '<=', -20]] },
    once: true,
    weight: 18,
    lasts: 2,
    face: 'escheat',
    text: 'Every gate on the network is carrying it. First comes three minutes of a low hum, and the whole control room goes cold, because it is ours. Then a voice. "Whoever can say where this sound comes from is released from everything they owe, and their children also. The Regnant is in good health."',
    also: [
      { when: ['choice', 'standing', 'keeper'], text: 'Somebody has cut in at the very end, under their breath: "It has a keeper."' },
      { when: ['lasting', 'lodger'], text: 'Tavik has gone white. He knows what people would do for that. He would have done it.' },
    ],
    options: [
      {
        id: 'found',
        label: 'Answer it openly, on every channel',
        then: {
          text: '"It comes from here," you say, "and nobody owns it." Within days a dozen worlds are humming it back at the Reign, badly, all from different directions.',
          fx: [['pay', 'influence', 1.2], ['echo', 4], ['opinion', 'escheat', -6, 'Answered the reward in public']],
        },
      },
      {
        id: 'more',
        label: 'Plant our hum on worlds long dead',
        check: { skill: 'scout', diff: 0, tags: ['stealth', 'law'], harm: 'strain' },
        on: {
          success: {
            text: 'Seventeen false Carillons, on seventeen empty worlds. The Reign must send a squad to each of them, and {lead} has put the most convincing one furthest away.',
            fx: [['lasting', 'truce', 3], ['deed', 'deceit']],
          },
          failure: {
            text: 'All of {lead}\'s copies have the same flaw: a faint knock, every forty seconds. It is our reactor. The Reign now knows what to listen for.',
            fx: [['lasting', 'on_the_case', 3], ['deed', 'deceit']],
          },
        },
      },
      {
        id: 'down',
        label: 'Pay every freighter in range to drown it',
        then: {
          text: 'For a week forty ships shout cargo figures over it on all bands. "We heard no hum," they report, and send the bill.',
          fx: [['toll', 0.7], ['echo', -9]],
        },
      },
    ],
    ignored: { text: 'Somebody will recognise it, and somebody will be tired of what they owe.', fx: [['lasting', 'on_the_case', 4]] },
  },
  {
    id: 'way_proof',
    title: 'Reclassified',
    line: 'The Colloquy has voted on what we are, and we should check it.',
    when: ['opinion', 'colloquy', '<=', -8],
    once: true,
    weight: 20,
    lasts: 2,
    face: 'colloquy',
    text: 'A relay hangs over the briefing table, reciting. By resolution of the shared mind, humanity moves from "civilisation" to "contamination". The entry is about to take effect, and will be believed for nine thousand years. One measurement in it is wrong. They would be obliged if we found it.',
    options: [
      {
        id: 'mark',
        label: 'Correct the measurement, and nothing else',
        then: {
          text: 'They correct it, and add a note: "The subject repaired an error that was in its favour." A million scholars have been arguing about that sentence ever since.',
          fx: [['opinion', 'colloquy', 10, 'Corrected the record against yourselves'], ['lose', 'influence', 1]],
        },
      },
      {
        id: 'answer',
        label: 'Contest the entry, with evidence',
        check: { skill: 'lore', diff: 0, tags: ['talk'], harm: 'strain' },
        on: {
          success: {
            text: '{lead} speaks for nine hours, and the relay does not move. The entry now reads "civilisation, disputed". They have only ever written that about one other people. Themselves.',
            fx: [['opinion', 'colloquy', 14, 'Contested the record, and won'], ['pay', 'insight', 0.5]],
          },
          failure: {
            text: 'In the sixth hour {lead} cites a witness who turns out never to have existed. They publish the whole exchange. They are scrupulously fair.',
            fx: [['opinion', 'colloquy', -3, 'Cited a witness who never existed'], ['lose', 'influence', 1]],
          },
        },
      },
      {
        id: 'sit',
        label: 'Hold the relay, so it cannot report',
        then: {
          text: 'Cut off, it talks to itself for nine days, and we record all of it. On the tenth a second relay arrives to ask, politely, whether the first is dead.',
          fx: [['pay', 'insight', 0.9], ['opinion', 'colloquy', -4, 'Held one of their relays']],
        },
      },
    ],
    ignored: { text: 'It will be entered as it stands, with the error in it.', fx: [['opinion', 'colloquy', -5, 'Let an error enter the record'], ['lose', 'influence', 1]] },
  },

  // ---- two of them, and they want different things ---------------------------------------------------------------------
  {
    id: 'way_chase',
    title: 'One air line',
    line: 'Two people have fallen out of the gate, breathing from the same tank.',
    when: { all: [['season', '>=', 2], ['met', 'escheat'], ['met', 'quittance']] },
    once: true,
    weight: 16,
    face: 'quittance',
    text: 'She is Unbound. He is the warden who has hunted her for eleven years, and finally caught her, in a transport that broke up round them both. They have shared one air line for six hours, turn by turn. If he does not deliver her in time, what he owes passes to his daughters.',
    also: [
      { when: ['choice', 'runaways', 'handed_back'], text: 'She has heard what you did with the two hundred and twelve. She has already counted the exits.' },
      { when: ['choice', 'runaways', 'sheltered'], text: 'He has seen who is living behind the next door. He turns his collar to the wall.' },
    ],
    options: [
      {
        id: 'slow',
        label: 'Let her slip away, and delay him',
        then: {
          text: 'The medics keep him under observation until one minute after his time is up. He asks no questions. When he has gone, the air line is lying on the bed, neatly coiled.',
          fx: [['deed', 'debt_relief'], ['pay', 'influence', 0.5]],
        },
      },
      {
        id: 'pay',
        label: 'Pay off what she owes',
        then: {
          text: 'It costs less than a reactor coil. Her sentence ends with a click, and his collar turns grey. They leave together, arguing about who saved whom.',
          fx: [['toll', 1.4], ['pay', 'influence', 1], ['opinion', 'escheat', 5, 'Paid a debt that was not yours'], ['opinion', 'quittance', 5, 'Paid for one of them']],
        },
      },
      {
        id: 'hand',
        label: 'Let him take her in',
        then: {
          text: 'Nobody has to hold her. At the edge of the water she looks at the gauge, unclips the line, and gives it to him. It is his turn.',
          fx: [['opinion', 'escheat', 12, 'Let a warden finish his hunt'], ['opinion', 'quittance', -14, 'Gave one of them up'], ['lasting', 'truce', 4]],
        },
      },
    ],
    ignored: { text: 'They will leave as they came, and both sides will hear that you watched.', fx: [['opinion', 'escheat', -3, 'Watched, and said nothing'], ['opinion', 'quittance', -3, 'Watched, and said nothing']] },
  },
  {
    id: 'way_horn',
    title: 'Eleven ships, no beacon',
    line: 'A Longtow convoy is flying blind, and both sides want a ruling.',
    when: { all: [['met', 'longtow'], ['met', 'stillwright']] },
    once: true,
    weight: 16,
    lasts: 2,
    face: 'longtow',
    text: 'The Longtow steer by a beacon that shouts through deep space once an hour. Every shout reaches the Stillwrights like a blow, so they have wrapped it in silence. Now eleven ships, a kilometre long each, are closing on one dark point. The captains want a ruling. A Stillwright is standing in your doorway.',
    options: [
      {
        id: 'horn',
        label: 'Break the null field, restore the beacon',
        then: {
          text: 'It shouts, and eleven captains answer with a course, and then with cargo. When you turn round the doorway is empty, and the room has its echo back.',
          fx: [['pay', 'supply', 1], ['opinion', 'longtow', 9, 'Gave the convoy its beacon back'], ['opinion', 'stillwright', -9, 'Let the beacon shout again'], ['echo', 4]],
        },
      },
      {
        id: 'felt',
        label: 'Rule that the beacon stays silent',
        then: {
          text: 'The convoy scatters by dead reckoning. Ten ships report in. The last has lost its bow, and nine years. "Nine years is not nothing," says its captain, "even to us."',
          fx: [['opinion', 'stillwright', 11, 'Kept the beacon silent'], ['opinion', 'longtow', -7, 'Left a convoy blind'], ['echo', -6]],
        },
      },
      {
        id: 'lamps',
        label: 'Build them a beacon made of light',
        check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'strain' },
        on: {
          success: {
            text: 'One by one, days apart, eleven ships turn a few degrees round a hard blue point. In the doorway something vast and grey lets go of a breath it has been holding.',
            fx: [['toll', 0.4], ['opinion', 'longtow', 5, 'A beacon you can see'], ['opinion', 'stillwright', 8, 'Found a quiet way']],
          },
          failure: {
            text: 'The null field bends {lead}\'s light, and it arrives from two directions. One ship loses an engine finding out which of them is real.',
            fx: [['toll', 0.4], ['opinion', 'longtow', -5, 'Lit a beacon that lied']],
          },
        },
      },
    ],
    ignored: { text: 'Neither will leave without an answer, and the ships will not slow down.', fx: [['opinion', 'longtow', -3, 'Would not rule'], ['opinion', 'stillwright', -3, 'Would not rule']] },
  },
  {
    id: 'way_book',
    title: 'Proof of life',
    line: 'The Colloquy wants every face that has passed through our gate.',
    when: { all: [['season', '>=', 2], ['met', 'colloquy'], ['met', 'quittance']] },
    once: true,
    weight: 16,
    lasts: 2,
    face: 'colloquy',
    text: 'The Colloquy asks for our gate recordings: every fugitive who has come through, face and voice. Whoever is on no record does not exist in their law, and cannot be defended when the Reign comes to collect. In the same hour a message arrives from the Unbound, on a dead channel. "Records can be stolen."',
    also: [
      { when: ['choice', 'remainder', 'quoted'], text: 'You know of somebody who has been kept alive by one recorded line.' },
    ],
    options: [
      {
        id: 'open',
        label: 'Send the Colloquy the recordings',
        then: {
          text: 'They confirm each face as it arrives: alive, alive, alive. One is a child, who looked straight into the camera and held up ten fingers, to be counted properly.',
          fx: [['pay', 'insight', 0.8], ['opinion', 'colloquy', 9, 'Shared the gate recordings'], ['opinion', 'quittance', -8, 'Handed over our faces']],
        },
      },
      {
        id: 'blank',
        label: 'Wipe them, and tell both sides',
        then: {
          text: 'The Colloquy goes into mourning for a people lost in a single night. By morning somebody has left a key at the foot of our gate. It fits nothing we own, yet.',
          fx: [['opinion', 'colloquy', -7, 'Wiped the gate recordings'], ['opinion', 'quittance', 11, 'Forgot our faces'], ['echo', -2]],
        },
      },
      {
        id: 'draw',
        label: 'Ask each fugitive for a sound instead',
        check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'strain' },
        on: {
          success: {
            text: 'A whistle. Two taps. Eleven seconds of somebody breathing. The scholars tell {lead} that they can now prove each of these people lived, and nobody will ever prove who.',
            fx: [['pay', 'influence', 0.7], ['opinion', 'colloquy', 5, 'A breath for a name'], ['opinion', 'quittance', 5, 'A breath for a name']],
          },
          failure: {
            text: 'To the Colloquy a cough is not evidence. To the Unbound a voice is as good as a face. {lead} has offended both in one sentence.',
            fx: [['opinion', 'colloquy', -2, 'Offered them a cough'], ['opinion', 'quittance', -2, 'Asked for their voices']],
          },
        },
      },
    ],
    ignored: { text: 'They will strike everybody who passed our gate from the list of the living.', fx: [['opinion', 'colloquy', -4, 'Never answered about the recordings']] },
  },

  // ---- a listening post, and the small cultures --------------------------------------------------------------------------------------
  {
    id: 'way_leave',
    title: 'Listening post nine',
    line: 'The Reign has found us, and has not reported it yet.',
    when: { all: [['season', '<=', 2], ['met', 'escheat']] },
    once: true,
    weight: 14,
    lasts: 2,
    face: 'escheat',
    text: 'A very quiet voice, on a Reign channel. It belongs to the only operator of a listening post on a moon that lost its sun. They have been alone there for nine years, and four days ago they heard us. The report is ready. Before they send it they have a question. What is it like, having a sky?',
    also: [
      { when: ['lasting', 'lodger'], text: 'Tavik knows the post. It is where they send people who ask questions.' },
    ],
    options: [
      {
        id: 'host',
        label: 'Show them ours, live, until dawn',
        then: {
          text: 'Twelve telescopes follow the Milky Way over the desert, and {victim} stays on the line. Nobody speaks for hours. The report, when it goes in, says: background noise.',
          fx: [['deed', 'mercy'], ['strain', 'victim', -1], ['lasting', 'truce', 3]],
        },
      },
      {
        id: 'ask',
        label: 'Keep them talking, and record everything',
        check: { skill: 'accord', diff: -1, tags: ['talk'], harm: 'strain' },
        on: {
          success: {
            text: 'Patrol schedules, blind sectors, and one frequency that no operator is allowed to listen to. {lead} describes a sunset in return, and feels that it was cheap.',
            fx: [['pay', 'insight', 1.3], ['power', 'escheat', -3]],
          },
          failure: {
            text: '"This is an interrogation," says the voice, almost to itself. {lead} hears one key being pressed, and then the open channel, empty.',
            fx: [['opinion', 'escheat', -4, 'Questioned a lonely operator']],
          },
        },
      },
      {
        id: 'none',
        label: 'Cut every transmitter, and say nothing',
        then: {
          text: 'The base sits cold and dark for days. On the last night the voice comes back once, to an empty channel, and says goodnight.',
          fx: [['echo', -6]],
        },
      },
    ],
    ignored: { text: 'The report will go in, or it will not. You will never learn which, or why.' },
  },
  {
    id: 'way_tie',
    title: 'The last vote',
    line: 'The Luminary is split exactly in half, and the last vote is ours.',
    when: ['met', 'moths'],
    once: true,
    weight: 18,
    face: 'moths',
    text: 'Eight thousand lights hang in the gate chamber: the Luminary has sent us its whole parliament as a projection, and it is split down the middle. Half would put out the beacon on their highest tower, before the Reign sees it. Half will not. Three of their ships are still out there, steering by it.',
    also: [
      { when: ['friend', 'moths'], text: 'By their law only an ally may be asked. You are the only one they have ever had.' },
    ],
    options: [
      {
        id: 'again',
        label: 'Vote to keep the beacon burning',
        then: {
          text: 'Two of the ships come in by it within the week. The second has a hold full of supplies, and orders to bring them to whoever left the light on.',
          fx: [['pay', 'supply', 1.2]],
        },
      },
      {
        id: 'new',
        label: 'Vote to go dark',
        then: {
          text: 'The tower goes out, and eight thousand of them look up. They have never seen the stars without it. They send us what they see, and a question about one of them.',
          fx: [['pay', 'insight', 0.6], ['pay', 'influence', 0.6]],
        },
      },
      {
        id: 'amend',
        label: 'Move that it flashes, in a secret rhythm',
        check: { skill: 'accord', diff: 0, tags: ['talk', 'law'], harm: 'strain' },
        on: {
          success: {
            text: 'For a second the whole projection goes dark. Then both halves fold into one shape, wheeling over {lead}\'s head, and the chamber is as bright as noon.',
            fx: [['friend', 'moths', 1], ['pay', 'influence', 1]],
          },
          failure: {
            text: 'Which rhythm? By dawn there are thirty amendments, each in its own colour, and {lead} is still standing in the middle with both arms up.',
            fx: [['strain', 'lead', 1]],
          },
        },
      },
    ],
    ignored: { text: 'It will burn over your heads, day and night, until somebody decides.', fx: [['lasting', 'bad_sleep', 2]] },
  },
  {
    id: 'way_calf',
    title: 'Something is drinking the reactor',
    line: 'The reactor is losing power, and the cause is asleep against it.',
    when: ['met', 'shepherds'],
    once: true,
    weight: 18,
    face: 'shepherds',
    text: 'A stormgrazer calf, as long as a truck, lies curled round the reactor housing. Blue light runs under its hide with every breath, and with every breath the base goes dim. It must have followed a team home. The Stormherds want it back. Its mother has stopped a storm over their gate, and is searching it.',
    options: [
      {
        id: 'keep',
        label: 'Let it stay, and charge the shields',
        then: {
          text: 'What it cannot hold it sheds, straight into the blast doors. In a week they are humming. The Council would like to know why the plateau had no power for three nights.',
          fx: [['wall', 16], ['toll', 0.6], ['mandate', -2]],
        },
      },
      {
        id: 'home',
        label: 'Walk it home',
        then: {
          text: '{victim} goes ahead of it with a live cable, and every lamp on the way bursts. The Stormherds answer with seven notes, for a gate only the herds have used.',
          fx: [['chords', 1], ['friend', 'shepherds', 1], ['strain', 'victim', 1]],
        },
      },
      {
        id: 'farms',
        label: 'Let it feed the grid up north',
        then: {
          text: 'For three nights a city that has gone short all winter has light in every window. Eleven governments take the credit, and stop asking what we cost.',
          fx: [['mandate', 5], ['echo', 2], ['pay', 'supply', 0.4]],
        },
      },
    ],
    ignored: { text: 'It will find the lift shaft, then the plateau, and then somebody with a camera.', fx: [['mandate', -4]] },
  },
  {
    id: 'way_bolt',
    title: 'A hair out of true',
    line: 'The Anvil can hear something wrong with our gate, from theirs.',
    when: ['met', 'anvil'],
    once: true,
    weight: 18,
    lasts: 2,
    face: 'anvil',
    text: 'Hammer blows, coming through the water in groups. Maud\'s old decoder needs an hour with it. The Anvil can hear our gate from their own forge whenever it opens, and one blade of the wheel has slipped by the width of a hair. It grates. They would like to know how we can bear to stand next to it.',
    also: [
      { when: ['crew', 'teodor'], text: 'Teodor says that the gate has been complaining for weeks. He thought it was about him.' },
    ],
    options: [
      {
        id: 'turn',
        label: 'Shift it back while they listen',
        check: { skill: 'craft', diff: 0, tags: ['tech', 'lattice'], harm: 'strain' },
        on: {
          success: {
            text: 'Four rams, six metres of wheel, one hair. On the far side a hundred hammers stop at once. Then {lead} opens the gate, and it has never opened so easily.',
            fx: [['friend', 'anvil', 1], ['lasting', 'tailwind', 3]],
          },
          failure: {
            text: 'Two hairs. Now it sings, a thin high note, and everybody on the network who has ears can hear it. The Anvil send a single blow.',
            fx: [['echo', 4]],
          },
        },
      },
      {
        id: 'rattle',
        label: 'Ask them whether it will hold',
        then: {
          text: 'Longer than you will, they answer, if you open it slowly. So we open it slowly. People had been lying awake over that sound without knowing it.',
          fx: [['strain', 'all', -1], ['echo', -2]],
        },
      },
      {
        id: 'come',
        label: 'Ask them to come and do it',
        then: {
          text: 'Three blind smiths walk into the chamber as if they had built it. The foot takes a minute. Then they hear the blast doors, wince, and stay to do those too.',
          fx: [['toll', 0.9], ['friend', 'anvil', 1], ['wall', 8]],
        },
      },
    ],
    ignored: { text: 'They will go on hearing it, and they will tell others how we look after things.', fx: [['lose', 'influence', 1]] },
  },

  // ---- season three: worlds that are about to stop ---------------------------------------------------------------------------
  {
    id: 'way_wake',
    title: 'Everything they are',
    line: 'A world on the rim is sending us everything it has.',
    when: { all: [['season', '==', 3], ['silent', '>=', 1]] },
    once: true,
    weight: 20,
    lasts: 2,
    text: 'It has been coming in for thirty hours without a break: maps, languages, songs, the names of four million people. The next world in line for the Silence is sending us itself. The header says: "To be kept by Carillon until we answer again." Under that is a field for a signature, and it is empty.',
    also: [
      { when: ['choice', 'overdue', 'shown'], text: 'They have heard that you went dark first, and that you woke.' },
      { when: ['choice', 'overdue', 'secret'], text: 'They ask whether we know anything that might help. We do. We have told nobody.' },
    ],
    options: [
      {
        id: 'sign',
        label: 'Sign: we will keep it, and come',
        then: {
          text: 'A whole world cheers, on an open channel, until the channel closes. The receipt hangs beside the gate now. Teams put a hand on it on their way through.',
          fx: [['pay', 'influence', 1.1], ['mandate', 4], ['strain', 'all', 1]],
        },
      },
      {
        id: 'try',
        label: 'Reply that we will try, without promising',
        then: {
          text: '"Yours is the first answer that we believe," they send. The stream goes on, a little faster, and now it has jokes in it.',
          fx: [['deed', 'honesty'], ['pay', 'influence', 0.6], ['mandate', 1]],
        },
      },
      {
        id: 'read',
        label: 'Send {victim} to finish it with them',
        then: {
          text: '{victim} is there until the last archive closes, two days without sleep, and comes home with one thing that was not in the stream: an address, and who to ask for.',
          fx: [['chords', 1], ['pay', 'influence', 0.6], ['strain', 'victim', 2], ['echo', 3]],
        },
      },
    ],
    ignored: { text: 'The stream will end, on time, with the field still empty.', fx: [['mandate', -3], ['strain', 'all', 1]] },
  },
  {
    id: 'way_chairs',
    title: 'One city, complete',
    line: 'The Longtow have a whole city for sale, for almost nothing.',
    when: { all: [['season', '==', 3], ['silent', '>=', 1], ['met', 'longtow']] },
    once: true,
    weight: 20,
    lasts: 2,
    face: 'longtow',
    text: 'Reactors, shuttles, a hospital down to the last lamp. The captain bought it from people who live one jump from the Silence, and who took what they were offered. We can have it at the same price. On every machine somebody has left a note for its next owner. "Start her slowly. She has never let us down."',
    options: [
      {
        id: 'buy',
        label: 'Buy what we need, at that price',
        then: {
          text: 'All of it works. For weeks our engineers find more notes, inside panels, under covers. After a while they stop reading them out.',
          fx: [['pay', 'supply', 1.7], ['mandate', -3]],
        },
      },
      {
        id: 'more',
        label: 'Buy some, and pay the city its worth',
        then: {
          text: 'The money comes back: a price had been agreed. We send it again. The second time it stays there, and a whole city council has signed for it.',
          fx: [['pay', 'supply', 0.7], ['pay', 'influence', 0.6], ['deed', 'trade']],
        },
      },
      {
        id: 'store',
        label: 'Take it all, and keep it for them',
        then: {
          text: 'Crates line every corridor of the base, three high. The captain waives the freight. In four centuries this family has never carried a cargo that was meant to go back.',
          fx: [['toll', 0.8], ['mandate', 4], ['deed', 'mercy'], ['opinion', 'longtow', 7, 'Kept a city safe for its people'], ['pay', 'influence', 0.7]],
        },
      },
    ],
    ignored: { text: 'It will be broken up and sold further in, one machine at a time.', fx: [['mandate', -2]] },
  },
];
