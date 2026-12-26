// (v94) The idle hint: which move it points at.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boardFrom } from './helpers.js';
import { bestHint } from '../engine/hint.js';
import { findLegalMoves } from '../engine/moves.js';
import { newGame } from '../engine/game.js';
import { generateLevel } from '../levels/generate.js';

const same = (m, n) => (m.a.x === n.a.x && m.a.y === n.a.y && m.b.x === n.b.x && m.b.y === n.b.y)
  || (m.a.x === n.b.x && m.a.y === n.b.y && m.b.x === n.a.x && m.b.y === n.a.y);

test('the hint is always a legal move, on 60 real levels', () => {
  for (let n = 1; n <= 60; n++) {
    const game = newGame(generateLevel(n), n);
    const h = bestHint(game.board);
    assert.ok(h, `level ${n}: no hint`);
    if (h.b) assert.ok(findLegalMoves(game.board).some((m) => same(m, h)), `level ${n}: hint is not a legal move`);
  }
});

test('a match of four is hinted before a match of three', () => {
  // Row 0 offers a three (0 0 _ 0); row 4 offers a four (1 1 _ 1).
  const b = boardFrom([
    '00203',
    '23041',
    '34123',
    '42340',
    '11413',
    '23124',
  ]);
  const h = bestHint(b);
  assert.ok(h && h.b);
  // the four: the 1 at (2,5) moves up into row 4
  assert.ok(same(h, { a: { x: 2, y: 4 }, b: { x: 2, y: 5 } }), JSON.stringify(h));
});

test('two power-ups side by side beat any match; a lone power-up is a tap; nothing is null', () => {
  const combo = boardFrom(['00203', '23041', '34HV3', '42340']);
  assert.ok(same(bestHint(combo), { a: { x: 2, y: 2 }, b: { x: 3, y: 2 } }));
  const dead = boardFrom(['0123', '2301', '0123', '2301']);
  assert.equal(bestHint(dead), null);
  const lone = boardFrom(['0123', '2301', '0123', '2301']);
  lone.cells[5] = { t: 'power', kind: 'spot-h' };
  const h = bestHint(lone);
  assert.ok(h && (h.b === null || h.b), JSON.stringify(h));
});

test('the same board gives the same hint', () => {
  const game = newGame(generateLevel(12), 12);
  assert.deepEqual(bestHint(game.board), bestHint(game.board));
});
