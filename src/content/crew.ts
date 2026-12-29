import type { CrewDef, PerkDef, RoleDef, TraitDef } from '../core/defs.ts';
import type { RoleId, PerkId, TraitId, CrewId } from '../core/ids.ts';
import type { Skill } from '../core/types.ts';

export const SKILL_NAME: Record<Skill, string> = { force: 'Force', scout: 'Scout', craft: 'Craft', lore: 'Lore', accord: 'Accord' };

export const ROLES: Record<RoleId, RoleDef> = {
  vanguard: { name: 'Vanguard', plural: 'Vanguards', text: 'First through the water, last back out of it.', main: 'force', second: 'scout', start: { force: 5, scout: 3, craft: 2, lore: 1, accord: 1 }, tactic: 'assault' },
  pathfinder: { name: 'Recon', plural: 'Recon', text: 'Finds the way in, and two ways out.', main: 'scout', second: 'force', start: { force: 2, scout: 5, craft: 2, lore: 2, accord: 1 }, tactic: 'flank' },
  wright: { name: 'Engineer', plural: 'Engineers', text: 'Opens it, starts it, or makes certain it never starts again.', main: 'craft', second: 'lore', start: { force: 2, scout: 1, craft: 5, lore: 3, accord: 1 }, tactic: 'charge' },
  listener: { name: 'Signals', plural: 'Signals', text: 'Hears a gate before the instruments do.', main: 'lore', second: 'craft', start: { force: 1, scout: 2, craft: 2, lore: 5, accord: 2 }, tactic: 'tone' },
  medic: { name: 'Medic', plural: 'Medics', text: 'Everybody who steps through should step back.', main: 'lore', second: 'accord', start: { force: 1, scout: 2, craft: 2, lore: 4, accord: 3 }, tactic: 'patch' },
  advocate: { name: 'Envoy', plural: 'Envoys', text: 'Talks first, so that nobody has to shoot second.', main: 'accord', second: 'lore', start: { force: 1, scout: 2, craft: 1, lore: 3, accord: 5 }, tactic: 'parley' },
};

