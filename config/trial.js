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
  // THE OPEN-ENDED RUN (v101): from this level on, every level is made by the
  // set B recipe (levels/mass.js, openCombo), except the Benefit Nights and
  // the set pieces in `keep`. Why: the owner's own play record of 26 Dec. 2026
  // (tools/sim/played.mjs). Levels with about 10 moves needed coins 39% of the
  // time and were walkovers 27% of the time; set B needed coins once in 50.
  // `keep` = the set pieces that needed coins on at most 1 play in 8 in that
  // record, plus the lifts, which the owner said he liked. A kept set piece
  // never gets fewer than `least` moves.
  open: {
    from: 1257,
    keep: ['rush', 'fusebox', 'fireworks', 'followspot', 'rocketrack', 'rolldrop', 'vine', 'flyer', 'carpets', 'straw',
      'trophies', 'gel', 'programs', 'truss', 'squibs', 'laser', 'thunder', 'barrel', 'gallery', 'lifts'],
  },
  // The move limit of each board type of the run, written by
  //   node tools/sim/trial.mjs open 24
  combo: {
    'pyramid/thinshell': 25, 'pyramid/thinshell+strong': 23, 'pyramid/thinshell+cash': 23, 'pyramid/thinshell+both': 24, 'pyramid/shell': 24, 'pyramid/shell+strong': 24,
    'pyramid/shell+cash': 24, 'pyramid/shell+both': 25, 'pyramid/rows': 21, 'pyramid/rows+strong': 21, 'pyramid/rows+cash': 23, 'pyramid/rows+both': 23,
    'pyramid/core': 25, 'pyramid/core+strong': 25, 'pyramid/core+cash': 20, 'pyramid/core+both': 26, 'pyramid/sides': 24, 'pyramid/sides+strong': 23,
    'pyramid/sides+cash': 24, 'pyramid/sides+both': 21, 'band/thinshell': 20, 'band/thinshell+strong': 19, 'band/thinshell+cash': 21, 'band/thinshell+both': 20,
    'band/shell': 21, 'band/shell+strong': 20, 'band/shell+cash': 19, 'band/shell+both': 17, 'band/rows': 20, 'band/rows+strong': 21,
    'band/rows+cash': 20, 'band/rows+both': 16, 'band/core': 17, 'band/core+strong': 19, 'band/core+cash': 20, 'band/core+both': 19,
    'band/sides': 21, 'band/sides+strong': 20, 'band/sides+cash': 20, 'band/sides+both': 16, 'well/thinshell': 19, 'well/thinshell+strong': 19,
    'well/thinshell+cash': 17, 'well/thinshell+both': 19, 'well/shell': 21, 'well/shell+strong': 20, 'well/shell+cash': 19, 'well/shell+both': 17,
    'well/rows': 19, 'well/rows+strong': 17, 'well/rows+cash': 17, 'well/rows+both': 17, 'well/core': 21, 'well/core+strong': 19,
    'well/core+cash': 20, 'well/core+both': 17, 'well/sides': 19, 'well/sides+strong': 16, 'well/sides+cash': 19, 'well/sides+both': 16,
    'columns/thinshell': 17, 'columns/thinshell+strong': 17, 'columns/thinshell+cash': 19, 'columns/thinshell+both': 17, 'columns/shell': 24, 'columns/shell+strong': 21,
    'columns/shell+cash': 19, 'columns/shell+both': 16, 'columns/rows': 20, 'columns/rows+strong': 20, 'columns/rows+cash': 17, 'columns/rows+both': 16,
    'columns/core': 19, 'columns/core+strong': 21, 'columns/core+cash': 20, 'columns/core+both': 17, 'columns/sides': 20, 'columns/sides+strong': 25,
    'columns/sides+cash': 16, 'columns/sides+both': 19, 'hill/thinshell': 23, 'hill/thinshell+strong': 19, 'hill/thinshell+cash': 21, 'hill/thinshell+both': 24,
    'hill/shell': 25, 'hill/shell+strong': 20, 'hill/shell+cash': 23, 'hill/shell+both': 19, 'hill/rows': 25, 'hill/rows+strong': 21,
    'hill/rows+cash': 23, 'hill/rows+both': 25, 'hill/core': 23, 'hill/core+strong': 24, 'hill/core+cash': 23, 'hill/core+both': 25,
    'hill/sides': 24, 'hill/sides+strong': 20, 'hill/sides+cash': 21, 'hill/sides+both': 24, 'towers/thinshell': 20, 'towers/thinshell+strong': 23,
    'towers/thinshell+cash': 17, 'towers/thinshell+both': 19, 'towers/shell': 20, 'towers/shell+strong': 19, 'towers/shell+cash': 20, 'towers/shell+both': 19,
    'towers/rows': 20, 'towers/rows+strong': 19, 'towers/rows+cash': 19, 'towers/rows+both': 17, 'towers/core': 20, 'towers/core+strong': 17,
    'towers/core+cash': 17, 'towers/core+both': 23, 'towers/sides': 20, 'towers/sides+strong': 21, 'towers/sides+cash': 19, 'towers/sides+both': 21,
    'thickband/thinshell': 23, 'thickband/thinshell+strong': 24, 'thickband/thinshell+cash': 20, 'thickband/thinshell+both': 20, 'thickband/shell': 23, 'thickband/shell+strong': 21,
    'thickband/shell+cash': 20, 'thickband/shell+both': 20, 'thickband/rows': 23, 'thickband/rows+strong': 20, 'thickband/rows+cash': 20, 'thickband/rows+both': 21,
    'thickband/core': 23, 'thickband/core+strong': 25, 'thickband/core+cash': 19, 'thickband/core+both': 20, 'thickband/sides': 25, 'thickband/sides+strong': 21,
    'thickband/sides+cash': 19, 'thickband/sides+both': 19, 'diamond/thinshell': 21, 'diamond/thinshell+strong': 20, 'diamond/thinshell+cash': 23, 'diamond/thinshell+both': 20,
    'diamond/shell': 21, 'diamond/shell+strong': 20, 'diamond/shell+cash': 23, 'diamond/shell+both': 19, 'diamond/rows': 21, 'diamond/rows+strong': 26,
    'diamond/rows+cash': 21, 'diamond/rows+both': 21, 'diamond/core': 19, 'diamond/core+strong': 23, 'diamond/core+cash': 21, 'diamond/core+both': 20,
    'diamond/sides': 23, 'diamond/sides+strong': 23, 'diamond/sides+cash': 21, 'diamond/sides+both': 20, 'mound/thinshell': 21, 'mound/thinshell+strong': 24,
    'mound/thinshell+cash': 23, 'mound/thinshell+both': 23, 'mound/shell': 26, 'mound/shell+strong': 20, 'mound/shell+cash': 19, 'mound/shell+both': 21,
    'mound/rows': 19, 'mound/rows+strong': 23, 'mound/rows+cash': 24, 'mound/rows+both': 20, 'mound/core': 23, 'mound/core+strong': 23,
    'mound/core+cash': 20, 'mound/core+both': 23, 'mound/sides': 21, 'mound/sides+strong': 24, 'mound/sides+cash': 20, 'mound/sides+both': 20,
    'steps/thinshell': 24, 'steps/thinshell+strong': 21, 'steps/thinshell+cash': 21, 'steps/thinshell+both': 20, 'steps/shell': 20, 'steps/shell+strong': 21,
    'steps/shell+cash': 20, 'steps/shell+both': 17, 'steps/rows': 19, 'steps/rows+strong': 19, 'steps/rows+cash': 17, 'steps/rows+both': 19,
    'steps/core': 21, 'steps/core+strong': 24, 'steps/core+cash': 21, 'steps/core+both': 20, 'steps/sides': 20, 'steps/sides+strong': 21,
    'steps/sides+cash': 20, 'steps/sides+both': 19, 'arch/thinshell': 20, 'arch/thinshell+strong': 17, 'arch/thinshell+cash': 23, 'arch/thinshell+both': 17,
    'arch/shell': 20, 'arch/shell+strong': 20, 'arch/shell+cash': 20, 'arch/shell+both': 19, 'arch/rows': 20, 'arch/rows+strong': 19,
    'arch/rows+cash': 21, 'arch/rows+both': 20, 'arch/core': 20, 'arch/core+strong': 21, 'arch/core+cash': 19, 'arch/core+both': 19,
    'arch/sides': 19, 'arch/sides+strong': 20, 'arch/sides+cash': 19, 'arch/sides+both': 19, 'ring/thinshell': 16, 'ring/thinshell+strong': 17,
    'ring/thinshell+cash': 16, 'ring/thinshell+both': 16, 'ring/shell': 19, 'ring/shell+strong': 19, 'ring/shell+cash': 20, 'ring/shell+both': 17,
    'ring/rows': 19, 'ring/rows+strong': 19, 'ring/rows+cash': 16, 'ring/rows+both': 16, 'ring/core': 16, 'ring/core+strong': 19,
    'ring/core+cash': 17, 'ring/core+both': 17, 'ring/sides': 19, 'ring/sides+strong': 19, 'ring/sides+cash': 19, 'ring/sides+both': 17,
    'bigblock/thinshell': 24, 'bigblock/thinshell+strong': 28, 'bigblock/thinshell+cash': 21, 'bigblock/thinshell+both': 23, 'bigblock/shell': 25, 'bigblock/shell+strong': 21,
    'bigblock/shell+cash': 21, 'bigblock/shell+both': 23, 'bigblock/rows': 23, 'bigblock/rows+strong': 21, 'bigblock/rows+cash': 23, 'bigblock/rows+both': 23,
    'bigblock/core': 26, 'bigblock/core+strong': 23, 'bigblock/core+cash': 24, 'bigblock/core+both': 26, 'bigblock/sides': 25, 'bigblock/sides+strong': 24,
    'bigblock/sides+cash': 25, 'bigblock/sides+both': 21, 'floor5/thinshell': 23, 'floor5/thinshell+strong': 23, 'floor5/thinshell+cash': 20, 'floor5/thinshell+both': 19,
    'floor5/shell': 23, 'floor5/shell+strong': 21, 'floor5/shell+cash': 19, 'floor5/shell+both': 20, 'floor5/rows': 21, 'floor5/rows+strong': 21,
    'floor5/rows+cash': 16, 'floor5/rows+both': 20, 'floor5/core': 20, 'floor5/core+strong': 19, 'floor5/core+cash': 21, 'floor5/core+both': 20,
    'floor5/sides': 23, 'floor5/sides+strong': 20, 'floor5/sides+cash': 20, 'floor5/sides+both': 19, 'slope/thinshell': 21, 'slope/thinshell+strong': 23,
    'slope/thinshell+cash': 23, 'slope/thinshell+both': 20, 'slope/shell': 21, 'slope/shell+strong': 21, 'slope/shell+cash': 21, 'slope/shell+both': 21,
    'slope/rows': 23, 'slope/rows+strong': 20, 'slope/rows+cash': 20, 'slope/rows+both': 24, 'slope/core': 20, 'slope/core+strong': 21,
    'slope/core+cash': 19, 'slope/core+both': 20, 'slope/sides': 23, 'slope/sides+strong': 20, 'slope/sides+cash': 20, 'slope/sides+both': 20,
    'pillar/thinshell': 20, 'pillar/thinshell+strong': 21, 'pillar/thinshell+cash': 19, 'pillar/thinshell+both': 17, 'pillar/shell': 16, 'pillar/shell+strong': 16,
    'pillar/shell+cash': 17, 'pillar/shell+both': 16, 'pillar/rows': 19, 'pillar/rows+strong': 21, 'pillar/rows+cash': 17, 'pillar/rows+both': 20,
    'pillar/core': 20, 'pillar/core+strong': 17, 'pillar/core+cash': 20, 'pillar/core+both': 17, 'pillar/sides': 20, 'pillar/sides+strong': 23,
    'pillar/sides+cash': 19, 'pillar/sides+both': 16, 'floor6/thinshell': 24, 'floor6/thinshell+strong': 23, 'floor6/thinshell+cash': 21, 'floor6/thinshell+both': 25,
    'floor6/shell': 26, 'floor6/shell+strong': 24, 'floor6/shell+cash': 23, 'floor6/shell+both': 25, 'floor6/rows': 20, 'floor6/rows+strong': 24,
    'floor6/rows+cash': 21, 'floor6/rows+both': 23, 'floor6/core': 29, 'floor6/core+strong': 21, 'floor6/core+cash': 20, 'floor6/core+both': 20,
    'floor6/sides': 21, 'floor6/sides+strong': 24, 'floor6/sides+cash': 23, 'floor6/sides+both': 25,
  },
  // How the move limit is set from the test player's plays: the moves with
  // which it wins `win` of its tries, times `human` (a person needs more).
  win: 0.7,
  human: 1.3,
  least: 16, // never fewer moves than this
  moves: { 1051: 32, 1052: 21, 1053: 26, 1054: 33, 1055: 26, 1056: 30, 1057: 33, 1058: 28, 1059: 25, 1061: 26, 1062: 32, 1063: 30, 1064: 26, 1065: 28, 1066: 30, 1067: 25, 1068: 26, 1069: 30, 1071: 16, 1072: 28, 1073: 30, 1074: 29, 1075: 32, 1076: 29, 1077: 25, 1078: 28, 1079: 26, 1081: 24, 1082: 24, 1083: 24, 1084: 21, 1085: 20, 1086: 20, 1087: 23, 1088: 20, 1089: 20, 1091: 26, 1092: 24, 1093: 23, 1094: 21, 1095: 20, 1096: 19, 1097: 21, 1098: 24, 1099: 30, 1101: 20, 1102: 21, 1103: 23, 1104: 24, 1105: 24, 1106: 23, 1107: 21, 1108: 21, 1109: 28, 1111: 23, 1112: 23, 1113: 24, 1114: 28, 1115: 20, 1116: 24, 1117: 24, 1118: 19, 1119: 23, 1121: 23, 1122: 21, 1123: 23, 1124: 25, 1125: 24, 1126: 23, 1127: 24, 1128: 26, 1129: 21, 1131: 25, 1132: 19, 1133: 24, 1134: 19, 1135: 23 },
};
