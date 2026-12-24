// On worlds held by a power, and at great gates, vaults, crash sites, thermal fields and alloy veins.
import type { Encounter } from '../../core/types.ts';

// These places can lie on any kind of planet: no weather, plants or sky that would be false inside a wrecked ship.

export const encounters: Encounter[] = [
  // ---- held by the Reign: everybody is counted, and the count goes on ----

  {
    id: 'own_nothing',
    title: 'Still counting',
    power: 'escheat',
    tags: ['law', 'talk'],
    text: 'Row upon row of closed collars hang in the dark at neck height, with nobody in them. Under the Reign the dead go on owing. One has begun to glow red. It turns, slowly, towards a girl of twelve at the back of the hall: it was her father\'s. Two wardens clear the way, and will not look at her.',
    also: [
      { when: ['choice', 'standing', 'tenant'], text: 'You signed as subjects. In the third row a collar with no name on it has swung round to face you.' },
      { when: ['choice', 'hand', 'taken'], text: 'No order has carried a signature for weeks, one warden mutters. The collars have not noticed.' },
    ],
    options: [
      {
        id: 'pay',
        label: 'Pay what her father owed',
        then: { text: 'The red goes out. The collar drops, and breaks on the floor like a plate. One warden has a piece of it in his pocket before the other turns round. By morning the whole city knows.', fx: [['toll', 0.45], ['pay', 'influence', 1], ['deed', 'trade'], ['opinion', 'owner', 3, 'paid a dead man\'s debt']] },
      },
      {
        id: 'lent',
        label: 'Claim that her father was your agent',
        check: { skill: 'accord', diff: 1, tags: ['law', 'talk'] },
        on: {
          success: { text: '{lead} demands his back pay, ten years of it. The wardens open a table they have not used since training. By the Reign\'s own rates the Reign owes him. The collar falls out of the air.', fx: [['pay', 'influence', 1.4], ['deed', 'deceit'], ['deed', 'debt_relief']] },
          failure: { text: '"Then you will know his number," says the warden, politely. The collar turns away from the girl, and starts towards {lead}.', fx: [['deed', 'deceit']] },
        },
      },
      {
        id: 'sums',
        label: 'Audit everything the collar has counted',
        check: { skill: 'lore', diff: 2, tags: ['law'], harm: 'normal' },
        on: {
          success: { text: 'It has charged him for air, every day, in the sealed shaft where he had already died. {lead} reads that out. All over the hall, one after another, collars begin to open.', fx: [['pay', 'influence', 1.7], ['deed', 'debt_relief']] },
          failure: { text: 'There is a mistake, and it is in his favour. {lead} has said so aloud before the red gets brighter, all down the row.' },
        },
      },
    ],
    variants: [
      {
        text: 'The hum in this hall sits exactly at the height of your throat. It comes from collars, shut and empty and still counting: the Reign does not cancel a debt because somebody died of it. One drifts out of its row, red, and stops in front of a girl of twelve. "It only wants to be worn," says the warden.',
        also: [
          { when: ['choice', 'runaways', 'sheltered'], text: 'The second warden is staring at your insignia. "Two hundred and twelve," he says, without moving his lips. "Is it true?"' },
        ],
        swap: ['pay', {
          id: 'step',
          label: 'Let {victim} wear it for one night',
          then: { text: 'All night it searches {victim} for a name on any list. Towards dawn it divides the debt by nobody, and goes out. {victim} keeps feeling for it with two fingers.', fx: [['pay', 'influence', 0.8], ['strain', 'victim', 1], ['deed', 'debt_relief']] },
        }],
      },
      {
        text: '"Stand still and it will be quick," the warden tells the girl. He is perhaps twenty, and his own collar is flickering. Behind him hang the collars of everyone who ever died owing on this world, in rows, at the height of their throats. Her father\'s has left its row. It is red, and it has found her.',
        swap: ['pay', {
          id: 'work',
          label: 'Work his debt off before the shift ends',
          then: { text: 'Strangers are in no table, so your hour is counted as a fleet engineer\'s. You pull burnt cable out of a live shaft until none of you can make a fist. The collar fades to grey.', fx: [['pay', 'influence', 0.7], ['strain', 'all', 1], ['opinion', 'owner', 3, 'worked off a dead man\'s debt']] },
        }],
      },
    ],
  },

  {
    id: 'own_post_round',
    title: 'Mid-sentence',
    power: 'escheat',
    tags: ['talk', 'stealth'],
    text: 'Forty soldiers stand in ranks with one arm raised. Some have strapped the elbow to a rifle. From the tower comes the Regnant\'s yearly address, and for three days it has been stuck on a single vowel. No arm may drop before he has finished his sentence. Only their eyes follow you. The depot behind them is open.',
    also: [
      { when: ['choice', 'hand', 'taken'], text: 'Every tower in the system stopped in the same second. They believe that it was something they did.' },
      { when: ['lasting', 'lodger'], text: 'Tavik stood through one of these, for nineteen hours. You count rivets, he says. You never count people.' },
    ],
    options: [
      {
        id: 'tell',
        label: 'Tell them that the transmission has failed',
        check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'strain' },
        on: {
          success: { text: '{lead} says it at parade volume: equipment failure, stand down. One arm drops. Then you hear the other thirty-nine. The captain sits on the ground, and signs the depot over without reading it.', fx: [['pay', 'supply', 1.1], ['deed', 'honesty']] },
          failure: { text: 'The captain agrees with every word, with tears running down her face, and keeps her arm where it is. The man beside her writes down {lead}\'s name, left-handed.', fx: [['deed', 'honesty']] },
        },
      },
      {
        id: 'answer',
        label: 'Give the tower your spare power cells',
        then: { text: 'The vowel breaks, and the sentence ends as they all do: he is in good health. Forty arms fall. A boy starts to laugh and cannot stop. They load your packs themselves, with the wrong hand.', fx: [['toll', 0.35], ['pay', 'supply', 0.9], ['deed', 'trade'], ['opinion', 'owner', 4, 'let the Regnant finish his sentence']] },
      },
      {
        id: 'shed',
        label: 'Empty the depot while nobody may move',
        check: { skill: 'scout', diff: 1, tags: ['stealth'] },
        on: {
          success: { text: 'Crate after crate goes out past forty pairs of eyes. A boy in the front rank mouths two words at {lead}, over and over. {lead} works them out at the gate. Take me.', fx: [['pay', 'supply', 1.7], ['deed', 'theft']] },
          failure: { text: 'The vowel stops. In the silence {lead} is standing between the ranks with a crate on each shoulder, and forty arms are free.', fx: [['deed', 'theft']] },
        },
      },
    ],
    variants: [
      {
        text: 'You hear it a kilometre before you see anybody: one vowel, held by a voice that never takes a breath. The Regnant\'s yearly address has jammed. Below the loudspeaker stand forty soldiers of the Reign, saluting, on their third day. When he finishes they may lower their arms. Behind them the depot stands wide open.',
        also: [
          { when: ['choice', 'standing', 'unsigned'], text: '"Those are the ones who would not sign," says a sergeant, through his teeth. Nobody is able to point.' },
        ],
        swap: ['answer', {
          id: 'carry',
          label: 'Hold their arms up while they sleep',
          then: { text: 'They sleep in shifts, on their feet, each leaning on one of you, wrist in your hand. When the vowel dies at last you cannot lift your own packs. They carry those to the gate, full.', fx: [['pay', 'supply', 0.7], ['strain', 'lead', 1], ['strain', 'other', 1], ['opinion', 'owner', 4, 'held up a salute for them']] },
        }],
      },
      {
        text: '"Forgive me if I don\'t salute," says the captain. "I have only the one left." Her right arm is up, lashed to a length of pipe. So are those of the forty behind her. The Regnant\'s address stuck three days ago, halfway through a word, and the tower is still singing it. Beyond them is an open depot.',
        swap: ['tell', {
          id: 'tenant',
          label: 'Climb the tower and finish his sentence',
          check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'strain' },
          on: {
            success: { text: '{lead} finds the pitch, slides in under the vowel and ends it. "Is satisfied. Go to bed." Nothing like it has ever come out of that tower. The depot is guarded by nobody until noon.', fx: [['pay', 'supply', 1.1], ['deed', 'mercy']] },
            failure: { text: '{lead} has the voice exactly, and breathes in the middle. He never does. Down below forty heads turn.' },
          },
        }],
      },
    ],
  },

  // ---- held by the Longtow: news is money, and nobody hurries ----

  {
    id: 'own_small_change',
    title: 'The unlit lamp',
    power: 'longtow',
    tags: ['trade', 'talk'],
    text: 'Every lamp on the wall is one piece of news, and it dims as more people hear it. The brightest is known to two. The broker comes down a cable head first, holding on with two hands and turning you round with the other four. "I can fill your packs," she says. "Nobody has sold me what {victim} fears."',
    also: [
      { when: ['choice', 'neighbours', 'kept_dark'], text: 'One lamp is marked Earth, and it blazes. Your own governments have not been told what it says.' },
      { when: ['silent', '>', 0], text: 'Along the edge a few lamps have gone out without fading first. She has hung a cloth over them.' },
    ],
    options: [
      {
        id: 'tell',
        label: 'Sell her what {victim} is afraid of',
        then: { text: '{victim} says it quietly, and a new lamp comes on, white as a weld. The broker turns it to the wall, which is kind of her. Somebody will buy it tomorrow. {victim} carries the crates in silence.', fx: [['pay', 'supply', 0.95], ['strain', 'victim', 2]] },
      },
      {
        id: 'story',
        label: 'Sell her the hour when your gate woke',
        check: { skill: 'accord', diff: 0, tags: ['trade', 'talk'], harm: 'strain' },
        on: {
          success: { text: '{lead} does the hum with a palm flat on the rail, and then the water, climbing. All along the wall trading stops. The lamp comes on so bright that she pays before it can dim.', fx: [['pay', 'supply', 1.3], ['deed', 'trade']] },
          failure: { text: '"That one has been through here," says the broker. She finishes it for {lead}, including the last line in the old Director\'s log.' },
        },
      },
      {
        id: 'missing',
        label: 'Ask about the lamp that is never lit',
        check: { skill: 'lore', diff: 1, tags: ['trade'] },
        on: {
          success: { text: 'Every year for six centuries one buyer has bought the same piece of news, so that nobody else can. {lead} asks who. All six hands stop moving. She pays very well to have the question taken back.', fx: [['pay', 'supply', 1.4]] },
          failure: { text: '"That lamp is paid for," says the broker. Along the whole wall heads turn, to see who asked, and one of them leaves in a hurry.' },
        },
      },
    ],
    variants: [
      {
        text: '"Sold," says the broker, and a lamp above her goes from white to yellow. Now three people know. The Longtow trade in news, one lamp for each item, and the crates you want are stacked underneath. She comes along the rail on four hands until her face is level with yours. "What is {victim} afraid of?" she asks.',
        also: [
          { when: ['choice', 'runaways', 'handed_back'], text: 'Your own lamp has burned down to nothing. Everybody has heard what you did with two hundred and twelve people.' },
        ],
        swap: ['story', {
          id: 'goose',
          label: 'Invent a war, and sell her that',
          check: { skill: 'accord', diff: 1, tags: ['trade', 'talk'] },
          on: {
            success: { text: '{lead} gives it two fleets, a date and a hostage. She pays in full. Within the hour three strangers have come to buy that lamp, and one of them already seems to know the date.', fx: [['pay', 'supply', 1.5], ['deed', 'deceit']] },
            failure: { text: '"I sold that war when I was small," says the broker. "The hostage was taller." Two of her hands have closed round {lead}\'s wrists.', fx: [['deed', 'deceit']] },
          },
        }],
      },
      {
        text: 'A pilot ahead of you sells the last position of his own brother\'s ship. A lamp comes on, he gets his fuel, and he does not look at it. Next. The broker hangs by two hands and weighs you with the rest. "You, I have in stock," she says. "But what is {victim} afraid of?"',
        swap: ['missing', {
          id: 'first',
          label: 'Promise her your next discovery before anyone',
          then: { text: 'She clips a grey bead to your transmitter. Whatever you find, she will hear it first. The crates are yours. She does not pretend that hers will be the only ears on that frequency.', fx: [['pay', 'supply', 0.9], ['echo', 3], ['opinion', 'owner', 4, 'gave them first refusal on your news']] },
        }],
      },
    ],
  },

  {
    id: 'own_answer',
    title: 'One passenger, paid in full',
    power: 'longtow',
    tags: ['talk', 'trade'],
    nodes: {
      start: {
        text: 'It took the ship sixty years to bring her. She lies under frosted glass, asleep, about thirty years old. The man who paid was to be here to turn the key, and he is dead. His daughter has come. She is sixty-four, and never heard of any passenger. The captain will give the key to him and to nobody else.',
        also: [
          { when: ['choice', 'clog', 'sworn'], text: 'In Haven they have waited seven centuries for an answer. This is what it can look like when one comes.' },
          { when: ['flag', 'own_voices_saved'], text: 'You have nine hundred voices from another ship in your own vault. Some of those are late as well.' },
        ],
        options: [
          {
            id: 'hers',
            label: 'Talk the captain into trusting the daughter',
            check: { skill: 'accord', diff: 0, tags: ['talk', 'trade'] },
            on: {
              success: { text: '"And who pays for the next sixty years?" asks {lead}. The captain opens one of six hands. The frost clears. The sleeper looks up at an old woman, and calls her by a pet name.', fx: [['pay', 'supply', 1.4], ['deed', 'honesty']] },
              failure: { text: 'A bargain is with a person, says the captain, moving the key to a hand further away. {lead} may go on. The last objection took nine years.' },
            },
          },
          {
            id: 'question',
            label: 'First find out who the sleeper is',
            check: { skill: 'lore', diff: 0, tags: ['trade'], harm: 'strain' },
            on: {
              success: { text: 'The ship keeps every word that is spoken on its ramp. {lead} finds the day she boarded: a man\'s voice, telling a very small girl that it will not take long.', goto: 'known' },
              failure: { text: 'The record has been sold so often that there are five of it. In one she is a thief. In another she is contagious. The crowd on the dock has bought both.', goto: 'horse' },
            },
          },
          {
            id: 'buy',
            label: 'Buy her as unclaimed cargo, and wake her',
            then: { text: 'By law you own her for the time it takes to tear up the paper. She sits up, gives her name, and asks for her husband. The daughter grips the case. She knows that name.', fx: [['toll', 0.25], ['pay', 'supply', 0.9], ['deed', 'trade']] },
          },
        ],
      },
      known: {
        text: 'She is the daughter\'s mother. She was dying, and out there the years go by more slowly: sixty for a cure, two for her. The cure was found long ago. Her husband never told the child, who was four and went to a funeral. The child lays an old hand on the glass. "Well?" she asks. "Who is it?"',
        options: [
          {
            id: 'say',
            label: 'Tell her, and let her decide',
            check: { skill: 'accord', diff: -3, tags: ['talk'] },
            on: {
              success: { text: 'She has the key out of the captain\'s hand before it is offered. The woman who sits up is cold, and thirty, and looks past all of you for a little girl.', fx: [['pay', 'supply', 1.1], ['deed', 'honesty']] },
              failure: { text: '"No," she says. "I had a mother. I was at the funeral." She walks to the far end of the dock, and stands there with her back to the case until the lamps go down.', fx: [['deed', 'honesty']] },
            },
          },
          {
            id: 'lose',
            label: 'Ask the captain to call her a stranger',
            then: { text: 'No Longtow has ever falsified a manifest, and you have to show him where. The sleeper wakes in good health among people she does not know, and asks an old woman for the time.', fx: [['pay', 'supply', 0.8], ['deed', 'mercy'], ['opinion', 'owner', -5, 'had a captain falsify his manifest']] },
          },
        ],
      },
      horse: {
        text: 'By now the daughter has heard all five versions. The case has been off the ship\'s power for an hour, and the frost on the glass has started to run. "If it is catching," says a voice at the back, "should that be getting warmer?" The captain has closed three hands round the key and is looking at his ramp.',
        options: [
          {
            id: 'open',
            label: 'Have him open it before the whole crowd',
            check: { skill: 'accord', diff: 2, tags: ['talk', 'trade'] },
            on: {
              success: { text: 'He turns the key with his eyes shut. A young woman sits up, breathing well. She and the daughter push back their hair with the same hand, in the same way, and the whole dock goes quiet.', fx: [['pay', 'supply', 1.1], ['deed', 'honesty']] },
              failure: { text: 'He will not, and the crowd decides for him. The case goes back up the ramp at a run, for another sixty years, and {lead} is between the crowd and the ramp.' },
            },
          },
          {
            id: 'home',
            label: 'Power the case, and wait with the daughter',
            then: { text: 'You run a line from your own packs. All night she sits by the glass and tells the stranger about her mother, who died young. You look at the two faces. Nobody says it.', fx: [['pay', 'supply', 0.5]] },
          },
        ],
      },
    },
    variants: [
      {
        text: '"Passenger, one, asleep. Paid in full," the captain reads out, and nobody answers. His ship has been sixty years on the way. The man who paid is dead. A woman of sixty-four has come in his place, and looks down through frosted glass at a sleeper of thirty. Her father never said a word. Without him there is no key.',
        also: [
          { when: ['choice', 'neighbours', 'told'], text: 'You told your own people everything, once. You remember the faces.' },
        ],
      },
      {
        text: 'Frost has grown over the name on the case. Under it lies a woman of about thirty, asleep for the sixty years this ship was under way. Longtow law is simple: the hand that paid turns the key. That hand is dead. The daughter it belonged to is sixty-four, and wants to know who this is.',
        swap: ['buy', {
          id: 'grave',
          label: 'Carry the case to where he lies',
          then: { text: 'To him in person, says the contract. So you carry it there, and the captain lays the key on the stone and salutes a delivery. Nobody stops the daughter when she picks it up.', fx: [['pay', 'supply', 0.9], ['strain', 'lead', 1], ['strain', 'other', 1]] },
        }],
      },
    ],
  },

  // ---- held by the Colloquy: you live for as long as you are connected ----

  {
    id: 'own_quoted',
    title: 'Not born yet',
    power: 'colloquy',
    tags: ['talk', 'law'],
    text: 'Eleven relays hang at head height, lit and waiting, with an empty place between them. One step away stands a small scholar called Ihl. By law nobody here is alive until the shared mind has them, and Ihl has been refusing for a year. At noon the relays go to somebody else, and there never was an Ihl.',
    also: [
      { when: ['crew', 'remainder'], text: 'Remainder has a message for anybody in this position: one can be legally dead and still extremely busy.' },
      { when: ['choice', 'remainder', 'sent_away'], text: 'You once met somebody whom these people had cut off. You had no bed for them.' },
      { when: ['flag', 'own_memory_free'], text: 'Two of the relays are watching your sleeves. Something left the archive with you, the last time.' },
    ],
    options: [
      {
        id: 'talk',
        label: 'Help Ihl to put the reason into words',
        check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'strain' },
        on: {
          success: { text: '"Once you all hear me," says Ihl, "how will I know which one is me?" In nine thousand years the mind has not been asked that. It requests that Ihl stay outside, and keep looking.', fx: [['pay', 'influence', 1.05], ['deed', 'scholarship']] },
          failure: { text: 'Ihl talks for an hour. All of it is true, and none of it is an argument. The mind thanks {lead} for the attempt, and the relays move a little closer.' },
        },
      },
      {
        id: 'write',
        label: 'Forge a life\'s work in Ihl\'s name',
        check: { skill: 'lore', diff: 1, tags: ['talk'], harm: 'normal' },
        on: {
          success: { text: '{lead} plants nine papers and one scandal, all dated last century. The mind discovers that it has been citing Ihl for eighty years. Birth can hardly be refused to a source.', fx: [['pay', 'influence', 1.4], ['deed', 'deceit']] },
          failure: { text: 'The mind admires the forgery, and would like to meet the author. It means the whole of the author, now. It reaches for {lead}.', fx: [['deed', 'deceit']] },
        },
      },
      {
        id: 'mind',
        label: 'Stand in for the relays until noon',
        then: { text: 'The questions come in by radio and go out through your mouths, and Ihl answers every one. That counts as connected. When noon has passed none of you is quite sure which thoughts were your own.', fx: [['pay', 'influence', 0.6], ['strain', 'lead', 1], ['strain', 'other', 1], ['opinion', 'owner', 3, 'stood in for eleven relays']] },
      },
    ],
    variants: [
      {
        text: 'Small lights turn towards you, eleven of them, and turn away: you are not who they are for. They have kept a gap open between them for a year, wide enough for one head, and Ihl will not step into it. Whoever is not in the shared mind has never lived, says the law here. At noon it stops waiting.',
        also: [
          { when: ['crew', 'remainder'], text: 'Remainder has a message for anybody in this position: one can be legally dead and still extremely busy.' },
        ],
        swap: ['mind', {
          id: 'crust',
          label: 'Give Ihl a radio with an off switch',
          then: { text: 'The mind studies the switch for a long time. Nobody has ever been connected and able to stop. Ihl turns it on, says good morning to nine thousand years, and turns it off.', fx: [['toll', 0.25], ['pay', 'influence', 0.9], ['opinion', 'owner', 3, 'gave a scholar an off switch']] },
        }],
      },
      {
        text: '"Are you connected?" asks the small scholar. No, you say. "And yet you are here." Ihl takes your sleeve between two fingers, to make sure. Behind you eleven relays wait round an empty place in the air. If Ihl has not stepped in by noon they are given away, and by law nobody ever stood here holding your sleeve.',
        swap: ['write', {
          id: 'nephew',
          label: 'Ask the relays what they want',
          check: { skill: 'accord', diff: 1, tags: ['talk', 'law'] },
          on: {
            success: { text: 'That is not a question relays get. One of them leaves the others, crosses the gap and settles on Ihl\'s shoulder, unlit. Connected, says the law. It has never said how loudly.', fx: [['pay', 'influence', 1.4], ['deed', 'mercy']] },
            failure: { text: 'All eleven answer at once, straight into the bone behind the ear, where scholars keep a socket for it. {lead} does not have the socket.' },
          },
        }],
      },
    ],
  },

  {
    id: 'own_footnote',
    title: 'Nothing in that one',
    power: 'colloquy',
    tags: ['ruin', 'talk'],
    text: 'Each memory in this archive is a rod of glass with light moving in it, and there are miles of them. The one at {victim}\'s elbow is black, and warm, and it is knocking. A tall scholar stops in mid-sentence. "We have agreed," they say, as every relay turns to the wall, "that there is nothing in that one."',
    also: [
      { when: ['crew', 'remainder'], text: 'Remainder warned you about the black ones. They are never the empty ones.' },
      { when: ['flag', 'own_memory_free'], text: 'There is a gap on the shelf where one got out before. Since then they all knock.' },
    ],
    options: [
      {
        id: 'back',
        label: 'Hold it still while they seal it again',
        then: { text: 'The scholar works with both eyes shut, and thanks you at length, with sources. On the way out you pass a dozen more of them, and each one stops knocking until you have gone by.', fx: [['pay', 'insight', 0.6], ['opinion', 'owner', 6, 'helped them not to know something']] },
      },
      {
        id: 'read',
        label: 'Read it, and tell them what it says',
        check: { skill: 'lore', diff: 0, tags: ['ruin'], harm: 'strain' },
        on: {
          success: { text: 'It is one evening, six centuries ago, when every gate in the Lattice sounded a single note by itself. They all heard it, had no explanation, and voted that they had not. {lead} reads it into the record.', fx: [['pay', 'insight', 1.1], ['deed', 'scholarship']] },
          failure: { text: 'It is the worst day of somebody\'s life, with the edges still on. {lead} comes out of it speaking a language that nobody in the hall admits to knowing.' },
        },
      },
      {
        id: 'sleeve',
        label: 'Walk out with it up a sleeve',
        check: { skill: 'scout', diff: 1, tags: ['stealth'], harm: 'light' },
        on: {
          success: { text: 'It keeps still against {lead}\'s arm all the way to the gate. There it lights up, and plays its one evening again and again, faster each time, like somebody who has finally been asked.', fx: [['pay', 'insight', 1.8], ['deed', 'theft'], ['flag', 'own_memory_free']] },
          failure: { text: 'Halfway down the hall it starts knocking again, against {lead}\'s ribs. Several hundred relays turn round.', fx: [['deed', 'theft']] },
        },
      },
    ],
    variants: [
      {
        text: 'Knock. Knock. The scholar who is showing you the archive talks a little louder. Around you stand memories nine thousand years deep, one glass rod for each, alight from end to end. Next to {victim} there is a black one, trembling on its shelf. "That is empty," says the scholar, whom nobody had asked. Their relays have all gone dark.',
        also: [
          { when: ['crew', 'remainder'], text: 'Remainder warned you about the black ones. They are never the empty ones.' },
        ],
        swap: ['back', {
          id: 'sit',
          label: 'Get the scholar to remember it aloud',
          check: { skill: 'accord', diff: -1, tags: ['talk'], harm: 'strain' },
          on: {
            success: { text: '"I was there," the scholar says. Three others stop walking: so were they. It takes all four to tell it, one sentence each, and the knocking slows down until it could be a pulse.', fx: [['pay', 'influence', 0.9], ['deed', 'mercy']] },
            failure: { text: 'The scholar gets as far as the date. Every light in the hall blinks, once. Then the tour goes on, and nobody but {lead} remembers that there was a question.' },
          },
        }],
      },
      {
        text: '{victim} has stopped in front of the only dark thing in the archive. On both sides glass rods run off to the horizon, each a memory, each burning quietly. This one is black. When {victim} leans closer something inside knocks, twice. "Please do not encourage it," says a scholar behind you. "It has been decided that it did not happen."',
        swap: ['sleeve', {
          id: 'forge',
          label: 'Cast a false one, and keep the real',
          check: { skill: 'craft', diff: 1, tags: ['ruin'] },
          on: {
            success: { text: '{lead} blackens a rod of lamp glass, and leaves one screw loose inside so that it will knock. They seal it with honours. The true one lies warm against {lead}\'s back.', fx: [['pay', 'insight', 1.6], ['deed', 'deceit'], ['flag', 'own_memory_free']] },
            failure: { text: 'It is a perfect copy, and it is silent. The scholar holds it to one ear, puts it down, and bends to listen to {lead}\'s coat.', fx: [['deed', 'deceit']] },
          },
        }],
      },
    ],
  },

  // ---- held by the Stillwrights: null fields over everything, and nobody says why. They do not speak in this file. ----

  {
    id: 'own_trumpet',
    title: 'On approach',
    power: 'stillwright',
    tags: ['talk', 'stealth'],
    text: 'A wrench falls here, and lands without a sound. The Stillwrights keep the whole colony under a null field, and no signal gets in or out. Yet every night a ship calls on Corin\'s hidden receiver, on approach, asking for a light. It is his sister\'s. He writes on his palm: why does she never land?',
    also: [
      { when: ['lasting', 'promise'], text: 'You have promised the Stillwrights quiet. The field runs off a box that one of you could lift.' },
      { when: ['choice', 'quiet', 'broken'], text: 'The grey shapes beside the generator moved back when you came in. They know what your word is worth.' },
    ],
    options: [
      {
        id: 'cut',
        label: 'Cut the null field, and let him answer',
        then: { text: 'Pumps, boots, breath: the whole colony hears itself, and people hold their ears and laugh. Her call goes out past you and is gone. All along the wall grey shapes get up, in pain, and leave.', fx: [['pay', 'influence', 1], ['echo', 5], ['deed', 'noise']] },
      },
      {
        id: 'walk',
        label: 'Walk him out past the edge',
        check: { skill: 'scout', diff: -1, tags: ['stealth'], harm: 'light' },
        on: {
          success: { text: 'The field ends like a wall, and your own footsteps come back, deafening. There is no ship on that frequency now. Corin calls anyway. The voice that answers is hers, eleven years older, and furious.', fx: [['pay', 'influence', 1.3], ['deed', 'mercy']] },
          failure: { text: 'Every sound the field has ever pushed out is piled up along its edge. {lead} walks into all of it at once, and shouts, and that carries.', fx: [['deed', 'noise']] },
        },
      },
      {
        id: 'fingers',
        label: 'Trace the call, and tell him the truth',
        check: { skill: 'lore', diff: 0, tags: ['talk'], harm: 'strain' },
        on: {
          success: { text: 'The call is eleven years old. It was inside when the field went up, and it has been going round ever since, looking for a way out. Corin nods. He had wanted somebody else to say it.', fx: [['pay', 'influence', 1.1], ['deed', 'honesty']] },
          failure: { text: '"She must be close," writes {lead}. Corin thanks {lead.them}, and puts the floor back. That is what everybody writes.' },
        },
      },
    ],
    variants: [
      {
        text: 'Your radio dies in the middle of a word, then your footsteps do. Here the Stillwrights keep a null field over everything, and people talk with chalk. Corin pulls you down to a receiver that should not work. A ship is calling: on approach, please show a light. My sister, he writes. Every night, for years.',
        also: [
          { when: ['lasting', 'promise'], text: 'You have promised the Stillwrights quiet. The field runs off a box that one of you could lift.' },
        ],
        swap: ['cut', {
          id: 'evening',
          label: 'Ask the Stillwrights for one open hour',
          check: { skill: 'accord', diff: 1, tags: ['talk'], harm: 'strain' },
          on: {
            success: { text: 'It takes until dark, and no words. Then a grey thing the size of a cargo pod folds itself over the generator, and the world has sound in it. For the whole hour it lies there and shakes.', fx: [['pay', 'influence', 1.5], ['opinion', 'owner', 3, 'asked before you made a noise']] },
            failure: { text: 'They hear {lead} out, and it hurts them. Then one comes and lies down beside the receiver, very gently, and that stops as well.' },
          },
        }],
      },
      {
        text: 'Six hundred people live here without one echo, under Stillwright null fields that no transmission has crossed in eleven years. In a cellar Corin takes your hand and lays it on a loudspeaker, so that you can feel what he has found. A woman\'s voice. On approach. Show me a light. "My sister," say his lips.',
        swap: ['walk', {
          id: 'mute',
          label: 'Build a beam thin enough to slip out',
          check: { skill: 'craft', diff: 0, tags: ['tech'] },
          on: {
            success: { text: '{lead} squeezes the signal until it fits between two threads of the field. Corin sends four words. The answer takes six minutes. She landed somewhere else, long ago, and has never stopped calling.', fx: [['pay', 'influence', 1.1], ['deed', 'mercy']] },
            failure: { text: 'The beam catches in the weave of the field and runs along it. For one second every wall in the colony shouts his name, and the transmitter burns in {lead}\'s hands.', fx: [['deed', 'noise']] },
          },
        }],
      },
    ],
  },

  {
    id: 'own_swallowed',
    title: 'The splinter',
    power: 'stillwright',
    face: 'stillwright',
    tags: ['medical', 'tech'],
    text: 'Grey, soft and as big as a cargo pod, the Stillwright lies on its side, its own silence pulled tight round it. A splinter of gate alloy is stuck in its flank. Whenever a gate opens, on any world, the splinter sings and the whole body clenches. Some of those gates are yours. Its people wait at a distance.',
    also: [
      { when: ['choice', 'quiet', 'kept'], text: 'It knows you. You kept your word. The silence round it opens, exactly as wide as one person.' },
    ],
    options: [
      {
        id: 'listen',
        label: 'Find the splinter\'s note, and cancel it',
        check: { skill: 'lore', diff: -1, tags: ['medical'], harm: 'strain' },
        on: {
          success: { text: '{lead} hums a note against the metal and bends it until both go quiet. The whole great body lets go. The splinter slides out by itself, and later there are crates beside your packs.', fx: [['pay', 'supply', 0.8], ['deed', 'mercy']] },
          failure: { text: '{lead} leans in close, and loses the room, the others, and then the beat of {lead.their} own heart. It takes an hour to believe in it again.' },
        },
      },
      {
        id: 'squeeze',
        label: 'Pull it out by hand',
        check: { skill: 'force', diff: -1, tags: ['medical'] },
        on: {
          success: { text: 'Boots against its flank, both hands on the metal, and it comes on the third pull, screaming all the way. Then nothing screams. That night its people stack crates beside your gate, without one sound.', fx: [['pay', 'supply', 1.3], ['deed', 'mercy']] },
          failure: { text: 'Far away a gate opens. The splinter sings, with {lead} holding on to it.', fx: [['deed', 'mercy']] },
        },
      },
      {
        id: 'seam',
        label: 'Cut it out, and keep the null tissue',
        check: { skill: 'craft', diff: 0, tags: ['tech'] },
        on: {
          success: { text: 'It comes out with an armful of flesh round it that goes on swallowing sound. {lead} packs that in cases. The patient breathes again. What may be its eyes are following the cases.', fx: [['pay', 'supply', 1.6], ['opinion', 'owner', -6, 'took silence out of a patient']] },
          failure: { text: 'The first cut opens whatever it is that makes the quiet. For a full minute {lead} has no up, no down and no name.', fx: [['opinion', 'owner', -6, 'cut a patient in the wrong place']] },
        },
      },
    ],
    variants: [
      {
        text: 'Something is singing, and nothing on this world is allowed to sing. In the middle of a null field lies a Stillwright, huge and grey, with a finger of gate alloy in its side. The metal answers every gate that opens anywhere, and each time that soft bulk goes hard. Its people stand far off, holding each other.',
        also: [
          { when: ['lasting', 'promise'], text: 'You promised them quiet. It has felt each time you kept your word, and each time you came close.' },
        ],
        swap: ['seam', {
          id: 'sneeze',
          label: 'Shield it until the gates go quiet',
          then: { text: 'You prop your packs round it and take the notes yourselves, in the teeth, all night. Towards dawn there is an hour when nobody travels. The muscle lets go, and the metal drops out.', fx: [['pay', 'supply', 0.7], ['strain', 'lead', 1], ['strain', 'other', 1], ['deed', 'mercy']] },
        }],
      },
      {
        text: 'They have laid a trail of dead radios to bring you here. At the end of it lies one of them, a grey hill of a creature, with a bright splinter of gate alloy in its side. It starts to hum. Somewhere a gate has opened. You feel the clench through the ground. All the others are facing you.',
        swap: ['squeeze', {
          id: 'feed',
          label: 'Pack the wound with your dampers',
          then: { text: 'Everything that swallows sound goes in: panels, sleeves, the lining of {victim}\'s helmet. The splinter sings, then hums, then only thinks about it. It will always be in there. They seem to know that you know.', fx: [['toll', 0.25], ['pay', 'supply', 1], ['deed', 'mercy']] },
        }],
      },
    ],
  },

  // ---- held by the Unbound: always about to leave ----

  {
    id: 'own_beans',
    title: 'The heart in the wall',
    power: 'quittance',
    tags: ['talk', 'tech'],
    text: 'Two hundred people live inside this wall, in a gap one metre wide, with their cut collars hung along the cables. What hides them from the scanners is Kessim. She is seventy, she lies wired into the power line, and her heartbeat covers theirs. They heard your gate, so tonight they run. Kessim cannot be moved.',
    also: [
      { when: ['choice', 'runaways', 'sheltered'], text: 'One of them has a cousin under your mountain. He asks if it is true that the doors there open from the inside.' },
      { when: ['choice', 'runaways', 'handed_back'], text: 'Nobody meets your eye. They know where you sent two hundred and twelve people.' },
    ],
    options: [
      {
        id: 'boots',
        label: 'Build a machine to beat in her place',
        check: { skill: 'craft', diff: 0, tags: ['tech'] },
        on: {
          success: { text: '{lead} makes it from a coolant pump, and teaches it to skip when she skips. At midnight it goes on beating in the wall, and Kessim walks out past it on her own feet.', fx: [['pay', 'influence', 1.3], ['deed', 'mercy']] },
          failure: { text: 'The machine beats perfectly. No heart does, and the scanners know it. {lead} tears the leads out again with bare hands, and Kessim lies back down.', fx: [['deed', 'mercy']] },
        },
      },
      {
        id: 'nobody',
        label: 'Convince them that nobody followed you',
        check: { skill: 'accord', diff: 1, tags: ['talk'] },
        on: {
          success: { text: 'An old man looks {lead} over for a long time. Then he takes his boots off. All down the wall, metre after metre, you hear two hundred people do the same.', fx: [['pay', 'influence', 1.3], ['deed', 'honesty']] },
          failure: { text: 'They have heard that before, from people who believed it. Four minutes later the gap is empty from end to end. Only Kessim is left, listening politely to {lead}.', fx: [['deed', 'honesty']] },
        },
      },
      {
        id: 'watch',
        label: 'Guard the way in tonight, so they stay',
        then: { text: 'Nobody comes. Towards morning all of them are asleep at the same time, which has not happened since the collars came off. Kessim is awake. She has been covering your heartbeats too.', fx: [['pay', 'influence', 0.7], ['strain', 'all', 1], ['deed', 'mercy'], ['opinion', 'owner', 4, 'stood guard for a night']] },
      },
    ],
    variants: [
      {
        text: 'Put your ear to this wall, and it has a pulse. Behind the panel, in a gap as wide as your shoulders, stand two hundred people with their packs on. They heard your gate. The pulse is Kessim\'s. She lies among the cables, a wire in each wrist, and drowns them out for the scanners. She is not packed.',
        also: [
          { when: ['choice', 'runaways', 'handed_back'], text: 'Nobody meets your eye. They know where you sent two hundred and twelve people.' },
        ],
        swap: ['watch', {
          id: 'buy',
          label: 'Trade her place for your shield unit',
          then: { text: 'Your unit goes into the gap where she lay. It hides them as well as she did, and eats ten times as much. Kessim pays for it herself, in Reign silver, and will not be argued with.', fx: [['toll', 0.3], ['pay', 'influence', 0.9], ['deed', 'trade'], ['opinion', 'owner', 4, 'bought Kessim out of the wall']] },
        }],
      },
      {
        text: '"Go without me," says the woman in the wall, for the third time, and nobody moves. A cable enters each of her wrists. Her heart is the only one the scanners can hear, and it hides two hundred others in the gap behind the plates. They heard your gate, and have to run. Now they are looking at your tools.',
        swap: ['nobody', {
          id: 'door',
          label: 'Cut out the wall with her in it',
          check: { skill: 'force', diff: 0, tags: ['hazard'], harm: 'heavy' },
          on: {
            success: { text: 'Three hundred kilos of plate come loose, with Kessim in the middle, still beating. {lead} takes the front. She has guided people out of here for years, and has never seen the way.', fx: [['pay', 'influence', 1.4], ['deed', 'mercy']] },
            failure: { text: 'The section comes free, and so does everything that it was holding up. Kessim\'s heart does not miss a beat. {lead}\'s does.', fx: [['deed', 'mercy']] },
          },
        }],
      },
    ],
  },

  {
    id: 'own_chair',
    title: 'The man who fitted them',
    power: 'quittance',
    tags: ['talk', 'law'],
    text: 'Behind the glass of the airlock stands a man in a lit collar. On your side everybody has the scar of one, and he fitted most of them. Last month he refused to do a child. Now he wears his own, and at dawn it will report where he is. "You are leaving anyway," they tell you. "You decide."',
    also: [
      { when: ['choice', 'runaways', 'sheltered'], text: '"You opened your door to two hundred and twelve," somebody says. "Did you ask each of them what they had done?"' },
      { when: ['choice', 'runaways', 'handed_back'], text: '"Why them?" somebody says. "We know what they do with people who knock."' },
    ],
    options: [
      {
        id: 'speak',
        label: 'Speak for letting him in',
        check: { skill: 'accord', diff: 0, tags: ['talk', 'law'] },
        on: {
          success: { text: '"Which of you never did what the collar said?" asks {lead}. It stays quiet for a long time. Then a woman pulls the lever, and a dozen people who know how it is done start on his.', fx: [['pay', 'influence', 1.1], ['deed', 'mercy']] },
          failure: { text: 'They let {lead} finish. Then an old man opens his shirt and shows what a badly fitted collar does, and the lamp over the lock stays red.', fx: [['deed', 'mercy']] },
        },
      },
      {
        id: 'tape',
        label: 'Cut the collar off him first',
        check: { skill: 'craft', diff: 0, tags: ['law', 'tech'] },
        on: {
          success: { text: 'He tells {lead} where to cut, in the calm voice he used to use on them. The light dies and the collar falls. He has closed four thousand of those, and never heard one open.', fx: [['pay', 'influence', 1.4], ['deed', 'debt_relief']] },
          failure: { text: 'His hands know the work and his neck does not trust it. He flinches. The collar tightens, white hot, on {lead}\'s fingers.', fx: [['deed', 'debt_relief']] },
        },
      },
      {
        id: 'along',
        label: 'Take him with you, as far as the gate',
        then: { text: 'He ties a scarf over the light and goes where you tell him. All the way to the gate he says names under his breath, in the order he fitted them. You lose count at three hundred.', fx: [['pay', 'influence', 0.6], ['strain', 'lead', 1], ['strain', 'other', 1], ['opinion', 'owner', 3, 'took the collar smith off their hands']] },
      },
    ],
    variants: [
      {
        text: 'The light in the airlock is red, and it comes from his neck. He fitted collars for the Reign until they brought him a child. He put down his tools, and they fitted him. On this side of the glass stand people he did before that. At dawn his collar will report where he is. Nobody will touch the lever.',
        also: [
          { when: ['choice', 'runaways', 'handed_back'], text: 'You are asked to choose. "They will know how to shut a door on him," somebody says.' },
        ],
        swap: ['speak', {
          id: 'ask',
          label: 'Ask the woman nearest the lever',
          check: { skill: 'accord', diff: 0, tags: ['talk'] },
          on: {
            success: { text: '"Let him say my number," she tells {lead}. Behind the glass he says it at once. Then he says her name, which was never on any form. She looks at him for a while, and pulls.', fx: [['pay', 'influence', 1.1], ['deed', 'mercy']] },
            failure: { text: 'She describes a fitting to {lead}, from the first click, leaving nothing out. When she has finished nobody can look up, on either side of the glass.' },
          },
        }],
      },
      {
        text: 'They vote with a hand on the glass: high for yes, low for no. The prints are level. Behind them waits a man in a burning collar, who once closed one on nearly every neck in this room. He stopped when it was a child\'s. At dawn the thing will tell the wardens where he is.',
        swap: ['along', {
          id: 'against',
          label: 'Put your own hand low',
          then: { text: 'He nods, and goes. They feed you, and nobody talks. At dawn his collar reports, from thirty kilometres away. He must have run all night to get it that far from them.', fx: [['pay', 'influence', 0.7], ['strain', 'all', 1], ['opinion', 'owner', 4, 'settled a vote']] },
        }],
      },
    ],
  },

  // ---- great gates: seven of them hold the Lattice up ----

  {
    id: 'own_brush',
    title: 'Needles',
    feature: 'great_bell',
    tags: ['climb', 'tech'],
    text: 'Metal is growing out of the great gate. Thin bright needles, each as long as an arm, all lean towards the same empty point overhead. When two of them touch, the gate groans and your teeth ache. A Custodian has been clipping them for longer than anybody has lived here. It has one blade left, and is sixty years behind.',
    also: [
      { when: { any: [['choice', 'overdue', 'told'], ['choice', 'overdue', 'secret'], ['choice', 'overdue', 'shown']] }, text: 'You know what it means when a gate has too much in it. This one is trying to grow a way out.' },
      { when: ['crew', 'maud'], text: 'Maud says that groan is a fifth, and flat, and that she would like not to hear it again.' },
    ],
    options: [
      {
        id: 'climb',
        label: 'Climb the wheel, and cut the longest',
        check: { skill: 'scout', diff: -1, tags: ['climb'] },
        on: {
          success: { text: 'Sixty metres up, down stops meaning anything, and {lead} cuts the rest at a walk. The needles fall sideways, into one bright drift, and you fill cases from it. The gate hums clear.', fx: [['pay', 'bellmetal', 1.2]] },
          failure: { text: 'Two needles touch with {lead} between them. The great gate groans, and every gate in the Lattice hears where that came from.', fx: [['echo', 2]] },
        },
      },
      {
        id: 'ladder',
        label: 'Build the Custodian a new set of blades',
        check: { skill: 'craft', diff: 1, tags: ['tech'], harm: 'light' },
        on: {
          success: { text: 'It opens and shuts each blade once, and goes straight up the wheel. By dark, alloy is coming down like hail. It never looks at {lead}. In the morning the cuttings lie stacked beside your packs.', fx: [['pay', 'bellmetal', 1.3]] },
          failure: { text: 'It accepts the new arm, and starts work at once, with {lead} still inside the harness. Each cut can be heard for a light year.', fx: [['echo', 2]] },
        },
      },
      {
        id: 'bottom',
        label: 'Clip the lower half, so it can recharge',
        then: { text: 'It watches your first hour. Then it folds up at the foot of the gate, and the light in it goes out. Nobody knows how long it has needed that. You cut until your hands will not close.', fx: [['pay', 'bellmetal', 0.5], ['strain', 'lead', 1], ['strain', 'other', 1], ['deed', 'mercy']] },
      },
    ],
    variants: [
      {
        text: 'You feel it in your teeth an hour before you see it, and then you see that it has fur. Bright needles of its own metal, as long as an arm, cover the great gate, all pointing at nothing. Where two of them meet, the metal cries out. Halfway up hangs a Custodian, clipping. They grow faster.',
        also: [
          { when: { any: [['choice', 'overdue', 'told'], ['choice', 'overdue', 'secret'], ['choice', 'overdue', 'shown']] }, text: 'You know what it means when a gate has too much in it. This one is trying to grow a way out.' },
        ],
        swap: ['bottom', {
          id: 'leave_green',
          label: 'Ask it what happens if it stops',
          then: { text: 'It comes down, and stands seven needles upright in the dust. It takes one away. The other six lean, and fall, in order. Then it goes back up, and you may keep the needles.', fx: [['pay', 'bellmetal', 0.4], ['pay', 'insight', 0.2]] },
        }],
      },
      {
        text: 'Snip. A needle of gate alloy comes down from ninety metres, singing, and stands upright in the ground beside {victim}. Up there a Custodian clings to the great gate and cuts with the only blade it has left. Thousands more have grown out of the wheel behind it. Where two of them touch, your eyes water.',
        swap: ['climb', {
          id: 'throw',
          label: 'Shake them off with blasting charges',
          check: { skill: 'force', diff: -1, tags: ['hazard'] },
          on: {
            success: { text: 'Three small charges, and one long note that goes out through every gate there is. When it has passed the air is full of falling metal, turning over and over in the light.', fx: [['pay', 'bellmetal', 1.1], ['echo', 2], ['deed', 'noise']] },
            failure: { text: 'The gate takes in the blast and keeps it for four seconds. {lead} has just stood up to look.', fx: [['echo', 2], ['deed', 'noise']] },
          },
        }],
      },
    ],
  },

  {
    id: 'own_teeth',
    title: 'Figures in the dust',
    feature: 'great_bell',
    tags: ['lattice', 'talk'],
    text: 'On some world a gate opens, and the black dust in front of the great gate jumps into a pattern: lines, knots, a star with one bent arm. The recorder, in a suit without a window, copies it on to glass, files it, and smooths the dust. Then you are brought a plate from the shelves. It is your gate.',
    also: [
      { when: ['silent', '>', 0], text: 'One shelf has been marked off with black thread. Those patterns have not come back.' },
      { when: ['res', 'echo', '>', 40], text: 'You have a shelf to yourselves. It is bending.' },
    ],
    options: [
      {
        id: 'bite',
        label: 'Lay your hands in the dust, and feel',
        check: { skill: 'lore', diff: 0, tags: ['lattice'] },
        on: {
          success: { text: 'The next one comes up through {lead}\'s wrists, elbows and jaw: seven notes, far out, from a door you have never opened. {lead} hums them into the log before they fade.', fx: [['chords', 1], ['pay', 'insight', 0.7]] },
          failure: { text: 'Nothing, for an hour. Then six gates in one second, and all their lines cross where {lead} is kneeling.' },
        },
      },
      {
        id: 'name',
        label: 'Tell the recorder who you are',
        check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'strain' },
        on: {
          success: { text: 'The recorder turns your plate over and writes on the back: people. There are four million plates in here, and that is the first word on any of them. After that you may open every cabinet.', fx: [['pay', 'insight', 1.2], ['deed', 'honesty']] },
          failure: { text: 'The blank helmet compares {lead} with the plate, for a long time. Then the plate is put back, under a different heading.', fx: [['deed', 'honesty']] },
        },
      },
      {
        id: 'tear',
        label: 'Take your plates while the dust is moving',
        check: { skill: 'scout', diff: 1, tags: ['stealth'] },
        on: {
          success: { text: 'Now nobody can look you up. {lead} reads the edge of the glass on the way back: dates, hours, and a line in another hand. This plate has been asked for before. Twice.', fx: [['pay', 'insight', 1.4], ['echo', -5], ['deed', 'theft']] },
          failure: { text: 'The dust draws whatever moves near the great gate. It draws {lead}, very clearly, with one arm inside the cabinet.', fx: [['deed', 'theft']] },
        },
      },
    ],
    variants: [
      {
        text: 'Four million sheets of glass stand on edge round the great gate, and each holds one pattern, traced in dust. Whenever a gate opens, anywhere, it draws its own figure on the ground here, and a recorder in a windowless suit makes a copy. It holds up one finger, reaches in without looking, and shows you yours.',
        also: [
          { when: ['silent', '>', 0], text: 'One shelf has been marked off with black thread. Those patterns have not come back.' },
        ],
        swap: ['name', {
          id: 'night',
          label: 'Keep the record for one night',
          then: { text: 'The recorder folds up where it stands. You copy fifty patterns before morning. The last one draws itself so faintly that you argue about it afterwards. The recorder files it under black thread.', fx: [['pay', 'insight', 0.9], ['strain', 'lead', 1], ['strain', 'other', 1], ['deed', 'mercy']] },
        }],
      },
      {
        text: 'Do not step on the dust. It lies black and flat before the great gate, and whenever a gate opens, on any world, it leaps into that gate\'s own pattern. A recorder in a windowless suit catches each one on glass. Now it turns, looks at you without a face, and draws your address on the air with one finger.',
        also: [
          { when: ['res', 'echo', '>', 40], text: 'You have a shelf to yourselves. It is bending.' },
        ],
        swap: ['tear', {
          id: 'pencil',
          label: 'Ask the recorder to draw you wrong',
          then: { text: 'In all this glass there is no false line. The recorder makes one: a single arm, bent the other way. Then it turns its blank helmet to the wall, and stays like that until you have gone.', fx: [['pay', 'insight', 0.7], ['echo', -4], ['deed', 'deceit']] },
        }],
      },
    ],
  },

  {
    id: 'own_cushion',
    title: 'Fourteen minutes',
    feature: 'great_bell',
    tier: [2, 4],
    tags: ['lattice', 'hazard'],
    text: 'Every fourteen minutes the great gate lets go. A white blade of light drops towards the settlement, without a sound, and breaks on one plate of alloy that hangs over four hundred sleeping people. The plate has burned so thin that you can see the gate through it. The new one is ready. Somebody has to go up there.',
    also: [
      { when: ['crew', 'peg'], text: 'Vesper has read the label. The plate was issued for one thousand strokes, and has had two million.' },
      { when: { any: [['choice', 'overdue', 'told'], ['choice', 'overdue', 'secret'], ['choice', 'overdue', 'shown']] }, text: 'It may be the only great gate that has found a way to let some of it out.' },
    ],
    options: [
      {
        id: 'catch',
        label: 'Hold the new plate up through one stroke',
        check: { skill: 'force', diff: -2, tags: ['lattice'], harm: 'grave' },
        on: {
          success: { text: '{lead} stands inside the light with the plate on both shoulders while the others drive the bolts. The shadow stays on the ground afterwards. What is left of the old plate is yours.', fx: [['pay', 'bellmetal', 1.9]] },
          failure: { text: 'The light comes twenty seconds early. {lead} does not let go of the plate.' },
        },
      },
      {
        id: 'between',
        label: 'Bolt it on between two strokes',
        check: { skill: 'craft', diff: 0, tags: ['lattice', 'tech'] },
        on: {
          success: { text: 'Fourteen bolts, thirteen minutes, and {lead} on the last one with both eyes shut. The light falls, and stops where it should. Nobody down there has even turned over.', fx: [['pay', 'bellmetal', 1.5]] },
          failure: { text: 'Thirteen bolts. {lead} knows it, and so, a second later, does the light.' },
        },
      },
      {
        id: 'ring',
        label: 'Wake everybody, and record one full stroke',
        then: { text: 'You walk all four hundred out, take the plate away, and let it fall on bare rock with every instrument running. It lasts one second, and wakes half the Lattice. In that second there is writing in it.', fx: [['pay', 'insight', 0.8], ['echo', 6], ['deed', 'noise']] },
      },
    ],
    variants: [
      {
        text: 'White. Then dark again, and four hundred people have not woken up. They were born under this. Between their roofs and the great gate hangs one plate of alloy, and every fourteen minutes it takes a stroke of light that would go through a mountain. Tonight you can see through it. The new one is ready to go up.',
        also: [
          { when: ['crew', 'peg'], text: 'Vesper has inspected the plate, and finds the people under it to be missing from the inventory.' },
        ],
        swap: ['ring', {
          id: 'clock',
          label: 'Convince the gate that it has just struck',
          check: { skill: 'lore', diff: 0, tags: ['lattice'], harm: 'light' },
          on: {
            success: { text: '{lead} plays the great gate its own last stroke, backwards. For half an hour it does nothing at all, as if it were listening for the rest. The plate goes up with time to spare.', fx: [['pay', 'bellmetal', 1.4], ['deed', 'deceit']] },
            failure: { text: 'The gate checks its records. It finds that it is behind, and catches up, twice, with {lead} at the controls.', fx: [['echo', 3]] },
          },
        }],
      },
      {
        text: '"You have thirteen minutes and forty seconds," says the woman with the bolts. Above her hangs a plate of alloy, burned as thin as paper. Above that stands the great gate. When the time is up it will send down a blade of white light, as it has all her life. Her children sleep underneath. The new plate is ready.',
        swap: ['between', {
          id: 'moment',
          label: 'Watch the light, and call the moment',
          check: { skill: 'scout', diff: 0, tags: ['hazard'] },
          on: {
            success: { text: 'Just before it falls, all the shadows lean in. {lead} sees it on the fourth stroke and calls it on the fifth. In the dark that follows the new plate slides home.', fx: [['pay', 'bellmetal', 1.5]] },
            failure: { text: '"Now," says {lead}, and the light agrees.' },
          },
        }],
      },
    ],
  },

  // ---- vaults: shut on purpose ----

  {
    id: 'own_two_keys',
    title: 'Two halves of a code',
    feature: 'vault',
    tier: [2, 4],
    tags: ['ruin', 'talk'],
    text: 'Two war machines kneel in front of the vault, tall as towers, each with its guns on the other. Their war ended generations ago. There are still pilots in them. Each has half the door code, and orders to fire if the other uses his. "Visitors," says one on the open channel. "I saw them first," says the other.',
    also: [
      { when: ['choice', 'neighbours', 'kept_dark'], text: 'One of them asks what you keep under your own mountain. Telescopes, you say. Both sets of guns twitch.' },
      { when: ['relic', 'half_a_bridge'], text: 'Whatever is in there hums. You have something at home, a model bridge, that hums the same.' },
    ],
    options: [
      {
        id: 'both',
        label: 'Talk both pilots into sending their half',
        check: { skill: 'accord', diff: 0, tags: ['talk', 'ruin'], harm: 'strain' },
        on: {
          success: { text: 'Two halves, one second apart. Inside hangs a bridge as long as an arm, resting on nothing. It was going to join their two countries. "Take it," says one of them at last. "We have the channel."',
            also: [{ when: ['relic', 'half_a_bridge'], text: 'You know how it stays up. That is to say, you know that it does.' }],
            fx: [['relic', 'half_a_bridge'], ['pay', 'influence', 1], ['deed', 'honesty']] },
          failure: { text: 'Each will send if the other goes first. {lead} counts down from three, and two turrets swing round to see who is giving orders.' },
        },
      },
      {
        id: 'back',
        label: 'Cut in from below, between the guns',
        check: { skill: 'craft', diff: 1, tags: ['ruin', 'tech'] },
        on: {
          success: { text: '{lead} comes up through the floor. A model bridge hangs there in the air, an arm long, held by nothing, over two armies\' sealed stores. You take it all. Outside they go on guarding the door.',
            also: [{ when: ['relic', 'half_a_bridge'], text: 'You know how it stays up. That is to say, you know that it does.' }],
            fx: [['relic', 'half_a_bridge'], ['pay', 'supply', 1.5], ['deed', 'theft']] },
          failure: { text: 'It has been mined from below, by both sides, and neither knew about the other. {lead} finds the place where the two fields overlap.', fx: [['deed', 'theft']] },
        },
      },
      {
        id: 'play',
        label: 'Leave it shut, and service both machines',
        then: { text: 'Filters, seals, coolant, always one machine and then the other, or the guns come up. They pay from their stores, in turns. At night one of them sings on the open channel, and the enemy corrects the words.', fx: [['pay', 'supply', 0.8]] },
      },
    ],
    variants: [
      {
        text: '"Not there," says a voice on your radio. "I would have to shoot through you." He sits in a machine tall as a tower, aiming at its twin across the door of a vault. "Thirty years," says the second pilot, "and he has never hit me." Each has half the code, and must fire if the other uses his.',
        also: [
          { when: ['choice', 'neighbours', 'told'], text: 'One of them asks whether your own side knows what you do out here. It does. There is a long pause on the channel.' },
        ],
        swap: ['play', {
          id: 'third',
          label: 'Offer to carry a third of the code',
          then: { text: 'They negotiate all night, and enjoy it. A third of the code leaves with you. If you are ever the only one left, says one of them, come and tell us what it was.', fx: [['toll', 0.25], ['pay', 'influence', 1.1], ['deed', 'trade']] },
        }],
      },
      {
        text: 'Two turrets swing towards you, see that you are not each other, and swing back. The machines under them are as high as towers, and were aiming across this vault before their pilots were born. The post is inherited. So is half of the code. "Do you know what is in there?" one of them asks. "Nobody has said."',
        swap: ['back', {
          id: 'chalk',
          label: 'Lay both sets of orders side by side',
          check: { skill: 'lore', diff: 1, tags: ['ruin'] },
          on: {
            success: { text: 'Same hand, same day. Two countries had paid for one bridge, and somebody sold each of them the other\'s treachery. {lead} reads it out. Both halves go in. There it hangs, an arm long, on nothing.',
            also: [{ when: ['relic', 'half_a_bridge'], text: 'You know how it stays up. That is to say, you know that it does.' }],
            fx: [['relic', 'half_a_bridge'], ['pay', 'insight', 1.3], ['deed', 'scholarship']] },
            failure: { text: 'Both sets of orders are trapped, in case the other side should ever read them. For this purpose {lead} is the other side.' },
          },
        }],
      },
    ],
  },

  {
    id: 'own_talking',
    title: 'They are nearly here',
    feature: 'vault',
    tags: ['ruin', 'tech'],
    text: 'Through the window in the vault door you see five people running towards you. They have been at it for seven hundred years. The dust behind their heels has not come down yet. A boot that was in the air when you arrived is still in the air. Scratched on the outside: do not open. They are nearly here.',
    also: [
      { when: ['lost', '>', 0], text: '"If we had got somebody in there in time," says {other}, and does not finish.' },
      { when: ['silent', '>', 0], text: 'You know worlds that went dark in less than one of their seconds.' },
    ],
    options: [
      {
        id: 'keyhole',
        label: 'Read the instruments in there with them',
        check: { skill: 'lore', diff: 0, tags: ['ruin'], harm: 'strain' },
        on: {
          success: { text: 'There is a clock on the wall behind them. {lead} watches one hand for a whole day, and has it: a second in there is thirty years out here. The woman in front, it turns out, is laughing.', fx: [['pay', 'insight', 1.4], ['deed', 'scholarship']] },
          failure: { text: '{lead} stays at the glass for six hours, looking for a dial. When the others come, the woman in front has changed the direction of her eyes. She is looking at {lead}.' },
        },
      },
      {
        id: 'open',
        label: 'Open it, and take what is inside',
        check: { skill: 'craft', diff: 0, tags: ['ruin', 'tech'] },
        on: {
          success: { text: 'The field folds. Five people come out at full speed, straight past you, and do not look back. What they were carrying lies on the floor. The far door, the one they were running from, is moving.', fx: [['relic', 'random'], ['pay', 'insight', 1.1], ['deed', 'desecration']] },
          failure: { text: 'The seal gives by a finger\'s width, with {lead}\'s hand in it. It is out again at once. For the rest of that day its pulse runs a long way behind the other one.' },
        },
      },
      {
        id: 'say',
        label: 'Each hold a message up to the glass',
        then: {
          text: 'You write them on the backs of ration cards, and wedge them inside the frame. It will be decades before the first eye reaches the first word. Nobody signs with a rank.',
          also: [{ when: ['lost', '>', 0], text: 'Some of them are only names.' }],
          fx: [['pay', 'insight', 0.5], ['strain', 'all', -1]],
        },
      },
    ],
    variants: [
      {
        text: 'The first of you to look in jumps back. Behind the glass a woman is running straight at the door with her mouth open. She does not arrive. Four more come after her, and dust, and none of it moves. This vault was sealed seven hundred years ago. On the outside is scratched: do not open yet.',
        also: [
          { when: ['lost', '>', 0], text: '"If we had got somebody in there in time," says {other}, and does not finish.' },
        ],
        swap: ['keyhole', {
          id: 'crack',
          label: 'Find where the field is thinnest, and listen',
          check: { skill: 'scout', diff: 0, tags: ['ruin'], harm: 'strain' },
          on: {
            success: { text: 'High up, in one corner, sound leaks through. In a whole day {lead} records a single syllable, as deep as machinery. Played fast enough it is a voice, and what it says is: wait.', fx: [['pay', 'insight', 1.4]] },
            failure: { text: '{lead} leans on the thin place, and goes in up to the shoulders. It takes the others all night to pull. {lead} has blinked once, and asks why everybody looks so old.' },
          },
        }],
      },
      {
        text: 'Whoever built this vault could not make it safe, so they made it slow. A year out here is less than a blink in there. Behind the thick little window five people come at a dead run, and their shadows have not moved in a lifetime. Scratched on the door: leave it shut. They have almost made it.',
        also: [
          { when: ['lost', '>', 0], text: '"If we had got somebody in there in time," says {other}, and does not finish.' },
        ],
      },
    ],
  },

  // ---- crash sites ----

  {
    id: 'own_sixes',
    title: 'Nine minutes out',
    feature: 'wreck',
    tags: ['talk', 'ruin'],
    text: '"Nine minutes to arrival," says the ship. "Please remain seated." It lies in three pieces, and you came in through the gap where the bridge was. The seats are empty. Every ninety seconds it corrects its course, and one dead engine twitches. It has been doing this for fifty years. The holds stay locked until it has landed.',
    also: [
      { when: ['room', 'workshop'], text: 'It asks which yard looks after you, and whether they are gentle.' },
    ],
    options: [
      {
        id: 'say',
        label: 'Tell it that it has crashed',
        check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'strain' },
        on: {
          success: { text: 'It says nothing for nine whole minutes. "Casualties?" it asks. {lead} has looked, and there is not one bone in here. "Then I did land them," says the ship, and opens the holds.', fx: [['pay', 'supply', 1], ['deed', 'honesty']] },
          failure: { text: '"Thank you, passenger," says the ship. A harness closes round {lead}. For nine minutes the lights scream, and it flies the approach again, and brings you all down alive.', fx: [['deed', 'honesty']] },
        },
      },
      {
        id: 'dots',
        label: 'Feed its instruments a perfect landing',
        check: { skill: 'craft', diff: 0, tags: ['ruin'] },
        on: {
          success: { text: 'Height, falling. Speed, falling. {lead} lets the numbers down as slowly as a good pilot would. "We have arrived," says the ship. Every lock in the hull opens, and the voice does not come back.', fx: [['pay', 'supply', 1.5]] },
          failure: { text: '{lead} shows it the ground. It has not seen ground for fifty years, and it brakes with everything that still works.' },
        },
      },
      {
        id: 'admire',
        label: 'Take a seat, and let it land you',
        then: { text: 'You close the harnesses and fly for nine minutes, in the dark, going nowhere. It is rough. It talks you through every second of it. At zero one hold opens, and then it is nine minutes again.', fx: [['pay', 'supply', 0.75], ['strain', 'lead', 1], ['strain', 'other', 1], ['deed', 'mercy']] },
      },
    ],
    variants: [
      {
        text: 'The lights come on as you climb aboard. "There you are," says a voice. "Please sit down, we are nine minutes out." Behind you there are eighty metres of nothing, and then the rest of the ship. It has been nine minutes out for fifty years. The holds, it regrets, stay shut until landing.',
        also: [
          { when: ['crew', 'teodor'], text: 'Teodor says a machine always knows. This one is being brave for the passengers.' },
        ],
        swap: ['dots', {
          id: 'hold',
          label: 'Strip its engine during the approach',
          check: { skill: 'force', diff: 0, tags: ['ruin'], harm: 'heavy' },
          on: {
            success: { text: '{lead} pulls the plates off an engine that still hopes. It twitches, and then has nothing left to twitch with. The ship reports a slight loss of power, and no cause for alarm.', fx: [['pay', 'supply', 1.7]] },
            failure: { text: 'It corrects its course. The engine is dead in every other respect, and {lead} is standing in front of it.' },
          },
        }],
      },
      {
        text: 'Sixty harnesses hang open, and a voice is telling them to stay calm. The ship is broken in three. For fifty years it has believed that it is nine minutes from landing, and has corrected for a wind that is not there. The cargo is intact, behind locks that open on arrival. "Is that you, Captain?" it asks.',
        swap: ['admire', {
          id: 'owner',
          label: 'Answer as the captain, and order it down',
          check: { skill: 'accord', diff: -1, tags: ['talk'] },
          on: {
            success: { text: '"I had lost you," says the ship. {lead} tells it to set her down gently, anywhere, take your time. It does. The locks open one after another, and then the lights go out, as they should.', fx: [['pay', 'supply', 1.1], ['deed', 'deceit'], ['deed', 'mercy']] },
            failure: { text: '"What was the last thing you said to me?" asks the ship. {lead} tries something kind. It was something else, and the harness closes.', fx: [['deed', 'deceit']] },
          },
        }],
      },
    ],
  },

  {
    id: 'own_mail',
    title: 'The wreck is healing',
    feature: 'wreck',
    tags: ['hazard'],
    nodes: {
      start: {
        text: 'The wreck is healing. New plate creeps over old, and the hole that you could have flown a shuttle through this morning is as wide as a door. Inside are cargo lockers. Further back burn nine hundred small amber lights: the last messages of the passengers. Somebody has wedged the gap with a steel beam, and the beam is bending.',
        also: [
          { when: ['choice', 'clog', 'sworn'], text: 'In Haven they would know what to do about nine hundred messages that nobody answered.' },
        ],
        options: [
          {
            id: 'in',
            label: 'Run in, and grab a case',
            check: { skill: 'force', diff: -2, tags: ['hazard'], harm: 'light' },
            on: {
              success: { text: 'Over the lip, four strides, left hand, out. The hull feels {lead} go by and calls, low and long, on a frequency that your radios can hear. The beam creaks.', fx: [['pay', 'supply', 0.85], ['echo', 1]], goto: 'again' },
              failure: { text: 'The deck has healed as well, smoother than it ever was, and {lead} goes down hard. By the time the others have pulled, the beam is folded and the wreck has no hole in it.' },
            },
          },
          {
            id: 'labels',
            label: 'Read the locker codes, then hook the best',
            check: { skill: 'lore', diff: 0, tags: ['ruin'] },
            on: {
              success: { text: '{lead} lies in the gap with a torch and reads the codes upside down: power cells, burn kits, field rations. Three casts with a line, three cases, and there goes the beam.', fx: [['pay', 'supply', 1.05]] },
              failure: { text: 'The codes are written in base nineteen. {lead} has just worked that out, rather beautifully, when the edge of the gap touches both shoulders.' },
            },
          },
          {
            id: 'letters',
            label: 'Leave the cargo, and save the messages',
            then: { text: 'Core after core, hand to hand, each as big as a thumb. You get all nine hundred. Through your gloves you can feel that some of them are still talking. Somewhere there are families.', fx: [['pay', 'influence', 0.7], ['strain', 'lead', 1], ['strain', 'other', 1], ['deed', 'mercy'], ['flag', 'own_voices_saved']] },
          },
        ],
      },
      again: {
        text: 'Now it is as wide as a pair of shoulders. Bright metal runs along both edges like wax, and where it has reached the beam you can no longer say which is the beam. A second row of lockers has slid forward, as if the ship were tidying up. The hull is warm to the touch.',
        options: [
          {
            id: 'more',
            label: 'Go in once more',
            check: { skill: 'force', diff: 0, tags: ['hazard'] },
            on: {
              success: { text: '{lead} comes out backwards with a case in each hand, and a stripe of silver down one sleeve, where the ship had begun to repair {lead.them}.', fx: [['pay', 'supply', 0.85], ['echo', 1]], goto: 'last' },
              failure: { text: 'The edges find {lead} before {lead} finds the locker. It takes everybody to pull. The ship lets go in the end, but keeps the case, the torch and most of a sleeve.' },
            },
          },
          {
            id: 'enough',
            label: 'That is enough',
            then: { text: 'You step back with what you have, and watch the last of it draw together without a seam. Then, inside, one after another, lights come on.' },
          },
        ],
      },
      last: {
        text: 'Sideways, breathing out, {victim} would just fit. There is one case left within reach. Beside it lies a glove, an old one, with the new deck grown over it as far as the wrist. The beam has stopped creaking. There is hardly any beam.',
        options: [
          {
            id: 'once',
            label: 'Once more, sideways',
            check: { skill: 'force', diff: 2, tags: ['hazard'] },
            on: {
              success: { text: 'The case comes out, and then {lead}. The gap is a line, and then it is not even that. From the inside, on the new hull, something knocks twice.', fx: [['pay', 'supply', 1.2], ['echo', 1]] },
              failure: { text: 'It closes on {lead} like a hand, quite gently, and does not stop. The cutting torch needs four minutes. Everybody counts them.' },
            },
          },
          {
            id: 'stop',
            label: 'Pull the beam out, and let it heal',
            then: { text: 'The ship shuts with a sound like a breath let go. You stand there with half a beam. Far down in the hull an engine turns over, once, for the first time in sixty years.' },
          },
        ],
      },
    },
    variants: [
      {
        text: 'Do not lean on the hull. It moves. Sixty years after the crash this ship is closing its own wounds, and the last hole is as wide as a door, with a steel beam jammed in it. You did not bring a beam. Inside are lockers, and at the back a wall of amber lights: every passenger\'s last message.',
        also: [
          { when: ['lasting', 'lodger'], text: 'Tavik told you once that a message nobody delivers weighs more every year. He has carried a few.' },
        ],
        swap: ['letters', {
          id: 'one',
          label: 'Take one message each, and deliver it',
          then: { text: 'You choose in the dark, by touch. {victim}\'s is still talking. Nobody plays one on the way back. You talk about who might be waiting, and how long anybody would.', fx: [['pay', 'influence', 0.4], ['strain', 'all', -1], ['flag', 'own_voices_saved']] },
        }],
      },
      {
        text: 'Tick, says the wreck, and another plate slides over the hole. After sixty years it is mending itself. There is one way in left, a gap with a steel beam wedged across it, and the metal is already climbing the beam. The lockers are close by. Far behind them blink the last messages of nine hundred passengers.',
        swap: ['labels', {
          id: 'wedge',
          label: 'Brace the gap before you go in',
          check: { skill: 'craft', diff: 0, tags: ['tech', 'hazard'], harm: 'light' },
          on: {
            success: { text: '{lead} sets three struts and keeps the edges hot, so that the metal forgets which way is closed. It lasts six minutes. You pass out cases for every one of them.', fx: [['pay', 'supply', 1.05]] },
            failure: { text: 'The hull takes the first strut for a rib, and straightens it. It leaves past everybody at the height of a head.' },
          },
        }],
      },
    ],
  },

  // ---- a thermal field ----

  {
    id: 'own_pockets',
    title: 'The ground breathes in',
    feature: 'spring',
    tags: ['ruin', 'hazard'],
    text: 'Once a minute the ground rises by a hand and lets out warm, clean air. Where that meets the cold, blue crystals grow, and one of them would heat an outpost for a year. Sleeping hollows lie all round the edge, made by at least seven species, some with too many elbows. Every one of them faces the middle.',
    also: [
      { when: ['met', 'wake'], text: 'By one hollow a date has been cut in the rock, in figures that you can read: 1287.' },
    ],
    options: [
      {
        id: 'pick',
        label: 'Work out which crystals are safe, and cut',
        check: { skill: 'lore', diff: 0, tags: ['ruin', 'hazard'], harm: 'normal' },
        on: {
          success: { text: 'The clear ones are full, the cloudy ones are spent, and the ones that sing are about to burst. {lead} works out that last part from some way off, and you fill every case.', fx: [['pay', 'supply', 1.5]] },
          failure: { text: 'There are three kinds, {lead} explains: full, spent and dangerous. There is also a fourth kind, and {lead} is holding it.' },
        },
      },
      {
        id: 'dig',
        label: 'Dig down to whatever is breathing',
        check: { skill: 'force', diff: 0, tags: ['hazard'] },
        on: {
          success: { text: 'A metre down lies one grey stone, exactly as warm as {lead}\'s hand. {lead} lifts it. The ground breathes out, and out, and does not breathe in. Round the edge the blue is already going.', fx: [['relic', 'warm_brick'], ['pay', 'supply', 1.2], ['deed', 'desecration']] },
          failure: { text: 'The ground breathes in, with {lead} up to the waist in it. It takes its time.', fx: [['deed', 'desecration']] },
        },
      },
      {
        id: 'turn_out',
        label: 'Take off your helmets, and sleep an hour',
        then: { text: 'The hollows fit, if you curl up. All of you dream of the same warm room, and nobody mentions it until the gate. Each of you has a blue crystal in one glove.', fx: [['pay', 'supply', 0.35], ['strain', 'all', -1]] },
      },
    ],
    variants: [
      {
        text: 'Your suit reports air. That has to be a fault, so {victim} lifts one corner of the visor, and it is not. Air comes up out of the ground, warm, as the whole field rises and sinks. Round it stand blue crystals, full of stored heat. Between them other travellers, with other bodies, have worn hollows to sleep in.',
        also: [
          { when: ['met', 'wake'], text: 'By one hollow a date has been cut in the rock, in figures that you can read: 1287.' },
        ],
        swap: ['pick', {
          id: 'cuttings',
          label: 'Split off seed crystals, and leave the columns',
          check: { skill: 'craft', diff: 0, tags: ['ruin'] },
          on: {
            success: { text: 'One tap along the right line, and a finger of blue drops into the case, already warm. {lead} takes thirty. By the time you have packed them the columns have closed over.', fx: [['pay', 'supply', 1.4]] },
            failure: { text: 'It is the wrong line. The column gives back nine years of heat in one second, all of it towards {lead}.' },
          },
        }],
      },
      {
        text: 'Seven species have slept here, and not one of them set a guard. Their hollows are worn into the rock: long, round, one like a star. They surround a field that breathes, up and down, and gives off blood-warm air. Where it cools stands a forest of blue crystal. One branch would run a heater for years.',
        swap: ['turn_out', {
          id: 'boots',
          label: 'Leave rations in a hollow, and rest',
          then: { text: 'Beside each hollow there is a niche, and there is something in most of them: wire, salt, a filter in a size you can use. You take a little, leave a little, and sleep like stones.', fx: [['toll', 0.2], ['pay', 'supply', 0.6], ['strain', 'all', -1]] },
        }],
      },
    ],
  },

  // ---- a vein of gate alloy ----

  {
    id: 'own_spilt',
    title: 'Wild gates',
    feature: 'quarry',
    tags: ['tech', 'lattice'],
    text: 'Gates are growing out of the rock. The vein has pushed up dozens of them: some would fit on a finger, one is taller than you, and none is quite closed. In the smallest stands a bead of upright water. Along the foot of the thickest run seven signs of writing. The last one is not finished.',
    also: [
      { when: ['choice', 'collateral', 'line_gone'], text: 'It is the writing that used to be on your own gate, before you let them file it off.' },
      { when: { not: ['choice', 'collateral', 'line_gone'] }, text: 'It is the same writing as on the foot of your own gate.' },
    ],
    options: [
      {
        id: 'drops',
        label: 'Snap off the smallest ones',
        check: { skill: 'craft', diff: -3, tags: ['tech'], harm: 'light' },
        on: {
          success: { text: 'They break like icicles. Each one hums by itself, and when {lead} puts two in the same pocket they hum together, and get warm. You carry them home well apart.', fx: [['pay', 'bellmetal', 0.45]] },
          failure: { text: 'This one is no wider than a coin, and it is open. Something on the other side has hold of {lead}\'s finger.' },
        },
      },
      {
        id: 'ladle',
        label: 'Cut free the one that is nearly closed',
        check: { skill: 'craft', diff: 0, tags: ['tech'] },
        on: {
          success: { text: 'It leaves the rock on a note that you feel in your knees, and in all the little ones the water shivers. {lead} straps the two ends well apart. Nobody wants them to meet on the way home.', fx: [['pay', 'bellmetal', 1.5], ['echo', 1]] },
          failure: { text: 'The saw finds the note of the metal. The metal passes it on: to the rock, to every gate in range, and to all of {lead}\'s teeth.', fx: [['echo', 2]] },
        },
      },
      {
        id: 'word',
        label: 'Cut out the writing, down to the root',
        check: { skill: 'craft', diff: 3, tags: ['tech', 'lattice'] },
        on: {
          success: { text: 'It takes all night. When the block comes free every bead of water in the rock falls at once. {lead} had counted seven signs on it. When you reach your gate there are eight.', fx: [['pay', 'bellmetal', 2.2], ['echo', 1], ['deed', 'desecration']] },
          failure: { text: 'It splits, straight through a sign. The vein pulls back into the rock like a hand from a flame, and what {lead} was holding goes with it.', fx: [['echo', 2], ['deed', 'desecration']] },
        },
      },
    ],
    variants: [
      {
        text: '{victim} is holding a gate between finger and thumb. It has water in it, and it grew here. All over this rock face the alloy has come up in circles, some as small as an eye, every one with a gap at the top. The thickest has writing on it. Nobody was ever here to write it.',
        also: [
          { when: ['crew', 'peg'], text: 'Vesper has turned the whole team round to face the other way. "They are not finished," it says. "Do not look."' },
        ],
        swap: ['ladle', {
          id: 'mould',
          label: 'Dig for the root they all grow from',
          check: { skill: 'craft', diff: 0, tags: ['ruin', 'tech'] },
          on: {
            success: { text: 'They are all one piece. {lead} follows it down to a plug of worked metal, with tool marks on it. Somebody set a cutting in this rock, and must have meant to come back.', fx: [['pay', 'bellmetal', 1.2], ['pay', 'insight', 0.3]] },
            failure: { text: 'The root has been under strain since before there was anybody to dig for it, and {lead} is the one who finds the end.' },
          },
        }],
      },
      {
        text: 'This vein of alloy is growing, and what it grows is gates. Wheel after wheel leans out of the rock, thin as wire, thick as a leg, and each stops just short of closing. The small ones hold water. The thickest has begun to write on itself, and has got as far as seven signs.',
        also: [
          { when: ['choice', 'collateral', 'line_gone'], text: 'It is the writing that used to be on your own gate, before you let them file it off.' },
        ],
        swap: ['drops', {
          id: 'splashes',
          label: 'Take the broken ones, and prop the rest',
          then: { text: 'You collect what has already snapped off, and wedge stones under everything that leans. It uses up the whole day. As you leave, one of the propped ones fills with water.', fx: [['pay', 'bellmetal', 0.5], ['strain', 'lead', 1], ['deed', 'mercy']] },
        }],
      },
    ],
  },
];
