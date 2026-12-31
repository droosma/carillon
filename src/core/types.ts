// The shape of everything in the game. Rules, content and screens all build against this file.
// The state is plain data: it can be saved as JSON at any moment and loaded again.
// Ids are checked by the compiler, so content cannot mention something that does not exist.

import type { WorkId, BiomeId, ChoiceId, ChoicePair, CrewId, FeatureId, FoeId, KitId, LastingId, MinorId, PerkId, PowerId, PurposeId, RelicId, RoleId, RoomId, TacticId, TopicId, TraitId, TreatyId } from './ids.ts';

export type * from './ids.ts';
export type EndingId = 'quiet_title' | 'rounds' | 'foreclosure' | 'new_reeve' | 'high_water' | 'drowned' | 'closed' | 'silenced';

export const SKILLS = ['force', 'scout', 'craft', 'lore', 'accord'] as const;
export type Skill = (typeof SKILLS)[number];
/** What kind of moment a check is. Kits, perks, research and traits act on these. */
export type Tag = 'combat' | 'stealth' | 'lattice' | 'law' | 'medical' | 'hazard' | 'tech' | 'talk' | 'trade' | 'beast' | 'climb' | 'ruin';
export type Res = 'supply' | 'bellmetal' | 'influence' | 'insight';
/** wall: the sea wall, what is left between the station and the sea. */
export type Meter = 'mandate' | 'echo' | 'wall';
/** What people will say you did. Each power has its own taste in deeds. */
export type Deed = 'mercy' | 'violence' | 'theft' | 'scholarship' | 'trade' | 'noise' | 'honesty' | 'deceit' | 'debt_relief' | 'desecration';
export type Approach = 'quiet' | 'standard' | 'bold';
export type Difficulty = 'story' | 'standard' | 'hard';
export type Cmp = '<' | '<=' | '>' | '>=' | '==' | '!=';
/** Outcome of a check, best to worst. */
export type Band = 'triumph' | 'success' | 'setback' | 'failure';

// ---- effects and conditions, the language content is written in --------------------------------------------
/** Who something happens to. lead: the one who took the check. victim: someone picked at random before the text is shown. */
/** held: whoever the landlord is holding. veteran: whoever has been out most often. */
export type Who = 'lead' | 'victim' | 'other' | 'all' | 'held' | 'veteran' | 'resident' | RoleId | CrewId;
/** Who can be given a name in a scene. 'griet' is always there, so end a list with her when somebody has to speak. */
export type CastWho = CrewId | RoleId | 'any' | 'held' | 'veteran' | 'griet' | 'resident';
/** Whose picture is shown. */
export type Face = PowerId | MinorId | FoeId | CrewId | 'griet' | 'amerce' | 'docket' | 'sum';

