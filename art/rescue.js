// Made by tools/art/pack_rescue.py from tools/art/violinist.py renders.
// Name: { at: [x, y, w, h] in rescue.webp, floor / head: anchor points in the picture }.
// PPU: picture pixels per Blender unit (she sits about 3 units tall).
export const PPU = 120.0;
export const RESCUE_FRAMES = {
  'body-standup': { at: [0, 0, 222, 475], floor: [120.8, 467.1], head: [120.8, 158.7] },
  'body-situp': { at: [224, 0, 226, 450], floor: [124.8, 441.5], head: [124.8, 169.0] },
  'stage-fire': { at: [452, 0, 720, 414], floor: [360.0, 373.5] },
  'stage-flood': { at: [1174, 0, 720, 414], floor: [360.0, 373.5] },
  'stage-sandbags': { at: [0, 477, 720, 414], floor: [360.0, 373.5] },
  'stage-trapdoor': { at: [722, 477, 720, 414], floor: [360.0, 373.5] },
  'body-standout': { at: [1444, 477, 267, 284], floor: [140.0, 275.9], head: [140.0, -32.5] },
  'chair': { at: [1713, 477, 115, 265], floor: [57.6, 260.7] },
  'body-play0': { at: [0, 893, 233, 256], floor: [78.4, 247.1], head: [78.4, -25.4] },
  'body-play1': { at: [235, 893, 218, 256], floor: [78.4, 247.1], head: [78.4, -25.4] },
  'body-play2': { at: [455, 893, 205, 256], floor: [81.6, 247.1], head: [81.6, -25.4] },
  'body-play3': { at: [662, 893, 208, 256], floor: [88.8, 247.1], head: [88.8, -25.4] },
  'stand': { at: [872, 893, 90, 229], floor: [44.8, 226.3] },
  'head-calm': { at: [964, 893, 120, 149], head: [60.0, 95.1] },
  'head-dizzy': { at: [1086, 893, 120, 149], head: [60.0, 95.1] },
  'head-happy': { at: [1208, 893, 120, 149], head: [60.0, 95.1] },
  'head-scared': { at: [1330, 893, 120, 149], head: [60.0, 95.1] },
  'head-worried': { at: [1452, 893, 120, 149], head: [60.0, 95.1] },
  'rose': { at: [1574, 893, 58, 146], floor: [25.6, 143.1] },
  'head-soggy': { at: [1634, 893, 128, 134], head: [64.0, 64.7] },
  'sandbag': { at: [1764, 893, 102, 130], floor: [51.2, 235.9] },
  'head-soot': { at: [1868, 893, 146, 129], head: [72.0, 75.1] },
  'duck': { at: [0, 1151, 150, 119], floor: [67.2, 147.9] },
};
