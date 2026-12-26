// TRIAL BOARDS (v95): levels `from`..`to` (not the Benefit Nights) are made by
// levels/mass.js: ONE solid mass of blockers, every one of them a goal, no
// picky pieces, no "collect a color" goal. Proportions follow the owner's
// study of a large set of match-3 boards (one connected mass in 2 of 3 boards,
// blockers that count toward nothing on few of them, the open gems at the top
// and the mass down to the floor, about 24 moves however full the board).
// `moves` is written by tools/sim/trial.mjs. To end the trial: on = false.
export const TRIAL = {
  on: true,
  from: 1050,
  to: 1079,
  // How the move limit is set from the test player's plays: the moves with
  // which it wins `win` of its tries, times `human` (a person needs more).
  win: 0.7,
  human: 1.3,
  least: 16, // never fewer moves than this
  moves: { 1051: 32, 1052: 21, 1053: 26, 1054: 33, 1055: 26, 1056: 30, 1057: 33, 1058: 28, 1059: 25, 1061: 26, 1062: 32, 1063: 30, 1064: 26, 1065: 28, 1066: 30, 1067: 25, 1068: 26, 1069: 30, 1071: 16, 1072: 28, 1073: 30, 1074: 29, 1075: 32, 1076: 29, 1077: 25, 1078: 28, 1079: 26 },
};
