// A BOARD THAT IS ONE SOLID MASS (v95 trial, config/trial.js).
// The blockers stand together in one shape, each of them counts toward a
// goal, and each breaks with ordinary matches (crate 1 hit, hatbox 2,
// trunk 3). What is left to think about is WHERE to cut into the mass.
import { makeRng } from '../engine/rng.js';
import { fedCells } from './reach.js';

const COLS = 9, ROWS = 10;
// How much work each kind is (a hit that must be a power-up counts for more).
const HITS = { crate: 1, hatbox: 2, trunk: 3, strongbox: 3, cashbox: 3 };
// More hits than this and the level drags (about 24 moves). Set B takes far
// more: with four colors and loose pieces every move does much more.
const MAX_HITS = { A: 64, B: 125 };
const MIN_HITS = { A: 0, B: 108 }; // fewer than this and set B is over in a few moves

// ---- The shapes: (x, y) -> is this cell part of the mass? Rows 0-1 stay open.
const mid = (COLS - 1) / 2;
const SHAPES = {
  pillar: (x, y) => Math.abs(x - mid) <= 2 && y >= 3,                      // 5 wide, standing on the floor, lanes left and right
  hill: (x, y) => (y >= 5 && Math.abs(x - mid) <= 3) || (y >= 3 && Math.abs(x - mid) <= 2), // 7 wide with a 5-wide top
  bigblock: (x, y) => Math.abs(x - mid) <= 3 && y >= 3,                    // 7 x 7 standing on the floor
  pyramid: (x, y) => y >= 3 && Math.abs(x - mid) <= Math.min(4, y - 2),    // widens toward the floor
  well: (x, y) => y >= 4 && !(Math.abs(x - mid) <= 1 && y <= 7),           // a U with an open well
  towers: (x, y) => y >= 3 && (Math.abs(x - mid) >= 2 || y === 9),         // two towers joined at the floor
  steps: (x, y) => y >= ROWS - [2, 3, 3, 4, 5, 5, 6, 7, 7][x],             // a staircase
  floor5: (x, y) => y >= 5,                                                // the lower half
  floor6: (x, y) => y >= 4,
  mound: (x, y) => y >= 3 + Math.round(Math.abs(x - mid) * 0.9),           // a hill in the middle
  // (set B: loose pieces can rest on gems, so a mass need not stand on the floor)
  band: (x, y) => y >= 3 && y <= 6,                                        // a belt across the middle, gems above and below
  thickband: (x, y) => y >= 3 && y <= 7,
  arch: (x, y) => y >= 3 && y <= 7 && !(Math.abs(x - mid) <= 1 && y >= 6), // a belt with a doorway
  // (v101, the open-ended run)
  columns: (x, y) => y >= 3 && x % 3 !== 2,                                // three pairs of columns with lanes between
  diamond: (x, y) => Math.abs(x - mid) + Math.abs(y - 6) <= 4 && y >= 2,   // a diamond hanging in the middle
  ring: (x, y) => y >= 3 && y <= 8 && Math.abs(x - mid) <= 3 && !(Math.abs(x - mid) <= 1 && y >= 5 && y <= 6), // a block with a window
  slope: (x, y) => y >= 3 + Math.floor((x * 5) / COLS),                    // high on one side, low on the other
};

// ---- Which kind stands where. depth = steps from the nearest open cell.
const KINDS = {
  one: () => 'hatbox',
  crates: () => 'crate',
  shell: (x, y, depth) => (depth <= 1 ? 'crate' : depth === 2 ? 'hatbox' : 'trunk'),
  thinshell: (x, y, depth) => (depth <= 2 ? 'crate' : 'hatbox'),
  rows: (x, y, depth, box) => { const t = (y - box.top) / Math.max(1, box.bottom - box.top); return t < 0.34 ? 'crate' : t < 0.67 ? 'hatbox' : 'trunk'; },
  core: (x) => (Math.abs(x - mid) <= 1 ? 'hatbox' : 'crate'),
  sides: (x) => (Math.abs(x - mid) >= 3 ? 'hatbox' : 'crate'),
};

