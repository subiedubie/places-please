// THE AUTO-PLAYER. It plays a level the way a careful, unhurried player does:
// before each move it tries every move on a copy of the board, sees what each
// one would do to the level's targets, and makes the best one. It cannot see
// which pieces will fall in next (each trial uses its own random refills).
//
// It is used by tools/sim/run.js to measure how many moves each level really
// needs, so the move counts in config/curve.js can be set from data instead
// of guesses.

import { newGame, act, serialize, deserialize } from '../../engine/game.js';
import { findLegalMoves } from '../../engine/moves.js';
import { get, isPower } from '../../engine/board.js';
import { makeRng } from '../../engine/rng.js';

// How much the bot cares about each thing when it judges a move.
// TARGET: progress on the level's goals (the main thing).
// POWER: a power-up made and left on the board for later (worth a little).
// KEEP_POWER: a tiny cost for using up a power-up that did nothing useful.
export const WEIGHTS = { TARGET: 100, POWER: 6, KEEP_POWER: 2 };

// How far the targets are along, 0 (nothing done) to 1 per target, summed.
function progress(game) {
  let p = 0;
  for (const t of game.targets) p += t.need > 0 ? Math.min(t.have, t.need) / t.need : 1;
  return p;
}

function powersOn(board) {
  let n = 0;
  for (const c of board.cells) if (isPower(c)) n++;
  return n;
}

// Every move the player could make now: legal swaps plus tapping a power-up.
export function candidates(board) {
  const list = findLegalMoves(board).map((m) => ({ type: 'swap', ...m }));
  for (let y = 0; y < board.rows; y++) {
    for (let x = 0; x < board.cols; x++) {
      if (isPower(get(board, x, y))) list.push({ type: 'tap', at: { x, y } });
    }
  }
  return list;
}

// Judge one move by trying it on a copy with unknown refills.
export function judge(game, action, rng) {
  const copy = deserialize(serialize(game));
  Object.defineProperty(copy, '_rng', { value: makeRng(rng.int(1e9)), writable: true, enumerable: false });
  const before = progress(copy);
  const powersBefore = powersOn(copy.board);
  const ev = act(copy, action);
  if (ev.length && ev[0].type === 'invalid') return -Infinity;
  if (copy.status === 'won') return 1e6;
  const gain = progress(copy) - before;
  const powerChange = powersOn(copy.board) - powersBefore;
  let score = WEIGHTS.TARGET * gain + WEIGHTS.POWER * Math.max(0, powerChange);
  if (powerChange < 0 && gain <= 0) score -= WEIGHTS.KEEP_POWER;
  return score + rng.next() * 0.01; // break ties at random
}

// Play one level to the end. `moves` overrides the level's move limit (the
// simulator gives a big allowance so it can count how many were needed).
// Returns { won, used, movesLeft }.
export function playLevel(level, { seed = 1, moves, startPowers = [], superPrism = false } = {}) {
  const L = moves ? { ...level, moves } : level;
  const game = newGame(L, seed, undefined, { startPowers, superPrism });
  const rng = makeRng(seed * 7919 + 13);
  let guard = 0;
  while (game.status === 'playing' && guard++ < 400) {
    const list = candidates(game.board);
    if (!list.length) break;
    let best = null, bestScore = -Infinity;
    for (const a of list) {
      const s = judge(game, a, rng);
      if (s > bestScore) { bestScore = s; best = a; }
    }
    if (!best || bestScore === -Infinity) break;
    act(game, best);
  }
  return { won: game.status === 'won', used: game.moveCount, movesLeft: game.movesLeft };
}
