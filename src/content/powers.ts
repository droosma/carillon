import type { Deed } from '../core/types.ts';
import type { MinorDef, PowerDef, TreatyDef } from '../core/defs.ts';
import type { PowerId, MinorId, TreatyId } from '../core/ids.ts';

/** How a deed is written down in somebody else's book. */
export const DEEDS: Record<Deed, string> = { mercy: 'You showed mercy', violence: 'You opened fire', theft: 'You took what was not yours', scholarship: 'You asked before you touched', trade: 'You traded fairly', noise: 'You lit up the whole Lattice', honesty: 'You told the truth', deceit: 'You lied, and it reached them', debt_relief: 'You cut collars off', desecration: 'You broke something older than any of us' };

export const POWERS: Record<PowerId, PowerDef> = {
  escheat: {
    name: 'The Reign', the: 'the Reign', people: 'subjects of four hundred systems, every one of them in a collar', color: '#b8392f',
    text: 'Four hundred systems, one law: whoever has used a gate belongs to the Reign, and owes. Every message they send ends the same way. The Regnant is in good health.', wants: 'every gate, every debt, and an answer', hates: 'collars cut off, tribute refused, anything taken from them',
    taste: { debt_relief: -8, theft: -6, violence: -4, deceit: -3, honesty: 2, trade: 1 }, start: -10, noise: -10, tiles: 6, grows: 12, ring: [3, 4], rivals: { quittance: 95, stillwright: 30, colloquy: 15 }, gift: 4, aid: 'They look the other way, once.',
  },
  longtow: {
    name: 'The Longtow', the: 'the Longtow', people: 'six-limbed haulers, born between stars', color: '#4f9c8a',
    text: 'Clans who cross the dark the slow way, in ships a kilometre long, without gates. A voyage takes nine years. They always know what happened while they were gone.', wants: 'trade, and news nobody else has', hates: 'broken bargains, and stale news sold as fresh',
    taste: { trade: 5, honesty: 2, mercy: 1, deceit: -5, theft: -4, violence: -2 }, start: 5, noise: 4, tiles: 3, grows: 6, ring: [2, 3], rivals: { escheat: 35, stillwright: 20 }, gift: 9, aid: 'A hauler alters course, and drops you a container.',
  },
  colloquy: {
    name: 'The Colloquy', the: 'the Colloquy', people: 'tall stooping scholars, each inside a ring of flying relays', color: '#7a7fc4',
    text: 'One mind, nine thousand years old, in eleven million bodies. In their law you are alive for as long as you are connected. They have begun to wonder what we would be like, connected.', wants: 'evidence, and everything we know', hates: 'theft, and anything destroyed before it was recorded',
    taste: { scholarship: 6, honesty: 3, theft: -5, desecration: -7, deceit: -4 }, start: 0, noise: -3, tiles: 4, grows: 5, ring: [3, 4], rivals: { quittance: 30, escheat: 25 }, gift: 5, aid: 'A file arrives. You had not asked the question yet.',
  },
  stillwright: {
    name: 'The Stillwrights', the: 'the Stillwrights', people: 'soft grey builders of silence, as big as cargo pods', color: '#8f9aa3',
    text: 'When one of them enters, the room stops echoing. They build fields that no signal leaves, and they can hear our gate from forty light years. They are afraid of something, and it is not us.', wants: 'quiet', hates: 'every activation, and ours above all',
    taste: { noise: -6, mercy: 3, violence: -4, desecration: -3, scholarship: 1 }, start: 0, noise: -30, tiles: 3, grows: 4, ring: [3, 4], rivals: { longtow: 25, escheat: 40 }, gift: 6, aid: 'A damper is standing in the gate chamber. Nobody saw it come in.',
  },
  quittance: {
    name: 'The Unbound', the: 'the Unbound', people: 'people of every species, with a pale band round the neck', color: '#c98a3c',
    text: 'They cut off the collar and lived. Now they hide in wrecks, in ducts, in the walls of other people\'s worlds, and they forge names for whoever is next.', wants: 'safe ground, a head start, mercy', hates: 'anybody who pays tribute',
    taste: { debt_relief: 8, mercy: 4, deceit: 1, violence: 0, trade: 1 }, start: 0, noise: 0, tiles: 2, grows: 4, ring: [3, 4], rivals: { escheat: 100, colloquy: 15 }, gift: 10, aid: 'A crate, a stranger, no names.',
  },
};