/** One thing that happens. On an expedition, gains go into the haul and only count when the team gets home. */
export type Fx =
  /** The ordinary reward: a share of what this place is worth (1 is a fair haul). The rules turn it into a number, so texts never mention amounts. */
  | ['pay', Res, number]
  /** The ordinary price: a share of the same, out of what the team carries, or out of the stores if they carry nothing. */
  | ['toll', number]
  /** Exact amounts, for the story. */
  | ['gain', Res, number] | ['lose', Res, number]
  | ['mandate', number] | ['echo', number] | ['wall', number]
  | ['wound', Who, number] | ['heal', Who, number] | ['strain', Who, number] | ['xp', Who, number]
  | ['missing', Who] | ['kill', Who] | ['trait', Who, TraitId]
  /** Everyone missing on this world is found, and walks home with the team. */
  | ['rescue']
  /** Two people who will look out for each other from now on: the leader and everyone else on the team. */
  | ['bond', number]
  /** Named crew join for free. 'random' brings a trained stranger. */
  | ['recruit', CrewId | 'random']
  | ['relic', RelicId | 'random'] | ['kit', KitId | 'random']
  /** Research points straight into a topic, or into whatever is being studied. */
  | ['study', TopicId | 'current', number]
  /** Learn this many chords near here (or anywhere, from the station). */
  | ['chords', number] | ['sense', number]
  /** Learn where one particular thing is: the nearest great bell, a small culture, a power's seat. */
  | ['locate', FeatureId | MinorId | PowerId]
  /** A line in a power's ledger of opinions: how much, and why in a few words ("returned the Ninth Index"). 'owner' is whoever holds this world. */
  | ['opinion', PowerId | 'owner', number, string]
  /** Steps of friendship with a minor culture, -3..3. 'here' is the one living on this world. */
  | ['friend', MinorId | 'here', number]
  | ['deed', Deed]
  | ['meet', PowerId | MinorId]
  /** Taken by the landlord; `free` brings them home. `away` posts somebody elsewhere for some weeks. */
  | ['hold', Who] | ['free'] | ['away', Who, number]
  /** Settle a decision the story will remember. */
  | ['choice', ...ChoicePair]
  /** Start a lasting condition for so many weeks (0: until something ends it), or end one. A week is two and a half minutes on the clock. */
  | ['lasting', LastingId, number] | ['end', LastingId]
  /** Story memory for small things. A flag is a number; true is 1. */
  | ['flag', string] | ['flag', string, number] | ['bump', string, number]
  /** Start a fight. The scene goes on at `win` or `lose` if given, otherwise the scene ends. */
  | ['clash', FoeId] | ['clash', FoeId, { win?: string; lose?: string; strength?: number; resolve?: number; /** Times the usual spoils. */ pay?: number }]
  /** Something for so many weeks later (0 = right after this). Takes the id of a station scene or episode. */
  | ['later', string, number]
  | ['power', PowerId, number]
  | ['openings', number]
  | ['hush', number]
  | ['survey', number]
  /** So many rooms of the station are out of order for a while. */
  | ['break_rooms', number]
  | ['season', 2 | 3]
  /** The team goes home now, with what it carries. */
  | ['home']
  /** Only when something is true, with something else otherwise. */
  | ['if', Cond, Fx[]] | ['if', Cond, Fx[], Fx[]]
  | ['ending', EndingId];

export type Cond =
  | { all: Cond[] } | { any: Cond[] } | { not: Cond }
  | ['flag', string] | ['flag', string, Cmp, number]
  | ['choice', ...ChoicePair]
  | ['lasting', LastingId]
  | ['held']
  | ['week', Cmp, number] | ['season', Cmp, number]
  | ['res', Res | Meter, Cmp, number]
  /** Antiphon is open, and somebody of ours lives there. */
  | ['far']
  | ['topic', TopicId] | ['room', RoomId] | ['kit', KitId] | ['relic', RelicId]
  | ['met', PowerId | MinorId] | ['opinion', PowerId, Cmp, number] | ['friend', MinorId] | ['treaty', PowerId] | ['treaty', PowerId, TreatyId]
  /** Named crew member is alive and with us. / has died. */
  | ['crew', CrewId] | ['dead', CrewId]
  /** How many people have died. */
  | ['lost', Cmp, number]
  | ['visited', Cmp, number] | ['stations', Cmp, number] | ['silent', Cmp, number] | ['power', PowerId, Cmp, number]
  /** Episode has been played. */
  | ['done', string]
  | ['built', WorkId]
  | ['resident'] | ['resident', RoleId]
  // only meaningful on an expedition:
  | ['role', RoleId] | ['team', Cmp, number] | ['biome', BiomeId] | ['tier', Cmp, number] | ['owner', PowerId | 'none' | 'minor'] | ['approach', Approach];

