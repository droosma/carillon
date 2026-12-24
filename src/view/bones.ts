// The skeleton that every person shares. The order matters: packs and movements refer to bones by number.
const side = (s: 'l' | 'r'): [name: string, parent: string][] => {
  const fingers = ['thumb', 'index', 'middle', 'ring', 'pinky'].flatMap((f): [string, string][] => [
    [`${f}_01_${s}`, `hand_${s}`],
    [`${f}_02_${s}`, `${f}_01_${s}`],
    [`${f}_03_${s}`, `${f}_02_${s}`],
  ]);
  return [
    [`clavicle_${s}`, 'spine_03'],
    [`upperarm_${s}`, `clavicle_${s}`],
    [`lowerarm_${s}`, `upperarm_${s}`],
    [`hand_${s}`, `lowerarm_${s}`],
    ...fingers,
  ];
};
const leg = (s: 'l' | 'r'): [string, string][] => [
  [`thigh_${s}`, 'pelvis'],
  [`calf_${s}`, `thigh_${s}`],
  [`foot_${s}`, `calf_${s}`],
  [`ball_${s}`, `foot_${s}`],
];
const TREE: [name: string, parent: string][] = [
  ['pelvis', ''],
  ['spine_01', 'pelvis'],
  ['spine_02', 'spine_01'],
  ['spine_03', 'spine_02'],
  ['neck_01', 'spine_03'],
  ['Head', 'neck_01'],
  ...side('l'),
  ...side('r'),
  ...leg('l'),
  ...leg('r'),
];

/** Bone names, parents before children. */
export const BONES: readonly string[] = TREE.map(([name]) => name);
/** Index of each bone's parent, -1 for the first. */
export const PARENT: readonly number[] = TREE.map(([, parent]) => BONES.indexOf(parent));
export function bone(name: string): number {
  const i = BONES.indexOf(name);
  if (i < 0) throw new Error(`no bone called "${name}"`);
  return i;
}
