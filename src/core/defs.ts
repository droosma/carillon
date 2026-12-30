// What each kind of content entry looks like. The tables themselves are in src/content.
import type { BiomeId, CrewLook, Deed, FoeId, Fx, KitId, LandId, MinorId, Mod, PowerId, Res, RoleId, RoomId, Skill, Tag, TopicId, TraitId, TreatyId, PerkId, WorkId } from './types.ts';

export interface BiomeDef { name: string; /** The two skills most things here ask for. */ asks: [Skill, Skill]; /** One sentence for the inspector. */ text: string; /** What goes wrong here. */ hazard: string; /** How much more, or less, of each kind of ground there is than on other planets. */ lands: Partial<Record<LandId, number>>; /** Name parts for worlds. */ names: string[] }
export interface LandDef { name: string; text: string }
/** A bonus for standing on one kind of ground, or for each neighbour of one kind. */
export interface WorkPlus { land?: LandId; beside?: WorkId | 'gate' | 'mark'; /** Count at most this many neighbours. */ most?: number; res: Res; v: number; text: string }
export interface WorkDef { name: string; text: string; /** Ground it can stand on. */ on: LandId[]; /** Every week. */ gives: Partial<Record<Res, number>>; plus?: WorkPlus[]; mods?: Mod[]; /** What the mods do, in plain words. */ says?: string; cost: number; weeks: number; /** How many on one planet. */ most?: number; /** Has to stand next to the gate. */ next?: 'gate'; topic?: TopicId; /** Stands next to something living, not on it. */ studies?: true; /** No screen offers it yet. */ unoffered?: true }
export interface LifeDef { name: string; text: string; /** What is remarkable about it. */ marvel: string; /** Only one place on a planet: what grows on a wreck. */ grows?: true }
export interface FeatureDef { name: string; text: string; /** Added to the way station's yields. */ yields?: Partial<Record<Res, number>> }
export interface PowerDef {
  name: string; /** "the Ninefold", for use in a sentence. */ the: string; people: string; color: string; text: string; wants: string; hates: string;
  /** Opinion change when word of a deed reaches them. */ taste: Partial<Record<Deed, number>>;
  /** Opinion on first meeting. */ start: number; /** Opinion lost at full Echo. */ noise: number;
  /** Tiles held at the start, and percent chance to take another each week. */ tiles: number; grows: number;
  ring: [number, number]; rivals: Partial<Record<PowerId, number>>; /** What a gift of 10 Supply is worth to them. */ gift: number;
  /** Their gifts to a friend. */ aid: string;
}
export interface MinorDef { name: string; the: string; text: string; gift: string; mods: Mod[]; biome: BiomeId; ring: [number, number]; asks: string; friend: string }
export interface TreatyDef { name: string; text: string; /** Opinion needed. */ needs: number; influence: number; supply?: number; /** Runs out after this many weeks. */ weeks?: number; mods?: Mod[]; only?: PowerId; not?: PowerId[]; /** One-time results on signing. */ sign?: Fx[]; topic?: TopicId }
export interface TopicDef { name: string; branch: 'gate' | 'works' | 'field' | 'law' | 'life'; tier: 1 | 2 | 3 | 4; after: TopicId[]; life?: { step: 1 | 2 | 3; kinds: number }[]; friend?: PowerId; text: string; /** What the player gets, in plain words. */ gives: string; mods?: Mod[]; rooms?: RoomId[]; kits?: KitId[] }
export interface RoomDef { name: string; text: string; gives: string; cost: Partial<Record<Res, number>>; weeks: number; mods: Mod[]; /** Extra when built next to these. */ beside?: { room: RoomId | 'gate'; mods: Mod[]; text: string }[]; topic?: TopicId; max?: number; /** Where it can be built. Left out: only at Carillon Base. both: at Antiphon as well. far: only there. */ at?: 'both' | 'far' }
export interface KitDef { name: string; text: string; gives: string; mods: Mod[]; /** start: owned from week one. */ from: 'start' | 'topic' | 'find' | 'workshop'; cost?: number }
export interface RelicDef { name: string; text: string; /** Research points if studied. */ study: number; /** Bonus if kept. */ mods: Mod[]; keeps: string; belongs?: PowerId | MinorId; tier: [number, number] }
export interface RoleDef { name: string; plural: string; text: string; main: Skill; second: Skill; start: Record<Skill, number>; tactic: string }
export interface PerkDef { name: string; role: RoleId; tier: 2 | 3 | 4; text: string; mods: Mod[]; /** self: counts when this person leads. team: counts whenever they are along. */ reach: 'self' | 'team' }
export interface TraitDef { name: string; text: string; good: boolean; mods: Mod[] }
export interface CrewDef { name: string; short: string; role: RoleId; they: 'she' | 'he' | 'they'; age: number; from: string; bio: string; skill: Record<Skill, number>; traits: TraitId[]; look: CrewLook; /** On the team from week one. */ start: boolean }
/** How hard they are follows from the danger of the place. crowd: more of them, each weaker. elite: fewer, better. boss: more and better. */
export interface FoeDef { name: string; text: string; kind: 'plain' | 'crowd' | 'elite' | 'boss'; mindless: boolean; tier: [number, number]; biomes?: BiomeId[]; spoils: Fx[]; opening: string; broken: string; routed: string; talked?: string; tags: Tag[]; /** Goes for the call blade: to keep us here, for its metal, or for its light. */ blade?: true }
export interface TacticDef { name: string; text: string; role?: RoleId; skill: Skill; diff: number; tags: Tag[]; once?: boolean; /** Hits on a success. */ hits: number; /** What a failure does: a wound to the leader, that and one more to somebody else, or only nerves. */ risk: 'wound' | 'two' | 'strain' | 'none'; good: string[]; bad: string[]; place?: 'field' | 'station' }
export interface LastingDef { name: string; text: string; good: boolean; mods: Mod[]; /** Runs when it is over. */ after?: Fx[] }
export type Ids = { foe: FoeId; minor: MinorId; perk: PerkId; treaty: TreatyId };
/** One screen of the opening. `do` waits for the player: strike the seven symbols, in order. */
export interface PageDef { picture: 'lobby' | 'desk' | 'chamber' | 'gate'; text: string; /** Who is talking, if anybody. */ speaker?: 'griet' | 'maud'; button?: string; do?: 'strike' }
/** One season's title card. */
export interface SeasonDef { title: string; question: string; text: string }
