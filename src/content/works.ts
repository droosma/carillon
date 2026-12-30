import type { LandDef, WorkDef } from '../core/defs.ts';
import type { LandId, WorkId } from '../core/ids.ts';

/** What one hexagon of a planet is like. */
export const LANDS: Record<LandId, LandDef> = {
  gate: { name: 'The gate', text: 'The only way in, and the only way out. Every route here is measured from it.' },
  mark: { name: 'Landmark', text: 'Something stood here long before us.' },
  open: { name: 'Open ground', text: 'Level, stable, with clear lines of sight. A module can stand here.' },
  rich: { name: 'Fertile ground', text: 'Living soil. Not our kind of life, but it takes our seed.' },
  high: { name: 'High ground', text: 'Above the dust and the interference. From here we can hear the next star.' },
  old: { name: 'Ancient ruins', text: 'Foundations of something that no scan can date twice the same.' },
  seam: { name: 'Alloy vein', text: 'Gate alloy, running down through the rock in one dark thread. The drills blunt before it does.' },
  rough: { name: 'Broken ground', text: 'Fissures and loose slabs. Nothing we build would stay upright here.' },
};

/** What can be built round a gate, once there is an outpost. */
export const WORKS: Record<WorkId, WorkDef> = {
  garden: { name: 'Hydroponics dome', text: 'A pressure dome full of green light, and the only smell of Earth for ninety light years.', on: ['open', 'rich'], gives: { supply: 2 }, plus: [{ land: 'rich', res: 'supply', v: 1, text: 'fertile ground' }], cost: 11, weeks: 1 },
  barn: { name: 'Supply depot', text: 'Buried crates, a landing beacon and a loader that works all night. Domes beside it waste nothing.', on: ['open', 'rich', 'old'], gives: { supply: 1 }, plus: [{ beside: 'garden', res: 'supply', v: 4, text: 'a hydroponics dome next to it, and half for a second' }], cost: 15, weeks: 1 },
  mast: { name: 'Sensor array', text: 'Twelve dishes that turn together. Twice now they have turned before anybody told them to.', on: ['open', 'high', 'old'], gives: { insight: 1 }, plus: [{ land: 'high', res: 'insight', v: 2, text: 'high ground' }, { beside: 'mark', res: 'insight', v: 1, text: 'a landmark next to it' }], cost: 12, weeks: 1 },
  dig: { name: 'Excavation', text: 'Floodlights, a sealed shaft, and a rule: nobody goes below level four alone.', on: ['old'], gives: { insight: 2 }, plus: [{ beside: 'mast', res: 'insight', v: 1, text: 'a sensor array to scan below, and half for a second' }], cost: 12, weeks: 2, topic: 'overtones' },
  pit: { name: 'Alloy mine', text: 'Explosives do nothing to it. Sound does. The whole mine hums one note, day and night.', on: ['seam'], gives: { bellmetal: 1 }, cost: 14, weeks: 2, topic: 'drainage' },
  table: { name: 'Embassy', text: 'One hall, six kinds of air, and glass between them thin enough to talk through.', on: ['open', 'rich', 'high', 'old'], gives: { influence: 1 }, plus: [{ beside: 'gate', res: 'influence', v: 0.5, text: 'close to the gate' }], cost: 14, weeks: 2, most: 1, topic: 'good_manners' },
  hedge: { name: 'Damper field', text: 'Eight grey pylons round the gate. Between them the loudest thing is your own pulse.', on: ['open', 'rich', 'high', 'old'], gives: {}, plus: [{ beside: 'mast', res: 'insight', v: 2, text: 'a sensor array in the quiet, and half for a second' }], mods: [{ on: 'hush_sound', v: 1 }], says: 'Echo fades a tenth faster', next: 'gate', cost: 10, weeks: 1, most: 1, topic: 'felt_lining' },
  field_lab: { name: 'Field lab', text: 'A sealed bench on stilts, and long lenses trained on whatever lives next door. Nobody touches anything.', on: ['open', 'rich', 'high', 'old'], gives: {}, says: 'Studies the life next to it', studies: true, cost: 12, weeks: 1, most: 1 },
};
