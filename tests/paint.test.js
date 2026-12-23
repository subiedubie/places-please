// Doves from a dovecote, the tortoise's petals, and paint.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, act, serialize, deserialize } from '../engine/game.js';
import { generateLevel } from '../levels/generate.js';
import { placeBlock, hitBlockEvents, get, isDrop, isPiece, floorAt, createBoard, piece, set, power, EMPTY } from '../engine/board.js';
import { settle } from '../engine/resolve.js';
import { fire, combine } from '../engine/powers.js';
import { findLegalMoves } from '../engine/moves.js';
import { makeRng } from '../engine/rng.js';
import { DROP_RULES } from '../engine/drops.js';

const ctx = () => ({ colors: 5, rng: makeRng(5), dropRule: DROP_RULES.D1, targets: [], movesLeft: 9, history: {} });
const LEVEL = { n: 1, tier: 0, cols: 8, rows: 8, holes: [], colors: 5, moves: 60, targets: [{ color: 0, need: 999 }], blocks: [], drops: [], floor: [] };

// One random move: a swap, or a tap on a power-up if there is no swap.
function step(g, rng) {
  const ms = findLegalMoves(g.board);
  const i = g.board.cells.findIndex((c) => c && c.t === 'power');
  assert.ok(ms.length || i >= 0, `level ${g.level.n}: nothing to do`);
  act(g, ms.length ? { type: 'swap', ...rng.pick(ms) } : { type: 'tap', at: { x: i % g.board.cols, y: Math.floor(i / g.board.cols) } });
}

test('a broken dovecote lets three doves out, which are collected at the bottom', () => {
  const b = createBoard(6, 6);
  placeBlock(b, 2, 2, 'dovecote');
  let ev;
  for (let i = 0; i < 5; i++) ev = hitBlockEvents(b, 2, 2, 'match', 1, makeRng(1));
  assert.equal(ev[0].destroyed, true);
  assert.equal(b.cells.filter((c) => isDrop(c) && c.kind === 'dove').length, 3);
  const got = settle(b, ctx()).filter((e) => e.type === 'collect');
  assert.equal(got.length, 3);
  assert.ok(got.every((e) => e.kind === 'dove' && e.drop));
});

test('a tortoise at the bottom leaves petals all the way up its column', () => {
  const g = newGame({ ...LEVEL, drops: [{ x: 3, y: 6, kind: 'tortoise' }], targets: [{ block: 'tortoise', need: 1 }, { block: 'petals', need: 8 }] }, 4);
  set(g.board, 3, 7, EMPTY);
  settle(g.board, ctx());
  let n = 0;
  for (let y = 0; y < 8; y++) if (floorAt(g.board, 3, y) === 'petals') n++;
  assert.ok(n >= 5, `${n}`); // (a chain reaction may have cleared some)
  for (let y = 0; y < 8; y++) assert.equal(floorAt(g.board, 4, y), null);
});

test('a paint keg takes three hits and splashes two squares', () => {
  const b = createBoard(6, 6);
  b.paint = new Array(36).fill(0);
  placeBlock(b, 2, 2, 'paintkeg');
  for (let i = 0; i < 2; i++) hitBlockEvents(b, 2, 2, 'match', 1, makeRng(i));
  assert.equal(b.paint.reduce((a, c) => a + c), 0);
  const ev = hitBlockEvents(b, 2, 2, 'match', 1, makeRng(3));
  assert.equal(ev.find((e) => e.type === 'paint').cells.length, 2);
  assert.equal(b.paint.reduce((a, c) => a + c), 2);
});

test('a match that touches paint paints its squares, one that does not leaves them dry', () => {
  for (const touch of [true, false]) {
    const b = createBoard(5, 4);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 5; x++) set(b, x, y, piece((x + 2 * y) % 5));
    for (let x = 0; x < 3; x++) set(b, x, 3, piece(4));
    b.paint = new Array(20).fill(0);
    b.paint[touch ? 15 : 19] = 1;
    const first = settle(b, { ...ctx(), rng: makeRng(2) })[0];
    assert.equal(first.type, 'clear');
    assert.equal(Boolean(b.paint[16] && b.paint[17]), touch);
  }
});

test('a Missile through paint paints its row; a star from a painted square carries paint', () => {
  const b = createBoard(6, 6);
  for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) set(b, x, y, piece((x + 2 * y) % 5));
  b.paint = new Array(36).fill(0);
  b.paint[2 * 6 + 5] = 1;
  set(b, 0, 2, power('spot-h'));
  fire(b, { x: 0, y: 2 }, { rng: makeRng(1) });
  for (let x = 0; x < 6; x++) assert.equal(b.paint[12 + x], 1);
  set(b, 1, 2, power('under'));
  const fly = fire(b, { x: 1, y: 2 }, { rng: makeRng(1), needs: (c, x, y) => y === 5 && x === 5 }).find((e) => e.type === 'fly');
  assert.deepEqual(fly.to, { x: 5, y: 5 });
  assert.equal(b.paint[35], 1);
});

