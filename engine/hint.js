// WHICH MOVE TO HINT AT. No screen code.
//
// bestHint(board) returns the most useful legal move, or null if there is
// none:
//   { a, b }          swap these two neighbouring cells
//   { a, b: null }    tap the power-up at a (nothing can be swapped)
// "Most useful" in this order: two power-ups side by side (a combo); a swap
// that fires a power-up; then the swap that lines up the most gems (4 or more
// make a power-up). Ties go to the move lowest on the board, then leftmost,
// so the same board always gives the same hint.
import { findLegalMoves } from './moves.js';
import { findGroups } from './matches.js';
import { cloneBoard, get, set, isPower } from './board.js';

function score(board, { a, b }) {
  const ca = get(board, a.x, a.y);
  const cb = get(board, b.x, b.y);
  if (isPower(ca) && isPower(cb)) return 1000;
  const copy = cloneBoard(board);
  set(copy, a.x, a.y, cb);
  set(copy, b.x, b.y, ca);
  let gems = 0;
  for (const g of findGroups(copy)) {
    if (g.cells.some((c) => (c.x === a.x && c.y === a.y) || (c.x === b.x && c.y === b.y))) gems += g.cells.length;
  }
  if (isPower(ca) || isPower(cb)) return 500 + gems;
  return gems;
}

export function bestHint(board) {
  let best = null;
  let bestScore = -1;
  for (const m of findLegalMoves(board)) {
    const s = score(board, m);
    const lower = best && (m.a.y > best.a.y || (m.a.y === best.a.y && m.a.x < best.a.x));
    if (s > bestScore || (s === bestScore && lower)) { best = m; bestScore = s; }
  }
  // (a move into an empty square that matches nothing is not worth a hint)
  if (best && bestScore > 0) return { a: best.a, b: best.b };
  for (let y = board.rows - 1; y >= 0; y--) {
    for (let x = 0; x < board.cols; x++) if (isPower(get(board, x, y))) return { a: { x, y }, b: null };
  }
  return null;
}
