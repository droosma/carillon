// Eighteen ways into a fight: contact, position, first move.
import type { Encounter } from '../../core/types.ts';

// The first button is a way out, the second a better place to stand, the third is now.
// What each of them does to the fight that follows, in one place:
/** The way out did not work, and they are annoyed. */
const WORSE = { strength: 1, pay: 1 };
/** You are where you wanted to be, or nearly, or you have been seen getting there. */
const READY = { resolve: -2, pay: 1.1 };
const NEARLY = { resolve: -1, pay: 1.1 };
const SEEN = { strength: 1, pay: 1.1 };
/** No plan. It pays best. */
const NOW = { pay: 1.3 };
/** Getting into position hurts nobody. What comes after it might. */
const POSITION = { harm: 'none', price: 'none' } as const;

export const encounters: Encounter[] = [
  // ---- Reign wardens ----------------------------------------------------------------------------------------------
  {
    id: 'fgt_front_door', title: 'The threshold', fight: true, tier: [1, 4], tags: ['combat', 'law'], face: 'bailiffs',
    text: 'Two grey posts stand across your only way back, with a sheet of red light stretched between them. Whoever walks through it is entered as a subject of the Reign, for life. Four wardens hold the line. "One at a time," says the youngest. His rifle is shaking.',
    also: [{ when: ['choice', 'standing', 'keeper'], text: 'The light has been taught a new word to look for. It is the one you signed with: keeper.' }],
    options: [
      { id: 'ask_in', label: 'Ask the wardens to step through it first', check: { skill: 'accord', diff: 0, tags: ['talk', 'law'] }, on: {
        success: { text: 'The youngest does. The light prints his balance across his chest: paid in full, nine years ago. Four rifles go down. They leave at a run, without their stores.', fx: [['pay', 'supply', 0.8]] },
        failure: { text: '"We go through it every morning," says the youngest. The sheet of light bends out of its frame and closes behind {lead}.', fx: [['clash', 'bailiffs', WORSE]] } } },
      { id: 'round', label: 'Slip past when the light flickers', check: { skill: 'scout', diff: 0, tags: ['stealth', 'combat'], ...POSITION }, on: {
        success: { text: 'It drops for two seconds in every thirty. {lead} takes everyone across on the count, and comes up behind four unprotected backs.', fx: [['clash', 'bailiffs', READY]] },
        setback: { text: 'Most of you are across when a collar gives a short, high tone. Four helmets begin to turn.', fx: [['clash', 'bailiffs', NEARLY]] },
        failure: { text: 'The flicker is bait. When the light comes back {lead} is standing in it, lit red to the bone, with four rifles waiting.', fx: [['clash', 'bailiffs', SEEN]] } } },
      { id: 'shoulder', label: 'Charge the posts and smash them', then: { text: 'The left post shatters. The red light whips loose across the ground, cutting stone, and the wardens open fire through it.', fx: [['clash', 'bailiffs', NOW], ['deed', 'violence']] } },
    ],
    variants: [
      { text: '{victim} puts a boot on bare ground, and the ground turns red. Two grey posts slide up out of it with a wall of light between them. A flat voice reads out {victim}\'s height, mass and bone age. Then four wardens stand up from cover. "Now the other foot, please."',
        also: [{ when: ['choice', 'runaways', 'sheltered'], text: '"Are the two hundred and twelve alive?" one of them whispers. The collar at his throat flares, and he shuts his mouth.' }],
        swap: ['ask_in', { id: 'not_in', label: 'Dispute the count, by their own law', check: { skill: 'accord', diff: 0, tags: ['talk', 'law'] }, on: {
          success: { text: 'A disputed count is void until an officer has heard it, and the nearest officer is three gates away. They strip the posts and go, travelling light.', fx: [['pay', 'supply', 0.8]] },
          failure: { text: '"Then we count again," says the voice. This time the light does not stop at {victim}. It sweeps on, and finds {lead}.', fx: [['clash', 'bailiffs', WORSE]] } } }] },
      { text: 'Your own skeletons are waiting for you on the way back to the gate, life size, turning slowly in a sheet of red light. The Reign has scanned you from a distance and finished the forms. All that is missing is for you to walk through. Four wardens stand beside it with their safeties off.',
        also: [{ when: ['choice', 'runaways', 'handed_back'], text: 'They know what became of the two hundred and twelve. One of them says the number aloud, and then nobody speaks.' }],
        swap: ['round', { id: 'bolt', label: 'Jam the scanner with your own transmitter', check: { skill: 'craft', diff: 0, tags: ['tech', 'combat'], ...POSITION }, on: {
          success: { text: 'The skeletons multiply. Forty of you, then four hundred, walking in every direction, and the wardens cannot tell which are breathing.', fx: [['clash', 'bailiffs', READY]] },
          setback: { text: 'The light turns white and dies. In the dark that follows you have perhaps three steps on them.', fx: [['clash', 'bailiffs', NEARLY]] },
          failure: { text: 'The scanner locks on to the transmitter. Every skeleton in the light turns its skull to face {lead}.', fx: [['clash', 'bailiffs', SEEN]] } } }] },
    ],
  },
  {
    id: 'fgt_daylight', title: 'A year a minute', fight: true, tier: [1, 4], biomes: ['meadow', 'glass', 'rime', 'drowned', 'salt', 'storm', 'reef'], tags: ['combat', 'law'], face: 'bailiffs',
    text: 'Five wardens cross the open ground at a run. The number on each collar is climbing as they come. "Every minute this takes adds a year to what we owe," says the one in front, out of breath. "Please lie down." Behind him a girl of about twenty is loading, badly.',
    also: [{ when: ['choice', 'hand', 'taken'], text: 'The order she carries is unsigned. They have come all the same. The collars have not stopped counting.' }],
    options: [
      { id: 'talk_out', label: 'Keep them talking until the order expires', check: { skill: 'accord', diff: 0, tags: ['talk', 'law'] }, on: {
        success: { text: 'Their debt passes what you are worth, and the Reign does not trade at a loss. Five collars go grey. They leave {lead} the stores meant for prisoners.', fx: [['pay', 'supply', 0.8]] },
        failure: { text: '"I know what you are doing," he says, and looks at the number. It has just swallowed his daughter\'s first ten years. He raises the rifle.', fx: [['clash', 'bailiffs', WORSE]] } } },
      { id: 'sun', label: 'Circle until the star blinds them', check: { skill: 'scout', diff: 0, tags: ['combat'], ...POSITION }, on: {
        success: { text: 'The star is small, white and very low. Their visors go black against it, and {lead} walks everybody in out of the glare.', fx: [['clash', 'bailiffs', READY]] },
        setback: { text: 'Three visors go black. The girl has taken her helmet off, and can see you perfectly well.', fx: [['clash', 'bailiffs', NEARLY]] },
        failure: { text: 'The glare throws your shadows forty metres ahead of you. They fire at where the shadows begin.', fx: [['clash', 'bailiffs', SEEN]] } } },
      { id: 'now', label: 'Hit them while they check the count', then: { text: 'All five numbers turn over together, and all five wardens look down. You are moving before they look up.', fx: [['clash', 'bailiffs', NOW], ['deed', 'violence']] } },
    ],
    variants: [
      { text: 'You hear the wardens over the radio before you see them: five collars ticking, each a little faster than the last. They break cover in a line. Every minute of delay costs each of them a year, and they have been hunting you since before dawn. The slowest of them is crying, and still aiming.',
        also: [{ when: ['owner', 'escheat'], text: 'This is Reign ground. Somewhere behind them a second squad is ticking.' }],
        swap: ['talk_out', { id: 'blanket', label: 'Jam the signal that feeds the collars', check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'light' }, on: {
          success: { text: 'Static. Five numbers freeze, and in the quiet they can hear themselves breathe. They drop everything they carry and run before it starts again.', fx: [['pay', 'supply', 0.8]] },
          failure: { text: 'The numbers do not freeze. They race. Five people look at {lead} in pure terror and pull the trigger.', fx: [['clash', 'bailiffs', WORSE]] } } }] },
      { text: '"Eighty-one years," says the warden in front, reading her own throat in the reflection of your visor. "Eighty-two." She is perhaps thirty. The four behind her have spread out with their rifles up, and not one of them wants to fire. Their collars add a year for every minute that they do not.',
        swap: ['talk_out', { id: 'cut', label: 'Offer to cut the collars off', check: { skill: 'accord', diff: 0, tags: ['talk', 'law'] }, on: {
          success: { text: 'She kneels first. Then all five are kneeling. The last collar goes on counting in {lead}\'s hand, with nobody in it, until the number runs out of room.', fx: [['pay', 'supply', 0.7], ['deed', 'debt_relief'], ['flag', 'fgt_collars_cut']] },
          failure: { text: '"They would take my brother instead," she says. For a moment she really had thought about it. "Eighty-four."', fx: [['clash', 'bailiffs', WORSE]] } } }] },
    ],
  },
  {
    id: 'fgt_in_use', title: 'By your own hand', fight: true, tier: [1, 4], tags: ['combat', 'law'], face: 'bailiffs',
    text: 'They have {victim} kneeling, with an open collar round {victim.their} neck. None of the four wardens will touch the clasp. A stranger has to close it with {victim.their} own hands, or it does not bind. One warden counts down from sixty. The other three aim at the rest of you.',
    also: [
      { when: { any: [['choice', 'amerce', 'shaken'], ['choice', 'amerce', 'respected']] }, text: 'The order is in Legate Amerce\'s handwriting. She has underlined one word: unharmed.' },
      { when: ['flag', 'fgt_collars_cut'], text: 'One of them asks, without moving his lips, whether it is true about the five you cut free.' },
    ],
    options: [
      { id: 'use', label: 'Argue that this already counts as refusal', check: { skill: 'accord', diff: 0, tags: ['law', 'talk'] }, on: {
        success: { text: 'A refusal must be carried to the Citadel, on foot if necessary, by the squad that heard it. The count stops at four. They leave the prisoner\'s rations behind.', fx: [['pay', 'supply', 0.8]] },
        failure: { text: '"A refusal," agrees the one who is counting, and skips the last twenty. "There is an order for that as well."', fx: [['clash', 'bailiffs', WORSE]] } } },
      { id: 'tent', label: 'Overload the open collar from here', check: { skill: 'craft', diff: 0, tags: ['tech', 'combat'], ...POSITION }, on: {
        success: { text: 'It bursts into white splinters. {victim} is already rolling clear, and four wardens have dropped their rifles to grab at their own throats.', fx: [['clash', 'bailiffs', READY]] },
        setback: { text: 'It sparks and falls open. {victim} gets away, and the wardens get to cover.', fx: [['clash', 'bailiffs', NEARLY]] },
        failure: { text: 'The collar screams. The four others take up the note, and every rifle swings round to {lead}.', fx: [['clash', 'bailiffs', SEEN]] } } },
      { id: 'snatch', label: 'Pull {victim} out, shooting', then: { text: 'The count has reached nineteen. Nobody gets to eighteen.', fx: [['clash', 'bailiffs', NOW], ['deed', 'violence']] } },
    ],
    variants: [
      { text: 'A grey collar lies open on the ground in front of {victim}, humming. Four rifles are trained on you from cover. "Pick it up and put it on," calls a voice that is trying to be deeper than it is. "You have to do it yourself. If I do it, it kills you. I have seen that."',
        swap: ['tent', { id: 'spread', label: 'Spread out while {victim} reaches for it', check: { skill: 'scout', diff: 0, tags: ['combat'], ...POSITION }, on: {
          success: { text: '{victim} takes a very long time to pick it up. When the voice finally says "Now close it," {lead} is standing behind him.', fx: [['clash', 'bailiffs', READY]] },
          setback: { text: 'You have two of them covered. The other two have just noticed that there used to be more of you.', fx: [['clash', 'bailiffs', NEARLY]] },
          failure: { text: '"Everybody stand still," says the voice, and it cracks. The first shot goes into the ground between {lead}\'s boots.', fx: [['clash', 'bailiffs', SEEN]] } } }] },
      { text: '{victim} is holding a collar against {victim.their} own throat, and four rifles are making sure of it. It is warm, {victim} reports. It is looking for a pulse. The wardens keep well back. Once the clasp shuts it belongs to {victim}, for good, and it has to be {victim} who shuts it.',
        swap: ['use', { id: 'whole_card', label: 'Demand to hear the law in full', check: { skill: 'accord', diff: 0, tags: ['law', 'talk'] }, on: {
          success: { text: 'It is their duty to recite it, and it takes forty minutes. In the thirty-first it turns out that a squad this small has no power here. They withdraw, unloading.', fx: [['pay', 'supply', 0.8]] },
          failure: { text: 'The youngest begins to recite. The collar grows tired of waiting for a pulse, lets go of {victim}, and springs at {lead}.', fx: [['clash', 'bailiffs', WORSE]] } } }] },
    ],
  },

  // ---- Reign breakers -------------------------------------------------------------------------------------------
  {
    id: 'fgt_nine_minutes', title: 'Core removal', fight: true, tier: [2, 4], tags: ['combat', 'law'], face: 'removal_men',
    nodes: {
      start: {
        text: 'Three breakers in armour as tall as a cargo lift are cutting the power core out of a sealed shelter. With every cut its lights dip. There are hands pressed flat against the inside of the window. "Ninety seconds," says the tallest breaker, and changes his grip on the torch.',
        also: [{ when: ['done', 'distraint'], text: 'CARILLON is scratched into his shoulder plate, with a tally beside it. He was at the siege.' }],
        options: [
          { id: 'stop', label: 'Tell them there are people inside', check: { skill: 'accord', diff: 0, tags: ['talk'] }, on: {
            success: { text: '"The order says uninhabited." He lays one armoured palm on the window, over a hand no bigger than his thumb. The torches go out.', goto: 'stopped' },
            failure: { text: '"The order says uninhabited," he repeats, louder, because his collar has gone red. Then he turns the torch on {lead}.', fx: [['clash', 'removal_men', WORSE]] } } },
          { id: 'wheel', label: 'Turn the core against their armour', check: { skill: 'craft', diff: 0, tags: ['tech', 'combat'], ...POSITION }, on: {
            success: { text: 'Their suits have been drinking from the core they are stealing. {lead} reverses one coupling, and three giants lock at the knees.', fx: [['clash', 'removal_men', READY]] },
            setback: { text: 'Two suits stall. The third turns round, a joint at a time, looking for the reason.', fx: [['clash', 'removal_men', NEARLY]] },
            failure: { text: 'The coupling arcs blue. Three helmets turn towards the light, and it is in {lead}\'s hands.', fx: [['clash', 'removal_men', SEEN]] } } },
          { id: 'take', label: 'Attack before the core comes loose', then: { text: 'You have eighty seconds, and they have cutting torches three metres long.', fx: [['clash', 'removal_men', NOW], ['deed', 'violence']] } },
        ],
      },
      stopped: {
        text: 'They stand with the core between them, still burning blue. The shelter has heat for one more hour. "I do not know how to put one back," says the tallest. His collar counts off the disobedience, loud as a drill. "There has never been an order for it."',
        options: [
          { id: 'back', label: 'Help them set the core back', then: { text: 'Four hours with {lead}\'s arms inside live machinery, and three breakers holding the weight. The lights steady. On the window a small finger draws seven symbols: an address.', fx: [['pay', 'supply', 0.35], ['chords', 1], ['strain', 'lead', 1], ['deed', 'mercy'], ['flag', 'fgt_put_back']] } },
          { id: 'keep', label: 'Evacuate the shelter, and keep the core', then: { text: 'Nineteen people walk to the gate with what they can carry. The core is worth a fortune. They do not look at you as they pass.', fx: [['pay', 'supply', 0.9], ['deed', 'theft']] } },
        ],
      },
    },
    variants: [
      { text: 'The shelter was built to survive an impact. Nobody planned for breakers. Three of them, armoured, twice your height, have the wall open and are sawing through the mounts of its power core. "Ninety seconds," says one. Inside, somebody is flashing a lamp at you: short, short, short.',
        swap: ['wheel', { id: 'lock', label: 'Seal two of them in the airlock', check: { skill: 'scout', diff: 0, tags: ['stealth', 'combat'], ...POSITION }, on: {
          success: { text: 'They duck through one behind the other. {lead} drops the outer door on the first, and the inner door on the second. That leaves one breaker, and all of you.', fx: [['clash', 'removal_men', READY]] },
          setback: { text: 'One is shut in. You can see the door bulging already, in the shape of a fist.', fx: [['clash', 'removal_men', NEARLY]] },
          failure: { text: 'The door comes down on an armoured forearm, and stops. The breaker looks along the arm at {lead}.', fx: [['clash', 'removal_men', SEEN]] } } }] },
      { text: 'Blue fire crawls over three suits of armour as they lean into the cut. Breakers take worlds apart for the Reign, and today they are taking the power core out of a shelter with its lights on. It is coming free. A small face looks out of the window at them, then past them, at you.',
        swap: ['take', { id: 'sit', label: 'Stand between the torches and the core', then: { text: '"Move," says the tallest, and it sounds like begging. His collar goes from grey to red. The torch comes down.', fx: [['clash', 'removal_men', NOW], ['deed', 'violence']] } }] },
    ],
  },
  {
    id: 'fgt_this_way_up', title: 'Running dry', fight: true, tier: [2, 4], tags: ['combat', 'law'], face: 'removal_men',
    text: 'Three breakers stand round your field generator with cables in their ribs, draining it. The armour is four metres high and steams. You need that power to get home. Behind one visor a pair of eyes opens. "Do not unplug us," says a voice. "The air stops first."',
    also: [
      { when: ['lost', '>=', 1], text: 'From one shoulder plate hangs a Carillon name tag. It belonged to somebody you lost. He sees you looking.' },
      { when: ['flag', 'fgt_put_back'], text: '"These are the ones who put the core back," says a second voice.' },
    ],
    options: [
      { id: 'show', label: 'Offer them enough charge to get home', check: { skill: 'accord', diff: -1, tags: ['talk'] }, on: {
        success: { text: 'They share it out between them, to the minute. Then the tallest opens the hold in his back and sets down everything he was sent here to take.', fx: [['pay', 'supply', 1]] },
        failure: { text: '"Home," says the voice, as though {lead} had said something cruel. Three collars light up red inside three helmets, and the armour begins to move.', fx: [['clash', 'removal_men', WORSE]] } } },
      { id: 'straps', label: 'Move in while the armour is charging', check: { skill: 'scout', diff: 0, tags: ['combat'], ...POSITION }, on: {
        success: { text: 'Charging, a suit cannot turn its head. {lead} finds the angle that none of the three can see, and puts everybody in it.', fx: [['clash', 'removal_men', READY]] },
        setback: { text: 'One cable drops away with a hiss. That breaker is full, and he is looking for his friends.', fx: [['clash', 'removal_men', NEARLY]] },
        failure: { text: 'The visors are closed, but the armour has eyes of its own, down the spine. All of them open.', fx: [['clash', 'removal_men', SEEN]] } } },
      { id: 'grab', label: 'Tear the cables out', then: { text: 'Pumps scream and stop. Three breakers come at you on what is left in the suits, holding their breath.', fx: [['clash', 'removal_men', NOW], ['deed', 'violence']] } },
    ],
    variants: [
      { text: 'Your camp has gone dark, except for the generator, and the generator is surrounded. Three suits of breaker armour have plugged themselves in and are drinking it dry. Frost runs down the cables. On each chest a gauge shows how much air is left inside. All three needles are lying on zero.',
        swap: ['straps', { id: 'bow', label: 'Send a pulse back down the cables', check: { skill: 'craft', diff: 0, tags: ['tech', 'combat'], ...POSITION }, on: {
          success: { text: 'One pulse, the wrong way. Three sets of joints lock solid. Behind the visors three pairs of eyes look left, and right, and at {lead}.', fx: [['clash', 'removal_men', READY]] },
          setback: { text: 'It freezes their legs. Nobody had thought about the arms.', fx: [['clash', 'removal_men', NEARLY]] },
          failure: { text: 'The armour swallows the pulse as well. It has not been this strong in years.', fx: [['clash', 'removal_men', SEEN]] } } }] },
      { text: 'Something four metres tall has fallen against your generator and pulled a cable into its own chest. Two more stand behind it, waiting for a turn. Breakers. You can hear pumps labouring, and under the pumps, a man counting his breaths. If they drain it, you will not open a gate tonight.',
        swap: ['show', { id: 'cup', label: 'Ask how long he has been in there', check: { skill: 'accord', diff: -1, tags: ['talk'] }, on: {
          success: { text: 'Nine years. {lead} finds the outer latch. He lifts a bare white hand and turns it over in the light, and the other two put down their cargo to be next.', fx: [['pay', 'supply', 1]] },
          failure: { text: '"Since I was taken," he says, and tries to add it up. The collar does it for him, aloud, and he stops being able to hear {lead}.', fx: [['clash', 'removal_men', WORSE]] } } }] },
    ],
  },

  // ---- Custodians -------------------------------------------------------------------------------------------------
  {
    id: 'fgt_on_the_hour', title: 'Solid nothing', fight: true, tier: [1, 3], tags: ['combat', 'lattice'], face: 'jack',
    text: 'Where the Custodian\'s hammer lands, empty space sets hard. It has built a wall that you can see only by the dust sliding down it. One gap is left in it, the way you came in, and {victim} is standing there. The machine measures {victim} from top to toe, and lifts the hammer.',
    options: [
      { id: 'hang', label: 'Plug the gap with something else', check: { skill: 'craft', diff: 0, tags: ['lattice', 'tech'], harm: 'light' }, on: {
        success: { text: 'Hull plate, braced with two rifles. The Custodian taps it once, listens, and signs it off with a single blow. Then it walks away from its stores as if they were rubble.', fx: [['pay', 'supply', 0.8]] },
        failure: { text: 'It rejects the plate. The next blow lands a hand\'s width from {lead}, and the space there closes like a fist.', fx: [['clash', 'jack', WORSE]] } } },
      { id: 'behind', label: 'Get behind it between two blows', check: { skill: 'scout', diff: 0, tags: ['combat'], ...POSITION }, on: {
        success: { text: 'It strikes, waits, and strikes again, as regular as a pulse. {lead} crosses in the wait and finds the seam in its back where two plates never quite met.', fx: [['clash', 'jack', READY]] },
        setback: { text: 'Halfway round {lead} walks into a pane that nobody had seen. The sound of it is small and very clear.', fx: [['clash', 'jack', NEARLY]] },
        failure: { text: 'It turns at the waist, all the way round, without moving its feet. The hammer comes with it.', fx: [['clash', 'jack', SEEN]] } } },
      { id: 'catch', label: 'Seize the hammer arm on the upswing', then: { text: 'The hammer goes off in your hands. Every pane it has ever made rings with it, and the Custodian looks at you for the first time.', fx: [['clash', 'jack', NOW], ['deed', 'noise']] } },
    ],
    variants: [
      { text: 'Dust slides down something in front of you, and there is nothing there. {victim} reaches out and touches a wall. Along it comes a Custodian, hammering, and with every blow another metre of empty space goes solid. It is walling something in. As far as you can tell, it is you.',
        swap: ['hang', { id: 'hours', label: 'Read the pattern, and stay outside it', check: { skill: 'lore', diff: 0, tags: ['lattice'] }, on: {
          success: { text: 'The wall is a spiral, and it has a way out at the centre. {lead} walks everyone through it, a step ahead of the hammer, past stores sealed up for an age.', fx: [['pay', 'supply', 0.8]] },
          failure: { text: '{lead} is right about the pattern, and has it the wrong way round. The hammer is waiting at the end of it.', fx: [['clash', 'jack', WORSE]] } } }] },
      { text: '{victim} throws a stone, and it stops three metres up and stays there. The empty space ahead has been hammered solid, pane by pane, by the alloy figure at work in it. A Custodian leaves no openings. It has one to go. It crosses to {victim}, who is in it, and draws back its arm.',
        swap: ['behind', { id: 'miscount', label: 'Strike the wall out of rhythm', check: { skill: 'lore', diff: 0, tags: ['lattice'], ...POSITION }, on: {
          success: { text: 'One false note. It lowers the hammer, walks back to the very first pane, and starts testing them all, with its back to you.', fx: [['clash', 'jack', READY]] },
          setback: { text: 'It goes back to check, finds the bad note in the second pane, and is already returning.', fx: [['clash', 'jack', NEARLY]] },
          failure: { text: 'It answers {lead}, stroke for stroke, faster and faster, and it does not need to breathe.', fx: [['clash', 'jack', SEEN]] } } }] },
    ],
  },
  {
    id: 'fgt_shadow_board', title: 'The dark one', fight: true, tier: [1, 3], biomes: ['works', 'hulk', 'drowned', 'rime'], tags: ['combat', 'tech'], face: 'jack',
    text: 'Hundreds of points of light hang in this hall, turning, each with its own faint note. A Custodian moves among them, touching one, then the next. One point is black. The machine stops there for a long moment. Then it looks round for a light, and {victim} has one, on {victim.their} helmet.',
    also: [{ when: ['crew', 'peg'], text: 'Vesper has warned you about this. A failed part is replaced with whatever is nearest.' }],
    options: [
      { id: 'make', label: 'Build it a new light', check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'light' }, on: {
        success: { text: 'A suit lamp, a coil, a splinter of alloy filed down to the right note. The Custodian hangs it in the dark place. It catches, turns, and you have stopped existing.', fx: [['pay', 'supply', 0.8]] },
        failure: { text: 'The light burns for four seconds. The Custodian lets it drop, and reaches for the maker instead.', fx: [['clash', 'jack', WORSE]] } } },
      { id: 'mix', label: 'Dim other lights to draw it away', check: { skill: 'scout', diff: 0, tags: ['stealth'], ...POSITION }, on: {
        success: { text: 'One fades at the far end of the hall, then one beyond it. It hurries. While it does, {lead} brings everyone in close behind.', fx: [['clash', 'jack', READY]] },
        setback: { text: 'It mends the first with one touch, without stopping. It is coming along the row towards the hand that did this.', fx: [['clash', 'jack', NEARLY]] },
        failure: { text: '{lead} covers a light with one glove. The whole hall goes silent to hear who it was.', fx: [['clash', 'jack', SEEN]] } } },
      { id: 'biggest', label: 'Pull down the brightest one', then: { text: 'It comes away in your hands, hot and humming, and all the others flare white. The Custodian drops its tools.', fx: [['clash', 'jack', NOW], ['deed', 'desecration']] } },
    ],
    variants: [
      { text: 'It is a map. {victim} sees that first: each of the lights hanging in the dark is a gate, and one near the edge has gone out. A Custodian is standing under it with its hammer lowered, making a small sound over and over. It has noticed you. More exactly, it has noticed your lamps.',
        swap: ['make', { id: 'broom', label: 'Find out why the light went out', check: { skill: 'lore', diff: 0, tags: ['ruin'] }, on: {
          success: { text: 'The fitting is sound. What has gone is the thing at the other end. {lead} holds the dead line against its hand until it understands, and the small sound stops.', fx: [['pay', 'supply', 0.8]] },
          failure: { text: '{lead} touches the dark one, and for a moment every light in the hall leans towards it. The Custodian moves fast.', fx: [['clash', 'jack', WORSE]] } } }] },
      { text: 'Every light in here hums, and there are hundreds. {victim} walks under them with {victim.their} head back until the humming has a hole in it: one light, black, and beneath it a Custodian. It takes {victim} by the shoulder, without force, and starts to lift {victim.them} into the empty place.',
        swap: ['mix', { id: 'outline', label: 'Hum the note that is missing', check: { skill: 'lore', diff: 0, tags: ['lattice'], ...POSITION }, on: {
          success: { text: '{lead} holds the note. The Custodian sets {victim} down, enters {lead} among the working lights, and turns its back on both.', fx: [['clash', 'jack', READY]] },
          setback: { text: 'It lets go, and listens. {lead} has about one breath left to hold the note with.', fx: [['clash', 'jack', NEARLY]] },
          failure: { text: 'It agrees that {lead} sounds right, and reaches for {lead} with its other arm.', fx: [['clash', 'jack', SEEN]] } } }] },
    ],
  },
  {
    id: 'fgt_handover', title: 'The pour', fight: true, tier: [3, 4], biomes: ['works', 'hulk'], tags: ['combat', 'lattice'], face: 'jack_shift',
    text: 'The hall has been cold for centuries. The crucible has not. Three Custodians hold it shoulder high, brimming with white alloy, above a mould as long as a shuttle, and the dust lies thick on their arms. Your lamps touch them. Three heads turn, and the crucible begins to tip, towards you.',
    also: [{ when: ['done', 'jacks'], text: 'On its rim is the line that ends all their logs: awaiting authorisation.' }],
    options: [
      { id: 'sign', label: 'Give them the order to pour', check: { skill: 'lore', diff: 0, tags: ['lattice'] }, on: {
        success: { text: '{lead} finds the sign cut in the wall and makes it with both arms. The alloy goes down white, then gold. They set the crucible on the floor and leave, in step.', fx: [['pay', 'bellmetal', 0.8]] },
        failure: { text: 'There are two signs on the wall. The one {lead} makes means: clear the hall.', fx: [['clash', 'jack_shift', WORSE]] } } },
      { id: 'crane', label: 'Climb the gantry above them', check: { skill: 'scout', diff: 0, tags: ['climb', 'combat'], ...POSITION }, on: {
        success: { text: 'The heat up there blisters paint. But {lead} is over their heads with a hand on the chain, and they cannot let go of what they hold.', fx: [['clash', 'jack_shift', READY]] },
        setback: { text: 'A rung comes off and falls a long way. One of the three takes a hand from the crucible.', fx: [['clash', 'jack_shift', NEARLY]] },
        failure: { text: 'The gantry sags in the heat and lowers {lead}, quite slowly, to the height of their shoulders.', fx: [['clash', 'jack_shift', SEEN]] } } },
      { id: 'middle', label: 'Bring down the one in the middle', then: { text: 'It folds. A tonne of white metal goes over the edge in one sheet, and the other two come wading through it.', fx: [['clash', 'jack_shift', NOW], ['deed', 'noise']] } },
    ],
    variants: [
      { text: 'What you took for a lamp at the end of the works is liquid metal. Three Custodians have been holding it up in its crucible since the night this place stopped, over a mould whose channel is blocked. They cannot pour, and they may not put it down. They hear your boots, and start walking it towards you.',
        swap: ['sign', { id: 'whistle', label: 'Clear the blocked channel for them', check: { skill: 'craft', diff: 0, tags: ['tech', 'lattice'], harm: 'light' }, on: {
          success: { text: 'One bent plate, jammed since the last night. {lead} levers it out and jumps. The metal runs home with a roar, and the three of them stand empty-handed, watching it cool.', fx: [['pay', 'bellmetal', 0.8]] },
          failure: { text: 'The plate comes free while {lead} is still in the channel. Overhead they are already tipping.', fx: [['clash', 'jack_shift', WORSE]] } } }] },
      { text: 'Your thermal sight shows one white star in a cold black hall. Under it stand three figures of alloy with their arms raised. They carry a full crucible, and they have carried it so long that their feet have sunk into the floor. A fourth place at the rim is empty. They turn, and offer it to you.',
        swap: ['crane', { id: 'step', label: 'Take the fourth place at the rim', check: { skill: 'scout', diff: 0, tags: ['stealth', 'combat'], ...POSITION }, on: {
          success: { text: 'They make room without a glance. {lead} takes the weight, smells {lead.their} own gloves burning, and nods the others in behind three open backs.', fx: [['clash', 'jack_shift', READY]] },
          setback: { text: '{lead} holds it for as long as anyone made of flesh could. Then the crucible lurches, and they know.', fx: [['clash', 'jack_shift', NEARLY]] },
          failure: { text: 'They weigh {lead} in the balance with the metal. The metal is what they were built to keep.', fx: [['clash', 'jack_shift', SEEN]] } } }] },
    ],
  },
  {
    id: 'fgt_third_stroke', title: 'Nine seconds', fight: true, tier: [3, 4], biomes: ['meadow', 'lantern', 'glass', 'rime', 'drowned', 'salt', 'storm', 'works', 'reef'], tags: ['combat', 'lattice'], face: 'jack_shift',
    text: 'Every nine seconds you weigh nothing. Boots leave the ground, stones hang, and then everything comes down. At the centre of it three Custodians are driving a spike into bedrock: two blows, and a gap. The third has lost its arm. In the gap they look round for another one, and see yours.',
    options: [
      { id: 'strike', label: 'Strike the missing third blow', check: { skill: 'lore', diff: 0, tags: ['lattice'], lead: 'listener' }, on: {
        success: { text: 'On the beat, with a rock hammer. Your weight comes back, and stays. The three stand with their heads bowed, then walk off, leaving everything they had stacked here.', fx: [['pay', 'supply', 0.8]] },
        failure: { text: '{lead} is early. The ground lets go of everybody at once, and the Custodians reach you before it takes hold again.', fx: [['clash', 'jack_shift', WORSE]] } } },
      { id: 'pull', label: 'Wrench the spike loose', check: { skill: 'force', diff: 0, tags: ['combat'], ...POSITION }, on: {
        success: { text: 'It comes out screaming. The three Custodians rise gently off the ground, hammers swinging, with nothing left to push against.', fx: [['clash', 'jack_shift', READY]] },
        setback: { text: 'It shifts by a hand. One of them drifts upwards. The other two take hold of the rock with their feet.', fx: [['clash', 'jack_shift', NEARLY]] },
        failure: { text: 'It does not move. {lead} is still gripping it when the weight comes back, doubled.', fx: [['clash', 'jack_shift', SEEN]] } } },
      { id: 'rush', label: 'Rush them while everything floats', then: { text: 'You cross the last ten metres without touching the ground. So do they.', fx: [['clash', 'jack_shift', NOW], ['deed', 'noise']] } },
    ],
    variants: [
      { text: 'First {victim}\'s straps lift, then the dust, then {victim}. Two seconds later all of it drops. The cause is over the next rise: three Custodians, hammering a spike into something that does not want to be held down. The third swings an empty shoulder. They stop, look at the stump, and then at you.',
        swap: ['strike', { id: 'head', label: 'Build the third one a new arm', check: { skill: 'craft', diff: 0, tags: ['tech', 'lattice'], harm: 'light' }, on: {
          success: { text: 'It is a drill housing on a length of pipe. The first blow drives you all to your knees, and then the world lies still. They have no further use for you, or for their stores.', fx: [['pay', 'supply', 0.8]] },
          failure: { text: 'The new arm holds for one stroke and leaves on the second. {lead} is standing where it was going.', fx: [['clash', 'jack_shift', WORSE]] } } }] },
      { text: 'Pebbles are falling upwards out of the pit. They hang at the rim, turning, and rattle back down. At the bottom three Custodians hammer at a spike that keeps gravity where it belongs, or nearly: one of them has no arm, and every third blow is missing. A stone lands beside them. They look up at your row of helmets.',
        swap: ['pull', { id: 'bank', label: 'Time a rockfall to the gap', check: { skill: 'craft', diff: 0, tags: ['hazard', 'combat'], ...POSITION }, on: {
          success: { text: 'Forty tonnes of loose rock float out over the pit, as softly as smoke. Then they remember what they weigh.', fx: [['clash', 'jack_shift', READY]] },
          setback: { text: 'Half of it drops too soon. It buries one of them to the waist, and shows the others where you are.', fx: [['clash', 'jack_shift', NEARLY]] },
          failure: { text: 'The rock floats, and turns, and the edge that {lead} is standing on floats with it.', fx: [['clash', 'jack_shift', SEEN]] } } }] },
    ],
  },

  // ---- scavengers -----------------------------------------------------------------------------------------------
  {
    id: 'fgt_third_notch', title: 'Knocking from the hold', fight: true, tier: [1, 3], biomes: ['meadow', 'glass', 'rime', 'salt', 'storm', 'works'], tags: ['combat', 'talk'], face: 'salvors',
    text: 'A scavenger ship lies on its side with one engine still burning, melting itself into the ground. Six of its crew are cutting at the hold, much too fast. They see you, and the cutters swing round. "Ours," says the woman in front. From inside the hold something knocks back.',
    also: [{ when: ['silent', '>=', 1], text: 'The home port painted on the hull is in a system that no longer answers.' }],
    options: [
      { id: 'ask', label: 'Ask her who is in there', check: { skill: 'accord', diff: 0, tags: ['talk'] }, on: {
        success: { text: '"My son. And nine others." After that nobody says anything that is not a measurement. The hold opens with four minutes to spare, and what comes out behind them is shared.', fx: [['pay', 'supply', 0.8]] },
        failure: { text: '"Nobody you are going to sell," she says, and there is no answer to that which she has not heard before.', fx: [['clash', 'salvors', WORSE]] } } },
      { id: 'heap', label: 'Get up on the hull above them', check: { skill: 'scout', diff: 0, tags: ['climb', 'combat'], ...POSITION }, on: {
        success: { text: 'The plates are hot enough to smoke under {lead}\'s boots. From the top you can see all six, and they are looking the wrong way.', fx: [['clash', 'salvors', READY]] },
        setback: { text: 'The ship settles another metre into the melt with {lead} halfway up it. Somebody below shouts.', fx: [['clash', 'salvors', NEARLY]] },
        failure: { text: 'A plate slides, and takes {lead} down past an open hatch, a tangle of cable, and all six of them.', fx: [['clash', 'salvors', SEEN]] } } },
      { id: 'cut', label: 'Take the ship before it melts through', then: { text: 'They have cutters, no cover, and the best reason you have ever seen for not giving way.', fx: [['clash', 'salvors', NOW], ['deed', 'violence']] } },
    ],
    variants: [
      { text: 'The crash has ploughed a trench two kilometres long, and it glows. At the end of it scavengers are sawing at the sealed hold of their own ship while the drive burns down through the rock beneath it. One of them is badly scorched, and will not stop. They turn on you with the saws still running.',
        swap: ['ask', { id: 'cough', label: 'Treat the one with the burns', check: { skill: 'lore', diff: 0, tags: ['medical'], lead: 'medic' }, on: {
          success: { text: '"Hold still," says {lead}, and for the first time today he does. The others lower their saws, look at each other, and make room for yours.', fx: [['pay', 'supply', 0.8], ['deed', 'mercy']] },
          failure: { text: '"Do not touch him." The last strangers who offered this crew help took four of them away, and sent a price list.', fx: [['clash', 'salvors', WORSE]] } } }] },
      { text: 'Seven knocks, a pause, seven knocks. It comes from the cargo hold of a wrecked scavenger ship, and the ship is sinking, very slowly, into rock that its own engine has melted. The crew stands round the hatch with cutters. When they catch sight of you they stop cutting and close up in front of it.',
        swap: ['cut', { id: 'half', label: 'Fire a warning, and demand half', then: { text: '"Half," says the woman in front, and turns her head towards the knocking. Then she comes at you with the cutter lit.', fx: [['clash', 'salvors', NOW], ['deed', 'violence']] } }] },
    ],
  },
  {
    id: 'fgt_chalk', title: 'Slow field', fight: true, tier: [1, 3], tags: ['combat', 'trade'], face: 'salvors',
    text: '{victim} is in the middle of a step, and has been for an hour. A drop of sweat hangs under {victim.their} chin. The scavengers\' slow field has closed on {victim.them} and two of your crates. "What is in the field is ours," says the woman at the controls. "Or wait. It wears off in a century."',
    also: [{ when: ['silent', '>=', 3], text: 'You are meeting more crews like this one. Whole systems are going dark, and dark systems are easy to strip.' }],
    options: [
      { id: 'offer', label: 'Bargain for {victim}', check: { skill: 'accord', diff: 0, tags: ['talk', 'trade'] }, on: {
        success: { text: 'An hour of hard bargaining, and for {victim} no time at all. {Victim} finishes the step and asks why everybody has moved. The crates come out as well.', fx: [['pay', 'supply', 0.8]] },
        failure: { text: '"There are buyers for people who know gates," she says, and glances at the ground under {lead}. A second field snaps shut on the place.', fx: [['clash', 'salvors', WORSE]] } } },
      { id: 'bigger', label: 'Circle round to the field generator', check: { skill: 'scout', diff: 0, tags: ['stealth'], ...POSITION }, on: {
        success: { text: 'It is humming behind a rock with one bored guard. {lead} waits for him to yawn, and then turns the field, by a few degrees, on to his friends.', fx: [['clash', 'salvors', READY]] },
        setback: { text: 'The edge of the field catches {lead}\'s sleeve. It takes a full minute to pull an arm out of yesterday.', fx: [['clash', 'salvors', NEARLY]] },
        failure: { text: 'To {lead} it is four quick steps. To everybody else it is ten minutes, and they have pulled up something to sit on.', fx: [['clash', 'salvors', SEEN]] } } },
      { id: 'step', label: 'Shoot out the generator', then: { text: 'The field bursts, and lets out an hour of trapped daylight in one white flash. {victim} lands, already running.', fx: [['clash', 'salvors', NOW], ['deed', 'violence']] } },
    ],
    variants: [
      { text: 'The shout reaches you as a groan so deep that you feel it in your ribs. It is {victim}, calling a warning, one syllable to the quarter hour, inside a bubble of slow time. Four scavengers are checking the settings. In the field with {victim} are your two best crates, and all of it is for sale.',
        swap: ['offer', { id: 'fixture', label: 'Quote salvage law on living cargo', check: { skill: 'lore', diff: 0, tags: ['law'] }, on: {
          success: { text: 'By haulers\' law nothing is cargo that can say no. They have to ask. {victim} needs eleven minutes for the word, and they wait for all of it.', fx: [['pay', 'supply', 0.8]] },
          failure: { text: '"That is law for ships," says the woman. "Do you see a ship?" Behind {lead} somebody primes a second field.', fx: [['clash', 'salvors', WORSE]] } } }] },
      { text: 'Between one footstep and the next, {victim} stops. So does the dust behind {victim.them}, and a pebble, in the air. Then a scavenger stands up with a control box, breathing hard. "Do not touch the edge. You would lose the hand by about a week." Three others are already pricing your crates.',
        swap: ['step', { id: 'rub', label: 'Collapse the field from outside', then: { text: 'It takes all of you and a steel bar. Time comes back with a crack like a rifle, and the scavengers take it for one.', fx: [['clash', 'salvors', NOW], ['deed', 'violence']] } }] },
    ],
  },

  // ---- hull crabs -------------------------------------------------------------------------------------------
  {
    id: 'fgt_house_queue', title: 'The wreck stands up', fight: true, tier: [1, 4], biomes: ['drowned', 'reef'], tags: ['combat', 'beast'], face: 'house_crabs',
    text: 'The wrecked shuttle you slept in stands up. Through the cockpit glass the ground drops away, and all round you other wrecks are rising on pale jointed legs. Under the deck something shifts its grip. A claw as long as {victim} comes up through the floor plates and starts to feel about.',
    options: [
      { id: 'move_out', label: 'Lie flat, and let it settle', check: { skill: 'lore', diff: 0, tags: ['beast'] }, on: {
        success: { text: 'It hunts by movement. {lead} keeps everybody flat until the claw folds away and the deck comes level. Behind the pilot\'s seats is its hoard: forty years of other people\'s supplies.', fx: [['pay', 'supply', 0.8]] },
        failure: { text: 'The claw finds {lead}\'s boot, and is as gentle with it as a jeweller. Then it pulls.', fx: [['clash', 'house_crabs', WORSE]] } } },
      { id: 'back', label: 'Slip out through the dead engine', check: { skill: 'scout', diff: 0, tags: ['stealth', 'beast'], ...POSITION }, on: {
        success: { text: 'A long crawl through soot, and a three metre drop. {lead} brings you out behind it, under the one place where the hull does not cover it.', fx: [['clash', 'house_crabs', READY]] },
        setback: { text: 'The engine still has a cupful of fuel in it, and somebody\'s buckle strikes a spark. You leave faster than you meant to.', fx: [['clash', 'house_crabs', NEARLY]] },
        failure: { text: 'It has been wearing this shuttle for years. It knows the engine as you know your own sleeve.', fx: [['clash', 'house_crabs', SEEN]] } } },
      { id: 'bar', label: 'Fight it from inside its own shell', then: { text: 'You put the first shot through the deck. The shuttle screams, and the rest of the wrecks come running.', fx: [['clash', 'house_crabs', NOW], ['deed', 'violence']] } },
    ],
    variants: [
      { text: 'Every loose thing in the cabin slides to one wall. {victim} looks out and says that the horizon is walking. You took shelter last night in a dead shuttle. There is something alive wearing it, it has just had enough of the weight, and it is reaching up inside to find out what has changed.',
        swap: ['move_out', { id: 'hole', label: 'Vent the cabin into its shell', check: { skill: 'craft', diff: 0, tags: ['ruin', 'beast'], harm: 'light' }, on: {
          success: { text: '{lead} opens every bottle in the emergency locker. It cannot bear the cold. It drops the shuttle with you in it, and its whole hoard besides, and flees, soft and white and enormous, into the dark.', fx: [['pay', 'supply', 0.8]] },
          failure: { text: 'The cold wakes the parts of it that were still asleep. There were a good many of those.', fx: [['clash', 'house_crabs', WORSE]] } } }] },
      { text: 'Six wrecks in a clearing, all facing inwards: a tug, two shuttles, something built by nobody you know. {victim} is halfway through the hatch of the best one when its landing legs bend at the knee. They are not landing legs. The other five get up as well, and close the way out.',
        swap: ['back', { id: 'front_step', label: 'Cut the struts it holds on by', check: { skill: 'craft', diff: 0, tags: ['tech', 'beast'], ...POSITION }, on: {
          success: { text: 'Two cuts, and four tonnes of shuttle slide down over its own eyes. It blunders into the tug, and the tug takes offence.', fx: [['clash', 'house_crabs', READY]] },
          setback: { text: 'One strut parts. It carries the hull lopsided now, with one claw, and still has the other.', fx: [['clash', 'house_crabs', NEARLY]] },
          failure: { text: 'What {lead} is cutting turns out to have a nerve in it.', fx: [['clash', 'house_crabs', SEEN]] } } }] },
    ],
  },
  {
    id: 'fgt_knock', title: 'Distress call', fight: true, tier: [1, 4], biomes: ['drowned', 'reef'], tags: ['combat', 'beast'], face: 'house_crabs',
    text: 'The distress call comes from a cargo lander: hatch open, cabin lights on, hold full. It has been calling for two hundred years. Around it stand four rescue ships from four different peoples, hatches open too, and empty. {victim} touches your arm. The lander is breathing.',
    options: [
      { id: 'knock', label: 'Answer as something much bigger', check: { skill: 'craft', diff: 0, tags: ['beast'], harm: 'light' }, on: {
        success: { text: 'Through three loudspeakers and a drum of cable {lead} is a warship, landing. The lander gets up on ten legs and flees, shedding crates at every stride.', fx: [['pay', 'supply', 0.8]] },
        failure: { text: 'It listens to the noise and works out its size. Then it opens the hatch wider.', fx: [['clash', 'house_crabs', WORSE]] } } },
      { id: 'curtains', label: 'Wait until its lights go down', check: { skill: 'scout', diff: 0, tags: ['stealth', 'beast'], ...POSITION }, on: {
        success: { text: 'Every nine hours the call stops, the cabin goes dark, and ten legs fold. {lead} has all of you underneath it before the last lamp has faded.', fx: [['clash', 'house_crabs', READY]] },
        setback: { text: 'The lights go down. The transmitter does not, and somebody\'s radio answers it.', fx: [['clash', 'house_crabs', NEARLY]] },
        failure: { text: 'It has done this before, with cleverer people. The lights go out, and when they come on again the hatch is much nearer.', fx: [['clash', 'house_crabs', SEEN]] } } },
      { id: 'window', label: 'Storm the hold before it can close', then: { text: 'The ramp is not metal. You find that out halfway up it, when it curls.', fx: [['clash', 'house_crabs', NOW], ['deed', 'violence']] } },
    ],
    variants: [
      { text: '"Any ship, any ship," says the lander, in one dead language after another. It has a warm cabin and a full hold. It also has long clean grooves in the ground behind it. Something has moved into it, kept the transmitter alive, and learned what happens when a voice asks for help.',
        swap: ['knock', { id: 'rehouse', label: 'Lead it to a better ship', check: { skill: 'lore', diff: 0, tags: ['beast'] }, on: {
          success: { text: 'There is a crashed Reign cutter behind the ridge, with a far stronger transmitter. It climbs in, tries it, and seems delighted. The old lander stands open, hold and all.', fx: [['pay', 'supply', 0.8]] },
          failure: { text: 'It follows {lead} most of the way, walking softly. Then it decides that it would sooner have both.', fx: [['clash', 'house_crabs', WORSE]] } } }] },
      { text: 'A voice begs for help from the lighted cabin of a lander, and stops whenever you do. {victim} takes a step to the left. The lander, very slightly, turns to keep its hatch towards {victim.them}. In the dust all round it lie boots. They come in several shapes, for several kinds of foot.',
        swap: ['curtains', { id: 'tip', label: 'Winch it over on to its back', check: { skill: 'force', diff: 0, tags: ['beast', 'combat'], ...POSITION }, on: {
          success: { text: 'One cable, one anchor, and {lead} on the lever. Over it goes, with ten legs rowing in the air and the voice still asking for help.', fx: [['clash', 'house_crabs', READY]] },
          setback: { text: 'It goes over on its side and stays there, with five legs free. Five will do.', fx: [['clash', 'house_crabs', NEARLY]] },
          failure: { text: 'It takes hold of the cable and begins to reel {lead} in.', fx: [['clash', 'house_crabs', SEEN]] } } }] },
    ],
  },

  // ---- glass wasps, a stormgrazer, power leeches --------------------------------------------------------------
  {
    id: 'fgt_swarm', title: 'The lens', fight: true, tier: [1, 4], biomes: ['glass', 'salt'], tags: ['combat', 'beast'], face: 'glass_wasps',
    text: 'A spot of light no bigger than a coin crosses the ground towards you, and the ground melts behind it. High overhead ten thousand glass wasps have drawn themselves up into a lens. They tilt, all together. The spot stops, turns, and comes on again along {victim}\'s trail of footprints.',
    options: [
      { id: 'pan', label: 'Throw the beam back with a mirror', check: { skill: 'craft', diff: 0, tags: ['beast'], harm: 'light' }, on: {
        success: { text: 'Survival foil on two tent poles. The swarm meets its own light and scatters. When it gathers again it burns a neat diagram into the ground at {lead}\'s feet, and waits.', fx: [['pay', 'insight', 0.85], ['echo', 1]] },
        failure: { text: 'They have never seen themselves before. All ten thousand of them come down for a closer look.', fx: [['clash', 'glass_wasps', WORSE]] } } },
      { id: 'wind', label: 'Move everyone into the shadow', check: { skill: 'scout', diff: 0, tags: ['hazard'], ...POSITION }, on: {
        success: { text: 'Without a sun there is no lens. {lead} backs you all under an overhang, where they will have to come in one at a time, on nothing but wings.', fx: [['clash', 'glass_wasps', READY]] },
        setback: { text: 'It is a good shadow. It is also a small one, and the star is climbing.', fx: [['clash', 'glass_wasps', NEARLY]] },
        failure: { text: 'The dark under the rock glitters. Half the swarm is already in there, resting.', fx: [['clash', 'glass_wasps', SEEN]] } } },
      { id: 'coats', label: 'Run for it, under the foil blankets', then: { text: 'The spot slides over the foil and off again. For a moment you are the brightest thing on the planet. Then the lens breaks up, and dives.', fx: [['clash', 'glass_wasps', NOW]] } },
    ],
    variants: [
      { text: 'The star has a hole in it. {victim} points, and you all see it: a disc of clear bodies, thousands of them, hanging wing to wing in front of the light and bending it. On the plain below a white-hot point is writing something in molten ground. It gets to the end of a line, and moves over to you.',
        swap: ['pan', { id: 'hum', label: 'Signal back, in time with their wings', check: { skill: 'lore', diff: 0, tags: ['beast'] }, on: {
          success: { text: '{lead} blinks a lamp in their own rhythm. The lens opens like an eye, and for an hour it shows you stars that can be seen from nowhere near here.', fx: [['pay', 'insight', 0.8]] },
          failure: { text: '{lead} has the rhythm exactly. It is the one they use for prey.', fx: [['clash', 'glass_wasps', WORSE]] } } }] },
      { text: 'Your map says nothing about a second sun. This one is small, very white, and lies on the ground between you and the gate, turning rock to liquid. Its light comes down in a narrow cone from a cloud of glass wasps, each the size of a fist, each holding exactly the right angle.',
        swap: ['coats', { id: 'stone', label: 'Fire a flare into the cloud', then: { text: 'Ten thousand clear bodies catch the light and pass it round. For a second the sky is a chandelier. Then it falls on you.', fx: [['clash', 'glass_wasps', NOW], ['deed', 'noise']] } }] },
    ],
  },
  {
    id: 'fgt_small_cloud', title: 'The brightest thing left', fight: true, tier: [2, 4], biomes: ['storm', 'meadow', 'rime'], tags: ['combat', 'beast'], face: 'grazer_bull',
    text: 'Sparks jump between {victim}\'s fingers. Above you the storm is going out, bolt by bolt: a stormgrazer taller than a launch tower is walking through it, drinking the lightning. The last cloud goes dark. The great blind head comes round, slowly, to the only charge still burning. Your power cells.',
    also: [{ when: ['friend', 'shepherds'], text: 'The Stormherds have one rule for this. Never be the brightest thing it can feel.' }],
    options: [
      { id: 'cloud', label: 'Burn the spare cells as a decoy', check: { skill: 'craft', diff: 0, tags: ['beast'], harm: 'strain' }, on: {
        success: { text: 'They arc blue on the far ridge for an hour. It feeds until its hide splits, and leaves you scales as big as doors, each still holding its charge.', fx: [['pay', 'supply', 0.9]] },
        failure: { text: 'It finishes the cells in one breath. Then it follows the taste of them back along {lead}\'s trail.', fx: [['clash', 'grazer_bull', WORSE]] } } },
      { id: 'low', label: 'Raise a mast on the ridge, then hide', check: { skill: 'scout', diff: 0, tags: ['hazard', 'beast'], ...POSITION }, on: {
        success: { text: 'It goes for the mast. {lead} has everybody in a gully below it with the power off, close enough to feel each footfall in the teeth.', fx: [['clash', 'grazer_bull', READY]] },
        setback: { text: 'It snaps up the mast in passing, and does not slow down.', fx: [['clash', 'grazer_bull', NEARLY]] },
        failure: { text: 'Every hair on {lead}\'s body stands up. The mast is not the tallest thing on the ridge, not while {lead} is still beside it.', fx: [['clash', 'grazer_bull', SEEN]] } } },
      { id: 'shout', label: 'Fire everything at its head', then: { text: 'Muzzle flash, tracer, noise. To a stormgrazer it is weather, and it has been hungry all day.', fx: [['clash', 'grazer_bull', NOW], ['deed', 'noise']] } },
    ],
    variants: [
      { text: 'Your compass needle has begun to point up. {victim} follows it, and finds that what looked like the dark side of a thunderhead has legs. It wades through the storm with its mouth open and the lightning goes in. Then there is no more lightning. Your suits are the only thing for forty kilometres with a current in it.',
        swap: ['cloud', { id: 'rain', label: 'Predict where the next storm will break', check: { skill: 'lore', diff: 0, tags: ['hazard', 'beast'] }, on: {
          success: { text: 'West, in ten minutes. {lead} keeps you all powered down and silent for nine. It lifts its head, turns, and wades off to meet it, leaving charged scales across the whole slope.', fx: [['pay', 'supply', 1]] },
          failure: { text: 'The front that {lead} has been tracking breathes in. There are two of them.', fx: [['clash', 'grazer_bull', WORSE]] } } }] },
      { text: 'The thunder stops in the middle of a clap. In the silence your suit alarms go off, all together: static, rising. Something the height of a launch tower stands where the storm was, steaming, with small lightnings still crawling over its jaw. {victim} switches off a torch. It turns towards the click.',
        swap: ['low', { id: 'bar', label: 'Drive a grounding spike into its path', check: { skill: 'force', diff: 0, tags: ['hazard'], ...POSITION }, on: {
          success: { text: 'One foot comes down on the spike. A day\'s worth of storm goes into the ground with a noise like the end of something, and it drops to its knees.', fx: [['clash', 'grazer_bull', READY]] },
          setback: { text: 'Some of the charge goes down the spike. The spike is now a puddle, and it is coming on.', fx: [['clash', 'grazer_bull', NEARLY]] },
          failure: { text: 'It steps over the spike. The spark jumps to the hammer, and {lead} is on the other end of that.', fx: [['clash', 'grazer_bull', SEEN]] } } }] },
    ],
  },
  {
    id: 'fgt_last_lamp', title: 'Forty per cent', fight: true, tier: [1, 3], biomes: ['lantern', 'hulk'], tags: ['combat', 'beast'], face: 'lamp_eaters',
    text: 'Suit power: eighty per cent. Then sixty. Nobody has touched anything. {victim} shines a lamp straight up, on to hundreds of pale bodies, flat and as wide as stretchers, packed edge to edge. A blue spark runs through them from one to the next, away from you, into the dark. Forty.',
    also: [{ when: ['friend', 'moths'], text: 'The Luminary once put out every tower they had for a year, to starve these. It did not work.' }],
    options: [
      { id: 'leave', label: 'Give them a cell, and follow the spark', check: { skill: 'lore', diff: 0, tags: ['beast'] }, on: {
        success: { text: 'They pass the charge along, body to body, deeper and deeper in. {lead} traces it with a pencil. By the end the drawing is a circuit, and somebody designed it.', fx: [['pay', 'insight', 0.8]] },
        failure: { text: 'The cell is empty before {lead} has let go of it. Now they have the taste of where it came from.', fx: [['clash', 'lamp_eaters', WORSE]] } } },
      { id: 'dark', label: 'Shut everything down, and cross blind', check: { skill: 'scout', diff: 0, tags: ['stealth', 'beast'], ...POSITION }, on: {
        success: { text: 'No lamps, no heat, no air but what is in the helmets. {lead} takes you underneath by touch, and powers up behind them with a clear field of fire.', fx: [['clash', 'lamp_eaters', READY]] },
        setback: { text: 'One suit restarts by itself, to save its wearer\'s life. Overhead the whole mass ripples.', fx: [['clash', 'lamp_eaters', NEARLY]] },
        failure: { text: 'With the suits dead, the strongest current for a long way round is {lead}\'s own heart.', fx: [['clash', 'lamp_eaters', SEEN]] } } },
      { id: 'carry', label: 'Burn a way through with the lamps', then: { text: 'At full beam they blister, and let go, and fall. The ones behind them are glad of the light.', fx: [['clash', 'lamp_eaters', NOW], ['deed', 'violence']] } },
    ],
    variants: [
      { text: 'First the radio goes, then the heaters. {victim}\'s helmet light turns yellow, then brown, and by the last of it you see them: soft flat bodies as long as you are, hanging in layers, all the way up. They are warm. Every one of them has a small blue light travelling through it, inwards, to somewhere.',
        swap: ['leave', { id: 'taste', label: 'Feed them a poisoned current', check: { skill: 'craft', diff: 0, tags: ['beast'], harm: 'light' }, on: {
          success: { text: '{lead} wires a cell to pulse backwards. The spark turns round. It runs back through all of them, they peel away in sheets, and behind them is a wall of instruments.', fx: [['pay', 'insight', 0.8]] },
          failure: { text: 'It makes them ill. They become ill in {lead}\'s direction, all at once.', fx: [['clash', 'lamp_eaters', WORSE]] } } }] },
      { text: 'Something lies down across {victim}\'s shoulders, as light as a coat, and the suit under it goes dead. {victim} says so, calmly, and then more quickly. Overhead there are hundreds more. They let themselves down on threads of blue light, without a sound, towards every battery you have.',
        swap: ['carry', { id: 'light_all', label: 'Switch everything on, and fight', then: { text: 'Lamps, heaters, beacons, all of it. They have waited a very long time for something like you.', fx: [['clash', 'lamp_eaters', NOW], ['deed', 'violence']] } }] },
    ],
  },

  // ---- door sentries ------------------------------------------------------------------------------------------
  {
    id: 'fgt_ticket', title: 'It asks again', fight: true, tier: [2, 4], biomes: ['hulk'], tags: ['combat', 'tech'], face: 'door_wardens',
    text: 'The bulkhead shuts behind you. In the one ahead a green eye opens and reads your faces, and the ship says a single sentence, all clicks. Nobody answers. The gravity in the corridor goes up a little. It says the sentence again, and waits, and {victim} has to put a hand to the wall.',
    also: [{ when: ['silent', '>=', 1], text: 'Beside the eye it shows a course and a destination. The destination is one of the systems that have gone dark.' }],
    options: [
      { id: 'punch', label: 'Forge an answer from a dead sentry', check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'strain' }, on: {
        success: { text: '{lead} holds up another door\'s eye, rewired. The ship greets somebody who died here long ago, warmly, lets you all weigh nothing, and opens every hatch to his cabin.', fx: [['pay', 'supply', 0.9]] },
        failure: { text: 'It knows the name that {lead} has borrowed. It also knows that he is dead, and who was with him.', fx: [['clash', 'door_wardens', WORSE]] } } },
      { id: 'wires', label: 'Trace where the voice is coming from', check: { skill: 'scout', diff: 0, tags: ['tech'], ...POSITION }, on: {
        success: { text: 'Third panel along. The sentry\'s mind is the size of a fist, and warm. {lead} has a hand closed round it before it finishes its sentence.', fx: [['clash', 'door_wardens', READY]] },
        setback: { text: 'The voice comes from four places. {lead} has pulled one of them out of the wall, and the other three have stopped asking.', fx: [['clash', 'door_wardens', NEARLY]] },
        failure: { text: 'It hears {lead} breathing in the wiring. That whole side of the corridor becomes the floor.', fx: [['clash', 'door_wardens', SEEN]] } } },
      { id: 'force', label: 'Blow the bulkhead', then: { text: 'The charge weighs three times what it did when you packed it. It goes off as if it did, and doors begin slamming all through the ship.', fx: [['clash', 'door_wardens', NOW], ['deed', 'noise']] } },
    ],
    variants: [
      { text: 'Two hatches, both shut, and a length of corridor between them with you inside. On the deck there are prints: hands, knees, and then the whole length of somebody. A green eye looks you over. The ship asks its question, and everything you are carrying becomes heavier. It asks again.',
        swap: ['punch', { id: 'card', label: 'Answer in its own language', check: { skill: 'lore', diff: 0, tags: ['tech'] }, on: {
          success: { text: 'It wants to know whose side you are on. {lead} clicks out the only honest reply: the war is over. The weight comes off, and the ship opens its stores to the survivors.', fx: [['pay', 'supply', 1]] },
          failure: { text: 'One click is wrong. {lead} has just told a warship that you have come to accept its surrender.', fx: [['clash', 'door_wardens', WORSE]] } } }] },
      { text: '{victim}\'s rifle sinks towards the deck, and then so does {victim}. The eye over the hatch has asked something three times now, politely, and each time there is more gravity. The ship has been dead for ages. The part of it that decides who may pass has not noticed, and is still at war.',
        swap: ['force', { id: 'as_if', label: 'Walk on as if you belonged here', then: { text: 'Four heavy steps. The eye follows you with something close to hope. Then it goes red, along the whole length of the ship.', fx: [['clash', 'door_wardens', NOW], ['deed', 'noise']] } }] },
    ],
  },
  {
    id: 'fgt_one_short', title: 'One heartbeat too many', fight: true, tier: [2, 4], biomes: ['works', 'hulk'], tags: ['combat', 'tech'], face: 'door_wardens',
    text: 'The sentry on this door counts heartbeats. A small light blinks for each of you, in time, and {victim} finds {victim.their} own. Then {victim} counts the lights again. There is one more than there should be, slow and very regular. The door does not open for liars, and it has begun to arm.',
    also: [{ when: { all: [['lost', '>=', 1], ['room', 'loft']] }, text: 'Hundreds of other lights hang above these, all of them dark. You have a deck like that at home.' }],
    options: [
      { id: 'find', label: 'Search for the extra heartbeat', check: { skill: 'lore', diff: -1, tags: ['ruin', 'tech'] }, on: {
        success: { text: 'Behind a panel lies an alloy heart, no bigger than a plum, still beating for whoever hid it here. {lead} asks it to stop. Every lock on the way down opens.', fx: [['pay', 'supply', 1.1]] },
        failure: { text: '{lead} finds it, and picks it up, and it speeds up to match. Now the door counts {lead} twice.', fx: [['clash', 'door_wardens', WORSE]] } } },
      { id: 'doorstop', label: 'Jam the door before it decides', check: { skill: 'force', diff: 0, tags: ['tech'], ...POSITION }, on: {
        success: { text: 'A steel bar, driven into the track to half its length. Whatever the sentry decides now, it will have to do it with its throat open.', fx: [['clash', 'door_wardens', READY]] },
        setback: { text: 'The bar holds. All along the passage the other doors draw back into their walls, out of reach.', fx: [['clash', 'door_wardens', NEARLY]] },
        failure: { text: 'The track bites through the bar. You can see all the lights race together, {lead}\'s fastest.', fx: [['clash', 'door_wardens', SEEN]] } } },
      { id: 'through', label: 'Smash through while it counts', then: { text: 'The door buckles. Somewhere behind the wall the slow heartbeat trips, and stops, and every sentry in the place wakes to find out why.', fx: [['clash', 'door_wardens', NOW], ['deed', 'desecration']] } },
    ],
    variants: [
      { text: '{victim} holds {victim.their} breath, for no good reason. On the door a row of lights is blinking, one for each heart in the room, and one of them belongs to nobody who came with you. It beats four times a minute. The sentry says a number, and its guns come out of the wall to see who is lying.',
        swap: ['find', { id: 'new_tag', label: 'Hide one heartbeat under another', check: { skill: 'craft', diff: 0, tags: ['tech'], harm: 'strain' }, on: {
          success: { text: 'A suit pump strapped to {lead}\'s chest, run exactly out of step. One light goes out. The sentry counts, is satisfied, and puts its guns away. The slow light goes on blinking.', fx: [['pay', 'supply', 0.9]] },
          failure: { text: 'Two lights go out. The door would now like to know who has just died, and of what.', fx: [['clash', 'door_wardens', WORSE]] } } }] },
      { text: 'Somebody has scratched a warning beside the door, in five scripts. {victim} can read none of them, but the drawing is plain enough: a row of hearts, one of them crossed out. Above it a sentry is blinking a light for each of you, and one light more. It says the total. It does not care for the total.',
        swap: ['doorstop', { id: 'chute', label: 'Climb round it through the coolant duct', check: { skill: 'scout', diff: 0, tags: ['climb', 'stealth'], ...POSITION }, on: {
          success: { text: 'Forty metres of frost, and a grating. {lead} drops down behind the sentry, where it keeps everything that it does not want shot at.', fx: [['clash', 'door_wardens', READY]] },
          setback: { text: 'You are through the duct when the lights on the door begin to go out, one heart at a time. It has noticed them leaving.', fx: [['clash', 'door_wardens', NEARLY]] },
          failure: { text: 'Halfway along, a small green light comes on in front of {lead}\'s face, and starts to blink in time.', fx: [['clash', 'door_wardens', SEEN]] } } }] },
    ],
  },
];