export interface Check {
  skill: Skill;
  /** Relative to par for the place: 0 is a fair test for a sensible team, +2 is hard, -2 is easy. */
  diff: number;
  tags?: Tag[];
  /** Suggest this role to take the lead, if present. Otherwise whoever is best. The player may always pick somebody else. */
  lead?: RoleId;
  /** What failing costs whoever leads. How much that is depends on where they are: see `harmAt`. Left out: `normal` for physical checks, `light` for talk and study. */
  harm?: Harm;
  /** What a setback costs, on top of half the gain. Left out: a wound for physical checks, noise when sneaking, strain for the rest. */
  price?: Price;
  /** The team has split up: only people who have not had a turn in this scene yet can do this. */
  apart?: boolean;
}
export type Harm = 'none' | 'strain' | 'light' | 'normal' | 'heavy' | 'grave';
export type Price = 'none' | 'wound' | 'strain' | 'echo';
export interface Result {
  text: string;
  /** Sentences added when something is true (checked before the effects happen). */
  also?: { when: Cond; text: string }[];
  fx?: Fx[];
  /** Carry on at this node. Without it the scene ends. */
  goto?: string;
}
export interface Option {
  id: string;
  /** What the player decides, in at most nine words. */
  label: string;
  /** Hidden unless true. */
  show?: Cond;
  /** Shown but greyed out unless true, with `why` as the reason. */
  need?: Cond; why?: string;
  cost?: Partial<Record<Res, number>>;
  /** With a check, fill in `on`. Without one, fill in `then`. */
  check?: Check;
  on?: { triumph?: Result; success: Result; setback?: Result; failure: Result };
  then?: Result;
}
export interface Node {
  /** At most sixty words. */
  text: string;
  /** Sentences added when something is true. This is how a scene remembers what the player did. */
  also?: { when: Cond; text: string }[];
  /** Changes the picture. */
  face?: Face;
  options: Option[];
}

/** One written moment: an encounter on a world, an event at the station, or an episode of the story. */
export interface Scene {
  id: string;
  title: string;
  /** Short scenes: just text and options. Longer ones: nodes, starting at "start". */
  text?: string; also?: Node['also']; options?: Option[];
  nodes?: Record<string, Node>;
  /** Give names to people in the text. First one who is available is used: { a: ['maud', 'listener', 'any'] } then {a} in the text. */
  cast?: Record<string, CastWho[]>;
  /** Who is speaking or present, for the picture. */
  face?: Face;
  /** Happens the moment the scene opens, before the player reads a word. */
  begin?: Fx[];
}
/** The same situation, told another way, so a second meeting is not a repeat. */
export interface Variant { text: string; also?: Node['also']; /** Put this option in the place of the one with this id. */ swap?: [string, Option] }
export interface Encounter extends Scene {
  variants?: Variant[];
  /** Leave out for anywhere. */
  biomes?: BiomeId[];
  /** Only on this culture's world, on worlds held by this power, or where this feature is. These come up first. */
  minor?: MinorId; power?: PowerId; feature?: FeatureId;
  /** Only in the Coda, and before anything else there. */
  coda?: boolean;
  /** Never drawn from the deck: only when something asks for it by name. */
  called?: boolean;
  tier?: [number, number];
  /** 10 is ordinary. */
  weight?: number;
  when?: Cond;
  once?: boolean;
  /** The way into a fight. Drawn separately, as often as the place is dangerous. */
  fight?: boolean;
  /** Two words of warning before the team presses on. */
  tags?: Tag[];
}
/** Arrives as a card beside the map. Nobody has to open it. */
export interface StationEvent extends Scene {
  weight?: number; when?: Cond; once?: boolean; called?: boolean;
  /** Happens at Antiphon: only people who live there are in it, and Supply, Integrity and rooms are those of Antiphon. */ far?: true;
  /** Weeks before the card runs out. 1 is soon, which is the default. 0 never runs out. */
  lasts?: number;
  /** One line on the card: what this is about. */
  line: string;
  /** What happens when it is left alone. The text is printed on the card beforehand: "They will take it as a no." */
  ignored?: Result;
}
export interface Call extends Scene {
  purpose?: PurposeId; when?: Cond; line: string;
  ignored: Result;
  did: string;
}
export interface Episode extends Scene {
  season: 1 | 2 | 3; n: number;
  /** Earliest and latest week. Between them it comes as soon as `when` is true; at `by` it comes anyway. */
  from: number; by: number;
  /** Not before this many weeks after another episode. */
  after?: [string, number];
  /** One line for the goals list, before it has been played. */
  hook: string;
  /** One line for the recap, after. Choices add their own with recap flags. */
  recap: string;
  when?: Cond;
  /** At the station, on the way back to the gate at the end of any trip, or on a world the team has to go to. */
  place: 'station' | 'way_home' | { ring: [number, number]; biome?: BiomeId; minor?: MinorId; owner?: PowerId; feature?: FeatureId };
  /** Weeks before an unanswered world episode is lost, and what that does. Leave out for no limit. */
  expires?: number; missed?: Fx[];
  /** Or, instead of being lost, it comes to the station after `expires` weeks and starts at this node. */
  late?: string;
  finale?: boolean;
  /** Personal scenes are short, and wait for a quiet week. */
  personal?: CrewId;
}