test('paint levels: the count always matches the board, also after saving, and they can be won', () => {
  const rng = makeRng(9);
  let games = 0;
  let won = 0;
  for (let n = 29; n < 260 && games < 25; n++) {
    const L = generateLevel(n, undefined, { untuned: true }); // random play: the formula's moves, not the measured ones
    if (!L.paint || L.set) continue;
    games++;
    let g = newGame(L, n);
    while (g.status === 'playing') {
      step(g, rng);
      assert.equal(g.targets[0].have, g.board.paint.reduce((a, c) => a + c), `level ${n}`);
      g = deserialize(serialize(g));
    }
    if (g.status === 'won') won++;
  }
  assert.ok(games >= 8 && won >= 2, `${won} of ${games}`);
});

test('dovecote and tortoise levels can be won, and petals never block a win for nothing', () => {
  const rng = makeRng(4);
  const seen = { dove: [0, 0], tortoise: [0, 0] };
  for (let n = 22; n < 260; n++) {
    const L = generateLevel(n, undefined, { untuned: true }); // random play: the formula's moves, not the measured ones
    for (const k of ['dove', 'tortoise']) {
      if (!L.targets.some((t) => t.block === k) || seen[k][0] >= 24) continue;
      const g = newGame({ ...L, moves: L.moves * 3 }, n); // (v86: fuller boards; three times the moves)
      while (g.status === 'playing') step(g, rng);
      seen[k][0]++;
      if (g.status === 'won') seen[k][1]++;
      const t = g.targets.find((x) => x.block === k);
      const left = g.board.cells.filter((c) => isDrop(c) && c.kind === k).length;
      if (k === 'tortoise') assert.equal(t.need - t.have, left);
      else assert.ok(left <= t.need - t.have);
    }
  }
  console.log('won with random play:', JSON.stringify(seen));
  assert.ok(seen.dove[1] >= 1 && seen.tortoise[1] >= 2);
});

// (v64) A power-up in paint paints every square it touches.
const dry = (n = 7) => {
  const b = createBoard(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) set(b, x, y, piece((x + 2 * y) % 5));
  b.paint = new Array(n * n).fill(0);
  return b;
};
const wet = (b, x, y) => b.paint[y * b.cols + x] === 1;

test('a power-up in paint paints all it hits, obstacles and empty squares too, for every kind', () => {
  for (const [kind, squares] of [
    ['spot-h', [0, 1, 2, 3, 4, 5, 6].map((x) => [x, 3])],
    ['spot-v', [0, 1, 2, 3, 4, 5, 6].map((y) => [3, y])],
    ['show', [[1, 1], [5, 1], [1, 5], [5, 5], [3, 3], [2, 4]]],
    ['under', [[3, 2], [2, 3], [4, 3], [3, 4]]],
  ]) {
    const b = dry();
    set(b, 3, 3, power(kind));
    placeBlock(b, 3, 2, 'crate');
    set(b, 2, 3, EMPTY);
    b.paint[3 * 7 + 3] = 1;
    fire(b, { x: 3, y: 3 }, { rng: makeRng(1) });
    for (const [x, y] of squares) assert.ok(wet(b, x, y), `${kind} ${x},${y}`);
  }
});

test('a Magic Ball in paint paints every gem it takes; a dry one takes none along', () => {
  for (const inPaint of [true, false]) {
    const b = dry();
    const reds = [];
    set(b, 3, 3, power('prism'));
    b.cells.forEach((c, i) => { if (isPiece(c) && c.color === 1) reds.push(i); });
    if (inPaint) b.paint[3 * 7 + 3] = 1;
    fire(b, { x: 3, y: 3 }, { rng: makeRng(1), swapColor: 1 });
    assert.ok(reds.length > 3 && reds.every((i) => Boolean(b.paint[i]) === inPaint));
  }
});

test('a power-up set off by another, and combinations, carry paint', () => {
  // a dry Missile sets off a Missile standing in paint: its column is painted
  const b = dry();
  set(b, 0, 3, power('spot-h'));
  set(b, 5, 3, power('spot-v'));
  b.paint[3 * 7 + 5] = 1;
  fire(b, { x: 0, y: 3 }, { rng: makeRng(1) });
  for (let i = 0; i < 7; i++) { assert.ok(wet(b, i, 3), `row ${i}`); assert.ok(wet(b, 5, i), `column ${i}`); }
  // Magic Ball in paint + Missile: every line it makes is painted
  const c = dry();
  set(c, 3, 3, power('prism'));
  set(c, 4, 3, power('spot-h'));
  c.paint[3 * 7 + 3] = 1;
  const ev = combine(c, { x: 3, y: 3 }, { x: 4, y: 3 }, { rng: makeRng(1) });
  for (const p of ev.find((e) => e.type === 'transform').cells) {
    for (let i = 0; i < 7; i++) assert.ok(p.kind === 'spot-h' ? wet(c, i, p.y) : wet(c, p.x, i));
  }
});

test('a power-up swiped out of paint still paints', () => {
  const g = newGame({ ...LEVEL, paint: true, targets: [{ block: 'paint_floor', need: 64 }] }, 3);
  set(g.board, 3, 3, power('spot-h'));
  set(g.board, 3, 4, piece(0));
  g.board.paint[3 * 8 + 3] = 1;
  act(g, { type: 'swap', a: { x: 3, y: 3 }, b: { x: 3, y: 4 } });
  for (let x = 0; x < 8; x++) assert.equal(g.board.paint[4 * 8 + x], 1, `${x}`);
});