export const PERKS: Record<PerkId, PerkDef> = {
  // vanguard
  first_through: { name: 'Takes point', role: 'vanguard', tier: 2, text: '+8 in fights when leading.', mods: [{ on: 'check', tag: 'combat', v: 8 }], reach: 'self' },
  broad_back: { name: 'Hard to stop', role: 'vanguard', tier: 2, text: 'One more health.', mods: [{ on: 'health', v: 1 }], reach: 'self' },
  shield_arm: { name: 'Stands in front', role: 'vanguard', tier: 3, text: 'Stops 1 wound in 8, for the whole team.', mods: [{ on: 'armour', v: 12 }], reach: 'team' },
  old_campaigner: { name: 'Four campaigns', role: 'vanguard', tier: 3, text: '+1 Force and +1 Scout.', mods: [{ on: 'skill', skill: 'force', v: 1 }, { on: 'skill', skill: 'scout', v: 1 }], reach: 'self' },
  counts_twice: { name: 'Everybody goes home', role: 'vanguard', tier: 4, text: '+10 for anyone in the team to survive going down.', mods: [{ on: 'survive', v: 10 }], reach: 'team' },
  door_opener: { name: 'Breacher', role: 'vanguard', tier: 4, text: '+12 in fights when leading.', mods: [{ on: 'check', tag: 'combat', v: 12 }], reach: 'self' },
  // pathfinder
  light_feet: { name: 'No footprints', role: 'pathfinder', tier: 2, text: '+10 when nobody may hear, for the whole team.', mods: [{ on: 'check', tag: 'stealth', v: 10 }], reach: 'team' },
  rope_sense: { name: 'Vertical', role: 'pathfinder', tier: 2, text: '+10 on climbs and against hazards when leading.', mods: [{ on: 'check', tag: 'climb', v: 10 }, { on: 'check', tag: 'hazard', v: 10 }], reach: 'self' },
  reads_the_ground: { name: 'Star fixer', role: 'pathfinder', tier: 3, text: 'Every mission finds one more address.', mods: [{ on: 'chords', v: 1 }], reach: 'team' },
  animal_manners: { name: 'Reads the herd', role: 'pathfinder', tier: 3, text: '+12 with animals, for the whole team.', mods: [{ on: 'check', tag: 'beast', v: 12 }], reach: 'team' },
  never_lost: { name: 'Star map memory', role: 'pathfinder', tier: 4, text: '+2 Scout.', mods: [{ on: 'skill', skill: 'scout', v: 2 }], reach: 'self' },
  quick_exit: { name: 'Second way out', role: 'pathfinder', tier: 4, text: 'Teams carry home 15% more.', mods: [{ on: 'haul', v: 15 }], reach: 'team' },
  // wright
  spare_parts: { name: 'Strips it clean', role: 'wright', tier: 2, text: 'Teams carry home 10% more.', mods: [{ on: 'haul', v: 10 }], reach: 'team' },
  talks_to_it: { name: 'Talks to machines', role: 'wright', tier: 2, text: '+10 on machinery when leading.', mods: [{ on: 'check', tag: 'tech', v: 10 }], reach: 'self' },
  shores_it_up: { name: 'Holds the roof', role: 'wright', tier: 3, text: '+8 against hazards, for the whole team.', mods: [{ on: 'check', tag: 'hazard', v: 8 }], reach: 'team' },
  good_with_bronze: { name: 'Alloy sense', role: 'wright', tier: 3, text: '+12 with the gates and their machines when leading.', mods: [{ on: 'check', tag: 'lattice', v: 12 }], reach: 'self' },
  master_hand: { name: 'Master engineer', role: 'wright', tier: 4, text: '+2 Craft.', mods: [{ on: 'skill', skill: 'craft', v: 2 }], reach: 'self' },
  packs_well: { name: 'Field armourer', role: 'wright', tier: 4, text: 'Stops 1 wound in 8, for the whole team.', mods: [{ on: 'armour', v: 12 }], reach: 'team' },
  // listener
  perfect_pitch: { name: 'Locks on by ear', role: 'listener', tier: 2, text: '+10 with the gates and their machines when leading.', mods: [{ on: 'check', tag: 'lattice', v: 10 }], reach: 'self' },
  soft_mallet: { name: 'Hears hollow walls', role: 'listener', tier: 2, text: '+6 in ruins, for the whole team.', mods: [{ on: 'check', tag: 'ruin', v: 6 }], reach: 'team' },
  hears_them_coming: { name: 'Early warning', role: 'listener', tier: 3, text: '+6 in fights, for the whole team.', mods: [{ on: 'check', tag: 'combat', v: 6 }], reach: 'team' },
  long_ear: { name: 'Deep listener', role: 'listener', tier: 3, text: 'Every mission finds one more address.', mods: [{ on: 'chords', v: 1 }], reach: 'team' },
  knows_the_tune: { name: 'Hears every symbol', role: 'listener', tier: 4, text: '+2 Lore.', mods: [{ on: 'skill', skill: 'lore', v: 2 }], reach: 'self' },
  calm_voice: { name: 'Voice in the headset', role: 'listener', tier: 4, text: 'Strain on a mission is 1 less, for the whole team.', mods: [{ on: 'strain', v: -1 }], reach: 'team' },
  // medic
  steady_hands: { name: 'Hands never shake', role: 'medic', tier: 2, text: '+8 for anyone in the team to survive going down.', mods: [{ on: 'survive', v: 8 }], reach: 'team' },
  good_listener: { name: 'Lets them talk', role: 'medic', tier: 2, text: '+8 when talking, when leading.', mods: [{ on: 'check', tag: 'talk', v: 8 }], reach: 'self' },
  field_surgeon: { name: 'Operates under fire', role: 'medic', tier: 3, text: '+15 on medical work when leading.', mods: [{ on: 'check', tag: 'medical', v: 15 }], reach: 'self' },
  bedside: { name: 'Keeps them sane', role: 'medic', tier: 3, text: 'Strain on a mission is 1 less, for the whole team.', mods: [{ on: 'strain', v: -1 }], reach: 'team' },
  not_today: { name: 'One more minute', role: 'medic', tier: 4, text: '+15 for anyone in the team to survive going down.', mods: [{ on: 'survive', v: 15 }], reach: 'team' },
  both_sides: { name: 'Treats both sides', role: 'medic', tier: 4, text: '+1 Lore and +1 Accord.', mods: [{ on: 'skill', skill: 'lore', v: 1 }, { on: 'skill', skill: 'accord', v: 1 }], reach: 'self' },
  // advocate
  small_print: { name: 'Treaty lawyer', role: 'advocate', tier: 2, text: '+12 on anything legal when leading.', mods: [{ on: 'check', tag: 'law', v: 12 }], reach: 'self' },
  fair_price: { name: 'Knows the price', role: 'advocate', tier: 2, text: '+12 on trade, for the whole team.', mods: [{ on: 'check', tag: 'trade', v: 12 }], reach: 'team' },
  languages: { name: 'Speaks to anybody', role: 'advocate', tier: 3, text: '+10 when talking, for the whole team.', mods: [{ on: 'check', tag: 'talk', v: 10 }], reach: 'team' },
  objection: { name: 'Makes them listen', role: 'advocate', tier: 3, text: 'Good opinions grow 15% more.', mods: [{ on: 'opinion', v: 15 }], reach: 'team' },
  last_word: { name: 'Ends wars', role: 'advocate', tier: 4, text: '+2 Accord.', mods: [{ on: 'skill', skill: 'accord', v: 2 }], reach: 'self' },
  reads_the_room: { name: 'Reads the silence', role: 'advocate', tier: 4, text: '+5 on every check the team makes.', mods: [{ on: 'check', v: 5 }], reach: 'team' },
};

