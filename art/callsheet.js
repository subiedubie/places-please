// Made by tools/art/pack_callsheet.py. at = [x, y, w, h] in art/callsheet.webp,
// then where that piece starts in its painted picture; keep = pixels kept;
// full = the size of the painted picture.
export const CALLSHEET = {
  at: {
    'board-board': [0, 0, 799, 1035, 1, 6],
    'board-owl': [802, 0, 794, 1033, 5, 5],
    'board-mirror': [0, 1038, 787, 1027, 8, 8],
    'mouse-cheer': [790, 1038, 459, 614, 139, 93],
    'puppy-work': [1252, 1038, 410, 612, 102, 12],
    'mouse-work': [0, 2068, 477, 603, 137, 113],
    'kitten-work': [480, 2068, 365, 593, 288, 48],
    'kitten-cheer': [848, 2068, 366, 591, 254, 52],
    'puppy-cheer': [1217, 2068, 430, 573, 44, 87],
    'owl-cheer': [0, 2674, 810, 398, 12, 258],
    'owl-work': [813, 2674, 546, 379, 202, 289],
    'stamp': [1362, 2674, 250, 230, 6, 25],
    'trophy': [0, 3075, 213, 196, 15, 97],
  },
  keep: {"board-owl": 0.8, "board-board": 0.8, "board-mirror": 0.8, "stamp": 0.5, "owl-work": 0.62, "owl-cheer": 0.62, "kitten-work": 0.52, "kitten-cheer": 0.52, "puppy-work": 0.52, "puppy-cheer": 0.52, "mouse-work": 0.56, "mouse-cheer": 0.56, "trophy": 0.22},
  full: {"board-owl": [1000, 1300], "board-board": [1000, 1300], "board-mirror": [1000, 1300], "stamp": [512, 512], "owl": [1400, 900], "kitten": [1000, 1200], "puppy": [1000, 1200], "mouse": [1000, 1200], "trophy": [1000, 1000]},
};
