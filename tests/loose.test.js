// (v96) Loose obstacles: they fall like pieces and can be swapped with a gem.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boardFrom } from './helpers.js';
import { get, set, block, isLoose, isBlock } from '../engine/board.js';
import { findLegalMoves } from '../engine/moves.js';
import { newGame, act } from '../engine/game.js';

const loose = (kind) => ({ ...block(kind), loose: true });
function gameOn(rows, put) {
  const game = newGame({ n: 1, tier: 0, cols: rows[0].length, rows: rows.length, holes: [], colors: 4, moves: 20, targets: [{ block: 'crate', need: 99 }], blocks: [], drops: [], floor: [], bonus: false }, 7);
  const b = boardFrom(rows);
  game.board.cells = b.cells;
  put(game.board);
  return game;
}

test('a loose crate falls when the gems under it are matched away', () => {
  // row 3: 0 0 1 0 ; moving the 0 at (3,3) ... build a simple match under the crate
  const game = gameOn([
    '1230',
    '2301',
    '3012',
    '0102',
    '2010',
  ], (b) => set(b, 1, 2, loose('crate')));
  // swap (1,3) '1' with (1,4) '0' -> row 3 becomes 0 0 0 2: a match under the crate at (1,2)
  const ev = act(game, { type: 'swap', a: { x: 1, y: 3 }, b: { x: 1, y: 4 } });
  assert.ok(ev.length && ev[0].type !== 'invalid');
  const where = [];
  for (let y = 0; y < 5; y++) for (let x = 0; x < 4; x++) if (isBlock(get(game.board, x, y))) where.push([x, y]);
  // hit by the match beside it (it breaks) or fallen one row: never left hanging over a gap
  for (const [x, y] of where) assert.ok(y === 4 || get(game.board, x, y + 1).t !== 'empty');
});

test('a loose hatbox can be swapped with a gem that then makes a match; a fixed one cannot', () => {
  const rows = ['1230', '2301', '0012', '3120', '2013'];
  // (2,2) is '1'; put the box at (2,2) and a 0 at (3,2)->? make: row 2 = 0 0 [box] 0
  const mk = (isLooseBox) => gameOn(rows, (b) => { set(b, 2, 2, isLooseBox ? loose('hatbox') : block('hatbox')); set(b, 3, 2, { t: 'piece', color: 0 }); });
  const move = { type: 'swap', a: { x: 2, y: 2 }, b: { x: 3, y: 2 } };
  const g1 = mk(true);
  assert.ok(findLegalMoves(g1.board).some((m) => m.a.x === 2 && m.a.y === 2 && m.b.x === 3 && m.b.y === 2));
  const ev = act(g1, move);
  assert.ok(ev.length && ev[0].type !== 'invalid');
  assert.equal(g1.movesLeft, 19);
  const g2 = mk(false);
  assert.ok(!findLegalMoves(g2.board).some((m) => (m.a.x === 2 && m.a.y === 2) || (m.b.x === 2 && m.b.y === 2)));
});

test('two loose obstacles cannot be swapped, and a swap that makes no match is refused', () => {
  const game = gameOn(['1230', '2301', '3012', '0123', '2301'], (b) => { set(b, 1, 2, loose('crate')); set(b, 2, 2, loose('crate')); });
  const before = JSON.stringify(game.board.cells);
  act(game, { type: 'swap', a: { x: 1, y: 2 }, b: { x: 2, y: 2 } });
  act(game, { type: 'swap', a: { x: 1, y: 2 }, b: { x: 0, y: 2 } });
  assert.equal(JSON.stringify(game.board.cells), before);
  assert.equal(game.movesLeft, 20);
});

test('a level marks its loose kinds', () => {
  const L = { n: 1, tier: 0, cols: 5, rows: 6, holes: [], colors: 4, moves: 20, targets: [{ block: 'crate', need: 1 }], blocks: [{ x: 2, y: 5, kind: 'crate' }, { x: 3, y: 5, kind: 'hatbox' }], drops: [], floor: [], bonus: false, loose: ['crate'] };
  const game = newGame(L, 3);
  assert.ok(isLoose(get(game.board, 2, 5)));
  assert.ok(!isLoose(get(game.board, 3, 5)));
});

test('(v96) Magic Ball beside-hits: a crate breaks, a cash box (power-ups only) does not', () => {
  const game = gameOn(['0121', '2c30', '2012', '13b0', '0201'], (b) => set(b, 0, 2, { t: 'power', kind: 'prism' }));
  // swap the ball at (0,2) with the 3... there is a 3 at (2,1): not adjacent. Swap with (0,3) = 1: clears color 1.
  // color 1 cells: (1,0) above the crate at (1,1); (1,2) below it.
  act(game, { type: 'swap', a: { x: 0, y: 2 }, b: { x: 0, y: 3 } });
  let crates = 0, cash = 0;
  for (const c of game.board.cells) { if (c && c.t === 'block' && c.kind === 'crate') crates++; if (c && c.t === 'block' && c.kind === 'cashbox') cash++; }
  assert.equal(crates, 0, 'the crate beside a cleared gem is broken');
  assert.equal(cash, 1, 'the cash box needs a power-up: untouched');
});
