// Fills names and pronouns into written text. {lead} is a name; {lead.they} {lead.them} {lead.their} {lead.was} follow the person.
// A capital anywhere gives a capital: {Lead.They}, {lead.They}, {Lead.they}. {world} is the planet, {system} the star it goes round.
import { POWERS, MINORS } from '../content/powers.ts';
import type { Crew, GameState, MinorId, Place, PowerId } from './types.ts';

const WORDS = { she: { they: 'she', them: 'her', their: 'her', theirs: 'hers', was: 'was', has: 'has', is: 'is', self: 'herself' }, he: { they: 'he', them: 'him', their: 'his', theirs: 'his', was: 'was', has: 'has', is: 'is', self: 'himself' }, they: { they: 'they', them: 'them', their: 'their', theirs: 'theirs', was: 'were', has: 'have', is: 'are', self: 'themselves' } } as const;
export type Cast = Record<string, Crew | undefined>;
export function fill(text: string, cast: Cast, place?: Pick<Place, 'name' | 'owner' | 'minor'> & { system?: string }): string {
  return text.replace(/\{(\w+)(?:\.(\w+))?\}/g, (whole, key: string, said?: string) => {
    const low = key[0].toLowerCase() + key.slice(1), part = said?.toLowerCase(), cap = key !== low || said !== part; let out: string | undefined;
    if (low === 'world') out = place?.name ?? 'the far side';
    else if (low === 'system') out = place?.system ?? place?.name ?? 'the far side';
    else if (low === 'owner') out = place?.owner && place.owner !== 'earth' ? POWERS[place.owner as PowerId].the : place?.minor ? MINORS[place.minor as MinorId].the : 'nobody';
    else { const c = cast[low]; if (!c) return part ? 'they' : 'someone'; out = !part ? c.short : part === 'full' ? c.name : (WORDS[c.they] as Record<string, string>)[part] ?? whole; }
    return cap ? out[0].toUpperCase() + out.slice(1) : out;
  });
}
export const list = (names: string[]): string => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
export const signed = (n: number): string => (n > 0 ? `+${n}` : `${n}`.replace('-', '\u2212'));
export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
export const note = (s: GameState, text: string, kind: GameState['log'][number]['kind']): void => { s.log.push({ week: s.week, text, kind }); };
