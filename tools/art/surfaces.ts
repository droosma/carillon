// Every surface the art uses. Order matters: it is the layer number in the texture arrays.
// `from` is a Poly Haven asset id (CC0, https://polyhaven.com/license). `hue` is how much of the photo's own colour
// variation survives; the rest comes from the model's tint.
export const SURFACE_INFO = {
  rock:     { from: 'rock_face_03',           metal: 0,    rough: 1.0,  scale: 1.1, bump: 1.3, hue: 0.3 },
  slate:    { from: 'cliff_side',             metal: 0,    rough: 0.95, scale: 1.0, bump: 1.2, hue: 0.25 },
  moss:     { from: 'aerial_grass_rock',      metal: 0,    rough: 1.0,  scale: 1.5, bump: 1.0, hue: 0.1 },
  leaf:     { from: 'forest_leaves_02',       metal: 0,    rough: 0.85, scale: 2.6, bump: 1.4, hue: 0.15 },
  soil:     { from: 'forest_ground_04',       metal: 0,    rough: 1.0,  scale: 1.5, bump: 1.0, hue: 0.3 },
  sand:     { from: 'coast_sand_01',          metal: 0,    rough: 1.0,  scale: 1.2, bump: 0.9, hue: 0.3 },
  snow:     { from: 'snow_01',                metal: 0,    rough: 0.75, scale: 1.2, bump: 0.9, hue: 0.3 },
  salt:     { from: 'coral_ground_02',        metal: 0,    rough: 0.8,  scale: 1.8, bump: 0.8, hue: 0.3 },
  bark:     { from: 'bark_brown_02',          metal: 0,    rough: 1.0,  scale: 2.4, bump: 1.4, hue: 0.3 },
  planks:   { from: 'weathered_brown_planks', metal: 0,    rough: 0.9,  scale: 2.2, bump: 1.2, hue: 0.3 },
  tiles:    { from: 'ceramic_roof_01',        metal: 0,    rough: 0.8,  scale: 3.0, bump: 1.4, hue: 0.3 },
  concrete: { from: 'concrete_layers_02',     metal: 0,    rough: 0.95, scale: 1.6, bump: 0.9, hue: 0.3 },
  plaster:  { from: 'painted_plaster_wall',   metal: 0,    rough: 0.9,  scale: 2.0, bump: 0.7, hue: 0.3 },
  rust:     { from: 'rust_coarse_01',         metal: 0.55, rough: 0.9,  scale: 1.8, bump: 1.0, hue: 0.4 },
  hull:     { from: 'blue_metal_plate',            metal: 0.7,  rough: 0.7,  scale: 1.6, bump: 1.0, hue: 0.3 },
  bronze:   { from: 'green_metal_rust',       metal: 0.85, rough: 0.68, scale: 1.8, bump: 0.9, hue: 0.3 },
  cloth:    { from: 'cotton_jersey',            metal: 0,    rough: 1.0,  scale: 4.0, bump: 0.8, hue: 0.3 },
  leather:  { from: 'brown_leather',          metal: 0,    rough: 0.75, scale: 4.0, bump: 0.8, hue: 0.3 },
  skin:     { from: 'white_plaster_02',       metal: 0,    rough: 0.62, scale: 3.0, bump: 0.18, hue: 0.3 },
  glassy:   { from: 'snow_02',                metal: 0.1,  rough: 0.18, scale: 1.0, bump: 0.5, hue: 0.3 },
} as const;
export type Surface = keyof typeof SURFACE_INFO;
export const SURFACES = Object.keys(SURFACE_INFO) as Surface[];
