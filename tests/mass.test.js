// (v95) The trial boards: one solid mass, every blocker a goal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateLevel } from '../levels/generate.js';
import { sealedCells } from '../levels/mass.js';
import { TRIAL } from '../config/trial.js';
import { newGame } from '../engine/game.js';
import { hasLegalMove } from '../engine/moves.js';

const trial = [];
for (let n = TRIAL.from; n <= TRIAL.to; n++) if (n % 10 !== 0) trial.push(n);

test('every trial board is one mass, all of it goals, nothing picky', () => {
  for (const n of trial) {
    const L = generateLevel(n);
    assert.ok(L.trial, `level ${n} is not a trial board`);
    // every blocker counts
    const need = Object.fromEntries(L.targets.map((t) => [t.block, t.need]));
    const have = {};
    for (const b of L.blocks) have[b.kind] = (have[b.kind] || 0) + 1;
    assert.deepEqual(have, need, `level ${n}`);
    assert.ok(L.targets.every((t) => t.color === undefined), `level ${n} asks for a color`);
    assert.ok(L.blocks.every((b) => ['crate', 'hatbox', 'trunk'].includes(b.kind)));
    // one connected mass
    const at = new Set(L.blocks.map((b) => `${b.x},${b.y}`));
    const seen = new Set([[...at][0]]); const stack = [[...at][0]];
    while (stack.length) { const [x, y] = stack.pop().split(',').map(Number); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = `${x + dx},${y + dy}`; if (at.has(k) && !seen.has(k)) { seen.add(k); stack.push(k); } } }
    assert.equal(seen.size, at.size, `level ${n} is in pieces`);
    // the top two rows are open, no gem cell is cut off, and the board can be played
    assert.ok(L.blocks.every((b) => b.y >= 2));
    assert.equal(sealedCells(L), 0, `level ${n} has cut-off cells`);
    assert.ok(hasLegalMove(newGame(L, n).board), `level ${n} starts with no move`);
    assert.ok(L.moves >= TRIAL.least && L.moves <= 40, `level ${n}: ${L.moves} moves`);
    assert.ok(TRIAL.moves[n], `level ${n} has no measured moves`);
  }
});

test('Benefit Nights and levels outside the trial are untouched', () => {
  assert.equal(generateLevel(TRIAL.from - 1).trial, undefined);
  assert.equal(generateLevel(TRIAL.to + 1).trial, undefined);
  for (let n = TRIAL.from; n <= TRIAL.to; n += 10) if (n % 10 === 0) assert.ok(generateLevel(n).bonus);
});