// ---- modifiers: how research, rooms, kits, relics, perks and traits change the numbers ---------------------
export type Mod =
  /** Percentage points on checks with this tag and/or skill. No tag and no skill: every check. */
  | { on: 'check'; tag?: Tag; skill?: Skill; v: number }
  | { on: 'skill'; skill: Skill; v: number }
  | { on: 'income'; res: Res; v: number }
  | { on: 'cost'; what: 'room' | 'station' | 'trip' | 'recruit' | 'treaty'; /** percent */ v: number }
  | { on: ModKey; v: number };
export type ModKey =
  | 'echo'        // added to every opening
  | 'hush_sound'  // Echo lost per week
  | 'heal'        // weeks shaved off wounds
  | 'survive'     // points on the survival roll
  | 'armour'      // percent chance to shrug off a wound
  | 'health' | 'strain' | 'rest'
  | 'defence' | 'raid_odds' | 'raid_resolve'
  | 'openings' | 'team' | 'kits' | 'roster' | 'relics'
  | 'haul' | 'xp' | 'opinion'            // percent
  | 'bed'         // weeks shaved off each wound
  | 'chords' | 'distance' | 'drift' | 'hush' | 'mend'
  | 'compute'    // percent less Research for an address
  | 'findings'
  | 'recovery'
  | 'surgery'
  | 'salve'
  | 'rally';

