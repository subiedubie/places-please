// A BOARD THAT IS ONE SOLID MASS (v95 trial, config/trial.js).
// The blockers stand together in one shape, each of them counts toward a
// goal, and each breaks with ordinary matches (crate 1 hit, hatbox 2,
// trunk 3). What is left to think about is WHERE to cut into the mass.
import { makeRng } from '../engine/rng.js';
import { fedCells } from './reach.js';

const COLS = 9, ROWS = 10;
const HITS = { crate: 1, hatbox: 2, trunk: 3 };
const MAX_HITS = 64; // more than this and the level drags (about 24 moves)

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

// The 30 trial boards, in order: [shape, kinds, mirrored].
const PLAN = [
  ['pillar', 'one'], ['pyramid', 'shell'], ['well', 'core'], ['hill', 'thinshell'], ['towers', 'rows'],
  ['mound', 'shell'], ['floor5', 'rows'], ['steps', 'thinshell'], ['bigblock', 'shell'], ['pillar', 'shell'],
  ['well', 'crates'], ['pyramid', 'rows'], ['towers', 'sides'], ['floor6', 'thinshell'], ['mound', 'core'],
  ['hill', 'one'], ['steps', 'rows'], ['bigblock', 'thinshell'], ['pyramid', 'core'], ['well', 'shell'],
  ['floor5', 'core'], ['pillar', 'thinshell'], ['towers', 'shell'], ['mound', 'rows'], ['hill', 'shell'],
  ['steps', 'shell'], ['floor6', 'rows'], ['bigblock', 'core'], ['pyramid', 'thinshell'], ['well', 'rows'],
];

export function massLevel(n, tier, index) {
  const [shapeName, kindName] = PLAN[((index % PLAN.length) + PLAN.length) % PLAN.length];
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
  // Too many hits: blockers get easier one at a time, the hardest kind first
  // and the ones nearest the open side first, so the core stays the tough part.
  const hits = () => blocks.reduce((s, b) => s + HITS[b.kind], 0);
  const order = blocks.map((b) => ({ b, d: depth.get(`${b.x},${b.y}`) })).sort((p, q) => p.d - q.d || p.b.y - q.b.y || p.b.x - q.b.x);
  for (const [from, to] of [['trunk', 'hatbox'], ['hatbox', 'crate']]) {
    for (const { b } of order) { if (hits() <= MAX_HITS) break; if (b.kind === from) b.kind = to; }
  }
  blocks.sort((a, b) => a.y - b.y || a.x - b.x);

  const counts = {};
  for (const b of blocks) counts[b.kind] = (counts[b.kind] || 0) + 1;
  const targets = ['crate', 'hatbox', 'trunk'].filter((k) => counts[k]).map((k) => ({ block: k, need: counts[k] }));
  return {
    n, tier, cols: COLS, rows: ROWS, holes: [], colors: 5, moves: Math.round(8 + hits() * 0.3),
    targets, blocks, drops: [], floor: [], bonus: false, trial: `${shapeName}/${kindName}`,
  };
}

// (for the tests) every plan entry, and whether a board leaves a cell that no
// falling gem can reach.
export const MASS_PLAN = PLAN;
export function sealedCells(L) {
  const at = new Set(L.blocks.map((b) => `${b.x},${b.y}`));
  return fedCells(L.cols, L.rows, () => false, (x, y) => at.has(`${x},${y}`)).unfed;
}
