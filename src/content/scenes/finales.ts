// The four last episodes.
import type { Episode, Fx, Option } from '../../core/types.ts';

// What these leave behind, for the page that follows (epilogues.ts):
//   fin_walked    Vacant Throne: a third of the soldiers went home without an answer
//   fin_void      Vacant Throne: the throne has been empty since 1427. fin_tonight: since tonight
//   fin_cracked   Relay, Last Gate: a great gate, or our own, has cracked
//   fin_alone     Relay: one world will not take its turn
//   fin_first     Relay: we went first. fin_last: we took the last watch
//   fin_wheel     Citadel: somebody went in under the engine. fin_rough: nobody did, and it stopped hard
//   fin_filed     The New Regnant: the message went with the others. fin_answered: it got an answer
//   fin_wake, fin_lamp, fin_ours   Last Gate: whom we called last
//   fin_listen    Last Gate: nobody, for twenty minutes
//   fin_early     Last Gate: shut down before the dark arrived
//   fin_clog      Last Gate: Aafke went home, and left us the shoe
// `dh_boy` comes from season3.ts, `s2_pair` from season2.ts.

// ---- Citadel: the guard on the steps ----------------------------------------------------------------------------
/** Without his hand they have had no orders. With people we sent back standing beside them, there are more of them. */
const guard = (resolve: number, strength = 0): Fx => {
  const clash = (more: number): Fx => ['clash', 'night_guard', { win: 'won', lose: 'lost', resolve, strength: strength + more }];
  const back = (more: number): Fx => ['if', ['choice', 'runaways', 'handed_back'], [clash(more + 1)], [clash(more)]];
  return ['if', ['flag', 'hand_taken'], [back(-2)], [back(0)]];
};

// ---- Last Gate: two more calls ---------------------------------------------------------------------------------------
/** Who can still be reached. The first call leads to the second, the second to the end. */
const calls = (goto?: string): Option[] => {
  const after: Fx[] = goto ? [] : [['ending', 'high_water']];
  return [
    {
      id: 'ours',
      label: 'The Citadel, for {ours}',
      show: ['held'],
      then: {
        text: 'Water, an alarm, somebody shouting an order that nobody is following. {ours} comes through at a run with a prison bolt in one hand. "I had it off a week ago," says {ours}. "I was waiting for you to call."',
        fx: [['free'], ['flag', 'fin_ours'], ...after],
        ...(goto ? { goto } : {}),
      },
    },
    {
      id: 'wake',
      label: 'Haven, to say goodbye',
      show: { all: [['met', 'wake'], { not: ['flag', 'fin_wake'] }] },
      then: {
        text: 'Their towers are dark already, and their gate is damped to the shoulder. "We know how this goes," says the woman on watch. "Last time we were on your side of it."',
        fx: [['flag', 'fin_wake'], ...after],
        ...(goto ? { goto } : {}),
      },
    },
    {
      id: 'lamp',
      label: 'The farthest gate that still answers',
      ...(goto ? {} : { show: { not: ['flag', 'fin_lamp'] } }),
      then: {
        text: 'You have never met them. Something with a voice like gravel writes down how a gate is stopped without breaking it, reads every word back to you, and asks how you spell your name.',
        fx: [['flag', 'fin_lamp'], ...after],
        ...(goto ? { goto } : {}),
      },
    },
  ];
};

