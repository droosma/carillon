import type { LifeDef } from '../core/defs.ts';
import type { BiomeId } from '../core/ids.ts';

/** What lives on each kind of planet: one plant or animal. `grows`: nothing lives there but what grows on the wreck of something, in one place. */
export const LIFE: Record<BiomeId, LifeDef> = {
  meadow: { name: 'Bladder kelp', text: 'A thin stalk held upright by a tall bag of light gas, with ribbons streaming from its neck.', marvel: 'Before a storm it lets some gas go and lies down flat until the wind has passed.' },
  lantern: { name: 'Pulse spire', text: 'A living tower, lit from inside, that answers its neighbours in slow beats of colour.', marvel: 'One beat crosses the whole forest faster than any nerve we know could carry it.' },
  glass: { name: 'Shard runner', text: 'A low, sand-red animal that crosses the fused dunes in short, sudden bursts.', marvel: 'It drinks the heat the glass still holds, and nobody has seen it eat anything.' },
  rime: { name: 'Frost strider', text: 'A pale walker on legs so long that its body never touches the ice.', marvel: 'Its blood still flows far below the point where our antifreeze gives up.' },
  drowned: { name: 'Kerb hopper', text: 'Small brown animals that work the paving in a group, stop at once, and look up.', marvel: 'They never cross a sealed threshold, although nothing we can measure is behind it.' },
  salt: { name: 'Brine rose', text: 'A pale rosette of stiff plates that grows out of the salt, on a plain with no air.', marvel: 'It turns its plates through the day to ration the light, and seals every one at noon.' },
  storm: { name: 'Gale strider', text: 'A high-legged animal with a narrow body and a wide stance on the open rock.', marvel: 'It folds flat against the ground several seconds before lightning strikes close by.' },
  works: { name: 'Wire moss', grows: true, text: 'Fine metal hairs that creep over the cold machines, one patch at a time.', marvel: 'It takes the forge apart grain by grain and spins what it takes into new thread.' },
  reef: { name: 'Rib walker', text: 'A slow sea-green walker on tall legs that grazes the old bones.', marvel: 'The herds rest facing the same way as the skeletons, however we turn their path.' },
  hulk: { name: 'Hold lichen', grows: true, text: 'Pale green mats that spread along the decks wherever a pipe still drips.', marvel: 'It grows thickest round the lights that still burn and the doors that still open.' },
};