export const TREATIES: Record<TreatyId, TreatyDef> = {
  trade: { name: 'Trade pact', text: 'A ship in orbit every week, and a list of what they are short of.', needs: 10, influence: 3, mods: [{ on: 'income', res: 'supply', v: 3 }], not: ['escheat', 'stillwright'] },
  chords: { name: 'Exchange of addresses', text: 'Three of their addresses for three of ours. Both sides leave out the interesting ones.', needs: 5, influence: 3, sign: [['chords', 3]], not: ['escheat'], weeks: 8 },
  research: { name: 'Joint research', text: 'Their instruments beside ours, and one locked room each.', needs: 20, influence: 4, mods: [{ on: 'income', res: 'insight', v: 2 }], not: ['escheat'] },
  defence: { name: 'Mutual defence', text: 'If somebody attacks Carillon, some of them step through and stand with us.', needs: 35, influence: 6, mods: [{ on: 'defence', v: 8 }, { on: 'raid_odds', v: -12 }], not: ['escheat'], topic: 'mutual_aid' },
  dampers: { name: 'Loan of dampers', text: 'Three Stillwrights move into the gate chamber. After that you can hear people think.', needs: 15, influence: 4, mods: [{ on: 'hush_sound', v: 2 }], only: 'stillwright' },
  sabotage: { name: 'A quiet operation', text: 'Patrol orders vanish, a barracks loses power, nobody is seen. We can ask again in a while.', needs: 15, influence: 3, supply: 8, weeks: 6, sign: [['power', 'escheat', -6]], only: 'quittance' },
  stay: { name: 'Tribute', text: 'Pay, and for a while no warden comes. The price goes up every time.', needs: -100, influence: 2, supply: 10, weeks: 6, mods: [{ on: 'raid_odds', v: -100 }], only: 'escheat', sign: [['opinion', 'escheat', 4, 'You paid tribute'], ['opinion', 'quittance', -8, 'You paid the Reign']] },
};

export const MINORS: Record<MinorId, MinorDef> = {
  wake: { name: 'Haven', the: 'Haven', text: 'Nine thousand humans who have never seen Earth. Their ancestors stepped off a coast one night in December 1287 and walked out under this sun. They have white towers, their own shipyard, and questions.', gift: 'recruits cost half, and beds for two more', mods: [{ on: 'cost', what: 'recruit', v: -50 }, { on: 'roster', v: 2 }], biome: 'meadow', ring: [2, 3], asks: 'To hear from Earth that they were missed.', friend: 'A child from Haven has drawn your sun. It is the wrong colour. She has asked if she can come and check.' },
  moths: { name: 'The Luminary', the: 'the Luminary', text: 'A parliament of winged beings, three metres tall, that votes by flying. A close vote can be seen from orbit.', gift: '+1 Influence a week', mods: [{ on: 'income', res: 'influence', v: 1 }], biome: 'lantern', ring: [2, 4], asks: 'A light that holds still, for them to vote around.', friend: 'They have given you a colour. It did not exist before you came.' },
  moss: { name: 'The Palimpsest', the: 'the Palimpsest', text: 'One living thing, spread over a whole planet. It remembers everything that ever touched it, and it has been touched by the Unsigned.', gift: '+2 Research a week', mods: [{ on: 'income', res: 'insight', v: 2 }], biome: 'rime', ring: [2, 4], asks: 'A bare hand on the surface, for one minute. It will keep the memory.', friend: 'It has grown your outline, life-sized. The heart is beating.' },
  saltmothers: { name: 'The Breathkeepers', the: 'the Breathkeepers', text: 'One ancient engine makes all their air. For eleven centuries they have turned it by hand, in shifts, and it has never stopped.', gift: '+3 Supply a week', mods: [{ on: 'income', res: 'supply', v: 3 }], biome: 'salt', ring: [2, 4], asks: 'That we take our hour at the wheel, like everybody who breathes here.', friend: 'Your name is on the wheel, for one hour in every ninth night. If you do not come, somebody will turn it for you.' },
  anvil: { name: 'The Anvil', the: 'the Anvil', text: 'Blind smiths who see by echo and work gate alloy cold. They can hear a lie in the way a person sets down a tool.', gift: '+1 Alloy every second week', mods: [{ on: 'income', res: 'bellmetal', v: 0.5 }], biome: 'works', ring: [2, 4], asks: 'Something made by our own hands, however bad.', friend: 'Your link hangs in the middle of their bridge. They walk on it every night.' },
  garrison: { name: 'The Last Garrison', the: 'the Last Garrison', text: 'One very old soldier holds a fortress built for nine thousand. The order to stand down never came. Neither did the enemy.', gift: '+12 to defend the base: she guards our gate now', mods: [{ on: 'defence', v: 12 }], biome: 'storm', ring: [3, 4], asks: 'To be relieved, in the proper words, by somebody with the right to say them.', friend: 'She has walked our corridors once, and marked seventeen places where she would have come in.' },
  shepherds: { name: 'The Stormherds', the: 'the Stormherds', text: 'Nomads who follow leviathans through skies that would kill a ship. They steer by thunder, and they have crossed half the Lattice, gate by gate.', gift: 'every mission finds one more address', mods: [{ on: 'chords', v: 1 }], biome: 'storm', ring: [2, 4], asks: 'One night on watch, alone with the herd, so that they can sleep.', friend: 'A calf the size of a shuttle has been named after you. It has already destroyed a mast.' },
  handfast: { name: 'The Handfast', the: 'the Handfast', text: 'A people of signers and climbers, deaf by nature, and nothing is missing. Their machines speak in light and touch. They never used a gate, so the Silence costs them nothing.', gift: 'the Silence moves a quarter slower', mods: [{ on: 'hush', v: 0.25 }], biome: 'reef', ring: [2, 4], asks: 'That we learn to say hello, in their language, with our hands.', friend: 'They have given you a name-sign. It means: the ones who came through the noise.' },
};
