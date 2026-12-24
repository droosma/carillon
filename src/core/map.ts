// Makes the map of a new game, and keeps track of what the player knows about it.
// A `World` is a whole star system: one star, one great gate, one to three planets where somebody can stand.
import { BAL } from '../content/balance.ts';
import { BIOMES, FEATURES } from '../content/biomes.ts';
import { MINORS, POWERS } from '../content/powers.ts';
import type { BiomeDef, FeatureDef, MinorDef, PowerDef } from './defs.ts';
import { CELLS, DISC, gap, neighbours, ring } from './hex.ts';
import { chance, pick, roll, shuffle, weighted } from './rng.ts';
import type { BiomeId, FeatureId, GameState, MinorId, Place, Planet, PowerId, Res, StarKind, World } from './types.ts';

const biomes = Object.keys(BIOMES) as BiomeId[], stars: StarKind[] = ['amber', 'gold', 'gold', 'white', 'blue', 'red', 'twin'];

/** One planet, with everything a scene has to know about where it is. A copy to read from: changes go to the World. */
export const placeOf = (w: World, planet = 0): Place => { const p = w.planets[planet] ?? w.planets[0]; return { i: w.i, planet, name: p.name, system: w.name, biome: p.biome, tier: w.tier, ring: w.ring, owner: w.owner, minor: planet === 0 ? w.minor : '', feature: w.featureOn === planet ? w.feature : '', look: p.look, know: w.know, seen: p.seen, left: p.left, silent: w.silent, site: w.siteOn === planet ? w.site : '', rescue: w.rescue?.on === planet, ...(w.coda ? { coda: true as const } : {}) }; };
export const placesOf = (w: World): Place[] => w.planets.map((_, k) => placeOf(w, k));