// ---- state -------------------------------------------------------------------------------------------------
export type StarKind = 'amber' | 'gold' | 'white' | 'blue' | 'red' | 'twin';
/** Somewhere to stand. The first planet of a system has the great gate; the others have a small side gate that only answers from inside. */
export interface Planet {
  name: string; biome: BiomeId;
  /** Seed for the scenery. */ look: number;
  /** Visits with something new to find. */ left: number;
  seen: boolean;
  /** The call blade is broken until this moment, in seconds since the start. Left out: it is whole. */ blade?: number;
  /** What happened on the last visit, in one line. */ last: string;
  /** How many of its nineteen hexagons we have looked at. */ known: number;
  /** What we have built there. */ works: { at: number; id: WorkId; /** Seconds until it is finished. */ left: number; /** A field lab: its place in the order in which they were built. */ order?: number }[];
  /** Hexagons whose life is gone, because we built on them. */ spoiled?: number[];
  /** Homes that moved away from under a building: from the hexagon of the seed to where they are now. */ moved?: Record<number, number>;
}
/** A star system: one hexagon on the map. */
export interface World {
  i: number; q: number; r: number; ring: number;
  kind: 'home' | 'world' | 'void';
  name: string; star: StarKind; planets: Planet[];
  tier: 1 | 2 | 3 | 4;
  /** 0 hidden, 1 sensed, 2 chord known (only the gate world), 3 visited (every planet) */
  know: 0 | 1 | 2 | 3;
  owner: '' | 'earth' | PowerId;
  minor: MinorId | '';
  /** Way station: 0 none, 1 working. `building` counts the seconds until it is. */
  station: 0 | 1; building: number;
  /** What the way station itself brings in every week. The land round it is counted apart. */ yield: Partial<Record<Res, number>>;
  /** Which planet it is on. */ feature: FeatureId | ''; featureOn: number;
  silent: boolean;
  purpose?: { id: PurposeId; order: number; against?: PowerId; goods?: number };
  /** Outside our galaxy: no powers, no Silence, and only the long call reaches it. */ coda?: true;
  /** An episode waiting here, and on which planet. */
  site: string; siteOn: number;
  rescue: { crew: string[]; /** Seconds of air left. */ left: number; on: number } | null;
  /** Seed for the orbits. */
  look: number;
}
/** One planet, seen from where a team stands. Made by `placeOf`, never stored. */
export interface Place {
  i: number; planet: number; name: string; system: string; biome: BiomeId; tier: 1 | 2 | 3 | 4; ring: number; owner: World['owner']; minor: MinorId | ''; feature: FeatureId | '';
  look: number; know: 0 | 1 | 2 | 3; seen: boolean; left: number; silent: boolean; site: string; rescue: boolean;
  /** Outside our galaxy. */ coda?: true;
}
export type CrewState = 'ready' | 'resting' | 'hurt' | 'training' | 'posted' | 'away' | 'missing' | 'held' | 'dead';
export interface CrewLook { skin: string; hair: string; coat: string; trim: string; head: number; style: number; extra: string }
export interface Crew {
  id: string; name: string; short: string; role: RoleId;
  they: 'she' | 'he' | 'they'; age: number; from: string; bio: string; look: CrewLook;
  skill: Record<Skill, number>;
  xp: number; level: number; perks: PerkId[]; traits: TraitId[];
  /** Perk tiers waiting for a choice. */
  choose: number[];
  hp: number; maxHp: number; strain: number;
  state: CrewState; /** Seconds until ready. */ left: number; /** How far the next point of strain has worn off, 0 to 1. */ calm?: number;
  /** The course they are on in the Training hall. `left` and `all` are seconds of work without a teacher. */ training?: { course: Course; left: number; all: number };
  /** Courses finished. */ courses?: number;
  /** The role whose action they have learned as a second trade. */ trade?: RoleId;
  /** How far they got in courses they were called back from, 0 to 1. */ learnt?: Partial<Record<string, number>>;
  trips: number;
  post?: number;
  /** Lives at Antiphon, not at Carillon Base. */ far?: true;
  /** The one person they look out for, once two people have been through enough together. */
  friend: string;
  /** How and where they were lost. */
  lost?: { week: number; world: string; how: string };
}
/** What somebody can train in the Training hall. */
export type Course = { kind: 'skill'; skill: Skill } | { kind: 'trade'; role: RoleId } | { kind: 'together'; with: string };
export interface Opinion { text: string; v: number; week: number; /** Fades by one a week. */ fades: boolean }
export interface PowerState { met: boolean; seat: number; strength: number; opinions: Opinion[]; treaties: TreatyId[]; /** When a treaty runs out, or a silence ends: a moment, in seconds since the start. */ until: Partial<Record<TreatyId | 'talk' | 'aid', number>>; rival: Partial<Record<PowerId, number>> }
export interface MinorState { met: boolean; world: number; steps: number; friend: boolean; lost: boolean }
/** Antiphon, our second base, beside the first gate of the Coda. Nothing reaches it except through that gate: it lives on what is sent, on what its
 *  own people find, and on what grows under its lamps. */
