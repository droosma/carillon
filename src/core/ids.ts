// Every id in the game, in one place. The content tables are typed against these lists, so the compiler
// complains about an id that has no entry, an entry that has no id, and a scene that mentions either.

export type BiomeId =
   | 'meadow' | 'lantern' | 'glass' | 'rime' | 'drowned' | 'salt' | 'storm' | 'works' | 'reef' | 'hulk';
export type FeatureId =
   | 'seat' | 'great_bell' | 'vault' | 'wreck' | 'spring' | 'quarry';
/** What a hexagon of a planet is like, and what can be built on it. */
export type LandId =
   | 'gate' | 'mark' | 'open' | 'rich' | 'high' | 'old' | 'seam' | 'rough';
export type WorkId =
   | 'garden' | 'barn' | 'mast' | 'dig' | 'pit' | 'table' | 'hedge' | 'field_lab';
export type PowerId =
   | 'escheat' | 'longtow' | 'colloquy' | 'stillwright' | 'quittance';
export type MinorId =
   | 'wake' | 'moths' | 'moss' | 'saltmothers' | 'anvil' | 'garrison' | 'shepherds' | 'handfast';
export type TreatyId =
   | 'trade' | 'chords' | 'research' | 'defence' | 'dampers' | 'sabotage' | 'stay';
export type TopicId =
   | 'felt_lining' | 'overtones' | 'second_console' | 'long_ring' | 'muffled_strokes' | 'rest_notation'
   | 'great_chord' | 'way_stations' | 'drainage' | 'breakwater' | 'sluice_works' | 'bell_founding'
   | 'counter_ringing' | 'breach' | 'field_dressing' | 'ropework' | 'fourth_seat' | 'light_packs'
   | 'quilted_coats' | 'long_walks' | 'old_hands' | 'good_manners' | 'plain_language' | 'open_minutes' | 'asylum'
   | 'mutual_aid' | 'precedent' | 'standing'
   | 'field_biology' | 'tissue_repair' | 'cold_sleep' | 'calm_compounds' | 'field_surgery' | 'living_grafts' | 'second_wind';
export type RoomId =
   | 'watch' | 'quarters' | 'lab' | 'infirmary' | 'workshop' | 'pumps' | 'felt' | 'bulkheads' | 'battery'
   | 'guesthouse' | 'archive' | 'drill' | 'console' | 'strongroom' | 'sluice' | 'foundry' | 'loft' | 'glasshouse';
export type KitId =
   | 'rope' | 'field_kit' | 'smoke' | 'sample_case' | 'felt_boots' | 'gifts' | 'pry_bars' | 'shields'
   | 'hand_bell' | 'tape_cutters' | 'moth_lamp' | 'long_spoon' | 'grazer_coat' | 'jacks_hammer' | 'graft_gel';
export type RelicId =
   | 'umbrella_ferrule' | 'ninth_index' | 'sleeping_lamp' | 'borrowed_clock' | 'spring_token' | 'bale_hook'
   | 'quiet_thread' | 'forged_paper' | 'relief_order' | 'first_spoon' | 'weather_whistle' | 'held_ribbon'
   | 'pressed_letter' | 'church_key' | 'half_a_bridge' | 'tooth' | 'jacks_timetable' | 'tuning_stone' | 'signet'
   | 'warm_brick';
export type RoleId =
   | 'vanguard' | 'pathfinder' | 'wright' | 'listener' | 'medic' | 'advocate';
export type PerkId =
   | 'first_through' | 'broad_back' | 'shield_arm' | 'old_campaigner' | 'counts_twice' | 'door_opener'
   | 'light_feet' | 'rope_sense' | 'reads_the_ground' | 'animal_manners' | 'never_lost' | 'quick_exit'
   | 'spare_parts' | 'talks_to_it' | 'shores_it_up' | 'good_with_bronze' | 'master_hand' | 'packs_well'
   | 'perfect_pitch' | 'soft_mallet' | 'hears_them_coming' | 'long_ear' | 'knows_the_tune' | 'calm_voice'
   | 'steady_hands' | 'good_listener' | 'field_surgeon' | 'bedside' | 'not_today' | 'both_sides' | 'small_print'
   | 'fair_price' | 'languages' | 'objection' | 'last_word' | 'reads_the_room';
export type TraitId =
   | 'careful' | 'quick_study' | 'tough' | 'charming' | 'handy' | 'curious' | 'farm_raised' | 'sleepless'
   | 'bad_knees' | 'blunt' | 'reckless' | 'homesick' | 'terrible_jokes' | 'counts' | 'literal' | 'grieving'
   | 'scarred' | 'haunted';
/** Named crew. Recruits from Earth get ids like "r12", which are plain strings. */
export type CrewId =
   | 'maud' | 'idris' | 'pilar' | 'teodor' | 'amadou' | 'odile' | 'aafke' | 'remainder' | 'ineluct' | 'peg';
export type FoeId =
   | 'bailiffs' | 'removal_men' | 'serjeant' | 'night_guard' | 'jack' | 'jack_shift' | 'salvors' | 'house_crabs'
   | 'glass_wasps' | 'grazer_bull' | 'lamp_eaters' | 'door_wardens';
export type TacticId =
   | 'hold' | 'assault' | 'flank' | 'charge' | 'tone' | 'parley' | 'patch' | 'fallback';
/** Conditions that last a while: a truce, a lodger in the lobby, a gate that is resting. */
export type LastingId =
   | 'squeezed' | 'truce' | 'no_orders' | 'lodger' | 'promise' | 'instalments' | 'guests' | 'trade_frozen'
   | 'gate_resting' | 'long_day' | 'ringing_less' | 'borrowed_masons' | 'good_press' | 'bad_sleep'
   | 'on_the_case' | 'tailwind';

/** Ten decisions the story remembers, and every answer they can have. */
export const CHOICES = {
  neighbours: ['told', 'kept_dark', 'found_out'],
  clog: ['cut', 'saved', 'left', 'sworn', 'spared'],
  standing: ['tenant', 'keeper', 'unsigned'],
  remainder: ['true_story', 'tall_story', 'crew', 'quoted', 'sent_away'],
  quiet: ['promised', 'kept', 'broken', 'no_promise'],
  amerce: ['respected', 'fooled', 'shaken'],
  runaways: ['sheltered', 'moved_on', 'handed_back', 'seated', 'outside'],
  overdue: ['told', 'secret', 'shown'],
  collateral: ['line_gone', 'home', 'held'],
  hand: ['taken', 'used', 'left'],
} as const;
export type ChoiceId = keyof typeof CHOICES;
/** A decision together with one of its own answers. */
export type ChoicePair = { [K in ChoiceId]: [K, (typeof CHOICES)[K][number]] }[ChoiceId];
export type PurposeId = 'research' | 'haven' | 'listening' | 'trade';