// SET B (v96): the same idea with LOOSE pieces (they fall and can be swapped
// with a gem), four gem colors, and on some boards a few pieces that need a
// power-up: strongboxes (a power-up, then any match) and cash boxes (a
// power-up). Those stand on the open side of the mass, where a power-up made
// among the gems can reach them. [shape, kinds, which power pieces]
const PLAN_B = [
  ['pyramid', 'thinshell', ''], ['band', 'rows', ''], ['well', 'shell', 'strong'], ['hill', 'core', ''], ['towers', 'thinshell', 'cash'],
  ['thickband', 'shell', ''], ['mound', 'rows', 'strong'], ['steps', 'thinshell', ''], ['arch', 'core', 'cash'], ['bigblock', 'shell', ''],
  ['floor5', 'thinshell', 'strong'], ['pillar', 'shell', ''], ['band', 'core', 'cash'], ['pyramid', 'rows', 'strong'], ['well', 'thinshell', ''],
  ['arch', 'shell', ''], ['towers', 'core', 'strong'], ['mound', 'thinshell', 'cash'], ['thickband', 'rows', ''], ['hill', 'shell', 'both'],
  ['steps', 'core', ''], ['floor6', 'thinshell', 'cash'], ['band', 'shell', 'strong'], ['bigblock', 'rows', ''], ['pyramid', 'core', 'both'],
  ['well', 'rows', ''], ['arch', 'thinshell', 'strong'], ['pillar', 'core', 'cash'], ['towers', 'shell', ''], ['thickband', 'core', 'both'],
  ['mound', 'shell', ''], ['floor5', 'core', 'cash'], ['hill', 'rows', 'strong'], ['band', 'thinshell', ''], ['steps', 'shell', 'both'],
  ['bigblock', 'thinshell', 'cash'], ['pyramid', 'shell', ''], ['arch', 'rows', 'both'], ['well', 'core', 'strong'], ['thickband', 'thinshell', ''],
  ['towers', 'rows', 'cash'], ['hill', 'thinshell', ''], ['mound', 'core', 'both'], ['floor6', 'shell', 'strong'], ['band', 'sides', ''],
  ['pillar', 'rows', 'both'], ['steps', 'rows', 'cash'], ['bigblock', 'core', 'strong'], ['arch', 'sides', ''], ['pyramid', 'sides', 'both'],
];
export const LOOSE_KINDS = ['crate', 'hatbox', 'trunk', 'strongbox', 'cashbox'];

// THE OPEN-ENDED RUN (v101, config/trial.js `open`): the same recipe as set B
// for every level from `open.from` on. The shape, the kinds and the power
// pieces each turn at their own pace with the level number, so neighbours
// differ and the same board comes back only after hundreds of levels.
const OPEN_SHAPES = ['pyramid', 'band', 'well', 'columns', 'hill', 'towers', 'thickband', 'diamond', 'mound', 'steps', 'arch', 'ring', 'bigblock', 'floor5', 'slope', 'pillar', 'floor6'];
const OPEN_KINDS = ['thinshell', 'shell', 'rows', 'core', 'sides'];
const OPEN_POWER = ['', 'strong', '', 'cash', '', 'both'];
export function openCombo(n) {
  return [
    OPEN_SHAPES[(n * 7) % OPEN_SHAPES.length],
    OPEN_KINDS[(n * 3 + Math.floor(n / OPEN_SHAPES.length) + Math.floor(n / 85)) % OPEN_KINDS.length],
    OPEN_POWER[(n + 2 * Math.floor(n / 85)) % OPEN_POWER.length],
  ];
}
export const comboName = ([shape, kinds, power]) => `${shape}/${kinds}${power ? '+' + power : ''}`;
// Every board type of the run (for the tool that measures their move limits).
export const OPEN_COMBOS = OPEN_SHAPES.flatMap((s) => OPEN_KINDS.flatMap((k) => ['', 'strong', 'cash', 'both'].map((p) => [s, k, p])));

// The 30 trial boards of set A, in order: [shape, kinds].
const PLAN = [
  ['pillar', 'one'], ['pyramid', 'shell'], ['well', 'core'], ['hill', 'thinshell'], ['towers', 'rows'],
  ['mound', 'shell'], ['floor5', 'rows'], ['steps', 'thinshell'], ['bigblock', 'shell'], ['pillar', 'shell'],
  ['well', 'crates'], ['pyramid', 'rows'], ['towers', 'sides'], ['floor6', 'thinshell'], ['mound', 'core'],
  ['hill', 'one'], ['steps', 'rows'], ['bigblock', 'thinshell'], ['pyramid', 'core'], ['well', 'shell'],
  ['floor5', 'core'], ['pillar', 'thinshell'], ['towers', 'shell'], ['mound', 'rows'], ['hill', 'shell'],
  ['steps', 'shell'], ['floor6', 'rows'], ['bigblock', 'core'], ['pyramid', 'thinshell'], ['well', 'rows'],
];