export interface FarBase {
  /** Seconds until the first of us can live there. */ left: number;
  /** Six rooms round the gate. */ rooms: (Room | null)[];
  /** Integrity, and its own store of Supply. Everything else we have is shared. */ wall: number; supply: number; /** Parts of a unit on the way in or out. */ part: { supply?: number; wall?: number };
  /** Windows of its own gate. */ openings: number; charge: number;
  /** Seconds before the Custodians come to tidy up again. */ rest: number;
  /** When the repair crews were out last, as a moment plus one. */ repaired: number;
}
export interface Room { id: RoomId; /** Seconds until finished. */ left: number; /** Seconds out of order. */ broken: number }

export interface SceneRun {
  scene: string; node: string;
  /** Which telling of it: 0 is the first. */
  v?: number;
  /** Role names in the text, resolved to people. */
  cast: Record<string, string>;
  world: number; planet: number;
  /** Set after a choice, until the player moves on. */
  last: Outcome | null;
  episode: boolean;
  /** A fight that starts when the player moves on, and where the story goes after it. */
  fight?: { foe: FoeId; strength: number; resolve: number; win: string; lose: string };
  /** People who have had their turn, for scenes where the team splits up. */
  used?: string[];
  /** How that fight ended, until the next node has been read. */
  fought?: 'won' | 'lost';
}
/** What the screen shows after a choice. */
export interface Outcome {
  option: string; label: string; band: Band | null; chance: number; roll: number; lead: string; text: string;
  /** The written lines behind `text`, before names were filled in: that is how the recordings are found. `who`: the people in them, by the names the text gives them. */ lines?: string[]; who?: Record<string, string>;
  /** Plain-language list of what changed, with a tone for colour and icon. */
  changes: Change[];
  goto: string;
}
export interface Change { text: string; tone: 'good' | 'bad' | 'plain'; kind: string }