export const TRAITS: Record<TraitId, TraitDef> = {
  careful: { name: 'Checks the seals', text: '1 wound in 10 is stopped.', good: true, mods: [{ on: 'armour', v: 10 }] },
  quick_study: { name: 'Learns under pressure', text: 'Learns a quarter faster.', good: true, mods: [{ on: 'xp', v: 25 }] },
  tough: { name: 'Refuses to die', text: '+10 to survive going down.', good: true, mods: [{ on: 'survive', v: 10 }] },
  charming: { name: 'Disarming', text: '+6 when talking.', good: true, mods: [{ on: 'check', tag: 'talk', v: 6 }] },
  handy: { name: 'Rewires anything', text: '+6 on machinery.', good: true, mods: [{ on: 'check', tag: 'tech', v: 6 }] },
  curious: { name: 'Opens the next door', text: '+6 in ruins.', good: true, mods: [{ on: 'check', tag: 'ruin', v: 6 }] },
  farm_raised: { name: 'Good with animals', text: '+8 with animals.', good: true, mods: [{ on: 'check', tag: 'beast', v: 8 }] },
  sleepless: { name: 'Does not sleep', text: 'Takes one more strain when shaken.', good: false, mods: [{ on: 'strain', v: 1 }] },
  bad_knees: { name: 'Old fracture', text: '\u221210 on climbs.', good: false, mods: [{ on: 'check', tag: 'climb', v: -10 }] },
  blunt: { name: 'No diplomacy', text: '\u22128 when talking.', good: false, mods: [{ on: 'check', tag: 'talk', v: -8 }] },
  reckless: { name: 'Runs towards it', text: '+5 in fights, \u221210 to survive going down.', good: false, mods: [{ on: 'check', tag: 'combat', v: 5 }, { on: 'survive', v: -10 }] },
  homesick: { name: 'Counts the days', text: '\u22122 on every check when leading.', good: false, mods: [{ on: 'check', v: -2 }] },
  terrible_jokes: { name: 'Jokes under fire', text: '+4 when talking. Nobody can explain it.', good: true, mods: [{ on: 'check', tag: 'talk', v: 4 }] },
  counts: { name: 'Counts when afraid', text: '+8 on anything legal.', good: true, mods: [{ on: 'check', tag: 'law', v: 8 }] },
  literal: { name: 'Literal', text: '+10 with the gates and their machines, \u22128 when talking.', good: true, mods: [{ on: 'check', tag: 'lattice', v: 10 }, { on: 'check', tag: 'talk', v: -8 }] },
  grieving: { name: 'Grieving', text: '\u22125 on every check, for a while.', good: false, mods: [{ on: 'check', v: -5 }] },
  scarred: { name: 'Scarred', text: '1 wound in 10 is stopped. It has been hit there before.', good: true, mods: [{ on: 'armour', v: 10 }] },
  haunted: { name: 'Hears the gate', text: 'Takes one more strain when shaken, +6 with the gates and their machines.', good: false, mods: [{ on: 'strain', v: 1 }, { on: 'check', tag: 'lattice', v: 6 }] },
};