export function makeMap(s: GameState): void {
  const W: World[] = CELLS.slice(0, DISC).map(([q, r], i) => ({ i, q, r, ring: ring(q, r), kind: i ? 'world' : 'home', name: '', star: 'gold', planets: [], tier: 1, know: 0, owner: '', minor: '', station: 0, building: 0, yield: {}, feature: '', featureOn: 0, silent: false, site: '', siteOn: 0, rescue: null, look: roll(s, 1, 99999) }));
  s.worlds = W; Object.assign(W[0], { name: 'Earth', know: 3, owner: 'earth', planets: [{ name: 'Earth', biome: 'meadow', look: 1, left: 0, seen: true, last: '', known: 0, works: [] }] });
  // gaps in the map, never cutting anything off
  for (const w of shuffle(s, W.slice(1))) { if (W.filter(o => o.kind === 'void').length >= BAL.map.voids) break; if (w.ring === 1 && W.filter(o => o.ring === 1 && o.kind === 'void').length >= 1) continue; w.kind = 'void'; if (!connected(W)) w.kind = 'world'; }
  const real = W.filter(w => w.kind === 'world');
  /** A place that has to be of one kind also gets a name that suits it. */
  const become = (w: World, biome: BiomeId): void => { const p = w.planets[0]; if (p.biome !== biome) { w.name = ''; w.name = p.name = nameFor(s, biome, W); } p.biome = biome; p.left = 2; };
  // the gate worlds first, alike ones near each other; then the others round the same star, all different
  const left = new Map(biomes.map(b => [b, Math.ceil(real.length / biomes.length) + 1])), planet = (name: string, biome: BiomeId, n = 1): Planet => ({ name, biome, look: roll(s, 1, 99999), left: n, seen: false, last: '', known: 0, works: [] });
  for (const w of real) { const near = neighbours(w.i).map(n => W[n]).filter(n => n.kind === 'world' && n.planets.length).map(n => n.planets[0].biome), b = weighted(s, biomes, k => (left.get(k)! > 0 ? 4 + 9 * near.filter(n => n === k).length : 0))!; left.set(b, left.get(b)! - 1); w.name = nameFor(s, b, W); w.star = pick(s, stars); w.planets = [planet(w.name, b)]; }
  const start = real.find(w => w.ring === 1 && w.planets[0].biome === 'meadow') ?? pick(s, real.filter(w => w.ring === 1)); become(start, 'meadow'); Object.assign(start, { tier: 1, know: 2, star: 'gold' }); s.flags.first_world = start.i; // the one address you begin with
  // powers settle far apart
  const seats: World[] = [];
  for (const id of ['escheat', 'stillwright', 'colloquy', 'longtow', 'quittance'] as PowerId[]) {
    const def = POWERS[id] as PowerDef, free = real.filter(w => w.ring >= def.ring[0] && w.ring <= def.ring[1] && !w.owner && w !== start), seat = free.map(w => ({ w, far: Math.min(9, ...seats.map(o => gap(o, w))) })).sort((a, b) => b.far - a.far || a.w.look - b.w.look)[0].w;
    seats.push(seat); seat.owner = id; seat.feature = 'seat'; s.powers[id].seat = seat.i; s.powers[id].rival = { ...def.rivals };
    for (let n = 1; n < def.tiles; n++) claim(s, id, true);
  }
  for (const id of shuffle(s, Object.keys(MINORS) as MinorId[])) { const def = MINORS[id] as MinorDef, open = real.filter(w => !w.owner && !w.minor && w !== start && w.ring >= def.ring[0] && w.ring <= def.ring[1] && !neighbours(w.i).some(n => W[n].minor)), w = weighted(s, open.length ? open : real.filter(o => !o.owner && !o.minor && o !== start), o => (o.planets[0].biome === def.biome ? 12 : 2))!; w.minor = id; become(w, def.biome); s.minors[id].world = w.i; }
  for (const w of real) {
    w.tier = (w === start || w.ring <= 1 ? 1 : w.ring === 2 ? roll(s, 1, 2) : w.ring === 3 ? roll(s, 2, 3) : 3 + (chance(s, 60) ? 1 : 0)) as World['tier'];
    const more = w === start ? 1 : (weighted(s, [0, 1, 2], k => BAL.map.sisters[k]) ?? 1); for (let k = 0; k < more; k++) { const had = w.planets.map(p => p.biome), b = pick(s, biomes.filter(x => !had.includes(x))); w.planets.push(planet(sister(w.name, k + 2), b)); }
    w.yield = { supply: BAL.station.pays };
  }
  // great bells stand by the gate; everything else is somewhere in the system, for whoever goes and looks
  const bells = shuffle(s, real.filter(w => w.ring >= 2 && !w.minor && w.feature !== 'seat')), placed: World[] = [], hang = (w: World) => { w.feature = 'great_bell'; w.planets[0].left = Math.max(2, w.planets[0].left); placed.push(w); };
  for (const w of bells) { if (placed.length >= BAL.map.bells) break; if (!placed.some(p => gap(p, w) < 3)) hang(w); } for (const w of bells) { if (placed.length >= BAL.map.bells) break; if (!w.feature) hang(w); }
  const other = (Object.keys(FEATURES) as FeatureId[]).filter(f => f !== 'great_bell' && f !== 'seat'); for (const w of real) if (!w.feature && w !== start && chance(s, BAL.map.featureOdds)) { w.feature = pick(s, other); w.featureOn = w.planets.length - 1; }
  for (const w of real) if (w.feature) { const y = (FEATURES[w.feature] as FeatureDef).yields; for (const k of Object.keys(y ?? {}) as Res[]) w.yield[k] = (w.yield[k] ?? 0) + y![k]!; }
}
/** The Coda, a small galaxy of seven systems beyond the rim. It throws its own dice, so that it changes nothing about a map that exists already. */
export function addCoda(s: GameState): void {
  if (s.worlds.length > DISC) return; const t = { rng: (s.seed ^ 0x5bd1e995) | 0 } as GameState, taken = new Set([...s.worlds.map(w => w.name), ...biomes.flatMap(b => (BIOMES[b] as BiomeDef).names)]), names = shuffle(t, ['Fermata', 'Unison', 'Segue', 'Reprise', 'Tacet', 'Cadenza', 'Largo', 'Sostenuto', 'Da Capo', 'Overtone', 'Afterglow'].filter(n => !taken.has(n))), finds: FeatureId[] = ['vault', 'spring', 'quarry', 'wreck'];
  CELLS.slice(DISC).forEach(([q, r], k) => {
    const name = names[k], kinds = shuffle(t, biomes).slice(0, 2 + (roll(t, 0, 2) > 1 ? 1 : 0)), feature: FeatureId | '' = k === 0 || chance(t, 60) ? pick(t, finds) : '';
    const planets = kinds.map((biome, n): Planet => ({ name: n ? sister(name, n + 1) : name, biome, look: roll(t, 1, 99999), left: n ? 1 : 2, seen: false, last: '', known: 0, works: [] })), y: World['yield'] = { supply: BAL.station.pays * 2, insight: 1 };
    if (feature) { const more = (FEATURES[feature] as FeatureDef).yields; for (const res of Object.keys(more ?? {}) as Res[]) y[res] = (y[res] ?? 0) + more![res]!; }
    s.worlds.push({ i: DISC + k, q, r, ring: 5, kind: 'world', name, star: pick(t, stars), planets, tier: k ? (chance(t, 50) ? 4 : 3) : 3, know: 0, owner: '', minor: '', station: 0, building: 0, yield: y, feature, featureOn: feature ? planets.length - 1 : 0, silent: false, site: '', siteOn: 0, rescue: null, look: roll(t, 1, 99999), coda: true });
  });
}
/** The first system of the Coda: the one gate over there that answers ours, when an eighth symbol is sent. */
export const codaGate = (s: GameState): World | undefined => s.worlds.find(w => w.coda);
/** Does one gate reach the other? Inside a galaxy every gate reaches every other. Between the two there is one way across: our gate and the first one there. */
export const connects = (s: GameState, a: World, b: World): boolean => !!a.coda === !!b.coda || (a.i === 0 && b === codaGate(s)) || (b.i === 0 && a === codaGate(s));
/** Hear it for the first time. */
export function hearCoda(s: GameState): boolean { const w = codaGate(s); if (!w || w.know > 0) return false; w.know = 1; return true; }
/** In the same galaxy as this one. */
const together = (o: World) => (w: World): boolean => !!w.coda === !!o.coda;
function connected(W: World[]): boolean { const seen = new Set([0]), todo = [0]; while (todo.length) for (const n of neighbours(todo.pop()!)) if (!seen.has(n) && W[n].kind !== 'void') { seen.add(n); todo.push(n); } return W.every(w => w.kind === 'void' || seen.has(w.i)); }
function nameFor(s: GameState, b: BiomeId, W: World[]): string { const used = new Set(W.map(w => w.name)), free = (BIOMES[b] as BiomeDef).names.filter(n => !used.has(n)); return free.length ? pick(s, free) : `${pick(s, (BIOMES[b] as BiomeDef).names)} ${pick(s, ['Minor', 'Prime', 'Deep', 'Far'])}`; }
/** Planets round the same star share its name and are numbered from the gate outwards: Foxfire, Foxfire II, Foxfire III. */
export function sister(name: string, n: number): string { return `${name} ${'I'.repeat(n)}`; }