export interface Clash {
  foe: FoeId; resolve: number; full: number; strength: number;
  round: number; rounds: number; used: TacticId[];
  /** The next roll is easier, if somebody other than this person makes it. */
  edge: string;
  /** Whoever leads the next round cannot be hurt. */
  shield: boolean;
  /** Wounds for the leader when a round goes wrong. */
  harm: number;
  pay: number;
  /** What the call blade can still take. Left out: nobody goes for it. */
  blade?: number;
  place: 'field' | 'station';
  /** driven: time ran out. fled: they chose to leave. lost: nobody is left standing. */
  over: '' | 'won' | 'talked' | 'fled' | 'driven' | 'lost';
  last: { /** These four are left out when the words are about a whole fight: a battle led on the ground, or Auto resolve. */ tactic?: TacticId; band?: Band; chance?: number; roll?: number; lead: string; text: string; /** As written. */ lines?: string[]; who?: Record<string, string>; changes: Change[] } | null;
  win: string; lose: string;
  /** The same fight, led on the grid. */ battle?: Battle;
}
export interface Fighter {
  /** A crew id, or 'foe1', 'foe2', ... */ id: string;
  side: 'ours' | 'theirs'; at: number; actions: number;
  /** Theirs only: what they can still take. Ours have their health in Crew. */ hp?: number;
  /** Ours only: hits the suit still takes before one is a wound. Left out: none. */ suit?: number;
  /** Their leader. */ head?: true;
  /** Has one action less in their next turn. */ pinned?: true;
  /** 20 harder to hit until their next turn. */ ducked?: true;
  /** Shots they still have while they keep watch. */ watch?: number;
  /** Whoever they have on their back. */ carries?: string;
  /** Has had the experience of this battle. */ learned?: true;
  /** Theirs only: turns of theirs since their last shot. */ idle?: number;
  /** Theirs only: the envoys who spoke to them in this turn. */ heard?: string[];
  /** Theirs only: the envoys they do not shoot at, from their turn after the talk until the one after that. */ spares?: string[];
  /** Theirs only: they have had somebody else in sight, so those envoys stay spared while somebody else stands. */ held?: true;
  /** Ours only: a near miss has cost its Strain in this battle. */ shaken?: true;
  /** Down on the ground, being carried, through the gate, or run off. Left out: on their feet. */ out?: 'down' | 'carried' | 'left' | 'ran';
}
export interface Battle {
  field: Field; who: Fighter[]; turn: number;
  /** What the call blade can still take. Null: nobody goes for it. */ blade: number | null;
  /** What they have left before they run, and what they began with. */ resolve: number; full: number;
}
/** 0 open, 1 low (half cover), 2 tall (full cover, and nobody sees through it). One for each hexagon of HEXES. */
export interface Field { kind: (0 | 1 | 2)[]; /** Where the call blade stands. */ blade: number }
export interface Haul { res: Partial<Record<Res, number>>; relics: RelicId[]; kits: KitId[]; study: number; chords: number; /** Findings of what lives there. */ findings?: Partial<Record<BiomeId, number>> }
export interface Expedition {
  world: number; planet: number; team: string[]; approach: Approach; kits: KitId[];
  stage: number; stages: number;
  haul: Haul;
  /** Got to the last stage. */
  finished: boolean;
  /** The trip is over; this last scene happens on the way back to the gate. */
  wayHome: boolean;
  /** How this moment differs from what is normal here: -2 easier, +4 brutal. Better pay when harder. */
  pip: number;
  /** What is round the next corner. Drawn before the player decides to go on. */
  next: { scene: string; pip: number } | null;
  /** People who are down, and how many times the team has pressed on since. */
  down: Record<string, number>;
  /** scene: choosing. between: press on or turn back. gate: home, or on to another gate. shut: the call blade is broken. over: the report is on screen. */
  step: 'scene' | 'clash' | 'between' | 'gate' | 'shut' | 'over';
  /** Somebody has already tried to mend the call blade here. */ tried?: true;
  rallied?: string[]; aided?: true; salved?: true;
  /** The shut gate has been opened for them to leave. */ opened?: true;
  /** People who have used their second trade on this mission. */ traded?: string[];
  /** Already home: they left a battle through the gate, and the others did not get out. */ through?: string[];
  /** Where it has been before this, in one go, from gate to gate. */ stops?: { world: number; planet: number }[];
  /** What those places gave us, for the report: they are written down when the team leaves. */ told?: Change[]; found?: number[]; levelled?: string[];
  /** Set out from Antiphon, and goes home there. */ far?: true;
  /** Situations met on the way here, for the time it all took. */ before?: number;
  /** What this place gave us has been written down. */ settled?: boolean;
  run: SceneRun | null; clash: Clash | null;
  seen: string[]; spent: string[];
  rested?: true;
  routed: boolean;
  /** People who stay behind for so many seconds when the others go home. */ stay?: Record<string, number>;
  report: TripReport | null;
}
export interface TripReport { title: string; lines: Change[]; routed: boolean; levelled: string[]; /** Worlds that lit up. */ found: number[] }
export interface Raid { foe: FoeId; strength: number; resolve: number; defenders: string[]; step: 'muster' | 'clash' | 'over'; won: boolean; clash: Clash | null; lines: Change[]; flooded: boolean; /** People who have used their second trade in this attack. */ traded?: string[]; /** Part of a story scene, which decides what winning and losing mean. */ scene: boolean; /** At Antiphon. */ far?: true }

/** Things that take over the screen, answered in order. Everything else is a card. */
export type Pending =
  | { type: 'scene'; run: SceneRun; /** Came from a card, and goes back there if closed unanswered. */ card?: number }
  | { type: 'raid' }
  | { type: 'season'; n: 1 | 2 | 3 }
  | { type: 'ending'; id: EndingId };