export const episodes: Episode[] = [
  // ---- Vacant Throne ---------------------------------------------------------------------------------------------
  {
    id: 'finale_quiet_title',
    title: 'Vacant Throne',
    season: 3,
    n: 18,
    from: 36,
    by: 99,
    finale: true,
    hook: 'Say before every people that the throne is empty. Then ask who disputes it, and wait.',
    recap: 'We stood up in the hall of the Citadel, all of us, and asked.',
    place: 'station',
    cast: { counsel: ['odile', 'advocate', 'griet'], teller: ['ineluct', 'any', 'griet'], ours: ['held', 'griet'] },
    face: 'bailiffs',
    nodes: {
      start: {
        text: 'The hall of the Citadel was built to make one voice carry. Tonight every people you know is standing in it. Bringing them emptied our stores, and burned six bars of alloy to keep the gates open behind them. Along both walls stand a thousand soldiers in collars. At the far end, before a throne behind black glass, the Recorder of the Reign lifts his pen.',
        options: [
          {
            id: 'walk',
            label: 'Walk up the middle',
            then: { text: 'It is two hundred metres. A thousand visors turn as you pass, and behind you, all the way to the doors, the collars go from grey to red.', goto: 'walls' },
          },
          {
            id: 'shake',
            label: 'Offer your hand to the nearest soldier',
            then: {
              text: 'He looks at it as if it might go off. His collar reddens. "Warden, third line," he says. Then, without moving his lips, he tells you his name.',
              goto: 'walls',
            },
          },
        ],
      },
      walls: {
        text: '"Before you start," says a voice on the left, and both walls lean in. They were born owing, every one of them. If the Regnant falls today, who holds the debt? Who holds them? No rifle has been raised. A great many have been unslung.',
        also: [
          { when: ['choice', 'runaways', 'seated'], text: 'Some of them have seen who is in the second row: two hundred and twelve people with bare necks.' },
          { when: ['choice', 'runaways', 'handed_back'], text: 'They know what you did with the two hundred and twelve. The first helmet is thrown before anybody has answered.' },
        ],
        options: [
          {
            id: 'row',
            label: 'Let the second row answer them',
            show: ['choice', 'runaways', 'seated'],
            check: { skill: 'accord', diff: -3, tags: ['talk'], harm: 'strain' },
            on: {
              success: { text: '{lead} only asks who would like to begin. A woman holds up a cutting wire, no longer than a finger. "You keep reaching for it afterwards," she says, with her other hand at her bare throat. "For about a week."', goto: 'occupation' },
              failure: { text: 'They all answer at once, two hundred and twelve of them. The walls catch perhaps one word in nine. It is the same word each time, and it is *home*.', goto: 'occupation' },
            },
          },
          {
            id: 'stand',
            label: 'Stand still until they have finished',
            show: ['choice', 'runaways', 'handed_back'],
            check: { skill: 'force', diff: 0, tags: ['combat'] },
            on: {
              success: { text: '{lead} walks out in front and does not lift a hand. Helmets, gauntlets, spent casings. It goes on for longer than you believed it could. Then a soldier comes to fetch his helmet, and does not put it back on.', goto: 'occupation' },
              failure: { text: '{lead} stands out in front until {lead.they} cannot. That is what stops it. Two soldiers break the line to catch {lead.them}.', goto: 'occupation' },
            },
          },
          {
            id: 'owe',
            label: 'Tell them that they owe nothing',
            check: { skill: 'accord', diff: 0, tags: ['talk', 'law'], harm: 'light' },
            on: {
              success: { text: '"To whom?" asks {lead}. They begin to answer, and stop. The silence travels down the wall from one to the next, and the collars follow it, red to grey.', goto: 'occupation' },
              failure: { text: 'They have been told that before, by people who wanted something. Several hundred of them ask {lead} what it is this time.', goto: 'occupation' },
            },
          },
          {
            id: 'sums',
            label: 'Read out the debt of one soldier',
            check: { skill: 'lore', diff: 0, tags: ['law'], harm: 'light' },
            on: {
              success: { text: '{lead} reads it to the end. One breathing mask, borrowed by a great-grandmother, and four generations of interest. "We gave that mask back," says somebody, very quietly.', goto: 'occupation' },
              failure: { text: '{lead} has taken the wrong file. It belongs to a dead man. His brother is standing four places along, and nobody had told him.', goto: 'occupation' },
            },
          },
        ],
      },
      occupation: {
        text: 'The Recorder does not look up. "Matter," he says, and answers that himself. "Parties." He answers that too. A lamp comes on over your head, and the whole hall can hear you breathing. "State your capacity."',
        also: [{ when: ['choice', 'standing', 'keeper'], text: 'At his elbow lies the letter you signed for Tavik. One word on it is crossed out.' }],
        options: [
          {
            id: 'keeper',
            label: 'Say: keeper',
            then: {
              text: 'The hall gives it back to you from four sides. Behind the black glass nothing moves.',
              also: [
                { when: ['choice', 'standing', 'keeper'], text: 'He lays the letter beside his page. It is the same word, in the same hand. "Then that is established," he says.' },
                { when: ['choice', 'standing', 'tenant'], text: '"It says *subject* here," says the Recorder, and turns the file so that the hall can see your signature. He enters both.' },
                { when: ['choice', 'standing', 'unsigned'], text: '"You have never signed anything of ours," says the Recorder. He sounds almost envious.' },
              ],
              goto: 'lent',
            },
          },
          {
            id: 'hours',
            label: 'Say: keeper, every night since I came',
            then: {
              text: '"Every night," the Recorder repeats, writing. "The same as his," he says. Then he sees what he has written.',
              also: [
                { when: ['choice', 'standing', 'keeper'], text: 'He puts your letter on top of the page, and aligns the edges.' },
                { when: ['choice', 'standing', 'tenant'], text: 'Then he finds your other signature in the file, the one that says *subject*, and has to rule a second column.' },
              ],
              goto: 'lent',
            },
          },
        ],
      },
      lent: {
        text: '"And the gates?" says the Recorder. "They were only lent to him," you say. A sound goes through the hall, like a hull taking pressure. He waits with his pen in the air. There is no malice in it. He requires proof.',
        options: [
          {
            id: 'page',
            label: 'Lay the first page before him',
            show: ['flag', 'papers'],
            then: { text: 'He fits it to the torn edge in his own ledger. *Lent to the keeper, for his life.* He reads it aloud, since that is his duty, and then he hears himself.', goto: 'dead' },
          },
          {
            id: 'quoted',
            label: 'Let our scholar cite the clause',
            show: { all: [['choice', 'remainder', 'quoted'], ['crew', 'remainder'], { not: ['choice', 'collateral', 'line_gone'] }] },
            then: {
              text: 'Remainder gives volume, page and line. "As cited by Remainder," they finish, "of Carillon, living." Nine scholars of the Colloquy enter that in the shared mind, relays rising, and so it is true.',
              goto: 'dead',
            },
          },
          {
            id: 'his_own',
            label: 'Ask him to read his own first line',
            then: { text: 'It takes him a while to find it. Nobody has opened that ledger at the beginning in six centuries. "Lent," he says, and keeps a finger on it, as if the word might move.', goto: 'dead' },
          },
        ],
      },
      dead: {
        text: '"I must put that to the Regnant," says the Recorder. "The Regnant is in good health." A thousand soldiers say it after him, without having decided to. You wait until the last of them has finished. "No," you say. "He has been dead for six hundred years." The pen stops.',
        options: [
          {
            id: 'hand',
            label: 'Put the hand on his desk',
            show: ['flag', 'hand_taken'],
            then: { text: 'Dark alloy, life size, the fingers still curved round a pen. The Recorder looks at it, and at the signature cut into the wall above him, ten metres high. "I practised that," he says. "As a boy."', goto: 'kept' },
          },
          {
            id: 'amerce',
            label: 'Ask Legate Amerce when she last saw him',
            show: { any: [['choice', 'amerce', 'respected'], ['choice', 'amerce', 'shaken']] },
            then: {
              text: 'She stands up in the third row, gloved, very straight. "I have served him for thirty-one years," says Amerce. "I have been shown a door. I was advised not to be curious about the door."',
              goto: 'kept',
            },
          },
          {
            id: 'who',
            label: 'Ask who in this hall has seen him',
            then: { text: 'Every head turns to the one beside it. It goes down the one wall and comes back up the other, a thousand people looking for somebody who has, and it arrives at the Recorder.', goto: 'kept' },
          },
        ],
      },
      kept: {
        text: 'The Recorder is turning pages, faster now. There is a rule. He seems shaken that there is a rule. "On the death of the keeper," he reads, "the gates pass to whoever has kept them in repair." He looks out over the hall. "If anybody has."',
        options: [
          {
            id: 'wake',
            label: 'Ask Haven to stand up',
            show: ['choice', 'clog', 'sworn'],
            then: {
              text: 'It takes a while, because all of them do. A child\'s wooden shoe comes up the hall from hand to hand, and is set down on his ledger. "Every year for seven centuries," says Dieuwer Rinkes. "We told you where to find us."',
              also: [
                { when: ['flag', 's2_pair'], text: 'Then the other shoe comes, and stands next to it.' },
                { when: { not: ['flag', 's2_pair'] }, text: 'The Recorder looks round for the other one. You have to tell him about that.' },
              ],
              goto: 'dispute',
            },
          },
          {
            id: 'letters',
            label: 'Break one seal, and play Haven\'s message',
            show: ['flag', 'papers'],
            then: { text: 'It cracks like a shot. A voice five centuries old fills the hall. *We have repaired our gate, and we watch it in turns. We are still here. We are still not paying.* There are seven hundred and thirty-nine more.', goto: 'dispute' },
          },
          {
            id: 'moss',
            label: 'Let the Palimpsest remember it',
            show: { all: [['friend', 'moss'], ['met', 'wake']] },
            then: { text: 'It forgets nothing that has ever touched it. Prints rise in the living dark of its dish, two hundred and twelve pairs of feet, all running one way. Then one pair, every year since, walking back to service the gate.', goto: 'dispute' },
          },
          {
            id: 'log',
            label: 'Read out our log, from week one',
            then: {
              text: 'Power, pressure, who went out, who came back. By week three the soldiers have stopped shifting their feet. By week ten the Recorder has laid down his pen to listen.',
              also: [
                { when: ['choice', 'neighbours', 'kept_dark'], text: 'The first page is a lie. You read that out too, and say so.' },
                { when: ['lost', '>=', 1], text: 'You do not hurry over the names.' },
              ],
              goto: 'dispute',
            },
          },
        ],
      },
      dispute: {
        text: 'The Recorder gets to his feet. "Does anybody dispute it?" You wait. {teller} counts the hands that are up for you, aloud, and passes the number you need. Then an old warden steps out from the wall with his collar burning red. "If it was never his," he says, "what have I been doing?"',
        also: [
          { when: ['flag', 'hand_used'], text: 'On the desk lies an order in the Regnant\'s name, and the wording is yours.' },
          { when: ['choice', 'overdue', 'secret'], text: 'Some of those hands went up late. They had wanted to hear about the Silence from you.' },
        ],
        options: [
          {
            id: 'answer',
            label: 'Answer him',
            check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'light' },
            on: {
              success: {
                text: '"Carrying things away," says {lead}. "Do you remember where from?" He does. World by world and name by name, he remembers all of it. He sits down on the floor of the hall and begins to dictate. "Undisputed," writes the Recorder.',
                goto: 'spade',
              },
              failure: {
                text: 'He hears {lead} out, nods, and walks. A third of the soldiers go with him, still armed. The Recorder waits until the great doors have closed. "Undisputed," he writes.',
                fx: [['flag', 'fin_walked']],
                goto: 'spade',
              },
            },
          },
          {
            id: 'theirs',
            label: 'Leave it to somebody who owed as well',
            show: ['choice', 'runaways', 'seated'],
            check: { skill: 'accord', diff: -3, tags: ['talk'], harm: 'strain' },
            on: {
              success: { text: 'A boy comes out of the second row. "You took my mother," he says. "You let me hold her hand as far as the gate." The old man\'s knees go. The boy sits down beside him. "Undisputed," writes the Recorder, after a time.', goto: 'spade' },
              failure: { text: 'Several of them try. He thanks each one, and goes, and a good many follow him. "Undisputed," writes the Recorder, when the doors have closed.', fx: [['flag', 'fin_walked']], goto: 'spade' },
            },
          },
          {
            id: 'nothing',
            label: 'Say that you do not know',
            then: {
              text: '"No," he says. "Thank you." He lays his rifle on the floor, as if it were asleep, and walks out between the two walls with his collar still burning. Others go after him. "Undisputed," writes the Recorder.',
              fx: [['flag', 'fin_walked']],
              goto: 'spade',
            },
          },
        ],
      },
      spade: {
        text: 'The gate behind the throne fills with water. Out steps Colonel Haverkamp, who has refused to go through one since the day ours woke. She is carrying a plate that the Custodians have cut out of their log: the last entry, and its empty square, the size of one palm. She sets it down. "He has stepped back," she says. "Whoever steps up has the wall, and the work." It is Haven\'s rule.',
        face: 'griet',
        options: [
          {
            id: 'together',
            label: 'Lay your hand in it with everyone',
            then: { text: 'There is room for one hand, so people take hold of wrists, of sleeves, of wings. The metal is cold, and then it is not. Then the hum under everything, which you had stopped hearing months ago, breathes out.', goto: 'date' },
          },
          {
            id: 'walls_first',
            label: 'Ask the soldiers to go first',
            then: { text: 'They look for the trap in it. Then one of them pulls off her gauntlet and comes forward, and there is a line. When the metal grows warm the hand on it is hers, and everybody else is holding on behind.', goto: 'date' },
          },
        ],
      },
      date: {
        text: 'All over the map gates are being shut down, cleanly, by the people who live beside them. They will be dark for a year. The Recorder has one line left. "Since when has the throne been vacant?" {counsel} speaks low. Say 1427, and everything signed since is void: the debts, and every treaty the small worlds live by. Say tonight, and only the debts end.',
        also: [
          { when: ['choice', 'neighbours', 'told'], text: 'Our own log has the truth on its first page. It cost us most of a year to keep it there.' },
          { when: ['choice', 'neighbours', 'kept_dark'], text: 'You have been asked before what should go on record. That time you gave them the easy answer.' },
        ],
        options: [
          {
            id: 'then',
            label: 'Since the night he died',
            then: {
              text: 'He writes it: *1427*. Then he looks up at the shelves, six hundred years of them, rising out of the light. "All of it," he says. He takes off his seal of office, and reaches for the first volume.',
              also: [{ when: ['held'], text: 'At the end of the hall a door opens, and {ours} walks in with nobody on either side.' }],
              fx: [['free'], ['flag', 'fin_void'], ['ending', 'quiet_title']],
            },
          },
          {
            id: 'tonight',
            label: 'Since tonight',
            then: {
              text: 'He writes it. Along both walls there is a small dry sound, again and again, like ice letting go: a thousand collars, opening. One soldier turns hers over in her hands. "When did he die?" she asks. You look round for {counsel}, who is looking at the floor.',
              also: [{ when: ['held'], text: 'At the end of the hall a door opens, and {ours} walks in with nobody on either side.' }],
              fx: [['free'], ['flag', 'fin_tonight'], ['ending', 'quiet_title']],
            },
          },
        ],
      },
    },
  },

  // ---- Relay -----------------------------------------------------------------------------------------------------
  {
    id: 'finale_rounds',
    title: 'Relay',
    season: 3,
    n: 18,
    from: 36,
    by: 99,
    finale: true,
    hook: 'Shut the Lattice down one system at a time, while all the others keep watch.',
    recap: 'We gave every system its year in the dark, and sounded the seven great gates as one.',
    place: 'station',
    cast: { ear: ['maud', 'listener', 'griet'], ours: ['held', 'griet'] },
    face: 'jack',
    nodes: {
      start: {
        text: 'The schedule covers a whole wall of the control room. Every system goes dark for a year in its turn, while the others stand watch and then start it again. On Monday everything in our stores went out to the seven great gates: fuel, air, spare parts, new alloy for the locks. Tonight all seven must sound as one. The first line of the schedule is empty.',
        also: [
          { when: { all: [['crew', 'remainder'], { any: [['choice', 'remainder', 'crew'], ['choice', 'remainder', 'quoted']] }] }, text: 'Remainder maintains it, and nobody else is allowed to delete anything.' },
          { when: ['choice', 'standing', 'keeper'], text: 'Along the bottom the Custodians have stamped BY ORDER OF THE KEEPER.' },
          { when: ['choice', 'overdue', 'secret'], text: 'It has one great gate more than it needs. Some people did not care to take your word a second time.' },
        ],
        options: [
          {
            id: 'crews',
            label: 'Read the list of watch crews',
            then: { text: 'Names, in thirty scripts. One is a scar pattern, and one is a pulse of light held in a crystal. Beside the seventh gate there is nothing at all.', goto: 'crews' },
          },
          {
            id: 'ask',
            label: 'Ask the Custodian about the empty line',
            then: { text: '"Awaiting volunteer," says the Custodian. Then its hammer travels down the wall, and stops at another gap, beside the seventh gate. "Awaiting crew."', goto: 'crews' },
          },
        ],
      },
      crews: {
        text: 'Nobody has signed for the seventh gate. It stands on an ice world so far from its star that noon looks like midnight. Whoever takes it will be there for a year with one reactor, and no way home until the end.',
        also: [
          { when: ['choice', 'clog', 'sworn'], text: 'Haven has put itself down for the second watch. They have been awake for seven centuries anyway, they say.' },
          { when: ['choice', 'neighbours', 'told'], text: 'Earth\'s own watch is full. Eleven governments have sent people who had never before sat in one room.' },
        ],
        options: [
          {
            id: 'seated',
            label: 'Ask the two hundred and twelve',
            show: ['choice', 'runaways', 'seated'],
            then: { text: '"Would it be ours?" asks the woman in front. "While we keep it?" You say yes. They sign, all of them, and it takes up the whole margin.', goto: 'felt' },
          },
          {
            id: 'around',
            label: 'Ask everybody who has not been asked',
            check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'strain' },
            on: {
              success: { text: 'A boy from the Citadel puts up his hand. He used to carry a cup to an empty room, he tells {lead}. He would like to keep watch over something that is there.', goto: 'felt' },
              failure: { text: 'In the end two veterans take it, from the two sides of one war. Each of them has heard that the other would not dare.', goto: 'felt' },
            },
          },
          {
            id: 'ourselves',
            label: 'Send {victim}, for the year',
            then: { text: '{victim} asks what the reactor needs, nods, and goes to pack a second suit. {other} carries the crate down to the gate, and is a long time coming back up.', fx: [['away', 'victim', 50]], goto: 'felt' },
          },
        ],
      },
      felt: {
        text: 'After the signal comes the dangerous part. Six centuries of charge will go through the great gates at once, and each has to be steadied by hand until it has passed. "Too loose, and it shatters," says {ear}. "Too tight, and you will not be there to see it shatter." Most of the crews have never done this before.',
        also: [{ when: ['dead', 'maud'], text: 'It is how Maud used to say it.' }],
        options: [
          {
            id: 'theirs',
            label: 'Let the Stillwrights fit the dampers',
            show: ['choice', 'quiet', 'kept'],
            then: { text: 'They began yesterday, without being asked. Grey shapes lean against all seven great wheels, and where they lean the alloy stops trembling. When they step away it does not start again. Nothing cracks.', goto: 'salt' },
          },
          {
            id: 'wrap',
            label: 'Fit dampers to all seven, and test them',
            check: { skill: 'craft', diff: 0, tags: ['lattice', 'tech'] },
            on: {
              success: { text: 'Six take it as softly as a breath. The seventh was cast in haste, by somebody, for some reason, and a bright line climbs it while you watch. {lead} marks where it stops. It has one more signal in it.', fx: [['flag', 'fin_cracked']], goto: 'salt' },
              failure: { text: 'The seventh screams, and throws a splinter as long as an arm at {lead}. Six will have to do the work of seven.', fx: [['flag', 'fin_cracked']], goto: 'salt' },
            },
          },
          {
            id: 'choose',
            label: 'Leave the oldest one bare, on purpose',
            then: { text: 'There are dampers for six, fitted properly. You choose the oldest gate to go without. Its crew have tended it all their lives. They stand round it and open it once more, only to see it, and it splits from foot to crown.', fx: [['flag', 'fin_cracked'], ['strain', 'all', 1]], goto: 'salt' },
          },
        ],
      },
      salt: {
        text: 'The envoy of the smallest world has stopped with her pen over the schedule. On her plain everybody breathes from one engine, and it has not missed a stroke in eleven centuries. "You have all promised to wake us," she says. "We have been promised things before. If you forget, how would we know?"',
        options: [
          {
            id: 'spring',
            label: 'Ask who keeps her engine running',
            check: { skill: 'accord', diff: 0, tags: ['talk'], harm: 'light' },
            on: {
              success: { text: '"We do. In shifts." "And if somebody does not come?" asks {lead}. "Somebody always comes," she says. She hears herself say it. She looks at the pen for a while, and signs.', goto: 'strike' },
              failure: { text: '"People I can see," she says, and gives {lead} back the pen. They will keep their gate running, alone out there, for as long as it lasts.', fx: [['flag', 'fin_alone']], goto: 'strike' },
            },
          },
          {
            id: 'slept',
            label: 'Tell her what it was like for us',
            show: ['choice', 'overdue', 'shown'],
            then: { text: 'You tell her about the night we shut down first: the dry gate, the dark, everybody pretending to sleep. And then seven notes, from people who had promised. "Who sent them?" she asks. You tell her, and she signs.', goto: 'strike' },
          },
          {
            id: 'leave',
            label: 'Take her world off the schedule',
            then: { text: 'You strike the line out yourself. She thanks you. All evening people go and stand beside her, one at a time, and none of them says why.', fx: [['flag', 'fin_alone']], goto: 'strike' },
          },
        ],
      },
      strike: {
        text: 'The hour. Seven great gates on seven worlds have to sound in the same instant, and none of them can hear the others until they do. The Master Key holds our own gate open on all of them at once, a slice of each: blown snow, a red sun, a face behind a visor. They are all looking at you.',
        options: [
          {
            id: 'order',
            label: 'Give the Custodians the order',
            show: ['choice', 'standing', 'keeper'],
            check: { skill: 'accord', diff: -4, tags: ['lattice'], harm: 'strain' },
            on: {
              success: { text: '"Now," says {lead}. On seven worlds the hammers fall, and it is one note. You feel it in your teeth, then in the rock, and then in places where you have no nerves.', goto: 'first' },
              failure: { text: '{lead}\'s voice cracks. On seven worlds the Custodians consider whether that was the order. It was. It is one note, one second late.', goto: 'first' },
            },
          },
          {
            id: 'ear',
            label: 'Give the signal by ear',
            check: { skill: 'lore', diff: 0, tags: ['lattice'], harm: 'light' },
            on: {
              success: { text: '{lead} hums until seven crews are humming too, and lifts one hand. Nobody afterwards can say which gate was first. Every loose thing in the chamber turns to face the sound.', goto: 'first' },
              failure: { text: 'Six, and then one more. {lead} makes them do it again, and again, until voices are gone and the reactor is on its reserve. Then it is one note.', goto: 'first' },
            },
          },
          {
            id: 'clock',
            label: 'Give it by synchronised clocks',
            check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'light' },
            on: {
              success: { text: 'Seven clocks, set by {lead} this morning and carried through by hand. On every world gravity has pulled at them a little differently, and {lead} has allowed for that. It is one note.', goto: 'first' },
              failure: { text: 'One clock has spent the day on a heavy world, and is a hair behind the rest. {lead} runs through with another. On the second try it is one note.', goto: 'first' },
            },
          },
        ],
      },
      first: {
        text: 'The note holds. While it does, somebody has to go first: shut down their own gate, and trust all the others to start it again. The rim is worn thinnest, and might shatter if it waits. But the rim is looking at us, to see what we will do. The first line of the schedule is still empty.',
        options: [
          {
            id: 'us',
            label: 'We will go first',
            then: {
              text: 'You write one word: *Earth*. {ear} lays a palm on our gate, and keeps it there until it is only metal. The water sinks away. It is so quiet that you can hear nine hundred metres of rock, settling.',
              also: [{ when: ['held'], text: 'The last to come through was {ours}. In the Citadel every cell stands open tonight, and nobody is on the list.' }],
              fx: [['free'], ['flag', 'fin_first'], ['ending', 'rounds']],
            },
          },
          {
            id: 'tired',
            label: 'The weakest go first, and we go last',
            then: {
              text: 'You write in the rim, all of it, from the outside inwards. Earth is on the last line, years from here. It is the longest watch there is. Somebody has already carried a chair down to the gate.',
              also: [{ when: ['held'], text: 'The last to come through tonight is {ours}. In the Citadel every cell stands open, and nobody is on the list.' }],
              fx: [['free'], ['flag', 'fin_last'], ['ending', 'rounds']],
            },
          },
        ],
      },
    },
  },

  // ---- Citadel ---------------------------------------------------------------------------------------------------
  {
    id: 'finale_foreclosure',
    title: 'Citadel',
    season: 3,
    n: 18,
    from: 36,
    by: 99,
    finale: true,
    hook: 'Go in by night, and break the engine that runs the Reign.',
    recap: 'We went into the Citadel at night, and down to the engine.',
    place: 'station',
    cast: { ours: ['held', 'griet'] },
    face: 'night_guard',
    nodes: {
      start: {
        text: 'Two in the morning at the Citadel. It has been cut from a single mountain, and in all that black stone one window is lit. Everything from our stores is on your backs: charges, cutting gear, rope, and six bars of alloy cast into wedges. The steps were made for processions, and your boots sound like one. At the top the Throne guard lower their visors.',
        also: [
          { when: ['flag', 'hand_taken'], text: 'They have had no orders for weeks. They are guarding out of habit.' },
          { when: ['choice', 'runaways', 'handed_back'], text: 'There are more of them than there were. Behind some of those visors are people you sent back here.' },
        ],
        options: [
          {
            id: 'side',
            label: 'Go round to the service gate',
            show: { any: [['choice', 'amerce', 'respected'], ['choice', 'amerce', 'shaken']] },
            then: {
              text: 'It stands open, and Legate Amerce stands in it with her back to you. "I am inspecting the sky," she says, and she goes on inspecting it until the last of you is past. You come out behind the guard.',
              fx: [guard(-2)],
            },
          },
          {
            id: 'led',
            label: 'Let the ones who escaped lead you in',
            show: { any: [['choice', 'runaways', 'seated'], ['choice', 'runaways', 'outside'], ['choice', 'runaways', 'sheltered'], ['choice', 'runaways', 'moved_on']] },
            check: { skill: 'scout', diff: -1, tags: ['stealth'], harm: 'none', price: 'none' },
            on: {
              success: { text: 'A woman with a pale band round her throat walks {lead} in through the recyclers. She worked down here for twenty years. She steps over one floor plate without looking, and so does everybody after her.', fx: [guard(-2)] },
              setback: { text: 'They have moved a wall since she escaped. She stops in front of it for a moment too long, and a visor comes round the corner.', fx: [guard(-1)] },
              failure: { text: 'Her hatch has been welded shut. By the time {lead} has it open, the whole guard is standing on the other side.', fx: [guard(0, 1)] },
            },
          },
          {
            id: 'steps',
            label: 'Up the front steps',
            then: { text: 'There are two hundred of them. The guard let you climb every one. They would like you to be out of breath.', fx: [guard(0)] },
          },
        ],
      },
      won: {
        text: 'You take them to the sixth door and push it open. It is the only answer you have. They stand round the chair with their visors up, and some of them are very old, and some are about sixteen. Nobody speaks. Then the eldest lifts a chain from her neck and holds out the key to the lower levels.',
        also: [{ when: ['held'], text: 'Next door a bolt is drawn from the inside. {ours} looks out, sees who it is, and goes back for {ours.their} boots.' }],
        options: [
          {
            id: 'home',
            label: 'Send them home',
            then: { text: 'Most of them do not know where that is. You tell them which gates are open, and for how long. They go in pairs, in step, until somebody notices and stops.', fx: [['free']], goto: 'cellar' },
          },
          {
            id: 'down',
            label: 'Ask them to light the way down',
            then: { text: 'The eldest salutes. It is the first salute of her life that she has chosen. They go down ahead of you, and at every turn of the stair one of them stays behind with a lamp.', fx: [['free']], goto: 'cellar' },
          },
        ],
      },
      lost: {
        text: 'So you are outside again, disarmed, in a row at the foot of the steps, and the great doors are shut. There are two hours left until the day watch. After that there will be a thousand of them.',
        options: [
          {
            id: 'pledge',
            label: 'Leave {victim} with them as a hostage',
            then: {
              text: 'It is an old law of the Reign: one life, held at the door, buys an hour inside. It shakes them that anybody remembers it. {victim} sits down between two rifles and tells you to get going.',
              fx: [['hold', 'victim'], ['strain', 'all', 1]],
              goto: 'cellar',
            },
          },
          {
            id: 'chalk',
            label: 'Use the hatch our colleague marked',
            show: { all: [['choice', 'collateral', 'home'], { not: ['held'] }] },
            check: { skill: 'scout', diff: -2, tags: ['stealth'], harm: 'light' },
            on: {
              success: { text: 'A small cross, scratched at knee height beside an exhaust. A prisoner has time to learn which hatch is never checked. {lead} is inside before the guard have climbed back up.', goto: 'cellar' },
              failure: { text: 'The cross is there. So is the exhaust, every ninety seconds, and {lead} is still in the duct for one of them. You all reach the bottom black to the eyes.', goto: 'cellar' },
            },
          },
          {
            id: 'coal',
            label: 'Go down through the cooling shaft',
            check: { skill: 'force', diff: 0, tags: ['hazard'], harm: 'heavy' },
            on: {
              success: { text: '{lead} jams back and boots across the shaft, over a drop that the lamp does not reach, and everybody else climbs down {lead.them} like a ladder.', goto: 'cellar' },
              failure: { text: 'It is a longer drop than the scan showed. {lead} gets the others down, and says nothing about it until there is light to see by.', goto: 'cellar' },
            },
          },
        ],
      },
      cellar: {
        text: 'It fills the root of the mountain: a wheel of dark alloy, forty metres across, turning without a sound. While it turns, every collar counts, every order is obeyed, and no gate can shut down. Beside it stands an old man with a lamp. The wall behind him is covered in initials, one set for every night. "If you break it," he says, "what do I do tomorrow?"',
        options: [
          {
            id: 'how',
            label: 'Ask him how it can be stopped',
            then: { text: 'There is a slot for a signed order, he says. He has kept it clean. There is also a pin, underneath, that holds up the axle. He tells you about the pin with his eyes shut.', goto: 'chair' },
          },
          {
            id: 'monday',
            label: 'Tell him that you do not know',
            then: { text: '"No," he says. He listens to the wheel for a while. "I have a daughter," he says, as if somebody had just reminded him, and hands you the lamp.', goto: 'chair' },
          },
        ],
      },
      chair: {
        text: 'By the wheel stand a desk, a chair and a stack of blank orders. Sign one each night, always with the same living hand, and the dark can be let in slowly, a few systems at a time, over a year or so. Or break the wheel, and it falls tonight, everywhere at once, on whoever is in the middle of a crossing. Behind you somebody says that both of those are unthinkable.',
        also: [
          { when: { any: [['choice', 'overdue', 'told'], ['choice', 'overdue', 'shown']] }, text: 'Most of them have been warned. There are gates standing cold already, with a year of air beside them.' },
          { when: ['choice', 'overdue', 'secret'], text: 'Most of them have no idea. You had meant to tell them.' },
          { when: ['flag', 'hand_used'], text: 'You have given an order in his name before. It went very smoothly.' },
        ],
        options: [
          {
            id: 'break',
            label: 'Break it',
            then: { text: 'Nobody cheers. Packs come off. The old man points out the pin, with his face turned away.', goto: 'wheel' },
          },
          {
            id: 'sit',
            label: 'Sit down. Only until things settle.',
            then: { text: 'It is a good chair. The desk is exactly the right height. One by one the others find somewhere else to look, and then something to do upstairs.', goto: 'order' },
          },
        ],
      },
      wheel: {
        text: 'The pin is as thick as a leg, and it sits under the axle, where there is room for one person lying flat. Draw it, and the wheel runs down slowly, and every gate with it. Or drive the wedges in from the gallery, where it is safe. Then it stops dead, and every gate in the Lattice will feel it.',
        options: [
          {
            id: 'under',
            label: 'Somebody goes under. They may not come out.',
            check: { skill: 'craft', diff: -1, tags: ['tech', 'hazard'], harm: 'none', price: 'wound' },
            on: {
              success: { text: '{lead} goes in feet first with a wrench and a lamp. For eleven minutes there is only tapping. Then a glove comes out, holding the pin. It takes four of you to pull out the rest of {lead.them}.', fx: [['free'], ['flag', 'fin_wheel'], ['ending', 'foreclosure']] },
              failure: { text: 'The pin slides out across the floor, pushed by a glove. Then the wheel settles, by the width of a hand. {lead} does not answer. It turns more and more slowly until dawn, and nobody leaves before it has stopped.', fx: [['kill', 'lead'], ['free'], ['flag', 'fin_wheel', 2], ['ending', 'foreclosure']] },
            },
          },
          {
            id: 'marks',
            label: 'Somebody goes under, by our colleague\'s notes',
            show: { all: [['choice', 'collateral', 'home'], { not: ['held'] }] },
            check: { skill: 'craft', diff: -3, tags: ['tech', 'hazard'], harm: 'none', price: 'wound' },
            on: {
              success: { text: 'They were made by ear, through the floor of a cell. The axle drops on every ninth turn, the notes say, so be out by the eighth. {lead} is out by the seventh, with the pin.', fx: [['free'], ['flag', 'fin_wheel'], ['ending', 'foreclosure']] },
              failure: { text: 'The notes are right about everything. The pin sticks, and {lead} stays for the ninth turn to free it. The wheel turns more and more slowly until dawn, and nobody leaves before it has stopped.', fx: [['kill', 'lead'], ['free'], ['flag', 'fin_wheel', 2], ['ending', 'foreclosure']] },
            },
          },
          {
            id: 'wedges',
            label: 'Drive in the wedges, from the gallery',
            then: {
              text: 'Six wedges, six hammers. The wheel stops dead, and for a moment the mountain goes on without it. You feel it leave through the soles of your feet, along every line of the map. Everyone in this room is still here. You count twice.',
              fx: [['free'], ['flag', 'fin_rough'], ['ending', 'foreclosure']],
            },
          },
        ],
      },
      order: {
        text: 'Somebody has dusted the desk. On top of the stack lies one order, already written out. It keeps the food moving to four hundred systems, and it wants a name at the bottom.',
        face: 'escheat',
        also: [
          { when: ['choice', 'standing', 'tenant'], text: 'The first debt on the pile underneath is our own. You could cancel that while you are here.' },
          { when: ['choice', 'runaways', 'handed_back'], text: 'Under it is a list of persons to be kept from escaping. You know two hundred and twelve of the names.' },
          { when: ['choice', 'collateral', 'line_gone'], text: 'There used to be a line on our gate that said who it belongs to. There is a smooth place there now.' },
          { when: ['choice', 'neighbours', 'kept_dark'], text: 'The Council has not been told where you went. You would have to explain so much first.' },
        ],
        options: [
          {
            id: 'sign',
            label: 'Sign it',
            then: { text: 'The food moves. Before the ink is dry there is another, about the wardens. A million of them have been standing at attention since last night, and wish to know whether they are still wardens.', fx: [['free']], goto: 'spring' },
          },
          {
            id: 'read',
            label: 'Read it through twice, and sign it',
            then: { text: 'There is nothing wrong with it. You change *shall* to *may*. Within the hour it is back on your desk, because on nine worlds *may* has started a riot. You change it back.', fx: [['free']], goto: 'spring' },
          },
        ],
      },
      spring: {
        text: 'You were only staying until things settled. It has been five months. On top of the morning dispatches lies a slate from Haven, their seven hundred and forty-first. The seal has been broken for you, to save you time. *We have repaired our gate, and we watch it in turns. We are still here. We are still not paying.* Beside it stands a cup of something, still warm.',
        also: [
          { when: ['choice', 'amerce', 'fooled'], text: 'It is Amerce who brings it, every morning. She never looks at the chair.' },
          { when: { all: [['flag', 'dh_boy'], { not: ['choice', 'amerce', 'fooled'] }] }, text: 'The boy who brings it used to talk to you.' },
          { when: { any: [['choice', 'amerce', 'respected'], ['choice', 'amerce', 'shaken']] }, text: 'Amerce resigned in the first week. She left her gloves on your desk, folded, and no letter.' },
          { when: { any: [['choice', 'remainder', 'crew'], ['choice', 'remainder', 'quoted']] }, text: 'Remainder would not record your orders. They went back to the Colloquy, where they are dead, and said that it was an improvement.' },
          { when: ['choice', 'overdue', 'secret'], text: 'You are the only one in the Citadel who knows what it is that you are putting off.' },
        ],
        options: [
          {
            id: 'file',
            label: 'File it with the others',
            then: { text: 'There is a vault for them. It is nearly full, so you sign for another vault.', fx: [['flag', 'fin_filed'], ['ending', 'new_reeve']] },
          },
          {
            id: 'answer',
            label: 'Answer it',
            then: { text: 'Nobody has ever answered one. You open the channel and say "You are right", and look for something to add, and there is nothing. There is a coat on the hook by the door. It takes you a moment to recognise it as yours.', fx: [['flag', 'fin_answered'], ['ending', 'new_reeve']] },
          },
        ],
      },
    },
  },

  // ---- Last Gate -------------------------------------------------------------------------------------------------
  {
    id: 'finale_high_water',
    title: 'Last Gate',
    season: 3,
    n: 18,
    from: 36,
    by: 99,
    finale: true,
    hook: 'Shut our own gate down from this side, properly, before the dark arrives.',
    recap: 'We shut our own gate down, by hand, from this side.',
    place: 'station',
    cast: { ours: ['held', 'griet'], ear: ['maud', 'listener', 'griet'] },
    face: 'griet',
    nodes: {
      start: {
        text: 'At six the dark reaches Earth. By then the gate has to be damped and shut, the reactor cold and the chamber sealed, the way it was before 1978. It is ten at night. On the board beside the gate are the names of everyone who is still out there. Haverkamp has put a clock on the stairs, where nobody can avoid seeing it.',
        also: [
          { when: ['choice', 'neighbours', 'told'], text: 'Up on the plateau people have been arriving since noon, from eleven countries. Nobody asked them to come. They had read it in our reports.' },
          { when: { not: ['choice', 'neighbours', 'told'] }, text: 'The plateau above us is dark. Nobody up there has been told which night this is.' },
          { when: ['choice', 'runaways', 'seated'], text: 'The two hundred and twelve have taken over the reactor watch. They have shut the door behind them before, they say.' },
          { when: ['held'], text: 'One of the names is {ours}, in the Citadel.' },
        ],
        options: [
          {
            id: 'read',
            label: 'Read the names aloud',
            then: { text: 'Voices answer from the stairs, and you strike them off. It goes faster than you expected. Then it goes slower.', also: [{ when: ['crew', 'ineluct'], text: 'After each of them Ineluct says: "In."' }], goto: 'sides' },
          },
          {
            id: 'carry',
            label: 'Help to carry out what we can',
            then: { text: 'Recordings, maps, the lights from the memorial deck. You pass Haverkamp on the stairs with thirty years of logbooks in her arms. She does not let you take any.', goto: 'sides' },
          },
        ],
      },
      sides: {
        text: 'Not everyone who lives here was born under this sun. Until six they can choose which side of the gate to be on. After that it is chosen, for as long as it lasts. Two packs stand beside the gate, and a helmet. Nobody has said whose they are.',
        also: [
          { when: ['crew', 'aafke'], text: 'Aafke is sitting on the bottom step with a child\'s wooden shoe in both hands. Haven has let her carry it, she says, for tonight.' },
          { when: { all: [['crew', 'remainder'], { any: [['choice', 'remainder', 'crew'], ['choice', 'remainder', 'quoted']] }] }, text: 'Remainder is not packing. They have asked for an empty logbook, a thick one.' },
        ],
        options: [
          {
            id: 'aafke',
            label: 'Ask Aafke what she would like',
            show: ['crew', 'aafke'],
            then: {
              text: '"Somebody on each side should know where the other one is," says Aafke. She puts the shoe in your hands, and has walked into the water before you have thought of anything to say.',
              also: [{ when: ['flag', 's2_pair'], text: 'The other shoe was inside her jacket.' }],
              fx: [['away', 'aafke', 50], ['flag', 'fin_clog']],
              goto: 'wrap',
            },
          },
          {
            id: 'stay',
            label: 'Say that everybody is welcome to stay',
            then: { text: 'One pack goes back up the stairs. The owner of the other shakes every hand in the chamber, and then goes round and does it again. The water closes. It takes a long time to become flat.', goto: 'wrap' },
          },
          {
            id: 'ask',
            label: 'Say nothing, and hold the light for them',
            then: { text: 'They go one at a time. Each of them turns round in the water to say something, and the water keeps the sound. The helmet stays where it is. Tomorrow somebody will look inside, and find all our names.', fx: [['strain', 'all', -1]], goto: 'wrap' },
          },
        ],
      },
      wrap: {
        text: 'A wheel six metres high does not want to be still. It trembles when you touch it, and at every point it trembles differently. The dampers have to go on from the foot upwards, without one gap, and the water must not fail while there is anybody in it.',
        options: [
          {
            id: 'felt',
            label: 'Damp it the way the Stillwrights showed us',
            show: ['choice', 'quiet', 'kept'],
            then: { text: 'One side, wait, then the other, like laying down something asleep. When the last damper is in place the gate leans into it. It is six metres of alloy, and all of you see it lean.', goto: 'tide' },
          },
          {
            id: 'coats',
            label: 'Build dampers from whatever we have',
            check: { skill: 'craft', diff: 0, tags: ['lattice', 'tech'] },
            on: {
              success: { text: 'Suit linings, acoustic tiles, the padding out of forty bunks, and {lead} on top of the wheel with the last of the sealant. The hum sinks until you have to lay an ear on the metal to find it.', goto: 'tide' },
              failure: { text: 'It throws them off once. One shrug of the whole wheel, and everything comes down, and {lead} with it. It is four o\'clock before it is all back up.', goto: 'tide' },
            },
          },
          {
            id: 'hush',
            label: 'Find its still points first, by ear',
            check: { skill: 'lore', diff: 0, tags: ['lattice'], harm: 'light' },
            on: {
              success: { text: '{lead} goes round it with one knuckle and a wax pencil. Eleven crosses. Eleven small dampers, where the plan had four hundred, and the tremor dies in the metal.', goto: 'tide' },
              failure: { text: '{lead} finds ten. The eleventh tells the whole Lattice where we live, at the top of its voice.', fx: [['echo', 4]], goto: 'tide' },
            },
          },
        ],
      },
      tide: {
        text: 'Half past four. The board is nearly clear. Shut down now, and the gate goes to sleep whole, and whoever is still out there stays there. Hold it until six, and there is time to reach two more worlds. But the dark is close, and {ear} has stopped watching the clock. {ear} is watching the metal.',
        also: [
          { when: ['choice', 'quiet', 'kept'], text: 'The Stillwrights\' dampers will take the strain.' },
          { when: ['held'], text: 'There is one name left on the board, and it is {ours}.' },
        ],
        options: [
          {
            id: 'hold_safe',
            label: 'Hold it till six',
            show: ['choice', 'quiet', 'kept'],
            then: { text: 'Somebody sits down with their back against the gate, as you would with anyone who has to wait for something. After a while the others sit down too.', goto: 'call_one' },
          },
          {
            id: 'hold',
            label: 'Hold it till six, and it may crack',
            show: { not: ['choice', 'quiet', 'kept'] },
            check: { skill: 'lore', diff: 0, tags: ['lattice'], harm: 'strain' },
            on: {
              success: { text: '{lead} keeps both palms on the metal and talks to it, low, without a pause, about load and stress and how well it is doing. It holds.', goto: 'call_one' },
              failure: { text: 'At ten to five it makes one small sound. {lead} finds the place with a fingertip: a line as fine as a hair, from the foot to the height of a heart. It will last until six. It will not open again.', fx: [['flag', 'fin_cracked']], goto: 'call_one' },
            },
          },
          {
            id: 'close',
            label: 'Close it now',
            then: {
              text: '{ear} lays a hand on it. The water sinks, and takes with it the last lit step of somebody else\'s world. Haverkamp shuts off the reactor herself. The names that are still on the board you copy into the log, in ink.',
              fx: [['flag', 'fin_early'], ['ending', 'high_water']],
            },
          },
        ],
      },
      call_one: {
        text: 'There is time for two. At the other end they will have one minute to ask you things. Then they will have to shut down their own gate, with nobody beside them who has ever done it. {ear} has the addresses ready. "Who?"',
        options: calls('call_two'),
      },
      call_two: {
        text: 'Twenty to six. On the star map the systems are going out in order now, one every two minutes, and the order leads to us. The rock has begun to tick. One more.',
        options: [
          ...calls(),
          {
            id: 'nobody',
            label: 'Call nobody. Leave it open, and listen.',
            then: {
              text: 'For twenty minutes the gate stands open on all of it. Wind, an engine, breath, somebody singing while they work. At six {ear} lays a hand on the metal, and you hear them stop to listen too.',
              fx: [['flag', 'fin_listen'], ['ending', 'high_water']],
            },
          },
        ],
      },
    },
  },
];
