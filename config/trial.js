// TRIAL BOARDS (v95, v96): the levels of each set below (not the Benefit Nights) are made by
// levels/mass.js: ONE solid mass of blockers, every one of them a goal, no
// picky pieces, no "collect a color" goal. Proportions follow the owner's
// study of a large set of match-3 boards (one connected mass in 2 of 3 boards,
// blockers that count toward nothing on few of them, the open gems at the top
// and the mass down to the floor, about 24 moves however full the board).
// `moves` is written by tools/sim/trial.mjs. To end the trial: on = false.
export const TRIAL = {
  on: true,
  // Set A (v95): fixed pieces, five gem colors.
  // Set B (v96): LOOSE pieces (they fall, and swap with a gem that then
  // matches), four gem colors, some boards with pieces that need a power-up.
  sets: [
    { from: 1050, to: 1079, set: 'A' },
    { from: 1080, to: 1135, set: 'B' },
  ],
  // How the move limit is set from the test player's plays: the moves with
  // which it wins `win` of its tries, times `human` (a person needs more).
  win: 0.7,
  human: 1.3,
  least: 16, // never fewer moves than this
  moves: { 1051: 32, 1052: 21, 1053: 26, 1054: 33, 1055: 26, 1056: 30, 1057: 33, 1058: 28, 1059: 25, 1061: 26, 1062: 32, 1063: 30, 1064: 26, 1065: 28, 1066: 30, 1067: 25, 1068: 26, 1069: 30, 1071: 16, 1072: 28, 1073: 30, 1074: 29, 1075: 32, 1076: 29, 1077: 25, 1078: 28, 1079: 26, 1081: 24, 1082: 24, 1083: 24, 1084: 21, 1085: 20, 1086: 20, 1087: 23, 1088: 20, 1089: 20, 1091: 26, 1092: 24, 1093: 23, 1094: 21, 1095: 20, 1096: 19, 1097: 21, 1098: 24, 1099: 30, 1101: 20, 1102: 21, 1103: 23, 1104: 24, 1105: 24, 1106: 23, 1107: 21, 1108: 21, 1109: 28, 1111: 23, 1112: 23, 1113: 24, 1114: 28, 1115: 20, 1116: 24, 1117: 24, 1118: 19, 1119: 23, 1121: 23, 1122: 21, 1123: 23, 1124: 25, 1125: 24, 1126: 23, 1127: 24, 1128: 26, 1129: 21, 1131: 25, 1132: 19, 1133: 24, 1134: 19, 1135: 23 },
};
