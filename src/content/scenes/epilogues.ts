// How it ended: one page for each of the eight endings.
import type { Cond, Scene } from '../../core/types.ts';

// The last lines come after everything that depends on what happened, so they are written as an `also` that is always true.
const LAST: Cond = ['week', '>=', 0];

export const scenes: Scene[] = [
  // ---- the ones somebody chose -------------------------------------------------------------------------------------
  {
    id: 'ending_quiet_title',
    title: 'Vacant Throne',
    face: 'griet',
    text: 'For one year every gate in the Lattice was dark, because we had asked for it. Six centuries of charge bled away into the rock, and on clear nights whole deserts glowed. In the Citadel they took the sixth door off its hinges and left the room open. The Recorder stayed, because somebody had to write to four hundred systems, and for the first time he had news. The Council went a winter without a report from another star, and found out that it missed them. Every night you wrote *all quiet* in the log. Every night it was true. By the eleventh month you would have given an arm for an alarm.',
    also: [
      { when: ['flag', 'fin_void'], text: 'The small worlds had a hard year. No treaty they had ever signed was valid. All of it had to be agreed again, aloud, by people looking at one another, and some of it came out better.' },
      { when: ['flag', 'fin_tonight'], text: 'The debts ended that night, and nobody was told how late that was. The boy who used to carry the cup asked you once, straight out. You said that you had to check the reactor.' },
      { when: ['flag', 'fin_walked'], text: 'Many of the soldiers never came back. Now and then a crate turns up beside a gate, unsigned. In it is something that was taken from that world a century ago.' },
      { when: ['choice', 'runaways', 'seated'], text: 'When the gates woke, the two hundred and twelve could live wherever they liked. They looked at forty worlds, and chose one that had never belonged to anybody.' },
      { when: ['choice', 'neighbours', 'kept_dark'], text: 'Haverkamp corrected the first page of the log. She crossed nothing out. She wrote the truth underneath, and the date on which she did it.' },
      { when: ['flag', 'hand_used'], text: 'One order in the Regnant\'s name was never cancelled. It was a good order. You do not bring it up.' },
      { when: LAST, text: 'On the last night, at ten past four, the water rose by itself. Nobody reached for a rifle. Tavik climbed out, soaked, both hands up from habit. His letter was addressed *To the Keeper*. It asked what we needed.' },
    ],
  },
  {
    id: 'ending_rounds',
    title: 'Relay',
    face: 'jack',
    text: 'There is always somebody awake. They say it now on two hundred worlds, to children who are afraid of the dark. When a system goes down its neighbours note the hour, light a beacon and wait. A year later a crew stands in front of the nearest living gate and sends seven notes into nothing, and nothing answers, and then something does. Nobody has ever been late. One crew was four days early, out of nerves. The Citadel had its year like everyone else. When it woke, a million collars had fallen open, and no one could think of a reason to close them.',
    also: [
      { when: ['flag', 'fin_first'], text: 'We went first. On the last night everyone was in the chamber, and nobody would admit to counting. It was not one world that woke us. It was all of them at once.' },
      { when: ['flag', 'fin_last'], text: 'Our line is the last, and it is years away. A chair stands in front of the gate. Whoever has the watch sits there at night and listens to all of them breathing.' },
      { when: { all: [['flag', 'fin_last'], ['choice', 'neighbours', 'told']] }, text: 'On Mondays the chair is taken by a delegate of the Council. She could send somebody. She comes herself, with her own lamp.' },
      { when: ['flag', 'fin_cracked'], text: 'One of the great gates is split from foot to crown. They still open it once a year, for one second. What comes through is light, and nobody can say whose.' },
      { when: ['flag', 'fin_alone'], text: 'One small world would not take its turn. Every night at ten somebody here listens for its gate, running on alone out there. Its line in the schedule has been kept open.' },
      { when: ['choice', 'clog', 'sworn'], text: 'Haven kept the second watch. That December they sent their message, as they have for seven centuries, and aimed it at us. *We are still here*, it said. *Are you?*' },
      { when: LAST, text: 'The air cylinder went home to the rim in the first year. A week later it was back, full, with a note wired to the valve. They had others, it said. We might meet somebody who did not.' },
    ],
  },
  {
    id: 'ending_foreclosure',
    title: 'Citadel',
    face: 'night_guard',
    text: 'The dark fell on every world in the same second. It caught people in the middle of a crossing, and there is no word yet for where they are. It caught a convoy with half its air on the wrong side. For a year nobody could send help, or hear that it was needed. The collars went grey, and opened, and a million soldiers looked up at whatever sky they were standing under. Wind came in through the sixth door and took the dust out of the chair. When the year was over we stood round our own gate in our coats. Haverkamp, who had never once touched it, sent the seven symbols by hand.',
    also: [
      { when: { any: [['choice', 'overdue', 'told'], ['choice', 'overdue', 'shown']] }, text: 'One gate in ten had shattered. The others had been shut down beforehand, by people who knew what was coming, and they stand whole.' },
      { when: ['choice', 'overdue', 'secret'], text: 'One gate in three had shattered. You have the list. You know which week it was that you could have warned them, and what you did with that week.' },
      { when: ['flag', 'fin_rough'], text: 'There has been a tremor in all of them since that night, at the very edge of hearing. You are told that nobody notices it but you.' },
      { when: ['flag', 'fin_wheel', '==', 1], text: 'The pin from under the axle stands in the control room. It takes two people to lift. One person got it out.' },
      { when: ['flag', 'fin_wheel', '==', 2], text: 'On the wall of the engine hall, after six hundred years of initials, there is one name in full. Every year somebody cuts it a little deeper.' },
      { when: ['choice', 'neighbours', 'found_out'], text: 'The miners\' town had boards in its windows still, from the night we purged the chamber. All through that year it sent us food, and not once a bill.' },
      { when: ['choice', 'runaways', 'handed_back'], text: 'Two hundred and twelve people had walked out of the cells past us that night. They did not say anything, and we did not ask them to.' },
      { when: LAST, text: 'The gate stayed dry. We waited, with the log open. Then, from very far off and a little flat, somebody sent us seven of their own.' },
    ],
  },
  {
    id: 'ending_new_reeve',
    title: 'The New Regnant',
    face: 'escheat',
    text: 'People say it is a great deal better than it was. The food moves. The wardens knock now, and wait. The collars have been adjusted, so that they only grow warm. In the first winter you read every petition yourself, and then you appointed people to read them. You have never signed a cruel order. The engine goes on turning, as it must, until the next thing is settled, and every morning a list of the next things lies on your desk, beside the cup. Out on the rim the gates have started to scream before they shatter. You have signed for an inquiry. Nobody may pass the sixth door without an appointment. You cannot remember deciding that.',
    also: [
      { when: ['choice', 'standing', 'tenant'], text: 'The debt of Carillon was cancelled in the first week. Nobody has ever mentioned it to you.' },
      { when: ['choice', 'runaways', 'handed_back'], text: 'The two hundred and twelve are still on the list of persons to be found. You have moved them down it several times.' },
      { when: ['flag', 'com_reason'], text: 'An old man once moved his chair sooner than tell you that he could not breathe. You still think of him. You have not had time to do anything about it.' },
      { when: ['flag', 'fin_filed'], text: 'There is a machine on the desk now, to spare your wrist. Taking the cast needed one afternoon. The orders go out to four hundred systems, and every one ends the same way. *The Regnant is in good health.*' },
      { when: ['flag', 'fin_answered'], text: 'The chair is empty. The engine stopped that night, months late, and gates shattered that need not have. You came home through the last one open. Haverkamp looked at you, and gave you the log, open at the next line.' },
    ],
  },
  {
    id: 'ending_high_water',
    title: 'Last Gate',
    face: 'griet',
    cast: { ours: ['held', 'griet'] },
    text: 'At six the dark went over us, and found nothing awake to break. For a week the rock trembled. Then it was still, and the gate was what it had been for forty-six years: a wheel in a cave that would not answer. Haverkamp filled in the monthly return. Under *activity* she thought for some time, and wrote *none at present*. The Council thanked us for our discretion. Most of us stayed a year or two, in case, and then found other work. You can still tell who was there. Play those seven notes in any bar from here to the coast, and see who puts down their glass.',
    also: [
      { when: { any: [['choice', 'overdue', 'told'], ['choice', 'overdue', 'shown']] }, text: 'Everyone who had raised a hand in our mess hall knew how to shut down a gate. We never heard how they got on. But a shattering gate is heard across the whole Lattice, and until six we heard none.' },
      { when: ['choice', 'overdue', 'secret'], text: 'About the others we do not know. There was a great deal that we had not told them, and then there was no way to.' },
      { when: ['held'], text: 'One name was never struck off the board. It is {ours}. Somebody has cut it into the metal, so that nobody can wipe it by mistake.' },
      { when: { all: [['flag', 'fin_early'], { not: ['held'] }] }, text: 'The names that were on the board at half past four are in the log, in ink. Haverkamp reads that page when she thinks she is alone.' },
      { when: ['flag', 'fin_listen'], text: 'We never found out who had been singing. Several of us know it by heart, and not one of us can say in what language.' },
      { when: ['flag', 'fin_lamp'], text: 'Somewhere there are people we never met who can stop a gate without breaking it, and who know how to spell your name.' },
      { when: ['flag', 'fin_wake'], text: 'One night every December somebody carries a light up to the plateau and leaves it burning until morning, in case the same is being done elsewhere.' },
      { when: ['flag', 'fin_clog'], text: 'In the empty control room stands a child\'s wooden shoe, a very long way from where it was lost. Aafke is on the other side. One on each, she said, so that both would know where to look.' },
      { when: { all: [['crew', 'remainder'], { any: [['choice', 'remainder', 'crew'], ['choice', 'remainder', 'quoted']] }] }, text: 'Remainder filled the logbook in nine years, and asked for another. We are quoted on every page. In the law of the Colloquy that makes us very hard to kill.' },
      { when: { not: ['flag', 'fin_cracked'] }, text: 'Seventy years on, schoolchildren come down to see the gate. A girl who was told to touch nothing hums, to try the echo. Seven notes. The others have moved on when the floor inside it turns dark, then wet.' },
      { when: ['flag', 'fin_cracked'], text: 'Seventy years on, schoolchildren come down to see the gate. A girl who was told to touch nothing lays a finger on the crack. She hums all the way up in the lift. By the surface she has all seven notes.' },
    ],
  },

  // ---- the ones nobody chose ---------------------------------------------------------------------------------------
  {
    id: 'ending_drowned',
    title: 'Overrun',
    face: 'griet',
    text: 'They came through at four in the morning, and this time nobody read out a list. We lost the chamber, then the control room, then the stairs. It went door by door, and no door was given to them. Haverkamp was the last into the lift, walking backwards. On the plateau, under twelve radio telescopes, she called the roll until every name had been answered or explained. The miners\' town had an hour, and used it. Then she turned a key, and nine hundred metres of mine came down behind us. The Reign has its gate back, at the bottom of a grave. The Council has decided that this was always an observatory. It has thanked us, and asked for our key cards.',
    also: [
      { when: ['choice', 'neighbours', 'found_out'], text: 'We had blown out the chamber ourselves once, to be rid of them. The rock had never quite forgiven it.' },
      { when: ['choice', 'neighbours', 'told'], text: 'The garrison and the miners held the stairs with us, and none of them had to ask what they were looking at. When there was nothing left to hold, they went back down and carried people.' },
      { when: ['held'], text: 'One of the names had to be called twice. Then she wrote *away* beside it, and went on.' },
      { when: LAST, text: 'On still nights one of the telescopes picks up a hum from directly underneath it. Haverkamp has moved into the last house before the fence. She has bought a drill, second hand, and is asking about longer ones.' },
    ],
  },
  {
    id: 'ending_closed',
    title: 'Funding Withdrawn',
    face: 'griet',
    text: 'The vote was ten to one, in a room without windows, and it took less time than our lift. They had read every report. What they wished to know was what it had all been for. You had an answer. It needed twenty minutes, and you were given four. Concrete went down the shaft for nine days. We handed in our weapons, our key cards, and anything from another star, against a receipt. The telescopes will do astronomy, for which there has turned out to be a budget. On the far side of the gate somebody was expecting us on Friday. They will have left the lights on.',
    also: [
      { when: ['lasting', 'lodger'], text: 'Tavik has been classified as equipment. It means that nobody can send him back.' },
      { when: ['choice', 'neighbours', 'told'], text: 'It is all in our reports, and eleven governments have a copy. One of the copies is already missing.' },
      { when: ['choice', 'neighbours', 'kept_dark'], text: 'They never asked what was behind the water. If we had told them it might have saved us, and that was the trouble with telling them now.' },
      { when: ['held'], text: 'One of us is still over there, and has not been told.' },
      { when: LAST, text: 'On the tenth day the foreman of the concrete crew rang to report a fault. Ninety metres of it, he said, and it should have been cold by now. And did anybody know why it was humming?' },
    ],
  },
  {
    id: 'ending_silenced',
    title: 'The Silence',
    face: 'stillwright',
    text: 'For a week we had watched the stars go out on the board, system by system, and then there was only ours. It came on a Tuesday, at nineteen minutes to four. There was nothing to see. The gate had hummed for so many months that nobody heard it until it stopped. After it went the reactor, and the lights, and the fans that bring the air. We climbed nine hundred metres of ladder in the dark, calling out our names. At the top it was a clear night. Every star was in its place, and every one of them was as far away as it had ever been. People stood about on the plateau and did not know where to look.',
    also: [
      { when: ['choice', 'quiet', 'kept'], text: 'The dampers held. When the dark arrived our gate had very nearly stopped already. There is not a mark on it.' },
      { when: { not: ['choice', 'quiet', 'kept'] }, text: 'Our gate had still been running. It lies on the floor of the chamber in pieces as long as an arm, and they are still warm.' },
      { when: ['choice', 'overdue', 'secret'], text: 'On your desk was a message that explained what was coming, and how to be ready for it. It was a good message. It had been ready to send for months.' },
      { when: ['choice', 'overdue', 'told'], text: 'We had warned everyone to open their gates less. We had opened ours to every one of them, to say so.' },
      { when: LAST, text: 'Eleven months later the telescopes picked up seven notes on a frequency that nobody uses. The source was out past Neptune, a kilometre long, and slowing down. It had come the long way, to see how we were.' },
    ],
  },
];
