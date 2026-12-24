// Where recruits come from, what they are called, and what they look like.
import type { CrewLook, RoleId } from '../core/types.ts';

type Given = { name: string; they: 'she' | 'he' | 'they' };
const she = (...n: string[]): Given[] => n.map(name => ({ name, they: 'she' })), he = (...n: string[]): Given[] => n.map(name => ({ name, they: 'he' })), they = (...n: string[]): Given[] => n.map(name => ({ name, they: 'they' }));

export const GIVEN = {
  low: [...she('Femke', 'Hiske', 'Jikke', 'Marit', 'Roos', 'Tjitske'), ...he('Bouwe', 'Daan', 'Jelle', 'Sietse', 'Wout', 'Ruben'), ...they('Robin', 'Jip')],
  north: [...she('Astrid', 'Ingunn', 'Solveig', 'Tuva', 'Hanna'), ...he('Eirik', 'Mikkel', 'Oskar', 'Torvald'), ...they('Kim', 'Alex')],
  south: [...she('Chiara', 'Ines', 'Leocadia', 'Marisol', 'Zoe'), ...he('Bruno', 'Tiago', 'Nikos', 'Salvatore', 'Unai'), ...they('Andrea', 'Noa')],
  east: [...she('Agnieszka', 'Ludmila', 'Zuzana', 'Ilona'), ...he('Bogdan', 'Miroslav', 'Janek', 'Tomasz', 'Andrei'), ...they('Sasha')],
  sahel: [...she('Aminata', 'Fatou', 'Khady', 'Mariama'), ...he('Cheikh', 'Moussa', 'Ousmane', 'Ibrahima'), ...they('Ndeye')],
  levant: [...she('Dalia', 'Rima', 'Yasmin', 'Selin', 'Nour'), ...he('Karim', 'Emre', 'Tarek', 'Elias'), ...they('Deniz')],
  asia: [...she('Lakshmi', 'Mei', 'Haruka', 'Thuy', 'Sari'), ...he('Arjun', 'Budi', 'Kenji', 'Minh', 'Rafiq'), ...they('Ari')],
  americas: [...she('Catalina', 'Ruth', 'Ximena', 'Delphine', 'Winona'), ...he('Mateo', 'Desmond', 'Joaquim', 'Curtis'), ...they('River', 'Sage')],
} satisfies Record<string, Given[]>;
export const FAMILY: Record<keyof typeof GIVEN, string[]> = {
  low: ['Hoekstra', 'van Dam', 'Postma', 'de Wit', 'Kuipers', 'Bosma', 'ter Horst', 'Zijlstra'], north: ['Halvorsen', 'Lund', 'Nygaard', 'Kallio', 'Berglund', 'Dahl'], south: ['Ferrante', 'Pereira', 'Goñi', 'Kostas', 'Marchetti', 'Serra'], east: ['Kowalczyk', 'Havel', 'Petrov', 'Szabo', 'Ionescu', 'Novak'],
  sahel: ['Diop', 'Ndiaye', 'Traore', 'Ba', 'Keita', 'Fall'], levant: ['Haddad', 'Yilmaz', 'Khoury', 'Aydin', 'Nassar', 'Sabbagh'], asia: ['Iyer', 'Tanaka', 'Nguyen', 'Santoso', 'Chen', 'Rahman'], americas: ['Quispe', 'Baptiste', 'Okafor-Reid', 'Morales', 'Tremblay', 'Whitcomb'],
};
const LINES: Record<RoleId, string[]> = {
  vanguard: ['Combat engineer. Cleared minefields on hands and knees for six years.', 'Smoke jumper. Has landed inside eleven forest fires.', 'Led boarding teams in the Gulf of Aden. Goes through a door before it has finished opening.', 'Mountain infantry. Held a pass for nine days with four people, and brought back four.', 'Saturation diver. Used to living in a steel tube with something trying to get in.', 'Riot police, then hostage rescue. Prefers doors to crowds.'],
  pathfinder: ['Astronaut. Trained twelve years for a flight that was cancelled on the launch pad.', 'Bush pilot. Has put a plane down in places that are not places.', 'Polar guide. Walked out alone when the radio died, and went back for the others.', 'Search and rescue. Finds people who have stopped hoping to be found.', 'Wreck diver. Knows which way is up when nothing else does.', 'Test pilot. Three ejections, no complaints.'],
  wright: ['Reactor engineer. Once shut one down by hand, in the dark.', 'Bomb disposal. Has all ten fingers, and is asked about it.', 'Built a rover that is still driving on Mars. Never got to see it arrive.', 'Submarine engineer. Can fix anything that must not make a noise.', 'Tunnel engineer. Hears a roof decide to come down.', 'Kept a space station breathing for a year with wire and good temper.'],
  listener: ['Codebreaker. Broke a cipher that officially does not exist, and was thanked in the same way.', 'Radio astronomer. Reported a signal nine years ago and was told to take a holiday.', 'Sonar operator, nuclear submarines. Can tell a whale from a lie.', 'Linguist. Last living speaker of two languages, both learnt too late.', 'Seismologist. Heard the big one coming, and was not believed.', 'Glaciologist. Reads four hundred thousand years of air, one bubble at a time.'],
  medic: ['Flight surgeon. Trained crews for Mars and never got to say goodbye to one.', 'Fever wards, three outbreaks. Has never once taken the mask off early.', 'Combat medic. Restarted a heart in the back of a moving truck, twice.', 'Wintered alone as doctor to forty people at the South Pole.', 'Deep-dive physician. Knows what pressure does to people, and not only to lungs.', 'Burns surgeon. Speaks softly, moves fast, forgets nothing.'],
  advocate: ['Hostage negotiator. Has talked for thirty-one hours without a break.', 'Interpreter at a peace conference. Mistranslated one word on purpose, and it held.', 'War crimes prosecutor. Generals still remember the voice.', 'Spent six years undercover, and came back with friends on both sides.', 'Arranged ceasefires by radio. Never met either side.', 'Anthropologist. Walked up to an uncontacted people alone, and was invited to stay.'],
};
export const ORIGINS: { place: string; names: keyof typeof GIVEN; lines: Record<RoleId, string[]> }[] = [
  ['Harlingen', 'low'], ['Dordrecht', 'low'], ['Leeuwarden', 'low'], ['Ghent', 'low'], ['Bergen', 'north'], ['Tampere', 'north'], ['Malmö', 'north'], ['Naples', 'south'], ['Porto', 'south'], ['Bilbao', 'south'], ['Thessaloniki', 'south'], ['Gdańsk', 'east'], ['Brno', 'east'], ['Cluj', 'east'], ['Dakar', 'sahel'], ['Bamako', 'sahel'], ['Izmir', 'levant'], ['Beirut', 'levant'], ['Chennai', 'asia'], ['Osaka', 'asia'], ['Hanoi', 'asia'], ['Surabaya', 'asia'], ['Cusco', 'americas'], ['Halifax', 'americas'], ['Port-au-Prince', 'americas'],
].map(([place, names]) => ({ place, names: names as keyof typeof GIVEN, lines: LINES }));

