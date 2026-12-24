// Made by tools/art/pack_longrun.py. For each place: at = [x, y, w, h] in
// art/longrun-<place>.webp (0 = left step, 1 = middle, 2 = right), feet = how
// far in the feet are, steps = the middle of each step's top on the podium.
export const LONGRUN = {
  stadium: {"at": {"1cheer": [0, 0, 293, 487], "0cheer": [296, 0, 365, 436], "2cheer": [664, 0, 367, 427], "0wait": [1034, 0, 287, 405], "1wait": [0, 490, 224, 405], "2wait": [227, 490, 293, 405], "podium": [0, 898, 1000, 250]}, "feet": {"0wait": 158.4, "0cheer": 180.9, "1wait": 105.1, "1cheer": 136.6, "2wait": 124.0, "2cheer": 182.0}, "steps": [[165, 71], [500, 1], [835, 135]]},
  garden: {"at": {"2cheer": [0, 0, 446, 506], "0cheer": [449, 0, 290, 422], "1cheer": [742, 0, 376, 421], "0wait": [1121, 0, 188, 405], "1wait": [0, 509, 310, 405], "2wait": [313, 509, 396, 405], "podium": [0, 917, 1000, 265]}, "feet": {"0wait": 97.0, "0cheer": 146.9, "1wait": 157.3, "1cheer": 185.6, "2wait": 194.2, "2cheer": 232.9}, "steps": [[165, 58], [500, 0], [835, 83]]},
  mountain: {"at": {"2cheer": [0, 0, 411, 516], "1cheer": [414, 0, 338, 477], "0cheer": [755, 0, 305, 454], "0wait": [1063, 0, 302, 405], "1wait": [0, 519, 288, 405], "2wait": [291, 519, 306, 405], "podium": [0, 927, 1000, 330]}, "feet": {"0wait": 147.4, "0cheer": 168.5, "1wait": 134.3, "1cheer": 167.6, "2wait": 121.7, "2cheer": 205.4}, "steps": [[165, 115], [500, 2], [835, 193]]},
};