/** Something in the tray. Promotions and relics are not stored here: they follow from the crew and the shelf. */
export interface Card { id: number; scene: string; world: number; planet: number; /** The moment it runs out, in seconds since the start. 0: no limit. */ until: number }
/** Where a click leads. */
export type Target = { to: 'station' | 'research' | 'threads' | 'crew' | 'endings' | 'clock' | 'gate' } | { to: 'world'; world: number; planet?: number } | { to: 'way_station'; world: number } | { to: 'purpose'; world: number } | { to: 'ground'; world: number; planet: number; at: number; work?: WorkId } | { to: 'card'; card: number } | { to: 'person'; crew: string } | /** The next choice in the Training hall. */ { to: 'train'; crew: string } | { to: 'power'; power: string } | { to: 'slot'; slot: number; room: string };
/** Something that happened while the clock was running. */
export interface News extends Change { /** When, in seconds since the start. */ at: number; /** Somebody should look at this: the clock slows down for it. */ call?: boolean; to?: Target; /** Whose face goes with it. */ face?: string }

export interface LogEntry { week: number; text: string; /** World index, when it happened somewhere. */ at?: number; kind: 'story' | 'trip' | 'crew' | 'power' | 'raid' | 'hush' | 'base' }
export interface Stats { trips: number; openings: number; checks: number; good: number; lost: number; saved: number; raids: number; raidsWon: number; found: number; peak: number }

export interface GameState {
  version: number; seed: number; rng: number; difficulty: Difficulty;
  week: number; /** How far into the week we are, in seconds. */ second: number; season: 1 | 2 | 3;
  /** Time a mission took, which still has to pass at home. */ owed: number;
  /** Seconds of work the base can do while nobody is at the controls. */ alone: number;
  res: Record<Res, number>; /** Parts of a unit, on the way in or out, waiting to become a whole one. */ part: Partial<Record<Res | Meter, number>>;
  mandate: number; echo: number; wall: number;
  /** Gate windows that are charged, and how far the next one is (0 to 1). */
  openings: number; charge: number;
  /** Seconds in which the reactor charges nothing: the base spends them on opening a shut gate. */ drain?: number;
  worlds: World[];
  calls: { next: number; last: number; had: string[] };
  crew: Crew[]; candidates: Crew[]; bonds: Record<string, number>; nextRecruit: number;
  rooms: (Room | null)[]; /** The second base, once there is one. */ far: FarBase | null;
  study: { current: TopicId | null; points: Partial<Record<TopicId, number>>; done: TopicId[] };
  /** The address computer: signals in line, how much of our Research it gets when there is also a project, and what was invested in each. */
  computer: { list: number[]; share: number; points: Record<number, number> };
  /** Findings of what lives on each kind of planet, 0 to 100, with the part of a point. Read them with `findings`. */ life: Partial<Record<BiomeId, number>>;
  kits: KitId[]; relics: { id: RelicId; state: 'new' | 'studied' | 'kept' | 'returned' }[];
  powers: Record<PowerId, PowerState>; minors: Record<MinorId, MinorState>;
  flags: Record<string, number>;
  choices: Partial<Record<ChoiceId, string>>;
  /** The moment it ends, in seconds since the start. 0: until something ends it. */
  lasting: Partial<Record<LastingId, number>>;
  /** Scenes set for a later moment. */
  later: { scene: string; at: number; world: number; planet: number }[];
  /** Episodes offered but not yet played, since a moment. */
  threads: { id: string; since: number; world: number }[];
  done: string[]; seen: Record<string, number>;
  queue: Pending[]; cards: Card[]; nextCard: number;
  field: Expedition | null; raid: Raid | null;
  /** Seconds before anybody attacks us again. */ raidRest: number; coming?: { at: number; foe: FoeId }; hush: number; hushRate: number;
  /** Failures since the last success. Each makes the next check easier. */
  lessons: number;
  /** How often each encounter has been drawn, earlier campaigns included. */
  drawn: Record<string, number>;
  log: LogEntry[]; stats: Stats;
  ending: EndingId | null;
}
/** Every command answers with this. `why` is a sentence for the player. */
export type Reply = { ok: true; /** A limit to know of before choosing. */ note?: string } | { ok: false; why: string };
