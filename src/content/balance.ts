// Every number that decides how hard the game is. Change them here, then run `npm run sim` to see what it does.
import type { Mod, PowerId } from '../core/types.ts';

export const BAL = {
  start: { res: { supply: 40, bellmetal: 2, insight: 0, influence: 4 }, mandate: 60, echo: 4 },
  /** Time, in real seconds. `situation`: what every situation on a mission takes at home. `pour`: how much saved-up Research the labs can work through in a second. `card`: a message that wants an answer soon. `soon`: from here on we warn about a message, `last`: about somebody's air, or a question that needs a team. */
  clock: { situation: 20, pour: 0.25, card: 90, soon: 25, last: 90, /** How long the base can work ahead while nobody is there: something to begin with, so much for every second played, and never more than the last. */ alone: { first: 600, gain: 0.5, most: 1800 } },
  /** How many windows the reactor charges at once: the second comes with the Second Console, the third with Muffled Strokes. `charge`: seconds for one, shared between them. `spare`: how many more it can hold ready, so that thinking costs nothing. */ openings: { first: 1, most: 3, charge: 180, spare: 1 },
  income: { perMandate: 6, least: 4, insight: 3, influence: 0.5, freeCrew: 8, wage: 1 },

  // checks: 50 + perPoint x (score - need) + bonuses. The leader's skill counts in full, helpers for less and less.
  base: 50, perPoint: 7, floor: 5, ceiling: 95, share: [1, 0.5, 0.25, 0.125], mostMods: 25,
  /** Share of successes that are triumphs, and of what is left that are setbacks rather than failures. */
  triumph: 1 / 6, setback: 0.4,
  /** Each failure since the last success makes the next check easier. */ lesson: 8, lessonMost: 16,
  /** Odds lost for each wound the leader has. */ perWound: 5, /** Sneaking: odds lost for everyone after the second. */ perHead: 5,
  par: { world: [4, 7, 10, 13], station: [4.5, 7.5, 10] },
  bond: { trips: 5, v: 5 },
  /** What one stage is worth, by danger; how that grows further in; and what a unit is in each resource. */
  pay: { world: [6, 8, 11, 14], station: [6, 8, 11], stage: [1, 1.3, 1.65, 2], pip: 0.08, worth: { supply: 1, insight: 1.5, influence: 3, bellmetal: 6 }, triumph: 1.5, setback: 0.5 },
  /** How a stage differs from what is normal for the place: [percent, points of difficulty]. */
  pips: [[25, -2], [45, 0], [22, 2], [8, 4]] as [number, number][],
  /** Percent of stages that are a fight, by danger. */ fights: [20, 25, 30, 35],
  /** What a failure costs, by peril (danger + stage - 1): wounds for the leader, wounds for somebody else, straight down. */
  harm: [{ lead: 0, other: 0, down: false }, { lead: 1, other: 0, down: false }, { lead: 1, other: 0, down: false }, { lead: 2, other: 0, down: false }, { lead: 2, other: 1, down: false }, { lead: 3, other: 0, down: true }, { lead: 3, other: 1, down: true }],
  priceHard: ['It works, and it costs {lead} blood.', '{lead} gets there, limping.', 'Done. {lead} seals the tear in the suit, and what is under it.', 'Almost clean. {lead} pays the difference.'],
  priceSoft: ['It works. {lead} will not say what it was like.', 'It takes too long, and {lead} feels every second.', '{lead} gets it done, then has to sit down.', 'Close enough. {lead} will hear it again tonight.'],
  priceLoud: ['Something falls, and goes on falling for a long time.', 'It works, but not quietly.', 'Far off, something stops, and listens.'],

  approach: {
    quiet: { name: 'Quiet', echo: 1, supply: 0, stages: 1, fights: 0.5, text: 'One situation. Hardly a trace.', mods: [{ on: 'check', tag: 'stealth', v: 10 }] },
    standard: { name: 'Standard', echo: 4, supply: 1, stages: 2, fights: 1, text: 'Two situations.', mods: [] },
    bold: { name: 'Bold', echo: 7, supply: 3, stages: 3, fights: 1.25, text: 'Three situations, and half the sector sees the pulse.', mods: [{ on: 'check', tag: 'combat', v: 5 }] },
  } as Record<'quiet' | 'standard' | 'bold', { name: string; echo: number; supply: number; stages: number; fights: number; text: string; mods: Mod[] }>,
  trip: { /** Farther than this costs no more. */ farthest: 7, base: 0, perRing: 1, perHead: 1, fourthEcho: 1, /** Going on from one gate to the next without coming home: what it costs everybody on top of the mission itself, and from which mission on. */ onStrain: 1, onFrom: 2 },
  /** `sisters`: how often a system has none, one or two planets besides the gate world. */
  map: { voids: 12, bells: 7, featureOdds: 34, sisters: [22, 46, 32], learn: 0, learnFull: 1, kindTrips: 1 },
  /** Calculating an address: Research at one step from home, more for each step further; so many times dearer without readings from next door. */
  address: { /** The long call to the Coda, and its other systems once somebody has been there. */ coda: 44, codaNext: 14, base: 5, perRing: 3, blind: 1.6, least: 3, mostOff: 60, queue: 3, share: 50, shares: [25, 50, 75] },

  // people
  /** The landlord takes nobody when fewer than this many can still walk. */ holdFloor: 4,
  team: 3, kits: 0, roster: 8, health: 3,
  /** Weeks in bed for each wound; an Infirmary takes one off. */ weeksPerWound: 2,
  /** Chance to live through going down. Rolled when they are carried home, so pressing on costs them. */
  survive: { base: 60, perDanger: 5, medic: 10, pressed: 15, allDown: 25, least: 5, most: 90 },
  /** Of those who live when the whole team goes down: percent who are still out there. */ leftBehind: 45, rescueWeeks: 4,
  armourMost: 40,
  strain: { trip: 1, failure: 1, tired: 3, max: 5 }, levels: [6, 15, 28, 45],
  xp: { stage: 1, lead: 1, raid: 2 },
  recruit: { influence: 3, supply: 10, from: 4, every: 3, offers: 2, floor: 5, levels: [12, 27] },

  /** The Training hall. `weeks`: for a first course; each one somebody has finished makes their next a week longer. `skillMost`: one below the highest a skill can be. `bond`: as many missions together. `teacher`: who can be one, and the share of the time they take off. `price`: Strain for using a second trade. */
  training: { weeks: { skill: 2, trade: 3, together: 1 }, skillMost: 9, bond: 2, teacher: { level: 4, faster: 1 / 3 }, price: 1, /** Checks that somebody of the team has to fail before the Adviser proposes the hall. */ propose: 3 },

  // the station
  build: { crews: 1, move: 3, repairMost: 20, repairPer: 2 }, /** Each way station we already have makes the next one dearer. */ station: { /** The first one of a game, so that it comes early enough to matter. */ first: 8, supply: 12, more: 3, weeks: 2, /** Supply a week, before anything is built round it. */ pays: 1 },
  calls: { soonest: 3, spread: 3 },
  purpose: { buildings: 3, shares: [1, 0.5], research: 0.5, haven: { supply: 2 }, listening: { weeks: 1, echo: 1 }, trade: { influence: 1, every: 6, dislike: 12 }, back: 1 },
  /** Building on a planet: each thing already there makes the next dearer, and so does the outer ring. Hexagons looked at per encounter, when the station opens, and every week after that. */ works: { more: 2, far: 2, perStage: 3, opening: 7, perWeek: 1, /** How many buildings a planet keeps running, and how many hexagons have to be surveyed for each further one. */ places: 3, morePlaces: [12, 19], /** What the first and the second neighbour of one kind count for. A third adds nothing. */ near: [1, 0.5] }, study: [14, 29, 50, 76], studyCarry: 1, relicSlots: 2, relicSpare: 5, kitSpare: 5,
  /** Findings of what lives on a planet. A week of a field lab: for the first place with life next to it, the second and the third. Each further lab on the same kind of planet counts for this share. A team: for each encounter. */ life: { lab: [6, 4, 2], study: [12, 24, 40, 60], second: 0.5, team: 3, medic: 5, steps: [25, 60, 100], most: 100 },
  mandate: { /** By season: patience runs out. */ drift: [1, 2, 3], newWorld: 1, episode: 2, relic: 1, topic: 0, treaty: 2, death: -5, rout: -3, broke: 3, rescue: 4 },
  /** Percent of Echo that is gone again in a week. */ echo: { fade: 10 },

  // other people
  powers: { strength: { escheat: 80, longtow: 45, colloquy: 45, stillwright: 40, quittance: 30 } as Record<PowerId, number>, mostTiles: [6, 10], quarrel: 14, treatyWarmth: 5, rivalSting: 6, breakSting: 18, wordBroken: 20, sulk: 6, gift: 10, giftRest: 3, stayPerWeek: 0.4, friendSteps: 2, relicReturned: 14, relicKept: 5, relicInfluence: 1 },
  envoy: { supply: 4, par: 3.5, gain: { triumph: 12, success: 8, setback: 3, failure: -4 } },

  raid: { earliest: 5, /** Echo from which somebody may come, and the chance in percent for every point above it. */ from: 20, perEcho: 0.9, most: 50, rest: 4, station: 8, /** By season. They bring more people when we are loud: one point for every `perStrength` of Echo above `from`. */ strength: [3, 6, 6], perStrength: 15, resolve: [3, 4, 5], /** The same for fights that belong to the story. */ story: [2, 5, 5], storyResolve: 3, danger: [1, 2, 3], winMandate: 3, winEcho: 4, winPower: 3, winSupply: 6, loseWall: 35, loseMandate: -10, loseSupply: 0.25, floodSluice: 6, floodPlain: 22, breakWeeks: 3 },
  /** Systems a week that fall silent, and how that grows. */ hush: { rate: 2.6, grow: 0.12, /** Share of it that can be held back, at most. */ most: 0.7 },
  clash: { rounds: 4, raidRounds: 6, resolve: [2, 3, 4, 4], kinds: { plain: [0, 1], crowd: [1, 0], elite: [-1, 3], boss: [1, 2] } as Record<'plain' | 'crowd' | 'elite' | 'boss', [number, number]>, mindless: -1, talk: 1, flank: 12, noise: 2, heavyFrom: 3, keepFled: 0.75, keepDriven: 0.5, keepLost: 0 },
  story: { personal: 45, cardsFrom: 3, mostCards: 3, cardOdds: 55, seasonTwo: 15, seasonThree: 30 },
  finale: { hands: 7, handsMost: 8, voteAt: 20, bells: 5, bellsLeast: 4, bellAt: 20, startStrength: 80, breakAt: 35, supply: 120, bellmetal: 6 },
  /** The call blade. mend: weeks until a Custodian has put it right. hits: how much it takes in the quick fight (a battle that is led takes battle.blade), 0 = nothing goes for it in either. strain: for everybody, when they wait. waitMost: seconds. */
  blade: { mend: 3, hits: 2, strain: 1, waitMost: 180 },
  /** The battle on the field. The numbers are explained in docs/BATTLES.md, "The first battle, in full". */
  battle: { turns: 12, move: 4, carry: 2, slip: 6, shot: -5, half: 20, full: 35, bare: 10, near: 3, far: 5, duck: 20, health: 3, suit: 1, perFoe: 5, more: 1, theirs: 14, perDanger: 2, blade: 6, least: 5, most: 85, grazed: 20, reach: { charge: 4, pulse: 3, talk: 5 }, think: { seen: 45, fear: 0.2, wear: 0.25, nerve: 0.4, step: 3, blade: 5, better: 2, want: 20, shoot: 5 } },

  difficulty: {
    story: { name: 'Story', text: 'For the story. Most of them come home.', odds: 8, armour: 10, survive: 20, par: -0.5, raids: 0.6, hush: 0.75 },
    standard: { name: 'Standard', text: 'You will lose somebody, and have to go on.', odds: 0, armour: 0, survive: 0, par: 0, raids: 1, hush: 1 },
    hard: { name: 'No margin', text: 'For Directors who have done this before.', odds: -4, armour: 0, survive: -10, par: 0.5, raids: 1.35, hush: 1.25 },
  },
};