// set 'A' or 'B': the trial boards, by their place in the plan. set 'C': the
// open-ended run; `combo` may name the board type (the measuring tool does).
export function massLevel(n, tier, index, set = 'A', combo = null) {
  const plan = set === 'B' ? PLAN_B : PLAN;
  const [shapeName, kindName, powerName = ''] = set === 'C' ? (combo || openCombo(n)) : plan[((index % plan.length) + plan.length) % plan.length];
  const label = set;
  if (set === 'C') set = 'B'; // (the same rules as set B)
  const flip = makeRng(n).fork('mass').int(2) === 1;
  const shape = SHAPES[shapeName];
  const inMass = (x, y) => x >= 0 && x < COLS && y >= 0 && y < ROWS && shape(flip ? COLS - 1 - x : x, y);

  // Steps from the nearest open cell (a cell off the board is not open).
  const depth = new Map();
  let ring = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (!inMass(x, y)) ring.push([x, y]);
  for (let d = 1; ring.length; d++) {
    const next = [];
    for (const [x, y] of ring) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = `${x + dx},${y + dy}`;
      if (inMass(x + dx, y + dy) && !depth.has(k)) { depth.set(k, d); next.push([x + dx, y + dy]); }
    }
    ring = next;
  }
  const ys = [...depth.keys()].map((k) => Number(k.split(',')[1]));
  const box = { top: Math.min(...ys), bottom: Math.max(...ys) };

  let blocks = [];
  for (const k of depth.keys()) {
    const [x, y] = k.split(',').map(Number);
    blocks.push({ x, y, kind: KINDS[kindName](flip ? COLS - 1 - x : x, y, depth.get(k), box) });
  }
  // The pieces that need a power-up: on the open (upper) side of the mass,
  // spread across it, so a power-up made among the gems can get to them.
  if (powerName) {
    const top = blocks.filter((b) => depth.get(`${b.x},${b.y}`) === 1 && !inMass(b.x, b.y - 1)).sort((p, q) => p.x - q.x || p.y - q.y);
    const kinds = powerName === 'both' ? ['strongbox', 'cashbox'] : [powerName === 'cash' ? 'cashbox' : 'strongbox'];
    const want = Math.min(powerName === 'both' ? 6 : 5, top.length);
    for (let i = 0; i < want; i++) top[Math.floor(((i + 0.5) * top.length) / want)].kind = kinds[i % kinds.length];
    // No more than three kinds of goal on a board.
    const have = () => [...new Set(blocks.map((b) => b.kind))];
    for (const [from, to] of [['trunk', 'hatbox'], ['hatbox', 'crate']]) if (have().length > 3) blocks.forEach((b) => { if (b.kind === from) b.kind = to; });
  }
  // Too many hits: blockers get easier one at a time, the hardest kind first
  // and the ones nearest the open side first, so the core stays the tough part.
  const hits = () => blocks.reduce((s, b) => s + HITS[b.kind], 0);
  const order = blocks.map((b) => ({ b, d: depth.get(`${b.x},${b.y}`) })).sort((p, q) => p.d - q.d || p.b.y - q.b.y || p.b.x - q.b.x);
  for (const [from, to] of [['trunk', 'hatbox'], ['hatbox', 'crate']]) {
    for (const { b } of order) { if (hits() <= MAX_HITS[set]) break; if (b.kind === from) b.kind = to; }
  }
  // Too few: blockers get tougher one at a time, the deepest first.
  // (The run: no more than four trunks in ten pieces, so a small mass does
  // not become a wall of trunks; it gets fewer moves instead.)
  const trunksOk = () => label !== 'C' || blocks.filter((b) => b.kind === 'trunk').length < blocks.length * 0.4;
  for (const [from, to] of [['crate', 'hatbox'], ['hatbox', 'trunk']]) {
    for (const { b } of [...order].reverse()) { if (hits() >= MIN_HITS[set] || (to === 'trunk' && !trunksOk())) break; if (b.kind === from) b.kind = to; }
  }
  if (set === 'B') { // (still no more than three kinds of goal)
    const kinds = () => [...new Set(blocks.map((b) => b.kind))];
    for (const [from, to] of (label === 'C' ? [['trunk', 'hatbox'], ['crate', 'hatbox']] : [['crate', 'hatbox'], ['hatbox', 'trunk']])) if (kinds().length > 3) blocks.forEach((b) => { if (b.kind === from) b.kind = to; });
  }
  if (label === 'C') { // (no goal of one or two pieces: they join the commonest kind)
    const plain = ['crate', 'hatbox', 'trunk'];
    const count = (k) => blocks.filter((b) => b.kind === k).length;
    const main = [...plain].sort((p, q) => count(q) - count(p))[0];
    for (const k of plain) if (count(k) > 0 && count(k) < 4) blocks.forEach((b) => { if (b.kind === k) b.kind = main; });
  }
  blocks.sort((a, b) => a.y - b.y || a.x - b.x);

  const counts = {};
  for (const b of blocks) counts[b.kind] = (counts[b.kind] || 0) + 1;
  const targets = ['crate', 'hatbox', 'trunk', 'strongbox', 'cashbox'].filter((k) => counts[k]).map((k) => ({ block: k, need: counts[k] }));
  return {
    n, tier, cols: COLS, rows: ROWS, holes: [], colors: set === 'B' ? 4 : 5, moves: Math.round(8 + hits() * 0.3),
    targets, blocks, drops: [], floor: [], bonus: false, trial: `${label}:${shapeName}/${kindName}${powerName ? '+' + powerName : ''}`,
    ...(set === 'B' ? { loose: LOOSE_KINDS } : {}),
  };
}

// (for the tests) every plan entry, and whether a board leaves a cell that no
// falling gem can reach.
export const MASS_PLAN = PLAN;
export function sealedCells(L) {
  const at = new Set(L.blocks.map((b) => `${b.x},${b.y}`));
  return fedCells(L.cols, L.rows, () => false, (x, y) => at.has(`${x},${y}`)).unfed;
}