/** A power takes one more world next to its own. Returns it, or null when there is no room. */
export function claim(s: GameState, id: PowerId, early = false): World | null {
  const mine = s.worlds.filter(w => w.owner === id && !w.silent), edge = [...new Set(mine.flatMap(w => neighbours(w.i)))].map(i => s.worlds[i]).filter(w => w.kind === 'world' && !w.owner && !w.silent && w.i !== s.flags.first_world && w.station === 0 && !w.building && (early ? !w.minor && w.ring > 1 : w.ring > 1 && (!w.minor || (id === 'escheat' && !s.minors[w.minor].friend))) );
  const w = weighted(s, edge, o => 4 + o.tier * 2 + (o.feature ? 5 : 0) + neighbours(o.i).filter(n => s.worlds[n].owner === id).length * 4); if (!w) return null; w.owner = id; return w;
}
/** Two places keep to themselves until the story gets there: their chord is missing from every list, and the map says so. */
export const withheld = (s: GameState, w: Pick<World, 'minor' | 'owner' | 'feature'>): boolean => (w.minor === 'wake' && !storyAt(s, 'wake')) || (w.owner === 'escheat' && w.feature === 'seat' && !storyAt(s, 'dead_hand'));
const storyAt = (s: GameState, id: string): boolean => s.done.includes(id) || s.threads.some(t => t.id === id) || !!s.flags[`late_${id}`];
const hear = (s: GameState, w: World): void => { for (const i of neighbours(w.i)) if (s.worlds[i].know === 0) s.worlds[i].know = 1; };
/** Learn the chords of up to n worlds near this one. Nearest and already-sensed worlds come first. */
export function learnNear(s: GameState, from: number, n: number): World[] {
  const o = s.worlds[from], open = s.worlds.filter(together(o)).filter(w => w.kind === 'world' && w.know < 2 && !w.silent && !withheld(s, w)).map(w => ({ w, d: gap(o, w) - (w.know === 1 ? 0.5 : 0) + (w.look % 100) / 400 })).sort((a, b) => a.d - b.d).slice(0, n).map(k => k.w);
  for (const w of open) { w.know = 2; hear(s, w); } return open;
}
export function sense(s: GameState, from: number, n: number): number { const o = s.worlds[from], open = s.worlds.filter(together(o)).filter(w => w.kind === 'world' && w.know === 0 && !w.silent).sort((a, b) => gap(o, a) - gap(o, b)).slice(0, n); for (const w of open) w.know = 1; return open.length; }
/** Learn the chord of one particular place, nearest first. */
export function locate(s: GameState, what: string, from: number): World | null {
  const o = s.worlds[from], w = what in s.minors ? s.worlds[s.minors[what as MinorId].world] : what in s.powers ? s.worlds[s.powers[what as PowerId].seat] : s.worlds.filter(k => k.feature === what && k.know < 2 && !k.silent && !k.coda).sort((a, b) => gap(o, a) - gap(o, b))[0];
  if (!w || w.know >= 2) return null; if (withheld(s, w)) { w.know = 1; return null; } w.know = 2; hear(s, w); return w;
}
/** Standing on a planet, the team works out the neighbouring systems. Any way home counts; getting to the end of the trip shows more. */
export function survey(s: GameState, w: World, planet: number, count: number): World[] {
  w.know = 3; w.planets[planet].seen = true; hear(s, w);
  const next = shuffle(s, neighbours(w.i).map(i => s.worlds[i]).filter(o => o.kind === 'world' && o.know < 2 && !o.silent && !withheld(s, o))), got = next.slice(0, count); for (const o of got) { o.know = 2; hear(s, o); }
  if (got.length < count) got.push(...learnNear(s, w.i, count - got.length)); return got; // boxed in: the next nearest will do, so the map never stalls
}
/** How far two systems are from each other, in light-years. */
export function apart(a: World, b: World): number { if (!!a.coda !== !!b.coda) return lightYears(a.coda ? a : b); return Math.max(3, Math.round(Math.hypot(a.q - b.q + (a.r - b.r) / 2, (a.r - b.r) * 0.866) * 41 + ((a.look + b.look) % 13) - 6)); }
/** How far a system is from Earth, in light-years. Only a number to look at: a gate goes straight there. */
export function lightYears(w: World): number { if (w.coda) return 163000 + (w.look % 4000); const x = w.q + w.r / 2, y = w.r * 0.866; return Math.round(Math.hypot(x, y) * 41 + (w.look % 17)); }
