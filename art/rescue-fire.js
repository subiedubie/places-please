// Made by tools/art/pack_fire.py. Three stages of the curtain burning, two
// paintings of each. at = [x, y, w, h] in rescue-fire.webp, hot = where its
// flames alone start, on = the place on the stage picture (1248 x 832).
export const FIRE_STAGES = [
  [{at: [0, 0, 100, 224], hot: [102, 0], on: [172, 271, 134, 299]},
   {at: [0, 226, 88, 196], hot: [90, 226], on: [177, 258, 118, 261]}],
  [{at: [0, 424, 453, 372], hot: [455, 424], on: [160, 53, 604, 496]},
   {at: [0, 798, 328, 375], hot: [330, 798], on: [164, 36, 438, 500]}],
  [{at: [0, 1175, 685, 374], hot: [687, 1175], on: [162, 35, 913, 498]},
   {at: [0, 1551, 685, 374], hot: [687, 1551], on: [162, 35, 913, 498]}],
];
