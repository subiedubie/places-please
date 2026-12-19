// Can falling pieces reach the blocks on a level? Used when blocks are put
// on a board (levels/generate.js, levels/twists.js) so no block ends up
// where a match can never get at it.
//
// Follows the Falling rules (docs/OBSTACLES.md): pieces fall straight down
// (through holes) or slide diagonally from the row above; blocks never move.

import { CURVE } from '../config/curve.js';
import * as OB from '../config/obstacles.js';

// How many cells a block covers, [w, h].
export function blockSize(b, curve = CURVE) {
  const b2 = curve.obstacles.batch2 || {};
  if (b.kind === 'truss') return [b.w || b2.truss.minWidth, 1];
  if (b.w || b.h) return [b.w || 1, b.h || 1];
  const given = OB.OBSTACLES2 && OB.OBSTACLES2[b.kind] ? OB.OBSTACLES2[b.kind].size : undefined;
  if (Array.isArray(given) && given.length === 2 && given.every(Number.isInteger)) return [given[0], given[1]];
  if (given && Number.isInteger(given.w) && Number.isInteger(given.h)) return [given.w, given.h];
  if (typeof given === 'string') {
    const m = /^(\d+)\s*[x×]\s*(\d+)$/.exec(given.trim());
    if (m) return [Number(m[1]), Number(m[2])];
  }
  return (b2.sizes && b2.sizes[b.kind]) || [1, 1];
}


// How many of a kind's hits must come from a match (power-ups do not count).
function matchHits(kind) {
  const def = (OB.OBSTACLES2 && OB.OBSTACLES2[kind]) || (OB.OBSTACLES && OB.OBSTACLES[kind]) || {};
  return (def.hits || []).filter((h) => h === 'match').length;
}

// Which cells falling pieces can reach if the cells for which
// isBarrier(x, y) is true never move. Returns { fed: Set of 'x,y', unfed }
// where unfed counts the playable, non-barrier cells that are NOT reached.
export function fedCells(cols, rows, isHole, isBarrier) {
  const fed = new Set();
  let unfed = 0;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (isHole(x, y) || isBarrier(x, y)) continue;
      // Nearest non-hole cell above; none means the cell is open to the top.
      let above = y - 1;
      while (above >= 0 && isHole(x, above)) above--;
      const ok =
        above < 0 ||
        fed.has(`${x},${above}`) ||
        fed.has(`${x - 1},${y - 1}`) ||
        fed.has(`${x + 1},${y - 1}`);
      if (ok) fed.add(`${x},${y}`);
      else unfed++;
    }
  }
  return { fed, unfed };
}

// Checks the two block rules on a whole board.
//   board        { cols, rows, isHole(x, y), blocks: [{ x, y, kind, ... }] }
//   cellsOf(b)   the [x, y] cells block b covers
//   isHard(kind) true for kinds a match can never break (power-only ones)
//   minFedSides  a big block needs at least this many reachable neighbours
// Rule 3: every block a match can break must, sooner or later, have a
//   neighbour falling pieces can reach. (Break every block that has one,
//   again and again; anything left over could never be reached by a match.)
// Rule 4: a big block (2+ cells) that only matches can wear down (2+ 'match'
//   hits: Planter, Dovecote) needs room around it:
//   with only the holes on the board, at least minFedSides of its neighbours
//   (or all of them, if it has fewer) must be reachable.
export function blocksAreReachable(board, cellsOf, isHard, minFedSides) {
  const { cols, rows, isHole } = board;
  const sidesOf = (b) => {
    const own = new Set(cellsOf(b).map(([x, y]) => `${x},${y}`));
    const out = new Set();
    for (const [x, y] of cellsOf(b)) {
      for (const [ax, ay] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        const k = `${ax},${ay}`;
        if (ax < 0 || ay < 0 || ax >= cols || ay >= rows || isHole(ax, ay) || own.has(k)) continue;
        out.add(k);
      }
    }
    return out;
  };

  // Rule 3
  const at = new Map();
  for (const b of board.blocks) for (const [x, y] of cellsOf(b)) at.set(`${x},${y}`, b);
  const standing = new Set(board.blocks);
  const left = new Set(board.blocks.filter((b) => !isHard(b.kind)));
  while (left.size > 0) {
    const { fed } = fedCells(cols, rows, isHole, (x, y) => standing.has(at.get(`${x},${y}`)));
    const reached = [...left].filter((b) => [...sidesOf(b)].some((k) => fed.has(k)));
    if (reached.length === 0) return false;
    for (const b of reached) {
      left.delete(b);
      standing.delete(b);
    }
  }

  // Rule 4
  for (const b of board.blocks) {
    const cells = cellsOf(b);
    if (isHard(b.kind) || cells.length < 2 || matchHits(b.kind) < 2) continue;
    const own = new Set(cells.map(([x, y]) => `${x},${y}`));
    const { fed } = fedCells(cols, rows, isHole, (x, y) => own.has(`${x},${y}`));
    const sides = [...sidesOf(b)];
    if (sides.filter((k) => fed.has(k)).length < Math.min(minFedSides, sides.length)) return false;
  }
  return true;
}