const SKIN: Record<keyof typeof GIVEN, string[]> = { low: ['#ecc3a2', '#e6b899', '#d9a27c', '#8a5a3c'], north: ['#f0cdb0', '#ecc3a2', '#dcae8c'], south: ['#d9a27c', '#c98f68', '#b57d56'], east: ['#e9bf9e', '#dcae8c', '#cf9c78'], sahel: ['#5a3a28', '#4a2f20', '#6e4630'], levant: ['#c98f68', '#b57d56', '#d9a27c'], asia: ['#d8a778', '#c08a5c', '#8f5f3e'], americas: ['#a8714a', '#8a5a3c', '#c98f68', '#5a3a28'] };
const HAIR = ['#1c1512', '#2a211c', '#3a2417', '#5a3a20', '#8a5a2c', '#c98f3e', '#8a7a6a', '#d9d6cf', '#7a2f1c'], COAT = ['#4c7a52', '#5b6f86', '#c2622d', '#7a3b5e', '#3f6f8f', '#8a7a3c', '#6d5a48', '#b05a4a', '#4f6d6a', '#94743a'], TRIM = ['#f0d9a8', '#e8e2cf', '#d8b45a', '#b8392f', '#b8763a', '#5fa08e'], EXTRA = ['', '', '', 'glasses', 'beard', 'scarf', 'headlamp', 'satchel', 'cap', 'moustache'];
export function LOOKS(names: keyof typeof GIVEN, rnd: () => number): CrewLook { const from = <T>(l: readonly T[]) => l[Math.floor(rnd() * l.length) % l.length]; return { skin: from(SKIN[names]), hair: from(HAIR), coat: from(COAT), trim: from(TRIM), head: rnd(), style: Math.floor(rnd() * 7), extra: from(EXTRA) }; }
