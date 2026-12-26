// (v95) The trial boards: one solid mass, every blocker a goal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateLevel } from '../levels/generate.js';
import { sealedCells } from '../levels/mass.js';
import { TRIAL } from '../config/trial.js';
import { newGame } from '../engine/game.js';
import { hasLegalMove } from '../engine/moves.js';

const trial = [];
for (const t of TRIAL.sets) for (let n = t.from; n <= t.to; n++) if (n % 10 !== 0) trial.push(n);
const FROM = Math.min(...TRIAL.sets.map((t) => t.from)), TO = Math.max(...TRIAL.sets.map((t) => t.to));

test('every trial board is one mass and all of it goals', () => {
  for (const n of trial) {
    const L = generateLevel(n);
    assert.ok(L.trial, `level ${n} is not a trial board`);
    // every blocker counts
    const need = Object.fromEntries(L.targets.map((t) => [t.block, t.need]));
    const have = {};
    for (const b of L.blocks) have[b.kind] = (have[b.kind] || 0) + 1;
    assert.deepEqual(have, need, `level ${n}`);
    assert.ok(L.targets.every((t) => t.color === undefined), `level ${n} asks for a color`);
    assert.ok(L.blocks.every((b) => ['crate', 'hatbox', 'trunk', 'strongbox', 'cashbox'].includes(b.kind)));
    assert.ok(L.targets.length <= 3, `level ${n} has more than three goals`);
    if (L.loose) { assert.equal(L.colors, 4); assert.ok(L.blocks.filter((b) => b.kind === 'cashbox' || b.kind === 'strongbox').length <= 6); }
    // one connected mass
    const at = new Set(L.blocks.map((b) => `${b.x},${b.y}`));
    const seen = new Set([[...at][0]]); const stack = [[...at][0]];
    while (stack.length) { const [x, y] = stack.pop().split(',').map(Number); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = `${x + dx},${y + dy}`; if (at.has(k) && !seen.has(k)) { seen.add(k); stack.push(k); } } }
    assert.equal(seen.size, at.size, `level ${n} is in pieces`);
    // the top two rows are open, no gem cell is cut off, and the board can be played
    assert.ok(L.blocks.every((b) => b.y >= 2));
    if (!L.loose) assert.equal(sealedCells(L), 0, `level ${n} has cut-off cells`);
    assert.ok(hasLegalMove(newGame(L, n).board), `level ${n} starts with no move`);
    assert.ok(L.moves >= TRIAL.least && L.moves <= 40, `level ${n}: ${L.moves} moves`);
    assert.ok(TRIAL.moves[n], `level ${n} has no measured moves`);
  }
});

test('Benefit Nights and levels outside the trial are untouched', () => {
  assert.equal(generateLevel(FROM - 1).trial, undefined);
  assert.equal(generateLevel(TO + 1).trial, undefined);
  for (let n = FROM; n <= TO; n += 10) if (n % 10 === 0) assert.ok(generateLevel(n).bonus);
});

test('set B is 50 boards', () => {
  assert.equal(trial.filter((n) => generateLevel(n).loose).length, 50);
});

// ---- (v101) the open-ended run, from TRIAL.open.from on ----
test('the run: every level is a set B board, a kept set piece or a Benefit Night', () => {
  let mass = 0, kept = 0;
  for (let n = TRIAL.open.from; n < TRIAL.open.from + 600; n++) {
    const L = generateLevel(n);
    if (L.bonus) continue;
    if (L.trial) {
      mass++;
      assert.ok(L.trial.startsWith('C:'), `level ${n}`);
      assert.equal(L.colors, 4);
      assert.ok(L.loose);
      assert.ok(L.targets.length >= 1 && L.targets.length <= 3, `level ${n} has ${L.targets.length} goals`);
      assert.ok(L.targets.every((t) => t.block), `level ${n} has a goal that is not a blocker`);
      assert.equal(L.targets.reduce((s, t) => s + t.need, 0), L.blocks.length, `level ${n}: every blocker is a goal`);
      assert.ok(L.blocks.every((b) => b.y >= 2), `level ${n}: the top two rows stay open`);
      assert.ok(L.blocks.filter((b) => b.kind === 'trunk').length <= L.blocks.length * 0.7, `level ${n} is a wall of trunks`);
    } else {
      kept++;
      assert.ok(TRIAL.open.keep.includes(L.set), `level ${n} is ${L.set || 'an ordinary level'}`);
    }
    if (!L.seconds) assert.ok(L.moves >= TRIAL.least, `level ${n} has ${L.moves} moves`);
  }
  assert.ok(mass > 350 && kept > 40, `${mass} boards, ${kept} set pieces`);
});

test('the run: neighbours differ, and every board type has a measured move limit', () => {
  const shapeOf = (n) => { const L = generateLevel(n); return L.trial ? L.trial.split('/')[0] : null; };
  for (let n = TRIAL.open.from; n < TRIAL.open.from + 400; n++) {
    const a = shapeOf(n), b = shapeOf(n + 1);
    if (a && b) assert.notEqual(a, b, `levels ${n} and ${n + 1} have the same shape`);
  }
  for (let n = TRIAL.open.from; n < TRIAL.open.from + 2000; n++) {
    const L = generateLevel(n);
    if (L.trial) assert.ok(TRIAL.combo[L.trial.slice(2)], `no measured moves for ${L.trial}`);
  }
});

test('the run does not touch the levels before it', () => {
  const L = generateLevel(TRIAL.open.from - 1);
  assert.ok(!L.trial || !L.trial.startsWith('C:'));
});