export const CREW: Record<CrewId, CrewDef> = {
  maud: { name: 'Dr Maud Tichelaar', short: 'Maud', role: 'listener', they: 'she', age: 61, from: 'Amersfoort', bio: 'Acoustic physicist. She woke the gate in her last week at work, and she has heard something under its hum that she has told nobody about.', skill: { force: 0, scout: 1, craft: 3, lore: 5, accord: 3 }, traits: ['bad_knees'], look: { skin: '#e6b899', hair: '#d9d6cf', coat: '#5b6f86', trim: '#d8b45a', head: 0.2, style: 3, extra: 'glasses' }, start: true },
  idris: { name: 'Idris Malouf', short: 'Idris', role: 'vanguard', they: 'he', age: 44, from: 'Rotterdam', bio: 'Commanded deep-sea rescues at four hundred bar. He counts his people twice on the way out, because once the numbers did not match.', skill: { force: 5, scout: 3, craft: 2, lore: 1, accord: 1 }, traits: ['terrible_jokes', 'careful'], look: { skin: '#a8714a', hair: '#2a211c', coat: '#c2622d', trim: '#f0d9a8', head: 0.8, style: 1, extra: 'beard' }, start: true },
  pilar: { name: 'Pilar Etxeberria', short: 'Pilar', role: 'pathfinder', they: 'she', age: 34, from: 'Oñati', bio: 'Mapped the longest cave system on Earth, twenty-six days of it without a light. She will find the way through, and she will not ask who is behind her.', skill: { force: 3, scout: 5, craft: 2, lore: 2, accord: 0 }, traits: ['blunt'], look: { skin: '#d9a27c', hair: '#3a2417', coat: '#4c7a52', trim: '#e8e2cf', head: 0.4, style: 4, extra: 'headlamp' }, start: true },
  teodor: { name: 'Teodor Mazur', short: 'Teodor', role: 'wright', they: 'he', age: 52, from: 'Toruń', bio: 'Three of his thrusters have left the solar system and still report to him. He listens to a machine until it tells him what it wants, and lately they answer faster.', skill: { force: 2, scout: 1, craft: 5, lore: 3, accord: 1 }, traits: ['homesick', 'handy'], look: { skin: '#e2b08f', hair: '#8a7a6a', coat: '#6d5a48', trim: '#b8763a', head: 0.6, style: 5, extra: 'moustache' }, start: true },
  amadou: { name: 'Dr Amadou Sy', short: 'Amadou', role: 'medic', they: 'he', age: 41, from: 'Saint-Louis', bio: 'Trauma surgeon, four wars. He has not slept through a night since the third, so he is always awake when they carry you in.', skill: { force: 1, scout: 2, craft: 2, lore: 4, accord: 3 }, traits: ['sleepless'], look: { skin: '#5a3a28', hair: '#1c1512', coat: '#e4e0d4', trim: '#b8392f', head: 0.5, style: 0, extra: 'satchel' }, start: true },
  odile: { name: 'Odile Kamara', short: 'Odile', role: 'advocate', they: 'she', age: 39, from: 'Lille', bio: 'Ended two civil wars at a table, the second with a gun on it. She has never met anybody she could not talk to, and now she has a whole sky to try.', skill: { force: 0, scout: 2, craft: 1, lore: 4, accord: 5 }, traits: ['charming'], look: { skin: '#7a4e34', hair: '#241812', coat: '#7a3b5e', trim: '#efe3c8', head: 0.3, style: 2, extra: 'scarf' }, start: true },
  aafke: { name: 'Aafke Rungholt', short: 'Aafke', role: 'pathfinder', they: 'she', age: 23, from: 'Haven', bio: 'Born under another star, twenty-three years ago, to people who left Earth in 1287. She runs ridgelines in the dark for pleasure, and has never once waited for backup.', skill: { force: 3, scout: 6, craft: 2, lore: 2, accord: 2 }, traits: ['quick_study', 'farm_raised'], look: { skin: '#ecc3a2', hair: '#c98f3e', coat: '#3f6f8f', trim: '#f2ead6', head: 0.35, style: 6, extra: 'clogs' }, start: false },
  remainder: { name: 'Remainder, once Suun', short: 'Remainder', role: 'listener', they: 'they', age: 212, from: 'the Colloquy', bio: 'They shared a mind with eleven million scholars, and were cut out of it for telling the truth about us. In their law they are dead, which they say has cured them of caution.', skill: { force: 1, scout: 2, craft: 2, lore: 7, accord: 4 }, traits: ['curious'], look: { skin: '#9aa6b8', hair: '#4a5a86', coat: '#7a7fc4', trim: '#e9e4d0', head: 0.9, style: 7, extra: 'footnote' }, start: false },
  ineluct: { name: 'Ineluct', short: 'Ineluct', role: 'advocate', they: 'they', age: 58, from: 'the Reign', bio: 'Counted thirty-one worlds for the Reign, and every one was taken within the year. They stayed to see one that is not.', skill: { force: 0, scout: 2, craft: 2, lore: 5, accord: 6 }, traits: ['counts'], look: { skin: '#c9b9a2', hair: '#6b6258', coat: '#8c8f8d', trim: '#b8392f', head: 0.1, style: 8, extra: 'tape' }, start: false },
  peg: { name: 'Vesper', short: 'Vesper', role: 'wright', they: 'they', age: 900, from: 'a derelict forge', bio: 'A Custodian the size of a child, about nine hundred years old. It has listed us as equipment on loan, and it has never yet returned anything damaged.', skill: { force: 4, scout: 1, craft: 6, lore: 4, accord: 0 }, traits: ['literal', 'tough'], look: { skin: '#b8763a', hair: '#8a5426', coat: '#9a6230', trim: '#5fa08e', head: 0, style: 9, extra: 'hammer' }, start: false },
};
