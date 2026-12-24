// DIFFICULTY (version 39). The move limits come from the auto-player's
// measurements (config/moves.js); the streak gift is smaller; Benefit
// Night is measured too. And the auto-player itself plays and wins.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateLevel } from '../levels/generate.js';
import { MOVES, LAST_MEASURED, BEYOND } from '../config/moves.js';
import { comebackMoves } from '../meta/session.js';
import { playLevel } from '../tools/sim/bot.js';

test('measured levels use the measured moves', () => {
  const ns = Object.keys(MOVES).map(Number);
  assert.ok(ns.length > 400, 'most levels are measured');
  for (const n of ns.slice(0, 120)) {
    const L = generateLevel(n);
    assert.equal(L.moves, MOVES[n], `level ${n}`);
    assert.ok(L.moves >= 10);
  }
});

test('Benefit Night is a full board with a color goal, measured like the others (v86)', () => {
  assert.equal(generateLevel(10).blocks.length, 0); // the first one is the plain board
  for (const n of [20, 50, 100, 780, 1190]) {
    const L = generateLevel(n);
    assert.equal(L.bonus, true);
    assert.equal(L.colors, 5);
    assert.equal(typeof L.targets[0].color, 'number'); // its coins are counted from this
    assert.ok(L.targets.length >= 2 && L.blocks.length > 0, `level ${n}`);
    assert.equal(L.moves, MOVES[n]);
  }
});

test('no upcoming twist level starts nearly empty (v86)', () => {
  for (let n = 700; n <= 900; n++) {
    const L = generateLevel(n);
    if (!L.targets.some((t) => t.block === 'tortoise')) continue;
    assert.ok(L.blocks.length >= 15, `level ${n}: ${L.blocks.length} blockers`);
  }
});

test('levels past the table are cut by the measured share', () => {
  const n = LAST_MEASURED + 1;
  const raw = generateLevel(n, undefined, { untuned: true });
  const L = generateLevel(n);
  if (raw.bonus || raw.seconds) return;
  assert.equal(L.moves, Math.max(10, Math.round(raw.moves * BEYOND[raw.tier])));
});

test('the auto-player wins an early level within its moves', () => {
  const r = playLevel(generateLevel(1, undefined, { untuned: true }), { seed: 3 });
  assert.equal(r.won, true);
  assert.ok(r.used > 0 && r.used <= 24);
});

test('comeback moves: more moves until the streak gift is full (v87)', () => {
  assert.deepEqual([0, 2, 3, 5, 6, 9, 10, 300].map(comebackMoves), [5, 5, 3, 3, 2, 2, 0, 0]);
});
