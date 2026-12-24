// How a kind of world is put together from models. One file per biome in this folder; see docs/ART.md.
export interface Scatter {
  /** Model name, or a prefix with numbered variants: "conifer" picks conifer_1, conifer_2, ... */
  model: string;
  /** How many, from and to. */
  n: [number, number];
  /** Size, from and to. */
  size: [number, number];
  /** 0: spread evenly. 1: all in one clump. */
  clump?: number;
  /** Keep this far from the gate. Default 0.2. */
  clear?: number;
  /** Prefer the rim (1) or the middle (-1). */
  rim?: number;
  /** Sink into the ground by this much, times size. */
  sink?: number;
  /** Lean at random, in degrees. */
  tilt?: number;
  /** Height above ground, from and to, for things that float. */
  lift?: [number, number];
}
export interface Recipe {
  /** Tiles to choose from. */
  tiles: string[];
  scatter: Scatter[];
  /** Where the gate may stand, in tile space. One is picked. Keep these spots flat in the tile's ground. */
  gates?: [number, number][];
  /** Lights at night: positions in tile space, colour, reach. Models with lamps should have one each. */
  lights?: { model: string; at: [number, number, number]; color: string; reach: number }[];
}
