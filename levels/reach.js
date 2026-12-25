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

// (v91) How many different lines of three could be matched beside the cell
// (x, y), with nothing but the holes on the board. Few ways (a corner, a
// narrow arm) means waiting for the right gems to fall.
export function waysToMatchBeside(cols, rows, isHole, x, y) {
  const open = (cx, cy) => cx >= 0 && cy >= 0 && cx < cols && cy < rows && !isHole(cx, cy) && !(cx === x && cy === y);
  const lines = new Set();
  for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      for (let s = -2; s <= 0; s++) {
        const at = [0, 1, 2].map((k) => [nx + dx * (s + k), ny + dy * (s + k)]);
        if (at.every(([cx, cy]) => open(cx, cy))) lines.add(at.join(';'));
      }
    }
  }
  return lines.size;
}

// (v91) How many of the cells straight below the block b (w wide, h tall) are
// taken: a dove or sandbag needs a clear way down.
export function blockedBelow(b, w, h, rows, taken) {
  let n = 0;
  for (let x = b.x; x < b.x + w; x++) for (let y = b.y + h; y < rows; y++) if (taken(x, y)) n++;
  return n;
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
//   must be reachable. (v63: a 2 x 2 block with fewer neighbours than that,
//   in a corner or beside a hole, is refused: level 648 had a Planter in a
//   corner that hardly any match could touch. Smaller ones need all of theirs.)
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
    const need = cells.length >= 4 ? minFedSides : Math.min(minFedSides, sides.length);
    if (sides.filter((k) => fed.has(k)).length < need) return false;
  }
  return true;
}

// (v56) Cover more of a hand-made set-piece board with plain blockers that
// are only in the way (`filler: true`, never targets), the way the generator
// does for plain levels. Cells are taken in the order of the generator's
// placement patterns; a cell is kept only if the board stays safe:
//   - every block a match can break can still be reached (Rule 3 and 4), and
//   - no more than maxSealedShare of the cells start cut off from falling
//     pieces (or no more than before, if the design already cuts off more).
// If the design itself already breaks Rule 3/4, nothing is added.
//   L      the level ({ cols, rows, holes, blocks, drops, painted, hidden })
//   o      { goal (cells to cover in all), kinds, rng, isHard(kind) }
// Returns the blocks it added (already pushed onto L.blocks).
export function fillCover(L, o, curve = CURVE) {
  const ob = curve.obstacles;
  const holes = new Set(L.holes.map((h) => `${h.x},${h.y}`));
  const isHole = (x, y) => holes.has(`${x},${y}`);
  const cellsOf = (b) => {
    const [w, h] = blockSize(b, curve);
    const out = [];
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) out.push([b.x + dx, b.y + dy]);
    return out;
  };
  const taken = new Map();
  for (const b of L.blocks) for (const [x, y] of cellsOf(b)) taken.set(`${x},${y}`, b);
  const avoid = new Set([...(L.drops || []), ...(L.painted || [])].map((c) => `${c.x},${c.y}`));
  for (const r of L.hidden || []) for (let dy = 0; dy < (r.h || 1); dy++) for (let dx = 0; dx < (r.w || 1); dx++) avoid.add(`${r.x + dx},${r.y + dy}`);
  for (const c of [...(L.floor || []), ...(L.specials || [])]) avoid.add(`${c.x},${c.y}`);
  for (const r of L.revolves || []) for (let dy = 0; dy < r.size; dy++) for (let dx = 0; dx < r.size; dx++) avoid.add(`${r.x + dx},${r.y + dy}`);
  // Nothing under a thing that has to reach the bottom.
  const dropping = [...(L.drops || []).map((d) => ({ x: d.x, y: d.y, w: 1 })), ...L.blocks.filter((b) => b.kind === 'dovecote' || b.kind === 'trophycase').map((b) => ({ x: b.x, y: b.y, w: 2 }))];
  for (const d of dropping) for (let x = d.x; x < d.x + d.w; x++) for (let y = d.y; y < L.rows; y++) avoid.add(`${x},${y}`);
  const board = () => ({ cols: L.cols, rows: L.rows, isHole, blocks: L.blocks });
  const safeNow = () => blocksAreReachable(board(), cellsOf, o.isHard, ob.bigBlockMinFedSides);
  if (!safeNow()) return [];
  const sealed = () => fedCells(L.cols, L.rows, isHole, (x, y) => taken.has(`${x},${y}`)).unfed;
  const playable = L.cols * L.rows - L.holes.length;
  const sealCap = Math.max(sealed(), Math.floor(playable * ob.maxSealedShare));
  const added = [];
  const names = Object.keys(ob.patterns);
  for (let round = 0; round < 12 && taken.size < o.goal; round++) {
    const kind = o.kinds[o.rng.int(o.kinds.length)];
    for (const [x, y] of ob.patterns[o.rng.pick(names)](L.cols, L.rows, o.rng)) {
      if (taken.size >= o.goal) break;
      const k = `${x},${y}`;
      if (x < 0 || y < ob.freeTopRows || x >= L.cols || y >= L.rows || isHole(x, y) || taken.has(k) || avoid.has(k)) continue;
      const b = { x, y, kind, filler: true };
      taken.set(k, b);
      L.blocks.push(b);
      if (sealed() <= sealCap && safeNow()) { added.push(b); continue; }
      taken.delete(k);
      L.blocks.pop();
    }
  }
  return added;
}
